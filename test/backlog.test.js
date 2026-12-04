// Zero-dependency tests for src/backlog.js's pure data logic — run with
// `node test/backlog.test.js`. No build step, no test framework: plain Node
// `assert`, matching test/merge.test.js's pattern.
const assert = require("assert");
global.window = {};
require("../src/journal.js");
require("../src/backlog.js");
const Backlog = global.window.LifeLogBacklog;

let idCounter = 0;
const testState = { data: { settings: { backlogSort: "title" } } };
Backlog.init({
  uid: () => "test-id-" + (idCounter++),
  backfillUpdatedAt: (item) => item.updatedAt || item.createdAt || "1970-01-01T00:00:00.000Z",
  // Stubbed like the two above — the real one lives in app.js, which needs a
  // DOM. Same contract: keep the ticked keys, drop the key entirely when
  // nothing is ticked.
  // Same contract as the real one in app.js: copy anything the sanitizer
  // didn't name, so a build older than the data can't silently drop it.
  keepUnknown: (src, out, known) => {
    for (const key of Object.keys(src || {})) if (!known.has(key)) out[key] = src[key];
    return out;
  },
  sanitizeGameInfo: (...a) => window.LifeLogJournal.sanitizeGameInfo(...a),
  sanitizeOverrides: (overrides, keys) => {
    const out = {};
    for (const key of keys) if (overrides && overrides[key]) out[key] = true;
    return Object.keys(out).length ? out : null;
  },
  // compareBacklog reads the chosen within-band sort off state (0.157.0), so
  // the tests have to say which one they are exercising rather than relying
  // on a module that happens not to crash without it.
  state: testState,
  DEFAULT_SETTINGS: { backlogSort: "title" },
  // Only the price sort touches these; every other test leaves them unused.
  backlogPriceOf: (b) => (b.__price == null ? null : b.__price),
  priceEpoch: () => 0,
});
const setSort = (v) => { testState.data.settings.backlogSort = v; };

const { sanitizeBacklog, isUnreleased, releaseStateOf, upcomingAt, parseReleaseInput,
  formatReleaseInput, bandOf, compareBacklog, drawPick, wheelContenders, pickWeight, livePasses, lengthBand } = Backlog;

// Dates relative to today, so these stay true whenever they're run.
function shift(days) {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
}
const TODAY = shift(0);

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

// ---------- sanitizeBacklog ----------
test("sanitizeBacklog assigns an id if missing and defaults category", () => {
  const out = sanitizeBacklog({ title: "Foo" });
  assert.ok(out.id);
  assert.strictEqual(out.category, "Other");
});

test("sanitizeBacklog drops a falsy priority instead of keeping it as 0", () => {
  const out = sanitizeBacklog({ title: "Foo", category: "Games", priority: 0 });
  assert.ok(!("priority" in out));
});

test("sanitizeBacklog keeps a truthy priority coerced to a number", () => {
  const out = sanitizeBacklog({ title: "Foo", category: "Games", priority: "3" });
  assert.strictEqual(out.priority, 3);
});

test("sanitizeBacklog stores earlyAccess as a boolean, not the string \"true\"", () => {
  // mergeRelease tells a stated answer from silence with typeof === "boolean",
  // so a String()'d flag would make a re-check clear a game still in EA.
  assert.strictEqual(sanitizeBacklog({ title: "Foo", earlyAccess: true }).earlyAccess, true);
  // Including one already saved as a string by an older build.
  assert.strictEqual(sanitizeBacklog({ title: "Foo", earlyAccess: "true" }).earlyAccess, true);
  assert.strictEqual("earlyAccess" in sanitizeBacklog({ title: "Foo" }), false);
  assert.strictEqual("earlyAccess" in sanitizeBacklog({ title: "Foo", earlyAccess: false }), false);
});

test("sanitizeBacklog carries through a field it doesn't know about", () => {
  // The whole point: a build older than the data must not delete a field
  // newer than itself. The merge decides by content, so a device that
  // dropped it would win and the field would be gone everywhere.
  const out = sanitizeBacklog({ title: "Foo", somethingShippedLater: { a: 1 }, alsoNew: "x" });
  assert.deepStrictEqual(out.somethingShippedLater, { a: 1 });
  assert.strictEqual(out.alsoNew, "x");
});

test("carrying unknown fields through never resurrects a known falsy one", () => {
  // A known field the sanitizer deliberately drops (a false flag, a 0
  // priority) must stay dropped rather than come back via the passthrough.
  const out = sanitizeBacklog({ title: "Foo", earlyAccess: false, priority: 0, dropped: false });
  assert.strictEqual("earlyAccess" in out, false);
  assert.strictEqual("priority" in out, false);
  assert.strictEqual("dropped" in out, false);
});

