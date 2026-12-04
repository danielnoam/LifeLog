// Shared plumbing for the browser suites.
//
// Playwright is not a dependency of this project — it is whatever the machine
// happens to have. The suites are worth keeping in the repo anyway: several
// of them exist because they caught a bug that no unit test could (a
// reconcile key collision, a CSS animation outranking a state class, a toast
// contradicting the status line next to it). Resolving it here rather than in
// fourteen files means one place to fix when a machine puts it somewhere new.
const path = require("path");

const CANDIDATES = [
  "playwright",
  "/opt/node22/lib/node_modules/playwright",
  "/usr/lib/node_modules/playwright",
  "/usr/local/lib/node_modules/playwright",
];

function loadPlaywright() {
  for (const id of CANDIDATES) {
    try { return require(id); } catch (e) { /* try the next one */ }
  }
  console.error(
    "\nPlaywright not found. These suites drive a real browser, so they need it:\n" +
    "  npm i -g playwright && npx playwright install chromium\n" +
    "Or set NODE_PATH to wherever it already lives. Looked in:\n  " +
    CANDIDATES.join("\n  ") + "\n"
  );
  process.exit(2);
}

const playwright = loadPlaywright();

// December and early January the app offers the year's recap over whatever
// is on screen (recap.js, maybeOfferRecap), which covers the page and turns
// every other suite's clicks into timeouts. Every context marks this year
// and last as seen before the app reads its settings, on every load, and
// keeps the mark through a suite's own write of the visual settings (an init
// script of its own, or a setItem before a reload). The mark is the string
// "harness" rather than true, so recap.js can turn it off and test the offer
// itself (dropHarnessRecapMark).
function markRecapSeen() {
  const KEY = "lifelog-visual-settings-v1";
  const y = new Date().getFullYear();
  const withMark = (raw) => {
    if (window.__noHarnessRecapMark) return raw;
    let v;
    try { v = JSON.parse(raw || "{}") || {}; } catch (e) { return raw; }
    if (typeof v !== "object" || Array.isArray(v)) return raw;
    const seen = { ...(v.recapSeen || {}) };
    for (const year of [y, y - 1]) if (!seen[year]) seen[year] = "harness";
    return JSON.stringify({ ...v, recapSeen: seen });
  };
  try {
    const set = Storage.prototype.setItem;
    Storage.prototype.setItem = function (k, val) {
      return set.call(this, k, this === window.localStorage && k === KEY ? withMark(String(val)) : val);
    };
    localStorage.setItem(KEY, localStorage.getItem(KEY) || "{}");
  } catch (e) { /* storage blocked: nothing to mark */ }
}
function dropHarnessRecapMark() {
  window.__noHarnessRecapMark = true;
  try {
    const KEY = "lifelog-visual-settings-v1";
    const v = JSON.parse(localStorage.getItem(KEY) || "null");
    if (!v || !v.recapSeen) return;
    for (const y of Object.keys(v.recapSeen)) if (v.recapSeen[y] === "harness") delete v.recapSeen[y];
    localStorage.setItem(KEY, JSON.stringify(v));
  } catch (e) { /* nothing to drop */ }
}
const chromium = Object.create(playwright.chromium);
chromium.launch = async (...args) => {
  const browser = await playwright.chromium.launch(...args);
  const newContext = browser.newContext.bind(browser);
  browser.newContext = async (...a) => {
    const ctx = await newContext(...a);
    await ctx.addInitScript(markRecapSeen);
    return ctx;
  };
  browser.newPage = async (...a) => {
    const ctx = await browser.newContext(...a);
    const page = await ctx.newPage();
    page.on("close", () => ctx.close().catch(() => {}));
    return page;
  };
  return browser;
};

// run-all.js serves the app and passes the port down. A suite run on its own
// falls back to the usual hand-started server.
const BASE = process.env.LIFELOG_URL || "http://localhost:5173";

// Every suite tallies the same way, so run-all can read the last line.
function tally() {
  let pass = 0, fail = 0;
  const check = (name, ok, extra) => {
    ok ? pass++ : fail++;
    console.log((ok ? "  ok   - " : "  FAIL - ") + name
      + (ok || extra === undefined ? "" : "  [" + JSON.stringify(extra) + "]"));
  };
  const done = (errs) => {
    console.log("\nerrors:", errs && errs.length ? errs : "none");
    console.log(`\n${pass} passed, ${fail} failed`);
    process.exitCode = fail || (errs && errs.length) ? 1 : 0;
  };
  return { check, done, counts: () => ({ pass, fail }) };
}

const seed = (name) => require(path.join(__dirname, "seeds", name));

// Saves are coalesced (0.180.0): an edit reaches the cache at once and
// GitHub once edits settle, so a suite that checks what was sent waits for
// the status line to stop saying "Saving…" rather than guessing a delay.
async function settled(page, timeout = 8000) {
  await page.waitForTimeout(50);
  await page.waitForFunction(() => !document.querySelector(".storage-status.syncing"), null, { timeout });
}

// This device's copy and the sync base live in IndexedDB (0.268.0), so a
// localStorage.clear() no longer forgets them. A suite that wants a device
// with no copy at all forgets them here too, before its reload.
const forgetCopy = (page) => page.evaluate(() => new Promise((resolve) => {
  const q = indexedDB.open("lifelog");
  q.onerror = () => resolve();
  q.onsuccess = () => {
    const db = q.result;
    if (!db.objectStoreNames.contains("handles")) { db.close(); resolve(); return; }
    const tx = db.transaction("handles", "readwrite");
    tx.objectStore("handles").delete("cache");
    tx.objectStore("handles").delete("syncBase");
    tx.oncomplete = tx.onerror = () => { db.close(); resolve(); };
  };
}));

module.exports = { chromium, BASE, tally, seed, settled, forgetCopy, dropHarnessRecapMark };
