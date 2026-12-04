// The Backlog's Pick sheet (0.296.0, reworked 2026-12): Card and Wheel
// tabs, and a title you pass on comes up less (pickPasses on the item).
const { chromium, BASE } = require("./harness");
let pass = 0, fail = 0;
const check = (n, ok, extra) => { ok ? pass++ : fail++; console.log((ok ? "  ok   - " : "  FAIL - ") + n + (ok || extra === undefined ? "" : "  [" + JSON.stringify(extra) + "]")); };

const SEED = {
  categories: [
    { id: "games", name: "Games", color: "#5b8cff" },
    { id: "chores", name: "Chores", color: "#e2554b", showBought: false },
  ],
  backlog: [
    { id: "g1", title: "Starred Bought", category: "Games", priority: 1, bought: true, length: "4 hrs", createdAt: "2026-01-01T00:00:00.000Z" },
    { id: "g2", title: "Starred Only", category: "Games", priority: 1, length: "40 hrs", createdAt: "2026-01-02T00:00:00.000Z" },
    { id: "g3", title: "Plain Game", category: "Games", createdAt: "2026-01-03T00:00:00.000Z" },
    { id: "g4", title: "Dropped Game", category: "Games", dropped: true, createdAt: "2026-01-04T00:00:00.000Z" },
    { id: "c1", title: "Plain Chore", category: "Chores", createdAt: "2026-01-05T00:00:00.000Z" },
  ],
  entries: [], notes: [], todos: [], financeEntries: [], recurringExpenses: [],
  projects: [], todoCategories: [], financeCategories: [], settings: {},
};

const title = (page) => page.evaluate(() => document.querySelector("#pickModalTitle").firstChild.textContent.trim());
const countText = (page) => page.evaluate(() => (document.querySelector("#pickCount").firstChild || {}).textContent || "");
const chip = (page, text) => page.click(`#pickCats .pick-cat:has-text("${text}")`);

