import {
  createContext,
  useContext,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import {
  SAMPLE_LEADS,
  type ColumnId,
  type Lead,
  type LeadHistoryEntry,
} from "../data/kanban";

type NewClientInput = {
  name: string;
  phone: string;
  campaign: string;
};

type LeadsContextValue = {
  leads: Lead[];
  leadsByColumn: (columnId: ColumnId) => Lead[];
  getLead: (id: number) => Lead | undefined;
  addClient: (input: NewClientInput) => Lead;
  appendHistory: (
    leadId: number,
    entry: Omit<LeadHistoryEntry, "id" | "at"> & { at?: string },
  ) => void;
};

const STORAGE_KEY = "beiramar-crm-leads";

const LeadsContext = createContext<LeadsContextValue | null>(null);

function readStored(): Lead[] | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    return JSON.parse(raw) as Lead[];
  } catch {
    return null;
  }
}

function persist(leads: Lead[]) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(leads));
}

export function LeadsProvider({ children }: { children: ReactNode }) {
  const [leads, setLeads] = useState<Lead[]>(() => readStored() ?? SAMPLE_LEADS);

  const value = useMemo<LeadsContextValue>(
    () => ({
      leads,
      leadsByColumn(columnId) {
        return leads.filter((lead) => lead.columnId === columnId);
      },
      getLead(id) {
        return leads.find((lead) => lead.id === id);
      },
      addClient({ name, phone, campaign }) {
        const nextId =
          leads.reduce((max, lead) => Math.max(max, lead.id), 100) + 1;
        const next: Lead = {
          id: nextId,
          name: name.trim(),
          phone: phone.trim(),
          source: campaign.trim(),
          tags: [],
          history: [],
          columnId: "novos-leads",
        };
        setLeads((current) => {
          const updated = [next, ...current];
          persist(updated);
          return updated;
        });
        return next;
      },
      appendHistory(leadId, entry) {
        setLeads((current) => {
          const updated = current.map((lead) => {
            if (lead.id !== leadId) return lead;
            const item: LeadHistoryEntry = {
              id: `h-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
              at: entry.at ?? new Date().toISOString(),
              kind: entry.kind,
              summary: entry.summary,
              propertyId: entry.propertyId,
              propertyName: entry.propertyName,
              tabId: entry.tabId,
              seconds: entry.seconds,
            };
            return { ...lead, history: [item, ...(lead.history ?? [])] };
          });
          persist(updated);
          return updated;
        });
      },
    }),
    [leads],
  );

  return <LeadsContext.Provider value={value}>{children}</LeadsContext.Provider>;
}

export function useLeads() {
  const ctx = useContext(LeadsContext);
  if (!ctx) {
    throw new Error("useLeads deve ser usado dentro de LeadsProvider");
  }
  return ctx;
}
