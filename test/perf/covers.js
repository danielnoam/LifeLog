// What a long Backlog of cover art costs while you scroll it: image decoding
// (on the raster threads) and the main thread's busy time, for the List with
// big covers and for the Covers layout.
//
//   node test/perf/serve-and-run.js covers
//
// Uses real Steam art, each made a distinct image by its query string, so
// it needs the network. Read the numbers against each other, not as a phone.
const { chromium, BASE } = require("../browser/harness");

const IDS = [620, 570, 730, 440, 400, 220, 1091500, 292030, 271590, 1174180,
  105600, 413150, 367520, 504230, 1145360, 814380, 1245620, 374320, 435150, 632470];
const N = Number(process.env.COVERS || 400);

function seed() {
  const backlog = [];
  for (let i = 0; i < N; i++) {
    backlog.push({
      id: "b" + i, title: "Game " + i, category: "Games",
      coverUrl: `https://cdn.akamai.steamstatic.com/steam/apps/${IDS[i % IDS.length]}/library_600x900.jpg?n=${i}`,
      createdAt: `2026-01-01T00:00:${String(i % 60).padStart(2, "0")}.000Z`,
    });
  }
  return { categories: [{ id: "g", name: "Games", color: "#5b8cff" }], entries: [], backlog, notes: [], todos: [],
    todoCategories: [], projects: [], financeEntries: [], recurringExpenses: [], financeCategories: [], settings: {} };
}

async function run(browser, layout) {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 840 }, deviceScaleFactor: 1.25, serviceWorkers: "block" });
  const page = await ctx.newPage();
  await page.goto(BASE + "/", { waitUntil: "load" });
  await page.evaluate(({ s, layout }) => {
    localStorage.setItem("lifelog-ui-v1", JSON.stringify({ view: "backlog", backlogMode: "entries" }));
    localStorage.setItem("lifelog-cache-v1", JSON.stringify(s));
    const v = JSON.parse(localStorage.getItem("lifelog-visual-settings-v1") || "{}");
    localStorage.setItem("lifelog-visual-settings-v1", JSON.stringify({ ...v, backlogLayout: layout }));
  }, { s: seed(), layout });
  await page.reload({ waitUntil: "load" });
  await page.waitForTimeout(1500);
  // Warm: scroll once top to bottom so every image is fetched.
  const scrollThrough = async (steps) => {
    const h = await page.evaluate(() => document.documentElement.scrollHeight);
    for (let i = 0; i <= steps; i++) { await page.mouse.wheel(0, h / steps); await page.waitForTimeout(60); }
    for (let i = 0; i <= steps; i++) { await page.mouse.wheel(0, -h / steps); await page.waitForTimeout(60); }
  };
  const cold = !!process.env.COLD; // trace the first pass, when each cover is fetched and decoded the first time
  if (!cold) { await scrollThrough(40); await page.waitForTimeout(1500); }
  const cdp = await ctx.newCDPSession(page);
  const events = [];
  cdp.on("Tracing.dataCollected", (e) => events.push(...e.value));
  const done = new Promise((r) => cdp.once("Tracing.tracingComplete", r));
  await cdp.send("Tracing.start", { traceConfig: { includedCategories: ["devtools.timeline", "disabled-by-default-devtools.timeline"], excludedCategories: ["*"] }, transferMode: "ReportEvents" });
  await scrollThrough(40);
  // And a redraw, like an edit makes.
  await page.evaluate(() => window.dispatchEvent(new Event("resize")));
  await page.waitForTimeout(500);
  await cdp.send("Tracing.end"); await done;
  const sum = (re) => events.filter((e) => e.ph === "X" && re.test(e.name)).reduce((a, e) => a + (e.dur || 0), 0) / 1000;
  const mains = new Set(events.filter((e) => e.name === "thread_name" && e.args.name === "CrRendererMain").map((e) => e.pid + ":" + e.tid));
  const busy = events.filter((e) => e.ph === "X" && e.name === "RunTask" && mains.has(e.pid + ":" + e.tid)).reduce((a, e) => a + e.dur, 0) / 1000;
  const imgs = await page.evaluate(() => document.querySelectorAll("img").length);
  await ctx.close();
  return { layout, images: imgs, decodeMs: Math.round(sum(/^ImageDecodeTask$/)), lazyDecodeMs: Math.round(sum(/^Decode LazyPixelRef$/)), decodeImageMs: Math.round(sum(/^Decode Image$/)), rasterMs: Math.round(sum(/^RasterTask$/)), mainBusyMs: Math.round(busy), paintMs: Math.round(sum(/^Paint$/)) };
}

(async () => {
  const browser = await chromium.launch({ headless: !process.env.HEADED });
  for (const layout of ["list", "covers"]) console.log(JSON.stringify(await run(browser, layout)));
  await browser.close();
})();
