import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { FichaPropertyVideos } from "../components/FichaHeroVideo";
import { FichaPaymentSlot } from "../components/PaymentConditionBoard";
import { useVitrines, type VitrineSession } from "../crm/VitrinesContext";
import { whatsappUrl } from "../data/kanban";
import type { Property, PropertyTabId } from "../data/properties";

export function ClientVitrinePropertyPage() {
  const { token = "", propertyId = "" } = useParams();
  const navigate = useNavigate();
  const { loadVitrine, recordVisit } = useVitrines();

  const [session, setSession] = useState<VitrineSession | null>(null);
  const [property, setProperty] = useState<Property | null>(null);
  const [status, setStatus] = useState<"loading" | "ready" | "missing">(
    "loading",
  );
  const [tabId, setTabId] = useState<PropertyTabId>("empreendimento");

  const visibleStartedAtRef = useRef<number | null>(null);
  const currentTab = useRef<PropertyTabId>("empreendimento");
  const sessionRef = useRef(session);
  sessionRef.current = session;
  const propertyRef = useRef(property);
  propertyRef.current = property;
  const recordVisitRef = useRef(recordVisit);
  recordVisitRef.current = recordVisit;

  function startVisibleTimer() {
    if (document.visibilityState === "visible") {
      visibleStartedAtRef.current = Date.now();
    } else {
      visibleStartedAtRef.current = null;
    }
  }

  function commitVisibleTime() {
    const active = sessionRef.current;
    const currentProperty = propertyRef.current;
    const started = visibleStartedAtRef.current;
    if (!active || !currentProperty || started == null) return;
    const seconds = Math.floor((Date.now() - started) / 1000);
    visibleStartedAtRef.current = null;
    if (seconds < 1) return;
    void recordVisitRef.current(active.token, {
      propertyId: currentProperty.id,
      zone: currentProperty.zone,
      seconds,
    });
  }

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const bundle = await loadVitrine(token);
        if (cancelled) return;
        const found =
          bundle.properties.find((item) => item.id === propertyId) ?? null;
        if (!bundle.session || !found) {
          setStatus("missing");
          return;
        }
        setSession(bundle.session);
        setProperty(found);
        setStatus("ready");
      } catch {
        if (!cancelled) setStatus("missing");
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [token, propertyId, loadVitrine]);

  const activeTab = useMemo(
    () => property?.tabs.find((tab) => tab.id === tabId) ?? property?.tabs[0],
    [property, tabId],
  );

  useEffect(() => {
    if (status !== "ready") return;
    startVisibleTimer();
    function onVisibility() {
      if (document.visibilityState === "hidden") commitVisibleTime();
      else startVisibleTimer();
    }
    function onPageHide() {
      commitVisibleTime();
    }
    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("pagehide", onPageHide);
    return () => {
      commitVisibleTime();
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("pagehide", onPageHide);
    };
  }, [status, token, propertyId]);

  function selectTab(next: PropertyTabId) {
    if (next === currentTab.current) return;
    commitVisibleTime();
    currentTab.current = next;
    setTabId(next);
    startVisibleTimer();
  }

  if (status === "loading") {
    return (
      <div className="client-presentation client-presentation--empty">
        <p>Carregando imóvel…</p>
      </div>
    );
  }

  if (status === "missing" || !session || !property || !activeTab) {
    return (
      <div className="client-presentation client-presentation--empty">
        <p>Imóvel não encontrado.</p>
        <button
          type="button"
          className="vitrine-share"
          onClick={() => navigate(`/v/${token}`)}
        >
          Voltar à vitrine
        </button>
      </div>
    );
  }

  const brokerPhone = session.brokerPhone?.trim() ?? "";
  const waHref = brokerPhone ? whatsappUrl(brokerPhone) : undefined;

  return (
    <div className="ficha-shell ficha-shell--client">
      <div
        className="ficha-hero"
        style={
          activeTab.media.kind === "image"
            ? { backgroundImage: `url(${activeTab.media.src})` }
            : undefined
        }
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
          <Link
            to={`/v/${token}`}
            className="ficha-back"
            aria-label="Voltar à vitrine"
            onClick={() => commitVisibleTime()}
          >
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
          <div className="ficha-tabs" role="tablist" aria-label="Seções">
            {property.tabs.map((tab) => (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={tab.id === activeTab.id}
                className={`ficha-tab ${tab.id === activeTab.id ? "is-active" : ""}`}
                onClick={() => selectTab(tab.id)}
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
            </div>
          }
        />
      </div>

      <nav className="client-nav" aria-label="Ações do cliente">
        <Link to={`/v/${token}`} className="client-nav__imoveis">
          <span className="client-nav__icon" aria-hidden="true">
            <svg viewBox="0 0 24 24" width="22" height="22">
              <path
                d="M4 11.5 12 5l8 6.5V20a1 1 0 0 1-1 1h-5.2v-5.2H10.2V21H5a1 1 0 0 1-1-1v-8.5z"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.8"
                strokeLinejoin="round"
              />
            </svg>
          </span>
          <span className="client-nav__label">Vitrine</span>
        </Link>
        {waHref ? (
          <a
            className="client-nav__whatsapp"
            href={waHref}
            target="_blank"
            rel="noreferrer"
          >
            <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
              <path
                fill="currentColor"
                d="M12.04 2c-5.46 0-9.9 4.43-9.9 9.9 0 1.74.45 3.44 1.32 4.94L2 22l5.3-1.39a9.87 9.87 0 0 0 4.74 1.21h.01c5.46 0 9.9-4.44 9.9-9.9C22 6.44 17.5 2 12.04 2zm5.78 14.15c-.24.68-1.4 1.25-1.93 1.33-.5.07-1.13.1-1.82-.11-.42-.13-.96-.31-1.66-.61-2.92-1.26-4.82-4.2-4.96-4.4-.14-.19-1.15-1.53-1.15-2.92 0-1.39.73-2.07.99-2.36.26-.29.57-.36.76-.36h.55c.17 0 .41-.06.64.49.24.57.81 1.98.88 2.12.07.14.12.31.02.5-.1.19-.14.31-.28.48-.14.17-.3.38-.43.51-.14.14-.29.29-.12.57.17.28.75 1.24 1.61 2.01 1.11.99 2.04 1.3 2.33 1.44.29.14.45.12.62-.07.17-.19.72-.84.91-1.13.19-.28.39-.24.65-.14.26.1 1.66.78 1.95.93.29.14.48.21.55.33.07.12.07.68-.17 1.36z"
              />
            </svg>
            Fale com o corretor
          </a>
        ) : (
          <span className="client-nav__whatsapp client-nav__whatsapp--disabled">
            Corretor sem telefone
          </span>
        )}
      </nav>
    </div>
  );
}
