import { Link, Navigate } from "react-router-dom";
import { useAuth } from "../auth/AuthContext";
import { AuthShell } from "../components/AuthShell";

export function SignupPage() {
  const { user, loading: authLoading } = useAuth();

  if (authLoading) {
    return null;
  }

  if (user) {
    return <Navigate to="/imoveis" replace />;
  }

  return (
    <AuthShell
      mode="signup"
      title="Cadastro fechado"
      footer={
        <p className="auth-linkline">
          Já tem o link? Use o que o admin enviou.
          <br />
          <Link to="/login">Ir para o login</Link>
        </p>
      }
    >
      <p className="auth-error" role="status">
        O cadastro aberto de corretor foi desativado. Peça ao administrador o
        link de acesso (com a senha que ele definiu).
      </p>
    </AuthShell>
  );
}
