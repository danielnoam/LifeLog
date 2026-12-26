// Zero-dependency tests for the Android build's two tools —
// `node test/nativebuild.test.js`.
//
// Neither can be run end to end here (there is no Android SDK outside CI),
// but the two ways they can quietly produce a broken app can be checked
// without one: a bundle missing a file the page loads, and a versionCode
// that doesn't go up.
const assert = require("assert");
const fs = require("fs");
const os = require("os");
const path = require("path");
const { build, assetList, referencedByIndex, appVersion } = require("../tools/build-www.js");
const { versionCode, stamp } = require("../tools/android-version.js");

let passed = 0;
function test(name, fn) {
  try { fn(); passed++; console.log("  ok - " + name); }
  catch (e) { console.error("  FAIL - " + name); console.error("    " + e.message); process.exitCode = 1; }
}

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "lifelog-www-"));
const out = path.join(tmp, "www");
const result = build(out);
const files = (dir, base = dir) => fs.readdirSync(dir, { withFileTypes: true })
  .flatMap((d) => d.isDirectory() ? files(path.join(dir, d.name), base) : [path.relative(base, path.join(dir, d.name))]);
const shipped = files(out).map((f) => f.split(path.sep).join("/"));

console.log("\nthe bundle");

test("every file index.html loads is in the bundle", () => {
  const missing = referencedByIndex().filter((f) => !shipped.includes(f));
  assert.deepStrictEqual(missing, []);
});

test("the bundle is the offline cache's list and nothing else", () => {
  const extra = shipped.filter((f) => f !== "app-build.json" && !assetList().includes(f));
  assert.deepStrictEqual(extra, []);
});

test("your data file, the tests and the docs never ship inside the app", () => {
  for (const f of ["lifelog.json", "ARCHITECTURE.md", "sw.js", "server.js"]) {
    assert.ok(!shipped.includes(f), f + " was bundled");
  }
  assert.ok(!shipped.some((f) => f.startsWith("test/") || f.startsWith("tools/")), "test/ or tools/ was bundled");
  assert.ok(!shipped.some((f) => f.startsWith("bridge/")), "the AI bridge runs on a computer, not in the app");
});

test("the changelog ships, for What's new in Settings", () => {
  assert.ok(shipped.includes("CHANGELOG.md"));
});

test("the platform layer is loaded before anything that asks it a question", () => {
  // keel/errlog.js goes first so it catches the others' load errors; it asks
  // the platform layer nothing. headless.js (0.279.0) comes before it on
  // purpose: it stands in for Capacitor in a background run, which the
  // platform layer then finds like any other native build. keel's platform.js
  // is the part both apps share; src/platform.js builds on it. keel/i18n.js
  // and language.js run in <head> to set lang and dir before first paint, and
  // ask the platform layer nothing either.
  const HEAD = ["src/keel/errlog.js", "src/keel/i18n.js", "src/language.js"];
  const order = referencedByIndex().filter((f) => f.endsWith(".js") && !HEAD.includes(f));
  assert.deepStrictEqual(order.slice(0, 3), ["src/headless.js", "src/keel/platform.js", "src/platform.js"]);
});

test("the build says what it is, whose it is and where its web copy lives", () => {
  const info = JSON.parse(fs.readFileSync(path.join(out, "app-build.json"), "utf8"));
  assert.strictEqual(info.version, appVersion());
  assert.strictEqual(info.version, result.info.version);
  if (info.repo) {
    const [owner, name] = info.repo.split("/");
    // Pages lowercases the owner in the host and keeps the repo's own case.
    assert.strictEqual(info.webUrl, "https://" + owner.toLowerCase() + ".github.io/" + name + "/");
  }
});

test("a file index.html loads but the cache list forgot fails the build", () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "lifelog-root-"));
  fs.copyFileSync(path.join(__dirname, "..", "sw.js"), path.join(root, "sw.js"));
  const html = fs.readFileSync(path.join(__dirname, "..", "index.html"), "utf8");
  fs.writeFileSync(path.join(root, "index.html"), html.replace("</body>", '<script src="src/forgotten.js"></script></body>'));
  assert.throws(() => build(path.join(root, "www"), root), /src\/forgotten\.js/);
  assert.ok(!fs.existsSync(path.join(root, "www")), "it copied before it checked");
  fs.rmSync(root, { recursive: true, force: true });
});

