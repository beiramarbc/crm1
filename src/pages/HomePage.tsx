import { useMemo, useState } from "react";
import { Link, Navigate } from "react-router-dom";
import { useAgenda } from "../agenda/AgendaContext";
import { formatCrmAviso, upcomingBrokerAvisos } from "../agenda/crmAvisos";
import { useBrokerMarks } from "../agenda/useBrokerMarks";
import { useAuth } from "../auth/AuthContext";
import { BrokerBottomNav } from "../components/BrokerBottomNav";
import { BrokerScopeFilter } from "../components/BrokerScopeFilter";
import { CrmNavChips } from "../components/CrmNavChips";
import { ProfileIconButton } from "../components/ProfileIconButton";
import { ThemeToggleButton } from "../components/ThemeToggleButton";
import { KanbanBoard } from "../components/kanban/KanbanBoard";
import { useNotifications } from "../crm/NotificationsContext";

export function HomePage() {
  const { user, loading, isGerente } = useAuth();
  const { events, brokerFilter } = useAgenda();
  const brokerMarks = useBrokerMarks();
  const { unreadCount, markAllRead } = useNotifications();
  const [showNotes, setShowNotes] = useState(false);
  const avisos = useMemo(() => upcomingBrokerAvisos(events), [events]);

  if (loading) return null;

  if (!user) {
    return <Navigate to="/login" replace />;
  }

  const rawName = user.firstName?.trim() || "corretor";
  const firstName = rawName.charAt(0).toUpperCase() + rawName.slice(1);
  const badgeCount = unreadCount > 0 ? 1 : 0;

  return (
    <div className="imoveis-shell leads-shell">
      <header className="imoveis-header">
        <h1 className="imoveis-header__greeting">Olá, {firstName}</h1>
        <div className="imoveis-header__actions">
          {isGerente ? (
            <Link to="/admin" className="imoveis-icon-btn" aria-label="Admin">
              <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
                <path
                  d="M4 7.5h16M4 12h16M4 16.5h10"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.8"
                  strokeLinecap="round"
                />
              </svg>
            </Link>
          ) : null}
          <ThemeToggleButton />
          <button
            type="button"
            className="imoveis-icon-btn"
            aria-label="Notificações"
            aria-expanded={showNotes}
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
            {badgeCount > 0 ? (
              <span className="imoveis-icon-btn__badge">
                {badgeCount > 99 ? "99+" : badgeCount}
              </span>
            ) : null}
          </button>
          <ProfileIconButton />
        </div>
      </header>

      {showNotes ? (
        <div className="imoveis-notes">
          <h2>Avisos</h2>
          {avisos.length === 0 ? (
            <p>Nenhum aviso ainda.</p>
          ) : (
            <ul>
              {avisos.map((event) => {
                const email = event.brokerEmail?.trim().toLowerCase() ?? "";
                const mark = email ? brokerMarks[email] : undefined;
                const tone =
                  isGerente && !brokerFilter ? mark?.tone ?? null : null;
                const line = formatCrmAviso(
                  event,
                  isGerente ? mark?.name : undefined,
                );
                return (
                  <li
                    key={event.id}
                    className={tone ? `imoveis-notes__tone--${tone}` : undefined}
                  >
                    <span className="imoveis-notes__item imoveis-notes__item--row">
                      {line}
                    </span>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      ) : null}

      <main className="leads-main">
        <div className="leads-main__intro">
          <div className="leads-main__chips-row">
            <CrmNavChips active="kanban" />
            <Link to="/inicio/novo" className="leads-main__new">
              Novo cliente
            </Link>
            <Link to="/inicio/lista" className="leads-main__list">
              LISTA CLIENTES
            </Link>
          </div>
          <BrokerScopeFilter />
        </div>
        <KanbanBoard />
      </main>

      <BrokerBottomNav active="leads" />
    </div>
  );
}
