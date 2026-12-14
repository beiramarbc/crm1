import { useEffect, useState } from "react";
import { Link, Navigate, useNavigate } from "react-router-dom";
import { api, type AdminBroker } from "../api/client";
import { useAuth } from "../auth/AuthContext";
import { ThemeToggleButton } from "../components/ThemeToggleButton";

export function AdminBrokersPage() {
  const { user, loading: authLoading, isGerente } = useAuth();
  const navigate = useNavigate();
  const [brokers, setBrokers] = useState<AdminBroker[]>([]);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);

  async function refresh() {
    const rows = await api.listBrokers();
    setBrokers(rows);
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
              : "Não foi possível carregar os corretores.",
          );
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [user, isGerente]);

  if (authLoading) return null;
  if (!user) return <Navigate to="/admin/login" replace />;
  if (!isGerente) return <Navigate to="/imoveis" replace />;

  async function handleDelete(broker: AdminBroker) {
    const name = `${broker.firstName} ${broker.lastName}`.trim() || broker.email;
    const ok = window.confirm(`Apagar o corretor ${name}?`);
    if (!ok) return;
    setError("");
    setNotice("");
    setBusy(true);
    try {
      await api.deleteBroker(broker.email);
      await refresh();
      setNotice("Corretor apagado.");
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Não foi possível apagar o corretor.",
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
          <h1 className="admin-header__title">Corretores</h1>
        </div>
        <div className="admin-header__actions">
          <ThemeToggleButton />
          <button
            type="button"
            className="admin-link-btn admin-link-btn--ghost"
            onClick={() => navigate("/admin/corretor/novo")}
          >
            Voltar
          </button>
        </div>
      </header>

      {error ? <p className="admin-banner admin-banner--error">{error}</p> : null}
      {notice ? <p className="admin-banner">{notice}</p> : null}

      <section className="admin-card">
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
                  <Link
                    to={`/admin/corretor/${encodeURIComponent(broker.email)}/editar`}
                    className="admin-mini-btn"
                  >
                    Editar
                  </Link>
                  <button
                    type="button"
                    className="admin-mini-btn admin-mini-btn--danger"
                    disabled={busy}
                    onClick={() => void handleDelete(broker)}
                  >
                    Apagar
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
