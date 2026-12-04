import {
  createContext,
  useContext,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import type { PropertyTabId } from "../data/properties";

export type PresentationSession = {
  token: string;
  propertyId: string;
  propertyName: string;
  leadId: number;
  leadName: string;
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
  createSession: (input: {
    propertyId: string;
    propertyName: string;
    leadId: number;
    leadName: string;
    brokerPhone: string;
  }) => PresentationSession;
  getSession: (token: string) => PresentationSession | undefined;
  markOpened: (token: string) => void;
  recordTabVisit: (token: string, tabId: PropertyTabId, seconds: number) => void;
  getVisits: (token: string) => TabVisit[];
};

const SESSIONS_KEY = "beiramar-crm-presentations";
const VISITS_KEY = "beiramar-crm-presentation-visits";

const PresentationsContext = createContext<PresentationsContextValue | null>(
  null,
);

function readJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export function PresentationsProvider({ children }: { children: ReactNode }) {
  const [sessions, setSessions] = useState<PresentationSession[]>(() =>
    readJson(SESSIONS_KEY, []),
  );
  const [visits, setVisits] = useState<Record<string, TabVisit[]>>(() =>
    readJson(VISITS_KEY, {}),
  );

  const value = useMemo<PresentationsContextValue>(
    () => ({
      sessions,
      createSession({
        propertyId,
        propertyName,
        leadId,
        leadName,
        brokerPhone,
      }) {
        const session: PresentationSession = {
          token: `p-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`,
          propertyId,
          propertyName,
          leadId,
          leadName,
          brokerPhone,
          createdAt: new Date().toISOString(),
        };
        setSessions((current) => {
          const updated = [session, ...current];
          localStorage.setItem(SESSIONS_KEY, JSON.stringify(updated));
          return updated;
        });
        return session;
      },
      getSession(token) {
        return sessions.find((item) => item.token === token);
      },
      markOpened(token) {
        setSessions((current) => {
          const updated = current.map((item) =>
            item.token === token && !item.openedAt
              ? { ...item, openedAt: new Date().toISOString() }
              : item,
          );
          localStorage.setItem(SESSIONS_KEY, JSON.stringify(updated));
          return updated;
        });
      },
      recordTabVisit(token, tabId, seconds) {
        if (seconds < 1) return;
        setVisits((current) => {
          const entry: TabVisit = {
            tabId,
            seconds,
            at: new Date().toISOString(),
          };
          const updated = {
            ...current,
            [token]: [...(current[token] ?? []), entry],
          };
          localStorage.setItem(VISITS_KEY, JSON.stringify(updated));
          return updated;
        });
      },
      getVisits(token) {
        return visits[token] ?? [];
      },
    }),
    [sessions, visits],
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
