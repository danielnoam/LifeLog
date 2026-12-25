// keel: a release in one command: picks the next free version
// and runs tools/release.js's bump with it.
//
//   node tools/cut-release.js minor     new features
//   node tools/cut-release.js patch     a small release, or fixes only
//   node tools/cut-release.js 1.80.0    a number you chose, still checked
//   add --dry to only print the pick
//
// "Free" is above APP_VERSION, the newest app-v release and any open
// "Release x.y.z" pull request, so two threads can't take one number. It
// stops if the branch is behind origin/main: a release takes everything
// merged, and a stale branch would leave some out. Run it from main (or
// detached at origin/main): it moves the bump onto release/<version>.
// Nothing is committed.
const { execFileSync } = require("child_process");
const fs = require("fs");
const path = require("path");
const { bump, newer, pending } = require("./release");
const { api, viaProxy } = require("./github");

const ROOT = path.resolve(__dirname, "..");
const git = (...a) => execFileSync("git", a, { cwd: ROOT, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }).trim();
const max = (vs) => vs.filter(Boolean).reduce((a, b) => (!a || newer(b, a) ? b : a), "");

function raise(v, kind) {
  const [x, y, z] = v.split(".").map(Number);
  return kind === "major" ? x + 1 + ".0.0" : kind === "minor" ? x + "." + (y + 1) + ".0" : x + "." + y + "." + (z + 1);
}

async function taken() {
  const app = fs.readFileSync(path.join(ROOT, "src/app.js"), "utf8").match(/const APP_VERSION = "([^"]+)"/)[1];
  const releases = (await api("releases?per_page=30")) || [];
  const released = max(releases.filter((r) => !r.prerelease && !r.draft && /^app-v\d+\.\d+\.\d+$/.test(r.tag_name)).map((r) => r.tag_name.slice(5)));
  const pulls = (await api("pulls?state=open&per_page=100")) || [];
  const open = pulls.map((p) => (p.title.match(/^Release (\d+\.\d+\.\d+)/) || [])[1]).filter(Boolean);
  return { app, released, open, top: max([app, released, ...open]) };
}

async function main() {
  const args = process.argv.slice(2);
  const dry = args.includes("--dry");
  const want = args.find((a) => !a.startsWith("--"));
  if (!want || !/^(major|minor|patch|\d+\.\d+\.\d+)$/.test(want)) {
    console.error("usage: node tools/cut-release.js minor|patch|major|x.y.z [--dry]");
    process.exit(2);
  }

  if (!dry) {
    git("fetch", "-q", "origin", "main");
    try { git("merge-base", "--is-ancestor", "origin/main", "HEAD"); }
    catch { console.error("This branch is behind origin/main. Run `git merge origin/main` (or branch from it) first."); process.exit(1); }
  }

  const t = await taken();
  const version = /^\d/.test(want) ? want : raise(t.top, want);
  console.log("APP_VERSION " + t.app + ", newest release " + (t.released || "none") + (t.open.length ? ", open release PRs " + t.open.join(", ") : "") + " -> " + version);
  if (t.open.includes(version) || (t.top && !newer(version, t.top))) {
    console.error(version + " is taken or not above " + t.top + ". Pick a higher one.");
    process.exit(1);
  }
  const { notes, entry } = pending(ROOT);
  if (!entry) { console.error("Nothing to release: changes/ has no notes."); process.exit(1); }
  if (dry) { console.log("Would fold " + notes.length + " notes: " + notes.join(", ")); return; }

  const branch = "release/" + version;
  const r = bump(version, { root: ROOT });
  if (git("rev-parse", "--abbrev-ref", "HEAD") !== branch) {
    try { git("checkout", "-q", "-b", branch); }
    catch { console.error("Couldn't make " + branch + " (does it exist already?). The bump is on the current branch."); }
  }
  console.log("Bumped " + r.was + " -> " + r.version + " (" + r.tags + " tags, sw.js " + r.cache + ") and wrote CHANGELOG.md from " + r.notes + " notes.");
  console.log("Next: commit as \"Release " + version + "\", push " + git("rev-parse", "--abbrev-ref", "HEAD") + ", open a PR titled \"Release " + version + ": <the headline changes>\" with auto-merge on.");
}

if (require.main === module) {
  viaProxy();
  main().catch((e) => { console.error(e.message); process.exit(1); });
}
module.exports = { raise, taken };
