// Zero-dependency tests for the Windows and Linux app — `node test/desktop.test.js`.
//
// The app itself is only built in CI (desktop.yml), but what can quietly go
// wrong without it can be checked here: what rings and when (src/desktop.js),
// the desktop copy of the files (tools/build-www.js --desktop), the release
// file names and the updater's latest.json (tools/desktop-files.js), and the
// shell's config agreeing with all three.
const assert = require("assert");
const fs = require("fs");
const os = require("os");
const path = require("path");

global.window = {};
global.localStorage = { getItem: () => null, setItem: () => {} };
// desktop.js reads the platform once, at load; the tick test fills in tauri.
const platform = { desktop: true, tauri: null };
global.window.LifeLogPlatform = platform;
require("../src/desktop.js");
const { dueNow, keptSince, notifyId, tick, start, prefs, setPref } = global.window.LifeLogDesktop;
const { build, desktopIndexHtml } = require("../tools/build-www.js");
const { collect, manifest } = require("../tools/desktop-files.js");
const { portable } = require("../tools/app-build.js");

let passed = 0;
function test(name, fn) {
  try { fn(); passed++; console.log("  ok - " + name); }
  catch (e) { console.error("  FAIL - " + name); console.error("    " + e.message); process.exitCode = 1; }
}
const ROOT = path.resolve(__dirname, "..");

console.log("\nwhat rings");

const habit = { id: "h1", name: "Read", period: "day" };
const times = { h1: "21:00" };
const timeOf = (id) => times[id] || "";

test("a habit still to do rings at its time, and not before", () => {
  assert.deepStrictEqual(dueNow({ today: "2026-11-04", now: "20:59", habits: [habit], timeOf }), []);
  const due = dueNow({ today: "2026-11-04", now: "21:00", habits: [habit], timeOf });
  assert.strictEqual(due.length, 1);
  assert.strictEqual(due[0].title, "Read");
  assert.strictEqual(due[0].body, "Still to do today");
});

test("it rings once a day", () => {
  const fired = { "habit:h1:2026-11-04": "2026-11-04" };
  assert.deepStrictEqual(dueNow({ today: "2026-11-04", now: "21:10", habits: [habit], timeOf, fired }), []);
  assert.strictEqual(dueNow({ today: "2026-11-05", now: "21:10", habits: [habit], timeOf, fired }).length, 1);
});

test("a reminder missed by over an hour is let go", () => {
  assert.strictEqual(dueNow({ today: "2026-11-04", now: "22:00", habits: [habit], timeOf }).length, 1);
  assert.deepStrictEqual(dueNow({ today: "2026-11-04", now: "22:01", habits: [habit], timeOf }), []);
});

test("a weekly goal says the week", () => {
  const due = dueNow({ today: "2026-11-04", now: "21:00", habits: [{ ...habit, period: "week" }], timeOf });
  assert.strictEqual(due[0].body, "Still to do this week");
});

test("a habit with no time never rings", () => {
  assert.deepStrictEqual(dueNow({ today: "2026-11-04", now: "21:00", habits: [{ id: "h2", name: "Run" }], timeOf }), []);
});

test("a heads-up rings on its day from its time, up to 12 hours late, once", () => {
  const a = { id: "charge-r1-2026-11-05", day: "2026-11-04", time: "09:00", title: "Netflix charges tomorrow", body: "₪50" };
  assert.deepStrictEqual(dueNow({ today: "2026-11-04", now: "08:59", alerts: [a] }), []);
  assert.strictEqual(dueNow({ today: "2026-11-04", now: "09:00", alerts: [a] })[0].title, "Netflix charges tomorrow");
  assert.strictEqual(dueNow({ today: "2026-11-04", now: "21:00", alerts: [a] }).length, 1);
  assert.deepStrictEqual(dueNow({ today: "2026-11-04", now: "21:01", alerts: [a] }), []);
  assert.deepStrictEqual(dueNow({ today: "2026-11-05", now: "09:00", alerts: [a] }), []);
  assert.deepStrictEqual(dueNow({ today: "2026-11-04", now: "10:00", alerts: [a], fired: { ["alert:" + a.id]: "2026-11-04" } }), []);
});

