### Fixed
- Steam wishlist sync no longer looks up every game again each time. A game already in your backlog is asked about only while it's missing its name, cover, release or description (genres, rating and length kept it "unfinished" forever before), and what each lookup found is kept on this device for a month, or a week for games not out yet, so games you skipped aren't looked up again either. A repeat sync of a big wishlist now takes seconds instead of minutes.
- Games the wishlist sync adds now get their genres from RAWG.
- The wishlist sync asks RAWG while it asks Steam about the next game, and only slows down once Steam says it's being asked too often, instead of pausing before every game.
