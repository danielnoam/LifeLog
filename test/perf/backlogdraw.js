// What drawing a long Backlog and Timeline costs, and where it goes: tab
// switches on a big made-up log, timed, with the JS profile's top functions.
//
//   node test/perf/serve-and-run.js backlogdraw
const { chromium, BASE } = require("../browser/harness");

const NAMES = ["Bioshock", "Metro", "Dune", "Hyperion", "Disco", "Outer Wilds"];
function seed(n, bl) {
  const entries = [], backlog = [];
  for (let i = 0; i < n; i++) entries.push({ id: "e" + i, title: NAMES[i % 6] + " " + i, category: "Games", year: 2015 + (i % 11), month: 1 + (i % 12), rating: 1 + i % 5, notes: "A few words about it. ".repeat(3), genres: ["Action", "RPG"], createdAt: "2026-01-05T00:00:00.000Z" });
  for (let i = 0; i < bl; i++) backlog.push({ id: "b" + i, title: NAMES[i % 6] + " BL" + i, category: "Games", createdAt: "2026-01-01T00:00:00.000Z", genres: ["Action"] });
  return { categories: [{ id: "g", name: "Games", color: "#5b8cff" }], entries, backlog, notes: [], todos: [], todoCategories: [], projects: [], financeEntries: [], recurringExpenses: [], financeCategories: [], settings: {} };
}
const key = (cf) => (cf.functionName || "(anon)") + " " + (cf.url.split("/").pop().split("?")[0] || "native") + ":" + (cf.lineNumber + 1);

(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 1280, height: 840 }, serviceWorkers: "block" });
  const p = await ctx.newPage();
  await p.goto(BASE + "/", { waitUntil: "load" });
  await p.evaluate((s) => { localStorage.setItem("lifelog-ui-v1", JSON.stringify({ view: "timeline", timelineMode: "entries" })); localStorage.setItem("lifelog-cache-v1", JSON.stringify(s)); }, seed(3000, 1500));
  await p.reload({ waitUntil: "load" }); await p.waitForTimeout(2500);
  const sw = (v) => p.evaluate(async (v) => { const a = performance.now(); document.querySelector(`.tab[data-view="${v}"]`).click(); await new Promise((r) => requestAnimationFrame(() => setTimeout(r))); return performance.now() - a; }, v);
  const cdp = await ctx.newCDPSession(p);
  await cdp.send("Profiler.enable"); await cdp.send("Profiler.setSamplingInterval", { interval: 200 }); await cdp.send("Profiler.start");
  const times = { backlog: [], timeline: [] };
  for (let k = 0; k < 6; k++) for (const v of ["backlog", "timeline"]) times[v].push(await sw(v));
  const { profile } = await cdp.send("Profiler.stop");
  const med = (a) => Math.round(a.slice().sort((x, y) => x - y)[a.length >> 1]);
  console.log(`median switch: backlog ${med(times.backlog)} ms, timeline ${med(times.timeline)} ms`);
  const dt = {}; profile.samples.forEach((s, i) => (dt[s] = (dt[s] || 0) + profile.timeDeltas[i]));
  const self = new Map();
  for (const n of profile.nodes) { const us = dt[n.id] || 0; if (us) self.set(key(n.callFrame), (self.get(key(n.callFrame)) || 0) + us); }
  console.log([...self].filter(([k]) => !/^\((idle|program|root)/.test(k)).sort((a, c) => c[1] - a[1]).slice(0, 15).map(([k, v]) => `${String(Math.round(v / 1000)).padStart(5)} ms  ${k}`).join("\n"));
  await b.close();
})();
