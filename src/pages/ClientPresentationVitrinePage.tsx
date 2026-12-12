import { useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { VitrineShowcase } from "../components/VitrineShowcase";
import {
  usePresentations,
  type PresentationSession,
} from "../crm/PresentationsContext";
import type { Property } from "../data/properties";

export function ClientPresentationVitrinePage() {
  const { token = "" } = useParams();
  const navigate = useNavigate();
  const { loadPresentation } = usePresentations();

  const [session, setSession] = useState<PresentationSession | null>(null);
  const [focusProperty, setFocusProperty] = useState<Property | null>(null);
  const [properties, setProperties] = useState<Property[]>([]);
  const [status, setStatus] = useState<"loading" | "ready" | "missing">(
    "loading",
  );

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const bundle = await loadPresentation(token);
        if (cancelled) return;
        if (!bundle.session || !bundle.property) {
          setStatus("missing");
          return;
        }
        setSession(bundle.session);
        setFocusProperty(bundle.property);
        setProperties(
          bundle.properties.length > 0
            ? bundle.properties
            : [bundle.property],
        );
        setStatus("ready");
      } catch {
        if (!cancelled) setStatus("missing");
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [token, loadPresentation]);

  if (status === "loading") {
    return (
      <div className="client-presentation client-presentation--empty">
        <p>Carregando vitrine…</p>
      </div>
    );
  }

  if (status === "missing" || !session || !focusProperty) {
    return (
      <div className="client-presentation client-presentation--empty">
        <p>Vitrine não encontrada.</p>
      </div>
    );
  }

  return (
    <VitrineShowcase
      properties={properties}
      initialZone={focusProperty.zone}
      initialPropertyId={focusProperty.id}
      brokerPhone={session.brokerPhone}
      onBack={() => navigate(`/p/${token}`)}
      onOpenProperty={(property) => {
        if (property.id === focusProperty.id) {
          navigate(`/p/${token}`);
          return;
        }
        navigate(`/p/${token}/vitrine/imovel/${property.id}`);
      }}
    />
  );
}
