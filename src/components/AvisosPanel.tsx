import { Link } from "react-router-dom";
import type { AgendaEvent } from "../agenda/AgendaContext";

const MAX_AVISOS = 3;

function startOfDay(date: Date): Date {
  const d = new Date(date);
  d.setHours(0, 0, 0, 0);
  return d;
}

function formatHour(iso: string): string {
  return new Date(iso).toLocaleTimeString("pt-BR", {
    hour: "2-digit",
    minute: "2-digit",
  });
}

function formatDayLabel(iso: string): string {
  const day = startOfDay(new Date(iso));
  const today = startOfDay(new Date());
  const diffDays = Math.round(
    (day.getTime() - today.getTime()) / (24 * 60 * 60 * 1000),
  );
  if (diffDays === 0) return "Hoje";
  if (diffDays === 1) return "Amanhã";
  return new Date(iso).toLocaleDateString("pt-BR", {
    weekday: "short",
    day: "2-digit",
    month: "short",
  });
}

/** Compromissos futuros, do mais perto ao mais longe. */
export function upcomingAgendaAvisos(
  events: AgendaEvent[],
  limit = MAX_AVISOS,
): AgendaEvent[] {
  const now = Date.now() - 60_000;
  return [...events]
    .filter((event) => new Date(event.startsAt).getTime() >= now)
    .sort(
      (a, b) =>
        new Date(a.startsAt).getTime() - new Date(b.startsAt).getTime(),
    )
    .slice(0, limit);
}

type AvisosPanelProps = {
  events: AgendaEvent[];
  className?: string;
};

export function AvisosPanel({ events, className = "" }: AvisosPanelProps) {
  const upcoming = upcomingAgendaAvisos(events);

  return (
    <div className={`imoveis-notes ${className}`.trim()}>
      <h2>Avisos</h2>
      {upcoming.length === 0 ? (
        <p>Nenhum aviso ainda.</p>
      ) : (
        <ul className="imoveis-notes__list">
          {upcoming.map((event) => (
            <li key={event.id}>
              <Link
                to={`/agenda?destaque=${encodeURIComponent(event.id)}`}
                className="imoveis-notes__item"
              >
                <strong>
                  {formatHour(event.startsAt)} · {formatDayLabel(event.startsAt)}
                </strong>
                <span className="imoveis-notes__client">{event.title}</span>
                <span className="imoveis-notes__task">Próximo contato</span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
