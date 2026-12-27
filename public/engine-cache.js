/*
 * Keeps the files of the engine in this browser once they have been
 * downloaded, so a game can be analysed without the network: the two of the
 * light edition, and the two of the complete one when the page has put them
 * here (`src/engine/full.svelte.ts`). It answers for those files and nothing
 * else: every other request goes on as if this were not here. It never
 * downloads anything by itself.
 */
const CACHE = 'scacchi-engine-19-lite';
const FILE = /\/engine\/stockfish-19-(lite-)?single\.(js|wasm)$/;

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (event) => event.waitUntil(self.clients.claim()));
self.addEventListener('fetch', (event) => {
  const url = new URL(event.request.url);
  if (event.request.method !== 'GET' || url.origin !== self.location.origin || !FILE.test(url.pathname)) return;
  // The page downloading the complete edition reads the answer itself, to show how far it is.
  if (url.searchParams.has('direct')) return;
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
