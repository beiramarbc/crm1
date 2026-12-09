const ENABLED_KEY = "beiramar-crm-push-enabled";

export function isPushPreferenceOn(): boolean {
  try {
    return localStorage.getItem(ENABLED_KEY) === "1";
  } catch {
    return false;
  }
}

function setPushPreference(on: boolean) {
  try {
    localStorage.setItem(ENABLED_KEY, on ? "1" : "0");
  } catch {
    /* ignore */
  }
}

export async function ensureServiceWorker(): Promise<ServiceWorkerRegistration | null> {
  if (!("serviceWorker" in navigator)) return null;
  try {
    const existing = await navigator.serviceWorker.getRegistration("/");
    if (existing) return existing;
    return await navigator.serviceWorker.register("/sw.js", { scope: "/" });
  } catch {
    return null;
  }
}

function urlBase64ToUint8Array(base64String: string): Uint8Array {
  const padding = "=".repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, "+").replace(/_/g, "/");
  const raw = atob(base64);
  const output = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i += 1) {
    output[i] = raw.charCodeAt(i);
  }
  return output;
}

async function fetchVapidPublicKey(): Promise<string | null> {
  try {
    const res = await fetch("/api/push/vapid-public-key", {
      credentials: "include",
    });
    if (!res.ok) return null;
    const data = (await res.json()) as { publicKey?: string };
    return data.publicKey?.trim() || null;
  } catch {
    return null;
  }
}

async function saveSubscription(sub: PushSubscription): Promise<boolean> {
  const json = sub.toJSON();
  if (!json.endpoint || !json.keys?.p256dh || !json.keys?.auth) return false;
  const res = await fetch("/api/push/subscribe", {
    method: "POST",
    credentials: "include",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      endpoint: json.endpoint,
      keys: { p256dh: json.keys.p256dh, auth: json.keys.auth },
    }),
  });
  return res.ok;
}

export async function showLocalNotification(input: {
  title: string;
  body: string;
  kind?: string;
  url?: string;
}): Promise<void> {
  if (typeof Notification === "undefined") return;
  if (Notification.permission !== "granted") return;
  const registration = await ensureServiceWorker();
  if (registration?.active) {
    registration.active.postMessage({
      type: "SHOW_NOTIFICATION",
      title: input.title,
      body: input.body,
      kind: input.kind,
      data: { url: input.url || "/imoveis", tag: input.kind },
    });
    return;
  }
  if (registration?.showNotification) {
    await registration.showNotification(input.title, {
      body: input.body,
      icon: "/favicon.svg",
      tag: input.kind || "beiramar",
      data: { url: input.url || "/imoveis" },
    });
  }
}

export type EnablePushResult =
  | { ok: true; permission: NotificationPermission }
  | { ok: false; permission: NotificationPermission; reason: string };

/** Pedido do sino: pede permissão, registra SW e grava a inscrição no banco. */
export async function enablePushFromBell(): Promise<EnablePushResult> {
  if (typeof Notification === "undefined") {
    return {
      ok: false,
      permission: "denied",
      reason: "Este navegador não suporta notificações.",
    };
  }

  const registration = await ensureServiceWorker();
  if (!registration) {
    return {
      ok: false,
      permission: Notification.permission,
      reason: "Não foi possível ativar o service worker.",
    };
  }

  let permission = Notification.permission;
  if (permission === "default") {
    permission = await Notification.requestPermission();
  }

  if (permission !== "granted") {
    setPushPreference(false);
    return {
      ok: false,
      permission,
      reason: "Permissão de notificação negada.",
    };
  }

  const publicKey = await fetchVapidPublicKey();
  if (publicKey && "PushManager" in window) {
    try {
      let sub = await registration.pushManager.getSubscription();
      if (!sub) {
        sub = await registration.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: urlBase64ToUint8Array(
            publicKey,
          ) as BufferSource,
        });
      }
      await saveSubscription(sub);
    } catch {
      /* Sem push remoto ainda dá para avisar com o SW enquanto o app estiver ativo */
    }
  }

  setPushPreference(true);
  return { ok: true, permission: "granted" };
}

export async function syncPendingNotifications(
  onNotify: (item: { title: string; body: string; kind: string }) => void,
): Promise<void> {
  if (!isPushPreferenceOn()) return;
  if (typeof Notification === "undefined" || Notification.permission !== "granted") {
    return;
  }

  try {
    await fetch("/api/push/tick", {
      method: "POST",
      credentials: "include",
      headers: { "content-type": "application/json" },
      body: "{}",
    });
  } catch {
    /* ignore */
  }

  try {
    const res = await fetch("/api/push/pending", { credentials: "include" });
    if (!res.ok) return;
    const items = (await res.json()) as Array<{
      id: string;
      title: string;
      body: string;
      kind: string;
      refId?: string;
    }>;
    if (!items.length) return;

    const ids: string[] = [];
    for (const item of items) {
      ids.push(item.id);
      onNotify({ title: item.title, body: item.body, kind: item.kind });
      await showLocalNotification({
        title: item.title,
        body: item.body,
        kind: item.kind,
        url:
          item.kind === "presentation_opened" || item.kind === "impulso_due"
            ? undefined
            : "/imoveis",
      });
    }

    await fetch("/api/push/ack", {
      method: "POST",
      credentials: "include",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ ids }),
    });
  } catch {
    /* ignore */
  }
}
