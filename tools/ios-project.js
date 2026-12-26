// keel: adds what the app needs to the iOS project `npx cap add ios` writes,
// and stamps the version.
//
//   node tools/ios-project.js
//
// Info.plist gains ITSAppUsesNonExemptEncryption = false (the app uses only
// the system's HTTPS), which spares a question on every upload once there's
// a developer account and TestFlight. The rest is the app's own, from
// tools/app-build.js's ios:
//   plist    [key, value as XML] pairs (a camera reason, a URL scheme)
//   minIos   "15.5": raises the oldest iOS, in the project and the Podfile
//            alike (pod install refuses a project asking for less than a pod)
//   files    { "App/AppDelegate.swift": (src) => src }, under ios/App
//
// project.pbxproj gets MARKETING_VERSION = APP_VERSION and
// CURRENT_PROJECT_VERSION = the number Android's versionCode is, so a build
// is always higher than the one before without a second counter.
//
// Idempotent, and fails loudly if what it edits isn't where it expects.
const fs = require("fs");
const path = require("path");
const { appVersion } = require("./build-www");
const { versionCode } = require("./android-version");
const { appBuild } = require("./app-config.js");

const OWN = appBuild().ios || {};
const PLIST = [
  ["ITSAppUsesNonExemptEncryption", "<false/>"],
  ...(OWN.plist || []),
];
const MIN_IOS = OWN.minIos || null;

function patchPlist(xml) {
  let out = xml;
  for (const [key, value] of PLIST) {
    if (out.includes("<key>" + key + "</key>")) continue;
    const end = out.lastIndexOf("</dict>");
    if (end < 0 || !/<plist\b/.test(out)) throw new Error("Info.plist has no top-level <dict>");
    out = out.slice(0, end) + "\t<key>" + key + "</key>\n\t" + value + "\n" + out.slice(end);
  }
  return out;
}

function raiseMinIos(podfile, min = MIN_IOS) {
  if (!min) return podfile;
  if (!/platform :ios, '[\d.]+'/.test(podfile)) throw new Error("Podfile has no platform :ios line");
  return podfile.replace(/platform :ios, '[\d.]+'/, "platform :ios, '" + min + "'");
}

function stampPbxproj(src, v, min = MIN_IOS) {
  if (!/MARKETING_VERSION = [^;]+;/.test(src) || !/CURRENT_PROJECT_VERSION = [^;]+;/.test(src)) {
    throw new Error("project.pbxproj has no MARKETING_VERSION / CURRENT_PROJECT_VERSION to stamp");
  }
  const out = src
    .replace(/MARKETING_VERSION = [^;]+;/g, "MARKETING_VERSION = " + v + ";")
    .replace(/CURRENT_PROJECT_VERSION = [^;]+;/g, "CURRENT_PROJECT_VERSION = " + versionCode(v) + ";");
  return min ? out.replace(/IPHONEOS_DEPLOYMENT_TARGET = [^;]+;/g, "IPHONEOS_DEPLOYMENT_TARGET = " + min + ";") : out;
}

if (require.main === module) {
  const app = path.resolve(__dirname, "..", "ios", "App");
  const plist = path.join(app, "App", "Info.plist");
  const pbx = path.join(app, "App.xcodeproj", "project.pbxproj");
  const v = appVersion();
  fs.writeFileSync(plist, patchPlist(fs.readFileSync(plist, "utf8")));
  fs.writeFileSync(pbx, stampPbxproj(fs.readFileSync(pbx, "utf8"), v));
  const own = { ...(OWN.files || {}) };
  if (MIN_IOS) own.Podfile = ((then) => (src) => raiseMinIos(then ? then(src) : src))(own.Podfile);
  for (const [rel, change] of Object.entries(own)) {
    const file = path.join(app, rel);
    fs.writeFileSync(file, change(fs.readFileSync(file, "utf8")));
  }
  console.log("ios: Info.plist has " + PLIST.length + " key(s) of the app's; version " + v + " (" + versionCode(v) + ")" + (MIN_IOS ? "; iOS " + MIN_IOS + " and later" : ""));
}
module.exports = { patchPlist, stampPbxproj, raiseMinIos, PLIST, MIN_IOS };