test("a click goes where the phone's tap goes: the habit, or the heads-up's own action", () => {
  assert.strictEqual(dueNow({ today: "2026-11-04", now: "21:00", habits: [habit], timeOf })[0].action, "open-habit:h1");
  const a = { id: "release-2026-11-04", day: "2026-11-04", time: "09:00", title: "Out today", body: "Kestrel", action: "open-upcoming" };
  assert.strictEqual(dueNow({ today: "2026-11-04", now: "09:00", alerts: [a] })[0].action, "open-upcoming");
});

test("each notification gets a steady positive 31-bit id", () => {
  const a = notifyId("habit:h1:2026-11-04"), b = notifyId("alert:charge-r1-2026-11-05");
  assert.ok(Number.isInteger(a) && a > 0 && a <= 0x7fffffff);
  assert.strictEqual(a, notifyId("habit:h1:2026-11-04"));
  assert.notStrictEqual(a, b);
});

test("the shell routes a clicked notification through runAction", () => {
  const rs = fs.readFileSync(path.join(ROOT, "src-tauri/src/main.rs"), "utf8");
  assert.ok(/notification\(\)\.on_action/.test(rs));
  assert.ok(/extra\(\)\.get\("action"\)/.test(rs));
});

test("Settings → Desktop: closing keeps it in the tray and a login start stays there, until changed", () => {
  const store = {};
  const real = global.localStorage;
  global.localStorage = { getItem: (k) => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = v; } };
  assert.deepStrictEqual(prefs(), { loginOpens: "tray", closeToTray: true });
  setPref("closeToTray", false);
  setPref("loginOpens", "window");
  assert.deepStrictEqual(prefs(), { loginOpens: "window", closeToTray: false });
  store["lifelog-desktop-prefs-v1"] = "not json";
  assert.deepStrictEqual(prefs(), { loginOpens: "tray", closeToTray: true });
  global.localStorage = real;
});

test("a reminder whose habit is kept since is found to clear, today's only", () => {
  const fired = { "habit:h1:2026-11-04": "2026-11-04", "habit:h2:2026-11-04": "2026-11-04", "habit:h3:2026-11-03": "2026-11-03", "alert:x": "2026-11-04" };
  assert.deepStrictEqual(keptSince({ today: "2026-11-04", fired, left: [{ id: "h2" }] }), ["habit:h1:2026-11-04"]);
  assert.deepStrictEqual(keptSince({ today: "2026-11-04", fired, left: [{ id: "h1" }, { id: "h2" }] }), []);
});

test("a habit's reminder offers Done; a heads-up doesn't", () => {
  const due = dueNow({ today: "2026-11-04", now: "21:00", habits: [habit], timeOf });
  assert.strictEqual(due[0].habitId, "h1");
  const alert = dueNow({ today: "2026-11-04", now: "09:00", alerts: [{ id: "a", day: "2026-11-04", time: "09:00", title: "Rent", body: "", action: "open-finance" }] });
  assert.strictEqual(alert[0].habitId, undefined);
});

