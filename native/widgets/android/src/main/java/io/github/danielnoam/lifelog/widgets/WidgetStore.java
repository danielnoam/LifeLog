package io.github.danielnoam.lifelog.widgets;

import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.os.Build;
import java.text.SimpleDateFormat;
import java.util.ArrayList;
import java.util.Calendar;
import java.util.Collections;
import java.util.Date;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Locale;
import java.util.TimeZone;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

/**
 * What the widgets draw from, and what they hand back.
 *
 * A widget can't run the web app, so the app writes a snapshot here whenever
 * its data changes (WidgetsPlugin.update) and the widgets draw from that.
 * Ticks go the other way through a queue: a widget can't reach GitHub either,
 * so a tick is queued here, shown straight away by overlaying the queue on
 * the snapshot, and applied by the app the next time it runs (takeQueue).
 *
 * The queue keeps one entry per thing ticked — the latest — so ticking and
 * unticking the same to-do is one entry, not two.
 */
final class WidgetStore {

    private static final String PREFS = "lifelog_widgets";
    private static final String KEY_SNAPSHOT = "snapshot";
    private static final String KEY_QUEUE = "queue";
    static final String EXTRA_ACTION = "io.github.danielnoam.lifelog.widgets.ACTION";

    static final int ROW_HEADER = 0;
    static final int ROW_HABIT = 1;
    static final int ROW_TODO = 2;
    static final int ROW_SEP = 3;

    /** One line of a widget's list. */
    static final class Row {
        int type;
        String id = "";
        String text = "";
        int color;
        boolean done;
        /** A habit's mark today; for a to-do ticked on the widget, where its tick sits in the queue. */
        int value;
        int streak;
        /** A habit's reminder time on this phone, "HH:mm", or "". */
        String remind = "";
        int target = 1;
        /** A habit you avoid (0.203.0): value is today's slips, kept while it's at most limit. */
        boolean avoid;
        int limit;
        /** A goal (0.300.0): "week", "month" or "year", else "" for a daily one. */
        String period = "";
        /** A timed habit: the marks, the target and `amount` are minutes. */
        boolean minutes;
        /** How much of the period (or today, for a daily one) is done. */
        int amount;
        /** A task (0.317.0): its day and time, the app's words for that day, what else it has, its priority 1-3 or 0. */
        String date = "";
        String time = "";
        String dateText = "";
        String meta = "";
        int priority;
        /** A list's heading on a widget set not to show its tick: the name and + only. */
        boolean noTick;
        /**
         * A task's section (Nov 2026: a Trello board's list), as the app
         * names it; on a ROW_SEP, true marks it as a section's name rather
         * than the "N done" line.
         */
        String sectionName = "";
        boolean section;
        /**
         * What else the app's task line shows (0.319.1): the repeat in words,
         * a reminder, the deadline, its own category, its tags, and the first
         * line of its description. `details` and `descOn` are the widget's
         * settings for them.
         */
        String repeatText = "";
        boolean reminds;
        String deadline = "";
        String deadlineText = "";
        String own = "";
        int ownColor;
        String tags = "";
        String desc = "";
        boolean details;
        boolean descOn;
    }

    /** Reads what else a task (or a list heading) has, as the snapshot sends it (0.319.1). */
    static void readDetails(Row r, JSONObject t) {
        r.repeatText = str(t, "repeatText");
        r.reminds = t.optBoolean("remind");
        r.deadline = str(t, "deadline");
        r.deadlineText = str(t, "deadlineText");
        r.own = str(t, "own");
        r.ownColor = parseColor(str(t, "ownColor"), 0);
        JSONArray tags = t.optJSONArray("tags");
        StringBuilder b = new StringBuilder();
        for (int i = 0; tags != null && i < tags.length(); i++) {
            String tag = tags.optString(i, "").trim();
            if (tag.isEmpty()) continue;
            if (b.length() > 0) b.append(' ');
            b.append('#').append(tag);
        }
        r.tags = b.toString();
        r.desc = str(t, "desc");
    }

    /** A deadline in words, by this phone's clock: "Deadline today", "Deadline Fri", "Deadline 3 Oct". */
    static String deadlineWords(String deadline, String deadlineText, String today) {
        if (deadline == null || deadline.isEmpty()) return "";
        int d = BacklogWidgets.daysBetween(today, deadline);
        String words;
        if (d == Integer.MIN_VALUE) words = deadlineText.isEmpty() ? deadline : deadlineText;
        else if (d == 0) words = "today";
        else if (d == 1) words = "tomorrow";
        else if (d > 1 && d < 7) words = new java.text.SimpleDateFormat("EEE", java.util.Locale.getDefault()).format(dayOf(deadline).getTime());
        else words = deadlineText.isEmpty() ? BacklogWidgets.shortDay(deadline) : deadlineText;
        return "Deadline " + words;
    }

