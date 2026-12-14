import { useEffect, useState } from "react";
import { api } from "../api/client";
import { roleLabel, useAuth, type AuthUser } from "../auth/AuthContext";
import { useAgenda } from "../agenda/AgendaContext";
import { useLeads } from "../leads/LeadsContext";

/** Filtro do Gerente: ver CRM de todos ou de um corretor. */
export function BrokerScopeFilter() {
  const { isGerente } = useAuth();
  const { brokerFilter, setBrokerFilter: setLeadsFilter } = useLeads();
  const { setBrokerFilter: setAgendaFilter } = useAgenda();
  const [brokers, setBrokers] = useState<AuthUser[]>([]);

  useEffect(() => {
    if (!isGerente) return;
    let cancelled = false;
    (async () => {
      try {
        const rows = await api.listBrokers();
        if (!cancelled) setBrokers(rows);
      } catch {
        if (!cancelled) setBrokers([]);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [isGerente]);

  if (!isGerente) return null;

  function onChange(value: string) {
    const next = value || null;
    setLeadsFilter(next);
    setAgendaFilter(next);
  }

  return (
    <label className="broker-scope">
      <span className="broker-scope__label">Ver CRM de</span>
      <select
        className="broker-scope__select"
        value={brokerFilter ?? ""}
        onChange={(e) => onChange(e.target.value)}
      >
        <option value="">Todos os corretores</option>
        {brokers.map((broker) => (
          <option key={broker.email} value={broker.email}>
            {broker.firstName || broker.email} ({roleLabel(broker.role)})
          </option>
        ))}
      </select>
    </label>
  );
}
