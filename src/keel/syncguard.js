// keel: what a sync checks before it believes this device, on
// window.Keel.syncguard (and module.exports in Node). Both come from
// Waypage: a library read as empty after an update looked like every clip
// deleted, and sync began deleting them everywhere; and an older release
// writing a file dropped the parts it didn't know.
//
//   const G = Keel.syncguard;
//   G.missing({ base, here, there })     // ids both sides had, gone here, still there
//   G.tooMany(ids.length, base.length)   // a share too big to take for deletions unasked
//   G.guardMissing({ base, here, there, allow })  // throws { kind: "missing", ids, of }
//   G.guardFormat(need, mine, app)       // throws { kind: "tooold", need, app }
//
// base, here and there are iterables of ids. `there` left out means the
// other side still has all of base. The format is a whole number the synced
// file carries, raised only by a change an older release can't sync with
// safely; one that isn't there is 1. An app calls guardFormat before it
// merges or writes, and never writes a lower number than it read. The merge,
// the words and what the person is asked stay in each app; its errors have
// a `kind`, as github.js's do.
(function () {
  function missing({ base, here, there }) {
    const mine = new Set(here || []), theirs = there == null ? null : new Set(there);
    return [...new Set(base || [])].filter((id) => !mine.has(id) && (!theirs || theirs.has(id)));
  }

  // From 10 on when it's a quarter of what was there, and 100 whatever the
  // size: fewer is an ordinary clear-out.
  const tooMany = (n, of) => n >= 100 || (n >= 10 && n * 4 >= of);

  function fail(message, more) { return Object.assign(new Error(message), more); }

  // `allow`: how many the person has said may go (0 or nothing: ask).
  function guardMissing({ base, here, there, allow = 0 }) {
    const all = new Set(base || []);
    const ids = missing({ base: all, here, there });
    if (!tooMany(ids.length, all.size) || ids.length <= allow) return;
    throw fail(ids.length + " of " + all.size + " synced items are missing on this device", { kind: "missing", ids, of: all.size });
  }

  const formatOf = (v) => (Number.isInteger(v) && v > 0 ? v : 1);
  function guardFormat(need, mine, app) {
    if (formatOf(need) <= mine) return;
    throw fail("synced data is format " + need + ", this app reads up to " + mine,
      { kind: "tooold", need, app: typeof app === "string" ? app.slice(0, 20) : "" });
  }

  const api = { missing, tooMany, guardMissing, formatOf, guardFormat };
  if (typeof window !== "undefined") { window.Keel = window.Keel || {}; window.Keel.syncguard = api; }
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})();
