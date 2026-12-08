import { useCallback, useEffect, useRef } from "react";
import { useSearchParams } from "react-router-dom";
import { KANBAN_COLUMNS, type ColumnId } from "../../data/kanban";
import { useLeads } from "../../leads/LeadsContext";
import { KanbanColumn } from "./KanbanColumn";

const COLUMN_IDS = new Set(KANBAN_COLUMNS.map((column) => column.id));

export function KanbanBoard() {
  const { leadsByColumn, moveLead } = useLeads();
  const [params] = useSearchParams();
  const boardRef = useRef<HTMLDivElement>(null);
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
          onMoveLead={onMoveLead}
        />
      ))}
    </div>
  );
}
