// LifeLog — the Backlog: the view (category sections with priority/
// unreleased/dropped ordering and separators), plain + rich rows, the
// add/edit modal with title suggestions and media sync, backlog bulk
// actions, and the backlog sanitizer. Extracted from app.js; shared app
// plumbing arrives via init(ctx). The GG.deals price cluster, cover-link
// buttons, and applySteamAppId stay in app.js — the journal entry modal
// uses them too — and are handed in through ctx.
(function () {
  const i18n = (typeof window === "object" && window.i18n) || require("./language.js");
  const Wheel = window.LifeLogWheel;

  // Shared app plumbing, provided by app.js via init(ctx).
  const ico = (n, c) => window.LifeLogIcons.svg(n, c);
  // Settings → Dates (0.301.0). Under Node nothing loaded dates.js.
  const Dates = () => window.LifeLogDates || require("./dates.js");
  const { localDay, isRealDay, today: todayStr } = Dates();

  let state, $, el, uid, toast, persist, render, renderLazySections, groupBy, colorOf,
    emptyState, emptyCoverEl, placeCatChip, coverEl, setSheetCover, bulkActionBar, bulkCheckbox, toggleBulkItem,
    toggleBulkCategoryAll, attachLongPressSelect, sortSelect, openEntryModal,
    startBulkRun, markBulkItem, finishBulkRun, bulkStopping,
    fillCategorySelect, wireCategorySelect, titleSuggestions,
    backlogSuggestions, makeMediaAcItem, fetchMediaMatch, renderStreamedSuggestions, scheduleMediaSearch,
    pickDetails, updateSyncBtnVisibility, showSyncStatus,
    categoryShows, authorOf, titleWithAuthor, setAuthorField, fillAuthor, clearSyncedAuthor,
    pinnedAuthor, saveAuthor, wireAuthorField,
    renderMediaLinks, isOverridden, sanitizeOverrides, keepUnknown,
    initOverrideFields, refreshOverrideFields, wireOverrideFields, pushOverrideValues, readOverrideChecks, sanitizeGameInfo, seedGameInfo, paintGameInfo, saveGameInfo,
    loadBacklogPrices, backlogPriceOf, priceEpoch, applySteamAppId,
    backfillUpdatedAt, saveVisualSettings, MONTHS_SHORT, MEDIA_SOURCE_LABELS,
    DEFAULT_SETTINGS, DEFAULT_VISUAL, closeSheetMenus;

  // Looked up at call time rather than captured: this file is required by the
  // Node tests, which have no DOM and never render.
  const reconcile = (...a) => window.LifeLogReconcile.reconcile(...a);
  const adopt = (...a) => window.LifeLogReconcile.adopt(...a);

  function init(ctx) {
    ({ state, $, el, uid, toast, persist, render, renderLazySections, groupBy, colorOf,
      emptyState, emptyCoverEl, placeCatChip, coverEl, setSheetCover, bulkActionBar, bulkCheckbox, toggleBulkItem,
      toggleBulkCategoryAll, attachLongPressSelect, sortSelect, openEntryModal,
      startBulkRun, markBulkItem, finishBulkRun, bulkStopping,
      fillCategorySelect, wireCategorySelect, titleSuggestions,
      backlogSuggestions, makeMediaAcItem, fetchMediaMatch, renderStreamedSuggestions, scheduleMediaSearch,
      pickDetails, updateSyncBtnVisibility, showSyncStatus,
      categoryShows, authorOf, titleWithAuthor, setAuthorField, fillAuthor, clearSyncedAuthor,
      pinnedAuthor, saveAuthor, wireAuthorField,
      renderMediaLinks, isOverridden, sanitizeOverrides, keepUnknown,
    initOverrideFields, refreshOverrideFields, wireOverrideFields, pushOverrideValues, readOverrideChecks, sanitizeGameInfo, seedGameInfo, paintGameInfo, saveGameInfo,
    loadBacklogPrices, backlogPriceOf, priceEpoch, applySteamAppId,
      backfillUpdatedAt, saveVisualSettings, MONTHS_SHORT, MEDIA_SOURCE_LABELS,
      DEFAULT_SETTINGS, DEFAULT_VISUAL, closeSheetMenus } = ctx);
    const CM = window.LifeLogContextMenu;
    if (CM) {
      CM.register("backlog", backlogMenu);
      // The Timeline's In progress rows: the same, less Select, since the
      // Timeline's selection is of entries.
      CM.register("progress", (id, h) => (backlogMenu(id, h) || []).filter((it) => it.label !== i18n.t("Select")));
    }
  }

  // Coarse "N days/months/years ago" for the backlog edit modal's aging line.
  function agingText(iso) {
    const days = Math.floor((Date.now() - new Date(iso).getTime()) / 86400000);
    if (days < 1) return "today";
    if (days === 1) return i18n.t("1 day ago");
    if (days < 30) return i18n.tn(days, "{n} day ago", "{n} days ago");
    const months = Math.floor(days / 30);
    if (months < 12) return i18n.tn(months, "{n} month ago", "{n} months ago");
    const years = Math.floor(months / 12);
    return i18n.tn(years, "{n} year ago", "{n} years ago");
  }

  function priorityBadge() {
    const span = el("span", "bpriority");
    span.appendChild(ico("star"));
    span.title = i18n.t("Prioritized");
    return span;
  }

  // The small line under a title in the two-line rows (0.267.0); the
  // one-line rows put it beside the title instead (titleWithAuthor).
  function appendAuthor(container, b) {
    const author = authorOf(b);
    if (author) container.appendChild(el("span", "bl-author", author));
  }

  // For the plain row only. Every other layout says "Bought" in its metadata
  // line, in the slot the price used to occupy (see appendBacklogMeta) — the
  // plain row is the one with no metadata line to say it in.
  function boughtTag() {
    const span = el("span", "bl-bought", i18n.t("Bought"));
    span.title = i18n.t("Already bought");
    return span;
  }

  // Shared media-metadata block for a backlog item — "★ rating · year ·
  // length · price" on one line, then the summary paragraph. Used by the
  // rich list row, the edit-modal cover, and the "Pick random"
  // modal so all three stay in sync. Fields are read off a plain object so
  // callers can pass either a stored item or live form values. The GG.deals
  // price span fills in later (async); returns whether there is one so the
  // caller can kick off the fetch — this helper only builds DOM.
  // opts.summary === false drops the description paragraph — the backlog
  // list passes it for anyone who'd rather keep the rows compact (Settings →
  // Backlog descriptions). The modals and the pick card always show it:
  // that's the "open it and read it" half of that setting.
  function appendBacklogMeta(container, item, opts) {
    const parts = [];
    if (item.externalRating) parts.push("★ " + item.externalRating);
    // A title still ahead of you says so in the slot the year would have
    // used, rather than leaving a gap that reads like nothing is known about
    // it. TBA is the word the rest of the app already uses for this (see the
    // release-date field in Advanced, and precisionOf). yearOf rather than
    // releaseYear on its own, so an item carrying only a releaseDate still
    // shows the year that date states.
    const year = yearOf(item);
    if (year) parts.push(String(year));
    else if (isUnreleased(item)) parts.push(i18n.t("TBA"));
    // Non-breaking, so "30 h" can't leave its unit on the next line.
    if (item.length) parts.push(Dates().lengthText(item.length).replace(/ /g, "\u00a0"));
    // Owning it doesn't just hide the price, it takes the price's place:
    // what a shop is charging today is a number about a purchase you've
    // already made, and "Bought" is what you actually wanted that slot to
    // tell you. Gating it here covers every price in the app at once — the
    // list rows, the edit modal's cover and the random pick card all build
    // their meta line through this — and the `false` this then returns stops
    // each of them kicking off the lookup that would have filled it in.
    const hasSteamPrice = item.mediaSource === "steam" && !!item.mediaId && !item.bought;
    const airing = airingLabel(item);
    const saved = savedCount(item);
    if (parts.length || hasSteamPrice || (item.bought && !(opts && opts.quietBought)) || item.earlyAccess || airing || saved) {
      const metaLine = el("span", "bl-meta");
      // Each part isolated in Hebrew, so "60 hrs" and "★ 88" keep their order.
      const iso = (p) => (i18n.dir === "rtl" ? "\u2068" + p + "\u2069" : p);
      if (parts.length) metaLine.appendChild(document.createTextNode(parts.map(iso).join(" · ")));
      const sep = () => (metaLine.childNodes.length ? " · " : "");
      // Out and playable but not finished — a state neither the year nor TBA
      // can express, so it's marked rather than folded into the plain run.
      if (item.earlyAccess) {
        metaLine.appendChild(el("span", "bl-ea", sep() + i18n.t("Early Access")));
      }
      // How far a show has run: partway marked like Early Access, since it
      // is the same kind of "out, but not all of it", and done in green.
      if (airing) {
        metaLine.appendChild(el("span", "bl-airing" + (airingDone(item) ? " is-done" : ""), sep() + airing));
      }
      if (saved) metaLine.appendChild(savedCountEl(saved, sep()));
      if (item.bought) {
        // The sheet's cover already says so with its lit Bought button.
        if (!(opts && opts.quietBought)) metaLine.appendChild(el("span", "bl-bought", sep() + i18n.t("Bought")));
      } else if (hasSteamPrice) {
        const price = el("span", "bl-price");
        price.dataset.appid = item.mediaId;
        if (metaLine.childNodes.length) price.dataset.sep = "1";
        metaLine.appendChild(price);
      }
      container.appendChild(metaLine);
    }
    if (item.summary && (!opts || opts.summary !== false)) {
      container.appendChild(el("p", "bl-summary", item.summary));
    }
    return hasSteamPrice;
  }

  // A count kept from when it was in progress (0.298.0): moving an item back
  // to the backlog only clears startedAt, so the row says where you stopped.
  // In progress shows its own count, so only a backlog item gets this one.
  function savedCount(item) {
    const n = Math.round(+item.progress || 0);
    if (n <= 0 || isStarted(item) || !item.category || !categoryShows(item.category).progress) return null;
    const manga = /manga/.test(item.mediaSource || "");
    return { text: (manga ? i18n.t("Ch {n}", { n }) : i18n.t("Ep {n}", { n })), manga, n, words: (manga ? i18n.tn(n, "Read {n} chapter", "Read {n} chapters") : i18n.tn(n, "Watched {n} episode", "Watched {n} episodes")) };
  }
  function savedCountEl(c, before) {
    const span = el("span", "bl-count", (before || "") + c.text);
    span.title = c.words;
    span.setAttribute("aria-label", c.words);
    return span;
  }

  // ---------- how far a show has run (0.265.0) ----------
  // The words for the airing fields (see AIRING_COUNTS in media.js). Nothing
  // for "upcoming": the year or TBA beside it already says that.
  // `counted` leaves the count to the episode count beside it (0.292.1).
  function airingLabel(b, counted) {
    const manga = /manga/.test(b.mediaSource || "");
    const out = +b.episodesOut || 0, total = +b.episodesTotal || 0;
    const count = counted ? "" : out && total ? i18n.t("{done} of {total}", { done: out, total }) : out ? i18n.t("{n} out", { n: out }) : "";
    const season = b.airingSeason ? i18n.t("S{n}", { n: b.airingSeason }) + " " : "";
    const withCount = (s) => s + (count ? " · " + count : "");
    switch (b.airing) {
      case "airing": return withCount(manga ? i18n.t("Publishing") : season ? season + i18n.t("airing") : i18n.t("Airing"));
      case "between": return (season ? season + i18n.t("complete") : i18n.t("Season complete")) + " · " + i18n.t("more coming");
      case "finished": return i18n.t("Complete");
      case "hiatus": return withCount(i18n.t("On hiatus"));
      case "cancelled": return i18n.t("Cancelled");
      default: return "";
    }
  }
  // The same state as cells for the cover's strip (0.282.2): the status,
  // and how many are out when it's still going.
  function airingCells(b) {
    const manga = /manga/.test(b.mediaSource || "");
    const season = b.airingSeason ? i18n.t("S{n}", { n: b.airingSeason }) + " " : "";
    const word = {
      airing: manga ? i18n.t("Publishing") : season ? season + i18n.t("airing") : i18n.t("Airing"),
      between: season ? season + i18n.t("complete") : i18n.t("Season done"),
      finished: i18n.t("Complete"), hiatus: i18n.t("On hiatus"), cancelled: i18n.t("Cancelled"),
    }[b.airing];
    if (!word) return [];
    const cells = [[i18n.t("Status"), word]];
    const out = +b.episodesOut || 0, total = +b.episodesTotal || 0;
    if ((b.airing === "airing" || b.airing === "hiatus") && out) cells.push([i18n.t("Out"), total ? i18n.t("{done} of {total}", { done: out, total }) : String(out)]);
    return cells;
  }
  // Everything that's coming is out: finished, cancelled, or the season
  // you'd be watching is whole.
  const airingDone = (b) => b.airing === "finished" || b.airing === "cancelled" || b.airing === "between";
  // Started and not finished: sorted with Early Access (see releaseStateOf).
  const stillAiring = (b) => b.airing === "airing" || b.airing === "hiatus";

  // Whether the chips and the search let a backlog item through.
  function passesFilters(b) {
    const q = state.search.trim().toLowerCase();
    const cf = state.activeCats;
    if (cf.size && !cf.has(b.category)) return false;
    if (q && !b.title.toLowerCase().includes(q) && !(b.notes || "").toLowerCase().includes(q) && !(b.author || "").toLowerCase().includes(q)) return false;
    return true;
  }
  // What the Backlog lists: everything not yet started. Something you're on
  // (0.218.0) is on the Timeline's In progress card instead — one place each.
  //
  // The Show chips (0.285.0) apply here only, since only the Backlog shows
  // them. Bought and Not bought both let through a category with Bought
  // switched off (Daniel's call): there's nothing to buy there, so it isn't
  // what either chip is asking about. Price alert is what alerts.js would
  // ring for: a Steam game with a price set, not yet bought.
  function getFilteredBacklog() {
    const q = state.search.trim().toLowerCase();
    const cf = state.activeCats;
    const shows = state.backlogShows;
    return state.data.backlog.filter((b) => {
      if (isStarted(b)) return false;
      if (cf.size && !cf.has(b.category)) return false;
      if (shows.has("starred") && !b.priority) return false;
      if (shows.has("bought") && !b.bought && categoryShows(b.category).bought) return false;
      if (shows.has("unbought") && b.bought && categoryShows(b.category).bought) return false;
      if (shows.has("alert") && !(b.priceAlert > 0 && b.mediaSource === "steam" && !b.bought)) return false;
      if (q && !b.title.toLowerCase().includes(q) && !(b.notes || "").toLowerCase().includes(q) && !(b.author || "").toLowerCase().includes(q)) return false;
      return true;
    });
  }

  // ---------- in progress (0.218.0) ----------
  // Between the backlog and the log: what you've started and haven't
  // finished. It's still a backlog item, with the day you started it as
  // `startedAt`, so it syncs and merges like any other field and an older
  // copy of the app just sees a backlog item. Done is the backlog's own ✓ Done,
  // which takes the start month from here (journal.js, openEntryModal).
  const isStarted = (b) => /^\d{4}-\d{2}-\d{2}$/.test(String((b && b.startedAt) || ""));

  // The card's rows: the Timeline's category chips and the search apply, the
  // year chips don't (nothing here has a year yet). Newest start first.
  function inProgressItems() {
    return state.data.backlog.filter((b) => isStarted(b) && passesFilters(b))
      .sort((a, b) => String(b.startedAt).localeCompare(String(a.startedAt)) || a.title.localeCompare(b.title));
  }

  const showTimeline = () => { const t = document.querySelector('.tab[data-view="timeline"]'); if (t) t.click(); };

  async function startItem(id) {
    const b = state.data.backlog.find((x) => x.id === id);
    if (!b) return;
    b.startedAt = localDay();
    delete b.dropped; // starting it is un-dropping it
    delete b.pickPasses; // the passes were about not starting it
    render();
    await persist();
    if (window.LifeLogSync) window.LifeLogSync.aniListChanged(b);
    toast(i18n.t("Started — it's at the top of your Timeline"), false, state.view === "timeline" ? null : { label: i18n.t("Show"), onClick: showTimeline });
  }

  // Right-click on a backlog row (app.js, contextMenu): ▶ and ✓, the
  // star, and the sheet's More… moves, without opening the sheet.
  function backlogMenu(id, h) {
    const b = state.data.backlog.find((x) => x.id === id);
    if (!b) return null;
    const started = isStarted(b);
    return [
      { icon: "pencil", label: i18n.t("Open"), run: () => openBacklogModal(b) },
      h.divider,
      started ? { icon: "undo-2", label: i18n.t("Back to backlog"), run: () => stopItem(id) }
        : { icon: "play", label: i18n.t("Move to In progress"), hidden: !categoryShows(b.category).inProgress, run: () => startItem(id) },
      { icon: "check", label: i18n.t("Set as Done"), run: () => openEntryModal(null, b) },
      { icon: "star", label: b.priority ? i18n.t("Unstar") : i18n.t("Star"), fill: !!b.priority, run: () => setFlag(id, "priority") },
      b.dropped ? { icon: "undo-2", label: i18n.t("Not dropped"), run: () => setFlag(id, "dropped") }
        : { icon: "ban", label: i18n.t("Move to Dropped"), run: () => setFlag(id, "dropped") },
      h.divider,
      h.select(id),
      h.del(id, bulkDeleteSelected),
    ];
  }

  // Star or Dropped, flipped. Dropping stops it, as the sheet's move does.
  async function setFlag(id, flag) {
    const b = state.data.backlog.find((x) => x.id === id);
    if (!b) return;
    const on = !b[flag];
    if (on) b[flag] = flag === "priority" ? 1 : true; else delete b[flag];
    if (flag === "dropped" && on) delete b.startedAt;
    render();
    await persist();
    if (flag === "dropped" && window.LifeLogSync) window.LifeLogSync.aniListChanged(b);
    // A star changes Stremio's favourites list (stremio.js).
    if (flag === "priority" && window.LifeLogStremio && window.LifeLogStremio.upNextChanged) window.LifeLogStremio.upNextChanged();
    toast(flag === "priority" ? (on ? i18n.t("Starred") : i18n.t("Unstarred")) : (on ? i18n.t("Moved to Dropped") : i18n.t("Back in your backlog")));
  }

  async function stopItem(id) {
    const b = state.data.backlog.find((x) => x.id === id);
    if (!b) return;
    delete b.startedAt;
    render();
    await persist();
    if (window.LifeLogSync) window.LifeLogSync.aniListChanged(b);
    toast(i18n.t("Back in your backlog"));
  }

  // ---------- episode count (0.292.0) ----------
  // How far into an item in progress you are: `progress` episodes (chapters
  // for a manga), and `progressAt`, when it last changed, which the AniList
  // sync weighs against AniList's own time. Shown where the category's
  // Episode count switch is on.
  const countWord = (b) => (/manga/.test(b.mediaSource || "") ? "Ch" : "Ep");
  const countTotal = (b) => +b.episodesTotal || 0;
  // Watched, out, all of it, as one count (0.292.1–0.292.2): "5/6/12".
  // Since 0.293.1 its colour says the state the word used to, as Daniel
  // asked: still airing or publishing in the airing colour, with "?" for a
  // total nobody knows yet ("29/?"), fully out in the done colour. The words
  // stay in its title for a screen reader and a hover.
  function progressCount(b) {
    const n = Math.max(0, +b.progress || 0), total = countTotal(b), out = +b.episodesOut || 0;
    const manga = /manga/.test(b.mediaSource || "");
    const going = stillAiring(b), done = airingDone(b) && b.airing !== "cancelled";
    let text;
    if (going) text = n + (out ? "/" + out : "") + "/" + (total || "?");
    else if (total || (done && out)) text = n + "/" + (total || out);
    else text = manga ? i18n.t("Ch {n}", { n }) : i18n.t("Ep {n}", { n });
    const unit = manga ? "chapter" : "episode";
    const words = [(manga ? i18n.tn(n, "Read {n} chapter", "Read {n} chapters") : i18n.tn(n, "Watched {n} episode", "Watched {n} episodes")),
      going && out && i18n.t("{n} out", { n: out }), total ? i18n.t("{n} in all", { n: total }) : going && i18n.t("total not known yet"),
      going && (manga ? i18n.t("still publishing") : i18n.t("still airing")), done && i18n.t("all out")].filter(Boolean).join(", ");
    return { text, tone: going ? "is-going" : done ? "is-done" : "", words };
  }
  async function setProgress(b, n) {
    n = Math.max(0, Math.round(+n || 0));
    if ((+b.progress || 0) === n) return;
    if (n) b.progress = n; else delete b.progress;
    b.progressAt = new Date().toISOString();
    render();
    await persist();
    if (window.LifeLogSync) window.LifeLogSync.aniListChanged(b);
  }
  async function stepProgress(id) {
    const b = state.data.backlog.find((x) => x.id === id);
    if (!b) return;
    await setProgress(b, (+b.progress || 0) + 1);
    const total = countTotal(b);
    if (total && b.progress >= total) toast(i18n.t("That was the last one"), false, { label: i18n.t("Log it"), onClick: () => openEntryModal(null, b) });
  }
  function progressButton(b) {
    const btn = el("button", "btn btn-sm progress-up");
    btn.type = "button";
    btn.appendChild(ico("plus"));
    btn.title = (countWord(b) === "Ch" ? i18n.t("Read chapter {n}", { n: (+b.progress || 0) + 1 }) : i18n.t("Watched episode {n}", { n: (+b.progress || 0) + 1 }));
    btn.setAttribute("aria-label", i18n.t("{what} of {title}", { what: btn.title, title: b.title }));
    btn.onclick = (ev) => { ev.stopPropagation(); stepProgress(b.id); };
    return btn;
  }

  function sinceLabel(day) {
    const d = new Date(day + "T00:00:00");
    const days = Math.round((new Date(localDay() + "T00:00:00") - d) / 86400000);
    const date = Dates().day(day, { year: "auto" });
    return i18n.t("since {date}", { date }) + " · " + (days <= 0 ? i18n.t("today") : i18n.tn(days, "{n} day", "{n} days"));
  }

  function inProgressRow(b) {
    const row = el("div", "entry progress-row");
    row.dataset.id = b.id;
    if (window.LifeLogContextMenu) window.LifeLogContextMenu.attach(row, "progress", b.id);
    // The chip sits under the cover, as on the month rows (0.293.0).
    let side = row;
    if (state.visual.timelineCoverSize !== "none") {
      const size = state.visual.timelineCoverSize === "big" ? "cover-lg" : "cover-sm";
      side = row.appendChild(el("div", "etn-side"));
      side.appendChild(b.coverUrl ? coverEl(b.coverUrl, "", "etn-cover " + size, b.category) : emptyCoverEl("etn-cover cover-empty " + size, b.category));
    }
    const color = colorOf(b.category);
    const chip = el("span", "entry-cat");
    chip.style.background = color + "22";
    chip.style.color = color;
    const dot = el("span", "dot"); dot.style.background = color;
    chip.appendChild(dot);
    chip.appendChild(document.createTextNode(b.category));
    chip.title = b.category;
    placeCatChip(side, chip);
    const text = el("span", "progress-text");
    const t = el("span", "etitle", b.title); t.title = b.title;
    text.appendChild(t);
    appendAuthor(text, b);
    // A show also says how far it has run (0.280.0), as its backlog row does.
    const counted = categoryShows(b.category).progress;
    const since = el("span", "progress-since");
    if (counted) {
      const c = progressCount(b);
      const count = el("span", "progress-count" + (c.tone ? " " + c.tone : ""), c.text);
      count.title = c.words;
      count.setAttribute("aria-label", c.words);
      since.append(count, " · ");
    }
    const wp = !counted && window.LifeLogWaypage ? window.LifeLogWaypage.progressLabel(b) : "";
    if (wp) since.append(i18n.t("{progress} in Waypage", { progress: wp }) + " · ");
    since.append(sinceLabel(b.startedAt));
    // The count's colour already says airing, publishing or all out
    // (0.293.1); only what it can't say stays a word.
    const airing = counted && !["hiatus", "cancelled"].includes(b.airing) ? "" : airingLabel(b, counted);
    if (airing) since.appendChild(el("span", "bl-airing progress-airing" + (airingDone(b) ? " is-done" : ""), airing));
    text.appendChild(since);
    row.appendChild(text);
    if (counted) row.appendChild(progressButton(b));
    const stop = el("button", "btn btn-sm progress-stop");
    stop.appendChild(ico("undo-2"));
    stop.type = "button";
    stop.title = i18n.t("Not now — back to the backlog");
    stop.setAttribute("aria-label", i18n.t("Put {title} back in the backlog", { title: b.title }));
    stop.onclick = (ev) => { ev.stopPropagation(); stopItem(b.id); };
    row.appendChild(stop);
    const done = doneButton(b);
    done.title = i18n.t("Finished — log it");
    done.onclick = (ev) => { ev.stopPropagation(); openEntryModal(null, b); };
    row.appendChild(done);
    row.onclick = () => openBacklogModal(b);
    return row;
  }

  // The card at the top of the Timeline, or null when nothing's in progress
  // (or nothing in progress passes the chips).
  function inProgressCard() {
    const items = inProgressItems();
    if (!items.length) return null;
    const block = el("div", "year-block progress-block");
    const head = el("div", "year-head");
    head.appendChild(el("h2", null)).appendChild(window.LifeLogIcons.labelled("play", i18n.t("In progress")));
    head.appendChild(el("span", "ycount", String(items.length)));
    const add = el("button", "month-add-btn", "+");
    add.type = "button";
    add.title = i18n.t("Start something new");
    add.setAttribute("aria-label", i18n.t("Start something new"));
    add.onclick = () => openBacklogModal(null, null, { started: true });
    head.appendChild(add);
    block.appendChild(head);
    const card = el("div", "month-card progress-card");
    for (const b of items) card.appendChild(inProgressRow(b));
    block.appendChild(card);
    return block;
  }

  // Every media-derived field on the backlog form. They're cleared as a set
  // whenever the media link is dropped, so no stale metadata — a release
  // date especially — outlives the sync it came from.
  const MEDIA_FIELD_IDS = [
    "#bCoverUrl", "#bMediaId", "#bMediaSource", "#bSummary", "#bReleaseYear",
    "#bReleaseDate", "#bReleasePrecision", "#bReleaseStatus", "#bNextAt",
    "#bNextLabel", "#bEarlyAccess", "#bAiring", "#bEpisodesOut", "#bEpisodesTotal",
    "#bAiringSeason", "#bExternalRating", "#bLength", "#bGenres",
  ];
  // Which pin, if any, protects each of those fields from being cleared —
  // unsyncing drops the source, but a value you pinned by hand is yours and
  // outlives the link it originally came from.
  const MEDIA_FIELD_PINS = {
    "#bCoverUrl": "cover", "#bReleaseYear": "release", "#bReleaseDate": "release",
    "#bReleasePrecision": "release", "#bReleaseStatus": "release", "#bNextAt": "release",
    "#bNextLabel": "release", "#bEarlyAccess": "release",
    "#bAiring": "release", "#bEpisodesOut": "release", "#bEpisodesTotal": "release", "#bAiringSeason": "release",
    "#bExternalRating": "rating", "#bLength": "length",
  };
  function clearMediaFields() {
    clearSyncedAuthor("b");
    MEDIA_FIELD_IDS.forEach((id) => {
      const pin = MEDIA_FIELD_PINS[id];
      if (pin && isPinned(pin)) return;
      const f = $(id);
      if (f) f.value = "";
    });
  }

  // The other half of clearMediaFields: copy one item's media metadata onto
  // the form as a set, honouring the same pins. Picking a title you already
  // have used to hand over the cover, the two ids and the genres and nothing
  // else, so a second copy of a fully synced item arrived with no rating, no
  // release date, no length and no description — and, being "synced" as far
  // as the form was concerned, nothing to prompt a fetch of them either.
  // Every field id is its item key with the "#b" cut off, so one list drives
  // both directions. A key the source doesn't carry blanks its field, which
  // is the right answer rather than a gap: a timeline entry genuinely has no
  // rating or description, and leaving the previous match's behind would be
  // worse than an empty one.
  function fillMediaFields(src) {
    fillAuthor("b", src.author);
    MEDIA_FIELD_IDS.forEach((id) => {
      const pin = MEDIA_FIELD_PINS[id];
      if (pin && isPinned(pin)) return;
      const f = $(id);
      if (!f) return;
      const v = src[id.charAt(2).toLowerCase() + id.slice(3)];
      // `false` blanks its field rather than becoming the truthy "false" —
      // matters for the boolean fields (earlyAccess), harmless for the rest.
      f.value = Array.isArray(v) ? v.join("|") : (v == null || v === false ? "" : String(v));
    });
  }

  // Writes a merged release object (see media.js's mergeRelease) into the
  // form's hidden fields, blanking whatever it doesn't carry so a re-sync
  // can't leave half of the previous match's dates behind.
  // Every release field has a hidden input named after it ("#b" + the key
  // with its first letter raised), which is what lets these two loop.
  const releaseInput = (key) => $("#b" + key.charAt(0).toUpperCase() + key.slice(1));
  function setReleaseFields(rel) {
    for (const key of RELEASE_FIELDS) {
      // Boolean on the item, a truthy string in the form like every other
      // hidden field — read back by truthiness, since fillMediaFields copies
      // the item's own `true` in as "true" rather than through here.
      if (key === "earlyAccess") { releaseInput(key).value = rel && rel.earlyAccess ? "1" : ""; continue; }
      releaseInput(key).value = rel && rel[key] ? String(rel[key]) : "";
    }
  }
  function readReleaseFields() {
    const out = {};
    for (const key of RELEASE_FIELDS) out[key] = key === "earlyAccess" ? !!releaseInput(key).value : releaseInput(key).value;
    return out;
  }

  // Title last attached to synced media metadata, so a manual edit (vs. a
  // sync pick) is detected and clears the now-stale cover/metadata.
  let lastSyncedBacklogTitle = "";
  // True once the item's media link came from an explicit pick (a Sync-button
  // match, or a backlog/journal suggestion) or was already set on an opened
  // item. While set, renaming the title won't drop the link — only "✕ Unsync"
  // does. Mirrors the entry modal's entrySyncLocked.
  let backlogSyncLocked = false;

  function renderBacklogTitleSuggestions() {
    const query = $("#bTitle").value;
    const isAdding = !$("#backlogId").value;
    // A manually-entered Steam App ID isn't derived from the title, so editing
    // the title shouldn't clear it the way it clears a search-based sync. And
    // only while adding, and only if the link isn't locked by an explicit sync:
    // renaming an already-synced item shouldn't silently drop its media link —
    // that takes an explicit "✕ Unsync" now.
    if (isAdding && !backlogSyncLocked && query !== lastSyncedBacklogTitle && $("#bMediaSource").value !== "steam") {
      clearMediaFields();
      setBacklogCover();
    }

    const list = $("#bTitleSuggest");
    const selfId = $("#backlogId").value || null;
    const backlogMatches = backlogSuggestions(query, selfId);
    const journalMatches = titleSuggestions(query, null);
    list.innerHTML = "";

    backlogMatches.forEach((b) => {
      const item = makeMediaAcItem(
        { title: b.title, coverUrl: b.coverUrl || "", year: null, externalRating: null, open: () => window.LifeLogJournal.openExisting("backlog", b.id) },
        () => {
          lastSyncedBacklogTitle = b.title;
          backlogSyncLocked = true;
          $("#bTitle").value = b.title;
          if (state.data.categories.some((c) => c.name === b.category)) $("#bCategory").value = b.category;
          fillMediaFields(b);
          setBacklogCover();
          updateSyncBtnVisibility("b", $("#bCategory").value);
          list.hidden = true;
          updateBacklogDuplicateBanner();
        }
      );
      const info = item.querySelector(".ac-info");
      const existing = info.querySelector(".ac-meta");
      if (existing) existing.remove();
      info.appendChild(el("span", "ac-meta")).appendChild(window.LifeLogIcons.labelled("clipboard-list", i18n.t("Already in backlog · {category}", { category: b.category })));
      list.appendChild(item);
    });

    if (backlogMatches.length && journalMatches.length) list.appendChild(el("div", "ac-divider"));

    journalMatches.forEach((m) => {
      const item = makeMediaAcItem(
        { title: m.title, coverUrl: m.coverUrl, year: null, externalRating: null, open: () => window.LifeLogJournal.openExisting("entry", m.id) },
        () => {
          lastSyncedBacklogTitle = m.title;
          backlogSyncLocked = true;
          $("#bTitle").value = m.title;
          if (state.data.categories.some((c) => c.name === m.category)) $("#bCategory").value = m.category;
          fillMediaFields(m);
          setBacklogCover();
          updateSyncBtnVisibility("b", $("#bCategory").value);
          list.hidden = true;
          updateBacklogDuplicateBanner();
        }
      );
      const info = item.querySelector(".ac-info");
      const existing = info.querySelector(".ac-meta");
      if (existing) existing.remove();
      info.appendChild(el("span", "ac-meta")).appendChild(window.LifeLogIcons.labelled("check", i18n.t("Logged ×{n} · last {month} {year}", { n: m.count, month: MONTHS_SHORT[m.month], year: String(m.year) })));
      list.appendChild(item);
    });

    list.hidden = !backlogMatches.length && !journalMatches.length;

    updateBacklogDuplicateBanner();
  }

  // Purely informational: shows whether the typed title already exists in
  // the backlog (excluding the item being edited) and/or is already logged,
  // so duplicates and "you've already done this" can be caught before save.
  function updateBacklogDuplicateBanner() {
    const title = $("#bTitle").value.trim().toLowerCase();
    const selfId = $("#backlogId").value;
    const status = $("#bDuplicateStatus");
    if (!title) { status.hidden = true; return; }
    const inBacklog = state.data.backlog.some((b) => b.id !== selfId && b.title.trim().toLowerCase() === title);
    const inJournal = state.data.entries.some((e) => e.title.trim().toLowerCase() === title);
    if (!inBacklog && !inJournal) { status.hidden = true; return; }
    const parts = [];
    if (inBacklog) parts.push(i18n.t("already in your backlog"));
    if (inJournal) parts.push(i18n.t("already logged in your timeline"));
    window.LifeLogIcons.setLabel($("#bDuplicateStatusText"), "clipboard-list", i18n.t("This title is {where}.", { where: i18n.join(parts) }));
    status.hidden = false;
  }

  // Everything a picked media result does to the form. Shared by the 🔄
  // sync button and by Discover, so a title added from a trending list
  // lands with the same identity resolution, the same second-call details
  // and the same respect for pinned fields as one you searched for by hand.
  async function applyMediaResult(r, keys) {
    // Adopt the picked media's title, and lock the link so a later title
    // edit won't drop it (only "✕ Unsync" does).
    $("#bTitle").value = r.title;
    lastSyncedBacklogTitle = r.title;
    backlogSyncLocked = true;
    fillAuthor("b", r.author);
    // Fields pinned in Advanced are skipped here and below: a pick is
    // still a sync, and the whole point of pinning is that no sync
    // overwrites it.
    if (!isPinned("cover")) $("#bCoverUrl").value = r.coverUrl || "";
    // Only real text overwrites a description: several sources (every
    // search endpoint, SteamGridDB entirely) simply have none, and blanking
    // the field for them meant a re-sync silently deleted the blurb — or
    // your own words — that was already there.
    if (r.summary) $("#bSummary").value = r.summary;
    if (!isPinned("release")) $("#bReleaseYear").value = r.year ? String(r.year) : "";
    if (!isPinned("rating")) $("#bExternalRating").value = r.externalRating || "";
    $("#bGenres").value = (r.genres || []).join("|");
    // Identity and the per-title second call together (see pickDetails):
    // TMDB's runtime/season counts plus the show's status and next episode
    // air date, for a game on RAWG its description and a re-read of its
    // rating, and for one off SteamGridDB (which states no rating, length,
    // genres or description at all) a RAWG cross-fill of all four.
    const { resolved, details } = await pickDetails(r, keys);
    if (!isPinned("length")) $("#bLength").value = details.length || r.length || "";
    if (!isPinned("rating") && details.externalRating) $("#bExternalRating").value = details.externalRating;
    // Only the cross-fill fills details.genres, and only for a source that
    // had none of its own — so this never overwrites genres the search
    // already stated just above.
    if (details.genres && details.genres.length) $("#bGenres").value = details.genres.join("|");
    // Steam's own blurb wins for a game that turned out to be on Steam: one
    // paragraph written for its store page, against the opening paragraph
    // of RAWG's much longer article.
    const summary = resolved.summary || details.summary;
    if (summary) $("#bSummary").value = summary;
    $("#bMediaSource").value = resolved.mediaSource;
    $("#bMediaId").value = resolved.mediaId;
    // resolved.release goes last: for a game that turned out to be on Steam,
    // Steam's own date beats what the search source guessed (see
    // resolveMediaIdentity). It's null for everything else, and mergeRelease
    // ignores nulls.
    if (!isPinned("release")) setReleaseFields(window.LifeLogMedia.mergeRelease(r, details, resolved.release));
    setBacklogCover();
    updateBacklogDuplicateBanner();
  }
  async function syncBacklogTitle() {
    const title = $("#bTitle").value.trim();
    const category = $("#bCategory").value;
    if (!title) return;
    const list = $("#bTitleSuggest");
    const keys = state.data.settings.mediaKeys || DEFAULT_SETTINGS.mediaKeys;
    const btn = $("#bSyncBtn");
    await renderStreamedSuggestions(list, title, category, (r) => pickBacklogMatch(r, keys), btn, pinnedAuthor("b"));
  }
  // The list goes and the button keeps spinning while the pick's details
  // load, so a slow source reads as working rather than as a dead tap.
  async function pickBacklogMatch(r, keys) {
    const btn = $("#bSyncBtn");
    $("#bTitleSuggest").hidden = true;
    btn.classList.add("busy");
    try { await applyMediaResult(r, keys || state.data.settings.mediaKeys || DEFAULT_SETTINGS.mediaKeys); } finally { btn.classList.remove("busy"); }
  }
  const scheduleBacklogSearch = () => scheduleMediaSearch("b", backlogSyncLocked, (r) => pickBacklogMatch(r));

  function unsyncBacklogItem() {
    clearMediaFields();
    $("#bSteamAppId").value = "";
    backlogSyncLocked = false;
    setBacklogCover();
    $("#bTitleSuggest").hidden = true;
    scheduleBacklogSearch();
  }

  // ---------- release dates ----------
  // Items carry as much of a release date as their source actually knew:
  // `releaseDate` plus a `releasePrecision` of day/month/quarter/year/tba,
  // and — where the source said so outright — a `releaseStatus` of
  // "upcoming" or "released" (see media.js for how each source fills these).
  // Items saved before precision existed have none, so it's re-derived from
  // the date's shape; that reproduces the old behavior exactly, which is why
  // nothing needs migrating.
  function precisionOf(b) {
    if (b.releasePrecision) return b.releasePrecision;
    if (b.releaseDate) {
      if (/^\d{4}-\d{2}-\d{2}/.test(b.releaseDate)) return "day";
      if (/^\d{4}-\d{2}$/.test(b.releaseDate)) return "month";
      if (/^\d{4}$/.test(b.releaseDate)) return "year";
    }
    return b.releaseYear ? "year" : "";
  }

  // Day 0 of the *next* month is the last day of this one.
  function daysInMonth(y, m) { return new Date(y, m, 0).getDate(); }
  function isRealDate(s) {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s || "");
    if (!m) return false;
    const mo = +m[2];
    return mo >= 1 && mo <= 12 && +m[3] >= 1 && +m[3] <= daysInMonth(+m[1], mo);
  }

  // The span of days the release could fall in, as { start, end } — a single
  // day for exact dates, the whole month/quarter/year otherwise. Everything
  // downstream compares plain YYYY-MM-DD strings rather than Date objects,
  // so no timezone shift can drag a release across midnight. Returns null
  // when there's no usable date at all (TBA, or nothing recorded).
  function releaseWindow(b) {
    const precision = precisionOf(b);
    if (!precision || precision === "tba") return null;
    const raw = b.releaseDate || (b.releaseYear ? String(b.releaseYear) : "");
    const year = parseInt(raw, 10) || +b.releaseYear || 0;
    if (!year) return null;
    if (precision === "day" && isRealDate(raw.slice(0, 10))) {
      const day = raw.slice(0, 10);
      return { start: day, end: day };
    }
    if (precision === "month" || precision === "quarter") {
      const month = parseInt(raw.slice(5, 7), 10);
      if (month >= 1 && month <= 12) {
        // Quarter dates are stored as the quarter's first month, so a
        // quarter simply runs two months longer than a month does.
        const last = Math.min(12, month + (precision === "quarter" ? 2 : 0));
        return {
          start: raw.slice(0, 7) + "-01",
          end: year + "-" + String(last).padStart(2, "0") + "-" + daysInMonth(year, last),
        };
      }
    }
    // Year precision, and the fallback for a date whose month/day turned out
    // not to be a real calendar date — in which case a separately recorded
    // releaseYear is the more trustworthy of the two.
    const y = precision === "year" ? year : (+b.releaseYear || year);
    return { start: y + "-01-01", end: y + "-12-31" };
  }

  // Which block of a category a row sits in, in render order. A star is a
  // deliberate "this one matters", so it outranks every split below it
  // rather than sorting underneath one: a starred game you're waiting on
  // belongs at the top with the rest of your starred things, not buried in
  // the upcoming block halfway down. Dropped stays last either way — that's
  // an item you've given up on, star or no star.
  // Early Access sits between the two halves of that split, because it is
  // between them: you can start it today, so it doesn't belong down with
  // things that don't exist yet, but it isn't the game it's going to be, so
  // it shouldn't sit among the finished ones you could just play.
  // Bands 2-4 have empty slots: each renders a collapse button instead of a
  // rule (see createBandToggle), and each has to exist even with no boundary
  // crossed into it — a category holding nothing but unreleased items still
  // needs a bar to press, or its rows are unreachable once collapsed.
  const BAND_SEPARATORS = ["", "backlog-priority-sep", "", "", ""];

  // The three set-aside bands, in the order they appear, each with the
  // setting that decides how it folds. One per band rather than one for all
  // three: they are set aside for three different reasons — not out yet,
  // out but unfinished, given up on — and which of those you want hidden is
  // not one question.
  //
  // Each setting is "always" (a plain rule, never folds), "open" (foldable,
  // starts open) or "collapsed" (foldable, starts folded).
  const FOLD_BANDS = [
    { band: 2, label: i18n.t("Early Access"), cls: "backlog-ea-sep", setting: "backlogFoldEa" },
    { band: 3, label: i18n.t("Unreleased"), cls: "backlog-upcoming-sep", setting: "backlogFoldUnreleased" },
    { band: 4, label: i18n.t("Dropped"), cls: "backlog-dropped-sep", setting: "backlogFoldDropped" },
  ];
  const FOLD_BY_BAND = new Map(FOLD_BANDS.map((f) => [f.band, f]));

  // Starred and ready are never foldable — they are the list. Without the
  // map lookup every band would answer "foldable" here, and the select-all
  // that asks bandIsOpen would start skipping visible rows.
  function bandFoldMode(band) {
    const f = FOLD_BY_BAND.get(band);
    return f ? (state.visual[f.setting] || DEFAULT_VISUAL[f.setting]) : "";
  }
  const bandFoldable = (band) => FOLD_BY_BAND.has(band) && bandFoldMode(band) !== "always";
  const bandStartsOpen = (band) => bandFoldMode(band) !== "collapsed";
  const bandKey = (catName, band) => catName + "|" + band;

  // A band's open state is "whatever you last set it to, else what the
  // setting says it starts as". Stored as the *exception* rather than the
  // truth, so changing the setting moves every band you have not touched.
  function bandIsOpen(catName, band) {
    if (!bandFoldable(band)) return true;
    const key = bandKey(catName, band);
    if (state.bandOpen.has(key + "|on")) return true;
    if (state.bandOpen.has(key + "|off")) return false;
    return bandStartsOpen(band);
  }

  function toggleBand(catName, band) {
    const key = bandKey(catName, band);
    const open = bandIsOpen(catName, band);
    state.bandOpen.delete(key + "|on");
    state.bandOpen.delete(key + "|off");
    state.bandOpen.add(key + (open ? "|off" : "|on"));
  }
  const RELEASE_STATE_BAND = { ready: 1, "early-access": 2, waiting: 3 };
  function bandOf(b) {
    if (b.dropped) return 4;
    if (b.priority) return 0;
    return RELEASE_STATE_BAND[releaseStateOf(b)];
  }

  // Render order within a category. Bands first (above), then — in the
  // starred band only — whatever you've already bought, since among the
  // things you've said matter most, the ones already paid for are the
  // shortest distance to actually doing them.
  // Outside that band `bought` is deliberately ignored: it can be set on
  // anything, but it's a fact about your wallet, not a statement that the
  // item matters, and letting it reorder the unstarred list would quietly
  // promote things you never asked to see first.
  function compareBacklog(a, b) {
    const band = bandOf(a);
    const bandDiff = band - bandOf(b);
    if (bandDiff) return bandDiff;
    if (band === 0) {
      const boughtDiff = (b.bought ? 1 : 0) - (a.bought ? 1 : 0);
      if (boughtDiff) return boughtDiff;
    }
    const priorityDiff = (b.priority || 0) - (a.priority || 0);
    if (priorityDiff) return priorityDiff;
    return withinBand(a, b);
  }

  const backlogSort = () => state.data.settings.backlogSort || DEFAULT_SETTINGS.backlogSort;

  // The chosen sort applies *inside* a band, not across the list: the bands
  // are what the backlog is for — what you could start today, above what you
  // are waiting on, above what you gave up on — and a sort that dissolved
  // them would answer a different question than the one the list exists to
  // answer. Title is the final tie-break in every case, so two items that
  // are equal under the chosen sort still land in a stable, readable order
  // rather than swapping places between renders.
  function withinBand(a, b) {
    const byTitle = () => (a.title || "").localeCompare(b.title || "");
    const added = (x) => String(x.createdAt || "");
    switch (backlogSort()) {
      case "added-new": return added(b).localeCompare(added(a)) || byTitle();
      case "added-old": return added(a).localeCompare(added(b)) || byTitle();
      case "release": {
        // Soonest first, and anything with no date at all last rather than
        // first — a TBA is the least actionable thing in the band, and an
        // empty string would otherwise sort above every real date.
        const ra = a.releaseDate || "", rb = b.releaseDate || "";
        if (!ra !== !rb) return ra ? -1 : 1;
        return ra.localeCompare(rb) || byTitle();
      }
      case "price": {
        // Same rule as TBA above: no price known is not a price of zero, so
        // it goes last instead of leading the list with every unpriced row.
        const pa = backlogPriceOf(a), pb = backlogPriceOf(b);
        if ((pa == null) !== (pb == null)) return pa == null ? 1 : -1;
        if (pa == null) return byTitle();
        return pa - pb || byTitle();
      }
      case "length": {
        // Same rule again: no length known goes last. Different units
        // (hours, pages, episodes) don't interleave; see lengthKey.
        const la = lengthKey(a), lb = lengthKey(b);
        if (!la !== !lb) return la ? -1 : 1;
        if (!la) return byTitle();
        return la.unit - lb.unit || la.n - lb.n || byTitle();
      }
      case "reviews": {
        // Best reviewed first, and no score known last, as above.
        const ra = reviewScore(a), rb = reviewScore(b);
        if ((ra == null) !== (rb == null)) return ra == null ? 1 : -1;
        if (ra == null) return byTitle();
        return rb - ra || byTitle();
      }
      default: return byTitle();
    }
  }

  // An item's length as one comparable number (0.287.0). `length` is free
  // text off whichever source filled it ("32 hrs", "1h 52m", "320 pages",
  // "2 seasons · 16 episodes", "12 volumes · 110 chapters"), which is why a
  // time budget was dropped (DROPPED.md, "What fits in an evening"). A sort
  // inside one category is the easy half: its items mostly share a source,
  // so this only reads each vocabulary's own number and never converts
  // between them. A category that mixes them groups by unit, time first.
  // A Steam game's How Long to Beat Main Story wins over the text.
  const LENGTH_UNITS = [
    [/(\d+(?:\.\d+)?)\s*(?:episodes?|eps?)\b/i, 2],
    [/(\d+(?:\.\d+)?)\s*chapters?\b/i, 3],
    [/(\d+(?:\.\d+)?)\s*pages?\b/i, 1],
    [/(\d+(?:\.\d+)?)\s*volumes?\b/i, 4],
    [/(\d+(?:\.\d+)?)\s*seasons?\b/i, 5],
  ];
  function lengthKey(b) {
    if (b.hltb && +b.hltb.story > 0) return { unit: 0, n: +b.hltb.story };
    const s = String(b.length || "");
    if (!s) return null;
    const hrs = /(\d+(?:\.\d+)?)?(½)?\s*(?:h|hrs?|hours?)\b/i.exec(s);
    const mins = /(\d+)\s*(?:m|mins?|minutes?)\b/i.exec(s);
    if ((hrs && (hrs[1] || hrs[2])) || mins) {
      const h = hrs ? (+hrs[1] || 0) + (hrs[2] ? 0.5 : 0) : 0;
      return { unit: 0, n: h * 60 + (mins ? +mins[1] : 0) };
    }
    for (const [re, unit] of LENGTH_UNITS) {
      const m = re.exec(s);
      if (m) return { unit, n: +m[1] };
    }
    return null;
  }

  // An item's review score on one 0–100 scale, for the Reviews sort. Each
  // source keeps its own ("84 Metacritic", "7.8 TMDB", "85% AniList",
  // "4.2 Hardcover"; see media.js), so this scales by the source's name.
  // The source's own score wins; a Steam game with none falls back to
  // OpenCritic, then Metacritic's users (Augmented Steam, both out of 100).
  const FIVE_STAR_SOURCES = /^(OL|Google Books|Hardcover)$/;
  const TEN_POINT_SOURCES = /^(TMDB|Jikan)$/;
  function reviewScore(b) {
    const m = /^(\d+(?:\.\d+)?)\s*(%)?\s*(.*)$/.exec(String(b.externalRating || "").trim());
    if (m && +m[1] > 0) {
      const n = +m[1], site = m[3].trim();
      const score = m[2] ? n
        : FIVE_STAR_SOURCES.test(site) ? n * 20
        : TEN_POINT_SOURCES.test(site) ? n * 10
        : n <= 10 && !/Metacritic|IGDB/.test(site) ? n * 10
        : n;
      if (score <= 100) return Math.round(score * 10) / 10;
    }
    const r = b.reviews || {};
    for (const site of ["opencritic", "metauser"]) if (r[site] && +r[site].score > 0) return +r[site].score;
    return null;
  }

  // Short, Medium or Long for the Pick sheet's length chips (0.296.0), each
  // judged in its own unit, never converted between them — so "Short" is a
  // quick game, a slim book and a one-cour show at once. The cut points are
  // [short up to, long from] in each unit; seasons count whole.
  const LENGTH_BANDS = {
    0: [5 * 60, 25 * 60],  // minutes: a film is always Short
    1: [250, 500],         // pages
    2: [13, 40],           // episodes
    3: [50, 200],          // chapters
    4: [5, 20],            // volumes
    5: [1, 5],             // seasons
  };
  const LENGTH_HINTS = {
    short: i18n.t("Up to 5 hrs, 250 pages, 13 episodes or 50 chapters"),
    medium: i18n.t("In between"),
    long: i18n.t("25 hrs, 500 pages, 40 episodes or 200 chapters and up"),
  };
  function lengthBand(b) {
    const k = lengthKey(b);
    if (!k || !(k.n > 0)) return null;
    const [short, long] = LENGTH_BANDS[k.unit];
    return k.n <= short ? "short" : k.n >= long ? "long" : "medium";
  }

  // ---------- manual release overrides ----------
  // What the Advanced foldout's date box accepts, turned into the same
  // { releaseDate, releasePrecision } shape every source adapter emits — so
  // a date you typed is indistinguishable downstream from a synced one, and
  // "2027" stays a year rather than becoming the 1st of January. Anything
  // unparseable, blank included, is TBA: that's already how the release
  // views render "no date known".
  function parseReleaseInput(str) {
    const s = (str || "").trim();
    let m;
    if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return { releaseDate: s, releasePrecision: "day" };
    if (/^\d{4}-\d{2}$/.test(s)) return { releaseDate: s, releasePrecision: "month" };
    // Quarters are stored as the quarter's first month (see releaseWindow),
    // which is also how Steam's own vague dates arrive.
    if ((m = /^(\d{4})-?[Qq]([1-4])$/.exec(s))) {
      return { releaseDate: m[1] + "-" + String((+m[2] - 1) * 3 + 1).padStart(2, "0"), releasePrecision: "quarter" };
    }
    if (/^\d{4}$/.test(s)) return { releaseDate: s, releasePrecision: "year" };
    return { releaseDate: "", releasePrecision: "tba" };
  }

  // The inverse, for showing what's currently stored in that same box.
  function formatReleaseInput(b) {
    const precision = precisionOf(b);
    const raw = b.releaseDate || (b.releaseYear ? String(b.releaseYear) : "");
    if (precision === "tba") return "";
    if (precision === "quarter" && /^\d{4}-\d{2}/.test(raw)) {
      return raw.slice(0, 4) + "-Q" + (Math.floor((parseInt(raw.slice(5, 7), 10) - 1) / 3) + 1);
    }
    return raw;
  }

  // The backlog item fields you can pin against sync, and how each moves
  // between the foldout and the form's hidden fields. `release` covers the
  // whole set of dates behind one tick — date, precision, status, the year
  // shown in the metadata line, and the next-episode fields — because they
  // are only ever meaningful together.
  // "author" has no row in the foldout: typing one in the sheet pins it
  // (see saveAuthor in journal.js).
  const OVERRIDE_KEYS = ["release", "cover", "rating", "length", "author"];
  const OVERRIDE_FIELDS = [
    {
      // earlyAccess rides with the release pin rather than earning one of its
      // own: it is part of the same "what is the state of this release"
      // answer, and MEDIA_FIELD_PINS already maps it to "release". Before
      // 0.138.0 it had no input at all, so it could only ever be set by a
      // Steam sync — a GOG or itch game in Early Access could not say so, and
      // Steam could not be corrected when it was wrong.
      key: "release", check: "#bOvrRelease", inputs: ["#bOvrReleaseDate", "#bOvrReleaseStatus", "#bOvrEarlyAccess"],
      pull() {
        $("#bOvrReleaseDate").value = formatReleaseInput({
          releaseDate: $("#bReleaseDate").value,
          releasePrecision: $("#bReleasePrecision").value,
          releaseYear: $("#bReleaseYear").value,
        });
        $("#bOvrReleaseStatus").value = $("#bReleaseStatus").value;
        $("#bOvrEarlyAccess").checked = !!$("#bEarlyAccess").value;
      },
      push() {
        const parsed = parseReleaseInput($("#bOvrReleaseDate").value);
        $("#bReleaseDate").value = parsed.releaseDate;
        $("#bReleasePrecision").value = parsed.releasePrecision;
        $("#bReleaseStatus").value = $("#bOvrReleaseStatus").value;
        // The hidden field is a string ("1" or ""), the way every other
        // boolean on this form is carried.
        $("#bEarlyAccess").value = $("#bOvrEarlyAccess").checked ? "1" : "";
        // releaseYear is what the metadata line shows and what releaseWindow
        // falls back on, so it has to move with the date rather than keep
        // pointing at whatever the source last said.
        $("#bReleaseYear").value = parsed.releaseDate ? parsed.releaseDate.slice(0, 4) : "";
      },
    },
    {
      key: "cover", check: "#bOvrCover", inputs: ["#bOvrCoverUrl"],
      pull() { $("#bOvrCoverUrl").value = $("#bCoverUrl").value; },
      push() { $("#bCoverUrl").value = $("#bOvrCoverUrl").value.trim(); },
    },
    {
      key: "rating", check: "#bOvrRating", inputs: ["#bOvrRatingValue"],
      pull() { $("#bOvrRatingValue").value = $("#bExternalRating").value; },
      push() { $("#bExternalRating").value = $("#bOvrRatingValue").value.trim(); },
    },
    {
      key: "length", check: "#bOvrLength", inputs: ["#bOvrLengthValue"],
      pull() { $("#bOvrLengthValue").value = $("#bLength").value; },
      push() { $("#bLength").value = $("#bOvrLengthValue").value.trim(); },
    },
  ];

  // Whether a field is pinned right now in the open modal, as opposed to on
  // a stored item (isOverridden) — the two sync paths that run against the
  // form rather than against saved items need this one.
  function isPinned(key) {
    const box = $("#bOvr" + key.charAt(0).toUpperCase() + key.slice(1));
    return !!(box && box.checked);
  }

  // The stored counterpart to setReleaseFields: copies the release fields
  // onto an item, deleting rather than blanking the empty ones so items stay
  // free of "" keys (matching how every other optional field is stored).
  // The airing fields (0.265.0, see AIRING_COUNTS in media.js) ride with
  // the release ones: the same sources fill them, the same re-check keeps
  // them fresh, and the release pin protects them.
  const RELEASE_FIELDS = ["releaseDate", "releasePrecision", "releaseStatus", "nextAt", "nextLabel", "earlyAccess",
    "airing", "episodesOut", "episodesTotal", "airingSeason"];
  // Counts, stored as numbers; the form carries them as strings.
  const RELEASE_NUMBERS = new Set(["episodesOut", "episodesTotal", "airingSeason"]);
  function releaseValue(key, v) {
    if (key === "earlyAccess") return v ? true : undefined;
    if (RELEASE_NUMBERS.has(key)) { const n = parseInt(v, 10); return n > 0 ? n : undefined; }
    return v ? String(v) : undefined;
  }
  function applyRelease(item, rel) {
    for (const key of RELEASE_FIELDS) {
      const v = releaseValue(key, rel && rel[key]);
      if (v !== undefined) item[key] = v; else delete item[key];
    }
  }

  // Unreleased = the last day it could still be coming hasn't passed yet.
  // A source that stated its status outright overrules the date entirely —
  // that's the only way to know a bare "2026" has already happened, and it's
  // what stops a January release from reading as upcoming until December.
  function isUnreleased(b) {
    if (b.releaseStatus === "released") return false;
    if (b.releaseStatus === "upcoming") return true;
    const window = releaseWindow(b);
    if (!window) return precisionOf(b) === "tba";
    return window.end >= todayStr();
  }

  // The one place an item's release state is decided, and what every view
  // that cares reads: the band a row sorts into, the separator above it, the
  // asides in a category's count, and whether the random pick may draw it.
  // They each used to ask their own version of the question and had drifted —
  // an announced show with only a first-episode date sat in the ready band
  // while the header counted it as unreleased and the pick refused to draw
  // it. Three answers, one item.
  //
  // Star and dropped are deliberately not in here: they're facts about you,
  // not about whether the thing is out, and bandOf layers them on top.
  //
  //   waiting       nothing you can start. isUnreleased covers everything
  //                 with a date to judge; the second test is the show above,
  //                 which has no release window of its own and so reads as
  //                 released. A source that says "released" outright is taken
  //                 at its word either way.
  //   early-access  out and playable, but not the finished thing: a game in
  //                 Early Access, or a show partway through its run
  //                 (0.265.0), which you can start but not watch to the end.
  //   ready         out, and what it's going to be.
  function releaseStateOf(b) {
    if (isUnreleased(b)) return "waiting";
    if (b.releaseStatus !== "released" && !releaseWindow(b) && hasUpcomingEpisode(b)) return "waiting";
    return b.earlyAccess || stillAiring(b) ? "early-access" : "ready";
  }

  // The Early Access band holds both, so it's named for what's in it: a
  // category of shows reads "Still airing", one of games "Early Access".
  function unfinishedLabel(items, short) {
    const shows = items.filter((b) => !b.earlyAccess && stillAiring(b)).length;
    if (!shows) return short ? i18n.t("EA") : i18n.t("Early Access");
    if (shows === items.length) return short ? i18n.t("airing") : i18n.t("Still airing");
    return short ? i18n.t("EA/airing") : i18n.t("Early Access or airing");
  }

  // The day this item is actually waiting on, for sorting and grouping the
  // Next Releases list: the next episode where one is scheduled (for
  // something already airing, that's the only date that means anything),
  // otherwise the start of its release window — clamped to today, so an item
  // partway through its month/quarter sorts as imminent rather than overdue.
  // "" for anything with no day-level footing (year-only, TBA).
  function upcomingAt(b) {
    const today = todayStr();
    if (b.nextAt && isRealDate(b.nextAt) && b.nextAt >= today) return b.nextAt;
    const precision = precisionOf(b);
    if (precision !== "day" && precision !== "month" && precision !== "quarter") return "";
    const window = releaseWindow(b);
    if (!window || window.end < today) return "";
    return window.start > today ? window.start : today;
  }

  // ---------- backlog view ----------
  // ---------- Pick (0.296.0, reworked 2026-12) ----------
  // The Backlog's one "let something else decide" sheet, in two tabs: Card
  // (a shuffle of covers settling on the pick) and Wheel (the titles as
  // slices, sized by their odds). My list, the wheel of options you typed
  // yourself, is gone (Daniel, 2026-12-04).
  //
  // Pool the draw rolls on — set once when opened, from whatever's
  // currently eligible (scoped to the active category/search filters, same
  // as the view itself). The scope chips narrow it further without
  // reopening: pickCats is the set of categories still switched on, and
  // Starred and Bought narrow it to starred items and to ones already paid
  // for (a category with Bought switched off passes, as on the Show row).
  // They stack. The categories aren't saved — a scope set for one
  // sitting shouldn't outlive the sheet — but Starred and Bought keep their
  // position while the app stays open, since they're a mood rather than a
  // filter.
  let pickPool = [];
  let pickCats = new Set();
  let pickStarred = false;
  let pickBought = false;
  let pickLengths = new Set(); // short / medium / long; none on is any length
  let pickCurrent = null;   // the title on the card
  let pickToken = 0;        // bumped to drop a shuffle still running

  // Which tab you used last, on this device. An older save's reveal of
  // "wheel" reads as the Wheel tab.
  const PICK_PREFS_KEY = "lifelog-pick-prefs-v1";
  let pickPrefs = null;
  function loadPickPrefs() {
    if (pickPrefs) return pickPrefs;
    pickPrefs = { tab: "card" };
    try {
      const raw = JSON.parse(localStorage.getItem(PICK_PREFS_KEY));
      if (raw && (raw.tab === "wheel" || (!raw.tab && raw.reveal === "wheel"))) pickPrefs.tab = "wheel";
    } catch (e) {}
    return pickPrefs;
  }
  function savePickPrefs() {
    try { localStorage.setItem(PICK_PREFS_KEY, JSON.stringify(pickPrefs)); } catch (e) {}
  }
  const onWheelTab = () => loadPickPrefs().tab === "wheel";
  // Wide and in two columns on a computer, stacked on a phone — the same
  // test as isMobileLayout in app.js.
  function pickIsPhone() {
    const root = document.documentElement;
    return root.classList.contains("force-mobile")
      || (!root.classList.contains("force-pc") && window.innerWidth <= 720);
  }
  function pickLayout() {
    $("#pickModal .pick-modal").classList.toggle("pick-modal-wide", !pickIsPhone());
  }
  const reducedMotion = () =>
    !!(window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches);

  // ---- Passes: what you shrugged at comes up less (2026-12) ----
  // Again on the card, spinning again after the wheel landed, and Home's
  // Another each pass on the title that was showing. Every pass lowers its
  // weight in later draws, and fades out on its own over PASS_FADE_DAYS,
  // so nothing is buried for good: a title's weight is 1 / (1 + p), where
  // p adds up its passes, each counting 1 on the day and 0 a month later.
  // Starting a title clears them. They're on the item, so they sync, and
  // the bridge's lifelog_pick draws with the same odds.
  const PASS_FADE_DAYS = 30;
  const PASS_MAX = 9; // the weight's floor: 1 / 10
  const DAY_MS = 86400000;
  function livePasses(b, now) {
    const t = now == null ? Date.now() : now;
    return (Array.isArray(b && b.pickPasses) ? b.pickPasses : [])
      .filter((s) => { const at = Date.parse(s); return at && t - at < PASS_FADE_DAYS * DAY_MS; });
  }
  // How many passes still count, faded: 0 for none, up to PASS_MAX.
  function passLoad(b, now) {
    const t = now == null ? Date.now() : now;
    return livePasses(b, t).reduce((sum, s) => sum + Math.min(1, Math.max(0, 1 - (t - Date.parse(s)) / (PASS_FADE_DAYS * DAY_MS))), 0);
  }
  function pickWeight(b, now) { return 1 / (1 + passLoad(b, now)); }
  // The day the last pass stops counting, so the odds are back to full.
  function passesClearOn(b) {
    const live = livePasses(b);
    if (!live.length) return null;
    const last = Math.max(...live.map((s) => Date.parse(s)));
    return localDay(new Date(last + PASS_FADE_DAYS * DAY_MS));
  }
  async function notePass(id) {
    const b = state.data.backlog.find((x) => x.id === id);
    if (!b) return;
    b.pickPasses = livePasses(b).concat(new Date().toISOString()).slice(-PASS_MAX);
    await persist();
  }
  async function clearPasses(id) {
    const b = state.data.backlog.find((x) => x.id === id);
    if (!b || !b.pickPasses) return;
    delete b.pickPasses;
    await persist();
  }
  // The live copy of a pooled item, so a pass made a moment ago (or synced
  // in) is what the odds read.
  const livePick = (b) => ((state && state.data && state.data.backlog) || []).find((x) => x.id === b.id) || b;

  // A weighted draw without putting back: what comes out is in draw order,
  // so the front of the list is what the odds favour.
  function weightedSample(items, n, now) {
    const rest = items.slice(), out = [];
    while (out.length < n && rest.length) {
      const ws = rest.map((b) => pickWeight(livePick(b), now));
      let r = Math.random() * ws.reduce((a, w) => a + w, 0), i = 0;
      while (i < ws.length - 1 && (r -= ws[i]) >= 0) i++;
      out.push(rest.splice(i, 1)[0]);
    }
    return out;
  }

  // Everything gets its turn before anything repeats, while the app is
  // open: pickShown holds what a draw has already handed you, and only
  // once the whole scope has been shown does it start over. The weights
  // decide the order inside that, so a title you keep passing on comes up
  // later in the round rather than never.
  const pickShown = new Set();
  function drawPick(pool, avoidId) {
    if (!pool.length) return null;
    let fresh = pool.filter((b) => !pickShown.has(b.id));
    if (!fresh.length) {
      pool.forEach((b) => pickShown.delete(b.id));
      fresh = pool.length > 1 && avoidId ? pool.filter((b) => b.id !== avoidId) : pool.slice();
    }
    const b = weightedSample(fresh, 1)[0];
    pickShown.add(b.id);
    return b;
  }
  // What the wheel puts on its slices: a weighted draw of up to a wheel's
  // worth, the titles not shown yet first.
  const WHEEL_MAX = 12; // wheel.js's MAX_SEGMENTS
  function wheelContenders(pool) {
    const fresh = pool.filter((b) => !pickShown.has(b.id));
    const seen = pool.filter((b) => pickShown.has(b.id));
    const out = weightedSample(fresh, WHEEL_MAX);
    return out.concat(weightedSample(seen, WHEEL_MAX - out.length));
  }

  // Nothing you can't start yet — the pick's half of releaseStateOf.
  const notOutYet = (b) => releaseStateOf(b) === "waiting";

  function eligibleForPick(items) {
    return items.filter((b) => !b.dropped && !notOutYet(b));
  }

  // The pool as narrowed by the scope strip — what a draw actually rolls on.
  function pickCandidates() {
    return pickPool.filter((b) => pickCats.has(b.category)
      && (!pickStarred || b.priority)
      && (!pickBought || b.bought || !categoryShows(b.category).bought)
      && (!pickLengths.size || pickLengths.has(lengthBand(b))));
  }

  // Lives in the mode bar's right-hand slot rather than a row of its own —
  // one strip above the list instead of two, which matters most on a phone.
  function makePickGroup(items) {
    const right = el("div", "dsc-bar-right");
    const btn = el("button", "btn btn-sm pick-open-btn");
    btn.appendChild(window.LifeLogIcons.labelled("dices", i18n.t("Pick")));
    btn.type = "button";
    btn.title = i18n.t("Pick something from the backlog for me");
    const pool = eligibleForPick(items);
    btn.disabled = !pool.length;
    btn.onclick = () => openPickModal(pool);
    right.appendChild(btn);
    // Last, so the sort sits at the far right as it does in every other view.
    right.appendChild(sortSelect("backlog", backlogSort(), async (value) => {
      state.data.settings.backlogSort = value;
      render();
      await persist();
    }));
    return right;
  }

  // List or Covers, set under View (0.290.0) and kept per device. Every mode
  // draws its own sections either way; only the rows become covers.
  function coversLayout() { return state.visual.backlogLayout === "covers"; }

  function openPickModal(pool) {
    pickPool = pool;
    // Every category the pool has, on: the view's own filters already said
    // what's in play, and the chips are for narrowing from there.
    pickCats = new Set(pool.map((b) => b.category));
    pickCurrent = null;
    pickLayout();
    $("#pickModal").hidden = false;
    renderPickScope();
    setPickTab(loadPickPrefs().tab, false);
  }
  function closePickModal() {
    pickToken++;
    Wheel.unmount();
    $("#pickModal").hidden = true;
  }

  function setPickTab(tab, remember) {
    if (remember !== false) { loadPickPrefs().tab = tab; savePickPrefs(); }
    const wheel = tab === "wheel";
    $("#pickModal .pick-modal").classList.toggle("is-wheel", wheel);
    $("#pickModal").querySelectorAll(".pick-source .seg-btn").forEach((b) => {
      const on = b.dataset.pick === tab;
      b.classList.toggle("active", on);
      b.setAttribute("aria-pressed", String(on));
    });
    // The wheel has its own Again in the hub.
    $("#pickRerollBtn").hidden = wheel;
    pickToken++;
    // Switching tabs keeps the title you had on the card.
    if (!wheel && pickCurrent && pickCandidates().includes(pickCurrent)) {
      Wheel.unmount();
      $("#pickOdds").hidden = true;
      showPick(pickCurrent);
      return;
    }
    rerollPick({ spin: false });
  }

  // One chip per category present in the pool, in the app's own category
  // order so it reads like the filter bar it echoes, then Starred and Bought
  // as the Show row draws them. A single category is the whole pool, and a
  // chip that can only be switched off to leave nothing is no use, so the
  // categories drop out then.
  function renderPickScope() {
    const wrap = $("#pickCats");
    wrap.textContent = "";
    const inPool = new Set(pickPool.map((b) => b.category));
    const names = state.data.categories.map((c) => c.name).filter((n) => inPool.has(n));
    for (const name of inPool) if (!names.includes(name)) names.push(name);
    const chip = (on, onClick) => {
      const c = el("button", "cat-chip pick-cat" + (on ? " on" : ""));
      c.type = "button";
      c.setAttribute("aria-pressed", String(on));
      c.onclick = () => { onClick(); renderPickScope(); rerollPick({ spin: false }); };
      wrap.appendChild(c);
      return c;
    };
    if (names.length > 1) {
      for (const name of names) {
        const c = chip(pickCats.has(name), () => {
          if (pickCats.has(name)) pickCats.delete(name);
          else pickCats.add(name);
        });
        const dot = el("span", "dot");
        dot.style.background = colorOf(name);
        c.appendChild(dot);
        c.appendChild(document.createTextNode(name));
      }
      // Starred and Bought are moods, not categories (Daniel, 0.296.1), so
      // they start a row of their own, as the length chips do.
      wrap.appendChild(el("span", "pick-scope-break"));
    }
    chip(pickStarred, () => { pickStarred = !pickStarred; })
      .appendChild(window.LifeLogIcons.labelled("star", i18n.t("Starred")));
    chip(pickBought, () => { pickBought = !pickBought; })
      .appendChild(window.LifeLogIcons.labelled("shopping-bag", i18n.t("Bought")));
    // Length chips stack as "any of these"; a title with no length known
    // drops out once one is on. Only offered when something has a length.
    if (!pickPool.some((b) => lengthBand(b))) return;
    wrap.appendChild(el("span", "pick-scope-break"));
    for (const [key, label] of [["short", i18n.t("Short")], ["medium", i18n.t("Medium")], ["long", i18n.t("Long")]]) {
      const c = chip(pickLengths.has(key), () => {
        if (pickLengths.has(key)) pickLengths.delete(key);
        else pickLengths.add(key);
      });
      c.title = LENGTH_HINTS[key];
      c.appendChild(window.LifeLogIcons.labelled("clock", label));
    }
  }

  // The count beside the chips, and how many of those you've passed on.
  function renderPickCount(pool) {
    const box = $("#pickCount");
    box.textContent = "";
    if (!pool.length) return;
    box.appendChild(document.createTextNode(i18n.tn(pool.length, "{n} title", "{n} titles")));
    const passed = pool.filter((b) => livePasses(livePick(b)).length).length;
    if (passed) {
      const p = box.appendChild(el("span", "pick-count-passed"));
      p.appendChild(window.LifeLogIcons.labelled("trending-down", i18n.tn(passed, "{n} passed on", "{n} passed on")));
      p.title = i18n.t("Titles you passed on come up less for a month");
    }
  }

  // Every category switched off, or Starred / Bought with nothing left in
  // scope that answers to it — say so in the card, rather than leaving the
  // last draw on screen where it reads as a fresh one. With no category on
  // at all that's the thing to fix first.
  function showEmptyPick() {
    pickCurrent = null;
    $("#pickOdds").hidden = true;
    $("#pickCard").hidden = false;
    $("#pickCard").classList.add("is-empty");
    $("#pickModalTitle").textContent = i18n.t("Nothing to pick from");
    const wanted = [];
    if (pickStarred) wanted.push(i18n.t("starred"));
    if (pickBought) wanted.push(i18n.t("bought"));
    if (pickLengths.size) wanted.push(i18n.join([...pickLengths].map((k) => ({ short: i18n.t("short"), medium: i18n.t("medium"), long: i18n.t("long") })[k] || k), { type: "disjunction" }));
    $("#pickModalCategory").textContent = "";
    $("#pickMeta").textContent = !pickCats.size
      ? i18n.t("Switch a category back on to draw from it.")
      : wanted.length ? i18n.t("Nothing in the categories you have on is {what}.", { what: i18n.join(wanted) })
        : i18n.t("Everything here is started, dropped or not out yet.");
    $("#pickCover").hidden = true;
    $("#pickCoverImg").src = "";
    $("#pickLinks").innerHTML = "";
    $("#pickPasses").hidden = true;
    syncPickActions();
  }

  // opts.spin: whether the wheel starts turning by itself. Opening the
  // sheet or changing the scope puts the wheel up and waits for the hub,
  // which is the part you came for.
  function rerollPick(opts) {
    const spin = !opts || opts.spin !== false;
    const pool = pickCandidates();
    renderPickCount(pool);
    pickToken++;
    if (!pool.length) { Wheel.unmount(); showEmptyPick(); return; }
    if (onWheelTab()) { revealOnWheel(pool, spin); return; }
    Wheel.unmount();
    $("#pickOdds").hidden = true;
    const prev = pickCurrent;
    shuffleTo(drawPick(pool, prev && prev.id), pool);
  }

  // Again on the card: a pass on what was showing, then the next draw.
  function passAndReroll() {
    const b = pickCurrent;
    if (b) notePass(b.id);
    rerollPick();
  }

  // Each title's share of the wheel is its share of the odds, so a title
  // you passed on is a visibly thinner slice, and narrows again the moment
  // you pass on it. Where it lands is the pick; on a computer the card
  // shows beside the wheel and the wheel stays up for another go.
  function wheelItems(contenders) {
    return contenders.map((b) => {
      const live = livePick(b);
      return { label: b.title, color: colorOf(b.category), weight: pickWeight(live), passes: livePasses(live).length, data: b };
    });
  }
  function revealOnWheel(pool, autoSpin) {
    pickCurrent = null;
    $("#pickCard").hidden = true;
    const contenders = wheelContenders(pool);
    const token = pickToken;
    Wheel.mount({
      hint: pool.length > contenders.length
        ? i18n.t("{n} of {total} titles on the wheel", { n: contenders.length, total: pool.length }) : "",
      items: wheelItems(contenders),
      autoSpin,
      onSpin: () => { $("#pickCard").classList.add("is-waiting"); syncPickActions(); },
      // Again on the hub is a pass on where it landed: its slice shrinks
      // before the wheel turns.
      beforeSpin: () => {
        const was = pickCurrent;
        if (!was) return;
        notePass(was.id);
        Wheel.reweigh((seg) => seg.data.id === was.id
          ? { weight: pickWeight(livePick(seg.data)), passes: livePasses(livePick(seg.data)).length } : null);
        renderPickCount(pickCandidates());
        renderPickOdds();
      },
      onResult: (seg) => {
        if (token !== pickToken) return;
        pickShown.add(seg.data.id);
        $("#pickCard").classList.remove("is-waiting");
        showPick(seg.data, true);
        $("#pickOdds").hidden = true;
      },
    });
    renderPickOdds();
    syncPickActions();
  }

  // Before the first spin a computer has room beside the wheel, so it
  // lists what's on it and the chance of each — the wheel's slices in
  // words, with the passes that thinned them.
  function renderPickOdds() {
    const box = $("#pickOdds");
    const segs = Wheel.segments();
    box.hidden = pickIsPhone() || !segs.length || !!pickCurrent;
    if (box.hidden) return;
    const list = $("#pickOddsList");
    list.textContent = "";
    const total = segs.reduce((a, s) => a + s.weight, 0);
    const rows = segs.slice().sort((a, b) => b.weight - a.weight || a.label.localeCompare(b.label));
    for (const s of rows) {
      const share = s.weight / total;
      const row = list.appendChild(el("li", "pick-odds-row" + (s.passes ? " is-passed" : "")));
      const dot = row.appendChild(el("span", "dot"));
      dot.style.background = s.color;
      row.appendChild(el("span", "pick-odds-title", s.label));
      const p = row.appendChild(el("span", "pick-odds-passes"));
      if (s.passes) {
        p.appendChild(window.LifeLogIcons.labelled("trending-down", String(s.passes)));
        p.title = i18n.tn(s.passes, "Passed on {n} time", "Passed on {n} times");
      }
      const bar = row.appendChild(el("span", "pick-odds-bar"));
      const fill = bar.appendChild(el("span", "pick-odds-fill"));
      fill.style.width = Math.round(share / (rows[0].weight / total) * 100) + "%";
      fill.style.background = s.color;
      row.appendChild(el("span", "pick-odds-pct", Math.max(1, Math.round(share * 100)) + "%"));
    }
  }

  // The card flicks through other titles in scope, slowing down, before it
  // settles on the one already drawn — the shuffle is the reveal, the draw
  // decided. Under reduced motion it just shows the pick.
  const SHUFFLE_STEPS = [50, 55, 65, 80, 100, 130, 170];
  function shuffleTo(b, pool) {
    const others = pool.filter((x) => x !== b);
    if (reducedMotion() || !others.length) { showPick(b); return; }
    const token = pickToken;
    const card = $("#pickCard");
    card.hidden = false;
    card.classList.remove("is-empty", "is-landed");
    card.classList.add("is-shuffling");
    pickCurrent = null;
    $("#pickPasses").hidden = true;
    syncPickActions();
    let i = 0, last = null;
    const tick = () => {
      if (token !== pickToken) return;
      if (i >= SHUFFLE_STEPS.length) {
        card.classList.remove("is-shuffling");
        showPick(b, true);
        return;
      }
      let next = others[Math.floor(Math.random() * others.length)];
      if (next === last && others.length > 1) next = others[(others.indexOf(next) + 1) % others.length];
      last = next;
      paintPickFace(next);
      setTimeout(tick, SHUFFLE_STEPS[i++]);
    };
    tick();
  }

  // Just the cover, title and category: what a shuffle frame shows.
  function paintPickFace(b) {
    $("#pickModalTitle").textContent = b.title;
    $("#pickModalCategory").textContent = b.category;
    $("#pickCard").style.setProperty("--pick-cat", colorOf(b.category));
    const cover = $("#pickCover"), img = $("#pickCoverImg");
    cover.hidden = false;
    cover.classList.toggle("is-blank", !b.coverUrl);
    img.onerror = () => { cover.classList.add("is-blank"); };
    img.src = b.coverUrl || "";
    img.hidden = !b.coverUrl;
    $("#pickMeta").textContent = "";
    $("#pickLinks").innerHTML = "";
  }

  // Under the title when you've passed on it: how many times, when the
  // odds are back to full, and a way to put them back now.
  function renderPickPasses(b) {
    const box = $("#pickPasses");
    const live = livePick(b);
    const n = livePasses(live).length;
    box.hidden = !n;
    box.textContent = "";
    if (!n) return;
    box.appendChild(window.LifeLogIcons.svg("trending-down"));
    box.appendChild(el("span", "pick-passes-text", i18n.tn(n, "Passed on {n} time — comes up less until {date}", "Passed on {n} times — comes up less until {date}",
      { date: Dates().day(passesClearOn(live), { year: "auto" }) })));
    const reset = box.appendChild(el("button", "pick-passes-reset", i18n.t("Reset")));
    reset.type = "button";
    reset.onclick = async () => {
      await clearPasses(b.id);
      renderPickPasses(b);
      renderPickCount(pickCandidates());
      if (Wheel.isMounted()) Wheel.reweigh((seg) => seg.data.id === b.id ? { weight: 1, passes: 0 } : null);
    };
  }

  function syncPickActions() {
    const b = pickCurrent;
    const busy = Wheel.isSpinning();
    $("#pickRerollBtn").disabled = busy || !pickCandidates().length;
    $("#pickOpenBtn").disabled = busy || !b;
    $("#pickStartBtn").disabled = busy || !b || isStarted(b);
  }

  function showPick(b, landed) {
    pickCurrent = b;
    const card = $("#pickCard");
    card.hidden = false;
    card.classList.remove("is-empty", "is-shuffling");
    card.classList.toggle("is-landed", !!landed);
    paintPickFace(b);
    // Title, with a ★ favorite marker when the item is prioritized.
    const titleEl = $("#pickModalTitle");
    if (b.priority) {
      titleEl.appendChild(document.createTextNode(" "));
      const fav = priorityBadge();
      fav.title = i18n.t("Starred");
      titleEl.appendChild(fav);
    }
    renderMediaLinks(null, $("#pickLinks"), false, b.mediaSource, b.mediaId);

    // The full pulled metadata — rating/year/length/price + summary (shared
    // with the list row and edit modal), plus genres and your own note,
    // so a pick shows everything we know about it, not just the title.
    const meta = $("#pickMeta");
    meta.textContent = "";
    const hasSteamPrice = appendBacklogMeta(meta, b);
    // Genres go above the summary — a row of one-word tags belongs with the
    // header lines, where a paragraph of blurb ends the block.
    if (b.genres && b.genres.length) {
      const genres = el("div", "pick-genres");
      b.genres.forEach((g) => genres.appendChild(el("span", "pick-genre", g)));
      meta.insertBefore(genres, meta.querySelector(".bl-summary"));
    }
    if (b.notes) meta.appendChild(el("p", "pick-note", b.notes));
    if (hasSteamPrice) loadBacklogPrices([{ mediaSource: b.mediaSource, mediaId: b.mediaId }]);
    renderPickPasses(b);
    syncPickActions();
  }

  // ---------- Home's Pick for tonight (0.321.0) ----------
  // One title held on this device until you ask for Another, start it, or
  // it stops being pickable, so Home doesn't change its mind on every
  // render. It's drawn as the sheet draws, so the panel and the sheet never
  // repeat a title before everything has had its turn, and Another is a
  // pass on the one it showed. The
  // categories switched off are this device's too.
  const HOME_PICK_KEY = "lifelog-home-pick-v1";
  function loadHomePick() {
    try { const v = JSON.parse(localStorage.getItem(HOME_PICK_KEY)); return v && typeof v === "object" ? v : {}; } catch (e) { return {}; }
  }
  function saveHomePick(v) {
    try { localStorage.setItem(HOME_PICK_KEY, JSON.stringify(v)); } catch (e) {}
  }
  const homePickPool = () => eligibleForPick(state.data.backlog.filter((b) => !isStarted(b)));
  // { pool, cats: the pool's categories in the app's order, off: Set, item }
  function homePick(another) {
    const saved = loadHomePick();
    const pool = homePickPool();
    const off = new Set(Array.isArray(saved.off) ? saved.off : []);
    const inPool = new Set(pool.map((b) => b.category));
    const cats = state.data.categories.map((c) => c.name).filter((n) => inPool.has(n));
    for (const n of inPool) if (!cats.includes(n)) cats.push(n);
    const scoped = pool.filter((b) => !off.has(b.category));
    let item = another ? null : scoped.find((b) => b.id === saved.id) || null;
    if (!item && scoped.length) {
      // Another never lands on the one you just passed over, unless it's all there is.
      const rest = scoped.length > 1 ? scoped.filter((b) => b.id !== saved.id) : scoped;
      item = drawPick(rest);
    }
    if ((item && item.id) !== saved.id) saveHomePick({ ...saved, id: item ? item.id : null });
    return { pool, cats, off, item };
  }
  function homePickAnother() {
    const saved = loadHomePick();
    if (saved.id) notePass(saved.id);
    return homePick(true);
  }
  function setHomePickCategory(name, on) {
    const saved = loadHomePick();
    const off = new Set(Array.isArray(saved.off) ? saved.off : []);
    if (on) off.delete(name); else off.add(name);
    saveHomePick({ ...saved, off: [...off] });
  }
  // The pick's cover and meta line, as the sheet and the rows draw them.
  const pickCover = (b) => tileCover(b.coverUrl, b.category);
  function pickMeta(b) {
    const box = el("span", "home-pick-meta");
    appendBacklogMeta(box, b);
    return box;
  }

  // ---------- Next Releases ----------
  // Precision ordering for the tie-break below: on the same day, an exact
  // date should sit above something merely narrowed to that month.
  const PRECISION_ORDER = { day: 0, month: 1, quarter: 2, year: 3, tba: 4 };

  // A show that started airing years ago is "released", but its next episode
  // is still ahead — and that's exactly what a "what's next" list is for. So
  // waiting-on-something is broader than unreleased.
  //
  // Deliberately a different question from releaseStateOf: that one answers
  // "can I start this today", this one "is there a date here still worth
  // re-asking". A mid-season show is `ready` by the first and awaiting by the
  // second, which is why both exist.
  function hasUpcomingEpisode(b) {
    return !!b.nextAt && isRealDate(b.nextAt) && b.nextAt >= todayStr();
  }
  function isAwaitingRelease(b) {
    return !b.dropped && (isUnreleased(b) || hasUpcomingEpisode(b));
  }

  // The year an item is pinned to when that's all anyone has said — a bare
  // "2027" releaseDate, or the releaseYear an older item carries instead.
  // Null means nothing at all was announced, which is a different thing from
  // a vague year and is grouped separately in Next Releases.
  function yearOf(b) {
    return parseInt(b.releaseDate, 10) || b.releaseYear || null;
  }

  function upcomingItems() {
    return getFilteredBacklog().filter(isAwaitingRelease);
  }

  // "Fri 12 Sep" — the year is deliberately left off, since every row sits
  // under a month heading that already carries it.
  function formatDay(dateStr) {
    return Dates().day(dateStr, { weekday: true, year: false });
  }

  // Whole days from today, on the calendar rather than the clock — both ends
  // are read at local midday, so a DST shift in between can't round the gap
  // to the wrong day.
  function daysUntil(dateStr) {
    const [y, m, d] = dateStr.split("-").map(Number);
    const then = new Date(y, m - 1, d, 12);
    const now = new Date();
    now.setHours(12, 0, 0, 0);
    return Math.round((then - now) / 86400000);
  }

  function countdownText(dateStr) {
    const days = daysUntil(dateStr);
    if (days <= 0) return i18n.t("today");
    if (days === 1) return i18n.t("tomorrow");
    if (days < 21) return i18n.tn(days, "in {n} day", "in {n} days");
    if (days < 60) return i18n.tn(Math.round(days / 7), "in {n} week", "in {n} weeks");
    return "";
  }

  // What a row says about its date, phrased to match how much is actually
  // known — never a specific day for something only pinned to a quarter.
  function releaseLabel(b) {
    const today = todayStr();
    if (b.nextAt && isRealDate(b.nextAt) && b.nextAt >= today) {
      return (b.nextLabel ? b.nextLabel + " · " : "") + formatDay(b.nextAt);
    }
    const precision = precisionOf(b);
    const raw = b.releaseDate || "";
    if (precision === "day" && isRealDate(raw.slice(0, 10))) return formatDay(raw.slice(0, 10));
    const month = parseInt(raw.slice(5, 7), 10);
    if (precision === "quarter" && month >= 1 && month <= 12) {
      return i18n.t("Q{q} {year}", { q: Math.floor((month - 1) / 3) + 1, year: raw.slice(0, 4) });
    }
    if (precision === "month" && month >= 1 && month <= 12) {
      return i18n.t("Sometime in {when}", { when: MONTHS_SHORT[month] + " " + raw.slice(0, 4) });
    }
    const year = parseInt(raw, 10) || b.releaseYear;
    return year ? i18n.t("Sometime in {when}", { when: String(year) }) : i18n.t("No date announced");
  }

  function upcomingRow(b) {
    const rich = state.visual.backlogCoverSize !== "none";
    const row = el("div", rich ? "backlog-item-rich up-row" : "entry up-row");
    row.dataset.id = b.id;
    if (state.bulk.active) row.appendChild(bulkCheckbox(b));
    if (rich && b.coverUrl) {
      row.appendChild(coverEl(b.coverUrl, b.title, "bl-cover cover-sm", b.category));
    } else if (rich) {
      row.appendChild(emptyCoverEl("bl-cover cover-empty cover-sm", b.category));
    }
    const body = el("div", "bl-body");
    const titleRow = el("div", "bl-title-row");
    const dot = el("span", "up-cat-dot"); dot.style.background = colorOf(b.category);
    dot.title = b.category;
    titleRow.appendChild(dot);
    const title = el("span", "bl-title", b.title); title.title = b.title;
    titleRow.appendChild(title);
    if (b.priority) titleRow.appendChild(priorityBadge());
    // Next Releases builds its own date-led meta line rather than
    // appendBacklogMeta's, so this row says it on the title like the plain
    // one does.
    if (b.bought) titleRow.appendChild(boughtTag());
    body.appendChild(titleRow);
    appendAuthor(body, b);
    body.appendChild(upcomingWhen(b));
    row.appendChild(body);
    // Same selection gesture as the category list — long-press a row to enter
    // bulk mode, then tap to add. A run of upcoming titles usually wants the
    // same treatment (a re-sync for dates that have firmed up, a move, a
    // clear-out), and that's exactly the run this view groups for you.
    // Switching modes clears any selection in progress.
    return row;
  }

  // The date, and a countdown when there's a day to count to. A cover tile
  // carries the same line under its title.
  function upcomingWhen(b) {
    const meta = el("div", "up-when");
    meta.appendChild(el("span", "up-date", releaseLabel(b)));
    // Only ever counts down to a real day — "in 2 days" against a date known
    // no better than its month would be inventing precision.
    const at = upcomingAt(b);
    const countdown = at && (hasUpcomingEpisode(b) || precisionOf(b) === "day") ? countdownText(at) : "";
    if (countdown) meta.appendChild(el("span", "up-countdown", countdown));
    return meta;
  }

  // The Timeline's calendar (0.320.0): what the backlog has coming out in
  // one month. A release known to the day and a show's next episode sit on
  // their day; a month or quarter that covers this month and hasn't passed
  // goes in `rough`. Years and TBA stay off: a whole year is no day.
  // Past days of the month keep theirs, so the month reads as a record too.
  function calendarReleases(items, y, m) {
    const key = y + "-" + String(m).padStart(2, "0");
    const byDay = new Map(), rough = [];
    const add = (raw, b, kind) => {
      const d = +raw.slice(8, 10);
      if (!byDay.has(d)) byDay.set(d, []);
      const list = byDay.get(d);
      if (!list.some((r) => r.b === b)) list.push({ b, kind });
    };
    for (const b of items) {
      if (b.dropped) continue;
      if (b.nextAt && isRealDate(b.nextAt) && b.nextAt.startsWith(key + "-")) add(b.nextAt, b, "episode");
      const raw = (b.releaseDate || "").slice(0, 10);
      const precision = precisionOf(b);
      if (precision === "day") {
        if (isRealDate(raw) && raw.startsWith(key + "-")) add(raw, b, "release");
      } else if ((precision === "month" || precision === "quarter") && isUnreleased(b)) {
        const w = releaseWindow(b);
        if (w && w.start <= key + "-31" && w.end >= key + "-01") rough.push(b);
      }
    }
    rough.sort((a, b) => a.title.localeCompare(b.title));
    return { byDay, rough };
  }
  // A release's row in the calendar's side cards: the Upcoming page's row,
  // opening the item.
  function calendarRow(b) {
    const row = upcomingRow(b);
    row.classList.add("cal-release-row");
    row.onclick = () => openBacklogModal(b);
    return row;
  }

  // ---------- Out today ----------
  // Next Releases drops a title the day after its date, which is exactly when
  // you'd want to know it came out. So the day it's out it gets a card of its
  // own above the list, with the actions that matter then: start it or log
  // it. The first time the app opens that day, a sheet shows the same titles
  // (once per device per day, and Settings → Release dates turns it off).
  const OUT_SEEN_KEY = "lifelog-out-today-v1";

  // The day an item is (or was) out, when a day is known. A month or a year
  // is never "today", and an upcoming episode only counts on its own day.
  function outDay(b) {
    if (b.nextAt && isRealDate(b.nextAt) && b.nextAt === todayStr()) return b.nextAt;
    const raw = (b.releaseDate || "").slice(0, 10);
    return precisionOf(b) === "day" && isRealDate(raw) ? raw : "";
  }
  function outToday() {
    const today = todayStr();
    return getFilteredBacklog()
      .filter((b) => !b.dropped && !isStarted(b) && outDay(b) === today)
      .sort((a, b) => a.title.localeCompare(b.title));
  }

  function outTodayRow(b) {
    const row = upcomingRow(b);
    row.classList.add("out-row");
    if (categoryShows(b.category).inProgress) row.appendChild(startButton(b));
    row.appendChild(doneButton(b));
    row.onclick = () => openBacklogModal(b);
    return row;
  }

  function outTodayCard(items) {
    const section = el("div", "backlog-section out-card");
    const head = el("div", "backlog-section-head");
    head.appendChild(el("span", "backlog-section-name", i18n.t("Out today")));
    head.appendChild(el("span", "backlog-section-count", String(items.length)));
    section.appendChild(head);
    const list = el("div", "backlog-list");
    for (const b of items) list.appendChild(outTodayRow(b));
    section.appendChild(list);
    return section;
  }

  // The sheet: covers and titles, nothing to operate. Tapping one opens it.
  // Not marked seen until it actually opens, so a day with nothing out (or a
  // modal already up at launch) doesn't use the day up.
  function maybeShowOutToday() {
    if (state.visual.outTodaySheet === "hide") return;
    const today = todayStr();
    try { if (JSON.parse(localStorage.getItem(OUT_SEEN_KEY)).day === today) return; } catch (e) {}
    // Items from the whole backlog, not the Timeline's chip filter: a filter
    // you left on yesterday shouldn't hide what came out.
    const items = state.data.backlog
      .filter((b) => !b.dropped && !isStarted(b) && outDay(b) === today)
      .sort((a, b) => a.title.localeCompare(b.title));
    if (!items.length) return;
    try { localStorage.setItem(OUT_SEEN_KEY, JSON.stringify({ day: today })); } catch (e) {}
    showOutSheet(items, { title: i18n.t("Out today"), count: i18n.tn(items.length, "{n} thing came out today", "{n} things came out today") });
  }
  // The sheet itself (0.259.0): the grid sizes to how many there are (one
  // tile large and centred, two or three in a row, more as the grid), and
  // with `withDay` each tile says the day it came out.
  function showOutSheet(items, { title, count, withDay }) {
    $("#outTodayTitle").textContent = title;
    $("#outTodayCount").textContent = count;
    const grid = $("#outTodayGrid");
    grid.textContent = "";
    grid.dataset.n = items.length >= 4 ? "many" : String(items.length);
    for (const b of items) {
      const card = el("button", "out-tile");
      card.type = "button";
      card.appendChild(b.coverUrl ? coverEl(b.coverUrl, "", "out-tile-cover", b.category) : emptyCoverEl("out-tile-cover cover-empty", b.category));
      card.appendChild(el("span", "out-tile-title", b.title));
      card.appendChild(el("span", "out-tile-cat", b.category));
      if (withDay) {
        const raw = outDayWithin(b, 365);
        if (raw) card.appendChild(el("span", "out-tile-when", dayLabel(raw)));
      }
      card.onclick = () => { closeOutTodaySheet(); openBacklogModal(b); };
      grid.appendChild(card);
    }
    $("#outTodayModal").hidden = false;
  }
  function closeOutTodaySheet() { $("#outTodayModal").hidden = true; }

  // ---------- Left your wishlist (Dec 2026) ----------
  // What a Steam wishlist sync just marked bought or dropped, in the Out today
  // window's grid, one group each. Put back undoes a move and leaves that game
  // alone from then on. `next(viaGame)` runs once when the window goes, with
  // true when it went because one of its games was opened.
  let movesNext = null;
  function showWishlistMoves(moves, next) {
    movesNext = next || null;
    const body = $("#wishlistMovesBody");
    body.textContent = "";
    $("#wishlistMovesCount").textContent = i18n.tn(moves.length, "{n} game moved", "{n} games moved");
    const groups = [
      [true, i18n.t("Bought"), i18n.t("in your Steam library")],
      [false, i18n.t("Dropped"), i18n.t("not in your Steam library")],
    ];
    for (const [bought, name, why] of groups) {
      const items = moves.filter((m) => m.bought === bought).map((m) => m.item).sort((a, b) => a.title.localeCompare(b.title));
      if (!items.length) continue;
      const head = el("div", "moves-group");
      head.appendChild(el("span", "moves-group-name", name));
      head.appendChild(el("span", "moves-group-why", why));
      body.appendChild(head);
      const grid = el("div", "out-grid moves-grid");
      for (const b of items) grid.appendChild(moveTile(b, bought ? "bought" : "dropped"));
      body.appendChild(grid);
    }
    $("#wishlistMovesModal").hidden = false;
  }
  function moveTile(b, key) {
    const tile = el("div", "out-tile");
    const open = el("button", "moves-open");
    open.type = "button";
    open.appendChild(b.coverUrl ? coverEl(b.coverUrl, "", "out-tile-cover", b.category) : emptyCoverEl("out-tile-cover cover-empty", b.category));
    open.appendChild(el("span", "out-tile-title", b.title));
    open.appendChild(el("span", "out-tile-cat", b.category));
    open.onclick = () => { closeWishlistMoves(true); openBacklogModal(b); };
    tile.appendChild(open);
    const back = el("button", "btn btn-sm moves-back", i18n.t("Put back"));
    back.type = "button";
    back.onclick = async () => {
      const item = state.data.backlog.find((x) => x.id === b.id);
      if (item) delete item[key];
      const cfg = state.data.settings.steam || (state.data.settings.steam = {});
      cfg.wishlistKept = [...new Set([...(cfg.wishlistKept || []), String(b.mediaId)])];
      back.replaceWith(el("span", "moves-kept", i18n.t("Left as it was")));
      await persist();
      render();
    };
    tile.appendChild(back);
    return tile;
  }
  function closeWishlistMoves(viaGame) {
    const ov = $("#wishlistMovesModal");
    if (!ov) return;
    ov.hidden = true;
    const next = movesNext;
    movesNext = null;
    // After this turn: Escape closes every sheet it knows, and would take the
    // review with it if that opened here.
    if (next) setTimeout(() => next(viaGame === true));
  }
  // The day an item came out if that was within the last `days` days
  // (today included), else "". A day-precise release date only: a month
  // is never a day you can say it came out on.
  function outDayWithin(b, days) {
    const raw = (b.releaseDate || "").slice(0, 10);
    if (precisionOf(b) !== "day" || !isRealDate(raw)) return "";
    const from = new Date(); from.setDate(from.getDate() - (days - 1));
    return raw <= todayStr() && raw >= localDay(from) ? raw : "";
  }
  function dayLabel(raw) {
    return Dates().day(raw, { weekday: true, year: false });
  }
  function outLastWeek() {
    return state.data.backlog
      .filter((b) => !b.dropped && !isStarted(b) && outDayWithin(b, 7))
      .sort((a, b) => outDayWithin(b, 7).localeCompare(outDayWithin(a, 7)) || a.title.localeCompare(b.title));
  }
  function showOutLastWeek() {
    const items = outLastWeek();
    if (!items.length) { toast(i18n.t("Nothing came out in the last 7 days")); return; }
    showOutSheet(items, { title: i18n.t("Out this week"), count: i18n.tn(items.length, "{n} thing came out in the last 7 days", "{n} things came out in the last 7 days"), withDay: true });
  }
  // The Upcoming bar's right-hand group (0.259.0): the week just gone, as
  // the sheet. The waiting count sits on the bar's left.
  function upcomingWeekGroup() {
    const right = el("div", "dsc-bar-right");
    const n = outLastWeek().length;
    const btn = el("button", "btn btn-sm out-week-btn");
    btn.type = "button";
    btn.appendChild(ico("history"));
    btn.appendChild(document.createTextNode(" " + i18n.t("Out in the last 7 days")));
    if (n) btn.appendChild(el("span", "out-week-count", String(n)));
    btn.title = n ? i18n.t("What came out in the last seven days") : i18n.t("Nothing came out in the last seven days");
    btn.onclick = showOutLastWeek;
    right.appendChild(btn);
    return right;
  }

  // One card per month, in date order, then a card per year for the ones
  // narrowed no further than that, then a last card for the ones with
  // nothing announced at all. Items are grouped by the day they're actually
  // waiting on (see upcomingAt), so a show mid-season lands on its next
  // episode rather than the month it premiered years ago.
  function renderUpcoming(root) {
    const out = outToday();
    if (out.length) root.appendChild(outTodayCard(out));
    const outIds = new Set(out.map((b) => b.id));
    const items = upcomingItems().filter((b) => !outIds.has(b.id));
    if (!items.length) {
      // Distinguish "nothing is coming" from "your filters hid it" — the
      // advice below only makes sense for the former.
      if (state.data.backlog.some(isAwaitingRelease)) {
        root.appendChild(emptyState(i18n.t("Nothing upcoming matches your filters.")));
        return;
      }
      root.appendChild(emptyState({
        glyph: "telescope",
        title: i18n.t("Nothing on the horizon"),
        body: i18n.t("Backlog items that haven't come out yet show up here in date order — the next episode of something airing, a game with a release date, a film still months away."),
        hint: i18n.t("Release dates arrive with the cover art when you sync an item to a media source. Settings → Release dates keeps them current."),
      }));
      return;
    }
    const dated = [], undated = [];
    for (const b of items) (upcomingAt(b) ? dated : undated).push(b);
    // Month first, then exactness: within a month card, the days you can
    // circle on a calendar come first in date order, and the "sometime in
    // August" ones settle underneath rather than interleaving on the
    // arbitrary day their window happens to open.
    dated.sort((a, b) => {
      const at = upcomingAt(a), bt = upcomingAt(b);
      const am = at.slice(0, 7), bm = bt.slice(0, 7);
      if (am !== bm) return am < bm ? -1 : 1;
      const ap = hasUpcomingEpisode(a) ? 0 : (PRECISION_ORDER[precisionOf(a)] ?? 9);
      const bp = hasUpcomingEpisode(b) ? 0 : (PRECISION_ORDER[precisionOf(b)] ?? 9);
      if (ap !== bp) return ap - bp;
      if (at !== bt) return at < bt ? -1 : 1;
      return a.title.localeCompare(b.title);
    });
    undated.sort((a, b) =>
      ((yearOf(a) || 9999) - (yearOf(b) || 9999)) || a.title.localeCompare(b.title));

    const byMonth = groupBy(dated, (b) => upcomingAt(b).slice(0, 7));
    if (!upGridEl) upGridEl = el("div", "backlog-grid");
    const grid = upGridEl;
    const sections = [];
    const thisMonth = todayStr().slice(0, 7);
    for (const key of Object.keys(byMonth)) {
      const monthItems = byMonth[key];
      const [year, month] = key.split("-");
      sections.push(makeUpcomingSection(
        key,
        key === thisMonth ? i18n.t("This month") : MONTHS_SHORT[+month] + " " + year,
        key === thisMonth ? MONTHS_SHORT[+month] + " " + year : "",
        monthItems
      ));
    }
    // A year on its own is real information and gets cards of its own: a
    // title known to be landing in 2027 tells you something, and filing it
    // under the same heading as one with nothing announced at all threw that
    // away. Years sort ascending for free — Object.keys puts integer-like
    // keys in numeric order — and the .sort() says so out loud.
    const byYear = groupBy(undated.filter(yearOf), (b) => String(yearOf(b)));
    for (const year of Object.keys(byYear).sort()) {
      sections.push(makeUpcomingSection("year-" + year, year, i18n.t("No month announced"), byYear[year]));
    }
    const noDate = undated.filter((b) => !yearOf(b));
    grid.classList.toggle("is-covers", coversLayout());
    if (noDate.length) {
      sections.push(makeUpcomingSection("undated", i18n.t("No date yet"),
        i18n.t("Announced, but nothing dated yet"), noDate));
    }
    root.appendChild(grid);
    renderLazySections(grid, sections);
    if (state.bulk.active) {
      root.appendChild(bulkActionBar({
        categories: state.data.categories,
        onMove: bulkMoveSelected,
        onDelete: bulkDeleteSelected,
        onSync: bulkSyncSelected,
      }));
    }
  }

  function makeUpcomingSection(key, title, subtitle, items) {
    const section = el("div", "backlog-section");
    const head = el("div", "backlog-section-head");
    if (state.bulk.active) {
      const allSelected = items.every((b) => state.bulk.selected.has(b.id));
      const cb = document.createElement("input");
      cb.type = "checkbox"; cb.className = "bulk-check"; cb.checked = allSelected;
      cb.indeterminate = !allSelected && items.some((b) => state.bulk.selected.has(b.id));
      cb.title = i18n.t("Select all in {group}", { group: title });
      cb.onclick = (ev) => { ev.stopPropagation(); toggleBulkCategoryAll(items); };
      head.appendChild(cb);
    }
    head.appendChild(el("span", "backlog-section-name", title));
    if (subtitle) head.appendChild(el("span", "up-section-sub", subtitle));
    head.appendChild(el("span", "backlog-section-count", String(items.length)));
    section.appendChild(head);
    const list = el("div", "backlog-list");
    section.appendChild(list);
    return {
      key, header: head, node: section, bodyEl: list,
      keepBody: true,
      build: (body) => {
        const covers = coversLayout();
        body.classList.toggle("bl-covers", covers);
        const shape = covers ? "bl-tile" : rowShapeFor("upcoming");
        reconcile(body, items, {
          epoch: shape,
          animate: true,
          keyOf: (b) => b.id,
          create: (b) => createBacklogRow(b.id, shape),
          update: (node, b) => adopt(node, covers ? backlogTile(b, upcomingWhen(b)) : upcomingRow(b)),
        });
      },
    };
  }

  // ---------- Discover ----------
  // The one part of the Backlog that isn't about things you already have:
  // what's big right now, and what's coming, per source. It reads the media
  // sources your categories are already set to rather than adding a second
  // place to configure them — so a category set to TMDB gets TMDB's trending
  // list, and a category set to a source with no popularity list at all
  // (books, music) simply isn't here.
  //
  // Nothing is fetched until you open the mode, and answers are cached for
  // six hours device-side: these lists move daily at most, and the app has
  // no business calling four APIs every time you glance at the Backlog.
  const DISCOVER_KINDS = [["popular", i18n.t("Popular")], ["upcoming", i18n.t("Coming soon")]];
  const DISCOVER_CACHE_KEY = "lifelog-discover-v1";
  const DISCOVER_TTL_MS = 6 * 60 * 60 * 1000;
  let discoverKind = "popular";
  // "<source>|<kind>" -> { status: "loading" | "ok", rows }. Doubles as the
  // "already asked for this" set, which is what stops the render/fetch pair
  // below from looping: by the time a render sees a key here it won't start
  // another request for it.
  const discoverRuns = new Map();
  let discoverRenderTimer = null;

  // The games sources that exist for artwork or for prices rather than as a
  // catalogue — SteamGridDB, and a manual Steam App ID — publish no
  // popularity list at all, which left a games category with no Discover
  // card and nothing saying why. RAWG stands in for them: it's already the
  // database SteamGridDB cross-fills its rating, length and genres from, so
  // it isn't a foreign source being smuggled in. The "-steam-gg" tail
  // carries over, so a game added from a stood-in list still resolves to a
  // Steam App ID and still gets its GG.deals price.
  //
  // Books have the same gap, filled by the New York Times bestseller lists
  // (0.272.0) with a free NYT key. They have no "Coming soon", so a books
  // category sits that one out. Which stand-ins a category can use, and
  // which it shows, is discoverCandidates' job; this map now only says what
  // a category with no key set is missing.
  const DISCOVER_STANDIN = {
    steamgriddb: "rawg",
    "steamgriddb-steam-gg": "rawg-steam-gg",
    steam: "rawg",
    openlibrary: "nyt-openlibrary",
    googlebooks: "nyt-googlebooks",
  };
  // Every list a category could show, its own source's first: a games
  // category can show RAWG's or IGDB's, a books one NYT's bestsellers or
  // Hardcover's trending, each where its key is set. The card offers a
  // switch when there's more than one (Daniel, 2026-11-13). Book lists know
  // no books still to come, so they sit out Coming soon.
  const GAME_SOURCES = /^(rawg|igdb|steamgriddb)(-steam-gg)?$|^steam$/;
  const BOOK_LIST_SOURCES = new Set(["openlibrary", "googlebooks", "hardcover"]);
  function discoverCandidates(configured, keys, kind) {
    const out = [];
    const add = (s) => { if (s && !out.includes(s)) out.push(s); };
    if (window.LifeLogMedia.supportsDiscover(configured)) add(configured);
    if (GAME_SOURCES.test(configured)) {
      const tail = configured.endsWith("-steam-gg") ? "-steam-gg" : "";
      if (String(keys.rawg || "").trim()) add("rawg" + tail);
      if (String(keys.igdb || "").trim() && String(keys.igdbSecret || "").trim()) add("igdb" + tail);
    } else if (BOOK_LIST_SOURCES.has(configured)) {
      if (String(keys.nyt || "").trim()) add("nyt-" + configured);
      if (String(keys.hardcover || "").trim()) add("hardcover");
    }
    return kind === "upcoming" ? out.filter((s) => !s.startsWith("nyt-") && s !== "hardcover") : out;
  }
  // The list picked on each category's card, per device: it's a way of
  // looking, like the Discover kind, not something to sync.
  const DISCOVER_PICK_KEY = "lifelog-discover-pick-v1";
  function discoverPicks() {
    try { return JSON.parse(localStorage.getItem(DISCOVER_PICK_KEY)) || {}; } catch (e) { return {}; }
  }
  function setDiscoverPick(cats, source) {
    const all = discoverPicks();
    for (const c of cats) all[c] = source;
    try { localStorage.setItem(DISCOVER_PICK_KEY, JSON.stringify(all)); } catch (e) {}
  }

  // Two maps: the sources that can answer, and the ones a key away from it.
  // A source with no such list anywhere — Open Library, Google Books,
  // MusicBrainz — is in neither, and gets no card: there is nothing you
  // could do about books having no charts, and saying so on every visit is
  // just a dead tile in the grid. Only the fixable case earns a card, since
  // that one names the key that would fill it.
  function discoverSourceMap() {
    const cfg = state.data.settings.mediaCategorySources || {};
    const keys = state.data.settings.mediaKeys || DEFAULT_SETTINGS.mediaKeys;
    // The category chips narrow this the same way they narrow Entries and
    // Next releases — an empty set means everything (getFilteredBacklog's
    // rule). Until 0.137.0 Discover was the one backlog surface where the
    // chip row above it did nothing: narrowing to Games still sat a books
    // card and an anime card beside it.
    const cf = state.activeCats;
    const lists = new Map(), needsKey = new Map(), choices = new Map();
    const picks = discoverPicks();
    for (const c of state.data.categories) {
      if (cf.size && !cf.has(c.name)) continue;
      const configured = cfg[c.name];
      if (!configured) continue;
      const candidates = discoverCandidates(configured, keys, discoverKind);
      if (!candidates.length && discoverKind === "upcoming" && (BOOK_LIST_SOURCES.has(configured))) continue;
      const listSource = candidates.includes(picks[c.name]) ? picks[c.name] : candidates[0];
      if (listSource) {
        if (!lists.has(listSource)) { lists.set(listSource, []); choices.set(listSource, candidates); }
        lists.get(listSource).push(c.name);
      } else if (DISCOVER_STANDIN[configured]) {
        if (!needsKey.has(configured)) needsKey.set(configured, []);
        needsKey.get(configured).push(c.name);
      }
    }
    return { lists, needsKey, choices };
  }

  function discoverUnavailableNote(source) {
    if (String(DISCOVER_STANDIN[source] || "").startsWith("nyt-")) {
      return i18n.t("Books have no popularity list of their own. Set a New York Times key or a Hardcover token in Settings → Media lookups and this shows the NYT bestsellers or Hardcover's trending.");
    }
    return i18n.t("{source} publishes no popularity list of its own. Set a RAWG key or IGDB's client ID and secret in Settings → Media lookups and this fills in from there instead.", { source: MEDIA_SOURCE_LABELS[source] || source });
  }

  function discoverCache() {
    try { return JSON.parse(localStorage.getItem(DISCOVER_CACHE_KEY)) || {}; }
    catch (e) { return {}; }
  }
  function discoverCacheRead(key) {
    const hit = discoverCache()[key];
    return hit && Array.isArray(hit.rows) && Date.now() - hit.at < DISCOVER_TTL_MS ? hit.rows : null;
  }
  function discoverCacheWrite(key, rows) {
    const all = discoverCache();
    all[key] = { at: Date.now(), rows };
    try { localStorage.setItem(DISCOVER_CACHE_KEY, JSON.stringify(all)); } catch (e) {}
  }

  // Discover rows come from RAWG, which has no Early Access field: the only
  // source that states it is Steam (see steamEarlyAccess in media.js). So a
  // row's flag costs two requests — RAWG's store links for the App ID, then
  // Steam's app details for the genres — which is far too much to spend on
  // every glance at the mode. Each title is therefore asked once and
  // remembered for a week: a game leaves Early Access exactly once, and
  // hearing about it a day late costs nothing.
  //
  // Only for rawg-steam-gg, the source whose "+" resolves a Steam App ID
  // anyway. Elsewhere the answer would have nowhere to go once you added the
  // row, and the requests would buy the list a badge and the item nothing.
  const DISCOVER_EA_KEY = "lifelog-discover-ea-v1";
  const DISCOVER_EA_TTL_MS = 7 * 24 * 60 * 60 * 1000;
  const discoverEaRuns = new Set(); // "<source>|<kind>" already enriched this session

  function discoverEaCache() {
    try { return JSON.parse(localStorage.getItem(DISCOVER_EA_KEY)) || {}; }
    catch (e) { return {}; }
  }
  function discoverEaWrite(cache) {
    try { localStorage.setItem(DISCOVER_EA_KEY, JSON.stringify(cache)); } catch (e) {}
  }
  // Stamps what's already known onto the rows themselves, so discoverRow can
  // read it the same way a backlog item carries the flag.
  function applyDiscoverEarlyAccess(rows, cache) {
    const now = Date.now();
    for (const r of rows) {
      const hit = r.id && cache[r.id];
      if (hit && now - hit.at < DISCOVER_EA_TTL_MS) r.earlyAccess = hit.earlyAccess;
    }
  }

  async function loadDiscoverEarlyAccess(source, kind, rows, keys) {
    if (source !== "rawg-steam-gg" || !keys.rawg || !window.LifeLogMedia) return;
    const proxyUrl = window.LifeLogPlatform.steamProxy(state.data.settings.steam?.proxyUrl);
    if (!proxyUrl) return;
    const runKey = source + "|" + kind;
    if (discoverEaRuns.has(runKey)) return;
    discoverEaRuns.add(runKey);
    const cache = discoverEaCache();
    const now = Date.now();
    const pending = rows.filter((r) => r.id && !(cache[r.id] && now - cache[r.id].at < DISCOVER_EA_TTL_MS));
    if (!pending.length) return;
    for (const r of pending) {
      const appId = await window.LifeLogMedia.fetchRawgSteamAppId(r.id, keys.rawg);
      const details = appId ? await window.LifeLogMedia.fetchSteamAppDetails(appId, proxyUrl) : null;
      // A game with no Steam page is cached as "not in Early Access" rather
      // than left pending: the answer is as final as a Steam "no", and
      // without it every repaint would re-ask a question with no answer.
      cache[r.id] = { at: Date.now(), earlyAccess: !!(details && details.release && details.release.earlyAccess) };
      await sleep(300);
    }
    discoverEaWrite(cache);
    applyDiscoverEarlyAccess(rows, cache);
    repaintDiscoverSoon();
  }

  function sleep(ms) { return new Promise((r) => setTimeout(r, ms)); }

  // ---------- how far a discovered show has run (0.280.0) ----------
  // AniList and Jikan say whether a show is airing in the list itself; TMDB's
  // trending list doesn't, only each show's own page does. So a TMDB TV row
  // asks its page once (the same call its "+" makes), and the answer is kept
  // for a day: shows move on weekly, and a day-old "S2 airing · 5 of 10" is
  // close enough for a list you're browsing. Not for the upcoming list,
  // where nothing has started.
  const DISCOVER_AIRING_KEY = "lifelog-discover-airing-v1";
  const DISCOVER_AIRING_TTL_MS = 24 * 60 * 60 * 1000;
  const DISCOVER_AIRING_FIELDS = ["airing", "episodesOut", "episodesTotal", "airingSeason"];
  const discoverAiringRuns = new Set();

  function discoverAiringCache() {
    try { return JSON.parse(localStorage.getItem(DISCOVER_AIRING_KEY)) || {}; }
    catch (e) { return {}; }
  }
  function applyDiscoverAiring(source, rows, cache) {
    if (source !== "tmdb-tv") return;
    const now = Date.now();
    for (const r of rows) {
      const hit = r.id && cache[r.id];
      if (!hit || now - hit.at >= DISCOVER_AIRING_TTL_MS) continue;
      for (const k of DISCOVER_AIRING_FIELDS) { if (hit[k]) r[k] = hit[k]; }
    }
  }
  async function loadDiscoverAiring(source, kind, rows, keys) {
    if (source !== "tmdb-tv" || kind === "upcoming" || !keys.tmdb || !window.LifeLogMedia) return;
    const runKey = source + "|" + kind;
    if (discoverAiringRuns.has(runKey)) return;
    discoverAiringRuns.add(runKey);
    const cache = discoverAiringCache();
    const now = Date.now();
    // Expired entries go, so the store holds about one list's worth.
    for (const id of Object.keys(cache)) if (!(now - cache[id].at < DISCOVER_AIRING_TTL_MS)) delete cache[id];
    const pending = rows.filter((r) => r.id && !cache[r.id]);
    if (!pending.length) return;
    // Four at a time: twenty shows in a second or two, well inside TMDB's
    // rate limit.
    const queue = pending.slice();
    const worker = async () => {
      for (let r = queue.shift(); r; r = queue.shift()) {
        let d = null;
        try { d = await window.LifeLogMedia.fetchDetails(r.id, "tmdb-tv", keys); } catch (e) { d = null; }
        const hit = { at: Date.now() };
        if (d) for (const k of DISCOVER_AIRING_FIELDS) { if (d[k]) hit[k] = d[k]; }
        cache[r.id] = hit;
      }
    };
    await Promise.all([worker(), worker(), worker(), worker()]);
    try { localStorage.setItem(DISCOVER_AIRING_KEY, JSON.stringify(cache)); } catch (e) {}
    applyDiscoverAiring(source, rows, cache);
    repaintDiscoverSoon();
  }

  // Starts whatever hasn't been asked for yet and repaints once the answers
  // land — debounced, so four sources finishing a few hundred ms apart don't
  // each redraw the grid underneath you.
  // Terminates because discoverRuns doubles as the "already handled" set:
  // the repaint this schedules runs an ensureDiscover that finds every key
  // present and schedules nothing further.
  function repaintDiscoverSoon() {
    clearTimeout(discoverRenderTimer);
    discoverRenderTimer = setTimeout(() => {
      if (state.view === "backlog" && state.backlogMode === "discover") render();
    }, 200);
  }

  function ensureDiscover(sources, opts) {
    const force = !!(opts && opts.force);
    const keys = state.data.settings.mediaKeys || DEFAULT_SETTINGS.mediaKeys;
    let adopted = false;
    for (const source of sources) {
      const key = source + "|" + discoverKind;
      if (!force && discoverRuns.has(key)) continue;
      const cached = force ? null : discoverCacheRead(key);
      // A cache hit has to repaint too, not just fill the map: on a fresh
      // load the render that called this had already drawn "Loading…", and
      // without a second pass it would sit there over a full set of rows.
      if (cached) { discoverRuns.set(key, { status: "ok", rows: cached }); adopted = true; continue; }
      discoverRuns.set(key, { status: "loading", rows: [] });
      window.LifeLogMedia.discover(source, discoverKind, keys, window.LifeLogPlatform.steamProxy((state.data.settings.steam || {}).proxyUrl))
        .catch(() => [])
        .then((rows) => {
          discoverRuns.set(key, { status: "ok", rows: rows || [] });
          if (rows && rows.length) discoverCacheWrite(key, rows);
          repaintDiscoverSoon();
        });
    }
    if (adopted) repaintDiscoverSoon();
  }

  // "Next in the series" (0.275.0): once a synced title is logged as done,
  // its source is asked what follows it (see nextInSeries in media.js), and
  // the answer is offered in the toast — one tap opens the backlog sheet
  // with it filled in, exactly as a Discover pick would. Nothing is filed on
  // its own, and an offer for a title already in the backlog or the log
  // is dropped, since "you already have this" isn't an offer. Silent on any
  // failure: the entry was saved either way, and the lookup is a bonus.
  async function offerNextInSeries(entry) {
    if (!entry || !entry.mediaId || !entry.mediaSource || !window.LifeLogMedia) return;
    const keys = state.data.settings.mediaKeys || DEFAULT_SETTINGS.mediaKeys;
    let next = null;
    try { next = await window.LifeLogMedia.nextInSeries(entry.mediaId, entry.mediaSource, keys, entry.title, window.LifeLogPlatform.steamProxy((state.data.settings.steam || {}).proxyUrl)); } catch (e) { next = null; }
    if (!next || !next.title) return;
    if (discoverOwnedTag(next.title, discoverOwnedIndex())) return;
    toast(i18n.t("Next in the series: {title}", { title: next.title }), false, {
      label: i18n.t("Add to backlog"),
      onClick: () => {
        openBacklogModal(null, entry.category);
        applyMediaResult(next, keys).catch(() => toast(i18n.t("Couldn't fetch the full details for that one")));
      },
    });
  }

  // Everything you already have, keyed by titleKey rather than by the raw
  // string: a source writing "Slime Season 4" and an entry of yours reading
  // "Slime S4" are the same thing, and comparing the text as typed missed
  // every one of those. Built once per render — 40 rows against every entry
  // you own is a lot of scanning to redo per row.
  function discoverOwnedIndex() {
    const inBacklog = new Set(), logged = new Set();
    for (const b of state.data.backlog) {
      const k = window.LifeLogMedia.titleKey(b.title);
      if (k) inBacklog.add(k);
    }
    for (const e of state.data.entries) {
      const k = window.LifeLogMedia.titleKey(e.title);
      if (k) logged.add(k);
    }
    return { inBacklog, logged };
  }

  // The tag is the mild answer to "you already have this"; "Hide what I
  // have" is the blunt one, and both read this so the two can't disagree.
  function discoverOwnedTag(title, owned) {
    const k = window.LifeLogMedia.titleKey(title);
    if (!k) return "";
    if (owned.inBacklog.has(k)) return i18n.t("In backlog");
    if (owned.logged.has(k)) return i18n.t("Logged");
    return "";
  }

  function discoverVisibleRows(rows, owned) {
    return state.visual.discoverHideOwned
      ? rows.filter((r) => !discoverOwnedTag(r.title, owned))
      : rows;
  }

  function discoverRow(r, catName, keys, owned) {
    const rich = state.visual.backlogCoverSize !== "none";
    const row = el("div", rich ? "backlog-item-rich dsc-row" : "entry dsc-row");
    if (rich && r.coverUrl) {
      row.appendChild(coverEl(r.coverUrl, r.title, "bl-cover " + (state.visual.backlogCoverSize === "small" ? "cover-sm" : "cover-lg"), catName));
    } else if (rich) {
      row.appendChild(emptyCoverEl("bl-cover cover-empty", catName));
    }
    const body = el("div", "bl-body");
    const titleRow = el("div", "bl-title-row");
    const title = el("span", "bl-title", r.title); title.title = r.title;
    titleRow.appendChild(title);
    const tag = discoverOwnedTag(r.title, owned);
    if (tag) titleRow.appendChild(el("span", "dsc-tag", tag));
    body.appendChild(titleRow);
    // Same meta line a backlog row gets, off the same builder — a discovered
    // title reads exactly like the one it becomes. The keys it doesn't carry
    // (mediaSource/mediaId) are the price lookup's, and a row you don't own
    // has no price to show.
    appendBacklogMeta(body, {
      externalRating: r.externalRating,
      releaseYear: r.year,
      releaseDate: r.releaseDate,
      releasePrecision: r.releasePrecision,
      releaseStatus: r.releaseStatus,
      earlyAccess: r.earlyAccess,
      airing: r.airing,
      episodesOut: r.episodesOut,
      episodesTotal: r.episodesTotal,
      airingSeason: r.airingSeason,
      mediaSource: r.source,
      length: r.length,
      summary: r.summary,
    }, { summary: state.visual.backlogSummaries !== "hide" });
    row.appendChild(body);
    const add = el("button", "btn btn-sm dsc-add", "+");
    add.type = "button";
    add.title = i18n.t("Add to {group}", { group: catName });
    add.setAttribute("aria-label", add.title);
    row.appendChild(add);
    // The modal opens rather than the item being filed silently: the
    // category is a guess (a source can cover several), and the details call
    // below lands a beat later, so there's something to watch fill in before
    // you commit it.
    return row;
  }

  // The Covers layout's Discover result: tapping it adds it, as a row does.
  function discoverTile(r, catName, owned) {
    const tile = backlogTile({ id: r.id, title: r.title, category: catName, coverUrl: r.coverUrl });
    tile.removeAttribute("data-id");
    const tag = discoverOwnedTag(r.title, owned);
    if (tag) tile.appendChild(el("span", "bl-tile-caption dsc-tag", tag));
    return tile;
  }

  // Discover is the one view whose rows cannot resolve themselves by id at
  // click time, because a result is not stored anywhere — `r` *is* the data,
  // straight off the network, and a refresh replaces the object for a given
  // id with a new one. So the current result rides on the node and the
  // handler reads it there. Everywhere else, looking the item up in
  // state.data is both simpler and safer; this is the exception, not a
  // pattern to copy.
  const dscResult = new WeakMap();

  function createDiscoverRow(cls) {
    const row = el("div", cls);
    row.onclick = () => {
      const cur = dscResult.get(row);
      if (!cur) return;
      // The modal opens rather than the item being filed silently: the
      // category is a guess (a source can cover several), and the details
      // call below lands a beat later, so there's something to watch fill in
      // before you commit it.
      openBacklogModal(null, cur.catName);
      const picked = cur.r.lookup ? lookUpListed(cur.r, cur.keys) : Promise.resolve(cur.r);
      picked.then((r) => (r ? applyMediaResult(r, cur.keys) : fillListed(cur.r)))
        .catch(() => toast(i18n.t("Couldn't fetch the full details for that one")));
    };
    return row;
  }

  // A bestseller (0.272.0) is only a title and an author: it's found in the
  // category's own source, so it's added just as a searched book would be.
  // Not found there, it's added as NYT describes it.
  async function lookUpListed(r, keys) {
    const proxyUrl = window.LifeLogPlatform.steamProxy((state.data.settings.steam || {}).proxyUrl);
    const results = await window.LifeLogMedia.search(r.title, r.source, keys, proxyUrl, r.author);
    return window.LifeLogMedia.pickMatch(results, r.title);
  }
  function fillListed(r) {
    $("#bTitle").value = r.title;
    fillAuthor("b", r.author);
    if (!$("#bCoverUrl").value) $("#bCoverUrl").value = r.coverUrl || "";
    if (r.summary) $("#bSummary").value = r.summary;
  }

  function discoverKindBar(sources) {
    const bar = el("div", "backlog-mode-bar");
    const group = el("div", "seg");
    for (const [kind, label] of DISCOVER_KINDS) {
      const btn = el("button", "seg-btn", label);
      btn.type = "button";
      const active = discoverKind === kind;
      btn.classList.toggle("active", active);
      btn.setAttribute("aria-pressed", String(active));
      btn.onclick = () => { if (discoverKind !== kind) { discoverKind = kind; render(); } };
      group.appendChild(btn);
    }
    bar.appendChild(group);
    // The toggle and the refresh are one right-hand group, on the right like
    // every mode's (0.224.0). Short labels and an icon-only ↻ keep the whole
    // bar on one line on a phone; the full wording is in the titles. If a
    // wide font still wraps it, the group stays on the right.
    const right = el("div", "dsc-bar-right");
    right.appendChild(discoverHideOwnedToggle());
    const refresh = el("button", "btn btn-sm dsc-refresh");
    refresh.appendChild(ico("refresh-cw"));
    refresh.type = "button";
    refresh.title = i18n.t("Refresh: fetch these lists again, ignoring the six-hour cache");
    refresh.setAttribute("aria-label", i18n.t("Refresh"));
    refresh.hidden = !sources.length;
    refresh.onclick = () => { ensureDiscover(sources, { force: true }); render(); };
    right.appendChild(refresh);
    bar.appendChild(right);
    return bar;
  }

  // Lives in the bar rather than Settings: it's a knob you reach for while
  // reading the list, and the answer changes the moment you add something.
  function discoverHideOwnedToggle() {
    const label = el("label", "dsc-toggle");
    const cb = document.createElement("input");
    cb.type = "checkbox";
    cb.checked = state.visual.discoverHideOwned;
    cb.onchange = () => {
      state.visual.discoverHideOwned = cb.checked;
      saveVisualSettings(state.visual);
      render();
    };
    label.appendChild(cb);
    label.appendChild(document.createTextNode(i18n.t("Hide owned")));
    label.title = i18n.t("Leave out anything already in your backlog or already logged");
    return label;
  }

  // One card per source, with the category names it covers as the heading —
  // the source label opposite is what says where the list came from, which
  // matters most when RAWG is standing in for a category set to something
  // else.
  function discoverCardHead(title, sourceLabel, sw) {
    const head = el("div", "backlog-section-head");
    head.appendChild(el("span", "backlog-section-name", title));
    if (sw && sw.choices.length > 1) {
      const group = el("div", "seg dsc-switch");
      group.setAttribute("role", "group");
      group.setAttribute("aria-label", i18n.t("List for {title}", { title }));
      for (const s of sw.choices) {
        const btn = el("button", "seg-btn", MEDIA_SOURCE_LABELS[s] || s);
        btn.type = "button";
        const on = s === sw.current;
        btn.classList.toggle("active", on);
        btn.setAttribute("aria-pressed", String(on));
        btn.onclick = () => { if (!on) { setDiscoverPick(sw.cats, s); render(); } };
        group.appendChild(btn);
      }
      head.appendChild(group);
    } else {
      head.appendChild(el("span", "backlog-section-count dsc-source", sourceLabel));
    }
    return head;
  }

  // A card is a head plus a list, both kept across renders so a refresh
  // refills the rows rather than replacing the grid. The parts a card can
  // show instead of rows — Loading, "nothing came back", "you already have
  // all of these", the hidden-count footnote — ride in the same keyed list
  // under reserved keys, the way every other view's furniture does.
  function fillDiscoverCard(card, title, sourceLabel, parts, sw) {
    // The card keeps the shape every other backlog section has — a head and
    // a .backlog-list — so it inherits the same CSS. Only the list's children
    // are reconciled; the head is small enough to refill.
    let head = card.firstElementChild, list = card.lastElementChild;
    if (!head || !list || head === list) {
      head = discoverCardHead(title, sourceLabel, sw);
      list = el("div", "backlog-list");
      card.replaceChildren(head, list);
    } else {
      adopt(head, discoverCardHead(title, sourceLabel, sw));
    }
    const covers = coversLayout();
    list.classList.toggle("bl-covers", covers);
    const shape = covers ? "bl-tile dsc-tile" : rowShapeFor("discover");
    reconcile(list, parts, {
      epoch: shape,
      keyOf: (part) => part.key,
      create: (part) => (part.kind === "row" ? createDiscoverRow(shape) : el("p", "dsc-note")),
      update: (node, part) => {
        if (part.kind === "note") { node.textContent = part.text; return; }
        dscResult.set(node, { r: part.r, catName: part.catName, keys: part.keys });
        adopt(node, covers ? discoverTile(part.r, part.catName, part.owned) : discoverRow(part.r, part.catName, part.keys, part.owned));
      },
    });
  }

  // Held across renders like every other view's root, so a refresh refills
  // the cards instead of replacing the grid — the flash on every fetch was
  // the only thing converting Discover was ever going to fix.
  let dscRootEl = null, dscBarEl = null, dscGridEl = null;

  function renderDiscover(root) {
    const { lists, needsKey, choices } = discoverSourceMap();
    if (!lists.size && !needsKey.size) {
      // Two different dead ends, and telling them apart matters: one is
      // something you set up, the other is a chip you can click off.
      root.appendChild(emptyState(state.activeCats.size
        ? i18n.t("Nothing to discover in the categories you've narrowed to — none of them uses a source that publishes a popularity list. Clear the category chips to see the rest, or set a source in Settings → Media lookups.")
        : i18n.t("Discover follows the media sources your categories use, and none of the ones you've set publishes a popularity list. RAWG, TMDB, AniList and Jikan do — set one for a category in Settings → Media lookups.")));
      return;
    }
    const sources = [...lists.keys()];
    if (!dscRootEl) {
      dscRootEl = document.createElement("div");
      dscBarEl = discoverKindBar(sources);
      dscGridEl = el("div", "backlog-grid");
      dscRootEl.append(dscBarEl, dscGridEl);
    } else {
      // Its buttons are children, so their handlers travel with the refill.
      adopt(dscBarEl, discoverKindBar(sources));
    }
    root.appendChild(dscRootEl);
    dscGridEl.classList.toggle("is-covers", coversLayout());

    const keys = state.data.settings.mediaKeys || DEFAULT_SETTINGS.mediaKeys;
    const owned = discoverOwnedIndex();

    const cards = [];
    for (const [source, cats] of lists) {
      const run = discoverRuns.get(source + "|" + discoverKind);
      const rows = run ? discoverVisibleRows(run.rows, owned) : [];
      const hidden = run ? run.rows.length - rows.length : 0;
      const parts = [];
      if (!run || run.status === "loading") {
        parts.push({ key: "__loading", kind: "note", text: i18n.t("Loading…") });
      } else if (!run.rows.length) {
        parts.push({ key: "__none", kind: "note", text: i18n.t("Nothing came back. Check this source's API key in Settings → Media lookups.") });
      } else if (!rows.length) {
        parts.push({ key: "__owned", kind: "note", text: i18n.t("You already have all {n} of these.", { n: run.rows.length }) });
      } else {
        applyDiscoverEarlyAccess(rows, discoverEaCache());
        applyDiscoverAiring(source, rows, discoverAiringCache());
        // Keyed by source as well as result id: two sources can return the
        // same id for different things, and the cards share no key space.
        for (const r of rows) parts.push({ key: source + "|" + r.id, kind: "row", r, catName: cats[0], keys, owned });
        // The visible rows, not run.rows: a title you already have is
        // filtered out of the list, and asking Steam about it would spend
        // two requests on a badge nobody sees.
        loadDiscoverEarlyAccess(source, discoverKind, rows, keys);
        loadDiscoverAiring(source, discoverKind, rows, keys);
        // Says the filter did something, so a short list doesn't read as a
        // thin one from the source.
        if (hidden) parts.push({ key: "__hidden", kind: "note", text: i18n.tn(hidden, "{n} already yours, hidden", "{n} already yours, hidden") });
      }
      cards.push({ key: "src:" + cats.join("|"), title: cats.join(" · "), sourceLabel: MEDIA_SOURCE_LABELS[source] || source, parts, sw: { choices: choices.get(source) || [source], current: source, cats } });
    }
    for (const [source, cats] of needsKey) {
      cards.push({
        key: "nokey:" + source,
        title: cats.join(" · "),
        sourceLabel: MEDIA_SOURCE_LABELS[source] || source,
        parts: [{ key: "__unavailable", kind: "note", text: discoverUnavailableNote(source) }],
      });
    }

    reconcile(dscGridEl, cards, {
      keyOf: (c) => c.key,
      create: () => el("div", "backlog-section"),
      update: (card, c) => fillDiscoverCard(card, c.title, c.sourceLabel, c.parts, c.sw),
    });
    ensureDiscover(sources);
  }

  // The Backlog view's three layouts. Kept as a mode switch rather than a
  // sixth tab: the first two are the same items either way, and the bottom
  // nav on a phone has no room to spare.
  // Exported as ids so app.js's swipe-between-modes can read the same list
  // this bar draws from — two copies would be two orders waiting to disagree
  // about what a swipe left lands on.
  // "List" since 0.231.0, when each tab's first mode got a name of its own
  // (it was "Entries", like the others'). It was "By category" with the id
  // "category" until 0.128.0; applySavedUi in app.js translates the stored one.
  const MODES = [["entries", i18n.t("List"), "star"], ["upcoming", i18n.t("Next releases"), "clock"], ["discover", i18n.t("Discover"), "compass"]];
  // The switch itself lives on the tab now on both layouts — held on a phone,
  // hovered on a desktop (see the mode fan and the tab menu in app.js) — so
  // only what the bar carries besides it is drawn here.
  function renderBacklogModeBar(root, items) {
    const bar = el("div", "backlog-mode-bar");
    if (state.backlogMode === "upcoming") {
      const n = upcomingItems().length;
      bar.appendChild(el("span", "backlog-mode-count", n ? i18n.tn(n, "{n} title waiting", "{n} titles waiting") : i18n.t("Nothing waiting")));
      bar.appendChild(upcomingWeekGroup());
    } else if (state.backlogMode === "entries") {
      // What's been started is on the Timeline's In progress card (0.218.0).
      // The "▶ N in progress" link that pointed there was removed in 0.223.0.
      // Not in Discover: the draw is from your own list, and offering it
      // beside a wall of things you do not own reads as if it might pick one.
      const pick = makePickGroup(items);
      if (pick) bar.appendChild(pick);
    }
    if (bar.firstChild) root.appendChild(bar);
  }

  // A category's count, split by default into what you could actually sit
  // down with today and everything you couldn't — one flat number counted a
  // shelf of things you're waiting on, or gave up on, as if they were things
  // you'd been putting off. The asides are the same bands the list sorts
  // into, taken in the same order and by the same tests, so the header and
  // the rows under it can never disagree about what's what. Settings →
  // Appearance turns the whole split off.
  function backlogCountEl(items) {
    const span = el("span", "backlog-section-count", String(items.length));
    if (state.visual.backlogCounts !== "split") return span;
    // Dropped first — you've given up on it whatever state it's in — and
    // then straight off releaseStateOf, so an aside can't disagree with the
    // band its rows sort into and nothing lands in two asides at once.
    const kept = items.filter((b) => !b.dropped);
    const dropped = items.length - kept.length;
    const pending = kept.filter((b) => releaseStateOf(b) === "waiting").length;
    const unfinished = kept.filter((b) => releaseStateOf(b) === "early-access");
    const ea = unfinished.length;
    const rest = items.length - dropped - pending - ea;
    // "EA" rather than the full words: spelled out, a three-digit count with
    // several asides is long enough to push a category name to "G…" on a
    // phone (the name is what shrinks — see .backlog-section-name). The row
    // badge below says "Early Access" in full, and it reads unambiguously
    // among the others.
    const asides = [ea && i18n.t("+{n} {what}", { n: ea, what: unfinishedLabel(unfinished, true) }), pending && i18n.t("+{n} unreleased", { n: pending }), dropped && i18n.t("+{n} dropped", { n: dropped })].filter(Boolean);
    // Nothing set aside, or a single aside that accounts for the whole
    // category: either way the split would be one number and a parenthesis
    // saying the same thing twice.
    if (!asides.length) return span;
    if (!rest && asides.length === 1) return span;
    span.textContent = String(rest);
    span.appendChild(el("span", "bl-count-pending",
      "(" + asides.join(", ") + ")"));
    return span;
  }

  // Prices land well after the render that requested them, and the loader
  // only patches the price spans in place — so a list ordered by price would
  // sit in its priceless order until something else redrew it. One redraw,
  // and only when the order actually depends on the numbers that arrived.
  // The epoch guard is what stops the redraw from asking for prices again
  // and redrawing forever.
  let seenPriceEpoch = -1;
  function watchPricesForSort() {
    const epoch = priceEpoch();
    if (backlogSort() !== "price" || epoch === seenPriceEpoch) return;
    seenPriceEpoch = epoch;
    render();
  }

  let blGridEl = null, upGridEl = null;

  function renderBacklog(root) {
    const items = getFilteredBacklog()
      .slice().sort((a, b) => (a.createdAt || "").localeCompare(b.createdAt || ""));
    // Into the slot under the filters, not into `root`: see the comment on
    // #modeSlot in index.html. It's rendered before the first-run empty state
    // below returns, so what it carries survives an empty backlog.
    renderBacklogModeBar($("#modeSlot"), items);
    if (state.backlogMode === "discover") { renderDiscover(root); return; }
    if (!state.data.backlog.length) {
      root.appendChild(emptyState({
        glyph: "star",
        title: i18n.t("Your backlog is empty"),
        body: i18n.t("Add things you want to get to. They sit here grouped by category and sorted by priority, until the day you log them."),
        action: i18n.t("Add to backlog"),
        onAction: () => openBacklogModal(null),
        hint: i18n.t("Higher-priority items rise to the top of their category."),
      }));
      return;
    }
    if (state.backlogMode === "upcoming") { renderUpcoming(root); return; }
    if (!items.length) {
      root.appendChild(emptyState(i18n.t("No backlog items match your filters.")));
      return;
    }
    const byCat = groupBy(items, (b) => b.category);
    const order = state.data.categories.map((c) => c.name).filter((n) => byCat[n]);
    for (const n of Object.keys(byCat)) if (!order.includes(n)) order.push(n);
    // Held across renders so the sections, rows and their listeners survive
    // app.js clearing #viewBody on its way through.
    if (!blGridEl) blGridEl = el("div", "backlog-grid");
    const grid = blGridEl;
    grid.classList.toggle("is-covers", coversLayout());
    const sections = [];
    for (const catName of order) {
      const catItems = byCat[catName];
      const section = el("div", "backlog-section");
      const head = el("div", "backlog-section-head");
      if (state.bulk.active) {
        // Only what's on screen: with a band folded away, a select-all over
        // every item in the category would tick rows you can't see and then
        // delete them.
        const selectable = catItems.filter((b) => bandIsOpen(catName, bandOf(b)));
        const allSelected = selectable.length > 0 && selectable.every((b) => state.bulk.selected.has(b.id));
        const cb = document.createElement("input");
        cb.type = "checkbox"; cb.className = "bulk-check"; cb.checked = allSelected;
        cb.indeterminate = !allSelected && selectable.some((b) => state.bulk.selected.has(b.id));
        cb.title = i18n.t("Select all in {group}", { group: catName });
        cb.onclick = (ev) => { ev.stopPropagation(); toggleBulkCategoryAll(selectable); };
        head.appendChild(cb);
      }
      // Dot and name in one box so the header can wrap the count onto a
      // second line (a split count naming three asides doesn't fit beside a
      // name on a phone) without the dot ever parting from the name it
      // colours. The box is also what the name ellipses against.
      const title = el("div", "backlog-section-title");
      const dot = el("span", "dot"); dot.style.background = colorOf(catName);
      title.appendChild(dot);
      title.appendChild(el("span", "backlog-section-name", catName));
      head.appendChild(title);
      head.appendChild(backlogCountEl(catItems));
      if (!state.bulk.active) {
        const addBtn = el("button", "month-add-btn", "+");
        addBtn.type = "button";
        addBtn.title = i18n.t("Add to {group}", { group: catName });
        addBtn.setAttribute("aria-label", addBtn.title);
        addBtn.onclick = (ev) => { ev.stopPropagation(); openBacklogModal(null, catName); };
        head.appendChild(addBtn);
      }
      section.appendChild(head);
      const list = el("div", "backlog-list");
      section.appendChild(list);

      sections.push({
        key: catName, header: head, node: section, bodyEl: list,
        keepBody: true,
        build: (body) => {
          const sorted = catItems.slice().sort(compareBacklog);
          // Dropped is split out rather than walked with the rest: its
          // separator is the only one that has to exist even when no band
          // boundary was crossed (a category with nothing BUT dropped items
          // would otherwise have no bar to press, and its rows would be
          // unreachable once collapsed).
          // The foldable bands are split out of the walk below rather than
          // handled by it: their separators have to exist even when no band
          // boundary was crossed into them (a category with nothing BUT
          // unreleased items would otherwise have no bar to press, and its
          // rows would be unreachable once collapsed).
          const folded = new Map(FOLD_BANDS.map((f) => [f.band, []]));
          const plain = [];
          for (const b of sorted) {
            const list = folded.get(bandOf(b));
            (list || plain).push(b);
          }
          // One dashed separator per boundary the unfoldable part actually
          // has — named for the band being entered, so a list missing a band
          // in the middle still reads correctly.
          //
          // The separators ride in the same keyed list as the rows, under a
          // key naming the band they open. Bands are ordered and a boundary
          // into one can happen at most once, so those keys are unique; left
          // unkeyed they would drift out of place the first time a row moved
          // across a band (star something, and it does).
          const parts = [];
          let lastBand = -1;
          for (const b of plain) {
            const band = bandOf(b);
            if (lastBand !== -1 && band !== lastBand) {
              parts.push({ key: "sep-" + band, kind: "sep", cls: BAND_SEPARATORS[band] });
            }
            lastBand = band;
            parts.push({ key: b.id, kind: "row", item: b });
          }
          for (const f of FOLD_BANDS) {
            const items = folded.get(f.band);
            if (!items.length) continue;
            const foldable = bandFoldable(f.band);
            const open = bandIsOpen(catName, f.band);
            // The key encodes the kind, not just the band: reconcile only
            // calls create() for a key it has not seen, so a bar and a rule
            // sharing "sep-3" meant switching the setting reused whichever
            // node was already there and update() quietly did nothing to it.
            parts.push(foldable
              ? { key: "fold-" + f.band, kind: "fold", band: f.band, label: f.band === 2 ? unfinishedLabel(items) : f.label, n: items.length, open }
              : { key: "sep-" + f.band, kind: "sep", cls: f.cls });
            // Collapsed means not built at all, not hidden: a band you have
            // folded away shouldn't cost a node or a cover request.
            if (open) for (const b of items) parts.push({ key: b.id, kind: "row", item: b });
          }
          const covers = coversLayout();
          body.classList.toggle("bl-covers", covers);
          const shape = covers ? "bl-tile" : rowShapeFor("entries");
          reconcile(body, parts, {
            epoch: shape,
            // Star something and its row crosses the band rule; drop it and
            // it goes the other way. This is where that reads as movement.
            animate: true,
            keyOf: (part) => part.key,
            create: (part) => {
              if (part.kind === "fold") return createBandToggle(catName, part.band);
              if (part.kind === "sep") return el("div", part.cls);
              return createBacklogRow(part.item.id, shape);
            },
            // A plain separator's class is fixed by its key, so it never
            // needs one. A fold bar's label and count do change.
            update: (node, part) => {
              if (part.kind === "row") adopt(node, covers ? backlogTile(part.item) : backlogRow(part.item));
              else if (part.kind === "fold") fillBandToggle(node, part.label, part.n, part.open);
            },
          });
          // Scoped to just this category's items — the old single call over
          // everything patched .bl-price spans that, under lazy sections,
          // mostly don't exist in the DOM yet. priceCache is shared/keyed by
          // mediaId, so sections that build later resolve through its cached
          // fast path instead of re-fetching.
          loadBacklogPrices(catItems).then(watchPricesForSort);
        },
      });
    }
    root.appendChild(grid);
    renderLazySections(grid, sections);
    if (state.bulk.active) {
      root.appendChild(bulkActionBar({
        categories: state.data.categories,
        onMove: bulkMoveSelected,
        onDelete: bulkDeleteSelected,
        onSync: bulkSyncSelected,
      }));
    }
  }

  // A set-aside band's separator is a button, so the block behind it can be
  // folded away and a count on the bar is all it owes you until you ask.
  //
  // The category and band are read off the node at click time rather than
  // captured. adopt() carries attributes across a refill but not properties,
  // and a captured name is exactly the stale-handler trap NOTES.md describes
  // — a dataset value survives, a closure variable is one refactor from not.
  function createBandToggle(catName, band) {
    const btn = el("button", "backlog-dropped-toggle");
    btn.type = "button";
    btn.dataset.cat = catName;
    btn.dataset.band = String(band);
    btn.appendChild(el("span", "bdt-label"));
    btn.onclick = (ev) => {
      ev.stopPropagation();
      toggleBand(btn.dataset.cat, +btn.dataset.band);
      render();
    };
    return btn;
  }

  function fillBandToggle(node, label, n, open) {
    node.classList.toggle("is-open", open);
    node.setAttribute("aria-expanded", open ? "true" : "false");
    node.title = (open ? i18n.t("Hide {what}", { what: label.toLowerCase() }) : i18n.t("Show {what}", { what: label.toLowerCase() }));
    const lbl = node.querySelector(".bdt-label");
    if (lbl) lbl.textContent = `${open ? "\u25be" : "\u25b8"} ${label} ${n}`;
  }

  // The row's *contents*. Its click and long-press live in createBacklogRow —
  // see NOTES.md on why they can't be bound here.
  // Bound once per node, and by id rather than over the item: adopt() carries
  // attributes across a refill but not properties, so a captured item would go
  // stale the moment the row was refilled (the trap noteCard fell into — see
  // NOTES.md). attachLongPressSelect only reads .id, and a node's id is fixed
  // by the key it is reconciled under, so a bare { id } is correct there.
  //
  // `cls` differs per surface and per cover setting, which is exactly why
  // backlogCoverSize is an epoch: the two builders return different *root*
  // elements, so a reused node would be the wrong element wearing right data.
  function createBacklogRow(id, cls) {
    const row = el("div", cls);
    row.dataset.id = id;
    row.onclick = () => {
      if (state.bulk.active) { toggleBulkItem(id); return; }
      const b = (state.data.backlog || []).find((x) => x.id === id);
      if (b) openBacklogModal(b);
    };
    attachLongPressSelect(row, { id }, "backlog");
    return row;
  }

  // What a row's root element is, for a given surface, under the current
  // cover setting. Also the epoch: when this string changes, every row is
  // rebuilt rather than refilled.
  function rowShapeFor(surface) {
    const rich = state.visual.backlogCoverSize !== "none";
    if (surface === "upcoming") return rich ? "backlog-item-rich up-row" : "entry up-row";
    if (surface === "discover") return rich ? "backlog-item-rich dsc-row" : "entry dsc-row";
    return rich ? "backlog-item-rich" : "entry";
  }

  // ✓ beside it: done, log it. Just the glyph since 0.220.0, an icon button
  // like ▶ and ↩, with the word kept for the tooltip and screen readers.
  function doneButton(b) {
    const btn = el("button", "btn btn-sm bl-done");
    btn.appendChild(ico("check"));
    btn.type = "button";
    btn.title = i18n.t("Done — move to your log");
    btn.setAttribute("aria-label", i18n.t("Done: {title}", { title: b.title }));
    btn.onclick = (ev) => { ev.stopPropagation(); openEntryModal(null, b); };
    return btn;
  }

  // ▶ beside ✓: "I'm on this now" (0.218.0).
  function startButton(b) {
    const btn = el("button", "btn btn-sm bl-start");
    btn.appendChild(ico("play"));
    btn.type = "button";
    btn.title = i18n.t("Start — move to In progress");
    btn.setAttribute("aria-label", i18n.t("Start {title}", { title: b.title }));
    btn.onclick = (ev) => { ev.stopPropagation(); startItem(b.id); };
    return btn;
  }

  function backlogRow(b) {
    if (state.visual.backlogCoverSize !== "none") return backlogRowRich(b);
    const row = el("div", "entry");
    row.dataset.id = b.id;
    if (b.dropped) row.classList.add("is-dropped");
    if (state.bulk.active) row.appendChild(bulkCheckbox(b));
    row.appendChild(titleWithAuthor("etitle", b));
    if (b.priority) row.appendChild(priorityBadge());
    if (b.bought) row.appendChild(boughtTag());
    const saved = savedCount(b);
    if (saved) row.appendChild(savedCountEl(saved));
    if (!state.bulk.active) {
      if (categoryShows(b.category).inProgress) row.appendChild(startButton(b));
      row.appendChild(doneButton(b));
    }
    return row;
  }

  // A cover in the Covers layout (0.289.0): the art, the title under it, and
  // a mark in the corner for what the Show row filters on.
  function backlogTile(b, caption) {
    const tile = el("div", "bl-tile");
    tile.dataset.id = b.id;
    if (b.dropped) tile.classList.add("is-dropped");
    const art = el("div", "bl-tile-art");
    art.appendChild(tileCover(b.coverUrl, b.category));
    const marks = el("div", "bl-tile-marks");
    if (b.priority) marks.appendChild(tileMark("star", i18n.t("Starred"), "is-star"));
    if (b.bought) marks.appendChild(tileMark("shopping-bag", i18n.t("Bought")));
    else if (b.priceAlert > 0 && b.mediaSource === "steam") marks.appendChild(tileMark("bell", i18n.t("Price alert")));
    appendTileInfo(art, b, { price: true });
    if (marks.firstChild) art.appendChild(marks);
    if (state.bulk.active) art.appendChild(bulkCheckbox(b));
    tile.appendChild(art);
    tile.appendChild(el("span", "bl-tile-title", b.title));
    if (caption) { caption.classList.add("bl-tile-caption"); tile.appendChild(caption); }
    return tile;
  }

  // A tile's art: the bigger image where there is one, then the saved one,
  // then the category's tinted block. The Timeline's covers use it too.
  function tileCover(url, category) {
    const src = tileCoverUrl(url);
    if (!src) return emptyCoverEl("bl-tile-cover cover-empty", category);
    const img = coverEl(src, "", "bl-tile-cover", category);
    img.draggable = false;
    if (src !== url) {
      const fallback = img.onerror;
      img.onerror = () => { img.onerror = fallback; img.src = url; };
    }
    return img;
  }

  // What a cover hides, shown over it on hover (0.295.0): the release, the
  // scores, How Long to Beat's times (or the length) and, for a game not
  // bought yet, GG.deals' price, which loadBacklogPrices patches into the
  // .bl-price span like a list row's. Built only where there is a mouse:
  // a phone would never see it, and the Covers layout is its whole list.
  const canHover = () => !!(window.matchMedia && matchMedia("(hover: hover) and (pointer: fine)").matches);
  const RATING_SOURCES = { OL: "Open Library", Jikan: "MyAnimeList" };
  const HLTB_SHORT = [["story", i18n.t("Main")], ["extras", i18n.t("+ Extras")], ["complete", i18n.t("Complete")]];
  function appendTileInfo(art, item, opts) {
    if (!canHover()) return;
    const rows = [];
    const add = (label, value) => { if (value) rows.push([label, value]); };
    const year = yearOf(item);
    add(i18n.t("Release"), year ? String(year) : isUnreleased(item) ? i18n.t("TBA") : "");
    if (item.earlyAccess) add(i18n.t("Status"), i18n.t("Early Access"));
    else add(i18n.t("Status"), airingLabel(item));
    const saved = savedCount(item);
    if (saved) add(saved.manga ? i18n.t("Read") : i18n.t("Watched"), String(saved.n));
    const ext = String(item.externalRating || "").trim();
    const m = /^(\S+)\s+(.+)$/.exec(ext);
    if (m) add(RATING_SOURCES[m[2]] || m[2], m[1]); else add(i18n.t("Rating"), ext);
    const reviews = item.reviews || {};
    if (reviews.opencritic) add("OpenCritic", String(reviews.opencritic.score));
    // Metacritic's user score only where the source's own isn't Metacritic,
    // as on the sheet (0.282.2).
    if (reviews.metauser && !/Metacritic$/.test(ext)) add(i18n.t("Metacritic users"), String(reviews.metauser.score));
    const hltb = item.hltb || {};
    const timed = HLTB_SHORT.filter(([k]) => hltb[k] > 0);
    if (timed.length) for (const [k, label] of timed) add(label, window.LifeLogMedia.gameHours(hltb[k]));
    else add(i18n.t("Length"), Dates().lengthText(item.length));
    const box = el("div", "tile-info");
    box.setAttribute("aria-hidden", "true");
    for (const [label, value] of rows) box.appendChild(tileInfoRow(label, document.createTextNode(value)));
    if (opts && opts.price && item.mediaSource === "steam" && item.mediaId && !item.bought) {
      const price = el("span", "bl-price");
      price.dataset.appid = item.mediaId;
      box.appendChild(tileInfoRow(i18n.t("Price"), price)).classList.add("is-price");
      if (item.priceAlert > 0) box.appendChild(tileInfoRow(i18n.t("Alert at"), document.createTextNode("$" + Number(item.priceAlert).toFixed(2))));
    }
    if (box.firstChild) art.appendChild(box);
  }
  function tileInfoRow(label, value) {
    const row = el("div", "tile-info-row");
    row.appendChild(el("span", "tile-info-label", label));
    row.appendChild(el("span", "tile-info-value")).appendChild(value);
    return row;
  }

  function tileMark(icon, label, cls) {
    const mark = el("span", "bl-tile-mark" + (cls ? " " + cls : ""));
    mark.appendChild(ico(icon));
    mark.title = label;
    mark.setAttribute("aria-label", label);
    return mark;
  }

  // The list rows ask for thumbnails a few dozen pixels wide, which blur at
  // tile size. Where the source serves a bigger one at a known address, ask
  // for that, with the saved URL as the fallback. Steam's header is a wide
  // banner, so a game gets its portrait library art instead.
  function tileCoverUrl(url) {
    if (!url) return "";
    return url
      .replace(/(\/steam\/apps\/\d+\/)header\.jpg(\?.*)?$/, "$1library_600x900.jpg")
      .replace("image.tmdb.org/t/p/w92/", "image.tmdb.org/t/p/w342/")
      .replace("/anilistcdn/media/anime/cover/medium/", "/anilistcdn/media/anime/cover/large/")
      .replace("/anilistcdn/media/manga/cover/medium/", "/anilistcdn/media/manga/cover/large/");
  }

  function backlogRowRich(b) {
    const row = el("div", "backlog-item-rich");
    row.dataset.id = b.id;
    if (b.dropped) row.classList.add("is-dropped");
    if (state.bulk.active) row.appendChild(bulkCheckbox(b));
    const sizeClass = state.visual.backlogCoverSize === "small" ? "cover-sm" : "cover-lg";
    if (b.coverUrl) {
      row.appendChild(coverEl(b.coverUrl, b.title, "bl-cover " + sizeClass, b.category));
    } else {
      row.appendChild(emptyCoverEl("bl-cover cover-empty " + sizeClass, b.category));
    }
    const body = el("div", "bl-body");
    const titleRow = el("div", "bl-title-row");
    titleRow.appendChild(el("span", "bl-title", b.title));
    if (b.priority) titleRow.appendChild(priorityBadge());
    body.appendChild(titleRow);
    appendAuthor(body, b);
    // Price (if any) arrives later via the batched loadBacklogPrices() in
    // renderBacklog and gets patched into the .bl-price span this builds.
    appendBacklogMeta(body, b, { summary: state.visual.backlogSummaries !== "hide" });
    row.appendChild(body);
    // Done button at the right — same position as plain backlog rows
    if (!state.bulk.active) {
      if (categoryShows(b.category).inProgress) row.appendChild(startButton(b));
      row.appendChild(doneButton(b));
    }
    return row;
  }

  // ---------- bulk actions ----------
  // Syncs each selected backlog item to media metadata, auto-picking the top
  // search result (no per-item review, since reviewing N items individually
  // would defeat the point of a bulk action).
  async function bulkSyncSelected(btn) {
    const ids = [...state.bulk.selected];
    const keys = state.data.settings.mediaKeys || DEFAULT_SETTINGS.mediaKeys;
    startBulkRun(ids.map((id) => {
      const b = state.data.backlog.find((x) => x.id === id);
      return { id, title: b ? b.title : "(gone)" };
    }));
    btn.disabled = true;
    let synced = 0, skipped = 0, failed = 0, lastErr = "", streak = 0;
    for (const id of ids) {
      const item = state.data.backlog.find((b) => b.id === id);
      // Steam has no search (CORS-blocked) — its App ID can only be entered
      // manually per item, so it's skipped here rather than attempted.
      const source = item && (state.data.settings.mediaCategorySources || {})[item.category];
      if (!item) { markBulkItem(id, "skipped", i18n.t("no longer in your backlog")); skipped++; }
      else if (!source) { markBulkItem(id, "skipped", i18n.t("no media source set for {category}", { category: item.category })); skipped++; }
      else if (source === "steam") { markBulkItem(id, "skipped", i18n.t("Steam needs an App ID per item")); skipped++; }
      else {
        try {
          // fetchMediaMatch swallows its own errors and returns no match, so a
          // search that fails for a real reason (bad key, rate limit) arrives
          // here looking like "not found" and is reported as a skip with
          // getLastError() as the reason. The catch below is for the per-title
          // detail calls, which do throw.
          //
          // A miss is now a real outcome rather than a reason to take whatever
          // came back first: if neither source could find the title, the item
          // is left exactly as it was and the row says what it nearly picked.
          const found = await fetchMediaMatch(item.title, item.category, isOverridden(item, "author") ? item.author : "");
          if (!found.match) {
            skipped++;
            const err = (window.LifeLogMedia && window.LifeLogMedia.getLastError()) || "";
            if (err) lastErr = err;
            markBulkItem(id, "skipped", found.closest
              ? i18n.t("no match for this title — closest was “{title}”", { title: found.closest.title })
              : (err || i18n.t("no match found")));
          } else {
            const r = found.match;
            const filled = [];
            // Same rule as the single-item sync: a field pinned in the item's
            // Advanced foldout is left exactly as it is.
            if (!isOverridden(item, "cover")) { item.coverUrl = r.coverUrl || ""; if (item.coverUrl) filled.push("cover"); }
            if (r.author && !isOverridden(item, "author")) { item.author = r.author; filled.push("author"); }
            if (!isOverridden(item, "release")) {
              if (r.year) item.releaseYear = r.year; else delete item.releaseYear;
            }
            if (!isOverridden(item, "rating")) item.externalRating = r.externalRating || "";
            // Identity and the per-title details together, as in the
            // single-item pick above (see pickDetails): TMDB's runtime/season
            // data and status dates, a game's description, and for a
            // SteamGridDB one its rating, length and genres cross-filled off RAWG.
            const { resolved, details } = await pickDetails(r, keys);
            if (!isOverridden(item, "length")) { item.length = details.length || r.length || ""; if (item.length) filled.push("length"); }
            if (!isOverridden(item, "rating") && details.externalRating) item.externalRating = details.externalRating;
            if (item.externalRating) filled.push("rating");
            // details.genres is filled only by the cross-fill, and only for a
            // source that stated none — so the search result still wins
            // wherever it had something to say.
            const genres = (details.genres && details.genres.length) ? details.genres : r.genres;
            if (genres && genres.length) { item.genres = genres.slice(); filled.push("genres"); } else delete item.genres;
            // Same rule as the single-item pick: a source with no description
            // of its own leaves the existing one alone instead of wiping it.
            const summary = resolved.summary || details.summary || r.summary;
            if (summary) { item.summary = summary; filled.push("description"); }
            item.mediaSource = resolved.mediaSource;
            item.mediaId = resolved.mediaId;
            // Steam's own date last, where the game turned out to be on Steam
            // — same ordering as the single-item pick above.
            if (!isOverridden(item, "release")) {
              applyRelease(item, window.LifeLogMedia.mergeRelease(r, details, resolved.release));
              if (item.releaseYear || item.releaseDate) filled.push("release");
            }
            synced++;
            streak = 0;
            markBulkItem(id, "done", (filled.length ? filled.join(", ") + " · " : "") + r.title);
          }
        } catch (e) {
          // Per item rather than per run: one bad title used to abort
          // everything after it, and from the bar you couldn't tell which.
          failed++;
          streak++;
          lastErr = (e && e.message) || "failed";
          markBulkItem(id, "failed", lastErr);
        }
      }
      render();
      // A dead key or a blocked network fails identically on every title —
      // no reason to spend the rest of the selection proving it.
      if (streak >= 3) {
        ids.slice(ids.indexOf(id) + 1).forEach((rest) => markBulkItem(rest, "skipped", i18n.t("stopped after 3 failures in a row")));
        skipped += ids.length - ids.indexOf(id) - 1;
        break;
      }
      // Stopped from Activity or the notification: what's synced stays.
      if (bulkStopping()) {
        ids.slice(ids.indexOf(id) + 1).forEach((rest) => markBulkItem(rest, "skipped", "stopped"));
        skipped += ids.length - ids.indexOf(id) - 1;
        break;
      }
    }
    finishBulkRun();
    state.bulk.active = false;
    state.bulk.selected.clear();
    render();
    await persist();
    const bits = [i18n.tn(synced, "Synced {n} item", "Synced {n} items")];
    if (skipped) bits.push(i18n.t("skipped {n}", { n: skipped }));
    if (failed) bits.push(i18n.tn(failed, "{n} failed", "{n} failed"));
    const base = bits.join(", ");
    toast(lastErr ? base + " — " + lastErr : base, !!(failed || (skipped && lastErr)));
  }

  async function bulkMoveSelected(categoryName) {
    const ids = state.bulk.selected;
    state.data.backlog.forEach((b) => { if (ids.has(b.id)) b.category = categoryName; });
    const n = ids.size;
    state.bulk.active = false;
    state.bulk.selected.clear();
    render();
    await persist();
    toast(i18n.tn(n, "Moved {n} item to “{category}”", "Moved {n} items to “{category}”", { category: categoryName }));
  }

  async function bulkDeleteSelected() {
    const ids = state.bulk.selected;
    const n = ids.size;
    if (!confirm(i18n.tn(n, "Remove {n} item from your backlog?", "Remove {n} items from your backlog?"))) return;
    state.data.backlog = state.data.backlog.filter((b) => !ids.has(b.id));
    state.bulk.active = false;
    state.bulk.selected.clear();
    render();
    await persist();
    toast(i18n.tn(n, "Removed {n} item from backlog", "Removed {n} items from backlog"));
  }

  // ---------- backlog modal ----------
  function setBacklogCover() {
    const coverUrl = $("#bCoverUrl").value;
    const coverDiv = $("#backlogCover");
    const coverImg = $("#backlogCoverImg");
    const mediaSource = $("#bMediaSource").value;
    const mediaId = $("#bMediaId").value;
    showSyncStatus("b", mediaSource);
    refreshOverrideFields(OVERRIDE_FIELDS);
    // The price target (0.276.0) only means something for a game GG.deals
    // can price, which is one with a Steam App ID, and not once it's bought.
    $("#bPriceAlertWrap").hidden = mediaSource !== "steam" || !mediaId || $("#bBought").checked;
    // The rating/year/length/price line, the summary and the store links all
    // describe the item rather than its artwork, so they render either way:
    // under the cover when there is one, in a plain row under the title when
    // there isn't — which includes a cover URL that turns out to be a dead
    // image, since that hides the whole block from under them.
    const paint = (hasCover) => {
      const coverMeta = $("#backlogCoverMeta"), rowMeta = $("#backlogMetaRow");
      coverMeta.innerHTML = ""; rowMeta.innerHTML = "";
      const meta = hasCover ? coverMeta : rowMeta;
      // How Long to Beat's times, or on a cover any length, stand in for the
      // length in the meta line (0.282.0, 0.282.1). On a cover the scores,
      // the status and Bought are shown there too, so the line under it
      // keeps only the release and the price (0.282.2). Without a cover the
      // review scores go under the meta line, above the summary.
      const live = { airing: $("#bAiring").value, episodesOut: $("#bEpisodesOut").value, episodesTotal: $("#bEpisodesTotal").value, airingSeason: $("#bAiringSeason").value, mediaSource };
      const reviews = document.createElement("div");
      const timesShown = paintGameInfo("b", "backlog", hasCover, reviews, mediaSource, mediaId, (fresh) => {
        if (fresh.hltb && fresh.hltb.story && !isPinned("length")) $("#bLength").value = window.LifeLogMedia.gameHours(fresh.hltb.story);
        const id = $("#backlogId").value;
        const stored = id && state.data.backlog.find((x) => x.id === id);
        if (stored && stored.mediaSource === mediaSource && stored.mediaId === mediaId && window.LifeLogSync.applyGameTimes(stored, fresh)) { render(); persist(); }
        setBacklogCover();
      }, { length: $("#bLength").value, status: airingCells(live), rating: $("#bExternalRating").value });
      const hasSteamPrice = appendBacklogMeta(meta, {
        externalRating: hasCover ? "" : $("#bExternalRating").value,
        releaseYear: $("#bReleaseYear").value,
        // The release trio comes along so the modal reads its date the same
        // way a list row does — the year off a bare releaseDate, and TBA for
        // something still ahead of you. Off the live fields, so pinning a
        // date in Advanced repaints the line instead of waiting for a
        // save-and-reopen, same as the ✓ above.
        releaseDate: $("#bReleaseDate").value,
        releasePrecision: $("#bReleasePrecision").value,
        releaseStatus: $("#bReleaseStatus").value,
        earlyAccess: !!$("#bEarlyAccess").value,
        ...(hasCover ? {} : live),
        length: timesShown ? "" : $("#bLength").value,
        mediaSource, mediaId,
        summary: $("#bSummary").value,
        // Read off the live checkbox, so ticking ✓ swaps the price for
        // "Bought" in the cover meta straight away rather than only after a
        // save-and-reopen.
        bought: $("#bBought").checked,
      }, { quietBought: hasCover });
      if (hasSteamPrice) {
        // Same lookup the backlog list uses — reuses its cache (instant if
        // this item's price was already fetched there) and patches the
        // price span above via the shared .bl-price[data-appid] selector.
        loadBacklogPrices([{ mediaSource, mediaId }]);
      }
      if (reviews.firstChild) meta.insertBefore(reviews.firstChild, meta.querySelector(".bl-summary"));
      renderMediaLinks($("#backlogCoverLinks"), $("#backlogLinks"), hasCover, mediaSource, mediaId);
    };
    setSheetCover(coverDiv, coverImg, coverUrl, $("#bCategory"), !!mediaSource, paint);
  }

  // Starting something new from the In progress band lands on a category
  // that offers In progress, not one that has it switched off.
  function defaultCategory(started) {
    const cats = state.data.categories;
    const pick = (started && cats.find((c) => categoryShows(c.name).inProgress)) || cats[0];
    return pick && pick.name;
  }

  function openBacklogModal(item, presetCategory, opts) {
    const editing = !!item;
    $("#backlogModalTitle").textContent = editing ? i18n.t("Edit backlog item") : i18n.t("Add to backlog");
    $("#backlogId").value = editing ? item.id : "";
    $("#bTitle").value = editing ? item.title : ((opts && opts.title) || "");
    fillCategorySelect($("#bCategory"), state.data.categories,
      editing ? item.category : (presetCategory || defaultCategory(opts && opts.started)));
    $("#bNotes").value = editing ? (item.notes || "") : ((opts && opts.notes) || "");
    $("#bCoverUrl").value = editing ? (item.coverUrl || "") : "";
    $("#bMediaId").value = editing ? (item.mediaId || "") : "";
    $("#bMediaSource").value = editing ? (item.mediaSource || "") : "";
    $("#bSummary").value = editing ? (item.summary || "") : "";
    $("#bReleaseYear").value = editing && item.releaseYear ? String(item.releaseYear) : "";
    setReleaseFields(editing ? item : null);
    seedGameInfo("b", editing ? item : null);
    $("#bExternalRating").value = editing ? (item.externalRating || "") : "";
    $("#bLength").value = editing ? (item.length || "") : "";
    $("#bGenres").value = editing ? (item.genres || []).join("|") : "";
    $("#bPriceAlert").value = editing && item.priceAlert > 0 ? String(item.priceAlert) : "";
    $("#bPriority").checked = editing ? !!item.priority : false;
    updatePriorityBtn();
    $("#bBought").checked = editing ? !!item.bought : false;
    $("#bStarted").checked = editing ? isStarted(item) : !!(opts && opts.started);
    $("#bStartDate").value = editing && isStarted(item) ? item.startedAt : "";
    updateStartedBtn();
    updateBoughtBtn();
    $("#bDropped").checked = editing ? !!item.dropped : false;
    $("#bProgress").value = editing && +item.progress > 0 ? String(item.progress) : "";
    setAuthorField("b", editing ? item : null);
    $("#backlogMoreWrap").hidden = !editing;
    closeSheetMenus();
    updateMoreMenu();
    const aging = $("#backlogAgingLine");
    if (editing && item.createdAt) {
      aging.textContent = i18n.t("Added {date} — {ago}", { date: Dates().day(item.createdAt), ago: agingText(item.createdAt) });
      aging.hidden = false;
    } else aging.hidden = true;
    lastSyncedBacklogTitle = editing ? item.title : "";
    backlogSyncLocked = editing ? !!item.mediaSource : false;
    $("#bSteamAppId").value = editing && item.mediaSource === "steam" ? (item.mediaId || "") : "";
    $("#bTitleSuggest").innerHTML = "";
    $("#bTitleSuggest").hidden = true;
    $("#deleteBacklogBtn").hidden = !editing;
    // After every hidden field above is populated — the foldout shows what
    // they currently hold, so ticking a box pins the value you can see.
    initOverrideFields(OVERRIDE_FIELDS, editing ? item : null);
    // Opened only for an item that has something pinned — otherwise a pin is
    // invisible until you go looking for it, which is a poor way to find out
    // why a sync isn't updating a field.
    $("#bAdvanced").open = !!(editing && item.overrides);
    setBacklogCover();
    updateSyncBtnVisibility("b", $("#bCategory").value);
    updateStateButtons();
    updateBacklogDuplicateBanner();
    $("#backlogModal").hidden = false;
    // A shared link (share.js): the lookup runs as if the sync button had
    // been pressed, so the cover and year arrive without another tap.
    if (!editing && opts && opts.sync && $("#bTitle").value) syncBacklogTitle();
  }
  function closeBacklogModal() { $("#backlogModal").hidden = true; }

  // The sheet's More… (0.220.0): where it goes next. Each one saves the
  // sheet as it stands, edits included, and moves it in the same tap; the
  // menu offers only the moves that change something. Set as Done saves
  // first too, so the log entry it opens starts from what you just typed.
  function updateMoreMenu() {
    const started = $("#bStarted").checked, dropped = $("#bDropped").checked;
    $("#blMoveProgressBtn").hidden = started || !categoryShows($("#bCategory").value).inProgress;
    $("#blMoveBacklogBtn").hidden = !started && !dropped;
    $("#blMoveDroppedBtn").hidden = dropped;
  }
  async function moveFromSheet(to) {
    $("#bStarted").checked = to === "progress";
    $("#bDropped").checked = to === "dropped";
    updateStartedBtn();
    await saveBacklogFromForm(null, { toast: to === "dropped" ? i18n.t("Moved to Dropped") : to === "backlog" ? i18n.t("Back in your backlog") : null });
  }
  async function setDoneFromSheet() {
    const id = $("#backlogId").value;
    if (!(await saveBacklogFromForm(null, { quiet: true }))) return;
    const b = state.data.backlog.find((x) => x.id === id);
    if (b) openEntryModal(null, b);
  }

  // ▶ and Bought beside the title follow the category's switches (0.267.0),
  // but one that's already on stays, so an item can still be taken off it.
  // ▶ is only for a new item (0.282.1): a saved one moves to and from In
  // progress through More…, which a new item doesn't have.
  function updateStateButtons() {
    const shows = categoryShows($("#bCategory").value);
    $("#bStartedBtn").hidden = !!$("#backlogId").value || (!shows.inProgress && !$("#bStarted").checked);
    updateProgressField(shows);
    $("#bBoughtBtn").hidden = !shows.bought && !$("#bBought").checked;
    updateMoreMenu();
  }

  // The sheet's count: on an item in progress, where its category counts.
  function updateProgressField(shows = categoryShows($("#bCategory").value)) {
    const on = shows.progress && $("#bStarted").checked;
    $("#bProgressWrap").hidden = !on;
    if (!on) return;
    const src = $("#bMediaSource").value, total = +$("#bEpisodesTotal").value || 0, out = +$("#bEpisodesOut").value || 0;
    const airing = ["airing", "hiatus"].includes($("#bAiring").value) && out;
    $("#bProgressLabel").textContent = /manga/.test(src) ? i18n.t("Chapters read") : i18n.t("Episodes watched");
    $("#bProgressOf").textContent = airing ? (total ? i18n.t("{done} of {total} out", { done: out, total }) : i18n.t("{n} out", { n: out })) : total ? i18n.t("of {total}", { total }) : "";
  }
  function nudgeProgressField(by) {
    const n = Math.max(0, (parseInt($("#bProgress").value, 10) || 0) + by);
    $("#bProgress").value = n ? String(n) : "0";
  }

  function updatePriorityBtn() {
    const on = $("#bPriority").checked;
    const btn = $("#bPriorityBtn");
    btn.replaceChildren(ico("star", on ? "is-fill" : ""));
    btn.classList.toggle("active", on);
    btn.title = on ? i18n.t("Prioritized — click to remove") : i18n.t("Prioritize");
    btn.setAttribute("aria-label", btn.title);
    btn.setAttribute("aria-pressed", String(on));
  }
  function togglePriority() {
    $("#bPriority").checked = !$("#bPriority").checked;
    updatePriorityBtn();
  }

  function updateBoughtBtn() {
    const btn = $("#bBoughtBtn");
    const on = $("#bBought").checked;
    btn.classList.toggle("active", on);
    btn.title = on ? i18n.t("Already bought — click to unmark") : i18n.t("Mark as already bought");
    btn.setAttribute("aria-label", btn.title);
    btn.setAttribute("aria-pressed", String(on));
  }
  function toggleBought() {
    $("#bBought").checked = !$("#bBought").checked;
    updateBoughtBtn();
    // Repaint the cover block: its meta line is where the price/"Bought"
    // swap shows, and nothing else would redraw it until a save-and-reopen.
    setBacklogCover();
  }

  function updateStartedBtn() {
    const btn = $("#bStartedBtn");
    const on = $("#bStarted").checked;
    btn.classList.toggle("active", on);
    btn.title = on ? i18n.t("In progress — click to put it back in the backlog") : i18n.t("Start — move to In progress");
    btn.setAttribute("aria-label", btn.title);
    btn.setAttribute("aria-pressed", String(on));
    // The day it was started, shown only while it's in progress; starting
    // it here fills in today, which you can move back.
    const start = $("#bStartDate");
    if (on && !start.value) start.value = localDay();
    start.max = localDay();
    $("#bStartWrap").hidden = !on;
  }
  function toggleStarted() {
    $("#bStarted").checked = !$("#bStarted").checked;
    updateStartedBtn();
    updateMoreMenu();
    updateProgressField();
  }

  // `opts` is for the sheet's More… menu: `toast` replaces the usual
  // message, `quiet` drops it. Returns true once it has saved.
  async function saveBacklogFromForm(ev, opts = {}) {
    if (ev) ev.preventDefault();
    // Ticked overrides are written into the hidden fields first, so
    // everything below reads one set of values and neither knows nor cares
    // which of them came from a sync and which you typed.
    pushOverrideValues(OVERRIDE_FIELDS);
    let overrides = readOverrideChecks(OVERRIDE_FIELDS);
    const id = $("#backlogId").value;
    const title = $("#bTitle").value.trim();
    const category = $("#bCategory").value;
    const notes = $("#bNotes").value.trim();
    const coverUrl = $("#bCoverUrl").value;
    const mediaId = $("#bMediaId").value;
    const mediaSource = $("#bMediaSource").value;
    const summary = $("#bSummary").value;
    const releaseYear = $("#bReleaseYear").value;
    const release = readReleaseFields();
    const externalRating = $("#bExternalRating").value;
    const length = $("#bLength").value;
    const genresStr = $("#bGenres").value;
    const genres = genresStr ? genresStr.split("|") : [];
    const priority = $("#bPriority").checked ? 1 : 0;
    const bought = $("#bBought").checked;
    const dropped = $("#bDropped").checked;
    const started = $("#bStarted").checked;
    const startedOn = started && isRealDay($("#bStartDate").value) ? $("#bStartDate").value : "";
    if (startedOn > localDay()) { toast(i18n.t("The start can't be in the future — pick today or earlier"), true); return false; }
    const progressText = $("#bProgressWrap").hidden ? null : $("#bProgress").value.trim();
    const progress = progressText === null ? null : Math.max(0, parseInt(progressText, 10) || 0);
    // A target for a game that isn't on Steam, or that's bought, has no
    // price to watch, so it isn't kept.
    const priceAlert = mediaSource === "steam" && !bought ? parseFloat($("#bPriceAlert").value) : NaN;
    const wantsPriceAlert = priceAlert > 0;
    if (!title) return;
    let startedNow = false;
    if (id) {
      const b = state.data.backlog.find((x) => x.id === id);
      Object.assign(b, { title, category });
      if (notes) b.notes = notes; else delete b.notes;
      if (coverUrl) b.coverUrl = coverUrl; else delete b.coverUrl;
      if (mediaId) b.mediaId = mediaId; else delete b.mediaId;
      if (mediaSource) b.mediaSource = mediaSource; else delete b.mediaSource;
      saveGameInfo("b", b);
      if (summary) b.summary = summary; else delete b.summary;
      if (releaseYear) b.releaseYear = parseInt(releaseYear, 10); else delete b.releaseYear;
      applyRelease(b, release);
      if (externalRating) b.externalRating = externalRating; else delete b.externalRating;
      if (length) b.length = length; else delete b.length;
      if (genres.length) b.genres = genres; else delete b.genres;
      if (priority) b.priority = priority; else delete b.priority;
      if (bought) b.bought = true; else delete b.bought;
      if (dropped) b.dropped = true; else delete b.dropped;
      if (wantsPriceAlert) b.priceAlert = priceAlert; else delete b.priceAlert;
      overrides = saveAuthor("b", b, overrides);
      if (overrides) b.overrides = overrides; else delete b.overrides;
      if (started && !isStarted(b)) { b.startedAt = startedOn || localDay(); startedNow = true; }
      else if (started) { if (startedOn) b.startedAt = startedOn; }
      else delete b.startedAt;
      if (progress !== null && progress !== (+b.progress || 0)) {
        if (progress) b.progress = progress; else delete b.progress;
        b.progressAt = new Date().toISOString();
      }
    } else {
      const item = { id: uid(), title, category, createdAt: new Date().toISOString() };
      if (notes) item.notes = notes;
      if (coverUrl) item.coverUrl = coverUrl;
      if (mediaId) item.mediaId = mediaId;
      if (mediaSource) item.mediaSource = mediaSource;
      saveGameInfo("b", item);
      if (summary) item.summary = summary;
      if (releaseYear) item.releaseYear = parseInt(releaseYear, 10);
      applyRelease(item, release);
      if (externalRating) item.externalRating = externalRating;
      if (length) item.length = length;
      if (genres.length) item.genres = genres;
      if (priority) item.priority = priority;
      if (bought) item.bought = true;
      if (dropped) item.dropped = true;
      if (wantsPriceAlert) item.priceAlert = priceAlert;
      overrides = saveAuthor("b", item, overrides);
      if (overrides) item.overrides = overrides;
      if (started) { item.startedAt = startedOn || localDay(); startedNow = true; }
      if (progress) { item.progress = progress; item.progressAt = new Date().toISOString(); }
      state.data.backlog.push(item);
    }
    closeBacklogModal();
    render();
    await persist();
    if (window.LifeLogSync) window.LifeLogSync.aniListChanged(id ? state.data.backlog.find((x) => x.id === id) : state.data.backlog[state.data.backlog.length - 1]);
    // A fresh target is checked now rather than at the next price load, so
    // a game already under it says so at once (and asks for notifications
    // on a phone that hasn't allowed them yet).
    if (wantsPriceAlert) {
      const saved = id ? state.data.backlog.find((x) => x.id === id) : state.data.backlog[state.data.backlog.length - 1];
      if (saved) loadBacklogPrices([saved]);
    }
    if (opts.quiet) return true;
    if (startedNow) toast(i18n.t("Started — it's at the top of your Timeline"), false, state.view === "timeline" ? null : { label: i18n.t("Show"), onClick: showTimeline });
    else toast(opts.toast || (id ? i18n.t("Backlog item updated") : i18n.t("Added to backlog")));
    return true;
  }

  async function deleteCurrentBacklogItem() {
    const id = $("#backlogId").value;
    if (!id) return;
    if (!confirm(i18n.t("Remove this from your backlog?"))) return;
    if (window.LifeLogSync) window.LifeLogSync.aniListRemoved(state.data.backlog.find((x) => x.id === id));
    state.data.backlog = state.data.backlog.filter((x) => x.id !== id);
    closeBacklogModal();
    render();
    await persist();
    toast(i18n.t("Removed from backlog"));
  }

  // ---------- data lifecycle ----------
  const KNOWN_BACKLOG_KEYS = new Set([
    "id", "title", "category", "createdAt", "updatedAt", "notes", "coverUrl",
    "mediaId", "mediaSource", "summary", "releaseYear", ...RELEASE_FIELDS,
    "externalRating", "length", "genres", "priority", "bought", "dropped", "overrides", "startedAt", "author", "priceAlert", "hltb", "reviews",
    "progress", "progressAt", "pickPasses",
  ]);
  function sanitizeBacklog(b) {
    const out = {
      id: b.id || uid(),
      title: b.title || "",
      category: b.category || "Other",
      createdAt: b.createdAt || null,
      updatedAt: backfillUpdatedAt(b),
    };
    if (b.notes) out.notes = b.notes;
    if (b.coverUrl) out.coverUrl = b.coverUrl;
    if (b.mediaId) out.mediaId = b.mediaId;
    if (b.mediaSource) out.mediaSource = b.mediaSource;
    if (b.summary) out.summary = b.summary;
    if (b.releaseYear) out.releaseYear = b.releaseYear;
    for (const key of RELEASE_FIELDS) {
      // earlyAccess is the one boolean in that set, and String()ing it would
      // store "true" — which still reads as set everywhere, but defeats the
      // `typeof === "boolean"` test mergeRelease uses to tell a source that
      // stated an answer from one that said nothing. The counts stay numbers.
      const v = releaseValue(key, b[key]);
      if (v !== undefined) out[key] = v;
    }
    if (b.externalRating) out.externalRating = b.externalRating;
    if (b.length) out.length = b.length;
    if (Array.isArray(b.genres) && b.genres.length) out.genres = b.genres.map((g) => String(g)).slice(0, 4);
    if (b.author) out.author = String(b.author);
    if (Array.isArray(b.pickPasses)) {
      const passes = b.pickPasses.map(String).filter((t) => Date.parse(t)).slice(-PASS_MAX);
      if (passes.length) out.pickPasses = passes;
    }
    if (b.priority) out.priority = +b.priority;
    // Independent of the star — anything can be marked bought. It only
    // changes the order inside the starred block (see compareBacklog);
    // elsewhere it just shows the badge and drops the price.
    if (b.bought) out.bought = true;
    if (b.dropped) out.dropped = true;
    if (+b.priceAlert > 0) out.priceAlert = +b.priceAlert;
    if (isStarted(b)) out.startedAt = b.startedAt;
    if (Math.round(+b.progress) > 0) out.progress = Math.round(+b.progress);
    if (b.progressAt && !isNaN(Date.parse(b.progressAt))) out.progressAt = String(b.progressAt);
    const overrides = sanitizeOverrides(b.overrides, OVERRIDE_KEYS);
    if (overrides) out.overrides = overrides;
    // Anything this build doesn't know about is carried through rather than
    // dropped — see keepUnknown in app.js for why that matters across devices.
    sanitizeGameInfo(b, out);
    return keepUnknown(b, out, KNOWN_BACKLOG_KEYS);
  }

  // ---------- events ----------
  // Backlog-modal DOM wiring; called from app.js's wire().
  function wire() {
    wireCategorySelect("#bCategory", "#backlogModal", false);

    $("#cancelBacklogBtn").onclick = closeBacklogModal;
    $("#backlogForm").onsubmit = saveBacklogFromForm;
    $("#deleteBacklogBtn").onclick = deleteCurrentBacklogItem;
    $("#blMoveProgressBtn").onclick = () => moveFromSheet("progress");
    $("#blMoveBacklogBtn").onclick = () => moveFromSheet("backlog");
    $("#blMoveDroppedBtn").onclick = () => moveFromSheet("dropped");
    $("#blSetDoneBtn").onclick = setDoneFromSheet;
    $("#bPriorityBtn").onclick = togglePriority;
    $("#bBoughtBtn").onclick = toggleBought;
    $("#bStartedBtn").onclick = toggleStarted;
    $("#bProgressDown").onclick = () => nudgeProgressField(-1);
    $("#bProgressUp").onclick = () => nudgeProgressField(1);
    $("#bTitle").oninput = () => { renderBacklogTitleSuggestions(); scheduleBacklogSearch(); };
    $("#bCategory").onchange = () => { updateSyncBtnVisibility("b", $("#bCategory").value); updateStateButtons(); scheduleBacklogSearch(); };
    wireAuthorField("b");
    $("#bSyncBtn").onclick = syncBacklogTitle;
    $("#bUnsyncBtn").onclick = unsyncBacklogItem;
    $("#bSteamAppId").oninput = () => applySteamAppId("b");
    wireOverrideFields(OVERRIDE_FIELDS);
    // Live preview: a pinned cover URL is usually being pasted precisely
    // because the synced one was wrong, so show what you typed straight away
    // rather than only after a save-and-reopen.
    $("#bOvrCoverUrl").oninput = () => {
      if (!isPinned("cover")) return;
      $("#bCoverUrl").value = $("#bOvrCoverUrl").value.trim();
      setBacklogCover();
    };
    $("#pickRerollBtn").onclick = passAndReroll;
    window.addEventListener("resize", () => { if (!$("#pickModal").hidden) { pickLayout(); if (Wheel.isMounted()) renderPickOdds(); } });
    $("#pickModal").querySelectorAll(".pick-source .seg-btn").forEach((b) => {
      b.onclick = () => setPickTab(b.dataset.pick);
    });
    $("#pickCloseBtn").onclick = closePickModal;
    $("#pickOpenBtn").onclick = () => { const b = pickCurrent; if (!b) return; closePickModal(); openBacklogModal(b); };
    $("#pickStartBtn").onclick = () => { const b = pickCurrent; if (!b) return; closePickModal(); startItem(b.id); };
    $("#closeOutTodayBtn").onclick = closeOutTodaySheet;
    $("#closeWishlistMovesBtn").onclick = () => closeWishlistMoves();
    $("#wishlistMovesDoneBtn").onclick = () => closeWishlistMoves();
    // A tap outside or Escape hides it without the buttons; the review
    // still has to follow.
    new MutationObserver(() => { if ($("#wishlistMovesModal").hidden && movesNext) closeWishlistMoves(); })
      .observe($("#wishlistMovesModal"), { attributes: true, attributeFilter: ["hidden"] });
    document.addEventListener("click", (e) => {
      if (!e.target.closest("#backlogModal .ac-wrap")) {
        const bs = $("#bTitleSuggest");
        if (bs) bs.hidden = true;
      }
    });
  }

  window.LifeLogBacklog = {
    init,
    wire,
    // the Timeline's In progress card (0.218.0)
    inProgressCard, inProgressItems, startItem, stopItem,
    // the Out today sheet (opened once a day from app.js's start-up)
    maybeShowOutToday, closeOutTodaySheet, showOutLastWeek,
    // what a Steam wishlist sync moved to bought or dropped (sync.js)
    showWishlistMoves, closeWishlistMoves,
    // view (dispatched from app.js's render())
    renderBacklog,
    // cross-view search match count (app.js's tab match badges)
    getFilteredBacklog,
    // modal (add menu, "✓ Done" flow, Escape close)
    openBacklogModal,
    closeBacklogModal,
    // the toast after a synced title is logged (journal.js's save)
    offerNextInSeries,
    isStarted, // the search page's In progress group
    lengthBand, // Pick's length chips, and the bridge's lifelog_pick
    // Home's Pick for tonight (0.321.0), and its "Pick ›" into the sheet
    homePick, homePickAnother, homePickPool, setHomePickCategory, pickCover, pickMeta, openPickModal,
    // passes lower a title's odds (the sheet, Home, and the bridge's lifelog_pick)
    pickWeight, livePasses, passesClearOn, PASS_FADE_DAYS,
    // "Pick random" modal (Escape close)
    closePickModal,
    // cover panel (applySteamAppId in app.js writes the fields, then repaints)
    setBacklogCover,
    // data lifecycle (app.js's normalize/import infra)
    sanitizeBacklog,
    MODES,
    // pure release-date logic (sync.js's re-check, and test/backlog.test.js)
    isUnreleased,
    releaseStateOf,
    isAwaitingRelease,
    airingLabel,
    stillAiring,
    upcomingAt,
    // the Timeline's calendar (journal.js, test/backlog.test.js)
    calendarReleases, calendarRow,
    releaseLabel, // the Upcoming widget's wording (widgets.js)
    // manual release-date overrides (test/backlog.test.js)
    parseReleaseInput,
    formatReleaseInput,
    // which block of a category a row lands in, and the full render order
    // within one (test/backlog.test.js)
    bandOf,
    compareBacklog,
    lengthKey,
    reviewScore,
    // the pick's draw (test/backlog.test.js)
    drawPick, wheelContenders,
    // the Covers layout's bigger art (test/backlog.test.js), and the tile's
    // image for the Timeline's covers (journal.js)
    tileCoverUrl, tileCover, appendTileInfo,
    // the Home tab's In progress strip (home.js)
    backlogTile, progressCount,
  };
})();
