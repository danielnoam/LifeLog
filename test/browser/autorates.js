// Rates that look themselves up: the Ledger's "Exchange rates" view option.
// On (the default), a rate box fills itself when it is empty, or still holds a
// rate nobody chose, and the currency or date changes. A rate you typed is
// never replaced, and "When I tap Look up" turns all of it off.
// api.frankfurter.dev is answered from inside the test: the rate is 4 plus
// the day of the month over a hundred, so which date was asked is visible.
const { chromium, BASE } = require("./harness");
let pass = 0, fail = 0;
const check = (n, ok, extra) => { ok ? pass++ : fail++; console.log((ok ? "  ok   - " : "  FAIL - ") + n + (ok || extra === undefined ? "" : "  [" + JSON.stringify(extra) + "]")); };

const pad = (n) => String(n).padStart(2, "0");
const now = new Date();
const today = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
const ago = (days) => { const d = new Date(now); d.setDate(d.getDate() - days); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };
const rateFor = (date) => String(+(4 + +date.slice(8, 10) / 100).toFixed(4));

const planStart = ago(70);
const SEED = {
  categories: [], entries: [], backlog: [], notes: [], todos: [], todoCategories: [], projects: [],
  financeCategories: [{ id: "f", name: "Food", color: "#4bd07a" }],
  financeEntries: [
    { id: "f1", date: ago(3), amount: 120, category: "Food", note: "train",
      currency: "CHF", rate: 3.33, fxAmount: 36.04, createdAt: "2026-06-04T00:00:00.000Z" },
  ],
  recurringExpenses: [{
    id: "r1", startDate: planStart, interval: "monthly",
    amount: 37.5, currency: "USD", fxAmount: 10, rate: 3.75,
    rates: { [planStart]: 3.11 },
    category: "Food", note: "Streaming", createdAt: "2026-01-15T00:00:00.000Z", updatedAt: "2026-01-15T00:00:00.000Z",
  }],
  settings: { currency: "ILS" },
};

