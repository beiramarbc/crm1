import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { api } from "../api/client";
import { useAuth } from "../auth/AuthContext";
import {
  PROPERTY_SECTIONS_META,
  type Property,
  type PropertySectionMeta,
  type PropertyTabContent,
  type PropertyZone,
} from "../data/properties";

type NewPropertyInput = {
  name: string;
  zone: PropertyZone;
  image: string;
  tabs: PropertyTabContent[];
};

type PropertiesContextValue = {
  properties: Property[];
  sections: PropertySectionMeta[];
  loading: boolean;
  getProperty: (id: string) => Property | undefined;
  propertiesByZone: (zone: PropertyZone) => Property[];
  addProperty: (input: NewPropertyInput) => Promise<Property>;
  refresh: () => Promise<void>;
};

const PropertiesContext = createContext<PropertiesContextValue | null>(null);

export function PropertiesProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const [properties, setProperties] = useState<Property[]>([]);
  const [loading, setLoading] = useState(true);

  const refresh = useCallback(async () => {
    if (!user) {
      setProperties([]);
      return;
    }
    const rows = await api.listProperties();
    setProperties(rows);
  }, [user]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      if (!user) {
        setProperties([]);
        setLoading(false);
        return;
      }
      setLoading(true);
      try {
        await refresh();
      } catch {
        if (!cancelled) setProperties([]);
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [user, refresh]);

  const value = useMemo<PropertiesContextValue>(
    () => ({
      properties,
      sections: PROPERTY_SECTIONS_META,
      loading,
      getProperty(id) {
        return properties.find((item) => item.id === id);
      },
      propertiesByZone(zone) {
        return properties.filter((item) => item.zone === zone);
      },
      async addProperty(input) {
        const next = await api.createProperty(input);
        setProperties((current) => [
          next,
          ...current.filter((p) => p.id !== next.id),
        ]);
        return next;
      },
      refresh,
    }),
    [properties, loading, refresh],
  );

  return (
    <PropertiesContext.Provider value={value}>
      {children}
    </PropertiesContext.Provider>
  );
}

export function useProperties() {
  const ctx = useContext(PropertiesContext);
  if (!ctx) {
    throw new Error("useProperties deve ser usado dentro de PropertiesProvider");
  }
  return ctx;
}
