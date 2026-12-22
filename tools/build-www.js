// Copies the app into www/, which is what Capacitor bundles into the APK.
//
//   node tools/build-www.js [outDir]
//
// The list of files is sw.js's ASSETS — the same list the browser's offline
// cache is built from — so there is one statement of what the app is made
// of, and a file missing from it is missing from both. Before copying, every
// local file index.html loads is checked against that list, and a miss fails
// the build rather than shipping an app that 404s on its own script.
//
// Also writes www/app-build.json: the version, the repo the build came from
// (so the app knows whose Releases to check for a newer APK) and the web
// copy's address (so a setup link made inside the app opens somewhere
// another device can reach). See src/platform.js for what reads it.
const fs = require("fs");
const path = require("path");
const { execSync } = require("child_process");

const ROOT = path.resolve(__dirname, "..");
const ARGS = process.argv.slice(2);
// --desktop: the copy src-tauri/ bundles for Windows and Linux (into
// www-desktop/, see tauri.conf.json).
const DESKTOP = ARGS.includes("--desktop");
const OUT = path.resolve(ROOT, ARGS.find((a) => !a.startsWith("--")) || (DESKTOP ? "www-desktop" : "www"));

function assetList(root = ROOT) {
  const sw = fs.readFileSync(path.join(root, "sw.js"), "utf8");
  const m = sw.match(/const ASSETS = \[([\s\S]*?)\];/);
  if (!m) throw new Error("sw.js has no ASSETS list");
  return [...m[1].matchAll(/"\.\/([^"]*)"/g)].map((x) => x[1]).filter(Boolean);
}

// Every same-origin file index.html pulls in by src= or href=.
function referencedByIndex(root = ROOT) {
  const html = fs.readFileSync(path.join(root, "index.html"), "utf8");
  const refs = new Set();
  for (const [, url] of html.matchAll(/\b(?:src|href)="([^"#]+)"/g)) {
    if (/^(?:[a-z]+:)?\/\//i.test(url) || /^(?:mailto|data|javascript):/i.test(url)) continue;
    refs.add(url.split("?")[0].replace(/^\.\//, ""));
  }
  return [...refs].filter(Boolean);
}

function appVersion(root = ROOT) {
  const m = fs.readFileSync(path.join(root, "src", "app.js"), "utf8").match(/const APP_VERSION = "([^"]+)"/);
  if (!m) throw new Error("src/app.js has no APP_VERSION");
  return m[1];
}

// owner/repo: from Actions when building there, else from the git remote.
// <meta name="keel-site"> in index.html, ending in "/", or null.
function siteMeta(root = ROOT) {
  const m = fs.readFileSync(path.join(root, "index.html"), "utf8").match(/<meta name="keel-site" content="(https:\/\/[^"]+)"/i);
  return m ? m[1].trim().replace(/\/?$/, "/") : null;
}

function repoSlug() {
  if (process.env.GITHUB_REPOSITORY) return process.env.GITHUB_REPOSITORY;
  try {
    const url = execSync("git remote get-url origin", { cwd: ROOT, stdio: ["ignore", "pipe", "ignore"] }).toString().trim();
    const m = url.replace(/\.git$/, "").match(/([^/:]+)\/([^/]+)$/);
    return m ? m[1] + "/" + m[2] : null;
  } catch (e) { return null; }
}

// The app's copy of index.html differs from the web's in two places, both
// about going edge to edge (0.178.0): viewport-fit=cover, which tells
// Android's WebView to draw under the status and gesture bars so the top
// bar's own colour fills them, and class="native" on <html>, so the padding
// that keeps content clear of those bars applies from the very first frame
// rather than after a script runs. Capacitor reads viewport-fit once, when
// the first frame shows, which is why it has to be in the file and not set
// afterwards. The web copy keeps neither: a browser has its own bars.
function appIndexHtml(html) {
  let out = html.replace(/<meta name="viewport" content="([^"]*)"/, (m, content) =>
    '<meta name="viewport" content="' + (/viewport-fit=/.test(content) ? content : content + ", viewport-fit=cover") + '"');
  out = out.replace(/<html(\s[^>]*)?>/, (m, attrs = "") =>
    /class=/.test(attrs) ? m.replace(/class="([^"]*)"/, (c, v) => 'class="' + (v + " native").trim() + '"') : "<html" + attrs + ' class="native">');
  if (!/viewport-fit=cover/.test(out) || !/<html[^>]*class="[^"]*\bnative\b/.test(out)) {
    throw new Error("couldn't mark index.html as the app's: no viewport meta or <html> tag where expected");
  }
  return out;
}

