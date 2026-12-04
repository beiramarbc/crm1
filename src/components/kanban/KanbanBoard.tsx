import { KANBAN_COLUMNS } from "../../data/kanban";
import { useLeads } from "../../leads/LeadsContext";
import { KanbanColumn } from "./KanbanColumn";

export function KanbanBoard() {
  const { leadsByColumn } = useLeads();

  return (
    <div className="kanban-board" role="region" aria-label="Quadro de clientes">
      {KANBAN_COLUMNS.map((column) => (
        <KanbanColumn
          key={column.id}
          column={column}
          leads={leadsByColumn(column.id)}
        />
      ))}
    </div>
  );
}
