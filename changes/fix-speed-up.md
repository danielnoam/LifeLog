### Changed
- Faster on every platform: a save no longer reads back all 40 past saves kept for History, and checking what changed takes about half the time.
- Covers are fetched once, shrunk to the size they're shown and kept on the device, instead of decoding the full-size art (up to 600×900) for a 48px row. A cover from a site that doesn't allow this shows as before.
- A long Backlog list draws in about 110ms instead of 280: rows off screen wait until they come near, and icons are built once.
- Windows: the app loads its code as one file instead of about seventy, so it opens sooner.
