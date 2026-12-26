// keel: adds what the app needs to the Android project `npx cap add android`
// writes.
//
//   node tools/android-manifest.js
//
// Every app gets:
// - REQUEST_INSTALL_PACKAGES, for the in-app update: without it Android
//   refuses to install an APK an app hands it. The person still approves
//   each install on Android's own screen.
// - No cloud backup: allowBackup="false" on <application>. The WebView's
//   storage holds everything the app keeps, tokens included, and
//   Capacitor's template has allowBackup="true", which would put it in the
//   phone's Google backup. The template's attribute is replaced, not
//   skipped, which is what the `replace` flag is for.
//
// The rest is the app's own, from tools/app-build.js's android:
//   entries  { inside: "manifest" | "application" | "activity", xml }
//            (activity is MainActivity); left out when something of its
//            first android:name is already there
//   attrs    { on: "application" | "activity", attr, replace }
//   minSdk   the oldest Android a library needs; raises variables.gradle's
//   after(mainDir, { appId })   anything else, in android/app/src/main
//
// Idempotent, and fails loudly if a tag it needs isn't there.
const fs = require("fs");
const path = require("path");
const { appBuild } = require("./app-config.js");

const OWN = appBuild().android || {};
const ENTRIES = [
  { inside: "manifest", xml: '<uses-permission android:name="android.permission.REQUEST_INSTALL_PACKAGES" />' },
  ...(OWN.entries || []),
];
const ATTRS = [
  { on: "application", attr: 'android:allowBackup="false"', replace: true },
  ...(OWN.attrs || []),
];
const TAGS = {
  manifest: /<manifest\b[^>]*>/,
  application: /<application\b[^>]*>/,
  activity: /<activity\b[^>]*android:name="\.MainActivity"[^>]*>/,
};
const INDENT = { manifest: "    ", application: "        ", activity: "            " };

function find(xml, tag) {
  if (!TAGS[tag]) throw new Error("no such place in AndroidManifest.xml: " + tag);
  const m = TAGS[tag].exec(xml);
  if (!m) throw new Error("no <" + tag + "> tag in AndroidManifest.xml" + (tag === "activity" ? " for MainActivity" : ""));
  return m;
}

function patch(xml, { entries = ENTRIES, attrs = ATTRS } = {}) {
  let out = xml;
  for (const { inside, xml: entry } of entries) {
    const name = entry.match(/android:name="([^"]+)"/)[1];
    if (out.includes('android:name="' + name + '"')) continue;
    const m = find(out, inside);
    // A self-closing tag is opened up to take it.
    const shut = m[0].endsWith("/>");
    const open = shut ? m[0].slice(0, -2).trimEnd() + ">" : m[0];
    const end = shut ? "\n" + INDENT[inside].slice(4) + "</" + inside + ">" : "";
    out = out.slice(0, m.index) + open + "\n" + INDENT[inside] + entry + end + out.slice(m.index + m[0].length);
  }
  for (const { on, attr, replace } of attrs) {
    const name = attr.split("=")[0];
    const m = find(out, on);
    const has = new RegExp("\\s" + name + '="[^"]*"');
    let tag;
    if (has.test(m[0])) {
      if (!replace) continue;
      tag = m[0].replace(has, (had) => had[0] + attr);
    } else {
      tag = m[0].replace(new RegExp("^<" + on), "<" + on + " " + attr);
    }
    out = out.slice(0, m.index) + tag + out.slice(m.index + m[0].length);
  }
  return out;
}

// Raised, never lowered; fails if Capacitor moved the line.
function minSdk(vars, min = OWN.minSdk || 0) {
  const m = /minSdkVersion\s*=\s*(\d+)/.exec(vars);
  if (!m) throw new Error("couldn't find minSdkVersion in variables.gradle");
  return vars.replace(m[0], "minSdkVersion = " + Math.max(Number(m[1]), min));
}

if (require.main === module) {
  const android = path.resolve(__dirname, "..", "android");
  const main = path.join(android, "app", "src", "main");
  const file = path.join(main, "AndroidManifest.xml");
  const before = fs.readFileSync(file, "utf8"), after = patch(before);
  fs.writeFileSync(file, after);
  console.log("android: manifest " + (before === after ? "already had" : "gained") + " the app's entries");
  if (OWN.minSdk) {
    const vars = path.join(android, "variables.gradle");
    fs.writeFileSync(vars, minSdk(fs.readFileSync(vars, "utf8")));
    console.log("android: Android API " + OWN.minSdk + " or later");
  }
  if (OWN.after) OWN.after(main, { appId: require("../capacitor.config.json").appId });
}
module.exports = { patch, minSdk, ENTRIES, ATTRS };
