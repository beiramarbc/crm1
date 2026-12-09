/* Beira Mar BC — service worker de notificações */
self.addEventListener("install", (event) => {
  event.waitUntil(self.skipWaiting());
});

self.addEventListener("activate", (event) => {
  event.waitUntil(self.clients.claim());
});

function showFromPayload(payload) {
  const title = payload.title || "Beira Mar BC";
  const body = payload.body || "";
  const data = payload.data || {};
  return self.registration.showNotification(title, {
    body,
    icon: "/favicon.svg",
    badge: "/favicon.svg",
    tag: data.tag || payload.kind || "beiramar",
    renotify: true,
    data: {
      url: data.url || "/imoveis",
      ...data,
    },
  });
}

self.addEventListener("push", (event) => {
  let payload = { title: "Beira Mar BC", body: "Você tem um novo aviso." };
  try {
    if (event.data) {
      const parsed = event.data.json();
      if (parsed && typeof parsed === "object") {
        payload = { ...payload, ...parsed };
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
  event.waitUntil(showFromPayload(payload));
});

self.addEventListener("message", (event) => {
  const data = event.data;
  if (!data || data.type !== "SHOW_NOTIFICATION") return;
  event.waitUntil(
    showFromPayload({
      title: data.title,
      body: data.body,
      kind: data.kind,
      data: data.data,
    }),
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const target = (event.notification.data && event.notification.data.url) || "/imoveis";
  event.waitUntil(
    (async () => {
      const all = await self.clients.matchAll({
        type: "window",
        includeUncontrolled: true,
      });
      for (const client of all) {
        if ("focus" in client) {
          await client.focus();
          if ("navigate" in client) {
            try {
              await client.navigate(target);
            } catch {
              /* ignore */
            }
          }
          return;
        }
      }
      await self.clients.openWindow(target);
    })(),
  );
});