test("sanitizeBacklog keeps bought with or without a star", () => {
  const starred = sanitizeBacklog({ title: "Foo", category: "Games", priority: 1, bought: true });
  assert.strictEqual(starred.bought, true);
  const unstarred = sanitizeBacklog({ title: "Foo", category: "Games", bought: true });
  assert.strictEqual(unstarred.bought, true);
});

test("sanitizeBacklog drops bought:false instead of keeping the field", () => {
  const out = sanitizeBacklog({ title: "Foo", category: "Games", priority: 1, bought: false });
  assert.ok(!("bought" in out));
});

test("sanitizeBacklog drops dropped:false instead of keeping the field", () => {
  const out = sanitizeBacklog({ title: "Foo", category: "Games", dropped: false });
  assert.ok(!("dropped" in out));
});

test("sanitizeBacklog keeps dropped:true and clamps genres to 4", () => {
  const out = sanitizeBacklog({ title: "Foo", category: "Games", dropped: true, genres: ["A", "B", "C", "D", "E"] });
  assert.strictEqual(out.dropped, true);
  assert.deepStrictEqual(out.genres, ["A", "B", "C", "D"]);
});

// ---------- isUnreleased ----------
test("isUnreleased is false for a releaseDate in the past", () => {
  assert.strictEqual(isUnreleased({ releaseDate: "2000-01-01" }), false);
});

test("isUnreleased is true for a releaseDate far in the future", () => {
  assert.strictEqual(isUnreleased({ releaseDate: "2999-01-01" }), true);
});

test("isUnreleased is true for a releaseDate of exactly today", () => {
  const today = new Date();
  const todayStr = today.getFullYear() + "-" + String(today.getMonth() + 1).padStart(2, "0") + "-" + String(today.getDate()).padStart(2, "0");
  assert.strictEqual(isUnreleased({ releaseDate: todayStr }), true);
});

test("isUnreleased falls back to releaseYear when releaseDate is malformed", () => {
  // Matches the YYYY-MM-DD shape but is not a real calendar date.
  const pastYear = new Date().getFullYear() - 1;
  assert.strictEqual(isUnreleased({ releaseDate: "9999-13-45", releaseYear: pastYear }), false);
});

test("isUnreleased year-only fallback treats the current year as still unreleased", () => {
  const thisYear = new Date().getFullYear();
  assert.strictEqual(isUnreleased({ releaseYear: thisYear }), true);
  assert.strictEqual(isUnreleased({ releaseYear: thisYear - 1 }), false);
});

test("isUnreleased is false with no release info at all", () => {
  assert.strictEqual(isUnreleased({}), false);
});

// ---------- isUnreleased: precision + status ----------
test("isUnreleased trusts an explicit status over the date", () => {
  // The case a year-only date can't decide on its own: out since January,
  // but the year hasn't ended.
  const thisYear = new Date().getFullYear();
  assert.strictEqual(isUnreleased({ releaseYear: thisYear, releaseStatus: "released" }), false);
  assert.strictEqual(isUnreleased({ releaseDate: "1999-01-01", releasePrecision: "day", releaseStatus: "upcoming" }), true);
});

test("isUnreleased treats a month as unreleased until the month is over", () => {
  const soon = shift(20), gone = shift(-400);
  assert.strictEqual(isUnreleased({ releaseDate: soon.slice(0, 7), releasePrecision: "month" }), true);
  assert.strictEqual(isUnreleased({ releaseDate: gone.slice(0, 7), releasePrecision: "month" }), false);
});

test("isUnreleased runs a quarter three months from its stored first month", () => {
  // Q4 of last year ended in December, so it has passed; Q1 of next year hasn't.
  const year = new Date().getFullYear();
  assert.strictEqual(isUnreleased({ releaseDate: (year - 1) + "-10", releasePrecision: "quarter" }), false);
  assert.strictEqual(isUnreleased({ releaseDate: (year + 1) + "-01", releasePrecision: "quarter" }), true);
});

test("isUnreleased is true for tba, which is announced-but-undated", () => {
  assert.strictEqual(isUnreleased({ releasePrecision: "tba" }), true);
  assert.strictEqual(isUnreleased({ releasePrecision: "tba", releaseStatus: "released" }), false);
});

// ---------- upcomingAt ----------
test("upcomingAt returns the release day for a dated future item", () => {
  const day = shift(30);
  assert.strictEqual(upcomingAt({ releaseDate: day, releasePrecision: "day" }), day);
});

