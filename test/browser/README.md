# Browser suites

    node test/browser/run-all.js            every suite
    node test/browser/run-all.js fxrate     one (substring match)
    node test/browser/fxrate.js             one, against a server you started
    git diff --name-only origin/main | node test/browser/affected.js
                                            the suites a PR's changes need
    node test/browser/run-all.js --only=a,b just those

A pull request runs only the suites its files need, from `areas.json`: a
shared file (or one the map doesn't know) means every suite, a feature file
means its area's suites plus the `always` list. A new suite goes into an
area or `always` there, or `test/browseraffected.test.js` fails. Main and
releases always run everything.

CI splits the suites across eight shards balanced by `durations.json`, the
seconds each took in CI (a suite not listed counts as 10). If one shard
starts finishing well after the others, re-measure from a run's logs.

`run-all.js` serves the repo on a free port and passes it down, so there is
no port to remember and no stale server to collide with. Each suite runs as
its own process: a crash takes that suite down rather than the run, and a
suite killed by the timeout can't leave `localStorage` behind for the next
one — which is how the ad-hoc scripts these grew out of used to drift.

Seed a device's data through `localStorage` ("lifelog-cache-v1") as before:
the app moves it into IndexedDB at boot (0.268.0). Read it back with
`window.LifeLogStorage.cachedCopy()`, and use `forgetCopy(page)` from
`harness.js` where a suite wants a device with no copy, since
`localStorage.clear()` no longer forgets it.

Playwright is not a dependency of this project. `harness.js` looks for it in
the usual global spots and prints how to install it if it can't find one.

## What these are for

The unit tests under `test/` cover pure logic and never touch a DOM. These
cover the things that can only be wrong in a browser, and most of them exist
because something shipped broken that no unit test could have caught:

| suite | what it pins down |
|---|---|
| `focuskeep` | a sync landing while you type keeps the field focused, the caret where it was and the words typed: Home's scratchpad (kept through the redraw) and a list's add line (a new field) |
| `syncmissing` | a copy that lost much of what was synced stops the sync and asks (Get them back, Delete everywhere, Not now), a few deletions still sync, and data of a newer format is neither merged nor written over |
| `applock` | the app lock on keel's `lock.js`: PINs set by older versions still open and are kept so an older version opens them too, wrong ones count however they're typed, Change PIN, and the current PIN asked for before it's changed, removed or the lock turned off; a setup link's token out of the address behind the lock, and asked about before it connects |
| `synctoast` | the offline warning doesn't fire while the status line says "Synced" |
| `igdbtimes` | IGDB's time-to-beat fills the game-times strip for a Steam game How Long to Beat doesn't know and for an IGDB game; nothing is asked of IGDB without its keys |
| `pollpeek` | a poll reads lifelog.json only when the folder listing says its sha moved; the error log in Settings → About |
| `recurtools` | a pasted price's currency, a monthly plan's charge day and its overrides following it, the link offer ticking only lookalikes, plans merging into one history (overlap kept as one-off charges, one row in the list), Undo putting them back, adding and deleting a one-off charge, and a merged bill as one bar in the Summary |
| `automedia` | a new title's online matches come by themselves after a pause in typing, under your own titles, in the Timeline and the Backlog; Look up hidden while adding, kept on an opened item; nothing stale lands; the View option turns it off |
| `autorates` | rates that look themselves up: on a currency or date change, never over a typed rate, quietly when the services are down, a past charge on the fallback, Look up hidden while on and back after a failure, and the View option that turns it off |
| `fxrate` | rate lookup: URLs, fallback order, date pinning, precision, and the hint's spacing |
| `bandfold` | each set-aside band folds on its own setting, and an all-one-band category still gets a bar |
| `backlogcount` | an episode count kept when an item goes back to the Backlog, shown on its row (Ep/Ch) in the rich and plain rows, and only where the category counts |
| `backlogcovers` | the Covers layout under View: the Backlog's tiles and their marks in the List's order, a folded band left out, a cover opening the item's own sheet, Pick random still the draw, Next releases' covers with their dates, 0.289.0's Covers mode landing on the List, and the Timeline's own layout with ratings |
| `gcal` | Google Calendar on the Timeline's calendar, with Google stubbed: the month fetched on its own, timed and all-day events on their days, cancelled ones left out, the event sheet and its Add to Timeline / Add as a task, the Connections screen, a phone's bars, Disconnect |
| `timelinecal` | the Timeline's Calendar layout: opening on the latest month with entries, the weekday offset, a day's cover and +N, the picked day's list and No day set, an entry opening, month steps, and names in the cells on a desktop |
| `home` | the Home tab: in the middle of the bar, a fresh start opening on it while a reload stays put, its sections and Coming up rows, the scratchpad saving and becoming a note, Pin to Home from a note's ⋯ menu, the View sheet's arrows, switches and Reset layout, dragging sections into and between floors and a full floor pushing one down, turned off in Settings, and stacking on a phone |
| `homeinvest` | Home's Investments section: You hold with the gain since buying, a row per ticker (sparkline, close, day's move, At target), a tap opening that ticker in the Ledger, the empty watchlist and Add ticker |
| `datesettings` | Settings → Dates: the week start and date format saved in the synced settings and followed by the calendar and a habit grid; the foot of Settings without the version, its ? hint only with a mouse, and ? opening the shortcuts from Settings |
| `datefaces` | date boxes (Started, Finished and every other) drawn in the chosen date format and redrawn when it changes, typing showing the box's own fields; a list note keeping its items, read-only, while selecting |
| `ledgershow` | the Ledger's project filter as a Show row: icon chips, Project and No project turning each other off, the label clearing |
| `backlogshow` | the Backlog's Show chips: Starred, Bought, Not bought, Price alert, stacking and turning their opposites off, a category without Bought kept, the label clearing, and the row only on the Backlog |
| `pick` | the Backlog's Pick sheet: one button, the draw going through everything before repeating, the category, Starred, Bought and length chips, the wheel reveal landing on the card, Start, and My list's own wheel, each remembered |
| `boardimages` | pictures on boards: an Obsidian drawing's vault picture kept on import, its web picture shown from its address, a missing one a dashed box named for its file with Find in folder, the preview drawing them from the files picked, the Image button adding one at its own shape, and images.js counting a board's pictures as used |
| `noteimages` | images in notes: added, shrunk and removed in the sheet, uploaded to the `lifelog-images` branch before the lifelog.json that points at them, fetched by a second device, Clean up keeping only what notes show and starting the branch over, a device re-uploading what another's clean-up dropped, an Obsidian note imported with its picture, Find in folder, and a re-import seen as a note you have |
| `droppedfold` | the Dropped fold, including that its rows are dimmed on the frame they appear |
| `dropdowns` | the app's own list for every select: a click, Space or a phone tap opening it (a menu on a computer, a sheet on a phone), the options in order with the current one marked, arrows + Enter, a click or a tap picking and firing change, Escape and an outside press closing it, and a select inside Settings running its own handler |
| `sorting` | every sort option means what it says at every level |
| `everymode` | the bulk bar and progress panel in all five bulk-capable modes |
| `btnaudit` | no pressable anywhere, rows and cards included, draws the browser's tap-highlight |
| `press` | a tap still visibly responds now that the highlight is gone |
| `v151`, `importkinds`, `importmodes` | import updates: what gets filled, for which kinds, and never a duplicate |
| `boards` | the drawing board: every tool with mouse and touch, resize/rotate/fill, undo, a reload, PNG/SVG/JSON out and back, History bringing a board back, the boards file, and boards.json syncing and merging against a fake GitHub |
| `notemenu` | a note's ⋯ in Read and Edit: Copy text (a note, a quote, a checklist, unsaved words), Favourite and Unfavourite sticking through a save, none on a new note, and a phone's swipe flipping Read and Edit (saving) while a vertical drag stays put |
| `notekinds` | notes' three kinds through the sheet and the cards, categories and their chips, the Types row, the sort, a list working like the old To-do panel (add, edit, delete, reorder, Clear), favourites, bulk move |
| `noteopen` | a note widget's tap opening its note, or saying it's gone; no Open items filter under Lists |
| `mdimport` | Markdown files, a PDF and a folder as notes: one row per file, an unreadable PDF saying why, a file's own category, filing the selected under an existing, new or folder category, lists from task files |
| `collections` | a collection category: its notes in the feed too, its chip marked ▦, its own page of cards by name, category chips adding up (several collections are one page of all their cards; one beside a plain category is the feed of both), the reader drawing Markdown (safe links only), Edit from there, the category sheet's switch; Boards as a kind of note, with a category and a ★; selecting in a collection and by holding a note's words; a task list's card showing and ticking its tasks, and its page ticking rows |
| `ledgersuggest` | the Ledger's suggestions: a hand-logged bill spotted (not a varying price or a bill that's already a plan), Make recurring keeping each charge's old price, Not a bill in the synced skips, Add expense taking a note's last category and leaving a hand-picked one alone, and the month-so-far card flagging only the category heading over its usual (rent not paced) |
| `subcats` | Ledger subcategories: the row's chip, sub chips after their category's narrowing to a sub and to Only the category, the folder-style picker saving and clearing a sub, the category sheet renaming, removing (asked when in use) and adding subs and carrying them to the expenses, and sub bars in By category |
| `renames` | renaming a project, an expense category or a note category carries every expense, recurring bill, one-off charge, note and board that names it |
| `invest` | the Ledger's Investments mode: a ticker added through the search (the key as a Token header on the proxy), its chart, target and note, the Range row as the only filter row, pins listed in date order with the change between them, a click on the chart pinning that day, a typed ticker looked up by name, a reload keeping it all without asking again, Undo after removing a ticker, and the setup card with no key |
| `investsearch` | the ticker sheet's search as you type: Searching… while it asks, no-match and problem lines instead of a silent empty box (no key, a turned-down key, a proxy without the search route), a typed ticker completed through the meta route when search fails, and a query asked once per session |
| `bridgehistory` | a change the AI bridge made listed in Settings → History with the AI's name (even when newer than the device's own saves), and Undo taking back just it |
| `notesheet` | a plain note's optional title, a list's items without ticks or a quick-add switch, a quote's author and source side by side |
| `todomigrate` | the To-do mode's lists become list notes: old data, whoever left the app on To-do, and an older device still adding and ticking to-dos through a fake GitHub |
| `tabio` | every tab's JSON and CSV export comes back whole through that tab's import, and the full backup through Everything |
| `match` | auto-sync asks both sources and refuses a near-miss |
| `pickspeed` | a SteamGridDB pick loads its Steam identity and RAWG cross-fill side by side, and skips RAWG's blurb when Steam's is coming |
| `igdb` | an IGDB + Steam + GG.deals pick signs in to Twitch once and lands on the Steam App ID with IGDB's play time and rating; a SteamGridDB category with no RAWG key gets IGDB's Discover lists |
| `hardcover` | a Hardcover search shows author, series and place; a pick fills author, pages, rating and blurb keyed by slug; Popular is its trending, with no Coming soon card |
| `discoverswitch` | a category with two Discover lists gets a switch in its card head, the pick is remembered per device and shows in place; one list keeps the plain source name; books sit out Coming soon |
| `keystatus` | each media key's Working / Key refused / No answer status, re-checked after an edit, and its setup link |
| `realloop` | the real bulk-sync loop feeds the progress panel live |
| `ios` | the iOS app: a newer release offered as its page rather than an APK, the QR scan without Google's module, the backup where Files shows it, a widget's lifelog:// link opening the right thing, the widgets' snapshot, Face ID, no folder import |
| `outtoday` | Out today: the card above Next releases for what's out today (not started ones), the list not repeating it, and the once-a-day sheet: shown on the first open, not again, again next day, not on an empty day, off by setting |
| `inprogress` | In progress: started from a backlog row, the sheet and the card's +, off the Backlog and onto the Timeline's card (chips apply), ↩ back, ✓ Done logging the months it took (or one month), and a reload keeping it |
| `phonebackup` | the Android app's copy in Documents/LifeLog: off until turned on, written at once and on every save, a day's copy kept for fourteen days, refused storage said out loud, and no sign of it in a browser |
| `activity` | Activity and background work: a pass shows in the pill and the sheet with its progress, a second pass on the same site waits its turn, Stop keeps what was done, a failure stays up until seen, Settings → Activity, the desktop header button, and in a faked phone app the hold/release calls, the notification's Stop and tap; a pass the app was closed on offered again (Run again, ✕), with what it did saved every 5 |
| `nytdiscover` | NYT bestsellers (0.272.0, faked): a books category's Popular card with a key, the key named without one, one request for both lists, a bestseller added through Open Library, no Coming soon card |
| `nativehttp` | Steam, SteamGridDB and GG.deals from the app with no proxy: each route reaches the address the worker would, headers and query intact, nothing else relayed, and a browser's proxy untouched |
| `projadd` | the project pill's + opens the form already on that project |
| `tabmenu` | the desktop tab menu: no flash while crossing the bar, open under the pointer from menu back to tab, swapped along the bar; a tab's number again stepping through its modes |
| `anilist` | a show's airing state on its row and in the Still airing band (folding); the AniList sync bringing in Planning, starting Watching, moving Completed off the backlog with Undo; the re-check finishing an ended show |
| `trello` | Trello lists as task lists: a picked list read with the key and token (Trello's API stood in for) into a Notebook task list with the Trello badge, a named label as a tag, a tick sent as a complete card a few seconds later, a new task sent as a card and linked, Settings listing the boards with the picked list on, the Connections line, and Sign out keeping the task list |
| `waypage` | the reading log from Waypage: reading.json read with the token (GitHub's API stood in for), a matched backlog book started with its %, a new one added in its kind's category, a finished one moved to the Timeline, articles left out, minutes on top of the habit's own, a re-read reviewed and added, Home's % badges, the ETag sent back and nothing brought in twice |

## Writing one

Assert on what the eye reads, not on the property you changed. Three visual
regressions shipped green past tests that checked a single property — the
lesson is in NOTES.md and the shape is: compare colour *and* weight *and*
geometry, sample mid-animation when the bug is a timing one, and check that
the test fails without the fix before trusting it.
| `share` | share into LifeLog (0.250.0): the three doors meet in one action; a media link opens the Backlog sheet, anything else (a Maps link too) offers item or note |
| `search` | one search across everything (0.251.0): results grouped by tab, rows opening the thing, Filter lines narrowing the tab, Escape and arrow keys |
| `letterboxd` | the Letterboxd export zip into the review: diary as dated, rated entries, watched without a diary line, the watchlist as backlog, duplicates hidden |
| `stremio` | Stremio, read only: signing in keeps the key and never the password, the library into the review (backlog, in progress with its episode count, a watched movie on the timeline finishing its backlog item) matched on TMDB, only reads sent to Stremio, a second sync with nothing new, the key left out of an export, Sign out ending the session |
| `steamowned` | Steam played-games backfill (0.253.0): the keyed owned-games route, every played game as an entry in the review, two hours or more ticked, duplicates and never-played hidden, a second run offering only what was left |
| `a11y` | screen readers and keyboards (0.254.0): every sheet a named aria-modal dialog that takes focus on open, Tab wrapping inside it, focus back to the opener, the toast's words in the live region, the tab bar a tablist the arrows move through |
| `importreview` | the review on a long import (0.255.0): years with months behind a chevron, counts on the chips, Import on screen on a phone, search and sort, the by-kind count line |
| `importundo` | Undo in the import toast (0.256.0): added rows go, filled fields return to empty, a created category goes when unused, what was there stays |
| `importedit` | editing a row before import (0.258.0): the pencil's form, Done writing title, month, category and rating back, the edited mark, an update row's values |
| `outweek` | Out in the last 7 days (0.259.0): the Upcoming bar's button and count, the sheet as Out this week with dated tiles, three in a row, and one release as one large tile |
| `desktopkeys` | computer keys: F focuses search without typing, Escape clears and leaves it, held Shift numbers the tabs (a tap doesn't), Tab opens and shuts Settings but not from a text field; every desktop tab shows its icon |
| `desktopupdate` | the Windows app's update bar: when the updater finds nothing, one click opens the release page (no "Downloading"), a second click doesn't ask again, and the close button hides the bar for that version |
| `keyboardsettings` | Settings → Keyboard: a key changed, one turned off, Esc cancelling the wait, a taken key moving with Undo, a tab's own key in the Shift hint and the cheat sheet, Change keys, Reset all, and the keys stored in `settings.keys` |
| `settingshistory` | Settings' pages in the browser's history: back and forward step through them on a computer and a phone, back from the first page shuts Settings, a crumb or the back button steps back rather than adding an entry, and × or Escape take the entries off |
