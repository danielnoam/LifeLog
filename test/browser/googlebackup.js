// The phone's Google backup (Android): leaving the app writes one file for
// it with no key in it, a new phone starts from that file, and Erase takes
// it away. The bridge is faked, with a Filesystem in memory; that Android
// takes this file and nothing else is test/nativebuild.test.js's.
const { chromium, BASE, tally, forgetCopy } = require("./harness");
const { check, done } = tally();

const DOC = {
  categories: [], entries: [], backlog: [], todos: [], todoCategories: [], projects: [], habits: [],
  financeEntries: [], recurringExpenses: [], financeCategories: [], accomplishments: {},
  settings: { mediaKeys: { rawg: "SECRET-rawg" }, steam: { apiKey: "SECRET-steam", steamId: "7656" } },
  notes: [{ id: "n1", text: "Carried over", createdAt: "2026-09-01T09:00:00.000Z", updatedAt: "2026-09-01T09:00:00.000Z" }],
};
const COPY = "DATA:keel-backup/copy.json";
const BRIDGE = (seed) => {
  window.__files = JSON.parse(sessionStorage.getItem("__files") || "null") || seed;
  const keep = () => sessionStorage.setItem("__files", JSON.stringify(window.__files));
  const at = (d, p) => d + ":" + p;
  const need = (k) => { if (!(k in window.__files)) throw Object.assign(new Error("does not exist"), { code: "OS-PLUG-FILE-0008" }); return k; };
  window.Capacitor = { isNativePlatform: () => true, getPlatform: () => "android", Plugins: {
    App: { addListener: async () => ({ remove() {} }), minimizeApp: async () => {} },
    Filesystem: {
      readFile: async ({ path, directory }) => ({ data: window.__files[need(at(directory, path))] }),
      writeFile: async ({ path, data, directory }) => { window.__files[at(directory, path)] = data; keep(); return { uri: "file:///" + path }; },
      deleteFile: async ({ path, directory }) => { delete window.__files[need(at(directory, path))]; keep(); },
      rename: async ({ from, to, directory, toDirectory }) => { const k = need(at(directory, from)); window.__files[at(toDirectory, to)] = window.__files[k]; delete window.__files[k]; keep(); },
      readdir: async () => ({ files: [] }),
    },
  } };
};

(async () => {
  const b = await chromium.launch();
  const errs = [];
  const phone = async (files, doc) => {
    const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: "block" });
    const page = await ctx.newPage();
    page.on("pageerror", (e) => errs.push(e.message));
    page.on("dialog", (d) => d.accept(d.type() === "prompt" ? "erase" : undefined));
    await page.addInitScript(BRIDGE, files);
    await page.route("**/app-build.json", (r) => r.fulfill({ status: 200, contentType: "application/json", body: "{}" }));
    await page.route(/^https:\/\//, (r) => r.abort());
    await page.goto(BASE + "/", { waitUntil: "networkidle" });
    if (doc) {
      await forgetCopy(page);
      await page.evaluate((d) => { localStorage.clear(); localStorage.setItem("lifelog-cache-v1", JSON.stringify(d)); localStorage.setItem("lifelog-github-v1", ""); }, doc);
      await page.reload({ waitUntil: "networkidle" });
    }
    return page;
  };
  const leave = (page) => page.evaluate(() => {
    Object.defineProperty(document, "visibilityState", { value: "hidden", configurable: true });
    document.dispatchEvent(new Event("visibilitychange"));
    delete document.visibilityState;
  });
  const copyOf = (page) => page.waitForFunction((k) => window.__files[k], COPY, { timeout: 5000 }).then((h) => h.jsonValue(), () => "");
  const note = (page) => page.evaluate(() => { const d = JSON.parse(JSON.stringify(window.LifeLogStorage.cachedCopy() || {})); return d.notes && d.notes[0] && d.notes[0].text; });
  try {
    const old = await phone({}, DOC);
    await leave(old);
    const copy = await copyOf(old);
    check("leaving the app writes the copy", copy.includes("Carried over"));
    check("with no key in it, and the rest of settings kept", !!copy && !copy.includes("SECRET") && copy.includes("7656"));

    const now = await phone({ [COPY]: copy });
    await now.waitForFunction(() => { const d = window.LifeLogStorage.cachedCopy(); return d && d.notes && d.notes.length; }, null, { timeout: 5000 }).catch(() => {});
    check("a new phone starts from it", await note(now) === "Carried over", await note(now));
    check("and takes it once", await now.evaluate(() => localStorage.getItem("lifelog-google-backup-v1")) === "1");

    const empty = await phone({});
    await leave(empty);
    await empty.waitForTimeout(300);
    check("an empty app writes no copy", !(await empty.evaluate((k) => window.__files[k], COPY)));

    await Promise.all([old.waitForEvent("load"), old.evaluate(() => { window.LifeLogSettings.openSettings("sync"); document.querySelector("#eraseDeviceBtn").click(); })]);
    await old.waitForLoadState("networkidle");
    check("after Erase this device the copy is gone and nothing comes back", !(await old.evaluate((k) => window.__files[k], COPY)) && !(await note(old)), await note(old));
    check("no page errors", !errs.length, errs);
  } finally { await b.close(); }
  done();
})();
