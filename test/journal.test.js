// Zero-dependency tests for src/journal.js's pure data logic — run with
// `node test/journal.test.js`. No build step, no test framework: plain Node
// `assert`, matching test/merge.test.js's pattern.
const assert = require("assert");
global.window = {};
require("../src/journal.js");
const Journal = global.window.LifeLogJournal;

let idCounter = 0;
// Mutated per-test by titleSuggestions/backlogSuggestions tests below —
// both read state.data.entries/backlog fresh on every call, so one shared
// object works fine across tests without re-calling init().
const state = { data: { entries: [], backlog: [] } };
Journal.init({
  uid: () => "test-id-" + (idCounter++),
  backfillUpdatedAt: (item) => item.updatedAt || item.createdAt || "1970-01-01T00:00:00.000Z",
  MONTHS_SHORT: ["", "Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"],
  // Stubbed like uid/backfillUpdatedAt above — the real one lives in app.js,
  // which needs a DOM. Same contract: keep the ticked keys, drop the key
  // entirely when nothing is ticked.
  // Same contract as the real one in app.js: copy anything the sanitizer
  // didn't name, so a build older than the data can't silently drop it.
  keepUnknown: (src, out, known) => {
    for (const key of Object.keys(src || {})) if (!known.has(key)) out[key] = src[key];
    return out;
  },
  sanitizeOverrides: (overrides, keys) => {
    const out = {};
    for (const key of keys) if (overrides && overrides[key]) out[key] = true;
    return Object.keys(out).length ? out : null;
  },
  state,
});

const { sanitizeEntry, byNewestAdded, stripMediaSearchSuffix, heatColor, titleSuggestions, backlogSuggestions, spanLabel } = Journal;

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

// ---------- sanitizeEntry ----------
// ---------- display order within a month ----------
test("a month lists what you added last at the top, like the Ledger", () => {
  const rows = [
    { id: "first", createdAt: "2026-01-01T10:00:00.000Z" },
    { id: "third", createdAt: "2026-03-01T10:00:00.000Z" },
    { id: "second", createdAt: "2026-02-01T10:00:00.000Z" },
  ];
  assert.deepStrictEqual(rows.sort(byNewestAdded).map((e) => e.id), ["third", "second", "first"]);
});

test("entries with no createdAt sort last and keep their relative order", () => {
  // Everything imported from the original sheet has no createdAt. It has to
  // land somewhere predictable rather than interleaving at random.
  const rows = [
    { id: "sheet-a" },
    { id: "logged", createdAt: "2026-01-01T10:00:00.000Z" },
    { id: "sheet-b" },
  ];
  assert.deepStrictEqual(rows.sort(byNewestAdded).map((e) => e.id), ["logged", "sheet-a", "sheet-b"]);
});

test("sanitizeEntry carries through a field it doesn't know about", () => {
  const out = sanitizeEntry({ title: "Foo", year: 2026, month: 3, somethingShippedLater: 7 });
  assert.strictEqual(out.somethingShippedLater, 7);
  // A known field the sanitizer drops stays dropped, not resurrected.
  assert.strictEqual("rating" in sanitizeEntry({ title: "Foo", year: 2026, month: 3, rating: 0 }), false);
});

test("sanitizeEntry coerces year/month to numbers and assigns an id if missing", () => {
  const out = sanitizeEntry({ title: "Foo", category: "Games", year: "2026", month: "3" });
  assert.strictEqual(out.year, 2026);
  assert.strictEqual(out.month, 3);
  assert.ok(out.id);
});

test("sanitizeEntry synthesizes date only when not already present", () => {
  const withoutDate = sanitizeEntry({ title: "Foo", category: "Games", year: 2026, month: 3 });
  assert.strictEqual(withoutDate.date, "2026-03");
  const withDate = sanitizeEntry({ title: "Foo", category: "Games", year: 2026, month: 3, date: "2026-03-15" });
  assert.strictEqual(withDate.date, "2026-03-15");
});

