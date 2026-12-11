// The Advanced foldout (Dec 2026): a pin per field, typing in a value pins
// it, unpinning puts the synced value back; and an in-progress item's sheet
// takes a start date, never one in the future.
const { chromium, BASE, tally, forgetCopy } = require("./harness");
const { check, done } = tally();

const pad = (n) => String(n).padStart(2, "0");
const day = (off) => { const d = new Date(); d.setDate(d.getDate() + off); return d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate()); };
const SEED = {
  categories: [{ id: "g", name: "Games", color: "#5b8cff" }, { id: "k", name: "Books", color: "#3fb27f" }],
  entries: [{ id: "e1", title: "Hollow Lantern", category: "Games", year: 2026, month: 11, day: 20, date: "2026-11", length: "24 hrs", createdAt: "2026-11-20T00:00:00.000Z" }],
  backlog: [{ id: "b1", title: "Copper Skies", category: "Games", startedAt: day(-12), length: "40 hrs", createdAt: "2026-06-01T00:00:00.000Z" },
    { id: "b2", title: "Ember Road", category: "Games", createdAt: "2026-06-01T00:00:00.000Z" }],
  accomplishments: {}, notes: [], habits: [], todos: [], todoCategories: [], projects: [],
  financeEntries: [], recurringExpenses: [], financeCategories: [], settings: { mediaCategorySources: { Games: "rawg", Books: "openlibrary" } },
};

(async () => {
  const b = await chromium.launch();
  const errs = [];
  for (const width of [390, 1280]) {
    const at = " (" + width + "px)";
    const page = await b.newPage({ viewport: { width, height: 900 } });
    page.on("pageerror", (e) => errs.push("pageerror: " + e.message));
    await page.route("https://api.github.com/**", (r) => r.fulfill({ status: 404, body: "{}" }));
    await page.goto(BASE + "/", { waitUntil: "networkidle" });
    await forgetCopy(page);
    await page.evaluate((s) => {
      localStorage.clear();
      localStorage.setItem("lifelog-cache-v1", JSON.stringify(s));
      localStorage.setItem("lifelog-ui-v1", JSON.stringify({ view: "timeline" }));
    }, SEED);
    await page.reload({ waitUntil: "networkidle" });
    await page.waitForTimeout(400);
    const item = (coll, id) => page.evaluate(([c, i]) => window.LifeLogStorage.cachedCopy()[c].find((x) => x.id === i), [coll, id]);
    const openEntry = () => page.evaluate(() => window.LifeLogJournal.openEntryModal(window.LifeLogStorage.cachedCopy().entries[0]));
    const openItem = (id) => page.evaluate((i) => window.LifeLogBacklog.openBacklogModal(window.LifeLogStorage.cachedCopy().backlog.find((x) => x.id === i)), id);
    const saveEntry = async () => { await page.click('#entryForm button[type="submit"]'); await page.waitForTimeout(400); };
    const saveItem = async () => { await page.click('#backlogForm button[type="submit"]'); await page.waitForTimeout(400); };

    // ---- typing pins, unpinning restores ----
    await openEntry();
    await page.waitForTimeout(200);
    await page.evaluate(() => { document.getElementById("fAdvanced").open = true; });
    check("an unpinned value shows what the sync found, and can be typed in" + at,
      await page.evaluate(() => { const i = document.getElementById("fOvrLengthValue"); return i.value === "24 hrs" && !i.disabled && !document.getElementById("fOvrLength").checked; }));
    await page.fill("#fOvrLengthValue", "30 hrs");
    check("typing in it pins it" + at, await page.evaluate(() => document.getElementById("fOvrLength").checked
      && document.getElementById("fOvrLength").closest(".ovr").classList.contains("is-pinned")));
    await saveEntry();
    let e = await item("entries", "e1");
    check("saved, it keeps the typed value, pinned" + at, e.length === "30 hrs" && e.overrides && e.overrides.length === true, e);
    await openEntry();
    await page.waitForTimeout(200);
    await page.evaluate(() => { document.getElementById("fAdvanced").open = true; });
    await page.click(".ovr:has(#fOvrLength) .ovr-pin");
    check("unpinning lets the field follow the sync again" + at, await page.evaluate(() => !document.getElementById("fOvrLength").checked));
    await saveEntry();
    e = await item("entries", "e1");
    check("and saved, nothing is pinned" + at, !e.overrides, e);

    // ---- the Steam App ID is for games only ----
    await openEntry();
    await page.waitForTimeout(200);
    check("a games category offers the Steam App ID" + at, await page.evaluate(() => !document.getElementById("fSteamField").hidden));
    await page.evaluate(() => { const c = document.getElementById("fCategory"); c.value = "Books"; c.dispatchEvent(new Event("change")); });
    check("another category doesn't" + at, await page.evaluate(() => document.getElementById("fSteamField").hidden));
    await page.keyboard.press("Escape");
    await page.waitForTimeout(300);

    // ---- an in-progress item's start date ----
    await openItem("b1");
    await page.waitForTimeout(200);
    check("an in-progress item shows its start date" + at, await page.evaluate(() => !document.getElementById("bStartWrap").hidden), await page.evaluate(() => document.getElementById("bStartDate").value));
    check("set to the day it was started" + at, (await page.inputValue("#bStartDate")) === day(-12));
    await page.fill("#bStartDate", day(-40));
    await saveItem();
    let it = await item("backlog", "b1");
    check("a start moved back is saved" + at, it.startedAt === day(-40), it);
    await openItem("b1");
    await page.waitForTimeout(200);
    await page.fill("#bStartDate", day(3));
    await saveItem();
    it = await item("backlog", "b1");
    check("a start in the future is refused" + at, it.startedAt === day(-40) && !(await page.isHidden("#backlogModal")), it);
    await page.keyboard.press("Escape");
    await page.waitForTimeout(300);

    await openItem("b2");
    await page.waitForTimeout(200);
    check("an item that isn't started has no start date" + at, await page.isHidden("#bStartWrap"));
    await page.keyboard.press("Escape");
    await page.waitForTimeout(300);
    // The In progress card's + opens a new item already started.
    await page.evaluate(() => window.LifeLogBacklog.openBacklogModal(null, null, { started: true }));
    await page.waitForTimeout(200);
    check("a new item started there starts on today" + at, !(await page.isHidden("#bStartWrap")) && (await page.inputValue("#bStartDate")) === day(0));
    await page.fill("#bTitle", "Saltwind");
    await page.fill("#bStartDate", day(-2));
    await saveItem();
    it = await page.evaluate(() => window.LifeLogStorage.cachedCopy().backlog.find((x) => x.title === "Saltwind"));
    check("and saved, it started on the day picked" + at, it && it.startedAt === day(-2), it);
    await page.close();
  }
  await b.close();
  done(errs);
})();
