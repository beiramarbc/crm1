import { Link } from "react-router-dom";
import type { AgendaEvent } from "../agenda/AgendaContext";

function startOfDay(date: Date): Date {
  const d = new Date(date);
  d.setHours(0, 0, 0, 0);
  return d;
}

/** Ex.: "14 horas" ou "14h30" */
function formatHourLabel(iso: string): string {
  const date = new Date(iso);
  const hours = date.getHours();
  const minutes = date.getMinutes();
  if (minutes === 0) return `${hours} horas`;
  return `${hours}h${String(minutes).padStart(2, "0")}`;
}

function formatDayLabel(iso: string): string {
  const day = startOfDay(new Date(iso));
  const today = startOfDay(new Date());
  const diffDays = Math.round(
    (day.getTime() - today.getTime()) / (24 * 60 * 60 * 1000),
  );
  if (diffDays === 0) return "hoje";
  if (diffDays === 1) return "amanhã";
  return new Date(iso)
    .toLocaleDateString("pt-BR", {
      weekday: "short",
      day: "2-digit",
      month: "short",
    })
    .replace(/\.$/, "")
    .toLowerCase();
}

function taskLabel(event: AgendaEvent): string {
  const campaign = event.campaign?.trim();
  if (
    campaign &&
    !/^meta(\s+ads)?$/i.test(campaign) &&
    !/^instagram$/i.test(campaign) &&
    !/^site$/i.test(campaign)
  ) {
    return campaign;
  }
  return "Próximo contato";
}

/** Todas as tarefas futuras, da mais próxima à mais distante. */
export function upcomingAgendaAvisos(events: AgendaEvent[]): AgendaEvent[] {
  const now = Date.now() - 60_000;
  return [...events]
    .filter((event) => new Date(event.startsAt).getTime() >= now)
    .sort(
      (a, b) =>
        new Date(a.startsAt).getTime() - new Date(b.startsAt).getTime(),
    );
}

export function formatAvisoLine(event: AgendaEvent): string {
  return [
    formatDayLabel(event.startsAt),
    formatHourLabel(event.startsAt),
    event.title.trim(),
    taskLabel(event),
  ].join(", ");
}

type AvisosPanelProps = {
  events: AgendaEvent[];
  className?: string;
};

export function AvisosPanel({ events, className = "" }: AvisosPanelProps) {
  const upcoming = upcomingAgendaAvisos(events);

  return (
    <div className={`imoveis-notes imoveis-notes--compact ${className}`.trim()}>
      <h2>Próximos impulsos</h2>
      {upcoming.length === 0 ? (
        <p>Nenhuma tarefa ainda.</p>
      ) : (
        <div className="imoveis-notes__scroll" tabIndex={0}>
          <ul className="imoveis-notes__list">
            {upcoming.map((event) => (
              <li key={event.id}>
                <Link
                  to={`/agenda?destaque=${encodeURIComponent(event.id)}`}
                  className="imoveis-notes__item imoveis-notes__item--row"
                >
                  {formatAvisoLine(event)}
                </Link>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
