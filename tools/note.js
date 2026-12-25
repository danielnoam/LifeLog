// keel: this branch's lines for the next release, in changes/<branch>.md (the
// file every non-release pull request writes instead of CHANGELOG.md):
//
//   node tools/note.js fixed "Translate's percent stops at 100%."
//   node tools/note.js added "..."   (added, changed, fixed, removed)
//   node tools/note.js               print the file and check it
//   add --branch <name> to write another branch's file
//
// Creates the file, puts each line under its heading in CHANGELOG's order,
// and checks it the way tools/release.js will read it.
const fs = require("fs");
const path = require("path");
const { execFileSync } = require("child_process");
const { mergeNotes } = require("./release");

const ROOT = path.resolve(__dirname, "..");
const SECTIONS = ["Added", "Changed", "Fixed", "Removed"];

const fileFor = (branch) => path.join(ROOT, "changes", branch.replace(/\//g, "-") + ".md");

// Adds "- line" under ### Section, keeping the sections in order.
function add(text, section, line) {
  const got = new Map(SECTIONS.map((s) => [s, []]));
  if (text.trim()) {
    const merged = mergeNotes([text]);
    let cur = null;
    for (const l of merged.split("\n")) {
      const h = l.match(/^### (.+)$/);
      if (h) cur = got.get(h[1]);
      else if (l.trim() && cur) {
        if (/^- /.test(l)) cur.push(l); else cur[cur.length - 1] += "\n" + l;
      }
    }
  }
  got.get(section).push("- " + line.replace(/^-\s*/, "").trim());
  return SECTIONS.filter((s) => got.get(s).length).map((s) => "### " + s + "\n" + got.get(s).join("\n") + "\n").join("\n");
}

function main() {
  const args = process.argv.slice(2);
  const bi = args.indexOf("--branch");
  const branch = bi >= 0 ? args.splice(bi, 2)[1] : execFileSync("git", ["rev-parse", "--abbrev-ref", "HEAD"], { cwd: ROOT, encoding: "utf8" }).trim();
  if (branch === "main" || branch === "HEAD") throw new Error("On " + branch + ": switch to the change's branch (fix/..., feature/...) first");
  if (/^release\//.test(branch)) throw new Error("A release branch has no note: tools/cut-release.js writes CHANGELOG.md");
  const file = fileFor(branch);
  const text = fs.existsSync(file) ? fs.readFileSync(file, "utf8") : "";

  if (!args.length) {
    if (!text) { console.log("No note yet: " + path.relative(ROOT, file)); return; }
    mergeNotes([text]);
    console.log(path.relative(ROOT, file) + " (reads fine)\n\n" + text.trimEnd());
    return;
  }
  const section = SECTIONS.find((s) => s.toLowerCase() === String(args[0]).toLowerCase());
  if (!section || !args[1]) throw new Error("usage: node tools/note.js added|changed|fixed|removed \"line\" [--branch <name>]");
  fs.writeFileSync(file, add(text, section, args.slice(1).join(" ")));
  console.log("Wrote " + path.relative(ROOT, file) + ":\n\n" + fs.readFileSync(file, "utf8").trimEnd());
}

if (require.main === module) {
  try { main(); } catch (e) { console.error(e.message); process.exit(1); }
}
module.exports = { add, fileFor };
