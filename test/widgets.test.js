// Zero-dependency tests for src/widgets.js's pure half — `node test/widgets.test.js`.
//
// The widgets are native and can't be run here, but what they are shown and
// what their ticks do to your data are decided in JavaScript, and those are
// the two ways they could quietly be wrong.
const assert = require("assert");
global.window = {};
require("../src/widgets.js");
const W = global.window.LifeLogWidgets;

let passed = 0;
function test(name, fn) {
  try { fn(); passed++; console.log("  ok - " + name); }
  catch (e) { console.error("  FAIL - " + name); console.error("    " + e.message); process.exitCode = 1; }
}

const TODAY = "2026-09-24";
const data = () => ({
  habits: [
    { id: "h2", name: "Run", order: 1, target: 1, cadence: { days: [2, 4] }, startedAt: "2026-01-01", marks: { "2026-01-05": 1, "2026-09-23": 1 } },
    { id: "h1", name: "Read", order: 0, target: 3, cadence: "daily", startedAt: "2026-01-01", marks: { [TODAY]: 2 } },
    { id: "h3", name: "Old", order: 2, archivedAt: "2026-05-01", marks: {} },
  ],
  // The widget's to-dos are list notes' items since 0.197.0.
  notes: [
    { id: "Lg", kind: "list", text: "To-do", createdAt: "2026-01-01", items: [
      { id: "t2", text: "Call mum" }, { id: "t3", text: "Done already", done: true, doneAt: "2026-09-20T00:00:00.000Z" }] },
    { id: "Lw", kind: "list", text: "Work", category: "Work", createdAt: "2026-01-02", items: [{ id: "t4", text: "Taxes" }] },
    { id: "Le", kind: "list", text: "Errands", category: "Errands", createdAt: "2026-01-03", items: [
      { id: "t5", text: "Bread" }, { id: "t1", text: "Milk" }] },
    { id: "Lf", kind: "list", text: "Later", fav: true, createdAt: "2026-05-01", items: [{ id: "t6", text: "Someday" }] },
    { id: "N", text: "A plain note is no one's to-do" },
  ],
  noteCategories: [{ name: "Work", color: "#ff0000" }, { name: "Errands", color: "#00ff00" }],
});
const allItems = (d) => d.notes.flatMap((n) => n.items || []);

console.log("\nwhat the widgets are shown");

test("habits in the app's order, archived ones left out", () => {
  const s = W.snapshotOf(data(), { today: TODAY });
  assert.deepStrictEqual(s.habits.map((h) => h.id), ["h1", "h2"]);
});

test("each habit carries what the widget needs to work out today by itself", () => {
  const [read, run] = W.snapshotOf(data(), { today: TODAY }).habits;
  assert.strictEqual(read.days, null, "daily is every day");
  assert.deepStrictEqual(run.days, [2, 4]);
  assert.strictEqual(read.target, 3);
  assert.strictEqual(run.startedAt, "2026-01-01");
});

test("only the last week of marks, not a habit's whole history", () => {
  const [read, run] = W.snapshotOf(data(), { today: TODAY }).habits;
  assert.deepStrictEqual(read.marks, { [TODAY]: 2 });
  assert.deepStrictEqual(run.marks, { "2026-09-23": 1 });
});

test("a panel per list: favourites first, then oldest first; each list's own order, finished at its foot", () => {
  const s = W.snapshotOf(data(), { today: TODAY });
  assert.deepStrictEqual(s.todos.map((t) => t.id), ["t6", "t2", "t3", "t4", "t5", "t1"]);
  assert.deepStrictEqual(s.todos.map((t) => t.category), ["Later", "To-do", "To-do", "Work", "Errands", "Errands"]);
  assert.deepStrictEqual(s.todos.filter((t) => t.done).map((t) => t.id), ["t3"]);
  assert.deepStrictEqual(s.doneCount, { "To-do": 1 });
});

