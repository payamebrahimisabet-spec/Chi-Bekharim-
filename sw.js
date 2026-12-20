// Service worker: fa aprire l'app anche senza connessione.
// Cambia VERSIONE quando pubblichi una nuova versione dei file.
const VERSIONE = "chibekharim-v1";
const FILE = ["./", "index.html", "app.js", "firebase-config.js", "manifest.webmanifest",
  "icons/icon-180.png", "icons/icon-192.png", "icons/icon-512.png"];

self.addEventListener("install", e => {
  e.waitUntil(caches.open(VERSIONE).then(c => c.addAll(FILE)).then(() => self.skipWaiting()));
});
self.addEventListener("activate", e => {
  e.waitUntil(caches.keys().then(k => Promise.all(k.filter(n => n !== VERSIONE).map(n => caches.delete(n))))
    .then(() => self.clients.claim()));
});
self.addEventListener("fetch", e => {
  const req = e.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  // Solo i file dell'app e le librerie Firebase/font; il traffico del database passa diretto
  const nostro = url.origin === location.origin;
  const libreria = url.hostname === "www.gstatic.com" || url.hostname.endsWith("fonts.googleapis.com") || url.hostname === "fonts.gstatic.com";
  if (!nostro && !libreria) return;
  // Rete prima (così vedi subito gli aggiornamenti), copia salvata se sei offline
  e.respondWith(fetch(req).then(r => {
    if (r.ok || r.type === "opaque") { const c = r.clone(); caches.open(VERSIONE).then(k => k.put(req, c)); }
    return r;
  }).catch(() => caches.match(req).then(r => r || caches.match("index.html"))));
});
