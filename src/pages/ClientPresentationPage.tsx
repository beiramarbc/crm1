import { useEffect, useMemo, useRef, useState } from "react";
import { useParams } from "react-router-dom";
import { useNotifications } from "../crm/NotificationsContext";
import { usePresentations } from "../crm/PresentationsContext";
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

  return (
    <div className="ficha-shell ficha-shell--public">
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
          <div className="ficha-tabs" role="tablist">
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
        <div className="ficha-content">
          <p className="ficha-content__eyebrow">{property.name}</p>
          <p className="ficha-content__text">{activeTab.text}</p>
          <p className="ficha-content__hint">Apresentação Beira Mar BC</p>
        </div>
      </div>
    </div>
  );
}
