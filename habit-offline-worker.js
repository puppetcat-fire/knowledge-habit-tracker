/* global assetIntegrity, cacheName */
self.addEventListener("install", (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(cacheName);
    // Install a complete version together. A partial deployment must not replace the working shell.
    const requests = Object.entries(assetIntegrity).map(([url, integrity]) =>
      new Request(url, { credentials: "omit", cache: "reload", integrity }));
    await cache.addAll(requests);
  })());
});

self.addEventListener("activate", (event) => {
  event.waitUntil((async () => {
    const names = await caches.keys();
    await Promise.all(names.filter((name) => name.startsWith("kht-habit-shell-") && name !== cacheName)
      .map((name) => caches.delete(name)));
    await self.clients.claim();
  })());
});

self.addEventListener("fetch", (event) => {
  const url = new URL(event.request.url);
  if (event.request.method !== "GET" || url.origin !== self.location.origin ||
      !Object.hasOwn(assetIntegrity, url.pathname)) return;
  event.respondWith((async () => {
    const cache = await caches.open(cacheName);
    return await cache.match(url.pathname) || fetch(event.request);
  })());
});
