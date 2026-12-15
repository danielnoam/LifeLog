// Covers and details that look themselves up (Timeline and Backlog View →
// Covers and details). Off by default; on, typing a new title brings its online
// matches under your own titles once you stop, with no tap on Look up, which
// is hidden while adding. An opened item keeps the button. "When I tap Look
// up" puts it all back as it was. AniList is answered from inside the test.
const { chromium, BASE } = require("./harness");
let pass = 0, fail = 0;
const check = (n, ok, extra) => { ok ? pass++ : fail++; console.log((ok ? "  ok   - " : "  FAIL - ") + n + (ok || extra === undefined ? "" : "  [" + JSON.stringify(extra) + "]")); };

const SEED = {
  categories: [{ id: "a", name: "Anime", color: "#e2723b" }],
  entries: [{ id: "e1", title: "Frieren", category: "Anime", year: 2025, month: 3, date: "2025-03",
    createdAt: "2025-03-01T00:00:00.000Z", updatedAt: "2025-03-01T00:00:00.000Z" }],
  backlog: [{ id: "b1", title: "Old Show", category: "Anime", createdAt: "2025-03-01T00:00:00.000Z", updatedAt: "2025-03-01T00:00:00.000Z" }],
  notes: [], todos: [], todoCategories: [], projects: [], financeEntries: [], recurringExpenses: [], financeCategories: [],
  settings: { currency: "ILS", mediaCategorySources: { Anime: "anilist-anime" } },
};
const media = (id, title) => ({ id, type: "ANIME", title: { english: title }, coverImage: { medium: "" },
  startDate: { year: 2023, month: 9, day: 29 }, status: "FINISHED", episodes: 28, averageScore: 90, genres: ["Fantasy"] });