    /** A task's day in words, by this phone's clock: "Overdue", "Yesterday", "Today 18:00", "Tomorrow", "Tue", else the app's date. */
    static String taskWhen(String date, String time, String dateText, String today) {
        if (date == null || date.isEmpty()) return "";
        int d = BacklogWidgets.daysBetween(today, date);
        String words;
        if (d == Integer.MIN_VALUE) words = dateText.isEmpty() ? date : dateText;
        else if (d < -1) words = "Overdue";
        else if (d == -1) words = "Yesterday";
        else if (d == 0) words = "Today";
        else if (d == 1) words = "Tomorrow";
        else if (d < 7) {
            Calendar cal = dayOf(date);
            words = new java.text.SimpleDateFormat("EEE", java.util.Locale.getDefault()).format(cal.getTime());
        } else words = dateText.isEmpty() ? BacklogWidgets.shortDay(date) : dateText;
        return time == null || time.isEmpty() || d < 0 ? words : words + " " + time;
    }

    private WidgetStore() {}

    static SharedPreferences prefs(Context c) {
        return c.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
    }

    private static String parsedFrom;
    private static JSONObject parsed;

    /**
     * Parsed once per snapshot rather than once per call: a redraw asks for
     * it a dozen times, and since 0.199.0 it carries the notes. Preferences
     * hand back the same String until it's replaced, so identity is enough.
     * Nothing may change what this returns.
     */
    static synchronized JSONObject snapshot(Context c) {
        String s = prefs(c).getString(KEY_SNAPSHOT, null);
        if (s == null) return null;
        if (s == parsedFrom) return parsed;
        try {
            parsed = new JSONObject(s);
        } catch (JSONException e) {
            parsed = null;
        }
        parsedFrom = s;
        return parsed;
    }

    static void saveSnapshot(Context c, String json) {
        prefs(c).edit().putString(KEY_SNAPSHOT, json).apply();
    }

    static synchronized JSONArray queue(Context c) {
        String s = prefs(c).getString(KEY_QUEUE, null);
        if (s == null) return new JSONArray();
        try {
            return new JSONArray(s);
        } catch (JSONException e) {
            return new JSONArray();
        }
    }

    static synchronized JSONArray takeQueue(Context c) {
        JSONArray q = queue(c);
        prefs(c).edit().remove(KEY_QUEUE).commit();
        return q;
    }

    private static String keyOf(JSONObject o) {
        return o.optString("kind") + ":" + o.optString("id") + ":" + o.optString("date");
    }

    private static synchronized void enqueue(Context c, JSONObject item) {
        JSONArray q = queue(c);
        JSONArray out = new JSONArray();
        String key = keyOf(item);
        for (int i = 0; i < q.length(); i++) {
            JSONObject o = q.optJSONObject(i);
            if (o != null && !key.equals(keyOf(o))) out.put(o);
        }
        out.put(item);
        prefs(c).edit().putString(KEY_QUEUE, out.toString()).commit();
    }

    /**
     * A Google Wallet payment's Add (0.238.0) rides the same queue; an id of
     * its own each time, so two of one amount on one day are both kept.
     */
    static void queueExpense(Context c, String id, String date, String amount, String note) {
        try {
            JSONObject item = new JSONObject();
            item.put("kind", "expense");
            item.put("id", id);
            item.put("date", date);
            item.put("amount", amount);
            if (!note.isEmpty()) item.put("note", note);
            item.put("at", nowIso());
            enqueue(c, item);
        } catch (JSONException e) {
            // Nothing to queue.
        }
    }

    /**
     * Something added in the quick-add window (QuickAddActivity): an entry,
     * a backlog item, a note, a list item or an expense, each with an id of
     * its own, so two alike are both kept and one drained twice lands once.
     */
    static void queueAdd(Context c, JSONObject item) {
        try {
            if (!item.has("at")) item.put("at", nowIso());
            enqueue(c, item);
        } catch (JSONException e) {
            // Nothing to queue.
        }
    }

    /** An id the way the app makes them (app.js uid). */
    static String newId() {
        return "e" + Long.toString(System.currentTimeMillis(), 36)
            + Integer.toString(4096 + new java.util.Random().nextInt(1679616 - 4096), 36);
    }

    static int pendingCount(Context c) {
        return tickCount(queue(c));
    }

    /** What the habit and to-do widgets' "N ticks sync…" line counts: ticks and list items added, not a payment or the window's other adds. */
    static int tickCount(JSONArray q) {
        int n = 0;
        for (int i = 0; i < q.length(); i++) {
            JSONObject o = q.optJSONObject(i);
            if (o == null) continue;
            String kind = o.optString("kind");
            if ("habit".equals(kind) || "todo".equals(kind) || "item".equals(kind)) n++;
        }
        return n;
    }

    // ---- dates, the way the app writes them ----

    private static SimpleDateFormat dayFormat() {
        SimpleDateFormat f = new SimpleDateFormat("yyyy-MM-dd", Locale.US);
        f.setLenient(false);
        return f;
    }

    static String today() {
        return dayFormat().format(new Date());
    }

    /** Local midnight of a yyyy-MM-dd date, or null. */
    static Calendar dayOf(String date) {
        try {
            Calendar cal = Calendar.getInstance();
            cal.setTime(dayFormat().parse(date));
            return cal;
        } catch (java.text.ParseException e) {
            return null;
        }
    }

    static String addDays(String date, int n) {
        Calendar cal = dayOf(date);
        if (cal == null) return date;
        cal.add(Calendar.DAY_OF_MONTH, n);
        return dayFormat().format(cal.getTime());
    }

