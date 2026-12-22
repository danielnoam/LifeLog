// Covers drawn at the size they're shown (thumbs.js, 2026-12-22): a big
// cover becomes a small copy kept on the device, at once on the next
// redraw, and a host that doesn't allow fetching it (no CORS) still shows
// its cover the old way.
const { chromium, BASE } = require("./harness");
let pass = 0, fail = 0;
const check = (n, ok, extra) => { ok ? pass++ : fail++; console.log((ok ? "  ok   - " : "  FAIL - ") + n + (ok || extra === undefined ? "" : "  [" + JSON.stringify(extra) + "]")); };

const SEED = {
  categories: [{ id: "g", name: "Games", color: "#5b8cff" }],
  entries: [], notes: [], todos: [], todoCategories: [], projects: [],
  financeEntries: [], recurringExpenses: [], financeCategories: [], settings: {},
  backlog: [
    { id: "g1", title: "Open host", category: "Games", coverUrl: "https://covers.test/open/big.png", createdAt: "2026-01-01T00:00:00.000Z" },
    { id: "g2", title: "Closed host", category: "Games", coverUrl: "https://closed.test/big.png", createdAt: "2026-01-02T00:00:00.000Z" },
  ],
};

(async () => {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 1200, height: 800 }, serviceWorkers: "block" });
  const page = await ctx.newPage();
  const errs = [];
  page.on("pageerror", (e) => errs.push("pageerror: " + e.message));
  await page.goto(BASE + "/", { waitUntil: "load" });
  // A 600×900 picture, like Steam's covers.
  const png = Buffer.from(await page.evaluate(() => {
    const c = document.createElement("canvas"); c.width = 600; c.height = 900;
    const g = c.getContext("2d"); g.fillStyle = "#2d4f8f"; g.fillRect(0, 0, 600, 900);
    return c.toDataURL("image/png").split(",")[1];
  }), "base64");
  let asked = 0;
  await ctx.route("https://covers.test/**", (r) => { asked++; r.fulfill({ status: 200, contentType: "image/png", headers: { "Access-Control-Allow-Origin": "*" }, body: png }); });
  // Playwright's fulfilled responses pass CORS, so a host that refuses a
  // fetch is played by failing the fetch and serving only the <img>.
  let closedFetches = 0;
  await ctx.route("https://closed.test/**", (r) => {
    if (r.request().resourceType() === "image") return r.fulfill({ status: 200, contentType: "image/png", body: png });
    closedFetches++; return r.abort("accessdenied");
  });

  // By item, g1 then g2, whatever order the layout puts them in.
  const shown = () => page.evaluate(() => ["g1", "g2"].map((id) => {
    const i = document.querySelector(`[data-id="${id}"] img.bl-cover, [data-id="${id}"] img.bl-tile-cover`);
    return i ? { src: i.src.slice(0, 30), w: i.naturalWidth } : null;
  }));
  async function open(layout) {
    await page.evaluate(({ s, layout }) => {
      localStorage.setItem("lifelog-ui-v1", JSON.stringify({ view: "backlog", backlogMode: "entries" }));
      localStorage.setItem("lifelog-cache-v1", JSON.stringify(s));
      const v = JSON.parse(localStorage.getItem("lifelog-visual-settings-v1") || "{}");
      localStorage.setItem("lifelog-visual-settings-v1", JSON.stringify({ ...v, backlogLayout: layout }));
    }, { s: SEED, layout });
    await page.reload({ waitUntil: "load" });
    await page.waitForSelector(".backlog-section");
    // Both covers drawn, whichever way each one came.
    await page.waitForFunction(() => ["g1", "g2"].every((id) => {
      const i = document.querySelector(`[data-id="${id}"] img`);
      return i && !i.dataset.thumbFor && i.complete && i.naturalWidth > 0;
    }), null, { timeout: 10000 });
  }

  await open("list");
  let imgs = await shown();
  check("a list row's cover is a small copy", imgs[0] && imgs[0].src.startsWith("blob:") && imgs[0].w > 0 && imgs[0].w <= 112, imgs);
  check("a host without CORS shows its cover as before", imgs[1] && imgs[1].src.startsWith("https://closed.test") && imgs[1].w === 600, imgs);

  await open("covers");
  imgs = await shown();
  check("a Covers tile gets a bigger copy, still well under the art's size", imgs[0] && imgs[0].src.startsWith("blob:") && imgs[0].w > 112 && imgs[0].w <= 340, imgs);

  check("a host that refused once isn't asked again on the next start", closedFetches === 1, { closedFetches });
  const before = asked;
  await open("covers");
  imgs = await shown();
  check("the copy is kept: the next start doesn't fetch the cover again", asked === before && imgs[0] && imgs[0].src.startsWith("blob:"), { asked, before, imgs });

  await page.evaluate(() => window.LifeLogThumbs.forget());
  check("erasing the device drops the kept covers", !(await page.evaluate(() => caches.has("lifelog-thumbs-v1"))));
  check("no page errors", errs.length === 0, errs);

  await browser.close();
  console.log(`\n${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})();
