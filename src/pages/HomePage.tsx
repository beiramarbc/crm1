import { Navigate } from "react-router-dom";
import { useAuth } from "../auth/AuthContext";
import { PrimaryButton } from "../components/PrimaryButton";

export function HomePage() {
  const { user, logout } = useAuth();

  if (!user) {
    return <Navigate to="/login" replace />;
  }

  const displayName = [user.firstName, user.lastName].filter(Boolean).join(" ");

  return (
    <div className="home">
      <div className="home__card">
        <p className="home__eyebrow">Beira Mar BC</p>
        <h1 className="home__title">Olá, {displayName || "corretor"}!</h1>
        <p className="home__text">
          Você entrou no CRM. As próximas telas (clientes, imóveis e mais) vão
          aparecer aqui em breve.
        </p>
        <p className="home__meta">{user.email}</p>
        <PrimaryButton type="button" onClick={logout} fullWidth={false}>
          Sair
        </PrimaryButton>
      </div>
    </div>
  );
}
