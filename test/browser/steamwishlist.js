// Steam wishlist sync, a second time (Dec 2026): a game already looked up
// isn't asked about again. A wishlist of 400 used to be looked up whole on
// every sync, because a game the sync added never got genres or (unreleased)
// a rating, so it always counted as missing something; and a game skipped in
// the review isn't in the backlog, so it was asked about every time too.
const { chromium, BASE, tally, forgetCopy } = require("./harness");
const { check, done } = tally();

const PROXY = "https://fake-proxy.test";
const CORS = { "Access-Control-Allow-Origin": "*" };
const STEAM_ID = "76561197960287930";
const WISHLIST = [10, 20, 30, 40, 50];
// 10 is in the backlog with everything this sync can give it, but no
// genres, rating or length; 20 is in it with no blurb.
const SEED = {
  categories: [{ name: "Games", color: "#6c8cff" }], entries: [],
  backlog: [
    { id: "a", title: "Game 10", category: "Games", mediaSource: "steam", mediaId: "10", coverUrl: "c.jpg", summary: "Blurb.", releaseStatus: "upcoming", createdAt: "2026-01-01T00:00:00.000Z" },
    { id: "b", title: "Game 20", category: "Games", mediaSource: "steam", mediaId: "20", coverUrl: "c.jpg", releaseStatus: "released", releaseDate: "2020-01-01", createdAt: "2026-01-01T00:00:00.000Z" },
    // Off the wishlist since the last sync: 60 not bought, 70 bought.
    { id: "c", title: "Gone 60", category: "Games", mediaSource: "steam", mediaId: "60", coverUrl: "c.jpg", summary: "x", releaseStatus: "released", createdAt: "2026-01-01T00:00:00.000Z" },
    { id: "d", title: "Gone 70", category: "Games", mediaSource: "steam", mediaId: "70", coverUrl: "c.jpg", summary: "x", releaseStatus: "released", createdAt: "2026-01-01T00:00:00.000Z" },
  ],
  notes: [], noteCategories: [], financeCategories: [], financeEntries: [], recurringExpenses: [], projects: [],
  settings: { steam: { proxyUrl: PROXY, steamId: STEAM_ID, apiKey: "ABCDEF0123456789ABCDEF0123456789", wishlistCategory: "Games", gameTimes: "off", wishlistSeen: ["10", "20", "60", "70"] }, mediaKeys: { steamgriddb: "sgdb-key" } },
};