// ---------- the Backlog widgets (0.277.0) ----------
const BACKLOG = {
  categories: [{ name: "Games", color: "#3fb950" }, { name: "TV", color: "#58a6ff" }],
  backlog: [
    { id: "u1", title: "Later Game", category: "Games", releaseDate: "2026-11-20", releasePrecision: "day" },
    { id: "u2", title: "Soon Game", category: "Games", releaseDate: "2026-10-19", releasePrecision: "day", priority: 1 },
    { id: "u3", title: "Vague Game", category: "Games", releaseDate: "2026-12", releasePrecision: "month" },
    { id: "u4", title: "Show", category: "TV", nextAt: "2026-10-19", nextLabel: "S2E4" },
    { id: "u5", title: "Dropped Game", category: "Games", releaseDate: "2026-10-18", releasePrecision: "day", dropped: true },
    { id: "u6", title: "Out Already", category: "Games", releaseDate: "2026-09-01", releasePrecision: "day" },
    { id: "p1", title: "Playing", category: "Games", startedAt: "2026-10-10", startedText: "10 Oct", length: "30 hrs" },
    { id: "p2", title: "Watching", category: "TV", startedAt: "2026-10-15" },
    { id: "p3", title: "Not really", category: "TV", startedAt: "yes" },
  ],
};
// Stand-ins for backlog.js's, in the shape they answer: the day something
// is next out (the first day of a vague window), and the row's words.
const upcomingAt = (b) => b.nextAt || (b.releasePrecision === "month" ? b.releaseDate + "-01" : b.releaseDate || "");
const releaseLabel = (b) => b.releasePrecision === "month" ? "Sometime in Dec 2026" : b.releaseDate;

test("upcoming: what's out from today on, soonest first, starred ahead on a shared day; dropped and past left out", () => {
  const s = W.snapshotOf(BACKLOG, { today: TODAY, upcomingAt, releaseLabel });
  assert.deepStrictEqual(s.upcoming.map((r) => r.id), ["u2", "u4", "u1", "u3"]);
  assert.deepStrictEqual(s.upcoming[0], { id: "u2", title: "Soon Game", category: "Games", color: "#3fb950", day: "2026-10-19", dayText: "19 Oct", exact: true, when: "", label: "", starred: true });
});

test("upcoming: a next episode carries its label; a vague date carries the app's words, trimmed", () => {
  const s = W.snapshotOf(BACKLOG, { today: TODAY, upcomingAt, releaseLabel });
  const show = s.upcoming.find((r) => r.id === "u4"), vague = s.upcoming.find((r) => r.id === "u3");
  assert.deepStrictEqual([show.exact, show.label, show.day], [true, "S2E4", "2026-10-19"]);
  assert.deepStrictEqual([vague.exact, vague.when, vague.day], [false, "Dec 2026", "2026-12-01"]);
});

test("in progress: started items, latest first, with the category's colour and the length; a bad day is not started", () => {
  const s = W.snapshotOf(BACKLOG, { today: TODAY, upcomingAt, releaseLabel });
  assert.deepStrictEqual(s.inProgress, [
    { id: "p2", title: "Watching", category: "TV", color: "#58a6ff", startedAt: "2026-10-15", startedText: "15 Oct", length: "" },
    { id: "p1", title: "Playing", category: "Games", color: "#3fb950", startedAt: "2026-10-10", startedText: "10 Oct", length: "30 hrs" },
  ]);
});

test("without the app's helpers the Backlog widgets get empty lists, never a throw", () => {
  const s = W.snapshotOf(BACKLOG, { today: TODAY });
  assert.deepStrictEqual(s.upcoming, []);
  assert.strictEqual(s.inProgress.length, 2);
});

test("two lists with one title stay two panels", () => {
  const d = data();
  d.notes.push({ id: "L2", kind: "list", text: "Work", createdAt: "2026-06-01", items: [{ id: "x", text: "Other work" }] });
  const s = W.snapshotOf(d, { today: TODAY });
  assert.deepStrictEqual([...new Set(s.todos.map((t) => t.category))], ["Later", "To-do", "Work", "Errands", "Work (2)"]);
});

test("finished ones newest first, as the panel shows them, and only the latest few", () => {
  const items = [];
  for (let i = 0; i < W.DONE_PER_PANEL + 5; i++) {
    items.push({ id: "d" + i, text: "x", done: true, doneAt: "2026-09-" + String(1 + (i % 28)).padStart(2, "0") + "T00:00:" + String(i % 60).padStart(2, "0") + ".000Z" });
  }
  items.push({ id: "newest", text: "y", done: true, doneAt: "2026-09-30T00:00:00.000Z" });
  const s = W.snapshotOf({ notes: [{ id: "L", kind: "list", text: "Done pile", items }] }, { today: TODAY });
  assert.strictEqual(s.todos[0].id, "newest");
  assert.strictEqual(s.todos.length, W.DONE_PER_PANEL);
  // The line under the list still counts every one of them.
  assert.strictEqual(s.doneCount["Done pile"], W.DONE_PER_PANEL + 6);
});

