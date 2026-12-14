import { useState, type FormEvent } from "react";
import { Link, Navigate, useNavigate } from "react-router-dom";
import { useAuth } from "../auth/AuthContext";
import { AuthShell } from "../components/AuthShell";
import { PrimaryButton } from "../components/PrimaryButton";
import { TextField } from "../components/TextField";

export function AdminLoginPage() {
  const { user, loading: authLoading, isGerente, adminLogin } = useAuth();
  const navigate = useNavigate();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  if (authLoading) return null;

  if (user && isGerente) {
    return <Navigate to="/admin" replace />;
  }

  if (user && !isGerente) {
    return <Navigate to="/imoveis" replace />;
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    if (!email.trim() || !password) {
      setError("Preencha e-mail e senha do administrador.");
      return;
    }
    setLoading(true);
    try {
      await adminLogin(email, password);
      navigate("/admin", { replace: true });
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Não foi possível entrar. Tente de novo.",
      );
    } finally {
      setLoading(false);
    }
  }

  return (
    <AuthShell
      mode="login"
      title="Admin"
      badge="Painel do administrador"
      footer={
        <p className="auth-linkline">
          Primeiro acesso? <Link to="/admin/cadastro">Criar conta admin</Link>
          <br />
          <Link to="/login">Sou corretor</Link>
        </p>
      }
    >
      <form className="auth-form" onSubmit={handleSubmit} noValidate>
        <TextField
          id="admin-login-email"
          label="E-mail"
          type="email"
          autoComplete="username"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
        />
        <TextField
          id="admin-login-password"
          label="Senha"
          type="password"
          autoComplete="current-password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
        />
        {error ? <p className="auth-error">{error}</p> : null}
        <PrimaryButton type="submit" disabled={loading}>
          {loading ? "Entrando…" : "Entrar no painel"}
        </PrimaryButton>
      </form>
    </AuthShell>
  );
}