test("upcomingAt clamps a window already underway to today", () => {
  // A month-precision release for the current month started before today.
  assert.strictEqual(upcomingAt({ releaseDate: TODAY.slice(0, 7), releasePrecision: "month" }), TODAY);
});

test("upcomingAt prefers a scheduled next episode over the original release", () => {
  const next = shift(3);
  assert.strictEqual(
    upcomingAt({ releaseDate: "2013-04-06", releasePrecision: "day", nextAt: next }),
    next
  );
});

test("upcomingAt ignores a next episode that has already aired", () => {
  const day = shift(10);
  assert.strictEqual(upcomingAt({ releaseDate: day, releasePrecision: "day", nextAt: shift(-5) }), day);
});

test("upcomingAt returns nothing for year-only, tba, or past items", () => {
  assert.strictEqual(upcomingAt({ releaseDate: "2099", releasePrecision: "year" }), "");
  assert.strictEqual(upcomingAt({ releasePrecision: "tba" }), "");
  assert.strictEqual(upcomingAt({ releaseDate: shift(-10), releasePrecision: "day" }), "");
  assert.strictEqual(upcomingAt({}), "");
});

// ---------- sanitizeBacklog: release fields ----------
test("sanitizeBacklog carries the release fields through untouched", () => {
  const out = sanitizeBacklog({
    title: "Foo", category: "Games", releaseDate: "2026-01", releasePrecision: "quarter",
    releaseStatus: "upcoming", nextAt: "2026-02-01", nextLabel: "Episode 3",
  });
  assert.strictEqual(out.releasePrecision, "quarter");
  assert.strictEqual(out.releaseStatus, "upcoming");
  assert.strictEqual(out.nextLabel, "Episode 3");
});

// ---------- manual release overrides ----------

test("parseReleaseInput reads each precision back out of what you typed", () => {
  assert.deepStrictEqual(parseReleaseInput("2027-05-14"), { releaseDate: "2027-05-14", releasePrecision: "day" });
  assert.deepStrictEqual(parseReleaseInput("2027-05"), { releaseDate: "2027-05", releasePrecision: "month" });
  assert.deepStrictEqual(parseReleaseInput("2027"), { releaseDate: "2027", releasePrecision: "year" });
});

test("parseReleaseInput stores a quarter as its first month", () => {
  assert.deepStrictEqual(parseReleaseInput("2027-Q1"), { releaseDate: "2027-01", releasePrecision: "quarter" });
  assert.deepStrictEqual(parseReleaseInput("2027-Q4"), { releaseDate: "2027-10", releasePrecision: "quarter" });
  assert.deepStrictEqual(parseReleaseInput("2027q2"), { releaseDate: "2027-04", releasePrecision: "quarter" });
});

test("parseReleaseInput treats blank and nonsense alike as TBA", () => {
  for (const input of ["", "   ", "soon", "14/05/2027", "27-05"]) {
    assert.deepStrictEqual(parseReleaseInput(input), { releaseDate: "", releasePrecision: "tba" }, input);
  }
});

test("a typed date survives a round trip through the form", () => {
  for (const input of ["2027-05-14", "2027-05", "2027", "2027-Q3"]) {
    assert.strictEqual(formatReleaseInput(parseReleaseInput(input)), input, input);
  }
});

test("formatReleaseInput falls back to a bare releaseYear, and shows TBA as blank", () => {
  assert.strictEqual(formatReleaseInput({ releaseYear: 2027 }), "2027");
  assert.strictEqual(formatReleaseInput({ releaseDate: "2027-05", releasePrecision: "tba" }), "");
});

test("a pinned field survives sanitize; an item with none stays clean", () => {
  const pinned = sanitizeBacklog({ title: "Hollow Knight: Silksong", overrides: { release: true, cover: true } });
  assert.deepStrictEqual(pinned.overrides, { release: true, cover: true });
  assert.strictEqual("overrides" in sanitizeBacklog({ title: "Nothing pinned" }), false);
  assert.strictEqual("overrides" in sanitizeBacklog({ title: "Empty", overrides: {} }), false);
});

test("sanitize drops override keys this item has no field for", () => {
  const out = sanitizeBacklog({ title: "Made up", overrides: { release: true, nonsense: true } });
  assert.deepStrictEqual(out.overrides, { release: true });
});

