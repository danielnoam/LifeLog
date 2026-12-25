// Storage layer for LifeLog.
// Data is written to every CONNECTED target on each save, with this device's
// own copy (IndexedDB) always underneath as an offline fallback. Targets:
//   - GitHub : lifelog.json in a private repo via the Contents API — the live
//              sync source (works on phones; every save is a commit = history).
//   - Local file : a user-chosen .json via the File System Access API, kept as
//              an on-disk backup that mirrors every save.
// On load, GitHub wins when connected (source of truth); the local file is
// freshened from it so the backup never goes stale. With neither connected,
// it's browser-only (that copy), seeded from ./lifelog.json.
(function () {
  const i18n = (typeof window === "object" && window.i18n) || require("./language.js");
  const { localDay } = (typeof window === "object" && window.LifeLogDates) || require("./dates.js");
  const CACHE_KEY = "lifelog-cache-v1";
  const GH_KEY = "lifelog-github-v1";        // { owner, repo, path, branch, token, sha }
  const SYNC_BASE_KEY = "lifelog-sync-base-v1";
  const IDB_NAME = "lifelog";
  const IDB_STORE = "handles";
  const HANDLE_KEY = "dataFile";
  const IDB_HISTORY_STORE = "history";
  const IDB_BOARDS_HISTORY = "boardsHistory"; // boards.json's own saves (0.194.0)
  // travel.json's (0.241.0). Travel left LifeLog (2026-11); the store stays
  // so a device that kept trips can still have them wiped (forgetDevice).
  const IDB_TRAVEL_HISTORY = "travelHistory";
  const IDB_INVEST_HISTORY = "investHistory"; // investments.json's
  const BOARDS_HISTORY_CAP = 30;
  const HISTORY_CAP = 40;
  // What erasing this device leaves (eraseDevice): the look, not the data.
  // The language is kept too; its key is lifelog.lang, outside the sweep.
  const ERASE_KEEPS = ["lifelog-visual-settings-v1", "lifelog-desktop-prefs-v1"]; // a rollback aid, not a full audit log — oldest entries beyond this are pruned

  const fsSupported = "showSaveFilePicker" in window;

  // ---- tiny IndexedDB helpers (persist the FileSystemFileHandle, and the
  // local-first history log) ----
  // One connection, kept: this device's copy is written on every edit
  // (0.268.0), and opening the database each time put a round-trip in front
  // of each write.
  let dbOpen = null;
  function idb() {
    if (dbOpen) return dbOpen;
    return (dbOpen = new Promise((resolve, reject) => {
      const req = indexedDB.open(IDB_NAME, 5);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(IDB_STORE)) db.createObjectStore(IDB_STORE);
        if (!db.objectStoreNames.contains(IDB_HISTORY_STORE)) db.createObjectStore(IDB_HISTORY_STORE, { keyPath: "id" });
        if (!db.objectStoreNames.contains(IDB_BOARDS_HISTORY)) db.createObjectStore(IDB_BOARDS_HISTORY, { keyPath: "id" });
        if (!db.objectStoreNames.contains(IDB_TRAVEL_HISTORY)) db.createObjectStore(IDB_TRAVEL_HISTORY, { keyPath: "id" });
        if (!db.objectStoreNames.contains(IDB_INVEST_HISTORY)) db.createObjectStore(IDB_INVEST_HISTORY, { keyPath: "id" });
      };
      req.onsuccess = () => {
        // A newer build in another tab may need to upgrade the database; let
        // it, rather than holding it at this version until this tab closes.
        const db = req.result;
        db.onversionchange = () => { db.close(); dbOpen = null; };
        db.onclose = () => { dbOpen = null; };
        resolve(db);
      };
      req.onerror = () => { dbOpen = null; reject(req.error); };
    }));
  }
  async function idbGet(key) {
    const db = await idb();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(IDB_STORE, "readonly");
      const r = tx.objectStore(IDB_STORE).get(key);
      r.onsuccess = () => resolve(r.result);
      r.onerror = () => reject(r.error);
    });
  }
  // Set once this device is erased (eraseDevice): from then until the reload
  // nothing is written back, so a save already on its way, or the one the
  // page makes as it goes, can't put the data back.
  let sealed = false;
  async function idbSet(key, val) {
    if (sealed) return;
    const db = await idb();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(IDB_STORE, "readwrite");
      tx.objectStore(IDB_STORE).put(val, key);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  }
  async function idbDel(key) {
    const db = await idb();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(IDB_STORE, "readwrite");
      tx.objectStore(IDB_STORE).delete(key);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  }
  async function idbAddHistory(entry, store = IDB_HISTORY_STORE) {
    if (sealed) return;
    const db = await idb();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(store, "readwrite");
      tx.objectStore(store).put(entry);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  }
  // Every store emptied: the copies, the sync bases, the file handles and
  // every past save this device kept (History restores from those).
  async function idbClearAll() {
    const db = await idb();
    const names = [...db.objectStoreNames];
    if (!names.length) return;
    return new Promise((resolve, reject) => {
      const tx = db.transaction(names, "readwrite");
      for (const n of names) tx.objectStore(n).clear();
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  }
  async function idbGetAllHistory(store = IDB_HISTORY_STORE) {
    const db = await idb();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(store, "readonly");
      const r = tx.objectStore(store).getAll();
      r.onsuccess = () => resolve(r.result || []);
      r.onerror = () => reject(r.error);
    });
  }
  // Keeps the newest `cap` entries of a history store. It reads keys only:
  // every entry holds a whole copy of the data, and loading all of them back
  // on each save just to count them froze the page for most of a second once
  // the log grew. An id is "h" + the save time in base 36 (historyId), so
  // the time comes back out of the key; one in any other shape counts as
  // oldest.
  const historyTime = (id) => /^h[0-9a-z]{8}/.test(id) ? parseInt(id.slice(1, 9), 36) : 0;
  async function idbPruneHistory(store, cap) {
    if (sealed) return;
    const db = await idb();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(store, "readwrite");
      const os = tx.objectStore(store);
      const r = os.getAllKeys();
      r.onsuccess = () => {
        const keys = r.result || [];
        if (keys.length <= cap) return;
        keys.sort((a, b) => historyTime(String(a)) - historyTime(String(b)) || String(a).localeCompare(String(b)));
        for (const k of keys.slice(0, keys.length - cap)) os.delete(k);
      };
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  }
  async function idbDeleteHistory(id, store = IDB_HISTORY_STORE) {
    const db = await idb();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(store, "readwrite");
      tx.objectStore(store).delete(id);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  }

  // ---- local-first version history ----
  // Independent of GitHub: every successful save is recorded here too, with
  // a full snapshot and a human-readable diff summary, so restoring recent
  // history works offline and for Browser-only/local-file-only setups that
  // have no GitHub commit log to fall back on at all.
  let lastSavedSnapshot = null; // for diffing into history summaries — a plain in-memory copy, not synced
  function historyId() { return "h" + Date.now().toString(36) + Math.random().toString(36).slice(2, 8); }
  async function recordHistory(data, summary) {
    try {
      await idbAddHistory({ id: historyId(), savedAt: new Date().toISOString(), summary: summary || "Saved", snapshot: data });
      await idbPruneHistory(IDB_HISTORY_STORE, HISTORY_CAP);
    } catch (e) { /* history is a convenience — never block a save on it failing */ }
  }

  // ---- sync base (merge ancestor) ----
  // The last data confirmed to match GitHub — the "we both had this" point a
  // three-way merge diffs local/remote against, so it can tell an intentional
  // deletion apart from an item the other side just hasn't seen yet. Set only
  // when GitHub is actually reached (never on an offline/cache-only save,
  // which would otherwise make the base drift ahead of what's really synced
  // and cause unsynced local edits to look "unchanged" and get discarded).
  // Local-only, never synced itself — a merge ancestor is inherently
  // per-device bookkeeping, not shared data.
  function _setSyncBase(data) {
    keepCopy(BASE_COPY, JSON.stringify(data));
    if (window.LifeLogMerge) { baseIds = window.LifeLogMerge.itemIds(data); baseIdsOf = copies[BASE_COPY]; }
  }
  function _getSyncBase() {
    try { return copies[BASE_COPY] ? JSON.parse(copies[BASE_COPY]) : null; }
    catch (e) { return null; }
  }

  // ---- what a sync checks before it believes this device (2026-12) ----
  // From Waypage, on keel's syncguard.js. A copy of the log that lost much of
  // its data here (a bad read, a bug) looks to the merge like that much
  // deleted, and one sync would delete it everywhere. So when a big share of
  // what was last synced is missing here and GitHub still has it, nothing is
  // merged or sent until you say which it is (app.js's askMissing). And data
  // a newer format wrote is neither merged nor written over: an older merge
  // drops what it doesn't know. Both throw, and stand as githubError.
  // The base's ids are kept beside it, so a save doesn't parse the whole file.
  let baseIds = [], baseIdsOf = null;
  let allowGone = 0; // how many you said may go, until a save lands
  function syncedIds() {
    if (baseIdsOf !== copies[BASE_COPY]) {
      baseIds = window.LifeLogMerge.itemIds(_getSyncBase());
      baseIdsOf = copies[BASE_COPY];
    }
    return baseIds;
  }
  function guardFormat(remote) {
    if (window.LifeLogMerge && remote) window.Keel.syncguard.guardFormat(remote.version, window.LifeLogMerge.DATA_FORMAT, remote.appVersion);
  }
  function guardMissing(local, remote) {
    if (!window.LifeLogMerge) return;
    const M = window.LifeLogMerge;
    window.Keel.syncguard.guardMissing({ base: syncedIds(), here: M.itemIds(local), there: remote ? M.itemIds(remote) : null, allow: allowGone });
  }
  const isGuard = (e) => !!e && (e.kind === "missing" || e.kind === "tooold");

  // ---- this device's copy and the sync base, in IndexedDB (0.268.0) ----
  // Each is a whole lifelog.json, and an origin's localStorage holds about
  // 5M characters, so the two of them filled it once the file passed 1MB,
  // and every write after that failed without a word. They live in
  // IndexedDB now, as JSON text, with a copy in memory so reading either one
  // never waits. A copy still in localStorage (an older build's, or a test
  // seeding one) is the newer of the two and wins, and moves across: it
  // leaves localStorage once IndexedDB has it. If IndexedDB can't be opened
  // at all, they stay in localStorage, as before.
  const CACHE_COPY = "cache", BASE_COPY = "syncBase";
  const LS_KEY = { [CACHE_COPY]: CACHE_KEY, [BASE_COPY]: SYNC_BASE_KEY };
  const copies = { [CACHE_COPY]: null, [BASE_COPY]: null };
  let copiesIn = "idb", copiesReady = null;
  const keptSince = {}; // written while the copies were still loading: newer than either
  const lsGet = (k) => { try { return localStorage.getItem(k); } catch (e) { return null; } };
  function loadCopies() {
    return copiesReady || (copiesReady = (async () => {
      const ls = { [CACHE_COPY]: lsGet(CACHE_KEY), [BASE_COPY]: lsGet(SYNC_BASE_KEY) };
      let held;
      try { held = { [CACHE_COPY]: await idbGet(CACHE_COPY), [BASE_COPY]: await idbGet(BASE_COPY) }; }
      catch (e) { copiesIn = "localStorage"; }
      for (const k of [CACHE_COPY, BASE_COPY]) {
        if (keptSince[k]) continue;
        copies[k] = ls[k] != null ? ls[k] : (held && typeof held[k] === "string" ? held[k] : null);
        if (held && ls[k] != null) writeCopy(k);
      }
    })());
  }
  // Writes queue per copy and only the latest is written, so a burst of
  // edits is one write and an older one can never land after a newer one.
  const writing = {}, dirtyCopy = {};
  // null forgets it.
  function keepCopy(k, raw) {
    if (sealed) return;
    copies[k] = raw;
    keptSince[k] = true;
    if (copiesIn === "localStorage") { lsKeep(k); return; }
    writeCopy(k);
  }
  async function writeCopy(k) {
    dirtyCopy[k] = true;
    if (writing[k]) return writing[k];
    writing[k] = (async () => {
      try {
        while (dirtyCopy[k]) {
          dirtyCopy[k] = false;
          const raw = copies[k];
          try {
            if (raw == null) await idbDel(k); else await idbSet(k, raw);
            try { localStorage.removeItem(LS_KEY[k]); } catch (e) {}
          } catch (e) { lsKeep(k, e); }
        }
      } finally { writing[k] = null; }
    })();
    return writing[k];
  }
  // The fallback, and the one place a lost copy is said out loud: in the
  // error log under Settings → About.
  function lsKeep(k, why) {
    try { if (copies[k] == null) localStorage.removeItem(LS_KEY[k]); else localStorage.setItem(LS_KEY[k], copies[k]); }
    catch (e) {
      if (window.Keel && window.Keel.errlog) window.Keel.errlog.record("This device couldn't keep its " + (k === CACHE_COPY ? "copy of your data" : "sync base")
        + " (" + ((why || e).message || why || e) + ")", (why || e).stack);
    }
  }

  // ---- local-file backend state ----
  let handle = null;        // current FileSystemFileHandle
  let needsReconnect = false;

  async function readHandle(h) {
    const file = await h.getFile();
    const text = await file.text();
    return JSON.parse(text);
  }
  async function writeHandle(h, data) {
    const w = await h.createWritable();
    await w.write(JSON.stringify(data, null, 2));
    await w.close();
  }
  // Load the saved file handle into memory (if any) and note whether it still
  // has permission. Safe to call repeatedly.
  async function ensureHandleLoaded() {
    if (!fsSupported || handle) return;
    try {
      const saved = await idbGet(HANDLE_KEY);
      if (saved) {
        handle = saved;
        const perm = await handle.queryPermission({ mode: "readwrite" });
        needsReconnect = perm !== "granted";
      }
    } catch (e) { /* ignore */ }
  }
  // Best-effort write to the local backup file; never throws. The phone
  // backup rides along: every moment the file is freshened, so is it.
  async function backupToFile(data) {
    backupToPhone(data, "lifelog.json");
    if (!handle || needsReconnect) return false;
    try { await writeHandle(handle, data); return true; }
    catch (e) { needsReconnect = true; return false; }
  }

  // ---- the phone backup (0.215.0, the Android app only) ----
  // A copy in the phone's shared Documents/LifeLog, which the Files app and a
  // PC over USB can see, and which outlives clearing the app's data or
  // uninstalling it — the cases where the cache is gone and a GitHub token
  // may be too. lifelog.json (and boards.json) are the latest save; daily/
  // keeps one copy per day, the day's last, for DAILY_KEEP days, to go back
  // to. Opt-in: turning it on is also what asks Android 9 and earlier for
  // storage (see tools/android-manifest.js). Writes are serialised, so a
  // burst of saves can't interleave two copies of one file.
  const PHONE_KEY = "lifelog-phone-backup-v1"; // { on, last, error }
  // On iOS, Documents is already the app's own folder, which the Files app
  // shows as On My iPhone → LifeLog (tools/ios-project.js); a LifeLog folder
  // inside it would only be a second one. Android's is the shared Documents.
  const phoneIos = () => !!(window.LifeLogPlatform && window.LifeLogPlatform.ios);
  const phonePath = (p) => (phoneIos() ? p : "LifeLog/" + p);
  const DAILY_KEEP = 14;
  const phoneFs = () => (window.LifeLogPlatform && window.LifeLogPlatform.plugin("Filesystem")) || null;
  function phoneCfg() {
    try { return JSON.parse(localStorage.getItem(PHONE_KEY)) || {}; } catch (e) { return {}; }
  }
  function setPhoneCfg(patch) {
    const next = { ...phoneCfg(), ...patch };
    try { localStorage.setItem(PHONE_KEY, JSON.stringify(next)); } catch (e) { /* full */ }
    return next;
  }
  let phoneQueue = Promise.resolve();
  function backupToPhone(doc, name) {
    const FS = phoneFs();
    if (!FS || !phoneCfg().on || !doc) return phoneQueue;
    phoneQueue = phoneQueue.then(() => writePhone(FS, doc, name)).catch(() => {});
    return phoneQueue;
  }
  async function writePhone(FS, doc, name) {
    const write = (path, text) => FS.writeFile({ path: phonePath(path), data: text, directory: "DOCUMENTS", encoding: "utf8", recursive: true });
    try {
      const text = JSON.stringify(name === "lifelog.json" ? withoutSecrets(doc) : doc, null, 2);
      await write(name, text);
      if (name === "lifelog.json") {
        await write("daily/lifelog-" + localDay() + ".json", text);
        await prunePhoneDaily(FS);
      }
      setPhoneCfg({ last: new Date().toISOString(), error: null });
    } catch (e) {
      setPhoneCfg({ error: String((e && e.message) || e).slice(0, 160) });
    }
  }
  async function prunePhoneDaily(FS) {
    const { files } = await FS.readdir({ path: phonePath("daily"), directory: "DOCUMENTS" });
    const days = (files || []).map((f) => (typeof f === "string" ? f : f.name))
      .filter((n) => /^lifelog-\d{4}-\d{2}-\d{2}\.json$/.test(n)).sort();
    for (const n of days.slice(0, Math.max(0, days.length - DAILY_KEEP))) {
      await FS.deleteFile({ path: phonePath("daily/" + n), directory: "DOCUMENTS" });
    }
  }

  // ---- GitHub backend ----
  let imagesError = null;
  let gh = loadGhCfg();      // { owner, repo, path, branch, token, sha } | null
  let githubError = null;
  // Whether the last load() actually got an answer out of GitHub. Not the
  // same question as "did GitHub's copy win" — a repo with no data file yet
  // answers 404, which is an answer — and the two were being conflated,
  // warning people they were offline while the status line went green.
  let githubReadOk = false;

  function loadGhCfg() {
    try { return JSON.parse(localStorage.getItem(GH_KEY)) || null; } catch (e) { return null; }
  }
  function saveGhCfg() { localStorage.setItem(GH_KEY, JSON.stringify(gh)); }

  // The GitHub calls themselves come from keel (src/keel/github.js),
  // shared with Waypage; what goes in the repo and how saves merge stay here.
  const ghc = () => window.Keel.github.client(() => gh);
  // URL-safe base64 for the device-setup link (carries the connection config)
  function b64urlDecode(s) {
    s = s.replace(/-/g, "+").replace(/_/g, "/");
    while (s.length % 4) s += "=";
    return decodeURIComponent(escape(atob(s)));
  }

  // Every GitHub failure carries a kind, because the status line has to say
  // something true about it. Until 0.173.1 there were two stories: a 401/403
  // was "GitHub rejected your token", and anything else was "will sync when
  // online". Neither is true of a rate limit (a 403 that fixes itself in a
  // minute), and the second is not true of anything except being offline — a
  // data file that had grown past 1MB failed every read, said "offline" to
  // someone who was online, and never recovered.
  // (keel's github.js now gives each error its kind: offline, auth,
  // ratelimit, server or other.)

  // What went wrong, in terms the status line can act on. A fetch that never
  // reached GitHub has kind "offline" (keel); a TypeError from anywhere
  // else is read the same way.
  function describeGhError(e) {
    if (!e) return null;
    if (e.kind === "missing") return { kind: e.kind, detail: i18n.t("{n} synced items are missing on this device", { n: e.ids.length }), n: e.ids.length };
    if (e.kind === "tooold") return { kind: e.kind, detail: i18n.t("your data needs a newer LifeLog"), app: e.app };
    if (e.kind) return { kind: e.kind, detail: e.detail || "" };
    if (e instanceof TypeError || (typeof navigator !== "undefined" && navigator.onLine === false)) {
      return { kind: "offline", detail: "" };
    }
    if (e instanceof SyntaxError) return { kind: "other", detail: i18n.t("GitHub sent back something that isn't your data") };
    return { kind: "other", detail: String(e.message || e).slice(0, 160) };
  }

  // "classic" (ghp_…, every repo the account can see) or "fine" (github_pat_…,
  // the repos it was given). Anything else is unknown: an old-format token
  // or a server-to-server one.
  function tokenKind(token) {
    if (/^ghp_/.test(token || "")) return "classic";
    if (/^github_pat_/.test(token || "")) return "fine";
    return "unknown";
  }

  // Every field in settings that is a key to someone's account, as the path
  // to it; "*" is every field of that object. This one list is what leaves
  // out of an export and what a restore puts back, so a new connection adds
  // its line here and nowhere else. test/secrets.test.js fails on a setting
  // that looks like a key and isn't listed.
  const SECRET_FIELDS = [
    ["mediaKeys", "*"],
    ["steam", "apiKey"],
    ["anilist", "token"],
    ["stremio", "authKey"],
    ["stremio", "upNext", "key"],
    ["waypage", "token"],
    ["trello", "token"],
  ];
  const isObj = (v) => !!v && typeof v === "object";
  // settings with one path rewritten by fn(value, key), copying each level
  // it passes through and leaving `settings` itself alone. Nothing changes
  // where the path isn't there, except the last object of a two-step path
  // when `make` is set (a restore brings back a connection the backup lacks).
  function mapSecret(settings, path, fn, make) {
    const [head, ...rest] = path;
    if (!rest.length) {
      if (head !== "*") return { ...settings, [head]: fn(settings[head], head) };
      return Object.fromEntries(Object.keys(settings).map((k) => [k, fn(settings[k], k)]));
    }
    if (!isObj(settings[head])) {
      if (!make || rest.length > 1) return settings;
      return { ...settings, [head]: mapSecret({}, rest, fn, make) };
    }
    return { ...settings, [head]: mapSecret(settings[head], rest, fn, false) };
  }
  const secretAt = (settings, path) => path.reduce((o, k) => (isObj(o) ? o[k] : undefined), settings);

  // The same document with the API keys blanked, for copies that leave the
  // app's own storage: the Export JSON and the phone's Documents folder.
  // Sync and the local-file target keep them; they are live sources, and a
  // reload from either would otherwise lose the keys. Import never reads
  // settings, so a blanked export can't clear the keys on the way back in.
  function withoutSecrets(doc) {
    if (!doc || !doc.settings) return doc;
    let settings = doc.settings;
    for (const path of SECRET_FIELDS) settings = mapSecret(settings, path, () => "", false);
    return { ...doc, settings };
  }

  // The other way round, for a restore from a backup: the backup's
  // document with this device's keys put back where it has them blank.
  function withSecretsFrom(doc, from) {
    if (!doc || !doc.settings || !from || !from.settings) return doc;
    let settings = doc.settings;
    for (const path of SECRET_FIELDS) {
      const group = path.slice(0, -1), last = path[path.length - 1];
      const theirs = secretAt(from.settings, group);
      if (!isObj(theirs)) continue;
      for (const key of last === "*" ? Object.keys(theirs) : [last]) {
        settings = mapSecret(settings, [...group, key], (mine) => mine || theirs[key] || "", true);
      }
    }
    return { ...doc, settings };
  }

  // The login the token belongs to (so the user only has to supply a token).
  async function ghWhoAmI() {
    return ghc().me();
  }

  // Make sure the data repo exists; create it (private) if missing.
  // Returns the branch to use (the new repo's default branch when we create it).
  async function ghEnsureRepo() {
    const info = await ghc().repoInfo();
    if (info) {
      // The log, its finances and the API keys in settings go into this
      // repo in plain JSON on every save; a public one would publish them.
      // Only a new repo was ever checked (created private, below), so a
      // repo pointed at through Advanced, or one flipped public later, went
      // unnoticed (0.259.2).
      tookSize(info, false); // saved with the rest once connecting succeeds
      if (info && info.private === false) throw new Error(i18n.t("The repo {repo} is public — your log would be visible to everyone. Make it private on GitHub, or pick another repo.", { repo: gh.owner + "/" + gh.repo }));
      return gh.branch;
    }
    // A token limited to one repo answers 404 for a repo it wasn't given,
    // whether or not the repo exists, and can't create one. Say what to do
    // rather than "GitHub 403" (0.260.0).
    const limited = (msg) => new Error(i18n.t("This token can't reach {repo}. Create that private repo on GitHub if it doesn't exist yet, and give the token access to it (Only select repositories) — then Connect again.", { repo: gh.owner + "/" + gh.repo }) + (msg ? " " + i18n.t("GitHub said: {msg}", { msg }) : ""));
    if (tokenKind(gh.token) === "fine") throw limited("");
    let created;
    try { created = await ghc().createRepo(gh.repo, "LifeLog data"); }
    catch (err) {
      if (err.status === 403 || err.status === 404 || err.status === 422) throw limited(err.detail);
      throw err;
    }
    return created.default_branch || gh.branch; // honour main/master the repo actually used
  }

  // Returns { data, sha } or null if the file doesn't exist yet. `ref` is a
  // branch or a commit; the branch by default.
  //
  // The contents endpoint only carries a file's bytes up to 1MB. Between 1
  // and 100MB it answers with the metadata and an empty `content` with
  // `encoding: "none"`, and the bytes are only reachable as the git blob the
  // sha names. A LifeLog with a few years of entries, a Steam backlog and a
  // finance history crosses 1MB pretty-printed, and from then on every read
  // failed: JSON.parse("") on the empty field. The blob is fetched by the sha
  // from the same answer, so the data and the sha a later save writes against
  // can't come from two different versions of the file.
  async function ghGetFile(ref, path) {
    // keel asks with the "object" type, documented to answer large files
    // with metadata rather than a refusal, and fetches the blob by the sha
    // from that same answer.
    const f = await ghc().getFile(path || gh.path, { ref });
    if (!f || !f.text) return null; // an empty file holds nothing to merge
    return { data: JSON.parse(f.text), sha: f.sha };
  }

  // The data file's current sha, from a listing of its folder: a few hundred
  // bytes, where ghGetFile brings the whole log (two requests past 1MB) only
  // for the poll to find nothing changed. undefined when the listing didn't
  // answer, so the caller reads the file and reports whatever went wrong.
  async function ghPeekSha() {
    return ghc().peekSha(gh.path);
  }

  // One retry on a transient failure. A single blip on the load fetch was
  // enough to warn someone their connection was down, and the next save
  // seconds later would go through and turn the status green — leaving a
  // warning on screen contradicted by the thing right next to it. A 401/403
  // is a decision, not a blip, so it is not retried; a 404 never throws.
  async function ghGetFileRetrying() {
    try {
      return await ghGetFile();
    } catch (e) {
      // Neither a rejected token nor a rate limit gets better in a second.
      if (e && (e.kind === "auth" || e.kind === "ratelimit")) throw e;
      return await ghGetFile();
    }
  }

  // Recent commits that touched the data file (newest first). Capped at 50 —
  // this is a rollback aid, not a full audit log, but the AI bridge's saves
  // are only listed from here, and each device's save is a commit too.
  async function ghListCommits(path) {
    return ghc().listCommits(path || gh.path, { perPage: 50 });
  }

  // Historical content of the data file at a specific commit — ghGetFile at
  // a ref, including its large-file path: a restore is exactly the moment an
  // old version is needed, and a file past 1MB now is one past 1MB then.
  const ghGetFileAtRef = (ref) => ghGetFile(ref);

  // A save the AI bridge made (bridge/tools.js's commitMessage):
  // "LifeLog bridge (Telemachus): Logged …" gives { by: "Telemachus",
  // summary: "Logged …" }; by is "" when the AI didn't say who it is.
  function bridgeOf(message) {
    const m = /^LifeLog bridge(?: \(([^)]*)\))?: (.*)$/.exec(message || "");
    return m ? { by: m[1] || "", summary: m[2] } : null;
  }

  // `path`, `pretty` and `label` are for the files beside lifelog.json,
  // which are written compact: boards.json is mostly numbers, and indenting
  // them would double its size.
  async function ghPut(data, sha, path, pretty = true, label = "lifelog") {
    return ghc().putFile(path || gh.path, {
      text: pretty ? JSON.stringify(data, null, 2) : JSON.stringify(data),
      sha, message: "Update " + label + " (" + new Date().toISOString() + ")",
    });
  }

  // Resolves true when another device had saved first and what went out was
  // a merge rather than `data` itself.
  //
  // A stale sha (409) used to be answered by writing this copy over the
  // other device's. That lost its new items twice over: they were gone from
  // GitHub, and the other device's next poll then deleted them locally too —
  // its base had them, the remote didn't, and it hadn't changed them, which
  // is exactly what a deletion looks like (0.180.0). Now this copy is merged
  // onto theirs against the sync base, and the merge is what's written.
  //
  // Neither the sha nor the sync base moves to the merge, on purpose: this
  // device hasn't seen it — state.data still lacks what the other device
  // added. So the next poll finds GitHub changed and brings those items in
  // through its usual merge, and a save before then comes back 409 and
  // merges again instead of writing over them. `merge: false` is for a
  // version the user explicitly chose to put in place.
  async function ghSave(data, { merge = true } = {}) {
    if (merge) guardMissing(data);
    try {
      gh.sha = await ghPut(data, gh.sha);
      saveGhCfg();
      allowGone = 0;
      return false;
    } catch (e) {
      if (e.status !== 409 && e.status !== 422) throw e;
    }
    for (let tries = 1; ; tries++) {
      const cur = await ghGetFile();
      if (cur) guardFormat(cur.data);
      const merging = merge && !!cur && !!window.LifeLogMerge;
      const out = merging ? window.LifeLogMerge.mergeAllSources(_getSyncBase(), data, cur.data) : data;
      if (merging) out.exportedAt = new Date().toISOString();
      try {
        const sha = await ghPut(out, cur ? cur.sha : null);
        if (!merging) { gh.sha = sha; saveGhCfg(); }
        allowGone = 0;
        return merging;
      } catch (e) {
        // Yet another save landed in between; take it into the next merge.
        if ((e.status !== 409 && e.status !== 422) || tries >= 3) throw e;
      }
    }
  }

  // How much the data repo holds (2026-11), as Waypage shows it: GitHub's
  // size for the whole repo in KB, history and the pictures branch too,
  // which it updates a while after a push. There's no hard cap; GitHub asks
  // that a repo stay under 5 GB.
  const GH_SPACE = 5e9;
  function tookSize(info, save = true) {
    if (!gh || !info || typeof info.size !== "number" || info.size < 0) return;
    gh.size = info.size; gh.sizeAt = Date.now();
    if (save) saveGhCfg();
  }
  let askingSize = null;
  function ghSpace() {
    if (!gh || !gh.token || askingSize || (gh.sizeAt && Date.now() - gh.sizeAt < 10 * 60 * 1000)) return askingSize || Promise.resolve(false);
    askingSize = (async () => {
      const info = await ghc().repoInfo();
      if (!info) return false;
      const was = gh.size;
      tookSize(info);
      return gh.size !== was;
    })().catch(() => false).finally(() => { askingSize = null; });
    return askingSize;
  }

  // ---- pictures in notes (0.297.0) ----
  // One file per picture, images/<id>, on a branch of their own in the same
  // repo: the token and the repo are the ones already given, and lifelog.json's
  // history on the main branch never holds a picture. Clean up (cleanUp)
  // replaces the branch with one fresh commit of only the pictures the notes
  // still point at, which a branch of their own makes safe: nothing else
  // lives there. GitHub frees what that drops on its own schedule.
  const IMG_BRANCH = "lifelog-images";
  const IMG_README = "Pictures in LifeLog notes, one file each under images/. The app writes this branch; Settings → Notes → Clean up pictures replaces it with one commit of the pictures still in use.\n";
  const ghJson = (method, rest, body) => ghc().json(method, rest, body);
  function blobToB64(blob) {
    return new Promise((resolve, reject) => {
      const fr = new FileReader();
      fr.onload = () => resolve(String(fr.result).replace(/^data:[^,]*,/, ""));
      fr.onerror = () => reject(fr.error);
      fr.readAsDataURL(blob);
    });
  }
  // The branch's head commit and its tree, or null when there's no branch.
  async function imgHead() {
    const ref = await ghJson("GET", "git/ref/heads/" + IMG_BRANCH);
    if (!ref) return null;
    const commit = await ghJson("GET", "git/commits/" + ref.object.sha);
    return { commit: ref.object.sha, tree: commit.tree.sha };
  }
  // A commit with no parent, holding the readme and `entries`.
  async function imgRootCommit(entries, message) {
    const readme = await ghJson("POST", "git/blobs", { content: IMG_README, encoding: "utf-8" });
    const tree = await ghJson("POST", "git/trees", {
      tree: [{ path: "README.md", mode: "100644", type: "blob", sha: readme.sha }].concat(entries),
    });
    return ghJson("POST", "git/commits", { message, tree: tree.sha, parents: [] });
  }
  async function ghPutImages(list) {
    const files = [];
    for (const it of list) files.push({ path: "images/" + it.id, sha: await ghc().createBlob(await blobToB64(it.blob), "base64") });
    const message = "Add " + list.length + (list.length === 1 ? " picture" : " pictures") + " (" + new Date().toISOString() + ")";
    // No branch yet: started with the readme, as Clean up starts it.
    const root = async () => [{ path: "README.md", sha: await ghc().createBlob(IMG_README) }];
    await ghc().commitFiles(files, message, { branch: IMG_BRANCH, root });
  }
  // The ids of every picture on the branch.
  async function ghListImages() {
    const head = await imgHead();
    if (!head) return new Set();
    const listing = await ghJson("GET", "git/trees/" + head.tree + "?recursive=1");
    return new Set(listing.tree.filter((e) => e.type === "blob" && e.path.startsWith("images/")).map((e) => e.path.slice(7)));
  }
  async function ghGetImage(id) {
    return ghc().getRaw("images/" + id, { ref: IMG_BRANCH, as: "blob" });
  }
  // How many pictures the branch holds now and their bytes, for Space on
  // GitHub. Removed ones still count in GitHub's total until Clean up.
  async function ghImageSizes() {
    const head = await imgHead();
    if (!head) return { count: 0, bytes: 0 };
    const listing = await ghJson("GET", "git/trees/" + head.tree + "?recursive=1");
    const files = listing.tree.filter((e) => e.type === "blob" && e.path.startsWith("images/"));
    return { count: files.length, bytes: files.reduce((t, e) => t + (e.size || 0), 0), partial: !!listing.truncated };
  }
  // Keeps the pictures `keep` names, drops the rest, and starts the branch's
  // history over. The kept files are the same blobs, so nothing uploads again.
  async function ghCleanUpImages(keep) {
    const head = await imgHead();
    if (!head) return { removed: 0, bytes: 0, kept: 0 };
    const listing = await ghJson("GET", "git/trees/" + head.tree + "?recursive=1");
    if (listing.truncated) throw new Error(i18n.t("GitHub sent back only part of the picture list, so nothing was removed"));
    const files = listing.tree.filter((e) => e.type === "blob" && e.path.startsWith("images/"));
    const kept = files.filter((e) => keep.has(e.path.slice(7)));
    const gone = files.filter((e) => !keep.has(e.path.slice(7)));
    const commits = await ghJson("GET", "commits?sha=" + IMG_BRANCH + "&per_page=2");
    if (!gone.length && commits && commits.length < 2) return { removed: 0, bytes: 0, kept: kept.length };
    const c = await imgRootCommit(kept.map((e) => ({ path: e.path, mode: "100644", type: "blob", sha: e.sha })),
      "Clean up: " + kept.length + " pictures kept, " + gone.length + " removed");
    // Forced: this is the one write that replaces the branch's history. A
    // picture another device uploaded in between is dropped from GitHub;
    // that device still holds it, and puts it back once it sees the new
    // settings.imagesCleanedAt (LifeLogImages.uploadPending).
    await ghJson("PATCH", "git/refs/heads/" + IMG_BRANCH, { sha: c.sha, force: true });
    return { removed: gone.length, bytes: gone.reduce((t, e) => t + (e.size || 0), 0), kept: kept.length };
  }

  // ---- files beside lifelog.json: boards (0.193.0), investments ----
  // Drawing boards live in a file of their own, boards.json beside the data
  // file, so an ordinary save — ticking a habit — never uploads them, and a
  // heavy board can't push lifelog.json past GitHub's 1MB mark. The file has
  // its own sha and its own merge ancestor, kept in IndexedDB rather than
  // localStorage because a few handwritten boards would crowd its 5MB. Unlike
  // lifelog.json, a merge here is adopted by the caller straight away (see
  // boards.js), so the sha and base move to whatever was written.
  //
  // The watchlist (investments.json) sits beside rather than inside for a
  // different reason: mergeAllSources builds a fresh object from the keys it
  // knows, so an older build merging lifelog.json would drop a new root key,
  // and that deletion would then win everywhere. An older build never opens
  // a sibling file at all. (travel.json was one too, until Travel moved out
  // of LifeLog in 2026-11: nothing reads or writes it now, so the file is
  // left exactly as it was.)
  const idbGetSafe = (k) => idbGet(k).catch(() => null);

  // Every save that changed something is kept on the device too, like
  // lifelog.json's local history, so a board wiped by mistake — or by a
  // merge — can be brought back offline and without GitHub. Identical saves
  // in a row are skipped by comparing a fingerprint, rather than reading the
  // last snapshot back each time.
  function fingerprint(str) {
    let h = 0;
    for (let i = 0; i < str.length; i++) h = (h * 31 + str.charCodeAt(i)) | 0;
    return str.length + ":" + h;
  }

  // One store per sibling file. `keys` are the arrays its document holds and
  // `merge(base, local, remote)` returns a document of them.
  function siblingStore(o) {
    const { file, label, keys, merge, shaKey, cacheKey, baseKey, histStore, histCap, histMark, fileKey, fileType } = o;
    let error = null;
    const path = () => gh.path.replace(/[^/]*$/, "") + file;
    const pick = (d) => { const out = {}; for (const k of keys) out[k] = (d && d[k]) || []; return out; };
    const empty = () => pick(null);
    const hasAny = (d) => keys.some((k) => d && d[k] && d[k].length);
    const same = (a, b) => JSON.stringify(pick(a)) === JSON.stringify(pick(b));

    async function recordHistory(doc) {
      try {
        const mark = fingerprint(JSON.stringify(keys.length === 1 ? doc[keys[0]] : pick(doc)));
        if (localStorage.getItem(histMark) === mark) return;
        await idbAddHistory({ id: historyId(), savedAt: new Date().toISOString(), doc: pick(doc) }, histStore);
        localStorage.setItem(histMark, mark);
        await idbPruneHistory(histStore, histCap);
      } catch (e) { /* a convenience — never blocks a save */ }
    }

    // The file's own backup copy: a second handle, since a page can't make a
    // file beside the one it was given. Written on every save, like
    // lifelog.json's; best-effort, never blocks.
    let handle = null, needsReconnect = false, handleTried = false;
    async function ensureHandle() {
      if (!fsSupported || handle || handleTried) return;
      handleTried = true;
      try {
        const saved = await idbGet(fileKey);
        if (saved) {
          handle = saved;
          needsReconnect = (await saved.queryPermission({ mode: "readwrite" })) !== "granted";
        }
      } catch (e) { /* no file, then */ }
    }
    async function backupToFile(doc) {
      backupToPhone(doc, file);
      await ensureHandle();
      if (!handle || needsReconnect) return false;
      try {
        const w = await handle.createWritable();
        await w.write(JSON.stringify(doc));
        await w.close();
        return true;
      } catch (e) { needsReconnect = true; return false; }
    }

    const store = {
      get error() { return error; },
      // This device's copy, merged with GitHub's when it's connected and
      // reachable. `dirty` means this device holds changes GitHub doesn't
      // have yet (a save made offline, or the merge just now), for the
      // caller to save.
      async load() {
        let local = await idbGetSafe(cacheKey);
        if (!local) { const f = await store.readFile(); if (f && keys.some((k) => Array.isArray(f[k]))) local = pick(f); }
        if (!gh || !gh.token) return { doc: local || empty(), dirty: false };
        const base = await idbGetSafe(baseKey);
        let remote;
        try { remote = await ghGetFile(null, path()); error = null; }
        catch (e) { error = e; return { doc: local || empty(), dirty: false }; }
        if (!remote) return { doc: local || empty(), dirty: hasAny(local) };
        const doc = local ? merge(base, local, remote.data) : pick(remote.data);
        gh[shaKey] = remote.sha; saveGhCfg();
        await idbSet(baseKey, remote.data).catch(() => {});
        await idbSet(cacheKey, doc).catch(() => {});
        return { doc, dirty: !same(doc, remote.data) };
      },
      // Resolves { doc, where, merged }: `doc` is what now stands — the
      // caller's own, or a merge with a save another device made first.
      async save(doc) {
        doc = { ...pick(doc), exportedAt: new Date().toISOString() };
        await idbSet(cacheKey, doc).catch(() => {});
        await recordHistory(doc);
        await backupToFile(doc);
        if (!gh || !gh.token) return { doc, where: "cache", merged: false };
        const p = path();
        let out = doc;
        for (let tries = 0; ; tries++) {
          try {
            gh[shaKey] = await ghPut(out, gh[shaKey], p, false, label);
            saveGhCfg(); error = null;
            await idbSet(baseKey, out).catch(() => {});
            if (out !== doc) await idbSet(cacheKey, out).catch(() => {});
            return { doc: out, where: "github", merged: out !== doc };
          } catch (e) {
            if ((e.status !== 409 && e.status !== 422) || tries >= 3) { error = e; return { doc, where: "cache", merged: false }; }
            let cur;
            try { cur = await ghGetFile(null, p); } catch (e2) { error = e2; return { doc, where: "cache", merged: false }; }
            out = cur ? { ...merge(await idbGetSafe(baseKey), doc, cur.data), exportedAt: doc.exportedAt } : doc;
            gh[shaKey] = cur ? cur.sha : null;
          }
        }
      },
      // Bytes this device's copy of the file takes as JSON (Settings →
      // Sync → Space on GitHub), 0 when it has none.
      async cachedSize() {
        const d = await idbGetSafe(cacheKey);
        return d ? new Blob([JSON.stringify(pick(d))]).size : 0;
      },
      async forget() {
        await idbDel(cacheKey).catch(() => {});
        await idbDel(baseKey).catch(() => {});
      },
      // Past versions, newest first: this device's saves, then GitHub's
      // commits to the file when it's connected. Each is { id, savedAt,
      // source } — read one with version().
      async history() {
        const local = (await idbGetAllHistory(histStore).catch(() => []))
          .sort((a, b) => b.savedAt.localeCompare(a.savedAt))
          .map((e) => ({ id: e.id, savedAt: e.savedAt, source: "device", doc: e.doc }));
        let remote = [];
        if (gh && gh.token) {
          try { remote = (await ghListCommits(path())).map((c) => ({ id: c.sha, savedAt: c.date, source: "github", sha: c.sha, bridge: bridgeOf(c.message) })); }
          catch (e) { remote = []; }
        }
        return local.concat(remote);
      },
      async version(entry) {
        if (entry.doc) return entry.doc;
        const f = await ghGetFile(entry.sha, path());
        if (!f) throw new Error(i18n.t("That version of {file} couldn't be found.", { file }));
        return f.data;
      },
      // ---- a copy on disk (File System Access), beside the local-file backup ----
      get fileName() { return handle ? handle.name : null; },
      get fileConnected() { return !!(handle && !needsReconnect); },
      get fileNeedsReconnect() { return !!(handle && needsReconnect); },
      async connectFile(doc) {
        if (!fsSupported) throw new Error("unsupported");
        const h = await window.showSaveFilePicker({
          suggestedName: file,
          types: [{ description: fileType, accept: { "application/json": [".json"] } }],
        });
        handle = h; needsReconnect = false;
        await idbSet(fileKey, h);
        if (doc) await h.createWritable().then(async (w) => { await w.write(JSON.stringify(doc)); await w.close(); });
        return h.name;
      },
      async reconnectFile() {
        if (!handle) return false;
        const perm = await handle.requestPermission({ mode: "readwrite" });
        needsReconnect = perm !== "granted";
        return !needsReconnect;
      },
      async disconnectFile() {
        handle = null; needsReconnect = false;
        await idbDel(fileKey).catch(() => {});
      },
      // What's in the file, for a device that has none of its own yet — a
      // new browser pointed at the same backup folder.
      async readFile() {
        await ensureHandle();
        if (!handle || needsReconnect) return null;
        try { const f = await handle.getFile(); return JSON.parse(await f.text()); } catch (e) { return null; }
      },
      async ensureFile() { await ensureHandle(); },
    };
    return store;
  }

  const Boards = siblingStore({
    file: "boards.json", label: "boards", keys: ["boards"],
    merge: (base, local, remote) => ({
      boards: window.LifeLogMerge.mergeBoards(base && base.boards, local && local.boards, remote && remote.boards),
    }),
    shaKey: "boardsSha", cacheKey: "boardsCache", baseKey: "boardsBase",
    histStore: IDB_BOARDS_HISTORY, histCap: BOARDS_HISTORY_CAP, histMark: "lifelog-boards-history-mark",
    fileKey: "boardsFile", fileType: "LifeLog boards",
  });
  // The Ledger's watchlist (investments.json), beside lifelog.json.
  const Invest = siblingStore({
    file: "investments.json", label: "investments", keys: ["watchlist", "pins"],
    merge: (base, local, remote) => window.LifeLogMerge.mergeInvest(base, local, remote),
    shaKey: "investSha", cacheKey: "investCache", baseKey: "investBase",
    histStore: IDB_INVEST_HISTORY, histCap: BOARDS_HISTORY_CAP, histMark: "lifelog-invest-history-mark",
    fileKey: "investFile", fileType: "LifeLog watchlist",
  });

  const Storage = {
    fsSupported,
    bridgeOf,
    boards: Boards,
    invest: Invest,
    // Values only this device keeps (the watchlist's prices): never synced,
    // never in a backup.
    deviceGet: (key) => idbGet("device:" + key),
    deviceSet: (key, val) => idbSet("device:" + key, val),
    get needsReconnect() { return needsReconnect; },
    get fileName() { return handle ? handle.name : null; },
    get fileConnected() { return !!(handle && !needsReconnect); },
    get githubConnected() { return !!(gh && gh.token); },
    get githubError() { return githubError; },
    get githubProblem() { return describeGhError(githubError); },
    get githubReadOk() { return githubReadOk; },
    // public github info without exposing the token
    // The phone backup, for Settings: whether this is somewhere it can be,
    // whether it's on, and when it last wrote.
    get phoneBackup() {
      const c = phoneCfg();
      return { available: !!phoneFs(), on: !!c.on, last: c.last || null, error: c.error || null, folder: phoneIos() ? i18n.t("Files → On My iPhone → LifeLog") : "Documents/LifeLog" };
    },
    // Turning it on writes a copy straight away, so "on" never means "on,
    // and empty until the next edit". `boards` is boards.json's current doc.
    async enablePhoneBackup(boards) {
      const FS = phoneFs();
      if (!FS) throw new Error(i18n.t("Only in the Android app"));
      // Asks on Android 9 and earlier; later versions answer granted.
      try {
        const p = await FS.requestPermissions();
        if (p && p.publicStorage && p.publicStorage !== "granted") throw new Error(i18n.t("LifeLog wasn't allowed to save files"));
      } catch (e) { if (/allowed/.test(e.message)) throw e; /* no such call on this build: try anyway */ }
      setPhoneCfg({ on: true, error: null });
      const cached = await this.loadCache();
      if (cached) await backupToPhone(cached.data, "lifelog.json");
      if (boards) await backupToPhone(boards, "boards.json");
      const c = phoneCfg();
      if (c.error) { setPhoneCfg({ on: false }); throw new Error(c.error); }
      return this.phoneBackup;
    },
    disablePhoneBackup() { setPhoneCfg({ on: false }); return this.phoneBackup; },

    // Pictures in notes on GitHub (0.297.0); LifeLogImages is the caller.
    images: {
      connected: () => !!(gh && gh.token),
      get error() { return imagesError; },
      put: (list) => ghPutImages(list),
      get: (id) => ghGetImage(id),
      list: () => ghListImages(),
      cleanUp: (keep) => ghCleanUpImages(keep),
      sizes: () => ghImageSizes(),
    },

    // Bytes the repo holds (null until GitHub has said), and a promise that
    // asks again at most every 10 minutes, true when the number changed.
    GITHUB_SPACE: GH_SPACE,
    get githubUsed() { return gh && gh.token && typeof gh.size === "number" ? gh.size * 1024 : null; },
    githubSpace: () => ghSpace(),

    get githubInfo() {
      return gh ? { owner: gh.owner, repo: gh.repo, path: gh.path, branch: gh.branch, tokenKind: tokenKind(gh.token) } : null;
    },
    withoutSecrets,
    withSecretsFrom,
    SECRET_FIELDS,

    // Returns one of:
    //   { data, source }   source: 'github' | 'file' | 'cache' | 'seed' | 'empty'
    //   { conflict: [{ source, label, data }, ...] }  when sources disagree (by exportedAt)
    // The cache on its own: one IndexedDB read (0.268.0; it was localStorage
    // before), no file handle, no GitHub round-trip. This is what boot renders from, so
    // the first rows are on screen before the network is consulted at all —
    // see reconcileFromSources() in app.js for the other half. Returns null
    // when this device has never held a copy, which is the one case that
    // genuinely has nothing to draw and has to wait for load().
    async loadCache() {
      await loadCopies();
      const raw = copies[CACHE_COPY];
      if (!raw) return null;
      try {
        const data = JSON.parse(raw);
        return data ? { data, source: "cache" } : null;
      } catch (e) { return null; }
    },

    // getLocal, when given, replaces the cached copy as this device's side of
    // the merge. Boot has already rendered from the cache by the time the
    // background pass runs, and the user may have edited since — merging
    // against the stale cache would quietly undo those edits. It is a
    // function rather than a value so the snapshot is taken after the network
    // waits below, at the latest possible moment before the merge.
    async load(getLocal) {
      await loadCopies();
      await ensureHandleLoaded(); // so the local file can also serve as a backup

      const candidates = [];
      let shaBefore = null;

      // --- GitHub ---
      githubReadOk = false;
      if (gh && gh.token) {
        try {
          const f = await ghGetFileRetrying();
          if (f) guardFormat(f.data); // before its sha is taken: a save must not go over it
          // Reached, whatever it said. A missing file is an answer: it means
          // "nothing synced here yet", not "we couldn't get through".
          githubReadOk = true;
          if (f) {
            shaBefore = gh.sha;
            gh.sha = f.sha; saveGhCfg();
            githubError = null;
            candidates.push({ source: "github", label: i18n.t("GitHub ({repo})", { repo: gh.owner + "/" + gh.repo }), data: f.data });
          }
          // file vanished — fall through to local/cache/seed
        } catch (e) { githubError = e; /* offline/bad token → local/cache */ }
      }

      // --- Local file ---
      if (handle && !needsReconnect) {
        try {
          const data = await readHandle(handle);
          candidates.push({ source: "file", label: i18n.t("Local file ({name})", { name: handle.name }), data });
        } catch (e) { /* file moved/unreadable; fall through */ }
      }

      // --- this device's own copy ---
      if (getLocal) {
        const live = getLocal();
        if (live) candidates.push({ source: "cache", label: i18n.t("This browser"), data: live });
      } else {
        const cached = copies[CACHE_COPY];
        if (cached) {
          try { candidates.push({ source: "cache", label: i18n.t("This browser"), data: JSON.parse(cached) }); }
          catch (e) { /* ignore */ }
        }
      }

      if (!candidates.length) {
        // --- seed from bundled file (works when served over http) ---
        try {
          const res = await fetch("lifelog.json", { cache: "no-store" });
          if (res.ok) {
            const data = await res.json();
            this._cache(data);
            return { data, source: "seed" };
          }
        } catch (e) { /* ignore */ }

        return { data: null, source: "empty" };
      }

      // If the available sources were saved at different times, try to merge
      // them automatically instead of asking the user to pick one and
      // discard the rest — the common case here is simply "another device
      // saved while this one was offline", not a genuine irreconcilable
      // conflict. remote = GitHub (or the local file, if that's all that's
      // connected); local = this device's own last-known cache.
      const stamped = candidates.filter((c) => c.data && c.data.exportedAt);
      if (new Set(stamped.map((c) => c.data.exportedAt)).size > 1) {
        const remote = candidates.find((c) => c.source === "github") || candidates.find((c) => c.source === "file");
        const local = candidates.find((c) => c.source === "cache");
        if (remote && remote.source === "github" && local) {
          try { guardMissing(local.data, remote.data); }
          catch (e) {
            // This device's copy stays as it is, and so does GitHub's, until
            // you've said which one is right.
            gh.sha = shaBefore; saveGhCfg();
            githubError = e;
            return { data: local.data, source: "cache" };
          }
        }
        if (window.LifeLogMerge && remote && local && remote !== local) {
          try {
            const syncBase = _getSyncBase();
            const merged = window.LifeLogMerge.mergeAllSources(syncBase, local.data, remote.data);
            merged.exportedAt = new Date().toISOString();
            this._cache(merged);
            let remerged = false;
            if (gh && gh.token) { try { remerged = await ghSave(merged); githubError = null; } catch (e) { githubError = e; } }
            await backupToFile(merged);
            if (!remerged) _setSyncBase(merged);
            lastSavedSnapshot = structuredClone(merged);
            const conflictSummary = window.LifeLogMerge.summarizeConflicts(syncBase, local.data, remote.data);
            let historySummary = "Merged — " + window.LifeLogMerge.diffSnapshots(local.data, merged);
            if (conflictSummary) historySummary += " (" + conflictSummary + ")";
            await recordHistory(merged, historySummary);
            return { data: merged, source: "merged", conflictSummary };
          } catch (e) {
            // Merge itself failed (malformed data etc.) — fall back to the
            // manual picker rather than guessing.
            return { conflict: candidates };
          }
        }
        return { conflict: candidates };
      }

      // Otherwise GitHub wins (source of truth), then the local file, then cache.
      const order = { github: 0, file: 1, cache: 2 };
      candidates.sort((a, b) => order[a.source] - order[b.source]);
      const winner = candidates[0];
      if (winner.source === "github") {
        this._cache(winner.data);
        await backupToFile(winner.data); // keep the on-disk backup fresh
        _setSyncBase(winner.data);
      } else if (winner.source === "file") {
        this._cache(winner.data);
      }
      return { data: winner.data, source: winner.source };
    },

    // Apply the user's chosen version (from a `conflict` result) everywhere:
    // cache it and push it to GitHub / the local file if connected, so every
    // target ends up holding the same data.
    async resolveConflict(candidate) {
      const data = candidate.data;
      this._cache(data);
      if (gh && gh.token) {
        try { await ghSave(data, { merge: false }); githubError = null; }
        catch (e) { githubError = e; }
      }
      await backupToFile(data);
      return { data, source: candidate.source };
    },

    _cache(data) { keepCopy(CACHE_COPY, JSON.stringify(data)); },
    // This device's copy as it stands, and a promise for its writes to have
    // landed. For the browser suites, which used to read localStorage.
    cachedCopy() { return copies[CACHE_COPY] ? JSON.parse(copies[CACHE_COPY]) : null; },
    copiesWritten() { return Promise.all(Object.values(writing).filter(Boolean)); },

    // Persist data to cache plus EVERY connected target (GitHub + local file).
    // Resolves to { where, merged }: where it landed — 'github+file' |
    // 'github' | 'file' | 'cache' — and whether GitHub had moved on and got
    // a merge instead (see ghSave), which means there's something to fetch.
    // `data` must be the caller's own copy, not the live document: it's kept
    // as the base the next save's history summary diffs against.
    async save(data) {
      if (sealed) return { where: "cache", merged: false };
      this._cache(data);
      let toGithub = false, toFile = false, merged = false;

      if (gh && gh.token) {
        // Pictures first, so a note never reaches another device before the
        // picture it points at. One that fails waits for the next save; the
        // notes go anyway.
        if (window.LifeLogImages) {
          try { await window.LifeLogImages.uploadPending(data); imagesError = null; }
          catch (e) { imagesError = e; }
        }
        try {
          merged = await ghSave(data);
          githubError = null; toGithub = true;
          if (!merged) _setSyncBase(data);
        } catch (e) { githubError = e; }
      }
      // A copy that lost items isn't put over the backup file either.
      if (!(githubError && githubError.kind === "missing")) toFile = await backupToFile(data);

      const summary = (window.LifeLogMerge && lastSavedSnapshot)
        ? window.LifeLogMerge.diffSnapshots(lastSavedSnapshot, data)
        : "Saved";
      await recordHistory(data, summary);
      // Kept as it is, not copied again: what's handed to save() is already
      // a copy made for it (flushSave's snapshot) that nothing changes later.
      lastSavedSnapshot = data;

      const where = toGithub && toFile ? "github+file" : toGithub ? "github" : toFile ? "file" : "cache";
      return { where, merged };
    },

    // Local-first history: recent saves with a full snapshot + diff
    // summary, newest first, capped at HISTORY_CAP — works fully offline
    // and regardless of which backends (if any) are connected.
    async listLocalHistory() {
      try {
        const all = await idbGetAllHistory();
        return all.sort((a, b) => b.savedAt.localeCompare(a.savedAt));
      } catch (e) { return []; }
    },

    // The last data confirmed to match GitHub — the merge ancestor a
    // three-way merge diffs against. See _setSyncBase's comment above.
    getSyncBase() { return _getSyncBase(); },

    // ---- Local-file backend controls ----
    async connectFile(currentData) {
      if (!fsSupported) throw new Error("unsupported");
      const h = await window.showSaveFilePicker({
        suggestedName: "lifelog.json",
        types: [{ description: "LifeLog data", accept: { "application/json": [".json"] } }],
      });
      handle = h;
      needsReconnect = false;
      await idbSet(HANDLE_KEY, h);
      if (currentData) await writeHandle(h, currentData);
      return h.name;
    },
    async reconnect() {
      if (!handle) return false;
      const perm = await handle.requestPermission({ mode: "readwrite" });
      if (perm === "granted") { needsReconnect = false; return true; }
      return false;
    },
    async disconnect() {
      handle = null;
      needsReconnect = false;
      await idbDel(HANDLE_KEY);
    },

    // ---- GitHub backend controls ----
    // cfg: { owner?, repo?, path?, branch?, token }. Owner defaults to the
    // token's account and the repo is auto-created (private) if missing, so the
    // user normally only needs to supply a token.
    // allowCreate: when false, refuses to create a new file if none exists yet
    // (used by link-based pairing, which should only ever join an existing
    // sync target — never silently seed/overwrite it with empty data).
    // Returns { existed: bool, data?: <remote data when it already existed> }.
    async connectGithub(cfg, currentData, allowCreate = true) {
      const prev = gh;
      gh = {
        owner: (cfg.owner || "").trim(),
        repo: (cfg.repo || "lifelog-data").trim(),
        path: cfg.path || "lifelog.json",
        branch: cfg.branch || "main",
        token: cfg.token, sha: null,
      };
      try {
        if (!gh.owner) gh.owner = await ghWhoAmI(); // derive account from token
        gh.branch = await ghEnsureRepo();           // create the repo if needed
        const existing = await ghGetFile();
        if (existing) {
          gh.sha = existing.sha;
          saveGhCfg(); githubError = null;
          return { existed: true, data: existing.data };
        }
        if (!allowCreate) {
          throw new Error(i18n.t("No existing data found at this sync target — open the link from the device that already has your data, or set this up from Settings instead."));
        }
        // Create the file with whatever we currently have.
        gh.sha = await ghPut(currentData, null);
        saveGhCfg(); githubError = null;
        return { existed: false };
      } catch (e) {
        gh = prev; // don't leave a half-applied/bad config in memory
        throw e;
      }
    },
    async disconnectGithub() {
      gh = null; githubError = null;
      localStorage.removeItem(GH_KEY);
    },

    // Wipes this device's local copy and connections — used by the app-lock
    // "forgot PIN" reset, so that resetting the lock can't double as a free
    // bypass to see the data. Forgets the GitHub token and local file handle
    // (without touching the actual repo or file contents — those can be
    // reconnected to afterward) and clears this device's copy.
    async forgetDevice() {
      if (gh && gh.token) await Storage.disconnectGithub();
      if (handle) await Storage.disconnect();
      await Boards.forget();
      // The trips this device kept before Travel moved out (2026-11).
      for (const k of ["travelCache", "travelBase", "travelFile"]) await idbDel(k).catch(() => {});
      for (const e of await idbGetAllHistory(IDB_TRAVEL_HISTORY).catch(() => [])) await idbDeleteHistory(e.id, IDB_TRAVEL_HISTORY).catch(() => {});
      await Invest.forget();
      await idbDel("device:investPrices").catch(() => {});
      if (window.LifeLogImages) await window.LifeLogImages.forget().catch(() => {});
      // The small covers kept for the lists (thumbs.js) say what's in them.
      if (window.LifeLogThumbs) await window.LifeLogThumbs.forget().catch(() => {});
      // The sync base is a whole copy of the data too.
      keepCopy(CACHE_COPY, null); keepCopy(BASE_COPY, null);
      await Storage.copiesWritten();
      try { localStorage.removeItem("lifelog-travel-ui"); localStorage.removeItem("lifelog-travel-history-mark"); localStorage.removeItem("lifelog-invest-ui"); } catch (e) {}
      // Past saves too: each holds the whole log, and History would hand
      // it straight back (2026-11).
      await idbClearAll().catch(() => {});
    },

    // Settings → Sync → Erase this device (2026-11): everything LifeLog keeps
    // here goes, whether or not it syncs: the data, its past saves, the
    // pictures, the connections, the keys and tokens, the reminders' marks.
    // Only how it looks stays (theme, layout, language, the desktop window's
    // choices), so it reopens the way you'd set it up. GitHub, the backup
    // file, Drive and the phone's Documents/LifeLog copy are left as they
    // are. The page reloads afterwards: modules hold the data in memory.
    async eraseDevice() {
      await Storage.forgetDevice();
      sealed = true;
      const keep = new Set(ERASE_KEEPS);
      for (const store of [localStorage, sessionStorage]) {
        try {
          const keys = [];
          for (let i = 0; i < store.length; i++) keys.push(store.key(i));
          for (const k of keys) if (k && k.startsWith("lifelog-") && !keep.has(k)) store.removeItem(k);
        } catch (e) { /* not available here */ }
      }
    },

    // Lightweight poll for changes made elsewhere (e.g. another device).
    // Returns { changed: true, data } if the remote file moved on since we
    // last loaded/saved it, { changed: false } if it's the same, or null if
    // GitHub isn't connected or unreachable (e.g. offline) — callers should
    // treat null as "nothing to report" and try again later.
    //
    // It doesn't take the new sha as this device's own — the caller does
    // that with acceptRemote once it has actually merged the data in. Taking
    // it here was the last way to overwrite another device (0.185.0): a poll
    // that found a change and then backed off (a save in flight, a form just
    // opened) left this device holding GitHub's new sha without GitHub's new
    // data, so its next save sailed through with no 409 to stop it.
    async checkRemote() {
      if (!gh || !gh.token) return null;
      try {
        if (gh.sha && await ghPeekSha() === gh.sha) return { changed: false };
        const f = await ghGetFile();
        if (!f || f.sha === gh.sha) return { changed: false };
        return { changed: true, data: f.data, sha: f.sha };
      } catch (e) { return { changed: false, error: e }; }
    },
    // Whether GitHub's copy may be merged into this one: null, or the
    // problem, which then stands as githubProblem too.
    checkMerge(local, remote) {
      try { guardFormat(remote); guardMissing(local, remote); }
      catch (e) { githubError = e; return describeGhError(e); }
      if (isGuard(githubError)) githubError = null;
      return null;
    },
    // The two answers to a sync stopped over missing items. Get them back:
    // they leave the merge ancestor, so the next merge reads them as new on
    // GitHub, and with no sha that save has to merge. Delete them: as many
    // as were asked about may go, in the next save.
    restoreMissing(local) {
      const base = _getSyncBase();
      if (!base || !gh) return;
      const here = new Set(window.LifeLogMerge.itemIds(local));
      for (const key of window.LifeLogMerge.COLLECTION_KEYS) {
        if (Array.isArray(base[key])) base[key] = base[key].filter((x) => x && here.has(key + ":" + x.id));
      }
      _setSyncBase(base);
      gh.sha = null; saveGhCfg();
    },
    allowMissing(n) { allowGone = n; },
    acceptRemote(sha) {
      if (!gh || !sha) return;
      gh.sha = sha; saveGhCfg();
    },
    // What this device believes about GitHub — the sha it writes against and
    // the merge ancestor — so a caller that has read GitHub but can't take
    // the result in yet can put the belief back, and the next save meets a
    // 409 and merges rather than writing over what it never saw.
    syncPoint() {
      return { sha: gh ? gh.sha : null, base: copies[BASE_COPY] };
    },
    restoreSyncPoint(p) {
      if (!p) return;
      if (gh) { gh.sha = p.sha; saveGhCfg(); }
      keepCopy(BASE_COPY, p.base == null ? null : p.base);
    },
    // What a failure means, for callers that report one themselves (the
    // Android app's pull to refresh). The same reading the status line uses.
    describeError: (e) => describeGhError(e),

    // ---- version history (GitHub only) ----
    // Recent commits to the data file. Throws if GitHub isn't connected or the
    // request fails — this is a user-initiated action, so callers should show
    // the error rather than swallow it.
    async listHistory() {
      if (!gh || !gh.token) throw new Error(i18n.t("GitHub isn't connected."));
      return ghListCommits();
    },
    // Data as of a specific historical commit. Read-only — does not touch the
    // current save state. Callers should normalize() the result and call
    // Storage.save() themselves to commit it forward as the new current state.
    async getVersion(sha) {
      if (!gh || !gh.token) throw new Error(i18n.t("GitHub isn't connected."));
      const f = await ghGetFileAtRef(sha);
      if (!f) throw new Error(i18n.t("That version's data file couldn't be found."));
      return f.data;
    },

    // ---- one-link device setup ----
    // Compact URL fragment carrying the connection (incl. token). Default fields
    // are omitted so the link/QR stays short; the owner is derived from the token.
    setupFragment() {
      if (!gh || !gh.token) return null;
      const p = new URLSearchParams();
      p.set("t", gh.token);
      const advanced = (gh.repo && gh.repo !== "lifelog-data");
      if (advanced) p.set("r", gh.repo);
      if (gh.path && gh.path !== "lifelog.json") p.set("p", gh.path);
      if (gh.branch && gh.branch !== "main") p.set("b", gh.branch);
      if (advanced && gh.owner) p.set("o", gh.owner); // org/non-default repos can't derive owner
      return p.toString();
    },
    // True if a location hash carries a setup payload (new #t= or legacy #setup=).
    hashHasSetup(hash) {
      return /[#&](t|setup)=/.test(hash || "");
    },
    // "owner/repo" a setup hash would connect to, for asking before it does;
    // "your account/lifelog-data" when the link leaves the owner to the
    // token. null when the hash carries no usable setup.
    describeSetupHash(hash) {
      let cfg;
      try { cfg = parseSetupHash(hash); } catch (e) { return null; }
      if (!cfg || !cfg.token) return null;
      return (cfg.owner || i18n.t("your account")) + "/" + (cfg.repo || "lifelog-data");
    },
    // Connect from a location hash produced on another device. Returns the
    // connectGithub result, or null if the hash has no setup payload. Never
    // creates a new (empty) file — pairing only ever joins a sync target that
    // already has data; if it doesn't, that's an error, not something to fix
    // by overwriting it with this device's (likely empty) data.
    async connectFromHash(hash, currentData) {
      const cfg = parseSetupHash(hash);
      if (!cfg) return null;
      return this.connectGithub(cfg, currentData, false);
    },
  };

  // The connection a setup hash carries, or null when it has none.
  function parseSetupHash(hash) {
    const h = (hash || "").replace(/^#/, "");
    const legacy = h.match(/(?:^|&)setup=([A-Za-z0-9\-_]+)/);
    if (legacy) {
      const c = JSON.parse(b64urlDecode(legacy[1]));
      return { owner: c.o, repo: c.r, path: c.p, branch: c.b, token: c.t };
    }
    const p = new URLSearchParams(h);
    if (!p.get("t")) return null;
    return { owner: p.get("o") || "", repo: p.get("r") || "", path: p.get("p") || "", branch: p.get("b") || "", token: p.get("t") };
  }

  window.LifeLogStorage = Storage;
})();
