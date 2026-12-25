// A device whose copy lost much of what was synced must not sync that as
// deletions: nothing goes up until you say which it is. And data a newer
// format wrote is neither merged nor written over.
const { chromium, BASE, forgetCopy } = require("./harness");
let pass = 0, fail = 0;
const check = (n, ok, extra) => { ok ? pass++ : fail++; console.log((ok ? "  ok   - " : "  FAIL - ") + n + (ok || extra === undefined ? "" : "  [" + JSON.stringify(extra) + "]")); };

const T = "2026-01-01T00:00:00.000Z";
const notes = (n) => Array.from({ length: n }, (_, i) => ({ id: "n" + i, text: "Note " + i, createdAt: T, updatedAt: T }));
const DATA = {
  version: 1, categories: [], entries: [], backlog: [], todos: [], todoCategories: [], projects: [],
  financeCategories: [], financeEntries: [], recurringExpenses: [], notes: notes(40),
  settings: { currency: "ILS" }, exportedAt: "2026-09-20T10:00:00.000Z",
};

// One file on GitHub that keeps what is PUT and refuses a stale sha.
const stub = () => {
  window.__puts = 0;
  const real = window.fetch.bind(window);
  window.fetch = async (url, opts) => {
    const u = String(url);
    if (!/api\.github\.com/.test(u)) return real(url, opts);
    const method = (opts && opts.method) || "GET";
    const json = (body, status) => new Response(JSON.stringify(body), { status: status || 200, headers: { "Content-Type": "application/json" } });
    const G = window.__gh;
    if (/\/contents\?ref=/.test(u)) return json([{ name: "lifelog.json", path: "lifelog.json", sha: G.sha, type: "file" }]);
    if (/\/contents\/lifelog\.json/.test(u) && method === "GET") return json({ content: btoa(unescape(encodeURIComponent(JSON.stringify(G.data)))), sha: G.sha });
    if (/\/contents\/lifelog\.json/.test(u) && method === "PUT") {
      const b = JSON.parse(opts.body);
      window.__tries = (window.__tries || 0) + 1;
      if (b.sha !== G.sha) return json({ message: "sha" }, b.sha ? 409 : 422);
      G.data = JSON.parse(decodeURIComponent(escape(atob(b.content))));
      G.sha = "put" + ++window.__puts;
      return json({ content: { sha: G.sha } });
    }
    if (/\/contents\//.test(u) && method === "PUT") return json({ content: { sha: "x" } });
    if (/\/contents\//.test(u)) return new Response("Not Found", { status: 404 });
    if (/\/commits/.test(u)) return json([]);
    return json({ login: "me", default_branch: "main" });
  };
};

(async () => {
  const b = await chromium.launch();
  const errs = [];
  // Synced once with all 40 notes, so the merge ancestor is in place.
  const open = async () => {
    const ctx = await b.newContext({ viewport: { width: 460, height: 900 } });
    const page = await ctx.newPage();
    page.on("pageerror", (e) => errs.push(e.message));
    await page.goto(BASE + "/", { waitUntil: "networkidle" });
    await forgetCopy(page);
    await page.evaluate((data) => {
      localStorage.clear();
      localStorage.setItem("lifelog-github-v1", JSON.stringify({ owner: "me", repo: "d", path: "lifelog.json", branch: "main", token: "ghp_test", sha: "old" }));
      localStorage.setItem("lifelog-cache-v1", JSON.stringify(data));
    }, DATA);
    await page.addInitScript(`(${stub.toString()})(); window.__gh = { sha: "abc123", data: ${JSON.stringify(DATA)} };`);
    await page.reload({ waitUntil: "networkidle" });
    await page.waitForFunction(() => { const x = LifeLogStorage.getSyncBase(); return x && x.notes.length === 40; });
    return page;
  };
  const state = (page) => page.evaluate(() => ({ gh: window.__gh.data.notes.length, puts: window.__puts, asked: !document.querySelector("#missingModal").hidden,
    here: LifeLogStorage.cachedCopy().notes.length, status: document.querySelector("#storageStatus").textContent, text: document.querySelector("#missingText").textContent }));
  // Another device saves; this one's live copy has lost its notes by then.
  const lose = (page, keep) => page.evaluate(async (keep) => {
    const d = LifeLogStorage.cachedCopy();
    d.notes = d.notes.slice(0, keep);
    d.exportedAt = "2026-09-21T10:00:00.000Z";
    LifeLogStorage._cache(d);
    await LifeLogStorage.copiesWritten();
  }, keep);
  // The page's own init script would put GitHub back as it was; so it stays
  // as DATA, which the emptied copy differs from by its date.
  const reopen = async (page) => { await page.reload({ waitUntil: "networkidle" }); await page.waitForTimeout(600); };

  let page = await open();
  await lose(page, 0);
  await reopen(page);
  let s = await state(page);
  check("an emptied copy stops the sync and asks", s.asked && /^40 /.test(s.text), s);
  check("nothing went to GitHub", s.puts === 0 && s.gh === 40, s);
  check("the status line says so", /Sync stopped/.test(s.status), s);
  if (process.env.SHOT) await page.screenshot({ path: process.env.SHOT });
  await page.keyboard.press("Escape");
  await page.click("#missingRestore");
  await page.waitForFunction(() => LifeLogStorage.cachedCopy().notes.length === 40, null, { timeout: 8000 }).catch(() => {});
  s = await state(page);
  check("Get them back brings all of them here", s.here === 40, s);
  check("and GitHub kept them", s.gh === 40, s);
  await reopen(page);
  s = await state(page);
  check("nothing is asked after that", !s.asked && s.here === 40, s);

  page = await open();
  await lose(page, 5);
  await reopen(page);
  await page.click("#missingLater");
  s = await state(page);
  check("Not now leaves GitHub as it was", !s.asked && s.gh === 40 && s.puts === 0, s);
  await reopen(page);
  await page.click("#missingDelete");
  await page.waitForFunction(() => window.__gh.data.notes.length === 5, null, { timeout: 8000 }).catch(() => {});
  s = await state(page);
  check("Delete everywhere sends it", s.gh === 5 && s.here === 5, s);
  await page.waitForTimeout(600);
  s = await state(page);
  check("and syncing goes on", !s.asked && !/stopped/.test(s.status), s);

  page = await open();
  await lose(page, 36);
  await reopen(page);
  s = await state(page);
  check("a few deleted here still sync as deleted", !s.asked && s.gh === 36, s);

  page = await open();
  await page.evaluate(() => { window.__gh.data = { ...window.__gh.data, version: 99, future: [1], appVersion: "9.0.0" }; window.__gh.sha = "newer"; });
  await page.evaluate(() => window.dispatchEvent(new Event("online")));
  await page.waitForTimeout(800);
  const newer = () => page.evaluate(() => ({ v: window.__gh.data.version, future: window.__gh.data.future, puts: window.__puts, status: document.querySelector("#storageStatus").textContent }));
  let f = await newer();
  check("data of a newer format stops the sync, and says to update", /Update LifeLog/.test(f.status) && f.puts === 0, f);
  await page.evaluate(() => document.querySelector('.tab[data-view="home"]').click());
  await page.waitForSelector("#homeScratchpad");
  await page.click("#homeScratchpad");
  await page.keyboard.type("written meanwhile");
  await page.evaluate(() => document.activeElement.blur());
  await page.waitForFunction(() => window.__tries, null, { timeout: 8000 }).catch(() => {});
  await page.waitForTimeout(400);
  f = await newer();
  check("an edit here doesn't go over it either", f.v === 99 && !!f.future && f.puts === 0, f);

  check("no page errors", errs.length === 0, errs);
  await b.close();
  console.log(`\n${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})();
