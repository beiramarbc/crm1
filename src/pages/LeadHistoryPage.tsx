import { useEffect, useMemo, useState, type FormEvent } from "react";
import {
  Link,
  Navigate,
  useLocation,
  useNavigate,
  useParams,
} from "react-router-dom";
import { useAgenda } from "../agenda/AgendaContext";
import { api } from "../api/client";
import { useAuth } from "../auth/AuthContext";
import { BrokerBottomNav } from "../components/BrokerBottomNav";
import { ImpulsoComposer } from "../components/ImpulsoComposer";
import { PrimaryButton } from "../components/PrimaryButton";
import {
  KANBAN_COLUMNS,
  type ColumnId,
  type LeadHistoryEntry,
  telUrl,
  whatsappUrl,
} from "../data/kanban";
import { PROPERTY_TAB_DEFS } from "../data/properties";
import { useLeads } from "../leads/LeadsContext";

type LeadImpulso = {
  id: string;
  startsAt: string;
  message: string;
  presentationLink?: string;
  mediaUrl?: string;
};

function reloadImpulsos(
  leadId: number,
  setImpulsos: (rows: LeadImpulso[]) => void,
) {
  return api
    .listImpulsos(leadId)
    .then((rows) => setImpulsos(rows))
    .catch(() => setImpulsos([]));
}

type AccessSession = {
  id: string;
  at: string;
  propertyName: string;
  opened: boolean;
  totalSeconds: number;
  tabs: { tabId: string; seconds: number }[];
};

function formatDuration(totalSeconds: number): string {
  if (totalSeconds < 1) return "0s";
  if (totalSeconds < 60) return `${totalSeconds}s`;
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return seconds > 0 ? `${minutes}min ${seconds}s` : `${minutes}min`;
}

function formatDateTime(iso: string): { date: string; time: string } {
  const value = new Date(iso);
  if (Number.isNaN(value.getTime())) {
    return { date: "—", time: "—" };
  }
  return {
    date: value.toLocaleDateString("pt-BR", {
      day: "2-digit",
      month: "2-digit",
      year: "numeric",
    }),
    time: value.toLocaleTimeString("pt-BR", {
      hour: "2-digit",
      minute: "2-digit",
    }),
  };
}

function impulsoWhatsAppHref(
  phone: string,
  impulso: LeadImpulso,
): string {
  const parts = [impulso.message.trim()];
  if (impulso.presentationLink?.trim()) {
    parts.push(impulso.presentationLink.trim());
  } else if (impulso.mediaUrl) {
    const absolute = impulso.mediaUrl.startsWith("http")
      ? impulso.mediaUrl
      : `${window.location.origin}${impulso.mediaUrl}`;
    parts.push(absolute);
  }
  return `${whatsappUrl(phone)}?text=${encodeURIComponent(parts.join("\n\n"))}`;
}

function tabLabel(tabId: string): string {
  return PROPERTY_TAB_DEFS.find((tab) => tab.id === tabId)?.title ?? tabId;
}

function PhoneIcon() {
  return (
    <svg viewBox="0 0 24 24" width="14" height="14" aria-hidden="true">
      <path
        fill="currentColor"
        d="M6.6 10.8c1.4 2.8 3.8 5.1 6.6 6.6l2.2-2.2c.3-.3.7-.4 1.1-.2 1.2.4 2.5.6 3.8.6.6 0 1 .4 1 1V20c0 .6-.4 1-1 1C10.6 21 3 13.4 3 4c0-.6.4-1 1-1h3.5c.6 0 1 .4 1 1 0 1.3.2 2.6.6 3.8.1.4 0 .8-.3 1.1L6.6 10.8z"
      />
    </svg>
  );
}

const COLUMN_IDS = new Set<string>(KANBAN_COLUMNS.map((column) => column.id));

function boardPathForColumn(columnId: ColumnId, period?: string): string {
  const params = new URLSearchParams();
  params.set("coluna", columnId);
  if (period) params.set("periodo", period);
  return `/inicio?${params.toString()}`;
}

