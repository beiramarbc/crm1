import { useState, type FormEvent } from "react";
import { Link, Navigate, useNavigate } from "react-router-dom";
import { api } from "../api/client";
import { useAuth } from "../auth/AuthContext";
import { PrimaryButton } from "../components/PrimaryButton";
import { TextField } from "../components/TextField";
import { ThemeToggleButton } from "../components/ThemeToggleButton";
import { whatsappUrl } from "../data/kanban";

function publicAccessUrl(accessUrl: string): string {
  try {
    const parsed = new URL(accessUrl);
    return `${window.location.origin}${parsed.pathname}${parsed.search}`;
  } catch {
    return accessUrl;
  }
}

function WhatsAppIcon() {
  return (
    <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true">
      <path
        fill="currentColor"
        d="M12.04 2c-5.46 0-9.9 4.43-9.9 9.9 0 1.74.45 3.44 1.32 4.94L2 22l5.3-1.39a9.87 9.87 0 0 0 4.74 1.21h.01c5.46 0 9.9-4.44 9.9-9.9C22 6.44 17.5 2 12.04 2zm5.78 14.15c-.24.68-1.4 1.25-1.93 1.33-.5.07-1.13.1-1.82-.11-.42-.13-.96-.31-1.66-.61-2.92-1.26-4.82-4.2-4.96-4.4-.14-.19-1.15-1.53-1.15-2.92 0-1.39.73-2.07.99-2.36.26-.29.57-.36.76-.36h.55c.17 0 .41-.06.64.49.24.57.81 1.98.88 2.12.07.14.12.31.02.5-.1.19-.14.31-.28.48-.14.17-.3.38-.43.51-.14.14-.29.29-.12.57.17.28.75 1.24 1.61 2.01 1.11.99 2.04 1.3 2.33 1.44.29.14.45.12.62-.07.17-.19.72-.84.91-1.13.19-.28.39-.24.65-.14.26.1 1.66.78 1.95.93.29.14.48.21.55.33.07.12.07.68-.17 1.36z"
      />
    </svg>
  );
}

