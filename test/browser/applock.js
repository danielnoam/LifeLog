// The app lock, whose hashing, check and wait are keel's (src/keel/lock.js)
// since the version after 0.331.0. A PIN someone set before that has to
// open the app as it did, and one set or upgraded since has to open for the
// version before, or going back a version would lock them out: the only way
// past the lock erases this device. The old code's own hash is `oldHash`.
const nodeCrypto = require("crypto");
const { chromium, BASE, tally, forgetCopy } = require("./harness");
const { check, done } = tally();

const KEY = "lifelog-privacy-v1";
const SALT = "00112233445566778899aabbccddeeff";
const oldHash = (pin, salt) => nodeCrypto.pbkdf2Sync(pin, salt, 150000, 32, "sha256").toString("hex");
const base = { enabled: true, graceMinutes: 0, lastUnlockAt: 0, credentialId: null };
const v262 = (pin) => ({ ...base, pinSalt: SALT, pinKdf: "pbkdf2", pinHash: oldHash(pin, SALT), fails: 0, lockedUntil: 0 });
const v100 = (pin) => ({ ...base, pinSalt: "abcd", pinHash: nodeCrypto.createHash("sha256").update("abcd:" + pin).digest("hex") });

(async () => {
  const browser = await chromium.launch();
  const errs = [];
  const open = async (privacy, hash = "") => {
    const ctx = await browser.newContext({ viewport: { width: 400, height: 850 }, serviceWorkers: "block" });
    const page = await ctx.newPage();
    page.on("pageerror", (e) => errs.push("pageerror: " + e.message));
    const asked = [];
    await page.route("https://api.github.com/**", (r) => { asked.push(r.request().headers().authorization); return r.fulfill({ status: 401, contentType: "application/json", body: '{"message":"Bad credentials"}' }); });
    await page.goto(BASE + "/", { waitUntil: "load" });
    await forgetCopy(page);
    await page.evaluate(([k, p]) => { localStorage.clear(); localStorage.setItem(k, JSON.stringify(p)); }, [KEY, privacy]);
    await page.goto("about:blank");
    await page.goto(BASE + "/" + hash, { waitUntil: "load" });
    await page.waitForSelector("#lockScreen:not([hidden])");
    const saved = () => page.evaluate((k) => JSON.parse(localStorage.getItem(k)), KEY);
    const type = async (pin) => { for (const d of pin) await page.click(`#lockKeypad [data-key="${d}"]`); };
    const opens = () => page.waitForSelector("#lockScreen", { state: "hidden", timeout: 5000 }).then(() => true, () => false);
    const refused = (n) => page.waitForFunction(([k, n]) => JSON.parse(localStorage.getItem(k)).fails === n, [KEY, n], { timeout: 5000 }).then(() => true, () => false);
    return { ctx, page, saved, type, opens, refused, asked };
  };

  const up = (a) => a.page.isVisible("#lockScreen");

  for (const [name, make, pin] of [["set since 0.262.0", v262, "482913"], ["set before 0.262.0", v100, "1234"]]) {
    const a = await open(make(pin));
    await a.type(pin.slice(0, 4));
    check(`a PIN ${name}: nothing typed counts before Unlock while its length isn't known`, ((await a.saved()).fails || 0) === 0);
    await a.type(pin.slice(4));
    await a.page.press("#lockPinInput", "Enter");
    check(`a PIN ${name} opens the app`, await a.opens());
    const now = await a.saved();
    check("and it's kept so the version before opens it too", now.pinKdf === "pbkdf2" && now.pinHash === oldHash(pin, now.pinSalt), now);
    await a.page.reload({ waitUntil: "load" });
    await a.page.waitForSelector("#lockScreen:not([hidden])");
    await a.type(pin);
    check("from then on the last digit opens it, without Unlock", await a.opens());
    await a.ctx.close();
  }

  {
    // Four taps and Delete used to be a guess nobody counted.
    const p = { ...v262("4829"), pinIter: 150000 };
    p.pinLen = { n: 4, of: p.pinHash.slice(0, 16) };
    const a = await open(p);
    for (let i = 1; i <= 5; i++) { await a.type("000" + i); check(`wrong PIN ${i} counts as it's typed`, await a.refused(i)); }
    check("the fifth starts the wait", await a.page.waitForFunction(() => document.querySelector("#lockPinInput").disabled && /Too many tries/.test(document.querySelector("#lockError").textContent)).then(() => true, () => false));
    await a.page.reload({ waitUntil: "load" });
    await a.page.waitForSelector("#lockScreen:not([hidden])");
    check("a reload doesn't start it over", await a.page.evaluate(() => document.querySelector("#lockPinInput").disabled));
    await a.page.evaluate((k) => { const p = JSON.parse(localStorage.getItem(k)); p.lockedUntil = 0; localStorage.setItem(k, JSON.stringify(p)); }, KEY);
    await a.page.reload({ waitUntil: "load" });
    await a.page.waitForSelector("#lockScreen:not([hidden])");
    await a.type("4829");
    check("once it's over the right one opens it and clears the count", (await a.opens()) && (await a.saved()).fails === 0);
    await a.ctx.close();
  }

  {
    // An older version changed the PIN to a longer one and left pinLen.
    const a = await open({ ...v262("482913"), pinIter: 150000, pinLen: { n: 4, of: "another hash's16" } });
    await a.type("482913");
    await a.page.press("#lockPinInput", "Enter");
    check("a length left over from another PIN is ignored", (await a.opens()) && (await a.saved()).pinLen.n === 6);

    await a.page.evaluate(() => document.querySelector("#settingsBtn").click());
    await a.page.click('.srow[data-page="lock"]');
    await a.page.click("#setPinBtn");
    check("Change PIN asks for the current one first", await up(a) && await a.page.isHidden("#privacyPinForm"));
    check("with no way round it: no fingerprint, no reset, and a Cancel", await a.page.isHidden("#lockBioBtn") && await a.page.isHidden("#lockResetBtn") && await a.page.isVisible("#lockCancelBtn"));
    await a.type("482913");
    await a.page.waitForSelector("#privacyPinForm:not([hidden])");
    check("the right one opens the form, with the cursor in it", !(await up(a)) && await a.page.evaluate(() => document.activeElement.id === "newPin"));
    await a.page.fill("#newPin", "77777");
    await a.page.fill("#confirmPin", "77777");
    await a.page.click("#savePinBtn");
    await a.page.waitForFunction(([k, old]) => JSON.parse(localStorage.getItem(k)).pinHash !== old, [KEY, oldHash("482913", SALT)]);
    const now = await a.saved();
    check("Change PIN keeps the new one the same way, with a new salt", now.pinHash === oldHash("77777", now.pinSalt) && now.pinSalt !== SALT && now.pinLen.n === 5, now);
    await a.page.reload({ waitUntil: "load" });
    await a.page.waitForSelector("#lockScreen:not([hidden])");
    await a.type("77777");
    check("and it opens the app", await a.opens());
    await a.ctx.close();
  }

  {
    // Settings, in the hands of someone who doesn't know the PIN.
    const a = await open({ ...v262("4829"), credentialId: "x", bioOnOpen: false });
    const same = async () => { const p = await a.saved(); return p.enabled && p.pinHash === oldHash("4829", SALT) && p.credentialId === "x"; };
    check("the lock itself has no Cancel", await a.page.isHidden("#lockCancelBtn") && await a.page.isVisible("#lockResetBtn"));
    await a.type("4829");
    await a.page.press("#lockPinInput", "Enter");
    await a.opens();
    a.page.on("dialog", (d) => d.accept());
    await a.page.evaluate(() => document.querySelector("#settingsBtn").click());
    await a.page.click('.srow[data-page="lock"]');

    await a.page.click("#removePinBtn");
    check("Remove PIN asks for it", await up(a) && await same());
    await a.type("0000");
    check("a wrong one counts towards the lock's own wait", await a.refused(1));
    check("and removes nothing", await up(a) && await same());
    await a.page.keyboard.press("Tab");
    check("Tab stays on the keypad", await a.page.evaluate(() => !!document.activeElement.closest("#lockScreen")));
    await a.page.keyboard.press("Escape");
    check("Escape goes back to Settings, with the PIN still set", !(await up(a)) && await a.page.isVisible("#removePinBtn") && await same());

    await a.page.click("#privacyEnabled");
    check("turning Require unlock off asks for it", await up(a) && await same());
    await a.page.click("#lockCancelBtn");
    check("and Cancel leaves it on", await a.page.isChecked("#privacyEnabled") && await same());

    // Put away with the keypad up: Cancel mustn't be a way past the lock.
    await a.page.click("#setPinBtn");
    await a.page.evaluate(() => {
      const set = (v) => { Object.defineProperty(document, "visibilityState", { configurable: true, get: () => v }); document.dispatchEvent(new Event("visibilitychange")); };
      const now = Date.now;
      set("hidden");
      Date.now = () => now() + 6 * 60000;
      set("visible");
      Date.now = now;
    });
    check("put away long enough, the lock takes over from it", await up(a) && await a.page.isHidden("#lockCancelBtn"));
    await a.page.keyboard.press("Escape");
    await a.page.evaluate(() => document.querySelector("#setPinBtn").click());
    check("and Settings underneath can't bring the Cancel back", await up(a) && await a.page.isHidden("#lockCancelBtn") && await a.page.isHidden("#privacyPinForm"));
    await a.type("4829");
    await a.opens();

    // The form, once allowed, doesn't stay open for whoever comes next.
    if (await a.page.isHidden("#settingsModal")) await a.page.evaluate(() => document.querySelector("#settingsBtn").click());
    if (await a.page.isHidden("#setPinBtn")) await a.page.click('.srow[data-page="lock"]');
    await a.page.click("#setPinBtn");
    await a.type("4829");
    await a.page.waitForSelector("#privacyPinForm:not([hidden])");
    await a.page.evaluate(() => { document.querySelector("#closeSettingsBtn").click(); });
    await a.page.evaluate(() => document.querySelector("#settingsBtn").click());
    check("closing Settings shuts the new PIN's form", await a.page.evaluate(() => document.querySelector("#privacyPinForm").hidden));
    if (await a.page.isHidden("#setPinBtn")) await a.page.click('.srow[data-page="lock"]');

    await a.page.click("#privacyEnabled");
    await a.type("4829");
    await a.opens();
    check("the right PIN turns Require unlock off", await a.page.waitForFunction((k) => JSON.parse(localStorage.getItem(k)).enabled === false, KEY).then(() => true, () => false) && !(await a.page.isChecked("#privacyEnabled")));
    await a.page.click("#removePinBtn");
    await a.type("4829");
    await a.opens();
    const now = await a.saved();
    check("and removes the PIN, the fingerprint with it", !now.pinHash && !now.credentialId && !now.enabled, now);
    await a.page.click("#setPinBtn");
    check("setting a first PIN asks for nothing", !(await up(a)) && await a.page.isVisible("#privacyPinForm"));
    await a.ctx.close();
  }

  {
    const a = await open(v262("4829"), "#t=ghp_someone&o=them&r=theirs");
    check("a setup link's token is out of the address while the lock is up", await a.page.evaluate(() => location.hash === ""));
    const said = new Promise((r) => a.page.once("dialog", (d) => { r(d.message()); d.dismiss(); }));
    await a.type("4829");
    await a.page.press("#lockPinInput", "Enter");
    check("it asks before it connects, naming the repo", /them\/theirs/.test(await said));
    await a.opens();
    check("and saying no sends nothing", a.asked.length === 0 && (await a.page.evaluate(() => localStorage.getItem("lifelog-github-v1"))) === null, a.asked);
    await a.ctx.close();
  }

  {
    const a = await open(v262("4829"));
    await a.page.evaluate(() => localStorage.setItem("lifelog.lang", "he"));
    await a.page.reload({ waitUntil: "load" });
    await a.page.waitForSelector("#lockScreen:not([hidden])");
    await a.type("4");
    const at = await a.page.evaluate(() => {
      const x = (s) => document.querySelector(s).getBoundingClientRect().x;
      return { dir: document.documentElement.dir, one: x('#lockKeypad [data-key="1"]'), three: x('#lockKeypad [data-key="3"]'), first: x("#lockPinDots .filled"), last: x("#lockPinDots span:last-child") };
    });
    check("in Hebrew the keypad still runs 1 2 3 from the left, and the dots fill that way", at.dir === "rtl" && at.one < at.three && at.first < at.last, at);
    await a.ctx.close();
  }

  await browser.close();
  done(errs);
})();
