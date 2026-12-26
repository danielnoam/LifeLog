// Zero-dependency tests for src/app.js's normalize() and its small pure
// helpers — run with `node test/app.test.js`. No build step, no test
// framework: plain Node `assert`, matching test/merge.test.js's pattern.
//
// app.js isn't a self-contained module like merge.js: it reads window.
// LifeLogJournal/Backlog/Finance/IO/Sync/Settings/Storage at its own top
// level, touches localStorage while building `state`, and (deliberately,
// to avoid a flash of the default theme on load — see the comment above
// applyMonthLayout() in app.js) calls a handful of DOM-styling functions
// unconditionally before any of that. None of that is testable through a
// full browser bootstrap here, so this file supplies just enough of a
// stub for those top-level reads to complete without throwing, then a
// `module`-only guard in app.js itself (see the bottom of src/app.js)
// skips the real init()/wire()/Storage.load() bootstrap, which only ever
// runs in a real browser <script> load, never under require().
const assert = require("assert");

// In-memory localStorage — real enough that a "migrates once" check can
// observe the migration actually writing a key, and a second normalize()
// call in the same process seeing it already set.
const localStorageData = new Map();
global.localStorage = {
  getItem: (k) => (localStorageData.has(k) ? localStorageData.get(k) : null),
  setItem: (k, v) => localStorageData.set(k, String(v)),
  removeItem: (k) => localStorageData.delete(k),
};

// Just enough document surface for applyMonthLayout/applyFont/applyTheme/
// applyForceLayout (called unconditionally at the top of app.js's IIFE).
global.document = {
  documentElement: {
    style: { setProperty: () => {} },
    classList: { toggle: () => {} },
  },
  querySelector: () => null,
};

global.window = {};
// Stubbed before the requires below, not after: backlog.js reads
// window.LifeLogWheel at its own top level, so a stub added later would
// leave its captured reference undefined.
global.window.LifeLogWheel = { init: () => {} };
// Real modules — normalize() calls their actual sanitizers, already
// covered by their own test files; requiring them for real here gives
// genuine integration coverage instead of re-stubbing what they do.
require("../src/finance.js");
require("../src/journal.js");
require("../src/backlog.js");
require("../src/notes.js");
// Real too: recap.js is pure at load (its player only touches the DOM once
// something opens it), so app.js's Recap.init(ctx) has something to call.
require("../src/habits.js");
require("../src/recap.js");
// Real as well: boards.js is pure at load (0.193.0), and app.js hands its
// functions to IO's init at its top level — without it this file crashed
// before running a single test.
require("../src/boards.js");
require("../src/invest.js");
// app.js calls .init(ctx) on these unconditionally at its own top
// level; normalize() doesn't depend on their behavior, so no-op stubs.
global.window.LifeLogIO = { init: () => {} };
global.window.LifeLogSync = { init: () => {} };
global.window.LifeLogSettings = { init: () => {} };
global.window.LifeLogStorage = {};

let idCounter = 0;
const uid = () => "test-id-" + (idCounter++);
const backfillUpdatedAt = (item) => item.updatedAt || item.createdAt || "1970-01-01T00:00:00.000Z";
global.window.LifeLogFinance.init({ uid, backfillUpdatedAt });
global.window.LifeLogJournal.init({ uid, backfillUpdatedAt });
global.window.LifeLogBacklog.init({ uid, backfillUpdatedAt });
// notes.js needs nothing extra: app.js re-inits it with the real ctx (which
// is where keepUnknown comes from) before normalize() is ever called.

require("../src/keel/lock.js");
require("../src/app.js");
const App = global.window.LifeLogApp;

const { normalize, backfillUpdatedAt: appBackfillUpdatedAt, emptyData, ensureCategories } = App;

let passed = 0;
function test(name, fn) {
  try {
    fn();
    passed++;
    console.log("  ok - " + name);
  } catch (e) {
    console.error("  FAIL - " + name);
    console.error("    " + e.message);
    process.exitCode = 1;
  }
}