export function AdminNewBrokerPage() {
  const { user, loading: authLoading, isGerente } = useAuth();
  const navigate = useNavigate();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [password, setPassword] = useState("");
  const [canCreateProperty, setCanCreateProperty] = useState(true);
  const [createdLink, setCreatedLink] = useState("");
  const [createdName, setCreatedName] = useState("");
  const [createdPhone, setCreatedPhone] = useState("");
  const [createdLogin, setCreatedLogin] = useState("");
  const [createdPassword, setCreatedPassword] = useState("");

  if (authLoading) return null;
  if (!user) return <Navigate to="/admin/login" replace />;
  if (!isGerente) return <Navigate to="/imoveis" replace />;

  function resetForm() {
    setError("");
    setCopied(false);
    setCreatedLink("");
    setCreatedName("");
    setCreatedPhone("");
    setCreatedLogin("");
    setCreatedPassword("");
    setFirstName("");
    setLastName("");
    setEmail("");
    setPhone("");
    setPassword("");
    setCanCreateProperty(true);
  }

  async function handleCreate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setCopied(false);
    setBusy(true);
    try {
      const result = await api.createBroker({
        firstName,
        lastName,
        email,
        phone,
        password,
        canCreateProperty,
      });
      const link = result.accessUrl
        ? publicAccessUrl(result.accessUrl)
        : "";
      const fullName = `${firstName.trim()} ${lastName.trim()}`.trim();
      setCreatedLink(link);
      setCreatedName(fullName);
      setCreatedPhone(phone.trim());
      setCreatedLogin(result.login || email.trim().toLowerCase());
      setCreatedPassword(result.password || password);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Falha ao cadastrar corretor.",
      );
    } finally {
      setBusy(false);
    }
  }

  const shareMessage = [
    `Olá${createdName ? ` ${createdName}` : ""}! Seu acesso ao CRM Beira Mar BC:`,
    `Login: ${createdLogin}`,
    `Senha: ${createdPassword}`,
    `Link: ${createdLink}`,
  ].join("\n");

  async function copyLink() {
    if (!shareMessage) return;
    try {
      await navigator.clipboard?.writeText(shareMessage);
      setCopied(true);
    } catch {
      setCopied(false);
    }
  }

  const whatsAppShareHref =
    createdLink && createdPhone.replace(/\D/g, "")
      ? `${whatsappUrl(createdPhone)}?text=${encodeURIComponent(shareMessage)}`
      : "";

  return (
    <div className="admin-shell">
      <header className="admin-header admin-header--simple">
        <div>
          <p className="admin-header__eyebrow">Beira Mar BC</p>
          <h1 className="admin-header__title">Cadastrar corretor</h1>
        </div>
        <div className="admin-header__actions">
          <ThemeToggleButton />
          <button
            type="button"
            className="admin-link-btn admin-link-btn--ghost"
            onClick={() => navigate("/admin")}
          >
            Voltar
          </button>
        </div>
      </header>

      {error && !createdLink ? (
        <p className="admin-banner admin-banner--error">{error}</p>
      ) : null}

      {createdLink ? (
        <section className="admin-card">
          <div className="presentation-result">
            <h2>Link de acesso pronto</h2>
            <p>
              Envie login, senha e o link no WhatsApp do corretor. No primeiro
              acesso ele confirma esses dados na tela de login.
            </p>
            <code className="presentation-result__link">{shareMessage}</code>
            {error ? (
              <p className="auth-error" role="alert">
                {error}
              </p>
            ) : null}
            <div className="presentation-result__actions">
              <PrimaryButton type="button" onClick={() => void copyLink()}>
                {copied ? "Copiado" : "Copiar link"}
              </PrimaryButton>
              {whatsAppShareHref ? (
                <a
                  className="presentation-result__open"
                  href={whatsAppShareHref}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  <WhatsAppIcon />
                  Enviar no WhatsApp
                </a>
              ) : (
                <p className="admin-card__hint">
                  Cadastre o telefone do corretor para enviar no WhatsApp.
                </p>
              )}
            </div>
          </div>
          <button
            type="button"
            className="admin-secondary-btn"
            onClick={resetForm}
          >
            Cadastrar outro
          </button>
          <Link to="/admin/corretores" className="admin-secondary-btn">
            Ver corretores
          </Link>
        </section>
      ) : (
        <section className="admin-card">
          <p className="admin-card__hint">
            Defina a senha do corretor. Login, senha e o link vão juntos no
            WhatsApp e no copiar.
          </p>
          <form className="admin-form" onSubmit={handleCreate}>
            <div className="admin-form__grid">
              <TextField
                id="admin-broker-first"
                label="Nome"
                value={firstName}
                onChange={(e) => setFirstName(e.target.value)}
              />
              <TextField
                id="admin-broker-last"
                label="Sobrenome"
                value={lastName}
                onChange={(e) => setLastName(e.target.value)}
              />
              <TextField
                id="admin-broker-email"
                label="E-mail"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
              <TextField
                id="admin-broker-phone"
                label="Telefone"
                type="tel"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
              />
              <TextField
                id="admin-broker-password"
                label="Senha"
                type="password"
                autoComplete="new-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />
            </div>
            <label className="admin-check">
              <input
                type="checkbox"
                checked={canCreateProperty}
                onChange={(e) => setCanCreateProperty(e.target.checked)}
              />
              Pode cadastrar imóvel
            </label>
            <PrimaryButton type="submit" disabled={busy}>
              {busy ? "Salvando…" : "Cadastrar e gerar link"}
            </PrimaryButton>
          </form>
          <Link to="/admin/corretores" className="admin-secondary-btn">
            Ver corretores
          </Link>
        </section>
      )}
    </div>
  );
}
