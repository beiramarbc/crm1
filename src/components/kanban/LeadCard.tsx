import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from "react";
import { useNavigate } from "react-router-dom";
import type { ColumnId, Lead } from "../../data/kanban";
import { telUrl, whatsappUrl } from "../../data/kanban";

type LeadCardProps = {
  lead: Lead;
  boardPeriod?: string;
  brokerPhotoUrl?: string;
  onMove: (leadId: number, columnId: ColumnId) => Promise<void>;
};

function boardReturnPath(columnId: ColumnId, period?: string): string {
  const params = new URLSearchParams();
  params.set("coluna", columnId);
  if (period) params.set("periodo", period);
  return `/inicio?${params.toString()}`;
}

const LONG_PRESS_MS = 280;
const MOVE_CANCEL_PX = 8;

function WhatsAppIcon() {
  return (
    <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true">
      <path
        fill="currentColor"
        d="M12.04 2c-5.46 0-9.9 4.43-9.9 9.9 0 1.74.45 3.44 1.32 4.94L2 22l5.3-1.39a9.87 9.87 0 0 0 4.74 1.21h.01c5.46 0 9.9-4.44 9.9-9.9C22 6.44 17.5 2 12.04 2zm5.78 14.15c-.24.68-1.4 1.25-1.93 1.33-.5.07-1.13.1-1.82-.11-.42-.13-.96-.31-1.66-.61-2.92-1.26-4.82-4.2-4.96-4.4-.14-.19-1.15-1.53-1.15-2.92 0-1.39.73-2.07.99-2.36.26-.29.57-.36.76-.36h.55c.17 0 .41-.06.64.49.24.57.81 1.98.88 2.12.07.14.12.31.02.5-.1.19-.14.31-.28.48-.14.17-.3.38-.43.51-.14.14-.29.29-.12.57.17.28.75 1.24 1.61 2.01 1.11.99 2.04 1.3 2.33 1.44.29.14.45.12.62-.07.17-.19.72-.84.91-1.13.19-.28.39-.24.65-.14.26.1 1.66.78 1.95.93.29.14.48.21.55.33.07.12.07.68-.17 1.36z"
      />
    </svg>
  );
}

function PhoneIcon() {
  return (
    <svg viewBox="0 0 24 24" width="14" height="14" aria-hidden="true">
      <path
        fill="currentColor"
        d="M6.6 10.8c1.4 2.8 3.8 5.1 6.6 6.6l2.2-2.2c.3-.3.7-.4 1.1-.2 1.2.4 2.5.6 3.8.6.6 0 1 .4 1 1V20c0 .6-.4 1-1 1C10.6 21 3 13.4 3 4c0-.6.4-1 1-1h3.5c.6 0 1 .4 1 1 0 1.3.2 2.6.6 3.8.1.4 0 .8-.3 1.1L6.6 10.8z"
      />
    </svg>
  );
}

function columnFromPoint(x: number, y: number): ColumnId | null {
  const el = document.elementFromPoint(x, y);
  const column = el?.closest<HTMLElement>("[data-column-id]");
  return (column?.dataset.columnId as ColumnId | undefined) ?? null;
}

function getBoard(): HTMLElement | null {
  const board = document.querySelector(".kanban-board");
  return board instanceof HTMLElement ? board : null;
}

let boardDragLocks = 0;

function blockBoardTouchScroll(event: TouchEvent) {
  if (boardDragLocks > 0) {
    event.preventDefault();
  }
}