// ---------- backfillUpdatedAt ----------
test("backfillUpdatedAt prefers updatedAt, then createdAt, then the epoch", () => {
  assert.strictEqual(appBackfillUpdatedAt({ updatedAt: "t2", createdAt: "t1" }), "t2");
  assert.strictEqual(appBackfillUpdatedAt({ createdAt: "t1" }), "t1");
  assert.strictEqual(appBackfillUpdatedAt({}), "1970-01-01T00:00:00.000Z");
});

// ---------- emptyData ----------
test("emptyData returns the expected empty shape", () => {
  const d = emptyData();
  assert.deepStrictEqual(d.categories, []);
  assert.deepStrictEqual(d.entries, []);
  assert.deepStrictEqual(d.backlog, []);
  assert.ok(Array.isArray(d.financeCategories) && d.financeCategories.length > 0);
});

// ---------- ensureCategories ----------
test("ensureCategories adds a palette-colored category for each new name, leaves existing ones alone", () => {
  const categories = [{ id: "games", name: "Games", color: "#000000" }];
  ensureCategories(categories, [{ category: "Games" }, { category: "Movies" }]);
  assert.strictEqual(categories.length, 2);
  const added = categories.find((c) => c.name === "Movies");
  assert.ok(added.color && added.color !== "#000000");
  assert.strictEqual(categories[0].color, "#000000"); // untouched
});

// ---------- normalize(): entries/backlog sanitizing + category backfill ----------
test("normalize runs entries/backlog through the real sanitizers and backfills missing categories", () => {
  const data = normalize({
    entries: [{ title: "Foo", category: "Games", year: 2026, month: 1 }],
    backlog: [{ title: "Bar", category: "Movies" }],
    categories: [],
  });
  assert.strictEqual(data.entries[0].year, 2026); // went through sanitizeEntry
  assert.ok(data.entries[0].id);
  assert.ok(data.backlog[0].id);
  const catNames = data.categories.map((c) => c.name).sort();
  assert.deepStrictEqual(catNames, ["Games", "Movies"]);
});

test("normalize seeds finance categories/sanitizes finance data the same way", () => {
  const data = normalize({
    entries: [], backlog: [], categories: [],
    financeEntries: [{ date: "2026-01-01", amount: "10", category: "Food" }],
    recurringExpenses: [{ startDate: "2026-01-01", amount: "5", category: "Food", interval: "monthly" }],
  });
  assert.strictEqual(data.financeEntries[0].amount, 10);
  assert.ok(data.financeCategories.some((c) => c.name === "Food"));
});

// ---------- normalize(): accomplishments migration ----------
test("normalize converts a legacy plain-string accomplishment into an id'd object deterministically", () => {
  const data = normalize({ entries: [], backlog: [], categories: [], accomplishments: { 2026: ["Beat the game!"] } });
  const acc = data.accomplishments["2026"][0];
  assert.strictEqual(acc.text, "Beat the game!");
  assert.strictEqual(acc.id, "a-2026-beat-the-game-");
  assert.strictEqual(acc.updatedAt, "1970-01-01T00:00:00.000Z");
});

test("normalize gives an object-shaped accomplishment a deterministic id only when it doesn't already have one", () => {
  const withoutId = normalize({ entries: [], backlog: [], categories: [], accomplishments: { 2026: [{ text: "Won!" }] } });
  assert.strictEqual(withoutId.accomplishments["2026"][0].id, "a-2026-won-");

  const withId = normalize({ entries: [], backlog: [], categories: [], accomplishments: { 2026: [{ id: "custom-id", text: "Won!" }] } });
  assert.strictEqual(withId.accomplishments["2026"][0].id, "custom-id");
});