(async () => {
  const b = await chromium.launch();
  const errs = [];
  const ctx = await b.newContext({ viewport: { width: 400, height: 900 }, reducedMotion: "reduce" });
  const page = await ctx.newPage();
  page.on("pageerror", (e) => errs.push("pageerror: " + e.message));
  page.on("console", (m) => { if (m.type() === "error" && !/404|Failed to load resource/.test(m.text())) errs.push("console: " + m.text()); });
  await page.goto(BASE + "/", { waitUntil: "networkidle" });
  await page.evaluate((seed) => {
    localStorage.setItem("lifelog-ui-v1", JSON.stringify({ view: "backlog", backlogMode: "entries" }));
    localStorage.setItem("lifelog-cache-v1", JSON.stringify(seed));
    localStorage.removeItem("lifelog-pick-prefs-v1");
  }, SEED);
  await page.reload({ waitUntil: "networkidle" });
  await page.waitForSelector(".backlog-section");

  check("one Pick button in the bar", (await page.$$(".dsc-bar-right .pick-open-btn")).length === 1
    && !(await page.$('.dsc-bar-right .btn:has-text("Spin")')));
  await page.click(".pick-open-btn"); await page.waitForTimeout(300);
  check("opens on Backlog with a pick on the card", await page.isVisible("#pickCard") && !!(await title(page)));
  check("dropped titles aren't in the draw", (await countText(page)) === "4 titles");

  const seen = new Set();
  for (let i = 0; i < 4; i++) { seen.add(await title(page)); await page.click("#pickRerollBtn"); await page.waitForTimeout(50); }
  check("Again goes through everything before repeating", seen.size === 4, [...seen]);

  await chip(page, "Starred"); await page.waitForTimeout(100);
  check("Starred narrows the draw", (await countText(page)) === "2 titles");
  await chip(page, "Starred");
  await chip(page, "Bought"); await page.waitForTimeout(100);
  check("Bought lets through a category without Bought", (await countText(page)) === "2 titles");
  await chip(page, "Bought");
  await chip(page, "Short"); await page.waitForTimeout(100);
  check("Short keeps only the short ones", (await countText(page)) === "1 title");
  await chip(page, "Long"); await page.waitForTimeout(100);
  check("length chips stack as either, unknown lengths out", (await countText(page)) === "2 titles");
  await chip(page, "Short"); await chip(page, "Long");
  await chip(page, "Games"); await chip(page, "Chores"); await page.waitForTimeout(100);
  check("no category on says so", (await page.textContent("#pickModalTitle")).includes("Nothing to pick from") && await page.isDisabled("#pickOpenBtn"));
  await chip(page, "Games"); await page.waitForTimeout(100);

  const cached = (id) => page.evaluate(async (id) => (await window.LifeLogStorage.cachedCopy()).backlog.find((x) => x.id === id), id);
  const IDS = { "Starred Bought": "g1", "Starred Only": "g2", "Plain Game": "g3", "Plain Chore": "c1" };
  const shownId = async () => IDS[await title(page)];
  // The four Agains above were passes on the four titles they showed.
  const passedId = await shownId();
  const before = ((await cached(passedId)).pickPasses || []).length;
  await page.click("#pickRerollBtn"); await page.waitForTimeout(400);
  const passed = await cached(passedId);
  check("Again is a pass on the title that was showing", (passed.pickPasses || []).length === before + 1, [before, passed]);
  check("the count says how many in scope were passed on", /3 passed on/.test(await page.textContent("#pickCount")), await page.textContent("#pickCount"));
  for (let i = 0; i < 6 && (await shownId()) !== passedId; i++) {
    await page.keyboard.press("Escape"); await page.waitForTimeout(200);
    await page.click(".pick-open-btn"); await page.waitForTimeout(300);
  }
  check("the card says it was passed on, with Reset", (await shownId()) === passedId && await page.isVisible("#pickPasses")
    && /Passed on \d+ time/.test(await page.textContent("#pickPasses")));
  await page.click(".pick-passes-reset"); await page.waitForTimeout(300);
  check("Reset clears the passes", !(await cached(passedId)).pickPasses && await page.isHidden("#pickPasses"));

  await page.click('.pick-source [data-pick="wheel"]'); await page.waitForTimeout(300);
  check("the Wheel tab puts the titles on a wheel", await page.isVisible("#wheelCanvas") && await page.isHidden("#pickCard") && await page.isHidden("#pickRerollBtn"));
  check("no odds list on a phone", await page.isHidden("#pickOdds"));
  await page.click("#wheelSpinBtn"); await page.waitForTimeout(500);
  check("where it lands shows under the wheel, which stays up", await page.isVisible("#pickCard") && await page.isVisible("#pickWheel") && !!(await title(page)));
  const landed = await shownId();
  const weightOf = (id) => page.evaluate((id) => window.LifeLogWheel.segments().find((s) => s.data.id === id).weight, id);
  const weightBefore = await weightOf(landed);
  await page.click("#wheelSpinBtn"); await page.waitForTimeout(500);
  const weightAfter = await weightOf(landed);
  check("Again on the hub passes on where it landed and thins its slice", weightAfter < weightBefore && ((await cached(landed)).pickPasses || []).length >= 1, [weightBefore, weightAfter]);

  const picked = await shownId();
  await page.click("#pickStartBtn"); await page.waitForTimeout(400);
  const started = await cached(picked);
  check("Start moves the pick to In progress and clears its passes", await page.isHidden("#pickModal") && /^\d{4}-\d{2}-\d{2}$/.test(started.startedAt || "") && !started.pickPasses, started);

  await page.click(".pick-open-btn"); await page.waitForTimeout(300);
  check("the Wheel tab is remembered", await page.isVisible("#wheelCanvas"));
  check("My list is gone", !(await page.$('.pick-source [data-pick="own"]')) && !(await page.$("#wheelEdit")));
  await page.keyboard.press("Escape"); await page.waitForTimeout(300);

  // A computer: the odds beside the wheel, then the card in their place.
  await page.setViewportSize({ width: 1280, height: 860 }); await page.waitForTimeout(300);
  await page.click(".pick-open-btn"); await page.waitForTimeout(400);
  check("a computer lists the odds beside the wheel", await page.isVisible("#pickOdds") && (await page.$$(".pick-odds-row")).length >= 2);
  await page.click("#wheelSpinBtn"); await page.waitForTimeout(500);
  const wb = await page.locator(".wheel-stage").boundingBox(), cb = await page.locator("#pickModalTitle").boundingBox();
  check("and the pick lands beside the wheel", await page.isHidden("#pickOdds") && cb.x > wb.x + wb.width && cb.y < wb.y + wb.height, [wb, cb]);
  await page.keyboard.press("Escape"); await page.waitForTimeout(300);

  check("no console errors", errs.length === 0, errs);
  await b.close();
  console.log(`\n${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})();
