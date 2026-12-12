### Fixed
- Imports match titles loosely, so a Steam wishlist game you already added from RAWG, IGDB or SteamGridDB under a slightly different spelling ("BIOSHOCK™ Remastered" and "Bioshock: Remastered") shows as already in your backlog instead of being added again. Titles in Hebrew or other scripts still match exactly.
- Wishlist games take Steam's own cover address and genres, so newer games whose art moved on Steam's side no longer come in without a cover.
- Renaming a category now moves the connections that import into it (Steam wishlist and played games, AniList, Stremio, Hardcover). Before, the Steam wishlist kept the old name and its next sync made that category again, filled with games you already had.
- A Steam sync whose category no longer exists asks you to choose one instead of making it, and Settings → Connections → Steam says "Pick a category to start" rather than showing the first category as if it were chosen.
- With a SteamGridDB key set, a wishlist game Steam can't describe (Steam limiting requests used to leave "Steam app 12345") or gave no banner for takes its name and portrait cover from SteamGridDB.
