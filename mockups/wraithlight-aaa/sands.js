// The haunted desert, south of a gorge with one way over it: the ground, the sand on it
// and what stands there. Load it after data/south.js and before play.js. Where the
// desert is, how the dunes lie, where the great bones are and when the sky comes down
// are all the game's own (lib/rpg/desert.ts); this says how far he can go in it.
"use strict";
window.WL = window.WL || {};
(() => {
const G = WL.geo, { clamp } = G, smooth = (a, b, v) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };
if (window.SOUTH && window.GLIDE) { const D = window.GLIDE; D.fine = SOUTH.fine; D.feats = D.feats.concat(SOUTH.feats); }
const P = window.SOUTH?.places;
/** How far outside of the part of the south that is made a place is. */
const beyond = (x, y) => Math.max(-930 - x, x - 560 - 70 * smooth(-150, -350, y), -2080 - y, y - 200);
const mix = (a, b, t) => a + (b - a) * t, mix3 = (a, b, t) => a.map((v, i) => mix(v, b[i], t)), k = (c, m) => c.map((v) => v * m), { lin } = WL;
/** How far into the heat a place is: none of it at all on the moor, and all of it a little way past the gorge. */
const deep = (y) => smooth(-430, -900, y);
// The light down there: a high teal going to peach at the edge, and what comes back off the sand is red. When the storm comes it all goes the colour of a coal.
const CALM = { sunCol: k([1, 0.8, 0.55], 6.4), zen: k(lin("#3568a8"), 1.0), mid: k(lin("#9aa3c4"), 1.05), hor: k(lin("#f3bd93"), 1.15), gold: k(lin("#ffcb85"), 1.35), bounce: [0.22, 0.085, 0.05], fogD: 0.0009 };
const STORM = { sunCol: k([1, 0.52, 0.36], 2.9), zen: k(lin("#251a45"), 0.9), mid: k(lin("#5a3358"), 0.95), hor: k(lin("#b8553c"), 1), gold: k(lin("#f08a48"), 1.1), bounce: [0.11, 0.045, 0.05], fogD: 0.0017 };
/** What the desert does to a scene that has just been moved on: its light, its air, and the rings on the ground. */
const NONE = new Float32Array(40), rings = new Float32Array(40), COLS = ["zen", "mid", "hor", "gold", "bounce"];
const weather = (s, dt) => {
  const him = s.him, g = him.g, y = s.cam.eye[2] * -1, h = deep(y); s.rings = NONE; if (h <= 0) { if (s.heat) { for (const c of COLS) s[c] = WL.DUSK[c]; s.heat = null; } return; }
  const { fury } = window.RPG("desert"), blow = fury(him.x, him.y, g.t), was = s.heat?.[1] ?? blow, f = dt > 0 ? was + (blow - was) * (1 - Math.exp(-0.9 * dt)) : was; s.heat = [h, f * h, 0, 0];
  for (const c of COLS) s[c] = mix3(WL.DUSK[c], mix3(CALM[c], STORM[c], f), h);
  const away = s.sunCol[0] / WL.DUSK.sunCol[0]; s.sunCol = k(mix3(WL.DUSK.sunCol, mix3(CALM.sunCol, STORM.sunCol, f), h), away); s.fogD += h * (mix(CALM.fogD, STORM.fogD, f) - WL.DUSK.fogD) ;
  // The nearest ten of what is falling and what is burning; and of the two it is what is falling that he has to be told of.
  const at = [...g.fray.falls.map((q) => [q.x, -q.y, q.wide, Math.min(1, Math.max(0.001, q.age / q.lasts))]), ...g.fray.burns.map((q) => [q.x, -q.y, q.wide, 1 + Math.min(0.999, Math.max(0.001, (g.t - q.from) / (q.until - q.from)))])].map((q) => [Math.hypot(q[0] - him.x, q[1] + him.y) * (q[3] < 1 ? 1 : 2.5), q]).sort((a, b) => a[0] - b[0]).slice(0, 10);
  rings.fill(0); at.forEach(([, q], i) => rings.set(q, i * 4)); s.rings = rings;
};
/** What comes out of the sky, and what it leaves: drawn with the same bits as the rest of the fight (fight.js). */
const skyfire = (T, dt, t, hero, eye) => {
  const { g, state, ground, puff, ribbon, throwBit, burst, rnd, PUFF, lights } = T, F = g.fray, fell = (state.fell ??= new Map()), RED = [1, 0.3, 0.02];
  for (const q of F.falls) if (q.what !== "rock" && !fell.has(q)) fell.set(q, q);
  for (const q of [...fell.keys()]) {
    const y0 = ground(q.x, q.y);
    if (!F.falls.includes(q)) {   // it is down
      fell.delete(q); const p = [q.x, y0 + 1, -q.y]; if (Math.hypot(p[0] - eye[0], p[2] - eye[2]) > 700) continue; state.flash.push({ at: [p[0], p[1] + 12, p[2]], col: [1, 0.42, 0.1], k: 260, age: 0, life: 0.55, r: 170 });
      for (let i = 0; i < 14; i++) { const a = rnd(0, G.TAU ?? 6.283), v = rnd(8, 30); throwBit([p[0], p[1] + 3, p[2]], [Math.cos(a) * v, rnd(10, 34), Math.sin(a) * v], { kind: PUFF.fire, size: rnd(5, 10), grow: 14, life: rnd(0.3, 0.65), col: [3.2, 0.95, 0.14], a: 0.8, drag: 2.4 }); }
      for (let i = 0; i < 16; i++) { const a = i / 16 * 6.283, v = rnd(26, 44); throwBit([p[0] + Math.cos(a) * 6, p[1], p[2] + Math.sin(a) * 6], [Math.cos(a) * v, rnd(6, 20), Math.sin(a) * v], { kind: PUFF.smoke, size: rnd(5, 9), grow: 13, life: rnd(0.7, 1.5), col: [0.3, 0.125, 0.07], a: 0.5, drag: 2.2 }); }
      burst(p, 46, 90, { col: [3, 1.1, 0.2], life: 0.9, fall: 90 }, 34); continue;
    }
    const thrown = q.fromZ < 100, over = thrown ? Math.hypot(q.x - q.fromX, q.y - q.fromY) * 0.3 : 0, u = Math.min(1, q.age / q.lasts), w = thrown ? u : u * u, at = (v) => [q.fromX + (q.x - q.fromX) * v, y0 + (thrown ? q.fromZ * 0.86 : q.fromZ * 1.5) * (1 - v) + 4 * over * v * (1 - v), -(q.fromY + (q.y - q.fromY) * v)], here = at(w); if (Math.hypot(here[0] - eye[0], here[2] - eye[2]) > 900) continue;
    // A stone on fire, with a tail as long as the way it has come in the last third of a second.
    const tail = Array.from({ length: 9 }, (_, i) => at(Math.max(0, w - (1 - i / 8) * 0.3 * (0.25 + u)))), size = 1.6 + u * 2.6; ribbon(tail, (v) => 0.6 + v * size * 1.5, (v) => v * v * (0.25 + u * 0.9), RED);
    for (let i = 0; i < 4; i++) { const v = Math.max(0, w - i * 0.022); puff(at(v), size * (2.1 - i * 0.3), [3.4, 1.15 - i * 0.18, 0.16], 0.85, PUFF.fire, q.x + i * 1.7, (t * 1.3 + i * 0.27) % 1); } puff(here, size * 1.2, [0.05, 0.02, 0.02], 0.95, PUFF.smoke, t * 6);
    if (Math.random() < dt * 40) throwBit(here, [rnd(-6, 6), rnd(2, 12), rnd(-6, 6)], { kind: PUFF.smoke, size: rnd(2, 4), grow: 5, life: rnd(0.6, 1.3), col: [0.1, 0.05, 0.065], a: 0.5, drag: 1.2 });
    lights.push({ at: here, r: 130, col: [1, 0.4, 0.09], k: 20 + 90 * w, fog: 0.5 });
  }
  for (const q of F.burns) {
    const far = Math.hypot(q.x - eye[0], -q.y - eye[2]); if (far > 500) continue; const k2 = Math.max(0, 1 - (g.t - q.from) / (q.until - q.from)), n = far < 200 ? 26 : 12;
    if (Math.random() < dt * n * (0.4 + k2)) { const a = rnd(0, 6.283), r = Math.sqrt(Math.random()) * q.wide * 0.86, x = q.x + Math.cos(a) * r, y = q.y + Math.sin(a) * r; throwBit([x, ground(x, y) + 1.2, -y], [rnd(-1.5, 1.5), rnd(7, 15), rnd(-1.5, 1.5)], { kind: PUFF.fire, size: rnd(2.6, 5.4) * (0.5 + 0.5 * k2), grow: 1.5, life: rnd(0.45, 0.95), col: [2.9, 0.85, 0.12], a: 0.7, drag: 0.8 }); if (Math.random() < 0.3) throwBit([x, ground(x, y) + 5, -y], [rnd(1, 5), rnd(9, 15), rnd(-4, 1)], { kind: PUFF.smoke, size: rnd(3, 5), grow: 5, life: rnd(1, 2), col: [0.07, 0.04, 0.055], a: 0.4, drag: 0.7 }); }
    lights.push({ at: [q.x, ground(q.x, q.y) + 7, -q.y], r: 95, col: [1, 0.36, 0.07], k: 40 * k2 * (0.85 + 0.3 * Math.sin(t * 13 + q.x)), fog: 0.35, low: 1 });
  }
};
const common = WL.Engine.prototype.setCommon; WL.Engine.prototype.setCommon = function (scene, ...rest) { common.call(this, scene, ...rest); this.common.uHeat = scene.heat ?? [0, 0, 0, 0]; this.common.uRing = scene.rings ?? NONE; };
/** Nothing of the moor grows on the sand; it gives out bit by bit on the way there. */
const bare = (x, y) => y < -520 && G.h3(Math.round(x * 3), Math.round(y * 3), 41) < smooth(-600, -690, y + G.noise(x * 0.012, y * 0.012, 6) * 60);
WL.sands = { bare, skyfire, beyond, deep, places: P, weather, packs: ["southroad", "drifts", "bones"] };
})();