test("a list in a category brings the category's colour", () => {
  const s = W.snapshotOf(data(), { today: TODAY });
  assert.strictEqual(s.todos.find((t) => t.id === "t4").color, "#ff0000");
  // An empty string, never null: Android's org.json reads a null as "null".
  assert.strictEqual(s.todos.find((t) => t.id === "t2").color, "");
});

test("the quick-add buttons are passed through as given", () => {
  assert.deepStrictEqual(W.snapshotOf(data(), { today: TODAY, actions: ["add-note"] }).actions, ["add-note"]);
});

test("a weekly goal sends its whole week of marks, its period and when it began (0.300.0)", () => {
  const d = data();
  d.habits.push({ id: "g", name: "Gym", color: "#f66151", period: "week", target: 3, unit: "min", startedAt: "2026-01-01", order: 9,
    marks: { "2026-08-01": 1, [TODAY]: 1 } });
  const g = W.snapshotOf(d, { today: TODAY }).habits.find((h) => h.id === "g");
  assert.strictEqual(g.period, "week");
  assert.strictEqual(g.unit, "min");
  assert.ok(g.periodFrom <= TODAY && g.periodFrom.length === 10);
  assert.ok(!("2026-08-01" in g.marks));
  assert.strictEqual(g.marks[TODAY], 1);
});

test("a log with no habits or to-dos at all still makes a snapshot", () => {
  const s = W.snapshotOf({}, { today: TODAY });
  assert.deepStrictEqual([s.habits, s.todos], [[], []]);
});

console.log("\nticks coming back from a widget");

test("a habit tick sets that day's mark", () => {
  const d = data();
  assert.strictEqual(W.applyQueue(d, [{ kind: "habit", id: "h2", date: TODAY, value: 1 }]), 1);
  assert.strictEqual(d.habits[0].marks[TODAY], 1);
});

test("unticking removes the mark rather than storing a zero", () => {
  const d = data();
  W.applyQueue(d, [{ kind: "habit", id: "h1", date: TODAY, value: 0 }]);
  // Its only mark, so the map goes too — habits.js's own tick does the same.
  assert.ok(!("marks" in d.habits[1]), JSON.stringify(d.habits[1]));
});

test("a tick that changes nothing isn't counted, so no save is made for it", () => {
  const d = data();
  assert.strictEqual(W.applyQueue(d, [{ kind: "habit", id: "h1", date: TODAY, value: 2 }]), 0);
});

test("a to-do ticked on the widget is done as of when it was ticked", () => {
  const d = data();
  W.applyQueue(d, [{ kind: "todo", id: "t1", done: true, at: "2026-09-24T08:00:00.000Z" }]);
  const t = allItems(d).find((x) => x.id === "t1");
  assert.strictEqual(t.done, true);
  assert.strictEqual(t.doneAt, "2026-09-24T08:00:00.000Z");
});

test("a task reminder's Done ticks only the round it rang for (0.317.0)", () => {
  const d = data();
  const t = allItems(d).find((x) => x.id === "t1");
  t.date = "2026-09-25";
  assert.strictEqual(W.applyQueue(d, [{ kind: "todo", id: "t1", done: true, due: "2026-09-24" }]), 0);
  assert.ok(!t.done);
  assert.strictEqual(W.applyQueue(d, [{ kind: "todo", id: "t1", done: true, due: "2026-09-25" }]), 1);
  assert.strictEqual(t.done, true);
});

test("unticking a to-do clears it the way the app does", () => {
  const d = data();
  W.applyQueue(d, [{ kind: "todo", id: "t3", done: false }]);
  const t = allItems(d).find((x) => x.id === "t3");
  assert.ok(!("done" in t) && !("doneAt" in t));
});

test("a tick for something deleted since is dropped, not recreated", () => {
  const d = data();
  const n = W.applyQueue(d, [
    { kind: "todo", id: "nope", done: true },
    { kind: "habit", id: "nope", date: TODAY, value: 1 },
    { kind: "habit", id: "h1", date: "not a date", value: 1 },
  ]);
  assert.strictEqual(n, 0);
  assert.strictEqual(allItems(d).length, 6);
});

console.log("\nwhat the note widgets are shown");

