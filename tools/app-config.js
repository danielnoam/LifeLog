// keel: what the build tools ask about the app they're in.
//
//   node tools/app-config.js <key>          one value, for the shell tools
//   node tools/app-config.js steps.<step>   one of a group's, empty when
//                                           the app has none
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
//   releaseNote  the end of a release's notes: how to install it
//   unreleasedWindows  "TrailNotes-setup.exe": the file of the desktop build
//                that the unreleased channel serves
//   iosEntitlements  {}: the entitlements file each part of the iOS app is
//                signed with (tools/sign-ipa.sh): { "App": "native/App.entitlements",
//                "TrailNotesWidgets": ... }, an extension by its .appex name
//   steps        {}: shell commands of the app's own in the shared
//                workflows, run with bash from the repo's root:
//                  androidProject  the Android project is made and patched
//                  androidTest     just before Gradle builds the APK
//                  iosSetup        before the iOS project is made
//                  iosProject      the iOS project is made and patched
//                  desktopFiles    the desktop files are in out/
//                  pages           the site's unreleased/ is filled
//   iconBackground, splashBackground, splashBackgroundDark
//                "#F6F5F2": behind the app icon and the splash; each
//                defaults to the one before it
//   phoneBackup  none: the app stays out of Android's Google backup. A list,
//                even an empty one, turns it on for keel-backup/ (the copy
//                src/keel/phonebackup.js writes) and these files or folders
//                of the app's files: ["library.json", "pages"]. Never one
//                that holds a token or a password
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
const STEPS = ["androidProject", "androidTest", "iosSetup", "iosProject", "desktopFiles", "pages"];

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
    releaseNote: `**Installing:** open this page on your phone, tap **${file}.apk**, and allow your browser to install apps the first time it asks. Updates install over the top and keep your data.`,
    unreleasedWindows: `${file}-setup.exe`,
    iosEntitlements: {},
    steps: {},
    iconBackground: "#F6F5F2",
    ...own,
  };
  c.splashBackground = c.splashBackground || c.iconBackground;
  c.splashBackgroundDark = c.splashBackgroundDark || c.splashBackground;
  // These go into shell commands and file names.
  for (const k of ["file", "keyAlias", "unreleasedWindows"]) if (!/^[A-Za-z0-9][\w.-]*$/.test(c[k])) throw new Error("keel.config.json: " + k + " isn't plain: " + c[k]);
  for (const k of ["iconBackground", "splashBackground", "splashBackgroundDark"]) if (!/^#[0-9A-Fa-f]{6}$/.test(c[k])) throw new Error("keel.config.json: " + k + " isn't a colour like #F6F5F2: " + c[k]);
  // Goes into Android's backup rules; ".." or "." would let the rest in.
  if (c.phoneBackup !== undefined && (!Array.isArray(c.phoneBackup) || c.phoneBackup.some((p) => typeof p !== "string" || !/^[\w-][\w.-]*(\/[\w-][\w.-]*)*$/.test(p)))) throw new Error("keel.config.json: phoneBackup takes files and folders, like [\"library.json\", \"pages\"]");
  if (!Array.isArray(c.test) || c.test.some((p) => !PLATFORMS.includes(p))) throw new Error("keel.config.json: test takes " + PLATFORMS.join(", "));
  for (const k of Object.keys(c.steps)) if (!STEPS.includes(k) || typeof c.steps[k] !== "string") throw new Error("keel.config.json: steps takes a command for " + STEPS.join(", ") + ", not " + k);
  return c;
}

function appBuild(root = ROOT) {
  const file = path.join(root, "tools", "app-build.js");
  return fs.existsSync(file) ? require(file) : {};
}

if (require.main === module) {
  try {
    const [key, part] = String(process.argv[2]).split("."), c = config();
    if (!(key in c)) throw new Error("no such setting: " + key);
    const v = part === undefined ? c[key] : c[key][part] || "";
    console.log(Array.isArray(v) ? v.join(" ") : typeof v === "object" ? Object.keys(v).join("\n") : String(v));
  } catch (e) { console.error(e.message); process.exit(1); }
}
module.exports = { config, appBuild, slugOf, fileOf };