(async () => {
  const b = await chromium.launch();
  const page = await b.newPage({ viewport: { width: 400, height: 860 } });
  const errs = [];
  page.on("pageerror", (e) => errs.push("pageerror: " + e.message));
  const asked = [];
  await page.route("**/app-build.json", (r) => r.fulfill({ status: 200, contentType: "application/json", body: "{}" }));
  await page.route("https://api.github.com/**", (r) => r.fulfill({ status: 404, contentType: "application/json", body: "{}" }));
  await page.route(PROXY + "/**", (route) => {
    const url = route.request().url();
    if (url.endsWith("/steam-wishlist/" + STEAM_ID)) {
      return route.fulfill({ headers: CORS, contentType: "application/json",
        body: JSON.stringify({ response: { items: WISHLIST.map((appid) => ({ appid })) } }) });
    }
    if (url.includes("/steam-owned/" + STEAM_ID)) return route.fulfill({ headers: CORS, contentType: "application/json", body: JSON.stringify({ response: { games: [{ appid: 70 }, { appid: 999 }] } }) });
    if (url.includes("/steamgriddb/games/steam/50")) return route.fulfill({ headers: CORS, contentType: "application/json", body: JSON.stringify({ success: true, data: { name: "Game 50 from SGDB" } }) });
    if (url.includes("/steamgriddb/grids/steam/")) return route.fulfill({ headers: CORS, contentType: "application/json", body: JSON.stringify({ success: true, data: [{ url: "https://cdn2.steamgriddb.com/grid/50.png" }] }) });
    if (url.includes("/steamgriddb/")) return route.fulfill({ headers: CORS, contentType: "application/json", body: JSON.stringify({ success: false }) });
    const m = /\/steam-appdetails\/(\d+)/.exec(url);
    if (m && m[1] === "50") { asked.push("50"); return route.fulfill({ headers: CORS, contentType: "application/json", body: JSON.stringify({ 50: { success: false } }) }); }
    if (!m) return route.fulfill({ headers: CORS, status: 404, body: "" });
    asked.push(m[1]);
    return route.fulfill({ headers: CORS, contentType: "application/json",
      body: JSON.stringify({ [m[1]]: { success: true, data: { name: "Game " + m[1], short_description: "About " + m[1], release_date: { date: "1 Jan, 2020", coming_soon: false } } } }) });
  });
  await page.goto(BASE + "/", { waitUntil: "networkidle" });
  await page.evaluate((seed) => {
    localStorage.setItem("lifelog-ui-v1", JSON.stringify({ view: "backlog" }));
    localStorage.setItem("lifelog-cache-v1", JSON.stringify(seed));
    localStorage.removeItem("lifelog-steam-lookups-v2");
  }, SEED);
  await page.reload({ waitUntil: "networkidle" });
  await page.waitForTimeout(300);

  const sync = async () => {
    await page.evaluate(() => window.LifeLogSync.syncSteamWishlist());
    await page.waitForSelector(".modal-overlay:not([hidden]) .import-row, .modal-overlay:not([hidden]) [data-import-row]", { timeout: 5000 }).catch(() => {});
    const text = await page.evaluate(() => [...document.querySelectorAll(".modal-overlay:not([hidden])")].map((m) => m.textContent).join(" "));
    await page.keyboard.press("Escape");
    await page.waitForTimeout(200);
    return text;
  };

  // The games that left the wishlist are moved at once and shown in their
  // own window; the review of new games waits for it to close.
  await page.evaluate(() => window.LifeLogSync.syncSteamWishlist());
  await page.waitForSelector("#wishlistMovesModal:not([hidden])", { timeout: 8000 }).catch(() => {});
  const moves = await page.evaluate(() => {
    const m = document.getElementById("wishlistMovesModal");
    const review = [...document.querySelectorAll(".modal-overlay:not([hidden])")].some((o) => o !== m);
    return { open: !m.hidden, text: m.textContent, review };
  });
  check("a sync that moved games opens the Left your wishlist window, the review not yet", moves.open && !moves.review, moves);
  check("one that left the wishlist and is in the library is shown as bought", /Bought.*Gone 70/s.test(moves.text), moves.text);
  check("one that left it and isn't in the library is shown as dropped", /Dropped.*Gone 60/s.test(moves.text), moves.text);
  let both = await page.evaluate(() => window.LifeLogStorage.cachedCopy().backlog.filter((b) => b.id === "c" || b.id === "d").map((b) => b.id + ":" + !!b.dropped + ":" + !!b.bought).join());
  check("both are already moved, before any review", both === "c:true:false,d:false:true", both);
  await page.locator("#wishlistMovesModal .out-tile", { hasText: "Gone 60" }).locator(".moves-back").click();
  await page.waitForTimeout(300);
  both = await page.evaluate(() => window.LifeLogStorage.cachedCopy().backlog.filter((b) => b.id === "c" || b.id === "d").map((b) => b.id + ":" + !!b.dropped + ":" + !!b.bought).join());
  const kept = await page.evaluate(() => window.LifeLogStorage.cachedCopy().settings.steam.wishlistKept || []);
  check("Put back undoes the move and leaves that game alone from then on", both === "c:false:false,d:false:true" && kept.includes("60"), { both, kept });
  await page.click("#wishlistMovesDoneBtn");
  await page.waitForSelector(".modal-overlay:not([hidden]) .import-row, .modal-overlay:not([hidden]) [data-import-row]", { timeout: 5000 }).catch(() => {});
  const review = await page.evaluate(() => [...document.querySelectorAll(".modal-overlay:not([hidden])")].map((m) => m.textContent).join(" "));
  await page.keyboard.press("Escape");
  await page.waitForTimeout(200);
  check("closing it opens the review of the new games", review.includes("Game 30"), review.slice(0, 300));
  check("a game Steam couldn't describe takes its name from SteamGridDB", review.includes("Game 50 from SGDB"), review.slice(0, 300));
  check("the moved games aren't in the review", !review.includes("Gone 60") && !review.includes("Gone 70"));
  check("the first sync asks about the new games and the one missing its blurb, not the finished one",
    asked.slice().sort().join() === "20,30,40,50", asked);
  const seen = await page.evaluate(() => window.LifeLogStorage.cachedCopy().settings.steam.wishlistSeen.slice().sort().join());
  check("the wishlist is remembered, with the two still waiting on an answer", seen === "10,20,30,40,50,60,70", seen);
  const stored = await page.evaluate(() => Object.keys(JSON.parse(localStorage.getItem("lifelog-steam-lookups-v2") || "{}")).sort().join());
  check("and keeps what it found on this device", stored === "20,30,40", stored);

  asked.length = 0;
  await sync();
  check("a second sync asks Steam only about the game it couldn't describe", asked.join() === "50", asked);
  check("and, nothing having moved, no window", await page.evaluate(() => document.getElementById("wishlistMovesModal").hidden));

  // Imported straight in (the connection's "Add straight away"): the two
  // are bought and dropped without a review.
  await forgetCopy(page);
  await page.evaluate((seed) => {
    seed.settings.steam.newMode = "add";
    localStorage.setItem("lifelog-cache-v1", JSON.stringify(seed));
  }, JSON.parse(JSON.stringify(SEED)));
  await page.reload({ waitUntil: "networkidle" });
  await page.waitForTimeout(300);
  await page.evaluate(() => window.LifeLogSync.syncSteamWishlist());
  await page.waitForFunction(() => window.LifeLogStorage.cachedCopy().backlog.some((b) => b.id === "d" && b.bought), null, { timeout: 5000 }).catch(() => {});
  const after = await page.evaluate(() => window.LifeLogStorage.cachedCopy().backlog.filter((b) => b.id === "c" || b.id === "d").map((b) => b.id + ":" + !!b.dropped + ":" + !!b.bought).join());
  check("ticked, 60 ends up dropped and 70 bought", after === "c:true:false,d:false:true", after);

  // Escape on the window closes only the window: the review still follows.
  // Opening one of its games offers the review in a toast instead.
  const fresh = async () => {
    await forgetCopy(page);
    await page.evaluate((seed) => localStorage.setItem("lifelog-cache-v1", JSON.stringify(seed)), SEED);
    await page.reload({ waitUntil: "networkidle" });
    await page.waitForTimeout(300);
    await page.evaluate(() => window.LifeLogSync.syncSteamWishlist());
    await page.waitForSelector("#wishlistMovesModal:not([hidden])", { timeout: 8000 });
  };
  const open = () => page.evaluate(() => [...document.querySelectorAll(".modal-overlay:not([hidden])")].map((m) => m.id).join());
  await fresh();
  await page.keyboard.press("Escape");
  await page.waitForTimeout(500);
  const afterEscape = await open();
  check("Escape closes the window and the review follows", !!afterEscape && !afterEscape.includes("wishlistMovesModal") && !afterEscape.includes("backlogModal"), afterEscape);
  await fresh();
  await page.locator("#wishlistMovesModal .moves-open", { hasText: "Gone 70" }).click();
  await page.waitForTimeout(500);
  const viaGame = await open();
  check("tapping a game opens that game alone", viaGame === "backlogModal", viaGame);
  check("with the review offered in a toast", await page.evaluate(() => [...document.querySelectorAll("button")].some((x) => x.textContent === "Review" && x.offsetParent)));

  // A category that's gone (renamed before renames carried the setting
  // along) is refused, not made again.
  asked.length = 0;
  await forgetCopy(page);
  await page.evaluate((seed) => {
    seed.settings.steam.wishlistCategory = "Old games";
    localStorage.setItem("lifelog-cache-v1", JSON.stringify(seed));
  }, SEED);
  await page.reload({ waitUntil: "networkidle" });
  await page.waitForTimeout(300);
  await page.evaluate(() => window.LifeLogSync.syncSteamWishlist());
  await page.waitForTimeout(300);
  const cats = await page.evaluate(() => window.LifeLogStorage.cachedCopy().categories.map((c) => c.name));
  check("a wishlist category that no longer exists stops the sync instead of making it again", asked.length === 0 && !cats.includes("Old games"), { asked, cats });

  check("no page errors", errs.length === 0, errs);
  await b.close();
  done();
})();