test("every kind of note, a list as its title and open items, with its category's colour", () => {
  const snap = W.snapshotOf(data(), { today: TODAY });
  const byId = Object.fromEntries(snap.notes.map((n) => [n.id, n]));
  assert.deepStrictEqual(byId.Lg.items, ["Call mum"]);
  assert.strictEqual(byId.Lg.open, 1);
  assert.strictEqual(byId.Lw.color, "#ff0000");
  assert.strictEqual(byId.N.kind, "text");
  assert.strictEqual(snap.noteCount, 5);
  assert.deepStrictEqual(snap.noteCats.map((c) => c.name), ["Work", "Errands"]);
});

test("the to-do widget is told every list, empty ones too, and each row its list", () => {
  const d = data();
  d.notes.push({ id: "Lx", kind: "list", text: "Nothing yet", createdAt: "2026-06-01", items: [] });
  const snap = W.snapshotOf(d, { today: TODAY });
  assert.deepStrictEqual(snap.lists.map((l) => l.id), ["Lf", "Lg", "Lw", "Le", "Lx"]);
  assert.strictEqual(snap.lists.find((l) => l.id === "Lw").color, "#ff0000");
  assert.ok(snap.todos.every((t) => t.list && snap.lists.some((l) => l.id === t.list && l.name === t.category)));
});

test("a plain note's title travels with it", () => {
  const d = data();
  d.notes.push({ id: "T", title: "Idea", text: "", createdAt: "2026-09-01" });
  assert.strictEqual(W.snapshotOf(d, { today: TODAY }).notes.find((n) => n.id === "T").title, "Idea");
});

test("a habit you avoid goes with its limit, and no reminder", () => {
  const d = data();
  d.habits.push({ id: "h9", name: "No coffee", order: 3, avoid: true, limit: 1, startedAt: "2026-01-01" });
  const h = W.snapshotOf(d, { today: TODAY, remindAt: () => "08:00" }).habits.find((x) => x.id === "h9");
  assert.strictEqual(h.avoid, true);
  assert.strictEqual(h.limit, 1);
  assert.strictEqual(h.remind, "");
});

test("a long note is cut to what a widget can show", () => {
  const d = data();
  d.notes.push({ id: "long", text: "x".repeat(5000), createdAt: "2026-09-01" });
  const n = W.snapshotOf(d, { today: TODAY }).notes.find((x) => x.id === "long");
  assert.strictEqual(n.text.length, W.NOTE_CHARS);
  assert.ok(n.text.endsWith("…"));
});

test("past the budget the oldest go first, but a pinned note always travels", () => {
  const d = { notes: [] };
  for (let i = 0; i < 1000; i++) d.notes.push({ id: "n" + i, text: "y".repeat(300), createdAt: "2020-01-01T00:00:" + String(i % 60).padStart(2, "0") + "Z" });
  d.notes.push({ id: "old", text: "the pinned one", createdAt: "2001-01-01" });
  const plain = W.snapshotOf(d, { today: TODAY });
  assert.ok(plain.notes.length < d.notes.length && !plain.notes.some((n) => n.id === "old"));
  assert.ok(JSON.stringify(plain.notes).length <= W.NOTES_BUDGET + 500);
  const pinned = W.snapshotOf(d, { today: TODAY, pins: ["old"] });
  assert.strictEqual(pinned.notes[0].id, "old");
});

test("an iOS widget's link is the action Android's widgets send, id and all", () => {
  // What LLLink.action builds in native/widgets/ios/Shared/LifeLogShared.swift.
  const link = (a) => "lifelog://action/" + encodeURI(a);
  for (const a of ["add-note", "open-habits", "open-habit:h1", "add-todo:list-7", "open-note:n 2", "open-finance"]) {
    assert.strictEqual(W.actionOfUrl(link(a)), a);
  }
  assert.strictEqual(W.actionOfUrl("https://example.com/action/add-note"), "");
  assert.strictEqual(W.actionOfUrl("lifelog://action/%E0%A4%A"), "", "a broken link opens nothing rather than throwing");
});

