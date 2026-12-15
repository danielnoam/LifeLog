# The LifeLog bridge

How any AI reads and edits LifeLog: an MCP server, the same tools as a
command, and a guide to the data. It runs on your computer with Node 18 or
newer, needs nothing installed, and works on the same `lifelog.json` your
phone and the web app sync. A change it makes reaches your devices on their
next sync, merged in like another device's save.

It runs the app's own code (`src/`) rather than a copy of it. An item is
cleaned by the app's sanitizers, a recurring bill's charges come from the
app's `planCharges`, a habit's streak from `streakOf`. Update the code and
the bridge knows what the app knows.

## Connect it to your data

The bridge needs a GitHub token that can read and write your data repo.

**The quick way:** use the app's setup link. In LifeLog open Settings → Sync
→ Add another device, press Copy, and put the link in
`~/.lifelog-bridge/config.json` (or `LIFELOG_LINK`):
`{ "link": "https://…/#t=…" }`. It carries the same token and repo your
devices use, so it works at once. The catch is that it's the same token: the
AI can do whatever your phone can, and revoking it disconnects everything.

**The safer way:** a token for the bridge alone. Make a fine-grained token on GitHub (Settings → Developer settings →
Fine-grained tokens) with access to **only** `lifelog-data`, and the
permission **Contents: Read and write**. Then either:

- put it in `~/.lifelog-bridge/config.json`:
  `{ "token": "github_pat_…", "owner": "you", "repo": "lifelog-data" }`
- or set `LIFELOG_TOKEN` (and `LIFELOG_REPO=you/lifelog-data`) in the
  environment the AI starts it with.

`owner` defaults to the token's account, `repo` to `lifelog-data`, `path` to
`lifelog.json`, and `branch` to the repo's default. To work on a local copy
instead (a backup, or to try things out), set `LIFELOG_LOCAL_FILE` to its
path. `LIFELOG_CONFIG` points at a different config file, and
`LIFELOG_STATE_DIR` at where the undo history is kept (default
`~/.lifelog-bridge`), and `LIFELOG_CLIENT_NAME` names the AI in History.

## Use it

**An MCP client** (Telemachus, Claude Desktop or Code, Cursor, ...): a stdio
server with the command `node` and the argument
`<path to LifeLog>/bridge/mcp.js`. For Claude Code:

```
claude mcp add lifelog -e LIFELOG_TOKEN=github_pat_… -- node /path/to/LifeLog/bridge/mcp.js
```

**Anything that runs commands** (Codex, a script, a shortcut):

```
node bridge/cli.js                                  # every tool and its options
node bridge/cli.js spending --start_date 2026-09-01 --group_by month
node bridge/cli.js add_expense --amount 42 --category Food --note "Lunch"
```

The guide to the data is `DATA.md`, also served to MCP clients as the
resource `lifelog://guide` and by the tool `lifelog_guide`.

## The tools

