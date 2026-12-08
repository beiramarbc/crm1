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
  type ColumnId,
  type Lead,
  type LeadHistoryEntry,
  type LeadTemperature,
} from "../data/kanban";

type NewClientInput = {
  name: string;
  phone: string;
  campaign: string;
  columnId?: ColumnId;
};

type LeadsContextValue = {
  leads: Lead[];
  loading: boolean;
  brokerFilter: string | null;
  setBrokerFilter: (email: string | null) => void;
  leadsByColumn: (columnId: ColumnId) => Lead[];
  getLead: (id: number) => Lead | undefined;
  addClient: (input: NewClientInput) => Promise<Lead>;
  updateNote: (leadId: number, note: string) => Promise<Lead>;
  updateTemperature: (
    leadId: number,
    temperature: LeadTemperature,
  ) => Promise<Lead>;
  moveLead: (leadId: number, columnId: ColumnId) => Promise<Lead>;
  appendHistory: (
    leadId: number,
    entry: Omit<LeadHistoryEntry, "id" | "at"> & { at?: string },
  ) => Promise<void>;
  refresh: () => Promise<void>;
};

const LeadsContext = createContext<LeadsContextValue | null>(null);

export function LeadsProvider({ children }: { children: ReactNode }) {
  const { user, isGerente } = useAuth();
  const [leads, setLeads] = useState<Lead[]>([]);
  const [loading, setLoading] = useState(true);
  const [brokerFilter, setBrokerFilter] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    if (!user) {
      setLeads([]);
      return;
    }
    const rows = await api.listLeads(isGerente ? brokerFilter : null);
    setLeads(rows);
  }, [user, isGerente, brokerFilter]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      if (!user) {
        setLeads([]);
        setLoading(false);
        return;
      }
      setLoading(true);
      try {
        await refresh();
      } catch {
        if (!cancelled) setLeads([]);
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [user, refresh]);

  const value = useMemo<LeadsContextValue>(
    () => ({
      leads,
      loading,
      brokerFilter,
      setBrokerFilter,
      leadsByColumn(columnId) {
        return leads.filter((lead) => lead.columnId === columnId);
      },
      getLead(id) {
        return leads.find((lead) => lead.id === id);
      },
      async addClient({ name, phone, campaign, columnId = "novos-leads" }) {
        const next = await api.createLead({ name, phone, campaign, columnId });
        setLeads((current) => [next, ...current.filter((l) => l.id !== next.id)]);
        return next;
      },
      async updateNote(leadId, note) {
        const next = await api.updateLeadNote(leadId, note);
        setLeads((current) =>
          current.map((lead) => (lead.id === leadId ? next : lead)),
        );
        return next;
      },
      async updateTemperature(leadId, temperature) {
        const previous = leads.find((lead) => lead.id === leadId);
        setLeads((current) =>
          current.map((lead) =>
            lead.id === leadId ? { ...lead, temperature } : lead,
          ),
        );
        try {
          const next = await api.updateLeadTemperature(leadId, temperature);
          setLeads((current) =>
            current.map((lead) => (lead.id === leadId ? next : lead)),
          );
          return next;
        } catch (error) {
          if (previous) {
            setLeads((current) =>
              current.map((lead) => (lead.id === leadId ? previous : lead)),
            );
          }
          throw error;
        }
      },
      async moveLead(leadId, columnId) {
        const previous = leads.find((lead) => lead.id === leadId);
        setLeads((current) =>
          current.map((lead) =>
            lead.id === leadId ? { ...lead, columnId } : lead,
          ),
        );
        try {
          const next = await api.updateLeadColumn(leadId, columnId);
          setLeads((current) =>
            current.map((lead) => (lead.id === leadId ? next : lead)),
          );
          return next;
        } catch (error) {
          if (previous) {
            setLeads((current) =>
              current.map((lead) => (lead.id === leadId ? previous : lead)),
            );
          }
          throw error;
        }
      },
      async appendHistory(leadId, entry) {
        const item = await api.appendLeadHistory(leadId, entry);
        setLeads((current) =>
          current.map((lead) => {
            if (lead.id !== leadId) return lead;
            return { ...lead, history: [item, ...(lead.history ?? [])] };
          }),
        );
      },
      refresh,
    }),
    [leads, loading, brokerFilter, refresh],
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