test("a Google Wallet payment's Add becomes an expense, once, filed where that merchant was last time", () => {
  const d = {
    financeCategories: [{ name: "Food" }, { name: "Coffee" }],
    financeEntries: [
      { id: "f1", date: "2026-08-01", amount: 12, category: "Food", note: "Starbucks" },
      { id: "f2", date: "2026-09-01", amount: 14, category: "Coffee", note: "starbucks " },
    ],
  };
  const item = { kind: "expense", id: "p1", date: TODAY, amount: "45.90", note: "Starbucks", at: "2026-09-24T08:00:00.000Z" };
  assert.strictEqual(W.applyQueue(d, [item]), 1);
  assert.deepStrictEqual(d.financeEntries[2], { id: "p1", date: TODAY, amount: 45.9, category: "Coffee", createdAt: "2026-09-24T08:00:00.000Z", note: "Starbucks" });
  assert.strictEqual(W.applyQueue(d, [item]), 0, "drained twice, added once");
  W.applyQueue(d, [{ kind: "expense", id: "p2", date: TODAY, amount: "3" }, { kind: "expense", id: "p3", date: TODAY, amount: "0" }]);
  assert.strictEqual(d.financeEntries.length, 4, "a zero is dropped");
  assert.strictEqual(d.financeEntries[3].category, "Food", "a new merchant gets the first category");
  assert.strictEqual(d.financeEntries[3].note, undefined);
  const empty = {};
  W.applyQueue(empty, [{ kind: "expense", id: "p4", date: TODAY, amount: "5", note: "Kiosk" }]);
  assert.strictEqual(empty.financeEntries[0].category, "Other");
});

test("a Wallet payment keeps the subcategory its merchant was filed under; filingFor finds plans and skips gone categories", () => {
  const d = {
    financeCategories: [{ name: "Food", subs: [{ name: "Coffee" }] }, { name: "Home" }],
    financeEntries: [
      { id: "f1", date: "2026-08-01", amount: 12, category: "Food", subcategory: "Coffee", note: "Aroma" },
      { id: "f2", date: "2026-09-01", amount: 9, category: "Gone", note: "aroma" },
    ],
    recurringExpenses: [{ id: "r1", startDate: "2026-01-01", interval: "monthly", amount: 35, category: "Home", note: "Gym" }],
  };
  W.applyQueue(d, [{ kind: "expense", id: "p1", date: TODAY, amount: "14", note: "Aroma" }]);
  assert.deepStrictEqual([d.financeEntries[2].category, d.financeEntries[2].subcategory], ["Food", "Coffee"]);
  assert.deepStrictEqual(W.filingFor(d, " gym "), { category: "Home", subcategory: "", date: "2026-01-01" });
  assert.strictEqual(W.filingFor(d, "Kiosk"), null);
  assert.strictEqual(W.filingFor(d, ""), null);
});

test("the snapshot says the home currency, so the phone knows which payments it can add by itself", () => {
  assert.strictEqual(W.snapshotOf({ settings: { currency: "EUR" } }, { today: TODAY }).currency, "EUR");
  assert.strictEqual(W.snapshotOf({}, { today: TODAY }).currency, "ILS");
});

test("a link's query stays encoded for runAction, so a merchant with & in it stays whole", () => {
  assert.strictEqual(W.actionOfUrl("lifelog://action/add-expense?amount=4.50&note=A%26B"), "add-expense?amount=4.50&note=A%26B");
});

console.log("\nthe quick-add window");

test("the snapshot carries what the window picks from: timeline and Ledger categories, subs, the currency's sign", () => {
  const s = W.snapshotOf({
    categories: [{ name: "Games", color: "#112233" }, { name: "Books" }],
    financeCategories: [{ name: "Food", color: "#445566", subs: [{ name: "Coffee" }] }],
  }, { today: TODAY, currencySymbol: "₪" });
  assert.deepStrictEqual(s.entryCats, [{ name: "Games", color: "#112233" }, { name: "Books", color: "" }]);
  assert.deepStrictEqual(s.financeCats, [{ name: "Food", color: "#445566", subs: ["Coffee"] }]);
  assert.strictEqual(s.currencySymbol, "₪");
});

const quickData = () => ({
  ...data(),
  categories: [{ name: "Games" }, { name: "Books" }],
  financeCategories: [{ name: "Food", subs: [{ name: "Coffee" }] }, { name: "Home" }],
  entries: [], backlog: [], financeEntries: [],
});

test("an entry lands on its month and day, rated, in its category; once however often it's drained", () => {
  const d = quickData();
  const it = { kind: "entry", id: "q1", title: " Hades ", category: "Games", date: "2026-09-23", rating: 4, notes: "Great", at: "2026-09-24T08:00:00.000Z" };
  assert.strictEqual(W.applyQueue(d, [it]), 1);
  assert.strictEqual(W.applyQueue(d, [it]), 0);
  assert.deepStrictEqual(d.entries, [{ id: "q1", title: "Hades", category: "Games", createdAt: "2026-09-24T08:00:00.000Z", notes: "Great", year: 2026, month: 9, date: "2026-09", day: 23, rating: 4 }]);
});

