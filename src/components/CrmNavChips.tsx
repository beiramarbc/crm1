import { Link } from "react-router-dom";

const CHIPS = [
  { id: "bot", label: "Bot", to: "/agenda", disabled: true },
  { id: "fila", label: "Fila", to: "/agenda", disabled: true },
  { id: "inbox", label: "Inbox", to: "/agenda", disabled: true },
  { id: "kanban", label: "Kanban", to: "/inicio", disabled: false },
  { id: "follow", label: "Follow up", to: "/agenda", disabled: true },
  { id: "agenda", label: "Agenda", to: "/agenda", disabled: false },
] as const;

type CrmNavChipsProps = {
  active: "agenda" | "kanban";
};

export function CrmNavChips({ active }: CrmNavChipsProps) {
  return (
    <div className="crm-chips" role="navigation" aria-label="Módulos do CRM">
      {CHIPS.map((chip) => {
        const isActive = chip.id === active;
        if (chip.disabled) {
          return (
            <span key={chip.id} className="crm-chip crm-chip--muted">
              {chip.label}
            </span>
          );
        }
        return (
          <Link
            key={chip.id}
            to={chip.to}
            className={`crm-chip ${isActive ? "is-active" : ""}`}
            aria-current={isActive ? "page" : undefined}
          >
            {chip.label}
          </Link>
        );
      })}
    </div>
  );
}