// ---------- normalize(): one-time visual-settings migration ----------
test("normalize migrates legacy monthMinWidth/monthMaxWidth into local visual settings exactly once", () => {
  assert.strictEqual(localStorageData.has("lifelog-visual-settings-v1"), false); // sanity: hasn't run yet

  normalize({ entries: [], backlog: [], categories: [], settings: { monthMinWidth: 240, monthMaxWidth: 900 } });
  assert.ok(localStorageData.has("lifelog-visual-settings-v1"));
  const firstSaved = JSON.parse(localStorageData.get("lifelog-visual-settings-v1"));
  assert.strictEqual(firstSaved.monthMinWidth, 240);
  assert.strictEqual(firstSaved.monthMaxWidth, 900);

  // A second normalize() call with different legacy values must NOT
  // re-trigger the migration now that the local key is already set.
  normalize({ entries: [], backlog: [], categories: [], settings: { monthMinWidth: 999, monthMaxWidth: 999 } });
  const secondSaved = JSON.parse(localStorageData.get("lifelog-visual-settings-v1"));
  assert.strictEqual(secondSaved.monthMinWidth, 240);
  assert.strictEqual(secondSaved.monthMaxWidth, 900);
});

// ---------- normalize(): settings rebuild ----------
test("normalize falls back to defaults for missing settings fields and merges nested steam/anilist objects", () => {
  const data = normalize({
    entries: [], backlog: [], categories: [],
    settings: { steam: { steamId: "12345" } },
  });
  // monthOrder became timelineSort/ledgerSort/backlogSort in 0.157.0.
  assert.strictEqual(data.settings.timelineSort, "newest");
  assert.strictEqual(data.settings.ledgerSort, "newest");
  assert.strictEqual(data.settings.backlogSort, "title");
  assert.strictEqual(data.settings.currency, "ILS");
  assert.strictEqual(data.settings.steam.steamId, "12345"); // incoming value kept
  assert.strictEqual(data.settings.steam.proxyUrl, ""); // default field still present
});

// ---------- sanitizeCategory ----------
// All three category collections sync (merge.js COLLECTION_KEYS), so each one
// needs an updatedAt to tie-break a two-device edit. Nothing sanitized them
// until 0.140.0 and three of the five creation paths stamped the wrong thing.

test("a category with neither stamp still gets an updatedAt", () => {
  const out = App.sanitizeCategory({ id: "c1", name: "Games", color: "#0f0" });
  assert.ok(out.updatedAt, "has one at all");
  assert.strictEqual(out.updatedAt, "1970-01-01T00:00:00.000Z", "the epoch fallback, so anything real beats it");
});

test("createdAt is promoted to updatedAt when that's all there is", () => {
  const out = App.sanitizeCategory({ id: "c1", name: "Games", color: "#0f0", createdAt: "2026-01-02T00:00:00.000Z" });
  assert.strictEqual(out.updatedAt, "2026-01-02T00:00:00.000Z");
  assert.strictEqual(out.createdAt, "2026-01-02T00:00:00.000Z", "and createdAt is kept");
});

test("a real updatedAt wins over createdAt", () => {
  const out = App.sanitizeCategory({ name: "Games", createdAt: "2026-01-02T00:00:00.000Z", updatedAt: "2026-03-04T00:00:00.000Z" });
  assert.strictEqual(out.updatedAt, "2026-03-04T00:00:00.000Z");
});

test("a category with no id gets one, so merge can key it", () => {
  const out = App.sanitizeCategory({ name: "Games" });
  assert.ok(out.id, JSON.stringify(out));
});

test("a category carries a field it doesn't know about", () => {
  const out = App.sanitizeCategory({ id: "c1", name: "Games", somethingNew: 42 });
  assert.strictEqual(out.somethingNew, 42);
});

test("normalize stamps every category collection", () => {
  const data = App.normalize({
    categories: [{ id: "c1", name: "Games", color: "#0f0", createdAt: "2026-01-02T00:00:00.000Z" }],
    noteCategories: [{ id: "nc1", name: "Ideas", color: "#00f" }],
    financeCategories: [{ id: "f1", name: "Food", color: "#f00", createdAt: "2026-01-03T00:00:00.000Z" }],
  });
  for (const key of ["categories", "noteCategories", "financeCategories"]) {
    assert.ok(data[key].every((c) => !!c.updatedAt), key + " all stamped");
  }
  assert.strictEqual(data.financeCategories[0].updatedAt, "2026-01-03T00:00:00.000Z", "finance promotes its createdAt");
});