test("a category deleted since falls back to the first; no title or date is skipped", () => {
  const d = quickData();
  W.applyQueue(d, [
    { kind: "entry", id: "q1", title: "Dune", category: "Gone", date: TODAY },
    { kind: "entry", id: "q2", title: "", category: "Books", date: TODAY },
    { kind: "entry", id: "q3", title: "No date", category: "Books" },
  ]);
  assert.deepStrictEqual(d.entries.map((e) => [e.id, e.category]), [["q1", "Games"]]);
});

test("a backlog item can come starred", () => {
  const d = quickData();
  W.applyQueue(d, [{ kind: "backlog", id: "b1", title: "Outer Wilds", category: "Games", starred: true }, { kind: "backlog", id: "b2", title: "Piranesi", category: "Books" }]);
  assert.deepStrictEqual(d.backlog.map((b) => [b.title, b.category, b.priority]), [["Outer Wilds", "Games", 1], ["Piranesi", "Books", undefined]]);
});

test("a note goes on top, with its title and a category that still exists", () => {
  const d = quickData();
  W.applyQueue(d, [{ kind: "note", id: "n1", text: "Idea", title: "Later", category: "Work", at: "2026-09-24T08:00:00.000Z" }, { kind: "note", id: "n2", text: "", title: "Empty" }]);
  assert.deepStrictEqual(d.notes[0], { id: "n1", text: "Idea", createdAt: "2026-09-24T08:00:00.000Z", editedAt: "2026-09-24T08:00:00.000Z", title: "Later", category: "Work" });
  assert.ok(!d.notes.some((n) => n.id === "n2"));
});

test("a list item goes after the list's open items, and a tick on it in the same queue lands too", () => {
  const d = quickData();
  W.applyQueue(d, [{ kind: "item", id: "i1", list: "Lg", text: "Eggs" }, { kind: "todo", id: "i1", done: true, at: "2026-09-24T09:00:00.000Z" }, { kind: "item", id: "i2", list: "Gone", text: "Lost" }]);
  const lg = d.notes.find((n) => n.id === "Lg");
  assert.deepStrictEqual(lg.items.map((i) => i.id), ["t2", "i1", "t3"]);
  assert.strictEqual(lg.items[1].done, true);
});

test("the window's expense keeps the category and sub it picked; Auto files it as Wallet's would", () => {
  const d = quickData();
  d.financeEntries.push({ id: "old", date: "2026-09-01", amount: 3, category: "Home", note: "Kiosk" });
  W.applyQueue(d, [
    { kind: "expense", id: "x1", date: TODAY, amount: "12,5", note: "Aroma", category: "Food", subcategory: "Coffee", from: "quick" },
    { kind: "expense", id: "x2", date: TODAY, amount: "4", note: "Kiosk", from: "quick" },
    { kind: "expense", id: "x3", date: TODAY, amount: "4", category: "Food", subcategory: "Gone", from: "quick" },
  ]);
  const by = (id) => d.financeEntries.find((f) => f.id === id);
  assert.deepStrictEqual([by("x1").amount, by("x1").category, by("x1").subcategory], [12.5, "Food", "Coffee"]);
  assert.strictEqual(by("x2").category, "Home");
  assert.deepStrictEqual([by("x3").category, by("x3").subcategory], ["Food", undefined]);
});