    /** 0 = Sunday, as JavaScript's getDay(). */
    static int weekdayOf(String date) {
        Calendar cal = dayOf(date);
        return cal == null ? -1 : cal.get(Calendar.DAY_OF_WEEK) - Calendar.SUNDAY;
    }

    static String nowIso() {
        SimpleDateFormat f = new SimpleDateFormat("yyyy-MM-dd'T'HH:mm:ss.SSS'Z'", Locale.US);
        f.setTimeZone(TimeZone.getTimeZone("UTC"));
        return f.format(new Date());
    }

    /** optString turns a JSON null into "null", which sorts after every date. */
    static String str(JSONObject o, String key) {
        return o.isNull(key) ? "" : o.optString(key, "");
    }

    // ---- habits ----

    /**
     * Whether a habit asks anything of a date — habits.js's isDue. Worked out
     * here rather than taken from the snapshot, so the widget and the
     * reminders turn over at midnight without waiting for the app to run.
     */
    static boolean dueOn(JSONObject h, String date) {
        String started = str(h, "startedAt");
        if (!started.isEmpty() && date.compareTo(started) < 0) return false;
        JSONArray days = h.optJSONArray("days");
        if (days == null) return true;
        int weekday = weekdayOf(date);
        for (int i = 0; i < days.length(); i++) {
            if (days.optInt(i, -1) == weekday) return true;
        }
        return false;
    }

    /** A date's mark: the widget's latest tick for it, else what the app sent. */
    static int markOn(JSONObject h, JSONArray q, String date) {
        String id = str(h, "id");
        for (int i = q.length() - 1; i >= 0; i--) {
            JSONObject o = q.optJSONObject(i);
            if (o != null && "habit".equals(o.optString("kind")) && id.equals(o.optString("id")) && date.equals(o.optString("date"))) {
                return o.optInt("value", 0);
            }
        }
        JSONObject marks = h.optJSONObject("marks");
        return marks == null ? 0 : marks.optInt(date, 0);
    }

    /**
     * The streak as the app counts it (habits.js's streakOf), on `day`. The
     * app sends `runBefore`: the kept due days in a row that end the day
     * before the snapshot's own today. Days since then are walked here from
     * the week of marks the snapshot carries, plus the widget's ticks; a due
     * day not kept ends the run. `day` itself only ever adds — it isn't over.
     */
    /** The first day of the period `date` is in: habits.js's periodRange, with weeks starting on Sunday. */
    static String periodStart(String period, String date) {
        return periodStart(period, date, 0);
    }

    /** The same, with weeks starting on `weekStart` (0 Sunday, 1 Monday, 6 Saturday: Settings → Dates). */
    static String periodStart(String period, String date, int weekStart) {
        if ("week".equals(period)) {
            int wd = weekdayOf(date);
            return wd < 0 ? date : addDays(date, -((wd - weekStart + 7) % 7));
        }
        if ("month".equals(period) && date.length() >= 10) return date.substring(0, 8) + "01";
        if ("year".equals(period) && date.length() >= 10) return date.substring(0, 5) + "01-01";
        return date;
    }

    /** The period a goal's `day` is in; a weekly goal carries its week start in the snapshot (0.301.0). */
    static String periodStartOf(JSONObject h, String day) {
        return periodStart(str(h, "period"), day, h.optInt("weekStart", 0));
    }

    static boolean periodic(JSONObject h) {
        String p = str(h, "period");
        return !h.optBoolean("avoid") && ("week".equals(p) || "month".equals(p) || "year".equals(p));
    }

    /** What's been done from `from` to `to`, the widget's ticks included. */
    static int amountBetween(JSONObject h, JSONArray q, String from, String to) {
        String started = str(h, "startedAt");
        String d = !started.isEmpty() && from.compareTo(started) < 0 ? started : from;
        int n = 0;
        for (int guard = 0; guard < 400 && d.compareTo(to) <= 0; guard++) {
            n += markOn(h, q, d);
            d = addDays(d, 1);
        }
        return n;
    }

    /** Today's amount, or for a goal the period's so far. */
    static int amountOn(JSONObject h, JSONArray q, String day) {
        return periodic(h) ? amountBetween(h, q, periodStartOf(h, day), day) : markOn(h, q, day);
    }

    /** Whether `day` counts as done: its own mark, or for a goal the period's. */
    static boolean doneOn(JSONObject h, JSONArray q, String day) {
        return periodic(h) ? amountOn(h, q, day) >= Math.max(1, h.optInt("target", 1)) : keptWith(h, markOn(h, q, day));
    }

    /** Whether a day with `mark` is kept: reached the target, or for a habit you avoid, stayed within its limit. */
    static boolean keptWith(JSONObject h, int mark) {
        return h.optBoolean("avoid")
            ? mark <= Math.max(0, h.optInt("limit", 0))
            : mark >= Math.max(1, h.optInt("target", 1));
    }

    /** Where a tap wraps round: the target, or one past an avoided habit's limit. */
    static int capOf(Row r) {
        return r.avoid ? r.limit + 1 : r.target;
    }

