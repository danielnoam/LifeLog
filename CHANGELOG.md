# Changelog

All notable changes to LifeLog are documented here. The version number
always matches `APP_VERSION` in `src/app.js`, shown in Settings → About.

## [0.332.0] - 2026-12-26

### Changed
- App lock: changing or removing your PIN, or turning Require unlock off, asks for the current PIN first, so someone holding your unlocked phone can't do it. If you forgot it, the lock screen can still reset this device.
- Android: the phone's Google backup keeps your log, boards and watchlist again, so a new phone starts with them. Your GitHub token, API keys and PIN are never in it, so connect sync and set the PIN again there. Pictures and past saves aren't in it either. Android only: the web, Windows and iPhone apps don't have it.
- App lock: a PIN you set before this version needs Unlock or Enter the first time. After that it opens on its last digit again.

### Fixed
- App lock in Hebrew: the keypad runs 1 2 3 from the left, as phone keypads do. It was mirrored.
- App lock: every wrong PIN counts towards the wait. PINs tried as you type weren't counted, so someone holding your phone could keep guessing.
- On a phone, a held panel's menu on Home and the list of notes that [[ opens stay clear of the status and navigation bars.

## [0.331.0] - 2026-12-25

### Added
- Sync stops and asks if a large part of what was synced goes missing on a device, instead of deleting it everywhere: get the items back, or delete them on every device.
- A device or AI bridge too old for your data stops syncing and says to update, instead of dropping what it doesn't know.

### Fixed
- Test builds install over the latest release again: they take its version, and a new release builds the open ones again.

## [0.330.0] - 2026-12-22

### Added
- Steam wishlist sync notices games that left your wishlist: one now in your Steam library is marked Bought, one that isn't is marked Dropped (not if you've started it). Needs your Steam Web API key; press Put back on a game to leave it alone for good. It counts from the first sync after this update, so games removed before then are only caught as Bought.

### Changed
- Games a Steam wishlist sync marks Bought or Dropped now show in a window of their own, with their covers, like Out today. They're moved straight away instead of waiting in the review; Put back undoes one and leaves that game alone from then on. The review of new games opens when you close the window.
- Covers and details no longer look themselves up unless you turn it on: Timeline or Backlog → View → Covers and details → Automatically. Look up is back on new items by default.
- Faster on every platform: a save no longer reads back all 40 past saves kept for History, and checking what changed takes about half the time.
- Covers are fetched once, shrunk to the size they're shown and kept on the device, instead of decoding the full-size art (up to 600×900) for a 48px row. A cover from a site that doesn't allow this shows as before.
- A long Backlog list draws in about 110ms instead of 280: rows off screen wait until they come near, and icons are built once.
- Windows: the app loads its code as one file instead of about seventy, so it opens sooner.

## [0.329.0] - 2026-12-15

### Added
- Exchange rates look themselves up. Pick another currency or change the date on an expense and its rate fills in for that day, with no tap on Look up. A new recurring plan in another currency gets today's rate, and a past charge still on its plan's fallback rate gets that day's when you open it. A rate you typed is never replaced. Look up is hidden while this is on, and comes back if a lookup fails. Ledger → View → Exchange rates → When I tap Look up turns it off on that device.
- Covers and details look themselves up. Type a new Timeline entry's or Backlog item's title, pause, and its online matches show under your own titles, with no tap on Look up; picking one fills the rest as before. Look up is hidden while adding and stays on an item you open. Timeline or Backlog → View → Covers and details → When I tap Look up turns it off on that device.
- Edit category → Merge into…: pick another category and this one's entries and backlog items move into it, then this one goes. Anything already there under the same title (case, punctuation and ™ ignored) is listed, and you choose to combine them (the one already there stays and takes whatever it was missing from the other) or keep both. Undo in the toast. For AIs: lifelog_merge_categories.
- Right-click on a computer: a note's menu has Copy text, the same as inside the note. A template's menu has Remove template (with Undo) instead of Delete, and right-clicking a template under "Start from a template" offers Use template and Remove template. Works in English and Hebrew, in the web and Windows apps; phones keep their long press.
- **Sort the Backlog by reviews.** "Reviews, best" in the sort menu puts the best reviewed first inside each band, and anything with no score last. Every source's score is put on one 0–100 scale (Metacritic and IGDB out of 100, TMDB and MyAnimeList out of 10, Hardcover, Open Library and Google Books out of 5), so a book and a game in one category compare fairly. A Steam game with no score of its own uses OpenCritic, then Metacritic's users. The AI bridge's `lifelog_backlog` takes `sort: "reviews"`. Works in English and Hebrew, on phone and computer, in the web, Windows and Android apps.
- An In progress item's sheet shows the day you started it, and you can move it back (not into the future). It carries over to the Timeline when you mark it Done.
- A Trello card's checklist item can move to another card: tap it, then pick the card from the chip at the top of its sheet. The next sync takes it off the old card and adds it to the new one's checklist. Shown when LifeLog sends changes to Trello; the AI bridge can do it too.
- Templates can be removed right where they're offered: each one under "Start from a template" in a new note has an x, which removes it at once with Undo in the toast. An open template's menu says "Delete template" and works the same way, with Undo instead of a question. Notes already made from it keep what they were filled with. Works in English and Hebrew, on phone and computer, in the web, Windows and Android apps.

### Changed
- On a computer, right-click never shows the browser's own menu (Back, Save as, Print, Inspect). Empty page space gets the tab's own adds (the same as the + button) with Search, Keyboard shortcuts and Settings; a link gets Open link and Copy link; selected text gets Copy; inside a sheet or a board nothing opens. Text fields keep the system's menu for paste and spelling, and Shift+right-click still opens the browser's. In English and Hebrew, in the web and Windows apps; phones keep their long press.
- A task list in a collection shows its tasks on its card: open ones first, then the ticked ones struck through, six at most with "N more", and each one ticks right there. An empty list says "Nothing here." instead of "All done".
- A task list's page has a tick on every row, and the list itself has its own tick on its page and on its collection card (ticking it ticks every row), so you can tick and untick there too. Works in English and Hebrew, on phone and computer, in the web, Windows and Android apps.
- Pick has two tabs, Card and Wheel, in place of the Backlog / My list switch and the Wheel button. On the Wheel each title's slice is sized by its odds; on a computer the odds are listed beside the wheel, and where it lands shows there too, with the wheel left up for another go. On a phone the pick shows under the wheel.
- A title you pass on (Again on the card, spinning again after the wheel landed on it, Another on Home's Pick for tonight) comes up less: its odds are 1 in (1 + passes), each pass fading out over 30 days, never below a tenth. The card says how many times and until when, with Reset; starting a title clears them. Passes are kept on the title, so they sync, and the bridge's `lifelog_pick` draws with the same odds. This replaces the device's list of the last 60 titles shown. Everything in scope still comes up once before anything repeats.
- Advanced in the entry and backlog sheets is tidier: each field is its name, its value and a pin beside it. Typing in a value pins it, and unpinning brings back what the sync found. The long explanations are one line now, the Steam App ID's included.
- A Trello board's task list has no tick of its own any more (its card, its page, collections and the Android Tasks widget), so it can't tick every card at once. Other task lists keep theirs.
- Notes in a collection show in the Notebook's dated feed too, by their date, like every other note. The collection's chip still opens them as a page of cards by name.
- The Steam App ID in Advanced shows only for games (a category that looks up games, or an item that's already a Steam app), with no explanation under it and no line above it.

### Fixed
- Advanced's boxes were 14px on phones, which made iPhones zoom in; they're 44px tall with 16px text like the rest of the sheet.
- On a short phone screen, the + menu no longer slides under the top bar and hides its first items: it stops below the bar, scrolls, and opens on the items for the tab you're on.
- On a computer, the tabs keep their names until the search box is down to its smallest size; when they drop to icons, the search box takes all the room they give back.
- In Hebrew on a narrow computer window, the tabs now drop to icons instead of pushing ⚙ Settings off the left edge.
- A sync landing while you typed (from your other device, on opening the app, or a price or widget update) took the text box out from under you: the caret was gone and on a phone the keyboard closed. The box now keeps focus, the caret stays where it was and what you typed stays. Works in English and Hebrew, on phone and computer, in the web, Windows and Android apps.
- On a computer, back and forward (the browser's buttons, a mouse's side buttons) step through Settings' pages, and back from the first page shuts Settings instead of leaving LifeLog. Web and Windows app; on Android the back gesture works as before. Works in English and Hebrew, on phone and wide.
- Imports match titles loosely, so a Steam wishlist game you already added from RAWG, IGDB or SteamGridDB under a slightly different spelling ("BIOSHOCK™ Remastered" and "Bioshock: Remastered") shows as already in your backlog instead of being added again. Titles in Hebrew or other scripts still match exactly.
- Wishlist games take Steam's own cover address and genres, so newer games whose art moved on Steam's side no longer come in without a cover.
- Renaming a category now moves the connections that import into it (Steam wishlist and played games, AniList, Stremio, Hardcover). Before, the Steam wishlist kept the old name and its next sync made that category again, filled with games you already had.
- A Steam sync whose category no longer exists asks you to choose one instead of making it, and Settings → Connections → Steam says "Pick a category to start" rather than showing the first category as if it were chosen.
- With a SteamGridDB key set, a wishlist game Steam can't describe (Steam limiting requests used to leave "Steam app 12345") or gave no banner for takes its name and portrait cover from SteamGridDB.
- Steam wishlist sync no longer looks up every game again each time. A game already in your backlog is asked about only while it's missing its name, cover, release or description (genres, rating and length kept it "unfinished" forever before), and what each lookup found is kept on this device for a month, or a week for games not out yet, so games you skipped aren't looked up again either. A repeat sync of a big wishlist now takes seconds instead of minutes.
- Games the wishlist sync adds now get their genres from RAWG.
- The wishlist sync asks RAWG while it asks Steam about the next game, and only slows down once Steam says it's being asked too often, instead of pausing before every game.

### Removed
- My list, the wheel of your own typed options. Its options were kept on each device only, so they're gone.

## [0.328.0] - 2026-11-24

### Added
- An import remembers where a title was when you skipped it (Steam games played, AniList, Stremio, Hardcover). It stays out while it's there, and is asked about again once it moves on: more episodes or chapters, another hour played, or finished. The row says "skipped at 5, moved on since", and a title that comes back always goes through the review, never straight in. A Steam wishlist skip stays a skip.
- A sync with nothing new but things you skipped says so, with Show skipped to change your mind. A review with nothing ticked can be confirmed as Skip these.
- Bridge: `lifelog_import_skips` lists what each import remembers you skipped, and `lifelog_unskip_import` makes the next sync offer one again.
- Paste a list into a task list's add box (on the card, in the list's page, or a Trello card's checklist) and each line becomes its own task. Bullets (-, *, •), numbers (1., 2)) and checkboxes come off, blank lines are skipped, ticked boxes ([x], ☑) come in done, and Undo takes them all back. Works in English and Hebrew, on phone and computer, in the web, Windows and Android apps.
- A Trello board's task list has a + beside each of its lists' names. It opens an add line under that list ("Add to Doing"), and what you add goes to that list on Trello. The card's own add line now says which list it adds to (the first).
- A Trello card's checklist items are in its task sheet now, under their checklists' names (iOS, Android, ...), with a tick each and an add line. They're no longer drawn on the Notebook card or the Tasks widget, where the card's row shows how many are ticked (1/4).
- The bridge: lifelog_add_task takes a section, to add straight into a Trello list on a board's task list.

### Changed
- The Calendar widget (Android only; Windows and the web have no home screen widgets, and iPhone didn't get it) is now one month that fills the whole widget, laid out like Google Calendar's: each day shows its events, tasks, releases and finished entries by name on chips (filled for events, outlined for tasks, dashed for releases, faded for finished), as many as the widget's height holds, then "+N". Week numbers sit beside the weeks (off in the widget's settings), and a "+" opens the quick-add window. Hebrew turns the month right to left.
- The Calendar widget's Agenda layout is gone; an Agenda widget already on the home screen becomes the month.
- Unreleased builds on Windows: the update bar's Update now downloads the newest build of main, swaps it in and restarts, like a release, instead of opening the zip to unzip by hand. If it can't (a read-only folder, or the site has no signed copy yet) it opens the zip as before. The first update to this build is still the old way, by hand.

### Fixed
- AniList and Hardcover reviews, and any connection set to Add straight away, now show what you skipped under "Show what you skipped before"; before, skipped titles never reached the review at all.
- Calendar widget (Android only): outlined task chips and dashed release chips drew filled in their own colour, hiding their names; they're outlines now.
- Calendar widget: names on chips no longer end in "…"; they're cut at the chip's edge like Google Calendar's, and the chips are a little wider, so more of each name shows.
- Stremio's LifeLog: Backlog favourites and LifeLog: In progress rows no longer go empty when a LifeLog from before 0.327.0 (another device not yet updated) sends its Backlog: the worker keeps the stars and the in-progress list it already has.
- Stremio sync no longer counts one episode too many. Stremio keeps the episode you're on, and once you're past an episode's credits it moves on to the next one before you've started it; LifeLog took that next episode as watched. Now the episode Stremio is on counts only when Stremio marked it watched (a last episode with nothing after it). A count already one too high stays as it is (sync never lowers a count you have): set it back once.
- Android Tasks widget: a Trello card's checklist items now sit right under their card, in its list's section. Before, they fell under the board's first list.
- A Trello board's task list shows each of its lists' names even when they're empty, and even when the whole board is empty or all ticked.
- Trello: a card's checklist items no longer come loose from their card, and the app no longer deletes them on Trello. Saving a task list dropped the link between each checklist item and its card. The next sync then took the items as deleted here and deleted them on Trello. Loose items go back under their card at the next sync. Any that were deleted on Trello this way go back on their checklist, so one you deleted in Trello yourself while it was loose here comes back too.
- A Trello list archived or deleted in Trello now leaves LifeLog on the next sync: its tasks go, and it drops out of the lists picked in Settings → Connections → Trello. Nothing is archived in Trello.
- Pull to refresh syncs your Trello boards too, not only GitHub.

## [0.327.0] - 2026-11-22

### Added
- Boards open where you left them, at the same spot and zoom, on each device. 0 still fits the whole drawing.
- Duplicate on boards: Ctrl+D or the Duplicate button copies the selection a little down and right; Alt+drag leaves the original and drags a copy away.
- Stremio: three lists, each its own add-on you can add or remove on your Stremio account: **LifeLog: Backlog** (was Up next), **LifeLog: Backlog favourites** (starred only) and **LifeLog: In progress** (what you've started). Settings → Connections → Stremio → Lists in Stremio.
- A Trello board comes in as one task list, with each of its lists a section that folds under its name, instead of a task list per list. Moving a task to another section (in its sheet's Trello list row, or by dragging it while reordering) moves its card to that list, and ticking one moves its card to the board's Done list (unless ticking archives). Your Trello task lists join up into their board's at the next sync, keeping every task.
- Settings → Connections → Trello: each board has a Bring in this board switch, a One task list for the board switch (off gives a task list per list, as before), and a switch for each of its lists. The board's Done list has none: it's where ticked tasks go.
- The bridge: lifelog_task_section moves a task between sections; lifelog_trello shows each list's section.
- Settings → About → What's new: an app on a build that isn't a release yet (Unreleased builds, or a test build) lists what it has beyond its version on top, under **Not released yet**, in English and Hebrew. Android and Windows apps only: the web copy reads CHANGELOG.md as committed, so it shows releases as before. Release builds look as before.
- Android Tasks widget: a Trello board's tasks sit under their section names (To do, Doing, ...), as on the board's card in the Notebook.

### Changed
- Shift+click on something already selected on a board now takes it out of the selection.
- Stremio lists leave out unreleased titles (they show up once out) and dropped ones; starring or unstarring updates them right away.
- A Trello list's icon is a bare icon the size of the star beside it, and a ring turns round it while Trello syncs.
- Task lists no longer show their open count beside the star.
- Trello lists sync every couple of minutes while LifeLog is in front, and again when you come back to it or open the Notebook, not only when the app opens. The Windows app keeps them fresh from the tray every 10 minutes.
- Selecting synced Trello lists offers Sync and Remove instead of Delete. Remove takes the list out of LifeLog and stops syncing it; its cards stay on Trello, and Undo brings it back.
- The Trello badge on a Notebook list opens its board on Trello, in the Trello app where it's installed.
- Turning a Trello list off in Settings → Connections → Trello takes its task list out of the Notebook too (Undo puts both back), instead of leaving a copy behind.

### Fixed
- The selection bar's count is in Hebrew in Hebrew.
- Google Calendar events now say just "Google Calendar" under them, on Home's Coming up and Calendar panel and in the event sheet, instead of adding the calendar's name, which for your main calendar was your email.
- A release's Windows app and APK always get published now, even when something else merges right after it. Before, the newer merge cancelled the release's build, which is why 0.326.0 came out with no Windows app.
- Holding a note, entry or expense to start selecting no longer makes the page jump on a phone: the row you held stays under your finger, and Cancel leaves the page where it was. Notes near the bottom of a long feed jumped the most.
- Stremio: a refused "Add to my Stremio account" said "Stremio signed you out" and dropped your Stremio sign-in whenever Stremio's answer mentioned "auth". Now only Stremio's "Session does not exist" counts as signed out, the add-on button never signs you out, and its error shows Stremio's own words.
- Stremio: Add to my Stremio account said "Session does not exist" even when you were signed in. The proxy (and the Android app's route) cut what it passed on to Stremio at 4 KB, and your add-on list is far bigger, so Stremio got broken JSON and never saw your key. Both now pass up to 1 MB.
- A card archived or moved off a Trello list in Trello (or by a tick here, with Tick set to move or archive) now leaves the Notebook list at the next sync, instead of staying as a ticked task. Ones an earlier version left behind leave too.

## [0.326.0] - 2026-11-21

### Added
- Settings → Connections → Stremio → Up next: **Add to my Stremio account** (it turns into Remove once added) puts the LifeLog: Up next add-on in your Stremio account's add-ons, so Stremio on a TV (or anywhere you're signed in) gets it with no link to type. Needs you signed in to Stremio in LifeLog; your other add-ons are kept as they are. The web proxy passes Stremio's add-on list calls on (redeploys itself from main).
- Notebook → View → Trello lists: Separate (the default), a group of their own after Favourites, or In their months like other notes. Per device; the row shows once a Trello list syncs.

### Changed
- Up next's other button is now **Open in the Stremio app** (installs it on that phone or computer only), shown only when you're not signed in to Stremio, since the account button does the same. Copy the add-on link is gone.
- A Trello list's badge sits beside its star.
- Settings → Connections is grouped by direction: Both ways (Hardcover, AniList, Trello), Read only (Stremio, Waypage, Steam, Google Calendar, Health Connect, Google Wallet) and From a file (Letterboxd). Google Wallet was wrongly under one-time imports. Rows now say "read only" only when a two-way app is set to read only.

### Fixed
- In the Windows app, a middle click on a link (a store page, a review score, a link in a note) opens it in your browser, like a normal click.

## [0.325.0] - 2026-11-21

### Added
- Calendar widget on Android: your Google Calendar events, or this phone's own calendars, together with tasks due, backlog releases and next episodes and what you finished, as an agenda of today and the days ahead or as a month with marks under each day. Pick the layout and where the events come from in the widget's settings; the phone's calendars ask for calendar permission, are read on the phone and never leave it. A tap opens that day on the Timeline calendar. Android only: Windows and the web have no home screen widgets, and the iPhone widgets didn't get it.
- Android only: habits tick themselves from Health Connect. Link a habit in Settings → Connections → Health Connect to a step count ("Walk" at 8,000 steps), a kind of workout ("Gym" for each strength session) or hours of sleep; the phone reads the last week when the app opens and, with "Read in the background" on, about every hour while it's closed. Ticks you make by hand still count, a session you ticked yourself isn't counted twice, and unlinking takes out only what Health Connect added. The habit's card shows today's reading beside the flame. The web and Windows apps show the ticks and let you make or change links, but never read health data. Only the ticks sync; the health data stays on the phone.
- Home's Coming up lists your Google Calendar events for the next two weeks too, in each calendar's colour; tap one for its event sheet. Right-click the panel (long press on a phone) for Hide Google Calendar / Show Google Calendar, kept per device. Events stay on the device as before, so the bridge doesn't see them.
- Trello, both ways (Settings → Connections → Trello): sign in with a token from Trello and switch on the Trello lists you want. Each becomes a task list in the Notebook with a Trello mark: cards are tasks, due dates their date and time, named labels tags, checklist items subtasks. Ticking a task marks its card complete, moves it to the board's Done list or archives it (you pick); new tasks become cards; edits go back; deleting a task archives its card. Syncs when the app opens, every few minutes while it's open and a few seconds after you change a synced list; when both sides changed, the newer change wins. "Only cards I'm on" leaves the rest of a shared board out. Works in the web app, Windows and Android, in English and Hebrew; the Android widgets show these lists like any other, and a tick there goes to Trello the next time the app opens.
- The AI bridge: `lifelog_trello` shows the connection and which task list each Trello list is; the tasks themselves use the task tools, and the app sends their changes at its next sync.
- Settings → Sync → Erase this device: clears LifeLog's data, its past saves, pictures, connections and keys from this device, whether it syncs or not, and reopens empty. The theme, layout and language stay; GitHub, the backup file and Google Drive aren't touched. With no other copy it says the erase is for good and asks you to type the word. Web, Windows and Android.

### Changed
- The Android app now needs Android 8 or later (Health Connect's library doesn't run on Android 7).
- Settings → About: Unreleased builds, Test builds, What's new and Errors on this device now sit together in the first group. Source code, Report a problem and Downloads come after it under an "On GitHub" heading, and the line under Data from is gone.

### Fixed
- In Hebrew, a habit's goal read "3 times בשבוע" (and a grid day's hint "{n} times" stayed English); it now reads "3 פעמים בשבוע". The "Connections" and "Sync" back links at the top of their Settings pages are in Hebrew too.
- Pressing a dropdown's row or name (Settings → Desktop → At login, the color scheme, the language and every other labelled dropdown) opened the system's own list in the Windows and Android apps. It now opens LifeLog's list, the same as pressing the dropdown itself.
- The app lock's Forgot PIN reset left this device's past saves in History, which could put the data straight back. They're cleared now too.
- On a computer the top bar changed with the tab you were on: the search box grew or shrank, and in a mid-width window the tab names hid on some tabs only. It now stays the same on every tab. In Hebrew, "ציר זמן" no longer breaks onto a second line and makes the bar taller; the tabs drop to icons instead, as in English.
- In the Windows app, links and Connect buttons did nothing: Google Drive and Google Calendar Connect, AniList sign-in, "Make a token" links, release pages and every other link out. They now open in your browser.

## [0.324.0] - 2026-11-20

### Added
- AI bridge: AIs can now make boards and draw on them. `lifelog_new_board` makes one, `lifelog_board_elements` lists every shape, line and text with its place and style, `lifelog_draw_on_board` draws rectangles, ellipses, lines, arrows (stuck to shapes) and text, `lifelog_edit_board_elements` moves, restyles, rewrites or locks them, and `lifelog_delete_board_elements` deletes them. Every change shows in Settings → History and can be undone.
- Boards: arrows and lines take an arrowhead at no end, one end or both, and can be dashed.
- Every Home panel has a menu: right-click it on a computer, or long-press it on a phone. Remove from Home hides it (with Undo), and the Calendar keeps its Show names / Show big covers switch there. On a phone the menu also has Move up and Move down, the same as the arrows under View.
- The web app on a Windows PC offers the Windows app: once, in a bar at the bottom (Download, or close it and it doesn't come back), and always as "Get the Windows app" in Settings → About. Web on Windows only: the apps, phones and other computers never see it.

### Changed
- Boards: the bar with colours and widths shows only what the tool can use. The eraser, the hand and an empty selection hide it, fill shows only for rectangles and ellipses, and the widths read Small, Medium and Large for text. With the select tool, it offers what fits what's selected and lights up that selection's own colour, width and fill. Every platform, English and Hebrew.
- Boards: each drawing tool keeps its own colour, width and fill on this device, so the pen can stay red and bold while text stays ink.
- The Windows app is now portable, with no installer: download LifeLog-portable.zip, unzip it anywhere and open LifeLog.exe. Its data stays in the `data` folder beside it, so moving the folder moves the data. Settings → Desktop → Data folder still switches it to AppData or a folder you pick. The web app's "Get the Windows app" links to the zip.
- The Windows app updates itself without an installer: it downloads the new LifeLog.exe, checks its signature, swaps it in for the running one and restarts. In a folder it can't write to (such as Program Files) the bar says so and opens the release page.
- A copy the old installer put on a PC takes one last installer update, then updates the portable way in the same folder, with the same data. Its Start menu entry and uninstaller keep working.
- Notifications on Windows keep LifeLog's name and icon without the installer's Start menu shortcut.
- Settings → About → Downloads now says it has the Android APK and the Windows app (the iOS file is only built by hand).

### Fixed
- Opening LifeLog.exe straight from inside the zip no longer starts an app whose data would be lost with Windows' temp folder: it says to unzip first.

## [0.323.0] - 2026-11-20

### Added
- Card tool on boards: place a note, quote, tasks list or task as a live card you can read, tick and edit in place (double-click the text to change it).
- Player tool on boards: a YouTube, Spotify or SoundCloud link plays on the board. Nothing loads from them until you press play.
- Panel tool on boards: place a Home panel (Calendar, Coming up, Ledger, Investments and the rest) that stays up to date.
- On a phone the new board tools sit behind a + at the end of the toolbar.
- A note line that's only a YouTube, Spotify or SoundCloud link shows a player in Read view, loaded on tap.
- Home Calendar: right-click it (or long-press) for Show big covers, the days' covers in place of the names; on boards too.
- AI bridge: lifelog_add_to_board puts a note, task, player or Home panel on a board; lifelog_boards lists a board's live items.
- Board options in a board's ⋯ menu, kept per device: Grid, Snap to grid, Alignment guides, Arrows stick to shapes and Smooth the pen.
- Arrows and lines drawn from one shape to another stick to both ends and follow when a shape moves, turns or resizes.
- Alignment guides: moving a selection near another shape's edge or middle lines it up and shows the line it matched (hold Alt to move freely).
- Group (Ctrl+G) and Lock (Ctrl+L) on a board: picking one of a group picks them all; a locked one can't be moved, resized, erased or deleted until it's unlocked.
- Crop a picture on a board: double-tap it or press Crop, drag the corners over the dimmed whole picture, and press Crop again when done.
- Link to…: a text, shape or picture on a board can link to a note or another board, and its link icon opens it.
- The text written on a board is found by search and the Notebook's search box.
- AI bridge: lifelog_link_board_text; lifelog_boards shows a board's links, locks and groups.
- Investments compares you with the S&P 500: a faint SPY line on each ticker's chart (the S&P 500 button turns it off), and under Holding what the same money would be worth in SPY bought on the same days, with how far ahead or behind you are. The You hold total says the same for everything you bought.
- Today's price while the US market is open: the chart, the list and Home show it (the widget too, from the app's last look) with "As of" and the time, refreshed about every 15 minutes, until the day's close comes in.
- A target can ring at or over its price as well as at or under it, for a price to sell at. The ticker sheet has the choice; the bridge's watch_ticker and update_ticker take `above`.
- Under each ticker's price: when the market closes, or when it next opens.
- Holding counts cash dividends: the dividends paid on the shares you held the day before each (before tax), worked out from Tiingo's prices, and an "All in" figure with what's held, what sales brought and the dividends against everything paid.
- The yearly return under Holding and You hold, once your first buy is a year old: money-weighted, so a buy made last month counts for a month.
- A fee on a buy or a sale: it adds to what a buy cost and comes off what a sale brought in. The buy sheet has the field; the bridge's add_buy and update_buy take `fee`.
- Worth over time under You hold: what everything you held was worth each day of the range, beside the money you'd put in by then. The bridge's new lifelog_holdings_worth gives it month by month.
- Notes link to each other: type `[[` in a note and pick a note or board (or name a new one), and the link opens it. A note's Read view lists the notes that link to it under "Linked from", with the line each link sits on. `[[Title|other words]]` shows other words, `[[Title#Heading]]` names a heading.
- Tables in notes: Markdown tables (`| a | b |` rows under a `|---|` line) show as tables, with columns aligned by `:---:` and `---:`.
- Note templates: ⋯ → Save as template on any note or tasks list makes a template copy; a new note or list then offers "Start from a template" at the top. `{{date}}`, `{{weekday}}` and `{{time}}` are filled in. Templates have their own Templates chip in the Notebook and stay out of tasks, Home, widgets and the recap.
- Export one note from its ⋯ menu: as Markdown (.md, pictures inside the file, links kept) or as PDF through the print dialog ("Save as PDF").
- AI bridge: lifelog_note_links, lifelog_templates, lifelog_set_template and lifelog_add_note_from_template; lifelog_notes leaves templates out unless asked.
- Pin on top (Windows app): the window turns small and stays above other windows, with Today, Coming up, Notes and Scratchpad tabs and a quick-add line for a task, note, entry or expense ("12.50 coffee"). From the pin button in the top bar, the tray's Pin on top or Ctrl+Shift+P; Unpin puts the window back where it was. Not in the browser or on the phone: they can't keep a window on top.
- Settings → Import & export → Calendar saves an .ics of your dated tasks, releases and recurring charges for the next year, to open in Google Calendar or Outlook.
- AI bridge: lifelog_calendar_ics returns the same calendar.

### Changed
- A board's top bar: the category box is as tall as the name, and ⋯ only lists Tags… on a phone, where the Tags button doesn't fit.
- The S&P 500 comparison counts your dividends and fees too.
- Closes are asked for once the next one should be out (about 17:30 New York time), not every six hours, so there are no requests on weekends or market holidays and the day's close shows up sooner.

### Fixed
- A stock split no longer reads as a loss: the shares you bought before it are multiplied (a 4-for-1 turns 10 shares into 40 at the same cost), and a sale of the new shares isn't refused as more than you held. The app asks Tiingo for each ticker's full history once more, at its next close, to learn its splits and dividends.
- A buy on a past day fills in the price as it was that day, not the price adjusted for later splits and dividends.
- The widget's Add expense window: the amount box no longer sits flush under the tabs, and on a phone set to Hebrew the gaps between the currency sign and the amount, a tab's icon and its name, and the section labels fall on the right side.
- With the phone in Hebrew, the widget picker's names and descriptions and the widgets' own buttons (Add, Another note, Tick the whole list) are in Hebrew.

## [0.322.0] - 2026-11-18

### Added
- Settings → About → **Unreleased builds** (Android and Windows, this device only): the update bar also offers the newest build of main, every change once it's merged, before it's a release. Off goes back to releases only. They aren't on the Releases page. The APK installs over the release in the app; on Windows the installer downloads in the browser.

### Changed
- Every merge to main builds the APK and the Windows app again (for the unreleased channel), not only a release.

## [0.321.0] - 2026-11-17

### Added
- A Calendar section for Home: this month with a mark on each day for your Google Calendar events, what you finished, releases and open tasks, and the picked day's list under it, where tasks can be ticked. Timeline › opens the Timeline's calendar on that day. Alone on a wide floor it shows the names in the days and the list beside. Add it from View or by right-clicking an empty spot on Home.
- The AI bridge can read a month or a day the way the calendars show it (`lifelog_calendar`).
- Pick for tonight, a section for Home: one title from your backlog you could start today, with Start and Another, and chips for which categories it picks from. It keeps the same title until you ask for another, and draws from the Pick sheet's own bag, so nothing repeats before everything has had a turn.
- Year so far, a section for Home: what you've finished this year against last year by the same date, a bar per category, tasks done, money spent and your best habit run, with Recap › to the year's Recap. The AI bridge's `lifelog_home` reads it too.

### Changed
- Deleting an expense no longer asks first: it's gone at once, with Undo in the message.
- A new Home, and Reset layout, show only In progress, Coming up and Scratchpad; Pinned notes, Ledger, Investments and Calendar are there to add. A Home you've already arranged stays as it is.
- Sections added to Home in future start hidden instead of turning up at the bottom of everyone's Home.
- Dropdown lists now close with a short fade (and the phone's pick-list sheet sinks away) instead of vanishing, like every other menu and sheet.
- On a phone, the pick-list sheet can be swiped down to close, like every other sheet.
- In Settings on a phone, going back from a page inside another (Hardcover back to Connections) slides back instead of forward.
- The phone's held-tab mode menu and rows leaving a list close a little faster than they open, as the rest of the app does.
- The phone's jump bar (months, categories) grows its current label more smoothly.
- The Ledger calls every row an expense: Add expense / Edit expense, "Expense added", "Expense deleted", matching Home, the widget and the tray; a blank project reads "No project".
- Home's add buttons use a plain "+" like the rest of the app; one small-button style everywhere; Add ticker, Add buy and Add sale are named the same way wherever they appear.

### Fixed
- Home's Year so far counts a repeating task each time it's ticked, not never: its ticks used to be left out because a repeating task moves to its next day instead of staying done.
- Sync now on the calendar while another month was still loading from Google Calendar now fetches the month on screen, not just the one already loading.
- An entry with no day can be set to the 1st: "Set to the 1st" under its date. Picking the 1st in the date box changed nothing the app could tell, so it stayed "no day".
- The Home calendar lists the month's entries with no day and its releases known only to the month, as the Timeline's calendar does.
- In Hebrew, a release in Coming up and the Home calendar said "new episode" instead of "release".
- The Backlog's Pick button is the same height as the sort menu beside it on a phone.
- The phone's jump bar no longer animates with reduced motion on.
- Task and list reminders now ring in the Windows app. They were checked a few seconds after their minute and dropped as already past, so they never rang.
- A task ticked while its list's page was open (from a reminder's Done, the widget or a sync) stays ticked when the page closes. Closing the page used to put back the rows as they were when it opened.
- Picking Custom repeat on a task that already repeats ("Every week") opens the custom fields instead of turning it into "Every day".
- Emptying a tag's name in All tags asks before taking the tag off everything, as Delete does, instead of removing it straight away.
- Pasting "lake, weekend" into a tag box keeps both tags; the last one used to be lost.
- A list ticked as done gets unticked when one of its rows is unticked, a row is added, or an open task is moved into it, so it no longer shows done with open rows.
- A list's own reminder says when, without repeating the list's title.
- Investments: a sale bigger than what was held before it is refused with a message, both when it's logged and when a buy it needs is moved later or deleted. It used to be cut down or skipped without a word, and the holding came out wrong.
- Ledger: Save on an expense, a recurring plan, a plan change or a one-off charge with an amount that isn't a number now says so, instead of doing nothing.

## [0.320.0] - 2026-11-17

### Added
- The Timeline's calendar shows what your backlog has coming out: releases and a show's next episode on their day, in a dashed frame in the category's colour (on a phone, a faded cover), and the ones known only to the month under the grid. Tap one to open it. View → Releases on the calendar turns them off.
- Google Calendar in Settings → Connections, read only: your events show on the Timeline's calendar (the time and title on a computer, a bar under the day on a phone, the picked day's list beside or under it). Tap one to add it to the Timeline, as a task or as a note, each opening its sheet filled in, or to open it in Google Calendar. Pick which calendars show. The events stay on the device and aren't synced; in a browser, Sync now fetches again after the hour's sign-in runs out.

### Fixed
- A Letterboxd import keeps the day each film was watched, so imported films land on their day in the Timeline's calendar instead of under "No day set". Importing again offers the day for films already logged with only a month.
- An entry saved with only a month no longer shows a made-up 1st in its Finished date: the box reads "November 2026 · no day" until you pick the day.
- Adding an entry with a month's "+" in the current month starts it on today, so it lands on today in the calendar. Another month's "+" still starts with no day; a note turned into an entry keeps the note's day.

## [0.319.1] - 2026-11-16

### Added
- The Tasks widget shows more of each task, as the app does: the repeat in words, whether it has a reminder, its deadline (red once past), its own category, its tags, and the first line of its description. List headings show theirs too.
- The Tasks widget's settings can turn off the tick on each list's name, the details under each task, and the description line.

### Changed
- The Tasks widget's ticks are round on Android 12 and up, as in the app.

## [0.319.0] - 2026-11-16

### Added
- LifeLog in Hebrew. Settings → Appearance → Language picks English, עברית or the device's language (System), on each device. The whole app turns right to left, in gender-neutral Hebrew; your own titles, names and default categories stay as you typed them, and lengths like "35 hrs" read "35 ש׳" while staying English in your data.
- The Tasks widget's list headings are tasks too, as the list's card in the app: each has its own tick in its priority's colour (ticking it ticks the whole list), the list's name, and its day and whether it repeats under it. The + still adds to that list.
- Quick add's Task tab has a "+" after your lists: type a name and Make list, and the new list is picked for the items you add next. With no lists yet, the tab opens on it.

### Changed
- In right-to-left text, an English title that's cut short now loses its end, not its start, and signed numbers like +2.5% keep their sign in front.
- A list of three or more things now reads "A, B, and C".
- Groundwork for Hebrew and other right-to-left languages, with nothing to see in English yet: the layout uses start and end instead of left and right, swipes, drags and arrow keys follow the screen's direction, direction icons and the mode slide flip, and month names, money and numbers can follow the chosen language.
- The Tasks widget's rows no longer count subtasks, since rows don't have any now.

## [0.318.0] - 2026-11-15

### Added
- A tasks list is a task itself: on its page, under the title, a description, then one box with Category, Date (time, repeat, reminder, deadline), Priority and Tags. Its rows are its subtasks. Ticking the list ticks every row; a repeating list moves to its next date and unticks them. A dated list shows on Home's Coming up, the Timeline's calendar, reminders and the widgets as one task.
- The list's card has its own tick (in its priority's colour) and a line under the title with its date and what else is set.
- Each row on a list's page has a pen that opens it as a task.
- Notes and quotes get the same box above the text, with Category and Tags; a quote's also holds Author and Source.
- The Notebook's Tags row is always there: All tags first, then your tags, then "+" to make a new one before anything carries it.
- Bridge: lifelog_list_task sets a list's own task fields and ticks it. lifelog_add_task's `parent` now puts a task right after another one.

### Changed
- Subtasks inside a list's rows are gone: the list is the task, its rows are the subtasks. Rows nested under another row in 0.317.0 stay where they are, as rows of their own.
- Indented `- [ ]` lines in an imported Markdown file come in as rows of their own.
- In the box, the Tags row is just "+" with no tags; with tags, they sit on the right, and tapping the row adds another.
- Clear (finished rows) moved off the card into the list page's ⋯ as Clear finished.
- The task sheet's list switcher sits in the middle of the top bar; a row's words and its details line up in the middle.

### Removed
- The "Drag the handle to move an item" hint on a list's page.

## [0.317.0] - 2026-11-15

### Added
- Privacy and Terms pages on the web app (privacy.html, terms.html), for Google's sign-in screen. The privacy page says what Google Drive backups can see (only the files LifeLog makes) and where your data is kept.
- Checklist items are now tasks. A plain one works as before; tap a task's words to open it and give it a description, its own category, a priority (the tick's ring turns red, amber or blue) and a date. Under the words, one quiet line shows what's set.
- The Date button: Today, Tomorrow, Next week or a day on the month (dots mark days that already have tasks), then an optional time, a repeat (every day, weekday, week, month, year or every N, counted from the date or from when you tick it), a reminder and a deadline. Ticking a repeating task moves it to its next date, with Undo.
- Subtasks, one level deep: add them in a task's sheet, open them the same way, drag them by the handle. The chevron on the card folds them away. Ticking a task ticks its open subtasks.
- Tasks with a date show on Home's Coming up, with an Overdue group on top; tick them right there.
- Task reminders on Android and in the Windows app, with their own switch in Settings → Notifications and their own Android notification channel. A reminder opens its task.
- The Tasks widget: each task has a second line with its day (red when overdue, green for today, worded by the phone's own clock), whether it repeats and how many subtasks are done; its tick takes the priority's colour, and the header counts what's overdue. Subtasks stay off its rows, and a repeating task ticked there moves on.
- The Upcoming widget also lists your dated tasks for the next two weeks, overdue ones first, among the releases.
- The Timeline's calendar shows open tasks on their day: by name on a computer, a ring in the corner on a phone, and the picked day's tasks under its entries, to tick or open.
- Log as entry, in a task's ⋯: the Add entry sheet opens with the task's words, description and (when the Timeline has one by that name) category. The task itself stays as it is.
- On Android, a task's reminder has a Done button: it ticks the task without opening the app (a repeating one moves to its next date).
- Importing Markdown files: indented `- [ ]` lines come in as subtasks of the task above them.
- Bridge: lifelog_add_task, lifelog_update_task and lifelog_tasks (what's overdue, today or this week); lifelog_home lists tasks in Coming up, and lifelog_update_list ticks a repeating task the app's way.
- Tags: free words on a note, a quote, a tasks list, a task (or subtask) and a board, across every category. Add them in the note's sheet, a task's sheet or a board's ⋯ → Tags; typing suggests the tags you already use. They show as small pills on cards and in the reader.
- The Notebook's filter bar has a Tags row: pick one or more and you see everything carrying any of them, boards too. "All tags" lists every tag with what uses it, to rename (renaming onto one that exists merges them) or delete. `#tag` in the search box asks for a tag.
- A note category can give tags to what's made in it: "Tags for new notes" on its Edit sheet. Only on making a note, never on moving one in.
- Bridge: lifelog_tags, lifelog_tag, lifelog_rename_tag, lifelog_delete_tag and lifelog_category_tags; lifelog_notes and lifelog_boards take a tag, and lifelog_add_note, lifelog_add_task, lifelog_update_task and lifelog_update_board take tags.

### Changed
- Checklists are called Tasks now: the + menu, the Notebook filter, the widget, and "tasks" in imports, recaps and sync messages.
- A task's tick is a round one now. Deleting a task with subtasks or a description offers Undo. Copy text indents subtasks and puts dates in brackets, and search finds task descriptions.
- A note's favourite star sits in its card's top right corner in the feed (a tasks list keeps it in its header). A task's sheet drops the "Drag the handle to move a subtask" line. The Edit note category sheet drops its hints, and how many notes use the category sits beside its title.

## [0.316.1] - 2026-11-15

### Added
- Google Drive backups are switched on: Settings → Sync → Google Drive backups → Connect Google Drive, in the browser, the Android app and the Windows app.
- Settings → Appearance → Animations: turn it off and nothing in LifeLog slides, springs or fades on this device.

### Changed
- With a mouse on a big screen, sheets and presses settle quicker and without the bounce.
- Motion now runs on keel's shared engine, the same one Waypage uses. On a phone it moves as before, with a slightly longer, invisible settle at the end.
- Checklist items keep details this version doesn't show yet, so a device that hasn't updated won't wipe them when it saves a list. Groundwork for tasks with dates, priority and subtasks.
- When the same checklist item is changed on two devices, the newer change is kept, rather than always the one on this device.
- The same protection for boards, pictures on boards, a habit's days and the "keep my value" ticks on Timeline and Backlog items: a device that hasn't updated keeps what a newer version added instead of dropping it.

### Fixed
- LifeLog: Up next, the Stremio row, now has its storage on the web proxy, so sending your Backlog to Stremio works instead of failing.

## [0.316.0] - 2026-11-15

### Added
- Google Drive backups, in Settings → Sync beside GitHub: connect your Google account, then Back up now or let LifeLog back up on its own every day, 3 days, week, 2 weeks or month while it's open. Each backup is a copy of everything (entries, notes, boards and the watchlist, without your API keys) in a LifeLog folder in your Drive; the last three are kept, plus one a week old when backups run more often. Restore puts a backup's data back as a new save, so History can undo it, and keeps this device's keys. LifeLog can see only the files it made in your Drive. Works in the browser, the Android app and the Windows app, and appears once LifeLog's Google sign-in is set up (not yet in this version).
- Windows app: choose where LifeLog keeps its data in Settings → Desktop → Data folder: the LifeLog folder beside the app (the new default), AppData, or a folder you pick. Changing it restarts LifeLog and copies everything over; the old copy stays until you remove it there.
- Windows app: uninstalling with "Delete the application data" ticked now also removes the data from the folder you chose. In a folder you picked, only LifeLog's own data goes, never anything else in it.
- Settings → Sync shows how much room your GitHub data repo has left, as Waypage does: what's left and what's used of the 5 GB GitHub asks a repo to stay under (history and pictures count too), with a bar that turns yellow past 90%. GitHub updates the number a while after a save, and LifeLog asks at most every 10 minutes.
- Tap it for Space on GitHub: what takes the room, largest first. Notes, Timeline, Backlog, Ledger, Habits, Settings, boards and investments as this device holds them, pictures with how many and Clean up, and History (earlier saves and removed pictures) as a rough figure.
- AI bridge: `lifelog_sync_space` tells an AI the same, breakdown included.

### Changed
- Errors on this device now uses keel's shared error log, the same as Waypage's. Copied errors have addresses cut to their pages and anything that looks like a token or key removed, so they're safe to paste into a bug report.
- GitHub sync's requests now go through keel's shared GitHub code, the same as Waypage's.
- Where the app runs, and links to other sites opening in the device's browser, now come from keel's shared code, the same as Waypage's. Only web and mail addresses open outside now, as in Waypage.
- The update check, Settings → About → Test builds and test builds in the browser now go through keel's shared code, the same as Waypage's.
- The shared build tools, local server and setup-link QR code now come from keel, one copy kept with Waypage instead of two.
- Windows app: on its first start, this version copies your data from AppData into `LifeLog\data` beside the app. The AppData copy is kept, renamed `EBWebView-old`, until you remove it in Settings → Desktop.

### Fixed
- The "New version ready" bar in the browser has a close button, like the phone and computer apps. Closing it hides it until the next new version.

### Removed
- The Travel tab is gone: trips, places, the maps, the Google Maps import, Google place details and the Places key, and the trips' history and file backup in Settings. Your trips aren't deleted: `travel.json` stays in your GitHub data repo exactly as it was, and this device's copy stays until you reset it. The AI bridge loses its trip and Google Maps tools.
- Sharing a Google Maps link into LifeLog now asks Backlog or Note like any other link.

## [0.315.0] - 2026-11-14

### Added
- Settings → Keyboard has a Boards group: every board tool's key can be changed, removed or reset there. Board keys only clash with each other, so a letter can be a board tool and still do its job elsewhere. The ? list shows them under "On a board", and each tool's button shows its key in the bottom-right corner (on a computer) and in its tooltip.
- Hardcover, both ways: pick a category and it keeps your Hardcover library in step. Want to Read is your backlog, Currently Reading is in progress, Read goes to your Timeline on the day you finished, Did Not Finish goes to Dropped. Books already there are matched by title and author; new ones on Hardcover come in through the review. Starting, finishing or dropping a book here goes back to Hardcover, and so does Waypage starting or finishing one. When both sides changed, the newer change wins. Deleting a book here never deletes it on Hardcover.
- What comes in, on Hardcover, AniList, Stremio and Steam: whether new titles wait for the review, come in straight away or don't come at all, a switch for each list status, and (Hardcover, AniList) whether your changes are sent back.
- Waypage: turn it off without disconnecting, Disconnect, how often it checks (every few minutes, every open, once a day, or only when you tap), whether new books wait for a look, come in or stay out, whether it starts and finishes your backlog books and shows how far you are, a list of what it brought in with Unlink, and a Kept out list with Allow again (Never used to be for good).
- Stremio: "LifeLog: Up next", a row on Stremio's home screen with the movies and shows waiting in your Backlog, starred first. An add-on your proxy worker serves; turn it on in Settings → Connections → Stremio and tap Add to Stremio.
- Bridge: lifelog_hardcover, lifelog_waypage_unlink and lifelog_waypage_allow; lifelog_waypage shows the new controls and what's kept out.
- Home is built from floors you arrange on a computer: hover a section to outline it, drag it by its heading into a floor and the sections there share its width (each at least 380px, so three across on a laptop, four on a big monitor). Drop it between floors, or below the last, for a floor of its own. Dropping into a full floor moves that floor's last section down to a new floor under it. Esc cancels a drag. The layout is kept per device; a phone shows the floors one under the other.
- An Investments section on Home: what you hold and the gain since you bought, today's move, then up to five tickers with a month's sparkline, the last close and the day's move (tagged At target when one is). A tap opens that ticker in the Ledger; Add ticker is at the foot. It starts on a floor of its own at the bottom; drag it wherever you like, or hide it under View.
- Right-click an empty spot on Home (beside or under a section, between floors, or below them) to add a hidden section right there.
- View → Reset layout puts Home's sections back where they started and shows them all, with Undo.
- IGDB time-to-beat for games How Long to Beat doesn't know: with IGDB keys set, a Steam game with no How Long to Beat times, or a game picked from IGDB that isn't on Steam, gets IGDB's Main Story, Main + Extras and Completionist times in the same strip over the cover. Tapping it opens the game on IGDB.
- Windows: a habit reminder has a Done button that marks the habit done without opening LifeLog, as on Android.
- Windows: a habit reminder leaves the Action Center once the habit is kept, here or on the phone.
- Settings → Notifications on the computer has Send a test notification.
- Stremio sync in a browser: when Stremio turns the browser away, it goes through your proxy instead.

### Changed
- Settings → Connections is a list now, one row per app with where it stands, and each app has its own screen.
- View's up and down arrows for Home swap a section with its neighbour, each taking the other's place in the floors.
- A game picked from IGDB takes its length from IGDB's main-story time, the same kind of time How Long to Beat's Main Story gives a Steam game, instead of its "normally" time.

### Fixed
- Dragging to select on a board now shows the selection box, with a mouse or a finger. It was drawn with no size.
- Board tool keys and Ctrl+Z / Ctrl+Y / Ctrl+A on a board work on a Hebrew (or any non-English) keyboard layout; they go by the physical key now.
- Windows: clicking a reminder or heads-up in the Action Center, or after LifeLog was quit, now opens the habit, Ledger, Upcoming or Backlog. Before, only a click while the toast was still on screen did.
- In a browser, every key that goes through the proxy (GG.deals, SteamGridDB, IGDB, Hardcover, Tiingo, Steam) read Error 502 and did nothing since IGDB was added. The proxy works again.

## [0.314.1] - 2026-11-14

### Added
- The update bar has a close button. It stays closed for that version and comes back when a newer one is out.

### Fixed
- On Windows, "LifeLog x.y.z is out" no longer flips back to "Get it" after a flash of "Downloading". When the release has no signed update files, the bar now goes straight to the release page ("Open page") and no longer shows a download that never starts.

## [0.314.0] - 2026-11-14

### Added
- Boards: copy, cut and paste what's selected (Ctrl/Cmd + C, X, V, or the Copy and Paste buttons by Delete). Items go on the system clipboard, so they paste into another board or into the desktop app, and a paste lands offset and selected.

### Changed
- The + menu has a line for each kind of note: Note, Checklist, Quote and Board. Each opens its own screen, without the switch between kinds at the top.
- A new board asks for its name and category first. Tap (or click) the blank board to start drawing; closing the screen makes no board.
- The Favourite star sits beside the ⋯ button in a note, when reading and when editing, and lights up when the note is one.
- Boards: dragging a selection box on empty space now highlights what it covers while you drag, not only when you let go; a group you move keeps its outline.
- Settings → Imports is now Connections, since it holds the services LifeLog stays in step with (Steam, AniList, Stremio, Waypage, Google Wallet) as well as one-off imports. Searching Settings for "imports" still finds it.

### Removed
- Changing a saved note's kind from its ⋯ menu.

## [0.313.0] - 2026-11-13

### Added
- Discover: a category with more than one list to show gets a switch in its card's head (games: RAWG or IGDB; books: NYT bestsellers or Hardcover's trending). Your pick is remembered on this device.
- Hardcover as a books source (or fallback): each match shows its series and place in it ("Mistborn #2"), a pick brings the author, pages, rating and blurb, finishing a book offers the next one in its series, and Discover's Popular shows what's trending on Hardcover. Set it up in Settings → Media lookups with your Hardcover API token; a browser needs the proxy, the apps don't.
- IGDB as a games source: "IGDB" and "IGDB + Steam + GG.deals" in a category's source or fallback, so a games category still finds things when RAWG is down. It brings the cover, rating, genres, description, a typical play time, early access for any game (not only Steam ones), Discover's Popular and Coming soon lists, and next in the series. Set it up in Settings → Media lookups with a free Twitch app's client ID and secret; a browser needs the proxy, the apps don't.
- A SteamGridDB or Steam games category with no RAWG key gets its Discover lists from IGDB.
- An Investments widget on Android: what you hold, its gain and today's move, then each ticker with its close, the day's change, a month's sparkline and an "At target" tag. Tap a ticker to open it. It shrinks down to the total (or your first ticker when you hold nothing), and hides the amounts when the lock's "Hide in widgets" is on. With a watchlist, the app now refreshes every ticker's price when it opens (still at most once in six hours), so the widget stays current.
- Stremio sync, read only: in Settings → Imports, sign in to Stremio once (your password is only used to sign in; the key Stremio sends back is kept, synced like your other keys and left out of exports) and pick where movies and shows go. Sync Stremio brings your library into the Backlog, what you're partway through into In progress with the episode you're on, and watched movies onto the Timeline on the day you last played them, all through the review. Titles are matched on TMDB when you have a TMDB key. An automatic check (every open to monthly) only offers the review. Nothing is ever changed on Stremio, and Sign out ends the session.
- Reading log from Waypage (Settings → Imports → Waypage reading): with Waypage's Share reading activity on, LifeLog reads what you read there every few minutes, with a read-only token for your Waypage sync repo. Make a token on GitHub opens GitHub's form already filled in (name, a year, Contents: Read-only), so you only pick waypage-data, generate and paste; the repo is guessed from your LifeLog sync, and pasting the token reads at once. A book, audiobook, comic or serial already in your Backlog starts there and shows how far you are (62%, or ch 31/40), one you don't have comes in by itself, and finishing it in Waypage puts it on your Timeline on that day. You pick which category each kind goes to; articles stay out unless you pick one.
- One that's already on your Timeline (a re-read), or matches a backlog title by another author, waits in a review list there: Same one, Add, or Never.
- Reading and listening minutes from Waypage fill the minutes habit you pick, on top of the minutes you add by hand.
- The AI bridge has `lifelog_waypage` (what's being read, what finished, the review list) and `lifelog_waypage_review` (answer a review row).

### Changed
- The ticker search answers a little sooner after you stop typing, and a word you've already searched answers at once without asking Tiingo again.
- The line under each Settings row is now a few words on what that page holds (Tabs: "Show, hide and order tabs") instead of a status that could run to two lines. Only something that needs you still shows there: Sync off or its backup file needing permission, and errors recorded under About. About also still shows the version number.
- On a computer the search box grows into the top bar's free space, up to about twice its old width.

### Fixed
- Watch a ticker: the search as you type no longer fails silently. It shows "Searching…" while it asks, says when no US ticker matches, and says what went wrong (no key, a key Tiingo turned down, the hourly limit, or a web proxy that needs redeploying for the search route).
- A full ticker you type (like VOO) still completes with its name when the search itself fails, through the same lookup prices use.
- The Settings button no longer slides off the right edge in a narrow or zoomed-in window: when the top bar runs out of room, the tabs show only their icons (hover for the name) instead.
- The outline around a hovered or focused cover on Home → In progress is no longer cut off at the row's edges.

## [0.312.0] - 2026-11-12

### Added
- Investments: log your buys and sales on a ticker for a Holding (shares, average cost, value and gain, what sales made), with buy and sell marks and a dotted "your average" line on the chart, and a "You hold" total over Watching.
- Investments: Compare under Pins shows the change between any two pins, or a pin and the latest close.
- Investments: a notification when a ticker closes at or under its target (Settings → Notifications → Investment targets), checked at launch, on coming back and in Android's background refresh.
- Investments: tap the chart to hold a day (Pin this day, Buy on this day), then drag or hover to read the move from it.

### Changed
- Investments on a phone: the tickers run as chips over the chart, the Range row fits on one line, and the chart is taller.

## [0.311.0] - 2026-11-12

### Added
- Android: the quick add widget's buttons open a small window over the home screen instead of the app. Add an entry (category, day, rating, notes), an expense (category and subcategory, or Auto), a backlog item (starred or not), a note or a checklist item, and it's added the next time LifeLog opens. "Open in LifeLog" takes what you typed to the full form. Turn it off in the widget's settings to have the buttons open the app as before.
- Android: the checklist widget's + and its list headings open the same window on that list; a new item shows on the widget at once and stays open for the next one.

### Fixed
- On a phone, dragging a finger across an Investments price chart scrubs through the days again instead of swiping to the next Ledger mode. Lifting the finger clears the price; a tap still holds the day with Pin this day.
- Date boxes (an entry's Started and Finished, and every other date box) now show the date format chosen in Settings → Appearance → Dates instead of the phone's or browser's own. The calendar that opens from one still follows the device's language.
- Selecting notes no longer shrinks a list to its title: its items stay on the card, read-only, and a press anywhere on it selects it.

## [0.310.0] - 2026-11-09

### Added
- Boards can hold pictures: the Image button in the board's toolbar (or I), a paste, or a picture dropped on the board. A picture moves, turns and resizes at its own shape (hold Shift to stretch it), and it's kept and synced like the pictures in notes.
- Excalidraw drawings come in with their pictures. A picture from your vault comes in when its file is picked with the drawing (or later with Find in folder); until then it's a dashed box with its file's name. A web picture is shown from its address each time, so it needs a connection. Cropped pictures stay cropped.
- The Ledger has a third mode, Investments: a watchlist of US stocks and ETFs. Each ticker gets a price chart (1M, 3M, 6M, YTD, 1Y, 5Y or Max), a sparkline and its change in the list, an optional target price and note, and pins on the days you want to compare, with the change between each pin and since the last. Prices come from Tiingo with a free key of your own (Settings → Media lookups), in US dollars, adjusted for splits and dividends; in a browser they go through the CORS proxy. "Ticker to watch" is in the + menu.
- AI bridge: `lifelog_watchlist` (with prices when the app has a Tiingo key), `lifelog_watch_ticker`, `lifelog_update_ticker`, `lifelog_unwatch_ticker`, `lifelog_add_pin`, `lifelog_update_pin` and `lifelog_delete_pin`.

### Changed
- Settings → Notes → Clean up counts the pictures on boards too, and won't run while your boards can't be loaded from GitHub, so a board's pictures are never removed.
- Exported board PNGs and SVGs carry their pictures inside.

## [0.309.0] - 2026-11-09

### Added
- Excalidraw drawings come in as boards: pick an Obsidian `.excalidraw.md` (or a `.excalidraw` file) with Markdown import, or import the whole vault folder. Rectangles, ellipses, diamonds, lines, arrows, freehand and text keep their place, size, angle, colour and stroke; solid fills keep their colour (softer on dark themes). Images, frames and embeds are left out, and the review says how many
- The AI bridge can fill in a habit's past in one go: mark every day in a range as done, set each day to a value, or spread a total (like 100 hours on a timed habit) evenly across a range or a list of days. It works on weekly, monthly and yearly goals too, and one undo takes it all back.
- The AI bridge can change many expenses at once by filter (move them to another category or subcategory, or set their project), with a preview first.
- The AI bridge can spread one expense over several months, like a yearly payment counted month by month.
- The AI bridge can add text to a note without rewriting the whole note, so a long note can't get cut short.
- The AI bridge can send a timeline entry back to the backlog or back to In progress.
- The AI bridge can merge two habits that track the same thing, adding their days together.
- Settings → Media lookups shows whether each API key works, next to its name: Working, Key refused, Limit reached, Needs the proxy or No answer. It checks when you open the page and again after you change a key or the proxy.
- The sign-up and key pages named under each API key are now links.
- The Ledger spots a bill you've been logging by hand: the same note, on about the same day each month (or weekday each week), at one price or after one price change. A card above Recurring offers Make recurring, which turns those expenses into the new bill's charges, each keeping what it cost; Not a bill stops the suggestion on every device.
- Add expense remembers: type a note you've used before and the category (and subcategory) it was filed under last time is picked for you, with a line saying so. Pick a category yourself and it stays. Google Wallet payments on Android now keep the subcategory too.
- The Ledger's Summary has "<Month> so far": each category's spending this month, where it's heading by month end, and its usual month (the three before), flagged when it's heading 25% or more over. Bills count at their price and trips are left out, so rent on the 1st doesn't look like a spending spree.
- Bridge tools: `lifelog_bill_suggestions`, `lifelog_make_bill_recurring`, `lifelog_dismiss_bill_suggestion` and `lifelog_month_pace`; `lifelog_add_expense` can leave out the category and take the one its note had last time.
- A note's ⋯ menu has Copy text, in Read and in Edit: the title and words as plain text (a checklist as `- [ ]` lines, a quote with who said it), including words not saved yet.
- Favourite in a note's ⋯ menu, so a note can be starred from inside it.
- On a phone, swipe left while reading a note to edit it, and right while editing to save and read it.

### Changed
- Home scratchpad: the Note / Board switch moved to the bottom bar beside Save to Notebook, and "Saved" moved up next to the Scratchpad title

### Fixed
- When the AI bridge marked a habit on a day before its start date, the mark was saved but never counted. Now the start date moves back to that day.
- A RAWG search that comes back empty now says why (the key was refused, the monthly quota or rate limit is used up, or RAWG didn't answer) instead of just "No matches found", and each failure goes in Settings → About → Errors.
- Picking a SteamGridDB game fills it in faster: its Steam lookup and its RAWG rating, length and genres now load side by side instead of one after another, and the sync button keeps spinning until they're done.
- A game, film or book lookup that never answers gives up after 15 seconds instead of holding the sheet forever.
- On/off switches no longer get a big blue frame when the pointer is over them or after a tap on a phone; the keyboard focus ring now hugs the switch
- On/off switches are a true pill again: their ends were drawn as an oval, which made them look pinched

## [0.308.0] - 2026-11-08

### Added
- Home has a Ledger card: what you've spent this month so far, how that compares with last month by the same day, where the money went (a bar and the top three categories), your latest four expenses, and an Add expense button. Move or hide it from View like the other sections.
- The AI bridge's `lifelog_home` reads the Ledger card too.

### Changed
- On a computer, four Home sections side by side now sit two by two instead of three and one.

## [0.307.1] - 2026-11-08

### Changed
- The entry sheet puts Started on the left and Finished on the right, in the order they happen.
- Home's Note / Board switch is slimmer, about the height of the section title.
- In Board mode the scratchpad drops the "Tap to draw" and "Syncs like your boards" labels, and the board is as tall as the note would be, so switching doesn't move the page.
- The scratchpad is taller (240px before it grows), and its button is Save to Notebook in both Note and Board (was Make a note / Keep as a board).

### Fixed
- Hovering the rating stars in the entry sheet previews the rating you'd set: every star up to the pointer lights and the rest dim, instead of lighting only the one under the pointer and leaving a gap.

## [0.307.0] - 2026-11-06

### Added
- Settings → Keyboard, on a computer: change any shortcut (click its key, press the new one), turn it off with ×, give it a second key with +, put one back with ↺, or Reset all. A key another shortcut was using moves over, with Undo. Each tab can have its own key, and the Shift hint and the ? list show your keys. They sync, so the browser and the desktop app match.
- Home's scratchpad has a Note / Board switch. Board shows a drawing you open in the full-screen board editor, and Keep as a board files it in your Notebook and starts a blank one. The switch is remembered per device; the drawing syncs like your other boards.
- The AI bridge's `lifelog_home` shows the scratch board's text, `lifelog_boards` marks it, and `lifelog_update_board` takes `keep`.
- On a computer, Ctrl+E (Cmd+E on a Mac) switches an open note between Read and Edit, even while typing. Read saves first, as the button does. It's in the ? shortcuts list.

### Changed
- Dropdowns open the app's own list instead of the system's, in every theme: a menu under the field on a computer, and a sheet from the bottom with large rows on a phone. Arrow keys, typing to jump to an option and Escape work as before.
- On a computer, Home's Coming up, Scratchpad and Pinned notes sit side by side in one row when they're next to each other in your order (two across on a narrower window). On a phone they still stack.
- On a computer (desktop app and browser) Home is now the first tab. On a phone it stays in the middle of the bottom bar. A tab order you set yourself in Settings → Tabs is kept.
- Settings → About: What's new is folded shut until you open it, so the page opens on the links and credits instead of a long changelog.
- Reading a note shows its written and edited dates in the bar at the bottom, the same place as the editor, instead of under the text.

### Fixed
- The Home tab's In progress row had the system's grey horizontal scrollbar on a computer; it now has the app's own, like every other scrollbar.
- An open note now has the ⋯ button while reading it, not only while editing: Make entry, Pin to Home and Delete note are there in both.

### Removed
- The note editor's Save button. Closing a note (×, Escape, phone Back or a tap outside) keeps what was written; a new note left empty just closes. Ctrl+Enter still saves and closes.

## [0.306.0] - 2026-11-06

### Added
- On a computer, F jumps to search so you can start typing, and Escape clears the search and leaves the box.
- Tab opens and closes Settings (inside a text field it still moves to the next field).
- Hold Shift to see each tab's number key beside it.
- The computer's top bar shows the same icons as the phone's tabs.
- In the computer app, Ctrl+scroll and Ctrl +/- zoom the view in and out, as in a browser.
- A Home tab, in the middle of the tab bar: what you're in the middle of, what's coming in the next two weeks (releases and new episodes, recurring charges, habits still left), a scratchpad, and the notes you pin to it. A fresh start opens on Home; a reload stays where you were.
- The scratchpad syncs between your devices, and Make a note turns what's in it into a note and clears it.
- Pin to Home in a note's ⋯ menu (and its right-click menu on a computer) puts that note on Home. It stays in the Notebook too.
- Home's View button orders its sections and turns each one on or off, for this device. Settings → Tabs turns Home off.
- The AI bridge has `lifelog_home`, `lifelog_set_scratchpad` and `lifelog_pin_note`.

### Fixed
- ? opens the shortcuts list again on keyboards where Shift+/ doesn't type "?" (it was focusing search instead), and F and N work on a Hebrew layout too.

## [0.305.0] - 2026-11-06

### Added
- On Windows and Linux, clicking a reminder or heads-up opens LifeLog where it points: the habit, the Ledger, Upcoming or the Backlog.
- Right-click menus on a computer: rows in the Timeline, Backlog, Ledger, notes, boards and habits have their own actions (Open, Move, Set as Done, Star, Favourite, Archive, Delete and more). Select starts selecting from that row, and with items selected the menu acts on all of them.
- Settings → Desktop on Windows and Linux: Start at login (moved from Notifications), whether a login start opens the window or stays in the tray, and whether closing the window keeps LifeLog in the tray or quits.

### Changed
- On Notebook's cards the date, category and star sit at the foot, under the note.
- Add image moved into the note's ⋯ menu, and the foot only shows a saved note's dates, on the left.
- The View options moved out of the note: Notebook's own View button has them (line numbers, text size, open a note in).

### Fixed
- The computer app now keeps checking GitHub every 10 minutes while it sits in the tray, and once more just before a habit reminder rings, so a habit already ticked on your phone no longer rings on the computer.
- On a phone a note fills the screen to its edges again: the bar and the foot clear the status and gesture bars once, instead of the note floating with the page showing above and below it.
- The category chip in a note's editor opens the picker wherever you tap it.
- Back on the phone (and Escape) closes a note, whether you're reading or writing it.
- Switching a note to Edit no longer opens the keyboard; tap where you want to type. A new note still starts typing.
- A quote's opening mark sits in the line at the same size as its closing one.
- A board's card no longer shows the boards icon by its name.
- A checklist's card has the same colour as the other notes, and on a phone its header no longer sticks over the month's.
- The install notes on a release no longer promise an iPhone or Linux file that is only built when asked for.

## [0.304.0] - 2026-11-04

### Added
- LifeLog for Windows and Linux: LifeLog-setup.exe on each release, and LifeLog.AppImage (or .deb) when a Linux build is asked for. It opens offline, looks up Steam, SteamGridDB, GG.deals and Google Maps without the proxy, and saves exports with the system's Save dialog.
- On a computer, closing the window keeps LifeLog in the tray, with Add entry and Add expense. Habit reminders and the charge, release-day and price heads-ups ring while it runs, and Settings → Notifications can start it at login.
- The computer app updates itself from the update bar once the release has signed update files, and opens the release page otherwise.
- Notebook has a View button: line numbers down the side of the note editor, the text size for writing and reading, and which view a note opens in.
- A checklist's items can be moved in the edit sheet: drag a row by its handle, or use the arrow keys on it.

### Changed
- The import review is laid out again for every import. On a computer it fills the window in three columns: filters (years and months, category, kind, what to show, new categories), the list with month headings, and a preview of the row you're on, notes drawn with their pictures. ↑ and ↓ move through the list, Space takes a row in or out, / searches. On a phone it fills the screen, the filters sit behind chips, and tapping a row opens its preview with Edit and up and down.
- A Google Maps list into a trip gets the whole window: the map beside the list on a computer, the screen on a phone.
- A Markdown note whose title is only a template's label, like "Note:", is named by its first sentence. Notes imported before with that label still count as already in your notes.
- A note opens as one page for reading and writing, with Read and Edit at the top. It fills the screen on a phone and is a wide sheet on a computer. The title is a big plain line, the category a small chip under it, and the dates sit at the foot.
- A note's kind, Make entry and Delete moved into the ⋯ menu. A new note still picks its kind at the top.
- Notes open to read by default, from the feed too. Notebook → View → Open a note in sets it back to the editor. Checklists still open ready to edit.

### Fixed
- Editing a checklist no longer shows an Add image button.

## [0.303.2] - 2026-11-03

### Changed
- Habit grids have smaller cells (at most 22px) spread across the card, faint lines between the days, and a ring around today's cell. The day letters are centred, so M and W line up with the rest.

### Removed
- The thin "week met" bar on weekly goals. Over or under the grid it looked like a row of cut-off cells and made those cards taller than the rest; the streak and Insights still say which weeks were met.

## [0.303.1] - 2026-11-03

### Fixed
- A long goal button ("1h15 of 3 hours this week") spilled out of its border beside the time buttons. It now reads "1h15 of 3h", since the line under the name already says "3 hours a week", and the row wraps if it still doesn't fit.
- On a weekly goal, the bars that mark a met week sat on top of the grid and looked like a row of squares cut off. They're under the grid now.

## [0.303.0] - 2026-11-03

### Changed
- A habit card's buttons sit under its grid, above Insights, and the grid fills the card's width. A timed habit's goal and its +15m / +30m / +1h buttons share one row.
- The best run and kept rate moved from under the name to the Insights line.

### Fixed
- A habit done several times a day showed its count twice on the button ("2 2 of 3"); it reads "2 of 3". Goal buttons are one size of text, so "0 of 3 this week" is centred.

## [0.302.0] - 2026-11-03

### Added
- Habits has a View button. Its one option hides the Left to do panel, on this device only.

### Removed
- The "Done for now" line under Left to do.

## [0.301.0] - 2026-11-03

### Added
- Settings → Appearance → Dates: choose which day the week starts on (Sunday, Monday or Saturday) and how dates are written (3 Nov 2026, Nov 3 2026, 03/11/2026, 11/03/2026 or 2026-11-03). Both sync to every device.
- The week start moves weekly habit goals, the habit grid's columns and rows, the Timeline calendar, the weekday choices in the habit and recurring-charge forms, and the widgets. A Saturday week makes the weekend Friday and Saturday.
- Every date the app shows follows the chosen format: Timeline, Backlog, Ledger, Habits, Notes, Boards, Travel, Recap, Search, History and the widgets.

### Changed
- The keyboard shortcuts hint at the foot of Settings shows only on a computer, and pressing ? there now opens the list.

### Removed
- The version line at the foot of Settings. It's on Settings → About.

## [0.300.1] - 2026-11-03

### Changed
- A habit's form asks how often once: every day, certain days, each week, each month or each year. 0.300.0 asked it twice, once for the goal's period and once for the days.

## [0.300.0] - 2026-11-03

### Added
- Goals on habits: a target counted over a week, a month or a year ("Workout, 3 times a week", on any days), or in minutes ("1 hour a day on a project"). A goal's streak counts weeks, months or years in a row, and the time sheet, the +15, +30 and +1 h buttons, and the grid record minutes.
- Left to do at the top of Habits, in place of the "3 of 6 today" line: what's still open today, this week, this month and this year, how much each needs, and a button that does the next bit.
- The habits widget shows weekly goals and timed habits ("2 more this week", "35 min left") and says how many are left. On Android its settings add "Only what's still left". On iPhone what's left comes first.
- Bridge: `lifelog_add_habit` takes `period` and `unit`, `lifelog_mark_habit` takes `add` (e.g. 30 minutes), and the new `lifelog_habits_left` lists what's still to do.

### Changed
- Habit reminders for a weekly, monthly or yearly goal stop once the period's target is met.

## [0.299.0] - 2026-11-03

### Added
- **Test builds** in Settings → About: try a change before it's released.
  On Android, Install puts it over the LifeLog you have and keeps your
  data; in a browser, Open runs it in place with a bar at the top to get
  back; on iPhone, Get it opens the build's page for AltStore or SideStore.
  **Back to the release** puts the released version back. A test build
  syncs with your data like the release does, so Settings → History → Undo
  takes back anything it gets wrong.

## [0.298.0] - 2026-10-31

### Added
- **Backlog items remember where you stopped.** Moving something from In
  progress back to the Backlog always kept its episode or chapter count;
  now the Backlog row shows it too ("Ep 7", "Ch 12"), in every row layout
  and in a cover's hover details, wherever the category counts episodes.

## [0.297.0] - 2026-10-31

### Added
- **Images in notes.** Add image under a note's text, or paste or drop a
  picture into it. Each one sits on its own line where you put it, shows in
  the note's card and full width when you read it, and has a thumbnail with
  × in the sheet to take it out. A big photo is shrunk to 1600px first.
- **Obsidian notes keep their pictures.** Import Markdown files with their
  images, or pick the whole folder, and each `![[photo.png]]` or
  `![](attachments/photo.png)` comes in with the note. A picture that wasn't
  among the files shows as a dashed line naming it, and the toast's **Find
  in folder** fills those in from a folder you point it at. On Android the
  folder picker brings images too.
- **Clean up images** in Settings → Notebook removes the ones no note
  shows any more.
- The AI bridge can see a note's images (`lifelog_note_images`) and add one
  (`lifelog_add_note_image`).

### Changed
- Images live on GitHub in your data repo, on a branch of their own
  (`lifelog-images`), never inside lifelog.json: a save still uploads only
  your notes, and each image is uploaded once, before the note that shows
  it. They're kept on each device after first view, so they show offline.
- An image on a web address in a note isn't loaded: it shows as a link, so
  reading a note doesn't tell another site you did.

## [0.296.1] - 2026-10-30

### Changed
- **Pick's chips in three rows.** Starred and Bought sit on a row of their
  own under the categories, and the length chips under those.

## [0.296.0] - 2026-10-30

### Changed
- **Pick and Spin are one button.** The Backlog's Pick opens one sheet,
  Pick for me, with Backlog and My list at the top. Backlog draws from your
  list: the card flicks through titles and settles on the pick, or turn on
  Wheel to spin for it in the same sheet. My list is the wheel of your own
  options, as Spin was. The sheet remembers which you used last.
- **A bigger pick.** The card shows the cover upright beside the details,
  and on a computer the sheet spreads over two columns with the cover or
  the wheel large on the left.
- **Bought** in the pick lets through a category with Bought switched off,
  as the Show row does.

### Added
- **Start from the pick.** Start moves the pick to In progress in one tap.
- **Short, Medium or Long.** Length chips narrow the pick, each title judged
  in its own unit: up to 5 hours, 250 pages, 13 episodes or 50 chapters is
  short; 25 hours, 500 pages, 40 episodes or 200 chapters and up is long.
- **For AIs:** `lifelog_pick` picks at random from the backlog, and
  `lifelog_backlog` takes a `length`.

## [0.295.0] - 2026-10-30

### Added
- **Hover a cover for its details.** On a computer, in the Covers layout
  (Backlog and Timeline), holding the pointer over a cover shows its
  release, its scores (the source's rating, OpenCritic, Metacritic users),
  How Long to Beat times or its length, and, for a game you haven't
  bought, the price and your price alert. Phones are unchanged.
- **Open what you already have.** Typing a title in Add entry or Add to
  backlog, a suggestion you already have gets an Open button that takes
  you to its card instead of adding a second copy.

### Changed
- **Search shows covers and status.** Timeline and Backlog results carry
  their cover, a star and bag icon on the right for starred and bought,
  and tags for Completed (with its stars), In progress, Dropped, Early
  Access and how far a show has run.

## [0.294.0] - 2026-10-30

### Changed
- **Big covers carry their category.** With cover art set to Big, the
  category is a label across the bottom of the cover, so a Timeline row
  is no taller than its cover. With Small covers, month rows are back to
  one line with the category and author beside the title.
- **In progress rows match.** The category sits under the cover with
  Small covers and on it with Big ones, so the title gets the row.

## [0.293.1] - 2026-10-30

### Changed
- **The episode count says the state in colour.** On In progress, the
  count is in the airing colour while a show is airing or a manga is
  publishing, and green once it's all out, so the words Airing,
  Publishing and Complete are gone from those rows. When nobody knows the
  total yet it shows a ?: 29/? for a manga still publishing. On hiatus and
  Cancelled still show as words.

## [0.293.0] - 2026-10-30

### Changed
- **Timeline rows give the title more room.** With cover art on, an
  entry's category now sits under its cover with its full name (narrow
  month cards used to shrink it to a dot), and a book's author sits on
  its own line under the title instead of beside it. Rows are a little
  taller. With cover art set to None, the row stays one line as before.

## [0.292.4] - 2026-10-30

### Changed
- **Better search for AIs using the bridge.** `lifelog_search` now finds
  an item when every word of the query is in it, in any order ("coffee
  berlin" no longer needs the two words side by side). It can be narrowed
  to one collection, category or expense subcategory, searches expense
  subcategories, and shows each hit's category (notes included, expenses
  as Category › Subcategory). Its description now points an AI to the
  expense and spending tools for reviewing a whole category, instead of
  searching over and over.

## [0.292.3] - 2026-10-30

### Fixed
- **No seam under the top bar.** A header stuck under the top bar while
  scrolling (a Timeline year or month, a Backlog section, a trip's map)
  could leave a thin line of the page showing between the two on a phone.
- **Sync status and version line up.** The sync line under the logo and
  the version under Settings now sit on the same line.

## [0.292.2] - 2026-10-30

### Changed
- **A shorter count on In progress.** It reads 5/6/12 now: watched, out,
  all of it (5/12 once a show is fully out). With the count saying how many
  are out, "Airing" under it is gone too; On hiatus still shows.

## [0.292.1] - 2026-10-30

### Changed
- **One count on In progress.** For a show still airing, your episode
  count and how many are out share one line: "Ep 5 · 6 of 12" is episode
  5 watched, 6 of 12 out. The airing line under it just says Airing. The
  sheet shows "6 of 12 out" beside the count.

## [0.292.0] - 2026-10-30

### Added
- **AniList syncs both ways.** Settings → Imports → AniList → Sync
  automatically now applies what changed on your lists instead of just
  counting it: a title you started there starts here, one you completed
  moves to your timeline on the day AniList has it finished, a dropped or
  paused one is dropped, and new titles come in. Choose Every open (no more
  than every 10 minutes), every day, 3 days, week or month, or Never.
  Sync AniList does the same at once. Only completed titles AniList has
  no dates for wait for you to review. Undo in the toast takes a sync back.
- **An episode count on In progress.** A + on the row moves it on by one;
  the item's sheet has − and + to set it. It shows for AniList categories,
  and for any other where you tick the category's new Episode count switch
  (a TV category, say). For an AniList title the count syncs both ways.
- **Sign in to AniList to send changes back.** Settings → Imports → Send
  changes to AniList: paste a client ID, sign in, paste the token. Then
  your episode counts, starts, finishes and drops go to AniList, and
  titles you add here after signing in are added to your lists there.
  Signed in, private lists work too.
- When a title changed on both sides, the newer change wins; with no time
  to go by, the further one does (Completed over Watching, more episodes
  over fewer). Removing a title here never removes it on AniList, and the
  sync won't bring it back.

## [0.291.1] - 2026-10-30

### Fixed
- **Titles in narrow month cards.** On a computer, a Timeline row with a
  category and a rating could squeeze its title down to one letter. In a
  narrow month the category now shows as its dot (hover for the name), the
  rating as ★4, and a book's author and the months-spanned chip give way,
  so the title gets the row.

## [0.291.0] - 2026-10-30

### Added
- **A calendar for the Timeline.** View → Layout → Calendar shows a month
  at a time: each day you finished something shows its cover (on a
  computer, the titles), with +N when there's more than one. Tap a day to
  list what you finished on it; tap one to open it. Entries without a day
  sit in No day set under the month. Use ‹ › to change month. Only
  entries logged since 0.281.0 have a day, so older months are mostly in
  No day set until you add days to them.

## [0.290.1] - 2026-10-29

### Changed
- **A cover opens the item, the same as a list row.** Tapping a cover in
  Covers opens the item's normal sheet. The swipe card with previous and
  next is gone.

## [0.290.0] - 2026-10-29

### Changed
- **Covers is a layout now, not a mode.** Choose List or Covers with the
  View button at the top (the sliders), and it applies to every Backlog
  mode: the List, Next releases (with the date under each cover) and
  Discover (tap a cover to add it). Tapping a cover still opens the card
  you swipe through.
- **The Ledger's project filter is a Show row**, like the Backlog's: No
  project and Project, with icons. Turning one on turns the other off, and
  tapping Show clears it.

### Added
- **Covers on the Timeline.** View → Layout → Covers shows what you
  finished as cover art under each month, with your rating under the
  title. Tap one to open the entry.

## [0.289.0] - 2026-10-29

### Added
- **Covers, a new Backlog mode.** The same list as a wall of cover art,
  three across on a phone and wider on a computer, with the same
  categories, Show row, search, sort and bands. A star, a bag or a bell in
  the corner says starred, bought or price alert. Swipe to it from the
  List, or pick it from the tab's modes; it can be turned off or moved in
  Settings like the others. Hold a cover to select it.
- **Swipe through the covers.** Tap a cover to open its card with the big
  art, then swipe left or right (or use the arrows, or the arrow keys on a
  computer) to go to the next or previous title. Open goes to the item.

## [0.288.0] - 2026-10-29

### Added
- **Subcategories in the Ledger.** An expense category can hold
  subcategories, like Games, Books and Cinema under Entertainment. Add them
  in the category's sheet (the pencil on its chip). The category picker
  lists them under their category like folders: pick Entertainment for the
  category alone, or Games under it. Totals for Entertainment still
  include everything in it.
- Turning on a category's chip shows its subcategories' chips beside it,
  plus Only Entertainment for the expenses with none, so you can see what
  Games alone cost. Filtered to one category, a month's breakdown splits
  by subcategory too.
- Summary's By category shows each subcategory's bar under its category.
- Recurring bills take a subcategory, kept through a price change. Renaming
  a subcategory moves its expenses with it; removing one leaves them in the
  category. The Ledger CSV has a Subcategory column, and search finds
  expenses by it.
- Two devices adding subcategories to the same category before they sync
  both keep theirs.
- The AI bridge can add, rename and delete subcategories, file expenses and
  bills under them, and total spending by subcategory.

## [0.287.0] - 2026-10-29

### Added
- **Sort the Backlog by length.** "Length, shortest" in the sort menu puts
  the quickest things first inside each band: hours for games and films
  (a Steam game's How Long to Beat main story when it has one), pages for
  books, episodes for shows, chapters for manga. Anything with no length
  goes last.

## [0.286.0] - 2026-10-29

### Added
- **Not bought and Price alert in Show.** Not bought lists what you still
  have to buy (categories with Bought switched off stay in). Price alert
  lists the Steam games you've set a price on and haven't bought yet.
  Bought and Not bought turn each other off, and so do Bought and Price
  alert. Tap Show to clear the row.

## [0.285.0] - 2026-10-29

### Added
- **Show Starred or Bought on the Backlog.** A Show row under Categories
  narrows the list, Next releases and the random pick to what you've
  starred, what you've bought, or both at once. Categories with Bought
  switched off stay in when Bought is on, since there's nothing to buy
  there. Tap Show to turn both on or off.

## [0.284.1] - 2026-10-28

### Changed
- **Folds open smoothly.** Advanced in the add and edit sheets, Sync's
  advanced settings and error log, a habit's Insights and a place's hours
  now grow open and shut instead of snapping. On iPhone they still open
  at once.
- **Menus and notices settle in.** The + menu, the sheets' ⋯ menus and the
  tab menus on a computer open a touch slower and softer, and menus and
  notices now go away faster than they arrive.

## [0.284.0] - 2026-10-27

### Added
- **AI changes show in History.** A change Telemachus (or any AI using
  the bridge) makes now has its own row in Settings → History, tagged with
  the AI's name, and **Undo** takes back just that change on any device.
  Boards and Trips history name it too.
- **More the AI can do.** Through the bridge, an AI can now start a habit,
  add a recurring bill, add or delete a category or project, read the
  Timeline's stats for any year, read a habit's insights, list what's
  coming out from the backlog, and make many changes at once as one save
  that one undo takes back.

## [0.283.0] - 2026-10-27

### Added
- **Charged on, for weekly and yearly bills.** A weekly recurring expense
  picks its weekday, and a yearly one picks a month and day (no year),
  the way a monthly one already picked its day. The list says "Weekly, on
  Mondays" or "Yearly, on 3 March".
- **Sheets without cover art look like the rest.** An item linked to
  Steam, TMDB, AniList or another source gets a block in its category's
  colour where the cover would be, with the scores, links and times in the
  same places. Plain entries stay as they were.
- **How often game times are checked.** Settings → Imports: Off, every
  day, every 3 days, every week or every month (the old default).

### Changed
- The recurring expense Currency dropdown is as wide as the others.
- A yearly bill on 29 February falls on the 28th in other years, instead
  of 1 March.

## [0.282.3] - 2026-10-27

### Fixed
- Game times no longer re-check the same games on every launch when the
  lookup fails. A game whose lookup failed waits a day, the run stops
  after three failures in a row, and Activity now says it failed and why
  instead of "Nothing new". A game Augmented Steam doesn't know counts as
  checked.

## [0.282.2] - 2026-10-27

### Changed
- **Scores say where they're from.** The pills on a sheet's cover read
  "Metacritic 95", "OpenCritic 94", "TMDB 8.4", "AniList 85%", "Open
  Library 4.4", "MyAnimeList 8.1" or "Google Books 4.2", for every kind of
  item, not just games. Timeline entries keep their score too now. A
  game's Metacritic user score shows only when it has no Metacritic critic
  score.
- **A show's status on the cover.** Beside its seasons and episodes: Airing
  (or S2 airing, Complete, On hiatus, Cancelled) and how many are out.
- Under the cover, only the release year, the price and the description
  stay: the score, the status and "Bought" were already on the cover.

## [0.282.1] - 2026-10-26

### Changed
- **Lengths on the cover.** A film's runtime, a show's seasons and
  episodes, a book's pages and a game's playtime now sit along the bottom
  of the sheet's cover, labelled, the same way How Long to Beat's times do.
- The OpenCritic and Metacritic user scores are small number pills in
  the cover's top-left corner. The store links are always in the top
  right, with or without game times.
- A backlog game's Price alert field hides once it's marked Bought, and
  the long explanation under it is gone.
- The backlog sheet's Bought button is a shopping bag now, so it can't be
  mistaken for Done's check.
- A saved backlog item's sheet no longer has the ▶ In progress button;
  More… → Move to In progress and Back to backlog do that. A new item
  keeps ▶, since it has no More… yet.

## [0.282.0] - 2026-10-26

### Added
- **How Long to Beat times for Steam games.** A game with a Steam App ID
  gets its Main Story, Main + Extras and Completionist times, and the
  game's sheet shows all three by name along the bottom of the cover (or
  in a row under the title when there's no cover). A tap opens the game
  on How Long to Beat. Main Story replaces RAWG's playtime as the game's
  length, unless you pinned the length in Advanced.
- **Review scores in the sheet.** The OpenCritic score and the Metacritic
  user score sit under the cover, each a link to its page.
- Both come from Augmented Steam's API through your CORS proxy (none
  needed on Android). The app fills in up to 40 games each time it opens,
  checks each game again once a month, and a sheet asks for its game
  straight away. Settings → Imports → Game times and scores turns it off.

## [0.281.1] - 2026-10-24

### Changed
- An entry's Finished and Started dates sit side by side on a phone too.
- The "Added" line in the entry, achievement and backlog sheets moved
  below the notes.
- In the expense and recurring expense sheets, Category and Project sit
  side by side, and so do a recurring expense's start and stop dates and
  a pause's from and until.

## [0.281.0] - 2026-10-24

### Changed
- **One date picker for an entry's dates.** The entry sheet's Year box and
  Month list are now a single Finished date, and Started is a date too.
  The day is saved for later but nothing shows it yet; entries from before
  keep their month and gain no day until you pick one.
- **In progress has its own group in Search**, instead of showing up
  under Backlog.

### Fixed
- Notes carry over when you mark a backlog item Done, as they already did
  when moving an entry back to the backlog. The AniList Completed sync and
  the bridge's finish tool keep them too.

## [0.280.1] - 2026-10-23

### Changed
- On a phone, a show's airing state on the In progress card sits on its
  own line under how long you've been watching it.

## [0.280.0] - 2026-10-23

### Added
- **Shows say whether they're airing in Discover and In progress.** A
  TMDB show in Discover now reads like an anime there: "S3 airing · 4 of
  8", "Season complete · more coming" or "Complete". And a show on the
  Timeline's In progress card says the same after how long you've been
  watching it.

## [0.279.0] - 2026-10-21

### Added
- **Background refresh on Android.** Settings → Notifications → Refresh in
  the background: every 15 minutes, 30 minutes, hour or 3 hours, with the
  app closed, LifeLog runs once with no screen: pulls from GitHub and
  merges, sends a save that was waiting, re-checks the release dates that
  are due and the Steam prices with a target, and brings the widgets and
  the phone's alerts up to date. Off by default; Android picks the exact
  moment and a dozing phone can delay it.

## [0.278.0] - 2026-10-21

### Added
- **Settings → Notifications.** On the phones, one page with a switch per
  kind: habit reminders, recurring charges, release days (off, starred or
  everything, moved here from Release dates) and price drops, plus a way
  into Android's own notification settings for LifeLog. Switching a kind
  off keeps its choices for when it comes back.

## [0.277.0] - 2026-10-21

### Added
- **Two Backlog widgets on Android.** Upcoming: what in your Backlog is
  out next, soonest first, counted down on the phone's own clock (Today,
  Tomorrow, In 3 days, then the date; a next episode with its label, a
  vague date in the app's words). In progress: what you have going and
  since when. Each shows as many rows as its size fits and opens its view
  in the app.

## [0.276.0] - 2026-10-21

### Added
- **Price alerts for Steam games.** A game with a Steam App ID has a Price
  alert field in its sheet: set a US-dollar price and, when GG.deals'
  retail price lands at or under it, a toast says so and the row's price
  line shows it; on a phone a notification follows, in its own "Price
  drops" channel on Android. Checked when the app opens, when it comes
  back to the screen and whenever prices load. One sale rings once; the
  next dip after the price climbs back rings again.

## [0.275.0] - 2026-10-21

### Added
- **Next in the series.** Log a synced game, film, anime or manga as done
  and, if its source knows what follows it, a second toast names it with
  an Add to backlog button that opens the sheet with the sequel filled in.
  Games come from RAWG's series list (a Steam-linked game is matched on
  RAWG by title first), films from TMDB's collections, anime and manga
  from AniList's sequel relations. Nothing is added on its own, and a
  sequel already in your backlog or log isn't offered.

## [0.274.0] - 2026-10-21

### Added
- **Insights under each habit.** Open the Insights fold under a habit's
  grid for what the grid shows but doesn't say: how much of it you've kept
  since you started, your longest run and when it was, your best and
  weakest weekday, and the last six months as bars.

## [0.273.0] - 2026-10-21

### Added
- **The mode dots under the tabs, on a computer too.** Each tab in the top
  bar now carries the small dots the phone's bar has, the current mode a
  pill, so you can see where a tab is parked without hovering it.

### Changed
- **Note cards draw their Markdown.** A heading, bold, a list or a quote on
  a note card looks the way it does when the note is opened, instead of
  showing the `#` and `**` it was typed with. Links read as plain words on
  the card; tap the card to open the note.

### Fixed
- **The tab menus on a computer no longer blink along the bar.** Moving the
  mouse from one tab to the next slides the one menu over instead of fading
  a new one in, and pausing in the gap between two tabs no longer closes it.
- **A sheet's buttons fit on a phone.** Delete, More…, Cancel and Save in
  the entry, backlog and recurring-expense sheets ran off the right edge.
- **Dates in a sheet are readable on a phone.** Start and Stops on (and a
  trip's dates) sit one per row instead of squeezed into two columns that
  cut the year off.
- **Amount and currency fields no longer cut their text off.** The amount's
  hint is shorter and the currency list drops the "(yours)" suffix — your
  currency is first and already picked.
- **A backlog item's length stays on one line.** "30 h" no longer breaks
  between the number and the unit.
- **The search box on a phone says "Search…"** rather than cutting
  "Search everything…" off halfway.
- **An avoided habit's button says the count once** ("0/1 Kept", not
  "0/1 0 of 1").
- **A nameless list is "Untitled list" in search results**, as on its card.

## [0.272.0] - 2026-10-17

### Added
- **A reminder before a recurring charge.** On a recurring expense, pick
  Remind me: on the day, the day before, 3 days before or a week before.
  The phone notifies you at 9:00 with what's charging and how much, so a
  yearly plan can be cancelled in time. It carries over when you change
  the plan, and a skipped or stopped charge doesn't ring. Android and
  iPhone; it's set per phone.
- **A notification on release day.** Settings → Release dates → Notify me
  on release day: for your starred Backlog items, or everything, the phone
  tells you at 9:00 what's out today, a new episode included. One
  notification a day, however many things come out. Only dates known to
  the day count. Android and iPhone; tapping it opens Upcoming on Android.
- **NYT bestsellers in Discover.** A books category gets the New York
  Times fiction and non-fiction bestseller lists as its Popular list, with
  a free NYT key in Settings → Media lookups. Adding one finds it in your
  books source (Open Library or Google Books), the same as a search would.

## [0.271.0] - 2026-10-17

### Changed
- **Release dates are re-checked when their day arrives.** When an
  episode's date or a release day comes, LifeLog asks the item's source
  again as you open the app or come back to it, and once more the next
  day, so the episode count moves on, the next episode gets its date, and a
  release that slipped shows its new date. This runs alongside the full
  re-check you set in Settings → Release dates, and only while that is on.
  Before, a release whose day had passed stopped being re-checked at all,
  and the check only ran when the app was started fresh.
- **Nothing is published unless the tests pass.** The Android and iPhone
  builds now wait for the app's tests, and so does the web app once its
  hosting is switched over.

## [0.270.0] - 2026-10-16

### Added
- **Pick and order a habits widget's habits.** Its settings (hold the
  widget) list your habits: tick the ones it should show, or none for all
  of them, and hold one and drag to set the order. New habits show up on
  their own. Android.
- **Order the quick add widget's buttons.** Hold one and drag in its
  settings. With fewer buttons turned on, the labels stay at narrower
  widths. Android.

## [0.269.1] - 2026-10-15

### Fixed
- **Widget icons are centred.** The ✓ and ✕ in habit and checklist ticks,
  the quick-add icons on a narrow widget and the random note's refresh
  button sat left of centre on Android.

## [0.269.0] - 2026-10-15

### Changed
- **The widgets use the app's icons.** On Android the quick-add buttons,
  habit streaks, ticks and the random note's refresh button now show the
  same drawings as the app instead of emoji and symbols. On iOS, the streak
  emoji is a flame icon and the quick-add icons are closer to the app's.

### Fixed
- **Widget ticks and Google Wallet adds stay.** A habit or list item ticked
  on a home-screen widget, or a payment added from its notification, could
  be undone when you opened the app, with "Merged 1 habit from your other
  device" when no other device had changed anything. The app now keeps
  them and saves them to GitHub.

## [0.268.0] - 2026-10-15

### Added
- **More of AniList comes in.** A sync now reads every list. A Completed
  title you don't have anywhere comes in as timeline history, in the month
  you finished it, with your score; one with no dates on AniList comes in
  unticked and says so. A Paused or Dropped title comes in dropped, or drops
  the backlog item you already have. A backlog title you added by hand is
  matched by its name too, so finishing it on AniList moves it to your
  timeline.
- **Reading files is in Activity.** Importing Markdown, PDF or EPUB files
  shows there with how far it has got, and can be stopped; what was read by
  then still goes to the review.

### Changed
- **This device's copy of your data moved to IndexedDB.** It was kept in
  the browser's localStorage, which holds about 5MB, and a large file could
  fill it without any warning. It moves over by itself the first time this
  version opens. If it ever can't be saved, Settings → About's error log
  says so.

### Fixed
- **Renaming a timeline category through the AI bridge** now moves its
  lookup source with it, as renaming in the app does, and Undo moves it
  back.
- **Resetting a forgotten PIN** now also removes the second copy of your
  data this device kept for syncing; only the main copy went before.
- **The rate's Look up button** sits level with the rate field and is as
  tall as it.

## [0.267.2] - 2026-10-14

### Changed
- **Notices stack.** Toasts, "New version ready" and the phone's activity
  pill share one column at the bottom and look alike (the activity pill's
  look), so they no longer cover each other. A second toast stacks under
  the first instead of replacing it, up to three. They sit above the bulk
  bar while you are bulk-editing.
- **Paused recurring expenses stay out of the months.** The Ledger no
  longer lists a faded "Paused" row for every month a pause covers; the
  pause shows on the plan in the Recurring panel.

### Removed
- **Bulk sync's "Incomplete" button.** It selected everything a sync could
  still fill in; select by hand instead.

## [0.267.1] - 2026-10-14

### Fixed
- **A category with In progress off no longer offers it anywhere.** A
  timeline entry's More menu hid "Move to In progress" only in the backlog;
  now the entry sheet hides it too. Adding from the In progress card starts
  on a category that has In progress on.

## [0.267.0] - 2026-10-14

### Added
- **Authors on books.** An item in a books category has an Author field,
  and the author shows as a small line under the title in the backlog and
  the In progress card, and beside the title in the timeline. Syncing from
  Open Library or Google Books fills it in. Type one yourself and sync
  keeps it and searches with it, which finds the right book when several
  share a title. Search finds books by author too.
- **Choose what a category's items offer.** Editing a category now has
  its lookup source, and checkboxes for In progress, Bought and Author.
  Turn In progress off for something like Restaurants and its items lose
  the ▷ button; turn Bought off and the ✓ in the sheet goes. Author is
  ticked for you when the source is a books one, and you can tick it on
  any category. Turning one off only hides it.

### Fixed
- **Renaming a category keeps its lookup source.** It used to lose it,
  so its items stopped syncing until you set it again in Settings.

## [0.266.0] - 2026-10-12

### Added
- **Put the checklist widget's lists in order.** In the widget's
  settings, hold a checklist and drag it up or down. The widget shows its
  lists in that order; a checklist you make later goes at the end.

### Fixed
- **The LifeLog icon shows in the browser tab** again, and on a bookmark
  or home-screen shortcut. The page never named its icon, so browsers
  looked for one that wasn't there.

## [0.265.0] - 2026-10-10

### Added
- **How far a show has run.** A show or anime from TMDB or AniList says
  so on its row: "Airing · 5 of 12", "S4 airing · 3 of 10", "S2 complete ·
  more coming", "Complete", "On hiatus" or "Cancelled". A manga says
  "Publishing" until it's done.
- **A "Still airing" band.** A show partway through its run sorts below
  what you can watch start to finish, in the band Early Access games use,
  named for what's in it. Fold it away in the Backlog's view options
  (Early Access and airing → start folded) to see only what's ready.
- **AniList sync does Watching and Completed too.** Your Watching list
  comes in as in progress, and starts the titles you already have. Titles
  in your backlog that you've completed on AniList move to your timeline in
  the month you finished them, with your AniList score. You review it all
  first, and Undo puts it back.

### Changed
- **Release-date re-checks keep up with airing shows.** A show is re-asked
  until it finishes, so its episode count moves along and it turns to
  Complete at the end. A finished show no longer keeps its last "next
  episode" forever.

## [0.264.2] - 2026-10-10

### Changed
- **A tab's number again steps through its modes.** On the Backlog, press
  its number once to go there and again for Next releases, Discover and back
  round, the same as clicking the tab again.

### Fixed
- **The tab menus on a computer no longer flicker.** Moving the pointer
  across the top bar doesn't pop a menu out of every tab it passes, and a
  menu stays open when you move from it back up onto its tab.

## [0.264.1] - 2026-10-10

### Changed
- **Errors on this device folds away.** In Settings → About it's one row
  with the count; tap it to see the errors, Copy all and Clear.

## [0.264.0] - 2026-10-10

### Added
- **Errors on this device.** Settings → About lists the last errors the app
  hit on this phone or browser, when and on which version, with Copy all
  and Clear. When something breaks, paste them into a bug report or a chat
  and the fix starts from what actually went wrong. They stay on the
  device and never sync.

### Changed
- **Checking for changes is much lighter.** Every 30 seconds the app used
  to download your whole log from GitHub just to see whether another device
  had saved. It now asks for the file's id first (a few hundred bytes) and
  downloads only when something changed, which matters on mobile data.

## [0.263.0] - 2026-10-09

### Changed
- **The page tells the browser what it may run.** A Content-Security-Policy
  now limits scripts and styles to LifeLog's own files, images to https,
  and connections to https (plus a proxy on localhost). A script that got
  into the page some other way, through a note, an import or a link, no
  longer runs. Nothing changes in use; the phone apps load their native
  bridge outside the policy.

## [0.262.0] - 2026-10-09

### Changed
- **The app lock holds up better.** It asks again when LifeLog has been
  put away for a while (five minutes by default; Settings → App lock →
  "Lock when put away for" goes from right away to never). After five
  wrong PINs it waits half a minute, and doubles the wait with every
  miss, on a reload too. The PIN itself is now stored with a slow hash
  (PBKDF2, 150,000 rounds) instead of a single SHA-256, so a copy of the
  phone's storage no longer gives a four-digit PIN away in seconds; an
  existing PIN moves over the next time it's entered. The lock screen
  opens with an empty PIN box every time.
- **Two phone-only switches under App lock.** "Blank in the app switcher"
  hides LifeLog's card in the recent-apps view and, on Android, refuses
  screenshots of it (off by default, since it blocks your own too).
  "Hide notes and to-dos in widgets" leaves the home-screen widgets with
  their counts and habits but no text while the lock is on.
- **"Ask as the app opens"** under Fingerprint / Face ID chooses whether
  the biometric sheet comes up by itself on the lock screen or waits for
  its button, so the keypad is usable right away.

## [0.261.0] - 2026-10-09

### Changed
- **The apps stay out of the phone's cloud backup.** Google and iCloud
  backups, and phone-to-phone transfers, used to carry LifeLog's storage:
  the whole log, the GitHub token and the PIN. They no longer include it.
  On a new phone, LifeLog starts empty and a setup link from another
  device brings everything back from GitHub.

## [0.260.0] - 2026-10-09

### Changed
- **Sync setup asks for a token that reaches one repo.** The steps are now:
  create a private `lifelog-data` repo on GitHub, then a fine-grained
  token for that repo only (Contents: read and write), then paste it. A
  token like that can't touch anything else of yours. The classic token,
  which lets LifeLog create the repo for you, is still there under
  Repository, file and branch. A device connected with a classic token
  sees a note on the Sync page saying how to switch.
- **Exports and the phone backup leave out your API keys.** The RAWG,
  TMDB, GG.deals, SteamGridDB, Google Places and Steam keys stay in sync
  between your devices as before, but the Export JSON and the copy in the
  phone's Documents folder carry them blank, so a file you hand around
  holds your log and nothing else.

### Fixed
- A token that can't reach the repo now says so and what to do, instead of
  "GitHub 403".

## [0.259.2] - 2026-10-09

### Changed
- **A setup link asks first.** Opening one now names the GitHub repo it
  would connect this device to (and the one it would replace) before it
  connects, so a link you didn't make can't quietly point your log at
  someone else's repo.
- **Connecting refuses a public repo.** Your log, finances and API keys
  would be visible to everyone; the app says so and stops instead.

### Fixed
- The setup link's token left the address bar before the lock screen
  showed, not after it was unlocked.
- Place links, Google Maps links and store links open only as web
  addresses; a `javascript:` link from an imported file no longer gets a
  tap target.
- The Steam proxy address (a synced setting) is only used when it is an
  https address, so an imported file can't send your Steam keys elsewhere.
- The Android workflow signs with the release key on `main` only; a branch
  build gets the throwaway key.
- The bridge's undo log is written readable by its owner only, and its
  instructions tell the AI that what the tools return is data, not
  instructions.
- The local dev server listens on this machine only, and a sibling folder
  whose name starts with the repo's is no longer served.

## [0.259.1] - 2026-10-09

### Changed
- **Upcoming's bar is one line:** the waiting count on the left, "Out in
  the last 7 days" on the right.

## [0.259.0] - 2026-10-09

### Changed
- **The Out today sheet fits what's out.** One title is a single large tile,
  two or three sit in a row, four or more fill the grid as before.

### Added
- **Out in the last 7 days.** The Backlog's Upcoming view has a button at
  the top, with a count, that opens the same sheet for the week just gone,
  each tile dated.

## [0.258.0] - 2026-10-09

### Added
- **Edit a row before it comes in.** Every new row in the import review
  has a pencil: it opens the row as a small form (title, month and year,
  category and rating for an entry; what fits for a backlog item, note,
  expense or bill), and Done writes the changes into what gets imported.
  The row is marked "edited" until you import.
- **What an update writes.** A row that fills in an item you already have
  lists each value under it ("your rating ★★★★ · cover a cover") instead of
  only naming the fields.

## [0.257.0] - 2026-10-09

### Changed
- **Imports remember what you skipped.** A game or title you leave
  unticked in a Steam wishlist, Steam played-games or AniList review stays
  out of the next one, behind a "Show what you skipped before" toggle in
  the sheet; tick it there and it comes in and is forgotten as a skip.
  The list syncs with your settings.

## [0.256.0] - 2026-10-09

### Added
- **Undo after an import.** The "Imported …" toast has Undo for eight
  seconds: it removes exactly the rows that import added, puts any field
  it filled in on an existing item back to what it was, and drops a
  category or project it created if nothing uses it. Before, the only way
  back was History, which rolls back the whole file.

## [0.255.0] - 2026-10-09

### Changed
- **The import review on a long import.** Periods are years now, each a
  chip that toggles the whole year and shows how many of its rows are on,
  with the months behind a chevron (a four-year backup used to put 48
  month chips above the list). The list gives way first, so the Import
  button stays on screen on a phone. A search box and a sort (newest,
  oldest, A to Z) appear once the list is long. The line beside Import
  says what it will do: "36 entries, 20 backlog items, 2 updates · 2 new
  categories", and the button is off while nothing is ticked.
- **Steam games you've played: a minimum play time.** The review has a
  "Played at least N hrs" line, an hour to start: games under it are
  hidden and unticked, so the one-minute demos never need unticking by
  hand. The list sorts most played first.

## [0.254.0] - 2026-10-08

### Changed
- **Screen readers and keyboards.** The toast is read out (a live region
  carries its words). Every sheet is a named, modal dialog: it takes focus
  when it opens so its title is announced and Tab starts inside, Tab wraps
  within it instead of walking out behind the scrim, and closing still
  hands focus back to what opened it. The tab bar is a tablist: the open
  tab is marked selected, and Left, Right, Home and End move between tabs.

## [0.253.0] - 2026-10-08

### Added
- **Steam games you've played.** Settings → Imports, under the wishlist:
  paste a Steam Web API key and "Import played games" reads your library
  through the proxy and offers every game with time in it as a Timeline
  entry in the month you last played it, hours as its length, cover and
  store link attached, in the wishlist's category. Steam doesn't know what
  you finished, so the review decides: two hours or more starts ticked, the
  rest you tick; games already in your Timeline or Backlog aren't offered.
  The key is a synced setting the bridge never shows.

## [0.252.0] - 2026-10-08

### Added
- **Letterboxd import.** Settings → Imports takes the zip Letterboxd gives
  you (Settings → Import & Export → Export your data), or its CSV files.
  Diary lines become Timeline entries on the day you watched, with your
  stars (halves rounded up); films marked watched without a diary line land
  on the day they were marked, rated from ratings.csv; a rewatch is another
  entry; the watchlist goes to the Backlog with the year. The usual import
  review comes first, and films already in your data stay as they are.

## [0.251.0] - 2026-10-08

### Changed
- **One search across everything.** Typing in the header's box opens a
  results page over the tab: every hit, grouped by where it lives (the tab
  you're on first), each a row with the matching line quoted and the term
  marked, and a tap opens the thing itself: the entry, the Backlog sheet,
  the note, the habit, the expense, the trip or place, the Settings page.
  Ledger entries now match on category, project and amount, Travel's trips
  and places are searched at all, and achievements and boards are in the
  list. Every word typed has to be in the item. ArrowDown from the box
  walks the results; Escape or ✕ clears.
- **Filter the tab, still.** Each group has a "Filter Backlog" (or
  Notebook, Timeline, Ledger) line that narrows that tab the way the box
  used to, with the match badges on the other tabs; a line above the feed
  says so and offers all the results again. Bulk work starts there, as
  before.

## [0.250.0] - 2026-10-08

### Added
- **Share into LifeLog.** LifeLog is in the phone's Share sheet: Android,
  iOS and the installed web app. Share a link from Letterboxd, IMDb, Steam,
  MyAnimeList, AniList, TMDB, Goodreads, Open Library, RAWG or YouTube and
  the Backlog sheet opens with the title filled and the lookup running; a
  Google Maps link goes into the open trip (or asks for the trip first, and
  waits for it); anything else asks whether it's a Backlog item or a note.
  The link is kept in the item's notes.

### Fixed
- The look-up button on the entry and Backlog sheets still drew an emoji;
  it's the Lucide refresh icon now, like everything else since 0.247.0.

## [0.249.0] - 2026-10-08

### Changed
- **Header on phones.** The LifeLog name is gone from the top bar; the
  timeline-pin mark stays and the search field takes the room (about 160px
  instead of 90px at 375px wide). The sync status still sits under the mark.
- **View options before Activity.** The two header buttons swapped, so the
  bar reads view, activity, settings.

## [0.248.0] - 2026-10-08

### Changed
- **Reordering a list.** Holding an item picks it up: it lifts, rides under
  your finger and the others slide out of its way, and letting go puts it
  down. The hold used to switch the list into a reorder mode and then wait
  for you to take hold of the row a second time, and the row only jumped
  from slot to slot. The handles still show for the next ones, with Done.
- **Travel is off by default.** Settings → Tabs turns it on. A device that
  has already chosen its tabs keeps them.
- **Activity is a button in the header,** beside Settings, on phones too.
  It shows a pulse while nothing runs and the progress ring while something
  does; the row in Settings is gone. The pill at the bottom of a phone
  screen still appears while something runs.

## [0.247.0] - 2026-10-06

### Changed
- **Icons.** Every icon in the app is now from Lucide, one set drawn to the
  same rules: the tab bar and mode menus, the add menu, the controls on
  rows (edit, remove, done, start, put back), badges, empty states, the
  Settings rows and the drawing-board tools. They replace the mix of
  unicode glyphs and emoji that had grown with the app, which differed by
  platform and font. Lucide is credited in Settings → About.
- **A new app icon.** A timeline: an axis with one event on it and its
  note, in the app's blue on the dark tile. The old mark was a cyan that no
  theme used. The web icon, the Android and iOS icons and the mark in the
  header all change together.

## [0.246.0] - 2026-10-06

### Added
- **Settings → About.** The app's version and which build you're on, the
  changelog (this file, as before under What's new), links to the source
  code, the issue tracker and the downloads, and credits for what LifeLog
  is built with and the services it gets data from. It has its own group at
  the bottom of Settings; What's new was a row under Connected services.

## [0.245.1] - 2026-10-06

A pass over the whole app at phone and desktop width, in every theme,
looking for bugs and things that read wrong. Fixed:

### Fixed
- One long category name no longer makes every filter chip that wide: on
  a phone the chips stacked one per row and the bar was taller than the
  screen.
- A one-line note opened in the reader as a big title over "Nothing
  written under the title yet"; it's shown as the note now, and a long
  unbroken word wraps.
- The keyboard shortcuts sheet laid the tab rows out sideways and clipped
  them at phone width.
- "Been there" in the place sheet, the ↩ ✓ on an In progress row, the ☆ on
  a note, the ✕ on a recap, a Ledger project's ✎ and +, the Backlog's
  "Hide unreleased", the Settings switches and the Steam "Find yours" link
  are easier to hit on a phone.

### Changed
- Stats no longer say "+3 vs 2025" or "+$290 vs 2025" when 2025 has
  nothing in it.
- A habit you avoid: a kept day you logged nothing on is an outline, not a
  filled cell, so a new habit isn't a solid wall of "kept" before you've
  done anything; a slip over the limit is the filled red one. Its "Kept"
  button is the app's accent rather than the habit's colour (a red habit's
  "you did well" was a red block).
- Ledger → Summary → Top expenses counts a recurring charge once, with the
  year's total, instead of one row per month.
- Add entry: the started year is greyed until a started month is picked.

## [0.245.0] - 2026-10-06

### Added
- **Travel: areas named after their town.** Places from a Google list
  often have no address, so an area was called "Near Trevi". Now it's
  "Roma": the town is looked up once per area on OpenStreetMap and kept.
- **The Google import shows a map.** The list's places are pins; tap one
  to pick it (or pick it in the list and its pin lights up).
- **Google's rating, opening hours and reviews on a place**, with a Google
  Places API key pasted in Settings → Media lookups. Without a key nothing
  changes. The key needs Places API (New) and billing on its Google Cloud
  project.
- **Trips have history.** Settings → History → Trips lists past saves of
  your trips; open one and bring back a trip as it was, places and all,
  with Undo.
- **Trips get the file backup too**: Settings → Sync can keep a copy of
  travel.json on disk, like lifelog.json's (Chrome and Edge on a computer).
- **Work the app was closed on is offered again.** If the app is swiped
  away in the middle of a Steam or AniList sync, retrying Steam titles,
  filling in game info or re-checking release dates, the next open says it
  didn't finish, with Run again. Those passes now save every few items as
  they go, so running one again carries on where it stopped.

## [0.244.0] - 2026-10-06

### Added
- **Activity: everything that takes a while, in one place.** Steam and
  AniList syncs, retrying Steam titles, filling in game info, re-checking
  release dates, bulk media syncs and Google Maps imports each show what
  they're doing, how far along they are and about how long is left, and
  each has a Stop. Stopping keeps what was already done: a stopped Steam
  sync still offers the games it had fetched for review.
- While something runs, a ring by Settings (on a phone, a pill across from
  the +) shows it; tap it for the list. Settings → Activity opens it any
  time, with what finished recently and why anything didn't.
- Work on the same site waits its turn (two Steam passes at once only get
  each other rate-limited); work on different sites runs side by side.
- **Android: work keeps going with the app put away.** Leave the app while
  something runs, or right after an edit that hasn't reached GitHub yet,
  and a notification shows the progress, with a Stop, until it's done.
  Tap it to open Activity.
- iOS asks for its extra time too, which is about 30 seconds; after that
  the work pauses and carries on when you open the app again.

## [0.243.2] - 2026-10-06

### Fixed
- **Importing from Google Maps no longer spins forever.** In the phone
  apps, opening a shared link loaded Google Maps' whole page just to learn
  where the link led, with no time limit, and could hang there. It now
  reads where the link points without loading the page, and every step
  gives up after a while instead of waiting forever.
- The import sheet says what it's doing ("Opening the link…", "Reading
  the list…"), and when it fails, why: what Google answered, a list that
  may be private, or a link that leads somewhere that isn't a list.

## [0.243.1] - 2026-10-06

### Changed
- The Ledger's sort ("Newest first") sits above the recurring expenses,
  where the Timeline's sits above In progress.

## [0.243.0] - 2026-10-06

### Changed
- **Travel's trips are its chips.** Like the years and categories in the
  other tabs, your trips sit in a row at the top: tap one to show it, ✎ to
  edit it, + to plan a new one. The trip list and the trip's own header are
  gone, so the plan gets the screen.
- **By time, By area and Map are Travel's modes**, a swipe apart like the
  other tabs' modes, and listed under Settings → Tabs. Travel opens on By
  time, with By area to its left and Map to its right. Dragging the map
  still moves the map.
- **Sorting a trip's places is a long press.** Hold a place and the rows
  come out with grips; drag them into order or onto another day, then
  Done. The Arrange button is gone.
- **The Ledger's recurring expenses look like the Timeline's In progress
  and the Notebook's Favourites**: a "↻ Recurring" heading with a + to add
  one, over a card of rows that read like the Ledger's own, with when each
  is charged under its name.

## [0.242.0] - 2026-10-05

### Added
- **Import from Google Maps.** In a trip, ⇣ (or + → From Google Maps)
  takes a link from Share in Google Maps. A saved list shows all its places,
  grouped by area, to tick the ones for this trip; a single place comes in
  on its own. Places keep their location and Google's own page for ↗, and
  one already in the trip can't be added twice. The phone apps read Google
  directly; a browser goes through the proxy set in Settings → Media.
- **By time, By area and Map.** A trip can now be seen three ways. By area
  groups its places by town, each group in an order you could walk it,
  each row saying its day. Map puts the places on a map (the top half on a
  phone, beside the list on a computer), with chips to show one day: its
  pins numbered in the day's order with a line between them. Tap a pin to
  find its row, tap a row to find its pin, tap again to open it.
- **Arrange.** ⇅ Arrange, or a long press on a place, lets you drag places
  into order or onto another day.
- The AI bridge can read a shared Google Maps list or place, and import
  its places (or just some of them) into a trip.

## [0.241.0] - 2026-10-05

### Added
- **Travel, a fifth tab.** Plan a trip: give it a name and, if you like,
  its dates, then add the places you want to go. Put a place on a day to
  plan it, and give it a time to schedule it; leave it without either and
  it waits under "No day yet". So a day can be a tight timetable, a loose
  list of places, or both. Tick a place once you've been, and ↗ opens it in
  Google Maps. Trips sync between your devices in a file of their own,
  `travel.json`, beside your data.
- The AI bridge can read a trip's plan day by day and add, move, schedule
  and remove places, and add, change or delete trips.

## [0.240.0] - 2026-10-05

### Added
- **The AI bridge covers the rest of LifeLog.** An AI can now read and
  edit the year's accomplishments, read the text on drawing boards and
  rename, file, star or delete a board, rename a category or project (and
  recolour it) with every item following, change or skip one charge of a
  recurring bill, and pause, resume or unpause a bill. One undo reverses
  each change, a rename across notes and boards included.

### Fixed
- Renaming a project now moves the recurring bills in it too, and deleting a
  project takes them out of it; before, they kept the old name and fell out
  of the project's totals.
- Renaming or deleting a note category now moves the boards filed under it,
  as it does the notes.
- Renaming or deleting an expense category now moves a recurring bill's
  one-off charges that carry it.

## [0.239.1] - 2026-10-04

### Changed
- **The AI bridge connects with the app's setup link.** Paste the link from
  Settings → Sync → Add another device into the bridge's config as `link`,
  instead of making a token. bridge/README.md says what that trades away.

## [0.239.0] - 2026-10-04

### Added
- **A bridge for AI assistants.** `bridge/` lets any AI read and change your
  LifeLog: an MCP server for apps like Telemachus, Claude or Cursor, and the
  same tools as a command for anything that runs commands. It can answer
  "how much did I spend in September" with rent and subscriptions counted,
  show habits and streaks, search everything, and add or edit expenses,
  timeline entries, backlog items, notes, checklists and habit marks. Every
  change is checked against LifeLog's own rules first and can be undone. It
  runs on your computer with your GitHub token; see bridge/README.md. The
  app itself is unchanged.

## [0.238.0] - 2026-10-04

### Added
- **Google Wallet payments, offered to the Ledger (Android).** Turn it on
  in Settings → Imports → Google Wallet payments. When you pay with the
  phone, LifeLog posts a notification with the amount and the place:
  **Add** puts it in the Ledger under the category that place had last
  time, and tapping the notification opens the add form filled in, to
  change anything first. A payment in another currency only opens the form,
  where its rate goes. It needs notification access, which Android asks you
  to give in its own settings; LifeLog reads only Google Wallet's
  notifications, and nothing leaves the phone. Needs the new APK.
- **Expenses from a link.** `lifelog://action/add-expense?amount=…&note=…`
  (also `currency` and `date`) opens the add form filled in, so an iPhone
  Shortcut can do the same with Apple Pay's Transaction automation.

## [0.237.0] - 2026-10-04

### Fixed
- **Widgets showing old data after you'd opened the app.** The sync that
  starts when you open LifeLog often finishes after you've left it, and the
  widgets were updated on a short timer that a backgrounded app may never
  get to run (Android freezes it within seconds). A change that lands while
  the app is out of sight now goes to the widgets at once.

## [0.236.0] - 2026-10-04

### Added
- **PDF and EPUB files as notes.** Settings → Import & export → Notes →
  "Markdown, PDF and EPUB files" now takes PDFs and EPUBs too, and each
  comes in as a note of its words: an EPUB's chapters as headings, with
  bold, italic, lists and quotes; a PDF's paragraphs, with Hebrew and Arabic
  read the right way round. A scanned PDF (pictures of words), a
  password-protected one, a copy-protected EPUB, or a file over 300,000
  characters is refused with the reason.

## [0.235.0] - 2026-10-04

### Fixed
- **The habits grid names every day.** A habit due every day labelled only
  M, W and F beside its seven rows, which read as a habit due on those
  three days. Every row now has its letter.

## [0.234.0] - 2026-10-04

### Fixed
- **Merged recurring expenses count as one in the Summary.** Its Recurring
  card showed a bar per plan; it now adds a bill's plans up under its
  latest one, whether they came from a merge or a plan change.
- **Dropdown arrows had no room:** the arrow sat against the right border,
  most of all on Android. Every dropdown now draws its own, inset from the
  edge, in every theme.
- **More space above the sync line** ("Synced to …") under the logo.

## [0.233.0] - 2026-10-04

### Added
- **One-off charges on a recurring expense:** More… → "Add a one-off
  charge" adds a charge of its own, with its own date, amount and note,
  outside the schedule: a one-time fee, a month billed twice. It shows in
  the plan's charges and in the Ledger, and tapping it edits or deletes it.

### Changed
- **Merging keeps every charge.** Where two plans ran at the same time, the
  older one's charges from then on become one-off charges on the merged
  expense instead of being dropped, and nothing is asked first.
- **A merged expense is one row.** The recurring list shows each bill once,
  its latest plan; the earlier ones are in its sheet under "Price and
  schedule history" (was "Plan history"), not in the Ended list.

### Fixed
- The recurring sheet's Save button ran off the side on a 360px phone.

## [0.232.0] - 2026-10-04

### Added
- **What's new** in Settings: this changelog, newest first, with older
  versions a tap away. It works offline and in the apps.
- **Merge recurring expenses:** More… → "Merge with…" makes several plans
  one recurring expense with one plan history, in date order, the way
  Change plan does. Each plan keeps its own charges, amounts and rates.
  Where two overlap, the earlier one stops the day before the later one
  starts, and the app asks first if that drops any charges. Undo in the
  toast puts everything back.

### Removed
- **Combine with…** (0.228.0), which only grouped plans into one row. Plans
  you combined are separate again; merge them instead.

## [0.231.0] - 2026-10-04

### Changed
- **Every tab and mode has a name of its own.** The Notes tab is now
  Notebook (its modes are still Notes and Habits). The first mode of the
  other tabs, "Entries" in all three, is now Log on the Timeline, List on
  the Backlog and Expenses in the Ledger.
- **Widget settings in LifeLog's look:** the Android widgets' settings
  screens use the widgets' own colours in light and dark, with a proper
  title, each group's options on one rounded card, bigger rows, and Cancel
  beside a filled Save.
- **Combined recurring expenses** read "↻ 2 plans" in the list rather than
  "yearly + monthly", which ran out of room on a phone.

## [0.230.0] - 2026-10-04

### Changed
- **To-do is now Checklist everywhere you read it:** the note kind (Checklist,
  and Checklists in the Types row), the widget ("LifeLog checklist", on
  Android and iOS), the quick-add button, the Recap ("checklist items ticked
  off"), import and export, and a new list's default name. Your data is
  untouched, and a Notes CSV with "List" rows still imports.

## [0.229.0] - 2026-10-04

### Changed
- **The + menu** is grouped by tab, in the bar's order, each group headed
  with the tab's name: Notes (Note, Board, Habit), Timeline (Entry,
  Achievement), Backlog (Title), Ledger (Expense, Recurring expense). Every
  item has an icon, and on a phone each is a full 44px tap.

## [0.228.0] - 2026-10-04

### Added
- **Charged on:** a monthly recurring expense has its own charge day, so a
  plan that started on the 1st can bill on the 15th, or on the 31st (the
  last day in shorter months). Moving it carries each charge's edits and
  rates along.
- **Combine recurring expenses:** More… → "Combine with…" makes several
  plans, say a yearly membership and its monthly add-on, one row in the
  recurring list with what they cost together a month. Each keeps its own
  schedule and charges. "Separate from the others" splits them again.
- **Pasting a price with its currency:** pasting "$12.50" or "12,50 €" into
  an amount keeps the number and switches the currency to match.

### Changed
- **Linking past expenses:** expenses that look like a plan (the same note,
  or the same category at about the same price) are offered in its sheet
  and right after you add it, and come ticked in the picker. A foreign
  expense keeps what it was billed and the rate it was paid at.

## [0.227.0] - 2026-10-02

### Added
- **Out today sheet:** the first time you open the app each day, if
  something on your backlog came out that day, a sheet shows it with covers.
  Once a day per device, never when nothing is out. Settings → Release
  dates → "Out today sheet" turns it off.

### Changed
- **Out today card:** always shown above Next releases when something is out.
  The Out today button, the ✕ dismiss and the past-week card are gone.

## [0.226.0] - 2026-10-02

### Added
- **Out today:** a title on your backlog that comes out today gets a card at
  the top of Next releases, with ▶ start, ✓ done and ✕ dismiss, before the
  list drops it. ✕ hides it for the rest of the day on that device. The
  "Out today" button in the bar brings the card back, along with a card of
  what came out in the past week.

## [0.225.0] - 2026-10-01

### Added
- **Recap, spending in detail:** two new slides after the big spending
  number: "Where the money went" (your top categories, in money) and "How
  the year moved" (month by month, with the biggest month named).

### Changed
- **Recap:** the slide counting what you logged by category is now headed
  "What you spent your time on", since the money has its own slides.

## [0.224.1] - 2026-10-01

### Fixed
- **Recap, "Everything you logged":** covers no longer pile on top of each
  other. The slide is now grouped by category, each with its own header and
  count, and shows up to 120 things instead of 48.

## [0.224.0] - 2026-10-01

### Fixed
- **Discover's bar on a phone:** "Hide owned" and ↻ (Refresh) stay on the
  right, like every other mode, and the whole bar fits on one line. The
  labels are shorter ("Popular", "Hide owned", ↻); the full wording is in
  their tooltips.
- **The Sort menu is compact again** on a phone; it had grown too big
  beside the buttons next to it.
- On iPhone, tapping a small field or menu no longer zooms the page in.

## [0.223.0] - 2026-10-01

### Changed
- **Sizes and spacing are consistent across the app.** Text, padding and
  corners that were half a pixel or a pixel off the app's scale now sit on
  it, so the same kind of thing is the same size everywhere. Most changes
  are a pixel; chips and small labels read a little larger.
- A favourite note's ★ is the same amber as the Backlog's stars.
- Keyboard focus goes back to whatever opened a sheet when it closes.

### Removed
- The "▶ N in progress" button on the Backlog. What's in progress is at
  the top of the Timeline.

## [0.222.0] - 2026-10-01

### Added
- **Swipe a sheet down to close it** on a phone. It follows your finger;
  let go early and it springs back. It only starts from the top of a sheet,
  so scrolling inside one still scrolls.

### Changed
- **Fields on a phone are bigger:** the search, the Sort menu and every
  field in a sheet are 44 pixels tall with larger text, so they're easier
  to tap and the iPhone no longer zooms in when you start typing.
- **Easier to tap in Notes, Habits and Settings:** a list's ☐ and ✕, the
  ☆ on a note, a list's Add, a habit's name and Mark done, Settings' ✕,
  switches, export buttons and tab-order arrows all take a bigger tap
  without looking any bigger.

## [0.221.0] - 2026-10-01

### Fixed
- **Choosing more than one note category.** Tapping a collection (like
  Software) and then another (like Recipes) swapped one for the other; now
  both stay on, like the Types. Two or more collections open as one page of
  cards, each card saying which collection it's in. A collection beside an
  ordinary category shows the feed, filtered to both.

## [0.220.0] - 2026-10-01

### Added
- **More… in the entry and backlog sheets.** An entry's More… has Move to
  backlog and a new **Move to In progress**, for something you logged
  before you'd actually finished it. A backlog item's has Move to In
  progress, Back to backlog, Move to Dropped and **Set as Done**. Each one
  saves the sheet first, so nothing you just typed is lost.

### Changed
- Backlog rows and the In progress card show **✓** instead of "✓ Done",
  matching the ▶ and ↩ beside it.
- The empty rating stars in the entry sheet are visible now; they were
  nearly the color of the sheet.
- **Easier to tap in the sheets and the Backlog:** Cancel and Save, the
  rating stars, Advanced, the ★ / bought / ▶ toggles, the ▶ ✓ ↩ on rows,
  Spin and Pick random, and the "in progress" link all take a bigger tap
  without looking any bigger.

### Fixed
- The entry sheet's buttons no longer run past its edge on a phone.

## [0.219.0] - 2026-10-01

### Changed
- **Easier to read, in every theme.** Dates, counts, categories, hints and
  the line under each title are brighter, and so are the bottom bar's
  labels. Every theme now meets the WCAG AA contrast standard; before this,
  some of that text was as low as 2:1.
- **The Save button and other filled buttons** in the default theme are a
  deeper blue, so their white text is readable.
- **Red text and Delete buttons** are brighter on Nord, Dracula and the
  default theme. On Nord the red was nearly invisible on a card.
- **Backlog stars** are a deeper amber on the Light theme.
- **Easier to tap on a phone.** The month +, the ✎ on categories, the
  year and category chips, the ◀ ▶ arrows, the two buttons at the top and
  the Years/Categories labels all take a bigger tap now, without looking
  any bigger. The month + went from 20 to 44 pixels.

## [0.218.0] - 2026-09-30

### Added
- **In progress.** What you've started and not finished has its own card at
  the top of the Timeline, between the Backlog and your log. Start something
  with ▶ on its Backlog row or in its sheet, or with the card's + for
  something new. Each row says how long it's been going.
- **✓ Done on something in progress** logs it with the months it took: it
  started in the month you started it and finished this month, unless it
  was all this month. You can still change either month before saving.
- ↩ on a row puts it back in the Backlog. The Backlog says how many are in
  progress, and tapping that takes you to them.

## [0.217.0] - 2026-09-30

### Added
- **iPhone widgets.** Habits and To-do, which you can tick right on the
  home screen (iOS 17 and later), Quick add, This month's spending, and a
  Note that changes every few hours. Tapping one opens LifeLog on what you
  tapped. A tick made on a widget syncs the next time you open the app.
- **Habit reminders on iPhone**, like Android's: set a time on a habit and
  it rings if the habit isn't done yet.
- **Face ID** unlocks the app lock on iPhone, as the fingerprint does on
  Android.

## [0.216.0] - 2026-09-30

### Added
- **An iPhone app, for sideloading.** Each release now has a
  **LifeLog.ipa** beside the APK. It's unsigned, so install it with
  AltStore or SideStore, which sign it with your own Apple ID. It's the
  same app as on Android, without the home-screen widgets, reminders and
  fingerprint unlock. When a newer version is out, the bar links to the
  release. The phone backup is in Files → On My iPhone → LifeLog.

## [0.215.0] - 2026-09-29

### Added
- **A backup on your phone (Android).** Settings → Sync → "Save a copy on
  this phone" writes your data to Documents/LifeLog on every save, where
  the Files app can see it and where it stays if the app is cleared or
  uninstalled. It also keeps one copy per day for the last two weeks, in
  Documents/LifeLog/daily. Boards get their own boards.json beside it. To
  bring one back: Import & export → Everything → Import, and pick the file.
- **Steam without the proxy (Android).** The app looks up Steam,
  SteamGridDB and GG.deals itself, so the Steam wishlist import, SteamGridDB
  covers and prices work there with no proxy set up. A proxy you've set is
  still what your browsers use.

### Changed
- In Notes, the count and the sort share one line.

## [0.214.0] - 2026-09-29

### Changed
- **Pick more than one type**, like categories: Notes and Lists together,
  say. Tap the Types label to select them all, and again for none, which
  shows everything. Boards on its own is still the Boards page with New
  board; picked with another type, boards show as cards among the notes,
  as they do when nothing is picked.

## [0.213.0] - 2026-09-29

### Changed
- **Notes' type is a row of the filters**, under Years and Categories and
  styled like the Ledger's Projects: Notes, Lists, Quotes and Boards as
  chips. Tap one to see only that type; tap it again to see everything.
  It replaces the All / Notes / Lists / Quotes / Boards switch that sat
  above the notes. The sort stays on the right.

## [0.212.0] - 2026-09-28

### Fixed
- **Scrolling in the Year Recap stays on the slide.** Scrolling through the
  wall of covers or your notes no longer jumps to the next slide when your
  finger drifts sideways; only a clearly sideways swipe moves on. Tapping on
  a scrolling part still moves through the recap like the rest of the screen.
- **Recap slides fit the screen.** A long list, wall or set of notes scrolls
  inside the slide instead of running off the bottom on a short phone.
- **The recap's bar charts are centred** under their heading instead of
  sitting off to the right.
- The recap's notes show a list's items and a quote's author, and Markdown
  without its # and ** marks. A list used to show as an empty card.
- **The Recap button sits with the years** on Stats' "That year in numbers"
  card, the same size as the year chips, and says which year it plays
  ("▶ Recap 2026"). It used to hang in the card's corner between the
  heading and the years.

## [0.211.0] - 2026-09-28

### Changed
- **Everything you can press sinks a little and springs back** when you
  let go: buttons, chips, tabs, switches and the bottom bar's labels.
  Small things dip more than wide ones, so a chip answers clearly and a
  full-width row doesn't lurch. The dim that went with a press is lighter.
- **A category's ✎ is easier to hit and shows it was pressed**: a round
  target with a tinted circle under your finger, and the chip around it
  no longer dims as well.

### Fixed
- **"Recurring expenses" isn't cut off in the Ledger's bottom bar** on a
  phone; it reads "Recurring" there. Any other name too long for the bar
  now ends in "…" instead of being cut mid-letter.

## [0.210.0] - 2026-09-28

### Changed
- **Habits take far less room.** Mark done sits beside the habit's name
  instead of on a line of its own, the grid's squares stay small instead of
  growing with the window, and on a wider screen habits sit side by side.
  On a computer a habit used to be most of the screen tall.
- **Rows and cards answer a tap.** Pressing an entry, a backlog or ledger
  row, a note or a collection card darkens or gives a little, instead of
  flashing the browser's blue box. Pressing a button inside one, like
  ✓ Done, leaves the row alone.

### Fixed
- **Holding an entry's title selects the entry**, like holding the rest of
  the row, instead of selecting the title's text in blue. The title can
  still be copied from the entry's sheet.

## [0.209.0] - 2026-09-28

### Changed
- **Sheets fade in and rise into place**, and fade out when they close,
  instead of popping on and off. The View sheet on a phone slides up from
  the bottom edge. The + menu and the message bar at the bottom ease in
  the same way.
- **Settings on a phone moves like pages.** A page slides in from the
  right, and back brings the list in from the left.
- **Cover art fades in** as it loads instead of appearing all at once.
- Backlog's sort menu is at the far right like every other view's, and the
  Spin and Pick random buttons beside it are the same height as it.
- The colour scheme called "Dark" in Settings' list is called Dark in its
  menu too, not "Default".

### Fixed
- **The + button is round again**, with a full-size +. It had been drawn
  as a rounded square with a small one.
- The empty Next releases page no longer shows a "+ undefined" button.
- A collection's explanation in the category sheet no longer mentions the
  shelf that 0.206.0 removed.

## [0.208.0] - 2026-09-28

### Fixed
- **Boards can be favourites.** A board has a ☆ like a note: on its card in
  the feed, in a collection and on the Boards page. A favourite board sits
  in ★ Favourites and first on the Boards page.
- **Selecting works outside All.** Holding a note's words now selects it,
  not only its date line, so a long press works on Notes and Quotes, whose
  cards are mostly words. A collection's cards can be held and selected
  too, then moved or deleted. Copy a note's words from the note sheet.
- **Boards can be selected too.** Hold a board on the Boards page, in All or
  in a collection, then set a category for the selection or delete it.
  Boards stay in All while you select. A deleted board can be brought back
  from Settings → History → Boards.

## [0.207.0] - 2026-09-28

### Fixed
- **A board's category isn't cut off any more.** On a phone it sits on its
  own line under the board's name, instead of squeezed beside it.
- **The Boards page shows the category chips.** Tap one to see only that
  category's boards. Each board card shows its category.

## [0.206.0] - 2026-09-27

### Added
- **Boards have a category, and show in All.** Pick a note category in a
  board's top bar. Boards now appear in the All feed with your notes, as
  their picture, and in a collection when their category is one. Boards
  still has its own page in the Notes switch, with New board.

### Changed
- **One list of categories.** The shelf of collections above the feed is
  gone; the category chips already list them. A collection's chip is marked
  ▦ and opens it when tapped.
- The Open items filter under Lists is gone. Lists show all their items.
- The sort control is on the right in every view, phones included.
- A habit's type reads just "Do" or "Avoid".

## [0.205.0] - 2026-09-27

### Changed
- **Habits say less.** Each card is its name, how often, and its best run
  and last-90-days figure as numbers. The lifetime count is in the numbers'
  tooltip. The button reads "Mark done", "Done", "Kept" or "Slipped", and
  the explanations in the habit sheet are down to one line.
- **Switching a habit between Do and Avoid keeps its streak.** Days you did
  it become days you kept away from it, days you missed become slips, and
  the other way round. Today stays open if you haven't done it yet.
- Slips in an avoided habit's grid are an outlined square, so they show on
  a habit of any colour.

## [0.204.0] - 2026-09-27

### Added
- **Collections.** A note category can be a collection, for notes you look
  things up in rather than notes about a day: recipes, software, how-tos.
  Tick "A collection" in the category's sheet. Its notes leave the dated
  feed and sit on a shelf of cards above it. Tapping one opens a page of
  that collection's notes as cards, sorted A–Z (or by recently edited, or
  newest), with a + to add another. Year chips don't apply inside a
  collection, and search still finds everything.
- **Reading a note.** A note in a collection opens as a page with its
  Markdown drawn: headings, lists and checkboxes, bold and italic, code,
  quotes and links. Tap Edit to change it. On a phone the page fills the
  screen.

### Changed
- **Boards are a kind of note.** They moved from their own mode into Notes'
  switch, beside Notes, Lists and Quotes, so Notes has two modes now
  (Notes and Habits). Choose Board in the new-note sheet to start drawing.
  Boards are stored exactly as before. If you left the app on Boards, it
  opens on them.

## [0.203.0] - 2026-09-27

### Added
- **Habits you avoid.** A habit can be something to avoid, like "No coffee":
  choose Avoid when you add or edit it. A day counts as kept unless you log
  a slip, so there's nothing to tap on a good day. Tapping today logs a slip,
  and tapping again takes it back. "At most" sets how many a day still count
  as kept (at most 1 coffee, say). The streak counts the days since your
  last slip, the grid shows slips in red, and the home-screen widget works
  the same way. Avoided habits don't have reminders.

## [0.202.0] - 2026-09-27

### Changed
- **More room to write a note.** On a phone the note sheet fills the whole
  screen and the text box takes all the space the other fields leave; on a
  computer it's wider and the text box is half the window tall. The text
  is a little larger too.

### Fixed
- **Importing a folder of Markdown files on your phone.** The Android app
  now opens Android's own folder screen, and reads the Markdown files in the
  folder you pick, subfolders included. A phone's browser can't pick a folder
  at all, so there it offers files only, which you can select many of at
  once.

## [0.201.0] - 2026-09-27

### Added
- **More widget settings (Android).** Long-press a widget and choose its
  settings, or set them when you place it:
  - **To-do:** whether the title shows how many are left, and whether
    finished items show under "N done".
  - **Habits:** whether each habit shows its streak, and whether the title
    says how many are done today.
  - **Quick add:** which buttons it has. A button for a tab you've turned
    off in LifeLog still doesn't show.
  Every setting starts on, so widgets you've already placed look the same
  until you change them.

## [0.200.0] - 2026-09-27

### Added
- **Import Markdown files as notes.** Settings → Import & export → Notes →
  Markdown files: pick any number of .md files, or a whole folder on a
  computer. Each file becomes a note titled by its first "# heading" or its
  file name. A file of nothing but "- [ ]" tasks becomes a list, and one of
  nothing but "> " lines becomes a quote. Front matter's title, date and
  category are used when a file has them. Before anything comes in you pick
  which files to import, and can put the selected ones in a category: one
  you have, a new one, or each file's own folder. Files already in your
  notes are hidden.

### Fixed
- A habit ticked on a home-screen widget could come undone when you opened
  the app. The ticks were applied while the app was still syncing at
  startup, and the sync's result then replaced them. Anything changed
  while that sync finishes is now merged in instead.

## [0.199.0] - 2026-09-26

### Added
- **Open items in Notes.** Under Lists, a filter below the bar shows how
  many items are left to tick across all your lists. Tap "Open items" to see
  only the lists with something left, and only their unticked items, in one
  place. Ticking an item there works as usual, and a list drops out once
  it's done.
- **Titles for notes.** A plain note can have an optional title, shown above
  its text.
- **Note widget (Android).** Pick one note when you place it and it stays on
  your home screen. Tapping it opens the note in the app.
- **Random note widget (Android).** Shows a different note to bring old ones
  back. Its settings choose which kinds (notes, lists, quotes) and
  categories it draws from, whether it changes every hour, every day or only
  when you tap ↻, and whether it shows the date. Tapping the note opens it.
- **Choose lists for the To-do widget (Android).** When you place it, or
  later from its long-press menu, pick which lists it shows. With one list,
  the widget is named after it and its + adds to it. With more, there's no
  + at the top: tap a list's name on the widget to add to that list.

### Changed
- A list's sheet is tidier: the items are one panel of rows with an "Add an
  item" line at the bottom, and the tick boxes are gone from the sheet. You
  tick items on the list's card.
- A quote's Author and Source sit side by side, on phones too.
- Settings → Recently deleted is now a section inside Settings → History.

### Removed
- "Quick add goes here" in a list's sheet. Quick add's To-do goes to the
  list you last worked on, and a To-do widget set to one list adds to that
  one.
- "Bring back missing settings" and each save's "Settings only" button in
  History. Undo on the save that lost them does the same job, and Import &
  export → Restore settings still works from a backup file.

## [0.198.0] - 2026-09-26

### Removed
- **The old To-do mode's leftovers.** Its code, the to-do category window,
  and the `todos` and `todoCategories` lists in your data are gone; your
  to-dos have been list notes since 0.197.0. The Notes CSV no longer writes
  To-do rows. A backup or sheet from before still imports, its to-dos
  landing in lists, and a phone still on an older version still syncs its
  to-dos into the matching lists.

### Fixed
- Settings → Recently deleted no longer lists every to-do that moved into a
  list as deleted.

## [0.197.0] - 2026-09-26

### Changed
- **To-dos are lists now.** The To-do mode is gone from Notes: each to-do
  category became a list note with its name (to-dos without one went into a
  list called "To-do"), keeping every item's text, tick, order and when it
  was done. If you'd left the app on To-do, it opens on Notes showing
  Lists. Notes has three modes: Habits, Notes, Boards.
- The home-screen To-do widget shows every list's unticked items, one panel
  per list, favourites first, and ticking from the home screen still works.
- Quick add (the widget's + and the "Add a to-do" shortcut) opens a list's
  add line, ready to type. "Quick add goes here" in a list's sheet picks
  which list; otherwise it's the one you last worked on.
- Recap's "to-dos done" counts ticked list items.

### Fixed
- Notes opened on Habits instead of Notes when Boards was turned off.
- Swiping back from Boards showed the other page's name instead of the page
  itself; Boards loading its drawings threw away the pictures of the other
  modes.
- A phone still on an older version keeps working: to-dos it adds or ticks
  after this update land in the matching list when it syncs, not lost and
  not doubled.

## [0.196.0] - 2026-09-26

### Changed
- **Lists look and work like the To-do panels.** A list note is now a panel
  in the feed, the same as the To-do mode's: its title, how many are open
  and Clear in the header; a row per item — tick it, tap its words to edit
  them in place, ✕ to delete; the finished ones under an "N done" rule,
  struck through; and "Add a to-do…" at the bottom, where Enter adds the
  next one and keeps you there. A long press reorders, with the same drag
  handles. Tapping the header opens the note to rename it, change its
  category or delete it.

### Added
- **Favourite notes.** ☆ on any note makes it a favourite, and favourites
  sit in their own block above the years. The filters still apply to them,
  and the Notes CSV has a Favourite column.

### Fixed
- A list reordered on one device keeps that order when it syncs with a
  device that only added an item; the merge used to put the old order back.

## [0.195.0] - 2026-09-26

### Added
- **Three kinds of note.** The note sheet has Note / List / Quote at the
  top:
  - **List:** a title and a checklist. Enter adds the next item, ✕ removes
    one. Tick items straight from the card without opening the note; the
    card shows what's still open and how many are done.
  - **Quote:** the words in quote marks, with an author and, optionally,
    where it's from.
  - **Note:** as before. Every note you already have stays one.
- **Note categories.** Pick one in the sheet, or "New category…" to make
  one there. The Notes mode's chip row filters by them, with "No category"
  for the rest, and ✎ on a chip edits or deletes it. Selected notes can be
  moved to a category in one go.
- **Show and sort.** Above the notes: All / Notes / Lists / Quotes, and a
  sort of their own — newest, oldest, or recently edited. Until you choose
  one, notes keep following the Timeline's order as they always have.
- Search now finds a list by its items and a quote by its author.

### Changed
- Two devices ticking different items of the same list both keep their
  ticks: a list merges item by item when it syncs.
- The Notes JSON carries note categories, and the Notes CSV has three new
  columns at the end — Author, Source and Items — so lists and quotes come
  back whole. Older CSVs still import.

## [0.194.0] - 2026-09-26

### Added
- **Restore settings from a backup.** Settings → Import & export →
  Everything → Restore settings reads a full backup's settings and lists
  what it would fill in and what it would change — by name; API keys are
  never shown — before doing anything. A setting the file leaves empty is
  never cleared. Importing a backup still never touches settings on its own.
- **Boards, round two:**
  - **Resize and rotate.** A selection has a handle at each corner to
    resize it (Shift keeps the proportions; text always does) and a round
    one above to turn it (Shift snaps to 15°).
  - **Fill** rectangles and ellipses with hand-drawn hatching: the toggle
    at the end of the colours row, for new shapes and the selected ones.
  - **A hand-drawn font** for text: Virgil, Excalidraw's own. Exported SVGs
    and PNGs carry it inside them. It has Latin letters only; Hebrew and
    other scripts use the system font.
  - **Zoom** moved from three buttons floating over the drawing to one in
    the top bar that shows the zoom and opens zoom in, zoom out, actual size
    and fit. The keys + − 0 do the same.
  - **History for boards.** Settings → History → Boards lists the boards'
    own saves, this device's and GitHub's. Open one to see each board
    against now, and bring back any that changed or was deleted — alone,
    without rolling the others back.
  - **A boards file beside the backup file.** Settings → Sync → Backup
    file can now also write boards.json to a file on this computer.

### Fixed
- Deleting a board right after drawing on it could leave History without
  the last strokes; they're saved first now.
- Escape with a board menu open closed the whole board; it closes the menu.
- On a phone the board's name had shrunk to a few letters; the back button
  is just its chevron there now.

## [0.193.0] - 2026-09-25

### Added
- **Drawing boards.** A fourth mode in the Notes tab, Boards: pages to draw
  on, in a hand-drawn style like Excalidraw. Tap a board to open it full
  screen, or + → New board.
  - **Tools:** pen, eraser, rectangle, ellipse, arrow, line and text, in six
    colours and three widths. Select taps an element or drags a box around
    several; drag to move them, Delete to remove, and colour or width
    changes what's selected.
  - **Moving around:** two fingers pinch to zoom and drag to pan; on a
    computer, the wheel pans, Ctrl+wheel zooms, and Space or the hand tool
    drags. ⤢ fits the drawing to the screen.
  - **Keyboard:** V P E R O A L T H pick tools, Ctrl+Z / Ctrl+Shift+Z undo
    and redo, Ctrl+A selects everything, Escape steps out of text, then the
    selection, then the board.
  - **Export** a board as PNG or SVG from its ⋯ menu. Boards are in the Notes
    tab's JSON and the full backup, and come back through their imports.
  - **Sync:** boards are kept in their own file, boards.json beside your
    data, so drawing never slows an ordinary save. Two devices drawing on
    the same board keep both sets of strokes.
  The ink colour follows the theme, so a board drawn in the dark reads in
  the light.

## [0.192.0] - 2026-09-25

### Added
- **Everything as one CSV.** Settings → Import & export → Everything now
  has CSV beside JSON, both ways. A CSV holds one sheet, so the file is the
  three sheets one under another — Notes, then Timeline and Backlog, then
  Ledger — each under its own header row. Importing it brings back every
  kind, and any tab's CSV import takes just its own block out of it.

### Fixed
- **A Notes CSV given to the Ledger's import** was read as expenses, because
  both sheets start with Kind and Date. The Ledger now reads only its own
  rows.

## [0.191.0] - 2026-09-25

### Added
- **Every tab exports and imports on its own.** Settings → Import & export
  now has a section per tab — Notes, Timeline, Backlog and Ledger — each
  with JSON and CSV, both ways:
  - **Notes**: notes, to-dos with their categories, and habits with their
    whole history. Never exportable or importable on their own before.
  - **Timeline**: entries, their categories, and achievements, which only
    ever travelled inside the full backup.
  - **Backlog**: on its own now, rather than tied to the Timeline.
  - **Ledger**: expenses, recurring expenses, categories, and now projects.
  JSON keeps everything. CSV keeps what fits in a row, and every tab's CSV
  now reads back in. A tab's import takes only its own part of whatever
  LifeLog file you give it, so a full backup can be brought in one tab at
  a time; older Journal and Finance files still work.

### Fixed
- **Importing a full backup lost your notes, to-dos, habits and projects.**
  It only brought in entries, the backlog, finance and achievements; the
  rest of the file was ignored without a word. Everything in it now comes
  in, through the same pick-what-you-want review as the rest.
- **A Ledger CSV the app exported couldn't be imported again.** The import
  only read the Google Sheets yearly layout. It now reads its own export
  too, recurring expenses included, and files from before this version.
- **Settings' back button is bigger.** "‹ Settings" at the top of a page
  on a phone was a small line of text; it's now a full 44px tap target with
  a chevron you can see.
- **Re-importing an item you'd edited since the export** could leave two
  items sharing one id, which the next sync would fold into one. An
  imported copy now always gets an id of its own.

## [0.190.2] - 2026-09-25

### Fixed
- **The scrollbar stays out from behind the bars in the Android app too.**
  0.190.1 only reached browsers on a computer. The app's scrollbar is drawn
  by Android, over the whole screen. It is now turned off, and the app draws
  its own in its place: a thin thumb that runs between the header and the
  tab bar and shows only while the page moves, as Android's did.
- **The header and tab bar reach the edge of the window again** on a
  computer. The scrollbar's strip sat beside them and cut them 12px short;
  its ends are now painted in the bars' colour.

## [0.190.1] - 2026-09-25

### Fixed
- **The scrollbar no longer runs behind the top and bottom bars.** The
  page's scrollbar spanned the whole window, so its thumb slid up under the
  header and down under the bottom tab bar. It now starts below the header
  and stops above the tab bar, in every view. (Chrome, Edge and the desktop
  app; Firefox can't inset a scrollbar, so there it still runs full height.)

## [0.190.0] - 2026-09-25

### Fixed
- **A second quick-add button did nothing visible.** Press one (say
  Backlog), leave the app with its form still open, then press another
  (Note): the new form opened underneath the old one, so the app seemed to
  ignore it. A widget button now closes whatever form is up first. Pressing
  the same button again leaves its form as it is, so a half-written note
  isn't wiped. The same goes for the app's home-screen shortcuts.

## [0.189.0] - 2026-09-25

### Changed
- **The Android widgets have layouts of their own when small**, instead of
  the big ones squeezed. Each picks by its size and redraws when you resize
  it:
  - **Habits**, two cells wide or one row tall, is a grid of ticks — the
    habit's first letter in its colour until it's kept, a ✓ after — with
    its name and streak under each while there's room, then just the
    streak, then just the tick. Tap a tick to mark it; tap anywhere else to
    open Habits. More habits than fit end in a "+N" that opens the app.
  - **To-do**, when narrow or short, is the list alone with a small + in the
    corner; the header is gone.
  - **Quick add**, when its labels would be cut, shows the icons only.
  - **Spending** drops the categories first, then the comparison with last
    month, down to the month and its total — which then says "ENDED" when
    the month has turned over, since the line that used to say so is gone.
- Every widget can be made smaller than before: habits down to one cell.

## [0.188.0] - 2026-09-25

### Added
- **Reorder tabs and modes.** Settings → Tabs has ↑ ↓ on every tab and
  every mode. The tab bar, the swipe between tabs, the mode dots, the mode
  fan and the number keys all follow the order you set. This device only.
- **Choose the mode a tab opens on.** The ★ on a mode makes it the one you
  land on when you go to that tab. A tab with three modes always opens on
  the middle one, so the other two are one swipe either side: starring an
  end mode moves it into the middle, and moving modes around moves the ★
  with whatever lands there.

### Changed
- **Notes and the Backlog list their modes with the one they open on in the
  middle**: To-do · Notes · Habits, and Next releases · Entries · Discover.
  They still open where they always did.
- **The number keys are the tab bar as it stands**: 1 is your leftmost tab,
  whatever you've moved or turned off. Shift and a number goes to the mode
  after the one that tab opens on.
- **Settings, tidied further.** Connecting GitHub is rows now: a link to
  create the token, the token field, the repository/file/branch fold-out
  and Connect. A menu too wide for its row drops under its label instead of
  being cut off. Each category's media source and fallback are labelled
  rows. The introductions at the top of each page are a line or two, and
  the Sync page's repeat of what its rows already say is gone.

## [0.187.0] - 2026-09-25

### Changed
- **Inside each Settings page, the same cards as the list.** Every setting
  is a row: its name, and a line under it when it needs one, on the left,
  its control on the right. Related rows share a card. On/off settings (App
  lock, the Tabs page) are switches. Actions are rows with a › — "Set PIN",
  "Sync Steam Wishlist" — and the ones that remove something are red.
  Import & export is two rows per kind, Export and Import, with the formats
  as small buttons. The View options use the same rows.
- **Media sources side by side**: each category's source and fallback sit
  on one line instead of wrapping.
- App lock's "Stay unlocked for" reads **Not at all** rather than "Always
  require unlock".
- Search results say which group a setting is in, e.g. "Media lookups →
  API keys".

## [0.186.0] - 2026-09-25

### Changed
- **Settings is a list of pages instead of seven tabs.** It opens on three
  groups — Your data, This device, Connected services — and every row says
  where things stand: "GitHub · you/lifelog-data", "PIN + fingerprint ·
  asks after 5 minutes", "Not synced — on this device only". On a phone a
  row opens its page and back (the button, a swipe right, Escape, Android's
  back gesture) returns to the list. On a computer the list stays on the
  left beside the open page.
- **The old tabs are split where they mixed things.** Data became **Sync**;
  History became **History** and **Recently deleted**; Privacy became **App
  lock**; Appearance's tab switches have their own **Tabs** page; Media
  became **Media lookups**, **Imports** (Steam, AniList) and **Release
  dates**. Nothing was removed.
- **Each view's options moved onto that view.** The Timeline, Backlog and
  Ledger have a **View** button beside ⚙ that opens their own options —
  cover art, month breakdowns, the Backlog's counts and set-aside bands,
  currency, and the month card widths. The Views tab is gone.
- **Shorter explanations.** Most hints are a line or two now. The how-to
  for connecting GitHub only shows while you're not connected; once you
  are, changing the token sits behind **Change token or repository**, and
  **Disconnect** is at the bottom of the page, in red.
- "Force a layout" is now Appearance → **Layout**, a plain choice rather
  than a fold-out.

### Added
- **Search in Settings.** Type "key" and every API key is listed with the
  page it's on; a result opens that page and highlights the setting. Choices
  inside a menu count ("dracula" finds the color scheme), and a view's
  option ("currency") opens that view's options on that view.

## [0.185.0] - 2026-09-25

### Added
- **Undo one change from History.** Settings → History now has an **Undo**
  on every save: it takes back just what that save changed — a note added,
  a to-do deleted, a day ticked, settings a bad sync emptied — and keeps
  everything done since. Something you've changed again since keeps its
  later version. It tells you what it's about to take back before doing it,
  and the toast after has **Put it back**. **Restore**, which rolls
  everything back to a save, is still there beside it.
- **A spending widget in the Android app**: this month so far, against last
  month up to the same day, and the three categories most of it went on.
  Tapping it opens the Ledger. After the month turns over it says so,
  rather than showing last month's total as this one's, until LifeLog runs.
- **Previews in the widget picker** (Android 12+): each LifeLog widget shows
  what it looks like, instead of the app's icon.

### Changed
- **The to-do widget fills its list the Android 12 way** — the rows come
  with each update rather than through a background service — which is
  quicker to redraw. Older Android keeps the service.

### Fixed
- **The last way to overwrite another device's changes.** When LifeLog
  noticed a change from your other device but had to hold off taking it in
  — because a save was still going, or you'd just opened a form — it had
  already marked GitHub's copy as seen. Its next save then went straight
  over the other device's changes. Now GitHub's copy only counts as seen
  once it has actually been merged in, so that save meets the conflict and
  merges instead.

## [0.184.0] - 2026-09-24

### Added
- **Fingerprint and face unlock in the Android app.** The app lock's
  fingerprint option only ever worked in a browser: it used a web login
  feature the app's built-in browser doesn't have, so the app said it
  wasn't available. The app now uses Android's own fingerprint and face
  sheet (Android 10 and later): set it up in Settings → Privacy, and a
  locked app asks for it as it opens. "Use PIN" is always there, and
  backing out of the sheet just leaves the PIN, no error. If the phone has
  no fingerprint set up, Settings says to add one in Android's settings.

### Changed
- **Habit reminders live with the habits now, not in Settings.** Each habit's
  card has a bell: tap it to pick a time, tap the time to change it, ✕ to
  take it off. Once any are set, a line above the cards counts them, pauses
  or resumes them all, and says if Android is blocking the notifications,
  with a button to fix it. The time is still in each habit's edit form too.
- **On the habits widget, the tick marks a habit and the rest of the row
  opens it** in the app: LifeLog opens on Habits with that habit's card in
  view and lit for a moment. The widget shows as many habits as its height
  fits, and a "+N more" line when there are more — it no longer scrolls,
  which was the price of a row having two different taps.

## [0.183.0] - 2026-09-24

### Added
- **Habit reminders, in the Android app.** Give a habit a "Remind me at"
  time, in the habit itself or all together in Settings → Views → Habit
  reminders, which also has the switch for turning them all off. A reminder
  rings only on the habit's due days, and not at all once it's kept today:
  in the app, on the widget, or on another device once it has synced. It
  says what's at stake ("keep your 12-day streak going") and has a **Done**
  button that ticks it without opening the app. Times stay on the phone
  they were set on. LifeLog asks for permission to notify when you set the
  first one, and Settings says so if Android is blocking them. (Moved onto
  the habits themselves in 0.184.0.)
- **Streaks on the habits widget**, counted the way the app counts them, and
  still right the morning after, before the app has been opened.
- **A Backlog button on the quick-add widget.** The buttons are now an icon
  over a label, so five fit.

### Changed
- **Ticking on the to-do widget is immediate.** 0.182.0 held a ticked row in
  place while its checkbox animated, which came across as lag.

## [0.182.0] - 2026-09-24

### Changed
- **The to-do widget is laid out like the to-do list in the app.** Every
  category has its own heading, and finished to-dos sit under an "N done"
  line at the foot of their category, struck through, newest first. Ticking
  one moves it there, and unticking one brings it back.
- **Ticking on the to-do widget animates** on Android 12 and later: each
  row is a real checkbox, so the tick draws itself where you tapped, and
  the row waits for it to finish before moving down into the done ones.
  Older Android keeps the plain tick.

### Fixed
- **The habits and to-do widgets no longer jump back to the top** every time
  they redraw — after each tick, and whenever the app sent them new data —
  which made anything below the first screenful hard to reach.

## [0.181.0] - 2026-09-24

### Added
- **Home-screen widgets in the Android app.** Three of them, in your
  launcher's widget list under LifeLog:
  - **Habits** — today's habits, ticked in place. A habit you count ("3
    glasses of water") goes 1/3, 2/3, then done. It turns over at midnight
    by itself, without opening the app.
  - **To-do** — your open to-dos in the app's order, grouped by category,
    scrollable, ticked in place. Tap a ticked one again to untick it.
  - **Quick add** — Entry, Expense, Note and To-do buttons, each opening the
    app on its form. Buttons for tabs you've turned off are hidden.

  Tapping a widget's title opens that list in the app, and its **+** adds
  to it. A widget can't reach GitHub, so a tick made there shows at once
  and is saved and synced the next time LifeLog runs. The widget tells you
  while it has ticks waiting, and the app tells you when it picks them up.

## [0.180.0] - 2026-09-24

### Changed
- **A burst of edits is now one save to GitHub, not one per edit.** Ticking
  ten habits used to make ten commits in a few seconds, and typing an API key
  into Settings made one per keystroke. That is how GitHub's limit on saves
  (80 a minute) could be hit. Now each edit is kept on your device at once,
  and the save to GitHub follows as one commit when you pause (after 1.5
  seconds, or 8 at most while you keep going). Anything still waiting is sent
  as soon as you switch away from the app. If the app is killed first, the
  next launch sends it.
- **The status line says "Saving…" until the save has actually landed**,
  instead of "Synced" while it was still on its way.

### Fixed
- **Quick edits no longer race each other to GitHub.** Saves went out all
  at once, most collided, and with a slow connection the last one to land
  could be an older copy — leaving GitHub a few edits behind your screen.
  One save now goes out at a time, and an edit made during it follows in the
  next one.
- **Saving no longer deletes what your other device just saved.** If
  another device had saved since this one last checked, this device used to
  write its own copy over the top. The other device's new items vanished
  from GitHub, and its next sync deleted them there too. Now the two copies
  are merged and the merge is what gets saved; this device then fetches it,
  so both end up with everything.

## [0.179.1] - 2026-09-24

### Changed
- **Links out of the Android app open in your phone's browser again**, as
  its own app, not in a browser tab inside LifeLog. 0.178.0 had sent them to
  Chrome's in-app tab, which still felt like being inside the app. Now the
  link is handed to Android, which opens whatever browser you use, and back
  from there returns you to LifeLog.
- **Pulling to refresh also checks for a new version of the app**, rather
  than only when the app opens. It checks even on a device that isn't
  syncing with GitHub. If an update is already downloading, another pull
  leaves it alone.

## [0.179.0] - 2026-09-24

### Added
- **The Android app updates itself.** When a new version is out, the bar
  says so with an **Update** button. Press it and the app downloads the new
  version itself, with the percentage on the bar, then opens Android's
  installer. There's no browser tab and nothing in your Downloads folder. The
  first time, Android asks whether LifeLog may install apps; say yes once. The
  update installs over the top and keeps everything. If you dismiss the
  installer, **Install** on the bar reopens it without downloading again;
  if the download breaks off, **Retry**. Downloaded updates are cleared out
  once they're installed.
  - This starts with the *next* update: updating to 0.179.0 itself still goes
    through Chrome, because the app you have now doesn't contain the
    downloader yet.

### Fixed
- **Exports work in the Android app.** Export JSON / CSV (and the journal and
  finance exports) did nothing in the app, because Android's in-app browser
  ignores download links. Now they open Android's share sheet, so you can
  save the file to Drive or Files, email it, or send it anywhere else. In a
  browser they're still an ordinary download.

## [0.178.0] - 2026-09-24

### Changed
- **The Android app now runs edge to edge.** The top bar's own colour
  fills the status bar, and the status-bar icons follow LifeLog's theme:
  light on the dark themes, dark on the light one. Before, they followed your
  phone's light/dark setting. Sheets, the lock screen, the Recap and the
  bottom tab bar keep their content clear of the status bar and the gesture
  bar.
- **Links out of the app open in Chrome's in-app tab**, with its own close
  button: the GitHub token page, release notes, the new-version download,
  store links. None of them can load inside the app itself, where there'd
  be no address bar and back would close the app.
- **Back returns before it leaves.** If the app's page ever does navigate
  somewhere, the back gesture goes back to it instead of putting the app
  away.

### Fixed
- The layout setting (Settings → Appearance → phone/desktop layout) rewrote
  the page's viewport and would have dropped the app's edge-to-edge setting,
  pulling the page back out from under the status bar. It now keeps it.

## [0.177.1] - 2026-09-24

### Changed
- **Pull to refresh in the Android app now works like Chrome's and
  Brave's.** As the page comes down, an arrow drawn on the background (no
  bubble) comes down with it in the gap, winding round as you pull and
  turning blue once you've pulled far enough. Let go and the page stays a
  little way down while the arrow spins in place for as long as the sync
  takes. Then both go back up together. Let go early and everything just
  springs back.

## [0.177.0] - 2026-09-24

### Changed
- **Swiping between modes turns the page like a real pager.** The mode
  you're heading for now sits right beside the page while your finger is
  down, and the two move together. Let go and they finish the turn as one
  strip; stop short and both spring back. Before, the page slid off and faded
  away, and the new mode then appeared on its own from a short distance —
  an exit, a blank moment and a separate entrance. The first time you swipe
  towards a mode you see its name and icon beside the page; after that you
  see the mode itself as you last left it.
- **Modes go round.** Keep swiping the same way and you come back to the
  first mode, instead of stopping at the last one. The tab bar's own swipe
  still stops at the first and last tab.
- **Pull to refresh in the Android app looks like the browser's.** No circle
  any more: the page itself comes down with your finger, harder to pull the
  further it goes, and springs back when you let go. The line under the title
  says "Syncing…" while it works, then the result arrives as before ("Up to
  date", what it merged, or why it couldn't).

## [0.176.0] - 2026-09-23

### Added
- **Pull down to sync, in the Android app.** In a browser, pulling down at
  the top reloads the page, and the reload is what fetches your other
  device's changes. The app had no such gesture. Now pulling down from the
  top shows an indicator that follows your finger. Let go once it has filled
  in, and the app syncs with GitHub, then says "Up to date", what it merged,
  or why it couldn't (offline, or GitHub's own reason). It only starts from
  the very top, a sideways swipe still switches modes, and it does nothing
  while a sheet is open. The browser version keeps Chrome's own pull.

## [0.175.1] - 2026-09-23

### Added
- **Bring back missing settings.** If your API keys or media sources were
  emptied (0.174.0 could do this when an app joined by setup link — fixed in
  0.175.0), **Settings → History → Bring back missing settings** finds the
  newest save that still had them and fills in only what's empty now. Your
  log isn't rolled back, and settings you've changed since stay as they are.
  It asks first, listing what comes back (by name, never showing the keys).
  Each save in the history also has a **Settings only** button to do the
  same from a save you pick. **Restore** still rolls everything back to a save.

## [0.175.0] - 2026-09-23

### Added
- **Scan QR code, in the Android app.** Your phone's camera opens a QR code's
  link in the browser, so scanning a setup code connected the web version in
  Chrome and left the app exactly as it was. The app now has its own **Scan
  QR code** button next to Connect in Settings. It uses Google's scanner (a
  Play services screen), so LifeLog doesn't ask for camera permission, and
  a scanned code connects the same way a pasted setup link does: merged,
  with nothing on either side lost. Backing out of the scanner does nothing;
  scanning some other QR code says so. The browser version doesn't show the
  button, since its camera already does this.

### Fixed
- **Media sources now sync reliably.** Settings used to merge as one block,
  newest wins — and that block holds your sort orders and currency next to
  your media sources. So setting an API key on your desktop and then changing
  the Backlog sort on your phone put the phone's whole block on every device,
  and the key was gone. Settings now merge field by field: each device's
  change to a different setting is kept, and only a setting changed on both
  sides goes to the newer one. This covers the API keys, which source each
  category uses, and the Steam, AniList and release-date settings.
- **Joining a new device can no longer wipe them.** A freshly installed app
  that had saved anything counted its empty defaults as the newest settings
  and would have pushed them to every device. When a device joins, a filled-in
  setting now always beats an empty one.

## [0.174.0] - 2026-09-23

### Added
- **LifeLog for Android.** The same app, as an APK you install on your
  phone. It's built from exactly the same files as the web version, which
  keeps working as it always has. Every time the version number changes, a
  new APK is built automatically and published on the repository's Releases
  page.
- **The app tells you when there's a newer one.** It checks once each
  time it opens and offers a Download button. The new APK installs over the
  old one and keeps your data.
- **Android's back gesture closes what's open first** — a sheet, the add
  menu, the Recap — and only puts the app away when nothing is.
- **A setup link can be pasted where the token goes.** A setup link opens
  a browser, which is no use for joining from the app, so the access-token
  box in Settings now takes either. Joining by link never asks which copy
  should win: both are merged and nothing on either side is lost. (The old
  question offered to "overwrite it with this device's entries", which on a
  freshly installed app meant zero entries.)

### Changed
- Inside the app, "Add another device" makes a link to the web version rather
  than to the app's own internal address, so it works on the device you
  send it to.

## [0.173.1] - 2026-09-23

### Fixed
- **Sync stopped working once your data file grew past 1MB.** GitHub's API
  only sends a file's contents up to 1MB; above that it sends an empty
  field, and the app tried to read the empty field as your data. From then on
  every read failed. The status line said "unsynced changes, will sync when
  online" while you were online, a save made after your other device had
  saved could never get through, and a setup link on a new device failed
  with "Unexpected end of JSON input". Large files are now read in full (up
  to GitHub's 100MB limit), and a stuck device catches up the next time it
  opens: it merges what the other device saved and pushes the result.
- **The status line says what actually went wrong.** It used to have two
  stories — "GitHub rejected your token" for any 401/403, and "will sync when
  online" for everything else. Now a rate limit says GitHub is limiting saves
  for a minute (it used to say your token was rejected), a GitHub error says
  "Not syncing — " with GitHub's own reason, and only an actual lack of a
  connection is called being offline. The startup toast follows the same
  rules.

## [0.173.0] - 2026-09-23

### Added
- **Fix a whole run of days at once.** Hold a day in the habit grid, then tap
  the day the run ends on, and everything the habit asked for in between is
  filled in — or cleared, if the run was already kept. On a mouse, shift-click
  does the same without the wait. Backfilling a start date covers the history
  you had before the app knew about the habit, which happens once; the week
  you were away happens over and over.
- **Undo.** Anything that writes a lot of days at once now says so in the
  toast with an Undo beside it — the backfill, and any run you fill or clear.
  It puts the days *and* the start date back, so a mistyped year is one press
  rather than sixty taps.
- **How long you've kept it.** A habit older than three months now says
  "Since 14 Jun 2025 · 412 of 480 days kept" on its card. Everything else
  there is about the last ninety days, so backfilling two years of history
  used to leave the card looking exactly as it did.

### Changed
- **The backfill offer moved out of a native dialog and into the habit
  modal**, as a checkbox next to the start date that names the count (and says
  "3× each" for a habit with a target). You meet the question before pressing
  Save rather than after, and it can be ticked and unticked rather than being
  a yes/no you only get once.
- **The grid's arrows page a whole window at a time** rather than a week, the
  way a calendar pages by month. A day four months back was five presses away
  and a year back was fifty-two; both are now one and four.
- **Moving a start date forward now says what it costs**: the days recorded
  before it are kept, but stop counting, and the modal says so rather than
  letting them quietly vanish from the streaks.

### Fixed
- The card's figures are counted rather than walked day by day, so a habit
  with years of history doesn't re-walk every one of them on every tick.
- The guards that stop a corrupt date spinning a loop agreed on 4,000 days in
  one place and ten years in another; both now allow twenty years, which
  backfilling made reachable for the first time.

## [0.172.0] - 2026-09-23

### Added
- **Backfilling habits.** A habit you've been keeping for months used to
  arrive with no history and no way to give it any — three separate things
  stood in the way, and all three are gone.
- **A start date you can set and move.** "Doing this since" is now a field in
  the habit modal rather than the day you happened to create it. Move it back
  and the earlier days come to life.
- **One offer instead of fifty taps.** Moving the start back asks once, with
  the count in it, whether you kept the habit on the days it just uncovered —
  and fills them in if you say yes. Say no and the date still moves; nothing
  is recorded you didn't claim. Anything you actually missed can be unticked
  in the grid afterwards.
- **Arrows on the grid.** The twelve-week grid now walks back a week at a
  time, as far as the habit's own start date and no further, labelled with
  the months it's showing. A movable start date is decorative if the days it
  uncovers are off the end of the grid.
- Ticking a day keeps the card where you left it, rather than snapping back
  to this week in the middle of filling in last spring.

## [0.171.1] - 2026-09-23

### Changed
- **Habits moved out of its own tab and into Notes**, as its third mode
  alongside Notes and To-do. The bottom bar is back to four tabs.
- The reasoning for giving it a home of its own still stands — a habit has no
  ending, so it isn't a kind of to-do — but it didn't follow that it needed a
  tab. Notes now holds the three things you keep yourself: what you wrote,
  what you mean to do once, and what you mean to keep doing.
- Nothing about habits themselves changed: same cards, same ticking, same
  streaks, same grid, same data. If you left the app on the Habits tab, it
  opens where the habits now live rather than dropping you somewhere else.
- Turning Habits off is now a mode switch under Notes in Settings →
  Appearance → Tabs, rather than a tab switch of its own.

## [0.171.0] - 2026-09-23

### Added
- **Habits.** (Shipped as its own tab; moved into Notes in 0.171.1 — see
  above.) Everything else in LifeLog is organised around an ending: a backlog item graduates into an entry, a to-do is ticked
  and stops mattering. A habit has no ending, and what it's worth is the
  pattern rather than any single tick, so it gets its own place.
- **One tap to tick today.** It's the biggest thing on each card, because
  it's the only part you use daily.
- **Every day, or certain days.** A weekdays habit isn't broken by a
  Saturday — a day you never promised doesn't count against you. And today
  never counts against you until it's over, so your streak still stands when
  you open the app in the morning.
- **Times a day**, for the ones that aren't yes/no: set a target of 3 and
  each tap counts one, so "1 of 3" is honest rather than all-or-nothing.
- **A twelve-week grid** per habit, showing the run at a glance. Tap any past
  day to fix one you forgot — which is the only way a tracker survives a day
  spent away from your phone. A habit due on three days draws three rows, not
  seven with gaps in.
- **Archive rather than delete.** A year of ticks is the point of having kept
  them, so stopping a habit keeps its history and you can start it again.
- **Habits in your Recap**: your best run of the year, and how the habits
  went against each other. A year with nothing in it but habits is still a
  year worth recapping.
- Habits sync like everything else, and two phones ticking two different days
  both keep their day — the marks merge per date rather than one device's
  copy winning whole.

## [0.170.0] - 2026-09-22

### Added
- **The Recap now shows your year, not just counts of it.**
- A new **"Everything you logged"** slide: a wall of every title, with its
  cover art where you have any and a tile in the category's colour where you
  don't — so a book you typed in by hand sits beside a game that came with a
  picture. Scroll it; swipe to move on.
- **The notes slide is now the notes.** The count is still the headline, but
  under it are the notes themselves, newest first and dated, with the line
  breaks you typed. Scroll back through your year.
- **"The ones you loved" carries cover art** beside each title.

### Fixed
- The notes slide claimed a busiest month even when every note was in a
  different one — four notes across four months is not "most of them in
  February". It now only says that when a month genuinely leads.
- Rows in "The ones you loved" were visibly different heights depending on
  which titles happened to have cover art. They're even now.

## [0.169.3] - 2026-09-21

### Fixed
Swept the whole app for the problem behind 0.169.2 — something asked to be
hidden that stayed on screen anyway — and found three more, all present on
desktop and phone alike:
- Adding a **recurring expense** showed a **"More…" button** that shouldn't be
  there yet (there's nothing to pause, convert or link on a plan that doesn't
  exist), and tapping it did nothing, because the menu checked the same
  hidden flag before opening.
- The **GitHub share panel** left an empty gap where the QR code goes when the
  link can't be encoded into one, or when the address is local-only.
- The **finance import picker** left an empty gap where its bucket filters go
  when there was only one bucket to filter by.

### Added
- A test that sets `hidden` on every element the app actually hides — about a
  hundred of them — in four layouts, and fails if the browser doesn't then
  compute it away. All four of these bugs were the same mistake, invisible to
  reading the stylesheet, so the check is now automatic rather than a habit.

## [0.169.2] - 2026-09-21

### Fixed
- A tab you'd turned off still showed its icon in the bottom bar on a phone.
  It was correctly gone on desktop, which is why it slipped through — the
  phone layout gives `.tab` a style that quietly overrode the app's request
  to hide it. Now gone on both, taking no space at all, with the tabs you
  kept spreading to fill the bar.

## [0.169.1] - 2026-09-21

### Fixed
- Turning off a tab or a mode now takes it out of **everywhere**, not just the
  tab bar. 0.168.0 only did the bar, so a switched-off Ledger still offered:
  - "Add finance entry" and "Add recurring expense" in the **+ menu** (and the
    divider that headed them),
  - a row in the **keyboard shortcuts** list, for a key that did nothing,
  - a **spending slide in your Recap**,
  - and the **app-icon shortcut** ("Add expense" on a long press) still opened
    the form.
- The keyboard cheat sheet is now built from the tabs you actually have, and
  its ⇧ row names only the second modes that still exist.
- In Journal → Stats, a lit month in the heatmap no longer offers to jump to
  the Timeline's Entries mode when you've turned that mode off. The cell still
  colours and still says what it counts — it just isn't a way into somewhere
  that isn't there.
- A Recap with nothing left to say — every tab it could draw on turned off —
  now shows nothing at all, rather than an opening and a closing card with
  nothing in between.

## [0.169.0] - 2026-09-21

### Changed
- **Settings → Appearance has been reworked.** It had grown to ten sections
  of equal weight, so the two things you actually change were buried among
  the ones you set once and forget. It now holds three: what's on screen
  (Tabs), what it looks like (Theme), and how it's laid out (Layout).
- **New Views panel**, holding everything that changes one list rather than
  the whole app, grouped by the list it changes. Tuning the Backlog used to
  mean finding four sections scattered down a long panel — cover art, counts,
  set-aside bands, descriptions — and they're now one group under "Backlog".
- The force-layout override is folded behind a "Force a layout" disclosure.
  It's a thing you set once, if ever, and it was taking a whole section at
  the same weight as your colour scheme.
- Currency moved to Views → Ledger, where you'd look for it, and now says
  plainly that it's the one setting on the page that syncs between devices.
  Everything else there is this device only.
- Nothing was removed, renamed or reset — every switch does exactly what it
  did, in a different place.

### Fixed
- Checkboxes in every modal sat jammed against their own labels. The rule
  giving them breathing room had always been there and had never once
  applied, because a more specific one further up the stylesheet overrode it.
  Affects the Tabs switches, the privacy toggle and the import picker rows.

## [0.168.0] - 2026-09-21

### Added
- **Turn off the tabs and modes you don't use** (Settings → Appearance →
  Tabs). Use LifeLog purely as a ledger and you can have Ledger and nothing
  else; keep the Timeline but drop Stats; keep Notes but drop the to-do list.
  A tab you turn off leaves the bar entirely rather than sitting there greyed.
- The switches are per device and don't sync, so your phone and your laptop
  can be set up differently.

### Changed
- Everything that walks the tabs now walks only the ones you've kept: the
  swipe between tabs skips a disabled one instead of stopping at it, the
  match badges while you search don't count a tab you can't see, the dots
  under a tab show only the modes it still has, and a number-key shortcut
  for a tab you've turned off does nothing.
- If you turn off the tab you were last on, the app opens on the first one
  you kept rather than on a blank page. Same for a mode.
- The last tab can't be turned off, and neither can a tab's last mode.

## [0.167.0] - 2026-09-21

### Added
- **Recap**: your year, one thing at a time. A full-screen sequence you tap
  through — what you logged, the month you did most, what you loved, what
  finally came off the backlog, what you wrote, what it cost, what you said
  you were proud of — drawn from all four tabs, because they're one record.
- It offers itself once in December (or the first half of January, looking
  back at the year just gone) and then stays out of the way. You can open any
  year's recap whenever you like from the ▶ Recap button in Journal → Stats.
- A slide with nothing to say is left out rather than padded: a quiet year
  gets a short recap, not a dozen zeroes.

### Changed
- The old "Year in Review" card in Journal → Stats is now **"That year in
  numbers"**. It hasn't changed — it's the same per-year breakdown — but two
  things called Year in Review was worse than either, and this is the one
  that was always really a table.

## [0.166.0] - 2026-09-21

### Fixed
- The service worker's cache version is bumped again. It had been stuck for
  three releases, which didn't serve anyone stale code — the `?v=` on every
  script does that job — but did mean superseded copies of the app were never
  cleared out of your browser's cache storage.

### Changed
- Housekeeping only, with nothing to see: removed a stylesheet's worth of
  rules for a category manager that no longer exists, a few other selectors
  nothing produces, eleven `id` attributes nothing referred to, and an unused
  encoder. Every view, mode and modal was screenshotted before and after at
  both desktop and phone widths and the images are identical.
- Six code comments pointed at TODO.md entries that have since been closed.
  One of them claimed a recurring expense can't be foreign, which stopped
  being true in 0.165.0 — it now explains what actually happens, which is
  that Convert deliberately leaves a foreign plan's per-charge rates alone
  rather than restating them at one project-wide rate.

## [0.165.0] - 2026-09-21

### Added
- Recurring expenses can be billed in another currency. A subscription
  charged in dollars is entered in dollars, with a rate beside it, and the
  Ledger shows what you were billed next to what it came to — the same way a
  one-off foreign expense already did.
- **Look up past rates**, under More… on a foreign plan: fetches the real
  rate for every charge the plan has already made, in a single request, and
  freezes each one to its own date. A charge falling on a weekend takes the
  last rate published before it, which is the one your card was charged at.
- A charge still on the plan's fallback rate is marked with the same "~" the
  app already uses for a figure that isn't settled yet, so you can see at a
  glance which of them are real and which are estimates.
- Editing a single occurrence of a foreign plan now asks for the sum you were
  billed and the rate on that date, rather than a figure in your own currency
  that you'd have to work out yourself.

### Changed
- The rate on a recurring expense is per charge, not per plan. Changing the
  plan's rate re-prices only the charges that don't have a rate of their own
  — three years of a dollar subscription can't silently restate itself at
  today's rate, the same rule that has always applied to one-off expenses.
- A plan change (a price rise, say) keeps the currency and asks for the new
  price in it; the frozen rates split between old and new plan along the same
  line the per-occurrence edits do.
- Switching a plan back to your own currency clears its rate history, rather
  than leaving it to reappear if you ever switch back.

## [0.164.0] - 2026-09-21

### Changed
- The app now draws your own copy of the data before it talks to the
  network, instead of after. Opening it used to mean waiting out a full
  round-trip to GitHub — and an IndexedDB lookup before that — for entries
  that were already saved on the device. Measured over 611 entries on a
  throttled phone-like CPU, time to the first row went from 770ms to 333ms
  when GitHub took 400ms to answer, and no longer depends on the connection
  at all: 318ms with sync off, 333ms on a slow link.
- GitHub and the local backup file are now reconciled in the background,
  behind the rows already on screen. Anything another device changed still
  arrives, with the same "merged changes from your other device" message as
  before — a moment later than it used to, rather than before you could see
  anything.
- If two copies genuinely disagree, the "which version do you want" prompt
  now opens over a working app rather than standing between you and it.
- A save started while that first background check is still running waits
  for it to finish, so an edit made in those first moments can't overwrite
  something only the other device knew about.
- A device opening LifeLog for the first time, with no saved copy of its
  own, still waits for GitHub — there is genuinely nothing to show until it
  answers.

## [0.163.1] - 2026-09-20

### Changed
- **More… drops a menu rather than unfolding a row.** They are four actions
  you pick, not a section of the form, and laid out inline they read like
  fields. It is the same menu the **+** button drops — that look is now one
  shared `.menu-pop` rather than a second copy, so a third menu can't drift
  into being a third style.
- It opens upward, since it lives at the foot of a modal that scrolls, and
  closes the way the + menu does: pick something, press it again, or click
  anywhere else. The button keeps its name — a menu doesn't need a "Fewer".

## [0.163.0] - 2026-09-20

### Changed
- **A recurring expense's errands are behind a button now.** Change plan,
  Pause, Convert to entries and Link past expenses were laid out in full
  every time you opened a plan — including the times you opened one to fix a
  typo in its note. They sit behind **More…**, next to Delete, and it closes
  again on every open: these are things you arrive already knowing you want,
  so the form's job can be the form.
- **A brand new plan offers neither**, the same as Delete — there is nothing
  yet to pause or convert.
- Opening them scrolls them into view, since they sit above the button that
  reveals them and a plan with a trail, pauses and a long occurrence list can
  put them off-screen.

## [0.162.1] - 2026-09-20

### Fixed
- **"+ New project…" did nothing on a recurring expense.** The option was in
  the dropdown and nothing was listening: picking it left the select sitting
  on that row, and saving then stored the plan with no project at all. The
  return-to-form was hardcoded to the expense modal — it now names the form
  and the field to come back to, so both offer it and cancelling puts the
  choice back exactly as it was found.

### Added
- **Recurring plans on the same project gather into a pill**, the one the
  Ledger's month cards already use, with the project's colour and an edit
  button. Grouped rather than run-merged as they are there: this list is
  ordered by start date, and a trip's two subscriptions are rarely adjacent,
  so waiting for them to touch would mean never grouping them. Plans with no
  project stay loose above them, and the ended section groups the same way.

## [0.162.0] - 2026-09-20

### Changed
- **0.161.0's Needs-attention pill and panel are gone**, replaced by a
  one-press selection inside bulk mode. In the Backlog, long-press to enter
  bulk mode and the bar offers **⚠ Incomplete 12** — press it and exactly
  those are selected, with the Sync button already beside it. The panel could
  only tell you; this hands the problem straight to the thing that fixes it.
  See DROPPED.md.
- **Only the one group survived.** Unresolved Steam titles already have a
  retry in Settings → Media, and a guessed exchange rate is settled by
  Convert, which is per-project and lives in the project modal. Neither fits
  a selection you press Sync on.
- **Nothing is added to the view until you're bulk-editing**, so there is no
  new chrome in the header or anywhere else.

### Notes
- The count excludes two things on purpose: an item in a category with no
  media source (nothing could fill it, so it isn't a gap), and a row inside a
  folded band (bulk mode never acts on what you can't see — the rule from
  0.155.0). The number on the button is therefore the number you get.

## [0.161.0] - 2026-09-20

### Added
- **Needs attention.** A ⚠ count in the header, shown only when there is
  something in it, opening a panel of the things the app knows are
  unfinished: Steam imports whose title never resolved, backlog items a sync
  could still fill in, and expenses still on a guessed rate. Each group says
  how many, names a few, and has a button that takes you where you can fix
  them. Individually each of these was only visible if you happened to scroll
  past the one row that had it.
- **An item belongs to one group.** An unresolved Steam import is also,
  truthfully, an item a sync could fill in — counting it in both would make
  two problems out of one, so the more specific group claims it and the
  general one takes what's left.
- **Nothing that nothing could fix is listed.** An incomplete backlog item in
  a category with no media source isn't a gap, it's just not that kind of
  thing.
- **Settings can be opened on a given tab**, so the Steam group lands on
  Media rather than on Data.

### Changed
- **The browser suites live in the repo now** (`test/browser/`, 15 suites,
  294 checks). `node test/browser/run-all.js` serves the app on a free port
  and runs every suite in its own process. They had been living in a
  session-scoped temp directory, which for tests that exist because they
  caught real bugs is one session-end away from gone. Playwright stays out of
  `package.json` — the harness finds it or says how to install it.

## [0.160.2] - 2026-09-20

### Fixed
- **"Offline — showing last saved copy" appeared while the status line said
  "Synced".** The warning asked the wrong question: it was derived from which
  copy won the load rather than from whether GitHub answered at all. Those
  come apart in both directions — a repo whose data file doesn't exist yet
  answers 404, so nothing of GitHub's wins and you were told you were offline;
  and a merge whose remote was the local file, because GitHub had thrown, was
  reported as reached. It now reports what actually happened on the read.
- **A single blip on the load no longer warns about your connection.** One
  failed request was enough to raise the warning, and the next save seconds
  later would go through and turn the status green — leaving a warning on
  screen contradicted by the thing next to it. A transient failure is retried
  once. A rejected token isn't: that's a decision, not a blip, and the status
  line already names it.

## [0.160.1] - 2026-09-20

### Fixed
- **The conversion line captioned the wrong field.** `.hint` defaults to 10px
  of margin above and none below, so the line sat flush against Category and
  read as that field's caption — worst of all when the rate row is hidden and
  it lands directly under Amount. It now has clear air beneath it and sits
  nearer what it describes.

## [0.160.0] - 2026-09-19

### Added
- **A "Look up" button beside the rate on a foreign-currency expense.** It
  fills in the exchange rate so you don't have to go and find it. Also on the
  Convert screen, where it's the rate you settle a project at.
- **It looks up the rate for the expense's own date, not today's.** An expense
  on 4 June converted at today's rate is a number that was never true. For a
  new expense the date *is* today, so this is the same thing; for an old one
  it's right instead of wrong. Weekends come back stamped with the Friday
  before them, and the hint under the field says which date it used —
  *4.12346 ILS per CHF — ECB rate for 3 Jun*. Convert asks for the latest
  rate instead, since a project spans dates.
- **Two sources, an API and a CDN**, so one being down isn't a dead button.
  Both are keyless and CORS-enabled, so this needs no proxy and nothing
  stored. Neither is Google: Google has no public FX API — Google Finance
  never exposed one and the old Currency API was retired.
- **Rates keep six significant figures** rather than a fixed four decimals,
  which would round 1 KRW = 0.00234568 ILS down to 0.0023 and be wrong by 2%
  on every won.

### Notes
- The button appears where the rate box does: on an ad-hoc foreign expense,
  or the first one on a project. Once a project has a rate, later expenses
  inherit it and the box is hidden — refreshing *that* rate is what Convert
  is for, which is why the button is there too.

## [0.159.0] - 2026-09-18

### Changed
- **Dropped follows the same setting as the other two**, so it can now be
  always-open or start open — neither of which it could be before.
- **Each band has its own setting** rather than one covering all three:
  Early Access, Unreleased and Dropped are set aside for three different
  reasons — not out yet, out but unfinished, given up on — and which of them
  you want hidden isn't one question. Defaults are unchanged in effect: the
  first two start open, Dropped starts folded.
- **0.158.0's single `backlogBandFold` is migrated into the two bands it
  covered and deleted**, rather than left as a third answer to a question two
  other keys now settle.

## [0.158.0] - 2026-09-18

### Added
- **Early Access and Unreleased fold away like Dropped**, behind a bar
  reading *▸ Unreleased 12*. They start open, so nothing disappears until you
  ask. The separators above those bands were blank rules before; they name
  and count their band now whether you fold it or not.
- **Settings → Backlog set-aside bands**, with three choices: *Foldable,
  start open* (the new default), *Foldable, start folded*, and *Always open*
  — which puts Early Access and Unreleased back to the plain rules they were
  before this release.
- **Dropped stays outside that setting.** It has been foldable and
  collapsed-by-default since 0.155.0, and "always open" would undo the thing
  that block exists for. The other two are bands you are waiting on; dropped
  is the one you gave up on.

### Changed
- **A fold you set by hand is a look, not a preference.** It lives in memory,
  so a reload puts every band back to what the setting says it starts as.
  Changing the setting clears them too — they are stored as exceptions to it,
  so a band you had opened would otherwise ignore the new choice.
- **Select-all in bulk mode follows every fold, not just Dropped's.** It asks
  each row's band whether it is currently showing, rather than testing one
  band by name.

### Fixed
- **Switching to "Always open" left the fold bars on screen.** The bar and the
  plain rule shared a key (`sep-3`), and reconcile only calls `create()` for a
  key it hasn't seen — so it reused whichever node was already there and the
  update pass quietly did nothing to it. The key encodes the node's kind now.

## [0.157.0] - 2026-09-18

### Added
- **A sort control in the Backlog and the Ledger**, the same one the Timeline
  now has. Backlog: Title A–Z, Recently added, Added longest ago, Release
  date, Price cheapest. Ledger: Newest first, Oldest first, Largest first,
  Smallest first.
- **The Backlog's sorts apply inside each band**, not across the list. The
  bands — starred, ready, early access, unreleased, dropped — are what the
  backlog is for; a sort that dissolved them would answer a different
  question than the one the list exists to answer.
- **Release date puts a TBA last and Price puts an unpriced row last.** An
  empty date is not the earliest date and no price known is not a price of
  zero, so neither is allowed to lead the list.
- **A price sort redraws once when the prices arrive.** They land long after
  the render that asked for them, and the loader only patches the price text
  in place — so a list ordered by price would otherwise sit in its priceless
  order until something else redrew it.

### Changed
- **The Timeline's order control said two contradictory things at once.** The
  button was labelled with the action ("↑ Oldest first") and its tooltip with
  the state ("Showing newest month first"), so whichever you read, the other
  one disagreed. Every option is now a complete phrase — the list says what
  you are looking at, and picking one is the only thing that changes it.
- **"Oldest first" now means it.** It used to order months only, while years
  stayed newest-first regardless — so it produced 2026's January above 2026's
  September above 2024, which is not either thing. Years, months and rows all
  follow the choice now.
- **Everyone starts on "Newest first", including devices set to the old
  `monthOrder: "asc"`.** That was the default, years were already newest-first
  under it, and the old button's own default label said "↓ Newest first" — so
  this is the coherent reading of what was already on screen. Months within a
  year are the part that flips; pick "Oldest first" to get the other way,
  properly this time.
- **The Timeline and the Ledger no longer share one hidden setting.** They are
  read for different reasons and each remembers its own. Notes still follows
  the Timeline, which is deliberate: they are two modes of one tab, and
  switching between them shouldn't rearrange the page under you.
- **`monthOrder` is migrated and deleted** rather than kept in step. Two
  sources of truth for one question is how they drift.

## [0.156.0] - 2026-09-18

### Added
- **A + on every project pill in the Ledger, next to its ✎.** It opens the
  add form already on that project, dated into the month the pill is sitting
  in and carrying the project's currency, so a trip's next expense is one tap
  and an amount. A trip is entered as a run of small expenses, which makes
  this the button that matters most on that header.

### Fixed
- **Every button in the app drew the browser's blue tap-highlight rect, and
  its label could be selected instead of pressed.** 0.155.1 fixed the Dropped
  bar; an audit across all nine views and every modal found 105 more — which
  is to say all of them. One rule covers `button`, `[role=button]`,
  `summary`, and the spans and labels this app uses as buttons. Text fields
  keep their own selection.
- **Taps now have visible feedback.** Removing the highlight removes the only
  press response touch had: before this the app owned exactly one `:active`
  rule in ~2000 lines of CSS, so suppressing the highlight alone would have
  made every button feel dead. Pressing one now dims it while held, and a
  disabled button stays put.

## [0.155.1] - 2026-09-16

### Fixed
- **Opening the Dropped block showed the rows undimmed for a third of a
  second.** `.ll-enter` animates opacity 0 → 1, and a running CSS animation
  outranks a normal declaration, so `.is-dropped { opacity: .55 }` did
  nothing until the 300ms arrival finished and the row snapped to dim. The
  dimming is a `filter: opacity(.55)` now, which the animation doesn't touch,
  so a dropped row fades in already dimmed. It looks identical once settled;
  it just no longer lies on the way there.
- **Pressing the Dropped bar drew the browser's blue highlight rect**, and a
  press that lingered started selecting the label text instead of opening the
  block. It now suppresses the tap highlight and text selection like every
  other pressable row in the app, and keeps a proper focus ring for keyboard
  use — `:focus-visible` doesn't match a tap, so the two don't conflict.

## [0.155.0] - 2026-09-16

### Added
- **The Backlog's Dropped block folds away.** Its dashed separator is now the
  bar you press: `▸ Dropped 3`, collapsed by default, opening to the struck-
  through rows underneath. Dropped is by definition the part of the list you
  have stopped caring about, and until you ask, a count is all it owes you.
  Each category folds on its own, and the state is per session — collapsed is
  where you come back to.

### Changed
- **A collapsed Dropped block isn't rendered, not hidden.** No nodes, no
  cover requests, nothing for the reconciler to walk — a list you gave up on
  shouldn't cost anything to not look at.
- **A category whose items are all dropped still gets its bar.** The other
  band separators only appear where a boundary is crossed; that rule would
  have left such a category with no bar to press and its rows unreachable
  once collapsed, so Dropped is emitted whenever the band has anything in it.
- **Select-all in bulk mode now takes only the rows you can see.** With the
  Dropped block shut it would otherwise tick items off-screen and then delete
  them.

## [0.154.0] - 2026-09-16

### Added
- **Journal entries can now be updated by an import, not just skipped.** A
  duplicate entry — same title, category, year and month — is asked what it
  could gain and offered as a ticked row naming it: *+ cover, length, genres,
  your rating, your notes*. Restoring a backup onto a device that has the
  entry but lost its cover now fills the cover instead of reporting a
  duplicate and doing nothing.
- **Recurring expenses too.** `recurringKey` matches on start date, interval,
  amount, category and note, so everything that makes a plan more than its
  bare shape — its end date, its project, its pauses, its per-month amount and
  note changes, and the plan it took over from — sits outside the key and can
  go missing on a restore. Those are now offered.
- **Paired fields travel together.** The media link (source + id) already did;
  a multi-month span (start year + start month) now does too. Half a pair is
  worse than the gap it filled, so a pair is only offered when the incoming
  record has both halves and the local one has neither.

### Changed
- **Every kind builds its import row through one function.** The backlog's
  update logic was inline in `buildImportItems`; entries and recurring
  expenses would have been two more copies of it.
- **Finance entries deliberately have no update path.** `financeKey` already
  spans date, amount, category, note, project, currency and fxAmount — every
  field a finance entry has, bar `rate` (which cannot be missing when a
  currency is set, since the trio is dropped otherwise) and the
  `rateConfirmed` flag, which is a claim about a rate rather than a gap in
  one. A finance duplicate has nothing to fill, so it stays a plain duplicate
  rather than an update row that would always read "+ nothing". There is a
  test asserting this stays true.
- **An entry is only offered fields the app actually reads back.** An incoming
  entry can carry `summary`, `releaseDate` and `externalRating` — `keepUnknown`
  would store them — but nothing in the Journal ever displays them on an
  entry, so they are not offered.

## [0.153.0] - 2026-09-16

### Changed
- **Auto-sync now accepts an exact title only.** 0.152.0 also took that title
  plus a separated subtitle — "The Witcher 3" answered by "The Witcher 3: Wild
  Hunt" — which is usually the same work narrowed and occasionally a spin-off.
  It is gone. Case, accents, punctuation, `&`/`and`, trademark symbols and
  season/part markers are still normalised away, so "BIOSHOCK™" still matches
  "BioShock" and "Attack on Titan S1" still matches "Attack on Titan"; a
  subtitle no longer does.
- **`matchRank` is now `isTitleMatch`.** With one tier left, a rank was a
  scale with a single meaningful value.

  The trade this makes: a title whose store entry carries a subtitle is now
  left alone, named in the progress row as a near-miss, and set by hand. A gap
  you can see beats a match you have to audit.

## [0.152.0] - 2026-09-16

### Fixed
- **Auto-sync asked the second source only when the first found nothing —
  which is almost never.** Ask RAWG for "BioShock" and it answers "BioShock
  Infinite": not nothing, so the fallback source was never tried, even though
  it had the actual game. Both sources are asked now unless the first returns
  an exact title match.
- **Auto-sync took the first result whether or not it was the thing you asked
  for.** "BioShock" got BioShock Infinite's cover, rating and length;
  "Metro 2033", which neither source has an exact entry for, got Metro 2033
  Redux. A result is only accepted now if it is that title — the same title
  once case, accents, punctuation, `&`/`and`, trademark symbols and
  season/part markers are normalised away, or that title plus a subtitle
  ("The Witcher 3" answered by "The Witcher 3: Wild Hunt"). Another bare word
  after it is a different work and is refused.
- **A title nothing matched is left alone instead of being filled in wrong.**
  The bulk progress row says so and names what it nearly picked — *no match
  for this title — closest was "BioShock Infinite"* — so you can go and set
  it by hand rather than discovering months later that the cover is wrong.
- **The Steam import's RAWG cross-fill had the same hazard.** A game already
  identified by its Steam App ID was having RAWG's top guess-by-name supply
  its rating, length and year. It now only takes a real title match. Some
  imports will come back with less, which is the point: a missing rating
  looks missing, a wrong one doesn't.
- **`titleKey` turned a trademark symbol into letters.** Unicode NFKD
  decomposes `™` into `TM`, so Steam's "BIOSHOCK™" normalised to "bioshocktm"
  and matched nothing. Store names carry these constantly. Discover's
  already-have check reads the same key, so it was hiding fewer duplicates
  than it should have.

## [0.151.0] - 2026-09-15

### Added
- **One import system behind the Steam wishlist and AniList pulls.** Both were
  bespoke functions that happened to do the same six things in a different
  order. A source now declares what it is — `id`, `label`, `hint`, a `plan()`
  saying what it's about to fetch, a `fetch()`, a `toItem()` turning one raw
  record into a backlog item, and an `empty()` message — and a single
  `runImport()` drives it: fetch, build, review, apply. Adding a third source
  is now an adapter, not another copy of the machinery.
- **An import can now update what you already have, not just skip it.** A
  wishlist item you already own was a duplicate and nothing more, so a re-sync
  could never enrich anything — the items most likely to need a cover or a
  release date were exactly the ones it refused to look at. Those now show up
  as their own row, ticked, tagged with what they would add: *+ cover, rating,
  release date*. They stay visible when duplicates are hidden, because an
  update is a duplicate by identity but not by intent.
- **Updates only ever fill gaps.** A field you already have is never
  overwritten, and a field you pinned in Advanced is never touched. The worst
  an update can do is add something to an empty slot, which is why it's safe
  to leave them all ticked.
- **The Steam pull now looks up games already in your backlog when they're
  incomplete.** It used to skip every appid it recognised, which would have
  made the update rows above unreachable for almost everything.
- **A live list for a bulk media pull.** The count in the bulk bar is now a
  button: press it during a run — or after — and you get every item in the
  selection with what happened to it. Done, with which fields were filled and
  what it matched. Skipped, with why: no media source for that category,
  Steam needs an App ID, no match found. Failed, with the error. Still
  waiting. It updates as the run goes, and the rows behind it re-render after
  every item, so covers appear as they arrive instead of all at once at the
  end.
- **The panel opens itself when a run didn't come back clean.** A toast saying
  "skipped 3" is exactly the sentence that makes you want the list.

### Changed
- **One bad title no longer aborts the rest of a bulk sync.** A throw used to
  end the loop, leaving everything after it untouched with no way to tell
  which item did it. Each item is now caught on its own and marked failed with
  its error. Three failures in a row still stop the run — a dead key fails
  identically on every title — and the rest are marked as skipped saying so.
- **The bulk bar's own buttons are disabled while a run is going.** They were
  re-enabled by every mid-run re-render, which is a second run starting on top
  of the first.
- **A finished run's count is cleared when you enter bulk mode again.** It
  belongs to the selection that produced it; last time's "12/12 · done" is not
  news about this one.

### Fixed
- **`dup` on an imported backlog row could be `""` instead of `false`.** The
  media-id term short-circuits on an empty source. Truthy-correct everywhere
  it was tested, and a lie to anything reading the flag.
- **The duplicate lookup no longer tags the record it found.** It was marking
  the live backlog item or journal entry with which list it came from — a
  property that would then be saved, synced, and carried forward by
  `keepUnknown` on every device, forever. It returns the answer alongside the
  item now instead of writing it onto it.

## [0.150.1] - 2026-09-14

### Fixed
- **Spend trend and Projects sat flush against each other in Summary.** Every
  card in that stack sets its own 20px top margin; the Projects card, added in
  0.145.0, didn't. With no gap between them the two read as one overlapping
  block. Every other pair was already 20px, which is why it only looked wrong
  in one place.

## [0.150.0] - 2026-09-14

### Removed
- **Yearly expenses are gone.** The toggle, the year-only date field, the
  "Yearly" bucket at the bottom of each year, the "Make project" bridge out of
  one, and every special case they needed — the pseudo-month they sorted into,
  their exclusion from monthly figures, the block on turning one into a
  recurring expense, the extra CSV column. Projects do the job better: they
  hold the same total and can be broken into what it was actually made of.

### Changed
- **A yearly expense you already had becomes an ordinary one, dated 1 January
  of its year.** Nothing is deleted. The month is invented — a lump never had
  one — but a dated expense is a real row and a bare `"2025"` date is not: every
  month lookup would read it as NaN. Its amount, category, note and project are
  untouched, and it can now do things a lump couldn't, like seed a recurring
  expense.
- Finance CSV import puts a purchase recorded against a year rather than a
  month on 1 January too, instead of making a kind of entry that no longer
  exists. The export drops its Yearly column.

## [0.149.2] - 2026-09-14

### Fixed
- **The floating + covered the bottom of every view on a phone.** Content was
  padded to clear the tab bar but not the button floating 12px above it, so
  scrolled all the way down the last card sat underneath it — hiding an amount
  in Top expenses, an achievement in Year in Review, the last row of any list.
  Most obvious in Summary and Stats, where the final card is tall and its
  right edge carries a number, but it affected the Timeline, Backlog, Notes
  and To-do as well.
- The bottom-most panel also ended flush against the tab bar, with a single
  pixel to spare. It now has room.

## [0.149.1] - 2026-09-14

### Changed
- **The project filter is two chips, not one per project.** A chip per project
  grew the row with every trip you ever took, and narrowing to one particular
  project is already answered better elsewhere — its own edit form lists its
  expenses, and Summary totals it. What the Ledger wants to ask is "trip
  spending or ordinary spending", which is two chips that never grow.

### Fixed
- "₪0.00 excluding projects" no longer appears under months made up entirely
  of project spending. That line is a contrast against ordinary spending, so a
  month with none has nothing to contrast — most obvious when filtering to
  Project, where every month said it at once.

## [0.149.0] - 2026-09-13

### Added
- **Editing a project lists everything in it** — date, category, what you
  paid, what it came to — with a running total above. Tapping a row opens that
  expense (or, for a recurring occurrence, the template behind it).
- **Filter by project.** A second chip row in the Ledger, beside the
  categories, with a "No project" chip so ordinary spending can be isolated
  too. It appears only where projects exist.
- **A recurring expense can belong to a project.** Every occurrence it
  generates inherits it, so a subscription groups into the project's pill,
  counts in its total, and shows in its expense list.
- **Top expenses names the project** an expense belonged to, under its bar.
  The biggest expenses of a year are usually the trip ones.

### Changed
- **A project no longer has its own currency or rate.** It had one only so new
  expenses could inherit it, which meant keeping two answers in step; the
  currency now comes from the expenses already in the project, most recent
  first. A project is a name and a colour.
- **Settling up is recorded per expense, not per project.** A trip through
  Switzerland and Italy is two currencies, and converting the francs says
  nothing about the euros — so Convert offers a currency picker when a project
  has more than one, and only what it converts loses its `~`.

### Note
- Projects that already carried a currency, rate or settlement flag keep them
  in the saved data, untouched and unread.

## [0.148.1] - 2026-09-13

### Fixed
- A project's line in a month's breakdown still stood out from the category
  lines beside it. 0.147.0 took the bold off but left the name a brighter
  grey, which reads as emphasis just the same. The line is now identical to a
  category's — the coloured dot is the only difference.

## [0.148.0] - 2026-09-13

### Removed
- **Projects no longer have a start and end date.** They earned their place on
  one job — offering the right project for an expense dated inside the range —
  and that job stopped happening when a new expense started defaulting to no
  project in 0.147.0: the offer only fired if you actually *changed* the date
  field, so during a trip, when today's date is already right, it never fired
  at all. What was left was two date fields to fill in for a label in Summary.
  A project is now a name, a colour, and optionally a currency and rate.
- A project with no expenses no longer appears in Summary. It was only there
  to show dated-but-unspent trips.

### Fixed
- Currencies whose symbol is their own code no longer read "CHF · CHF".

### Note
- Existing projects keep whatever dates they have in the saved data, untouched
  and unread, rather than being stripped on load.

## [0.147.0] - 2026-09-13

### Added
- **Turn a yearly lump into a project.** Open an existing yearly expense and
  there's a "Make project" button: it creates a project named after the entry,
  spanning that year, and adopts the entry as its first expense. The total you
  already had is preserved on day one, and you break it into real expenses at
  your own pace, deleting the lump when there's nothing left in it.

### Changed
- **You can't create a new yearly expense any more.** Projects do the same job
  better — they hold the same total and can be broken into what it was
  actually made of. Existing yearly entries still open, edit and save exactly
  as before; only the way to make a new one is gone, along with the Yearly
  bucket's "+".
- **You're no longer asked for a rate the project already knows.** Pick a
  project that's set to a currency and its rate is simply used, named in the
  line under the amount ("at 4.1 ILS per EUR (from Right now)"). The rate box
  only appears for a foreign currency nothing else supplies a rate for.
- Amount and Currency now sit on one line, stacking on a narrow phone.
- A new expense starts on no project. Picking a date inside a project's range
  still offers it; opening the form on today's date and finding a trip already
  filled in was too eager.
- Projects in the month breakdown are no longer bold.

### Fixed
- A stacked Amount/Currency pair grew a 136px-tall currency field on screens
  under 360px: flex-basis follows the main axis, so the width set for the row
  layout became a height in the column one.

## [0.146.0] - 2026-09-13

### Added
- **Spend in another currency.** Any expense can be entered in the currency
  you actually paid in, and the row shows both — "CHF 158.97  ₪619.98" — with
  the home figure in the amount column so the column still lines up and still
  adds up.
  - A project can be set to a currency and a rough rate. Expenses you add to
    it inherit both, so once you've said "Switzerland is in CHF" you stop
    thinking about it. Picking a date inside the project's range brings the
    currency along with the project.
  - Until you settle up, those figures are marked provisional with a `~` —
    on the row, on the project's breakdown line and on the month total. The
    ledger always has a number; it just doesn't pretend the number is final.
  - **Convert** restamps a whole project at once. Give it a rate, or give it
    what the trip actually came to on your statement and it works the rate out
    — which is usually the better answer, since your bank's spread and fees
    are in that figure and in no published rate.
  - What you paid is never overwritten. Convert changes the rate and the home
    amount; the original stays exactly as entered, so a wrong rate is always
    fixable.
  - Twenty-three currencies, with JPY, KRW and HUF correctly showing no
    decimals.
- Finance CSV export now carries Project, Currency, Paid and Rate columns.
  Amount stays the home figure, so the column still sums in a spreadsheet.

## [0.145.0] - 2026-09-13

### Added
- **Projects: group a burst of one-off spending and total it on its own.** A
  holiday, a renovation, a wedding — anything you used to log as a single lump
  ("Switzerland — ₪10,000") can now be the individual expenses it was made of,
  each keeping its own category, all adding up to the figure you had before.
  - Consecutive expenses on the same project are wrapped in one tinted pill
    with the project named once over the block. A non-project expense landing
    in the middle (a subscription that hit while you were away) splits it in
    two, because the ledger sorts by date and reordering a month to make the
    pills look tidy would be lying about when things happened.
  - A project can carry a date range, and then an expense dated inside it
    offers that project for you — preselected in the dropdown, visibly, never
    applied silently. Change the date and it re-offers; change the project
    yourself and it leaves your choice alone.
  - The month card counts project spending in its total and gives it its own
    breakdown line, so the lines still add up, with the ordinary spending
    shown underneath as "₪225.00 excluding projects".
  - Summary's monthly average, trend and "biggest month" leave projects out,
    exactly as they already leave out yearly entries — a holiday isn't part
    of the shape of a normal month. A new Projects card lists each one's full
    total with its dates.
  - Deleting a project un-groups its expenses. They stay exactly where they
    are, in their months, with their categories.

## [0.144.0] - 2026-09-12

### Changed
- **Next releases and Discover now use the same jump row Entries has.** The
  ◀ ▶ bar above the tabs pages between sections — release months in Next
  releases, one card per source in Discover — exactly as it already did for
  the backlog's categories. It replaces the pill switcher 0.143.0 shipped,
  which hid every section but one; all sections are back on a single scroll,
  and the bar just moves you between them.
- Discover fetches every source it shows again, undoing the other half of
  0.143.0: that change only made sense while one card was visible at a time.

## [0.143.0] - 2026-09-12

### Added
- ~~**Discover and Next releases each get a secondary navbar.**~~ Shipped as
  a row of pills showing one section at a time; replaced in 0.144.0 by the
  jump row Entries already had, which was what was wanted. See that entry.
- **Swipe between Settings tabs.** The same left/right gesture the main views
  use, on a phone. The ends don't wrap, a vertical drag down a long panel
  isn't mistaken for a tab change, and the tab strip scrolls to keep the
  active tab visible.
- **Month summaries are now a setting, and the Timeline has one too.** The
  Ledger's per-category breakdown can be turned off (Appearance → Month
  summaries), leaving just the month total. The Timeline gets the same
  breakdown with counts instead of amounts — off by default, since a list of
  five things you finished in March mostly doesn't need one. Neither appears
  on a month with only one category in it.

### Changed
- ~~Discover now fetches only the source you're looking at.~~ Reverted in
  0.144.0 along with the pill switcher that made it make sense.

### Fixed
- A year with one entry in it said "1 entries".

## [0.142.0] - 2026-09-12

### Added
- **Bulk select in Notes.** Long-press a note to start selecting, the same
  gesture the timeline and backlog already use, then tap to add more or drag
  across the boxes to sweep a run of them. A month's header selects that whole
  month. Delete is the only bulk action — a note has no category to be moved
  into and no media to sync — and a selected note is tinted rather than only
  ticked, since a note card is a lot bigger than a timeline row.
- **Make a note into a timeline entry.** Open a note and there is now a "Make
  entry" button: the first line becomes the entry's title, anything after it
  becomes the entry's notes, and the month is the one the note was written in.
  The note itself stays where it is — it is stamped with a moment and the entry
  is filed under a month, so they aren't the same record. Delete the note by
  hand if you wanted it moved rather than copied.

### Changed
- Switching between a view's modes now clears a bulk selection, the way
  switching tabs already did. Without it, selecting notes and then flipping to
  To-do left selection mode on with nothing on screen that could turn it off.

## [0.141.0] - 2026-09-11

### Fixed
- **Finance no longer lets you create two categories with the same name in
  different case.** Adding "games" when "Games" already existed was allowed —
  the journal and the to-do list have always refused it. This mattered more
  than a tidiness complaint: Finance builds a category's id by lowercasing
  its name, so the two ended up sharing one id, which is exactly what sync
  uses to tell categories apart. Renaming a category onto a case-variant of
  another is refused now too.

## [0.140.0] - 2026-09-11

### Fixed
- **Categories sync properly between two devices.** All three category lists —
  the journal's, the to-do list's and Finance's — travel with your data, but
  most of them carried no "last changed" stamp, so two devices that each added
  or renamed a category had nothing to decide between them. Every category now
  gets one, including the ones already in your file.

## [0.139.1] - 2026-09-11

### Changed
- Notes only: what the category-modal refactor would actually cost is written
  down in TODO.md, along with a latent sync inconsistency found while sizing
  it — new finance categories carry no `updatedAt`, and nothing sanitizes that
  collection.

## [0.139.0] - 2026-09-11

### Added
- **A deleted row fades out instead of blinking away.** It's lifted out of the
  flow first, so the list closes up straight away and the row fades over the
  space rather than holding it open. Filtering a long list down still happens
  at once — past a handful, departures stop being feedback and become a wave.

### Changed
- **The bulk action bar updates in place.** The count ticks as you select
  without the Move-to-category picker closing under you mid-choice.

## [0.138.0] - 2026-09-11

### Added
- **A "No category" chip on the To-do list.** Everything without a category
  shares the general panel, and that panel isn't in the category list — so it
  was the one group you couldn't narrow to. It leads the chip row now, with a
  hollow dot and no ✎, since it isn't a category.
- **A + on the current month's card in Notes**, as a shortcut to writing one.
  Only the current month gets it: a note stamps itself with the moment it's
  written, so a + on March that produced a September note would read as a bug.
- **Early Access can be set by hand**, in the backlog item's Advanced foldout
  beside the release date. It was previously only ever set by a Steam sync, so
  a GOG or itch game in Early Access had no way to say so, and Steam couldn't
  be corrected when it was wrong. It rides with the release pin, so a sync
  leaves it alone once ticked.

## [0.137.0] - 2026-09-11

### Fixed
- **The category chips now narrow Discover.** Narrowing to Games used to
  leave the book and anime cards sitting beside it — Discover was the one
  Backlog surface where the chip row above it did nothing. Narrowing to a
  category whose source publishes no popularity list now says so, and points
  at the chips, rather than showing the "you haven't set a source up" message.

### Changed
- **Discover refreshes in place instead of flashing.** Hitting ↻, or
  switching between Popular now and Coming soon, refills the cards rather
  than replacing the grid. Last of the views onto `reconcile()`.

## [0.136.2] - 2026-09-11

### Changed
- Notes only: the load-time measurements behind 0.136.1 are written down in
  TODO.md and NOTES.md, including what is *not* worth optimising next and the
  numbers to beat if it ever is.

## [0.136.1] - 2026-09-11

### Fixed
- **The bottom bar stops stuttering on a big log.** Switching tabs with ~600
  entries dropped frames badly — a worst frame of 300ms — because the tab
  underline was trying to animate while the main thread laid out every row in
  the document. Measured after the fix: no dropped frames on any tab switch.
- **Timeline and Backlog react faster.** A month card or backlog section that
  isn't on screen no longer takes part in layout, so the measurements the app
  makes on every render cost the visible cards rather than the whole list.
  Toggling a category chip over 600 entries went from ~500ms of work to ~100ms.
- **Movement is only measured when something actually moved.** Filtering and
  searching rearrange nothing, and were paying to measure every row anyway.

## [0.136.0] - 2026-09-10

### Added
- **Lists move instead of jumping.** Tick a to-do and its row travels down
  past the done rule; star a backlog item and it slides up across the dashed
  band; reorder a month and the rows that changed places are the ones you see
  move. Everything before this release was the groundwork that makes it
  possible — the row being animated has to be the same row afterwards.
- **Rows fade in when they arrive.** Adding a to-do, an entry, an expense or a
  backlog item settles it into the list instead of snapping it in.
- All of it honours **Reduce motion**: with that on, nothing animates.

### Changed
- **The filter chips keep their place while you type.** The year and category
  rows were rebuilt from scratch on every keystroke in the search box; they
  now update in place.

## [0.135.0] - 2026-09-10

### Changed
- **The Ledger updates in place instead of redrawing.** Editing an expense
  leaves every other row where it was, and a month's total now counts up to
  its new figure instead of being cut off by the rebuild. Last of the list
  views onto `reconcile()`.

### Fixed
- **Clicking an expense you'd just edited could reopen the version from
  before the edit** — the same stale-handler bug fixed for notes, entries and
  backlog items in the three releases before this.

## [0.134.0] - 2026-09-10

### Changed
- **The Backlog updates in place instead of redrawing** — Entries and Next
  releases both. Star something and its row *moves* up across the dashed
  rule into the starred band; drop it and it moves down. Same row, travelling,
  where before the list was rebuilt around it.

### Fixed
- **Clicking a backlog item you'd just edited could reopen the version from
  before the edit** — the third and last place this bug lived, after notes
  (0.132.0) and timeline entries (0.133.0).

## [0.133.0] - 2026-09-10

### Changed
- **The Timeline updates in place instead of redrawing.** Editing an entry,
  flipping the month order, or entering bulk mode now moves the rows that
  actually changed and leaves the rest alone. Third view onto `reconcile()`,
  after To-do and Notes.

### Fixed
- **Clicking an entry you'd just edited could reopen the version from before
  the edit** — the same stale-handler bug fixed for notes in 0.132.0, which
  the Timeline had too.

## [0.132.0] - 2026-09-10

### Changed
- **Notes updates in place instead of redrawing.** Editing a note now leaves
  every other card exactly where it was — same nodes, same scroll position —
  rather than rebuilding the whole feed around it. The second view onto
  `reconcile()`, after To-do.

### Fixed
- **Clicking a note you'd just edited could reopen the version from before
  the edit.** The card's click handler was bound to the note as it looked
  when the card was built; it now looks the note up when you click it.

## [0.131.0] - 2026-09-10

### Changed
- **Groundwork: a section can now keep its node across a render.** Nothing
  looks or behaves differently — this is the shared plumbing the Timeline,
  Notes, Backlog and Ledger each need before they can update in place the way
  To-do already does. Views convert one at a time from here.

## [0.130.0] - 2026-09-10

### Changed
- **The To-do list updates in place instead of redrawing.** Tick something
  and its row *moves* down past the done separator — it's the same row,
  travelling — where before the list was thrown away and rebuilt, so the row
  you ticked stopped existing and an unrelated one appeared below the rule.
  Nothing is animated yet; this is what makes animating it possible at all.
  The first view onto `reconcile()`; the rest follow one at a time.

### Added
- **What you had half-typed in the To-do box survives.** A render arriving
  while you type — a sync landing from your phone, say — used to wipe the
  compose box mid-sentence. It keeps your text now, and the category picker
  beside it still keeps up with the category list.

### Fixed
- **The category dot on a row can no longer be caught mid-choice.** An open
  picker, or any field you're actually typing in, is left alone by a render
  instead of being rebuilt underneath you.

## [0.129.0] - 2026-09-10

### Added
- **Keyed reconciliation (`src/reconcile.js`)** — the groundwork for making
  the app animate. Nothing on screen changes yet: this release adds the
  machinery and wires it to nothing.

  Every view renders today by throwing its DOM away and building it again.
  That is why nothing in the app can animate — a ticked to-do can't slide
  down to the completed group, because the row that was ticked no longer
  exists once the list redraws. `reconcile()` updates a container's children
  in place instead, keeping the node that already belongs to each item, so
  there is something left to animate.

  Split so the deciding half is testable: `diffKeys()` is pure — two lists of
  keys in, a list of keep / move / insert / remove operations out — and
  `test/reconcile.test.js` covers it under the same zero-dependency Node
  harness as everything else here. Views convert one at a time in the
  releases that follow, starting with To-do.

## [0.128.2] - 2026-09-09

### Added
- **A Categories row above the To-do list**, the same chip row every other
  mode has: tap to narrow to a category, ✎ to rename or recolour one, **+**
  to add one. Renaming carries every to-do that used it; deleting one leaves
  its to-dos in the general panel rather than taking them with it.

### Changed
- **To-do categories are their own list**, not the journal's. A checklist's
  categories are things like Errands and Work, which have nothing to say
  about what you watched or read. Create one from either picker with **+ New
  category…**. Any to-do that named a journal category in 0.128.1 keeps
  working — the name becomes a to-do category of its own on first load.

### Added
- **Reordering animates.** The row you're dragging snaps to its new slot —
  it's the one under your finger — and whatever it displaced slides into the
  space it left.

### Fixed
- **Setting a category on a to-do you already made now works on the first
  click.** The dot turned into a dropdown but didn't open it — focusing a
  `<select>` doesn't — so it read as doing nothing until you clicked a second
  time. It opens now. The dot for a to-do with no category is a hollow ring
  rather than a dashed speck, so there's something visible to aim at, and a
  press on it can no longer be swallowed by the reorder long-press.

## [0.128.1] - 2026-09-09

### Added
- **To-dos can have a category.** Give one a category and it gets a panel of
  its own, using the same categories the rest of the app already has. There's
  a picker beside the compose box, which remembers what you last used, and a
  dot on every row that opens the same picker to move it.
- **Icons on the mode buttons**, in the press-and-hold fan and the hover
  menu alike. A tab's first mode carries the tab's own icon.

### Changed
- **Each panel keeps its own completed to-dos at the bottom**, under a rule,
  instead of everything finished being swept into one Done panel. Clear is
  per panel too — a single button that emptied every panel's tail would be
  reaching past the list you were looking at.

### Fixed
- **Long-pressing a to-do to reorder now works.** It never could: the press
  handler skipped `.todo-text`, `.todo-check` and `.todo-del`, and a row is
  made of exactly those three, so every press landed on an exemption. Only
  the checkbox and the ✕ opt out now, and a row no longer starts a text
  selection under a held finger — selecting the words is what tapping into
  the inline editor is for.

## [0.128.0] - 2026-09-08

### Changed
- **🎡 Spin is the wheel of your own typed options again** — the thing that
  used to live in the + menu, now in the Backlog bar beside Pick random. It
  doesn't read the backlog, so it's offered whether or not anything is
  eligible; Pick random is still the one that draws from your list, and the
  pick card's own Spin still spins the pick pool.
- **The wheel looks like part of the app now.** It was drawing filled wedges
  out of the category ramp — a palette meant for 10px dots beside a name,
  which as a wheel came out looking like a fairground prize wheel. Custom
  wheels get their own family of muted colours at one lightness, so nothing
  shouts and white type is readable on every slice. It's a ring rather than a
  pie, with the hub sitting in the hole instead of on the point where every
  wedge meets, a rim, a shadow, an accent pointer that overlaps the rim, and
  the result in a panel of its own. Backlog spins keep their category
  colours, which mean something there.
- **The Backlog's first mode is `entries` internally too**, not just in the
  label. A device that stored the old `category` is migrated.

## [0.127.2] - 2026-09-08

### Changed
- **The Backlog's first mode is called Entries**, not By category — it's what
  every other tab calls its list, and it still groups by category. Only the
  label changed; the stored value is untouched.

### Removed
- **The divider between Backlog and Ledger.** With the Journal / Finance
  headers already gone on desktop, the phone's thin line was the last of a
  grouping that had stopped meaning anything — three tabs and one. The tabs
  are evenly spaced now.

## [0.127.1] - 2026-09-08

### Changed
- **Pick random moved to the right-hand end of the Backlog bar**, where
  Discover's Refresh sits, and the bar itself moved below the Years and
  Categories rows. It had drifted to the left when the mode switch that used
  to hold that end moved onto the tab, and the bar only sat above the filters
  because that switch changed which chips showed — pressing it moved it out
  from under the pointer. Nothing left in the bar does that.
- **🎡 Spin is a button beside it now**, and no longer in the + menu. It
  spins a wheel of whatever is eligible for a pick — the same wheel the pick
  card offers, one step earlier. It appears only with two or more eligible
  items; a wheel of one has nothing to decide.

### Removed
- The + menu's **Spin a wheel** — the wheel of options you typed yourself.
  The wheel's custom mode is now unreachable, and any options saved in it
  with it. Say the word if it should have a home somewhere.

## [0.127.0] - 2026-09-08

### Added
- **Shift and a digit goes straight to that tab's second mode** — Shift+2 is
  the Timeline's Stats, Shift+1 To-do, Shift+3 Next releases, Shift+4
  Summary. Keyed on the physical digit rather than the character, since
  Shift+2 is "@" on a US layout.
- **The mode fan now lists the tab's own mode too**, as the option nearest
  your thumb, so the shortest slide gives you what a plain tap would have.

### Changed
- **On a desktop, hovering a tab drops its modes out of it** — the switch
  above the content is gone on both layouts now. The modes belong to the
  tab: held on a phone, hovered on a desktop.
- **The Journal / Finance headers are gone on desktop.** At four tabs, three
  of which are one group, a group of one stopped being a grouping. The thin
  divider between Backlog and the Ledger stays on a phone.

### Fixed
- **The mode fan no longer runs off the right edge, or hides behind the +
  button.** Holding the Ledger tab put half of "Summary" past the screen and
  the rest under the floating +. The fan is clamped inside the viewport now,
  and the bottom bar sits above the + — the fan rises out of it through
  exactly the corner the + floats in, and no z-index on the fan itself could
  lift it out of the bar's stacking context.

## [0.126.1] - 2026-09-08

### Changed
- **The year and category chips hold still during a mode change** in
  Timeline, Backlog and the Ledger. Each of those filters both of its modes
  by the same chips, so sliding them sideways was movement that said
  nothing — they're chrome above the content now, and only the content
  moves. Notes keeps them inside the slide, since its years come from the
  notes themselves and To-do has no chips at all. A swipe that starts on the
  chips still drags the view.

## [0.126.0] - 2026-09-08

### Changed
- **Five tabs became four, and every tab now has modes.** Left to right:
  **Notes** (Notes / To-do), **Timeline** (Entries / Stats), **Backlog** (By
  category / Next releases / Discover), **Ledger** (Entries / Summary). Each
  tab pairs a list with another reading of the same thing, so swiping across
  the page or holding the tab moves between them.
- **Stats is the Timeline's second mode and Summary is the Ledger's.** They
  were already sharing the filtered entries, the year and category chips and
  the empty states with the lists they aggregate — the tab button was the
  only thing making them separate. Filtering to 2024/Games and flicking to
  the stats for exactly that is now one gesture.
- **Notes and To-do moved out of the Timeline into their own tab.** They're
  separate collections that carry no category, so Timeline's filter bar
  appeared and disappeared as you swiped its modes. Each tab's chrome now
  holds still across its own modes.
- The dots and the press-and-hold fan work on every tab now, rather than on
  two out of five.
- Number keys are **1** Notes, **2** Timeline, **3** Backlog, **4** Ledger.

### Fixed
- A device that closed on the old Stats or Summary tab, or on the Timeline in
  Notes or To-do, reopens on the same screen rather than falling back — those
  saved values are migrated to their new (tab, mode) pair. A stored view that
  no longer exists is now dropped rather than trusted; it used to reach
  `state.view` unchecked, which would have rendered nothing at all.

## [0.125.2] - 2026-09-08

### Changed
- **Leaving a tab puts it back in its own mode**, so the dots under an
  inactive tab always predict what tapping it does. Before this, leaving
  Backlog in Next releases left its dots saying Next releases while a tap on
  it landed you in By category — the dots described where the tab was, and
  the tap didn't take you there. The trade is that an inactive tab now only
  tells you how many modes it has, not which one you left it in; that half
  was the half that lied. Picking a mode off another tab's fan still
  overrides, since that sets the mode of the view it's switching into.

## [0.125.1] - 2026-09-08

### Changed
- **Tapping the tab you're on when you're already at the top now steps to
  its next mode** instead of doing nothing. Scrolled down it still takes you
  back to the top, so nothing was traded away — that tap only had a job when
  there was somewhere to scroll. It wraps, unlike a swipe: a swipe has a
  direction and the ends are the ends, but a tap doesn't, and stopping at
  the last mode would make it go dead exactly where you'd tap again.
- **Backing out of a mode fan on the tab you're already on now does
  nothing**, rather than resetting to that tab's own mode. Deciding not to
  pick is a decision not to move. Backing out onto a tab you weren't on
  still takes you there, as before.

## [0.125.0] - 2026-09-08

### Added
- **A tab with modes now shows them under its label** — one dot per mode,
  the one you're in drawn as a pill. Both halves of what the fan hid: that a
  tab has other modes at all, and which one it's parked in. Visible on
  inactive tabs too, in their own grey, so Backlog can say it's sitting in
  Discover without you going there. Phone only; a desktop has the switch
  above the content.

### Changed
- **Letting go of a mode fan without landing on an option now does what
  tapping the tab does** — takes you to that view in its own mode — instead
  of nothing. It stops short of a tap's scroll-to-top, which isn't somewhere
  an abandoned gesture should dump you.

## [0.124.1] - 2026-09-08

### Fixed
- **Picking a mode off a tab you aren't on now takes you there.** Long-press
  Backlog from inside Timeline, choose Discover, and the mode was set but
  the screen stayed on Timeline. The fan now remembers whose tab it came out
  of and switches to that view.
- **The next tab tap after a fan pick no longer does nothing.** Releasing on
  a fan item is a release somewhere other than the tab, so no click is
  synthesised — the flag that swallows that click stayed latched and ate the
  following genuine tap instead. It's cleared on the next press.

## [0.124.0] - 2026-09-08

### Changed
- **On a phone the mode switch is gone from the page.** Press and hold a tab
  in the bottom bar instead: its other modes rise above it, you slide up and
  let go on the one you want, and a light shadow lifts them off the page. A
  plain tap on the tab is that tab's own mode — Timeline's Entries, the
  Backlog's By category — so the common case is still one tap. Swiping
  across the page still moves between modes, and a desktop keeps the switch
  above the content. It buys back a row of the screen where there is least
  of it, and puts the control where your thumb already is.
- The Backlog's mobile mode bar now carries only the Pick-random button,
  since the switch beside it moved into the fan.

## [0.123.2] - 2026-09-07

### Fixed
- **The bottom bar no longer shifts and sits slightly off-screen during a
  mode slide.** Sliding the content sideways pushed it past the right edge,
  which made the page itself wider than the screen; the page became
  horizontally scrollable, the layout viewport grew with it, and the fixed
  bottom bar — sized to that viewport — grew and moved too. It's clipped
  now, so the slide can't widen the page. Affects Backlog as much as
  Timeline, and both swiping and the buttons.

## [0.123.1] - 2026-09-07

### Fixed
- **Switching mode now starts you at the top**, instead of dropping you
  somewhere arbitrary partway down. A mode change was being treated as an
  ordinary re-render, so it restored the scroll offset you were at — an
  offset that means nothing in the new mode. The browser then clamped it to
  whatever the new page could hold, which landed differently every time
  depending on how tall the two modes happened to be, and the content
  appeared to lurch under the bars. An in-place re-render — a filter, an
  edit, the month-order toggle — still keeps your place exactly as before.

## [0.123.0] - 2026-09-07

### Changed
- **The Years and Categories rows are part of the content now.** They belong
  to whatever is on screen — which of them even appears depends on the mode
  — so they slide, drag and scroll with it instead of sitting still while it
  moves underneath them. In To-do, where neither applies, the whole row goes
  rather than leaving a rule under nothing. The mode switch above stays put,
  as before; it's the one thing that shouldn't move.

## [0.122.1] - 2026-09-07

### Fixed
- **A month on the Timeline now lists what you added last at the top**, the
  same way the Ledger does — an entry is dated only to a month, so when you
  logged it is the only ordering signal there is, and the one you just added
  should be where you're looking. It had no defined order at all before:
  within a session new entries went to the end, but a sync rebuilds each
  collection from a set of ids, which reshuffled a month arbitrarily.
  Entries imported from the original sheet, which carry no added date, sort
  last and keep their relative order.

## [0.122.0] - 2026-09-07

### Added
- **Long-press a to-do and the list becomes draggable**, so the order stops
  being "whenever I happened to think of it". Drag by the grip, and the list
  rearranges under your finger rather than once you let go; **Done** puts it
  back to normal. The order is saved and syncs to your other devices.
- Not on the Done panel: that one is a record of when you finished things,
  and rearranging it would be rearranging the past. While reordering, the
  checkbox and ✕ are replaced by a grip — a drag that ticks something off or
  deletes it on the way past is the one thing this must not do.

## [0.121.0] - 2026-09-07

### Changed
- **The mode switch moved above the Years and Categories rows.** Those rows
  are a consequence of the mode — categories and years hide themselves in
  Notes and To-do — so a switch sitting below them jumped about 100px up
  the screen every time you pressed it, out from under your finger, in the
  same instant the new content arrived. It's now stationary and only what
  it controls moves.
- **A swipe drags the page with your finger** instead of waiting for you to
  let go. The content tracks the gesture as you move, dims as it goes, and
  letting go finishes the travel it had already started — the new mode
  arriving from where the old one left the screen. A swipe that doesn't go
  far enough springs back, and at the last mode the page gives a little and
  stops rather than sliding towards nothing.

## [0.120.2] - 2026-09-07

### Changed
- **Switching mode now animates**, the same way switching tabs does. The
  content slides in from the side it came from — forward if you moved right
  through the modes, back if you moved left — so a swipe and a tap on the
  switch produce the same motion, on the axis the gesture actually moved
  along. The switch itself stays put rather than sliding out from under
  your finger. Same duration and easing as the view fade, and nothing moves
  at all if your device asks for reduced motion.

## [0.120.1] - 2026-09-07

### Changed
- **The box you write a to-do in is shaped like the panels under it** — same
  card, same border, same corners — so the three read as one stack instead
  of a form field parked above a list. The card is the input: the field
  inside it is borderless, the whole box lights up when you're typing, and
  it's a far bigger target than a text field on a phone. A **+** marks it
  without spending a line on a label, and Add stays dimmed until there's
  something to add rather than inviting a press that does nothing.

## [0.120.0] - 2026-09-07

### Added
- **To-do** — Timeline's third mode. A box at the top you type into, Enter
  to add, and two panels: **To do** and **Done**. Tick something and it
  moves across on its own; untick it and it comes back. Click the text to
  fix it in place, ✕ to delete it, and **Clear** on the Done panel to sweep
  the finished ones out when looking at them stops being satisfying.
- **Swipe between modes.** On a phone, swiping across the page moves
  between the modes of whichever tab has them — Timeline's
  Entries / Notes / To-do and the Backlog's three. Vertical scrolling is
  untouched: a gesture has to prove it's going sideways before it counts,
  and one that starts vertical is left alone entirely.

### Changed
- The Years row hides itself when there's nothing to filter by, instead of
  sitting there as a label with no chips under it.

## [0.119.0] - 2026-09-07

### Added
- **Notes** — a running feed of things you write down as you notice them,
  as Timeline's second mode (the switch sits above the feed, next to
  Entries). A note is text and nothing else: no title, no category, no
  rating, because the point is that writing one costs nothing. The date and
  time are kept automatically, you can edit a note later, and an edited one
  says so — and only when you actually changed the text, so reopening one to
  read it doesn't relabel it.
- Notes sync, merge and undelete like everything else in the app: two
  devices editing different notes both keep their edits, and one deleted by
  mistake comes back from Settings → Data → Recently deleted.
- The shared search reaches note text, and while you're on another tab the
  Timeline badge counts note matches too. The year chips follow the mode;
  the category chips hide in Notes, where they'd do nothing.
- Write one from the **+** menu ("Write a note"), or from the empty state.
  Ctrl/Cmd+Enter saves from inside the box.

## [0.118.0] - 2026-09-06

### Added
- **"New version ready" now says so, with a Reload button.** The app serves
  its own files from cache first, which is what makes a repeat launch
  instant — and also what meant a new build arrived on some later launch
  nobody could predict. A phone that never gets swiped out of the app
  switcher could sit on months-old code. Now the moment a new build has
  finished downloading in the background, a bar says so and one tap picks
  it up. Nothing reloads on its own: an unsaved entry is worth more than
  getting the new version thirty seconds sooner.
- **Discover marks games that are in Early Access**, so you can see it
  before you add one rather than after. Discover reads RAWG, which has no
  field for it, so each title costs a Steam lookup — it runs once per game
  and is remembered for a week, and only for a games category whose source
  resolves Steam App IDs anyway (RAWG + Steam + GG.deals) with your proxy
  set. A game with no Steam page is simply not in Early Access.

## [0.117.2] - 2026-09-06

### Fixed
- **An announced show with only a first-episode date now reads the same
  everywhere.** It had no release date of its own, so the list sorted it
  into the ready band while the category count called it unreleased and the
  random pick refused to draw it — three answers for one row. There's one
  classifier now, and the band, the count and the pick all read it, so that
  kind of disagreement can't come back. The show sits in the unreleased
  band, which is the honest answer: you can't start it yet.

## [0.117.1] - 2026-09-06

### Changed
- Internal only, no visible change: the Steam store response is parsed in
  one place instead of two (the second copy was why the Early Access marker
  nearly shipped missing from wishlist imports), sync.js's per-item
  decisions are now ordinary functions with tests behind them (16 of them,
  where it had none), and the two Backlog display settings that had been
  carrying their own defaults now declare them with the other nine.

## [0.117.0] - 2026-09-06

### Added
- **Your data now remembers the newest version of LifeLog that has written
  it**, and a device running behind that says so — in the storage line under
  the logo, and once as a message when it first notices. That's the thing
  that would have caught the Early Access flags going missing on the phone
  at the moment it happened, rather than days later.
- It is a **warning and nothing else**. The device still loads, still
  merges, still saves, exactly as before — being behind isn't destructive
  any more (0.116.0 made every sanitizer carry unknown fields through), it
  just means that device can't show or edit whatever the newer one added.
  Nothing is refused and no merge is skipped.
- The recorded version is a high-water mark rather than whoever saved last,
  so a device that's behind can't quietly lower it and stop warning itself.

## [0.116.0] - 2026-09-06

### Fixed
- **A device on an old build no longer wipes fields it doesn't know about.**
  Every sanitizer was a whitelist: it kept the fields that build recognised
  and quietly dropped the rest. So a phone still serving a cached older
  version deleted anything newer — Early Access flags, in this case — and
  because a sync merge compares content rather than timestamps, that
  deletion then won on every other device too. One stale device could strip
  a new field off the whole backlog. Unknown fields now ride through
  untouched, so this can't happen again to the next field added. It can't
  retroactively help a device still on an older build, so let each device
  reach this version at least once.

### Changed
- **Dropped items get their own aside in a category's count** —
  <em>3 (+2 EA, +1 unreleased, +1 dropped)</em>. The asides are now exactly
  the blocks the list sorts into, in the same order and by the same tests,
  so the header and the rows under it can't disagree. Something dropped
  *and* unreleased counts once, under dropped.
- A category header now wraps its count onto a second line when there isn't
  room for both, instead of squeezing the category name down to an ellipsis
  — three asides beside a name didn't fit on a phone.

## [0.115.2] - 2026-09-05

### Changed
- **A category's count sets Early Access aside too** — <em>3 (+2 EA, +1
  unreleased)</em> rather than folding the unfinished games in with the
  ones you could sit down and finish tonight. It's counted off the
  startable half, since you can play an Early Access game today; a game
  whose Early Access launch is itself still ahead stays counted as
  unreleased, not both. Settings → Backlog counts still turns the whole
  split off.

## [0.115.1] - 2026-09-05

### Changed
- **Early Access games sort into their own block**, between the finished
  games and the ones that haven't come out — which is where they actually
  sit. You can start one today, so it doesn't belong down with things that
  don't exist yet; it also isn't the game it's going to be, so it shouldn't
  sit among the ones you could just play. A starred Early Access game stays
  in the starred block, same as a starred unreleased one always has.

## [0.115.0] - 2026-09-05

### Added
- **Games in Early Access are marked as such.** Steam files Early Access as
  a genre rather than a flag, and a game in it is "released" as far as
  every date field is concerned — so an unfinished game read exactly like a
  finished one. Anything Steam knows (a wishlist import, a manually entered
  App ID, or a RAWG/SteamGridDB match that resolved to a Steam page) now
  carries an Early Access mark on its backlog row, in the edit modal and on
  a random pick.
- **The mark clears itself when a game ships 1.0.** Steam drops the marker
  the day a game leaves Early Access, so "🔭 Re-check upcoming release
  dates" now includes your Early Access games in what it re-asks — they
  aren't waiting on a date, but they are waiting on 1.0. They stay out of
  the Next Releases list, which has no date to sort them by.

### Changed
- The CORS proxy now asks Steam for `genres` alongside the basic app
  details. **Re-deploy `proxy/worker.js` for the Early Access mark to
  appear** — until then nothing breaks, Steam just never says either way.

## [0.114.2] - 2026-09-05

### Fixed
- **Discover recognises a title you already have when it's spelled a little
  differently.** The check compared titles exactly, so "Mushoku Tensei -
  Season 3" in your timeline didn't match "Mushoku Tensei Season 3" in the
  list, and an "S4" of your own didn't match a "Season 4" of theirs. Case,
  accents, punctuation, spacing and `&` vs "and" are now all folded away
  before comparing, and the two ways of writing a season number are treated
  as one.
- **A season you own no longer hides a season you don't.** The season number
  is deliberately kept in the comparison rather than stripped out: having
  watched a first season should never take a fourth off the list. Six tests
  pin that down.

## [0.114.1] - 2026-09-05

### Changed
- **Books, audiobooks and music no longer get an empty Discover card.**
  Open Library, Google Books and MusicBrainz publish no popularity list and
  never will, so saying so on every visit was just a dead tile in the grid.
  A card is now only drawn where there's either something in it or something
  you could do — a SteamGridDB category still says a RAWG key would fill it
  in, because that one names the fix.

## [0.114.0] - 2026-09-05

### Added
- **"Hide what I have" in Discover.** Leaves out anything already in your
  backlog or already logged, so the list is only things you haven't got. It
  says how many it dropped rather than just showing you a shorter list, and
  it sticks between sessions (this device only).

### Fixed
- **Games were missing from Discover entirely.** A category set to
  SteamGridDB or to a manual Steam App ID got no card at all, because
  neither publishes a popularity list — and nothing said so. RAWG stands in
  for them now when you have a RAWG key: it's already the database
  SteamGridDB cross-fills its ratings and genres from, and a game added off
  a stood-in list still resolves to a Steam App ID and still gets its
  GG.deals price, so nothing about the item changes.
- **Every category with a source now gets a card, even when there's nothing
  to show in it.** Open Library says it publishes no such list; a
  SteamGridDB category with no RAWG key says a RAWG key would fill it in.
  Silence was the real bug — there was no way to tell "unsupported" from
  "broken".

## [0.113.0] - 2026-09-05

### Added
- **Discover, a third Backlog mode.** Beside By category and Next releases:
  what's popular right now, and what's coming, for the media sources your
  categories already use. A category set to AniList gets AniList's trending
  list; one set to TMDB gets TMDB's. There's nothing new to configure — it
  reads Settings → Media as it stands.
- **Adding from Discover fills the item in properly.** Tapping a row opens
  the add form already carrying the cover, description, rating, release date
  and genres, resolved through exactly the same path a title you searched
  for by hand takes — including the Steam App ID lookup, if the category is
  set to one of the "+ Steam + GG.deals" sources. Rows for things already in
  your backlog or already logged say so.
- **Two lists per source: Popular now and Coming soon.** RAWG, TMDB, AniList
  and Jikan each publish both. Sources that publish neither — Open Library,
  Google Books, MusicBrainz, SteamGridDB — are left out rather than shown
  empty, and Steam's charts are as CORS-blocked as the rest of its API.

Nothing is fetched until you open the mode, and answers are kept for six
hours on the device, so opening the Backlog doesn't call four APIs. ↻ Refresh
ignores that cache.

## [0.112.1] - 2026-09-05

### Changed
- **A backlog card says TBA where the release year would go.** Something
  you're still waiting on but that has no date announced used to leave that
  slot empty, which read as "nothing is known about this" rather than "the
  date isn't out yet". Items that simply have no release information and
  aren't marked as upcoming still show nothing — that's an unknown, not a
  TBA.

### Fixed
- **A card shows the year even when it only has a full release date.** An
  item carrying a `2027-05-14` but no separate year field showed no date at
  all; it now reads the year off the date, the way Next Releases already
  did.
- **The edit modal's meta line matches the list row.** It was built from the
  form's live fields, which left the release date out entirely, so the same
  item read differently in the list and in its own modal.

## [0.112.0] - 2026-09-05

### Added
- **A category's backlog count sets aside what isn't out yet.** The number
  on a card now reads "12 (+7 unreleased)" rather than a flat 19 — a shelf
  of things you're waiting on isn't the same as a pile you've been putting
  off, and one number counted them as if they were. Categories where
  everything is out, or nothing is, keep the plain number; the split uses
  the same "can't start it yet" test the random pick draws on, so the two
  never disagree. Settings → Appearance → Backlog counts turns it off.

### Fixed
- **The ⚙ no longer wraps to a second row on a phone.** The search box's new
  ✕ made the field wide enough to push it down, since a flex row decides
  what wraps before it decides what shrinks.

## [0.111.0] - 2026-09-05

### Added
- **A Steam App ID can be set on anything now, from Advanced.** The field
  used to appear only for categories whose media source was set to Steam,
  which left everything else with no way to name a Steam app by hand — no
  store link and no GG.deals price for a game a search couldn't map to one.
  It's always there now: still up in the form for a Steam category, where
  the App ID is the item's whole identity, and down in Advanced everywhere
  else, next to the pins that keep your own values safe from it. Both the
  backlog and the timeline entry form.

### Changed
- **Next Releases gives each year its own card.** "Sometime in 2027" and
  "no date announced at all" used to share one card at the end of the list,
  which threw away the difference. Now the month cards are followed by a
  card per year, then a last one for the titles with nothing announced yet.
- **The search box keeps its ✕.** It's ours rather than the browser's own,
  which Chrome only draws while the field has focus — so clearing a search
  you'd clicked away from meant clicking back into it first. It now stays
  for as long as there's something to clear, and it's a bigger target on a
  phone.

### Fixed
- **Adding a backlog item from a title you already have brings its metadata
  with it.** Picking an existing backlog item or a logged entry from the
  suggestion list copied the cover, the media link and the genres and
  stopped there, so the new item arrived with no rating, no release date,
  no length and no description — and, counting as synced, nothing to
  prompt fetching them either. It now copies everything the match knows.

## [0.110.2] - 2026-09-04

### Removed
- **The paragraph explaining "Started month" in the entry form.** The field
  sits under a "Started year" beside it and defaults to "— none —", which
  says the same thing in less space.

## [0.110.1] - 2026-09-04

### Fixed
- **Three stray checkboxes above Notes in the backlog add/edit form.** The
  ★, ✓ and dropped buttons keep their state in hidden checkboxes, and
  0.109.0's custom checkbox gave every one of them a `display` that
  outranked the browser's own rule for hiding them. They're hidden again.

## [0.110.0] - 2026-09-04

### Added
- **"Bought only" in the random pick.** A second switch beside "Favorites
  only" in the pick modal's scope strip, for the evening you'd rather not
  spend anything: it draws only from titles you've already marked bought.
  The two stack, so both on means starred *and* paid for. Like the
  favorites switch it holds its position while the app is open but isn't
  saved, and the wheel spins the same narrowed pool.

## [0.109.0] - 2026-09-04

### Added
- **LifeLog draws its own scrollbars.** A thin rounded thumb on a
  transparent track, in the same greys as the text beside it, so a long
  Settings panel or import list no longer ends in a strip of Windows grey.
  Only where there's a mouse — phones and tablets keep the overlay bar that
  already gets out of the way on its own.
- **A half-ticked "select all" now looks half-ticked.** Select some of a
  month's or a category's items in bulk mode and its header box shows a bar
  instead of sitting there looking untouched.

### Changed
- **Checkboxes are ours now.** Every tick box in the app — bulk select, the
  import pickers, "Favorites only", the sync override fields, the app-lock
  toggle — is drawn from the app's own colors rather than by the operating
  system, so it moves with your theme instead of staying whatever grey
  Windows or iOS felt like. That also fixes them on Nord and Dracula, whose
  pale accents need a dark tick rather than a white one. One size
  everywhere, too: they used to differ by a pixel between screens.

## [0.108.0] - 2026-09-02

### Added
- **Anything can be marked bought, not just favorites.** The ✓ beside the
  star is now always available. On a starred item it still floats the row to
  the top of its block; anywhere else it's simply a note that the money is
  already spent, and it leaves the order alone — a purchase says something
  about your wallet, not about what you want to get to next.

### Changed
- **A bought item says "Bought" where its price used to be.** What a shop is
  charging today is a number about a purchase you've already made, so the
  GG.deals price is replaced by the word in the row, the edit modal and the
  random pick card — and no longer looked up at all, which keeps your
  GG.deals quota for the games you might still buy. The ✓ badge that
  0.107.0 put beside the title is gone with it: the word says the same
  thing, in the place you were already looking for the price.

## [0.107.0] - 2026-09-02

### Added
- **Mark a favorite as already bought.** Star an item in the backlog and a
  **✓** button appears beside the star: use it for the things you've already
  paid for but haven't got to yet. Bought items sort to the top of their
  category's starred block and carry a green ✓ next to the star in the list
  and on a random pick, so the shortest path from "I want to" to actually
  doing it is the first thing you see. It only applies to favorites —
  unstarring an item clears the mark, since there'd be nowhere for it to
  float to.

## [0.106.0] - 2026-09-02

### Added
- **Games picked from SteamGridDB stop landing bare.** SteamGridDB is a
  cover-art database: a match off it is a title, a grid image and a date,
  and nothing else — no rating, no length, no genres, no description,
  because its API carries none of that. That made a game picked from it the
  last thing in the backlog to arrive with an empty card. Picking one now
  cross-fills those four fields from RAWG by title, the same way the Steam
  wishlist import already does. The date stays SteamGridDB's own: RAWG
  dates a game by its earliest platform release, often a console version
  years before the PC one, so there was nothing to gain there.
- **Timeline entries synced from SteamGridDB get a length and genres too.**
  They had been getting neither, so anything logged from SteamGridDB counted
  for nothing in the Stats "Genres" card. Both now come from the same single
  RAWG lookup.
- **A README that matches the app.** Its feature list had stopped at
  Timeline, By Category, Stats and Filters — no Backlog, no Ledger or
  Summary, no media sync, list imports, wheel, bulk actions, app lock or
  offline support, and a project layout naming four files out of fourteen.
  Rewritten, plus a table of which media sources need a key and which need
  the CORS proxy, and how to run the tests.

### Fixed
- **The test suite ran red.** `test/app.test.js` had stopped loading
  entirely when the wheel shipped in 0.105.0 — app.js calls `Wheel.init()`
  at its top level, and the test's stubs didn't include one, so the file
  threw before reaching its first assertion.

## [0.105.0] - 2026-09-01

### Added
- **A wheel to spin.** New in the **+** menu: type in a set of options —
  what to eat, which chore, who goes first — and spin for one. The list is
  kept on this device, so the wheel you spin every week is still there next
  time. **Remove & spin** drops whatever it landed on and goes again, which
  turns it into an elimination round when what you actually want is an
  order. Under reduced-motion it lands straight on its answer, no spin.
- **The Backlog's random pick can be spun for too.** "Pick random" has a
  **🎡 Spin** button beside "Pick again": the titles the picker was about to
  hand you go on the wheel — coloured by category, and narrowed by the same
  scope strip — and the one it lands on becomes the pick card, metadata,
  links and all. The wheel holds twelve slices; a bigger pool puts its
  least-recently-seen twelve up.

### Changed
- **The random picker stopped repeating itself.** Every "Pick again" was an
  independent coin flip, so on a 40-title backlog it would hand you the same
  three titles all evening while most of the list never came up at all.
  Draws now come out of a bag: nothing repeats until everything in scope has
  had its turn. The bag also remembers what it drew across sittings (on this
  device — it isn't synced), so re-opening the picker doesn't lead with the
  title you shrugged at last night. Narrowing the scope drops what left it
  and switching a category back on puts it straight back in the running.

## [0.104.0] - 2026-08-28

### Added
- **Every Ledger month now shows where its money went.** Above the month's
  total sits a line per category with what it came to — largest first, and
  only categories that actually have entries that month, so a card stays as
  short as the month was varied. A skipped or paused occurrence counts
  towards neither the lines nor the total, so the breakdown always adds up
  to the figure under it. The "Yearly" bucket gets the same treatment.

## [0.103.0] - 2026-08-28

### Added
- **Next Releases can be multi-edited too.** The upcoming view was
  select-free — the only way to act on a run of titles was to switch back to
  By category and find them again, scattered across their categories. It now
  takes the same selection gesture as the rest of the app: long-press a row
  to enter bulk mode, tap to add more, or tick a month card's header
  checkbox to take everything releasing that month at once. The action bar
  offers the same three it always has — move to a category, re-sync, or
  delete — which is the point, since a month's worth of upcoming titles is
  exactly the run whose dates you want to re-check together. Switching
  layouts still clears a selection in progress.

## [0.102.0] - 2026-08-28

### Added
- **The random picker shows what it's drawing from.** A strip at the top of
  the card lists every category in play as a chip you can switch off, so a
  draw can be narrowed to "just games" without closing the modal and
  re-filtering the whole backlog behind it. Beside it, a **Favorites only**
  switch limits the draw to starred items, and a count says how many titles
  are in scope. Switch everything off and the card says so rather than
  leaving the last pick on screen looking like a fresh one. The scope resets
  each time you open the picker; the favorites switch keeps its position
  while the app stays open. The chip row hides itself when there is only one
  category to draw from.

### Changed
- **"Open" is back on the right**, with "Close" beside it and "Pick again"
  on the left.
- **Genres now sit above the description** rather than under it.

### Fixed
- **The picker could offer you something that hasn't started yet.** A title
  with no release date of its own but a first episode already scheduled —
  an announced show, typically — had no release window to be judged by, so
  it read as out and could come up in a draw. It's ruled out now. Something
  already airing, with a past release and a next episode ahead, still counts
  as pickable.

## [0.101.2] - 2026-08-28

### Changed
- **The random picker's buttons moved again.** "Pick again" is now on the
  left, with "Open" (still the accent one) and "Close" on the right.
- **A pick's store links sit on its cover.** Steam · RAWG · TMDB · AniList ·
  GG.deals now overlay the cover art the way they do in the edit modal,
  rather than always taking a row of their own under the title. An item with
  no cover — or one whose cover URL turns out to be a dead image — still
  falls back to that row, so the links never disappear with the picture.

## [0.101.1] - 2026-08-28

### Changed
- **The backlog's random picker is plainer.** The button above the list now
  reads "Pick random" instead of "🎲 Pick something for me" — shorter, and
  without the dice, which the rest of the toggle strip doesn't use either.
- **"Open" is the picker modal's main action.** It sits at the far right in
  the accent colour, where every other modal puts the button you actually
  came to press; "Pick again" (also un-diced) steps back to a plain button
  beside it.

## [0.101.0] - 2026-08-21

### Added
- **Games get a description now.** A game was the one thing in the backlog
  that could never land with a blurb, however complete the rest of its data
  looked — RAWG's search endpoint simply doesn't carry one, and SteamGridDB
  carries nothing but a name, a cover and a date. Picking a RAWG match now
  makes the same kind of second per-title call the app already made for
  TMDB, which is where the description lives (and re-reads the rating and
  playtime while it's there, so a game reviewed since your last sync fills
  those in too). The blurb is trimmed to its opening paragraph — the list
  shows two lines of it and the store-page boilerplate helps nobody.
- **A Steam-linked game uses Steam's own blurb.** Steam's app details
  response has always carried `short_description`; only the name and the
  release date were being read off it. Now a wishlist import lands with a
  description with no RAWG key involved at all, and so does any game a pick
  resolves to a Steam App ID — its store paragraph beats a name-matched
  source's take on the same game.
- **Settings → Appearance → Backlog descriptions.** Set it to Hide and the
  backlog list goes back to one tight line per item. Nothing is deleted —
  open the item, or "Pick something for me", and the description is right
  there. Per device, like the cover-size settings above it.

### Changed
- **"Backfill game info from RAWG" is now "Backfill missing game info"**, and
  fills in descriptions as well: RAWG's rating/length/release year for
  Steam-synced games with none of it (needs a RAWG key), and Steam's own
  description for the ones with none (needs your proxy URL). Either half runs
  on its own, so a proxy with no RAWG key is now enough to use it.

### Fixed
- **A re-sync no longer wipes the description it can't replace.** Every sync
  path wrote the matched source's summary over whatever was there, and most
  sources have no summary at all — so re-syncing a game, or bulk-syncing a
  shelf of them, quietly deleted blurbs and anything you'd written yourself.
  Only real text overwrites now.
- **Escaped text in a description reads as text.** `Baldur&#39;s Gate` and a
  stray `<i>` from Steam's and AniList's HTML now come out as the characters
  they stand for.

## [0.100.1] - 2026-08-16

### Fixed
- **A starred backlog item now sits in the starred block even when it hasn't
  come out yet.** Starring something says "this one matters", but the
  released/still-to-come split was applied first, so starring a game you were
  waiting on moved it *down* — into the upcoming block halfway down its
  category, away from everything else you'd starred. The star now outranks
  that split. Dropped items stay last either way: that's something you've
  given up on, star or no star.

## [0.100.0] - 2026-08-16

### Added
- **Advanced → keep my own value**, a foldout at the bottom of the entry and
  backlog modals. Tick a field and it becomes yours: every sync path — a
  re-pick, a bulk sync, a pasted Steam App ID, and the 🔭 release re-check —
  writes around it instead of overwriting it. Useful wherever a source is
  simply wrong and keeps insisting on it.
  - Backlog items can pin the **release date**, **cover image**, **rating**
    and **length**. The date box takes whatever precision you actually know
    — `2027-05-14`, `2027-05`, `2027-Q1` or `2027`, blank for TBA — and a
    vague date stays vague rather than being rounded into a specific day.
    You can also state outright whether it's out yet, which is the one thing
    a bare year can't say for itself.
  - Timeline entries can pin the **cover image** and **length**. They have no
    release date to pin: an entry is dated by when you finished the thing,
    which no sync has ever touched.
  - An item with a pinned release date is skipped by the 🔭 re-check
    entirely, so its count is honest about how much it would actually check.
  - Unsyncing an item now keeps its pinned values. They're yours, so they
    outlive the media link they originally arrived through.
  - Opening an item that has something pinned opens the foldout with it, so
    a pin can't quietly explain why a field never updates.

### Fixed
- **Store and source links now show on items with no cover art.** The
  Steam / RAWG / TMDB / GG.deals buttons live over the cover image, and the
  cover block is hidden when there's no picture — so an item that had a
  perfectly good Steam link but no artwork showed no links at all. They now
  fall back to a row under the title, which also covers the case that hid
  them most often: a cover URL that 404s, taking the whole block with it.
  The rating/year/length line and the summary come along for the same ride.

## [0.99.7] - 2026-08-16

### Fixed
- **Games get their release date right.** Three separate holes, all of which
  showed up as a game with a missing or wrong date:
  - A SteamGridDB match arrived with **no date at all** — SGDB dates every
    game in its search response and the app simply wasn't reading the field.
    It is now, so a SteamGridDB pick lands with a real release date and year.
  - A game that resolves to a Steam App ID now takes **Steam's own date**.
    RAWG dates a game by its *earliest* platform release — often a console
    version years before the PC one — which is where most of the wrong years
    came from. Steam also says outright whether a game is out yet, and is
    honestly vague ("Q1 2026") where the other sources invent a specific day.
  - 🔭 **Re-check upcoming release dates** now covers SteamGridDB items.
    They were previously among the ones it had to skip for having "no lookup
    by id", so a SteamGridDB game's date never refreshed once set.

### Changed
- **Tapping the tab you're already on scrolls back to the top**, the way every
  mobile app's tab bar does. It previously re-rendered the view in place and,
  because a same-view rebuild deliberately restores your scroll position, the
  tap looked like it did nothing.

## [0.99.6] - 2026-08-16

### Added
- **"SteamGridDB + Steam + GG.deals" is now its own media source**, alongside
  the RAWG combo it mirrors: SteamGridDB's grid art plus a resolved Steam App
  ID, so the item gets a Steam store link and a GG.deals price. Plain
  "SteamGridDB" goes back to being cover art only — v0.99.5 made every
  SteamGridDB match resolve an App ID, which left no way to ask for just the
  art. Pick the combo in Settings → Media for the categories you want prices
  on.
- Both "+ Steam + GG.deals" sources can now be chosen as a category's
  *fallback*, not just its primary. A match found by the fallback wants a
  Steam App ID as much as one found by the primary; excluding them only meant
  a games fallback quietly produced items with no store link and no price.

### Fixed
- **The bulk 🔄 Sync button no longer dies silently.** If anything threw
  part-way through — a source erroring, a network drop — the button stayed
  greyed out and the bar sat there unchanged, which from the outside looked
  exactly like a button that does nothing. It now says what went wrong,
  keeps whatever it had already synced, and hands the button back.

## [0.99.5] - 2026-08-16

### Fixed
- **A game matched through SteamGridDB now gets its Steam App ID too**, so it
  links to the Steam store page and shows a GG.deals price like a
  wishlist-imported game does. SteamGridDB's own game id can't drive either of
  those, and nothing was asking it for the Steam one — it's now looked up (via
  the same CORS proxy) the moment you pick a match. Games SteamGridDB has no
  Steam listing for are unaffected, and the SteamGridDB cover art is kept
  either way. Existing SteamGridDB-matched items pick this up when you re-run
  🔄 Sync on them.

## [0.99.4] - 2026-08-14

### Fixed
- The 🔄 Sync button's busy animation now spins the icon rather than the whole
  button, so its border and background stay still while a lookup runs.

## [0.99.3] - 2026-08-14

### Changed
- **Sync matches now appear the moment their source answers**, rather than the
  fallback's being held back until the primary had finished. Nothing waits its
  turn, so whichever source is quicker shows up first — when the primary is the
  slow one, the first match now lands in about a quarter of a second instead of
  two and a half. Every match is tagged with its source, so the order it
  arrived in doesn't cost you anything.
- The "Searching…" line names every source still outstanding and narrows as
  each answers ("Searching RAWG, Open Library…" → "Searching RAWG…").

## [0.99.2] - 2026-08-14

### Fixed
- **The 🔄 Sync button responds the instant you press it.** It used to sit
  there doing nothing visible until the first API answered, which made every
  lookup feel slower than it was. The list now opens immediately with
  "Searching RAWG…", and the button itself spins while the lookup runs.
- **Both sources are now queried at the same time.** The fallback used to wait
  for the primary to finish before it even started, so a lookup cost the two
  APIs *added together* — and they vary a lot in speed (Open Library takes
  around 2.5 seconds where most take a quarter of that). Results are still
  listed primary-first; only the waiting overlaps. With two typical sources a
  full lookup went from about half a second to a quarter.
- One source failing no longer abandons the other — each is handled on its
  own, so a rate-limited or unreachable API just contributes no matches
  instead of emptying the list.

## [0.99.1] - 2026-08-14

### Fixed
- **The 🔄 Sync button now says where each match came from.** Since v0.87.0 it
  has listed the category's primary *and* fallback sources together, but with
  nothing to tell them apart — so two results for the same title were
  indistinguishable, even though picking one silently decides the item's
  source, and with it the cover art, the store/source link buttons, and (for
  Steam) the price. Each match is now tagged with its source.
- **Matches appear as they arrive instead of all at once at the end.** The
  primary source's results render the moment they land, with a "Searching
  SteamGridDB…" line holding the place of the one still in flight — rather
  than every lookup taking as long as the slower of the two APIs.
- A fallback set to the same source as the primary no longer causes that
  source to be searched twice.

### Changed
- Settings' description of the fallback ("only tried when the primary finds no
  matches") now covers only bulk sync and the background auto-checks, which is
  all it ever actually described; the manual Sync button's behaviour of showing
  both is spelled out separately.

## [0.99.0] - 2026-08-14

### Added
- **Next Releases** — a second layout for the Backlog, holding just the things
  you're still waiting on, in date order. Switch with the toggle at the top of
  the Backlog; the choice is remembered per device.
- One card per month, so what's landing this month sits together and the rest
  reads forward from there. Exact dates come first inside a month, in day
  order, with the vaguer "sometime in August" ones settled underneath — never
  interleaved on a day nobody actually promised.
- Each row says exactly as much as is known: a weekday and date, "Q1 2027",
  "Sometime in September", or "No date announced". Exact dates also get a
  countdown — today, tomorrow, in 9 days, in 6 weeks.
- Shows that are already airing appear under their **next episode** ("S2E7 ·
  Tue, Aug 18"), not the year they premiered.
- Anything announced with nothing firmer than a year collects in a trailing
  "No date yet" card rather than being filed under a month it may never hit.
- Search and the category filters apply here too, and the mobile quick-jump
  row pages through the months.

### Changed
- The "🎲 Pick something for me" button moved into the new toggle strip,
  putting one row above the backlog instead of two.

## [0.98.0] - 2026-08-14

### Added
- **Release dates now record how much of the date is actually known.** Every
  source knows a different amount — TMDB has an exact day, Open Library only a
  year, Steam sometimes only "Q1 2026" — and all of it used to be squashed
  into one date string. Items now carry a precision of day / month / quarter /
  year / TBA alongside the date, so an approximate date can be shown as
  approximate instead of pretending to be a specific day.
- Where a source says outright whether something is out yet, that's recorded
  too and trusted over the date. Steam's "coming soon" flag, AniList's and
  Jikan's status, TMDB's production status.
- **Steam wishlist imports get their release date from Steam itself**, read
  from the same request that resolves the title. Previously the only date a
  wishlisted game could get came from a fuzzy RAWG search on its name.
- **Currently-airing shows record their next episode**, from AniList and from
  TMDB's per-title details — for something already airing, the next episode is
  the date that means anything; when it first aired years ago doesn't.
- **Settings → Media → Upcoming releases**: a re-check that re-asks each
  waiting backlog item's own source, by the media ID already stored on it, and
  updates only its release date. Optionally runs quietly when you open the
  app, at most once every N days. It never renames, re-covers, adds, or
  removes anything, and only checks items still waiting on a release.

### Fixed
- A game released in January no longer counts as "unreleased" for the rest of
  the year. Anything with only a year to go on used to be treated as upcoming
  until December 31st; now a source that states its status settles it, and the
  rest is judged on the last day the release window could still be open.
- RAWG's placeholder dates for unannounced games (usually December 31st of the
  target year) are no longer taken at face value — RAWG's own "TBA" flag wins.
- Jikan dates that only ever specified a month or year are no longer padded
  out to a fake exact day.
- Dropping a backlog item's media link now clears its stale length along with
  the rest of the fetched metadata.

## [0.97.0] - 2026-08-11

### Added
- **Pause a recurring expense** over a stretch of time — a gym membership on
  hold, a subscription frozen for the summer. "⏸ Pause…" in the edit sheet
  takes a *from* date and an optional *until*; occurrences in that range stop
  being generated and drop out of every total, while staying visible in the
  Ledger marked **Paused**. Previously the only option was skipping one
  occurrence at a time.
- Leaving *Until* blank pauses **indefinitely** — the case per-occurrence
  skipping couldn't express at all, since the occurrences you'd need to skip
  haven't happened yet. The button then becomes **▶ Resume now**, which ends
  the pause and picks the schedule back up.
- Pausing never re-anchors the schedule: a bill on the 5th resumes on the 5th,
  not on whatever day you happened to resume.
- Paused stretches are listed in the edit sheet and can be edited or removed
  at any time — removing one brings its occurrences straight back. A currently
  paused expense is tagged **paused** (or **paused until …**) in the Recurring
  expenses card.
- Pauses survive a plan change: one that straddles the change date is split
  across both plans rather than lost.

### Fixed
- The two-date rows in the recurring and pause sheets no longer overflow their
  modal on a narrow phone — native date inputs refuse to shrink below their
  natural width, which pushed the row about 20px past the edge.

## [0.96.0] - 2026-08-11

### Added
- **Change plan** for recurring expenses. When a bill's terms actually change —
  a price rise, a monthly subscription going yearly, a move to a different
  category — you no longer have to rewrite its whole history to record it.
  "↻ Change plan…" in the edit sheet asks when the new terms take effect
  (defaulting to the next billing date) and starts a fresh plan from there.
  Everything before that date keeps the amount, schedule, category and
  per-occurrence edits it was actually paid at. Both plans stay linked as one
  bill, shown as a **Plan history** strip you can click through.
- A **Stops on** date for recurring expenses, so a cancelled subscription can
  simply stop generating occurrences instead of having to be deleted.
- **↻ Make recurring** on an existing finance entry — turns a one-off expense
  you've been logging by hand into a recurring one, prefilled from that entry,
  which becomes its first occurrence.
- **⇄ Convert to entries** on a recurring expense — the reverse trip: every
  occurrence it generated becomes an ordinary, individually editable entry and
  the template goes away. Skipped occurrences are left out.
- Stopped and superseded plans now appear in an **Ended** group under the
  Recurring expenses card, so their history stays one click away.

### Changed
- **Delete** on a recurring expense now removes it along with the occurrences
  it generated, and says how many that is. Keeping the history is what
  "Convert to entries" is for — previously Delete did both jobs at once and
  there was no way to remove a recurring expense added by mistake.

### Fixed
- Converting a recurring expense to one-off entries no longer resurrects
  occurrences you'd marked as skipped, which had been excluded from every
  total.

## [0.95.0] - 2026-07-31

### Added
- Multi-month entries. An entry that spanned several months — a long game, a
  trip, a book read over a while — can now carry an optional **Started month**
  in the add/edit sheet, in addition to the month it finished. When the two
  differ, its Timeline row shows a quiet span chip like **Jun–Aug** (or
  **Nov 2024–Feb 2025** across a year boundary). The entry still lives in one
  month card — the month it finished — and still counts exactly once, so every
  total, streak, "busiest month", and the activity heatmap are unchanged.
  Leave Started blank for an ordinary single-month entry and no chip appears.

## [0.94.0] - 2026-07-28

### Changed
- Faster launches. Repeat visits now paint instantly from the offline cache
  and quietly refresh in the background (stale-while-revalidate), instead of
  waiting on the network every time. A version bump still propagates within
  one extra load, so you're never stuck on an old build. The app's scripts
  also load in parallel now (via `defer`) rather than one after another,
  shaving the first-load time.
- The storage-status line under the logo is now clickable — tapping it opens
  Settings → Data, where you connect or reconnect sync, so its hints are one
  tap from where you'd act on them.

### Fixed
- A rejected GitHub token (revoked, expired, or missing the `repo` scope) no
  longer masquerades as a temporary "unsynced changes, will sync when online"
  state. It now shows a distinct red "GitHub rejected your token — saved to
  this browser only. Reconnect in Settings." so you know your data is only in
  this browser and that action is needed, rather than believing it's safely
  synced.

## [0.93.0] - 2026-07-28

### Added
- The Amount field when adding a finance entry, a recurring expense, or
  editing a single recurring occurrence now understands basic math, so you
  can type an expression like `50-25`, `12.5*3`, or `(10+5)/2` instead of
  working the sum out yourself. It waits about a second after you stop
  typing (and also when you leave the field or save) and replaces what you
  typed with the result, rounded to the nearest cent, with a brief
  highlight. Plain numbers are left exactly as-is.

## [0.92.1] - 2026-07-19

### Added
- The backlog random-picker card now includes the source/store link buttons
  too — Steam, RAWG, TMDB, AniList, and so on (plus GG.deals for Steam
  games), the same links the edit modal overlays on the cover, shown here as
  a standalone row so they're there even when an item has no cover art.

## [0.92.0] - 2026-07-19

### Changed
- The backlog's "🎲 Pick something for me" card now shows the full picture
  for whatever it lands on, not just the title and cover: a ★ marker when
  the item is a favorite (prioritized), the rating · release year · length
  line, the current GG.deals price (for Steam-linked games), the
  description, its genres, and your own note. The rating/price/summary block
  is the same one the backlog list rows and edit modal already use, so it
  stays consistent everywhere (factored into a shared helper).

## [0.91.1] - 2026-07-19

### Changed
- Settings → Media: the proxy URL field moved out of the "Steam Wishlist
  import" section into its own **CORS proxy** heading at the top of Media
  sources, since it isn't Steam-specific — SteamGridDB cover art, GG.deals
  prices, and the Steam Wishlist import all route through the same proxy.
  Its explainer now says as much (and that any future CORS-blocked source
  will use it too), the SteamGridDB and GG.deals key hints point at the
  shared proxy above instead of a Steam-only field below, and the Steam
  Wishlist section now just references it. Storage is unchanged — the value
  still lives at `settings.steam.proxyUrl`, so nothing needs re-entering.

## [0.91.0] - 2026-07-19

### Added
- The Ledger's **Summary** view gained two insight cards. A **Highlights**
  strip (mirroring the Journal Stats one) shows your real average spend per
  active month, the single biggest month, your top spending category, and
  this calendar year's total versus last year's. And a **Spend trend** card
  charts the last twelve calendar months on one continuous timeline — with
  empty months shown as zero bars — so the direction of your spending is
  visible at a glance rather than one year at a time. Yearly ad-hoc entries
  (which carry no month) are left out of the monthly figures but still count
  toward category and year-over-year totals.

## [0.90.0] - 2026-07-19

### Fixed
- Adding or editing an entry (or any other in-view re-render) no longer
  jumps the page back to the top — you stay parked on the same spot. The
  restore now pins the section you were looking at back to its exact
  on-screen position instead of a raw scroll offset, which the browser was
  clamping away whenever the lazily-built sections above it had collapsed
  during the rebuild.

### Changed
- On mobile, the jump-nav's section label (the year/category shown in the
  bottom bar) now updates live as you scroll, instead of only when you tap
  ◀/▶ or the view re-renders — so it always names whichever section is
  currently under the top bar.

## [0.89.0] - 2026-07-19

### Added
- The Stats **Activity** heatmap is now interactive — clicking (or
  keyboard-activating) any lit month cell jumps straight to that month in
  the Timeline, scrolling it just below the top bar. Cells with no entries
  stay inert. The Timeline it lands on keeps whatever filters the Stats view
  was showing, so a lit cell always has a matching month card to land on.
- **Year in Review** gained more at-a-glance detail: an **avg rating**
  highlight (shown to one decimal) and a **from backlog** count (entries
  completed from the backlog that year) alongside the existing entries /
  unique-titles / best-month stats, plus a new **Top rated** section listing
  the year's highest-rated titles (deduped by title, keeping the best rating)
  with their category dot and star badge.

## [0.88.0] - 2026-07-17

### Changed
- The app version moved out of the bottom of Settings and up into the top
  bar, sitting directly under the ⚙ Settings button (shown as "v0.88.0",
  with the full "LifeLog v0.88.0" on hover) — so a deploy is visible at a
  glance without opening Settings.
- Picking a match from the "🔄 Sync" button now updates the title to the
  chosen media's name, so a roughly-typed title (e.g. "celest") becomes the
  proper one ("Celeste"). Editing the title afterwards no longer drops the
  media link — that only happens via the "✕ Unsync" button now, matching how
  an already-synced entry already behaved. Applies to both timeline entries
  and backlog items.
- The "🔄 Sync" button now shows matches from both the category's primary
  media source and its configured fallback (if any) in one list, so you can
  pick from either — instead of only seeing the fallback's results when the
  primary found nothing. Bulk sync and the background auto-checks are
  unchanged (they still take the primary's first result, fallback only when
  the primary is empty).

## [0.87.0] - 2026-07-17

### Added
- Keyboard reachability for the chip-style controls that were mouse/touch-only
  — the year and category filter chips, the "✎" edit-category pencil, the "+"
  add-category chip, and the per-year achievement chips. Each is now
  focusable, announced as a button (with a label on the glyph-only ✎/+
  controls), and activated with <kbd>Enter</kbd> or <kbd>Space</kbd>, using
  the same focus ring as the rest of the app. Tabbing onto a filter chip and
  pressing <kbd>Enter</kbd> toggles that filter; the ✎ inside a chip opens the
  edit modal without also toggling the filter.

## [0.86.0] - 2026-07-16

### Added
- Keyboard shortcuts — <kbd>N</kbd> to quick-add an entry, <kbd>1</kbd>–<kbd>5</kbd>
  to jump between Timeline/Stats/Backlog/Ledger/Summary, <kbd>/</kbd> to
  focus search, and <kbd>?</kbd> to open a cheat-sheet listing them all
  (also noted in Settings). They only fire when you're not typing in a
  field and no modal is already open, so they stay out of the way of
  titles, notes, and search text.
- Accessibility pass on icon-only buttons — added missing ARIA labels
  (Settings, close Settings, the cover-sync and backlog-priority buttons,
  each section's "+" quick-add) and a visible focus ring on every
  button/link/input, which previously had none beyond the browser's bare
  default.

### Changed
- Added CSV round-trip test coverage for Journal import/export (export
  then re-import and diff) — io.js's dedup logic already had solid
  coverage but the CSV round-trip itself didn't.

## [0.85.0] - 2026-07-15

### Added
- "Recently deleted" in Settings → History — entries, backlog items, and
  finance/recurring expenses deleted within your last ~40 local saves now
  show up there individually, each restorable on its own without
  reverting anything else. Derived entirely from the existing local save
  history (no separate trash store, no new retention window to manage).
- Multi-device sync conflicts are no longer silent. When a merge actually
  has to override one side's edit or resurrect something it deleted (the
  other side had touched it since), that's now called out specifically —
  in the merge toast (on load and on background sync) and in the version
  history entry it produces — instead of only showing a generic
  added/removed/edited count that couldn't tell a real conflict apart
  from an ordinary one-sided change.

## [0.84.1] - 2026-07-15

### Changed
- Removed the quick "Skip" button from a recurring expense's Ledger row —
  skipping an occurrence is now only done through the occurrence-edit
  modal's checkbox. A skipped occurrence no longer disappears from the
  Ledger entirely; it still shows as a row (faded, labeled "Skipped") so
  it stays visible and easy to click back open, while still being
  excluded from every count/total.

## [0.84.0] - 2026-07-15

### Added
- "Skip this occurrence" on a recurring expense — a one-tap "Skip" button
  right on its Ledger row excludes that month from the Ledger and Stats
  entirely (no expense recorded), without opening any modal. Reversible
  from the recurring template's own occurrence list, which now also shows
  which ones are skipped; the occurrence-edit modal gained the same
  toggle for parity.
- Search now also matches notes text, not just titles, on Timeline and
  Backlog (Ledger already searched notes). Since the search box is shared
  across every view, switching tabs while a search is active now shows a
  small badge on the other tabs with how many of their own items also
  match — previously you had to click over to each one to check.

## [0.83.0] - 2026-07-15

### Added
- PWA app shortcuts — long-press (or right-click) the installed app's icon
  for "Add entry" / "Add expense" shortcuts straight into the matching add
  modal, skipping the open-then-navigate step. Backed by a `?action=…`
  query param the app checks once on load and strips from the URL right
  after.

## [0.82.0] - 2026-07-15

### Added
- "Pick something for me" on the Backlog — a button above the list
  randomly picks one item (scoped to the active category/search filters,
  and skipping dropped/not-yet-released items), shown in a small modal
  with a re-roll button and a shortcut into that item's own edit modal.
- Backlog item edit modal now shows how long it's been sitting there
  ("Added Jan 3, 2026 — 3 months ago").
- Stats' Overview card now counts how many logged entries originated from
  the backlog ("completed from backlog") — entries moved over via the
  Backlog's "✓ Done" flow (or an auto-linked title match) now carry the
  backlog item's original add date (`backlogAddedAt`) so this, and future
  aging-over-time stats, can be computed.

## [0.81.3] - 2026-07-14

### Changed
- Backlog items within each group (prioritized, regular, upcoming/unreleased,
  dropped) now sort alphabetically by title instead of by when they were
  added.

## [0.81.2] - 2026-07-14

### Fixed
- A media-search title stripped of its trailing "Season N"/"Book N" marker
  (used when looking up cover art/metadata) left a dangling colon behind for
  a title written like "Foo: Book 3" (stripped to "Foo:" instead of "Foo").

### Added
- More test coverage for pure/near-pure logic: CSV parsing, the import
  duplicate-detection strategies, title-suggestion matching, and a few
  smaller data helpers — no user-facing change, internal only.

## [0.81.1] - 2026-07-14

### Added
- Test coverage for finance recurring-expense math (overrides, month/leap-year
  clamping, endDate cutoffs), the entry/backlog/finance sanitizers, and
  `normalize()`'s data migrations — no user-facing change, internal only.

## [0.81.0] - 2026-07-14

### Changed
- Timeline, Ledger, and Backlog now render lazily instead of building
  every year/category up front on every switch: only the section you land
  on builds immediately, the rest stream in shortly after (as you scroll
  near them, or quietly in the background), so switching tabs or making
  an edit stays fast regardless of how much history you've logged.
  Sticky year/category headers, the mobile jump-nav, and bulk editing all
  keep working the same as before — jump-nav forces a section to build on
  demand if you jump straight to it, and bulk mode still builds everything
  up front so select-all and drag-select keep working.
- Cover art images now load lazily (`loading="lazy"`) instead of every
  image on screen firing its request at once.

## [0.80.2] - 2026-07-13

### Fixed
- Tapping the jump-nav's ◀/▶ or a carousel neighbor while it was already
  mid-slide could get dropped, feel delayed, or (on a deep swipe) leave
  it permanently stuck and unresponsive. Presses now queue up correctly
  and always land, and a swipe that drags all the way to its target no
  longer wedges the carousel.
- On mobile, tapping a tab could leave a stray highlighted box stuck on
  it — a known mobile-browser quirk where a `:hover` style meant for a
  mouse gets "stuck" after a touch, since touch never fires the leave
  event that would normally clear it.

## [0.80.1] - 2026-07-13

### Added
- The jump-nav carousel's dimmed neighbor slots are now tappable, not
  just ◀/▶ — tap "2025" to jump straight to it instead of pressing next.

### Changed
- More breathing room around the jump-nav's ◀/▶ buttons so they're not
  flush against the screen edges.

### Fixed
- The tab bar's swipe underline could overshoot past the tab it was
  sliding toward, or run off-screen entirely, if you dragged further
  than the distance between tabs. It's now clamped to travel exactly
  from the current tab's box to the target's and no further.
- Pressing a tab or a jump-nav item could flash a stray text-selection
  highlight and a beat of lag before responding.

## [0.80.0] - 2026-07-13

### Changed
- The mobile jump-nav row now shows a 3-up carousel — the current year/
  category centered between its neighbors — instead of a single label
  with an underline. Swiping (or tapping ◀/▶) slides it like a real
  carousel: the neighbor slides into the center as the current one slides
  out, following your finger during the drag and snapping back to rest
  if the swipe doesn't go far enough to switch.

## [0.79.2] - 2026-07-13

### Fixed
- The tab bar and jump-nav underlines moved the wrong way while dragging
  — following the raw finger direction instead of sliding toward the tab
  or section the swipe was actually heading to (e.g. swiping left toward
  the next tab moved the underline left, away from it, since the next
  tab sits to the right).

## [0.79.1] - 2026-07-13

### Changed
- The mobile jump-nav row is taller, and its sliding underline now sits
  with a clear, consistent gap below the label instead of nearly
  touching it.
- On mobile, the tab bar and jump-nav underlines now track your finger
  in real time while swiping, instead of only jumping to their new spot
  once the gesture ends — and they snap smoothly back to rest if a swipe
  doesn't go far enough to switch.

### Fixed
- The "+" add button overlapped the jump-nav row on mobile Timeline/
  Ledger/Backlog instead of floating clear above it.

## [0.79.0] - 2026-07-13

### Added
- A sliding accent-colored underline under the active tab, and another
  under the jump-nav's current year/category label, so switching by swipe
  reads as motion instead of an instant, silent change.

### Fixed
- On mobile, the jump-nav row and the tab bar had no visible separator
  between them, and the jump-nav briefly rendered above the tabs instead
  of below (a desktop-only flex `order` rule was leaking into the mobile
  layout). The jump-nav row now consistently sits above the tab row with
  a clear divider between them.

## [0.78.1] - 2026-07-13

### Fixed
- The mobile jump-nav's ◀ Prev button landed partway into the previous
  section instead of at its start (Next always landed correctly). The
  scroll target was measured from the section's own sticky header, whose
  `getBoundingClientRect()` only reflects its true position before it's
  started sticking — once you've scrolled past a section, the browser
  reports its current sticky-pushed position instead, which isn't the
  same number. Now measures from the section's plain (non-sticky) parent
  container, whose position is consistent approaching from either
  direction.

## [0.78.0] - 2026-07-13

### Added
- Swipe left/right to navigate on mobile: on the jump-nav row, swipe to
  move between years/categories instead of only tapping ◀/▶; on the tab
  bar itself, swipe to switch views (Timeline ↔ Stats ↔ Backlog ↔ Ledger
  ↔ Summary), stopping at the first/last tab rather than wrapping around.

### Changed
- The mobile jump-nav row now genuinely collapses (with a short, ~180ms
  transition) on tabs that don't use it — Stats and Summary — instead of
  always reserving its space; the bottom bar, the FAB, toast, and
  bulk-edit bar all shrink back to their original height there rather than
  staying padded for a row that isn't shown. Added a thin separator line
  between the tab row and the jump-nav row while it's open.

## [0.77.0] - 2026-07-13

### Added
- Mobile: a quick-jump row (◀ prev / current / next ▶) below the bottom
  tab bar on Timeline and Ledger (jump by year) and Backlog (jump by
  category) — a long category or year otherwise meant scrolling through
  everything to reach the next one. Stats and Summary don't get it, since
  they're fixed card layouts with nothing to page through. The row's
  space is always reserved in the bottom bar so switching tabs never
  shifts the bar's height; it just goes visually inactive on tabs that
  don't use it. Desktop never shows it — it already has a multi-column
  layout and visible sticky headers, so paging isn't needed there.

## [0.76.2] - 2026-07-13

### Fixed
- Quick-adding a finance entry via a month card's "+" button always
  defaulted the date field to the 1st of that month, even when the card
  was the current month — it now defaults to today's actual date when the
  quick-add month matches the current month, and only falls back to the
  1st when adding into a different (past) month.

## [0.76.1] - 2026-07-12

### Fixed
- Recurring expenses could land on the wrong day of the month for anyone in
  a timezone ahead of UTC (most of Europe/Asia/Australia) — a expense
  started on, say, the 12th could generate the 11th instead. The date
  string for each occurrence was built by converting a local-time `Date`
  through `.toISOString()`, which round-trips through UTC and can shift
  local midnight back a calendar day. Occurrence dates (and a few related
  "today" defaults — the finance-entry date field, a new recurring
  expense's start date, and the recurring-card active/expired check) now
  build their date strings from local calendar fields directly, with no UTC
  conversion.
- Finance entries logged on the same date could appear at the top or
  bottom of the month's list inconsistently — the Ledger sorted by date
  only, so same-date entries fell back to their position in the underlying
  array. That position is stable during a session but gets reshuffled by
  the multi-device merge (it rebuilds the array from a `Set` of ids, not
  insertion order), so the display order would flip after a sync. Same-date
  entries now break ties by `createdAt`, so the order stays deterministic
  regardless of merges.

## [0.76.0] - 2026-07-12

### Changed
- Renamed `src/steam.js` to `src/sync.js` and folded the AniList Planning
  sync (`syncAniListPlanning`, `maybeAutoCheckAniList`) into it alongside
  the Steam wishlist sync — both follow the same shape (fetch an external
  list, dedupe against the backlog/Journal, route through the shared review
  picker, plus a quiet background auto-check), so they share one module
  instead of AniList getting a thin file of its own. `window.LifeLogSteam`
  is now `window.LifeLogSync`. No behavior change.

## [0.75.0] - 2026-07-12

### Changed
- Two more pieces moved out of `src/app.js` into their own modules, the
  optional follow-up noted after the finance/settings/backlog/journal
  modularization: `src/io.js` (JSON/CSV export and import for the full
  backup and the journal, the dup-checked import-item builder, and the
  shared import/export review picker used everywhere — including finance's
  own CSV flow) and `src/steam.js` (the manual Steam App ID cover helper
  shared with the backlog/journal modals, GG.deals price lookups/caching,
  the wishlist sync, the unresolved-title retry and RAWG-backfill
  follow-ups, and the quiet background auto-check). Both follow the same
  `init(ctx)` pattern as the earlier extractions — cross-module sanitizers
  and cover setters arrive via `ctx` rather than reaching for another
  module's `window` global directly. `app.js` is down to ~1,500 lines, from
  ~2,290 before this change. No behavior change.

## [0.74.0] - 2026-07-12

### Added
- AniList Planning auto-check (Settings → Media → AniList "Check
  automatically"): a quiet cadence (Never / daily / every 3 days / weekly /
  monthly) that, at most that often when you open the app, fetches your
  Planning list(s) and counts how many titles aren't already in your backlog
  or Journal, then just toasts that count — it never opens the review picker
  or adds anything on its own. Mirrors the existing Steam Wishlist
  auto-check, uses the same source+id / title+category dedup as the import,
  and paces each device independently (the last-checked timestamp is stored
  locally, not synced).
- SteamGridDB is back as a games cover-art source and fallback. It's
  CORS-blocked from the browser, so it now routes through the same
  self-hosted CORS proxy as the Steam Wishlist import (its
  `/steamgriddb/<path>` route) — set the SteamGridDB API key and the proxy
  URL in Settings → Media, then pick "SteamGridDB (games)" as a category's
  source or fallback.

### Fixed
- Stats: the Highlights card sat flush against the Overview card above it
  with no gap (they overlapped at small widths) — it now has the same top
  margin as the other stacked cards.

## [0.73.0] - 2026-07-11

### Added
- AniList Planning import (Settings → Media): pulls your AniList
  plan-to-watch (anime) and plan-to-read (manga) lists into your backlog.
  No proxy or API key needed — AniList allows browser requests and public
  lists need no auth. Anime and manga are pulled separately into whichever
  categories you choose (leave one as "Don't import" to sync only the
  other), and each imported item carries its cover, AniList rating,
  episode/volume count, and genres. Routed through the same review picker
  as every other import: nothing is added until you confirm, and items
  already in your backlog or already logged in your Journal are tagged and
  hidden by default. Re-syncing later won't re-add them — matched by
  title+category and, more strongly, by AniList media id, so a title you
  renamed locally after an earlier import still isn't treated as new.

### Changed
- The import review picker's "already added" duplicate check now matches on
  media source+id for every source, not just Steam — so an AniList (or any
  future ID-bearing source) item renamed locally is still recognized as a
  duplicate on re-import.

## [0.72.0] - 2026-07-11

### Added
- Stats → Highlights card: a few computed one-liners each time Stats opens
  — busiest single month, longest run of consecutive months with at least
  one entry, top category, and this year's count vs last year's — all from
  data Stats already had.
- Stats → Monthly pattern card: total entries per calendar month (Jan–Dec)
  summed across every year, so seasonal habits stand out in a way the
  per-year activity heatmap doesn't.
- Stats → Genres card: a breakdown of entries by genre. Media sources now
  capture a genres[] field on sync (RAWG, TMDB — via its documented genre-id
  maps, no extra request — AniList, Jikan, Open Library subjects, and Google
  Books categories; capped at 4 per item). Existing entries stay blank until
  re-synced, and the card only appears once some entries have genres, so an
  all-blank library shows nothing rather than an empty card. Genres ride
  along through re-entry suggestions and the entry↔backlog transfer the same
  way cover art and length already do.

## [0.71.0] - 2026-07-10

### Changed
- The Journal moved out of `src/app.js` into a new `src/journal.js` module:
  the Timeline and Stats views (heatmap + Year in Review), the entry
  add/edit modal, timeline entry bulk actions, achievements, category
  management, and the entry sanitizer — plus the shared title-suggestion
  and media cover/sync machinery, which the backlog modal also uses and now
  receives (re-forwarded through `app.js`) via `LifeLogBacklog.init(ctx)`.
  This completes breaking app.js into per-view modules: it's now a ~2,150-line
  shell (boot, storage/sync, the filter bar, shared bulk-select and modal
  plumbing, import/export, and the data lifecycle) down from ~5,200 lines,
  with finance/settings/backlog/journal each in their own file. No behavior
  change.

## [0.70.0] - 2026-07-10

### Changed
- The Backlog moved out of `src/app.js` into a new `src/backlog.js` module:
  the view (category sections with priority/unreleased/dropped ordering and
  separators), plain + rich rows, the add/edit modal with title suggestions
  and media sync, backlog bulk actions (move/delete/sync), and the backlog
  sanitizer. No behavior change — step three of breaking app.js into
  per-view modules (finance.js, settings.js were the first two). The
  GG.deals price cluster, cover-link buttons, and the shared
  `applySteamAppId` stay in app.js (the journal entry modal uses them too)
  and are handed in via `LifeLogBacklog.init(ctx)`. app.js is down to
  ~3,100 lines, from ~5,200 before this modularization began.

## [0.69.0] - 2026-07-10

### Changed
- The Settings modal moved out of `src/app.js` into a new `src/settings.js`
  module: tab switching, the Data panel (local file + GitHub connections,
  backend info, version history with restore), Appearance controls, media
  source/key settings including the Steam wishlist inputs, and the
  privacy/app-lock panel. No behavior change — step two of breaking app.js
  into per-view modules (finance.js was step one). The Steam wishlist
  sync machinery and the PIN/biometric crypto helpers stay in app.js (the
  lock screen shares them) and are handed in via `LifeLogSettings.init(ctx)`.

## [0.68.0] - 2026-07-10

### Changed
- All finance code moved out of `src/app.js` into a new `src/finance.js`
  module (the Ledger and Summary views, finance/recurring/finance-category
  modals including per-occurrence overrides and the link-past-expenses
  picker, finance import/export, and the finance sanitizers) — app.js
  drops from ~5,200 to ~4,300 lines. No behavior change; this is the
  first step of breaking app.js into per-view modules the way media.js
  and qr.js already are. The module receives shared app helpers via
  `LifeLogFinance.init(ctx)` and exposes what app.js still calls
  (view renderers, modal openers, sanitizers) on `window.LifeLogFinance`.

### Fixed
- The service worker's offline precache list was missing `src/merge.js`
  (loaded by index.html since the sync/merge rework), so a first visit
  that went offline before ever re-fetching it could load an app shell
  with no merge module. `src/finance.js` and `src/merge.js` are both
  precached now.

## [0.67.2] - 2026-07-09

### Fixed
- The search box rebuilt the entire Timeline/Backlog view on every single
  keystroke (render() tears down and rebuilds the whole current view from
  scratch, with no incremental patching) — noticeably laggy while typing
  once there are a few hundred entries. Debounced to 200ms, so a fast
  burst of keystrokes now triggers one render instead of one per
  character.

## [0.67.1] - 2026-07-09

### Fixed
- Settings showed two scrollbars at once on the Data and Media tabs.
  Every settings tab shares one grid cell so switching tabs doesn't jump
  the layout, but only Data and Media had their own internal scroll —
  the other tabs stayed in normal flow (just invisible), so their content
  height still stretched the shared cell, and the outer panel had to
  scroll to reach it on top of Data/Media's own internal scroll. Every
  tab now scrolls internally the same way, so only one scrollbar ever
  shows regardless of which tab is open or how tall its content is.

## [0.67.0] - 2026-07-09

### Changed
- GG.deals price now only ever shows the retail price — third-party
  keyshop prices (currentKeyshops) are no longer considered at all.
- Confirmed against a real API response that GG.deals gives no discount
  percentage or original price, only current and historical-low retail —
  so "on sale" is now shown as a comparison against that historical low:
  "(all-time low)" when the current price is at or below it, "(low
  $X.XX)" showing what the best price has been when it isn't.

## [0.66.0] - 2026-07-09

### Added
- Synced Journal entries and backlog items now show quick-link buttons in
  the bottom-right corner of the cover image, in their edit view: one to
  the item's own page on wherever it's synced from (Steam, RAWG, TMDB,
  AniList, Jikan/MyAnimeList, Open Library, Google Books, MusicBrainz),
  and — Steam-synced items only, once resolved — one to GG.deals. Each
  button only appears once an actual page is known; nothing shows for an
  item with no media connection, or for a source/GG.deals link this
  can't work out a URL for.

## [0.65.0] - 2026-07-09

### Added
- New "RAWG + Steam + GG.deals" media source for Settings → Media →
  Source per category. Searches RAWG as normal, but for whichever result
  you pick, also resolves a Steam App ID via RAWG's own store-link data
  for that game (Steam has no search API of its own — this is the only
  way to find an App ID without pasting one in by hand). When the game
  is on Steam, the entry comes in complete in one search: cover, rating,
  length, release date, Steam App ID, and current GG.deals price — the
  same result a Steam Wishlist import gets, just from typing a title
  instead of syncing a wishlist. Falls back to a plain RAWG entry when
  the game isn't listed on Steam. Works for both backlog and Journal
  entries, single-item and bulk sync alike.

## [0.64.0] - 2026-07-09

### Changed
- Backlog's "not yet released" grouping now captures a full release date
  from every source that provides one (RAWG, TMDB, Jikan, AniList,
  MusicBrainz, Google Books — whatever precision each actually gives) and
  uses it for an exact day-level check, instead of only ever knowing the
  year. A game releasing yesterday and one releasing tomorrow, both this
  year, now correctly land on opposite sides of the divider — previously
  both would've been grouped as "unreleased" for the rest of the year.
  Only the year is ever shown anywhere in the UI, same as before; the
  full date is just backing data for this one check. Falls back to
  year-only for manual entries or sources that don't give a full date
  (Open Library).

## [0.63.0] - 2026-07-09

### Added
- Backlog: items with a release year that hasn't passed yet (any
  category, not just games) now get their own divider — "not yet
  released" — sitting just above the dropped divider, same treatment as
  the existing priority/dropped separators. Release info is only ever
  stored as a year, so this is year-granularity: a same-year release
  stays in this group for the rest of that year.

### Changed
- GG.deals price no longer has its own icon or line — it now sits in the
  same row as rating/length/release year, in the same style, both in the
  backlog list and the edit modal.

## [0.62.1] - 2026-07-09

### Fixed
- The backlog list already showed GG.deals price for Steam-synced games,
  but the "Edit backlog item" modal never did, even though it already
  showed rating/length/release year in the same spot — now shows price
  there too, reusing the list's own cache so it's instant if already
  fetched.

## [0.62.0] - 2026-07-09

### Added
- Steam Wishlist import now also enriches each new game with RAWG's
  rating/length/release year (best-effort, top search match by the
  resolved title) alongside the existing Steam cover art and app ID —
  previously these games only ever got a name and cover, missing all the
  metadata a manually-added game normally has.
- A "🎮 Backfill game info from RAWG" button in Settings → Media
  retroactively fills in that same metadata for Steam-sourced backlog
  items that don't have any of it yet (from before this enrichment
  existed, or a lookup that failed at the time) — never touches title,
  cover, or the Steam app ID, and shows a live count of how many still
  need it.

### Fixed
- GG.deals price lookups were calling `api.gg.deals` directly from the
  browser, which — like Steam's own endpoints — has no
  Access-Control-Allow-Origin, so every request silently failed via a
  caught fetch error. Now routed through the same CORS proxy as the rest
  of Steam Wishlist import (`proxy/worker.js` gets a new `/gg-deals`
  route); falls back to a direct call if no proxy URL is configured.

## [0.61.0] - 2026-07-09

### Added
- Steam Wishlist import: a "🔁 Retry unresolved Steam titles" button in
  Settings → Media re-attempts the title lookup for backlog items already
  imported with a placeholder "Steam app <id>" title — a normal re-sync
  can't fix these since they're already in the backlog and no longer show
  up as "new." Updates titles in place, no re-importing or duplicating;
  the button shows a live count and hides once nothing's left to retry.

### Fixed
- Steam Wishlist import: on a large first sync (hundreds of new games),
  Steam's appdetails endpoint would start rate-limiting partway through,
  and every title lookup after that point failed identically, landing as
  a wall of unresolved placeholders. Rate-limited lookups now retry with
  a backoff (up to 3 attempts) before giving up, instead of failing
  immediately on the first 429.

## [0.60.0] - 2026-07-09

### Added
- Steam Wishlist import: a "Check automatically" setting (Never / Every
  day / Every 3 days / Every week / Every month) runs a quiet check on
  app open, at most that often — just a lightweight wishlist fetch
  diffed against your backlog/Journal, no title lookups. If it finds
  new games, a toast tells you how many; it never opens the review
  picker or adds anything on its own, so Sync Steam Wishlist stays the
  only way anything actually gets imported.
- Steam Wishlist import: the review picker now has a "Hide unresolved
  titles (N)" toggle for when a title lookup didn't resolve to a real
  name and just shows "Steam app <id>" — turning it on hides those rows
  and deselects them, so a large batch of unresolved placeholders
  doesn't clutter the review or get imported by accident. They'll be
  tried again on your next sync since they're not in the backlog yet.

## [0.59.3] - 2026-07-09

### Fixed
- Bulk import's duplicate check (used by Steam Wishlist import, and every
  JSON/CSV import) only compared incoming backlog items against your
  existing backlog, not your Journal timeline — so a game already logged
  as finished could still show up as "new" in the review picker if it
  happened to still be on your Steam wishlist. It now also checks the
  Journal by title+category, and by Steam app ID for anything tagged
  mediaSource: "steam", matching what the single-item add form already
  checked for.

## [0.59.2] - 2026-07-08

### Fixed
- Steam Wishlist import: the bulk id->name lookup (`ISteamApps/GetAppList`)
  used to resolve titles turned out to be retired by Valve, and its
  replacement (`IStoreService/GetAppList`) needs a Steam Partner key
  regular users don't have — both dead ends. Titles are now resolved one
  game at a time via the storefront's `appdetails` endpoint instead, with
  a throttled delay between requests to stay under Steam's rate limit and
  a progress readout on the sync button ("Fetching titles… 12/347"). Games
  already in your backlog are now skipped before this lookup runs at all
  (matched by Steam app ID), so repeat syncs only pay this cost for
  genuinely new wishlist additions. A failed individual lookup falls back
  to a placeholder title instead of failing the whole sync. If you already
  deployed the Worker, redeploy it with the updated `proxy/worker.js`.

## [0.59.1] - 2026-07-08

### Fixed
- Steam Wishlist import: the classic `wishlist/profiles/.../wishlistdata/`
  JSON endpoint the proxy originally targeted turned out to be retired by
  Valve — it now just serves the store homepage, which broke the sync
  with a "not valid JSON" error. Switched to the endpoint that replaced
  it (`IWishlistService/GetWishlist`, no API key needed), which only
  returns app IDs — titles are now resolved via Steam's full app list
  (`ISteamApps/GetAppList`, one request, cached in memory for the
  session) instead. If you already deployed the Worker, redeploy it with
  the updated `proxy/worker.js` for this to work.

## [0.59.0] - 2026-07-08

### Added
- Steam Wishlist import: Settings → Media → "Steam Wishlist import" now
  has a proxy URL + SteamID64 field (with a link to find yours) and a
  "Sync Steam Wishlist" button. It pulls your whole wishlist in one
  request through a small CORS proxy you deploy yourself (see
  `proxy/worker.js` and `proxy/README.md`), then routes it through the
  same review picker used everywhere else in the app — nothing is added
  automatically, and titles already in your backlog are hidden by
  default. Imported games get cover art and, once a GG.deals key is set,
  current lowest prices, the same way a manually-entered Steam App ID
  already did.

## [0.58.1] - 2026-07-08

### Fixed
- Version history rows on mobile: the summary text used to sit on the
  same line as the date and Restore button, truncated with an ellipsis
  and wide enough to push the button off-screen. The summary now sits
  on its own line below the date, fully readable, with the date/badge/
  button staying together on one line above it.

## [0.58.0] - 2026-07-08

### Added
- Version history moved into its own Settings tab, and works fully
  offline now — every save is recorded locally (not just as a GitHub
  commit), with a plain-language summary of what changed ("+2 entries,
  edited 1 recurring expense") instead of a bare timestamp. When GitHub
  sync is connected, older saves beyond the local window still fill in
  from its commit log, but it's no longer the only way version history
  works at all.
- Sync between devices now does a real merge instead of one whole
  snapshot silently overwriting another: if you edit LifeLog offline on
  two devices and reconnect, both sets of changes combine automatically
  (new items from both, newer edit wins on anything genuinely
  conflicting, an edit made elsewhere after a local delete is kept
  rather than lost) — you just get a toast summarizing what merged in.
  The old "pick a version to keep" screen still exists, but only for
  genuinely irreconcilable cases now, not routine multi-device sync.

### Fixed
- Renaming a category used to regenerate its internal id, and editing
  an achievement used to lose its original identity entirely (it was
  removed and a new one added) — both were silently invisible before,
  but would have broken the new sync merge, so both now keep a stable
  identity across edits.

## [0.57.1] - 2026-07-07

### Changed
- Finance Summary: the "Recurring vs one-off" card is now just
  "Recurring" — instead of one lumped total for all recurring expenses
  against all one-off ones, it lists each recurring expense's own
  total for the period, largest first.

## [0.57.0] - 2026-07-07

### Added
- Recurring expenses: individual occurrences can now be edited on their
  own — click any generated occurrence (in the Ledger, or in the
  template's own occurrence list) to open a small editor for just that
  date's amount/note, stored as an override without touching the
  template or any other occurrence. Overridden dates show a `↻*` badge
  instead of the usual `↻`, and a "Reset to template" button clears the
  override. Linking past expenses now preserves each one's original
  amount/note as one of these overrides too, instead of flattening it
  to the template's current amount — a bill that changed price over
  time keeps its real history.

## [0.56.0] - 2026-07-07

### Added
- Recurring expenses: a new "🔗 Link past expenses" button in the edit
  modal opens a searchable picker (same review-list style as the
  import screens) over your existing expenses in that category, for
  folding old manually-logged entries — from before the recurring
  expense existed, or a stray duplicate of a period it already covers
  — into the template. Linked entries are removed, and if any predate
  the template's start date, the start date moves back to cover them,
  so that history now shows up as the template's own generated
  occurrences at its current amount/category/note.

## [0.55.1] - 2026-07-07

### Removed
- SteamGridDB as a games source — confirmed on a real device that its
  API is CORS-blocked from browser-side `fetch()` (a "Failed to fetch"
  error), the same dead end as TheGamesDB/OMDb. Pulled the source, its
  API key field, and its dropdown entries back out rather than leave a
  non-functional option in Settings.

## [0.55.0] - 2026-07-07

### Added
- SteamGridDB as a games cover-art source, selectable as a fallback (or
  primary) alongside RAWG. Whether it actually works from a browser is
  unconfirmed — SteamGridDB's CORS support couldn't be verified ahead
  of time, so this ships as a "try it and see" option; every source
  here already fails silently if a fetch is blocked, so there's no
  downside to having it available.

### Changed
- Media sources: the fallback-source dropdown for each category now
  offers every source, not just ones "compatible" with the primary's
  media type — pick whatever you want, including no fallback for
  categories that don't need one (like Movies).

## [0.54.0] - 2026-07-07

### Added
- Media sources: each category can now have a fallback source, tried
  automatically only when the primary source finds no matches for a
  title — no more manually re-picking a different source and searching
  again by hand. Anime/manga can fall back from AniList to a new Jikan
  (MyAnimeList) source, and books can fall back from Open Library to
  Google Books. A fallback is only offered where a second compatible
  source actually exists for that media type, so games and movies/TV
  (currently single-source) show just the one dropdown as before.

## [0.53.0] - 2026-07-07

### Changed
- App lock: Fingerprint/Face ID now always requires a PIN to be set up
  first, as a mandatory fallback — you can no longer set up biometric
  unlock on its own. Removing a PIN that has biometrics attached now
  removes both, since biometric unlock isn't allowed to exist without
  its fallback.
- App lock screen: if a device has both a PIN and Fingerprint/Face ID
  set up, both now show on the same unlock screen (a PIN pad plus a
  "Use Fingerprint / Face ID" button below an "or" divider) instead of
  only one method being available at a time.
- App lock screen: entering the correct PIN now unlocks immediately —
  no need to also press Unlock or hit Enter.

## [0.52.0] - 2026-07-07

### Removed
- Income tracking in Finance is gone — the Type (Expense/Income) field
  on finance entries, the Overview income/expense/net stats, the
  savings-rate stat, and the "Income by category" card have all been
  removed. Every amount now shows as a plain expense (no +/- sign);
  the Overview card is now a single "Expenses" total. Finance CSV
  export no longer has a "Type" column. If your existing data has any
  entries saved with `type: "income"`, they'll be treated as ordinary
  expenses (folded into the same totals) the next time they're saved
  or re-imported — this app only tracks expenses now.

## [0.51.2] - 2026-07-07

### Changed
- Backlog rows: the priority star now sits inline with the title
  instead of on its own line, so the rating/year/length line moves up
  one row — no more wasted vertical space for a single "★".
- Backlog editor: the "★ Prioritize" toggle moved from its own form row
  into a compact star button next to the title field.

## [0.51.1] - 2026-07-07

### Changed
- Backlog priority is now a single "★ Prioritize" toggle instead of a
  1-5 star rating — items are either prioritized or not, no levels.
- The backlog "Dropped" checkbox is now a "Mark as dropped"/"Restore"
  button next to Delete in the backlog editor, instead of a checkbox
  further up the form.
- The bulk-sync button no longer changes its own label to "Syncing…"
  while running — that extra width was pushing the Cancel button onto
  its own line on narrower screens. Live progress ("N/M synced") now
  shows next to the selected-item count instead.

### Fixed
- Bulk sync's Cancel button dropping to its own row on mobile once a
  sync was in progress.

## [0.51.0] - 2026-07-07

### Added
- Backlog items and journal entries now carry a synced "length" for the
  media they're linked to: playtime for games (RAWG), runtime for
  movies, season/episode counts for shows (both via TMDB), and page
  count for books (Open Library/Google Books) — shown alongside the
  existing rating/year line wherever a cover is shown.
- Journal entries can now be moved back to the backlog: a "Move to
  backlog" button next to Delete in the entry editor, the reverse of
  the existing "✓ Done" button that moves a backlog item into the log.

## [0.50.0] - 2026-07-07

### Added
- Finance Summary got five additions: a savings-rate stat on the
  Overview card, a new "Income by category" breakdown (income had no
  breakdown at all before), a real "By month" card with a year-tab
  picker showing actual signed monthly totals (replacing the old flat
  "yearly total ÷ 12" average), a "Recurring vs one-off" split, and a
  "Top expenses" card listing the 5 largest transactions in range.
- The category breakdown cards (expense and income) now show a
  transaction count on hover, same as the Journal Stats category card.

## [0.49.2] - 2026-07-06

### Changed
- Renamed the Finance tab formerly called "Timeline" to "Ledger" — both
  the Journal and Finance sections had a tab named "Timeline", which was
  ambiguous in references outside the nav itself (e.g. Settings, TODO).

## [0.49.1] - 2026-07-06

### Changed
- Moved Currency back under Appearance (it had just moved to Data in the
  previous Settings reorg).
- Trimmed a lot of repetitive Settings copy: dropped the redundant
  "(this device)" tag on Local file, merged Theme/Font's identical
  hints into one line under "Look", cut duplicate "this device only"
  phrasing from Force layout/Cover art/App lock, and shortened several
  other hints.
- The "browser doesn't support saving to a file" message no longer
  singles out Brave by name — it's now phrased as "some browsers" with
  the fix as a bullet point, matching the style of other multi-point hints.
- On mobile, the Journal Timeline tab now sits one position to the right
  in the bottom nav (swapped with Stats) instead of being the leftmost tab.

## [0.49.0] - 2026-07-06

### Changed
- Reorganized Settings: merged the History tab into Data (as a "Version
  history" section alongside storage backend and GitHub sync settings),
  moved Currency from Appearance into Data, combined Theme and Font into
  one "Look" section, and merged Privacy's "App lock"/"Unlock method" and
  Media's "API keys"/"Source per category" into single sections with
  subheadings — 6 tabs down to 5, and every tab's sections now group more
  tightly related controls together instead of listing loosely-related
  ones as peers.

## [0.48.1] - 2026-07-06

### Changed
- Backlog entries now get a divider between prioritized and unprioritized
  items within a category, the same way dropped items already get one.
- Entries/backlog items with no cover art (or a broken cover URL) now show
  a small icon on a background tinted to their category's color, instead
  of a blank box.
- Selecting a category in the filter bar now highlights it with the same
  solid accent pill used for selected years, instead of tinting the pill
  with that category's own color.

## [0.48.0] - 2026-07-05

### Added
- Media sync now strips a trailing "S1"/"Season 1"/"B1"/"Book 1" style
  marker from the title before searching, so entries you tag with your
  own season/book number (e.g. "Breaking Bad S1") still find a match —
  it falls back to the untouched title if the stripped search comes up
  empty, and only the search query is affected, never the saved title.

### Changed
- Gave the sync status line under the logo a bit more breathing room
  from "LifeLog" and trimmed the excess empty space the header was
  reserving below it.

## [0.47.2] - 2026-07-05

### Changed
- Moved the sync status text from a floating pill under the Settings
  button to plain text under the LifeLog logo on the left — the pill
  look is gone and the header now reserves real space for it, so it no
  longer overlaps the filter bar underneath.

## [0.47.1] - 2026-07-05

### Fixed
- The sync status text was making the Settings button drop onto its own
  line on mobile — it's now absolutely positioned below the button
  instead of stacked in normal flow, so it no longer affects the
  header's wrapping.

## [0.47.0] - 2026-07-05

### Added
- Backlog now keeps the current category's header pinned under the top bar
  while you scroll it on mobile, same as the Timeline's sticky year/month
  headers.
- Timeline and Backlog rows with no cover art (or a cover that fails to
  load) now show an empty placeholder in its place, so every row in a
  list is the same height instead of the covered ones standing taller.

### Fixed
- Renaming an entry or backlog item no longer disconnects its synced
  media — the cover/rating/summary link now only clears via the explicit
  "✕ Unsync" button.
- Picking a match from the "🔄 Sync" search button now sticks the same
  way a title-suggestion pick already did, so editing the title right
  afterward doesn't immediately undo it.

## [0.46.1] - 2026-07-05

### Changed
- Moved the sync status indicator (the storage-status LED) out of the
  filter bar and up into the top bar, in a small section right under the
  Settings button — same spot on both desktop and mobile.

## [0.46.0] - 2026-07-05

### Changed
- Settings → Appearance → Cover art: the separate "Show cover art in
  Timeline/Backlog" toggles are gone — pick "None" in the Timeline/Backlog
  cover size dropdown instead, so each view has one control instead of two.
- Removed the "Enable media enrichment on this device" toggle — it was
  redundant with the per-category source dropdowns in the Media tab
  (now always visible), which are the only on/off switch: set a category
  to "None" there to stop fetching metadata for it.

## [0.45.0] - 2026-07-05

### Added
- Bulk edit for Timeline entries now has a "Sync" action, matching
  Backlog — re-fetches cover art and metadata for every selected entry
  from its category's configured media source.
- Settings → Appearance → Cover art: independent "Timeline cover size"
  and "Backlog cover size" dropdowns (Small/Big). Previously Timeline
  covers were always small and Backlog covers always big with no way to
  change either; defaults match the prior look so nothing changes until
  you pick something else.

## [0.44.3] - 2026-07-05

### Fixed
- The bulk-edit action bar could fail to show up, or show up in the
  wrong place, on the Timeline/Backlog/Finance views: the view-switch
  fade-in animation left a `transform` applied to the content area even
  after finishing (a CSS animation fill-mode quirk), which turned it
  into a positioning container for the bar's `position: fixed` — so it
  floated relative to the content box instead of being pinned to the
  bottom of the screen. The animation class is now cleared once it ends.
- Adding an entry (or any other in-view change, e.g. a filter toggle)
  reset the scroll position back to the top every time. Rebuilding the
  view's content on every render briefly collapses the page's height,
  and browsers don't restore the scroll position once content grows back
  — it's now explicitly restored for in-view re-renders, while switching
  views (which should reset to the top) is unaffected.
- Long-pressing an entry's title text to enter bulk-edit mode blocked
  selecting/copying that text. Long-pressing the title now selects the
  text as before; long-pressing anywhere else on the row (category chip,
  badge, padding) still enters bulk mode.

## [0.44.2] - 2026-07-05

### Fixed
- Bulk editing wasn't entering select mode at all on touch devices —
  the long-press was losing the race against the browser's native
  text-selection/callout gesture on the row text. Rows now disable
  text selection so the custom long-press handler gets a clean shot.
- Bulk editing: tapping a row's own checkbox toggled it and then
  immediately toggled it back, because the click event bubbled up to
  the row's click handler after the checkbox's pointerdown handler had
  already applied the change. Selecting/deselecting entries now sticks.

## [0.44.1] - 2026-07-05

### Fixed
- The `?v=` cache-busting query string on `index.html`'s script/stylesheet
  tags hadn't been bumped since v0.40.0 — returning visitors' browsers kept
  serving that old cached JS/CSS after every deploy since, even though the
  server had the new files. Now synced to the app version again.

## [0.44.0] - 2026-07-04

### Added
- Journal Timeline entries now show cover art (not just Backlog), with a
  Settings → Appearance → "Cover art" toggle to turn it on/off; Backlog
  covers got a matching show/hide toggle in the same section.

### Changed
- Mobile bottom nav is slightly taller and now has a subtle drop shadow
  above it, for more visual separation from the content.

## [0.43.0] - 2026-07-04

### Changed
- Mobile bottom nav is now a persistent bar showing all 5 views (Timeline,
  Stats, Backlog, Finance Timeline, Finance Summary) with icon + label at
  once, instead of a collapsed "current view" pill you had to tap open
  first — one tap to switch views instead of two.

## [0.42.0] - 2026-07-04

### Added
- Rich first-run empty states for Timeline, Backlog, and Finance — an icon
  badge, title, body copy, a primary "add" action, and a hint line, instead
  of a single plain sentence.
- Lock screen now has an on-screen numeric keypad with animated PIN-progress
  dots and a shake animation on a wrong PIN, alongside the existing PIN
  field (typing still works for keyboard/desktop users).
- Mobile bottom nav now shows a small icon next to each view's label (in the
  expanded drawer and the collapsed current-view pill).
- Import review picker: a tinted callout with a live count for "N new
  categories found," and "already added" now renders as a bordered badge.
- Settings tabs and the main view now fade in on switch instead of snapping.
- Finance Overview numbers (income/expenses/net) are now color-coded
  green/red/neutral, and Stats/Finance totals count up instead of snapping
  to their new value.

### Changed
- Reconciled the app's color variables onto a two-layer token system
  (surfaces/text/accent/status), fixing several cross-theme contrast bugs:
  accent-filled buttons/tabs used hardcoded white text that was unreadable
  on Nord's light cyan and Dracula's light violet; category filter chips
  used hardcoded white text that was invisible on the Light theme's white
  background; the "By year" stat charts were hardcoded to the old default
  blue instead of following the active theme's accent; Dracula's
  success/warning colors now use its own palette instead of a generic hex
  shared with every theme.
- Mobile content padding tightened to 14px (was inheriting the desktop
  22px/20px), and the month/backlog "+" quick-add button is slightly larger
  on mobile for an easier tap target.

## [0.41.0] - 2026-07-03

### Added
- Backlog items can now be marked "Dropped" (no longer plan to finish
  it) from the Add/Edit backlog modal. Dropped items sink to the bottom
  of their category section, below a separator, and show dimmed with a
  strikethrough title so they're clearly out of the active queue without
  having to delete them.

## [0.40.0] - 2026-07-02

### Added
- Backlog items now have a "Priority" star rating (separate from the
  external critic rating pulled from RAWG/TMDB) — set it in the Add/Edit
  backlog modal, and higher-priority items float to the top of their
  category section so you can see what to tackle first at a glance.
- A "+" quick-add button on each Backlog category section header, same
  as the one on each Timeline month card, for adding directly into that
  category.

### Changed
- Star rating pickers (journal entry rating, backlog priority) now show
  a distinct hover color from the selected/filled color, so it's clearer
  which stars are already chosen versus just under the cursor. Backlog
  priority stars use their own amber color scheme matching the priority
  badge shown on backlog rows, instead of the blue used for entry
  ratings.

## [0.39.0] - 2026-06-25

### Added
- Adding a backlog item now checks whether that title already exists —
  either as another backlog item (duplicate) or as an entry already in
  your journal timeline (already logged). Matches show up in the title
  suggestion dropdown ("📋 Already in backlog" / "✓ Logged ×N · last
  MMM YYYY"), and typing the exact title shows an informational banner
  ("This title is already in your backlog / already logged in your
  timeline") — purely a heads-up, it doesn't block saving.

## [0.38.0] - 2026-06-25

### Added
- Adding a journal entry now also checks your backlog for a matching
  title, not just previous entries. Matching backlog items show up in
  the title suggestion dropdown (tagged "📋 In backlog"); picking one, or
  just typing the exact backlog title, links the entry to it and shows a
  banner confirming it'll be removed from the backlog when you save —
  with a "✕ Don't remove" button to opt out. The existing "✓ Done" button
  on backlog rows now shows the same banner instead of removing silently.

## [0.37.1] - 2026-06-25

### Fixed
- Theme, font, timeline layout and force-layout now apply immediately on
  load instead of after the data finishes loading, removing the brief
  flash of the default look on every page load/reload.

## [0.37.0] - 2026-06-25

### Changed
- Repositioned the global Add and Settings buttons so they don't compete
  for attention: Add is now a floating "+" button anchored to the
  bottom-right corner on every layout, and Settings moved into its own
  spot in the header corner, away from Add and the view tabs.

## [0.36.0] - 2026-06-25

### Added
- Settings → Appearance → "Theme" lets you pick a color scheme: Default,
  Light, Nord, or Dracula. Device-local, not synced.

## [0.35.0] - 2026-06-25

### Added
- Settings → Appearance → "Force layout" lets you pin the app to Mobile
  or PC layout on this device regardless of actual screen size (or leave
  it on "None" for automatic). Useful for previewing the other layout, or
  for pinning one in place on an in-between-sized screen. Device-local,
  not synced.

## [0.34.1] - 2026-06-25

### Fixed
- Finance timeline entries now show the category pill on the left
  (before the title), matching the Journal entry layout instead of
  having it sit between the title and the amount.

## [0.34.0] - 2026-06-24

### Added
- Each month panel (Journal Timeline and Finance) now has a "+" button
  in the top right for quick-adding an entry directly to that month.
- Bulk edit (long-press to select) now also works on Finance entries:
  move to category or delete. Recurring occurrences aren't selectable —
  edit those through the recurring expense itself.
- Bulk edit's month header now has a "select all" checkbox so you can
  select every entry in that month at once, on both Journal and Finance.
- Each Finance month card shows a running total (income minus expenses)
  at the bottom.

## [0.33.0] - 2026-06-24

### Changed
- Finance timeline entries now look like Journal entries: title on the
  left, a colored pill-shaped category chip on the right, and the amount
  staying at the far right. The per-entry date is no longer shown (the
  month card it's grouped under already conveys that).

## [0.32.0] - 2026-06-24

### Changed
- Finance timeline now matches the Journal timeline: entries are grouped
  into year blocks with month cards, with the same sticky year/month
  headers on mobile. Ad-hoc "yearly" entries (no real month) are bucketed
  into a trailing "Yearly" card instead of being mixed into a month.
- Recurring expense edit modal now lists every occurrence it has
  generated so far.
- "Stop repeating" is replaced by a single "Delete" action: it removes
  the recurring template (so no new occurrences are generated) but first
  saves every occurrence it already produced as real finance entries, so
  none of that history disappears.

## [0.31.0] - 2026-06-24

### Changed
- "Add category" and "Add finance category" are no longer in the top
  "+ Add" menu. Instead, a "+" pill at the end of the Categories filter
  row (Journal and Finance) opens the same add-category modal.
- Every category dropdown (Entry, Backlog, Finance entry, Recurring
  expense) now has a trailing "+ Add new category…" option. Picking it
  opens the add-category modal inline and returns you to the form you
  were filling out — with the new category selected on save, or your
  prior selection restored on cancel.

## [0.30.1] - 2026-06-24

### Changed
- Year/category filter pills are now all padded out to the width of the
  widest one in their group, so they line up evenly instead of each
  hugging its own text. Pill text is also always white now, regardless
  of selected state.

## [0.30.0] - 2026-06-24

### Added
- Bulk editing (move to category, delete) for Journal Timeline entries,
  matching the existing Backlog bulk-edit mechanism.

### Changed
- Bulk mode (Timeline and Backlog) is now entered by long-pressing a row
  instead of a separate "☑ Select" button — works for touch and mouse
  alike. The bulk action bar now always stays visible while bulk mode is
  active, even with nothing selected, since Cancel is the only way out.

## [0.29.0] - 2026-06-24

### Changed
- Journal Timeline entry rows now show the category as a small colored
  chip in front of the title, instead of a thin color bar plus faint
  trailing text. Easier to scan which category an entry belongs to at a
  glance, and reuses the same chip style as the category filters.

## [0.28.2] - 2026-06-24

### Fixed
- Hairline gap that could appear between the sticky year and month headers
  in Timeline on mobile, caused by rounding the measured header height to
  a whole pixel; now measured with sub-pixel precision.

## [0.28.1] - 2026-06-24

### Changed
- Timeline year and month headers got more vertical padding, and month
  headers now have a separator line below them to set them apart from the
  entries underneath.

## [0.28.0] - 2026-06-24

### Added
- Sticky year/month headers in the Timeline view on mobile (≤720px). While
  scrolling, the year and month you're currently in stay pinned near the
  top of the screen instead of scrolling away, so it's easier to tell where
  you are in a long timeline. Desktop's multi-column grid is unaffected.

## [0.27.0] - 2026-06-24

### Removed
- Journal "Categories" tab. Editing a category now happens via the ✎
  button on its filter chip, same as Finance categories — no separate tab
  needed. Per-category entry counts (previously shown there) already live
  in journal Stats.

### Changed
- Category reordering (the old tab's ▲/▼ buttons) was dropped along with
  the tab, so journal categories now behave like Finance categories:
  add/edit/delete only, ordered by creation.

## [0.26.0] - 2026-06-23

### Added
- Settings → History tab: browse your last ~20 saves (for GitHub-synced
  data) and restore one with a click. Restoring loads that version's data
  and saves it forward as a new commit — nothing in GitHub's history is
  ever deleted or rewritten. Requires GitHub sync; other backends show an
  explanatory message pointing to the Data tab.

## [0.25.2] - 2026-06-23

### Changed
- Renamed the Finance "Entries" tab to "Timeline", mirroring Journal's
  own Timeline tab.
- Restyled the Journal/Finance tab group headers: each header now
  carries its own divider as part of the same element (a vertical rule
  on desktop, flanking horizontal rules on the mobile dropdown) instead
  of a separate separator element next to plain text.

## [0.25.1] - 2026-06-23

### Changed
- Renamed the "Finance" and "Finance Stats" tabs to "Entries" and
  "Summary" — the new "Finance" group header already says it, so the
  tab labels no longer repeat it (matching Journal's Timeline/Categories/
  Stats/Backlog, none of which repeat "Journal").

## [0.25.0] - 2026-06-23

### Changed
- View tabs are now grouped under "Journal" (Timeline, Categories, Stats,
  Backlog) and "Finance" (Finance, Finance Stats) headers, on both the
  desktop tab bar and the mobile dropdown menu — matching the same
  Journal/Finance grouping already used in Settings → Import / Export.

## [0.24.0] - 2026-06-23

### Added
- Recurring expenses: add a weekly, monthly, or yearly recurring expense
  (Add menu → Add recurring expense) and it automatically appears in the
  Finance list and stats up through today, marked with a ↻ badge. Nothing
  is stored per-occurrence — occurrences are computed on the fly from the
  template, so editing the template (amount, category, note) updates every
  past and future occurrence at once. Stop a recurring expense to keep its
  history but halt future occurrences.
- Centralized import/export in Settings → Import / Export: Journal data
  (Timeline, Categories, Backlog) and Finance data (entries, categories,
  recurring expenses) each now support both JSON and CSV export/import,
  alongside the existing full-backup JSON.
- Every import (full backup, Journal, Finance) now goes through the same
  review screen used by Finance CSV import: pick individual items,
  bulk-toggle whole years/months on or off with one click, and opt in to
  any new categories found in the file before anything is added.

### Changed
- Removed the old entries-only "Export CSV" button in favor of the
  Journal/Finance-scoped export buttons above.

## [0.23.0] - 2026-06-22

### Added
- Finance CSV import now opens a checkbox preview instead of importing
  everything immediately: review each entry, uncheck any you don't want,
  and a "Show entries already in your data" toggle lets you reveal (and,
  if you choose, deliberately re-import) rows that match an existing
  entry. Nothing is force-reimported unless you check it yourself.
- New Export Finance CSV… button (Settings → Import / Export) opens the
  same checkbox picker to choose exactly which Finance entries to
  include in the exported CSV.

## [0.22.1] - 2026-06-22

### Fixed
- Finance CSV import dropped real transactions that had no note (e.g.
  routine fuel fill-ups logged with just an amount). The importer now
  identifies redundant summary rows (category totals, grand total,
  per-month average) by their row label instead of by blank notes, so
  genuine transactions without a note are imported correctly.

## [0.22.0] - 2026-06-22

### Added
- Currency setting (Settings → Appearance): choose between ILS, USD,
  EUR, and GBP — controls the symbol shown on all Finance amounts and
  syncs across devices.

### Changed
- Merged the "Storage" and "Sync" Settings tabs into a single "Data" tab.
- Renamed the "Backup" Settings tab to "Import / Export".

## [0.21.2] - 2026-06-22

### Changed
- Added a visual divider in the "+ Add" menu between the
  media/lifelog entries (Entry, Achievement, Category, Backlog) and the
  finance entries (Finance entry, Finance category).

## [0.21.1] - 2026-06-22

### Fixed
- Finance CSV import always reported "Nothing new to import" on real
  spreadsheet exports — it read transaction columns at the wrong offset
  (off by one), so every real line item's Note cell came back blank and
  got skipped. Also broadened the redundant-row exclusion: the importer
  now correctly skips category-totals, grand-total, and per-month-average
  rows (previously only month-totals rows were excluded), preventing
  those from being wrongly imported as phantom yearly expenses.

## [0.21.0] - 2026-06-19

### Added
- Yearly expenses: a finance entry can now be tied to a year only, with no
  specific month — toggle "Yearly expense" in the Add/Edit Finance Entry
  form to swap the Date field for a Year field (Type is forced to
  Expense). Yearly expenses show up in their year's group in the Finance
  list tagged "· yearly" and roll into the Finance Stats by-year totals
  like any other expense.
- Settings → Backup is now split into "General data" (Export/Import JSON,
  Export CSV — unchanged) and a new "Finance data" section with an
  "Import Finance CSV…" button that reads the yearly pivot-report format
  exported from the source spreadsheet: it pulls real line items out of
  the 12-month transaction grid (skipping the redundant totals/category
  summary rows), defaults their date to the 1st of the month, and turns
  any trailing one-off big purchase (no month, just a year-level amount +
  label) into a yearly expense. Duplicate entries are skipped on re-import.

### Fixed
- Importing a JSON backup never merged finance entries or finance
  categories, so re-importing a full backup silently dropped all finance
  data. Import JSON now merges finance data the same way it already
  merged entries/backlog/categories, with the same duplicate-skipping
  behavior.

## [0.20.0] - 2026-06-19

### Added
- Finance logging: two new tabs, "Finance" and "Finance Stats", visually
  separated from the media/lifelog tabs by a divider. Log income/expense
  entries with date, amount, category, and an optional note; entries are
  filterable by year and category using the same chip filters as the
  Timeline view. Categories are seeded with 7 defaults (Entertainment,
  Food, Fuel, Clothing, Health, Smoking, Other) and are fully editable/
  deletable like any category. Finance Stats shows income/expense/net
  totals, per-category and per-year breakdowns, and a per-month average
  per year. Amounts are formatted as ₪ (Israeli New Shekel).

## [0.19.0] - 2026-06-19

### Changed
- Replaced the "Steam" media source's title search with manual Steam App ID
  entry — Steam's storesearch API has no CORS allowance for browser
  requests, so it could never actually return results (confirmed via
  testing: every search failed with "Failed to fetch"). Categories set to
  "Steam" now show a Steam App ID field instead of the search box; paste
  the ID from the game's store URL (`store.steampowered.com/app/<id>/…`)
  and the cover art is pulled directly from Steam's CDN. GG.deals price
  lookups are unaffected — they already worked from the App ID, not a
  search result.

## [0.18.2] - 2026-06-19

### Fixed
- The service worker intercepted *every* fetch, including calls to RAWG,
  TMDB, Steam, GG.deals, etc., and silently served the app's own
  `index.html` whenever the real request failed (e.g. a CORS block) —
  turning a real network error into a fake 200 OK full of HTML, which
  broke JSON parsing and masked the actual failure reason behind a
  confusing "Unexpected token '<'" error. The service worker now only
  ever touches this app's own files; third-party requests are untouched
  and fail honestly.

## [0.18.1] - 2026-06-19

### Fixed
- Syncing via Steam or fetching GG.deals prices that failed (bad key, rate
  limit, or a browser CORS block) silently showed "No matches found" or
  nothing at all, with no way to tell why short of opening devtools. Sync
  toasts and the price lookup now include the actual failure reason.

## [0.18.0] - 2026-06-18

### Added
- New "Steam" media source for the Games category: syncing a backlog game
  auto-resolves its Steam App ID via Steam's store search, the same flow
  as RAWG/TMDB/etc.
- New GG.deals API key field in Settings → Media. With a key set, backlog
  cards for games synced via Steam show a current lowest-price badge
  (best of retail/keyshop price, sourced from GG.deals).

## [0.17.0] - 2026-06-18

### Changed
- Settings → Media → API keys (RAWG, TMDB) now sync across your devices
  too, like the category-source assignments — paste a key once and it's
  available everywhere, instead of re-entering it on every device.
  Existing local keys are carried over to the synced copy automatically.

## [0.16.0] - 2026-06-18

### Changed
- Settings → Media: the per-category source assignments (which API each
  category uses) now sync across your devices like the rest of your data,
  so you don't have to redo them on every device. API keys still stay in
  this browser only, as before.
- The "Enable media enrichment" toggle moved to Settings → Appearance and
  is now explicitly per-device — each device decides independently
  whether to use the (now-synced) category assignments, e.g. to skip
  fetching on a phone's mobile data while keeping it on at home. Existing
  setups carry their current on/off state and category assignments over
  automatically.

## [0.15.1] - 2026-06-18

### Fixed
- Pairing a new device via the one-link/QR setup could wipe a GitHub-synced
  log: the link-based connect seeded GitHub with this (new, empty) device's
  data as a fallback whenever it couldn't confirm a file already existed at
  the configured path/branch — which could silently overwrite real data on
  a transient API hiccup or branch mismatch. Pairing now only ever joins an
  existing sync target; if it can't find one, it shows an error instead of
  creating/overwriting anything. (Connecting GitHub manually from Settings
  is unaffected — that flow already asks before overwriting either side.)

### Changed
- Lock screen's "Forgot PIN? Reset this device" now requires typing "reset"
  in a follow-up prompt, in addition to the existing confirmation dialog,
  before it wipes this device's local data.

## [0.15.0] - 2026-06-18

### Added
- Settings → Privacy → App lock: a "Stay unlocked for" option (off / 1 / 5 /
  15 minutes / 1 hour) skips the PIN/biometric prompt on this device if you
  already unlocked within that window — covers refreshing the page or
  reopening the app without locking again immediately. Defaults to "Always
  require unlock" so existing app-lock setups are unaffected unless you
  opt in.

## [0.14.0] - 2026-06-18

### Added
- Long-pressing a backlog item (touch devices) now enters bulk-select mode
  with that item pre-selected, as a faster alternative to the "☑ Select"
  toolbar button.
- Backlog now lays out category sections in a responsive grid, like
  Timeline's month-cards — on wide screens, multiple categories sit
  side-by-side instead of always stacking in a single centered column.

### Fixed
- Bulk-select drag-to-paint (press a checkbox and drag across others to
  select/deselect a run) was unreliable on mobile: every checkbox toggled
  mid-drag triggered a full re-render, which could detach the element the
  touch gesture started on and cause the browser to cancel it early. The
  drag now updates checkboxes directly during the gesture and only
  re-renders once it ends.

## [0.13.0] - 2026-06-18

### Changed
- Media sync (cover art, year, summary, rating) is no longer fetched
  automatically while typing a title in the entry/backlog modal. Instead, a
  "🔄" button next to the Title field looks it up on demand, and picking a
  result no longer overwrites the title you typed — it only attaches the
  metadata. A "Synced via [source]" label (with an "✕ Unsync" option) shows
  inside the form under the title once something's attached. Local
  suggestions from your own previously-logged titles are unaffected — typing
  still surfaces and auto-fills those as before.

### Added
- Backlog bulk select: a "🔄 Sync" button in the bulk action bar syncs all
  selected items at once, auto-picking the top match for each (no per-item
  review, since syncing many items individually would defeat the purpose).

## [0.12.1] - 2026-06-18

### Added
- Backlog bulk select: press and drag across checkboxes to select (or
  deselect) a run of items in one motion instead of tapping each one.

## [0.12.0] - 2026-06-18

### Added
- Bulk editing in Backlog: a "☑ Select" toggle above the list reveals a
  checkbox on every item plus a "select all" checkbox on each category
  header. With items selected, a sticky bar lets you move them all to a
  different category or delete them all at once. (Timeline may get the
  same treatment later; Categories and Stats don't need it.)

## [0.11.0] - 2026-06-18

### Added
- Three new media enrichment sources (Settings → Media), all free and requiring
  no API key: **AniList** for anime and manga (better title/cover matching
  than TMDB's general TV search), **Google Books** for books (often better
  cover art and summaries than Open Library), and **MusicBrainz** for a new
  Music/Albums category. Assign any of these per category alongside the
  existing RAWG/TMDB/Open Library sources.

### Changed
- Renamed the "TMDB (TV / anime)" category-source option to "TMDB (TV)" now
  that AniList is available and a better fit for anime/manga.

## [0.10.2] - 2026-06-18

### Fixed
- App lock "Forgot PIN?" reset (added in 0.10.1) only removed the
  PIN/fingerprint requirement and left the data sitting there — meaning
  anyone without the PIN could bypass the lock for free by clicking reset.
  It now wipes this device's local copy of the data and disconnects
  GitHub/the local file when resetting; if either was connected, their
  actual contents are untouched and reconnecting in Settings afterward
  restores everything, otherwise the wipe is permanent. The button is now
  labeled "Forgot PIN? Reset this device" to reflect this.

## [0.10.1] - 2026-06-17

### Added
- App lock screen: a "Forgot PIN? Reset app lock" option clears the
  PIN/fingerprint requirement on that device without touching your data
  (the lock is stored separately from your data, so this can't lose
  anything) — covers a forgotten PIN or unavailable biometric.

## [0.10.0] - 2026-06-17

### Added
- Privacy → App lock: optionally require a PIN or your device's
  fingerprint/Face ID (via WebAuthn) to open LifeLog. This is a per-device
  setting — it's stored locally and never synced to GitHub or a backup
  file, so each device can have its own PIN/biometric (or none at all).
  Note this locks access to the app on this device; it doesn't encrypt the
  underlying data.

## [0.9.5.11] - 2026-06-17

### Changed
- Settings panel box is slightly taller for more breathing room.

## [0.9.5.10] - 2026-06-17

### Fixed
- Settings panel height was driven by the longest tab (Sync, Media) — so
  every tab, even short ones like Backup, inherited a scrollbar sized to
  content it didn't have. The panel now sizes itself to the shorter,
  similarly-sized tabs (Storage/Backup/Appearance); Sync and Media scroll
  within themselves only when their own content actually needs it, and the
  modal no longer resizes when switching tabs.

### Changed
- Settings tab row (Storage/Sync/Backup/Appearance/Media) is now centered
  instead of left-aligned.

## [0.9.5.9] - 2026-06-17

### Fixed
- Settings: the version tag ("LifeLog vX.Y.Z") now stays pinned at the
  bottom of the modal instead of scrolling away with the tab content.
- Settings: tabs whose content fits within the modal no longer show a
  scrollbar — only a tab whose content genuinely exceeds the available
  height scrolls (previously every tab inherited scrollability driven by
  the tallest tab, Sync).

## [0.9.5.8] - 2026-06-17

### Changed
- Settings tab panels now size themselves to their actual content
  instead of using fixed/measured heights — more robust and self-correcting
  if content changes later, while still keeping all 5 tabs the same height
  so switching tabs doesn't resize the modal.

### Fixed
- Modals (Settings and others) no longer let background page scroll leak
  through when their content doesn't need to scroll — the background is
  now locked while any modal is open.

## [0.9.5.7] - 2026-06-17

### Changed
- Settings tabs no longer use one flat tight squeeze across the whole
  mobile range — spacing now eases in gradually with screen width, so
  common phones (390-430px) get comfortable spacing instead of looking
  "snapped together", while only genuinely narrow screens (≤350px) get
  the tightest sizing.
- All Settings tab panels (Storage/Sync/Backup/Appearance/Media) now
  share the same minimum height, so switching tabs no longer
  resizes/jumps the modal.

## [0.9.5.6] - 2026-06-17

### Changed
- Settings tab row (Storage/Sync/Backup/Appearance/Media) now fits on a
  single line on narrow screens instead of scrolling — tabs shrink
  slightly to fit, no more side-scrolling. Also added more breathing room
  between modal headers and their content so the close button doesn't
  feel cramped against what's below it.

## [0.9.5.5] - 2026-06-17

### Fixed
- Settings tab row (Storage/Sync/Backup/Appearance/Media) no longer shows a
  visible scrollbar when the tabs overflow on narrow screens — it still
  scrolls, just without the ugly scrollbar track.

## [0.9.5.4] - 2026-06-16

### Fixed
- Settings → Backup says importing a JSON file "merges with your current
  data — it does not replace it", but it actually replaced everything.
  Import now does what the label says: new entries, backlog items,
  categories, and achievements are added, exact duplicates are skipped, and
  nothing existing is removed or overwritten.

## [0.9.5.3] - 2026-06-16

### Added
- Filter bar: clicking the "Years" or "Categories" label selects all chips;
  clicking again when everything is already selected deselects all.

### Changed
- Backlog: the category header and its items now share a single bordered
  panel instead of two separate boxes.
- Backlog: plain (no-cover) items no longer show a category-colored bar —
  redundant with the section's color dot.

## [0.9.5.2] - 2026-06-16

### Changed
- Backlog: items are grouped under a bordered category panel (same style as
  the Categories tab), so the per-item category label was removed — it was
  redundant with the section header.
- Opening Add/Edit for an entry, achievement, category, or backlog item no
  longer auto-focuses the first field, so it won't pop the on-screen
  keyboard on mobile.
- Backlog edit modal now shows the fetched cover, rating, year, and summary
  (when the item has them), matching what's shown on the backlog card.

## [0.9.5.1] - 2026-06-16

### Fixed
- A previous edit had introduced smart/curly quotes as string delimiters in
  `renderBacklog()`, causing a `SyntaxError` that silently broke the entire
  app (blank screen, nothing loads). Fixed.
- Script/style tags and the service-worker cache name are now versioned, so
  a deploy is no longer at risk of serving a stale cached copy of the app
  code from the browser. Going forward, small fixes bump the version with a
  trailing `.0`/`.1` etc. so you can confirm a new build loaded from the
  version shown at the bottom of Settings.

## [0.9.5] - 2026-06-16

### Added
- **Media enrichment** (opt-in via Settings → Media): while typing a title in the entry or
  backlog modal, LifeLog can fetch cover art, release year, summary, and external ratings
  from third-party APIs and display enriched autocomplete suggestions with thumbnails.
  - **RAWG** for games, **TMDB** for movies and TV/anime, **Open Library** for books (no
    key required). API keys are stored in this browser only — never synced.
  - Per-category source mapping: each category can be assigned an API source (or none).
  - Cover art is shown in the **entry edit modal** header when an entry has one.
  - **Backlog cards** with a cover image display a rich layout: poster, rating, release year,
    and a 2-line summary.
  - Re-entries inherit the cover art from the most recent logged instance automatically,
    without an extra API call.

## [0.9.4] - 2026-06-16

### Added
- The app now remembers which tab you had open and how far you had scrolled.
  Refreshing the page or returning to it later brings you back to the same
  view and scroll position (stored in `localStorage`, per device).

## [0.9.3] - 2026-06-16

### Added
- **Activity heatmap** in Stats: a month-level calendar grid (rows = years newest-first,
  columns = Jan → Dec) coloured by entry count. Hovering a cell shows the exact count and
  period. Always reflects the full unfiltered log so the overall activity pattern is visible
  regardless of active category/year filters.
- **Year in Review** in Stats: year-selector pills default to the most recent year; shows
  total entries, unique title count, best month, top-5 categories (bar chart), most-repeated
  titles, and achievements logged that year.

## [0.9.2] - 2026-06-16

### Fixed
- Settings: removed spurious vertical scrollbar from the tab navigation bar.
- Settings: rewrote descriptions in all four panels (Storage, Sync, Backup,
  Appearance) with clearer language; Appearance now uses bullet points.
- Stats: hovering a category bar row now shows the unique title count with a
  small "unique" label beneath it, making the number self-explanatory.
- Bottom bar (mobile): removed the ▾ arrow icon from the active-view button.
- Bottom bar (mobile): the view-switcher popup now sizes and anchors itself
  to the active-view button instead of spanning full screen width.
- Filter bar: "Years" and "Categories" labels now share a fixed min-width so
  filter chips start at the same indent on every row.

## [0.9.1] - 2026-06-15

### Fixed
- Mobile bottom nav: tapping the active view (e.g. "Timeline ▾") no longer
  hides its button and reshows it in the popup menu. The button now stays in
  place, and the menu that opens above it lists only the other views.

## [0.9.0] - 2026-06-15

### Changed
- Settings is now organized into four tabs — Storage, Sync, Backup, and
  Appearance — instead of two. The old "Cloud sync" section (which mixed
  GitHub connection setup, device pairing via QR code, and sync-polling
  frequency) is now split into separate "Cloud sync", "Share with another
  device", and "Sync frequency" sections under the new Sync tab.

## [0.8.0] - 2026-06-15

### Added
- The sync status indicator now shows when a save didn't reach GitHub or your
  local file backup ("unsynced changes, will sync when online"), and keeps
  showing it across reloads until it's resolved.
- Pending saves are automatically retried as soon as the connection comes
  back or the tab regains focus — no need to make another edit to re-trigger
  a sync.
- Settings → Data → Cloud sync: a "Check for updates from other devices"
  option (off / 10s / 30s / 1 min / 5 min) periodically polls GitHub while
  connected and pulls in changes saved from another device automatically.

## [0.7.0] - 2026-06-15

### Added
- Rating and notes are now available when *adding* a new entry too, not
  just when editing one.
- Notes field for backlog items, so you can jot down why something's on
  your list.
- Notes field for achievements, for extra details about how you got there.

## [0.6.0] - 2026-06-15

### Added
- Rating and notes for entries: when editing an existing entry, give it a
  1-5 star rating and an optional note/review, shown below the other
  fields. Rated entries show their stars on the Timeline and Categories
  views.

## [0.5.0] - 2026-06-15

### Added
- When adding/editing an entry, typing a title now suggests matching titles
  you've logged before (with how many times and when you last logged it).
  Picking one fills in the exact title and category — handy for rewatches,
  replays, or rereads.
- Stats: a new "Most repeated" card lists titles you've logged more than
  once, ordered by how many times.

## [0.4.0] - 2026-06-15

### Added
- Font choice in Settings → Visual: pick Default (system), Serif, Monospace,
  or Rounded. Applies throughout the app and is remembered on this device.

### Changed
- Mobile bottom bar now shows only the active tab (e.g. "Timeline ▾");
  tapping it opens a menu with the other views, and tapping a view or
  outside the menu closes it.
- The `+ Add` and ⚙ Settings buttons are accent-colored again on both
  desktop and mobile.

## [0.3.0] - 2026-06-15

### Added
- New "Backlog" tab for things you want to watch, play, or read later.
  Add items via "+ Add" → "Add to backlog", then click "✓ Done" on an item
  to move it into your log (opens the Add entry form pre-filled with its
  title and category).

## [0.2.2] - 2026-06-15

### Changed
- Timeline layout (month-card min/max width, in Settings → Visual) is now
  stored locally on this device instead of syncing with the rest of your
  data — each device can have its own preferred layout. Existing synced
  values are migrated to this device automatically on first load.

## [0.2.1] - 2026-06-15

### Changed
- Categories tab: the expand arrow now sits to the right of the category
  name instead of between the color dot and the name.
- The "Oldest first / Newest first" month-order toggle moved out of the
  filter bar (where it showed even on Categories/Stats) into its own
  toolbar above the Timeline.

### Fixed
- Year achievements that are numerous or have long text no longer overflow
  or break the timeline layout — they now wrap onto multiple lines.

## [0.2.0] - 2026-06-15

### Added
- On load, if GitHub, the connected local file, and this browser's cache
  hold data saved at different times, show a picker listing each version
  with its save time and entry count so you can choose which one to keep.
  The chosen version is then copied to all the other connected targets.

## [0.1.0] - 2026-06-15

### Added
- Version label ("LifeLog vX.Y.Z") at the bottom of Settings, so you can
  confirm which build is currently loaded after a deploy.

### Changed
- Taller mobile bottom navigation bar with more breathing room.
- The `+ Add` and ⚙ Settings buttons now use the same neutral color on
  both desktop and mobile (previously Add was accent-colored).