function resolveBoardReturn(
  leadColumnId: ColumnId,
  state: unknown,
): string {
  let period: string | undefined;
  if (state && typeof state === "object" && "returnTo" in state) {
    const returnTo = (state as { returnTo?: unknown }).returnTo;
    if (typeof returnTo === "string" && returnTo.startsWith("/inicio")) {
      try {
        period =
          new URL(returnTo, "https://local.invalid").searchParams.get(
            "periodo",
          ) ?? undefined;
      } catch {
        period = undefined;
      }
    }
  }
  // Sempre a coluna atual do cliente (etapa escolhida no histórico).
  return boardPathForColumn(leadColumnId, period);
}

function buildAccessSessions(history: LeadHistoryEntry[]): AccessSession[] {
  const chronological = [...history].sort(
    (a, b) => new Date(a.at).getTime() - new Date(b.at).getTime(),
  );
  const sessions: AccessSession[] = [];

  for (const entry of chronological) {
    if (entry.kind === "presentation_sent" || entry.kind === "presentation_opened") {
      sessions.push({
        id: entry.id,
        at: entry.at,
        propertyName: entry.propertyName ?? "Apresentação",
        opened: entry.kind === "presentation_opened",
        totalSeconds: 0,
        tabs: [],
      });
      continue;
    }

    if (entry.kind !== "tab_view") continue;

    let session = [...sessions]
      .reverse()
      .find(
        (item) =>
          !entry.propertyName ||
          item.propertyName === entry.propertyName ||
          item.propertyName === "Apresentação",
      );

    if (!session) {
      session = {
        id: entry.id,
        at: entry.at,
        propertyName: entry.propertyName ?? "Apresentação",
        opened: true,
        totalSeconds: 0,
        tabs: [],
      };
      sessions.push(session);
    }

    session.opened = true;
    const seconds = entry.seconds ?? 0;
    session.totalSeconds += seconds;
    if (entry.tabId) {
      const existing = session.tabs.find((tab) => tab.tabId === entry.tabId);
      if (existing) {
        existing.seconds += seconds;
      } else {
        session.tabs.push({ tabId: entry.tabId, seconds });
      }
    }
  }

  return sessions.sort(
    (a, b) => new Date(b.at).getTime() - new Date(a.at).getTime(),
  );
}

