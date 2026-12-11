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
import type { Property, PropertyTabId } from "../data/properties";

export type PresentationSession = {
  token: string;
  propertyId: string;
  propertyName: string;
  leadId: number;
  leadName: string;
  brokerEmail?: string;
  brokerPhone: string;
  createdAt: string;
  openedAt?: string;
};

export type TabVisit = {
  tabId: PropertyTabId;
  seconds: number;
  at: string;
};

type PresentationsContextValue = {
  sessions: PresentationSession[];
  loading: boolean;
  createSession: (input: {
    propertyId: string;
    propertyName: string;
    leadId: number;
    leadName: string;
    brokerPhone: string;
  }) => Promise<PresentationSession>;
  getSession: (token: string) => PresentationSession | undefined;
  loadPresentation: (
    token: string,
  ) => Promise<{
    session: PresentationSession;
    property: Property | null;
    properties: Property[];
    visits: TabVisit[];
  }>;
  markOpened: (token: string) => Promise<void>;
  recordTabVisit: (
    token: string,
    tabId: PropertyTabId,
    seconds: number,
  ) => Promise<void>;
  getVisits: (token: string) => TabVisit[];
  refresh: () => Promise<void>;
};

const PresentationsContext = createContext<PresentationsContextValue | null>(
  null,
);

export function PresentationsProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const [sessions, setSessions] = useState<PresentationSession[]>([]);
  const [visits, setVisits] = useState<Record<string, TabVisit[]>>({});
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
    const rows = await api.listPresentations();
    setSessions(
      rows.map(({ visits: _visits, ...session }) => session),
    );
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
      propertyId: string;
      propertyName: string;
      leadId: number;
      leadName: string;
      brokerPhone: string;
    }) => {
      const session = await api.createPresentation(input);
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

  const loadPresentation = useCallback(async (token: string) => {
    const bundle = await api.getPresentation(token);
    setSessions((current) => {
      const without = current.filter((item) => item.token !== token);
      return [bundle.session, ...without];
    });
    setVisits((current) => ({ ...current, [token]: bundle.visits }));
    return {
      session: bundle.session,
      property: bundle.property,
      properties:
        bundle.properties ?? (bundle.property ? [bundle.property] : []),
      visits: bundle.visits,
    };
  }, []);

  const markOpened = useCallback(async (token: string) => {
    const updated = await api.markPresentationOpened(token);
    setSessions((current) =>
      current.map((item) => (item.token === token ? updated : item)),
    );
  }, []);

  const recordTabVisit = useCallback(
    async (token: string, tabId: PropertyTabId, seconds: number) => {
      if (seconds < 1) return;
      const entry = await api.recordPresentationVisit(token, tabId, seconds);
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

  const value = useMemo<PresentationsContextValue>(
    () => ({
      sessions,
      loading,
      createSession,
      getSession,
      loadPresentation,
      markOpened,
      recordTabVisit,
      getVisits,
      refresh,
    }),
    [
      sessions,
      loading,
      createSession,
      getSession,
      loadPresentation,
      markOpened,
      recordTabVisit,
      getVisits,
      refresh,
    ],
  );

  return (
    <PresentationsContext.Provider value={value}>
      {children}
    </PresentationsContext.Provider>
  );
}

export function usePresentations() {
  const ctx = useContext(PresentationsContext);
  if (!ctx) {
    throw new Error(
      "usePresentations deve ser usado dentro de PresentationsProvider",
    );
  }
  return ctx;
}
