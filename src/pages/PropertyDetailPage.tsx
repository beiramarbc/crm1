import {
  useMemo,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
} from "react";
import { Link, Navigate, useParams } from "react-router-dom";
import { useAuth } from "../auth/AuthContext";
import { BrokerBottomNav } from "../components/BrokerBottomNav";
import { FichaPropertyVideos } from "../components/FichaHeroVideo";
import { FichaPaymentSlot } from "../components/PaymentConditionBoard";
import type { PropertyTabId } from "../data/properties";
import { useProperties } from "../properties/PropertiesContext";

const SWIPE_THRESHOLD_PX = 48;

export function PropertyDetailPage() {
  const { propertyId = "" } = useParams();
  const { user, loading: authLoading } = useAuth();
  const { getProperty, loading: propertiesLoading } = useProperties();
  const property = getProperty(propertyId);
  const [tabId, setTabId] = useState<PropertyTabId>("empreendimento");
  const swipeRef = useRef<{
    pointerId: number;
    x: number;
    y: number;
    swiped: boolean;
  } | null>(null);

  const activeTab = useMemo(
    () => property?.tabs.find((tab) => tab.id === tabId) ?? property?.tabs[0],
    [property, tabId],
  );

  function goTab(delta: number) {
    if (!property || property.tabs.length < 2) return;
    const currentIndex = property.tabs.findIndex((tab) => tab.id === tabId);
    const base = currentIndex >= 0 ? currentIndex : 0;
    const next =
      (base + delta + property.tabs.length) % property.tabs.length;
    setTabId(property.tabs[next].id);
  }

  function onSwipePointerDown(event: ReactPointerEvent<HTMLElement>) {
    if (event.pointerType === "mouse" && event.button !== 0) return;
    const target = event.target as HTMLElement | null;
    if (target?.closest("a, button, .ficha-tabs, .ficha-video-dock")) return;
    swipeRef.current = {
      pointerId: event.pointerId,
      x: event.clientX,
      y: event.clientY,
      swiped: false,
    };
  }

  function onSwipePointerMove(event: ReactPointerEvent<HTMLElement>) {
    const start = swipeRef.current;
    if (!start || start.pointerId !== event.pointerId || start.swiped) return;
    const dx = event.clientX - start.x;
    const dy = event.clientY - start.y;
    if (Math.abs(dx) < SWIPE_THRESHOLD_PX) return;
    if (Math.abs(dx) <= Math.abs(dy)) return;
    // Esquerda = próxima aba; direita = aba anterior.
    start.swiped = true;
    goTab(dx < 0 ? 1 : -1);
  }

  function onSwipePointerEnd(event: ReactPointerEvent<HTMLElement>) {
    const start = swipeRef.current;
    if (!start || start.pointerId !== event.pointerId) return;
    swipeRef.current = null;
  }

  if (authLoading) {
    return (
      <div className="ficha-shell">
        <p className="ficha-content__text" style={{ padding: "2rem" }}>
          Carregando imóvel…
        </p>
      </div>
    );
  }

  if (!user) {
    return <Navigate to="/login" replace />;
  }

  if (propertiesLoading && !property) {
    return (
      <div className="ficha-shell">
        <p className="ficha-content__text" style={{ padding: "2rem" }}>
          Carregando imóvel…
        </p>
      </div>
    );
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
        onPointerDown={onSwipePointerDown}
        onPointerMove={onSwipePointerMove}
        onPointerUp={onSwipePointerEnd}
        onPointerCancel={onSwipePointerEnd}
      >
        <FichaPropertyVideos
          key={property.id}
          tabs={property.tabs}
          activeSrc={
            activeTab.media.kind === "video" ? activeTab.media.src : null
          }
        />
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

        <FichaPaymentSlot
          property={property}
          tabId={activeTab.id}
          fallback={
            <div className="ficha-content">
              <p className="ficha-content__eyebrow">{property.name}</p>
              <p className="ficha-content__text">{activeTab.text}</p>
            </div>
          }
        />
      </div>

      <BrokerBottomNav
        mode="property"
        propertyId={property.id}
        active="imoveis"
      />
    </div>
  );
}
