/* Finanzas familiares: guarda la app en el móvil para que abra sin conexión.
   Solo guarda la propia app (no los datos, que están en OneDrive y en el dispositivo). */
const VERSION = '2026.12.30.10';
const CACHE = 'finanzas-' + VERSION;
const SHELL = ['./', './manifest.webmanifest', './icon-192.png', './icon-512.png'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL)));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith('finanzas-') && k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('message', e => { if (e.data === 'SKIP_WAITING') self.skipWaiting(); });

self.addEventListener('fetch', e => {
  const req = e.request; const url = new URL(req.url);
  if (req.method !== 'GET' || url.origin !== location.origin || url.pathname.endsWith('/fondos-precios.json')) return;   // OneDrive y Microsoft van siempre directos
  if (req.mode === 'navigate') {
    // la página: primero la red (para tener la última versión); sin conexión, la guardada
    e.respondWith((async () => {
      try {
        const ctl = new AbortController(); const t = setTimeout(() => ctl.abort(), 5000);
        const res = await fetch(req, { signal: ctl.signal, cache: 'no-store' }); clearTimeout(t);
        if (res.ok) { const c = await caches.open(CACHE); c.put('./', res.clone()); }
        return res;
      } catch (err) { return (await caches.match('./')) || Response.error(); }
    })());
    return;
  }
  e.respondWith(caches.match(req).then(r => r || fetch(req).then(res => { if (res.ok) caches.open(CACHE).then(c => c.put(req, res.clone())); return res; })));
});
