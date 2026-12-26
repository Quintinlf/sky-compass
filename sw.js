/* Keeps the whole app on the phone, so it works without signal. */
const CACHE = "sky-compass-c73767d806", FILES = ["./", "app.js", "astro.js", "data.json", "geometry.js", "icon-192.png", "icon-512.png", "icon-maskable.png", "index.html", "lessons.js", "manifest.webmanifest", "orient.js", "render.js", "sky_core.js", "sky_ephemeris.js", "THIRD-PARTY-LICENSE.txt"];
self.addEventListener("install", (e) => e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES.map((f) => new Request(f, { cache: "reload" })))).then(() => self.skipWaiting())));
self.addEventListener("activate", (e) => e.waitUntil(caches.keys().then((k) => Promise.all(k.filter((n) => n.startsWith("sky-compass-") && n !== CACHE).map((n) => caches.delete(n)))).then(() => self.clients.claim())));
self.addEventListener("fetch", (e) => {
  if (e.request.method !== "GET" || !e.request.url.startsWith(self.registration.scope)) return;
  e.respondWith(caches.match(e.request, { ignoreSearch: true }).then((r) => r || fetch(e.request)));
});
