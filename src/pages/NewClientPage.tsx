import { useState, type FormEvent } from "react";
import { Link, Navigate, useNavigate } from "react-router-dom";
import { useAgenda } from "../agenda/AgendaContext";
import { useAuth } from "../auth/AuthContext";
import { PrimaryButton } from "../components/PrimaryButton";
import { TextField } from "../components/TextField";
import { useLeads } from "../leads/LeadsContext";

export function NewClientPage() {
  const { user } = useAuth();
  const { addClient } = useLeads();
  const { scheduleNextContact } = useAgenda();
  const navigate = useNavigate();
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [campaign, setCampaign] = useState("");
  const [error, setError] = useState("");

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

    try {
      const lead = await addClient({ name, phone, campaign });
      const agendaEvent = await scheduleNextContact({
        leadId: lead.id,
        name: lead.name,
        phone: lead.phone,
        campaign: lead.source,
      });
      navigate(`/agenda?destaque=${agendaEvent.id}`, { replace: true });
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Não foi possível salvar o cliente.",
      );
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
          {error ? (
            <p className="auth-error" role="alert">
              {error}
            </p>
          ) : null}
          <PrimaryButton type="submit">Salvar cliente</PrimaryButton>
        </form>
      </main>
    </div>
  );
}
