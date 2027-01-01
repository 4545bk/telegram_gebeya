/* HuluTera Service Worker — Web Push + Safe Immutable Static Asset Caching */
const STATIC_CACHE = "hulutera-static-v1";
const STATIC_PATHS = new Set([
  "/icon-192.png",
  "/icon-512.png",
  "/apple-touch-icon.png",
  "/icon.svg",
  "/logo-white.png",
]);

function isSafeStaticAsset(requestUrl) {
  if (requestUrl.origin !== self.location.origin) return false;
  if (requestUrl.pathname.startsWith("/_next/static/")) return true;
  return STATIC_PATHS.has(requestUrl.pathname);
}

self.addEventListener("install", () => {
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    Promise.all([
      self.clients.claim(),
      caches.keys().then((keys) =>
        Promise.all(
          keys
            .filter((k) => k.startsWith("hulutera-static-") && k !== STATIC_CACHE)
            .map((k) => caches.delete(k))
        )
      ),
    ])
  );
});

/* Cache-First ONLY for immutable hashed Next.js bundles & brand icons.
   Never intercepts HTML navigations, /api/* calls, or third-party requests. */
self.addEventListener("fetch", (event) => {
  if (event.request.method !== "GET") return;
  let url;
  try {
    url = new URL(event.request.url);
  } catch {
    return;
  }
  if (!isSafeStaticAsset(url)) return;

  event.respondWith(
    caches.match(event.request).then((cached) => {
      if (cached) return cached;
      return fetch(event.request).then((response) => {
        if (response && response.ok && response.type === "basic") {
          const copy = response.clone();
          caches.open(STATIC_CACHE).then((cache) => cache.put(event.request, copy));
        }
        return response;
      });
    })
  );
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
