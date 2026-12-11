import { useEffect, useMemo, useState, type FormEvent } from "react";
import { Link, Navigate } from "react-router-dom";
import {
  api,
  type AdminBroker,
  type AdminStats,
} from "../api/client";
import { useAuth } from "../auth/AuthContext";
import { PrimaryButton } from "../components/PrimaryButton";
import { TextField } from "../components/TextField";
import { ThemeToggleButton } from "../components/ThemeToggleButton";

function maxCount(items: Array<{ count: number }>): number {
  return Math.max(1, ...items.map((item) => item.count));
}

function BarChart({
  items,
  empty,
}: {
  items: Array<{ key: string; label: string; count: number }>;
  empty: string;
}) {
  const peak = maxCount(items);
  if (items.length === 0) {
    return <p className="admin-empty">{empty}</p>;
  }
  return (
    <ul className="admin-bars" aria-label="Gráfico">
      {items.map((item) => (
        <li key={item.key} className="admin-bars__row">
          <span className="admin-bars__label">{item.label}</span>
          <div className="admin-bars__track">
            <div
              className="admin-bars__fill"
              style={{ width: `${Math.round((item.count / peak) * 100)}%` }}
            />
          </div>
          <span className="admin-bars__value">{item.count}</span>
        </li>
      ))}
    </ul>
  );
}

export function AdminPage() {
  const { user, loading: authLoading, isGerente, logout } = useAuth();
  const [brokers, setBrokers] = useState<AdminBroker[]>([]);
  const [stats, setStats] = useState<AdminStats | null>(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [canCreateProperty, setCanCreateProperty] = useState(true);

  async function refresh() {
    const [nextBrokers, nextStats] = await Promise.all([
      api.listBrokers(),
      api.adminStats(),
    ]);
    setBrokers(nextBrokers);
    setStats(nextStats);
  }

  useEffect(() => {
    if (!user || !isGerente) return;
    let cancelled = false;
    (async () => {
      try {
        await refresh();
      } catch (err) {
        if (!cancelled) {
          setError(
            err instanceof Error
              ? err.message
              : "Não foi possível carregar o painel.",
          );
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [user, isGerente]);

  const clientsBars = useMemo(
    () =>
      (stats?.clientsPerBroker ?? []).map((item) => ({
        key: item.email,
        label: item.name,
        count: item.count,
      })),
    [stats],
  );
  const impulsoBars = useMemo(
    () =>
      (stats?.impulsosPerBroker ?? []).map((item) => ({
        key: item.email,
        label: item.name,
        count: item.count,
      })),
    [stats],
  );
  const stageBars = useMemo(
    () =>
      (stats?.clientsPerStage ?? []).map((item) => ({
        key: item.columnId,
        label: item.title,
        count: item.count,
      })),
    [stats],
  );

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
      await refresh();
      setNotice(
        result.accessUrl
          ? `Corretor cadastrado. Link de acesso: ${result.accessUrl}`
          : "Corretor cadastrado.",
      );
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Falha ao cadastrar corretor.",
      );
    } finally {
      setBusy(false);
    }
  }

  async function toggleCreate(broker: AdminBroker) {
    setError("");
    setBusy(true);
    try {
      await api.updateBroker(broker.email, {
        canCreateProperty: !broker.canCreateProperty,
      });
      await refresh();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Não foi possível atualizar a permissão.",
      );
    } finally {
      setBusy(false);
    }
  }

  async function sendInvite(broker: AdminBroker) {
    setError("");
    setNotice("");
    setBusy(true);
    try {
      const result = await api.inviteBroker(broker.email);
      await refresh();
      const url = result.accessUrl || "";
      setNotice(url ? `Link de acesso: ${url}` : "Convite gerado.");
      if (url && navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(url).catch(() => undefined);
      }
      if (url) {
        const text = encodeURIComponent(
          `Olá${broker.firstName ? `, ${broker.firstName}` : ""}! Seu acesso ao CRM Beira Mar BC:\n${url}`,
        );
        window.open(`https://wa.me/?text=${text}`, "_blank", "noopener,noreferrer");
      }
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Não foi possível gerar o link de acesso.",
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="admin-shell">
      <header className="admin-header">
        <div>
          <p className="admin-header__eyebrow">Beira Mar BC</p>
          <h1 className="admin-header__title">Painel admin</h1>
          <p className="admin-header__sub">
            Olá, {user.firstName || "Maicon"}. Controle os corretores e acompanhe o CRM.
          </p>
        </div>
        <div className="admin-header__actions">
          <ThemeToggleButton />
          <Link to="/inicio" className="admin-link-btn">
            CRM
          </Link>
          <button
            type="button"
            className="admin-link-btn admin-link-btn--ghost"
            onClick={() => void logout().then(() => undefined)}
          >
            Sair
          </button>
        </div>
      </header>

      {error ? <p className="admin-banner admin-banner--error">{error}</p> : null}
      {notice ? <p className="admin-banner">{notice}</p> : null}

      <section className="admin-card">
        <h2>Cadastrar corretor</h2>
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
      </section>

      <section className="admin-card">
        <h2>Corretores</h2>
        {brokers.length === 0 ? (
          <p className="admin-empty">Nenhum corretor cadastrado ainda.</p>
        ) : (
          <ul className="admin-broker-list">
            {brokers.map((broker) => (
              <li key={broker.email} className="admin-broker">
                <div>
                  <strong>
                    {broker.firstName} {broker.lastName}
                  </strong>
                  <span>{broker.email}</span>
                  <span>{broker.phone}</span>
                  <span className="admin-broker__status">
                    {broker.invitePending
                      ? "Aguardando ativação"
                      : "Acesso ativo"}
                    {" · "}
                    {broker.canCreateProperty
                      ? "Pode cadastrar imóvel"
                      : "Sem cadastro de imóvel"}
                  </span>
                </div>
                <div className="admin-broker__actions">
                  <button
                    type="button"
                    className="admin-mini-btn"
                    disabled={busy}
                    onClick={() => void toggleCreate(broker)}
                  >
                    {broker.canCreateProperty
                      ? "Bloquear imóvel"
                      : "Liberar imóvel"}
                  </button>
                  <button
                    type="button"
                    className="admin-mini-btn admin-mini-btn--accent"
                    disabled={busy}
                    onClick={() => void sendInvite(broker)}
                  >
                    Enviar link
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="admin-grid">
        <article className="admin-card">
          <h2>Clientes por corretor</h2>
          <BarChart items={clientsBars} empty="Sem clientes ainda." />
        </article>
        <article className="admin-card">
          <h2>Impulsos gerados</h2>
          <BarChart items={impulsoBars} empty="Nenhum impulso gerado." />
        </article>
        <article className="admin-card">
          <h2>Clientes por etapa do CRM</h2>
          <BarChart items={stageBars} empty="Sem clientes no funil." />
        </article>
        <article className="admin-card">
          <h2>Cliente com mais impulsos</h2>
          {stats?.topClient ? (
            <div className="admin-top-client">
              <strong>{stats.topClient.name}</strong>
              <span>{stats.topClient.phone}</span>
              <span>Corretor: {stats.topClient.brokerName}</span>
              <span className="admin-top-client__score">
                {stats.topClient.impulsos} impulsos
              </span>
            </div>
          ) : (
            <p className="admin-empty">Ainda sem impulsos vinculados a clientes.</p>
          )}
        </article>
      </section>
    </div>
  );
}