test("only the app's copy of index.html goes edge to edge", () => {
  const app = fs.readFileSync(path.join(out, "index.html"), "utf8");
  const web = fs.readFileSync(path.join(__dirname, "..", "index.html"), "utf8");
  assert.ok(/viewport-fit=cover/.test(app) && /<html[^>]*class="[^"]*\bnative\b/.test(app), "app copy not marked");
  assert.ok(!/viewport-fit/.test(web) && !/class="native"/.test(web), "the web copy was changed");
});

console.log("\nthe version Android sees");

test("versionCode is APP_VERSION as one number", () => {
  assert.strictEqual(versionCode("0.173.1"), 173001);
  assert.strictEqual(versionCode("0.174.0"), 174000);
  assert.strictEqual(versionCode("1.0.0"), 1000000);
});

test("every release is higher than the one before, which is all Android checks", () => {
  const seq = ["0.9.9", "0.99.0", "0.173.1", "0.174.0", "0.174.12", "0.175.0", "1.0.0", "1.2.3"];
  const codes = seq.map(versionCode);
  for (let i = 1; i < codes.length; i++) assert.ok(codes[i] > codes[i - 1], seq[i] + " isn't above " + seq[i - 1]);
});

test("a version the scheme can't hold is refused rather than wrapped", () => {
  assert.throws(() => versionCode("0.1000.0"));
  assert.throws(() => versionCode("0.1.1000"));
  assert.throws(() => versionCode("0.174"));
});

test("stamping replaces the template's version lines", () => {
  const g = path.join(tmp, "build.gradle");
  fs.writeFileSync(g, 'defaultConfig {\n        versionCode 1\n        versionName "1.0"\n}\n');
  assert.strictEqual(stamp(g, "0.174.0"), 174000);
  const after = fs.readFileSync(g, "utf8");
  assert.ok(after.includes("versionCode 174000") && after.includes('versionName "0.174.0"'), after);
});

test("a template whose version lines moved fails instead of shipping versionCode 1", () => {
  const g = path.join(tmp, "moved.gradle");
  fs.writeFileSync(g, "defaultConfig {\n        versionCode = 1\n}\n");
  assert.throws(() => stamp(g, "0.174.0"));
});

console.log("\nthe manifest");
const { patch, minSdk } = require("../tools/android-manifest.js");

test("minSdk goes up to 26 for Health Connect, never down, and fails if the line moved", () => {
  assert.strictEqual(minSdk("ext {\n    minSdkVersion = 24\n    compileSdkVersion = 36\n}\n"), "ext {\n    minSdkVersion = 26\n    compileSdkVersion = 36\n}\n");
  assert.ok(minSdk("ext {\n    minSdkVersion = 28\n}\n").includes("minSdkVersion = 28"));
  assert.throws(() => minSdk("ext {\n    minSdk 24\n}\n"));
});
const TEMPLATE = `<manifest xmlns:android="http://schemas.android.com/apk/res/android">
    <application
        android:allowBackup="true"
        android:theme="@style/AppTheme">
        <activity android:name=".MainActivity" />
    </application>
    <uses-permission android:name="android.permission.INTERNET" />
</manifest>`;

test("the scanner module is asked for inside <application>, not beside it", () => {
  const out = patch(TEMPLATE);
  const app = out.slice(out.indexOf("<application"), out.indexOf("</application>"));
  assert.ok(app.includes('android:name="com.google.mlkit.vision.DEPENDENCIES"') && app.includes('android:value="barcode_ui"'), out);
});

test("patching twice doesn't add it twice", () => {
  const twice = patch(patch(TEMPLATE));
  assert.strictEqual(twice.split("com.google.mlkit.vision.DEPENDENCIES").length - 1, 1);
});

test("no camera permission: Google's scanner runs the camera, not LifeLog", () => {
  assert.ok(!patch(TEMPLATE).includes("android.permission.CAMERA"));
});

test("the app may hand Android an APK to install — the in-app updater needs it", () => {
  const out = patch(TEMPLATE);
  const beforeApp = out.slice(0, out.indexOf("<application"));
  assert.ok(beforeApp.includes('<uses-permission android:name="android.permission.REQUEST_INSTALL_PACKAGES" />'), out);
  assert.strictEqual(patch(out).split("REQUEST_INSTALL_PACKAGES").length - 1, 1);
});

