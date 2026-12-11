import { useMemo } from "react";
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

  if (authLoading) return null;
  if (!user) return <Navigate to="/login" replace />;

  return (
    <VitrineShowcase
      properties={properties}
      initialZone={zoneKey}
      brokerPhone={user.phone}
      showShare
      onShare={() => {
        const zona = params.get("zona");
        navigate(
          zona
            ? `/imoveis/vitrine/compartilhar?zona=${encodeURIComponent(zona)}`
            : "/imoveis/vitrine/compartilhar",
        );
      }}
      onBack={() => navigate("/imoveis")}
      onOpenProperty={(property) => navigate(`/imoveis/${property.id}`)}
      onZoneChange={(zone) => {
        navigate(`/imoveis/vitrine?zona=${zone}`, { replace: true });
      }}
    />
  );
}
