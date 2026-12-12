import { useEffect, useMemo, useState, type FormEvent } from "react";
import { Link, Navigate } from "react-router-dom";
import {
  api,
  type AdminBroker,
  type AdminStats,
} from "../api/client";
import { useAuth } from "../auth/AuthContext";
import { PrimaryButton } from "../components/PrimaryButton";
import { ProfileIconButton } from "../components/ProfileIconButton";
import { TextField } from "../components/TextField";
import { ThemeToggleButton } from "../components/ThemeToggleButton";
import {
  PERIOD_OPTIONS,
  type PeriodId,
} from "../components/kanban/periodFilter";
import { useNotifications } from "../crm/NotificationsContext";

const RING_METRICS = [
  {
    key: "novosClientes" as const,
    label: "Novos clientes",
    gradient: ["#ff4d8d", "#ff8a3d"],
  },
  {
    key: "impulsosGerados" as const,
    label: "Impulsos gerados",
    gradient: ["#2fe0c2", "#2f7cf6"],
  },
  {
    key: "linksRastreaveis" as const,
    label: "Links rastreáveis",
    gradient: ["#5b8cff", "#b45cff"],
  },
];

function RingMetric({
  percent,
  count,
  label,
  gradientId,
  colors,
}: {
  percent: number;
  count: number;
  label: string;
  gradientId: string;
  colors: [string, string];
}) {
  const size = 96;
  const stroke = 8;
  const radius = (size - stroke) / 2;
  const circumference = 2 * Math.PI * radius;
  const clamped = Math.max(0, Math.min(100, percent));
  const offset = circumference - (clamped / 100) * circumference;

  return (
    <div className="admin-ring">
      <svg
        className="admin-ring__svg"
        width={size}
        height={size}
        viewBox={`0 0 ${size} ${size}`}
        aria-hidden="true"
      >
        <defs>
          <linearGradient id={gradientId} x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor={colors[0]} />
            <stop offset="100%" stopColor={colors[1]} />
          </linearGradient>
        </defs>
        <circle
          className="admin-ring__track"
          cx={size / 2}
          cy={size / 2}
          r={radius}
          strokeWidth={stroke}
          fill="none"
        />
        <circle
          className="admin-ring__value"
          cx={size / 2}
          cy={size / 2}
          r={radius}
          strokeWidth={stroke}
          fill="none"
          stroke={`url(#${gradientId})`}
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={offset}
          transform={`rotate(-90 ${size / 2} ${size / 2})`}
        />
      </svg>
      <div className="admin-ring__center">
        <strong>{clamped}%</strong>
        <span>{count}</span>
      </div>
      <p className="admin-ring__label">{label}</p>
    </div>
  );
}

