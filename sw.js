// Service worker: precache the app shell (room packs are cached as you open them); serve audio saved with "Save offline" from cache,
// including HTTP Range requests (needed for seeking in <audio>).
const SHELL = "sr-shell-v3", AUDIO = "cka-audio-v1";
const FILES = ["./", "index.html", "css/app.css", "manifest.webmanifest", "icon.svg", "rooms/index.json", "rooms/room.schema.json", "rooms/concepts.json", "js/activities.js", "js/aisection.js", "js/color.js", "js/concepts.js", "js/conceptdata.js", "js/components/audio-player.js", "js/components/engage.js", "js/components/onboarding.js", "js/components/page.js", "js/components/resource-list.js", "js/components/speech.js", "js/components/timer.js", "js/components/voice.js", "js/exam.js", "js/figures.js", "js/firebase-config.js", "js/generator.js", "js/h5p.js", "js/learnwith.js", "js/lens.js", "js/llm.js", "js/main.js", "js/mastery.js", "js/merge.js", "js/nav.js", "js/path.js", "js/publisher.js", "js/review.js", "js/room.js", "js/rooms.js", "js/roomspec.js", "js/scenarios.js", "js/store.js", "js/sync.js", "js/util.js", "js/views/account.js", "js/views/cards.js", "js/views/cheats.js", "js/views/concepts.js", "js/views/learn.js", "js/views/listen.js", "js/views/members.js", "js/views/mock.js", "js/views/path.js", "js/views/progress.js", "js/views/quiz.js", "js/views/resources.js", "js/views/review.js", "js/views/rooms.js", "js/views/studio.js", "js/views/today.js"];

// Precache from the network, not the browser's HTTP cache (GitHub Pages lets browsers reuse files for 10 minutes).
self.addEventListener("install", e => { e.waitUntil(caches.open(SHELL).then(c => c.addAll(FILES.map(f => new Request(f, { cache: "reload" })))).then(() => self.skipWaiting())); });
self.addEventListener("activate", e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => /^(cka|sr)-shell/.test(k) && k !== SHELL).map(k => caches.delete(k)))).then(() => self.clients.claim())); });

async function ranged(req, res) {
  const range = req.headers.get("range"); if (!range) return res;
  const buf = await res.arrayBuffer(), m = /bytes=(\d+)-(\d*)/.exec(range);
  const start = +m[1], end = m[2] ? Math.min(+m[2], buf.byteLength - 1) : buf.byteLength - 1;
  return new Response(buf.slice(start, end + 1), { status: 206, headers: { "Content-Type": "audio/mpeg", "Content-Range": `bytes ${start}-${end}/${buf.byteLength}`, "Content-Length": String(end - start + 1), "Accept-Ranges": "bytes" } });
}

self.addEventListener("fetch", e => {
  const url = new URL(e.request.url);
  if (e.request.method !== "GET" || url.origin !== location.origin) return;
  if (url.pathname.includes("/audio/")) {
    e.respondWith(caches.open(AUDIO).then(c => c.match(e.request.url, { ignoreSearch: true }))
      .then(hit => hit ? ranged(e.request, hit) : fetch(e.request)));
    return;
  }
  // App shell: network first, revalidated so a new deploy shows at once (cheap 304s); cache fallback (offline).
  const req = e.request.mode === "navigate" ? e.request : new Request(e.request, { cache: "no-cache" });
  e.respondWith(fetch(req).then(res => { const copy = res.clone(); caches.open(SHELL).then(c => c.put(e.request, copy)); return res; })
    .catch(() => caches.match(e.request).then(r => r || caches.match("index.html"))));
});
