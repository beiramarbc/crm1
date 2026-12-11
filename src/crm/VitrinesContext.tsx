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
import type { Property, PropertyZone } from "../data/properties";

export type VitrineSession = {
  token: string;
  brokerEmail?: string;
  brokerPhone: string;
  leadId?: number;
  leadName: string;
  zone?: PropertyZone;
  createdAt: string;
  openedAt?: string;
};

export type VitrineVisit = {
  id?: string;
  propertyId?: string;
  zone?: string;
  seconds: number;
  at: string;
};

type VitrinesContextValue = {
  sessions: VitrineSession[];
  loading: boolean;
  createSession: (input: {
    leadId: number;
    leadName: string;
    brokerPhone: string;
    zone?: PropertyZone | null;
  }) => Promise<VitrineSession>;
  getSession: (token: string) => VitrineSession | undefined;
  loadVitrine: (
    token: string,
  ) => Promise<{
    session: VitrineSession;
    properties: Property[];
    visits: VitrineVisit[];
  }>;
  markOpened: (token: string) => Promise<void>;
  recordVisit: (
    token: string,
    input: { propertyId?: string | null; zone?: string | null; seconds: number },
  ) => Promise<void>;
  getVisits: (token: string) => VitrineVisit[];
  refresh: () => Promise<void>;
};

const VitrinesContext = createContext<VitrinesContextValue | null>(null);

export function VitrinesProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const [sessions, setSessions] = useState<VitrineSession[]>([]);
  const [visits, setVisits] = useState<Record<string, VitrineVisit[]>>({});
  const [loading, setLoading] = useState(true);

  const refresh = useCallback(async () => {
    if (!user) {
      setSessions([]);
      setVisits({});
      return;
    }
    const rows = await api.listVitrines();
    setSessions(rows.map(({ visits: _visits, ...session }) => session));
    setVisits(
      Object.fromEntries(
        rows.map((row) => [row.token, row.visits ?? []] as const),
      ),
    );
  }, [user]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      if (!user) {
        setSessions([]);
        setLoading(false);
        return;
      }
      setLoading(true);
      try {
        await refresh();
      } catch {
        if (!cancelled) setSessions([]);
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [user, refresh]);

  const value = useMemo<VitrinesContextValue>(
    () => ({
      sessions,
      loading,
      async createSession(input) {
        const session = await api.createVitrine(input);
        setSessions((current) => [
          session,
          ...current.filter((item) => item.token !== session.token),
        ]);
        return session;
      },
      getSession(token) {
        return sessions.find((item) => item.token === token);
      },
      async loadVitrine(token) {
        const bundle = await api.getVitrine(token);
        setSessions((current) => {
          const without = current.filter((item) => item.token !== token);
          return [bundle.session, ...without];
        });
        setVisits((current) => ({ ...current, [token]: bundle.visits }));
        return bundle;
      },
      async markOpened(token) {
        const updated = await api.markVitrineOpened(token);
        setSessions((current) =>
          current.map((item) => (item.token === token ? updated : item)),
        );
      },
      async recordVisit(token, input) {
        if (input.seconds < 1) return;
        const entry = await api.recordVitrineVisit(token, input);
        setVisits((current) => ({
          ...current,
          [token]: [...(current[token] ?? []), entry],
        }));
      },
      getVisits(token) {
        return visits[token] ?? [];
      },
      refresh,
    }),
    [sessions, visits, loading, refresh],
  );

  return (
    <VitrinesContext.Provider value={value}>{children}</VitrinesContext.Provider>
  );
}

export function useVitrines() {
  const ctx = useContext(VitrinesContext);
  if (!ctx) {
    throw new Error("useVitrines deve ser usado dentro de VitrinesProvider");
  }
  return ctx;
}
