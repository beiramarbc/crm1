import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { api } from "../../api/client";
import { KANBAN_COLUMNS, type ColumnId } from "../../data/kanban";
import { useLeads } from "../../leads/LeadsContext";
import { KanbanColumn } from "./KanbanColumn";
import {
  isImpulsoInPeriod,
  PERIOD_OPTIONS,
  type PeriodId,
} from "./periodFilter";

const COLUMN_IDS = new Set(KANBAN_COLUMNS.map((column) => column.id));

type ImpulsoRow = {
  leadId?: number;
  startsAt: string;
};

const PERIOD_IDS = new Set<PeriodId>(PERIOD_OPTIONS.map((option) => option.id));

export function KanbanBoard() {
  const { leads, leadsByColumn, moveLead } = useLeads();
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

  const onMoveLead = useCallback(
    async (leadId: number, columnId: ColumnId) => {
      await moveLead(leadId, columnId);
    },
    [moveLead],
  );

  useEffect(() => {
    let cancelled = false;
    void api
      .listImpulsos()
      .then((rows) => {
        if (cancelled) return;
        setImpulsos(
          rows.map((row) => ({
            leadId: row.leadId,
            startsAt: row.startsAt,
          })),
        );
      })
      .catch(() => {
        if (!cancelled) setImpulsos([]);
      });
    return () => {
      cancelled = true;
    };
  }, [leads]);

  const impulsosInPeriodByLead = useMemo(() => {
    const counts = new Map<number, number>();
    for (const row of impulsos) {
      if (typeof row.leadId !== "number") continue;
      if (!isImpulsoInPeriod(row.startsAt, period)) continue;
      counts.set(row.leadId, (counts.get(row.leadId) ?? 0) + 1);
    }
    return counts;
  }, [impulsos, period]);

  const visibleLeadsByColumn = useMemo(() => {
    const map = new Map<ColumnId, ReturnType<typeof leadsByColumn>>();
    for (const column of KANBAN_COLUMNS) {
      map.set(
        column.id,
        leadsByColumn(column.id).filter(
          (lead) => (impulsosInPeriodByLead.get(lead.id) ?? 0) > 0,
        ),
      );
    }
    return map;
  }, [impulsosInPeriodByLead, leadsByColumn]);

  const impulsoCountByColumn = useMemo(() => {
    const totals = new Map<ColumnId, number>();
    for (const column of KANBAN_COLUMNS) {
      const columnLeads = visibleLeadsByColumn.get(column.id) ?? [];
      const total = columnLeads.reduce(
        (sum, lead) => sum + (impulsosInPeriodByLead.get(lead.id) ?? 0),
        0,
      );
      totals.set(column.id, total);
    }
    return totals;
  }, [impulsosInPeriodByLead, visibleLeadsByColumn]);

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
            onMoveLead={onMoveLead}
          />
        ))}
      </div>
    </>
  );
}
