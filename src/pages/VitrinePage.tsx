import { useEffect, useMemo, useState } from "react";
import { Navigate, useNavigate, useSearchParams } from "react-router-dom";
import { useAuth } from "../auth/AuthContext";
import { VitrineShowcase } from "../components/VitrineShowcase";
import type { PropertyZone } from "../data/properties";
import { useProperties } from "../properties/PropertiesContext";

function parseZone(value: string | null): PropertyZone | undefined {
  if (
    value === "frente-mar" ||
    value === "quadra-mar" ||
    value === "segunda-quadra"
  ) {
    return value;
  }
  return undefined;
}

export function VitrinePage() {
  const { user, loading: authLoading } = useAuth();
  const { properties } = useProperties();
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const initialZone = parseZone(params.get("zona"));

  const zoneKey = useMemo(() => initialZone ?? "frente-mar", [initialZone]);
  const allIds = useMemo(() => properties.map((item) => item.id), [properties]);
  const [selectedPropertyIds, setSelectedPropertyIds] = useState<string[]>([]);
  const [hydrated, setHydrated] = useState(false);

  useEffect(() => {
    if (hydrated || allIds.length === 0) return;
    const fromQuery = params.get("ids");
    if (fromQuery) {
      const parsed = fromQuery
        .split(",")
        .map((id) => id.trim())
        .filter((id) => allIds.includes(id));
      setSelectedPropertyIds(parsed.length > 0 ? parsed : allIds);
    } else {
      setSelectedPropertyIds(allIds);
    }
    setHydrated(true);
  }, [allIds, hydrated, params]);

  useEffect(() => {
    if (!hydrated) return;
    setSelectedPropertyIds((current) => {
      const next = current.filter((id) => allIds.includes(id));
      if (next.length === current.length) return current;
      return next.length > 0 ? next : allIds;
    });
  }, [allIds, hydrated]);

  if (authLoading) return null;
  if (!user) return <Navigate to="/login" replace />;

  return (
    <VitrineShowcase
      properties={properties}
      initialZone={zoneKey}
      brokerPhone={user.phone}
      showBrokerActions
      selectedPropertyIds={selectedPropertyIds}
      onSelectedPropertyIdsChange={setSelectedPropertyIds}
      onShare={() => {
        if (selectedPropertyIds.length === 0) return;
        const search = new URLSearchParams();
        const zona = params.get("zona");
        if (zona) search.set("zona", zona);
        search.set("ids", selectedPropertyIds.join(","));
        navigate(`/imoveis/vitrine/compartilhar?${search.toString()}`);
      }}
      onBack={() => navigate("/imoveis")}
      onOpenProperty={(property) => navigate(`/imoveis/${property.id}`)}
      onZoneChange={(zone) => {
        const search = new URLSearchParams();
        search.set("zona", zone);
        if (selectedPropertyIds.length > 0) {
          search.set("ids", selectedPropertyIds.join(","));
        }
        navigate(`/imoveis/vitrine?${search.toString()}`, { replace: true });
      }}
    />
  );
}