test("sanitizeEntry clamps genres to 4 and stringifies each", () => {
  const out = sanitizeEntry({ title: "Foo", category: "Games", year: 2026, month: 1, genres: ["A", "B", "C", "D", "E"] });
  assert.deepStrictEqual(out.genres, ["A", "B", "C", "D"]);
});

test("sanitizeEntry drops falsy optional fields instead of keeping them as 0/empty", () => {
  const out = sanitizeEntry({ title: "Foo", category: "Games", year: 2026, month: 1, rating: 0, genres: [] });
  assert.ok(!("rating" in out));
  assert.ok(!("genres" in out));
});

test("sanitizeEntry keeps a truthy rating and defaults a missing category", () => {
  const out = sanitizeEntry({ title: "Foo", year: 2026, month: 1, rating: 4 });
  assert.strictEqual(out.rating, 4);
  assert.strictEqual(out.category, "Other");
});

// ---------- multi-month span ----------
test("sanitizeEntry keeps a start strictly earlier than the anchor month", () => {
  const out = sanitizeEntry({ title: "Elden Ring", category: "Games", year: 2025, month: 8, startYear: 2025, startMonth: 6 });
  assert.strictEqual(out.startYear, 2025);
  assert.strictEqual(out.startMonth, 6);
});

test("sanitizeEntry drops a start equal to or after the anchor (single-month entry)", () => {
  const same = sanitizeEntry({ title: "X", category: "Games", year: 2025, month: 8, startYear: 2025, startMonth: 8 });
  assert.ok(!("startMonth" in same) && !("startYear" in same));
  const after = sanitizeEntry({ title: "X", category: "Games", year: 2025, month: 8, startYear: 2025, startMonth: 9 });
  assert.ok(!("startMonth" in after) && !("startYear" in after));
});

test("sanitizeEntry drops a partial/invalid span (missing year or out-of-range month)", () => {
  const noYear = sanitizeEntry({ title: "X", category: "Games", year: 2025, month: 8, startMonth: 6 });
  assert.ok(!("startMonth" in noYear));
  const badMonth = sanitizeEntry({ title: "X", category: "Games", year: 2025, month: 8, startYear: 2025, startMonth: 0 });
  assert.ok(!("startMonth" in badMonth));
});

test("sanitizeEntry keeps a cross-year span (started the previous year)", () => {
  const out = sanitizeEntry({ title: "BG3", category: "Games", year: 2025, month: 2, startYear: 2024, startMonth: 11 });
  assert.strictEqual(out.startYear, 2024);
  assert.strictEqual(out.startMonth, 11);
});

test("spanLabel formats a same-year span without the year", () => {
  assert.strictEqual(spanLabel({ year: 2025, month: 8, startYear: 2025, startMonth: 6 }), "Jun–Aug");
});

test("spanLabel includes years on a cross-year span", () => {
  assert.strictEqual(spanLabel({ year: 2025, month: 2, startYear: 2024, startMonth: 11 }), "Nov 2024–Feb 2025");
});

test("spanLabel returns empty for a single-month or missing-start entry", () => {
  assert.strictEqual(spanLabel({ year: 2025, month: 8 }), "");
  assert.strictEqual(spanLabel({ year: 2025, month: 8, startYear: 2025, startMonth: 8 }), "");
});

// ---------- stripMediaSearchSuffix ----------
test("stripMediaSearchSuffix strips a trailing 'Season N' marker", () => {
  assert.strictEqual(stripMediaSearchSuffix("Foo - Season 2"), "Foo");
});

test("stripMediaSearchSuffix strips a trailing 'SN' marker", () => {
  assert.strictEqual(stripMediaSearchSuffix("Foo S2"), "Foo");
});

test("stripMediaSearchSuffix strips a trailing 'Book N'/'BN' marker", () => {
  assert.strictEqual(stripMediaSearchSuffix("Foo - Book 3"), "Foo");
  assert.strictEqual(stripMediaSearchSuffix("Foo B1"), "Foo");
});

test("stripMediaSearchSuffix strips a separator glued directly onto the title, not just a spaced one", () => {
  // Regression test for a dangling colon this used to leave behind
  // ("Foo: Book 3" -> "Foo:") when the separator was attached to the base
  // title before the space rather than surrounded by whitespace.
  assert.strictEqual(stripMediaSearchSuffix("Foo: Book 3"), "Foo");
});

