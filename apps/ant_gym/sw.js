// Lets Ant Gym open offline: serves the saved copy at once, then refreshes it in the background.
const C = 'ant-gym-v1';
const SHELL = ['./', 'manifest.webmanifest', 'icon-192.png', 'icon-512.png',
  '../../back-button.css', '../../back-button.js', '../../info-button.css', '../../info-button.js'];
const FONTS = ['https://fonts.googleapis.com', 'https://fonts.gstatic.com'];
self.addEventListener('install', (e) => e.waitUntil(caches.open(C).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting())));
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', (e) => {
  const { origin } = new URL(e.request.url);
  // Everything else, such as analytics, goes to the network as usual.
  if (e.request.method !== 'GET' || (origin !== self.location.origin && !FONTS.includes(origin))) return;
  e.respondWith(caches.open(C).then(async (c) => {
    const key = e.request.mode === 'navigate' ? './' : e.request, hit = await c.match(key);
    const net = fetch(e.request).then((r) => { if (r.ok || r.type === 'opaque') c.put(key, r.clone()); return r; });
    if (hit) { e.waitUntil(net.catch(() => {})); return hit; }
    return net;
  }));
});