// ---------- the one release-state classifier ----------
test("releaseStateOf splits out, in Early Access and can't-start-yet", () => {
  assert.strictEqual(releaseStateOf({ releaseDate: "2019-03-04", releasePrecision: "day" }), "ready");
  assert.strictEqual(releaseStateOf({ releaseDate: "2019-03-04", releasePrecision: "day", earlyAccess: true }), "early-access");
  assert.strictEqual(releaseStateOf({ releaseDate: shift(400).slice(0, 7), releasePrecision: "month" }), "waiting");
  // Announced, nothing dated: still waiting.
  assert.strictEqual(releaseStateOf({ releasePrecision: "tba" }), "waiting");
});

test("an announced show with only a first-episode date is waiting, everywhere", () => {
  // It has no release window of its own, so a plain date test reads it as
  // released. The band, the count and the pick each used to answer this
  // differently — the row sat in the ready band while the header counted it
  // as unreleased and the pick refused to draw it.
  const show = { title: "Announced", nextAt: shift(20) };
  assert.strictEqual(isUnreleased(show), false, "precondition: no date of its own to judge");
  assert.strictEqual(releaseStateOf(show), "waiting");
  assert.strictEqual(bandOf(show), 3);
});

test("a source saying released outright beats a stale next-episode date", () => {
  assert.strictEqual(releaseStateOf({ releaseStatus: "released", nextAt: shift(20) }), "ready");
});

test("releaseStateOf ignores the star and the dropped flag", () => {
  // Those are facts about you, not about whether the thing is out; bandOf
  // layers them on top.
  const ea = { releaseDate: "2019-03-04", releasePrecision: "day", earlyAccess: true };
  assert.strictEqual(releaseStateOf({ ...ea, priority: 1 }), "early-access");
  assert.strictEqual(releaseStateOf({ ...ea, dropped: true }), "early-access");
});

// ---------- which block of a category a row lands in ----------

test("a starred item sits in the starred block whether or not it's out yet", () => {
  const unreleased = { priority: 1, releaseDate: shift(400).slice(0, 7), releasePrecision: "month" };
  assert.strictEqual(isUnreleased(unreleased), true, "precondition: this one hasn't come out");
  assert.strictEqual(bandOf(unreleased), 0);
  assert.strictEqual(bandOf({ priority: 1, releaseDate: "2019-03-04", releasePrecision: "day" }), 0);
});

test("unstarred items split into out, in Early Access and still-to-come, in that order", () => {
  const out = { releaseDate: "2019-03-04", releasePrecision: "day" };
  assert.strictEqual(bandOf(out), 1);
  assert.strictEqual(bandOf({ ...out, earlyAccess: true }), 2);
  assert.strictEqual(bandOf({ releaseDate: shift(400).slice(0, 7), releasePrecision: "month" }), 3);
});

test("an Early Access game that hasn't come out at all still sorts as unreleased", () => {
  // Steam says both for a game with an announced EA date still ahead of it,
  // and the later block is the honest one: you can't start it today.
  assert.strictEqual(bandOf({ releaseDate: shift(400).slice(0, 7), releasePrecision: "month", earlyAccess: true }), 3);
});

test("a starred Early Access game stays in the starred block", () => {
  assert.strictEqual(bandOf({ priority: 1, earlyAccess: true, releaseDate: "2019-03-04", releasePrecision: "day" }), 0);
});

test("dropped stays last, star or no star", () => {
  assert.strictEqual(bandOf({ dropped: true }), 4);
  assert.strictEqual(bandOf({ dropped: true, priority: 1 }), 4);
  assert.strictEqual(bandOf({ dropped: true, earlyAccess: true }), 4);
});

// ---------- render order within a category ----------
const order = (items) => items.slice().sort(compareBacklog).map((b) => b.title);

test("already-bought favorites sort to the top of the starred block", () => {
  assert.deepStrictEqual(order([
    { title: "Astro", priority: 1 },
    { title: "Bought B", priority: 1, bought: true },
    { title: "Bought A", priority: 1, bought: true },
    { title: "Zelda", priority: 1 },
  ]), ["Bought A", "Bought B", "Astro", "Zelda"]);
});

test("bought never lifts an item out of its band", () => {
  assert.deepStrictEqual(order([
    { title: "Dropped", priority: 1, bought: true, dropped: true },
    { title: "Plain" },
    { title: "Bought", priority: 1, bought: true },
  ]), ["Bought", "Plain", "Dropped"]);
});