export function AdminPage() {
  const { user, loading: authLoading, isGerente, logout } = useAuth();
  const { notifications, unreadCount, markAllRead } = useNotifications();
  const [brokers, setBrokers] = useState<AdminBroker[]>([]);
  const [stats, setStats] = useState<AdminStats | null>(null);
  const [period, setPeriod] = useState<PeriodId>("hoje");
  const [brokerScope, setBrokerScope] = useState<"todos" | string>("todos");
  const [showNotes, setShowNotes] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [canCreateProperty, setCanCreateProperty] = useState(true);
  const badgeCount = unreadCount > 0 ? 1 : 0;

  async function refresh(nextPeriod = period) {
    const [nextBrokers, nextStats] = await Promise.all([
      api.listBrokers(),
      api.adminStats(nextPeriod),
    ]);
    setBrokers(nextBrokers);
    setStats(nextStats);
    setBrokerScope((current) => {
      if (current === "todos") return current;
      return nextBrokers.some((broker) => broker.email === current)
        ? current
        : "todos";
    });
  }

  useEffect(() => {
    if (!user || !isGerente) return;
    let cancelled = false;
    (async () => {
      try {
        await refresh(period);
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
  }, [user, isGerente, period]);

  const scopedRows = useMemo(() => {
    const rows = stats?.byBroker ?? [];
    if (brokerScope === "todos") return rows;
    return rows.filter((row) => row.email === brokerScope);
  }, [stats, brokerScope]);

  const indicators = useMemo(() => {
    if (!stats) {
      return {
        novosClientes: { count: 0, percent: 0 },
        impulsosGerados: { count: 0, percent: 0 },
        linksRastreaveis: { count: 0, percent: 0 },
      };
    }
    if (brokerScope === "todos") return stats.indicators;
    const row = scopedRows[0];
    const novosClientes = row?.novosClientes ?? 0;
    const impulsosGerados = row?.impulsosGerados ?? 0;
    const linksRastreaveis = row?.linksRastreaveis ?? 0;
    const peak = Math.max(novosClientes, impulsosGerados, linksRastreaveis, 1);
    const pct = (n: number) => Math.round((n / peak) * 100);
    return {
      novosClientes: { count: novosClientes, percent: pct(novosClientes) },
      impulsosGerados: { count: impulsosGerados, percent: pct(impulsosGerados) },
      linksRastreaveis: {
        count: linksRastreaveis,
        percent: pct(linksRastreaveis),
      },
    };
  }, [stats, brokerScope, scopedRows]);

  const barPeak = useMemo(() => {
    return Math.max(
      1,
      ...scopedRows.flatMap((row) => [
        row.novosClientes,
        row.impulsosGerados,
        row.linksRastreaveis,
      ]),
    );
  }, [scopedRows]);

  const scopeLabel =
    brokerScope === "todos"
      ? "Todos os corretores"
      : scopedRows[0]?.name ||
        brokers.find((broker) => broker.email === brokerScope)?.firstName ||
        "Corretor";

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
        </div>
        <div className="admin-header__right">
          <div className="admin-crm-icons" aria-label="Menu do CRM">
            <Link to="/inicio" className="imoveis-icon-btn" aria-label="Menu">
              <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
                <path
                  d="M4 7.5h16M4 12h16M4 16.5h10"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.8"
                  strokeLinecap="round"
                />
              </svg>
            </Link>
            <ThemeToggleButton />
            <button
              type="button"
              className="imoveis-icon-btn"
              aria-label="Notificações"
              aria-expanded={showNotes}
              onClick={() => {
                setShowNotes((open) => !open);
                if (!showNotes) markAllRead();
              }}
            >
              <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
                <path
                  d="M6 9.5a6 6 0 0 1 12 0c0 5 1.5 6.5 1.5 6.5H4.5S6 14.5 6 9.5z"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.8"
                  strokeLinejoin="round"
                />
                <path
                  d="M10 18.5a2 2 0 0 0 4 0"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.8"
                  strokeLinecap="round"
                />
              </svg>
              {badgeCount > 0 ? (
                <span className="imoveis-icon-btn__badge">
                  {badgeCount > 99 ? "99+" : badgeCount}
                </span>
              ) : null}
            </button>
            <ProfileIconButton />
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
        </div>
      </header>

      {showNotes ? (
        <div className="imoveis-notes admin-notes">
          <h2>Avisos</h2>
          {notifications.length === 0 ? (
            <p>Nenhum aviso ainda.</p>
          ) : (
            <ul>
              {notifications.slice(0, 8).map((note) => (
                <li key={note.id}>
                  <strong>{note.title}</strong>
                  <span>{note.body}</span>
                </li>
              ))}
            </ul>
          )}
        </div>
      ) : null}

      {error ? <p className="admin-banner admin-banner--error">{error}</p> : null}
      {notice ? <p className="admin-banner">{notice}</p> : null}

      <section className="admin-metrics" aria-label="Indicadores do CRM">
        <div
          className="period-filter admin-period"
          role="radiogroup"
          aria-label="Período"
        >
          {PERIOD_OPTIONS.map((option) => {
            const selected = period === option.id;
            return (
              <button
                key={option.id}
                type="button"
                role="radio"
                aria-checked={selected}
                className={`period-filter__btn${selected ? " is-selected" : ""}`}
                onClick={() => setPeriod(option.id)}
              >
                {option.label}
              </button>
            );
          })}
        </div>

        <label className="admin-scope" htmlFor="admin-broker-scope">
          <span className="admin-scope__label">Performance</span>
          <select
            id="admin-broker-scope"
            className="admin-scope__select"
            value={brokerScope}
            onChange={(event) =>
              setBrokerScope(
                event.target.value === "todos" ? "todos" : event.target.value,
              )
            }
          >
            <option value="todos">Todos os corretores</option>
            {brokers.map((broker) => (
              <option key={broker.email} value={broker.email}>
                {`${broker.firstName} ${broker.lastName}`.trim() || broker.email}
              </option>
            ))}
          </select>
        </label>

        <div className="admin-rings">
          {RING_METRICS.map((metric) => {
            const data = indicators[metric.key];
            return (
              <RingMetric
                key={metric.key}
                percent={data.percent}
                count={data.count}
                label={metric.label}
                gradientId={`admin-ring-${metric.key}`}
                colors={metric.gradient as [string, string]}
              />
            );
          })}
        </div>

        <div className="admin-chart-card">
          <div className="admin-chart-card__head">
            <h2>{scopeLabel}</h2>
            <ul className="admin-chart-legend" aria-label="Legenda">
              <li>
                <span className="admin-chart-legend__swatch admin-chart-legend__swatch--a" />
                Clientes
              </li>
              <li>
                <span className="admin-chart-legend__swatch admin-chart-legend__swatch--b" />
                Impulsos
              </li>
              <li>
                <span className="admin-chart-legend__swatch admin-chart-legend__swatch--c" />
                Links
              </li>
            </ul>
          </div>
          {scopedRows.length === 0 ? (
            <p className="admin-empty">Nenhum corretor para comparar ainda.</p>
          ) : (
            <div className="admin-vbars" role="img" aria-label="Gráfico por corretor">
              {scopedRows.map((row) => (
                <div key={row.email} className="admin-vbars__group">
                  <div className="admin-vbars__cols">
                    <div
                      className="admin-vbars__bar admin-vbars__bar--a"
                      style={{
                        height: `${Math.max(
                          8,
                          Math.round((row.novosClientes / barPeak) * 100),
                        )}%`,
                      }}
                      title={`Novos clientes: ${row.novosClientes}`}
                    />
                    <div
                      className="admin-vbars__bar admin-vbars__bar--b"
                      style={{
                        height: `${Math.max(
                          8,
                          Math.round((row.impulsosGerados / barPeak) * 100),
                        )}%`,
                      }}
                      title={`Impulsos: ${row.impulsosGerados}`}
                    />
                    <div
                      className="admin-vbars__bar admin-vbars__bar--c"
                      style={{
                        height: `${Math.max(
                          8,
                          Math.round((row.linksRastreaveis / barPeak) * 100),
                        )}%`,
                      }}
                      title={`Links: ${row.linksRastreaveis}`}
                    />
                  </div>
                  <span className="admin-vbars__label">
                    {row.name.split(" ")[0] || row.name}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </section>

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
    </div>
  );
}
