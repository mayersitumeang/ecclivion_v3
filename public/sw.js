/* Ecclivion — service worker
   Menyimpan kerangka aplikasi (HTML, JS, CSS, gambar, pustaka) di cache agar halaman
   login dan Mode Offline tetap dapat dibuka ketika server tidak dapat dihubungi.
   Data (/api/*) TIDAK PERNAH di-cache. Saat online, berkas selalu diambil dari server
   lebih dulu sehingga pembaruan aplikasi langsung terpakai. */
const CACHE = 'ecclivion-shell-v1';
const EXTRA = ['./', 'index.html', 'assets/logo.png', 'assets/logo-icon.png'];
const FONT_HOSTS = ['fonts.googleapis.com', 'fonts.gstatic.com'];

self.addEventListener('install', e => {
  e.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    let urls = [];
    try {
      const html = await (await fetch('index.html', { cache: 'no-store' })).text();
      urls = [...html.matchAll(/(?:src|href)="([^"#]+)"/g)].map(m => m[1]).filter(u => !/^(https?:)?\/\//.test(u));
    } catch (_) { }
    await Promise.all([...new Set([...EXTRA, ...urls])].map(u => cache.add(u).catch(() => { })));
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', e => {
  e.waitUntil((async () => {
    for (const k of await caches.keys()) if (k !== CACHE) await caches.delete(k);
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin === location.origin) {
    if (url.pathname.startsWith('/api/')) return;            // data selalu langsung ke server
    e.respondWith((async () => {
      try {
        const res = await fetch(req);
        if (res.ok) (await caches.open(CACHE)).put(req, res.clone());
        return res;
      } catch (_) {
        return (await caches.match(req, { ignoreSearch: req.mode === 'navigate' }))
          || (req.mode === 'navigate' ? caches.match('index.html') : Response.error());
      }
    })());
  } else if (FONT_HOSTS.includes(url.hostname)) {
    e.respondWith((async () => {
      const hit = await caches.match(req);
      if (hit) return hit;
      const res = await fetch(req);
      (await caches.open(CACHE)).put(req, res.clone());
      return res;
    })());
  }
});
