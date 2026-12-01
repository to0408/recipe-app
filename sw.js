// オフラインでも開けるようにするための仕組み(Service Worker)
// アプリのファイルをスマホに保存しておき、電波がなくてもそこから表示する。
// ファイルを変えたら VERSION の数字を1つ上げる(古い保存分が入れ替わる)。
const VERSION = 4;
const CACHE = `recipe-app-v${VERSION}`;

const FILES = [
  './',
  './index.html',
  './manifest.webmanifest',
  './css/style.css',
  './js/app.js',
  './js/backup.js',
  './js/db.js',
  './js/import.js',
  './js/judge.js',
  './js/photo.js',
  './js/search.js',
  './js/seed.js',
  './js/shopping.js',
  './js/util.js',
  './js/views/cook.js',
  './js/views/fridge.js',
  './js/views/ingredient-form.js',
  './js/views/recipe-detail.js',
  './js/views/recipe-form.js',
  './js/views/recipes.js',
  './js/views/settings.js',
  './js/views/shopping.js',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/icon-maskable-512.png',
  './icons/apple-touch-icon.png',
];

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(FILES)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith('recipe-app-') && k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

// 保存してあるものをすぐ返し、裏でネットから新しいものを取って保存し直す。
// (次に開いたときには新しい版になる)
self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== self.location.origin) return;
  event.respondWith((async () => {
    const cache = await caches.open(CACHE);
    const cached = await cache.match(req, { ignoreSearch: true });
    const fresh = fetch(req).then((res) => {
      if (res.ok) cache.put(req, res.clone());
      return res;
    }).catch(() => null);
    if (cached) {
      event.waitUntil(fresh);
      return cached;
    }
    return (await fresh) || (req.mode === 'navigate' ? cache.match('./index.html') : Response.error());
  })());
});
