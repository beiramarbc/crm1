import { useEffect, useState, type FormEvent } from "react";
import { Link, Navigate, useParams } from "react-router-dom";
import { api } from "../api/client";
import { useAuth } from "../auth/AuthContext";
import { AuthShell } from "../components/AuthShell";
import { PrimaryButton } from "../components/PrimaryButton";
import { TextField } from "../components/TextField";

export function BrokerAccessPage() {
  const { token = "" } = useParams();
  const { user, loading: authLoading } = useAuth();
  const [info, setInfo] = useState<{
    email: string;
    firstName: string;
    lastName: string;
  } | null>(null);
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [bootError, setBootError] = useState("");

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const data = await api.getInvite(token);
        if (!cancelled) setInfo(data);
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

  if (authLoading) return null;
  if (user) return <Navigate to="/imoveis" replace />;

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    if (password.length < 6) {
      setError("A senha precisa ter pelo menos 6 caracteres.");
      return;
    }
    setLoading(true);
    try {
      await api.acceptInvite(token, password);
      window.location.assign("/imoveis");
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Não foi possível ativar o acesso.",
      );
    } finally {
      setLoading(false);
    }
  }

  return (
    <AuthShell
      mode="signup"
      title="Ativar acesso"
      backTo="/login"
      footer={
        <p className="auth-linkline">
          Já ativou? <Link to="/login">Entrar</Link>
        </p>
      }
    >
      {bootError ? (
        <p className="auth-error">{bootError}</p>
      ) : !info ? (
        <p className="auth-linkline">Carregando convite…</p>
      ) : (
        <form className="auth-form" onSubmit={handleSubmit} noValidate>
          <p className="auth-linkline" style={{ marginTop: 0 }}>
            Olá, {info.firstName}. Defina sua senha para {info.email}.
          </p>
          <TextField
            id="access-password"
            label="Nova senha"
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            autoComplete="new-password"
          />
          {error ? <p className="auth-error">{error}</p> : null}
          <PrimaryButton type="submit" disabled={loading}>
            {loading ? "Ativando…" : "Ativar e entrar"}
          </PrimaryButton>
        </form>
      )}
    </AuthShell>
  );
}