    static int streakOn(JSONObject h, JSONArray q, String snapToday, String day) {
        // A goal's run is periods (habits.js's runBefore + the current one if
        // met). The app counted up to the period it was in; if the phone has
        // since moved into the next, that one is judged from the marks sent.
        if (periodic(h)) {
            String period = str(h, "period");
            String start = periodStartOf(h, day);
            String sent = str(h, "periodFrom");
            int target = Math.max(1, h.optInt("target", 1));
            int run = Math.max(0, h.optInt("runBefore", 0));
            if (!sent.isEmpty() && start.compareTo(sent) > 0) {
                run = amountBetween(h, q, sent, addDays(start, -1)) >= target ? run + 1 : 0;
            }
            return run + (amountOn(h, q, day) >= target ? 1 : 0);
        }
        int run = 0;
        boolean broken = false;
        String d = addDays(day, -1);
        for (int guard = 0; guard < 400 && d.compareTo(snapToday) >= 0; guard++) {
            if (dueOn(h, d)) {
                if (keptWith(h, markOn(h, q, d))) run++;
                else { broken = true; break; }
            }
            d = addDays(d, -1);
        }
        if (!broken) run += Math.max(0, h.optInt("runBefore", 0));
        if (dueOn(h, day) && keptWith(h, markOn(h, q, day))) run++;
        return run;
    }

    static List<Row> habitRows(Context c) {
        return habitRows(snapshot(c), queue(c), today());
    }

    /** What one habits widget shows (0.270.0): the habits its settings picked, none being all, in their order. */
    static List<Row> habitRows(Context c, int widgetId) {
        JSONObject cfg = config(c, widgetId);
        return chosen(habitRows(c), idsOf(cfg, "habits"), orderOf(cfg));
    }

    /** `rows` cut to `pick` (null keeps all), in `order` (null keeps theirs; any not in it go after, as they were). */
    static List<Row> chosen(List<Row> rows, java.util.Set<String> pick, List<String> order) {
        List<Row> out = new ArrayList<>();
        for (Row r : rows) if (pick == null || pick.contains(r.id)) out.add(r);
        if (order != null) java.util.Collections.sort(out, (a, b) -> rank(order, a.id) - rank(order, b.id));
        return out;
    }

    static List<Row> habitRows(JSONObject snap, JSONArray q, String today) {
        List<Row> rows = new ArrayList<>();
        if (snap == null) return rows;
        JSONArray habits = snap.optJSONArray("habits");
        if (habits == null) return rows;
        String snapToday = snap.optString("today", today);
        for (int i = 0; i < habits.length(); i++) {
            JSONObject h = habits.optJSONObject(i);
            if (h == null || !dueOn(h, today)) continue;
            Row r = new Row();
            r.type = ROW_HABIT;
            r.id = str(h, "id");
            r.text = str(h, "name");
            r.color = parseColor(str(h, "color"), 0xFF5B8CFF);
            r.target = Math.max(1, h.optInt("target", 1));
            r.value = markOn(h, q, today);
            r.avoid = h.optBoolean("avoid");
            r.limit = Math.max(0, h.optInt("limit", 0));
            r.period = periodic(h) ? str(h, "period") : "";
            r.minutes = !r.avoid && "min".equals(str(h, "unit"));
            r.amount = amountOn(h, q, today);
            r.done = doneOn(h, q, today);
            r.streak = streakOn(h, q, snapToday, today);
            r.remind = str(h, "remind");
            rows.add(r);
        }
        return rows;
    }

    /** Whether any habit exists at all, as against none being due today. */
    static int habitCount(Context c) {
        JSONObject snap = snapshot(c);
        JSONArray habits = snap == null ? null : snap.optJSONArray("habits");
        return habits == null ? 0 : habits.length();
    }

    private static void queueMark(Context c, String id, int value) {
        try {
            JSONObject item = new JSONObject();
            item.put("kind", "habit");
            item.put("id", id);
            item.put("date", today());
            item.put("value", value);
            item.put("at", nowIso());
            enqueue(c, item);
        } catch (JSONException e) {
            // Nothing to queue.
        }
    }

    /** A tap moves the mark on by one and wraps at the target — habits.js's nextMark. */
    static void tickHabit(Context c, String id) {
        if (id == null) return;
        for (Row r : habitRows(c)) {
            if (!r.id.equals(id)) continue;
            queueMark(c, id, nextValue(r));
            return;
        }
    }

    /**
     * What a tap makes today's mark. A daily count steps on and wraps at the
     * target; a goal or a timed habit (0.300.0) adds one (or 15 minutes)
     * until it's met, and the tap after that takes today's back to none.
     */
    static int nextValue(Row r) {
        if (r.minutes) return r.done ? 0 : r.value + 15;
        if (!r.period.isEmpty()) return r.done ? 0 : r.value + 1;
        return r.value >= capOf(r) ? 0 : r.value + 1;
    }

    /** A reminder's Done: all the way to the target, however far along it was. */
    static void finishHabit(Context c, String id) {
        if (id == null) return;
        for (Row r : habitRows(c)) {
            if (r.id.equals(id) && !r.done && !r.avoid) queueMark(c, id, r.value + Math.max(0, r.target - r.amount));
        }
    }

