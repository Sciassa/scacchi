/*
 * Keeps the two files of the engine in this browser once they have been
 * downloaded, so a game can be analysed without the network. It answers for
 * those two files and nothing else: every other request goes on as if this
 * were not here. It never downloads anything by itself.
 */
const CACHE = 'scacchi-engine-19-lite';
const FILE = /\/engine\/stockfish-19-lite-single\.(js|wasm)$/;

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (event) => event.waitUntil(self.clients.claim()));
self.addEventListener('fetch', (event) => {
  const url = new URL(event.request.url);
  if (event.request.method !== 'GET' || url.origin !== self.location.origin || !FILE.test(url.pathname)) return;
  event.respondWith(
    caches.open(CACHE).then(async (cache) => {
      const kept = await cache.match(url.pathname);
      if (kept) return kept;
      const answer = await fetch(event.request);
      if (answer.ok) await cache.put(url.pathname, answer.clone());
      return answer;
    }),
  );
});
