// LifeLog — finance: expenses, recurring expenses (with per-occurrence
// overrides, plan changes, and the link-past-expenses picker), finance
// categories, the Ledger + Summary views, and finance import/export.
// Extracted from app.js;
// shared app plumbing (state, DOM helpers, render/persist, the import
// picker, …) is handed in via init(ctx), and everything app.js still needs
// (view renderers, modal openers, sanitizers for the shared import
// infrastructure) is exposed on window.LifeLogFinance.
(function () {
  const i18n = (typeof window === "object" && window.i18n) || require("./language.js");
  // Numbers in the reader's language (src/language.js); en-US where
  // there's no page (the bridge, Node tests), as before.
  const numLocale = () => (typeof window === "object" && window.i18n && window.i18n.lang !== "en" ? window.i18n.lang : "en-US");
  // Settings → Dates (0.301.0). Under Node nothing loaded dates.js.
  const Dates = () => window.LifeLogDates || require("./dates.js");
  const { localDay: localDateStr, today: todayStr, addDays: addDaysStr } = Dates();

  const CURRENCY_SYMBOLS = {
    ILS: "₪", USD: "$", EUR: "€", GBP: "£",
    CHF: "CHF", JPY: "¥", SEK: "kr", NOK: "kr", DKK: "kr", PLN: "zł", CZK: "Kč",
    HUF: "Ft", TRY: "₺", AED: "د.إ", THB: "฿", CAD: "CA$", AUD: "A$", NZD: "NZ$",
    SGD: "S$", HKD: "HK$", KRW: "₩", INR: "₹", MXN: "MX$", BRL: "R$", ZAR: "R",
  };
  // Currencies that conventionally have no minor unit — showing "¥1,200.00"
  // for a yen price reads as a mistake to anyone who uses it.
  const ZERO_DECIMAL_CURRENCIES = new Set(["JPY", "KRW", "HUF"]);

  // ---------- money in more than one currency ----------
  // The storage rule, and the reason everything downstream needed no changes:
  // `amount` is ALWAYS in your home currency. A foreign expense carries three
  // extra fields describing where that number came from — fxAmount (what you
  // actually paid), currency, and rate (home per 1 foreign unit) — and
  // `amount` is fxAmount * rate, frozen at the moment it was set.
  //
  // The alternative, storing the foreign figure in `amount` and deriving the
  // home one, would mean auditing every total, breakdown, chart, sort and
  // export that reads `.amount`, and any one missed would silently add francs
  // to shekels. This way a reader that knows nothing about currency is still
  // correct.
  //
  // Rates are frozen rather than looked up, because a past expense cost what
  // it cost: re-deriving from today's rate would make last July's total drift
  // every time you open the app.

  // Seeded so a first-time switch to the Finance tab starts from a familiar
  // set of categories instead of empty — fully editable/deletable afterward.
  const DEFAULT_FINANCE_CATEGORY_NAMES = ["Entertainment", "Food", "Fuel", "Clothing", "Health", "Smoking", "Other"];
  const FINANCE_PALETTE = ["#e2723b", "#3bb2e2", "#9fe23b", "#b23be2", "#e23b72", "#6b7384", "#7a8a99"];
  function seedFinanceCategories() {
    return DEFAULT_FINANCE_CATEGORY_NAMES.map((name, i) => ({
      id: name.toLowerCase(), name, color: FINANCE_PALETTE[i % FINANCE_PALETTE.length],
    }));
  }

  // Shared app plumbing, provided by app.js via init(ctx). Everything below
  // (except seedFinanceCategories and the pure date/key helpers) assumes
  // init() has run.
  const ico = (n, c) => window.LifeLogIcons.svg(n, c);
  let state, $, el, uid, groupBy, countBy, toast, persist, render, renderLazySections,
    buildYearFilter, buildCatFilter, buildProjectFilter, monthCardHeader, emptyState,
    bulkActionBar, bulkCheckbox, toggleBulkItem, attachLongPressSelect,
    animatedNumberText, barRow, fillSelect, sortSelect, fillCategorySelect, wireCategorySelect,
    resolvePendingCatSelect, download, csvEsc, parseCsv,
    buildImportItems, reviewAndImport, openImportPicker,
    backfillUpdatedAt, MONTHS, DEFAULT_SETTINGS, keepUnknown;

  // Looked up at call time rather than captured: this file is required by the
  // Node tests, which have no DOM and never render.
  const reconcile = (...a) => window.LifeLogReconcile.reconcile(...a);
  const adopt = (...a) => window.LifeLogReconcile.adopt(...a);

  function init(ctx) {
    ({ state, $, el, uid, groupBy, countBy, toast, persist, render, renderLazySections,
      buildYearFilter, buildCatFilter, buildProjectFilter, monthCardHeader, emptyState,
      bulkActionBar, bulkCheckbox, toggleBulkItem, attachLongPressSelect,
      animatedNumberText, barRow, fillSelect, sortSelect, fillCategorySelect, wireCategorySelect,
      resolvePendingCatSelect, keepUnknown, download, csvEsc, parseCsv,
      buildImportItems, reviewAndImport, openImportPicker,
      backfillUpdatedAt, MONTHS, DEFAULT_SETTINGS } = ctx);
    const CM = window.LifeLogContextMenu;
    if (CM) CM.register("finance", (id, h) => {
      const f = state.data.financeEntries.find((x) => x.id === id);
      if (!f) return null;
      return [{ icon: "pencil", label: i18n.t("Open"), run: () => openFinanceModal(f) }, h.divider, h.select(id), h.del(id, bulkDeleteFinanceSelected)];
    });
  }

  // ---------- subcategories (0.288.0) ----------
  // A category picker's or filter chip's value for "this category" or "this
  // sub of it". The separator can't be typed into a name, so a name with a
  // slash or an arrow in it stays whole.
  const SUB_SEP = "\u001f";
  const subKey = (category, sub) => (sub ? category + SUB_SEP + sub : category);
  function parseSubKey(v) {
    const i = String(v).indexOf(SUB_SEP);
    return i < 0 ? { category: String(v), subcategory: "" } : { category: v.slice(0, i), subcategory: v.slice(i + 1) };
  }
  const catLabel = (f) => (f.subcategory ? f.category + " › " + f.subcategory : f.category);
  // Reads a picker into an item: the category, and the sub or none.
  function setCategoryFrom(item, value) {
    const { category, subcategory } = parseSubKey(value);
    item.category = category;
    if (subcategory) item.subcategory = subcategory; else delete item.subcategory;
  }

  // ---------- amount math expressions ----------
  // The amount fields accept a plain number or a basic arithmetic expression
  // ("50-25", "12.5*3", "(10+5)/2") so quick sums/splits can be entered
  // inline. evalMathExpr is a tiny self-contained recursive-descent evaluator
  // (no eval()/Function — CSP-safe and can't run arbitrary code) supporting
  // + - * / and parentheses over decimal numbers. Returns a finite number, or
  // null for empty/invalid/incomplete input (e.g. a trailing "50-").
  function evalMathExpr(raw) {
    if (typeof raw !== "string") return null;
    const s = raw.trim();
    if (!s || !/^[0-9+\-*/().,\s]+$/.test(s)) return null;
    const expr = s.replace(/,/g, ""); // ignore thousands separators
    let i = 0;
    const skip = () => { while (expr[i] === " ") i++; };
    function parseExpr() {
      let v = parseTerm();
      if (v === null) return null;
      for (skip(); expr[i] === "+" || expr[i] === "-"; skip()) {
        const op = expr[i++];
        const r = parseTerm();
        if (r === null) return null;
        v = op === "+" ? v + r : v - r;
      }
      return v;
    }
    function parseTerm() {
      let v = parseFactor();
      if (v === null) return null;
      for (skip(); expr[i] === "*" || expr[i] === "/"; skip()) {
        const op = expr[i++];
        const r = parseFactor();
        if (r === null) return null;
        v = op === "*" ? v * r : v / r;
      }
      return v;
    }
    function parseFactor() {
      skip();
      if (expr[i] === "+") { i++; return parseFactor(); }
      if (expr[i] === "-") { i++; const r = parseFactor(); return r === null ? null : -r; }
      if (expr[i] === "(") {
        i++;
        const v = parseExpr();
        skip();
        if (v === null || expr[i] !== ")") return null;
        i++;
        return v;
      }
      const start = i;
      while (i < expr.length && /[0-9.]/.test(expr[i])) i++;
      if (i === start) return null;
      const num = parseFloat(expr.slice(start, i));
      return isNaN(num) ? null : num;
    }
    const val = parseExpr();
    skip();
    if (i !== expr.length || val === null || !isFinite(val)) return null;
    return Math.round(val * 100) / 100; // clamp to cents
  }

  // Reads an amount input, resolving any math expression, as a non-negative
  // number of cents (expenses are stored positive). Falls back to parseFloat
  // for a plain number the evaluator rejects; returns 0 when unparseable, so
  // callers keep their existing "amount falsy → don't save" guard.
  function readAmount(sel) {
    const raw = $(sel).value;
    const evaled = evalMathExpr(raw);
    const n = evaled != null ? evaled : parseFloat(raw);
    const v = Math.abs(n);
    return isFinite(v) ? Math.round(v * 100) / 100 : 0;
  }

  // An amount the form couldn't read: said, rather than Save doing nothing.
  function amountMissing() {
    toast(i18n.t("The amount should be a number above zero, like 12.50 or 50-25"), true);
  }

  // A pasted price often brings its currency along ("$12.50", "12,50 €",
  // "USD 1,200"). Returns the bare number and the currency it named, or null
  // when there's nothing to take off. A symbol several currencies share
  // ("kr") is stripped but names none, so the dropdown stays as it was.
  const AMBIGUOUS_SYMBOLS = new Set(["kr"]);
  function parsePastedAmount(text) {
    let s = String(text || "").trim();
    if (!s || s.length > 40) return null;
    let currency = null, found = false;
    const code = s.match(/^([A-Za-z]{3})\s*([-\d.,].*)$/) || s.match(/^(.*[\d.,])\s*([A-Za-z]{3})$/);
    const codeName = code && (/^[A-Za-z]{3}$/.test(code[1]) ? code[1] : code[2]).toUpperCase();
    if (codeName && CURRENCY_SYMBOLS[codeName]) {
      currency = codeName;
      s = /^[A-Za-z]{3}$/.test(code[1]) ? code[2] : code[1];
      found = true;
    } else {
      const bySymbolLength = Object.entries(CURRENCY_SYMBOLS).sort((a, b) => b[1].length - a[1].length);
      for (const [c, sym] of bySymbolLength) {
        const at = s.startsWith(sym) ? 0 : s.endsWith(sym) ? s.length - sym.length : -1;
        if (at < 0) continue;
        s = s.slice(0, at) + s.slice(at + sym.length);
        currency = AMBIGUOUS_SYMBOLS.has(sym) ? null : c;
        found = true;
        break;
      }
    }
    if (!found) return null;
    s = s.replace(/\s/g, "");
    if (!/^-?[\d.,]+$/.test(s)) return null;
    // "12,50" is a decimal comma; "1,250" and "1,234.56" are thousands.
    s = /^-?\d+,\d{2}$/.test(s) ? s.replace(",", ".") : s.replace(/,/g, "");
    const n = parseFloat(s);
    return isFinite(n) ? { amount: String(Math.abs(n)), currency } : null;
  }

  function attachCurrencyPaste(inputSel, currencySel) {
    $(inputSel).addEventListener("paste", (e) => {
      const got = parsePastedAmount(e.clipboardData && e.clipboardData.getData("text"));
      if (!got) return;
      e.preventDefault();
      const input = $(inputSel), sel = $(currencySel);
      input.value = got.amount;
      if (got.currency && got.currency !== sel.value && [...sel.options].some((o) => o.value === got.currency)) {
        sel.value = got.currency;
        sel.onchange && sel.onchange();
        toast(i18n.t("Currency set to {currency}", { currency: got.currency }));
      }
      input.dispatchEvent(new Event("input"));
    });
  }

  // Wires an amount input so a completed math expression auto-resolves to its
  // result: ~800ms after typing stops, and immediately on blur. Plain numbers
  // (and half-typed expressions like "50-") are left untouched.
  function attachMathInput(sel) {
    const input = $(sel);
    if (!input || input._mathWired) return;
    input._mathWired = true;
    let timer = null;
    const resolve = () => {
      const raw = input.value;
      // Only touch values that actually contain an operator — a leading unary
      // minus ("-25") on its own isn't a computation, so strip it before the check.
      if (!/[+*/()]|\d\s*-/.test(raw)) return;
      const val = evalMathExpr(raw);
      if (val === null) return;
      const out = String(val);
      if (out === raw.trim()) return;
      input.value = out;
      input.classList.add("math-eval-flash");
      setTimeout(() => input.classList.remove("math-eval-flash"), 450);
    };
    input.addEventListener("input", () => {
      clearTimeout(timer);
      timer = setTimeout(resolve, 800);
    });
    input.addEventListener("blur", () => { clearTimeout(timer); resolve(); });
  }

  let financeCatColor = {}; // name -> color

  function rebuildFinanceColorMap() {
    financeCatColor = {};
    for (const c of state.data.financeCategories) financeCatColor[c.name] = c.color;
  }
  const financeColorOf = (name) => financeCatColor[name] || "#7a8a99";

  let projectColor = {};
  function rebuildProjectColorMap() {
    projectColor = {};
    for (const p of state.data.projects || []) projectColor[p.name] = p.color;
  }
  const projectColorOf = (name) => projectColor[name] || "#7a8a99";
  const projectByName = (name) => (state.data.projects || []).find((p) => p.name === name) || null;

  // Manual formatting instead of Intl.NumberFormat("he-IL", {style:"currency"}) —
  // that locale injects invisible RTL bidi marks and puts the symbol after the
  // number ("1,302.00 ₪"), not matching the source sheet's "₪1,302.00".
  function formatMoney(n) {
    return formatIn(n, state.data.settings.currency);
  }

  // The same formatting in any currency — used for the "what you actually
  // paid" figure beside a converted amount. A symbol that is really a code
  // (CHF, CA$) gets a space after it; a true symbol doesn't.
  function formatIn(n, code) {
    const sign = n < 0 ? "-" : "";
    const symbol = CURRENCY_SYMBOLS[code] || CURRENCY_SYMBOLS[state.data.settings.currency] || CURRENCY_SYMBOLS.ILS;
    const gap = /[A-Za-z]$/.test(symbol) ? " " : "";
    const digits = ZERO_DECIMAL_CURRENCIES.has(code) ? 0 : 2;
    return sign + symbol + gap + Math.abs(n)
      .toLocaleString(numLocale(), { minimumFractionDigits: digits, maximumFractionDigits: digits });
  }

  const homeCurrency = () => state.data.settings.currency || "ILS";

  // What an expense actually cost, in the currency it was paid in — null for
  // an ordinary home-currency one, which is most of them.
  function fxOf(f) {
    if (!f || !f.currency || f.currency === homeCurrency()) return null;
    return { currency: f.currency, amount: +f.fxAmount || 0, rate: +f.rate || 0 };
  }

  // A rate is provisional while it belongs to a project that hasn't been
  // converted yet. Derived rather than stored on the entry: "has this trip
  // been settled up" is a fact about the trip, and a per-entry copy would be
  // one more thing to keep in sync every time Convert runs.
  function isProvisional(f) {
    if (!f || !f.currency || f.currency === homeCurrency()) return false;
    // Only inside a project, and only until Convert settles it. A one-off
    // foreign expense is never provisional: you typed that rate yourself and
    // nothing is waiting on it.
    return !!f.project && !f.rateConfirmed;
  }

  function currencyGlyph() {
    return CURRENCY_SYMBOLS[state.data.settings.currency] || CURRENCY_SYMBOLS.ILS;
  }

  function financeYearOf(f) { return +String(f.date).slice(0, 4); }
  function financeMonthOf(f) { return +String(f.date).slice(5, 7); }

  // "YYYY-MM-DD" from a Date's local calendar fields — never
  // `.toISOString().slice(0, 10)`, which converts to UTC first and can
  // silently shift the date by a day for any timezone that isn't exactly
  // UTC (e.g. local midnight in a timezone ahead of UTC is still the
  // previous day in UTC). Every date here is a plain calendar date, not a
  // moment in time, so it must stay in local terms end to end.

  // ---------- recurring expenses ----------
  // Recurring expenses are stored as a single template (start date, interval,
  // amount/category/note) rather than as individual finance entries. Their
  // occurrences are computed on the fly, from the start date up through
  // today, every time finance data is read — nothing is written to
  // state.data.financeEntries for them. This keeps the template the single
  // source of truth: editing it changes every past and future occurrence,
  // and there's no per-occurrence row to clean up if it's stopped or edited.
  // That retroactive reach is deliberate for a correction ("this was always
  // 50, I typed 40") but wrong for a real change in terms — for those, see
  // splitRecurring, which ends this template and starts a linked successor
  // so the past keeps the terms it was actually paid at.
  // rec.overrides (optional) keys a sparse { amount?, note?, skip? } patch
  // by occurrence date, for the rare month that genuinely differed (a
  // price change, a one-off note, or a month skipped entirely) without
  // dragging every other occurrence along.
  function addMonthsClamped(date, n, day) {
    const d = new Date(date.getFullYear(), date.getMonth() + n, 1);
    const daysInMonth = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();
    d.setDate(Math.min(day, daysInMonth));
    return d;
  }
  // When a plan is charged. It follows the start date unless the plan says
  // otherwise, which it only does when the two differ: `chargeDay` for a
  // monthly plan (billed on the 15th, or the 31st, which a start date in a
  // 30-day month can't express), `chargeWeekday` (0 = Sunday) for a weekly
  // one, and `chargeMonth` with `chargeDay` for a yearly one.
  const startOf = (rec) => new Date(rec.startDate + "T00:00:00");
  const yearlyOwnDate = (rec) => rec.interval === "yearly" && +rec.chargeMonth >= 1 && +rec.chargeMonth <= 12;
  function chargeDayOf(rec) {
    if ((rec.interval === "monthly" || yearlyOwnDate(rec)) && +rec.chargeDay >= 1 && +rec.chargeDay <= 31) return +rec.chargeDay;
    const start = startOf(rec);
    return isNaN(start.getTime()) ? 1 : start.getDate();
  }
  function chargeMonthOf(rec) {
    if (yearlyOwnDate(rec)) return +rec.chargeMonth;
    const start = startOf(rec);
    return isNaN(start.getTime()) ? 1 : start.getMonth() + 1;
  }
  function chargeWeekdayOf(rec) {
    if (rec.interval === "weekly" && Number.isInteger(+rec.chargeWeekday) && +rec.chargeWeekday >= 0 && +rec.chargeWeekday <= 6) return +rec.chargeWeekday;
    const start = startOf(rec);
    return isNaN(start.getTime()) ? 0 : start.getDay();
  }
  // The first charge: the first time the plan's charge date comes round on
  // or after the start date (which is the start date itself unless the plan
  // has a charge date of its own).
  function firstChargeDate(rec) {
    const start = startOf(rec);
    if (isNaN(start.getTime())) return start;
    if (rec.interval === "weekly") {
      const d = new Date(start);
      d.setDate(d.getDate() + (chargeWeekdayOf(rec) - start.getDay() + 7) % 7);
      return d;
    }
    const day = chargeDayOf(rec);
    if (rec.interval === "yearly") {
      const first = addMonthsClamped(start, chargeMonthOf(rec) - 1 - start.getMonth(), day);
      return first < start ? addMonthsClamped(first, 12, day) : first;
    }
    const first = addMonthsClamped(start, 0, day);
    return first < start ? addMonthsClamped(start, 1, day) : first;
  }
  // A yearly plan keeps its day like a monthly one does: one charged on 29
  // February falls on the 28th in other years and comes back to the 29th.
  function nextRecurringDate(date, interval, anchorDay) {
    if (interval === "weekly") { const d = new Date(date); d.setDate(d.getDate() + 7); return d; }
    return addMonthsClamped(date, interval === "yearly" ? 12 : 1, anchorDay);
  }
  // ---------- pauses ----------
  // rec.pauses (optional) is a list of { from, to? } inclusive date ranges
  // the bill was suspended for — a subscription frozen over the summer, a
  // gym membership on hold. An absent `to` means "still paused, no end
  // decided yet", which is the case a per-occurrence skip can't express at
  // all: the occurrences it would need to skip haven't been generated yet.
  // The schedule itself keeps ticking underneath (same anchor day), so
  // resuming picks the billing date back up where it always was rather
  // than re-anchoring to the resume date.
  function isPausedOn(rec, dateStr) {
    return (rec.pauses || []).some((p) => p && p.from && dateStr >= p.from && (!p.to || dateStr <= p.to));
  }
  // Sorted, with overlapping/adjacent ranges fused — so the list stays
  // readable after a few edits and "is this date paused" can't depend on
  // which of two overlapping entries it happened to hit first.
  function normalizePauses(pauses) {
    const clean = (pauses || [])
      .filter((p) => p && p.from)
      .map((p) => (p.to && p.to < p.from ? { from: p.to, to: p.from } : { from: p.from, to: p.to })) // tolerate a backwards range
      .sort((a, b) => a.from.localeCompare(b.from));
    const out = [];
    for (const p of clean) {
      const last = out[out.length - 1];
      // an open-ended range swallows everything after it, so nothing can follow one
      if (last && !last.to) break;
      if (last && p.from <= addDaysStr(last.to, 1)) {
        if (!p.to) delete last.to; else if (p.to > last.to) last.to = p.to;
        continue;
      }
      out.push(p.to ? { from: p.from, to: p.to } : { from: p.from });
    }
    return out;
  }
  // A pause added, edited (index) or removed (entry null), kept normalized.
  function setPause(rec, index, entry) {
    const pauses = (rec.pauses || []).slice();
    if (index == null) pauses.push(entry);
    else if (entry) pauses.splice(index, 1, entry);
    else pauses.splice(index, 1);
    if (pauses.length) rec.pauses = normalizePauses(pauses); else delete rec.pauses;
  }
  // The pause currently in force, if any — what "Resume now" acts on.
  function livePauseIndex(rec, dateStr) {
    return (rec.pauses || []).findIndex((p) => dateStr >= p.from && (!p.to || dateStr <= p.to));
  }
  // Ends whichever pause covers `today`, so the bill picks its schedule back
  // up tomorrow. False when none does: you can't resume from a pause you're
  // not in, and one that hasn't started yet is left alone.
  function resumeOn(rec, today) {
    const i = livePauseIndex(rec, today);
    if (i < 0) return false;
    const p = rec.pauses[i];
    // A pause that began today never suppressed anything — drop it outright
    // rather than leaving a zero-length range behind.
    setPause(rec, i, p.from >= today ? null : { from: p.from, to: addDaysStr(today, -1) });
    return true;
  }

  // One charge of a plan changed by hand, stored as a sparse patch on
  // rec.overrides keyed by its date. `amount` is what was billed; on a
  // foreign plan that's in the plan's currency, and `rate` (given only then)
  // is frozen for the date. Whatever matches the plan's own terms isn't
  // stored, so a charge put back the way the plan has it carries nothing.
  function setOccurrence(rec, date, { amount, note, skip, rate }) {
    const foreign = rate != null;
    if (foreign) rec.rates = { ...(rec.rates || {}), [date]: rate };
    const ov = {};
    // A paused date is suppressed by its pause; a skip baked in here would
    // outlive the pause.
    if (skip && !isPausedOn(rec, date)) ov.skip = true;
    if (foreign) { if (amount !== rec.fxAmount) ov.fxAmount = amount; }
    else if (amount !== rec.amount) ov.amount = amount;
    if (note !== (rec.note || "")) ov.note = note;
    if (Object.keys(ov).length) rec.overrides = { ...(rec.overrides || {}), [date]: ov };
    else resetOccurrence(rec, date);
  }
  function resetOccurrence(rec, date) {
    if (!rec.overrides) return;
    delete rec.overrides[date];
    if (!Object.keys(rec.overrides).length) delete rec.overrides;
  }

  // What one occurrence of a foreign plan cost, and whether that is a fact or
  // a forecast. null for an ordinary plan, which is most of them.
  //
  // The rate is per occurrence rather than per plan, and that is the whole
  // decision this feature turned on. A single rate on the template would mean
  // every past charge re-priced itself the moment you updated it — three
  // years of a dollar subscription silently restated at today's rate, which
  // is exactly the drift the frozen-rate rule at the top of this file exists
  // to prevent. So a date with a rate of its own uses it and is a fact;
  // everything else falls back to the template's rate and is a forecast until
  // it gets one. Freezing is what "Look up past rates" does.
  function occurrenceFx(rec, dateStr, ov) {
    if (!rec || !rec.currency || !rec.fxAmount || !(+rec.rate > 0)) return null;
    const frozenRate = rec.rates && +rec.rates[dateStr];
    const frozen = isFinite(frozenRate) && frozenRate > 0;
    const rate = frozen ? frozenRate : +rec.rate;
    const fxAmount = ov && ov.fxAmount != null ? ov.fxAmount : rec.fxAmount;
    return { fxAmount, rate, frozen, amount: Math.round(fxAmount * rate * 100) / 100 };
  }

  // generates every occurrence of a recurring template from its start date
  // up to (and including) `until`, capped at the template's stop date if set
  function recurringOccurrences(rec, until) {
    const start = firstChargeDate(rec);
    if (isNaN(start.getTime())) return [];
    const stop = rec.endDate ? new Date(rec.endDate + "T00:00:00") : null;
    const cutoff = stop && stop < until ? stop : until;
    const anchorDay = chargeDayOf(rec);
    const out = [];
    let d = start;
    let n = 0;
    while (d <= cutoff) {
      const dateStr = localDateStr(d);
      const ov = (rec.overrides || {})[dateStr];
      // A paused occurrence rides on the same `skipped` flag a one-off skip
      // uses, so every total/count downstream already excludes it — `paused`
      // only changes how it's labelled and whether it's individually
      // un-skippable (it isn't; that's the pause's job).
      const paused = isPausedOn(rec, dateStr);
      const fx = occurrenceFx(rec, dateStr, ov);
      out.push({
        id: `${rec.id}:${n}`, date: dateStr, type: "expense",
        amount: fx ? fx.amount : (ov && ov.amount != null ? ov.amount : rec.amount),
        category: rec.category,
        subcategory: rec.subcategory || undefined,
        note: ov && ov.note != null ? ov.note : rec.note,
        createdAt: rec.createdAt,
        project: rec.project || undefined,
        recurringId: rec.id, virtual: true, overridden: !!ov,
        skipped: paused || !!(ov && ov.skip),
        paused,
        // Spread last so a home-currency plan adds nothing at all and every
        // reader downstream — fxOf, the row, the totals — sees exactly what
        // it saw before. On a foreign plan these are the same three fields a
        // one-off foreign expense carries, which is why none of those readers
        // needed changing.
        ...(fx ? { currency: rec.currency, fxAmount: fx.fxAmount, rate: fx.rate, rateFrozen: fx.frozen } : {}),
      });
      n++;
      d = nextRecurringDate(d, rec.interval, anchorDay);
    }
    return out;
  }

  // A plan's schedule plus its one-off charges: a charge that belongs to the
  // bill but not to its schedule (a one-time fee, a month billed twice, or the
  // charges of a plan merged into this one while the two overlapped). They
  // stand outside the plan's dates, stop date and pauses, because each is a
  // dated fact, not a forecast. recurringOccurrences stays the schedule alone,
  // which is what splitting, re-keying and rate look-ups are about.
  function planCharges(rec, until) {
    const out = recurringOccurrences(rec, until);
    const last = localDateStr(until);
    for (const x of rec.extras || []) {
      if (!x.date || x.date > last) continue;
      out.push({
        id: `${rec.id}:x:${x.id}`, date: x.date, type: "expense", amount: x.amount,
        category: x.category || rec.category,
        subcategory: (x.category ? x.subcategory : rec.subcategory) || undefined,
        note: x.note != null ? x.note : rec.note,
        createdAt: rec.createdAt,
        project: rec.project || undefined,
        recurringId: rec.id, virtual: true, extra: true, extraId: x.id, overridden: false, skipped: false, paused: false,
        ...(x.currency ? { currency: x.currency, fxAmount: x.fxAmount, rate: x.rate, rateFrozen: true } : {}),
      });
    }
    return out;
  }

  // The first date the template's own schedule lands on strictly after
  // `fromDateStr` — the natural default for "when does the new plan take
  // over", so a plan change falls on a real billing date instead of
  // mid-period. Ignores endDate on purpose: this answers "where would the
  // next period start", which is exactly the date you'd stop at.
  function nextOccurrenceDateAfter(rec, fromDateStr) {
    const start = firstChargeDate(rec);
    if (isNaN(start.getTime())) return fromDateStr;
    const anchorDay = chargeDayOf(rec);
    let d = start;
    let guard = 0;
    while (localDateStr(d) <= fromDateStr && guard++ < 5000) d = nextRecurringDate(d, rec.interval, anchorDay);
    return localDateStr(d);
  }

  // ---------- plan changes ----------
  // A bill whose price/schedule/category changes isn't the same plan any
  // more — but its past occurrences really did happen at the old terms.
  // Editing the template in place would retroactively rewrite them (and,
  // when the interval or start date moves, silently orphan every override,
  // since those are keyed by an occurrence date that no longer exists).
  // So a plan change *splits*: the old template gets an end date one day
  // before the change takes effect and keeps generating its history exactly
  // as it was; a new template takes over from that date, linked back via
  // prevId so the two read as one bill's history (see planChain).
  function splitRecurring(rec, effectiveFrom, next, newId, now) {
    const prev = { ...rec, endDate: addDaysStr(effectiveFrom, -1) };
    const created = {
      id: newId,
      startDate: effectiveFrom,
      interval: next.interval,
      amount: next.amount,
      category: next.category,
      createdAt: now,
      prevId: rec.id,
    };
    if (next.subcategory) created.subcategory = next.subcategory;
    if (next.note) created.note = next.note;
    // A new price doesn't move the billing day. effectiveFrom is normally a
    // charge date already, so this only matters for the 29th to 31st.
    if (next.interval === rec.interval) {
      for (const k of ["chargeDay", "chargeMonth", "chargeWeekday"]) if (rec[k] != null) created[k] = rec[k];
    }
    // A plan change is a change of terms, not of currency: a dollar
    // subscription whose price went up is still a dollar subscription. The
    // new plan is billed the new figure in the same currency, at the same
    // fallback rate, and `amount` follows from the two.
    if (rec.currency && next.fxAmount && +next.rate > 0) {
      created.currency = rec.currency;
      created.fxAmount = next.fxAmount;
      created.rate = next.rate;
      created.amount = Math.round(next.fxAmount * next.rate * 100) / 100;
    }
    // A stop date is about the bill, not the terms — the tail after the
    // split still ends when the old plan said it would, so it moves to
    // whichever plan now owns that stretch. (Callers reject a split past
    // the stop date, so there's always a tail to hand over.)
    if (rec.endDate) created.endDate = rec.endDate;

    // Overrides belong to whichever plan actually generates that date.
    // Anything before the split stays behind; anything on/after moves over —
    // but only if the new schedule still lands on that exact date. A plan
    // that changed interval usually doesn't, and an override for a date
    // nothing generates is invisible dead weight, so it's dropped and
    // reported back to the caller rather than left to rot in the file.
    const kept = {}, carried = {};
    for (const [date, ov] of Object.entries(rec.overrides || {})) {
      if (date < effectiveFrom) kept[date] = ov; else carried[date] = ov;
    }
    const dropped = [];
    const carriedDates = Object.keys(carried);
    if (carriedDates.length) {
      const last = carriedDates.slice().sort().pop();
      const generated = new Set(recurringOccurrences(created, new Date(last + "T00:00:00")).map((o) => o.date));
      for (const date of carriedDates) if (!generated.has(date)) { dropped.push(date); delete carried[date]; }
    }
    if (Object.keys(kept).length) prev.overrides = kept; else delete prev.overrides;
    if (Object.keys(carried).length) created.overrides = carried;

    // Frozen rates split on the same line, and for the same reason: a rate
    // belongs to the charge it priced, and after the split that charge is
    // generated by whichever plan now owns its date. Unlike an override, one
    // for a date the new schedule misses is simply dropped without a report —
    // a rate nothing uses costs the reader nothing, where a lost custom
    // amount would be a change they made and can no longer see.
    const keptRates = {}, carriedRates = {};
    for (const [date, v] of Object.entries(rec.rates || {})) {
      if (date < effectiveFrom) keptRates[date] = v; else carriedRates[date] = v;
    }
    if (Object.keys(keptRates).length) prev.rates = keptRates; else delete prev.rates;
    if (created.currency && Object.keys(carriedRates).length) created.rates = carriedRates;

    // A pause is a stretch of calendar, not a set of dates, so one straddling
    // the split is clipped in two rather than assigned to a single side —
    // the bill was suspended across the change, and both plans have to know
    // it. (Unlike overrides, no pause is ever dropped: a range doesn't need
    // the schedule to land on it to mean something.)
    const keptPauses = [], carriedPauses = [];
    for (const p of rec.pauses || []) {
      const endsBefore = p.to && p.to < effectiveFrom;
      if (endsBefore) { keptPauses.push({ ...p }); continue; }
      if (p.from >= effectiveFrom) { carriedPauses.push({ ...p }); continue; }
      keptPauses.push({ from: p.from, to: addDaysStr(effectiveFrom, -1) });
      carriedPauses.push(p.to ? { from: effectiveFrom, to: p.to } : { from: effectiveFrom });
    }
    if (keptPauses.length) prev.pauses = keptPauses; else delete prev.pauses;
    if (carriedPauses.length) created.pauses = carriedPauses;

    return { prev, created, dropped };
  }

  // Every plan one bill has been through, oldest first, walked in both
  // directions from `rec` along prevId. Guards against a cycle (a corrupted
  // or hand-edited file) so this can never spin forever.
  function planChain(all, rec) {
    if (!rec) return [];
    const list = all || [];
    const byId = new Map(list.map((r) => [r.id, r]));
    const seen = new Set([rec.id]);
    const chain = [rec];
    let cur = rec;
    while (cur.prevId && byId.has(cur.prevId) && !seen.has(cur.prevId)) {
      cur = byId.get(cur.prevId);
      seen.add(cur.id);
      chain.unshift(cur);
    }
    cur = rec;
    for (;;) {
      const nx = list.find((x) => x.prevId === cur.id && !seen.has(x.id));
      if (!nx) break;
      seen.add(nx.id);
      chain.push(nx);
      cur = nx;
    }
    return chain;
  }
  // ---------- merging plans ----------
  // Two plans that are really one bill (a monthly subscription you later
  // logged again as a yearly one) become one plan history, the shape Change
  // plan makes: in start-date order, each linked to the one before by prevId
  // and ended the day before the next one starts. Every plan keeps its own
  // charges, overrides, rates and pauses. Where two overlap (you really paid
  // both for a while), the earlier one's charges from the later one's start
  // through today become one-off charges on the later plan, so nothing that
  // happened is lost; only its forecast past today goes, since the bill now
  // carries on as the later plan.
  function mergePlans(all, plans, today) {
    const ids = new Set();
    for (const p of plans) for (const r of planChain(all, p)) ids.add(r.id);
    const chain = all.filter((r) => ids.has(r.id))
      .sort((a, b) => a.startDate.localeCompare(b.startDate) || String(a.createdAt).localeCompare(String(b.createdAt)));
    const until = new Date(today + "T00:00:00");
    let kept = 0;
    chain.forEach((r, i) => {
      delete r.combinedWith;
      if (!i) { delete r.prevId; return; }
      const prev = chain[i - 1];
      r.prevId = prev.id;
      const stop = addDaysStr(r.startDate, -1);
      if (prev.endDate && prev.endDate <= stop) return;
      const overlap = recurringOccurrences(prev, until).filter((o) => o.date > stop && !o.skipped);
      prev.endDate = stop;
      if (!overlap.length) return;
      r.extras = [...(r.extras || []), ...overlap.map((o) => {
        const x = { id: prev.id + "-" + o.date, date: o.date, amount: o.amount };
        if (o.note != null && o.note !== r.note) x.note = o.note;
        if (prev.category !== r.category || (prev.subcategory || "") !== (r.subcategory || "")) {
          x.category = prev.category;
          if (prev.subcategory) x.subcategory = prev.subcategory;
        }
        if (o.currency) Object.assign(x, { currency: o.currency, fxAmount: o.fxAmount, rate: o.rate });
        return x;
      })].sort((a, b) => a.date.localeCompare(b.date));
      kept += overlap.length;
    });
    return { chain, kept };
  }

  // real finance entries plus every recurring template's occurrences through
  // today — the merged list everything else (list view, stats, filters)
  // should read instead of state.data.financeEntries directly
  // Skipped occurrences are still returned here (so the Ledger can show
  // them, faded out, rather than making them vanish outright) — every
  // total/sum downstream filters them out itself; see renderFinanceEntries'
  // month/year counts and renderFinanceStats' `items`.
  // Paused ones are not (0.267.2): a pause is said once, on the plan in the
  // Recurring panel, not as a faded "Paused" row in every month it covers.
  // ---------- bills logged by hand (0.309.0) ----------
  // Expenses with the same note and category, charged on about the same day
  // each month (or the same weekday each week) at about the same price, are
  // a bill nobody made recurring. Idea from Sure's recurring identifier
  // (github.com/we-promise/sure), rebuilt here; no code taken (it's AGPL).
  //
  // Deliberately strict, because a wrong suggestion is worse than none:
  // the charge day must hold (within 3 days of the latest one's), the price
  // must be one price or one price change of 10% at most (a weekly shop or
  // a fuel stop wanders, a gym fee doesn't), the run must be recent, and at
  // least 3 months or 4 weeks long. Yearly bills need years of history to show a
  // pattern, so they aren't looked for.
  const BILL_RULES = {
    monthly: { gap: [25, 35], min: 3, stale: 45, tolerance: 0.1 },
    weekly: { gap: [6, 8], min: 4, stale: 10, tolerance: 0.1 },
  };
  const billKeyOf = (category, note) => (category || "") + "|" + String(note || "").trim().toLowerCase();
  const dayDiff = (a, b) => Math.round((new Date(b + "T00:00:00") - new Date(a + "T00:00:00")) / 86400000);
  function spotBills(data, todayStr, skipped) {
    const skip = new Set(skipped || []);
    const plans = data.recurringExpenses || [];
    const groups = new Map();
    for (const e of data.financeEntries || []) {
      const note = String(e.note || "").trim();
      if (!note || !e.date || e.project || !(+e.amount > 0)) continue;
      const k = billKeyOf(e.category, note);
      if (!groups.has(k)) groups.set(k, []);
      groups.get(k).push(e);
    }
    const out = [];
    for (const [key, list] of groups) {
      if (skip.has(key) || list.length < 3) continue;
      const note = String(list[0].note).trim();
      if (plans.some((r) => sameNote(r.note, note))) continue;
      list.sort((a, b) => a.date.localeCompare(b.date));
      for (const [interval, rule] of Object.entries(BILL_RULES)) {
        const last = list[list.length - 1];
        if (dayDiff(last.date, todayStr) > rule.stale) continue;
        const anchor = new Date(last.date + "T00:00:00");
        const sameSlot = (e) => {
          const d = new Date(e.date + "T00:00:00");
          if (interval === "weekly") return d.getDay() === anchor.getDay();
          // The 31st of a 30-day month is charged on the 30th.
          const dim = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();
          return Math.abs(d.getDate() - Math.min(anchor.getDate(), dim)) <= 3;
        };
        const run = [last];
        for (let i = list.length - 2; i >= 0; i--) {
          const gap = dayDiff(list[i].date, run[0].date);
          if (gap < rule.gap[0] || gap > rule.gap[1] || !sameSlot(list[i])) break;
          run.unshift(list[i]);
        }
        if (run.length < rule.min) continue;
        // One price, or one price change (all of the old before all of the
        // new, within 10%): a bill. Prices that wander are shopping.
        const cents = run.map((e) => Math.round(+e.amount * 100));
        const steps = cents.filter((c, i) => i && c !== cents[i - 1]).length;
        if (steps > 1) continue;
        const amounts = run.map((e) => +e.amount).sort((a, b) => a - b);
        if ((amounts[amounts.length - 1] - amounts[0]) / amounts[0] > rule.tolerance) continue;
        out.push({
          key, note, interval, category: last.category, subcategory: last.subcategory || "",
          entries: run, amount: +last.amount, low: amounts[0], high: amounts[amounts.length - 1],
          day: interval === "weekly" ? anchor.getDay() : anchor.getDate(),
        });
        break;
      }
    }
    return out.sort((a, b) => b.entries[b.entries.length - 1].date.localeCompare(a.entries[a.entries.length - 1].date));
  }

  // ---------- this month's pace (0.309.0) ----------
  // Where each category is heading this month against its usual month (the
  // average of the three full months before). Idea from Sure's spending
  // anomaly insight; its numbers kept: nothing is judged before day 7, and
  // a category is flagged once it's heading 25% or more over its usual.
  //
  // The projection is what's spent so far, plus the rest of the month going
  // as a usual month does: the usual one-off spending per day for the days
  // left, and the bills still due. Not "so far × days in month", which is
  // Sure's way: that turns rent on the 1st, or one chair bought on day 3,
  // into thirty times itself.
  // Project spending (a trip) is left out entirely; it is a one-off by
  // definition and would make every month around it look odd.
  // `rows` is every charge (one-offs and generated occurrences, as
  // getEffectiveFinanceEntries gives them, up to the month's end);
  // `groupOf` names a charge's line.
  const PACE = { fromDay: 7, flag: 0.25, baselineMonths: 3 };
  function monthPace(rows, todayStr, groupOf) {
    const [y, m, dd] = todayStr.split("-").map(Number);
    const ym = (yy, mm) => yy + "-" + String(mm).padStart(2, "0");
    const thisMonth = ym(y, m);
    const daysIn = new Date(y, m, 0).getDate();
    const prev = [];
    for (let i = 1; i <= PACE.baselineMonths; i++) {
      const d = new Date(y, m - 1 - i, 1);
      prev.push(ym(d.getFullYear(), d.getMonth() + 1));
    }
    const live = rows.filter((f) => !f.skipped && !f.paused && !f.project && f.date);
    const firstMonth = live.reduce((min, f) => (f.date.slice(0, 7) < min ? f.date.slice(0, 7) : min), thisMonth);
    // A Ledger younger than three months averages over the months it has.
    const counted = prev.filter((k) => k >= firstMonth);
    if (!counted.length) return null;
    const groups = new Map();
    const g = (k) => {
      if (!groups.has(k)) groups.set(k, { name: k, sample: null, spent: 0, billsDue: 0, base: 0, baseOneOff: 0 });
      return groups.get(k);
    };
    for (const f of live) {
      const month = f.date.slice(0, 7);
      const amt = +f.amount || 0;
      if (month === thisMonth) {
        const x = g(groupOf(f));
        x.sample = x.sample || f;
        if (f.date <= todayStr) x.spent += amt;
        else if (f.recurringId) x.billsDue += amt;
      } else if (counted.includes(month)) {
        const x = g(groupOf(f));
        x.sample = x.sample || f;
        x.base += amt;
        if (!f.recurringId) x.baseOneOff += amt;
      }
    }
    const judged = dd >= PACE.fromDay;
    const lines = [...groups.values()].map((x) => {
      const usual = x.base / counted.length;
      const projected = judged ? x.spent + (x.baseOneOff / counted.length) * ((daysIn - dd) / daysIn) + x.billsDue : null;
      const over = judged && projected > usual * (1 + PACE.flag) && projected - usual >= 1;
      return { name: x.name, sample: x.sample, spent: x.spent, usual, projected, over };
    }).filter((l) => l.usual > 0 || l.spent > 0);
    // Flagged first, the furthest over (as a share of its usual) leading;
    // the rest by how big a usual month they are.
    const ratio = (l) => (l.usual > 0 ? l.projected / l.usual : Infinity);
    lines.sort((a, b) => (b.over - a.over) || (b.over ? ratio(b) - ratio(a) : b.usual - a.usual));
    return { day: dd, daysIn, judged, months: counted.length, lines };
  }

  function getEffectiveFinanceEntries() {
    const today = new Date(); today.setHours(0, 0, 0, 0);
    const virtual = (state.data.recurringExpenses || []).flatMap((r) => planCharges(r, today)).filter((o) => !o.paused);
    return [...state.data.financeEntries, ...virtual];
  }
  function financeYears() {
    const ys = new Set(getEffectiveFinanceEntries().map(financeYearOf));
    return [...ys].sort((a, b) => b - a);
  }

  // A category's chip takes all of it. Once one of its sub chips is on too
  // (they show while the category's is), only the subs picked count, and
  // "Only <category>" (the key with an empty sub) is the ones with none.
  function financeCatTest() {
    const set = state.financeActiveCats;
    if (!set.size) return null;
    const picked = new Map();
    for (const k of set) {
      const { category, subcategory } = parseSubKey(k);
      if (!String(k).includes(SUB_SEP) || !set.has(category)) continue;
      if (!picked.has(category)) picked.set(category, new Set());
      picked.get(category).add(subcategory);
    }
    return (f) => set.has(f.category) && (!picked.has(f.category) || picked.get(f.category).has(f.subcategory || ""));
  }

  function getFilteredFinance() {
    const q = state.search.trim().toLowerCase();
    const catOk = financeCatTest();
    return getEffectiveFinanceEntries().filter((f) => {
      if (state.financeActiveYears.size && !state.financeActiveYears.has(financeYearOf(f))) return false;
      if (catOk && !catOk(f)) return false;
      // Projects narrow on a second axis: an empty set means everything, the
      // same rule the category chips follow. Two states only — in a project
      // or not — so this asks which, never which one.
      const pf = state.financeActiveProjects;
      if (pf.size && !pf.has(f.project ? "any" : "none")) return false;
      if (q && !(f.note || "").toLowerCase().includes(q)) return false;
      return true;
    });
  }

  // ---------- bulk actions ----------
  async function bulkMoveFinanceSelected(categoryName) {
    const ids = state.bulk.selected;
    state.data.financeEntries.forEach((f) => { if (ids.has(f.id)) setCategoryFrom(f, categoryName); });
    const n = ids.size;
    state.bulk.active = false;
    state.bulk.selected.clear();
    render();
    await persist();
    toast(i18n.tn(n, "Moved {n} entry to “{category}”", "Moved {n} entries to “{category}”", { category: catLabel(parseSubKey(categoryName)) }));
  }

  async function bulkDeleteFinanceSelected() {
    const ids = state.bulk.selected;
    const n = ids.size;
    if (!confirm(i18n.tn(n, "Delete {n} entry from your finance log?", "Delete {n} entries from your finance log?"))) return;
    state.data.financeEntries = state.data.financeEntries.filter((f) => !ids.has(f.id));
    state.bulk.active = false;
    state.bulk.selected.clear();
    render();
    await persist();
    toast(i18n.tn(n, "Deleted {n} entry", "Deleted {n} entries"));
  }

  // ---------- Ledger view ----------
  // Held across renders, so sections, month cards and rows survive app.js
  // clearing #viewBody. The recurring card and the bulk bar sit outside it:
  // both are small, both come and go with state rather than with the list.
  let finRootEl = null;

  function renderFinanceEntries(root) {
    // The sort sits above the recurring block, as the Timeline's sits above
    // In progress (0.243.1): the page's controls first, then what's pinned,
    // then the years. Only when there's a list for it to sort.
    const sorting = (state.data.financeEntries.length || state.data.recurringExpenses.length) && getFilteredFinance().length;
    if (sorting) root.appendChild(ledgerToolbar());
    renderRecurringCard(root);
    if (!state.data.financeEntries.length && !state.data.recurringExpenses.length) {
      root.appendChild(emptyState({
        glyph: currencyGlyph(),
        title: i18n.t("No expenses yet"),
        body: i18n.t("Track an expense and LifeLog starts building your monthly summary, category breakdown and spend trend."),
        action: i18n.t("Add expense"),
        onAction: () => openFinanceModal(null),
        hint: i18n.t("Recurring expenses can generate their entries automatically."),
      }));
      return;
    }
    const items = getFilteredFinance();
    if (!items.length) {
      root.appendChild(emptyState(i18n.t("No expenses match your filters.")));
      return;
    }
    const sort = ledgerSort();
    // The two time options run the whole ledger their way; the two amount
    // ones reorder rows inside a month and leave the months where they are,
    // because "largest first" is a statement about expenses, not about
    // months. That scope is part of what each option means — see SORTS.
    const oldest = sort === "oldest";
    const byYear = groupBy(items, financeYearOf);
    const sections = [];
    for (const y of Object.keys(byYear).sort((a, b) => (oldest ? a - b : b - a))) {
      const block = el("div", "year-block");
      const head = el("div", "year-head");
      head.appendChild(el("h2", null, y));
      head.appendChild(el("span", "ycount", i18n.tn(byYear[y].filter((f) => !f.skipped).length, "{n} entry", "{n} entries")));
      block.appendChild(head);

      const grid = el("div", "month-grid");
      grid.style.setProperty("--month-min", "260px"); // finance rows need more room (date + amount columns)
      block.appendChild(grid);

      sections.push({
        key: y, header: head, node: block, bodyEl: grid,
        // build() reconciles the body rather than appending to it.
        keepBody: true,
        build: (body) => {
          const byMonth = groupBy(byYear[y], financeMonthOf);
          const monthSort = (a, b) => (oldest ? +a - +b : +b - +a);
          const cards = Object.keys(byMonth).sort(monthSort).map((m) => {
            const yy = +y, mm = +m;
            const monthItems = byMonth[m];
            return {
              key: y + "-" + m,
              year: yy,
              month: mm,
              label: MONTHS[m],
              // Same-date entries need a real tiebreaker, not just array order —
              // that order is stable within a session (new entries are always
              // pushed to the end) but merge.js rebuilds the array from a Set of
              // ids on every multi-device sync, reshuffling same-date entries
              // arbitrarily. createdAt keeps the display order deterministic
              // across renders and merges alike.
              items: monthItems.slice().sort(financeRowSort(sort)),
              counted: monthItems.filter((f) => !f.skipped),
            };
          });
          reconcile(body, cards, {
            keyOf: (c) => c.key,
            create: () => el("div", "month-card"),
            update: (card, c) => {
              card.dataset.year = c.year;
              card.dataset.month = c.month;
              fillFinanceMonthCard(card, c.year + "-" + c.month, c.label, c.items, c.counted,
                () => openFinanceModal(null, { year: c.year, month: c.month }));
            },
          });
        },
      });
    }
    if (!finRootEl) finRootEl = document.createElement("div");
    root.appendChild(finRootEl);
    renderLazySections(finRootEl, sections);
    // All sections are attached to the document by now (renderLazySections
    // appends every node up front, before building any bodies), so headers
    // can be measured here regardless of which sections have built their
    // rows yet. getBoundingClientRect (not offsetHeight) keeps the
    // sub-pixel remainder, which otherwise rounds away and leaves a
    // hairline gap under the sticky header.
    // Every height read first, then every write: alternating them makes the
    // browser flush layout once per section instead of once for the lot.
    const headHeights = sections.map((s) => s.header.getBoundingClientRect().height);
    sections.forEach((s, i) => s.node.style.setProperty("--year-head-h", headHeights[i] + "px"));
    if (state.bulk.active) {
      root.appendChild(bulkActionBar({
        categories: state.data.financeCategories,
        onMove: bulkMoveFinanceSelected,
        onDelete: bulkDeleteFinanceSelected,
      }));
    }
  }

  // Consecutive rows belonging to the same project become one pill, so the
  // project is named once over the block rather than repeated on every row.
  // Runs, not a groupBy: a month card is sorted by date, so a holiday's
  // expenses are already adjacent, and a non-project expense landing in the
  // middle (a subscription that hit while you were away) genuinely does split
  // the block in two. Grouping regardless of position would reorder the month
  // to make the pills look tidy, which is the ledger lying about dates.
  //
  // Pure, and exported for test/finance.test.js.
  function groupRunsByProject(items) {
    const runs = [];
    for (const f of items || []) {
      const project = f.project || "";
      const last = runs[runs.length - 1];
      if (last && last.project === project) last.items.push(f);
      else runs.push({ project, items: [f] });
    }
    return runs;
  }

  // The row's *contents*. Its click and long-press live in createFinanceRow.
  function financeRow(f) {
    const row = el("div", "entry finance-entry" + (f.skipped ? " is-skipped" : ""));
    row.dataset.id = f.id;
    if (state.bulk.active && !f.virtual) row.appendChild(bulkCheckbox(f));
    const color = financeColorOf(f.category);
    const chip = el("span", "entry-cat");
    chip.style.background = color + "22";
    chip.style.color = color;
    const dot = el("span", "dot");
    dot.style.background = color;
    chip.appendChild(dot);
    // A sub alone, in its category's colour: the full path doesn't fit a
    // phone row's chip, and the colour already says whose it is.
    chip.appendChild(document.createTextNode(f.subcategory || f.category));
    if (f.subcategory) chip.title = catLabel(f);
    row.appendChild(chip);
    const t = el("span", "etitle", f.note || f.category);
    t.title = f.note || f.category;
    row.appendChild(t);
    if (f.virtual) {
      const badge = el("span", "recur-badge");
      badge.appendChild(window.LifeLogIcons.labelled("repeat", f.extra ? "+" : (f.overridden ? "*" : "")));
      badge.title = f.extra ? i18n.t("A one-off charge on a recurring expense")
        : (f.overridden ? i18n.t("Recurring — custom amount/note for this date") : i18n.t("Recurring"));
      row.appendChild(badge);
    }
    if (f.skipped) row.appendChild(el("span", "skipped-badge", f.paused ? i18n.t("Paused") : i18n.t("Skipped")));
    // What you actually handed over, beside what it came to. The home figure
    // stays in the amount column so the column still lines up and still adds
    // up; the foreign one is the smaller note next to it.
    const fx = fxOf(f);
    if (fx) {
      const tag = el("span", "fx-paid", formatIn(fx.amount, fx.currency));
      tag.title = i18n.t("Paid {amount} at {rate} {home} per {currency}", { amount: formatIn(fx.amount, fx.currency), rate: String(fx.rate), home: homeCurrency(), currency: fx.currency });
      row.appendChild(tag);
    }
    const amt = el("span", "famount fnegative"
      + (fx && isProvisional(f) ? " is-provisional" : ""), formatMoney(f.amount));
    if (fx && isProvisional(f)) amt.title = i18n.t("Provisional — this project hasn't been converted yet");
    row.appendChild(amt);
    return row;
  }

  // The row's click and long-press, bound once per node and resolving the item
  // by id at click time — adopt() carries attributes across a refill but not
  // properties, so a captured item goes stale (see NOTES.md). The lookup goes
  // through getEffectiveFinanceEntries because a recurring occurrence is
  // generated, not stored, and so isn't in state.data.financeEntries.
  //
  // Whether a row is virtual is fixed for the life of its node: a generated
  // occurrence keys as `${rec.id}:${n}` and a real entry as a uid, so the two
  // key spaces are disjoint and a key never changes sides. That is what makes
  // it safe to decide here, at create time, whether to attach the long-press.
  function createFinanceRow(id, virtual) {
    const row = el("div", "entry finance-entry");
    row.dataset.id = id;
    row.onclick = () => {
      const f = getEffectiveFinanceEntries().find((x) => x.id === id);
      if (!f) return;
      if (f.virtual) {
        const rec = state.data.recurringExpenses.find((r) => r.id === f.recurringId);
        if (rec) openRecurringOccModal(rec, f);
        return;
      }
      if (state.bulk.active) { toggleBulkItem(id); return; }
      openFinanceModal(f);
    };
    if (!virtual) attachLongPressSelect(row, { id }, "finance");
    return row;
  }

  // The pill's contents: the project named once over the block, and its rows
  // reconciled inside. Nested reconcile rather than a rebuild, so a row that
  // stays in the same run keeps its node — which is what lets the month card
  // animate at all, and what keeps a long-press or an open bulk selection
  // from being torn out from under you.
  //
  // No amount in the head, deliberately. A run is a partial figure: a project
  // spans months and can be split in two within one, so a number here would
  // sit next to the month's project line in the breakdown and disagree with
  // it. The month's total is in the breakdown; the project's is in Summary.
  function fillProjectGroup(box, project, items) {
    const color = projectColorOf(project);
    // Alpha suffixes on the hex, the same trick the category chip uses
    // (`color + "22"`). A project colour that isn't a 6-digit hex — from
    // hand-edited JSON — makes these invalid, and the tints fall back to
    // their defaults: a pill with no colour rather than a broken card.
    box.style.setProperty("--proj-tint", color + "12");
    box.style.setProperty("--proj-head", color + "22");
    box.style.setProperty("--proj-edge", color + "59");
    const head = box.firstElementChild;
    const list = box.lastElementChild;

    const fresh = el("div", "proj-group-head");
    const dot = el("span", "dot");
    dot.style.background = color;
    fresh.appendChild(dot);
    const name = el("span", "proj-group-name", project);
    name.title = project;
    fresh.appendChild(name);
    // Straight into a new expense already on this project, the way a month
    // card's + opens one already on that month. A trip is entered as a run of
    // small expenses, so the shortest path from "I just paid for something"
    // to a saved row is the button that matters most on this header.
    const add = el("button", "proj-group-add", "+");
    add.type = "button";
    add.title = i18n.t("Add an expense to {project}", { project });
    add.setAttribute("aria-label", add.title);
    fresh.appendChild(add);
    // Opens the project itself, not the expense — the head names the group,
    // so tapping it is how you rename or recolour it.
    const edit = el("button", "proj-group-edit");
    edit.appendChild(ico("pencil"));
    edit.type = "button";
    edit.title = i18n.t("Edit {name}", { name: project });
    edit.setAttribute("aria-label", edit.title);
    fresh.appendChild(edit);
    adopt(head, fresh);
    // Bound after adopt: adopt() carries attributes, not properties, so a
    // handler set on a child that gets replaced goes with it. The buttons are
    // re-created every refill, so they are wired every refill.
    head.querySelector(".proj-group-edit").onclick = (ev) => {
      ev.stopPropagation();
      const p = projectByName(project);
      if (p) openProjectModal(p);
    };
    // The date comes from the month this pill is sitting in rather than
    // today: adding to a June trip from the June card should land in June.
    // openFinanceModal wants { year, month } — handing it the run's raw
    // "2026-06-04" produced an invalid date the input silently dropped —
    // and from there it behaves exactly like a month card's +, i.e. today
    // when the month is the current one and the 1st otherwise.
    head.querySelector(".proj-group-add").onclick = (ev) => {
      ev.stopPropagation();
      const first = (items[0] && items[0].date) || "";
      const m = /^(\d{4})-(\d{2})/.exec(first);
      openFinanceModal(null, m ? { year: +m[1], month: +m[2] } : undefined);
      fillProjectSelect($("#finProject"), project);
      // Re-run the currency offer now the project is set: fillProjectSelect
      // only changes the dropdown, and a new expense inherits its project's
      // currency from the same place the dropdown's own change handler does.
      $("#finProject").dispatchEvent(new Event("change", { bubbles: true }));
    };

    reconcile(list, items, {
      animate: true,
      keyOf: (f) => f.id,
      create: (f) => createFinanceRow(f.id, !!f.virtual),
      update: (node, f) => adopt(node, financeRow(f)),
    });
  }

  // A month's header plus its rows. financeRow encodes four bits of state in
  // its class string — skipped, and via the row's contents virtual and
  // overridden — and adopt() syncs the whole class attribute, so a reused node
  // loses the ones that no longer apply as well as gaining the ones that do.
  function fillFinanceMonthCard(card, key, label, monthItems, countedItems, onAdd) {
    const parts = [{ key: "__head", kind: "head", label, countedItems, monthItems, onAdd }];
    // Consecutive same-project rows become one pill. The key carries the run's
    // first row id, not just the project name: one project can have two runs
    // in a month (something non-project landed between them) and the two must
    // not share a key. The cost is that adding an expense *above* a run's
    // current head changes the key and rebuilds that pill rather than
    // animating it — cheap, and rare next to the alternative of colliding.
    for (const run of groupRunsByProject(monthItems)) {
      if (!run.project) {
        for (const f of run.items) parts.push({ key: f.id, kind: "row", item: f });
        continue;
      }
      parts.push({
        key: "proj:" + run.project + ":" + run.items[0].id,
        kind: "group", project: run.project, items: run.items,
      });
    }

    // Where the month's money went, above its total: one line per category
    // that actually has entries this month, largest first. Counted items only,
    // so the lines add up to the total under them (a skipped or paused
    // occurrence is in neither).
    // Off by setting means not computed either, not merely not shown: this
    // runs per month card on every render.
    const projectTotal = countedItems.reduce((sum, f) => sum + (f.project ? f.amount : 0), 0);
    const anyProvisional = countedItems.some(isProvisional);
    if (state.visual.ledgerMonthSummary !== "hide") {
      // A project's spending leaves its category lines and gets one of its
      // own, so every line here still sums to the total underneath. Counting
      // a Switzerland dinner under both "Food" and "Switzerland" would make
      // the breakdown add up to more than the month, which is the one thing a
      // breakdown has to get right.
      // Filtered to one category, its lines are its subcategories (0.288.0):
      // the month's whole breakdown is then that category, so splitting it
      // still adds up to the total.
      const parents = [...state.financeActiveCats].filter((k) => !k.includes(SUB_SEP));
      const bySub = parents.length === 1;
      const byCat = groupBy(countedItems.filter((f) => !f.project), (f) => (bySub ? catLabel(f) : f.category));
      const catRows = Object.keys(byCat)
        .map((name) => ({ name, color: financeColorOf(byCat[name][0].category), total: byCat[name].reduce((sum, f) => sum + f.amount, 0) }))
        .sort((a, b) => b.total - a.total || a.name.localeCompare(b.name));
      const byProj = groupBy(countedItems.filter((f) => f.project), (f) => f.project);
      const projRows = Object.keys(byProj)
        .map((name) => ({
          name, project: true,
          total: byProj[name].reduce((sum, f) => sum + f.amount, 0),
          provisional: byProj[name].some(isProvisional),
        }))
        .sort((a, b) => b.total - a.total || a.name.localeCompare(b.name));
      // Projects last regardless of size: they are the one-offs, and the
      // recurring shape of the month is what the category lines are for.
      const rows = catRows.concat(projRows);
      if (rows.length) parts.push({ key: "__cats", kind: "cats", catRows: rows });
    }
    parts.push({
      key: "__total", kind: "total", animKey: "fin-month-total:" + key,
      total: countedItems.reduce((sum, f) => sum + f.amount, 0),
      provisional: anyProvisional,
    });
    // Its own part rather than a third child of .month-total, which is a
    // two-column flex row — anything appended there lands beside the amount.
    //
    // Only when the month actually has both kinds of spending. The line is a
    // contrast — "of this total, this much was ordinary" — so a month that is
    // all project spending has nothing to contrast and used to say "₪0.00
    // excluding projects" on every card, which is loudest exactly when you
    // filter to Project and every month says it at once.
    const exTotal = countedItems.reduce((sum, f) => sum + (f.project ? 0 : f.amount), 0);
    if (projectTotal && exTotal) parts.push({ key: "__ex", kind: "ex", total: exTotal });

    reconcile(card, parts, {
      animate: true,
      keyOf: (part) => part.key,
      create: (part) => {
        if (part.kind === "head") return el("h3");
        if (part.kind === "cats") return el("div", "month-cats");
        if (part.kind === "ex") return el("div", "month-total-ex");
        if (part.kind === "total") {
          // Built once and updated in place, unlike the rest: the total counts
          // up over half a second, and rebuilding the span it animates would
          // cut that off on any render landing mid-flight. The ex-projects
          // line rides alongside rather than inside, for the same reason.
          const totalRow = el("div", "month-total");
          totalRow.appendChild(el("span", null, i18n.t("Total")));
          totalRow.appendChild(el("span", "famount fnegative"));
          return totalRow;
        }
        // The pill. Its head and list are kept across renders so the rows
        // inside reconcile rather than being rebuilt with the wrapper.
        if (part.kind === "group") {
          const box = el("div", "proj-group");
          box.appendChild(el("div", "proj-group-head"));
          box.appendChild(el("div", "proj-group-list"));
          return box;
        }
        return createFinanceRow(part.item.id, !!part.item.virtual);
      },
      update: (node, part) => {
        if (part.kind === "total") {
          animatedNumberText(node.lastChild, part.animKey, part.total, formatMoney);
          node.classList.toggle("is-provisional", !!part.provisional);
          node.title = part.provisional
            ? i18n.t("Includes provisional figures — a project here hasn't been converted yet") : "";
          return;
        }
        if (part.kind === "ex") {
          node.textContent = i18n.t("{amount} excluding projects", { amount: formatMoney(part.total) });
          return;
        }
        if (part.kind === "cats") {
          const cats = el("div", "month-cats");
          for (const c of part.catRows) {
            const row = el("div", "month-cat" + (c.project ? " is-project" : "")
              + (c.provisional ? " is-provisional" : ""));
            const dot = el("span", "dot");
            dot.style.background = c.project ? projectColorOf(c.name) : c.color;
            row.appendChild(dot);
            const name = el("span", "month-cat-name", c.name);
            name.title = c.name;
            row.appendChild(name);
            row.appendChild(el("span", "famount", formatMoney(c.total)));
            cats.appendChild(row);
          }
          adopt(node, cats);
          return;
        }
        if (part.kind === "group") {
          fillProjectGroup(node, part.project, part.items);
          return;
        }
        adopt(node, part.kind === "head"
          ? monthCardHeader(part.label, part.countedItems.length,
              part.monthItems.filter((f) => !f.virtual), { onAdd: part.onAdd })
          : financeRow(part.item));
      },
    });
  }

  // ---------- Summary view ----------
  function renderFinanceStats(root) {
    if (!state.data.financeEntries.length && !state.data.recurringExpenses.length) {
      root.appendChild(emptyState({
        glyph: currencyGlyph(),
        title: i18n.t("No expenses yet"),
        body: i18n.t("Track an expense and LifeLog starts building your monthly summary, category breakdown and spend trend."),
        action: i18n.t("Add expense"),
        onAction: () => openFinanceModal(null),
        hint: i18n.t("Recurring expenses can generate their entries automatically."),
      }));
      return;
    }
    // Skipped occurrences are excluded here (unlike the Ledger, which still
    // lists them faded out) — Stats has no per-row list, only aggregates,
    // and a skipped month was never really spent.
    const items = getFilteredFinance().filter((f) => !f.skipped);
    if (!items.length) {
      root.appendChild(emptyState(i18n.t("No expenses match your filters.")));
      return;
    }

    const expense = items.reduce((s, f) => s + f.amount, 0);

    const big = el("div", "card");
    big.appendChild(el("h2", null, i18n.t("Expenses")));
    const bigRow = el("div", "stat-big");
    bigRow.appendChild(moneyStatItem(expense, i18n.t("total"), "var(--expense)"));
    big.appendChild(bigRow);
    root.appendChild(big);
    renderFinanceHighlights(root, items);
    renderFinancePaceCard(root);

    const grid = el("div", "stats-grid");
    grid.appendChild(financeCategoryCard(i18n.t("By category"), items));

    const yearCard = el("div", "card");
    yearCard.appendChild(el("h2", null, i18n.t("By year")));
    const yearTotals = {};
    for (const f of items) {
      const y = financeYearOf(f);
      yearTotals[y] = (yearTotals[y] || 0) + f.amount;
    }
    const yearMax = Math.max(1, ...Object.values(yearTotals));
    Object.keys(yearTotals).sort((a, b) => b - a)
      .forEach((y) => yearCard.appendChild(barRow(y, yearTotals[y], yearMax, "var(--accent)", null, formatMoney)));
    grid.appendChild(yearCard);

    root.appendChild(grid);

    renderFinanceMonthCard(root, items);
    renderFinanceTrendCard(root, items);
    renderProjectsCard(root, items);
    renderRecurringSplitCard(root, items);
    renderTopExpensesCard(root, items);
  }

  // What each project cost in total — the number the whole feature exists to
  // give back. Before this you wrote one lump "Switzerland 10,000" entry and
  // had the figure but none of the detail; now the detail adds up to it.
  //
  // A project with no spending yet has nothing to show here. It is a name you
  // can pick in the expense form, and it appears the moment it costs
  // something.
  function renderProjectsCard(root, items) {
    const projects = state.data.projects || [];
    if (!projects.length) return;
    const byProj = groupBy(items.filter((f) => f.project), (f) => f.project);
    const rows = projects
      .map((p) => {
        const own = byProj[p.name] || [];
        return { p, total: own.reduce((sum, f) => sum + f.amount, 0), n: own.length };
      })
      .filter((r) => r.n)
      .sort((a, b) => b.total - a.total || a.p.name.localeCompare(b.p.name));
    if (!rows.length) return;

    const card = el("div", "card");
    // Every card in this stack sets its own top margin inline. Forgetting it
    // is invisible in code and obvious on screen — this one did, and sat flush
    // against Spend trend looking like an overlap. The uniform-gap check in
    // test/panelgaps is what makes the next omission fail rather than ship.
    card.style.marginTop = "20px";
    card.appendChild(el("h2", null, i18n.t("Projects")));
    const max = Math.max(1, ...rows.map((r) => r.total));
    for (const r of rows) {
      const line = el("div", "proj-stat");
      const bar = barRow(r.p.name, r.total, max, r.p.color, null, formatMoney);
      line.appendChild(bar);
      line.appendChild(el("div", "proj-stat-meta", i18n.tn(r.n, "{n} expense", "{n} expenses")));
      // Same target as the pill's ✎ — one place to rename, recolour or redate.
      line.onclick = () => openProjectModal(r.p);
      card.appendChild(line);
    }
    root.appendChild(card);
  }

  // Monthly spend totals keyed by year*12+(month-1) so consecutive calendar
  // months are consecutive integers.
  function financeMonthlyTotals(items) {
    const totals = {};
    for (const f of items) {
      // Projects are left out: a holiday is not part of the shape of a normal
      // month, and letting one through makes the average, the trend line and
      // "biggest month" answer a question nobody asked. The Ledger still
      // counts them — that is where you go to see what actually left your
      // account.
      if (f.project) continue;
      const k = financeYearOf(f) * 12 + (financeMonthOf(f) - 1);
      totals[k] = (totals[k] || 0) + f.amount;
    }
    return totals;
  }
  function monthKeyLabel(k, shortYear) {
    const y = Math.floor(k / 12);
    return MONTHS[(k % 12) + 1].slice(0, 3) + " " + (shortYear ? "'" + String(y).slice(2) : y);
  }

  // At-a-glance Ledger insights, mirroring the Journal Stats "Highlights"
  // card: real average over the months you actually spent (not total/12),
  // the single biggest month, the top spending category, and this calendar
  // year vs last. Monthly figures skip project spending; the year-over-year
  // delta counts everything.
  function renderFinanceHighlights(root, items) {
    if (items.length < 2) return;
    const monthTotals = financeMonthlyTotals(items);
    const monthKeys = Object.keys(monthTotals).map(Number);

    const catTotals = {};
    for (const f of items) catTotals[f.category] = (catTotals[f.category] || 0) + f.amount;
    const topCat = Object.keys(catTotals).sort((a, b) => catTotals[b] - catTotals[a])[0];

    const thisYear = new Date().getFullYear();
    const yearTotal = (y) => items.filter((f) => financeYearOf(f) === y).reduce((s, f) => s + f.amount, 0);
    const lastYear = yearTotal(thisYear - 1);
    const delta = yearTotal(thisYear) - lastYear;

    const card = el("div", "card");
    card.style.marginTop = "20px";
    card.appendChild(el("h2", null, i18n.t("Highlights")));
    const row = el("div", "stat-big");

    if (monthKeys.length) {
      const avg = monthKeys.reduce((s, k) => s + monthTotals[k], 0) / monthKeys.length;
      row.appendChild(moneyStatItem(avg, i18n.t("avg / month"), "var(--expense)"));
      let bigK = monthKeys[0];
      for (const k of monthKeys) if (monthTotals[k] > monthTotals[bigK]) bigK = k;
      row.appendChild(moneyStatItem(monthTotals[bigK], i18n.t("biggest ({month})", { month: monthKeyLabel(bigK, false) }), "var(--expense)"));
    }

    // Top category — a text (not money) stat, tinted to the category.
    const catItem = el("div", "item");
    const catN = el("div", "n", topCat);
    catN.style.color = financeColorOf(topCat);
    catItem.appendChild(catN);
    catItem.appendChild(el("div", "l", i18n.t("top category")));
    row.appendChild(catItem);

    // This calendar year vs last — a signed money delta (formatMoney already
    // prefixes "-" for negatives; add a leading "+" when spend went up).
    // Nothing spent last year: the comparison would be with zero.
    if (lastYear) {
      const dItem = el("div", "item");
      dItem.appendChild(el("div", "n", (delta > 0 ? "+" : "") + formatMoney(delta)));
      dItem.appendChild(el("div", "l", i18n.t("vs {year}", { year: String(thisYear - 1) })));
      row.appendChild(dItem);
    }

    card.appendChild(row);
    root.appendChild(card);
  }

  // "<Month> so far" (0.309.0): each category's spend against its usual
  // month, with where it's heading. Follows the category chips (one
  // category picked: its subcategories) but not the year chips, which
  // would only hide the month it's about.
  function renderFinancePaceCard(root) {
    const now = new Date(); now.setHours(0, 0, 0, 0);
    if (state.financeActiveYears.size && !state.financeActiveYears.has(now.getFullYear())) return;
    const monthEnd = new Date(now.getFullYear(), now.getMonth() + 1, 0);
    const catOk = financeCatTest();
    const rows = [...state.data.financeEntries,
      ...(state.data.recurringExpenses || []).flatMap((r) => planCharges(r, monthEnd))]
      .filter((f) => !catOk || catOk(f));
    const parents = [...state.financeActiveCats].filter((k) => !k.includes(SUB_SEP));
    const bySub = parents.length === 1;
    const pace = monthPace(rows, todayStr(), (f) => (bySub ? catLabel(f) : f.category));
    if (!pace || !pace.lines.length) return;
    const lines = pace.lines.slice(0, 6);
    const max = Math.max(1, ...lines.map((l) => Math.max(l.spent, l.usual, l.projected || 0)));

    const card = el("div", "card pace-card");
    card.style.marginTop = "20px";
    const h2 = el("h2", null);
    h2.appendChild(window.LifeLogIcons.labelled("activity", i18n.t("{month} so far", { month: MONTHS[now.getMonth() + 1] })));
    h2.appendChild(el("span", "pace-day", i18n.t("day {day} of {days}", { day: pace.day, days: pace.daysIn })));
    card.appendChild(h2);
    const legend = el("div", "pace-legend");
    legend.appendChild(el("span", "pace-key pace-key-spent", i18n.t("spent")));
    if (pace.judged) legend.appendChild(el("span", "pace-key pace-key-proj", i18n.t("heading for")));
    legend.appendChild(el("span", "pace-key pace-key-usual", pace.months === 1 ? i18n.t("last month") : i18n.t("usual month ({n}-month average)", { n: pace.months })));
    card.appendChild(legend);
    const whole = (n) => moneyWhole(Math.round(n));
    for (const l of lines) {
      const color = financeColorOf(l.sample ? l.sample.category : l.name);
      const row = el("div", "pace-row" + (l.over ? " is-over" : ""));
      const name = el("span", "pace-name");
      const dot = el("span", "dot");
      dot.style.background = color;
      name.appendChild(dot);
      name.appendChild(document.createTextNode(bySub && l.sample ? (l.sample.subcategory || i18n.t("Only {category}", { category: l.sample.category })) : l.name));
      row.appendChild(name);
      let say;
      if (!pace.judged) say = i18n.t("{spent} so far · usually {usual}", { spent: whole(l.spent), usual: whole(l.usual) });
      else if (l.over) say = l.usual > 0 ? i18n.t("{projected} by month end · usually {usual}", { projected: whole(l.projected), usual: whole(l.usual) }) : i18n.t("{projected} by month end · new this month", { projected: whole(l.projected) });
      else if (!l.spent && !l.projected) say = i18n.t("Nothing yet · usually {usual}", { usual: whole(l.usual) });
      else say = i18n.t("On track · usually {usual}", { usual: whole(l.usual) });
      const val = el("span", "pace-say");
      if (l.over) val.appendChild(ico("trending-up"));
      val.appendChild(el("span", null, say));
      row.appendChild(val);
      const bar = el("span", "pace-bar");
      if (pace.judged) {
        const proj = el("span", "pace-proj");
        proj.style.width = Math.min(100, (l.projected / max) * 100) + "%";
        proj.style.background = color;
        bar.appendChild(proj);
      }
      const spent = el("span", "pace-spent");
      spent.style.width = Math.min(100, (l.spent / max) * 100) + "%";
      spent.style.background = color;
      bar.appendChild(spent);
      if (l.usual > 0) {
        const mark = el("span", "pace-usual");
        mark.style.insetInlineStart = Math.min(100, (l.usual / max) * 100) + "%";
        bar.appendChild(mark);
      }
      bar.setAttribute("aria-hidden", "true");
      row.appendChild(bar);
      card.appendChild(row);
    }
    card.appendChild(el("p", "hint", pace.judged
      ? i18n.t("Flagged when a category is heading 25% or more over its usual month. Bills count at their price; trips and other projects are left out.")
      : i18n.t("Where each category is heading shows from day {day}.", { day: PACE.fromDay })));
    root.appendChild(card);
  }

  // Recent spend trend — the last up to 12 calendar months on one continuous
  // timeline (unlike "By month", which is a single year), so the trajectory
  // is visible at a glance. Empty months inside the window show a zero bar so
  // gaps read as gaps rather than being silently skipped.
  function renderFinanceTrendCard(root, items) {
    const monthTotals = financeMonthlyTotals(items);
    const keys = Object.keys(monthTotals).map(Number);
    if (keys.length < 2) return; // a single month isn't a trend
    const end = Math.max(...keys);
    const start = Math.max(Math.min(...keys), end - 11);
    const card = el("div", "card");
    card.style.marginTop = "20px";
    card.appendChild(el("h2", null, i18n.t("Spend trend")));
    const window = [];
    for (let k = start; k <= end; k++) window.push(k);
    const max = Math.max(1, ...window.map((k) => monthTotals[k] || 0));
    for (const k of window) {
      card.appendChild(barRow(monthKeyLabel(k, true), monthTotals[k] || 0, max, "var(--expense)", null, formatMoney));
    }
    root.appendChild(card);
  }

  // Builds the "By category" breakdown card (bar per category, sorted by total).
  function financeCategoryCard(title, catItems) {
    const card = el("div", "card");
    card.appendChild(el("h2", null, title));
    const totals = {};
    const counts = {};
    for (const f of catItems) {
      totals[f.category] = (totals[f.category] || 0) + f.amount;
      counts[f.category] = (counts[f.category] || 0) + 1;
    }
    let order = state.data.financeCategories.map((c) => c.name).filter((n) => totals[n]);
    for (const n of Object.keys(totals)) if (!order.includes(n)) order.push(n);
    const max = Math.max(1, ...Object.values(totals));
    // A category whose expenses use its subcategories (0.288.0) gets a bar
    // per sub under its own, and one for the rest, so the lines under it add
    // up to it. One that uses none looks exactly as before.
    const bySub = {};
    for (const f of catItems) {
      const t = bySub[f.category] || (bySub[f.category] = {});
      const k = f.subcategory || "";
      t[k] = t[k] || { total: 0, n: 0 };
      t[k].total += f.amount;
      t[k].n++;
    }
    order.sort((a, b) => totals[b] - totals[a]).forEach((n) => {
      card.appendChild(barRow(n, totals[n], max, financeColorOf(n), counts[n], formatMoney, i18n.t("entries")));
      const t = bySub[n];
      if (!t || !Object.keys(t).some((k) => k)) return;
      Object.keys(t).sort((a, b) => (!a) - (!b) || t[b].total - t[a].total).forEach((k) => {
        const row = barRow(k || i18n.t("No subcategory"), t[k].total, max, financeColorOf(n) + "99", t[k].n, formatMoney, i18n.t("entries"));
        row.classList.add("is-sub");
        card.appendChild(row);
      });
    });
    return card;
  }

  const ledgerSort = () => state.data.settings.ledgerSort || DEFAULT_SETTINGS.ledgerSort;

  function ledgerToolbar() {
    const bar = el("div", "timeline-toolbar");
    bar.appendChild(sortSelect("ledger", ledgerSort(), async (value) => {
      state.data.settings.ledgerSort = value;
      render();
      await persist();
    }));
    return bar;
  }

  // createdAt is the tie-break in every case, not id: ids are regenerated on
  // every multi-device sync and would reshuffle same-date or same-amount rows
  // arbitrarily. It keeps the display order deterministic across renders and
  // merges alike.
  function financeRowSort(sort) {
    const added = (a, b) => (b.createdAt || "").localeCompare(a.createdAt || "");
    if (sort === "largest") return (a, b) => b.amount - a.amount || added(a, b);
    if (sort === "smallest") return (a, b) => a.amount - b.amount || added(a, b);
    if (sort === "oldest") return (a, b) => a.date.localeCompare(b.date) || -added(a, b);
    return (a, b) => b.date.localeCompare(a.date) || added(a, b);
  }

  const monthSortAsc = (a, b) => +a - +b;

  // Real per-month expense total, replacing the old flat
  // yearTotal/12 "Per month average" — one year at a time via a tab
  // picker, same pattern as the Journal Stats "That year in numbers" card.
  function renderFinanceMonthCard(root, items) {
    const allYears = [...new Set(items.map(financeYearOf))].sort((a, b) => b - a);
    if (!allYears.length) return;
    if (!state.financeStatsYear || !allYears.includes(state.financeStatsYear)) state.financeStatsYear = allYears[0];

    const card = el("div", "card");
    card.style.marginTop = "20px";
    card.appendChild(el("h2", null, i18n.t("By month")));

    const yearNav = el("div", "yir-years");
    for (const y of allYears) {
      const btn = el("button", "yir-year-btn" + (y === state.financeStatsYear ? " active" : ""), String(y));
      btn.type = "button";
      btn.onclick = () => { state.financeStatsYear = y; render(); };
      yearNav.appendChild(btn);
    }
    card.appendChild(yearNav);

    const yearItems = items.filter((f) => financeYearOf(f) === state.financeStatsYear);
    const byMonth = groupBy(yearItems, financeMonthOf);
    Object.keys(byMonth).sort(monthSortAsc).forEach((m) => {
      const total = byMonth[m].reduce((s, f) => s + f.amount, 0);
      card.appendChild(financeMoneyRow(MONTHS[+m], total));
    });
    root.appendChild(card);
  }

  // Total spent this period through each recurring expense, broken out
  // individually (largest first) rather than lumped into one bucket.
  function renderRecurringSplitCard(root, expenseItems) {
    const recurring = expenseItems.filter((f) => f.virtual);
    if (!recurring.length) return;
    // One bar per bill, not per plan: a price change or a merge splits a bill
    // into a chain of plans, and its charges add up under the latest one.
    const all = state.data.recurringExpenses || [];
    const headOf = new Map();
    const billOf = (id) => {
      if (!headOf.has(id)) {
        const rec = all.find((r) => r.id === id);
        const chain = rec ? planChain(all, rec) : [];
        headOf.set(id, chain.length ? chain[chain.length - 1].id : id);
      }
      return headOf.get(id);
    };
    const byRec = groupBy(recurring, (f) => billOf(f.recurringId));
    const rows = Object.keys(byRec).map((id) => {
      const group = byRec[id];
      const rec = state.data.recurringExpenses.find((r) => r.id === id);
      const label = (rec && (rec.note || rec.category)) || group[0].note || group[0].category;
      const color = financeColorOf((rec && rec.category) || group[0].category);
      return { label, color, total: group.reduce((s, f) => s + f.amount, 0), count: group.length };
    }).sort((a, b) => b.total - a.total);

    const card = el("div", "card");
    card.style.marginTop = "20px";
    card.appendChild(el("h2", null, i18n.t("Recurring")));
    const max = Math.max(1, ...rows.map((r) => r.total));
    rows.forEach((r) => card.appendChild(barRow(r.label, r.total, max, r.color, r.count, formatMoney, i18n.t("entries"))));
    root.appendChild(card);
  }

  // Top 5 largest single expense transactions in the filtered range.
  // A recurring charge counts once, as the year's total of it: five
  // "Netflix" rows said less than one.
  function renderTopExpensesCard(root, expenseItems) {
    const single = expenseItems.filter((f) => !f.recurringId);
    const byRec = groupBy(expenseItems.filter((f) => f.recurringId), (f) => f.recurringId);
    const grouped = Object.values(byRec).map((group) => ({
      ...group[0], amount: group.reduce((s, f) => s + f.amount, 0), count: group.length,
    }));
    const top = single.concat(grouped).sort((a, b) => b.amount - a.amount).slice(0, 5);
    if (!top.length) return;
    const card = el("div", "card");
    card.style.marginTop = "20px";
    card.appendChild(el("h2", null, i18n.t("Top expenses")));
    const max = Math.max(1, ...top.map((f) => f.amount));
    top.forEach((f) => {
      const label = f.note || f.category;
      const row = barRow(label, f.amount, max, financeColorOf(f.category), f.count > 1 ? f.count : null, formatMoney, i18n.t("charges"));
      row.querySelector(".lbl").title = f.project ? label + " · " + f.project : label;
      card.appendChild(row);
      // The biggest expenses of a year are usually the trip ones, and "which
      // trip" is the first thing you want to know about them. On its own line
      // rather than inside the label: .bar-row is a grid whose label column
      // is 120px and ellipsised, so anything appended there is invisible.
      if (f.project) {
        const tag = el("div", "top-proj");
        const dot = el("span", "dot");
        dot.style.background = projectColorOf(f.project);
        tag.appendChild(dot);
        tag.appendChild(document.createTextNode(f.project));
        card.appendChild(tag);
      }
    });
    root.appendChild(card);
  }

  function moneyStatItem(n, l, color) {
    const i = el("div", "item");
    const nEl = el("div", "n");
    if (color) nEl.style.color = color;
    animatedNumberText(nEl, "finstat:" + l, n, formatMoney);
    i.appendChild(nEl);
    i.appendChild(el("div", "l", l));
    return i;
  }
  function financeMoneyRow(label, amount) {
    const row = el("div", "month-total");
    row.appendChild(el("span", null, String(label)));
    row.appendChild(el("span", "famount fnegative", formatMoney(amount)));
    return row;
  }

  // ---------- finance entries ----------
  // Only an existing entry can seed a recurring template — there is nothing
  // for a schedule to anchor to until the expense has a date of its own.
  function applyFinanceModalUI() {
    $("#makeRecurringBtn").hidden = !$("#financeId").value;
  }
  // Quick-adding into a month card should default to today's actual date
  // when that card is the current month (matches what the plain "+" button
  // already does) — only falls back to the 1st of the month when the
  // preset month isn't the current one, since "today" wouldn't be in it.
  function presetDateStr(presetDate) {
    const now = new Date();
    if (presetDate.year === now.getFullYear() && presetDate.month === now.getMonth() + 1) return todayStr();
    return `${presetDate.year}-${String(presetDate.month).padStart(2, "0")}-01`;
  }
  // "add-expense?amount=45.90&currency=ILS&note=Starbucks&date=2026-10-04"
  // (0.238.0): a Google Wallet payment tapped on Android, or an iOS Shortcut
  // opening lifelog://action/add-expense?… The amount may bring its own
  // currency ("₪45.90"), as a Shortcut's Amount does.
  function expensePrefill(query) {
    const q = new URLSearchParams(String(query || ""));
    const out = {};
    const raw = String(q.get("amount") || "").trim();
    const pasted = /^\d+(\.\d+)?$/.test(raw) ? { amount: raw, currency: null } : parsePastedAmount(raw);
    if (pasted && +pasted.amount > 0) out.amount = pasted.amount;
    const code = String(q.get("currency") || "").toUpperCase();
    const currency = CURRENCY_SYMBOLS[code] ? code : pasted && pasted.currency;
    if (currency) out.currency = currency;
    const date = q.get("date") || "";
    if (/^\d{4}-\d{2}-\d{2}$/.test(date)) out.date = date;
    const note = String(q.get("note") || "").trim().slice(0, 200);
    if (note) out.note = note;
    return out;
  }

  // Category memory (0.309.0): a new expense whose note matches one filed
  // before takes that filing (category and subcategory) as you type, and
  // says so under the note. Once you pick a category yourself it's yours
  // and typing leaves it alone; a note that stops matching puts back the
  // category the form opened with.
  let finCatChosen = false;
  let finCatDefault = "";
  function suggestFinanceCategory() {
    const hint = $("#finCatHint");
    if ($("#financeId").value || finCatChosen) return false;
    const note = $("#finNote").value;
    const hit = window.LifeLogWidgets.filingFor(state.data, note);
    if (!hit) {
      if (!hint.hidden) $("#finCategory").value = finCatDefault;
      hint.hidden = true;
      return false;
    }
    $("#finCategory").value = subKey(hit.category, hit.subcategory);
    $("#finCategory").dataset.prevValue = $("#finCategory").value;
    hint.replaceChildren(ico("history"), document.createTextNode(
      i18n.t("{category}, as your last “{note}” on {date}", { category: catLabel(hit), note: note.trim(), date: Dates().day(hit.date) })));
    hint.hidden = false;
    return true;
  }

  function openFinanceModal(entry, presetDate, prefill) {
    const editing = !!entry;
    $("#financeModalTitle").textContent = editing ? i18n.t("Edit expense") : i18n.t("Add expense");
    $("#financeId").value = editing ? entry.id : "";
    $("#finDate").value = editing ? entry.date
      : (presetDate ? presetDateStr(presetDate) : todayStr());
    $("#finAmount").value = editing ? entry.amount : "";
    fillCategorySelect($("#finCategory"), state.data.financeCategories,
      editing ? subKey(entry.category, entry.subcategory) : (state.data.financeCategories[0] && state.data.financeCategories[0].name));
    // An existing entry keeps whatever it has, including none. A new one is
    // offered the project whose range covers its date — preselected in a
    // visible dropdown, never applied silently.
    // A new expense starts on no project. The date-range offer still runs,
    // but only when you actually pick a date — opening the form on today's
    // date and finding a trip already filled in was too eager.
    const preset = editing ? (entry.project || "") : "";
    fillProjectSelect($("#finProject"), preset);
    // An existing entry shows what it was saved with. A new one inherits its
    // project's currency and rough rate, which is the whole point of setting
    // them on the project: you pick "Switzerland" and stop thinking about it.
    const pfx = preset ? projectFx(preset) : null;
    const fx = editing ? fxOf(entry) : null;
    fillCurrencySelect($("#finCurrency"), fx ? fx.currency : (pfx && pfx.currency) || homeCurrency());
    $("#finRate").value = fx ? fx.rate : ((pfx && pfx.rate) || "");
    // The amount field shows what you paid, not the converted figure — it is
    // the number you have in front of you.
    if (editing && fx) $("#finAmount").value = fx.amount;
    applyFinanceCurrencyUI();
    $("#finNote").value = editing ? (entry.note || "") : "";
    finCatChosen = false;
    finCatDefault = $("#finCategory").value;
    $("#finCatHint").hidden = true;
    if (!editing && prefill) {
      if (prefill.date) $("#finDate").value = prefill.date;
      if (prefill.currency) fillCurrencySelect($("#finCurrency"), prefill.currency);
      if (prefill.amount) $("#finAmount").value = prefill.amount;
      if (prefill.note) {
        $("#finNote").value = prefill.note;
        if (!suggestFinanceCategory()) $("#finCategory").value = window.LifeLogWidgets.categoryFor(state.data, prefill.note);
      }
      applyFinanceCurrencyUI();
    }
    $("#deleteFinanceBtn").hidden = !editing;
    applyFinanceModalUI();
    $("#financeModal").hidden = false;
    markAutoRate($("#finRate"), "");
    delete $("#finRate").dataset.autoKey;
    delete $("#finRate").dataset.autoFailed;
    autoFinanceRate();
  }

  const ADD_PROJECT_OPTION = "__add_project__";

  // Home first, then the rest alphabetically — the list is long enough that
  // hunting for your own currency at the bottom of it would be silly. It
  // used to carry a "(yours)" suffix, which a 119px select cut to "(yo"
  // (0.273.0); first and preselected says the same thing.
  function currencyOptions() {
    const home = homeCurrency();
    const codes = Object.keys(CURRENCY_SYMBOLS).filter((c) => c !== home).sort();
    return [home, ...codes].map((c) => {
      // Several codes are their own symbol (CHF, CA$ is not but CHF is), and
      // "CHF · CHF" reads as a bug rather than as a currency.
      const sym = CURRENCY_SYMBOLS[c];
      const shown = sym && sym !== c ? c + " · " + sym : c;
      return { value: c, label: shown };
    });
  }

  function fillCurrencySelect(sel, val) {
    fillSelect(sel, currencyOptions(), val || homeCurrency());
  }

  // Rate, amount and the running "= ₪X" under them, refreshed together. The
  // rate row only exists for a foreign currency, so an ordinary expense sees
  // the form it has always seen.
  // The selected project, but only when it actually supplies this expense's
  // rate — same currency, rate set. That is the case where the rate is not
  // yours to type.
  function ratingProject() {
    const name = $("#finProject").value;
    const fx = projectFx(name);
    return fx && fx.currency === $("#finCurrency").value ? { name, rate: fx.rate } : null;
  }

  function applyFinanceCurrencyUI() {
    const code = $("#finCurrency").value;
    const foreign = code && code !== homeCurrency();
    const from = foreign ? ratingProject() : null;
    // Home currency: no rate, nothing to say. Foreign but the project already
    // has a rate: it is used, and shown in the preview line below rather than
    // as a box asking to be filled in — you said "Switzerland is in CHF at
    // 3.9" once and shouldn't be asked again per expense. Foreign with no
    // project rate: the box, because nobody else knows the number.
    $("#finRateLabel").hidden = !foreign || !!from;
    if (from) $("#finRate").value = from.rate;
    const preview = $("#finFxPreview");
    if (!foreign) { preview.hidden = true; return; }
    const amount = readAmount("#finAmount");
    const rate = parseFloat($("#finRate").value);
    if (!isFinite(rate) || rate <= 0) {
      preview.textContent = i18n.t("1 {currency} = how many {home}?", { currency: code, home: homeCurrency() });
      preview.hidden = false;
      return;
    }
    const at = " " + i18n.t("at {rate} {home} per {currency}", { rate: String(rate), home: homeCurrency(), currency: code })
      + (from ? " " + i18n.t("(from {project})", { project: from.name }) : "") + fxNote(code, rate);
    preview.textContent = amount
      ? formatIn(amount, code) + " = " + formatMoney(amount * rate) + at
      : i18n.t("Converted") + at;
    preview.hidden = false;
  }

  // The recurring form's version of the same three controls. Deliberately
  // simpler than the expense form's: a plan has no single date, so there is
  // no project rate to inherit and no one day to look up — the rate typed
  // here is the fallback a date without a frozen rate of its own uses, and
  // the preview says so rather than pretending it is a settled figure.
  function applyRecurringCurrencyUI() {
    const code = $("#recCurrency").value;
    const foreign = code && code !== homeCurrency();
    $("#recRateLabel").hidden = !foreign;
    const preview = $("#recFxPreview");
    if (!foreign) { preview.hidden = true; return; }
    const amount = readAmount("#recAmount");
    const rate = parseFloat($("#recRate").value);
    if (!isFinite(rate) || rate <= 0) {
      preview.textContent = i18n.t("1 {currency} = how many {home}?", { currency: code, home: homeCurrency() });
      preview.hidden = false;
      return;
    }
    const at = " " + i18n.t("at {rate} {home} per {currency}", { rate: String(rate), home: homeCurrency(), currency: code }) + fxNote(code, rate);
    preview.textContent = (amount
      ? formatIn(amount, code) + " = " + formatMoney(amount * rate) + at
      : i18n.t("Converted") + at)
      + " — " + i18n.t("used for any date without a rate of its own. “Look up past rates” freezes one per charge.");
    preview.hidden = false;
  }

  // Whenever the project changes — by your hand or by the date picking one —
  // the expense adopts that project's currency and rough rate. The project is
  // the strongest available signal about what currency you are spending in,
  // and having chosen "Switzerland" you should not then have to say "CHF" as
  // well. A currency you set yourself after that stands, until the project
  // changes again.
  function inheritProjectCurrency() {
    const fx = projectFx($("#finProject").value);
    fillCurrencySelect($("#finCurrency"), fx ? fx.currency : homeCurrency());
    $("#finRate").value = fx ? fx.rate : "";
    applyFinanceCurrencyUI();
  }

  // What currency a project is being spent in, read off the expenses already
  // in it rather than declared on the project. The most recently added
  // foreign one wins: it is the rate you last decided was right, and on a
  // trip that is the one you want the next expense to use.
  //
  // This is why a project has no currency field. The expenses carry the
  // money; asking you to declare it twice would be asking you to keep two
  // answers in step.
  function projectFx(name) {
    if (!name) return null;
    let best = null;
    for (const f of state.data.financeEntries) {
      if (f.project !== name || !f.currency || !f.rate) continue;
      if (!best || (f.createdAt || "") > (best.createdAt || "")) best = f;
    }
    return best ? { currency: best.currency, rate: best.rate } : null;
  }

  function fillProjectSelect(sel, val) {
    fillSelect(sel, [{ value: "", label: i18n.t("No project") }]
      .concat((state.data.projects || []).map((p) => ({ value: p.name, label: p.name })))
      .concat([{ value: ADD_PROJECT_OPTION, label: i18n.t("+ New project…") }]), val || "");
    sel.dataset.prevValue = val || "";
  }

  function closeFinanceModal() { $("#financeModal").hidden = true; }

  async function saveFinanceFromForm(ev) {
    ev.preventDefault();
    const id = $("#financeId").value;
    const date = $("#finDate").value;
    const typed = readAmount("#finAmount");
    const category = $("#finCategory").value;
    const project = $("#finProject").value === ADD_PROJECT_OPTION ? "" : $("#finProject").value;
    const note = $("#finNote").value.trim();
    const code = $("#finCurrency").value;
    const foreign = code && code !== homeCurrency();
    const rate = foreign ? parseFloat($("#finRate").value) : 0;
    if (!date) return;
    if (!typed) { amountMissing(); return; }
    if (foreign && (!isFinite(rate) || rate <= 0)) {
      toast(i18n.t("Give a rate for {currency}, or switch back to {home}", { currency: code, home: homeCurrency() }), true);
      return;
    }
    // What gets stored in `amount` is always the home figure. See the note on
    // CURRENCY_SYMBOLS for why that direction and not the other.
    const amount = foreign ? Math.round(typed * rate * 100) / 100 : typed;
    // rateConfirmed is Convert's to set, never the form's: a rate you type
    // when adding a trip expense is exactly the guess Convert exists to
    // settle. An edit that leaves the rate alone keeps whatever settlement
    // the expense already had; changing the rate re-opens the question.
    const prev = id ? state.data.financeEntries.find((x) => x.id === id) : null;
    const keepConfirmed = !!(prev && prev.rateConfirmed && prev.currency === code && +prev.rate === rate);
    const fxFields = foreign
      ? { currency: code, fxAmount: typed, rate, rateConfirmed: keepConfirmed || null }
      : { currency: null, fxAmount: null, rate: null, rateConfirmed: null };
    if (id) {
      const f = state.data.financeEntries.find((x) => x.id === id);
      Object.assign(f, { date, amount });
      setCategoryFrom(f, category);
      if (note) f.note = note; else delete f.note;
      if (project) f.project = project; else delete f.project;
      for (const [k, v] of Object.entries(fxFields)) { if (v == null) delete f[k]; else f[k] = v; }
    } else {
      const item = { id: uid(), date, amount, createdAt: new Date().toISOString() };
      setCategoryFrom(item, category);
      if (note) item.note = note;
      if (project) item.project = project;
      for (const [k, v] of Object.entries(fxFields)) if (v != null) item[k] = v;
      state.data.financeEntries.push(item);
    }
    closeFinanceModal();
    buildYearFilter();
    render();
    await persist();
    toast(id ? i18n.t("Expense updated") : i18n.t("Expense added"));
  }

  async function deleteCurrentFinanceEntry() {
    const id = $("#financeId").value;
    if (!id) return;
    // Acts at once and offers Undo (DESIGN.md §7), like every other delete.
    const list = state.data.financeEntries;
    const at = list.findIndex((x) => x.id === id);
    if (at < 0) return;
    const gone = list[at];
    state.data.financeEntries = list.filter((x) => x.id !== id);
    closeFinanceModal();
    buildYearFilter();
    render();
    await persist();
    toast(i18n.t("Expense deleted"), false, {
      label: i18n.t("Undo"),
      onClick: async () => {
        if (state.data.financeEntries.some((x) => x.id === id)) return;
        state.data.financeEntries.splice(Math.min(at, state.data.financeEntries.length), 0, gone);
        buildYearFilter();
        render();
        await persist();
      },
    });
  }

  // ---------- recurring expenses (modals + card) ----------
  // Set when the recurring modal was opened to convert an existing one-off
  // finance entry (see makeEntryRecurring): the entry is only removed once
  // the template is actually saved, so cancelling leaves it untouched.
  let pendingConvertEntryId = null;
  // A spotted bill's other expenses (0.309.0), linked once the plan is saved.
  let pendingLinkIds = [];

  function openRecurringModal(rec, prefill) {
    const editing = !!rec;
    const p = prefill || {};
    $("#recurringModalTitle").textContent = editing ? i18n.t("Edit recurring expense")
      : (p.convertFromId || (p.linkIds || []).length ? i18n.t("Make recurring") : i18n.t("Add recurring expense"));
    pendingConvertEntryId = editing ? null : (p.convertFromId || null);
    pendingLinkIds = editing ? [] : (p.linkIds || []);
    $("#recConvertHint").hidden = !pendingConvertEntryId;
    $("#recId").value = editing ? rec.id : "";
    $("#recStart").value = editing ? rec.startDate : (p.startDate || todayStr());
    $("#recEnd").value = editing ? (rec.endDate || "") : "";
    $("#recInterval").value = editing ? rec.interval : (p.interval || "monthly");
    fillChargeOn(editing ? rec : null);
    // Foreign plan: the Amount box holds what you're billed, in that
    // currency — same as the expense form, where the typed figure is the one
    // you actually paid and `amount` is what it came to.
    const recFx = editing ? fxOf(rec) : null;
    $("#recAmount").value = editing
      ? (recFx ? recFx.amount : rec.amount)
      : (p.amount != null ? p.amount : "");
    fillCurrencySelect($("#recCurrency"), recFx ? recFx.currency : (p.currency || homeCurrency()));
    $("#recRate").value = recFx ? recFx.rate : (p.rate || "");
    applyRecurringCurrencyUI();
    markAutoRate($("#recRate"), "");
    delete $("#recRate").dataset.autoKey;
    delete $("#recRate").dataset.autoFailed;
    autoRecurringRate();
    fillCategorySelect($("#recCategory"), state.data.financeCategories,
      editing ? subKey(rec.category, rec.subcategory)
        : (p.category ? subKey(p.category, p.subcategory) : (state.data.financeCategories[0] && state.data.financeCategories[0].name)));
    $("#recNote").value = editing ? (rec.note || "") : (p.note || "");
    // A heads-up before it charges (0.272.0), on the phones only. Kept per
    // phone and keyed by the plan's first version, so a plan change keeps it.
    const A = window.LifeLogAlerts;
    const remindable = !!(A && A.available());
    $("#recRemindLabel").hidden = !remindable;
    if (remindable) {
      const sel = $("#recRemind");
      sel.innerHTML = "";
      for (const [v, label] of A.CHARGE_DAYS) sel.appendChild(el("option", null, label)).value = v;
      sel.value = editing ? A.chargeDays(planChain(state.data.recurringExpenses, rec)[0].id) : "";
    }
    $("#deleteRecurringBtn").hidden = !editing;
    // Change plan, Pause, Convert, Link past expenses: four things you do to
    // a plan occasionally, which were laid out in full every time you opened
    // one to fix a typo in its note. Behind a button next to Delete, and
    // closed again on every open — the form's job is the form, and these are
    // errands you arrive already knowing you want.
    $("#recMoreWrap").hidden = !editing;
    $("#recFetchRatesBtn").hidden = !recFx;
    setRecToolsOpen(false);

    // A plan that's already been superseded can't be split again — the
    // change belongs on whichever plan is currently in force, so point at
    // that one instead of quietly forking the chain.
    const chain = editing ? planChain(state.data.recurringExpenses, rec) : [];
    const superseded = editing && chain[chain.length - 1] !== rec;
    $("#changePlanBtn").hidden = superseded;
    renderPlanTrail(rec, chain);
    renderPauses(rec);
    renderLinkOffer(editing ? rec : null);

    // The pause button doubles as the resume button while a pause is in
    // force — resuming is the only thing you'd want from it right then, and
    // stacking a second button for it just to sit greyed out most of the
    // time isn't worth the row.
    const pausedNow = editing && isPausedOn(rec, todayStr());
    if (pausedNow) window.LifeLogIcons.setLabel($("#pauseBtn"), "play", i18n.t("Resume now")); else window.LifeLogIcons.setLabel($("#pauseBtn"), "pause", i18n.t("Pause…"));
    $("#pauseBtn").title = pausedNow
      ? i18n.t("End the current pause so this bill starts generating occurrences again")
      : i18n.t("Suspend this bill for a stretch of time without deleting it");

    const occWrap = $("#recOccurrences");
    if (editing) {
      const today = new Date(); today.setHours(0, 0, 0, 0);
      const occ = planCharges(rec, today).sort((a, b) => b.date.localeCompare(a.date));
      const list = $("#recOccList");
      list.innerHTML = "";
      occ.forEach((o) => {
        const row = el("div", "rec-occ-row" + (o.overridden ? " is-overridden" : "") + (o.skipped ? " is-skipped" : ""));
        row.appendChild(el("span", "rec-occ-date", o.date + (o.overridden ? " *" : "")));
        if (o.extra) row.appendChild(el("span", "recur-badge", "one-off"));
        const ofx = fxOf(o);
        if (ofx && !o.skipped) {
          // What you were billed, beside what it came to — the same pairing
          // the ledger row uses, so the two read alike.
          const tag = el("span", "fx-paid", formatIn(ofx.amount, ofx.currency));
          tag.title = i18n.t("Billed {amount} at {rate} {home} per {currency}", { amount: formatIn(ofx.amount, ofx.currency), rate: String(ofx.rate), home: homeCurrency(), currency: ofx.currency })
            ;
          row.appendChild(tag);
        }
        const amtEl = el("span", "rec-occ-amount" + (ofx && !o.rateFrozen && !o.skipped ? " is-provisional" : ""),
          o.paused ? i18n.t("Paused") : (o.skipped ? i18n.t("Skipped") : "-" + formatMoney(o.amount)));
        row.appendChild(amtEl);
        row.title = o.paused ? i18n.t("Paused — edit the pause above to change this")
          : (o.skipped ? i18n.t("Skipped — click to restore or edit")
            : (ofx && !o.rateFrozen
              ? i18n.t("At the plan's fallback rate — use “Look up past rates” to freeze the rate this charge really had")
              : (o.extra ? i18n.t("Edit this one-off charge") : i18n.t("Edit this occurrence"))));
        row.onclick = () => openRecurringOccModal(rec, o);
        list.appendChild(row);
      });
      occWrap.hidden = false;
    } else {
      occWrap.hidden = true;
    }
    $("#recurringModal").hidden = false;
    fillProjectSelect($("#recProject"), (rec && rec.project) || "");
  }
  // "Charged on": a day of the month for a monthly plan, a weekday for a
  // weekly one, a month and day for a yearly one. It follows the start date
  // until you pick one of your own.
  const ordinal = (n) => (i18n.lang !== "en" ? String(n) : n + (n >= 11 && n <= 13 ? "th" : ({ 1: "st", 2: "nd", 3: "rd" })[n % 10] || "th"));
  const WEEKDAY_NAMES = Dates().WEEKDAY_NAMES;
  const MONTH_NAMES = Dates().MONTH_NAMES;
  // "monthly" in a sentence, or "Monthly" to start one.
  const intervalWord = (iv, cap) => (cap
    ? { weekly: i18n.t("Weekly"), monthly: i18n.t("Monthly"), yearly: i18n.t("Yearly") }
    : { weekly: i18n.t("weekly"), monthly: i18n.t("monthly"), yearly: i18n.t("yearly") })[iv] || iv;
  // 29 for February: a plan billed on the 29th lands on the 28th in other years.
  const daysInMonthOf = (m) => new Date(2024, m, 0).getDate();
  // What the form's start date and interval would charge on by themselves.
  const startCharge = () => {
    const rec = { startDate: $("#recStart").value, interval: $("#recInterval").value };
    return { day: chargeDayOf(rec), month: chargeMonthOf(rec), weekday: chargeWeekdayOf(rec) };
  };
  // Options first..first+count-1, keeping the picked one when it's still there.
  function fillDayOptions(sel, first, count, label) {
    const keep = sel.value;
    sel.replaceChildren(...Array.from({ length: count }, (_, i) => new Option(label(first + i), String(first + i))));
    if (keep && sel.querySelector(`option[value="${keep}"]`)) sel.value = keep;
  }
  function fillChargeOn(rec) {
    const interval = $("#recInterval").value;
    const own = rec && rec.interval === interval ? { day: chargeDayOf(rec), month: chargeMonthOf(rec), weekday: chargeWeekdayOf(rec) } : startCharge();
    const daySel = $("#recChargeDay"), monthSel = $("#recChargeMonth");
    monthSel.hidden = interval !== "yearly";
    if (interval === "weekly") {
      // In the week's own order (Settings → Dates), Sunday still saved as 0.
      daySel.replaceChildren(...Dates().weekOrder().map((i) => new Option(WEEKDAY_NAMES[i], String(i))));
      daySel.value = String(own.weekday);
    } else if (interval === "yearly") {
      if (!monthSel.options.length) MONTH_NAMES.forEach((n, i) => monthSel.appendChild(new Option(n.slice(0, 3), String(i + 1))));
      monthSel.value = String(own.month);
      fillDayOptions(daySel, 1, daysInMonthOf(own.month), String);
      daySel.value = String(Math.min(own.day, daysInMonthOf(own.month)));
    } else {
      fillDayOptions(daySel, 1, 31, (d) => i18n.t("the {nth}", { nth: ordinal(d) }));
      daySel.value = String(own.day);
    }
    daySel.dataset.followsStart = String(chargeOnPicked().same);
  }
  // The picked charge date, and whether it's just the start date's own.
  function chargeOnPicked() {
    const interval = $("#recInterval").value, start = startCharge();
    const day = +$("#recChargeDay").value, month = +$("#recChargeMonth").value;
    if (interval === "weekly") return { same: day === start.weekday, fields: { chargeWeekday: day } };
    if (interval === "yearly") return { same: day === start.day && month === start.month, fields: { chargeMonth: month, chargeDay: day } };
    return { same: day === start.day, fields: { chargeDay: day } };
  }

  // A menu anchored to the button, the same one the + button drops (see
  // .menu-pop): the four errands are actions you pick, not a section of the
  // form, and laying them out inline made them look like fields.
  function setRecToolsOpen(open) {
    const menu = $("#recMoreMenu");
    const btn = $("#recMoreBtn");
    if (!menu || !btn) return;
    // Never open on a new plan: there is nothing yet to pause or convert.
    const on = open && !$("#recMoreWrap").hidden;
    menu.hidden = !on;
    btn.setAttribute("aria-expanded", on ? "true" : "false");
  }

  function closeRecurringModal() {
    setRecToolsOpen(false);
    $("#recurringModal").hidden = true;
    pendingConvertEntryId = null;
    pendingLinkIds = [];
  }

  // The plan history strip: every template this bill has been through,
  // oldest first. Only rendered once a plan change has actually happened —
  // a bill that's never changed is just itself, and a one-row trail is noise.
  function renderPlanTrail(rec, chain) {
    const wrap = $("#recPlanTrail");
    const list = $("#recPlanTrailList");
    list.innerHTML = "";
    if (!rec || chain.length < 2) { wrap.hidden = true; return; }
    chain.forEach((r) => {
      const isCurrent = r.id === rec.id;
      const row = el("div", "plan-trail-row" + (isCurrent ? " is-current" : ""));
      row.appendChild(el("span", "plan-trail-range", r.startDate + " → " + (r.endDate || "now")));
      row.appendChild(el("span", "plan-trail-terms", formatMoney(r.amount) + " · " + r.interval));
      if (isCurrent) {
        row.title = i18n.t("This plan");
      } else {
        row.title = i18n.t("Open this plan");
        row.onclick = () => openRecurringModal(r);
      }
      list.appendChild(row);
    });
    wrap.hidden = false;
  }

  function openMergePicker(rec) {
    const all = state.data.recurringExpenses;
    const mine = new Set(planChain(all, rec).map((r) => r.id));
    // Every other bill, ended ones included: the plan you stopped when you
    // switched to yearly is exactly the one to merge.
    const seen = new Set();
    const candidates = [];
    for (const r of all) {
      if (mine.has(r.id) || seen.has(r.id)) continue;
      const chain = planChain(all, r);
      chain.forEach((x) => seen.add(x.id));
      candidates.push(chain[chain.length - 1]);
    }
    if (!candidates.length) { toast(i18n.t("No other recurring expenses to merge with"), true); return; }
    openImportPicker({
      title: i18n.t("Merge with…"),
      hint: i18n.t("The ones you pick and {plan} become one recurring expense, oldest first. Every charge stays: where two ran at the same time, the older one's charges from then on are kept as one-off charges.", { plan: rec.note || rec.category }),
      mode: "link",
      items: candidates.map((r) => ({ kind: "recurring", entry: r, dup: false, checked: false })),
      searchable: true,
      confirmLabel: i18n.t("Merge"),
      onConfirm: async (selected) => {
        if (!selected.length) return;
        const before = all.map((r) => JSON.parse(JSON.stringify(r)));
        const plans = [rec, ...selected.map((i) => i.entry)].map((p) => all.find((r) => r.id === p.id));
        const { chain, kept } = mergePlans(all, plans, todayStr());
        const current = chain[chain.length - 1];
        buildYearFilter();
        render();
        await persist();
        toast((kept ? i18n.tn(kept, "Merged into one recurring expense, {n} overlapping charge kept as one-off", "Merged into one recurring expense, {n} overlapping charges kept as one-off") : i18n.t("Merged into one recurring expense")), false, { label: i18n.t("Undo"), onClick: async () => {
          state.data.recurringExpenses = before;
          closeRecurringModal();
          buildYearFilter();
          render();
          await persist();
          toast(i18n.t("Merge undone"));
        } });
        openRecurringModal(current);
      },
    });
  }

  // ---------- pauses (list + modal) ----------
  function pauseLabel(p) {
    return p.from + " → " + (p.to || i18n.t("still paused"));
  }
  function renderPauses(rec) {
    const wrap = $("#recPauses");
    const list = $("#recPauseList");
    list.innerHTML = "";
    const pauses = (rec && rec.pauses) || [];
    if (!pauses.length) { wrap.hidden = true; return; }
    const today = todayStr();
    pauses.forEach((p, i) => {
      const live = today >= p.from && (!p.to || today <= p.to);
      const row = el("div", "pause-row" + (live ? " is-live" : ""));
      row.appendChild(el("span", "pause-range", pauseLabel(p)));
      if (live) row.appendChild(el("span", "pause-tag", i18n.t("now")));
      row.title = i18n.t("Edit this pause");
      row.onclick = () => openPauseModal(rec, i);
      list.appendChild(row);
    });
    wrap.hidden = false;
  }

  function openPauseModal(rec, index) {
    const editing = index != null && index >= 0;
    const p = editing ? rec.pauses[index] : null;
    $("#pauseModalTitle").textContent = editing ? i18n.t("Edit pause") : i18n.t("Pause this expense");
    $("#pauseRecId").value = rec.id;
    $("#pauseIndex").value = editing ? String(index) : "";
    $("#pauseFrom").value = editing ? p.from : todayStr();
    $("#pauseTo").value = editing ? (p.to || "") : "";
    $("#deletePauseBtn").hidden = !editing;
    $("#pauseModal").hidden = false;
  }
  function closePauseModal() { $("#pauseModal").hidden = true; }

  async function savePauseFromForm(ev) {
    ev.preventDefault();
    const rec = state.data.recurringExpenses.find((x) => x.id === $("#pauseRecId").value);
    if (!rec) return;
    const from = $("#pauseFrom").value;
    const to = $("#pauseTo").value;
    if (!from) return;
    if (to && to < from) { toast(i18n.t("A pause can't end before it starts"), true); return; }
    const idxRaw = $("#pauseIndex").value;
    setPause(rec, idxRaw === "" ? null : +idxRaw, to ? { from, to } : { from });
    closePauseModal();
    render();
    await persist();
    toast(to ? i18n.t("Paused {from} → {to}", { from, to }) : i18n.t("Paused from {from} — resume whenever", { from }));
    openRecurringModal(rec);
  }

  async function deleteCurrentPause() {
    const rec = state.data.recurringExpenses.find((x) => x.id === $("#pauseRecId").value);
    const idxRaw = $("#pauseIndex").value;
    if (!rec || idxRaw === "") return;
    setPause(rec, +idxRaw, null);
    closePauseModal();
    render();
    await persist();
    toast(i18n.t("Pause removed — those occurrences are back"));
    openRecurringModal(rec);
  }

  // Ends whichever pause covers today, so the bill picks its schedule back
  // up from tomorrow. A pause that hadn't started yet is left alone — you
  // can't resume from something you're not in.
  async function resumeCurrentRecurring(rec) {
    if (!resumeOn(rec, todayStr())) return;
    render();
    await persist();
    toast(i18n.t("Resumed — this bill is generating occurrences again"));
    openRecurringModal(rec);
  }

  // Edits one generated occurrence's amount/note without touching the
  // template or any other occurrence — stored as a sparse patch on
  // rec.overrides, keyed by that occurrence's date.
  //
  // A one-off charge (rec.extras) opens in the same sheet with its date
  // editable and no skip: it isn't on the schedule, so there is nothing to
  // skip or reset to, only the charge itself to change or delete. occ null
  // adds a new one.
  function openRecurringOccModal(rec, occ) {
    const extra = !occ || !!occ.extra;
    if (!occ) {
      const pfx = fxOf(rec);
      occ = { date: todayStr(), amount: rec.amount, note: "",
        ...(pfx ? { currency: pfx.currency, fxAmount: pfx.amount, rate: pfx.rate } : {}) };
    }
    $("#recurringOccModalTitle").textContent = extra ? (occ.extraId ? i18n.t("One-off charge") : i18n.t("Add a one-off charge")) : occ.date;
    $("#recOccRecId").value = rec.id;
    $("#recOccExtraId").value = extra ? (occ.extraId || "") : "";
    $("#recOccDate").value = occ.date;
    $("#recOccDateLabel").hidden = !extra;
    $("#recOccDate").required = extra;
    $("#recOccSkipLabel").hidden = extra;
    $("#recOccHint").textContent = extra
      ? i18n.t("A charge of its own on {plan}, outside its schedule. Every other charge stays as it is.", { plan: rec.note || rec.category })
      : i18n.t("Only changes this one date — every other occurrence keeps following the template.");
    $("#resetRecOccBtn").textContent = extra ? i18n.t("Delete") : i18n.t("Reset to template");
    // On a foreign plan this box edits the sum you were billed, not the home
    // figure — that one is the rate's business, and it has its own box below.
    const ofx = fxOf(occ);
    $("#recOccAmountLabel").textContent = ofx ? i18n.t("Amount billed ({currency})", { currency: ofx.currency }) : i18n.t("Amount");
    $("#recOccAmount").value = ofx ? ofx.amount : occ.amount;
    $("#recOccRateLabel").hidden = !ofx;
    $("#recOccRate").value = ofx ? ofx.rate : "";
    $("#recOccNote").value = occ.note || "";
    applyRecurringOccCurrencyUI();
    // While a pause covers this date the skip checkbox has nothing to say —
    // unticking it wouldn't bring the occurrence back, since the pause is
    // what's suppressing it. Lock it and point at where to actually fix it.
    $("#recOccSkip").checked = !!occ.skipped;
    $("#recOccSkip").disabled = !!occ.paused;
    $("#recOccPausedHint").hidden = !occ.paused;
    $("#resetRecOccBtn").hidden = extra ? !occ.extraId : !occ.overridden;
    // Opened from the plan's own sheet, the template is already right there.
    $("#editRecTemplateBtn").hidden = !$("#recurringModal").hidden;
    $("#recurringOccModal").hidden = false;
    // The box opens on the plan's fallback unless this date has a rate of its
    // own; a fallback is nobody's choice for this day, so it may be replaced.
    const ownRate = extra ? !!occ.extraId : !!(rec.rates && rec.rates[occ.date]);
    markAutoRate($("#recOccRate"), ownRate || !ofx ? "" : ofx.rate);
    delete $("#recOccRate").dataset.autoKey;
    delete $("#recOccRate").dataset.autoFailed;
    autoOccRate();
  }
  // The occurrence editor's preview, which unlike the template's is about
  // one real date, so it states a figure rather than a fallback.
  function applyRecurringOccCurrencyUI() {
    const label = $("#recOccAmountLabel").textContent;
    const m = /\(([A-Z]{3})\)/.exec(label);
    const preview = $("#recOccFxPreview");
    if (!m) { preview.hidden = true; return; }
    const code = m[1];
    const amount = readAmount("#recOccAmount");
    const rate = parseFloat($("#recOccRate").value);
    if (!isFinite(rate) || rate <= 0) {
      preview.textContent = i18n.t("1 {currency} = how many {home}?", { currency: code, home: homeCurrency() });
      preview.hidden = false;
      return;
    }
    preview.textContent = (amount
      ? formatIn(amount, code) + " = " + formatMoney(amount * rate)
      : i18n.t("Converted"))
      + " " + i18n.t("at {rate} {home} per {currency}", { rate: String(rate), home: homeCurrency(), currency: code }) + fxNote(code, rate);
    preview.hidden = false;
  }

  function closeRecurringOccModal() { $("#recurringOccModal").hidden = true; }

  async function saveRecurringOccFromForm(ev) {
    ev.preventDefault();
    const rec = state.data.recurringExpenses.find((x) => x.id === $("#recOccRecId").value);
    if (!rec) return;
    if (!$("#recOccDateLabel").hidden) return saveExtraFromForm(rec);
    const date = $("#recOccDate").value;
    const typed = readAmount("#recOccAmount");
    const note = $("#recOccNote").value.trim();
    const planFx = fxOf(rec);
    let rate;
    if (planFx) {
      rate = parseFloat($("#recOccRate").value);
      if (!isFinite(rate) || rate <= 0) {
        toast(i18n.t("Give a rate for {currency} on this date", { currency: planFx.currency }), true);
        return;
      }
      // Freezing it is the same act "Look up past rates" performs in bulk —
      // a rate you set by hand is no less a fact than a fetched one.
    }
    setOccurrence(rec, date, { amount: typed, note, skip: $("#recOccSkip").checked, rate });
    const reopenTemplate = !$("#recurringModal").hidden;
    closeRecurringOccModal();
    render();
    await persist();
    toast(i18n.t("Occurrence updated"));
    if (reopenTemplate) openRecurringModal(rec);
  }
  async function saveExtraFromForm(rec) {
    const date = $("#recOccDate").value;
    const typed = readAmount("#recOccAmount");
    if (!date) return;
    if (!typed) { amountMissing(); return; }
    const m = /\(([A-Z]{3})\)/.exec($("#recOccAmountLabel").textContent);
    const x = { id: $("#recOccExtraId").value || uid(), date, amount: typed };
    if (m) {
      const rate = parseFloat($("#recOccRate").value);
      if (!isFinite(rate) || rate <= 0) { toast(i18n.t("Give a rate for {currency} on this date", { currency: m[1] }), true); return; }
      Object.assign(x, { currency: m[1], fxAmount: typed, rate, amount: Math.round(typed * rate * 100) / 100 });
    }
    const note = $("#recOccNote").value.trim();
    if (note && note !== (rec.note || "")) x.note = note;
    const old = (rec.extras || []).find((e) => e.id === x.id);
    if (old && old.category) x.category = old.category;
    if (old && old.category && old.subcategory) x.subcategory = old.subcategory;
    rec.extras = [...(rec.extras || []).filter((e) => e.id !== x.id), x].sort((a, b) => a.date.localeCompare(b.date));
    const reopenTemplate = !$("#recurringModal").hidden;
    closeRecurringOccModal();
    buildYearFilter();
    render();
    await persist();
    toast(old ? i18n.t("One-off charge updated") : i18n.t("One-off charge added"));
    if (reopenTemplate) openRecurringModal(rec);
  }
  async function resetRecurringOcc() {
    const rec = state.data.recurringExpenses.find((x) => x.id === $("#recOccRecId").value);
    const extraId = $("#recOccExtraId").value;
    if (rec && !$("#recOccDateLabel").hidden && extraId) {
      rec.extras = (rec.extras || []).filter((e) => e.id !== extraId);
      if (!rec.extras.length) delete rec.extras;
      const reopen = !$("#recurringModal").hidden;
      closeRecurringOccModal();
      buildYearFilter();
      render();
      await persist();
      toast(i18n.t("One-off charge deleted"));
      if (reopen) openRecurringModal(rec);
      return;
    }
    if (rec) resetOccurrence(rec, $("#recOccDate").value);
    const reopenTemplate = !$("#recurringModal").hidden;
    closeRecurringOccModal();
    render();
    await persist();
    toast(i18n.t("Reset to template amount"));
    if (reopenTemplate && rec) openRecurringModal(rec);
  }

  // Set or clear a plan's foreign billing in one place, so the add and edit
  // branches can't drift apart.
  //
  // Switching a plan back to your home currency drops the frozen rates with
  // it: they describe charges in a currency the plan no longer claims to be
  // billed in, and leaving them would make them reappear — silently repricing
  // history — if it were ever switched back.
  function applyPlanCurrency(r, fx) {
    if (!fx) {
      delete r.currency; delete r.fxAmount; delete r.rate; delete r.rates;
      return;
    }
    // A currency change invalidates the frozen rates for the same reason:
    // they are dollars-per-shekel readings, and this plan is in euros now.
    if (r.currency && r.currency !== fx.code) delete r.rates;
    r.currency = fx.code;
    r.fxAmount = fx.typed;
    r.rate = fx.rate;
  }

  async function saveRecurringFromForm(ev) {
    ev.preventDefault();
    const id = $("#recId").value;
    const startDate = $("#recStart").value;
    const endDate = $("#recEnd").value;
    const interval = $("#recInterval").value;
    const picked = chargeOnPicked();
    const chargeOn = picked.same ? {} : picked.fields;
    const typed = readAmount("#recAmount");
    const category = $("#recCategory").value;
    const note = $("#recNote").value.trim();
    if (!startDate) return;
    if (!typed) { amountMissing(); return; }
    if (endDate && endDate < startDate) { toast(i18n.t("The stop date can't be before the start date"), true); return; }
    // Same rule as the expense form: the typed figure is what you're billed,
    // and `amount` is always the home-currency one it works out to.
    const code = $("#recCurrency").value;
    const foreign = !!code && code !== homeCurrency();
    const rate = foreign ? parseFloat($("#recRate").value) : 0;
    if (foreign && (!isFinite(rate) || rate <= 0)) {
      toast(i18n.t("Give a rate for {currency}, or switch back to {home}", { currency: code, home: homeCurrency() }), true);
      return;
    }
    const amount = foreign ? Math.round(typed * rate * 100) / 100 : typed;
    const converted = pendingConvertEntryId;
    const toLinkIds = pendingLinkIds;
    let created = null;
    if (id) {
      const r = state.data.recurringExpenses.find((x) => x.id === id);
      const before = { ...r };
      Object.assign(r, { startDate, interval, amount });
      setCategoryFrom(r, category);
      delete r.chargeDay; delete r.chargeMonth; delete r.chargeWeekday;
      Object.assign(r, chargeOn);
      rekeyOccurrenceMaps(before, r);
      applyPlanCurrency(r, foreign ? { code, typed, rate } : null);
      const rProject = $("#recProject").value === ADD_PROJECT_OPTION ? "" : $("#recProject").value;
      if (rProject) r.project = rProject; else delete r.project;
      if (note) r.note = note; else delete r.note;
      if (endDate) r.endDate = endDate; else delete r.endDate;
    } else {
      const item = { id: uid(), startDate, interval, amount, createdAt: new Date().toISOString() };
      setCategoryFrom(item, category);
      Object.assign(item, chargeOn);
      applyPlanCurrency(item, foreign ? { code, typed, rate } : null);
      const rProject = $("#recProject").value === ADD_PROJECT_OPTION ? "" : $("#recProject").value;
      if (rProject) item.project = rProject;
      if (note) item.note = note;
      if (endDate) item.endDate = endDate;
      state.data.recurringExpenses.push(item);
      created = item;
      // The entry this was converted from is only dropped now that the
      // template exists — the template regenerates it as its first occurrence.
      if (converted) state.data.financeEntries = state.data.financeEntries.filter((x) => x.id !== converted);
    }
    const linking = created && toLinkIds.length
      ? state.data.financeEntries.filter((e) => toLinkIds.includes(e.id)) : [];
    if (linking.length) linkEntriesToPlan(created, linking);
    const A = window.LifeLogAlerts;
    if (A && A.available()) {
      const saved = created || state.data.recurringExpenses.find((x) => x.id === id);
      if (saved) A.setChargeDays(planChain(state.data.recurringExpenses, saved)[0].id, $("#recRemind").value);
    }
    closeRecurringModal();
    buildYearFilter();
    render();
    await persist();
    if (linking.length) {
      toast(i18n.tn(linking.length, "Made recurring — its {n} past expense is its charge now", "Made recurring — its {n} past expenses are its charges now"));
      return;
    }
    const done = id ? i18n.t("Recurring expense updated") : (converted ? i18n.t("Converted to a recurring expense") : i18n.t("Recurring expense added"));
    // A bill you just made recurring has usually been logged by hand before.
    const toLink = created ? linkSuggestionCount(created) : 0;
    if (toLink) toast(done + ". " + i18n.tn(toLink, "{n} past expense looks like it.", "{n} past expenses look like it."), false,
      { label: i18n.t("Link"), onClick: () => openLinkPastExpensesPicker(created) });
    else toast(done);
  }

  // Moving a plan's schedule (its start, or the day it's charged on) moves
  // every occurrence date, and overrides and frozen rates are keyed by those
  // dates. Each one follows its charge to the new date in the same month (a
  // yearly plan: the same year; a weekly one: within three days), so a bill
  // moved from the 1st to the 15th keeps its edits and rates. A changed
  // interval has no such counterpart; that is what "Change plan" is for, and
  // those keys are left where they were.
  function rekeyOccurrenceMaps(before, rec) {
    if (before.interval !== rec.interval) return;
    const when = (r) => [chargeDayOf(r), chargeMonthOf(r), chargeWeekdayOf(r)].join("/");
    if (before.startDate === rec.startDate && when(before) === when(rec)) return;
    const keys = [...Object.keys(rec.overrides || {}), ...Object.keys(rec.rates || {})];
    if (!keys.length) return;
    const last = keys.reduce((a, b) => (a > b ? a : b));
    const until = new Date(addDaysStr(last, 400) + "T00:00:00");
    const dates = recurringOccurrences({ ...rec, endDate: undefined, overrides: undefined, rates: undefined }, until)
      .map((o) => o.date);
    const counterpart = (date) => {
      if (rec.interval === "monthly") return dates.find((d) => d.slice(0, 7) === date.slice(0, 7));
      if (rec.interval === "yearly") return dates.find((d) => d.slice(0, 4) === date.slice(0, 4));
      const t = new Date(date + "T00:00:00").getTime();
      return dates.find((d) => Math.abs(new Date(d + "T00:00:00").getTime() - t) <= 3 * 86400000);
    };
    for (const field of ["overrides", "rates"]) {
      const map = rec[field];
      if (!map) continue;
      const out = {};
      for (const [date, v] of Object.entries(map)) {
        const to = counterpart(date);
        out[to && !(to in out) ? to : date] = v;
      }
      rec[field] = out;
    }
  }

  // ---------- changing a plan ----------
  // Edits that should apply from a date forward rather than rewriting
  // history — a price rise, a monthly bill going yearly, a re-categorised
  // subscription. See splitRecurring for what that actually does to the data.
  function openChangePlanModal(rec) {
    if (!rec) return;
    $("#planRecId").value = rec.id;
    const pfx = fxOf(rec);
    $("#planCurrent").textContent = pfx
      ? i18n.t("Currently {amount} {interval} ({home} at {rate}), {category}, since {start}.", { amount: formatIn(pfx.amount, pfx.currency), interval: intervalWord(rec.interval), home: formatMoney(rec.amount), rate: String(pfx.rate), category: rec.category, start: rec.startDate })
      : i18n.t("Currently {amount} {interval}, {category}, since {start}.", { amount: formatMoney(rec.amount), interval: intervalWord(rec.interval), category: rec.category, start: rec.startDate });
    $("#planFrom").value = nextOccurrenceDateAfter(rec, todayStr());
    $("#planFrom").min = addDaysStr(rec.startDate, 1);
    $("#planInterval").value = rec.interval;
    // In the plan's own currency, since that is the number that changed when
    // the price went up — the home figure follows from it.
    $("#planAmount").value = pfx ? pfx.amount : rec.amount;
    fillCategorySelect($("#planCategory"), state.data.financeCategories, subKey(rec.category, rec.subcategory));
    $("#planNote").value = rec.note || "";
    $("#changePlanModal").hidden = false;
  }
  function closeChangePlanModal() { $("#changePlanModal").hidden = true; }

  async function saveChangePlanFromForm(ev) {
    ev.preventDefault();
    const rec = state.data.recurringExpenses.find((x) => x.id === $("#planRecId").value);
    if (!rec) return;
    const effectiveFrom = $("#planFrom").value;
    const amount = readAmount("#planAmount");
    if (!effectiveFrom) return;
    if (!amount) { amountMissing(); return; }
    if (effectiveFrom <= rec.startDate) {
      toast(i18n.t("That's on or before this plan's start date — edit the plan itself instead"), true);
      return;
    }
    if (rec.endDate && effectiveFrom > rec.endDate) {
      toast(i18n.t("This plan already stops on {date} — pick an earlier date", { date: rec.endDate }), true);
      return;
    }
    const planFx = fxOf(rec);
    const next = {
      interval: $("#planInterval").value,
      amount,
      note: $("#planNote").value.trim(),
    };
    setCategoryFrom(next, $("#planCategory").value);
    // On a foreign plan the box holds the new billed figure; the rate carries
    // over, since a price change says nothing about the exchange rate.
    if (planFx) { next.fxAmount = amount; next.rate = planFx.rate; }
    const { prev, created, dropped } = splitRecurring(rec, effectiveFrom, next, uid(), new Date().toISOString());
    const i = state.data.recurringExpenses.indexOf(rec);
    state.data.recurringExpenses.splice(i, 1, prev, created);

    closeChangePlanModal();
    closeRecurringModal();
    buildYearFilter();
    render();
    await persist();
    toast(i18n.t("New plan from {date} — earlier occurrences keep the old one", { date: effectiveFrom })
      + (dropped.length ? ". " + i18n.tn(dropped.length, "{n} per-occurrence edit dropped (the new schedule doesn't land on that date)", "{n} per-occurrence edits dropped (the new schedule doesn't land on those dates)") : ""));
    openRecurringModal(created);
  }

  // Turns a recurring expense into ordinary one-off finance entries: every
  // occurrence it generated becomes a real, individually editable entry and
  // the template goes away. Skipped occurrences are left out — they were
  // excluded from every total, so materializing them would resurrect spend
  // that never happened.
  async function convertRecurringToEntries() {
    const id = $("#recId").value;
    const r = state.data.recurringExpenses.find((x) => x.id === id);
    if (!r) return;
    const today = new Date(); today.setHours(0, 0, 0, 0);
    const occs = planCharges(r, today).filter((o) => !o.skipped);
    if (!confirm(i18n.tn(occs.length, "Convert this recurring expense into {n} one-off entry? It stops generating new ones, and each entry becomes editable on its own.", "Convert this recurring expense into {n} one-off entries? It stops generating new ones, and each entry becomes editable on its own."))) return;
    const now = new Date().toISOString();
    occs.forEach((o) => {
      const entry = { id: uid(), date: o.date, type: "expense", amount: o.amount, category: o.category, createdAt: now };
      if (o.subcategory) entry.subcategory = o.subcategory;
      if (o.note) entry.note = o.note;
      state.data.financeEntries.push(entry);
    });
    state.data.recurringExpenses = state.data.recurringExpenses.filter((x) => x.id !== id);
    closeRecurringModal();
    buildYearFilter();
    render();
    await persist();
    toast(i18n.tn(occs.length, "Converted to {n} one-off entry", "Converted to {n} one-off entries"));
  }

  // Removes the template outright. Its occurrences are generated on the fly,
  // never stored, so they simply stop existing — which is the point when a
  // recurring expense was a mistake, but is *not* what you want for a bill
  // you actually paid, hence the pointer to "Convert to entries".
  async function deleteCurrentRecurring() {
    const id = $("#recId").value;
    if (!id) return;
    const r = state.data.recurringExpenses.find((x) => x.id === id);
    if (!r) return;
    const today = new Date(); today.setHours(0, 0, 0, 0);
    const n = planCharges(r, today).length;
    if (!confirm(i18n.tn(n, "Delete this recurring expense and the {n} occurrence it generated? To keep that history, cancel and use “Convert to entries” instead.", "Delete this recurring expense and the {n} occurrences it generated? To keep that history, cancel and use “Convert to entries” instead."))) return;
    state.data.recurringExpenses = state.data.recurringExpenses.filter((x) => x.id !== id);
    closeRecurringModal();
    buildYearFilter();
    render();
    await persist();
    toast(i18n.t("Recurring expense deleted"));
  }

  // One-off → recurring: opens the recurring modal prefilled from an
  // existing entry rather than converting on the spot, so the interval can
  // be picked before the template starts backfilling occurrences from the
  // entry's date. The entry itself is only removed once that's saved.
  function makeEntryRecurring() {
    const entry = state.data.financeEntries.find((x) => x.id === $("#financeId").value);
    if (!entry) return;
    closeFinanceModal();
    openRecurringModal(null, {
      convertFromId: entry.id,
      startDate: entry.date,
      amount: entry.amount,
      category: entry.category,
      subcategory: entry.subcategory,
      note: entry.note || "",
    });
  }

  // Finds, among a template's generated occurrences, the one closest in
  // time to a given date — used to map a linked real entry onto whichever
  // occurrence date the template actually lands on for that period, since
  // the entry's own date (e.g. the 3rd) doesn't necessarily match the
  // template's anchor day (e.g. the 5th).
  function closestOccurrenceDate(occs, targetDateStr) {
    const target = new Date(targetDateStr + "T00:00:00").getTime();
    let best = null, bestDiff = Infinity;
    for (const o of occs) {
      const diff = Math.abs(new Date(o.date + "T00:00:00").getTime() - target);
      if (diff < bestDiff) { bestDiff = diff; best = o.date; }
    }
    return best;
  }

  // Lets old, manually-logged finance entries (from before this recurring
  // expense existed, or a stray real entry that duplicates a since-covered
  // period) be folded into the template: picked entries are deleted, and if
  // any predate the template's start, the start date moves back to cover
  // them. Each linked entry's own amount/note is preserved as a
  // per-occurrence override rather than silently snapping to the
  // template's current amount — a bill that changed price over time
  // shouldn't have its history rewritten by linking it.
  // Which logged expenses look like charges of this plan: the same note, or
  // the same category at about the same price (within 15%, compared in the
  // plan's own currency when both were paid in it). Only ones up to the
  // plan's stop date; a later expense with the same note is a different bill.
  const sameNote = (a, b) => {
    a = (a || "").trim().toLowerCase(); b = (b || "").trim().toLowerCase();
    return !!a && !!b && (a === b || (Math.min(a.length, b.length) >= 4 && (a.includes(b) || b.includes(a))));
  };
  function linkCandidates(rec) {
    const pfx = fxOf(rec);
    const out = [];
    for (const e of state.data.financeEntries) {
      if (rec.endDate && e.date > rec.endDate) continue;
      const noteMatch = sameNote(e.note, rec.note);
      if (e.category !== rec.category && !noteMatch) continue;
      const efx = fxOf(e);
      const [have, want] = pfx && efx && efx.currency === pfx.currency ? [efx.amount, pfx.amount] : [+e.amount, +rec.amount];
      const priceMatch = want > 0 && Math.abs(have - want) / want <= 0.15;
      out.push({ entry: e, suggested: noteMatch || (e.category === rec.category && priceMatch) });
    }
    return out;
  }
  const linkSuggestionCount = (rec) => linkCandidates(rec).filter((c) => c.suggested).length;

  // Past expenses become a plan's charges: each is removed from the list and
  // lands on the plan's nearest occurrence, keeping the amount and note it
  // was logged with as that occurrence's override. Shared by Link past
  // expenses and a spotted bill's Make recurring (0.309.0), and the bridge,
  // which passes its own `data` (it has no app state, hence the local fx).
  function linkEntriesToPlan(rec, entries, data) {
    data = data || state.data;
    const home = (data.settings && data.settings.currency) || "ILS";
    const fxOf = (f) => (f && f.currency && f.currency !== home ? { currency: f.currency, amount: +f.fxAmount || 0, rate: +f.rate || 0 } : null);
    const ids = new Set(entries.map((e) => e.id));
    data.financeEntries = data.financeEntries.filter((e) => !ids.has(e.id));
    const minDate = entries.map((e) => e.date).sort()[0];
    const movedStart = minDate < rec.startDate;
    if (movedStart) rec.startDate = minDate;

    const today = new Date(); today.setHours(0, 0, 0, 0);
    const latest = entries.map((e) => e.date).sort().pop();
    const until = new Date(Math.max(today.getTime(), new Date(latest + "T00:00:00").getTime()));
    const occs = recurringOccurrences(rec, until);
    const pfx = fxOf(rec);
    entries.forEach((e) => {
      const occDate = closestOccurrenceDate(occs, e.date) || e.date;
      const efx = fxOf(e);
      const ov = {};
      // A foreign plan's charge is what you were billed in its currency,
      // at the rate you paid that day. Anything else is a home figure.
      if (pfx && efx && efx.currency === pfx.currency) {
        if (efx.amount !== pfx.amount) ov.fxAmount = efx.amount;
        if (efx.rate > 0) rec.rates = { ...(rec.rates || {}), [occDate]: efx.rate };
      } else if (e.amount !== rec.amount) ov.amount = e.amount;
      if ((e.note || "") !== (rec.note || "")) ov.note = e.note || "";
      if (Object.keys(ov).length) rec.overrides = { ...(rec.overrides || {}), [occDate]: ov };
    });
    return { minDate, movedStart };
  }

  function openLinkPastExpensesPicker(rec) {
    const candidates = linkCandidates(rec);
    if (!candidates.length) { toast(i18n.t("No expenses in {category} to link", { category: rec.category }), true); return; }
    const suggested = candidates.filter((c) => c.suggested).length;
    const items = candidates.map((c) => ({ kind: "finance", entry: c.entry, dup: false, checked: c.suggested }));
    openImportPicker({
      title: i18n.t("Link past expenses"),
      hint: (suggested
        ? i18n.tn(suggested, "{n} looks like this bill and is ticked.", "{n} look like this bill and are ticked.") + " "
        : "")
        + i18n.t("Linked expenses become this plan's charges and are removed from the list. Each keeps the amount and note it was logged with. If any predate {date}, the plan starts earlier to cover them.", { date: rec.startDate }),
      mode: "link",
      items,
      searchable: true,
      confirmLabel: i18n.t("Link"),
      onConfirm: async (selected) => {
        if (!selected.length) return;
        const { minDate, movedStart } = linkEntriesToPlan(rec, selected.map((i) => i.entry));

        buildYearFilter();
        render();
        await persist();
        toast((movedStart ? i18n.tn(selected.length, "Linked {n} expense, now starts {date}", "Linked {n} expenses, now starts {date}", { date: minDate }) : i18n.tn(selected.length, "Linked {n} expense", "Linked {n} expenses")));
        openRecurringModal(rec);
      },
    });
  }

  // Shown in the plan's sheet while there's something to link, so the
  // errand finds you rather than waiting in the More… menu.
  function renderLinkOffer(rec) {
    const n = rec ? linkSuggestionCount(rec) : 0;
    $("#recLinkOffer").hidden = !n;
    if (n) $("#recLinkOfferText").textContent = i18n.tn(n, "{n} logged expense looks like this bill.", "{n} logged expenses look like this bill.");
  }

  // Spotted bills (0.309.0) the Ledger's filters let through: none while
  // searching or selecting, two at most so the block stays about bills.
  function billSuggestions() {
    if (state.search.trim() || state.bulk.active) return [];
    const catOk = financeCatTest();
    const skipped = ((state.data.settings.importSkips || {}).bills) || [];
    return spotBills(state.data, todayStr(), skipped)
      .filter((b) => !catOk || catOk(b.entries[b.entries.length - 1]))
      .slice(0, 2);
  }

  // A short money figure for a sentence: "$32", but "$15.49".
  const moneyWhole = (n) => formatMoney(n).replace(/[.,]00$/, "");

  function billSuggestionCard(b) {
    const card = el("div", "bill-suggest");
    card.appendChild(el("span", "bill-suggest-ico")).appendChild(ico("repeat"));
    const text = el("div", "bill-suggest-text");
    text.appendChild(el("b", null, (b.interval === "weekly" ? i18n.t("{name} looks like a weekly bill", { name: b.note }) : i18n.t("{name} looks like a monthly bill", { name: b.note }))));
    const n = b.entries.length;
    const when = b.interval === "weekly" ? i18n.t("on {day}s", { day: WEEKDAY_NAMES[b.day] }) : i18n.t("around the {nth} each month", { nth: ordinal(b.day) });
    const price = b.low === b.high ? moneyWhole(b.low) : `${moneyWhole(b.low)}–${moneyWhole(b.high)}`;
    text.appendChild(el("span", null, i18n.t("{n} expenses, {when}, {price}. Make it recurring and these {n} become its charges.", { n, when, price })));
    const dots = el("div", "bill-suggest-dates");
    b.entries.forEach((e) => dots.appendChild(el("span", null, `${Dates().dayMonth(+e.date.slice(8, 10), +e.date.slice(5, 7))} · ${moneyWhole(+e.amount)}`)));
    text.appendChild(dots);
    card.appendChild(text);
    const btns = el("div", "bill-suggest-btns");
    const no = el("button", "btn", i18n.t("Not a bill"));
    no.type = "button";
    no.onclick = () => dismissBillSuggestion(b);
    const yes = el("button", "btn btn-primary", i18n.t("Make recurring"));
    yes.type = "button";
    yes.onclick = () => {
      const first = b.entries[0], last = b.entries[b.entries.length - 1];
      openRecurringModal(null, {
        // Every one of them is linked rather than the first converted: a
        // converted entry comes back at the plan's price, and the run's
        // first charges were often at the old one.
        linkIds: b.entries.map((e) => e.id),
        startDate: first.date,
        amount: last.amount,
        category: last.category,
        subcategory: last.subcategory,
        note: b.note,
        interval: b.interval,
      });
    };
    btns.appendChild(no);
    btns.appendChild(yes);
    card.appendChild(btns);
    return card;
  }

  // "Not a bill" is remembered with the import skips, so it syncs and stays
  // said on every device; Undo takes it back.
  async function dismissBillSuggestion(b) {
    const all = { ...(state.data.settings.importSkips || {}) };
    all.bills = [...new Set([...(all.bills || []), b.key])];
    state.data.settings.importSkips = all;
    render();
    await persist();
    toast(i18n.t("Won't suggest {name} again", { name: b.note }), false, {
      label: i18n.t("Undo"),
      onClick: async () => {
        const now = { ...(state.data.settings.importSkips || {}) };
        now.bills = (now.bills || []).filter((k) => k !== b.key);
        if (!now.bills.length) delete now.bills;
        state.data.settings.importSkips = now;
        render();
        await persist();
      },
    });
  }

  function renderRecurringCard(root) {
    const today = todayStr();
    // One row per bill: a plan another took over from (a plan change, or a
    // merge) is part of that bill's history, opened from the sheet's history
    // strip, not a row of its own. Before 0.233.0 each stayed in the list as
    // "ended", which made a merge look as if nothing had happened.
    const all = state.data.recurringExpenses || [];
    const taken = new Set(all.map((r) => r.prevId).filter(Boolean));
    const bills = all.filter((r) => !taken.has(r.id));
    const active = bills.filter((r) => !r.endDate || r.endDate >= today);
    // Bills that ended still generate their history in the Ledger, so they
    // need to stay openable — otherwise the only way back to one is hunting
    // down one of its occurrences.
    const ended = bills.filter((r) => r.endDate && r.endDate < today);
    const spotted = billSuggestions();
    if (!active.length && !ended.length && !spotted.length) return;
    // Dressed as the blocks other tabs pin above their years (0.243.0), the
    // Timeline's In progress and the Notebook's Favourites: a heading with a
    // glyph, its count and a +, over a card holding the rows.
    const block = el("div", "year-block recur-block");
    const head = el("div", "year-head");
    const h2 = el("h2", null);
    h2.appendChild(window.LifeLogIcons.labelled("repeat", i18n.t("Recurring")));
    h2.dataset.jumpLabel = i18n.t("Recurring"); // a third of a phone's bottom bar
    head.appendChild(h2);
    head.appendChild(el("span", "ycount", i18n.t("{n} active", { n: active.length })));
    const add = el("button", "month-add-btn", "+");
    add.type = "button";
    add.title = i18n.t("Add a recurring expense");
    add.setAttribute("aria-label", i18n.t("Add a recurring expense"));
    add.onclick = () => openRecurringModal(null);
    head.appendChild(add);
    block.appendChild(head);
    spotted.forEach((b) => block.appendChild(billSuggestionCard(b)));
    if (!active.length && !ended.length) { root.appendChild(block); return; }
    const card = el("div", "month-card recur-card");
    block.appendChild(card);

    // A row reads like the Ledger's own (the category pill, what it is, the
    // amount), with when it's charged under the name, the way In progress
    // puts "since" under its titles.
    const shortDate = (d) => Dates().day(d);
    const addRow = (r, isEnded, into) => {
      const row = el("div", "entry finance-entry recur-row" + (isEnded ? " is-ended" : ""));
      const color = financeColorOf(r.category);
      const chip = el("span", "entry-cat");
      chip.style.background = color + "22";
      chip.style.color = color;
      const dot = el("span", "dot");
      dot.style.background = color;
      chip.appendChild(dot);
      chip.appendChild(document.createTextNode(r.subcategory || r.category));
      if (r.subcategory) chip.title = catLabel(r);
      row.appendChild(chip);
      const text = el("span", "recur-text");
      const t = el("span", "etitle", r.note || r.category);
      t.title = r.note || r.category;
      text.appendChild(t);
      const when = [intervalWord(r.interval, true)];
      if (r.interval === "monthly") when[0] += ", " + i18n.t("on the {nth}", { nth: ordinal(chargeDayOf(r)) });
      else if (r.interval === "weekly") when[0] += ", " + i18n.t("on {day}s", { day: WEEKDAY_NAMES[chargeWeekdayOf(r)] });
      else when[0] += ", " + i18n.t("on {date}", { date: Dates().dayMonth(chargeDayOf(r), chargeMonthOf(r)) });
      if (isEnded) when.push(i18n.t("ended {date}", { date: shortDate(r.endDate) }));
      else if (isPausedOn(r, today)) {
        const p = r.pauses[livePauseIndex(r, today)];
        when.push(p.to ? i18n.t("paused until {date}", { date: shortDate(p.to) }) : i18n.t("paused"));
      }
      text.appendChild(el("span", "recur-when", when.join(" · ")));
      row.appendChild(text);
      // A foreign plan reads the same way its charges do in the Ledger: the
      // sum you're billed beside what it comes to.
      const rfx = fxOf(r);
      if (rfx) {
        const tag = el("span", "fx-paid", formatIn(rfx.amount, rfx.currency));
        const fxv = { amount: formatIn(rfx.amount, rfx.currency), rate: String(rfx.rate), home: homeCurrency(), currency: rfx.currency };
        tag.title = ({ weekly: i18n.t("Billed {amount} each week, at {rate} {home} per {currency}", fxv), yearly: i18n.t("Billed {amount} each year, at {rate} {home} per {currency}", fxv) })[r.interval] || i18n.t("Billed {amount} each month, at {rate} {home} per {currency}", fxv)
          ;
        row.appendChild(tag);
      }
      row.appendChild(el("span", "famount fnegative", formatMoney(r.amount)));
      row.onclick = () => openRecurringModal(r);
      (into || card).appendChild(row);
    };

    // Plans on a project gather into a pill, the same one the Ledger's month
    // cards use for a run of project expenses. Unlike there, these are
    // grouped rather than run-merged: this list is ordered by start date and
    // a trip's two subscriptions are rarely adjacent, so waiting for them to
    // touch would mean never grouping them at all.
    const byProject = (plans, isEnded) => {
      const loose = plans.filter((r) => !r.project);
      const named = plans.filter((r) => r.project);
      loose.forEach((r) => addRow(r, isEnded, card));
      const seen = [];
      for (const r of named) if (!seen.includes(r.project)) seen.push(r.project);
      for (const name of seen) {
        const mine = named.filter((r) => r.project === name);
        const color = projectColorOf(name);
        const box = el("div", "proj-group");
        box.style.setProperty("--proj-tint", color + "12");
        box.style.setProperty("--proj-head", color + "22");
        box.style.setProperty("--proj-edge", color + "59");
        const head = el("div", "proj-group-head");
        const dot = el("span", "dot");
        dot.style.background = color;
        head.appendChild(dot);
        const label = el("span", "proj-group-name", name);
        label.title = name;
        head.appendChild(label);
        // Opens the project, not a plan — the head names the group, exactly
        // as it does in the Ledger.
        const edit = el("button", "proj-group-edit");
        edit.appendChild(ico("pencil"));
        edit.type = "button";
        edit.title = i18n.t("Edit {name}", { name });
        edit.setAttribute("aria-label", edit.title);
        edit.onclick = (ev) => {
          ev.stopPropagation();
          const p = projectByName(name);
          if (p) openProjectModal(p);
        };
        head.appendChild(edit);
        box.appendChild(head);
        const list = el("div", "proj-group-list");
        mine.forEach((r) => addRow(r, isEnded, list));
        box.appendChild(list);
        card.appendChild(box);
      }
    };

    byProject(active.slice().sort((a, b) => a.startDate.localeCompare(b.startDate)), false);
    if (ended.length) {
      const sub = el("div", "recur-subhead");
      sub.appendChild(el("span", null, i18n.t("Ended ({n})", { n: ended.length })));
      card.appendChild(sub);
      byProject(ended.slice().sort((a, b) => b.endDate.localeCompare(a.endDate)), true);
    }
    root.appendChild(block);
  }

  // ---------- finance categories management ----------
  // ---------- projects ----------
  // The fourth copy of the add/edit-category modal, knowingly. DROPPED.md
  // says why the three existing ones weren't unified: their save paths
  // diverge in ways a shared form would have to resolve rather than absorb.
  // This one diverges further still — it carries a date range nothing else
  // has, and deleting it un-groups expenses instead of moving them to a
  // fallback, because there is no "Other project" and an expense without a
  // project is a perfectly ordinary expense.
  // Which form to hand back to after adding a project inline, and which
  // select on it to fill in. A boolean pointing at #financeModal was enough
  // while the expense form was the only caller — the recurring form offered
  // "+ New project…" too, and picking it did nothing at all, then saved as
  // no project.
  let pendingProjectReturn = null; // { modal, select } | null

  function openProjectModal(proj, opts) {
    const editing = !!proj;
    pendingProjectReturn = (opts && opts.returnTo) || null;
    $("#projectModalTitle").textContent = editing ? i18n.t("Edit project") : i18n.t("New project");
    $("#projOrigName").value = editing ? proj.name : "";
    $("#projName").value = editing ? proj.name : "";
    $("#projColorInput").value = editing ? proj.color : "#3bb2e2";
    // Convert is offered once there is something to convert: expenses in
    // this project that were paid in a currency other than yours.
    $("#convertProjectBtn").hidden = !(editing && projectExpenses(proj).length);
    const uses = $("#projUses");
    const list = $("#projExpenses");
    if (editing) {
      // Effective entries, so a recurring expense assigned to this project
      // counts here exactly as it does in the month cards.
      const items = getEffectiveFinanceEntries()
        .filter((f) => f.project === proj.name && !f.skipped)
        .sort((a, b) => String(b.date).localeCompare(String(a.date)));
      const total = items.reduce((sum, f) => sum + f.amount, 0);
      uses.textContent = items.length
        ? i18n.tn(items.length, "{n} expense, {amount}", "{n} expenses, {amount}", { amount: formatMoney(total) })
        : i18n.t("No expenses yet");
      uses.hidden = false;
      fillProjectExpenses(list, items);
    } else { uses.hidden = true; list.hidden = true; }
    $("#deleteProjectBtn").hidden = !editing;
    $("#projectModal").hidden = false;
  }
  // Everything in the project, so "what did this actually consist of" is
  // answered where you are already looking at it rather than by scrolling
  // months. A row opens that expense, which is the other thing you come here
  // wanting to do.
  function fillProjectExpenses(list, items) {
    list.hidden = !items.length;
    if (!items.length) { list.replaceChildren(); return; }
    const rows = items.map((f) => {
      const row = el("div", "proj-expense");
      row.appendChild(el("span", "proj-expense-date", Dates().day(String(f.date), { year: false }) || String(f.date).slice(5)));
      const dot = el("span", "dot");
      dot.style.background = financeColorOf(f.category);
      row.appendChild(dot);
      const name = el("span", "proj-expense-name", f.note || f.category);
      name.title = (f.note ? f.note + " · " : "") + f.category;
      row.appendChild(name);
      if (f.virtual) {
        const badge = el("span", "recur-badge");
        badge.appendChild(ico("repeat"));
        badge.title = i18n.t("From a recurring expense");
        row.appendChild(badge);
      }
      const fx = fxOf(f);
      if (fx) row.appendChild(el("span", "fx-paid", formatIn(fx.amount, fx.currency)));
      row.appendChild(el("span", "famount" + (isProvisional(f) ? " is-provisional" : ""), formatMoney(f.amount)));
      // A generated occurrence has no entry of its own to open; its template
      // does, and that is what editing it means.
      row.onclick = () => {
        closeProjectModal();
        if (f.virtual) {
          const rec = state.data.recurringExpenses.find((r) => r.id === f.recurringId);
          if (rec) openRecurringModal(rec);
        } else openFinanceModal(f);
      };
      return row;
    });
    list.replaceChildren(...rows);
  }

  function closeProjectModal() { $("#projectModal").hidden = true; }
  // Backing out of a project opened from the expense form puts you back in
  // the expense form, with whatever was selected before still selected.
  function cancelProjectModal() {
    closeProjectModal();
    const back = pendingProjectReturn;
    if (back) {
      pendingProjectReturn = null;
      // Back to whatever it was before "+ New project…" was picked, so
      // cancelling the project leaves the form as it was found.
      fillProjectSelect($(back.select), $(back.select).dataset.prevValue || "");
      $(back.modal).hidden = false;
    }
  }

  async function saveProjectFromForm(ev) {
    ev.preventDefault();
    const orig = $("#projOrigName").value;
    const name = $("#projName").value.trim();
    const color = $("#projColorInput").value;
    if (!name) return;
    const clash = (p) => p.name.toLowerCase() === name.toLowerCase();
    const projects = state.data.projects;

    if (!orig) {
      if (projects.some(clash)) { toast(i18n.t("That project already exists"), true); return; }
      const now = new Date().toISOString();
      const item = { id: uid(), name, color, createdAt: now, updatedAt: now };
      projects.push(item);
    } else {
      const proj = projects.find((p) => p.name === orig);
      if (!proj) return;
      if (name !== proj.name && projects.some((p) => p !== proj && clash(p))) {
        toast(i18n.t("A project with that name already exists"), true);
        return;
      }
      proj.color = color;
      if (name !== proj.name) {
        // The id stays put — it's the merge identity — and the name cascades
        // across the entries that reference it, exactly as a finance category
        // rename does.
        const old = proj.name;
        proj.name = name;
        renameProject(state.data, old, name);
      }
    }
    closeProjectModal();
    rebuildProjectColorMap();
    buildProjectFilter();
    const back = pendingProjectReturn;
    if (back) {
      pendingProjectReturn = null;
      fillProjectSelect($(back.select), name);
      $(back.modal).hidden = false;
    }
    render();
    await persist();
    toast(orig ? i18n.t("Project updated") : i18n.t("Project added"));
  }

  // ---------- convert ----------
  // Two ways in, because they are the two ways you actually know the number.
  // Either you looked up the rate, or — far more often — the statement
  // arrived and the trip came to a figure, and the rate is whatever makes
  // that true. The second includes your bank's spread and fees, which no
  // published rate does, so it is the more accurate of the two.
  let convertingProject = null;

  // ---------- looking a rate up ----------
  // Google has no public FX API — Google Finance never exposed one and the
  // old Currency API was retired — so "check with Google" is not a thing that
  // can be built. These two are keyless and send CORS headers, which is what
  // a browser-only app actually needs: no proxy, no key in localStorage.
  //
  // Two sources with different failure modes, for the same reason the media
  // lookups have a primary and a fallback: an API host and a CDN do not go
  // down together.
  //
  // Both answer in the direction LifeLog stores — `rate` is home per foreign,
  // so 1 CHF = <rate> ILS (see saveFinanceFromForm).
  const FX_TIMEOUT_MS = 8000;

  async function fxJson(url) {
    const ctl = new AbortController();
    const timer = setTimeout(() => ctl.abort(), FX_TIMEOUT_MS);
    try {
      const r = await fetch(url, { signal: ctl.signal, cache: "no-store" });
      return r.ok ? await r.json() : null;
    } catch (e) {
      return null;
    } finally {
      clearTimeout(timer);
    }
  }

  // Six significant digits rather than a fixed number of decimals: 4dp is
  // plenty for 1 CHF = 4.1234 ILS and destroys 1 IDR = 0.000234 ILS, which
  // would round to 0.0002 and be wrong by more than a tenth.
  const fxRound = (n) => +Number(n).toPrecision(6);

  // `date` is the expense's own, not today's. An expense on 4 June converted
  // at today's rate is a number that was never true. ECB publishes on
  // business days only, so a weekend asks for and receives the Friday before
  // it — which the caller says out loud rather than hiding.
  async function fetchRate(from, to, date) {
    const f = String(from || "").toUpperCase();
    const t = String(to || "").toUpperCase();
    if (!f || !t) return null;
    if (f === t) return { rate: 1, date: date || "", source: "" };
    const day = /^\d{4}-\d{2}-\d{2}$/.test(date || "") && date <= todayStr() ? date : "latest";

    const a = await fxJson(`https://api.frankfurter.dev/v1/${day}?base=${f}&symbols=${t}`);
    const ar = a && a.rates && +a.rates[t];
    if (isFinite(ar) && ar > 0) return { rate: fxRound(ar), date: a.date || "", source: "ECB" };

    // Same numbers off a CDN, version-pinned to the same day, so a dead API
    // host isn't a dead button.
    const lo = f.toLowerCase(), tlo = t.toLowerCase();
    const b = await fxJson(`https://cdn.jsdelivr.net/npm/@fawazahmed0/currency-api@${day}/v1/currencies/${lo}.json`);
    const br = b && b[lo] && +b[lo][tlo];
    if (isFinite(br) && br > 0) return { rate: fxRound(br), date: b.date || "", source: "Currency API" };
    return null;
  }

  // Rates for many dates at once, for freezing a plan's past charges. One
  // request where there would otherwise be one per occurrence: Frankfurter
  // serves a date range, and its reply is keyed by date.
  //
  // It only quotes business days, so a charge that falls on a weekend or a
  // holiday has no key of its own and takes the last quoted day before it —
  // which is the rate that was actually in force when the card was charged.
  async function fetchRateSeries(from, to, start, end) {
    const f = String(from || "").toUpperCase(), t = String(to || "").toUpperCase();
    if (!f || !t || f === t) return null;
    const j = await fxJson(`https://api.frankfurter.dev/v1/${start}..${end}?base=${f}&symbols=${t}`);
    const rates = j && j.rates;
    if (!rates || typeof rates !== "object") return null;
    const days = Object.keys(rates).sort();
    if (!days.length) return null;
    return {
      source: "ECB",
      // Last quote on or before the date asked for; null before the series
      // starts, so the caller can fall back rather than invent one.
      on(dateStr) {
        let lo = 0, hi = days.length - 1, found = null;
        while (lo <= hi) {
          const mid = (lo + hi) >> 1;
          if (days[mid] <= dateStr) { found = days[mid]; lo = mid + 1; } else hi = mid - 1;
        }
        const v = found && +rates[found][t];
        return isFinite(v) && v > 0 ? { rate: fxRound(v), date: found } : null;
      },
    };
  }

  // Anything the series could not answer is asked for one date at a time,
  // through the same two-host lookup a single expense uses. Capped, because
  // this is the fallback for a dead range endpoint and a decade of a weekly
  // bill is not worth five hundred requests — it fills what it can and the
  // caller says how many that was.
  const RATE_BACKFILL_CAP = 60;
  const RATE_BACKFILL_CONCURRENCY = 5;
  async function fetchRatesOneByOne(code, home, dates) {
    const out = new Map();
    const queue = dates.slice(0, RATE_BACKFILL_CAP);
    let next = 0;
    const worker = async () => {
      for (;;) {
        const i = next++;
        if (i >= queue.length) return;
        const got = await fetchRate(code, home, queue[i]);
        if (got) out.set(queue[i], got.rate);
      }
    };
    await Promise.all(Array.from({ length: RATE_BACKFILL_CONCURRENCY }, worker));
    return out;
  }

  // Freeze a rate onto every past occurrence that hasn't got one. Future
  // dates are deliberately left alone: a charge that hasn't happened has no
  // rate yet, and writing today's would dress a forecast up as a fact.
  async function fetchPastRatesFor(rec, btn) {
    const home = homeCurrency();
    if (!rec || !rec.currency || rec.currency === home) { toast(i18n.t("This plan is already in {currency}", { currency: home })); return; }
    const today = new Date(); today.setHours(0, 0, 0, 0);
    const missing = recurringOccurrences(rec, today)
      .filter((o) => !o.skipped && o.date <= todayStr() && !(rec.rates && rec.rates[o.date]))
      .map((o) => o.date);
    if (!missing.length) { toast(i18n.t("Every past charge already has its own rate")); return; }

    const label = btn ? btn.textContent : "";
    if (btn) { btn.disabled = true; btn.textContent = i18n.tn(missing.length, "Looking up {n} rate…", "Looking up {n} rates…"); }
    try {
      const found = new Map();
      // The range starts a week early on purpose. A charge on the 15th of a
      // month that falls on a Saturday has no quote of its own and takes the
      // preceding business day's — which is outside the range if the range
      // begins on the charge itself, leaving the very first date unanswered.
      // A week covers any weekend and every public holiday run worth having.
      const series = await fetchRateSeries(
        rec.currency, home, addDaysStr(missing[0], -7), missing[missing.length - 1]);
      if (series) for (const d of missing) {
        const hit = series.on(d);
        if (hit) found.set(d, hit.rate);
      }
      const stillMissing = missing.filter((d) => !found.has(d));
      if (stillMissing.length) {
        for (const [d, r] of await fetchRatesOneByOne(rec.currency, home, stillMissing)) found.set(d, r);
      }
      if (!found.size) { toast(i18n.t("Couldn't reach rates for {currency} — set them per charge instead", { currency: rec.currency }), true); return; }
      rec.rates = { ...(rec.rates || {}), ...Object.fromEntries(found) };
      const short = missing.length - found.size;
      render();
      await persist();
      toast(short
        ? i18n.t("Froze {n} rates — {short} dates couldn't be reached", { n: found.size, short })
        : i18n.tn(found.size, "Froze the rate for {n} charge", "Froze the rate for {n} charges"), !!short);
      // Reopen so the occurrence list shows what the charges actually came to.
      openRecurringModal(state.data.recurringExpenses.find((x) => x.id === rec.id));
    } finally {
      if (btn) { btn.disabled = false; btn.textContent = label; }
    }
  }

  // What the last successful lookup said, so the form can name the date and
  // source it used. Cleared by any rate that isn't the one it returned, which
  // is how typing over it makes the note go away on its own.
  let lastFx = null;

  function fxNote(code, rate) {
    if (!lastFx || lastFx.code !== code || lastFx.rate !== rate) return "";
    const d = lastFx.date;
    const pretty = /^\d{4}-\d{2}-\d{2}$/.test(d)
      ? Dates().day(d, { year: false })
      : "";
    return pretty ? " — " + i18n.t("{source} rate for {date}", { source: lastFx.source, date: pretty }) : "";
  }

  // Shared by both buttons: the lookup, the button's own busy state, and the
  // one toast that says why nothing happened.
  async function runRateLookup(btn, code, date, onRate) {
    const home = homeCurrency();
    if (!code || code === home) { toast(i18n.t("Pick a currency other than {currency}", { currency: home })); return; }
    const label = btn.textContent;
    btn.disabled = true;
    btn.textContent = "…";
    try {
      const got = await fetchRate(code, home, date);
      if (!got) { toast(i18n.t("Couldn't reach a rate for {currency} — type it in", { currency: code }), true); return; }
      lastFx = { code, rate: got.rate, date: got.date, source: got.source };
      onRate(got);
    } finally {
      btn.disabled = false;
      btn.textContent = label;
    }
  }

  // With the Ledger's "Exchange rates" option on its default, a rate box
  // fills itself whenever it is empty or still holds a rate nobody chose (a
  // plan's fallback, or what this did a moment ago) and the currency or date
  // changes. A rate you typed is never replaced. Look up is hidden while
  // this is on, and comes back only when a lookup fails, so there is still a
  // way to ask again once you're back online.
  let autoRateSeq = 0;
  function markAutoRate(box, rate) {
    if (rate === "" || rate == null) delete box.dataset.autoRate;
    else box.dataset.autoRate = String(rate);
  }
  async function autoRate(box, label, btn, code, date, onRate) {
    const seq = String(++autoRateSeq);
    box.dataset.autoSeq = seq;
    const auto = state.visual.autoRates !== "button";
    if (!auto || box.dataset.autoFailed !== code + "|" + date) btn.hidden = auto;
    if (!auto || label.hidden) return;
    const home = homeCurrency();
    if (!code || code === home) return;
    const before = box.value.trim();
    if (before && before !== box.dataset.autoRate) return;
    if (before && box.dataset.autoKey === code + "|" + date) return;
    const got = await fetchRate(code, home, date).catch(() => null);
    if (box.dataset.autoSeq !== seq) return;
    if (!got) { box.dataset.autoFailed = code + "|" + date; btn.hidden = false; return; }
    delete box.dataset.autoFailed;
    if (label.hidden || box.value.trim() !== before) return;
    box.value = got.rate;
    markAutoRate(box, got.rate);
    box.dataset.autoKey = code + "|" + date;
    lastFx = { code, rate: got.rate, date: got.date, source: got.source };
    onRate(got);
  }
  const autoFinanceRate = () =>
    autoRate($("#finRate"), $("#finRateLabel"), $("#finRateFetchBtn"), $("#finCurrency").value, $("#finDate").value, applyFinanceCurrencyUI);
  const autoRecurringRate = () =>
    autoRate($("#recRate"), $("#recRateLabel"), $("#recRateFetchBtn"), $("#recCurrency").value, todayStr(), applyRecurringCurrencyUI);
  function autoOccRate() {
    const m = /\(([A-Z]{3})\)/.exec($("#recOccAmountLabel").textContent);
    const date = $("#recOccDate").value;
    // A charge still to come has no rate yet; the plan's fallback stands,
    // and Look up is there for whoever wants today's instead.
    if (!m || !date || date > todayStr()) { $("#recOccRateFetchBtn").hidden = false; return; }
    autoRate($("#recOccRate"), $("#recOccRateLabel"), $("#recOccRateFetchBtn"), m[1], date, applyRecurringOccCurrencyUI);
  }

  function openConvertModal(proj) {
    convertingProject = proj;
    const codes = projectCurrencies(proj);
    fillSelect($("#convCurrency"), codes.map((c) => ({ value: c, label: c })), codes[0] || "");
    $("#convCurrencyLabel").hidden = codes.length < 2;
    $("#convertModalTitle").textContent = i18n.t("Convert {project}", { project: proj.name });
    $("#convProjName").value = proj.name;
    $("#convTotalLabel").firstChild.textContent = i18n.t("Total charged in {currency}", { currency: homeCurrency() }) + " ";
    $("#convTotal").value = "";
    $("#convRate").value = "";
    updateConvertIntro();
    $("#projectModal").hidden = true;
    $("#convertModal").hidden = false;
  }

  // Restated whenever the currency changes: how many expenses are about to
  // move, what they came to in that currency, and the rate they are on now.
  function updateConvertIntro() {
    const proj = convertingProject;
    if (!proj) return;
    const code = $("#convCurrency").value;
    const own = projectExpenses(proj, code);
    const fxTotal = own.reduce((sum, f) => sum + (+f.fxAmount || 0), 0);
    const rates = [...new Set(own.map((f) => f.rate))];
    const convv = { total: formatIn(fxTotal, code), rate: String(rates[0]), rates: rates.length };
    $("#convIntro").textContent = rates.length === 1
      ? (own.every((f) => f.rateConfirmed)
        ? i18n.tn(own.length, "{n} expense totalling {total}, converted at {rate}.", "{n} expenses totalling {total}, converted at {rate}.", convv)
        : i18n.tn(own.length, "{n} expense totalling {total}, provisionally at {rate}.", "{n} expenses totalling {total}, provisionally at {rate}.", convv))
      : i18n.tn(own.length, "{n} expense totalling {total}, at {rates} different rates.", "{n} expenses totalling {total}, at {rates} different rates.", convv);
    if (!$("#convRate").value && rates.length === 1) $("#convRate").value = rates[0];
    updateConvertSummary();
  }

  function closeConvertModal() { $("#convertModal").hidden = true; convertingProject = null; }

  // Every foreign expense in the project, optionally narrowed to one
  // currency. Real entries only, for two reasons that both still hold now
  // that a recurring expense CAN be foreign (0.165.0): a recurring
  // occurrence is generated rather than stored, so there is nothing to
  // restamp; and a plan's rates are frozen per charge on purpose, so
  // settling a whole project at one rate must not reach in and restate
  // them — that is the drift occurrenceFx exists to prevent. A foreign
  // plan inside a converted project therefore keeps its own rates, which
  // is the intended answer rather than an oversight.
  const projectExpenses = (proj, code) => state.data.financeEntries
    .filter((f) => f.project === proj.name && f.currency && +f.fxAmount
      && f.currency !== homeCurrency() && (!code || f.currency === code));

  // The distinct currencies a project was spent in, biggest total first — a
  // trip through Switzerland and Italy is two, and Convert settles one at a
  // time rather than pretending they share a rate.
  function projectCurrencies(proj) {
    const totals = {};
    for (const f of projectExpenses(proj)) totals[f.currency] = (totals[f.currency] || 0) + (+f.fxAmount || 0);
    return Object.keys(totals).sort((a, b) => totals[b] - totals[a]);
  }

  function convertFxTotal() {
    if (!convertingProject) return 0;
    return projectExpenses(convertingProject, $("#convCurrency").value)
      .reduce((s, f) => s + (+f.fxAmount || 0), 0);
  }

  function updateConvertSummary() {
    const rate = parseFloat($("#convRate").value);
    const fxTotal = convertFxTotal();
    const out = $("#convSummary");
    if (!isFinite(rate) || rate <= 0 || !fxTotal) { out.hidden = true; return; }
    out.textContent = formatIn(fxTotal, $("#convCurrency").value) + " → " + formatMoney(fxTotal * rate);
    out.hidden = false;
  }

  async function saveConvertFromForm(ev) {
    ev.preventDefault();
    const proj = convertingProject;
    if (!proj) return;
    const rate = parseFloat($("#convRate").value);
    if (!isFinite(rate) || rate <= 0) { toast(i18n.t("Give a rate, or a total to work it out from"), true); return; }
    const code = $("#convCurrency").value;
    const own = projectExpenses(proj, code);
    for (const f of own) {
      f.rate = rate;
      f.amount = Math.round((+f.fxAmount || 0) * rate * 100) / 100;
    }
    // Settlement is recorded per expense, not on the project: a trip through
    // Switzerland and Italy is converted one currency at a time, and the
    // francs being settled says nothing about the euros.
    for (const f of own) f.rateConfirmed = true;
    closeConvertModal();
    render();
    await persist();
    toast(i18n.tn(own.length, "Converted {n} expense at {rate}", "Converted {n} expenses at {rate}", { rate: String(rate) }));
  }

  async function deleteCurrentProject() {
    const proj = state.data.projects.find((p) => p.name === $("#projOrigName").value);
    if (!proj) return;
    const n = [...state.data.financeEntries, ...state.data.recurringExpenses].filter((f) => f.project === proj.name).length;
    // Un-grouped, not deleted, and not moved to a fallback: the expenses are
    // real and stay exactly where they are in their months. Only the grouping
    // goes, which is the thing being deleted.
    if (n > 0 && !confirm(i18n.tn(n, "Delete “{project}”? Its {n} expense stays where it is, just no longer grouped.", "Delete “{project}”? Its {n} expenses stay where they are, just no longer grouped.", { project: proj.name }))) return;
    state.data.projects = state.data.projects.filter((p) => p !== proj);
    renameProject(state.data, proj.name, null);
    closeProjectModal();
    rebuildProjectColorMap();
    buildProjectFilter();
    render();
    await persist();
    toast(i18n.t("Project deleted"));
  }

  function openFinanceCatModal(cat) {
    const editing = !!cat;
    $("#financeCatModalTitle").textContent = editing ? i18n.t("Edit finance category") : i18n.t("Add finance category");
    $("#finCatOrigName").value = editing ? cat.name : "";
    $("#finCatName").value = editing ? cat.name : "";
    $("#finCatColorInput").value = editing ? cat.color : "#3bb2e2";
    const uses = $("#finCatUses");
    if (editing) {
      const n = (countBy(state.data.financeEntries, (f) => f.category)[cat.name] || 0)
        + (countBy(state.data.recurringExpenses, (r) => r.category)[cat.name] || 0);
      uses.textContent = i18n.tn(n, "{n} entry uses this", "{n} entries use this");
      uses.hidden = false;
    } else uses.hidden = true;
    $("#deleteFinanceCatBtn").hidden = !editing;
    catSheetSubs = ((editing && cat.subs) || []).map((x) => ({ id: x.id, name: x.name, orig: x.name }));
    $("#finCatNewSub").value = "";
    renderCatSheetSubs();
    $("#financeCatModal").hidden = false;
  }

  // The sheet edits a draft of the subs; Save applies it, renames and
  // removals carried to every expense that uses them.
  let catSheetSubs = [];
  function renderCatSheetSubs() {
    const wrap = $("#finCatSubItems");
    wrap.innerHTML = "";
    catSheetSubs.forEach((x, i) => {
      const row = el("div", "note-list-row");
      const input = document.createElement("input");
      input.type = "text";
      input.value = x.name;
      input.setAttribute("aria-label", i18n.t("Subcategory {n}", { n: i + 1 }));
      input.oninput = () => { x.name = input.value; };
      input.onkeydown = (ev) => { if (ev.key === "Enter") { ev.preventDefault(); $("#finCatNewSub").focus(); } };
      const del = el("button", "note-list-del");
      del.appendChild(ico("x"));
      del.type = "button";
      del.setAttribute("aria-label", i18n.t("Remove subcategory {name}", { name: x.name }));
      del.onclick = () => { catSheetSubs.splice(i, 1); renderCatSheetSubs(); };
      row.append(input, del);
      wrap.appendChild(row);
    });
  }
  function addCatSheetSub() {
    const input = $("#finCatNewSub");
    const name = input.value.trim();
    if (!name) return;
    catSheetSubs.push({ id: uid(), name, orig: null });
    input.value = "";
    renderCatSheetSubs();
  }
  function subUses(parent, sub) {
    const low = sub.toLowerCase();
    const on = (x) => x.category === parent && String(x.subcategory || "").toLowerCase() === low;
    return state.data.financeEntries.filter(on).length + state.data.recurringExpenses.filter(on).length
      + state.data.recurringExpenses.reduce((n, r) => n + (r.extras || []).filter(on).length, 0);
  }
  // Checks the sheet's draft against `cat` before anything is saved, and
  // asks before removing a sub that's in use. Null when it can't be saved.
  function planCatSheetSubs(cat) {
    addCatSheetSub();
    const draft = catSheetSubs.map((x) => ({ ...x, name: x.name.trim() })).filter((x) => x.name);
    const names = draft.map((x) => x.name.toLowerCase());
    if (new Set(names).size !== names.length) { toast(i18n.t("Two subcategories can't share a name"), true); return null; }
    const kept = new Set(draft.map((x) => x.id));
    const removed = ((cat && cat.subs) || []).filter((x) => !kept.has(x.id));
    const used = removed.reduce((n, x) => n + subUses(cat.name, x.name), 0);
    if (used && !confirm(removed.length === 1
      ? i18n.tn(used, "{n} expense uses “{sub}”. It stays in “{category}”, with no subcategory. Remove?", "{n} expenses use “{sub}”. They stay in “{category}”, with no subcategory. Remove?", { sub: removed[0].name, category: cat.name })
      : i18n.tn(used, "{n} expense uses the subcategories you removed. It stays in “{category}”, with no subcategory. Remove?", "{n} expenses use the subcategories you removed. They stay in “{category}”, with no subcategory. Remove?", { category: cat.name }))) return null;
    return { draft, removed };
  }
  // Applies a checked draft to `cat`, which already carries its new name.
  function applyCatSheetSubs(cat, { draft, removed }) {
    for (const x of removed) {
      renameFinanceSubcategory(state.data, cat.name, x.name, null);
      state.financeActiveCats.delete(subKey(cat.name, x.name));
    }
    // In two steps, so swapping two names round can't fold them into one.
    const renamed = draft.filter((x) => x.orig != null && x.orig !== x.name);
    for (const x of renamed) renameFinanceSubcategory(state.data, cat.name, x.orig, SUB_SEP + x.id);
    for (const x of renamed) {
      renameFinanceSubcategory(state.data, cat.name, SUB_SEP + x.id, x.name);
      const k = subKey(cat.name, x.orig);
      if (state.financeActiveCats.delete(k)) state.financeActiveCats.add(subKey(cat.name, x.name));
    }
    const before = new Map((cat.subs || []).map((x) => [x.id, x]));
    const now = new Date().toISOString();
    const subs = draft.map((x) => (before.has(x.id) ? { ...before.get(x.id), name: x.name } : { id: x.id, name: x.name, createdAt: now, updatedAt: now }));
    if (subs.length) cat.subs = subs; else delete cat.subs;
  }
  function closeFinanceCatModal() { $("#financeCatModal").hidden = true; }
  function cancelFinanceCatModal() { closeFinanceCatModal(); resolvePendingCatSelect(); }

  async function saveFinanceCatFromForm(ev) {
    ev.preventDefault();
    const orig = $("#finCatOrigName").value;
    const newName = $("#finCatName").value.trim();
    const color = $("#finCatColorInput").value;
    if (!newName) return;
    // Case-insensitive, matching the to-do and journal modals: "Games" and
    // "games" are the same category to a reader, and the entries that carry
    // the name as a string can only ever point at one of them.
    const clash = (c) => c.name.toLowerCase() === newName.toLowerCase();

    if (!orig) { // adding a new category
      if (state.data.financeCategories.some(clash)) {
        toast(i18n.t("That category already exists"), true);
        return;
      }
      const now = new Date().toISOString();
      // See the journal's equivalent: this collection syncs, so it needs an
      // updatedAt for merge.js to decide between two devices.
      const added = { id: newName.toLowerCase().replace(/[^a-z0-9]+/g, "-"), name: newName, color, createdAt: now, updatedAt: now };
      const plan = planCatSheetSubs(null);
      if (!plan) return;
      applyCatSheetSubs(added, plan);
      state.data.financeCategories.push(added);
      closeFinanceCatModal();
      rebuildFinanceColorMap(); buildCatFilter(); render();
      await persist();
      toast(i18n.t("Finance category added"));
      resolvePendingCatSelect(newName);
      return;
    }

    const cat = state.data.financeCategories.find((c) => c.name === orig);
    if (!cat) return;
    if (newName !== cat.name && state.data.financeCategories.some((c) => c !== cat && clash(c))) {
      toast(i18n.t("A category with that name already exists"), true);
      return;
    }
    const plan = planCatSheetSubs(cat);
    if (!plan) return;
    cat.color = color;
    if (newName !== cat.name) {
      // id stays put across a rename (it's the merge/sync identity for this
      // category) — only the display name and the cascade below change.
      // (updatedAt isn't set here — persist() stamps it automatically for
      // anything that changed since the last save.)
      const old = cat.name;
      cat.name = newName;
      renameFinanceCategory(state.data, old, newName);
      // Its sub chips' picks are keyed by its name too.
      for (const k of [...state.financeActiveCats]) {
        if (k !== old && !k.startsWith(old + SUB_SEP)) continue;
        state.financeActiveCats.delete(k);
        state.financeActiveCats.add(newName + k.slice(old.length));
      }
    }
    applyCatSheetSubs(cat, plan);
    closeFinanceCatModal();
    rebuildFinanceColorMap(); buildCatFilter(); render();
    await persist();
    toast(i18n.t("Finance category saved"));
  }

  function deleteCurrentFinanceCategory() {
    const cat = state.data.financeCategories.find((c) => c.name === $("#finCatOrigName").value);
    if (!cat) return;
    closeFinanceCatModal();
    deleteFinanceCategory(cat);
  }

  async function deleteFinanceCategory(cat) {
    const counts = countBy(state.data.financeEntries, (f) => f.category);
    const recurCounts = countBy(state.data.recurringExpenses, (r) => r.category);
    const n = (counts[cat.name] || 0) + (recurCounts[cat.name] || 0);
    if (n > 0) {
      if (cat.name === "Other") {
        toast(i18n.t("Can't delete “Other” while it's in use"), true);
        return;
      }
      if (!confirm(i18n.tn(n, "“{category}” is used by {n} entry. Move it to “Other” and delete?", "“{category}” is used by {n} entries. Move them to “Other” and delete?", { category: cat.name }))) return;
      let other = state.data.financeCategories.find((c) => c.name === "Other");
      if (!other) { other = { id: "other", name: "Other", color: "#7a8a99" }; state.data.financeCategories.push(other); }
      renameFinanceCategory(state.data, cat.name, "Other", true);
    } else {
      if (!confirm(i18n.t("Delete category “{category}”?", { category: cat.name }))) return;
    }
    state.data.financeCategories = state.data.financeCategories.filter((c) => c !== cat);
    for (const k of [...state.financeActiveCats]) if (k === cat.name || k.startsWith(cat.name + SUB_SEP)) state.financeActiveCats.delete(k);
    rebuildFinanceColorMap();
    buildCatFilter(); render();
    await persist();
    toast(i18n.t("Finance category deleted"));
  }

  // ---------- import / export ----------
  function parseMoneyCell(s) {
    return parseFloat(String(s || "").replace(/[^0-9.\-]/g, "")) || 0;
  }
  // parses a yearly pivot-report export: each year has a 12-month x 3-column
  // (Amount, Category, Note) grid for real line items, a redundant
  // monthly-totals/category-totals matrix, and trailing ad-hoc big purchases
  // with a year-level amount + label but no month
  function parseFinanceCsv(text) {
    const rows = parseCsv(text);
    // category-totals, grand-total, and per-month-average rows repeat the
    // same label across every month column with zero/blank cells — they're
    // redundant aggregates, not real transactions, so skip the whole row
    const rowSkipLabels = new Set([
      ...state.data.financeCategories.map((c) => c.name),
      "Total", "Per Month",
    ]);
    // month-totals rows (the first 12 rows of each year block) carry a real
    // transaction in one of their month columns *and* a month name in the
    // trailing label — that label should only be excluded from the
    // whole-year-column check below, not used to skip the row's own monthly data
    const reservedLabels = new Set([...MONTHS.slice(1), ...rowSkipLabels]);
    const monthly = [];
    // The export's year-total column: a big purchase the sheet recorded
    // against the year rather than a month. It has no month to land in, so it
    // takes 1 January — the same rule the sanitizer applies to a legacy
    // yearly entry, since the kind of entry it used to become no longer
    // exists.
    const undated = [];
    let currentYear = null;
    for (const row of rows) {
      const yearMatch = (row[1] || "").trim().match(/^(\d{4}):$/);
      if (yearMatch) { currentYear = yearMatch[1]; continue; }
      if (!currentYear) continue;
      const label = (row[37] || "").trim();
      if (label && rowSkipLabels.has(label)) continue;
      for (let m = 0; m < 12; m++) {
        const amount = parseMoneyCell(row[0 + m * 3]);
        if (!amount) continue;
        const category = (row[1 + m * 3] || "").trim() || "Other";
        const note = (row[2 + m * 3] || "").trim();
        monthly.push({ date: `${currentYear}-${String(m + 1).padStart(2, "0")}-01`, amount, category, note });
      }
      if (label && !reservedLabels.has(label)) {
        const amount = parseMoneyCell(row[36]);
        if (amount) undated.push({ date: `${currentYear}-01-01`, amount, category: "Other", note: label });
      }
    }
    if (currentYear === null) throw new Error(i18n.t("No year blocks found — is this the right CSV export?"));
    return { monthly, undated };
  }
  function importFinanceCsv(file) {
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const flat = parseFlatFinanceCsv(reader.result) || ledgerOfAll(reader.result);
        const built = flat ? buildImportItems(flat) : (() => {
          const { monthly, undated } = parseFinanceCsv(reader.result);
          return buildImportItems({ financeEntries: [...monthly, ...undated] });
        })();
        reviewAndImport(i18n.t("Import Ledger CSV"), i18n.t("Pick which entries to add, disable whole years/months at once, and choose which new categories to bring in. Entries already in your data are hidden by default — turn on the toggle below to review and re-import them anyway."), built);
      } catch (e) { toast(i18n.t("Import failed: {error}", { error: e.message || e }), true); }
    };
    reader.readAsText(file);
  }
  // The Ledger's own CSV, as financeCsvText writes it: a Kind column, then
  // one row per expense or recurring plan. Files from before the Kind column
  // (expenses only, starting at Date) read too. Anything else is null, and
  // left to the Sheets pivot parser.
  const FINANCE_CSV_HEADER = ["Kind", "Date", "Amount", "Category", "Note", "Project", "Currency", "Paid", "Rate", "Repeats", "Ends", "Subcategory"];
  function financeCsvText(entries, recurring) {
    // Amount stays the home figure so the column still sums in a
    // spreadsheet (filter Kind to Expense); what was paid rides beside it.
    const rows = [FINANCE_CSV_HEADER];
    entries.slice().sort((a, b) => b.date.localeCompare(a.date)).forEach((f) =>
      rows.push(["Expense", f.date, f.amount, f.category, f.note || "",
        f.project || "", f.currency || "", f.fxAmount || "", f.rate || "", "", "", f.subcategory || ""]));
    recurring.slice().sort((a, b) => b.startDate.localeCompare(a.startDate)).forEach((r) =>
      rows.push(["Recurring", r.startDate, r.amount, r.category, r.note || "",
        r.project || "", r.currency || "", r.fxAmount || "", r.rate || "", r.interval, r.endDate || "", r.subcategory || ""]));
    return rows.map((r) => r.map(csvEsc).join(",")).join("\n");
  }
  function parseFlatFinanceCsv(text) {
    const rows = parseCsv(text);
    const head = (rows[0] || []).map((c) => String(c).trim().toLowerCase());
    const kinded = head[0] === "kind" && head[1] === "date" && head[2] === "amount";
    if (!kinded && !(head[0] === "date" && head[1] === "amount")) return null;
    const financeEntries = [], recurringExpenses = [];
    for (const row of rows.slice(1)) {
      const [kind, date, amount, category, note, project, currency, paid, rate, repeats, ends, sub] = kinded ? row : ["Expense", ...row];
      if (!/^(expense|recurring)$/i.test(String(kind || "").trim())) continue;
      if (!/^\d{4}-\d{2}-\d{2}$/.test(String(date || "").trim())) continue;
      const rec = { amount: parseMoneyCell(amount), category: (category || "").trim() || "Other" };
      if ((sub || "").trim()) rec.subcategory = sub.trim();
      if ((note || "").trim()) rec.note = note.trim();
      if ((project || "").trim()) rec.project = project.trim();
      if ((currency || "").trim()) { rec.currency = currency.trim(); rec.fxAmount = parseMoneyCell(paid); rec.rate = +rate; }
      if (String(kind).trim().toLowerCase() === "recurring") {
        recurringExpenses.push({ ...rec, startDate: date.trim(), interval: (repeats || "").trim(), ...((ends || "").trim() ? { endDate: ends.trim() } : {}) });
      } else financeEntries.push({ ...rec, date: date.trim() });
    }
    if (!financeEntries.length && !recurringExpenses.length) throw new Error(i18n.t("No rows found — is this a Ledger CSV export?"));
    return { financeEntries, recurringExpenses };
  }
  // The Ledger block of an everything-in-one CSV (see allCsvText in io.js).
  function ledgerOfAll(text) {
    try {
      const all = window.LifeLogIO.parseAllCsv(text);
      return all.financeEntries || all.recurringExpenses
        ? { financeEntries: all.financeEntries || [], recurringExpenses: all.recurringExpenses || [] } : null;
    } catch (e) { return null; }
  }
  function exportFinanceCsv() {
    if (!state.data.financeEntries.length && !state.data.recurringExpenses.length) { toast(i18n.t("Nothing in the Ledger to export")); return; }
    const items = [
      ...state.data.financeEntries.map((entry) => ({ kind: "finance", entry, dup: false, checked: true })),
      ...state.data.recurringExpenses.map((entry) => ({ kind: "recurring", entry, dup: false, checked: true })),
    ];
    openImportPicker({
      title: i18n.t("Export Ledger CSV"),
      hint: i18n.t("Pick which expenses and recurring expenses to export."),
      mode: "export",
      items,
      confirmLabel: i18n.t("Export"),
      onConfirm: (selected) => {
        if (!selected.length) { toast(i18n.t("Nothing selected")); return; }
        const of = (k) => selected.filter((i) => i.kind === k).map((i) => i.entry);
        download("lifelog-ledger.csv", financeCsvText(of("finance"), of("recurring")), "text/csv");
        toast(i18n.tn(selected.length, "Exported {n} row", "Exported {n} rows"));
      },
    });
  }

  // ---------- data lifecycle ----------
  // See keepUnknown in app.js: fields this build doesn't know about are
  // carried through rather than dropped, so a device on an older build can't
  // silently delete a newer one's data.
  const KNOWN_FINANCE_ENTRY_KEYS = new Set([
    "id", "date", "amount", "category", "subcategory", "createdAt", "updatedAt", "note", "project",
    "currency", "fxAmount", "rate", "rateConfirmed",
  ]);
  // startDate/endDate are deliberately absent: projects carried a date range
  // until 0.148.0, and one that still has it keeps it untouched through
  // keepUnknown. Nothing reads it — NOTES.md says why it went.
  const KNOWN_PROJECT_KEYS = new Set([
    "id", "name", "color", "createdAt", "updatedAt",
  ]);
  const KNOWN_RECURRING_KEYS = new Set([
    "id", "startDate", "interval", "amount", "category", "subcategory", "createdAt", "updatedAt",
    "note", "endDate", "prevId", "overrides", "pauses", "project", "chargeDay", "chargeMonth", "chargeWeekday", "combinedWith",
    // A plan billed in a currency that isn't yours: fxAmount is what you're
    // charged each period, rate is the fallback used for a date with no
    // frozen rate of its own, and rates freezes one per occurrence date.
    // `amount` stays the home-currency figure, same invariant as an expense.
    "currency", "fxAmount", "rate", "rates",
    // One-off charges on the bill, outside its schedule (see planCharges).
    "extras",
  ]);
  function sanitizeFinanceEntry(f) {
    const out = {
      id: f.id || uid(),
      date: f.date || "",
      amount: Math.abs(+f.amount) || 0,
      category: f.category || "Other",
      createdAt: f.createdAt || null,
      updatedAt: backfillUpdatedAt(f),
    };
    // Yearly entries are gone (0.150.0). One left in the data carries a bare
    // year for a date, which every month lookup below would read as NaN, so
    // it becomes an ordinary expense on 1 January of that year. The month is
    // invented — a lump had none — but a dated expense is a real row and a
    // broken date is not, and no row is deleted to make the feature go away.
    if (/^\d{4}$/.test(out.date)) out.date = out.date + "-01-01";
    // A sub of `category`, by name (0.288.0). Absent means the parent alone.
    if (f.subcategory) out.subcategory = String(f.subcategory).trim();
    if (f.note) out.note = f.note;
    // Referenced by name, exactly as `category` is — the rename cascade in
    // saveProjectFromForm is the same one finance categories already use.
    if (f.project) out.project = String(f.project);
    // All three or none: a currency without a rate can't produce the home
    // amount above, and half a conversion is worse than none. A junk trio is
    // dropped and `amount` stands on its own, which is a plain expense.
    const rate = +f.rate;
    const fxAmount = Math.abs(+f.fxAmount);
    if (f.currency && isFinite(rate) && rate > 0 && isFinite(fxAmount)) {
      out.currency = String(f.currency).toUpperCase().slice(0, 8);
      out.rate = rate;
      out.fxAmount = Math.round(fxAmount * 100) / 100;
      if (f.rateConfirmed) out.rateConfirmed = true;
    }
    const kept = keepUnknown(f, out, KNOWN_FINANCE_ENTRY_KEYS);
    // keepUnknown exists so a build older than the data can't silently drop
    // what a newer one added. `yearly` is the opposite case — a field this
    // build deliberately retired — and carrying it would leave every migrated
    // row paired with a flag that tells an older build to truncate the date
    // back to a bare year. Retired, so dropped on purpose.
    delete kept.yearly;
    return kept;
  }

  // A project is a one-off burst of spending you want totalled on its own and
  // kept out of your monthly average: a holiday, a renovation, a wedding. The
  // shape deliberately mirrors a finance category (name + colour, referenced
  // by name) and adds an optional date range, which is what lets the expense
  // form offer the right project for a date without being asked.
  // Everything that names a category or project by its name, moved to a new
  // one (or, for a project, `to` null takes the grouping off). The id stays
  // put: it's the merge identity. A recurring bill and its one-off charges
  // carry names too, which the Ledger's own rename once missed.
  // `dropSubs` is for a move to another category (deleting one moves its
  // expenses to Other): its subs don't exist there, so the expenses become
  // parent-only rather than bringing them along.
  function renameFinanceCategory(data, from, to, dropSubs) {
    const move = (x) => { x.category = to; if (dropSubs) delete x.subcategory; };
    for (const f of data.financeEntries || []) if (f.category === from) move(f);
    for (const r of data.recurringExpenses || []) {
      if (r.category === from) move(r);
      for (const x of r.extras || []) if (x.category === from) move(x);
    }
  }
  // Every expense, bill and one-off charge on a parent's sub, moved to
  // another sub's name, or with `to` null back to the parent alone (which is
  // what deleting a sub does: nothing moves out of the category).
  function renameFinanceSubcategory(data, parent, from, to) {
    const low = String(from).toLowerCase();
    const move = (x) => {
      if (String(x.subcategory || "").toLowerCase() !== low) return;
      if (to) x.subcategory = to; else delete x.subcategory;
    };
    for (const f of data.financeEntries || []) if (f.category === parent) move(f);
    for (const r of data.recurringExpenses || []) {
      if (r.category === parent) move(r);
      for (const x of r.extras || []) if (x.category === parent) move(x);
    }
  }
  function renameProject(data, from, to) {
    for (const f of [...(data.financeEntries || []), ...(data.recurringExpenses || [])]) {
      if (f.project !== from) continue;
      if (to) f.project = to; else delete f.project;
    }
  }

  function sanitizeProject(p) {
    const out = {
      id: p.id || uid(),
      name: String(p.name == null ? "" : p.name),
      color: p.color || "#7a8a99",
      updatedAt: backfillUpdatedAt(p),
    };
    if (p.createdAt) out.createdAt = p.createdAt;
    // Nothing else. A project is a name and a colour: the money, the
    // currency, the rate and whether it has been settled all live on the
    // expenses, because that is where they actually are.
    return keepUnknown(p, out, KNOWN_PROJECT_KEYS);
  }
  const financeKey = (f) => `${(f.date || "").toLowerCase()}|${+f.amount}|${(f.category || "").toLowerCase()}|${(f.subcategory || "").toLowerCase()}|${(f.note || "").toLowerCase()}|${(f.project || "").toLowerCase()}|${(f.currency || "").toUpperCase()}|${+f.fxAmount || 0}`;
  function sanitizeRecurring(r) {
    const out = {
      id: r.id || uid(),
      startDate: r.startDate || "",
      interval: ["weekly", "monthly", "yearly"].includes(r.interval) ? r.interval : "monthly",
      amount: Math.abs(+r.amount) || 0,
      category: r.category || "Other",
      createdAt: r.createdAt || null,
      updatedAt: backfillUpdatedAt(r),
    };
    if (r.subcategory) out.subcategory = String(r.subcategory).trim();
    if (r.note) out.note = r.note;
    if (r.endDate) out.endDate = r.endDate;
    const startDay = +String(out.startDate).slice(8, 10), startMonth = +String(out.startDate).slice(5, 7);
    const whole = (v, lo, hi) => v != null && v !== "" && Number.isInteger(+v) && +v >= lo && +v <= hi;
    if (out.interval === "monthly" && whole(r.chargeDay, 1, 31) && +r.chargeDay !== startDay) out.chargeDay = +r.chargeDay;
    if (out.interval === "weekly" && whole(r.chargeWeekday, 0, 6)) {
      const start = new Date(out.startDate + "T00:00:00");
      if (isNaN(start.getTime()) || +r.chargeWeekday !== start.getDay()) out.chargeWeekday = +r.chargeWeekday;
    }
    if (out.interval === "yearly" && whole(r.chargeMonth, 1, 12) && whole(r.chargeDay, 1, new Date(2024, +r.chargeMonth, 0).getDate())
      && (+r.chargeMonth !== startMonth || +r.chargeDay !== startDay)) { out.chargeMonth = +r.chargeMonth; out.chargeDay = +r.chargeDay; }
    // Foreign billing. Kept only as a complete set — a currency with no rate
    // would make every occurrence's home figure a guess, and dropping the
    // lot is better than carrying half of it into a total.
    const fxAmount = Math.abs(+r.fxAmount) || 0;
    const rate = +r.rate;
    if (r.currency && fxAmount && isFinite(rate) && rate > 0) {
      out.currency = String(r.currency);
      out.fxAmount = fxAmount;
      out.rate = rate;
      if (r.rates && typeof r.rates === "object") {
        const rates = {};
        for (const [date, v] of Object.entries(r.rates)) {
          const n = +v;
          if (/^\d{4}-\d{2}-\d{2}$/.test(date) && isFinite(n) && n > 0) rates[date] = n;
        }
        if (Object.keys(rates).length) out.rates = rates;
      }
    }
    // Every occurrence this template generates inherits it, so a subscription
    // that belongs to a project groups with the rest of it.
    if (r.project) out.project = String(r.project);
    // The plan this one took over from — kept so a bill's history still
    // reads as one chain after an import/sync round-trip (see planChain).
    if (r.prevId) out.prevId = r.prevId;
    // `combinedWith` (0.228.0 to 0.231.0) grouped plans into one row; merging
    // replaced it in 0.232.0. It stays a known key so it is dropped here
    // rather than carried, which puts every grouped plan back on its own.
    if (r.overrides && typeof r.overrides === "object") {
      const overrides = {};
      for (const [date, ov] of Object.entries(r.overrides)) {
        if (!ov || typeof ov !== "object") continue;
        const clean = {};
        if (ov.amount != null) clean.amount = Math.abs(+ov.amount) || 0;
        // On a foreign plan you change the sum you were billed, not the home
        // figure it works out to — that one is the rate's job.
        if (ov.fxAmount != null) clean.fxAmount = Math.abs(+ov.fxAmount) || 0;
        if (ov.note != null) clean.note = String(ov.note);
        if (ov.skip) clean.skip = true;
        if (Object.keys(clean).length) overrides[date] = clean;
      }
      if (Object.keys(overrides).length) out.overrides = overrides;
    }
    if (Array.isArray(r.extras)) {
      const extras = [];
      for (const x of r.extras) {
        if (!x || typeof x !== "object" || !/^\d{4}-\d{2}-\d{2}$/.test(x.date)) continue;
        const clean = { id: String(x.id || uid()), date: x.date, amount: Math.abs(+x.amount) || 0 };
        if (x.note != null) clean.note = String(x.note);
        // A one-off charge's sub belongs to its own category; without one it
        // takes the bill's category and sub both.
        if (x.category) clean.category = String(x.category);
        if (x.category && x.subcategory) clean.subcategory = String(x.subcategory).trim();
        const rate = +x.rate, fxAmount = Math.abs(+x.fxAmount);
        if (x.currency && isFinite(rate) && rate > 0 && isFinite(fxAmount)) Object.assign(clean, { currency: String(x.currency), fxAmount, rate });
        extras.push(clean);
      }
      if (extras.length) out.extras = extras;
    }
    if (Array.isArray(r.pauses)) {
      const pauses = normalizePauses(r.pauses.map((p) => {
        if (!p || typeof p !== "object" || !p.from) return null;
        const clean = { from: String(p.from) };
        if (p.to) clean.to = String(p.to);
        return clean;
      }).filter(Boolean));
      if (pauses.length) out.pauses = pauses;
    }
    return keepUnknown(r, out, KNOWN_RECURRING_KEYS);
  }
  const recurringKey = (r) => `${r.startDate}|${r.interval}|${+r.amount}|${(r.category || "").toLowerCase()}|${(r.subcategory || "").toLowerCase()}|${(r.note || "").toLowerCase()}`;

  // ---------- events ----------
  // Finance-specific DOM wiring; called from app.js's wire().
  function wire() {
    wireCategorySelect("#finCategory", "#financeModal", true);
    $("#finNote").addEventListener("input", suggestFinanceCategory);
    $("#finCategory").addEventListener("change", () => { finCatChosen = true; $("#finCatHint").hidden = true; });
    wireCategorySelect("#recCategory", "#recurringModal", true);
    wireCategorySelect("#planCategory", "#changePlanModal", true);

    // Basic math in the amount fields: "50-25" auto-resolves to 25.
    attachMathInput("#finAmount");
    attachMathInput("#recAmount");
    attachCurrencyPaste("#finAmount", "#finCurrency");
    attachCurrencyPaste("#recAmount", "#recCurrency");
    attachMathInput("#recOccAmount");
    attachMathInput("#planAmount");

    $("#cancelFinanceBtn").onclick = closeFinanceModal;
    $("#financeForm").onsubmit = saveFinanceFromForm;
    $("#deleteFinanceBtn").onclick = deleteCurrentFinanceEntry;
    $("#makeRecurringBtn").onclick = makeEntryRecurring;

    $("#cancelRecurringBtn").onclick = closeRecurringModal;
    $("#recurringForm").onsubmit = saveRecurringFromForm;
    $("#deleteRecurringBtn").onclick = deleteCurrentRecurring;
    $("#convertRecurringBtn").onclick = convertRecurringToEntries;
    $("#changePlanBtn").onclick = () => {
      const rec = state.data.recurringExpenses.find((x) => x.id === $("#recId").value);
      if (rec) openChangePlanModal(rec);
    };
    $("#cancelChangePlanBtn").onclick = closeChangePlanModal;
    $("#changePlanForm").onsubmit = saveChangePlanFromForm;
    $("#pauseBtn").onclick = () => {
      const rec = state.data.recurringExpenses.find((x) => x.id === $("#recId").value);
      if (!rec) return;
      if (isPausedOn(rec, todayStr())) resumeCurrentRecurring(rec); else openPauseModal(rec, null);
    };
    $("#cancelPauseBtn").onclick = closePauseModal;
    $("#pauseForm").onsubmit = savePauseFromForm;
    $("#deletePauseBtn").onclick = deleteCurrentPause;
    $("#addExtraBtn").onclick = () => {
      const rec = state.data.recurringExpenses.find((x) => x.id === $("#recId").value);
      setRecToolsOpen(false);
      if (rec) openRecurringOccModal(rec, null);
    };
    $("#mergeBtn").onclick = () => {
      const rec = state.data.recurringExpenses.find((x) => x.id === $("#recId").value);
      setRecToolsOpen(false);
      if (rec) openMergePicker(rec);
    };
    $("#linkPastExpensesBtn").onclick = $("#recLinkOfferBtn").onclick = () => {
      const rec = state.data.recurringExpenses.find((x) => x.id === $("#recId").value);
      setRecToolsOpen(false);
      if (rec) openLinkPastExpensesPicker(rec);
    };
    $("#cancelRecOccBtn").onclick = closeRecurringOccModal;
    $("#recurringOccForm").onsubmit = saveRecurringOccFromForm;
    $("#resetRecOccBtn").onclick = resetRecurringOcc;
    $("#editRecTemplateBtn").onclick = () => {
      const rec = state.data.recurringExpenses.find((x) => x.id === $("#recOccRecId").value);
      closeRecurringOccModal();
      if (rec) openRecurringModal(rec);
    };

    $("#cancelFinanceCatBtn").onclick = cancelFinanceCatModal;
    $("#financeCatForm").onsubmit = saveFinanceCatFromForm;
    // Enter adds the sub rather than saving the sheet; the + line is the
    // checklist's.
    $("#finCatNewSub").onkeydown = (ev) => { if (ev.key === "Enter") { ev.preventDefault(); addCatSheetSub(); } };
    $("#deleteFinanceCatBtn").onclick = deleteCurrentFinanceCategory;

    $("#finCurrency").onchange = () => {
      const code = $("#finCurrency").value;
      // Switching to a foreign currency with an empty rate box borrows the
      // project's, if it has one — the common case is that they match.
      if (code !== homeCurrency() && !$("#finRate").value) {
        const pfx = projectFx($("#finProject").value);
        if (pfx && pfx.currency === code) $("#finRate").value = pfx.rate;
      }
      applyFinanceCurrencyUI();
      autoFinanceRate();
    };
    $("#finDate").addEventListener("change", autoFinanceRate);
    $("#finRate").oninput = applyFinanceCurrencyUI;
    $("#finRateFetchBtn").onclick = () =>
      runRateLookup($("#finRateFetchBtn"), $("#finCurrency").value, $("#finDate").value, (got) => {
        $("#finRate").value = got.rate;
        applyFinanceCurrencyUI();
      });
    $("#finAmount").addEventListener("input", applyFinanceCurrencyUI);

    // The recurring form's three, mirroring the expense form's above. Its
    // "Look up" asks for today's rate rather than a date's: a plan has no one
    // date, and this box is the fallback for dates that have no rate yet.
    $("#recCurrency").onchange = () => { applyRecurringCurrencyUI(); autoRecurringRate(); };
    $("#recInterval").onchange = () => fillChargeOn(null);
    $("#recStart").addEventListener("change", () => {
      if ($("#recStart").value && $("#recChargeDay").dataset.followsStart === "true") fillChargeOn(null);
    });
    $("#recChargeMonth").onchange = () => {
      const month = +$("#recChargeMonth").value, daySel = $("#recChargeDay");
      fillDayOptions(daySel, 1, daysInMonthOf(month), String);
      if (!daySel.value) daySel.value = String(daysInMonthOf(month));
      daySel.dataset.followsStart = String(chargeOnPicked().same);
    };
    $("#recChargeDay").onchange = () => {
      $("#recChargeDay").dataset.followsStart = String(chargeOnPicked().same);
    };
    $("#recRate").oninput = applyRecurringCurrencyUI;
    $("#recRateFetchBtn").onclick = () =>
      runRateLookup($("#recRateFetchBtn"), $("#recCurrency").value, todayStr(), (got) => {
        $("#recRate").value = got.rate;
        applyRecurringCurrencyUI();
      });
    $("#recAmount").addEventListener("input", applyRecurringCurrencyUI);
    $("#recFetchRatesBtn").onclick = () => {
      const rec = state.data.recurringExpenses.find((x) => x.id === $("#recId").value);
      setRecToolsOpen(false);
      if (rec) fetchPastRatesFor(rec, $("#recFetchRatesBtn"));
    };

    // And the occurrence editor's, where the date is known, so the lookup
    // asks for the rate that day actually had.
    $("#recOccRate").oninput = applyRecurringOccCurrencyUI;
    $("#recOccDate").addEventListener("change", autoOccRate);
    $("#recOccAmount").addEventListener("input", applyRecurringOccCurrencyUI);
    $("#recOccRateFetchBtn").onclick = () => {
      const rec = state.data.recurringExpenses.find((x) => x.id === $("#recOccRecId").value);
      const fx = rec && fxOf(rec);
      if (!fx) return;
      runRateLookup($("#recOccRateFetchBtn"), fx.currency, $("#recOccDate").value, (got) => {
        $("#recOccRate").value = got.rate;
        applyRecurringOccCurrencyUI();
      });
    };

    $("#convertProjectBtn").onclick = () => {
      const proj = state.data.projects.find((p) => p.name === $("#projOrigName").value);
      if (proj) openConvertModal(proj);
    };
    // No single date here — a project spans them — so Convert asks for the
    // latest rate, which is the one you are settling at.
    $("#convRateFetchBtn").onclick = () =>
      runRateLookup($("#convRateFetchBtn"), $("#convCurrency").value, "", (got) => {
        $("#convRate").value = got.rate;
        $("#convRate").dispatchEvent(new Event("input", { bubbles: true }));
      });
    $("#cancelConvertBtn").onclick = closeConvertModal;
    $("#convertForm").onsubmit = saveConvertFromForm;
    $("#convCurrency").onchange = () => { $("#convRate").value = ""; $("#convTotal").value = ""; updateConvertIntro(); };
    $("#convRate").oninput = () => { $("#convTotal").value = ""; updateConvertSummary(); };
    // Typing what the statement says derives the rate, rather than making you
    // do the division. The two fields drive each other, last one edited wins.
    $("#convTotal").oninput = () => {
      const total = parseFloat($("#convTotal").value);
      const fxTotal = convertFxTotal();
      if (!isFinite(total) || total <= 0 || !fxTotal) return;
      $("#convRate").value = Math.round((total / fxTotal) * 1e6) / 1e6;
      updateConvertSummary();
    };

    $("#cancelProjectBtn").onclick = cancelProjectModal;
    $("#projectForm").onsubmit = saveProjectFromForm;
    $("#deleteProjectBtn").onclick = deleteCurrentProject;
    // "+ New project…" hides the expense form, opens the project one, and
    // comes back with the new project selected — the same round trip
    // wireCategorySelect does for categories.
    $("#finProject").onchange = () => {
      const sel = $("#finProject");
      if (sel.value !== ADD_PROJECT_OPTION) {
        sel.dataset.prevValue = sel.value;
        inheritProjectCurrency();
        return;
      }
      $("#financeModal").hidden = true;
      openProjectModal(null, { returnTo: { modal: "#financeModal", select: "#finProject" } });
    };
    // The same offer on the recurring form, which had the option in its
    // dropdown and no handler behind it.
    $("#recMoreBtn").onclick = (ev) => {
      // Or the document listener below would close it in the same click.
      ev.stopPropagation();
      setRecToolsOpen($("#recMoreBtn").getAttribute("aria-expanded") !== "true");
    };
    // Picking one is the end of the menu's job, whatever it then opens.
    $("#recMoreMenu").querySelectorAll("button").forEach((b) => {
      b.addEventListener("click", () => setRecToolsOpen(false));
    });
    // Same dismissal as the + menu: anywhere else closes it.
    document.addEventListener("click", () => setRecToolsOpen(false));
    $("#recProject").onchange = () => {
      const sel = $("#recProject");
      if (sel.value !== ADD_PROJECT_OPTION) { sel.dataset.prevValue = sel.value; return; }
      $("#recurringModal").hidden = true;
      openProjectModal(null, { returnTo: { modal: "#recurringModal", select: "#recProject" } });
    };
    $("#exportFinanceCsvBtn").onclick = exportFinanceCsv;
    $("#importFinanceCsvBtn").onclick = () => $("#importFinanceCsvInput").click();
    $("#importFinanceCsvInput").onchange = (e) => { if (e.target.files[0]) importFinanceCsv(e.target.files[0]); e.target.value = ""; };
  }

  window.LifeLogFinance = {
    init,
    // the quick-add window's amount field (widgets.js)
    currencyGlyph,
    wire,
    // the search page (search.js, 0.251.0)
    openRecurringModal,
    amountText: (x) => (x && x.amount ? formatMoney(x.amount) : ""),
    formatMoney,
    // data lifecycle (used by app.js's emptyData/normalize/import infra)
    seedFinanceCategories,
    sanitizeFinanceEntry,
    sanitizeProject,
    sanitizeRecurring,
    financeKey,
    recurringKey,
    // the Ledger CSV round trip (test/finance.test.js)
    financeCsvText, parseFlatFinanceCsv,
    // pure date/recurrence math (exported for test/finance.test.js)
    recurringOccurrences,
    planCharges,
    occurrenceFx,
    nextRecurringDate,
    addMonthsClamped,
    addDaysStr,
    nextOccurrenceDateAfter,
    splitRecurring,
    rekeyOccurrenceMaps,
    mergePlans,
    planChain,
    isPausedOn,
    normalizePauses,
    setPause, resumeOn, livePauseIndex, setOccurrence, resetOccurrence,
    renameFinanceCategory, renameFinanceSubcategory, renameProject,
    subKey, parseSubKey, catLabel, SUB_SEP,
    // bills logged by hand and this month's pace (0.309.0), for the bridge and tests
    spotBills, monthPace, billKeyOf, PACE, linkEntriesToPlan,
    localDateStr,
    closestOccurrenceDate,
    // exported for test/finance.test.js — the date-range reply's shape and
    // its last-quote-on-or-before rule are the parts worth pinning down
    fetchRateSeries,
    parseMoneyCell,
    monthSortAsc,
    evalMathExpr,
    parsePastedAmount,
    expensePrefill,
    // shared lookups/formatting (used by the shared import picker rows)
    rebuildFinanceColorMap,
    financeColorOf,
    rebuildProjectColorMap,
    projectColorOf,
    groupRunsByProject,
    formatMoney,
    financeYears,
    // the Recap reads a year's spending, which has to include the charges a
    // recurring plan generates rather than only the ones stored as entries
    getEffectiveFinanceEntries,
    // views (dispatched from app.js's render())
    renderFinanceEntries,
    renderFinanceStats,
    // cross-view search match count (app.js's tab match badges)
    getFilteredFinance,
    // modals (add menu, filter-chip edit, Escape/overlay close)
    openFinanceModal,
    closeFinanceModal,
    openRecurringModal,
    closeRecurringModal,
    closeChangePlanModal,
    closePauseModal,
    openFinanceCatModal,
    cancelFinanceCatModal,
    openProjectModal,
    closeProjectModal,
    cancelProjectModal,
    openConvertModal,
    closeConvertModal,
    // currency (test/finance.test.js)
    formatIn,
    fxOf,
    isProvisional,
  };
})();
