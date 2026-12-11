import { useState, type FormEvent } from "react";
import { Link, Navigate, useNavigate } from "react-router-dom";
import { useAuth } from "../auth/AuthContext";
import { AuthShell } from "../components/AuthShell";
import { PrimaryButton } from "../components/PrimaryButton";
import { TextField } from "../components/TextField";

export function AdminSignupPage() {
  const { user, loading: authLoading, isGerente, adminSignup } = useAuth();
  const navigate = useNavigate();
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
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
    if (!firstName.trim() || !email.trim() || !password) {
      setError("Preencha nome, e-mail e senha.");
      return;
    }
    setLoading(true);
    try {
      await adminSignup({
        firstName,
        lastName,
        email,
        phone,
        password,
      });
      navigate("/admin", { replace: true });
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Não foi possível criar o administrador.",
      );
    } finally {
      setLoading(false);
    }
  }

  return (
    <AuthShell
      mode="signup"
      title="Cadastro admin"
      backTo="/admin/login"
      footer={
        <p className="auth-linkline">
          Já tem conta admin? <Link to="/admin/login">Entrar</Link>
          <br />
          <Link to="/cadastro">Sou corretor</Link>
        </p>
      }
    >
      <form className="auth-form" onSubmit={handleSubmit} noValidate>
        <TextField
          id="admin-signup-first"
          label="Nome"
          value={firstName}
          onChange={(e) => setFirstName(e.target.value)}
          autoComplete="given-name"
        />
        <TextField
          id="admin-signup-last"
          label="Sobrenome"
          value={lastName}
          onChange={(e) => setLastName(e.target.value)}
          autoComplete="family-name"
        />
        <TextField
          id="admin-signup-email"
          label="E-mail"
          type="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          autoComplete="username"
        />
        <TextField
          id="admin-signup-phone"
          label="Telefone"
          type="tel"
          value={phone}
          onChange={(e) => setPhone(e.target.value)}
          autoComplete="tel"
        />
        <TextField
          id="admin-signup-password"
          label="Senha"
          type="password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          autoComplete="new-password"
        />
        {error ? <p className="auth-error">{error}</p> : null}
        <PrimaryButton type="submit" disabled={loading}>
          {loading ? "Criando…" : "Criar conta admin"}
        </PrimaryButton>
      </form>
    </AuthShell>
  );
}
