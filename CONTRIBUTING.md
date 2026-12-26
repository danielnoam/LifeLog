# Contributing to LifeLog

LifeLog is a personal log: what you did, what's next, what it cost. It is
plain HTML, CSS and JS with **no build step and no dependencies**, served as
static files (the web app on GitHub Pages) and wrapped by Capacitor as the
Android and iOS apps. This file is the rulebook for everyone who works on
it, people and Claude sessions alike. CLAUDE.md adds only what is specific
to Claude.

## Getting started

```sh
git clone https://github.com/danielnoam/LifeLog
cd LifeLog
node server.js                 # http://localhost:5173 (start.cmd on Windows)
node test/run-all.js           # the unit tests
node test/browser/run-all.js   # the browser suites (needs Playwright)
```

Nothing to install for the web app. `npm ci` is only needed for the native
builds (`tools/build-www.js`, Capacitor). Playwright isn't a dependency; see
`test/browser/README.md`.

## Read before you change anything

| File | What it holds |
|---|---|
| `README.md` | Every feature with pictures, and the setup. |
| [`ARCHITECTURE.md`](ARCHITECTURE.md) | The project layout (which file does what), how to run the tests, and how the README's screenshots are taken. |
| [`RULES.md`](RULES.md) | The rules that stop bugs and drift, shared by every app on keel: motion, components, nothing left behind, words, saving, state, timers, tests. |
| `DESIGN.md` | The design language: tokens, scales, motion, components, voice, accessibility, each rule marked Now or Target. |
| `bridge/README.md`, `bridge/DATA.md` | How other AIs read and change LifeLog, and every field of the data. |
| `DONE.md` | What the app does, by area, one line per feature with its version. |
| `DROPPED.md` | What was decided against, and why. |
| `CHANGELOG.md` | Every release, in user-facing words. |

Before proposing an idea, check DONE.md, DROPPED.md, the to-do list and the
open issues, so nothing shipped, planned or turned down comes back.

**The to-do list isn't in the repo.** Daniel keeps it in his own planning
space. To propose work or pick something up, open a GitHub issue first so
two people don't build the same thing.

## Decisions that are already made

Don't reopen these without talking to Daniel first.

- **No build step, no dependencies.** Vanilla JS/CSS/HTML; vendored code
  lives only in `src/vendor/` with its licence beside it. Reuse the helpers
  in `src/app.js` (`el`, `groupBy`, `countBy` and the rest).
- **The data is the user's.** It lives in their own GitHub data repo and on
  their devices. Nothing leaves the device unless they turned it on.
- **Icons are Lucide**, all from the one map in `src/icons.js`. No emoji in
  the UI.
- **The bridge's tools are added, never renamed or removed.** Telemachus
  (github.com/danielnoam/telemachus) and other AIs call them by name.

## Rules for every change

**Security and privacy, as far as it can go.** For every change ask what it
sends, to whom, and what a page, file or other site could do with it. Use
the least access (narrow tokens and scopes). Untrusted content stays
sandboxed. Any trade-off is stated plainly in the pull request.
A setting that is a key to someone's account (a token, an API key) goes
on `SECRET_FIELDS` in `src/storage.js`, the one list an export leaves out
and a restore puts back; `test/secrets.test.js` fails on one that isn't.

**Every language, every screen.** A change is done when it works in
English and Hebrew (right to left), at phone width (375px) and wide
(1280px), in the web app, the Windows app and the Android app, and in the
Android widgets when it changes what they show. iOS is built only when
Daniel asks, so it isn't checked by default. A feature that can't work
somewhere gets that platform's nearest equivalent.

