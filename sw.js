// Service worker: fa aprire l'app anche senza connessione.
// Cambia VERSIONE quando pubblichi una nuova versione dei file.
const VERSIONE = "chibekharim-v24";
const FILE = ["./", "index.html", "app.js?v=20", "firebase-config.js", "manifest.webmanifest",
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
  e.respondWith(fetch(req, nostro ? { cache: "no-cache" } : {}).then(r => {
    if (r.ok || r.type === "opaque") { const c = r.clone(); caches.open(VERSIONE).then(k => k.put(req, c)); }
    return r;
  }).catch(() => caches.match(req).then(r => r || caches.match("index.html"))));
});

// Notifiche push (inviate dalla funzione cloud tramite Firebase Cloud Messaging)
self.addEventListener("push", e => {
  let p = {};
  try { p = e.data ? e.data.json() : {}; } catch (_) { p = { body: e.data ? e.data.text() : "" }; }
  const d = p.data || p.notification || p;
  const title = d.title || "🛒 ChiBekharim?!";
  e.waitUntil(self.registration.showNotification(title, {
    body: d.body || "Ci sono aggiornamenti sulla lista della spesa.",
    icon: "icons/icon-192.png",
    badge: "icons/icon-192.png",
    tag: d.tag || "chibekharim-avviso",
    renotify: true,
    data: { url: self.registration.scope }
  }));
});
self.addEventListener("notificationclick", e => {
  e.notification.close();
  const url = (e.notification.data && e.notification.data.url) || self.registration.scope;
  e.waitUntil(clients.matchAll({ type: "window", includeUncontrolled: true }).then(list => {
    for (const c of list) if (c.url.startsWith(self.registration.scope) && "focus" in c) return c.focus();
    return clients.openWindow(url);
  }));
});
