const CACHE_NAME = "zyro-play-v12";

const FILES_TO_CACHE = [
  "/",
  "/index.html",
  "/manifest.json",
  "/zyro-z-logo.png",
  "/zyro-z-logo-192.png",
  "/cobra_logo.png",
  "/reels-clapperboard.svg"
];

self.addEventListener("install", function (event) {
  event.waitUntil(
    caches.open(CACHE_NAME).then(function (cache) {
      return Promise.allSettled(
        FILES_TO_CACHE.map(function (url) {
          return cache.add(url);
        })
      );
    })
  );

  self.skipWaiting();
});

self.addEventListener("activate", function (event) {
  event.waitUntil(
    caches.keys().then(function (cacheNames) {
      return Promise.all(
        cacheNames
          .filter(function (name) {
            return name !== CACHE_NAME;
          })
          .map(function (name) {
            return caches.delete(name);
          })
      );
    })
  );

  self.clients.claim();
});

self.addEventListener("fetch", function (event) {
  const request = event.request;

  // HTML / page navigation requests: ALWAYS try the network first,
  // so every visitor gets the latest deployed version. Only fall
  // back to the cached copy if there's no internet connection.
  if (request.mode === "navigate" || request.destination === "document") {
    event.respondWith(
      fetch(request)
        .then(function (networkResponse) {
          caches.open(CACHE_NAME).then(function (cache) {
            cache.put(request, networkResponse.clone());
          });
          return networkResponse;
        })
        .catch(function () {
          return caches.match(request).then(function (cachedResponse) {
            return cachedResponse || caches.match("/index.html");
          });
        })
    );
    return;
  }

  // Everything else (images, manifest, etc.): cache-first is fine,
  // these don't change often and this keeps the site fast/offline-ready.
  event.respondWith(
    caches.match(request).then(function (cachedResponse) {
      return cachedResponse || fetch(request).catch(function () {
        return new Response("", { status: 408, headers: { "Content-Type": "text/plain" } });
      });
    })
  );
});
