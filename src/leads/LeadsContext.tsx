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
} from "../data/kanban";

type NewClientInput = {
  name: string;
  phone: string;
  campaign: string;
};

type LeadsContextValue = {
  leads: Lead[];
  leadsByColumn: (columnId: ColumnId) => Lead[];
  addClient: (input: NewClientInput) => Lead;
};

const LeadsContext = createContext<LeadsContextValue | null>(null);

export function LeadsProvider({ children }: { children: ReactNode }) {
  const [leads, setLeads] = useState<Lead[]>(SAMPLE_LEADS);

  const value = useMemo<LeadsContextValue>(
    () => ({
      leads,
      leadsByColumn(columnId) {
        return leads.filter((lead) => lead.columnId === columnId);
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
          columnId: "novos-leads",
        };
        setLeads((current) => [next, ...current]);
        return next;
      },
    }),
    [leads],
  );

  return (
    <LeadsContext.Provider value={value}>{children}</LeadsContext.Provider>
  );
}

export function useLeads() {
  const ctx = useContext(LeadsContext);
  if (!ctx) {
    throw new Error("useLeads deve ser usado dentro de LeadsProvider");
  }
  return ctx;
}
