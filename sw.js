// Prima la rete, poi l'ultima copia salvata: la pagina si apre anche senza connessione.
const CACHE = 'padel-v1';
const BASE = ['./', 'style.css', 'app.js', 'logic.js', 'store.js', 'punti.js', 'live.js', 'partite.json', 'manifest.webmanifest', 'icona.png'];
self.addEventListener('install', e => { e.waitUntil(caches.open(CACHE).then(c => c.addAll(BASE))); self.skipWaiting(); });
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin) return;
  const chiave = u.origin + u.pathname;
  e.respondWith((async () => {
    const c = await caches.open(CACHE);
    try {
      const r = await fetch(e.request);
      if (r.ok) await c.put(chiave, r.clone());
      return r;
    } catch (err) {
      const salvata = await c.match(chiave);
      if (salvata) return salvata;
      throw err;
    }
  })());
});
