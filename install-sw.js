// Lets an installed game or app open offline. One copy serves them all: install-app.js registers it
// with the page's own folder as its scope, and each folder keeps its own cache.
// The site's files come from the network first, so nobody plays an old version while online;
// the saved copy is only used when the network can't be reached.
const CACHE = 'installed:' + self.registration.scope;
// Fonts and three.js. Their addresses name a fixed version, so a saved copy never goes stale.
const LIBRARIES = ['https://cdn.jsdelivr.net', 'https://fonts.googleapis.com', 'https://fonts.gstatic.com'];

// Font files vary by how they were requested, which would stop a copy saved by this worker from matching.
const MATCH = { ignoreVary: true };

const isLibrary = (url) => LIBRARIES.includes(url.origin);
const isSite = (url) => url.origin === self.location.origin;

// A page is saved without its query or "index.html", so every way of opening it finds the same copy.
function keyFor(request) {
  if (request.mode !== 'navigate') return request;
  const url = new URL(request.url);
  return url.origin + url.pathname.replace(/index\.html$/, '');
}

async function save(key, response) {
  if (response.status !== 200 && response.type !== 'opaque') return;
  try { await (await caches.open(CACHE)).put(key, response); } catch (e) { /* storage full: play on without it */ }
}

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (event) => event.waitUntil(self.clients.claim()));

self.addEventListener('fetch', (event) => {
  const request = event.request, url = new URL(request.url);
  // Everything else, such as analytics and the chat, goes to the network as usual.
  if (request.method !== 'GET' || request.headers.has('range') || !(isSite(url) || isLibrary(url))) return;
  const key = keyFor(request);
  const fromNetwork = async () => {
    const response = await fetch(request);
    event.waitUntil(save(key, response.clone()));
    return response;
  };
  event.respondWith((async () => {
    const saved = await (await caches.open(CACHE)).match(key, MATCH);
    // An opaque copy can't answer a request that needs CORS.
    const usable = saved && !(saved.type === 'opaque' && request.mode === 'cors') ? saved : null;
    if (isLibrary(url) && usable) return usable;
    try { return await fromNetwork(); } catch (error) { if (usable) return usable; throw error; }
  })());
});

// On a first visit the page loads before this worker is running, so it sends the addresses it has used.
self.addEventListener('message', (event) => {
  if (!event.data || !Array.isArray(event.data.save)) return;
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    const keep = async (address) => {
      const url = new URL(address);
      if (!(isSite(url) || isLibrary(url)) || await cache.match(address, MATCH)) return;
      try {
        const response = await fetch(address), copy = response.clone();
        await save(address, response);
        // Browsers don't tell the page which font files a Google Fonts stylesheet loaded, so find them here.
        // It lists every alphabet: only the Latin one is needed.
        if (url.hostname === 'fonts.googleapis.com' && copy.ok) {
          const fonts = (await copy.text()).matchAll(/\/\* latin \*\/[^}]*?url\(([^)]+)\)/g);
          await Promise.all([...new Set([...fonts].map((font) => font[1]))].map(keep));
        }
      } catch (e) { /* offline again: try next visit */ }
    };
    await Promise.all(event.data.save.map(keep));
  })());
});
