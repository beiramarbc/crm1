import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { api } from "../../api/client";
import { KANBAN_COLUMNS, type ColumnId } from "../../data/kanban";
import { useLeads } from "../../leads/LeadsContext";
import { KanbanColumn } from "./KanbanColumn";

const COLUMN_IDS = new Set(KANBAN_COLUMNS.map((column) => column.id));

export function KanbanBoard() {
  const { leads, leadsByColumn, moveLead } = useLeads();
  const [params] = useSearchParams();
  const boardRef = useRef<HTMLDivElement>(null);
  const [impulsosByLead, setImpulsosByLead] = useState<Map<number, number>>(
    () => new Map(),
  );
  const rawColumn = params.get("coluna");
  const focusColumn =
    rawColumn && COLUMN_IDS.has(rawColumn as ColumnId)
      ? (rawColumn as ColumnId)
      : null;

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
        const counts = new Map<number, number>();
        for (const row of rows) {
          if (typeof row.leadId !== "number") continue;
          counts.set(row.leadId, (counts.get(row.leadId) ?? 0) + 1);
        }
        setImpulsosByLead(counts);
      })
      .catch(() => {
        if (!cancelled) setImpulsosByLead(new Map());
      });
    return () => {
      cancelled = true;
    };
  }, [leads]);

  const impulsoCountByColumn = useMemo(() => {
    const totals = new Map<ColumnId, number>();
    for (const column of KANBAN_COLUMNS) {
      const columnLeads = leadsByColumn(column.id);
      const total = columnLeads.reduce(
        (sum, lead) => sum + (impulsosByLead.get(lead.id) ?? 0),
        0,
      );
      totals.set(column.id, total);
    }
    return totals;
  }, [impulsosByLead, leadsByColumn]);

  useEffect(() => {
    if (!focusColumn || !boardRef.current) return;
    const target = boardRef.current.querySelector<HTMLElement>(
      `[data-column-id="${focusColumn}"]`,
    );
    if (!target) return;
    target.scrollIntoView({
      behavior: "smooth",
      inline: "start",
      block: "nearest",
    });
  }, [focusColumn]);

  return (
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
          leads={leadsByColumn(column.id)}
          impulsoCount={impulsoCountByColumn.get(column.id) ?? 0}
          onMoveLead={onMoveLead}
        />
      ))}
    </div>
  );
}