(async () => {
  const browser = await chromium.launch();
  const errs = [];
  let dead = false;
  const asked = [];
  async function open(vp, lang) {
    const ctx = await browser.newContext({ viewport: vp, serviceWorkers: "block" });
    const page = await ctx.newPage();
    page.on("pageerror", (e) => errs.push("pageerror: " + e.message));
    page.on("console", (m) => { if (m.type() === "error" && !/404|Failed to load resource|503/.test(m.text())) errs.push("console: " + m.text()); });
    await page.route(/frankfurter|currency-api/, (route) => {
      const u = route.request().url();
      asked.push(u);
      if (dead || !/frankfurter/.test(u)) return route.fulfill({ status: 503, body: "nope" });
      const m = /\/v1\/(\d{4}-\d{2}-\d{2}|latest)\?/.exec(u);
      const date = m && m[1] !== "latest" ? m[1] : today;
      route.fulfill({ status: 200, contentType: "application/json",
        body: JSON.stringify({ amount: 1, date, rates: { ILS: +rateFor(date) } }) });
    });
    await page.goto(BASE + "/", { waitUntil: "networkidle" });
    await page.evaluate(([seed, l]) => {
      localStorage.setItem("lifelog-ui-v1", JSON.stringify({ view: "finance", financeMode: "entries" }));
      localStorage.setItem("lifelog-cache-v1", JSON.stringify(seed));
      if (l) localStorage.setItem("lifelog.lang", l);
    }, [SEED, lang]);
    await page.reload({ waitUntil: "networkidle" });
    await page.waitForTimeout(400);
    return { ctx, page };
  }
  const settle = (page) => page.waitForTimeout(350);
  const setSelect = (page, sel, value) => page.evaluate(([s, v]) => {
    const e = document.querySelector(s); e.value = v; e.dispatchEvent(new Event("change", { bubbles: true }));
  }, [sel, value]);
  const setDate = (page, sel, value) => page.evaluate(([s, v]) => {
    const e = document.querySelector(s); e.value = v; e.dispatchEvent(new Event("change", { bubbles: true }));
  }, [sel, value]);
  const val = (page, sel) => page.evaluate((s) => document.querySelector(s).value, sel);

  const { ctx, page } = await open({ width: 460, height: 1000 });

  // ---- 1. the option, where the Ledger's other options are ----
  const opt = await page.evaluate(() => {
    const s = document.getElementById("autoRates");
    const v = s && s.closest("#viewOptionsModal [data-for]");
    return { home: v && v.dataset.for, value: s && s.value };
  });
  check("the option sits in the Ledger's View options, on by default", opt.home === "finance" && opt.value === "auto", opt);

  // ---- 2. a new expense: picking a currency fills the rate for its date ----
  await page.evaluate(() => window.LifeLogFinance.openFinanceModal(null));
  await settle(page);
  const day = ago(5);
  await setDate(page, "#finDate", day);
  asked.length = 0;
  await setSelect(page, "#finCurrency", "CHF");
  await settle(page);
  check("picking a foreign currency fills the rate with no tap", await val(page, "#finRate") === rateFor(day), { rate: await val(page, "#finRate"), asked });
  check("for the expense's own date", asked.some((u) => u.includes("/v1/" + day + "?")), asked);
  check("Look up is hidden while the rate looks itself up",
    await page.evaluate(() => document.querySelector("#finRateFetchBtn").hidden));
  check("and the preview names where it came from",
    /ECB/.test(await page.evaluate(() => document.querySelector("#finFxPreview").textContent)));

  // ---- 3. a new date re-asks, because that rate was the app's ----
  const day2 = ago(9);
  await setDate(page, "#finDate", day2);
  await settle(page);
  check("changing the date looks the rate up again", await val(page, "#finRate") === rateFor(day2), await val(page, "#finRate"));

  // ---- 4. a typed rate is yours ----
  await page.fill("#finRate", "3.9");
  asked.length = 0;
  await setDate(page, "#finDate", ago(12));
  await settle(page);
  check("a rate you typed stays through a date change", await val(page, "#finRate") === "3.9", await val(page, "#finRate"));
  check("and nothing is asked for it", asked.length === 0, asked);
  await page.evaluate(() => { document.querySelector("#financeModal").hidden = true; });

  // ---- 5. an expense you saved keeps its rate ----
  asked.length = 0;
  await page.evaluate(() => window.LifeLogFinance.openFinanceModal(window.LifeLogStorage.cachedCopy().financeEntries[0]));
  await settle(page);
  check("opening a saved expense keeps its rate and asks nothing", await val(page, "#finRate") === "3.33" && !asked.length, { rate: await val(page, "#finRate"), asked });
  await page.evaluate(() => { document.querySelector("#financeModal").hidden = true; });

  // ---- 6. a failure is quiet ----
  dead = true;
  await page.evaluate(() => window.LifeLogFinance.openFinanceModal(null));
  await settle(page);
  await setSelect(page, "#finCurrency", "CHF");
  await settle(page);
  const quiet = await page.evaluate(() => ({ rate: document.querySelector("#finRate").value,
    toast: [...document.querySelectorAll(".toast")].map((t) => t.textContent).join(" | ") }));
  check("with the services down the box stays empty and no toast shouts", quiet.rate === "" && !/Couldn't reach/.test(quiet.toast), quiet);
  check("and Look up comes back, to ask again", await page.evaluate(() => !document.querySelector("#finRateFetchBtn").hidden));
  dead = false;
  await page.evaluate(() => { document.querySelector("#financeModal").hidden = true; });

  // ---- 7. a new recurring plan: today's rate ----
  await page.evaluate(() => window.LifeLogFinance.openRecurringModal(null));
  await settle(page);
  await setSelect(page, "#recCurrency", "USD");
  await settle(page);
  check("a new plan in another currency gets today's rate", await val(page, "#recRate") === rateFor(today), await val(page, "#recRate"));
  await page.evaluate(() => { document.querySelector("#recurringModal").hidden = true; });

  // ---- 8. a past charge on the plan's fallback gets its own day's rate ----
  await page.evaluate(() => window.LifeLogFinance.openRecurringModal(window.LifeLogStorage.cachedCopy().recurringExpenses[0]));
  await settle(page);
  const rows = await page.evaluate(() => [...document.querySelectorAll("#recOccList .rec-occ-row .rec-occ-date")].map((r) => r.textContent.trim()));
  const clickOcc = (i) => page.evaluate((n) => document.querySelectorAll("#recOccList .rec-occ-row")[n].click(), i);
  const planRec = SEED.recurringExpenses[0];
  const dates = await page.evaluate(() => {
    const rec = window.LifeLogStorage.cachedCopy().recurringExpenses[0];
    const t = new Date(); t.setHours(0, 0, 0, 0);
    return window.LifeLogFinance.recurringOccurrences(rec, t).map((o) => o.date);
  });
  const frozenIdx = dates.indexOf(planRec.startDate);
  const loose = dates.find((d) => d !== planRec.startDate && d <= today);
  const looseIdx = dates.indexOf(loose);
  const rowOf = async (d) => page.evaluate((date) => {
    const all = [...document.querySelectorAll("#recOccList .rec-occ-row")];
    const r = all.find((x) => x.querySelector(".rec-occ-date").textContent.trim().startsWith(date));
    if (r) r.click();
    return !!r;
  }, d);
  if (looseIdx >= 0 && await rowOf(loose)) {
    await page.waitForSelector("#recurringOccModal:not([hidden])", { timeout: 4000 });
    await settle(page);
    check("a past charge still on the fallback rate gets that day's", await val(page, "#recOccRate") === rateFor(loose), { loose, rate: await val(page, "#recOccRate") });
    await page.evaluate(() => { document.querySelector("#recurringOccModal").hidden = true; });
  } else check("a past charge row to open", false, { rows, dates });
  if (frozenIdx >= 0 && await rowOf(planRec.startDate)) {
    await page.waitForSelector("#recurringOccModal:not([hidden])", { timeout: 4000 });
    await settle(page);
    check("a charge with a frozen rate keeps it", await val(page, "#recOccRate") === "3.11", await val(page, "#recOccRate"));
    await page.evaluate(() => { document.querySelector("#recurringOccModal").hidden = true; });
  } else check("the frozen charge's row to open", false, { rows, dates });
  void clickOcc;
  await page.evaluate(() => { document.querySelector("#recurringModal").hidden = true; });

  // ---- 9. "When I tap Look up" turns it off, and is kept ----
  await setSelect(page, "#autoRates", "button");
  const stored = await page.evaluate(() => JSON.parse(localStorage.getItem("lifelog-visual-settings-v1") || "{}").autoRates);
  check("the choice is kept on this device", stored === "button", stored);
  asked.length = 0;
  await page.evaluate(() => window.LifeLogFinance.openFinanceModal(null));
  await settle(page);
  await setSelect(page, "#finCurrency", "CHF");
  await settle(page);
  check("turned off, Look up shows", await page.evaluate(() => !document.querySelector("#finRateFetchBtn").hidden));
  check("turned off, picking a currency asks nothing", (await val(page, "#finRate")) === "" && !asked.length, asked);
  await page.evaluate(() => document.querySelector("#finRateFetchBtn").click());
  await settle(page);
  check("and the button still works", (await val(page, "#finRate")) !== "", await val(page, "#finRate"));
  await ctx.close();

  // ---- 10. Hebrew, phone and wide: the row reads, and fits ----
  for (const vp of [{ width: 390, height: 844 }, { width: 1280, height: 900 }]) {
    for (const lang of ["en", "he"]) {
      const o = await open(vp, lang);
      await o.page.evaluate(() => window.LifeLogSettings.openViewOptions("finance"));
      const row = await o.page.evaluate(() => {
        const s = document.getElementById("autoRates");
        const item = s.closest(".sitem");
        return { title: item.querySelector(".sitem-title").textContent.trim(), opt: s.options[0].textContent.trim(),
          overflow: item.scrollWidth > item.clientWidth + 1 };
      });
      const want = lang === "he" ? /שערי חליפין/ : /Exchange rates/;
      check(`${lang} ${vp.width}: the row says what it is and doesn't overflow`, want.test(row.title) && !row.overflow, row);
      await o.ctx.close();
    }
  }

  console.log("\nerrors:", errs.length ? errs : "none");
  console.log(`\n${pass} passed, ${fail} failed`);
  await browser.close();
  process.exitCode = fail || errs.length ? 1 : 0;
})();
