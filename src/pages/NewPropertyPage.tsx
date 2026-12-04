import { Link, Navigate, useSearchParams } from "react-router-dom";
import { useAuth } from "../auth/AuthContext";
import { BrokerBottomNav } from "../components/BrokerBottomNav";

const ZONE_LABELS: Record<string, string> = {
  "frente-mar": "Frente mar",
  "quadra-mar": "Quadra mar",
  "segunda-quadra": "2a quadra",
};

export function NewPropertyPage() {
  const { user } = useAuth();
  const [params] = useSearchParams();
  const zone = params.get("zona") ?? "";
  const zoneLabel = ZONE_LABELS[zone] ?? "Imóveis";

  if (!user) {
    return <Navigate to="/login" replace />;
  }

  return (
    <div className="imoveis-shell imoveis-shell--form">
      <header className="imoveis-header">
        <Link to="/imoveis" className="imoveis-back" aria-label="Voltar">
          <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true">
            <path
              d="M15.5 5.5 9 12l6.5 6.5"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.2"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        </Link>
        <h1 className="imoveis-header__greeting imoveis-header__greeting--center">
          Novo imóvel
        </h1>
        <span className="imoveis-header__spacer" />
      </header>

      <main className="imoveis-placeholder">
        <p className="imoveis-placeholder__eyebrow">{zoneLabel}</p>
        <h2 className="imoveis-placeholder__title">Em breve</h2>
        <p className="imoveis-placeholder__text">
          O formulário de cadastro de imóvel ainda não está pronto. Por enquanto
          você já consegue ver todos os empreendimentos na tela inicial.
        </p>
        <Link to="/imoveis" className="imoveis-placeholder__btn">
          Voltar aos imóveis
        </Link>
      </main>

      <BrokerBottomNav active="imoveis" />
    </div>
  );
}
