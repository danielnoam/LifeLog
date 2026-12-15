# LifeLog's data

Everything LifeLog keeps is one JSON document, `lifelog.json`, in the user's
private GitHub repo (normally `<owner>/lifelog-data`). Every device and the
bridge read and write that one file. A device folds in another's save with a
three-way merge keyed on each item's `id` and `updatedAt`, so an item must
keep its `id` forever, and any change must give it a fresh `updatedAt`. The
bridge does both for you.

General rules:

- Dates are `YYYY-MM-DD` in the user's local time. Timestamps (`createdAt`,
  `updatedAt`, `doneAt`) are ISO 8601 in UTC.
- Ids are short strings like `emuu940cfj78y`. Never reuse or change one.
- `category` and `project` hold a **name**, not an id. They must match an
  existing category or project exactly, which is why tools ask for names from
  `lifelog_overview`.
- Money: `amount` is always in the **home currency** (`settings.currency`,
  default ILS). Something paid in another currency also keeps `currency`,
  `fxAmount` (what was paid in it) and `rate` (home currency per one unit),
  and `amount` is `fxAmount × rate`. All three or none.
- Fields this list doesn't mention may be present: a newer app version wrote
  them. Leave them as they are.
- The top level also holds `version` (the format, 1), `appVersion` (the
  newest app build that has written the file), `exportedAt` (when it was
  last saved) and `settings`.

## Timeline (`entries`)

What was done or finished, filed under a month. A game, book, show, trip,
event or anything else, by category.

- `id`, `createdAt`, `updatedAt`
- `title`: what it was.
- `category`: a name from `categories`.
- `year`, `month` (1-12): the month it's filed under, where it finished.
- `date`: the same month as `YYYY-MM`. Always `year` and `month` together.
- `day`: optional, the day of the month it finished (1-31). Saved since
  0.281.0 but not shown anywhere yet; older entries don't have one.
- `startYear`, `startMonth`: optional. A span that began in an earlier month.
- `startedAt`: optional `YYYY-MM-DD`, the day it was started (carried over
  from the backlog, or picked in the entry's Started field).
- `rating`: optional, 1 to 5 stars.
- `notes`: optional text.
- `coverUrl`, `mediaId`, `mediaSource`, `length`, `genres` (up to 4): what a
  media lookup filled in (cover art, the source's id, how long it is).
- `author`: optional, a book's author. A books lookup (Open Library, Google
  Books, Hardcover) fills it in; the user can type one too.
- `overrides`: values the user set by hand over a lookup's (`cover`,
  `length`, `author`). An author typed by hand has `author: true` here, and
  a lookup then neither replaces it nor ignores it: it searches with it.
- `externalRating`: optional, the lookup source's own score with the
  source named after it ("84 Metacritic", "7.8 TMDB", "85% AniList",
  "4.2 OL" for Open Library, "8.1 Jikan" for MyAnimeList). Carried over
  from the backlog item it was finished from, or set by the entry sheet's
  sync. Shown as a pill on the sheet's cover.
- `hltb`: optional, a Steam game's How Long to Beat times in minutes:
  `story` (main story), `extras` (main + extras), `complete`
  (completionist), `url` (the game's HLTB page) and `at` (`YYYY-MM-DD`,
  when they were last asked). From Augmented Steam's API, by Steam App ID.
  When it has a `story` time, `length` is that time ("32 hrs", "53½ hrs")
  unless the length is pinned. An `hltb` with only `at` means nothing was
  known that day. Where How Long to Beat has nothing, or the game came from
  IGDB with no Steam App ID (`mediaSource: "igdb"`), the times are IGDB's
  time-to-beat instead (hastily, normally, completely as `story`, `extras`,
  `complete`), marked `from: "igdb"`, with `url` the game's IGDB page.
