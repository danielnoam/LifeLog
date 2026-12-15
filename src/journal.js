// LifeLog — the Journal: the Timeline and Stats views, the entry add/edit
// modal (with title suggestions + media sync/cover machinery shared with the
// backlog modal), timeline entry bulk actions, achievements, category
// management, and the entry sanitizer. Extracted from app.js; shared app
// plumbing arrives via init(ctx). The shared media helpers (title suggestions,
// fetchMediaMatch, makeMediaAcItem, sync-status/button visibility,
// setEntryCover) live here and are re-forwarded into backlog.js by app.js.
(function () {
  const i18n = (typeof window === "object" && window.i18n) || require("./language.js");
  // Shared app plumbing, provided by app.js via init(ctx).
  const ico = (n, c) => window.LifeLogIcons.svg(n, c);
  let state, $, el, uid, activatable, toast, persist, render, renderLazySections, groupBy, countBy, colorOf,
    emptyCoverEl, placeCatChip, coverEl, setSheetCover, monthCardHeader, bulkActionBar, bulkCheckbox, toggleBulkItem,
    attachLongPressSelect, animatedNumberText, barRow, sortSelect,
    startBulkRun, markBulkItem, finishBulkRun, bulkStopping,
    fillCategorySelect, wireCategorySelect, resolvePendingCatSelect,
    rebuildColorMap, buildYearFilter, buildCatFilter, renderMediaLinks,
    isOverridden, sanitizeOverrides, keepUnknown, initOverrideFields, refreshOverrideFields, wireOverrideFields,
    pushOverrideValues, readOverrideChecks, seedGameInfo, paintGameInfo, saveGameInfo,
    applySteamAppId, backfillUpdatedAt, MONTHS, MONTHS_SHORT, MEDIA_SOURCE_LABELS,
    DEFAULT_SETTINGS, jumpToTimelineMonth, modeEnabled, closeSheetMenus;

  // Looked up at call time rather than captured: this file is required by the
  // Node tests, which have no DOM and never render.
  const reconcile = (...a) => window.LifeLogReconcile.reconcile(...a);
  const adopt = (...a) => window.LifeLogReconcile.adopt(...a);

  function init(ctx) {
    ({ state, $, el, uid, activatable, toast, persist, render, renderLazySections, groupBy, countBy, colorOf,
      emptyCoverEl, placeCatChip, coverEl, setSheetCover, monthCardHeader, bulkActionBar, bulkCheckbox, toggleBulkItem,
      attachLongPressSelect, animatedNumberText, barRow, sortSelect,
      startBulkRun, markBulkItem, finishBulkRun, bulkStopping,
      fillCategorySelect, wireCategorySelect, resolvePendingCatSelect,
      rebuildColorMap, buildYearFilter, buildCatFilter, renderMediaLinks,
    isOverridden, sanitizeOverrides, keepUnknown, initOverrideFields, refreshOverrideFields, wireOverrideFields,
    pushOverrideValues, readOverrideChecks, seedGameInfo, paintGameInfo, saveGameInfo,
      applySteamAppId, backfillUpdatedAt, MONTHS, MONTHS_SHORT, MEDIA_SOURCE_LABELS,
      DEFAULT_SETTINGS, jumpToTimelineMonth, modeEnabled, closeSheetMenus } = ctx);
    const CM = window.LifeLogContextMenu;
    if (CM) CM.register("entry", entryMenu);
    // Google Calendar's events arrive after the calendar is drawn.
    const G = window.LifeLogGcal;
    if (G) G.onChange(() => { if (state.view === "timeline" && state.visual.timelineLayout === "calendar") render(); });
  }

  // Right-click on a timeline row (see app.js, contextMenu): the sheet's
  // More… moves, without opening the sheet.
  function entryMenu(id, h) {
    const e = (state.data.entries || []).find((x) => x.id === id);
    if (!e) return null;
    return [
      { icon: "pencil", label: i18n.t("Open"), run: () => openEntryModal(e) },
      h.divider,
      { icon: "undo-2", label: i18n.t("Move to backlog"), run: () => moveEntryToBacklog(false, id) },
      { icon: "play", label: i18n.t("Move to In progress"), hidden: !categoryShows(e.category).inProgress, run: () => moveEntryToBacklog(true, id) },
      h.divider,
      h.select(id),
      h.del(id, bulkDeleteEntriesSelected),
    ];
  }

  // ---------- timeline view ----------
  // The shell outlives a render, so year blocks, month cards and rows survive
  // app.js clearing #viewBody on its way through. Same shape as Notes: a
  // toolbar that is refilled, and a section container that is reconciled.
  // Both empty states live in app.js's render() and never reach here, so this
  // function always has entries.
  let tlRootEl = null, tlToolbarEl = null, tlProgressEl = null, tlSectionsEl = null, tlBulkEl = null, tlCalEl = null;

  // `progress` is the In progress card (0.218.0), or null: it sits between
  // the toolbar and the years, in a slot of its own so the years' sections
  // aren't disturbed when it comes and goes.
  function renderTimeline(root, entries, progress) {
    if (!tlRootEl) {
      tlRootEl = document.createElement("div");
      tlToolbarEl = timelineToolbar();
      tlProgressEl = document.createElement("div");
      tlSectionsEl = document.createElement("div");
      tlRootEl.appendChild(tlToolbarEl);
      tlRootEl.appendChild(tlProgressEl);
      tlRootEl.appendChild(tlSectionsEl);
      tlCalEl = el("div", "tl-cal");
      tlRootEl.appendChild(tlCalEl);
    } else {
      // The select's chosen option follows the setting; its handler sits on
      // the select, which is a child, so it travels with the refill.
      adopt(tlToolbarEl, timelineToolbar());
    }
    root.appendChild(tlRootEl);
    if (progress) tlProgressEl.replaceChildren(progress); else tlProgressEl.replaceChildren();
    const calendar = state.visual.timelineLayout === "calendar";
    tlToolbarEl.hidden = calendar;
    tlSectionsEl.hidden = calendar;
    tlCalEl.hidden = !calendar;
    if (calendar) { renderCalendar(tlCalEl, entries); renderTimelineBulkBar(root); return; }

    const byYear = groupBy(entries, (e) => e.year);
    const sections = [];
    // Years follow the choice as well. They used to be pinned newest-first
    // while months flipped, so "oldest first" put 2026's January above
    // 2026's September above 2024 — an order that is not either thing.
    const oldest = timelineOldestFirst();
    for (const y of Object.keys(byYear).sort((a, b) => (oldest ? a - b : b - a))) {
      const block = el("div", "year-block");
      block.dataset.year = y; // lets the Stats heatmap scroll straight to this year
      const head = el("div", "year-head");
      head.appendChild(el("h2", null, y));
      const yn = byYear[y].length;
      head.appendChild(el("span", "ycount", i18n.tn(yn, "{n} entry", "{n} entries")));
      const accs = (state.data.accomplishments && state.data.accomplishments[y]) || [];
      if (accs.length) {
        const a = el("div", "accs");
        a.appendChild(document.createTextNode("★"));
        accs.forEach((acc, i) => {
          const chip = el("span", "acc", acc.text);
          chip.title = i18n.t("Edit achievement");
          activatable(chip, () => openAchModal({ year: +y, index: i, text: acc.text, createdAt: acc.createdAt, notes: acc.notes }), i18n.t("Edit achievement: {text}", { text: acc.text }));
          a.appendChild(chip);
        });
        head.appendChild(a);
      }
      block.appendChild(head);

      const grid = el("div", "month-grid");
      block.appendChild(grid);
      const covers = state.visual.timelineLayout === "covers";

      sections.push({
        key: y, header: head, node: block, bodyEl: grid,
        // build() reconciles the body rather than appending to it.
        keepBody: true,
        build: (body) => {
          const byMonth = groupBy(byYear[y], (e) => e.month);
          const monthSort = oldest ? (a, b) => a - b : (a, b) => b - a;
          const cards = Object.keys(byMonth).sort(monthSort).map((m) => ({
            key: y + "-" + m,
            year: +y,
            month: +m,
            // Rows run the stated way too: an oldest-first month whose
            // entries read newest-first would fight itself.
            items: byMonth[m].slice().sort(oldest ? byOldestAdded : byNewestAdded),
          }));
          body.classList.toggle("is-covers", covers);
          reconcile(body, cards, {
            keyOf: (c) => c.key,
            create: () => el("div", "month-card"),
            update: (card, c) => {
              card.dataset.year = c.year; card.dataset.month = c.month; // heatmap-cell jump target
              card.classList.toggle("is-covers", covers);
              fillMonthCard(card, MONTHS[c.month], c.items,
                () => openEntryModal(null, null, { year: c.year, month: c.month }));
            },
          });
        },
      });
    }
    renderLazySections(tlSectionsEl, sections);
    // All sections are attached to the document by now (renderLazySections
    // places every node up front, before building any bodies), so headers
    // can be measured here regardless of which sections have built their
    // rows yet. getBoundingClientRect (not offsetHeight) keeps the
    // sub-pixel remainder, which otherwise rounds away and leaves a
    // hairline gap under the sticky header.
    // Every height read first, then every write: alternating them makes the
    // browser flush layout once per section instead of once for the lot.
    const headHeights = sections.map((s) => s.header.getBoundingClientRect().height);
    sections.forEach((s, i) => s.node.style.setProperty("--year-head-h", headHeights[i] + "px"));

    renderTimelineBulkBar(root);
  }

  // Outside the shell: the bar belongs to the view, not to the list, and it
  // comes and goes with bulk mode rather than being reconciled.
  function renderTimelineBulkBar(root) {
    if (tlBulkEl) { tlBulkEl.remove(); tlBulkEl = null; }
    if (state.bulk.active) {
      tlBulkEl = bulkActionBar({
        categories: state.data.categories,
        onMove: bulkMoveEntriesSelected,
        onDelete: bulkDeleteEntriesSelected,
        onSync: bulkSyncEntriesSelected,
      });
      root.appendChild(tlBulkEl);
    }
  }

  // ---------- the calendar (0.291.0) ----------
  // The Timeline's third layout under View: one month as a grid of days,
  // each day showing the cover of what you finished on it. Entries only
  // carry a day since 0.281.0, so a month's entries without one sit in a
  // No day set box under it instead of being guessed onto the 1st.
  // The month and the picked day last for the session, not across launches:
  // reopening on today is what a calendar is expected to do.
  let calMonth = null, calDay = null;
  const Dates = () => window.LifeLogDates || require("./dates.js");
  const { pad: pad2 } = Dates();

  function calKey(y, m) { return y + "-" + pad2(m); }
  function daysIn(y, m) { return new Date(y, m, 0).getDate(); }

  // Opens on this month if anything in view falls in it, otherwise on the
  // latest month that has something, so a filter to 2023 lands in 2023.
  function defaultCalMonth(entries) {
    const now = new Date();
    const here = calKey(now.getFullYear(), now.getMonth() + 1);
    let latest = "";
    for (const e of entries) {
      const k = calKey(e.year, e.month);
      if (k === here) return here;
      if (k > latest) latest = k;
    }
    return latest || here;
  }

  // The Home calendar's "Timeline ›" lands the Timeline's calendar on its day.
  function openCalendarAt(y, m, d) {
    calMonth = calKey(y, m);
    calDay = d;
  }

  function stepCalMonth(dir) {
    let [y, m] = calMonth.split("-").map(Number);
    m += dir;
    if (m < 1) { m = 12; y--; } else if (m > 12) { m = 1; y++; }
    calMonth = calKey(y, m);
    calDay = null;
    render();
  }

  function renderCalendar(root, entries) {
    if (!calMonth) calMonth = defaultCalMonth(entries);
    const [y, m] = calMonth.split("-").map(Number);
    const days = daysIn(y, m);
    // What's on each day comes from Home's calendarMonth, which the Home
    // calendar and the bridge's lifelog_calendar read too: the entries in
    // view, open tasks dated this month (0.317.0) and what the backlog has
    // coming out (0.320.0), under the same category chips as the entries;
    // View → Releases turns those off.
    const T = window.LifeLogTasks, Home = window.LifeLogHome;
    const B = window.LifeLogBacklog;
    const cats = state.activeCats;
    const month = Home.calendarMonth(state.data, y, m, {
      Backlog: B, Tasks: T, entries,
      backlog: state.data.backlog.filter((b) => !cats.size || cats.has(b.category)),
      releases: state.visual.calendarReleases !== "hide",
    });
    const { inMonth, byDay, undated, tasksByDay, rel } = month;
    // Google Calendar's events (0.320.0), read only, kept on this device.
    const G = window.LifeLogGcal;
    const evs = G && G.on ? G.eventsFor(y, m) : new Map();
    if (G && G.on) G.ensure(y, m);
    const now = new Date();
    const today = now.getFullYear() === y && now.getMonth() + 1 === m ? now.getDate() : 0;
    if (!calDay || calDay > days) calDay = today && byDay.has(today) ? today : (Math.max(0, ...byDay.keys()) || today || 1);

    const head = el("div", "cal-head");
    head.appendChild(el("h2", "cal-title", MONTHS[m] + " " + y));
    head.appendChild(el("span", "cal-count", inMonth.length ? i18n.t("{n} finished", { n: inMonth.length }) : ""));
    const nav = el("div", "cal-nav");
    for (const [dir, icon, label] of [[-1, "chevron-left", i18n.t("Previous month")], [1, "chevron-right", i18n.t("Next month")]]) {
      const b = el("button", "btn btn-icon cal-step");
      b.type = "button";
      b.appendChild(ico(icon));
      b.title = label;
      b.setAttribute("aria-label", label);
      b.onclick = () => stepCalMonth(dir);
      nav.appendChild(b);
    }
    head.appendChild(nav);

    const grid = el("div", "cal-grid");
    // Columns start on the day Settings → Dates says (0.301.0).
    const D = Dates();
    for (const d of D.weekOrder()) grid.appendChild(el("span", "cal-wd", D.WEEKDAYS[d]));
    const lead = D.weekPos(new Date(y, m - 1, 1).getDay());
    for (let i = 0; i < lead; i++) grid.appendChild(el("span", "cal-day is-out"));
    for (let d = 1; d <= days; d++) {
      const list = byDay.get(d) || [];
      const cell = el("button", "cal-day");
      cell.type = "button";
      cell.classList.toggle("is-today", d === today);
      cell.classList.toggle("is-picked", d === calDay);
      cell.classList.toggle("has-entries", list.length > 0);
      cell.setAttribute("aria-pressed", String(d === calDay));
      const due = tasksByDay.get(d) || [];
      const outs = rel.byDay.get(d) || [];
      const gev = evs.get(d) || [];
      cell.setAttribute("aria-label", D.day(calKey(y, m) + "-" + pad2(d), { year: false }) + (list.length ? ", " + i18n.t("{n} finished", { n: list.length }) : "")
        + (gev.length ? ", " + i18n.tn(gev.length, "{n} event", "{n} events") : "")
        + (outs.length ? ", " + i18n.tn(outs.length, "{n} release", "{n} releases") : "")
        + (due.length ? ", " + i18n.tn(due.length, "{n} task", "{n} tasks") : ""));
      cell.dataset.day = d;
      if (list.length) {
        const first = list[0];
        cell.classList.toggle("has-cover", !!first.coverUrl);
        cell.appendChild(first.coverUrl
          ? coverEl(first.coverUrl, "", "cal-cover", first.category)
          : emptyCoverEl("cal-cover cover-empty", first.category));
        if (list.length > 1) cell.appendChild(el("span", "cal-more", "+" + (list.length - 1)));
      }
      // A release gets a dashed frame in its category's colour; on a phone,
      // where the cell is a cover, a day with nothing finished shows the
      // release's own cover, faded, since it isn't done.
      if (outs.length) {
        cell.classList.add("has-release");
        cell.style.setProperty("--rel", colorOf(outs[0].b.category));
        if (!list.length) {
          const b = outs[0].b;
          cell.classList.toggle("has-cover", !!b.coverUrl);
          cell.appendChild(b.coverUrl ? coverEl(b.coverUrl, "", "cal-cover is-release", b.category) : emptyCoverEl("cal-cover cover-empty is-release", b.category));
        }
      }
      // The desktop's cells are wide enough for names (finished entries,
      // then open tasks with a ring for a dot); the phone's show the cover
      // alone and a ring in the corner for tasks (styles.css picks one).
      if (list.length || due.length || outs.length || gev.length) {
        const names = el("div", "cal-names");
        const lines = [...list.map((e) => ["entry", e]), ...gev.map((ev) => ["event", ev]), ...outs.map((r) => ["release", r]), ...due.map((r) => ["task", r])];
        for (const [kind, x] of lines.slice(0, 3)) {
          if (kind === "event") { names.appendChild(eventLine(x, G)); continue; }
          const text = kind === "task" ? x.item.text : kind === "release" ? releaseName(x) : x.title;
          const n = el("span", "cal-name" + (kind === "task" ? " is-task" : kind === "release" ? " is-release" : ""), text);
          const dot = el("span", kind === "task" ? "cal-ring" + (x.item.priority ? " is-p" + x.item.priority : "") : "dot");
          if (kind === "entry") dot.style.background = colorOf(x.category);
          if (kind === "release") { dot.style.background = colorOf(x.b.category); n.style.setProperty("--rel", colorOf(x.b.category)); n.title = text; }
          n.prepend(dot);
          names.appendChild(n);
        }
        if (lines.length > 3) names.appendChild(el("span", "cal-name is-more", i18n.t("+{n} more", { n: lines.length - 3 })));
        cell.appendChild(names);
      }
      cell.appendChild(el("span", "cal-n", String(d)));
      // A phone's cell is a cover: a bar along its foot for each event.
      if (gev.length) {
        const bars = el("span", "cal-evbars");
        bars.setAttribute("aria-hidden", "true");
        for (const ev of gev.slice(0, 3)) {
          const bar = bars.appendChild(el("span", "cal-evbar"));
          const c = G.colorOf(ev.cal);
          if (c) bar.style.setProperty("--ev", c);
        }
        cell.appendChild(bars);
      }
      if (due.length) {
        const top = Math.min(...due.map((r) => r.item.priority || 4));
        const mark = el("span", "cal-task" + (top < 4 ? " is-p" + top : ""), due.length > 1 ? String(due.length) : "");
        mark.setAttribute("aria-hidden", "true");
        cell.appendChild(mark);
      }
      cell.onclick = () => { calDay = d; render(); };
      grid.appendChild(cell);
    }

    const side = el("div", "cal-side");
    const picked = byDay.get(calDay) || [];
    const dayCard = el("div", "month-card cal-daycard");
    dayCard.appendChild(el("h3", null, D.day(calKey(y, m) + "-" + pad2(calDay), { weekday: true, year: false }) +
      (picked.length ? " · " + i18n.t("{n} finished", { n: picked.length }) : "")));
    if (picked.length) for (const e of picked) dayCard.appendChild(calRow(e));
    else dayCard.appendChild(el("p", "cal-empty", i18n.t("Nothing finished this day")));
    side.appendChild(dayCard);
    const evOn = evs.get(calDay) || [];
    if (G && G.on && (evOn.length || G.needsTap || G.error)) {
      const box = el("div", "month-card cal-gcal");
      const h = box.appendChild(el("h3", "cal-gcal-head"));
      h.appendChild(el("span", null, i18n.t("Google Calendar") + (evOn.length ? " · " + evOn.length : "")));
      if (G.at) h.appendChild(el("span", "cal-gcal-at", i18n.t("synced {when}", { when: D.dateTime(G.at) })));
      for (const ev of evOn) box.appendChild(eventRow(ev, G));
      if (!evOn.length) box.appendChild(el("p", "cal-empty", i18n.t("No events this day")));
      if (G.needsTap || G.error) {
        const b = box.appendChild(el("button", "btn btn-sm cal-gcal-sync"));
        b.type = "button";
        b.appendChild(ico("refresh-cw"));
        b.appendChild(document.createTextNode(" " + i18n.t("Sync now")));
        if (G.error) box.appendChild(el("p", "cal-empty", G.error.message));
        b.onclick = async () => {
          b.disabled = true;
          try { await G.sync(y, m, true); G.clearError(); } catch (e) { toast(e.message || i18n.t("Google Calendar didn't answer. Try again."), true); }
          render();
        };
      }
      side.appendChild(box);
    }
    const outOn = rel.byDay.get(calDay) || [];
    if (outOn.length) {
      const box = el("div", "month-card cal-releases");
      box.appendChild(el("h3", null, i18n.t("Releases") + " · " + outOn.length));
      for (const r of outOn) box.appendChild(B.calendarRow(r.b));
      side.appendChild(box);
    }
    const dueOn = tasksByDay.get(calDay) || [];
    if (dueOn.length) {
      const box = el("div", "month-card cal-tasks");
      box.appendChild(el("h3", null, i18n.t("Tasks") + " · " + dueOn.length));
      const todayKey = T.today();
      for (const r of dueOn) {
        box.appendChild(Home.taskRow({ kind: "task", day: r.day, title: r.item.text, category: r.category, list: r.note.text || "",
          noteId: r.note.id, id: r.item.id, time: r.item.time || "", priority: r.item.priority || 0, repeat: !!r.item.repeat }, todayKey));
      }
      side.appendChild(box);
    }
    if (undated.length) {
      const box = el("div", "month-card cal-undated");
      box.appendChild(el("h3", null, i18n.t("No day set") + " · " + undated.length));
      for (const e of undated) box.appendChild(calRow(e));
      side.appendChild(box);
    }

    if (rel.rough.length) {
      const box = el("div", "month-card cal-releases cal-rough");
      box.appendChild(el("h3", null, i18n.t("This month, no day yet") + " · " + rel.rough.length));
      for (const b of rel.rough) box.appendChild(B.calendarRow(b));
      side.appendChild(box);
    }

    const body = el("div", "cal-body");
    body.append(el("div", "cal-main"), side);
    body.firstChild.append(head, grid);
    root.replaceChildren(body);
  }

  // An event's line in a desktop cell: the time, then the title; an
  // all-day one is a solid bar. Tinted with its calendar's colour.
  function eventLine(ev, G) {
    const n = el("span", "cal-name is-event" + (ev.allDay ? " is-allday" : ""));
    const c = G.colorOf(ev.cal);
    if (c) n.style.setProperty("--ev", c);
    if (!ev.allDay) n.appendChild(el("span", "cal-time", ev.time));
    n.appendChild(el("span", "cal-ev-title", ev.title));
    n.title = ev.title;
    return n;
  }
  // An event's row in the picked day's card, opening its sheet.
  function eventRow(ev, G) {
    const row = el("button", "cal-ev-row");
    row.type = "button";
    const c = G.colorOf(ev.cal);
    if (c) row.style.setProperty("--ev", c);
    row.appendChild(el("span", "cal-ev-time", ev.allDay ? i18n.t("All day") : ev.time));
    row.appendChild(el("span", "cal-ev-name", ev.title));
    row.onclick = () => openEventSheet(ev);
    return row;
  }

  // ---------- a Google Calendar event (0.320.0) ----------
  // Read only. Each way to copy it opens LifeLog's own sheet filled in, so
  // nothing is saved until you save it there.
  let sheetEvent = null;
  function openEventSheet(ev) {
    const G = window.LifeLogGcal;
    sheetEvent = ev;
    const text = G.plainText(ev.text);
    $("#gcalEventTitle").textContent = ev.title;
    $("#gcalEventFrom").textContent = i18n.t("From Google Calendar");
    $("#gcalEventWhen").textContent = G.whenText(ev, Dates());
    $("#gcalEventPlace").hidden = !ev.place;
    $("#gcalEventPlace").textContent = ev.place;
    $("#gcalEventText").hidden = !text;
    $("#gcalEventText").textContent = text;
    $("#gcalOpen").hidden = !/^https:\/\/(www\.)?google\.com\/calendar\//.test(ev.link);
    $("#gcalEventModal").hidden = false;
  }
  function closeEventSheet() { $("#gcalEventModal").hidden = true; }
  function eventDetails(ev) {
    const G = window.LifeLogGcal;
    return [G.whenText(ev, Dates()), ev.place, G.plainText(ev.text)].filter(Boolean).join("\n");
  }
  function wireEventSheet() {
    if (!$("#gcalEventModal")) return;
    $("#closeGcalEventBtn").onclick = closeEventSheet;
    $("#gcalToEntry").onclick = () => {
      const ev = sheetEvent; closeEventSheet();
      const [y, m, d] = ev.start.split("-").map(Number);
      openEntryModal(null, null, { title: ev.title, year: y, month: m, day: d, notes: window.LifeLogGcal.plainText(ev.text) });
    };
    $("#gcalToTask").onclick = () => {
      const ev = sheetEvent; closeEventSheet();
      const head = { date: ev.start };
      if (!ev.allDay) head.time = ev.time;
      const note = [ev.place, window.LifeLogGcal.plainText(ev.text)].filter(Boolean).join("\n");
      if (note) head.note = note;
      window.LifeLogNotes.openNoteModal(null, "list", { preset: { title: ev.title, head } });
    };
    $("#gcalToNote").onclick = () => {
      const ev = sheetEvent; closeEventSheet();
      window.LifeLogNotes.openNoteModal(null, "text", { preset: { title: ev.title, text: eventDetails(ev) } });
    };
    $("#gcalOpen").onclick = () => {
      const ev = sheetEvent;
      const P = window.LifeLogPlatform;
      if (P && P.openOutside) P.openOutside(ev.link); else window.open(ev.link, "_blank", "noopener");
    };
  }

  // A release's line in a day: the title, and for a show the episode.
  function releaseName(r) {
    return r.kind === "episode" ? r.b.title + " · " + (r.b.nextLabel || i18n.t("New episode")) : r.b.title;
  }

  function calRow(e) {
    const row = createEntryRow(e.id);
    adopt(row, entryRow(e));
    return row;
  }

  // Newest-added first inside a month, matching the Ledger — an entry is
  // dated only to a month, so when you logged it is the only ordering signal
  // there is, and the thing you just added should be where you're looking.
  //
  // It also has to be *some* explicit order rather than the array's: that
  // order is stable within a session, since new entries are pushed to the
  // end, but merge.js rebuilds each collection from a Set of ids on every
  // multi-device sync, which reshuffled a month's entries arbitrarily.
  // Anything with no createdAt at all (imported from the original sheet)
  // sorts last, keeping its relative order.
  const byNewestAdded = (a, b) => String(b.createdAt || "").localeCompare(String(a.createdAt || ""));
  const byOldestAdded = (a, b) => -byNewestAdded(a, b);

  // The row's *contents*. Its click and long-press live in createEntryRow.
  function entryRow(e) {
    const row = el("div", "entry");
    row.dataset.id = e.id;
    if (state.bulk.active) row.appendChild(bulkCheckbox(e));
    // A big cover carries the category as a label across its foot and the
    // author goes under the title (0.293.0), so the title gets the row's
    // width. Small covers and covers off keep the one-line row, chip and
    // "· Author" beside the title (Daniel's call, 0.294.0).
    let side = row;
    if (state.visual.timelineCoverSize !== "none") {
      const sizeClass = state.visual.timelineCoverSize === "big" ? "cover-lg" : "cover-sm";
      if (sizeClass === "cover-lg") side = row.appendChild(el("div", "etn-side"));
      if (e.coverUrl) {
        side.appendChild(coverEl(e.coverUrl, "", "etn-cover " + sizeClass, e.category));
      } else {
        side.appendChild(emptyCoverEl("etn-cover cover-empty " + sizeClass, e.category));
      }
    }
    const color = colorOf(e.category);
    const chip = el("span", "entry-cat");
    chip.style.background = color + "22";
    chip.style.color = color;
    const dot = el("span", "dot");
    dot.style.background = color;
    chip.appendChild(dot);
    chip.appendChild(document.createTextNode(e.category));
    chip.title = e.category;
    placeCatChip(side, chip);
    row.appendChild(titleWithAuthor("etitle", e, side !== row));
    const sp = spanLabel(e);
    if (sp) {
      const chip = el("span", "espan", sp);
      chip.title = i18n.t("Spanned {span}", { span: sp });
      row.appendChild(chip);
    }
    if (e.rating) row.appendChild(ratingBadge(e.rating));
    return row;
  }

  // The Covers layout (0.290.0): the art, the title, and the rating under it.
  // Same classes as the Backlog's covers, so the two read as one thing.
  function entryTile(e) {
    const tile = el("div", "bl-tile");
    tile.dataset.id = e.id;
    const art = el("div", "bl-tile-art");
    art.appendChild(window.LifeLogBacklog.tileCover(e.coverUrl, e.category));
    window.LifeLogBacklog.appendTileInfo(art, e);
    if (state.bulk.active) art.appendChild(bulkCheckbox(e));
    tile.appendChild(art);
    tile.appendChild(el("span", "bl-tile-title", e.title));
    if (e.rating) tile.appendChild(ratingBadge(e.rating)).classList.add("bl-tile-caption");
    return tile;
  }

  // The row's click and long-press, bound once per node. openEntryModal takes
  // the entry looked up at click time rather than the one captured when the
  // row was built: adopt() carries attributes across a refill but not
  // properties, so a captured entry would go stale the moment the row was
  // refilled — the same trap noteCard fell into (see NOTES.md).
  //
  // attachLongPressSelect only ever reads .id, and a node's id is fixed by
  // the key it is reconciled under, so handing it a bare { id } is safe.
  function createEntryRow(id, cls) {
    const row = el("div", cls || "entry");
    row.dataset.id = id;
    row.onclick = () => {
      if (state.bulk.active) { toggleBulkItem(id); return; }
      const e = (state.data.entries || []).find((x) => x.id === id);
      if (e) openEntryModal(e);
    };
    attachLongPressSelect(row, { id }, "entry");
    return row;
  }

  // A month's header plus its entries, keyed so an entry keeps its row. The
  // header rides in the same list under a reserved key, which leaves the
  // card's DOM shape exactly as it was.
  // What the month was made of, under its rows: one line per category with a
  // count, biggest first. The Ledger's equivalent (fillFinanceMonthCard) is
  // the same shape with money instead of counts, deliberately — the two views
  // sit side by side in the same grid and a reader shouldn't have to learn
  // two layouts. Off by default, unlike the Ledger's: money wants a
  // breakdown, a list of five things you finished in March mostly doesn't.
  //
  // Not computed at all when it's off. This runs per month card per render.
  function monthCatRows(items) {
    if (state.visual.timelineMonthSummary !== "show") return null;
    const byCat = countBy(items, (e) => e.category);
    const rows = Object.keys(byCat)
      .map((name) => ({ name, n: byCat[name] }))
      .sort((a, b) => b.n - a.n || a.name.localeCompare(b.name));
    // One category is no breakdown — the header already says how many, and
    // the line would just repeat it under a colour.
    return rows.length > 1 ? rows : null;
  }

  function monthCatsEl(catRows) {
    const cats = el("div", "month-cats");
    for (const c of catRows) {
      const row = el("div", "month-cat");
      const dot = el("span", "dot");
      dot.style.background = colorOf(c.name);
      row.appendChild(dot);
      const name = el("span", "month-cat-name", c.name);
      name.title = c.name;
      row.appendChild(name);
      row.appendChild(el("span", "month-cat-n", String(c.n)));
      cats.appendChild(row);
    }
    return cats;
  }

  function fillMonthCard(card, label, monthItems, onAdd) {
    const parts = [{ key: "__head", kind: "head", label, items: monthItems, onAdd }];
    for (const e of monthItems) parts.push({ key: e.id, kind: "row", entry: e });
    const catRows = monthCatRows(monthItems);
    if (catRows) parts.push({ key: "__cats", kind: "cats", catRows });
    const covers = state.visual.timelineLayout === "covers";
    reconcile(card, parts, {
      animate: true,
      // A row and a cover are different root elements, so switching layout
      // rebuilds them rather than refilling one with the other's contents.
      epoch: covers ? "bl-tile" : "entry",
      keyOf: (part) => part.key,
      create: (part) => {
        if (part.kind === "head") return el("h3");
        if (part.kind === "cats") return el("div", "month-cats");
        return createEntryRow(part.entry.id, covers ? "bl-tile" : "entry");
      },
      update: (node, part) => {
        if (part.kind === "cats") { adopt(node, monthCatsEl(part.catRows)); return; }
        adopt(node, part.kind === "head"
          ? monthCardHeader(part.label, part.items.length, part.items, { onAdd: part.onAdd })
          : covers ? entryTile(part.entry) : entryRow(part.entry));
      },
    });
  }

  function ratingBadge(rating) {
    // Both drawings: a narrow month card shows "★4" instead (styles.css).
    const span = el("span", "erating");
    span.append(el("span", "erating-full", "★".repeat(rating)), el("span", "erating-short", "★" + rating));
    span.title = rating + "/5";
    return span;
  }

  function timelineToolbar() {
    const bar = el("div", "timeline-toolbar");
    bar.appendChild(sortSelect("timeline", timelineSort(), setTimelineSort));
    return bar;
  }

  // Notes reads this too. They are two modes of one tab, and switching
  // between them shouldn't rearrange the page under you — which is why Notes
  // has no control of its own rather than having been forgotten.
  const timelineSort = () => state.data.settings.timelineSort || DEFAULT_SETTINGS.timelineSort;
  const timelineOldestFirst = () => timelineSort() === "oldest";

  async function setTimelineSort(value) {
    state.data.settings.timelineSort = value;
    render();
    await persist();
  }

  // ---------- timeline bulk actions ----------
  async function bulkMoveEntriesSelected(categoryName) {
    const ids = state.bulk.selected;
    state.data.entries.forEach((e) => { if (ids.has(e.id)) e.category = categoryName; });
    const n = ids.size;
    state.bulk.active = false;
    state.bulk.selected.clear();
    render();
    await persist();
    toast(i18n.tn(n, "Moved {n} entry to “{category}”", "Moved {n} entries to “{category}”", { category: categoryName }));
  }

  async function bulkDeleteEntriesSelected() {
    const ids = state.bulk.selected;
    const n = ids.size;
    if (!confirm(i18n.tn(n, "Delete {n} entry from your timeline?", "Delete {n} entries from your timeline?"))) return;
    state.data.entries = state.data.entries.filter((e) => !ids.has(e.id));
    state.bulk.active = false;
    state.bulk.selected.clear();
    render();
    await persist();
    toast(i18n.tn(n, "Deleted {n} entry", "Deleted {n} entries"));
  }

  // Syncs each selected timeline entry to media metadata, auto-picking the top
  // search result (no per-item review, since reviewing N items individually
  // would defeat the point of a bulk action) — same approach as the Backlog's
  // bulk sync.
  async function bulkSyncEntriesSelected(btn) {
    const ids = [...state.bulk.selected];
    const keys = state.data.settings.mediaKeys || DEFAULT_SETTINGS.mediaKeys;
    startBulkRun(ids.map((id) => {
      const e = state.data.entries.find((x) => x.id === id);
      return { id, title: e ? e.title : "(gone)" };
    }));
    btn.disabled = true;
    let synced = 0, skipped = 0, failed = 0, lastErr = "", streak = 0;
    for (const id of ids) {
      const item = state.data.entries.find((e) => e.id === id);
      // Steam has no search (CORS-blocked) — its App ID can only be entered
      // manually per item, so it's skipped here rather than attempted.
      const source = item && (state.data.settings.mediaCategorySources || {})[item.category];
      if (!item) { markBulkItem(id, "skipped", i18n.t("no longer in your timeline")); skipped++; }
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
            // Fields pinned in the entry's Advanced foldout are left alone.
            if (!isOverridden(item, "cover")) { item.coverUrl = r.coverUrl || ""; if (item.coverUrl) filled.push("cover"); }
            if (r.author && !isOverridden(item, "author")) { item.author = r.author; filled.push("author"); }
            // TMDB needs a second per-title call for runtime/season data — the
            // search endpoint doesn't include it (see fetchEntryExtras in
            // media.js) — and a SteamGridDB match has neither a length nor
            // genres until RAWG is asked by title, which is what the title
            // argument is for.
            const [extras, resolved] = await Promise.all([
              window.LifeLogMedia.fetchEntryExtras(r.id, r.source, keys, r.title, window.LifeLogPlatform.steamProxy(state.data.settings.steam?.proxyUrl)),
              resolveMediaIdentity(r, keys),
            ]);
            if (!isOverridden(item, "length")) { item.length = extras.length || r.length || ""; if (item.length) filled.push("length"); }
            // extras.genres is filled only by the SteamGridDB cross-fill, and
            // only for a source that stated none of its own — so a search
            // result that did come with genres still wins.
            const genres = extras.genres.length ? extras.genres : r.genres;
            if (genres && genres.length) { item.genres = genres.slice(); filled.push("genres"); } else delete item.genres;
            item.mediaSource = resolved.mediaSource;
            item.mediaId = resolved.mediaId;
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
    const bits = [i18n.tn(synced, "Synced {n} entry", "Synced {n} entries")];
    if (skipped) bits.push(i18n.t("skipped {n}", { n: skipped }));
    if (failed) bits.push(i18n.t("{n} failed", { n: failed }));
    const base = bits.join(", ");
    toast(lastErr ? base + " — " + lastErr : base, !!(failed || (skipped && lastErr)));
  }

  // ---------- stats view ----------
  function renderStats(root, entries) {
    const ys = [...new Set(entries.map((e) => e.year))];
    const thisYear = new Date().getFullYear();
    const big = el("div", "card");
    const bigRow = el("div", "stat-big");
    bigRow.appendChild(statItem(entries.length, i18n.t("entries")));
    bigRow.appendChild(statItem(entries.filter((e) => e.year === thisYear).length, i18n.t("in {year}", { year: String(thisYear) })));
    bigRow.appendChild(statItem(ys.length, i18n.tn(ys.length, "year", "years", { _: "stat" }), "years"));
    bigRow.appendChild(statItem(new Set(entries.map((e) => e.category)).size, i18n.t("categories")));
    bigRow.appendChild(statItem(entries.filter((e) => e.backlogAddedAt).length, i18n.t("completed from backlog")));
    big.appendChild(el("h2", null, i18n.t("Overview")));
    big.appendChild(bigRow);

    const grid = el("div", "stats-grid");

    // by category
    const catCard = el("div", "card");
    catCard.appendChild(el("h2", null, i18n.t("Categories")));
    const catCounts = countBy(entries, (e) => e.category);
    const byCat = groupBy(entries, (e) => e.category);
    const catUnique = {};
    for (const n of Object.keys(catCounts)) catUnique[n] = new Set(byCat[n].map((e) => e.title.trim().toLowerCase())).size;
    const catOrder = state.data.categories.map((c) => c.name).filter((n) => catCounts[n]);
    for (const n of Object.keys(catCounts)) if (!catOrder.includes(n)) catOrder.push(n);
    const catMax = Math.max(1, ...Object.values(catCounts));
    catOrder.sort((a, b) => catCounts[b] - catCounts[a])
      .forEach((n) => catCard.appendChild(barRow(n, catCounts[n], catMax, colorOf(n), catUnique[n])));

    // by year
    const yearCard = el("div", "card");
    yearCard.appendChild(el("h2", null, i18n.t("Years")));
    const yearCounts = countBy(entries, (e) => e.year);
    const yearMax = Math.max(1, ...Object.values(yearCounts));
    Object.keys(yearCounts).sort((a, b) => b - a)
      .forEach((y) => yearCard.appendChild(barRow(y, yearCounts[y], yearMax, "var(--accent)")));

    grid.appendChild(catCard);
    grid.appendChild(yearCard);
    root.appendChild(big);
    renderHighlights(root, entries);
    root.appendChild(grid);

    // most re-logged titles (rewatches/replays/rereads)
    const byTitle = new Map();
    for (const e of entries) {
      const key = e.title.trim().toLowerCase();
      let g = byTitle.get(key);
      if (!g) { g = { title: e.title, count: 0, category: e.category }; byTitle.set(key, g); }
      g.count++;
    }
    const repeats = [...byTitle.values()].filter((g) => g.count > 1).sort((a, b) => b.count - a.count).slice(0, 5);
    if (repeats.length) {
      const repCard = el("div", "card");
      repCard.appendChild(el("h2", null, i18n.t("Most repeated")));
      const repMax = Math.max(1, ...repeats.map((r) => r.count));
      repeats.forEach((r) => {
        const row = barRow(r.title, r.count, repMax, colorOf(r.category));
        row.querySelector(".lbl").title = r.title;
        repCard.appendChild(row);
      });
      root.appendChild(repCard);
    }

    renderMonthlyPattern(root, entries);
    renderGenreBreakdown(root, entries);
    renderHeatmap(root, entries);
    renderYearInReview(root, state.data.entries);
  }

  // A few computed one-liners: the single busiest month, the longest run of
  // consecutive months with at least one entry, the most-logged category, and
  // this year's count vs last year's. All derived from data Stats already has.
  function renderHighlights(root, entries) {
    if (entries.length < 2) return; // too little to say anything interesting

    // month index = year*12 + (month-1), so consecutive calendar months are
    // consecutive integers — used for both "busiest" and the streak below.
    const monthCounts = {};
    for (const e of entries) { const k = e.year * 12 + (e.month - 1); monthCounts[k] = (monthCounts[k] || 0) + 1; }
    const keys = Object.keys(monthCounts).map(Number);
    let bestK = keys[0];
    for (const k of keys) if (monthCounts[k] > monthCounts[bestK]) bestK = k;

    const sorted = [...keys].sort((a, b) => a - b);
    let streak = 1, bestStreak = 1;
    for (let i = 1; i < sorted.length; i++) {
      if (sorted[i] === sorted[i - 1] + 1) { streak++; if (streak > bestStreak) bestStreak = streak; }
      else streak = 1;
    }

    const catCounts = countBy(entries, (e) => e.category);
    const topCat = Object.keys(catCounts).sort((a, b) => catCounts[b] - catCounts[a])[0];

    const thisYear = new Date().getFullYear();
    const lastYear = entries.filter((e) => e.year === thisYear - 1).length;
    const delta = entries.filter((e) => e.year === thisYear).length - lastYear;

    const card = el("div", "card");
    // Sits directly below the Overview card (both plain .card, no grid gap
    // between them), so it needs the same 20px top margin the other stacked
    // cards get — without it the two panels butt together with no padding.
    card.style.marginTop = "20px";
    card.appendChild(el("h2", null, i18n.t("Highlights")));
    const row = el("div", "stat-big");
    row.appendChild(statItem(`${MONTHS_SHORT[(bestK % 12) + 1]} ${Math.floor(bestK / 12)}`, i18n.t("busiest month ({n})", { n: monthCounts[bestK] }), "hl:busiest"));
    row.appendChild(statItem(bestStreak, i18n.t("month streak"), "hl:streak"));
    row.appendChild(statItem(topCat, i18n.t("top category"), "hl:cat"));
    // Nothing logged last year: the comparison would be with zero.
    if (lastYear) row.appendChild(statItem((delta > 0 ? "+" : "") + delta, i18n.t("vs {year}", { year: String(thisYear - 1) }), "hl:yoy"));
    card.appendChild(row);
    root.appendChild(card);
  }

  // Seasonality: total entries per calendar month (Jan–Dec) summed across
  // every year, so recurring monthly patterns stand out in a way the
  // per-year heatmap grid doesn't make obvious.
  function renderMonthlyPattern(root, entries) {
    if (entries.length < 2) return;
    const counts = new Array(13).fill(0);
    for (const e of entries) counts[e.month]++;
    const max = Math.max(1, ...counts.slice(1));
    const card = el("div", "card");
    card.style.marginTop = "20px";
    card.appendChild(el("h2", null, i18n.t("Monthly pattern")));
    for (let m = 1; m <= 12; m++) card.appendChild(barRow(MONTHS[m], counts[m], max, "var(--accent)"));
    root.appendChild(card);
  }

  // Genre breakdown — only appears once some entries carry a genres[] field
  // (media sources fill it in on sync; older entries stay blank until
  // re-synced), so an all-blank library shows nothing rather than an empty card.
  function renderGenreBreakdown(root, entries) {
    const counts = {};
    for (const e of entries) for (const g of (e.genres || [])) counts[g] = (counts[g] || 0) + 1;
    const names = Object.keys(counts);
    if (!names.length) return;
    const card = el("div", "card");
    card.style.marginTop = "20px";
    card.appendChild(el("h2", null, i18n.t("Genres")));
    const max = Math.max(1, ...Object.values(counts));
    names.sort((a, b) => counts[b] - counts[a]).slice(0, 12)
      .forEach((n) => card.appendChild(barRow(n, counts[n], max, "var(--accent)")));
    root.appendChild(card);
  }

  function heatColor(count, max) {
    const t = max <= 1 ? 1 : Math.max(0.2, count / max);
    return `rgb(${Math.round(0x22 + (0x5b - 0x22) * t)},${Math.round(0x28 + (0x8c - 0x28) * t)},${Math.round(0x36 + (0xff - 0x36) * t)})`;
  }

  function renderHeatmap(root, allEntries) {
    if (!allEntries.length) return;
    const counts = {};
    let maxCount = 0;
    for (const e of allEntries) {
      const k = `${e.year}-${e.month}`;
      counts[k] = (counts[k] || 0) + 1;
      if (counts[k] > maxCount) maxCount = counts[k];
    }
    const thisYear = new Date().getFullYear();
    const allYears = [...new Set([...allEntries.map((e) => e.year), thisYear])].sort((a, b) => a - b);

    const card = el("div", "card");
    card.style.marginTop = "20px";
    card.appendChild(el("h2", null, i18n.t("Activity")));
    const wrap = el("div", "heatmap");

    const header = el("div", "heatmap-row");
    header.appendChild(el("span", "heatmap-year-lbl"));
    for (const m of MONTHS_SHORT.slice(1)) header.appendChild(el("span", "heatmap-month-lbl", m));
    wrap.appendChild(header);

    for (const year of [...allYears].reverse()) {
      const row = el("div", "heatmap-row");
      row.appendChild(el("span", "heatmap-year-lbl", String(year)));
      for (let m = 1; m <= 12; m++) {
        const count = counts[`${year}-${m}`] || 0;
        const cell = el("div", "heatmap-cell");
        if (count) {
          cell.style.background = heatColor(count, maxCount);
          const label = i18n.tn(count, "{n} entry", "{n} entries") + ` · ${MONTHS_SHORT[m]} ${year}`;
          cell.title = label;
          // A lit cell jumps to that month in the Timeline (see
          // jumpToTimelineMonth). activatable makes it keyboard-reachable too.
          // Only where there is an Entries mode to jump to: with it turned
          // off the cell still colours and still says what it counts, it just
          // isn't a way into a mode that isn't there.
          if (modeEnabled("timeline", "entries")) {
            cell.classList.add("is-clickable");
            activatable(cell, () => jumpToTimelineMonth(year, m), i18n.t("Show {what} in Timeline", { what: label }));
          }
        }
        row.appendChild(cell);
      }
      wrap.appendChild(row);
    }
    card.appendChild(wrap);
    root.appendChild(card);
  }

  function renderYearInReview(root, allEntries) {
    const allYears = [...new Set(allEntries.map((e) => e.year))].sort((a, b) => b - a);
    if (!allYears.length) return;
    if (!state.statsYear || !allYears.includes(state.statsYear)) state.statsYear = allYears[0];

    const card = el("div", "card yir-card");
    card.style.marginTop = "20px";
    // Renamed in 0.167.0: this card is a per-year breakdown of the Journal,
    // and "Year in Review" now belongs to the Recap — the thing you move
    // through rather than read. Two of them under one name was worse than
    // either, and this is the one that was always really a table.
    const head = el("div", "yir-head");
    head.appendChild(el("h2", null, i18n.t("That year in numbers")));
    card.appendChild(head);

    const yearNav = el("div", "yir-years");
    for (const y of allYears) {
      const btn = el("button", "yir-year-btn" + (y === state.statsYear ? " active" : ""), String(y));
      btn.type = "button";
      btn.onclick = () => { state.statsYear = y; render(); };
      yearNav.appendChild(btn);
    }
    // On the years' row rather than beside the heading (0.212.0): it plays
    // the year chosen there, and says which. Beside the heading it was a
    // button taller than the line it sat on, hanging between the two rows.
    const recapBtn = el("button", "recap-open-btn");
    recapBtn.appendChild(window.LifeLogIcons.labelled("play", i18n.t("Recap {year}", { year: String(state.statsYear) })));
    recapBtn.type = "button";
    recapBtn.title = i18n.t("Your year, one thing at a time");
    recapBtn.onclick = () => window.LifeLogRecap.openRecap(state.statsYear);
    yearNav.appendChild(recapBtn);
    card.appendChild(yearNav);

    const yearEntries = allEntries.filter((e) => e.year === state.statsYear);
    const achs = state.data.accomplishments[state.statsYear] || [];

    if (!yearEntries.length && !achs.length) {
      card.appendChild(el("p", "muted", i18n.t("No entries logged in {year}.", { year: String(state.statsYear) })));
      root.appendChild(card);
      return;
    }

    const uniqueTitles = new Set(yearEntries.map((e) => e.title.trim().toLowerCase())).size;
    const monthCounts = countBy(yearEntries, (e) => e.month);
    const topMonth = Object.entries(monthCounts).sort((a, b) => b[1] - a[1])[0];
    const ratedYear = yearEntries.filter((e) => e.rating);
    const fromBacklog = yearEntries.filter((e) => e.backlogAddedAt).length;
    const highlights = el("div", "yir-highlights");
    highlights.appendChild(statItem(yearEntries.length, i18n.t("entries"), "yir:entries"));
    highlights.appendChild(statItem(uniqueTitles, i18n.t("unique titles"), "yir:unique"));
    if (topMonth) highlights.appendChild(statItem(MONTHS_SHORT[+topMonth[0]], i18n.t("best month"), "yir:month"));
    // avg rating as a fixed-1-decimal string so 4.2 doesn't round to 4
    if (ratedYear.length) {
      const avg = ratedYear.reduce((s, e) => s + e.rating, 0) / ratedYear.length;
      highlights.appendChild(statItem(avg.toFixed(1) + "★", i18n.t("avg rating"), "yir:avg"));
    }
    if (fromBacklog) highlights.appendChild(statItem(fromBacklog, i18n.t("from backlog"), "yir:backlog"));
    card.appendChild(highlights);

    if (yearEntries.length) {
      const catCounts = countBy(yearEntries, (e) => e.category);
      const topCats = Object.entries(catCounts).sort((a, b) => b[1] - a[1]).slice(0, 5);
      const catMax = topCats[0][1];
      const sec = el("div", "yir-section");
      sec.appendChild(el("h3", null, i18n.t("Top categories")));
      for (const [name, count] of topCats) sec.appendChild(barRow(name, count, catMax, colorOf(name)));
      card.appendChild(sec);
    }

    // Top rated — best-loved titles of the year. Dedupe by title (a replay
    // logged twice shouldn't take two slots), keeping the highest rating seen.
    if (ratedYear.length) {
      const bestByTitle = new Map();
      for (const e of ratedYear) {
        const key = e.title.trim().toLowerCase();
        const cur = bestByTitle.get(key);
        if (!cur || e.rating > cur.rating) bestByTitle.set(key, { title: e.title, rating: e.rating, category: e.category });
      }
      const top = [...bestByTitle.values()].sort((a, b) => b.rating - a.rating).slice(0, 5);
      const sec = el("div", "yir-section");
      sec.appendChild(el("h3", null, i18n.t("Top rated")));
      for (const r of top) {
        const item = el("div", "yir-rated");
        const dot = el("span", "yir-rated-dot");
        dot.style.background = colorOf(r.category);
        item.appendChild(dot);
        const t = el("span", "yir-rated-title", r.title);
        t.title = r.title;
        item.appendChild(t);
        item.appendChild(ratingBadge(r.rating));
        sec.appendChild(item);
      }
      card.appendChild(sec);
    }

    const byTitle = new Map();
    for (const e of yearEntries) {
      const key = e.title.trim().toLowerCase();
      let g = byTitle.get(key);
      if (!g) { g = { title: e.title, count: 0, category: e.category }; byTitle.set(key, g); }
      g.count++;
    }
    const repeats = [...byTitle.values()].filter((g) => g.count > 1).sort((a, b) => b.count - a.count).slice(0, 5);
    if (repeats.length) {
      const repMax = repeats[0].count;
      const sec = el("div", "yir-section");
      sec.appendChild(el("h3", null, i18n.t("Most repeated")));
      for (const r of repeats) {
        const row = barRow(r.title, r.count, repMax, colorOf(r.category));
        row.querySelector(".lbl").title = r.title;
        sec.appendChild(row);
      }
      card.appendChild(sec);
    }

    if (achs.length) {
      const sec = el("div", "yir-section");
      sec.appendChild(el("h3", null, i18n.t("Achievements ({n})", { n: achs.length })));
      for (const a of achs) {
        const item = el("div", "yir-ach");
        item.appendChild(el("span", "yir-ach-bullet", "✦"));
        item.appendChild(el("span", null, a.text));
        sec.appendChild(item);
      }
      card.appendChild(sec);
    }

    root.appendChild(card);
  }

  function statItem(n, l, key) {
    const i = el("div", "item");
    const nEl = el("div", "n");
    animatedNumberText(nEl, "stat:" + (key || l), n, (v) => typeof v === "number" ? String(Math.round(v)) : String(v));
    i.appendChild(nEl);
    i.appendChild(el("div", "l", l));
    return i;
  }

  // ---------- entry modal ----------
  // `preset` seeds an entry that is being created from somewhere else in the
  // app: { year, month } from a month card's "+", plus { day, title, notes }
  // when a note is being turned into an entry. It is ignored while
  // editing, where the entry itself is the source of truth.
  // One date picker per date (0.281.0), in place of a year box and a month
  // list each. The entry is still filed by year and month; the day is kept
  // (`day`, and `startedAt` for the start) but nothing reads it yet. An
  // entry with no day has its picker on the 1st, its face reading "November
  // 2026 · no day" (src/datefield.js): saved untouched, that 1st isn't
  // stored as a day it never had.
  const ymd = (y, m, d) => y + "-" + String(m).padStart(2, "0") + "-" + String(d || 1).padStart(2, "0");
  function setDateField(input, value, known) {
    input.dataset.orig = value;
    input.dataset.known = known ? "1" : "";
    input.value = value;
  }
  // { year, month, day } from a picker, with day null when it's the
  // untouched stand-in for an entry that never had one.
  function readDateField(input) {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(input.value || "");
    if (!m) return null;
    const guessed = !input.dataset.known && input.value === input.dataset.orig;
    return { year: +m[1], month: +m[2], day: guessed ? null : +m[3], value: input.value };
  }

  function openEntryModal(entry, fromBacklog, preset) {
    const editing = !!entry;
    $("#entryModalTitle").textContent = editing ? i18n.t("Edit entry") : i18n.t("Add entry");
    $("#entryId").value = editing ? entry.id : "";
    $("#entryFromBacklog").value = fromBacklog ? fromBacklog.id : "";
    $("#fTitle").value = editing ? entry.title
      : (fromBacklog ? fromBacklog.title : ((preset && preset.title) || ""));
    fillCategorySelect($("#fCategory"), state.data.categories,
      editing ? entry.category : fromBacklog ? fromBacklog.category
        : preset && preset.category && state.data.categories.some((c) => c.name === preset.category) ? preset.category
        : (state.data.categories[0] && state.data.categories[0].name));
    const now = new Date();
    if (editing) setDateField($("#fDate"), ymd(entry.year, entry.month, entry.day), !!entry.day);
    // A month card's "+" in this month lands on today, the day you most
    // likely finished it; in another month it stays month-only (its face
    // says "no day") until you pick one.
    else if (preset && preset.year) {
      const thisMonth = preset.year === now.getFullYear() && preset.month === now.getMonth() + 1;
      const day = preset.day || (thisMonth ? now.getDate() : 0);
      setDateField($("#fDate"), ymd(preset.year, preset.month, day), !!day);
    }
    else setDateField($("#fDate"), ymd(now.getFullYear(), now.getMonth() + 1, now.getDate()), true);
    // Started is optional: empty is a single month. Finishing something that
    // was In progress (0.218.0) starts on the day you started it.
    const dayRe = /^\d{4}-\d{2}-\d{2}$/;
    const startedAt = !editing && fromBacklog && dayRe.test(fromBacklog.startedAt || "") ? fromBacklog.startedAt : "";
    if (editing && dayRe.test(entry.startedAt || "")) setDateField($("#fStartDate"), entry.startedAt, true);
    else if (editing && entry.startMonth) setDateField($("#fStartDate"), ymd(entry.startYear, entry.startMonth), false);
    else setDateField($("#fStartDate"), startedAt, !!startedAt);
    $("#deleteEntryBtn").hidden = !editing;
    $("#entryMoreWrap").hidden = !editing;
    closeSheetMenus();
    const added = $("#addedLine");
    if (editing && entry.createdAt) {
      added.textContent = i18n.t("Added {date}", { date: Dates().day(entry.createdAt) });
      added.hidden = false;
    } else added.hidden = true;
    setRating(editing ? (entry.rating || 0) : 0);
    $("#fNotes").value = editing ? (entry.notes || "")
      : ((fromBacklog && fromBacklog.notes) || (preset && preset.notes) || "");
    const coverSrc = editing ? (entry.coverUrl || "") : (fromBacklog ? (fromBacklog.coverUrl || "") : "");
    const mediaSrc = editing ? (entry.mediaSource || "") : (fromBacklog ? (fromBacklog.mediaSource || "") : "");
    const mediaId = editing ? (entry.mediaId || "") : (fromBacklog ? (fromBacklog.mediaId || "") : "");
    const lengthSrc = editing ? (entry.length || "") : (fromBacklog ? (fromBacklog.length || "") : "");
    const genresSrc = editing ? (entry.genres || []) : (fromBacklog ? (fromBacklog.genres || []) : []);
    lastSyncedEntryTitle = editing ? entry.title : (fromBacklog ? fromBacklog.title : "");
    entrySyncLocked = !!mediaSrc;
    // Seeded before setEntryCover, which honours whatever is pinned here —
    // an entry being opened fresh has nothing pinned until its own ticks are
    // read back below.
    $("#fOvrCover").checked = false;
    $("#fOvrLength").checked = false;
    seedGameInfo("f", editing ? entry : fromBacklog);
    setEntryCover(coverSrc, mediaId, mediaSrc, lengthSrc, genresSrc, (editing ? entry : fromBacklog || {}).externalRating || "");
    setAuthorField("f", editing ? entry : fromBacklog);
    initOverrideFields(OVERRIDE_FIELDS, editing ? entry : null);
    // Open when something is pinned, so it isn't invisible — see the same
    // call in openBacklogModal.
    $("#fAdvanced").open = !!(editing && entry.overrides);
    $("#fSteamAppId").value = mediaSrc === "steam" ? mediaId : "";
    updateSyncBtnVisibility("f", $("#fCategory").value);
    $("#fTitleSuggest").hidden = true;
    $("#fTitleSuggest").innerHTML = "";
    updateBacklogLinkBanner();
    $("#entryModal").hidden = false;
  }
  function closeEntryModal() { $("#entryModal").hidden = true; }

  function setStars(sel, value) {
    const wrap = $(sel);
    wrap.dataset.value = String(value);
    wrap.querySelectorAll(".star").forEach((s) => {
      s.classList.toggle("filled", parseInt(s.dataset.star, 10) <= value);
    });
  }
  function setRating(value) { setStars("#fRating", value); }

  // ---------- shared media/title-suggestion machinery (entry + backlog) ----------
  // Suggest previously-logged titles matching what's being typed, so a
  // re-entry (rewatch/replay/reread) reuses the exact same title/category.
  // Also carries cover media fields so re-entries inherit existing art.
  function titleSuggestions(query, excludeId) {
    const q = query.trim().toLowerCase();
    if (!q) return [];
    const groups = new Map();
    for (const e of state.data.entries) {
      if (e.id === excludeId) continue;
      const key = e.title.trim().toLowerCase();
      if (!key.includes(q)) continue;
      let g = groups.get(key);
      if (!g) {
        g = { id: e.id, title: e.title, count: 0, category: e.category, year: e.year, month: e.month,
              coverUrl: e.coverUrl || "", mediaId: e.mediaId || "", mediaSource: e.mediaSource || "", length: e.length || "", genres: e.genres || [] };
        groups.set(key, g);
      }
      g.count++;
      if (e.year > g.year || (e.year === g.year && e.month > g.month)) {
        g.id = e.id; g.title = e.title; g.category = e.category; g.year = e.year; g.month = e.month;
        g.coverUrl = e.coverUrl || ""; g.mediaId = e.mediaId || ""; g.mediaSource = e.mediaSource || ""; g.length = e.length || ""; g.genres = e.genres || [];
      }
    }
    return [...groups.values()]
      .sort((a, b) => a.title.toLowerCase().indexOf(q) - b.title.toLowerCase().indexOf(q) || b.count - a.count)
      .slice(0, 6);
  }

  // A suggestion's Open: shut whichever sheet is up and show the item's own.
  function openExisting(kind, id) {
    const B = window.LifeLogBacklog;
    const item = kind === "entry" ? state.data.entries.find((e) => e.id === id) : state.data.backlog.find((b) => b.id === id);
    if (!item) return;
    closeEntryModal();
    B.closeBacklogModal();
    if (kind === "entry") openEntryModal(item);
    else B.openBacklogModal(item);
  }

  // Suggest matching backlog items, so adding an entry surfaces the fact
  // it's already sitting in the backlog and offers to remove it on save.
  function backlogSuggestions(query, excludeId) {
    const q = query.trim().toLowerCase();
    if (!q) return [];
    return state.data.backlog
      .filter((b) => b.id !== excludeId && b.title.trim().toLowerCase().includes(q))
      .sort((a, b) => a.title.toLowerCase().indexOf(q) - b.title.toLowerCase().indexOf(q))
      .slice(0, 6);
  }

  // Title last attached to synced media metadata, so a manual edit (vs. a
  // local-match or sync pick) is detected and clears the now-stale cover.
  let lastSyncedEntryTitle = "";
  // True once the entry's media link came from an explicit pick (a Sync-button
  // match, or a local/backlog suggestion) or was already set on an opened
  // entry. While it's set, renaming the title won't silently drop the link —
  // only the "✕ Unsync" button clears it. Mirrors how editing an existing
  // synced entry already behaves; see the guard in renderTitleSuggestions.
  let entrySyncLocked = false;

  // ---------- what a category's items offer (0.267.0) ----------
  // Three switches on a timeline category, kept on the category itself.
  // showInProgress and showBought are stored only when turned off. showAuthor
  // is stored once you set it; until then it follows the category's lookup
  // source, on for a books one, since that's where an author comes from.
  // showProgress (0.292.0) is the same: the episode count on an item in
  // progress, on by default for an AniList category, whose count syncs.
  // Off only hides things: an item keeps its author, its "bought" and its
  // start day.
  const BOOK_SOURCES = new Set(["openlibrary", "googlebooks", "hardcover"]);
  const COUNT_SOURCES = new Set(["anilist-anime", "anilist-manga"]);
  // Every lookup source a category can use, as Settings → Media lookups and
  // the category sheet both offer them.
  const MEDIA_SOURCE_OPTIONS = [
    { value: "", label: i18n.t("None") },
    { value: "rawg", label: "RAWG (games)" },
    { value: "rawg-steam-gg", label: "RAWG + Steam + GG.deals (games)" },
    { value: "steamgriddb", label: "SteamGridDB (games)" },
    { value: "steamgriddb-steam-gg", label: "SteamGridDB + Steam + GG.deals (games)" },
    { value: "igdb", label: "IGDB (games)" },
    { value: "igdb-steam-gg", label: "IGDB + Steam + GG.deals (games)" },
    { value: "steam", label: "Steam (manual App ID)" },
    { value: "tmdb-movie", label: "TMDB (movie)" },
    { value: "tmdb-tv", label: "TMDB (TV)" },
    { value: "anilist-anime", label: "AniList (anime)" },
    { value: "jikan-anime", label: "Jikan (anime)" },
    { value: "anilist-manga", label: "AniList (manga)" },
    { value: "jikan-manga", label: "Jikan (manga)" },
    { value: "openlibrary", label: "Open Library (books)" },
    { value: "googlebooks", label: "Google Books (books)" },
    { value: "hardcover", label: "Hardcover (books)" },
    { value: "musicbrainz", label: "MusicBrainz (music)" },
  ];
  function categoryShows(name) {
    const c = (state.data.categories || []).find((x) => x.name === name) || {};
    const source = (state.data.settings.mediaCategorySources || {})[name];
    return {
      inProgress: c.showInProgress !== false,
      bought: c.showBought !== false,
      author: typeof c.showAuthor === "boolean" ? c.showAuthor : BOOK_SOURCES.has(source),
      progress: typeof c.showProgress === "boolean" ? c.showProgress : COUNT_SOURCES.has(source),
    };
  }
  // The author an item shows, or "" when there's none or its category hides it.
  function authorOf(item) {
    return item && item.author && categoryShows(item.category).author ? item.author : "";
  }
  // A one-line row's title, "Title · Author". The author gives way first
  // when the row is narrow (styles.css, .has-author), so the title is cut
  // only once the name is gone.
  function titleWithAuthor(cls, item, below) {
    const author = authorOf(item);
    const t = el("span", cls);
    t.title = author ? item.title + " · " + author : item.title;
    if (!author) { t.textContent = item.title; return t; }
    t.classList.add("has-author");
    if (below) t.classList.add("author-below");
    t.appendChild(el("span", "etitle-text", item.title));
    t.appendChild(el("span", "eauthor", below ? author : "· " + author));
    return t;
  }

  // The sheets' Author field ("b" the backlog's, "f" the entry's). One you
  // type is pinned (overrides.author): sync searches with it and never
  // replaces it. Empty it and sync fills it again.
  const authorPinned = { b: false, f: false };
  function setAuthorField(prefix, item) {
    $("#" + prefix + "Author").value = (item && item.author) || "";
    authorPinned[prefix] = isOverridden(item, "author");
  }
  function fillAuthor(prefix, author) {
    if (author && !authorPinned[prefix]) $("#" + prefix + "Author").value = author;
  }
  function clearSyncedAuthor(prefix) {
    if (!authorPinned[prefix]) $("#" + prefix + "Author").value = "";
  }
  function pinnedAuthor(prefix) {
    return authorPinned[prefix] ? $("#" + prefix + "Author").value.trim() : "";
  }
  // Writes the field onto the item being saved; returns its overrides with
  // the author pin added or left off.
  function saveAuthor(prefix, item, overrides) {
    const v = $("#" + prefix + "Author").value.trim();
    if (v) item.author = v; else delete item.author;
    return v && authorPinned[prefix] ? { ...(overrides || {}), author: true } : overrides;
  }
  function wireAuthorField(prefix) {
    const input = $("#" + prefix + "Author");
    input.oninput = () => { authorPinned[prefix] = !!input.value.trim(); };
  }

  function hasMediaSourceFor(category) {
    return !!((state.data.settings.mediaCategorySources || {})[category]);
  }

  // Strips a trailing "S1"/"Season 1"/"B1"/"Book 1" style marker some people
  // append to entry titles to tell apart e.g. individual seasons or books of
  // the same show/series — a media source's search has no idea what to do
  // with that suffix, so it's dropped before searching (the entry's own
  // title, and what gets saved, are never touched). The separator chars
  // share one repeatable class with the whitespace so a separator glued
  // directly onto the title (e.g. "Foo: Book 3") strips as cleanly as a
  // spaced one (e.g. "Foo - Book 3") — a version requiring whitespace
  // strictly before the separator left a dangling colon in the former case.
  const MEDIA_SEARCH_SUFFIX_RE = /[-–—:\s]+(?:season|s|book|b)\s*\.?\s*\d+\s*$/i;
  function stripMediaSearchSuffix(title) {
    const stripped = title.replace(MEDIA_SEARCH_SUFFIX_RE, "").trim();
    return stripped || title;
  }

  // What {mediaSource, mediaId} a picked search result should be stored as.
  // For most sources that's just the result as-is. The two "+ Steam +
  // GG.deals" combo sources are the exception: both want to land on a Steam
  // App ID where one exists, since that id — not either source's own — is
  // what drives the Steam store link and the GG.deals price lookup. Steam
  // has no search API of its own (CORS-blocked, see media.js), so each combo
  // asks its own source for the mapping:
  //   rawg-steam-gg        → RAWG's per-game store links, scanned for a Steam one
  //   steamgriddb-steam-gg → SGDB's external_platform_data for the game
  //   igdb-steam-gg        → IGDB's external ids (or its Steam store link)
  // Either can come back empty (plenty of games aren't on Steam), and then
  // the item falls back to that source's plain identity — without an App ID
  // a combo result is just a RAWG or a SteamGridDB match, and storing it
  // under the combo key would only give the rest of the app a mediaSource it
  // has no page URL for.
  // Also returns `release` — Steam's own release info for whatever App ID it
  // landed on, or null — and `summary`, the store blurb from the same
  // response (backlog items show it; the journal has no field for it). A game's date is the one field these sources are
  // worst at: RAWG dates by earliest platform (a console release years before
  // the PC one), SGDB by whatever its entry says, and neither will admit to a
  // vague "Q1 2026" the way Steam does. Callers that store release fields
  // (the backlog) merge it last so it wins; the journal ignores it, since a
  // timeline entry is dated by when *you* finished the thing.
  async function resolveMediaIdentity(r, keys) {
    const plain = { mediaSource: r.source || "", mediaId: r.id || "", release: null, summary: "" };
    if (!window.LifeLogMedia) return plain;
    const proxyUrl = window.LifeLogPlatform.steamProxy(state.data.settings.steam?.proxyUrl);
    const onSteam = async (appId) => {
      // One response, two answers: mergeRelease reads only the release keys
      // off it, the summary is pulled out separately.
      const details = await window.LifeLogMedia.fetchSteamDetails(appId, proxyUrl);
      return { mediaSource: "steam", mediaId: appId, release: details, summary: (details && details.summary) || "" };
    };
    if (r.source === "rawg-steam-gg") {
      const appId = await window.LifeLogMedia.fetchRawgSteamAppId(r.id, keys.rawg);
      return appId ? onSteam(appId) : { mediaSource: "rawg", mediaId: r.id || "", release: null, summary: "" };
    }
    if (r.source === "steamgriddb-steam-gg") {
      const appId = await window.LifeLogMedia.fetchSteamGridDbSteamAppId(r.id, keys.steamgriddb, proxyUrl);
      // The SGDB grid art already on the result is kept either way — it's the
      // reason to use this source at all, and it's stored on the item
      // independently of which id ends up identifying it.
      return appId ? onSteam(appId) : { mediaSource: "steamgriddb", mediaId: r.id || "", release: null, summary: "" };
    }
    if (r.source === "igdb-steam-gg") {
      const appId = await window.LifeLogMedia.fetchIgdbSteamAppId(r.id, keys, proxyUrl);
      return appId ? onSteam(appId) : { mediaSource: "igdb", mediaId: r.id || "", release: null, summary: "" };
    }
    return plain;
  }

  // A backlog pick's identity and its per-title details, asked for at once.
  // They used to run one after the other, because whether a SteamGridDB
  // cross-fill needs RAWG's blurb depends on whether the identity found
  // Steam's: a steamgriddb-steam-gg pick sat through SGDB, then Steam, then
  // RAWG, then RAWG again before the item filled in. Now the cross-fill goes
  // out alongside the identity without the blurb, and only that one request
  // waits, for the picks that turn out to need it.
  async function pickDetails(r, keys) {
    const sgdb = r.source === "steamgriddb" || r.source === "steamgriddb-steam-gg";
    const [resolved, details] = await Promise.all([
      resolveMediaIdentity(r, keys),
      window.LifeLogMedia.fetchDetails(r.id, r.source, keys, { title: r.title, wantSummary: !sgdb, proxyUrl: window.LifeLogPlatform.steamProxy(state.data.settings.steam?.proxyUrl) }),
    ]);
    if (sgdb && !resolved.summary && details.rawgId) {
      const blurb = await window.LifeLogMedia.fetchDetails(details.rawgId, "rawg", keys);
      return { resolved, details: { ...details, summary: blurb.summary || "" } };
    }
    return { resolved, details };
  }

  // Shared setup for both lookup paths below: which sources a category is
  // configured to use, and a search closure that first retries the title with
  // any trailing "(2019)"-style suffix stripped.
  // `author`, when the item has one, goes into the search for a book source
  // (the others ignore it); if that finds nothing the title alone is tried,
  // so a misspelt or differently written name can't hide the book.
  function mediaSearchFor(title, category, author) {
    const source = (state.data.settings.mediaCategorySources || {})[category];
    if (!source || !window.LifeLogMedia) return null;
    const fallbackSource = (state.data.settings.mediaCategoryFallbackSources || {})[category];
    const keys = state.data.settings.mediaKeys || DEFAULT_SETTINGS.mediaKeys;
    // SteamGridDB is the only source that needs the CORS proxy for its own
    // search (it's CORS-blocked direct); every other source ignores this arg.
    const proxyUrl = window.LifeLogPlatform.steamProxy(state.data.settings.steam?.proxyUrl);
    const stripped = stripMediaSearchSuffix(title);
    async function trySource(src) {
      if (!src) return [];
      if (author && BOOK_SOURCES.has(src)) {
        const results = await window.LifeLogMedia.search(stripped, src, keys, proxyUrl, author);
        if (results.length) return results;
      }
      if (stripped !== title) {
        const results = await window.LifeLogMedia.search(stripped, src, keys, proxyUrl);
        if (results.length) return results;
      }
      return window.LifeLogMedia.search(title, src, keys, proxyUrl);
    }
    // A fallback set to the same source as the primary is nothing to fall back
    // to — searching it again would just repeat the request.
    const hasFallback = !!fallbackSource && fallbackSource !== source;
    return { source, fallbackSource: hasFallback ? fallbackSource : "", trySource, stripped };
  }

  // The automatic lookup — bulk sync and the background checks — which has to
  // decide on its own, with nobody looking, which result to take.
  //
  // It used to ask the fallback source only when the primary returned
  // *nothing*, then hand back the list for the caller to take [0] of. Both
  // halves were wrong for the same reason: a search API always has an
  // opinion. Ask RAWG for "BioShock" and it answers "BioShock Infinite" —
  // which is not nothing, so the second source was never asked, and the
  // caller then took the wrong game.
  //
  // So: both sources are asked unless the first one returns an exact title
  // match, and the answer is a *match* or nothing at all. `closest` is only
  // for saying what it nearly picked; it is never used as the pick.
  async function fetchMediaMatch(title, category, author) {
    const search = mediaSearchFor(title, category, author);
    if (!search) return { match: null, closest: null, searched: [] };
    // Matching runs on the suffix-stripped title for the same reason the
    // search does: "BioShock (2007)" is asking about BioShock.
    const q = search.stripped;
    const seen = [];
    const searched = [search.source];
    try {
      const primary = await search.trySource(search.source);
      seen.push(...primary);
      let match = window.LifeLogMedia.pickMatch(primary, q);
      if (!match && search.fallbackSource) {
        searched.push(search.fallbackSource);
        const alt = await search.trySource(search.fallbackSource);
        seen.push(...alt);
        match = window.LifeLogMedia.pickMatch(alt, q);
      }
      return { match: match || null, closest: seen[0] || null, searched };
    } catch (e) {
      return { match: null, closest: seen[0] || null, searched };
    }
  }

  // The manual "🔄 Sync" button's lookup: both sources, so you can pick from
  // either in one list — but streamed rather than awaited together. The
  // primary's matches are handed over the moment they land and the fallback's
  // follow when its (often slower, rate-limited) request finishes, instead of
  // making every lookup as slow as the worse of the two APIs.
  //
  // handlers.onStart(sourceKeys) fires synchronously, before any request is
  // awaited, so the list can say what it's doing straight away.
  // handlers.onBatch(results, sourceKey) then fires once per source, in
  // whichever order they answer. Resolves with the total number of matches.
  async function streamMediaSuggestions(title, category, handlers, author) {
    const search = mediaSearchFor(title, category, author);
    if (!search) return 0;
    const sources = [search.source];
    if (search.fallbackSource) sources.push(search.fallbackSource);
    handlers.onStart(sources);
    // Both requests go out at once and each renders the moment it lands —
    // nothing is held back to preserve an order. The APIs vary wildly (Open
    // Library takes ~2.5s where most take ~250ms), so making the quicker one
    // wait its turn just meant staring at an empty list for no reason. Each
    // is caught on its own so one source failing can't take out the other.
    let total = 0;
    await Promise.all(sources.map((src) =>
      search.trySource(src)
        .catch(() => [])
        .then((results) => {
          total += results.length;
          handlers.onBatch(results, src);
        })
    ));
    return total;
  }

  // Fills a suggestion list from a streamed lookup. A "Searching …" line naming
  // every source still in flight goes up the instant the button is pressed — a
  // click with no visible response reads as slower than it is — and each
  // source's matches are appended as it answers. Rows are only ever appended
  // above that line, so nothing already on screen moves under the pointer.
  // opts.token: a search that started by itself as you typed. Its matches go
  // under what the list already shows (your own titles), it stops the moment
  // the title changes again, and finding nothing says nothing.
  async function renderStreamedSuggestions(list, title, category, onPick, btn, author, opts) {
    const token = (opts && opts.token) || String(++autoMediaSeq);
    const auto = !!(opts && opts.token);
    list.dataset.mediaTok = token;
    const live = () => list.dataset.mediaTok === token;
    if (!auto) list.innerHTML = "";
    let divided = !auto || !list.children.length;
    const waiting = new Set();
    let pendingRow = null;
    const syncPending = () => {
      if (pendingRow) { pendingRow.remove(); pendingRow = null; }
      if (waiting.size) {
        // Deduped: a primary and fallback can share a display name (TMDB
        // covers both movies and TV), and "Searching TMDB, TMDB…" reads as a bug.
        const names = [...new Set([...waiting].map((k) => MEDIA_SOURCE_LABELS[k] || k))].join(", ");
        pendingRow = el("div", "ac-pending", i18n.t("Searching {names}…", { names }));
        list.appendChild(pendingRow);
      }
      list.hidden = !list.children.length;
    };
    if (btn) btn.classList.add("busy");
    try {
      const total = await streamMediaSuggestions(title, category, {
        onStart: (sources) => {
          if (!live()) return;
          if (!divided) { list.appendChild(el("div", "ac-divider")); divided = true; }
          sources.forEach((s) => waiting.add(s)); syncPending();
        },
        onBatch: (results, sourceKey) => {
          if (!live()) return;
          if (pendingRow) { pendingRow.remove(); pendingRow = null; }
          results.forEach((r) => list.appendChild(makeMediaAcItem(r, () => onPick(r))));
          waiting.delete(sourceKey);
          syncPending();
        },
      }, author);
      if (auto) {
        if (live() && pendingRow) { pendingRow.remove(); pendingRow = null; list.hidden = !list.children.length; }
        return total;
      }
      if (!total) {
        list.hidden = true;
        const err = window.LifeLogMedia && window.LifeLogMedia.getLastError();
        toast(err ? i18n.t("No matches found — {why}", { why: err }) : i18n.t("No matches found"), !!err);
      }
      return total;
    } finally {
      if (btn) btn.classList.remove("busy");
    }
  }

  // Timeline and Backlog View → Covers and details. Off by default (Daniel,
  // 2026-12-15). On, a new
  // title's online matches come by themselves once you stop typing, under
  // your own titles, and Look up is hidden while adding. An item you open
  // keeps the button: matching an existing one is a choice, not a keystroke.
  const AUTO_MEDIA_MS = 700;
  let autoMediaSeq = 0;
  const autoMediaTimers = {};
  const autoMediaOn = () => state.visual.autoMediaSearch !== "button";
  function scheduleMediaSearch(prefix, locked, onPick) {
    const list = $("#" + prefix + "TitleSuggest");
    const token = String(++autoMediaSeq);
    list.dataset.mediaTok = token;
    clearTimeout(autoMediaTimers[prefix]);
    if (!autoMediaOn() || locked) return;
    const category = $("#" + prefix + "Category").value;
    if ((state.data.settings.mediaCategorySources || {})[category] === "steam" || !hasMediaSourceFor(category)) return;
    const title = $("#" + prefix + "Title").value.trim();
    if (title.length < 3) return;
    autoMediaTimers[prefix] = setTimeout(() => {
      if (list.dataset.mediaTok !== token) return;
      renderStreamedSuggestions(list, title, category, onPick, $("#" + prefix + "SyncBtn"), pinnedAuthor(prefix), { token });
    }, AUTO_MEDIA_MS);
  }

  function makeMediaAcItem(r, onPick) {
    const item = el("div", r.coverUrl ? "ac-item ac-media" : "ac-item");
    if (r.coverUrl) {
      const img = document.createElement("img");
      img.src = r.coverUrl; img.alt = ""; img.className = "ac-thumb";
      img.onerror = () => { img.style.display = "none"; };
      item.appendChild(img);
    }
    const info = el("div", "ac-info");
    info.appendChild(el("span", "ac-title", r.title));
    const meta = [];
    if (r.author) meta.push(r.author);
    // Hardcover's series, "Mistborn #2": which book of a series a match is.
    if (r.series) meta.push(r.series);
    if (r.year) meta.push(String(r.year));
    if (r.externalRating) meta.push("★ " + r.externalRating);
    if (meta.length) info.appendChild(el("span", "ac-meta", meta.join(" · ")));
    item.appendChild(info);
    // Which API this match came from, tagged on the right. The Sync button
    // lists a category's primary and fallback sources together, and picking
    // one silently decides the item's mediaSource — which drives its cover,
    // its store/source links, and (for Steam) its price — so the list has to
    // say which is which. Absent on the backlog/journal title suggestions,
    // whose entries carry no source.
    if (r.source) item.appendChild(el("span", "ac-source", MEDIA_SOURCE_LABELS[r.source] || r.source));
    // Something you already have (0.295.0): Open goes to its sheet instead
    // of starting a second copy, which picking the row still does.
    if (r.open) {
      const btn = el("button", "btn btn-sm ac-open", i18n.t("Open"));
      btn.type = "button";
      btn.title = i18n.t("Open the one you already have");
      btn.onclick = (ev) => { ev.stopPropagation(); r.open(); };
      item.appendChild(btn);
    }
    item.onclick = onPick;
    return item;
  }

  function showSyncStatus(prefix, source) {
    const statusDiv = $("#" + prefix + "SyncStatus");
    const statusText = $("#" + prefix + "SyncStatusText");
    if (!statusDiv) return;
    if (source) {
      statusText.textContent = i18n.t("Synced via {source}", { source: MEDIA_SOURCE_LABELS[source] || source });
      statusDiv.hidden = false;
    } else {
      statusDiv.hidden = true;
    }
  }

  function updateSyncBtnVisibility(prefix, category) {
    const isSteam = (state.data.settings.mediaCategorySources || {})[category] === "steam";
    const btn = $("#" + prefix + "SyncBtn");
    const adding = !$(prefix === "b" ? "#backlogId" : "#entryId").value;
    if (btn) btn.hidden = isSteam || !hasMediaSourceFor(category) || (adding && autoMediaOn());
    const authorWrap = $("#" + prefix + "AuthorWrap");
    if (authorWrap) authorWrap.hidden = !categoryShows(category).author;
    if (prefix === "f") $("#moveToProgressBtn").hidden = !categoryShows(category).inProgress;
    // The App ID field used to exist only for a Steam-sourced category, which
    // left every other one with no way to name a Steam app by hand — no store
    // link and no GG.deals price for anything a search couldn't map to one.
    // It's always available now; what changes is where it sits. A Steam
    // category identifies its items by App ID and nothing else, so there it
    // stays in the form proper; anywhere else it's a manual override and
    // belongs in Advanced, beside the pins that protect your own values from
    // it.
    const steamField = $("#" + prefix + "SteamField");
    if (!steamField) return;
    const slot = $("#" + prefix + (isSteam ? "SteamTop" : "SteamAdv"));
    if (slot && steamField.parentNode !== slot) slot.appendChild(steamField);
    // Only for games (Dec 2026): a category whose source finds games, or an
    // item that's already a Steam app, so an ID set by hand still shows.
    const source = (state.data.settings.mediaCategorySources || {})[category] || "";
    const media = $("#" + prefix + "MediaSource");
    steamField.hidden = !(GAME_SOURCE_RE.test(source) || (media && media.value === "steam"));
  }
  const GAME_SOURCE_RE = /^(steam|rawg|igdb|steamgriddb)(-steam-gg)?$/;

  // An entry has no release date of its own — it's dated by when you
  // finished the thing, which you set by hand and no sync ever touches — so
  // only the two fields a sync does rewrite are pinnable here. Same shape
  // as the backlog's spec; see app.js for what pull/push are for.
  const OVERRIDE_KEYS = ["cover", "length", "author"];
  const OVERRIDE_FIELDS = [
    {
      key: "cover", check: "#fOvrCover", inputs: ["#fOvrCoverUrl"],
      pull() { $("#fOvrCoverUrl").value = $("#fCoverUrl").value; },
      push() { $("#fCoverUrl").value = $("#fOvrCoverUrl").value.trim(); },
    },
    {
      key: "length", check: "#fOvrLength", inputs: ["#fOvrLengthValue"],
      pull() { $("#fOvrLengthValue").value = $("#fLength").value; },
      push() { $("#fLength").value = $("#fOvrLengthValue").value.trim(); },
    },
  ];

  function isPinned(key) {
    const box = $("#fOvr" + key.charAt(0).toUpperCase() + key.slice(1));
    return !!(box && box.checked);
  }

  // `rating`, the source's own score (0.282.2), is left as it is when it's
  // not passed, so a repaint keeps it.
  function setEntryCover(coverUrl, mediaId, mediaSource, length, genres, rating) {
    // A pinned field ignores whatever is being set here — this is the one
    // place every sync path in this module funnels its results through.
    if (!isPinned("cover")) $("#fCoverUrl").value = coverUrl || "";
    $("#fMediaId").value = mediaId || "";
    $("#fMediaSource").value = mediaSource || "";
    if (!isPinned("length")) $("#fLength").value = length || "";
    $("#fGenres").value = (genres || []).join("|");
    if (rating !== undefined) $("#fExternalRating").value = rating || "";
    const coverDiv = $("#entryCover");
    const coverImg = $("#entryCoverImg");
    const shownCover = $("#fCoverUrl").value;
    const shownLength = $("#fLength").value;
    refreshOverrideFields(OVERRIDE_FIELDS);
    // The length line and the store links describe the entry, not its
    // artwork, so they move to a plain row under the title when there's no
    // cover to sit under — including when the cover URL is a dead image and
    // the block below hides itself.
    const paint = (hasCover) => {
      const coverMeta = $("#entryCoverMeta"), rowMeta = $("#entryMetaRow");
      coverMeta.innerHTML = ""; rowMeta.innerHTML = "";
      const meta = hasCover ? coverMeta : rowMeta;
      // How Long to Beat's times and the review scores (0.282.0); a fresh
      // answer sets the length and, for an entry already saved, lands on it
      // straight away rather than waiting for Save.
      const timesShown = paintGameInfo("f", "entry", hasCover, meta, mediaSource, mediaId, (fresh) => {
        if (fresh.hltb && fresh.hltb.story && !isPinned("length")) $("#fLength").value = window.LifeLogMedia.gameHours(fresh.hltb.story);
        const stored = $("#entryId").value && state.data.entries.find((e) => e.id === $("#entryId").value);
        if (stored && stored.mediaSource === mediaSource && stored.mediaId === mediaId && window.LifeLogSync.applyGameTimes(stored, fresh)) { render(); persist(); }
        setEntryCover($("#fCoverUrl").value, mediaId, mediaSource, $("#fLength").value, ($("#fGenres").value || "").split("|").filter(Boolean));
      }, { length: shownLength, rating: $("#fExternalRating").value });
      if (shownLength && !timesShown) meta.prepend(el("span", "bl-meta", shownLength));
      renderMediaLinks($("#entryCoverLinks"), $("#entryLinks"), hasCover, mediaSource, mediaId);
    };
    setSheetCover(coverDiv, coverImg, shownCover, $("#fCategory"), !!mediaSource, paint);
    showSyncStatus("f", mediaSource);
  }

  function renderTitleSuggestions() {
    const list = $("#fTitleSuggest");
    const query = $("#fTitle").value;
    const isAdding = !$("#entryId").value;

    // If user is typing new content (not just after a local-match pick), clear cover —
    // unless it's a manually-entered Steam App ID, which isn't derived from the title.
    // Only while adding, and only if the link isn't locked by an explicit sync:
    // renaming an already-synced entry shouldn't silently drop its media link —
    // that takes an explicit "✕ Unsync" now, whether adding or editing.
    if (isAdding && !entrySyncLocked && query !== lastSyncedEntryTitle && $("#fCoverUrl").value && $("#fMediaSource").value !== "steam") {
      setEntryCover("", "", "", "", [], "");
      clearSyncedAuthor("f");
    }

    const localMatches = titleSuggestions(query, $("#entryId").value || null);
    const backlogMatches = isAdding ? backlogSuggestions(query) : [];
    list.innerHTML = "";

    localMatches.forEach((m) => {
      const item = makeMediaAcItem(
        { title: m.title, coverUrl: m.coverUrl, year: null, externalRating: null, open: () => openExisting("entry", m.id) },
        () => {
          lastSyncedEntryTitle = m.title;
          entrySyncLocked = true;
          $("#fTitle").value = m.title;
          if (state.data.categories.some((c) => c.name === m.category)) $("#fCategory").value = m.category;
          setEntryCover(m.coverUrl, m.mediaId, m.mediaSource, m.length || "", m.genres || [], m.externalRating || "");
          fillAuthor("f", m.author);
          updateSyncBtnVisibility("f", $("#fCategory").value);
          list.hidden = true;
        }
      );
      // Replace the generated ac-meta with the reentry-style meta
      const info = item.querySelector(".ac-info");
      const existing = info.querySelector(".ac-meta");
      if (existing) existing.remove();
      info.appendChild(el("span", "ac-meta", i18n.t("×{n} · last {month} {year}", { n: m.count, month: MONTHS_SHORT[m.month], year: String(m.year) })));
      list.appendChild(item);
    });

    if (localMatches.length && backlogMatches.length) list.appendChild(el("div", "ac-divider"));

    backlogMatches.forEach((b) => {
      const item = makeMediaAcItem(
        { title: b.title, coverUrl: b.coverUrl || "", year: null, externalRating: null, open: () => openExisting("backlog", b.id) },
        () => {
          lastSyncedEntryTitle = b.title;
          entrySyncLocked = true;
          $("#fTitle").value = b.title;
          if (state.data.categories.some((c) => c.name === b.category)) $("#fCategory").value = b.category;
          setEntryCover(b.coverUrl || "", b.mediaId || "", b.mediaSource || "", b.length || "", b.genres || [], b.externalRating || "");
          fillAuthor("f", b.author);
          updateSyncBtnVisibility("f", $("#fCategory").value);
          $("#entryFromBacklog").value = b.id;
          updateBacklogLinkBanner();
          list.hidden = true;
        }
      );
      const info = item.querySelector(".ac-info");
      const existing = info.querySelector(".ac-meta");
      if (existing) existing.remove();
      info.appendChild(el("span", "ac-meta")).appendChild(window.LifeLogIcons.labelled("clipboard-list", i18n.t("In backlog · {category}", { category: b.category })));
      list.appendChild(item);
    });

    list.hidden = !localMatches.length && !backlogMatches.length;

    // Exact typed match against the backlog auto-links it, without a click —
    // but only ever sets the link, never clears one already set (e.g. from
    // the ✓ Done button), so a later edit to the title can't silently undo it.
    if (isAdding && !$("#entryFromBacklog").value) {
      const q = query.trim().toLowerCase();
      if (q) {
        const exact = state.data.backlog.find((b) => b.title.trim().toLowerCase() === q);
        if (exact) $("#entryFromBacklog").value = exact.id;
      }
    }

    updateBacklogLinkBanner();
  }

  // Shows/hides the "will be removed from backlog on save" banner based on
  // #entryFromBacklog, however it got set (✓ Done button, suggestion click,
  // or exact-typed-title auto-link) — and wires the opt-out unlink button.
  function updateBacklogLinkBanner() {
    const id = $("#entryFromBacklog").value;
    const linked = id && state.data.backlog.some((b) => b.id === id);
    $("#fBacklogLinkStatus").hidden = !linked;
  }

  async function syncEntryTitle() {
    const title = $("#fTitle").value.trim();
    const category = $("#fCategory").value;
    if (!title) return;
    await renderStreamedSuggestions($("#fTitleSuggest"), title, category, pickEntryMatch, $("#fSyncBtn"), pinnedAuthor("f"));
  }
  async function pickEntryMatch(r) {
    const list = $("#fTitleSuggest");
    const keys = state.data.settings.mediaKeys || DEFAULT_SETTINGS.mediaKeys;
    {
      // Picking a match adopts that media's title, and locks the link so a
      // later title edit won't drop it (only "✕ Unsync" does).
      $("#fTitle").value = r.title;
      fillAuthor("f", r.author);
      lastSyncedEntryTitle = r.title;
      entrySyncLocked = true;
      list.hidden = true;
      const btn = $("#fSyncBtn");
      btn.classList.add("busy");
      try {
        const [extras, { mediaId, mediaSource }] = await Promise.all([
          window.LifeLogMedia.fetchEntryExtras(r.id, r.source, keys, r.title, window.LifeLogPlatform.steamProxy(state.data.settings.steam?.proxyUrl)),
          resolveMediaIdentity(r, keys),
        ]);
        setEntryCover(r.coverUrl, mediaId, mediaSource, extras.length || r.length || "",
          extras.genres.length ? extras.genres : (r.genres || []), r.externalRating || "");
      } finally { btn.classList.remove("busy"); }
    }
  }
  const scheduleEntrySearch = () => scheduleMediaSearch("f", entrySyncLocked, pickEntryMatch);

  function unsyncEntry() {
    setEntryCover("", "", "", "", [], "");
    clearSyncedAuthor("f");
    $("#fSteamAppId").value = "";
    entrySyncLocked = false;
    $("#fTitleSuggest").hidden = true;
    scheduleEntrySearch();
  }

  async function saveEntryFromForm(ev) {
    ev.preventDefault();
    // Ticked overrides land in the hidden fields first, so everything below
    // reads one set of values (see saveBacklogFromForm for the same move).
    pushOverrideValues(OVERRIDE_FIELDS);
    let overrides = readOverrideChecks(OVERRIDE_FIELDS);
    const id = $("#entryId").value;
    const fromBacklogId = $("#entryFromBacklog").value;
    const backlogItem = fromBacklogId ? state.data.backlog.find((b) => b.id === fromBacklogId) : null;
    const title = $("#fTitle").value.trim();
    const category = $("#fCategory").value;
    const done = readDateField($("#fDate"));
    if (!done) return;
    const { year, month, day } = done;
    // Optional multi-month span. Only an actually-earlier start counts; a start
    // at or after the anchor month is a single-month entry, so we store nothing
    // (and clear any prior span when editing). The start's day is `startedAt`,
    // kept when it's a real day no later than the finish.
    const start = readDateField($("#fStartDate"));
    const startMonth = start ? start.month : null, startYear = start ? start.year : null;
    const isSpan = !!(startMonth && (startYear * 12 + startMonth) < (year * 12 + month));
    const startedOn = start && start.day && start.value <= done.value ? start.value : "";
    const rating = parseInt($("#fRating").dataset.value, 10) || 0;
    const notes = $("#fNotes").value.trim();
    const coverUrl = $("#fCoverUrl").value;
    const mediaId = $("#fMediaId").value;
    const mediaSource = $("#fMediaSource").value;
    const length = $("#fLength").value;
    const genresStr = $("#fGenres").value;
    const genres = genresStr ? genresStr.split("|") : [];
    if (!title) return;
    if (id) {
      const e = state.data.entries.find((x) => x.id === id);
      Object.assign(e, { title, category, year, month, date: `${year}-${String(month).padStart(2, "0")}` });
      if (day) e.day = day; else delete e.day;
      if (isSpan) { e.startMonth = startMonth; e.startYear = startYear; } else { delete e.startMonth; delete e.startYear; }
      if (startedOn) e.startedAt = startedOn; else if (!start || start.day) delete e.startedAt;
      if (rating) e.rating = rating; else delete e.rating;
      if (notes) e.notes = notes; else delete e.notes;
      if (coverUrl) e.coverUrl = coverUrl; else delete e.coverUrl;
      if (mediaId) e.mediaId = mediaId; else delete e.mediaId;
      if (mediaSource) e.mediaSource = mediaSource; else delete e.mediaSource;
      if (length) e.length = length; else delete e.length;
      if ($("#fExternalRating").value) e.externalRating = $("#fExternalRating").value; else delete e.externalRating;
      saveGameInfo("f", e);
      if (genres.length) e.genres = genres; else delete e.genres;
      overrides = saveAuthor("f", e, overrides);
      if (overrides) e.overrides = overrides; else delete e.overrides;
      if (backlogItem) e.backlogAddedAt = backlogItem.createdAt || null;
    } else {
      const newEntry = {
        id: uid(), title, category, year, month,
        date: `${year}-${String(month).padStart(2, "0")}`,
        createdAt: new Date().toISOString(),
      };
      if (day) newEntry.day = day;
      if (isSpan) { newEntry.startMonth = startMonth; newEntry.startYear = startYear; }
      if (rating) newEntry.rating = rating;
      if (notes) newEntry.notes = notes;
      if (coverUrl) newEntry.coverUrl = coverUrl;
      if (mediaId) newEntry.mediaId = mediaId;
      if (mediaSource) newEntry.mediaSource = mediaSource;
      if (length) newEntry.length = length;
      if ($("#fExternalRating").value) newEntry.externalRating = $("#fExternalRating").value;
      saveGameInfo("f", newEntry);
      if (genres.length) newEntry.genres = genres;
      overrides = saveAuthor("f", newEntry, overrides);
      if (overrides) newEntry.overrides = overrides;
      if (backlogItem) newEntry.backlogAddedAt = backlogItem.createdAt || null;
      // The day it started (from In progress, or picked), kept: the months
      // above are all a span records.
      if (startedOn) newEntry.startedAt = startedOn;
      state.data.entries.push(newEntry);
    }
    if (fromBacklogId) state.data.backlog = state.data.backlog.filter((b) => b.id !== fromBacklogId);
    closeEntryModal();
    buildYearFilter();
    render();
    await persist();
    if (window.LifeLogSync) window.LifeLogSync.aniListChanged({ mediaSource });
    toast(id ? i18n.t("Entry updated") : (fromBacklogId ? i18n.t("Moved to log") : i18n.t("Entry added")));
    // A new synced entry is something finished: the sequel offer (0.275.0)
    // rides in a second toast under this one, once its lookup lands. An
    // edit is not a finish, so it asks nothing.
    if (!id && mediaId && mediaSource && window.LifeLogBacklog) {
      window.LifeLogBacklog.offerNextInSeries(state.data.entries[state.data.entries.length - 1]);
    }
  }

  async function deleteCurrentEntry() {
    const id = $("#entryId").value;
    if (!id) return;
    if (!confirm(i18n.t("Delete this entry?"))) return;
    if (window.LifeLogSync) window.LifeLogSync.aniListRemoved(state.data.entries.find((x) => x.id === id));
    state.data.entries = state.data.entries.filter((x) => x.id !== id);
    closeEntryModal();
    buildYearFilter();
    render();
    await persist();
    toast(i18n.t("Entry deleted"));
  }

  // `started` (0.220.0) sends it to In progress instead: for something
  // logged before it was actually finished. It keeps the day it was started
  // if it came from In progress in the first place, or starts today.
  // From the sheet, or a row's right-click menu with its id.
  async function moveEntryToBacklog(started, entryId) {
    const id = entryId || $("#entryId").value;
    if (!id) return;
    const entry = state.data.entries.find((e) => e.id === id);
    if (!entry) return;
    if (!confirm(started ? i18n.t("Move this entry back to In progress?") : i18n.t("Move this entry to your backlog?"))) return;
    const item = { id: uid(), title: entry.title, category: entry.category, createdAt: new Date().toISOString() };
    if (entry.notes) item.notes = entry.notes;
    if (entry.coverUrl) item.coverUrl = entry.coverUrl;
    if (entry.mediaId) item.mediaId = entry.mediaId;
    if (entry.mediaSource) item.mediaSource = entry.mediaSource;
    if (entry.length) item.length = entry.length;
    if (entry.hltb) item.hltb = { ...entry.hltb };
    if (entry.externalRating) item.externalRating = entry.externalRating;
    if (entry.reviews) item.reviews = JSON.parse(JSON.stringify(entry.reviews));
    if (entry.genres && entry.genres.length) item.genres = entry.genres.slice();
    if (entry.author) item.author = entry.author;
    if (isOverridden(entry, "author")) item.overrides = { author: true };
    if (started) {
      const d = new Date(), pad = (n) => String(n).padStart(2, "0");
      item.startedAt = /^\d{4}-\d{2}-\d{2}$/.test(entry.startedAt || "") ? entry.startedAt
        : d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate());
    }
    state.data.backlog.push(item);
    state.data.entries = state.data.entries.filter((e) => e.id !== id);
    closeEntryModal();
    buildYearFilter();
    render();
    await persist();
    if (window.LifeLogSync) window.LifeLogSync.aniListChanged(item);
    toast(started ? i18n.t("Back in progress — it's at the top of your Timeline") : i18n.t("Moved to backlog"));
  }

  // ---------- achievements ----------
  function openAchModal(ach) {
    const editing = !!ach;
    $("#achModalTitle").textContent = editing ? i18n.t("Edit achievement") : i18n.t("Add achievement");
    $("#achOrig").value = editing ? `${ach.year}|${ach.index}` : "";
    $("#aText").value = editing ? ach.text : "";
    $("#aYear").value = editing ? ach.year : new Date().getFullYear();
    $("#deleteAchBtn").hidden = !editing;
    const added = $("#achAddedLine");
    if (editing && ach.createdAt) {
      added.textContent = i18n.t("Added {date}", { date: Dates().day(ach.createdAt) });
      added.hidden = false;
    } else added.hidden = true;
    $("#aNotes").value = editing ? (ach.notes || "") : "";
    $("#achModal").hidden = false;
  }
  function closeAchModal() { $("#achModal").hidden = true; }

  async function saveAchFromForm(ev) {
    ev.preventDefault();
    const text = $("#aText").value.trim();
    const year = parseInt($("#aYear").value, 10);
    const notes = $("#aNotes").value.trim();
    if (!text || !year) return;
    const accs = state.data.accomplishments;
    const orig = $("#achOrig").value;
    let createdAt = new Date().toISOString();
    let id = uid();
    if (orig) { // editing: preserve original date + identity, then remove the original
      const [oy, oi] = orig.split("|");
      if (accs[oy] && accs[oy][+oi]) {
        createdAt = accs[oy][+oi].createdAt; // may be null (imported)
        id = accs[oy][+oi].id || uid();
      }
      if (accs[oy]) { accs[oy].splice(+oi, 1); if (!accs[oy].length) delete accs[oy]; }
    }
    // updatedAt isn't set here — persist() stamps it automatically for any
    // item that changed since the last save (see stampChangedItems).
    const ach = { id, text, createdAt };
    if (notes) ach.notes = notes;
    (accs[year] = accs[year] || []).push(ach);
    closeAchModal();
    render();
    await persist();
    toast(orig ? i18n.t("Achievement updated") : i18n.t("Achievement added"));
  }

  async function deleteCurrentAch() {
    const orig = $("#achOrig").value;
    if (!orig) return;
    if (!confirm(i18n.t("Delete this achievement?"))) return;
    const [oy, oi] = orig.split("|");
    const accs = state.data.accomplishments;
    if (accs[oy]) { accs[oy].splice(+oi, 1); if (!accs[oy].length) delete accs[oy]; }
    closeAchModal();
    render();
    await persist();
    toast(i18n.t("Achievement deleted"));
  }

  // ---------- categories management ----------
  // Whether the sheet's Author box still follows the source picker: true
  // until you tick or untick it yourself (see categoryShows).
  let catAuthorAuto = true, catProgressAuto = true;
  function openCategoryModal(cat) {
    const editing = !!cat;
    $("#catModalTitle").textContent = editing ? i18n.t("Edit category") : i18n.t("Add category");
    $("#catOrigName").value = editing ? cat.name : "";
    $("#cName").value = editing ? cat.name : "";
    $("#cColor").value = editing ? cat.color : "#3bb2e2";
    const source = $("#cSource");
    source.replaceChildren(...MEDIA_SOURCE_OPTIONS.map((o) => { const opt = el("option", null, o.label); opt.value = o.value; return opt; }));
    source.value = (editing && (state.data.settings.mediaCategorySources || {})[cat.name]) || "";
    const shows = editing ? categoryShows(cat.name) : { inProgress: true, bought: true, author: false, progress: false };
    $("#cShowInProgress").checked = shows.inProgress;
    $("#cShowBought").checked = shows.bought;
    $("#cShowAuthor").checked = shows.author;
    catAuthorAuto = !editing || typeof cat.showAuthor !== "boolean";
    $("#cShowProgress").checked = shows.progress;
    catProgressAuto = !editing || typeof cat.showProgress !== "boolean";
    const uses = $("#cUses");
    if (editing) {
      const entryCount = countBy(state.data.entries, (e) => e.category)[cat.name] || 0;
      const backlogCount = countBy(state.data.backlog, (b) => b.category)[cat.name] || 0;
      const n = entryCount + backlogCount;
      uses.textContent = i18n.tn(n, "{n} item uses this", "{n} items use this");
      uses.hidden = false;
    } else uses.hidden = true;
    $("#deleteCatBtn").hidden = !editing;
    $("#mergeCatBtn").hidden = !editing || state.data.categories.length < 2;
    $("#catModal").hidden = false;
  }
  function closeCategoryModal() { $("#catModal").hidden = true; }
  function cancelCategoryModal() { closeCategoryModal(); resolvePendingCatSelect(); }

  async function saveCategoryFromForm(ev) {
    ev.preventDefault();
    const orig = $("#catOrigName").value;
    const newName = $("#cName").value.trim();
    const color = $("#cColor").value;
    if (!newName) return;
    const source = $("#cSource").value;
    // Stored only where it differs from the default (see categoryShows).
    const applyShows = (c) => {
      if ($("#cShowInProgress").checked) delete c.showInProgress; else c.showInProgress = false;
      if ($("#cShowBought").checked) delete c.showBought; else c.showBought = false;
      if (catAuthorAuto) delete c.showAuthor; else c.showAuthor = $("#cShowAuthor").checked;
      if (catProgressAuto) delete c.showProgress; else c.showProgress = $("#cShowProgress").checked;
    };
    const setSource = (name) => {
      const sources = state.data.settings.mediaCategorySources || (state.data.settings.mediaCategorySources = {});
      if (source || sources[name]) sources[name] = source;
    };

    if (!orig) { // adding a new category
      if (state.data.categories.some((c) => c.name === newName)) {
        toast(i18n.t("That category already exists"), true);
        return;
      }
      const now = new Date().toISOString();
      // updatedAt as well as createdAt: this collection syncs, and merge.js
      // has nothing to tie-break on without it (see sanitizeCategory).
      const added = { id: newName.toLowerCase().replace(/[^a-z0-9]+/g, "-"), name: newName, color, createdAt: now, updatedAt: now };
      applyShows(added);
      state.data.categories.push(added);
      setSource(newName);
      closeCategoryModal();
      rebuildColorMap(); buildCatFilter(); render();
      await persist();
      toast(i18n.t("Category added"));
      resolvePendingCatSelect(newName);
      return;
    }

    const cat = state.data.categories.find((c) => c.name === orig);
    if (!cat) return;
    if (newName !== cat.name && state.data.categories.some((c) => c !== cat && c.name === newName)) {
      toast(i18n.t("A category with that name already exists"), true);
      return;
    }
    cat.color = color;
    if (newName !== cat.name) {
      // id stays put across a rename (it's the merge/sync identity for this
      // category) — only the display name and the cascade below change.
      // (updatedAt on cat/entries/backlog isn't set here — persist() stamps
      // it automatically for anything that changed since the last save.)
      const old = cat.name;
      cat.name = newName;
      renameCategory(state.data, old, newName);
      moveCategorySources(state.data, old, newName);
      if (state.activeCats.has(old)) { state.activeCats.delete(old); state.activeCats.add(newName); }
    }
    applyShows(cat);
    setSource(newName);
    closeCategoryModal();
    rebuildColorMap(); buildCatFilter(); render();
    await persist();
    toast(i18n.t("Category saved"));
  }

  // The timeline and the backlog name their category; a rename moves both.
  function renameCategory(data, from, to) {
    for (const x of [...(data.entries || []), ...(data.backlog || [])]) if (x.category === from) x.category = to;
  }

  // The lookup sources are keyed by the category's name, so a rename moves
  // them too. Returns the settings keys it changed (the bridge's undo needs them).
  // So are the categories each connection imports into: a Steam wishlist
  // still set to "Games" after Games became "Game" made a second Games
  // category on its next sync and filled it with games you already had.
  const CONNECTION_CATEGORIES = {
    steam: ["wishlistCategory"], anilist: ["animeCategory", "mangaCategory"],
    stremio: ["movieCategory", "showCategory"], hardcover: ["category"],
  };
  // `keepTarget`: a merge, where the category taken into already has its
  // own lookup source, which stays.
  function moveCategorySources(data, from, to, keepTarget) {
    const moved = [];
    for (const key of ["mediaCategorySources", "mediaCategoryFallbackSources"]) {
      const map = data.settings && data.settings[key];
      if (map && from in map) {
        if (!(keepTarget && map[to])) map[to] = map[from];
        delete map[from];
        moved.push(key);
      }
    }
    for (const [key, fields] of Object.entries(CONNECTION_CATEGORIES)) {
      const cfg = data.settings && data.settings[key];
      if (!cfg) continue;
      let hit = false;
      for (const f of fields) if (cfg[f] === from) { cfg[f] = to; hit = true; }
      if (hit) moved.push(key);
    }
    return moved;
  }

  // ---------- merging one category into another (Dec 2026) ----------
  // A Steam sync once made "Games" beside "Game"; merging is how the two
  // become one again. Its items move into the other category. One that's
  // already there under the same title (loosely, as imports match: media.js
  // titleKey) is a duplicate, and the merge either combines the two (the one
  // already there stays and takes whatever it was missing from the other,
  // which goes) or keeps both.
  const looseTitle = (t) => {
    const M = typeof window === "object" && window.LifeLogMedia;
    return (M && M.titleKey && M.titleKey(t)) || String(t || "").trim().toLowerCase();
  };
  const backlogMatchKey = (b) => looseTitle(b.title);
  const entryMatchKey = (e) => looseTitle(e.title) + "|" + (+e.year || 0) + "|" + (+e.month || 0);
  function categoryMergePlan(data, from, to) {
    const index = (list, key) => {
      const m = new Map();
      for (const x of list || []) if (x.category === to && !m.has(key(x))) m.set(key(x), x);
      return m;
    };
    const backlogThere = index(data.backlog, backlogMatchKey), entriesThere = index(data.entries, entryMatchKey);
    const moving = [], dups = [];
    for (const [kind, list, there, key] of [["backlog", data.backlog, backlogThere, backlogMatchKey], ["entry", data.entries, entriesThere, entryMatchKey]]) {
      for (const x of list || []) {
        if (x.category !== from) continue;
        moving.push(x);
        const into = there.get(key(x));
        if (into) dups.push({ kind, item: x, into });
      }
    }
    return { moving, dups };
  }
  const MERGE_KEEPS = new Set(["id", "category", "createdAt", "updatedAt"]);
  const emptyValue = (v) => v == null || v === "" || (Array.isArray(v) && !v.length)
    || (typeof v === "object" && !Array.isArray(v) && !Object.keys(v).length);
  // What `from` has that `into` lacks, copied over; returns the keys.
  function fillMissing(into, from) {
    const filled = [];
    for (const k of Object.keys(from)) {
      if (MERGE_KEEPS.has(k) || emptyValue(from[k]) || !emptyValue(into[k])) continue;
      into[k] = JSON.parse(JSON.stringify(from[k]));
      filled.push(k);
    }
    return filled;
  }
  // Does the merge on `data`. Returns what it did, ids included, so the
  // bridge can say what it touched.
  function mergeCategory(data, from, to, combine) {
    if (!from || !to || from === to) return null;
    const { moving, dups } = categoryMergePlan(data, from, to);
    const removed = { backlog: new Set(), entry: new Set() };
    const filled = [];
    if (combine) {
      for (const d of dups) {
        if (fillMissing(d.into, d.item).length) filled.push([d.kind, d.into.id]);
        removed[d.kind].add(d.item.id);
      }
      data.backlog = (data.backlog || []).filter((b) => !removed.backlog.has(b.id));
      data.entries = (data.entries || []).filter((e) => !removed.entry.has(e.id));
    }
    renameCategory(data, from, to);
    const settings = moveCategorySources(data, from, to, true);
    const cat = (data.categories || []).find((c) => c.name === from);
    data.categories = (data.categories || []).filter((c) => c.name !== from);
    return {
      category: cat || null,
      moved: moving.filter((x) => !removed.backlog.has(x.id) && !removed.entry.has(x.id)).map((x) => [data.backlog.includes(x) ? "backlog" : "entries", x.id]),
      removed: [...[...removed.backlog].map((id) => ["backlog", id]), ...[...removed.entry].map((id) => ["entries", id])],
      filled: filled.map(([k, id]) => [k === "entry" ? "entries" : "backlog", id]),
      dups: dups.length, settings,
    };
  }

  // The sheet: pick where it goes, see what's already there, choose.
  function openCategoryMerge() {
    const from = $("#catOrigName").value;
    const others = state.data.categories.filter((c) => c.name !== from);
    if (!from || !others.length) return;
    const sel = $("#catMergeTarget");
    sel.replaceChildren(...others.map((c) => { const o = el("option", null, c.name); o.value = c.name; return o; }));
    // A near-namesake ("Games" for "Game") is the likely target.
    const near = others.find((c) => looseTitle(c.name).replace(/s(\|\d+)$/, "$1") === looseTitle(from).replace(/s(\|\d+)$/, "$1"));
    sel.value = (near || others[0]).name;
    $("#catMergeTitle").textContent = i18n.t("Merge “{category}” into…", { category: from });
    setMergeChoice(true);
    renderCategoryMerge();
    closeCategoryModal();
    $("#catMergeModal").hidden = false;
  }
  function renderCategoryMerge() {
    const from = $("#catOrigName").value, to = $("#catMergeTarget").value;
    const { moving, dups } = categoryMergePlan(state.data, from, to);
    $("#catMergeSummary").textContent = moving.length
      ? i18n.tn(moving.length, "{n} item moves to “{category}”, and “{from}” goes", "{n} items move to “{category}”, and “{from}” goes", { category: to, from })
      : i18n.t("Nothing is filed under “{from}” — it just goes", { from });
    const box = $("#catMergeDups");
    box.hidden = !dups.length;
    if (!dups.length) return;
    $("#catMergeDupsText").textContent = i18n.tn(dups.length, "{n} of them is already in “{category}”:", "{n} of them are already in “{category}”:", { category: to });
    const list = $("#catMergeDupsList");
    const SHOWN = 6;
    list.replaceChildren(...dups.slice(0, SHOWN).map((d) => el("li", null, d.item.title)));
    if (dups.length > SHOWN) list.appendChild(el("li", "muted", i18n.t("and {n} more", { n: dups.length - SHOWN })));
  }
  function setMergeChoice(combine) {
    for (const [id, on] of [["#catMergeCombine", combine], ["#catMergeKeepBoth", !combine]]) {
      $(id).classList.toggle("active", on);
      $(id).setAttribute("aria-pressed", String(on));
    }
    $("#catMergeChoiceHint").textContent = combine
      ? i18n.t("The one already there stays and takes whatever it was missing from the other, which goes")
      : i18n.t("Both stay, side by side");
  }
  function closeCategoryMerge() { $("#catMergeModal").hidden = true; }
  async function confirmCategoryMerge() {
    const from = $("#catOrigName").value, to = $("#catMergeTarget").value;
    const combine = $("#catMergeCombine").classList.contains("active");
    const before = JSON.stringify({ categories: state.data.categories, entries: state.data.entries, backlog: state.data.backlog, settings: state.data.settings });
    const done = mergeCategory(state.data, from, to, combine);
    if (!done) return;
    if (state.activeCats.has(from)) { state.activeCats.delete(from); state.activeCats.add(to); }
    closeCategoryMerge();
    rebuildColorMap(); buildCatFilter(); render();
    await persist();
    const n = done.moved.length + done.removed.length;
    const msg = done.removed.length
      ? i18n.tn(done.removed.length, "Merged into “{category}” — {n} duplicate combined", "Merged into “{category}” — {n} duplicates combined", { category: to })
      : i18n.tn(n, "Merged into “{category}” — {n} item moved", "Merged into “{category}” — {n} items moved", { category: to });
    toast(msg, false, { label: i18n.t("Undo"), onClick: async () => {
      Object.assign(state.data, JSON.parse(before));
      rebuildColorMap(); buildCatFilter(); render();
      await persist();
    } });
  }

  function deleteCurrentCategory() {
    const cat = state.data.categories.find((c) => c.name === $("#catOrigName").value);
    if (!cat) return;
    closeCategoryModal();
    deleteCategory(cat); // handles confirm, reassign-to-Other, persist & render
  }

  async function deleteCategory(cat) {
    const counts = countBy(state.data.entries, (e) => e.category);
    const backlogCounts = countBy(state.data.backlog, (b) => b.category);
    const n = (counts[cat.name] || 0) + (backlogCounts[cat.name] || 0);
    if (n > 0) {
      if (cat.name === "Other") {
        toast(i18n.t("Can't delete “Other” while it's in use"), true);
        return;
      }
      if (!confirm(i18n.tn(n, "“{category}” is used by {n} item. Move them to “Other” and delete?", "“{category}” is used by {n} items. Move them to “Other” and delete?", { category: cat.name }))) return;
      let other = state.data.categories.find((c) => c.name === "Other");
      if (!other) {
        other = { id: "other", name: "Other", color: "#7a8a99", updatedAt: new Date().toISOString() };
        state.data.categories.push(other);
      }
      renameCategory(state.data, cat.name, "Other");
    } else {
      if (!confirm(i18n.t("Delete category “{category}”?", { category: cat.name }))) return;
    }
    state.data.categories = state.data.categories.filter((c) => c !== cat);
    state.activeCats.delete(cat.name);
    rebuildColorMap();
    buildCatFilter(); render();
    await persist();
    toast(i18n.t("Category deleted"));
  }

  // A Steam game's How Long to Beat times and review scores (0.282.0; see
  // the game-times fill in sync.js), checked the same way for an entry and
  // a backlog item: backlog.js gets this through its init.
  const GAME_TIME_KEYS = ["story", "extras", "complete"];
  const REVIEW_SITES = ["opencritic", "metauser"];
  function sanitizeGameInfo(src, out) {
    const h = src && src.hltb;
    if (h && typeof h === "object") {
      const t = {};
      for (const k of GAME_TIME_KEYS) if (Number.isInteger(+h[k]) && +h[k] > 0) t[k] = +h[k];
      if (h.from === "igdb") t.from = "igdb";
      if ((t.from === "igdb" ? /^https:\/\/www\.igdb\.com\/g\/[a-z0-9]+$/ : /^https:\/\/howlongtobeat\.com\/game\/\d+$/).test(h.url || "")) t.url = h.url;
      if (/^\d{4}-\d{2}-\d{2}$/.test(h.at || "")) t.at = h.at;
      if (Object.keys(t).length) out.hltb = t;
    }
    const r = src && src.reviews;
    if (r && typeof r === "object") {
      const kept = {};
      for (const site of REVIEW_SITES) {
        const v = r[site], score = v && Math.round(+v.score);
        if (!(score > 0 && score <= 100)) continue;
        kept[site] = { score };
        if (typeof v.verdict === "string" && v.verdict) kept[site].verdict = v.verdict.slice(0, 40);
        if (/^https:\/\/((www\.)?metacritic\.com|opencritic\.com)\//.test(v.url || "")) kept[site].url = v.url;
      }
      if (Object.keys(kept).length) out.reviews = kept;
    }
    return out;
  }

  // ---------- data lifecycle ----------
  const KNOWN_ENTRY_KEYS = new Set([
    "id", "title", "category", "year", "month", "date", "createdAt", "updatedAt",
    "rating", "notes", "coverUrl", "mediaId", "mediaSource", "length", "genres",
    "backlogAddedAt", "overrides", "startMonth", "startYear", "startedAt", "author", "day", "hltb", "reviews", "externalRating",
  ]);
  function sanitizeEntry(e) {
    const out = {
      id: e.id || uid(),
      title: e.title || "",
      category: e.category || "Other",
      year: +e.year,
      month: +e.month,
      date: e.date || `${e.year}-${String(e.month).padStart(2, "0")}`,
      createdAt: e.createdAt || null,
      updatedAt: backfillUpdatedAt(e),
    };
    if (e.rating) out.rating = +e.rating;
    if (e.notes) out.notes = e.notes;
    if (e.coverUrl) out.coverUrl = e.coverUrl;
    if (e.mediaId) out.mediaId = e.mediaId;
    if (e.mediaSource) out.mediaSource = e.mediaSource;
    if (e.length) out.length = e.length;
    if (e.externalRating) out.externalRating = String(e.externalRating);
    if (Array.isArray(e.genres) && e.genres.length) out.genres = e.genres.map((g) => String(g)).slice(0, 4);
    if (e.author) out.author = String(e.author);
    if (e.backlogAddedAt) out.backlogAddedAt = e.backlogAddedAt;
    const overrides = sanitizeOverrides(e.overrides, OVERRIDE_KEYS);
    if (overrides) out.overrides = overrides;
    // Optional multi-month span: a start earlier than the anchor {year, month}
    // (the month the entry is filed under — where it finished). Kept only when
    // both parts are present and strictly before the anchor; missing, equal, or
    // later starts mean a single-month entry, so they're dropped here so the
    // rest of the app (spanLabel, etc.) can trust the invariant.
    const sm = +e.startMonth, sy = +e.startYear;
    if (sm >= 1 && sm <= 12 && sy && (sy * 12 + sm) < (out.year * 12 + out.month)) {
      out.startMonth = sm; out.startYear = sy;
    }
    if (/^\d{4}-\d{2}-\d{2}$/.test(e.startedAt || "")) out.startedAt = e.startedAt;
    // The day of the month it finished (0.281.0), kept but not shown yet.
    const day = +e.day;
    if (Number.isInteger(day) && day >= 1 && day <= new Date(out.year, out.month, 0).getDate()) out.day = day;
    // Anything this build doesn't know about is carried through rather than
    // dropped — see keepUnknown in app.js for why that matters across devices.
    sanitizeGameInfo(e, out);
    return keepUnknown(e, out, KNOWN_ENTRY_KEYS);
  }

  // Compact "start–finish" label for a multi-month entry — "Jun–Aug" within a
  // year, "Nov 2024–Feb 2025" across a year boundary. Empty string when the
  // entry has no earlier start, so single-month entries render no chip.
  function spanLabel(e) {
    if (!e || !e.startMonth || !e.startYear) return "";
    if (!(e.startYear * 12 + e.startMonth < e.year * 12 + e.month)) return "";
    const sameYear = +e.startYear === +e.year;
    const s = MONTHS_SHORT[e.startMonth] + (sameYear ? "" : " " + e.startYear);
    const f = MONTHS_SHORT[e.month] + (sameYear ? "" : " " + e.year);
    return s + "–" + f;
  }

  // ---------- events ----------
  // Entry/achievement/category modal DOM wiring; called from app.js's wire().
  function wire() {
    wireCategorySelect("#fCategory", "#entryModal", false);
    wireEventSheet();

    $("#cancelEntryBtn").onclick = closeEntryModal;
    $("#entryForm").onsubmit = saveEntryFromForm;
    $("#deleteEntryBtn").onclick = deleteCurrentEntry;
    $("#moveToBacklogBtn").onclick = () => moveEntryToBacklog(false);
    $("#moveToProgressBtn").onclick = () => moveEntryToBacklog(true);
    $("#fTitle").oninput = () => { renderTitleSuggestions(); scheduleEntrySearch(); };
    $("#fCategory").onchange = () => { updateSyncBtnVisibility("f", $("#fCategory").value); scheduleEntrySearch(); };
    $("#fSyncBtn").onclick = syncEntryTitle;
    $("#cSource").onchange = () => {
      if (catAuthorAuto) $("#cShowAuthor").checked = BOOK_SOURCES.has($("#cSource").value);
      if (catProgressAuto) $("#cShowProgress").checked = COUNT_SOURCES.has($("#cSource").value);
    };
    $("#cShowAuthor").onchange = () => { catAuthorAuto = false; };
    $("#cShowProgress").onchange = () => { catProgressAuto = false; };
    wireAuthorField("f");
    $("#fUnsyncBtn").onclick = unsyncEntry;
    $("#fBacklogUnlinkBtn").onclick = () => { $("#entryFromBacklog").value = ""; updateBacklogLinkBanner(); };
    $("#fSteamAppId").oninput = () => applySteamAppId("f");
    wireOverrideFields(OVERRIDE_FIELDS);
    // Live preview for a pasted cover, same as the backlog modal's.
    $("#fOvrCoverUrl").oninput = () => {
      if (!isPinned("cover")) return;
      // Written straight to the form field, since setEntryCover deliberately
      // refuses to write a pinned one from its argument.
      $("#fCoverUrl").value = $("#fOvrCoverUrl").value.trim();
      setEntryCover($("#fCoverUrl").value, $("#fMediaId").value, $("#fMediaSource").value,
        $("#fLength").value, $("#fGenres").value ? $("#fGenres").value.split("|") : []);
    };
    $("#fRating").querySelectorAll(".star").forEach((s) => {
      s.onclick = () => {
        const v = parseInt(s.dataset.star, 10);
        setRating(v === parseInt($("#fRating").dataset.value, 10) ? 0 : v);
      };
    });
    document.addEventListener("click", (e) => {
      if (!e.target.closest(".ac-wrap")) $("#fTitleSuggest").hidden = true;
    });

    $("#cancelAchBtn").onclick = closeAchModal;
    $("#achForm").onsubmit = saveAchFromForm;
    $("#deleteAchBtn").onclick = deleteCurrentAch;

    $("#cancelCatBtn").onclick = cancelCategoryModal;
    $("#catForm").onsubmit = saveCategoryFromForm;
    $("#deleteCatBtn").onclick = deleteCurrentCategory;
    $("#mergeCatBtn").onclick = openCategoryMerge;
    $("#catMergeTarget").onchange = renderCategoryMerge;
    $("#catMergeCombine").onclick = () => setMergeChoice(true);
    $("#catMergeKeepBoth").onclick = () => setMergeChoice(false);
    $("#cancelCatMergeBtn").onclick = closeCategoryMerge;
    $("#confirmCatMergeBtn").onclick = confirmCategoryMerge;
  }

  window.LifeLogJournal = {
    sanitizeGameInfo,
    init,
    wire,
    closeEventSheet, // Escape (app.js)
    // the Home calendar's (0.321.0) day list and its way to the Timeline's calendar
    eventLine, releaseName, openEventSheet, openCalendarAt,
    // views (dispatched from app.js's render())
    renderTimeline,
    renderStats,
    // modals (add menu, month-card "+", entry empty-state, filter-chip edit, Escape)
    openEntryModal,
    closeEntryModal,
    openExisting,
    openAchModal,
    closeAchModal, // Escape handler in app.js
    openCategoryModal,
    cancelCategoryModal,
    // shared media machinery re-forwarded into backlog.js by app.js
    titleSuggestions,
    backlogSuggestions,
    makeMediaAcItem,
    fetchMediaMatch,
    renderStreamedSuggestions, scheduleMediaSearch,
    resolveMediaIdentity,
    pickDetails,
    updateSyncBtnVisibility,
    showSyncStatus,
    // what a category shows, and the author field (0.267.0)
    categoryShows, authorOf, titleWithAuthor, MEDIA_SOURCE_OPTIONS,
    setAuthorField, fillAuthor, clearSyncedAuthor, pinnedAuthor, saveAuthor, wireAuthorField,
    setEntryCover, // app.js's applySteamAppId repaints the entry cover through this
    // data lifecycle (app.js's normalize)
    sanitizeEntry,
    renameCategory, moveCategorySources, categoryMergePlan, mergeCategory, closeCategoryMerge,
    // display order within a month (test/journal.test.js)
    byNewestAdded,
    // pure helpers (exported for test/journal.test.js)
    stripMediaSearchSuffix,
    heatColor,
    spanLabel,
  };
})();
