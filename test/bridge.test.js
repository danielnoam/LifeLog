// Zero-dependency tests for bridge/ — `node test/bridge.test.js`.
//
// The bridge runs on a temporary copy of a small LifeLog file, through the
// same tools any AI gets. Two tests guard against drift: every field the
// app's sanitizers know must be in bridge/DATA.md, and every collection the
// merge knows must be in it too, so changing the data without the bridge
// fails here (CLAUDE.md, "The AI bridge").
const assert = require("assert");
const fs = require("fs");
const os = require("os");
const path = require("path");
const { spawn } = require("child_process");

const dir = fs.mkdtempSync(path.join(os.tmpdir(), "lifelog-bridge-"));
const FILE = path.join(dir, "lifelog.json");
const BOARDS = path.join(dir, "boards.json");
// Travel moved out of LifeLog (2026-11): a travel.json beside the data is
// someone's old trips, and nothing here may touch it.
const TRAVEL = path.join(dir, "travel.json");
const INVEST = path.join(dir, "investments.json");
process.env.LIFELOG_LOCAL_FILE = FILE;
process.env.LIFELOG_STATE_DIR = path.join(dir, "state");
process.env.LIFELOG_CONFIG = path.join(dir, "none.json");

const B = require("../bridge/tools.js");
const Finance = global.window.LifeLogFinance;
const today = Finance.localDateStr(new Date());
const daysAgo = (n) => Finance.addDaysStr(today, -n);
const T = "2026-01-01T00:00:00.000Z";

function seed() {
  return {
    version: 1, appVersion: "0.238.0", exportedAt: T,
    categories: [{ id: "c1", name: "Games", color: "#112233" }, { id: "c2", name: "Books", color: "#223344" }],
    financeCategories: [{ id: "f1", name: "Food", color: "#334455" }, { id: "f2", name: "Rent", color: "#445566" }],
    noteCategories: [{ id: "n1", name: "Ideas", color: "#556677" }],
    projects: [{ id: "p1", name: "Trip", color: "#667788" }],
    entries: [{ id: "e1", title: "Hades", category: "Games", year: 2026, month: 3, date: "2026-03", rating: 5, createdAt: T, updatedAt: T }],
    backlog: [
      { id: "b1", title: "Outer Wilds", category: "Games", priority: 1, createdAt: T, updatedAt: T },
      { id: "b2", title: "Dune", category: "Books", createdAt: T, updatedAt: T },
    ],
    notes: [
      { id: "no1", text: "Ship the bridge", title: "Plan", category: "Ideas", createdAt: T, updatedAt: T },
      { id: "no2", kind: "list", text: "", items: [{ id: "i1", text: "Milk" }, { id: "i2", text: "Eggs" }], createdAt: T, updatedAt: T },
    ],
    financeEntries: [
      { id: "x1", date: "2026-09-10", amount: 50, category: "Food", note: "Pizza", createdAt: T, updatedAt: T },
      { id: "x2", date: "2026-08-03", amount: 20, category: "Food", note: "Coffee", project: "Trip", createdAt: T, updatedAt: T },
    ],
    recurringExpenses: [
      { id: "r0", startDate: "2025-01-01", endDate: "2025-12-01", interval: "monthly", amount: 2800, category: "Rent", note: "Rent", createdAt: T, updatedAt: T },
      { id: "r1", startDate: "2026-01-01", interval: "monthly", amount: 3000, category: "Rent", note: "Rent", prevId: "r0", createdAt: T, updatedAt: T },
    ],
    habits: [
      { id: "h1", name: "Read", color: "#22aa66", cadence: "daily", target: 1, order: 0, startedAt: daysAgo(30),
        marks: { [daysAgo(1)]: 1, [daysAgo(2)]: 1 }, createdAt: T, updatedAt: T },
      { id: "h2", name: "No coffee", color: "#aa2266", cadence: "daily", target: 1, order: 1, startedAt: daysAgo(30), avoid: true, limit: 0, createdAt: T, updatedAt: T },
    ],
    accomplishments: { 2025: [{ id: "a1", text: "Ran a half marathon", createdAt: T, updatedAt: T }] },
    settings: { currency: "ILS", mediaKeys: { rawg: "SECRET-KEY-123" }, steam: { steamId: "7656119SECRET" } },
  };
}
const boardsSeed = () => ({ boards: [
  { id: "bd1", name: "Kitchen plan", category: "Ideas", createdAt: T, updatedAt: T,
    elements: [{ id: "t1", t: "text", c: "ink", sw: 4, x: 0, y: 0, text: "Island here" }, { id: "p1", t: "pen", c: "ink", sw: 2, p: [0, 0, 5, 5] }] },
  { id: "bd2", name: "Doodle", createdAt: T, updatedAt: T, elements: [] },
] });
// Two more bills, for the tests about bills: one in a project with a one-off
// charge, one billed in dollars.
const withBills = () => {
  const d = data();
  d.recurringExpenses.push(
    { id: "r2", startDate: "2026-05-15", interval: "monthly", amount: 40, category: "Food", note: "Gym", project: "Trip",
      extras: [{ id: "xx1", date: "2026-06-01", amount: 10, category: "Food" }], createdAt: T, updatedAt: T },
    { id: "r3", startDate: "2026-02-05", interval: "monthly", amount: 36, currency: "USD", fxAmount: 10, rate: 3.6, category: "Food", note: "Cloud", createdAt: T, updatedAt: T });
  fs.writeFileSync(FILE, JSON.stringify(d, null, 2));
};
const reset = () => {
  fs.writeFileSync(FILE, JSON.stringify(seed(), null, 2));
  fs.writeFileSync(BOARDS, JSON.stringify(boardsSeed()));
  fs.rmSync(TRAVEL, { force: true });
  fs.rmSync(INVEST, { force: true });
  fs.rmSync(process.env.LIFELOG_STATE_DIR, { recursive: true, force: true });
};
const data = () => JSON.parse(fs.readFileSync(FILE, "utf8"));
const boards = () => JSON.parse(fs.readFileSync(BOARDS, "utf8")).boards;
const invest = () => JSON.parse(fs.readFileSync(INVEST, "utf8"));
const call = async (name, args) => B.callTool(name, args);
const ok = async (name, args) => {
  const r = await call(name, args);
  assert.ok(r.ok, `${name} failed: ${r.text}`);
  return r.text;
};
const refused = async (name, args, re) => {
  const r = await call(name, args);
  assert.ok(!r.ok, `${name} should have refused, said: ${r.text}`);
  if (re) assert.match(r.text, re);
  return r.text;
};

let passed = 0;
const tests = [];
const test = (name, fn) => tests.push([name, fn]);

test("every read tool answers, and none of them ever shows an API key", async () => {
  reset();
  // lifelog_compare_pins needs two pins' ids: the watchlist test runs it.
  for (const t of B.TOOLS.filter((x) => x.readOnly && x.name !== "lifelog_compare_pins")) {
    const args = t.name === "lifelog_search" ? { query: "e" } : t.name === "lifelog_get" ? { collection: "notes", item: "no1" }
      : t.name === "lifelog_note_images" || t.name === "lifelog_note_links" ? { note: "no1" } : t.name === "lifelog_board_images" || t.name === "lifelog_board_elements" ? { board: "bd1" } : {};
    const text = await ok(t.name, args);
    assert.ok(!/SECRET/.test(text), t.name + " leaked a secret");
  }
  await refused("lifelog_get", { collection: "settings", item: "x" }, /collection must be one of/);
});

test("the overview names what other tools need", async () => {
  reset();
  const t = await ok("lifelog_overview", {});
  assert.match(t, /Home currency: ILS/);
  assert.match(t, /Expense categories: Food, Rent/);
  assert.match(t, /Habits: Read, No coffee/);
  assert.match(t, /plus 1 recurring bills/, "a bill's replaced plan isn't a second bill");
});

test("weeks start where Settings → Dates says (0.301.0), and dates stay unambiguous", async () => {
  reset();
  assert.match(await ok("lifelog_overview", {}), /Weeks start on Sunday/);
  const d = data();
  d.settings.weekStart = 6;
  d.settings.dateFormat = "mdy-num";
  fs.writeFileSync(FILE, JSON.stringify(d, null, 2));
  assert.match(await ok("lifelog_overview", {}), /Weeks start on Saturday/);
  const Dates = require("../src/dates.js");
  assert.strictEqual(Dates.startOfWeek("2026-11-03"), "2026-10-31");
  assert.strictEqual(Dates.day("2026-11-03"), "3 Nov 2026", "the bridge never writes 11/03");
  reset();
  await ok("lifelog_overview", {});
});

test("spending counts recurring bills, as the Ledger does, and can leave them out", async () => {
  reset();
  const t = await ok("lifelog_spending", { start_date: "2026-09-01", end_date: "2026-09-30" });
  assert.match(t, /^3,050\.00 ILS over 2 expenses/);
  assert.match(t, /of which 3,000\.00 ILS is recurring/);
  assert.match(t, /- Rent: 3,000\.00 ILS\n- Food: 50\.00 ILS/);
  const without = await ok("lifelog_spending", { start_date: "2026-09-01", end_date: "2026-09-30", include_recurring: false });
  assert.match(without, /^50\.00 ILS over 1 expenses/);
  const months = await ok("lifelog_spending", { start_date: "2025-12-01", end_date: "2026-01-31", group_by: "month" });
  assert.match(months, /- 2025-12: 2,800\.00 ILS\n- 2026-01: 3,000\.00 ILS/, "the old plan's charges count in its own months");
  const list = await ok("lifelog_expenses", { start_date: "2026-09-01", end_date: "2026-09-30" });
  assert.match(list, /2026-09-01 3,000\.00 ILS \[Rent\] recurring · Rent {2}\(plan r1\)/);
});

test("the recurring list shows the bill once, with its next charge", async () => {
  reset();
  const t = await ok("lifelog_recurring", {});
  assert.match(t, /^1 bills, about 3,000\.00 ILS a month\./);
  assert.match(t, /Rent: 3,000\.00 ILS monthly \[Rent\], next \d{4}-\d{2}-01 {2}\(r1\)/);
});

test("habits show today, the streak and the last two weeks", async () => {
  reset();
  const t = await ok("lifelog_habits", {});
  assert.match(t, /- Read \[Every day\]: not done yet today; streak 2, best 2;/);
  assert.match(t, /- No coffee \(avoiding\) \[Every day\]: kept today/);
});

test("an expense is checked against the real categories and saved the app's way", async () => {
  reset();
  await refused("lifelog_add_expense", { amount: 12, category: "Snacks" }, /No category called "Snacks". There are: Food, Rent/);
  await refused("lifelog_add_expense", { amount: -3, category: "Food" }, /more than 0/);
  const t = await ok("lifelog_add_expense", { amount: 12.5, category: "food", note: "Falafel", project: "trip" });
  const f = data().financeEntries[2];
  assert.ok(t.includes(f.id));
  assert.strictEqual(f.category, "Food", "the stored name, not how it was typed");
  assert.strictEqual(f.project, "Trip");
  assert.strictEqual(f.amount, 12.5);
  assert.strictEqual(f.date, today);
  assert.ok(f.createdAt && f.updatedAt && f.updatedAt === f.createdAt);
  assert.match(fs.readFileSync(FILE, "utf8"), /\n {2}"version": 1/, "written pretty, as the app writes it");
  assert.strictEqual(data().financeEntries[0].updatedAt, T, "untouched items keep their stamp");
  assert.notStrictEqual(data().exportedAt, T);
});

test("a foreign expense is converted, and needs its rate", async () => {
  reset();
  await refused("lifelog_add_expense", { amount: 10, category: "Food", currency: "EUR" }, /Give a rate for EUR/);
  await ok("lifelog_add_expense", { amount: 10, category: "Food", currency: "eur", rate: 3.9 });
  const f = data().financeEntries[2];
  assert.deepStrictEqual([f.amount, f.currency, f.fxAmount, f.rate], [39, "EUR", 10, 3.9]);
});

test("spotted bills are listed, made recurring with their charges, or dismissed; add_expense remembers a note's category", async () => {
  reset();
  const d0 = data();
  // The latest charge is the last 10th that has come, so the run is never
  // stale: counted from last month's 10th it was, from the 25th on.
  const late = +today.slice(8) >= 10 ? 0 : 1;
  const ago = (m) => { const x = new Date(today + "T00:00:00"); x.setDate(1); x.setMonth(x.getMonth() - m - late); x.setDate(10); return Finance.localDateStr(x); };
  d0.financeEntries.push(...[3, 2, 1, 0].map((m, i) => ({ id: "gym" + m, date: ago(m), amount: i < 2 ? 32 : 35, category: "Food", note: "Gym", createdAt: T, updatedAt: T })));
  fs.writeFileSync(FILE, JSON.stringify(d0));
  let t = await ok("lifelog_bill_suggestions", {});
  assert.match(t, /- Gym \[Food\]: 4 monthly charges, 32\.00 ILS to 35\.00 ILS/);
  assert.match(t, /key Food\|gym/);
  await ok("lifelog_dismiss_bill_suggestion", { key: "Food|gym" });
  assert.deepStrictEqual(data().settings.importSkips.bills, ["Food|gym"]);
  assert.match(await ok("lifelog_bill_suggestions", {}), /No hand-logged bills/);
  await ok("lifelog_dismiss_bill_suggestion", { key: "Food|gym", undo: true });
  const dk = data();
  dk.settings.importSkips = { ...dk.settings.importSkips, anilist: ["anilist-anime:12#5", "anilist-anime:13"] };
  fs.writeFileSync(FILE, JSON.stringify(dk));
  const skipsText = await ok("lifelog_import_skips", {});
  assert.match(skipsText, /anilist-anime:12: at 5/);
  assert.match(skipsText, /anilist-anime:13: state unknown/);
  await ok("lifelog_unskip_import", { source: "anilist", key: "anilist-anime:12" });
  assert.deepStrictEqual(data().settings.importSkips.anilist, ["anilist-anime:13"]);
  t = await ok("lifelog_make_bill_recurring", { key: "Food|gym" });
  assert.match(t, /Made Gym a monthly bill of 35\.00 ILS/);
  const d = data();
  const plan = d.recurringExpenses.find((r) => r.note === "Gym");
  assert.strictEqual(plan.startDate, ago(3));
  assert.ok(!d.financeEntries.some((f) => f.note === "Gym"), "the expenses became its charges");
  assert.strictEqual(Object.values(plan.overrides || {}).filter((o) => o.amount === 32).length, 2, "the old price kept on its charges");
  await refused("lifelog_make_bill_recurring", { key: "Food|gym" }, /No spotted bill/);
  t = await ok("lifelog_add_expense", { amount: 7, note: "pizza" });
  assert.strictEqual(data().financeEntries.slice(-1)[0].category, "Food", "filed where Pizza was last time");
  await refused("lifelog_add_expense", { amount: 7, note: "Nowhere" }, /give a category/);
  assert.match(await ok("lifelog_month_pace", {}), /^Day \d+ of \d+/);
});

