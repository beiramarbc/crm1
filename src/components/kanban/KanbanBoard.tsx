import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { api } from "../../api/client";
import { useAuth } from "../../auth/AuthContext";
import {
  isAgendaScheduledImpulso,
  nextAgendaImpulso,
} from "../../data/impulsos";
import { KANBAN_COLUMNS, type ColumnId } from "../../data/kanban";
import { useLeads } from "../../leads/LeadsContext";
import { KanbanColumn } from "./KanbanColumn";
import {
  isLeadVisibleInPeriod,
  PERIOD_OPTIONS,
  type PeriodId,
} from "./periodFilter";

const COLUMN_IDS = new Set(KANBAN_COLUMNS.map((column) => column.id));

type ImpulsoRow = {
  leadId?: number;
  startsAt: string;
  message: string;
};

const PERIOD_IDS = new Set<PeriodId>(PERIOD_OPTIONS.map((option) => option.id));

export function KanbanBoard() {
  const { user, isGerente } = useAuth();
  const { leads, leadsByColumn, moveLead, brokerFilter } = useLeads();
  const [brokerPhotos, setBrokerPhotos] = useState<Record<string, string>>({});
  const [params] = useSearchParams();
  const boardRef = useRef<HTMLDivElement>(null);
  const rawPeriod = params.get("periodo");
  const periodFromUrl =
    rawPeriod && PERIOD_IDS.has(rawPeriod as PeriodId)
      ? (rawPeriod as PeriodId)
      : null;
  const [period, setPeriod] = useState<PeriodId>(periodFromUrl ?? "hoje");
  const [impulsos, setImpulsos] = useState<ImpulsoRow[]>([]);
  const rawColumn = params.get("coluna");
  const focusColumn =
    rawColumn && COLUMN_IDS.has(rawColumn as ColumnId)
      ? (rawColumn as ColumnId)
      : null;

  useEffect(() => {
    if (periodFromUrl) setPeriod(periodFromUrl);
  }, [periodFromUrl]);

  useEffect(() => {
    if (!isGerente) {
      setBrokerPhotos({});
      return;
    }
    let cancelled = false;
    void api
      .listBrokers()
      .then((rows) => {
        if (cancelled) return;
        const next: Record<string, string> = {};
        for (const row of rows) {
          if (row.photoUrl) next[row.email.toLowerCase()] = row.photoUrl;
        }
        if (user?.email && user.photoUrl) {
          next[user.email.toLowerCase()] = user.photoUrl;
        }
        setBrokerPhotos(next);
      })
      .catch(() => {
        if (!cancelled) setBrokerPhotos({});
      });
    return () => {
      cancelled = true;
    };
  }, [isGerente, user?.email, user?.photoUrl]);

  const onMoveLead = useCallback(
    async (leadId: number, columnId: ColumnId) => {
      await moveLead(leadId, columnId);
    },
    [moveLead],
  );

  useEffect(() => {
    let cancelled = false;
    void api
      .listImpulsos(undefined, brokerFilter)
      .then((rows) => {
        if (cancelled) return;
        setImpulsos(
          rows
            .filter(isAgendaScheduledImpulso)
            .map((row) => ({
              leadId: row.leadId,
              startsAt: row.startsAt,
              message: row.message,
            })),
        );
      })
      .catch(() => {
        if (!cancelled) setImpulsos([]);
      });
    return () => {
      cancelled = true;
    };
  }, [leads, brokerFilter]);

  const nextImpulsoByLead = useMemo(() => {
    const byLead = new Map<number, ImpulsoRow[]>();
    for (const row of impulsos) {
      if (typeof row.leadId !== "number") continue;
      const list = byLead.get(row.leadId) ?? [];
      list.push(row);
      byLead.set(row.leadId, list);
    }
    const next = new Map<number, ImpulsoRow>();
    for (const [leadId, rows] of byLead) {
      const upcoming = nextAgendaImpulso(rows);
      if (upcoming) next.set(leadId, upcoming);
    }
    return next;
  }, [impulsos]);

  const leadsVisibleInPeriod = useMemo(() => {
    const visible = new Set<number>();
    for (const lead of leads) {
      const next = nextImpulsoByLead.get(lead.id);
      if (isLeadVisibleInPeriod(next?.startsAt, period)) {
        visible.add(lead.id);
      }
    }
    return visible;
  }, [leads, nextImpulsoByLead, period]);

  const visibleLeadsByColumn = useMemo(() => {
    const map = new Map<ColumnId, ReturnType<typeof leadsByColumn>>();
    for (const column of KANBAN_COLUMNS) {
      map.set(
        column.id,
        leadsByColumn(column.id).filter((lead) =>
          leadsVisibleInPeriod.has(lead.id),
        ),
      );
    }
    return map;
  }, [leadsVisibleInPeriod, leadsByColumn]);

  const impulsoCountByColumn = useMemo(() => {
    const totals = new Map<ColumnId, number>();
    for (const column of KANBAN_COLUMNS) {
      const columnLeads = visibleLeadsByColumn.get(column.id) ?? [];
      totals.set(column.id, columnLeads.length);
    }
    return totals;
  }, [visibleLeadsByColumn]);

  useEffect(() => {
    if (!focusColumn || !boardRef.current) return;
    const target = boardRef.current.querySelector<HTMLElement>(
      `[data-column-id="${focusColumn}"]`,
    );
    if (!target) return;
    // Sem smooth: ao voltar do histórico a coluna do cliente já aparece.
    target.scrollIntoView({
      behavior: "auto",
      inline: "start",
      block: "nearest",
    });
  }, [focusColumn]);

  return (
    <>
      <div
        className="period-filter"
        role="tablist"
        aria-label="Filtrar por período dos impulsos"
      >
        {PERIOD_OPTIONS.map((option) => {
          const selected = period === option.id;
          return (
            <button
              key={option.id}
              type="button"
              role="tab"
              aria-selected={selected}
              className={`period-filter__btn${selected ? " is-selected" : ""}`}
              onClick={() => setPeriod(option.id)}
            >
              {option.label}
            </button>
          );
        })}
      </div>
      <div
        ref={boardRef}
        className="kanban-board"
        role="region"
        aria-label="Quadro de clientes"
      >
        {KANBAN_COLUMNS.map((column) => (
          <KanbanColumn
            key={column.id}
            column={column}
            leads={visibleLeadsByColumn.get(column.id) ?? []}
            impulsoCount={impulsoCountByColumn.get(column.id) ?? 0}
            boardPeriod={period}
            brokerPhotos={isGerente ? brokerPhotos : undefined}
            onMoveLead={onMoveLead}
          />
        ))}
      </div>
    </>
  );
}
