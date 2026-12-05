import { Link, Navigate } from "react-router-dom";
import { roleLabel, useAuth } from "../auth/AuthContext";
import { BrokerBottomNav } from "../components/BrokerBottomNav";
import { BrokerScopeFilter } from "../components/BrokerScopeFilter";
import { CrmNavChips } from "../components/CrmNavChips";
import { KanbanBoard } from "../components/kanban/KanbanBoard";

export function HomePage() {
  const { user, loading, logout } = useAuth();

  if (loading) return null;

  if (!user) {
    return <Navigate to="/login" replace />;
  }

  const displayName = [user.firstName, user.lastName].filter(Boolean).join(" ");

  return (
    <div className="crm-shell crm-shell--with-nav">
      <header className="crm-topbar">
        <div className="crm-topbar__brand">
          <span className="crm-topbar__mark" aria-hidden="true">
            B
          </span>
          <div>
            <p className="crm-topbar__title">Beira Mar BC</p>
            <p className="crm-topbar__subtitle">
              Olá, {displayName || "corretor"} · {roleLabel(user.role)}
            </p>
          </div>
        </div>
        <button
          type="button"
          className="crm-topbar__logout"
          onClick={() => void logout()}
        >
          Sair
        </button>
      </header>

      <main className="crm-main">
        <div className="crm-main__intro">
          <CrmNavChips active="kanban" />
          <BrokerScopeFilter />
          <div className="crm-main__intro-row">
            <div>
              <h1 className="crm-main__heading">Clientes</h1>
              <p className="crm-main__hint">
                Deslize para o lado para ver todas as etapas.
              </p>
            </div>
            <Link to="/inicio/novo" className="crm-main__new">
              Novo cliente
            </Link>
          </div>
        </div>
        <KanbanBoard />
      </main>

      <BrokerBottomNav active="leads" />
    </div>
  );
}