test("bought reorders nothing outside the starred block", () => {
  // It can be set on anything, but only the starred band reads it: here the
  // unstarred rows stay in title order rather than the bought ones jumping
  // the queue, and the same holds among the still-to-come and the dropped.
  assert.deepStrictEqual(order([
    { title: "Zulu" },
    { title: "Alpha", bought: true },
    { title: "Mike", bought: true },
    { title: "Bravo" },
  ]), ["Alpha", "Bravo", "Mike", "Zulu"]);
  assert.deepStrictEqual(order([
    { title: "Yankee", dropped: true },
    { title: "Xray", dropped: true, bought: true },
  ]), ["Xray", "Yankee"]);
});

test("Early Access rows land between the finished ones and the unannounced", () => {
  assert.deepStrictEqual(order([
    { title: "Unreleased", releaseDate: shift(400).slice(0, 7), releasePrecision: "month" },
    { title: "Dropped", dropped: true },
    { title: "In EA", releaseDate: "2021-02-02", releasePrecision: "day", earlyAccess: true },
    { title: "Finished", releaseDate: "2019-03-04", releasePrecision: "day" },
    { title: "Starred EA", priority: 1, releaseDate: "2021-02-02", releasePrecision: "day", earlyAccess: true },
  ]), ["Starred EA", "Finished", "In EA", "Unreleased", "Dropped"]);
});

test("titles still break the tie once band and bought agree", () => {
  assert.deepStrictEqual(order([
    { title: "Beta", priority: 1, bought: true },
    { title: "Alpha", priority: 1, bought: true },
    { title: "Delta" },
    { title: "Charlie" },
  ]), ["Alpha", "Beta", "Charlie", "Delta"]);
});



// ---------- Pick's draw (reworked 2026-12) ----------
// Every candidate comes up once before any repeats, and a title you passed
// on comes up less, for a month.
const pool = (n, pfx) => Array.from({ length: n }, (_, i) => ({ id: (pfx || "p") + i, title: "T" + i }));
const DAY = 86400000;
const ago = (days) => new Date(Date.now() - days * DAY).toISOString();

test("every candidate is drawn once before any repeats", () => {
  const items = pool(8, "a");
  const drawn = new Set();
  for (let i = 0; i < 8; i++) drawn.add(drawPick(items).id);
  assert.strictEqual(drawn.size, 8);
});

test("the round starts over once everything was shown, not on the one just shown", () => {
  const items = pool(3, "b");
  let last = null;
  for (let i = 0; i < 9; i++) {
    const b = drawPick(items, last && last.id);
    assert.ok(b, "a draw is always available");
    if (i % 3 === 0 && last) assert.notStrictEqual(b.id, last.id);
    last = b;
  }
});

test("a pass lowers the weight, and fades out over a month", () => {
  assert.strictEqual(pickWeight({}), 1);
  assert.ok(Math.abs(pickWeight({ pickPasses: [ago(0)] }) - 0.5) < 0.01);
  assert.ok(Math.abs(pickWeight({ pickPasses: [ago(0), ago(0), ago(0)] }) - 0.25) < 0.01);
  assert.ok(Math.abs(pickWeight({ pickPasses: [ago(15)] }) - 1 / 1.5) < 0.01);
  assert.strictEqual(pickWeight({ pickPasses: [ago(31)] }), 1);
  assert.deepStrictEqual(livePasses({ pickPasses: [ago(31), ago(2)] }).length, 1);
});

test("a passed-on title comes up later in the round", () => {
  let first = 0;
  for (let i = 0; i < 400; i++) {
    const items = [{ id: "c" + i + "x", pickPasses: [ago(0), ago(0), ago(0)] }, { id: "c" + i + "y" }];
    if (drawPick(items).id.endsWith("x")) first++;
  }
  // 1/4 against 1: about one in five.
  assert.ok(first > 40 && first < 130, first);
});

test("the wheel takes at most a wheel's worth, the ones not shown yet first", () => {
  assert.strictEqual(wheelContenders(pool(4, "d")).length, 4);
  assert.strictEqual(wheelContenders(pool(20, "e")).length, 12);
  assert.strictEqual(wheelContenders([]).length, 0);
  const items = pool(14, "f");
  drawPick(items); drawPick(items);
  const shown = wheelContenders(items).slice(0, 12);
  assert.strictEqual(shown.length, 12);
});

// ---------- Pick's length chips (0.296.0) ----------
test("Short, Medium and Long judge each unit on its own", () => {
  const band = (length, extra) => lengthBand({ length, ...extra });
  assert.strictEqual(band("1h 52m"), "short");
  assert.strictEqual(band("12 hrs"), "medium");
  assert.strictEqual(band("60 hrs"), "long");
  assert.strictEqual(band("180 pages"), "short");
  assert.strictEqual(band("620 pages"), "long");
  assert.strictEqual(band("2 seasons · 24 episodes"), "medium");
  assert.strictEqual(band("12 volumes · 110 chapters"), "medium");
  assert.strictEqual(band("", { hltb: { story: 30 * 60 } }), "long");
  assert.strictEqual(band(""), null);
  assert.strictEqual(band("a while"), null);
});

