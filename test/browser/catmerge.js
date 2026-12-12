// Edit category → Merge into… (Dec 2026): a category's items move into
// another; ones already there under the same title are combined or kept.
const { chromium, BASE, tally } = require("./harness");
const { check, done } = tally();

const T = "2026-01-01T00:00:00.000Z";
const SEED = {
  categories: [{ id: "c1", name: "Game", color: "#6c8cff" }, { id: "c2", name: "Games", color: "#e2723b" }, { id: "c3", name: "Books", color: "#3be25a" }],
  entries: [],
  backlog: [
    { id: "a", title: "Outer Wilds", category: "Game", createdAt: T },
    { id: "b", title: "OUTER WILDS™", category: "Games", mediaSource: "steam", mediaId: "753640", summary: "A space mystery.", createdAt: T },
    { id: "c", title: "Tunic", category: "Games", createdAt: T },
  ],
  notes: [], noteCategories: [], financeCategories: [], financeEntries: [], recurringExpenses: [], projects: [], settings: {},
};

(async () => {
  const b = await chromium.launch();
  for (const [w, h] of [[1280, 860], [390, 844]]) {
    const page = await b.newPage({ viewport: { width: w, height: h } });
    const errs = [];
    page.on("pageerror", (e) => errs.push(e.message));
    await page.route("**/app-build.json", (r) => r.fulfill({ status: 200, contentType: "application/json", body: "{}" }));
    await page.goto(BASE + "/", { waitUntil: "networkidle" });
    await page.evaluate((seed) => { localStorage.setItem("lifelog-ui-v1", JSON.stringify({ view: "backlog" })); localStorage.setItem("lifelog-cache-v1", JSON.stringify(seed)); }, SEED);
    await page.reload({ waitUntil: "networkidle" });
    await page.waitForTimeout(300);

    await page.evaluate(() => window.LifeLogJournal.openCategoryModal(window.LifeLogStorage.cachedCopy().categories.find((c) => c.name === "Games")));
    await page.click("#mergeCatBtn");
    await page.waitForSelector("#catMergeModal:not([hidden])");
    check(`${w}: the sheet opens on the near-namesake`, (await page.inputValue("#catMergeTarget")) === "Game");
    check(`${w}: it says what moves`, /2 items move to “Game”, and “Games” goes/.test(await page.textContent("#catMergeSummary")), await page.textContent("#catMergeSummary"));
    check(`${w}: and names the duplicate`, (await page.isVisible("#catMergeDups")) && /OUTER WILDS/.test(await page.textContent("#catMergeDupsList")));
    await page.selectOption("#catMergeTarget", "Books");
    check(`${w}: another target has no duplicates`, await page.isHidden("#catMergeDups"));
    await page.selectOption("#catMergeTarget", "Game");
    await page.click("#confirmCatMergeBtn");
    await page.waitForTimeout(300);
    let d = await page.evaluate(() => window.LifeLogStorage.cachedCopy());
    const wilds = d.backlog.filter((x) => /outer wilds/i.test(x.title));
    check(`${w}: one Outer Wilds, the one already in Game, with the Steam link and blurb`,
      wilds.length === 1 && wilds[0].id === "a" && wilds[0].mediaId === "753640" && wilds[0].summary === "A space mystery.", wilds);
    check(`${w}: Tunic moved and Games is gone`, d.backlog.find((x) => x.id === "c").category === "Game" && !d.categories.some((c) => c.name === "Games"));
    await page.click(".toast button");
    await page.waitForTimeout(300);
    d = await page.evaluate(() => window.LifeLogStorage.cachedCopy());
    check(`${w}: Undo brings both back`, d.backlog.length === 3 && d.categories.some((c) => c.name === "Games"));
    check(`${w}: no page errors`, !errs.length, errs);
    await page.close();
  }
  await b.close();
  done();
})();