    /** "2 more this week", "35 min left": what a goal still needs, or "" once it's met. */
    static String leftText(Row r) {
        if (r.done || r.avoid) return "";
        int left = Math.max(0, r.target - r.amount);
        String when = "week".equals(r.period) ? " this week" : "month".equals(r.period) ? " this month" : "year".equals(r.period) ? " this year" : "";
        if (r.minutes) return minutesText(left) + " left" + when;
        if (!r.period.isEmpty()) return left + " more" + when;
        return "";
    }

    static String minutesText(int n) {
        if (n < 60) return n + " min";
        int h = n / 60, m = n % 60;
        return m == 0 ? h + " h" : h + " h " + m + " min";
    }

    // ---- to-dos ----

    /** Where this to-do's latest tick sits in the queue, or -1. */
    private static int queuedAt(JSONArray q, String id) {
        for (int i = q.length() - 1; i >= 0; i--) {
            JSONObject o = q.optJSONObject(i);
            if (o != null && "todo".equals(o.optString("kind")) && id.equals(o.optString("id"))) return i;
        }
        return -1;
    }

    /**
     * The to-do view's panels, as the app draws them: a heading per list
     * (left off when only one is showing), the open to-dos in hand order,
     * then an "N done" line and the finished ones, newest first. Something
     * ticked on the widget joins the top of the finished ones straight away,
     * and one unticked goes back to the foot of the open ones, before the app
     * has seen either. A widget set to certain lists (0.199.0) gets theirs.
     */
    static List<Row> todoRows(Context c, int widgetId) {
        JSONObject cfg = config(c, widgetId);
        List<Row> rows = todoRows(snapshot(c), queue(c), listsOf(cfg), flag(cfg, "done"), orderOf(cfg));
        boolean tick = flag(cfg, "headTick"), details = flag(cfg, "details"), desc = flag(cfg, "desc");
        for (Row r : rows) {
            if (r.type == ROW_HEADER && !tick) r.noTick = true;
            r.details = details;
            r.descOn = desc;
        }
        return rows;
    }

    static List<Row> todoRows(JSONObject snap, JSONArray q) {
        return todoRows(snap, q, null, true);
    }

    static List<Row> todoRows(JSONObject snap, JSONArray q, java.util.Set<String> lists) {
        return todoRows(snap, q, lists, true);
    }

    /** The list ids a to-do widget is set to, or null for all of them. */
    static java.util.Set<String> listsOf(JSONObject cfg) {
        return idsOf(cfg, "lists");
    }

    /** The ids a widget's settings ticked under `key`, or null for all of them. */
    static java.util.Set<String> idsOf(JSONObject cfg, String key) {
        JSONArray a = cfg == null ? null : cfg.optJSONArray(key);
        if (a == null || a.length() == 0) return null;
        java.util.Set<String> out = new java.util.HashSet<>();
        for (int i = 0; i < a.length(); i++) out.add(a.optString(i));
        return out;
    }

    /** The ids in the order the widget's settings put them (0.266.0; habits and buttons too since 0.270.0), or null for the app's order. */
    static List<String> orderOf(JSONObject cfg) {
        JSONArray a = cfg == null ? null : cfg.optJSONArray("order");
        if (a == null || a.length() == 0) return null;
        List<String> out = new ArrayList<>();
        for (int i = 0; i < a.length(); i++) out.add(a.optString(i));
        return out;
    }

    /** The one list a to-do widget shows, as { id, name, color }, when it's set to exactly one that still exists. */
    static JSONObject singleList(JSONObject snap, java.util.Set<String> lists) {
        if (snap == null || lists == null || lists.size() != 1) return null;
        JSONArray all = snap.optJSONArray("lists");
        String id = lists.iterator().next();
        for (int i = 0; all != null && i < all.length(); i++) {
            JSONObject l = all.optJSONObject(i);
            if (l != null && id.equals(str(l, "id"))) return l;
        }
        return null;
    }

    /** `showDone` false (a widget's setting, 0.201.0) leaves out the "N done" line and what's under it. */
    static List<Row> todoRows(JSONObject snap, JSONArray q, java.util.Set<String> lists, boolean showDone) {
        return todoRows(snap, q, lists, showDone, null);
    }

