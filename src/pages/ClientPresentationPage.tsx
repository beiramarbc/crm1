import { useEffect, useMemo, useRef, useState } from "react";
import { useParams } from "react-router-dom";
import { useNotifications } from "../crm/NotificationsContext";
import { usePresentations } from "../crm/PresentationsContext";
import { whatsappUrl } from "../data/kanban";
import type { PropertyTabId } from "../data/properties";
import { useLeads } from "../leads/LeadsContext";
import { useProperties } from "../properties/PropertiesContext";

function labelFor(tabId: PropertyTabId): string {
  switch (tabId) {
    case "empreendimento":
      return "Empreendimento";
    case "apartamento":
      return "Apartamento";
    case "localizacao":
      return "Localização";
    case "condicao":
      return "Condição de pagamento";
  }
}

export function ClientPresentationPage() {
  const { token = "" } = useParams();
  const { getSession, markOpened, recordTabVisit } = usePresentations();
  const { getProperty } = useProperties();
  const { appendHistory } = useLeads();
  const { addNotification } = useNotifications();
  const session = getSession(token);
  const property = session ? getProperty(session.propertyId) : undefined;

  const [tabId, setTabId] = useState<PropertyTabId>("empreendimento");
  const openedRef = useRef(false);
  const tabStartedAt = useRef(Date.now());
  const currentTab = useRef<PropertyTabId>("empreendimento");
  const sessionRef = useRef(session);
  sessionRef.current = session;

  const activeTab = useMemo(
    () => property?.tabs.find((tab) => tab.id === tabId) ?? property?.tabs[0],
    [property, tabId],
  );

  useEffect(() => {
    if (!session || !property || openedRef.current) return;
    openedRef.current = true;
    markOpened(session.token);
    appendHistory(session.leadId, {
      kind: "presentation_opened",
      summary: `${session.leadName} abriu a apresentação de ${property.name}`,
      propertyId: property.id,
      propertyName: property.name,
    });
    addNotification({
      title: "Apresentação aberta",
      body: `${session.leadName} está vendo ${property.name}`,
    });
  }, [session, property, markOpened, appendHistory, addNotification]);

  useEffect(() => {
    function commitCurrent() {
      const active = sessionRef.current;
      if (!active) return;
      const seconds = Math.max(
        1,
        Math.round((Date.now() - tabStartedAt.current) / 1000),
      );
      const tab = currentTab.current;
      recordTabVisit(active.token, tab, seconds);
      appendHistory(active.leadId, {
        kind: "tab_view",
        summary: `${active.leadName} ficou ${seconds}s em ${labelFor(tab)}`,
        propertyId: active.propertyId,
        propertyName: active.propertyName,
        tabId: tab,
        seconds,
      });
    }

    function onHide() {
      if (document.visibilityState === "hidden") commitCurrent();
    }

    window.addEventListener("pagehide", commitCurrent);
    document.addEventListener("visibilitychange", onHide);
    return () => {
      commitCurrent();
      window.removeEventListener("pagehide", commitCurrent);
      document.removeEventListener("visibilitychange", onHide);
    };
  }, [appendHistory, recordTabVisit]);

  function selectTab(next: PropertyTabId) {
    if (next === currentTab.current) return;
    const active = sessionRef.current;
    if (active) {
      const seconds = Math.max(
        1,
        Math.round((Date.now() - tabStartedAt.current) / 1000),
      );
      recordTabVisit(active.token, currentTab.current, seconds);
      appendHistory(active.leadId, {
        kind: "tab_view",
        summary: `${active.leadName} ficou ${seconds}s em ${labelFor(currentTab.current)}`,
        propertyId: active.propertyId,
        propertyName: active.propertyName,
        tabId: currentTab.current,
        seconds,
      });
    }
    currentTab.current = next;
    tabStartedAt.current = Date.now();
    setTabId(next);
  }

  if (!session || !property || !activeTab) {
    return (
      <div className="client-presentation client-presentation--empty">
        <p>Apresentação não encontrada.</p>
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
        {activeTab.media.kind === "video" ? (
          <video
            className="ficha-hero__video"
            src={activeTab.media.src}
            autoPlay
            muted
            loop
            playsInline
            controls
          />
        ) : null}
        <div className="ficha-hero__shade" />
        <header className="ficha-top ficha-top--client">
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
      </div>

      <nav className="client-nav" aria-label="Ações do cliente">
        <button
          type="button"
          className="client-nav__imoveis"
          onClick={() => selectTab("empreendimento")}
        >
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
          <span className="client-nav__label">Imóveis</span>
        </button>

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
