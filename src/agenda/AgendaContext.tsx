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

export type AgendaEvent = {
  id: string;
  brokerEmail?: string;
  leadId: number;
  title: string;
  phone: string;
  campaign: string;
  startsAt: string;
};

type AgendaContextValue = {
  events: AgendaEvent[];
  loading: boolean;
  brokerFilter: string | null;
  setBrokerFilter: (email: string | null) => void;
  scheduleNextContact: (input: {
    leadId: number;
    name: string;
    phone: string;
    campaign: string;
  }) => Promise<AgendaEvent>;
  eventsOnDay: (day: Date) => AgendaEvent[];
  refresh: () => Promise<void>;
};

const AgendaContext = createContext<AgendaContextValue | null>(null);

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
  const { user, isGerente } = useAuth();
  const [events, setEvents] = useState<AgendaEvent[]>([]);
  const [loading, setLoading] = useState(true);
  const [brokerFilter, setBrokerFilter] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    if (!user) {
      setEvents([]);
      return;
    }
    const rows = await api.listAgenda(isGerente ? brokerFilter : null);
    setEvents(rows);
  }, [user, isGerente, brokerFilter]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      if (!user) {
        setEvents([]);
        setLoading(false);
        return;
      }
      setLoading(true);
      try {
        await refresh();
      } catch {
        if (!cancelled) setEvents([]);
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [user, refresh]);

  const value = useMemo<AgendaContextValue>(
    () => ({
      events,
      loading,
      brokerFilter,
      setBrokerFilter,
      async scheduleNextContact({ leadId, name, phone, campaign }) {
        const event = await api.createAgendaEvent({
          leadId,
          name,
          phone,
          campaign,
          startsAt: defaultNextContactAt().toISOString(),
        });
        setEvents((current) => [
          event,
          ...current.filter((e) => e.id !== event.id),
        ]);
        return event;
      },
      eventsOnDay(day) {
        return events.filter((item) => sameDay(new Date(item.startsAt), day));
      },
      refresh,
    }),
    [events, loading, brokerFilter, refresh],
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
