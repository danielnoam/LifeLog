// keel: the app's own copy for the phone's Google backup, on
// window.Keel.phoneBackup. Android only; everywhere else it does nothing.
//
// Android's backup takes whole files, so it can't leave a token out of the
// WebView's storage. With "phoneBackup" in keel.config.json,
// tools/android-manifest.js lets it take only the folders named there and
// files/keel-backup/, never the WebView's storage. This file writes that
// copy: what the app says is worth keeping, with its secrets already out.
//
//   const B = Keel.phoneBackup.create({ key, read });
//     key      localStorage's mark that this install has looked for a copy.
//              On a new phone it's missing, since storage isn't carried
//     read     () => a JSON value (or a promise of one), WITHOUT TOKENS,
//              PASSWORDS OR KEYS; null leaves the last copy as it is
//   B.on       whether there is a phone backup here
//   B.find()   a new install's copy from the old phone, or null. The app
//              puts it back, then calls done(). Until then save() does
//              nothing, so an empty app never writes over the copy
//   B.done()   the copy is taken, or not wanted
//   B.save()   writes the copy when it changed; call it as the app is hidden
//   B.forget() deletes it, for the app's own Erase: otherwise the next start
//              would bring everything back
//
// Google keeps 25 MB per app, the named folders included. Over that it
// backs up nothing and tells no one.
(function () {
  const PATH = "keel-backup/copy.json", NEXT = "keel-backup/next.json", DIR = "DATA";
  const missing = (e) => /0008|not exist/i.test(String((e && e.code) || "") + " " + String((e && e.message) || e));

  function create({ key, read }) {
    const K = window.Keel.platform;
    const FS = K.os === "android" ? K.plugin("Filesystem") : null;
    let last = null, over = false, busy = Promise.resolve();
    const settled = () => { try { return localStorage.getItem(key) !== null; } catch (e) { return false; } };
    const done = () => { try { localStorage.setItem(key, "1"); } catch (e) { /* looked for again next time */ } };

    // One file's JSON; undefined when it isn't there or was cut short.
    async function open(path) {
      let text;
      try { text = (await FS.readFile({ path, directory: DIR, encoding: "utf8" })).data; }
      catch (e) { if (missing(e)) return undefined; throw e; }
      try { return JSON.parse(text); } catch (e) { return undefined; }
    }

    async function find() {
      if (!FS || settled()) return null;
      let doc;
      // Unreadable for another reason: left unsettled, so the next start
      // tries again and nothing is written over it.
      try { doc = await open(PATH); if (doc === undefined) doc = await open(NEXT); }
      catch (e) { console.warn("phone backup: couldn't read the copy", e); return null; }
      if (doc === undefined || doc === null) { done(); return null; }
      return doc;
    }

    function save() {
      if (!FS || over) return Promise.resolve(false);
      return (busy = busy.then(async () => {
        if (over || !settled()) return false;
        const doc = await read();
        if (doc === null || doc === undefined) return false;
        const text = JSON.stringify(doc);
        if (text === last || over) return false;
        // Written beside, then moved over: Android may stop the app at any
        // point to take the backup.
        await FS.writeFile({ path: NEXT, data: text, directory: DIR, encoding: "utf8", recursive: true });
        await FS.deleteFile({ path: PATH, directory: DIR }).catch((e) => { if (!missing(e)) throw e; });
        await FS.rename({ from: NEXT, to: PATH, directory: DIR, toDirectory: DIR });
        last = text;
        return true;
      }).catch((e) => { console.warn("phone backup: the copy wasn't written", e); return false; }));
    }

    async function forget() {
      over = true;
      if (!FS) return;
      await busy;
      for (const path of [PATH, NEXT]) await FS.deleteFile({ path, directory: DIR }).catch((e) => { if (!missing(e)) throw e; });
    }

    return { on: !!FS, find, done, save, forget };
  }

  window.Keel = window.Keel || {};
  window.Keel.phoneBackup = { create };
})();