test("the phone backup can write to Documents on every Android the app runs on", () => {
  const out = patch(TEMPLATE);
  assert.ok(/<application android:requestLegacyExternalStorage="true"\s/.test(out), "Android 10 needs the legacy flag");
  const beforeApp = out.slice(0, out.indexOf("<application"));
  assert.ok(beforeApp.includes('android.permission.WRITE_EXTERNAL_STORAGE" android:maxSdkVersion="28"'), "9 and earlier need the permission, and only they");
  const twice = patch(out);
  assert.strictEqual(twice.split("requestLegacyExternalStorage").length - 1, 1);
  assert.strictEqual(twice.split("WRITE_EXTERNAL_STORAGE").length - 1, 1);
});

test("the phone's Google backup takes keel-backup/ alone, never the WebView's storage", () => {
  const out = patch(TEMPLATE);
  assert.ok(/<application\b[^>]*android:fullBackupContent="@xml\/keel_backup"/.test(out) && /<application\b[^>]*android:dataExtractionRules="@xml\/keel_backup_rules"/.test(out), out);
  assert.deepStrictEqual(require("../tools/app-config.js").config().phoneBackup, []);
  for (const xml of Object.values(require("../tools/android-manifest.js").backupRules([]))) assert.ok([...xml.matchAll(/<include [^>]*>/g)].every((m) => m[0] === '<include domain="file" path="keel-backup" />') && xml.includes("<include"));
  assert.strictEqual(patch(out).split("allowBackup").length - 1, 1);
});

test("the Share sheet lists LifeLog: a SEND filter for text, inside the main activity", () => {
  const out = patch(TEMPLATE);
  const act = /<activity\b[^>]*\.MainActivity[^>]*>([\s\S]*?)<\/activity>/.exec(out);
  assert.ok(act, "the self-closing activity was opened up:\n" + out);
  assert.ok(act[1].includes('android.intent.action.SEND') && act[1].includes('android:mimeType="text/plain"'), act[1]);
  assert.ok(!out.includes("/>\n            <intent-filter"), "the tag itself no longer self-closes");
  assert.strictEqual(patch(out).split("android.intent.action.SEND").length - 1, 1);
});

test("and the same when the template's activity already has a body", () => {
  const open = TEMPLATE.replace('<activity android:name=".MainActivity" />',
    '<activity\n            android:name=".MainActivity"\n            android:launchMode="singleTask"\n            android:exported="true">\n\n            <intent-filter>\n                <action android:name="android.intent.action.MAIN" />\n            </intent-filter>\n\n        </activity>');
  const out = patch(open);
  const act = /<activity\b[^>]*>([\s\S]*?)<\/activity>/.exec(out)[1];
  assert.ok(act.includes("android.intent.action.MAIN") && act.includes("android.intent.action.SEND"), out);
  assert.strictEqual(out.split("</activity>").length - 1, 1);
  assert.strictEqual(patch(out).split("android.intent.action.SEND").length - 1, 1);
});

test("a manifest without <application> fails instead of shipping without the scanner", () => {
  assert.throws(() => patch("<manifest></manifest>"), /application/);
});

console.log("\nthe widgets");
// Nothing here can inflate a widget, and a mistake in one isn't a build
// error: Android draws "Can't load widget" on the home screen instead. So
// what can be checked from the files is checked here.
const WIDGETS = path.join(__dirname, "..", "native", "widgets", "android", "src", "main");
const JAVA = path.join(WIDGETS, "java", "io", "github", "danielnoam", "lifelog", "widgets");
const read = (...p) => fs.readFileSync(path.join(...p), "utf8");
const javaSrc = fs.readdirSync(JAVA).filter((f) => f.endsWith(".java")).map((f) => read(JAVA, f)).join("\n");
const layouts = fs.readdirSync(path.join(WIDGETS, "res", "layout"));

// The views RemoteViews can inflate on every Android the app supports
// (minSdk 26). Anything else — a plain <View> divider, a CheckBox before 12 —
// is the "Can't load widget" box.
const REMOTABLE = new Set(["FrameLayout", "LinearLayout", "RelativeLayout", "GridLayout",
  "TextView", "ImageView", "Button", "ImageButton", "ProgressBar", "ListView", "GridView",
  "StackView", "AdapterViewFlipper", "ViewFlipper", "Chronometer", "AnalogClock", "ViewStub"]);

