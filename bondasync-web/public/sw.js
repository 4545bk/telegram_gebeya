/* HuluTera Push Service Worker (push + notificationclick only — zero fetch interception) */
self.addEventListener("install", () => {
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(self.clients.claim());
});

self.addEventListener("push", (event) => {
  if (!event.data) return;
  let payload = {
    title: "HuluTera",
    body: "Fresh Ethiopian deals just dropped!",
    url: "/trending",
  };
  try {
    const parsed = event.data.json();
    payload = {
      title: typeof parsed.title === "string" && parsed.title ? parsed.title : payload.title,
      body: typeof parsed.body === "string" && parsed.body ? parsed.body : payload.body,
      url: typeof parsed.url === "string" && parsed.url ? parsed.url : payload.url,
    };
  } catch {
    const txt = event.data.text();
    if (txt) payload.body = txt;
  }

  event.waitUntil(
    self.registration.showNotification(payload.title, {
      body: payload.body,
      icon: "/icon-192.png",
      badge: "/icon-192.png",
      data: { url: payload.url },
    })
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const targetUrl =
    (event.notification.data && event.notification.data.url) || "/";

  event.waitUntil(
    self.clients
      .matchAll({ type: "window", includeUncontrolled: true })
      .then((clients) => {
        for (const client of clients) {
          if ("focus" in client && client.url.includes(self.location.origin)) {
            if ("navigate" in client) {
              client.navigate(targetUrl);
            }
            return client.focus();
          }
        }
        return self.clients.openWindow(targetUrl);
      })
  );
});
