import { useEffect, useMemo, useState } from "react";
import { Navigate, useNavigate, useSearchParams } from "react-router-dom";
import { useAgenda, type AgendaEvent } from "../agenda/AgendaContext";
import { toneForBrokerName, type BrokerTone } from "../agenda/brokerColors";
import { api } from "../api/client";
import { useAuth } from "../auth/AuthContext";
import { BrokerBottomNav } from "../components/BrokerBottomNav";
import { BrokerScopeFilter } from "../components/BrokerScopeFilter";
import { CrmNavChips } from "../components/CrmNavChips";
import { ImpulsoComposer } from "../components/ImpulsoComposer";
import { ThemeToggleButton } from "../components/ThemeToggleButton";
import { useNotifications } from "../crm/NotificationsContext";

type CalendarView = "diario" | "3dias" | "semanal" | "mensal";

const DAY_HOURS = Array.from({ length: 16 }, (_, index) => 7 + index); // 07:00–22:00

const WEEKDAYS = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"];

const MONTHS = [
  "Janeiro",
  "Fevereiro",
  "Março",
  "Abril",
  "Maio",
  "Junho",
  "Julho",
  "Agosto",
  "Setembro",
  "Outubro",
  "Novembro",
  "Dezembro",
];

function startOfDay(date: Date): Date {
  const d = new Date(date);
  d.setHours(0, 0, 0, 0);
  return d;
}

function addDays(date: Date, amount: number): Date {
  const d = new Date(date);
  d.setDate(d.getDate() + amount);
  return d;
}

function sameDay(a: Date, b: Date): boolean {
  return (
    a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate()
  );
}

function formatHour(iso: string): string {
  return new Date(iso).toLocaleTimeString("pt-BR", {
    hour: "2-digit",
    minute: "2-digit",
  });
}

function monthLabel(date: Date): string {
  return `${MONTHS[date.getMonth()]} de ${date.getFullYear()}`;
}

function buildMonthCells(cursor: Date): Date[] {
  const first = new Date(cursor.getFullYear(), cursor.getMonth(), 1);
  const start = addDays(first, -first.getDay());
  return Array.from({ length: 42 }, (_, index) => addDays(start, index));
}

