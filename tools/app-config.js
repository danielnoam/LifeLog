// keel: what the build tools ask about the app they're in.
//
//   node tools/app-config.js <key>    one value, for the shell tools
//
// keel.config.json holds the plain values; all but the name have a default:
//
//   name         "Trail Notes"
//   file         "TrailNotes": TrailNotes.apk, .ipa, -setup.exe
//   keyAlias     "trail-notes": the key's name in the Android keystore
//   perCpuApks   false: a smaller APK per CPU type beside the full one
//   test         ["android", "desktop"]: what the plain `test` label builds
//                (android, ios, desktop); test-<one> always builds that one
//   testTitle    "": words in a pull request's title that count as
//                test-android, with no label
//   testNote     how to install the test build on Android, in its notes
//   testNoteDesktop   and on a computer
//
// What takes code goes in tools/app-build.js, the app's own and optional:
//
//   module.exports = {
//     page(html, { desktop, out, root }) {},   index.html's last change
//     android: { entries, attrs, minSdk, after(mainDir, { appId }) },
//     ios: { plist, minIos, files: { "App/AppDelegate.swift": (src) => src } },
//     desktop: { extra(system, outDir, bundleDir) {}, updater: [[file, keys]] },
//   };
//
// android-manifest.js, ios-project.js, desktop-files.js and build-www.js say
// what each does.
const fs = require("fs");
const path = require("path");

const ROOT = path.resolve(__dirname, "..");
const PLATFORMS = ["android", "ios", "desktop"];

const words = (name) => String(name).trim().split(/[^A-Za-z0-9]+/).filter(Boolean);
const slugOf = (name) => words(name).join("-").toLowerCase();
const fileOf = (name) => words(name).map((w) => w[0].toUpperCase() + w.slice(1)).join("");

function config(root = ROOT) {
  const own = JSON.parse(fs.readFileSync(path.join(root, "keel.config.json"), "utf8"));
  if (!own.name) throw new Error("keel.config.json has no name");
  const file = own.file || fileOf(own.name);
  const c = {
    file,
    keyAlias: slugOf(own.name),
    perCpuApks: false,
    test: ["android", "desktop"],
    testTitle: "",
    testNote: `On Android, install ${file}.apk from this page: it installs over the ${own.name} you have and keeps your data, and the next release installs back over it as long as this branch didn't raise the version.`,
    testNoteDesktop: `${file}-setup.exe is added when it's built (${file}.AppImage only with the label test-linux). It installs over the desktop app you have and keeps its data.`,
    ...own,
  };
  // These two go into shell commands and file names.
  for (const k of ["file", "keyAlias"]) if (!/^[A-Za-z0-9][\w.-]*$/.test(c[k])) throw new Error("keel.config.json: " + k + " isn't plain: " + c[k]);
  if (!Array.isArray(c.test) || c.test.some((p) => !PLATFORMS.includes(p))) throw new Error("keel.config.json: test takes " + PLATFORMS.join(", "));
  return c;
}

function appBuild(root = ROOT) {
  const file = path.join(root, "tools", "app-build.js");
  return fs.existsSync(file) ? require(file) : {};
}

if (require.main === module) {
  try {
    const key = process.argv[2], c = config();
    if (!(key in c)) throw new Error("no such setting: " + key);
    console.log(Array.isArray(c[key]) ? c[key].join(" ") : String(c[key]));
  } catch (e) { console.error(e.message); process.exit(1); }
}
module.exports = { config, appBuild, slugOf, fileOf };