test("an older device's to-dos become list items, and the to-do data goes", () => {
  const T = "2026-08-01T09:00:00.000Z";
  const data = App.normalize({
    notes: [],
    todoCategories: [{ id: "c-shop", name: "Shopping", color: "#e03131" }],
    todos: [{ id: "t1", text: "Milk", category: "Shopping", createdAt: T }, { id: "t2", text: "Call mum", done: true, createdAt: T }],
  });
  assert.ok(!("todos" in data) && !("todoCategories" in data), JSON.stringify(Object.keys(data)));
  const lists = data.notes.filter((n) => n.kind === "list");
  assert.deepStrictEqual(lists.map((n) => n.id).sort(), ["todos-c-shop", "todos-general"]);
  assert.strictEqual(lists.find((n) => n.id === "todos-general").items[0].done, true);
});

// ---------- Ledger subcategories (0.288.0) ----------
test("normalize keeps subs and an expense's subcategory, and old data needs nothing", () => {
  const d = normalize({
    financeCategories: [
      { id: "ent", name: "Entertainment", color: "#111111", subs: [{ id: "g", name: " Games ", createdAt: "2026-01-01" }, { name: "" }, "junk"] },
      { id: "food", name: "Food", color: "#222222" },
    ],
    financeEntries: [
      { id: "a", date: "2026-02-01", amount: 10, category: "Entertainment", subcategory: "Games" },
      { id: "b", date: "2026-02-02", amount: 5, category: "Food" },
    ],
  });
  const ent = d.financeCategories.find((c) => c.name === "Entertainment");
  assert.deepStrictEqual(ent.subs.map((x) => [x.id, x.name]), [["g", "Games"]]);
  assert.strictEqual(d.financeCategories.find((c) => c.name === "Food").subs, undefined);
  assert.strictEqual(d.financeEntries[0].subcategory, "Games");
  assert.strictEqual(d.financeEntries[1].subcategory, undefined);
});
test("two subs of one name (one from each device) fold into the older", () => {
  const d = normalize({
    financeCategories: [{ id: "ent", name: "Entertainment", color: "#111111", subs: [
      { id: "new", name: "games", createdAt: "2026-03-02" }, { id: "old", name: "Games", createdAt: "2026-03-01" }, { id: "c", name: "Cinema", createdAt: "2026-03-03" },
    ] }],
  });
  assert.deepStrictEqual(d.financeCategories[0].subs.map((x) => x.id), ["old", "c"]);
});
test("an expense naming a sub its category lost gets the sub back", () => {
  const d = normalize({
    financeCategories: [{ id: "ent", name: "Entertainment", color: "#111111", subs: [{ id: "g", name: "Games" }] }],
    financeEntries: [{ id: "a", date: "2026-02-01", amount: 10, category: "Entertainment", subcategory: "games" }],
    recurringExpenses: [{ id: "r", startDate: "2026-01-01", interval: "monthly", amount: 30, category: "Entertainment", subcategory: "Streaming",
      extras: [{ id: "x", date: "2026-01-05", amount: 3, category: "Food", subcategory: "Snacks" }] }],
  });
  const ent = d.financeCategories.find((c) => c.name === "Entertainment");
  assert.deepStrictEqual(ent.subs.map((x) => x.name), ["Games", "Streaming"]);
  assert.strictEqual(d.financeEntries[0].subcategory, "Games");
  assert.deepStrictEqual(d.financeCategories.find((c) => c.name === "Food").subs.map((x) => x.name), ["Snacks"]);
});

console.log(`\n${passed} test(s) passed.`);
if (process.exitCode) console.log("Some tests FAILED — see above.");
