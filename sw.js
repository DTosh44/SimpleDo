/* Cache only the app shell, never auth requests, tokens, backups or cloud data. */
const CACHE = 'simpledo-shell-v41';
const FILES = ['./', './apps/', './workspace.css?v=1', './index.html', './styles.css?v=33', './data.js?v=15', './completion.js?v=4', './config.js?v=10',
  './vendor/supabase.js', './capacity.js?v=13', './tags.js?v=15', './tag-ui.js?v=19', './calendar.js?v=13', './planning.js?v=13', './cloud.js?v=17', './app.js?v=28', './favicon.ico?v=3', './simpledo-icon-v3.svg', './snapshot.js?v=16', './capture.js?v=17', './capture-ui.js?v=15', './daily.js?v=17',
  './manifest.webmanifest', './icons/icon-192.png', './icons/icon-512.png', './icons/apple-touch-icon.png'];
self.addEventListener('install', event => {
  event.waitUntil(caches.open(CACHE).then(cache => cache.addAll(FILES)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', event => {
  event.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k.startsWith('simpledo-shell-') && k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', event => {
  const url = new URL(event.request.url);
  if (event.request.method !== 'GET' || url.origin !== self.location.origin) return;
  if (url.pathname.startsWith('/life/') || url.pathname.startsWith('/notes/')) return;
  const shell = new URL('./index.html', self.location).href;
  const known = FILES.map(file => new URL(file, self.location).href);
  if (event.request.mode !== 'navigate' && !known.includes(url.href)) return;
  event.respondWith(fetch(event.request).then(response => {
    // Auth callback URLs must never enter Cache Storage.
    if (response.ok && known.includes(url.href) && !url.hash) {
      const clone = response.clone();
      event.waitUntil(caches.open(CACHE).then(cache => cache.put(event.request, clone)));
    }
    return response;
  }).catch(() => caches.match(event.request).then(saved => saved || (event.request.mode === 'navigate' ? caches.match(shell) : Response.error()))));
});
