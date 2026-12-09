import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { useAuth } from "../auth/AuthContext";
import {
  enablePushFromBell,
  ensureServiceWorker,
  isPushPreferenceOn,
  syncPendingNotifications,
} from "./pushNotifications";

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
  pushEnabled: boolean;
  pushBusy: boolean;
  addNotification: (input: Omit<BrokerNotification, "id" | "at" | "read">) => void;
  markAllRead: () => void;
  enableDeviceNotifications: () => Promise<{
    ok: boolean;
    permission: NotificationPermission | "unsupported";
  }>;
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

function permissionGranted(): boolean {
  return (
    typeof Notification !== "undefined" && Notification.permission === "granted"
  );
}

export function NotificationsProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const [notifications, setNotifications] = useState<BrokerNotification[]>(
    () => readStored(),
  );
  const [pushEnabled, setPushEnabled] = useState(
    () => isPushPreferenceOn() && permissionGranted(),
  );
  const [pushBusy, setPushBusy] = useState(false);

  const addNotification = useCallback(
    ({ title, body }: Omit<BrokerNotification, "id" | "at" | "read">) => {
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
    [],
  );

  const markAllRead = useCallback(() => {
    setNotifications((current) => {
      const updated = current.map((item) => ({ ...item, read: true }));
      persist(updated);
      return updated;
    });
  }, []);

  const enableDeviceNotifications = useCallback(async () => {
    setPushBusy(true);
    try {
      const result = await enablePushFromBell();
      setPushEnabled(result.ok);
      return {
        ok: result.ok,
        permission: result.permission,
      };
    } finally {
      setPushBusy(false);
    }
  }, []);

  useEffect(() => {
    void ensureServiceWorker();
    setPushEnabled(isPushPreferenceOn() && permissionGranted());
  }, []);

  useEffect(() => {
    if (!user || !pushEnabled) return;

    let cancelled = false;
    const pull = () => {
      if (cancelled) return;
      void syncPendingNotifications((item) => {
        if (cancelled) return;
        addNotification({ title: item.title, body: item.body });
      });
    };

    pull();
    const timer = window.setInterval(pull, 20_000);
    const onFocus = () => pull();
    window.addEventListener("focus", onFocus);
    document.addEventListener("visibilitychange", onFocus);

    return () => {
      cancelled = true;
      window.clearInterval(timer);
      window.removeEventListener("focus", onFocus);
      document.removeEventListener("visibilitychange", onFocus);
    };
  }, [user, pushEnabled, addNotification]);

  const value = useMemo<NotificationsContextValue>(
    () => ({
      notifications,
      unreadCount: notifications.filter((item) => !item.read).length,
      pushEnabled,
      pushBusy,
      addNotification,
      markAllRead,
      enableDeviceNotifications,
    }),
    [
      notifications,
      pushEnabled,
      pushBusy,
      addNotification,
      markAllRead,
      enableDeviceNotifications,
    ],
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
