const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");

test("Precache volgt de versies van index.html en laat andere sites en informatiepagina’s door", async () => {
  const html = fs.readFileSync("index.html", "utf8");
  const expected = ["/", ...Array.from(html.matchAll(/(?:href|src)="(\/[^"]+\.(?:css|js)\?v=[^"]+)"/g), m => m[1])];
  const handlers = {}, origin = "https://example.org";
  let files, skipped = false;
  vm.runInNewContext(fs.readFileSync("sw.js", "utf8"), {
    self:{location:{origin}, addEventListener:(name, fn) => handlers[name] = fn, skipWaiting:async () => { skipped = true; }},
    URL, caches:{open:async () => ({addAll:urls => { files = Array.from(urls, r => { assert.equal(r.cache, "reload"); return r.url; }); }})},
    Request:function (url, options) { this.url = url; this.cache = options.cache; }
  });
  let ready;
  handlers.install({waitUntil:p => { ready = p; }});
  await ready;
  assert.deepEqual(files.sort(), expected.sort());
  assert.ok(skipped);
  for (const url of [origin + "/privacy/", origin + "/voorwaarden/", "https://example.com/"]) {
    handlers.fetch({request:{method:"GET", url}});
  }
  handlers.fetch({request:{method:"POST", url:origin}});
});

test("Haperende inhoud valt na de time-out terug op de cache", async () => {
  const fs = require("node:fs"), path = require("node:path"), vm = require("node:vm");
  const handlers = {}, puts = []; let expire;
  const cache = { match: async () => "uit cache", put: async key => puts.push(key) };
  const context = {
    URL, Promise, Error, AbortController, clearTimeout() {}, Response: { error: () => "fout" },
    setTimeout(callback, ms) { require("node:assert").strictEqual(ms, 3000); expire = callback; },
    caches: { open: async () => cache },
    fetch: async (request, options) => ({ ok: true, clone: () => ({ arrayBuffer: () => new Promise((resolve, reject) => {
      options.signal.addEventListener("abort", () => reject(new Error("afgebroken")));
    }) }) }),
  };
  context.self = { location: { origin: "https://voorbeeld.test" }, addEventListener: (name, handler) => { handlers[name] = handler; } };
  vm.runInNewContext(fs.readFileSync(path.join(__dirname, "../sw.js"), "utf8"), context);
  let answer;
  handlers.fetch({ request: { method: "GET", url: "https://voorbeeld.test/" }, waitUntil() {}, respondWith(value) { answer = value; } });
  await new Promise(resolve => setImmediate(resolve));
  expire();
  require("node:assert").strictEqual(await answer, "uit cache");
  require("node:assert").deepStrictEqual(puts, []);
});
