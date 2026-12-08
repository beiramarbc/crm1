import { useMemo, useState, type FormEvent } from "react";
import { Link, Navigate, useNavigate, useParams } from "react-router-dom";
import { useAgenda } from "../agenda/AgendaContext";
import { useAuth } from "../auth/AuthContext";
import { BrokerBottomNav } from "../components/BrokerBottomNav";
import { PrimaryButton } from "../components/PrimaryButton";
import { TextField } from "../components/TextField";
import { usePresentations } from "../crm/PresentationsContext";
import { KANBAN_COLUMNS, type ColumnId } from "../data/kanban";
import { useLeads } from "../leads/LeadsContext";
import { useProperties } from "../properties/PropertiesContext";

export function PresentationSendPage() {
  const { propertyId = "" } = useParams();
  const { user } = useAuth();
  const { getProperty } = useProperties();
  const { leads, addClient, appendHistory } = useLeads();
  const { scheduleNextContact } = useAgenda();
  const { createSession } = usePresentations();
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

  const sortedLeads = useMemo(
    () => [...leads].sort((a, b) => a.name.localeCompare(b.name, "pt-BR")),
    [leads],
  );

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
      let createdNewLead = false;

      if (mode === "new") {
        if (!name.trim() || !phone.trim() || !campaign.trim()) {
          setError("Preencha nome, telefone e campanha.");
          return;
        }
        lead = await addClient({ name, phone, campaign, columnId });
        createdNewLead = true;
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
      void navigator.clipboard?.writeText(url).catch(() => undefined);

      if (createdNewLead) {
        const agendaEvent = await scheduleNextContact({
          leadId: lead.id,
          name: lead.name,
          phone: lead.phone,
          campaign: lead.source,
        });
        navigate(`/agenda?destaque=${agendaEvent.id}`, { replace: true });
        return;
      }

      setCreatedLink(url);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Não foi possível criar a apresentação.",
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

      <main className="new-property">
        <p className="new-property__zone">{property.name}</p>

        {createdLink ? (
          <div className="presentation-result">
            <h2>Link pronto</h2>
            <p>
              Envie este link ao lead. Quando ele abrir, você recebe aviso no
              sino e o histórico do cartão é atualizado.
            </p>
            <code className="presentation-result__link">{createdLink}</code>
            <div className="presentation-result__actions">
              <PrimaryButton
                type="button"
                onClick={() => void navigator.clipboard?.writeText(createdLink)}
              >
                Copiar link
              </PrimaryButton>
              <a
                className="presentation-result__open"
                href={createdLink}
                target="_blank"
                rel="noreferrer"
              >
                Abrir como cliente
              </a>
              <button
                type="button"
                className="presentation-result__back"
                onClick={() => navigate(`/imoveis/${property.id}`)}
              >
                Voltar à ficha
              </button>
            </div>
          </div>
        ) : (
          <form className="new-property__form" onSubmit={handleSubmit} noValidate>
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