    /**
     * `order` is the settings' order of lists: those in it first, as they
     * stand there, then any list made since, in the app's order.
     */
    static List<Row> todoRows(JSONObject snap, JSONArray q, java.util.Set<String> lists, boolean showDone, List<String> order) {
        List<Row> rows = new ArrayList<>();
        if (snap == null) return rows;
        JSONArray todos = snap.optJSONArray("todos");
        if (todos == null) return rows;
        JSONObject doneCount = snap.optJSONObject("doneCount");

        Map<String, List<JSONObject>> panels = new LinkedHashMap<>();
        Map<String, String> panelList = new LinkedHashMap<>();
        Map<String, Integer> panelColor = new LinkedHashMap<>();
        Map<String, JSONObject> panelHead = new LinkedHashMap<>();
        // Every list shown gets its panel, empty ones too: its heading is
        // where you add to it (0.199.0). Older snapshots haven't the lists.
        JSONArray all = snap.optJSONArray("lists");
        for (int i = 0; all != null && i < all.length(); i++) {
            JSONObject l = all.optJSONObject(i);
            if (l == null || (lists != null && !lists.contains(str(l, "id")))) continue;
            panels.put(str(l, "name"), new ArrayList<>());
            panelList.put(str(l, "name"), str(l, "id"));
            panelColor.put(str(l, "name"), parseColor(str(l, "color"), 0));
            panelHead.put(str(l, "name"), l);
        }
        for (int i = 0; i < todos.length() + q.length(); i++) {
            JSONObject t = i < todos.length() ? todos.optJSONObject(i) : queuedItem(q.optJSONObject(i - todos.length()), all);
            if (t == null) continue;
            if (lists != null && !lists.contains(str(t, "list"))) continue;
            String cat = str(t, "category");
            List<JSONObject> list = panels.get(cat);
            if (list == null) panels.put(cat, list = new ArrayList<>());
            list.add(t);
            panelList.put(cat, str(t, "list"));
        }
        if (order != null && panels.size() > 1) {
            List<Map.Entry<String, List<JSONObject>>> sorted = new ArrayList<>(panels.entrySet());
            Collections.sort(sorted, (a, b) -> rank(order, panelList.get(a.getKey())) - rank(order, panelList.get(b.getKey())));
            Map<String, List<JSONObject>> byOrder = new LinkedHashMap<>();
            for (Map.Entry<String, List<JSONObject>> e : sorted) byOrder.put(e.getKey(), e.getValue());
            panels = byOrder;
        }
        boolean titled = panels.size() > 1 || (panels.size() == 1 && !panels.containsKey("") && (lists == null || lists.size() != 1));

        for (Map.Entry<String, List<JSONObject>> panel : panels.entrySet()) {
            String cat = panel.getKey();
            List<Row> open = new ArrayList<>();
            List<Row> justDone = new ArrayList<>();
            List<Row> done = new ArrayList<>();
            int color = panelColor.containsKey(cat) ? panelColor.get(cat) : 0;
            int unticked = 0;
            // The list is a task itself (0.318.0): its heading has its own
            // tick. Ticked here before the app has run, its rows show ticked
            // too, as the app will tick them.
            JSONObject head = panelHead.get(cat);
            String headId = panelList.get(cat);
            boolean headSaved = head != null && head.optBoolean("done");
            int headAt = headId == null ? -1 : queuedAt(q, headId);
            boolean headDone = headAt >= 0 ? q.optJSONObject(headAt).optBoolean("done") : headSaved;
            boolean headJustDone = headDone && !headSaved;
            for (JSONObject t : panel.getValue()) {
                Row r = new Row();
                r.type = ROW_TODO;
                r.id = str(t, "id");
                r.text = str(t, "text");
                r.date = str(t, "date");
                r.time = str(t, "time");
                r.dateText = str(t, "dateText");
                r.meta = str(t, "meta");
                r.priority = t.optInt("priority");
                r.sectionName = str(t, "section");
                readDetails(r, t);
                color = parseColor(str(t, "color"), 0);
                boolean saved = t.optBoolean("done");
                int at = queuedAt(q, r.id);
                r.done = at >= 0 ? q.optJSONObject(at).optBoolean("done") : saved || headJustDone;
                if (headJustDone && !saved && at < 0) at = headAt;
                if (!r.done) {
                    open.add(r);
                    if (saved) unticked++;
                } else if (!saved) {
                    r.value = at;
                    justDone.add(r);
                } else {
                    done.add(r);
                }
            }
            // The latest tick first, as the newest finished one is in the app.
            Collections.sort(justDone, (a, b) -> b.value - a.value);

            if (titled) {
                Row h = new Row();
                h.type = ROW_HEADER;
                h.id = panelList.get(cat);
                h.text = cat.isEmpty() ? "To do" : cat;
                h.color = color;
                h.done = headDone;
                // A Trello board's list has no tick of its own (2026-12-15).
                if (head != null && head.optBoolean("noTick")) h.noTick = true;
                if (head != null && !headDone) {
                    h.date = str(head, "date");
                    h.time = str(head, "time");
                    h.dateText = str(head, "dateText");
                    h.meta = str(head, "meta");
                    h.priority = head.optInt("priority");
                    readDetails(h, head);
                }
                rows.add(h);
            }
            // A board's tasks come section by section (Nov 2026): each
            // section's name over its open rows, as the app's card has it.
            String lastSection = null;
            for (Row r : open) {
                if (!r.sectionName.isEmpty() && !r.sectionName.equals(lastSection)) {
                    Row s = new Row();
                    s.type = ROW_SEP;
                    s.section = true;
                    s.text = r.sectionName;
                    rows.add(s);
                    lastSection = r.sectionName;
                }
                rows.add(r);
            }
            // Counted from the app's total, not the rows sent: only the newest
            // few finished ones travel in the snapshot.
            int savedDone = doneCount != null && doneCount.has(cat) ? doneCount.optInt(cat) : done.size() + unticked;
            int doneTotal = savedDone - unticked + justDone.size();
            if (showDone && doneTotal > 0 && (justDone.size() + done.size()) > 0) {
                Row sep = new Row();
                sep.type = ROW_SEP;
                sep.text = doneTotal + " done";
                rows.add(sep);
                rows.addAll(justDone);
                rows.addAll(done);
            }
        }
        return rows;
    }

