// This device's past saves (History) stay capped at the newest 40, and
// pruning reads only their keys (2026-12-22): every save used to load all 40
// whole copies of the data back just to count them.
const { chromium, BASE } = require("./harness");
let pass = 0, fail = 0;
const check = (n, ok, extra) => { ok ? pass++ : fail++; console.log((ok ? "  ok   - " : "  FAIL - ") + n + (ok || extra === undefined ? "" : "  [" + JSON.stringify(extra) + "]")); };

const SEED = {
  categories: [{ id: "g", name: "Games", color: "#5b8cff" }],
  entries: [], backlog: [], notes: [], todos: [], todoCategories: [], projects: [],
  financeEntries: [], recurringExpenses: [], financeCategories: [], settings: {},
};

(async () => {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ serviceWorkers: "block" });
  const page = await ctx.newPage();
  const errs = [];
  page.on("pageerror", (e) => errs.push("pageerror: " + e.message));
  await page.goto(BASE + "/", { waitUntil: "networkidle" });
  await page.evaluate((s) => localStorage.setItem("lifelog-cache-v1", JSON.stringify(s)), SEED);
  await page.reload({ waitUntil: "load" });
  await page.waitForTimeout(300);

  const r = await page.evaluate(async (seed) => {
    const S = window.LifeLogStorage;
    // Count how often a whole history store is read back while saving.
    let reads = 0;
    const getAll = IDBObjectStore.prototype.getAll;
    IDBObjectStore.prototype.getAll = function (...a) { if (/history/i.test(this.name)) reads++; return getAll.apply(this, a); };
    const titles = [];
    for (let i = 0; i < 45; i++) {
      const doc = structuredClone(seed);
      doc.entries = [{ id: "e" + i, title: "Save " + i, year: 2026, month: 1, category: "g" }];
      titles.push("Save " + i);
      await S.save(doc);
      await new Promise((d) => setTimeout(d, 2)); // distinct save times
    }
    IDBObjectStore.prototype.getAll = getAll;
    const all = await S.listLocalHistory();
    return { reads, n: all.length, newest: all[0].snapshot.entries[0].title, oldest: all[all.length - 1].snapshot.entries[0].title };
  }, SEED);

  check("History keeps the newest 40 saves", r.n === 40, r);
  check("the newest save is first", r.newest === "Save 44", r);
  check("the five oldest went", r.oldest === "Save 5", r);
  check("saving never reads the whole history back", r.reads === 0, r);
  check("no page errors", errs.length === 0, errs);

  await browser.close();
  console.log(`\n${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})();
