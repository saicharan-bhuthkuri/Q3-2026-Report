/* TCET Q3 2026 Dashboard — Offline Service Worker */
const CACHE_NAME = "tcet-q3-v1";
const PRECACHE_URLS = [
  "./",
  "./Q3_2026_Dashboard.html",
  "./manifest.webmanifest",
  "./README.md"
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) =>
      Promise.allSettled(PRECACHE_URLS.map((u) => cache.add(u)))
    ).then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener("message", (event) => {
  const data = event.data || {};
  if (data.type === "SKIP_WAITING") {
    self.skipWaiting();
  } else if (data.type === "CACHE_URLS" && Array.isArray(data.urls)) {
    event.waitUntil(
      caches.open(CACHE_NAME).then(async (cache) => {
        let ok = 0;
        for (const u of data.urls) {
          try {
            const res = await fetch(u);
            if (res && res.ok) { await cache.put(u, res); ok++; }
          } catch (e) {}
        }
        const clients = await self.clients.matchAll();
        clients.forEach((c) => c.postMessage({ type: "CACHE_DONE", count: ok, total: data.urls.length }));
      })
    );
  }
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.protocol !== "http:" && url.protocol !== "https:") return;

  const isDocOrReport =
    req.mode === "navigate" ||
    /\.(html|xlsx|xls|docx|md|webmanifest)$/i.test(url.pathname);

  if (isDocOrReport) {
    // Network-first for HTML shell & living reports
    event.respondWith(
      fetch(req)
        .then((res) => {
          if (res && res.ok) {
            const copy = res.clone();
            caches.open(CACHE_NAME).then((c) => c.put(req, copy));
          }
          return res;
        })
        .catch(() => caches.match(req).then((hit) => hit || caches.match("./Q3_2026_Dashboard.html")))
    );
    return;
  }

  // Cache-first with background revalidation for CDN libs, fonts, certificates & media
  event.respondWith(
    caches.match(req).then((cached) => {
      const fetchAndCache = fetch(req)
        .then((res) => {
          if (res && (res.ok || res.type === "opaque")) {
            const copy = res.clone();
            caches.open(CACHE_NAME).then((c) => c.put(req, copy));
          }
          return res;
        })
        .catch(() => cached);
      return cached || fetchAndCache;
    })
  );
});