- How long something is counts in its own unit, never converted
  (`lengthKey` in src/backlog.js): HLTB's `story` time, else the hours,
  pages, episodes, chapters, volumes or seasons read out of `length`.
  Short, Medium and Long (the Pick sheet's chips, `lifelog_backlog` and
  `lifelog_pick`'s `length`) cut each unit on its own: up to 5 hrs, 250
  pages, 13 episodes, 50 chapters, 5 volumes or 1 season is short; 25 hrs,
  500 pages, 40 episodes, 200 chapters, 20 volumes or 5 seasons and up is
  long; no length known is neither.
- `reviews`: optional, a Steam game's scores out of 100, from the same
  place: `opencritic` and `metauser` (Metacritic's user score), each
  `{ score, verdict?, url? }`.
- `backlogAddedAt`: when it was added to the backlog, if it came from there.

## Backlog (`backlog`)

Things to play, read, watch or do next.

- `id`, `createdAt`, `updatedAt`
- `title`, `category` (a name from `categories`), `notes`
- `author`: optional, as on a timeline entry.
- `priority`: 1 when starred; starred ones come first.
- `bought`: true when already owned.
- `priceAlert`: a price in US dollars for a Steam game; the app says when
  GG.deals' retail price is at or under it (a toast, and a notification on
  a phone). Only meaningful with a `mediaSource` of `steam`.
- `dropped`: true when given up on. Kept, but out of the way.
- `startedAt`: `YYYY-MM-DD` when started (it shows as in progress).
- `pickPasses`: optional, when you passed on it in Pick (Again on the card,
  spinning again after the wheel landed on it, Home's Another), as
  timestamps, the last 9. Each pass lowers its odds in later picks and
  fades out over 30 days: its weight is 1 / (1 + p), where each pass adds 1
  on the day and nothing 30 days later. Starting it clears them.
- `progress`: episodes watched (chapters read for a manga), a whole number
  above 0, shown on an item in progress where its category's
  `showProgress` is on. `progressAt`: an ISO time, when the count last
  changed (by hand, the bridge or AniList). Set them with
  `lifelog_set_progress`. For an AniList title (`mediaSource`
  `anilist-anime` or `anilist-manga`) the app's two-way sync (0.292.0)
  sends the count to AniList and takes AniList's: the side that changed
  since the two last agreed wins, both changed means the newer time wins,
  and with no time to go by the higher count does. The same goes for
  status: Planning is a plain backlog item, Watching is started, Completed
  is a timeline entry, Paused and Dropped are `dropped`.
- `hltb`, `reviews`: as on a timeline entry, for a Steam game (or an IGDB one, times only).
- Filled in by media lookups (`mediaSource` names the source: `rawg`,
  `igdb`, `hardcover`, `steam`, `tmdb-movie`…): `coverUrl`, `mediaId`, `mediaSource`,
  `summary`, `releaseYear`, `externalRating`, `length`, `genres`.
- Release dates, from lookups: `releaseDate`, `releasePrecision` (how exact
  the date is), `releaseStatus`, `nextAt` and `nextLabel` (the next episode
  or part), `earlyAccess` (true for a game in early access).
- How far a show or manga has run, from TMDB, AniList or Jikan: `airing`
  (`upcoming`, `airing`, `between` = this season is out and another is
  coming, `finished`, `hiatus`, `cancelled`), `episodesOut` and
  `episodesTotal` (numbers; chapters for a manga; the total only when the
  source knows it), `airingSeason` (TMDB only: the season those two count).
  A show is "fully out" when `airing` is `finished`, `cancelled` or
  `between`.
- `overrides`: values the user set by hand over a lookup's (`release`,
  `cover`, `rating`, `length`, `author`).
- Read in Waypage (0.313.0): `waypageId` (the item's id in Waypage's
  reading activity), `waypageProgress` (0 to 1, how far it's read there) and
  `waypageChapters` (`{ read, total }`, for a serial or an audiobook with
  chapters). The app sets them; an AI leaves them alone. Finishing it in
  Waypage moves it to the timeline by itself, and the entry keeps
  `waypageId`.

Finishing an item moves it to the timeline: a new entry with the same title
and category, its notes kept, and the backlog item removed
(`lifelog_finish_backlog_item`). Moving an entry back to the backlog keeps
its notes too.

## Categories (`categories`, `financeCategories`, `noteCategories`)

Three separate lists of the same shape: `categories` for the timeline and the
backlog, `financeCategories` for expenses and recurring bills,
`noteCategories` for notes.

- `id`, `name`, `color` (`#rrggbb`), `createdAt`, `updatedAt`
- A timeline category (`categories` only) can also hold what its items
  offer. `showInProgress` false hides starting them (In progress) and
  `showBought` false hides marking them bought; both are absent when on.
  `showAuthor` is `true` or `false` once set; absent, an author shows when
  the category's lookup source (`settings.mediaCategorySources`) is
  `openlibrary` or `googlebooks`. `showProgress` (0.292.0) works the same
  way: absent, the episode count shows when the lookup source is
  `anilist-anime` or `anilist-manga`. Off only hides: an item keeps its
  `author`, `bought`, `startedAt` and `progress`.
  `lifelog_rename_category` sets them.
- An expense category (`financeCategories` only) can hold subcategories:
  `subs`, a list of `{ id, name, createdAt, updatedAt }` (Games and Books
  under Entertainment). Names are unique within their category only. One
  level: a subcategory holds none. Two devices' subs merge one by one, and
  two of the same name fold into the older. Change them with
  `lifelog_add_subcategory`, `lifelog_rename_subcategory` and
  `lifelog_delete_subcategory`, not by editing `subs`.
- A note category (`noteCategories` only) can hold `tags`: the tags a
  note, checklist, quote or board made in it starts with (only when it's
  made; moving one in later adds none). `lifelog_category_tags` sets them.

Renaming one renames it on every item that uses it: a timeline category on
entries and backlog items (and its lookup source in
`settings.mediaCategorySources` and `mediaCategoryFallbackSources`, which
are keyed by the category's name), an expense category on expenses,
recurring bills and their one-off charges, a note category on notes and
boards. The `id` stays put. `lifelog_rename_category` does this (and changes colours); don't
rename by editing items one at a time.

## Notes (`notes`)

Newest first. Three kinds:

- `kind` absent: a text note. `text` is Markdown, `title` optional.
- `kind: "list"`: a checklist, whose items are tasks. `items` is a list of
  `{ id, text, done?, doneAt?, updatedAt? }` plus any of these task fields,
  each absent unless set: `note` (description, Markdown), `priority` (1
  high, 2 medium, 3 low), `date` (YYYY-MM-DD), `time` (HH:MM, only with a
  date), `repeat` (`{ every, unit: day|week|month|year, days?, fromDone? }`,
  only with a date; `days` are weekdays, 0 = Sunday, for a weekly one on
  certain days; `fromDone` counts the next date from the tick), `remind`
  (minutes before the date and time; an all-day task counts from 09:00),
  `deadline` (YYYY-MM-DD), `category` (a note category; none means its
  list's), `tags` (see Tags below), `ticks` (when a repeating task was
  ticked, kept for later and not shown). Ticking a repeating task doesn't
  finish it: its date moves to the next one, its deadline with it.
  Items don't nest (0.318.0): the list is the task and its items are its
  subtasks. A `parent` left by 0.317.0 is dropped and the item stays where
  it is. `text` on the note is the list's title, and a list has no `title`.
  An item keeps any other field it carries, so write back an item as you
  read it.
  The list itself is a task too (0.318.0): the note can carry `note`
  (its description), `priority`, `date`, `time`, `repeat`, `remind`,
  `deadline`, `ticks`, `done` and `doneAt`, as on an item. Ticking the
  list ticks all its items; ticking a repeating list moves its date on and
  unticks its items. A ticked list with a row unticked or added is no
  longer done (`done` goes). A dated list shows as one row in `lifelog_tasks`.
  `lifelog_add_task`, `lifelog_update_task`, `lifelog_list_task` (the
  list's own fields) and `lifelog_tasks` do this the app's way.
- `kind: "quote"`: `text` is the quote, with optional `author` and `source`.

Fields: `id`, `createdAt`, `updatedAt`, `editedAt` (when the text last
changed), `kind`, `text`, `title`, `category` (optional, from
`noteCategories`), `fav` (true when favourited), `pinned` (true when pinned
to the Home tab; it stays in the Notebook too, `lifelog_pin_note`), `items`,
`author`, `source`, `tags`, `template` (true on a template: the app
offers it when a new note or checklist is made and fills `{{date}}`,
`{{weekday}}` and `{{time}}`; templates stay out of the Notebook's other
chips, tasks, Home, widgets and the recap; `lifelog_templates`,
`lifelog_set_template`, `lifelog_add_note_from_template`).

Links (Nov 2026): `[[Title]]`, `[[Title#Heading]]` or `[[Title|shown
words]]` in a note's text links to the note with that title (a checklist's
name; a text note's title or first line) or else the board with that name,
ignoring case. Links aren't stored; they're read from the text each time,
and the reader shows "Linked from" for the notes that link to it
(`lifelog_note_links`). Markdown tables (`| a | b |` rows under a `|---|`
line) show as tables.

### Tags

`tags` is a list of words on a note of any kind, a task, or a board
(`boards.json`), absent when empty. Tags cut across categories and kinds;
a thing has any number (up to 30, each up to 40 characters, no commas, no
leading `#`). Two tags that differ only in case are the same tag; the first
spelling is kept. A tag exists while something carries it, or while it's
in `settings.tagNames` (0.318.0: tags made with the Notebook's "+" before
anything carries them). In the Notebook a tag chip (or `#tag` in the search
box) shows everything with any of the chosen tags; a checklist shows when
one of its tasks has one. `lifelog_tags` lists them, `lifelog_tag` adds or
takes them off one thing, `lifelog_rename_tag` (onto an existing tag merges
them) and `lifelog_delete_tag` work everywhere at once, and
`lifelog_notes`/`lifelog_boards` take `tag`.

Images (0.297.0) are never inside the data. A text note shows one as a line
of its own in `text`: `![alt](lifelog-img:<id>)`, where `<id>` is the file
name (`k3j2….jpg`, or `.png`/`.gif`/`.webp`). The file is `images/<id>` on
the data repo's own `lifelog-images` branch (a local copy keeps it in
`images/` beside `lifelog.json`). The app shrinks a picture to 1600px on its
long side before keeping it. Settings → Notebook → Images in notes → Clean
up drops every file no note points at and starts that branch's history
over. Two other forms can be in a note's text: `![[name.png]]` (Obsidian's
embed) or a relative path is an image an import couldn't find, and an
`https://` address is shown as a link and never fetched.
`lifelog_note_images` lists a note's images and sends the kept ones back
as pictures; `lifelog_add_note_image` adds one.

## Expenses (`financeEntries`)

One-off spending. The Ledger also counts the charges recurring bills make;
those aren't stored here (see below).

- `id`, `createdAt`, `updatedAt`
- `date`: `YYYY-MM-DD`.
- `amount`: in the home currency, always positive.
- `category`: a name from `financeCategories`.
- `subcategory`: optional, the name of one of that category's `subs`.
  Absent means the category alone. Every total by category includes its
  subcategories; `lifelog_spending` splits them with `group_by:
  "subcategory"`. Moving an expense to another category drops it.
- `note`: optional, what or where.
- `project`: optional, a name from `projects` (a trip, a renovation).
- `currency`, `fxAmount`, `rate`: when paid in another currency.
- `rateConfirmed`: true once the user has checked the rate against the real
  charge (the Ledger's Convert).

## Recurring bills (`recurringExpenses`)

Rent, subscriptions and the like: a plan that charges on a schedule. Its
charges aren't stored; they're worked out from the plan (`planCharges` in
src/finance.js), which is how the bridge's spending totals include them.

- `id`, `createdAt`, `updatedAt`
- `startDate`: the first charge. `endDate`: optional, the last.
- `interval`: `weekly`, `monthly` or `yearly`.
- `chargeDay`: a monthly plan's day of the month when it isn't the start
  date's (a 31st falls on the month's last day).
- `chargeWeekday`: a weekly plan's weekday (0 = Sunday) when it isn't the
  start date's.
- `chargeMonth` with `chargeDay`: a yearly plan's month (1-12) and day when
  they aren't the start date's (29 February falls on the 28th in other years).
  The first charge is the first time that date comes round on or after the
  start.
- `amount`: per charge, in the home currency. `category`, `subcategory`,
  `note`, `project`, as on an expense; every charge carries them.
- `currency`, `fxAmount`, `rate`: billed in another currency; `rates` holds a
  rate frozen per charge date (`{ "YYYY-MM-DD": rate }`).
- `overrides`: per charge date, `{ amount?, fxAmount?, note?, skip? }`. A
  skipped charge counts for nothing.
- `pauses`: `[{ from, to? }]`, ranges with no charges (`to` absent means
  paused from then on).

Change one charge with `lifelog_edit_recurring_charge` and pause or resume a
bill with `lifelog_pause_recurring`, rather than writing `overrides`,
`rates` or `pauses` by hand: a charge of a bill whose price changed belongs
to the older plan in its chain, which those tools find.
- `extras`: one-off charges on the same bill, outside its schedule:
  `[{ id, date, amount, note?, category?, subcategory?, currency?, fxAmount?, rate? }]`.
  `subcategory` only with `category`; without one the charge takes the
  bill's category and subcategory.
- `prevId`: the plan this one replaced when the price or schedule changed.
  A bill's history is a chain of plans; the Ledger shows only the last one.
- `combinedWith`: an old way of grouping bills (0.228.0 to 0.231.0), dropped
  on load. Never write it.

## Projects (`projects`)

Groups of expenses, like a trip: `id`, `name`, `color`, `createdAt`,
`updatedAt`. Expenses and bills point at one by `name`; renaming a project
(`lifelog_rename_category`, kind `project`) carries them with it.

## Habits (`habits`)

- `id`, `createdAt`, `updatedAt`
- `name`, `color`, `order` (position in the list)
- `cadence`: `"daily"`, or `{ days: [0-6] }` for set weekdays (0 is Sunday).
- `target`: how much counts as done in a period (default 1): times, or
  minutes with `unit: "min"`.
- `period` (0.300.0): absent for a daily target, or `"week"`, `"month"` or
  `"year"` for a goal counted over that period ("3 times a week", any
  days). Weeks run Sunday to Saturday. A goal is always `cadence: "daily"`.
- `unit` (0.300.0): absent for times, `"min"` for a timed habit (an hour on
  a project); its marks are then minutes.
- `marks`: `{ "YYYY-MM-DD": count }`, only days with a count above 0 (for a
  timed habit, the day's minutes).
- `avoid`: true for something kept away from (no coffee). Then the marks
  count slips, and a day is kept while they stay at or under `limit`. A day
  with no mark is a kept day.
- `limit`: for an avoided habit, how many slips a day still keeps.
- `health`: Health Connect (Android) ticks it, read on the phone
  (`src/health.js`): `{ from: "steps", min }` (a tick on a day with at least
  `min` steps), `{ from: "workout", kind }` (`any`, `strength`, `running`,
  `walking`, `cycling`, `swimming`, `yoga` or `hiit`: each session counts
  one, or its minutes on a timed habit) or `{ from: "sleep", hours }` (a tick
  on a night of at least that many hours, counted on the morning it ends;
  minutes on a timed habit). Never on an avoided habit. What it added to each
  day is in `settings.healthConnect`. `lifelog_health` shows the links and
  `lifelog_health_link` sets one.
- `startedAt`: the first day it counts. `archivedAt`: the day it stopped.
  Marks before `startedAt` are kept but don't count, so the bridge's
  `lifelog_mark_habit` and `lifelog_fill_habit` move the start back to the
  earliest day they fill.

A streak counts consecutive due days kept; a day the habit isn't due doesn't
break one, and today not done yet doesn't either. For a goal it counts
periods met in a row, and the current period only adds once it's met.
`lifelog_fill_habit` fills in the past in one go: every due day done, a
value each day, or a total ("100 hours") spread evenly over a range or a
list of days, leaving days that already have something unless told to
overwrite.
`lifelog_habits_left` lists what's still open today and this week, month and
year, the way the Habits page's Left to do panel does.

## Accomplishments (`accomplishments`)

The timeline's year highlights, by year: `{ "2026": [ ... ] }`. Each has
`id`, `text`, `notes` (optional), `createdAt` and `updatedAt`. `__year`
exists only inside the merge. A year with none left is removed. Read them
with `lifelog_accomplishments`; add, edit (or move to another year) and
delete with the `lifelog_*_accomplishment` tools.

## Settings (`settings`)

Synced preferences. The bridge never shows these to an AI (the scratchpad
excepted, below), because
`mediaKeys`, `steam` (proxy URL, SteamID64 and the Web API key),
`anilist` and `stremio` hold API keys and account names. The one
that matters for data is `currency`, which `lifelog_overview` gives. The
Export JSON and the phone's Documents copy carry `mediaKeys`,
`steam.apiKey` (0.260.0) and `anilist.token` (0.292.0) blanked; the synced
file has them. `anilist` holds `userName`, `animeCategory`,
`mangaCategory`, `autoSyncDays` ("0" never, "open" every time the app
opens, or days between syncs), and for sending changes back `clientId`,
`token` (an AniList access token, a year long) and `connectedAt` (when it
was pasted; titles added after it are added to AniList too).
`stremio` (read-only Stremio sync) holds `email`, `authKey` (the key
Stremio sends back for a sign-in; the password is never kept; blanked in
exports, and it can change anything on the Stremio account),
`movieCategory` and `showCategory` ("" is don't import), `autoSyncDays`
(as AniList's; an automatic check only offers a review) and
`connectedAt`. The sync never writes to Stremio. What it brings in is
ordinary backlog items and timeline entries, matched to TMDB
(`tmdb-movie`/`tmdb-tv`) by IMDb id when there's a TMDB key.

`healthConnect` holds `filled`: per habit id, per day, `[added, read]`:
what Health Connect added to that day's mark and the count it read there.
A day's mark is what was ticked by hand plus what it added; the first time a
day is read, hand ticks up to its count are taken as the same sessions, so
nothing counts twice. Unlinking a habit takes its `added` back out. The
health readings themselves stay on the phone and never sync.

`waypage` (0.313.0) is the reading log from Waypage (`src/waypage.js`):
`repo` ("owner/waypage-data"), `token` (a fine-grained GitHub token with
Contents: Read-only on that repo; blanked in exports like the others),
`connectedAt`, `kinds` (Waypage's kind, `book`, `audiobook`, `comic`,
`serial` or `article`, to the category it fills; "" leaves that kind out),
`habit` (the id of the minutes habit its minutes fill, or ""), `minutes`
(per day, what Waypage put into that habit, so a change replaces only its
own part), `seen` and `never` (Waypage ids already brought in, or kept out
for good; something you removed isn't brought back), and `review` (Waypage
id → the item as Waypage has it, with `reason` "logged", already on the
Timeline, or "author", a backlog title with another author, and `match`,
"backlog:<id>" or "entries:<id>"). `lifelog_waypage` shows it without the
token; `lifelog_waypage_review` answers a review row. Its controls: `paused`
(true stops reading on every device), `every` ("5m", "open", "day" or
"manual"), `newMode` ("add", "ask" puts new books in `review` with reason
"new", or "none"), `startFinish` and `showProgress` (false leaves your
books' status, or their %, alone). `never` values are the book's title
when known (true otherwise); `lifelog_waypage_unlink` puts a book there,
`lifelog_waypage_allow` takes it off.

`trello` (Nov 2026) is the Trello connection (`src/trello.js`): `key` (a
Trello API key typed in, "" uses the app's own), `token` (reads and writes
every board the user can; blanked in exports like the others), `member`
(`{ id, username, fullName }`), `connectedAt`, `lists` (the Trello lists
that come in, each `{ id, name, board, boardName }`), `split` (board ids
whose lists come in as a task list each; every other board is one task
list), `tick` ("complete",
"move" to the board's Done list, or "archive": what ticking a task does to
its card), `send` (false reads only) and `mine` (true keeps only cards the
user is a member of). `lifelog_trello` shows it without the token.
A board (Nov 2026) is one task list note with id `trello-board-<board id>`,
`trello: { board, lists, cards }` (`lists`: its Trello lists brought in, in
the board's order) and `sections: [{ id, name }]` (a section per Trello
list; any task list with two or more sections draws them). Each task there
has `section`, the Trello list it's on (none: the first); changing it moves
the card (`lifelog_task_section`). The task list itself has no tick of its
own (Dec 2026). Ticking a task moves the card to the
board's Done list when it has one, unless `tick` is "archive". A board in
`split` has a task list note per list instead, with
`trello: { list, board, cards }` and id `trello-<list id>`. In both,
`cards` is the card ids it had at the last sync, so a task deleted here
archives its card. A task from a card has id
`trello-<card id>` and `trello: { card, board, base, checks, gone? }`:
`base` is what Trello had at the last sync (`name`, `desc`, `due`, `done`,
`labels`, `list`), which is how the app tells a change here from one there;
`checks` the checklist item ids its subtasks came from (a subtask moved
under another card, Dec 2026, becomes a new row there with `trello: {}`,
so the next sync deletes the old item and adds one to that card); `gone` true once
the card is archived or off the list (the task leaves the list at the next
sync, unless it was unticked here, which brings the card back). A subtask from a checklist item has
`trello: { check, checklist, base: { name, done } }`. Leave `trello` as it
is when changing a task: the app sends the change at its next sync. A new
task on such a list becomes a card; one deleted archives its card.

Hardcover, AniList, Stremio and Steam's settings may also hold the
Connections screen's What comes in: `newMode` ("ask", "add" or "none"),
`take` ({ status: false } for a list status left out) and, for Hardcover
and AniList, `send` (false stops sending changes back). Stremio's
`upNext` is { on, id, key } for the "LifeLog: Up next" add-on on the proxy
worker: `id` is its secret address, `key` lets LifeLog change the row
(blanked in exports).

`hardcover` (two-way Hardcover sync, `src/hardcover.js`) holds `category`
(the one category kept in step with the Hardcover library, "" for off),
`autoSyncDays` ("open", days, or "0" for by hand), `connectedAt` (books
added after it are sent to Hardcover; older ones aren't) and `username`.
The token is `mediaKeys.hardcover`. A book is linked by `mediaSource`
"hardcover" + `mediaId` (its Hardcover slug): Want to Read is a backlog
item, Currently Reading a started one, Did Not Finish a dropped one, Read
a Timeline entry. Starting, finishing or dropping a linked book with the
other tools reaches Hardcover at the app's next sync. `importSkips.hardcover`
lists "hardcover:<slug>" keys kept out. `lifelog_hardcover` shows it.

`scratchpad` (0.306.0) is the Home tab's scratchpad, one string of free
text, absent when empty; `lifelog_home` reads it and `lifelog_set_scratchpad`
writes it. Two devices editing it at once resolve as any setting does: the
newer save wins.

Keys: `scratchpad`, `currency`, `timelineSort`, `ledgerSort`, `backlogSort`,
`mediaCategorySources`, `mediaCategoryFallbackSources`, `mediaKeys`, `steam`,
`anilist`, `waypage`, `stremio`, `releases`, `importSkips` (per import source, the `source:id`
keys of items left unticked in a review, so they stay hidden next time;
since Nov 2026 each may end in `#<state>`, where the title was when
skipped: a count, or `done`. It's offered again once it moves past that,
see src/skips.js, `lifelog_import_skips` and `lifelog_unskip_import`;
`bills` (0.309.0) holds the `category|note` keys of hand-logged bills
answered Not a bill, so the Ledger stops suggesting them),
`tagNames` (saved tag names, see Notes → Tags),
`updatedAt`, `imagesCleanedAt` (when images in notes were last cleaned up;
a device that sees a newer one uploads again any image of its own the
clean-up dropped), `weekStart` and `dateFormat` (0.301.0, Settings →
Appearance → Dates; absent until chosen). `weekStart` is the weekday a week
starts on, 0 Sunday (the default), 1 Monday or 6 Saturday: weekly habit goals,
habit grids, the Timeline calendar and the widgets count weeks from it, and so
do the bridge's habit tools. A Saturday week also makes "Weekdays" Sunday to
Thursday and "Weekends" Friday and Saturday. `dateFormat` is how the app
writes a date: "dmy" ("3 Nov 2026", the default), "mdy" ("Nov 3, 2026"),
"dmy-num" ("03/11/2026"), "mdy-num" ("11/03/2026") or "iso" ("2026-11-03").
Stored dates never change shape, and the bridge keeps writing "3 Nov 2026" so
an AI never has to guess which number is the month. `steam.gameTimes` is "off", or how many days a Steam game's How Long to
Beat times stay fresh before they're asked again: "1", "3", "7" or "30"
(the default). "on", from 0.282.0–0.282.2, means "30". Old files may still carry `monthOrder`,
`monthMinWidth` and `monthMaxWidth`, which the app drops or moves on load.

`keys` (Settings → Keyboard) holds only the keyboard shortcuts changed from
their defaults, absent when none are: `binds` maps an action (`add`,
`search`, `settings`, `help`, `noteMode`, or `tab:<view>`) to its keys, at
most two, each a combo of physical keys such as "KeyF", "Ctrl+KeyE" or
"Shift+Slash" (an empty list turns it off); `otherMode: false` turns off
Shift with a tab's key, `hints: false` the Shift-held tab keys. Tabs default
to their place in the bar ("Digit1" for the leftmost). The bridge doesn't use it.

## Boards (`boards.json`)

The Notes tab's drawing boards, in a file of their own beside
`lifelog.json` (so drawing never slows a save), written compact:
`{ "boards": [ ... ] }`. Each board has `id`, `name`, `createdAt`,
`updatedAt`, `elements`, and optionally `category` (a note category's name),
`tags` (see Notes → Tags) and `fav` (starred). `scratch: true` marks the Home scratchpad's board in
Board mode: the app keeps it out of the Boards list and the feed until Keep
as a board removes the flag (`lifelog_update_board` with `keep`). Elements are strokes, shapes and text
(`{ id, t: "text", text, x, y, ... }`); a filled shape has `f`, and one
brought in from Excalidraw with a solid fill also `fc`, its fill colour. A picture is
`{ id, t: "img", x, y, w, h }` with `a` (its angle, radians) when turned and
`cr` (`[x, y, w, h]`, fractions of the picture) when cropped, and one of:
`img`, the id of a picture kept on the `lifelog-images` branch like a
note's; `url`, an https web picture the app shows from its address every
time and never keeps; or `miss`, the file an Excalidraw import couldn't
find among the files picked (a dashed box until Find in folder).
Any element can also have (Nov 2026) `lk: true` (locked: it can't be
moved, turned, resized, erased or deleted until unlocked), `gp` (a group
id; picking one picks every element with it) and `ln` (`"note:<id>"` or
`"board:<id>"`, a link the element's icon opens). A line or arrow can stick
to shapes: `b1` (its start) and `b2` (its end) are `{ id, fx, fy }`, the
element it sticks to and the point on that element's box by fractions, so
the end follows when the shape moves. A line or arrow can also have `ah`,
its arrowheads (`"none"`, `"end"` or `"both"`; left out, an arrow has one at
the end and a line none) and `ds: true` (a dashed line; the heads stay
solid). Colours are `"ink"` (the theme's text colour) or a hex; `sw` is the
width (2 thin, 4 medium, 8 bold), and a text's size (small, medium, large)
unless it has `fs`, its size in pixels after a resize. The text on a board is found by the
app's search and the Notebook's search box. Live elements show HTML
over the drawing: `{ t: "card", ref, item }` shows the note, quote or tasks
list with id `ref` (or with `item`, one task in it) as it is now, ticked
and edited in place; `{ t: "embed", url }` is a YouTube, Spotify or
SoundCloud player that loads nothing until tapped; `{ t: "panel", kind }`
is one of Home's sections (`progress`, `upcoming`, `scratchpad`, `pinned`,
`ledger`, `invest`, `calendar`, `pick`, `year`). Each has `x`, `y`, `w`,
`h`, and `x2`, `y2` (its far corner, so an older build draws a line rather
than failing); `lifelog_add_to_board` adds one.

`lifelog_boards` lists the boards with their text and picture count;
`lifelog_board_elements` lists every element on one board with its id,
place and style; `lifelog_board_images` sends a board's pictures.
`lifelog_new_board` makes an empty board; `lifelog_draw_on_board` draws
rectangles, ellipses, lines, arrows (stuck to shapes with `from`/`to`) and
text, a shape's `label` being a text grouped with it;
`lifelog_edit_board_elements` moves, resizes, rewrites, restyles, locks or
unlocks elements; `lifelog_delete_board_elements` deletes them. Both take a
whole group, as the app does. Pen strokes aren't drawn by the bridge.
`lifelog_update_board` renames, files, stars or keeps a board;
`lifelog_link_board_text` links a text to a note or board; `lifelog_delete_board`
deletes one.

## Trips (`travel.json`): no longer read

The Travel tab left LifeLog in 2026-11. A `travel.json` beside
`lifelog.json` is left exactly as it was: neither the app nor the bridge
reads or writes it, and the trip tools (`lifelog_trips`,
`lifelog_add_trip` and the rest) are gone.

## Watchlist (`investments.json`)

The Ledger's Investments mode: US stocks and ETFs followed, in a file of
their own beside `lifelog.json`, written compact:
`{ "watchlist": [ ... ], "pins": [ ... ] }`. Kept apart because a build
older than it, merging `lifelog.json`, would drop a root key it doesn't
know. Prices are US dollars and are never stored in the file:
the app fetches daily closes from Tiingo with the key in
`settings.mediaKeys.tiingo` and keeps them on each device only.

- A ticker has `id`, `symbol` (upper case, like `VOO` or `BRK.B`),
  `createdAt`, `updatedAt`, and optionally `name`, `target` (a price in
  dollars you're waiting for), `targetAbove` (`true`: the target rings when
  a close is at or over it, a price to sell at; without it, at or under
  it, a price to buy at; only kept beside a `target`) and `note`. The list's order is the order
  shown. The same symbol twice (two devices adding it before a sync) folds
  into the one added first, with the other's pins.
- A pin has `id`, `watch` (its ticker's id), `date`, `createdAt`,
  `updatedAt`, and optionally `label` (what happened that day). Its price is
  the close that day, or the last one before it when the market was shut.
  A pin whose ticker is gone is dropped when the file is read; removing a
  ticker removes its pins.
- A ticker's `buys` (optional) are the buys and sales logged on it, in date
  order, each with `id`, `date`, `units` (shares, fractions allowed),
  `price` (dollars a share, as charged that day: before any later split),
  `createdAt`, `updatedAt`, and optionally `fee` (the broker's fee in
  dollars, above zero), `sell: true` and `note`. They sit on the ticker
  rather than in a list of their own so a 0.310.0 app saving the file keeps
  them. The holding is worked out at average cost, in today's shares: a
  split after a buy multiplies its shares (Tiingo's `splitFactor`, the cost
  stays the same), a sale takes shares out at the average paid, and what it
  got over that is realized. A fee adds to a buy's cost and comes off a
  sale's money. Cash dividends (Tiingo's `divCash`) pay the shares held the
  day before each, before tax; they aren't stored, they're worked out from
  the prices. Two devices each logging a buy on one ticker keep both
  (merged buy by buy).

`lifelog_watchlist` lists the tickers with their targets, notes and pins,
and with a Tiingo key their latest close, today's price so far while the
US market trades (Tiingo's IEX feed, never stored), the change over a
range, how far each is from its target, the change between pins and since
the last, and for a holding what the same money would be worth in the
S&P 500 (SPY bought with each buy's dollars on its day, sold with each
sale's), the cash dividends, fees, all in (what's held, what sales brought
and the dividends, against all paid) and, from a year in, the
money-weighted return a year. `lifelog_holdings_worth` gives what
everything held was worth month by month beside the money put in.
`lifelog_watch_ticker`, `lifelog_update_ticker`, `lifelog_unwatch_ticker`,
`lifelog_add_pin`, `lifelog_update_pin` and `lifelog_delete_pin` change them.
`lifelog_compare_pins` gives the change between any two pins, or a pin and
the latest close. `lifelog_add_buy`, `lifelog_update_buy` and
`lifelog_delete_buy` log what you bought and sold; `lifelog_watchlist` shows
the holding (and, with `ticker`, every buy).

## Not in this file

- Each device's look and layout (theme, tabs, widths) stay on that device.
- Habit reminder times are per phone.