export function LeadHistoryPage() {
  const { leadId = "" } = useParams();
  const navigate = useNavigate();
  const location = useLocation();
  const { user, loading: authLoading } = useAuth();
  const {
    getLead,
    updateNote,
    moveLead,
    deleteClient,
    loading: leadsLoading,
  } = useLeads();
  const { refresh: refreshAgenda } = useAgenda();
  const id = Number(leadId);
  const lead = Number.isFinite(id) ? getLead(id) : undefined;
  const boardReturn = lead
    ? resolveBoardReturn(
        COLUMN_IDS.has(lead.columnId) ? lead.columnId : "novos-leads",
        location.state,
      )
    : "/inicio";
  const [profile, setProfile] = useState("");
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState("");
  const [stageSaving, setStageSaving] = useState(false);
  const [impulsos, setImpulsos] = useState<LeadImpulso[]>([]);
  const [impulsosLoading, setImpulsosLoading] = useState(false);
  const [sendingImpulsoId, setSendingImpulsoId] = useState<string | null>(null);
  const [deletingImpulsoId, setDeletingImpulsoId] = useState<string | null>(
    null,
  );
  const [editingImpulso, setEditingImpulso] = useState<LeadImpulso | null>(
    null,
  );
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deletingClient, setDeletingClient] = useState(false);

  useEffect(() => {
    setProfile(lead?.note ?? "");
    setSaved(false);
    setError("");
  }, [lead?.id, lead?.note]);

  useEffect(() => {
    if (!lead?.id) {
      setImpulsos([]);
      return;
    }
    let cancelled = false;
    setImpulsosLoading(true);
    void api
      .listImpulsos(lead.id)
      .then((rows) => {
        if (!cancelled) setImpulsos(rows);
      })
      .catch(() => {
        if (!cancelled) setImpulsos([]);
      })
      .finally(() => {
        if (!cancelled) setImpulsosLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [lead?.id]);

  const accesses = useMemo(
    () => (lead ? buildAccessSessions(lead.history ?? []) : []),
    [lead],
  );

  if (authLoading || leadsLoading) {
    return null;
  }

  if (!user) {
    return <Navigate to="/login" replace />;
  }

  if (!lead) {
    return <Navigate to="/inicio" replace />;
  }

  async function handleSaveProfile(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    setError("");
    setSaved(false);
    try {
      await updateNote(lead!.id, profile);
      setSaved(true);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Não foi possível salvar o perfil.",
      );
    } finally {
      setSaving(false);
    }
  }

  async function handleSendImpulso(impulso: LeadImpulso) {
    if (!lead || sendingImpulsoId) return;
    // Precisa restar pelo menos um impulso agendado após o envio.
    if (impulsos.length < 2) return;
    // Não usar window.open: no celular ele deixa about:blank ao voltar.
    // O <a target="_blank"> abre o WhatsApp e mantém o histórico nesta aba.
    setSendingImpulsoId(impulso.id);
    setImpulsos((current) => current.filter((row) => row.id !== impulso.id));
    try {
      await api.deleteImpulso(impulso.id);
      void refreshAgenda().catch(() => undefined);
    } catch {
      setImpulsos((current) =>
        [...current, impulso].sort(
          (a, b) =>
            new Date(a.startsAt).getTime() - new Date(b.startsAt).getTime(),
        ),
      );
    } finally {
      setSendingImpulsoId(null);
    }
  }

  async function handleDeleteImpulso(impulso: LeadImpulso) {
    if (!lead || deletingImpulsoId || sendingImpulsoId) return;
    setDeletingImpulsoId(impulso.id);
    setImpulsos((current) => current.filter((row) => row.id !== impulso.id));
    try {
      await api.deleteImpulso(impulso.id);
      void refreshAgenda().catch(() => undefined);
    } catch {
      setImpulsos((current) =>
        [...current, impulso].sort(
          (a, b) =>
            new Date(a.startsAt).getTime() - new Date(b.startsAt).getTime(),
        ),
      );
    } finally {
      setDeletingImpulsoId(null);
    }
  }

  async function handleStage(next: ColumnId) {
    if (!lead || stageSaving || lead.columnId === next) return;
    setStageSaving(true);
    setError("");
    try {
      await moveLead(lead.id, next);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Não foi possível mudar a etapa.",
      );
    } finally {
      setStageSaving(false);
    }
  }

  async function handleDeleteClient() {
    if (!lead || deletingClient) return;
    setDeletingClient(true);
    setError("");
    try {
      await deleteClient(lead.id);
      void refreshAgenda().catch(() => undefined);
      navigate(boardReturn, { replace: true });
    } catch (err) {
      setConfirmDelete(false);
      setError(
        err instanceof Error
          ? err.message
          : "Não foi possível apagar o cliente.",
      );
      setDeletingClient(false);
    }
  }

  return (
    <div className="imoveis-shell imoveis-shell--form">
      <header className="imoveis-header">
        <Link to={boardReturn} className="imoveis-back" aria-label="Voltar">
          <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true">
            <path
              d="M15.5 5.5 9 12l6.5 6.5"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.2"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        </Link>
        <h1 className="imoveis-header__greeting imoveis-header__greeting--center">
          Histórico
        </h1>
        <span className="imoveis-header__spacer" />
      </header>

      <main className="lead-history">
        <section className="lead-history__card">
          <div className="lead-history__identity">
            <div>
              <p className="lead-history__name">{lead.name}</p>
              {lead.phone?.trim() ? (
                <a
                  className="lead-history__phone"
                  href={telUrl(lead.phone)}
                  aria-label={`Ligar para ${lead.name}`}
                >
                  <span className="lead-history__phone-icon">
                    <PhoneIcon />
                  </span>
                  <span>{lead.phone}</span>
                </a>
              ) : (
                <p className="lead-history__phone lead-history__phone--empty">
                  <span className="lead-history__phone-icon">
                    <PhoneIcon />
                  </span>
                  <span>Sem telefone</span>
                </p>
              )}
            </div>
            <div className="lead-history__actions">
              <a
                className="lead-history__whatsapp"
                href={whatsappUrl(lead.phone)}
                target="_blank"
                rel="noreferrer"
                aria-label={`WhatsApp de ${lead.name}`}
              >
                WhatsApp
              </a>
            </div>
          </div>

          <form className="lead-history__profile" onSubmit={handleSaveProfile}>
            <div className="lead-history__profile-head">
              <div
                className="lead-history__stages"
                role="group"
                aria-label="Etapa do cliente no CRM"
              >
                {KANBAN_COLUMNS.map((column) => {
                  const active = lead.columnId === column.id;
                  return (
                    <button
                      key={column.id}
                      type="button"
                      className={`lead-history__stage${active ? " is-active" : ""}`}
                      aria-pressed={active}
                      disabled={stageSaving}
                      style={
                        active
                          ? {
                              borderColor: column.color,
                              background: `${column.color}22`,
                              color: column.color,
                            }
                          : undefined
                      }
                      onClick={() => void handleStage(column.id)}
                    >
                      {column.title}
                    </button>
                  );
                })}
              </div>
            </div>
            <div className="lead-history__profile-editor">
              <label
                className="lead-history__profile-label"
                htmlFor="lead-profile"
              >
                Perfil do cliente
              </label>
              <textarea
                id="lead-profile"
                className="lead-history__profile-input"
                rows={4}
                value={profile}
                onChange={(event) => {
                  setProfile(event.target.value);
                  setSaved(false);
                }}
                placeholder="Detalhes pessoais e perfil do cliente"
              />
              <div className="lead-history__profile-actions">
                <PrimaryButton type="submit" fullWidth={false} disabled={saving}>
                  {saving ? "Salvando..." : "Salvar perfil"}
                </PrimaryButton>
                {saved ? (
                  <p className="lead-history__profile-saved" role="status">
                    Salvo
                  </p>
                ) : null}
              </div>
            </div>
            {error ? (
              <p className="auth-error" role="alert">
                {error}
              </p>
            ) : null}
          </form>

          <section
            className="lead-history__impulsos-box"
            aria-label="Impulsos agendados"
          >
            <div className="lead-history__impulsos-head">
              <h2 className="lead-history__title">Impulsos agendados</h2>
              <Link
                to={`/agenda?view=diario&leadId=${lead.id}`}
                className="lead-history__impulsos"
                aria-label="Impulsos — agendar na agenda"
              >
                + IMPULSOS
              </Link>
            </div>
            {impulsosLoading ? (
              <p className="lead-history__empty">Carregando impulsos…</p>
            ) : impulsos.length === 0 ? (
              <p className="lead-history__empty">Nenhum impulso agendado.</p>
            ) : (
              <>
                {impulsos.length < 2 ? (
                  <p className="lead-history__impulso-hint" role="status">
                    Para enviar, agende pelo menos mais um impulso.
                  </p>
                ) : null}
                <ul className="lead-history__impulsos-list">
                  {impulsos.map((impulso) => {
                    const { date, time } = formatDateTime(impulso.startsAt);
                    const sendBlocked = impulsos.length < 2;
                    return (
                      <li key={impulso.id} className="lead-history__impulso-row">
                        <div className="lead-history__impulso-body">
                          <p className="lead-history__impulso-when">
                            {date} · {time}
                          </p>
                          <p className="lead-history__impulso-message">
                            {impulso.message}
                          </p>
                        </div>
                        <div className="lead-history__impulso-actions">
                          <button
                            type="button"
                            className="lead-history__impulso-edit"
                            onClick={() => setEditingImpulso(impulso)}
                          >
                            Editar
                          </button>
                          <button
                            type="button"
                            className="lead-history__impulso-delete"
                            disabled={deletingImpulsoId === impulso.id}
                            onClick={() => {
                              void handleDeleteImpulso(impulso);
                            }}
                          >
                            Apagar
                          </button>
                          {sendBlocked ? (
                            <span
                              className="lead-history__impulso-send is-blocked"
                              aria-disabled="true"
                              title="Para enviar, agende pelo menos mais um impulso."
                            >
                              Enviar
                            </span>
                          ) : (
                            <a
                              className={`lead-history__impulso-send${
                                sendingImpulsoId === impulso.id
                                  ? " is-sending"
                                  : ""
                              }`}
                              href={impulsoWhatsAppHref(lead.phone, impulso)}
                              target="_blank"
                              rel="noreferrer"
                              aria-disabled={sendingImpulsoId === impulso.id}
                              onClick={(event) => {
                                if (sendingImpulsoId) {
                                  event.preventDefault();
                                  return;
                                }
                                void handleSendImpulso(impulso);
                              }}
                            >
                              Enviar
                            </a>
                          )}
                        </div>
                      </li>
                    );
                  })}
                </ul>
              </>
            )}
          </section>

          <h2 className="lead-history__title">Apresentações rastreáveis</h2>

          {accesses.length === 0 ? (
            <p className="lead-history__empty">Nenhum acesso registrado ainda.</p>
          ) : (
            <ul className="lead-history__list">
              {accesses.map((access) => {
                const { date, time } = formatDateTime(access.at);
                return (
                  <li key={access.id} className="lead-history__item">
                    <div className="lead-history__item-head">
                      <p className="lead-history__property">{access.propertyName}</p>
                      <p className="lead-history__when">
                        {date} · {time}
                      </p>
                    </div>
                    <p className="lead-history__meta">
                      {access.opened
                        ? `Ficou ${formatDuration(access.totalSeconds)}`
                        : "Link ainda não aberto"}
                    </p>
                    <p className="lead-history__tabs">
                      {access.tabs.length === 0
                        ? "Nenhuma aba registrada"
                        : access.tabs
                            .map(
                              (tab) =>
                                `${tabLabel(tab.tabId)} (${formatDuration(tab.seconds)})`,
                            )
                            .join(" · ")}
                    </p>
                  </li>
                );
              })}
            </ul>
          )}

          <div className="lead-history__delete">
            {confirmDelete ? (
              <div className="lead-history__delete-confirm" role="alertdialog">
                <p className="lead-history__delete-question">
                  Apagar este cliente?
                </p>
                <div className="lead-history__delete-actions">
                  <button
                    type="button"
                    className="lead-history__delete-cancel"
                    disabled={deletingClient}
                    onClick={() => setConfirmDelete(false)}
                  >
                    Cancelar
                  </button>
                  <button
                    type="button"
                    className="lead-history__delete-confirm-btn"
                    disabled={deletingClient}
                    onClick={() => {
                      void handleDeleteClient();
                    }}
                  >
                    {deletingClient ? "Apagando…" : "Apagar"}
                  </button>
                </div>
              </div>
            ) : (
              <button
                type="button"
                className="lead-history__delete-btn"
                onClick={() => setConfirmDelete(true)}
              >
                Deletar cliente
              </button>
            )}
          </div>
        </section>
      </main>

      <BrokerBottomNav active="leads" leadsTo={boardReturn} />

      {editingImpulso ? (
        <ImpulsoComposer
          day={new Date(editingImpulso.startsAt)}
          hour={new Date(editingImpulso.startsAt).getHours()}
          leadId={lead.id}
          initial={editingImpulso}
          onClose={() => setEditingImpulso(null)}
          onSaved={() => {
            setEditingImpulso(null);
            void reloadImpulsos(lead.id, setImpulsos);
            void refreshAgenda().catch(() => undefined);
          }}
        />
      ) : null}
    </div>
  );
}