// ---------- within-band sorting (0.157.0) ----------
// The sort applies inside a band, never across the list: the bands are what
// the backlog is for, and a sort that dissolved them would answer a
// different question than the one the list exists to answer.
const band1 = (extra) => ({ title: "x", category: "c", ...extra });

test("every sort still leaves the bands untouched", () => {
  const starred = band1({ title: "Zed", priority: 1, createdAt: "2020-01-01" });
  const plain = band1({ title: "Abel", createdAt: "2026-01-01" });
  for (const v of ["title", "added-new", "added-old", "release", "price", "length"]) {
    setSort(v);
    assert.ok(compareBacklog(starred, plain) < 0, v + " moved a starred item out of its band");
  }
  setSort("title");
});

test("Recently added and Added longest ago are opposites", () => {
  const older = band1({ title: "Older", createdAt: "2024-01-01T00:00:00.000Z" });
  const newer = band1({ title: "Newer", createdAt: "2026-01-01T00:00:00.000Z" });
  setSort("added-new");
  assert.ok(compareBacklog(newer, older) < 0);
  setSort("added-old");
  assert.ok(compareBacklog(older, newer) < 0);
  setSort("title");
});

test("Release date puts the soonest first and a TBA last", () => {
  setSort("release");
  // All three have to be in the waiting band for the sort to be what decides
  // between them. An item with no release info at all is "ready", not TBA —
  // you can start it today — so a real TBA is one announced with no date.
  const soon = band1({ title: "Soon", releaseDate: "2027-01-01" });
  const later = band1({ title: "Later", releaseDate: "2028-01-01" });
  const tba = band1({ title: "Aaa TBA", releaseStatus: "upcoming" });
  assert.strictEqual(bandOf(soon), bandOf(tba));
  assert.ok(compareBacklog(soon, later) < 0);
  // Last despite sorting first alphabetically — an empty date must not read
  // as the earliest one.
  assert.ok(compareBacklog(tba, soon) > 0);
  assert.ok(compareBacklog(tba, later) > 0);
  setSort("title");
});

test("Price puts the cheapest first, and no price known is not a price of zero", () => {
  setSort("price");
  const cheap = band1({ title: "Cheap", __price: 5 });
  const dear = band1({ title: "Dear", __price: 50 });
  const unknown = band1({ title: "Aaa Unknown" });
  assert.ok(compareBacklog(cheap, dear) < 0);
  assert.ok(compareBacklog(unknown, cheap) > 0, "an unpriced row led the list as if it were free");
  assert.ok(compareBacklog(unknown, dear) > 0);
  setSort("title");
});

test("Length reads each source's own words, and HLTB's Main Story wins", () => {
  const { lengthKey } = window.LifeLogBacklog;
  assert.deepStrictEqual(lengthKey({ length: "32 hrs" }), { unit: 0, n: 1920 });
  assert.deepStrictEqual(lengthKey({ length: "53½ hrs" }), { unit: 0, n: 3210 });
  assert.deepStrictEqual(lengthKey({ length: "½ hrs" }), { unit: 0, n: 30 });
  assert.deepStrictEqual(lengthKey({ length: "1h 52m" }), { unit: 0, n: 112 });
  assert.deepStrictEqual(lengthKey({ length: "45m" }), { unit: 0, n: 45 });
  assert.deepStrictEqual(lengthKey({ length: "320 pages" }), { unit: 1, n: 320 });
  assert.deepStrictEqual(lengthKey({ length: "2 seasons · 16 episodes" }), { unit: 2, n: 16 });
  assert.deepStrictEqual(lengthKey({ length: "12 volumes · 110 chapters" }), { unit: 3, n: 110 });
  assert.deepStrictEqual(lengthKey({ length: "5 seasons" }), { unit: 5, n: 5 });
  assert.deepStrictEqual(lengthKey({ length: "32 hrs", hltb: { story: 600 } }), { unit: 0, n: 600 });
  assert.strictEqual(lengthKey({ length: "" }), null);
  assert.strictEqual(lengthKey({ length: "long" }), null);
});

