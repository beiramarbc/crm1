import { useEffect, useState, type FormEvent } from "react";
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
import type { TabVisit } from "../crm/PresentationsContext";
import type { VitrineVisit } from "../crm/VitrinesContext";
import {
  KANBAN_COLUMNS,
  type ColumnId,
  telUrl,
  whatsappUrl,
} from "../data/kanban";
import { PROPERTY_TAB_DEFS, ZONE_LABELS } from "../data/properties";
import { useLeads } from "../leads/LeadsContext";

type LeadImpulso = {
  id: string;
  startsAt: string;
  message: string;
  presentationLink?: string;
  mediaUrl?: string;
};

type LeadPresentation = {
  token: string;
  propertyId: string;
  propertyName: string;
  createdAt: string;
  openedAt?: string;
  visits: TabVisit[];
};

type LeadVitrineTrack = {
  token: string;
  zone?: string;
  createdAt: string;
  openedAt?: string;
  visits: VitrineVisit[];
};

type TrackEvent = {
  id: string;
  at: string;
  title: string;
  detail: string;
  seconds?: number;
};

/** Só impulsos criados na agenda — exclui cadastro automático e registros de compartilhamento. */
function isAgendaScheduledImpulso(row: {
  message: string;
}): boolean {
  const message = row.message.trim();
  if (message === "Próximo contato") return false;
  if (message.startsWith("Apresentação compartilhada:")) return false;
  if (message.startsWith("Vitrine compartilhada:")) return false;
  return true;
}

function reloadImpulsos(
  leadId: number,
  setImpulsos: (rows: LeadImpulso[]) => void,
) {
  return api
    .listImpulsos(leadId)
    .then((rows) =>
      setImpulsos(rows.filter(isAgendaScheduledImpulso)),
    )
    .catch(() => setImpulsos([]));
}

