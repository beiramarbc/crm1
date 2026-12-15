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
    if (existing) {
      // Garante SW novo (fila de 1 aviso) sem esperar o ciclo natural.
      void existing.update();
      return existing;
    }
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

async function postToWorker(message: unknown): Promise<void> {
  const registration = await ensureServiceWorker();
  const worker = registration?.active;
  if (!worker) return;
  worker.postMessage(message);
}

export async function showLocalNotification(input: {
  id?: string;
  title: string;
  body: string;
  kind?: string;
  url?: string;
}): Promise<void> {
  if (typeof Notification === "undefined") return;
  if (Notification.permission !== "granted") return;
  await postToWorker({
    type: "ENQUEUE_NOTIFICATION",
    id: input.id,
    title: input.title,
    body: input.body,
    kind: input.kind,
    data: { url: input.url || "/imoveis", outboxId: input.id },
  });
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

function sameKey(current: BufferSource | null, publicKey: string): boolean {
  if (!current) return false;
  const bytes =
    current instanceof ArrayBuffer
      ? new Uint8Array(current)
      : new Uint8Array(current.buffer, current.byteOffset, current.byteLength);
  const expected = urlBase64ToUint8Array(publicKey);
  if (bytes.length !== expected.length) return false;
  for (let i = 0; i < bytes.length; i += 1) {
    if (bytes[i] !== expected[i]) return false;
  }
  return true;
}

/** Garante a inscrição remota de quem já autorizou o sino, sem pedir de novo. */
export async function ensureRemotePushSubscription(): Promise<void> {
  if (!isPushPreferenceOn()) return;
  if (
    typeof Notification === "undefined" ||
    Notification.permission !== "granted"
  ) {
    return;
  }
  const registration = await ensureServiceWorker();
  if (!registration || !("pushManager" in registration)) return;
  const publicKey = await fetchVapidPublicKey();
  if (!publicKey) return;

  try {
    let sub = await registration.pushManager.getSubscription();
    const currentKey = sub?.options?.applicationServerKey ?? null;
    if (sub && !sameKey(currentKey, publicKey)) {
      await sub.unsubscribe();
      sub = null;
    }
    if (!sub) {
      sub = await registration.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlBase64ToUint8Array(publicKey) as BufferSource,
      });
    }
    await saveSubscription(sub);
  } catch {
    /* Sem inscrição remota o aviso local continua enquanto o app está aberto. */
  }
}

async function ackOutbox(ids: string[]) {
  if (!ids.length) return;
  await fetch("/api/push/ack", {
    method: "POST",
    credentials: "include",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ ids }),
  });
}

/**
 * Busca avisos pendentes e coloca na fila do SW (só 1 aparece na tela).
 * O ack no servidor acontece quando o aviso é exibido (NOTIFY_SHOWN).
 */
export async function syncPendingNotifications(): Promise<void> {
  if (!isPushPreferenceOn()) return;
  if (
    typeof Notification === "undefined" ||
    Notification.permission !== "granted"
  ) {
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
      url?: string;
    }>;
    if (!items.length) return;

    await postToWorker({
      type: "ENQUEUE_MANY",
      items: items.map((item) => ({
        id: item.id,
        title: item.title,
        body: item.body,
        kind: item.kind,
        data: {
          url: item.url || "/inicio",
          outboxId: item.id,
        },
      })),
    });
  } catch {
    /* ignore */
  }
}

export function listenServiceWorkerNotifications(handlers: {
  onShown: (item: {
    id: string;
    title: string;
    body: string;
    kind: string;
  }) => void;
  onCleared: (id: string | null) => void;
  onNavigate?: (url: string) => void;
}): () => void {
  if (!("serviceWorker" in navigator)) return () => undefined;

  const onMessage = (event: MessageEvent) => {
    const data = event.data;
    if (!data || typeof data !== "object") return;
    if (data.type === "NOTIFY_SHOWN") {
      handlers.onShown({
        id: String(data.id || ""),
        title: String(data.title || ""),
        body: String(data.body || ""),
        kind: String(data.kind || ""),
      });
      if (data.id) {
        void ackOutbox([String(data.id)]);
      }
    }
    if (data.type === "NOTIFY_CLEARED") {
      handlers.onCleared(data.id ? String(data.id) : null);
    }
    if (data.type === "NAVIGATE" && typeof data.url === "string") {
      handlers.onNavigate?.(data.url);
    }
  };

  navigator.serviceWorker.addEventListener("message", onMessage);
  return () => {
    navigator.serviceWorker.removeEventListener("message", onMessage);
  };
}
