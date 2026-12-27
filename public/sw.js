// Guarda o aplicativo no aparelho para ele abrir sem sinal. Os dados ficam no localStorage.
const CACHE = 'carrinho-v1';

self.addEventListener('install', (e) => {
  e.waitUntil(
    (async () => {
      const cache = await caches.open(CACHE);
      const pagina = await fetch('/', { cache: 'reload' });
      const html = await pagina.clone().text();
      await cache.put('/', pagina);
      const arquivos = [...html.matchAll(/(?:src|href)="(\/assets\/[^"]+)"/g)].map((m) => m[1]);
      await cache.addAll([...arquivos, '/icone.svg', '/manifest.webmanifest']);
      await self.skipWaiting();
    })(),
  );
});

self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));

self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin || url.pathname.startsWith('/api/')) return;
  if (e.request.mode === 'navigate') {
    e.respondWith(
      fetch(e.request)
        .then(async (r) => {
          if (r.ok) await (await caches.open(CACHE)).put('/', r.clone());
          return r;
        })
        .catch(() => caches.match('/')),
    );
    return;
  }
  e.respondWith(
    caches.match(e.request).then(
      (guardado) =>
        guardado ??
        fetch(e.request).then(async (r) => {
          if (r.ok && url.pathname.startsWith('/assets/')) await (await caches.open(CACHE)).put(e.request, r.clone());
          return r;
        }),
    ),
  );
});
