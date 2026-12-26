// keel: checks an app's tests run on its own files (Node, never shipped).
//
//   const { contrast, csp } = require("../tools/keel-checks.js");
//
// contrast: WCAG contrast between a theme's colour tokens, read from the
// app's CSS. Text needs 4.5:1, "ui" (control borders, focus rings, icons,
// large or bold text) 3:1. A colour with alpha is laid over its ground.
//
//   const themes = contrast.themes(css, { base: ":root", themes: { dark: ":root", light: "html.theme-light" } });
//   contrast.check(themes, [["text", "bg"], ["text-faint", "bg", "ui"]]) // → failures, [] when all pass
//
// csp: the page's Content-Security-Policy and what it needs of the code:
// scripts from the app's own files, no inline script, handler or style
// attribute, no eval. A keel-site meta (releases.js) must be an https
// address whose origin connect-src allows, since an installed copy fetches
// its unreleased builds from there; a keel-repo meta must be owner/name.
//
//   csp.check(html, files) // → problems, [] when all pass
//
// i18n: the English keys the code and markup use (t("..."), tn(n, "...",
// "..."), data-t, data-t-attr) against a language's table (src/lang/<code>.js).
// missing: used, not in the table (it shows in English). stale: in the
// table, used nowhere. broken: a {name} the English doesn't have, or a
// plural with no `other`.
//
//   const keys = i18n.keys([...jsFiles, "index.html"]);
//   i18n.check(keys, i18n.table("src/lang/he.js")) // → { missing, stale, broken }
//
// i18n.literals: UI text set straight from an English string literal,
// which no table can translate: toast("..."), confirm/alert("..."),
// .textContent/.innerText/.placeholder/.title/.ariaLabel = "...", and
// setAttribute("aria-label"|"title"|"placeholder"|"alt", "..."). Text that
// stays English on purpose (a brand, a version) says so on its line with
// `// en-only: <why>`.
//
//   i18n.literals(jsFiles) // → [{ file, line, text }]
//
// motion: RULES.md's motion rules in the app's CSS. Curves are tokens (no
// literal cubic-bezier() or easing keyword outside a custom property, a
// status loop with `infinite` aside), and nothing animates a property
// that re-lays out the page (font-size, line-height, letter-spacing,
// padding, margin).
//
//   motion.check(css) // → ["412: a literal curve, cubic-bezier(.2,1,.3,1): use a token", ...]
//
// waits: fixed waits in tests (waitForTimeout(n), a setTimeout promise) of
// at least `min` ms, the kind that waits for a side effect and flakes.
//
//   waits.find(files, 1000) // → [{ file, line, ms }]
//
// unused: what nothing uses any more, by name. Only names are compared, so
// a name that also sits in a comment or a string counts as used: it can
// miss dead code, but what it reports is dead. `used` is every file the
// app's code and markup live in, keel's included.
// unused.classes: a class in the CSS that no file names. `built` are
// prefixes of classes made from a value ("theme-" + name).
// unused.functions: a function (`function f`, `const f = (...) =>`) in
// `files` that its name appears nowhere else in `used`. `skip` are names
// run from a list, never called by name.
// unused.twice: a function defined in more than one of `files`, the copy
// that drifts (RULES.md: one helper, one home). `only` limits it to names.
//
//   unused.classes(css, used, { built: ["theme-"] }) // → ["old-row", ...]
//   unused.functions(ownFiles, used, { skip: ["card1"] }) // → [{ file, line, name }]
//   unused.twice(ownFiles, { only: ["pad", "addDays"] }) // → [{ name, files }]
//
// rtl: left and right in an app's CSS, which don't turn round with
// dir="rtl" (margin-left, right: 0, text-align: left). `allowed` are the
// selectors that mean it: placed by JS, a chart, the rtl block itself.
// left: 50% (centring), left or right: auto, and a rule that sets both
// to the same value pass.
//
//   rtl.check(css, { allowed: [/\.chart\b/] }) // → [".row { margin-left: 8px }", ...]
//
// scrollbars: a scrollbar-width other than none or auto, which in Chromium
// drops the ::-webkit-scrollbar rules and brings the system's bar back.
// Inside @supports not selector(::-webkit-scrollbar) it's fine.
//
//   scrollbars.check(css) // → ["thin", ...]
const fs = require("fs");
const vm = require("vm");

// ---- contrast ----

