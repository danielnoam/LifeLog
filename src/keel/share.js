// keel: things out of the app, on window.Keel.share. Load it after
// platform.js. The phone apps need the Share and Filesystem plugins: their
// WebView does nothing with a download link.
//
//   S.can                    whether there is a share sheet here
//   await S.send({ title, text, url, files, dialogTitle })
//                            the share sheet. `files` are uris of files the app
//                            wrote (phones only). True once shown, also when it's
//                            put away; false where there is none
//   await S.save(name, data, { type, base64, dialogTitle })
//                            a file for the person: a phone's share sheet, the
//                            desktop app's Save dialog (Tauri's dialog and fs
//                            plugins), a browser's download. `data` is text, a
//                            Blob, or with base64 a binary file's bytes in it.
//                            "shared", "saved", "cancelled" or "downloaded"
//
// Putting the sheet or the dialog away is a choice, not an error. Anything
// else that goes wrong is thrown, for the app to say in its own words.
(function () {
  const K = window.Keel.platform;
  const nav = typeof navigator === "object" && navigator ? navigator : {};
  const putAway = (e) => /cancel|abort/i.test(String((e && (e.name + " " + e.message)) || e));
  // Three bytes are four letters of base64, so pieces cut there join up.
  const PIECE = 3 * 256 * 1024;

  async function send(what) {
    const SH = K.plugin("Share");
    try {
      if (SH) await SH.share(what);
      else if (nav.share && !what.files) {
        const { title, text, url } = what;
        await nav.share({ ...(title && { title }), ...(text && { text }), ...(url && { url }) });
      } else return false;
    } catch (e) { if (!putAway(e)) throw e; }
    return true;
  }

  const base64Of = (blob) => new Promise((ok, no) => {
    const r = new FileReader();
    r.onload = () => ok(String(r.result).split(",")[1] || "");
    r.onerror = () => no(r.error);
    r.readAsDataURL(blob);
  });
  const bytesOf = (b64) => Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));

  async function toCache(FS, name, data, base64) {
    // The name may be a person's own words: no folders in it.
    const path = name.replace(/[\\/:*?"<>|\u0000-\u001f]/g, "-").replace(/^\.+/, "") || "file";
    const file = { path, directory: "CACHE" };
    if (!(data instanceof Blob)) return (await FS.writeFile(base64 ? { ...file, data } : { ...file, data, encoding: "utf8" })).uri;
    const { uri } = await FS.writeFile({ ...file, data: await base64Of(data.slice(0, PIECE)) });
    for (let i = PIECE; i < data.size; i += PIECE) await FS.appendFile({ ...file, data: await base64Of(data.slice(i, i + PIECE)) });
    return uri;
  }

  async function saveOnDesktop({ dialog, fs }, name, data, base64) {
    const ext = (/\.([A-Za-z0-9]+)$/.exec(name) || [])[1];
    const where = await dialog.save({ defaultPath: name, filters: ext ? [{ name: ext.toUpperCase(), extensions: [ext] }] : [] });
    if (!where) return "cancelled";
    if (data instanceof Blob) await fs.writeFile(where, new Uint8Array(await data.arrayBuffer()));
    else if (base64) await fs.writeFile(where, bytesOf(data));
    else await fs.writeTextFile(where, String(data));
    return "saved";
  }

  async function save(name, data, { type = "text/plain", base64 = false, dialogTitle } = {}) {
    const FS = K.plugin("Filesystem");
    if (FS && K.plugin("Share")) {
      await send({ title: name, files: [await toCache(FS, name, data, base64)], dialogTitle: dialogTitle || name });
      return "shared";
    }
    if (K.desktop && K.tauri.dialog && K.tauri.fs) return saveOnDesktop(K.tauri, name, data, base64);
    const blob = data instanceof Blob ? data : new Blob([base64 ? bytesOf(data) : data], { type });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = name;
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 10000);
    return "downloaded";
  }

  window.Keel.share = { can: !!(K.plugin("Share") || nav.share), send, save };
})();
