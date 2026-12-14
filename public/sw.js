/* Beira Mar BC — uma notificação visível por vez; o resto fica na fila. */
const DB_NAME = "beiramar-notify";
const STORE = "queue";
const META = "meta";
const SINGLE_TAG = "beiramar-single";

function openDb() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 2);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE)) {
        db.createObjectStore(STORE, { keyPath: "id" });
      }
      if (!db.objectStoreNames.contains(META)) {
        db.createObjectStore(META, { keyPath: "key" });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function readQueue() {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, "readonly");
    const req = tx.objectStore(STORE).getAll();
    req.onsuccess = () => {
      const rows = (req.result || []).sort(
        (a, b) => (a.at || 0) - (b.at || 0),
      );
      resolve(rows);
    };
    req.onerror = () => reject(req.error);
  });
}

async function writeItem(item) {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, "readwrite");
    tx.objectStore(STORE).put(item);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

async function deleteItem(id) {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, "readwrite");
    tx.objectStore(STORE).delete(id);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

async function getActive() {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(META, "readonly");
    const req = tx.objectStore(META).get("active");
    req.onsuccess = () => resolve(req.result ? req.result.value : null);
    req.onerror = () => reject(req.error);
  });
}

async function setActive(value) {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(META, "readwrite");
    if (value) {
      tx.objectStore(META).put({ key: "active", value });
    } else {
      tx.objectStore(META).delete("active");
    }
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

function normalizePayload(payload) {
  const title = (payload && payload.title) || "Beira Mar BC";
  const body = (payload && payload.body) || "";
  const kind = (payload && payload.kind) || "beiramar";
  const data = (payload && payload.data) || {};
  const id =
    (payload && payload.id) ||
    data.outboxId ||
    `local-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  return {
    id: String(id),
    title,
    body,
    kind,
    url: data.url || "/inicio",
    at: Date.now(),
  };
}

async function broadcast(type, detail) {
  const clients = await self.clients.matchAll({
    type: "window",
    includeUncontrolled: true,
  });
  for (const client of clients) {
    client.postMessage({ type, ...detail });
  }
}

async function systemVisibleCount() {
  try {
    const list = await self.registration.getNotifications({ tag: SINGLE_TAG });
    return list.length;
  } catch {
    return 0;
  }
}

async function enqueue(payload) {
  const item = normalizePayload(payload);
  const queue = await readQueue();
  const active = await getActive();
  if (
    (active && active.id === item.id) ||
    queue.some((row) => row.id === item.id)
  ) {
    await pump();
    return item;
  }
  await writeItem(item);
  await pump();
  return item;
}

async function queueState() {
  const queue = await readQueue();
  const active = await getActive();
  return {
    visible: Boolean(active),
    active,
    queued: queue.length,
    queue: queue.map((row) => ({
      id: row.id,
      title: row.title,
      body: row.body,
      kind: row.kind,
    })),
  };
}

async function pump() {
  const active = await getActive();
  if (active) {
    const state = await queueState();
    await broadcast("NOTIFY_QUEUE", state);
    return;
  }

  // Se o SO ainda mostra o aviso (mesmo sem meta), espera dispensar.
  if ((await systemVisibleCount()) > 0) {
    const state = await queueState();
    await broadcast("NOTIFY_QUEUE", { ...state, visible: true });
    return;
  }

  const queue = await readQueue();
  const next = queue[0];
  if (!next) {
    await broadcast("NOTIFY_QUEUE", {
      visible: false,
      queued: 0,
      active: null,
      queue: [],
    });
    return;
  }

  await deleteItem(next.id);
  await setActive(next);

  try {
    await self.registration.showNotification(next.title, {
      body: next.body,
      icon: "/favicon.svg",
      badge: "/favicon.svg",
      tag: SINGLE_TAG,
      renotify: true,
      data: {
        url: next.url || "/inicio",
        kind: next.kind,
        outboxId: next.id,
        tag: SINGLE_TAG,
      },
    });
  } catch {
    /* Sem permissão nativa (ex.: headless) a fila lógica segue ativa. */
  }

  await broadcast("NOTIFY_SHOWN", {
    id: next.id,
    title: next.title,
    body: next.body,
    kind: next.kind,
    queued: Math.max(0, queue.length - 1),
  });
}

async function clearActiveAndPump() {
  await setActive(null);
  try {
    const list = await self.registration.getNotifications({ tag: SINGLE_TAG });
    for (const n of list) n.close();
  } catch {
    /* ignore */
  }
  await broadcast("NOTIFY_CLEARED", { id: null });
  await pump();
}

self.addEventListener("install", (event) => {
  event.waitUntil(self.skipWaiting());
});

self.addEventListener("activate", (event) => {
  event.waitUntil(self.clients.claim());
});

self.addEventListener("push", (event) => {
  let payload = { title: "Beira Mar BC", body: "Você tem um novo aviso." };
  try {
    if (event.data) {
      const parsed = event.data.json();
      if (parsed && typeof parsed === "object") {
        payload = { ...payload, ...parsed };
        if (parsed.data && typeof parsed.data === "object") {
          payload.data = parsed.data;
        }
      } else {
        payload.body = event.data.text();
      }
    }
  } catch {
    try {
      payload.body = event.data ? event.data.text() : payload.body;
    } catch {
      /* ignore */
    }
  }
  event.waitUntil(enqueue(payload));
});

self.addEventListener("message", (event) => {
  const data = event.data;
  if (!data || !data.type) return;

  if (data.type === "SHOW_NOTIFICATION" || data.type === "ENQUEUE_NOTIFICATION") {
    event.waitUntil(enqueue(data));
    return;
  }

  if (data.type === "ENQUEUE_MANY") {
    event.waitUntil(
      (async () => {
        const items = Array.isArray(data.items) ? data.items : [];
        for (const item of items) {
          await enqueue(item);
        }
      })(),
    );
    return;
  }

  if (data.type === "NOTIFICATION_CONSUMED" || data.type === "DISMISS_ACTIVE") {
    event.waitUntil(clearActiveAndPump());
    return;
  }

  if (data.type === "GET_QUEUE_STATE") {
    event.waitUntil(
      (async () => {
        const state = await queueState();
        const client = event.source;
        if (client) {
          client.postMessage({ type: "NOTIFY_QUEUE", ...state });
        }
      })(),
    );
    return;
  }

  // Página pede o mesmo deep link do toque no aviso (clientes em foreground).
  if (data.type === "RELAY_NAVIGATE" && typeof data.url === "string") {
    const path = data.url;
    event.waitUntil(
      (async () => {
        const all = await self.clients.matchAll({
          type: "window",
          includeUncontrolled: true,
        });
        for (const client of all) {
          client.postMessage({ type: "NAVIGATE", url: path });
        }
      })(),
    );
  }
});

async function afterNotificationGone(event) {
  try {
    event.notification.close();
  } catch {
    /* ignore */
  }
  const outboxId =
    event.notification.data && event.notification.data.outboxId
      ? event.notification.data.outboxId
      : null;
  await setActive(null);
  await broadcast("NOTIFY_CLEARED", { id: outboxId });
  await pump();
}

self.addEventListener("notificationclick", (event) => {
  const path =
    (event.notification.data && event.notification.data.url) || "/inicio";
  const absolute = new URL(path, self.location.origin).href;
  event.waitUntil(
    (async () => {
      await afterNotificationGone(event);
      const all = await self.clients.matchAll({
        type: "window",
        includeUncontrolled: true,
      });
      for (const client of all) {
        if ("focus" in client) {
          await client.focus();
          client.postMessage({ type: "NAVIGATE", url: path });
          if ("navigate" in client) {
            try {
              await client.navigate(absolute);
            } catch {
              /* SPA: o postMessage acima cobre quando navigate falha */
            }
          }
          return;
        }
      }
      // App fechado: abre direto no histórico, sessão por cookie.
      await self.clients.openWindow(absolute);
    })(),
  );
});

self.addEventListener("notificationclose", (event) => {
  event.waitUntil(afterNotificationGone(event));
});
