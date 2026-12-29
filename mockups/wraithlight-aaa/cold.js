// The cold of the snow country, and what is given for it. In the game the innkeeper pays with a warm cloak, a long way before
// anybody has been cold. Here frost comes in from the edges of the picture as he gets colder, and the cloak is the lookout's
// to give, who lives in the snow, and gives it to whoever has come to them half frozen. The innkeeper gives what an innkeeper
// has: gold, and a bed for the asking.
//
// How cold he is, and what it does to him, are the game's (toil.ts). Load it after people.js and before save.js.
"use strict";
window.WL = window.WL || {};
(() => {
const own = WL.goer; if (!own) return;
const FELT = "been-cold", CLOAK = "warm-cloak", WAITS = "cloak-waits", INN = "village-innkeeper", COLD = 0.6, page = typeof document !== "undefined";
const { ERRANDS } = window.RPG("errands"), { wrapText } = window.RPG("interact"), road = ERRANDS.find((e) => e.id === "road"), horn = ERRANDS.find((e) => e.id === "horn");
road.gives = "A BED AT THE INN   SPEAK TO THE INNKEEPER TO REST";
horn.ask = [horn.ask[0], "KEEP TO THE PATH WHERE THERE IS ONE. IT IS COLDER THAN IT LOOKS."];
const SAID = "LOOK AT YOU. YOU ARE BLUE. HERE, TAKE MY OTHER CLOAK. IT IS THE WARMEST THERE IS, AND I CANNOT WEAR TWO.";
WL.goer = (D, solids, more) => {
  const him = own(D, solids, more), g = him.g, has = g.taken, count = g.count.bind(g), speak = g.tryInteract.bind(g), step = him.step;
  // Whoever was given it by the innkeeper, before it was the lookout's, keeps it.
  if (!has.has(WAITS)) { if (g.errands.done("road")) has.add(CLOAK); has.add(WAITS); }
  g.count = () => { count(); g.kit.cloak = has.has(CLOAK); }; g.count();
  g.tryInteract = () => {
    const a = g.nearby(), was = g.talk, rests = a?.id === INN && g.errands.done("road"); speak(); if (!g.talk || g.talk === was) return;
    if (a?.id === "lookout" && has.has(FELT) && !has.has(CLOAK)) { has.add(CLOAK); g.count(); g.toil.rest(); g.talk.pages.unshift(wrapText(SAID, 224, 1)); g.news.push("A WARM CLOAK   SNOW CANNOT CHILL YOU"); }
    // A bed: he is mended, and this is where he wakes, the same as if he had written it down himself.
    if (rests) { g.mage.heal(); g.keep(true, false); if (!/^SAVED/.test(g.told?.text ?? "") && !g.hunted()) g.camp = { cam: { x: g.cam.x, y: g.cam.y, yaw: g.cam.yaw }, dead: new Set(g.fray.toll().dead) }; if (!g.hunted()) him.note = ["You are rested. If you fall, you will wake here.", g.t + 6]; }
  };
  him.step = (...a) => { const o = step.apply(him, a); if (g.toil.chill > COLD) has.add(FELT); return o; };
  return him;
};
/** Frost, as it grows on a window: ferns of it, thickest at the edges. Drawn once. */
function frost() {
  const c = document.createElement("canvas"), W = (c.width = 1280), H = (c.height = 720), q = c.getContext("2d"), r = WL.geo.dice(41); q.lineCap = "round";
  // A stem that hardly bends, and off it on both sides, close together, blades that lie forward along it and get shorter to the tip.
  const blade = (x, y, a, l, w, o) => { q.strokeStyle = `rgba(230,243,255,${o.toFixed(2)})`; q.lineWidth = w; q.beginPath(); q.moveTo(x, y); q.quadraticCurveTo(x + Math.cos(a) * l * 0.5, y + Math.sin(a) * l * 0.5, x + Math.cos(a + 0.12) * l, y + Math.sin(a + 0.12) * l); q.stroke(); };
  const fern = (x, y, a, l, w, deep) => { const N = Math.round(l / (deep ? 5 : 7)), bend = (r() - 0.5) * 0.02; for (let i = 0; i < N; i++) { const u = i / N, nx = x + Math.cos(a) * l / N, ny = y + Math.sin(a) * l / N, o = (deep ? 0.34 : 0.5) * (1 - u * 0.75); blade(x, y, a, l / N * 1.15, w * (1 - u * 0.7), o); const k = l * 0.36 * Math.sin(Math.PI * Math.min(1, 0.28 + u * 0.72)) * (0.75 + r() * 0.4); for (const e of [-1, 1]) if (!deep && k > 16 && r() < 0.6) fern(nx, ny, a + e * 0.72, k, w * 0.5, 1); else blade(nx, ny, a + e * 0.7, k * (deep ? 0.8 : 0.9), w * 0.42, o * 0.8); x = nx; y = ny; a += bend; } };
  const e = q.createRadialGradient(W / 2, H / 2, H * 0.42, W / 2, H / 2, W * 0.6); e.addColorStop(0, "rgba(190,218,255,0)"); e.addColorStop(1, "rgba(206,228,255,.62)"); q.fillStyle = e; q.fillRect(0, 0, W, H);
  for (let i = 0; i < 58; i++) { const k = r() * 2 * (W + H), [x, y] = k < W ? [k, 0] : k < W + H ? [W, k - W] : k < 2 * W + H ? [k - W - H, H] : [0, k - 2 * W - H], a = Math.atan2(H / 2 - y, W / 2 - x) + (r() - 0.5) * 1.5; fern(x, y, a, 70 + r() * 200, 2.6, 0); }
  return c.toDataURL("image/png");
}
const scene = WL.scenes.glide;
WL.scenes.glide = (E, more) => {
  const s = scene(E, more), { toil } = s.him.g, go = s.go; let el = null, shown = -1, cold = 0;
  s.go = (dt, t) => {
    go(dt, t); s.hud.cold = cold += (toil.chill - cold) * (1 - Math.exp(-3 * dt)); if (!page) return; const k = Math.round(cold * 40) / 40; if (k === shown) return; shown = k; if (!k) { if (el) el.style.display = "none"; return; }
    if (!el) { el = document.createElement("div"); el.id = "frost"; el.style.cssText = `position:fixed;inset:0;pointer-events:none;background:url(${frost()}) center/100% 100%`; document.body.insertBefore(el, document.getElementById("say")); }
    // It comes further in, the colder he is, and never as far as where he is looking.
    const m = `radial-gradient(ellipse at center,transparent ${Math.round(94 - 52 * k)}%,#000 ${Math.round(128 - 34 * k)}%)`; el.style.display = "block"; el.style.opacity = Math.min(1, 0.35 + k * 0.75).toFixed(2); el.style.maskImage = m; el.style.webkitMaskImage = m;
  };
  return s;
};
WL.cold = { FELT, CLOAK, WAITS, COLD };
})();
