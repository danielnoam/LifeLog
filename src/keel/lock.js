// keel: what an app lock's strength rests on, on window.Keel.lock: how the
// passcode is kept (a slow, salted hash), how it's checked, and the wait
// after wrong ones. The screen, fingerprint or face, when it locks and what
// "forgot it" does are each app's, and so is where the record is stored.
//
//   const L = Keel.lock.create({ read, write, how, iterations });
//     read()          the app's record, or null when no passcode is set:
//                     { hash, salt, how, iter, len, fails, until }
//     write(changes)  keeps those fields of it, before it returns
//     how             the way new ones are hashed: "pbkdf2" (the salt's hex
//                     read as bytes) or "pbkdf2-text" (the salt as text)
//     iterations      PBKDF2's count for new ones
//   L.can            whether this page can hash at all (https or an app)
//   await L.set(code)      a new passcode, with a new salt
//   await L.check(code)    "ok", "wrong" or "wait" (not looked at: too many
//                          wrong ones). A wrong one counts, a right one clears
//   L.complete(code)       as long as the passcode is, so an app may check it
//                          with no button. False while its length isn't known
//                          (a record from before `len`): check() only when
//                          asked to, since every check that fails counts
//   L.waitLeft()           ms until the next try
//
// A record is checked the way it was made, whatever the app now makes. One
// from the old single SHA-256 ("sha256-text"), or with fewer iterations, is
// made again on the next right passcode, the one moment it's in hand.
// An app that raises `iterations` has to have shipped a version that stores
// and reads `iter` first: going back to one that doesn't would lock the
// person out.
(function () {
  const FREE_TRIES = 5, WAIT_MS = 30000, WAIT_MAX = 15 * 60000;
  const hex = (buf) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");
  const bytes = (h) => new Uint8Array((h.match(/../g) || []).map((x) => parseInt(x, 16)));

  async function hash(code, { salt, how, iter }) {
    const enc = new TextEncoder();
    if (how === "sha256-text") return hex(await crypto.subtle.digest("SHA-256", enc.encode(salt + ":" + code)));
    if (how !== "pbkdf2" && how !== "pbkdf2-text") throw new Error("lock: unknown hash " + how);
    const key = await crypto.subtle.importKey("raw", enc.encode(code), "PBKDF2", false, ["deriveBits"]);
    return hex(await crypto.subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt: how === "pbkdf2" ? bytes(salt) : enc.encode(salt), iterations: iter }, key, 256));
  }
  function same(a, b) {
    let diff = a.length ^ b.length;
    for (let i = 0; i < a.length && i < b.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
    return diff === 0;
  }

  function create({ read, write, how = "pbkdf2", iterations = 210000 }) {
    let turn = Promise.resolve();
    const waitLeft = () => { const r = read(); return Math.max(0, ((r && r.until) || 0) - Date.now()); };
    async function made(code) {
      const salt = hex(crypto.getRandomValues(new Uint8Array(16)));
      return { hash: await hash(code, { salt, how, iter: iterations }), salt, how, iter: iterations, len: code.length };
    }
    async function set(code) { write({ ...(await made(code)), fails: 0, until: 0 }); }
    async function look(code) {
      const r = read();
      if (!r) return "ok";
      if (waitLeft()) return "wait";
      if (!same(await hash(code, r), r.hash)) {
        const fails = (r.fails || 0) + 1;
        write({ fails, until: fails < FREE_TRIES ? 0 : Date.now() + Math.min(WAIT_MAX, WAIT_MS * 2 ** (fails - FREE_TRIES)) });
        return "wrong";
      }
      const old = r.how === "sha256-text" || r.iter < iterations;
      write({ ...(old ? await made(code) : { len: code.length }), fails: 0, until: 0 });
      return "ok";
    }
    // One at a time, so tries sent together still count one by one.
    const check = (code) => (turn = turn.catch(() => {}).then(() => look(code)));
    const complete = (code) => { const r = read(); return !!(r && r.len && code.length === r.len); };
    return { can: !!(window.crypto && crypto.subtle), set, check, complete, waitLeft };
  }

  window.Keel = window.Keel || {};
  window.Keel.lock = { create };
})();
