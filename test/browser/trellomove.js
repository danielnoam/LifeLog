// Trello task lists (Dec 2026): a board's task list has no tick of its own
// (card, collection card, list page), and a card's checklist item moves
// under another card from its sheet's chip; the next sync deletes it from
// the first card and adds it to the other. Phone and wide, English and
// Hebrew. SHOTS=<dir> saves a picture of each.
const { chromium, BASE, tally, forgetCopy } = require("./harness");
const { check, done } = tally();

const T = "2026-01-01T00:00:00.000Z";
const L1 = "a".repeat(24), B = "b".repeat(24), ME = "c".repeat(24), C1 = "1".repeat(24), C2 = "2".repeat(24), CL1 = "4".repeat(24), CL2 = "5".repeat(24), K1 = "7".repeat(24);
const SHOTS = process.env.SHOTS;

(async () => {
  const b = await chromium.launch();
  const errs = [];
  for (const [w, h, mobile] of [[390, 844, true], [1280, 800, false]]) {
    for (const lang of ["en", "he"]) {
      const at = ` (${lang}, ${w})`;
      const ctx = await b.newContext({ viewport: { width: w, height: h }, isMobile: mobile, hasTouch: mobile, serviceWorkers: "block", deviceScaleFactor: SHOTS ? 2 : 1 });
      const page = await ctx.newPage();
      page.on("pageerror", (e) => errs.push("pageerror: " + e.message));
      const card = (id, name, checklists) => [id, { id, idList: L1, idBoard: B, name, desc: "", due: null, dueComplete: false, closed: false, idLabels: [], idMembers: [ME], checklists, dateLastActivity: T }];
      const cards = new Map([
        card(C1, "Order the sink", [{ id: CL1, name: "Checklist", checkItems: [{ id: K1, name: "Measure the counter", state: "incomplete", pos: 1 }] }]),
        card(C2, "Pick tiles", [{ id: CL2, name: "Checklist", checkItems: [] }]),
      ]);
      const sent = [];
      const cors = { "access-control-allow-origin": "*", "content-type": "application/json" };
      const LISTS = [{ id: L1, name: "To do" }];
      await page.route("https://api.trello.com/**", async (r) => {
        const req = r.request();
        const p = new URL(req.url()).pathname.replace(/^\/1/, "");
        if (req.method() === "OPTIONS") return r.fulfill({ status: 200, headers: { ...cors, "access-control-allow-headers": "authorization, content-type, accept", "access-control-allow-methods": "GET, PUT, POST, DELETE" }, body: "" });
        const body = req.postData() ? JSON.parse(req.postData()) : null;
        if (req.method() !== "GET") sent.push({ method: req.method(), path: p, body });
        let out = null, m;
        if (p === "/members/me") out = { id: ME, username: "reader" };
        else if (p === "/members/me/boards") out = [{ id: B, name: "Kitchen", lists: LISTS }];
        else if ((m = /^\/lists\/(\w+)\/cards$/.exec(p))) out = [...cards.values()].filter((c) => c.idList === m[1] && !c.closed);
        else if (p === `/boards/${B}/labels`) out = [];
        else if (p === `/boards/${B}/lists`) out = LISTS;
        else if (req.method() === "POST" && (m = /^\/checklists\/(\w+)\/checkItems$/.exec(p))) { out = { id: "6".repeat(24), name: body.name, state: "incomplete", pos: 9 }; for (const c of cards.values()) for (const cl of c.checklists) if (cl.id === m[1]) cl.checkItems.push(out); }
        else if (req.method() === "DELETE" && (m = /^\/checklists\/(\w+)\/checkItems\/(\w+)$/.exec(p))) { out = {}; for (const c of cards.values()) for (const cl of c.checklists) if (cl.id === m[1]) cl.checkItems = cl.checkItems.filter((x) => x.id !== m[2]); }
        else if (req.method() === "GET" && p.startsWith("/cards/")) out = cards.get(p.split("/")[2]);
        if (!out) return r.fulfill({ status: 404, headers: cors, body: "not found" });
        r.fulfill({ status: 200, headers: cors, body: JSON.stringify(out) });
      });
      await page.route(/^https:\/\/(?!api\.trello\.com\/)/, (r) => r.abort());
      await page.goto(BASE + "/", { waitUntil: "load" });
      await forgetCopy(page);
      await page.evaluate(({ T, L1, B, ME, lang }) => {
        localStorage.clear();
        localStorage.setItem("lifelog.lang", lang);
        localStorage.setItem("lifelog-cache-v1", JSON.stringify({
          categories: [], entries: [], backlog: [], habits: [],
          notes: [{ id: "plain", kind: "list", text: "Groceries", createdAt: T, updatedAt: T, items: [{ id: "g1", text: "Milk" }] }],
          settings: { trello: { key: "k".repeat(32), token: "tok", send: true, member: { id: ME, username: "reader" }, connectedAt: T, lists: [{ id: L1, name: "To do", board: B, boardName: "Kitchen" }] } } }));
      }, { T, L1, B, ME, lang });
      await page.reload({ waitUntil: "load" });
      const ID = "trello-board-" + B;
      await page.waitForFunction((ID) => (window.LifeLogStorage.cachedCopy().notes || []).some((x) => x.id === ID && x.items.length === 3), ID, { timeout: 10000 }).catch(() => {});
      const data = () => page.evaluate(() => window.LifeLogStorage.cachedCopy());

      await page.evaluate(() => document.querySelector('.tab[data-view="notes"]').click());
      await page.waitForTimeout(500);
      const board = page.locator(`.note-card[data-id="${ID}"]`);
      check("the board's task list has no tick of its own" + at, await board.locator(".note-list-head .note-list-tick").count() === 0);
      check("a plain list still has its own tick" + at, await page.locator('.note-card[data-id="plain"] .note-list-head .note-list-tick').count() === 1);
      if (SHOTS) await page.screenshot({ path: `${SHOTS}/1-board-card-${w > 600 ? "desktop" : "phone"}-${lang}.png` });

      await board.locator(".todo-row", { hasText: "Order the sink" }).locator(".todo-body").click();
      await page.waitForSelector("#taskModal:not([hidden])");
      await page.locator("#taskSubs .task-sub-text", { hasText: "Measure the counter" }).click();
      await page.waitForTimeout(200);
      const chip = await page.evaluate(() => ({
        chip: !document.querySelector("#taskParentChip").hidden, crumb: !document.querySelector("#taskCrumb").hidden,
        opts: [...document.querySelectorAll("#taskParent option")].map((o) => o.textContent), value: document.querySelector("#taskParent").selectedOptions[0].textContent,
      }));
      check("a subtask's sheet has the task chip, not the plain crumb" + at, chip.chip && !chip.crumb, chip);
      check("the chip offers the board's cards, with the current one picked" + at, chip.opts.join("|") === "Kitchen › Order the sink|Kitchen › Pick tiles" && chip.value === "Kitchen › Order the sink", chip);
      const box = await page.locator("#taskParent").boundingBox(); // the select, padded past the chip, takes the tap
      check("the chip is a 44px tap target on a phone" + at, !mobile || (box && box.height >= 44), box);
      if (SHOTS) {
        await page.screenshot({ path: `${SHOTS}/2-subtask-sheet-${w > 600 ? "desktop" : "phone"}-${lang}.png` });
        await page.locator("#taskParentChip").click();
        await page.waitForTimeout(400);
        await page.screenshot({ path: `${SHOTS}/3-pick-task-${w > 600 ? "desktop" : "phone"}-${lang}.png` });
        await page.keyboard.press("Escape");
        await page.waitForTimeout(300);
      }
      await page.evaluate(() => { const s = document.querySelector("#taskParent"); s.value = s.options[1].value; s.dispatchEvent(new Event("change")); });
      await page.waitForTimeout(300);
      let d = await data();
      let items = d.notes.find((x) => x.id === ID).items;
      const moved = items.find((x) => x.text === "Measure the counter");
      check("the subtask is under the other card now" + at, moved && moved.parent === "trello-" + C2 && items.filter((x) => x.text === "Measure the counter").length === 1, items);
      const back = await page.evaluate(() => document.querySelector("#taskParent").selectedOptions[0].textContent);
      check("the sheet stays on it, under its new card" + at, back === "Kitchen › Pick tiles", back);

      await page.evaluate(() => window.LifeLogTrello.check({ manual: true }));
      for (const end = Date.now() + 8000; Date.now() < end && !sent.some((s) => s.method === "POST"); ) await page.waitForTimeout(100);
      check("the sync deletes it from the first card and adds it to the other" + at,
        cards.get(C1).checklists[0].checkItems.length === 0 && cards.get(C2).checklists[0].checkItems.map((x) => x.name).join() === "Measure the counter", sent);

      // The list page: no tick for the board's list.
      await page.keyboard.press("Escape"); await page.keyboard.press("Escape");
      await page.waitForSelector("#taskModal", { state: "hidden", timeout: 3000 }).catch(() => {});
      await page.evaluate((ID) => window.LifeLogNotes && window.LifeLogNotes.openNote && window.LifeLogNotes.openNote(ID), ID);
      await page.waitForTimeout(400);
      const pageTick = await page.evaluate(() => { const m = document.querySelector("#noteModal"); return m && !m.hidden ? !document.querySelector("#nListTick").hidden : null; });
      if (pageTick !== null) check("the board's list page has no tick of its own" + at, pageTick === false);
      await ctx.close();
    }
  }
  check("no page errors", errs.length === 0, errs);
  await b.close();
  done();
})();