// Tasks (0.317.0): loaded last, so the tests above see the widgets as
// they work without tasks.js.
require("../src/tasks.js");
test("a task row carries its day, time, priority and whether it repeats; the words stay its own", () => {
  const d = { notes: [{ id: "L", kind: "list", text: "Trip", createdAt: "2026-01-01", items: [
    { id: "a", text: "Book", date: "2026-09-23", time: "18:00", priority: 1, repeat: { every: 1, unit: "week" } },
    { id: "d", text: "Plain" }] }] };
  const s = W.snapshotOf(d, { today: TODAY });
  assert.deepStrictEqual(s.todos.map((r) => r.id), ["a", "d"]);
  const a = s.todos[0];
  assert.deepStrictEqual([a.text, a.date, a.time, a.priority, a.meta], ["Book", "2026-09-23", "18:00", 1, "repeats"]);
  assert.deepStrictEqual(Object.keys(s.todos[1]).sort(), ["category", "color", "done", "id", "list", "text"]);
});
test("a list's heading carries the list's own tick, day, priority and repeat (0.318.0)", () => {
  const d = { notes: [
    { id: "L", kind: "list", text: "Trip", createdAt: "2026-01-01", date: "2026-09-23", time: "09:00", priority: 2, repeat: { every: 1, unit: "week" }, items: [] },
    { id: "M", kind: "list", text: "Done list", createdAt: "2026-01-02", done: true, priority: 1, items: [] },
    { id: "N", kind: "list", text: "Plain", createdAt: "2026-01-03", items: [] }] };
  const s = W.snapshotOf(d, { today: TODAY });
  const [l, m, n] = s.lists;
  assert.deepStrictEqual([l.date, l.time, l.priority, l.meta, !!l.done], ["2026-09-23", "09:00", 2, "repeats", false]);
  assert.ok(l.dateText);
  assert.deepStrictEqual([m.done, m.priority], [true, undefined]);
  assert.deepStrictEqual(Object.keys(n).sort(), ["color", "id", "name"]);
});
test("a Trello board's heading says it has no tick (2026-12-15)", () => {
  const d = { notes: [{ id: "B", kind: "list", text: "Board", createdAt: "2026-01-01", trello: { board: "b1" }, items: [] },
    { id: "N", kind: "list", text: "Plain", createdAt: "2026-01-02", items: [] }] };
  const [b, n] = W.snapshotOf(d, { today: TODAY }).lists;
  assert.strictEqual(b.noTick, true);
  assert.strictEqual(n.noTick, undefined);
});
test("a task row and a list heading carry what the app's task line shows (0.319.1)", () => {
  const d = { noteCategories: [{ name: "Admin", color: "#7c3aed" }], notes: [{ id: "L", kind: "list", text: "Move", category: "Home", createdAt: "2026-01-01",
    date: "2026-09-25", deadline: "2026-09-27", note: "## Boxes first\nthen the rest", items: [
    { id: "a", text: "Book", date: "2026-09-23", remind: 30, repeat: { every: 1, unit: "day" }, deadline: "2026-09-26",
      category: "Admin", tags: ["errands", "van"], note: "\n- [ ] **Bigger** one" },
    { id: "b", text: "Plain", category: "Home" }] }] };
  const s = W.snapshotOf(d, { today: TODAY });
  const [a, b] = s.todos;
  assert.deepStrictEqual([a.repeatText, a.remind, a.deadline, a.own, a.ownColor, a.tags, a.desc],
    ["Every day", true, "2026-09-26", "Admin", "#7c3aed", ["errands", "van"], "Bigger one"]);
  assert.ok(a.deadlineText);
  assert.strictEqual(b.own, undefined);
  const h = s.lists[0];
  assert.deepStrictEqual([h.deadline, h.desc, h.own, h.tags], ["2026-09-27", "Boxes first", undefined, undefined]);
});
test("a list made in the quick-add window lands on top, empty, and the items queued after it go in it", () => {
  const d = { notes: [{ id: "L", kind: "list", text: "Old", items: [] }] };
  const n = W.applyQueue(d, [{ kind: "list", id: "nl", text: " Groceries ", at: "2026-09-24T08:00:00.000Z" },
    { kind: "item", id: "i1", list: "nl", text: "Milk" }, { kind: "list", id: "nl", text: "Groceries" }, { kind: "list", id: "x", text: " " }]);
  assert.strictEqual(n, 2);
  assert.deepStrictEqual(d.notes.map((x) => x.id), ["nl", "L"]);
  assert.deepStrictEqual([d.notes[0].kind, d.notes[0].text, d.notes[0].items.map((i) => i.text)], ["list", "Groceries", ["Milk"]]);
});
test("Upcoming takes open dated tasks up to a fortnight ahead, overdue first, among the releases", () => {
  const d = { backlog: [{ id: "u", title: "Game", category: "Games", releaseDate: "2026-09-26" }],
    notes: [{ id: "L", kind: "list", text: "Trip", items: [
      { id: "late", text: "Late", date: "2026-09-20" }, { id: "soon", text: "Soon", date: "2026-09-26", time: "09:00", priority: 2 },
      { id: "far", text: "Far", date: "2026-11-01" }, { id: "done", text: "Done", date: "2026-09-25", done: true }] }] };
  const s = W.snapshotOf(d, { today: TODAY, upcomingAt: (b) => b.releaseDate, releaseLabel: () => "" });
  assert.deepStrictEqual(s.upcoming.map((r) => r.id), ["late", "soon", "u"]);
  assert.deepStrictEqual(s.upcoming[1], { id: "soon", kind: "task", title: "Soon", list: "Trip", day: "2026-09-26", dayText: "26 Sep", time: "09:00", priority: 2 });
});

