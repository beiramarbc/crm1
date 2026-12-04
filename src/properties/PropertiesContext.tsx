import {
  createContext,
  useContext,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import {
  PROPERTY_SECTIONS_META,
  SAMPLE_PROPERTIES,
  type Property,
  type PropertySectionMeta,
  type PropertyTabContent,
  type PropertyZone,
} from "../data/properties";

const STORAGE_KEY = "beiramar-crm-properties";

type NewPropertyInput = {
  name: string;
  zone: PropertyZone;
  image: string;
  tabs: PropertyTabContent[];
};

type PropertiesContextValue = {
  properties: Property[];
  sections: PropertySectionMeta[];
  getProperty: (id: string) => Property | undefined;
  propertiesByZone: (zone: PropertyZone) => Property[];
  addProperty: (input: NewPropertyInput) => Property;
};

const PropertiesContext = createContext<PropertiesContextValue | null>(null);

function readStored(): Property[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    return JSON.parse(raw) as Property[];
  } catch {
    return [];
  }
}

export function PropertiesProvider({ children }: { children: ReactNode }) {
  const [custom, setCustom] = useState<Property[]>(() => readStored());

  const properties = useMemo(
    () => [...custom, ...SAMPLE_PROPERTIES],
    [custom],
  );

  const value = useMemo<PropertiesContextValue>(
    () => ({
      properties,
      sections: PROPERTY_SECTIONS_META,
      getProperty(id) {
        return properties.find((item) => item.id === id);
      },
      propertiesByZone(zone) {
        return properties.filter((item) => item.zone === zone);
      },
      addProperty({ name, zone, image, tabs }) {
        const next: Property = {
          id: `custom-${Date.now()}`,
          name: name.trim(),
          zone,
          image,
          tabs,
        };
        setCustom((current) => {
          const updated = [next, ...current];
          localStorage.setItem(STORAGE_KEY, JSON.stringify(updated));
          return updated;
        });
        return next;
      },
    }),
    [properties],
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
