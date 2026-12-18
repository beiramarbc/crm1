import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
} from "react";
import { useNavigate } from "react-router-dom";
import type { AgendaEvent } from "../agenda/AgendaContext";
import type { BrokerTone } from "../agenda/brokerColors";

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
  ].join(", ");
}

type AvisosPanelProps = {
  events: AgendaEvent[];
  className?: string;
  toneFor?: (event: AgendaEvent) => BrokerTone | null;
};

const HANDLE_HEIGHT_PX = 30;
const DRAG_THRESHOLD_PX = 6;
const CRM_HOJE_HREF = "/inicio?periodo=hoje";

export function AvisosPanel({
  events,
  className = "",
  toneFor,
}: AvisosPanelProps) {
  const navigate = useNavigate();
  const upcoming = upcomingAgendaAvisos(events);
  const scrollRef = useRef<HTMLDivElement>(null);
  const trackRef = useRef<HTMLDivElement>(null);
  const listDragRef = useRef<{
    pointerId: number;
    startY: number;
    startScroll: number;
    dragged: boolean;
  } | null>(null);
  const scrubDragRef = useRef(false);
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
    const frame = window.requestAnimationFrame(() => syncFromScroll());
    scroller.addEventListener("scroll", syncFromScroll, { passive: true });
    const ro = new ResizeObserver(() => syncFromScroll());
    ro.observe(scroller);
    if (trackRef.current) ro.observe(trackRef.current);
    return () => {
      window.cancelAnimationFrame(frame);
      scroller.removeEventListener("scroll", syncFromScroll);
      ro.disconnect();
    };
  }, [syncFromScroll, upcoming.length]);

  function clampScroll(next: number) {
    const scroller = scrollRef.current;
    if (!scroller) return;
    const maxScroll = Math.max(0, scroller.scrollHeight - scroller.clientHeight);
    scroller.scrollTop = Math.min(maxScroll, Math.max(0, next));
    syncFromScroll();
  }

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
    const maxScroll = Math.max(0, scroller.scrollHeight - scroller.clientHeight);
    scroller.scrollTop = (top / travel) * maxScroll;
    setHandleTop(top);
  }

  function onListPointerDown(event: ReactPointerEvent<HTMLDivElement>) {
    if (event.pointerType === "mouse" && event.button !== 0) return;
    const scroller = scrollRef.current;
    if (!scroller) return;
    listDragRef.current = {
      pointerId: event.pointerId,
      startY: event.clientY,
      startScroll: scroller.scrollTop,
      dragged: false,
    };
    scroller.setPointerCapture(event.pointerId);
  }

  function onListPointerMove(event: ReactPointerEvent<HTMLDivElement>) {
    const drag = listDragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    const dy = event.clientY - drag.startY;
    if (!drag.dragged && Math.abs(dy) < DRAG_THRESHOLD_PX) return;
    drag.dragged = true;
    event.preventDefault();
    // Arrastar o dedo para cima revela os próximos da agenda.
    clampScroll(drag.startScroll - dy);
  }

  function onListPointerUp(event: ReactPointerEvent<HTMLDivElement>) {
    const drag = listDragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    const wasDrag = drag.dragged;
    listDragRef.current = null;
    try {
      scrollRef.current?.releasePointerCapture(event.pointerId);
    } catch {
      // ignore
    }
    if (!wasDrag) {
      navigate(CRM_HOJE_HREF);
    }
  }

  function onHandlePointerDown(event: ReactPointerEvent<HTMLButtonElement>) {
    if (!canScroll) return;
    event.preventDefault();
    event.stopPropagation();
    scrubDragRef.current = true;
    event.currentTarget.setPointerCapture(event.pointerId);
    scrollFromClientY(event.clientY);
  }

  function onHandlePointerMove(event: ReactPointerEvent<HTMLButtonElement>) {
    if (!scrubDragRef.current) return;
    event.preventDefault();
    scrollFromClientY(event.clientY);
  }

  function onHandlePointerUp(event: ReactPointerEvent<HTMLButtonElement>) {
    if (!scrubDragRef.current) return;
    scrubDragRef.current = false;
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
          <div
            className="imoveis-notes__scroll"
            ref={scrollRef}
            role="region"
            aria-label="Lista de próximos impulsos"
            tabIndex={0}
            onPointerDown={onListPointerDown}
            onPointerMove={onListPointerMove}
            onPointerUp={onListPointerUp}
            onPointerCancel={onListPointerUp}
          >
            <ul className="imoveis-notes__list">
              {upcoming.map((event) => {
                const tone = toneFor?.(event) ?? null;
                return (
                  <li
                    key={event.id}
                    className={tone ? `imoveis-notes__tone--${tone}` : undefined}
                  >
                    <span className="imoveis-notes__item imoveis-notes__item--row">
                      {formatAvisoLine(event)}
                    </span>
                  </li>
                );
              })}
            </ul>
          </div>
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