export function LeadCard({
  lead,
  boardPeriod,
  brokerPhotoUrl,
  onMove,
}: LeadCardProps) {
  const navigate = useNavigate();

  function openHistory() {
    navigate(`/inicio/lead/${lead.id}`, {
      state: {
        returnTo: boardReturnPath(lead.columnId, boardPeriod),
      },
    });
  }
  const articleRef = useRef<HTMLElement>(null);
  const mainRef = useRef<HTMLDivElement>(null);
  const placeholderRef = useRef<HTMLDivElement | null>(null);
  const pressTimer = useRef<number | null>(null);
  const startPoint = useRef({ x: 0, y: 0 });
  const grabOffset = useRef({ x: 0, y: 0 });
  const pointerIdRef = useRef<number | null>(null);
  const didDragRef = useRef(false);
  const draggingRef = useRef(false);
  const lastOverRef = useRef<ColumnId | null>(null);
  const lockedScrollLeft = useRef(0);
  const movedTooFarRef = useRef(false);
  const [dragging, setDragging] = useState(false);
  const [photoFailed, setPhotoFailed] = useState(false);
  const initial = lead.name.trim().charAt(0).toUpperCase() || "?";
  const showPhoto = Boolean(brokerPhotoUrl) && !photoFailed;

  useEffect(() => {
    setPhotoFailed(false);
  }, [brokerPhotoUrl]);

  useEffect(() => {
    return () => {
      if (pressTimer.current != null) {
        window.clearTimeout(pressTimer.current);
        pressTimer.current = null;
      }
      if (draggingRef.current) {
        boardDragLocks = Math.max(0, boardDragLocks - 1);
        if (boardDragLocks === 0) {
          document.removeEventListener("touchmove", blockBoardTouchScroll);
        }
      }
      placeholderRef.current?.remove();
      placeholderRef.current = null;
      document.body.classList.remove("kanban-dragging");
      const board = getBoard();
      if (board) {
        board.classList.remove("is-drag-locked");
        board.style.overflowX = "";
      }
    };
  }, []);

  function clearPressTimer() {
    if (pressTimer.current != null) {
      window.clearTimeout(pressTimer.current);
      pressTimer.current = null;
    }
  }

  function lockBoardScroll() {
    const board = getBoard();
    if (!board) return;
    lockedScrollLeft.current = board.scrollLeft;
    board.classList.add("is-drag-locked");
    board.style.overflowX = "hidden";
    if (boardDragLocks === 0) {
      document.addEventListener("touchmove", blockBoardTouchScroll, {
        passive: false,
      });
    }
    boardDragLocks += 1;
  }

  function unlockBoardScroll() {
    const board = getBoard();
    if (board) {
      board.classList.remove("is-drag-locked");
      board.style.overflowX = "";
      board.scrollLeft = lockedScrollLeft.current;
    }
    boardDragLocks = Math.max(0, boardDragLocks - 1);
    if (boardDragLocks === 0) {
      document.removeEventListener("touchmove", blockBoardTouchScroll);
    }
  }

  function removePlaceholder() {
    placeholderRef.current?.remove();
    placeholderRef.current = null;
  }

  function clearDropHighlights() {
    document
      .querySelectorAll(".kanban-column.is-drop-target")
      .forEach((node) => node.classList.remove("is-drop-target"));
  }

  function highlightColumn(columnId: ColumnId | null) {
    clearDropHighlights();
    lastOverRef.current = columnId;
    if (!columnId) return;
    document
      .querySelector(`[data-column-id="${columnId}"]`)
      ?.classList.add("is-drop-target");
  }

  function beginDrag(pointerId: number, clientX: number, clientY: number) {
    const article = articleRef.current;
    const main = mainRef.current;
    if (!article || !main || draggingRef.current) return;

    const rect = article.getBoundingClientRect();
    grabOffset.current = {
      x: clientX - rect.left,
      y: clientY - rect.top,
    };

    const placeholder = document.createElement("div");
    placeholder.className = "lead-card-placeholder";
    placeholder.style.height = `${rect.height}px`;
    placeholder.setAttribute("aria-hidden", "true");
    article.parentElement?.insertBefore(placeholder, article);
    placeholderRef.current = placeholder;

    didDragRef.current = true;
    draggingRef.current = true;
    setDragging(true);
    document.body.classList.add("kanban-dragging");
    lockBoardScroll();

    try {
      main.setPointerCapture(pointerId);
    } catch {
      // ignore
    }

    article.style.width = `${rect.width}px`;
    article.style.left = `${rect.left}px`;
    article.style.top = `${rect.top}px`;
    highlightColumn(columnFromPoint(clientX, clientY));
  }

  function endDrag(clientX: number, clientY: number) {
    clearPressTimer();
    const wasDragging = didDragRef.current;
    const target =
      columnFromPoint(clientX, clientY) ?? lastOverRef.current;

    clearDropHighlights();
    document.body.classList.remove("kanban-dragging");
    unlockBoardScroll();
    removePlaceholder();

    const article = articleRef.current;
    const main = mainRef.current;
    if (main && pointerIdRef.current != null) {
      try {
        main.releasePointerCapture(pointerIdRef.current);
      } catch {
        // ignore
      }
    }
    if (article) {
      article.style.width = "";
      article.style.left = "";
      article.style.top = "";
    }

    pointerIdRef.current = null;
    draggingRef.current = false;
    didDragRef.current = false;
    lastOverRef.current = null;
    setDragging(false);

    if (wasDragging && target && target !== lead.columnId) {
      void onMove(lead.id, target);
    }
  }

  function onMainPointerDown(event: ReactPointerEvent<HTMLElement>) {
    if (event.button !== 0) return;
    // Toque longo no telefone = ligar (tel:). Arrastar só fora do número.
    if (
      event.target instanceof Element &&
      event.target.closest("a.lead-card__phone")
    ) {
      return;
    }
    pointerIdRef.current = event.pointerId;
    didDragRef.current = false;
    draggingRef.current = false;
    movedTooFarRef.current = false;
    lastOverRef.current = null;
    startPoint.current = { x: event.clientX, y: event.clientY };
    const { pointerId, clientX, clientY } = event;
    clearPressTimer();
    pressTimer.current = window.setTimeout(() => {
      beginDrag(pointerId, clientX, clientY);
    }, LONG_PRESS_MS);
  }

  function onMainPointerMove(event: ReactPointerEvent<HTMLElement>) {
    if (pointerIdRef.current !== event.pointerId) return;

    if (!draggingRef.current) {
      const dx = event.clientX - startPoint.current.x;
      const dy = event.clientY - startPoint.current.y;
      if (Math.hypot(dx, dy) > MOVE_CANCEL_PX) {
        movedTooFarRef.current = true;
        clearPressTimer();
      }
      return;
    }

    event.preventDefault();
    const article = articleRef.current;
    if (!article) return;
    article.style.left = `${event.clientX - grabOffset.current.x}px`;
    article.style.top = `${event.clientY - grabOffset.current.y}px`;

    // Keep board scroll frozen if anything tries to change it.
    const board = getBoard();
    if (board && board.scrollLeft !== lockedScrollLeft.current) {
      board.scrollLeft = lockedScrollLeft.current;
    }

    const nextColumn = columnFromPoint(event.clientX, event.clientY);
    if (nextColumn !== lastOverRef.current) {
      highlightColumn(nextColumn);
    }
  }

  function onMainPointerUp(event: ReactPointerEvent<HTMLElement>) {
    if (pointerIdRef.current !== event.pointerId) return;
    const wasDragging = didDragRef.current;
    const movedTooFar = movedTooFarRef.current;
    endDrag(event.clientX, event.clientY);
    // Um toque no corpo do card abre o histórico; arraste / deslize não.
    if (wasDragging || movedTooFar) return;
    openHistory();
  }

  function onMainPointerCancel(event: ReactPointerEvent<HTMLElement>) {
    if (pointerIdRef.current !== event.pointerId) return;
    endDrag(event.clientX, event.clientY);
  }

  return (
    <article
      ref={articleRef}
      className={`lead-card${dragging ? " is-dragging" : ""}`}
      data-lead-id={lead.id}
    >
      <div
        ref={mainRef}
        className="lead-card__main"
        role="button"
        tabIndex={0}
        aria-label={`Abrir histórico de ${lead.name}`}
        onPointerDown={onMainPointerDown}
        onPointerMove={onMainPointerMove}
        onPointerUp={onMainPointerUp}
        onPointerCancel={onMainPointerCancel}
        onKeyDown={(event) => {
          if (event.key === "Enter" || event.key === " ") {
            event.preventDefault();
            openHistory();
          }
        }}
      >
        <div className="lead-card__top">
          <span className="lead-card__avatar" aria-hidden="true">
            {showPhoto ? (
              <img
                src={brokerPhotoUrl}
                alt=""
                onError={() => setPhotoFailed(true)}
              />
            ) : (
              initial
            )}
          </span>
          <div className="lead-card__name-block">
            <div className="lead-card__name-row">
              <p className="lead-card__name">{lead.name}</p>
              <span className="lead-card__id">#{lead.id}</span>
            </div>
            {lead.source ? <p className="lead-card__source">{lead.source}</p> : null}
          </div>
        </div>
        {lead.phone?.trim() ? (
          <a
            className="lead-card__phone"
            href={telUrl(lead.phone)}
            aria-label={`Ligar para ${lead.name}`}
            onPointerDown={(event) => event.stopPropagation()}
            onPointerMove={(event) => event.stopPropagation()}
            onPointerUp={(event) => event.stopPropagation()}
            onPointerCancel={(event) => event.stopPropagation()}
            onClick={(event) => event.stopPropagation()}
            onDoubleClick={(event) => event.stopPropagation()}
          >
            <span className="lead-card__phone-icon">
              <PhoneIcon />
            </span>
            <span>{lead.phone}</span>
          </a>
        ) : (
          <p className="lead-card__phone lead-card__phone--empty">
            <span className="lead-card__phone-icon">
              <PhoneIcon />
            </span>
            <span>Sem telefone</span>
          </p>
        )}
      </div>
      <a
        className="lead-card__whatsapp"
        href={whatsappUrl(lead.phone)}
        target="_blank"
        rel="noreferrer"
        aria-label={`WhatsApp de ${lead.name}`}
        onPointerDown={(event) => event.stopPropagation()}
        onClick={(event) => event.stopPropagation()}
      >
        <WhatsAppIcon />
        WhatsApp
      </a>
    </article>
  );
}
