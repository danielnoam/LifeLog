// Covers at the size they're shown (2026-12-22). A cover row is 48px wide
// and a Covers tile about 150, but the art behind them is up to 600×900
// (Steam's), and the browser decodes every one at full size: on a long
// Backlog that was seconds of decoding a minute and hundreds of megabytes
// of graphics memory. Each cover is fetched once, drawn down to the width it
// needs and kept, here in memory and in Cache Storage for the next start.
//
// Nothing changes about where a cover comes from: the same URL the <img>
// would ask for, asked with fetch instead. A host that doesn't allow that
// (no CORS), an error, or a browser without the tools, and the cover is
// simply shown as before. Covers that aren't on the web (data:, blob:, this
// app's own pictures) are always shown as they are.
(function () {
  "use strict";
  // Twice the widest each kind is drawn, for sharp covers on a high-DPI
  // screen: a list row's cover is at most 48px, a tile or a sheet's ~160.
  const SMALL = 112, LARGE = 340;
  const CACHE = "lifelog-thumbs-v1";
  const MAX_AT_ONCE = 6;

  const ready = new Map();   // key → object URL
  const pending = new Map(); // key → Promise<object URL | null>
  const failed = new Set();  // src that can't be thumbed (CORS, error): shown as-is
  // Hosts that refused a fetch (no CORS, like SteamGridDB's), remembered
  // for a week so a later start doesn't ask again and fill the console
  // with the browser's CORS errors. A week, because being offline looks the
  // same from here and a host can change its mind.
  const NO_CORS_KEY = "lifelog-thumbs-nocors-v1", WEEK = 7 * 864e5;
  const noCors = (() => { try { return JSON.parse(localStorage.getItem(NO_CORS_KEY) || "{}") || {}; } catch (e) { return {}; } })();
  const hostOf = (src) => { try { return new URL(src).host; } catch (e) { return ""; } };
  const refuses = (src) => { const t = noCors[hostOf(src)]; return !!t && Date.now() - t < WEEK; };
  function markRefused(src) {
    if (navigator.onLine === false) return;
    noCors[hostOf(src)] = Date.now();
    try { localStorage.setItem(NO_CORS_KEY, JSON.stringify(noCors)); } catch (e) {}
  }
  const queue = [];
  let running = 0;

  const canThumb = typeof fetch === "function" && typeof createImageBitmap === "function"
    && typeof IntersectionObserver === "function" && typeof URL.createObjectURL === "function";
  const cacheOk = () => typeof caches !== "undefined" && window.isSecureContext;

  const keyOf = (src, w) => w + "|" + src;
  // Cache Storage wants a URL for a key; this one is never fetched.
  const cacheUrl = (key) => "https://thumbs.lifelog.invalid/" + encodeURIComponent(key);
  const eligible = (src) => /^https:\/\//i.test(src || "") && !src.startsWith(location.origin);

  function pump() {
    while (running < MAX_AT_ONCE && queue.length) {
      const job = queue.shift();
      running++;
      job().finally(() => { running--; pump(); });
    }
  }
  const later = (fn) => new Promise((resolve) => { queue.push(() => fn().then(resolve, () => resolve(null))); pump(); });

  async function fromCache(key) {
    if (!cacheOk()) return null;
    try {
      const c = await caches.open(CACHE);
      const hit = await c.match(cacheUrl(key));
      return hit ? await hit.blob() : null;
    } catch (e) { return null; }
  }
  async function toCache(key, blob) {
    if (!cacheOk()) return;
    try { await (await caches.open(CACHE)).put(cacheUrl(key), new Response(blob, { headers: { "Content-Type": blob.type } })); }
    catch (e) { /* full or unavailable: it's kept in memory for this session anyway */ }
  }

  async function make(src, w) {
    let res;
    try { res = await fetch(src, { mode: "cors", credentials: "omit" }); }
    catch (e) { markRefused(src); throw e; } // a refused fetch is a TypeError; an HTTP error isn't
    if (!res.ok) throw new Error("HTTP " + res.status);
    const blob = await res.blob();
    const bmp = await createImageBitmap(blob);
    // Already small enough: keep it as it came.
    if (bmp.width <= w * 1.2) { bmp.close && bmp.close(); return blob; }
    const h = Math.max(1, Math.round(bmp.height * (w / bmp.width)));
    const canvas = document.createElement("canvas");
    canvas.width = w; canvas.height = h;
    const g = canvas.getContext("2d");
    g.imageSmoothingQuality = "high";
    g.drawImage(bmp, 0, 0, w, h);
    bmp.close && bmp.close();
    const webp = await new Promise((r) => canvas.toBlob(r, "image/webp", 0.85));
    if (webp && webp.type === "image/webp") return webp;
    const jpeg = await new Promise((r) => canvas.toBlob(r, "image/jpeg", 0.85));
    if (!jpeg) throw new Error("couldn't redraw");
    return jpeg;
  }

  function get(src, w) {
    const key = keyOf(src, w);
    if (ready.has(key)) return Promise.resolve(ready.get(key));
    if (pending.has(key)) return pending.get(key);
    const p = (async () => {
      let blob = await fromCache(key);
      if (!blob) {
        blob = await later(() => make(src, w));
        if (!blob) { failed.add(src); return null; }
        toCache(key, blob);
      }
      const url = URL.createObjectURL(blob);
      ready.set(key, url);
      return url;
    })().catch(() => { failed.add(src); return null; }).finally(() => pending.delete(key));
    pending.set(key, p);
    return p;
  }

  // Starts a cover once it comes near the screen, like loading="lazy" would.
  const watched = new WeakMap(); // img → { src, w }
  const io = canThumb ? new IntersectionObserver((list) => {
    for (const e of list) {
      if (!e.isIntersecting) continue;
      const img = e.target;
      io.unobserve(img);
      const job = watched.get(img);
      if (!job) continue;
      watched.delete(img);
      get(job.src, job.w).then((url) => {
        if (img.dataset.thumbFor !== job.src) return; // given another cover since
        delete img.dataset.thumbFor;
        img.src = url || job.src;
      });
    }
  }, { rootMargin: "800px 0px 800px 0px" }) : null;

  // Gives `img` its cover: at once when the small one is already here, else
  // when it comes near the screen. `small` is a list row's cover.
  function fit(img, src, small) {
    const w = small ? SMALL : LARGE;
    if (!canThumb || !eligible(src) || failed.has(src) || refuses(src)) { img.src = src; return; }
    const url = ready.get(keyOf(src, w));
    if (url) { img.src = url; return; }
    img.dataset.thumbFor = src;
    watched.set(img, { src, w });
    io.observe(img);
  }

  // Settings' "erase this device" and the like: the kept covers go too.
  async function forget() {
    for (const url of ready.values()) URL.revokeObjectURL(url);
    ready.clear(); failed.clear();
    for (const k of Object.keys(noCors)) delete noCors[k];
    if (cacheOk()) { try { await caches.delete(CACHE); } catch (e) {} }
  }

  window.LifeLogThumbs = { fit, forget, _sizes: { SMALL, LARGE } };
})();