Reading: `lifelog_overview` (start here), `lifelog_guide`, `lifelog_search`,
`lifelog_get`, `lifelog_timeline`, `lifelog_backlog`, `lifelog_pick` (a
random title, as the Backlog's Pick sheet draws), `lifelog_notes`,
`lifelog_expenses`, `lifelog_spending`, `lifelog_recurring`,
`lifelog_bill_suggestions` (expenses logged by hand that look like a bill),
`lifelog_import_skips` (what each import remembers you left unticked),
`lifelog_month_pace` (this month so far against a usual month),
`lifelog_habits`, `lifelog_accomplishments`, `lifelog_boards`,
`lifelog_watchlist` (the Ledger's watched stocks and ETFs,
their targets and pins, with prices when the app has a Tiingo key),
`lifelog_stats` (the Timeline's Stats, a year in numbers),
`lifelog_habit_insights`, `lifelog_habits_left` (what's still to do today
and this week, month and year), `lifelog_upcoming` (what's coming out from the
backlog), `lifelog_calendar` (a month or a day as the calendars on the Timeline and Home show it: finished, open tasks, releases; not Google Calendar's events, which stay on the device), `lifelog_calendar_ics` (an .ics calendar of what's dated ahead, as Settings → Import & export → Calendar saves it), `lifelog_sync_space` (room used and left in the GitHub data repo, and what takes it, as Settings → Sync → Space on GitHub shows it), `lifelog_home` (what the Home tab shows: in progress, coming up,
the scratchpad, the pinned notes, the Year so far card and the Ledger card), `lifelog_hardcover` (the two-way Hardcover sync: its category and the linked books by state), `lifelog_waypage` (the reading log from Waypage: what's being read there, what it finished, the review list, what's kept out), `lifelog_waypage_unlink` / `lifelog_waypage_allow` (stop Waypage changing a book, or let a kept-out one back), `lifelog_trello` (the Trello connection: which Trello lists come in, as a board's task list or one each, and what ticking does to a card), `lifelog_task_section` (move a task to another section of its list: on a Trello board, its card to another Trello list), `lifelog_note_images` (a note's images, sent back as pictures), `lifelog_note_links` (a note's [[links]] and the notes linking to it), `lifelog_templates` / `lifelog_set_template` / `lifelog_add_note_from_template` (note templates), `lifelog_board_images` (a drawing board's pictures, the same way), `lifelog_link_board_text` (link a board's text to a note or board), `lifelog_add_to_board` (a card of a note or task, a player or a Home panel on a board), `lifelog_new_board` (an empty board), `lifelog_board_elements` (every shape, line and text on a board, with ids, places and styles), `lifelog_draw_on_board` (rectangles, ellipses, lines, arrows stuck to shapes, and text), `lifelog_edit_board_elements` / `lifelog_delete_board_elements` (move, restyle, rewrite, lock or delete them).

Changing: `lifelog_add_expense`, `lifelog_add_timeline_entry`,
`lifelog_add_backlog_item`, `lifelog_finish_backlog_item`,
`lifelog_set_progress` (an episode count; AniList gets it at the app's
next sync),
`lifelog_add_note`, `lifelog_add_note_image` (a picture from a file or
base64, kept beside the data like the app's), `lifelog_set_scratchpad`,
`lifelog_pin_note` (pin a note to Home, or unpin it), `lifelog_waypage_review` (answer a Waypage review row: same, add or never), `lifelog_update_list`,
`lifelog_add_task` / `lifelog_update_task` (a checklist's task with its description, priority, date, time, repeat, reminder, deadline, category or subtask; tick, move to another list, move a Trello card's subtask under another card), `lifelog_tasks` (open dated tasks: overdue, today, the week),
`lifelog_mark_habit`,
`lifelog_fill_habit` (a range or list of past days: done, a value each, or a total spread over them),
`lifelog_merge_habits`, `lifelog_append_note` (add to a note without resending it),
`lifelog_move_to_backlog` (a timeline entry back to the backlog or In progress),
`lifelog_update_expenses` (many expenses at once by filter, with a dry run),
`lifelog_split_expense` (one expense spread over months),
`lifelog_update_item`, `lifelog_delete_item`,
`lifelog_add_accomplishment`, `lifelog_update_accomplishment`,
`lifelog_delete_accomplishment`, `lifelog_rename_category`,
`lifelog_edit_recurring_charge`, `lifelog_pause_recurring`,
`lifelog_update_board`, `lifelog_delete_board`, `lifelog_watch_ticker`,
`lifelog_update_ticker`, `lifelog_unwatch_ticker`, `lifelog_add_pin`,
`lifelog_update_pin`, `lifelog_delete_pin`, `lifelog_add_buy`,
`lifelog_update_buy`, `lifelog_delete_buy`, `lifelog_add_habit`, `lifelog_add_recurring`,
`lifelog_make_bill_recurring`, `lifelog_dismiss_bill_suggestion`,
`lifelog_unskip_import`,
`lifelog_add_category`, `lifelog_delete_category`, `lifelog_merge_categories`,
`lifelog_add_subcategory`, `lifelog_rename_subcategory`,
`lifelog_delete_subcategory`, `lifelog_batch` (several
changes saved, and undone, as one), `lifelog_undo`.

Every change is checked first: categories and projects must exist, and the
result must be something the app itself would keep, or it's refused with the
reason. `lifelog_undo` reverses the last change made through the bridge on
this computer, and won't overwrite an edit made since without `force`.

Every change is a commit named `LifeLog bridge (<AI>): <what it did>`.
The AI is the MCP client's own name (set `LIFELOG_CLIENT_NAME` to choose
it). The app's Settings → History lists these with the AI's name, and its
Undo takes back that one change from any device.

What it never does: show your settings (they hold API keys), or draw on a
board.

## Files

- `mcp.js`: the MCP server (JSON-RPC over stdio, no SDK).
- `cli.js`: the same tools as a command.
- `tools.js`: the tools themselves, one table for both.
- `store.js`: reading and saving the files (`lifelog.json`, and
  `boards.json` and `investments.json` beside it), on GitHub or local, and the
  undo history.
- `load.js`: loads the app's own modules into Node.
- `DATA.md`: every collection and field.

Tests: `node test/bridge.test.js` (part of `node test/run-all.js`).
