import { useMemo, useState } from "react";
import { Link, Navigate, useParams } from "react-router-dom";
import { useAuth } from "../auth/AuthContext";
import { BrokerBottomNav } from "../components/BrokerBottomNav";
import type { PropertyTabId } from "../data/properties";
import { useProperties } from "../properties/PropertiesContext";

export function PropertyDetailPage() {
  const { propertyId = "" } = useParams();
  const { user } = useAuth();
  const { getProperty } = useProperties();
  const property = getProperty(propertyId);
  const [tabId, setTabId] = useState<PropertyTabId>("empreendimento");

  const activeTab = useMemo(
    () => property?.tabs.find((tab) => tab.id === tabId) ?? property?.tabs[0],
    [property, tabId],
  );

  if (!user) {
    return <Navigate to="/login" replace />;
  }

  if (!property || !activeTab) {
    return <Navigate to="/imoveis" replace />;
  }

  return (
    <div className="ficha-shell">
      <div
        className="ficha-hero"
        style={
          activeTab.media.kind === "image"
            ? { backgroundImage: `url(${activeTab.media.src})` }
            : undefined
        }
      >
        {activeTab.media.kind === "video" ? (
          <video
            className="ficha-hero__video"
            src={activeTab.media.src}
            autoPlay
            muted
            loop
            playsInline
          />
        ) : null}
        <div className="ficha-hero__shade" />

        <header className="ficha-top">
          <Link to="/imoveis" className="ficha-back" aria-label="Voltar">
            <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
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
          <div className="ficha-tabs" role="tablist" aria-label="Seções do imóvel">
            {property.tabs.map((tab) => (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={tab.id === activeTab.id}
                className={`ficha-tab ${tab.id === activeTab.id ? "is-active" : ""}`}
                onClick={() => setTabId(tab.id)}
              >
                {tab.title}
              </button>
            ))}
          </div>
        </header>

        <div className="ficha-content">
          <p className="ficha-content__eyebrow">{property.name}</p>
          <p className="ficha-content__text">{activeTab.text}</p>
        </div>
      </div>

      <BrokerBottomNav
        mode="property"
        propertyId={property.id}
        active="imoveis"
      />
    </div>
  );
}
