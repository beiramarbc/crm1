import {
  createContext,
  useContext,
  useMemo,
  useState,
  type ReactNode,
} from "react";

export type AgendaEvent = {
  id: string;
  leadId: number;
  title: string;
  phone: string;
  campaign: string;
  startsAt: string;
};

type AgendaContextValue = {
  events: AgendaEvent[];
  scheduleNextContact: (input: {
    leadId: number;
    name: string;
    phone: string;
    campaign: string;
  }) => AgendaEvent;
  eventsOnDay: (day: Date) => AgendaEvent[];
};

const STORAGE_KEY = "beiramar-crm-agenda";

const AgendaContext = createContext<AgendaContextValue | null>(null);

function readStored(): AgendaEvent[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    return JSON.parse(raw) as AgendaEvent[];
  } catch {
    return [];
  }
}

function persist(events: AgendaEvent[]) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(events));
}

/** Próximo contato: amanhã às 14h (horário local). */
export function defaultNextContactAt(from = new Date()): Date {
  const next = new Date(from);
  next.setDate(next.getDate() + 1);
  next.setHours(14, 0, 0, 0);
  return next;
}

function sameDay(a: Date, b: Date): boolean {
  return (
    a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate()
  );
}

export function AgendaProvider({ children }: { children: ReactNode }) {
  const [events, setEvents] = useState<AgendaEvent[]>(() => readStored());

  const value = useMemo<AgendaContextValue>(
    () => ({
      events,
      scheduleNextContact({ leadId, name, phone, campaign }) {
        const event: AgendaEvent = {
          id: `evt-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          leadId,
          title: name.trim(),
          phone: phone.trim(),
          campaign: campaign.trim(),
          startsAt: defaultNextContactAt().toISOString(),
        };
        setEvents((current) => {
          const updated = [event, ...current];
          persist(updated);
          return updated;
        });
        return event;
      },
      eventsOnDay(day) {
        return events.filter((item) => sameDay(new Date(item.startsAt), day));
      },
    }),
    [events],
  );

  return (
    <AgendaContext.Provider value={value}>{children}</AgendaContext.Provider>
  );
}

export function useAgenda() {
  const ctx = useContext(AgendaContext);
  if (!ctx) {
    throw new Error("useAgenda deve ser usado dentro de AgendaProvider");
  }
  return ctx;
}