test("the shell has the commands the page calls, and closing reads the setting", () => {
  const rs = fs.readFileSync(path.join(ROOT, "src-tauri/src/main.rs"), "utf8");
  const js = fs.readFileSync(path.join(ROOT, "src/desktop.js"), "utf8");
  for (const cmd of [...js.matchAll(/invoke\("([a-z_]+)"/g)].map((m) => m[1])) {
    assert.ok(new RegExp("generate_handler!\\[[^\\]]*\\b" + cmd + "\\b").test(rs), cmd + " is not registered");
  }
  assert.ok(/CloseToTray>\(\)\.0\.load/.test(rs));
});

async function asyncTests() {
  // A habit reminder pulls from GitHub first; ticked meanwhile, it stays quiet.
  const sent = [];
  const realDate = global.Date;
  const fixed = new realDate(2026, 10, 4, 21, 0, 0);
  global.Date = class extends realDate { constructor(...a) { super(...(a.length ? a : [fixed.getTime()])); } static now() { return fixed.getTime(); } };
  const data = { habits: [{ id: "h1", name: "Read" }] };
  let left = true;
  global.window.LifeLogHabits = { leftToDo: () => ({ groups: left ? [{ period: "day", items: [{ habit: data.habits[0] }] }] : [] }) };
  global.window.LifeLogReminders = { isOn: () => true, remindAt: () => "21:00" };
  platform.tauri = { notification: { sendNotification: (n) => sent.push(n) } };
  const ctx = { state: { data }, runAction: () => {}, refresh: async () => { left = false; } };
  const si = global.setInterval, st = global.setTimeout;
  global.setInterval = () => 0; global.setTimeout = () => 0;
  start(ctx);
  global.setInterval = si; global.setTimeout = st;
  await tick();
  assert.strictEqual(sent.length, 0, "ticked on the phone: no ring");
  ctx.refresh = async () => {};
  left = true;
  await tick();
  assert.strictEqual(sent.length, 1);
  assert.strictEqual(sent[0].extra.action, "open-habit:h1");
  assert.strictEqual(sent[0].id, notifyId("habit:h1:2026-11-04"));
  passed++; console.log("  ok - a reminder checks GitHub before it rings");

  // Windows: the shell's own toast, with Done, and cleared once kept.
  const calls = [];
  platform.tauri = { core: { invoke: async (cmd, args) => { calls.push([cmd, args]); } }, notification: { sendNotification: (n) => sent.push(n) } };
  const fired = {};
  global.localStorage = { getItem: () => JSON.stringify(fired), setItem: (k, v) => Object.assign(fired, JSON.parse(v)) };
  await tick();
  const toast = calls.find((c) => c[0] === "toast");
  assert.ok(toast, "rang through the shell");
  assert.strictEqual(sent.length, 1, "not through the plugin too");
  assert.deepStrictEqual(toast[1].buttons, [["Done", "done-habit:h1"]]);
  assert.strictEqual(toast[1].action, "open-habit:h1");
  assert.strictEqual(toast[1].tag, String(notifyId("habit:h1:2026-11-04")));
  left = false;
  await tick();
  await tick();
  const clears = calls.filter((c) => c[0] === "clear_toast");
  assert.deepStrictEqual(clears.map((c) => c[1].tag), [toast[1].tag], "cleared once");
  global.Date = realDate;
  passed++; console.log("  ok - on Windows a reminder is the shell's toast, with Done, cleared once kept");

  // A task's reminder at 18:00 rings on the tick after it, some seconds late.
  const late = new realDate(2026, 10, 4, 18, 0, 20);
  global.Date = class extends realDate { constructor(...a) { super(...(a.length ? a : [late.getTime()])); } static now() { return late.getTime(); } };
  global.window.LifeLogHabits = { leftToDo: () => ({ groups: [] }) };
  require("../src/alerts.js");
  global.window.LifeLogTasks = require("../src/tasks.js");
  ctx.state.data = { notes: [{ id: "L", kind: "list", text: "Trip", items: [{ id: "t", text: "Call the campsite", date: "2026-11-04", time: "18:00", remind: 0 }] }] };
  calls.length = 0;
  await tick();
  const rung = calls.find((c) => c[0] === "toast");
  assert.ok(rung, "the task rang");
  assert.strictEqual(rung[1].action, "open-task:L:t");
  calls.length = 0;
  await tick();
  assert.ok(!calls.some((c) => c[0] === "toast"), "and only once");
  global.Date = realDate;
  passed++; console.log("  ok - a task's reminder rings on the tick after its minute");
}

console.log("\nthe desktop copy");

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "lifelog-desktop-"));
const out = path.join(tmp, "www-desktop");
const result = build(out, ROOT, true);
const html = fs.readFileSync(path.join(out, "index.html"), "utf8");

