import { Link, Navigate, useParams } from "react-router-dom";
import { useAuth } from "../auth/AuthContext";
import { BrokerBottomNav } from "../components/BrokerBottomNav";
import {
  ZONE_LABELS,
  type Property,
  type PropertyZone,
} from "../data/properties";
import { useProperties } from "../properties/PropertiesContext";

function isZone(value: string | undefined): value is PropertyZone {
  return (
    value === "frente-mar" ||
    value === "quadra-mar" ||
    value === "segunda-quadra"
  );
}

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

export function PropertyZonePage() {
  const { zoneId = "" } = useParams();
  const { user, loading: authLoading } = useAuth();
  const { propertiesByZone } = useProperties();

  if (authLoading) return null;
  if (!user) return <Navigate to="/login" replace />;
  if (!isZone(zoneId)) return <Navigate to="/imoveis" replace />;

  const properties = propertiesByZone(zoneId);
  const title = ZONE_LABELS[zoneId];

  return (
    <div className="imoveis-shell">
      <header className="imoveis-header">
        <Link to="/imoveis" className="imoveis-back" aria-label="Voltar">
          <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true">
            <path
              d="M15.5 5.5 9 12l6.5 6.5"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.2"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        </Link>
        <h1 className="imoveis-header__greeting imoveis-header__greeting--center">
          {title}
        </h1>
        <span className="imoveis-header__spacer" />
      </header>

      <main className="imoveis-main">
        <section className="imoveis-section" aria-label={title}>
          <h2 className="imoveis-section__heading">
            <span className="imoveis-section__title">{title}</span>
          </h2>
          <div className="imoveis-gallery">
            <Link
              to={`/imoveis/novo?zona=${zoneId}`}
              className="imoveis-tile"
            >
              <span className="imoveis-tile__photo imoveis-tile__photo--novo">
                <span className="imoveis-tile__plus" aria-hidden="true">
                  +
                </span>
                <span className="imoveis-tile__novo-label">Novo</span>
              </span>
              <span
                className="imoveis-tile__name imoveis-tile__name--spacer"
                aria-hidden="true"
              >
                &nbsp;
              </span>
            </Link>
            {properties.map((property) => (
              <PropertyTile key={property.id} property={property} />
            ))}
          </div>
        </section>
      </main>

      <BrokerBottomNav active="imoveis" />
    </div>
  );
}
