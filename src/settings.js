// LifeLog — the Settings modal: its list of pages and search, the Sync page (local file +
// GitHub sync connections, backend info, version history), Appearance
// controls, media source/key settings incl. the Steam wishlist section's
// inputs, and the privacy/app-lock panel. Extracted from app.js; shared app
// plumbing is handed in via init(ctx) — the Steam wishlist *machinery* and
// the privacy crypto helpers stay in app.js (the lock screen uses them too)
// and arrive through ctx. Storage is read off window.LifeLogStorage directly,
// same as app.js does.
(function () {
  const i18n = (typeof window === "object" && window.i18n) || require("./language.js");
  const Storage = window.LifeLogStorage;

  // Shared app plumbing, provided by app.js via init(ctx).
  const ico = (n, c) => window.LifeLogIcons.svg(n, c);
  let state, $, el, toast, persist, render, normalize, afterDataChange,
    setSyncing, refreshStorageStatus, versionBehind, APP_VERSION, schedulePoll,
    saveVisualSettings, savePrivacySettings, attachSwipe,
    applyMonthLayout, applyFont, applyTheme, applyForceLayout, applyMotion,
    prefersReducedMotion, biometricState, pinLock, checkPin, registerBiometric,
    applyPrivacyScreen, widgetsChanged,
    isMobileLayout, switchToView,
    updateSteamRetryUnresolvedButton, updateSteamBackfillRawgButton,
    syncSteamWishlist, syncSteamOwned, retryUnresolvedSteamTitles, backfillRawgForSteamGames,
    syncAniListPlanning,
    refreshUpcomingReleases, updateRefreshReleasesButton,
    DEFAULT_SETTINGS, viewToggles, settleDisabled;

  function init(ctx) {
    ({ state, $, el, toast, persist, render, normalize, afterDataChange,
      setSyncing, refreshStorageStatus, schedulePoll, versionBehind, APP_VERSION,
      saveVisualSettings, savePrivacySettings, attachSwipe,
      applyMonthLayout, applyFont, applyTheme, applyForceLayout, applyMotion,
      prefersReducedMotion, biometricState, pinLock, checkPin, registerBiometric,
      applyPrivacyScreen, widgetsChanged,
      isMobileLayout, switchToView,
      viewToggles, settleDisabled,
      updateSteamRetryUnresolvedButton, updateSteamBackfillRawgButton,
      syncSteamWishlist, syncSteamOwned, retryUnresolvedSteamTitles, backfillRawgForSteamGames,
      syncAniListPlanning,
      refreshUpcomingReleases, updateRefreshReleasesButton,
      DEFAULT_SETTINGS } = ctx);
  }

  let ghEditing = false;
  function updateGithubInfo() {
    const info = $("#ghInfo");
    const conn = $("#ghConnectBtn");
    const disc = $("#ghDisconnectBtn");
    const share = $("#ghShare");
    const gi = Storage.githubInfo;
    if (gi) { // prefill known fields (token is never read back)
      $("#ghRepo").value = gi.owner + "/" + gi.repo;
      $("#ghPath").value = gi.path;
      $("#ghBranch").value = gi.branch;
    }
    const on = !!(Storage.githubConnected && gi);
    // Connected, the token box is only for changing the connection, so it
    // waits behind a button, and the how-to goes: it's for getting here.
    if (!on) ghEditing = false;
    $(".gh-fields").classList.toggle("connected", on);
    $(".gh-fields").hidden = on && !ghEditing;
    $("#ghEditBtn").hidden = !on || ghEditing;
    $("#ghDisconnectSection").hidden = !on;
    $(".gh-how").hidden = on;
    $("#ghClassicWarn").hidden = !(on && gi.tokenKind === "classic");
    updateGithubSpace();
    renderErase();
    if (on) {
      info.textContent = i18n.t("Connected: {repo} ({path} on {branch}), auto-syncing.", { repo: gi.owner + "/" + gi.repo, path: gi.path, branch: gi.branch });
      conn.textContent = i18n.t("Update connection");
      disc.hidden = false;
      const webUrl = window.LifeLogPlatform && window.LifeLogPlatform.webUrl();
      const link = Storage.setupLink(webUrl || location.origin + location.pathname);
      if (link) {
        // Inside the Android app this page lives at https://localhost, which
        // another device can't open — the link points at the web copy the
        // app was built from instead.
        $("#ghSetupLink").value = link;
        // warn when the current URL isn't reachable from a phone
        const localOnly = !webUrl && (location.protocol === "file:" || /^(localhost$|127\.|0\.0\.0\.0$|\[::1\]$)/.test(location.hostname));
        $("#ghLocalWarn").hidden = !localOnly;
        // render QR (hidden when local-only or text too long for a v1-9 code)
        const qr = $("#ghQr");
        const encoder = window.Keel && window.Keel.qr;
        const tooLong = !localOnly && encoder && !encoder.fits(link);
        const svg = (!localOnly && encoder && !tooLong) ? encoder.svg(link, { size: 200 }) : null;
        if (svg) { qr.innerHTML = svg; qr.hidden = false; } else { qr.innerHTML = ""; qr.hidden = true; }
        $("#ghQrTooLong").hidden = !tooLong;
        share.hidden = false;
      } else share.hidden = true;
    } else {
      info.textContent = i18n.t("Not connected");
      conn.textContent = i18n.t("Connect GitHub");
      disc.hidden = true;
      share.hidden = true;
    }
  }

  // How much room the data repo has left (2026-11), as Waypage shows it,
  // against the 5 GB GitHub asks a repo to stay under. Asks GitHub again
  // at most every 10 minutes, and redraws when the number moved.
  const formatSize = (b) => b >= 9.995e8 ? i18n.t("{size} GB", { size: (b / 1e9).toFixed(b >= 1e10 ? 0 : 1) })
    : b >= 9.995e5 ? i18n.t("{size} MB", { size: (b / 1e6).toFixed(b >= 1e7 ? 0 : 1) }) : i18n.t("{size} KB", { size: String(Math.max(1, Math.round(b / 1e3))) });
  function paintSpaceRow(row, used, all) {
    const part = Math.min(1, used / all);
    row.classList.toggle("full", part > 0.9);
    row.querySelector(".sitem-title").textContent = i18n.t("{size} left", { size: formatSize(Math.max(0, all - used)) });
    const sub = row.querySelector(".sitem-sub");
    sub.textContent = i18n.t("{used} of {all} used, history and pictures included", { used: formatSize(Math.max(used, 1000)), all: formatSize(all) });
    sub.classList.toggle("tb-warn", part > 0.9);
    const bar = row.querySelector(".space-bar");
    bar.setAttribute("aria-valuenow", String(Math.round(part * 100)));
    bar.firstChild.style.transform = "scaleX(" + part + ")";
  }
  function updateGithubSpace(ask = true) {
    const row = $("#ghSpace");
    const used = Storage.githubConnected ? Storage.githubUsed : null;
    row.hidden = used == null;
    if (ask && Storage.githubConnected) Storage.githubSpace().then((changed) => {
      if (!changed) return;
      updateGithubSpace(false);
      if (currentPage === "sync-space") renderSpacePage();
    });
    if (used != null) paintSpaceRow(row, used, Storage.GITHUB_SPACE);
  }

  // Settings → Sync → Space on GitHub (2026-11): what the room goes on.
  // lifelog.json's parts and the files beside it are measured from this
  // device's copy, the pictures from the branch's listing (one request), and
  // History is GitHub's total less all that. GitHub packs what it stores, so
  // that last one is rough, and the page says so.
  const SPACE_PARTS = [
    [i18n.t("Notes"), "notebook-pen", ["notes", "noteCategories", "todos", "todoCategories"]],
    [i18n.t("Timeline"), "clock", ["entries", "categories", "accomplishments"]],
    [i18n.t("Backlog"), "star", ["backlog"]],
    [i18n.t("Ledger"), "receipt", ["financeEntries", "recurringExpenses", "financeCategories", "projects"]],
    [i18n.t("Habits"), "repeat", ["habits"]],
    [i18n.t("Settings"), "settings", ["settings"]],
  ];
  let spacePictures = null, spaceAsking = null;
  const bytesOf = (v) => new Blob([JSON.stringify(v, null, 2)]).size;
  async function renderSpacePage() {
    const used = Storage.githubUsed;
    const total = $("#spaceTotal");
    total.hidden = used == null;
    if (used != null) paintSpaceRow(total, used, Storage.GITHUB_SPACE);
    const d = state.data || {};
    const parts = [];
    let counted = 0;
    for (const [name, icon, keys] of SPACE_PARTS) {
      const pick = {};
      for (const k of keys) if (d[k] != null) pick[k] = d[k];
      const b = keys.some((k) => d[k] != null) ? bytesOf(pick) : 0;
      counted += b;
      parts.push({ name, icon, bytes: b });
    }
    parts.push({ name: i18n.t("Everything else in lifelog.json"), icon: "archive", bytes: Math.max(0, bytesOf(d) - counted) });
    const files = [[i18n.t("Boards"), "presentation", Storage.boards], [i18n.t("Investments"), "trending-up", Storage.invest]];
    for (const [name, icon, st] of files) parts.push({ name, icon, bytes: st && st.cachedSize ? await st.cachedSize().catch(() => 0) : 0 });
    if (!spacePictures && !spaceAsking && Storage.images.connected()) {
      spaceAsking = Storage.images.sizes().then((p) => { spacePictures = p; }).catch(() => { spacePictures = { failed: true }; })
        .finally(() => { spaceAsking = null; if (currentPage === "sync-space") renderSpacePage(); });
    }
    const pics = spacePictures;
    parts.push({ name: i18n.t("Pictures"), icon: "image", bytes: pics && !pics.failed ? pics.bytes : 0, pictures: true,
      note: !pics ? i18n.t("Counting…") : pics.failed ? i18n.t("Couldn't count them — GitHub didn't answer") : pics.count ? (pics.partial ? i18n.tn(pics.count, "{n} picture or more", "{n} pictures or more") : i18n.tn(pics.count, "{n} picture", "{n} pictures")) : i18n.t("None yet") });
    const now = parts.reduce((t, p) => t + p.bytes, 0);
    if (used != null && pics && !pics.failed) parts.push({ name: i18n.t("History"), icon: "history", bytes: Math.max(0, used - now), note: i18n.t("Earlier saves and removed pictures, a rough figure") });
    // An empty list is a few bytes of brackets: not worth a row.
    const shown = parts.filter((p) => p.bytes >= 200 || p.note).sort((a, b) => b.bytes - a.bytes);
    const most = Math.max(1, ...shown.map((p) => p.bytes));
    const list = $("#spaceParts");
    list.replaceChildren(...shown.map((p) => {
      const row = el("div", "sitem space-part");
      const ic = el("span", "srow-ic");
      ic.appendChild(ico(p.icon));
      const text = el("span", "sitem-text");
      text.appendChild(el("span", "sitem-title", p.name));
      text.appendChild(el("span", "sitem-sub", (p.bytes || !p.note ? formatSize(Math.max(p.bytes, 1000)) : "") + (p.bytes && p.note ? " · " : "") + (p.note || "")));
      const bar = el("span", "space-bar");
      bar.setAttribute("aria-hidden", "true");
      const fill = el("span", "space-fill");
      fill.style.transform = "scaleX(" + p.bytes / most + ")";
      bar.appendChild(fill);
      text.appendChild(bar);
      row.append(ic, text);
      if (p.pictures && pics && pics.count) {
        const btns = el("span", "sitem-btns");
        const b = el("button", "btn btn-small", i18n.t("Clean up"));
        b.type = "button";
        // The same Clean up as Settings → Import & export → Images in notes.
        b.onclick = () => { const go = $("#cleanUpImagesBtn"); if (go) { spacePictures = null; go.click(); } };
        btns.appendChild(b);
        row.appendChild(btns);
      }
      return row;
    }));
  }

  // ---------- version history (Settings → History) ----------
  let historyCache = []; // last fetched list, so restore can look it up

  function formatHistoryDate(iso) {
    if (!iso) return i18n.t("Unknown time");
    return window.LifeLogDates.dateTime(iso) || i18n.t("Unknown time");
  }

  async function updateHistoryPanel() {
    await refreshHistoryList();
    refreshTrashList();
  }

  // ---------- recently deleted (derived from local history, not a separate store) ----------
  // Only collections a "delete" is a normal, everyday action on — not
  // categories, whose removal usually reassigns/cascades into other items
  // rather than being a simple "oops, undo" case.
  const TRASH_COLLECTIONS = {
    entries: { kind: i18n.t("Entry"), label: (e) => e.title },
    backlog: { kind: i18n.t("Backlog item"), label: (b) => b.title },
    notes: { kind: i18n.t("Note"), label: (n) => (n.title || n.text || "").split("\n")[0].slice(0, 60) },
    financeEntries: { kind: i18n.t("Expense"), label: (f) => f.note || f.category },
    recurringExpenses: { kind: i18n.t("Recurring expense"), label: (r) => r.note || r.category },
  };

  // Walks adjacent pairs of local history snapshots (oldest→newest) to spot
  // ids present in one save and gone in the next — that's a deletion, and
  // the previous snapshot still has the item's full data. Anything since
  // re-added (its id is back in the live state.data) is dropped from the
  // list; no separate trash store, no separate retention window — it rides
  // on the same capped local history everything else here already uses.
  function computeRecentlyDeleted() {
    const local = historyCache
      .filter((e) => e.source === "local" && e.snapshot)
      .slice()
      .sort((a, b) => a.savedAt.localeCompare(b.savedAt));
    const deleted = new Map(); // "key:id" -> { key, item, deletedAt }
    for (let i = 1; i < local.length; i++) {
      const prev = local[i - 1].snapshot, next = local[i].snapshot;
      for (const key of Object.keys(TRASH_COLLECTIONS)) {
        const nextIds = new Set((next[key] || []).map((x) => x.id));
        for (const item of prev[key] || []) {
          if (!nextIds.has(item.id)) deleted.set(key + ":" + item.id, { key, item, deletedAt: local[i].savedAt });
        }
      }
    }
    const out = [];
    for (const d of deleted.values()) {
      if (!(state.data[d.key] || []).some((x) => x.id === d.item.id)) out.push(d);
    }
    out.sort((a, b) => b.deletedAt.localeCompare(a.deletedAt));
    return out;
  }

  function refreshTrashList() {
    const empty = $("#trashEmptyState");
    const list = $("#trashList");
    list.innerHTML = "";
    const items = computeRecentlyDeleted();
    empty.hidden = !!items.length;
    items.forEach((d) => {
      const meta = TRASH_COLLECTIONS[d.key];
      const row = el("div", "history-row");
      const head = el("div", "history-row-head");
      head.appendChild(el("span", "history-date", meta.kind + " · " + formatHistoryDate(d.deletedAt)));
      const btn = el("button", "btn btn-small", i18n.t("Restore"));
      btn.type = "button";
      btn.onclick = () => restoreDeletedItem(d);
      head.appendChild(btn);
      row.appendChild(head);
      row.appendChild(el("div", "history-msg", meta.label(d.item) || "(untitled)"));
      list.appendChild(row);
    });
  }

  async function restoreDeletedItem(d) {
    const meta = TRASH_COLLECTIONS[d.key];
    const label = meta.label(d.item) || i18n.t("(untitled)");
    if (!confirm(i18n.t('Restore "{label}"?', { label }))) return;
    if ((state.data[d.key] || []).some((x) => x.id === d.item.id)) {
      toast(i18n.t("Already restored"), true);
      refreshTrashList();
      return;
    }
    state.data[d.key] = state.data[d.key] || [];
    state.data[d.key].push({ ...d.item, updatedAt: new Date().toISOString() });
    render();
    await persist();
    refreshTrashList();
    toast(i18n.t("Restored {label}", { label }));
  }

  // Normalizes a local history entry ({id, savedAt, summary, snapshot}) and
  // a GitHub commit ({sha, date, message}) into one common shape so they can
  // share a single list and restore path.
  function normalizeHistoryEntry(e, source) {
    if (source === "local") return { id: e.id, savedAt: e.savedAt, summary: e.summary, source, snapshot: e.snapshot };
    const bridge = Storage.bridgeOf(e.message);
    return { id: "gh-" + e.sha, savedAt: e.date, summary: bridge ? bridge.summary : e.message || "(no message)", source: "github", sha: e.sha, parent: e.parent, bridge };
  }

  async function refreshHistoryList() {
    const empty = $("#historyEmptyState");
    const controls = $("#historyControls");
    const status = $("#historyStatus");
    const list = $("#historyList");
    status.textContent = i18n.t("Loading…");
    list.innerHTML = "";
    try {
      const local = (await Storage.listLocalHistory()).map((e) => normalizeHistoryEntry(e, "local"));
      let combined = local;
      // GitHub's deeper commit log fills in anything older than local's
      // window (local history is capped locally; GitHub's isn't) — it's
      // never the primary source anymore, just an extension of it. Except
      // for the AI bridge's saves: no device made them, so they're only here.
      if (Storage.githubConnected) {
        try {
          const oldestLocal = local.length ? local[local.length - 1].savedAt : null;
          const ghExtra = (await Storage.listHistory())
            .map((c) => normalizeHistoryEntry(c, "github"))
            .filter((c) => c.bridge || !oldestLocal || c.savedAt < oldestLocal);
          combined = local.concat(ghExtra);
        } catch (e) { /* GitHub unreachable — local history still shown below */ }
      }
      combined.sort((a, b) => (b.savedAt || "").localeCompare(a.savedAt || ""));
      historyCache = combined;

      empty.hidden = !!combined.length;
      controls.hidden = !combined.length;
      if (!combined.length) { status.textContent = ""; return; }

      status.textContent = i18n.tn(combined.length, "Showing the last {n} save.", "Showing the last {n} saves.");
      combined.forEach((c, i) => {
        const row = el("div", "history-row");
        const head = el("div", "history-row-head");
        head.appendChild(el("span", "history-date", formatHistoryDate(c.savedAt)));
        if (i === 0) head.appendChild(el("span", "history-badge", i18n.t("Current")));
        if (c.bridge) {
          const tag = el("span", "history-badge history-badge-ai");
          tag.appendChild(window.LifeLogIcons.labelled("sparkles", c.bridge.by || "AI"));
          tag.title = i18n.t("Made through the AI bridge");
          head.appendChild(tag);
        }
        // Undoing needs the save before it, to know what the change was, so
        // the oldest one listed can't be undone. A bridge save's is its
        // commit's parent: the list around it holds other devices' saves.
        const older = c.bridge && c.parent ? { sha: c.parent } : combined[i + 1];
        if (older) {
          const undo = el("button", "btn btn-small", i18n.t("Undo"));
          undo.type = "button";
          undo.title = i18n.t("Undo just this change, and keep everything since");
          undo.onclick = () => undoHistoryChange(c, older);
          head.appendChild(undo);
        }
        const btn = el("button", "btn btn-small", i === 0 ? i18n.t("Current") : i18n.t("Restore"));
        btn.type = "button";
        btn.disabled = i === 0;
        btn.title = i === 0 ? "" : i18n.t("Go back to exactly this save, dropping everything since");
        btn.onclick = () => restoreHistoryVersion(c);
        head.appendChild(btn);
        row.appendChild(head);
        row.appendChild(el("div", "history-msg", c.summary || i18n.t("(no summary)")));
        list.appendChild(row);
      });
    } catch (e) {
      empty.hidden = true;
      controls.hidden = false;
      status.textContent = "";
      list.innerHTML = "";
      list.appendChild(el("p", "warn", i18n.t("Couldn't load history: {error}", { error: e.message || e })));
    }
  }

  async function restoreHistoryVersion(entry) {
    const when = formatHistoryDate(entry.savedAt);
    if (!confirm(
      i18n.t("Restore the version from {when}?\n\nThis loads that version's data and saves it as your new current state (it becomes a new save — nothing already in your history is deleted).", { when })
    )) return;
    try {
      setSyncing(i18n.t("Restoring…"));
      const data = entry.snapshot ? structuredClone(entry.snapshot) : await Storage.getVersion(entry.sha);
      state.data = normalize(data);
      afterDataChange();
      await persist();
      await refreshHistoryList();
      refreshTrashList();
      toast(i18n.t("Restored version from {when}", { when }));
    } catch (e) {
      toast(i18n.t("Restore failed: {error}", { error: e.message || e }), true);
      refreshStorageStatus();
    }
  }

  // ---------- undoing one change (0.185.0) ----------
  // The toast's Undo lasts eight seconds; this is the one for the next
  // morning. Restore rolls everything back to a save, which takes every later
  // change with it. Undo takes back only what one save changed: a three-way
  // merge with that save as the ancestor, today's data as one side and the
  // save before it as the other — so exactly the difference between the two
  // is reversed onto today, and anything since stays. Something edited again
  // later keeps its later edit, because the merge's rules for "both sides
  // changed it" already decide that.
  async function undoHistoryChange(entry, older) {
    const when = formatHistoryDate(entry.savedAt);
    let after, before;
    try {
      [after, before] = await Promise.all([
        entry.snapshot || Storage.getVersion(entry.sha),
        older.snapshot || Storage.getVersion(older.sha),
      ]);
    } catch (e) { toast(i18n.t("Couldn't read that save: {error}", { error: e.message || e }), true); return; }
    const M = window.LifeLogMerge;
    const next = normalize(M.mergeAllSources(normalize(structuredClone(after)), state.data, normalize(structuredClone(before))));
    const summary = M.diffSnapshots(state.data, next);
    if (summary === "No changes") {
      toast(i18n.t("Nothing to undo there — later changes have already replaced it"));
      return;
    }
    if (!confirm(i18n.t("Undo the change from {when}?\n\nIt was: {was}\nUndoing it: {undo}\n\nEverything since stays as it is.", { when, was: entry.summary || i18n.t("(no summary)"), undo: summary }))) return;
    const was = state.data;
    state.data = next;
    afterDataChange();
    await persist();
    await refreshHistoryList();
    refreshTrashList();
    toast(i18n.t("Undid the change from {when}", { when }), false, {
      label: i18n.t("Put it back"),
      onClick: async () => { state.data = was; afterDataChange(); await persist(); await refreshHistoryList(); },
    });
  }

  // What a backup's settings are called when Restore settings asks about
  // them (below). Values are never shown — half of these are API keys.
  const SETTING_LABELS = {
    "mediaKeys.rawg": i18n.t("RAWG API key"), "mediaKeys.tmdb": i18n.t("TMDB API key"),
    "mediaKeys.ggdeals": i18n.t("GG.deals API key"), "mediaKeys.steamgriddb": i18n.t("SteamGridDB API key"),
    "mediaKeys.igdb": i18n.t("IGDB client ID"), "mediaKeys.igdbSecret": i18n.t("IGDB client secret"), "mediaKeys.hardcover": i18n.t("Hardcover API token"),
    "mediaKeys.googlePlaces": i18n.t("Google Places API key"), "mediaKeys.nyt": i18n.t("New York Times API key"), "mediaKeys.tiingo": i18n.t("Tiingo API token"),
    "releases.autoRefreshDays": i18n.t("release-date refresh"),
    "importSkips.bills": i18n.t("Not a bill answers"),
    timelineSort: i18n.t("Timeline sort"), ledgerSort: i18n.t("Ledger sort"), backlogSort: i18n.t("Backlog sort"), currency: i18n.t("Home currency"),
  };
  function settingLabel(path) {
    if (SETTING_LABELS[path]) return SETTING_LABELS[path];
    // A connection names its own settings (connections.js).
    const own = window.LifeLogConnections && window.LifeLogConnections.label(path);
    if (own) return own;
    const m = path.match(/^mediaCategory(Fallback)?Sources\.(.+)$/);
    if (m) return (m[1] ? i18n.t("{category} fallback source", { category: m[2] }) : i18n.t("{category} media source", { category: m[2] }));
    return path;
  }

  // Settings → Import & export → Restore settings: a full backup's settings,
  // on purpose. Importing never touches settings (they're this device's and
  // the others' preferences, see NOTES.md 0.191.0); this is the one way in,
  // and it says what it would fill and change before it does. Values are
  // never shown — half of these are API keys.
  function restoreSettingsFromFile(file) {
    const reader = new FileReader();
    reader.onload = async () => {
      let incoming;
      try { incoming = JSON.parse(reader.result).settings; }
      catch (e) { toast(i18n.t("That isn't a LifeLog backup: {error}", { error: e.message || e }), true); return; }
      if (!incoming || typeof incoming !== "object") { toast(i18n.t("That file has no settings in it — export Everything as JSON to get one that does"), true); return; }
      const { settings, filled, changed } = window.LifeLogMerge.settingsFromBackup(state.data.settings, incoming);
      if (!filled.length && !changed.length) { toast(i18n.t("Your settings already match that file")); return; }
      const lines = (paths) => paths.slice(0, 8).map((p) => "  • " + settingLabel(p)).join("\n") + (paths.length > 8 ? "\n  • " + i18n.t("and {n} more", { n: paths.length - 8 }) : "");
      const parts = [];
      if (filled.length) parts.push(i18n.t("Filled in (empty now):") + "\n" + lines(filled));
      if (changed.length) parts.push(i18n.t("Changed to the file's:") + "\n" + lines(changed));
      const n = filled.length + changed.length;
      if (!confirm(i18n.tn(n, "Restore {n} setting from {file}?", "Restore {n} settings from {file}?", { file: file.name }) + "\n\n" + parts.join("\n\n") + "\n\n" + i18n.t("Nothing the file leaves empty is cleared, and your data isn't touched."))) return;
      state.data.settings = settings;
      afterDataChange();
      updateMediaSettings();
      await persist();
      toast(i18n.tn(n, "Restored {n} setting", "Restored {n} settings"));
    };
    reader.readAsText(file);
  }

  // The phone backup (0.215.0): in the Android app it takes the file's place,
  // which a phone can't keep hold of anyway.
  function updatePhoneBackupInfo() {
    const pb = Storage.phoneBackup;
    $("#phoneBackupSection").hidden = !pb.available;
    $("#backupFileSection").hidden = pb.available;
    if (!pb.available) return;
    $("#phoneBackupSwitch").checked = pb.on;
    $("#phoneBackupInfo").textContent = !pb.on ? i18n.t("Off — your data is on this phone only in the app")
      : pb.error ? i18n.t("Couldn't save: {error}", { error: pb.error })
      : pb.last ? i18n.t("{folder} · saved {when}", { folder: pb.folder, when: window.LifeLogDates.dateTime(pb.last, { year: true }) })
      : pb.folder;
  }
  async function setPhoneBackup(on) {
    const sw = $("#phoneBackupSwitch");
    sw.disabled = true;
    try {
      if (on) {
        const boards = window.LifeLogBoards ? { boards: await window.LifeLogBoards.boardsForExport(), exportedAt: new Date().toISOString() } : null;
        await Storage.enablePhoneBackup(boards);
        toast(i18n.t("Backed up to {folder}", { folder: Storage.phoneBackup.folder }));
      } else Storage.disablePhoneBackup();
    } catch (e) {
      toast(i18n.t("Couldn't turn on the phone backup: {error}", { error: e.message || e }), true);
    } finally {
      sw.disabled = false;
      updatePhoneBackupInfo();
      updateStatuses();
    }
  }

  // ---------- Google Drive backups (src/drive.js) ----------
  // Dated copies beside GitHub sync, not a second sync: a backup never
  // merges, so there's nothing to conflict. A restore replaces the data
  // with the backup's as one save, which History can undo.
  const Drive = () => window.LifeLogDrive;
  let driveBackups = null, driveBusy = false;
  const deviceName = () => { const P = window.LifeLogPlatform || {}; return P.android ? "Android" : P.ios ? "iPhone" : P.windows ? "Windows" : P.linux ? "Linux" : "Browser"; };
  const mb = (n) => (n >= 1048576 ? i18n.t("{size} MB", { size: (n / 1048576).toFixed(1) }) : i18n.t("{size} KB", { size: String(Math.max(1, Math.round(n / 1024))) }));

  async function backupDoc() {
    const B = window.LifeLogBoards, I = window.LifeLogInvest;
    const boards = B ? await B.boardsForExport() : undefined;
    const invest = I ? await I.ensureLoaded().then((d) => JSON.parse(JSON.stringify(d))).catch(() => null) : null;
    return { ...Storage.withoutSecrets(state.data), boards, ...(invest ? { watchlist: invest.watchlist, pins: invest.pins } : {}), backupOf: "lifelog" };
  }
  const driveBackupText = async () => JSON.stringify({ ...await backupDoc(), backedUpAt: new Date().toISOString() });

  async function putBack(got) {
    if (!got || got.backupOf !== "lifelog" || !Array.isArray(got.entries)) throw new Error(i18n.t("That file isn't a LifeLog backup."));
    const { boards, watchlist, pins, backupOf, backedUpAt, ...data } = got;
    state.data = normalize(Storage.withSecretsFrom(data, state.data));
    afterDataChange();
    await persist();
    if (Array.isArray(boards) && window.LifeLogBoards) await window.LifeLogBoards.replaceAll(boards);
    if (Array.isArray(watchlist) && window.LifeLogInvest) await window.LifeLogInvest.replaceDoc({ watchlist, pins: pins || [] });
    refreshHistoryList().catch(() => {});
  }

  // ---------- the phone's Google backup (Android, keel's phonebackup.js) ----------
  // Android's own backup takes one file of ours, written as the app is left:
  // the same document a Drive backup is, so no key, token or PIN is in it.
  // A new phone starts from it. An empty log is never written: it would
  // take the place of the good copy.
  let googleCopy = null;
  const hasData = (d) => !!d && ["entries", "backlog", "notes", "financeEntries", "habits", "projects", "todos"].some((k) => Array.isArray(d[k]) && d[k].length);
  const googleBackup = () => googleCopy || (googleCopy = window.Keel.phoneBackup.create({
    key: "lifelog-google-backup-v1", read: async () => (hasData(state.data) ? backupDoc() : null),
  }));
  // `empty`: this device had nothing of its own and doesn't sync.
  async function startGoogleBackup(empty) {
    const G = googleBackup();
    if (!G.on) return;
    if (empty) {
      const got = await G.find();
      if (got) {
        try { await putBack(got); toast(i18n.t("Restored from this phone's Google backup")); }
        catch (e) { toast(i18n.t("Restore failed: {error}", { error: e.message || e }), true); return; }
      }
    }
    // With data here already, what's here is the newer: nothing to take.
    if (!empty || hasData(state.data)) G.done();
    document.addEventListener("visibilitychange", () => { if (document.visibilityState === "hidden") G.save(); });
  }

  // Settings → Sync → This device (2026-11). Where the data has another
  // copy, erasing only clears this device; where it hasn't, the warning says
  // the erase is for good.
  function copiesElsewhere() {
    const D = Drive();
    return [
      Storage.githubConnected && i18n.t("GitHub"),
      Storage.fileName && i18n.t("the backup file"),
      D && D.on && i18n.t("Google Drive"),
      Storage.phoneBackup.on && i18n.t("this phone's Documents/LifeLog folder"),
    ].filter(Boolean);
  }
  function renderErase() {
    const where = copiesElsewhere();
    $("#eraseHint").textContent = where.length
      ? i18n.t("Removes LifeLog's data, connections and keys from this device only. What's in {where} stays, so connecting again brings it back. The theme, layout and language stay.", { where: i18n.join(where) })
      : i18n.t("This device doesn't sync, so what's here is the only copy and erasing deletes it for good. Export it first from Import & export → Everything. The theme, layout and language stay.");
  }
  async function eraseDevice() {
    const synced = copiesElsewhere().length > 0;
    const msg = synced
      ? i18n.t("Erase this device? LifeLog's data, its past saves, pictures, connections and keys are removed from this device, and it starts empty. Your synced copy isn't touched.")
      : i18n.t("Erase this device? It doesn't sync, so this deletes all your LifeLog data for good, with no way to get it back.");
    if (!confirm(msg)) return;
    if (!synced) {
      const word = i18n.t("erase");
      const typed = (prompt(i18n.t("Type \"{word}\" to erase everything on this device.", { word })) || "").trim().toLowerCase();
      if (typed !== word.toLowerCase() && typed !== "erase") { toast(i18n.t("Nothing was erased")); return; }
    }
    try {
      if (window.LifeLogWidgets && window.LifeLogWidgets.forget) await window.LifeLogWidgets.forget().catch(() => {});
      const D = Drive(), G = Gcal();
      if (D && D.on) await D.disconnect().catch(() => {});
      if (G && G.on) { try { G.disconnect(); } catch (e) { /* its keys go below */ } }
      // Or the next start would take this for a new phone and bring it back.
      await googleBackup().forget();
      await Storage.eraseDevice();
    } catch (e) {
      toast(i18n.t("Couldn't erase this device: {error}", { error: (e && e.message) || e }), true);
      return;
    }
    location.reload();
  }

  function renderDrive() {
    renderErase();
    const D = Drive();
    const sec = $("#driveSection");
    if (!D || !D.available) { sec.hidden = true; return; }
    sec.hidden = false;
    const on = D.on;
    $("#driveConnectBtn").hidden = on;
    for (const id of ["#driveBackupBtn", "#driveAutoRow", "#driveEveryRow", "#driveOffCard", "#driveHintOn"]) $(id).hidden = !on;
    $("#driveHintOff").hidden = on;
    $("#driveBackupBtn").disabled = driveBusy;
    if (!on) { $("#driveInfo").textContent = i18n.t("Off"); $("#driveList").hidden = true; driveBackups = null; return; }
    $("#driveAuto").checked = D.auto;
    $("#driveEvery").value = String(D.every);
    $("#driveEveryRow").hidden = !D.auto;
    const last = D.last;
    $("#driveInfo").textContent = [D.email, driveBusy ? i18n.t("backing up…") : last ? i18n.t("last backup {when}", { when: window.LifeLogDates.dateTime(last.at) }) : i18n.t("no backup yet")].filter(Boolean).join(" · ");
    renderDriveList();
  }

  function renderDriveList() {
    const box = $("#driveList");
    if (!driveBackups || !driveBackups.length) { box.hidden = true; box.replaceChildren(); return; }
    box.hidden = false;
    box.replaceChildren(...driveBackups.map((f) => {
      const row = el("div", "sitem drive-row");
      const text = row.appendChild(el("span", "sitem-text"));
      text.appendChild(el("span", "sitem-title", window.LifeLogDates.dateTime(f.at)));
      text.appendChild(el("span", "sitem-sub", [mb(f.size), f.from && i18n.t("from {where}", { where: f.from })].filter(Boolean).join(" · ")));
      const btns = row.appendChild(el("span", "sitem-btns"));
      const restore = btns.appendChild(el("button", "btn btn-small", i18n.t("Restore")));
      restore.type = "button";
      restore.onclick = () => restoreDrive(f);
      const del = btns.appendChild(el("button", "btn btn-small", i18n.t("Delete")));
      del.type = "button";
      del.setAttribute("aria-label", i18n.t("Delete the backup from {when}", { when: window.LifeLogDates.dateTime(f.at) }));
      del.onclick = () => deleteDrive(f);
      return row;
    }));
  }

  // The list, when there's a token at hand without asking (a browser's
  // lasts an hour); otherwise it waits for the next tap.
  async function loadDriveList(ask) {
    const D = Drive();
    if (!D || !D.on || (!ask && !D.signedIn)) return;
    try {
      if (ask) await D.getToken(true);
      driveBackups = await D.list();
    } catch (e) { if (ask) driveError(e); }
    renderDrive();
  }

  function driveError(e) {
    if (e && e.code === "cancelled") return;
    toast((e && e.message) || i18n.t("Google Drive didn't answer. Try again."), true);
  }

  async function connectDrive() {
    try {
      const email = await Drive().connect();
      toast((email ? i18n.t("Google Drive connected as {email}", { email }) : i18n.t("Google Drive connected")));
      await loadDriveList(false);
    } catch (e) { driveError(e); }
    renderDrive();
    updateStatuses();
  }

  // `quiet`: the automatic one, which says something only when it fails.
  async function backupToDrive(quiet) {
    const D = Drive();
    if (!D || !D.on || driveBusy || !state.data) return;
    driveBusy = true;
    renderDrive();
    try {
      if (!quiet) await D.getToken(true, "backup");
      await D.upload(await driveBackupText(), deviceName());
      driveBackups = await D.list().catch(() => driveBackups);
      if (!quiet) toast(i18n.t("Backed up to Google Drive"));
    } catch (e) {
      if (!quiet || e.code !== "signin") driveError(e);
    } finally {
      driveBusy = false;
      renderDrive();
    }
  }

  // Checked a little after the app opens and each time it comes back:
  // a backup that's due goes up when a token is at hand without asking.
  function maybeAutoBackup() {
    const D = Drive();
    const P = window.LifeLogPlatform || {};
    if (!D || P.headless || !D.on || !D.due || !D.signedIn || document.visibilityState !== "visible") return;
    backupToDrive(true);
  }

  async function restoreDrive(f) {
    const when = window.LifeLogDates.dateTime(f.at);
    if (!confirm(i18n.t("Restore the backup from {when}?\n\nYour entries, notes, boards and watchlist are replaced with the backup's. It becomes a new save, so History can undo it. Your API keys stay as they are.", { when }))) return;
    try {
      setSyncing(i18n.t("Restoring…"));
      const got = await Drive().download(f.id);
      await putBack(got);
      toast(i18n.t("Restored the backup from {when}", { when }));
    } catch (e) {
      toast(i18n.t("Restore failed: {error}", { error: e.message || e }), true);
      refreshStorageStatus();
    }
  }

  async function deleteDrive(f) {
    if (!confirm(i18n.t("Delete the backup from {when} from Google Drive? It can't be brought back.", { when: window.LifeLogDates.dateTime(f.at) }))) return;
    try {
      await Drive().remove(f.id);
      driveBackups = (driveBackups || []).filter((x) => x.id !== f.id);
      toast(i18n.t("Backup deleted"));
    } catch (e) { driveError(e); }
    renderDrive();
  }

  async function disconnectDrive() {
    if (!confirm(i18n.t("Disconnect Google Drive? Backups stop. The ones already there stay in your Drive's LifeLog folder."))) return;
    await Drive().disconnect();
    driveBackups = null;
    renderDrive();
    updateStatuses();
    toast(i18n.t("Google Drive disconnected"));
  }

  function wireDrive() {
    const D = Drive();
    if (!D) return;
    // The sign-in window's own copy of the app only hands the token over.
    if (D.closing) return;
    $("#driveConnectBtn").onclick = connectDrive;
    $("#driveBackupBtn").onclick = () => backupToDrive(false);
    $("#driveAuto").onchange = (e) => { Drive().auto = e.target.checked; renderDrive(); };
    $("#driveEvery").onchange = (e) => { Drive().every = Number(e.target.value); renderDrive(); };
    $("#driveDisconnectBtn").onclick = disconnectDrive;
    // A browser that had to leave for Google's page comes back here.
    if (D.resume === "connect") setTimeout(connectDrive, 1500);
    else if (D.resume === "backup") setTimeout(() => backupToDrive(false), 3000);
    setTimeout(maybeAutoBackup, 20000);
    document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible") setTimeout(maybeAutoBackup, 5000); });
  }

  // ---------- Google Calendar (src/gcal.js) ----------
  // Its screen under Connections: connect, Sync now, which calendars show,
  // disconnect. The events themselves are drawn by the Timeline's calendar.
  const Gcal = () => window.LifeLogGcal;
  function renderGcal() {
    const G = Gcal();
    if (!G) return;
    const on = G.on;
    $("#gcalHintNone").hidden = G.available || on;
    $("#gcalConnectBtn").hidden = on || !G.available;
    $("#gcalSyncBtn").hidden = !on;
    $("#gcalSyncBtn").disabled = G.busy;
    $("#gcalHintOff").hidden = on;
    $("#gcalCalsGroup").hidden = !on;
    $("#gcalInfo").textContent = !on ? i18n.t("Off")
      : [G.email, i18n.t("read only"), G.busy ? i18n.t("syncing…") : G.at ? i18n.t("synced {when}", { when: window.LifeLogDates.dateTime(G.at) }) : ""].filter(Boolean).join(" · ");
    const box = $("#gcalCals");
    box.replaceChildren(...G.calendars.map((c) => {
      const row = el("label", "sitem toggle-label");
      const text = row.appendChild(el("span", "sitem-text"));
      const title = text.appendChild(el("span", "sitem-title gcal-cal"));
      const dot = title.appendChild(el("span", "gcal-dot"));
      if (c.color) dot.style.background = c.color;
      title.appendChild(el("span", null, c.name));
      const sw = row.appendChild(el("input", "switch"));
      sw.type = "checkbox";
      sw.checked = c.on;
      sw.onchange = () => { G.setCalendar(c.id, sw.checked); syncGcal(); };
      return row;
    }));
  }
  function gcalError(e) {
    if (e && (e.code === "cancelled" || e.code === "again")) return;
    toast((e && e.message) || i18n.t("Google Calendar didn't answer. Try again."), true);
  }
  async function connectGcal() {
    try {
      const email = await Gcal().connect();
      toast(email ? i18n.t("Google Calendar connected as {email}", { email }) : i18n.t("Google Calendar connected"));
    } catch (e) { gcalError(e); }
    renderGcal();
    updateStatuses();
  }
  async function syncGcal() {
    const G = Gcal();
    if (!G || !G.on) return;
    const now = new Date();
    const p = G.sync(now.getFullYear(), now.getMonth() + 1, true);
    renderGcal();
    try { await p; G.clearError(); } catch (e) { gcalError(e); }
    renderGcal();
    render();
  }
  function disconnectGcal() {
    if (!confirm(i18n.t("Disconnect Google Calendar? Its events leave this device's calendar. To take LifeLog's access away at Google too, use your Google Account's Third-party connections page."))) return;
    Gcal().disconnect();
    renderGcal();
    updateStatuses();
    render();
    toast(i18n.t("Google Calendar disconnected"));
  }
  function wireGcal() {
    const G = Gcal();
    if (!G || G.closing) return;
    $("#gcalConnectBtn").onclick = connectGcal;
    $("#gcalSyncBtn").onclick = syncGcal;
    $("#gcalDisconnectBtn").onclick = disconnectGcal;
    G.onChange(() => { if (currentPage === "conn-gcal") renderGcal(); });
    // A browser that had to leave for Google's page comes back here.
    if (G.resume === "connect") setTimeout(connectGcal, 1500);
  }

  function updateFileInfo() {
    updateBoardsFileInfo();
    updatePhoneBackupInfo();
    renderDrive();
    const info = $("#fileInfo");
    const connect = $("#connectFileBtn");
    const recon = $("#reconnectFileBtn");
    const disc = $("#disconnectFileBtn");
    if (!Storage.fsSupported) {
      info.innerHTML =
        i18n.t("Saving to a chosen file isn't enabled in this browser.") +
        "<br>• " + i18n.t("Chrome and Edge support it out of the box.") +
        "<br>• " + i18n.t("Some browsers (e.g. Brave) ship it off by default — enable it from that browser's flags page (search “File System Access API”, set to Enabled, relaunch), then reload.") +
        "<br>• " + i18n.t("Until then your data is saved in this browser only — use <strong>Export JSON</strong> for backups.");
      connect.hidden = true; recon.hidden = true; disc.hidden = true;
      return;
    }
    if (Storage.fileName && !Storage.needsReconnect) {
      info.textContent = i18n.t("Connected: {file} (auto-saving here).", { file: Storage.fileName });
      connect.textContent = i18n.t("Change data file…");
      recon.hidden = true; disc.hidden = false;
    } else if (Storage.fileName && Storage.needsReconnect) {
      info.textContent = i18n.t("File “{file}” needs permission again (browsers ask after a restart).", { file: Storage.fileName });
      recon.hidden = false; disc.hidden = false;
      connect.textContent = i18n.t("Choose a different file…");
    } else {
      info.textContent = i18n.t("No file connected. Data is auto-saved in this browser only.");
      connect.textContent = i18n.t("Choose data file…");
      recon.hidden = true; disc.hidden = true;
    }
  }

  // The boards' own backup file (0.194.0), beside the data file's.
  async function updateBoardsFileInfo() {
    const card = $("#boardsFileCard");
    card.hidden = !Storage.fsSupported;
    if (!Storage.fsSupported) return;
    await Storage.boards.ensureFile();
    const B = Storage.boards;
    const info = $("#boardsFileInfo"), connect = $("#connectBoardsFileBtn"), recon = $("#reconnectBoardsFileBtn"), disc = $("#disconnectBoardsFileBtn");
    if (B.fileConnected) {
      info.textContent = i18n.t("Connected: {file} (every board save goes here too).", { file: B.fileName });
      connect.textContent = i18n.t("Change boards file…"); recon.hidden = true; disc.hidden = false;
    } else if (B.fileNeedsReconnect) {
      info.textContent = i18n.t("File “{file}” needs permission again.", { file: B.fileName });
      connect.textContent = i18n.t("Choose a different file…"); recon.hidden = false; disc.hidden = false;
    } else {
      info.textContent = i18n.t("Not backed up to a file.");
      connect.textContent = i18n.t("Choose boards file…"); recon.hidden = true; disc.hidden = true;
    }
  }
  async function connectBoardsFile() {
    try {
      const boards = await window.LifeLogBoards.boardsForExport();
      const name = await Storage.boards.connectFile({ boards });
      toast(i18n.t("Boards backed up to {file}", { file: name }));
    } catch (e) {
      if (e && e.name === "AbortError") return;
      toast(i18n.t("Couldn't connect file: {error}", { error: e.message || e }), true);
    }
    updateBoardsFileInfo();
  }

  // ---------- pages (0.186.0) ----------
  // Settings opens on a list of pages, each row saying where things stand,
  // rather than on seven tabs that had outgrown a phone's width. On a phone
  // the list and a page take turns, and back (the button, Escape, Android's
  // gesture, a swipe right) returns to the list. On a wider screen the list
  // stays beside the page, so a page is always open there.
  let currentPage = "";
  const box = () => $("#settingsModal .settings-modal");
  const onePane = () => isMobileLayout();

  // On a phone a page pushes in from the right and back brings the list in
  // from the left, the mode switch's slide; beside the list it just fades.
  function replay(node, cls) {
    if (!node || prefersReducedMotion()) return;
    node.classList.remove("view-fade-in", "mode-slide-fwd", "mode-slide-back");
    void node.offsetWidth; // force reflow so the animation replays
    node.classList.add(cls);
    // Or it replays whenever the node comes back from display: none — the
    // list would slide in again on every reopen.
    node.addEventListener("animationend", () => node.classList.remove(cls), { once: true });
  }

  // ---------- what's new ----------
  // CHANGELOG.md itself, the file every release already writes, so the page
  // can't fall behind it. It ships with the app (sw.js's ASSETS), so it reads
  // offline and in the Android and iOS apps too. Ten versions at first; the
  // whole file is a few hundred of them. Folded shut until opened, and read
  // only then.
  const CHANGELOG_FIRST = 10;
  let changelog = null;
  async function renderChangelog(all) {
    const body = $("#changelogBody");
    const more = $("#changelogMoreBtn");
    if (!changelog) {
      try {
        const res = await fetch("CHANGELOG.md?v=" + APP_VERSION);
        if (!res.ok) throw new Error(res.status);
        // "## [0.231.0] - 2026-10-04" reads as "0.231.0 · 4 Oct 2026".
        // A build of main has what's merged and not released yet on top as
        // "## [Unreleased]" (keel's withPending in tools/build-www.js).
        changelog = (await res.text()).split(/\n(?=## \[)/).slice(1).map((v) => v
          .replace(/^## \[Unreleased\][^\n]*/, () => "## " + i18n.t("Not released yet"))
          .replace(/^## \[([^\]]+)\]\s*-\s*(\d{4}-\d{2}-\d{2})/, (m, ver, d) =>
            "## " + ver + " · " + window.LifeLogDates.day(d)));
      } catch (e) {
        body.textContent = i18n.t("Couldn't load the changelog. It's on GitHub as CHANGELOG.md.");
        more.hidden = true;
        return;
      }
    }
    const shown = all ? changelog : changelog.slice(0, CHANGELOG_FIRST);
    body.textContent = "";
    body.appendChild(window.LifeLogMarkdown.render(shown.join("\n")));
    more.hidden = shown.length === changelog.length;
  }

  // Settings → About → Errors on this device (src/keel/errlog.js), folded away
  // under its count. The newest ten here; Copy all carries every one kept,
  // stack lines included.
  const ERRLOG_SHOWN = 10;
  function renderErrLog() {
    const all = window.Keel && window.Keel.errlog ? window.Keel.errlog.list() : [];
    const box = $("#errLogList");
    box.textContent = "";
    $("#errLogHint").textContent = all.length
      ? i18n.tn(all.length, "{n} recorded · copy them into a bug report or a chat with Claude", "{n} recorded · copy them into a bug report or a chat with Claude")
      : i18n.t("None recorded");
    $("#errLogCopyBtn").hidden = $("#errLogClearBtn").hidden = !all.length;
    if (!all.length) {
      const row = box.appendChild(el("div", "sitem"));
      row.appendChild(el("span", "sitem-sub", i18n.t("If something breaks, what went wrong shows up here.")));
      return;
    }
    all.slice(-ERRLOG_SHOWN).reverse().forEach((x) => {
      const row = el("div", "sitem");
      const text = row.appendChild(el("span", "sitem-text"));
      text.appendChild(el("span", "sitem-title", x.msg));
      const when = window.LifeLogDates.dateTime(x.at, { year: true });
      text.appendChild(el("span", "sitem-sub", [when, x.v && "v" + x.v, x.n > 1 && i18n.tn(x.n, "{n} time", "{n} times")].filter(Boolean).join(" · ")));
      box.appendChild(row);
    });
  }

  function showPage(name, quiet) {
    hidePinForm(); // left open, it would let the next person set a PIN without the old one
    if (name === "keyboard" && window.LifeLogKeys) window.LifeLogKeys.renderPage();
    if (name === "sync-space") { spacePictures = null; renderSpacePage(); }
    if (name === "sync") { renderDrive(); loadDriveList(false); }
    if (name === "conn-gcal") renderGcal();
    if (name === "media") KEY_KINDS.forEach(checkMediaKey);
    if (name === "about") {
      const P = window.LifeLogPlatform;
      $("#aboutVersion").textContent = i18n.t("Version {version} · {kind}", { version: APP_VERSION, kind: P.android ? i18n.t("Android app") : P.ios ? i18n.t("iOS app") : i18n.t("Web app") });
      $("#windowsAppRow").hidden = !P.windowsBrowser;
      $("#changelogFold").open = false;
      renderErrLog();
      if (window.LifeLogTestBuilds) window.LifeLogTestBuilds.render();
    }
    const was = currentPage;
    currentPage = name || "";
    // Back from a page inside another (Hardcover → Connections) slides the
    // way back does from a page to the list.
    const wasEl = was && document.querySelector('#settingsModal .settings-page[data-page="' + was + '"]');
    const steppedOut = !!currentPage && !!wasEl && wasEl.dataset.parent === currentPage;
    box().dataset.page = currentPage;
    document.querySelectorAll("#settingsModal .settings-page").forEach((p) => {
      const on = p.dataset.page === currentPage;
      if (!on && p.contains(document.activeElement)) document.activeElement.blur();
      p.hidden = !on;
      if (on) replay(p, !onePane() ? "view-fade-in" : steppedOut ? "mode-slide-back" : "mode-slide-fwd");
    });
    if (onePane() && was && !currentPage && !$("#settingsModal").hidden) replay($("#settingsModal .settings-side"), "mode-slide-back");
    // A page inside another (a connection inside Connections) lights its
    // parent's row in the list, and back steps out to the parent.
    const pageEl = currentPage ? document.querySelector('#settingsModal .settings-page[data-page="' + currentPage + '"]') : null;
    const parent = (pageEl && pageEl.dataset.parent) || "";
    const parentEl = parent ? document.querySelector('#settingsModal .settings-page[data-page="' + parent + '"]') : null;
    const back = $("#settingsBackBtn");
    back.lastChild.textContent = parentEl ? parentEl.dataset.title : i18n.t("Settings");
    back.setAttribute("aria-label", parentEl ? i18n.t("Back to {page}", { page: parentEl.dataset.title }) : i18n.t("Back to all settings"));
    if (parent === "imports") renderConnectionRows();
    document.querySelectorAll("#settingsHome .srow[data-page]").forEach((r) => {
      const on = r.dataset.page === (parent || currentPage);
      r.classList.toggle("active", on);
      if (on) r.setAttribute("aria-current", "page"); else r.removeAttribute("aria-current");
    });
    document.querySelectorAll("#settingsModal .settings-page .srow[data-page]").forEach((r) => {
      const on = r.dataset.page === currentPage;
      r.classList.toggle("active", on);
      if (on) r.setAttribute("aria-current", "page"); else r.removeAttribute("aria-current");
    });
    const pages = $("#settingsModal .settings-pages");
    if (pages) pages.scrollTop = 0;
    if (!currentPage) updateStatuses();
    if (currentPage === "imports") renderConnectionRows();
    if (!quiet && currentPage !== was && !$("#settingsModal").hidden) remember(currentPage);
  }

  // ---------- back and forward ----------
  // Each page opened is an entry in the browser's history, so the browser's
  // and the mouse's back and forward buttons step through Settings as they
  // would through a site, and back from the first page shuts it. Shutting it
  // any other way takes its entries off again, so a later back doesn't
  // reopen it. Android's back stays Escape (app.js), which steps back here.
  // A step back lands a moment later, so the depth is kept here rather than
  // read off history.state: two quick Escapes would otherwise both count
  // from the same entry and step back past the app into the page before it.
  const trail = []; // trail[d]: the page at Settings' history depth d
  let at = 0, ownSteps = 0;
  const depth = () => at;
  const stateDepth = () => { const s = history.state; return s && typeof s.settingsPage === "string" ? s.d : 0; };
  function stepBack(n) { ownSteps++; at -= n; history.go(-n); }
  function remember(page) {
    at++;
    trail.length = at;
    trail[at] = page;
    history.pushState({ settingsPage: page, d: at }, "");
  }
  // Back to the page before this one is a step back in history too, or
  // the browser's back would then go forward to where you just left.
  function stepTo(page) {
    const d = depth();
    if (d > 1 && trail[d - 1] === page) { showPage(page, true); stepBack(1); }
    else showPage(page);
  }
  function onHistoryStep() {
    const d = stateDepth();
    // Our own steps land with Settings already where they leave it.
    if (ownSteps) { ownSteps = d === at ? 0 : ownSteps - 1; return; }
    at = d;
    const open = !$("#settingsModal").hidden;
    if (!d) { if (open) $("#settingsModal").hidden = true; return; }
    const page = history.state.settingsPage;
    trail[d] = page;
    if (!open) openSettings(page, true);
    else if (page !== currentPage) showPage(page, true);
  }

  // Connections' list: one row per app, with where it stands.
  const parentOf = (page) => { const p = page && document.querySelector('#settingsModal .settings-page[data-page="' + page + '"]'); return (p && p.dataset.parent) || ""; };
  function renderConnectionRows() {
    const C = window.LifeLogConnections;
    if (!C) return;
    const pay = $("#paymentsGroup"), payRow = $("#paymentsRow");
    if (pay && payRow) payRow.hidden = pay.hidden;
    document.querySelectorAll("#settingsModal [data-conn-status]").forEach((n) => {
      const st = C.status(n.dataset.connStatus);
      n.textContent = st.text;
      n.dataset.tone = st.tone || "";
    });
  }

  // True when it stepped back to the list, so whoever asked (Escape, back)
  // knows not to close Settings as well.
  function settingsBack() {
    if ($("#settingsModal").hidden || !currentPage) return false;
    const parent = parentOf(currentPage);
    if (parent) { stepTo(parent); return true; }
    if (!onePane()) return false;
    stepTo("");
    return true;
  }

  // Settings → Desktop → Data folder (Windows): what the shell is using
  // now, read fresh each time the page fills.
  let dataFolderNow = null;
  async function fillDataFolder() {
    const D = window.LifeLogPlatform && window.LifeLogPlatform.desktop && window.LifeLogDesktop;
    const f = D && D.dataFolder ? await D.dataFolder() : null;
    dataFolderNow = f;
    $("#dataFolderGroup").hidden = !f;
    if (!f) return;
    $("#dataFolderMode").value = f.mode;
    $("#dataFolderPath").textContent = f.dir;
    $("#dataFolderOldRow").hidden = !f.old;
    $("#dataFolderOldPath").textContent = f.old || "";
    $("#dataFolderNote").hidden = !f.note;
    $("#dataFolderNote").textContent = f.note || "";
  }

  // ---------- the line under each row ----------
  // A few words on what the page holds, not where things stand (2026-11-13,
  // Daniel: the old status lines ran to two lines and said too much). Only
  // something that needs you still shows: sync off or broken, errors recorded.
  const ABOUT_ROW = {
    sync: i18n.t("Keep your devices in step"),
    io: i18n.t("Back up or bring data in"),
    history: i18n.t("Undo saves, restore deleted"),
    lock: i18n.t("A PIN to open the app"),
    desktop: i18n.t("Startup, tray and data folder"),
    notifications: i18n.t("Reminders and alerts"),
    appearance: i18n.t("Theme, font and layout"),
    tabs: i18n.t("Show, hide and order tabs"),
    keyboard: i18n.t("Shortcuts"),
    media: i18n.t("Keys for covers and details"),
    imports: i18n.t("Steam, AniList, Hardcover, Stremio, Waypage, Trello, Health Connect"),
    releases: i18n.t("Upcoming release checks"),
  };

  const plural = (n, one, many) => n + " " + (n === 1 ? one : many);

  function statusOf(page) {
    if (page === "sync" && !Storage.githubConnected && !Storage.phoneBackup.on && !(window.LifeLogDrive && window.LifeLogDrive.on)) {
      if (Storage.fileName && Storage.needsReconnect) return { text: i18n.t("The backup file needs permission again"), tone: "warn" };
      if (!Storage.fileName) return { text: i18n.t("Not synced — on this device only"), tone: "warn" };
    }
    if (page === "about") {
      const n = window.Keel && window.Keel.errlog ? window.Keel.errlog.list().length : 0;
      return n ? { text: i18n.tn(n, "Version {version} · {n} error recorded", "Version {version} · {n} errors recorded", { version: APP_VERSION }), tone: "warn" }
        : { text: i18n.t("Version {version} · what's new, credits", { version: APP_VERSION }) };
    }
    return ABOUT_ROW[page] ? { text: ABOUT_ROW[page] } : null;
  }

  function updateStatuses() {
    document.querySelectorAll("#settingsHome [data-status]").forEach((node) => {
      let s = null;
      try { s = statusOf(node.dataset.status); } catch (e) { /* a status line is never worth an error */ }
      node.textContent = s ? s.text : "";
      node.dataset.tone = (s && s.tone) || "";
    });
  }

  // ---------- search ----------
  // Read off the pages themselves rather than kept as a list here, so a
  // control added to a page is findable without anyone remembering to say so.
  // What a person reads: group headings, each row's title, action rows, and
  // a row's small print, buttons and choices (search "nord" and Color scheme
  // comes up; "csv" finds the Export rows). Not the hints — they'd match half
  // the words in the language. The lists that rows are drawn into (tab
  // switches, history, categories) are data, not settings, and are skipped.
  const DYNAMIC = "#tabToggles, #mediaCatRows, #historyList, #trashList, #homeSectionRows";
  const VIEW_NAMES = { home: i18n.t("Home"), timeline: i18n.t("Timeline"), backlog: i18n.t("Backlog"), finance: i18n.t("Ledger"), habits: i18n.t("Habits"), notes: i18n.t("Notebook") };
  // Habits is a mode of the Notes tab, but its options are its own.
  const viewKey = (view) => (view === "notes" && state.notesMode === "habits" ? "habits" : view);
  const squash = (t) => (t || "").replace(/\s+/g, " ").replace(/[…:]+\s*$/, "").trim();
  const shownIn = (n, root) => { for (let x = n; x && x !== root; x = x.parentElement) if (x.hidden) return false; return true; };

  function searchEntries() {
    const out = [];
    const add = (root, where, go) => {
      for (const n of root.querySelectorAll(".sgroup-label, .sitem")) {
        if (n.closest(DYNAMIC) || !shownIn(n, root)) continue;
        const title = n.querySelector(".sitem-title");
        const text = squash(title ? title.textContent : n.matches(".sitem-stack") ? "" : n.textContent);
        if (!text) continue;
        const group = n.closest(".sgroup");
        const head = group && !n.matches(".sgroup-label") && group.querySelector(".sgroup-label");
        const extra = [...n.querySelectorAll(".sitem-sub, option, .btn")].map((o) => o.textContent).join(" ");
        out.push({ text, where: head && squash(head.textContent) !== text ? where + " → " + squash(head.textContent) : where, go, el: n, extra });
      }
    };
    document.querySelectorAll("#settingsModal .settings-page").forEach((p) => {
      out.push({ text: p.dataset.title, where: i18n.t("Settings"), go: { page: p.dataset.page }, el: null, extra: p.dataset.keywords || "" });
      add(p, p.dataset.title, { page: p.dataset.page });
    });
    document.querySelectorAll("#viewOptionsModal [data-for]").forEach((sec) => {
      const view = sec.dataset.for.split(" ")[0];
      const where = i18n.t("{views} → View", { views: i18n.join(sec.dataset.for.split(" ").map((v) => VIEW_NAMES[v])) });
      add(sec, where, { view });
    });
    return out;
  }

  function searchSettings(query) {
    const words = query.toLowerCase().split(/\s+/).filter(Boolean);
    if (!words.length) return [];
    const seen = new Set();
    const hits = [];
    for (const e of searchEntries()) {
      const title = e.text.toLowerCase();
      const hay = title + " " + e.where.toLowerCase() + " " + e.extra.toLowerCase();
      if (!words.every((w) => hay.includes(w))) continue;
      const key = e.text + "|" + e.where;
      if (seen.has(key)) continue;
      seen.add(key);
      const score = title.startsWith(words[0]) ? 0 : words.every((w) => title.includes(w)) ? 1 : 2;
      hits.push({ ...e, score });
    }
    return hits.sort((a, b) => a.score - b.score).slice(0, 30);
  }

  function highlight(text, query) {
    const frag = document.createDocumentFragment();
    const w = query.trim().split(/\s+/)[0] || "";
    const i = w ? text.toLowerCase().indexOf(w.toLowerCase()) : -1;
    if (i < 0) { frag.appendChild(document.createTextNode(text)); return frag; }
    frag.appendChild(document.createTextNode(text.slice(0, i)));
    frag.appendChild(el("mark", "", text.slice(i, i + w.length)));
    frag.appendChild(document.createTextNode(text.slice(i + w.length)));
    return frag;
  }

  function renderSearch() {
    const q = $("#settingsSearch").value;
    const out = $("#settingsResults");
    const searching = !!q.trim();
    $("#settingsHome").hidden = searching;
    out.hidden = !searching;
    out.innerHTML = "";
    if (!searching) return;
    const hits = searchSettings(q);
    out.appendChild(el("div", "sgroup-label", hits.length ? i18n.tn(hits.length, "{n} result", "{n} results") : i18n.t("No results")));
    const card = el("div", "sgroup-card");
    if (!hits.length) card.appendChild(el("p", "srow-empty", i18n.t("Nothing matches. Try “key”, “sync” or “theme”.")));
    for (const h of hits) {
      const row = el("button", "srow srow-result");
      row.type = "button";
      const text = el("span", "srow-text");
      const title = el("span", "srow-title");
      title.appendChild(highlight(h.text, q));
      text.appendChild(title);
      text.appendChild(el("span", "srow-status", h.where));
      row.appendChild(text);
      row.appendChild(el("span", "srow-chev", "›"));
      row.onclick = () => goToResult(h);
      card.appendChild(row);
    }
    out.appendChild(card);
  }

  function flash(node) {
    if (!node) return;
    const d = node.closest("details");
    if (d) d.open = true;
    const target = node;
    target.scrollIntoView({ block: "center", behavior: prefersReducedMotion() ? "auto" : "smooth" });
    target.classList.remove("search-hit");
    void target.offsetWidth;
    target.classList.add("search-hit");
    setTimeout(() => target.classList.remove("search-hit"), 1600);
    // A phone would open its keyboard over the thing you just found.
    const field = node.matches("label") ? node.querySelector("input:not([type=checkbox]), select") : null;
    if (field && !onePane()) field.focus({ preventScroll: true });
  }

  function goToResult(h) {
    if (h.go.view) {
      closeSettings();
      openViewOptions(h.go.view);
    } else {
      showPage(h.go.page);
    }
    flash(h.el);
  }

  // ---------- a view's own options (the View button) ----------
  const hasViewOptions = (view) => !!document.querySelector('#viewOptionsModal [data-for~="' + view + '"]');

  function fillViewOptions() {
    $("#monthMin").value = state.visual.monthMinWidth;
    $("#monthMax").value = state.visual.monthMaxWidth;
    $("#currency").value = state.data.settings.currency;
    $("#timelineLayout").value = state.visual.timelineLayout || "list";
    $("#calendarReleases").value = state.visual.calendarReleases || "show";
    $("#backlogLayout").value = state.visual.backlogLayout || "list";
    $("#timelineCoverSize").value = state.visual.timelineCoverSize || "small";
    $("#backlogCoverSize").value = state.visual.backlogCoverSize || "big";
    $("#backlogSummaries").value = state.visual.backlogSummaries || "show";
    $("#ledgerMonthSummary").value = state.visual.ledgerMonthSummary || "show";
    $("#autoRates").value = state.visual.autoRates;
    $("#autoMediaSearch").value = state.visual.autoMediaSearch;
    $("#timelineMonthSummary").value = state.visual.timelineMonthSummary || "hide";
    $("#backlogCounts").value = state.visual.backlogCounts;
    $("#outTodaySheet").value = state.visual.outTodaySheet || "show";
    $("#habitsLeftPanel").value = state.visual.habitsLeftPanel || "show";
    $("#noteLineNumbers").value = state.visual.noteLineNumbers || "off";
    $("#noteTextSize").value = state.visual.noteTextSize || "medium";
    $("#noteOpenIn").value = state.visual.noteOpenIn || "read";
    $("#noteTrelloGroup").value = state.visual.noteTrelloGroup === "on" ? "on" : "off";
    // Only offered once a Trello list syncs.
    $("#noteTrelloGroupRow").hidden = !(state.data.notes || []).some((n) => window.LifeLogTrello && window.LifeLogTrello.linked(n));
    if (window.LifeLogHome) window.LifeLogHome.fillViewOptions();
    const A = window.LifeLogAlerts;
    const alertsHere = !!(A && A.available());
    $("#releaseAlertsRow").hidden = !alertsHere;
    // The Notifications page (0.278.0) only exists where something can ring.
    $("#notificationsRow").hidden = !alertsHere;
    if (alertsHere) {
      const sel = $("#releaseAlerts");
      if (!sel.options.length) for (const [v, label] of A.RELEASE_MODES) sel.appendChild(el("option", null, label)).value = v;
      sel.value = A.releaseMode();
      $("#notifyHabits").checked = !!(window.LifeLogReminders && window.LifeLogReminders.isOn());
      $("#notifyCharges").checked = A.kindOn("charges");
      $("#notifyPrices").checked = A.kindOn("prices");
      $("#notifyTargets").checked = A.kindOn("targets");
      $("#notifyTasks").checked = A.kindOn("tasks");
    }
    // The computer app: no Android channels to point at, and Start at
    // login in their place.
    const D = window.LifeLogPlatform && window.LifeLogPlatform.desktop && window.LifeLogDesktop;
    $("#desktopNotifHint").hidden = !D;
    $("#desktopRow").hidden = !D;
    $("#keyboardRow").hidden = !(window.LifeLogKeys && window.LifeLogKeys.onComputer());
    updateKeysFoot();
    $("#openNotifSettingsBtn").hidden = !!D;
    $("#testNotifBtn").hidden = !D;
    if (D) {
      $("#notifyLede").textContent = i18n.t("What this computer may ring, while LifeLog is open or in the tray.");
      D.startsAtLogin().then((on) => {
        $("#startAtLogin").checked = !!on;
        $("#startAtLogin").disabled = on == null;
        $("#loginOpensRow").hidden = !on;
      });
      $("#loginOpens").value = D.prefs().loginOpens;
      $("#closeToTray").checked = D.prefs().closeToTray;
    }
    fillDataFolder();
    // The background refresh (0.279.0): Android only, and only an APK
    // that has the job.
    const Wg = window.LifeLogWidgets;
    const bgHere = !!(Wg && Wg.backgroundAvailable && Wg.backgroundAvailable());
    $("#backgroundRefreshRow").hidden = !bgHere;
    if (bgHere) {
      const sel = $("#backgroundRefresh");
      if (!sel.options.length) for (const [v, label] of Wg.BACKGROUND_CHOICES) sel.appendChild(el("option", null, label)).value = v;
      sel.value = String(Wg.backgroundMinutes());
    }
    $("#backlogFoldEa").value = state.visual.backlogFoldEa;
    $("#backlogFoldUnreleased").value = state.visual.backlogFoldUnreleased;
    $("#backlogFoldDropped").value = state.visual.backlogFoldDropped;
  }

  // Opened from a search result for another tab, it goes to that tab first:
  // the options are for seeing their effect, which needs the list under them.
  function openViewOptions(view) {
    view = view || viewKey(state.view);
    if (!hasViewOptions(view)) return;
    if (view === "habits") {
      if (viewKey(state.view) !== "habits") {
        state.notesMode = "habits";
        if (state.view !== "notes" && switchToView) switchToView("notes"); else render();
      }
    } else if (view !== state.view && switchToView) switchToView(view);
    fillViewOptions();
    $("#viewOptionsTitle").textContent = (VIEW_NAMES[view] ? i18n.t("{view} view", { view: VIEW_NAMES[view] }) : i18n.t("View"));
    document.querySelectorAll("#viewOptionsModal [data-for]").forEach((sec) => {
      sec.hidden = !sec.dataset.for.split(" ").includes(view);
    });
    $("#viewOptionsModal").hidden = false;
  }
  function closeViewOptions() { $("#viewOptionsModal").hidden = true; }

  function syncViewOptionsButton(view) {
    const b = $("#viewOptionsBtn");
    if (b) b.hidden = !hasViewOptions(viewKey(view));
  }

  function renderMediaCatRows() {
    const container = $("#mediaCatRows");
    if (!container) return;
    container.innerHTML = "";
    const sources = window.LifeLogJournal.MEDIA_SOURCE_OPTIONS;
    // Fallback dropdown offers every source (minus whatever's picked as
    // primary and minus Steam, which has no search to fall back to/from —
    // manual App ID only) — no restriction to "compatible" types, so it's
    // on you to leave it at "No fallback" for a category where a second
    // source doesn't make sense (e.g. Movies, until something else covers TMDB).
    // The "+ Steam + GG.deals" combos are offered here too: a match found by
    // the fallback wants a Steam App ID just as much as one found by the
    // primary, and excluding them only meant a games fallback quietly
    // produced items with no store link and no price.
    const fallbackSources = sources.filter((s) => s.value && s.value !== "steam");
    if (!state.data.categories.length) {
      container.appendChild(el("p", "muted", i18n.t("No categories yet — add categories first.")));
      return;
    }
    for (const cat of state.data.categories) {
      const row = el("div", "media-cat-row");
      row.appendChild(el("span", "media-cat-name", cat.name));

      const selWrap = el("div", "media-cat-sels");
      const sel = el("select", "media-cat-sel");
      sources.forEach((s) => {
        const opt = el("option", null, s.label);
        opt.value = s.value;
        if ((state.data.settings.mediaCategorySources || {})[cat.name] === s.value) opt.selected = true;
        sel.appendChild(opt);
      });

      const fallbackSel = el("select", "media-cat-sel media-cat-fallback");
      const noneOpt = el("option", null, i18n.t("No fallback"));
      noneOpt.value = "";
      fallbackSel.appendChild(noneOpt);
      fallbackSources.forEach((s) => {
        const opt = el("option", null, s.label);
        opt.value = s.value;
        if ((state.data.settings.mediaCategoryFallbackSources || {})[cat.name] === s.value) opt.selected = true;
        fallbackSel.appendChild(opt);
      });

      sel.onchange = async () => {
        if (!state.data.settings.mediaCategorySources) state.data.settings.mediaCategorySources = {};
        state.data.settings.mediaCategorySources[cat.name] = sel.value;
        await persist();
      };
      fallbackSel.onchange = async () => {
        if (!state.data.settings.mediaCategoryFallbackSources) state.data.settings.mediaCategoryFallbackSources = {};
        state.data.settings.mediaCategoryFallbackSources[cat.name] = fallbackSel.value;
        await persist();
      };

      // Labelled rather than joined by an arrow: two selects side by side
      // don't fit a phone without cutting the source names off.
      for (const [text, select] of [[i18n.t("Source"), sel], [i18n.t("Fallback"), fallbackSel]]) {
        const pick = el("label", "media-cat-pick");
        pick.appendChild(el("span", "media-cat-pick-label", text));
        pick.appendChild(select);
        selWrap.appendChild(pick);
      }
      row.appendChild(selWrap);
      container.appendChild(row);
    }
  }

  // Letterboxd's "Add films to" (0.252.0): not stored, since the import is
  // a one-off; it starts on the category that sounds like films.
  function renderLetterboxdCategoryOptions() {
    const sel = $("#letterboxdCategory");
    if (!sel) return;
    const current = sel.value;
    sel.innerHTML = "";
    state.data.categories.forEach((cat) => { const opt = el("option", null, cat.name); opt.value = cat.name; sel.appendChild(opt); });
    const guess = state.data.categories.find((c) => /film|movie|cinema/i.test(c.name));
    if (current && state.data.categories.some((c) => c.name === current)) sel.value = current;
    else if (guess) sel.value = guess.name;
  }
  function renderSteamWishlistCategoryOptions() {
    renderLetterboxdCategoryOptions();
    const sel = $("#steamWishlistCategory");
    if (!sel) return;
    const current = state.data.settings.steam?.wishlistCategory || "";
    const known = state.data.categories.some((c) => c.name === current);
    sel.innerHTML = "";
    // With no category set, or one that's gone, the box says so rather than
    // showing the first category as if it were chosen: picking that one
    // then changed nothing, and the sync refused (or once, made the old one
    // again).
    if (!known) sel.appendChild(new Option(i18n.t("Pick a category to start"), ""));
    state.data.categories.forEach((cat) => {
      const opt = el("option", null, cat.name);
      opt.value = cat.name;
      sel.appendChild(opt);
    });
    sel.value = known ? current : "";
  }

  function showAniListTokenState(text) {
    const a = state.data.settings.anilist || {};
    $("#anilistTokenState").textContent = text || (a.token ? i18n.t("Signed in — changes here go to AniList") : i18n.t("Not signed in — AniList is only read"));
  }
  // Fills one of the two AniList category selects. Unlike the Steam picker,
  // each leads with a "Don't import" blank option so a user can sync only
  // anime, only manga, or both.
  function renderAniListCategoryOptions(selId, current) {
    const sel = $(selId);
    if (!sel) return;
    const cur = current || sel.value;
    sel.innerHTML = "";
    const none = el("option", null, i18n.t("Don't import"));
    none.value = "";
    sel.appendChild(none);
    state.data.categories.forEach((cat) => {
      const opt = el("option", null, cat.name);
      opt.value = cat.name;
      sel.appendChild(opt);
    });
    sel.value = (cur && state.data.categories.some((c) => c.name === cur)) ? cur : "";
  }

  // A card per tab: its row, and its modes' rows indented under it. Built
  // rather than written into index.html because the modes are VIEW_MODES'
  // business and a second copy of that list here would be one waiting to
  // disagree with it — the Backlog's three came from backlog.js.
  //
  // Each row has ↑ ↓ to move it (0.188.0), and each mode a ★ for the one the
  // tab opens on. With three modes that's always the middle one (app.js's
  // landingMode), so starring an end mode moves it into the middle and
  // moving the modes around moves the star with whatever lands there.
  function renderTabToggles() {
    const wrap = $("#tabToggles");
    if (!wrap) return;
    wrap.innerHTML = "";
    const offViews = state.visual.disabledViews || [];
    const offModes = state.visual.disabledModes || {};
    const tabs = viewToggles();

    const iconBtn = (cls, icon, label, disabled, onclick) => {
      const b = el("button", "btn btn-icon tab-order-btn " + cls);
      const [name, fill] = icon.split(" ");
      b.appendChild(ico(name, fill));
      b.type = "button";
      b.title = label;
      b.setAttribute("aria-label", label);
      b.disabled = disabled;
      b.onclick = onclick;
      return b;
    };
    const row = (cls, label, sub) => {
      const r = el("div", "sitem " + cls);
      const text = el("span", "sitem-text");
      text.appendChild(el("span", "sitem-title", label));
      if (sub) text.appendChild(el("span", "sitem-sub", sub));
      r.appendChild(text);
      return r;
    };
    const toggle = (label, checked, disabled, onchange) => {
      const box = document.createElement("input");
      box.type = "checkbox";
      box.className = "switch";
      box.checked = checked;
      box.disabled = disabled;
      box.setAttribute("aria-label", label);
      box.onchange = () => onchange(box.checked);
      return box;
    };

    tabs.forEach(([view, label, modes, landing], ti) => {
      const viewOn = !offViews.includes(view);
      const card = el("div", "sgroup-card");
      const r = row("tab-toggle-view", label);
      r.appendChild(iconBtn("tab-up", "arrow-up", i18n.t("Move {tab} left", { tab: label }), ti === 0, () => moveView(view, -1)));
      r.appendChild(iconBtn("tab-down", "arrow-down", i18n.t("Move {tab} right", { tab: label }), ti === tabs.length - 1, () => moveView(view, 1)));
      r.appendChild(toggle(i18n.t("Show {tab}", { tab: label }), viewOn, false, (on) => setViewEnabled(view, on)));
      card.appendChild(r);

      if (modes.length) {
        const sub = el("div", "tab-toggle-modes");
        modes.forEach(([id, modeLabel], mi) => {
          const modeOn = !(offModes[view] || []).includes(id);
          const isDefault = id === landing && modes.length > 1;
          const m = row("tab-toggle-mode" + (isDefault ? " is-default" : ""), modeLabel, isDefault ? i18n.t("Opens here") : "");
          const star = iconBtn("mode-default", isDefault ? "star is-fill" : "star",
            isDefault ? i18n.t("{tab} opens on {mode}", { tab: label, mode: modeLabel }) : i18n.t("Open {tab} on {mode}", { tab: label, mode: modeLabel }),
            !viewOn || !modeOn || modes.length < 2, () => setDefaultMode(view, id));
          star.setAttribute("aria-pressed", String(isDefault));
          m.appendChild(star);
          m.appendChild(iconBtn("mode-up", "arrow-up", i18n.t("Move {mode} earlier", { mode: modeLabel }), mi === 0, () => moveMode(view, id, -1)));
          m.appendChild(iconBtn("mode-down", "arrow-down", i18n.t("Move {mode} later", { mode: modeLabel }), mi === modes.length - 1, () => moveMode(view, id, 1)));
          // A mode of a tab you've turned off is not a separate decision —
          // greyed rather than hidden, so turning the tab back on shows you
          // what its modes were still set to.
          m.appendChild(toggle(i18n.t("Show {tab}", { tab: modeLabel }), modeOn, !viewOn, (on) => setModeEnabled(view, id, on)));
          sub.appendChild(m);
        });
        card.appendChild(sub);
      }
      wrap.appendChild(card);
    });
  }

  const swap = (list, a, b) => { const out = list.slice(); [out[a], out[b]] = [out[b], out[a]]; return out; };

  function moveView(view, delta) {
    const order = viewToggles().map(([v]) => v);
    const i = order.indexOf(view);
    if (i < 0 || !order[i + delta]) return;
    state.visual.viewOrder = swap(order, i, i + delta);
    commitToggles();
  }

  const modeOrderOf = (view) => ((viewToggles().find(([v]) => v === view) || [])[2] || []).map(([id]) => id);
  const onModesOf = (view, order) => order.filter((id) => !((state.visual.disabledModes || {})[view] || []).includes(id));

  function saveModeOrder(view, order) {
    state.visual.modeOrder = { ...(state.visual.modeOrder || {}), [view]: order };
    // Three modes open on the middle one; saying so keeps the choice if one
    // of them is later turned off and the rule stops applying.
    const on = onModesOf(view, order);
    if (on.length === 3) state.visual.defaultModes = { ...(state.visual.defaultModes || {}), [view]: on[1] };
  }

  function moveMode(view, id, delta) {
    const order = modeOrderOf(view);
    const i = order.indexOf(id);
    if (i < 0 || !order[i + delta]) return;
    saveModeOrder(view, swap(order, i, i + delta));
    commitToggles();
  }

  function setDefaultMode(view, id) {
    const order = modeOrderOf(view);
    const on = onModesOf(view, order);
    if (on.length === 3 && on[1] !== id) saveModeOrder(view, swap(order, order.indexOf(id), order.indexOf(on[1])));
    state.visual.defaultModes = { ...(state.visual.defaultModes || {}), [view]: id };
    commitToggles();
  }

  // The last tab cannot be turned off, and the last mode of a tab cannot
  // either. Enforced here rather than only in app.js's fallbacks, so the
  // answer is a message saying why instead of a checkbox that silently
  // un-ticks itself.
  function setViewEnabled(view, on) {
    const off = new Set(state.visual.disabledViews || []);
    if (on) off.delete(view); else off.add(view);
    if (off.size >= viewToggles().length) {
      toast(i18n.t("Something has to be on screen — keep at least one tab"), true);
      renderTabToggles();
      return;
    }
    state.visual.disabledViews = [...off];
    commitToggles();
  }

  function setModeEnabled(view, mode, on) {
    const all = (viewToggles().find((t) => t[0] === view) || [])[2] || [];
    const map = { ...(state.visual.disabledModes || {}) };
    const off = new Set(map[view] || []);
    if (on) off.delete(mode); else off.add(mode);
    if (off.size >= all.length) {
      toast(i18n.t("A tab needs at least one of its modes"), true);
      renderTabToggles();
      return;
    }
    if (off.size) map[view] = [...off]; else delete map[view];
    state.visual.disabledModes = map;
    commitToggles();
  }

  function commitToggles() {
    saveVisualSettings(state.visual);
    // Where you are may no longer exist; app.js owns that question.
    settleDisabled();
    renderTabToggles();
    render();
  }

  // Each key's status beside its title (Settings → Media lookups): one small
  // request per key, asked when the page opens and again a moment after a key
  // or the proxy changes. A working key is remembered for ten minutes, so
  // stepping in and out of the page doesn't ask again; a failing one is asked
  // every time, so a service coming back up shows as soon as you look.
  const KEY_KINDS = ["rawg", "tmdb", "ggdeals", "steamgriddb", "igdb", "hardcover", "nyt", "tiingo"];
  const KEY_STATUS_ICONS = { ok: "check", bad: "x", warn: "triangle-alert", down: "triangle-alert", checking: "loader-circle" };
  const keyWorks = new Map();
  const keyAsk = {};
  const keyTimers = {};
  function paintKeyStatus(kind, r) {
    const n = document.querySelector('[data-key-status="' + kind + '"]');
    if (!n) return;
    n.hidden = !r;
    if (!r) return;
    n.className = "key-status key-" + r.state;
    n.title = r.detail || "";
    window.LifeLogIcons.setLabel(n, KEY_STATUS_ICONS[r.state], r.label);
  }
  async function checkMediaKey(kind) {
    if (!window.LifeLogMedia || !window.LifeLogMedia.checkKey) return;
    const key = String((state.data.settings.mediaKeys || {})[kind] || "").trim();
    const proxy = window.LifeLogPlatform.steamProxy(state.data.settings.steam?.proxyUrl);
    const ask = keyAsk[kind] = (keyAsk[kind] || 0) + 1;
    if (!key) { paintKeyStatus(kind, null); return; }
    const keys = state.data.settings.mediaKeys || {};
    const id = kind + "|" + key + "|" + proxy + (kind === "igdb" ? "|" + String(keys.igdbSecret || "").trim() : "");
    const seen = keyWorks.get(id);
    if (seen && Date.now() - seen < 10 * 60 * 1000) { paintKeyStatus(kind, { state: "ok", label: i18n.t("Working"), detail: i18n.t("The key works") }); return; }
    paintKeyStatus(kind, { state: "checking", label: i18n.t("Checking"), detail: "" });
    let r;
    try { r = await window.LifeLogMedia.checkKey(kind, key, proxy, keys); }
    catch (e) { r = { state: "down", label: i18n.t("Can't reach"), detail: "" }; }
    if (ask !== keyAsk[kind]) return;
    if (r && r.state === "ok") keyWorks.set(id, Date.now());
    paintKeyStatus(kind, r);
  }
  function checkMediaKeySoon(kind) {
    clearTimeout(keyTimers[kind]);
    keyAsk[kind] = (keyAsk[kind] || 0) + 1;
    paintKeyStatus(kind, null);
    keyTimers[kind] = setTimeout(() => checkMediaKey(kind), 900);
  }

  function updateMediaSettings() {
    if (!$("#rawgKey")) return;
    $("#rawgKey").value = state.data.settings.mediaKeys?.rawg || "";
    $("#tmdbKey").value = state.data.settings.mediaKeys?.tmdb || "";
    $("#ggdealsKey").value = state.data.settings.mediaKeys?.ggdeals || "";
    $("#steamgriddbKey").value = state.data.settings.mediaKeys?.steamgriddb || "";
    $("#igdbClientId").value = state.data.settings.mediaKeys?.igdb || "";
    $("#igdbSecret").value = state.data.settings.mediaKeys?.igdbSecret || "";
    $("#hardcoverKey").value = state.data.settings.mediaKeys?.hardcover || "";
    $("#nytKey").value = state.data.settings.mediaKeys?.nyt || "";
    $("#tiingoKey").value = state.data.settings.mediaKeys?.tiingo || "";
    $("#steamProxyUrl").value = state.data.settings.steam?.proxyUrl || "";
    const direct = !!(window.LifeLogPlatform && window.LifeLogPlatform.steamDirect);
    $("#steamProxyHint").hidden = direct;
    $("#steamDirectHint").hidden = !direct;
    $("#steamId64").value = state.data.settings.steam?.steamId || "";
    $("#steamApiKey").value = state.data.settings.steam?.apiKey || "";
    $("#steamAutoSyncDays").value = state.data.settings.steam?.autoSyncDays || "0";
    const gameTimes = String(state.data.settings.steam?.gameTimes || "30");
    $("#steamGameTimes").value = ["off", "1", "3", "7", "30"].includes(gameTimes) ? gameTimes : "30";
    $("#anilistUserName").value = state.data.settings.anilist?.userName || "";
    $("#anilistAutoSyncDays").value = state.data.settings.anilist?.autoSyncDays || "0";
    $("#anilistClientId").value = state.data.settings.anilist?.clientId || "";
    $("#anilistToken").value = state.data.settings.anilist?.token || "";
    showAniListTokenState();
    $("#releasesAutoRefreshDays").value = state.data.settings.releases?.autoRefreshDays || "0";
    updateSteamRetryUnresolvedButton();
    updateSteamBackfillRawgButton();
    updateRefreshReleasesButton();
    renderSteamWishlistCategoryOptions();
    renderAniListCategoryOptions("#anilistAnimeCategory", state.data.settings.anilist?.animeCategory);
    renderAniListCategoryOptions("#anilistMangaCategory", state.data.settings.anilist?.mangaCategory);
    // Every connection's own screen and its "What comes in" (connections.js).
    if (window.LifeLogConnections) window.LifeLogConnections.renderAll();
    renderMediaCatRows();
  }

  // Shown only while this device is behind the data — the storage line in
  // the topbar ellipses on a phone, and tapping it lands here, so this is
  // where the whole story goes.
  function updateVersionSkew() {
    const behind = versionBehind ? versionBehind() : "";
    $("#versionSkew").hidden = !behind;
    if (!behind) return;
    $("#versionSkewInfo").textContent =
      i18n.t("This device is running LifeLog v{version}, but your data has already been saved by v{newer} on another device.", { version: APP_VERSION, newer: behind });
  }

  // page: open straight onto one (the storage line in the header opens Sync).
  // Otherwise a phone starts on the list and a wider screen on the first page.
  function openSettings(page, fromHistory) {
    $("#settingsSearch").value = "";
    renderSearch();
    ghEditing = false;
    updateVersionSkew();
    updateFileInfo();
    updateGithubInfo();
    updateHistoryPanel();
    $("#ghPollInterval").value = String(state.visual.pollInterval);
    $("#fontFamily").value = state.visual.fontFamily;
    fillDateSettings();
    $("#themeSelect").value = state.visual.theme || "default";
    $("#forceLayout").value = state.visual.forceLayout || "none";
    $("#motionSwitch").checked = state.visual.motion !== "off";
    fillViewOptions();
    renderTabToggles();
    updateMediaSettings();
    updatePrivacySettings();
    if (window.LifeLogNotes) window.LifeLogNotes.updateImagesSetting();
    const wasOpen = !$("#settingsModal").hidden;
    $("#settingsModal").hidden = false;
    showPage(typeof page === "string" ? page : onePane() ? "" : "sync", true);
    if (!fromHistory && (!wasOpen || trail[depth()] !== currentPage)) remember(currentPage);
    updateStatuses();
  }

  // ---------- privacy / app lock settings ----------
  let bioAvailable = false;

  async function updatePrivacySettings() {
    const p = state.privacy;
    $("#privacyEnabled").checked = !!p.enabled;
    $("#privacyGrace").value = String(p.graceMinutes || 0);
    $("#privacyRelock").value = String(p.relockMinutes == null ? 5 : p.relockMinutes);
    $("#privacyBioOnOpen").checked = p.bioOnOpen !== false;
    $("#privacyScreen").checked = !!p.privacyScreen;
    $("#privacyHideWidgets").checked = !!p.hideWidgets;
    // The app switcher and the widgets are the phones'; a browser has neither.
    const native = !!(window.LifeLogPlatform && window.LifeLogPlatform.native);
    $("#privacyPhoneSection").hidden = !native;
    refreshPrivacyUI();

    // Asked each time Settings opens, not cached: someone told to go and add
    // a fingerprint in Android's settings comes back expecting it to work.
    const bio = await biometricState();
    bioAvailable = bio === "available";
    $("#setBioBtn").hidden = !bioAvailable;
    $("#privacyBioUnavailable").hidden = bioAvailable;
    $("#privacyBioUnavailable").textContent = bio === "none-enrolled"
      ? i18n.t("This phone has no fingerprint or face unlock set up — add one in the phone's settings, then come back here.")
      : i18n.t("Fingerprint/Face ID isn't available on this device or browser.");
  }

  function refreshPrivacyUI() {
    $("#privacyPinStatus").textContent = state.privacy.pinHash
      ? i18n.t("A PIN is set on this device.") : i18n.t("No PIN set yet.");
    $("#setPinBtn").textContent = state.privacy.pinHash ? i18n.t("Change PIN") : i18n.t("Set PIN");
    $("#removePinBtn").hidden = !state.privacy.pinHash;

    $("#setBioBtn").disabled = !state.privacy.pinHash;
    $("#setBioBtn").title = state.privacy.pinHash ? "" : i18n.t("Set a PIN first");
    $("#privacyBioStatus").textContent = state.privacy.credentialId
      ? i18n.t("Fingerprint/Face ID is set up on this device.")
      : (state.privacy.pinHash ? i18n.t("Not set up yet.") : i18n.t("Set a PIN first to enable this."));
    $("#removeBioBtn").hidden = !state.privacy.credentialId;
    $("#privacyBioOnOpenRow").hidden = !state.privacy.credentialId;
  }

  function hidePinForm() {
    $("#privacyPinForm").hidden = true;
    $("#setPinBtn").hidden = false;
    $("#savePinBtn").hidden = true;
    $("#cancelPinBtn").hidden = true;
    $("#newPin").value = ""; $("#confirmPin").value = "";
  }

  // ---------- appearance / behavior controls ----------
  function onPollIntervalChange() {
    state.visual.pollInterval = parseInt($("#ghPollInterval").value, 10) || 0;
    saveVisualSettings(state.visual);
    schedulePoll();
  }

  function onLayoutChange() {
    const min = Math.max(80, Math.min(600, parseInt($("#monthMin").value, 10) || 180));
    let max = parseInt($("#monthMax").value, 10);
    if (isNaN(max) || max < 0) max = 0;
    state.visual.monthMinWidth = min;
    state.visual.monthMaxWidth = max;
    saveVisualSettings(state.visual);
    applyMonthLayout();
  }
  function onFontChange() {
    state.visual.fontFamily = $("#fontFamily").value;
    saveVisualSettings(state.visual);
    applyFont();
  }
  function onForceLayoutChange() {
    state.visual.forceLayout = $("#forceLayout").value;
    saveVisualSettings(state.visual);
    applyForceLayout();
  }
  function onMotionChange() {
    state.visual.motion = $("#motionSwitch").checked ? "on" : "off";
    saveVisualSettings(state.visual);
    applyMotion();
  }
  // Week start and date format (0.301.0) sync, unlike the rest of the page:
  // a week that starts on a different day on the phone would count a
  // weekly goal differently from the computer.
  function fillDateSettings() {
    const D = window.LifeLogDates;
    const fill = (sel, choices, value) => {
      sel.replaceChildren(...choices.map((c) => new Option(c.label, String(c.value))));
      sel.value = String(value);
    };
    fill($("#weekStart"), D.weekStartChoices(), D.weekStart());
    fill($("#dateFormat"), D.formatChoices(), D.dateFormat());
  }
  async function onDateSettingChange() {
    const D = window.LifeLogDates;
    state.data.settings.weekStart = D.cleanWeekStart($("#weekStart").value);
    state.data.settings.dateFormat = D.cleanFormat($("#dateFormat").value);
    if (window.LifeLogDateField) window.LifeLogDateField.refresh();
    render();
    if (window.LifeLogWidgets && window.LifeLogWidgets.changed) window.LifeLogWidgets.changed();
    await persist();
  }
  function onThemeChange() {
    state.visual.theme = $("#themeSelect").value;
    saveVisualSettings(state.visual);
    applyTheme();
  }
  function onTimelineCoverSizeChange() {
    state.visual.timelineCoverSize = $("#timelineCoverSize").value;
    saveVisualSettings(state.visual);
    render();
  }
  // List or Covers (0.290.0): per device, like the cover size.
  function onLayoutChange() {
    state.visual.timelineLayout = $("#timelineLayout").value;
    state.visual.calendarReleases = $("#calendarReleases").value;
    state.visual.backlogLayout = $("#backlogLayout").value;
    saveVisualSettings(state.visual);
    render();
  }
  function onBacklogCoverSizeChange() {
    state.visual.backlogCoverSize = $("#backlogCoverSize").value;
    saveVisualSettings(state.visual);
    render();
  }
  function onBacklogSummariesChange() {
    state.visual.backlogSummaries = $("#backlogSummaries").value;
    state.visual.ledgerMonthSummary = $("#ledgerMonthSummary").value;
    state.visual.timelineMonthSummary = $("#timelineMonthSummary").value;
    saveVisualSettings(state.visual);
    render();
  }
  function onMonthSummaryChange() {
    state.visual.ledgerMonthSummary = $("#ledgerMonthSummary").value;
    state.visual.timelineMonthSummary = $("#timelineMonthSummary").value;
    saveVisualSettings(state.visual);
    render();
  }
  function onBacklogCountsChange() {
    state.visual.backlogCounts = $("#backlogCounts").value;
    saveVisualSettings(state.visual);
    render();
  }
  // Clears the per-category folds along with it: they are stored as
  // exceptions to what a setting says a band starts as, so a band you had
  // opened by hand would otherwise ignore the new setting entirely.
  function onBandFoldChange() {
    for (const key of ["backlogFoldEa", "backlogFoldUnreleased", "backlogFoldDropped"]) {
      state.visual[key] = $("#" + key).value;
    }
    state.bandOpen.clear();
    saveVisualSettings(state.visual);
    render();
  }
  function closeSettings() {
    $("#settingsModal").hidden = true;
    if (at) stepBack(at);
  }

  // ---------- storage connections ----------
  async function connectFile() {
    try {
      const name = await Storage.connectFile(state.data);
      refreshStorageStatus();
      updateFileInfo();
      toast(Storage.githubConnected ? i18n.t("Local backup file connected: {file}", { file: name }) : i18n.t("Connected & saved to {file}", { file: name }));
    } catch (e) {
      if (e && e.name === "AbortError") return;
      toast(i18n.t("Couldn't connect file: {error}", { error: e.message || e }), true);
    }
  }
  async function reconnectFile() {
    const ok = await Storage.reconnect();
    if (ok) {
      const fresh = await (await Storage.load()).data; // re-read from file
      if (fresh) { state.data = normalize(fresh); afterDataChange(); }
      await persist();
      refreshStorageStatus(); updateFileInfo();
      toast(i18n.t("Reconnected"));
    } else toast(i18n.t("Permission denied"), true);
  }
  async function disconnectFile() {
    await Storage.disconnect();
    refreshStorageStatus();
    updateFileInfo();
    toast(Storage.githubConnected ? i18n.t("Local backup file disconnected (GitHub still syncing)") : i18n.t("Local file disconnected (browser storage only)"));
  }

  async function connectGithub() {
    const token = $("#ghToken").value.trim();
    if (!token) { toast(i18n.t("Paste your access token"), true); return; }
    // A whole setup link, pasted where the token goes. A link opens a
    // browser, which is fine for joining in a browser and no use at all for
    // the Android app — it has no address bar to open one in. The token box
    // is where people already paste things, so it takes either.
    const setup = Storage.readSetup(token);
    if (setup) return connectGithubFrom(() => Storage.connectSetup(setup, state.data), { join: true });
    // Repo is optional (Advanced); blank → owner derived from token, repo = lifelog-data.
    let owner = "", repo = "";
    const repoRaw = $("#ghRepo").value.trim();
    if (repoRaw) {
      const m = repoRaw.match(/^([^/\s]+)\/([^/\s]+?)(?:\.git)?$/);
      if (!m) { toast(i18n.t("Advanced repo must be owner/repo"), true); return; }
      owner = m[1]; repo = m[2];
    }
    const cfg = {
      owner: owner, repo: repo,
      path: $("#ghPath").value.trim() || "lifelog.json",
      branch: $("#ghBranch").value.trim() || "main",
      token: token,
    };
    return connectGithubFrom(() => Storage.connectGithub(cfg, state.data));
  }

  async function connectGithubFrom(connect, { join = false } = {}) {
    try {
      toast(i18n.t("Connecting to GitHub…"));
      const res = await connect();
      if (join && res && res.existed && res.data) {
        // A setup link joins; it never asks which copy wins. The question
        // below offers "overwrite it with this device's entries", which on a
        // freshly installed app is zero entries and one mis-tap from wiping
        // the synced log. Both copies are merged with no base instead, so
        // anything either side has is kept — for a new device that is simply
        // the remote, and for one that was used offline first it is both.
        const merged = window.LifeLogMerge.mergeAllSources(null, state.data, normalize(res.data));
        state.data = normalize(merged);
        afterDataChange();
        await persist();
      } else if (res.existed && res.data && Array.isArray(res.data.entries)) {
        const useRemote = confirm(
          i18n.t("That repo already has a log with {theirs} entries.\n\nOK = load it onto this device.\nCancel = overwrite it with this device's {ours} entries.", { theirs: res.data.entries.length, ours: state.data.entries.length })
        );
        if (useRemote) { state.data = normalize(res.data); afterDataChange(); }
        else { await persist(); } // overwrite remote with local
      }
      $("#ghToken").value = "";
      refreshStorageStatus();
      updateGithubInfo(); updateFileInfo(); updateHistoryPanel();
      schedulePoll();
      toast(Storage.fileConnected ? i18n.t("GitHub connected — syncing, file kept as backup") : i18n.t("GitHub connected — syncing here"));
    } catch (e) {
      if (e && e.name === "AbortError") return;
      toast(i18n.t("GitHub: {error}", { error: e.message || e }), true);
    }
  }

  // ---------- scanning a setup QR code (the Android app) ----------
  // The phone's camera opens a QR code's link in the browser, which connects
  // the web copy and leaves the app exactly as it was. Inside the app the
  // code has to be read by the app, so it asks Google's scanner — Play
  // services' own screen, which is why LifeLog needs no camera permission —
  // and hands what it read to the same connect path as a pasted link.
  const scanner = () => (window.LifeLogPlatform && window.LifeLogPlatform.plugin("BarcodeScanner")) || null;

  // The scanner is a Play services module, normally fetched when the app is
  // installed (tools/android-manifest.js). If it isn't there yet, ask for it
  // and wait for the install to finish rather than failing the first scan.
  async function ensureScannerModule(S) {
    // iOS has no Play services: the plugin opens the camera itself (the
    // reason is in Info.plist, see tools/ios-project.js).
    if (window.LifeLogPlatform && window.LifeLogPlatform.ios) return;
    const { available } = await S.isGoogleBarcodeScannerModuleAvailable();
    if (available) return;
    toast(i18n.t("Getting the scanner ready…"));
    await new Promise((resolve, reject) => {
      let handle = null;
      const done = (fn, arg) => { if (handle) handle.remove(); fn(arg); };
      Promise.resolve(S.addListener("googleBarcodeScannerModuleInstallProgress", (ev) => {
        if (ev.state === 4) done(resolve);                          // COMPLETED
        else if (ev.state === 3 || ev.state === 5) done(reject, new Error(i18n.t("The scanner couldn't be installed")));
      })).then((h) => { handle = h; return S.installGoogleBarcodeScannerModule(); }).catch(reject);
    });
  }

  async function scanSetupQr() {
    const S = scanner();
    if (!S) return;
    let text = "";
    try {
      await ensureScannerModule(S);
      const { barcodes } = await S.scan({ formats: ["QR_CODE"] });
      text = String((barcodes && barcodes[0] && (barcodes[0].rawValue || barcodes[0].displayValue)) || "");
    } catch (e) {
      // Backing out of the scanner is a choice, not an error.
      if (/cancel/i.test(String(e && e.message || e))) return;
      toast(i18n.t("Couldn't scan: {error}", { error: e && e.message || e }), true);
      return;
    }
    if (!text) return;
    if (!Storage.readSetup(text)) {
      toast(i18n.t("That QR code isn't a LifeLog setup link — use the one in Settings on a connected device"), true);
      return;
    }
    $("#ghToken").value = text;
    await connectGithub();
  }

  async function disconnectGithub() {
    await Storage.disconnectGithub();
    refreshStorageStatus();
    updateGithubInfo(); updateFileInfo(); updateHistoryPanel();
    schedulePoll();
    toast(Storage.fileConnected ? i18n.t("GitHub disconnected (still saving to local file)") : i18n.t("GitHub disconnected (browser storage only)"));
  }

  // ---------- events ----------
  // Settings-modal DOM wiring; called from app.js's wire(). Journal
  // import/export buttons also live in the Settings modal but are wired
  // from app.js, where those handlers live.
  // The foot of the Settings list names the key for the shortcut list, as
  // you have it, and goes when that key is turned off.
  function updateKeysFoot() {
    const foot = $("#settingsKeysFoot");
    const K = window.LifeLogKeys;
    const combo = K && K.keysFor("help")[0];
    foot.hidden = !combo;
    if (!combo) return;
    const [pre, post] = i18n.t("Press {keys} for keyboard shortcuts").split("{keys}");
    foot.replaceChildren(pre, ...K.parts(combo).flatMap((k, i) => (i ? [" ", el("kbd", null, k)] : [el("kbd", null, k)])), post || "");
  }

  function wire() {
    if (window.LifeLogKeys) {
      window.LifeLogKeys.initUI({
        $: (q) => $(q), el: (...a) => el(...a), toast: (...a) => toast(...a), persist: () => persist(),
        // The tabs as the bar has them, without the ones turned off.
        tabs: () => viewToggles()
          .filter(([v]) => !(state.visual.disabledViews || []).includes(v))
          .map(([view, name, modes]) => ({ view, name, sub: modes.length > 1 ? i18n.t("Again for the next mode") : "" })),
        onChange: () => { updateStatuses(); updateKeysFoot(); },
      });
    }
    $("#restoreSettingsBtn").onclick = () => $("#restoreSettingsInput").click();
    $("#restoreSettingsInput").onchange = (e) => { if (e.target.files[0]) restoreSettingsFromFile(e.target.files[0]); e.target.value = ""; };
    $("#settingsBtn").onclick = openSettings;
    $("#closeSettingsBtn").onclick = closeSettings;
    $("#closeSettingsPageBtn").onclick = closeSettings;
    $("#settingsBackBtn").onclick = () => stepTo(parentOf(currentPage));
    document.querySelectorAll("#settingsModal .settings-page .srow[data-page]").forEach((r) => r.onclick = () => showPage(r.dataset.page));
    document.querySelectorAll("#settingsModal .settings-crumb[data-go]").forEach((b) => b.onclick = () => stepTo(b.dataset.go));
    // A reload lands on whatever entry it was on, with Settings shut.
    if (stateDepth()) history.replaceState(null, "");
    window.addEventListener("popstate", onHistoryStep);
    // A browser steps through history on a mouse's side buttons by itself;
    // the computer app's WebView isn't counted on to, so they're wired here.
    if (window.LifeLogPlatform && window.LifeLogPlatform.desktop) {
      const side = (e) => e.button === 3 || e.button === 4;
      document.addEventListener("mousedown", (e) => { if (side(e)) e.preventDefault(); });
      document.addEventListener("mouseup", (e) => {
        if (!side(e)) return;
        e.preventDefault();
        if (e.button === 3) history.back(); else history.forward();
      });
    }
    $("#changelogMoreBtn").onclick = () => renderChangelog(true);
    $("#changelogFold").addEventListener("toggle", (e) => { if (e.target.open) renderChangelog(false); });
    document.querySelectorAll("#settingsHome .srow[data-page]").forEach((r) => r.onclick = () => showPage(r.dataset.page));
    const search = $("#settingsSearch");
    search.oninput = renderSearch;
    search.onkeydown = (e) => {
      // Escape clears a search before it closes anything.
      if (e.key === "Escape" && search.value) { e.stopPropagation(); search.value = ""; renderSearch(); }
      if (e.key === "Enter") { const first = $("#settingsResults .srow-result"); if (first) first.click(); }
    };
    // A swipe right on a page is back, as on the rest of the phone.
    // requireHorizontal keeps a vertical drag down a long page from counting.
    attachSwipe($("#settingsModal .settings-main"), {
      onLeft: () => {},
      onRight: () => settingsBack(),
      threshold: 60,
      requireHorizontal: true,
    });
    $("#ghSpace").onclick = () => showPage("sync-space");
    $("#ghEditBtn").onclick = () => { ghEditing = true; updateGithubInfo(); $("#ghToken").focus(); };
    $("#viewOptionsBtn").onclick = () => openViewOptions();
    $("#closeViewOptionsBtn").onclick = closeViewOptions;
    $("#connectFileBtn").onclick = connectFile;
    $("#reconnectFileBtn").onclick = reconnectFile;
    $("#disconnectFileBtn").onclick = disconnectFile;
    $("#phoneBackupSwitch").onchange = (e) => setPhoneBackup(e.target.checked);
    wireDrive();
    wireGcal();
    $("#connectBoardsFileBtn").onclick = connectBoardsFile;
    $("#reconnectBoardsFileBtn").onclick = async () => {
      if (await Storage.boards.reconnectFile()) { await window.LifeLogBoards.flush(); toast(i18n.t("Reconnected")); } else toast(i18n.t("Permission denied"), true);
      updateBoardsFileInfo();
    };
    $("#disconnectBoardsFileBtn").onclick = async () => { await Storage.boards.disconnectFile(); updateBoardsFileInfo(); toast(i18n.t("Boards file disconnected")); };
    $("#boardHistoryBtn").onclick = () => window.LifeLogBoards.renderHistory($("#boardHistoryList"), $("#boardHistoryStatus"));
    $("#ghConnectBtn").onclick = connectGithub;
    // Only where there's a scanner to ask: a browser already has the camera.
    $("#ghScanBtn").hidden = !scanner();
    $("#ghScanBtn").onclick = scanSetupQr;
    $("#ghDisconnectBtn").onclick = disconnectGithub;
    $("#eraseDeviceBtn").onclick = eraseDevice;
    $("#historyRefreshBtn").onclick = updateHistoryPanel;
    $("#ghPollInterval").onchange = onPollIntervalChange;
    $("#ghSetupLink").onclick = (e) => e.target.select();
    $("#errLogCopyBtn").onclick = async () => {
      try { await navigator.clipboard.writeText(window.Keel.errlog.asText()); toast(i18n.t("Errors copied")); }
      catch (e) { toast(i18n.t("Couldn't copy — your browser blocked the clipboard"), true); }
    };
    $("#errLogClearBtn").onclick = () => {
      const kept = window.Keel.errlog.list();
      window.Keel.errlog.clear();
      renderErrLog();
      toast(i18n.t("Errors cleared"), false, { label: i18n.t("Undo"), onClick: () => {
        window.Keel.errlog.restore(kept);
        renderErrLog();
      } });
    };
    $("#ghCopyLinkBtn").onclick = async () => {
      const v = $("#ghSetupLink").value;
      try { await navigator.clipboard.writeText(v); toast(i18n.t("Setup link copied")); }
      catch (e) { $("#ghSetupLink").select(); try { document.execCommand("copy"); } catch (_) {} toast(i18n.t("Setup link copied")); }
    };
    $("#monthMin").onchange = onLayoutChange;
    $("#monthMax").onchange = onLayoutChange;
    $("#fontFamily").onchange = onFontChange;
    $("#themeSelect").onchange = onThemeChange;
    $("#weekStart").onchange = onDateSettingChange;
    $("#dateFormat").onchange = onDateSettingChange;
    $("#forceLayout").onchange = onForceLayoutChange;
    const langSel = $("#langSelect");
    [{ code: "", name: i18n.t("System") }, ...i18n.list()].forEach((l) => {
      const o = langSel.appendChild(el("option", null, l.name));
      o.value = l.code;
      if (l.code) o.lang = l.code;
    });
    langSel.value = i18n.choice || "";
    langSel.onchange = () => { if (i18n.set(langSel.value)) location.reload(); };
    $("#motionSwitch").onchange = onMotionChange;
    $("#timelineLayout").onchange = onLayoutChange;
    $("#calendarReleases").onchange = onLayoutChange;
    $("#backlogLayout").onchange = onLayoutChange;
    $("#timelineCoverSize").onchange = onTimelineCoverSizeChange;
    $("#backlogCoverSize").onchange = onBacklogCoverSizeChange;
    $("#backlogSummaries").onchange = onBacklogSummariesChange;
    $("#backlogCounts").onchange = onBacklogCountsChange;
    $("#backlogFoldEa").onchange = onBandFoldChange;
    $("#backlogFoldUnreleased").onchange = onBandFoldChange;
    $("#backlogFoldDropped").onchange = onBandFoldChange;
    $("#ledgerMonthSummary").onchange = onMonthSummaryChange;
    $("#autoRates").onchange = () => {
      state.visual.autoRates = $("#autoRates").value;
      saveVisualSettings(state.visual);
    };
    $("#autoMediaSearch").onchange = () => {
      state.visual.autoMediaSearch = $("#autoMediaSearch").value;
      saveVisualSettings(state.visual);
    };
    $("#timelineMonthSummary").onchange = onMonthSummaryChange;
    for (const [id, key] of [["#noteLineNumbers", "noteLineNumbers"], ["#noteTextSize", "noteTextSize"], ["#noteOpenIn", "noteOpenIn"]]) {
      $(id).onchange = () => {
        state.visual[key] = $(id).value;
        saveVisualSettings(state.visual);
        if (window.LifeLogNotes) window.LifeLogNotes.applyNoteView();
      };
    }
    $("#noteTrelloGroup").onchange = () => {
      state.visual.noteTrelloGroup = $("#noteTrelloGroup").value;
      saveVisualSettings(state.visual);
      render();
    };
    $("#habitsLeftPanel").onchange = () => {
      state.visual.habitsLeftPanel = $("#habitsLeftPanel").value;
      saveVisualSettings(state.visual);
      render();
    };
    $("#currency").onchange = async () => {
      state.data.settings.currency = $("#currency").value;
      render();
      await persist();
    };
    const setMediaKey = async (field, value) => {
      if (!state.data.settings.mediaKeys) state.data.settings.mediaKeys = { ...DEFAULT_SETTINGS.mediaKeys };
      state.data.settings.mediaKeys[field] = value;
      checkMediaKeySoon(field);
      await persist();
    };
    $("#rawgKey").oninput = () => setMediaKey("rawg", $("#rawgKey").value);
    $("#tmdbKey").oninput = () => setMediaKey("tmdb", $("#tmdbKey").value);
    $("#ggdealsKey").oninput = () => setMediaKey("ggdeals", $("#ggdealsKey").value);
    $("#steamgriddbKey").oninput = () => setMediaKey("steamgriddb", $("#steamgriddbKey").value);
    $("#igdbClientId").oninput = () => setMediaKey("igdb", $("#igdbClientId").value.trim());
    $("#hardcoverKey").oninput = () => setMediaKey("hardcover", $("#hardcoverKey").value.trim());
    $("#igdbSecret").oninput = async () => { await setMediaKey("igdbSecret", $("#igdbSecret").value.trim()); checkMediaKeySoon("igdb"); };
    $("#nytKey").oninput = () => setMediaKey("nyt", $("#nytKey").value.trim());
    $("#tiingoKey").oninput = () => setMediaKey("tiingo", $("#tiingoKey").value.trim());

    const setSteamSetting = async (field, value) => {
      if (!state.data.settings.steam) state.data.settings.steam = { ...DEFAULT_SETTINGS.steam };
      state.data.settings.steam[field] = value;
      await persist();
    };
    $("#steamProxyUrl").oninput = () => {
      setSteamSetting("proxyUrl", $("#steamProxyUrl").value.trim());
      ["ggdeals", "steamgriddb", "igdb", "hardcover"].forEach(checkMediaKeySoon);
    };
    $("#steamId64").oninput = () => setSteamSetting("steamId", $("#steamId64").value.trim());
    $("#steamApiKey").oninput = () => setSteamSetting("apiKey", $("#steamApiKey").value.trim());
    $("#steamOwnedSyncBtn").onclick = syncSteamOwned;
    $("#steamWishlistCategory").onchange = () => setSteamSetting("wishlistCategory", $("#steamWishlistCategory").value);
    $("#steamAutoSyncDays").onchange = () => setSteamSetting("autoSyncDays", $("#steamAutoSyncDays").value);
    $("#steamGameTimes").onchange = () => setSteamSetting("gameTimes", $("#steamGameTimes").value);
    $("#steamWishlistSyncBtn").onclick = syncSteamWishlist;
    $("#steamRetryUnresolvedBtn").onclick = retryUnresolvedSteamTitles;
    $("#steamBackfillRawgBtn").onclick = backfillRawgForSteamGames;

    const setAniListSetting = async (field, value) => {
      if (!state.data.settings.anilist) state.data.settings.anilist = { ...DEFAULT_SETTINGS.anilist };
      state.data.settings.anilist[field] = value;
      await persist();
    };
    $("#anilistUserName").oninput = () => setAniListSetting("userName", $("#anilistUserName").value.trim());
    $("#anilistAnimeCategory").onchange = () => setAniListSetting("animeCategory", $("#anilistAnimeCategory").value);
    $("#anilistMangaCategory").onchange = () => setAniListSetting("mangaCategory", $("#anilistMangaCategory").value);
    $("#anilistAutoSyncDays").onchange = () => setAniListSetting("autoSyncDays", $("#anilistAutoSyncDays").value);
    $("#anilistSyncBtn").onclick = syncAniListPlanning;
    $("#anilistClientId").oninput = () => setAniListSetting("clientId", $("#anilistClientId").value.trim());
    $("#anilistSignInBtn").onclick = () => {
      const id = $("#anilistClientId").value.trim();
      if (!/^\d+$/.test(id)) { toast(i18n.t("Paste your AniList client ID first (Settings → Developer on anilist.co)"), true); return; }
      window.open("https://anilist.co/api/v2/oauth/authorize?client_id=" + encodeURIComponent(id) + "&response_type=token", "_blank");
    };
    // A pasted token is checked with AniList before it's kept, so a wrong
    // paste says so here rather than as a failed sync later. The time it was
    // kept is when "added after signing in" starts (see aniListLocalOnly).
    let tokenCheck = 0;
    $("#anilistToken").oninput = async () => {
      const token = $("#anilistToken").value.trim();
      const mine = ++tokenCheck;
      if (!token) { await setAniListSetting("token", ""); showAniListTokenState(); return; }
      showAniListTokenState(i18n.t("Checking…"));
      const who = await window.LifeLogMedia.aniListViewer(token);
      if (mine !== tokenCheck) return;
      if (!who) { showAniListTokenState(window.LifeLogMedia.getLastError() || i18n.t("AniList didn't accept that token")); return; }
      const a = state.data.settings.anilist || (state.data.settings.anilist = { ...DEFAULT_SETTINGS.anilist });
      a.token = token;
      a.connectedAt = new Date().toISOString();
      if (!a.userName) { a.userName = who.name; $("#anilistUserName").value = who.name; }
      await persist();
      showAniListTokenState(i18n.t("Signed in as {name}", { name: who.name }));
      if (who.name.toLowerCase() !== String(a.userName).toLowerCase()) toast(i18n.t("That token is {name}'s, but the username above is {user}", { name: who.name, user: a.userName }), true);
    };

    $("#releasesAutoRefreshDays").onchange = async () => {
      if (!state.data.settings.releases) state.data.settings.releases = { ...DEFAULT_SETTINGS.releases };
      state.data.settings.releases.autoRefreshDays = $("#releasesAutoRefreshDays").value;
      await persist();
    };
    $("#outTodaySheet").onchange = () => {
      state.visual.outTodaySheet = $("#outTodaySheet").value;
      saveVisualSettings(state.visual);
    };
    $("#releaseAlerts").onchange = () => { window.LifeLogAlerts && window.LifeLogAlerts.setReleaseMode($("#releaseAlerts").value); updateStatuses(); };
    $("#notifyHabits").onchange = () => { window.LifeLogReminders && window.LifeLogReminders.setOn($("#notifyHabits").checked); updateStatuses(); };
    $("#notifyCharges").onchange = () => { window.LifeLogAlerts && window.LifeLogAlerts.setKindOn("charges", $("#notifyCharges").checked); updateStatuses(); };
    $("#notifyPrices").onchange = () => { window.LifeLogAlerts && window.LifeLogAlerts.setKindOn("prices", $("#notifyPrices").checked); updateStatuses(); };
    $("#notifyTargets").onchange = () => { window.LifeLogAlerts && window.LifeLogAlerts.setKindOn("targets", $("#notifyTargets").checked); updateStatuses(); };
    $("#notifyTasks").onchange = () => { window.LifeLogAlerts && window.LifeLogAlerts.setKindOn("tasks", $("#notifyTasks").checked); updateStatuses(); };
    $("#backgroundRefresh").onchange = () => { window.LifeLogWidgets && window.LifeLogWidgets.setBackgroundMinutes($("#backgroundRefresh").value); updateStatuses(); };
    $("#startAtLogin").onchange = async () => {
      const box = $("#startAtLogin");
      try { await window.LifeLogDesktop.setStartsAtLogin(box.checked); } catch (e) {
        box.checked = !box.checked;
        toast(i18n.t("Couldn't change that: {error}", { error: (e && e.message) || e }), true);
      }
      $("#loginOpensRow").hidden = !box.checked;
      updateStatuses();
    };
    $("#loginOpens").onchange = () => { window.LifeLogDesktop.setPref("loginOpens", $("#loginOpens").value); updateStatuses(); };
    $("#closeToTray").onchange = () => { window.LifeLogDesktop.setPref("closeToTray", $("#closeToTray").checked); updateStatuses(); };
    $("#dataFolderMode").onchange = async () => {
      const sel = $("#dataFolderMode");
      const D = window.LifeLogDesktop;
      const was = dataFolderNow;
      if (!D || !was) return;
      let custom = "";
      if (sel.value === "custom") {
        try { custom = await D.pickFolder(); } catch (e) { custom = null; }
        if (!custom) { sel.value = was.mode; return; }
      }
      const where = sel.value === "custom" ? custom : sel.value === "lifelog" ? was.lifelog : was.appdata;
      if (!confirm(i18n.t("Move LifeLog's data to {folder}?\n\nLifeLog restarts and copies everything there. The copy where it is now stays until you remove it here.", { folder: where }))) {
        sel.value = was.mode;
        return;
      }
      try {
        if (!(await D.chooseDataFolder(sel.value, custom))) { toast(i18n.t("Already kept there")); fillDataFolder(); }
      } catch (e) {
        sel.value = was.mode;
        toast(i18n.t("Couldn't move it: {error}", { error: (e && e.message) || e }), true);
      }
    };
    $("#dataFolderOpenBtn").onclick = () => {
      window.LifeLogDesktop.openDataFolder().catch((e) => toast(i18n.t("Couldn't open the folder: {error}", { error: (e && e.message) || e }), true));
    };
    $("#dataFolderOldBtn").onclick = async () => {
      if (!dataFolderNow || !dataFolderNow.old) return;
      if (!confirm(i18n.t("Delete the copy at {old}?\n\nIt's what LifeLog had before the move. Your data in {dir} isn't touched.", { old: dataFolderNow.old, dir: dataFolderNow.dir }))) return;
      try {
        await window.LifeLogDesktop.removeOldDataCopy();
        toast(i18n.t("Old copy removed"));
      } catch (e) {
        toast(i18n.t("Couldn't remove it: {error}", { error: (e && e.message) || e }), true);
      }
      fillDataFolder();
    };
    $("#testNotifBtn").onclick = async () => {
      await window.LifeLogDesktop.ringTest();
      toast(i18n.t("Sent. Nothing showed? Check Do not disturb and your system's notification settings"));
    };
    $("#openNotifSettingsBtn").onclick = () => {
      const W = window.LifeLogPlatform && window.LifeLogPlatform.plugin("Widgets");
      if (W && W.openNotificationSettings) W.openNotificationSettings();
    };
    $("#refreshReleasesBtn").onclick = refreshUpcomingReleases;

    $("#privacyEnabled").onchange = async () => {
      const checked = $("#privacyEnabled").checked;
      if (checked && !state.privacy.pinHash) {
        toast(i18n.t("Set a PIN first"), true);
        $("#privacyEnabled").checked = false;
        return;
      }
      if (!checked) {
        $("#privacyEnabled").checked = true; // still on until the PIN says otherwise
        if (!(await checkPin(i18n.t("To stop asking for it when LifeLog opens.")))) return;
        $("#privacyEnabled").checked = false;
      }
      state.privacy.enabled = checked;
      savePrivacySettings();
      applyPrivacyScreen();
      widgetsChanged();
    };
    $("#privacyGrace").onchange = () => {
      state.privacy.graceMinutes = parseInt($("#privacyGrace").value, 10) || 0;
      savePrivacySettings();
    };
    $("#privacyRelock").onchange = () => {
      state.privacy.relockMinutes = parseInt($("#privacyRelock").value, 10) || 0;
      savePrivacySettings();
    };
    $("#privacyBioOnOpen").onchange = () => {
      state.privacy.bioOnOpen = $("#privacyBioOnOpen").checked;
      savePrivacySettings();
    };
    $("#privacyScreen").onchange = () => {
      state.privacy.privacyScreen = $("#privacyScreen").checked;
      savePrivacySettings();
      applyPrivacyScreen();
    };
    $("#privacyHideWidgets").onchange = () => {
      state.privacy.hideWidgets = $("#privacyHideWidgets").checked;
      savePrivacySettings();
      widgetsChanged();
    };
    $("#setPinBtn").onclick = async () => {
      if (!(await checkPin(i18n.t("Then choose a new one.")))) return;
      $("#privacyPinForm").hidden = false;
      $("#setPinBtn").hidden = true;
      $("#savePinBtn").hidden = false;
      $("#cancelPinBtn").hidden = false;
      $("#newPin").focus();
    };
    $("#cancelPinBtn").onclick = hidePinForm;
    $("#savePinBtn").onclick = async () => {
      const a = $("#newPin").value, b = $("#confirmPin").value;
      if (!/^\d{4,8}$/.test(a)) { toast(i18n.t("PIN must be 4–8 digits"), true); return; }
      if (a !== b) { toast(i18n.t("PINs don't match"), true); return; }
      await pinLock.set(a);
      hidePinForm();
      refreshPrivacyUI();
      toast(i18n.t("PIN set"));
    };
    $("#removePinBtn").onclick = async () => {
      const alsoBio = !!state.privacy.credentialId;
      const msg = alsoBio
        ? i18n.t("Remove the PIN from this device? Fingerprint/Face ID requires a PIN fallback, so this will remove that too.")
        : i18n.t("Remove the PIN from this device?");
      if (!confirm(msg)) return;
      if (!(await checkPin(i18n.t("To remove it from this device.")))) return;
      hidePinForm();
      state.privacy.pinHash = null; state.privacy.pinSalt = null; state.privacy.pinKdf = null;
      state.privacy.pinIter = null; state.privacy.pinLen = null;
      if (alsoBio) state.privacy.credentialId = null;
      state.privacy.enabled = false;
      savePrivacySettings();
      applyPrivacyScreen();
      widgetsChanged();
      refreshPrivacyUI();
    };
    $("#setBioBtn").onclick = async () => {
      if (!state.privacy.pinHash) { toast(i18n.t("Set a PIN first"), true); return; }
      try {
        state.privacy.credentialId = await registerBiometric();
        savePrivacySettings();
        refreshPrivacyUI();
        toast(i18n.t("Fingerprint/Face ID set up"));
      } catch (e) {
        if (e && e.cancelled) return;
        toast(i18n.t("Couldn't set up: {error}", { error: e.message || e }), true);
      }
    };
    $("#removeBioBtn").onclick = () => {
      if (!confirm(i18n.t("Remove Fingerprint/Face ID from this device?"))) return;
      state.privacy.credentialId = null;
      savePrivacySettings();
      refreshPrivacyUI();
    };
  }

  window.LifeLogSettings = {
    init,
    startGoogleBackup,
    wire,
    openSettings,
    closeSettings, // Escape handler in app.js
    settingsBack, // Escape and Android's back step out of a page first
    openViewOptions,
    closeViewOptions,
    syncViewOptionsButton,
    // the search page (search.js, 0.251.0): the same hits the panel's own
    // box finds, opened from outside the panel
    searchSettings,
    openSearchHit: (h) => {
      if (h.go.view) openViewOptions(h.go.view); else openSettings(h.go.page);
      flash(h.el);
    },
  };
})();
