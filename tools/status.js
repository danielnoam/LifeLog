// keel: where a change stands on GitHub, in one read:
//
//   node tools/status.js            this branch
//   node tools/status.js 436        a pull request
//   node tools/status.js main       main's newest commit and the newest release
//
// Prints the pull request (draft, labels, auto-merge, conflicts), every
// workflow run and check on its head commit, and its test build
// (test-<branch>: files, sizes, whether it's at the head commit). A merged
// one also gets the runs on its merge commit and, when that released, the
// release's files. Exits 1 when a run failed, 3 while any still runs.
// Read-only (tools/github.js); never needs `gh`.
const { execFileSync } = require("child_process");
const { api, repo, viaProxy } = require("./github");

const mb = (n) => (n / 1048576).toFixed(1) + " MB";
const ago = (t) => { const m = Math.round((Date.now() - Date.parse(t)) / 60000); return m < 60 ? m + " min ago" : m < 2880 ? Math.round(m / 60) + " h ago" : Math.round(m / 1440) + " d ago"; };
const tagOf = (branch) => "test-" + branch.replace(/[^A-Za-z0-9._-]/g, "-");
let failed = false, running = false;

async function runs(sha, title) {
  const list = ((await api("actions/runs?head_sha=" + sha + "&per_page=50")) || {}).workflow_runs || [];
  const checks = ((await api("commits/" + sha + "/check-runs?per_page=100")) || {}).check_runs || [];
  console.log("\n" + title + " (" + sha.slice(0, 7) + ")");
  if (!list.length && !checks.length) { console.log("  no runs yet"); return; }
  const latest = new Map();
  for (const r of list) if (!latest.has(r.name) || r.run_attempt > latest.get(r.name).run_attempt || Date.parse(r.created_at) > Date.parse(latest.get(r.name).created_at)) latest.set(r.name, r);
  for (const r of latest.values()) {
    const state = r.status === "completed" ? r.conclusion : r.status;
    if (r.status !== "completed") running = true;
    if (state === "failure" || state === "timed_out") failed = true;
    console.log("  " + pad(r.name, 22) + pad(state, 12) + ago(r.updated_at) + "  " + r.html_url);
    if (state === "failure") {
      for (const c of checks.filter((c) => c.conclusion === "failure" && c.html_url && c.html_url.includes("/runs/" + r.id + "/"))) console.log("      failed job: " + c.name + "  " + c.html_url);
    }
  }
}
const pad = (s, n) => String(s).padEnd(n);

async function release(tag, sha) {
  const r = await api("releases/tags/" + tag);
  if (!r) return false;
  const at = sha && r.target_commitish === sha ? "at the head commit" : "at " + String(r.target_commitish).slice(0, 7) + (sha ? ", NOT the head commit (a newer build may still run)" : "");
  console.log("\n" + (r.prerelease ? "Test build " : "Release ") + tag + " (" + at + ", " + ago(r.published_at || r.created_at) + ")");
  if (!r.assets.length) console.log("  no files yet");
  for (const a of r.assets) console.log("  " + pad(a.name, 26) + pad(mb(a.size), 10) + a.browser_download_url);
  console.log("  " + r.html_url);
  return true;
}

async function main() {
  let arg = process.argv[2];
  if (!arg) arg = execFileSync("git", ["rev-parse", "--abbrev-ref", "HEAD"], { encoding: "utf8" }).trim();
  console.log(repo());

  if (arg === "main") {
    const b = await api("branches/main");
    await runs(b.commit.sha, "main: " + b.commit.commit.message.split("\n")[0]);
    const rel = await api("releases/latest");
    if (rel) await release(rel.tag_name);
    return;
  }

  let pr;
  if (/^#?\d+$/.test(arg)) pr = await api("pulls/" + arg.replace("#", ""));
  else {
    const owner = repo().split("/")[0];
    const open = (await api("pulls?state=all&per_page=5&head=" + owner + ":" + encodeURIComponent(arg))) || [];
    pr = open[0];
  }
  if (!pr) {
    const b = await api("branches/" + encodeURIComponent(arg));
    if (!b) throw new Error("No pull request or branch named " + arg);
    console.log("\n" + arg + ": no pull request yet");
    await runs(b.commit.sha, "Branch head");
    await release(tagOf(arg), b.commit.sha);
    return;
  }

  const labels = pr.labels.map((l) => l.name);
  const state = pr.merged_at ? "merged " + ago(pr.merged_at) : pr.state === "closed" ? "closed, not merged" : pr.draft ? "open, draft" : "open";
  console.log("\n#" + pr.number + " " + pr.title);
  console.log("  " + state + " | branch " + pr.head.ref + " | labels: " + (labels.join(", ") || "none") + " | auto-merge " + (pr.auto_merge ? "on" : "off"));
  if (pr.state === "open") {
    const full = await api("pulls/" + pr.number);
    if (full.mergeable === false) console.log("  CONFLICTS with main: merge origin/main in, or Tests never run and auto-merge waits forever");
    if (labels.some((l) => /^test/.test(l)) && !pr.draft) console.log("  has a test label but isn't a draft: mark it draft so it waits for testing");
    else if (!pr.draft && !pr.auto_merge) console.log("  auto-merge is off; a finished non-draft PR should have it on");
  }
  console.log("  " + pr.html_url);
  await runs(pr.head.sha, "Head commit");
  const hasTest = await release(tagOf(pr.head.ref), pr.head.sha);
  if (!hasTest && labels.some((l) => /^test/.test(l))) console.log("\nTest build " + tagOf(pr.head.ref) + ": labelled, not published yet");
  if (pr.merged_at && pr.merge_commit_sha) {
    await runs(pr.merge_commit_sha, "On main after the merge");
    const v = (pr.title.match(/^Release (\d+\.\d+\.\d+)/) || [])[1];
    if (v && !(await release("app-v" + v))) console.log("\nRelease app-v" + v + ": not published yet");
  }
}

if (require.main === module) {
  viaProxy();
  main().then(() => process.exit(failed ? 1 : running ? 3 : 0), (e) => { console.error(e.message); process.exit(2); });
}