test("Length puts the shortest first, unknown last, and units don't interleave", () => {
  setSort("length");
  const short = band1({ title: "Short", length: "8 hrs" });
  const long = band1({ title: "Long", length: "60 hrs" });
  const film = band1({ title: "Film", length: "1h 30m" });
  const book = band1({ title: "Aaa Book", length: "200 pages" });
  const unknown = band1({ title: "Aaa Unknown" });
  assert.ok(compareBacklog(film, short) < 0);
  assert.ok(compareBacklog(short, long) < 0);
  assert.ok(compareBacklog(long, book) < 0, "pages interleaved with hours");
  assert.ok(compareBacklog(unknown, book) > 0, "no length led the list as if it were zero");
  setSort("title");
});

test("Reviews puts every source's score on one 0-100 scale", () => {
  const { reviewScore } = window.LifeLogBacklog;
  assert.strictEqual(reviewScore({ externalRating: "84 Metacritic" }), 84);
  assert.strictEqual(reviewScore({ externalRating: "76% users" }), 76);
  assert.strictEqual(reviewScore({ externalRating: "7.8 TMDB" }), 78);
  assert.strictEqual(reviewScore({ externalRating: "85% AniList" }), 85);
  assert.strictEqual(reviewScore({ externalRating: "8.6 Jikan" }), 86);
  assert.strictEqual(reviewScore({ externalRating: "4.2 OL" }), 84);
  assert.strictEqual(reviewScore({ externalRating: "4 Google Books" }), 80);
  assert.strictEqual(reviewScore({ externalRating: "4.5 Hardcover" }), 90);
  assert.strictEqual(reviewScore({ externalRating: "88 IGDB" }), 88);
  assert.strictEqual(reviewScore({ externalRating: "72% IGDB users" }), 72);
  assert.strictEqual(reviewScore({ externalRating: "8" }), 80, "a typed 8 reads as out of 10");
  assert.strictEqual(reviewScore({ reviews: { opencritic: { score: 91 }, metauser: { score: 70 } } }), 91);
  assert.strictEqual(reviewScore({ reviews: { metauser: { score: 70 } } }), 70);
  assert.strictEqual(reviewScore({ externalRating: "80 Metacritic", reviews: { opencritic: { score: 91 } } }), 80, "the source's own score wins");
  assert.strictEqual(reviewScore({}), null);
  assert.strictEqual(reviewScore({ externalRating: "great" }), null);
});

test("Reviews puts the best reviewed first and unknown last", () => {
  setSort("reviews");
  const great = band1({ title: "Great", externalRating: "9.1 TMDB" });
  const good = band1({ title: "Good", externalRating: "80 Metacritic" });
  const book = band1({ title: "Book", externalRating: "4.5 Hardcover" });
  const unknown = band1({ title: "Aaa Unknown" });
  assert.ok(compareBacklog(great, book) < 0);
  assert.ok(compareBacklog(book, good) < 0, "a 4.5/5 book is above an 80/100 game");
  assert.ok(compareBacklog(unknown, good) > 0, "no score led the list as if it were zero");
  setSort("title");
});

test("title breaks every tie, so equal items don't swap places between renders", () => {
  for (const [v, extra] of [["added-new", { createdAt: "2026-01-01" }], ["added-old", { createdAt: "2026-01-01" }],
                            ["release", { releaseDate: "2027-01-01" }], ["price", { __price: 10 }], ["length", { length: "10 hrs" }],
                            ["reviews", { externalRating: "80 Metacritic" }]]) {
    setSort(v);
    const a = band1({ title: "Aaa", ...extra });
    const b = band1({ title: "Bbb", ...extra });
    assert.ok(compareBacklog(a, b) < 0, v + " left a tie unbroken");
    assert.ok(compareBacklog(b, a) > 0, v + " is not antisymmetric");
  }
  setSort("title");
});

test("an item in progress keeps the day it was started, and only a real day", () => {
  assert.strictEqual(sanitizeBacklog({ title: "A", startedAt: "2026-07-10" }).startedAt, "2026-07-10");
  assert.strictEqual(sanitizeBacklog({ title: "B", startedAt: "yesterday" }).startedAt, undefined);
  assert.strictEqual(sanitizeBacklog({ title: "C" }).startedAt, undefined);
});

// ---------- airing (0.265.0) ----------
test("sanitizeBacklog keeps a price target as a number, and only a positive one", () => {
  assert.strictEqual(sanitizeBacklog({ title: "x", priceAlert: "14.99" }).priceAlert, 14.99);
  assert.strictEqual(sanitizeBacklog({ title: "x", priceAlert: 0 }).priceAlert, undefined);
  assert.strictEqual(sanitizeBacklog({ title: "x", priceAlert: "nope" }).priceAlert, undefined);
});

