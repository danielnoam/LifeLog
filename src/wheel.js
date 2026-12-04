// LifeLog — the random wheel: a canvas spinner inside the Backlog's Pick
// sheet (0.296.0; it was a sheet of its own), on its Wheel tab since the
// 2026-12 rework. Each slice is a title, sized by its share of the odds,
// so a title you keep passing on is a thinner slice. My list, the wheel of
// options you typed yourself, went in the same rework. Self-contained apart
// from the usual app plumbing handed in by init(ctx).
(function () {
  const i18n = (typeof window === "object" && window.i18n) || require("./language.js");
  let $, prefersReducedMotion;

  function init(ctx) {
    ({ $, prefersReducedMotion } = ctx);
  }

  // Past this many slices the labels stop being readable at phone width, so
  // a longer list is sampled down to this rather than drawn as a barcode.
  const MAX_SEGMENTS = 12;
  const SPIN_MS = 4200;

  // Segments currently on the wheel: { label, color, weight, passes, data }.
  // `weight` is the slice's share of the odds and `shown` the share it's
  // drawn at, which eases toward it when a pass changes the weight.
  // `data` is whatever the caller wants back in onResult.
  let segments = [];
  let angle = 0;          // current wheel rotation, radians
  let spinning = false;
  let winner = null;
  let onResult = null;    // told about the landed segment, if anyone asked
  let onSpin = null;      // told when a spin starts
  let beforeSpin = null;  // asked first, so a pass can reweigh before the draw
  // Bumped by every open and close, so an animation still in flight when the
  // wheel is put away (the sheet closed, or switched source mid-spin) drops
  // out instead of turning the wheel the next mount put up.
  let spinToken = 0;

  // Label ink per slice: the category ramp runs from deep red to pale lime,
  // and white on the lime end is unreadable. `dim` accounts for the shade
  // laid over every other slice below.
  function labelInk(hex, dim) {
    const m = /^#([0-9a-f]{6})$/i.exec(String(hex).trim());
    if (!m) return { fill: "#fff", shadow: "rgba(0,0,0,.55)" };
    const n = parseInt(m[1], 16);
    const lum = (0.2126 * ((n >> 16) & 255) + 0.7152 * ((n >> 8) & 255) + 0.0722 * (n & 255)) * dim;
    return lum > 150
      ? { fill: "#141821", shadow: "rgba(255,255,255,.45)" }
      : { fill: "#fff", shadow: "rgba(0,0,0,.55)" };
  }

  // ---------- drawing ----------
  // The canvas is sized from its own laid-out width every paint: the modal is
  // fluid, and a backing store fixed at open time would blur on rotate.
  function canvasSize(cv) {
    const dpr = window.devicePixelRatio || 1;
    const css = Math.max(160, Math.round(cv.clientWidth || 280));
    const px = Math.round(css * dpr);
    // Both dimensions, every time: a canvas defaults to 300×150, so a stage
    // that happens to land on a 300px width would otherwise keep the 150px
    // backing store and draw the wheel stretched to half height.
    if (cv.width !== px || cv.height !== px) { cv.width = px; cv.height = px; }
    return { css, dpr };
  }

  // Cut a label down to what fits the slice's radial run, ellipsis included,
  // rather than letting it run out over the rim.
  function fitLabel(ctx, text, maxWidth) {
    if (ctx.measureText(text).width <= maxWidth) return text;
    let out = text;
    while (out.length > 1 && ctx.measureText(out + "…").width > maxWidth) out = out.slice(0, -1);
    return out + "…";
  }

  function draw() {
    const cv = $("#wheelCanvas");
    if (!cv) return;
    const { css, dpr } = canvasSize(cv);
    const ctx = cv.getContext("2d");
    const r = (css / 2) - 5;
    // A ring rather than a pie: the hub used to sit on top of the point where
    // every wedge meets, which is the busiest part of the drawing and the one
    // place a label can't go anyway.
    const hole = Math.max(34, r * 0.30);
    const varOf = (name, fallback) =>
      getComputedStyle(document.documentElement).getPropertyValue(name).trim() || fallback;
    const surface = varOf("--bg-elev", "#1a1f29");
    const edge = varOf("--border-strong", "#39424f");
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, css, css);
    ctx.save();
    ctx.translate(css / 2, css / 2);
    ctx.rotate(angle);

    const n = segments.length;
    if (!n) { ctx.restore(); return; }
    const arcs = layout("shown");

    ctx.font = "600 " + Math.max(10, Math.min(15, Math.round(css / 22))) + "px system-ui, sans-serif";
    ctx.textBaseline = "middle";
    ctx.textAlign = "center";
    // Backlog slices are coloured by category, so a run of neighbours from
    // one category would read as a single wedge; within such a run every
    // other slice takes a shade.
    let shaded = false;
    for (let i = 0; i < n; i++) {
      shaded = i > 0 && segments[i].color === segments[i - 1].color ? !shaded : false;
      const { from, step } = arcs[i];
      ctx.beginPath();
      ctx.arc(0, 0, r, from, from + step);
      ctx.arc(0, 0, hole, from + step, from, true);
      ctx.closePath();
      ctx.fillStyle = segments[i].color;
      ctx.fill();
      if (shaded) { ctx.fillStyle = "rgba(0,0,0,.18)"; ctx.fill(); }
      // In the modal's own colour, so the boundary reads as a gap between
      // wedges rather than as a line drawn over them.
      ctx.strokeStyle = surface;
      ctx.lineWidth = 2;
      ctx.stroke();

      ctx.save();
      // Labels run along the radius, but a slice on the left of the wheel
      // would have its text upside-down — so that half is drawn flipped.
      // Re-decided every frame off the slice's live angle, so the wheel is
      // readable wherever it stops.
      const flipped = Math.cos(from + step / 2 + angle) < 0;
      ctx.rotate(from + step / 2);
      if (flipped) ctx.rotate(Math.PI);
      const ink = labelInk(segments[i].color, shaded ? 0.82 : 1);
      ctx.fillStyle = ink.fill;
      ctx.shadowColor = ink.shadow;
      ctx.shadowBlur = 3;
      const mid = (hole + r) / 2;
      // A slice thinner than a line of type at its middle gets no label:
      // the odds list beside the wheel, or the card it lands on, names it.
      if (step * mid >= 13) {
        const label = fitLabel(ctx, segments[i].label, r - hole - 14);
        ctx.fillText(label, flipped ? -mid : mid, 0);
      }
      ctx.restore();
    }
    ctx.restore();

    // A rim to sit on, drawn once outside the rotation.
    ctx.save();
    ctx.translate(css / 2, css / 2);
    ctx.beginPath();
    ctx.arc(0, 0, r + 1, 0, Math.PI * 2);
    ctx.strokeStyle = edge;
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.restore();
  }

  // Where each slice starts and how wide it is, from `weight` (where the
  // draw lands) or `shown` (what's drawn while a reweigh eases in).
  function layout(key) {
    const total = segments.reduce((a, sg) => a + (sg[key] || 0), 0) || 1;
    let at = 0;
    return segments.map((sg) => {
      const step = (Math.PI * 2) * (sg[key] || 0) / total;
      const out = { from: at, step };
      at += step;
      return out;
    });
  }

  // ---------- spinning ----------
  // The winner is drawn first, by weight, and the animation is then aimed
  // at it, which keeps the odds exactly what the slices show however the
  // easing lands — the spin is the reveal, not the randomness.
  function spin() {
    if (spinning || !segments.length) return;
    if (beforeSpin) beforeSpin();
    const total = segments.reduce((a, sg) => a + sg.weight, 0);
    let r = Math.random() * total, index = 0;
    while (index < segments.length - 1 && (r -= segments[index].weight) >= 0) index++;
    const { from: sliceFrom, step } = layout("weight")[index];
    // Where that slice's centre has to end up: under the pointer at 12
    // o'clock, give or take a little so it doesn't land dead-centre every
    // time. The 8% inset keeps the jitter clear of the slice edges.
    const jitter = (Math.random() - 0.5) * step * 0.84;
    const mid = sliceFrom + step / 2;
    const turns = 4 + Math.floor(Math.random() * 3);
    let target = -Math.PI / 2 - mid + jitter;
    while (target < angle + turns * Math.PI * 2) target += Math.PI * 2;

    winner = null;
    if (prefersReducedMotion()) {
      segments.forEach((sg) => { sg.shown = sg.weight; });
      angle = target;
      draw();
      land(index);
      return;
    }

    spinning = true;
    syncButtons();
    if (onSpin) onSpin();
    const token = ++spinToken;
    const from = angle, delta = target - angle, start = performance.now();
    const shownFrom = segments.map((sg) => sg.shown);
    const step2 = (ts) => {
      if (token !== spinToken) return;
      const t = Math.min(1, (ts - start) / SPIN_MS);
      angle = from + delta * (1 - Math.pow(1 - t, 4)); // ease-out-quart
      // A reweigh eases in over the spin's first stretch.
      const k = Math.min(1, t * 8);
      segments.forEach((sg, i) => { sg.shown = shownFrom[i] + (sg.weight - shownFrom[i]) * k; });
      draw();
      if (t < 1) { requestAnimationFrame(step2); return; }
      angle = ((target % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);
      spinning = false;
      land(index);
    };
    requestAnimationFrame(step2);
  }

  function land(index) {
    winner = segments[index];
    syncButtons();
    if (onResult) onResult(segments[index]);
  }

  // A slice's odds changed (a pass, or a reset): fn(seg) returns the new
  // { weight, passes } or null to leave it. Drawn straight away when the
  // wheel is still; a spin eases it in.
  function reweigh(fn) {
    let changed = false;
    for (const sg of segments) {
      const next = fn(sg);
      if (next) { Object.assign(sg, next); changed = true; }
    }
    if (!changed || spinning) return;
    if (prefersReducedMotion()) { segments.forEach((sg) => { sg.shown = sg.weight; }); draw(); return; }
    const token = spinToken, start = performance.now();
    const shownFrom = segments.map((sg) => sg.shown);
    const tick = (ts) => {
      if (token !== spinToken || spinning) return;
      const t = Math.min(1, (ts - start) / 320);
      const e = 1 - Math.pow(1 - t, 3);
      segments.forEach((sg, i) => { sg.shown = shownFrom[i] + (sg.weight - shownFrom[i]) * e; });
      draw();
      if (t < 1) requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  }

  function syncButtons() {
    const has = segments.length > 0;
    $("#wheelSpinBtn").disabled = spinning || !has;
    $("#wheelSpinBtn").textContent = spinning ? "…" : (winner ? i18n.t("Again") : i18n.t("Spin"));
  }

  // ---------- mount / unmount ----------
  // opts: { hint, items, onResult, onSpin, beforeSpin, autoSpin }
  // `items` are { label, color, weight, passes, data } — the Backlog passes
  // its own category colors so a slice matches the chip it came from.
  function mount(opts) {
    const o = opts || {};
    onResult = o.onResult || null;
    onSpin = o.onSpin || null;
    beforeSpin = o.beforeSpin || null;
    spinning = false;
    spinToken++;
    winner = null;
    segments = (o.items || []).slice(0, MAX_SEGMENTS).map((it) => {
      const weight = it.weight > 0 ? it.weight : 1;
      return { ...it, weight, shown: weight };
    });

    const hint = $("#wheelHint");
    hint.textContent = o.hint || "";
    hint.hidden = !o.hint;
    $("#pickWheel").hidden = false;
    // Laid out only once it's visible — the canvas has no width to measure
    // before that.
    requestAnimationFrame(() => {
      draw();
      syncButtons();
      if (o.autoSpin) spin();
    });
  }

  function unmount() {
    $("#pickWheel").hidden = true;
    spinning = false;
    spinToken++;
    onResult = null;
    onSpin = null;
    beforeSpin = null;
    segments = [];
  }
  function isMounted() { return !$("#pickWheel").hidden; }
  function isSpinning() { return spinning; }

  function wire() {
    $("#wheelSpinBtn").onclick = spin;
    window.addEventListener("resize", () => { if (isMounted()) draw(); });
  }

  window.LifeLogWheel = { init, wire, mount, unmount, spin, reweigh, isMounted, isSpinning,
    segments: () => segments.slice(), MAX_SEGMENTS };
})();