test("stripMediaSearchSuffix is case-insensitive and tolerates extra whitespace", () => {
  assert.strictEqual(stripMediaSearchSuffix("Foo   season   2"), "Foo");
});

test("stripMediaSearchSuffix leaves a non-matching title untouched", () => {
  assert.strictEqual(stripMediaSearchSuffix("Foo Season"), "Foo Season"); // no trailing digit
  assert.strictEqual(stripMediaSearchSuffix("Foobar"), "Foobar");
});

test("stripMediaSearchSuffix falls back to the original title if stripping would empty it", () => {
  assert.strictEqual(stripMediaSearchSuffix("S1"), "S1");
  assert.strictEqual(stripMediaSearchSuffix("Season 1"), "Season 1");
});

// ---------- heatColor ----------
test("heatColor forces full intensity when max<=1 regardless of count", () => {
  const zeroMax = heatColor(0, 0);
  const oneMax = heatColor(5, 1);
  assert.strictEqual(zeroMax, oneMax); // both hit the max<=1 branch -> t=1
});

test("heatColor never drops below the 0.2-intensity floor even at count=0", () => {
  const floor = heatColor(0, 10); // t = max(0.2, 0/10) = 0.2
  const full = heatColor(10, 10); // t = 1
  assert.notStrictEqual(floor, full);
  assert.ok(floor.startsWith("rgb("));
});

// ---------- titleSuggestions ----------
test("titleSuggestions matches case-insensitively and excludes a given id", () => {
  state.data.entries = [
    { id: "1", title: "The Witcher 3", category: "Games", year: 2020, month: 1 },
    { id: "2", title: "other game", category: "Games", year: 2020, month: 1 },
  ];
  const results = titleSuggestions("witcher", null);
  assert.strictEqual(results.length, 1);
  assert.strictEqual(results[0].title, "The Witcher 3");
  assert.deepStrictEqual(titleSuggestions("witcher", "1"), []);
});

test("titleSuggestions groups repeat titles and keeps the most recent occurrence's fields", () => {
  state.data.entries = [
    { id: "1", title: "Foo", category: "Games", year: 2020, month: 1 },
    { id: "2", title: "foo", category: "Movies", year: 2022, month: 6 }, // same title, later, different category
  ];
  const results = titleSuggestions("foo", null);
  assert.strictEqual(results.length, 1); // grouped into one suggestion
  assert.strictEqual(results[0].count, 2);
  assert.strictEqual(results[0].category, "Movies"); // the more recent entry's category wins
});

test("titleSuggestions sorts by match position first, then by count", () => {
  state.data.entries = [
    { id: "1", title: "ZZZ Foo", category: "Games", year: 2020, month: 1 }, // "foo" at index 4
    { id: "2", title: "Foo Bar", category: "Games", year: 2020, month: 1 }, // "foo" at index 0
  ];
  const results = titleSuggestions("foo", null);
  assert.strictEqual(results[0].title, "Foo Bar"); // earlier match position sorts first
});

// ---------- backlogSuggestions ----------
test("backlogSuggestions matches case-insensitively and excludes a given id, with no grouping", () => {
  state.data.backlog = [
    { id: "1", title: "Foo", category: "Games" },
    { id: "2", title: "foo", category: "Movies" }, // same title as #1, but backlogSuggestions doesn't dedupe
  ];
  const results = backlogSuggestions("foo", null);
  assert.strictEqual(results.length, 2); // unlike titleSuggestions, no grouping/merge
  assert.deepStrictEqual(backlogSuggestions("foo", "1").map((b) => b.id), ["2"]);
});

test("a pinned entry field survives sanitize; an entry with none stays clean", () => {
  const pinned = sanitizeEntry({ title: "Dune", category: "Movies", year: 2026, month: 3, overrides: { cover: true } });
  assert.deepStrictEqual(pinned.overrides, { cover: true });
  const plain = sanitizeEntry({ title: "Dune", category: "Movies", year: 2026, month: 3 });
  assert.strictEqual("overrides" in plain, false);
});

