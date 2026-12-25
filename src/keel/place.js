// keel: where menus go and how sideways rows move, on window.Keel.place.
// From Waypage, for every app that draws behind the phone's own bars or
// hides a row's scroll bar.
//
//   Keel.place.safeInsets()            // { top, right, bottom, left }: px the phone's bars cover
//   Keel.place.menu(el, at, { gap, margin, end })
//   Keel.place.sideRows(".chips, .days")   // returns a function that unwires it
//
// menu() puts a position: fixed element by `at`, a button's rect or a point
// ({ x, y }): under it, else above it, else as low as fits, never under the
// status or navigation bar, and scrolling when it's taller than the screen
// between them or than its own CSS max-height. It lines up with at's start
// edge, by the page's direction (`end`: the other one). Call it once the
// element is in the page.
//
// sideRows() is for a mouse only: the wheel moves a row sideways, and at the
// row's end goes back to the page; a drag pulls it, and the click that ends
// a drag doesn't press what's under it. Touch is left alone. A row being
// dragged has the class "side-dragging", for the app's CSS (cursor:
// grabbing, scroll-snap-type: none, user-select: none).
(function () {
  let probe = null;
  // Capacitor's SystemBars gives --safe-area-inset-* where the WebView's
  // env() is still 0; only a real property resolves either to pixels.
  function safeInsets() {
    const root = document.documentElement;
    if (!probe || !probe.isConnected) {
      probe = document.createElement("div");
      probe.setAttribute("aria-hidden", "true");
      Object.assign(probe.style, { position: "fixed", top: "0", left: "0", width: "0", height: "0", visibility: "hidden", pointerEvents: "none" });
      for (const s of ["top", "right", "bottom", "left"]) probe.style.setProperty("padding-" + s, "var(--safe-area-inset-" + s + ", env(safe-area-inset-" + s + ", 0px))");
      root.appendChild(probe);
    }
    const css = getComputedStyle(probe), px = (s) => parseFloat(css.getPropertyValue("padding-" + s)) || 0;
    return { top: px("top"), right: px("right"), bottom: px("bottom"), left: px("left") };
  }

  function menu(el, at, { gap = 4, margin = 8, end = false } = {}) {
    const point = at.left == null;
    const a = point ? { left: at.x, right: at.x, top: at.y, bottom: at.y } : at;
    if (point) gap = 0;
    const safe = safeInsets();
    const head = safe.top + margin, foot = innerHeight - safe.bottom - margin;
    const from = safe.left + margin, to = innerWidth - safe.right - margin;
    el.style.maxHeight = "";
    const own = getComputedStyle(el).maxHeight;
    el.style.maxHeight = Math.min(foot - head, own.endsWith("px") ? parseFloat(own) : Infinity) + "px";
    el.style.overflowY = "auto";
    const w = el.offsetWidth, h = el.offsetHeight;
    const below = a.bottom + gap, above = a.top - gap - h;
    const up = below + h > foot && above >= head;
    const top = up ? above : Math.max(head, Math.min(below, foot - h));
    const rtl = document.documentElement.dir === "rtl";
    const left = Math.max(from, Math.min(rtl !== end ? a.right - w : a.left, to - w));
    el.style.right = el.style.bottom = "auto";
    el.style.left = left + "px";
    el.style.top = top + "px";
    return { left, top, up };
  }

  function sideRows(selector) {
    const room = (s) => s.scrollWidth - s.clientWidth;
    const rowOf = (e) => { const s = e.target && e.target.closest && e.target.closest(selector); return s && room(s) > 1 ? s : null; };
    let drag = null;
    const wheel = (e) => {
      if (e.ctrlKey || Math.abs(e.deltaX) >= Math.abs(e.deltaY)) return;
      const s = rowOf(e);
      if (!s) return;
      const css = getComputedStyle(s);
      if (!/auto|scroll/.test(css.overflowX)) return;
      const dy = e.deltaY * (e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? s.clientWidth : 1);
      const at = Math.abs(s.scrollLeft);
      if ((dy < 0 && at <= 0) || (dy > 0 && at >= room(s) - 1)) return;
      e.preventDefault();
      s.scrollBy({ left: css.direction === "rtl" ? -dy : dy });
    };
    const down = (e) => {
      if (e.pointerType !== "mouse" || e.button !== 0) return;
      const s = rowOf(e);
      if (s) drag = { s, x: e.clientX, left: s.scrollLeft, on: false };
    };
    const drop = () => { if (drag && drag.on) drag.s.classList.remove("side-dragging"); drag = null; };
    const move = (e) => {
      if (!drag) return;
      if (!(e.buttons & 1)) { drop(); return; }
      const dx = e.clientX - drag.x;
      if (!drag.on && Math.abs(dx) < 6) return;
      if (!drag.on) { drag.on = true; drag.s.classList.add("side-dragging"); }
      drag.s.scrollLeft = drag.left - dx;
    };
    const up = () => {
      const was = drag;
      drop();
      if (!was || !was.on) return;
      const eat = (c) => { c.stopPropagation(); c.preventDefault(); };
      window.addEventListener("click", eat, { capture: true, once: true });
      setTimeout(() => window.removeEventListener("click", eat, true));
    };
    // A picture in the row would start the browser's own drag instead.
    const start = (e) => { if (rowOf(e) && !e.target.closest("[draggable=true]")) e.preventDefault(); };
    const all = [["wheel", wheel, { passive: false }], ["pointerdown", down], ["pointermove", move], ["pointerup", up], ["pointercancel", drop], ["dragstart", start]];
    for (const [t, f, o] of all) document.addEventListener(t, f, o);
    return () => { drop(); for (const [t, f, o] of all) document.removeEventListener(t, f, o); };
  }

  window.Keel = window.Keel || {};
  window.Keel.place = { safeInsets, menu, sideRows };
})();
