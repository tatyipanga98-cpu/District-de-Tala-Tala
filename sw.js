/* Service worker : l'application s'ouvre sans Internet. Les données ne sont jamais mises en cache ici
   (elles sont gérées par l'application dans IndexedDB). */
var VERSION = "tt-hybrid-17-01";
var SHELL = ["./", "./index.html", "./styles.css", "./config.js", "./js/stats.js", "./js/chart.js", "./js/signature.js", "./js/theme.js","./js/pdf.js", "./js/schedule.js", "./js/loader.js", "./vendor/pdf-lib.min.js", "./js/api.js", "./js/store.js", "./js/ui.js", "./js/data.js", "./js/app.js", "./manifest.webmanifest", "./icons/icon-192.png", "./icons/icon-512.png", "./icons/icon-maskable-512.png", "./icons/apple-touch-icon.png", "./icons/logo.png", "./icons/logo-badge.png", "./v16.html", "./V17/prototype/workspace.html", "./V17/prototype/workspace.css", "./V17/prototype/v16-theme.css", "./V17/prototype/v16-operations-theme.css", "./V17/prototype/workspace.js", "./V17/prototype/commission.html", "./V17/prototype/commission.js", "./V17/prototype/admin.html", "./V17/prototype/admin.js", "./V17/prototype/styles.css", "./V17/prototype/operation.css", "./V17/prototype/admin.css", "./V17/prototype/assets/activites.svg", "./V17/prototype/assets/commissions.svg", "./V17/prototype/assets/communautes.svg", "./V17/prototype/assets/familles.svg", "./V17/prototype/assets/fideles.svg", "./V17/prototype/assets/hero-architecture.svg", "./V17/prototype/assets/offrandes.svg"];

self.addEventListener("install", function (e) {
  e.waitUntil(caches.open(VERSION).then(function (c) { return c.addAll(SHELL); }).then(function () { return self.skipWaiting(); }));
});
self.addEventListener("activate", function (e) {
  e.waitUntil(caches.keys().then(function (keys) {
    return Promise.all(keys.filter(function (k) { return k !== VERSION; }).map(function (k) { return caches.delete(k); }));
  }).then(function () { return self.clients.claim(); }));
});
self.addEventListener("fetch", function (e) {
  var req = e.request;
  if (req.method !== "GET") return;
  var url = new URL(req.url);
  if (url.origin !== self.location.origin) return; // Supabase et autres : jamais interceptés
  if (req.mode === "navigate") {
    e.respondWith(fetch(req).then(function (r) {
      if (r && r.ok) { var copy = r.clone(); caches.open(VERSION).then(function (c) { c.put(req, copy); }); } return r;
    }).catch(function () { return caches.match(req).then(function (hit) { return hit || caches.match("./index.html"); }); }));
    return;
  }
  e.respondWith(caches.match(req).then(function (hit) {
    var net = fetch(req).then(function (r) {
      if (r && r.ok) { var copy = r.clone(); caches.open(VERSION).then(function (c) { c.put(req, copy); }); }
      return r;
    }).catch(function () { return hit; });
    return hit || net;
  }));
});
self.addEventListener("message", function (e) { if (e.data && e.data.type === "SKIP_WAITING") self.skipWaiting(); });
