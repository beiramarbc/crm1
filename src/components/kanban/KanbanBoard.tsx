import { KANBAN_COLUMNS, leadsByColumn } from "../../data/kanban";
import { KanbanColumn } from "./KanbanColumn";

export function KanbanBoard() {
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
