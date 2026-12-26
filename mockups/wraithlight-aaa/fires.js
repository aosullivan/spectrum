// The blue fires. He has only to come to one to be able to come back to it, and E at one is where he wakes if he falls; E at
// that one again is a list of the others, and he may go to any of them. All of which is the game's (game.ts, `findFires`,
// `choose`). What is here is the look of them, the list, and somewhere to stand that is not in the lookout's tent.
//
// Load it after fells.js, deepest.js and people.js, and before save.js. Without it there are none, and nothing speaks of them.
"use strict";
(() => {
const G = WL.geo, { clamp, mix, smooth, add, noise, h3, MAT } = G, TAU = Math.PI * 2, goer = WL.goer; if (!goer || !WL.people || !WL.waste?.lit || !WL.gulch?.UNDER) return;
const ALL = window.RPG("errands").WAYSTONES, T = WL.M4.trs, COLD = [0.07, 0.4, 1];
// The lookout sleeps where theirs is; and there is no town here yet for the one in the middle of it to be in.
const PUT = { "way-fells": [-34, 3402] }; for (const w of ALL) if (PUT[w.id]) [w.x, w.y] = PUT[w.id];
const FIRES = ALL.filter((w) => w.id !== "way-town" || WL.town), OUT = FIRES.filter((w) => w.x < 1e4), mine = (id) => FIRES.some((w) => w.id === id);
/** Two halves of a stone that was one, on a round step, bent over what burns between them; and the light has got into the cracks. */
function stone(f = 1) {
  const m = new G.Mesh(), n = (a, least) => Math.max(least, Math.round(a / f)), GREY = [0.3, 0.32, 0.4], DARK = [0.1, 0.11, 0.17];
  const step = (r, y0, y1) => { m.grid(n(6, 3), n(48, 16), (u, v) => { const a = v * TAU, k = r * (1 + 0.03 * noise(Math.cos(a) * 3 + r, Math.sin(a) * 3)) * (u > 0.8 ? 1 - (u - 0.8) * 0.12 : 1); return [Math.sin(a) * k, mix(y0, y1, Math.min(1, u * 1.25)), Math.cos(a) * k]; }, { wrap: true, uv: (u, v) => [v * TAU * r, u * 4], col: (u, v) => { const k = 0.75 + 0.5 * noise(v * 30, u * 4, r); return [GREY[0] * k, GREY[1] * k, GREY[2] * k, 1]; }, mat: [MAT.rock, 0.8, 0, 0] }); m.grid(n(6, 3), n(48, 16), (u, v) => { const a = v * TAU, k = r * 0.977 * u; return [Math.sin(a) * k, y1 + 0.25 * noise(Math.sin(a) * k * 0.4, Math.cos(a) * k * 0.4, r), Math.cos(a) * k]; }, { wrap: true, pole: () => [0, 1, 0], uv: (u, v) => [Math.sin(v * TAU) * u * r, Math.cos(v * TAU) * u * r], col: (u, v) => { const k = 0.8 + 0.5 * noise(u * 9, v * 12, r); return [GREY[0] * k, GREY[1] * k, GREY[2] * k, 1]; }, mat: [MAT.rock, 0.8, 0, 0] }); };
  step(10.5, -5, 1.4); step(7.6, 1.2, 2.8);
  for (const s of [-1, 1]) {
    const H = s < 0 ? 27 : 22.5, at = (u, v) => { const a = v * TAU, c = Math.cos(a), d = Math.sin(a), wide = mix(3.1, 0.7, u ** 1.5), deep = mix(4.1, 1.1, u ** 1.25), inner = c * s < 0 ? 0.42 : 1, k = 1 + 0.17 * (noise(c * 1.4 + s * 7, u * 6, d * 1.4) - 0.5); return [s * (5.3 + 1.7 * Math.sin(u * 2.6) - 4 * u ** 3) + c * wide * inner * k, 2.4 + u * H, d * deep * k]; };
    m.grid(n(30, 9), n(34, 12), at, { wrap: true, uv: (u, v) => [v * 16, u * 20], col: (u, v, p) => { const k = 0.7 + 0.6 * noise(u * 9, v * 9, s + 3), q = smooth(0.55, 0.75, noise(u * 5, v * 6, s + 8)); return [mix(GREY[0], DARK[0], q) * k, mix(GREY[1], DARK[1], q) * k, mix(GREY[2], DARK[2], q) * k, 1]; }, mat: [MAT.rock, 0.75, 0, 0] });
    m.grid(3, n(20, 8), (u, v) => { const p = at(1, v), q = at(0.995, 0); return [mix(q[0], p[0], u), p[1] + 0.5 * (1 - u), mix(q[2], p[2], u)]; }, { wrap: true, pole: () => [0, 1, 0], col: [...DARK, 1], mat: [MAT.rock, 0.75, 0, 0] });
    // What has got into it, up the side that faces the fire and round on to the front and the back.
    for (let i = 0; i < 5; i++) { const v0 = (s < 0 ? 0 : 0.5) + (i - 2) * 0.105, P = Array.from({ length: 9 }, (_, j) => { const u = 0.07 + 0.09 * h3(i, 2, 4) + j * 0.076, p = at(u, v0 + 0.05 * (h3(i, j, 5 + s) - 0.5)), c = at(u, v0 + 0.5); return add(p, [(p[0] - c[0]) * 0.012, 0, (p[2] - c[2]) * 0.012]); }); m.tube(P, (u) => 0.2 * Math.sin(Math.PI * clamp(u)) + 0.02, { sides: 5, seg: n(26, 9), col: [0.05, 0.5, 1.5, 1], mat: [MAT.glow, 1, 0.3, 0] }); }
  }
  return m;
}
const ROUND = OUT.map((w) => [w.x, w.y, 13, 1e9]);
// ------------------------------------------------------------------ what he can do at one
WL.goer = (D, solids, more) => {
  const him = goer(D, [...solids, ...ROUND], more), g = him.g; if (!him.by) return him;
  const was = him.by, word = him.word, update = g.update.bind(g), look = Object.getPrototypeOf(g).findFires; let up = true, down = true;
  g.findFires = () => { if (him.x < 1e4 || FIRES.some((w) => w.x > 1e4 && Math.hypot(w.x - him.x, w.y - him.y) < 95)) look.call(g); };
  him.by = () => { const p = was(); if (p || g.talk || g.leap || g.down > 0 || g.journey) return p; const d = g.nearby(); return d && mine(d.id) ? { id: d.id, d, x: d.x, y: d.y, gone: false } : null; };
  /** The game's list, and at the end of it staying where he is, so that there is no other key to learn. */
  him.list = () => { if (!g.journey) return null; const l = g.others().filter((w) => mine(w.id)); return { of: l, at: him.on ?? 0 }; };
  g.update = (dt, input) => {
    if (!g.journey) { him.on = 0; up = down = true; update(dt, input); if (g.journey) { him.press = false; him.on = 0; } return; }
    const { of } = him.list(), n = of.length + 1, go = him.press || input.fire; him.press = input.fire = input.jump = input.interact = false; if (input.forward && !up) him.on = (him.on + n - 1) % n; if (input.back && !down) him.on = (him.on + 1) % n; up = input.forward; down = input.back;
    if (go) { const to = of[him.on]; if (to) { g.journey.at = g.others().findIndex((w) => w.id === to.id); g.choose(0, true, false); him.woke++; him.came = to.id; } else g.choose(0, false, true); return; }
    update(dt, input);
  };
  him.word = () => { if (g.journey) return null; const n = g.notice && g.t < g.notice.until ? g.notice.text : ""; if (n.startsWith("THE STONES CALL") && !g.camp && g.waystone !== ALL[0].id) return "You wake by the blue fire. Your enemies are back."; return word(); };
  return him;
};
// ------------------------------------------------------------------ and what is seen of it
WL.waste.sets.push(({ near, two, H }) => { for (const [i, w] of OUT.entries()) near(w, 240, 1500, ...two(stone, T([w.x, H(w.x, w.y), -w.y], 0.5 + i * 0.9, 1))); });
WL.waste.lit.push((s, t, x, y) => { for (const [i, w] of OUT.entries()) { const d = Math.hypot(x - w.x, y - w.y); if (d < 560) s.lights.splice(2, 0, { at: [w.x, s.him.fireAt?.[i] ?? 14, -w.y], r: 105, col: COLD, k: 14 + 1.8 * Math.sin(t * 9 + i) + 1.2 * Math.sin(t * 23 + i * 2), fog: 0.5 }); } });
const under = WL.waste.under; WL.waste.under = (Q, dt, t, hero, eye) => {
  under?.(Q, dt, t, hero, eye); if (eye[0] > 1e4) return; const { puff, throwBit, rnd, PUFF, ground } = Q;
  for (const [i, w] of OUT.entries()) { const d = Math.hypot(w.x - eye[0], w.y + eye[2]); if (d > 1300) continue; const y = ground(w.x, w.y) + 3.4, p = [w.x, y, -w.y]; (Q.him.fireAt ??= [])[i] = y + 9;
    for (let k = 0; k < 7; k++) { const u = (t * 1.05 + k / 7 + i * 0.37) % 1, r = 1.6 * (1 - u); puff(add(p, [Math.sin(t * 5 + k * 2.1) * r, 0.8 + u * 13, Math.cos(t * 4.3 + k * 1.7) * r]), 4.2 * (1 - 0.7 * u), [mix(0.22, 0.02, u), mix(1.35, 0.3, u), mix(4.2, 2.6, u)], 0.8 * smooth(1, 0.5, u), PUFF.fire, i + k * 1.3, u); }
    if (d < 260 && Math.random() < dt * 5) throwBit(add(p, [rnd(-2, 2), rnd(3, 9), rnd(-2, 2)]), [rnd(-3, 3), rnd(9, 22), rnd(-3, 3)], { col: [0.3, 1.6, 3.6], life: rnd(0.7, 1.8), size: rnd(0.12, 0.3), fall: -4 }); }
};
{ const P = WL.gulch.UNDER, w = FIRES.find((q) => q.id === "way-under"), z = P.K.floor?.(w.x, w.y) ?? 120; P.parts.push([stone, {}, (o) => { o.model = T([w.x, z, -w.y], 0.4, 1); }]); for (const [dz, big] of [[5, 1.5], [9, 1.1]]) P.fires.push({ x: w.x - P.X0, y: w.y, z: z + dz, big, cold: 1, ...(dz > 5 ? { dim: 1 } : { reach: 105, k: 34, rank: 1, col: COLD }) }); }
const scene = WL.scenes.glide; WL.scenes.glide = (E, more) => {
  const s = scene(E, more), him = s.him, g = him.g, go = s.go, name = (w) => WL.people.letters(w.name).replace(/^The /, "The ");
  s.go = (dt, t) => { go(dt, t); const l = him.list?.(); if (l) s.hud.choice = { title: "Go to another blue fire", of: [...l.of.map(name), "Stay here"], at: l.at }; const D = s.hud.dial; if (D?.dots && him.x < 1e4) s.hud.dial = { ...D, dots: [...D.dots, ...OUT.filter((w) => g.fires.has(w.id)).map((w) => ({ x: w.x, y: w.y, r: 4, fill: "#5fc8ff", col: "#d8f2ff" }))] }; };
  return s;
};
WL.fires = { FIRES, stone };
})();
