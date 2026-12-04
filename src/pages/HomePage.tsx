import { Navigate } from "react-router-dom";
import { useAuth } from "../auth/AuthContext";
import { KanbanBoard } from "../components/kanban/KanbanBoard";

export function HomePage() {
  const { user, logout } = useAuth();

  if (!user) {
    return <Navigate to="/login" replace />;
  }

  const displayName = [user.firstName, user.lastName].filter(Boolean).join(" ");

  return (
    <div className="crm-shell">
      <header className="crm-topbar">
        <div className="crm-topbar__brand">
          <span className="crm-topbar__mark" aria-hidden="true">
            B
          </span>
          <div>
            <p className="crm-topbar__title">Beira Mar BC</p>
            <p className="crm-topbar__subtitle">
              Olá, {displayName || "corretor"}
            </p>
          </div>
        </div>
        <button type="button" className="crm-topbar__logout" onClick={logout}>
          Sair
        </button>
      </header>

      <main className="crm-main">
        <div className="crm-main__intro">
          <h1 className="crm-main__heading">Clientes</h1>
          <p className="crm-main__hint">
            Deslize para o lado para ver todas as etapas.
          </p>
        </div>
        <KanbanBoard />
      </main>
    </div>
  );
}
