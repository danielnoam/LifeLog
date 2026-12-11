// The + menu on a short screen (fix/add-menu-height). With every tab on it
// holds four groups at 44px a row on a phone, taller than the room between
// the + and the top bar; it grew up under the bar (z-index 40 over 35) and
// the Notebook's Note, Tasks and Quote were covered. It now stops under the
// bar, scrolls, and opens on the current tab's group.
const { chromium, BASE, forgetCopy } = require("./harness");
let pass = 0, fail = 0;
const check = (n, ok, extra) => { ok ? pass++ : fail++; console.log((ok ? "  ok   - " : "  FAIL - ") + n + (ok || extra === undefined ? "" : "  [" + JSON.stringify(extra) + "]")); };

const SEED = {
  categories: [{ id: "g", name: "Games", color: "#5b8cff" }],
  entries: [], backlog: [], todos: [], todoCategories: [], projects: [],
  notes: [{ id: "n1", text: "A note", createdAt: "2026-02-01T00:00:00.000Z", updatedAt: "2026-02-01T00:00:00.000Z" }],
  financeEntries: [], recurringExpenses: [], financeCategories: [],
  settings: { currency: "ILS" },
};

(async () => {
  const b = await chromium.launch();
  const errs = [];
  for (const [w, h, mobile] of [[412, 800, true], [360, 640, true], [1280, 800, false]]) {
    for (const lang of ["en", "he"]) {
      for (const view of ["notes", "finance"]) {
        const at = ` (${lang}, ${w}x${h}, ${view})`;
        const ctx = await b.newContext({ viewport: { width: w, height: h }, isMobile: mobile, hasTouch: mobile, serviceWorkers: "block" });
        const page = await ctx.newPage();
        page.on("pageerror", (e) => errs.push("pageerror: " + e.message));
        await page.goto(BASE + "/", { waitUntil: "networkidle" });
        await forgetCopy(page);
        await page.evaluate(({ seed, lang, view }) => {
          localStorage.clear();
          localStorage.setItem("lifelog.lang", lang);
          localStorage.setItem("lifelog-ui-v1", JSON.stringify({ view }));
          localStorage.setItem("lifelog-cache-v1", JSON.stringify(seed));
        }, { seed: SEED, lang, view });
        await page.reload({ waitUntil: "networkidle" });
        await page.waitForTimeout(500);
        await page.click("#addBtn");
        await page.waitForTimeout(300);
        const r = await page.evaluate((view) => {
          const menu = document.querySelector("#addMenu");
          const m = menu.getBoundingClientRect();
          const bar = document.querySelector(".topbar").getBoundingClientRect();
          const fab = document.querySelector("#addBtn").getBoundingClientRect();
          const group = menu.querySelector(`.add-group[data-view="${view}"]`);
          const first = group.querySelector("button:not([hidden])").getBoundingClientRect();
          return {
            top: m.top, barBottom: bar.bottom, bottom: m.bottom, fabTop: fab.top,
            groupShown: first.top >= m.top - 1 && first.bottom <= m.bottom + 1,
            minBtn: Math.min(...[...menu.querySelectorAll("button")].filter((x) => x.offsetParent).map((x) => x.getBoundingClientRect().height)),
          };
        }, view);
        check("the menu starts below the top bar" + at, r.top >= r.barBottom, r);
        check("the menu ends above the + button" + at, r.bottom <= r.fabTop, r);
        check("the current tab's first item is in view" + at, r.groupShown, r);
        if (mobile) check("rows stay 44px to tap" + at, r.minBtn >= 44 - 0.5, r);
        await ctx.close();
      }
    }
  }
  check("no page errors", errs.length === 0, errs);
  await b.close();
  console.log(`\n${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})();