test("its index.html lets Tauri's calls through the CSP, loads one script file, and nothing else changes", () => {
  const web = fs.readFileSync(path.join(ROOT, "index.html"), "utf8");
  assert.match(html, /connect-src [^;"]* ipc: http:\/\/ipc\.localhost/);
  const plain = /<script defer src="src\/[^"?]+\.js(?:\?[^"]*)?"><\/script>\n?/g;
  const strip = (h) => h.replace(" ipc: http://ipc.localhost", "").replace(plain, "");
  assert.strictEqual(strip(html), strip(web));
  assert.strictEqual((html.match(/<script defer src="src\/app\.bundle\.js\?v=[^"]+"><\/script>/g) || []).length, 1);
});

test("the bundle holds every deferred script, in index.html's order, each in its own try", () => {
  const web = fs.readFileSync(path.join(ROOT, "index.html"), "utf8");
  const listed = [...web.matchAll(/<script defer src="(src\/[^"?]+\.js)(?:\?[^"]*)?"><\/script>/g)].map((m) => m[1]);
  const js = fs.readFileSync(path.join(out, "src", "app.bundle.js"), "utf8");
  const inBundle = [...js.matchAll(/^\/\/ ---- (\S+)$/gm)].map((m) => m[1]);
  assert.deepStrictEqual(inBundle, listed);
  assert.ok(listed.includes("src/app.js") && listed.length > 40);
  assert.ok(!listed.includes("src/keel/errlog.js"), "errlog.js keeps its own tag, for its data- attributes");
  assert.match(html, /<script defer src="src\/keel\/errlog\.js[^"]*" data-key=/);
  assert.strictEqual((js.match(/^try \{$/gm) || []).length, listed.length);
  new Function(js); // it parses
});

test("a script tag that can't be bundled after the bundled ones fails the build", () => {
  const { desktopBundle } = require("../tools/app-build.js");
  const bad = '<script defer src="src/dates.js?v=1"></script>\n<script defer src="src/x.js" data-a="1"></script>\n<script defer src="src/app.js?v=1"></script>\n';
  assert.throws(() => desktopBundle(bad, ROOT), /out of order/);
});

test("it isn't marked as a phone", () => {
  assert.doesNotMatch(html, /<html[^>]*class="[^"]*\bnative\b/);
  assert.doesNotMatch(html, /viewport-fit=cover/);
});

test("its app-build.json says desktop", () => {
  assert.strictEqual(result.info.desktop, true);
  assert.strictEqual(JSON.parse(fs.readFileSync(path.join(out, "app-build.json"), "utf8")).desktop, true);
});

test("an index.html without connect-src fails the build rather than shipping a broken app", () => {
  assert.throws(() => desktopIndexHtml("<html></html>"), /connect-src/);
});

test("the phones' copy has no desktop flag", () => {
  const phone = build(path.join(tmp, "www"), ROOT, false);
  assert.strictEqual(phone.info.desktop, undefined);
});

console.log("\nthe release files");

test("tauri's outputs get fixed names, with their signatures", () => {
  const bundle = path.join(tmp, "bundle");
  fs.mkdirSync(path.join(bundle, "nsis"), { recursive: true });
  fs.writeFileSync(path.join(bundle, "nsis", "LifeLog_0.303.2_x64-setup.exe"), "exe");
  fs.writeFileSync(path.join(bundle, "nsis", "LifeLog_0.303.2_x64-setup.exe.sig"), "sig");
  const copied = collect("windows", path.join(tmp, "out"), bundle);
  assert.deepStrictEqual(copied, ["LifeLog-setup.exe", "LifeLog-setup.exe.sig"]);
  assert.strictEqual(fs.readFileSync(path.join(tmp, "out", "LifeLog-setup.exe"), "utf8"), "exe");
});

test("the portable app is LifeLog.exe, and a zip with it in a LifeLog folder", () => {
  const release = path.join(tmp, "release");
  fs.mkdirSync(release, { recursive: true });
  const exe = Buffer.from("MZ" + "lifelog".repeat(5000));
  fs.writeFileSync(path.join(release, "lifelog.exe"), exe);
  fs.writeFileSync(path.join(release, "lifelog.pdb"), "pdb");
  const out = path.join(tmp, "out-portable");
  assert.deepStrictEqual(portable(out, release), ["LifeLog.exe", "LifeLog-portable.zip"]);
  assert.ok(fs.readFileSync(path.join(out, "LifeLog.exe")).equals(exe));
  // Read the zip back by its central directory, as Windows does.
  const z = fs.readFileSync(path.join(out, "LifeLog-portable.zip"));
  const end = z.length - 22;
  assert.strictEqual(z.readUInt32LE(end), 0x06054b50);
  assert.strictEqual(z.readUInt16LE(end + 10), 1);
  const dir = z.readUInt32LE(end + 16);
  assert.strictEqual(z.readUInt32LE(dir), 0x02014b50);
  const nameLen = z.readUInt16LE(dir + 28);
  assert.strictEqual(z.toString("utf8", dir + 46, dir + 46 + nameLen), "LifeLog/LifeLog.exe");
  const at = z.readUInt32LE(dir + 42);
  const packed = z.readUInt32LE(dir + 20);
  const data = z.subarray(at + 30 + z.readUInt16LE(at + 26) + z.readUInt16LE(at + 28), at + 30 + z.readUInt16LE(at + 26) + packed);
  const back = require("zlib").inflateRawSync(data);
  assert.ok(back.equals(exe));
  assert.strictEqual(z.readUInt32LE(dir + 16), require("zlib").crc32(exe));
});

test("a build with no exe fails rather than shipping an empty zip", () => {
  assert.throws(() => portable(path.join(tmp, "out3"), path.join(tmp, "nothing")), /expected one LifeLog\.exe/);
});

test("a missing installer fails the build", () => {
  assert.throws(() => collect("linux", path.join(tmp, "out2"), path.join(tmp, "nothing")), /expected one/);
});

test("latest.json points each system at its signed file in this version's release", () => {
  const sigs = path.join(tmp, "sigs");
  fs.mkdirSync(sigs);
  fs.writeFileSync(path.join(sigs, "LifeLog-setup.exe.sig"), "WIN\n");
  fs.writeFileSync(path.join(sigs, "LifeLog.exe.sig"), "PORTABLE");
  fs.writeFileSync(path.join(sigs, "LifeLog.AppImage.sig"), "LIN");
  const m = manifest("0.304.0", sigs, { repo: "o/r", date: "2026-11-04T00:00:00.000Z" });
  assert.strictEqual(m.version, "0.304.0");
  assert.deepStrictEqual(Object.keys(m.platforms).sort(), ["linux-x86_64", "linux-x86_64-appimage", "windows-x86_64", "windows-x86_64-nsis", "windows-x86_64-portable"]);
  assert.strictEqual(m.platforms["windows-x86_64"].signature, "WIN");
  // The portable app asks for its own key (src-tauri/src/portable.rs);
  // a copy the installer put there still gets the installer, once.
  assert.strictEqual(m.platforms["windows-x86_64-portable"].url, "https://github.com/o/r/releases/download/app-v0.304.0/LifeLog.exe");
  assert.strictEqual(m.platforms["windows-x86_64-nsis"].url, "https://github.com/o/r/releases/download/app-v0.304.0/LifeLog-setup.exe");
  assert.strictEqual(m.platforms["linux-x86_64"].url, "https://github.com/o/r/releases/download/app-v0.304.0/LifeLog.AppImage");
});

console.log("\nthe shell");

const conf = JSON.parse(fs.readFileSync(path.join(ROOT, "src-tauri", "tauri.conf.json"), "utf8"));
const caps = JSON.parse(fs.readFileSync(path.join(ROOT, "src-tauri", "capabilities", "default.json"), "utf8"));

test("the portable updater's key is the one latest.json writes", () => {
  const rs = fs.readFileSync(path.join(ROOT, "src-tauri", "src", "portable.rs"), "utf8");
  assert.match(rs, /pub const TARGET: &str = "windows-x86_64-portable";/);
  assert.strictEqual(require("../tools/app-config.js").config().steps.desktopFiles, "bash tools/sign-portable.sh");
  assert.match(fs.readFileSync(path.join(ROOT, "tools", "sign-portable.sh"), "utf8"), /tauri signer sign out\/LifeLog\.exe/);
});

test("it makes no MSI, whose version can't pass 0.255", () => {
  assert.ok(!conf.bundle.targets.includes("msi"));
  const { gate } = require("../tools/test-labels.js");
  assert.deepStrictEqual(JSON.parse(gate("desktop", { main: true }).matrix).include.map((m) => m.bundles), ["nsis"]);
});

test("it bundles the desktop copy, built by the same tool", () => {
  assert.strictEqual(conf.build.frontendDist, "../www-desktop");
  assert.match(conf.build.beforeBuildCommand, /build-www\.js www-desktop --desktop/);
});

test("it has the phones' app id, so it's one app in the data's eyes", () => {
  const cap = JSON.parse(fs.readFileSync(path.join(ROOT, "capacitor.config.json"), "utf8"));
  assert.strictEqual(conf.identifier, cap.appId);
});

test("Ctrl+scroll and Ctrl +/- zoom the window, as in a browser", () => {
  assert.strictEqual(conf.app.windows[0].zoomHotkeysEnabled, true);
});

test("it leaves the page's own CSP in charge", () => {
  assert.strictEqual(conf.app.security.csp, null);
  assert.strictEqual(conf.app.withGlobalTauri, true);
});

test("its HTTP may reach only the hosts the no-proxy routes map to", () => {
  const http = caps.permissions.find((p) => typeof p === "object" && p.identifier === "http:default");
  const hosts = [...new Set(http.allow.map((a) => new URL(a.url.replace("*", "x")).host))].sort();
  const platform = fs.readFileSync(path.join(ROOT, "src", "platform.js"), "utf8");
  const upstream = platform.slice(platform.indexOf("function upstreamFor"), platform.indexOf("function steamProxy"));
  const mapped = [...new Set([...upstream.matchAll(/"https:\/\/([^/"]+)\//g)].map((m) => m[1]))].sort();
  assert.deepStrictEqual(hosts.filter((h) => h !== "goo.gl"), mapped);
  assert.ok(caps.permissions.every((p) => typeof p !== "string" || !/^fs:(default|allow-read|allow-remove|scope)/.test(p)));
});

// opener:allow-open-url alone allows the command but no address, so every
// link, Connect button and sign-in did nothing in the Windows app (0.324.0).
test("links leave for the browser: the opener may open web and mail addresses", () => {
  assert.ok(!caps.permissions.includes("opener:allow-open-url"));
  const opener = caps.permissions.find((p) => typeof p === "object" && p.identifier === "opener:allow-open-url");
  const urls = opener.allow.map((a) => a.url).sort();
  assert.deepStrictEqual(urls, ["http://*", "https://*", "mailto:*"]);
});

test("the updater reads latest.json from the latest release", () => {
  assert.deepStrictEqual(conf.plugins.updater.endpoints, ["https://github.com/danielnoam/LifeLog/releases/latest/download/latest.json"]);
});

// Every way out of the app reaches the opener: a click, a middle click and
// window.open, with the scripts loaded as the desktop app loads them.
function desktopWindow() {
  const vm = require("vm");
  const opened = [], popups = [], listeners = {};
  const link = (href, extra = {}) => ({ href, hasAttribute: (n) => !!extra[n], closest: function (sel) { return sel === "a[href]" ? this : null; } });
  const document = {
    documentElement: { classList: { add() {} } },
    addEventListener: (type, fn) => { (listeners[type] = listeners[type] || []).push(fn); },
  };
  const win = {
    __TAURI__: { core: {}, opener: { openUrl: async (u) => { opened.push(u); } } },
    open: (u) => { popups.push(u); return null; },
    fetch: async () => ({ ok: false }),
    i18n: require("../src/language.js"),
  };
  const ctx = vm.createContext({ window: win, document, navigator: { userAgent: "Windows NT 10.0" }, location: { href: "http://tauri.localhost/", origin: "http://tauri.localhost" }, URL, Promise, setTimeout, clearTimeout, console, require, fetch: win.fetch });
  for (const f of ["src/keel/platform.js", "src/platform.js"]) vm.runInContext(fs.readFileSync(path.join(ROOT, f), "utf8"), ctx, { filename: f });
  const fire = (type, target, button = 0) => {
    let stopped = false;
    for (const fn of listeners[type] || []) fn({ type, target, button, preventDefault: () => { stopped = true; } });
    return stopped;
  };
  return { win, opened, popups, link, fire };
}

test("links leave for the browser: a click, a middle click and window.open all reach the opener", () => {
  const d = desktopWindow();
  assert.ok(d.fire("click", d.link("https://store.steampowered.com/app/620/")));
  assert.ok(d.fire("auxclick", d.link("https://www.metacritic.com/game/portal-2/"), 1));
  d.win.open("https://howlongtobeat.com/game/7231", "_blank", "noopener");
  assert.deepStrictEqual(d.opened, ["https://store.steampowered.com/app/620/", "https://www.metacritic.com/game/portal-2/", "https://howlongtobeat.com/game/7231"]);
  assert.deepStrictEqual(d.popups, []);
});

test("links leave for the browser: the app's own pages, downloads and right clicks stay put", () => {
  const d = desktopWindow();
  assert.ok(!d.fire("click", d.link("http://tauri.localhost/privacy.html")));
  assert.ok(!d.fire("click", d.link("https://example.com/backup.json", { download: true })));
  assert.ok(!d.fire("auxclick", d.link("https://example.com/"), 2));
  assert.deepStrictEqual(d.opened, []);
});

console.log("\nthe unreleased Windows update");

{
  const U = require("../tools/unreleased-update.js");
  const sha = "a".repeat(40);
  const art = (over) => Object.assign({ name: U.ARTIFACT, expired: false, created_at: "2026-11-24T10:00:00Z", workflow_run: { id: 1, head_branch: "main", head_sha: sha } }, over);

  test("the exe comes from the same build of main as build.json's windows entry", () => {
    const other = art({ created_at: "2026-11-24T11:00:00Z", workflow_run: { id: 2, head_branch: "main", head_sha: "b".repeat(40) } });
    const branch = art({ workflow_run: { id: 3, head_branch: "fix/x", head_sha: sha } });
    assert.strictEqual(U.match([other, branch, art({ expired: true }), art()], sha).workflow_run.id, 1);
    assert.strictEqual(U.match([other, branch], sha), null);
  });

  test("its latest.json names the portable target, the site's exe and the signature", () => {
    const m = U.manifest({ version: "0.327.0", at: "2026-11-24T10:00:00Z" }, "c2lnbmVk\n", U.siteOf("danielnoam/LifeLog"));
    assert.deepStrictEqual(m.platforms, { "windows-x86_64-portable": { signature: "c2lnbmVk", url: "https://danielnoam.github.io/LifeLog/unreleased/LifeLog.exe" } });
    assert.strictEqual(m.version, "0.327.0");
  });

  test("the app looks for it where the deploy puts it", () => {
    const rs = fs.readFileSync(path.join(ROOT, "src-tauri/src/portable.rs"), "utf8");
    assert.ok(rs.includes('UNRELEASED: &str = "' + U.siteOf("danielnoam/LifeLog") + 'unreleased/latest.json"'));
    assert.ok(rs.includes('TARGET: &str = "' + U.TARGET + '"'));
    const pages = fs.readFileSync(path.join(ROOT, ".github/workflows/keel-pages.yml"), "utf8");
    const c = require("../tools/app-config.js").config();
    assert.strictEqual(c.steps.pages, "node tools/unreleased-update.js fetch unreleased");
    assert.ok(pages.indexOf("app-config.js steps.pages") > pages.indexOf("tools/unreleased.js fetch unreleased"));
    assert.strictEqual(c.unreleasedWindows, "LifeLog-portable.zip");
    assert.ok(fs.readFileSync(path.join(ROOT, ".github/workflows/keel-desktop.yml"), "utf8").includes("name: " + U.ARTIFACT));
  });
}

fs.rmSync(tmp, { recursive: true, force: true });
asyncTests().catch((e) => { console.error("  FAIL - a reminder checks GitHub before it rings"); console.error("    " + e.message); process.exitCode = 1; })
  .then(() => console.log(`\n${passed} passed`));