Built for one platform on purpose is fine, but it is written down, never
left for someone to find: the PR description, the `changes/` line ("Android
only: ...", "Not in the web app: ...") and the feature's lines in
ARCHITECTURE.md or DESIGN.md say which platforms it was built for and that
the others never got it. A missing platform with no such line is a bug.
iOS-only work goes on the to-do list's iOS section (or an issue).

**Every outside service works in a browser too.** The phone and computer
apps reach other sites through native HTTP, so CORS never stops them; the
web app can't, and anything that site doesn't open to browsers has to go
through `proxy/worker.js`. A change that adds or changes a call to an
outside service checks it from a browser and, when it's refused, adds the
same route in three places: `proxy/worker.js`, `upstreamFor` in
`src/platform.js` and the computer app's allowed hosts in
`src-tauri/capabilities/default.json`. Keys come from the app on each
request; the worker never stores one. `test/proxy.test.js` runs the worker
and fails when it lacks a route the apps have; `test/desktop.test.js` does
the same for the allowed hosts. The worker redeploys itself when `main`
changes `proxy/`, so a route only works in a browser once its PR is merged.

**RULES.md holds for every change.** In LifeLog's terms:

- Edits merge over the record as it is now: a list's page keeps what it
  opened on (`sheetBase` in notes.js) and Save writes only what the page
  changed, since a reminder's Done, the widget, a sync or the bridge may
  have changed it meanwhile.
- Derived state has one function, called from every surface: a list's
  done (`Tasks.reopen`), holdings (`holdingOf`, `shortSale`). A fix in
  the app is checked in `src/widgets.js`, `bridge/tools.js`,
  `src/desktop.js` and Home in the same change.
- The shapes that have bitten: a repeating task (a tick moves its date,
  so it never stays done; count its `ticks`), an entry with no day or
  only a month, a list that is a task itself, a sale, a foreign amount.
  A stat or check gets a test for each that applies.
- One mechanism per job covers helpers too: `pad`, `isDay`, `isRealDay`,
  `localDay`, `today` and `addDays` come from `src/dates.js`. `test/dates.test.js`
  fails on a second copy, and the inline spellings may only go down.
- The desktop app polls every 30s, so a reminder check looks back at
  least that far (`LATE_ALERT_MIN`).
- `test/motion.test.js` and `test/waits.test.js` check what a test can.
  Fixed waits of a second or more may only go down: lower `MAX` there
  when you remove one, never raise it.
- Nothing is left behind: a change that stops using a style, a function
  or a helper passed from app.js removes it. `test/deadcode.test.js`
  fails on a class no markup or script names, a function nothing calls,
  and a helper a file takes without declaring or using it.

**A connection lives in its own file.** It hands `connections.js` one
object with `register(id, { comesIn, status, renderSettings, labels,
onOpen, onFocus })`: its "What comes in" block, the line under its row, its
screen, its settings' names for Restore settings, and its checks when the
app opens or comes back to the front. Don't spell a connection out in
`connections.js` or `settings.js`. Outside its file a new one still needs:
its markup and script tag in `index.html` (and `sw.js`'s `ASSETS`), its
settings key in `KNOWN_SETTINGS_KEYS` and `normalize` in `app.js`, any
token in `SECRET_FIELDS` (`storage.js`), its proxy route, and its bridge
tools. `test/connections.test.js` and `test/secrets.test.js` fail on the
two that would otherwise go wrong quietly.

**Speed.** Measure before and after anything that could make it slower.

**Design.** Follow DESIGN.md: colors are tokens, sizes come from the scales,
every animation has a reduced-motion answer, touch targets are 44px on
phones, and every theme (Default, Light, Nord, Dracula) is checked.

**Right to left works.** Styles use logical sides (`inset-inline-start`,
`padding-inline-end`, `text-align: start`), never left or right, unless JS
places the element by pixels; `test/rtl.test.js` lists those exceptions.
A swipe or arrow key that moves sideways goes through `rtlX()`. Text that
shows a number or a date formats it with the language's locale, never a
fixed `"en-US"`. See ARCHITECTURE.md, "Right to left".

**Every word has its Hebrew.** UI text goes through `i18n.t()` or
`i18n.tn()` (markup: `data-t`), with its Hebrew added to `src/lang/he.js`
in the same change, gender-neutral (nouns and infinitives, no "you"
verbs). `test/i18n.test.js` checks it, and fails on text set straight
from an English literal (`toast("...")`, `.textContent = "..."`); a line
that stays English on purpose says `// en-only: <why>`. Stored data and
the bridge stay English.

**Ask first for big things.** A new look, a reworked screen or a big change
is shown or explained to Daniel (a mockup, a screenshot, a short write-up)
and waits for his OK before it's built. Don't stack extra changes on top of
what was asked without saying so first.

**The AI bridge stays complete.** `bridge/` runs the app's own `src/` code,
so most changes reach it on their own, but not all:

- Any change to the data (a new or renamed field, collection or category
  kind, a sanitizer rule, how spending, recurring charges or streaks are
  counted) updates `bridge/DATA.md` in the same change, and
  `bridge/tools.js` when an AI should be able to read or set it.
  `test/bridge.test.js` fails on a sanitizer field DATA.md doesn't describe.
- Every feature that adds, changes or shows something (data, a stat, an
  insight, a list the app draws) gets bridge tools in the same release.
  Changes go through `change()`/`commit()` so they show in History tagged
  with the AI and can be undone.

**Credits.** Any new library or data service gets a credit in Settings →
About.

**Don't bump the version on a feature branch.** A pull request can get a
test build (see below), and the release installs back over it only while
the two have the same version code. The release PR is the one that bumps
`APP_VERSION`, with `node tools/release.js`. A test build is built with
the latest release's version (`tools/match-release.js`), so a branch that
hasn't merged a release still installs, and a minor release builds the open
ones again.

**"Add to TODO" means plan it, not build it.** It goes on the to-do list
with a short plan of how it would be built, so someone else can pick it up.

## Keeping the notes files right

- **Shipped work** becomes a note in `changes/` (see below) and a line in
  DONE.md under its area. A "no" becomes an entry in DROPPED.md with the
  reason. Take it off the to-do list (or close its issue) at the same time.
- **Why** goes in the commit message and the pull request description,
  where `git blame` finds it. Something that broke and could break again
  gets a comment at the spot in the code.
- **README.md describes the app as it is.** A change that adds, removes or
  renames a feature, a tab or a setup step updates it (a new or renamed
  file updates ARCHITECTURE.md's layout instead), in a few
  lines, with the contents list kept matching the sections. A visible
  change re-takes the shots of the sections it touches with
  `node tools/readme-shots.js <name>` (made-up demo data only); a new
  feature gets its own section with a desktop and a phone shot, added to
  `SHOTS`. Look at every shot before committing, and only re-take what
  changed.

## Versions and releases

**A merge is not a release unless it bumps the version.** Two kinds of pull
request land on `main`:

- **A PR that bumps the version** is a release: when it merges, the Android
  workflow publishes `app-v<version>` with the APK, the desktop workflow
  attaches the Windows app, and every updater offers it. The IPA and
  the Linux files come only when Daniel asks for them (below). Only Daniel decides when to release
  (2026-11-03): he cuts one himself or asks for it.
- **A PR that doesn't** just lands. Its lines go in its own file,
  `changes/<branch>.md` (`feature/more-sites` → `feature-more-sites.md`;
  `node tools/note.js added "..."` writes it),
  never in CHANGELOG.md, so two branches never clash there. It ships with
  the next release. This is the default for every change, Daniel's own
  asks included.

**To release what has gathered:** `node tools/cut-release.js minor` (or
`patch`) picks the next free number and does the rest of this; or on an
up-to-date branch run
`node tools/release.js 0.300.0` (new feature: minor; fix or tweak: patch;
a saved-data change old versions can't read, `DATA_FORMAT` in
`src/merge.js`, which stops their sync until they update: major, and always above the latest release, since the
updater ignores lower numbers). It bumps the three version places, folds
every `changes/*.md` note into one `## [0.300.0] - date` entry in
CHANGELOG.md and deletes the notes. Look at the diff, commit it as
"Release 0.300.0", open the PR and turn on auto-merge, so it merges
itself when Tests go green. A release for a single
change can write its note and run the tool in the same PR.

**The three places,** so a bump by hand is the same as the tool's:

1. `APP_VERSION` in `src/app.js`, shown in Settings → About.
2. The `?v=x.y.z` on every `<script>` and `<link rel="stylesheet">` in
   `index.html`, so browsers fetch the changed files.
3. `CACHE` in `sw.js` (`lifelog-vN` → `vN+1`), so the old offline cache is
   dropped. A file added to or removed from `src/` also goes in or out of
   `sw.js`'s `ASSETS`, which is the list that goes into the apps; the
   build fails if `index.html` loads a file it lacks.

Notes and CHANGELOG.md entries use `### Added` / `Changed` / `Fixed` /
`Removed`, in user-facing words; the release workflow copies the entry into
the GitHub release notes. Only a release PR edits CHANGELOG.md.
`test/release.test.js` checks that the newest entry is `APP_VERSION`, that
every `?v=` matches it, and that every note in `changes/` uses those
headings.

**How a change gets in:** `main` takes only pull requests. Push a branch
(`fix/<what>`, `feature/<what>` or `docs/<what>`), open a PR, and merge it
when the **Tests** check is green (`.github/workflows/tests.yml` runs the
unit tests on every PR, and the browser suites the PR's files need, in
eight shards side by side). Which suites a file needs is in
`test/browser/areas.json`: a shared file such as `src/app.js`,
`src/styles.css` or `index.html`, or any file the map doesn't know, runs
every suite; a feature file runs its area's suites plus a short list that
always runs; Markdown, the bridge and unit tests run none. A new suite or
`src/` file goes into that map (`test/browseraffected.test.js` fails until
it does). A merge to `main` and every release run every suite before
anything deploys, so the smaller set never ships on its own. No review is required: anyone with
write access merges on green. Turn on auto-merge as soon as the work is
done (`gh pr merge <n> --auto --squash`, or the PR's "Enable auto-merge"
button) so nobody waits for the run. `.github/workflows/auto-merge.yml`
turns it on by itself for Daniel's PRs when they open or leave draft, so
a PR that isn't finished yet is opened as a draft. It merges through the
`AUTOMERGE_TOKEN` secret, not `GITHUB_TOKEN`: a merge made with
`GITHUB_TOKEN` starts no other workflows, so `pages.yml` and the release
builds would never run. Daniel decides who has write access. If
`main` moved, merge it into the branch rather than rebasing. Never
force-push `main`.

**What a merge does:**

- A merge to **`main`** deploys the web app (`pages.yml`, once the tests
  pass), version bump or not.
- **What builds by default (2026-11-04):** the web app, the APK and the
  Windows app, nothing else unless Daniel asks. (`android.yml` and the
  others say when; how is in keel's `keel-*.yml`, and LifeLog's own steps
  in `keel.config.json`.) `android.yml` and
  `desktop.yml` (Windows) build every push to `main` (2026-11-18, which
  replaced 2026-11-08's web-only merges): a new `APP_VERSION` is a
  release, and every merge is the **unreleased** channel's next build.
  Run either by hand on a branch to build it. `ios.yml` builds
  only when run by hand (Actions → iOS app → Run workflow), and Linux only
  when `desktop.yml` is run by hand with **Linux too** ticked; on `main`
  either attaches to the current version's release. Pushes that only
  touch `**.md`, `test/**`, `.claude/**`, `docs/**` or
  `tools/readme-shots.js` don't run them.
- On `main`, when `APP_VERSION` has no release yet and the signing secrets
  are set, the Android workflow publishes the release `app-v<version>` with
  `LifeLog.apk`, and the desktop workflow attaches `LifeLog-portable.zip`
  (the portable app people download), `LifeLog.exe` (what the portable
  app's own updater downloads) and `LifeLog-setup.exe` (kept only as the
  update that moves copies the old installer put on a PC to the portable
  updater), and `latest.json` for the desktop updater when its key is set.
- The app's built-in updater reads the repo's latest release (the repo is
  public for this reason) and offers any version **higher** than its own.
- **Unreleased builds (2026-11-18).** Each build of `main` also leaves
  the artifact `unreleased-android` / `unreleased-windows` (the file and a
  note, keel's `tools/unreleased.js`). `pages.yml` puts the newest of each
  under the site's `unreleased/` with `build.json`, on every deploy and
  again when a build of `main` finishes. They're never on the Releases
  page: only Settings → About → **Unreleased builds** (Android and
  Windows, per device) offers them, on the same update bar. Hidden, not
  private: the repo is public and the address can be guessed. They keep
  the last release's version, so the APK installs over the release and
  the next release installs over it. On Windows (2026-11-24) the app
  updates itself from it like a release: `desktop.yml` also leaves the
  signed `LifeLog.exe` as `unreleased-windows-exe`, and `pages.yml`
  (`tools/unreleased-update.js`) serves it with an `unreleased/latest.json`
  that `src-tauri/src/portable.rs` reads, taking any version since the
  page only offers a different commit. Without that file (no signing key,
  expired artifact) the bar opens the zip in the browser instead.

**Test builds.** A pull request labelled `test` gets an APK and the
Windows app, `test-android` or `test-desktop` just one (sooner);
`test-ios` (an IPA) and `test-linux` (Windows plus Linux) only when asked. Adding the label builds the
branch (`.github/workflows/test-builds.yml`) and every push after that
rebuilds it, onto the pre-release `test-<branch>` (`tools/test-build.sh`).
Taking the label off, closing the PR or deleting the branch removes it. A
branch without a test label doesn't build on a push; running a workflow
by hand on it (Actions → Run workflow) builds it as that run's artifact
only, with no pre-release and, for the APK, a throwaway key. A pre-release is never
the latest release, so the updater never offers it; Settings → About →
Test builds lists them. There, Android installs one through the updater's
own download, an iPhone opens its release page, and a browser on the web
app opens it in place (`sw.js` serves that commit's files from
raw.githubusercontent.com until Back to the release). It's signed with the release key, so it installs over the
app you have and keeps your data. **It also syncs with your real data**:
a test build that writes something wrong is taken back with Settings →
History → Undo. A PR from a fork runs the tests too, but without the repo's
secrets, so it can't sign or publish anything.

**Before a release:** `node --check` every edited `.js`, run
`node test/run-all.js` and the browser suites that cover the change, then
run `node server.js` and check at phone width (375px) and desktop width
(~1280px) with zero console errors. Some things can only be checked on a
phone (native HTTP, widgets, notifications, the share sheet): say so when a
change touches them and wasn't run on one. After merging, check that the
workflow runs went green.

**Two releases at once.** If someone else released while your release PR
was open, their number is taken: merge `main` in, run `tools/release.js`
again with the next free number, and push.

## Signing and secrets

The Android release key is in the repo secrets `ANDROID_KEYSTORE_B64` and
`ANDROID_KEYSTORE_PASSWORD`, alias `lifelog`. Every APK must be signed with
it to install over the last one. It signs `main` and labelled test builds
only; any other build gets a throwaway key. Never commit a key, token or
password; never print one in a workflow log.