    /**
     * An item added to a list in the quick-add window, as a row the snapshot
     * would carry, so it shows on the to-do widget before the app has run;
     * null for anything else or a list that has gone.
     */
    static JSONObject queuedItem(JSONObject o, JSONArray lists) {
        if (o == null || !"item".equals(o.optString("kind"))) return null;
        String list = str(o, "list");
        for (int i = 0; lists != null && i < lists.length(); i++) {
            JSONObject l = lists.optJSONObject(i);
            if (l == null || !list.equals(str(l, "id"))) continue;
            try {
                return new JSONObject().put("id", str(o, "id")).put("text", str(o, "text"))
                    .put("category", str(l, "name")).put("list", list).put("color", str(l, "color")).put("done", false);
            } catch (JSONException e) {
                return null;
            }
        }
        return null;
    }

    /** Where an id stands in a settings order; one not in it goes after. */
    static int rank(List<String> order, String id) {
        int at = id == null ? -1 : order.indexOf(id);
        return at < 0 ? order.size() : at;
    }

    /** Open tasks dated before `today` (0.317.0), for the widget's "N overdue". */
    static int overdueCount(List<Row> rows, String today) {
        int n = 0;
        for (Row r : rows) if (r.type == ROW_TODO && !r.done && !r.date.isEmpty() && r.date.compareTo(today) < 0) n++;
        return n;
    }

    static int openTodoCount(List<Row> rows) {
        int n = 0;
        for (Row r : rows) if (r.type == ROW_TODO && !r.done) n++;
        return n;
    }

    /**
     * `checked` is the state a widget checkbox has already moved to (Android
     * 12 and up), so the queue can't disagree with what's on screen; null
     * means a plain tap, which flips it.
     */
    static void tickTodo(Context c, String id, Boolean checked) {
        if (id == null) return;
        for (Row r : todoRows(snapshot(c), queue(c))) {
            if ((r.type != ROW_TODO && r.type != ROW_HEADER) || !r.id.equals(id)) continue;
            boolean to = checked != null ? checked : !r.done;
            if (to == r.done) return;
            try {
                JSONObject item = new JSONObject();
                item.put("kind", "todo");
                item.put("id", id);
                item.put("done", to);
                item.put("at", nowIso());
                enqueue(c, item);
            } catch (JSONException e) {
                // Nothing to queue.
            }
            return;
        }
    }

    /**
     * A task reminder's Done (0.317.0): queued as a to-do tick, whether or not
     * the task is on a widget (a subtask never is). `due` is the date the
     * reminder was for; the app skips the tick if the task has moved on since.
     */
    static void queueTaskDone(Context c, String id, String due) {
        if (id == null || id.isEmpty()) return;
        try {
            JSONObject item = new JSONObject();
            item.put("kind", "todo");
            item.put("id", id);
            item.put("done", true);
            item.put("at", nowIso());
            if (due != null && !due.isEmpty()) item.put("due", due);
            enqueue(c, item);
        } catch (JSONException e) {
            // Nothing to queue.
        }
    }

    // ---- notes (0.199.0) ----

    /** The notes the app sent, or null from an app older than the note widgets. */
    static JSONArray notes(JSONObject snap) {
        return snap == null ? null : snap.optJSONArray("notes");
    }

    static JSONObject noteById(JSONArray notes, String id) {
        if (notes == null || id == null || id.isEmpty()) return null;
        for (int i = 0; i < notes.length(); i++) {
            JSONObject n = notes.optJSONObject(i);
            if (n != null && id.equals(str(n, "id"))) return n;
        }
        return null;
    }

    /**
     * A placed widget's own settings (0.199.0): which note, what a random one
     * draws from, which lists a to-do widget shows.
     */
    static JSONObject config(Context c, int widgetId) {
        String s = prefs(c).getString("widget:" + widgetId, null);
        if (s == null) return null;
        try {
            return new JSONObject(s);
        } catch (JSONException e) {
            return null;
        }
    }

    /** A widget's yes/no setting (0.201.0): on unless it's been turned off, so a widget with no settings shows everything. */
    static boolean flag(JSONObject cfg, String key) {
        return cfg == null || cfg.optBoolean(key, true);
    }

    /** "Only what's left" (0.300.0): off unless chosen, so a placed widget doesn't change under you. */
    static boolean onlyLeft(JSONObject cfg) {
        return cfg != null && cfg.optBoolean("left", false);
    }

    static List<Row> leftOnly(List<Row> rows) {
        List<Row> out = new ArrayList<>();
        for (Row r : rows) if (!r.done) out.add(r);
        return out;
    }

    static void saveConfig(Context c, int widgetId, JSONObject cfg) {
        prefs(c).edit().putString("widget:" + widgetId, cfg.toString()).commit();
    }

    static void dropConfig(Context c, int widgetId) {
        prefs(c).edit().remove("widget:" + widgetId).apply();
    }

    // ---- what the quick-add buttons may offer ----

    static boolean offers(Context c, String action) {
        JSONObject snap = snapshot(c);
        JSONArray actions = snap == null ? null : snap.optJSONArray("actions");
        // Before the app has ever run there is nothing to go on; offer everything.
        if (actions == null) return true;
        for (int i = 0; i < actions.length(); i++) {
            if (action.equals(actions.optString(i))) return true;
        }
        return false;
    }

