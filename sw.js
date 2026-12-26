// LifeLog service worker — makes the app installable and usable offline.
//
// Strategy: stale-while-revalidate for this app's own files. A repeat launch
// paints instantly from cache, while a fresh copy is fetched in the background
// to serve the *next* launch. Freshness is preserved by the `?v=x.y.z` query
// on every <script>/<link> in index.html: a release bumps those, so changed
// assets are brand-new URLs that miss the cache and are fetched fresh, while
// the unversioned HTML shell propagates within one extra load. (This replaced
// a network-first strategy that made every launch wait on the network first.)
//
// Third-party API calls (GitHub, RAWG/TMDB/Steam/GG.deals/etc.) are never
// touched — intercepting those and falling back to index.html on failure
// previously turned a real network/CORS error into a fake 200 OK full of HTML,
// masking the actual failure from the app's own error handling.
const CACHE = "lifelog-v296";
// Note: lifelog.json is intentionally NOT precached — it isn't deployed (your
// data is private). The app fetches it at runtime with a graceful fallback.
const ASSETS = [
  "./", "./index.html",
  "./src/styles.css", "./src/keel/i18n.js", "./src/language.js", "./src/lang/he.js", "./src/keel/errlog.js", "./src/dates.js", "./src/datefield.js", "./src/keys.js", "./src/headless.js", "./src/keel/platform.js", "./src/keel/share.js", "./src/platform.js", "./src/keel/motion.js", "./src/keel/place.js", "./src/motion.js", "./src/desktop.js", "./src/keel/releases.js", "./src/keel/update.js", "./src/keel/phonebackup.js", "./src/keel/sw-preview.js", "./src/testbuilds.js", "./src/icons.js", "./src/select.js", "./src/jobs.js", "./src/app.js", "./src/reconcile.js", "./src/finance.js", "./src/settings.js", "./src/backlog.js", "./src/wheel.js", "./src/journal.js", "./src/notes.js", "./src/tags.js", "./src/tasks.js", "./src/markdown.js", "./src/images.js", "./src/thumbs.js", "./src/docimport.js", "./src/io.js", "./src/skips.js", "./src/sync.js", "./src/habits.js", "./src/recap.js", "./src/merge.js", "./src/storage.js", "./src/media.js", "./src/keel/qr.js", "./src/keel/setuplink.js", "./src/keel/lock.js", "./src/keel/github.js", "./src/keel/syncguard.js", "./src/widgets.js", "./src/share.js", "./src/search.js", "./src/letterboxd.js", "./src/stremio.js", "./src/keel/drive.js", "./src/drive.js", "./src/gcal.js", "./src/connections.js", "./src/hardcover.js", "./src/payments.js", "./src/reminders.js", "./src/alerts.js", "./src/boards.js", "./src/invest.js", "./src/waypage.js", "./src/trello.js", "./src/health.js", "./src/home.js", "./src/pin.js", "./src/vendor/rough.js", "./src/vendor/Virgil.woff2",
  "./manifest.json", "./icon.svg", "./icon-192.png", "./icon-512.png", "./apple-touch-icon.png", "./CHANGELOG.md",
];

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(ASSETS)).then(() => self.skipWaiting()));
});

self.addEventListener("activate", (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE && !k.startsWith(PREVIEW) && k !== "lifelog-thumbs-v1").map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

// A test build in the browser (0.299.0, from Waypage's 1.49.0): Settings →
// About → Test builds puts the picked build in the cache PREVIEW, and
// keel's sw-preview.js serves that commit's files while it's there
// (raw.githubusercontent.com, kept for offline), with a Back to the release
// bar (./?release). This file itself is never a preview's.
importScripts("src/keel/sw-preview.js");
const PREVIEW = "lifelog-preview";
const preview = self.KeelPreview.create(PREVIEW);

self.addEventListener("fetch", (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== "GET") return;            // writes pass straight through
  if (url.origin !== self.location.origin) return;   // never intercept third-party requests
  e.respondWith(preview.respond(e, fromRelease));
});

function fromRelease(e) {
  return (
    caches.open(CACHE).then((cache) =>
      cache.match(e.request).then((cached) => {
        // Revalidate in the background: update the cache for next time. A
        // failure here (offline) is fine — we still serve `cached` below.
        const fetching = fetch(e.request)
          .then((res) => { if (res && res.ok) cache.put(e.request, res.clone()); return res; })
          .catch(() => null);
        // Cache hit → instant response now, fresh copy lands for the next load.
        // Miss → wait on the network, then fall back: the unversioned precache
        // (ignoreSearch, so `app.js?v=…` still matches a precached `app.js`
        // when offline before its first fetch), and finally the app shell.
        return cached || fetching.then((res) =>
          res || caches.match(e.request, { ignoreSearch: true }).then((r) => r || caches.match("./index.html")));
      })
    )
  );
}