// Views widgets gained in Android 12, allowed only in a layout the Java
// reaches for behind a version check — elsewhere they'd be the same box on
// every phone older than that.
const FROM_12 = { "widget_row_check.xml": ["CheckBox"], "widget_row_head_check.xml": ["CheckBox"] };

test("every widget layout uses only views a home-screen widget can show", () => {
  for (const f of layouts) {
    const tags = [...read(WIDGETS, "res", "layout", f).matchAll(/<([A-Za-z][\w.]*)[\s>/]/g)].map((m) => m[1]);
    const bad = tags.filter((t) => !REMOTABLE.has(t) && !(FROM_12[f] || []).includes(t));
    assert.deepStrictEqual(bad, [], f);
  }
});

test("a layout that needs Android 12 is only ever used behind a check for it", () => {
  // Each one has one method that inflates it, only called behind SDK_INT >= S.
  const OWNER = { "widget_row_check.xml": "checkboxRow", "widget_row_head_check.xml": "headCheckRow" };
  for (const f of Object.keys(FROM_12)) {
    const name = f.replace(/\.xml$/, "");
    const method = OWNER[f];
    assert.ok(method, f + " has no owning method listed here");
    const uses = [...javaSrc.matchAll(new RegExp("R\\.layout\\." + name + "\\b", "g"))];
    assert.ok(uses.length, name + " is never used");
    assert.ok(new RegExp("SDK_INT >= Build\\.VERSION_CODES\\.S\\) return " + method + "\\(").test(javaSrc), method + " isn't guarded");
    const start = javaSrc.search(new RegExp("RemoteViews " + method + "\\("));
    assert.ok(start > -1, "no " + method);
    const owner = javaSrc.slice(start, javaSrc.indexOf("\n    }\n", start));
    assert.ok(owner.includes("R.layout." + name), name + " isn't inflated in " + method);
    // Inflated nowhere else.
    assert.strictEqual(uses.length, 1, name + " is inflated outside " + method);
  }
});

test("every view the Java reaches for is in a layout", () => {
  const declared = new Set();
  for (const f of layouts) for (const m of read(WIDGETS, "res", "layout", f).matchAll(/@\+id\/(\w+)/g)) declared.add(m[1]);
  const used = [...new Set([...javaSrc.matchAll(/(?<!android\.)R\.id\.(\w+)/g)].map((m) => m[1]))];
  assert.deepStrictEqual(used.filter((id) => !declared.has(id)), []);
});

test("every layout, drawable and colour the Java names exists", () => {
  const have = (kind, name) => kind === "color"
    ? /<color name="/.test(read(WIDGETS, "res", "values", "colors.xml")) && read(WIDGETS, "res", "values", "colors.xml").includes('name="' + name + '"')
    : fs.existsSync(path.join(WIDGETS, "res", kind, name + ".xml"));
  const missing = [...javaSrc.matchAll(/(?<!android\.)R\.(layout|drawable|color)\.(\w+)/g)].filter((m) => !have(m[1], m[2])).map((m) => m[0]);
  assert.deepStrictEqual([...new Set(missing)], []);
});

