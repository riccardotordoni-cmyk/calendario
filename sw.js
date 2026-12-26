// Conserva una copia dell'app (non dei dati) per aprirla senza rete.
const CACHE = "calendario-v3";
self.addEventListener("fetch", e => {
  const u = new URL(e.request.url);
  const nostro = u.origin === location.origin, sdk = u.href.startsWith("https://www.gstatic.com/firebasejs/");
  if (e.request.method !== "GET" || !(nostro || sdk)) return;
  e.respondWith((async () => {
    const c = await caches.open(CACHE);
    try {
      const r = await fetch(e.request);
      if (r.ok) c.put(e.request, r.clone());
      return r;
    } catch (err) {
      const m = await c.match(e.request);
      if (m) return m;
      throw err;
    }
  })());
});
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", e => e.waitUntil(clients.claim()));
