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

  const value = useMemo<PresentationsContextValue>(
    () => ({
      sessions,
      loading,
      async createSession(input) {
        const session = await api.createPresentation(input);
        setSessions((current) => [
          session,
          ...current.filter((item) => item.token !== session.token),
        ]);
        return session;
      },
      getSession(token) {
        return sessions.find((item) => item.token === token);
      },
      async loadPresentation(token) {
        const bundle = await api.getPresentation(token);
        setSessions((current) => {
          const without = current.filter((item) => item.token !== token);
          return [bundle.session, ...without];
        });
        setVisits((current) => ({ ...current, [token]: bundle.visits }));
        return {
          session: bundle.session,
          property: bundle.property,
          properties: bundle.properties ?? (bundle.property ? [bundle.property] : []),
          visits: bundle.visits,
        };
      },
      async markOpened(token) {
        const updated = await api.markPresentationOpened(token);
        setSessions((current) =>
          current.map((item) => (item.token === token ? updated : item)),
        );
      },
      async recordTabVisit(token, tabId, seconds) {
        if (seconds < 1) return;
        const entry = await api.recordPresentationVisit(token, tabId, seconds);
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
