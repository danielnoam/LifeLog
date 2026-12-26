// What LifeLog adds to its own builds, where a value in keel.config.json
// won't do: keel's build tools ask here (tools/app-config.js says for what).
const fs = require("fs");
const path = require("path");
const zlib = require("zlib");

// ---- Android (tools/android-manifest.js, which also keeps the phone's
// Google backup to the one file src/settings.js writes for it: the WebView's
// storage has the GitHub token and the PIN hash too, and never goes)

const ANDROID = {
  entries: [
    // Google Play services fetches its barcode scanner when the app is
    // installed, rather than the first time someone taps "Scan QR code"
    // (0.175.0). The scanner is Google's own screen, which is why the app
    // needs no camera permission for it. The app still installs the module
    // itself if it's missing, so this is about the first scan being instant.
    { inside: "application", xml: '<meta-data android:name="com.google.mlkit.vision.DEPENDENCIES" android:value="barcode_ui"/>' },
    // The phone backup (0.215.0) writes a copy of your data into the phone's
    // shared Documents/LifeLog folder, where the Files app and a PC over USB
    // can see it and where it outlives clearing the app's data. Android 11
    // and later let an app write files it creates there with no permission at
    // all; 10 needs requestLegacyExternalStorage (attrs, below); 9 and earlier
    // need this, capped at 28 so newer phones never show a storage prompt.
    { inside: "manifest", xml: '<uses-permission android:name="android.permission.WRITE_EXTERNAL_STORAGE" android:maxSdkVersion="28" />' },
    // The Share sheet (0.250.0): text shared from other apps, which the
    // Widgets plugin turns into the share action src/share.js reads. On the
    // activity, not beside it, since Android lists an app in the sheet per
    // activity that takes the intent.
    {
      inside: "activity",
      xml: '<intent-filter>\n                <action android:name="android.intent.action.SEND" />\n                <category android:name="android.intent.category.DEFAULT" />\n                <data android:mimeType="text/plain" />\n            </intent-filter>',
    },
  ],
  attrs: [{ on: "application", attr: 'android:requestLegacyExternalStorage="true"' }],
  // Health Connect's library (androidx.health.connect:connect-client) needs
  // Android 8, and the manifest merger refuses an app whose minSdk is under a
  // library's. Capacitor's template says 24.
  minSdk: 26,
};

// ---- iOS (tools/ios-project.js)

const PLIST = [
  // The phone backup (Settings → Sync) in the Files app, under On My iPhone →
  // LifeLog. Without these the app's Documents folder exists but nobody can
  // see it, which is no backup at all.
  ["UIFileSharingEnabled", "<true/>"],
  ["LSSupportsOpeningDocumentsInPlace", "<true/>"],
  // Scanning a setup QR code. On Android that's Google's scanner, and LifeLog
  // asks for nothing; on iOS the plugin opens the camera itself, and iOS
  // closes an app that does so without saying why.
  ["NSCameraUsageDescription", "<string>LifeLog uses the camera to read the setup QR code from another device.</string>"],
  // The widgets (0.217.0): a tap on one opens lifelog://action/<action>,
  // which src/widgets.js hands to runAction.
  ["CFBundleURLTypes", "<array>\n\t\t<dict>\n\t\t\t<key>CFBundleURLName</key>\n\t\t\t<string>io.github.danielnoam.lifelog</string>\n\t\t\t<key>CFBundleURLSchemes</key>\n\t\t\t<array>\n\t\t\t\t<string>lifelog</string>\n\t\t\t</array>\n\t\t</dict>\n\t</array>"],
  // The app lock's Face ID, through the Widgets plugin, as Android's fingerprint is.
  ["NSFaceIDUsageDescription", "<string>LifeLog uses Face ID to unlock instead of your PIN.</string>"],
  // The App Group the widgets read the app's snapshot through. AltStore and
  // SideStore register it under a name of their own and rewrite this list,
  // which native/widgets/ios/Shared reads before the name it was built with.
  ["ALTAppGroups", "<array>\n\t\t<string>group.io.github.danielnoam.lifelog</string>\n\t</array>"],
];

// ---- The desktop copy (tools/build-www.js, tools/desktop-files.js)