export function AgendaPage() {
  const { user, loading: authLoading, isGerente } = useAuth();
  const { events, eventsOnDay, refresh, brokerFilter } = useAgenda();
  const [brokerTone, setBrokerTone] = useState<Record<string, BrokerTone>>({});
  const { unreadCount, notifications, markAllRead } = useNotifications();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const highlightId = params.get("destaque");
  const viewParam = params.get("view");
  const leadIdParam = params.get("leadId");
  const composerLeadId =
    leadIdParam && Number.isFinite(Number(leadIdParam))
      ? Number(leadIdParam)
      : null;
  const initialView: CalendarView =
    viewParam === "diario" ||
    viewParam === "3dias" ||
    viewParam === "semanal" ||
    viewParam === "mensal"
      ? viewParam
      : "mensal";

  const [view, setView] = useState<CalendarView>(initialView);
  const [cursor, setCursor] = useState(() => new Date());
  const [dayFocus, setDayFocus] = useState<Date | null>(null);
  const [showNotes, setShowNotes] = useState(false);
  const [composer, setComposer] = useState<{ day: Date; hour: number } | null>(
    null,
  );

  useEffect(() => {
    if (
      viewParam === "diario" ||
      viewParam === "3dias" ||
      viewParam === "semanal" ||
      viewParam === "mensal"
    ) {
      setView(viewParam);
      setDayFocus(null);
    }
  }, [viewParam]);

  useEffect(() => {
    if (!isGerente) {
      setBrokerTone({});
      return;
    }
    let cancelled = false;
    void api
      .listBrokers()
      .then((rows) => {
        if (cancelled) return;
        const next: Record<string, BrokerTone> = {};
        for (const row of rows) {
          const tone = toneForBrokerName(row.firstName);
          if (tone) next[row.email.toLowerCase()] = tone;
        }
        setBrokerTone(next);
      })
      .catch(() => {
        if (!cancelled) setBrokerTone({});
      });
    return () => {
      cancelled = true;
    };
  }, [isGerente]);

  const today = startOfDay(new Date());
  const monthCells = useMemo(() => buildMonthCells(cursor), [cursor]);

  const focusedDayGrid = useMemo(() => {
    if (dayFocus) return startOfDay(dayFocus);
    if (view === "diario") return today;
    if (view === "3dias") return addDays(today, 1);
    return null;
  }, [dayFocus, view, today]);

  const focusEvent = useMemo(
    () => events.find((item) => item.id === highlightId),
    [events, highlightId],
  );

  useEffect(() => {
    if (!focusEvent) return;
    setCursor(new Date(focusEvent.startsAt));
    setView("mensal");
  }, [focusEvent]);

  if (authLoading) return null;

  if (!user) {
    return <Navigate to="/login" replace />;
  }

  const displayName = [user.firstName, user.lastName].filter(Boolean).join(" ");
  const greetingName =
    (displayName || user.firstName || "corretor").charAt(0).toUpperCase() +
    (displayName || user.firstName || "corretor").slice(1);

  function shiftMonth(delta: number) {
    setCursor((current) => {
      const next = new Date(current);
      next.setMonth(next.getMonth() + delta, 1);
      return next;
    });
  }

  function toneOf(event: AgendaEvent): BrokerTone | null {
    if (!isGerente || brokerFilter) return null;
    const email = event.brokerEmail?.trim().toLowerCase();
    if (!email) return null;
    return brokerTone[email] ?? null;
  }

  function renderEventChip(event: AgendaEvent, compact = true) {
    const highlighted = event.id === highlightId;
    const tone = toneOf(event);
    return (
      <div
        key={event.id}
        className={`agenda-chip${tone ? ` agenda-chip--${tone}` : ""}${highlighted ? " is-highlight" : ""}`}
        title={`${event.title} · ${formatHour(event.startsAt)}`}
      >
        {compact
          ? `${formatHour(event.startsAt)} ${event.title}`
          : `${formatHour(event.startsAt)} · ${event.title}`}
      </div>
    );
  }

  return (
    <div className="agenda-shell">
      <header className="agenda-header">
        <div className="agenda-header__row">
          <h1 className="agenda-header__greeting">Olá, {greetingName}</h1>
          <div className="agenda-header__actions">
            <button
              type="button"
              className="imoveis-icon-btn"
              aria-label="Notificações"
              onClick={() => {
                setShowNotes((open) => !open);
                if (!showNotes) markAllRead();
              }}
            >
              <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
                <path
                  d="M6 9.5a6 6 0 0 1 12 0c0 5 1.5 6.5 1.5 6.5H4.5S6 14.5 6 9.5z"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.8"
                  strokeLinejoin="round"
                />
                <path
                  d="M10 18.5a2 2 0 0 0 4 0"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.8"
                  strokeLinecap="round"
                />
              </svg>
              {unreadCount > 0 ? (
                <span className="imoveis-icon-btn__badge">1</span>
              ) : (
                <span className="imoveis-icon-btn__dot" aria-hidden="true" />
              )}
            </button>
            <button type="button" className="imoveis-icon-btn" aria-label="Novo">
              +
            </button>
            <ThemeToggleButton />
          </div>
        </div>

        <CrmNavChips active="agenda" />
        <BrokerScopeFilter />
        <p className="agenda-header__edition">Edição</p>
      </header>

      {showNotes ? (
        <div className="imoveis-notes agenda-notes">
          <h2>Avisos</h2>
          {notifications.length === 0 ? (
            <p>Nenhum aviso ainda.</p>
          ) : (
            <ul>
              {notifications.slice(0, 6).map((note) => (
                <li key={note.id}>
                  <strong>{note.title}</strong>
                  <span>{note.body}</span>
                </li>
              ))}
            </ul>
          )}
        </div>
      ) : null}

      {focusEvent ? (
        <div className="agenda-banner">
          Próximo contato com <strong>{focusEvent.title}</strong> amanhã às{" "}
          {formatHour(focusEvent.startsAt)}.
        </div>
      ) : null}

      <main className="agenda-main">
        <div className="agenda-monthbar">
          <button type="button" aria-label="Mês anterior" onClick={() => shiftMonth(-1)}>
            ‹
          </button>
          <h2>{monthLabel(cursor)}</h2>
          <button type="button" aria-label="Próximo mês" onClick={() => shiftMonth(1)}>
            ›
          </button>
        </div>

        <div className="agenda-views" role="tablist" aria-label="Visualização">
          {(
            [
              ["diario", "Hoje"],
              ["3dias", "Amanhã"],
              ["mensal", "30 dias"],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={view === id && !dayFocus}
              className={view === id && !dayFocus ? "is-active" : ""}
              onClick={() => {
                setDayFocus(null);
                setView(id);
                if (id === "diario") {
                  // Volta ao mês de agora e abre a grade de hoje
                  setCursor(startOfDay(new Date()));
                } else if (id === "3dias") {
                  // Amanhã: mês de amanhã (ex.: 31/12 → janeiro)
                  setCursor(addDays(startOfDay(new Date()), 1));
                }
                // 30 dias: mantém o mês que o corretor estava vendo
              }}
            >
              {label}
            </button>
          ))}
        </div>

        {focusedDayGrid ? (
          <div className="agenda-dayview">
            {dayFocus ? (
              <div className="agenda-dayview__bar">
                <button
                  type="button"
                  className="agenda-dayview__back"
                  onClick={() => {
                    setDayFocus(null);
                    setView("mensal");
                  }}
                >
                  ‹ 30 dias
                </button>
                <p className="agenda-dayview__label">
                  {WEEKDAYS[focusedDayGrid.getDay()]} ·{" "}
                  {focusedDayGrid.getDate()}{" "}
                  {MONTHS[focusedDayGrid.getMonth()].slice(0, 3)}
                </p>
              </div>
            ) : null}
            <div className="agenda-daygrid" aria-label="Horários do dia">
              {DAY_HOURS.map((hour) => {
                const label = `${String(hour).padStart(2, "0")}:00`;
                const dayEvents = eventsOnDay(focusedDayGrid);
                const slotEvents = dayEvents.filter(
                  (event) => new Date(event.startsAt).getHours() === hour,
                );
                return (
                  <button
                    key={label}
                    type="button"
                    className="agenda-daygrid__row"
                    onClick={() =>
                      setComposer({ day: focusedDayGrid, hour })
                    }
                  >
                    <span className="agenda-daygrid__hour">{label}</span>
                    <span className="agenda-daygrid__slot">
                      {slotEvents.map((event) => {
                        const tone = toneOf(event);
                        return (
                          <span
                            key={event.id}
                            className={`agenda-daygrid__event${tone ? ` agenda-daygrid__event--${tone}` : ""}`}
                          >
                            {event.title}
                          </span>
                        );
                      })}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        ) : view === "mensal" ? (
          <div className="agenda-month">
            <div className="agenda-weekdays">
              {WEEKDAYS.map((day) => (
                <span key={day}>{day}</span>
              ))}
            </div>
            <div className="agenda-grid">
              {monthCells.map((day) => {
                const inMonth = day.getMonth() === cursor.getMonth();
                const isToday = sameDay(day, today);
                const dayEvents = eventsOnDay(day);
                const label =
                  day.getDate() === 1
                    ? `${day.getDate()} ${MONTHS[day.getMonth()].slice(0, 3).toLowerCase()}`
                    : String(day.getDate());
                return (
                  <button
                    key={day.toISOString()}
                    type="button"
                    className={`agenda-cell ${inMonth ? "" : "is-outside"} ${isToday ? "is-today" : ""}`}
                    onClick={() => {
                      setCursor(day);
                      setDayFocus(startOfDay(day));
                    }}
                  >
                    <span className={`agenda-cell__day ${isToday ? "is-today" : ""}`}>
                      {label}
                    </span>
                    <div className="agenda-cell__events">
                      {dayEvents.slice(0, 2).map((event) => renderEventChip(event))}
                      {dayEvents.length > 2 ? (
                        <span className="agenda-more">+{dayEvents.length - 2}</span>
                      ) : null}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        ) : (
          <div className="agenda-list">
            {Array.from({ length: 7 }, (_, index) => {
              const day = addDays(startOfDay(cursor), index);
              const dayEvents = eventsOnDay(day);
              return (
                <section key={day.toISOString()} className="agenda-list__day">
                  <h3>
                    {WEEKDAYS[day.getDay()]} · {day.getDate()}{" "}
                    {MONTHS[day.getMonth()].slice(0, 3)}
                  </h3>
                  {dayEvents.length === 0 ? (
                    <p className="agenda-list__empty">Sem contatos</p>
                  ) : (
                    dayEvents.map((event) => renderEventChip(event, false))
                  )}
                </section>
              );
            })}
          </div>
        )}
      </main>

      {composer ? (
        <ImpulsoComposer
          day={composer.day}
          hour={composer.hour}
          leadId={composerLeadId}
          onClose={() => setComposer(null)}
          onSaved={async ({ leadId }) => {
            setComposer(null);
            await refresh().catch(() => undefined);
            const targetLeadId = leadId ?? composerLeadId;
            if (typeof targetLeadId === "number") {
              navigate(`/inicio/lead/${targetLeadId}`, { replace: true });
            }
          }}
        />
      ) : null}

      <BrokerBottomNav active="leads" />
    </div>
  );
}
