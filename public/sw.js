// Flamingo service worker: makes the app installable and keeps the shell
// loading on a weak connection. Never caches API calls, so prices, stock and
// WhatsApp clicks are always live.
const CACHE = "flamingo-v3";
const OFFLINE_URL = "/";

self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(CACHE).then((c) => c.add(OFFLINE_URL)).catch(() => {}));
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  // Build files have a hash in their name, so they never change: cache first.
  if (url.pathname.startsWith("/_next/static/") || url.pathname.startsWith("/icons/") || url.pathname.startsWith("/fonts/")) {
    event.respondWith(
      caches.match(req).then(
        (hit) =>
          hit ||
          fetch(req).then((res) => {
            if (res.ok) {
              const copy = res.clone();
              caches.open(CACHE).then((c) => c.put(req, copy));
            }
            return res;
          }),
      ),
    );
    return;
  }

  // Pages: always try the network; fall back to the saved home page when offline.
  if (req.mode === "navigate") {
    event.respondWith(fetch(req).catch(() => caches.match(OFFLINE_URL)));
  }
});

// Phone notifications from FLA (e.g. "Kofi commented on your post").
self.addEventListener("push", (event) => {
  let data = {};
  try {
    data = event.data ? event.data.json() : {};
  } catch {
    data = { title: "Flamingo", body: event.data ? event.data.text() : "" };
  }
  const title = data.title || "Flamingo";
  const tasks = [
    self.registration.showNotification(title, {
      body: data.body || "",
      // The vendor's photo when there is one, otherwise the Flamingo icon.
      icon: data.icon || "/icons/icon-192.png",
      // Small white flamingo shown in the Android status bar.
      badge: "/icons/badge-96.png",
      // A post's photo, shown large on Android.
      image: data.image || undefined,
      vibrate: [120, 60, 120],
      timestamp: Date.now(),
      data: { url: data.url || "/" },
      tag: data.tag || undefined,
    }),
  ];
  // The red number on the app icon.
  if (typeof data.badge === "number" && self.navigator && "setAppBadge" in self.navigator) {
    tasks.push(data.badge > 0 ? self.navigator.setAppBadge(data.badge) : self.navigator.clearAppBadge());
  }
  event.waitUntil(Promise.all(tasks).catch(() => {}));
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const url = new URL((event.notification.data && event.notification.data.url) || "/", self.location.origin).href;
  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((wins) => {
      // Reuse an open Flamingo window and take it straight to the post. If it
      // can't be moved there, open the post in a new window instead.
      const win = wins.find((w) => "focus" in w);
      if (win) {
        return win
          .focus()
          .then((w) => (w || win).navigate(url))
          .catch(() => self.clients.openWindow(url));
      }
      return self.clients.openWindow(url);
    }),
  );
});
