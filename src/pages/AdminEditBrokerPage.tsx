import { useEffect, useState, type FormEvent } from "react";
import { Navigate, useNavigate, useParams } from "react-router-dom";
import { api } from "../api/client";
import { useAuth } from "../auth/AuthContext";
import { PrimaryButton } from "../components/PrimaryButton";
import { TextField } from "../components/TextField";
import { ThemeToggleButton } from "../components/ThemeToggleButton";

export function AdminEditBrokerPage() {
  const { email: emailParam } = useParams<{ email: string }>();
  const email = decodeURIComponent(emailParam ?? "").trim().toLowerCase();
  const { user, loading: authLoading, isGerente } = useAuth();
  const navigate = useNavigate();
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [phone, setPhone] = useState("");
  const [canCreateProperty, setCanCreateProperty] = useState(true);

  useEffect(() => {
    if (!user || !isGerente || !email) return;
    let cancelled = false;
    (async () => {
      try {
        const rows = await api.listBrokers();
        const broker = rows.find((row) => row.email === email);
        if (!broker) {
          if (!cancelled) setError("Corretor não encontrado.");
          return;
        }
        if (!cancelled) {
          setFirstName(broker.firstName);
          setLastName(broker.lastName);
          setPhone(broker.phone);
          setCanCreateProperty(broker.canCreateProperty);
        }
      } catch (err) {
        if (!cancelled) {
          setError(
            err instanceof Error
              ? err.message
              : "Não foi possível carregar o corretor.",
          );
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [user, isGerente, email]);

  if (authLoading) return null;
  if (!user) return <Navigate to="/admin/login" replace />;
  if (!isGerente) return <Navigate to="/imoveis" replace />;
  if (!email) return <Navigate to="/admin/corretores" replace />;

  async function handleSave(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setNotice("");
    setBusy(true);
    try {
      await api.updateBroker(email, {
        firstName,
        lastName,
        phone,
        canCreateProperty,
      });
      setNotice("Corretor atualizado.");
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Não foi possível salvar o corretor.",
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
          <h1 className="admin-header__title">Editar corretor</h1>
        </div>
        <div className="admin-header__actions">
          <ThemeToggleButton />
          <button
            type="button"
            className="admin-link-btn admin-link-btn--ghost"
            onClick={() => navigate("/admin/corretores")}
          >
            Voltar
          </button>
        </div>
      </header>

      {error ? <p className="admin-banner admin-banner--error">{error}</p> : null}
      {notice ? <p className="admin-banner">{notice}</p> : null}

      <section className="admin-card">
        {loading ? (
          <p className="admin-empty">Carregando…</p>
        ) : (
          <form className="admin-form" onSubmit={handleSave}>
            <div className="admin-form__grid">
              <TextField
                id="admin-edit-first"
                label="Nome"
                value={firstName}
                onChange={(e) => setFirstName(e.target.value)}
              />
              <TextField
                id="admin-edit-last"
                label="Sobrenome"
                value={lastName}
                onChange={(e) => setLastName(e.target.value)}
              />
              <TextField
                id="admin-edit-email"
                label="E-mail"
                type="email"
                value={email}
                disabled
              />
              <TextField
                id="admin-edit-phone"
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
              {busy ? "Salvando…" : "Salvar"}
            </PrimaryButton>
          </form>
        )}
      </section>
    </div>
  );
}
