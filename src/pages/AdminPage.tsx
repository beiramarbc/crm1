import { useEffect, useMemo, useState } from "react";
import { Link, Navigate } from "react-router-dom";
import {
  api,
  type AdminBroker,
  type AdminStats,
} from "../api/client";
import { useAuth } from "../auth/AuthContext";
import { ProfileIconButton } from "../components/ProfileIconButton";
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

const EVOLUTION_SERIES = [
  { key: "novosClientes" as const, color: "#ff4d8d" },
  { key: "impulsosGerados" as const, color: "#2fe0c2" },
  { key: "linksRastreaveis" as const, color: "#5b8cff" },
];

const EVOLUTION_AXIS_MAX = 20;

function BrokerEvolutionChart({
  name,
  points,
}: {
  name: string;
  points: NonNullable<AdminStats["evolution"]>[number]["points"];
}) {
  const width = 320;
  const height = 248;
  const padL = 22;
  const padR = 22;
  const padT = 8;
  const padB = 24;
  const innerW = width - padL - padR;
  const innerH = height - padT - padB;
  const axisTicks = Array.from(
    { length: EVOLUTION_AXIS_MAX },
    (_, i) => i + 1,
  );
  const n = Math.max(1, points.length);
  const xAt = (i: number) =>
    padL + (n === 1 ? innerW / 2 : (i / (n - 1)) * innerW);
  const yAt = (v: number) =>
    padT + innerH - (Math.min(v, EVOLUTION_AXIS_MAX) / EVOLUTION_AXIS_MAX) * innerH;
  const poly = (key: (typeof EVOLUTION_SERIES)[number]["key"]) =>
    points
      .map((point, i) => `${xAt(i)},${yAt(point[key])}`)
      .join(" ");

  return (
    <figure className="admin-evo">
      <figcaption className="admin-evo__name">{name}</figcaption>
      <svg
        className="admin-evo__svg"
        viewBox={`0 0 ${width} ${height}`}
        role="img"
        aria-label={`Evolução de ${name}: clientes, impulsos e links em Dia, 7, 30 e 60 dias`}
      >
        {axisTicks.map((tick) => {
          const y = yAt(tick);
          return (
            <line
              key={`grid-${tick}`}
              x1={padL}
              x2={width - padR}
              y1={y}
              y2={y}
              className="admin-evo__grid"
            />
          );
        })}
        {EVOLUTION_SERIES.map((series) => (
          <g key={series.key}>
            <polyline
              fill="none"
              stroke={series.color}
              strokeWidth="2.4"
              strokeLinejoin="round"
              strokeLinecap="round"
              points={poly(series.key)}
            />
            {points.map((point, i) => (
              <circle
                key={`${series.key}-${point.period}`}
                cx={xAt(i)}
                cy={yAt(point[series.key])}
                r="3.2"
                fill={series.color}
              />
            ))}
          </g>
        ))}
        {points.map((point, i) => (
          <text
            key={point.period}
            x={xAt(i)}
            y={height - 6}
            textAnchor="middle"
            className="admin-evo__tick"
          >
            {point.label}
          </text>
        ))}
        {axisTicks.map((tick) => {
          const y = yAt(tick) + 3;
          return (
            <g key={`axis-${tick}`}>
              <text
                x={padL - 4}
                y={y}
                textAnchor="end"
                className="admin-evo__axis"
              >
                {tick}
              </text>
              <text
                x={width - padR + 4}
                y={y}
                textAnchor="start"
                className="admin-evo__axis"
              >
                {tick}
              </text>
            </g>
          );
        })}
      </svg>
    </figure>
  );
}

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
  const { user, loading: authLoading, isGerente } = useAuth();
  const { notifications, unreadCount, markAllRead } = useNotifications();
  const [brokers, setBrokers] = useState<AdminBroker[]>([]);
  const [stats, setStats] = useState<AdminStats | null>(null);
  const [period, setPeriod] = useState<PeriodId>("hoje");
  const [brokerScope, setBrokerScope] = useState<"todos" | string>("todos");
  const [showNotes, setShowNotes] = useState(false);
  const [error, setError] = useState("");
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

  const evolutionRows = useMemo(() => {
    const rows = stats?.evolution ?? [];
    const scoped =
      brokerScope === "todos"
        ? rows
        : rows.filter((row) => row.email === brokerScope);
    const activity = (
      row: NonNullable<AdminStats["evolution"]>[number],
    ) => {
      const wide =
        row.points.find((point) => point.period === "60") ??
        row.points[row.points.length - 1];
      if (!wide) return 0;
      return (
        wide.novosClientes + wide.impulsosGerados + wide.linksRastreaveis
      );
    };
    return [...scoped]
      .sort((a, b) => {
        const delta = activity(b) - activity(a);
        if (delta !== 0) return delta;
        return a.name.localeCompare(b.name, "pt-BR");
      })
      .slice(0, 3);
  }, [stats, brokerScope]);

  const scopeLabel =
    brokerScope === "todos"
      ? "Todos os corretores"
      : scopedRows[0]?.name ||
        brokers.find((broker) => broker.email === brokerScope)?.firstName ||
        "Corretor";

  if (authLoading) return null;
  if (!user) return <Navigate to="/admin/login" replace />;
  if (!isGerente) return <Navigate to="/imoveis" replace />;

  return (
    <div className="admin-shell">
      <header className="admin-header">
        <div className="admin-header__brand">
          <p className="admin-header__eyebrow">Beira Mar BC</p>
          <div className="admin-header__title-row">
            <h1 className="admin-header__title">Painel admin</h1>
            <Link to="/admin/corretor/novo" className="admin-add-broker">
              + corretor
            </Link>
          </div>
        </div>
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
          {evolutionRows.length === 0 ? (
            <p className="admin-empty">Nenhum corretor para comparar ainda.</p>
          ) : (
            <div className="admin-evo-list" aria-label="Evolução por corretor">
              {evolutionRows.map((row) => (
                <BrokerEvolutionChart
                  key={row.email}
                  name={row.name}
                  points={row.points}
                />
              ))}
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