test("timeline ratings are 1 to 5 stars", async () => {
  reset();
  await refused("lifelog_add_timeline_entry", { title: "X", category: "Games", rating: 8 }, /1-5/);
  await ok("lifelog_add_timeline_entry", { title: "Celeste", category: "Games", year: 2026, month: 9, rating: 4 });
  const e = data().entries[1];
  assert.deepStrictEqual([e.title, e.date, e.year, e.month, e.rating], ["Celeste", "2026-09", 2026, 9, 4]);
});

test("finishing a backlog item moves it to the timeline", async () => {
  reset();
  await ok("lifelog_finish_backlog_item", { item: "outer", year: 2026, month: 10, rating: 5 });
  const d = data();
  assert.ok(!d.backlog.some((b) => b.id === "b1"));
  const e = d.entries.find((x) => x.title === "Outer Wilds");
  assert.strictEqual(e.backlogAddedAt, T);
  assert.strictEqual(e.date, "2026-10");
});

test("an entry keeps its day: the one given, today's by default, none for a named month", async () => {
  reset();
  await refused("lifelog_add_timeline_entry", { title: "X", category: "Games", year: 2026, month: 2, day: 30 }, /day must be 1-28/);
  await ok("lifelog_add_timeline_entry", { title: "Given", category: "Games", year: 2026, month: 2, day: 14 });
  await ok("lifelog_add_timeline_entry", { title: "Today", category: "Games" });
  await ok("lifelog_add_timeline_entry", { title: "Named", category: "Games", year: 2025, month: 5 });
  const d = data(), by = (t) => d.entries.find((x) => x.title === t);
  assert.deepStrictEqual([by("Given").day, by("Today").day, by("Named").day], [14, new Date().getDate(), undefined]);
});

test("finishing keeps the item's notes, unless new ones are given", async () => {
  reset();
  await ok("lifelog_add_backlog_item", { title: "Celeste", category: "Games", notes: "Try the spear" });
  await ok("lifelog_add_backlog_item", { title: "Tunic", category: "Games", notes: "Old" });
  await ok("lifelog_finish_backlog_item", { item: "Celeste" });
  await ok("lifelog_finish_backlog_item", { item: "Tunic", notes: "New" });
  const d = data();
  assert.strictEqual(d.entries.find((x) => x.title === "Celeste").notes, "Try the spear");
  assert.strictEqual(d.entries.find((x) => x.title === "Tunic").notes, "New");
});

