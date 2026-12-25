// Every tool the bridge offers, as one table that both front ends serve:
// mcp.js (any MCP client: Telemachus, Claude, Cursor...) and cli.js (any AI
// that can run a command). Each tool says whether it only reads; every write
// goes through change(), which cleans what it writes with the app's own
// sanitizers, stamps it the way the app stamps a save, and remembers how to
// undo it.
//
// When the app's data changes shape, this file and DATA.md change with it
// (CLAUDE.md, "The AI bridge"); test/bridge.test.js fails until they do.
"use strict";

const fs = require("fs");
const path = require("path");
const { load } = require("./load.js");
const { readConfig, openStore, undoLog, SetupError } = require("./store.js");

const L = load();
const { App, Finance, Journal, Backlog, Notes, Habits, Boards, Invest, Merge, Widgets, Recap, Home, Waypage, Health, Trello, Tasks, Tags } = L;
const shortSaleFail = (symbol, buys, events) => {
  const s = Invest.shortSale(buys, events);
  if (s) fail(`That leaves the sale of ${Invest.unitsText(s.sale.units)} of ${symbol} on ${s.sale.date} with only ${Invest.unitsText(s.held)} held before it. Check the dates and shares.`);
};

// ---------- the collections an AI may edit ----------
// `cats` names the list a `category` must come from; notes may have none.
const COLLECTIONS = {
  entries: { label: "timeline entry", clean: Journal.sanitizeEntry, cats: "categories", name: "title" },
  backlog: { label: "backlog item", clean: Backlog.sanitizeBacklog, cats: "categories", name: "title" },
  notes: { label: "note", clean: Notes.sanitizeNote, cats: "noteCategories", name: "title", optionalCat: true },
  financeEntries: { label: "expense", clean: Finance.sanitizeFinanceEntry, cats: "financeCategories", name: "note" },
  recurringExpenses: { label: "recurring expense", clean: Finance.sanitizeRecurring, cats: "financeCategories", name: "note" },
  habits: { label: "habit", clean: Habits.sanitizeHabit, name: "name" },
  projects: { label: "project", clean: Finance.sanitizeProject, name: "name" },
};
// Never handed to an AI: API keys and account names live in settings.
const SECRET_SETTINGS = ["mediaKeys", "steam", "anilist", "waypage", "stremio"];

// ---------- small helpers ----------
const today = () => Finance.localDateStr(new Date());
const nowIso = () => new Date().toISOString();
const { isDay } = require("../src/dates.js");
const lower = (s) => String(s == null ? "" : s).trim().toLowerCase();
const currencyOf = (data) => (data.settings && data.settings.currency) || "ILS";
const money = (data, n) => (Math.round(n * 100) / 100).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + " " + currencyOf(data);
const cut = (s, n) => { s = String(s || ""); return s.length > n ? s.slice(0, n - 1) + "…" : s; };
// How far a show has run (see DATA.md): "airing S3 7/10", "finished 24/24".
const airingFlag = (b) => [b.airing, b.airingSeason && "S" + b.airingSeason,
  b.episodesOut && (b.episodesTotal ? b.episodesOut + "/" + b.episodesTotal : b.episodesOut + " out")].filter(Boolean).join(" ");
// How far into it you are (0.292.0): "ep 7/12", "ch 40".
const progressFlag = (b) => (/manga/.test(b.mediaSource || "") ? "ch " : "ep ") + (+b.progress || 0) + (b.episodesTotal ? "/" + b.episodesTotal : "");
// An author given by hand is pinned, as one typed in the app is: a sync
// won't replace it (see DATA.md).
const authored = (a) => (a.author && String(a.author).trim() ? { author: String(a.author).trim(), overrides: { author: true } } : {});
const limitOf = (a, d) => Math.max(1, Math.min(500, parseInt(a.limit, 10) || d));
const head = (n, shown, what) => `${n} ${what}` + (n > shown ? ` (showing ${shown}; raise limit for more)` : "");

class InputError extends Error {}
const fail = (msg) => { throw new InputError(msg); };

function requireDate(s, field) {
  if (s == null || s === "") return null;
  if (!isDay(s)) fail(`${field} must be YYYY-MM-DD, got "${s}".`);
  return s;
}

// A category or project by name, case-insensitively, as its exact stored name.
function nameIn(data, key, wanted, what) {
  const names = (data[key] || []).map((c) => c.name);
  const hit = names.find((n) => lower(n) === lower(wanted));
  if (hit) return hit;
  fail(`No ${what} called "${wanted}". There are: ${names.join(", ") || "none"}.`);
}

// An expense category's subcategory (0.288.0), by name, under its parent.
function subIn(data, category, wanted) {
  const cat = (data.financeCategories || []).find((c) => c.name === category);
  const names = ((cat && cat.subs) || []).map((x) => x.name);
  const hit = names.find((n) => lower(n) === lower(wanted));
  if (hit) return hit;
  fail(`"${category}" has no subcategory called "${wanted}". It has: ${names.join(", ") || "none"}. Add one with lifelog_add_subcategory.`);
}
const catLabel = (f) => (f.subcategory ? `${f.category} › ${f.subcategory}` : f.category);

// An item by id, or by its name/title: exact first, then a unique partial.
function findItem(data, coll, ident) {
  const spec = COLLECTIONS[coll];
  const list = data[coll] || [];
  const want = String(ident == null ? "" : ident).trim();
  if (!want) fail(`Say which ${spec.label} (its id or ${spec.name}).`);
  const byId = list.find((x) => x.id === want);
  if (byId) return byId;
  const label = (x) => lower(x[spec.name] || (coll === "notes" ? x.text : ""));
  const exact = list.filter((x) => label(x) === lower(want));
  if (exact.length === 1) return exact[0];
  const part = list.filter((x) => label(x).includes(lower(want)));
  if (part.length === 1) return part[0];
  if (!part.length && !exact.length) fail(`No ${spec.label} matches "${want}".`);
  const some = (exact.length ? exact : part).slice(0, 8).map((x) => `${x.id} (${cut(x[spec.name] || x.text, 40)})`);
  fail(`Several ${spec.label}s match "${want}"; use an id: ${some.join("; ")}.`);
}

// The app's cleaning of an item, with what it refused said out loud rather
// than silently dropped.
function cleanItem(data, coll, item, asked) {
  const spec = COLLECTIONS[coll];
  if (item.category != null && item.category !== "" && spec.cats) {
    item.category = nameIn(data, spec.cats, item.category, "category");
  }
  if (item.subcategory && spec.cats === "financeCategories") item.subcategory = subIn(data, item.category, item.subcategory);
  if (item.project) item.project = nameIn(data, "projects", item.project, "project");
  const out = spec.clean(structuredClone(item));
  for (const k of Object.keys(asked || {})) {
    if (asked[k] == null || asked[k] === "") continue;
    if (!(k in out)) fail(`LifeLog doesn't keep "${k}" on this ${spec.label} (see lifelog_guide for its fields).`);
  }
  return out;
}

// ---------- reading ----------
// Three files: lifelog.json ("data"), and beside it the drawing boards'
// boards.json ("boards"), which the app keeps apart so drawing never slows a
// save, and the watchlist's investments.json ("invest"), kept apart so a
// build older than it can't drop it in a merge. (travel.json was a fourth
// until Travel moved out of LifeLog, 2026-11; nothing here touches it now.)
const SIBLINGS = {
  boards: { name: "boards.json", empty: { boards: [] }, keys: ["boards"] },
  // The Ledger's watchlist and its date pins (investments.json).
  invest: { name: "investments.json", empty: { watchlist: [], pins: [] }, keys: ["watchlist", "pins"] },
};
let store = null, cfg = null;
const siblingStores = {};
function storeOf(file) {
  if (!store) { cfg = readConfig(); store = openStore(cfg); }
  const sib = SIBLINGS[file];
  if (file && file !== "data" && !sib) fail(`LifeLog doesn't keep ${file} any more.`);
  if (!sib) return store;
  return siblingStores[file] = siblingStores[file] || store.sibling(sib.name, sib.empty);
}
// Weeks start where the app's Settings → Dates says, so a weekly goal is
// the same week here as on the phone. The date format is not followed: an
// AI reads "3 Nov 2026" without guessing whether 03/11 is March or November.
let seenSettings = null;
const Dates = require("../src/dates.js");
const Skips = require("../src/skips.js");
// The imports that remember what you left unticked (src/skips.js).
const IMPORT_SKIP_SOURCES = { steamWishlist: "Steam wishlist", steamOwned: "Steam games played", anilist: "AniList", stremio: "Stremio", hardcover: "Hardcover" };
Dates.bind(() => ({ weekStart: seenSettings && seenSettings.weekStart }));
const seen = (data) => { if (data && data.settings) seenSettings = data.settings; return data; };
async function readData() { return seen((await storeOf().read()).data); }
async function readInvest() { return Invest.sanitizeDoc((await storeOf("invest").read()).data); }
async function readBoards() {
  const doc = (await storeOf("boards").read()).data;
  return (doc.boards || []).map(Boards.sanitizeBoard);
}

// ---------- writing ----------
// apply(doc) changes the file's contents in place and returns
// { text, touched: [[coll, id]] }. Applied to the latest file each attempt,
// so a save that lost a race is simply made again on top of the newer one.
// One timestamp per change, so a new item's createdAt and updatedAt agree.
let changeNow = null;

// An item as it stands, for undo. Accomplishments are kept by year rather
// than in a list, so theirs carries the year as merge.js's __year does.
function snapshotOf(doc, coll, id) {
  // A settings map the change moved, by its key. Its "updatedAt" is the
  // map's content, so undo refuses only when that map itself changed since.
  if (coll === "settings") {
    const v = doc.settings && doc.settings[id];
    return v === undefined ? null : { id, value: structuredClone(v), updatedAt: JSON.stringify(v) };
  }
  if (coll === "accomplishments") {
    for (const [y, list] of Object.entries(doc.accomplishments || {})) {
      const a = (list || []).find((x) => x.id === id);
      if (a) return { ...a, __year: y };
    }
    return null;
  }
  return (doc[coll] || []).find((x) => x.id === id) || null;
}
function restoreItem(doc, coll, id, before) {
  if (coll === "settings") {
    doc.settings = doc.settings || {};
    if (before) doc.settings[id] = before.value; else delete doc.settings[id];
    return;
  }
  if (coll === "accomplishments") {
    removeAccomplishment(doc, id);
    if (before) {
      const { __year, ...a } = before;
      (doc.accomplishments[__year] = doc.accomplishments[__year] || []).push(a);
    }
    return;
  }
  if (before) replaceItem(doc, coll, before);
  else doc[coll] = (doc[coll] || []).filter((x) => x.id !== id);
}

// A board's or a ticker's updatedAt moves when it changes, as the app's
// changed() does; merge.js's stamping covers lifelog.json's collections only.
function stampSibling(before, doc, keys, now) {
  for (const k of keys) {
    const was = new Map((before[k] || []).map((b) => [b.id, JSON.stringify({ ...b, updatedAt: 0 })]));
    for (const b of doc[k] || []) if (was.get(b.id) !== JSON.stringify({ ...b, updatedAt: 0 })) b.updatedAt = now;
  }
}

// Who made a change, named in its commit message, which the app's History
// reads to tag the save ("LifeLog bridge (Telemachus): Logged …"): the MCP
// client's name, or LIFELOG_CLIENT_NAME. The names SDKs send by default say
// nothing, so they're left out and History just says AI.
let client = "";
function setClient(name) {
  const n = String(process.env.LIFELOG_CLIENT_NAME || name || "").replace(/[^\w .-]/g, "").trim().slice(0, 40);
  client = /^(mcp|client|python|node|unknown)$/i.test(n) ? "" : n;
}
setClient("");
function commitMessage(summary, text) {
  // The item id a reply ends with is for the AI, not for History.
  const first = String(text || "").split("\n")[0].trim().replace(/ id \S+$/, "");
  return `LifeLog bridge${client ? " (" + client + ")" : ""}: ${cut(first || summary, 160)}`;
}

// While lifelog_batch gathers its steps, change() hands each one over
// instead of saving it, so the lot is saved (and undone) as one.
let batch = null;

// One file's change, saved; returns its text and the undo record's items.
async function commit(file, summary, apply) {
  if (batch) fail("This tool can't be part of a batch; run it on its own.");
  const s = storeOf(file);
  for (let attempt = 0; attempt < 5; attempt++) {
    const { data, version } = await s.read();
    if (!SIBLINGS[file]) {
      if ((data.version || 1) > Merge.DATA_FORMAT) throw new Error("This data was written by a newer LifeLog than this bridge can save without losing some of it. Update the LifeLog code the bridge runs from (git pull), then try again. Nothing was changed.");
      seen(data);
    }
    const before = structuredClone(data);
    const now = changeNow = nowIso();
    let out;
    try { out = apply(data); } finally { changeNow = null; }
    if (SIBLINGS[file]) stampSibling(before, data, SIBLINGS[file].keys, now);
    else { Merge.stampChangedItems(before, data, now); data.exportedAt = now; }
    if (await s.write(data, version, commitMessage(summary, out.text))) {
      const items = out.touched.map(([coll, id]) => ({
        ...(SIBLINGS[file] ? { file } : {}), coll, id,
        before: snapshotOf(before, coll, id),
        after: (snapshotOf(data, coll, id) || {}).updatedAt || null,
      }));
      return { text: out.text, items, at: now };
    }
    await new Promise((r) => setTimeout(r, 500 * (attempt + 1)));
  }
  throw new Error("LifeLog kept changing while saving; try again.");
}

async function change(summary, apply, { undoable = true, file = "data" } = {}) {
  if (batch) { batch.push({ file, summary, apply }); return ""; }
  const done = await commit(file, summary, apply);
  if (undoable && done.items.length) undoLog(cfg).push({ summary, at: done.at, items: done.items });
  return done.text;
}

function addItem(data, coll, item) {
  const now = changeNow || nowIso();
  const fresh = cleanItem(data, coll, { id: L.uid(), createdAt: now, updatedAt: now, ...item }, item);
  (data[coll] = data[coll] || []).push(fresh);
  return fresh;
}

function replaceItem(data, coll, item) {
  const list = data[coll] || [];
  const i = list.findIndex((x) => x.id === item.id);
  if (i < 0) list.push(item); else list[i] = item;
  data[coll] = list;
}

// ---------- accomplishments, bills, boards, category names ----------
// Accomplishments are the timeline's year highlights, kept by year.
function allAccomplishments(data) {
  return Object.entries(data.accomplishments || {}).flatMap(([y, list]) => (list || []).map((a) => ({ ...a, year: y })));
}
function findAccomplishment(data, ident) {
  const want = String(ident == null ? "" : ident).trim();
  if (!want) fail("Say which accomplishment (its id or text).");
  const all = allAccomplishments(data);
  const hit = all.find((a) => a.id === want) || pickByText(all, want, (a) => a.text, "accomplishment");
  return hit;
}
function removeAccomplishment(data, id) {
  for (const y of Object.keys(data.accomplishments || {})) {
    data.accomplishments[y] = data.accomplishments[y].filter((a) => a.id !== id);
    if (!data.accomplishments[y].length) delete data.accomplishments[y];
  }
}
function pickByText(list, want, textOf, what) {
  const exact = list.filter((x) => lower(textOf(x)) === lower(want));
  if (exact.length === 1) return exact[0];
  const part = list.filter((x) => lower(textOf(x)).includes(lower(want)));
  if (part.length === 1 && !exact.length) return part[0];
  if (!part.length) fail(`No ${what} matches "${want}".`);
  fail(`Several ${what}s match "${want}"; use an id: ${(exact.length ? exact : part).slice(0, 8).map((x) => `${x.id} (${cut(textOf(x), 40)})`).join("; ")}.`);
}

// A bill by any of its plans' ids, or by name among the bills the Ledger
// shows: a bill whose price changed is a chain of plans sharing one name.
function findBill(data, ident) {
  const want = String(ident == null ? "" : ident).trim();
  if (!want) fail("Say which recurring bill (its id or name).");
  const all = data.recurringExpenses || [];
  const byId = all.find((r) => r.id === want);
  const rec = byId || pickByText(bills(data), want, (r) => r.note || r.category, "recurring bill");
  const chain = Finance.planChain(all, rec);
  return { latest: chain[chain.length - 1], chain };
}

function findBoard(list, ident) {
  const want = String(ident == null ? "" : ident).trim();
  if (!want) fail("Say which board (its id or name).");
  return list.find((b) => b.id === want) || pickByText(list, want, (b) => b.name, "board");
}
function findWatch(list, ident) {
  const want = String(ident == null ? "" : ident).trim();
  if (!want) fail("Say which ticker (its symbol or id).");
  const sym = Invest.cleanSymbol(want);
  return list.find((w) => w.id === want) || (sym && list.find((w) => w.symbol === sym))
    || pickByText(list.filter((w) => w.name), want, (w) => w.name, "ticker on the watchlist");
}
// A ticker's daily closes from Tiingo, with the key from the app's settings.
// Node isn't a browser, so it's asked directly, not through the proxy. Null
// when there's no key; an error message when Tiingo said no.
// A ticker's closes from a day on, with its splits and cash dividends
// over the same days ({ points, events }), null without a Tiingo key, or
// what went wrong in words.
async function pricesOf(data, symbol, startDate) {
  const key = String(((data.settings || {}).mediaKeys || {}).tiingo || "").trim();
  if (!key) return null;
  try {
    const res = await fetch("https://api.tiingo.com/tiingo/daily/" + encodeURIComponent(symbol) + "/prices?startDate=" + startDate, {
      headers: { Authorization: "Token " + key, "User-Agent": "LifeLog-bridge" }, signal: AbortSignal.timeout(20000),
    });
    if (!res.ok) return "Tiingo answered " + res.status + (res.status === 404 ? " (it doesn't know " + symbol + ")" : "");
    const rows = await res.json();
    return { points: Invest.parseTiingo(rows), events: Invest.parseEvents(rows) };
  } catch (e) { return "couldn't reach Tiingo"; }
}
async function closesOf(data, symbol, startDate) {
  const p = await pricesOf(data, symbol, startDate);
  return p && typeof p === "object" ? p.points : p;
}
// A ticker's splits and dividends since its first buy, for counting shares
// across a split; [] without a key or an answer (none known, as in the app
// before its prices load).
async function eventsSince(data, symbol, buys) {
  const first = (buys || []).map((b) => b.date).sort()[0];
  if (!first) return [];
  const p = await pricesOf(data, symbol, first);
  return p && typeof p === "object" ? p.events : [];
}
const dayBefore = (day, n = 10) => Finance.localDateStr(new Date(Date.parse(day + "T12:00:00Z") - n * 864e5));
// Today's price from Tiingo's IEX feed, while the market trades after the
// last close (the app's own window): { price, day, at } or null.
async function liveOf(data, symbol, lastDay) {
  const key = String(((data.settings || {}).mediaKeys || {}).tiingo || "").trim();
  if (!key || !lastDay || Date.now() < Invest.nyTime(Invest.nextTradingDay(lastDay), 9 * 60 + 30)) return null;
  try {
    const res = await fetch("https://api.tiingo.com/iex/" + encodeURIComponent(symbol), {
      headers: { Authorization: "Token " + key, "User-Agent": "LifeLog-bridge" }, signal: AbortSignal.timeout(20000),
    });
    if (!res.ok) return null;
    const live = Invest.parseLive(await res.json());
    return live && live.day > lastDay ? live : null;
  } catch (e) { return null; }
}
function boardTexts(b) {
  return (b.elements || []).filter((e) => e.t === "text" && String(e.text || "").trim()).map((e) => String(e.text).trim());
}
// A board's pictures (t "img"): kept on the images branch (`img`), a web
// picture shown from its address (`url`), or a file an import couldn't find
// (`miss`).
// What a board's elements link to (Nov 2026): "note:<id>" or "board:<id>".
function boardLinks(b, notes, boards) {
  return (b.elements || []).filter((e) => e.ln).map((e) => {
    const [kind, id] = String(e.ln).split(":");
    const what = e.t === "text" ? `"${cut(e.text, 60)}"` : e.t === "img" ? "a picture" : `a ${e.t === "rect" ? "rectangle" : e.t}`;
    const n = kind === "note" ? notes.find((x) => x.id === id) : null;
    const o = kind === "board" ? boards.find((x) => x.id === id) : null;
    const to = n ? `note "${cut(Notes.linkTitle(n) || n.text, 60)}" (${n.id})` : o ? `board "${o.name}" (${o.id})` : `a ${kind} that's gone (${id})`;
    return `- ${what} → ${to}`;
  });
}
// The cards, players and Home panels on a board (Nov 2026), each a line.
function boardLive(b, notes) {
  return (b.elements || []).filter((e) => e.t === "card" || e.t === "embed" || e.t === "panel").map((e) => {
    if (e.t === "embed") return `- a player: ${e.url}  (${e.id})`;
    if (e.t === "panel") { const s = (Home.SECTIONS.find(([id]) => id === e.kind) || [])[1] || e.kind; return `- Home's ${s} panel, live  (${e.id})`; }
    const n = notes.find((x) => x.id === e.ref);
    if (!n) return `- a card of a note that's gone (${e.ref})  (${e.id})`;
    if (e.item) { const it = (n.items || []).find((i) => i.id === e.item); return it ? `- a card of the task "${cut(it.text, 60)}" in "${cut(n.text, 40)}" [${it.done ? "x" : " "}] (${n.id})  (${e.id})` : `- a card of a task that's gone  (${e.id})`; }
    return `- a card of the ${n.kind === "list" ? "tasks list" : n.kind === "quote" ? "quote" : "note"} "${cut(Notes.linkTitle(n) || n.text, 60)}" (${n.id})  (${e.id})`;
  });
}
// ---------- drawing on boards (Nov 2026) ----------
// Colours, widths and sizes by the names the board's bar shows.
const BOARD_COLORS = { ink: "ink", red: "#e03131", blue: "#1971c2", green: "#2f9e44", orange: "#f08c00", purple: "#9c36b5" };
const BOARD_WIDTHS = { thin: 2, medium: 4, bold: 8 };
const TEXT_SIZES = { small: 2, medium: 4, large: 8 };
const colorName = (c) => Object.keys(BOARD_COLORS).find((k) => BOARD_COLORS[k] === (c || "ink")) || c;
function boardColor(v) {
  if (v == null) return undefined;
  const k = lower(v);
  if (BOARD_COLORS[k]) return BOARD_COLORS[k];
  if (/^#[0-9a-f]{6}$/i.test(String(v))) return String(v).toLowerCase();
  fail(`"${v}" isn't a board colour: ${Object.keys(BOARD_COLORS).join(", ")}, or a #rrggbb hex.`);
}
function boardWidth(v, text) {
  if (v == null) return undefined;
  const table = text ? TEXT_SIZES : BOARD_WIDTHS;
  const n = table[lower(v)];
  if (!n) fail(`"${v}" isn't a ${text ? "text size" : "width"}: ${Object.keys(table).join(", ")}.`);
  return n;
}
const HEADS = ["none", "end", "both"];
const headsOf = (e) => (HEADS.includes(e.ah) ? e.ah : e.t === "arrow" ? "end" : "none");
const SHAPE_NAMES = { rect: "rectangle", ellipse: "ellipse", line: "line", arrow: "arrow", text: "text", pen: "pen stroke", img: "picture", card: "card", embed: "player", panel: "Home panel" };
// One line per element, with everything an AI needs to place or change it.
function describeElement(e, notes) {
  const r = (n) => Math.round(n);
  const box = Boards.bbox(e);
  const style = [];
  if (Boards.styleFor(e.t).color) style.push(colorName(e.c));
  if (e.t === "text") style.push((Object.keys(TEXT_SIZES).find((k) => TEXT_SIZES[k] === e.sw) || "medium") + (e.fs ? ` (resized, ${r(e.fs)}px)` : ""));
  else if (Boards.styleFor(e.t).width) style.push(Object.keys(BOARD_WIDTHS).find((k) => BOARD_WIDTHS[k] === e.sw) || `width ${e.sw}`);
  if (e.f) style.push("filled");
  if (e.t === "line" || e.t === "arrow") { style.push(`heads ${headsOf(e)}`); if (e.ds) style.push("dashed"); }
  if (e.a) style.push(`turned ${r(e.a * 180 / Math.PI)}°`);
  if (e.lk) style.push("locked");
  if (e.gp) style.push(`group ${e.gp}`);
  if (e.ln) style.push(`links to ${e.ln}`);
  let where;
  if (e.t === "line" || e.t === "arrow") {
    where = `from ${r(e.x)},${r(e.y)} to ${r(e.x2)},${r(e.y2)}`;
    if (e.b1) where += `, start stuck to ${e.b1.id}`;
    if (e.b2) where += `, end stuck to ${e.b2.id}`;
  } else where = `at ${r(box.x)},${r(box.y)}, ${r(box.w)}×${r(box.h)}`;
  let what = SHAPE_NAMES[e.t] || e.t;
  if (e.t === "text") what += ` "${cut(String(e.text).replace(/\s+/g, " "), 80)}"`;
  if (e.t === "card") { const n = notes.find((x) => x.id === e.ref); what += n ? ` of "${cut(Notes.linkTitle(n) || n.text, 50)}" (${n.id})` : " of a note that's gone"; }
  if (e.t === "embed") what += ` ${e.url}`;
  if (e.t === "panel") what += ` ${e.kind}`;
  return `- ${what} (${e.id}) ${where}${style.length ? "; " + style.join(", ") : ""}`;
}
// Where a stuck end sits on a shape: the middle of the side that faces the
// other end.
function facingSide(shape, toward) {
  const b = Boards.bbox(shape), cx = b.x + b.w / 2, cy = b.y + b.h / 2;
  const dx = toward[0] - cx, dy = toward[1] - cy;
  if (Math.abs(dx) * b.h >= Math.abs(dy) * b.w) return { id: shape.id, fx: dx >= 0 ? 1 : 0, fy: 0.5 };
  return { id: shape.id, fx: 0.5, fy: dy >= 0 ? 1 : 0 };
}
const centreOf = (e) => { const b = Boards.bbox(e); return [b.x + b.w / 2, b.y + b.h / 2]; };
const BOARD_TEXT_PX = { 2: 18, 4: 26, 8: 40 };
// A board's elements to work on, by id; a group comes along whole, as a tap
// on one of it picks all of it in the app.
function boardElementsById(raw, ids, b) {
  const els = raw.elements || [];
  const want = new Set((ids || []).map(String));
  const missing = [...want].filter((id) => !els.some((e) => e.id === id));
  if (missing.length) fail(`No element ${missing.join(", ")} on "${b.name}" (lifelog_board_elements lists them).`);
  return Boards.withGroups(els, want);
}
const boardPictures = (b) => (b.elements || []).filter((e) => e.t === "img");
const picturesNote = (b) => { const n = boardPictures(b).length; return n ? `, ${n} picture${n === 1 ? "" : "s"}` : ""; };

// The category lists by what the user calls them, and the rename that
// carries a name through every item holding it: the app's own.
const NAME_LISTS = {
  timeline: { list: "categories", label: "timeline category", rename: (d, from, to) => { Journal.renameCategory(d, from, to); return Journal.moveCategorySources(d, from, to).map((k) => ["settings", k]); }, uses: ["entries", "backlog"] },
  expense: { list: "financeCategories", label: "expense category", rename: (d, from, to) => Finance.renameFinanceCategory(d, from, to), uses: ["financeEntries", "recurringExpenses"] },
  note: { list: "noteCategories", label: "note category", rename: (d, from, to) => Notes.renameNoteCategory(d, from, to), uses: ["notes"] },
  project: { list: "projects", label: "project", rename: (d, from, to) => Finance.renameProject(d, from, to), uses: ["financeEntries", "recurringExpenses"] },
};

// The app's palette for a new category (CATEGORY_PALETTE in app.js).
const CAT_PALETTE = ["#e23b3b", "#e2723b", "#e2b23b", "#9fe23b", "#3be25a", "#3bb2e2", "#5b8cff", "#723be2", "#b23be2", "#e23b72", "#7a8a99"];

// A sub's rename (or, with `to` null, its removal) carried through the
// expenses and bills, as the app's; returns what it touched.
function subMove(d, parent, from, to) {
  const before = new Map(["financeEntries", "recurringExpenses"].flatMap((k) => (d[k] || []).map((x) => [k + "\u0000" + x.id, JSON.stringify(x)])));
  Finance.renameFinanceSubcategory(d, parent, from, to);
  return ["financeEntries", "recurringExpenses"].flatMap((k) => (d[k] || []).filter((x) => before.get(k + "\u0000" + x.id) !== JSON.stringify(x)).map((x) => [k, x.id]));
}

// ---------- what reads see ----------
// An expense row, recurring charges included, as the Ledger counts them.
function effectiveExpenses(data, until) {
  const out = (data.financeEntries || []).map((f) => ({ ...f, kind: "expense" }));
  for (const r of data.recurringExpenses || []) {
    for (const c of Finance.planCharges(r, until)) if (!c.skipped) out.push({ ...c, kind: "recurring" });
  }
  return out;
}

function untilDate(end) {
  const t = new Date(today() + "T00:00:00");
  if (!end) return t;
  const e = new Date(end + "T00:00:00");
  return e > t ? e : t;
}

function expenseRows(data, a) {
  const start = requireDate(a.start_date, "start_date") || "0000-00-00";
  const end = requireDate(a.end_date, "end_date") || today();
  const q = lower(a.query);
  const until = untilDate(end);
  return effectiveExpenses(data, until).filter((f) => {
    const d = String(f.date || "");
    if (d < start || d > end) return false;
    if (a.include_recurring === false && f.kind === "recurring") return false;
    if (a.category && lower(f.category) !== lower(a.category)) return false;
    // "" is the category's expenses with no subcategory.
    if (a.subcategory != null && lower(f.subcategory || "") !== lower(a.subcategory)) return false;
    if (a.project && lower(f.project) !== lower(a.project)) return false;
    if (q && !lower(f.note).includes(q) && !lower(catLabel(f)).includes(q)) return false;
    return true;
  });
}

function expenseLine(data, f) {
  const fx = f.currency ? ` (${f.fxAmount} ${f.currency} at ${f.rate})` : "";
  const bits = [f.kind === "recurring" ? "recurring" : "", f.project, f.note].filter(Boolean).join(" · ");
  const id = f.kind === "recurring" ? `plan ${f.recurringId}` : f.id;
  return `- ${f.date} ${money(data, +f.amount || 0)}${fx} [${catLabel(f)}]${bits ? " " + bits : ""}  (${id})`;
}

// The bills as the Ledger lists them: one per chain, its latest plan.
function bills(data) {
  const all = data.recurringExpenses || [];
  const replaced = new Set(all.map((r) => r.prevId).filter(Boolean));
  return all.filter((r) => !replaced.has(r.id));
}

function nextCharge(r) {
  const t = today();
  const far = new Date(); far.setDate(far.getDate() + 400);
  const c = Finance.planCharges(r, far).find((x) => x.date > t && !x.skipped);
  return c || null;
}

const PER_MONTH = { weekly: 52 / 12, monthly: 1, yearly: 1 / 12 };

function habitLine(h, t) {
  const mark = Habits.markOf(h, t);
  const due = Habits.isDue(h, t);
  const p = Habits.progressOf(h, t);
  const amount = (n) => (Habits.isMinutes(h) ? Habits.minutesLabel(n) : String(n));
  const when = p.period === "day" ? "today" : `this ${p.period} (to ${p.to})`;
  const state = !due ? "not due today" : !h.avoid && (Habits.isPeriodic(h) || Habits.isMinutes(h))
    ? (p.met ? `done ${when}: ${amount(p.done)} of ${amount(p.target)}` : `${amount(p.done)} of ${amount(p.target)} ${when}, ${amount(p.left)} to go`)
    : Habits.isDone(h, t)
    ? (h.avoid ? `kept today (${mark} of at most ${h.limit || 0})` : "done today")
    : (h.avoid ? `over the limit today (${mark})` : h.target > 1 ? `${mark} of ${h.target} today` : "not done yet today");
  const days = [];
  for (let i = 13; i >= 0; i--) {
    const d = Finance.addDaysStr(t, -i);
    days.push(!Habits.isDue(h, d) ? "·" : Habits.isPeriodic(h) ? (Habits.markOf(h, d) ? "✓" : "·")
      : Habits.isDone(h, d) ? (h.avoid && i === 0 && !Habits.markOf(h, d) ? "○" : "✓") : "✗");
  }
  const unit = Habits.isPeriodic(h) ? " " + Habits.periodWord(p.period, 2) : "";
  return `- ${h.name}${h.avoid ? " (avoiding)" : ""} [${h.avoid ? Habits.cadenceLabel(h) : Habits.goalLabel(h)}]: ${state}; streak ${Habits.streakOf(h, t)}${unit}, best ${Habits.bestStreakOf(h, t)}; last 14 days ${days.join("")}  (${h.id})`;
}

// " #weekend #camping", or nothing.
const tagsText = (tags) => (tags && tags.length ? " " + tags.map((t) => "#" + t).join(" ") : "");
// Tags as a tool takes them: a list, or one string split at commas.
const tagsArg = (v) => Tags.clean(Array.isArray(v) ? v : String(v == null ? "" : v).split(","));
const TAGS_ARG = { type: "array", items: { type: "string" }, description: "Tags (replaces the ones it has; [] for none)" };
function noteText(n, max) {
  const items = n.kind === "list" ? (n.items || []).map((i) => `\n    [${i.done ? "x" : " "}] ${i.text}${tagsText(i.tags)}  (${i.id})`).join("") : "";
  const by = n.kind === "quote" ? [n.author, n.source].filter(Boolean).join(", ") : "";
  return `${n.title || (n.kind === "list" ? "List" : n.kind === "quote" ? "Quote" : "Note")}`
    + `${n.category ? " [" + n.category + "]" : ""}${tagsText(n.tags)}${n.template ? " (template)" : ""}${n.fav ? " ★" : ""}${n.pinned ? " (pinned to Home)" : ""} (${String(n.createdAt || "").slice(0, 10)}, ${n.id})`
    + (n.text ? ": " + cut(n.text, max) : "") + (by ? " — " + by : "") + items;
}

// ---------- the tools ----------
// Pictures in notes (0.297.0): what a note's text points at, and what kind
// of file some bytes are.
function noteImageRefs(text) {
  const out = [];
  const re = /!\[\[([^\]|]+)(?:\|[^\]]*)?\]\]|!\[([^\]]*)\]\(((?:[^()\s]|\([^()\s]*\))+)(?:\s+"[^"]*")?\)/g;
  for (const m of String(text || "").matchAll(re)) {
    const src = m[1] != null ? m[1].trim() : m[3];
    const kept = /^lifelog-img:([a-z0-9]{8,40}\.(?:jpg|png|gif|webp))$/.exec(src);
    out.push({ src, alt: m[2] || "", id: kept ? kept[1] : null, web: /^https?:/i.test(src) });
  }
  return out;
}
function imageType(b) {
  if (!b || b.length < 12) return null;
  if (b[0] === 0xff && b[1] === 0xd8) return "image/jpeg";
  if (b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47) return "image/png";
  if (b.slice(0, 3).toString() === "GIF") return "image/gif";
  if (b.slice(0, 4).toString() === "RIFF" && b.slice(8, 12).toString() === "WEBP") return "image/webp";
  return null;
}

