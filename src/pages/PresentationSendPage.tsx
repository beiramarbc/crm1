import { useMemo, useRef, useState, type FormEvent } from "react";
import { Link, Navigate, useNavigate, useParams } from "react-router-dom";
import { useAgenda } from "../agenda/AgendaContext";
import { api } from "../api/client";
import { useAuth } from "../auth/AuthContext";
import { BrokerBottomNav } from "../components/BrokerBottomNav";
import { PrimaryButton } from "../components/PrimaryButton";
import { TextField } from "../components/TextField";
import {
  usePresentations,
  type TabVisit,
} from "../crm/PresentationsContext";
import { KANBAN_COLUMNS, type ColumnId, whatsappUrl } from "../data/kanban";
import { PROPERTY_TAB_DEFS } from "../data/properties";
import { useLeads } from "../leads/LeadsContext";
import { useProperties } from "../properties/PropertiesContext";

function HistoryWhatsAppIcon() {
  return (
    <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true">
      <path
        fill="currentColor"
        d="M12.04 2c-5.46 0-9.9 4.43-9.9 9.9 0 1.74.45 3.44 1.32 4.94L2 22l5.3-1.39a9.87 9.87 0 0 0 4.74 1.21h.01c5.46 0 9.9-4.44 9.9-9.9C22 6.44 17.5 2 12.04 2zm5.78 14.15c-.24.68-1.4 1.25-1.93 1.33-.5.07-1.13.1-1.82-.11-.42-.13-.96-.31-1.66-.61-2.92-1.26-4.82-4.2-4.96-4.4-.14-.19-1.15-1.53-1.15-2.92 0-1.39.73-2.07.99-2.36.26-.29.57-.36.76-.36h.55c.17 0 .41-.06.64.49.24.57.81 1.98.88 2.12.07.14.12.31.02.5-.1.19-.14.31-.28.48-.14.17-.3.38-.43.51-.14.14-.29.29-.12.57.17.28.75 1.24 1.61 2.01 1.11.99 2.04 1.3 2.33 1.44.29.14.45.12.62-.07.17-.19.72-.84.91-1.13.19-.28.39-.24.65-.14.26.1 1.66.78 1.95.93.29.14.48.21.55.33.07.12.07.68-.17 1.36z"
      />
    </svg>
  );
}

function formatDuration(totalSeconds: number): string {
  if (totalSeconds < 1) return "0s";
  if (totalSeconds < 60) return `${totalSeconds}s`;
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return seconds > 0 ? `${minutes}min ${seconds}s` : `${minutes}min`;
}

function tabLabel(tabId: string): string {
  return (
    PROPERTY_TAB_DEFS.find((tab) => tab.id === tabId)?.title ?? tabId
  );
}

function summarizeVisits(visits: TabVisit[]): {
  totalSeconds: number;
  tabsLine: string;
} {
  const byTab = new Map<string, number>();
  for (const visit of visits) {
    byTab.set(visit.tabId, (byTab.get(visit.tabId) ?? 0) + visit.seconds);
  }
  const totalSeconds = [...byTab.values()].reduce((sum, n) => sum + n, 0);
  const tabsLine =
    byTab.size === 0
      ? "Ainda não abriu abas"
      : [...byTab.entries()]
          .map(([id, seconds]) => `${tabLabel(id)} (${formatDuration(seconds)})`)
          .join(" · ");
  return { totalSeconds, tabsLine };
}

