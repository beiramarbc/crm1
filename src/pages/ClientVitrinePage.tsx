import { useCallback, useEffect, useRef, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { VitrineShowcase } from "../components/VitrineShowcase";
import { useVitrines, type VitrineSession } from "../crm/VitrinesContext";
import type { Property, PropertyZone } from "../data/properties";

export function ClientVitrinePage() {
  const { token = "" } = useParams();
  const navigate = useNavigate();
  const { loadVitrine, markOpened, recordVisit } = useVitrines();

  const [session, setSession] = useState<VitrineSession | null>(null);
  const [properties, setProperties] = useState<Property[]>([]);
  const [status, setStatus] = useState<"loading" | "ready" | "missing">(
    "loading",
  );
  const [activePropertyId, setActivePropertyId] = useState<string | null>(null);
  const [activeZone, setActiveZone] = useState<PropertyZone | undefined>();

  const openedRef = useRef(false);
  const visibleStartedAtRef = useRef<number | null>(null);
  const activePropertyIdRef = useRef<string | null>(null);
  const activeZoneRef = useRef<PropertyZone | undefined>(undefined);
  const sessionRef = useRef(session);
  sessionRef.current = session;
  const recordVisitRef = useRef(recordVisit);
  recordVisitRef.current = recordVisit;

  activePropertyIdRef.current = activePropertyId;
  activeZoneRef.current = activeZone;

  function startVisibleTimer() {
    if (document.visibilityState === "visible") {
      visibleStartedAtRef.current = Date.now();
    } else {
      visibleStartedAtRef.current = null;
    }
  }

  function commitVisibleTime() {
    const active = sessionRef.current;
    const started = visibleStartedAtRef.current;
    if (!active || started == null) return;
    const seconds = Math.floor((Date.now() - started) / 1000);
    visibleStartedAtRef.current = null;
    if (seconds < 1) return;
    void recordVisitRef.current(active.token, {
      propertyId: activePropertyIdRef.current,
      zone: activeZoneRef.current,
      seconds,
    });
  }

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const bundle = await loadVitrine(token);
        if (cancelled) return;
        if (!bundle.session) {
          setStatus("missing");
          return;
        }
        setSession(bundle.session);
        setProperties(bundle.properties);
        setActiveZone(bundle.session.zone);
        setStatus("ready");
      } catch {
        if (!cancelled) setStatus("missing");
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [token, loadVitrine]);

  useEffect(() => {
    if (!session || openedRef.current) return;
    openedRef.current = true;
    void markOpened(session.token);
  }, [session, markOpened]);

  useEffect(() => {
    if (status !== "ready") return;
    startVisibleTimer();

    function onVisibility() {
      if (document.visibilityState === "hidden") {
        commitVisibleTime();
      } else {
        startVisibleTimer();
      }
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
  }, [status, token]);

  const handleActivePropertyChange = useCallback((property: Property | null) => {
    commitVisibleTime();
    setActivePropertyId(property?.id ?? null);
    if (property?.zone) setActiveZone(property.zone);
    startVisibleTimer();
  }, []);

  if (status === "loading") {
    return (
      <div className="client-presentation client-presentation--empty">
        <p>Carregando vitrine…</p>
      </div>
    );
  }

  if (status === "missing" || !session) {
    return (
      <div className="client-presentation client-presentation--empty">
        <p>Vitrine não encontrada.</p>
      </div>
    );
  }

  return (
    <VitrineShowcase
      properties={properties}
      initialZone={session.zone ?? activeZone}
      brokerPhone={session.brokerPhone}
      onOpenProperty={(property) => {
        commitVisibleTime();
        navigate(`/v/${token}/imovel/${property.id}`);
      }}
      onZoneChange={(zone) => {
        commitVisibleTime();
        setActiveZone(zone);
        startVisibleTimer();
      }}
      onActivePropertyChange={handleActivePropertyChange}
    />
  );
}