(async () => {
  const browser = await chromium.launch();
  const errs = [];
  const searched = [];
  async function open(vp, lang, visual) {
    const ctx = await browser.newContext({ viewport: vp, serviceWorkers: "block" });
    const page = await ctx.newPage();
    page.on("pageerror", (e) => errs.push("pageerror: " + e.message));
    page.on("console", (m) => { if (m.type() === "error" && !/404|Failed to load resource/.test(m.text())) errs.push("console: " + m.text()); });
    await page.route("https://api.github.com/**", (r) => r.fulfill({ status: 404, body: "{}" }));
    await page.route("https://graphql.anilist.co/**", (r) => {
      const body = JSON.parse(r.request().postData() || "{}");
      const q = body.variables && body.variables.search;
      if (q) searched.push(q);
      const list = q ? [media(1, "Frieren: Beyond Journey's End"), media(2, "Frieren Specials")] : [];
      r.fulfill({ status: 200, contentType: "application/json", headers: { "Access-Control-Allow-Origin": "*" },
        body: JSON.stringify({ data: { Page: { media: list }, Media: list[0] || null } }) });
    });
    await page.goto(BASE + "/", { waitUntil: "networkidle" });
    await page.evaluate(([seed, l, v]) => {
      localStorage.setItem("lifelog-ui-v1", JSON.stringify({ view: "timeline", timelineMode: "entries" }));
      localStorage.setItem("lifelog-cache-v1", JSON.stringify(seed));
      if (l) localStorage.setItem("lifelog.lang", l);
      if (v) localStorage.setItem("lifelog-visual-settings-v1", JSON.stringify(v));
    }, [SEED, lang, visual]);
    await page.reload({ waitUntil: "networkidle" });
    await page.waitForTimeout(400);
    return { ctx, page };
  }
  const listOf = (page, id) => page.evaluate((i) => {
    const l = document.getElementById(i);
    return { shown: !l.hidden, titles: [...l.querySelectorAll(".ac-title")].map((t) => t.textContent),
      divider: !!l.querySelector(".ac-divider"), sources: [...l.querySelectorAll(".ac-source")].map((t) => t.textContent) };
  }, id);
  const hidden = (page, id) => page.evaluate((i) => document.getElementById(i).hidden, id);

  // ---- Timeline: a new entry ----
  let { ctx, page } = await open({ width: 460, height: 1000 });
  await page.evaluate(() => window.LifeLogSettings.openViewOptions("timeline"));
  check("off by default", await page.evaluate(() => document.getElementById("autoMediaSearch").value) === "button");
  await ctx.close();
  ({ ctx, page } = await open({ width: 460, height: 1000 }, null, { autoMediaSearch: "auto" }));
  const opt = await page.evaluate(() => {
    const s = document.getElementById("autoMediaSearch");
    return { home: s && s.closest("#viewOptionsModal [data-for]").dataset.for, value: s && s.value };
  });
  check("the option sits in the Timeline's and the Backlog's View options",
    opt.home === "timeline backlog" && opt.value === "auto", opt);

  await page.evaluate(() => window.LifeLogJournal.openEntryModal(null));
  await page.waitForSelector("#entryModal:not([hidden])", { timeout: 4000 });
  await page.selectOption("#fCategory", "Anime").catch(() => page.evaluate(() => {
    const c = document.getElementById("fCategory"); c.value = "Anime"; c.dispatchEvent(new Event("change", { bubbles: true }));
  }));
  check("Look up is hidden on a new entry", await hidden(page, "fSyncBtn"));
  searched.length = 0;
  await page.type("#fTitle", "Frie", { delay: 40 });
  await page.waitForTimeout(250);
  check("nothing is asked while you're still typing", searched.length === 0, searched);
  await page.waitForFunction(() => document.querySelectorAll("#fTitleSuggest .ac-source").length === 2, null, { timeout: 4000 }).catch(() => {});
  let l = await listOf(page, "fTitleSuggest");
  check("a pause brings the online matches by themselves", searched.length === 1 && searched[0] === "Frie" && l.sources.length === 2, { searched, l });
  check("under your own title, with a line between", l.titles[0] === "Frieren" && l.divider && l.shown, l);
  await page.evaluate(() => [...document.querySelectorAll("#fTitleSuggest .ac-item")].find((i) => i.querySelector(".ac-source")).click());
  await page.waitForTimeout(800);
  const picked = await page.evaluate(() => ({ title: document.getElementById("fTitle").value, src: document.getElementById("fMediaSource").value }));
  check("picking one fills the entry as Look up did", picked.title === "Frieren: Beyond Journey's End" && /anilist/.test(picked.src), picked);
  searched.length = 0;
  await page.type("#fTitle", " x", { delay: 30 });
  await page.waitForTimeout(950); // past the 700ms pause: a search would have started by now
  check("a matched entry isn't searched again as you edit its title", searched.length === 0, searched);
  await page.evaluate(() => { document.getElementById("entryModal").hidden = true; });

  // ---- a stale search never lands ----
  await page.evaluate(() => window.LifeLogJournal.openEntryModal(null));
  await page.evaluate(() => { const c = document.getElementById("fCategory"); c.value = "Anime"; c.dispatchEvent(new Event("change", { bubbles: true })); });
  await page.type("#fTitle", "Fri", { delay: 30 });
  await page.waitForTimeout(900);
  await page.fill("#fTitle", "");
  await page.evaluate(() => document.getElementById("fTitle").dispatchEvent(new Event("input", { bubbles: true })));
  await page.waitForTimeout(900);
  l = await listOf(page, "fTitleSuggest");
  check("clearing the title leaves no matches behind", !l.sources.length, l);
  await page.evaluate(() => { document.getElementById("entryModal").hidden = true; });

  // ---- an existing entry keeps the button ----
  await page.evaluate(() => window.LifeLogJournal.openEntryModal(window.LifeLogStorage.cachedCopy().entries[0]));
  await page.waitForSelector("#entryModal:not([hidden])", { timeout: 4000 });
  check("an entry you open keeps Look up", !(await hidden(page, "fSyncBtn")));
  await page.evaluate(() => { document.getElementById("entryModal").hidden = true; });

  // ---- Backlog: the same ----
  await page.evaluate(() => window.LifeLogBacklog.openBacklogModal(null));
  await page.waitForSelector("#backlogModal:not([hidden])", { timeout: 4000 });
  await page.evaluate(() => { const c = document.getElementById("bCategory"); c.value = "Anime"; c.dispatchEvent(new Event("change", { bubbles: true })); });
  check("Look up is hidden on a new backlog item", await hidden(page, "bSyncBtn"));
  searched.length = 0;
  await page.type("#bTitle", "Frieren", { delay: 30 });
  await page.waitForFunction(() => document.querySelectorAll("#bTitleSuggest .ac-source").length === 2, null, { timeout: 4000 }).catch(() => {});
  l = await listOf(page, "bTitleSuggest");
  check("the backlog's matches come by themselves too", searched.length === 1 && l.sources.length === 2 && l.titles[0] === "Frieren", { searched, l });
  await page.evaluate(() => [...document.querySelectorAll("#bTitleSuggest .ac-item")].find((i) => i.querySelector(".ac-source")).click());
  await page.waitForTimeout(900);
  const bp = await page.evaluate(() => ({ title: document.getElementById("bTitle").value, src: document.getElementById("bMediaSource").value }));
  check("and picking one fills the item", bp.title === "Frieren: Beyond Journey's End" && /anilist/.test(bp.src), bp);
  await ctx.close();

  // ---- "When I tap Look up": as before ----
  ({ ctx, page } = await open({ width: 460, height: 1000 }, null, { autoMediaSearch: "button" }));
  await page.evaluate(() => window.LifeLogJournal.openEntryModal(null));
  await page.evaluate(() => { const c = document.getElementById("fCategory"); c.value = "Anime"; c.dispatchEvent(new Event("change", { bubbles: true })); });
  searched.length = 0;
  await page.type("#fTitle", "Frieren", { delay: 30 });
  await page.waitForTimeout(950); // past the 700ms pause: a search would have started by now
  check("turned off, typing asks nothing", searched.length === 0, searched);
  check("and Look up is back", !(await hidden(page, "fSyncBtn")));
  await ctx.close();

  // ---- Hebrew, phone and wide ----
  for (const vp of [{ width: 390, height: 844 }, { width: 1280, height: 900 }]) {
    for (const lang of ["en", "he"]) {
      const o = await open(vp, lang, { autoMediaSearch: "auto" });
      await o.page.evaluate(() => window.LifeLogSettings.openViewOptions("backlog"));
      const row = await o.page.evaluate(() => {
        const s = document.getElementById("autoMediaSearch");
        const item = s.closest(".sitem");
        return { title: item.querySelector(".sitem-title").textContent.trim(), visible: item.getBoundingClientRect().height > 0,
          overflow: item.scrollWidth > item.clientWidth + 1 };
      });
      const want = lang === "he" ? /עטיפות ופרטים/ : /Covers and details/;
      check(`${lang} ${vp.width}: the row reads, shows and fits`, want.test(row.title) && row.visible && !row.overflow, row);
      await o.ctx.close();
    }
  }

  console.log("\nerrors:", errs.length ? errs : "none");
  console.log(`\n${pass} passed, ${fail} failed`);
  await browser.close();
  process.exitCode = fail || errs.length ? 1 : 0;
})();