// The desktop copy (Tauri) keeps the web's index.html, which has no phone
// bars to draw under, with one change: Tauri's calls into the app shell go
// to its ipc: address (http://ipc.localhost on Windows), which the page's
// connect-src has to allow, or every call falls back to a slower route and
// logs a CSP error first.
function desktopIndexHtml(html) {
  const out = html.replace(/(connect-src [^;"]*)/, "$1 ipc: http://ipc.localhost");
  if (out === html) throw new Error("couldn't find connect-src in index.html's CSP for the desktop copy");
  return out;
}

// The desktop copy loads its scripts as one file (2026-12-22). On Windows
// every file the page asks for goes through the app shell one by one, and
// about seventy of them held the first screen back by most of a second and
// more. The plain <script defer src="src/…"> tags, in index.html's order,
// become one src/app.bundle.js where the first of them stood; a tag with
// anything more on it (errlog.js reads its data- attributes) stays as it
// is, and has to come before them so the order can't change. Each file runs
// in its own try, so one that throws stops only itself, as a separate
// script would; the error is thrown again where the error log hears it.
const BUNDLE = "src/app.bundle.js";
const PLAIN_DEFER = /<script defer src="(src\/[^"?]+\.js)(?:\?[^"]*)?"><\/script>\n?/g;
function desktopBundle(html, root = ROOT) {
  const tags = [...html.matchAll(PLAIN_DEFER)];
  if (!tags.length) throw new Error("index.html has no deferred scripts to bundle for the desktop copy");
  const first = tags[0].index;
  const after = html.slice(first).replace(PLAIN_DEFER, "");
  if (/<script\b/.test(after)) throw new Error("a script tag that isn't bundled comes after the bundled ones; the desktop copy would run them out of order");
  const files = tags.map((m) => m[1]);
  const js = files.map((f) => "// ---- " + f + "\ntry {\n" + fs.readFileSync(path.join(root, f), "utf8") +
    "\n} catch (e) { setTimeout(() => { throw e; }); }\n").join("");
  const version = (tags[0][0].match(/\?v=([^"]+)"/) || [])[1];
  const tag = '<script defer src="' + BUNDLE + (version ? "?v=" + version : "") + '"></script>\n';
  return { html: html.slice(0, first) + tag + after, js, files };
}

function build(out = OUT, root = ROOT, desktop = DESKTOP) {
  const assets = assetList(root);
  const missing = referencedByIndex(root).filter((f) => !assets.includes(f));
  if (missing.length) {
    throw new Error("index.html loads files sw.js's ASSETS doesn't list, so neither the offline cache " +
      "nor the app would have them: " + missing.join(", "));
  }
  fs.rmSync(out, { recursive: true, force: true });
  for (const rel of assets) {
    const from = path.join(root, rel);
    if (!fs.existsSync(from)) throw new Error("sw.js lists " + rel + ", which doesn't exist");
    const to = path.join(out, rel);
    fs.mkdirSync(path.dirname(to), { recursive: true });
    if (rel === "index.html") {
      const html = fs.readFileSync(from, "utf8");
      if (desktop) {
        const b = desktopBundle(desktopIndexHtml(html), root);
        fs.writeFileSync(to, b.html);
        fs.mkdirSync(path.join(out, "src"), { recursive: true });
        fs.writeFileSync(path.join(out, BUNDLE), b.js);
      } else fs.writeFileSync(to, appIndexHtml(html));
    }
    // What's merged since the last release, on top as "## [Unreleased]",
    // so a build of main says what it has beyond its version.
    else if (rel === "CHANGELOG.md") fs.writeFileSync(to, require("./release.js").withPending(root));
    else fs.copyFileSync(from, to);
  }
  const repo = repoSlug();
  const [owner, name] = repo ? repo.split("/") : [];
  const info = {
    version: appVersion(root),
    repo,
    // index.html's keel-site when it has one (a custom domain), else
    // GitHub Pages: the host is the owner lowercased, the path the repo as named.
    webUrl: siteMeta(root) || (repo ? "https://" + owner.toLowerCase() + ".github.io/" + name + "/" : null),
    builtAt: new Date().toISOString(),
    // Which branch and commit, so Settings → About → Test builds knows a
    // test build from the release (0.299.0).
    branch: process.env.GITHUB_REF_NAME || null,
    sha: process.env.GITHUB_SHA || null,
  };
  if (desktop) info.desktop = true;
  fs.writeFileSync(path.join(out, "app-build.json"), JSON.stringify(info, null, 2) + "\n");
  return { out, files: assets.length + 1, info };
}

if (require.main === module) {
  const r = build();
  console.log("www: " + r.files + " files → " + path.relative(ROOT, r.out) + " (" + r.info.version + ", " + (r.info.repo || "no repo") + ")");
}
module.exports = { build, siteMeta, assetList, referencedByIndex, appVersion, appIndexHtml, desktopIndexHtml, desktopBundle };