test("sanitize drops entry override keys with no field behind them", () => {
  // release lives on backlog items only — an entry is dated by when you
  // finished it, which no sync ever writes.
  const out = sanitizeEntry({ title: "Dune", category: "Movies", year: 2026, month: 3, overrides: { length: true, release: true } });
  assert.deepStrictEqual(out.overrides, { length: true });
});


// ---------- what a category shows (0.267.0) ----------
test("a category shows In progress and Bought until they're turned off, and an author when its source is books", () => {
  state.data.categories = [
    { name: "Books" }, { name: "Places", showInProgress: false, showBought: false },
    { name: "Comics", showAuthor: true }, { name: "Novels", showAuthor: false },
  ];
  state.data.settings = { mediaCategorySources: { Books: "openlibrary", Novels: "googlebooks", Comics: "" } };
  assert.deepStrictEqual(Journal.categoryShows("Books"), { inProgress: true, bought: true, author: true, progress: false });
  assert.deepStrictEqual(Journal.categoryShows("Places"), { inProgress: false, bought: false, author: false, progress: false });
  assert.strictEqual(Journal.categoryShows("Comics").author, true, "ticked by hand, with no source");
  assert.strictEqual(Journal.categoryShows("Novels").author, false, "unticked by hand beats a books source");
  assert.strictEqual(Journal.categoryShows("Gone").inProgress, true, "a name with no category gets the defaults");
  assert.strictEqual(Journal.authorOf({ category: "Books", author: "Ursula K. Le Guin" }), "Ursula K. Le Guin");
  assert.strictEqual(Journal.authorOf({ category: "Novels", author: "Ursula K. Le Guin" }), "", "kept, but hidden");
});

test("the episode count is on for an AniList category, and set by hand for any other", () => {
  state.data.categories = [{ name: "Anime" }, { name: "Shows", showProgress: true }, { name: "Manga", showProgress: false }];
  state.data.settings = { mediaCategorySources: { Anime: "anilist-anime", Shows: "tmdb-tv", Manga: "anilist-manga" } };
  assert.strictEqual(Journal.categoryShows("Anime").progress, true);
  assert.strictEqual(Journal.categoryShows("Shows").progress, true, "ticked for a TV category, counted here only");
  assert.strictEqual(Journal.categoryShows("Manga").progress, false, "unticked beats an AniList source");
});

test("an entry keeps its author and the pin that says it was typed", () => {
  const out = sanitizeEntry({ title: "Piranesi", category: "Books", year: 2026, month: 3, author: "Susanna Clarke", overrides: { author: true } });
  assert.strictEqual(out.author, "Susanna Clarke");
  assert.deepStrictEqual(out.overrides, { author: true });
  assert.strictEqual("author" in sanitizeEntry({ title: "Dune", category: "Movies", year: 2026, month: 3, author: "" }), false);
});

test("renaming a category moves the connections that import into it", () => {
  const data = { entries: [], backlog: [{ category: "Games" }], settings: {
    mediaCategorySources: { Games: "rawg" },
    steam: { wishlistCategory: "Games", steamId: "1" },
    anilist: { animeCategory: "Anime", mangaCategory: "Games" },
    hardcover: { category: "Books" },
  } };
  Journal.renameCategory(data, "Games", "Game");
  const moved = Journal.moveCategorySources(data, "Games", "Game");
  assert.strictEqual(data.backlog[0].category, "Game");
  assert.strictEqual(data.settings.steam.wishlistCategory, "Game");
  assert.strictEqual(data.settings.anilist.mangaCategory, "Game");
  assert.strictEqual(data.settings.anilist.animeCategory, "Anime");
  assert.strictEqual(data.settings.hardcover.category, "Books");
  assert.deepStrictEqual(moved.sort(), ["anilist", "mediaCategorySources", "steam"]);
});

console.log(`\n${passed} test(s) passed.`);
if (process.exitCode) console.log("Some tests FAILED — see above.");