export function PresentationSendPage() {
  const { propertyId = "" } = useParams();
  const { user } = useAuth();
  const { getProperty } = useProperties();
  const { leads, addClient, appendHistory } = useLeads();
  const { refresh: refreshAgenda } = useAgenda();
  const { createSession, sessions, getVisits } = usePresentations();
  const navigate = useNavigate();
  const property = getProperty(propertyId);

  const [mode, setMode] = useState<"pick" | "new">("pick");
  const [selectedLeadId, setSelectedLeadId] = useState<number | "">("");
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [campaign, setCampaign] = useState("");
  const [columnId, setColumnId] = useState<ColumnId>("novos-leads");
  const [error, setError] = useState("");
  const [createdLink, setCreatedLink] = useState("");
  const [createdLeadId, setCreatedLeadId] = useState<number | null>(null);
  const [createdLeadPhone, setCreatedLeadPhone] = useState("");
  const [createdLeadName, setCreatedLeadName] = useState("");
  const [finishing, setFinishing] = useState(false);
  const finishingRef = useRef(false);

  const sortedLeads = useMemo(
    () => [...leads].sort((a, b) => a.name.localeCompare(b.name, "pt-BR")),
    [leads],
  );

  const recentShares = useMemo(() => {
    return sessions
      .filter((session) => session.propertyId === propertyId)
      .slice(0, 5)
      .map((session) => {
        const visits = getVisits(session.token);
        const summary = summarizeVisits(visits);
        const phone =
          leads.find((lead) => lead.id === session.leadId)?.phone?.trim() ?? "";
        return {
          token: session.token,
          leadName: session.leadName,
          phone,
          opened: Boolean(session.openedAt),
          ...summary,
        };
      });
  }, [sessions, propertyId, getVisits, leads]);

  if (!user) {
    return <Navigate to="/login" replace />;
  }

  if (!property) {
    return <Navigate to="/imoveis" replace />;
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");

    try {
      let lead =
        mode === "pick" && selectedLeadId !== ""
          ? leads.find((item) => item.id === selectedLeadId)
          : undefined;

      if (mode === "new") {
        if (!name.trim() || !phone.trim() || !campaign.trim()) {
          setError("Preencha nome, telefone e campanha.");
          return;
        }
        lead = await addClient({ name, phone, campaign, columnId });
      }

      if (!lead) {
        setError("Escolha um lead ou cadastre um novo.");
        return;
      }

      const brokerPhone = user?.phone?.trim() ?? "";
      if (!brokerPhone) {
        setError(
          "Seu cadastro ainda não tem telefone. Faça o cadastro de novo incluindo o telefone do corretor.",
        );
        return;
      }

      const session = await createSession({
        propertyId: property!.id,
        propertyName: property!.name,
        leadId: lead.id,
        leadName: lead.name,
        brokerPhone,
      });

      await appendHistory(lead.id, {
        kind: "presentation_sent",
        summary: `Apresentação de ${property!.name} enviada`,
        propertyId: property!.id,
        propertyName: property!.name,
      });

      const url = `${window.location.origin}/p/${session.token}`;
      setCreatedLeadId(lead.id);
      setCreatedLeadPhone(lead.phone.trim());
      setCreatedLeadName(lead.name.trim());
      setCreatedLink(url);
      finishingRef.current = false;
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Não foi possível criar a apresentação.",
      );
    }
  }

  const whatsAppShareHref =
    createdLink && createdLeadPhone
      ? `${whatsappUrl(createdLeadPhone)}?text=${encodeURIComponent(
          `Olá${createdLeadName ? ` ${createdLeadName}` : ""}! Segue a apresentação: ${createdLink}`,
        )}`
      : "";

  async function finishSharing() {
    if (!createdLeadId || !createdLink || !property) return;
    if (finishingRef.current) return;
    finishingRef.current = true;
    setFinishing(true);
    setError("");
    try {
      await api.createImpulso({
        leadId: createdLeadId,
        startsAt: new Date().toISOString(),
        message: `Apresentação compartilhada: ${property.name}`,
        presentationLink: createdLink,
      });
      void refreshAgenda().catch(() => undefined);
      // Sempre na mesma aba do CRM — nunca window.open (no celular vira about:blank).
      navigate(`/inicio/lead/${createdLeadId}`, { replace: true });
    } catch (err) {
      finishingRef.current = false;
      setFinishing(false);
      setError(
        err instanceof Error
          ? err.message
          : "Não foi possível registrar o impulso da apresentação.",
      );
    }
  }

  return (
    <div className="imoveis-shell imoveis-shell--form">
      <header className="imoveis-header">
        <Link
          to={`/imoveis/${property.id}`}
          className="imoveis-back"
          aria-label="Voltar"
        >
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
          Apresentação
        </h1>
        <span className="imoveis-header__spacer" />
      </header>

      <main
        className={`new-property${mode === "new" && !createdLink ? " new-property--new-lead" : ""}`}
      >
        <p className="new-property__zone">{property.name}</p>

        {createdLink ? (
          <div className="presentation-result">
            <h2>Apresentação rastreável pronta</h2>
            <p>
              Envie este link ao lead. Quando ele abrir, você recebe aviso no
              sino e o histórico do cartão é atualizado.
            </p>
            <code className="presentation-result__link">{createdLink}</code>
            {error ? (
              <p className="auth-error" role="alert">
                {error}
              </p>
            ) : null}
            <div className="presentation-result__actions">
              <PrimaryButton
                type="button"
                disabled={finishing}
                onClick={() => {
                  void navigator.clipboard?.writeText(createdLink).catch(
                    () => undefined,
                  );
                  void finishSharing();
                }}
              >
                {finishing ? "Abrindo histórico…" : "Copiar link"}
              </PrimaryButton>
              {whatsAppShareHref ? (
                <a
                  className={`presentation-result__open${finishing ? " is-disabled" : ""}`}
                  href={whatsAppShareHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-disabled={finishing || undefined}
                  onClick={(event) => {
                    if (finishing) {
                      event.preventDefault();
                      return;
                    }
                    // O <a target="_blank"> abre o WhatsApp em outra aba (gesto do usuário).
                    // Nesta aba só registramos o impulso e vamos ao histórico.
                    void finishSharing();
                  }}
                >
                  <HistoryWhatsAppIcon />
                  Enviar para o cliente
                </a>
              ) : (
                <button
                  type="button"
                  className="presentation-result__open"
                  disabled={finishing}
                  onClick={() => {
                    void finishSharing();
                  }}
                >
                  <HistoryWhatsAppIcon />
                  Enviar para o cliente
                </button>
              )}
            </div>
          </div>
        ) : (
          <form
            className={`new-property__form${mode === "new" ? " new-property__form--new-lead" : ""}`}
            onSubmit={handleSubmit}
            noValidate
          >
            <div className="presentation-modes">
              <button
                type="button"
                className={mode === "pick" ? "is-active" : ""}
                onClick={() => setMode("pick")}
              >
                Lead existente
              </button>
              <button
                type="button"
                className={mode === "new" ? "is-active" : ""}
                onClick={() => setMode("new")}
              >
                Novo lead
              </button>
            </div>

            {mode === "pick" ? (
              <label className="field" htmlFor="lead-pick">
                <span className="field__label">Cliente</span>
                <select
                  id="lead-pick"
                  className="field__input"
                  value={selectedLeadId}
                  onChange={(e) =>
                    setSelectedLeadId(
                      e.target.value ? Number(e.target.value) : "",
                    )
                  }
                >
                  <option value="">Selecione um lead</option>
                  {sortedLeads.map((lead) => (
                    <option key={lead.id} value={lead.id}>
                      {lead.name} · {lead.phone}
                    </option>
                  ))}
                </select>
              </label>
            ) : (
              <>
                <TextField
                  id="pres-name"
                  label="Nome"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Nome do cliente"
                />
                <TextField
                  id="pres-phone"
                  label="Telefone"
                  type="tel"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="+55 (47) 99999-9999"
                />
                <TextField
                  id="pres-campaign"
                  label="Campanha"
                  value={campaign}
                  onChange={(e) => setCampaign(e.target.value)}
                  placeholder="Ex.: Meta Ads"
                />
                <fieldset className="new-client__stage">
                  <legend className="new-client__stage-label">Etapa do CRM</legend>
                  <div
                    className="new-client__stage-grid"
                    role="radiogroup"
                    aria-label="Etapa do CRM"
                  >
                    {KANBAN_COLUMNS.map((column) => {
                      const selected = columnId === column.id;
                      return (
                        <button
                          key={column.id}
                          type="button"
                          role="radio"
                          aria-checked={selected}
                          className={`new-client__stage-btn ${selected ? "is-selected" : ""}`}
                          style={
                            selected
                              ? {
                                  borderColor: column.color,
                                  backgroundColor: column.color,
                                }
                              : undefined
                          }
                          onClick={() => setColumnId(column.id)}
                        >
                          {column.title}
                        </button>
                      );
                    })}
                  </div>
                </fieldset>
              </>
            )}

            {error ? (
              <p className="auth-error" role="alert">
                {error}
              </p>
            ) : null}
            <PrimaryButton type="submit">Gerar apresentação</PrimaryButton>

            {mode === "pick" ? (
              <section
                className="presentation-history"
                aria-label="Últimos compartilhamentos"
              >
                <h2 className="presentation-history__title">
                  Últimos compartilhamentos
                </h2>
                {recentShares.length === 0 ? (
                  <p className="presentation-history__empty">
                    Nenhum compartilhamento ainda
                  </p>
                ) : (
                  <ul className="presentation-history__list">
                    {recentShares.map((share) => (
                      <li key={share.token} className="presentation-history__item">
                        <div className="presentation-history__head">
                          <p className="presentation-history__name">
                            {share.leadName}
                          </p>
                          {share.phone ? (
                            <a
                              className="presentation-history__whatsapp"
                              href={whatsappUrl(share.phone)}
                              target="_blank"
                              rel="noreferrer"
                              aria-label={`WhatsApp de ${share.leadName}`}
                            >
                              <HistoryWhatsAppIcon />
                            </a>
                          ) : null}
                        </div>
                        <p className="presentation-history__meta">
                          {share.opened
                            ? `Ficou ${formatDuration(share.totalSeconds)}`
                            : "Link ainda não aberto"}
                        </p>
                        <p className="presentation-history__tabs">
                          {share.tabsLine}
                        </p>
                      </li>
                    ))}
                  </ul>
                )}
              </section>
            ) : null}
          </form>
        )}
      </main>

      <BrokerBottomNav
        mode="property"
        propertyId={property.id}
        active="apresentacao"
      />
    </div>
  );
}