test("sanitizeBacklog keeps the airing fields, counts as numbers", () => {
  const out = sanitizeBacklog({ title: "Show", category: "TV", airing: "airing", episodesOut: "7", episodesTotal: 12, airingSeason: "3" });
  assert.strictEqual(out.airing, "airing");
  assert.strictEqual(out.episodesOut, 7);
  assert.strictEqual(out.episodesTotal, 12);
  assert.strictEqual(out.airingSeason, 3);
  assert.strictEqual(sanitizeBacklog({ title: "x", episodesOut: "abc" }).episodesOut, undefined);
});

test("airingLabel says how far it has run", () => {
  const { airingLabel, stillAiring } = Backlog;
  assert.strictEqual(airingLabel({ airing: "airing", episodesOut: 7, episodesTotal: 12 }), "Airing · 7 of 12");
  assert.strictEqual(airingLabel({ airing: "airing", airingSeason: 3, episodesOut: 4 }), "S3 airing · 4 out");
  assert.strictEqual(airingLabel({ airing: "airing", mediaSource: "anilist-manga" }), "Publishing");
  assert.strictEqual(airingLabel({ airing: "between", airingSeason: 2 }), "S2 complete · more coming");
  assert.strictEqual(airingLabel({ airing: "finished", episodesOut: 24, episodesTotal: 24 }), "Complete");
  assert.strictEqual(airingLabel({ airing: "upcoming" }), "");
  assert.strictEqual(airingLabel({}), "");
  assert.strictEqual(stillAiring({ airing: "airing" }), true);
  assert.strictEqual(stillAiring({ airing: "between" }), false);
});

test("the calendar puts releases on their day and rough months aside (0.320.0)", () => {
  const { calendarReleases } = Backlog;
  const y = new Date().getFullYear() + 1;
  const items = [
    { id: "a", title: "Game", category: "Games", releaseDate: y + "-03-14", releasePrecision: "day" },
    { id: "b", title: "Show", category: "Shows", releaseDate: "2020-01-01", releasePrecision: "day", nextAt: y + "-03-20", nextLabel: "Episode 6" },
    { id: "c", title: "Book", category: "Books", releaseDate: y + "-03", releasePrecision: "month" },
    { id: "d", title: "Quarter", category: "Games", releaseDate: y + "-01", releasePrecision: "quarter" },
    { id: "e", title: "Year", category: "Games", releaseDate: String(y), releasePrecision: "year" },
    { id: "f", title: "Dropped", category: "Games", releaseDate: y + "-03-02", releasePrecision: "day", dropped: true },
    { id: "g", title: "Same day", category: "Shows", releaseDate: y + "-03-14", releasePrecision: "day", nextAt: y + "-03-14" },
  ];
  const r = calendarReleases(items, y, 3);
  assert.deepStrictEqual([...r.byDay.keys()].sort((a, b) => a - b), [14, 20]);
  assert.deepStrictEqual(r.byDay.get(14).map((x) => x.b.id + ":" + x.kind), ["a:release", "g:episode"]);
  assert.deepStrictEqual(r.byDay.get(20).map((x) => x.kind), ["episode"]);
  assert.deepStrictEqual(r.rough.map((b) => b.id), ["c", "d"]);
  assert.deepStrictEqual(calendarReleases(items, y, 4).rough.map((b) => b.id), []);
  assert.strictEqual(calendarReleases(items, y, 4).byDay.size, 0);
});

test("a cover tile asks for the bigger art where the source has one", () => {
  const { tileCoverUrl } = Backlog;
  assert.strictEqual(tileCoverUrl("https://cdn.akamai.steamstatic.com/steam/apps/620/header.jpg"),
    "https://cdn.akamai.steamstatic.com/steam/apps/620/library_600x900.jpg");
  assert.strictEqual(tileCoverUrl("https://image.tmdb.org/t/p/w92/abc.jpg"), "https://image.tmdb.org/t/p/w342/abc.jpg");
  assert.strictEqual(tileCoverUrl("https://s4.anilist.co/file/anilistcdn/media/anime/cover/medium/bx1.jpg"),
    "https://s4.anilist.co/file/anilistcdn/media/anime/cover/large/bx1.jpg");
  assert.strictEqual(tileCoverUrl("https://covers.openlibrary.org/b/id/1-M.jpg"), "https://covers.openlibrary.org/b/id/1-M.jpg");
  assert.strictEqual(tileCoverUrl(""), "");
});

console.log(`\n${passed} test(s) passed.`);
if (process.exitCode) console.log("Some tests FAILED — see above.");
