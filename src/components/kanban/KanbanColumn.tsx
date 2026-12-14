import type {
  ColumnId,
  KanbanColumn as Column,
  Lead,
} from "../../data/kanban";
import { impulsoLabel } from "../../data/kanban";
import { LeadCard } from "./LeadCard";

type KanbanColumnProps = {
  column: Column;
  leads: Lead[];
  impulsoCount: number;
  boardPeriod?: string;
  brokerPhotos?: Record<string, string>;
  onMoveLead: (leadId: number, columnId: ColumnId) => Promise<void>;
};

export function KanbanColumn({
  column,
  leads,
  impulsoCount,
  boardPeriod,
  brokerPhotos,
  onMoveLead,
}: KanbanColumnProps) {
  const count = leads.length;

  return (
    <section
      className="kanban-column"
      data-column-id={column.id}
      aria-labelledby={`col-${column.id}`}
    >
      <header
        className="kanban-column__header"
        style={{ backgroundColor: column.color }}
      >
        <div className="kanban-column__title-row">
          <span className="kanban-column__dot" aria-hidden="true" />
          <h2 id={`col-${column.id}`} className="kanban-column__title">
            {column.title}
          </h2>
          <span className="kanban-column__count">{count}</span>
        </div>
        <p className="kanban-column__subtitle">{impulsoLabel(impulsoCount)}</p>
      </header>

      <div className="kanban-column__body">
        {leads.length === 0 ? (
          <p className="kanban-column__empty">Nenhum contato nesta etapa.</p>
        ) : (
          leads.map((lead) => (
            <LeadCard
              key={lead.id}
              lead={lead}
              boardPeriod={boardPeriod}
              brokerPhotoUrl={
                lead.brokerEmail
                  ? brokerPhotos?.[lead.brokerEmail.toLowerCase()]
                  : undefined
              }
              onMove={onMoveLead}
            />
          ))
        )}
      </div>
    </section>
  );
}