function reloadPresentations(
  leadId: number,
  setPresentations: (rows: LeadPresentation[]) => void,
) {
  return api
    .listPresentations()
    .then((rows) =>
      setPresentations(
        rows
          .filter((row) => row.leadId === leadId)
          .map((row) => ({
            token: row.token,
            propertyId: row.propertyId,
            propertyName: row.propertyName,
            createdAt: row.createdAt,
            openedAt: row.openedAt,
            visits: row.visits ?? [],
          })),
      ),
    )
    .catch(() => setPresentations([]));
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

function formatDuration(totalSeconds: number): string {
  if (totalSeconds < 1) return "0s";
  if (totalSeconds < 60) return `${totalSeconds}s`;
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return seconds > 0 ? `${minutes}min ${seconds}s` : `${minutes}min`;
}

function tabLabel(tabId: string): string {
  return PROPERTY_TAB_DEFS.find((tab) => tab.id === tabId)?.title ?? tabId;
}

function zoneLabel(zone?: string): string {
  if (
    zone === "frente-mar" ||
    zone === "quadra-mar" ||
    zone === "segunda-quadra"
  ) {
    return ZONE_LABELS[zone];
  }
  return zone?.trim() || "Vitrine";
}

function buildPresentationTrackEvents(
  presentation: LeadPresentation,
  vitrines: LeadVitrineTrack[],
  names: Record<string, string>,
): TrackEvent[] {
  const events: TrackEvent[] = [];
  if (presentation.openedAt) {
    events.push({
      id: `open-${presentation.token}`,
      at: presentation.openedAt,
      title: "Abriu a apresentação",
      detail: presentation.propertyName,
    });
  }
  for (const [index, visit] of presentation.visits.entries()) {
    events.push({
      id: `pres-${presentation.token}-${index}-${visit.at}`,
      at: visit.at,
      title: tabLabel(visit.tabId),
      detail: `Página do imóvel · ${presentation.propertyName}`,
      seconds: visit.seconds,
    });
  }
  for (const vitrine of vitrines) {
    if (vitrine.openedAt) {
      events.push({
        id: `vopen-${vitrine.token}`,
        at: vitrine.openedAt,
        title: "Abriu a vitrine",
        detail: `Site Beira Mar BC · ${zoneLabel(vitrine.zone)}`,
      });
    }
    for (const [index, visit] of vitrine.visits.entries()) {
      const propertyName = visit.propertyId
        ? names[visit.propertyId] ?? "Imóvel"
        : null;
      events.push({
        id: `vit-${vitrine.token}-${index}-${visit.at}`,
        at: visit.at,
        title: propertyName ? `Viu ${propertyName}` : "Navegou na vitrine",
        detail: `Site Beira Mar BC · ${zoneLabel(visit.zone ?? vitrine.zone)}`,
        seconds: visit.seconds,
      });
    }
  }
  return events.sort(
    (a, b) => new Date(a.at).getTime() - new Date(b.at).getTime(),
  );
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
  const [presentations, setPresentations] = useState<LeadPresentation[]>([]);
  const [presentationsLoading, setPresentationsLoading] = useState(false);
  const [vitrineTracks, setVitrineTracks] = useState<LeadVitrineTrack[]>([]);
  const [propertyNames, setPropertyNames] = useState<Record<string, string>>(
    {},
  );
  const [trackingPresentation, setTrackingPresentation] =
    useState<LeadPresentation | null>(null);
  const [confirmingPresentationToken, setConfirmingPresentationToken] =
    useState<string | null>(null);
  const [deletingPresentationToken, setDeletingPresentationToken] = useState<
    string | null
  >(null);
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
        if (!cancelled) {
          setImpulsos(rows.filter(isAgendaScheduledImpulso));
        }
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

  useEffect(() => {
    if (!lead?.id) {
      setPresentations([]);
      setVitrineTracks([]);
      return;
    }
    let cancelled = false;
    setPresentationsLoading(true);
    void Promise.all([
      reloadPresentations(lead.id, (rows) => {
        if (!cancelled) setPresentations(rows);
      }),
      api
        .listVitrines()
        .then((rows) => {
          if (cancelled) return;
          setVitrineTracks(
            rows
              .filter((row) => row.leadId === lead.id)
              .map((row) => ({
                token: row.token,
                zone: row.zone,
                createdAt: row.createdAt,
                openedAt: row.openedAt,
                visits: row.visits ?? [],
              })),
          );
        })
        .catch(() => {
          if (!cancelled) setVitrineTracks([]);
        }),
      api
        .listProperties()
        .then((rows) => {
          if (cancelled) return;
          setPropertyNames(
            Object.fromEntries(rows.map((row) => [row.id, row.name])),
          );
        })
        .catch(() => {
          if (!cancelled) setPropertyNames({});
        }),
    ]).finally(() => {
      if (!cancelled) setPresentationsLoading(false);
    });
    return () => {
      cancelled = true;
    };
  }, [lead?.id]);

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

  async function openPresentationTracking(presentation: LeadPresentation) {
    setTrackingPresentation(presentation);
    try {
      const bundle = await api.getPresentation(presentation.token);
      const refreshed: LeadPresentation = {
        token: presentation.token,
        propertyId: bundle.session.propertyId || presentation.propertyId,
        propertyName:
          bundle.session.propertyName || presentation.propertyName,
        createdAt: bundle.session.createdAt || presentation.createdAt,
        openedAt: bundle.session.openedAt,
        visits: bundle.visits ?? [],
      };
      setTrackingPresentation(refreshed);
      setPresentations((current) =>
        current.map((row) =>
          row.token === presentation.token ? refreshed : row,
        ),
      );
    } catch {
      // Mantém o que já estava listado.
    }
  }

  async function handleDeletePresentation(presentation: LeadPresentation) {
    if (!lead || deletingPresentationToken) return;
    if (confirmingPresentationToken !== presentation.token) {
      setConfirmingPresentationToken(presentation.token);
      return;
    }
    setDeletingPresentationToken(presentation.token);
    setPresentations((current) =>
      current.filter((row) => row.token !== presentation.token),
    );
    setConfirmingPresentationToken(null);
    try {
      await api.deletePresentation(presentation.token);
    } catch (err) {
      setPresentations((current) =>
        [...current, presentation].sort(
          (a, b) =>
            new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
        ),
      );
      setError(
        err instanceof Error
          ? err.message
          : "Não foi possível apagar a apresentação.",
      );
    } finally {
      setDeletingPresentationToken(null);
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

          <section
            className="lead-history__impulsos-box"
            aria-label="Apresentações rastreáveis"
          >
            <div className="lead-history__impulsos-head">
              <h2 className="lead-history__title">Apresentações rastreáveis</h2>
              <Link
                className="lead-history__impulsos"
                to="/imoveis"
                aria-label="Abrir galerias para enviar apresentação rastreável"
              >
                Enviar link
              </Link>
            </div>
            {presentationsLoading ? (
              <p className="lead-history__empty">Carregando apresentações…</p>
            ) : presentations.length === 0 ? (
              <p className="lead-history__empty">
                Nenhum acesso registrado ainda.
              </p>
            ) : (
              <ul className="lead-history__impulsos-list">
                {presentations.map((presentation) => {
                  const { date, time } = formatDateTime(presentation.createdAt);
                  const confirming =
                    confirmingPresentationToken === presentation.token;
                  const opened = Boolean(presentation.openedAt);
                  const visitSeconds = presentation.visits.reduce(
                    (sum, visit) => sum + visit.seconds,
                    0,
                  );
                  return (
                    <li
                      key={presentation.token}
                      className="lead-history__impulso-row"
                    >
                      <button
                        type="button"
                        className="lead-history__impulso-body lead-history__impulso-body--button"
                        onClick={() => {
                          void openPresentationTracking(presentation);
                        }}
                      >
                        <p className="lead-history__impulso-when">
                          {date} · {time}
                        </p>
                        <p className="lead-history__impulso-message">
                          {presentation.propertyName}
                        </p>
                        <p
                          className={`lead-history__open-status${
                            opened ? " is-open" : " is-closed"
                          }`}
                        >
                          {opened
                            ? `Abriu${visitSeconds > 0 ? ` · ${formatDuration(visitSeconds)}` : ""}`
                            : "Não abriu"}
                        </p>
                      </button>
                      <div className="lead-history__impulso-actions">
                        {confirming ? (
                          <>
                            <button
                              type="button"
                              className="lead-history__impulso-edit"
                              onClick={() =>
                                setConfirmingPresentationToken(null)
                              }
                            >
                              Cancelar
                            </button>
                            <button
                              type="button"
                              className="lead-history__impulso-delete"
                              disabled={
                                deletingPresentationToken ===
                                presentation.token
                              }
                              onClick={() => {
                                void handleDeletePresentation(presentation);
                              }}
                            >
                              Confirmar
                            </button>
                          </>
                        ) : (
                          <button
                            type="button"
                            className="lead-history__impulso-delete"
                            disabled={
                              deletingPresentationToken === presentation.token
                            }
                            onClick={() => {
                              void handleDeletePresentation(presentation);
                            }}
                          >
                            Apagar
                          </button>
                        )}
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>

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

      {trackingPresentation ? (
        <div className="lead-track-overlay" role="dialog" aria-modal="true">
          <div className="lead-track-card">
            <header className="lead-track-card__head">
              <div>
                <p className="lead-track-card__eyebrow">Rastreio</p>
                <h2 className="lead-track-card__title">
                  {trackingPresentation.propertyName}
                </h2>
              </div>
              <button
                type="button"
                className="lead-track-card__close"
                aria-label="Fechar rastreio"
                onClick={() => setTrackingPresentation(null)}
              >
                Fechar
              </button>
            </header>
            <p
              className={`lead-history__open-status${
                trackingPresentation.openedAt ? " is-open" : " is-closed"
              }`}
            >
              {trackingPresentation.openedAt
                ? (() => {
                    const opened = formatDateTime(trackingPresentation.openedAt);
                    return `Abriu em ${opened.date} · ${opened.time}`;
                  })()
                : "Cliente ainda não abriu o link"}
            </p>
            {(() => {
              const events = buildPresentationTrackEvents(
                trackingPresentation,
                vitrineTracks,
                propertyNames,
              );
              const totalSeconds = events.reduce(
                (sum, event) => sum + (event.seconds ?? 0),
                0,
              );
              return (
                <>
                  <p className="lead-track-card__total">
                    Tempo total: {formatDuration(totalSeconds)}
                  </p>
                  {events.length === 0 ? (
                    <p className="lead-history__empty">
                      Nenhum movimento registrado ainda.
                    </p>
                  ) : (
                    <ul className="lead-track-list">
                      {events.map((event) => {
                        const when = formatDateTime(event.at);
                        return (
                          <li key={event.id} className="lead-track-list__item">
                            <div className="lead-track-list__when">
                              {when.date} · {when.time}
                            </div>
                            <div className="lead-track-list__title">
                              {event.title}
                              {event.seconds != null ? (
                                <span> · {formatDuration(event.seconds)}</span>
                              ) : null}
                            </div>
                            <div className="lead-track-list__detail">
                              {event.detail}
                            </div>
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </>
              );
            })()}
          </div>
        </div>
      ) : null}
    </div>
  );
}