test("the widgets' icons are the app's, as tools/widget-icons.js last drew them", () => {
  const { build } = require("../tools/widget-icons.js");
  const stale = build().filter(({ file, xml }) => !fs.existsSync(file) || fs.readFileSync(file, "utf8") !== xml).map(({ file }) => path.basename(file));
  assert.deepStrictEqual(stale, [], "run node tools/widget-icons.js");
  const glyphs = [...javaSrc.matchAll(/"(🔥|↻|✎|☑|▤)/g)].map((m) => m[1]);
  assert.deepStrictEqual(glyphs, [], "an emoji or text glyph standing in for an icon");
});

// A drawable on a TextView with no text sits at the view's left edge, not in
// its middle, whatever its gravity (0.269.1). An icon alone is an ImageView;
// only the streak's flame rides beside its number.
test("an icon with no text beside it is an image, not a drawable on empty text", () => {
  const onText = [];
  for (const f of fs.readdirSync(path.join(WIDGETS, "res", "layout"))) {
    for (const m of read(WIDGETS, "res", "layout", f).matchAll(/android:drawable(?:Start|Left|Top|End|Right|Bottom)="@drawable\/(widget_ico_\w+)"/g)) {
      if (m[1] !== "widget_ico_flame") onText.push(f + ": " + m[1]);
    }
  }
  for (const m of javaSrc.matchAll(/setTextViewCompoundDrawables\w*\([^;]*R\.drawable\.(widget_ico_\w+)/g)) {
    if (m[1] !== "widget_ico_flame") onText.push("java: " + m[1]);
  }
  assert.deepStrictEqual(onText, []);
});

test("dark mode redefines every widget colour, so none is left light-on-dark", () => {
  const names = (f) => [...read(WIDGETS, "res", f, "colors.xml").matchAll(/<color name="(\w+)"/g)].map((m) => m[1]).sort();
  assert.deepStrictEqual(names("values-night"), names("values"));
});

test("each widget is declared, with its definition, and the list service is bound", () => {
  const manifest = read(WIDGETS, "AndroidManifest.xml");
  for (const w of ["HabitsWidget", "TodosWidget", "QuickAddWidget", "SpendWidget"]) {
    const block = manifest.slice(manifest.indexOf("widgets." + w + '"'), manifest.indexOf("</receiver>", manifest.indexOf("widgets." + w + '"')));
    assert.ok(block.includes("android.appwidget.action.APPWIDGET_UPDATE"), w + " never hears it should draw");
    const info = (block.match(/@xml\/(\w+)/) || [])[1];
    assert.ok(info && fs.existsSync(path.join(WIDGETS, "res", "xml", info + ".xml")), w + " has no definition");
    assert.ok(javaSrc.includes("class " + w + " extends AppWidgetProvider"), w + " isn't a provider");
  }
  assert.ok(/ListService"[\s\S]*?android:permission="android.permission.BIND_REMOTEVIEWS"/.test(manifest), "the list service is open to anyone");
});

test("reminders can post, and come back after a reboot, an update or a clock change", () => {
  const manifest = read(WIDGETS, "AndroidManifest.xml");
  for (const p of ["POST_NOTIFICATIONS", "RECEIVE_BOOT_COMPLETED"]) {
    assert.ok(manifest.includes('android:name="android.permission.' + p + '"'), p);
  }
  const block = manifest.slice(manifest.indexOf("widgets.ReminderReceiver"), manifest.indexOf("</receiver>", manifest.indexOf("widgets.ReminderReceiver")));
  for (const a of ["BOOT_COMPLETED", "MY_PACKAGE_REPLACED", "TIME_SET", "TIMEZONE_CHANGED"]) {
    assert.ok(block.includes("android.intent.action." + a), a);
  }
  assert.ok(javaSrc.includes("class ReminderReceiver extends BroadcastReceiver"));
});

test("the page asks the plugin only for what the plugin has", () => {
  const methods = new Set([...javaSrc.matchAll(/@PluginMethod\s+public void (\w+)\(/g)].map((m) => m[1]));
  const js = ["widgets.js", "reminders.js"].map((f) => fs.readFileSync(path.join(__dirname, "..", "src", f), "utf8")).join("\n");
  const called = [...new Set([...js.matchAll(/\bW\.(\w+)\(/g), ...js.matchAll(/plugin\(\)\.(\w+)\(/g)].map((m) => m[1]))]
    .filter((m) => m !== "addListener");
  assert.ok(called.length >= 6, called);
  assert.deepStrictEqual(called.filter((m) => !methods.has(m)), []);
});

test("the app loads the plugin by the name the page calls it", () => {
  const names = [...javaSrc.matchAll(/@CapacitorPlugin\(\s*name = "(\w+)"/g)].map((m) => m[1]).sort();
  assert.deepStrictEqual(names, ["Drive", "Health", "Widgets"]);
  assert.ok(/plugin\("Widgets"\)/.test(fs.readFileSync(path.join(__dirname, "..", "src", "widgets.js"), "utf8")));
  assert.ok(/Plugins\.Drive\b/.test(fs.readFileSync(path.join(__dirname, "..", "src", "drive.js"), "utf8")));
  assert.ok(/plugin\("Health"\)/.test(fs.readFileSync(path.join(__dirname, "..", "src", "health.js"), "utf8")));
  const pkg = require("../package.json");
  assert.strictEqual(pkg.devDependencies["lifelog-widgets"], "file:native/widgets");
});

test("a widget's settings screen is declared where the launcher can start it", () => {
  const manifest = read(WIDGETS, "AndroidManifest.xml");
  const infos = fs.readdirSync(path.join(WIDGETS, "res", "xml")).map((f) => read(WIDGETS, "res", "xml", f));
  const screens = infos.map((x) => (x.match(/android:configure="([^"]+)"/) || [])[1]).filter(Boolean);
  assert.ok(screens.length >= 2, screens);
  for (const name of screens) {
    const at = manifest.indexOf('android:name="' + name + '"');
    assert.ok(at > -1, name + " isn't in the manifest");
    const tag = manifest.slice(manifest.lastIndexOf("<activity", at), manifest.indexOf("</activity>", at));
    assert.ok(tag.includes('android:exported="true"') && tag.includes("APPWIDGET_CONFIGURE"), name);
    assert.ok(fs.existsSync(path.join(JAVA, name.split(".").pop() + ".java")), name + " has no class");
  }
});

test("every action a widget sends is one the app knows what to do with", () => {
  const app = fs.readFileSync(path.join(__dirname, "..", "src", "app.js"), "utf8");
  const run = app.slice(app.indexOf("function runAction("), app.indexOf("const quickActions"));
  // "open-habit:" + an id is sent as a prefix, and handled as one.
  const sent = [...new Set([...javaSrc.matchAll(/"((?:add|open)-[a-z]+:?)"/g)].map((m) => m[1]))];
  assert.ok(sent.length >= 7 && sent.includes("open-habit:"), sent);
  assert.deepStrictEqual(sent.filter((a) => !run.includes('"' + a + '"')), []);
});

console.log("\nthe iOS project");
const ios = require("../tools/ios-project.js");
const PLIST_TEMPLATE = `<?xml version="1.0" encoding="UTF-8"?>
<plist version="1.0">
<dict>
	<key>CFBundleDisplayName</key>
	<string>LifeLog</string>
	<key>UIRequiredDeviceCapabilities</key>
	<array>
		<string>armv7</string>
	</array>
</dict>
</plist>`;

test("the backup is visible in the Files app, and the camera says why it's asked for", () => {
  const out = ios.patchPlist(PLIST_TEMPLATE);
  for (const k of ["UIFileSharingEnabled", "LSSupportsOpeningDocumentsInPlace", "NSCameraUsageDescription", "ITSAppUsesNonExemptEncryption",
    "CFBundleURLTypes", "NSFaceIDUsageDescription", "ALTAppGroups"]) {
    assert.ok(out.includes("<key>" + k + "</key>"), k);
  }
  assert.ok(/<key>UIFileSharingEnabled<\/key>\s*<true\/>/.test(out), out);
  // Inside the top-level dict, after the nested array: the last </dict>.
  assert.ok(out.indexOf("UIFileSharingEnabled") > out.indexOf("</array>") && out.trimEnd().endsWith("</dict>\n</plist>"), out);
  assert.strictEqual(ios.patchPlist(out), out, "patching twice changes nothing");
});

test("the widgets' links, Face ID and the App Group are declared the way the widgets use them", () => {
  const out = ios.patchPlist(PLIST_TEMPLATE);
  assert.ok(/<key>CFBundleURLSchemes<\/key>\s*<array>\s*<string>lifelog<\/string>/.test(out), out);
  const swift = fs.readFileSync(path.join(__dirname, "..", "native", "widgets", "ios", "Shared", "LifeLogShared.swift"), "utf8");
  assert.ok(swift.includes('"lifelog://action/"'), "the widgets link to the scheme the app registers");
  const group = /static let fallback = "([^"]+)"/.exec(swift)[1];
  assert.ok(out.includes("<string>" + group + "</string>"), "Info.plist's ALTAppGroups names the widgets' group");
  for (const f of ["App.entitlements", "Extension/LifeLogWidgets.entitlements", "Extension/Info.plist"]) {
    assert.ok(fs.readFileSync(path.join(__dirname, "..", "native", "widgets", "ios", f), "utf8").includes(group), f + " names the same group");
  }
  // Every method the app calls on Android's plugin exists on iOS's too.
  const plugin = fs.readFileSync(path.join(__dirname, "..", "native", "widgets", "ios", "Plugin", "WidgetsPlugin.swift"), "utf8");
  for (const m of ["update", "takeQueue", "takeLaunchAction", "notePins", "notificationState", "askForNotifications",
    "openNotificationSettings", "biometricState", "authenticate", "pickMarkdownFolder", "readDocument"]) {
    assert.ok(plugin.includes('CAPPluginMethod(name: "' + m + '"') && plugin.includes("@objc func " + m + "("), m);
  }
});

test("the share extension (0.250.0) hands over through the same group and the same link", () => {
  const ios = path.join(__dirname, "..", "native", "widgets", "ios");
  const swift = fs.readFileSync(path.join(ios, "Shared", "LifeLogShared.swift"), "utf8");
  const group = /static let fallback = "([^"]+)"/.exec(swift)[1];
  for (const f of ["Share/Info.plist", "Share/LifeLogShare.entitlements"]) {
    assert.ok(fs.readFileSync(path.join(ios, f), "utf8").includes(group), f + " names the same group");
  }
  const plist = fs.readFileSync(path.join(ios, "Share", "Info.plist"), "utf8");
  assert.ok(plist.includes("com.apple.share-services") && plist.includes("ShareViewController"), "a share extension with its view controller");
  assert.ok(plist.includes("NSExtensionActivationSupportsWebURLWithMaxCount") && plist.includes("NSExtensionActivationSupportsText"), "offered for links and text");
  const vc = fs.readFileSync(path.join(ios, "Share", "ShareViewController.swift"), "utf8");
  assert.ok(vc.includes('"lifelog://action/share"') && vc.includes("LLShare.save("), "it wakes the app and leaves the share for the plugin");
  assert.ok(swift.includes("enum LLShare") && swift.includes('"share?"'), "the plugin hands it over as the share action");
  // Both extensions are signed into the .ipa, and the Ruby script knows both.
  const signed = require("../tools/app-config.js").config().iosEntitlements;
  assert.deepStrictEqual(Object.keys(signed).sort(), ["App", "LifeLogShare", "LifeLogWidgets"], "tools/sign-ipa.sh signs all three");
  for (const f of Object.values(signed)) assert.ok(fs.readFileSync(path.join(__dirname, "..", f), "utf8").includes(group), f + " has the App Group");
  const rb = fs.readFileSync(path.join(__dirname, "..", "tools", "ios-widgets.rb"), "utf8");
  assert.ok(rb.includes("Share/ShareViewController.swift") && rb.includes("io.github.danielnoam.lifelog.share"), "the project gains the target");
});

test("a plist without a <dict> fails instead of shipping without them", () => {
  assert.throws(() => ios.patchPlist("<plist></plist>"), /dict/);
});

test("iOS gets the version, and the same always-rising build number as Android", () => {
  const pbx = "MARKETING_VERSION = 1.0;\nCURRENT_PROJECT_VERSION = 1;\nMARKETING_VERSION = 1.0;\nCURRENT_PROJECT_VERSION = 1;\n";
  const out = ios.stampPbxproj(pbx, "0.216.0");
  assert.strictEqual(out.split("MARKETING_VERSION = 0.216.0;").length - 1, 2, out);
  assert.strictEqual(out.split("CURRENT_PROJECT_VERSION = 216000;").length - 1, 2, out);
  assert.throws(() => ios.stampPbxproj("nothing here", "0.216.0"), /MARKETING_VERSION/);
});

test("the oldest iOS is ML Kit's, in the project and the Podfile alike", () => {
  const pbx = ios.stampPbxproj("MARKETING_VERSION = 1.0;\nCURRENT_PROJECT_VERSION = 1;\nIPHONEOS_DEPLOYMENT_TARGET = 15.0;\nIPHONEOS_DEPLOYMENT_TARGET = 15.0;\n", "0.216.0");
  assert.strictEqual(pbx.split("IPHONEOS_DEPLOYMENT_TARGET = " + ios.MIN_IOS + ";").length - 1, 2, pbx);
  assert.ok(ios.raiseMinIos("x\nplatform :ios, '15.0'\ny").includes("platform :ios, '" + ios.MIN_IOS + "'"));
  assert.throws(() => ios.raiseMinIos("no platform line"), /platform/);
});

test("the iOS platform is the same Capacitor as Android's", () => {
  const pkg = require("../package.json");
  assert.strictEqual(pkg.devDependencies["@capacitor/ios"], pkg.devDependencies["@capacitor/android"]);
});

fs.rmSync(tmp, { recursive: true, force: true });
console.log(`\n${passed} test(s) passed.`);
if (process.exitCode) console.log("Some tests FAILED — see above.");