test("Calendar widget: Google events, tasks, releases and finished entries per day, timed in order, from last month to the month after next", () => {
  const Home = require("../src/home.js");
  const d = { categories: [{ name: "Games", color: "#ff0000" }, { name: "Books", color: "#00ff00" }],
    entries: [{ id: "e", title: "Dune", category: "Books", year: 2026, month: 9, day: 24 }],
    backlog: [{ id: "b", title: "Game", category: "Games" }],
    notes: [{ id: "L", kind: "list", text: "Trip", items: [{ id: "t", text: "Pack", date: "2026-09-24", time: "18:00", priority: 1 }, { id: "n", text: "Done", date: "2026-09-24", done: true }] }] };
  const Tasks = { dueTasks: (data) => data.notes[0].items.filter((i) => !i.done).map((i) => ({ note: data.notes[0], item: i, day: i.date })) };
  const Backlog = { calendarReleases: (items, y, m) => ({ byDay: new Map(m === 9 ? [[24, [{ b: items[0], kind: "release" }]]] : []), rough: [] }) };
  const ev = (title, extra) => ({ title, cal: "c1", start: "2026-09-24", end: "2026-09-24", time: "", allDay: false, ...extra });
  const months = [];
  const days = W.calendarDays(d, TODAY, {
    monthOf: (y, m) => { months.push(y + "-" + m); return Home.calendarMonth(d, y, m, { Backlog, Tasks }); },
    eventsOf: (y, m) => new Map(m === 9 ? [[24, [ev("Trip", { allDay: true }), ev("Gym", { time: "07:30" }), ev("Late night", { time: "23:00", start: "2026-09-23" })]]] : []),
    calColor: () => "#0000ff",
  });
  assert.deepStrictEqual(months, ["2026-8", "2026-9", "2026-10", "2026-11"]);
  assert.deepStrictEqual(Object.keys(days), ["2026-09-24"]);
  assert.deepStrictEqual(days["2026-09-24"].items, [
    { k: "event", t: "Trip", c: "#0000ff", all: true },
    { k: "event", t: "Gym", c: "#0000ff", time: "07:30" },
    { k: "task", t: "Pack", time: "18:00", p: 1 },
    { k: "event", t: "Late night", c: "#0000ff", time: "" },
    { k: "release", t: "Game", c: "#ff0000" },
    { k: "done", t: "Dune", c: "#00ff00" },
  ]);
  assert.strictEqual(days["2026-09-24"].n, 6);
});
test("Calendar widget: a busy day sends its first few and says how many it has", () => {
  const many = Array.from({ length: W.CAL_PER_DAY + 3 }, (_, i) => ({ title: "E" + i, cal: "", start: TODAY, end: TODAY, time: "", allDay: false }));
  const days = W.calendarDays({}, TODAY, { eventsOf: (y, m) => new Map(m === 9 ? [[24, many]] : []) });
  assert.strictEqual(days[TODAY].items.length, W.CAL_PER_DAY);
  assert.strictEqual(days[TODAY].n, W.CAL_PER_DAY + 3);
});

test("a Trello board's tasks come by section, and a card's checklist items stay in the app", () => {
  const had = global.window.LifeLogTasks;
  require("../src/tasks.js");
  try {
    const d = { notes: [{ id: "trello-board-b", kind: "list", text: "LifeLog", createdAt: "2026-01-01", sections: [{ id: "L1", name: "To do" }, { id: "L2", name: "Doing" }],
      items: [{ id: "a", text: "Android", section: "L1" }, { id: "i", text: "iOS", section: "L2" }, { id: "p", text: "Paint", section: "L2" }, { id: "k1", text: "Widgets", parent: "i" }, { id: "k2", text: "Share sheet", parent: "i" }] }] };
    const rows = W.snapshotOf(d, { today: TODAY }).todos.filter((t) => t.list === "trello-board-b");
    assert.deepStrictEqual(rows.map((t) => t.text + "@" + t.section), ["Android@To do", "iOS@Doing", "Paint@Doing"]);
  } finally { global.window.LifeLogTasks = had; }
});

console.log(`\n${passed} test(s) passed.`);
if (process.exitCode) console.log("Some tests FAILED — see above.");
