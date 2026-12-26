// keel: the link that connects another device to the same sync, on
// window.Keel.setupLink. The connection is after the address's #, which a
// browser never sends to the server:
//   https://<the web copy>/#t=<token>&o=<owner>&r=<repo>&p=<path>&b=<branch>
// Only the token is always there; each app leaves out what it can work out.
//
//   L.make(base, { token, owner, repo, path, branch })  the link, null without a token
//   L.read(text)   the connection in a link, a scanned code or an address's #:
//                  { token, owner, repo, path, branch } ("" where not given), or null
//   L.take(to)     this page's own: undefined when it wasn't opened from one,
//                  else what read() gives (null: a link cut short). The token
//                  leaves the address bar and the history first; `to` is the
//                  # to leave instead ("" for none)
//
// The app asks before it connects from take(): a link is something anyone
// can send, and one of theirs would put this device's data in their repo.
(function () {
  const FIELDS = { token: "t", owner: "o", repo: "r", path: "p", branch: "b" };

  function make(base, conn) {
    if (!conn || !conn.token) return null;
    return base + "#" + Object.entries(FIELDS).filter(([k]) => conn[k]).map(([k, q]) => q + "=" + encodeURIComponent(conn[k])).join("&");
  }
  function read(text) {
    const m = /#(\S*)/.exec(String(text || ""));
    if (!m) return null;
    const q = new URLSearchParams(m[1]);
    const conn = Object.fromEntries(Object.entries(FIELDS).map(([k, p]) => [k, (q.get(p) || "").trim()]));
    return conn.token ? conn : null;
  }
  function take(to = "") {
    const hash = location.hash;
    if (!/^#(\S*&)?t=/.test(hash)) return undefined;
    history.replaceState(history.state, "", location.pathname + location.search + to);
    return read(hash);
  }

  window.Keel = window.Keel || {};
  window.Keel.setupLink = { make, read, take };
})();