test("notes: a checklist is made, ticked, added to and pruned by item text or id", async () => {
  reset();
  await ok("lifelog_add_note", { list_items: ["Bread", " "] });
  assert.strictEqual(data().notes[0].kind, "list");
  assert.deepStrictEqual(data().notes[0].items.map((i) => i.text), ["Bread"]);
  await ok("lifelog_update_list", { note: "no2", check: ["milk"], add: ["Butter"], remove: ["i2"] });
  const list = data().notes.find((n) => n.id === "no2");
  assert.deepStrictEqual(list.items.map((i) => [i.text, !!i.done]), [["Milk", true], ["Butter", false]]);
  assert.ok(list.items[0].doneAt);
  await refused("lifelog_update_list", { note: "Plan", check: ["x"] }, /isn't a checklist/);
});

test("tasks: added with their fields and after a task, changed, ticked on, moved, listed", async () => {
  reset();
  const tomorrow = Finance.addDaysStr(today, 1);
  await ok("lifelog_add_task", { list: "no2", text: "Book the campsite", priority: 1, date: today, time: "18:00", remind: 30, note: "Lake site", category: "ideas" });
  let list = data().notes.find((n) => n.id === "no2");
  const book = list.items.find((i) => i.text === "Book the campsite");
  assert.deepStrictEqual([book.priority, book.date, book.time, book.remind, book.note, book.category], [1, today, "18:00", 30, "Lake site", "Ideas"]);
  await ok("lifelog_add_task", { list: "no2", text: "Pay the deposit", parent: "campsite" });
  list = data().notes.find((n) => n.id === "no2");
  const at = list.items.findIndex((i) => i.text === "Book the campsite");
  assert.strictEqual(list.items[at + 1].text, "Pay the deposit");
  assert.strictEqual(list.items[at + 1].parent, undefined);
  await refused("lifelog_add_task", { list: "no2", text: "x", time: "09:00" }, /needs a date/);
  await ok("lifelog_update_task", { list: "no2", task: "Milk", date: today, repeat: "every 3 days" });
  const t = await ok("lifelog_update_task", { list: "no2", task: "Milk", done: true });
  assert.match(t, /next/);
  const milk = data().notes.find((n) => n.id === "no2").items.find((i) => i.text === "Milk");
  assert.strictEqual(milk.done, undefined);
  assert.strictEqual(milk.date, Finance.addDaysStr(today, 3));
  assert.strictEqual(milk.ticks.length, 1);
  const due = await ok("lifelog_tasks", { when: "today" });
  assert.match(due, /Book the campsite/);
  assert.doesNotMatch(due, /Milk/);
  await refused("lifelog_update_task", { list: "no2", task: "Book the campsite", move_to: "Plan" }, /isn't a checklist/);
  await ok("lifelog_add_note", { text: "Errands", list_items: ["Stamps"] });
  await ok("lifelog_update_task", { list: "no2", task: "Book the campsite", priority: 0, deadline: tomorrow, move_to: "Errands" });
  const errands = data().notes.find((n) => n.text === "Errands");
  assert.deepStrictEqual(errands.items.map((i) => i.text), ["Stamps", "Book the campsite"]);
  assert.strictEqual(errands.items[1].priority, undefined);
  assert.strictEqual(errands.items[1].deadline, tomorrow);
  assert.ok(data().notes.find((n) => n.id === "no2").items.some((i) => i.text === "Pay the deposit"));
});

test("a checklist is a task itself: its own fields, ticked with its items, shown once", async () => {
  reset();
  await ok("lifelog_list_task", { list: "no2", note: "For the weekend", priority: 2, date: today });
  let list = data().notes.find((n) => n.id === "no2");
  assert.deepStrictEqual([list.note, list.priority, list.date], ["For the weekend", 2, today]);
  const due = await ok("lifelog_tasks", { when: "today" });
  assert.match(due, new RegExp(list.text));
  await ok("lifelog_list_task", { list: "no2", done: true });
  list = data().notes.find((n) => n.id === "no2");
  assert.strictEqual(list.done, true);
  assert.ok(list.items.every((i) => i.done));
  await ok("lifelog_list_task", { list: "no2", priority: 0, date: "" });
  list = data().notes.find((n) => n.id === "no2");
  assert.strictEqual(list.priority, undefined);
  assert.strictEqual(list.date, undefined);
  await refused("lifelog_list_task", { list: "Plan", priority: 1 }, /isn't a checklist/);
  // Unticking a row, or adding one, makes a ticked list open again, as in the app.
  await ok("lifelog_list_task", { list: "no2", done: true });
  await ok("lifelog_update_list", { note: "no2", uncheck: ["milk"] });
  assert.ok(!data().notes.find((n) => n.id === "no2").done, "unticked by a row");
  await ok("lifelog_list_task", { list: "no2", done: true });
  await ok("lifelog_add_task", { list: "no2", text: "Jam" });
  assert.ok(!data().notes.find((n) => n.id === "no2").done, "unticked by a new task");
  await ok("lifelog_list_task", { list: "no2", done: true });
  await ok("lifelog_update_task", { list: "no2", task: "Jam", done: false });
  assert.ok(!data().notes.find((n) => n.id === "no2").done, "unticked by update_task");
});

test("a habit is marked for today, or cleared, and the streak follows", async () => {
  reset();
  const t = await ok("lifelog_mark_habit", { habit: "read" });
  assert.match(t, /Read on .*: 1 \(done\)\. Streak now 3\./);
  assert.strictEqual(data().habits[0].marks[today], 1);
  await ok("lifelog_mark_habit", { habit: "Read", value: 0 });
  assert.strictEqual(data().habits[0].marks[today], undefined);
  await refused("lifelog_mark_habit", { habit: "Read", date: Finance.addDaysStr(today, 1) }, /hasn't happened/);
});

test("a habit's past is filled in one go: done, a value, or a total spread evenly", async () => {
  reset();
  const D = (n) => Finance.addDaysStr(today, -n);
  // Done over a range: only the empty days, the two marked ones left alone.
  let t = await ok("lifelog_fill_habit", { habit: "Read", from: D(5), to: D(1) });
  assert.match(t, /filled in 3 days .*Left 2 days that already had something/);
  assert.deepStrictEqual(Object.keys(data().habits[0].marks).length, 5);
  // Before the start: the start moves back, so the days count.
  t = await ok("lifelog_fill_habit", { habit: "Read", dates: [D(40), D(35)] });
  assert.match(t, new RegExp(`Moved its start back from ${D(30)} to ${D(40)}`));
  assert.strictEqual(data().habits[0].startedAt, D(40));
  // A timed goal: 100 hours over 92 days, evenly, adding up exactly.
  await ok("lifelog_add_habit", { name: "Project", target: 600, unit: "minutes", period: "week", start_date: D(10) });
  t = await ok("lifelog_fill_habit", { habit: "Project", from: D(100), to: D(9), total_hours: 100 });
  assert.match(t, /filled in 92 days .*\(1 h 5 min to 1 h 6 min a day, 100 hours in all\)/);
  const p = data().habits.find((h) => h.name === "Project");
  const vals = Object.values(p.marks);
  assert.strictEqual(vals.reduce((n, v) => n + v, 0), 6000);
  assert.ok(Math.max(...vals) - Math.min(...vals) <= 1);
  assert.strictEqual(p.startedAt, D(100));
  await refused("lifelog_fill_habit", { habit: "Project", from: D(3), to: D(2), total_hours: 100 }, /more than a day has/);
  await refused("lifelog_fill_habit", { habit: "Project", from: D(3) }, /say how much each day/);
  await refused("lifelog_fill_habit", { habit: "Read", total_hours: 3, from: D(3) }, /counts times/);
  await refused("lifelog_fill_habit", { habit: "No coffee", from: D(3) }, /a day with no mark is already kept/);
  await refused("lifelog_fill_habit", { habit: "Read", from: D(2), to: D(1) }, /already has something.*overwrite/);
  await refused("lifelog_fill_habit", { habit: "Read", dates: [Finance.addDaysStr(today, 1)] }, /haven't happened/);
  // Overwrite and clear, and undo takes a whole fill back.
  await ok("lifelog_fill_habit", { habit: "Read", from: D(2), to: D(1), value: 0 });
  assert.strictEqual(data().habits[0].marks[D(1)], undefined);
  await ok("lifelog_undo", {});
  assert.strictEqual(data().habits[0].marks[D(1)], 1);
});

test("marking a habit before its start moves the start back", async () => {
  reset();
  const day = Finance.addDaysStr(today, -45);
  assert.match(await ok("lifelog_mark_habit", { habit: "Read", date: day }), /Moved its start back/);
  assert.strictEqual(data().habits[0].startedAt, day);
});

test("expenses are changed by filter, previewed first, and undone in one go", async () => {
  reset();
  await refused("lifelog_update_expenses", { set_project: "Trip" }, /at least one filter/);
  await refused("lifelog_update_expenses", { category: "Food" }, /Nothing to change/);
  assert.match(await ok("lifelog_update_expenses", { query: "pizza", set_project: "Trip", dry_run: true }), /1 expenses would change:\n.*Pizza.*→ \[Food\] · Trip/);
  assert.strictEqual(data().financeEntries[0].project, undefined, "a dry run saves nothing");
  assert.match(await ok("lifelog_update_expenses", { category: "Food", set_category: "Rent", set_project: "" }), /Changed the category and the project on 2 expenses \(70\.00 ILS in all\)/);
  assert.ok(data().financeEntries.every((f) => f.category === "Rent" && !f.project));
  await refused("lifelog_update_expenses", { query: "pizza", set_project: "Nope" }, /No project called/);
  await ok("lifelog_undo", {});
  assert.deepStrictEqual(data().financeEntries.map((f) => [f.category, f.project || null]), [["Food", null], ["Food", "Trip"]]);
});

test("one expense is split over months, cents and all, and undo puts it back whole", async () => {
  reset();
  await ok("lifelog_add_expense", { amount: 100, category: "Food", date: "2026-01-31", note: "Membership" });
  const id = data().financeEntries[2].id;
  const t = await ok("lifelog_split_expense", { expense: id, months: 3, from_month: "2025-12" });
  assert.match(t, /into 3 monthly expenses .* 2025-12-31 to 2026-02-28/);
  const parts = data().financeEntries.filter((f) => /Membership/.test(f.note));
  assert.deepStrictEqual(parts.map((f) => [f.date, f.amount, f.note]), [["2025-12-31", 33.34, "Membership (1/3)"], ["2026-01-31", 33.33, "Membership (2/3)"], ["2026-02-28", 33.33, "Membership (3/3)"]]);
  await refused("lifelog_split_expense", { expense: "x1", months: 1 }, /2 to 60/);
  await ok("lifelog_undo", {});
  assert.deepStrictEqual(data().financeEntries.filter((f) => /Membership/.test(f.note)).map((f) => f.amount), [100]);
});

test("a note is added to without being sent back whole", async () => {
  reset();
  await ok("lifelog_append_note", { note: "Plan", text: "Then the tests" });
  assert.strictEqual(data().notes[0].text, "Ship the bridge\n\nThen the tests");
  await ok("lifelog_append_note", { note: "Plan", text: "First coffee", at: "start", same_paragraph: true });
  assert.strictEqual(data().notes[0].text, "First coffee\nShip the bridge\n\nThen the tests");
  await refused("lifelog_append_note", { note: "no2", text: "Bread" }, /lifelog_update_list/);
});

test("a timeline entry goes back to the backlog, or back in progress", async () => {
  reset();
  assert.match(await ok("lifelog_move_to_backlog", { entry: "Hades", in_progress: true }), /back to In progress/);
  const d = data();
  assert.ok(!d.entries.some((e) => e.id === "e1"));
  const b = d.backlog.find((x) => x.title === "Hades");
  assert.strictEqual(b.category, "Games");
  assert.strictEqual(b.startedAt, today);
  assert.strictEqual(b.rating, undefined);
});

test("two habits are merged: marks added, the earlier start kept, the other deleted", async () => {
  reset();
  const D = (n) => Finance.addDaysStr(today, -n);
  await ok("lifelog_add_habit", { name: "Reading", start_date: D(60) });
  await ok("lifelog_fill_habit", { habit: "Reading", dates: [D(50), D(1)] });
  await refused("lifelog_merge_habits", { from: "No coffee", into: "Read" }, /avoid/);
  const t = await ok("lifelog_merge_habits", { from: "Reading", into: "Read" });
  assert.match(t, new RegExp(`Merged "Reading" into "Read": 2 days of marks added, starting ${D(60)}`));
  const h = data().habits;
  assert.ok(!h.some((x) => x.name === "Reading"));
  const r = h.find((x) => x.name === "Read");
  assert.strictEqual(r.startedAt, D(60));
  assert.strictEqual(r.marks[D(1)], 2);
  assert.strictEqual(r.marks[D(50)], 1);
  await ok("lifelog_undo", {});
  assert.ok(data().habits.some((x) => x.name === "Reading"));
});

test("any item can be edited, but only into something the app would keep", async () => {
  reset();
  await ok("lifelog_update_item", { collection: "financeEntries", item: "x1", set: { amount: 55, note: "Pizza and drinks" } });
  const f = data().financeEntries[0];
  assert.deepStrictEqual([f.amount, f.note], [55, "Pizza and drinks"]);
  assert.notStrictEqual(f.updatedAt, T, "an edit gets a fresh stamp, so the merge takes it");
  await refused("lifelog_update_item", { collection: "notes", item: "no2", set: { title: "Shop" } }, /doesn't keep "title"/);
  await refused("lifelog_update_item", { collection: "financeEntries", item: "x1", set: { category: "Toys" } }, /No category called "Toys"/);
  await refused("lifelog_update_item", { collection: "financeEntries", item: "x1", set: { id: "z" } }, /LifeLog's to manage/);
  await ok("lifelog_update_item", { collection: "entries", item: "Hades", set: { month: 4 }, unset: ["rating"] });
  const e = data().entries[0];
  assert.deepStrictEqual([e.date, e.rating], ["2026-04", undefined]);
});

test("a name that matches several asks for an id", async () => {
  reset();
  await ok("lifelog_add_backlog_item", { title: "Dune Messiah", category: "Books" });
  await refused("lifelog_get", { collection: "backlog", item: "dun" }, /Several backlog items match/);
  assert.match(await ok("lifelog_get", { collection: "backlog", item: "Dune" }), /"id": "b2"/, "an exact title wins");
});

test("undo puts back exactly what the last change touched, and won't trample a later edit", async () => {
  reset();
  await ok("lifelog_delete_item", { collection: "backlog", item: "Dune" });
  assert.ok(!data().backlog.some((b) => b.id === "b2"));
  assert.match(await ok("lifelog_undo", {}), /Undid: delete backlog item/);
  const back = data().backlog.find((b) => b.id === "b2");
  assert.strictEqual(back.title, "Dune");
  assert.notStrictEqual(back.updatedAt, T, "restored with a fresh stamp, so a device that saw the delete takes it back");
  assert.match(await ok("lifelog_undo", {}), /nothing to undo/);

  await ok("lifelog_add_expense", { amount: 5, category: "Food" });
  const d = data();
  d.financeEntries[2].amount = 6;
  d.financeEntries[2].updatedAt = "2099-01-01T00:00:00.000Z";
  fs.writeFileSync(FILE, JSON.stringify(d));
  await refused("lifelog_undo", {}, /changed again since/);
  await ok("lifelog_undo", { force: true });
  assert.strictEqual(data().financeEntries.length, 2);
});

test("data of a newer format is read but not saved over", async () => {
  reset();
  const newer = data();
  newer.version = 99;
  fs.writeFileSync(FILE, JSON.stringify(newer));
  await refused("lifelog_add_note", { text: "x" }, /newer LifeLog/);
  assert.deepStrictEqual(data(), newer);
  reset();
});

test("a save that loses a race is made again on top of the newer file", async () => {
  reset();
  const { openStore, readConfig } = require("../bridge/store.js");
  const cfg = readConfig();
  const real = openStore(cfg);
  let first = true;
  B.useStore({
    where: () => "test",
    read: () => real.read(),
    async write(d, v, m) {
      if (first) {
        first = false;
        // Someone else saves in between.
        const other = data();
        other.notes.push({ id: "other", text: "From the phone", createdAt: T, updatedAt: T });
        fs.writeFileSync(FILE, JSON.stringify(other));
        return false;
      }
      return real.write(d, v, m);
    },
  }, cfg);
  await ok("lifelog_add_note", { text: "From the bridge" });
  B.useStore(null, null);
  const texts = data().notes.map((n) => n.text);
  assert.ok(texts.includes("From the phone") && texts.includes("From the bridge"), texts.join());
});

test("the app's setup link connects the bridge, and loses to keys set outright", () => {
  const { parseSetupLink, readConfig } = require("../bridge/store.js");
  assert.deepStrictEqual(parseSetupLink("https://danielnoam.github.io/LifeLog/#t=github_pat_X"),
    { token: "github_pat_X", owner: "", repo: "", path: "", branch: "" });
  assert.deepStrictEqual(parseSetupLink("#t=tok&r=my-data&p=log.json&b=dev&o=org"),
    { token: "tok", owner: "org", repo: "my-data", path: "log.json", branch: "dev" });
  const legacy = Buffer.from(JSON.stringify({ t: "old", o: "me", r: "lifelog-data" })).toString("base64url");
  assert.strictEqual(parseSetupLink("https://x/#setup=" + legacy).token, "old");
  assert.throws(() => parseSetupLink("https://danielnoam.github.io/LifeLog/"), /no token/);
  assert.throws(() => parseSetupLink("#setup=bm90anNvbg"), /damaged/);

  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "lifelog-link-"));
  const file = path.join(dir, "config.json");
  fs.writeFileSync(file, JSON.stringify({ link: "https://x/#t=fromlink&r=other", repo: "chosen" }));
  const saved = { ...process.env };
  try {
    for (const k of Object.keys(process.env)) if (k.startsWith("LIFELOG_")) delete process.env[k];
    process.env.LIFELOG_CONFIG = file;
    const cfg = readConfig();
    assert.strictEqual(cfg.token, "fromlink");
    assert.strictEqual(cfg.repo, "chosen");
    assert.strictEqual(cfg.path, "lifelog.json");
  } finally {
    for (const k of Object.keys(process.env)) if (!(k in saved)) delete process.env[k];
    Object.assign(process.env, saved);
  }
});

test("accomplishments are read, added, edited, moved between years and deleted", async () => {
  reset();
  assert.match(await ok("lifelog_accomplishments", {}), /2025: Ran a half marathon {2}\(a1\)/);
  const added = await ok("lifelog_add_accomplishment", { text: "Shipped LifeLog 1.0", year: 2026, notes: "Finally" });
  const id = /id (\S+)/.exec(added)[1];
  let d = data();
  assert.strictEqual(d.accomplishments["2026"][0].text, "Shipped LifeLog 1.0");
  assert.strictEqual(d.accomplishments["2026"][0].createdAt, d.accomplishments["2026"][0].updatedAt);
  await ok("lifelog_update_accomplishment", { item: "half marathon", year: 2024, notes: "In the rain" });
  d = data();
  assert.ok(!d.accomplishments["2025"], "an emptied year goes, as in the app");
  assert.deepStrictEqual([d.accomplishments["2024"][0].id, d.accomplishments["2024"][0].notes], ["a1", "In the rain"]);
  assert.notStrictEqual(d.accomplishments["2024"][0].updatedAt, T, "a move between years is a change the merge must see");
  await ok("lifelog_undo", {});
  assert.deepStrictEqual(data().accomplishments["2025"].map((a) => a.id), ["a1"]);
  await ok("lifelog_delete_accomplishment", { item: id });
  assert.ok(!data().accomplishments["2026"]);
  assert.match(await ok("lifelog_search", { query: "marathon" }), /accomplishment: 2025: Ran a half marathon/);
});

test("renaming a category or project carries every item with it, as the app does", async () => {
  reset(); withBills();
  await refused("lifelog_rename_category", { kind: "expense", name: "Food", new_name: "rent" }, /already a expense category called "rent"/);
  const t = await ok("lifelog_rename_category", { kind: "expense", name: "food", new_name: "Groceries", color: "#ABCDEF" });
  assert.match(t, /Renamed the expense category "Food" to "Groceries"; 4 items follow/);
  let d = data();
  assert.deepStrictEqual(d.financeCategories.find((c) => c.id === "f1"), { ...d.financeCategories.find((c) => c.id === "f1"), name: "Groceries", color: "#abcdef" });
  assert.ok(d.financeEntries.every((f) => f.category === "Groceries"));
  assert.strictEqual(d.recurringExpenses.find((r) => r.id === "r2").extras[0].category, "Groceries", "a bill's one-off charge follows too");
  await ok("lifelog_rename_category", { kind: "project", name: "Trip", new_name: "Japan" });
  d = data();
  assert.strictEqual(d.financeEntries.find((f) => f.id === "x2").project, "Japan");
  assert.strictEqual(d.recurringExpenses.find((r) => r.id === "r2").project, "Japan", "a bill in the project follows (the Ledger's rename once missed it)");
  await ok("lifelog_undo", {});
  assert.strictEqual(data().recurringExpenses.find((r) => r.id === "r2").project, "Trip");
  // A note category's boards live in boards.json, and follow too; one undo puts both files back.
  assert.match(await ok("lifelog_rename_category", { kind: "note", name: "Ideas", new_name: "Plans" }), /1 board too/);
  assert.strictEqual(data().notes.find((n) => n.id === "no1").category, "Plans");
  assert.strictEqual(boards().find((b) => b.id === "bd1").category, "Plans");
  await ok("lifelog_undo", {});
  assert.strictEqual(data().notes.find((n) => n.id === "no1").category, "Ideas");
  assert.strictEqual(boards().find((b) => b.id === "bd1").category, "Ideas");
});

test("renaming a timeline category moves its lookup source, and undo moves it back", async () => {
  reset();
  const d0 = data();
  d0.settings.mediaCategorySources = { Games: "rawg" };
  d0.settings.mediaCategoryFallbackSources = { Games: "igdb" };
  fs.writeFileSync(FILE, JSON.stringify(d0, null, 2));
  assert.match(await ok("lifelog_rename_category", { kind: "timeline", name: "Games", new_name: "Video games" }), /2 items follow, and its lookup source/);
  let s = data().settings;
  assert.deepStrictEqual(s.mediaCategorySources, { "Video games": "rawg" });
  assert.deepStrictEqual(s.mediaCategoryFallbackSources, { "Video games": "igdb" });
  await ok("lifelog_undo", {});
  s = data().settings;
  assert.deepStrictEqual(s.mediaCategorySources, { Games: "rawg" });
  assert.deepStrictEqual(s.mediaCategoryFallbackSources, { Games: "igdb" });
  assert.strictEqual(data().entries[0].category, "Games");
  // A category with no source of its own touches no settings.
  assert.doesNotMatch(await ok("lifelog_rename_category", { kind: "timeline", name: "Books", new_name: "Reading" }), /lookup source/);
});

test("a book's author: added by hand it's pinned, it carries to the timeline, and lists and search show it", async () => {
  reset();
  await ok("lifelog_add_backlog_item", { title: "Piranesi", category: "Books", author: " Susanna Clarke " });
  const b = data().backlog.find((x) => x.title === "Piranesi");
  assert.deepStrictEqual([b.author, b.overrides], ["Susanna Clarke", { author: true }]);
  assert.match(await ok("lifelog_backlog", { query: "clarke" }), /Piranesi by Susanna Clarke/);
  await ok("lifelog_finish_backlog_item", { item: "Piranesi" });
  const e = data().entries.find((x) => x.title === "Piranesi");
  assert.deepStrictEqual([e.author, e.overrides], ["Susanna Clarke", { author: true }]);
  assert.match(await ok("lifelog_timeline", { query: "susanna" }), /Piranesi by Susanna Clarke/);
});

test("a timeline category's switches are set by name, stored only where they differ", async () => {
  reset();
  assert.match(await ok("lifelog_rename_category", { kind: "timeline", name: "Books", show_in_progress: false, show_author: true }), /Updated the timeline category "Books"/);
  let cat = data().categories.find((c) => c.name === "Books");
  assert.deepStrictEqual([cat.showInProgress, cat.showBought, cat.showAuthor], [false, undefined, true]);
  await ok("lifelog_rename_category", { kind: "timeline", name: "Books", show_in_progress: true });
  cat = data().categories.find((c) => c.name === "Books");
  assert.strictEqual("showInProgress" in cat, false);
  await refused("lifelog_rename_category", { kind: "expense", name: "Food", show_bought: false }, /for a timeline category/);
  await ok("lifelog_rename_category", { kind: "timeline", name: "Books", show_progress: true });
  assert.strictEqual(data().categories.find((c) => c.name === "Books").showProgress, true, "an episode count switch is kept either way, as Author is");
});

test("an episode count is set or moved on, timed, and listed", async () => {
  reset();
  await ok("lifelog_add_backlog_item", { title: "Severance", category: "Books" });
  await refused("lifelog_set_progress", { item: "Severance" }, /Give count or add/);
  assert.match(await ok("lifelog_set_progress", { item: "Severance", count: 4 }), /at ep 4/);
  assert.match(await ok("lifelog_set_progress", { item: "Severance", add: 1 }), /at ep 5/);
  const b = data().backlog.find((x) => x.title === "Severance");
  assert.strictEqual(b.progress, 5);
  assert.ok(Date.parse(b.progressAt) > 0);
  assert.match(await ok("lifelog_backlog", { query: "severance" }), /ep 5/);
  await ok("lifelog_set_progress", { item: "Severance", count: 0 });
  assert.strictEqual("progress" in data().backlog.find((x) => x.title === "Severance"), false);
});

test("one charge of a bill is changed, skipped or reset without touching the rest", async () => {
  reset(); withBills();
  await refused("lifelog_edit_recurring_charge", { bill: "Rent", date: "2026-03-02", amount: 3100 }, /no charge on 2026-03-02; the nearest is 2026-03-01/);
  assert.match(await ok("lifelog_edit_recurring_charge", { bill: "Rent", date: "2026-03-01", amount: 3100, note: "Plus repairs" }), /3,100\.00 ILS — Plus repairs/);
  assert.deepStrictEqual(data().recurringExpenses.find((r) => r.id === "r1").overrides, { "2026-03-01": { amount: 3100, note: "Plus repairs" } });
  // A charge from before the price change belongs to the older plan in the chain.
  await ok("lifelog_edit_recurring_charge", { bill: "Rent", date: "2025-06-01", skip: true });
  assert.deepStrictEqual(data().recurringExpenses.find((r) => r.id === "r0").overrides, { "2025-06-01": { skip: true } });
  const sept = await ok("lifelog_spending", { start_date: "2025-06-01", end_date: "2025-06-30", group_by: "none" });
  assert.match(sept, /^0\.00 ILS over 0 expenses/, "a skipped charge counts for nothing");
  await ok("lifelog_edit_recurring_charge", { bill: "Rent", date: "2026-03-01", reset: true });
  assert.ok(!data().recurringExpenses.find((r) => r.id === "r1").overrides, "back on the plan's terms, nothing is stored");
  // A foreign bill's amount is what was billed, at the date's rate, which is frozen.
  await refused("lifelog_edit_recurring_charge", { bill: "Rent", date: "2026-03-01", rate: 4 }, /billed in ILS; it takes no rate/);
  assert.match(await ok("lifelog_edit_recurring_charge", { bill: "Cloud", date: "2026-04-05", amount: 12, rate: 3.5 }), /42\.00 ILS \(12 USD at 3\.5\)/);
  const cloud = data().recurringExpenses.find((r) => r.id === "r3");
  assert.deepStrictEqual([cloud.overrides, cloud.rates], [{ "2026-04-05": { fxAmount: 12 } }, { "2026-04-05": 3.5 }]);
});

test("a bill is paused, resumed and has a pause removed", async () => {
  reset(); withBills();
  await ok("lifelog_pause_recurring", { bill: "Gym", from: "2026-07-01", to: "2026-08-31" });
  assert.deepStrictEqual(data().recurringExpenses.find((r) => r.id === "r2").pauses, [{ from: "2026-07-01", to: "2026-08-31" }]);
  const summer = await ok("lifelog_expenses", { start_date: "2026-07-01", end_date: "2026-08-31", query: "gym" });
  assert.match(summer, /^0 expenses/);
  await refused("lifelog_pause_recurring", { bill: "Gym", resume: true }, /isn't paused today/);
  await ok("lifelog_pause_recurring", { bill: "Gym", from: daysAgo(10) });
  assert.match(await ok("lifelog_recurring", {}), /Gym: .*paused now/);
  await ok("lifelog_pause_recurring", { bill: "Gym", resume: true });
  const p = data().recurringExpenses.find((r) => r.id === "r2").pauses;
  assert.deepStrictEqual(p[p.length - 1], { from: daysAgo(10), to: daysAgo(1) });
  await ok("lifelog_pause_recurring", { bill: "Gym", remove: "2026-07-01" });
  assert.ok(!data().recurringExpenses.find((r) => r.id === "r2").pauses.some((x) => x.from === "2026-07-01"));
  await refused("lifelog_pause_recurring", { bill: "Gym", remove: "2020-01-01" }, /no pause starting 2020-01-01/);
});

test("an AI makes a board, draws a diagram on it, reads it back, changes and deletes parts, and undoes", async () => {
  reset();
  assert.match(await ok("lifelog_new_board", { name: "Flow", category: "ideas" }), /Made the board "Flow"/);
  let b = boards().find((x) => x.name === "Flow");
  assert.strictEqual(b.category, "Ideas");
  assert.match(await ok("lifelog_new_board", {}), /"Board 4"/, "an unnamed one is named as the app names it");
  await refused("lifelog_draw_on_board", { board: "Flow", items: [{ kind: "star" }] }, /kind must be/);
  await refused("lifelog_draw_on_board", { board: "Flow", items: [{ kind: "arrow", from: "nope" }] }, /no element on "Flow"/);
  await refused("lifelog_draw_on_board", { board: "Flow", items: [{ kind: "rect", color: "mauve" }] }, /isn't a board colour/);
  await refused("lifelog_draw_on_board", { board: "Flow", items: [{ kind: "text" }] }, /needs text/);
  assert.match(await ok("lifelog_draw_on_board", { board: "Flow", items: [
    { kind: "rect", key: "a", label: "Idea", color: "blue", fill: true },
    { kind: "ellipse", key: "b", label: "Plan", x: 600, y: 0, w: 200, h: 100 },
    { kind: "arrow", from: "a", to: "b", dashed: true, heads: "both", width: "bold" },
    { kind: "text", text: "Notes\\nhere", x: 0, y: 300, width: "large", color: "red" },
    { kind: "line", x: 0, y: 400, x2: 300, y2: 400 },
  ] }), /Drew 5 on "Flow"/);
  b = boards().find((x) => x.name === "Flow");
  const [rect, label, ell] = b.elements;
  const arrow = b.elements.find((e) => e.t === "arrow"), text = b.elements.find((e) => e.t === "text" && e.c === "#e03131"), line = b.elements.find((e) => e.t === "line");
  assert.strictEqual(b.elements.length, 7, "two labels came with the shapes");
  assert.ok(rect.t === "rect" && rect.c === "#1971c2" && rect.f === true && rect.x === 0 && rect.w >= 160);
  assert.ok(label.t === "text" && label.text === "Idea" && label.gp && label.gp === rect.gp, "a label is grouped with its shape");
  assert.strictEqual(ell.t, "ellipse");
  assert.deepStrictEqual([arrow.b1.id, arrow.b1.fx, arrow.b2.id, arrow.b2.fx], [rect.id, 1, ell.id, 0], "the arrow runs from the box's right side to the ellipse's left");
  assert.ok(arrow.ah === "both" && arrow.ds === true && arrow.sw === 8);
  assert.strictEqual(arrow.x, rect.x + rect.w, "its start sits on the box");
  assert.ok(text.text === "Notes\nhere" && text.sw === 8);
  assert.ok(line.x2 === 300 && !("ah" in line));

  const listed = await ok("lifelog_board_elements", { board: "Flow" });
  assert.match(listed, new RegExp(`- arrow \\(${arrow.id}\\) from .* start stuck to ${rect.id}, end stuck to ${ell.id}; ink, bold, heads both, dashed`));
  assert.match(listed, new RegExp(`- rectangle \\(${rect.id}\\) at 0,0, .*; blue, medium, filled, group`));
  assert.match(listed, /- text "Notes here" .*; red, large/);
  assert.match(await ok("lifelog_board_elements", { board: "Flow", kind: "ellipse" }), /1 element of that kind/);

  // Moving the box brings its label (its group) and the arrow's start follows.
  assert.match(await ok("lifelog_edit_board_elements", { board: "Flow", elements: [rect.id], dy: 50, color: "green" }), /Changed 2 elements .*1 more with their group/);
  b = boards().find((x) => x.name === "Flow");
  const r2 = b.elements.find((e) => e.id === rect.id), l2 = b.elements.find((e) => e.id === label.id), a2 = b.elements.find((e) => e.id === arrow.id);
  assert.ok(r2.y === 50 && l2.y === label.y + 50 && r2.c === "#2f9e44" && l2.c === "#2f9e44");
  assert.strictEqual(a2.y, Math.round(50 + r2.h / 2), "the stuck arrow followed");
  await ok("lifelog_edit_board_elements", { board: "Flow", elements: [arrow.id], heads: "end", dashed: false });
  b = boards().find((x) => x.name === "Flow");
  assert.ok(!("ah" in b.elements.find((e) => e.id === arrow.id)) && !("ds" in b.elements.find((e) => e.id === arrow.id)), "an arrow's own head and solid line aren't stored");
  await ok("lifelog_edit_board_elements", { board: "Flow", elements: [text.id], text: "Changed", locked: true });
  await refused("lifelog_edit_board_elements", { board: "Flow", elements: [text.id], dx: 10 }, /locked: unlock first/);
  await refused("lifelog_delete_board_elements", { board: "Flow", elements: [text.id] }, /locked/);
  await refused("lifelog_edit_board_elements", { board: "Flow", elements: [rect.id], text: "x" }, /text is for text elements/);
  await refused("lifelog_edit_board_elements", { board: "Flow", elements: ["zz"] , dx: 1 }, /No element zz/);

  // Deleting the ellipse takes its label and leaves the arrow, loose.
  assert.match(await ok("lifelog_delete_board_elements", { board: "Flow", elements: [ell.id] }), /Deleted 2 elements/);
  b = boards().find((x) => x.name === "Flow");
  assert.ok(!b.elements.some((e) => e.id === ell.id) && !("b2" in b.elements.find((e) => e.id === arrow.id)));
  await ok("lifelog_undo", {});
  b = boards().find((x) => x.name === "Flow");
  assert.ok(b.elements.some((e) => e.id === ell.id), "undo brings it back");
});

test("boards are listed with their text, renamed, filed, starred and deleted, and undone", async () => {
  reset();
  assert.match(await ok("lifelog_boards", {}), /Kitchen plan \[Ideas\]: 2 elements.*text: Island here {2}\(bd1\)/);
  assert.match(await ok("lifelog_boards", { board: "kitchen" }), /Text on it:\n- Island here/);
  await refused("lifelog_update_board", { board: "Doodle", category: "Nope" }, /No note category called "Nope"/);
  await ok("lifelog_update_board", { board: "Doodle", name: "Sketches", category: "ideas", fav: true });
  let b = boards().find((x) => x.id === "bd2");
  assert.deepStrictEqual([b.name, b.category, b.fav], ["Sketches", "Ideas", true]);
  assert.notStrictEqual(b.updatedAt, T);
  assert.ok(!/\n/.test(fs.readFileSync(BOARDS, "utf8")), "boards.json stays compact, as the app writes it");
  await ok("lifelog_delete_board", { board: "Kitchen plan" });
  assert.deepStrictEqual(boards().map((x) => x.id), ["bd2"]);
  await ok("lifelog_undo", {});
  assert.deepStrictEqual(boards().map((x) => x.id).sort(), ["bd1", "bd2"]);
  assert.match(await ok("lifelog_search", { query: "island" }), /board: Kitchen plan/);
  // No boards file yet: an empty list, and the first change creates it.
  fs.rmSync(BOARDS);
  assert.match(await ok("lifelog_boards", {}), /^0 boards/);
});

test("tags (Nov 2026): added, listed, filtered, set for a category's new notes, renamed into one and deleted everywhere, and undone", async () => {
  reset();
  assert.match(await ok("lifelog_tags", {}), /No tags yet/);
  await ok("lifelog_category_tags", { category: "ideas", tags: ["Someday"] });
  assert.match(await ok("lifelog_add_note", { text: "Cabin by the lake", category: "Ideas", tags: ["#Travel", "lake"] }), /#Someday #Travel #lake/);
  await ok("lifelog_add_note", { kind: "list", text: "Trip", list_items: ["Book", "Pack"] });
  await ok("lifelog_tag", { note: "Trip", task: "Book", add: ["trip", "kids"] });
  await ok("lifelog_tag", { note: "Trip", task: "Book", remove: ["KIDS"] });
  await ok("lifelog_tag", { board: "Doodle", set: ["trip"] });
  await ok("lifelog_update_board", { board: "Kitchen plan", tags: ["home"] });
  const list = data().notes.find((n) => n.text === "Trip");
  assert.deepStrictEqual(list.items.find((i) => i.text === "Book").tags, ["trip"]);
  assert.deepStrictEqual(boards().find((b) => b.id === "bd2").tags, ["trip"]);
  assert.match(await ok("lifelog_tags", {}), /- trip: 1 task · 1 board[\s\S]*Ideas: Someday/);
  assert.match(await ok("lifelog_notes", { tag: "TRIP" }), /^1 note/);
  assert.match(await ok("lifelog_boards", { tag: "home" }), /Kitchen plan \[Ideas\] #home/);
  await ok("lifelog_rename_tag", { tag: "travel", new_name: "trip" });
  assert.deepStrictEqual(data().notes.find((n) => /Cabin/.test(n.text)).tags, ["Someday", "trip", "lake"]);
  await ok("lifelog_delete_tag", { tag: "trip" });
  assert.ok(!boards().find((b) => b.id === "bd2").tags, "the board's tag went too");
  assert.ok(!data().notes.find((n) => n.text === "Trip").items[0].tags);
  await ok("lifelog_undo", {});
  assert.deepStrictEqual(boards().find((b) => b.id === "bd2").tags, ["trip"]);
  assert.deepStrictEqual(data().notes.find((n) => n.text === "Trip").items.find((i) => i.text === "Book").tags, ["trip"]);
  await refused("lifelog_delete_tag", { tag: "nothing" }, /No note, task or board has the tag/);
  await refused("lifelog_tag", { note: "Trip", board: "Doodle", add: ["x"] }, /not both/);
});

test("an old travel.json is left alone, and an old trip change leaves the undo list instead of blocking it", async () => {
  reset();
  const old = JSON.stringify({ trips: [{ id: "t1", name: "Rome", createdAt: T, updatedAt: T }], places: [] });
  fs.writeFileSync(TRAVEL, old);
  assert.ok(!B.TOOLS.some((t) => /trip|place|google/.test(t.name)), "no travel tools");
  await ok("lifelog_add_expense", { amount: 12, category: "Food", note: "Tea" });
  const { undoLog } = require("../bridge/store.js");
  undoLog({ stateDir: process.env.LIFELOG_STATE_DIR }).push({ summary: 'add trip "Rome"', at: T, items: [{ file: "travel", coll: "trips", id: "t1", before: null, after: T }] });
  assert.match(await ok("lifelog_undo", {}), /Can't undo "add trip \"Rome\"": LifeLog doesn't keep that any more/);
  await ok("lifelog_undo", {});
  assert.ok(!data().financeEntries.some((f) => f.note === "Tea"), "the change under it undoes as usual");
  await ok("lifelog_search", { query: "rome" });
  assert.strictEqual(fs.readFileSync(TRAVEL, "utf8"), old);
  assert.ok(!("trips" in data()), "nothing of travel lands in lifelog.json");
});

test("the watchlist: tickers, targets and pins in investments.json, prices from Tiingo with the app's key", async () => {
  reset();
  assert.match(await ok("lifelog_watchlist", {}), /Nothing on the watchlist yet/);
  await ok("lifelog_watch_ticker", { symbol: "voo", name: "Vanguard S&P 500 ETF", target: 550, note: "Buy under the target" });
  assert.ok(!/\n/.test(fs.readFileSync(INVEST, "utf8")), "investments.json is written compact, as the app writes it");
  await refused("lifelog_watch_ticker", { symbol: "VOO" }, /already on the watchlist/);
  await refused("lifelog_watch_ticker", { symbol: "not a ticker" }, /isn't a ticker/);
  await ok("lifelog_add_pin", { ticker: "VOO", date: "2026-01-05", label: "Opened Blink" });
  await ok("lifelog_add_pin", { ticker: "vanguard", date: "2026-06-01" });
  await refused("lifelog_add_pin", { ticker: "VOO", date: "2999-01-01" }, /already happened/);
  assert.deepStrictEqual(invest().pins.map((p) => p.date), ["2026-01-05", "2026-06-01"]);

  // No key: the list without prices, saying why.
  let out = await ok("lifelog_watchlist", {});
  assert.match(out, /- VOO \(Vanguard S&P 500 ETF\): target \$550\.00 \(rings at or under it\), no prices: no Tiingo key/);
  assert.match(out, /pin 1: 2026-01-05 "Opened Blink"/);

  // With the key: asked straight of Tiingo, a Token header, closes from the
  // first pin on.
  const d = data(); d.settings = { ...(d.settings || {}), mediaKeys: { tiingo: "tk-9" } };
  fs.writeFileSync(FILE, JSON.stringify(d));
  const realFetch = global.fetch;
  const asked = [];
  global.fetch = async (url, init) => {
    asked.push([String(url), init.headers.Authorization]);
    const rows = [["2025-12-31", 500], ["2026-01-05", 520], ["2026-06-01", 572], ["2026-11-06", 600]]
      .map(([day, close]) => ({ date: day + "T00:00:00.000Z", close, adjClose: close }));
    return new Response(JSON.stringify(rows), { status: 200, headers: { "Content-Type": "application/json" } });
  };
  let buyId;
  try {
    out = await ok("lifelog_watchlist", { ticker: "VOO" });
    // Compare any two pins, or a pin and the latest close.
    const [p1, p2] = invest().pins.map((p) => p.id);
    assert.match(await ok("lifelog_compare_pins", { from: p2, to: p1 }), /VOO from "Opened Blink" \(2026-01-05\) at \$520\.00 to \(2026-06-01\) at \$572\.00: \+10\.0%, \+\$52\.00 a share, over 5 months/);
    assert.match(await ok("lifelog_compare_pins", { from: p1, to: "now" }), /to the latest close \(2026-11-06\) at \$600\.00: \+15\.4%/);
    await refused("lifelog_compare_pins", { from: "nope", to: "now" }, /No pin with the id/);
    // A buy without a price takes that day's close; a sale needs something held.
    await refused("lifelog_add_buy", { ticker: "VOO", date: "2026-01-04", units: 1, sell: true }, /Nothing of VOO held/);
    assert.match(await ok("lifelog_add_buy", { ticker: "VOO", date: "2026-01-05", units: 10 }), /Bought 10 shares of VOO on 2026-01-05 at \$520\.00/);
    await ok("lifelog_add_buy", { ticker: "VOO", date: "2026-06-01", units: 4, price: 580, sell: true, note: "Trimmed" });
    out = await ok("lifelog_watchlist", { ticker: "VOO" });
    assert.match(out, /holding: 6 shares, average cost \$520\.00, worth \$3,600\.00 \(\+\$480\.00, \+15\.4%\), sales made \+\$240\.00/);
    assert.match(out, /sold 2026-06-01: 4 shares at \$580\.00 "Trimmed"/);
    buyId = invest().watchlist[0].buys[1].id;
  } finally { global.fetch = realFetch; }
  await refused("lifelog_add_buy", { ticker: "VOO", date: "2026-02-01", units: 1 }, /Give the price/);
  await refused("lifelog_update_buy", { buy: buyId, units: 20 }, /only 10 shares held before it/);
  await refused("lifelog_delete_buy", { buy: invest().watchlist[0].buys[0].id }, /only 0 shares held before it/);
  await ok("lifelog_update_buy", { buy: buyId, units: 2, note: "" });
  assert.deepStrictEqual([invest().watchlist[0].buys[1].units, "note" in invest().watchlist[0].buys[1]], [2, false]);
  await ok("lifelog_delete_buy", { buy: buyId });
  assert.strictEqual(invest().watchlist[0].buys.length, 1);
  await ok("lifelog_undo", {});
  assert.strictEqual(invest().watchlist[0].buys.length, 2, "undo brings the sale back");
  assert.match(asked[0][0], /^https:\/\/api\.tiingo\.com\/tiingo\/daily\/VOO\/prices\?startDate=/);
  assert.strictEqual(asked[0][1], "Token tk-9");
  assert.match(out, /\$600\.00 at the 2026-11-06 close/);
  assert.match(out, /target \$550\.00 \(rings at or under it\), \+9\.1% from it/);
  assert.match(out, /pin 2: 2026-06-01 at \$572\.00, \+10\.0% since pin 1 over 5 months/);
  assert.match(out, /now: \+4\.9% since the last pin over 5 months, \+15\.4% since pin 1/);

  const pinId = invest().pins[1].id;
  await ok("lifelog_update_pin", { pin: pinId, label: "Bought more" });
  assert.strictEqual(invest().pins[1].label, "Bought more");
  assert.match(await ok("lifelog_update_ticker", { ticker: "VOO", above: true }), /target \$550\.00 or more/);
  assert.strictEqual(invest().watchlist[0].targetAbove, true);
  await ok("lifelog_update_ticker", { ticker: "VOO", target: 0, note: "" });
  assert.ok(!("target" in invest().watchlist[0]) && !("targetAbove" in invest().watchlist[0]) && !("note" in invest().watchlist[0]), "0 and empty clear them, and the target's direction with it");
  await ok("lifelog_delete_pin", { pin: pinId });
  assert.strictEqual(invest().pins.length, 1);
  await ok("lifelog_unwatch_ticker", { ticker: "VOO" });
  assert.deepStrictEqual([invest().watchlist.length, invest().pins.length], [0, 0]);
  await ok("lifelog_undo", {});
  assert.deepStrictEqual([invest().watchlist.length, invest().pins.length], [1, 1], "one undo brings back the ticker and its pin");
});

test("on GitHub: read with the sha, a big file through its blob, save on top, and a stale sha is retried", async () => {
  const { openStore } = require("../bridge/store.js");
  const calls = [];
  const file = { version: 1, notes: [] };
  const b64 = Buffer.from(JSON.stringify(file)).toString("base64");
  let big = false, putStatus = 200;
  const realFetch = global.fetch;
  global.fetch = async (url, opts) => {
    calls.push(opts.method + " " + url.replace("https://api.github.com", ""));
    const json = (status, body) => ({ ok: status < 300, status, statusText: "", json: async () => body });
    if (url.endsWith("/user")) return json(200, { login: "me" });
    if (/\/repos\/me\/lifelog-data$/.test(url)) return json(200, { default_branch: "main" });
    if (url.includes("/git/blobs/")) return json(200, { content: b64 });
    if (url.includes("/contents/data/boards.json") && opts.method === "GET") return json(404, { message: "Not Found" });
    if (opts.method === "PUT") {
      const body = JSON.parse(opts.body);
      calls.push("sha " + body.sha + " branch " + body.branch);
      return json(putStatus, putStatus === 200 ? {} : { message: "sha does not match" });
    }
    return json(200, { sha: "abc", content: big ? "" : b64 });
  };
  try {
    const s = openStore({ token: "t", repo: "lifelog-data", path: "lifelog.json" });
    const r = await s.read();
    assert.deepStrictEqual([r.data, r.version], [file, "abc"]);
    assert.deepStrictEqual(calls.slice(0, 3), ["GET /user", "GET /repos/me/lifelog-data", "GET /repos/me/lifelog-data/contents/lifelog.json?ref=main"]);
    big = true;
    assert.deepStrictEqual((await s.read()).data, file, "over 1MB, the content comes from the blob");
    assert.strictEqual(await s.write(file, "abc", "m"), true);
    assert.ok(calls.includes("sha abc branch main"));
    // boards.json sits beside the data file; not there yet, it reads empty
    // and the first save creates it, compact.
    const bs = openStore({ token: "t", owner: "me", repo: "lifelog-data", path: "data/lifelog.json", branch: "main" }).sibling("boards.json", { boards: [] });
    assert.deepStrictEqual(await bs.read(), { data: { boards: [] }, version: null });
    assert.strictEqual(await bs.write({ boards: [] }, null, "m"), true);
    assert.ok(calls.includes("PUT /repos/me/lifelog-data/contents/data/boards.json") && calls.includes("sha undefined branch main"));
    putStatus = 409;
    assert.strictEqual(await s.write(file, "old", "m"), false, "a stale sha says try again rather than throwing");
    global.fetch = async () => ({ ok: false, status: 401, json: async () => ({}) });
    await assert.rejects(openStore({ token: "t", owner: "me", repo: "x", path: "y", branch: "main" }).read(), /refused the LifeLog token/);
  } finally {
    global.fetch = realFetch;
  }
});

test("every field the app's sanitizers keep is described in DATA.md", () => {
  const doc = fs.readFileSync(path.join(__dirname, "..", "bridge", "DATA.md"), "utf8");
  const sections = Object.fromEntries(doc.split(/\n(?=## )/).map((s) => [s.split("\n")[0], s]));
  const src = (f) => fs.readFileSync(path.join(__dirname, "..", "src", f), "utf8");
  const listOf = (text, name) => {
    const m = new RegExp(`const ${name} = (?:new Set\\()?\\[([\\s\\S]*?)\\]`).exec(text);
    assert.ok(m, name + " not found");
    return [...m[1].replace(/\/\/.*$/gm, "").matchAll(/"([^"]+)"/g)].map((x) => x[1]);
  };
  const where = {
    "## Timeline (`entries`)": [["journal.js", "KNOWN_ENTRY_KEYS"]],
    "## Backlog (`backlog`)": [["backlog.js", "KNOWN_BACKLOG_KEYS"], ["backlog.js", "RELEASE_FIELDS"]],
    "## Categories (`categories`, `financeCategories`, `noteCategories`)": [["app.js", "KNOWN_CATEGORY_KEYS"]],
    "## Notes (`notes`)": [["notes.js", "KNOWN_NOTE_KEYS"]],
    "## Expenses (`financeEntries`)": [["finance.js", "KNOWN_FINANCE_ENTRY_KEYS"]],
    "## Recurring bills (`recurringExpenses`)": [["finance.js", "KNOWN_RECURRING_KEYS"]],
    "## Projects (`projects`)": [["finance.js", "KNOWN_PROJECT_KEYS"]],
    "## Habits (`habits`)": [["habits.js", "KNOWN_HABIT_KEYS"]],
    "## Accomplishments (`accomplishments`)": [["app.js", "KNOWN_ACCOMPLISHMENT_KEYS"]],
    "## Settings (`settings`)": [["app.js", "KNOWN_SETTINGS_KEYS"]],
    "## Watchlist (`investments.json`)": [["invest.js", "KNOWN_WATCH_KEYS"], ["invest.js", "KNOWN_PIN_KEYS"]],
  };
  const missing = [];
  for (const [heading, lists] of Object.entries(where)) {
    const section = sections[heading];
    assert.ok(section, "DATA.md has no section " + heading);
    for (const [file, name] of lists) {
      for (const key of listOf(src(file), name)) if (!section.includes("`" + key + "`")) missing.push(`${key} (${name}) under ${heading}`);
    }
  }
  assert.deepStrictEqual(missing, [], "describe these in bridge/DATA.md, and teach the tools if an AI should use them");
});

test("every collection the app syncs is in DATA.md, and the bridge edits only real ones", () => {
  const doc = fs.readFileSync(path.join(__dirname, "..", "bridge", "DATA.md"), "utf8");
  const Merge = require("../src/merge.js");
  const legacy = ["todos", "todoCategories"]; // folded into list notes on load (0.198.0)
  for (const key of Merge.COLLECTION_KEYS.filter((k) => !legacy.includes(k))) {
    assert.ok(doc.includes("`" + key + "`"), "DATA.md doesn't mention " + key);
  }
  for (const key of Object.keys(B.COLLECTIONS)) assert.ok(Merge.COLLECTION_KEYS.includes(key), key + " isn't a synced collection");
});

test("the MCP server speaks the protocol: initialize, tools, a call, the guide", async () => {
  reset();
  const child = spawn(process.execPath, [path.join(__dirname, "..", "bridge", "mcp.js")], { env: process.env, stdio: ["pipe", "pipe", "pipe"] });
  const replies = new Map();
  let buf = "";
  child.stdout.on("data", (c) => {
    buf += c;
    let i;
    while ((i = buf.indexOf("\n")) >= 0) { const m = JSON.parse(buf.slice(0, i)); buf = buf.slice(i + 1); replies.set(m.id, m); }
  });
  const ask = (id, method, params) => {
    child.stdin.write(JSON.stringify({ jsonrpc: "2.0", id, method, params }) + "\n");
    return new Promise((res, rej) => {
      const t0 = Date.now();
      const poll = () => (replies.has(id) ? res(replies.get(id)) : Date.now() - t0 > 8000 ? rej(new Error("no reply to " + method)) : setTimeout(poll, 20));
      poll();
    });
  };
  try {
    const init = await ask(1, "initialize", { protocolVersion: "2025-03-26", capabilities: {}, clientInfo: { name: "t", version: "1" } });
    assert.strictEqual(init.result.protocolVersion, "2025-03-26");
    assert.strictEqual(init.result.serverInfo.name, "lifelog");
    child.stdin.write(JSON.stringify({ jsonrpc: "2.0", method: "notifications/initialized" }) + "\n");
    const list = await ask(2, "tools/list", {});
    const names = list.result.tools.map((t) => t.name);
    assert.ok(names.includes("lifelog_spending") && names.includes("lifelog_undo"));
    const spend = list.result.tools.find((t) => t.name === "lifelog_spending");
    assert.strictEqual(spend.annotations.readOnlyHint, true);
    assert.strictEqual(list.result.tools.find((t) => t.name === "lifelog_delete_item").annotations.destructiveHint, true);
    const r = await ask(3, "tools/call", { name: "lifelog_spending", arguments: { start_date: "2026-09-01", end_date: "2026-09-30" } });
    assert.strictEqual(r.result.isError, false);
    assert.match(r.result.content[0].text, /^3,050\.00 ILS/);
    const bad = await ask(4, "tools/call", { name: "lifelog_add_expense", arguments: { amount: 1, category: "Nope" } });
    assert.strictEqual(bad.result.isError, true);
    const guide = await ask(5, "resources/read", { uri: "lifelog://guide" });
    assert.match(guide.result.contents[0].text, /^# LifeLog's data/);
    const none = await ask(6, "no/such", {});
    assert.strictEqual(none.error.code, -32601);
  } finally {
    child.kill();
  }
});

test("habits, recurring bills, categories and projects can be added", async () => {
  reset();
  assert.match(await ok("lifelog_add_habit", { name: "Stretch", days: ["mon", "wed", "fri"] }), /Started the habit "Stretch"/);
  await refused("lifelog_add_habit", { name: "read" }, /already a habit called "read"/);
  await refused("lifelog_add_habit", { name: "Run", days: ["someday"] }, /isn't a weekday/);
  await ok("lifelog_add_habit", { name: "No sugar", avoid: true, limit: 1 });
  let d = data();
  const s = d.habits.find((h) => h.name === "Stretch");
  assert.deepStrictEqual(s.cadence, { days: [1, 3, 5] });
  assert.strictEqual(s.order, 2);
  assert.strictEqual(d.habits.find((h) => h.name === "No sugar").limit, 1);
  const r = await ok("lifelog_add_recurring", { amount: 50, category: "food", note: "Netflix", start_date: "2026-01-10" });
  assert.match(r, /Added the recurring bill Netflix: 50\.00 ILS monthly \[Food\], from 2026-01-10, next \d{4}-\d{2}-10/);
  await refused("lifelog_add_recurring", { amount: 5, category: "Nope" }, /No category called "Nope"/);
  await refused("lifelog_add_recurring", { amount: 5, category: "Food", currency: "USD" }, /Give a rate for USD/);
  assert.match(await ok("lifelog_recurring", {}), /Netflix: 50\.00 ILS monthly/);
  await ok("lifelog_add_category", { kind: "timeline", name: "Shows", show_bought: false });
  await ok("lifelog_add_category", { kind: "project", name: "Wedding", color: "#ABCDEF" });
  await refused("lifelog_add_category", { kind: "expense", name: "food" }, /already a expense category called "food"/);
  d = data();
  const shows = d.categories.find((c) => c.name === "Shows");
  assert.strictEqual(shows.showBought, false);
  assert.match(shows.color, /^#[0-9a-f]{6}$/);
  assert.strictEqual(d.projects.find((p) => p.name === "Wedding").color, "#abcdef");
  assert.match(await ok("lifelog_add_backlog_item", { title: "Severance", category: "Shows" }), /Severance/);
});

test("goals: a weekly count and a timed habit, marked and listed as what's left (0.300.0)", async () => {
  reset();
  assert.match(await ok("lifelog_add_habit", { name: "Workout", target: 3, period: "week" }), /Started the habit "Workout" \(3 times a week\)/);
  assert.match(await ok("lifelog_add_habit", { name: "Project", target: 60, unit: "minutes" }), /\(1 hour a day\)/);
  await refused("lifelog_add_habit", { name: "Odd", period: "fortnight" }, /period is day, week, month or year/);
  let d = data();
  const w = d.habits.find((h) => h.name === "Workout");
  assert.strictEqual(w.period, "week");
  assert.strictEqual(w.cadence, "daily");
  assert.strictEqual(d.habits.find((h) => h.name === "Project").unit, "min");
  assert.match(await ok("lifelog_mark_habit", { habit: "Workout" }), /1 of 3 that week/);
  assert.match(await ok("lifelog_mark_habit", { habit: "Project", add: 25 }), /25 min of 1 hour that day/);
  const left = await ok("lifelog_habits_left", {});
  assert.match(left, /- Project: 25 min of 1 hour, 35 min to go/);
  assert.match(left, /This week \(\d+ days left after today\):\n- Workout: 1 of 3, 2 to go/);
  // Leaving value out tops a timed habit up to its target.
  assert.match(await ok("lifelog_mark_habit", { habit: "Project" }), /1 hour of 1 hour that day, done/);
  assert.match(await ok("lifelog_habits", {}), /Workout \[3 times a week\]: 1 of 3 this week/);
});

test("deleting a category moves its items as the app does, and undo puts it all back", async () => {
  reset(); withBills();
  assert.match(await ok("lifelog_delete_category", { kind: "expense", name: "Food" }), /Deleted the expense category "Food"\. 4 items moved to Other/);
  let d = data();
  assert.ok(!d.financeCategories.some((c) => c.name === "Food"));
  assert.ok(d.financeCategories.some((c) => c.name === "Other"));
  assert.ok(d.financeEntries.every((f) => f.category === "Other"));
  await ok("lifelog_undo", {});
  d = data();
  assert.ok(d.financeCategories.some((c) => c.name === "Food"));
  assert.ok(!d.financeCategories.some((c) => c.name === "Other"), "the Other it made goes too");
  assert.ok(d.financeEntries.every((f) => f.category === "Food"));
  assert.match(await ok("lifelog_delete_category", { kind: "project", name: "Trip" }), /2 expenses no longer grouped/);
  assert.ok(!data().financeEntries.find((f) => f.id === "x2").project);
  assert.match(await ok("lifelog_delete_category", { kind: "note", name: "Ideas" }), /1 note is now uncategorised\. 1 board too/);
  assert.ok(!boards().find((b) => b.id === "bd1").category);
  await ok("lifelog_undo", {});
  assert.strictEqual(boards().find((b) => b.id === "bd1").category, "Ideas");
  assert.strictEqual(data().notes.find((n) => n.id === "no1").category, "Ideas");
});

test("merging a timeline category moves its items, combines the duplicates and can be undone", async () => {
  reset();
  await ok("lifelog_add_category", { kind: "timeline", name: "Game" });
  await ok("lifelog_add_backlog_item", { title: "OUTER WILDS™", category: "Game", notes: "From Steam" });
  await ok("lifelog_add_backlog_item", { title: "Tunic", category: "Game" });
  const r = await ok("lifelog_merge_categories", { from: "Game", into: "Games" });
  assert.match(r, /Merged "Game" into "Games": 1 item moved\. 1 duplicate combined/);
  let d = data();
  assert.ok(!d.categories.some((c) => c.name === "Game"));
  const wilds = d.backlog.filter((b) => /outer wilds/i.test(b.title));
  assert.strictEqual(wilds.length, 1);
  assert.strictEqual(wilds[0].id, "b1", "the one already there stays");
  assert.strictEqual(wilds[0].notes, "From Steam", "and takes what it lacked");
  assert.strictEqual(d.backlog.find((b) => b.title === "Tunic").category, "Games");
  await ok("lifelog_undo", {});
  d = data();
  assert.ok(d.categories.some((c) => c.name === "Game"));
  assert.strictEqual(d.backlog.filter((b) => /outer wilds/i.test(b.title)).length, 2);
  await refused("lifelog_merge_categories", { from: "Games", into: "games" }, /same category/);
});

test("search matches every word in any order, narrows by collection and category, and shows subcategories", async () => {
  reset();
  await ok("lifelog_add_subcategory", { category: "Food", name: "Cafés" });
  await ok("lifelog_add_expense", { amount: 14, category: "Food", subcategory: "Cafés", note: "Flat white in Berlin", date: "2026-09-02" });
  let r = await ok("lifelog_search", { query: "berlin white" });
  assert.match(r, /^1 matches/);
  assert.match(r, /expense: 2026-09-02 14\.00 ILS \[Food › Cafés\] Flat white in Berlin/);
  assert.match(await ok("lifelog_search", { query: "cafés berlin" }), /\[Food › Cafés\]/, "the subcategory is searched");
  assert.match(await ok("lifelog_search", { query: "berlin rome" }), /^0 matches/, "every word must be there");
  assert.match(await ok("lifelog_search", { query: "ship" }), /note: \[Ideas\] Plan \(no1\)/, "notes show their category");
  assert.match(await ok("lifelog_search", { query: "coffee trip" }), /\[Food\] \(Trip\) Coffee/);
  r = await ok("lifelog_search", { query: "coffee" });
  assert.match(r, /habit: No coffee/);
  assert.match(r, /expense: .*Coffee/);
  r = await ok("lifelog_search", { query: "coffee", collection: "habits" });
  assert.match(r, /^1 matches/);
  assert.match(r, /habit: No coffee/);
  r = await ok("lifelog_search", { query: "coffee", category: "food" });
  assert.ok(!/habit/.test(r), "a category filter leaves out things without one");
  assert.match(await ok("lifelog_search", { query: "e", category: "Food", subcategory: "cafés" }), /^1 matches/);
  assert.match(await ok("lifelog_search", { query: "outer", category: "Games" }), /backlog item: \[Games\] Outer Wilds/);
  assert.match(await ok("lifelog_search", { query: "dune", category: "Games" }), /^0 matches/);
  await refused("lifelog_search", { query: "x", category: "Toys" }, /No category named "Toys"/);
  await refused("lifelog_search", { query: "x", subcategory: "Pizza" }, /No expense subcategory named "Pizza"/);
  await refused("lifelog_search", { query: "x", collection: "settings" }, /collection must be one of/);
  await refused("lifelog_search", { query: "   " }, /Give something/);
});

test("subcategories: add, file under, total, rename, delete, undo", async () => {
  reset();
  assert.match(await ok("lifelog_add_subcategory", { category: "food", name: "Coffee" }), /Added the subcategory "Coffee" to "Food"/);
  await ok("lifelog_add_subcategory", { category: "Food", name: "Groceries" });
  await refused("lifelog_add_subcategory", { category: "Food", name: "coffee" }, /already has a subcategory called "coffee"/);
  assert.match(await ok("lifelog_overview", {}), /Food \(subcategories: Coffee, Groceries\)/);
  assert.match(await ok("lifelog_add_expense", { amount: 12, category: "Food", subcategory: "coffee", date: "2026-09-02" }), /for Food › Coffee on 2026-09-02/);
  await refused("lifelog_add_expense", { amount: 1, category: "Food", subcategory: "Pizza" }, /no subcategory called "Pizza"\. It has: Coffee, Groceries/);
  await ok("lifelog_add_recurring", { amount: 30, category: "Food", subcategory: "Groceries", note: "Box", start_date: "2026-09-01" });
  const by = await ok("lifelog_spending", { start_date: "2026-09-01", end_date: "2026-09-30", category: "Food", group_by: "subcategory" });
  assert.match(by, /- Food › Coffee: 12\.00 ILS/);
  assert.match(by, /- Food › Groceries: 30\.00 ILS/);
  assert.match(by, /Food › \(no subcategory\)/);
  assert.match(await ok("lifelog_spending", { start_date: "2026-09-01", end_date: "2026-09-30", category: "Food", subcategory: "Coffee" }), /^12\.00 ILS over 1 expenses/);
  assert.match(await ok("lifelog_rename_subcategory", { category: "Food", name: "Coffee", new_name: "Cafés" }), /Renamed "Food › Coffee" to "Cafés"; 1 item follows/);
  let d = data();
  assert.ok(d.financeEntries.some((f) => f.subcategory === "Cafés"));
  assert.match(await ok("lifelog_delete_subcategory", { category: "Food", name: "Groceries" }), /1 item is now just Food/);
  d = data();
  assert.ok(!d.recurringExpenses.some((r) => r.subcategory));
  await ok("lifelog_undo", {});
  d = data();
  assert.strictEqual(d.recurringExpenses.find((r) => r.note === "Box").subcategory, "Groceries");
  assert.deepStrictEqual(d.financeCategories.find((c) => c.name === "Food").subs.map((x) => x.name), ["Cafés", "Groceries"]);
  const f = d.financeEntries.find((x) => x.subcategory === "Cafés");
  await ok("lifelog_update_item", { collection: "financeEntries", item: f.id, set: { category: "Rent" } });
  assert.strictEqual(data().financeEntries.find((x) => x.id === f.id).subcategory, undefined, "moving category leaves the sub behind");
});

test("stats, habit insights and upcoming releases read the app's own numbers", async () => {
  reset();
  const d0 = data();
  d0.entries.push({ id: "e2", title: "Hades", category: "Games", year: 2026, month: 5, date: "2026-05", rating: 4, backlogAddedAt: T, genres: ["Roguelike"], createdAt: T, updatedAt: T },
    { id: "e3", title: "Dune", category: "Books", year: 2025, month: 2, date: "2025-02", createdAt: T, updatedAt: T });
  d0.backlog.push({ id: "b3", title: "Big Game", category: "Games", releaseDate: Finance.addDaysStr(today, 10), releasePrecision: "day", createdAt: T, updatedAt: T },
    { id: "b4", title: "Someday Game", category: "Games", releasePrecision: "tba", createdAt: T, updatedAt: T });
  fs.writeFileSync(FILE, JSON.stringify(d0, null, 2));
  const year = await ok("lifelog_stats", { year: 2026 });
  assert.match(year, /^2026: 2 logged \(1 in 2025\), 1 different\./);
  assert.match(year, /By month: Mar 1, May 1\./);
  assert.match(year, /Rated 2, average 4\.5 stars\./);
  assert.match(year, /From the backlog: 1\./);
  assert.match(year, /Spent: [\d,.]+ ILS/);
  const all = await ok("lifelog_stats", {});
  assert.match(all, /- 2026: 2 \(Games 2\)\n- 2025: 1 \(Books 1\)/);
  assert.match(all, /Most repeated: Hades ×2/);
  assert.match(all, /Top genres: Roguelike 1/);
  await refused("lifelog_stats", { category: "Nope" }, /No timeline category called "Nope"/);
  const ins = await ok("lifelog_habit_insights", { habit: "Read" });
  assert.match(ins, /^Read: kept \d+%, 2 of \d+ days since/);
  assert.match(ins, /Longest run: 2 days/);
  const up = await ok("lifelog_upcoming", {});
  assert.match(up, new RegExp(`^1 coming by .*\\n- ${Finance.addDaysStr(today, 10)} · .*Big Game \\[Games\\]`));
  assert.match(up, /1 later or without an exact date:\n- No date announced: Someday Game/);
  const big = Finance.addDaysStr(today, 10);
  const cal = await ok("lifelog_calendar", { month: big.slice(0, 7) });
  assert.match(cal, new RegExp(`\n${big}:\n- release Big Game \\[Games\\]  \\(b3\\)`));
  const may = await ok("lifelog_calendar", { month: "2026-05" });
  assert.match(may, /Finished in 2026-05, no day set \(1\):\n- Hades \[Games\]  \(e2\)/);
  assert.match(await ok("lifelog_calendar", { day: "2026-05-03" }), /Nothing on that day\./);
  await refused("lifelog_calendar", { month: "2026-13" }, /month must be YYYY-MM/);
  const ics = await ok("lifelog_calendar_ics", {});
  assert.match(ics, /^BEGIN:VCALENDAR\r\n/);
  assert.match(ics, new RegExp(`DTSTART;VALUE=DATE:${big.replace(/-/g, "")}\r\n[^]*SUMMARY:Big Game\r\n`));
  assert.match(ics, /END:VCALENDAR\r\n$/);
});

test("a batch is saved as one change, refused whole, and undone whole", async () => {
  reset();
  const t = await ok("lifelog_batch", { steps: [
    { tool: "lifelog_update_item", args: { collection: "entries", item: "Hades", set: { rating: 4 } } },
    { tool: "add_expense", args: { amount: 12, category: "Food", note: "Tea" } },
    { tool: "lifelog_watch_ticker", args: { symbol: "VOO" } },
  ] });
  assert.match(t, /^3 changes:\nUpdated the timeline entry e1/);
  assert.strictEqual(data().entries[0].rating, 4);
  assert.ok(invest().watchlist.some((x) => x.symbol === "VOO"));
  await ok("lifelog_undo", {});
  assert.strictEqual(data().entries[0].rating, 5);
  assert.ok(!data().financeEntries.some((f) => f.note === "Tea"));
  assert.ok(!invest().watchlist.some((x) => x.symbol === "VOO"));
  const before = fs.readFileSync(FILE, "utf8");
  await refused("lifelog_batch", { steps: [
    { tool: "lifelog_add_expense", args: { amount: 12, category: "Food" } },
    { tool: "lifelog_add_expense", args: { amount: 12, category: "Nope" } },
  ] }, /^Step 2 \(lifelog_add_expense\): No category called "Nope"/);
  assert.strictEqual(fs.readFileSync(FILE, "utf8"), before, "nothing saved");
  await refused("lifelog_batch", { steps: [{ tool: "lifelog_overview" }] }, /only changing tools/);
  await refused("lifelog_batch", { steps: [{ tool: "lifelog_rename_category", args: { kind: "note", name: "Ideas", new_name: "X" } }] }, /can't be part of a batch/);
  assert.strictEqual(fs.readFileSync(FILE, "utf8"), before);
});

test("a save's commit message names the bridge and the AI, for the app's History", async () => {
  reset();
  const msgs = [];
  const real = JSON.parse(fs.readFileSync(FILE, "utf8"));
  let doc = real, n = 0;
  const fake = { where: () => "fake", sibling: () => fake,
    async read() { return { data: structuredClone(doc), version: String(n) }; },
    async write(d, v, msg) { doc = d; n++; msgs.push(msg); return true; } };
  B.useStore(fake, { stateDir: process.env.LIFELOG_STATE_DIR });
  try {
    B.setClient("Telemachus");
    await ok("lifelog_add_expense", { amount: 9, category: "Food", note: "Bagel" });
    B.setClient("mcp");
    await ok("lifelog_add_expense", { amount: 9, category: "Food" });
    assert.match(msgs[0], /^LifeLog bridge \(Telemachus\): Logged 9\.00 ILS for Food on /);
    assert.match(msgs[1], /^LifeLog bridge: Logged 9\.00 ILS/, "an SDK's default name says nothing");
  } finally { B.setClient(""); B.useStore(null, null); }
});

test("the command line runs the same tools", async () => {
  reset();
  const run = (args) => new Promise((res) => {
    const c = spawn(process.execPath, [path.join(__dirname, "..", "bridge", "cli.js"), ...args], { env: process.env });
    let out = "", err = "";
    c.stdout.on("data", (x) => (out += x));
    c.stderr.on("data", (x) => (err += x));
    c.on("close", (code) => res({ code, out, err }));
  });
  const r = await run(["spending", "--start_date", "2026-09-01", "--end_date=2026-09-30", "--group_by", "none"]);
  assert.strictEqual(r.code, 0, r.err);
  assert.match(r.out, /^3,050\.00 ILS over 2 expenses/);
  const bad = await run(["add_expense", "--json", '{"amount":1,"category":"Nope"}']);
  assert.strictEqual(bad.code, 1);
  assert.match(bad.err, /No category called "Nope"/);
  const help = await run([]);
  assert.match(help.out, /lifelog_add_expense \(changes data\) --amount \[--category\]/);
});

test("a board's pictures are counted and sent back, web and missing ones named", async () => {
  reset();
  const png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==", "base64");
  const said = await ok("lifelog_add_note_image", { note: "no1", data: png.toString("base64") });
  const id = /as (\w+\.png)/.exec(said)[1];
  const doc = boardsSeed();
  doc.boards[1].elements = [
    { id: "i1", t: "img", x: 0, y: 0, w: 120, h: 80, img: id },
    { id: "i2", t: "img", x: 0, y: 100, w: 50, h: 50, url: "https://example.com/cat.png" },
    { id: "i3", t: "img", x: 0, y: 200, w: 50, h: 50, miss: "Pasted Image 1.png" },
  ];
  fs.writeFileSync(BOARDS, JSON.stringify(doc));
  assert.match(await ok("lifelog_boards", {}), /Doodle: 3 elements, 3 pictures/);
  const r = await call("lifelog_board_images", { board: "Doodle" });
  assert.ok(r.ok, r.text);
  assert.match(r.text, /has 3 pictures/);
  assert.match(r.text, new RegExp("kept: " + id.replace(".", "\\.") + ", 120×80"));
  assert.match(r.text, /web picture, not fetched: https:\/\/example\.com\/cat\.png/);
  assert.match(r.text, /not found at import: Pasted Image 1\.png/);
  assert.strictEqual(r.images.length, 1);
  assert.ok(Buffer.from(r.images[0].data, "base64").equals(png));
  assert.match(await ok("lifelog_board_images", { board: "Kitchen plan" }), /has no pictures/);
});

test("images in notes (0.297.0): added beside the data, listed, and sent back as pictures", async () => {
  reset();
  // A 1×1 PNG.
  const png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==", "base64");
  const pic = path.join(dir, "pic.png");
  fs.writeFileSync(pic, png);
  await refused("lifelog_add_note_image", { note: "no1", data: Buffer.from("not a picture at all").toString("base64") }, /isn't a JPEG, PNG/);
  await refused("lifelog_add_note_image", { note: "no2", file: pic }, /Only a plain note/);
  await refused("lifelog_add_note_image", { note: "no1" }, /file or data/);
  const said = await ok("lifelog_add_note_image", { note: "Plan", file: pic, alt: "The [plan]" });
  const id = /as (\w+\.png)/.exec(said)[1];
  const n = data().notes.find((x) => x.id === "no1");
  assert.strictEqual(n.text, "Ship the bridge\n![The  plan](lifelog-img:" + id + ")");
  assert.ok(fs.readFileSync(path.join(dir, "images", id)).equals(png), "the picture is kept beside the data");
  // And from base64, after a given line.
  d0 = data(); d0.notes.find((x) => x.id === "no1").text = "One\nTwo\n![[gone.png]]\n![x](https://example.com/a.png)\n![](lifelog-img:" + id + ")"; fs.writeFileSync(FILE, JSON.stringify(d0, null, 2));
  await ok("lifelog_add_note_image", { note: "no1", data: png.toString("base64"), after: "one" });
  assert.match(data().notes.find((x) => x.id === "no1").text, /^One\n!\[\]\(lifelog-img:\w+\.png\)\nTwo/);
  const r = await call("lifelog_note_images", { note: "no1" });
  assert.ok(r.ok, r.text);
  assert.match(r.text, /has 4 images/);
  assert.match(r.text, /not brought in: gone\.png/);
  assert.match(r.text, /web link, not fetched: https:\/\/example\.com\/a\.png/);
  assert.strictEqual(r.images.length, 2);
  assert.ok(r.images.every((i) => i.mimeType === "image/png" && Buffer.from(i.data, "base64").equals(png)));
  const quiet = await call("lifelog_note_images", { note: "no1", pictures: false });
  assert.strictEqual(quiet.images.length, 0);
  assert.match(await ok("lifelog_note_images", { note: "no2" }), /has no images/);
  // Undo takes the line out again.
  await ok("lifelog_undo", {});
  assert.doesNotMatch(data().notes.find((x) => x.id === "no1").text, /^One\n!\[/);
});
let d0;

(async () => {
  for (const [name, fn] of tests) {
    try { await fn(); passed++; console.log("  ok - " + name); }
    catch (e) { console.error("  FAIL - " + name); console.error("    " + e.message); process.exitCode = 1; }
  }
  fs.rmSync(dir, { recursive: true, force: true });
  console.log(`\n${passed} test(s) passed.`);
})();

test("lifelog_pick draws only what could be started, and length bands judge each unit on its own", async () => {
  reset();
  await ok("lifelog_add_backlog_item", { title: "Celeste", category: "Games" });
  await ok("lifelog_add_backlog_item", { title: "Elden Ring", category: "Games" });
  await ok("lifelog_add_backlog_item", { title: "Gone Game", category: "Games" });
  const d = data();
  const by = (t) => d.backlog.find((b) => b.title === t);
  by("Celeste").length = "4 hrs";
  by("Elden Ring").length = "60 hrs";
  by("Dune").length = "600 pages";
  by("Gone Game").dropped = true;
  fs.writeFileSync(FILE, JSON.stringify(d, null, 2));
  const all = await ok("lifelog_pick", { count: 10 });
  assert.match(all, /Picked 4 of 4/);
  assert.doesNotMatch(all, /Gone Game/);
  const long = await ok("lifelog_pick", { length: "long", count: 10 });
  assert.match(long, /Elden Ring/);
  assert.match(long, /Dune/);
  assert.doesNotMatch(long, /Celeste/);
  assert.doesNotMatch(await ok("lifelog_backlog", { length: "medium" }), /Celeste|Elden|Dune/);
  assert.match(await ok("lifelog_pick", { length: "medium" }), /Nothing in the backlog/);
});

test("lifelog_backlog's starred, bought and price_alert stack like the Backlog's Show chips, and a category without Bought passes bought either way", async () => {
  reset();
  await ok("lifelog_add_backlog_item", { title: "Hades", category: "Games", starred: true });
  await ok("lifelog_add_backlog_item", { title: "Tunic", category: "Games", starred: true });
  await ok("lifelog_add_backlog_item", { title: "Dune", category: "Books", starred: true });
  await ok("lifelog_add_backlog_item", { title: "Celeste", category: "Games" });
  const d0 = data();
  for (const b of d0.backlog) if (b.title === "Hades" || b.title === "Celeste") b.bought = true;
  d0.categories.find((c) => c.name === "Books").showBought = false;
  fs.writeFileSync(FILE, JSON.stringify(d0, null, 2));
  const both = await ok("lifelog_backlog", { starred: true, bought: true });
  assert.match(both, /Hades/);
  assert.match(both, /Dune/);
  assert.doesNotMatch(both, /Tunic|Celeste/);
  assert.doesNotMatch(await ok("lifelog_backlog", { starred: true }), /Celeste/);
  const unbought = await ok("lifelog_backlog", { bought: false });
  assert.match(unbought, /Tunic/);
  assert.match(unbought, /Dune/);
  assert.doesNotMatch(unbought, /Hades|Celeste/);
  const d1 = data();
  Object.assign(d1.backlog.find((b) => b.title === "Tunic"), { mediaSource: "steam", mediaId: "553420", priceAlert: 15 });
  Object.assign(d1.backlog.find((b) => b.title === "Hades"), { mediaSource: "steam", mediaId: "1145360", priceAlert: 15 });
  fs.writeFileSync(FILE, JSON.stringify(d1, null, 2));
  const d2 = data();
  d2.backlog.find((b) => b.title === "Hades").length = "20 hrs";
  d2.backlog.find((b) => b.title === "Celeste").length = "8 hrs";
  fs.writeFileSync(FILE, JSON.stringify(d2, null, 2));
  const byLength = await ok("lifelog_backlog", { category: "Games", sort: "length" });
  assert.ok(byLength.indexOf("Celeste") < byLength.indexOf("Hades") && byLength.indexOf("Hades") < byLength.indexOf("Tunic"), byLength);
  const alerts = await ok("lifelog_backlog", { price_alert: true });
  assert.match(alerts, /Tunic/);
  assert.doesNotMatch(alerts, /Hades|Dune|Celeste/);
  const d3 = data();
  d3.backlog.find((b) => b.title === "Hades").externalRating = "93 Metacritic";
  d3.backlog.find((b) => b.title === "Dune").externalRating = "4.8 Hardcover";
  d3.backlog.find((b) => b.title === "Celeste").reviews = { opencritic: { score: 88 } };
  fs.writeFileSync(FILE, JSON.stringify(d3, null, 2));
  const byReviews = await ok("lifelog_backlog", { sort: "reviews" });
  assert.ok(byReviews.indexOf("Dune") < byReviews.indexOf("Hades") && byReviews.indexOf("Hades") < byReviews.indexOf("Celeste")
    && byReviews.indexOf("Celeste") < byReviews.indexOf("Tunic"), byReviews);
  assert.match(byReviews, /reviews 96\/100/);
});

test("Hardcover: the sync is shown by state without its token", async () => {
  reset();
  const d0 = data();
  d0.backlog.push({ id: "hc-dune", title: "Dune", category: "Books", startedAt: daysAgo(2), mediaSource: "hardcover", mediaId: "dune", createdAt: T, updatedAt: T });
  d0.backlog.push({ id: "hc-emma", title: "Emma", category: "Books", mediaSource: "hardcover", mediaId: "emma", createdAt: T, updatedAt: T });
  d0.settings.mediaKeys = { ...(d0.settings.mediaKeys || {}), hardcover: "HC_SECRET" };
  fs.writeFileSync(FILE, JSON.stringify(d0, null, 2));
  assert.match(await ok("lifelog_hardcover", {}), /isn't set up/);
  d0.settings.hardcover = { category: "Books", autoSyncDays: "open", username: "reader" };
  fs.writeFileSync(FILE, JSON.stringify(d0, null, 2));
  const shown = await ok("lifelog_hardcover", {});
  assert.doesNotMatch(shown, /HC_SECRET/);
  assert.match(shown, /keeps "Books" in step as @reader/);
  assert.match(shown, /Reading \(1\):\n- Dune/);
  assert.match(shown, /Want to read \(1\):\n- Emma/);
});

test("Health Connect: a habit is linked, shown, and unlinked with only its own ticks taken out", async () => {
  reset();
  const d0 = data();
  d0.habits.push({ id: "hw", name: "Walk", color: "#5b8cff", cadence: "daily", target: 1, order: 9, startedAt: daysAgo(20), marks: { [daysAgo(1)]: 1, [daysAgo(2)]: 1 }, createdAt: T, updatedAt: T });
  d0.settings.healthConnect = { filled: { hw: { [daysAgo(1)]: [1, 1] } } };
  fs.writeFileSync(FILE, JSON.stringify(d0, null, 2));
  assert.match(await ok("lifelog_health", {}), /No habit is linked/);
  await refused("lifelog_health_link", { habit: "Walk", from: "heart" }, /steps, workout, sleep or none/);
  assert.match(await ok("lifelog_health_link", { habit: "Walk", from: "steps", min: 9000 }), /9,000 steps a day/);
  let after = data();
  const w = after.habits.find((h) => h.id === "hw");
  assert.deepStrictEqual(w.health, { from: "steps", min: 9000 });
  assert.deepStrictEqual(w.marks, { [daysAgo(2)]: 1 }, "the old link's tick came out; the hand tick stayed");
  assert.match(await ok("lifelog_health", {}), /Walk: 9,000 steps a day/);
  assert.match(await ok("lifelog_health_link", { habit: "Walk", from: "none" }), /no longer ticks/);
  after = data();
  assert.ok(!("health" in after.habits.find((h) => h.id === "hw")));
});

test("Trello (Nov 2026): the connection is shown without its token, with each list's task list", async () => {
  reset();
  const d0 = data();
  const L = "a".repeat(24), B = "b".repeat(24);
  d0.settings.trello = { token: "TRELLO_SECRET", member: { id: "c".repeat(24), username: "reader" }, tick: "archive", lists: [{ id: L, name: "To do", board: B, boardName: "Home" }, { id: "d".repeat(24), name: "Later", board: B, boardName: "Home" }] };
  d0.notes.push({ id: "trello-" + L, kind: "list", text: "Home · To do", createdAt: T, updatedAt: T, trello: { list: L, board: B, cards: ["e".repeat(24)] },
    items: [{ id: "trello-" + "e".repeat(24), text: "Paint", trello: { card: "e".repeat(24), base: { name: "Paint", desc: "", due: null, done: false, labels: [] } } }, { id: "x", text: "Old", done: true, doneAt: T }] });
  fs.writeFileSync(FILE, JSON.stringify(d0, null, 2));
  const shown = await ok("lifelog_trello", {});
  assert.doesNotMatch(shown, /SECRET/);
  assert.match(shown, /signed in as @reader/);
  assert.match(shown, /archives its card/);
  assert.match(shown, /Home › To do: task list "Home · To do" \(trello-a+\), 1 open/);
  assert.match(shown, /Home › Later: comes in at the app's next sync/);
  assert.ok(data().notes.find((n) => n.id === "trello-" + L).items[0].trello.base, "reading keeps the link");
});

test("Trello boards (Nov 2026): a board's task list shows its lists as sections, and a task moves between them", async () => {
  reset();
  const d0 = data();
  const L = "a".repeat(24), L2 = "d".repeat(24), B = "b".repeat(24), C = "e".repeat(24);
  d0.settings.trello = { token: "tok", member: { id: "c".repeat(24), username: "reader" }, lists: [{ id: L, name: "To do", board: B, boardName: "Home" }, { id: L2, name: "Doing", board: B, boardName: "Home" }] };
  d0.notes.push({ id: "trello-board-" + B, kind: "list", text: "Home", createdAt: T, updatedAt: T, sections: [{ id: L, name: "To do" }, { id: L2, name: "Doing" }], trello: { board: B, lists: [L, L2], cards: [C] },
    items: [{ id: "trello-" + C, text: "Paint", section: L, trello: { card: C, board: B, base: { name: "Paint", desc: "", due: null, done: false, labels: [], list: L } } }] });
  fs.writeFileSync(FILE, JSON.stringify(d0, null, 2));
  const shown = await ok("lifelog_trello", {});
  assert.match(shown, /Home › To do: section of the board's task list "Home" \(trello-board-b+\), 1 open/);
  assert.match(shown, /Home › Doing: section of the board's task list "Home" \(trello-board-b+\), 0 open/);
  assert.match(await ok("lifelog_task_section", { list: "Home", task: "Paint", section: "doing" }), /is in Doing now; its card moves/);
  assert.strictEqual(data().notes.find((n) => n.id === "trello-board-" + B).items[0].section, L2);
  await refused("lifelog_task_section", { list: "Home", task: "Paint", section: "Someday" }, /It has: To do, Doing/);
  await ok("lifelog_add_task", { list: "Home", text: "Sand", section: "Doing" });
  assert.strictEqual(data().notes.find((n) => n.id === "trello-board-" + B).items.find((x) => x.text === "Sand").section, L2);
  await refused("lifelog_add_task", { list: "Home", text: "Prime", section: "Someday" }, /Its sections: To do, Doing/);
});

test("Trello (Dec 2026): a board's list has no tick of its own, and a checklist item moves under another card", async () => {
  reset();
  const d0 = data();
  const L = "a".repeat(24), B = "b".repeat(24), C = "e".repeat(24), C2 = "f".repeat(24), K = "9".repeat(24);
  d0.settings.trello = { token: "tok", send: true, member: { id: "c".repeat(24), username: "reader" }, lists: [{ id: L, name: "To do", board: B, boardName: "Home" }] };
  d0.notes.push({ id: "trello-board-" + B, kind: "list", text: "Home", createdAt: T, updatedAt: T, trello: { board: B, lists: [L], cards: [C, C2] },
    items: [{ id: "trello-" + C, text: "Paint", trello: { card: C, board: B, checks: [K], base: { name: "Paint", desc: "", due: null, done: false, labels: [] } } },
      { id: "trello-" + K, text: "Buy rollers", parent: "trello-" + C, trello: { check: K, checklist: "1".repeat(24), base: { name: "Buy rollers", done: false } } },
      { id: "trello-" + C2, text: "Shop", trello: { card: C2, board: B, base: { name: "Shop", desc: "", due: null, done: false, labels: [] } } }] });
  fs.writeFileSync(FILE, JSON.stringify(d0, null, 2));
  await refused("lifelog_list_task", { list: "Home", done: true }, /no tick of its own/);
  await refused("lifelog_update_task", { list: "Home", task: "Paint", under: "Shop" }, /isn't a subtask/);
  await refused("lifelog_update_task", { list: "Home", task: "Buy rollers", under: "Paint" }, /already under/);
  assert.match(await ok("lifelog_update_task", { list: "Home", task: "Buy rollers", under: "Shop" }), /moved under "Shop"/);
  const items = data().notes.find((n) => n.id === "trello-board-" + B).items;
  assert.deepStrictEqual(items.map((i) => i.text), ["Paint", "Shop", "Buy rollers"]);
  const moved = items[2];
  assert.strictEqual(moved.parent, "trello-" + C2);
  assert.ok(moved.trello && !moved.trello.check, "a new checklist item for the next sync to send");
  assert.ok(!items.some((i) => i.id === "trello-" + K), "the old one goes, so the sync deletes it on Trello");
});

test("Waypage (0.313.0): the reading log is shown without its token, and a review row is answered", async () => {
  reset();
  const d0 = data();
  d0.backlog.push({ id: "wp-c1", title: "Saltmarsh Letters", category: "Books", startedAt: daysAgo(2), waypageId: "c1", waypageProgress: 0.18, createdAt: T, updatedAt: T });
  d0.entries.push({ id: "e9", title: "Wren", category: "Books", year: 2025, month: 3, date: "2025-03", createdAt: T, updatedAt: T });
  d0.settings.waypage = { repo: "me/waypage-data", token: "github_pat_SECRET", kinds: { book: "Books" }, habit: "h1",
    review: { c2: { title: "Wren", author: "S. Haddad", kind: "book", progress: 1, finishedAt: "2026-11-10", reason: "logged", match: "entries:e9" } } };
  fs.writeFileSync(FILE, JSON.stringify(d0, null, 2));
  const shown = await ok("lifelog_waypage", {});
  assert.doesNotMatch(shown, /SECRET/);
  assert.match(shown, /Saltmarsh Letters \[Books\] 18%/);
  assert.match(shown, /To review \(1\):\n- Wren by S\. Haddad .*review id c2/);
  assert.match(await ok("lifelog_home", {}), /Saltmarsh Letters \[Books\] since .*, 18% in Waypage/);
  await refused("lifelog_waypage_review", { id: "nope", answer: "same" }, /No review row/);
  assert.match(await ok("lifelog_waypage_review", { id: "c2", answer: "add" }), /Added to the Timeline as a re-read: "Wren"/);
  const after = data();
  assert.strictEqual(after.entries.filter((e) => e.title === "Wren").length, 2);
  assert.deepStrictEqual(after.settings.waypage.review, {});
  assert.strictEqual(after.settings.waypage.seen.c2, true);
  assert.strictEqual(after.settings.waypage.token, "github_pat_SECRET", "the token stays where it was");
  await ok("lifelog_undo", {});
  assert.strictEqual(data().entries.filter((e) => e.title === "Wren").length, 1);
  assert.match(await ok("lifelog_waypage_unlink", { id: "wp-c1" }), /Unlinked/);
  assert.strictEqual(data().settings.waypage.never.c1, "Saltmarsh Letters");
  assert.match(await ok("lifelog_waypage", {}), /Kept out \(1\):\n- Saltmarsh Letters  \(waypage id c1\)/);
  await refused("lifelog_waypage_allow", { id: "zz" }, /isn't kept out/);
  assert.match(await ok("lifelog_waypage_allow", { id: "c1" }), /Allowed again/);
  assert.deepStrictEqual(data().settings.waypage.never, {});
});

test("Home (0.306.0): what the tab shows, the scratchpad and pinned notes", async () => {
  reset();
  const d0 = data();
  d0.backlog.find((b) => b.id === "b2").startedAt = daysAgo(3);
  d0.backlog.push({ id: "b9", title: "Big Game", category: "Games", releaseDate: Finance.addDaysStr(today, 5), releasePrecision: "day", createdAt: T, updatedAt: T });
  d0.backlog.push({ id: "b10", title: "Far Game", category: "Games", releaseDate: Finance.addDaysStr(today, 40), releasePrecision: "day", createdAt: T, updatedAt: T });
  fs.writeFileSync(FILE, JSON.stringify(d0, null, 2));
  const home = await ok("lifelog_home", {});
  assert.match(home, /In progress \(1\):\n- Dune \[Books\] since /);
  assert.match(home, new RegExp(`- ${Finance.addDaysStr(today, 5)} · Big Game \\[Games\\] release`));
  assert.doesNotMatch(home, /Far Game/);
  assert.match(home, /Habits left today: Read/);
  assert.match(home, /Scratchpad:\n\(empty\)/);
  assert.match(home, /Pinned notes \(0\):/);
  assert.match(home, new RegExp(`\\nYear so far \\(${today.slice(0, 4)}\\): \\d+ finished.* \\d+ tasks done, .* spent\\.`));
  assert.match(home, /\nLedger: \d{4}-\d{2} so far /);
  assert.match(home, /\nLatest:\n- /);
  await ok("lifelog_set_scratchpad", { text: "Buy stamps" });
  await ok("lifelog_set_scratchpad", { text: "Call Sam" });
  assert.strictEqual(data().settings.scratchpad, "Buy stamps\nCall Sam");
  await ok("lifelog_undo", {});
  assert.strictEqual(data().settings.scratchpad, "Buy stamps");
  await ok("lifelog_set_scratchpad", { mode: "clear" });
  assert.strictEqual(data().settings.scratchpad, undefined);
  await refused("lifelog_set_scratchpad", { text: "  " }, /Give the text/);
  assert.match(await ok("lifelog_pin_note", { note: "Plan" }), /^Pinned "Plan" to Home/);
  assert.strictEqual(data().notes.find((n) => n.id === "no1").pinned, true);
  assert.match(await ok("lifelog_home", {}), /Pinned notes \(1\):\n- Plan \[Ideas\] \(pinned to Home\)/);
  await ok("lifelog_pin_note", { note: "no1", pinned: false });
  assert.strictEqual(data().notes.find((n) => n.id === "no1").pinned, undefined);
});

test("note links and templates: links out, linked from, and new notes from a template", async () => {
  reset();
  await ok("lifelog_add_note", { title: "Trip", text: "See [[plan]] and [[Doodle]] and [[Nowhere]]" });
  const links = await ok("lifelog_note_links", { note: "Trip" });
  assert.match(links, /\[\[plan\]\] → note "Plan" \(no1\)/);
  assert.match(links, /\[\[Doodle\]\] → board "Doodle" \(bd2\)/);
  assert.match(links, /\[\[Nowhere\]\] → missing/);
  assert.match(await ok("lifelog_note_links", { note: "no1" }), /Linked from \(1\):\n- "Trip" \(.+\): See plan and Doodle and Nowhere/);
  assert.match(await ok("lifelog_set_template", { note: "no1", copy: true }), /^Saved a template copy of "Plan"/);
  const tpl = data().notes.find((n) => n.template);
  assert.strictEqual(tpl.text, "Ship the bridge");
  assert.strictEqual(data().notes.find((n) => n.id === "no1").template, undefined);
  assert.doesNotMatch(await ok("lifelog_notes", {}), /\(template\)/);
  assert.match(await ok("lifelog_notes", { templates: true }), /Plan \[Ideas\] \(template\)/);
  assert.match(await ok("lifelog_templates", {}), /^1 templates/);
  await refused("lifelog_add_note_from_template", { template: "no1" }, /isn't a template/);
  assert.match(await ok("lifelog_add_note_from_template", { template: tpl.id, text: "Extra" }), /^Made a new note from the template "Plan"/);
  const fresh = data().notes[0];
  assert.deepStrictEqual([fresh.category, fresh.template, fresh.text], ["Ideas", undefined, "Ship the bridge\n\nExtra"]);
  assert.match(await ok("lifelog_set_template", { note: "no1", template: false }), /already an ordinary note/);
});

test("a board's text links to a note or board, shown with the board and taken off again", async () => {
  reset();
  assert.match(await ok("lifelog_link_board_text", { board: "Kitchen plan", text: "island", to_note: "Plan" }), /^Linked "Island here" on "Kitchen plan" to the note "Plan"/);
  assert.strictEqual(boards().find((b) => b.id === "bd1").elements[0].ln, "note:no1");
  assert.match(await ok("lifelog_boards", { board: "bd1" }), /Links \(tapping the icon opens them\):\n- "Island here" → note "Plan" \(no1\)/);
  await ok("lifelog_link_board_text", { board: "bd1", text: "Island here", to_board: "Doodle" });
  assert.strictEqual(boards().find((b) => b.id === "bd1").elements[0].ln, "board:bd2");
  await refused("lifelog_link_board_text", { board: "bd1", text: "nowhere", to_board: "Doodle" }, /No text on "Kitchen plan"/);
  await refused("lifelog_link_board_text", { board: "bd1", text: "island" }, /Give to_note, to_board/);
  await ok("lifelog_link_board_text", { board: "bd1", text: "island", remove: true });
  assert.strictEqual(boards().find((b) => b.id === "bd1").elements[0].ln, undefined);
});

test("cards, players and Home panels go on a board and are listed with it", async () => {
  reset();
  assert.match(await ok("lifelog_add_to_board", { board: "Doodle", note: "Plan" }), /^Put a card of "Plan" on "Doodle"/);
  assert.match(await ok("lifelog_add_to_board", { board: "Doodle", note: "no2", task: "eggs" }), /^Put a card of the task "Eggs" on "Doodle"/);
  assert.match(await ok("lifelog_add_to_board", { board: "Doodle", player_url: "https://youtu.be/dQw4w9WgXcQ" }), /^Put a YouTube player on "Doodle"/);
  assert.match(await ok("lifelog_add_to_board", { board: "Doodle", panel: "calendar" }), /^Put Home's Calendar panel on "Doodle"/);
  await refused("lifelog_add_to_board", { board: "Doodle", player_url: "https://example.com/v" }, /isn't a YouTube/);
  await refused("lifelog_add_to_board", { board: "Doodle", note: "Plan", panel: "calendar" }, /Give one of/);
  await refused("lifelog_add_to_board", { board: "Doodle", note: "Plan", task: "x" }, /tasks list/);
  const els = boards().find((b) => b.id === "bd2").elements;
  assert.deepStrictEqual(els.map((e) => e.t), ["card", "card", "embed", "panel"]);
  assert.ok(els.every((e) => e.x2 === e.x + e.w && e.y2 === e.y + e.h));
  assert.ok(els[1].x > els[0].x, "each goes to the right of what's there");
  const text = await ok("lifelog_boards", { board: "bd2" });
  assert.match(text, /Cards, players and panels \(shown live\):\n- a card of the note "Plan" \(no1\)/);
  assert.match(text, /- a card of the task "Eggs" in "" \[ \] \(no2\)/);
  assert.match(text, /- a player: https:\/\/youtu\.be\/dQw4w9WgXcQ/);
  assert.match(text, /- Home's Calendar panel, live/);
});

test("Home's scratch board: shown on Home, marked in the list, and kept as a board", async () => {
  reset();
  const doc = JSON.parse(fs.readFileSync(BOARDS, "utf8"));
  doc.boards.push({ id: "bd9", name: "Scratchpad", scratch: true, createdAt: T, updatedAt: T,
    elements: [{ id: "x1", t: "text", c: "ink", sw: 2, x: 0, y: 0, text: "Desk by the window" }] });
  fs.writeFileSync(BOARDS, JSON.stringify(doc));
  assert.match(await ok("lifelog_home", {}), /Scratch board \(Board mode\): 1 elements; text: Desk by the window {2}\(bd9\)/);
  assert.match(await ok("lifelog_boards", {}), /Scratchpad \(Home's scratch board, not in the Boards list\)/);
  await refused("lifelog_update_board", { board: "Doodle", keep: true }, /already in the Boards list/);
  await ok("lifelog_update_board", { board: "bd9", keep: true, name: "Desk ideas" });
  const b = boards().find((x) => x.id === "bd9");
  assert.deepStrictEqual([b.name, b.scratch], ["Desk ideas", undefined]);
  assert.doesNotMatch(await ok("lifelog_home", {}), /Scratch board/);
});
