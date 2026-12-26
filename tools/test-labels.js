// keel: which platforms a pull request's labels ask a test build of.
//
//   node tools/test-labels.js gate android|ios|desktop
//     in a build workflow: writes build=, test= (and linux= and matrix= for
//     desktop) to $GITHUB_OUTPUT. main always builds. Another branch builds
//     when its open pull request asks for this platform, which makes it a
//     test build and gets it the release key; run by hand without that it
//     builds with no key and stays the run's artifact.
//
//   node tools/test-labels.js run <label>
//     in test-builds.yml: starts the workflows a label just put on asks for.
//
//   node tools/test-labels.js wants <labels, comma separated> <title>
//     in test-build.sh: the platforms, on one line.
//
// `test` asks for keel.config.json's `test` platforms, test-android,
// test-ios and test-desktop for one, test-linux for the desktop app on Linux
// too. testTitle's words in the title ask for android. Needs gh, GH_TOKEN and
// GITHUB_REPOSITORY for gate and run.
const fs = require("fs");
const { spawnSync } = require("child_process");
const { config } = require("./app-config.js");

const FLOWS = { android: "android.yml", ios: "ios.yml", desktop: "desktop.yml" };

// ["android", "desktop", "linux"]
function wants(labels, title = "", c = config()) {
  const out = new Set();
  for (const p of Object.keys(FLOWS)) if (labels.includes("test-" + p) || (labels.includes("test") && c.test.includes(p))) out.add(p);
  if (labels.includes("test-linux")) { out.add("desktop"); out.add("linux"); }
  if (c.testTitle && String(title).toLowerCase().includes(c.testTitle.toLowerCase())) out.add("android");
  return [...out];
}

// ["android.yml", "desktop.yml"]
const flowsFor = (labels, title, c) => wants(labels, title, c).map((p) => FLOWS[p]).filter(Boolean);

const WIN = { os: "windows-latest", name: "windows", bundles: "nsis" };
// 22.04, not latest: an AppImage runs on systems at least as new as the one
// it was built on, so the older base reaches more of them.
const LIN = { os: "ubuntu-22.04", name: "linux", bundles: "appimage,deb" };

function gate(platform, { main, byHand, linux = false, pull }, c = config()) {
  if (!FLOWS[platform]) throw new Error("no such platform: " + platform);
  const asked = !main && pull ? wants(pull.labels, pull.title, c) : [];
  const test = asked.includes(platform);
  const out = { build: main || byHand || test, test };
  if (platform === "desktop") {
    out.linux = linux || asked.includes("linux");
    out.matrix = JSON.stringify({ include: out.linux ? [LIN, WIN] : [WIN] });
  }
  return out;
}

const gh = (...args) => spawnSync("gh", args, { encoding: "utf8" });

function main([cmd, a, b]) {
  const repo = process.env.GITHUB_REPOSITORY, branch = process.env.BRANCH || process.env.GITHUB_REF_NAME;
  if (cmd === "wants") { console.log(wants(String(a || "").split(",").filter(Boolean), b).join(" ")); return; }
  if (cmd === "gate") {
    const onMain = process.env.GITHUB_REF === "refs/heads/main";
    let pull = null;
    if (!onMain) {
      const r = gh("pr", "list", "-R", repo, "--head", branch, "--state", "open", "--json", "labels,title");
      if (r.status !== 0) throw new Error("couldn't read " + branch + "'s pull request: " + r.stderr);
      const p = JSON.parse(r.stdout)[0];
      if (p) pull = { labels: p.labels.map((l) => l.name), title: p.title };
    }
    const out = gate(a, { main: onMain, byHand: process.env.GITHUB_EVENT_NAME === "workflow_dispatch", linux: process.env.LINUX === "true", pull });
    const lines = Object.entries(out).map(([k, v]) => k + "=" + v + "\n").join("");
    fs.appendFileSync(process.env.GITHUB_OUTPUT, lines);
    console.log(lines + (out.build ? out.test || onMain ? "" : "Run by hand without a test label: this run's artifact only" : branch + " has no open pull request that asks for this build"));
    return;
  }
  if (cmd === "run") {
    // With `test` on already, a second label starts only its own platform.
    const flows = flowsFor(a ? [a] : [], b || "");
    if (!flows.length) console.log("Nothing to build for " + (a || "this title"));
    for (const f of flows) {
      const r = gh("workflow", "run", f, "--ref", branch, "-R", repo);
      if (r.status !== 0) throw new Error("couldn't start " + f + " on " + branch + ": " + r.stderr);
      console.log("running " + f + " on " + branch);
    }
    return;
  }
  throw new Error("usage: test-labels.js gate <platform> | run <label> [title] | wants <labels> [title]");
}

if (require.main === module) {
  try { main(process.argv.slice(2)); } catch (e) { console.error(e.message); process.exit(1); }
}
module.exports = { wants, flowsFor, gate, FLOWS };