// The custom properties set in the rule whose selector is exactly `selector`.
function block(css, selector) {
  const vars = {};
  const re = new RegExp("(^|\\n|\\})\\s*" + selector.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + "\\s*\\{([^}]*)\\}", "g");
  for (const m of css.matchAll(re)) for (const v of m[2].matchAll(/--([\w-]+):\s*([^;]+);?/g)) vars[v[1]] = v[2].trim();
  return vars;
}

// { name: { token: value } }: each theme's own block over `base` (if any).
function themes(css, { base, themes: sel }) {
  const root = base ? block(css, base) : {};
  const out = {};
  for (const [name, s] of Object.entries(sel)) {
    const own = block(css, s);
    if (!Object.keys(own).length && s !== base) throw new Error("no CSS block for " + s);
    out[name] = { ...root, ...own };
  }
  return out;
}

function resolve(vars, name, depth = 0) {
  const v = vars[name];
  if (!v || depth > 8) return null;
  const ref = v.match(/^var\(--([\w-]+)\)$/);
  return ref ? resolve(vars, ref[1], depth + 1) : v;
}
function parse(c) {
  if (!c) return null;
  let m = c.match(/^#([0-9a-f]{3}|[0-9a-f]{6})$/i);
  if (m) {
    let h = m[1];
    if (h.length === 3) h = h.replace(/./g, (x) => x + x);
    return [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16)).concat(1);
  }
  m = c.match(/^rgba?\(([^)]+)\)$/);
  if (m) {
    const p = m[1].split(/[\s,/]+/).filter(Boolean).map((s) => (s.endsWith("%") ? parseFloat(s) / 100 : parseFloat(s)));
    return [p[0], p[1], p[2], p[3] == null ? 1 : p[3]];
  }
  return null;
}
const over = (fg, bg) => fg.slice(0, 3).map((c, i) => c * fg[3] + bg[i] * (1 - fg[3])).concat(1);
function lum([r, g, b]) {
  const f = (c) => { c /= 255; return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; };
  return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
}
// The ratio of two CSS colours (#rgb, #rrggbb, rgb(), rgba()); null if either can't be read.
function ratio(fg, bg) {
  const b = parse(bg);
  let f = parse(fg);
  if (!f || !b) return null;
  if (f[3] < 1) f = over(f, b);
  const [x, y] = [lum(f), lum(b)].sort((p, q) => q - p);
  return (x + 0.05) / (y + 0.05);
}

// pairs: [fg, bg, kind?] by token name; kind "text" (default, 4.5) or "ui" (3).
// A token a theme doesn't have is a failure too, so a rename can't hide one.
function check(all, pairs) {
  const fails = [];
  for (const [name, vars] of Object.entries(all)) {
    for (const [fg, bg, kind = "text"] of pairs) {
      const need = kind === "ui" ? 3 : 4.5;
      const r = ratio(resolve(vars, fg), resolve(vars, bg));
      if (r == null || r < need) fails.push(name + ": --" + fg + " on --" + bg + " " + (r == null ? "unreadable" : r.toFixed(2) + ":1") + " (needs " + need + ")");
    }
  }
  return fails;
}

// ---- csp ----

function policyOf(html) {
  const m = html.match(/<meta http-equiv="Content-Security-Policy" content="([^"]+)"/i);
  return m ? m[1] : null;
}

