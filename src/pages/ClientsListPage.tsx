import { useEffect, useMemo, useState } from "react";
import { Link, Navigate } from "react-router-dom";
import { api } from "../api/client";
import { useAuth } from "../auth/AuthContext";
import { BrokerBottomNav } from "../components/BrokerBottomNav";
import {
  isAgendaScheduledImpulso,
  nextAgendaImpulso,
} from "../data/impulsos";
import {
  KANBAN_COLUMNS,
  type Lead,
  type LeadTemperature,
} from "../data/kanban";
import { useLeads } from "../leads/LeadsContext";

type ImpulsoRow = {
  leadId?: number;
  startsAt: string;
  message: string;
};

const TEMP_LABEL: Record<LeadTemperature, string> = {
  quente: "Quente",
  morno: "Morno",
  frio: "Frio",
};

function columnTitle(columnId: Lead["columnId"]): string {
  return (
    KANBAN_COLUMNS.find((column) => column.id === columnId)?.title ?? columnId
  );
}

function formatImpulsoWhen(iso: string): string {
  const value = new Date(iso);
  if (Number.isNaN(value.getTime())) return "—";
  const date = value.toLocaleDateString("pt-BR", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  });
  const time = value.toLocaleTimeString("pt-BR", {
    hour: "2-digit",
    minute: "2-digit",
  });
  return `${date} · ${time}`;
}

function nextImpulsoForLead(
  leadId: number,
  impulsos: ImpulsoRow[],
): ImpulsoRow | null {
  return nextAgendaImpulso(
    impulsos.filter(
      (row) => row.leadId === leadId && isAgendaScheduledImpulso(row),
    ),
  );
}

function normalizeName(value: string): string {
  return value.trim().toLocaleLowerCase("pt-BR");
}

export function ClientsListPage() {
  const { user, loading: authLoading } = useAuth();
  const { leads, loading: leadsLoading, brokerFilter } = useLeads();
  const [impulsos, setImpulsos] = useState<ImpulsoRow[]>([]);
  const [impulsosLoading, setImpulsosLoading] = useState(true);
  const [query, setQuery] = useState("");

  useEffect(() => {
    let cancelled = false;
    setImpulsosLoading(true);
    void api
      .listImpulsos(undefined, brokerFilter)
      .then((rows) => {
        if (cancelled) return;
        setImpulsos(
          rows.map((row) => ({
            leadId: row.leadId,
            startsAt: row.startsAt,
            message: row.message,
          })),
        );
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
  }, [leads, brokerFilter]);

  const sortedLeads = useMemo(
    () =>
      [...leads].sort((a, b) =>
        a.name.localeCompare(b.name, "pt-BR", { sensitivity: "base" }),
      ),
    [leads],
  );

  const filteredLeads = useMemo(() => {
    const needle = normalizeName(query);
    if (!needle) return sortedLeads;
    return sortedLeads.filter((lead) => {
      const nameHit = normalizeName(lead.name).includes(needle);
      const campaignHit = normalizeName(lead.source ?? "").includes(needle);
      return nameHit || campaignHit;
    });
  }, [query, sortedLeads]);

  if (authLoading) return null;
  if (!user) return <Navigate to="/login" replace />;

  const loading = leadsLoading || impulsosLoading;

  return (
    <div className="imoveis-shell imoveis-shell--form">
      <header className="imoveis-header">
        <Link to="/inicio" className="imoveis-back" aria-label="Voltar">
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
          Lista de clientes
        </h1>
        <span className="imoveis-header__spacer" />
      </header>

      <main className="clients-list">
        <label className="clients-list__search" htmlFor="clients-search">
          <span className="visually-hidden">Buscar por nome ou campanha</span>
          <input
            id="clients-search"
            type="search"
            inputMode="search"
            autoComplete="off"
            placeholder="Buscar por nome ou campanha"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
          />
        </label>

        {loading ? (
          <p className="clients-list__empty">Carregando clientes…</p>
        ) : sortedLeads.length === 0 ? (
          <p className="clients-list__empty">Nenhum cliente cadastrado.</p>
        ) : filteredLeads.length === 0 ? (
          <p className="clients-list__empty">
            Nenhum cliente com esse nome ou campanha.
          </p>
        ) : (
          <ul className="clients-list__rows">
            {filteredLeads.map((lead) => {
              const next = nextImpulsoForLead(lead.id, impulsos);
              return (
                <li key={lead.id}>
                  <Link
                    to={`/inicio/lead/${lead.id}`}
                    className="clients-list__row"
                  >
                    <div className="clients-list__row-main">
                      <p className="clients-list__name">{lead.name}</p>
                      <p className="clients-list__phone">
                        {lead.phone?.trim() || "Sem telefone"}
                      </p>
                    </div>
                    <div className="clients-list__meta">
                      <span className="clients-list__chip">
                        {columnTitle(lead.columnId)}
                      </span>
                      {lead.temperature ? (
                        <span
                          className={`clients-list__chip clients-list__chip--${lead.temperature}`}
                        >
                          {TEMP_LABEL[lead.temperature]}
                        </span>
                      ) : null}
                      {lead.source?.trim() ? (
                        <span className="clients-list__chip clients-list__chip--muted">
                          {lead.source}
                        </span>
                      ) : null}
                    </div>
                    {next ? (
                      <p className="clients-list__impulso">
                        <span className="clients-list__impulso-when">
                          {formatImpulsoWhen(next.startsAt)}
                        </span>
                        <span className="clients-list__impulso-msg">
                          {next.message}
                        </span>
                      </p>
                    ) : null}
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
      </main>

      <BrokerBottomNav active="leads" />
    </div>
  );
}
