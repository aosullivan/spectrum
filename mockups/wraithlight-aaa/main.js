"use strict";
(() => {
  const q = new URLSearchParams(location.search), canvas = document.getElementById("view"), E = new WL.Engine(canvas), t0 = performance.now();
  WL.off = q.get("off");
  const s = WL.scenes[q.get("scene") || "glide"](E), T = q.has("t") ? Number(q.get("t")) : null, ss = Number(q.get("ss") || 1), dbg = q.get("cam");
  // 8 is the moor to go about in, 9 the Lamplighter, 0 the moor as a picture. The scrolls want the low ones.
  addEventListener("keydown", (e) => { const to = { 8: "glide", 9: "lamplighter", 0: "moor" }[e.key]; if (to && !WL.only && !e.repeat && !e.metaKey && !e.ctrlKey && !e.altKey) location.search = "?scene=" + to; });
  if (s.go && T === null) { WL.play(E, s, q); return; }
  if (s.at && q.has("at")) s.at(...q.get("at").split(",").map(Number));
  if (s.go) s.go(0, T);
  if (q.get("hud") !== "0" && !dbg && !q.has("bench")) WL.hud(s);
  if (dbg) { const v = dbg.split(",").map(Number); s.cam = { ...s.cam, eye: v.slice(0, 3), at: v.slice(3, 6), fov: v[6] || s.cam.fov }; }
  window.SCENE = { s, E };
  const w = () => [Math.round(innerWidth * ss), Math.round(innerHeight * ss)];
  const built = performance.now() - t0; let n = 0, since = performance.now();
  // It rests after half a minute, so that a page left open does not keep the machine working.
  const rest = () => { const p = document.createElement("p"); p.id = "rest"; p.textContent = "Paused. Click to go on."; document.body.append(p); const on = () => { removeEventListener("pointerdown", on); p.remove(); since = performance.now(); frame(); }; addEventListener("pointerdown", on); };
  const frame = () => { if (window.FAILED) return; const t = T ?? (performance.now() - t0) / 1000; s.update(t); E.render(s, s.cam, t, ...w()); n++; window.INFO = { built: built | 0, gpuMs: +E.gpuMs.toFixed(2), n, tris: Math.round(s.things.reduce((a, x) => a + x.gpu.tris * x.gpu.count, 0)), size: w() }; if (n === (T === null ? 150 : 6)) window.READY = true; if (T === null && performance.now() - since > 30000) rest(); else if (T === null || n < 6) requestAnimationFrame(frame); };
  // ?bench: the middle reading for the whole frame, and for the frame without each part in turn.
  const bench = () => {
    const parts = q.get("bench") === "frame" ? [""] : ["", "grass", "things", "shadow", "land", "ao", "vol"], each = parts.length > 1 ? 28 : 90; let i = 0; E.log = [];
    const go = () => { if (window.FAILED) return; const k = Math.floor(i / each); if (k >= parts.length * 2) { const mid = (o) => { const v = E.log.filter((x) => x[0] === o).map((x) => x[1]).sort((a, b) => a - b); return +(v[v.length >> 1] ?? 0).toFixed(1); }; const all = mid(""); window.INFO = { size: w(), frameMs: all, costs: Object.fromEntries(parts.slice(1).map((p) => [p, +(all - mid(p)).toFixed(1)])), readings: E.log.length }; window.READY = true; return; } WL.off = parts[k % parts.length]; const t = performance.now() / 1000; s.update(t); E.render(s, s.cam, t, ...w()); if (i % each < 4) E.log.length && E.log.pop(); i++; requestAnimationFrame(go); };
    go();
  };
  // A picture taken at once waits for the skin of whoever has some (visage.js), and for the walls (surfaces.js).
  const start = () => (q.has("bench") ? bench() : frame()); if (T !== null) Promise.all([WL.visage && WL.visage.all(), E.laid]).then(start); else start();
})();
