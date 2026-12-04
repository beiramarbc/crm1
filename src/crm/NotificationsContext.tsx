import {
  createContext,
  useContext,
  useMemo,
  useState,
  type ReactNode,
} from "react";

export type BrokerNotification = {
  id: string;
  at: string;
  title: string;
  body: string;
  read: boolean;
};

const STORAGE_KEY = "beiramar-crm-notifications";

type NotificationsContextValue = {
  notifications: BrokerNotification[];
  unreadCount: number;
  addNotification: (input: Omit<BrokerNotification, "id" | "at" | "read">) => void;
  markAllRead: () => void;
};

const NotificationsContext = createContext<NotificationsContextValue | null>(
  null,
);

function readStored(): BrokerNotification[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    return JSON.parse(raw) as BrokerNotification[];
  } catch {
    return [];
  }
}

function persist(items: BrokerNotification[]) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(items));
}

export function NotificationsProvider({ children }: { children: ReactNode }) {
  const [notifications, setNotifications] = useState<BrokerNotification[]>(
    () => readStored(),
  );

  const value = useMemo<NotificationsContextValue>(
    () => ({
      notifications,
      unreadCount: notifications.filter((item) => !item.read).length,
      addNotification({ title, body }) {
        setNotifications((current) => {
          const next: BrokerNotification = {
            id: `n-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
            at: new Date().toISOString(),
            title,
            body,
            read: false,
          };
          const updated = [next, ...current].slice(0, 40);
          persist(updated);
          return updated;
        });
      },
      markAllRead() {
        setNotifications((current) => {
          const updated = current.map((item) => ({ ...item, read: true }));
          persist(updated);
          return updated;
        });
      },
    }),
    [notifications],
  );

  return (
    <NotificationsContext.Provider value={value}>
      {children}
    </NotificationsContext.Provider>
  );
}

export function useNotifications() {
  const ctx = useContext(NotificationsContext);
  if (!ctx) {
    throw new Error(
      "useNotifications deve ser usado dentro de NotificationsProvider",
    );
  }
  return ctx;
}
