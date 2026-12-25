// keel: gives a branch's test build the latest release's version, when the
// branch still has an older one: `node tools/match-release.js app-v1.79.0`.
//
// Android refuses an APK with a lower version than the app on the phone,
// so a branch that hasn't merged the release's bump would build a test
// build nobody who updated can install. android.yml and ios.yml run this
// on the runner's checkout, before anything reads APP_VERSION; nothing is
// committed. A branch that is ahead keeps its own version: it's a release
// being tried, and Test builds warns that it can't go back.
const fs = require("fs");
const path = require("path");
const { appVersion } = require("./build-www");
const { versionCode } = require("./android-version");

function match(tag, root = path.resolve(__dirname, "..")) {
  const m = /^app-v(\d+\.\d+\.\d+)$/.exec(tag || "");
  if (!m) throw new Error('the latest release is "' + (tag || "") + '", not app-v<x.y.z>');
  const was = appVersion(root), file = path.join(root, "src", "app.js");
  if (versionCode(m[1]) <= versionCode(was)) return was;
  fs.writeFileSync(file, fs.readFileSync(file, "utf8").replace('const APP_VERSION = "' + was + '"', 'const APP_VERSION = "' + m[1] + '"'));
  return m[1];
}

if (require.main === module) console.log("Building as " + match(process.argv[2]));
module.exports = { match };
