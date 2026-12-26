// LifeLog — main app logic (vanilla JS, no build step).
(function () {
  const i18n = (typeof window === "object" && window.i18n) || require("./language.js");
  const Storage = window.LifeLogStorage;
  const Finance = window.LifeLogFinance;
  const SettingsUI = window.LifeLogSettings;
  const Backlog = window.LifeLogBacklog;
  const Journal = window.LifeLogJournal;
  const Notes = window.LifeLogNotes;
  const Tasks = window.LifeLogTasks || { init() {}, wire() {}, handleEscape: () => false, closeAll() {}, closeDate() {} };
  const IO = window.LifeLogIO;
  const Sync = window.LifeLogSync;
  const Wheel = window.LifeLogWheel;
  const Habits = window.LifeLogHabits;
  const Boards = window.LifeLogBoards;
  const Invest = window.LifeLogInvest;
  const Waypage = window.LifeLogWaypage || { init() {}, wire() {}, start() {}, check() {}, progressLabel: () => "" };
  const Health = window.LifeLogHealth || { init() {}, wire() {}, start() {}, backgroundRead: async () => {}, handleEscape: () => false };
  const Recap = window.LifeLogRecap;
  const Home = window.LifeLogHome || { init() {}, renderHome() {}, fillViewOptions() {} };
  const Widgets = window.LifeLogWidgets || { changed() {}, start() {}, assertBackground() {} };
  const Share = window.LifeLogShare || { open() {}, close() {}, start() {} };
  const Search = window.LifeLogSearch || { start() {}, setQuery() {}, clear() {}, refresh() {}, isOpen: () => false };
  const Letterboxd = window.LifeLogLetterboxd || { start() {}, importFiles: async () => {} };
  const Stremio = window.LifeLogStremio || { start() {}, maybeAutoCheck: async () => {}, renderSettings() {} };
  const Hardcover = window.LifeLogHardcover || { start() {}, maybeAutoCheck: async () => {}, renderSettings() {} };
  const Connections = window.LifeLogConnections || { start() {}, opened() {}, focused() {} };
  const Trello = window.LifeLogTrello || { init() {}, wire() {}, start() {}, changed() {}, freshen() {} };
  // Absent only under the unit tests, which load this file without a page.
  // The status-bar style last sent to Android (see syncSystemBars). Up here
  // with the module's other state, not beside its function: applyTheme runs
  // at load, long before that line, and in the app a `let` declared down
  // there is still in its temporal dead zone — a ReferenceError that stopped
  // the whole app starting (caught by test/browser/native.js).
  let systemBarsStyle = "";
  // The app version the update bar is currently offering (see offerUpdate),
  // so a second check — a pull to refresh — can't reset a bar that is
  // halfway through downloading it.
  let offeredUpdate = "";
  const Platform = window.LifeLogPlatform || { native: false, ios: false, android: false, ready: Promise.resolve(null), plugin: () => null, webUrl: () => null, apkUrl: () => null, openOutside: () => {} };
  // iOS zooms the page into any field whose text is under 16px the moment
  // it's focused, and leaves it zoomed (0.224.0). maximum-scale=1 stops that
  // auto-zoom; iOS ignores it for pinch-zoom, which keeps working. iPhone and
  // iPad only: on Android the same setting would block pinch-zoom.
  if (Platform.ios || /iPhone|iPad|iPod/.test(navigator.userAgent)) {
    const vp = document.querySelector('meta[name="viewport"]');
    if (vp && !/maximum-scale/.test(vp.content)) vp.content += ", maximum-scale=1";
  }
  // Under Node (the bridge, the tests) nothing loaded dates.js as a script.
  const Dates = window.LifeLogDates || require("./dates.js");
  const Keys = window.LifeLogKeys || require("./keys.js");
  // From dates.js, so a language other than English names them too.
  const MONTHS = ["", ...Dates.MONTH_NAMES];
  const MONTHS_SHORT = ["", ...Dates.MONTHS];

  // timelineSort/ledgerSort/backlogSort replaced monthOrder in 0.157.0. Each
  // option is one complete statement about the whole list rather than a
  // direction bolted to a hidden field — see SORTS below.
  const DEFAULT_SETTINGS = { timelineSort: "newest", ledgerSort: "newest", backlogSort: "title", currency: "ILS", mediaCategorySources: {}, mediaCategoryFallbackSources: {}, mediaKeys: { rawg: "", tmdb: "", ggdeals: "", steamgriddb: "", igdb: "", igdbSecret: "", hardcover: "", nyt: "", tiingo: "" }, steam: { proxyUrl: "", steamId: "", apiKey: "", wishlistCategory: "", autoSyncDays: "0", gameTimes: "30" }, anilist: { userName: "", animeCategory: "", mangaCategory: "", autoSyncDays: "0", clientId: "", token: "", connectedAt: "" }, waypage: { repo: "", token: "" }, stremio: { email: "", authKey: "", movieCategory: "", showCategory: "", autoSyncDays: "0", connectedAt: "" }, hardcover: { category: "", autoSyncDays: "open", connectedAt: "", username: "" }, releases: { autoRefreshDays: "0" }, importSkips: {} }; // timelineSort, ledgerSort, backlogSort, currency, mediaCategorySources, mediaCategoryFallbackSources, mediaKeys, steam, anilist, stremio, hardcover, releases — synced
  // Local to this device, not synced. Every key a view reads off state.visual
  // belongs here: loadVisualSettings fills the gaps in a stored blob from this
  // object, so a default declared here is the only one there is — a `||` at
  // the read site is a second copy that can drift from it.
  // maxWidth 0 = stretch.
  const DEFAULT_VISUAL = { monthMinWidth: 180, monthMaxWidth: 0, fontFamily: "system", pollInterval: 30, forceLayout: "none", motion: "on", theme: "default", timelineCoverSize: "small", backlogCoverSize: "big", backlogLayout: "list", timelineLayout: "list", calendarReleases: "show", backlogSummaries: "show", backlogCounts: "split", discoverHideOwned: false, outTodaySheet: "show", ledgerMonthSummary: "show", autoRates: "auto", autoMediaSearch: "button", timelineMonthSummary: "hide", habitsLeftPanel: "show",
    // The Home tab's sections, in order, and the ones turned off (home.js).
    homeSections: ["progress", "upcoming", "scratchpad", "pinned"], homeHidden: [], homeScratchMode: "note", noteLineNumbers: "off", noteTextSize: "medium", noteOpenIn: "read", noteTrelloGroup: "on",
    // One per set-aside band: "always" (a plain rule, never folds), "open"
    // (foldable, starts open) or "collapsed" (foldable, starts folded).
    // Dropped starts folded because it is the band you gave up on; the other
    // two are things you are waiting on and worth seeing.
    backlogFoldEa: "open", backlogFoldUnreleased: "open", backlogFoldDropped: "collapsed",
    disabledViews: [] };
  // Every option is a complete statement about the whole list — "Largest
  // first", not "Amount" plus a direction toggle somewhere else. The control
  // that replaced monthOrder said one thing on its face ("↑ Oldest first")
  // and the opposite in its tooltip ("Showing newest month first"), because
  // one labelled the action and the other the state; a list of finished
  // phrases can't have that problem.
  //
  // Scope differs per view and is part of the option's meaning:
  //   timeline  years, months and rows all run the stated way
  //   ledger    same for the two time options; the amount ones reorder rows
  //             within a month and leave the months newest-first
  //   backlog   within each band (starred, ready, early access, unreleased,
  //             dropped), which stay as they are
  const SORTS = {
    notes: [
      ["newest", i18n.t("Newest first")],
      ["oldest", i18n.t("Oldest first")],
      ["edited", i18n.t("Recently edited")],
    ],
    // A collection of notes (0.204.0): by name, not by date.
    collection: [
      ["title", "A–Z"],
      ["edited", i18n.t("Recently edited")],
      ["newest", i18n.t("Newest first")],
    ],
    timeline: [
      ["newest", i18n.t("Newest first")],
      ["oldest", i18n.t("Oldest first")],
    ],
    ledger: [
      ["newest", i18n.t("Newest first")],
      ["oldest", i18n.t("Oldest first")],
      ["largest", i18n.t("Largest first")],
      ["smallest", i18n.t("Smallest first")],
    ],
    backlog: [
      ["title", i18n.t("Title A–Z")],
      ["added-new", i18n.t("Recently added")],
      ["added-old", i18n.t("Added longest ago")],
      ["release", i18n.t("Release date")],
      ["price", i18n.t("Price, cheapest")],
      ["length", i18n.t("Length, shortest")],
      ["reviews", i18n.t("Reviews, best")],
    ],
  };
  const SORT_VALUES = {
    timeline: SORTS.timeline.map(([v]) => v),
    ledger: SORTS.ledger.map(([v]) => v),
    backlog: SORTS.backlog.map(([v]) => v),
  };

  // The one control, built the same way in all three views so they can't
  // drift apart. `get` and `set` are the view's own accessors rather than a
  // settings key, so a view that later wants its sort somewhere else changes
  // one line. Rebuilt on every render, so its value follows the setting.
  function sortSelect(kind, value, onPick) {
    const sel = document.createElement("select");
    sel.className = "sort-select";
    sel.title = i18n.t("Sort");
    sel.setAttribute("aria-label", i18n.t("Sort"));
    fillSelect(sel, SORTS[kind].map(([v, label]) => ({ value: v, label })), value);
    sel.onchange = () => onPick(sel.value);
    return sel;
  }

  const THEMES = ["light", "nord", "dracula"]; // "default" has no class — it's the bare :root palette
  const FONT_STACKS = {
    system: '"Segoe UI", system-ui, -apple-system, sans-serif',
    serif: 'Georgia, "Times New Roman", serif',
    mono: '"Consolas", "SF Mono", Menlo, monospace',
    rounded: '"Trebuchet MS", Verdana, sans-serif',
  };
  const VISUAL_KEY = "lifelog-visual-settings-v1";
  const PENDING_KEY = "lifelog-pending-sync-v1";
  const UI_KEY = "lifelog-ui-v1";
  // Set once per tab or app run, so only a fresh start opens on Home.
  const STARTED_KEY = "lifelog-started";
  const MEDIA_KEY = "lifelog-media-settings-v1";
  const DEFAULT_MEDIA = {}; // legacy local-only shape; rawgKey/tmdbKey migrated into synced settings on load (see normalize())
  const MEDIA_SOURCE_LABELS = {
    rawg: "RAWG", "rawg-steam-gg": "RAWG",
    steamgriddb: "SteamGridDB", "steamgriddb-steam-gg": "SteamGridDB",
    igdb: "IGDB", "igdb-steam-gg": "IGDB",
    "tmdb-movie": "TMDB", "tmdb-tv": "TMDB",
    "anilist-anime": "AniList", "anilist-manga": "AniList",
    "jikan-anime": "Jikan", "jikan-manga": "Jikan",
    openlibrary: "Open Library", googlebooks: "Google Books", hardcover: "Hardcover", musicbrainz: "MusicBrainz",
    steam: "Steam",
    "nyt-openlibrary": i18n.t("NYT bestsellers"), "nyt-googlebooks": i18n.t("NYT bestsellers"), "nyt-hardcover": i18n.t("NYT bestsellers"),
  };
  const PRIVACY_KEY = "lifelog-privacy-v1";
  // App lock: gates opening the app on this device. Local-only, never synced
  // (a PIN/credential set up on one device wouldn't make sense on another).
  // A PIN is always the base requirement; pinHash/pinSalt: a hash of
  // salt+PIN, so the PIN itself is never stored. credentialId (base64
  // WebAuthn credential id) is an optional addition on top of the PIN, never
  // a replacement for it, so the PIN is always available as a fallback.
  // graceMinutes/lastUnlockAt: if set, a refresh within graceMinutes of the
  // last successful unlock skips the prompt instead of asking again.
  // Since 0.262.0: pinKdf says how pinHash was made ("pbkdf2", or null for
  // the old single SHA-256, which is upgraded on the next right PIN), with
  // pinIter its rounds and pinLen its length;
  // relockMinutes asks again after the app was put away that long (-1:
  // never); fails/lockedUntil are the wrong-guess backoff; bioOnOpen pops
  // the fingerprint / Face ID sheet on open rather than on tap;
  // privacyScreen blanks the app in the app switcher (the phones only);
  // hideWidgets keeps notes and to-dos out of the widgets while locked.
  const DEFAULT_PRIVACY = { enabled: false, pinHash: null, pinSalt: null, pinKdf: null, pinIter: null, pinLen: null, credentialId: null, graceMinutes: 0, lastUnlockAt: 0,
    relockMinutes: 5, fails: 0, lockedUntil: 0, bioOnOpen: true, privacyScreen: false, hideWidgets: false };
  const APP_VERSION = "0.332.0"; // bump with each shipped change so it's visible in Settings

  const CATEGORY_PALETTE = ["#e23b3b", "#e2723b", "#e2b23b", "#9fe23b", "#3be25a", "#3bb2e2", "#5b8cff", "#723be2", "#b23be2", "#e23b72", "#7a8a99"];

  // Every view there is, in the order the tab bar starts in. Settings → Tabs
  // can reorder them (orderedViews below), so anything that walks the tabs
  // left to right — the swipe, the number keys — asks enabledViews().
  // Home sits in the middle (0.306.0): what's going on now, a tab either
  // side of where you start.
  const VIEW_ORDER = ["notes", "timeline", "home", "backlog", "finance"];

  function loadVisualSettings() {
    try {
      const raw = localStorage.getItem(VISUAL_KEY);
      if (!raw) return null;
      const v = Object.assign({ ...DEFAULT_VISUAL }, JSON.parse(raw));
      // 0.158.0 had one setting for Early Access and Unreleased together.
      // 0.159.0 gives every band its own, so the old value becomes the two it
      // used to cover — and is dropped, rather than left as a third answer to
      // a question two other keys now settle.
      if (v.backlogBandFold) {
        v.backlogFoldEa = v.backlogBandFold;
        v.backlogFoldUnreleased = v.backlogBandFold;
        delete v.backlogBandFold;
      }
      // 0.197.0: the To-do mode is gone — its lists are list notes. A saved
      // order that had it keeps opening Notes on the mode it opened on: with
      // three left that's the middle one, so that one is moved there.
      if (v.defaultModes && v.defaultModes.notes === "todo") v.defaultModes = { ...v.defaultModes, notes: "notes" };
      const saved = v.modeOrder && v.modeOrder.notes;
      if (Array.isArray(saved) && saved.includes("todo")) {
        const order = saved.filter((m) => m !== "todo");
        const off = (v.disabledModes && v.disabledModes.notes) || [];
        const on = order.filter((m) => !off.includes(m));
        const land = (v.defaultModes && v.defaultModes.notes) || "notes";
        if (on.length === 3 && on[1] !== land && on.includes(land)) {
          const a = order.indexOf(land), b = order.indexOf(on[1]);
          [order[a], order[b]] = [order[b], order[a]];
        }
        v.modeOrder = { ...v.modeOrder, notes: order };
      }
      return v;
    } catch (e) {}
    return null;
  }
  function saveVisualSettings(v) {
    try { localStorage.setItem(VISUAL_KEY, JSON.stringify(v)); } catch (e) {}
  }
  function saveUiState() {
    try {
      localStorage.setItem(UI_KEY, JSON.stringify({
        view: state.view, notesMode: state.notesMode, timelineMode: state.timelineMode,
        backlogMode: state.backlogMode, financeMode: state.financeMode, scrollY: window.scrollY,
      }));
    } catch (e) {}
  }

  // Restore where you were, translating anything a version before 0.128.2
  // wrote. Stats and Summary were tabs of their own then, and Notes/To-do
  // were modes of the Timeline; each of those is now a (view, mode) pair, so
  // a device that closed on one reopens looking at the same screen rather
  // than at whatever it fell back to. Unrecognised values are dropped rather
  // than trusted — this is the one place a stored string reaches state.view,
  // and a view that doesn't exist renders nothing at all.
  const UI_MIGRATIONS = {
    "stats": { view: "timeline", mode: "stats" },
    "finance-stats": { view: "finance", mode: "summary" },
    // Habits was its own tab for one version (0.171.0) before moving in with
    // Notes. Without this, anyone who left the app on it would find the saved
    // view no longer exists and be dropped back on Notes' first mode.
    "habits": { view: "notes", mode: "habits" },
  };
  // Modes renamed in place. Without this the stored value simply fails the
  // check below and the view falls back to its first mode — which happens to
  // be the same screen here, but on luck rather than on purpose.
  // Covers was a Backlog mode for one version (0.289.0) before becoming a
  // layout under View (0.290.0).
  const MODE_MIGRATIONS = { backlog: { category: "entries", covers: "entries" } };
  function applySavedUi(ui) {
    if (!ui) {
      for (const spec of Object.values(VIEW_MODES)) spec.set(landingMode(spec));
      settleDisabled();
      return;
    }
    let view = ui.view;
    const moved = UI_MIGRATIONS[view];
    if (moved) { view = moved.view; VIEW_MODES[view].set(moved.mode); }
    // Notes and To-do were the Timeline's second and third modes.
    else if (view === "timeline" && (ui.timelineMode === "notes" || ui.timelineMode === "todo")) {
      view = "notes";
      state.notesMode = ui.timelineMode;
    }
    // Boards are a kind of note now (0.204.0): someone who left the app on
    // the Boards mode comes back to them.
    if (ui.notesMode === "boards") {
      ui = { ...ui, notesMode: "notes" };
      state.notesMode = "notes";
      state.noteKinds = new Set(["board"]);
    }
    // The To-do mode is the lists among the notes now (0.197.0): someone who
    // left the app on it comes back to them.
    if (ui.notesMode === "todo" || (ui.view === "timeline" && ui.timelineMode === "todo")) {
      ui = { ...ui, notesMode: "notes" };
      state.notesMode = "notes";
      state.noteKinds = new Set(["list"]);
    }
    if (VIEW_ORDER.includes(view)) state.view = view;
    for (const [key, spec] of Object.entries(VIEW_MODES)) {
      const stored = ui[key === "finance" ? "financeMode" : key + "Mode"];
      const renamed = MODE_MIGRATIONS[key];
      const saved = (renamed && renamed[stored]) || stored;
      // Only where it's still one of that view's modes: "notes" sat in
      // timelineMode until 0.128.2, and setting it now would be a mode the
      // Timeline no longer has. modeIds also excludes anything turned off, so
      // a saved mode you have since disabled falls back the same way.
      if (saved && modeIds(spec).includes(saved) && !(moved && key === moved.view)) spec.set(saved);
    }
    settleDisabled();
  }

  // The trap in letting tabs be turned off: the one you were last on is
  // exactly the one you are most likely to turn off, and restoring it would
  // open the app on a tab that no longer exists — a blank page with no way
  // back. Called after the saved UI is applied and again whenever the
  // setting changes, so there is one answer to "where am I now" rather than
  // one per entry point.
  function settleDisabled() {
    const order = enabledViews();
    if (!order.includes(state.view)) state.view = order[0];
    // Same one level down: a mode you have disabled is not somewhere the app
    // may be sitting. And every tab but the one you're on waits in the mode
    // it opens on — which Settings can have just changed.
    for (const spec of Object.values(VIEW_MODES)) {
      const ids = modeIds(spec);
      if (spec.key !== state.view || !ids.includes(spec.get())) spec.set(landingMode(spec));
    }
  }

  function loadMediaSettings() {
    try {
      const raw = localStorage.getItem(MEDIA_KEY);
      if (raw) return Object.assign({ ...DEFAULT_MEDIA }, JSON.parse(raw));
    } catch (e) {}
    return { ...DEFAULT_MEDIA };
  }
  function saveMediaSettings() {
    try { localStorage.setItem(MEDIA_KEY, JSON.stringify(state.media)); } catch (e) {}
  }

  function loadPrivacySettings() {
    try {
      const raw = localStorage.getItem(PRIVACY_KEY);
      if (raw) return Object.assign({ ...DEFAULT_PRIVACY }, JSON.parse(raw));
    } catch (e) {}
    return { ...DEFAULT_PRIVACY };
  }
  function savePrivacySettings() {
    try { localStorage.setItem(PRIVACY_KEY, JSON.stringify(state.privacy)); } catch (e) {}
  }

  // ---------- app lock: PIN hashing + WebAuthn biometric ----------
  // The PIN's hash, its check and the wait after wrong ones are keel's
  // (src/keel/lock.js); this is where the record is kept, under the names it
  // has had since before keel. 150,000 rounds, not keel's own count: a
  // version from before pinIter was kept would refuse the right PIN if
  // someone went back to it. pinLen names the hash it was counted for, since
  // such a version changes the PIN without touching it.
  const PIN_ITERATIONS = 150000;
  const pinLock = window.Keel.lock.create({
    how: "pbkdf2-text", iterations: PIN_ITERATIONS,
    read() {
      const p = state.privacy;
      if (!p.pinHash) return null;
      const len = p.pinLen && p.pinLen.of === p.pinHash.slice(0, 16) ? p.pinLen.n : 0;
      return { hash: p.pinHash, salt: p.pinSalt, how: p.pinKdf === "pbkdf2" ? "pbkdf2-text" : "sha256-text",
        iter: p.pinIter || PIN_ITERATIONS, len, fails: p.fails, until: p.lockedUntil };
    },
    write(c) {
      const p = state.privacy;
      if (c.hash) Object.assign(p, { pinHash: c.hash, pinSalt: c.salt, pinKdf: "pbkdf2", pinIter: c.iter });
      if (c.len) p.pinLen = { n: c.len, of: p.pinHash.slice(0, 16) };
      p.fails = c.fails; p.lockedUntil = c.until;
      savePrivacySettings();
    },
  });
  function bufToB64(buf) {
    return btoa(String.fromCharCode(...new Uint8Array(buf)));
  }
  function b64ToBuf(b64) {
    return Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
  }
  // In the Android app it's Android's own fingerprint / face sheet, through
  // the native plugin (Biometrics.java): the app's WebView has no WebAuthn —
  // it only serves sites that can prove they belong to the app, and the app's
  // pages come from https://localhost (0.184.0). In a browser, WebAuthn.
  // Either way it's a faster way past the PIN, never a replacement for it.
  const NATIVE_BIOMETRIC = "android-biometric";
  const nativeBiometrics = () => (Platform.native && Platform.plugin("Widgets")) || null;

  // "available", "none-enrolled" (the phone could, but has no fingerprint or
  // face set up) or "unsupported".
  async function biometricState() {
    const W = nativeBiometrics();
    if (W) {
      try { return (await W.biometricState()).state; } catch (e) { return "unsupported"; }
    }
    const web = !!(window.PublicKeyCredential &&
      PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable &&
      (await PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable().catch(() => false)));
    return web ? "available" : "unsupported";
  }
  // Rejects with .cancelled set when someone backed out or chose the PIN,
  // which isn't a failure worth an error message.
  async function nativeBiometricCheck(W, title) {
    const r = await W.authenticate({ title });
    if (r && r.ok) return;
    const err = new Error((r && r.message) || i18n.t("Not verified"));
    err.cancelled = !!r && r.reason === "cancelled";
    throw err;
  }
  async function registerBiometric() {
    const W = nativeBiometrics();
    if (W) {
      // Proving it works once is the setting-up: Android holds the
      // fingerprints, so there's no credential of ours to store.
      await nativeBiometricCheck(W, Platform.ios ? i18n.t("Use Face ID for LifeLog") : i18n.t("Use your fingerprint for LifeLog"));
      return NATIVE_BIOMETRIC;
    }
    const cred = await navigator.credentials.create({
      publicKey: {
        challenge: crypto.getRandomValues(new Uint8Array(32)),
        rp: { name: "LifeLog" },
        user: { id: crypto.getRandomValues(new Uint8Array(16)), name: "lifelog", displayName: "LifeLog" },
        pubKeyCredParams: [{ type: "public-key", alg: -7 }, { type: "public-key", alg: -257 }],
        authenticatorSelection: { authenticatorAttachment: "platform", userVerification: "required" },
        timeout: 60000,
        attestation: "none",
      },
    });
    return bufToB64(cred.rawId);
  }
  async function verifyBiometric(credentialId) {
    const W = nativeBiometrics();
    if (credentialId === NATIVE_BIOMETRIC || W) {
      if (!W || credentialId !== NATIVE_BIOMETRIC) throw new Error(i18n.t("Fingerprint unlock was set up somewhere else — use your PIN"));
      return nativeBiometricCheck(W, i18n.t("Unlock LifeLog"));
    }
    await navigator.credentials.get({
      publicKey: {
        challenge: crypto.getRandomValues(new Uint8Array(32)),
        allowCredentials: [{ id: b64ToBuf(credentialId), type: "public-key" }],
        userVerification: "required",
        timeout: 60000,
      },
    });
  }

  // Whether the last save didn't reach every connected target (e.g. made
  // offline) — persisted so the indicator survives a reload until it syncs.
  function loadPendingSync() {
    try { return localStorage.getItem(PENDING_KEY) === "1"; } catch (e) { return false; }
  }
  function savePendingSync(v) {
    try {
      if (v) localStorage.setItem(PENDING_KEY, "1");
      else localStorage.removeItem(PENDING_KEY);
    } catch (e) {}
  }

  const state = {
    data: emptyData(),
    visual: loadVisualSettings() || { ...DEFAULT_VISUAL },
    media: loadMediaSettings(),
    privacy: loadPrivacySettings(),
    pendingSync: loadPendingSync(),
    view: "timeline",
    // Which of the Backlog's three layouts is showing — "entries" (the
    // default, everything grouped by category), "upcoming" or "discover".
    // Remembered per device like `view`, and see Backlog.MODES for the list.
    backlogMode: "entries",
    // Which mode each of the other three views is in. Every view has them
    // now, and each pairs a list with a second way of looking at the same
    // thing — the entries and their stats, the ledger and its summary — or,
    // for Notes, the two things you write yourself.
    notesMode: "notes",
    financeActiveProjects: new Set(),
    // Which foldable backlog bands are open, keyed "<category>|<band>". In
    // memory rather than in saveUiState on purpose: a fold is a look, not a
    // preference — the preference is the setting that decides what a band
    // starts as (visual.backlogFold*), and coming back should honour that
    // rather than whatever you happened to leave open.
    bandOpen: new Set(),
    timelineMode: "entries",
    financeMode: "entries",
    search: "", // the tab filter; the box's own text is `query` (search.js)
    query: "",
    activeYears: new Set(),
    activeCats: new Set(),
    financeActiveYears: new Set(),
    financeActiveCats: new Set(),
    // The To-do mode's own chips. "" is the general panel, which is a real
    // thing to filter to and so is a real member of this set rather than an
    // absence.
    // Notes' category chips ("" = no category, as above) and the kinds the
    // Notes mode is showing (none = all; "board" alone is the Boards page).
    noteActiveCats: new Set(),
    noteActiveTags: new Set(), // tag chips (Nov 2026), by the tag's name
    noteKinds: new Set(),
    // The Backlog's Show chips (0.285.0): "starred", "bought", "unbought",
    // "alert". They stack.
    backlogShows: new Set(),
    statsYear: null,
    financeStatsYear: null,
    bulk: { active: false, selected: new Set() },
  };
  Dates.bind(() => state.data && state.data.settings);
  // enabledViews is a const further down, so it's asked for late.
  Keys.bind(() => state.data && state.data.settings, () => enabledViews());
  let catColor = {}; // name -> color

  // Applied immediately (before any data load/await) so the right theme,
  // font, layout and force-layout are in place before first paint — these
  // are device-local settings already known synchronously from
  // localStorage, so there's no reason to wait on afterDataChange() and
  // show a flash of the default look first.
  applyMonthLayout();
  applyFont();
  applyTheme();
  applyForceLayout();
  applyMotion();

  function emptyData() {
    return {
      version: 1, categories: [], entries: [], backlog: [], notes: [], accomplishments: {},
      noteCategories: [], habits: [],
      financeCategories: Finance.seedFinanceCategories(), financeEntries: [], recurringExpenses: [],
      projects: [],
      settings: { ...DEFAULT_SETTINGS },
    };
  }

  // ---------- helpers ----------
  const $ = (sel) => document.querySelector(sel);
  // Right to left (<html dir="rtl">, src/language.js) the layout mirrors:
  // "forward" is a swipe to the right and what comes next sits on the left.
  // rtlX(n) is n on screen, negated right to left.
  const rtlX = (n) => (document.documentElement.dir === "rtl" ? -n : n);
  const el = (tag, cls, txt) => {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (txt != null) e.textContent = txt;
    return e;
  };
  const uid = () => "e" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  const ico = (n, c) => window.LifeLogIcons.svg(n, c);
  const reconcile = (...a) => window.LifeLogReconcile.reconcile(...a);
  const adopt = (...a) => window.LifeLogReconcile.adopt(...a);
  // A reused section node has to be refilled through the header and body it
  // was built with, not the ones on the freshly built section object — those
  // belong to a node that is about to be thrown away. Remembered here rather
  // than read back off the DOM so no view has to promise a particular child
  // order.
  const sectionParts = new WeakMap();

  // Makes a non-<button> element keyboard-operable the way a real button is:
  // focusable, announced as a button, and fired by Enter or Space (Space
  // otherwise scrolls the page). Used on the chip-like spans that can't be
  // plain <button>s — the filter chips nest an edit control inside the toggle,
  // so both need to be independently focusable. `handler` runs for a pointer
  // click and for keyboard activation alike; the keyboard path passes the
  // keydown event through, so handlers that stopPropagation() (e.g. the nested
  // ✎ pencil, keeping Enter off the surrounding chip) keep working. `label`
  // sets an aria-label for glyph-only controls whose visible text isn't a name.
  // The [tabindex]:focus-visible rule in styles.css draws the focus ring.
  function activatable(node, handler, label) {
    node.tabIndex = 0;
    node.setAttribute("role", "button");
    if (label) node.setAttribute("aria-label", label);
    node.addEventListener("click", handler);
    node.addEventListener("keydown", (ev) => {
      if (ev.key === "Enter" || ev.key === " ") { ev.preventDefault(); handler(ev); }
    });
    return node;
  }

  // ---------- motion: count-up numbers + view fade-in ----------
  // Mirrors the design system's AnimatedNumber/FadeIn: short, eased-out,
  // no bounce, and skipped entirely under prefers-reduced-motion.
  // Animations off in Settings → Appearance counts as reduced motion too
  // (src/motion.js turns it on and off).
  const prefersReducedMotion = () =>
    document.documentElement.dataset.motion === "off" ||
    !!(window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches);

  const numberAnimCache = new Map();
  // Tweens `node`'s text from the previously-seen value under `key` to `value`
  // (550ms, ease-out-cubic). Non-numeric values (e.g. "Jan") just render as-is.
  function animatedNumberText(node, key, value, formatFn) {
    const prev = numberAnimCache.get(key);
    numberAnimCache.set(key, value);
    if (typeof value !== "number" || prev == null || prev === value || prefersReducedMotion()) {
      node.textContent = formatFn(value);
      return;
    }
    const duration = 550, start = performance.now(), from = prev, to = value;
    node.textContent = formatFn(from); // paint the starting frame immediately, don't wait on the first rAF
    const step = (ts) => {
      const p = Math.min(1, (ts - start) / duration);
      const eased = 1 - Math.pow(1 - p, 3);
      node.textContent = formatFn(from + (to - from) * eased);
      if (p < 1) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  }

  let lastRenderedView = null;
  // Mobile quick-jump nav's current section list and position (see
  // updateJumpNav below) — the list is rebuilt on every render() so it
  // always matches what's actually on screen. The index is tracked as
  // state rather than re-derived from scroll position on every click:
  // window.scrollTo({behavior:"smooth"}) is async, so a quick second tap
  // would otherwise re-measure a scroll animation that hasn't caught up
  // yet and appear to do nothing.
  let jumpSections = [];
  let jumpCurrentIndex = 0; // last settled index — matches what's rendered whenever nothing is animating
  let jumpTargetIndex = 0; // where a tap/swipe has committed to head, even mid-animation — equals jumpCurrentIndex when idle
  let jumpBusy = false; // true while the track is actively transitioning (a step or a drag settling)
  let jumpQueuedDelta = null; // one pending ±1 step to run the instant the current animation finishes
  let jumpScrollRaf = 0; // rAF handle coalescing scroll events into one jump-nav sync per frame
  let jumpProgrammaticScrollUntil = 0; // performance.now() ceiling: ignore scroll-sync while a ◀/▶ jump's own smooth scroll is still settling

  // Lazy section rendering (see renderLazySections below) — the controller
  // for whichever view is currently on screen, so render() can tear down
  // the previous one before building a new one, and jumpScrollTo can force
  // a not-yet-built section to build before scrolling to it.
  let activeLazySections = null;
  // Set by render() right before dispatching to a view: null on a real tab
  // switch (the lazy top section should be index 0), or — on an in-view
  // re-render (add/edit/filter) — a { index, top } snapshot of the section
  // the user is currently parked on (its header's viewport offset before the
  // rebuild). render() force-builds that section eagerly and afterward
  // scrolls it back to the same offset, so the user stays put. A plain
  // absolute-scrollY restore doesn't work here: the lazily-built sections
  // above the anchor collapse to header height on rebuild, so the old
  // scrollY no longer lines up with the same content and gets clamped.
  let scrollAnchor = null;
  // Whether the last render was selecting, and the row a long press just
  // started a selection on (see captureRowAnchor).
  let lastRenderedBulk = false, bulkPressedRow = null, bulkLastId = null;
  // Replays the view-fade-in animation on `root` only when the active view
  // actually changed (not on every in-view re-render, e.g. after an edit).
  let lastRenderedMode = null;
  // The class a mode change has earned, held until the new content actually
  // exists — fadeInOnViewChange runs against an empty container, and a mode
  // change animates the panes rather than the whole of #content (see
  // playPendingModeAnim).
  let pendingModeAnim = "";

  function fadeInOnViewChange(root) {
    const spec = VIEW_MODES[state.view];
    const mode = spec ? spec.get() : "";
    const viewChanged = state.view !== lastRenderedView;
    const prevMode = lastRenderedMode;
    lastRenderedView = state.view;
    lastRenderedMode = mode;
    pendingModeAnim = "";
    if (prefersReducedMotion()) return;
    if (viewChanged) {
      root.classList.remove("view-fade-in");
      void root.offsetWidth; // force reflow so the animation restarts
      root.classList.add("view-fade-in");
      // The animation's fill-mode holds its final `transform` computed value on
      // `root` indefinitely once it ends, which makes `root` a containing block
      // for any `position: fixed` descendant (e.g. the bulk-edit bar) — pinning
      // it to root's box instead of the viewport. Drop the class once the
      // animation finishes so that stops.
      root.addEventListener("animationend", () => root.classList.remove("view-fade-in"), { once: true });
      return;
    }
    if (!spec || mode === prevMode || prevMode == null || suppressModeAnim) return;
    // Direction is read from where you were to where you are, rather than
    // told to us: that way a swipe, a tap on the switch and the Backlog's own
    // mode bar all animate correctly without any of them knowing this exists.
    const ids = modeIds(spec);
    pendingModeAnim = ids.indexOf(mode) < ids.indexOf(prevMode)
      ? "mode-slide-back" : "mode-slide-fwd";
  }

  // A mode change slides its content in from the side it came from — same
  // duration and easing as a view change, on the axis the gesture moved
  // along. #content as a whole, now that the switch lives outside it.
  function playPendingModeAnim(root) {
    if (!pendingModeAnim) return;
    const cls = pendingModeAnim;
    pendingModeAnim = "";
    root.classList.remove(cls);
    void root.offsetWidth; // force reflow so the animation restarts
    root.classList.add(cls);
    // Same reason as view-fade-in's cleanup: a held transform makes `root` a
    // containing block for any fixed descendant.
    root.addEventListener("animationend", () => {
      root.classList.remove(cls);
      // Per-gesture, so it can't leak into the next mode change: a button
      // press after a swipe must get the small default travel again.
      root.style.removeProperty("--mode-enter-x");
    }, { once: true });
  }

  // The modes each view can be swiped between, listed in the order their own
  // switch shows them so a swipe and a tap on the bar agree about what comes
  // next. Every view is here now: each of the other three pairs a list with a
  // second reading of the same data, and Notes pairs the two things you write
  // yourself. The first of each pair is what the tab lands on.
  // Each mode is [id, label, icon]. A tab's first mode carries the tab's own
  // icon, so the fan and the menu both read as "this tab, and its other ways
  // of looking at the same thing".
  const VIEW_MODES = {
    notes: {
      key: "notes",
      // The three things you keep yourself, as opposed to the things you
      // log: what you wrote, what you mean to do once, and what you mean to
      // keep doing. Habits was briefly its own tab (0.171.0) and reads
      // better here — see NOTES.md.
      // The To-do mode's lists became list notes in 0.197.0.
      // Boards were a third mode until 0.204.0; they're a kind of note now.
      modes: [["notes", i18n.t("Notes"), "notebook-text"], ["habits", i18n.t("Habits"), "square-check-big"]],
      // The only view whose two modes don't show the same chips: the years
      // come from the notes themselves, and a to-do has neither a year worth
      // filtering nor a category. So here the filterbar is part of the
      // content and travels with it — see placeFilterbar.
      chipsVaryByMode: true,
      get: () => state.notesMode,
      set: (m) => { state.notesMode = m; },
    },
    timeline: {
      key: "timeline",
      modes: [["entries", i18n.t("Log"), "list"], ["stats", i18n.t("Stats"), "chart-pie"]],
      get: () => state.timelineMode,
      set: (m) => { state.timelineMode = m; },
    },
    backlog: {
      key: "backlog",
      // Read off backlog.js's own bar rather than restated here: two lists
      // would be two orders waiting to disagree about what a swipe lands on.
      modes: Backlog.MODES,
      get: () => state.backlogMode,
      set: (m) => { state.backlogMode = m; },
    },
    finance: {
      key: "finance",
      modes: [["entries", i18n.t("Expenses"), "receipt"], ["summary", i18n.t("Summary"), "chart-pie"], ["invest", i18n.t("Investments"), "trending-up"]],
      get: () => state.financeMode,
      set: (m) => { state.financeMode = m; },
    },
  };
  // ---------- the order of tabs and modes, and where a tab opens ----------
  // Settings → Tabs (0.188.0). Both orders belong to this device, like
  // turning tabs off. A saved order is a preference, never the list of what
  // exists: ids it names that no longer exist are dropped, and anything it
  // doesn't name (a mode added since) goes on the end.
  //
  // A tab with three modes opens on the middle one, so the other two are a
  // swipe either side of where you land; choosing another default in Settings
  // moves that one to the middle. The out-of-the-box orders put the mode each
  // tab has always opened on in the middle, so nothing opens differently
  // until you change it. With two modes the default is simply the one you
  // choose, the first until you do.
  const DEFAULT_MODE_ORDER = { notes: ["habits", "notes"], backlog: ["upcoming", "entries", "discover"] };
  // With more than three there's no middle — and with fewer, the first may
  // not be the one it has always opened on — so a tab opens on your choice
  // or, until you make one, on this.
  const DEFAULT_LANDING = { notes: "notes" };
  const mergeOrder = (saved, all) => {
    const known = [...new Set((saved || []).filter((x) => all.includes(x)))];
    return known.concat(all.filter((x) => !known.includes(x)));
  };
  // Home leads the bar on a computer and sits in the middle of the phone's
  // bottom bar (Daniel, 2026-11-06). A saved order from before Home existed
  // gets it in that same place, not tacked on at the end; an order saved
  // with Home in it is kept as it is.
  const homeFirst = () => !isMobileLayout();
  const orderedViews = () => {
    const saved = state.visual.viewOrder;
    if (Array.isArray(saved) && saved.length && !saved.includes("home")) {
      const known = mergeOrder(saved, VIEW_ORDER.filter((v) => v !== "home"));
      if (homeFirst()) return ["home", ...known];
      const off = state.visual.disabledViews || [];
      const on = known.filter((v) => !off.includes(v));
      const at = on.length ? known.indexOf(on[Math.floor((on.length - 1) / 2)]) + 1 : 0;
      return [...known.slice(0, at), "home", ...known.slice(at)];
    }
    return mergeOrder(saved, homeFirst() ? ["home", ...VIEW_ORDER.filter((v) => v !== "home")] : VIEW_ORDER);
  };
  const orderedModes = (spec) => {
    const saved = (state.visual.modeOrder || {})[spec.key] || DEFAULT_MODE_ORDER[spec.key];
    return mergeOrder(saved, spec.modes.map(([id]) => id)).map((id) => spec.modes.find(([m]) => m === id));
  };
  function landingMode(spec) {
    const ids = modeIds(spec);
    if (ids.length === 3) return ids[1];
    const chosen = (state.visual.defaultModes || {})[spec.key];
    if (ids.includes(chosen)) return chosen;
    // Not only past three: with the To-do mode gone (0.197.0) and Boards
    // turned off, Notes has two, and its first is Habits.
    return ids.includes(DEFAULT_LANDING[spec.key]) ? DEFAULT_LANDING[spec.key] : ids[0];
  }
  // Shift and a tab's number goes to its other mode: the one after where it
  // opens, so with two modes it is simply the other one.
  function otherMode(spec) {
    const ids = modeIds(spec);
    if (ids.length < 2) return null;
    return ids[(ids.indexOf(landingMode(spec)) + 1) % ids.length];
  }

  // ---------- turning tabs and modes off ----------
  // Not everyone wants four tabs. Someone using this as a ledger should be
  // able to have Finance and nothing else; someone who only journals
  // shouldn't carry the Backlog's chrome. Same one level down — Timeline
  // without Stats, Notes without the to-do list.
  //
  // Everything downstream goes through these two rather than through
  // VIEW_ORDER and spec.modes directly, which is what keeps the tab bar, the
  // swipe, the mode fan, the dots, the shortcuts and the search badges from
  // each needing to remember the rule separately.
  //
  // Both refuse to return nothing. A UI with no tabs is not a preference,
  // it is a bricked app — Settings stops you turning the last one off, and
  // this is the second line of defence for a hand-edited or synced-in value.
  const enabledViews = () => {
    const off = state.visual.disabledViews || [];
    const order = orderedViews();
    const on = order.filter((v) => !off.includes(v));
    return on.length ? on : order;
  };
  const viewEnabled = (v) => enabledViews().includes(v);
  // Asked by the other modules before they offer a way into a mode — see
  // journal.js's heatmap, whose cells jump to the Timeline's Entries mode.
  const modeEnabled = (v, m) => {
    const spec = VIEW_MODES[v];
    return !!spec && viewEnabled(v) && modeIds(spec).includes(m);
  };

  // The modes of one view that are actually reachable, as [id, label, icon]
  // triples — the fan, the tab menu and the dots all want the labels too.
  const modeEntries = (spec) => {
    const off = (state.visual.disabledModes || {})[spec.key] || [];
    const all = orderedModes(spec);
    const on = all.filter(([id]) => !off.includes(id));
    return on.length ? on : all;
  };
  const modeIds = (spec) => modeEntries(spec).map(([id]) => id);
  // Habits has no VIEW_MODES entry on purpose: it is one screen, so there is
  // nothing to switch between, no dots under its tab and no mode swipe. Every
  // reader here already copes with a view that has no spec — Stats and
  // Summary were the same before they became modes.

  // The mode switch for whichever view is showing. Rendered before that view
  // draws, because a view's own empty state returns early — a switch rendered
  // inside it would strand a new user in a mode with no way out of it. The
  // Backlog keeps its own (renderBacklogModeBar), which carries the
  // Pick-random button beside the switch.
  // Sliding the year and category chips sideways during a mode change only
  // says something where the chips actually differ between the modes. They
  // don't in Timeline, the Backlog or the Ledger — each of those filters both
  // its modes by the same things — so there the bar is chrome above the
  // content and holds still while the content moves under it. Notes is the
  // exception (see chipsVaryByMode), and keeps it inside.
  function placeFilterbar() {
    const bar = $("#filterbar");
    const content = $("#content");
    const spec = VIEW_MODES[state.view];
    const inContent = Boolean(spec && spec.chipsVaryByMode);
    if (inContent) {
      if (bar.parentNode !== content) content.insertBefore(bar, $("#modeSlot"));
    } else if (bar.parentNode !== $("#filterSlot")) {
      $("#filterSlot").appendChild(bar);
    }
    bar.classList.toggle("is-chrome", !inContent);
    content.classList.toggle("no-filters", !inContent);
  }

  // Modes wrap (0.177.0): past the last is the first again, so you can keep
  // swiping one way round. The tab bar's own swipe still stops at its ends —
  // four tabs are a row you can see; a view's modes are a small loop you
  // can't, and hitting a wall there only meant turning round.
  function cycleMode(delta) {
    const next = modeNeighbour(delta);
    if (!next) return;
    VIEW_MODES[state.view].set(next);
    commitModeChange();
  }

  // Everything a mode change has to refresh besides the content itself: both
  // chip rows describe whichever mode is on screen (see years() and
  // buildCatFilter), so they're rebuilt before the render that reads them.
  function commitModeChange() {
    // A selection belongs to the list it was made in, so it ends with that
    // list — the same rule switchToView applies to a tab change. Without it
    // the Notes view's two modes share one: select notes, switch to To-do,
    // and bulk mode is still on with nothing on screen that can cancel it.
    state.bulk.active = false;
    state.bulk.selected.clear();
    buildYearFilter();
    buildCatFilter();
    buildProjectFilter();
    render();
    saveUiState();
  }

  // ---------- the mode fan ----------
  // On a phone the mode switch isn't on the page at all: press and hold the
  // tab and its other modes rise out of it, still under your thumb, and you
  // slide up to the one you want and let go. A plain tap is the tab's
  // default mode, so the common case costs nothing and the rest is one
  // gesture in the place your hand already is.
  const MODE_FAN_MS = 420;
  let modeFan = null;
  // A long-press ends in a pointerup that the browser then turns into a
  // click on the tab. Without this the fan's own choice would be immediately
  // overruled by the tab's tap behaviour. It's cleared on the next press
  // rather than only when a click arrives: releasing on a fan item is a
  // release somewhere other than the tab, so no click follows it at all and
  // the flag would sit latched and eat the next genuine tap.
  let fanConsumedClick = false;
  // The press that may become a fan: where it started, and the timer that
  // decides it held long enough.
  let holdTimer = null, holdFrom = null;
  const cancelHold = () => { clearTimeout(holdTimer); holdTimer = null; holdFrom = null; };

  // Pressing a tab you aren't on takes you there. No mode to set: an
  // inactive tab is already sitting in its own mode, because switchToView
  // put it back there on the way out. Returns false when that tab is the one
  // you're already on, which is the caller's cue that this press means
  // something else.
  function activateTab(view) {
    if (view === state.view) return false;
    switchToView(view);
    return true;
  }

  // Tapping the tab you're already on, already at the top, steps to its next
  // mode. Unlike a swipe this wraps: a swipe has a direction and the ends
  // are the ends, but a tap doesn't, and stopping at the last mode would
  // make the tap go dead exactly where you'd tap again.
  function stepMode() {
    const spec = VIEW_MODES[state.view];
    if (!spec) return;
    const ids = modeIds(spec);
    const i = ids.indexOf(spec.get());
    if (i < 0) return;
    spec.set(ids[(i + 1) % ids.length]);
    commitModeChange();
  }
  // Smooth scrolling means "at the top" is rarely exactly zero.
  const AT_TOP_SLOP = 4;

  function openModeFan(tab, spec) {
    // Onto the whole bottom bar rather than the tab row, so the options rise
    // clear of the jump-nav strip above it instead of landing on top of it.
    const bar = $("#topbarBottom");
    if (!bar) return;
    const fan = el("div", "mode-fan");
    // Centred on the tab: a label like "Next releases" needs more room than
    // a quarter of the screen, and the finger is coming up the middle anyway.
    const centre = tab.offsetLeft + tab.offsetWidth / 2;
    // Column-reverse in CSS, so the first mode sits nearest the tab: the
    // shortest slide reaches what a plain tap would have given you, and each
    // longer one reaches the next.
    for (const [id, label, icon] of modeEntries(spec)) {
      const item = el("div", "mode-fan-item");
      item.dataset.mode = id;
      if (icon) item.appendChild(el("span", "mode-ico")).appendChild(ico(icon));
      item.appendChild(document.createTextNode(label));
      fan.appendChild(item);
    }
    fan.style.left = centre + "px";
    bar.appendChild(fan);
    // Centring on an edge tab would put half of "Summary" off the screen, so
    // once it has been measured the fan slides back inside — still pointing
    // at its tab, just no longer centred on it. Read after append and
    // written before paint, so nothing shows in the wrong place first.
    const room = bar.clientWidth, w = fan.offsetWidth, pad = 8;
    const clamped = Math.min(Math.max(centre, w / 2 + pad), room - w / 2 - pad);
    if (clamped !== centre) fan.style.left = clamped + "px";
    // The tab's view is kept too: long-pressing a tab you aren't on is a
    // perfectly ordinary thing to do, and it has to land you in that view.
    modeFan = { fan, spec, view: tab.dataset.view, armed: null };
    requestAnimationFrame(() => fan.classList.add("is-open"));
  }

  // ---------- the tab menu (desktop) ----------
  // The desktop equivalent of the fan: hover a tab and its modes drop out of
  // it. Same idea as the phone's — the modes belong to the tab, not to a row
  // of buttons above the content — and it costs the page nothing when you
  // aren't asking. Hover-only, so it never appears on a touch device, where
  // the fan is the answer instead.
  let tabMenu = null;
  let tabMenuCloseTimer = null;
  let tabMenuOpenTimer = null;
  function closeTabMenu() {
    clearTimeout(tabMenuCloseTimer);
    tabMenuCloseTimer = null;
    clearTimeout(tabMenuOpenTimer);
    tabMenuOpenTimer = null;
    if (tabMenu) { tabMenu.remove(); tabMenu = null; }
  }
  // The pointer crosses the bar on its way to the search box, Add or the
  // page itself, and a menu dropping out of every tab it passed over read as
  // flicker (0.264.2). So the first menu waits for the pointer to settle;
  // once one is open, moving along the bar swaps it at once, like a menubar.
  const TAB_MENU_DELAY = 200;
  function hoverTab(tab) {
    clearTimeout(tabMenuOpenTimer);
    tabMenuOpenTimer = null;
    if (tabMenu) { openTabMenu(tab); return; }
    tabMenuOpenTimer = setTimeout(() => { tabMenuOpenTimer = null; openTabMenu(tab); }, TAB_MENU_DELAY);
  }
  function leaveTab() {
    clearTimeout(tabMenuOpenTimer);
    tabMenuOpenTimer = null;
    scheduleTabMenuClose();
  }
  // A beat's grace on the way out: the pointer crosses a hair of the tab's
  // own padding travelling from the tab into the menu, and closing on that
  // would make the menu unreachable.
  function scheduleTabMenuClose() {
    clearTimeout(tabMenuCloseTimer);
    tabMenuCloseTimer = setTimeout(closeTabMenu, 160);
  }
  function fillTabMenu(menu, tab, spec) {
    menu.replaceChildren();
    for (const [id, label, icon] of modeEntries(spec)) {
      const item = el("button", "tab-menu-item");
      item.type = "button";
      if (icon) item.appendChild(el("span", "mode-ico")).appendChild(ico(icon));
      item.appendChild(document.createTextNode(label));
      // Only ever "the one you're in" on the tab you're on: the mark would
      // otherwise claim a mode that opening the tab is about to reset.
      const current = tab.dataset.view === state.view && spec.get() === id;
      item.classList.toggle("is-on", current);
      item.onclick = (ev) => {
        ev.stopPropagation();
        closeTabMenu();
        spec.set(id);
        if (tab.dataset.view !== state.view) switchToView(tab.dataset.view);
        else commitModeChange();
      };
      menu.appendChild(item);
    }
  }
  function openTabMenu(tab) {
    const spec = VIEW_MODES[tab.dataset.view];
    if (!spec || isMobileLayout()) return;
    clearTimeout(tabMenuCloseTimer);
    tabMenuCloseTimer = null;
    if (tabMenu && tabMenu.dataset.view === tab.dataset.view) return;
    // One menu, moved along the bar rather than rebuilt: a swap used to
    // remove the open menu and fade a new one in from nothing, so every tab
    // the pointer crossed was a blink off and on (0.273.0). Only the first
    // open animates.
    const fresh = !tabMenu;
    const menu = tabMenu || el("div", "tab-menu");
    menu.dataset.view = tab.dataset.view;
    fillTabMenu(menu, tab, spec);
    // Into the tab, not the bar: .tab is the positioned ancestor here, so
    // top/left land on the tab and min-width can mean "at least as wide as
    // the tab" rather than as wide as the whole nav. Being the tab's child is
    // also what keeps it open: the bar's pointerleave doesn't fire while
    // the pointer is over the menu. The menu had enter/leave listeners of its
    // own until 0.264.2, and its leave fired on the way back up into the tab,
    // closing the menu under a pointer that was still on the tab.
    tab.appendChild(menu);
    tabMenu = menu;
    // Pulled back inside if the last tab's menu would run off the window —
    // the same problem the fan has at the edge of a phone screen.
    menu.style.left = "";
    const over = menu.getBoundingClientRect().right - (window.innerWidth - 8);
    if (over > 0) menu.style.left = -over + "px";
    if (fresh) requestAnimationFrame(() => menu.classList.add("is-open"));
  }

  // Whichever option the finger is over right now, lit so you can see what
  // letting go would choose.
  function armModeFanAt(x, y) {
    if (!modeFan) return;
    const under = document.elementFromPoint(x, y);
    const item = under && under.closest ? under.closest(".mode-fan-item") : null;
    modeFan.armed = item ? item.dataset.mode : null;
    for (const child of modeFan.fan.children) {
      child.classList.toggle("is-armed", child === item);
    }
  }

  // Released: take whatever was armed, or nothing if the finger came back
  // down to the tab. Either way the fan goes and the click that follows is
  // swallowed.
  function closeModeFan() {
    if (!modeFan) return;
    const { fan, spec, view, armed } = modeFan;
    modeFan = null;
    fan.remove();
    fanConsumedClick = true;
    // Letting go without landing on an option still means you pressed the
    // tab, so it goes there if it's a tab you weren't on. On the tab you
    // were already on it does nothing at all: backing out of the fan is a
    // decision not to move, and neither a tap's scroll-to-top nor its step
    // through the modes is somewhere an abandoned gesture should dump you.
    if (!armed) { activateTab(view); return; }
    if (spec.get() === armed && view === state.view) return;
    spec.set(armed);
    // Picking a mode off another tab's fan means going there: switchToView
    // does the same rebuild commitModeChange does, plus the view change
    // itself, and the click that would normally have taken us has already
    // been swallowed above.
    if (view !== state.view) switchToView(view);
    else commitModeChange();
  }

  // ---------- swiping between modes: a pager ----------
  // The page follows the finger, and the mode it's heading for sits right
  // beside it — the two travel as one strip, and on release the strip
  // finishes the turn or springs back. Until 0.177.0 the page slid off and
  // faded to nothing, and the new mode came in afterwards from a short way
  // off: an exit, a blank beat and a separate entrance, which read as a
  // glitch rather than a page turning.
  //
  // What sits beside it while the finger is down is a snapshot, not a live
  // render: render() owns the whole page (tabs, filters, scroll position,
  // lazy sections) and can't draw a second mode next to the first. The
  // snapshot is that mode as you last swiped away from it or, the first
  // time, its name and icon. On release the real render takes its place in
  // the same spot, so the strip always lands on the true page. Any render
  // that isn't a mode change (an edit, a filter, a sync) may have changed
  // what the other modes show, so it drops the snapshots.
  let modeDrag = null;      // { delta, offset, rect, peek } while a finger is down
  let modeTurning = false;  // the release animation is running
  let suppressModeAnim = false;
  const MODE_STRIP_MS = 280;
  const MODE_GAP = 16;
  const MODE_EASE = "cubic-bezier(.22,1,.36,1)";
  const modeSnapshots = new Map(); // "view:mode" → a detached copy of #content

  function modeNeighbour(delta) {
    const spec = VIEW_MODES[state.view];
    if (!spec) return null;
    const ids = modeIds(spec);
    const i = ids.indexOf(spec.get());
    if (i < 0 || ids.length < 2) return null;
    return ids[(i + delta + ids.length) % ids.length];
  }

  function clearModeDragStyle(c) {
    c.style.transition = "";
    c.style.transform = "";
    c.style.opacity = "";
  }

  // A fixed, clipped layer lined up with #content's box — where snapshots of
  // other modes are drawn. Appended last so the real page's ids resolve
  // first, and inert so nothing in a picture of a page can be clicked.
  function modeLayer(rect) {
    const layer = el("div", "mode-layer");
    layer.setAttribute("aria-hidden", "true");
    layer.inert = true;
    layer.style.left = rect.left + "px";
    layer.style.width = rect.width + "px";
    document.body.appendChild(layer);
    return layer;
  }

  function copyOfContent() {
    const copy = $("#content").cloneNode(true);
    clearModeDragStyle(copy);
    copy.classList.remove("view-fade-in", "mode-slide-fwd", "mode-slide-back");
    return copy;
  }

  // The mode being swiped towards: its snapshot, placed where the page will
  // sit once it's the current one (render lands a mode change at the top),
  // or its name and icon if it hasn't been visited yet.
  function makePeek(mode, rect, delta) {
    const layer = modeLayer(rect);
    const pageTop = rect.top + window.scrollY;
    const snap = modeSnapshots.get(state.view + ":" + mode);
    if (snap) {
      const copy = snap.cloneNode(true);
      copy.style.top = pageTop + "px";
      layer.appendChild(copy);
    } else {
      const entry = VIEW_MODES[state.view].modes.find(([id]) => id === mode) || [mode, mode, ""];
      // Against the edge that comes into view first: a centred label sits
      // in the half of the neighbour you haven't uncovered yet, and a
      // drag that stops short never shows it at all.
      const label = el("div", "mode-peek-label");
      label.dataset.side = rtlX(delta) > 0 ? "right" : "left";
      label.style.top = Math.max(pageTop, 0) + 72 + "px";
      const peekIcon = el("span", "mode-peek-icon");
      if (entry[2]) peekIcon.appendChild(ico(entry[2]));
      label.appendChild(peekIcon);
      label.appendChild(el("span", "mode-peek-name", entry[1]));
      layer.appendChild(label);
    }
    return layer;
  }

  function modeDragMove(dx) {
    if (!VIEW_MODES[state.view] || modeTurning) return;
    const c = $("#content");
    const delta = rtlX(dx) < 0 ? 1 : -1;
    if (!modeDrag) modeDrag = { rect: c.getBoundingClientRect() };
    if (modeDrag.delta !== delta) {
      // Changed direction mid-drag: the other neighbour.
      if (modeDrag.peek) modeDrag.peek.remove();
      const target = modeNeighbour(delta);
      modeDrag.delta = delta;
      modeDrag.peek = target ? makePeek(target, modeDrag.rect, delta) : null;
    }
    // A view with one mode has nowhere to go: the page gives a little and stops.
    const offset = modeDrag.peek ? dx : dx * 0.25;
    modeDrag.offset = offset;
    c.style.transition = "none";
    c.style.transform = "translateX(" + offset + "px)";
    if (modeDrag.peek) {
      modeDrag.peek.firstChild.style.transform = "translateX(" + (offset + rtlX(delta) * (modeDrag.rect.width + MODE_GAP)) + "px)";
    }
  }

  // Didn't go far enough: the strip springs back, and the peek with it.
  function modeDragSettle() {
    if (!modeDrag) return;
    const { delta, peek, rect } = modeDrag;
    modeDrag = null;
    const c = $("#content");
    const t = "transform .22s " + MODE_EASE;
    c.style.transition = t;
    c.style.transform = "";
    if (peek) {
      peek.firstChild.style.transition = t;
      peek.firstChild.style.transform = "translateX(" + rtlX(delta) * (rect.width + MODE_GAP) + "px)";
    }
    setTimeout(() => {
      if (!modeDrag) c.style.transition = "";
      if (peek) peek.remove();
    }, 240);
  }

  // Committed: the page as it was goes into a layer at the offset it had
  // reached, the real next mode renders into #content right beside it, and
  // the two move together until the new one is home.
  function modeDragCommit(delta) {
    const target = modeNeighbour(delta);
    if (!target || modeTurning) { modeDragSettle(); return; }
    const c = $("#content");
    const drag = modeDrag || { rect: c.getBoundingClientRect(), offset: 0 };
    modeDrag = null;
    if (drag.peek) drag.peek.remove();
    const step = drag.rect.width + MODE_GAP;
    const offset = drag.offset || 0;

    const leaving = copyOfContent();
    modeSnapshots.set(state.view + ":" + VIEW_MODES[state.view].get(), leaving.cloneNode(true));
    if (prefersReducedMotion()) {
      clearModeDragStyle(c);
      cycleMode(delta);
      return;
    }
    const ghost = modeLayer(drag.rect);
    leaving.style.top = drag.rect.top + "px";
    leaving.style.transform = "translateX(" + offset + "px)";
    ghost.appendChild(leaving);

    suppressModeAnim = true;
    c.style.transition = "none";
    c.style.transform = "translateX(" + (offset + rtlX(delta) * step) + "px)";
    try { cycleMode(delta); } finally { suppressModeAnim = false; }

    modeTurning = true;
    void c.offsetWidth;
    const t = "transform " + MODE_STRIP_MS + "ms " + MODE_EASE;
    c.style.transition = t;
    c.style.transform = "translateX(0px)";
    leaving.style.transition = t;
    leaving.style.transform = "translateX(" + (-rtlX(delta) * step) + "px)";
    setTimeout(() => {
      ghost.remove();
      clearModeDragStyle(c);
      modeTurning = false;
    }, MODE_STRIP_MS + 30);
  }

  // Shared by the tab click handler and the mobile tab-bar swipe gesture.
  // Silently ignores an invalid/out-of-range view (e.g. swiping past the
  // first or last tab) instead of switching to nothing.
  function switchToView(view) {
    if (!view || !viewEnabled(view)) return;
    // Leaving a view puts it back in its own mode. That's what makes the
    // dots under an inactive tab honest: they'd otherwise show the mode it
    // was left in while a tap on it landed somewhere else. The one owner of
    // that rule, so nothing else has to remember to reset anything — the fan
    // sets the *incoming* view's mode and is untouched by this.
    const leaving = VIEW_MODES[state.view];
    if (leaving && view !== state.view) leaving.set(landingMode(leaving));
    state.view = view;
    state.bulk.active = false;
    state.bulk.selected.clear();
    // Opening the Notebook brings its Trello lists up to date.
    if (view === "notes") Trello.freshen();
    buildYearFilter();
    buildCatFilter();
    buildProjectFilter();
    render();
    saveUiState();
  }

  function rebuildColorMap() {
    catColor = {};
    for (const c of state.data.categories) catColor[c.name] = c.color;
  }
  const colorOf = (name) => catColor[name] || "#7a8a99";

  // Placeholder for entries/backlog items with no cover art (or a broken
  // cover URL) — tinted to the item's category so it's not just a blank box.
  function emptyCoverEl(cls, category) {
    const span = el("span", cls);
    span.appendChild(ico("image"));
    const color = colorOf(category);
    span.style.background = color + "22";
    span.style.color = color;
    return span;
  }

  // A Timeline row's category chip (0.293.0): as a label across the bottom
  // of a big cover, so the row is no taller than it; under a small one; or
  // beside the title when `side` is the row itself (covers off, or a month
  // row with small covers).
  function placeCatChip(side, chip) {
    if (!side.classList.contains("etn-side")) { side.appendChild(chip); return; }
    if (state.visual.timelineCoverSize !== "big") { side.appendChild(chip); return; }
    side.classList.add("on-cover");
    side.appendChild(el("span", "etn-label")).appendChild(chip);
  }

  // A sheet's cover (0.282.4). An item with no art, or a dead link, gets a
  // block tinted to its category like a row's placeholder, so the links,
  // scores and times sit where they would on a cover and every sheet reads
  // the same. paint(true) lays them out on it; the tint follows the
  // category picker. A plain item, linked to no source, has nothing to put
  // on one and keeps the sheet without it.
  function setSheetCover(coverDiv, img, url, catSelect, linked, paint) {
    const box = coverDiv.querySelector(".modal-cover");
    const tint = () => {
      const color = box.classList.contains("is-blank") ? colorOf(catSelect.value) : "";
      box.style.background = color && color + "22";
      box.style.color = color;
    };
    if (!catSelect.dataset.tintsCover) { catSelect.dataset.tintsCover = "1"; catSelect.addEventListener("change", tint); }
    const blank = () => {
      img.onerror = null; img.style.display = "none"; img.removeAttribute("src");
      if (!linked) { coverDiv.hidden = true; return paint(false); }
      box.classList.add("is-blank");
      if (!box.querySelector(".modal-cover-blank")) { const mark = el("span", "modal-cover-blank"); mark.appendChild(ico("image")); box.prepend(mark); }
      tint();
      coverDiv.hidden = false;
      paint(true);
    };
    box.classList.remove("is-blank"); tint();
    if (!url) return blank();
    img.style.display = ""; img.onerror = blank; img.src = url;
    coverDiv.hidden = false;
    paint(true);
  }

  // A row's cover art, lazy, falling back to the placeholder on a broken URL
  // instead of collapsing the space it held. One still on its way fades in
  // rather than popping; one the browser already has shows at once, so a
  // re-render doesn't flash every cover on the page.
  function coverEl(src, alt, cls, category) {
    const img = document.createElement("img");
    img.loading = "lazy"; img.decoding = "async";
    img.alt = alt; img.className = cls;
    img.onerror = () => { img.replaceWith(emptyCoverEl(cls + " cover-empty", category)); };
    // At the size it's drawn rather than the art's own (thumbs.js); a list
    // row's cover is the small kind.
    if (window.LifeLogThumbs) window.LifeLogThumbs.fit(img, src, /\b(cover-sm|cover-lg|etn-cover|cal-cover)\b/.test(cls));
    else img.src = src;
    if (!img.complete || img.dataset.thumbFor) {
      img.classList.add("cover-loading");
      img.addEventListener("load", () => img.classList.remove("cover-loading"), { once: true });
    }
    return img;
  }

  // The year chips filter whatever the Journal side is currently showing, so
  // in Notes mode they're the years the notes fall in — otherwise a note
  // written in a year you logged nothing in would have no chip to survive.
  function years() {
    // A checklist has no years worth filtering — hiding an undone to-do
    // because you tapped a year chip would be a trap, not a filter.
    if (state.view === "notes") return state.notesMode === "notes" ? Notes.noteYears() : [];
    const ys = new Set(state.data.entries.map((e) => e.year));
    return [...ys].sort((a, b) => b - a);
  }

  function getFiltered() {
    const q = state.search.trim().toLowerCase();
    const yf = state.activeYears;
    const cf = state.activeCats;
    return state.data.entries.filter((e) => {
      if (yf.size && !yf.has(e.year)) return false;
      if (cf.size && !cf.has(e.category)) return false;
      if (q && !e.title.toLowerCase().includes(q) && !(e.notes || "").toLowerCase().includes(q) && !(e.author || "").toLowerCase().includes(q)) return false;
      return true;
    });
  }

  // A message, and optionally the one thing to do about it. The action is for
  // a change big enough that the next thought is "wait, no" — a habit
  // backfill writes sixty days in one press, and until 0.173.0 the only way
  // back was sixty taps. It is the app's only undo, deliberately: it lasts as
  // long as the toast does, which is as long as "wait, no" takes.
  //
  // Toasts stack (0.267.1): one arriving while another is up goes in below
  // it instead of replacing it, and each leaves on its own clock. The newest
  // is always #toast, so there is one place to read "what did it just say".
  const TOAST_MAX = 3;
  function toast(msg, isErr, action) {
    let t = $("#toast");
    if (!t.hidden) {
      const up = [...document.querySelectorAll("#noticeStack > .toast:not([hidden])")];
      up.slice(0, Math.max(0, up.length - TOAST_MAX + 1)).forEach(dismissToast);
      // Only the newest keeps its Undo: an older one would undo past the
      // change that came after it.
      t.removeAttribute("id");
      // An action that changes nothing by itself (Find in folder, 0.297.0)
      // leaves the one before it its Undo.
      if (!(action && action.keepEarlier)) t.querySelectorAll(".toast-action").forEach((b) => b.remove());
      const next = el("div", "toast");
      next.id = "toast";
      t.after(next);
      t = next;
    }
    t.textContent = "";
    t.appendChild(el("span", null, msg));
    if (action) {
      const b = el("button", "toast-action", action.label);
      b.type = "button";
      b.onclick = () => { dismissToast(t); action.onClick(); };
      t.appendChild(b);
    }
    t.className = "toast" + (isErr ? " err" : "");
    t.hidden = false;
    // A screen reader hears it from the live region, which is never hidden
    // (content added to a hidden node isn't announced). Cleared first so
    // the same message twice is read twice.
    const live = $("#toastLive");
    if (live) { live.textContent = ""; requestAnimationFrame(() => { live.textContent = msg; }); }
    clearTimeout(t._t);
    t._t = setTimeout(() => dismissToast(t), action ? 8000 : isErr ? 6000 : 2600);
  }
  // An older toast leaves the page once it has faded; the newest stays as
  // the hidden #toast the next one reuses.
  function dismissToast(t) {
    clearTimeout(t._t);
    t.hidden = true;
    if (t.id !== "toast") setTimeout(() => { if (t.hidden) t.remove(); }, 250);
  }

  // Snapshot of state.data as of the last persist(), used only to detect
  // (via LifeLogMerge.stampChangedItems) which items changed since then — so
  // every real edit gets an accurate updatedAt without threading a manual
  // "touch" call through every mutation site in the app. Seeded once data
  // first loads (see init()) and refreshed on every persist().
  let lastPersistedSnapshot = null;
  // In flight while boot's background reconcile is running; see persist().
  let firstReconcile = null;

  // ---- saves are coalesced (0.180.0) ----
  // persist() used to write everywhere at once, and to GitHub that is a
  // commit: ten habit ticks were ten commits in a few seconds, an API key
  // typed into Settings was a commit per keystroke, and all of them raced
  // each other against the same sha. That is how GitHub's limit on content
  // writes (80 a minute) became reachable. Now an edit lands on this device
  // straight away — the cache, which is what a reload or the next launch
  // reads — and the write to GitHub and the backup file follows once edits
  // stop for SAVE_DELAY, as one commit for the burst. SAVE_MAX_WAIT keeps a
  // long run of edits from never saving at all.
  //
  // persist() resolves once the edit is kept on this device, not once it is
  // on GitHub; nothing that awaits it needs more than that, and its toasts
  // no longer wait on the network. An edit still queued when the app goes
  // to the background is flushed then. If the app is killed first, the
  // cache is newer than GitHub's copy, and the next launch merges and
  // pushes it like any other change made offline.
  const SAVE_DELAY = 1500;
  const SAVE_MAX_WAIT = 8000;
  let saveTimer = null;
  let saveQueuedAt = 0;
  let saveDirty = false;   // an edit no save has picked up yet
  let saving = null;       // the save in flight
  // From the edit until GitHub has it, a save is a job (src/jobs.js), not
  // listed in Activity (the sync light says it), but there so the phone app
  // keeps working when it's put away straight after an edit.
  let saveJob = null;
  function settleSaveJob() {
    if (!saveJob || saveTimer || saving || saveDirty) return;
    saveJob.finish();
    saveJob = null;
  }

  async function persist() {
    // Boot now renders before it has heard from GitHub, which opens a window
    // where this device could push a document that has never seen the remote
    // one — and a push is a whole-file write, so anything only GitHub knew
    // about would be gone. Waiting here closes it. The edit itself already
    // landed in state.data and on screen; only the save is held, and only for
    // whatever is left of a network wait the user used to sit through before
    // seeing anything at all.
    if (firstReconcile) { try { await firstReconcile; } catch (e) { /* its own problem */ } }
    if (window.LifeLogMerge) window.LifeLogMerge.stampChangedItems(lastPersistedSnapshot, state.data);
    state.data.exportedAt = new Date().toISOString();
    // The newest build that has ever written this file — a high-water mark,
    // not "who saved last", so a device running behind can't lower it and
    // hide the skew from itself. See versionBehind below for what reads it.
    if (window.LifeLogMerge) {
      state.data.appVersion = window.LifeLogMerge.maxVersion(state.data.appVersion, APP_VERSION);
    }
    Storage._cache(state.data);
    lastPersistedSnapshot = structuredClone(state.data);
    Widgets.changed();
    Trello.changed();
    saveDirty = true;
    if (!saveJob && Storage.githubConnected && window.LifeLogJobs) {
      saveJob = window.LifeLogJobs.begin({ label: i18n.t("Saving to GitHub"), listed: false, stoppable: false });
    }
    const now = performance.now();
    if (!saveQueuedAt) saveQueuedAt = now;
    clearTimeout(saveTimer);
    saveTimer = setTimeout(flushSave, Math.max(0, Math.min(SAVE_DELAY, saveQueuedAt + SAVE_MAX_WAIT - now)));
    setSyncing(i18n.t("Saving…"));
  }

  const savePending = () => !!(saveTimer || saving);

  // Writes what's queued now rather than when the edits settle. Resolves when
  // it has landed (or failed); a save already in flight is waited out first,
  // and anything edited during it goes in a second one.
  function flushSave() {
    clearTimeout(saveTimer);
    saveTimer = null;
    saveQueuedAt = 0;
    if (saving) return saving.then(() => (saveDirty ? flushSave() : undefined));
    if (!saveDirty && !state.pendingSync) { settleSaveJob(); return Promise.resolve(); }
    saveDirty = false;
    // A copy, so what's recorded as synced is exactly what was sent, however
    // the live document moves on while GitHub answers.
    const snapshot = structuredClone(state.data);
    syncInFlight = true;
    saving = (async () => {
      let where = "cache", merged = false;
      try { ({ where, merged } = await Storage.save(snapshot)); }
      catch (e) { /* kept on this device; retried like any failed save */ }
      finally { syncInFlight = false; saving = null; }
      refreshStorageStatus(where);
      settleSaveJob();
      askMissing();
      // Another device had saved first, and GitHub now holds both. Fetch it,
      // through the poll's merge and its guards (see ghSave).
      if (merged) pollForUpdates();
    })();
    return saving;
  }

  // ---------- lazy section rendering ----------
  // Shared by Timeline/Ledger (year sections) and Backlog (category
  // sections): each caller builds every section's header synchronously (so
  // sticky headers and the jump-nav's querySelectorAll keep working exactly
  // as before) but defers building the body — the actual rows/cover art —
  // until it's actually needed: the one section that matters right now,
  // whichever section scrolls near the viewport, or a slow background
  // trickle through whatever's left otherwise.
  //
  // sections: [{ key, header: HTMLElement, node: HTMLElement,
  //              bodyEl: HTMLElement, build: (bodyEl) => void,
  //              keepBody?: boolean }]   // build() reconciles the body itself
  //   node is already fully built and appended to root by the caller loop,
  //   holding header + an empty bodyEl; build() fills bodyEl in place and
  //   is only ever invoked once per section (guarded here, callers don't
  //   need to worry about being called twice).
  //
  // Deliberately does NOT reserve an estimated min-height on unbuilt
  // bodyEls (e.g. from an item count): Timeline/Ledger's body is a CSS grid
  // of month-cards (entries wrap into columns, so "N entries" isn't "N
  // rows" — a count-based estimate badly overshoots), while Backlog's is a
  // plain vertical list where it'd be closer but still off (rows vary in
  // height, plus divider elements). An inaccurate reserved height is worse
  // than none: it leaves a stale gap/overlap once the real content replaces
  // it and can throw off jump-nav's scroll-target math for sections beyond
  // it. Unbuilt sections instead just collapse to their header's height,
  // which is fine — it means a few extra sections may fall inside the
  // IntersectionObserver's lookahead band on first layout, not a
  // correctness problem.
  function renderLazySections(root, sections) {
    // Reconciled rather than appended (0.131.0). Where `root` survives a
    // render, a section already on screen keeps its node — and with it its
    // height, so the page stops collapsing under its own rebuild. A view
    // whose root is still cleared on the way in hands reconcile an empty
    // container and gets exactly the old behaviour, one insert per section,
    // which is what makes this safe to land before every view has converted.
    reconcile(root, sections, {
      keyOf: (s) => s.key,
      create: (s) => {
        sectionParts.set(s.node, { header: s.header, body: s.bodyEl });
        return s.node;
      },
      update: (node, s) => {
        const parts = sectionParts.get(node);
        // Same object both sides means this node was just created above and
        // is already correct; adopting a node from itself would be a
        // needlessly destructive no-op.
        if (!parts || parts.header === s.header) return;
        adopt(parts.header, s.header);
        // Rows are still rebuilt — that is each view's own conversion. What
        // matters here is that they are rebuilt into the *surviving* body,
        // so point the section at it before the lazy pass calls build().
        //
        // `keepBody` is how a converted view opts out: once its build()
        // reconciles the body's children itself, clearing them first would
        // throw away the very nodes it is trying to keep.
        if (!s.keepBody) parts.body.replaceChildren();
        s.node = node;
        s.header = parts.header;
        s.bodyEl = parts.body;
      },
    });

    const built = new Array(sections.length).fill(false);
    const buildAt = (i) => {
      if (built[i]) return;
      built[i] = true;
      sections[i].build(sections[i].bodyEl);
    };

    // Small collections and bulk mode (where "select all"/drag-paint need
    // every row live in the DOM right away) skip the machinery entirely.
    if (state.bulk.active || sections.length < 2) {
      sections.forEach((_, i) => buildAt(i));
      activeLazySections = { ensureBuilt() {}, destroy() {} };
      return activeLazySections;
    }

    // Build the section the user is parked on first (see scrollAnchor), so
    // render()'s post-rebuild scroll restore lands on real rows instead of
    // an empty header-only shell. Its index was captured from the live DOM
    // before the clear (captureScrollAnchor) — more reliable than
    // re-measuring here against a scroll position the clear already clamped.
    let eagerIndex = 0;
    if (scrollAnchor) eagerIndex = Math.max(0, Math.min(sections.length - 1, scrollAnchor.index));
    buildAt(eagerIndex);

    const io = new IntersectionObserver((observedEntries) => {
      for (const oe of observedEntries) {
        if (!oe.isIntersecting) continue;
        const i = sections.findIndex((s) => s.node === oe.target);
        if (i >= 0) { buildAt(i); io.unobserve(oe.target); }
      }
    }, { rootMargin: "100% 0px 100% 0px" }); // ~1 viewport of lookahead/lookbehind
    sections.forEach((s, i) => { if (i !== eagerIndex) io.observe(s.node); });

    // Background trickle so ordinary use (and jump-nav Next/Prev) converges
    // to fully-built within a couple seconds even without scrolling —
    // radiates outward from eagerIndex (forward first, then backward)
    // rather than strictly left-to-right, since forward is the common
    // browsing direction and this way a backward jump also heals quickly.
    let fwd = eagerIndex + 1, back = eagerIndex - 1, idleHandle = null;
    const idleTick = () => {
      idleHandle = null;
      while (fwd < sections.length && built[fwd]) fwd++;
      while (back >= 0 && built[back]) back--;
      if (fwd < sections.length) buildAt(fwd++);
      else if (back >= 0) buildAt(back--);
      if (fwd < sections.length || back >= 0) scheduleIdle();
    };
    function scheduleIdle() {
      idleHandle = window.requestIdleCallback
        ? window.requestIdleCallback(idleTick, { timeout: 500 })
        : setTimeout(idleTick, 200);
    }
    scheduleIdle();

    activeLazySections = {
      ensureBuilt(i) { if (sections[i]) buildAt(i); },
      destroy() {
        io.disconnect();
        if (idleHandle == null) return;
        if (window.cancelIdleCallback) window.cancelIdleCallback(idleHandle);
        else clearTimeout(idleHandle);
      },
    };
    return activeLazySections;
  }

  // ---------- rendering ----------
  // render() throws the view away and builds it again, so a field you were
  // typing in went with it whenever a sync, a price or a widget redrew the
  // page under you: the caret was gone mid-word, and on a phone the keyboard
  // with it. The field is found again in the new view (the same node when
  // the view keeps it, like the scratchpad, or its twin by what it is and
  // whose it is) and focused with the caret where it was. Words typed into
  // it that the view didn't keep go back in too, but only once you've typed:
  // a field you merely sat in takes what the sync brought.
  let typedIn = null;
  function wireTypedIn() {
    document.addEventListener("focusin", (e) => { if (e.target !== typedIn) typedIn = null; }, true);
    document.addEventListener("input", (e) => { typedIn = e.target; }, true);
  }
  function isKeptField(node) {
    return !!node && (node.tagName === "TEXTAREA" || node.tagName === "INPUT") && isTextField(node);
  }
  function fieldKey(node) {
    const owner = node.closest("[data-id]");
    const compose = node.closest("[data-compose]");
    return [node.id, owner && owner.dataset.id, compose && compose.dataset.compose, node.tagName, node.className, node.name, node.type, node.getAttribute("aria-label"), node.placeholder].join("|");
  }
  const viewFields = () => [...$("#content").querySelectorAll("input, textarea")].filter(isKeptField);
  function captureFocus() {
    const node = document.activeElement;
    if (!isKeptField(node) || !$("#content").contains(node) || node.closest(".modal-overlay")) return null;
    const key = fieldKey(node);
    let start = null, end = null, dir = "none";
    try { start = node.selectionStart; end = node.selectionEnd; dir = node.selectionDirection || "none"; } catch (e) {}
    return {
      node, key, start, end, dir,
      nth: viewFields().filter((f) => fieldKey(f) === key).indexOf(node),
      value: node.value,
      typed: typedIn === node,
      scrollTop: node.scrollTop,
    };
  }
  function restoreFocus(f) {
    if (!f) return;
    // Something in the rebuild put the caret somewhere on purpose (Enter in
    // an add line moves on to the next one); that wins.
    const now = document.activeElement;
    if (now && now !== document.body && now !== f.node) return;
    let node = f.node.isConnected && $("#content").contains(f.node) ? f.node : null;
    if (!node) node = viewFields().filter((x) => fieldKey(x) === f.key)[f.nth] || null;
    if (!node || node.disabled || node.readOnly) return;
    if (f.typed && node.value !== f.value) {
      node.value = f.value;
      node.dispatchEvent(new Event("input", { bubbles: true }));
    }
    node.focus({ preventScroll: true });
    if (f.typed) typedIn = node;
    try { if (f.start != null) node.setSelectionRange(f.start, f.end, f.dir); } catch (e) {}
    node.scrollTop = f.scrollTop;
  }
  // `keepSnapshots`: a redraw of the current mode that can't have changed
  // what the others show (Boards arriving from storage), so swiping back
  // still shows those pages rather than their names.
  function render({ keepSnapshots = false } = {}) {
    // Clearing #content below momentarily collapses the page to whatever
    // height the topbar/nav alone take up, and browsers clamp window.scrollY
    // down to fit — permanently, even once the full content is rebuilt right
    // after. Restore position afterward for an in-view re-render
    // (add/edit/filter), where the user expects to stay put; skip it on a
    // real view switch, where landing at the top is the expected behavior.
    // scrollAnchor is captured here from the *live* (pre-clear) DOM so the
    // restore has an accurate section to pin to; prevScrollY is the fallback
    // for fixed-layout views (Stats/Summary) that have no lazy sections.
    //
    // A mode change counts as a new page, not an in-place re-render: the
    // offset you were at in Entries means nothing in Notes, so restoring it
    // put you at a scroll position the new mode couldn't honour, the browser
    // clamped it to whatever fit, and the page appeared to settle somewhere
    // arbitrary — different every time, depending on how tall the two modes
    // happened to be. Let the clear-and-rebuild land you at the top, the
    // same as switching tab does.
    const spec = VIEW_MODES[state.view];
    const inPlace = state.view === lastRenderedView && (!spec || spec.get() === lastRenderedMode);
    // An edit, a filter or a sync may have changed what the other modes show.
    if (inPlace && !keepSnapshots) modeSnapshots.clear();
    const prevScrollY = window.scrollY;
    const focused = captureFocus();
    scrollAnchor = inPlace ? captureScrollAnchor() : null;
    // Starting or ending a selection reshapes every row (a tick column, a
    // list note's items going read-only), so the section header above isn't
    // close enough to hold the view: a phone saw the row it was holding
    // jump a few hundred pixels. Pin the row itself instead.
    const bulkFlip = state.bulk.active !== lastRenderedBulk;
    const rowAnchor = inPlace && bulkFlip ? captureRowAnchor(bulkPressedRow, bulkLastId) : null;
    lastRenderedBulk = state.bulk.active;
    bulkPressedRow = null;
    // Held at its old height through the rebuild, so the page can't come
    // out too short to scroll back to the row (see below).
    if (rowAnchor) $("#viewBody").style.minHeight = $("#viewBody").offsetHeight + "px";
    if (activeLazySections) { activeLazySections.destroy(); activeLazySections = null; }
    try {
      placeTabs();
      document.querySelectorAll(".tab").forEach((t) => {
        // A disabled tab goes out of the bar entirely rather than being
        // greyed: it isn't unavailable, it's something you said you don't use.
        t.hidden = !viewEnabled(t.dataset.view);
        t.classList.toggle("active", t.dataset.view === state.view);
        t.setAttribute("aria-selected", String(t.dataset.view === state.view));
      });
      updateTabUnderline();
      updateTabModeDots();
      placeFilterbar();
      updateFilterbarVisibility();
      SettingsUI.syncViewOptionsButton(state.view);
      // #viewBody, not #content: the filterbar is #content's other child and
      // is rebuilt in place rather than thrown away with the view.
      const c = $("#viewBody");
      c.innerHTML = "";
      // Cleared here and refilled by whichever view has something to put in
      // it; it sits under the filters, above the list.
      const slot = $("#modeSlot");
      slot.innerHTML = "";
      // Animations and the swipe act on #content, so the filters travel with
      // the content they filter.
      fadeInOnViewChange($("#content"));
      if (state.view === "backlog") { Backlog.renderBacklog(c); return; }
      if (state.view === "notes") {
        if (state.notesMode === "habits") Habits.renderHabits(c);
        else Notes.renderNotes(c);
        return;
      }
      if (state.view === "finance") {
        if (state.financeMode === "summary") Finance.renderFinanceStats(c);
        else if (state.financeMode === "invest") Invest.renderInvest(c);
        else Finance.renderFinanceEntries(c);
        return;
      }
      if (state.view === "home") { Home.renderHome(c); return; }
      const entries = getFiltered();
      // What you're on now (0.218.0), above the log — and shown even when
      // nothing's logged yet or nothing matches, so it never hides behind
      // an empty state.
      const progress = state.timelineMode !== "stats" ? Backlog.inProgressCard() : null;
      if (!state.data.entries.length && !progress) {
        c.appendChild(emptyState({
          glyph: "list",
          title: i18n.t("Nothing logged yet"),
          body: i18n.t("Log the things you experience — a game you finished, a book you read, a trip you took. They'll stack up here by year and month."),
          action: i18n.t("Add your first entry"),
          onAction: () => Journal.openEntryModal(null),
          hint: i18n.t("Tip: you can also import an existing lifelog.json from Settings → Import & export."),
        }));
        return;
      }
      if (!entries.length) {
        if (progress) c.appendChild(progress);
        c.appendChild(emptyState(state.data.entries.length ? i18n.t("No entries match your filters.") : i18n.t("Nothing logged yet — finish something in progress and it lands here.")));
        return;
      }
      // Two readings of one filtered set — same entries, same chips, same
      // empty states above; only the last call differs.
      if (state.timelineMode === "stats") Journal.renderStats(c, entries);
      else Journal.renderTimeline(c, entries, progress);
    } finally {
      // Whether the slot earned its space is only knowable once the view has
      // had its go at it — most views leave it empty.
      const modeSlot = $("#modeSlot");
      modeSlot.hidden = !modeSlot.firstChild;
      // Re-read rather than closing over the `c` above: that one is scoped to
      // the try block, and the mode animation has to run after the content
      // it animates exists.
      playPendingModeAnim($("#content"));
      // Anchor-relative restore where we have one (Timeline/Backlog/Ledger);
      // fall back to the plain scrollY for fixed-layout views, or if the
      // anchored section vanished (e.g. a filter change dropped it).
      if (inPlace) {
        if (!(scrollAnchor && restoreScrollAnchor(scrollAnchor)) && prevScrollY) {
          window.scrollTo(0, prevScrollY);
        }
        if (rowAnchor) {
          // Fresh month cards and sections are content-visibility: auto and
          // stand at a 300px guess until the next frame lays them out, so
          // the row is pinned again once they're real, and the held height
          // let go.
          restoreRowAnchor(rowAnchor);
          requestAnimationFrame(() => requestAnimationFrame(() => {
            $("#viewBody").style.minHeight = "";
            restoreRowAnchor(rowAnchor);
          }));
        }
      } else if (prevScrollY) {
        // A new view or mode starts at the top, explicitly. This used to
        // lean on the browser clamping scrollY while the cleared page was
        // briefly too short to hold it — which stopped being reliable the
        // moment #content had a min-height and a filterbar of its own to
        // stand on, and left you a few hundred pixels down a page you had
        // never scrolled.
        window.scrollTo(0, 0);
      }
      if (inPlace) restoreFocus(focused);
      updateJumpNav();
      updateSearchMatchBadges();
      Search.refresh();
    }
    // A board's cards and Home panels show the same data, live.
    if (window.LifeLogBoards && window.LifeLogBoards.isEditing()) window.LifeLogBoards.refreshLive();
    // The pinned window shows Home's sections over the hidden page.
    if (window.LifeLogPin && window.LifeLogPin.isOn()) window.LifeLogPin.refresh();
  }

  // While actively searching, badges the tabs you're NOT currently looking
  // at with how many of their own items also match — the search box is
  // shared across views (state.search persists across tab switches), but
  // without this there's no way to tell a search also hits Backlog/Ledger
  // items short of clicking over to check.
  function updateSearchMatchBadges() {
    const q = state.search.trim();
    const counts = q ? {
      notes: Notes.getFilteredNotes().length + Habits.getFilteredHabits().length,
      timeline: getFiltered().length,
      backlog: Backlog.getFilteredBacklog().length,
      finance: Finance.getFilteredFinance().length,
    } : null;
    for (const key of enabledViews()) {
      const tab = document.querySelector(`.tab[data-view="${key}"]`);
      if (!tab) continue;
      let badge = tab.querySelector(".tab-match-badge");
      const n = counts && key !== state.view ? counts[key] : 0;
      if (n > 0) {
        if (!badge) { badge = el("span", "tab-match-badge"); tab.appendChild(badge); }
        badge.textContent = String(n);
      } else if (badge) badge.remove();
    }
  }

  // ---------- mobile quick-jump nav ----------
  // A second row in the mobile bottom bar (see .jump-nav in styles.css) for
  // paging between the sticky year headers (Timeline/Ledger) or category
  // headers (Backlog) a long scroll would otherwise bury — Stats/Summary
  // are fixed card layouts with nothing to page through, so they get none.
  // Rebuilt on every render() so it always matches what's actually on
  // screen; the shown label also tracks a manual scroll via
  // syncJumpNavToScroll below.
  function jumpSectionSelector() {
    const spec = VIEW_MODES[state.view];
    // All three Backlog modes are stacks of sections with the same header —
    // categories in Entries, release months in Next releases, one card per
    // source in Discover — so all three can be paged. The first-mode rule
    // below was standing in for "has sections to page between", which is only
    // true of the other views: it left Next releases and Discover scrolling
    // by hand through exactly the kind of list this row exists for.
    if (state.view === "backlog") return ".backlog-section-head";
    // Stats, Summary and To-do are fixed layouts with no headers to page
    // between, so the row goes — which is a per-mode question now that each
    // of them shares a tab with a list that does have them.
    if (spec && spec.get() !== spec.modes[0][0]) return null;
    return ".year-head";
  }
  function jumpLabelFor(sectionEl) {
    const el = state.view === "backlog"
      ? sectionEl.querySelector(".backlog-section-name")
      : sectionEl.querySelector("h2");
    return el ? el.dataset.jumpLabel || el.textContent : "";
  }
  // Snapshot the section the viewport is currently anchored on, for render()
  // to restore after an in-view rebuild — the last section header at or
  // above the topbar line, plus that header's viewport offset. Returns null
  // for fixed-layout views (Stats/Summary have no lazy sections; render()
  // falls back to the plain scrollY there).
  function captureScrollAnchor() {
    const selector = jumpSectionSelector();
    if (!selector) return null;
    const heads = [...document.querySelectorAll("#content " + selector)];
    if (!heads.length) return null;
    const offset = $(".topbar").getBoundingClientRect().height + 4;
    let index = 0;
    for (let i = 0; i < heads.length; i++) {
      if (heads[i].getBoundingClientRect().top <= offset) index = i; else break;
    }
    return { index, top: heads[index].getBoundingClientRect().top };
  }
  // The row to keep still when a selection starts or ends: the one pressed,
  // else the last one ticked while it's on screen (a grid of notes reflows
  // around it, so the top one can be a column away from where you were
  // looking), else the first one fully below the top bar. Its id and which
  // copy of it (a Backlog item can show twice) find it again after the
  // rebuild.
  function captureRowAnchor(pressed, lastId) {
    const body = $("#viewBody");
    if (!body) return null;
    const line = $(".topbar").getBoundingClientRect().bottom;
    const live = (e) => e.dataset.id && e.isConnected && e.getClientRects().length;
    const onScreen = (e) => { const r = e.getBoundingClientRect(); return r.top >= line && r.top < innerHeight; };
    let row = pressed && body.contains(pressed) && live(pressed) ? pressed : null;
    if (!row && lastId) row = [...body.querySelectorAll(`[data-id="${CSS.escape(lastId)}"]`)].find((e) => live(e) && onScreen(e)) || null;
    if (!row) row = [...body.querySelectorAll("[data-id]")].find((e) => live(e) && onScreen(e));
    if (!row) return null;
    const same = [...body.querySelectorAll(`[data-id="${CSS.escape(row.dataset.id)}"]`)];
    return { id: row.dataset.id, nth: same.indexOf(row), top: row.getBoundingClientRect().top };
  }
  function restoreRowAnchor(a) {
    const same = [...$("#viewBody").querySelectorAll(`[data-id="${CSS.escape(a.id)}"]`)];
    const row = same[a.nth] || same[0];
    if (row && row.getClientRects().length) window.scrollBy(0, row.getBoundingClientRect().top - a.top);
  }
  // Undo the scroll clamp a content rebuild causes: put the anchored section
  // header back at the same viewport offset it held before. Positions
  // relative to the (eagerly-built) anchor section rather than an absolute
  // scrollY, so it holds even though the sections above it collapsed to
  // header height. Returns false if the section is gone (e.g. a filter
  // change dropped it), letting render() fall back to the old scrollY.
  function restoreScrollAnchor(anchor) {
    const selector = jumpSectionSelector();
    if (!selector) return false;
    const head = document.querySelectorAll("#content " + selector)[anchor.index];
    if (!head) return false;
    window.scrollBy(0, head.getBoundingClientRect().top - anchor.top);
    return true;
  }
  // Keeps the jump-nav's shown section label in step with a manual scroll
  // (it used to only re-sync on tap/render, so it went stale scrolling past
  // the sticky headers). rAF-throttled, and a no-op while a tap/swipe
  // animation owns the carousel (jumpBusy/jumpDrag) or while a ◀/▶ jump's
  // own smooth scroll is still settling, so it never fights those.
  function syncJumpNavToScroll() {
    if (jumpScrollRaf) return;
    jumpScrollRaf = requestAnimationFrame(() => {
      jumpScrollRaf = 0;
      if (performance.now() < jumpProgrammaticScrollUntil) return;
      const nav = $("#jumpNav");
      if (!nav || !nav.classList.contains("is-active")) return;
      if (jumpBusy || jumpDrag || jumpSections.length < 2) return;
      const idx = jumpIndexFromScroll();
      if (idx !== jumpCurrentIndex) setJumpIndex(idx);
    });
  }
  function updateJumpNav() {
    const nav = $("#jumpNav");
    if (!nav) return;
    const selector = jumpSectionSelector();
    jumpSections = selector ? [...document.querySelectorAll("#content " + selector)] : [];
    if (jumpSections.length < 2) { nav.classList.remove("is-active"); return; }
    jumpSections.forEach((el, i) => { el.dataset.jumpIndex = i; });
    nav.classList.add("is-active");
    setJumpIndex(jumpIndexFromScroll());
  }
  // Which section has scrolled up to (or past) the sticky topbar right now
  // — the last one whose top is at or above that line, defaulting to the
  // very first section if we haven't scrolled that far yet (e.g. right
  // after a view switch). Only called at render time to (re)sync
  // jumpCurrentIndex with reality — ◀/▶ clicks use that tracked value
  // instead, not this, so a quick second tap isn't measuring a scroll
  // animation still in flight from the first.
  function jumpIndexFromScroll() {
    const offset = $(".topbar").getBoundingClientRect().height + 4;
    let idx = 0;
    for (const el of jumpSections) {
      if (el.getBoundingClientRect().top <= offset) idx = +el.dataset.jumpIndex;
      else break;
    }
    return idx;
  }
  // Driven by jumpTargetIndex, not jumpCurrentIndex — jumpTargetIndex
  // updates the instant a tap/swipe commits (see jumpTo), while
  // jumpCurrentIndex only catches up once its animation finishes. Gating
  // on the latter left ◀/▶ briefly, wrongly disabled right after a tap
  // moved off a boundary — e.g. tapping ▶ from the very first section
  // should immediately allow ◀ again, not ~180ms later once the slide
  // visually lands.
  function updateJumpButtons() {
    $("#jumpPrevBtn").disabled = jumpTargetIndex <= 0;
    $("#jumpNextBtn").disabled = jumpTargetIndex >= jumpSections.length - 1;
  }
  function setJumpIndex(index) {
    jumpCurrentIndex = Math.max(0, Math.min(jumpSections.length - 1, index));
    jumpTargetIndex = jumpCurrentIndex;
    jumpBusy = false;
    jumpQueuedDelta = null;
    updateJumpButtons();
    renderJumpCarousel();
  }
  // Sliding accent-colored indicator under the active tab, tracking its
  // position/width (see the CSS transition on .tab-underline) whenever the
  // active tab changes, whether by tap or by swipe, so the motion itself
  // reads as confirmation something moved.
  // One dot per mode under a tab that has them, the current one drawn as a
  // pill. Both halves of the question the fan raised — that a tab has other
  // modes at all, and which one it's sitting in — answered without opening
  // it. Built on every layout and hidden by CSS on a desktop (where the
  // switch is on the page anyway), so toggling the forced layout can't leave
  // a stale row behind.
  function updateTabModeDots() {
    for (const tab of document.querySelectorAll("#viewTabs .tab")) {
      const spec = VIEW_MODES[tab.dataset.view];
      let row = tab.querySelector(".tab-modes");
      if (!spec || tab.hidden) { if (row) row.remove(); continue; }
      const ids = modeIds(spec);
      if (!row) { row = el("span", "tab-modes"); tab.appendChild(row); }
      // Rebuilt rather than diffed: three spans, once per render, against a
      // list that only ever changes when the code does.
      row.innerHTML = "";
      for (const id of ids) {
        const dot = el("span", "tab-mode-dot");
        dot.classList.toggle("is-on", id === spec.get());
        row.appendChild(dot);
      }
    }
  }

  // The tab bar in the order Settings → Tabs has it. Moved only when it
  // differs: re-inserting a node that's already in place still blurs it.
  function placeTabs() {
    const nav = $("#viewTabs");
    const want = orderedViews();
    const have = [...nav.querySelectorAll(".tab")].map((t) => t.dataset.view);
    if (have.join() === want.join()) return;
    const anchor = $("#tabUnderline");
    for (const v of want) {
      const t = nav.querySelector('.tab[data-view="' + v + '"]');
      if (t) nav.insertBefore(t, anchor);
    }
  }

  function updateTabUnderline() {
    const underline = $("#tabUnderline");
    const active = document.querySelector("#viewTabs .tab.active");
    if (!underline || !active) return;
    underline.style.transition = "";
    underline.style.left = active.offsetLeft + "px";
    underline.style.width = active.offsetWidth + "px";
    underline.hidden = false;
  }
  // Live drag-follow for the tab underline. Rather than tracking the
  // finger 1:1 in raw pixels (which let it overshoot past the target tab,
  // or run off the edge of the screen at the first/last tab), this
  // measures the actual target tab's box up front and morphs the
  // underline's left/width from the active tab's box toward it as a 0–1
  // progress fraction — so it can never travel further than the target
  // and always lands exactly on it. tabDrag caches that target (and the
  // starting box) for the rest of the gesture; null means either no drag
  // is in progress yet, or one started at a boundary with no tab to head
  // toward (in which case the underline just doesn't move).
  let tabDrag = null;
  function tabDragMove(dx) {
    const underline = $("#tabUnderline");
    if (!underline) return;
    if (!tabDrag) {
      const active = document.querySelector("#viewTabs .tab.active");
      if (!active) return;
      const order = enabledViews();
      const idx = order.indexOf(state.view);
      const targetView = rtlX(dx) < 0 ? order[idx + 1] : order[idx - 1];
      const targetEl = targetView ? document.querySelector('#viewTabs .tab[data-view="' + targetView + '"]') : null;
      if (!targetEl) return; // at a boundary — nothing to drag toward
      tabDrag = {
        baseLeft: active.offsetLeft, baseWidth: active.offsetWidth,
        targetLeft: targetEl.offsetLeft, targetWidth: targetEl.offsetWidth,
      };
      underline.style.transition = "none";
    }
    const span = tabDrag.targetLeft - tabDrag.baseLeft;
    const progress = span === 0 ? 0 : Math.max(0, Math.min(1, -dx / span));
    underline.style.left = (tabDrag.baseLeft + span * progress) + "px";
    underline.style.width = (tabDrag.baseWidth + (tabDrag.targetWidth - tabDrag.baseWidth) * progress) + "px";
  }
  // Builds one slot of the jump-nav carousel — blank (but still occupying
  // a slot) past either end of jumpSections, so a slide toward a
  // boundary shows an empty neighbor instead of nothing.
  function jumpItemEl(index, isActive) {
    const div = document.createElement("div");
    div.className = "jump-item" + (isActive ? " is-active" : "");
    const el = jumpSections[index];
    div.textContent = el ? jumpLabelFor(el) : "";
    return div;
  }
  // Resets the carousel track to its resting 3-slot state (prev/current/
  // next around jumpCurrentIndex) with no transition — the instantaneous
  // "landed" frame that both a completed slide and a cancelled drag
  // converge back to.
  function renderJumpCarousel() {
    const track = $("#jumpTrack");
    if (!track) return;
    track.style.transition = "none";
    track.replaceChildren(
      jumpItemEl(jumpCurrentIndex - 1, false),
      jumpItemEl(jumpCurrentIndex, true),
      jumpItemEl(jumpCurrentIndex + 1, false)
    );
    track.style.transform = "translateX(0px)";
    void track.offsetWidth; // flush the transition:none before re-enabling it
    track.style.transition = "";
  }
  // Scrolls so the target section's sticky header lands right below the
  // topbar — plain scrollIntoView would align it to the very top of the
  // viewport, tucking it behind the topbar instead.
  //
  // Measures the section's *container* (.year-block / .backlog-section),
  // not the sticky header itself: a position:sticky element's own
  // getBoundingClientRect() only reflects its true document position
  // while it hasn't started sticking yet (i.e. still below the viewport,
  // not yet reached) — once you've scrolled past it, the browser reports
  // its current sticky-pushed position instead, which isn't the same
  // number and made this land partway into the section rather than at
  // its start whenever the target was above the current scroll position
  // (jumping backward). The header's plain, non-sticky parent doesn't
  // have that problem — its rect is always the element's real position,
  // approaching from either direction — and the header sits flush at its
  // top either way, so aligning to the parent's top lands in the same spot.
  function jumpScrollTo(index) {
    const el = jumpSections[index];
    if (!el) return;
    // Force the target section's rows to exist before measuring/scrolling —
    // otherwise a jump straight to a section the lazy IO/idle loop hasn't
    // reached yet would land on an (at best under-measured) empty shell.
    if (activeLazySections) activeLazySections.ensureBuilt(index);
    const offset = $(".topbar").getBoundingClientRect().height;
    const anchor = el.parentElement || el;
    const top = anchor.getBoundingClientRect().top + window.scrollY - offset;
    window.scrollTo({ top, behavior: "smooth" });
    // Let this jump's own smooth scroll settle before scroll-sync resumes,
    // so it doesn't briefly rewind the label to a section being scrolled past.
    jumpProgrammaticScrollUntil = performance.now() + 800;
  }
  // Jump from a Stats heatmap cell straight to that month in the Timeline:
  // switch views, then scroll the matching .month-card just below the
  // topbar. The Timeline shares the same active filters as the Stats view
  // the heatmap was drawn from, so any month with a lit (clickable) cell is
  // guaranteed to have a card here. The target year's rows are lazily
  // built, so force that section's build first (its index = its position
  // among the year blocks, which renderLazySections appends in order),
  // otherwise we'd measure an unbuilt, header-only shell. Passed into
  // Journal via init(ctx) since the heatmap lives there.
  function jumpToTimelineMonth(year, month) {
    // Stats is the Timeline's other mode now, so this is a mode change as
    // much as a view change — the heatmap cell has to land on the month card.
    // Nothing offers this when Entries is turned off (the cell isn't made
    // clickable), but the jump refuses anyway rather than parking the app in
    // a mode the reader has switched off.
    if (!modeEnabled("timeline", "entries")) return;
    state.timelineMode = "entries";
    if (state.view !== "timeline") switchToView("timeline"); else commitModeChange();
    const block = document.querySelector(`#content .year-block[data-year="${year}"]`);
    if (!block) return;
    const blocks = [...document.querySelectorAll("#content .year-block")];
    const idx = blocks.indexOf(block);
    if (idx >= 0 && activeLazySections) activeLazySections.ensureBuilt(idx);
    const target = block.querySelector(`.month-card[data-month="${month}"]`) || block;
    const offset = $(".topbar").getBoundingClientRect().height;
    const top = target.getBoundingClientRect().top + window.scrollY - offset - 4;
    window.scrollTo({ top, behavior: "smooth" });
  }
  // Prepares the track for a one-slot carousel slide in `delta`'s direction
  // (+1 = next, appended past the right edge; -1 = prev, prepended past
  // the left edge) and animates it to completion, landing on
  // jumpCurrentIndex + delta. Shared by ◀/▶ taps and a completed swipe
  // (see jumpDragSettle) — a tap just skips straight to the animated slide
  // instead of following a finger there first.
  //
  // Assumes the caller (jumpRequestStep) has already confirmed nothing
  // else is animating — jumpBusy guards the whole thing, since starting a
  // second slide while the track still has the previous one's extra slot
  // and in-flight transform would corrupt both (this is what caused taps
  // during an animation to sometimes appear to do nothing, or land on the
  // wrong section, before this guard existed).
  function jumpAnimateStep(delta) {
    const track = $("#jumpTrack");
    const carousel = $("#jumpCarousel");
    if (!track || !carousel) { jumpCurrentIndex += delta; jumpTargetIndex = jumpCurrentIndex; return; }
    jumpBusy = true;
    const slotWidth = carousel.clientWidth / 3;
    track.style.transition = "none";
    if (delta > 0) {
      track.appendChild(jumpItemEl(jumpCurrentIndex + 2, false));
      track.style.transform = "translateX(0px)";
    } else {
      track.insertBefore(jumpItemEl(jumpCurrentIndex - 2, false), track.firstChild);
      track.style.transform = "translateX(" + -slotWidth + "px)";
    }
    void track.offsetWidth;
    track.style.transition = "";
    track.style.transform = "translateX(" + (delta > 0 ? -slotWidth : 0) + "px)";
    const finish = () => {
      track.removeEventListener("transitionend", finish);
      jumpCurrentIndex += delta;
      renderJumpCarousel();
      jumpBusy = false;
      jumpDrainQueue();
    };
    track.addEventListener("transitionend", finish);
  }
  // Runs the next queued step, if any, once the track is free. Called from
  // both animation-finish paths (a completed tap-step and a completed
  // drag-settle) so either kind of animation can hand off to a queued tap.
  function jumpDrainQueue() {
    if (!jumpQueuedDelta) return;
    const next = Math.sign(jumpQueuedDelta);
    jumpQueuedDelta -= next;
    if (jumpQueuedDelta === 0) jumpQueuedDelta = null;
    jumpAnimateStep(next);
  }
  // Entry point for a single programmatic step (◀/▶ tap or a carousel-item
  // tap) — queues instead of firing immediately if the track is already
  // mid-animation, so a fast run of taps all eventually land instead of
  // later ones overwriting/dropping earlier ones (or, worse, corrupting
  // the in-flight animation by touching the track at the same time — see
  // jumpAnimateStep). Queued amounts accumulate (jumpQueuedDelta is a
  // running total, not just the latest tap) and are drained one slot-step
  // at a time as each animation finishes, so opposite-direction taps
  // (next then prev) net out instead of both being honored as separate
  // overshoot-then-correct steps.
  function jumpRequestStep(delta) {
    if (jumpBusy) { jumpQueuedDelta = (jumpQueuedDelta || 0) + delta; return; }
    jumpAnimateStep(delta);
  }
  function jumpTo(index) {
    const clamped = Math.max(0, Math.min(jumpSections.length - 1, index));
    const delta = Math.sign(clamped - jumpTargetIndex);
    if (delta === 0) return;
    jumpTargetIndex += delta;
    updateJumpButtons();
    jumpScrollTo(jumpTargetIndex);
    jumpRequestStep(delta);
  }
  // Live drag-follow for the carousel, mirroring the tab underline's
  // tabDragMove/onSettle pattern but sliding actual content instead of
  // an indicator. jumpDrag caches which direction the DOM was prepared
  // for (see jumpAnimateStep) so later moves in the same gesture keep
  // offsetting from that fixed baseline rather than re-deriving it. A
  // drag can't begin while jumpBusy (a tap-triggered step, or a previous
  // drag's settle, is still animating) — the next pointermove after that
  // clears will pick it up cleanly instead of racing the in-flight one.
  let jumpDrag = null;
  function jumpDragMove(dx) {
    const track = $("#jumpTrack");
    const carousel = $("#jumpCarousel");
    if (!track || !carousel) return;
    if (!jumpDrag) {
      if (jumpBusy) return;
      const delta = rtlX(dx) < 0 ? 1 : -1;
      if (delta > 0 && jumpCurrentIndex >= jumpSections.length - 1) return;
      if (delta < 0 && jumpCurrentIndex <= 0) return;
      const slotWidth = carousel.clientWidth / 3;
      jumpBusy = true;
      track.style.transition = "none";
      if (delta > 0) {
        track.appendChild(jumpItemEl(jumpCurrentIndex + 2, false));
        jumpDrag = { delta, slotWidth, baseline: 0, current: 0 };
      } else {
        track.insertBefore(jumpItemEl(jumpCurrentIndex - 2, false), track.firstChild);
        jumpDrag = { delta, slotWidth, baseline: -slotWidth, current: -slotWidth };
      }
      track.style.transform = "translateX(" + rtlX(jumpDrag.baseline) + "px)";
    }
    const clamped = Math.max(-jumpDrag.slotWidth, Math.min(0, jumpDrag.baseline + rtlX(dx)));
    jumpDrag.current = clamped;
    track.style.transform = "translateX(" + rtlX(clamped) + "px)";
  }
  // committed: whether the swipe crossed the threshold in the direction
  // the carousel was actually prepared for (see the mismatch guard in
  // wire() — a reversed drag settles back instead of committing the wrong
  // way). Finishes the slide (or reverses it) with a real transition, then
  // rebuilds the resting 3-slot state once it lands.
  function jumpDragSettle(committed) {
    const track = $("#jumpTrack");
    const drag = jumpDrag;
    if (!track || !drag) { jumpDrag = null; return; }
    const target = committed ? (drag.delta > 0 ? -drag.slotWidth : 0) : drag.baseline;
    const finish = () => {
      track.removeEventListener("transitionend", finish);
      if (committed) {
        jumpCurrentIndex += drag.delta;
        // Drags bypass jumpTo (the only other place jumpTargetIndex moves),
        // so it needs an explicit resync here — folding in any delta a
        // concurrent tap queued mid-drag rather than just overwriting it,
        // in case a second finger tapped ◀/▶ while this one was dragging.
        jumpTargetIndex = jumpCurrentIndex + (jumpQueuedDelta || 0);
        updateJumpButtons();
        jumpScrollTo(jumpCurrentIndex);
      }
      renderJumpCarousel();
      jumpDrag = null;
      jumpBusy = false;
      jumpDrainQueue();
    };
    track.style.transition = "";
    track.style.transform = "translateX(" + rtlX(target) + "px)";
    // A deep enough drag can already be sitting exactly at the target by
    // release time (the live drag clamps at the same boundary this
    // settles to) — re-setting an unchanged transform fires no
    // transitionend, so without this, finish() would never run: jumpBusy
    // stays wedged true and the extra slot never gets cleaned out of the
    // track, silently breaking every jump-nav interaction after it.
    if (drag.current === target) finish();
    else track.addEventListener("transitionend", finish);
  }

  // Mirrors the CSS mobile-detection rules (html:not(.force-pc) under the
  // 720px breakpoint, or html.force-mobile unconditionally) — swiping to
  // navigate isn't a desktop mouse convention, so the gesture handlers
  // below only engage in the same layout the bottom bar itself appears in.
  function isMobileLayout() {
    const root = document.documentElement;
    if (root.classList.contains("force-mobile")) return true;
    if (root.classList.contains("force-pc")) return false;
    return window.innerWidth <= 720;
  }
  // Horizontal swipe-to-navigate for a fixed (non-scrolling) bar — pointer
  // events cover touch and mouse alike. A swipe naturally ends with the
  // finger over a different child than it started on (e.g. sliding onto
  // the jump-nav's own ◀/▶, or onto a neighboring tab), and pointerup
  // fires on whatever's actually underneath at release — not on `el` —
  // so without capture the gesture's end would be silently missed.
  // setPointerCapture redirects it back to `el` once real drag movement
  // is seen; a plain tap never crosses that threshold, so button clicks
  // are untouched. Vertical drift disqualifies a swipe too, so an
  // accidental diagonal touch doesn't fire either side.
  // onMove(dx), if given, fires continuously once a real drag starts (see
  // tabDragMove/jumpDragMove) so the underline/carousel can track the
  // finger instead of only moving once the gesture completes. onSettle,
  // if given, fires when a drag ends without crossing the threshold (or
  // is cancelled) so the caller can animate whatever onMove displaced
  // back to rest.
  // requireHorizontal is for a surface that scrolls under the gesture (the
  // content area, where a swipe switches mode): there, taking the pointer on
  // any movement would swallow the page's own vertical scrolling, so the
  // drag has to prove it's going sideways before it's allowed to become a
  // swipe at all. A gesture that starts vertical is abandoned outright
  // rather than watched — a scroll that happens to drift sideways halfway
  // down the page is a scroll, not a change of mind.
  // onLeft is the forward swipe and onRight the back one: to the left and
  // right, or the other way round right to left. onMove's dx stays in
  // screen px.
  function attachSwipe(el, { onLeft, onRight, onMove, onSettle, threshold = 40, requireHorizontal = false }) {
    let startX = null, startY = null, captured = false;
    el.addEventListener("pointerdown", (e) => {
      if (!isMobileLayout()) return;
      // A surface with drags of its own keeps them: no swipe starts there.
      if (e.target.closest && e.target.closest(".no-swipe")) { startX = null; return; }
      startX = e.clientX; startY = e.clientY; captured = false;
    });
    el.addEventListener("pointermove", (e) => {
      if (startX == null) return;
      if (!captured) {
        if (requireHorizontal) {
          const adx = Math.abs(e.clientX - startX), ady = Math.abs(e.clientY - startY);
          if (adx <= 10 && ady <= 10) return;
          if (ady >= adx) { startX = null; return; }
        }
        if (Math.abs(e.clientX - startX) > 10 || Math.abs(e.clientY - startY) > 10) {
          el.setPointerCapture(e.pointerId);
          captured = true;
          // A drag across text leaves a selection behind, and a mousedown
          // that lands on one is a drag of *that* rather than a new
          // gesture — which ate every second swipe. Dropping it the moment
          // a swipe is recognised costs nothing: on the layouts this
          // gesture runs on, text is selected by long-press, not by drag.
          const sel = window.getSelection && window.getSelection();
          if (sel && !sel.isCollapsed) sel.removeAllRanges();
          // Once it's a real horizontal drag (not a tap, not vertical
          // scroll), stop the browser's own touch handling from also
          // reacting to the same gesture — left unchecked it could start
          // a text selection or show a press-and-hold highlight partway
          // through, which read as a stray flash/lag on the tab you
          // ended up landing on.
          e.preventDefault();
        } else return;
      } else {
        e.preventDefault();
      }
      if (onMove) onMove(e.clientX - startX);
    });
    el.addEventListener("pointerup", (e) => {
      if (startX == null) return;
      const dx = e.clientX - startX, dy = e.clientY - startY;
      const dragged = captured;
      startX = null; captured = false;
      const swiped = Math.abs(dx) >= threshold && Math.abs(dx) >= Math.abs(dy);
      if (swiped) (rtlX(dx) < 0 ? onLeft : onRight)();
      else if (dragged && onSettle) onSettle();
    });
    el.addEventListener("pointercancel", () => {
      const dragged = captured;
      startX = null; captured = false;
      if (dragged && onSettle) onSettle();
    });
  }

  // Plain string → the old faint one-liner (used for "nothing matches your
  // filters", where there's no useful add action). An object → the richer
  // first-run empty state: icon badge, title, body, primary CTA, hint line.
  function emptyState(msg) {
    if (typeof msg === "string") return el("div", "empty", msg);
    const { glyph, title, body, action, onAction, hint } = msg;
    const wrap = el("div", "empty-state");
    // An icon name, or text when it isn't one: the Ledger's is the currency sign.
    const mark = el("div", "empty-glyph");
    if (window.LifeLogIcons.has(glyph)) mark.appendChild(ico(glyph)); else mark.textContent = glyph;
    wrap.appendChild(mark);
    wrap.appendChild(el("h2", null, title));
    wrap.appendChild(el("p", "empty-body", body));
    // Next releases has nothing to add from: its items arrive by syncing.
    if (action) {
      const btn = el("button", "btn btn-primary", "+ " + action);
      btn.type = "button";
      btn.onclick = onAction;
      wrap.appendChild(btn);
    }
    if (hint) wrap.appendChild(el("p", "empty-hint", hint));
    return wrap;
  }

  // Shared month-card header for Timeline and Finance: a label + count on
  // the left/right, plus an optional bulk "select all in this month"
  // checkbox (replacing the optional quick-add "+" while bulk mode is on,
  // since both live in the same corner).
  function monthCardHeader(label, count, selectableItems, opts) {
    const h = el("h3");
    const left = el("span", "mc-left");
    if (state.bulk.active && selectableItems.length) {
      const allSelected = selectableItems.every((b) => state.bulk.selected.has(b.id));
      const cb = document.createElement("input");
      cb.type = "checkbox"; cb.className = "bulk-check";
      cb.checked = allSelected;
      // Some-but-not-all shows the tri-state bar instead of an empty box,
      // so a partly-selected group doesn't read as untouched.
      cb.indeterminate = !allSelected && selectableItems.some((b) => state.bulk.selected.has(b.id));
      cb.title = i18n.t("Select all in {group}", { group: label });
      cb.onclick = (ev) => { ev.stopPropagation(); toggleBulkCategoryAll(selectableItems); };
      left.appendChild(cb);
    }
    left.appendChild(el("span", null, label));
    h.appendChild(left);
    const right = el("span", "mc-right");
    right.appendChild(el("span", "mc", String(count)));
    if (opts && opts.onAdd && !state.bulk.active) {
      const addBtn = el("button", "month-add-btn", "+");
      addBtn.type = "button";
      addBtn.title = i18n.t("Add to {group}", { group: label });
      addBtn.setAttribute("aria-label", addBtn.title);
      addBtn.onclick = (ev) => { ev.stopPropagation(); opts.onAdd(); };
      right.appendChild(addBtn);
    }
    h.appendChild(right);
    return h;
  }

  // The actual page for a synced item, so the cover overlay can link out to
  // it — returns "" for anything not derivable (no mediaId, or a source
  // this doesn't know), so the caller can skip showing a button rather
  // than link to a URL that doesn't exist.
  function mediaPageUrl(mediaSource, mediaId) {
    if (!mediaSource || !mediaId) return "";
    const enc = encodeURIComponent(mediaId);
    switch (mediaSource) {
      case "steam": return `https://store.steampowered.com/app/${enc}`;
      case "rawg": return `https://rawg.io/games/${enc}`;
      case "steamgriddb": return `https://www.steamgriddb.com/game/${enc}`;
      // IGDB's short game link is its id in base 36.
      case "igdb": return /^\d+$/.test(mediaId) ? `https://www.igdb.com/g/${Number(mediaId).toString(36)}` : "";
      case "tmdb-movie": return `https://www.themoviedb.org/movie/${enc}`;
      case "tmdb-tv": return `https://www.themoviedb.org/tv/${enc}`;
      case "anilist-anime": return `https://anilist.co/anime/${enc}`;
      case "anilist-manga": return `https://anilist.co/manga/${enc}`;
      case "jikan-anime": return `https://myanimelist.net/anime/${enc}`;
      case "jikan-manga": return `https://myanimelist.net/manga/${enc}`;
      case "openlibrary": return `https://openlibrary.org${mediaId.startsWith("/") ? "" : "/"}${mediaId}`;
      case "googlebooks": return `https://books.google.com/books?id=${enc}`;
      case "hardcover": return `https://hardcover.app/books/${enc}`;
      case "musicbrainz": return `https://musicbrainz.org/release-group/${enc}`;
      default: return "";
    }
  }

  // Cover-overlay quick links (bottom-right of the image) for a synced
  // item: one to the source's own page (Steam, RAWG, TMDB, etc.), and —
  // only for Steam-sourced items, only once resolved — one to GG.deals.
  // Each only ever appears once an actual URL is known; nothing renders
  // for an item with no connection or a source this can't link out to.
  let linkRenderSeq = 0;
  function renderCoverLinkButtons(container, mediaSource, mediaId) {
    if (!container) return;
    container.innerHTML = "";
    if (!mediaSource || !mediaId) return;
    // The GG.deals button can only be added once a price lookup comes back,
    // by which time this container may have been re-rendered for a different
    // item (or moved, below) — so a late arrival checks it is still filling
    // the render it was started for rather than appending a stray button.
    const stamp = String(++linkRenderSeq);
    container.dataset.linkRender = stamp;
    const addLink = (label, url) => {
      // Store urls come from the media APIs; only a web link gets a tap.
      if (!url || !window.LifeLogMarkdown.safeHref(url) || container.dataset.linkRender !== stamp) return;
      const a = document.createElement("a");
      a.href = url; a.target = "_blank"; a.rel = "noopener noreferrer";
      a.className = "cover-link-btn";
      a.textContent = label;
      a.onclick = (ev) => ev.stopPropagation();
      container.appendChild(a);
    };
    addLink(MEDIA_SOURCE_LABELS[mediaSource] || mediaSource, mediaPageUrl(mediaSource, mediaId));
    if (mediaSource === "steam") {
      if (Sync.hasPriceCached(mediaId)) {
        addLink("GG.deals", Sync.ggDealsPageUrl(mediaId));
      } else {
        Sync.loadBacklogPrices([{ mediaSource, mediaId }]).then(() => addLink("GG.deals", Sync.ggDealsPageUrl(mediaId)));
      }
    }
  }

  // Which of a modal's two link rows gets filled. The overlay row sits inside
  // the cover block, which is hidden for an item with no artwork — and for
  // one whose cover URL turns out to be a dead image — so the links used to
  // disappear along with a picture they have nothing to do with. They fall
  // back to a plain row under the modal title instead. Only one row is ever
  // filled; the other is emptied, so nothing shows twice.
  function renderMediaLinks(overlayEl, rowEl, hasCover, mediaSource, mediaId) {
    const other = hasCover ? rowEl : overlayEl;
    if (other) other.innerHTML = "";
    renderCoverLinkButtons(hasCover ? overlayEl : rowEl, mediaSource, mediaId);
  }

  // ---------- How Long to Beat times and review scores (0.282.0) ----------
  // Kept on a Steam game by Sync's game-times fill (sync.js). `hltb` holds
  // minutes for the three ways HLTB times a game plus the day they were
  // asked; `reviews` holds OpenCritic's and Metacritic's user score.
  const GAME_TIME_KINDS = [["story", i18n.t("Main Story")], ["extras", i18n.t("Main + Extras")], ["complete", i18n.t("Completionist")]];
  const REVIEW_LABELS = { opencritic: "OpenCritic", metauser: "Metacritic" };
  const hasGameTimes = (h) => !!(h && GAME_TIME_KINDS.some(([k]) => h[k] > 0));
  // The sheet's three times, labelled, as one strip: over the cover's foot
  // when there is a cover, in the plain row under the title when there
  // isn't. A tap opens the game's page on How Long to Beat.
  // Anything else with a length (a film's runtime, a show's seasons and
  // episodes, a book's pages, RAWG's playtime) shows it in the same strip on
  // the cover (0.282.1), with a show's status cells on its right (0.282.2).
  // True when the strip went up with the length in it.
  function renderGameTimes(onCover, inRow, hasCover, hltb, length, statusCells) {
    for (const box of [onCover, inRow]) { if (box) { box.innerHTML = ""; box.hidden = true; } }
    const box = hasCover ? onCover : inRow;
    if (!box) return false;
    if (hasGameTimes(hltb)) {
      box.appendChild(gameTimesStrip(hltb));
      box.hidden = false;
      return false;
    }
    const cells = hasCover ? [...lengthCells(length), ...(statusCells || [])] : [];
    if (!cells.length) return false;
    const strip = el("div", "game-times");
    for (const [label, value] of cells) {
      const cell = el("span", "game-time");
      cell.appendChild(el("span", "game-time-label", label));
      cell.appendChild(el("span", "game-time-value", value));
      strip.appendChild(cell);
    }
    box.appendChild(strip);
    box.hidden = false;
    return true;
  }
  // "2 seasons · 20 episodes" → [["Seasons","2"],["Episodes","20"]]; a
  // runtime like "2h 10m", or anything else, is one cell.
  const LENGTH_UNITS = { hr: "Playtime", hrs: "Playtime", page: "Pages", pages: "Pages", episode: "Episodes", episodes: "Episodes",
    season: "Seasons", seasons: "Seasons", chapter: "Chapters", chapters: "Chapters", volume: "Volumes", volumes: "Volumes" };
  const LENGTH_NAMES = { Playtime: i18n.t("Playtime"), Pages: i18n.t("Pages"), Episodes: i18n.t("Episodes"), Seasons: i18n.t("Seasons"), Chapters: i18n.t("Chapters"), Volumes: i18n.t("Volumes") };
  function lengthCells(length) {
    const text = String(length || "").trim();
    if (!text) return [];
    return text.split(" · ").map((part) => {
      const m = /^([\d.,½]+)\s+([a-z]+)$/i.exec(part.trim());
      const unit = m && LENGTH_UNITS[m[2].toLowerCase()];
      if (unit === "Playtime") return [LENGTH_NAMES[unit], i18n.t("{hours} h", { hours: m[1] })];
      if (unit) return [LENGTH_NAMES[unit], m[1]];
      return [/^\d+h( \d+m)?$|^\d+m$/.test(part.trim()) ? i18n.t("Runtime") : i18n.t("Length"), Dates.lengthText(part.trim())];
    });
  }
  // On a cover the scores are pills in the top-left corner, opposite the
  // store links (0.282.1), each "Site score" (0.282.2): the source's own
  // rating ("84 Metacritic", "7.8 TMDB", "85% AniList", as media.js keeps
  // it) first, then OpenCritic's and Metacritic's users' for a Steam game.
  const RATING_SITES = { OL: "Open Library", Jikan: "MyAnimeList" };
  function ratingPill(externalRating) {
    const m = /^([\d.]+%?)\s+(.+)$/.exec(String(externalRating || "").trim());
    if (!m) return externalRating ? { site: "", score: String(externalRating).trim() } : null;
    return { site: RATING_SITES[m[2]] || m[2], score: m[1] };
  }
  function renderCoverScores(box, reviews, externalRating) {
    if (!box) return;
    box.innerHTML = "";
    const own = ratingPill(externalRating);
    if (own) {
      const text = own.site ? own.site + " " + own.score : "★ " + own.score;
      const pill = el("span", "cover-link-btn cover-score", text);
      pill.title = text;
      box.appendChild(pill);
    }
    if (!reviews) return;
    for (const site of Object.keys(REVIEW_LABELS)) {
      const r = reviews[site];
      if (!r) continue;
      const pill = document.createElement(r.url ? "a" : "span");
      pill.className = "cover-link-btn cover-score";
      pill.textContent = REVIEW_LABELS[site] + " " + r.score;
      const name = REVIEW_LABELS[site] + " " + r.score + (r.verdict ? ", " + r.verdict : "");
      pill.title = name;
      pill.setAttribute("aria-label", name);
      if (r.url) {
        pill.href = r.url; pill.target = "_blank"; pill.rel = "noopener noreferrer";
        pill.onclick = (ev) => ev.stopPropagation();
      }
      box.appendChild(pill);
    }
  }
  function gameTimesStrip(hltb) {
    const strip = document.createElement(hltb.url ? "a" : "div");
    strip.className = "game-times";
    if (hltb.url) {
      strip.href = hltb.url; strip.target = "_blank"; strip.rel = "noopener noreferrer";
      strip.onclick = (ev) => ev.stopPropagation();
    }
    const said = [];
    for (const [k, label] of GAME_TIME_KINDS) {
      if (!(hltb[k] > 0)) continue;
      const cell = el("span", "game-time");
      cell.appendChild(el("span", "game-time-label", label));
      cell.appendChild(el("span", "game-time-value", window.LifeLogMedia.gameHours(hltb[k]).replace(" hrs", " " + i18n.t("h"))));
      strip.appendChild(cell);
      said.push(label + " " + window.LifeLogMedia.gameHours(hltb[k]));
    }
    const site = hltb.from === "igdb" ? "IGDB" : "How Long to Beat";
    strip.setAttribute("aria-label", site + ": " + said.join(", ") + (hltb.url ? ". " + i18n.t("Opens {site}", { site }) : ""));
    return strip;
  }
  // A sheet's game info sits in its hidden #fGameInfo / #bGameInfo as
  // { id, src, hltb, reviews }, tied to the Steam App ID (or IGDB id) it was
  // asked for, so a re-sync to another game drops the old one's times
  // instead of showing them under the new cover.
  const GAME_TIME_SOURCES = ["steam", "igdb"];
  function readGameInfo(prefix, mediaSource, mediaId) {
    let v = null;
    try { v = JSON.parse($("#" + prefix + "GameInfo").value || "null"); } catch (e) { v = null; }
    return v && GAME_TIME_SOURCES.includes(mediaSource) && mediaId && v.id === String(mediaId) && (v.src || "steam") === mediaSource ? v : null;
  }
  function seedGameInfo(prefix, item) {
    const ok = item && GAME_TIME_SOURCES.includes(item.mediaSource) && item.mediaId && (item.hltb || item.reviews);
    $("#" + prefix + "GameInfo").value = ok ? JSON.stringify({ id: String(item.mediaId), src: item.mediaSource, hltb: item.hltb || null, reviews: item.reviews || null }) : "";
  }
  // Paints a sheet's times (over the cover, or in the row under the title)
  // and review line, then, for a Steam game whose times are missing or a
  // month old, asks for them; `onFresh(info)` runs if the answer lands while
  // the sheet still shows that game, after it has been stored in the sheet.
  // True when the times are on show, so the sheet can leave out the plain
  // length line that would only repeat Main Story.
  // `facts` is what else the cover shows: { length, status (cells), rating }.
  function paintGameInfo(prefix, sheet, hasCover, metaEl, mediaSource, mediaId, onFresh, facts) {
    const info = readGameInfo(prefix, mediaSource, mediaId);
    const f = facts || {};
    const lengthShown = renderGameTimes($("#" + sheet + "GameTimes"), $("#" + sheet + "GameTimesRow"), hasCover, info && info.hltb, f.length, f.status);
    // Metacritic's user score only stands in when the source has no
    // Metacritic (critic) score of its own: two "Metacritic" pills can't be
    // told apart (0.282.2).
    let reviews = info && info.reviews;
    if (reviews && reviews.metauser && /Metacritic$/.test(String(f.rating || "").trim())) {
      reviews = { ...reviews }; delete reviews.metauser;
    }
    renderCoverScores($("#" + sheet + "CoverScores"), hasCover && reviews, hasCover && f.rating);
    if (!hasCover) appendReviewScores(metaEl, reviews);
    const shown = hasGameTimes(info && info.hltb) || lengthShown;
    if (!GAME_TIME_SOURCES.includes(mediaSource) || !mediaId || !Sync.gameTimesDue({ mediaSource, mediaId, hltb: info && info.hltb })) return shown;
    const key = prefix + ":" + mediaId;
    if (gameInfoAsking.has(key)) return shown;
    gameInfoAsking.add(key);
    Sync.gameTimesFor(mediaId, mediaSource).then((fresh) => {
      gameInfoAsking.delete(key);
      if (!fresh || $("#" + prefix + "MediaId").value !== String(mediaId)) return;
      const today = new Date();
      const at = today.getFullYear() + "-" + String(today.getMonth() + 1).padStart(2, "0") + "-" + String(today.getDate()).padStart(2, "0");
      $("#" + prefix + "GameInfo").value = JSON.stringify({ id: String(mediaId), src: mediaSource, hltb: { ...(fresh.hltb || {}), at }, reviews: fresh.reviews || (info && info.reviews) || null });
      onFresh(fresh);
    });
    return shown;
  }
  const gameInfoAsking = new Set();
  // The sheet's game info, ready to save onto `item`, or cleared from it
  // when the sheet no longer shows a Steam or IGDB game.
  function saveGameInfo(prefix, item) {
    const info = readGameInfo(prefix, item.mediaSource, item.mediaId);
    delete item.hltb; delete item.reviews;
    if (info) Journal.sanitizeGameInfo(info, item);
  }

  // "OpenCritic 94 · Metacritic 85", each a link to its page.
  function appendReviewScores(container, reviews) {
    if (!container || !reviews) return;
    const sites = Object.keys(REVIEW_LABELS).filter((s) => reviews[s]);
    if (!sites.length) return;
    const line = el("p", "game-reviews");
    sites.forEach((site, i) => {
      if (i) line.appendChild(document.createTextNode(" · "));
      const r = reviews[site];
      const text = REVIEW_LABELS[site] + " " + r.score;
      if (r.url) {
        const a = document.createElement("a");
        a.href = r.url; a.target = "_blank"; a.rel = "noopener noreferrer"; a.textContent = text;
        if (r.verdict) a.title = r.verdict;
        line.appendChild(a);
      } else line.appendChild(el("span", null, text));
    });
    container.appendChild(line);
  }

  // ---------- per-item sync overrides ----------
  // Media metadata is re-fetched freely — a bulk sync, a re-pick, the 🔭
  // release re-check — and every refresh rewrites whatever it finds. That is
  // the point, right up until a source is simply wrong about something and
  // you want your own value to stick. Ticking a field in a modal's Advanced
  // foldout records it here as `overrides: { release: true, … }`, and every
  // sync path writes around the ticked ones. Absent on items that never use
  // it, so nothing changes for anything that doesn't.
  function isOverridden(item, key) {
    return !!(item && item.overrides && item.overrides[key]);
  }

  // Kept as an object rather than a list so it reads the same as it stores;
  // dropped entirely when nothing is ticked, so an item that has never used
  // the foldout stays byte-identical to how it saved before this existed.
  // A ticked key this build doesn't list (a newer build's field) stays too,
  // so an older device saving the item doesn't untick it.
  function sanitizeOverrides(overrides, keys) {
    const out = {};
    for (const key of keys) if (overrides && overrides[key]) out[key] = true;
    if (overrides && typeof overrides === "object") {
      for (const key of Object.keys(overrides)) if (!keys.includes(key) && overrides[key] === true) out[key] = true;
    }
    return Object.keys(out).length ? out : null;
  }

  // Forward compatibility, and the reason every sanitizer takes a set of the
  // keys it knows. Each of them is a whitelist — it copies the fields it
  // recognizes and drops the rest, which is what keeps junk out of an
  // imported file. The cost used to be paid by whichever device was behind:
  // a build older than the data silently deleted every field newer than
  // itself, and because the merge decides by content rather than by
  // timestamp (see mergeCollection in merge.js), that deletion then won on
  // every other device too. One phone left on a stale build could wipe a new
  // field off the whole backlog.
  // So anything the sanitizer doesn't name rides along untouched instead. It
  // can't collide with a field the app does use — those are all named — and
  // an old build now carries a newer one's data through load → merge → save
  // intact. Junk from a hand-edited import rides along too, which is the
  // trade: inert extra keys in the file, against silent data loss.
  function keepUnknown(src, out, known) {
    for (const key of Object.keys(src || {})) if (!known.has(key)) out[key] = src[key];
    return out;
  }

  // The four functions below drive a modal's foldout from a spec its own
  // module supplies — one entry per overridable field, each naming its
  // checkbox and value inputs plus a `pull` (copy the current synced value
  // into the foldout) and a `push` (copy the ticked value back into the form
  // the save reads). Keeping pull/push with the module means a compound
  // field like a release date — a date, a precision and a status behind one
  // tick — stays where its parsing lives, and this stays generic.

  // Modal open: show every field's current value, tick what the item has
  // pinned. Pulls even the ticked ones, since on open the stored value *is*
  // the pinned value.
  function initOverrideFields(spec, item) {
    spec.forEach((f) => { f.pull(); $(f.check).checked = isOverridden(item, f.key); });
    refreshOverrideFields(spec);
  }

  // After anything repaints the form (a sync landing, a tick changing): an
  // unticked field follows whatever the sync now says, a ticked one is left
  // showing what you typed.
  function refreshOverrideFields(spec) {
    spec.forEach((f) => {
      const on = $(f.check).checked;
      const row = $(f.check).closest(".ovr");
      if (row) row.classList.toggle("is-pinned", on);
      if (!on) f.pull();
    });
  }

  // The pin is the switch; typing in a field (or changing its status or
  // tick) pins it too, since an edit to an unpinned value would be lost
  // to the next sync anyway. Unpinning puts the synced value back.
  function wireOverrideFields(spec) {
    spec.forEach((f) => {
      $(f.check).onchange = () => refreshOverrideFields(spec);
      f.inputs.forEach((id) => {
        const input = $(id);
        if (!input) return;
        input.addEventListener(input.tagName === "SELECT" || input.type === "checkbox" ? "change" : "input", () => {
          if ($(f.check).checked) return;
          $(f.check).checked = true;
          refreshOverrideFields(spec);
        });
      });
    });
  }

  // Save: ticked fields overwrite the form's synced values, so the rest of
  // the save path reads them without knowing any of this happened.
  function pushOverrideValues(spec) {
    spec.forEach((f) => { if ($(f.check).checked) f.push(); });
  }

  function readOverrideChecks(spec) {
    const out = {};
    spec.forEach((f) => { if ($(f.check).checked) out[f.key] = true; });
    return Object.keys(out).length ? out : null;
  }

  function toggleBulkMode() {
    state.bulk.active = !state.bulk.active;
    state.bulk.selected.clear();
    if (state.bulk.active) clearBulkRun();
    render();
  }

  function setBulkItem(id, value, opts) {
    if (state.bulk.selected.has(id) === value) return;
    bulkLastId = id;
    if (value) state.bulk.selected.add(id); else state.bulk.selected.delete(id);
    if (opts && opts.skipRender) {
      // Mid-drag: update the checkbox in place instead of re-rendering, since a
      // full render() while the pointer is still down can detach the element the
      // gesture started on and cause mobile browsers to cancel the touch early.
      // The box's own parent gets is-selected as well, for rows big enough to
      // want more than a 14px tick (note cards); on the rows that don't style
      // it the class is inert, which keeps this from naming views.
      document.querySelectorAll(`.bulk-check[data-bulk-id="${id}"]`).forEach((cb) => {
        cb.checked = value;
        if (cb.parentElement) cb.parentElement.classList.toggle("is-selected", value);
      });
      return;
    }
    render();
  }

  function toggleBulkItem(id) { setBulkItem(id, !state.bulk.selected.has(id)); }

  function toggleBulkCategoryAll(catItems) {
    const allSelected = catItems.every((b) => state.bulk.selected.has(b.id));
    catItems.forEach((b) => {
      if (allSelected) state.bulk.selected.delete(b.id);
      else state.bulk.selected.add(b.id);
    });
    render();
  }

  // One bar, reused. There is only ever one on screen — whichever view is
  // active builds it — so it is held here rather than per view, and its
  // controls are reconciled rather than rebuilt: the count ticks as you
  // select without the move-select closing under you mid-choice.
  //
  // The jump-nav carousel next door is deliberately NOT converted. It is
  // three nodes that slide as a unit, its transition:none / offsetWidth flush
  // is doing precise work, and the 0.136.1 profile found it costs nothing.
  let bulkBarEl = null;

  function bulkActionBar(opts) {
    const { categories, onMove, onDelete, onSync, deleteLabel } = opts;
    const empty = state.bulk.selected.size === 0;
    // A run re-renders after every item, so the bar's own disabled state has
    // to come from the run rather than from a flag the caller set once —
    // otherwise each re-render hands the Sync button straight back and a
    // second run can start on top of the first.
    const busy = !!(bulkRun && bulkRun.active);
    if (!bulkBarEl) {
      bulkBarEl = el("div", "bulk-bar");
      // The notice stack sits above the bar (0.267.1). A detached bar
      // measures 0, which drops the stack back down.
      if (window.ResizeObserver) new ResizeObserver(() => {
        const h = bulkBarEl.isConnected ? bulkBarEl.offsetHeight : 0;
        document.documentElement.style.setProperty("--bulkbar-h", h ? h + 10 + "px" : "0px");
      }).observe(bulkBarEl);
    }

    const parts = [
      { key: "count", kind: "count" },
      { key: "progress", kind: "progress" },
      // Both optional: Notes carry no category, so they get a bar that is
      // Delete and Cancel and nothing that would sit there permanently
      // disabled pretending otherwise.
      ...(onMove ? [{ key: "move", kind: "move" }] : []),
      ...(onSync ? [{ key: "sync", kind: "sync" }] : []),
      { key: "delete", kind: "delete" },
      { key: "cancel", kind: "cancel" },
    ];

    reconcile(bulkBarEl, parts, {
      keyOf: (part) => part.key,
      create: (part) => {
        if (part.kind === "count") return el("span", "bulk-count");
        if (part.kind === "progress") {
          // A button, not a span: while a run is going this is the only
          // handle on what it is actually doing.
          const b = el("button", "bulk-progress");
          b.type = "button";
          b.onclick = openBulkProgressPanel;
          return b;
        }
        if (part.kind === "move") {
          const sel = document.createElement("select");
          sel.className = "bulk-move-select";
          // Reads the handler off the node, since the bar outlives the view
          // that built it and onMove differs per view.
          sel.onchange = async () => {
            if (!sel.value) return;
            const fn = sel.__onMove;
            if (fn) await fn(sel.value);
          };
          return sel;
        }
        const btn = el("button", part.kind === "delete" ? "btn btn-sm btn-danger" : "btn btn-sm");
        btn.type = "button";
        if (part.kind === "sync") btn.onclick = () => btn.__onSync && btn.__onSync(btn);
        if (part.kind === "delete") btn.onclick = () => btn.__onDelete && btn.__onDelete();
        if (part.kind === "cancel") btn.onclick = toggleBulkMode;
        return btn;
      },
      update: (node, part) => {
        if (part.kind === "count") { node.textContent = i18n.t("{n} selected", { n: state.bulk.selected.size }); return; }
        if (part.kind === "progress") {
          const run = bulkRun;
          node.hidden = !run;
          if (!run) { node.textContent = ""; return; }
          node.textContent = `${run.done}/${run.total}` + (run.active ? "" : " · " + i18n.t("done"));
          node.title = i18n.t("See what happened to each item");
          return;
        }
        if (part.kind === "move") {
          node.__onMove = onMove;
          node.disabled = empty || busy;
          // Left alone while it's the thing being used, the same rule
          // reconcile applies to any live input.
          if (document.activeElement === node) return;
          fillSelect(node, [
            { value: "", label: i18n.t("Move to category…") },
            ...categories.flatMap((c) => [{ value: c.name, label: c.name },
              ...(c.subs || []).map((x) => ({ value: Finance.subKey(c.name, x.name), label: "\u00a0\u00a0\u00a0\u00a0" + x.name }))]),
          ], "");
          return;
        }
        node.disabled = part.kind === "cancel" ? busy : (empty || busy);
        if (part.kind === "sync") { node.__onSync = onSync; window.LifeLogIcons.setLabel(node, "refresh-cw", i18n.t("Sync")); }
        if (part.kind === "delete") { node.__onDelete = onDelete; node.__remove = !!deleteLabel; node.textContent = deleteLabel || i18n.t("Delete"); }
        if (part.kind === "cancel") node.textContent = i18n.t("Cancel");
      },
    });
    return bulkBarEl;
  }

  // ---------- bulk run progress ----------
  // A bulk media pull is a minute of network with nothing to look at. This
  // records what happened to each item as it happens, so the count in the bar
  // can be pressed to see the whole list: what came back, what was skipped and
  // why, what failed and with what error, what is still waiting.
  //
  // Held here rather than in journal.js/backlog.js because both run the same
  // shape of loop and the bar they report into belongs to this file.
  let bulkRun = null; // { rows: [{id,title,state,detail}], total, done, active }

  // A finished run is left in place so the pill can still be pressed, but it
  // belongs to the selection that produced it — entering bulk mode again is a
  // new session, and last time's "12/12 · done" is not news about it.
  function clearBulkRun() {
    bulkRun = null;
    closeBulkProgressPanel();
  }

  // Each run is also a job (src/jobs.js), so it shows in Activity, keeps
  // going with the phone app put away, and can be stopped there.
  function startBulkRun(rows) {
    if (bulkRun && bulkRun.job) bulkRun.job.finish();
    const total = rows.length;
    bulkRun = {
      rows: rows.map((r) => ({ ...r, state: "pending", detail: "" })),
      total, done: 0, active: true,
      job: window.LifeLogJobs ? window.LifeLogJobs.begin({ label: i18n.tn(total, "Syncing {n} item with its media info", "Syncing {n} items with their media info") }) : null,
    };
    if (bulkRun.job) bulkRun.job.progress(0, total);
    renderBulkProgressPanel();
  }

  const bulkStopping = () => !!(bulkRun && bulkRun.job && bulkRun.job.stopping);

  // `outcome`, not `state` — this file's `state` is the whole app's data, and
  // shadowing it here is one edit away from a very confusing bug.
  function markBulkItem(id, outcome, detail) {
    if (!bulkRun) return;
    const row = bulkRun.rows.find((r) => r.id === id);
    if (!row) return;
    if (row.state === "pending") bulkRun.done++;
    row.state = outcome;
    row.detail = detail || "";
    if (bulkRun.job) bulkRun.job.progress(bulkRun.done, bulkRun.total, row.title);
    renderBulkProgressPanel();
  }

  // Anything that didn't come back clean opens the panel by itself: a toast
  // saying "skipped 3" is exactly the sentence that makes you want the list.
  function finishBulkRun() {
    if (!bulkRun) return;
    bulkRun.active = false;
    if (bulkRun.job) {
      const n = bulkRun.rows.filter((r) => r.state === "done").length;
      bulkRun.job.finish(i18n.t("Synced {n} of {total}", { n, total: bulkRun.total }));
    }
    if (bulkRun.rows.some((r) => r.state !== "done")) openBulkProgressPanel();
    else renderBulkProgressPanel();
  }

  const BULK_GLYPH = { done: "check", skipped: "triangle-alert", failed: "x", pending: "circle" };

  function openBulkProgressPanel() {
    if (!bulkRun) return;
    $("#bulkProgressModal").hidden = false;
    renderBulkProgressPanel();
  }
  function closeBulkProgressPanel() { const m = $("#bulkProgressModal"); if (m) m.hidden = true; }

  // Refreshed on every item, and cheap enough to do that way: the list is the
  // selection, which is bounded by what you could plausibly tick.
  function renderBulkProgressPanel() {
    const modal = $("#bulkProgressModal");
    if (!modal || modal.hidden || !bulkRun) return;
    const { rows, total, done, active } = bulkRun;
    const counts = { done: 0, skipped: 0, failed: 0 };
    rows.forEach((r) => { if (counts[r.state] != null) counts[r.state]++; });
    $("#bulkProgressTitle").textContent = active ? i18n.t("Syncing {done} of {total}", { done, total }) : i18n.tn(total, "Finished — {n} item", "Finished — {n} items");
    const parts = [];
    if (counts.done) parts.push(i18n.tn(counts.done, "{n} updated", "{n} updated"));
    if (counts.skipped) parts.push(i18n.tn(counts.skipped, "{n} skipped", "{n} skipped"));
    if (counts.failed) parts.push(i18n.tn(counts.failed, "{n} failed", "{n} failed"));
    $("#bulkProgressSummary").textContent = parts.join(" · ") || i18n.t("Nothing yet");
    const list = $("#bulkProgressList");
    list.replaceChildren(...rows.map((r) => {
      const row = el("div", "bulkp-row is-" + r.state);
      row.appendChild(el("span", "bulkp-glyph")).appendChild(ico(BULK_GLYPH[r.state] || "circle"));
      const name = el("span", "bulkp-name", r.title || "(untitled)");
      name.title = r.title || "";
      row.appendChild(name);
      if (r.detail) {
        const d = el("span", "bulkp-detail", r.detail);
        d.title = r.detail;
        row.appendChild(d);
      }
      return row;
    }));
  }

  // ---------- Activity (0.244.0) ----------
  // Everything src/jobs.js is running, waiting on or has just finished, with
  // a Stop on each. The header button shows only while something is going,
  // or after something failed until you've looked; Settings → Activity opens
  // it any time.
  const Jobs = window.LifeLogJobs;
  const ACTIVITY_GLYPH = { queued: "circle", running: "loader", done: "check", failed: "x", stopped: "square" };
  let activitySeenFailure = 0, activitySeenLeft = false;
  let activityTick = null;

  function spanText(ms) {
    const sec = Math.max(1, Math.round(ms / 1000));
    if (sec < 60) return sec + "s";
    const min = Math.round(sec / 60);
    if (min < 60) return i18n.t("{min} min", { min });
    return i18n.t("{h} h {min} min", { h: Math.floor(min / 60), min: min % 60 });
  }

  function activityMeta(job, now) {
    if (job.state === "queued") {
      const ahead = Jobs.list().find((j) => j.lane === job.lane && j.state === "running");
      return ahead ? i18n.t("Waiting for {job}", { job: ahead.label.toLowerCase() }) : i18n.t("Waiting");
    }
    if (job.state === "running") {
      const parts = [];
      if (job.total) parts.push(i18n.t("{done} of {total}", { done: job.done, total: job.total }));
      const left = Jobs.eta(job, now);
      if (left != null) parts.push(i18n.t("about {time} left", { time: spanText(left) }));
      else parts.push(i18n.t("{time} so far", { time: spanText(now - job.startedAt) }));
      if (job.stopping) parts.push(i18n.t("stopping…"));
      else if (job.detail) parts.push(job.detail);
      return parts.join(" · ");
    }
    const took = job.startedAt ? " · " + i18n.t("took {time}", { time: spanText(job.endedAt - job.startedAt) }) : "";
    return (job.result || (job.state === "stopped" ? i18n.t("Stopped") : job.state === "failed" ? i18n.t("Didn't finish") : i18n.t("Done"))) + took;
  }

  function activityRow(job, now) {
    const row = el("div", "activity-row is-" + job.state);
    row.appendChild(el("span", "activity-glyph")).appendChild(ico(ACTIVITY_GLYPH[job.state] || "circle"));
    const text = el("div", "activity-text");
    text.appendChild(el("span", "activity-label", job.label));
    const meta = el("span", "activity-meta", activityMeta(job, now));
    meta.title = meta.textContent;
    text.appendChild(meta);
    if (job.state === "running" || job.state === "queued") {
      const bar = el("div", "activity-bar" + (job.total || job.state === "queued" ? "" : " is-unknown"));
      const fill = el("span", "activity-fill");
      if (job.total) fill.style.width = Math.min(100, Math.round((job.done / job.total) * 100)) + "%";
      bar.appendChild(fill);
      text.appendChild(bar);
    }
    row.appendChild(text);
    if ((job.state === "running" || job.state === "queued") && job.stoppable) {
      const stop = el("button", "btn btn-sm activity-stop", job.stopping ? i18n.t("Stopping…") : i18n.t("Stop"));
      stop.type = "button";
      stop.disabled = job.stopping;
      stop.setAttribute("aria-label", i18n.t("Stop {job}", { job: job.label.toLowerCase() }));
      stop.onclick = () => job.stop();
      row.appendChild(stop);
    }
    return row;
  }

  // A pass the app was killed in the middle of (0.245.0): what it was, and a
  // way to run it again, which picks up where it got to.
  function unfinishedRow(r) {
    const row = el("div", "activity-row is-unfinished");
    row.appendChild(el("span", "activity-glyph")).appendChild(ico("triangle-alert"));
    const text = el("div", "activity-text");
    text.appendChild(el("span", "activity-label", r.label));
    text.appendChild(el("span", "activity-meta", i18n.t("Didn't finish — the app was closed while it ran")));
    row.appendChild(text);
    const again = el("button", "btn btn-sm activity-stop", i18n.t("Run again"));
    again.type = "button";
    again.onclick = () => Jobs.runAgain(r);
    row.appendChild(again);
    const drop = el("button", "btn btn-icon btn-sm activity-dismiss");
    drop.appendChild(ico("x"));
    drop.type = "button";
    drop.title = i18n.t("Dismiss");
    drop.setAttribute("aria-label", i18n.t("Dismiss {job}", { job: r.label.toLowerCase() }));
    drop.onclick = () => Jobs.dismiss(r);
    row.appendChild(drop);
    return row;
  }

  function renderActivity() {
    const modal = $("#activityModal");
    if (!modal || modal.hidden) { syncActivityButton(); return; }
    const now = Date.now();
    const jobs = Jobs.visible();
    const going = jobs.filter((j) => j.state === "running" || j.state === "queued");
    const finished = jobs.filter((j) => !(j.state === "running" || j.state === "queued")).reverse();
    const list = $("#activityList");
    const left = Jobs.unfinished();
    list.replaceChildren(...going.map((j) => activityRow(j, now)), ...left.map(unfinishedRow), ...finished.map((j) => activityRow(j, now)));
    if (!jobs.length && !left.length) {
      list.appendChild(el("p", "activity-empty", i18n.t("Nothing running. Imports, re-checks and syncs show here while they work, and for a while after.")));
    }
    const hint = $("#activityHint");
    hint.textContent = going.length && Platform.android
      ? i18n.t("These keep going with the app put away; Android shows a notification while they do")
      : going.length && Platform.ios
        ? i18n.t("iOS gives these about 30 seconds with the app put away, then they carry on when you're back")
        : "";
    hint.hidden = !hint.textContent;
    $("#activityStopAllBtn").hidden = going.filter((j) => j.stoppable && !j.stopping).length < 2;
    $("#activityClearBtn").hidden = !finished.length && !left.length;
    activitySeenFailure = Math.max(activitySeenFailure, ...jobs.filter((j) => j.failed).map((j) => j.id), 0);
    activitySeenLeft = true;
    syncActivityButton();
  }

  function syncActivityButton() {
    const btn = $("#activityBtn");
    if (!btn) return;
    const jobs = Jobs.visible();
    const going = jobs.filter((j) => j.state === "running" || j.state === "queued");
    const unseenFailure = jobs.some((j) => j.failed && j.id > activitySeenFailure) || (!activitySeenLeft && Jobs.unfinished().length > 0);
    const busy = !!going.length || unseenFailure;
    btn.classList.toggle("is-busy", busy);
    btn.classList.toggle("is-failed", !going.length && unseenFailure);
    const lead = going.find((j) => j.state === "running") || going[0];
    const known = lead && lead.total ? Math.min(100, (lead.done / lead.total) * 100) : 0;
    btn.classList.toggle("is-unknown", !!lead && !lead.total);
    btn.style.setProperty("--activity-progress", String(known));
    $("#activityCount").textContent = going.length > 1 ? String(going.length) : unseenFailure && !going.length ? "!" : "";
    const what = going.length
      ? i18n.tn(going.length, "{n} running", "{n} running") + (lead ? " — " + lead.label + (lead.total ? ", " + i18n.t("{done} of {total}", { done: lead.done, total: lead.total }) : "") : "")
      : unseenFailure ? i18n.t("Something didn't finish — open to see why") : i18n.t("Activity");
    btn.title = what;
    btn.setAttribute("aria-label", i18n.t("Activity: {what}", { what }));
    const pill = $("#activityPill");
    if (pill) {
      pill.hidden = !busy;
      pill.className = btn.className.replace("btn btn-icon activity-btn", "activity-pill").replace(" is-busy", "");
      pill.style.setProperty("--activity-progress", String(known));
      pill.title = what;
      pill.setAttribute("aria-label", i18n.t("Activity: {what}", { what }));
      $("#activityPillText").textContent = going.length
        ? (lead && lead.total ? `${lead.done}/${lead.total} · ` : "") + (lead ? lead.label : "")
        : Jobs.unfinished().length && !activitySeenLeft ? i18n.t("Didn't finish — run it again?") : i18n.t("Didn't finish — see why");
      $("#activityPillMore").textContent = going.length > 1 ? `+${going.length - 1}` : "";
    }
  }

  function openActivity() {
    $("#activityModal").hidden = false;
    renderActivity();
    clearInterval(activityTick);
    // The times on screen move while something runs; nothing else does.
    activityTick = setInterval(() => {
      if ($("#activityModal").hidden) { clearInterval(activityTick); activityTick = null; return; }
      if (Jobs.active().some((j) => j.listed)) renderActivity();
    }, 1000);
  }
  function closeActivity() {
    const m = $("#activityModal");
    if (m) m.hidden = true;
    clearInterval(activityTick);
    activityTick = null;
  }

  function wireActivity() {
    if (!Jobs) return;
    Jobs.subscribe(renderActivity);
    $("#activityBtn").onclick = openActivity;
    $("#activityPill").onclick = openActivity;
    $("#closeActivityBtn").onclick = closeActivity;
    $("#activityStopAllBtn").onclick = () => Jobs.stopAll();
    $("#activityClearBtn").onclick = () => Jobs.clearFinished();
    syncActivityButton();
  }

  // Long-pressing a row is the only way into bulk mode (there's no separate
  // toggle button) — works for touch and mouse alike. Cancelled by movement
  // past a small threshold so it doesn't fire mid-scroll/mid-drag.
  // `kind` also gives the row its right-click menu (see contextMenu below).
  function attachLongPressSelect(row, b, kind) {
    if (kind) attachContextMenu(row, kind, b.id);
    let timer = null, start = null;
    const cancel = () => { if (timer) { clearTimeout(timer); timer = null; } start = null; };
    row.addEventListener("pointerdown", (ev) => {
      if (state.bulk.active) return;
      // A right or middle press is the menu's, never a held select.
      if (ev.button !== 0) return;
      // A list note's rows and add line have a long press of their own:
      // reordering, as in the old To-do panels.
      if (ev.target.closest(".todo-row, .todo-compose")) return;
      start = { x: ev.clientX, y: ev.clientY };
      timer = setTimeout(() => {
        timer = null;
        state.bulk.active = true;
        clearBulkRun();
        state.bulk.selected.clear();
        state.bulk.selected.add(b.id);
        bulkPressedRow = row.closest("[data-id]") || row;
        bulkLastId = b.id;
        render();
      }, 500);
    });
    row.addEventListener("pointermove", (ev) => {
      if (!start) return;
      if (Math.abs(ev.clientX - start.x) > 10 || Math.abs(ev.clientY - start.y) > 10) cancel();
    });
    row.addEventListener("pointerup", cancel);
    row.addEventListener("pointercancel", cancel);
  }

  // ---------- right-click menus (computer) ----------
  // A row's own actions at the pointer: what its sheet or its buttons
  // already do, plus Select (bulk mode with this one ticked) and Delete.
  // Each module registers a builder per kind of row; the rows ask for it
  // through attachLongPressSelect's `kind`. While items are selected, a
  // right-click on any row acts on the selection through the bulk bar's
  // own controls, so the two never disagree. Phones keep the long press:
  // a touch's contextmenu (Android fires one on a long press) is left alone.
  const ctxBuilders = {};
  let ctxEl = null, ctxClose = null, lastPointer = { type: "mouse", at: 0 };
  if (typeof document.addEventListener === "function") document.addEventListener("pointerdown", (ev) => { lastPointer = { type: ev.pointerType, at: Date.now() }; }, true);

  function registerContextMenu(kind, build) { ctxBuilders[kind] = build; }

  function attachContextMenu(row, kind, id) {
    row.addEventListener("contextmenu", (ev) => {
      if (lastPointer.type !== "mouse" && Date.now() - lastPointer.at < 1500) return;
      // Text fields and links keep the system's menu (copy, paste, open).
      if (ev.target.closest && ev.target.closest("input, textarea, select, [contenteditable='true'], a[href]")) return;
      // Over selected text, the page's menu (Copy) comes first.
      if (onSelection(ev)) return;
      const build = ctxBuilders[kind];
      if (!build || isAnyModalOpen()) return;
      let items;
      if (state.bulk.active) {
        if (!bulkKindOk(kind)) return;
        if (!state.bulk.selected.has(id)) setBulkItem(id, true);
        items = bulkMenuItems();
      } else items = build(id, ctxHelpers);
      if (!items || !items.length) return;
      ev.preventDefault();
      ev.stopPropagation();
      // A menu opened from the keyboard (the menu key, Shift+F10) has no
      // pointer position: it opens at the row instead.
      let x = ev.clientX, y = ev.clientY;
      if (!x && !y) { const r = row.getBoundingClientRect(); x = r.left + 24; y = r.top + Math.min(r.height, 40); }
      openContextMenu(x, y, items);
    });
  }
  // Habits have no bulk mode, and the Timeline's In progress rows aren't
  // in its selection; the rest share one.
  const bulkKindOk = (kind) => kind !== "habit" && kind !== "progress";

  // One row through its view's bulk action (Delete asks first and words
  // it right); if you say no, the selection is put back as it was.
  async function runOne(id, bulkAction) {
    const was = { active: state.bulk.active, selected: new Set(state.bulk.selected) };
    state.bulk.selected = new Set([id]);
    await bulkAction();
    if (state.bulk.selected.has(id)) { state.bulk.active = was.active; state.bulk.selected = was.selected; }
  }
  function selectOne(id) {
    bulkLastId = id;
    state.bulk.active = true;
    clearBulkRun();
    state.bulk.selected.clear();
    state.bulk.selected.add(id);
    render();
  }
  const ctxHelpers = {
    runOne, selectOne,
    select: (id) => ({ icon: "square-check-big", label: i18n.t("Select"), run: () => selectOne(id) }),
    del: (id, bulkDelete, label) => ({ icon: "trash", label: label || "Delete", danger: true, run: () => runOne(id, bulkDelete) }),
    divider: { divider: true },
  };

  // The selection's menu, read off the bulk bar: its Move list, its Sync,
  // Delete and Cancel, each running the bar's own control.
  function bulkMenuItems() {
    const bar = bulkBarEl && bulkBarEl.isConnected ? bulkBarEl : null;
    const n = state.bulk.selected.size;
    const items = [{ head: i18n.tn(n, "{n} selected", "{n} selected") }];
    if (!bar) return items.concat([{ icon: "x", label: i18n.t("Clear selection"), run: toggleBulkMode }]);
    const sel = bar.querySelector(".bulk-move-select");
    if (sel && !sel.disabled) {
      const opts = [...sel.options].filter((o) => o.value);
      if (opts.length) items.push({ icon: "layers", label: i18n.t("Move to…"), sub: () => opts.map((o) => ({
        label: o.textContent.trim(), indent: /^\u00a0/.test(o.textContent),
        run: () => { sel.value = o.value; sel.dispatchEvent(new Event("change")); },
      })) });
    }
    const btns = [...bar.querySelectorAll("button")];
    const sync = btns.find((b) => b.__onSync);
    if (sync && !sync.disabled) items.push({ icon: "refresh-cw", label: i18n.t("Sync"), run: () => sync.click() });
    items.push({ divider: true });
    items.push({ icon: "x", label: i18n.t("Clear selection"), run: toggleBulkMode });
    const del = btns.find((b) => b.classList.contains("btn-danger"));
    if (del && !del.disabled) items.push({ icon: "trash", label: del.__remove ? i18n.t("Remove {n}", { n }) : i18n.t("Delete {n}", { n }), danger: true, run: () => del.click() });
    return items;
  }

  function closeContextMenu() {
    if (ctxClose) { ctxClose(); ctxClose = null; }
    if (ctxEl) ctxEl.hidden = true;
  }

  // items: { icon, label, run, danger, sub: () => items, checked } |
  // { divider } | { head }. `sub` swaps the menu for that list in place.
  function openContextMenu(x, y, items) {
    closeContextMenu();
    if (!ctxEl) {
      ctxEl = el("div", "menu-pop ctx-menu");
      ctxEl.setAttribute("role", "menu");
      ctxEl.hidden = true;
      document.body.appendChild(ctxEl);
    }
    const fill = (list, back) => {
      ctxEl.replaceChildren();
      if (back) {
        const b = el("button", "ctx-back");
        b.type = "button";
        b.appendChild(ico("chevron-left"));
        b.appendChild(document.createTextNode(back.label));
        b.onclick = () => { fill(back.items); place(); focusFirst(); };
        ctxEl.appendChild(b);
        ctxEl.appendChild(el("div", "menu-pop-divider"));
      }
      for (const it of list) {
        if (!it || it.hidden) continue;
        if (it.divider) { if (ctxEl.lastChild && !ctxEl.lastChild.classList.contains("menu-pop-divider")) ctxEl.appendChild(el("div", "menu-pop-divider")); continue; }
        if (it.head) { ctxEl.appendChild(el("div", "ctx-head", it.head)); continue; }
        const b = el("button", (it.danger ? "is-danger" : "") + (it.indent ? " is-indent" : ""));
        b.type = "button";
        b.setAttribute("role", "menuitem");
        if (it.icon) b.appendChild(ico(it.icon, it.fill ? "is-fill" : ""));
        else if (!it.indent) b.appendChild(el("span", "ctx-gap"));
        b.appendChild(document.createTextNode(it.label));
        if (it.sub) b.appendChild(ico("chevron-right", "ctx-more"));
        b.onclick = (ev) => {
          ev.stopPropagation();
          if (it.sub) { fill(it.sub(), { label: it.label.replace(/…$/, ""), items: list }); place(); focusFirst(); return; }
          closeContextMenu();
          it.run();
        };
        ctxEl.appendChild(b);
      }
      if (ctxEl.lastChild && ctxEl.lastChild.classList.contains("menu-pop-divider")) ctxEl.lastChild.remove();
    };
    // Opens down and right of the pointer in either language, to its left
    // where it would run off the window. Near the bottom it slides up rather
    // than flipping above, so a submenu of another height stays put: the
    // rect reaches the top of the window, which leaves no "above".
    const place = () => {
      ctxEl.style.left = "0px";
      const flip = x + ctxEl.offsetWidth > window.innerWidth - 8;
      const rtl = document.documentElement.dir === "rtl";
      window.Keel.place.menu(ctxEl, { left: x, right: x, top: 0, bottom: y }, { gap: 0, end: flip !== rtl });
    };
    const buttons = () => [...ctxEl.querySelectorAll("button")];
    const focusFirst = () => { const b = buttons()[0]; if (b) b.focus({ preventScroll: true }); };
    fill(items);
    ctxEl.hidden = false;
    place();
    const back = document.activeElement;
    focusFirst();
    const onDown = (ev) => { if (!ctxEl.contains(ev.target)) closeContextMenu(); };
    const onKey = (ev) => {
      if (ev.key === "Escape") { ev.preventDefault(); ev.stopPropagation(); closeContextMenu(); if (back && back.focus) back.focus({ preventScroll: true }); return; }
      if (ev.key === "ArrowDown" || ev.key === "ArrowUp") {
        ev.preventDefault();
        const bs = buttons(), i = bs.indexOf(document.activeElement);
        const next = ev.key === "ArrowDown" ? (i + 1) % bs.length : (i <= 0 ? bs.length - 1 : i - 1);
        if (bs[next]) bs[next].focus({ preventScroll: true });
      }
    };
    const onAway = () => closeContextMenu();
    document.addEventListener("pointerdown", onDown, true);
    document.addEventListener("keydown", onKey, true);
    window.addEventListener("resize", onAway);
    window.addEventListener("blur", onAway);
    document.addEventListener("scroll", onAway, true);
    ctxClose = () => {
      document.removeEventListener("pointerdown", onDown, true);
      document.removeEventListener("keydown", onKey, true);
      window.removeEventListener("resize", onAway);
      window.removeEventListener("blur", onAway);
      document.removeEventListener("scroll", onAway, true);
    };
  }
  window.LifeLogContextMenu = { register: registerContextMenu, attach: attachContextMenu, open: openContextMenu, close: closeContextMenu, helpers: ctxHelpers, onSelection: (ev) => onSelection(ev) };

  // Everywhere a row or panel has no menu of its own, the browser's (Back,
  // Save as, Print, Inspect) never shows: a link gets Open and Copy link,
  // selected text gets Copy, the page gets the view's own adds plus Search
  // and Settings, and inside a sheet nothing opens at all. Text fields keep
  // the system's menu for paste and spelling, a touch keeps Android's long
  // press, and Shift+right-click still reaches the browser's.
  function onSelection(ev) {
    const sel = window.getSelection && window.getSelection();
    return !!(sel && !sel.isCollapsed && String(sel).trim() && sel.containsNode(ev.target, true));
  }
  function fallbackMenuItems(ev) {
    const t = ev.target.closest ? ev.target : ev.target.parentElement;
    const link = t && t.closest("a[href]");
    const text = String(window.getSelection ? window.getSelection() : "").trim();
    const items = [];
    if (link && !/^javascript:/i.test(link.getAttribute("href"))) {
      items.push({ icon: "external-link", label: i18n.t("Open link"), run: () => link.click() });
      items.push({ icon: "link", label: i18n.t("Copy link"), run: () => copyToClipboard(link.href) });
    }
    if (text) items.push({ icon: "copy", label: i18n.t("Copy"), run: () => copyToClipboard(text) });
    if (isAnyModalOpen() || items.length) return items;
    const Pin = window.LifeLogPin;
    const pinned = Pin && Pin.isOn();
    syncAddMenu();
    const adds = [...document.querySelectorAll(`#addMenu .add-group[data-view="${state.view}"] button`)].filter((b) => !b.hidden);
    if (adds.length) {
      items.push({ head: i18n.t("Add") });
      for (const b of adds) {
        const icon = b.querySelector("[data-ico]");
        items.push({ icon: icon ? icon.dataset.ico : "plus", label: b.lastChild.textContent.trim(), run: () => b.click() });
      }
      items.push({ divider: true });
    }
    if (!pinned) items.push({ icon: "search", label: i18n.t("Search"), run: focusSearch });
    items.push({ icon: "keyboard", label: i18n.t("Keyboard shortcuts"), run: openShortcutsModal });
    if (!pinned) items.push({ icon: "settings", label: i18n.t("Settings"), run: () => SettingsUI.openSettings() });
    return items;
  }
  async function copyToClipboard(text) {
    try { await navigator.clipboard.writeText(text); toast(i18n.t("Copied")); } catch (e) { toast(i18n.t("Couldn't copy, the clipboard was blocked"), true); }
  }
  if (typeof document.addEventListener === "function") document.addEventListener("contextmenu", (ev) => {
    if (ev.defaultPrevented || ev.shiftKey) return;
    if (lastPointer.type !== "mouse" && Date.now() - lastPointer.at < 1500) return;
    const t = ev.target.closest ? ev.target : ev.target.parentElement;
    if (t && t.closest("input, textarea, select, [contenteditable='true'], .ctx-menu")) return;
    ev.preventDefault();
    const items = fallbackMenuItems(ev);
    if (!items.length) return;
    let x = ev.clientX, y = ev.clientY;
    if (!x && !y && t) { const r = t.getBoundingClientRect(); x = r.left + 24; y = r.top + Math.min(r.height, 40); }
    openContextMenu(x, y, items);
  });

  // While a pointer is held down on a bulk checkbox, dragging over other
  // checkboxes paints them to the same selected/unselected state — lets you
  // select a run of items by pressing and moving instead of tapping each one.
  let dragPaint = null;

  function bulkCheckbox(b) {
    const cb = document.createElement("input");
    cb.type = "checkbox"; cb.className = "bulk-check";
    cb.checked = state.bulk.selected.has(b.id);
    cb.dataset.bulkId = b.id;
    // Selection is driven by pointerdown below — the click that follows it must
    // not bubble to the row's onclick, or it re-toggles the value right back.
    cb.onclick = (ev) => { ev.preventDefault(); ev.stopPropagation(); };
    cb.onpointerdown = (ev) => {
      ev.preventDefault(); ev.stopPropagation();
      const value = !state.bulk.selected.has(b.id);
      dragPaint = { value };
      setBulkItem(b.id, value, { skipRender: true });
    };
    return cb;
  }

  function barRow(label, val, max, color, uniqueVal, fmt, uniqueLabel = i18n.t("unique")) {
    const row = el("div", "bar-row");
    row.appendChild(el("div", "lbl", label));
    const track = el("div", "bar-track");
    const fill = el("div", "bar-fill");
    fill.style.width = (val / max * 100) + "%";
    fill.style.background = color;
    track.appendChild(fill);
    row.appendChild(track);
    const valEl = el("div", "val");
    const display = fmt ? fmt(val) : String(val);
    if (fmt) row.classList.add("money");
    if (uniqueVal != null && uniqueVal !== val) {
      valEl.appendChild(el("span", "val-total", display));
      valEl.appendChild(el("span", "val-unique", String(uniqueVal)));
      valEl.appendChild(el("span", "val-unique-lbl", uniqueLabel));
    } else {
      valEl.textContent = display;
    }
    row.appendChild(valEl);
    return row;
  }

  // ---------- grouping utils ----------
  function groupBy(arr, fn) {
    const o = {};
    for (const x of arr) { const k = fn(x); (o[k] = o[k] || []).push(x); }
    return o;
  }
  function countBy(arr, fn) {
    const o = {};
    for (const x of arr) { const k = fn(x); o[k] = (o[k] || 0) + 1; }
    return o;
  }

  // ---------- filter bar ----------
  // The same #yearFilter/#catFilter chip bar is shared by every view (it was
  // already loosely reused this way — e.g. backlog shows year chips it
  // doesn't filter by) — finance views swap in their own data/active-set.
  function isFinanceView() { return state.view === "finance"; }

  function buildYearFilter() {
    // Not cleared: the chips are reconciled below, and clearing first would
    // hand reconcile an empty container every time — which is precisely what
    // its stale-node guard treats as "someone took these away, rebuild".
    const wrap = $("#yearFilter");
    const finance = isFinanceView();
    // Habits has no year chips: each card's own grid is the time axis, and a
    // chip row narrowing it to 2024 would narrow nothing you can see.
    // Nor has Boards: a board isn't filed under a year.
    const ys = Habits.isHabitsMode() || Boards.isBoardsMode() ? [] : (finance ? Finance.financeYears() : years());
    // Nothing to filter by — an empty view, or a mode with no dates worth
    // chipping (To-do) — so the row goes rather than sitting there as a
    // label with nothing under it.
    $("#yearFilterGroup").hidden = !ys.length;
    updateFilterbarVisibility();
    const activeYears = finance ? state.financeActiveYears : state.activeYears;
    for (const y of activeYears) if (!ys.includes(y)) activeYears.delete(y);
    // Reconciled so a chip keeps its node while you type in the search box —
    // this row used to be rebuilt on every keystroke.
    //
    // The epoch is which view's chips these are: Finance keeps its own year
    // set, and 2026 means a different thing in each, so a node must never be
    // reused across that boundary.
    //
    // The handler resolves the active set at click time rather than closing
    // over it, for the same reason: the set a chip was built beside is not
    // necessarily the one in force when it is clicked.
    reconcile(wrap, ys, {
      epoch: finance ? "finance" : "journal",
      keyOf: (y) => String(y),
      create: (y) => {
        const chip = el("span", "cat-chip year-chip", String(y));
        activatable(chip, () => {
          const set = isFinanceView() ? state.financeActiveYears : state.activeYears;
          if (set.has(y)) set.delete(y); else set.add(y);
          buildYearFilter();
          render();
        });
        return chip;
      },
      // Only the on/off class changes; the label is the key. Set directly
      // rather than through adopt(), which syncs *every* attribute and would
      // strip the tabindex and role activatable() put on the chip.
      update: (chip, y) => {
        chip.classList.toggle("on", activeYears.has(y));
      },
    });
    equalizeChipWidths(wrap);
  }

  // Pads every chip in a filter group out to the width of its widest sibling,
  // so e.g. "Books" and "Video Games" line up as even-length pills instead of
  // hugging their own text.
  function equalizeChipWidths(wrap) {
    const chips = [...wrap.querySelectorAll(".cat-chip")];
    if (chips.length < 2) return;
    chips.forEach((c) => { c.style.minWidth = ""; });
    const max = Math.max(...chips.map((c) => c.offsetWidth));
    // One long name ("Board games and tabletop") would otherwise pad every
    // chip to its width: on a phone that's one chip per row and a bar
    // taller than the screen. Past that point the chips hug their own text.
    if (wrap.clientWidth && max > wrap.clientWidth * 0.45) return;
    chips.forEach((c) => { c.style.minWidth = max + "px"; });
  }

  // The bar goes when neither row has anything in it — in To-do, where
  // neither applies, the rule and its spacing would be a line under nothing.
  // Called by both builders, since either can be the one that empties it.
  function updateFilterbarVisibility() {
    const bar = $("#filterbar");
    if (!bar) return;
    // Home has nothing to filter: it is a page of what's on now.
    if (state.view === "home") { bar.hidden = true; return; }
    // The Ledger's Investments mode has one row too, its Range (invest.js):
    // a ticker is filed under no year or category.
    const invest = state.view === "finance" && state.financeMode === "invest";
    if (invest) for (const id of ["#yearFilterGroup", "#catFilterGroup", "#kindFilterGroup", "#tagFilterGroup", "#showFilterGroup", "#projFilterGroup"]) $(id).hidden = true;
    if (!invest) $("#rangeFilterGroup").hidden = true;
    bar.hidden = invest ? $("#rangeFilterGroup").hidden : ($("#yearFilterGroup").hidden && $("#catFilterGroup").hidden
      && $("#kindFilterGroup").hidden && $("#tagFilterGroup").hidden && $("#showFilterGroup").hidden && $("#projFilterGroup").hidden);
  }

  // A second axis beside the categories, and only in the Ledger, where
  // projects exist. Its own row rather than more chips in the category one:
  // "Food" and "Switzerland" narrow different things, and a single row that
  // mixes them reads as one list.
  //
  // Two chips, not one per project. A chip per project looked obvious and was
  // wrong: the row grows with every trip you ever take, and narrowing to one
  // particular project is already answered better elsewhere — its own edit
  // form lists its expenses, and Summary totals it. What the ledger actually
  // wants to ask is "trip spending or ordinary spending", which is two chips
  // that never grow.
  const PROJ_NONE = "none";
  const PROJ_ANY = "any";

  function buildProjectFilter() {
    const group = $("#projFilterGroup");
    if (!group) return;
    const show = isFinanceView() && (state.data.projects || []).length > 0;
    group.hidden = !show;
    if (!show) { state.financeActiveProjects.clear(); updateFilterbarVisibility(); return; }
    // A Show row like the Backlog's since 0.290.0: icon chips, the label
    // clears, and the two turn each other off (both on was the same as none).
    const chips = [
      { key: PROJ_NONE, label: i18n.t("No project"), ico: "receipt", title: i18n.t("Expenses that aren't part of a project") },
      { key: PROJ_ANY, label: i18n.t("Project"), ico: "layers", title: i18n.t("Expenses that are part of any project") },
    ];
    reconcile($("#projFilter"), chips, {
      keyOf: (item) => item.key,
      create: (item) => {
        const chip = el("span", "cat-chip kind-chip");
        chip.dataset.show = item.key;
        activatable(chip, () => {
          const set = state.financeActiveProjects;
          const on = set.has(item.key);
          set.clear();
          if (!on) set.add(item.key);
          buildProjectFilter();
          render();
        });
        return chip;
      },
      update: (chip, item) => {
        const on = state.financeActiveProjects.has(item.key);
        chip.classList.toggle("on", on);
        chip.setAttribute("aria-pressed", String(on));
        chip.title = item.title;
        const k = el("span", "kind-ico");
        k.appendChild(ico(item.ico));
        chip.replaceChildren(k, document.createTextNode(item.label));
      },
    });
    equalizeChipWidths($("#projFilter"));
    updateFilterbarVisibility();
  }
  function clearProjectFilter() {
    if (!state.financeActiveProjects.size) return;
    state.financeActiveProjects.clear();
    buildProjectFilter();
    render();
  }

  // What kind of note, as a row of the filter bar like the Ledger's projects
  // (0.213.0) — it was a segmented switch of its own below the filters. Any
  // number at once, like the rows around it (0.214.0), and none is all; its
  // label selects every one or none. Boards on its own is the Boards page,
  // with New board; beside another kind they're cards in the feed, as in All.
  // Templates (Nov 2026) are a chip of their own once there is one: on,
  // the list shows only them, and a note made then is a template.
  const NOTE_KIND_CHIPS = [["text", i18n.t("Notes"), "notebook-text"], ["list", i18n.t("Tasks"), "list-checks"], ["quote", i18n.t("Quotes"), "quote"], ["board", i18n.t("Boards"), "presentation"], ["template", i18n.t("Templates"), "layers"]];
  const noteKindChips = () => NOTE_KIND_CHIPS.filter(([k]) => (k !== "board" || !!window.LifeLogBoards)
    && (k !== "template" || state.noteKinds.has("template") || state.data.notes.some((n) => n.template)));
  function toggleAllKinds() {
    const all = noteKindChips().map(([k]) => k).filter((k) => k !== "template");
    const set = state.noteKinds;
    if (all.every((k) => set.has(k))) set.clear(); else all.forEach((k) => set.add(k));
    buildCatFilter();
    render();
  }
  function buildKindFilter() {
    const group = $("#kindFilterGroup");
    if (!group) return;
    const show = state.view === "notes" && state.notesMode === "notes" && (state.data.notes.length > 0 || !!window.LifeLogBoards);
    group.hidden = !show;
    if (!show) return;
    const chips = noteKindChips().map(([key, label, ico]) => ({ key, label, ico }));
    reconcile($("#kindFilter"), chips, {
      keyOf: (item) => item.key,
      create: (item) => {
        const chip = el("span", "cat-chip kind-chip");
        chip.dataset.kind = item.key;
        activatable(chip, () => {
          const set = state.noteKinds;
          if (set.has(item.key)) set.delete(item.key); else set.add(item.key);
          buildCatFilter();
          render();
        });
        return chip;
      },
      update: (chip, item) => {
        const on = state.noteKinds.has(item.key);
        chip.classList.toggle("on", on);
        chip.setAttribute("aria-pressed", String(on));
        const k = el("span", "kind-ico");
        k.appendChild(ico(item.ico));
        chip.replaceChildren(k, document.createTextNode(item.label));
      },
    });
    equalizeChipWidths($("#kindFilter"));
  }

  // Tags (Nov 2026): a row under Types, any number on at once and anything
  // with any of them shown, as the categories do (Daniel, 2026-11-15). The
  // most used ones, every one that's on, and All tags for the rest and for
  // renaming and deleting. The label clears.
  const TAG_CHIPS = 8;
  function clearTags() {
    if (!state.noteActiveTags.size) return;
    state.noteActiveTags.clear();
    buildCatFilter();
    render();
  }
  function buildTagFilter() {
    const group = $("#tagFilterGroup");
    if (!group) return;
    const here = state.view === "notes" && state.notesMode === "notes";
    const counts = here ? Notes.tagCounts() : [];
    const T = window.LifeLogTags;
    // A tag that's on but no longer carried by anything (deleted on another
    // device) lets go.
    for (const t of [...state.noteActiveTags]) if (!counts.some((c) => c.key === T.key(t))) state.noteActiveTags.delete(t);
    // Always there in the Notebook (16 Nov 2026): All tags first, then the
    // most used, then + to make one.
    group.hidden = !here;
    if (!here) return;
    const on = new Set([...state.noteActiveTags].map(T.key));
    // Fewer on a phone, where each row of chips is a line of the screen.
    const room = typeof matchMedia === "function" && matchMedia("(max-width: 720px)").matches ? 5 : TAG_CHIPS;
    const shown = counts.filter((c, i) => i < room || on.has(c.key));
    const chips = counts.length ? [{ key: "\u0000all", all: true, more: counts.length - shown.length }] : [];
    chips.push(...shown.map((c) => ({ key: c.key, name: c.name, n: c.total })));
    chips.push({ key: "\u0000add", add: true });
    reconcile($("#tagFilter"), chips, {
      keyOf: (item) => item.key,
      create: (item) => {
        if (item.add) {
          const add = el("span", "cat-chip add-chip", "+");
          activatable(add, (ev) => { ev.stopPropagation(); Notes.openTagsModal({ adding: true }); }, i18n.t("Add a tag"));
          return add;
        }
        const chip = el("span", "cat-chip tag-chip");
        if (item.all) activatable(chip, () => Notes.openTagsModal());
        else activatable(chip, () => Notes.toggleTagFilter(chip.dataset.name));
        return chip;
      },
      update: (chip, item) => {
        if (item.add) return;
        if (item.all) {
          const k = el("span", "kind-ico");
          k.appendChild(ico("tags"));
          chip.replaceChildren(k, document.createTextNode(item.more ? i18n.t("All tags ({n} more)", { n: item.more }) : i18n.t("All tags")));
          chip.title = i18n.t("Every tag: rename, merge or delete");
          return;
        }
        chip.dataset.name = item.name;
        const lit = on.has(item.key);
        chip.classList.toggle("on", lit);
        chip.setAttribute("aria-pressed", String(lit));
        chip.replaceChildren(document.createTextNode(item.name), el("span", "tag-chip-n", String(item.n)));
      },
    });
  }

  // The Backlog's second row (0.285.0): narrow the list to what's starred,
  // bought, not bought or watched for a price. Not in Discover, which lists
  // things you don't have. Built from the same chips as Types, but these
  // stack (and), where Types adds (or): "starred and bought" is the question
  // worth asking. Bought can't stack with the other two (a price alert stops
  // once it's bought), so turning one on turns its opposite off, and the
  // label only clears: "all of them" would be an empty list.
  const BACKLOG_SHOW_CHIPS = [["starred", i18n.t("Starred"), "star"], ["bought", i18n.t("Bought"), "shopping-bag"],
    ["unbought", i18n.t("Not bought"), "shopping-cart"], ["alert", i18n.t("Price alert"), "bell"]];
  const SHOW_EXCLUDES = { bought: ["unbought", "alert"], unbought: ["bought"], alert: ["bought"] };
  function clearShows() {
    if (!state.backlogShows.size) return;
    state.backlogShows.clear();
    buildCatFilter();
    render();
  }
  function buildShowFilter() {
    const group = $("#showFilterGroup");
    if (!group) return;
    const show = state.view === "backlog" && state.backlogMode !== "discover" && state.data.backlog.length > 0;
    group.hidden = !show;
    if (!show) return;
    const chips = BACKLOG_SHOW_CHIPS.map(([key, label, ico]) => ({ key, label, ico }));
    reconcile($("#showFilter"), chips, {
      keyOf: (item) => item.key,
      create: (item) => {
        const chip = el("span", "cat-chip kind-chip");
        chip.dataset.show = item.key;
        activatable(chip, () => {
          const set = state.backlogShows;
          if (set.has(item.key)) set.delete(item.key);
          else { set.add(item.key); (SHOW_EXCLUDES[item.key] || []).forEach((k) => set.delete(k)); }
          buildCatFilter();
          render();
        });
        return chip;
      },
      update: (chip, item) => {
        const on = state.backlogShows.has(item.key);
        chip.classList.toggle("on", on);
        chip.setAttribute("aria-pressed", String(on));
        const k = el("span", "kind-ico");
        k.appendChild(ico(item.ico));
        chip.replaceChildren(k, document.createTextNode(item.label));
      },
    });
    equalizeChipWidths($("#showFilter"));
  }

  // Resolved when a chip is used, not when it is built: a chip node outlives
  // the render that created it now, and the view may have changed under it.
  function activeCatSetFor(which) {
    if (which === "note") return state.noteActiveCats;
    if (which === "finance") return state.financeActiveCats;
    return state.activeCats;
  }
  function editCatFor(which) {
    if (which === "note") return (cat) => Notes.openNoteCatModal(cat);
    if (which === "finance") return Finance.openFinanceCatModal;
    return Journal.openCategoryModal;
  }

  function buildCatFilter() {
    const wrap = $("#catFilter"); // not cleared — see buildYearFilter
    // Notes have a category list of their own (0.195.0), so in that mode the
    // row is theirs. A habit carries no
    // category — it carries a colour, which is its own and not shared with
    // anything the chips could narrow — and a board has none either, so
    // there the row goes. Boards have note categories (0.206.0), so the
    // Boards kind keeps it.
    const note = state.view === "notes" && state.notesMode === "notes";
    const noCats = state.view === "notes" && !note;
    // The type and show rows change with the same things the category row does.
    buildKindFilter();
    buildTagFilter();
    buildShowFilter();
    $("#catFilterGroup").hidden = noCats;
    updateFilterbarVisibility();
    if (noCats) return;
    const finance = isFinanceView();
    const cats = note ? Notes.noteCats()
      : finance ? state.data.financeCategories : state.data.categories;
    const activeCats = note ? state.noteActiveCats
      : finance ? state.financeActiveCats : state.activeCats;

    const addLabel = note ? i18n.t("Add note category")
      : finance ? i18n.t("Add finance category") : i18n.t("Add category");
    // The + rides in the same keyed list under a reserved key, so it keeps its
    // place at the end without being rebuilt with the row.
    //
    // Notes get one more, at the front: "No category", keyed "", which is
    // not in the category list but is a group you can narrow to.
    //
    // An expense category that's on and has subcategories (0.288.0) is
    // followed by a chip per sub and one for the expenses with none, so a
    // total can be narrowed to Games alone without a second row.
    const subChips = (c) => (!finance || !c.subs || !c.subs.length || !activeCats.has(c.name) ? [] : [
      { key: c.name + Finance.SUB_SEP, cat: c, sub: "", label: i18n.t("Only {category}", { category: c.name }) },
      ...c.subs.map((x) => ({ key: Finance.subKey(c.name, x.name), cat: c, sub: x.name, label: x.name })),
    ]);
    const chips = [
      ...(note ? [{ key: "", cat: { name: "", color: "#7a8a99" }, general: true }] : []),
      ...cats.flatMap((c) => [{ key: c.name, cat: c }, ...subChips(c)]),
      { key: "__add", add: true },
    ];
    // Which of the three category lists these chips are — the same name can
    // exist in more than one, so a node must not be reused across the change.
    const which = note ? "note" : finance ? "finance" : "journal";
    reconcile(wrap, chips, {
      epoch: which,
      keyOf: (item) => item.key,
      create: (item) => {
        if (item.add) {
          const addChip = el("span", "cat-chip add-chip", "+");
          activatable(addChip, (ev) => { ev.stopPropagation(); editCatFor(which)(null); }, addLabel);
          return addChip;
        }
        const chip = el("span", "cat-chip" + (item.general ? " is-general" : "") + (item.sub != null ? " is-sub" : ""));
        const name = item.sub != null ? item.key : item.cat.name;
        activatable(chip, () => {
          const set = activeCatSetFor(which);
          // A category switched off takes its sub chips' picks with it.
          if (which === "finance" && item.sub == null && set.has(name)) {
            for (const k of [...set]) if (k.startsWith(name + Finance.SUB_SEP)) set.delete(k);
          }
          // Every chip toggles, collections too (0.221.0). From 0.206.0 a
          // collection's chip cleared the rest, so picking Software then
          // Recipes swapped one for the other; notes.js decides what the
          // selection shows (openCollections).
          if (set.has(name)) set.delete(name);
          else set.add(name);
          buildCatFilter();
          render();
        });
        return chip;
      },
      // Contents are replaced but the chip element itself is kept, so the
      // tabindex and role activatable() gave it survive — which a blanket
      // adopt() would not.
      update: (chip, item) => {
        if (item.add) { chip.title = addLabel; return; }
        const c = item.cat;
        if (item.sub != null) {
          chip.classList.toggle("on", activeCats.has(item.key));
          chip.title = item.sub ? c.name + " › " + item.sub : i18n.t("{category} with no subcategory", { category: c.name });
          const subDot = el("span", "dot"); subDot.style.background = c.color;
          chip.replaceChildren(subDot, document.createTextNode(item.label));
          return;
        }
        chip.classList.toggle("on", activeCats.has(c.name));
        const dot = el("span", "dot"); dot.style.background = c.color;
        // Nothing to edit on the general one — it isn't a category, it's
        // where a note is when it doesn't name one.
        if (item.general) {
          chip.title = i18n.t("Notes with no category");
          chip.replaceChildren(dot, document.createTextNode(i18n.t("No category")));
          return;
        }
        const edit = el("span", "chip-edit");
        edit.appendChild(ico("pencil"));
        edit.title = i18n.t("Edit category");
        activatable(edit, (ev) => { ev.stopPropagation(); editCatFor(which)(c); }, i18n.t("Edit category {category}", { category: c.name }));
        // A collection says so, since its chip opens a page rather than filtering.
        const coll = which === "note" && c.layout === "collection";
        chip.classList.toggle("is-collection", coll);
        chip.title = coll ? i18n.t("A collection — its notes show as cards") : "";
        const mark = el("span", "coll-mark");
        mark.appendChild(ico("layers"));
        mark.style.color = c.color;
        chip.replaceChildren(coll ? mark : dot, document.createTextNode(c.name), edit);
      },
    });
    equalizeChipWidths(wrap);
  }

  // Clicking the "Years"/"Categories" label selects all chips; clicking again
  // when everything is already selected deselects all.
  function toggleAllYears() {
    const finance = isFinanceView();
    const ys = finance ? Finance.financeYears() : years();
    const activeYears = finance ? state.financeActiveYears : state.activeYears;
    if (activeYears.size === ys.length) activeYears.clear();
    else { activeYears.clear(); ys.forEach((y) => activeYears.add(y)); }
    buildYearFilter();
    render();
  }
  function toggleAllCats() {
    const finance = isFinanceView();
    // Notes have their own list, and its chip row leads with "No category"
    // (""), which "all" includes.
    const note = state.view === "notes" && state.notesMode === "notes";
    const names = note ? ["", ...Notes.noteCats().map((c) => c.name)]
      : (finance ? state.data.financeCategories : state.data.categories).map((c) => c.name);
    const activeCats = note ? state.noteActiveCats
      : finance ? state.financeActiveCats : state.activeCats;
    // By the categories alone: an expense category's sub picks are in the
    // same set (0.288.0) and don't make it "everything".
    if (names.every((n) => activeCats.has(n))) activeCats.clear();
    else { activeCats.clear(); names.forEach((n) => activeCats.add(n)); }
    buildCatFilter();
    render();
  }

  // ---------- entry modal ----------
  function fillSelect(sel, opts, val) {
    sel.innerHTML = "";
    opts.forEach((o) => {
      const opt = el("option", null, o.label); opt.value = o.value;
      sel.appendChild(opt);
    });
    if (val != null) sel.value = val;
  }

  // Category <select>s get a trailing "+ Add new category…" option so a
  // new category can be created without leaving the form that's using it.
  const ADD_CATEGORY_OPTION = "__add_category__";
  // An expense category's subs (0.288.0) follow it, indented, like folders:
  // the category alone or one sub of it, from the one list.
  function fillCategorySelect(sel, cats, val) {
    fillSelect(sel,
      cats.flatMap((c) => [{ value: c.name, label: c.name },
        ...(c.subs || []).map((x) => ({ value: Finance.subKey(c.name, x.name), label: "\u00a0\u00a0\u00a0\u00a0" + x.name }))])
        .concat([{ value: ADD_CATEGORY_OPTION, label: i18n.t("+ Add new category…") }]),
      val);
    sel.dataset.prevValue = val || "";
  }

  // Picking that option hides the current modal, opens the add-category
  // modal, and remembers where to return to: with the new category selected
  // on save, or back to the prior selection on cancel.
  let pendingCatSelect = null; // { selectId, modalId, finance }
  function wireCategorySelect(selId, modalId, finance) {
    const sel = $(selId);
    sel.addEventListener("change", () => {
      if (sel.value !== ADD_CATEGORY_OPTION) { sel.dataset.prevValue = sel.value; return; }
      pendingCatSelect = { selectId: selId, modalId, finance };
      $(modalId).hidden = true;
      finance ? Finance.openFinanceCatModal(null) : Journal.openCategoryModal(null);
    });
  }
  function resolvePendingCatSelect(newName) {
    if (!pendingCatSelect) return;
    const { selectId, modalId, finance } = pendingCatSelect;
    pendingCatSelect = null;
    const sel = $(selectId);
    if (sel) {
      const cats = finance ? state.data.financeCategories : state.data.categories;
      fillCategorySelect(sel, cats, newName != null ? newName : sel.dataset.prevValue);
    }
    $(modalId).hidden = false;
  }

  // ---------- settings / storage ----------
  // Whether this device is running behind the data it's looking at: the file
  // records the newest build that has ever written it (see persist), and a
  // newer one there than APP_VERSION means another device is ahead. Returns
  // that version, or "" when this device is current.
  //
  // Advisory only: every sanitizer carries an item's unknown fields through
  // (keepUnknown), so for most releases being behind just means this device
  // can't show or edit what the newer one added. A new list at the root of
  // the file is not carried, as the merge builds only the ones it knows, so
  // a release that adds one raises merge.js's DATA_FORMAT, and that does stop
  // an older device's sync (storage.js's guardFormat).
  function versionBehind() {
    if (!window.LifeLogMerge) return "";
    const writer = (state.data && state.data.appVersion) || "";
    return writer && window.LifeLogMerge.compareVersions(writer, APP_VERSION) > 0 ? writer : "";
  }

  // The status line says it for as long as it's true; this says it once, on
  // the load or the sync that first noticed, so it isn't only in a line
  // you've stopped reading.
  let versionBehindNoticed = "";
  function noticeVersionSkew() {
    const behind = versionBehind();
    if (!behind || behind === versionBehindNoticed) return;
    versionBehindNoticed = behind;
    toast(i18n.t("Another device is on v{newer}; this one is on v{version}. Update this device — until you do it can't show anything the newer version added.", { newer: behind, version: APP_VERSION }), true);
  }

  function setStorageStatus(cls, txt) {
    const s = $("#storageStatus");
    s.innerHTML = "";
    s.appendChild(el("span", "led"));
    s.className = cls;
    s.title = txt;
    const label = el("span", "stxt");
    label.textContent = txt;
    s.appendChild(label);
  }

  // Transient state while a load/save is in flight (pulsing led).
  function setSyncing(label) {
    setStorageStatus("storage-status syncing", label);
  }

  // Reflects every connected target ("up to date" once this resolves). Pass
  // the result of Storage.save() to flag when a connected target couldn't be
  // reached (offline) — this updates the persisted pending-sync flag too.
  function refreshStorageStatus(savedWhere) {
    const ghOn = Storage.githubConnected;
    const fileOn = Storage.fileConnected;
    const gi = Storage.githubInfo;

    if (!ghOn && !fileOn) setPendingSync(false);

    if (savedWhere) {
      const ghPending = ghOn && savedWhere !== "github" && savedWhere !== "github+file";
      const filePending = fileOn && savedWhere !== "file" && savedWhere !== "github+file";
      setPendingSync(ghPending || filePending);
    }

    let txt, cls = "storage-status connected";
    if (ghOn && fileOn) txt = i18n.t("Synced to {where} + file backup", { where: gi ? gi.owner + "/" + gi.repo : "GitHub" });
    else if (ghOn) txt = i18n.t("Synced to {where}", { where: gi ? gi.owner + "/" + gi.repo : "GitHub" });
    else if (fileOn) txt = i18n.t("Saved to {where}", { where: Storage.fileName || i18n.t("file") });
    else if (Storage.fileName && Storage.needsReconnect) { cls = "storage-status local"; txt = i18n.t("File needs reconnect — open Settings"); }
    else { cls = "storage-status local"; txt = Platform.native || Platform.desktop ? i18n.t("On this device only — set up Sync in Settings") : Storage.fsSupported ? i18n.t("Browser only — set up Sync in Settings") : i18n.t("Browser storage (this browser only)"); }
    // A 401/403 from GitHub is a *persistent* failure (revoked/expired token,
    // or one missing the `repo` scope) — "will sync when online" is misleading
    // there, because it never will until the token is fixed, leaving the user
    // to believe their data is safely synced when it only lives in this browser.
    // Any other failure (offline, 5xx, network) stays transient/retryable.
    const problem = ghOn ? Storage.githubProblem : null;
    const ghAuthFailed = problem && problem.kind === "auth";
    // Order is by how badly each one is failing right now: a rejected token
    // means nothing is reaching GitHub at all, which beats being a version
    // behind (still saving, still merging, just can't render what it doesn't
    // know), which in turn beats an ordinary unsynced-changes wait.
    const behind = versionBehind();
    if (problem && (problem.kind === "missing" || problem.kind === "tooold")) {
      cls = "storage-status error";
      txt = problem.kind === "missing" ? i18n.t("Sync stopped — {why}", { why: problem.detail }) : i18n.t("Update LifeLog to sync — {why}", { why: problem.detail });
    } else if (ghAuthFailed) {
      cls = "storage-status error";
      txt = i18n.t("GitHub rejected your token — saved to this browser only. Reconnect in Settings.");
    } else if (behind) {
      cls = "storage-status error";
      // Action first: this line ellipses on a phone, which is the device most
      // likely to be the one behind, and "update this device" is the half
      // that has to survive the cut. The full story is in the toast and in
      // Settings, which tapping the line opens.
      txt = i18n.t("Update this device — your data is on v{newer}", { newer: behind });
    } else if (problem && problem.kind === "ratelimit") {
      // Fixes itself; the next save goes through once GitHub lets it.
      cls = "storage-status pending";
      txt = i18n.t("GitHub is limiting saves for a minute — changes are kept here and will sync");
    } else if (problem && (problem.kind === "server" || problem.kind === "other")) {
      // Not offline, and saying so is what made this undiagnosable: the
      // reason is known, so it goes on the line.
      cls = "storage-status error";
      txt = i18n.t("Not syncing — {why}. Changes are kept on this device.", { why: problem.detail || i18n.t("GitHub refused the save") });
    } else if (state.pendingSync && (ghOn || fileOn)) {
      cls = "storage-status pending";
      txt += " — " + i18n.t("unsynced changes, will sync when online");
    }
    // "Synced" while an edit is still waiting to go out would be a claim
    // about GitHub this device can't make yet.
    if (cls === "storage-status connected" && savePending()) { setSyncing(i18n.t("Saving…")); return; }
    setStorageStatus(cls, txt);
  }

  // Update the persisted pending-sync flag (only writes to storage on change).
  function setPendingSync(val) {
    if (state.pendingSync === val) return;
    state.pendingSync = val;
    savePendingSync(val);
  }

  // ---------- background sync: retry pending saves, poll for remote updates ----------
  let syncInFlight = false;
  let pollTimer = null;
  const TRAY_POLL_MS = 10 * 60 * 1000;

  // Re-attempt a save that previously only landed in the local cache.
  async function retrySync() {
    if (!state.pendingSync || syncInFlight) return;
    await flushSave();
  }

  function isAnyModalOpen() {
    return !!document.querySelector(".modal-overlay:not([hidden])");
  }
  // Tab stays inside the open sheet (0.254.0): from its last control it
  // wraps to the first, and back. The sheet is the one holding focus, else
  // the last one open. Without this, Tab walked out into the page behind
  // the scrim, where nothing can be pressed.
  const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]):not([type=hidden]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';
  function trapTabInSheet(e) {
    const open = [...document.querySelectorAll(".modal-overlay:not([hidden])")];
    if (!open.length) return false;
    const a = document.activeElement;
    const ov = open.find((o) => o.contains(a)) || open[open.length - 1];
    const items = [...ov.querySelectorAll(FOCUSABLE)].filter((n) => !n.hidden && !n.closest("[hidden]") && n.getClientRects().length);
    if (!items.length) return false;
    const first = items[0], last = items[items.length - 1];
    if (!ov.contains(a)) { e.preventDefault(); (e.shiftKey ? last : first).focus(); return true; }
    if (!e.shiftKey && a === last) { e.preventDefault(); first.focus(); return true; }
    if (e.shiftKey && (a === first || a === ov.querySelector(".modal"))) { e.preventDefault(); last.focus(); return true; }
    return false;
  }

  // Where Tab is still for moving on to the next field: text being typed,
  // not a switch or a select just changed with the mouse.
  function isTextField(node) {
    if (!node) return false;
    if (node.isContentEditable || node.tagName === "TEXTAREA") return true;
    return node.tagName === "INPUT" && !/^(checkbox|radio|range|button|submit|reset|color|file)$/i.test(node.type);
  }
  // Selected, so a query already there is replaced by what you type next.
  function focusSearch() {
    const box = $("#search");
    box.focus();
    box.select();
  }

  // Holding Shift shows each tab's number key beside it. Only after a beat
  // held on its own: Shift+click (a habit's day range) and capitals typed
  // elsewhere shouldn't flash numbers over the bar.
  function wireTabKeyHints() {
    const root = document.documentElement;
    let timer = null;
    const hide = () => {
      clearTimeout(timer); timer = null;
      root.classList.remove("show-tab-keys");
    };
    // Each tab's own key from Settings → Keyboard: its place number unless
    // you picked another, and no badge on a tab you took the key off.
    const show = () => {
      timer = null;
      const order = enabledViews();
      document.querySelectorAll("#viewTabs .tab").forEach((tab) => {
        const combo = order.includes(tab.dataset.view) && Keys.keysFor("tab:" + tab.dataset.view)[0];
        let key = tab.querySelector(".tab-key");
        if (!combo) { if (key) key.remove(); return; }
        if (!key) { key = el("span", "tab-key"); key.setAttribute("aria-hidden", "true"); tab.appendChild(key); }
        key.textContent = Keys.label(combo);
      });
      root.classList.add("show-tab-keys");
    };
    document.addEventListener("keydown", (e) => {
      if (e.key !== "Shift") { if (timer) hide(); return; }
      if (!Keys.hintsOn()) return;
      if (e.repeat || timer || root.classList.contains("show-tab-keys")) return;
      if (e.ctrlKey || e.metaKey || e.altKey || isTypingTarget(document.activeElement) || isAnyModalOpen()) return;
      timer = setTimeout(show, 250);
    });
    document.addEventListener("keyup", (e) => { if (e.key === "Shift") hide(); });
    document.addEventListener("pointerdown", hide);
    window.addEventListener("blur", hide);
  }

  // Global one-key shortcuts (see wire()'s keydown handler) only fire
  // outside of text entry — otherwise typing a title/note/search term
  // starting with "n" or a digit would trigger one instead of being typed.
  function isTypingTarget(node) {
    if (!node) return false;
    const tag = node.tagName;
    return tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || node.isContentEditable;
  }
  // The cheat sheet, rebuilt from Settings → Keyboard each time it opens:
  // a key you changed shows as you set it, one you turned off isn't listed,
  // and neither is a tab you've hidden.
  function renderShortcutRows() {
    const wrap = $("#shortcutRows");
    if (!wrap) return;
    wrap.replaceChildren();
    const row = (combos, text) => {
      if (!combos.length) return;
      const d = el("div");
      const dt = el("dt");
      combos.forEach((combo, n) => {
        if (n) dt.appendChild(document.createTextNode(" "));
        Keys.parts(combo).forEach((k, i) => {
          if (i) dt.appendChild(document.createTextNode(" "));
          dt.appendChild(el("kbd", null, k));
        });
      });
      d.appendChild(dt);
      d.appendChild(el("dd", null, text));
      wrap.appendChild(d);
    };
    for (const a of Keys.ACTIONS) row(Keys.keysFor(a.id), a.id === "help" ? i18n.t("Show this list") : a.label);
    if (Keys.hintsOn()) row(["ShiftLeft"], i18n.t("Hold to see each tab's key"));
    for (const view of enabledViews()) {
      const spec = VIEW_MODES[view];
      row(Keys.keysFor("tab:" + view), (spec && modeIds(spec).length > 1 ? i18n.t("{tab} (again for the next mode)", { tab: tabLabel(view) }) : tabLabel(view)));
    }
    if (Keys.otherModeOn()) {
      const seconds = enabledViews()
        .map((view) => {
          const spec = VIEW_MODES[view];
          const other = spec && otherMode(spec);
          const entry = other && modeEntries(spec).find(([id]) => id === other);
          const combo = Keys.keysFor("tab:" + view)[0];
          return entry && combo ? entry[1] + " (" + Keys.label(combo) + ")" : null;
        })
        .filter(Boolean);
      if (seconds.length) row(["ShiftLeft"], i18n.t("+ a tab's key: its other mode — {modes}", { modes: seconds.join(", ") }));
    }
    row(["Escape"], i18n.t("Stop searching, close a dialog / menu"));
    const boardRows = Keys.BOARD_ACTIONS.filter((a) => Keys.keysFor(a.id).length);
    if (boardRows.length) {
      wrap.appendChild(el("div", "shortcuts-head", i18n.t("On a board")));
      for (const a of boardRows) row(Keys.keysFor(a.id), a.label);
    }
  }

  // Add "an expense" to a Ledger you have turned off and it lands somewhere
  // you can't get to. Each group and item names the tab it files into
  // (data-view in index.html). Groups follow the bar's order and take the
  // tab's name as their heading, and each item's label reads under it.
  function syncAddMenu() {
    const menu = $("#addMenu");
    document.querySelectorAll("#viewTabs .tab").forEach((tab) => {
      const group = menu.querySelector(`.add-group[data-view="${tab.dataset.view}"]`);
      if (!group) return;
      group.querySelector(".add-head").textContent = tab.textContent.trim();
      menu.appendChild(group);
    });
    menu.querySelectorAll("[data-view]").forEach((node) => {
      node.hidden = !viewEnabled(node.dataset.view) || (!!node.dataset.mode && !modeEnabled(node.dataset.view, node.dataset.mode));
    });
    menu.querySelectorAll(".add-group button").forEach((b) => {
      b.setAttribute("aria-label", i18n.t("Add {what} to {where}", { what: b.lastChild.textContent.trim().toLowerCase(), where: b.closest(".add-group").querySelector(".add-head").textContent }));
    });
  }

  function openShortcutsModal() { renderShortcutRows(); $("#shortcutsModal").hidden = false; }
  function closeShortcutsModal() { $("#shortcutsModal").hidden = true; }

  // Periodic check for changes made on another device. If we have unsynced
  // local edits, push those first; otherwise pull in a newer remote copy.
  // Says what happened, for the one caller that reports it (pull to refresh
  // in the Android app); the interval and focus callers ignore it.
  //   { outcome: "skipped" | "busy" | "saved" | "failed" | "unchanged" | "merged", problem? }
  async function pollForUpdates() {
    if (!Storage.githubConnected) return { outcome: "skipped" };
    if (syncInFlight || isAnyModalOpen()) return { outcome: "busy" };
    if (state.pendingSync || saveDirty) {
      await flushSave();
      return state.pendingSync ? { outcome: "failed", problem: Storage.githubProblem } : { outcome: "saved" };
    }
    const res = await Storage.checkRemote();
    if (res && res.error) return { outcome: "failed", problem: Storage.describeError(res.error) };
    if (!res || !res.changed) return { outcome: "unchanged" };
    {
      // Re-check: a save may have started while checkRemote() was in flight.
      // Backing off is safe now: checkRemote left the sha alone, so whatever
      // saves next meets a 409 and merges (0.185.0).
      if (syncInFlight || isAnyModalOpen() || state.pendingSync) return { outcome: "busy" };
      const stopped = Storage.checkMerge(state.data, res.data);
      if (stopped) { refreshStorageStatus(); askMissing(); return { outcome: "failed", problem: stopped }; }
      const remoteData = normalize(res.data);
      // Merge rather than blindly adopting remote: this device may have
      // edits queued for its next save (see persist()), and they are already
      // stamped in state.data.
      let merged = remoteData, contributedLocally = false, summary = "", conflictSummary = "";
      if (window.LifeLogMerge) {
        try {
          const syncBase = Storage.getSyncBase();
          merged = normalize(window.LifeLogMerge.mergeAllSources(syncBase, state.data, remoteData));
          summary = window.LifeLogMerge.diffSnapshots(state.data, merged);
          contributedLocally = window.LifeLogMerge.diffSnapshots(remoteData, merged) !== "No changes";
          conflictSummary = window.LifeLogMerge.summarizeConflicts(syncBase, state.data, remoteData);
        } catch (e) { merged = remoteData; }
      }
      state.data = merged;
      // Only now is GitHub's copy part of this one — see checkRemote.
      Storage.acceptRemote(res.sha);
      Storage._cache(state.data);
      afterDataChange();
      noticeVersionSkew();
      if (contributedLocally) await persist(); // push the reconciled result back so it durably converges
      else refreshStorageStatus();
      let msg = summary && summary !== "No changes" ? i18n.t("Merged {summary} from your other device", { summary }) : i18n.t("Updated from another device");
      if (conflictSummary) msg += " — " + conflictSummary;
      toast(msg, !!conflictSummary);
      return { outcome: "merged" };
    }
  }

  // Boot's second half: the cached copy is already on screen, so bring in
  // whatever GitHub and the local file have and fold it into what's there.
  // This is pollForUpdates' job run once at startup rather than on the
  // interval, with the same guards — but through Storage.load() rather than
  // checkRemote(), so the local-file source and the conflict picker are
  // covered too, and so githubReadOk gets set and the status line and the
  // offline toast mean something.
  //
  // The local side of the merge is read through a function, not passed as a
  // value: it is taken after the network waits inside load(), so an edit made
  // while GitHub was answering is part of what gets merged rather than
  // something the merge quietly undoes.
  async function reconcileFromSources() {
    if (syncInFlight || state.pendingSync) return; // a save owns the data; the poll will pick this up
    let result;
    // load() takes GitHub's sha and moves the merge ancestor as it reads.
    // If what it read can't be taken in below, both go back — see checkRemote.
    const point = Storage.syncPoint();
    // What boot drew from the cache. persist() waits for this pass, so
    // nothing has been saved since, and this is the ancestor of every edit
    // made on this device in the meantime.
    const shown = lastPersistedSnapshot;
    let taken = null; // this device's copy as load() read it
    try {
      result = await Storage.load(() => {
        // The live document has to carry accurate timestamps before it can be
        // one side of a three-way merge, and stamping is normally persist()'s
        // job — which is exactly what is being held up behind this. Without
        // it an edit made during the wait still reads as unchanged since the
        // base, so the merge takes the remote's older copy and the edit
        // silently reverts. That is a real failure; bootcache.js covers it.
        if (window.LifeLogMerge) window.LifeLogMerge.stampChangedItems(lastPersistedSnapshot, state.data);
        taken = structuredClone(state.data);
        return state.data;
      });
    } catch (e) {
      refreshStorageStatus();
      return;
    }

    if (result.conflict) {
      // Nobody to ask in a background run: the question keeps for the app.
      if (Platform.headless) { Storage.restoreSyncPoint(point); return; }
      // Now a prompt over a working app rather than the thing standing
      // between you and your first row.
      const chosen = await pickVersion(result.conflict);
      const resolved = await Storage.resolveConflict(chosen);
      state.data = normalize(resolved.data);
      lastPersistedSnapshot = structuredClone(state.data);
      afterDataChange();
      noticeVersionSkew();
      refreshStorageStatus();
      return;
    }

    // Re-checked after the await, exactly as pollForUpdates does: a save may
    // have started while GitHub was answering, and its data is newer than
    // anything this merge saw.
    if (syncInFlight || state.pendingSync || isAnyModalOpen()) {
      Storage.restoreSyncPoint(point);
      refreshStorageStatus();
      return;
    }

    // Normalized local against a raw sync base is the same footing
    // pollForUpdates has always merged on — normalize() is deterministic and
    // additive by design (see backfillUpdatedAt), so this is boot behaving
    // like a poll rather than a new hazard.
    let next = result.data ? normalize(result.data) : state.data;
    // load() still had GitHub's save of the merge, the file backup and the
    // history to wait on after it read this device's copy, and anything done
    // in that time — a widget's ticks, applied the moment the app opens, most
    // of all (0.199.1) — isn't in its result. Taken in on top of it, three
    // ways; the save that change queued then writes the lot.
    // The ancestor is what boot drew, not what load() read (0.269.0): with
    // nothing new on GitHub, load() hands back GitHub's copy as it is and
    // drops this device's side, so a widget tick drained before it read
    // that side was in neither, and the merge took GitHub's copy over it.
    const base = next;
    const since = shown || taken;
    if (since && next !== state.data && window.LifeLogMerge
        && window.LifeLogMerge.diffSnapshots(since, state.data) !== "No changes") {
      if (taken) window.LifeLogMerge.stampChangedItems(taken, state.data);
      next = normalize(window.LifeLogMerge.mergeAllSources(since, state.data, next));
    }
    const summary = window.LifeLogMerge
      ? window.LifeLogMerge.diffSnapshots(state.data, next) : null;
    const changed = summary == null ? result.data !== state.data : summary !== "No changes";
    if (changed) {
      state.data = next;
      // Against what load() settled on, so the save queued for what came in
      // during the wait still sees it as a change and stamps it.
      lastPersistedSnapshot = structuredClone(base);
      afterDataChange();
      noticeVersionSkew();
    }
    refreshStorageStatus();

    const problem = Storage.githubProblem;
    if (problem && problem.kind === "missing") {
      askMissing();
    } else if (result.source === "merged") {
      toast(result.conflictSummary
        ? i18n.t("Merged from your other device — {conflicts}", { conflicts: result.conflictSummary })
        : i18n.t("Merged changes from your other device"), !!result.conflictSummary);
    } else if (changed) {
      toast(summary ? i18n.t("Merged {summary} from your other device", { summary })
        : i18n.t("Updated from your other device"));
    } else if (Storage.githubConnected && !Storage.githubReadOk) {
      const p = Storage.githubProblem;
      toast(!p || p.kind === "offline"
        ? i18n.t("Offline — showing last saved copy; will sync when GitHub is reachable")
        : (p.detail ? i18n.t("Couldn't read from GitHub — {why}. Showing this device's copy.", { why: p.detail }) : i18n.t("Couldn't read from GitHub. Showing this device's copy.")), true);
    }
  }

  // A sync that stopped because much of what was synced is missing here
  // (storage.js's guardMissing) asks once which it is. Not now leaves it
  // stopped, on the status line, until the app is opened again.
  let missingPutOff = false;
  function askMissing() {
    const p = Storage.githubProblem;
    if (!p || p.kind !== "missing" || missingPutOff || Platform.headless || isAnyModalOpen()) return;
    const modal = $("#missingModal");
    const answer = (fn) => () => {
      modal.hidden = true;
      if (!fn) { missingPutOff = true; return; }
      fn();
      saveDirty = true;
      flushSave();
    };
    $("#missingText").textContent = i18n.t("{n} items that were synced before aren't on this device any more. GitHub and your other devices still have them, and nothing has been deleted there.", { n: p.n });
    $("#missingLater").onclick = answer(null);
    $("#missingDelete").onclick = answer(() => Storage.allowMissing(p.n));
    $("#missingRestore").onclick = answer(() => Storage.restoreMissing(state.data));
    modal.hidden = false;
    $("#missingRestore").focus({ preventScroll: true });
  }

  // (Re)start the polling timer based on the current setting and connection.
  function schedulePoll() {
    if (pollTimer) { clearInterval(pollTimer); pollTimer = null; }
    const secs = state.visual.pollInterval;
    if (!secs || !Storage.githubConnected) return;
    pollTimer = setInterval(pollForUpdates, secs * 1000);
  }

  // ---------- data lifecycle ----------
  // Deterministic per-item timestamp backfill for legacy data saved before
  // updatedAt existed — falls back to createdAt (or, failing that, the
  // epoch, so it's always "older than any real edit"). Must stay
  // deterministic: two devices normalizing the same legacy document need to
  // compute the identical value, or a routine reload would manufacture a
  // spurious sync conflict on data that hasn't actually diverged.
  function backfillUpdatedAt(item) {
    return item.updatedAt || item.createdAt || "1970-01-01T00:00:00.000Z";
  }
  // The three category collections — the journal's, the to-do list's and
  // Finance's — are all in merge.js's COLLECTION_KEYS, so they sync like any
  // other list and need updatedAt to tie-break a two-device edit. Nothing
  // sanitized them until 0.140.0, and three of the five places that create
  // one stamped createdAt or nothing at all, so two devices that each added a
  // category had nothing to decide between them.
  // showInProgress / showBought / showAuthor (0.267.0) and showProgress
  // (0.292.0) are a timeline category's switches; see categoryShows in
  // journal.js for what absent means.
  // subs (0.288.0) are an expense category's subcategories; see
  // sanitizeSubs.
  const KNOWN_CATEGORY_KEYS = new Set(["id", "name", "color", "createdAt", "updatedAt", "showInProgress", "showBought", "showAuthor", "showProgress", "subs", "tags"]);
  function sanitizeCategory(c) {
    const out = {
      id: c.id || uid(),
      name: String(c.name == null ? "" : c.name),
      color: c.color || "#7a8a99",
      updatedAt: backfillUpdatedAt(c),
    };
    if (c.createdAt) out.createdAt = c.createdAt;
    if (c.showInProgress === false) out.showInProgress = false;
    if (c.showBought === false) out.showBought = false;
    if (typeof c.showAuthor === "boolean") out.showAuthor = c.showAuthor;
    if (typeof c.showProgress === "boolean") out.showProgress = c.showProgress;
    const subs = sanitizeSubs(c.subs);
    if (subs.length) out.subs = subs;
    // A note category's tags for new notes (Nov 2026; tags.js).
    const tags = (window.LifeLogTags || require("./tags.js")).clean(c.tags);
    if (tags.length) out.tags = tags;
    return keepUnknown(c, out, KNOWN_CATEGORY_KEYS);
  }
  // An expense names its sub by name, under its parent, so two subs of one
  // parent with the same name are the same sub. Two devices that each add
  // "Games" before a sync end up with both (merge.js keeps every sub by id),
  // and they fold here into the older one, which every device picks alike.
  const KNOWN_SUB_KEYS = new Set(["id", "name", "createdAt", "updatedAt"]);
  function sanitizeSubs(subs) {
    if (!Array.isArray(subs)) return [];
    const clean = subs.filter((x) => x && typeof x === "object" && String(x.name == null ? "" : x.name).trim())
      .map((x) => {
        const out = { id: String(x.id || uid()), name: String(x.name).trim(), updatedAt: backfillUpdatedAt(x) };
        if (x.createdAt) out.createdAt = x.createdAt;
        return keepUnknown(x, out, KNOWN_SUB_KEYS);
      });
    const older = (a, b) => (a.createdAt || a.updatedAt).localeCompare(b.createdAt || b.updatedAt) || a.id.localeCompare(b.id);
    const keep = new Map();
    for (const x of clean) {
      const k = x.name.toLowerCase();
      if (!keep.has(k) || older(x, keep.get(k)) < 0) keep.set(k, x);
    }
    return clean.filter((x) => keep.get(x.name.toLowerCase()) === x);
  }
  // The sub pass of ensureCategories: an expense, bill or one-off charge
  // naming a sub its parent doesn't have gets it back, so a sub lost to an
  // older build's merge or a hand edit never strands what used it. The
  // casing an expense carries is rewritten to the sub's own.
  function ensureSubcategories(categories, items) {
    const byName = new Map(categories.map((c) => [c.name, c]));
    for (const item of items) {
      if (!item.subcategory) continue;
      const cat = byName.get(item.category);
      if (!cat) continue;
      const subs = cat.subs || (cat.subs = []);
      const have = subs.find((x) => x.name.toLowerCase() === item.subcategory.toLowerCase());
      if (have) { item.subcategory = have.name; continue; }
      const now = backfillUpdatedAt({});
      subs.push({ id: uid(), name: item.subcategory, createdAt: now, updatedAt: now });
    }
  }

  // adds a category entry (with a palette color) for any category name used
  // by entries/backlog items that isn't already known
  function ensureCategories(categories, items) {
    const known = new Set(categories.map((c) => c.name));
    const palette = CATEGORY_PALETTE;
    let pi = categories.length;
    for (const item of items) if (!known.has(item.category)) {
      known.add(item.category);
      categories.push({ id: item.category.toLowerCase().replace(/[^a-z0-9]+/g, "-"), name: item.category, color: palette[pi++ % palette.length], updatedAt: backfillUpdatedAt({}) });
    }
  }
  // The projects equivalent of ensureCategories above: an entry naming a
  // project the list has lost gets it back rather than quietly losing its
  // grouping. Separate from ensureCategories because it reads a different
  // field off the item, and because a project carries dates it can't invent.
  function ensureProjects(projects, items) {
    const known = new Set(projects.map((p) => p.name));
    let pi = projects.length;
    for (const item of items) {
      if (!item.project || known.has(item.project)) continue;
      known.add(item.project);
      projects.push({
        id: item.project.toLowerCase().replace(/[^a-z0-9]+/g, "-") || uid(),
        name: item.project,
        color: CATEGORY_PALETTE[pi++ % CATEGORY_PALETTE.length],
        updatedAt: backfillUpdatedAt({}),
      });
    }
  }

  const KNOWN_ACCOMPLISHMENT_KEYS = new Set(["id", "text", "createdAt", "updatedAt", "notes", "__year"]);
  // monthMinWidth/monthMaxWidth are named so they stay dropped: they're the
  // legacy synced layout prefs the migration above moves to this device's
  // local settings, and carrying them forward would undo that.
  const KNOWN_SETTINGS_KEYS = new Set([
    "timelineSort", "ledgerSort", "backlogSort",
    // monthOrder is named so it stays dropped: 0.157.0 migrates it into the
    // three above and deletes it. Carried forward it would be a second,
    // stale source of truth for the same question.
    "monthOrder",
    "currency", "mediaCategorySources", "mediaCategoryFallbackSources",
    "mediaKeys", "steam", "anilist", "waypage", "trello", "healthConnect", "stremio", "hardcover", "releases", "importSkips", "updatedAt",
    "monthMinWidth", "monthMaxWidth", "imagesCleanedAt",
    "weekStart", "dateFormat", "scratchpad", "keys", "tagNames",
  ]);

  function sanitizeAccomplishment(a, y) {
    // Legacy accomplishments (or a plain string, the oldest shape) have
    // no id — synthesize one deterministically from year+text (the same
    // identity key mergeAccomplishments already uses for dedup) so two
    // devices normalizing the same legacy data agree on it, instead of
    // each minting a random one that would look like two different items.
    if (typeof a === "string") {
      return { id: "a-" + y + "-" + a.toLowerCase().replace(/[^a-z0-9]+/g, "-"), text: a, createdAt: null, updatedAt: "1970-01-01T00:00:00.000Z" };
    }
    const id = a.id || ("a-" + y + "-" + (a.text || "").toLowerCase().replace(/[^a-z0-9]+/g, "-"));
    const out = { id, text: a.text || "", createdAt: a.createdAt || null, updatedAt: backfillUpdatedAt(a) };
    if (a.notes) out.notes = a.notes;
    return keepUnknown(a, out, KNOWN_ACCOMPLISHMENT_KEYS);
  }

  function normalize(data) {
    data = data || emptyData();
    data.categories = (data.categories || []).map(sanitizeCategory);
    data.entries = (data.entries || []).map(Journal.sanitizeEntry);
    data.backlog = (data.backlog || []).map(Backlog.sanitizeBacklog);
    data.notes = (data.notes || []).map(Notes.sanitizeNote);
    // To-dos became list notes (0.197.0), and the To-do mode and its data went
    // in 0.198.0. The fold stays: a device still on an older build can go on
    // writing to-dos, and they land in their lists here. See notes.js.
    if (data.todos && data.todos.length) {
      data.todos = data.todos.map(Notes.sanitizeTodo);
      if (Notes.foldTodosIntoLists(data)) data.notes = data.notes.map(Notes.sanitizeNote);
    }
    delete data.todos;
    delete data.todoCategories;
    data.habits = (data.habits || []).map(Habits.sanitizeHabit);
    data.noteCategories = (data.noteCategories || []).map(sanitizeCategory);
    ensureCategories(data.noteCategories, data.notes.filter((n) => n.category));
    const incomingSettings = data.settings || {};
    // One-time migration: visual layout prefs used to be synced as part of
    // data.settings. Pull them into this device's local-only settings if it
    // doesn't have its own yet, then drop them from the synced data.
    if (localStorage.getItem(VISUAL_KEY) == null &&
        (incomingSettings.monthMinWidth != null || incomingSettings.monthMaxWidth != null)) {
      state.visual = {
        monthMinWidth: incomingSettings.monthMinWidth ?? DEFAULT_VISUAL.monthMinWidth,
        monthMaxWidth: incomingSettings.monthMaxWidth ?? DEFAULT_VISUAL.monthMaxWidth,
      };
      saveVisualSettings(state.visual);
    }
    // One-time migration: media enrichment used to have a separate on/off
    // toggle, stored here; it's gone now (per-category source assignments
    // below are the only on/off switch — "None" disables a category).
    if (state.media.enabled !== undefined) delete state.media.enabled;
    let mediaCategorySources = incomingSettings.mediaCategorySources;
    if (mediaCategorySources === undefined) mediaCategorySources = state.media.categorySources || {};
    if (state.media.categorySources !== undefined) {
      delete state.media.categorySources;
      saveMediaSettings();
    }
    const mediaCategoryFallbackSources = incomingSettings.mediaCategoryFallbackSources || {};
    // One-time migration: API keys used to live in local-only media settings,
    // kept separate from synced data for privacy. Now they sync like
    // everything else, so pasting a key once covers every device.
    let mediaKeys = incomingSettings.mediaKeys
      ? { ...DEFAULT_SETTINGS.mediaKeys, ...incomingSettings.mediaKeys }
      : { ...DEFAULT_SETTINGS.mediaKeys, rawg: state.media.rawgKey || "", tmdb: state.media.tmdbKey || "" };
    if (state.media.rawgKey !== undefined || state.media.tmdbKey !== undefined) {
      delete state.media.rawgKey;
      delete state.media.tmdbKey;
      saveMediaSettings();
    }
    data.settings = {
      // Everyone lands on "newest first", including a device that had
      // monthOrder: "asc". That setting ordered months only, while years
      // stayed newest-first regardless — so "oldest first" showed 2026's
      // January above 2026's September above 2024. The new options mean what
      // they say at every level, and "newest first" is both the coherent
      // reading of what was already on screen and what the old button's
      // default label ("↓ Newest first") had been claiming all along.
      timelineSort: SORT_VALUES.timeline.includes(incomingSettings.timelineSort)
        ? incomingSettings.timelineSort : DEFAULT_SETTINGS.timelineSort,
      ledgerSort: SORT_VALUES.ledger.includes(incomingSettings.ledgerSort)
        ? incomingSettings.ledgerSort : DEFAULT_SETTINGS.ledgerSort,
      backlogSort: SORT_VALUES.backlog.includes(incomingSettings.backlogSort)
        ? incomingSettings.backlogSort : DEFAULT_SETTINGS.backlogSort,
      currency: incomingSettings.currency || DEFAULT_SETTINGS.currency,
      mediaCategorySources,
      mediaCategoryFallbackSources,
      mediaKeys,
      steam: { ...DEFAULT_SETTINGS.steam, ...(incomingSettings.steam || {}) },
      anilist: { ...DEFAULT_SETTINGS.anilist, ...(incomingSettings.anilist || {}) },
      stremio: { ...DEFAULT_SETTINGS.stremio, ...(incomingSettings.stremio || {}) },
      hardcover: { ...DEFAULT_SETTINGS.hardcover, ...(incomingSettings.hardcover || {}) },
      // The reading log from Waypage (0.313.0, waypage.js).
      waypage: window.LifeLogWaypage ? window.LifeLogWaypage.cleanConfig(incomingSettings.waypage) : { ...DEFAULT_SETTINGS.waypage, ...(incomingSettings.waypage || {}) },
      releases: { ...DEFAULT_SETTINGS.releases, ...(incomingSettings.releases || {}) },
      // What Health Connect put into each linked habit, per day (health.js).
      healthConnect: window.LifeLogHealth ? window.LifeLogHealth.cleanConfig(incomingSettings.healthConnect) : { filled: {}, ...(incomingSettings.healthConnect || {}) },
      // Trello lists as task lists (Nov 2026, trello.js).
      ...(incomingSettings.trello && window.LifeLogTrello ? { trello: window.LifeLogTrello.cleanConfig(incomingSettings.trello) } : {}),
      // Per import source, the "source:id" keys you left unticked (0.257.0).
      importSkips: Object.fromEntries(Object.entries(incomingSettings.importSkips && typeof incomingSettings.importSkips === "object" ? incomingSettings.importSkips : {})
        .filter(([, v]) => Array.isArray(v)).map(([k, v]) => [k, v.filter((x) => typeof x === "string")])),
    };
    // When the pictures on GitHub were last cleaned up (0.297.0): a device
    // that sees a newer one checks its uploaded pictures are still there.
    if (typeof incomingSettings.imagesCleanedAt === "string" && incomingSettings.imagesCleanedAt) data.settings.imagesCleanedAt = incomingSettings.imagesCleanedAt;
    // Written only once chosen, so a file that never picked keeps reading
    // as it always did (Sunday, "3 Nov 2026").
    if (incomingSettings.weekStart !== undefined) data.settings.weekStart = Dates.cleanWeekStart(incomingSettings.weekStart);
    if (incomingSettings.dateFormat !== undefined) data.settings.dateFormat = Dates.cleanFormat(incomingSettings.dateFormat);
    // The Home tab's scratchpad (0.306.0), synced like a setting.
    if (typeof incomingSettings.scratchpad === "string" && incomingSettings.scratchpad) data.settings.scratchpad = incomingSettings.scratchpad;
    // Settings → Keyboard: only what differs from the defaults.
    if (incomingSettings.keys) {
      const keys = Keys.clean(incomingSettings.keys);
      if (Object.keys(keys).length) data.settings.keys = keys;
    }
    // Tags made with + in the Notebook's Tags row (16 Nov 2026), kept
    // until deleted even while nothing carries them.
    if (Array.isArray(incomingSettings.tagNames)) {
      const names = (window.LifeLogTags || require("./tags.js")).clean(incomingSettings.tagNames);
      if (names.length) data.settings.tagNames = names;
    }
    keepUnknown(incomingSettings, data.settings, KNOWN_SETTINGS_KEYS);
    delete data.settings.monthOrder;
    const accIn = data.accomplishments || {};
    data.accomplishments = {};
    for (const y of Object.keys(accIn)) {
      data.accomplishments[y] = (accIn[y] || []).map((a) => sanitizeAccomplishment(a, y));
    }
    // ensure every used category exists
    ensureCategories(data.categories, [...data.entries, ...data.backlog]);

    if (data.financeCategories === undefined) data.financeCategories = Finance.seedFinanceCategories();
    data.financeCategories = data.financeCategories.map(sanitizeCategory);
    data.financeEntries = (data.financeEntries || []).map(Finance.sanitizeFinanceEntry);
    data.recurringExpenses = (data.recurringExpenses || []).map(Finance.sanitizeRecurring);
    // A bill's one-off charge can name a category of its own, so it counts.
    const finItems = [...data.financeEntries, ...data.recurringExpenses,
      ...data.recurringExpenses.flatMap((r) => (r.extras || []).filter((x) => x.category))];
    ensureCategories(data.financeCategories, finItems);
    ensureSubcategories(data.financeCategories, finItems);
    // Projects are referenced by name from an entry, so one an entry names but
    // the list has lost gets rebuilt rather than silently un-grouping the
    // expense — the same rule ensureCategories applies a line above.
    data.projects = (data.projects || []).map(Finance.sanitizeProject);
    ensureProjects(data.projects, data.financeEntries);

    return data;
  }

  function afterDataChange() {
    rebuildColorMap();
    Finance.rebuildFinanceColorMap();
    Finance.rebuildProjectColorMap();
    applyMonthLayout();
    applyFont();
    applyTheme();
    applyForceLayout();
    applyMotion();
    buildYearFilter();
    buildCatFilter();
    buildProjectFilter();
    render();
    Widgets.changed();
  }

  function applyMonthLayout() {
    const s = state.visual || DEFAULT_VISUAL;
    const min = Math.max(80, parseInt(s.monthMinWidth, 10) || 180);
    const max = parseInt(s.monthMaxWidth, 10) || 0;
    document.documentElement.style.setProperty("--month-min", min + "px");
    document.documentElement.style.setProperty("--month-max", max > 0 ? Math.max(min, max) + "px" : "1fr");
  }

  function applyFont() {
    const s = state.visual || DEFAULT_VISUAL;
    document.documentElement.style.setProperty("--font-family", FONT_STACKS[s.fontFamily] || FONT_STACKS.system);
  }

  function applyTheme() {
    const s = state.visual || DEFAULT_VISUAL;
    THEMES.forEach((t) => document.documentElement.classList.toggle("theme-" + t, s.theme === t));
    syncSystemBars();
  }

  // In the Android app the page runs under the status and gesture bars, so
  // their icons have to suit LifeLog's theme rather than the phone's
  // light/dark setting: light icons over a dark top bar, dark over a light
  // one. Read off the top bar's actual colour rather than a list of theme
  // names, so a new theme can't be forgotten here.
  function syncSystemBars() {
    const bars = Platform.plugin("SystemBars");
    const topbar = document.querySelector(".topbar");
    if (!bars || !topbar) return;
    const rgb = (getComputedStyle(topbar).backgroundColor.match(/[\d.]+/g) || []).map(Number);
    if (rgb.length < 3) return;
    const lum = (0.2126 * rgb[0] + 0.7152 * rgb[1] + 0.0722 * rgb[2]) / 255;
    const style = lum < 0.5 ? "DARK" : "LIGHT";
    if (style === systemBarsStyle) return;
    systemBarsStyle = style;
    try { bars.setStyle({ style }); } catch (e) { /* an older shell without it */ }
  }

  // Forces the mobile/desktop layout regardless of actual screen size.
  // html.force-mobile/.force-pc directly toggle the matching CSS rules in
  // styles.css (works on any browser engine). The viewport meta is also
  // updated as a "Request desktop site"-style aid: real mobile browsers
  // honor its width and auto-zoom the page to fit, which desktop browsers
  // ignore — hence needing the class switch to cover that direction too.
  function applyForceLayout() {
    const s = state.visual || DEFAULT_VISUAL;
    document.documentElement.classList.toggle("force-mobile", s.forceLayout === "mobile");
    document.documentElement.classList.toggle("force-pc", s.forceLayout === "pc");
    const meta = document.querySelector('meta[name="viewport"]');
    if (!meta) return;
    // Whatever viewport-fit the page shipped with stays: the Android app's
    // copy says cover (tools/build-www.js), and dropping it here would pull
    // the page back out from under the status bar while the top bar kept the
    // padding meant for it.
    const fit = (meta.content.match(/viewport-fit=[\w-]+/) || [""])[0];
    const width = s.forceLayout === "mobile" ? "width=400" : s.forceLayout === "pc" ? "width=1280" : "width=device-width";
    meta.content = width + ", initial-scale=1.0" + (fit ? ", " + fit : "");
  }

  // Animations off (Settings → Appearance): keel's engine stops its moves
  // and styles.css every transition, on this device only.
  function applyMotion() {
    const s = state.visual || DEFAULT_VISUAL;
    if (window.LifeLogMotion) window.LifeLogMotion.setStill(s.motion === "off");
  }

  // ---------- events ----------
  function wire() {
    // Rendered under the ⚙ button in the top bar; the brand already says
    // "LifeLog" right there, so just the version reads cleaner.
    $("#appVersion").textContent = "v" + APP_VERSION; // en-only: the version
    $("#appVersion").title = "LifeLog v" + APP_VERSION; // en-only: the name and version

    // location.reload() rather than anything cleverer: the new build is
    // already in the cache by the time this bar appears (see watchForUpdate),
    // so a plain reload is what picks it up.
    $("#updateReloadBtn").onclick = () => location.reload();

    // Sticky timeline year/month headers (see .year-head / .month-card h3 in
    // styles.css) anchor below the topbar — its height changes with wrapping,
    // so track it live rather than hardcoding a pixel value.
    const topbar = $(".topbar");
    const setTopbarH = () => {
      document.documentElement.style.setProperty("--topbar-h", topbar.getBoundingClientRect().height + "px");
      // The phone's search box shares its row with up to three buttons and
      // cut "Search everything…" to "Search everythi" (0.273.0); the short
      // placeholder fits the smallest of them.
      $("#search").placeholder = isMobileLayout() ? i18n.t("Search…") : i18n.t("Search everything…");
    };
    new ResizeObserver(setTopbarH).observe(topbar);
    setTopbarH();

    // A computer's top bar is one row that doesn't wrap, so a narrow or
    // zoomed-in window pushed the ⚙ past the edge. When the row doesn't fit
    // with the search at its 160px floor, the tabs drop to icons (their
    // names become tooltips) and the wordmark goes. Both edges are checked:
    // in Hebrew the ⚙ is on the left and goes off that side.
    const corner = $(".settings-corner");
    const fitTopbar = () => {
      topbar.classList.remove("is-tight");
      const bar = topbar.getBoundingClientRect(), cs = getComputedStyle(topbar), c = corner.getBoundingClientRect();
      const over = c.right > bar.right - parseFloat(cs.paddingRight) + 0.5 || c.left < bar.left + parseFloat(cs.paddingLeft) - 0.5;
      const tight = !isMobileLayout() && over;
      topbar.classList.toggle("is-tight", tight);
      for (const t of document.querySelectorAll("#viewTabs .tab")) {
        if (tight) t.title = tabText(t);
        else t.removeAttribute("title");
      }
    };
    const fitObserver = new ResizeObserver(fitTopbar);
    fitObserver.observe(topbar);
    fitObserver.observe(corner);
    fitObserver.observe($("#viewTabs"));
    fitTopbar();

    // Same idea for the mobile bottom bar — its height changes as the
    // jump-nav row (see updateJumpNav) animates open/closed, and .content's
    // bottom padding / the FAB / toast / bulk-bar all anchor off it so none
    // of them pop when that happens.
    const bottomBar = $("#topbarBottom");
    const setBottomBarH = () => document.documentElement.style.setProperty("--bottombar-h", bottomBar.getBoundingClientRect().height + "px");
    new ResizeObserver(setBottomBarH).observe(bottomBar);
    setBottomBarH();

    // ◀/▶ and item taps all target jumpTargetIndex, not jumpCurrentIndex —
    // mid-animation those differ (target is where a queued step is
    // headed; current is where the track visually still is), and going
    // off target is what makes a fast second tap land correctly instead
    // of being measured against a not-yet-settled position.
    $("#jumpPrevBtn").onclick = () => jumpTo(jumpTargetIndex - 1);
    $("#jumpNextBtn").onclick = () => jumpTo(jumpTargetIndex + 1);
    // Tapping either dimmed neighbor slot jumps straight to it, same as
    // ◀/▶ — delegated on the track since its slots are rebuilt on every
    // render (renderJumpCarousel/jumpAnimateStep/jumpDragSettle all
    // replace them). A tap that lands on the currently-active (centered)
    // slot is a no-op. jumpDrag being set means a real swipe is/was in
    // progress on this same pointer sequence, not a plain tap — several
    // touch browsers still fire a trailing click after a drag despite the
    // movement, so this skips acting on that synthetic one too. jumpBusy
    // means the track doesn't currently hold the plain 3-slot layout this
    // handler's slot-index math assumes (a 4th slot is in there mid-
    // animation), so a tap during that window is ignored rather than
    // acted on against the wrong slot.
    $("#jumpTrack").addEventListener("click", (e) => {
      if (jumpDrag || jumpBusy) return;
      const item = e.target.closest(".jump-item");
      if (!item || item.classList.contains("is-active")) return;
      const items = [...$("#jumpTrack").children];
      const slot = items.indexOf(item); // 0 = prev, 1 = current, 2 = next in the resting 3-slot state
      if (slot === 0) jumpTo(jumpTargetIndex - 1);
      else if (slot === 2) jumpTo(jumpTargetIndex + 1);
    });
    attachSwipe($("#jumpNav"), {
      // A drag's committed direction is decided by jumpDragMove from the
      // gesture's first move (see jumpDrag.delta) — if the finger reverses
      // enough late in the gesture to flip which threshold attachSwipe
      // sees crossed, that no longer matches what the carousel was
      // prepared to slide to, so treat it as a cancel rather than commit
      // the wrong direction.
      onLeft: () => jumpDragSettle(!!jumpDrag && jumpDrag.delta === 1),
      onRight: () => jumpDragSettle(!!jumpDrag && jumpDrag.delta === -1),
      onMove: (dx) => jumpDragMove(dx),
      onSettle: () => jumpDragSettle(false),
    });
    attachSwipe($("#viewTabs"), {
      onLeft: () => {
        if (modeFan) return;
        tabDrag = null;
        const order = enabledViews();
        const next = order[order.indexOf(state.view) + 1];
        if (next) switchToView(next); else updateTabUnderline();
      },
      onRight: () => {
        if (modeFan) return;
        tabDrag = null;
        const order = enabledViews();
        const prev = order[order.indexOf(state.view) - 1];
        if (prev) switchToView(prev); else updateTabUnderline();
      },
      // The fan owns the gesture once it's open: the finger is heading up
      // its own options, not sideways along the bar.
      onMove: (dx) => { if (!modeFan) tabDragMove(dx); },
      onSettle: () => { if (modeFan) return; tabDrag = null; updateTabUnderline(); },
    });
    // A swipe across the page itself moves between the modes of whichever
    // view has them (Timeline's Entries/Notes/To-do, Backlog's three), so
    // the switch at the top is a shortcut rather than the only way through.
    // requireHorizontal is what keeps this off the vertical scroll it
    // shares a surface with. Attached once: #content survives every render,
    // only its children are replaced.
    // Both surfaces the view occupies, since the filterbar sits outside
    // #content in most views now and a swipe that starts on the chips should
    // still drag what they filter. Attached once each: #content and
    // #filterSlot both survive every render.
    const modeSwipe = {
      onLeft: () => modeDragCommit(1),
      onRight: () => modeDragCommit(-1),
      onMove: (dx) => modeDragMove(dx),
      onSettle: () => modeDragSettle(),
      // Longer than the tab bar's: this shares a surface with the page's own
      // scrolling, and a mode change is a bigger thing to do by accident.
      threshold: 60,
      requireHorizontal: true,
    };
    attachSwipe($("#content"), modeSwipe);
    attachSwipe($("#filterSlot"), modeSwipe);

    // Bulk-select drag-paint: while dragPaint is set (started by a
    // checkbox's pointerdown), moving over other checkboxes paints them to
    // the same value. Uses elementFromPoint instead of event.target since
    // re-rendering mid-drag swaps out the actual DOM nodes.
    document.addEventListener("pointermove", (ev) => {
      if (!dragPaint) return;
      const target = document.elementFromPoint(ev.clientX, ev.clientY);
      const cb = target && target.closest(".bulk-check");
      if (!cb) return;
      setBulkItem(cb.dataset.bulkId, dragPaint.value, { skipRender: true });
    });
    const endDragPaint = () => { if (dragPaint) { dragPaint = null; render(); } };
    document.addEventListener("pointerup", endDragPaint);
    document.addEventListener("pointercancel", endDragPaint);
    document.querySelectorAll(".tab").forEach((t) => {
      // A tablist moves with the arrows (0.254.0): the next or previous
      // tab in the bar takes focus and opens; Home and End reach the ends.
      t.onkeydown = (e) => {
        const step = { ArrowRight: rtlX(1), ArrowLeft: rtlX(-1), Home: 0, End: 0 }[e.key];
        if (step === undefined) return;
        const tabs = [...document.querySelectorAll("#viewTabs .tab:not([hidden])")];
        const i = tabs.indexOf(t);
        const to = e.key === "Home" ? tabs[0] : e.key === "End" ? tabs[tabs.length - 1] : tabs[(i + step + tabs.length) % tabs.length];
        if (!to || to === t) return;
        e.preventDefault();
        activateTab(to.dataset.view);
        document.querySelector('#viewTabs .tab[data-view="' + to.dataset.view + '"]').focus();
      };
      t.onclick = (e) => {
        e.stopPropagation();
        // The click the browser synthesises after a long-press belongs to the
        // fan, which has already acted on it.
        if (fanConsumedClick) { fanConsumedClick = false; return; }
        if (activateTab(t.dataset.view)) return;
        // The tab you're already on. Scrolled down it takes you back to the
        // top, the way every mobile tab bar does — without this it ran a full
        // switchToView to the same view, and since render() deliberately
        // restores scroll position on a same-view rebuild, the tap looked
        // like it did nothing at all. Already at the top there's nowhere to
        // scroll, so the tap steps through the modes instead: the whole set
        // is reachable by tapping alone, without the fan.
        if (window.scrollY > AT_TOP_SLOP) {
          window.scrollTo({ top: 0, behavior: prefersReducedMotion() ? "auto" : "smooth" });
          return;
        }
        stepMode();
      };

      // Press and hold to raise the mode fan. Only where there are modes to
      // choose between, and only on the layout that has no switch on the
      // page — on a desktop the bar above the content is right there.
      t.addEventListener("pointerdown", (ev) => {
        const spec = VIEW_MODES[t.dataset.view];
        if (!spec || !isMobileLayout() || modeFan) return;
        holdFrom = { x: ev.clientX, y: ev.clientY };
        holdTimer = setTimeout(() => { holdTimer = null; openModeFan(t, spec); }, MODE_FAN_MS);
      });

    });
    // The desktop half of the same control, on the bar rather than on each
    // tab: the tabs sit 4px apart, and a pointer in that gap (or clipping a
    // tab's edge on its way down into the menu) used to count as leaving —
    // the menu closed, then opened again after the delay, on and off
    // (0.273.0). Now only leaving the bar closes it, and the menu is inside
    // a tab, so hovering it is still being on the bar. pointerover fires
    // for a touch too, so the mouse test is explicit rather than implied.
    // Deliberately not closed on a tab's own click: the pointer is still
    // sitting on the tab afterwards, and a closed menu would stay closed
    // until you moved away and came back. It survives the render (the tabs
    // aren't rebuilt) and re-marks itself on the next hover.
    const bar = $("#viewTabs");
    bar.addEventListener("pointerover", (ev) => {
      if (ev.pointerType === "touch") return;
      const t = ev.target.closest(".tab");
      if (t && !t.hidden) hoverTab(t);
    });
    bar.addEventListener("pointerleave", leaveTab);
    // The rest of the gesture belongs to the window, not to any one tab: the
    // finger leaves the tab as soon as the fan is up, and it can be let go
    // anywhere. Registered once, outside the loop above.
    // Movement before the fan is up means the gesture was a swipe along the
    // bar, which is the tab switcher's; after it's up, movement is the
    // choice being made.
    window.addEventListener("pointermove", (ev) => {
      if (modeFan) { armModeFanAt(ev.clientX, ev.clientY); return; }
      if (!holdFrom) return;
      if (Math.abs(ev.clientX - holdFrom.x) > 10 || Math.abs(ev.clientY - holdFrom.y) > 10) cancelHold();
    });
    window.addEventListener("pointerdown", () => { fanConsumedClick = false; }, true);
    window.addEventListener("pointerup", () => { cancelHold(); closeModeFan(); });
    window.addEventListener("pointercancel", () => { cancelHold(); closeModeFan(); });
    // The storage status doubles as a shortcut into Settings → Sync, so its
    // hints ("Reconnect in Settings", "set up Sync in Settings", "GitHub
    // rejected your token…") are one tap away from where you'd act on them.
    $("#storageStatus").onclick = () => SettingsUI.openSettings("sync");

    let scrollSaveTimer;
    window.addEventListener("scroll", () => {
      clearTimeout(scrollSaveTimer);
      scrollSaveTimer = setTimeout(saveUiState, 300);
      syncJumpNavToScroll();
    }, { passive: true });
    // Debounced — render() rebuilds the whole current view from scratch, so
    // re-running it on every keystroke gets noticeably laggy once there are
    // a few hundred entries. 200ms feels instant while typing but collapses
    // a fast burst of keystrokes into a single render.
    let searchRenderTimer;
    // The ✕ tracks the value, not the focus, so a search you've clicked away
    // from is still one press from gone. Clearing renders straight away
    // rather than through the debounce below — that delay is there to
    // collapse a burst of keystrokes, and a single click isn't one.
    const syncSearchClear = () => { $("#searchClear").hidden = !$("#search").value; };
    // Typing opens the results page over the tab (search.js, 0.251.0);
    // narrowing the tab itself is the page's Filter line.
    $("#search").oninput = (e) => {
      syncSearchClear();
      clearTimeout(searchRenderTimer);
      searchRenderTimer = setTimeout(() => Search.setQuery(e.target.value), 150);
    };
    $("#searchClear").onclick = () => {
      clearTimeout(searchRenderTimer);
      Search.clear();
      syncSearchClear();
      $("#search").focus();
    };
    $("#yearFilterLabel").onclick = toggleAllYears;
    $("#catFilterLabel").onclick = toggleAllCats;
    $("#kindFilterLabel").onclick = toggleAllKinds;
    $("#showFilterLabel").onclick = clearShows;
    $("#tagFilterLabel").onclick = clearTags;
    $("#projFilterLabel").onclick = clearProjectFilter;

    const addMenu = $("#addMenu");
    const closeAddMenu = () => { addMenu.hidden = true; };
    $("#addBtn").onclick = (e) => {
      e.stopPropagation();
      syncAddMenu();
      addMenu.hidden = !addMenu.hidden;
      // On a short phone the menu scrolls (.add-menu in styles.css): open it
      // on this tab's own group, the one you most likely came to add to.
      if (!addMenu.hidden) {
        const group = addMenu.querySelector(`.add-group[data-view="${state.view}"]:not([hidden])`);
        addMenu.scrollTop = group ? group.offsetTop - 6 : 0;
      }
    };
    addMenu.querySelectorAll("button").forEach((b) => b.onclick = () => {
      closeAddMenu();
      if (b.dataset.add === "entry") Journal.openEntryModal(null);
      else if (b.dataset.add === "note") Notes.openNoteModal(null, "text");
      else if (b.dataset.add === "list" || b.dataset.add === "quote") Notes.openNoteModal(null, b.dataset.add);
      else if (b.dataset.add === "achievement") Journal.openAchModal(null);
      else if (b.dataset.add === "backlog") Backlog.openBacklogModal(null);
      else if (b.dataset.add === "habit") Habits.openHabitModal(null);
      else if (b.dataset.add === "board") {
        Notes.openNoteModal(null, "board", { after: () => {
          VIEW_MODES.notes.set("notes");
          state.noteKinds = new Set(["board"]);
          if (state.view !== "notes") switchToView("notes"); else commitModeChange();
        } });
      }
      else if (b.dataset.add === "finance") Finance.openFinanceModal(null);
      else if (b.dataset.add === "recurring") Finance.openRecurringModal(null);
      else if (b.dataset.add === "ticker") {
        VIEW_MODES.finance.set("invest");
        if (state.view !== "finance") switchToView("finance"); else commitModeChange();
        Invest.addTicker();
      }
    });
    document.addEventListener("click", closeAddMenu);

    wireCategorySelect("#fCategory", "#entryModal", false);

    Journal.wire(); // timeline entry modal, achievements, category management
    Notes.wire(); // the note modal (Timeline's Notes mode + the + menu)
    Tasks.wire(); // the task sheet and its Date sheet
    Finance.wire(); // finance/recurring/finance-category modals + finance import/export
    Invest.wire(); // the Ledger watchlist's ticker and pin sheets
    Backlog.wire(); // backlog modal: sync, priority/dropped, title suggestions
    Wheel.wire(); // the random wheel inside the Backlog's Pick sheet
    SettingsUI.wire(); // the Settings modal: tabs, data/storage, appearance, media, privacy
    Waypage.wire(); // its group on Settings → Connections
    Health.wire(); // Settings → Connections → Health Connect, and its link sheet
    Trello.wire(); // its page on Settings → Connections

    $("#exportJsonBtn").onclick = IO.exportJson;
    $("#exportIcsBtn").onclick = IO.exportIcs;
    $("#importJsonBtn").onclick = () => $("#importJsonInput").click();
    $("#importJsonInput").onchange = (e) => { if (e.target.files[0]) IO.importJson(e.target.files[0]); e.target.value = ""; };

    // Each tab's section: data-tab names the tab, data-io what to do with it.
    // The imports share two file inputs, so which tab asked is kept until the
    // file comes back. Ledger's CSV pair is finance.js's own.
    let importTab = null;
    document.querySelectorAll("[data-io]").forEach((btn) => {
      const tab = btn.dataset.tab;
      btn.onclick = {
        "export-json": () => IO.exportTabJson(tab),
        "export-csv": () => IO.exportTabCsv(tab),
        "import-json": () => { importTab = tab; $("#importTabJsonInput").click(); },
        "import-csv": () => { importTab = tab; $("#importTabCsvInput").click(); },
      }[btn.dataset.io];
    });
    $("#importTabJsonInput").onchange = (e) => { if (e.target.files[0]) IO.importJson(e.target.files[0], importTab); e.target.value = ""; };
    $("#importTabCsvInput").onchange = (e) => { if (e.target.files[0]) IO.importTabCsv(e.target.files[0], importTab); e.target.value = ""; };
    $("#importMdBtn").onclick = () => $("#importMdInput").click();
    // Letterboxd's export (letterboxd.js, 0.252.0): a zip or its CSV files.
    $("#letterboxdImportBtn").onclick = () => $("#letterboxdImportInput").click();
    $("#letterboxdImportInput").onchange = (e) => {
      const files = [...e.target.files];
      e.target.value = "";
      const category = $("#letterboxdCategory").value || "Films";
      if (files.length) Letterboxd.importFiles(files, category).catch((err) => toast(i18n.t("Couldn't read that export: {error}", { error: err.message || err }), true));
    };
    // A folder: Android's own folder screen in the app (the WebView has no
    // folder picker), the browser's on a computer. A phone's browser can't
    // pick one at all, so it isn't offered there.
    const widgetsPlugin = Platform.plugin("Widgets");
    // iOS has no folder picker for an app to call, in Safari or the app.
    $("#importMdFolderBtn").hidden = Platform.ios || (!widgetsPlugin && /Android|iPhone|iPad|iPod/i.test(navigator.userAgent));
    $("#importMdFolderBtn").onclick = async () => {
      if (!widgetsPlugin) { $("#importMdFolderInput").click(); return; }
      try {
        const res = await widgetsPlugin.pickMarkdownFolder();
        if (res && res.cancelled) return;
        const files = (res && res.files) || [];
        if (!files.length) { toast(i18n.t("No Markdown files in that folder"), true); return; }
        await IO.importMarkdown(files);
      } catch (err) { toast(i18n.t("Import failed: {error}", { error: err.message || err }), true); }
    };
    for (const id of ["#importMdInput", "#importMdFolderInput"]) {
      $(id).onchange = (e) => {
        const files = [...e.target.files];
        e.target.value = "";
        if (files.length) IO.importMarkdown(files).catch((err) => toast(i18n.t("Import failed: {error}", { error: err.message || err }), true));
      };
    }


    // close modals on overlay click / Escape (the conflict picker is modal —
    // it must be resolved via its buttons, not dismissed)
    document.querySelectorAll(".modal-overlay").forEach((ov) => {
      if (ov.id === "conflictModal" || ov.id === "missingModal") return;
      ov.addEventListener("click", (e) => {
        if (e.target !== ov) return;
        if (ov.id === "catModal") Journal.cancelCategoryModal();
        else if (ov.id === "financeCatModal") Finance.cancelFinanceCatModal();
        else if (ov.id === "boardEditor") return; // it is the whole screen; nothing outside it to tap
        else if (ov.id === "pickModal") Backlog.closePickModal(); // stops a spin or shuffle in flight
        else if (ov.id === "noteModal") Notes.leaveNoteModal(); // keeps what was written
        else if (ov.id === "taskModal") Tasks.closeAll(); // keeps what was written
        else if (ov.id === "taskDateModal") Tasks.closeDate();
        else ov.hidden = true;
      });
    });

    // Lock background scroll while any modal is visible. A single
    // MutationObserver watches every overlay's `hidden` attribute so this
    // covers every open/close path (button, backdrop, Escape) for all
    // modals without touching each open/close function individually.
    const syncModalOpenState = () => document.body.classList.toggle("modal-open", isAnyModalOpen());
    // Focus goes back to whatever opened a sheet when it closes (0.223.0), so
    // a keyboard user lands where they were rather than at the top of the
    // page. Only if focus is still in the sheet (or nowhere) when it closes,
    // since a sheet that opens another one hands focus on; never onto a text
    // field, which would pop the phone's keyboard; and not if the opener was
    // redrawn away while the sheet was up.
    const openers = new WeakMap();
    // Opening, focus moves into the sheet unless the opener put it on a
    // field already: onto the sheet itself, so a screen reader announces
    // its title and Tab starts inside, and no keyboard pops up (0.254.0).
    const focusSheet = (ov) => {
      if (ov.hidden || ov.contains(document.activeElement)) return;
      const sheet = ov.querySelector(".modal");
      if (!sheet) return;
      sheet.tabIndex = -1;
      sheet.focus({ preventScroll: true });
    };
    const trackSheetFocus = (records) => {
      for (const r of records) {
        const ov = r.target;
        if (!ov.hidden) {
          const a = document.activeElement;
          if (a && a !== document.body && !ov.contains(a)) openers.set(ov, a);
          setTimeout(() => focusSheet(ov), 0);
          continue;
        }
        const back = openers.get(ov);
        openers.delete(ov);
        const a = document.activeElement;
        if (!back || !back.isConnected || back.matches("input:not([type=checkbox]), textarea, select")) continue;
        if (a && a !== document.body && !ov.contains(a)) continue;
        back.focus({ preventScroll: true });
      }
    };
    const modalObserver = new MutationObserver((records) => { syncModalOpenState(); trackSheetFocus(records); });
    document.querySelectorAll(".modal-overlay").forEach((ov) => {
      modalObserver.observe(ov, { attributes: true, attributeFilter: ["hidden"] });
    });
    syncModalOpenState();

    wirePressFeedback();
    wireSheetMenus();
    wireSheetSwipe();
    Habits.wire();
    Boards.wire();
    // Crossing the phone breakpoint moves Home between first and the middle
    // (placeTabs does nothing when the order already matches).
    window.addEventListener("resize", () => { placeTabs(); updateTabUnderline(); });
    Recap.wire();

    $("#closeShortcutsBtn").onclick = closeShortcutsModal;
    $("#shortcutsChangeBtn").onclick = () => { closeShortcutsModal(); SettingsUI.openSettings("keyboard"); };
    wireActivity();
    $("#closeBulkProgressBtn").onclick = closeBulkProgressPanel;

    document.addEventListener("keydown", (e) => {
      // First: while the recap is up it is the only thing on screen, and the
      // arrows move through it rather than doing whatever they'd otherwise do.
      if (Recap.handleKey(e)) return;
      // The board editor, while open, has every key: its own tools and undo,
      // and Escape steps out of a text box, then a selection, then the board.
      if (Boards.handleKey(e)) return;
      // Which shortcut this is, by Settings → Keyboard (src/keys.js). A
      // plain key stands down while you type; one with Ctrl or Alt doesn't.
      const hit = Keys.match(e);
      const typing = !!hit && Keys.blockedWhileTyping(hit.combo, document.activeElement);
      // Settings (Tab by default) opens and shuts it, outside text fields
      // and other sheets; in a field Tab still steps to the next one.
      if (hit && hit.id === "settings" && !typing) {
        const open = document.querySelectorAll(".modal-overlay:not([hidden])");
        if (!open.length) { e.preventDefault(); SettingsUI.openSettings(); return; }
        if (open.length === 1 && !$("#settingsModal").hidden) { e.preventDefault(); SettingsUI.closeSettings(); return; }
      }
      if (e.key === "Tab" && trapTabInSheet(e)) return;
      if (e.key === "Escape") {
        if (SettingsUI.settingsBack()) return;
        // A task's sheets step back one at a time: the Date sheet, then a
        // subtask back to its task, then out.
        if (window.LifeLogTags.closeSheet()) return;
        if (Tasks.handleEscape()) return;
        if (Health.handleEscape()) return;
        if (Notes.handleTagsEscape()) return;
        // Stops the search: clears it and lets go of the box, so the next
        // F or number key is a shortcut again rather than a letter typed.
        const inSearch = document.activeElement === $("#search");
        if ((Search.isOpen() || inSearch) && !isAnyModalOpen()) {
          Search.clear(); $("#searchClear").hidden = true;
          if (inSearch) $("#search").blur();
          return;
        }
        Journal.closeEntryModal(); Journal.closeAchModal(); Journal.cancelCategoryModal(); Journal.closeCategoryMerge(); Backlog.closeBacklogModal();
        Backlog.closePickModal(); Backlog.closeOutTodaySheet(); Backlog.closeWishlistMoves(); Journal.closeEventSheet();
        Finance.closeFinanceModal(); Finance.closeRecurringModal(); Finance.closeChangePlanModal();
        Finance.closePauseModal(); Finance.cancelFinanceCatModal();
        // A note, read or written, shuts the way its × does (phone Back too),
        // unless a new category's sheet is up over it: that one goes first.
        if ($("#noteCatModal").hidden) { Notes.leaveNoteModal(); Notes.closeNoteReader(); }
        Habits.closeHabitModal(); Habits.closeAmountModal(); Notes.closeNoteCatModal();
        Share.close();
        Invest.closeWatchModal(); Invest.closePinModal(); Invest.closeBuyModal();
        SettingsUI.closeSettings();
        SettingsUI.closeViewOptions();
        closeShortcutsModal();
        closeBulkProgressPanel();
        closeActivity();
        $("#addMenu").hidden = true;
        return;
      }
      // Everything below is a bare, unmodified key — skip while typing in a
      // field, a modal's already open (its own form fields aside — e.g. a
      // button inside one could still be focused), or a modifier is held,
      // so Ctrl/Cmd/Alt combos pass straight through to the browser.
      // ? also works from Settings, which is where the hint for it is: until
      // 0.301.0 the open Settings sheet counted as a modal and swallowed it.
      // By the physical key as well as the character: on some layouts (a
      // Hebrew one on Windows) Shift+/ reports "/" or ".", not "?", and the
      // letters report their own alphabet, so F and N did nothing there.
      // Keys are matched by e.code in keys.js, so they work on any layout.
      if (!hit || typing) return;
      const onlySettings = !$("#settingsModal").hidden && document.querySelectorAll(".modal-overlay:not([hidden])").length === 1;
      if (hit.id === "help" && onlySettings) {
        e.preventDefault(); SettingsUI.closeSettings(); openShortcutsModal(); return;
      }
      // Ctrl+E (note Read/Edit) is notes.js's own, inside the note sheets.
      if (isAnyModalOpen() || hit.id === "noteMode") return;
      const Pin = window.LifeLogPin;
      if (hit.id === "pin") { if (Pin && window.LifeLogDesktop && window.LifeLogDesktop.available()) { e.preventDefault(); Pin.toggle(); } return; }
      // The pinned window has no tabs or search to go to.
      if (Pin && Pin.isOn() && hit.id !== "add" && hit.id !== "help") return;
      if (hit.id === "help") { e.preventDefault(); openShortcutsModal(); return; }
      if (hit.id === "search") { e.preventDefault(); focusSearch(); return; }
      if (hit.id === "add") { e.preventDefault(); Journal.openEntryModal(null); return; }
      const view = hit.id.startsWith("tab:") && hit.id.slice(4);
      if (!view || !enabledViews().includes(view)) return;
      e.preventDefault();
      // Shift with a tab's key: its other mode, where there's one to reach.
      if (hit.other) {
        const spec = VIEW_MODES[view];
        const other = spec && otherMode(spec);
        if (other) spec.set(other);
        if (view !== state.view) switchToView(view); else commitModeChange();
        return;
      }
      // The tab you're on steps to its next mode, the same as clicking it
      // again at the top of the page (0.264.2).
      if (view === state.view) stepMode(); else switchToView(view);
    });

    wireTabKeyHints();
    wireTypedIn();

    // Retry a pending save and check for remote updates as soon as the
    // connection comes back, and again when the tab regains focus. Pause
    // the poll timer while the tab is hidden and restart it on return.
    function onReconnectOrFocus() { retrySync(); pollForUpdates(); }
    window.addEventListener("online", onReconnectOrFocus);
    document.addEventListener("visibilitychange", () => {
      if (document.visibilityState === "visible") { onReconnectOrFocus(); schedulePoll(); Sync.maybeAutoRefreshReleases(); Sync.maybeCheckPriceAlerts(); Invest.checkTargets(); Connections.focused(); return; }
      if (pollTimer) { clearInterval(pollTimer); pollTimer = null; }
      // The computer app keeps running in the tray to ring reminders and
      // heads-ups, so it keeps their lists fresh there too, at a walk: a
      // habit ticked on the phone, a new reminder time, today's releases.
      if (Platform.desktop && Storage.githubConnected) pollTimer = setInterval(() => {
        pollForUpdates(); Sync.maybeAutoRefreshReleases(); Sync.maybeCheckPriceAlerts(); Invest.checkTargets();
      }, TRAY_POLL_MS);
      // Leaving the app is the last sure chance to send a queued save.
      if (saveTimer) flushSave();
    });
    window.addEventListener("pagehide", () => { if (saveTimer) flushSave(); });
  }

  // Every pressable sinks a little under the finger and springs back when
  // let go (0.211.0) — the dim in styles.css alone was a flat, instant step.
  // One delegated listener rather than CSS: :active can animate in, but the
  // way back out takes whatever transition the control's own rule declares,
  // and dozens of them declare one without `scale`. keel's press() does it
  // (src/keel/motion.js): by a few pixels rather than a fixed ratio, so a
  // chip dips visibly and a full-width row barely moves, back on the snappy
  // spring, and not at all under reduced motion or Animations off.
  const PRESSABLE = 'button, [role="button"], summary, .tab, .cat-chip, .chip-edit, .filter-label, .toggle-label, .jump-item';
  function wirePressFeedback() {
    if (window.LifeLogMotion) window.LifeLogMotion.press(PRESSABLE, { skip: (node) => !!node.closest(".board-svg") });
  }

  // The More… menu at the foot of the entry and backlog sheets (0.220.0):
  // a .menu-wrap.sheet-more holding a button and its .menu-pop, the same
  // menu the recurring plan has (finance.js wires that one itself). One
  // delegated listener for all of them: the button toggles its own menu,
  // picking an item or clicking anywhere else closes it. Each sheet's open
  // function calls closeSheetMenus(), so a sheet never reopens with its
  // menu already out.
  function closeSheetMenus(except) {
    document.querySelectorAll(".sheet-more").forEach((wrap) => {
      if (wrap === except) return;
      wrap.querySelector(".menu-pop").hidden = true;
      wrap.querySelector(".sheet-more-btn").setAttribute("aria-expanded", "false");
    });
  }
  function wireSheetMenus() {
    document.addEventListener("click", (e) => {
      const btn = e.target.closest && e.target.closest(".sheet-more-btn");
      if (!btn) { closeSheetMenus(); return; }
      const wrap = btn.closest(".sheet-more");
      const menu = wrap.querySelector(".menu-pop");
      closeSheetMenus(wrap);
      menu.hidden = !menu.hidden;
      btn.setAttribute("aria-expanded", String(!menu.hidden));
    });
  }

  // Swipe a sheet down to close it (0.222.0). Touch only, and only a pull
  // that starts downward with the sheet (and whatever scrolls inside it,
  // up to where the finger is) already at the top, so it never takes a
  // scroll. It follows the finger; a flick or a pull past ~30% of the sheet
  // closes it, anything less springs back (--spring-soft). Closing goes
  // through the backdrop's own click, so each sheet closes exactly as a tap
  // outside it would, including the ones that refuse to (conflict picker).
  // Touch events rather than pointer events: a pointer pull would be taken
  // over by the browser's scroll and cancelled.
  function wireSheetSwipe() {
    const SKIP = "input, textarea, select, [contenteditable], .todo-row, .note-list-row, canvas";
    // The import review fills a phone and scrolls a long list: a pull there
    // would throw away a review of hundreds of rows.
    const NO_SWIPE = new Set(["conflictModal", "missingModal", "boardEditor", "financePickerModal"]);
    let drag = null;
    const scrolledAbove = (node, sheet) => {
      for (let n = node; n && n !== sheet.parentElement; n = n.parentElement) if (n.scrollTop > 0) return true;
      return false;
    };
    const reset = (d) => {
      d.sheet.style.transition = d.sheet.style.translate = "";
      d.ov.style.transition = d.ov.style.opacity = "";
    };
    document.addEventListener("touchstart", (e) => {
      drag = null;
      if (e.touches.length !== 1 || !e.target.closest) return;
      const sheet = e.target.closest(".modal-overlay:not([hidden]) > .modal");
      if (!sheet || NO_SWIPE.has(sheet.parentElement.id) || e.target.closest(SKIP)) return;
      const t = e.touches[0];
      drag = { sheet, ov: sheet.parentElement, target: e.target, x: t.clientX, y: t.clientY, dy: 0, on: false, samples: [] };
    }, { passive: true });
    document.addEventListener("touchmove", (e) => {
      if (!drag) return;
      const t = e.touches[0];
      if (!drag.on) {
        const dx = t.clientX - drag.x, dy = t.clientY - drag.y;
        if (Math.abs(dx) < 8 && Math.abs(dy) < 8) return;
        if (dy <= 0 || Math.abs(dx) > dy || scrolledAbove(drag.target, drag.sheet)) { drag = null; return; }
        drag.on = true;
        drag.y = t.clientY; // from here, so the sheet doesn't jump the 8px of slop
        drag.sheet.style.transition = drag.ov.style.transition = "none";
      }
      e.preventDefault();
      drag.dy = Math.max(0, t.clientY - drag.y);
      drag.sheet.style.translate = "0 " + drag.dy + "px";
      drag.ov.style.opacity = String(Math.max(0.35, 1 - drag.dy / (drag.sheet.offsetHeight * 1.4)));
      drag.samples.push({ y: t.clientY, t: e.timeStamp });
      if (drag.samples.length > 5) drag.samples.shift();
    }, { passive: false });
    const end = () => {
      const d = drag;
      drag = null;
      if (!d || !d.on) return;
      const a = d.samples[0], b = d.samples[d.samples.length - 1];
      const speed = a && b && b.t > a.t ? (b.y - a.y) / (b.t - a.t) : 0; // px per ms, downward
      const close = d.dy > Math.min(160, d.sheet.offsetHeight * 0.3) || (speed > 0.5 && d.dy > 24);
      const still = prefersReducedMotion();
      if (close) {
        d.sheet.style.transition = d.ov.style.transition = still ? "none" : "translate .2s var(--ease), opacity .2s var(--ease)";
        d.sheet.style.translate = "0 " + window.innerHeight + "px";
        d.ov.style.opacity = "0";
        setTimeout(() => { d.ov.dispatchEvent(new MouseEvent("click", { bubbles: true })); reset(d); }, still ? 0 : 200);
      } else {
        const ms = window.LifeLogMotion ? window.LifeLogMotion.timing("sheet").duration : 400;
        d.sheet.style.transition = still ? "none" : "translate var(--spring-soft-ms) var(--spring-soft)";
        d.ov.style.transition = still ? "none" : "opacity .2s var(--ease)";
        d.sheet.style.translate = "";
        d.ov.style.opacity = "";
        setTimeout(() => reset(d), still ? 0 : ms);
      }
    };
    document.addEventListener("touchend", end);
    document.addEventListener("touchcancel", end);
  }

  // Where a shortcut from outside the app lands: the PWA's (manifest.json's
  // `shortcuts`, arriving as ?action=) and the Android widgets' (through the
  // Widgets plugin — see widgets.js). Neither list can know what you've
  // turned off, so this is where one for a disabled tab or mode stops.
  // The form each widget action opens. A second tap after leaving the app
  // with one form still up used to open the new form underneath it — the
  // overlays stack in page order, so Backlog's stayed over Note's — and the
  // app looked as if it hadn't heard (0.190.0).
  const ACTION_SHEETS = {
    "add-entry": "entryModal", "add-expense": "financeModal", "add-backlog": "backlogModal",
    "add-note": "noteModal", "add-habit": "habitModal",
  };
  // Left up whatever arrives: questions the app is waiting on an answer to.
  const KEEP_OPEN = ["conflictModal", "missingModal", "bulkProgressModal", "financePickerModal"];

  // Clears the way for an action from outside the app. Returns true when the
  // form it asks for is already the one open — then it's left as it is, so a
  // half-written note survives a second tap on Note.
  function clearForAction(action) {
    const target = ACTION_SHEETS[action];
    const already = !!target && !$("#" + target).hidden;
    for (const o of document.querySelectorAll(".modal-overlay:not([hidden])")) {
      if (o.id === target || KEEP_OPEN.includes(o.id)) continue;
      o.hidden = true;
    }
    $("#addMenu").hidden = true;
    if (Recap.isOpen()) Recap.closeRecap();
    return already;
  }

  function runAction(action) {
    // The background-work notification: Activity opens over whatever was
    // up, since closing an import's sheet would stop the import.
    if (action === "open-activity") { openActivity(); return; }
    // A Windows habit reminder's Done: kept, with the window left as it was
    // (in the tray, most likely).
    if (action.startsWith("done-habit:")) { Habits.finishToday(action.slice("done-habit:".length)); return; }
    // The tray's Pin on top (desktop only, src/pin.js).
    if (action === "pin") { if (window.LifeLogPin) window.LifeLogPin.toggle(); return; }
    if (clearForAction(action)) return;
    if (action.startsWith("share?")) { Share.open(action.slice("share?".length)); return; }
    const goTo = (view, mode) => {
      VIEW_MODES[view].set(mode);
      if (view !== state.view) switchToView(view); else commitModeChange();
    };
    if (action === "add-entry" && viewEnabled("timeline")) Journal.openEntryModal(null);
    else if (action === "add-expense" && viewEnabled("finance")) Finance.openFinanceModal(null);
    // A Google Wallet payment tapped on Android, or an iOS Shortcut (0.238.0).
    else if (action.startsWith("add-expense?") && viewEnabled("finance")) {
      Finance.openFinanceModal(null, null, Finance.expensePrefill(action.slice("add-expense?".length)));
    }
    else if (action === "add-backlog" && viewEnabled("backlog")) Backlog.openBacklogModal(null);
    else if (action === "add-note" && modeEnabled("notes", "notes")) Notes.openNoteModal(null);
    // The quick-add window's "Open in LifeLog": the form, with what was
    // typed there carried over.
    else if (/^add-(entry|backlog|note)\?/.test(action)) {
      const q = new URLSearchParams(action.slice(action.indexOf("?") + 1));
      const title = String(q.get("title") || "").trim().slice(0, 300);
      if (action.startsWith("add-entry?") && viewEnabled("timeline")) Journal.openEntryModal(null, null, { title });
      else if (action.startsWith("add-backlog?") && viewEnabled("backlog")) Backlog.openBacklogModal(null, null, { title });
      else if (action.startsWith("add-note?") && modeEnabled("notes", "notes")) {
        Notes.openNoteModal(null, "text");
        $("#nTitle").value = title;
        $("#nText").value = String(q.get("text") || "");
      }
    }
    else if (action === "add-habit" && modeEnabled("notes", "habits")) { goTo("notes", "habits"); Habits.openHabitModal(null); }
    else if (action === "open-finance" && viewEnabled("finance")) goTo("finance", "entries");
    // A task's reminder: the task itself, over its list.
    else if (action.startsWith("open-task:") && modeEnabled("notes", "notes")) {
      const [noteId, itemId] = action.slice("open-task:".length).split(":");
      goTo("notes", "notes");
      Tasks.openTask(noteId, itemId);
    }
    else if (action === "open-habits" && modeEnabled("notes", "habits")) goTo("notes", "habits");
    // A release-day heads-up (0.272.0): Upcoming, where Out today leads.
    else if (action === "open-upcoming" && modeEnabled("backlog", "upcoming")) goTo("backlog", "upcoming");
    // An investment target reached, or a row on the Investments widget: that
    // ticker. The widget's other taps open Investments as it was left.
    else if ((action === "open-invest" || action.startsWith("open-invest:")) && modeEnabled("finance", "invest")) {
      if (action.startsWith("open-invest:")) Invest.select(action.slice("open-invest:".length));
      goTo("finance", "invest");
    }
    // The Calendar widget (Nov 2026): a day tapped there, on the Timeline's
    // calendar, as the Home calendar's "Timeline ›" opens it.
    else if (action.startsWith("open-calendar:") && viewEnabled("timeline") && modeEnabled("timeline", "entries")) {
      const [y, m, d] = action.slice("open-calendar:".length).split("-").map(Number);
      if (y && m >= 1 && m <= 12) {
        Journal.openCalendarAt(y, m, d >= 1 && d <= 31 ? d : null);
        state.visual.timelineLayout = "calendar";
        saveVisualSettings(state.visual);
        state.timelineMode = "entries";
        goTo("timeline", "entries");
      }
    }
    // A price alert (0.276.0): the list, where the row says the price.
    else if (action === "open-backlog" && viewEnabled("backlog")) goTo("backlog", "entries");
    // The In progress widget (0.277.0): the Timeline, where its card is.
    else if (action === "open-timeline" && viewEnabled("timeline")) goTo("timeline", "entries");
    else if (action.startsWith("open-habit:") && modeEnabled("notes", "habits")) {
      // A habit tapped on the widget: its card, brought into view and lit
      // for a moment so the eye lands on it.
      goTo("notes", "habits");
      const id = action.slice("open-habit:".length);
      const card = document.querySelector('.habit-card[data-id="' + CSS.escape(id) + '"]');
      if (card) {
        card.scrollIntoView({ block: "center" });
        card.classList.remove("habit-flash");
        void card.offsetWidth; // restart the animation if it's still running
        card.classList.add("habit-flash");
        setTimeout(() => card.classList.remove("habit-flash"), 1600);
      }
    }
    // A note widget (0.199.0): the note, opened. It may have gone since the
    // widget last heard from the app.
    else if (action.startsWith("open-note:") && modeEnabled("notes", "notes")) {
      const note = state.data.notes.find((n) => n.id === action.slice("open-note:".length));
      goTo("notes", "notes");
      if (note) Notes.openNoteModal(note); else toast(i18n.t("That note has been deleted"), true);
    }
    // The to-do widget and quick-add's "To-do" (0.197.0): the lists among
    // the notes, and for adding, the list most recently worked on, or a new
    // "To-do" list if there's none. "add-todo:<id>" is a to-do widget's +
    // or a list's heading on it (0.199.0): that list.
    else if ((action === "open-todos" || action === "add-todo" || action.startsWith("add-todo:")) && modeEnabled("notes", "notes")) {
      state.noteKinds = new Set(["list"]);
      goTo("notes", "notes");
      if (action !== "open-todos") Notes.focusQuickList(action.slice("add-todo:".length));
    }
  }
  // The spend widget's numbers (0.185.0): this month so far — everything that
  // left the account, projects included, which is the Ledger's question
  // rather than the summary's — against last month up to the same day, and
  // the three categories most of it went on. Formatted here, where the
  // currency is known; the widget only draws strings.
  function widgetSpend() {
    if (!viewEnabled("finance")) return null;
    const now = new Date();
    const y = now.getFullYear(), m = now.getMonth() + 1, day = now.getDate();
    const monthKey = (yy, mm) => yy + "-" + String(mm).padStart(2, "0");
    const prevY = m === 1 ? y - 1 : y, prevM = m === 1 ? 12 : m - 1;
    const thisKey = monthKey(y, m), prevKey = monthKey(prevY, prevM);
    let total = 0, prev = 0;
    const byCat = new Map();
    for (const f of Finance.getEffectiveFinanceEntries()) {
      const d = String(f.date || ""), n = +f.amount || 0;
      if (d.slice(0, 7) === thisKey) {
        total += n;
        byCat.set(f.category, (byCat.get(f.category) || 0) + n);
      } else if (d.slice(0, 7) === prevKey && +d.slice(8, 10) <= day) {
        prev += n;
      }
    }
    const money = (n) => Finance.formatMoney(Math.round(n)).replace(/\.00$/, "");
    const cats = [...byCat].filter(([, n]) => n > 0).sort((a, b) => b[1] - a[1]).slice(0, 3)
      .map(([name, n]) => ({ name: name || i18n.t("Other"), amount: money(n), color: Finance.financeColorOf(name) }));
    return {
      month: thisKey,
      label: MONTHS[m],
      total: money(total),
      compare: prev > 0 ? i18n.t("{amount} by this day in {month}", { amount: money(prev), month: MONTHS[prevM] }) : "",
      cats,
    };
  }

  // The quick-add widget's buttons, less any for a tab or mode that's off.
  const quickActions = () => [
    viewEnabled("timeline") && "add-entry",
    viewEnabled("finance") && "add-expense",
    viewEnabled("backlog") && "add-backlog",
    modeEnabled("notes", "notes") && "add-note",
    modeEnabled("notes", "notes") && "add-todo",
  ].filter(Boolean);

  // Show the app-lock screen and resolve once the user unlocks it. Blocks
  // the rest of init() so no data is loaded/rendered until then.
  // With `check` (what the PIN is for, in words) it's the same keypad asking
  // for the PIN in Settings: the PIN and nothing else, a Cancel, and it
  // resolves whether it was right. Use checkPin(), below.
  function showLockScreen(check) {
    return new Promise((resolve) => {
      const screen = $("#lockScreen");
      const box = screen.querySelector(".lock-box");
      const form = $("#lockPinForm");
      const input = $("#lockPinInput");
      const dots = $("#lockPinDots");
      const keypad = $("#lockKeypad");
      const divider = $("#lockDivider");
      const bioBtn = $("#lockBioBtn");
      const errorEl = $("#lockError");
      const resetBtn = $("#lockResetBtn");
      const hasPin = !!state.privacy.pinHash;
      const hasBio = !!state.privacy.credentialId && !check;
      let over = false;

      screen.hidden = false;
      document.body.style.overflow = "hidden";
      form.hidden = !hasPin;
      bioBtn.hidden = !hasBio;
      divider.hidden = !(hasPin && hasBio);
      errorEl.hidden = true;
      resetBtn.hidden = !!check;
      $("#lockCancelBtn").hidden = !check;
      $("#lockTitle").textContent = check ? i18n.t("Enter your current PIN") : i18n.t("LifeLog is locked");
      $("#lockSubmitBtn").textContent = check ? i18n.t("Continue") : i18n.t("Unlock");
      $("#lockHint").textContent = check ? check
        : hasPin && hasBio
        ? i18n.t("Enter your PIN or use fingerprint/Face ID to continue.")
        : hasBio
        ? i18n.t("Use your device's fingerprint or Face ID to continue.")
        : i18n.t("Enter your PIN to continue.");
      if (hasPin) setTimeout(() => input.focus(), 50);

      // On-screen keypad mirrors the PIN into `input` (still typable directly
      // too, e.g. with a physical keyboard) — dots show progress without
      // revealing the digits. A PIN as long as the one set is checked at
      // once, without needing to also press Unlock/Enter.
      function renderDots() {
        const len = input.value.length;
        const count = Math.max(4, len); // grows past 4 for longer PINs
        dots.innerHTML = "";
        for (let i = 0; i < count; i++) dots.appendChild(el("span", i < len ? "filled" : null));
      }
      // Every check that misses counts towards the wait, the ones made as
      // it's typed too: only counting Unlock's let anyone try PINs for ever.
      // So none is made before the PIN is whole, and how long that is a PIN
      // from before pinLen tells only once it's been right.
      function onPinChanged() {
        renderDots();
        if (pinLock.complete(input.value)) tryPin();
      }
      async function tryPin() {
        if (pinLock.waitLeft()) { renderWait(); return; }
        const typed = input.value;
        input.value = "";
        renderDots();
        if (!typed) return;
        const said = await pinLock.check(typed);
        if (over) return; // cancelled while it was looked at
        if (said === "ok") unlocked();
        else if (pinLock.waitLeft()) { showError(""); renderWait(); }
        else { showError(i18n.t("Incorrect PIN")); input.focus(); }
      }
      let waitTimer = null;
      function renderWait() {
        const left = pinLock.waitLeft();
        keypad.classList.toggle("waiting", left > 0);
        input.disabled = left > 0;
        if (!left) { clearInterval(waitTimer); waitTimer = null; if (!errorEl.hidden && errorEl.dataset.wait) { errorEl.hidden = true; delete errorEl.dataset.wait; } return; }
        const secs = Math.ceil(left / 1000);
        errorEl.textContent = (secs >= 60 ? i18n.t("Too many tries — try again in {n} min", { n: Math.ceil(secs / 60) }) : i18n.t("Too many tries — try again in {n} s", { n: secs }));
        errorEl.hidden = false;
        errorEl.dataset.wait = "1";
        if (!waitTimer) waitTimer = setInterval(renderWait, 1000);
      }
      input.value = ""; // a re-lock would otherwise reopen with the last PIN in the box
      renderWait();
      renderDots();
      input.addEventListener("input", onPinChanged);
      keypad.onclick = (e) => {
        const btn = e.target.closest("button[data-key]");
        if (!btn) return;
        const k = btn.dataset.key;
        if (k === "del") input.value = input.value.slice(0, -1);
        else if (input.value.length < 8) input.value += k;
        onPinChanged();
      };

      function showError(msg) {
        errorEl.textContent = msg;
        delete errorEl.dataset.wait;
        errorEl.hidden = false;
        box.classList.remove("shake");
        void box.offsetWidth; // force reflow so the shake replays each time
        box.classList.add("shake");
      }
      function cleanup() {
        over = true;
        cancelCheck = null;
        window.removeEventListener("keydown", checkKey, true);
        clearInterval(waitTimer); waitTimer = null;
        keypad.classList.remove("waiting");
        input.disabled = false;
        input.value = "";
        lockShowing = false;
        screen.hidden = true;
        document.body.style.overflow = "";
        form.onsubmit = null;
        bioBtn.onclick = null;
        resetBtn.onclick = null;
        keypad.onclick = null;
        input.removeEventListener("input", onPinChanged);
        box.classList.remove("shake");
      }
      function unlocked() {
        if (check) { cleanup(); resolve(true); return; }
        state.privacy.lastUnlockAt = Date.now();
        savePrivacySettings();
        cleanup();
        resolve();
      }
      form.onsubmit = (e) => {
        e.preventDefault();
        return tryPin();
      };
      // Settings is open underneath, and its Escape (a phone's Back too) and
      // Tab would act on it rather than on this.
      function checkKey(e) {
        e.stopPropagation();
        if (e.key === "Escape") { e.preventDefault(); cancelCheck(); return; }
        if (e.key !== "Tab") return;
        const stops = [...box.querySelectorAll("input, button")].filter((n) => !n.disabled && n.offsetParent);
        const at = stops.indexOf(document.activeElement);
        const next = e.shiftKey ? (at <= 0 ? stops.length - 1 : at - 1) : (at + 1) % stops.length;
        e.preventDefault();
        stops[next].focus();
      }
      if (check) {
        cancelCheck = () => { cleanup(); resolve(false); };
        $("#lockCancelBtn").onclick = cancelCheck;
        window.addEventListener("keydown", checkKey, true);
      }
      bioBtn.onclick = async () => {
        errorEl.hidden = true;
        try { await verifyBiometric(state.privacy.credentialId); unlocked(); }
        catch (e) {
          // Backing out, or choosing the PIN, is a choice — the PIN is right there.
          if (e && e.cancelled) { if (hasPin) input.focus(); return; }
          showError(i18n.t("Couldn't verify — try again"));
        }
      };
      // Forgotten PIN / lost biometric: a reset that just removed the lock and
      // left the data sitting there would be a free bypass for anyone, so
      // resetting also wipes this device's local copy + connections. If
      // GitHub or a local file is connected, their actual contents are
      // untouched — reconnecting afterward in Settings restores everything.
      // If neither is connected, this device's data has no other copy and
      // the wipe is permanent.
      resetBtn.onclick = async () => {
        const recoverable = Storage.githubConnected || Storage.fileConnected;
        const msg = recoverable
          ? i18n.t("Reset app lock on this device? This clears the PIN/fingerprint and wipes this device's local copy of your data, and disconnects GitHub/the local file — their actual contents are untouched. You'll start from an empty log here; reconnect in Settings → Sync afterward to get your data back.")
          : i18n.t("Reset app lock on this device? This device isn't connected to GitHub or a backup file, so this will permanently delete all your data with no way to recover it.");
        if (!confirm(msg)) return;
        const typed = prompt(i18n.t('Type "reset" to confirm — this cannot be undone from this device.'));
        if ((typed || "").trim().toLowerCase() !== "reset") { toast(i18n.t("Reset cancelled")); return; }
        await Storage.forgetDevice();
        state.privacy = { ...DEFAULT_PRIVACY };
        savePrivacySettings();
        state.data = emptyData();
        cleanup();
        resolve();
        toast(recoverable ? i18n.t("Local data cleared — reconnect in Settings to restore it") : i18n.t("All data on this device permanently deleted"));
      };
      // Auto-prompt biometrics on open when available — the PIN form (if also
      // set up) stays visible underneath as a fallback if it's cancelled/fails.
      // Or not (0.262.0): the sheet is the OS's and takes the screen until
      // it's answered, so some would rather have the keypad and a button.
      if (hasBio && state.privacy.bioOnOpen !== false) bioBtn.onclick();
    });
  }

  // ---- re-lock, the privacy screen, the widgets (0.262.0) ----
  let lockShowing = false;
  let cancelCheck = null; // set while checkPin()'s keypad is up
  let hiddenAt = 0;
  // Put away for relockMinutes or longer, the app asks again on return.
  // Once unlocked it used to stay so until the OS killed it, which on a
  // phone can be days; the lock is for the phone that's left on a table.
  function relockIfDue() {
    const p = state.privacy;
    if (!p.enabled || !p.pinHash || lockShowing || !hiddenAt) return;
    const minutes = p.relockMinutes == null ? 5 : +p.relockMinutes;
    const away = Date.now() - hiddenAt;
    hiddenAt = 0;
    if (minutes < 0 || away < minutes * 60 * 1000) return;
    if (cancelCheck) cancelCheck(); // or its Cancel would be a way past the lock
    lockShowing = true;
    showLockScreen();
  }
  // Asks for the current PIN before Settings changes it, removes it or turns
  // the lock off: an app left unlocked would otherwise let anyone do that,
  // or lock its owner out with a PIN of their own. A fingerprint isn't taken
  // here, since a new PIN has to be one the old PIN's owner chose. Never over
  // the lock itself, whose keyboard can still reach Settings underneath.
  async function checkPin(why) {
    if (!state.privacy.pinHash) return true;
    if (lockShowing || cancelCheck) return false;
    const from = document.activeElement;
    const ok = await showLockScreen(why);
    if (!lockShowing && from && from.isConnected) from.focus({ preventScroll: true });
    return ok;
  }
  function wireRelock() {
    document.addEventListener("visibilitychange", () => {
      if (document.visibilityState === "hidden") { if (!hiddenAt) hiddenAt = Date.now(); return; }
      relockIfDue();
    });
  }
  // Blank the app's card in the app switcher, and on Android refuse
  // screenshots with it: the phones only, through the plugin. Off by
  // default, since it blocks the owner's own screenshots too.
  function applyPrivacyScreen() {
    const W = Platform.native && Platform.plugin("Widgets");
    if (!W || typeof W.setPrivacyScreen !== "function") return;
    Promise.resolve(W.setPrivacyScreen({ on: !!(state.privacy.enabled && state.privacy.privacyScreen) })).catch(() => {});
  }
  // Whether the widgets should carry notes and to-dos right now.
  const widgetsHidden = () => !!(state.privacy.enabled && state.privacy.pinHash && state.privacy.hideWidgets);

  // Show the version-conflict picker and resolve once the user chooses one.
  function pickVersion(candidates) {
    return new Promise((resolve) => {
      const list = $("#conflictList");
      list.innerHTML = "";
      for (const c of candidates) {
        const item = el("div", "conflict-item");
        const info = el("div", "conflict-info");
        info.appendChild(el("strong", null, c.label));
        const count = (c.data.entries || []).length;
        const when = c.data.exportedAt ? Dates.dateTime(c.data.exportedAt, { year: true }) : i18n.t("unknown time");
        info.appendChild(el("span", "muted", i18n.tn(count, "Saved {when} · {n} entry", "Saved {when} · {n} entries", { when })));
        item.appendChild(info);
        const btn = el("button", "btn btn-primary", i18n.t("Use this"));
        btn.type = "button";
        btn.onclick = () => { $("#conflictModal").hidden = true; resolve(c); };
        item.appendChild(btn);
        list.appendChild(item);
      }
      $("#conflictModal").hidden = false;
    });
  }

  // ---------- init ----------
  function withinUnlockGrace() {
    if (!state.privacy.graceMinutes || !state.privacy.lastUnlockAt) return false;
    return Date.now() - state.privacy.lastUnlockAt < state.privacy.graceMinutes * 60 * 1000;
  }

  async function init() {
    if (Platform.headless) return headlessRun();
    wire();
    // The setup link's token leaves the address bar before anything else
    // shows, lock screen included: it used to sit there for as long as the
    // PIN prompt was up.
    const savedSetup = Storage.takeSetupLink();
    if (state.privacy.enabled && !withinUnlockGrace()) { lockShowing = true; await showLockScreen(); }
    wireRelock();
    applyPrivacyScreen();
    setSyncing(i18n.t("Loading…"));

    // One-link device setup: open the app with #t=… (or legacy #setup=…) and
    // it connects, after asking. Without the question, any link someone got
    // you to open could point this device at their repo and have every save
    // land there (0.259.2).
    let setupMsg = null, setupErr = false;
    if (savedSetup) {
      const target = Storage.describeSetup(savedSetup);
      const current = Storage.githubConnected ? Storage.githubInfo : null;
      const ask = (current ? i18n.t('This link connects LifeLog on this device to the GitHub repo "{repo}", replacing the current connection to "{current}".', { repo: target, current: current.owner + "/" + current.repo })
          : i18n.t('This link connects LifeLog on this device to the GitHub repo "{repo}".', { repo: target })) +
          "\n\n" + i18n.t("Only continue if you made the link yourself, on another device of yours.");
      if (confirm(ask)) {
        try { await Storage.connectSetup(savedSetup, null); setupMsg = i18n.t("Connected to your GitHub sync"); }
        catch (e) { setupMsg = i18n.t("Setup link failed: {error}", { error: e.message || e }); setupErr = true; }
      } else {
        setupMsg = i18n.t("Setup link ignored"); setupErr = true;
      }
    }

    let savedUi = null;
    try { savedUi = JSON.parse(localStorage.getItem(UI_KEY)); } catch (e) {}
    applySavedUi(savedUi);
    // A fresh start opens on Home (0.306.0); a reload, or coming back to the
    // app, stays where you were. sessionStorage lives as long as the tab or
    // the app's WebView, so it is what tells the two apart.
    let landedHome = false;
    try {
      if (!sessionStorage.getItem(STARTED_KEY)) {
        sessionStorage.setItem(STARTED_KEY, "1");
        if (viewEnabled("home") && state.view !== "home") { state.view = "home"; landedHome = true; saveUiState(); }
      }
    } catch (e) { /* no sessionStorage: keep where you were */ }

    // Everything the first sight of the data needs, whichever path produced
    // it. Factored out because there are now two of those paths.
    const showData = () => {
      afterDataChange();
      lastPersistedSnapshot = structuredClone(state.data);
      if (savedUi?.scrollY && !landedHome) setTimeout(() => window.scrollTo(0, savedUi.scrollY), 0);
      noticeVersionSkew();
      refreshStorageStatus();
    };

    // Draw this device's own copy before anything is awaited, then reconcile
    // with GitHub and the local file behind it. Storage.load() opens
    // IndexedDB for the file handle and goes to the GitHub API with a retry
    // before it ever looks at the cache, and init() awaited all of that
    // before rendering a single row — so a synced phone on mobile data spent
    // the whole round-trip on a blank page, for entries that were already on
    // the device. Measured at 4x CPU throttle over 611 entries: 312ms to
    // first row with sync off, 770ms with GitHub answering in 400ms. See
    // NOTES.md's 0.164.0 entry and test/perf/sync-block.js.
    const cached = await Storage.loadCache();
    if (cached) {
      state.data = normalize(cached.data);
      showData();
      SettingsUI.startGoogleBackup(false);
      if (setupMsg) toast(setupMsg, setupErr);
      // Deliberately not awaited: that is the entire point of the split. The
      // promise is kept so persist() can wait on it — see the note there.
      firstReconcile = reconcileFromSources().finally(() => { firstReconcile = null; });
    } else {
      // A device that has never held a copy has nothing to draw, so here the
      // wait is the only honest thing to do.
      const result = await Storage.load();
      let source;
      if (result.conflict) {
        const chosen = await pickVersion(result.conflict);
        const resolved = await Storage.resolveConflict(chosen);
        state.data = normalize(resolved.data);
        source = resolved.source;
      } else {
        state.data = result.data ? normalize(result.data) : emptyData();
        source = result.source;
      }
      // Straight from the load, rather than inferred from which copy won it.
      // Those are different questions, and the old inference got both answers
      // wrong: a repo with no data file yet was reported as offline (GitHub
      // answered 404, so nothing of its own won), and a merge whose remote was
      // the local file — because GitHub had thrown — was reported as reached.
      const githubReached = Storage.githubReadOk;
      showData();
      if (setupMsg) toast(setupMsg, setupErr);
      else if (source === "seed") toast(i18n.tn(state.data.entries.length, "Loaded {n} entry from your sheet", "Loaded {n} entries from your sheet"));
      // "merged" can't happen here: a merge needs this device's own copy as
      // one of its two sides, and this branch is the case where there isn't
      // one. It belongs to reconcileFromSources now.
      else if (Storage.githubConnected && !githubReached) {
        toast(i18n.t("Offline — showing last saved copy; will sync when GitHub is reachable"), true);
      }
      await SettingsUI.startGoogleBackup(source === "empty" && !Storage.githubConnected);
    }

    // PWA app shortcuts (manifest.json's `shortcuts`, long-press the
    // home-screen icon): ?action=… opens the matching add modal straight
    // away, skipping the open-then-navigate step. Stripped from the URL
    // immediately so a refresh/back-nav doesn't reopen it.
    // A share from the phone's Share sheet to the installed web app
    // (manifest.json's share_target) arrives the same way, as ?title=,
    // ?text= and ?url=; share.js reads them.
    const params = new URLSearchParams(location.search);
    const action = params.get("action") || (["title", "text", "url"].some((k) => params.has(k)) ? "share" : "");
    if (action) {
      history.replaceState(null, "", location.pathname + location.hash);
      params.delete("action");
      runAction(action === "share" ? "share?" + params.toString() : action);
    }

    if (state.pendingSync) retrySync();
    schedulePoll();
    // December (or the first fortnight of January): offer the year's recap,
    // once per year per device. After the first render, so it opens over the
    // app rather than over a blank page, and never while a modal or the lock
    // screen already has the screen.
    if (!isAnyModalOpen()) setTimeout(() => { if (!isAnyModalOpen()) Recap.maybeOfferRecap(); }, 700);
    // Then, once a day, what came out today. After the recap's chance: if it
    // took the screen, this waits for tomorrow rather than stacking on it.
    if (!isAnyModalOpen()) setTimeout(() => { if (!isAnyModalOpen()) Backlog.maybeShowOutToday(); }, 1200);
    // Every connection's own check (connections.js), fire-and-forget so none
    // blocks startup: Steam's wishlist, AniList, Stremio and Hardcover when
    // they're due, and Waypage, Health Connect and Trello every few minutes
    // while open.
    Connections.opened();
    Sync.maybeAutoRefreshReleases(); // same — keeps upcoming release dates current in the background
    Sync.maybeCheckPriceAlerts(); // same — the Steam games with a price target (0.276.0)
    Invest.checkTargets(); // same — the watched tickers with a target
    Sync.maybeFillGameTimes(); // same — How Long to Beat times for Steam games (0.282.0)

    if (Platform.native) {
      // The app's files are already on the device; a worker would only be a
      // second cache of them, and its "new version" isn't the app's.
      wireUnreleasedSwitch();
      checkForNewerApp();
      if (window.LifeLogAlerts) window.LifeLogAlerts.start({
        changed: () => Widgets.changed(),
        fmt: {
          money: (n) => Finance.amountText({ amount: n }),
          day: (d) => Dates.day(d, { weekday: true, year: false }),
        },
      });
      Widgets.start({ state, Platform, persist, afterDataChange, toast, runAction, quickActions, spend: widgetSpend, hidden: widgetsHidden, investOn: () => modeEnabled("finance", "invest") });
      Widgets.assertBackground();
      if (window.LifeLogReminders) window.LifeLogReminders.start({ $, el, Platform, toast, changed: Widgets.changed, render });
      if (window.LifeLogPayments) window.LifeLogPayments.start({ $, Platform, toast });
      wireBackButton();
      wirePullToRefresh();
      wireScrollThumb();
    } else if (Platform.desktop) {
      // The Windows and Linux app: its files are in the bundle like the
      // phones', so no worker, and a new version is a release to install.
      // Reminders and heads-ups are rung by src/desktop.js while it runs.
      wireUnreleasedSwitch();
      checkForNewerApp();
      if (window.LifeLogAlerts) window.LifeLogAlerts.start({
        changed: () => {},
        fmt: {
          money: (n) => Finance.amountText({ amount: n }),
          day: (d) => Dates.day(d, { weekday: true, year: false }),
        },
      });
      if (window.LifeLogReminders) window.LifeLogReminders.start({ $, el, Platform, toast, changed: () => {}, render });
      if (window.LifeLogDesktop) window.LifeLogDesktop.start({ state, runAction, hidden: widgetsHidden, refresh: pollForUpdates });
      if (window.LifeLogPin) window.LifeLogPin.restore();
    } else if ("serviceWorker" in navigator) {
      navigator.serviceWorker.register("sw.js").then(watchForUpdate).catch(() => {});
    }
    if (Platform.windowsBrowser) setTimeout(offerWindowsApp, 4000);
  }

  // The web app on a Windows PC offers the Windows app once, in the update
  // bar: Download or close, and either way it doesn't come back on this
  // browser. Settings → About keeps a row for it after that.
  const WINDOWS_OFFER_KEY = "lifelog-windows-offer-v1";
  function offerWindowsApp() {
    try { if (localStorage.getItem(WINDOWS_OFFER_KEY)) return; } catch (e) { return; }
    if (!$("#updateBar").hidden || isAnyModalOpen()) return;
    const done = () => { try { localStorage.setItem(WINDOWS_OFFER_KEY, "1"); } catch (e) { /* asks again next launch */ } };
    $("#updateBarText").textContent = i18n.t("LifeLog has a Windows app");
    const btn = $("#updateReloadBtn");
    btn.textContent = i18n.t("Download");
    btn.onclick = () => { done(); $("#updateBar").hidden = true; location.href = Platform.windowsAppUrl; };
    const close = $("#updateCloseBtn");
    close.hidden = false;
    close.onclick = () => { done(); $("#updateBar").hidden = true; };
    $("#updateBar").hidden = false;
  }

  // ---------- the background refresh (0.279.0) ----------
  // The app run with no screen, by Android's periodic job (headless.js,
  // HeadlessRefresh.java): what the app does on its own when opened, and
  // nothing that would need a person. Pull from GitHub and merge, send a
  // save that was waiting, re-check the release dates that are due and the
  // Steam prices with a target, then hand the widgets and the phone's alerts
  // a fresh snapshot. The lock, the setup link, the imports with their
  // review sheets, the recap and the update check all stay with the app.
  // done(changed) tells Java whether this device's copy or the phone's alert
  // choices moved, so an app left paused is reloaded on return rather than
  // merging from a sync base this run has already moved.
  async function headlessRun() {
    const H = window.LifeLogHeadless;
    const finish = (changed, note) => { try { H.done(!!changed, String(note || "")); } catch (e) { /* the WebView is already gone */ } };
    const alertsKey = window.LifeLogAlerts ? window.LifeLogAlerts.KEY : "";
    try {
      wire();
      const cached = await Storage.loadCache();
      if (!cached) return finish(false, "no copy on this device");
      state.data = normalize(cached.data);
      const before = JSON.stringify(state.data);
      const alertsBefore = alertsKey ? localStorage.getItem(alertsKey) : "";
      const pointBefore = JSON.stringify(Storage.syncPoint().sha || null);
      afterDataChange();
      lastPersistedSnapshot = structuredClone(state.data);
      if (window.LifeLogAlerts) window.LifeLogAlerts.start({
        changed: () => Widgets.changed(),
        fmt: {
          money: (n) => Finance.amountText({ amount: n }),
          day: (d) => Dates.day(d, { weekday: true, year: false }),
        },
      });
      const ctx = { state, Platform, persist, afterDataChange, toast, runAction, quickActions, spend: widgetSpend, hidden: widgetsHidden, investOn: () => modeEnabled("finance", "invest") };
      await reconcileFromSources();
      await retrySync();
      await Sync.maybeAutoRefreshReleases();
      await Sync.maybeCheckPriceAlerts();
      await Invest.checkTargets();
      await Health.backgroundRead();
      if (savePending()) await flushSave();
      await Widgets.pushNow(ctx);
      const changed = before !== JSON.stringify(state.data)
        || alertsBefore !== (alertsKey ? localStorage.getItem(alertsKey) : "")
        || pointBefore !== JSON.stringify(Storage.syncPoint().sha || null);
      finish(changed, "");
    } catch (e) {
      finish(false, "failed: " + ((e && e.message) || e));
    }
  }

  // ---------- the Android app ----------
  // A newer build is a newer APK on the repo's Releases page, tagged
  // app-v<APP_VERSION> by .github/workflows/android.yml. Asked once per launch:
  // unauthenticated, because the Releases of the repo that built this app are
  // public, and the token this device holds is for the data repo, not this
  // one. The same bar the browser uses, saying the one thing that differs.
  const isNewerVersion = (a, b) => a !== b && window.LifeLogMerge.maxVersion(a, b) === a;

  async function checkForNewerApp() {
    const build = await Platform.ready;
    if (!build || !build.repo) return;
    Platform.clearOldUpdates(APP_VERSION, isNewerVersion);
    try {
      // keel's releases.js: a newer release (releases/latest skips
      // pre-releases), or on Settings → About → Unreleased builds the newest
      // build of main, from the site's unreleased/ (Android and Windows).
      const kind = Platform.android ? "android" : Platform.windows ? "windows" : null;
      const got = await window.LifeLogTestBuilds.releases.check({ version: APP_VERSION, sha: build.sha, at: build.builtAt }, kind);
      if (!got) return;
      const unreleased = got.channel === "unreleased" ? got : null;
      if ((unreleased ? unreleased.sha : got.version) === offeredUpdate) return;
      offerUpdate(got.version, unreleased);
    } catch (e) { /* offline — ask again next launch */ }
  }

  // Settings → About → Unreleased builds (2026-11-18): the channel, on the
  // Android and Windows apps only (iPhone builds aren't made per merge, and
  // the web copy is main already). Off goes back to releases; a bar already
  // offering an unreleased build goes away.
  function wireUnreleasedSwitch() {
    const row = $("#unreleasedRow"), sw = $("#unreleasedSwitch");
    if (!row || !sw) return;
    const R = window.LifeLogTestBuilds.releases;
    row.hidden = !(Platform.android || Platform.windows);
    sw.checked = R.channel() === "unreleased";
    sw.onchange = () => {
      R.setChannel(sw.checked ? "unreleased" : "release");
      if (!sw.checked && /^[0-9a-f]{40}$/.test(offeredUpdate)) { $("#updateBar").hidden = true; offeredUpdate = ""; }
      checkForNewerApp();
    };
  }

  // The update bar, as an updater. "Update" downloads the new APK inside the
  // app with its progress on the bar, then opens Android's installer; if the
  // installer is dismissed, "Install" reopens it without downloading again.
  // An app older than 0.179.0 has no plugins for this, and for that one step
  // the bar still sends you to the download in the phone's browser.
  // An unreleased build (2026-11-18) has main's commit instead of a new
  // version: the bar names it by that, and its APK comes from the site.
  function offerUpdate(version, unreleased) {
    const key = unreleased ? unreleased.sha : version;
    const short = unreleased ? unreleased.sha.slice(0, 7) : "";
    const isOut = () => (unreleased ? i18n.t("Unreleased build {sha} is ready", { sha: short }) : i18n.t("LifeLog {version} is out", { version }));
    offeredUpdate = key;
    const close = $("#updateCloseBtn");
    close.hidden = false;
    close.onclick = () => {
      try { localStorage.setItem(DISMISSED_KEY, key); } catch (e) { /* hidden until the next launch */ }
      $("#updateBar").hidden = true;
    };
    const text = $("#updateBarText");
    const btn = $("#updateReloadBtn");
    let apk = null;
    const say = (msg, label, busy) => {
      text.textContent = msg;
      btn.textContent = label;
      btn.disabled = !!busy;
    };
    const install = async () => {
      say(i18n.t("Opening the installer…"), i18n.t("Install"), true);
      try {
        await Platform.openInstaller(apk);
        say(unreleased ? i18n.t("Unreleased build {sha} is ready to install", { sha: short }) : i18n.t("LifeLog {version} is ready to install", { version }), i18n.t("Install"));
      } catch (e) {
        say(i18n.t("Couldn't open the installer"), i18n.t("Try again"));
      }
    };
    btn.onclick = async () => {
      if (apk) return install();
      say(unreleased ? i18n.t("Downloading build {sha}…", { sha: short }) : i18n.t("Downloading LifeLog {version}…", { version }), "0%", true);
      try {
        apk = unreleased
          ? await Platform.downloadUpdate("unreleased-" + short, (f) => { btn.textContent = Math.round(f * 100) + "%"; }, null, unreleased.url)
          : await Platform.downloadUpdate(version, (f) => { btn.textContent = Math.round(f * 100) + "%"; });
      } catch (e) {
        say(i18n.t("The download didn't finish"), i18n.t("Retry"));
        return;
      }
      if (!apk) {
        // An older shell: no in-app downloader, so the browser it is.
        say(isOut(), i18n.t("Download"));
        Platform.openOutside(unreleased ? unreleased.url : Platform.apkUrl());
        return;
      }
      install();
    };
    // On a computer, the app updates itself and restarts, when the release
    // has its signed files; otherwise the release page has the download (a
    // .deb is always updated that way).
    // An unreleased Windows build (2026-11-24) swaps in its LifeLog.exe and
    // restarts, like a release. A site without its signed exe yet, or a copy
    // that can't update itself, gets the zip in the browser instead.
    if (Platform.desktop && unreleased) {
      let zipOnly = false;
      const openZip = () => Platform.openOutside(unreleased.url);
      btn.onclick = async () => {
        if (zipOnly) return openZip();
        say(i18n.t("Downloading build {sha}…", { sha: short }), "0%", true);
        try {
          if (await window.LifeLogDesktop.installUnreleased((f) => { btn.textContent = Math.round(f * 100) + "%"; })) return;
          zipOnly = true;
          say(isOut(), i18n.t("Download"));
          openZip();
        } catch (e) {
          zipOnly = true;
          say(window.LifeLogDesktop.readOnly(e) ? i18n.t("LifeLog's folder is read-only, so it can't update itself") : i18n.t("The update didn't finish"), i18n.t("Download"));
        }
      };
      say(isOut(), i18n.t("Update"));
      showUpdateBar(key);
      return;
    }
    if (Platform.desktop) {
      // Asked once. When the updater has nothing (no latest.json on the
      // release), the bar turns into a plain link to the release page and
      // stays one, instead of asking again and showing a download that never
      // happens.
      let pageOnly = false;
      const openPage = () => Platform.openOutside(Platform.releasesUrl());
      btn.onclick = async () => {
        if (pageOnly) return openPage();
        say(i18n.t("Checking…"), "…", true);
        const found = await window.LifeLogDesktop.findUpdate();
        if (!found) {
          pageOnly = true;
          say(i18n.t("LifeLog {version} is out", { version }), i18n.t("Open page"));
          openPage();
          return;
        }
        say(i18n.t("Downloading LifeLog {version}…", { version }), "0%", true);
        try {
          const done = await window.LifeLogDesktop.installUpdate((f) => { btn.textContent = Math.round(f * 100) + "%"; }, found);
          if (!done) { pageOnly = true; say(i18n.t("LifeLog {version} is out", { version }), i18n.t("Open page")); }
        } catch (e) {
          // The portable app in a folder it can't write to (Program Files).
          if (window.LifeLogDesktop.readOnly(e)) {
            pageOnly = true;
            say(i18n.t("LifeLog's folder is read-only, so it can't update itself"), i18n.t("Open page"));
            return;
          }
          say(i18n.t("The update didn't finish"), i18n.t("Retry"));
        }
      };
      say(i18n.t("LifeLog {version} is out", { version }), i18n.t("Update"));
      showUpdateBar(version);
      return;
    }
    // iOS installs nothing an app hands it: a sideloaded build is updated
    // from AltStore or SideStore, so the bar points at the release instead.
    if (Platform.ios) {
      btn.onclick = () => Platform.openOutside(Platform.releasesUrl());
      say(i18n.t("LifeLog {version} is out", { version }), i18n.t("Get it"));
      showUpdateBar(version);
      return;
    }
    say(isOut(), i18n.t("Update"));
    showUpdateBar(key);
  }

  // The bar can be closed for one version (a bar you can't dismiss sat on the
  // Windows app when the updater had nothing to install). A newer version
  // shows it again. Kept on this device only.
  const DISMISSED_KEY = "lifelog-update-dismissed-v1";
  const dismissedUpdate = () => { try { return localStorage.getItem(DISMISSED_KEY) || ""; } catch (e) { return ""; } };
  function showUpdateBar(version) {
    if (dismissedUpdate() === version) return;
    $("#updateBar").hidden = false;
  }

  // Pull down from the top to sync. In a browser that gesture belongs to
  // Chrome, which reloads the page, and the boot that follows is what pulls
  // from GitHub. The app's WebView has no such gesture — and a reload would
  // be the wrong thing to copy, since the app's files are already here. So it
  // syncs: the same poll the interval runs, reported rather than silent.
  //
  // It looks the way Chrome's and Brave's do. The page comes down with the
  // finger against a rubber-band resistance, and in the gap it opens there's
  // an arrow drawn on the background — no bubble — that comes down with it
  // and winds up as you pull. Let go past the mark and the page settles a
  // little way down while the arrow spins in place for as long as the sync
  // takes, then both go back up together, so you can see it working. Let go
  // short and it all just springs back.
  //
  // One value drives all of it: `--pull` on <html>, a registered custom
  // property (see styles.css) so it animates. The page and the arrow both
  // read it, so they can't come apart on the way down or back up.
  //
  // Only from the very top, only on a drag that is mostly downward (a
  // sideways one belongs to the mode swipe), and never over a sheet, the
  // add menu or the Recap. `html.native` turns off the WebView's own
  // overscroll so the two don't fight over the same finger.
  const PULL_ARM = 60, PULL_REACH = 180, PULL_HOLD = 52, PULL_SETTLE_MS = 300, PULL_MIN_SPIN_MS = 700;
  // How far the page moves for a finger that has moved dy: easy at first,
  // then harder and harder, never past PULL_REACH.
  const pullDistance = (dy) => (1 - 1 / (Math.max(0, dy) * 0.55 / PULL_REACH + 1)) * PULL_REACH;

  // The app's page scrollbar. WidgetsPlugin turns off the WebView's own,
  // which Android draws over the header and the tab bar; this one stays in
  // the band between them (--topbar-h / --bottombar-h) and, like Android's,
  // shows only while the page moves.
  function wireScrollThumb() {
    const thumb = el("div", "page-thumb");
    document.body.appendChild(thumb);
    let hideTimer;
    const place = () => {
      const root = document.documentElement, css = getComputedStyle(root);
      const top = parseFloat(css.getPropertyValue("--topbar-h")) || 0;
      const bottom = parseFloat(css.getPropertyValue("--bottombar-h")) || 0;
      const view = innerHeight, range = root.scrollHeight - view;
      if (range <= 0) return false;
      const track = view - top - bottom;
      const h = Math.max(32, track * view / root.scrollHeight);
      const y = top + (track - h) * Math.min(1, Math.max(0, scrollY / range));
      thumb.style.height = h + "px";
      thumb.style.transform = "translateY(" + y + "px)";
      return true;
    };
    window.addEventListener("scroll", () => {
      if (!place()) return;
      thumb.classList.add("is-on");
      clearTimeout(hideTimer);
      hideTimer = setTimeout(() => thumb.classList.remove("is-on"), 800);
    }, { passive: true });
  }

  function wirePullToRefresh() {
    const root = document.documentElement;
    root.classList.add("native");
    let start = null, pulling = false, busy = false, dist = 0;
    const atTop = () => (document.scrollingElement || root).scrollTop <= 0;
    const blocked = () => busy || modeTurning || isAnyModalOpen() || !$("#addMenu").hidden || !$("#recapScreen").hidden;
    const set = (y) => {
      root.style.setProperty("--pull", y + "px");
      root.style.setProperty("--pull-progress", String(Math.min(1, y / PULL_ARM)));
      root.style.setProperty("--pull-turn", Math.round(y * 2.4) + "deg");
    };
    const move = (y) => {
      root.classList.remove("pull-settling");
      root.classList.add("pulling");
      root.classList.toggle("pull-armed", y >= PULL_ARM);
      set(y);
    };
    // Animate --pull to `y`; resolves when it has arrived.
    const settle = (y) => new Promise((resolve) => {
      root.classList.add("pull-settling");
      root.style.setProperty("--pull", y + "px");
      setTimeout(resolve, PULL_SETTLE_MS + 20);
    });
    const home = async () => {
      root.classList.remove("pull-armed");
      await settle(0);
      root.classList.remove("pulling", "pull-settling", "pull-busy", "pull-armed");
      for (const v of ["--pull", "--pull-progress", "--pull-turn"]) root.style.removeProperty(v);
    };
    document.addEventListener("touchstart", (e) => {
      start = null;
      if (e.touches.length !== 1 || blocked() || !atTop()) return;
      if (e.target.closest && e.target.closest(".no-swipe")) return;
      start = { x: e.touches[0].clientX, y: e.touches[0].clientY };
      pulling = false;
      dist = 0;
    }, { passive: true });
    document.addEventListener("touchmove", (e) => {
      if (!start) return;
      const dx = e.touches[0].clientX - start.x, dy = e.touches[0].clientY - start.y;
      if (!pulling) {
        if (Math.abs(dx) < 8 && Math.abs(dy) < 8) return;
        if (dy <= 0 || Math.abs(dx) * 1.5 > dy || !atTop()) { start = null; return; }
        pulling = true;
      }
      dist = pullDistance(dy);
      move(dist);
    }, { passive: true });
    document.addEventListener("touchend", async () => {
      if (!start || !pulling) { start = null; return; }
      start = null;
      pulling = false;
      if (dist < PULL_ARM) { home(); return; }
      busy = true;
      root.classList.add("pull-busy");
      setSyncing(i18n.t("Syncing…"));
      settle(PULL_HOLD);
      try {
        // A floor on the spin, so a quick "Up to date" still reads as the
        // app having checked rather than as the page bouncing.
        await Promise.all([refreshNow(), new Promise((r) => setTimeout(r, PULL_MIN_SPIN_MS))]);
      } finally {
        refreshStorageStatus();
        await home();
        busy = false;
      }
    });
    document.addEventListener("touchcancel", () => { start = null; pulling = false; if (!busy) home(); });
  }

  // A pull asks two things at once: whether the other device saved
  // anything, and whether there's a newer version of the app. The second
  // doesn't need GitHub sync connected — it's the app's own Releases page —
  // and when it finds one, the update bar says so, as it does at launch.
  async function refreshNow() {
    const newerApp = checkForNewerApp();
    // Trello boards too, quietly (Daniel, 2026-11-22).
    if (Trello.check) Trello.check();
    if (!Storage.githubConnected) {
      await newerApp;
      toast(i18n.t("This device isn't syncing with GitHub — connect it in Settings"), true);
      return;
    }
    const [r] = await Promise.all([pollForUpdates(), newerApp]);
    if (r.outcome === "unchanged") toast(i18n.t("Up to date"));
    else if (r.outcome === "saved") toast(i18n.t("Your changes are saved to GitHub"));
    else if (r.outcome === "busy") toast(i18n.t("Already syncing"));
    else if (r.outcome === "failed") {
      const p = r.problem;
      toast(!p || p.kind === "offline"
        ? i18n.t("You're offline — changes are kept here and will sync when you're back")
        : (p.detail ? i18n.t("Couldn't sync — {why}", { why: p.detail }) : i18n.t("Couldn't sync")), true);
      refreshStorageStatus();
    }
    // "merged" has already said what it merged.
  }

  // Android's back gesture. Left alone it leaves the app from anywhere, which
  // is not what back means with a sheet open: there it closes the sheet, the
  // way Escape does on a keyboard — so it *is* Escape, and every close path
  // Escape already knows about comes with it. With nothing open it puts the
  // app away rather than killing it, the way back does on a home screen.
  function wireBackButton() {
    const App = Platform.plugin("App");
    if (!App) return;
    App.addListener("backButton", (ev) => {
      const somethingOpen = isAnyModalOpen() || !$("#addMenu").hidden || !$("#recapScreen").hidden;
      if (somethingOpen) document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
      // Outside links open in the phone's browser, so the app's own page should
      // never have anywhere to go back to — but if something ever does
      // navigate it, back returns from there rather than leaving the app.
      else if (ev && ev.canGoBack) history.back();
      else App.minimizeApp();
    });
  }

  // The service worker serves this app's own files from cache first and
  // refreshes them in the background (see sw.js), which is what makes a
  // repeat launch instant — and also what used to make a new build arrive on
  // some later launch nobody could predict. A phone that never gets swiped
  // out of the app switcher could sit on months-old code, which is how one
  // ended up quietly stripping fields it didn't know about from newer data.
  //
  // A worker reaching `installed` while another already controls this page is
  // an update rather than a first install — that's the moment the new build
  // is downloaded and one reload away, and the only moment worth saying so.
  // Nothing here reloads on its own: an unsaved modal or a half-typed entry
  // is worth more than getting the new version thirty seconds sooner.
  function watchForUpdate(reg) {
    if (!reg) return;
    reg.addEventListener("updatefound", () => {
      const incoming = reg.installing;
      if (!incoming) return;
      incoming.addEventListener("statechange", () => {
        if (incoming.state === "installed" && navigator.serviceWorker.controller) {
          // Closing it waits for the next build: this one is already active,
          // so the next launch picks it up anyway.
          // The bar may have been offering the Windows app; it says this now.
          $("#updateBarText").textContent = i18n.t("New version ready");
          const btn = $("#updateReloadBtn");
          btn.textContent = i18n.t("Reload");
          btn.onclick = () => location.reload();
          const close = $("#updateCloseBtn");
          close.hidden = false;
          close.onclick = () => { $("#updateBar").hidden = true; };
          $("#updateBar").hidden = false;
        }
      });
    });
  }

  // Hand each extracted module the shared app plumbing it renders/saves
  // through. Must run before init() — normalize() and the views call into
  // Finance, and wire() calls into SettingsUI. IO and Sync go first since
  // Sync's Steam/AniList flows call back into IO's
  // buildImportItems/reviewAndImport, and both need the cross-module
  // sanitizers/cover setters the other view modules expose.
  IO.init({
    state, $, el, uid, toast, persist, afterDataChange, ensureCategories, ensureSubcategories, ensureProjects,
    CATEGORY_PALETTE, MONTHS, MONTHS_SHORT, colorOf,
    financeColorOf: Finance.financeColorOf, formatMoney: Finance.formatMoney,
    financeKey: Finance.financeKey, recurringKey: Finance.recurringKey,
    sanitizeFinanceEntry: Finance.sanitizeFinanceEntry, sanitizeRecurring: Finance.sanitizeRecurring,
    sanitizeProject: Finance.sanitizeProject,
    sanitizeEntry: Journal.sanitizeEntry, sanitizeBacklog: Backlog.sanitizeBacklog,
    sanitizeNote: Notes.sanitizeNote, sanitizeTodo: Notes.sanitizeTodo, sanitizeHabit: Habits.sanitizeHabit,
    sanitizeBoard: Boards.sanitizeBoard, addBoards: Boards.addBoards, boardsForExport: Boards.boardsForExport, boardsNow: Boards.boardsNow, deleteBoards: Boards.deleteBoards,
    isOverridden,
  });
  Sync.init({
    state, $, toast, persist, render, afterDataChange, DEFAULT_SETTINGS, isOverridden,
    buildImportItems: IO.buildImportItems, importItemIncomplete: IO.importItemIncomplete,
    reviewAndImport: IO.reviewAndImport,
    setBacklogCover: Backlog.setBacklogCover, setEntryCover: Journal.setEntryCover,
    whenSynced: async () => { if (firstReconcile) { try { await firstReconcile; } catch (e) { /* its own problem */ } } },
  });
  // A tab's label as the bar has it: its own text, not the mode dots or
  // search badge drawn into it.
  // Its data-t span, beside the icon (a function, so fitTopbar can use it before this line runs).
  function tabText(t) { return ((t.querySelector("[data-t]") || t).textContent || "").trim(); }
  const tabLabel = (v) => {
    const t = document.querySelector('#viewTabs .tab[data-view="' + v + '"]');
    return t ? tabText(t) : v;
  };
  SettingsUI.init({
    // The tab/mode list Settings draws its switches from, asked for each time
    // so it follows the current order, and built here so VIEW_MODES stays the
    // one place that knows what a view's modes are: [view, label, modes in
    // order, the mode it opens on].
    viewToggles: () => orderedViews().map((v) => [
      v,
      tabLabel(v) || v,
      VIEW_MODES[v] ? orderedModes(VIEW_MODES[v]).map(([id, label]) => [id, label]) : [],
      VIEW_MODES[v] ? landingMode(VIEW_MODES[v]) : null,
    ]),
    settleDisabled,
    state, $, el, toast, persist, render, normalize, afterDataChange,
    setSyncing, refreshStorageStatus, schedulePoll, versionBehind, APP_VERSION,
    saveVisualSettings, savePrivacySettings, attachSwipe,
    applyMonthLayout, applyFont, applyTheme, applyForceLayout, applyMotion,
    prefersReducedMotion, biometricState, pinLock, checkPin, registerBiometric,
    applyPrivacyScreen, widgetsChanged: () => Widgets.changed(),
    isMobileLayout, switchToView,
    updateSteamRetryUnresolvedButton: Sync.updateSteamRetryUnresolvedButton,
    updateSteamBackfillRawgButton: Sync.updateSteamBackfillRawgButton,
    syncSteamWishlist: Sync.syncSteamWishlist,
    syncSteamOwned: Sync.syncSteamOwned,
    retryUnresolvedSteamTitles: Sync.retryUnresolvedSteamTitles,
    backfillRawgForSteamGames: Sync.backfillRawgForSteamGames,
    syncAniListPlanning: Sync.syncAniListPlanning,
    refreshUpcomingReleases: Sync.refreshUpcomingReleases,
    updateRefreshReleasesButton: Sync.updateRefreshReleasesButton,
    DEFAULT_SETTINGS,
  });
  Journal.init({
    state, $, el, uid, activatable, toast, persist, render, renderLazySections, groupBy, countBy, colorOf,
    emptyCoverEl, placeCatChip, coverEl, setSheetCover, monthCardHeader, bulkActionBar, bulkCheckbox, toggleBulkItem,
    attachLongPressSelect, animatedNumberText, barRow, sortSelect,
    startBulkRun, markBulkItem, finishBulkRun, bulkStopping,
    fillCategorySelect, wireCategorySelect, resolvePendingCatSelect,
    rebuildColorMap, buildYearFilter, buildCatFilter, renderMediaLinks,
    isOverridden, sanitizeOverrides, keepUnknown, initOverrideFields, refreshOverrideFields, wireOverrideFields,
    pushOverrideValues, readOverrideChecks, seedGameInfo, paintGameInfo, saveGameInfo,
    applySteamAppId: Sync.applySteamAppId, backfillUpdatedAt, MONTHS, MONTHS_SHORT, MEDIA_SOURCE_LABELS,
    DEFAULT_SETTINGS, jumpToTimelineMonth, modeEnabled, closeSheetMenus,
  });
  Habits.init({
    state, $, el, uid, toast, persist, render, emptyState,
    backfillUpdatedAt, keepUnknown, CATEGORY_PALETTE,
  });
  Recap.init({ state, $, el, toast, MONTHS, prefersReducedMotion });
  Boards.init({ state, $, el, uid, toast, emptyState, render, Storage, download: IO.download, bulkCheckbox, toggleBulkItem, attachLongPressSelect });
  Invest.init({ state, $, el, uid, toast, emptyState, render, Storage, updateFilterbarVisibility, openSettings: (page) => SettingsUI.openSettings(page),
    openInvest: () => { VIEW_MODES.finance.set("invest"); if (state.view !== "finance") switchToView("finance"); else commitModeChange(); } });
  Home.init({ state, $, el, toast, persist, render, saveVisualSettings, switchToView, modeEnabled, viewEnabled, isMobileLayout, coverEl, emptyCoverEl, todayStr: () => Finance.localDateStr(new Date()) });
  if (window.LifeLogPin) window.LifeLogPin.init({ state, el, ico, toast, uid, persist, afterDataChange, render, viewEnabled, todayStr: () => Finance.localDateStr(new Date()) });
  Waypage.init({ state, $, el, toast, persist, afterDataChange, render,
    whenSynced: async () => { if (firstReconcile) { try { await firstReconcile; } catch (e) { /* its own problem */ } } } });
  Health.init({ state, $, el, toast, persist, afterDataChange, render, Platform,
    whenSynced: async () => { if (firstReconcile) { try { await firstReconcile; } catch (e) { /* its own problem */ } } } });
  Trello.init({ state, $, el, toast, persist, afterDataChange, render,
    whenSynced: async () => { if (firstReconcile) { try { await firstReconcile; } catch (e) { /* its own problem */ } } } });
  Share.start({ Backlog, Notes, toast, viewEnabled, modeEnabled });
  Stremio.start({
    state, toast, persist, DEFAULT_SETTINGS, buildImportItems: IO.buildImportItems, reviewAndImport: IO.reviewAndImport, importStraight: IO.importStraight,
    whenSynced: async () => { if (firstReconcile) { try { await firstReconcile; } catch (e) { /* its own problem */ } } },
  });
  Connections.start({ state, el, toast, persist, DEFAULT_SETTINGS, reviewAndImport: IO.reviewAndImport, importStraight: IO.importStraight });
  Hardcover.start({
    state, toast, persist, afterDataChange, render, DEFAULT_SETTINGS, buildImportItems: IO.buildImportItems, reviewAndImport: IO.reviewAndImport,
    whenSynced: async () => { if (firstReconcile) { try { await firstReconcile; } catch (e) { /* its own problem */ } } },
  });
  Letterboxd.start({ unzip: (b) => window.LifeLogDocImport.unzip(b), parseCsv: IO.parseCsv, buildImportItems: IO.buildImportItems, reviewAndImport: IO.reviewAndImport });
  Search.start({
    state, ico, render, viewEnabled, modeEnabled, coverEl, emptyCoverEl,
    Notes, Habits, Journal, Backlog, Finance, Settings: SettingsUI,
    goTo: (view) => { if (view !== state.view && viewEnabled(view)) switchToView(view); },
    viewLabel: (view) => { const t = document.querySelector('.tab[data-view="' + view + '"]'); return t ? t.textContent.trim() : view; },
  });

  Notes.init({
    state, $, el, uid, toast, persist, render, renderLazySections, groupBy,
    monthCardHeader, emptyState, buildCatFilter,
    bulkActionBar, bulkCheckbox, toggleBulkItem, attachLongPressSelect,
    openEntryModal: Journal.openEntryModal,
    backfillUpdatedAt, keepUnknown, MONTHS, DEFAULT_SETTINGS, CATEGORY_PALETTE, sortSelect, attachSwipe,
  });
  Tasks.init({ state, $, el, uid, toast, persist, render, modeEnabled });

  Backlog.init({
    state, $, el, uid, toast, persist, render, renderLazySections, groupBy, colorOf,
    MEDIA_SOURCE_LABELS, saveVisualSettings,
    emptyState, emptyCoverEl, placeCatChip, coverEl, setSheetCover, bulkActionBar, bulkCheckbox, toggleBulkItem,
    toggleBulkCategoryAll, attachLongPressSelect, sortSelect,
    startBulkRun, markBulkItem, finishBulkRun, bulkStopping,
    openEntryModal: Journal.openEntryModal,
    fillCategorySelect, wireCategorySelect,
    titleSuggestions: Journal.titleSuggestions,
    backlogSuggestions: Journal.backlogSuggestions,
    makeMediaAcItem: Journal.makeMediaAcItem,
    fetchMediaMatch: Journal.fetchMediaMatch,
    renderStreamedSuggestions: Journal.renderStreamedSuggestions,
    scheduleMediaSearch: Journal.scheduleMediaSearch,
    pickDetails: Journal.pickDetails,
    updateSyncBtnVisibility: Journal.updateSyncBtnVisibility,
    showSyncStatus: Journal.showSyncStatus,
    categoryShows: Journal.categoryShows, authorOf: Journal.authorOf, titleWithAuthor: Journal.titleWithAuthor,
    setAuthorField: Journal.setAuthorField, fillAuthor: Journal.fillAuthor, clearSyncedAuthor: Journal.clearSyncedAuthor,
    pinnedAuthor: Journal.pinnedAuthor, saveAuthor: Journal.saveAuthor, wireAuthorField: Journal.wireAuthorField,
    renderMediaLinks, isOverridden, sanitizeOverrides, keepUnknown,
    initOverrideFields, refreshOverrideFields, wireOverrideFields, pushOverrideValues, readOverrideChecks, seedGameInfo, paintGameInfo, saveGameInfo,
    sanitizeGameInfo: Journal.sanitizeGameInfo, loadBacklogPrices: Sync.loadBacklogPrices, applySteamAppId: Sync.applySteamAppId,
    backlogPriceOf: Sync.backlogPriceOf, priceEpoch: Sync.priceEpoch,
    backfillUpdatedAt, MONTHS_SHORT, DEFAULT_SETTINGS, DEFAULT_VISUAL, closeSheetMenus,
  });
  Wheel.init({ $, prefersReducedMotion });
  Finance.init({
    state, $, el, uid, groupBy, countBy, toast, persist, render, renderLazySections,
    buildYearFilter, buildCatFilter, buildProjectFilter, monthCardHeader, emptyState,
    bulkActionBar, bulkCheckbox, toggleBulkItem, attachLongPressSelect,
    animatedNumberText, barRow, fillSelect, sortSelect, fillCategorySelect, wireCategorySelect,
    resolvePendingCatSelect, keepUnknown, download: IO.download, csvEsc: IO.csvEsc, parseCsv: IO.parseCsv,
    buildImportItems: IO.buildImportItems, reviewAndImport: IO.reviewAndImport, openImportPicker: IO.openImportPicker,
    backfillUpdatedAt, MONTHS, DEFAULT_SETTINGS,
  });

  // Test-support export (mirrors every other module's window.LifeLogXxx
  // pattern) — lets test/app.test.js exercise normalize()'s migrations and
  // its small pure helpers directly via require(), without needing this
  // whole file's real bootstrap (Storage.load, wire()'s DOM wiring, etc).
  window.LifeLogApp = {
    normalize, sanitizeAccomplishment, backfillUpdatedAt, emptyData, ensureCategories, ensureSubcategories, ensureProjects, sanitizeCategory,
    // The bulk-run tracker, exposed the same way: a run is otherwise only
    // reachable through a minute of real network, which is not a test.
    startBulkRun, markBulkItem, finishBulkRun, clearBulkRun,
    openBulkProgressPanel, closeBulkProgressPanel,
    getBulkRun: () => bulkRun,
    // The Recap marks a year as seen in the visual settings (device-local,
    // never synced) and needs a way to persist that without a data save.
    saveVisualSettings: () => saveVisualSettings(state.visual),
  };
  if (typeof module !== "undefined" && module.exports) module.exports = window.LifeLogApp;

  // `module` only exists under CommonJS (a Node `require()`, e.g. from a
  // test file) — never in a plain <script> browser load, so this only skips
  // the real bootstrap during a test require and changes nothing for the
  // actual app.
  if (typeof module === "undefined") init();
})();