    // ---- shared plumbing ----

    /**
     * "#rrggbb" (or "#aarrggbb") to a colour int. Plain Java rather than
     * Color.parseColor, so the row logic runs in a JVM unit test, where every
     * android.* method is a stub that throws.
     */
    static int parseColor(String s, int fallback) {
        if (s == null || !s.matches("#[0-9a-fA-F]{6}([0-9a-fA-F]{2})?")) return fallback;
        long v = Long.parseLong(s.substring(1), 16);
        return (int) (s.length() == 7 ? v | 0xFF000000L : v);
    }

    /** What opens the app with an action for it to run (see WidgetsPlugin). */
    static Intent launch(Context c, String action) {
        Intent i = c.getPackageManager().getLaunchIntentForPackage(c.getPackageName());
        if (i == null) i = new Intent();
        i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        if (action != null) i.putExtra(EXTRA_ACTION, action);
        return i;
    }

    /** Opens the app with an action for it to run (see WidgetsPlugin). */
    static PendingIntent openApp(Context c, String action, int requestCode) {
        return openAppOn(c, action, requestCode, null);
    }

    /**
     * The same, told apart from its siblings by `data` — one per habit row,
     * where the request code alone would give every row the first one's.
     */
    static PendingIntent openAppOn(Context c, String action, int requestCode, android.net.Uri data) {
        Intent i = launch(c, action);
        if (data != null) i.setData(data);
        return PendingIntent.getActivity(c, requestCode, i, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }

    /** A list row's click fills in the template, so the template must be mutable from 12 on. */
    static int mutableFlag() {
        return Build.VERSION.SDK_INT >= Build.VERSION_CODES.S ? PendingIntent.FLAG_MUTABLE : 0;
    }

    static void refreshAll(Context c) {
        Reminders.clearKept(c);
        HabitsWidget.refresh(c);
        TodosWidget.refresh(c);
        QuickAddWidget.refresh(c);
        SpendWidget.refresh(c);
        InvestWidget.refresh(c);
        NoteWidget.refresh(c);
        RandomNoteWidget.refresh(c);
        UpcomingWidget.refresh(c);
        InProgressWidget.refresh(c);
        CalendarWidget.refresh(c);
    }

    static String pendingNote(Context c) {
        return pendingNote(queue(c));
    }

    /** "Ticks" while that's all there is; once an item added on the widget waits too, "changes". */
    static String pendingNote(JSONArray q) {
        int n = tickCount(q);
        if (n == 0) return null;
        boolean added = false;
        for (int i = 0; i < q.length(); i++) {
            JSONObject o = q.optJSONObject(i);
            if (o != null && "item".equals(o.optString("kind"))) added = true;
        }
        String what = added ? (n == 1 ? "change syncs" : "changes sync") : (n == 1 ? "tick syncs" : "ticks sync");
        return n + " " + what + " when you open LifeLog";
    }

    // ---- the quick-add window (QuickAddActivity) ----

    /** The window's kind for a quick-add action, or null where it has none (a habit, say). */
    static String quickKind(String action) {
        if (action == null) return null;
        if (action.equals("add-entry")) return "entry";
        if (action.equals("add-expense")) return "expense";
        if (action.equals("add-backlog")) return "backlog";
        if (action.equals("add-note")) return "note";
        if (action.equals("add-todo") || action.startsWith("add-todo:")) return "item";
        return null;
    }

    /**
     * Whether the window can take this action: the app has sent a snapshot
     * the window can fill its choices from, and the lock isn't hiding the
     * widgets' text (then the app opens, behind its PIN, as before).
     */
    static boolean quickReady(JSONObject snap, String action) {
        String kind = quickKind(action);
        if (kind == null || snap == null || snap.optBoolean("hidden")) return false;
        switch (kind) {
            case "entry":
            case "backlog": return snap.optJSONArray("entryCats") != null && snap.optJSONArray("entryCats").length() > 0;
            case "expense": return snap.optJSONArray("financeCats") != null;
            case "note": return snap.has("noteCats");
            default: return snap.optJSONArray("lists") != null;
        }
    }

    static Intent quickIntent(Context c, String action) {
        Intent i = new Intent(c, QuickAddActivity.class);
        i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_MULTIPLE_TASK | Intent.FLAG_ACTIVITY_NO_ANIMATION);
        i.putExtra(QuickAddActivity.EXTRA_ACTION, action);
        return i;
    }

    /**
     * A widget's add button: the quick-add window where it can take the
     * action, else the app on its form, as every add button did
     * before. `inApp` is a quick-add widget's "Open LifeLog instead" setting.
     */
    static PendingIntent addButton(Context c, String action, int requestCode, android.net.Uri data, boolean inApp) {
        if (inApp || !quickReady(snapshot(c), action)) return openAppOn(c, action, requestCode, data);
        Intent i = quickIntent(c, action);
        if (data != null) i.setData(data);
        return PendingIntent.getActivity(c, requestCode, i, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }

    /** The same for a tap that arrives as a broadcast (a list's heading on the to-do widget). */
    static Intent addIntent(Context c, String action) {
        return quickReady(snapshot(c), action) ? quickIntent(c, action) : launch(c, action);
    }
}
