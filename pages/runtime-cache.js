// bundle.py supplies the SHA-256 hashes for this build's scientific assets.
const root = new URL("runtime/", self.registration.scope).href;
const cacheName = "guinea-drift-runtime";

self.addEventListener("install", (event) =>
  event.waitUntil(self.skipWaiting()),
);
self.addEventListener("activate", (event) =>
  event.waitUntil(self.clients.claim()),
);

async function matches(response, expected) {
  const bytes = await response.clone().arrayBuffer();
  const hash = await crypto.subtle.digest("SHA-256", bytes);
  return (
    Array.from(new Uint8Array(hash), (b) =>
      b.toString(16).padStart(2, "0"),
    ).join("") === expected
  );
}

async function load(request, digest) {
  let cache;
  try {
    cache = await caches.open(cacheName);
    const cached = await cache.match(request);
    if (cached && (await matches(cached, digest))) return cached;
  } catch {
    // Storage can be unavailable in a restricted browser.
  }
  const response = await fetch(request, { cache: "reload" });
  if (!response.ok) return response;
  if (!(await matches(response, digest))) return Response.error();
  if (cache) {
    try {
      await cache.put(request, response.clone());
    } catch {
      // Quota limits must not prevent the current simulation.
    }
  }
  return response;
}

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET" || !request.url.startsWith(root)) return;
  const name = request.url.slice(root.length);
  if (Object.hasOwn(digests, name))
    event.respondWith(load(request, digests[name]));
});
