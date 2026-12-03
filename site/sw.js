/* Service worker: повторный визит открывается мгновенно, в том числе без сети.
   Страницы и файлы отдаются из кэша, а в фоне обновляются («stale-while-revalidate»): новая версия сайта появляется со следующего захода.
   Видео, запросы к воркерам и чужие адреса не кэшируются. Список ниже меняйте вместе с версией V. */
const V = 'mw-v27';
const CORE = ['./', 'en/', 'manifest.webmanifest', 'fonts/Jost-lat.woff2', 'fonts/Jost-cyr.woff2', 'img/icon-192.png', 'img/bg/manifest.json', '404.html'];
const MAX = 80;

self.addEventListener('install', e => {
  e.waitUntil(caches.open(V).then(c => Promise.all(CORE.map(u => c.add(u).catch(() => {})))).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith('mw-') && k !== V).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});

// у страниц ключ без ?query: рекламные ссылки с utm открываются из того же кэша
const keyOf = req => {
  const u = new URL(req.url);
  if (req.mode === 'navigate') { u.search = ''; u.hash = ''; return u.href; }
  return req;
};

async function trim(c) {
  const ks = await c.keys();
  for (let i = 0; i < ks.length - MAX; i++) await c.delete(ks[i]);
}

self.addEventListener('fetch', e => {
  const r = e.request, u = new URL(r.url);
  if (r.method !== 'GET' || u.origin !== location.origin || r.headers.has('range') || /\.mp4$/i.test(u.pathname) || u.pathname.endsWith('/sw.js')) return;
  e.respondWith((async () => {
    const c = await caches.open(V), key = keyOf(r), hit = await c.match(key);
    // страницы (HTML) — сначала сеть (3 с), потом кэш: исправления доходят до посетителя сразу, а не со второго захода; без сети откроется кэш
    if (r.mode === 'navigate' && hit) {
      try {
        const res = await Promise.race([fetch(r), new Promise((_, rej) => setTimeout(() => rej(new Error('slow')), 3000))]);
        if (res && res.status === 200 && res.type === 'basic') { e.waitUntil(c.put(key, res.clone()).then(() => trim(c)).catch(() => {})); return res; }
      } catch (err) { /* нет сети или медленно — отдаём кэш */ }
      return hit;
    }
    const net = fetch(r).then(res => {
      if (res && res.status === 200 && res.type === 'basic') { c.put(key, res.clone()).then(() => trim(c)).catch(() => {}); }
      return res;
    }).catch(() => null);
    if (hit) { e.waitUntil(net); return hit; }
    const res = await net;
    if (res) return res;
    if (r.mode === 'navigate') {
      const home = await c.match('./');
      if (home) return home;
    }
    return new Response('Нет сети. Откройте сайт ещё раз, когда связь появится. / Offline.', {status: 503, headers: {'Content-Type': 'text/plain; charset=utf-8'}});
  })());
});
