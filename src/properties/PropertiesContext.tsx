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
  type PropertyPayment,
  type PropertySectionMeta,
  type PropertyTabContent,
  type PropertyZone,
} from "../data/properties";

type NewPropertyInput = {
  name: string;
  zone: PropertyZone;
  image: string;
  teaserVideo?: string | null;
  tabs: PropertyTabContent[];
  payment?: PropertyPayment;
};

type UpdatePropertyInput = {
  name: string;
  image: string;
  teaserVideo?: string | null;
  tabs: PropertyTabContent[];
  payment?: PropertyPayment;
};

type PropertiesContextValue = {
  properties: Property[];
  sections: PropertySectionMeta[];
  loading: boolean;
  getProperty: (id: string) => Property | undefined;
  propertiesByZone: (zone: PropertyZone) => Property[];
  addProperty: (input: NewPropertyInput) => Promise<Property>;
  updateProperty: (id: string, input: UpdatePropertyInput) => Promise<Property>;
  reorderZone: (
    zone: PropertyZone,
    orderedIds: string[],
  ) => Promise<void>;
  refresh: () => Promise<void>;
};

function sortProperties(list: Property[]): Property[] {
  return [...list].sort((a, b) => {
    const orderA = a.sortOrder ?? 0;
    const orderB = b.sortOrder ?? 0;
    if (orderA !== orderB) return orderA - orderB;
    return a.id.localeCompare(b.id);
  });
}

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
        return sortProperties(properties.filter((item) => item.zone === zone));
      },
      async addProperty(input) {
        const next = await api.createProperty(input);
        setProperties((current) =>
          sortProperties([
            ...current.filter((p) => p.id !== next.id),
            next,
          ]),
        );
        return next;
      },
      async updateProperty(id, input) {
        const next = await api.updateProperty(id, input);
        setProperties((current) =>
          sortProperties(
            current.map((item) => (item.id === next.id ? next : item)),
          ),
        );
        return next;
      },
      async reorderZone(zone, orderedIds) {
        const previous = properties;
        setProperties((current) => {
          const byId = new Map(current.map((item) => [item.id, item]));
          const reordered: Property[] = [];
          for (const [index, id] of orderedIds.entries()) {
            const item = byId.get(id);
            if (!item || item.zone !== zone) continue;
            reordered.push({ ...item, sortOrder: index });
          }
          const others = current.filter((item) => item.zone !== zone);
          return sortProperties([...others, ...reordered]);
        });
        try {
          const rows = await api.reorderProperties(zone, orderedIds);
          setProperties((current) => {
            const others = current.filter((item) => item.zone !== zone);
            return sortProperties([...others, ...rows]);
          });
        } catch (error) {
          setProperties(previous);
          throw error;
        }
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
