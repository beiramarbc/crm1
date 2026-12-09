import { Link, Navigate } from "react-router-dom";
import { useAgenda } from "../agenda/AgendaContext";
import { useAuth } from "../auth/AuthContext";
import { AvisosPanel } from "../components/AvisosPanel";
import { BrokerBottomNav } from "../components/BrokerBottomNav";
import { useNotifications } from "../crm/NotificationsContext";
import type { Property } from "../data/properties";
import { useProperties } from "../properties/PropertiesContext";

function PropertyTileName({ name }: { name: string }) {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length <= 1) {
    return <h3 className="imoveis-tile__name">{name}</h3>;
  }
  const splitAt = parts.length === 2 ? 1 : Math.ceil(parts.length / 2);
  return (
    <h3 className="imoveis-tile__name">
      <span>{parts.slice(0, splitAt).join(" ")}</span>
      <br />
      <span>{parts.slice(splitAt).join(" ")}</span>
    </h3>
  );
}

function PropertyTile({ property }: { property: Property }) {
  return (
    <Link to={`/imoveis/${property.id}`} className="imoveis-tile">
      <img className="imoveis-tile__photo" src={property.image} alt="" />
      <PropertyTileName name={property.name} />
    </Link>
  );
}

export function PropertiesHomePage() {
  const { user, loading: authLoading } = useAuth();
  const { sections, propertiesByZone } = useProperties();
  const { events } = useAgenda();
  const {
    unreadCount,
    markAllRead,
    pushEnabled,
    pushBusy,
    enableDeviceNotifications,
  } = useNotifications();

  if (authLoading) return null;

  if (!user) {
    return <Navigate to="/login" replace />;
  }

  const rawName = user.firstName?.trim() || "corretor";
  const firstName = rawName.charAt(0).toUpperCase() + rawName.slice(1);
  const badgeCount = unreadCount > 0 ? unreadCount : 0;

  return (
    <div className="imoveis-shell">
      <header className="imoveis-header">
        <h1 className="imoveis-header__greeting">Olá, {firstName}</h1>
        <div className="imoveis-header__actions">
          <button type="button" className="imoveis-icon-btn" aria-label="Tema">
            <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
              <circle cx="12" cy="12" r="4" fill="currentColor" />
              <path
                d="M12 2v2.2M12 19.8V22M4.2 12H2M22 12h-2.2M5.6 5.6l1.6 1.6M16.8 16.8l1.6 1.6M5.6 18.4l1.6-1.6M16.8 7.2l1.6-1.6"
                stroke="currentColor"
                strokeWidth="1.8"
                strokeLinecap="round"
              />
            </svg>
          </button>
          <button
            type="button"
            className={`imoveis-icon-btn${pushEnabled ? " is-notify-on" : ""}`}
            aria-label={
              pushEnabled
                ? "Notificações ativas"
                : "Ativar notificações do aplicativo"
            }
            aria-pressed={pushEnabled}
            disabled={pushBusy}
            onClick={() => {
              void (async () => {
                const result = await enableDeviceNotifications();
                if (result.ok) {
                  markAllRead();
                }
              })();
            }}
          >
            <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
              <path
                d="M6 9.5a6 6 0 0 1 12 0c0 5 1.5 6.5 1.5 6.5H4.5S6 14.5 6 9.5z"
                fill={pushEnabled ? "currentColor" : "none"}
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
          <button type="button" className="imoveis-icon-btn" aria-label="Perfil">
            <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
              <circle cx="12" cy="8.5" r="3.2" fill="currentColor" />
              <path
                d="M5.5 19c1.8-3 4-4.5 6.5-4.5S16.7 16 18.5 19"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.8"
                strokeLinecap="round"
              />
            </svg>
          </button>
        </div>
      </header>

      <div id="imoveis-avisos">
        <AvisosPanel events={events} />
      </div>

      <main className="imoveis-main">
        {sections.map((section) => {
          const properties = propertiesByZone(section.id);
          const topRow = properties.slice(0, 3);
          const bottomRow = properties.slice(3, 7);
          return (
            <section key={section.id} className="imoveis-section">
              <h2 className="imoveis-section__heading">
                <button
                  type="button"
                  className="imoveis-section__title"
                  tabIndex={-1}
                >
                  {section.title}
                </button>
              </h2>
              <div className="imoveis-section__rows">
                <div className="imoveis-grid">
                  <Link
                    to={`/imoveis/novo?zona=${section.id}`}
                    className="imoveis-tile"
                  >
                    <span className="imoveis-tile__photo imoveis-tile__photo--novo">
                      <span className="imoveis-tile__plus" aria-hidden="true">
                        +
                      </span>
                      <span className="imoveis-tile__novo-label">Novo</span>
                    </span>
                    <span className="imoveis-tile__name imoveis-tile__name--spacer" aria-hidden="true">
                      &nbsp;
                    </span>
                  </Link>
                  {topRow.map((property) => (
                    <PropertyTile key={property.id} property={property} />
                  ))}
                </div>
                {bottomRow.length > 0 ? (
                  <div className="imoveis-grid imoveis-grid--second">
                    {bottomRow.map((property) => (
                      <PropertyTile key={property.id} property={property} />
                    ))}
                  </div>
                ) : null}
              </div>
            </section>
          );
        })}
      </main>

      <BrokerBottomNav active="imoveis" />
    </div>
  );
}