const S = {
  str: (description, extra) => ({ type: "string", description, ...extra }),
  int: (description) => ({ type: "integer", description }),
  num: (description) => ({ type: "number", description }),
  bool: (description) => ({ type: "boolean", description }),
  date: (description) => ({ type: "string", description: description + " (YYYY-MM-DD)" }),
  limit: { type: "integer", description: "Most rows to return" },
};

// ---------- tasks (a checklist's items) ----------
const TASK_FIELDS = {
  note: S.str("Description (Markdown)"),
  priority: S.int("1 high, 2 medium, 3 low; 0 for none"),
  date: S.date("The day to do it"),
  time: S.str("HH:MM, with a date"),
  repeat: S.str("With a date: day, weekday, week, month, year, or \"every N days|weeks|months|years\"; none to stop"),
  repeat_from_done: S.bool("Count the next date from when it's ticked rather than from its date (chores)"),
  remind: S.int("Minutes before its date and time to remind (an all-day task counts from 09:00 that day, so 0 is 09:00 on the day and 1440 the day before); -1 for none"),
  deadline: S.date("The day it must be done by"),
  category: S.str("A note category of its own (none = its list's)"),
  tags: TAGS_ARG,
};
function pickTask(items, ref) {
  const r = lower(ref);
  const hit = items.find((i) => i.id === ref) || items.find((i) => lower(i.text) === r)
    || (items.filter((i) => lower(i.text).includes(r)).length === 1 ? items.find((i) => lower(i.text).includes(r)) : null);
  return hit || fail(`No single task matches "${ref}" in that checklist.`);
}
function parseRepeat(s, d) {
  const v = lower(s);
  if (!v || v === "none" || v === "never") return null;
  if (["day", "week", "month", "year"].includes(v)) return { every: 1, unit: v };
  if (v === "daily") return { every: 1, unit: "day" };
  if (v === "weekly") return { every: 1, unit: "week" };
  if (v === "monthly") return { every: 1, unit: "month" };
  if (v === "yearly") return { every: 1, unit: "year" };
  if (v === "weekday" || v === "weekdays") {
    const ws = (d.settings && +d.settings.weekStart) || 0;
    return { every: 1, unit: "week", days: ws === 6 ? [0, 1, 2, 3, 4] : [1, 2, 3, 4, 5] };
  }
  const m = /^every\s+(\d+)\s+(day|week|month|year)s?$/.exec(v);
  if (m) return { every: Math.max(1, Math.min(999, +m[1])), unit: m[2] };
  fail(`repeat "${s}" isn't one I know: day, weekday, week, month, year, or "every N days|weeks|months|years".`);
}
// The fields given, onto a task (copy); empty clears.
function applyTaskFields(d, it, a) {
  const clear = (v) => v === "" || v === null;
  if (a.note != null) { if (clear(a.note) || !String(a.note).trim()) delete it.note; else it.note = String(a.note); }
  if (a.priority != null) { const p = Math.round(+a.priority); if (p >= 1 && p <= 3) it.priority = p; else if (p === 0) delete it.priority; else fail("priority is 1 (high), 2, 3 (low) or 0 for none."); }
  if (a.date != null) { if (clear(a.date)) { for (const k of ["date", "time", "repeat", "remind"]) delete it[k]; } else it.date = requireDate(a.date, "date"); }
  if (a.time != null) { if (clear(a.time)) delete it.time; else if (/^([01]\d|2[0-3]):[0-5]\d$/.test(a.time)) it.time = a.time; else fail(`time must be HH:MM, got "${a.time}".`); }
  if (a.repeat != null) { const r = parseRepeat(a.repeat, d); if (r) it.repeat = r; else delete it.repeat; }
  if (a.repeat_from_done != null && it.repeat) { if (a.repeat_from_done) it.repeat.fromDone = true; else delete it.repeat.fromDone; }
  if (a.remind != null) { const m = Math.round(+a.remind); if (m < 0 || clear(a.remind)) delete it.remind; else it.remind = m; }
  if (a.deadline != null) { if (clear(a.deadline)) delete it.deadline; else it.deadline = requireDate(a.deadline, "deadline"); }
  if (a.category != null) { if (clear(a.category) || !String(a.category).trim()) delete it.category; else it.category = nameIn(d, "noteCategories", a.category, "note category"); }
  if (a.tags != null) Tags.setOn(it, tagsArg(a.tags));
  if ((it.time || it.repeat || it.remind != null) && !it.date) fail("A time, repeat or reminder needs a date.");
}
// One line of what's set on a task.
function taskLine(it) {
  const bits = [];
  if (it.done) bits.push("done");
  if (it.date) bits.push(it.date + (it.time ? " " + it.time : ""));
  if (it.priority) bits.push(["", "high", "medium", "low"][it.priority] + " priority");
  if (it.repeat) bits.push(Tasks.repeatText(it.repeat).toLowerCase());
  if (it.remind != null && it.date) bits.push("reminder " + Tasks.remindText(it).toLowerCase());
  if (it.deadline) bits.push("deadline " + it.deadline);
  if (it.category) bits.push("category " + it.category);
  if (it.note) bits.push("has a description");
  if (it.tags) bits.push("tags " + it.tags.join(", "));
  return bits.join(", ") || "plain";
}
// A tag renamed (or deleted, `to` empty) over lifelog.json and boards.json,
// saved as one undoable step, as lifelog_rename_category does a category.
async function renameTagEverywhere(from, to) {
  const tag = Tags.cleanOne(from);
  if (!tag) fail("Give the tag.");
  to = to == null ? "" : String(to);
  if (to && !Tags.cleanOne(to)) fail("new_name can't be empty; lifelog_delete_tag takes a tag off.");
  const summary = to ? `rename tag "${tag}" to "${Tags.cleanOne(to)}"` : `delete tag "${tag}"`;
  let saved = false;
  const main = await commit("data", summary, (d) => {
    const hit = Tags.renameIn({ notes: d.notes || [], cats: d.noteCategories || [] }, tag, to);
    // Tags made in the app's Tags row and not used yet (settings.tagNames).
    const names = d.settings && Tags.renamed(d.settings.tagNames, tag, to);
    if (names) { saved = true; if (names.length) d.settings.tagNames = names; else delete d.settings.tagNames; }
    return { text: "", touched: [...[...hit.notes].map((n) => ["notes", n.id]), ...hit.cats.map((c) => ["noteCategories", c.id])] };
  });
  // boards.json only when a board carries it, so nothing is written for nothing.
  const onBoards = (await readBoards()).some((b) => Tags.has(b.tags, tag));
  const boards = onBoards ? await commit("boards", summary, (doc) => {
    const hit = Boards.renameTagIn(doc.boards || [], tag, to);
    return { text: "", touched: hit.map((b) => ["boards", b.id]) };
  }) : { items: [] };
  const items = main.items.concat(boards.items);
  if (!items.length && !saved) fail(`No note, task or board has the tag "${tag}". lifelog_tags lists them.`);
  undoLog(cfg).push({ summary, at: main.at, items });
  return to ? `Renamed the tag "${tag}" to "${Tags.cleanOne(to)}" on ${items.length} thing${items.length === 1 ? "" : "s"} (a checklist counts once for its tasks).`
    : `Took the tag "${tag}" off ${items.length} thing${items.length === 1 ? "" : "s"}. Nothing else was deleted.`;
}
const COLL_ENUM = Object.keys(COLLECTIONS);
const SEARCH_COLLS = ["entries", "backlog", "notes", "financeEntries", "recurringExpenses", "habits", "accomplishments", "boards"];

// The day of the month it finished (0.281.0): the one given, or today's
// when the month is left to default too. Nothing reads it yet.
function finishDay(a, year, month, now) {
  if (a.day == null) return !a.year && !a.month ? now.getDate() : null;
  const day = +a.day;
  if (!(Number.isInteger(day) && day >= 1 && day <= new Date(year, month, 0).getDate())) fail(`day must be 1-${new Date(year, month, 0).getDate()} for that month.`);
  return day;
}

