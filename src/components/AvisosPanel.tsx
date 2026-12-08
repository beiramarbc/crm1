import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
} from "react";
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

const HANDLE_HEIGHT_PX = 28;

export function AvisosPanel({ events, className = "" }: AvisosPanelProps) {
  const upcoming = upcomingAgendaAvisos(events);
  const scrollRef = useRef<HTMLAnchorElement>(null);
  const trackRef = useRef<HTMLDivElement>(null);
  const draggingRef = useRef(false);
  const [handleTop, setHandleTop] = useState(0);
  const [canScroll, setCanScroll] = useState(false);

  const syncFromScroll = useCallback(() => {
    const scroller = scrollRef.current;
    const track = trackRef.current;
    if (!scroller || !track) return;
    const maxScroll = scroller.scrollHeight - scroller.clientHeight;
    const travel = Math.max(0, track.clientHeight - HANDLE_HEIGHT_PX);
    setCanScroll(maxScroll > 1);
    if (maxScroll <= 1 || travel <= 0) {
      setHandleTop(0);
      return;
    }
    setHandleTop((scroller.scrollTop / maxScroll) * travel);
  }, []);

  useEffect(() => {
    const scroller = scrollRef.current;
    if (!scroller) return;
    syncFromScroll();
    scroller.addEventListener("scroll", syncFromScroll, { passive: true });
    const ro = new ResizeObserver(() => syncFromScroll());
    ro.observe(scroller);
    if (trackRef.current) ro.observe(trackRef.current);
    return () => {
      scroller.removeEventListener("scroll", syncFromScroll);
      ro.disconnect();
    };
  }, [syncFromScroll, upcoming.length]);

  function scrollFromClientY(clientY: number) {
    const scroller = scrollRef.current;
    const track = trackRef.current;
    if (!scroller || !track) return;
    const rect = track.getBoundingClientRect();
    const travel = Math.max(1, rect.height - HANDLE_HEIGHT_PX);
    const top = Math.min(
      travel,
      Math.max(0, clientY - rect.top - HANDLE_HEIGHT_PX / 2),
    );
    const ratio = top / travel;
    const maxScroll = scroller.scrollHeight - scroller.clientHeight;
    scroller.scrollTop = ratio * Math.max(0, maxScroll);
    setHandleTop(top);
  }

  function onHandlePointerDown(event: ReactPointerEvent<HTMLButtonElement>) {
    if (!canScroll) return;
    event.preventDefault();
    event.stopPropagation();
    draggingRef.current = true;
    event.currentTarget.setPointerCapture(event.pointerId);
    scrollFromClientY(event.clientY);
  }

  function onHandlePointerMove(event: ReactPointerEvent<HTMLButtonElement>) {
    if (!draggingRef.current) return;
    event.preventDefault();
    scrollFromClientY(event.clientY);
  }

  function onHandlePointerUp(event: ReactPointerEvent<HTMLButtonElement>) {
    if (!draggingRef.current) return;
    draggingRef.current = false;
    try {
      event.currentTarget.releasePointerCapture(event.pointerId);
    } catch {
      // ignore
    }
  }

  return (
    <div className={`imoveis-notes imoveis-notes--compact ${className}`.trim()}>
      <h2>Próximos impulsos</h2>
      {upcoming.length === 0 ? (
        <p>Nenhuma tarefa ainda.</p>
      ) : (
        <div className="imoveis-notes__body" ref={trackRef}>
          <Link
            to="/inicio?periodo=hoje"
            className="imoveis-notes__scroll imoveis-notes__scroll--link"
            aria-label="Abrir CRM com impulsos de hoje"
            ref={scrollRef}
            onClick={(event) => {
              // Permite rolar a lista sem navegar ao arrastar o dedo.
              const scroller = scrollRef.current;
              if (!scroller) return;
              if (scroller.dataset.didScroll === "1") {
                event.preventDefault();
                scroller.dataset.didScroll = "0";
              }
            }}
            onScroll={() => {
              const scroller = scrollRef.current;
              if (scroller) scroller.dataset.didScroll = "1";
            }}
          >
            <ul className="imoveis-notes__list">
              {upcoming.map((event) => (
                <li key={event.id}>
                  <span className="imoveis-notes__item imoveis-notes__item--row">
                    {formatAvisoLine(event)}
                  </span>
                </li>
              ))}
            </ul>
          </Link>
          <button
            type="button"
            className="imoveis-notes__scrub"
            aria-label="Rolar próximos impulsos"
            disabled={!canScroll}
            style={{ top: `${handleTop}px` }}
            onPointerDown={onHandlePointerDown}
            onPointerMove={onHandlePointerMove}
            onPointerUp={onHandlePointerUp}
            onPointerCancel={onHandlePointerUp}
          >
            <span className="imoveis-notes__scrub-grip" aria-hidden="true">
              <span />
              <span />
              <span />
            </span>
          </button>
        </div>
      )}
    </div>
  );
}
