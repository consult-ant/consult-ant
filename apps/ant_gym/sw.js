// Lets Ant Gym open offline: serves the saved copy at once, then refreshes it in the background.
// When the refreshed page differs from the saved one, open copies of the app are told, and offer a reload.
const C = 'ant-gym-v1';
const SHELL = ['./', 'manifest.webmanifest', 'icon-192.png', 'icon-512.png',
  '../../back-button.css', '../../back-button.js', '../../info-button.css', '../../info-button.js'];
const FONTS = ['https://fonts.googleapis.com', 'https://fonts.gstatic.com'];
self.addEventListener('install', (e) => e.waitUntil(caches.open(C).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting())));
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));
async function refreshPage(c, saved, clientId) {
  // no-cache: ask the site whether the page has changed, rather than trusting the browser's own cache.
  const r = await fetch('./', { cache: 'no-cache' });
  if (!r.ok) return;
  const [was, now] = await Promise.all([saved.text(), r.clone().text()]);
  if (was === now) return;
  await c.put('./', r);
  if (clientId) await self.clients.get(clientId); // waits until the page being opened can receive messages
  for (const w of await self.clients.matchAll({ type: 'window' })) w.postMessage('new-version');
}
self.addEventListener('fetch', (e) => {
  const { origin } = new URL(e.request.url);
  // Everything else, such as analytics, goes to the network as usual.
  if (e.request.method !== 'GET' || (origin !== self.location.origin && !FONTS.includes(origin))) return;
  e.respondWith(caches.open(C).then(async (c) => {
    const page = e.request.mode === 'navigate', key = page ? './' : e.request, hit = await c.match(key);
    if (page && hit) { e.waitUntil(refreshPage(c, hit.clone(), e.resultingClientId).catch(() => {})); return hit; }
    const net = fetch(e.request).then((r) => { if (r.ok || r.type === 'opaque') c.put(key, r.clone()); return r; });
    if (hit) { e.waitUntil(net.catch(() => {})); return hit; }
    return net;
  }));
});
