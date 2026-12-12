import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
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
  propertyIds?: string[];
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
    propertyIds: string[];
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
  const sessionsRef = useRef(sessions);
  const visitsRef = useRef(visits);
  sessionsRef.current = sessions;
  visitsRef.current = visits;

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

  const createSession = useCallback(
    async (input: {
      leadId: number;
      leadName: string;
      brokerPhone: string;
      zone?: PropertyZone | null;
      propertyIds: string[];
    }) => {
      const session = await api.createVitrine(input);
      setSessions((current) => [
        session,
        ...current.filter((item) => item.token !== session.token),
      ]);
      return session;
    },
    [],
  );

  const getSession = useCallback((token: string) => {
    return sessionsRef.current.find((item) => item.token === token);
  }, []);

  const loadVitrine = useCallback(async (token: string) => {
    const bundle = await api.getVitrine(token);
    setSessions((current) => {
      const without = current.filter((item) => item.token !== token);
      return [bundle.session, ...without];
    });
    setVisits((current) => ({ ...current, [token]: bundle.visits }));
    return bundle;
  }, []);

  const markOpened = useCallback(async (token: string) => {
    const updated = await api.markVitrineOpened(token);
    setSessions((current) =>
      current.map((item) => (item.token === token ? updated : item)),
    );
  }, []);

  const recordVisit = useCallback(
    async (
      token: string,
      input: {
        propertyId?: string | null;
        zone?: string | null;
        seconds: number;
      },
    ) => {
      if (input.seconds < 1) return;
      const entry = await api.recordVitrineVisit(token, input);
      setVisits((current) => ({
        ...current,
        [token]: [...(current[token] ?? []), entry],
      }));
    },
    [],
  );

  const getVisits = useCallback((token: string) => {
    return visitsRef.current[token] ?? [];
  }, []);

  const value = useMemo<VitrinesContextValue>(
    () => ({
      sessions,
      loading,
      createSession,
      getSession,
      loadVitrine,
      markOpened,
      recordVisit,
      getVisits,
      refresh,
    }),
    [
      sessions,
      loading,
      createSession,
      getSession,
      loadVitrine,
      markOpened,
      recordVisit,
      getVisits,
      refresh,
    ],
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
