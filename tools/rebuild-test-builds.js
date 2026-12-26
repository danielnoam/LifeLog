// keel: builds every open pull request's test build again. android.yml runs
// it after it publishes a minor or major release (x.y.0): the release's
// version is higher than theirs, so Android would refuse them on a phone
// that updated.
//
//   node tools/rebuild-test-builds.js            start the builds
//   node tools/rebuild-test-builds.js --dry-run  only list them
//
// Which workflows a label builds is read from the app's own
// .github/workflows/test-builds.yml (its `case "$LABEL" in test|test-ios)
// gh workflow run ios.yml` lines, or keel's own test-builds.yml, which asks
// tools/test-labels.js), so the two never disagree. A pull request
// with an APK gets all of its builds again, since remaking the pre-release
// drops every file on it; one without an APK is left as it is, as only
// Android has this rule. Where test-builds.yml also takes "manual testing"
// in a title, that counts as test-android. A fork's pull request never has
// a test build. Each build runs its branch's own workflow files. Needs gh,
// GH_TOKEN and GITHUB_REPOSITORY.
const fs = require("fs");
const path = require("path");
const { spawnSync } = require("child_process");
const { flowsFor } = require("./test-labels.js");

const FILE = path.resolve(__dirname, "..", ".github", "workflows", "test-builds.yml");

// { "android.yml": ["test", "test-android"], ... }
function flowsOf(yml) {
  const out = {};
  for (const [, labels, flow] of yml.matchAll(/case "\$LABEL" in ([\w|-]+)\) gh workflow run ([\w.-]+)/g)) out[flow] = labels.split("|");
  return out;
}

// [{ number, branch, flows }] for the pull requests with an APK test build.
function plan(pulls, yml, c) {
  const ours = pulls.filter((p) => p.head.repo && p.head.repo.full_name === p.base.repo.full_name);
  if (yml.includes("test-labels.js run")) {
    return ours.map((p) => ({ number: p.number, branch: p.head.ref, flows: flowsFor(p.labels.map((l) => l.name), p.title, c) }))
      .filter((p) => p.flows.includes("android.yml"));
  }
  const flows = flowsOf(yml), byTitle = /manual testing/.test(yml);
  if (!flows["android.yml"]) throw new Error("test-builds.yml has no line that runs android.yml");
  return ours.map((p) => {
    const labels = p.labels.map((l) => l.name);
    if (byTitle && /manual testing/i.test(p.title)) labels.push("test-android");
    return { number: p.number, branch: p.head.ref, flows: Object.keys(flows).filter((f) => flows[f].some((l) => labels.includes(l))) };
  }).filter((p) => p.flows.includes("android.yml"));
}

function main() {
  const repo = process.env.GITHUB_REPOSITORY;
  if (!repo) throw new Error("GITHUB_REPOSITORY isn't set");
  const gh = (...a) => spawnSync("gh", a, { encoding: "utf8", maxBuffer: 1 << 26 });
  const pulls = [];
  for (let page = 1; ; page++) {
    const r = gh("api", "repos/" + repo + "/pulls?state=open&per_page=100&page=" + page);
    if (r.status !== 0) throw new Error("Couldn't list the pull requests: " + r.stderr);
    const list = JSON.parse(r.stdout);
    pulls.push(...list);
    if (list.length < 100) break;
  }
  const todo = plan(pulls, fs.readFileSync(FILE, "utf8"));
  if (!todo.length) console.log("No open pull request has an Android test build");
  for (const p of todo) for (const flow of p.flows) {
    const what = flow + " for #" + p.number + " (" + p.branch + ")";
    if (process.argv.includes("--dry-run")) { console.log("would run " + what); continue; }
    if (gh("workflow", "run", flow, "--ref", p.branch, "-R", repo).status === 0) console.log("running " + what);
    else { console.log("::warning::Couldn't start " + what + ": run it on the branch by hand"); process.exitCode = 1; }
  }
}

if (require.main === module) {
  try { main(); } catch (e) { console.error(e.message); process.exit(1); }
}
module.exports = { flowsOf, plan };
