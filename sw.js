var CACHE = "gerechten-20261224-5";
var FILES = ["/", "/styles.css?v=2", "/app.css?v=20261224-5", "/config.js?v=2",
  "/lijst.js?v=20261224-5", "/app.js?v=20261224-5"];

self.addEventListener("install", function (event) {
  event.waitUntil(caches.open(CACHE).then(function (cache) {
    return cache.addAll(FILES.map(function (file) { return new Request(file, {cache:"reload"}); }));
  }).then(function () { return self.skipWaiting(); }));
});

self.addEventListener("activate", function (event) {
  event.waitUntil(caches.keys().then(function (keys) {
    return Promise.all(keys.filter(function (key) {
      return key.indexOf("gerechten-") === 0 && key !== CACHE;
    }).map(function (key) { return caches.delete(key); }));
  }).then(function () { return self.clients.claim(); }));
});

self.addEventListener("fetch", function (event) {
  var request = event.request, url = new URL(request.url);
  if (request.method !== "GET" || url.origin !== self.location.origin ||
      /^\/(privacy|voorwaarden)(\/|$)/.test(url.pathname)) return;
  var key = url.pathname === "/" || url.pathname === "/index.html" ? "/" : request;
  var controller = new AbortController();
  var timer = setTimeout(function () { controller.abort(); }, 3000);
  var response = fetch(request, {signal:controller.signal}).then(function (result) {
    if (!result.ok) throw new Error("Ongeldig antwoord");
    // Wacht op de hele inhoud: bij slecht bereik kan die na de headers blijven hangen.
    return result.clone().arrayBuffer().then(function () { return result; });
  }).finally(function () { clearTimeout(timer); });
  // De cache wordt alleen bij installatie gevuld, zodat HTML en scripts bij elkaar passen.
  event.respondWith(response.catch(function () {
    return caches.open(CACHE).then(function (cache) { return cache.match(key); })
      .then(function (cached) { return cached || Response.error(); });
  }));
});
