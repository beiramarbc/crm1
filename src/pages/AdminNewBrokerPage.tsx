import { useState, type FormEvent } from "react";
import { Link, Navigate, useNavigate } from "react-router-dom";
import { api } from "../api/client";
import { useAuth } from "../auth/AuthContext";
import { PrimaryButton } from "../components/PrimaryButton";
import { TextField } from "../components/TextField";
import { ThemeToggleButton } from "../components/ThemeToggleButton";

export function AdminNewBrokerPage() {
  const { user, loading: authLoading, isGerente } = useAuth();
  const navigate = useNavigate();
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [canCreateProperty, setCanCreateProperty] = useState(true);

  if (authLoading) return null;
  if (!user) return <Navigate to="/admin/login" replace />;
  if (!isGerente) return <Navigate to="/imoveis" replace />;

  async function handleCreate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setNotice("");
    setBusy(true);
    try {
      const result = await api.createBroker({
        firstName,
        lastName,
        email,
        phone,
        canCreateProperty,
      });
      setFirstName("");
      setLastName("");
      setEmail("");
      setPhone("");
      setCanCreateProperty(true);
      setNotice(
        result.accessUrl
          ? `Corretor cadastrado. Link de acesso: ${result.accessUrl}`
          : "Corretor cadastrado.",
      );
      if (result.accessUrl && navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(result.accessUrl).catch(() => undefined);
      }
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Falha ao cadastrar corretor.",
      );
    } finally {
      setBusy(false);
    }
  }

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

      {error ? <p className="admin-banner admin-banner--error">{error}</p> : null}
      {notice ? <p className="admin-banner">{notice}</p> : null}

      <section className="admin-card">
        <p className="admin-card__hint">
          O corretor recebe um link de acesso para criar a própria senha.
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
        {notice ? (
          <p className="admin-card__hint" style={{ marginTop: "0.85rem" }}>
            <Link to="/admin">Voltar ao painel</Link>
          </p>
        ) : null}
      </section>
    </div>
  );
}
