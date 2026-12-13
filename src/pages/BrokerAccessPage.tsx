import { useEffect, useState, type FormEvent } from "react";
import { Link, useParams } from "react-router-dom";
import { api } from "../api/client";
import { AuthShell } from "../components/AuthShell";
import { PrimaryButton } from "../components/PrimaryButton";
import { TextField } from "../components/TextField";

export function BrokerAccessPage() {
  const { token = "" } = useParams();
  const [info, setInfo] = useState<{
    email: string;
    firstName: string;
    lastName: string;
  } | null>(null);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [bootError, setBootError] = useState("");

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const data = await api.getInvite(token);
        if (!cancelled) {
          setInfo(data);
          setEmail(data.email);
        }
      } catch (err) {
        if (!cancelled) {
          setBootError(
            err instanceof Error ? err.message : "Link inválido ou expirado.",
          );
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [token]);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    if (!email.trim() || !password) {
      setError("Confirme o login e a senha enviados pelo administrador.");
      return;
    }
    setLoading(true);
    try {
      await api.acceptInvite(token, email, password);
      window.location.assign("/perfil");
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Não foi possível entrar. Confira login e senha.",
      );
    } finally {
      setLoading(false);
    }
  }

  return (
    <AuthShell
      mode="login"
      title="Login"
      footer={
        <p className="auth-linkline">
          Já tem acesso? <Link to="/login">Entrar</Link>
        </p>
      }
    >
      {bootError ? (
        <p className="auth-error">{bootError}</p>
      ) : !info ? (
        <p className="auth-linkline">Carregando acesso…</p>
      ) : (
        <form className="auth-form" onSubmit={handleSubmit} noValidate>
          <p className="auth-linkline" style={{ marginTop: 0 }}>
            Olá, {info.firstName}. Confirme o login e a senha enviados pelo
            administrador.
          </p>
          <TextField
            id="access-email"
            label="Login"
            type="email"
            autoComplete="username"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
          <TextField
            id="access-password"
            label="Senha"
            type="password"
            autoComplete="current-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
          {error ? (
            <p className="auth-error" role="alert">
              {error}
            </p>
          ) : null}
          <PrimaryButton type="submit" disabled={loading}>
            {loading ? "Entrando…" : "Entrar"}
          </PrimaryButton>
        </form>
      )}
    </AuthShell>
  );
}