// The desktop copy loads its scripts as one file (2026-12-22). On Windows
// every file the page asks for goes through the app shell one by one, and
// about seventy of them held the first screen back by most of a second and
// more. The plain <script defer src="src/…"> tags, in index.html's order,
// become one src/app.bundle.js where the first of them stood; a tag with
// anything more on it (errlog.js reads its data- attributes) stays as it
// is, and has to come before them so the order can't change. Each file runs
// in its own try, so one that throws stops only itself, as a separate
// script would; the error is thrown again where the error log hears it.
const BUNDLE = "src/app.bundle.js";
const PLAIN_DEFER = /<script defer src="(src\/[^"?]+\.js)(?:\?[^"]*)?"><\/script>\n?/g;
function desktopBundle(html, root = ROOT) {
  const tags = [...html.matchAll(PLAIN_DEFER)];
  if (!tags.length) throw new Error("index.html has no deferred scripts to bundle for the desktop copy");
  const first = tags[0].index;
  const after = html.slice(first).replace(PLAIN_DEFER, "");
  if (/<script\b/.test(after)) throw new Error("a script tag that isn't bundled comes after the bundled ones; the desktop copy would run them out of order");
  const files = tags.map((m) => m[1]);
  const js = files.map((f) => "// ---- " + f + "\ntry {\n" + fs.readFileSync(path.join(root, f), "utf8") +
    "\n} catch (e) { setTimeout(() => { throw e; }); }\n").join("");
  const version = (tags[0][0].match(/\?v=([^"]+)"/) || [])[1];
  const tag = '<script defer src="' + BUNDLE + (version ? "?v=" + version : "") + '"></script>\n';
  return { html: html.slice(0, first) + tag + after, js, files };
}

// A zip of [name, Buffer] entries, deflated. Enough for one exe; no library.
function zip(entries, date = new Date()) {
  const dosTime = (date.getHours() << 11) | (date.getMinutes() << 5) | (date.getSeconds() >> 1);
  const dosDate = ((date.getFullYear() - 1980) << 9) | ((date.getMonth() + 1) << 5) | date.getDate();
  const local = [], central = [];
  let offset = 0;
  for (const [name, data] of entries) {
    const n = Buffer.from(name, "utf8");
    const packed = zlib.deflateRawSync(data, { level: 9 });
    const crc = zlib.crc32(data);
    const head = Buffer.alloc(30);
    head.writeUInt32LE(0x04034b50, 0);
    head.writeUInt16LE(20, 4);
    head.writeUInt16LE(0x0800, 6);
    head.writeUInt16LE(8, 8);
    head.writeUInt16LE(dosTime, 10);
    head.writeUInt16LE(dosDate, 12);
    head.writeUInt32LE(crc, 14);
    head.writeUInt32LE(packed.length, 18);
    head.writeUInt32LE(data.length, 22);
    head.writeUInt16LE(n.length, 26);
    const dir = Buffer.alloc(46);
    dir.writeUInt32LE(0x02014b50, 0);
    dir.writeUInt16LE(20, 4);
    dir.writeUInt16LE(20, 6);
    dir.writeUInt16LE(0x0800, 8);
    dir.writeUInt16LE(8, 10);
    dir.writeUInt16LE(dosTime, 12);
    dir.writeUInt16LE(dosDate, 14);
    dir.writeUInt32LE(crc, 16);
    dir.writeUInt32LE(packed.length, 20);
    dir.writeUInt32LE(data.length, 24);
    dir.writeUInt16LE(n.length, 28);
    dir.writeUInt32LE(offset, 42);
    local.push(head, n, packed);
    central.push(dir, n);
    offset += 30 + n.length + packed.length;
  }
  const size = central.reduce((t, b) => t + b.length, 0);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(entries.length, 8);
  end.writeUInt16LE(entries.length, 10);
  end.writeUInt32LE(size, 12);
  end.writeUInt32LE(offset, 16);
  return Buffer.concat([...local, ...central, end]);
}

// The portable app: the exe `tauri build` left in target/release (Cargo's
// name, lifelog.exe, or the product's), as LifeLog.exe and zipped in a
// LifeLog folder (2026-11-20). The app's own updater downloads the exe
// (src-tauri/src/portable.rs; the workflow signs it), and people download the
// zip. The installer stays only as the update for copies it installed, which
// move to the portable updater with it.
function portable(out, release) {
  const made = fs.existsSync(release) ? fs.readdirSync(release).filter((f) => /^lifelog\.exe$/i.test(f)) : [];
  if (made.length !== 1) throw new Error("expected one LifeLog.exe in " + release + ", found " + (made.join(", ") || "none"));
  const exe = fs.readFileSync(path.join(release, made[0]));
  fs.mkdirSync(out, { recursive: true });
  fs.writeFileSync(path.join(out, "LifeLog.exe"), exe);
  fs.writeFileSync(path.join(out, "LifeLog-portable.zip"), zip([["LifeLog/LifeLog.exe", exe]]));
  return ["LifeLog.exe", "LifeLog-portable.zip"];
}

module.exports = {
  page(html, { desktop, out, root }) {
    if (!desktop) return html;
    const b = desktopBundle(html, root);
    fs.mkdirSync(path.join(out, "src"), { recursive: true });
    fs.writeFileSync(path.join(out, BUNDLE), b.js);
    return b.html;
  },
  android: ANDROID,
  // Google's ML Kit (the QR scanner) needs iOS 15.5.
  ios: { plist: PLIST, minIos: "15.5" },
  desktop: {
    extra: (system, out, bundle) => (system === "windows" ? portable(out, path.resolve(bundle, "..")) : []),
    updater: [["LifeLog.exe", ["windows-x86_64-portable"]]],
  },
  desktopBundle,
  portable,
  zip,
};