// Problems with index.html's policy and the code under it. `files` are the
// app's JS files (its own and vendored: they load the same way).
function cspCheck(html, files = []) {
  const out = [];
  const policy = policyOf(html);
  if (!policy) return ["index.html has no Content-Security-Policy meta tag"];
  if (!/(^|;)\s*script-src 'self'\s*(;|$)/.test(policy)) out.push("script-src should be 'self' and nothing else");
  if (/unsafe-inline|unsafe-eval/.test(policy)) out.push("the policy allows unsafe-inline or unsafe-eval");
  if (!/object-src 'none'/.test(policy)) out.push("object-src should be 'none'");
  if (!/base-uri 'self'/.test(policy)) out.push("base-uri should be 'self'");
  const at = html.indexOf("Content-Security-Policy");
  const firstLink = html.indexOf("<link"), firstScript = html.indexOf("<script");
  if ((firstLink >= 0 && firstLink < at) || (firstScript >= 0 && firstScript < at)) out.push("the policy must come before the first <link> and <script>");
  for (const m of html.matchAll(/<script\b([^>]*)>/g)) if (!/\bsrc=/.test(m[1])) out.push("inline <script> in index.html");
  for (const m of html.matchAll(/\s(on[a-z]+)="/g)) out.push("inline " + m[1] + "= handler in index.html");
  if (/\sstyle="/.test(html)) out.push("style= attribute in index.html");
  if (/href="javascript:/i.test(html)) out.push("javascript: link in index.html");
  const metaOf = (n) => { const m = html.match(new RegExp('<meta name="keel-' + n + '" content="([^"]*)"', "i")); return m ? m[1].trim() : null; };
  const site = metaOf("site"), repo = metaOf("repo");
  if (site !== null) {
    let origin = null;
    try { const u = new URL(site); if (u.protocol === "https:") origin = u.origin; } catch (e) { /* reported below */ }
    const connect = (/(?:^|;)\s*connect-src([^;]*)/.exec(policy) || [])[1] || "";
    if (!origin) out.push("keel-site should be an https address: " + site);
    else if (!connect.split(/\s+/).some((x) => x === origin || x === "https:" || x === "*")) out.push("connect-src doesn't allow keel-site's " + origin);
  }
  if (repo !== null && !/^[\w.-]+\/[\w.-]+$/.test(repo)) out.push("keel-repo should be owner/name: " + repo);
  for (const f of files) {
    const src = fs.readFileSync(f, "utf8").replace(/^\s*\/\/.*$/gm, ""); // comments may name eval
    const name = f.split(/[\\/]/).slice(-2).join("/");
    if (/setAttribute\(\s*["']style["']/.test(src)) out.push(name + " sets a style attribute");
    if (/setAttribute\(\s*["']on[a-z]+["']/.test(src)) out.push(name + " sets an inline handler");
    if (/\bnew Function\(|\beval\(/.test(src)) out.push(name + " uses eval or new Function");
  }
  return out;
}

// ---- i18n ----

const STR = String.raw`("(?:[^"\\\n]|\\.)*"|'(?:[^'\\\n]|\\.)*')`;
function unquote(q) {
  return q.slice(1, -1).replace(/\\(u[0-9a-fA-F]{4}|.)/g, (m, c) =>
    c[0] === "u" && c.length === 5 ? String.fromCharCode(parseInt(c.slice(1), 16)) : ({ n: "\n", t: "\t" })[c] || c);
}
const ctxAfter = (src, at) => {
  const m = src.slice(at, at + 120).match(/^\s*,\s*\{[^)]*?(?:^|[\s{,])_\s*:\s*("[^"]*"|'[^']*')/);
  return m ? unquote(m[1]) + "|" : "";
};

// Every key used in these files: { key: ["file", ...] }.
function keys(files) {
  const out = Object.create(null);
  const add = (k, f) => { if (k) (out[k] = out[k] || []).includes(f) || out[k].push(f); };
  for (const f of files) {
    const src = fs.readFileSync(f, "utf8");
    const name = f.split(/[\\/]/).slice(-2).join("/");
    if (/\.html?$/.test(f)) {
      for (const m of src.matchAll(/<\w+\b([^>]*)>([^<]*)/g)) {
        const at = m[1].match(/\sdata-t(?:="([^"]*)")?(?=[\s>\/]|$)/);
        if (at) add(at[1] || m[2].trim().replace(/\s+/g, " "), name);
        const attrs = m[1].match(/\sdata-t-attr="([^"]*)"/);
        if (attrs) for (const a of attrs[1].split(",").map((x) => x.trim()).filter(Boolean)) {
          const v = m[1].match(new RegExp("\\s" + a + '="([^"]*)"'));
          if (v) add(v[1], name);
        }
      }
      continue;
    }
    const code = src.replace(/^\s*\/\/.*$/gm, "");
    for (const m of code.matchAll(new RegExp(String.raw`(?<![\w$.])(?:i18n\.)?t\(\s*` + STR, "g"))) {
      add(ctxAfter(code, m.index + m[0].length) + unquote(m[1]), name);
    }
    for (const m of code.matchAll(new RegExp(String.raw`(?<![\w$])(?:i18n\.)?tn\(\s*[^,]+?,\s*` + STR + String.raw`\s*,\s*` + STR, "g"))) {
      add(ctxAfter(code, m.index + m[0].length) + unquote(m[2]), name);
    }
  }
  return out;
}

// A language's table, read the way the app loads it.
function table(file) {
  const got = {};
  const strings = (lang, t) => Object.assign(got, t);
  const sandbox = { Keel: { i18n: { strings } } };
  sandbox.window = sandbox;
  vm.runInNewContext(fs.readFileSync(file, "utf8"), sandbox, { filename: file });
  return got;
}

const names = (s) => new Set([...String(s).matchAll(/\{(\w+)\}/g)].map((m) => m[1]));

function i18nCheck(used, tbl) {
  const missing = Object.keys(used).filter((k) => tbl[k] === undefined || tbl[k] === "").sort();
  const stale = Object.keys(tbl).filter((k) => !Object.hasOwn(used, k)).sort();
  const broken = [];
  for (const [k, v] of Object.entries(tbl)) {
    const english = names(k.includes("|") ? k.slice(k.indexOf("|") + 1) : k);
    const forms = v && typeof v === "object" ? v : { "": v };
    if (typeof v === "object" && !v.other) broken.push(k + ": a plural needs an `other` form");
    for (const [form, text] of Object.entries(forms)) {
      for (const n of names(text)) if (!english.has(n) && n !== "n") broken.push(k + (form ? " (" + form + ")" : "") + ": {" + n + "} isn't in the English");
    }
  }
  return { missing, stale, broken };
}

const LITERAL = new RegExp(String.raw`(?:(?<![\w$.])(?:toast|confirm|alert)\(\s*|\.(?:textContent|innerText|placeholder|title|ariaLabel)\s*=\s*|setAttribute\(\s*["'](?:aria-label|title|placeholder|alt)["']\s*,\s*)(["'\`])([A-Za-z][^"'\`\n]*)`, "g");

function literals(files) {
  const out = [];
  for (const file of files) {
    fs.readFileSync(file, "utf8").split("\n").forEach((l, i) => {
      if (/^\s*(\/\/|\*)/.test(l) || /\/\/\s*en-only:/.test(l)) return;
      for (const m of l.matchAll(LITERAL)) out.push({ file, line: i + 1, text: m[2] });
    });
  }
  return out;
}

// ---- motion ----

const RELAYOUT = /^(font-size|line-height|letter-spacing|padding(-[a-z-]+)?|margin(-[a-z-]+)?)$/;
const KEYWORD = /(?<![\w-])(ease-in-out|ease-in|ease-out|ease|linear)(?![\w(-])/;

// The CSS with comments blanked, keeping every line where it was.
const uncomment = (css) => css.replace(/\/\*[\s\S]*?\*\//g, (c) => c.replace(/[^\n]/g, " "));
const lineAt = (css, i) => css.slice(0, i).split("\n").length;

function motionCheck(css) {
  const src = uncomment(css);
  const out = [];
  for (const m of src.matchAll(/([\w-]+)\s*:\s*([^;{}]+)/g)) {
    const [, prop, value] = m;
    if (prop.startsWith("--")) continue;
    const at = lineAt(src, m.index);
    if (/cubic-bezier\(/.test(value)) out.push(at + ": a literal curve, " + value.match(/cubic-bezier\([^)]*\)/)[0] + ": use a token");
    if (/^(transition|animation)(-timing-function)?$/.test(prop) && !/\binfinite\b/.test(value)) {
      // Per comma part; a 0s part (visibility flipped at the end) has no curve to see.
      for (const part of value.replace(/var\([^)]*\)/g, "").split(",")) {
        const dur = part.match(/(?<![\w.-])(\d*\.?\d+)(m?s)\b/);
        const k = dur && +dur[1] === 0 ? null : part.match(KEYWORD);
        if (k) out.push(at + ": the keyword curve `" + k[1] + "`: use a token");
      }
    }
    if (prop === "transition" || prop === "transition-property") {
      for (const part of value.split(",")) {
        const name = part.trim().split(/\s+/)[0];
        if (RELAYOUT.test(name)) out.push(at + ": a transition on " + name + " re-lays out every frame: animate transform or scale");
      }
    }
  }
  for (const m of src.matchAll(/@keyframes\s+([\w-]+)\s*\{((?:[^{}]*\{[^{}]*\})*)[^{}]*\}/g)) {
    for (const prop of new Set([...m[2].matchAll(/([\w-]+)\s*:/g)].map((d) => d[1]))) {
      if (RELAYOUT.test(prop)) out.push(lineAt(src, m.index) + ": @keyframes " + m[1] + " animates " + prop + ", which re-lays out every frame");
    }
  }
  return out;
}

// ---- waits ----

function waitsFind(files, min = 1000) {
  const out = [];
  for (const file of files) {
    const lines = fs.readFileSync(file, "utf8").split("\n");
    lines.forEach((l, i) => {
      for (const m of l.matchAll(/waitForTimeout\(\s*(\d+)\s*\)|setTimeout\(\s*\w+\s*,\s*(\d+)\s*\)\s*\)/g)) {
        const ms = +(m[1] || m[2]);
        if (ms >= min) out.push({ file, line: i + 1, ms });
      }
    });
  }
  return out;
}

// ---- unused ----

const DEF = /^\s*(?:export\s+)?(?:async\s+)?(?:function\s*\*?\s*([A-Za-z_$][\w$]*)|(?:const|let|var)\s+([A-Za-z_$][\w$]*)\s*=\s*(?:async\s*)?(?:function\b|\([^)]*\)\s*=>|[A-Za-z_$][\w$]*\s*=>))/gm;
const esc = (s) => s.replace(/[$]/g, "\\$");
const count = (text, name) => (text.match(new RegExp("(?<![\\w$])" + esc(name) + "(?![\\w$])", "g")) || []).length;
const readAll = (files) => files.map((f) => fs.readFileSync(f, "utf8")).join("\n");

function defs(file) {
  const src = fs.readFileSync(file, "utf8");
  return [...src.matchAll(DEF)].map((m) => ({ name: m[1] || m[2], line: src.slice(0, m.index + m[0].search(/\S/)).split("\n").length }));
}

function unusedClasses(css, used, { built = [] } = {}) {
  const text = readAll(used);
  const names = new Set([...uncomment(css).replace(/"[^"]*"|'[^']*'|url\([^)]*\)/g, "").matchAll(/\.(-?[A-Za-z_][\w-]*)/g)].map((m) => m[1]));
  return [...names].filter((c) => !built.some((p) => c.startsWith(p))
    && !new RegExp("(?<![\\w-])" + c + "(?![\\w-])").test(text));
}

function unusedFunctions(files, used, { skip = [] } = {}) {
  const text = readAll(used);
  const out = [];
  for (const file of files) {
    for (const d of defs(file)) if (!skip.includes(d.name) && count(text, d.name) <= 1) out.push({ file, line: d.line, name: d.name });
  }
  return out;
}

function unusedTwice(files, { only } = {}) {
  const where = new Map();
  for (const file of files) {
    for (const { name } of defs(file)) {
      if (only && !only.includes(name)) continue;
      if (!where.has(name)) where.set(name, new Set());
      where.get(name).add(file);
    }
  }
  return [...where].filter(([, f]) => f.size > 1).map(([name, f]) => ({ name, files: [...f] }));
}

// ---- rtl ----

const PHYSICAL = /(?:^|;)\s*((?:margin|padding|border)-(?:left|right)(?:-[a-z]+)?|left|right|text-align)\s*:\s*([^;}]*)/g;
function rtlCheck(css, { allowed = [] } = {}) {
  const bad = [];
  for (const [, head, body] of css.replace(/\/\*[\s\S]*?\*\//g, "").matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
    const sel = head.trim();
    if (allowed.some((re) => re.test(sel))) continue;
    const side = (p) => (new RegExp("(?:^|;)\\s*" + p + "\\s*:\\s*([^;]*)").exec(body) || [])[1];
    const both = side("left") !== undefined && side("left").trim() === (side("right") || "").trim();
    for (const [, prop, value] of body.matchAll(PHYSICAL)) {
      const val = value.trim();
      if (both && (prop === "left" || prop === "right")) continue;
      if (prop === "text-align" ? !/^(left|right)\b/.test(val) : val === "auto" || (prop === "left" && /^50%/.test(val))) continue;
      bad.push(sel.split("\n").pop().trim() + " { " + prop + ": " + val + " }");
    }
  }
  return bad;
}

// ---- scrollbars ----

function scrollbarsCheck(css) {
  const own = css.replace(/\/\*[\s\S]*?\*\//g, "").replace(/@supports not selector\(::-webkit-scrollbar\)\s*\{(?:[^{}]*\{[^{}]*\})*[^{}]*\}/g, "");
  return [...own.matchAll(/scrollbar-width\s*:\s*([^;}\s]+)/g)].map((m) => m[1]).filter((v) => v !== "none" && v !== "auto");
}

module.exports = {
  contrast: { themes, block, resolve, parse, ratio, check },
  csp: { policyOf, check: cspCheck },
  i18n: { keys, table, check: i18nCheck, literals },
  motion: { check: motionCheck },
  waits: { find: waitsFind },
  unused: { classes: unusedClasses, functions: unusedFunctions, twice: unusedTwice },
  rtl: { check: rtlCheck },
  scrollbars: { check: scrollbarsCheck },
};
