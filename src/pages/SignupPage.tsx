import { useState, type FormEvent } from "react";
import { Link, Navigate, useNavigate } from "react-router-dom";
import { useAuth } from "../auth/AuthContext";
import { AuthShell } from "../components/AuthShell";
import { PrimaryButton } from "../components/PrimaryButton";
import { TextField } from "../components/TextField";

export function SignupPage() {
  const { user, loading: authLoading, signup } = useAuth();
  const navigate = useNavigate();
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  if (authLoading) {
    return null;
  }

  if (user) {
    return <Navigate to="/imoveis" replace />;
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");

    if (
      !firstName.trim() ||
      !lastName.trim() ||
      !email.trim() ||
      !phone.trim() ||
      !password
    ) {
      setError("Preencha todos os campos para continuar.");
      return;
    }

    if (password !== confirmPassword) {
      setError("As senhas não são iguais.");
      return;
    }

    if (password.length < 6) {
      setError("A senha precisa ter pelo menos 6 caracteres.");
      return;
    }

    setLoading(true);
    try {
      await signup({ firstName, lastName, email, phone, password });
      navigate("/imoveis", { replace: true });
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Não foi possível criar a conta. Tente de novo.",
      );
    } finally {
      setLoading(false);
    }
  }

  return (
    <AuthShell
      mode="signup"
      title="Cadastro de Corretor"
      footer={
        <p className="auth-linkline">
          Já tem uma conta? <Link to="/login">Entrar</Link>
        </p>
      }
    >
      <form className="auth-form" onSubmit={handleSubmit} noValidate>
        <TextField
          id="signup-first-name"
          label="Nome"
          type="text"
          autoComplete="given-name"
          placeholder="Seu nome"
          value={firstName}
          onChange={(e) => setFirstName(e.target.value)}
        />
        <TextField
          id="signup-last-name"
          label="Sobrenome"
          type="text"
          autoComplete="family-name"
          placeholder="Seu sobrenome"
          value={lastName}
          onChange={(e) => setLastName(e.target.value)}
        />
        <TextField
          id="signup-email"
          label="E-mail"
          type="email"
          autoComplete="email"
          placeholder="seu@email.com"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
        />
        <TextField
          id="signup-phone"
          label="Telefone"
          type="tel"
          autoComplete="tel"
          inputMode="tel"
          placeholder="+55 (47) 99999-9999"
          value={phone}
          onChange={(e) => setPhone(e.target.value)}
        />
        <TextField
          id="signup-password"
          label="Senha"
          type="password"
          autoComplete="new-password"
          placeholder="••••••••"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
        />
        <TextField
          id="signup-confirm-password"
          label="Confirmar senha"
          type="password"
          autoComplete="new-password"
          placeholder="••••••••"
          value={confirmPassword}
          onChange={(e) => setConfirmPassword(e.target.value)}
        />
        {error ? <p className="auth-error" role="alert">{error}</p> : null}
        <PrimaryButton type="submit" disabled={loading}>
          {loading ? "Criando conta…" : "Cadastrar"}
        </PrimaryButton>
      </form>
    </AuthShell>
  );
}
