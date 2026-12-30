const CACHE_NAME = "zyro-play-v13";

const FILES_TO_CACHE = [
  "/",
  "/index.html",
  "/manifest.json",
  "/zyro-z-logo.png",
  "/zyro-z-logo-192.png",
  "/zyro-ai-logo.png",
  "/cobra_logo.png",
  "/reels-clapperboard.svg",
  "/zyro-app-knowledge.json",
  "/zyro-editor.css",
  "/zyro-editor.js"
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
          .filter(function (name) { return name !== CACHE_NAME; })
          .map(function (name) { return caches.delete(name); })
      );
    })
  );
  self.clients.claim();
});

self.addEventListener("fetch", function (event) {
  const request = event.request;
  if (request.method !== "GET") return;

  let url;
  try {
    url = new URL(request.url);
  } catch (e) {
    return;
  }

  // Never cache backend API calls, streams, or third-party auth endpoints
  if (url.pathname.startsWith("/api/") || /googleapis\.com|firebaseio\.com|identitytoolkit|securetoken|groq\.com/i.test(url.hostname)) {
    return;
  }

  // HTML / page navigation: network-first so users get latest deploy, offline fallback to cached app shell
  if (request.mode === "navigate" || request.destination === "document") {
    event.respondWith(
      fetch(request)
        .then(function (networkResponse) {
          if (networkResponse && networkResponse.ok) {
            const copy = networkResponse.clone();
            caches.open(CACHE_NAME).then(function (cache) { cache.put(request, copy); });
          }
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

  // Static same-origin assets: stale-while-revalidate for fast offline-ready loads
  if (url.origin === self.location.origin) {
    event.respondWith(
      caches.match(request).then(function (cachedResponse) {
        const networkFetch = fetch(request)
          .then(function (networkResponse) {
            if (networkResponse && networkResponse.ok) {
              const copy = networkResponse.clone();
              caches.open(CACHE_NAME).then(function (cache) { cache.put(request, copy); });
            }
            return networkResponse;
          })
          .catch(function () {
            return cachedResponse || new Response("", { status: 408, headers: { "Content-Type": "text/plain" } });
          });
        return cachedResponse || networkFetch;
      })
    );
  }
});

// Background Push Notifications (FCM / Web Push compatible)
self.addEventListener("push", function (event) {
  let payload = {};
  try {
    payload = event.data ? event.data.json() : {};
  } catch (e) {
    payload = { notification: { title: "Zyro Play", body: event.data ? event.data.text() : "Nayi update aayi hai!" } };
  }
  const notif = payload.notification || payload.data || payload;
  const title = String(notif.title || "Zyro Play");
  const options = {
    body: String(notif.body || notif.message || "Naya message ya update aayi hai!"),
    icon: notif.icon || "/zyro-z-logo-192.png",
    badge: "/zyro-z-logo-192.png",
    data: {
      url: (notif.click_action || (payload.data && payload.data.url) || "/")
    }
  };
  event.waitUntil(self.registration.showNotification(title, options));
});

self.addEventListener("notificationclick", function (event) {
  event.notification.close();
  const targetUrl = (event.notification.data && event.notification.data.url) || "/";
  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then(function (clientList) {
      for (let i = 0; i < clientList.length; i++) {
        const client = clientList[i];
        if ("focus" in client) {
          return client.focus();
        }
      }
      if (self.clients.openWindow) {
        return self.clients.openWindow(targetUrl);
      }
      return undefined;
    })
  );
});