const TOOLS = [
  {
    name: "lifelog_overview",
    description: "Start here. Today's date, the home currency, how much is in each part of LifeLog, and the exact category, project and habit names other tools need.",
    readOnly: true,
    input: {},
    async run() {
      const d = await readData();
      const names = (k) => (d[k] || []).map((c) => c.name).join(", ") || "none";
      const behind = d.appVersion && Merge.compareVersions(d.appVersion, L.version) > 0;
      return [
        `Today is ${today()}. Home currency: ${currencyOf(d)}. Weeks start on ${Dates.WEEKDAY_NAMES[Dates.weekStart()]}. Data from ${storeOf().where()}.`,
        `Timeline entries: ${(d.entries || []).length}. Backlog: ${(d.backlog || []).length}. Notes: ${(d.notes || []).length}. Expenses: ${(d.financeEntries || []).length}, plus ${bills(d).length} recurring bills. Habits: ${(d.habits || []).filter((h) => !h.archivedAt).length} active. Accomplishments: ${allAccomplishments(d).length}. Drawing boards: see lifelog_boards.`,
        `Timeline and backlog categories: ${names("categories")}.`,
        `Expense categories: ${(d.financeCategories || []).map((c) => c.name + (c.subs && c.subs.length ? ` (subcategories: ${c.subs.map((x) => x.name).join(", ")})` : "")).join(", ") || "none"}.`,
        `Note categories: ${names("noteCategories")}.`,
        `Projects: ${names("projects")}.`,
        `Habits: ${(d.habits || []).filter((h) => !h.archivedAt).map((h) => h.name).join(", ") || "none"}.`,
        `Amounts are always in the home currency; an expense paid in another one also keeps currency, fxAmount and rate. Spending totals include recurring bills. Lists show ids in brackets; use them to edit.`,
        behind ? `Warning: this data was last written by LifeLog ${d.appVersion}, newer than this bridge (${L.version}). Update the LifeLog code the bridge runs from (git pull) before editing.` : "",
      ].filter(Boolean).join("\n");
    },
  },
  {
    name: "lifelog_guide",
    description: "How LifeLog's data is shaped: every collection, every field and what it means. Read before editing with lifelog_update_item, or when unsure what a field holds.",
    readOnly: true,
    input: { section: S.str("Only this part, e.g. 'expenses', 'habits', 'notes'") },
    async run(a) {
      const doc = fs.readFileSync(path.join(__dirname, "DATA.md"), "utf8");
      if (!a.section) return doc;
      const parts = doc.split(/\n(?=## )/);
      const hit = parts.filter((p) => lower(p.split("\n")[0]).includes(lower(a.section)));
      return hit.length ? hit.join("\n") : "No section like that. Sections: " + parts.map((p) => p.split("\n")[0].replace(/^#+ /, "")).join(", ");
    },
  },
  {
    name: "lifelog_sync_space",
    description: "How much of the GitHub data repo's room is used and left, and what takes it (notes, timeline, backlog, ledger, habits, settings, boards, investments, pictures, history), as Settings → Sync → Space on GitHub shows it. GitHub's size covers the whole repo against the 5 GB it asks a repo to stay under, and updates a while after a push.",
    readOnly: true,
    input: {},
    async run() {
      const st = storeOf();
      if (!st.space) return `Not syncing through GitHub (data from ${st.where()}), so there's no repo size to show.`;
      const used = await st.space();
      if (used == null) return "GitHub didn't say how big the repo is.";
      const ALL = 5e9;
      const size = (b) => b >= 9.995e8 ? (b / 1e9).toFixed(b >= 1e10 ? 0 : 1) + " GB" : b >= 9.995e5 ? (b / 1e6).toFixed(b >= 1e7 ? 0 : 1) + " MB" : Math.max(1, Math.round(b / 1e3)) + " KB";
      const out = [`${size(Math.max(0, ALL - used))} left: ${size(Math.max(used, 1000))} of ${size(ALL)} used (${Math.round(Math.min(1, used / ALL) * 100)}%), in ${st.where()}.`];
      // What takes it, as Settings → Sync → Space on GitHub lists it.
      const d = await readData();
      const bytes = (v) => Buffer.byteLength(JSON.stringify(v, null, 2));
      const PARTS = [["Notes", ["notes", "noteCategories", "todos", "todoCategories"]], ["Timeline", ["entries", "categories", "accomplishments"]], ["Backlog", ["backlog"]],
        ["Ledger", ["financeEntries", "recurringExpenses", "financeCategories", "projects"]], ["Habits", ["habits"]], ["Settings", ["settings"]]];
      const rows = [];
      let counted = 0;
      for (const [name, keys] of PARTS) {
        const pick = {};
        for (const k of keys) if (d[k] != null) pick[k] = d[k];
        const b = bytes(pick);
        counted += b;
        rows.push([name, b]);
      }
      rows.push(["Everything else in lifelog.json", Math.max(0, bytes(d) - counted)]);
      for (const [name, file] of [["Boards", "boards"], ["Investments", "invest"]]) {
        try { rows.push([name, Buffer.byteLength(JSON.stringify((await storeOf(file).read()).data))]); } catch (e) { /* not there */ }
      }
      let pics = null;
      try { pics = await st.images.sizes(); rows.push([`Pictures (${pics.count})`, pics.bytes]); } catch (e) { out.push("Couldn't count the pictures."); }
      const now = rows.reduce((t, r) => t + r[1], 0);
      if (pics) rows.push(["History (earlier saves and removed pictures; rough, GitHub packs what it stores)", Math.max(0, used - now)]);
      out.push("What takes it, largest first:", ...rows.filter((r) => r[1] >= 200).sort((a, b) => b[1] - a[1]).map(([n, b]) => `- ${n}: ${size(Math.max(b, 1000))}`));
      return out.join("\n");
    },
  },
  {
    name: "lifelog_search",
    description: "Find anything by text across the timeline, backlog, notes, expenses, recurring bills, habits, accomplishments and drawing boards. An item matches when every word of the query appears somewhere in it, in any order. Narrow it with collection, category and subcategory. Returns what each hit is, its category and its id. To list or review everything in a category or subcategory, don't run repeated searches: use lifelog_expenses (category and subcategory filters), lifelog_spending with group_by subcategory, lifelog_timeline, lifelog_backlog or lifelog_notes (category filter).",
    readOnly: true,
    input: {
      query: S.str("Words to look for; each must appear, in any order"),
      collection: S.str("Only this part", { enum: SEARCH_COLLS }),
      category: S.str("Only items in this category (timeline, backlog, note or expense category)"),
      subcategory: S.str("Only expenses and recurring bills in this subcategory"),
      limit: S.limit,
    },
    required: ["query"],
    async run(a) {
      const d = await readData();
      const words = lower(a.query).split(/\s+/).filter(Boolean);
      if (!words.length) fail("Give something to search for.");
      if (a.collection && !SEARCH_COLLS.includes(a.collection)) fail("collection must be one of: " + SEARCH_COLLS.join(", "));
      const cat = lower(a.category), sub = lower(a.subcategory);
      if (cat && ![...(d.categories || []), ...(d.financeCategories || []), ...(d.noteCategories || [])].some((c) => lower(c.name) === cat)) {
        fail(`No category named "${a.category}". Use one from lifelog_overview.`);
      }
      if (sub && !(d.financeCategories || []).some((c) => (!cat || lower(c.name) === cat) && (c.subs || []).some((x) => lower(x.name) === sub))) {
        fail(`No expense subcategory named "${a.subcategory}"${cat ? " in " + a.category : ""}. lifelog_overview lists them.`);
      }
      const want = (coll) => !a.collection || a.collection === coll;
      const fits = (x) => (!cat || lower(x.category) === cat) && (!sub || lower(x.subcategory) === sub);
      const hit = (text) => { const t = lower(text); return words.every((w) => t.includes(w)); };
      const hits = [];
      const look = (coll, x, text, line) => { if (want(coll) && fits(x) && hit(text)) hits.push(`- ${COLLECTIONS[coll].label}: ${line} (${x.id})`); };
      for (const e of d.entries || []) look("entries", e, [e.title, e.author, e.notes, e.category].join(" "), `${e.date} [${e.category}] ${e.title}`);
      for (const b of d.backlog || []) look("backlog", b, [b.title, b.author, b.notes, b.summary, b.category].join(" "), `[${b.category}] ${b.title}`);
      for (const n of d.notes || []) look("notes", n, [n.title, n.text, n.author, n.source, n.category, ...(n.items || []).map((i) => i.text)].join(" "),
        `${n.category ? "[" + n.category + "] " : ""}${cut(n.title || n.text || (n.items || []).map((i) => i.text).join(", "), 80)}`);
      for (const f of d.financeEntries || []) look("financeEntries", f, [f.note, f.category, f.subcategory, f.project].join(" "),
        `${f.date} ${money(d, f.amount)} [${catLabel(f)}]${f.project ? " (" + f.project + ")" : ""} ${f.note || ""}`);
      for (const r of bills(d)) look("recurringExpenses", r, [r.note, r.category, r.subcategory].join(" "), `${money(d, r.amount)} ${r.interval} [${catLabel(r)}] ${r.note || ""}`);
      // Habits, accomplishments and boards have no category, so a category filter leaves them out.
      const plain = (coll) => want(coll) && !cat && !sub;
      for (const h of plain("habits") ? d.habits || [] : []) if (hit(h.name)) hits.push(`- ${COLLECTIONS.habits.label}: ${h.name} (${h.id})`);
      for (const x of plain("accomplishments") ? allAccomplishments(d) : []) if (hit(x.text + " " + (x.notes || ""))) hits.push(`- accomplishment: ${x.year}: ${x.text} (${x.id})`);
      if (plain("boards")) try {
        for (const b of await readBoards()) if (hit([b.name, ...boardTexts(b)].join(" "))) hits.push(`- board: ${b.name} (${b.id})`);
      } catch (e) { /* boards are a second file; the rest still answers */ }
      const lim = limitOf(a, 40);
      return [head(hits.length, Math.min(lim, hits.length), "matches"), ...hits.slice(0, lim)].join("\n");
    },
  },
  {
    name: "lifelog_get",
    description: "One item in full, as stored: every field, for reading exactly or before editing.",
    readOnly: true,
    input: { collection: S.str("Which list", { enum: COLL_ENUM }), item: S.str("Its id (or its title/name)") },
    required: ["collection", "item"],
    async run(a) {
      if (!COLLECTIONS[a.collection]) fail("collection must be one of: " + COLL_ENUM.join(", "));
      const d = await readData();
      return JSON.stringify(findItem(d, a.collection, a.item), null, 2);
    },
  },
  {
    name: "lifelog_timeline",
    description: "What was done or finished (games, books, shows, trips, events), month by month, newest first.",
    readOnly: true,
    input: {
      query: S.str("Text in the title, author or notes"), category: S.str("A timeline category"),
      from: S.str("First month, YYYY-MM"), to: S.str("Last month, YYYY-MM"),
      min_rating: S.int("Only rated at least this (1-5)"), limit: S.limit,
    },
    async run(a) {
      const d = await readData();
      const q = lower(a.query);
      const rows = (d.entries || []).filter((e) => (!q || lower(e.title + " " + (e.author || "") + " " + (e.notes || "")).includes(q))
        && (!a.category || lower(e.category) === lower(a.category))
        && (!a.from || String(e.date) >= a.from) && (!a.to || String(e.date).slice(0, 7) <= a.to)
        && (!a.min_rating || (+e.rating || 0) >= +a.min_rating))
        .sort((x, y) => String(y.date).localeCompare(String(x.date)));
      const lim = limitOf(a, 40);
      return [head(rows.length, Math.min(lim, rows.length), "entries"), ...rows.slice(0, lim).map((e) => {
        const span = e.startMonth ? ` (from ${e.startYear}-${String(e.startMonth).padStart(2, "0")})` : "";
        return `- ${e.date}${span} [${e.category}] ${e.title}${e.author ? " by " + e.author : ""}${e.rating ? " " + "★".repeat(e.rating) : ""}${e.notes ? " — " + cut(e.notes, 120) : ""}  (${e.id})`;
      })].join("\n");
    },
  },
  {
    name: "lifelog_backlog",
    description: "Things to play, read, watch or do next. Starred ones (priority) first. A show says how far it has run (airing, between seasons, finished) and how many episodes are out; status \"airing\" lists the ones still mid-run.",
    readOnly: true,
    input: {
      query: S.str("Text in the title, author or notes"), category: S.str("A backlog category"),
      status: S.str("Which ones", { enum: ["open", "starred", "started", "bought", "dropped", "airing", "all"] }),
      starred: S.bool("Only starred ones, on top of status (the Backlog's Show → Starred)"),
      bought: S.bool("true: only bought ones; false: only not bought (the Backlog's Show → Bought / Not bought). On top of status; a category with Bought switched off passes either way"),
      price_alert: S.bool("Only Steam games with a price alert set and not bought yet (the Backlog's Show → Price alert)"),
      sort: S.str("starred (default: starred first, then by title), length (shortest first, as the Backlog's Length sort; unknown last) or reviews (best reviewed first, every source's score scaled to 0-100, as the Backlog's Reviews sort; unknown last)", { enum: ["starred", "length", "reviews"] }),
      length: S.str("Only this length, judged in each title's own unit (the Pick sheet's chips): short is up to 5 hrs, 250 pages, 13 episodes or 50 chapters; long is 25 hrs, 500 pages, 40 episodes or 200 chapters and up; unknown lengths drop out", { enum: ["short", "medium", "long"] }),
      limit: S.limit,
    },
    async run(a) {
      const d = await readData();
      const q = lower(a.query);
      const status = a.status || "open";
      const byLength = (x, y) => {
        const lx = Backlog.lengthKey(x), ly = Backlog.lengthKey(y);
        if (!lx !== !ly) return lx ? -1 : 1;
        return (lx ? lx.unit - ly.unit || lx.n - ly.n : 0) || String(x.title).localeCompare(String(y.title));
      };
      const byReviews = (x, y) => {
        const rx = Backlog.reviewScore(x), ry = Backlog.reviewScore(y);
        if ((rx == null) !== (ry == null)) return rx == null ? 1 : -1;
        return (rx == null ? 0 : ry - rx) || String(x.title).localeCompare(String(y.title));
      };
      const boughtOff = (name) => ((d.categories || []).find((c) => c.name === name) || {}).showBought === false;
      const rows = (d.backlog || []).filter((b) => (!q || lower(b.title + " " + (b.author || "") + " " + (b.notes || "")).includes(q))
        && (!a.category || lower(b.category) === lower(a.category))
        && (!a.starred || b.priority)
        && (a.bought == null || !!b.bought === a.bought || boughtOff(b.category))
        && (!a.price_alert || (b.priceAlert > 0 && b.mediaSource === "steam" && !b.bought))
        && (!a.length || Backlog.lengthBand(b) === a.length)
        && (status === "all" || (status === "open" ? !b.dropped : status === "starred" ? b.priority && !b.dropped
          : status === "started" ? b.startedAt : status === "bought" ? b.bought
          : status === "airing" ? (b.airing === "airing" || b.airing === "hiatus") && !b.dropped : b.dropped)))
        .sort(a.sort === "length" ? byLength : a.sort === "reviews" ? byReviews : (x, y) => (y.priority || 0) - (x.priority || 0) || String(x.title).localeCompare(String(y.title)));
      const lim = limitOf(a, 40);
      return [head(rows.length, Math.min(lim, rows.length), status + " backlog items"), ...rows.slice(0, lim).map((b) => {
        const flags = [b.priority && "starred", b.startedAt && "started " + b.startedAt, b.progress && progressFlag(b), b.bought && "bought", b.dropped && "dropped",
          b.releaseDate && "out " + b.releaseDate, b.airing && airingFlag(b), (a.sort === "length" || a.length) && b.length,
          a.sort === "reviews" && Backlog.reviewScore(b) != null && "reviews " + Backlog.reviewScore(b) + "/100"].filter(Boolean);
        return `- [${b.category}] ${b.title}${b.author ? " by " + b.author : ""}${flags.length ? " (" + flags.join(", ") + ")" : ""}${b.notes ? " — " + cut(b.notes, 100) : ""}  (${b.id})`;
      })].join("\n");
    },
  },
  {
    name: "lifelog_pick",
    description: "Pick something from the backlog at random, as the Backlog's Pick sheet does: only titles you could start today (not dropped, not started, already out), with the same odds, so a title passed on in the app (pickPasses) comes up less for 30 days. Narrow it like the sheet's chips. Doesn't change anything, and doesn't count as a pass.",
    readOnly: true,
    input: {
      category: S.str("Only this backlog category"),
      starred: S.bool("Only starred ones"),
      bought: S.bool("Only bought ones (a category with Bought switched off passes)"),
      length: S.str("short, medium or long, judged in each title's own unit (see lifelog_backlog)", { enum: ["short", "medium", "long"] }),
      count: S.int("How many different titles to pick (default 1, up to 10)"),
    },
    async run(a) {
      const d = await readData();
      const boughtOff = (name) => ((d.categories || []).find((c) => c.name === name) || {}).showBought === false;
      const pool = (d.backlog || []).filter((b) => !b.dropped && !b.startedAt && Backlog.releaseStateOf(b) !== "waiting"
        && (!a.category || lower(b.category) === lower(a.category))
        && (!a.starred || b.priority)
        && (!a.bought || b.bought || boughtOff(b.category))
        && (!a.length || Backlog.lengthBand(b) === a.length));
      if (!pool.length) return "Nothing in the backlog matches that.";
      const n = Math.max(1, Math.min(10, Math.floor(+a.count || 1)));
      const picked = [], rest = pool.slice();
      while (picked.length < n && rest.length) {
        const ws = rest.map((b) => Backlog.pickWeight(b));
        let r = Math.random() * ws.reduce((x, w) => x + w, 0), i = 0;
        while (i < ws.length - 1 && (r -= ws[i]) >= 0) i++;
        picked.push(rest.splice(i, 1)[0]);
      }
      return [`Picked ${picked.length} of ${pool.length}:`, ...picked.map((b) => {
        const passes = Backlog.livePasses(b).length;
        const flags = [b.priority && "starred", b.bought && "bought", b.length, passes && `passed on ${passes}×, lower odds until ${Backlog.passesClearOn(b)}`].filter(Boolean);
        return `- [${b.category}] ${b.title}${b.author ? " by " + b.author : ""}${flags.length ? " (" + flags.join(", ") + ")" : ""}  (${b.id})`;
      })].join("\n");
    },
  },
  {
    name: "lifelog_notes",
    description: "Notes, checklists and quotes, newest first. A checklist shows its items with their ids.",
    readOnly: true,
    input: {
      query: S.str("Text anywhere in the note"), category: S.str("A note category"),
      tag: S.str("Only notes with this tag (a checklist counts when one of its tasks has it)"),
      kind: S.str("Only this kind", { enum: ["text", "list", "quote"] }),
      full: S.bool("Whole text instead of the first 500 characters"), limit: S.limit,
      templates: S.bool("Only templates (left out otherwise, as in the app; lifelog_templates lists them too)"),
    },
    async run(a) {
      const d = await readData();
      const q = lower(a.query);
      const rows = (d.notes || []).filter((n) => !!n.template === !!a.templates && (!q || lower([n.title, n.text, n.author, n.source, ...(n.items || []).map((i) => i.text)].join(" ")).includes(q))
        && (!a.category || lower(n.category) === lower(a.category))
        && (!a.tag || Tags.has(n.tags, a.tag) || (n.items || []).some((i) => Tags.has(i.tags, a.tag)))
        && (!a.kind || (n.kind || "text") === a.kind))
        .sort((x, y) => String(y.createdAt || "").localeCompare(String(x.createdAt || "")));
      const lim = limitOf(a, 20);
      return [head(rows.length, Math.min(lim, rows.length), "notes"), ...rows.slice(0, lim).map((n) => "- " + noteText(n, a.full ? 1e9 : 500))].join("\n");
    },
  },
  {
    name: "lifelog_expenses",
    description: "Individual expenses, newest first, including the charges recurring bills made. Each shows its id, or the plan it came from.",
    readOnly: true,
    input: {
      start_date: S.date("From"), end_date: S.date("To, default today"),
      category: S.str("An expense category"), subcategory: S.str("With category: only this subcategory of it; \"\" for the ones with none"),
      project: S.str("A project"), query: S.str("Text in the note"),
      include_recurring: S.bool("Include recurring charges (default true)"), limit: S.limit,
    },
    async run(a) {
      const d = await readData();
      const rows = expenseRows(d, a).sort((x, y) => String(y.date).localeCompare(String(x.date)));
      const lim = limitOf(a, 40);
      const total = rows.reduce((n, f) => n + (+f.amount || 0), 0);
      return [head(rows.length, Math.min(lim, rows.length), "expenses") + `, ${money(d, total)} in all`,
        ...rows.slice(0, lim).map((f) => expenseLine(d, f))].join("\n");
    },
  },
  {
    name: "lifelog_spending",
    description: "How much was spent, in total and grouped by category, subcategory, month, year or project. Includes recurring bills (rent, subscriptions) as the Ledger does. A category's total includes all its subcategories. Use for any 'how much did I spend' question.",
    readOnly: true,
    input: {
      start_date: S.date("From"), end_date: S.date("To, default today"),
      category: S.str("Only this category"), subcategory: S.str("With category: only this subcategory of it; \"\" for the ones with none"),
      project: S.str("Only this project"), query: S.str("Text in the note"),
      group_by: S.str("Grouping; subcategory splits each category into its subcategories", { enum: ["category", "subcategory", "month", "year", "project", "none"] }),
      include_recurring: S.bool("Include recurring charges (default true)"),
    },
    async run(a) {
      const d = await readData();
      const rows = expenseRows(d, a);
      const by = a.group_by || "category";
      const keyOf = (f) => by === "month" ? String(f.date).slice(0, 7) : by === "year" ? String(f.date).slice(0, 4)
        : by === "project" ? f.project || "(no project)"
        : by === "subcategory" ? `${f.category || "Other"} › ${f.subcategory || "(no subcategory)"}` : f.category || "Other";
      const groups = new Map();
      let total = 0, recurring = 0;
      for (const f of rows) {
        const n = +f.amount || 0;
        total += n;
        if (f.kind === "recurring") recurring += n;
        if (by !== "none") groups.set(keyOf(f), (groups.get(keyOf(f)) || 0) + n);
      }
      const order = [...groups].sort(by === "month" || by === "year" ? (x, y) => x[0].localeCompare(y[0]) : (x, y) => y[1] - x[1]);
      const upcoming = rows.filter((f) => f.date > today()).length;
      return [
        `${money(d, total)} over ${rows.length} expenses, ${a.start_date || "the start"} to ${a.end_date || today()}`
          + (a.include_recurring === false ? " (recurring bills left out)." : `, of which ${money(d, recurring)} is recurring bills.`),
        upcoming ? `${upcoming} of these are still to come (after today).` : "",
        ...order.map(([k, v]) => `- ${k}: ${money(d, v)}`),
      ].filter(Boolean).join("\n");
    },
  },
  {
    name: "lifelog_recurring",
    description: "Recurring bills (rent, subscriptions...): amount, how often, next charge, and what each costs per month.",
    readOnly: true,
    input: { include_ended: S.bool("Include bills that have ended") },
    async run(a) {
      const d = await readData();
      const t = today();
      const rows = bills(d).filter((r) => a.include_ended || !r.endDate || r.endDate >= t);
      let monthly = 0;
      const lines = rows.map((r) => {
        const next = nextCharge(r);
        const live = !r.endDate || r.endDate >= t;
        if (live) monthly += (+r.amount || 0) * (PER_MONTH[r.interval] || 1);
        const fx = r.currency ? ` (${r.fxAmount} ${r.currency})` : "";
        return `- ${r.note || catLabel(r)}: ${money(d, r.amount)}${fx} ${r.interval} [${catLabel(r)}]`
          + (r.project ? ` · ${r.project}` : "") + (next ? `, next ${next.date}` : "") + (r.endDate ? `, ends ${r.endDate}` : "")
          + (Finance.isPausedOn(r, t) ? ", paused now" : "") + `  (${r.id})`;
      });
      return [`${rows.length} bills, about ${money(d, monthly)} a month.`, ...lines].join("\n");
    },
  },
  {
    name: "lifelog_bill_suggestions",
    description: "Expenses logged by hand that look like a bill nobody made recurring (same note and category, about the same day each month or weekday each week, one price or one price change), as the Ledger offers them above Recurring. Each has a key for lifelog_make_bill_recurring or lifelog_dismiss_bill_suggestion.",
    readOnly: true,
    input: {},
    async run() {
      const d = await readData();
      const found = Finance.spotBills(d, today(), ((d.settings || {}).importSkips || {}).bills);
      if (!found.length) return "No hand-logged bills spotted.";
      return [`${found.length} spotted:`, ...found.map((b) => `- ${b.note} [${catLabel(b)}]: ${b.entries.length} ${b.interval} charges, `
        + (b.low === b.high ? money(d, b.low) : `${money(d, b.low)} to ${money(d, b.high)}`) + `, ${b.entries.map((e) => e.date).join(", ")}  (key ${b.key})`)].join("\n");
    },
  },
  {
    name: "lifelog_make_bill_recurring",
    description: "Turn a spotted bill (key from lifelog_bill_suggestions) into a recurring bill, as the Ledger's Make recurring does: it starts at the first charge at the latest price, and the expenses become its charges, each keeping the amount it was logged with.",
    input: { key: S.str("The suggestion's key") },
    required: ["key"],
    async run(a) {
      return change(`make recurring ${a.key}`, (d) => {
        const b = Finance.spotBills(d, today()).find((x) => x.key === a.key);
        if (!b) fail(`No spotted bill with key ${a.key}; see lifelog_bill_suggestions.`);
        const first = b.entries[0], last = b.entries[b.entries.length - 1];
        const item = { startDate: first.date, interval: b.interval, amount: +last.amount, category: last.category, note: b.note };
        if (last.subcategory) item.subcategory = last.subcategory;
        const r = addItem(d, "recurringExpenses", item);
        Finance.linkEntriesToPlan(r, b.entries, d);
        return { text: `Made ${b.note} a ${b.interval} bill of ${money(d, r.amount)} from ${r.startDate}; its ${b.entries.length} past expenses are its charges now. id ${r.id}`,
          touched: [["recurringExpenses", r.id], ...b.entries.map((e) => ["financeEntries", e.id])] };
      });
    },
  },
  {
    name: "lifelog_dismiss_bill_suggestion",
    description: "Stop suggesting a spotted bill (key from lifelog_bill_suggestions), as the Ledger's Not a bill does; kept in the synced settings on every device. undo: true takes it back.",
    input: { key: S.str("The suggestion's key"), undo: S.bool("Suggest it again") },
    required: ["key"],
    async run(a) {
      return change(`${a.undo ? "undismiss" : "dismiss"} bill ${a.key}`, (d) => {
        d.settings = d.settings || {};
        const all = { ...(d.settings.importSkips || {}) };
        const keys = new Set(all.bills || []);
        if (a.undo) keys.delete(a.key); else keys.add(a.key);
        if (keys.size) all.bills = [...keys]; else delete all.bills;
        d.settings.importSkips = all;
        return { text: a.undo ? `${a.key} can be suggested again.` : `Won't suggest ${a.key} again.`, touched: [] };
      });
    },
  },
  {
    name: "lifelog_import_skips",
    description: "What each import (Steam wishlist, Steam games played, AniList, Stremio, Hardcover) remembers you left unticked in its review, by key, with where the title was when skipped: an episode/chapter count (hours for Steam games played; Hardcover 0 want to read, 1 reading), \"done\" if finished, or unknown for skips older than that. A skipped title isn't offered again until it moves past that (more progress, or finished); then the review asks again. lifelog_unskip_import makes the next sync offer one again.",
    readOnly: true,
    input: { source: S.str("Only this source: steamWishlist, steamOwned, anilist, stremio or hardcover") },
    async run(a) {
      const all = ((await readData()).settings || {}).importSkips || {};
      const sources = Object.keys(IMPORT_SKIP_SOURCES).filter((k) => !a.source || k === a.source);
      if (a.source && !sources.length) fail(`No import ${a.source}; use one of ${Object.keys(IMPORT_SKIP_SOURCES).join(", ")}.`);
      const out = [];
      for (const k of sources) {
        const rows = [...Skips.index(all[k]).entries()];
        if (!rows.length) continue;
        out.push(`${IMPORT_SKIP_SOURCES[k]} (${k}), ${rows.length} skipped:`, ...rows.map(([key, st]) => `- ${key}: ${st === null || st === "" ? "state unknown" : st === "done" ? "finished" : "at " + st}`));
      }
      return out.length ? out.join("\n") : "Nothing skipped.";
    },
  },
  {
    name: "lifelog_unskip_import",
    description: "Forget a skip (source and key from lifelog_import_skips), so that import's next sync offers the title again in its review. Kept in the synced settings on every device.",
    input: { source: S.str("steamWishlist, steamOwned, anilist, stremio or hardcover"), key: S.str("The skip's key, like anilist-anime:12345") },
    required: ["source", "key"],
    async run(a) {
      if (!IMPORT_SKIP_SOURCES[a.source]) fail(`No import ${a.source}; use one of ${Object.keys(IMPORT_SKIP_SOURCES).join(", ")}.`);
      return change(`unskip ${a.source} ${a.key}`, (d) => {
        d.settings = d.settings || {};
        const all = { ...(d.settings.importSkips || {}) };
        if (!Skips.index(all[a.source]).has(a.key)) fail(`${a.key} isn't skipped in ${a.source}; see lifelog_import_skips.`);
        const next = Skips.forget(all[a.source], a.key);
        if (next.length) all[a.source] = next; else delete all[a.source];
        d.settings.importSkips = all;
        return { text: `${a.key} is offered again at the next ${IMPORT_SKIP_SOURCES[a.source]} sync.`, touched: [] };
      });
    },
  },
  {
    name: "lifelog_month_pace",
    description: "This month so far, as the Ledger's Summary shows it: per category (or one category's subcategories) what's spent, where it's heading by month end (spent so far, plus a usual rest of month and the bills still due), and its usual month (average of the three before). Flags a category heading 25% or more over its usual, from day 7. Projects are left out.",
    readOnly: true,
    input: { category: S.str("Only this expense category, split into its subcategories") },
    async run(a) {
      const d = await readData();
      const cat = a.category ? nameIn(d, "financeCategories", a.category, "expense category") : null;
      const now = new Date(today() + "T00:00:00");
      const rows = effectiveExpenses(d, new Date(now.getFullYear(), now.getMonth() + 1, 0)).filter((f) => !cat || f.category === cat);
      const pace = Finance.monthPace(rows, today(), (f) => (cat ? f.subcategory || "(no subcategory)" : f.category || "Other"));
      if (!pace) return "Not enough history yet: the pace needs at least one full month before this one.";
      const head = `Day ${pace.day} of ${pace.daysIn}${cat ? ` in ${cat}` : ""}; usual = average of ${pace.months} month${pace.months === 1 ? "" : "s"}.`
        + (pace.judged ? "" : ` Where it's heading shows from day ${Finance.PACE.fromDay}.`);
      return [head, ...pace.lines.map((l) => `- ${l.name}: ${money(d, l.spent)} spent, usually ${money(d, l.usual)}`
        + (pace.judged ? `, heading for ${money(d, l.projected)}` + (l.over ? " (FLAGGED: 25%+ over)" : "") : ""))].join("\n");
    },
  },
  {
    name: "lifelog_habits",
    description: "Habits: whether each is done today (or, for a weekly, monthly or yearly goal, how far along its period is), its streak and best streak, and the last 14 days (✓ kept, ✗ missed, · not due; for a goal ✓ is a day something was done).",
    readOnly: true,
    input: { include_archived: S.bool("Include archived habits") },
    async run(a) {
      const d = await readData();
      const t = today();
      const rows = (d.habits || []).filter((h) => a.include_archived || !h.archivedAt).sort((x, y) => (x.order || 0) - (y.order || 0));
      return [`${rows.length} habits, today ${t}.`, ...rows.map((h) => habitLine(h, t))].join("\n");
    },
  },

  {
    name: "lifelog_habits_left",
    description: "What's still to do, as the Habits page's Left to do panel shows it: today's habits not done yet, then the weekly, monthly and yearly goals short of their target, with how much is left and how many days the period has. Habits you avoid are never listed as left.",
    readOnly: true,
    input: {},
    async run() {
      const d = await readData();
      const t = today();
      const L = Habits.leftToDo((d.habits || []).slice().sort((x, y) => (x.order || 0) - (y.order || 0)), t);
      if (!(d.habits || []).some((h) => !h.archivedAt)) return "No habits yet.";
      const out = [`Today ${t}: ${L.left ? L.left + " left" : "nothing left"}.`];
      for (const g of L.groups) {
        out.push(`${g.period === "day" ? "Today" : "This " + g.period} (${g.period === "day" ? "ends tonight" : g.daysLeft + " days left after today"}):`);
        for (const it of g.items) {
          const amt = (n) => (Habits.isMinutes(it.habit) ? Habits.minutesLabel(n) : String(n));
          out.push(`- ${it.habit.name}: ${amt(it.done)} of ${amt(it.target)}, ${amt(it.left)} to go  (${it.habit.id})`);
        }
      }
      if (L.done.length) out.push("Done for now: " + L.done.map((h) => h.name).join(", ") + ".");
      return out.join("\n");
    },
  },

  {
    name: "lifelog_accomplishments",
    description: "The year's highlights from the timeline (accomplishments), by year, newest year first.",
    readOnly: true,
    input: { year: S.int("Only this year"), query: S.str("Text in the accomplishment or its notes") },
    async run(a) {
      const d = await readData();
      const q = lower(a.query);
      const rows = allAccomplishments(d).filter((x) => (!a.year || +x.year === +a.year) && (!q || lower(x.text + " " + (x.notes || "")).includes(q)))
        .sort((x, y) => y.year.localeCompare(x.year) || String(x.createdAt || "").localeCompare(String(y.createdAt || "")));
      return [`${rows.length} accomplishments`, ...rows.map((x) => `- ${x.year}: ${x.text}${x.notes ? " — " + cut(x.notes, 200) : ""}  (${x.id})`)].join("\n");
    },
  },
  {
    name: "lifelog_boards",
    description: "The drawing boards (Notes → Boards): name, category, how many pictures, and the text written on each. Give board for one board's text in full. lifelog_board_elements lists every shape, line and text on one board with its place and style; lifelog_board_images sends a board's pictures.",
    readOnly: true,
    input: { board: S.str("One board's id or name"), query: S.str("Text in a board's name or its written text"), category: S.str("A note category"), tag: S.str("Only boards with this tag"), limit: S.limit },
    async run(a) {
      const list = await readBoards();
      if (a.board) {
        const b = findBoard(list, a.board);
        const texts = boardTexts(b);
        const notes = (await readData()).notes || [];
        const links = boardLinks(b, notes, list);
        const liveEls = boardLive(b, notes);
        const locked = b.elements.filter((e) => e.lk).length, groups = new Set(b.elements.filter((e) => e.gp).map((e) => e.gp)).size;
        const extra = [locked && `${locked} locked`, groups && `${groups} group${groups === 1 ? "" : "s"}`].filter(Boolean).join(", ");
        return [`${b.name}${b.category ? " [" + b.category + "]" : ""}${tagsText(b.tags)}${b.fav ? " ★" : ""}${b.scratch ? " (Home's scratch board)" : ""} (${b.id}), ${b.elements.length} elements${picturesNote(b)}${extra ? ", " + extra : ""}, last changed ${String(b.updatedAt).slice(0, 10)}.`,
          texts.length ? "Text on it:\n" + texts.map((t) => "- " + t).join("\n") : "No text on it.",
          ...(liveEls.length ? ["Cards, players and panels (shown live):", ...liveEls] : []),
          ...(links.length ? ["Links (tapping the icon opens them):", ...links] : [])].join("\n");
      }
      const q = lower(a.query);
      const rows = list.filter((b) => (!q || lower([b.name, ...boardTexts(b)].join(" ")).includes(q)) && (!a.category || lower(b.category) === lower(a.category)) && (!a.tag || Tags.has(b.tags, a.tag)))
        .sort((x, y) => (y.fav ? 1 : 0) - (x.fav ? 1 : 0) || String(y.updatedAt).localeCompare(String(x.updatedAt)));
      const lim = limitOf(a, 40);
      return [head(rows.length, Math.min(lim, rows.length), "boards"), ...rows.slice(0, lim).map((b) => {
        const texts = boardTexts(b);
        return `- ${b.name}${b.category ? " [" + b.category + "]" : ""}${tagsText(b.tags)}${b.fav ? " ★" : ""}${b.scratch ? " (Home's scratch board, not in the Boards list)" : ""}: ${b.elements.length} elements${picturesNote(b)}, changed ${String(b.updatedAt).slice(0, 10)}`
          + (texts.length ? `; text: ${cut(texts.join(" / "), 160)}` : "") + `  (${b.id})`;
      })].join("\n");
    },
  },

  {
    name: "lifelog_board_images",
    description: "The pictures on a drawing board, and the pictures themselves (up to 4, as images you can look at). Each is a picture LifeLog keeps, a web picture the board shows from its address (not fetched here), or one an Excalidraw import couldn't find among the files picked.",
    readOnly: true,
    input: { board: S.str("The board's id or name"), pictures: S.bool("Send the pictures too (default true)") },
    required: ["board"],
    async run(a) {
      const b = findBoard(await readBoards(), a.board);
      const pics = boardPictures(b);
      if (!pics.length) return `"${b.name}" has no pictures. id ${b.id}`;
      const lines = pics.map((p, i) => `${i + 1}. ${p.img ? "kept: " + p.img : p.url ? "web picture, not fetched: " + p.url : "not found at import: " + p.miss}, ${Math.round(p.w)}×${Math.round(p.h)} on the board`);
      const images = [];
      if (a.pictures !== false) {
        const st = storeOf();
        for (const p of pics.filter((x) => x.img).slice(0, 4)) {
          const bytes = st.images ? await st.images.get(p.img) : null;
          if (!bytes) { lines.push(`(${p.img} isn't uploaded yet: the device that added it hasn't saved since.)`); continue; }
          images.push({ data: bytes.toString("base64"), mimeType: imageType(bytes) || "image/jpeg" });
        }
      }
      return { text: `"${b.name}" (id ${b.id}) has ${pics.length} picture${pics.length === 1 ? "" : "s"}:\n` + lines.join("\n"), images };
    },
  },

  {
    name: "lifelog_watchlist",
    description: "The Ledger's Investments watchlist: each US stock or ETF followed, its target price (and whether it rings at or under it, or at or over it) and note, its date pins, and what you hold of it from the buys and sells logged (shares, average cost, value, gain; shares counted through splits). With prices (US dollars, adjusted for splits and dividends) when a Tiingo key is set in the app: the latest close, today's price so far while the US market trades, the change over the range, how far it is from its target, the change between each pin and to now, what the same money in the S&P 500 (SPY, on the same days) would be worth, the cash dividends paid on the shares held (before tax), fees, everything together (all in) and the money-weighted return a year (from a year in). Give ticker for one ticker in full.",
    readOnly: true,
    input: { ticker: S.str("One ticker's symbol or id"), range: S.str("The change measured over", { enum: ["1M", "3M", "6M", "YTD", "1Y", "5Y", "Max"] }) },
    async run(a) {
      const doc = await readInvest();
      if (!doc.watchlist.length) return "Nothing on the watchlist yet.";
      const list = a.ticker ? [findWatch(doc.watchlist, a.ticker)] : doc.watchlist;
      const range = a.range || "1Y";
      const d = await readData();
      const start = Invest.rangeStart(range, today()) || "1980-01-01";
      const out = a.ticker ? [] : [`${doc.watchlist.length} ticker${doc.watchlist.length === 1 ? "" : "s"} on the watchlist (change over ${range})`];
      // SPY's closes from the first buy on, for the same-money comparison.
      const firstBuy = list.flatMap((w) => (w.buys || []).map((b) => b.date)).sort()[0];
      const spyCloses = firstBuy && list.some((w) => w.buys && w.buys.length && !Invest.SAME_INDEX.has(w.symbol))
        ? await closesOf(d, Invest.BENCHMARK, Finance.localDateStr(new Date(Date.parse(firstBuy + "T12:00:00Z") - 10 * 864e5))) : null;
      for (const w of list) {
        const pins = doc.pins.filter((p) => p.watch === w.id);
        // From the range's start, or earlier for the first pin or buy, so
        // the splits and dividends since the first buy come too.
        const first = [...pins.map((p) => p.date), ...(w.buys || []).map((b) => b.date)].sort()[0] || null;
        const got = await pricesOf(d, w.symbol, first && first < start ? dayBefore(first) : start);
        const closes = got && typeof got === "object" ? got.points : got;
        const events = got && typeof got === "object" ? got.events : [];
        const pts = Array.isArray(closes) ? closes : [];
        const shown = Invest.sliceRange(pts, range);
        const last = pts.length ? pts[pts.length - 1] : null;
        const bits = [];
        if (last) bits.push(`${Invest.usd(last[1])} at the ${last[0]} close`);
        if (shown.length > 1) bits.push(Invest.pct(Invest.changeOf(shown[0][1], last[1])) + " over " + range);
        if (w.target) bits.push("target " + Invest.usd(w.target) + (w.targetAbove ? " (rings at or over it)" : " (rings at or under it)") + (last ? `, ${Invest.pct(Invest.changeOf(w.target, last[1]))} from it${Invest.atTarget(w, last[1]) ? ", reached" : ""}` : ""));
        const live = last ? await liveOf(d, w.symbol, last[0]) : null;
        if (live) bits.push(`today so far ${Invest.usd(live.price)} (${Invest.pct(Invest.changeOf(last[1], live.price))}) at ${new Date(live.at).toISOString().slice(11, 16)} UTC`);
        if (closes === null) bits.push("no prices: no Tiingo key in the app's Settings → Media lookups");
        else if (typeof closes === "string") bits.push("no prices: " + closes);
        out.push(`- ${w.symbol}${w.name ? " (" + w.name + ")" : ""}: ${bits.join(", ") || "no prices"}${w.note ? " — " + cut(w.note, 200) : ""}  (${w.id})`);
        if (pins.length) {
          const steps = Invest.pinSteps(pins, pts);
          steps.steps.forEach((st, k) => {
            const move = k && st.change != null ? `, ${Invest.pct(st.change)} since pin ${k} over ${Invest.spanLabel(st.days)}` : "";
            out.push(`  pin ${k + 1}: ${st.pin.date}${st.pin.label ? " \"" + st.pin.label + "\"" : ""}${st.price != null ? " at " + Invest.usd(st.price) : ""}${move}  (${st.pin.id})`);
          });
          if (steps.now && steps.now.change != null) out.push(`  now: ${Invest.pct(steps.now.change)} since the last pin over ${Invest.spanLabel(steps.now.days)}${steps.total != null ? ", " + Invest.pct(steps.total) + " since pin 1" : ""}`);
        }
        if (w.buys && w.buys.length) {
          const h = Invest.holdingOf(w.buys, last ? last[1] : null, events);
          const bits2 = [Invest.unitsText(h.units)];
          if (h.avg != null) bits2.push("average cost " + Invest.usd(h.avg));
          if (h.value != null) bits2.push("worth " + Invest.usd(h.value) + " (" + Invest.signedUsd(h.gain) + ", " + Invest.pct(h.gainPct) + ")");
          if (Math.abs(h.realized) >= 0.005) bits2.push("sales made " + Invest.signedUsd(h.realized));
          if (h.dividends >= 0.005) bits2.push("cash dividends " + Invest.usd(h.dividends) + " before tax");
          if (h.fees >= 0.005) bits2.push("fees " + Invest.usd(h.fees));
          if (h.total != null && (Math.abs(h.realized) >= 0.005 || h.dividends >= 0.005)) bits2.push("all in " + Invest.signedUsd(h.total));
          const yearly = last ? Invest.yearlyReturn(h.flows, h.value, last[0]) : null;
          if (yearly != null) bits2.push(Invest.pct(yearly) + " a year (money-weighted)");
          const splits = events.filter((e) => e[2] !== 1 && e[0] > w.buys.map((b) => b.date).sort()[0]);
          if (splits.length) bits2.push("shares counted through " + splits.map((e) => `a ${e[2]}-for-1 split on ${e[0]}`).join(", "));
          out.push(`  holding: ${bits2.join(", ")}`);
          const bm = Array.isArray(spyCloses) && !Invest.SAME_INDEX.has(w.symbol) ? Invest.benchmarkOf(w.buys, spyCloses, last ? last[1] : null, events) : null;
          if (bm) out.push(`  vs the S&P 500: the same money in SPY on the same days would be worth ${Invest.usd(bm.theirs)} (${Invest.pct(bm.spyGainPct)}) against your ${Invest.usd(bm.mine)} (${Invest.pct(bm.gainPct)}), ${bm.ahead >= 0 ? Invest.usd(bm.ahead) + " ahead" : Invest.usd(-bm.ahead) + " behind"} (SPY dividends reinvested, at the ${bm.asOf} close)`);
          if (a.ticker) for (const b of w.buys) out.push(`  ${b.sell ? "sold" : "bought"} ${b.date}: ${Invest.unitsText(b.units)} at ${Invest.usd(b.price)}${b.fee ? ", fee " + Invest.usd(b.fee) : ""}${b.note ? " \"" + cut(b.note, 80) + "\"" : ""}  (${b.id})`);
          else out.push(`  ${w.buys.length} buy${w.buys.length === 1 ? "" : "s"}/sale${w.buys.length === 1 ? "" : "s"} logged (give ticker to list them)`);
        }
      }
      return out.join("\n");
    },
  },

  {
    name: "lifelog_holdings_worth",
    description: "What everything held on the Investments watchlist was worth over time, beside the money put in by then (buys and fees, less what sales brought back), as the app's Worth chart under You hold draws it: the shares held each day (through splits) at that day's close as it was. Month by month over the range, then the latest close. Needs a Tiingo key in the app.",
    readOnly: true,
    input: { range: S.str("The time shown", { enum: ["1M", "3M", "6M", "YTD", "1Y", "5Y", "Max"] }) },
    async run(a) {
      const doc = await readInvest();
      const list = doc.watchlist.filter((w) => w.buys && w.buys.length);
      if (!list.length) return "Nothing bought yet: log buys on the watchlist first (lifelog_add_buy).";
      const d = await readData();
      const items = [];
      for (const w of list) {
        const got = await pricesOf(d, w.symbol, dayBefore(w.buys.map((b) => b.date).sort()[0]));
        if (got === null) return "No prices: no Tiingo key in the app's Settings → Media lookups.";
        if (typeof got === "string") return `No prices for ${w.symbol}: ${got}.`;
        items.push({ buys: w.buys, points: got.points, events: got.events });
      }
      const range = a.range || "1Y";
      const all = Invest.worthSeries(items);
      const pts = all ? Invest.sliceRange(all, range) : [];
      if (!pts.length) return "No prices yet for the days held.";
      const rows = [];
      for (let i = 0; i < pts.length; i++) {
        const p = pts[i], next = pts[i + 1];
        if (i === 0 || !next || next[0].slice(0, 7) !== p[0].slice(0, 7)) rows.push(p);
      }
      const last = pts[pts.length - 1];
      const out = [`What was held on the watchlist was worth, ${range} (${list.length} ticker${list.length === 1 ? "" : "s"} bought):`];
      for (const [day, worth, put] of rows) out.push(`- ${day}: worth ${Invest.usd(worth)}, put in ${Invest.usd(put)} (${Invest.signedUsd(worth - put)})`);
      out.push(`Now ${Invest.usd(last[1])} against ${Invest.usd(last[2])} put in. Dividends and sales profits aren't in the worth: lifelog_watchlist has them.`);
      return out.join("\n");
    },
  },

  {
    name: "lifelog_stats",
    description: "The Timeline's Stats in numbers. With year: that year in numbers (what was logged, by category and month, ratings, from the backlog, notes, ticked checklist items, habits kept, accomplishments, spending with recurring bills) against the year before. Without: every year's count by category, the most repeated titles and the top genres.",
    readOnly: true,
    input: { year: S.int("One year, e.g. 2026"), category: S.str("Only this timeline category") },
    async run(a) {
      const d = await readData();
      const cat = a.category ? nameIn(d, "categories", a.category, "timeline category") : null;
      const inCat = (e) => !cat || e.category === cat;
      const counted = (list, keyOf) => {
        const m = new Map();
        for (const x of list) { const k = keyOf(x); if (k != null && k !== "") m.set(k, (m.get(k) || 0) + 1); }
        return [...m.entries()].sort((x, y) => y[1] - x[1] || String(x[0]).localeCompare(String(y[0])));
      };
      const ratingLine = (list) => {
        const rated = list.filter((e) => +e.rating > 0);
        return rated.length ? `Rated ${rated.length}, average ${(rated.reduce((s, e) => s + +e.rating, 0) / rated.length).toFixed(1)} stars.` : "None rated.";
      };
      const MONTHS = ["", "Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
      if (a.year != null) {
        const year = +a.year;
        if (!/^\d{4}$/.test(String(a.year))) fail("year is four digits, like 2026.");
        const g = Recap.gather(d, year);
        const entries = g.entries.filter(inCat), prev = g.prevEntries.filter(inCat);
        const out = [`${year}${cat ? " in " + cat : ""}: ${entries.length} logged (${prev.length} in ${year - 1}), ${new Set(entries.map((e) => lower(e.title))).size} different.`];
        if (entries.length) {
          if (!cat) out.push("By category: " + counted(entries, (e) => e.category).map(([k, n]) => `${k} ${n}`).join(", ") + ".");
          out.push("By month: " + counted(entries, (e) => +e.month).sort((x, y) => x[0] - y[0]).map(([m, n]) => `${MONTHS[m]} ${n}`).join(", ") + ".");
          out.push(ratingLine(entries));
          const best = entries.filter((e) => +e.rating === 5).map((e) => e.title);
          if (best.length) out.push(`Five stars: ${best.slice(0, 15).join(", ")}${best.length > 15 ? ` and ${best.length - 15} more` : ""}.`);
          out.push(`From the backlog: ${entries.filter((e) => e.backlogAddedAt).length}.`);
        }
        if (!cat) {
          const until = untilDate(year + "-12-31");
          const spent = effectiveExpenses(d, until).filter((f) => String(f.date).slice(0, 4) === String(year) && f.date <= today());
          const prevSpent = effectiveExpenses(d, until).filter((f) => String(f.date).slice(0, 4) === String(year - 1));
          const sum = (l) => l.reduce((s, f) => s + (+f.amount || 0), 0);
          out.push(`Notes written: ${g.notes.length} (${g.prevNotes.length} in ${year - 1}). Checklist items ticked: ${g.todosDone.length}. Added to the backlog: ${g.backlogAdded.length}. Accomplishments: ${g.achievements.length}.`);
          if (g.habits.length) out.push("Habits kept: " + g.habits.map((h) => `${h.habit.name} ${h.kept} of ${h.due} ${Habits.periodWord(Habits.periodOf(h.habit), h.due)} (${Math.round(h.rate * 100)}%)`).join(", ") + ".");
          out.push(`Spent: ${money(d, sum(spent))} (${money(d, sum(prevSpent))} in ${year - 1}), recurring bills included${year === new Date().getFullYear() ? ", so far" : ""}.`);
        }
        return out.join("\n");
      }
      const all = (d.entries || []).filter(inCat);
      if (!all.length) return "Nothing on the timeline" + (cat ? " in " + cat : "") + " yet.";
      const out = [`${all.length} on the timeline${cat ? " in " + cat : ""}. ${ratingLine(all)} From the backlog: ${all.filter((e) => e.backlogAddedAt).length}.`, "", "By year:"];
      for (const [y, n] of counted(all, (e) => e.year).sort((x, z) => z[0] - x[0])) {
        const mine = all.filter((e) => e.year === y);
        out.push(`- ${y}: ${n}` + (cat ? "" : " (" + counted(mine, (e) => e.category).map(([k, c]) => `${k} ${c}`).join(", ") + ")"));
      }
      const repeated = counted(all, (e) => e.title.trim()).filter(([, n]) => n > 1).slice(0, 10);
      if (repeated.length) out.push("", "Most repeated: " + repeated.map(([t, n]) => `${t} ×${n}`).join(", ") + ".");
      const genres = counted(all.flatMap((e) => (e.genres || []).map((x) => ({ x }))), (o) => o.x).slice(0, 10);
      if (genres.length) out.push("Top genres: " + genres.map(([k, n]) => `${k} ${n}`).join(", ") + ".");
      return out.join("\n");
    },
  },
  {
    name: "lifelog_habit_insights",
    description: "What a habit's grid shows, in words: the kept rate since it started, the longest run and its dates, the best and weakest weekday, and the last six months. Leave habit out for every active habit.",
    readOnly: true,
    input: { habit: S.str("Its id or name") },
    async run(a) {
      const d = await readData();
      const t = today();
      const list = a.habit ? [findItem(d, "habits", a.habit)] : (d.habits || []).filter((h) => !h.archivedAt);
      if (!list.length) return "No habits yet.";
      return list.map((h) => {
        const life = Habits.statsFor(h, h.startedAt || t, t);
        if (!life.due) return `${h.name}: nothing to say yet; it starts counting from ${h.startedAt}.`;
        const per = Habits.periodOf(h);
        const goal = !h.avoid && (Habits.isPeriodic(h) || Habits.isMinutes(h)) ? ` [${Habits.goalLabel(h)}]` : "";
        const lines = [`${h.name}${h.avoid ? " (avoiding)" : ""}${goal}: kept ${Math.round(life.rate * 100)}%, ${life.done} of ${life.due} ${Habits.periodWord(per, life.due)} since ${h.startedAt}.`];
        const best = Habits.bestRunOf(h, t);
        if (best.days) lines.push(`  Longest run: ${best.days} ${Habits.periodWord(per, best.days)}, ${best.from} to ${best.to}. Current streak ${Habits.streakOf(h, t)}.`);
        if (Habits.isMinutes(h)) lines.push(`  Time in all: ${Habits.minutesLabel(Habits.amountBetween(h, h.startedAt || t, t))}.`);
        const days = Habits.weekdayRates(h, t).filter((x) => x.due);
        if (days.length > 1) lines.push("  By weekday: " + days.map((x) => `${x.label} ${Math.round(x.rate * 100)}%`).join(", ") + ".");
        const months = Habits.monthRates(h, t).filter((m) => m.due);
        if (months.length) lines.push("  Last months: " + months.map((m) => `${m.month} ${Math.round(m.rate * 100)}% (${m.kept}/${m.due})`).join(", ") + ".");
        return lines.join("\n");
      }).join("\n");
    },
  },
  {
    name: "lifelog_upcoming",
    description: "What's coming out from the backlog, as the Upcoming page lists it: releases and next episodes by date, then the ones with only a rough date (a month, a quarter, a year, TBA).",
    readOnly: true,
    input: {
      days: S.int("How far ahead the dated list goes, default 90"), category: S.str("A timeline category"),
      include_undated: S.bool("Also list the ones without an exact date (default true)"),
    },
    async run(a) {
      const d = await readData();
      const t = today();
      const until = Finance.addDaysStr(t, Math.max(1, Math.min(3650, parseInt(a.days, 10) || 90)));
      const cat = a.category ? nameIn(d, "categories", a.category, "timeline category") : null;
      const waiting = (d.backlog || []).filter((b) => (!cat || b.category === cat) && Backlog.isAwaitingRelease(b));
      const line = (b) => `- ${Backlog.releaseLabel(b)}: ${b.title} [${b.category}]${b.priority ? " ★" : ""}  (${b.id})`;
      const dated = waiting.map((b) => ({ b, at: Backlog.upcomingAt(b) })).filter((x) => x.at && x.at <= until).sort((x, y) => x.at.localeCompare(y.at));
      const shown = new Set(dated.map((x) => x.b));
      const out = [`${dated.length} coming by ${until}${cat ? " in " + cat : ""}:`, ...dated.map((x) => line(x.b).replace(/^- /, `- ${x.at} · `))];
      if (a.include_undated !== false) {
        const rest = waiting.filter((b) => !shown.has(b));
        if (rest.length) out.push("", `${rest.length} later or without an exact date:`, ...rest.map(line));
      }
      return out.join("\n");
    },
  },
  {
    name: "lifelog_calendar",
    description: "One month as the calendars on the Timeline and Home show it: by day, what was finished, the open tasks dated then and the backlog's releases and new episodes; then the month's entries with no day set and its releases known only to the month or quarter. Google Calendar events stay on the device that synced them and aren't included.",
    readOnly: true,
    input: { month: S.str("YYYY-MM, default this month"), day: S.date("Only this day (YYYY-MM-DD)") },
    async run(a) {
      const d = await readData();
      const t = today();
      const key = a.day ? String(requireDate(a.day, "day")).slice(0, 7) : a.month ? String(a.month) : t.slice(0, 7);
      if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(key)) fail("month must be YYYY-MM.");
      const [y, m] = key.split("-").map(Number);
      const mo = Home.calendarMonth(d, y, m, { Backlog, Tasks });
      const only = a.day ? +String(a.day).slice(8, 10) : 0;
      const out = [`Calendar, ${key}${only ? " day " + only : ""}.`];
      for (let n = 1; n <= mo.days; n++) {
        if (only && n !== only) continue;
        const lines = [
          ...(mo.byDay.get(n) || []).map((e) => `finished ${e.title} [${e.category}]  (${e.id})`),
          ...(mo.tasksByDay.get(n) || []).map((r) => `task ${r.item.text}${r.item.time ? " at " + r.item.time : ""} (in "${r.note.text || ""}")  (${r.item.id})`),
          ...(mo.rel.byDay.get(n) || []).map((r) => `${r.kind === "episode" ? "new episode" : "release"} ${r.b.title}${r.kind === "episode" && r.b.nextLabel ? " · " + r.b.nextLabel : ""} [${r.b.category}]  (${r.b.id})`),
        ];
        if (lines.length) out.push("", `${key}-${String(n).padStart(2, "0")}${key + "-" + String(n).padStart(2, "0") === t ? " (today)" : ""}:`, ...lines.map((l) => "- " + l));
      }
      if (out.length === 1) out.push("", "Nothing on " + (only ? "that day." : "any day."));
      if (!only && mo.undated.length) out.push("", `Finished in ${key}, no day set (${mo.undated.length}):`, ...mo.undated.map((e) => `- ${e.title} [${e.category}]  (${e.id})`));
      if (!only && mo.rel.rough.length) out.push("", `Out in ${key}, no day yet (${mo.rel.rough.length}):`, ...mo.rel.rough.map((b) => `- ${b.title} [${b.category}]  (${b.id})`));
      return out.join("\n");
    },
  },
  {
    name: "lifelog_calendar_ics",
    description: "An .ics calendar file's text, as Settings → Import & export → Calendar saves it: open tasks with a date (overdue ones on their day, timed ones at their time for 30 minutes), releases and new episodes known to the day, and recurring charges, from today to `days` ahead. Habits and Google Calendar's own events aren't in it.",
    readOnly: true,
    input: { days: S.int("How far ahead, default 365") },
    async run(a) {
      const d = await readData();
      const days = Math.max(1, Math.min(730, parseInt(a.days, 10) || 365));
      return Home.icsOf(d, today(), { Backlog, Finance, Tasks, days, money: (r) => money(d, r.amount) });
    },
  },
  {
    name: "lifelog_home",
    description: "What the Home tab shows: what's in progress, what's coming in the next days (tasks with a date, overdue ones included, releases and new episodes known to the day, recurring charges, habits still left), the scratchpad, the notes pinned to Home, the Year so far card (finished this year against last year by the same date, by category, tasks done, spending, the best habit run), and the Ledger card (this month so far against last month by the same day, top categories, latest expenses). Home's Pick for tonight is lifelog_pick.",
    readOnly: true,
    input: { days: S.int("How far ahead Coming up goes, default 14 (as the app)") },
    async run(a) {
      const d = await readData();
      const t = today();
      const days = Math.max(1, Math.min(365, parseInt(a.days, 10) || 14));
      const out = [`Home, ${t}.`];
      const prog = Home.inProgress(d);
      out.push("", `In progress (${prog.length}):`, ...(prog.length ? prog.map((b) => `- ${b.title} [${b.category}] since ${b.startedAt}${+b.progress ? ", " + progressFlag(b) : ""}${b.waypageProgress != null ? ", " + Waypage.progressLabel(b) + " in Waypage" : ""}  (${b.id})`) : ["- nothing"]));
      const rows = Home.comingUp(d, t, { Backlog, Finance, Habits, Tasks, days });
      const say = (r) => r.kind === "task" ? `${r.title}${r.time ? " at " + r.time : ""} (task in "${r.list}"${r.day < t ? ", overdue" : ""})  (${r.id})`
        : r.kind === "charge" ? `${r.title} charges ${money(d, r.amount)}${r.category ? " [" + r.category + "]" : ""}  (${r.id})`
        : r.kind === "habit" ? (r.period === "day" ? `Habits left today: ${r.title}` : `${r.title}: ${r.done} of ${r.target} this ${r.period}`)
          : `${r.title} [${r.category}] ${r.kind === "episode" ? (r.label || "new episode") : "release"}  (${r.id})`;
      out.push("", `Coming up to ${Finance.addDaysStr(t, days)} (${rows.length}):`, ...(rows.length ? rows.map((r) => `- ${r.day} · ${say(r)}`) : ["- nothing dated"]));
      const pad = (d.settings && d.settings.scratchpad) || "";
      out.push("", "Scratchpad:", pad ? pad : "(empty)");
      // Board mode's drawing (boards.json); which mode shows is per device.
      let scratch = null;
      try { scratch = (await readBoards()).filter((b) => b.scratch).sort((x, y) => String(y.updatedAt).localeCompare(String(x.updatedAt)))[0]; } catch (e) { /* a second file */ }
      if (scratch && scratch.elements.length) {
        const texts = boardTexts(scratch);
        out.push("", `Scratch board (Board mode): ${scratch.elements.length} elements${texts.length ? "; text: " + cut(texts.join(" / "), 300) : ""}  (${scratch.id})`);
      }
      const pins = Home.pinnedNotes(d);
      out.push("", `Pinned notes (${pins.length}):`, ...(pins.length ? pins.map((n) => "- " + noteText(n, 300)) : ["- none"]));
      const ys = Home.yearSoFar(d, t, { Finance, Habits });
      out.push("", `Year so far (${ys.year}): ${ys.finished} finished` + (ys.hasLast ? ` (${ys.lastByNow} by this date last year)` : "") + "."
        + (ys.categories.length ? " By category: " + ys.categories.map((c) => `${c.name} ${c.n}`).join(", ") + "." : "")
        + ` ${ys.tasksDone} tasks done, ${money(d, ys.spent)} spent.`
        + (ys.streak ? ` Best habit run: ${ys.streak.name}, ${ys.streak.n} ${ys.streak.unit}${ys.streak.n === 1 ? "" : "s"}.` : ""));
      const g = Home.ledgerGlance(d, t, { Finance });
      const diff = g.total - g.lastByNow;
      out.push("", `Ledger: ${g.month} so far ${money(d, g.total)}` + (g.hasLast
        ? `; ${g.prev} by the same day ${money(d, g.lastByNow)} (${diff >= 0 ? "+" : "-"}${money(d, Math.abs(diff))}), ${g.prev} in all ${money(d, g.lastTotal)}.` : "."),
      ...(g.categories.length ? ["Top categories: " + g.categories.slice(0, 3).map((c) => `${c.name} ${money(d, c.amount)}`).join(", ")] : []),
      "Latest:", ...(g.latest.length ? g.latest.map((f) => `- ${f.date} · ${f.note || f.subcategory || f.category} ${money(d, f.amount)} [${f.subcategory ? f.category + " › " + f.subcategory : f.category}]${f.virtual ? " (recurring)" : ""}  (${f.virtual ? f.recurringId : f.id})`) : ["- none"]));
      return out.join("\n");
    },
  },
  // ---------- writes ----------
  {
    name: "lifelog_add_expense",
    description: "Log an expense. Amount is what was paid; for another currency give currency and rate (home currency per 1 unit) and it is converted the way the app does.",
    input: {
      amount: S.num("What was paid"), category: S.str("An expense category from lifelog_overview; left out, the category (and subcategory) an expense with the same note was filed under last time, as the app's Add expense does"),
      subcategory: S.str("One of that category's subcategories, optional; without it the expense is the category alone"),
      date: S.date("When, default today"), note: S.str("What or where"), project: S.str("A project, optional"),
      currency: S.str("Three-letter code if not the home currency"), rate: S.num("Home currency per 1 unit of `currency`"),
    },
    required: ["amount"],
    async run(a) {
      const paid = +a.amount;
      if (!(paid > 0)) fail("amount must be more than 0.");
      const date = requireDate(a.date, "date") || today();
      return change(`expense ${paid} ${a.category || a.note || ""}`.trim(), (d) => {
        if (!a.category) {
          const filed = Widgets.filingFor(d, a.note);
          if (!filed) fail(a.note ? `No expense noted "${a.note}" before; give a category.` : "Give a category, or a note filed before.");
          a = { ...a, category: filed.category, ...(filed.subcategory && !a.subcategory ? { subcategory: filed.subcategory } : {}) };
        }
        const code = String(a.currency || "").toUpperCase();
        const foreign = code && code !== currencyOf(d);
        if (foreign && !(+a.rate > 0)) fail(`Give a rate for ${code}: how many ${currencyOf(d)} one ${code} is.`);
        const item = { date, amount: foreign ? Math.round(paid * a.rate * 100) / 100 : paid, category: a.category };
        if (a.subcategory) item.subcategory = a.subcategory;
        if (a.note) item.note = String(a.note).trim();
        if (a.project) item.project = a.project;
        if (foreign) Object.assign(item, { currency: code, fxAmount: paid, rate: +a.rate });
        const f = addItem(d, "financeEntries", item);
        return { text: `Logged ${money(d, f.amount)}${foreign ? ` (${paid} ${code})` : ""} for ${catLabel(f)} on ${date}. id ${f.id}`, touched: [["financeEntries", f.id]] };
      });
    },
  },
  {
    name: "lifelog_add_timeline_entry",
    description: "Add something done or finished to the timeline, filed under a month.",
    input: {
      title: S.str("What"), category: S.str("A timeline category from lifelog_overview"),
      year: S.int("Default this year"), month: S.int("1-12, default this month"), day: S.int("Day of the month, optional"),
      rating: S.int("1-5 stars, optional"), notes: S.str("Optional"), author: S.str("Optional, a book's author"),
    },
    required: ["title", "category"],
    async run(a) {
      const now = new Date();
      const year = +a.year || now.getFullYear(), month = +a.month || now.getMonth() + 1;
      if (month < 1 || month > 12) fail("month must be 1-12.");
      if (a.rating != null && !(a.rating >= 1 && a.rating <= 5)) fail("rating is 1-5 stars.");
      const day = finishDay(a, year, month, now);
      return change(`timeline "${a.title}"`, (d) => {
        const item = { title: String(a.title).trim(), category: a.category, year, month, date: `${year}-${String(month).padStart(2, "0")}` };
        if (day) item.day = day;
        if (a.rating) item.rating = Math.round(a.rating);
        if (a.notes) item.notes = String(a.notes).trim();
        Object.assign(item, authored(a));
        const e = addItem(d, "entries", item);
        return { text: `Added "${e.title}" to the timeline (${e.category}, ${e.date}). id ${e.id}`, touched: [["entries", e.id]] };
      });
    },
  },
  {
    name: "lifelog_add_backlog_item",
    description: "Add something to the backlog: a game, book, show or anything to do later.",
    input: {
      title: S.str("What"), category: S.str("A backlog category from lifelog_overview"),
      notes: S.str("Optional"), starred: S.bool("Star it (priority)"), author: S.str("Optional, a book's author"),
      price_alert: S.num("Optional, for a Steam game: a US-dollar price; the app says when GG.deals' retail price is at or under it"),
    },
    required: ["title", "category"],
    async run(a) {
      return change(`backlog "${a.title}"`, (d) => {
        const item = { title: String(a.title).trim(), category: a.category };
        if (a.notes) item.notes = String(a.notes).trim();
        if (a.starred) item.priority = 1;
        if (+a.price_alert > 0) item.priceAlert = +a.price_alert;
        Object.assign(item, authored(a));
        const b = addItem(d, "backlog", item);
        return { text: `Added "${b.title}" to the backlog (${b.category}). id ${b.id}`, touched: [["backlog", b.id]] };
      });
    },
  },
  {
    name: "lifelog_finish_backlog_item",
    description: "Mark a backlog item finished: it moves to the timeline, as the app's Done does.",
    input: {
      item: S.str("Its id or title"), year: S.int("Default this year"), month: S.int("Default this month"), day: S.int("Day of the month, optional"),
      rating: S.int("1-5 stars, optional"), notes: S.str("Optional; the item's own notes are kept otherwise"),
    },
    required: ["item"],
    async run(a) {
      const now = new Date();
      const year = +a.year || now.getFullYear(), month = +a.month || now.getMonth() + 1;
      if (a.rating != null && !(a.rating >= 1 && a.rating <= 5)) fail("rating is 1-5 stars.");
      const day = finishDay(a, year, month, now);
      return change(`finished "${a.item}"`, (d) => {
        const b = findItem(d, "backlog", a.item);
        const item = { title: b.title, category: b.category, year, month, date: `${year}-${String(month).padStart(2, "0")}`, backlogAddedAt: b.createdAt };
        if (day) item.day = day;
        for (const k of ["coverUrl", "mediaId", "mediaSource", "length", "genres", "startedAt", "author", "hltb", "reviews", "externalRating"]) if (b[k]) item[k] = b[k];
        if (b.overrides && b.overrides.author) item.overrides = { author: true };
        if (a.rating) item.rating = Math.round(a.rating);
        if (a.notes) item.notes = String(a.notes).trim();
        else if (b.notes) item.notes = b.notes;
        const e = addItem(d, "entries", item);
        d.backlog = d.backlog.filter((x) => x.id !== b.id);
        return { text: `Moved "${b.title}" from the backlog to the timeline (${e.date}). id ${e.id}`, touched: [["entries", e.id], ["backlog", b.id]] };
      });
    },
  },
  {
    name: "lifelog_set_progress",
    description: "Set how far into a backlog item you are: episodes watched (chapters read for a manga), as the + on an In progress row does. Give count, or add to move it on (add 1 = watched one more). For an AniList title the app sends it to AniList at its next sync.",
    input: {
      item: S.str("Its id or title"), count: S.int("The new count, 0 or more"), add: S.int("Or: how many to add (negative takes some off)"),
    },
    required: ["item"],
    async run(a) {
      if (a.count == null && a.add == null) fail("Give count or add.");
      if (a.count != null && a.add != null) fail("Give count or add, not both.");
      return change(`progress "${a.item}"`, (d) => {
        const b = findItem(d, "backlog", a.item);
        const n = Math.max(0, Math.round(a.count != null ? +a.count : (+b.progress || 0) + (+a.add || 0)));
        if (!Number.isFinite(n)) fail("count is a whole number.");
        const next = { ...structuredClone(b), progressAt: new Date().toISOString() };
        if (n) next.progress = n; else delete next.progress;
        replaceItem(d, "backlog", cleanItem(d, "backlog", next, n ? { progress: n } : {}));
        return { text: `"${b.title}" is at ${progressFlag({ ...b, progress: n })}${b.startedAt ? "" : " (it isn't started; the count shows once it's in progress)"}. id ${b.id}`, touched: [["backlog", b.id]] };
      });
    },
  },
  {
    name: "lifelog_add_note",
    description: "Save a note. With list_items it's a checklist; with kind 'quote' a quote (author and source optional). It starts with its category's tags for new notes, as in the app, plus any given.",
    input: {
      text: S.str("The note's text (Markdown)"), title: S.str("Optional, text notes only"),
      category: S.str("A note category, optional"), kind: S.str("Kind", { enum: ["text", "list", "quote"] }),
      tags: { type: "array", items: { type: "string" }, description: "Tags, optional" },
      list_items: { type: "array", items: { type: "string" }, description: "Checklist items" },
      author: S.str("For a quote"), source: S.str("For a quote"),
    },
    async run(a) {
      const items = (a.list_items || []).map((s) => String(s).trim()).filter(Boolean);
      const kind = items.length ? "list" : a.kind === "quote" ? "quote" : a.kind === "list" ? "list" : "";
      if (!kind && !String(a.text || "").trim()) fail("A note needs text (or list_items for a checklist).");
      return change("note" + (a.title ? ` "${a.title}"` : ""), (d) => {
        const item = { text: String(a.text || "").trim() };
        if (kind) item.kind = kind;
        if (kind === "list") item.items = items.map((text) => ({ id: L.uid(), text }));
        if (a.title && !kind) item.title = String(a.title).trim();
        if (a.category) item.category = a.category;
        const catTags = ((d.noteCategories || []).find((c) => lower(c.name) === lower(a.category || "")) || {}).tags || [];
        Tags.setOn(item, [...catTags, ...tagsArg(a.tags)]);
        if (kind === "quote") { if (a.author) item.author = a.author; if (a.source) item.source = a.source; }
        const n = addItem(d, "notes", item);
        // Newest first, the way the app adds them.
        d.notes = [n, ...d.notes.filter((x) => x !== n)];
        return { text: `Saved the ${kind || "note"}${a.title ? ` "${a.title}"` : ""}${tagsText(n.tags)}. id ${n.id}`, touched: [["notes", n.id]] };
      });
    },
  },
  {
    name: "lifelog_set_scratchpad",
    description: "Write the Home tab's scratchpad (one synced box of free text). mode 'append' (default) adds a line at the end; 'replace' swaps the whole text; 'clear' empties it.",
    input: { text: S.str("The text"), mode: S.str("How", { enum: ["append", "replace", "clear"] }) },
    async run(a) {
      const mode = a.mode || "append";
      const text = String(a.text || "");
      if (mode !== "clear" && !text.trim()) fail("Give the text to write (or mode 'clear').");
      return change("scratchpad", (d) => {
        d.settings = d.settings || {};
        const was = d.settings.scratchpad || "";
        const next = mode === "clear" ? "" : mode === "replace" ? text : (was ? was.replace(/\s+$/, "") + "\n" : "") + text;
        if (next) d.settings.scratchpad = next; else delete d.settings.scratchpad;
        return { text: mode === "clear" ? "Cleared the scratchpad." : mode === "replace" ? "Replaced the scratchpad." : "Added to the scratchpad.", touched: [["settings", "scratchpad"]] };
      });
    },
  },
  {
    name: "lifelog_hardcover",
    description: "The two-way Hardcover sync (the user's book tracker): whether it's set up, which category it keeps in step, and the books linked to Hardcover by state (want to read, reading, did not finish, read lately). Changes made with the other tools (starting, finishing, dropping a book in that category) reach Hardcover at the app's next sync; the bridge never calls Hardcover itself. Never shows the token.",
    readOnly: true,
    input: {},
    async run() {
      const d = await readData();
      const st = d.settings || {};
      const c = st.hardcover || {};
      const hasToken = !!String((st.mediaKeys || {}).hardcover || "").trim();
      if (!c.category) return "Hardcover sync isn't set up (Settings → Connections → Hardcover: pick a category).";
      const out = [`Hardcover: keeps "${c.category}" in step${c.username ? " as @" + c.username : ""}${hasToken ? "" : " (no token in Media lookups yet, so nothing syncs)"}. Sync: ${c.autoSyncDays === "open" ? "every open" : +c.autoSyncDays ? "every " + c.autoSyncDays + " days" : "only by hand"}.`];
      const linked = (x) => x.mediaSource === "hardcover" && x.mediaId;
      const b = (d.backlog || []).filter(linked);
      const list = (label, xs) => out.push("", `${label} (${xs.length}):`, ...(xs.length ? xs.slice(0, 25).map((x) => `- ${x.title}${x.author ? " by " + x.author : ""}${x.startedAt ? ", since " + x.startedAt : ""}  (${x.id})`) : ["- nothing"]));
      list("Reading", b.filter((x) => x.startedAt && !x.dropped));
      list("Want to read", b.filter((x) => !x.startedAt && !x.dropped));
      list("Did not finish", b.filter((x) => x.dropped));
      const done = (d.entries || []).filter(linked).sort((x, y) => (y.year * 400 + y.month * 32 + (y.day || 0)) - (x.year * 400 + x.month * 32 + (x.day || 0))).slice(0, 10);
      out.push("", "Read lately:", ...(done.length ? done.map((e) => `- ${e.title} ${e.year}-${String(e.month).padStart(2, "0")}${e.day ? "-" + String(e.day).padStart(2, "0") : ""}  (${e.id})`) : ["- nothing yet"]));
      return out.join("\n");
    },
  },
  {
    name: "lifelog_waypage",
    description: "The reading log from Waypage (the user's read-later and ebook app): whether it's connected, which Waypage kinds fill which category, the minutes habit it fills, what's being read there now with how far, what it finished lately, and the review list (things that matched a Timeline entry or a backlog title by another author, waiting for an answer). Never shows the token.",
    readOnly: true,
    input: {},
    async run() {
      const d = await readData();
      const c = Waypage.cleanConfig((d.settings || {}).waypage);
      const out = [c.repo ? `Waypage: reading ${c.repo}${c.token ? "" : " (no token yet, so nothing is read)"}${c.paused ? ", but turned off" : ""}.` : "Waypage isn't connected (Settings → Connections → Waypage)."];
      out.push(`Checks ${{ "5m": "every few minutes", open: "every open", day: "once a day", manual: "only by hand" }[c.every]}. New books: ${{ add: "added straight away", ask: "wait in the review list", none: "not added" }[c.newMode]}. Starts and finishes backlog books: ${c.startFinish ? "yes" : "no"}. Shows how far: ${c.showProgress ? "yes" : "no"}.`);
      const kinds = Waypage.KINDS.map((k) => `${Waypage.KIND_NAMES[k]} → ${c.kinds[k] || "not brought in"}`);
      out.push("Kinds: " + kinds.join(", ") + ".");
      const h = (d.habits || []).find((x) => x.id === c.habit);
      out.push(h ? `Minutes fill the habit "${h.name}" (${h.id}).` : "Minutes fill no habit.");
      const now = (d.backlog || []).filter((b) => b.waypageId && b.startedAt && !b.dropped);
      out.push("", `Reading in Waypage (${now.length}):`, ...(now.length ? now.map((b) => `- ${b.title} [${b.category}] ${Waypage.progressLabel(b) || "started"}, since ${b.startedAt}  (${b.id})`) : ["- nothing"]));
      const done = (d.entries || []).filter((e) => e.waypageId).sort((x, y) => (y.year * 400 + y.month * 32 + (y.day || 0)) - (x.year * 400 + x.month * 32 + (x.day || 0))).slice(0, 10);
      out.push("", "Finished there lately:", ...(done.length ? done.map((e) => `- ${e.title} [${e.category}] ${e.year}-${String(e.month).padStart(2, "0")}${e.day ? "-" + String(e.day).padStart(2, "0") : ""}  (${e.id})`) : ["- nothing yet"]));
      const rows = Object.entries(c.review);
      out.push("", `To review (${rows.length}):`, ...(rows.length ? rows.map(([id, r]) => `- ${r.title}${r.author ? " by " + r.author : ""} (${r.kind}${r.finishedAt ? ", finished " + r.finishedAt : ""}): ${r.reason === "logged" ? "already on the Timeline, a re-read?" : r.reason === "new" ? "new from Waypage" : "a backlog title by another author"}  (review id ${id}, matches ${r.match})`) : ["- nothing"]));
      const kept = Object.entries(c.never);
      out.push("", `Kept out (${kept.length}):`, ...(kept.length ? kept.map(([id, v]) => `- ${typeof v === "string" ? v : "(no title kept)"}  (waypage id ${id})`) : ["- nothing"]));
      return out.join("\n");
    },
  },
  {
    name: "lifelog_health",
    description: "Health Connect (Android's health store: steps, workouts and sleep from Samsung Health, Google Fit, Strava and others): which habits tick themselves from it and how, and how many days it has filled in for each lately. The health readings themselves never leave the phone, so they aren't here; only the ticks they made. Link or change one with lifelog_health_link.",
    readOnly: true,
    input: {},
    async run() {
      const d = await readData();
      const c = Health.cleanConfig((d.settings || {}).healthConnect);
      const linked = (d.habits || []).filter((h) => h.health && !h.avoid && !h.archivedAt);
      if (!linked.length) return "No habit is linked to Health Connect. lifelog_health_link links one; the Android app reads it once Settings → Connections → Health Connect is turned on there.";
      const t = today(), from = Finance.addDaysStr(t, -29);
      return [`${linked.length} habit${linked.length === 1 ? "" : "s"} tick${linked.length === 1 ? "s" : ""} themselves from Health Connect (read on the Android phone):`,
        ...linked.map((h) => {
          const f = c.filled[h.id] || {};
          const days = Object.entries(f).filter(([day, v]) => day >= from && v[0] > 0);
          return `- ${h.name}: ${Health.linkLabel(h.health)}. Filled ${days.length} of the last 30 days${days.length ? ` (latest ${days.map(([day]) => day).sort().pop()})` : ""}.  (${h.id})`;
        })].join("\n");
    },
  },
  {
    name: "lifelog_health_link",
    description: "Link a habit to Health Connect so it ticks itself on the Android phone, change the link, or remove it. from: steps (a tick on a day with at least `min` steps), workout (each session of `kind` counts one, or its minutes on a timed habit) or sleep (a tick on a night of at least `hours`, counted on the morning; minutes on a timed habit), or none to unlink. Changing or removing a link takes out only what Health Connect added; ticks made by hand stay. Not for habits you avoid.",
    input: {
      habit: S.str("Its id or name"),
      from: S.str("steps, workout, sleep or none", { enum: ["steps", "workout", "sleep", "none"] }),
      min: S.int("steps: how many a day, default 8000"),
      kind: S.str("workout: which kind, default any", { enum: ["any", "strength", "running", "walking", "cycling", "swimming", "yoga", "hiit"] }),
      hours: S.num("sleep: hours a night, default 7"),
    },
    required: ["habit", "from"],
    async run(a) {
      if (!["steps", "workout", "sleep", "none"].includes(a.from)) fail("from is steps, workout, sleep or none.");
      return change(`health link "${a.habit}"`, (d) => {
        const h = findItem(d, "habits", a.habit);
        if (h.avoid && a.from !== "none") fail(`"${h.name}" is a habit you avoid; Health Connect can't count slips.`);
        if (h.unit === "min" && a.from === "steps") fail(`"${h.name}" counts minutes; steps only make a tick. Use workout or sleep.`);
        d.settings = d.settings || {};
        const c = Health.cleanConfig(d.settings.healthConnect);
        const link = a.from === "none" ? null : { from: a.from, min: a.min || 8000, kind: a.kind || "any", hours: a.hours || 7 };
        const did = Health.setLink(d, c, h.id, link);
        d.settings.healthConnect = c;
        if (!did) return { text: `"${h.name}" already ${link ? "had that link" : "had no link"}.`, touched: [] };
        return { text: link ? `"${h.name}" now ticks itself from Health Connect: ${Health.linkLabel(h.health)}. The phone fills the last 30 days at its next read.` : `"${h.name}" no longer ticks from Health Connect; what it had added is taken out.`, touched: [["habits", h.id], ["settings", "healthConnect"]] };
      });
    },
  },
  {
    name: "lifelog_trello",
    description: "The Trello connection (Settings → Connections → Trello): whether it's signed in, which Trello lists come in and the note id of the task list each is in (a board is one task list with its lists as sections, unless set otherwise; lifelog_task_section moves a task between them), what ticking a task does to its card, and whether changes go back. The tasks themselves are ordinary list items: read and change them with lifelog_tasks, lifelog_add_task and lifelog_update_task, and the app sends those changes to Trello at its next sync (the bridge never calls Trello). Never shows the token.",
    readOnly: true,
    input: {},
    async run() {
      const d = await readData();
      const c = Trello.cleanConfig((d.settings || {}).trello);
      const out = [c.token ? `Trello: signed in${c.member && c.member.username ? " as @" + c.member.username : ""}.` : "Trello isn't connected (Settings → Connections → Trello)."];
      out.push(`Changes here go to Trello: ${c.send ? "yes" : "no, read only"}. Ticking a task ${{ complete: "marks its card complete", move: "moves its card to the board's Done list", archive: "archives its card" }[c.tick]}. Only cards the user is on: ${c.mine ? "yes" : "no"}.`);
      out.push("", `Lists (${c.lists.length}):`);
      // A board is one task list with its lists as sections, unless its
      // "One task list for the board" switch is off.
      const holds = (x, id) => x.trello && (Array.isArray(x.trello.lists) ? x.trello.lists.includes(id) : x.trello.list === id);
      for (const l of c.lists) {
        const n = (d.notes || []).find((x) => holds(x, l.id));
        const whole = !!n && Array.isArray(n.trello.lists);
        const open = n ? (n.items || []).filter((x) => !x.done && !x.parent && (!whole || Tasks.sectionOf(n, x) === l.id || !Tasks.sectionsOf(n))).length : 0;
        out.push(`- ${[l.boardName, l.name].filter(Boolean).join(" › ")}: ${n ? (whole ? `section of the board's task list "${n.text}" (${n.id})` : `task list "${n.text}" (${n.id})`) + `, ${open} open` : "comes in at the app's next sync"}`);
      }
      const split = [...new Set(c.lists.filter((l) => c.split.includes(l.board)).map((l) => l.boardName || l.board))];
      if (split.length) out.push("", `Boards with a task list per Trello list: ${split.join(", ")}. Every other board is one task list, its lists as sections; ticking a task there moves its card to the board's Done list.`);
      if (!c.lists.length) out.push("- none picked");
      return out.join("\n");
    },
  },
  {
    name: "lifelog_waypage_unlink",
    description: "Stop Waypage changing one backlog item or Timeline entry: it stays as it is, loses its Waypage link and % read, and that Waypage book goes on the Kept out list (see lifelog_waypage). lifelog_waypage_allow undoes it.",
    input: { id: S.str("The backlog item's or Timeline entry's id") },
    async run(a) {
      return change("waypage unlink", (d) => {
        d.settings = d.settings || {};
        const c = Waypage.cleanConfig(d.settings.waypage);
        const list = (d.backlog || []).some((x) => x.id === a.id) ? "backlog" : "entries";
        if (!Waypage.unlink(d, c, list, String(a.id))) fail(`"${a.id}" isn't linked to Waypage. lifelog_waypage lists what is.`);
        d.settings.waypage = c;
        return { text: "Unlinked: Waypage won't change it.", touched: [["settings", "waypage"], [list, String(a.id)]] };
      });
    },
  },
  {
    name: "lifelog_waypage_allow",
    description: "Take a book off Waypage's Kept out list (a Never answer or an unlink): at the app's next check it's matched by title again or brought in as new.",
    input: { id: S.str("The Waypage id from lifelog_waypage's Kept out list") },
    async run(a) {
      return change("waypage allow", (d) => {
        d.settings = d.settings || {};
        const c = Waypage.cleanConfig(d.settings.waypage);
        if (!Waypage.allowAgain(c, String(a.id))) fail(`"${a.id}" isn't kept out. lifelog_waypage lists what is.`);
        d.settings.waypage = c;
        return { text: "Allowed again: it comes back at the next check.", touched: [["settings", "waypage"]] };
      });
    },
  },
  {
    name: "lifelog_waypage_review",
    description: "Answer one row of the Waypage review list (see lifelog_waypage): 'same' links it to the Timeline entry or backlog item it matched, so nothing new is added; 'add' adds it as new (on the Timeline as a re-read when it's finished there, else in progress); 'never' keeps it out of LifeLog for good.",
    input: { id: S.str("The review id from lifelog_waypage"), answer: S.str("same, add or never", { enum: ["same", "add", "never"] }) },
    async run(a) {
      if (!["same", "add", "never"].includes(a.answer)) fail("answer must be same, add or never.");
      return change("waypage review", (d) => {
        d.settings = d.settings || {};
        const c = Waypage.cleanConfig(d.settings.waypage);
        const r = c.review[String(a.id || "")];
        if (!r) fail(`No review row "${a.id}". lifelog_waypage lists them.`);
        const before = { backlog: new Set((d.backlog || []).map((x) => x.id)), entries: new Set((d.entries || []).map((x) => x.id)) };
        if (!Waypage.resolve(d, c, String(a.id), a.answer, today(), nowIso())) fail(`Couldn't add "${r.title}": its kind (${r.kind}) isn't brought in.`);
        d.settings.waypage = c;
        const touched = [["settings", "waypage"]];
        for (const list of ["backlog", "entries"]) for (const x of d[list] || []) if (!before[list].has(x.id) || x.waypageId === String(a.id)) touched.push([list, x.id]);
        const said = a.answer === "same" ? "Linked to what it matched" : a.answer === "add" ? (r.finishedAt ? "Added to the Timeline as a re-read" : "Added as in progress") : "Kept out of LifeLog for good";
        return { text: `${said}: "${r.title}".`, touched };
      });
    },
  },
  {
    name: "lifelog_pin_note",
    description: "Pin a note to the Home tab, or unpin it (pinned: false). It stays in the Notebook either way.",
    input: { note: S.str("The note's id, or its title or text"), pinned: S.bool("true to pin (default), false to unpin") },
    async run(a) {
      const on = a.pinned !== false;
      return change(on ? "pin note" : "unpin note", (d) => {
        const n = findItem(d, "notes", a.note);
        const label = cut(n.title || n.text || "note", 60);
        if (!!n.pinned === on) return { text: `"${label}" is already ${on ? "pinned to" : "off"} Home.`, touched: [] };
        if (on) n.pinned = true; else delete n.pinned;
        return { text: `${on ? "Pinned" : "Unpinned"} "${label}" ${on ? "to" : "from"} Home. id ${n.id}`, touched: [["notes", n.id]] };
      });
    },
  },
  {
    name: "lifelog_note_links",
    description: "A note's [[links]]: the notes and boards its text links to (a [[name]] with no note or board of that name yet is listed as missing), and the notes that link to it (the app's \"Linked from\"). A link is [[Title]], [[Title#Heading]] or [[Title|shown words]], matched to a note's title (a checklist's name) or a board's name, ignoring case.",
    readOnly: true,
    input: { note: S.str("The note's id, or its title or text") },
    required: ["note"],
    async run(a) {
      const d = await readData();
      const n = findItem(d, "notes", a.note);
      const M = window.LifeLogMarkdown;
      const notes = (d.notes || []).filter((x) => !x.template);
      const boards = (await readBoards()).filter((b) => !b.deleted);
      const texts = [n.text, n.note, ...(n.items || []).flatMap((i) => [i.text, i.note])].filter(Boolean).map(String);
      const seenTargets = new Set();
      const out = [];
      for (const l of texts.flatMap((t) => M.wikiLinks(t))) {
        const key = lower(l.target);
        if (seenTargets.has(key)) continue;
        seenTargets.add(key);
        const hit = Notes.findLinkTarget(l.target, notes, boards);
        out.push(hit && hit.note ? `- [[${l.target}]] → note "${Notes.linkTitle(hit.note)}" (${hit.note.id})`
          : hit && hit.board ? `- [[${l.target}]] → board "${hit.board.name}" (${hit.board.id})`
          : `- [[${l.target}]] → missing (no note or board called this yet)`);
      }
      const back = Notes.backlinksOf(n, notes);
      const title = Notes.linkTitle(n) || cut(n.text, 60);
      return [`"${title}" (${n.id})`, "", `Links to (${out.length}):`, ...(out.length ? out : ["- nothing"]),
        "", `Linked from (${back.length}):`, ...(back.length ? back.map((b) => `- "${b.title}" (${b.id}): ${b.line}`) : ["- nothing"])].join("\n");
    },
  },
  {
    name: "lifelog_templates",
    description: "Note templates: notes and checklists marked as templates, which the app offers when a new note or checklist is made (\"Start from a template\"). {{date}}, {{weekday}} and {{time}} in one are filled in when it's used. Templates are left out of the Notebook, tasks, Home and the recap. Remove one with lifelog_delete_item (collection notes); lifelog_set_template with template: false keeps it as an ordinary note instead.",
    readOnly: true,
    input: { full: S.bool("Whole text instead of the first 500 characters") },
    async run(a) {
      const d = await readData();
      const rows = (d.notes || []).filter((n) => n.template);
      return [head(rows.length, rows.length, "templates"), ...rows.map((n) => "- " + noteText(n, a.full ? 1e9 : 500))].join("\n");
    },
  },
  {
    name: "lifelog_set_template",
    description: "Make a note or checklist a template (template: true), or back into an ordinary note (false). With copy: true (the app's \"Save as template\") the note stays as it is and a template copy is made instead, its ticks cleared. Quotes can't be templates.",
    input: { note: S.str("The note's id, or its title or text"), template: S.bool("true (default) to make it a template, false to make it an ordinary note again"), copy: S.bool("Make a template copy and leave the note as it is") },
    required: ["note"],
    async run(a) {
      const on = a.template !== false;
      return change(on ? "save as template" : "unmark template", (d) => {
        const n = findItem(d, "notes", a.note);
        if ((n.kind || "") === "quote") fail("A quote can't be a template.");
        const label = cut(Notes.linkTitle(n) || n.text || "note", 60);
        if (on && a.copy) {
          const copy = JSON.parse(JSON.stringify(n));
          for (const k of ["id", "createdAt", "updatedAt", "pinned", "fav", "editedAt"]) delete copy[k];
          if (copy.items) copy.items = copy.items.map((i) => { const c = { ...i, id: L.uid() }; delete c.done; delete c.doneAt; return c; });
          delete copy.done; delete copy.doneAt;
          const t = addItem(d, "notes", { ...copy, template: true });
          d.notes = [t, ...d.notes.filter((x) => x !== t)];
          return { text: `Saved a template copy of "${label}". id ${t.id}`, touched: [["notes", t.id]] };
        }
        if (!!n.template === on) return { text: `"${label}" is already ${on ? "a template" : "an ordinary note"}.`, touched: [] };
        if (on) n.template = true; else delete n.template;
        return { text: `${on ? "Made" : "Unmarked"} "${label}" ${on ? "a template" : "as a template; it's an ordinary note again"}. id ${n.id}`, touched: [["notes", n.id]] };
      });
    },
  },
  {
    name: "lifelog_add_note_from_template",
    description: "Start a new note or checklist from a template, as the app's \"Start from a template\" does: its text, title, items, category and tags are copied, with {{date}}, {{weekday}} and {{time}} filled in for today. Extra text is added at the end.",
    input: { template: S.str("The template's id or title"), text: S.str("Optional text added at the end"), category: S.str("Optional, instead of the template's") },
    required: ["template"],
    async run(a) {
      return change("note from template", (d) => {
        const t = findItem(d, "notes", a.template);
        if (!t.template) fail(`"${cut(Notes.linkTitle(t) || t.text, 60)}" isn't a template (lifelog_templates lists them).`);
        const now = new Date();
        const fill = (s) => Notes.fillTemplate(s, now);
        const item = { text: fill(t.text) };
        if (t.kind) item.kind = t.kind;
        if (t.title) item.title = fill(t.title);
        if (t.kind === "list") item.items = (t.items || []).map((i) => { const c = { ...i, id: L.uid(), text: fill(i.text) }; delete c.done; delete c.doneAt; return c; });
        if (a.text) item.text = (item.text ? item.text.replace(/\s+$/, "") + "\n\n" : "") + String(a.text);
        const cat = a.category || t.category;
        if (cat) item.category = cat;
        if (t.tags) item.tags = [...t.tags];
        const n = addItem(d, "notes", item);
        d.notes = [n, ...d.notes.filter((x) => x !== n)];
        return { text: `Made a new ${t.kind === "list" ? "checklist" : "note"} from the template "${cut(Notes.linkTitle(t), 60)}". id ${n.id}`, touched: [["notes", n.id]] };
      });
    },
  },
  {
    name: "lifelog_note_images",
    description: "The images in a note, and the pictures themselves (up to 4, as images you can look at). In a note's text an image is a line of its own: ![alt](lifelog-img:<id>) is a picture LifeLog keeps; ![[name.png]] or a relative path is one an import couldn't find; a web address is only a link and isn't fetched.",
    readOnly: true,
    input: { note: S.str("The note's id or title"), pictures: S.bool("Send the pictures too (default true)") },
    required: ["note"],
    async run(a) {
      const d = await readData();
      const n = findItem(d, "notes", a.note);
      const refs = noteImageRefs(n.text);
      if (!refs.length) return `"${cut(n.title || n.text, 40)}" has no images. id ${n.id}`;
      const lines = refs.map((r, i) => `${i + 1}. ${r.id ? "kept" : r.web ? "web link, not fetched" : "not brought in"}: ${r.id || r.src}${r.alt ? ` — "${r.alt}"` : ""}`);
      const images = [];
      if (a.pictures !== false) {
        const st = storeOf();
        for (const r of refs.filter((x) => x.id).slice(0, 4)) {
          const bytes = st.images ? await st.images.get(r.id) : null;
          if (!bytes) { lines.push(`(${r.id} isn't uploaded yet: the device that added it hasn't saved since.)`); continue; }
          images.push({ data: bytes.toString("base64"), mimeType: imageType(bytes) || "image/jpeg" });
        }
      }
      return { text: `"${cut(n.title || n.text, 40)}" (id ${n.id}) has ${refs.length} image${refs.length === 1 ? "" : "s"}:\n` + lines.join("\n"), images };
    },
  },
  {
    name: "lifelog_add_note_image",
    description: "Add a picture to a note, as its own line at the end of the text (or after the line that contains `after`). Give a local file path or base64 data. JPEG, PNG, GIF or WebP up to 5 MB; it's kept as given, so shrink a big photo first. The picture is uploaded beside the data, then the note points at it.",
    input: {
      note: S.str("The note's id or title"),
      file: S.str("Path to the picture on this machine"),
      data: S.str("The picture as base64, instead of a file"),
      alt: S.str("What it shows, optional"),
      after: S.str("Put it after the first line containing this text, optional"),
    },
    required: ["note"],
    async run(a) {
      let bytes;
      if (a.file) {
        try { bytes = fs.readFileSync(String(a.file)); } catch (e) { fail(`Couldn't read ${a.file}: ${e.message}`); }
      } else if (a.data) bytes = Buffer.from(String(a.data).replace(/^data:[^,]*,/, ""), "base64");
      else fail("Give the picture as file or data.");
      const type = imageType(bytes);
      if (!type) fail("That isn't a JPEG, PNG, GIF or WebP picture.");
      if (bytes.length > 5 * 1024 * 1024) fail(`That picture is ${(bytes.length / 1048576).toFixed(1)} MB; the most is 5 MB. Shrink it first.`);
      const d0 = await readData();
      const target = findItem(d0, "notes", a.note);
      if (target.kind) fail("Only a plain note can show images, not a checklist or a quote.");
      const id = require("crypto").randomBytes(8).toString("hex") + "." + { "image/jpeg": "jpg", "image/png": "png", "image/gif": "gif", "image/webp": "webp" }[type];
      const st = storeOf();
      if (!st.images) fail("This copy of LifeLog can't keep pictures.");
      await st.images.put([{ id, bytes }]);
      const line = "![" + String(a.alt || "").replace(/[\[\]\n]/g, " ").trim() + "](lifelog-img:" + id + ")";
      return change(`image in note "${cut(target.title || target.text, 30)}"`, (d) => {
        const n = findItem(d, "notes", target.id);
        const lines = String(n.text || "").split("\n");
        const at = a.after ? lines.findIndex((l) => lower(l).includes(lower(a.after))) : -1;
        if (a.after && at < 0) fail(`No line in the note contains "${a.after}".`);
        if (at >= 0) lines.splice(at + 1, 0, line); else lines.push(line);
        replaceItem(d, "notes", cleanItem(d, "notes", { ...n, text: lines.join("\n").replace(/^\n+/, "") }));
        return { text: `Added the picture to "${cut(n.title || n.text, 40)}" as ${id}.`, touched: [["notes", n.id]] };
      });
    },
  },
  {
    name: "lifelog_update_list",
    description: "Change a checklist: add items, tick or untick items (by id or text), or remove items.",
    input: {
      note: S.str("The checklist's id or title"),
      add: { type: "array", items: { type: "string" }, description: "New items" },
      check: { type: "array", items: { type: "string" }, description: "Items to tick" },
      uncheck: { type: "array", items: { type: "string" }, description: "Items to untick" },
      remove: { type: "array", items: { type: "string" }, description: "Items to delete" },
    },
    required: ["note"],
    async run(a) {
      return change(`checklist "${a.note}"`, (d) => {
        const n = findItem(d, "notes", a.note);
        if (n.kind !== "list") fail(`"${cut(n.title || n.text, 40)}" isn't a checklist.`);
        const items = (n.items || []).map((i) => ({ ...i }));
        const pick = (ref) => {
          const r = lower(ref);
          const hit = items.find((i) => i.id === ref) || items.find((i) => lower(i.text) === r)
            || (items.filter((i) => lower(i.text).includes(r)).length === 1 ? items.find((i) => lower(i.text).includes(r)) : null);
          return hit || fail(`No single item matches "${ref}" in that checklist.`);
        };
        const now = new Date();
        // As the app ticks: a repeating task moves to its next date, a task's open subtasks tick with it.
        // The list's own tick goes when a row is unticked or added, as in the app.
        const head = { ...n, items };
        for (const ref of a.check || []) { const i = pick(ref); if (!i.done) Tasks.tick(head, i.id, true, now, today()); }
        for (const ref of a.uncheck || []) Tasks.tick(head, pick(ref).id, false, now, today());
        const gone = new Set((a.remove || []).map((ref) => pick(ref).id));
        const kept = items.filter((i) => !gone.has(i.id));
        const added = (a.add || []).map((s) => String(s).trim()).filter(Boolean);
        for (const text of added) kept.push({ id: L.uid(), text });
        if (added.length) Tasks.reopen(head);
        replaceItem(d, "notes", cleanItem(d, "notes", { ...head, items: kept }));
        const open = kept.filter((i) => !i.done).length;
        return { text: `Updated the checklist: ${kept.length} items, ${open} open.`, touched: [["notes", n.id]] };
      });
    },
  },
  {
    name: "lifelog_add_task",
    description: "Add a task to a checklist: a checklist's items are tasks (the checklist's own subtasks, since the checklist is a task itself; lifelog_list_task sets its own date and the rest), and any of description, priority, date, time, repeat, reminder, deadline and category are optional. Rows don't nest. A plain one is just an item, as lifelog_update_list adds.",
    input: {
      list: S.str("The checklist's id or title"),
      text: S.str("The task"),
      ...TASK_FIELDS,
      parent: S.str("A task in the same list to put this right after, by id or text (rows don't nest any more)"),
      section: S.str("On a Trello board's task list: the section (Trello list) to add it to, by name or id; the first when left out"),
    },
    required: ["list", "text"],
    async run(a) {
      const text = String(a.text || "").trim();
      if (!text) fail("Give the task some words.");
      return change(`task in "${a.list}"`, (d) => {
        const n = findItem(d, "notes", a.list);
        if (n.kind !== "list") fail(`"${cut(n.title || n.text, 40)}" isn't a checklist.`);
        const items = (n.items || []).map((i) => ({ ...i }));
        const it = { id: L.uid(), text };
        applyTaskFields(d, it, a);
        if (a.section) {
          const secs = Tasks.sectionsOf(n);
          if (!secs) fail(`"${cut(n.text, 40)}" has no sections.`);
          const want = String(a.section).trim().toLowerCase();
          const sec = secs.find((s) => s.id === a.section) || secs.find((s) => String(s.name).toLowerCase() === want);
          if (!sec) fail(`No section "${a.section}". Its sections: ${secs.map((s) => s.name).join(", ")}.`);
          it.section = sec.id;
        }
        if (a.parent) {
          const p = pickTask(items, a.parent);
          items.splice(items.indexOf(p) + 1, 0, it);
        } else {
          const lastOpen = items.map((i) => !i.done).lastIndexOf(true);
          items.splice(lastOpen + 1, 0, it);
        }
        const next = cleanItem(d, "notes", Tasks.reopen({ ...n, items, editedAt: nowIso() }));
        replaceItem(d, "notes", next);
        const saved = next.items.find((i) => i.id === it.id);
        return { text: `Added the task "${text}" to "${n.text}": ${taskLine(saved)}  (${saved.id})`, touched: [["notes", n.id]] };
      });
    },
  },
  {
    name: "lifelog_list_task",
    description: "Set a checklist's own task fields: a checklist is a task itself (its items are its subtasks), with a description, priority, date, time, repeat, reminder and deadline, and it can be ticked (ticking it ticks every item; a repeating one moves to its next date and unticks them; a Trello board's task list has no tick of its own). Give a field as an empty string (or 0 for priority) to clear it.",
    input: {
      list: S.str("The checklist's id or title"),
      note: TASK_FIELDS.note, priority: TASK_FIELDS.priority, date: TASK_FIELDS.date, time: TASK_FIELDS.time,
      repeat: TASK_FIELDS.repeat, repeat_from_done: TASK_FIELDS.repeat_from_done, remind: TASK_FIELDS.remind, deadline: TASK_FIELDS.deadline,
      done: S.bool("Tick (true) or untick (false) the checklist itself"),
    },
    required: ["list"],
    async run(a) {
      return change(`checklist task "${a.list}"`, (d) => {
        const n = findItem(d, "notes", a.list);
        if (n.kind !== "list") fail(`"${cut(n.title || n.text, 40)}" isn't a checklist.`);
        const head = JSON.parse(JSON.stringify(n));
        applyTaskFields(d, head, { ...a, category: undefined, tags: undefined });
        let said = "";
        if (a.done != null && !Tasks.headTicks(head)) fail(`"${cut(n.text, 40)}" is a Trello board's task list: it has no tick of its own. Tick its tasks instead.`);
        if (a.done != null) {
          const r = Tasks.tick(head, head.id, !!a.done, new Date(), today());
          said = r && r.next ? ` (ticked, next ${r.next})` : a.done ? " (ticked)" : " (unticked)";
        }
        const next = cleanItem(d, "notes", { ...head, editedAt: nowIso() });
        replaceItem(d, "notes", next);
        return { text: `Set "${next.text}"${said}: ${taskLine(next) || "nothing set"}  (${next.id})`, touched: [["notes", n.id]] };
      });
    },
  },
  {
    name: "lifelog_update_task",
    description: "Change a task in a checklist: its words, description, priority, date, time, repeat, reminder, deadline or category, tick or untick it (a repeating one moves to its next date instead of finishing), move it to another checklist, or move a subtask under another task. Give a field as an empty string (or 0 for priority) to clear it. Fields left out stay as they are.",
    input: {
      list: S.str("The checklist it's in, by id or title"),
      task: S.str("The task, by id or text"),
      text: S.str("New words"),
      ...TASK_FIELDS,
      done: S.bool("Tick (true) or untick (false)"),
      move_to: S.str("Another checklist (id or title) to move it to"),
      under: S.str("A subtask (a Trello card's checklist item) only: another task (card), by id or text, to move it under; with move_to, a card in that checklist. Trello gets it at the app's next sync."),
    },
    required: ["list", "task"],
    async run(a) {
      return change(`task "${a.task}" in "${a.list}"`, (d) => {
        const n = findItem(d, "notes", a.list);
        if (n.kind !== "list") fail(`"${cut(n.title || n.text, 40)}" isn't a checklist.`);
        const items = (n.items || []).map((i) => ({ ...i }));
        const it = pickTask(items, a.task);
        const said = [];
        if (a.text != null && String(a.text).trim()) { it.text = String(a.text).trim(); said.push("renamed"); }
        applyTaskFields(d, it, a);
        let next = null;
        const head = { ...n, items };
        if (a.done != null) {
          const r = Tasks.tick(head, it.id, !!a.done, new Date(), today());
          said.push(r && r.next ? `ticked, next ${r.next}` : a.done ? "ticked" : "unticked");
        }
        const touched = [["notes", n.id]];
        let where = n.text;
        if (a.under) {
          if (!it.parent) fail(`"${cut(it.text, 40)}" isn't a subtask: only a Trello card's checklist items move under another task.`);
          const to = a.move_to ? findItem(d, "notes", a.move_to) : n;
          if (to.kind !== "list") fail(`"${cut(to.title || to.text, 40)}" isn't a checklist.`);
          const toItems = to.id === n.id ? items : (to.items || []).map((i) => ({ ...i }));
          const task = pickTask(toItems.filter((i) => !i.parent && i.trello && i.trello.card), a.under);
          if (task.id === it.parent) fail(`"${cut(it.text, 40)}" is already under "${cut(task.text, 40)}".`);
          // Trello has no move for a checklist item: a new one on that card, the old one deleted.
          const moved = { ...it, id: L.uid(), parent: task.id, trello: {} };
          items.splice(items.indexOf(it), 1);
          const last = toItems.map((x) => x.id === task.id || x.parent === task.id).lastIndexOf(true);
          toItems.splice(last + 1, 0, moved);
          if (to.id !== n.id) {
            replaceItem(d, "notes", cleanItem(d, "notes", { ...head, items, editedAt: nowIso() }));
            touched.push(["notes", to.id]);
          }
          const toHead = to.id === n.id ? head : to;
          replaceItem(d, "notes", cleanItem(d, "notes", { ...(moved.done ? toHead : Tasks.reopen({ ...toHead })), items: toItems, editedAt: nowIso() }));
          where = to.text;
          said.push(`moved under "${task.text}"`);
          next = d.notes.find((x) => x.id === to.id).items.find((i) => i.id === moved.id);
        } else if (a.move_to) {
          const to = findItem(d, "notes", a.move_to);
          if (to.kind !== "list") fail(`"${cut(to.title || to.text, 40)}" isn't a checklist.`);
          if (to.id !== n.id) {
            delete it.section; // the other list's sections aren't this one's
            const moving = [it];
            const rest = items.filter((i) => !moving.includes(i));
            const toItems = (to.items || []).map((i) => ({ ...i }));
            const lastOpen = toItems.map((i) => !i.done).lastIndexOf(true);
            toItems.splice(lastOpen + 1, 0, ...moving);
            replaceItem(d, "notes", cleanItem(d, "notes", { ...head, items: rest, editedAt: nowIso() }));
            replaceItem(d, "notes", cleanItem(d, "notes", { ...(it.done ? to : Tasks.reopen({ ...to })), items: toItems, editedAt: nowIso() }));
            touched.push(["notes", to.id]);
            where = to.text;
            said.push(`moved to "${to.text}"`);
            next = d.notes.find((x) => x.id === to.id).items.find((i) => i.id === it.id);
          }
        }
        if (!next) {
          const clean = cleanItem(d, "notes", { ...head, items, editedAt: nowIso() });
          replaceItem(d, "notes", clean);
          next = clean.items.find((i) => i.id === it.id);
        }
        return { text: `Updated "${next.text}" in "${where}"${said.length ? " (" + said.join(", ") + ")" : ""}: ${taskLine(next)}  (${next.id})`, touched };
      });
    },
  },
  {
    name: "lifelog_task_section",
    description: "Move a task to another section of its checklist. A Trello board's task list has a section per Trello list (To do, Doing, ...), and moving a task there moves its card to that Trello list at the app's next sync. lifelog_trello and lifelog_tasks show the sections.",
    input: {
      list: S.str("The checklist it's in, by id or title"),
      task: S.str("The task, by id or text"),
      section: S.str("The section, by name or id"),
    },
    required: ["list", "task", "section"],
    async run(a) {
      return change(`section of "${a.task}" in "${a.list}"`, (d) => {
        const n = findItem(d, "notes", a.list);
        if (n.kind !== "list") fail(`"${cut(n.title || n.text, 40)}" isn't a checklist.`);
        const secs = Tasks.sectionsOf(n);
        if (!secs) fail(`"${cut(n.text, 40)}" has no sections.`);
        const want = String(a.section).trim().toLowerCase();
        const sec = secs.find((s) => s.id === a.section) || secs.find((s) => String(s.name).toLowerCase() === want);
        if (!sec) fail(`No section "${a.section}" in "${cut(n.text, 40)}". It has: ${secs.map((s) => s.name).join(", ")}.`);
        const items = (n.items || []).map((i) => ({ ...i }));
        const it = pickTask(items, a.task);
        if (it.parent) fail("A subtask goes where its task is.");
        it.section = sec.id;
        replaceItem(d, "notes", cleanItem(d, "notes", { ...n, items, editedAt: nowIso() }));
        return { text: `"${it.text}" is in ${sec.name} now${n.trello ? "; its card moves to that Trello list at the app's next sync" : ""}.`, touched: [["notes", n.id]] };
      });
    },
  },
  {
    name: "lifelog_tasks",
    description: "Open tasks with a date, from every checklist (or one): overdue, today, or up to a day ahead. For \"what's on today\" or \"what's overdue\". Each line says its list, time, priority, repeat and deadline.",
    readOnly: true,
    input: {
      when: S.str("overdue, today (overdue included, the default), week (the next 7 days, overdue included) or all (every dated task)", { enum: ["overdue", "today", "week", "all"] }),
      list: S.str("Only this checklist (id or title)"),
    },
    async run(a) {
      const d = await readData();
      const t = today();
      const when = a.when || "today";
      const until = when === "overdue" ? Finance.addDaysStr(t, -1) : when === "today" ? t : when === "week" ? Finance.addDaysStr(t, 6) : null;
      const only = a.list ? findItem(d, "notes", a.list) : null;
      const rows = Tasks.dueTasks(d, until).filter((r) => !only || r.note.id === only.id);
      if (!rows.length) return `No open dated tasks ${when === "all" ? "" : when === "overdue" ? "overdue" : "up to " + until}${only ? ` in "${only.text}"` : ""}.`;
      return [`${rows.length} open ${rows.length === 1 ? "task" : "tasks"} (today is ${t}):`,
        ...rows.map((r) => `- ${r.day < t ? "OVERDUE " : ""}${taskLine(r.item)} — "${r.item.text}" in "${r.note.text}"${r.category ? " [" + r.category + "]" : ""}  (${r.item.id})`)].join("\n");
    },
  },
  {
    name: "lifelog_mark_habit",
    description: "Record a habit for a day: done (or one more toward its target), a set count, or cleared. For a habit you avoid, the count is the slips. For a timed habit the value is that day's minutes; leaving value and add out tops it up to the target. For a weekly, monthly or yearly goal each day's count adds toward the period.",
    input: {
      habit: S.str("Its id or name"), date: S.date("Default today"),
      value: S.int("The day's count (minutes for a timed habit); omit to add one (or mark done), 0 to clear"),
      add: S.int("Add this much to the day instead of setting it (e.g. 30 minutes)"),
    },
    required: ["habit"],
    async run(a) {
      const date = requireDate(a.date, "date") || today();
      if (date > today()) fail("That day hasn't happened yet.");
      return change(`habit "${a.habit}" ${date}`, (d) => {
        const h = findItem(d, "habits", a.habit);
        const was = Habits.markOf(h, date);
        const p = Habits.progressOf(h, date);
        const value = a.value != null ? Math.max(0, Math.round(+a.value) || 0)
          : a.add != null ? Math.max(0, was + (Math.round(+a.add) || 0))
          : h.avoid ? was + 1
          : Habits.isMinutes(h) ? was + p.left
          : Habits.isPeriodic(h) ? was + 1
          : Math.min(was + 1, h.target || 1);
        const marks = { ...(h.marks || {}) };
        if (value) marks[date] = value; else delete marks[date];
        // A mark before the start would be kept but never counted (see
        // orphanedMarks), so a day before it moves the start back to it.
        const moved = value && h.startedAt && date < h.startedAt ? h.startedAt : null;
        const next = cleanItem(d, "habits", { ...h, marks, ...(moved ? { startedAt: date } : {}) });
        replaceItem(d, "habits", next);
        const np = Habits.progressOf(next, date);
        const amt = (n) => (Habits.isMinutes(next) ? Habits.minutesLabel(n) : String(n));
        const state = Habits.isPeriodic(next) || Habits.isMinutes(next)
          ? `${amt(np.done)} of ${amt(np.target)} ${np.period === "day" ? "that day" : "that " + np.period}${np.met ? ", done" : ""}`
          : Habits.isDone(next, date) ? (h.avoid ? "still kept" : "done") : (h.avoid ? "over the limit" : `${value} of ${h.target || 1}`);
        const notes = (moved ? ` Moved its start back from ${moved} to ${date}.` : "")
          + (value && !Habits.isDue(next, date) ? " It isn't due that day, so it doesn't count." : "");
        return { text: `${h.name} on ${date}: ${value} (${state}). Streak now ${Habits.streakOf(next, today())}.${notes}`, touched: [["habits", h.id]] };
      });
    },
  },
  {
    name: "lifelog_fill_habit",
    description: "Fill in a habit's past in one go: over a date range (from/to) or a list of dates, mark every due day done, set each day to a value, or spread a total across the days (\"100 hours on the project between March and May\" is total_hours 100, evenly over those days). Days that already have something are left as they are unless overwrite is true, and a total is then spread over the empty days only. A day before the habit's start moves the start back to it. Works on weekly, monthly and yearly goals too (give value or total; done counts one time a day). For a habit you avoid, value is that day's slips. value 0 clears the days. One change, so lifelog_undo takes it all back.",
    input: {
      habit: S.str("Its id or name"),
      from: S.date("First day of the range"), to: S.date("Last day of the range, default today"),
      dates: { type: "array", items: { type: "string" }, description: "Instead of a range: the exact days (YYYY-MM-DD)" },
      value: S.int("Set each day to this (minutes for a timed habit); 0 clears them"),
      total: S.int("Spread this much across the days, in the habit's unit (times, or minutes for a timed habit)"),
      total_hours: S.num("For a timed habit: spread this many hours across the days"),
      overwrite: S.bool("Replace what days already have, default false"),
    },
    required: ["habit"],
    async run(a) {
      const t = today();
      const list = a.dates != null ? (Array.isArray(a.dates) ? a.dates : fail("dates is a list of YYYY-MM-DD days.")) : null;
      if (list && (a.from || a.to)) fail("Give either from/to or dates, not both.");
      if (list) for (const x of list) requireDate(x, "dates");
      if (list && !list.length) fail("dates is empty.");
      const from = requireDate(a.from, "from");
      const to = requireDate(a.to, "to") || t;
      if (!list && !from) fail("Give from (and to, default today), or dates.");
      if (!list && from > to) fail("from comes after to.");
      const asked = [a.value != null, a.total != null, a.total_hours != null].filter(Boolean).length;
      if (asked > 1) fail("Give one of value, total or total_hours.");
      const days0 = list ? [...new Set(list)].sort() : [];
      if (!list) for (let c = from, g = 0; c <= to; c = Finance.addDaysStr(c, 1)) { if (++g > 4000) fail("That's more than 4000 days; fill it in parts."); days0.push(c); }
      if (days0[days0.length - 1] > t) fail("Some of those days haven't happened yet.");
      return change(`fill habit "${a.habit}" ${days0[0]}..${days0[days0.length - 1]}`, (d) => {
        const h = findItem(d, "habits", a.habit);
        const mins = Habits.isMinutes(h), periodic = Habits.isPeriodic(h);
        if (a.total_hours != null && !mins) fail(`${h.name} counts times, not minutes: use total.`);
        const total = a.total_hours != null ? Math.round(+a.total_hours * 60) : a.total != null ? Math.round(+a.total) : null;
        if (total != null && !(total > 0)) fail("The total has to be above 0.");
        if (h.avoid && a.value == null) fail(`${h.name} is a habit you avoid: a day with no mark is already kept. Give value for the slips that day.`);
        if (a.value == null && total == null && mins && periodic) fail(`${h.name} is a goal of ${Habits.goalLabel(h)}: say how much each day with value, or a total.`);
        const clearing = a.value != null && Math.round(+a.value) <= 0;
        // The start moves back to the first day filled, so it counts.
        const first = days0[0];
        const startedAt = !clearing && h.startedAt && first < h.startedAt ? first : h.startedAt;
        const shaped = { ...h, startedAt };
        const due = days0.filter((x) => Habits.isDue(shaped, x));
        const offDays = days0.length - due.length;
        const had = due.filter((x) => Habits.markOf(h, x));
        const days = a.overwrite || clearing ? due : due.filter((x) => !Habits.markOf(h, x));
        if (!days.length) fail(due.length ? `Every one of those days already has something for ${h.name}; pass overwrite to replace it.` : `${h.name} isn't due on any of those days.`);
        const each = clearing ? () => 0
          : a.value != null ? () => Math.round(+a.value)
          // Evenly, with the remainder spread through the run rather than
          // piled on its first days: day i gets its share of the running total.
          : total != null ? (i) => Math.floor(((i + 1) * total) / days.length) - Math.floor((i * total) / days.length)
          : () => (periodic ? 1 : h.target || 1);
        const marks = { ...(h.marks || {}) };
        let changed = 0, most = 0, least = Infinity;
        days.forEach((x, i) => {
          const v = each(i);
          most = Math.max(most, v); least = Math.min(least, v);
          if ((marks[x] || 0) === v) return;
          if (v) marks[x] = v; else delete marks[x];
          changed++;
        });
        if (mins && most > 1440) fail(`That's ${Habits.minutesLabel(most)} on a day, more than a day has. Spread it over more days.`);
        if (!changed) fail(`Those days already read that way for ${h.name}.`);
        const next = cleanItem(d, "habits", { ...h, marks, startedAt });
        replaceItem(d, "habits", next);
        const amt = (n) => (mins ? Habits.minutesLabel(n) : String(n));
        const per = clearing ? "cleared" : least === most ? `${amt(most)} each` : `${amt(least)} to ${amt(most)} a day`;
        const sum = days.reduce((n, x, i) => n + each(i), 0);
        const out = [`${h.name}: ${clearing ? "cleared" : "filled in"} ${changed} ${changed === 1 ? "day" : "days"} between ${days[0]} and ${days[days.length - 1]} (${per}${clearing ? "" : `, ${amt(sum)} in all`}).`];
        if (!a.overwrite && !clearing && had.length) out.push(`Left ${had.length} ${had.length === 1 ? "day" : "days"} that already had something as they were.`);
        if (offDays) out.push(`Skipped ${offDays} ${offDays === 1 ? "day" : "days"} it isn't due.`);
        if (startedAt !== h.startedAt) out.push(`Moved its start back from ${h.startedAt} to ${startedAt}.`);
        out.push(`Streak now ${Habits.streakOf(next, t)}, best ${Habits.bestStreakOf(next, t)}.`);
        return { text: out.join(" "), touched: [["habits", h.id]] };
      });
    },
  },
  {
    name: "lifelog_update_expenses",
    description: "Change many expenses at once by filter, instead of one lifelog_update_item per id: move them to another category or subcategory, or set or remove their project (e.g. every \"Wolt\" expense into Food › Delivery, or all of March's into the Japan project). The filters work like lifelog_expenses' and at least one is needed. Recurring charges come from their plan and aren't touched (use lifelog_edit_recurring_charge). dry_run lists what would change without saving. One change, so lifelog_undo takes it all back.",
    input: {
      start_date: S.date("From"), end_date: S.date("To, default today"),
      category: S.str("Only this category"), subcategory: S.str("With category: only this subcategory; \"\" for the ones with none"),
      project: S.str("Only this project"), query: S.str("Text in the note"),
      set_category: S.str("Move them to this category (their subcategory goes unless set_subcategory is given)"),
      set_subcategory: S.str("Put them in this subcategory of their (new) category; \"\" removes it"),
      set_project: S.str("Put them in this project; \"\" removes it"),
      dry_run: S.bool("Only list what would change"),
    },
    async run(a) {
      if (![a.start_date, a.end_date, a.category, a.project, a.query].some((x) => x != null && x !== "")) fail("Give at least one filter (start_date, end_date, category, project or query), so it can't change every expense by accident.");
      if ([a.set_category, a.set_subcategory, a.set_project].every((x) => x == null)) fail("Nothing to change: give set_category, set_subcategory or set_project.");
      const pick = (d) => {
        const ids = new Set(expenseRows(d, { ...a, include_recurring: false }).map((f) => f.id));
        return (d.financeEntries || []).filter((f) => ids.has(f.id));
      };
      const reshape = (d, f) => {
        const next = structuredClone(f);
        const moved = a.set_category != null && lower(a.set_category) !== lower(f.category);
        if (a.set_category != null) next.category = a.set_category;
        if (a.set_subcategory != null) { if (a.set_subcategory === "") delete next.subcategory; else next.subcategory = a.set_subcategory; }
        else if (moved) delete next.subcategory;
        if (a.set_project != null) { if (a.set_project === "") delete next.project; else next.project = a.set_project; }
        return cleanItem(d, "financeEntries", next);
      };
      const same = (x, y) => x.category === y.category && (x.subcategory || "") === (y.subcategory || "") && (x.project || "") === (y.project || "");
      if (a.dry_run) {
        const d = await readData();
        const rows = pick(d).map((f) => [f, reshape(d, f)]).filter(([f, n]) => !same(f, n));
        if (!rows.length) return "Nothing would change.";
        return [`${rows.length} expenses would change:`, ...rows.slice(0, 40).map(([f, n]) => `${expenseLine(d, f)} → [${catLabel(n)}]${n.project ? " · " + n.project : ""}`)].join("\n");
      }
      return change("edit expenses by filter", (d) => {
        const touched = [];
        let sum = 0;
        for (const f of pick(d)) {
          const n = reshape(d, f);
          if (same(f, n)) continue;
          replaceItem(d, "financeEntries", n);
          touched.push(["financeEntries", f.id]);
          sum += +f.amount || 0;
        }
        if (!touched.length) fail("No expense matches those filters, or they already read that way.");
        const to = [a.set_category != null || a.set_subcategory != null ? "the category" : "", a.set_project != null ? "the project" : ""].filter(Boolean).join(" and ");
        return { text: `Changed ${to} on ${touched.length} ${touched.length === 1 ? "expense" : "expenses"} (${money(d, sum)} in all).`, touched };
      });
    },
  },
  {
    name: "lifelog_split_expense",
    description: "Spread one expense over several months: it becomes that many expenses of an equal share (the cents left over go on the first), one a month on the same day of the month, with the same category, project and note plus \"(1/12)\". For a yearly payment that should count across the year. from_month picks the first month (default the expense's own), so it can run back over past months. One change, so lifelog_undo puts the single expense back.",
    input: {
      expense: S.str("Its id"), months: S.int("How many months, 2 to 60"),
      from_month: S.str("First month, YYYY-MM; default the expense's own month"),
    },
    required: ["expense", "months"],
    async run(a) {
      const n = Math.round(+a.months);
      if (!(n >= 2 && n <= 60)) fail("months is 2 to 60.");
      if (a.from_month != null && !/^\d{4}-(0[1-9]|1[0-2])$/.test(String(a.from_month))) fail(`from_month is YYYY-MM, got "${a.from_month}".`);
      return change(`split expense "${a.expense}" over ${n} months`, (d) => {
        const f = findItem(d, "financeEntries", a.expense);
        const cents = Math.round((+f.amount || 0) * 100);
        if (cents < n) fail("That's too small to split that many ways.");
        const fx = f.currency ? Math.round((+f.fxAmount || 0) * 100) : 0;
        const share = (total, i) => Math.floor(total / n) + (i === 0 ? total % n : 0);
        const day = +String(f.date).slice(8, 10) || 1;
        let y = +(a.from_month || f.date).slice(0, 4), m = +(a.from_month || f.date).slice(5, 7);
        const touched = [["financeEntries", f.id]];
        const made = [];
        for (let i = 0; i < n; i++) {
          const last = new Date(y, m, 0).getDate();
          const date = `${y}-${String(m).padStart(2, "0")}-${String(Math.min(day, last)).padStart(2, "0")}`;
          const item = { ...structuredClone(f), date, amount: share(cents, i) / 100, note: `${f.note ? f.note + " " : ""}(${i + 1}/${n})` };
          for (const k of ["id", "createdAt", "updatedAt"]) delete item[k];
          if (f.currency) item.fxAmount = share(fx, i) / 100;
          const e = addItem(d, "financeEntries", item);
          made.push(e);
          touched.push(["financeEntries", e.id]);
          if (++m > 12) { m = 1; y++; }
        }
        d.financeEntries = d.financeEntries.filter((x) => x.id !== f.id);
        const ahead = made.filter((e) => e.date > today()).length;
        return {
          text: `Split ${money(d, f.amount)} for ${catLabel(f)} into ${n} monthly expenses of about ${money(d, cents / n / 100)}, ${made[0].date} to ${made[n - 1].date}.`
            + (ahead ? ` ${ahead} of them are after today, so they count as they come.` : ""),
          touched,
        };
      });
    },
  },
  {
    name: "lifelog_append_note",
    description: "Add text to the end (or the start) of a note without sending the whole note back, so nothing in a long note can be lost. For a checklist's items use lifelog_update_list.",
    input: {
      note: S.str("Its id or title"), text: S.str("What to add (Markdown)"),
      at: S.str("end (default) or start", { enum: ["end", "start"] }),
      same_paragraph: S.bool("Join with a single line break instead of a blank line, e.g. to add a line to a list"),
    },
    required: ["note", "text"],
    async run(a) {
      const add = String(a.text || "").trim();
      if (!add) fail("Nothing to add.");
      return change(`append to note "${a.note}"`, (d) => {
        const n = findItem(d, "notes", a.note);
        if (n.kind === "list") fail(`"${n.title || cut(n.text, 30)}" is a checklist: add items with lifelog_update_list.`);
        const was = String(n.text || "").replace(/\s+$/, "");
        const gap = a.same_paragraph ? "\n" : "\n\n";
        const text = !was ? add : a.at === "start" ? add + gap + was : was + gap + add;
        replaceItem(d, "notes", cleanItem(d, "notes", { ...structuredClone(n), text }));
        return { text: `Added ${add.length} characters to the ${a.at === "start" ? "start" : "end"} of the note ${n.id}; it's ${text.length} characters now.`, touched: [["notes", n.id]] };
      });
    },
  },
  {
    name: "lifelog_move_to_backlog",
    description: "Take a timeline entry back to the backlog, as the entry sheet's Move to backlog does: for a finish logged by mistake or something dropped. in_progress puts it back In progress instead. Its notes, cover and details go with it; the rating and the finish date don't.",
    input: { entry: S.str("Its id or title"), in_progress: S.bool("Back In progress rather than the plain backlog") },
    required: ["entry"],
    async run(a) {
      return change(`entry "${a.entry}" back to backlog`, (d) => {
        const e = findItem(d, "entries", a.entry);
        const item = { title: e.title, category: e.category };
        for (const k of ["notes", "coverUrl", "mediaId", "mediaSource", "length", "author", "externalRating"]) if (e[k]) item[k] = e[k];
        for (const k of ["hltb", "reviews"]) if (e[k]) item[k] = structuredClone(e[k]);
        if (e.genres && e.genres.length) item.genres = e.genres.slice();
        if (e.overrides && e.overrides.author) item.overrides = { author: true };
        if (a.in_progress) item.startedAt = isDay(e.startedAt) ? e.startedAt : today();
        const b = addItem(d, "backlog", item);
        d.entries = d.entries.filter((x) => x.id !== e.id);
        return { text: `Moved "${e.title}" from the timeline (${e.date}) back to ${a.in_progress ? "In progress" : "the backlog"}. id ${b.id}`, touched: [["backlog", b.id], ["entries", e.id]] };
      });
    },
  },
  {
    name: "lifelog_merge_habits",
    description: "Fold one habit into another, for the same habit tracked twice: each day's marks are added together, the earlier start is kept, and the merged-away habit is deleted. Both have to be the same kind (both done or both avoided, both times or both minutes). lifelog_undo brings it back.",
    destructive: true,
    input: { from: S.str("The habit to merge away (id or name)"), into: S.str("The habit to keep (id or name)") },
    required: ["from", "into"],
    async run(a) {
      return change(`merge habit "${a.from}" into "${a.into}"`, (d) => {
        const src = findItem(d, "habits", a.from), dst = findItem(d, "habits", a.into);
        if (src.id === dst.id) fail("Those are the same habit.");
        if (!!src.avoid !== !!dst.avoid) fail(`One of them is a habit you avoid and the other one you do; their marks mean different things.`);
        if (Habits.isMinutes(src) !== Habits.isMinutes(dst)) fail(`One counts minutes and the other times; their marks can't be added.`);
        const marks = { ...(dst.marks || {}) };
        let days = 0;
        for (const [k, v] of Object.entries(src.marks || {})) { marks[k] = (marks[k] || 0) + (+v || 0); days++; }
        const startedAt = [src.startedAt, dst.startedAt].filter(isDay).sort()[0] || dst.startedAt;
        const next = cleanItem(d, "habits", { ...structuredClone(dst), marks, startedAt });
        replaceItem(d, "habits", next);
        d.habits = d.habits.filter((h) => h.id !== src.id);
        const t = today();
        return {
          text: `Merged "${src.name}" into "${dst.name}": ${days} ${days === 1 ? "day" : "days"} of marks added, starting ${startedAt}. "${src.name}" is deleted. Streak now ${Habits.streakOf(next, t)}, best ${Habits.bestStreakOf(next, t)}.`,
          touched: [["habits", dst.id], ["habits", src.id]],
        };
      });
    },
  },
  {
    name: "lifelog_update_item",
    description: "Change fields on any item (expense, timeline entry, backlog item, note, habit, recurring bill, project). Check lifelog_guide for the fields; LifeLog's own rules clean the result, and anything it won't keep is refused.",
    input: {
      collection: S.str("Which list", { enum: COLL_ENUM }), item: S.str("Its id (or title/name)"),
      set: { type: "object", description: "Fields to set, e.g. {\"amount\": 42, \"note\": \"Lunch\"}" },
      unset: { type: "array", items: { type: "string" }, description: "Optional fields to remove" },
    },
    required: ["collection", "item"],
    async run(a) {
      const spec = COLLECTIONS[a.collection] || fail("collection must be one of: " + COLL_ENUM.join(", "));
      const set = a.set || {};
      for (const k of ["id", "createdAt", "updatedAt"]) if (k in set || (a.unset || []).includes(k)) fail(`${k} is LifeLog's to manage.`);
      if (!Object.keys(set).length && !(a.unset || []).length) fail("Nothing to change: give set and/or unset.");
      return change(`edit ${spec.label} "${a.item}"`, (d) => {
        const old = findItem(d, a.collection, a.item);
        const next = { ...structuredClone(old), ...set };
        for (const k of a.unset || []) delete next[k];
        // Moved to another category, an expense leaves its old one's
        // subcategory behind, as in the app.
        if (spec.cats === "financeCategories" && set.category != null && !("subcategory" in set) && lower(set.category) !== lower(old.category)) delete next.subcategory;
        if (a.collection === "entries" && (set.year || set.month)) next.date = `${next.year}-${String(next.month).padStart(2, "0")}`;
        const clean = cleanItem(d, a.collection, next, set);
        replaceItem(d, a.collection, clean);
        const shown = Object.keys(set).map((k) => `${k} = ${JSON.stringify(clean[k])}`).concat((a.unset || []).map((k) => `${k} removed`));
        return { text: `Updated the ${spec.label} ${old.id}: ${shown.join(", ")}.`, touched: [[a.collection, old.id]] };
      });
    },
  },
  {
    name: "lifelog_delete_item",
    description: "Delete one item (expense, timeline entry, backlog item, note, habit, recurring bill, project). Undoable with lifelog_undo.",
    destructive: true,
    input: { collection: S.str("Which list", { enum: COLL_ENUM }), item: S.str("Its id (or title/name)") },
    required: ["collection", "item"],
    async run(a) {
      const spec = COLLECTIONS[a.collection] || fail("collection must be one of: " + COLL_ENUM.join(", "));
      return change(`delete ${spec.label} "${a.item}"`, (d) => {
        const old = findItem(d, a.collection, a.item);
        d[a.collection] = d[a.collection].filter((x) => x.id !== old.id);
        return { text: `Deleted the ${spec.label} "${cut(old[spec.name] || old.text || old.id, 60)}" (${old.id}).`, touched: [[a.collection, old.id]] };
      });
    },
  },
  {
    name: "lifelog_add_accomplishment",
    description: "Add a highlight to a year's accomplishments on the timeline.",
    input: { text: S.str("What was accomplished"), year: S.int("Default this year"), notes: S.str("Optional") },
    required: ["text"],
    async run(a) {
      const year = String(+a.year || new Date().getFullYear());
      if (!/^\d{4}$/.test(year)) fail("year is four digits, like 2026.");
      return change(`accomplishment "${a.text}"`, (d) => {
        const item = App.sanitizeAccomplishment({ id: L.uid(), text: String(a.text).trim(), createdAt: changeNow, updatedAt: changeNow, ...(a.notes ? { notes: String(a.notes).trim() } : {}) }, year);
        d.accomplishments = d.accomplishments || {};
        (d.accomplishments[year] = d.accomplishments[year] || []).push(item);
        return { text: `Added to ${year}'s accomplishments: "${item.text}". id ${item.id}`, touched: [["accomplishments", item.id]] };
      });
    },
  },
  {
    name: "lifelog_update_accomplishment",
    description: "Change an accomplishment's text or notes, or move it to another year.",
    input: { item: S.str("Its id or text"), text: S.str("New text"), notes: S.str("New notes; empty removes them"), year: S.int("Move it to this year") },
    required: ["item"],
    async run(a) {
      if (a.text == null && a.notes == null && a.year == null) fail("Nothing to change: give text, notes or year.");
      if (a.year != null && !/^\d{4}$/.test(String(a.year))) fail("year is four digits, like 2026.");
      return change(`edit accomplishment "${a.item}"`, (d) => {
        const old = findAccomplishment(d, a.item);
        const { year: was, ...item } = old;
        if (a.text != null) { if (!String(a.text).trim()) fail("An accomplishment needs text."); item.text = String(a.text).trim(); }
        if (a.notes != null) { if (String(a.notes).trim()) item.notes = String(a.notes).trim(); else delete item.notes; }
        const year = a.year != null ? String(a.year) : was;
        removeAccomplishment(d, old.id);
        (d.accomplishments[year] = d.accomplishments[year] || []).push(App.sanitizeAccomplishment(item, year));
        return { text: `Updated the accomplishment ${old.id} (${year}): "${item.text}".`, touched: [["accomplishments", old.id]] };
      });
    },
  },
  {
    name: "lifelog_delete_accomplishment",
    description: "Delete an accomplishment. Undoable with lifelog_undo.",
    destructive: true,
    input: { item: S.str("Its id or text") },
    required: ["item"],
    async run(a) {
      return change(`delete accomplishment "${a.item}"`, (d) => {
        const old = findAccomplishment(d, a.item);
        removeAccomplishment(d, old.id);
        return { text: `Deleted ${old.year}'s accomplishment "${cut(old.text, 60)}" (${old.id}).`, touched: [["accomplishments", old.id]] };
      });
    },
  },
  // ---------- tags (Nov 2026) ----------
  {
    name: "lifelog_tags",
    description: "Every tag in use on notes, quotes, checklists, tasks and drawing boards, most used first, with how many of each kind carry it; and each note category's tags for new notes. Tags cut across categories and kinds: a thing has any number. To see what has a tag, use lifelog_notes or lifelog_boards with tag.",
    readOnly: true,
    input: {},
    async run() {
      const d = await readData();
      let boards = [];
      try { boards = await readBoards(); } catch (e) { /* no boards file */ }
      const rows = Tags.count(d.notes || [], boards, (d.settings || {}).tagNames);
      const cats = (d.noteCategories || []).filter((c) => c.tags && c.tags.length);
      return [rows.length ? `${rows.length} tag${rows.length === 1 ? "" : "s"}:` : "No tags yet.",
        ...rows.map((c) => `- ${c.name}: ${Tags.summary(c)}`),
        ...(cats.length ? ["Tags for new notes, by category:", ...cats.map((c) => `- ${c.name}: ${c.tags.join(", ")}`)] : [])].join("\n");
    },
  },
  {
    name: "lifelog_tag",
    description: "Add or take off tags on one note, quote, checklist, task or drawing board. Give note (with task for a task in that checklist) or board. add and remove leave its other tags as they are; set replaces them all.",
    input: {
      note: S.str("A note's or checklist's id or title"), task: S.str("With note: a task in that checklist, by id or text"),
      board: S.str("A drawing board's id or name"),
      add: { type: "array", items: { type: "string" }, description: "Tags to add" },
      remove: { type: "array", items: { type: "string" }, description: "Tags to take off" },
      set: { type: "array", items: { type: "string" }, description: "Its tags, replacing all ([] for none)" },
    },
    async run(a) {
      if (!a.note === !a.board) fail("Give note (and task for a task) or board, not both.");
      if (a.add == null && a.remove == null && a.set == null) fail("Nothing to change: give add, remove or set.");
      const next = (list) => {
        if (a.set != null) return tagsArg(a.set);
        const rm = new Set(tagsArg(a.remove || []).map(Tags.key));
        return Tags.clean([...(list || []).filter((t) => !rm.has(Tags.key(t))), ...tagsArg(a.add || [])]);
      };
      if (a.board) {
        return change(`tags on board "${a.board}"`, (doc) => {
          const b = findBoard((doc.boards || []).map(Boards.sanitizeBoard), a.board);
          const out = { ...(doc.boards.find((x) => x.id === b.id)) };
          Tags.setOn(out, next(out.tags));
          replaceItem(doc, "boards", Boards.sanitizeBoard(out));
          return { text: `The board "${b.name}" has ${out.tags ? "the tags " + out.tags.join(", ") : "no tags"}.`, touched: [["boards", b.id]] };
        }, { file: "boards" });
      }
      return change(`tags on "${a.task || a.note}"`, (d) => {
        const n = findItem(d, "notes", a.note);
        if (a.task) {
          if (n.kind !== "list") fail(`"${cut(n.title || n.text, 40)}" isn't a checklist.`);
          const items = (n.items || []).map((i) => ({ ...i }));
          const it = pickTask(items, a.task);
          Tags.setOn(it, next(it.tags));
          replaceItem(d, "notes", cleanItem(d, "notes", { ...n, items }));
          return { text: `The task "${it.text}" has ${it.tags ? "the tags " + it.tags.join(", ") : "no tags"}.`, touched: [["notes", n.id]] };
        }
        const out = { ...n };
        Tags.setOn(out, next(n.tags));
        replaceItem(d, "notes", cleanItem(d, "notes", out));
        return { text: `"${cut(n.title || n.text, 40)}" has ${out.tags ? "the tags " + out.tags.join(", ") : "no tags"}.`, touched: [["notes", n.id]] };
      });
    },
  },
  {
    name: "lifelog_rename_tag",
    description: "Rename a tag everywhere: notes, quotes, checklists, tasks, drawing boards and the categories' tags for new notes, as Notebook → All tags does. Renaming onto a tag that exists merges the two. Undoable with lifelog_undo.",
    input: { tag: S.str("The tag"), new_name: S.str("Its new name") },
    required: ["tag", "new_name"],
    async run(a) { return renameTagEverywhere(a.tag, a.new_name); },
  },
  {
    name: "lifelog_delete_tag",
    description: "Take a tag off everything that carries it (notes, tasks, boards, categories' tags for new notes). Nothing else is deleted. Undoable with lifelog_undo.",
    destructive: true,
    input: { tag: S.str("The tag") },
    required: ["tag"],
    async run(a) { return renameTagEverywhere(a.tag, ""); },
  },
  {
    name: "lifelog_category_tags",
    description: "Set a note category's tags for new notes: a note, checklist, quote or board made in that category starts with them (moving one in later doesn't add them). [] for none.",
    input: { category: S.str("A note category"), tags: { type: "array", items: { type: "string" }, description: "Its tags for new notes" } },
    required: ["category", "tags"],
    async run(a) {
      return change(`tags for new notes in "${a.category}"`, (d) => {
        const name = nameIn(d, "noteCategories", a.category, "note category");
        const cat = d.noteCategories.find((c) => c.name === name);
        Tags.setOn(cat, tagsArg(a.tags));
        return { text: cat.tags ? `New notes in ${name} start with ${cat.tags.join(", ")}.` : `New notes in ${name} start with no tags.`, touched: [["noteCategories", cat.id]] };
      });
    },
  },
  {
    name: "lifelog_rename_category",
    description: "Rename a category or project, or change its colour. Every item filed under it follows, as when renaming in the app (a note category's boards too). A timeline category also takes the switches for what its items show (In progress, Bought, Author, Episode count).",
    input: {
      kind: S.str("Which kind", { enum: Object.keys(NAME_LISTS) }), name: S.str("Its current name"),
      new_name: S.str("The new name"), color: S.str("New colour, #rrggbb"),
      show_in_progress: S.bool("Timeline only: offer In progress (start) on its items"),
      show_bought: S.bool("Timeline only: offer Bought on its items"),
      show_author: S.bool("Timeline only: show an author on its items"),
      show_progress: S.bool("Timeline only: show an episode count on its items in progress"),
    },
    required: ["kind", "name"],
    async run(a) {
      const spec = NAME_LISTS[a.kind] || fail("kind must be one of: " + Object.keys(NAME_LISTS).join(", "));
      const to = a.new_name != null ? String(a.new_name).trim() : "";
      const shows = [["show_in_progress", "showInProgress"], ["show_bought", "showBought"], ["show_author", "showAuthor"], ["show_progress", "showProgress"]].filter(([k]) => typeof a[k] === "boolean");
      if (shows.length && a.kind !== "timeline") fail("The show_ switches are for a timeline category.");
      if (!to && !a.color && !shows.length) fail("Nothing to change: give new_name, color or a show_ switch.");
      if (a.new_name != null && !to) fail("new_name can't be empty.");
      if (a.color && !/^#[0-9a-f]{6}$/i.test(a.color)) fail("color is #rrggbb.");
      let from = null;
      const summary = `rename ${spec.label} "${a.name}"` + (to ? ` to "${to}"` : "");
      const main = await commit("data", summary, (d) => {
        from = nameIn(d, spec.list, a.name, spec.label);
        const cat = d[spec.list].find((c) => c.name === from);
        if (to && to !== from && d[spec.list].some((c) => c !== cat && lower(c.name) === lower(to))) fail(`There's already a ${spec.label} called "${to}".`);
        const before = new Map(spec.uses.flatMap((k) => (d[k] || []).map((x) => [k + "\u0000" + x.id, JSON.stringify(x)])));
        if (a.color) cat.color = a.color.toLowerCase();
        // Stored as the app stores them: In progress and Bought only when off.
        for (const [k, field] of shows) {
          if (field !== "showAuthor" && field !== "showProgress" && a[k]) delete cat[field]; else cat[field] = a[k];
        }
        let settings = [];
        if (to && to !== from) { cat.name = to; settings = spec.rename(d, from, to) || []; }
        const moved = spec.uses.flatMap((k) => (d[k] || []).filter((x) => before.get(k + "\u0000" + x.id) !== JSON.stringify(x)).map((x) => [k, x.id]));
        return { text: `${to && to !== from ? `Renamed the ${spec.label} "${from}" to "${to}"` : `${a.color ? "Recoloured" : "Updated"} the ${spec.label} "${from}"`}; ${moved.length} item${moved.length === 1 ? "" : "s"} follow${moved.length === 1 ? "s" : ""}${settings.length ? ", and its lookup source" : ""}.`, touched: [[spec.list, cat.id], ...moved, ...settings] };
      });
      let text = main.text, items = main.items;
      if (a.kind === "note" && to && to !== from) {
        const boards = await commit("boards", summary, (doc) => {
          const hit = Boards.renameCategoryIn(doc.boards || [], from, to);
          return { text: hit.length ? ` ${hit.length} board${hit.length === 1 ? "" : "s"} too.` : "", touched: hit.map((b) => ["boards", b.id]) };
        });
        text += boards.text;
        items = items.concat(boards.items);
      }
      undoLog(cfg).push({ summary, at: main.at, items });
      return text;
    },
  },
  {
    name: "lifelog_edit_recurring_charge",
    description: "Change one charge of a recurring bill without touching the others: what it cost that time, its note, or skip it. reset puts it back to the bill's terms. Dates come from lifelog_expenses (the bill's charges).",
    input: {
      bill: S.str("The bill's id or name"), date: S.date("The charge's date"),
      amount: S.num("What was billed this time; in the bill's own currency if it's billed in another"),
      rate: S.num("For a bill in another currency: home currency per 1 unit on that date (default: the rate it has)"),
      note: S.str("This charge's note"), skip: S.bool("Skip this charge (true) or bring it back (false)"),
      reset: S.bool("Undo every change to this charge"),
    },
    required: ["bill", "date"],
    async run(a) {
      const date = requireDate(a.date, "date");
      if (a.reset && (a.amount != null || a.note != null || a.skip != null || a.rate != null)) fail("reset takes nothing else.");
      if (!a.reset && a.amount == null && a.note == null && a.skip == null && a.rate == null) fail("Nothing to change: give amount, rate, note, skip or reset.");
      if (a.amount != null && !(+a.amount >= 0)) fail("amount can't be negative.");
      return change(`charge ${date} of "${a.bill}"`, (d) => {
        const { latest, chain } = findBill(d, a.bill);
        const name = latest.note || latest.category;
        const until = new Date(date + "T00:00:00");
        let plan = null, occ = null;
        for (const r of chain) {
          const o = Finance.recurringOccurrences(r, until).find((x) => x.date === date);
          if (o) { plan = r; occ = o; }
        }
        if (!occ) {
          const far = new Date(until); far.setDate(far.getDate() + 400);
          const near = Finance.closestOccurrenceDate(chain.flatMap((r) => Finance.recurringOccurrences(r, far)), date);
          fail(`"${name}" has no charge on ${date}${near ? `; the nearest is ${near}` : ""}.`);
        }
        const rec = structuredClone(plan);
        if (a.reset) Finance.resetOccurrence(rec, date);
        else {
          const ov = (plan.overrides || {})[date] || {};
          const foreign = !!(rec.currency && rec.currency !== currencyOf(d) && Finance.occurrenceFx(rec, date, ov));
          if (!foreign && a.rate != null) fail(`"${name}" is billed in ${currencyOf(d)}; it takes no rate.`);
          const rate = foreign ? (a.rate != null ? +a.rate : occ.rate) : undefined;
          if (foreign && !(rate > 0)) fail(`Give a rate for ${rec.currency} on ${date}.`);
          Finance.setOccurrence(rec, date, {
            amount: a.amount != null ? Math.round(+a.amount * 100) / 100 : (foreign ? occ.fxAmount : occ.amount),
            note: a.note != null ? String(a.note).trim() : (occ.note || ""),
            skip: a.skip != null ? !!a.skip : !!ov.skip,
            rate,
          });
        }
        const clean = cleanItem(d, "recurringExpenses", rec);
        replaceItem(d, "recurringExpenses", clean);
        const now = Finance.recurringOccurrences(clean, until).find((x) => x.date === date);
        const fx = now.currency ? ` (${now.fxAmount} ${now.currency} at ${now.rate})` : "";
        const state = now.paused ? "paused (the bill's pause covers it)" : now.skipped ? "skipped" : money(d, now.amount) + fx;
        return { text: `"${name}" on ${date}: ${state}${now.note ? " — " + now.note : ""}${now.overridden ? "" : " (the bill's own terms)"}.`, touched: [["recurringExpenses", plan.id]] };
      });
    },
  },
  {
    name: "lifelog_pause_recurring",
    description: "Pause a recurring bill (no charges from `from` to `to`; leave `to` out to pause until resumed), resume one that's paused today, or remove a pause by its start date.",
    input: {
      bill: S.str("The bill's id or name"), from: S.date("Pause from, default today"), to: S.date("Last paused day, optional"),
      resume: S.bool("End the pause in force today; charges pick up from tomorrow"), remove: S.date("Remove the pause that starts on this date"),
    },
    required: ["bill"],
    async run(a) {
      const from = requireDate(a.from, "from"), to = requireDate(a.to, "to"), remove = requireDate(a.remove, "remove");
      if ([a.resume, remove, from || to].filter(Boolean).length > 1) fail("Pause, resume or remove: one at a time.");
      if (to && to < (from || today())) fail("A pause can't end before it starts.");
      return change(`pause "${a.bill}"`, (d) => {
        const { latest } = findBill(d, a.bill);
        const name = latest.note || latest.category;
        const rec = structuredClone(latest);
        let text;
        if (a.resume) {
          if (!Finance.resumeOn(rec, today())) fail(`"${name}" isn't paused today.`);
          text = `Resumed "${name}"; its charges pick up from tomorrow.`;
        } else if (remove) {
          const i = (rec.pauses || []).findIndex((p) => p.from === remove);
          if (i < 0) fail(`"${name}" has no pause starting ${remove}. Its pauses: ${(rec.pauses || []).map((p) => p.from + (p.to ? " to " + p.to : " on")).join(", ") || "none"}.`);
          Finance.setPause(rec, i, null);
          text = `Removed the pause from ${remove} on "${name}"; those charges are back.`;
        } else {
          const start = from || today();
          Finance.setPause(rec, null, to ? { from: start, to } : { from: start });
          text = to ? `Paused "${name}" from ${start} to ${to}.` : `Paused "${name}" from ${start} until resumed.`;
        }
        replaceItem(d, "recurringExpenses", cleanItem(d, "recurringExpenses", rec));
        return { text, touched: [["recurringExpenses", latest.id]] };
      });
    },
  },
  {
    name: "lifelog_update_board",
    description: "Rename a drawing board, file it under a note category, set its tags, or star it. keep files Home's scratch board as an ordinary board, as Home's Save to Notebook does. Its drawing isn't touched.",
    input: { board: S.str("Its id or name"), name: S.str("New name"), category: S.str("A note category; empty for none"), tags: TAGS_ARG, fav: S.bool("Starred"), keep: S.bool("Home's scratch board only: file it in the Boards list (Home starts a blank one)") },
    required: ["board"],
    async run(a) {
      if (a.name == null && a.category == null && a.tags == null && a.fav == null && !a.keep) fail("Nothing to change: give name, category, tags, fav or keep.");
      if (a.name != null && !String(a.name).trim()) fail("A board needs a name.");
      const d = a.category ? await readData() : null;
      const category = a.category ? nameIn(d, "noteCategories", a.category, "note category") : "";
      return change(`edit board "${a.board}"`, (doc) => {
        const b = findBoard((doc.boards || []).map(Boards.sanitizeBoard), a.board);
        const next = { ...(doc.boards.find((x) => x.id === b.id)) };
        if (a.name != null) next.name = String(a.name).trim();
        if (a.category != null) { if (category) next.category = category; else delete next.category; }
        if (a.fav != null) { if (a.fav) next.fav = true; else delete next.fav; }
        if (a.tags != null) Tags.setOn(next, tagsArg(a.tags));
        if (a.keep) {
          if (!next.scratch) fail(`"${b.name}" is already in the Boards list; keep is for Home's scratch board.`);
          delete next.scratch;
        }
        replaceItem(doc, "boards", Boards.sanitizeBoard(next));
        return { text: `Updated the board ${b.id}: "${next.name}"${next.category ? " [" + next.category + "]" : ""}${tagsText(next.tags)}${next.fav ? " ★" : ""}.`, touched: [["boards", b.id]] };
      }, { file: "boards" });
    },
  },
  {
    name: "lifelog_link_board_text",
    description: "Link a text on a drawing board to a note or another board, as the board's Link to… does: the text gets a link icon that opens it. Give to_note or to_board, or remove: true to take the link off. The text is matched by its words.",
    input: { board: S.str("The board's id or name"), text: S.str("Words of the text on the board"), to_note: S.str("A note's id or title"), to_board: S.str("Another board's id or name"), remove: S.bool("Take the link off") },
    required: ["board", "text"],
    async run(a) {
      if (!a.remove && !a.to_note && !a.to_board) fail("Give to_note, to_board, or remove: true.");
      const d = a.to_note ? await readData() : null;
      const note = a.to_note ? findItem(d, "notes", a.to_note) : null;
      return change(`link board text "${a.text}"`, (doc) => {
        const all = (doc.boards || []).map(Boards.sanitizeBoard);
        const b = findBoard(all, a.board);
        const target = a.to_board ? findBoard(all, a.to_board) : null;
        if (target && target.id === b.id) fail("A board can't link to itself.");
        const q = lower(a.text);
        const raw = doc.boards.find((x) => x.id === b.id);
        const hits = (raw.elements || []).filter((e) => e.t === "text" && lower(e.text).includes(q));
        if (!hits.length) fail(`No text on "${b.name}" has "${a.text}" (lifelog_boards with board shows its text).`);
        if (hits.length > 1 && !hits.some((e) => lower(e.text) === q)) fail(`${hits.length} texts on "${b.name}" have "${a.text}": ${hits.map((e) => '"' + cut(e.text, 40) + '"').join(", ")}. Give more of the words.`);
        const e = hits.find((x) => lower(x.text) === q) || hits[0];
        const next = { ...raw, elements: raw.elements.map((x) => {
          if (x !== e) return x;
          const out = { ...x };
          if (a.remove) delete out.ln; else out.ln = note ? "note:" + note.id : "board:" + target.id;
          return out;
        }) };
        replaceItem(doc, "boards", Boards.sanitizeBoard({ ...next, updatedAt: nowIso() }));
        const what = a.remove ? "Took the link off" : `Linked`;
        return { text: `${what} "${cut(e.text, 60)}" on "${b.name}"${a.remove ? "" : " to " + (note ? `the note "${cut(Notes.linkTitle(note) || note.text, 60)}"` : `the board "${target.name}"`)}.`, touched: [["boards", b.id]] };
      }, { file: "boards" });
    },
  },
  {
    name: "lifelog_add_to_board",
    description: "Put something live on a drawing board, as its Card, Player and Home panel tools do: a card of a note, quote or tasks list (note), or of one task in a list (note + task); a YouTube, Spotify or SoundCloud player (player_url; nothing loads from the site until it's tapped); or one of Home's panels (panel). It goes to the right of what's drawn.",
    input: {
      board: S.str("The board's id or name"), note: S.str("A note, quote or tasks list: id or title"), task: S.str("With note: one task in that list, by id or words"),
      player_url: S.str("A YouTube, Spotify or SoundCloud link"),
      panel: S.str("A Home panel", { enum: ["progress", "upcoming", "scratchpad", "pinned", "ledger", "invest", "calendar", "pick", "year"] }),
    },
    required: ["board"],
    async run(a) {
      const given = [a.note, a.player_url, a.panel].filter(Boolean).length;
      if (given !== 1) fail("Give one of note, player_url or panel.");
      const d = a.note ? await readData() : null;
      const n = a.note ? findItem(d, "notes", a.note) : null;
      let item = null;
      if (a.task) {
        if (!n || n.kind !== "list") fail("task needs note to be a tasks list.");
        const q = lower(a.task);
        item = (n.items || []).find((i) => i.id === a.task) || (n.items || []).find((i) => lower(i.text) === q) || (n.items || []).find((i) => lower(i.text).includes(q));
        if (!item) fail(`No task in "${n.text}" matches "${a.task}".`);
      }
      if (a.player_url && !Boards.playerOf(a.player_url)) fail("That isn't a YouTube, Spotify or SoundCloud link.");
      return change("add to board", (doc) => {
        const all = (doc.boards || []).map(Boards.sanitizeBoard);
        const b = findBoard(all, a.board);
        const raw = doc.boards.find((x) => x.id === b.id);
        const box = Boards.boundsOf((raw.elements || []).filter((e) => e && e.t)) || { x: 0, y: 0, w: 0, h: 0 };
        const p = a.player_url ? Boards.playerOf(a.player_url) : null;
        const size = n ? (item ? [260, 110] : n.kind === "quote" ? [260, 150] : n.kind === "list" ? [260, Math.min(420, 90 + 30 * (n.items || []).length)] : [280, 220])
          : p ? (p.site === "YouTube" ? [360, Math.round(360 / p.ratio) + 32] : p.site === "Spotify" ? [340, p.tall ? 384 : 184] : [360, 200])
          : a.panel === "calendar" ? [560, 520] : [380, 340];
        const e = { id: L.uid(), t: n ? "card" : p ? "embed" : "panel", x: Math.round(box.x + box.w + (box.w ? 40 : 0)), y: Math.round(box.y), w: size[0], h: size[1] };
        if (n) { e.ref = n.id; if (item) e.item = item.id; }
        if (p) e.url = a.player_url;
        if (a.panel) e.kind = a.panel;
        const clean = Boards.cleanLive(e);
        replaceItem(doc, "boards", Boards.sanitizeBoard({ ...raw, elements: [...(raw.elements || []), clean], updatedAt: nowIso() }));
        const what = n ? `a card of ${item ? `the task "${cut(item.text, 60)}"` : `"${cut(Notes.linkTitle(n) || n.text, 60)}"`}` : p ? `a ${p.site} player` : `Home's ${(Home.SECTIONS.find(([id]) => id === a.panel) || [])[1]} panel`;
        return { text: `Put ${what} on "${b.name}". id ${clean.id}`, touched: [["boards", b.id]] };
      }, { file: "boards" });
    },
  },
  {
    name: "lifelog_new_board",
    description: "Make a new, empty drawing board in Notes → Boards. Draw on it with lifelog_draw_on_board.",
    input: { name: S.str("Its name; left out, \"Board n\" as the app names one"), category: S.str("A note category"), tags: TAGS_ARG },
    async run(a) {
      const d = a.category ? await readData() : null;
      const category = a.category ? nameIn(d, "noteCategories", a.category, "note category") : "";
      return change(`new board "${a.name || ""}"`, (doc) => {
        const listed = (doc.boards || []).filter((b) => !b.scratch);
        const now = changeNow || nowIso();
        const b = Boards.sanitizeBoard({ id: L.uid(), name: String(a.name || "").trim() || `Board ${listed.length + 1}`, createdAt: now, updatedAt: now, elements: [] });
        if (category) b.category = category;
        if (a.tags) Tags.setOn(b, tagsArg(a.tags));
        replaceItem(doc, "boards", Boards.sanitizeBoard(b));
        return { text: `Made the board "${b.name}" (${b.id}).`, touched: [["boards", b.id]] };
      }, { file: "boards" });
    },
  },
  {
    name: "lifelog_board_elements",
    description: "Everything on one drawing board, an element a line: what it is (rectangle, ellipse, line, arrow, text, pen stroke, picture, card, player, Home panel), its id, where it is (x,y and size, or a line's two ends and what they're stuck to; y grows downward), its colour, width or text size, fill, arrowheads, dashes, and whether it's locked, grouped or linked. The ids are what lifelog_edit_board_elements and lifelog_delete_board_elements take. Pen strokes are only located, not described; lifelog_board_images sends the pictures.",
    readOnly: true,
    input: { board: S.str("The board's id or name"), kind: S.str("Only this kind", { enum: ["rect", "ellipse", "line", "arrow", "text", "pen", "img", "card", "embed", "panel"] }) },
    required: ["board"],
    async run(a) {
      const b = findBoard(await readBoards(), a.board);
      const notes = (await readData()).notes || [];
      const els = (b.elements || []).filter((e) => !a.kind || e.t === a.kind);
      const box = Boards.boundsOf(b.elements || []);
      return [`"${b.name}" (${b.id}): ${els.length} element${els.length === 1 ? "" : "s"}${a.kind ? " of that kind" : ""}${box ? `; the drawing spans ${Math.round(box.x)},${Math.round(box.y)} to ${Math.round(box.x + box.w)},${Math.round(box.y + box.h)}` : ""}. Later ones are drawn on top.`,
        ...els.map((e) => describeElement(e, notes))].join("\n");
    },
  },
  {
    name: "lifelog_draw_on_board",
    description: "Draw rectangles, ellipses, lines, arrows and text on a drawing board, as its tools do, in the app's hand-drawn look. Coordinates are the board's own (y grows downward; lifelog_board_elements shows where things are); leave x/y out and each item goes to the right of what's drawn. An arrow or line can stick to shapes with from/to (an element id, or the key of an item drawn in the same call), so a diagram of boxes and arrows is one call: e.g. [{kind:\"rect\",key:\"a\",label:\"Idea\"},{kind:\"rect\",key:\"b\",label:\"Plan\"},{kind:\"arrow\",from:\"a\",to:\"b\"}]. A rectangle or ellipse with label gets its words written in its middle.",
    input: {
      board: S.str("The board's id or name"),
      items: { type: "array", description: "What to draw, in order (later ones on top)", items: {
          type: "object",
          properties: {
            kind: S.str("What to draw", { enum: ["rect", "ellipse", "line", "arrow", "text"] }),
            key: S.str("A name for it within this call, so a later item's from/to can point at it"),
            x: S.num("Left (or a line's start x); left out, it's placed to the right of what's drawn"), y: S.num("Top (or a line's start y)"),
            w: S.num("Width, for rect/ellipse"), h: S.num("Height, for rect/ellipse"),
            x2: S.num("A line's end x"), y2: S.num("A line's end y"),
            from: S.str("line/arrow: start stuck to this element (an id, or a key from this call); it follows when that moves"),
            to: S.str("line/arrow: end stuck to this element (an id or key)"),
            text: S.str("text: the words (new lines with \\n)"),
            label: S.str("rect/ellipse: words written in its middle (a text grouped with it)"),
            color: S.str("ink (the default), red, blue, green, orange, purple, or #rrggbb"),
            width: S.str("thin, medium (default) or bold; for text the size: small, medium or large"),
            fill: S.bool("rect/ellipse: filled (hatched, as the Fill button draws)"),
            heads: S.str("line/arrow: arrowheads", { enum: ["none", "end", "both"] }),
            dashed: S.bool("line/arrow: a dashed line"),
          },
          required: ["kind"],
        } },
    },
    required: ["board", "items"],
    async run(a) {
      const items = Array.isArray(a.items) ? a.items : [];
      if (!items.length) fail("Give items to draw.");
      if (items.length > 200) fail("At most 200 items in one call.");
      return change(`draw on board "${a.board}"`, (doc) => {
        const all = (doc.boards || []).map(Boards.sanitizeBoard);
        const b = findBoard(all, a.board);
        const raw = doc.boards.find((x) => x.id === b.id);
        const els = (raw.elements || []).slice();
        const box = Boards.boundsOf(els.filter((e) => e && e.t));
        // Unplaced items go in a row to the right of the drawing.
        let nextX = box ? Math.round(box.x + box.w + 60) : 0;
        const rowY = box ? Math.round(box.y) : 0;
        const keys = new Map();
        const byRef = (ref) => {
          const k = String(ref);
          const e = keys.has(k) ? keys.get(k) : els.find((x) => x.id === k);
          if (!e) fail(`from/to "${k}" is no element on "${b.name}" and no key drawn before it in this call.`);
          if (e.t === "line" || e.t === "arrow" || e.t === "pen") fail(`A line can't stick to a ${SHAPE_NAMES[e.t]} (${k}); only to shapes, text, pictures, cards, players and panels.`);
          return e;
        };
        const num = (v, name, i) => { if (v == null) return null; if (!Number.isFinite(+v)) fail(`items[${i}].${name} isn't a number.`); return Math.round(+v); };
        const made = [];
        items.forEach((it, i) => {
          const kind = it && it.kind;
          if (!["rect", "ellipse", "line", "arrow", "text"].includes(kind)) fail(`items[${i}].kind must be rect, ellipse, line, arrow or text.`);
          const isLine = kind === "line" || kind === "arrow";
          if (!isLine && (it.from || it.to || it.heads || it.dashed != null || it.x2 != null || it.y2 != null)) fail(`items[${i}]: from, to, heads, dashed, x2 and y2 are for lines and arrows.`);
          if (kind !== "text" && it.text != null) fail(`items[${i}]: text is for kind text; a shape's words go in label.`);
          if (kind === "text" && !String(it.text || "").trim()) fail(`items[${i}]: a text needs text.`);
          if ((kind === "line" || kind === "text") && it.label) fail(`items[${i}]: label is for rect and ellipse.`);
          if (it.fill && kind !== "rect" && kind !== "ellipse") fail(`items[${i}]: fill is for rect and ellipse.`);
          if (it.heads != null && !HEADS.includes(it.heads)) fail(`items[${i}].heads must be none, end or both.`);
          const e = { id: L.uid(), t: kind, c: boardColor(it.color) || "ink", sw: boardWidth(it.width, kind === "text") || 4 };
          if (kind !== "text") e.seed = Math.floor(Math.random() * 2 ** 31);
          let x = num(it.x, "x", i), y = num(it.y, "y", i);
          if (kind === "rect" || kind === "ellipse") {
            const w = num(it.w, "w", i), h = num(it.h, "h", i);
            const lw = it.label ? Math.max(...String(it.label).split("\n").map((l) => l.length)) * 26 * 0.56 + 40 : 0;
            e.w = Math.max(8, w != null ? w : Math.max(160, Math.round(lw))); e.h = Math.max(8, h != null ? h : 100);
            if (x == null) { x = nextX; nextX += e.w + 60; }
            e.x = x; e.y = y != null ? y : rowY;
            if (it.fill) e.f = true;
          } else if (kind === "text") {
            e.text = String(it.text).replace(/\\n/g, "\n");
            const size = BOARD_TEXT_PX[e.sw];
            const lines = e.text.split("\n");
            if (x == null) { x = nextX; nextX += Math.round(Math.max(...lines.map((l) => l.length)) * size * 0.56) + 60; }
            e.x = x; e.y = y != null ? y : rowY + size;
          } else {
            const from = it.from != null ? byRef(it.from) : null, to = it.to != null ? byRef(it.to) : null;
            let x2 = num(it.x2, "x2", i), y2 = num(it.y2, "y2", i);
            const start = from ? centreOf(from) : x != null && y != null ? [x, y] : null;
            const end = to ? centreOf(to) : x2 != null && y2 != null ? [x2, y2] : null;
            const s0 = start || (end ? [end[0] - 160, end[1]] : [nextX, rowY + 50]);
            const e0 = end || [s0[0] + 160, s0[1]];
            if (!start && !end) nextX += 220;
            if (from) e.b1 = facingSide(from, e0);
            if (to) e.b2 = facingSide(to, s0);
            const p1 = from ? Boards.bindPoint(from, e.b1) : s0, p2 = to ? Boards.bindPoint(to, e.b2) : e0;
            [e.x, e.y, e.x2, e.y2] = [p1[0], p1[1], p2[0], p2[1]].map(Math.round);
            const heads = it.heads || (kind === "arrow" ? "end" : "none");
            if (heads !== (kind === "arrow" ? "end" : "none")) e.ah = heads;
            if (it.dashed) e.ds = true;
          }
          els.push(e);
          made.push(e);
          if (it.label && (kind === "rect" || kind === "ellipse")) {
            const lines = String(it.label).replace(/\\n/g, "\n").split("\n");
            const sw = 4, size = BOARD_TEXT_PX[sw];
            const tw = Math.max(...lines.map((l) => l.length)) * size * 0.56;
            const t = { id: L.uid(), t: "text", c: e.c, sw, text: lines.join("\n"),
              x: Math.round(e.x + e.w / 2 - tw / 2), y: Math.round(e.y + e.h / 2 - (lines.length * size * 1.25) / 2 + size * 0.85) };
            e.gp = t.gp = L.uid();
            els.push(t);
          }
          if (it.key != null) {
            if (keys.has(String(it.key))) fail(`The key "${it.key}" is used twice.`);
            keys.set(String(it.key), e);
          }
        });
        const next = Boards.sanitizeBoard({ ...raw, elements: Boards.followBindings(els), updatedAt: nowIso() });
        if (next.elements.length !== els.length) fail("Something drawn didn't come out right; nothing was drawn.");
        replaceItem(doc, "boards", next);
        const what = made.map((e) => `${SHAPE_NAMES[e.t]}${e.t === "text" ? ` "${cut(e.text, 30)}"` : ""} ${e.id}`).join(", ");
        return { text: `Drew ${made.length} on "${b.name}": ${what}.`, touched: [["boards", b.id]] };
      }, { file: "boards" });
    },
  },
  {
    name: "lifelog_edit_board_elements",
    description: "Change elements on a drawing board, by their ids (lifelog_board_elements lists them): move them (by dx/dy, or to x/y), resize a shape, rewrite a text, or change colour, width/text size, fill, arrowheads, dashes or lock. A grouped element brings its whole group along, as a tap on it does in the app. Locked ones can only be unlocked. Lines stuck to what moved follow it.",
    input: {
      board: S.str("The board's id or name"),
      elements: { type: "array", items: { type: "string" }, description: "Element ids" },
      dx: S.num("Move right by"), dy: S.num("Move down by"), x: S.num("Move so its left edge is here (one element or group)"), y: S.num("Move so its top is here"),
      w: S.num("New width (one rect, ellipse, picture, card, player or panel)"), h: S.num("New height"),
      text: S.str("A text's new words"),
      color: S.str("ink, red, blue, green, orange, purple, or #rrggbb"), width: S.str("thin, medium or bold; for text: small, medium or large"),
      fill: S.bool("rect/ellipse: filled"), heads: S.str("line/arrow: arrowheads", { enum: ["none", "end", "both"] }), dashed: S.bool("line/arrow: dashed"),
      locked: S.bool("Lock (can't be moved, changed or deleted in the app) or unlock"),
    },
    required: ["board", "elements"],
    async run(a) {
      const styleKeys = ["color", "width", "fill", "heads", "dashed", "text"];
      if (![...styleKeys, "dx", "dy", "x", "y", "w", "h", "locked"].some((k) => a[k] != null)) fail("Nothing to change.");
      if ((a.x != null || a.y != null) && (a.dx != null || a.dy != null)) fail("Give dx/dy or x/y, not both.");
      if (a.heads != null && !HEADS.includes(a.heads)) fail("heads must be none, end or both.");
      return change(`edit board elements on "${a.board}"`, (doc) => {
        const all = (doc.boards || []).map(Boards.sanitizeBoard);
        const b = findBoard(all, a.board);
        const raw = Boards.sanitizeBoard(doc.boards.find((x) => x.id === b.id));
        const ids = boardElementsById(raw, a.elements, b);
        const picked = raw.elements.filter((e) => ids.has(e.id));
        const stillLocked = picked.filter((e) => e.lk && a.locked !== false);
        if (stillLocked.length && (styleKeys.some((k) => a[k] != null) || ["dx", "dy", "x", "y", "w", "h"].some((k) => a[k] != null)))
          fail(`${stillLocked.map((e) => e.id).join(", ")} ${stillLocked.length === 1 ? "is" : "are"} locked: unlock first (locked: false).`);
        let dx = a.dx != null ? +a.dx : 0, dy = a.dy != null ? +a.dy : 0;
        if (a.x != null || a.y != null) {
          const box = Boards.boundsOf(picked);
          if (a.x != null) dx = +a.x - box.x;
          if (a.y != null) dy = +a.y - box.y;
        }
        if (![dx, dy].every(Number.isFinite)) fail("dx, dy, x and y are numbers.");
        if ((a.w != null || a.h != null) && (picked.length !== 1 || !["rect", "ellipse", "img", "card", "embed", "panel"].includes(picked[0].t))) fail("w and h resize one rectangle, ellipse, picture, card, player or panel.");
        if (a.text != null && !picked.every((e) => e.t === "text")) fail("text is for text elements only.");
        if (a.text != null && !String(a.text).trim()) fail("A text needs words; delete it with lifelog_delete_board_elements.");
        const c = boardColor(a.color);
        const changes = [];
        const els = raw.elements.map((e) => {
          if (!ids.has(e.id)) return e;
          let out = { ...e };
          if (a.locked === true) out.lk = true; else if (a.locked === false) delete out.lk;
          if (dx || dy) out = Boards.moved(out, dx, dy);
          if (a.w != null) { out.w = Math.max(8, Math.round(+a.w)); }
          if (a.h != null) { out.h = Math.max(8, Math.round(+a.h)); }
          if (Boards.styleFor(e.t).color) {
            if (c) out.c = c;
            if (a.width != null) { out.sw = boardWidth(a.width, e.t === "text"); if (e.t === "text") delete out.fs; }
          }
          if (a.text != null) out.text = String(a.text).replace(/\\n/g, "\n");
          if (a.fill != null && (e.t === "rect" || e.t === "ellipse")) { if (a.fill) out.f = true; else { delete out.f; delete out.fc; } }
          if (e.t === "line" || e.t === "arrow") {
            if (a.heads != null) { if (a.heads === (e.t === "arrow" ? "end" : "none")) delete out.ah; else out.ah = a.heads; }
            if (a.dashed != null) { if (a.dashed) out.ds = true; else delete out.ds; }
            // A stuck end of a line that moved on its own comes loose.
            if ((dx || dy) && out.b1 && !ids.has(out.b1.id)) delete out.b1;
            if ((dx || dy) && out.b2 && !ids.has(out.b2.id)) delete out.b2;
          }
          changes.push(e.id);
          return out;
        });
        replaceItem(doc, "boards", Boards.sanitizeBoard({ ...raw, elements: Boards.followBindings(els), updatedAt: nowIso() }));
        const extra = changes.length > (a.elements || []).length ? ` (${changes.length - a.elements.length} more with their group)` : "";
        return { text: `Changed ${changes.length} element${changes.length === 1 ? "" : "s"} on "${b.name}"${extra}: ${changes.join(", ")}.`, touched: [["boards", b.id]] };
      }, { file: "boards" });
    },
  },
  {
    name: "lifelog_delete_board_elements",
    description: "Delete elements from a drawing board by their ids (lifelog_board_elements lists them). A grouped element takes its group with it, as in the app; locked ones are refused. Lines stuck to what's deleted stay, loose. Undoable with lifelog_undo.",
    destructive: true,
    input: { board: S.str("The board's id or name"), elements: { type: "array", items: { type: "string" }, description: "Element ids" } },
    required: ["board", "elements"],
    async run(a) {
      return change(`delete board elements on "${a.board}"`, (doc) => {
        const all = (doc.boards || []).map(Boards.sanitizeBoard);
        const b = findBoard(all, a.board);
        const raw = Boards.sanitizeBoard(doc.boards.find((x) => x.id === b.id));
        const ids = boardElementsById(raw, a.elements, b);
        const locked = raw.elements.filter((e) => ids.has(e.id) && e.lk);
        if (locked.length) fail(`${locked.map((e) => e.id).join(", ")} ${locked.length === 1 ? "is" : "are"} locked: unlock with lifelog_edit_board_elements (locked: false) first.`);
        const els = raw.elements.filter((e) => !ids.has(e.id)).map((e) => {
          if (!e.b1 && !e.b2) return e;
          const out = { ...e };
          if (out.b1 && ids.has(out.b1.id)) delete out.b1;
          if (out.b2 && ids.has(out.b2.id)) delete out.b2;
          return out;
        });
        replaceItem(doc, "boards", Boards.sanitizeBoard({ ...raw, elements: els, updatedAt: nowIso() }));
        return { text: `Deleted ${ids.size} element${ids.size === 1 ? "" : "s"} from "${b.name}": ${[...ids].join(", ")}.`, touched: [["boards", b.id]] };
      }, { file: "boards" });
    },
  },
  {
    name: "lifelog_delete_board",
    description: "Delete a drawing board. Undoable with lifelog_undo.",
    destructive: true,
    input: { board: S.str("Its id or name") },
    required: ["board"],
    async run(a) {
      return change(`delete board "${a.board}"`, (doc) => {
        const b = findBoard((doc.boards || []).map(Boards.sanitizeBoard), a.board);
        doc.boards = doc.boards.filter((x) => x.id !== b.id);
        return { text: `Deleted the board "${b.name}" (${b.id}).`, touched: [["boards", b.id]] };
      }, { file: "boards" });
    },
  },
  {
    name: "lifelog_watch_ticker",
    description: "Add a US stock or ETF to the Ledger's Investments watchlist, by its ticker (VOO, AAPL). Prices are in US dollars. A ticker already on it is refused.",
    input: { symbol: S.str("The ticker, e.g. VOO"), name: S.str("Its name, e.g. Vanguard S&P 500 ETF"), target: S.num("A target price in dollars"), above: S.bool("true: the target rings when it closes at or over the price (a price to sell at); left out: at or under it (a price to buy at)"), note: S.str("A note, e.g. why you're watching it") },
    required: ["symbol"],
    async run(a) {
      const symbol = Invest.cleanSymbol(a.symbol);
      if (!symbol) fail(`"${a.symbol}" isn't a ticker (letters, digits, dots and dashes, like VOO or BRK.B).`);
      if (a.target != null && !Invest.cleanPrice(a.target)) fail("A target is a price above zero.");
      return change(`watch ${symbol}`, (doc) => {
        const list = Invest.sanitizeDoc(doc).watchlist;
        if (list.some((w) => w.symbol === symbol)) fail(`${symbol} is already on the watchlist.`);
        const now = changeNow || nowIso();
        const w = Invest.sanitizeWatch({ id: L.uid(), symbol, name: a.name, target: a.target, targetAbove: a.above === true, note: a.note, createdAt: now, updatedAt: now });
        (doc.watchlist = doc.watchlist || []).push(w);
        return { text: `Added ${w.symbol}${w.name ? " (" + w.name + ")" : ""} to the watchlist${w.target ? ", target " + Invest.usd(w.target) + (w.targetAbove ? " or more" : "") : ""} (${w.id}).`, touched: [["watchlist", w.id]] };
      }, { file: "invest" });
    },
  },
  {
    name: "lifelog_update_ticker",
    description: "Change a watched ticker's target price (and which way it rings), note or name. An empty value (or target 0) clears it.",
    input: { ticker: S.str("Its symbol or id"), target: S.num("Target price in dollars; 0 clears it"), above: S.bool("true: the target rings at or over its price (to sell); false: at or under it (to buy)"), note: S.str("The note; empty clears it"), name: S.str("Its name") },
    required: ["ticker"],
    async run(a) {
      if (a.target == null && a.above == null && a.note == null && a.name == null) fail("Nothing to change: give target, above, note or name.");
      if (a.target != null && +a.target !== 0 && !Invest.cleanPrice(a.target)) fail("A target is a price above zero, or 0 to clear it.");
      return change(`edit ticker "${a.ticker}"`, (doc) => {
        const w = findWatch(Invest.sanitizeDoc(doc).watchlist, a.ticker);
        const next = { ...(doc.watchlist.find((x) => x.id === w.id)) };
        if (a.target != null) { if (+a.target) next.target = +a.target; else { delete next.target; delete next.targetAbove; } }
        if (a.above != null) { if (a.above === true) next.targetAbove = true; else delete next.targetAbove; }
        for (const k of ["note", "name"]) if (a[k] != null) { if (String(a[k]).trim()) next[k] = a[k]; else delete next[k]; }
        const clean = Invest.sanitizeWatch(next);
        replaceItem(doc, "watchlist", clean);
        return { text: `Updated ${clean.symbol}: ${clean.target ? "target " + Invest.usd(clean.target) + (clean.targetAbove ? " or more" : " or less") : "no target"}${clean.note ? ", note \"" + cut(clean.note, 80) + "\"" : ""}.`, touched: [["watchlist", w.id]] };
      }, { file: "invest" });
    },
  },
  {
    name: "lifelog_unwatch_ticker",
    description: "Take a ticker off the watchlist, with its pins. Undoable with lifelog_undo.",
    destructive: true,
    input: { ticker: S.str("Its symbol or id") },
    required: ["ticker"],
    async run(a) {
      return change(`unwatch "${a.ticker}"`, (doc) => {
        const w = findWatch(Invest.sanitizeDoc(doc).watchlist, a.ticker);
        const pins = (doc.pins || []).filter((p) => p.watch === w.id);
        doc.watchlist = doc.watchlist.filter((x) => x.id !== w.id);
        doc.pins = (doc.pins || []).filter((p) => p.watch !== w.id);
        return { text: `Took ${w.symbol} off the watchlist${pins.length ? " with its " + pins.length + " pin" + (pins.length === 1 ? "" : "s") : ""}.`, touched: [["watchlist", w.id], ...pins.map((p) => ["pins", p.id])] };
      }, { file: "invest" });
    },
  },
  {
    name: "lifelog_add_pin",
    description: "Pin a date on a watched ticker, to compare its price then with its other pins and now (when you bought, a dip, a piece of news). On a day the market was shut, the close before it counts.",
    input: { ticker: S.str("Its symbol or id"), date: S.date("The day"), label: S.str("What happened, e.g. Bought more") },
    required: ["ticker", "date"],
    async run(a) {
      requireDate(a.date, "date");
      if (a.date > today()) fail("A pin is a day that has already happened.");
      return change(`pin ${a.date} on "${a.ticker}"`, (doc) => {
        const w = findWatch(Invest.sanitizeDoc(doc).watchlist, a.ticker);
        const now = changeNow || nowIso();
        const p = Invest.sanitizePin({ id: L.uid(), watch: w.id, date: a.date, label: a.label, createdAt: now, updatedAt: now });
        (doc.pins = doc.pins || []).push(p);
        return { text: `Pinned ${p.date}${p.label ? " \"" + p.label + "\"" : ""} on ${w.symbol} (${p.id}).`, touched: [["pins", p.id]] };
      }, { file: "invest" });
    },
  },
  {
    name: "lifelog_update_pin",
    description: "Move a pin to another day or change its label (empty clears it).",
    input: { pin: S.str("The pin's id"), date: S.date("The day"), label: S.str("Its label") },
    required: ["pin"],
    async run(a) {
      if (a.date == null && a.label == null) fail("Nothing to change: give date or label.");
      if (a.date != null) { requireDate(a.date, "date"); if (a.date > today()) fail("A pin is a day that has already happened."); }
      return change(`edit pin ${a.pin}`, (doc) => {
        const p = (doc.pins || []).find((x) => x.id === a.pin);
        if (!p) fail(`No pin with the id "${a.pin}" (lifelog_watchlist lists them).`);
        const next = { ...p };
        if (a.date != null) next.date = a.date;
        if (a.label != null) { if (String(a.label).trim()) next.label = a.label; else delete next.label; }
        const clean = Invest.sanitizePin(next);
        replaceItem(doc, "pins", clean);
        return { text: `The pin is now ${clean.date}${clean.label ? " \"" + clean.label + "\"" : ""}.`, touched: [["pins", p.id]] };
      }, { file: "invest" });
    },
  },
  {
    name: "lifelog_delete_pin",
    description: "Delete a pin from a watched ticker. Undoable with lifelog_undo.",
    destructive: true,
    input: { pin: S.str("The pin's id") },
    required: ["pin"],
    async run(a) {
      return change(`delete pin ${a.pin}`, (doc) => {
        const p = (doc.pins || []).find((x) => x.id === a.pin);
        if (!p) fail(`No pin with the id "${a.pin}" (lifelog_watchlist lists them).`);
        doc.pins = doc.pins.filter((x) => x.id !== p.id);
        return { text: `Deleted the pin on ${p.date}${p.label ? " \"" + p.label + "\"" : ""}.`, touched: [["pins", p.id]] };
      }, { file: "invest" });
    },
  },
  {
    name: "lifelog_compare_pins",
    description: "The change in a watched ticker's price between any two of its pins, or a pin and the latest close (the Pins → Compare in the app), in % and dollars a share, and how long between. Needs a Tiingo key in the app.",
    readOnly: true,
    input: { from: S.str("A pin's id"), to: S.str("Another pin's id, or \"now\" for the latest close") },
    required: ["from", "to"],
    async run(a) {
      const doc = await readInvest();
      const pinOf = (id) => { const p = doc.pins.find((x) => x.id === id); if (!p) fail(`No pin with the id "${id}" (lifelog_watchlist lists them).`); return p; };
      const p1 = pinOf(a.from);
      const p2 = String(a.to).trim().toLowerCase() === "now" ? null : pinOf(a.to);
      if (p2 && p2.watch !== p1.watch) fail("Those pins are on different tickers.");
      const w = doc.watchlist.find((x) => x.id === p1.watch);
      const first = [p1.date, p2 ? p2.date : p1.date].sort()[0];
      const closes = await closesOf(await readData(), w.symbol, Finance.localDateStr(new Date(Date.parse(first + "T12:00:00Z") - 10 * 864e5)));
      if (closes === null) return "No prices: no Tiingo key in the app's Settings → Media lookups.";
      if (typeof closes === "string") return "No prices: " + closes;
      const last = closes.length ? closes[closes.length - 1][0] : null;
      if (!p2 && !last) return "No closes yet for " + w.symbol + ".";
      const c = Invest.compareDays(closes, p1.date, p2 ? p2.date : last);
      const name = (p, day) => (p ? `${p.label ? "\"" + p.label + "\" " : ""}(${p.date})` : `the latest close (${day})`);
      const [na, nb] = c.from === p1.date ? [name(p1), name(p2, last)] : [name(p2, last), name(p1)];
      if (c.change == null) return `${w.symbol}: no price for one of these days.`;
      return `${w.symbol} from ${na} at ${Invest.usd(c.fromPrice)} to ${nb} at ${Invest.usd(c.toPrice)}: ${Invest.pct(c.change)}, ${Invest.signedUsd(c.diff)} a share, over ${Invest.spanLabel(c.days)}.`;
    },
  },
  {
    name: "lifelog_add_buy",
    description: "Log a buy (or, with sell: true, a sale) of a watched ticker: the day, the shares (fractions are fine) and the price paid per share in US dollars, as they were that day (before any later split). Without a price, that day's close as it was is used (needs a Tiingo key in the app). An optional fee adds to a buy's cost and comes off a sale's money. The Holding in the app adds them up at average cost.",
    input: { ticker: S.str("Its symbol or id"), date: S.date("The day"), units: S.num("How many shares, e.g. 2.5"), price: S.num("Price per share in dollars; leave out for that day's close"), fee: S.num("The broker's fee in dollars, e.g. 1.5"), sell: S.bool("true for a sale"), note: S.str("A note, e.g. monthly autobuy") },
    required: ["ticker", "date", "units"],
    async run(a) {
      requireDate(a.date, "date");
      if (a.date > today()) fail("A buy is a day that has already happened.");
      if (!Invest.cleanUnits(a.units)) fail("Shares is a number above zero.");
      if (a.price != null && !Invest.cleanPrice(a.price)) fail("A price is a number above zero.");
      if (a.fee != null && Number.isNaN(Invest.cleanFee(a.fee))) fail("A fee is a number of dollars, zero or more.");
      let price = a.price;
      const doc0 = await readInvest();
      const w0 = findWatch(doc0.watchlist, a.ticker);
      const data0 = await readData();
      if (price == null) {
        const closes = await closesOf(data0, w0.symbol, dayBefore(a.date));
        if (closes === null) fail("Give the price: there's no Tiingo key in the app to look up that day's close.");
        if (typeof closes === "string") fail("Give the price: " + closes + ".");
        // The close as it was that day, not adjusted for later splits.
        price = Invest.priceOn(Invest.rawSeries(closes), a.date);
        if (price == null) fail(`No close for ${w0.symbol} on or before ${a.date}; give the price.`);
      }
      const events = await eventsSince(data0, w0.symbol, [...(w0.buys || []), { date: a.date }]);
      return change(`${a.sell ? "sell" : "buy"} ${a.units} of "${a.ticker}"`, (doc) => {
        const w = findWatch(Invest.sanitizeDoc(doc).watchlist, a.ticker);
        const raw = doc.watchlist.find((x) => x.id === w.id);
        const now = changeNow || nowIso();
        const b = Invest.sanitizeBuy({ id: L.uid(), date: a.date, units: a.units, price, fee: a.fee, sell: !!a.sell, note: a.note, createdAt: now, updatedAt: now });
        if (b.sell) {
          const held = Invest.holdingOf((raw.buys || []).filter((x) => x.date <= b.date), null, events).units;
          if (!(held > 0)) fail(`Nothing of ${w.symbol} held on ${b.date} to sell.`);
          if (b.fee && b.fee >= b.units * b.price) fail("The fee is more than the sale brought in.");
        }
        const next = Invest.sanitizeWatch({ ...raw, buys: [...(raw.buys || []), b], updatedAt: now });
        shortSaleFail(w.symbol, next.buys, events);
        replaceItem(doc, "watchlist", next);
        const h = Invest.holdingOf(next.buys, null, events);
        return { text: `${b.sell ? "Sold" : "Bought"} ${Invest.unitsText(b.units)} of ${w.symbol} on ${b.date} at ${Invest.usd(b.price)}${b.fee ? " with a " + Invest.usd(b.fee) + " fee" : ""} (${b.id}). Holding now ${Invest.unitsText(h.units)} at an average ${Invest.usd(h.avg)}.`, touched: [["watchlist", w.id]] };
      }, { file: "invest" });
    },
  },
  {
    name: "lifelog_update_buy",
    description: "Change a logged buy or sale: its day, shares, price, fee (0 clears it), whether it's a sale, or its note (empty clears it).",
    input: { buy: S.str("The buy's id (lifelog_watchlist with ticker lists them)"), date: S.date("The day"), units: S.num("Shares"), price: S.num("Price per share in dollars"), fee: S.num("The broker's fee in dollars; 0 for none"), sell: S.bool("true for a sale, false for a buy"), note: S.str("The note") },
    required: ["buy"],
    async run(a) {
      if (["date", "units", "price", "fee", "sell", "note"].every((k) => a[k] == null)) fail("Nothing to change: give date, units, price, fee, sell or note.");
      if (a.fee != null && Number.isNaN(Invest.cleanFee(a.fee))) fail("A fee is a number of dollars, zero or more.");
      const doc0 = await readInvest();
      const w0 = doc0.watchlist.find((w) => (w.buys || []).some((b) => b.id === a.buy));
      const events = w0 ? await eventsSince(await readData(), w0.symbol, [...w0.buys, ...(a.date ? [{ date: a.date }] : [])]) : [];
      if (a.date != null) { requireDate(a.date, "date"); if (a.date > today()) fail("A buy is a day that has already happened."); }
      if (a.units != null && !Invest.cleanUnits(a.units)) fail("Shares is a number above zero.");
      if (a.price != null && !Invest.cleanPrice(a.price)) fail("A price is a number above zero.");
      return change(`edit buy ${a.buy}`, (doc) => {
        const raw = (doc.watchlist || []).find((w) => (w.buys || []).some((b) => b.id === a.buy));
        if (!raw) fail(`No buy with the id "${a.buy}" (lifelog_watchlist with ticker lists them).`);
        const now = changeNow || nowIso();
        const buys = raw.buys.map((b) => {
          if (b.id !== a.buy) return b;
          const nb = { ...b, updatedAt: now };
          for (const k of ["date", "units", "price"]) if (a[k] != null) nb[k] = a[k];
          if (a.fee != null) { if (Invest.cleanFee(a.fee)) nb.fee = a.fee; else delete nb.fee; }
          if (a.sell != null) { if (a.sell) nb.sell = true; else delete nb.sell; }
          if (a.note != null) { if (String(a.note).trim()) nb.note = a.note; else delete nb.note; }
          return nb;
        });
        const next = Invest.sanitizeWatch({ ...raw, buys, updatedAt: now });
        shortSaleFail(next.symbol, next.buys, events);
        replaceItem(doc, "watchlist", next);
        const b = next.buys.find((x) => x.id === a.buy);
        return { text: `The ${b.sell ? "sale" : "buy"} is now ${Invest.unitsText(b.units)} of ${next.symbol} on ${b.date} at ${Invest.usd(b.price)}.`, touched: [["watchlist", raw.id]] };
      }, { file: "invest" });
    },
  },
  {
    name: "lifelog_delete_buy",
    description: "Delete a logged buy or sale. Undoable with lifelog_undo.",
    destructive: true,
    input: { buy: S.str("The buy's id") },
    required: ["buy"],
    async run(a) {
      const doc0 = await readInvest();
      const w0 = doc0.watchlist.find((w) => (w.buys || []).some((b) => b.id === a.buy));
      const events = w0 ? await eventsSince(await readData(), w0.symbol, w0.buys) : [];
      return change(`delete buy ${a.buy}`, (doc) => {
        const raw = (doc.watchlist || []).find((w) => (w.buys || []).some((b) => b.id === a.buy));
        if (!raw) fail(`No buy with the id "${a.buy}" (lifelog_watchlist with ticker lists them).`);
        const gone = raw.buys.find((b) => b.id === a.buy);
        const next = Invest.sanitizeWatch({ ...raw, buys: raw.buys.filter((b) => b.id !== a.buy), updatedAt: changeNow || nowIso() });
        shortSaleFail(next.symbol, next.buys, events);
        replaceItem(doc, "watchlist", next);
        return { text: `Deleted the ${gone.sell ? "sale" : "buy"} of ${Invest.unitsText(gone.units)} of ${next.symbol} on ${gone.date}.`, touched: [["watchlist", raw.id]] };
      }, { file: "invest" });
    },
  },
  {
    name: "lifelog_add_habit",
    description: "Start a habit: something to do (daily, or on some weekdays, optionally several times a day), a goal over a week, month or year (\"workout 3 times a week\"), a timed one in minutes (\"an hour on the project a day\"), or something to keep away from (avoid, with a daily limit of slips).",
    input: {
      name: S.str("What the habit is"),
      days: { type: "array", items: { type: "string" }, description: "Weekdays it's due, e.g. [\"mon\",\"wed\",\"fri\"]; leave out for every day" },
      target: S.int("How much counts as done in the period, default 1: times, or minutes with unit minutes"),
      period: S.str("day (default), week, month or year: what the target is counted over. A goal over a week or longer is on any days, so leave days out"),
      unit: S.str("times (default) or minutes"),
      avoid: S.bool("Something to keep away from; its marks count slips"),
      limit: S.int("With avoid: slips a day that still count as kept, default 0"),
      color: S.str("#rrggbb, optional"), start_date: S.date("When it starts counting, default today"),
    },
    required: ["name"],
    async run(a) {
      const name = String(a.name).trim();
      if (!name) fail("A habit needs a name.");
      const WEEK = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"];
      const days = (a.days || []).map((x) => {
        const n = /^\d$/.test(String(x)) ? +x : WEEK.indexOf(lower(x).slice(0, 3));
        if (!(n >= 0 && n <= 6)) fail(`"${x}" isn't a weekday (mon, tue, ...).`);
        return n;
      });
      if (a.color && !/^#[0-9a-f]{6}$/i.test(a.color)) fail("color is #rrggbb.");
      const start = requireDate(a.start_date, "start_date") || today();
      return change(`habit "${name}"`, (d) => {
        if ((d.habits || []).some((h) => !h.archivedAt && lower(h.name) === lower(name))) fail(`There's already a habit called "${name}".`);
        const item = { name, startedAt: start, order: Math.max(-1, ...(d.habits || []).map((h) => +h.order || 0)) + 1 };
        if (days.length && days.length < 7) item.cadence = { days };
        if (a.color) item.color = a.color.toLowerCase();
        if (a.avoid) Object.assign(item, { avoid: true, limit: +a.limit || 0 });
        else {
          if (a.target) item.target = a.target;
          const period = lower(a.period || "day");
          if (!["day", "week", "month", "year"].includes(period)) fail(`period is day, week, month or year, not "${a.period}".`);
          if (period !== "day") { item.period = period; delete item.cadence; }
          const unit = lower(a.unit || "times");
          if (!["times", "minutes", "min"].includes(unit)) fail(`unit is times or minutes, not "${a.unit}".`);
          if (unit !== "times") item.unit = "min";
        }
        const h = addItem(d, "habits", item);
        return { text: `Started the habit "${h.name}" (${h.avoid ? `${Habits.cadenceLabel(h)}, avoiding, at most ${h.limit} a day` : Habits.goalLabel(h)}) from ${h.startedAt}. id ${h.id}`, touched: [["habits", h.id]] };
      });
    },
  },
  {
    name: "lifelog_add_recurring",
    description: "Add a recurring bill (rent, a subscription...). It charges from start_date every week, month or year, and its charges count in spending like the Ledger's. To change a bill's price from some date, use lifelog_update_item on the old one's endDate and add the new one.",
    input: {
      amount: S.num("What each charge costs"), category: S.str("An expense category from lifelog_overview"),
      subcategory: S.str("One of that category's subcategories, optional"),
      interval: S.str("How often, default monthly", { enum: ["weekly", "monthly", "yearly"] }),
      start_date: S.date("The first charge, default today"), end_date: S.date("The last day it charges, optional"),
      note: S.str("What it is, e.g. Netflix"), project: S.str("A project, optional"),
      charge_day: S.int("Monthly or yearly: the day of the month it charges, if not the start date's"),
      charge_weekday: S.int("Weekly: 0 Sunday to 6 Saturday, if not the start date's"),
      charge_month: S.int("Yearly: 1-12, with charge_day, if not the start date's"),
      currency: S.str("Three-letter code if billed in another currency"), rate: S.num("Home currency per 1 unit of `currency`"),
    },
    required: ["amount", "category"],
    async run(a) {
      const paid = +a.amount;
      if (!(paid > 0)) fail("amount must be more than 0.");
      const start = requireDate(a.start_date, "start_date") || today();
      const end = requireDate(a.end_date, "end_date");
      if (end && end < start) fail("end_date is before start_date.");
      const interval = a.interval || "monthly";
      if (!["weekly", "monthly", "yearly"].includes(interval)) fail("interval is weekly, monthly or yearly.");
      return change(`recurring ${paid} ${a.category}`, (d) => {
        const code = String(a.currency || "").toUpperCase();
        const foreign = code && code !== currencyOf(d);
        if (foreign && !(+a.rate > 0)) fail(`Give a rate for ${code}: how many ${currencyOf(d)} one ${code} is.`);
        const item = { startDate: start, interval, amount: foreign ? Math.round(paid * a.rate * 100) / 100 : paid, category: a.category };
        if (a.subcategory) item.subcategory = a.subcategory;
        if (end) item.endDate = end;
        if (a.note) item.note = String(a.note).trim();
        if (a.project) item.project = a.project;
        if (foreign) Object.assign(item, { currency: code, fxAmount: paid, rate: +a.rate });
        if (a.charge_day != null) item.chargeDay = a.charge_day;
        if (a.charge_weekday != null) item.chargeWeekday = a.charge_weekday;
        if (a.charge_month != null) item.chargeMonth = a.charge_month;
        const r = addItem(d, "recurringExpenses", item);
        const next = nextCharge(r);
        return { text: `Added the recurring bill ${r.note || catLabel(r)}: ${money(d, r.amount)}${foreign ? ` (${paid} ${code})` : ""} ${r.interval} [${catLabel(r)}], from ${r.startDate}${next ? `, next ${next.date}` : ""}. id ${r.id}`, touched: [["recurringExpenses", r.id]] };
      });
    },
  },
  {
    name: "lifelog_add_category",
    description: "Add a category (timeline, expense or note) or a project, as the app's Add category does.",
    input: {
      kind: S.str("Which kind", { enum: Object.keys(NAME_LISTS) }), name: S.str("Its name"), color: S.str("#rrggbb, optional"),
      show_in_progress: S.bool("Timeline only: offer In progress (start) on its items, default true"),
      show_bought: S.bool("Timeline only: offer Bought on its items, default true"),
      show_author: S.bool("Timeline only: show an author on its items"),
    },
    required: ["kind", "name"],
    async run(a) {
      const spec = NAME_LISTS[a.kind] || fail("kind must be one of: " + Object.keys(NAME_LISTS).join(", "));
      const name = String(a.name).trim();
      if (!name) fail("A category needs a name.");
      if (a.color && !/^#[0-9a-f]{6}$/i.test(a.color)) fail("color is #rrggbb.");
      const shows = ["show_in_progress", "show_bought", "show_author"].filter((k) => typeof a[k] === "boolean");
      if (shows.length && a.kind !== "timeline") fail("The show_ switches are for a timeline category.");
      return change(`add ${spec.label} "${name}"`, (d) => {
        const list = d[spec.list] = d[spec.list] || [];
        if (list.some((c) => lower(c.name) === lower(name))) fail(`There's already a ${spec.label} called "${name}".`);
        const raw = { id: L.uid(), name, color: (a.color || CAT_PALETTE[list.length % CAT_PALETTE.length]).toLowerCase(), createdAt: changeNow, updatedAt: changeNow };
        if (a.show_in_progress === false) raw.showInProgress = false;
        if (a.show_bought === false) raw.showBought = false;
        if (typeof a.show_author === "boolean") raw.showAuthor = a.show_author;
        const cat = a.kind === "project" ? Finance.sanitizeProject(raw) : App.sanitizeCategory(raw);
        list.push(cat);
        return { text: `Added the ${spec.label} "${cat.name}" (${cat.color}).`, touched: [[spec.list, cat.id]] };
      });
    },
  },
  {
    name: "lifelog_merge_categories",
    description: "Merge one timeline category into another, as Edit category → Merge into… does in the app: its entries and backlog items move into the other, and it goes. An item already in the other under the same title (case, punctuation and ™ ignored; an entry also by year and month) is a duplicate: combine (default) keeps the one already there, fills in whatever it lacked from the other and removes the other; keep_both leaves both. Undoable with lifelog_undo.",
    destructive: true,
    input: {
      from: S.str("The category that goes"), into: S.str("The category its items move into"),
      duplicates: S.str("What to do with duplicates", { enum: ["combine", "keep_both"] }),
    },
    required: ["from", "into"],
    async run(a) {
      return change(`merge timeline category "${a.from}" into "${a.into}"`, (d) => {
        const from = nameIn(d, "categories", a.from, "timeline category");
        const into = nameIn(d, "categories", a.into, "timeline category");
        if (from === into) fail("from and into are the same category.");
        const done = Journal.mergeCategory(d, from, into, a.duplicates !== "keep_both");
        const n = done.moved.length;
        const dupText = !done.dups ? "" : a.duplicates === "keep_both"
          ? ` ${done.dups} duplicate${done.dups === 1 ? " was" : "s were"} kept as both copies.`
          : ` ${done.removed.length} duplicate${done.removed.length === 1 ? "" : "s"} combined into what was already there.`;
        return {
          text: `Merged "${from}" into "${into}": ${n} item${n === 1 ? "" : "s"} moved.${dupText}`,
          touched: [...(done.category ? [["categories", done.category.id]] : []), ...done.moved, ...done.removed, ...done.filled, ...done.settings.map((k) => ["settings", k])],
        };
      });
    },
  },
  {
    name: "lifelog_delete_category",
    description: "Delete a category or project, as the app does: a timeline or expense category's items move to Other; a note category's notes and boards are left uncategorised; a project's expenses stay, just no longer grouped. Undoable with lifelog_undo.",
    destructive: true,
    input: { kind: S.str("Which kind", { enum: Object.keys(NAME_LISTS) }), name: S.str("Its name") },
    required: ["kind", "name"],
    async run(a) {
      const spec = NAME_LISTS[a.kind] || fail("kind must be one of: " + Object.keys(NAME_LISTS).join(", "));
      const summary = `delete ${spec.label} "${a.name}"`;
      let from = null;
      const main = await commit("data", summary, (d) => {
        from = nameIn(d, spec.list, a.name, spec.label);
        const cat = d[spec.list].find((c) => c.name === from);
        const before = new Map(spec.uses.flatMap((k) => (d[k] || []).map((x) => [k + "\u0000" + x.id, JSON.stringify(x)])));
        const used = spec.uses.reduce((n, k) => n + (d[k] || []).filter((x) => (a.kind === "project" ? x.project : x.category) === from).length, 0);
        const touched = [[spec.list, cat.id]];
        let where = "";
        if (used && (a.kind === "timeline" || a.kind === "expense")) {
          if (from === "Other") fail(`Can't delete "Other" while ${used} item${used === 1 ? " uses" : "s use"} it.`);
          let other = d[spec.list].find((c) => c.name === "Other");
          if (!other) {
            other = { id: "other", name: "Other", color: "#7a8a99", updatedAt: changeNow };
            d[spec.list].push(other);
            touched.push([spec.list, other.id]);
          }
          if (a.kind === "timeline") Journal.renameCategory(d, from, "Other"); else Finance.renameFinanceCategory(d, from, "Other", true);
          where = ` ${used} item${used === 1 ? "" : "s"} moved to Other.`;
        } else if (used) {
          spec.rename(d, from, null);
          where = a.kind === "note" ? ` ${used} note${used === 1 ? " is" : "s are"} now uncategorised.` : ` ${used} expense${used === 1 ? "" : "s"} no longer grouped.`;
        }
        d[spec.list] = d[spec.list].filter((c) => c !== cat);
        const moved = spec.uses.flatMap((k) => (d[k] || []).filter((x) => before.get(k + "\u0000" + x.id) !== JSON.stringify(x)).map((x) => [k, x.id]));
        return { text: `Deleted the ${spec.label} "${from}".${where}`, touched: [...touched, ...moved] };
      });
      let text = main.text, items = main.items;
      if (a.kind === "note") {
        const boards = await commit("boards", summary, (doc) => {
          const hit = Boards.renameCategoryIn(doc.boards || [], from, null);
          return { text: hit.length ? ` ${hit.length} board${hit.length === 1 ? "" : "s"} too.` : "", touched: hit.map((b) => ["boards", b.id]) };
        });
        text += boards.text;
        items = items.concat(boards.items);
      }
      undoLog(cfg).push({ summary, at: main.at, items });
      return text;
    },
  },
  // Subcategories (0.288.0): tools of their own rather than a kind on the
  // category tools, so nothing an existing chat sends changes meaning.
  {
    name: "lifelog_add_subcategory",
    description: "Add a subcategory to an expense category (e.g. Games under Entertainment). An expense can then be filed under the category alone or one of its subcategories; the category's totals include them all.",
    input: { category: S.str("The expense category"), name: S.str("The subcategory's name") },
    required: ["category", "name"],
    async run(a) {
      const name = String(a.name).trim();
      if (!name) fail("A subcategory needs a name.");
      return change(`add subcategory "${name}" to "${a.category}"`, (d) => {
        const parent = nameIn(d, "financeCategories", a.category, "expense category");
        const cat = d.financeCategories.find((c) => c.name === parent);
        const subs = cat.subs || [];
        if (subs.some((x) => lower(x.name) === lower(name))) fail(`"${parent}" already has a subcategory called "${name}".`);
        cat.subs = [...subs, { id: L.uid(), name, createdAt: changeNow, updatedAt: changeNow }];
        return { text: `Added the subcategory "${name}" to "${parent}". It has: ${cat.subs.map((x) => x.name).join(", ")}.`, touched: [["financeCategories", cat.id]] };
      });
    },
  },
  {
    name: "lifelog_rename_subcategory",
    description: "Rename an expense category's subcategory. Every expense, recurring bill and one-off charge filed under it follows.",
    input: { category: S.str("The expense category"), name: S.str("The subcategory's current name"), new_name: S.str("The new name") },
    required: ["category", "name", "new_name"],
    async run(a) {
      const to = String(a.new_name).trim();
      if (!to) fail("new_name can't be empty.");
      return change(`rename subcategory "${a.name}" to "${to}"`, (d) => {
        const parent = nameIn(d, "financeCategories", a.category, "expense category");
        const cat = d.financeCategories.find((c) => c.name === parent);
        const from = subIn(d, parent, a.name);
        if (lower(to) !== lower(from) && cat.subs.some((x) => lower(x.name) === lower(to))) fail(`"${parent}" already has a subcategory called "${to}".`);
        cat.subs = cat.subs.map((x) => (x.name === from ? { ...x, name: to } : x));
        const moved = subMove(d, parent, from, to);
        return { text: `Renamed "${parent} › ${from}" to "${to}"; ${moved.length} item${moved.length === 1 ? "" : "s"} follow${moved.length === 1 ? "s" : ""}.`, touched: [["financeCategories", cat.id], ...moved] };
      });
    },
  },
  {
    name: "lifelog_delete_subcategory",
    description: "Delete an expense category's subcategory, as the app does: what was filed under it stays in the category, with no subcategory. Undoable with lifelog_undo.",
    destructive: true,
    input: { category: S.str("The expense category"), name: S.str("The subcategory") },
    required: ["category", "name"],
    async run(a) {
      return change(`delete subcategory "${a.name}" of "${a.category}"`, (d) => {
        const parent = nameIn(d, "financeCategories", a.category, "expense category");
        const cat = d.financeCategories.find((c) => c.name === parent);
        const from = subIn(d, parent, a.name);
        cat.subs = cat.subs.filter((x) => x.name !== from);
        if (!cat.subs.length) delete cat.subs;
        const moved = subMove(d, parent, from, null);
        return { text: `Deleted "${parent} › ${from}".${moved.length ? ` ${moved.length} item${moved.length === 1 ? " is" : "s are"} now just ${parent}.` : ""}`, touched: [["financeCategories", cat.id], ...moved] };
      });
    },
  },
  {
    name: "lifelog_batch",
    description: "Make several changes as one: each step is another changing tool and its arguments, run in order on the same data, saved together and undone together by one lifelog_undo. If any step is refused, nothing is saved. For re-filing or editing many items at once. Renaming or deleting a category, and undo, run on their own.",
    destructive: true,
    input: {
      steps: {
        type: "array", description: "Up to 100 steps, e.g. [{\"tool\": \"lifelog_update_item\", \"args\": {\"collection\": \"entries\", \"item\": \"Hades\", \"set\": {\"rating\": 5}}}]",
        items: { type: "object", properties: { tool: { type: "string" }, args: { type: "object" } }, required: ["tool"] },
      },
    },
    required: ["steps"],
    async run(a) {
      const steps = Array.isArray(a.steps) ? a.steps : fail("steps is a list of {tool, args}.");
      if (!steps.length || steps.length > 100) fail("Give 1 to 100 steps.");
      const gathered = [];
      batch = gathered;
      try {
        for (const [i, s] of steps.entries()) {
          const name = String((s && s.tool) || "");
          const tool = TOOLS.find((t) => t.name === name || t.name === "lifelog_" + name);
          const at = `Step ${i + 1} (${name || "no tool"})`;
          if (!tool) fail(`${at}: no such tool.`);
          if (tool.readOnly || tool.name === "lifelog_batch") fail(`${at}: only changing tools go in a batch.`);
          const args = (s && s.args) || {};
          const n = gathered.length;
          try {
            for (const k of tool.required || []) if (args[k] == null || args[k] === "") fail(`${k} is required.`);
            await tool.run(args);
          } catch (e) { if (e instanceof InputError) fail(`${at}: ${e.message}`); throw e; }
          if (gathered.length !== n + 1) fail(`${at}: can't be part of a batch; run it on its own.`);
          gathered[n].label = at;
        }
      } finally { batch = null; }
      const files = ["data", "boards", "invest"].filter((f) => gathered.some((g) => g.file === f));
      const summary = `${steps.length} change${steps.length === 1 ? "" : "s"}`;
      const run = (f, d) => {
        for (const g of gathered.filter((x) => x.file === f)) {
          try { g.apply(d); } catch (e) { if (e instanceof InputError) fail(`${g.label}: ${e.message}`); throw e; }
        }
      };
      // Across files, every step is tried first, so a refusal in the second
      // file can't leave the first one saved.
      if (files.length > 1) for (const f of files) run(f, (await storeOf(f).read()).data);
      const texts = [], items = [];
      let at = null;
      for (const f of files) {
        const done = await commit(f, summary, (d) => {
          const out = { text: "", touched: [] };
          for (const g of gathered.filter((x) => x.file === f)) {
            let r;
            try { r = g.apply(d); } catch (e) { if (e instanceof InputError) fail(`${g.label}: ${e.message}`); throw e; }
            out.text += (out.text ? "\n" : "") + r.text;
            out.touched.push(...r.touched);
          }
          const seen = new Set();
          out.touched = out.touched.filter(([c, id]) => !seen.has(c + "\u0000" + id) && seen.add(c + "\u0000" + id));
          out.text = `${summary}:\n` + out.text;
          return out;
        });
        texts.push(done.text);
        items.push(...done.items);
        at = at || done.at;
      }
      if (items.length) undoLog(cfg).push({ summary: "batch of " + summary, at, items });
      return texts.join("\n");
    },
  },
  {
    name: "lifelog_undo",
    description: "Undo the most recent change made through this bridge. Refuses if the item was edited elsewhere since, unless force is true.",
    destructive: true,
    input: { force: S.bool("Undo even if the item was changed since") },
    async run(a) {
      storeOf();
      const log = undoLog(cfg);
      const rec = log.peek();
      if (!rec) return "There's nothing to undo.";
      const files = [...new Set(rec.items.map((it) => it.file || "data"))];
      // A change to a file LifeLog no longer keeps (travel.json, 2026-11)
      // can't be put back; it leaves the log rather than block the ones under it.
      if (files.some((f) => f !== "data" && !SIBLINGS[f])) { log.drop(); return `Can't undo "${rec.summary}": LifeLog doesn't keep that any more. Taken off the undo list.`; }
      const check = (file, d) => {
        for (const it of rec.items.filter((x) => (x.file || "data") === file)) {
          const cur = snapshotOf(d, it.coll, it.id);
          if (cur && it.after && cur.updatedAt !== it.after && !a.force) {
            fail(`"${rec.summary}" was changed again since (${it.coll} ${it.id}); undoing would lose that. Pass force to undo anyway.`);
          }
        }
      };
      // A change that spanned both files is checked in both before either
      // is put back, so an undo never stops halfway.
      if (files.length > 1) for (const f of files) check(f, (await storeOf(f).read()).data);
      for (const f of files) {
        await commit(f, `undo ${rec.summary}`, (d) => {
          check(f, d);
          for (const it of rec.items.filter((x) => (x.file || "data") === f)) restoreItem(d, it.coll, it.id, it.before);
          return { text: "", touched: [] };
        });
      }
      log.drop();
      return `Undid: ${rec.summary}.`;
    },
  },
];

async function callTool(name, args) {
  const tool = TOOLS.find((t) => t.name === name);
  if (!tool) return { ok: false, text: `No tool called ${name}.` };
  try {
    for (const k of tool.required || []) if (args == null || args[k] == null || args[k] === "") fail(`${k} is required.`);
    const out = await tool.run(args || {});
    // A tool may send pictures with its text (lifelog_note_images).
    return out && typeof out === "object" ? { ok: true, text: out.text, images: out.images || [] } : { ok: true, text: out };
  } catch (e) {
    const known = e instanceof InputError || e instanceof SetupError;
    return { ok: false, text: known ? e.message : `${e.name}: ${e.message}` };
  }
}

function schemaOf(tool) {
  return { type: "object", properties: tool.input, ...(tool.required ? { required: tool.required } : {}), additionalProperties: false };
}

// For tests: point the bridge at a store of their own.
function useStore(s, c) { store = s; cfg = c; }

module.exports = { TOOLS, callTool, schemaOf, useStore, setClient, COLLECTIONS, SECRET_SETTINGS, version: L.version };
