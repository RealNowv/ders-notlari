// Ders Notlarım — PWA Service Worker (v1)
// Ağ öncelikli uygulama kabuğu + PDF.js çevrimdışı önbelleği.
// API (/api/*) ve Firebase/Google istekleri asla önbelleklenmez.
const SHELL_CACHE = 'dn-shell-v26';
const CDN_CACHE = 'dn-cdn-v1';

const SHELL_URLS = [
  '/',
  '/index.html',
  '/manifest.webmanifest',
  '/icon-192.png',
  '/icon-512.png',
  '/firebase-applet-config.json',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(SHELL_CACHE)
      .then((cache) => cache.addAll(SHELL_URLS).catch(() => {}))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(
        keys
          .filter((k) => k !== SHELL_CACHE && k !== CDN_CACHE)
          .map((k) => caches.delete(k)),
      ))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;

  const url = new URL(req.url);

  // API isteklerini ve Firebase/Google uç noktalarını asla önbellekleme
  if (url.pathname.startsWith('/api/')) return;
  if (
    url.hostname.endsWith('googleapis.com')
    || url.hostname.endsWith('firebaseio.com')
    || url.hostname.endsWith('firebaseapp.com')
    || url.hostname.endsWith('google.com')
    || url.hostname === 'www.gstatic.com'
  ) {
    return;
  }

  // PDF.js CDN dosyaları: önce önbellek, yoksa ağdan indirip sakla (çevrimdışı PDF açılışı için)
  if (url.hostname === 'cdn.jsdelivr.net' && url.pathname.includes('pdfjs-dist')) {
    event.respondWith(
      caches.open(CDN_CACHE).then(async (cache) => {
        const cached = await cache.match(req);
        if (cached) return cached;
        const resp = await fetch(req);
        if (resp && resp.ok) cache.put(req, resp.clone());
        return resp;
      }),
    );
    return;
  }

  // Aynı köken (uygulama kabuğu): önce ağ (en güncel ?v= sürümü hemen gelir), çevrimdışıysa önbellek
  if (url.origin === self.location.origin) {
    event.respondWith(
      fetch(req)
        .then((resp) => {
          if (resp && resp.ok && resp.type === 'basic') {
            const copy = resp.clone();
            const bareCopy = (url.search && (url.pathname === '/app.js' || url.pathname === '/style.css'))
              ? resp.clone()
              : null;
            caches.open(SHELL_CACHE).then((cache) => {
              cache.put(req, copy);
              if (bareCopy) cache.put(url.pathname, bareCopy);
            }).catch(() => {});
          }
          return resp;
        })
        .catch(async () => {
          const cache = await caches.open(SHELL_CACHE);
          const exact = await cache.match(req);
          if (exact) return exact;
          if (url.pathname === '/app.js' || url.pathname === '/style.css') {
            const bare = await cache.match(url.pathname);
            if (bare) return bare;
          }
          if (req.mode === 'navigate') {
            const shell = await cache.match('/index.html') || await cache.match('/');
            if (shell) return shell;
          }
          return new Response('Çevrimdışı', { status: 503, statusText: 'Offline' });
        }),
    );
  }
});
