import { useState, type FormEvent } from "react";
import { Link, Navigate, useNavigate } from "react-router-dom";
import { api } from "../api/client";
import { useAuth } from "../auth/AuthContext";
import { PrimaryButton } from "../components/PrimaryButton";
import { TextField } from "../components/TextField";
import { KANBAN_COLUMNS, type ColumnId } from "../data/kanban";
import { useLeads } from "../leads/LeadsContext";

/** Impulso do cadastro: hoje, para o lead aparecer no filtro Hoje do CRM. */
function defaultCadastroImpulsoAt(from = new Date()): Date {
  const next = new Date(from);
  next.setSeconds(0, 0);
  return next;
}

export function NewClientPage() {
  const { user } = useAuth();
  const { addClient } = useLeads();
  const navigate = useNavigate();
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [campaign, setCampaign] = useState("");
  const [columnId, setColumnId] = useState<ColumnId>("novos-leads");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  if (!user) {
    return <Navigate to="/login" replace />;
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");

    if (!name.trim() || !phone.trim() || !campaign.trim()) {
      setError("Preencha nome, telefone e campanha.");
      return;
    }

    setSaving(true);
    try {
      const lead = await addClient({ name, phone, campaign, columnId });
      // Impulso do cadastro, no horário de agora. Não tira o cliente da aba
      // escolhida; só um impulso novo, feito pelo corretor, muda o período.
      await api.createImpulso({
        leadId: lead.id,
        startsAt: defaultCadastroImpulsoAt().toISOString(),
        message: "Novo cliente",
      });
      navigate(
        `/inicio?coluna=${encodeURIComponent(columnId)}&periodo=hoje`,
        { replace: true },
      );
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Não foi possível salvar o cliente.",
      );
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="crm-shell crm-shell--form">
      <header className="crm-topbar">
        <Link to="/inicio" className="crm-topbar__back" aria-label="Voltar">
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
        <div className="crm-topbar__brand crm-topbar__brand--center">
          <div>
            <p className="crm-topbar__title">Novo cliente</p>
            <p className="crm-topbar__subtitle">Cadastro rápido</p>
          </div>
        </div>
        <span className="crm-topbar__spacer" />
      </header>

      <main className="new-client">
        <form className="new-client__form" onSubmit={handleSubmit} noValidate>
          <TextField
            id="client-name"
            label="Nome"
            type="text"
            autoComplete="name"
            placeholder="Nome do cliente"
            value={name}
            onChange={(e) => setName(e.target.value)}
            autoFocus
          />
          <TextField
            id="client-phone"
            label="Telefone"
            type="tel"
            autoComplete="tel"
            inputMode="tel"
            placeholder="+55 (47) 99999-9999"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
          />
          <TextField
            id="client-campaign"
            label="Campanha"
            type="text"
            placeholder="Ex.: Meta Ads, Indicação, Site"
            value={campaign}
            onChange={(e) => setCampaign(e.target.value)}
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

          {error ? (
            <p className="auth-error" role="alert">
              {error}
            </p>
          ) : null}
          <PrimaryButton type="submit" disabled={saving}>
            {saving ? "Salvando…" : "Salvar cliente"}
          </PrimaryButton>
        </form>
      </main>
    </div>
  );
}
