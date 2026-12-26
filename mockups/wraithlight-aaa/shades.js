// Those who are not on the way to anything: the one who held the keep's gate and froze there, the one who reads the water in
// the chapel, and the mason who built the bridge in the gorge and fell off it; and what can be found where they are.
//
// Load it after keep.js, gulch.js and lugh.js, and before save.js. Without it they are not there, and nothing speaks of them.
"use strict";
WL.part(() => {
const G = WL.geo, { clamp, mix, smooth, add, mul, noise, MAT } = G, TAU = Math.PI * 2, L = WL.lugh; if (!L?.again || !WL.soldier || !WL.folk?.innkeeper || !WL.villager) return;
const RIME = [[0.015, 0.05, 0.13], [0.42, 0.78, 1.1]], DUST = [[0.13, 0.09, 0.06], [0.95, 0.8, 0.58]];
/** Somebody made already, in other clothes. */
const dyed = (make, dark, light, grey) => (fine) => { const m = make(fine), v = m.v; for (let i = 0; i < v.length; i += 24) { const k = Math.round(v[i + 12]), l = clamp(0.3 * v[i + 8] + 0.6 * v[i + 9] + 0.1 * v[i + 10]) ** 0.6; if (k === MAT.cloth) for (let q = 0; q < 3; q++) v[i + 8 + q] = mix(dark[q], light[q], l); else if (k === MAT.hair) for (let q = 0; q < 3; q++) v[i + 8 + q] = grey[q] * mix(0.5, 1.1, l); } return m; };
L.put("shade", L.again(WL.soldier.make, ...RIME, 0.1), WL.soldier.R, WL.soldier.stance, 4.4);
L.put("mason", L.again(WL.folk.innkeeper, ...DUST, 0.08), WL.folk.R1, WL.folk.STANCE.innkeeper, 6.7);
L.put("seer", dyed(WL.villager.make, [0.045, 0.012, 0.12], [0.5, 0.26, 0.86], [0.8, 0.82, 0.9]), WL.villager.R, WL.villager.stance, 9.1);
// And those who live in the town, or just outside of it (town.js, shop.js).
/** The witch's is green. */
const fleshed = (make) => (fine) => { const m = make(fine), v = m.v; for (let i = 0; i < v.length; i += 24) if (Math.round(v[i + 12]) !== MAT.cloth && Math.round(v[i + 12]) !== MAT.hair && v[i + 9] > v[i + 8] * 1.25 && v[i + 9] > v[i + 10] * 1.25) { const l = clamp(v[i + 9] * 1.5) ** 0.7; for (let q = 0; q < 3; q++) v[i + 8 + q] = [0.8, 0.47, 0.32][q] * mix(0.35, 1, l); } return m; };
if (WL.witch) L.put("tinker", fleshed(dyed(WL.witch.make, [0.03, 0.05, 0.12], [0.95, 0.42, 0.12], [0.62, 0.16, 0.05])), WL.witch.R, WL.witch.stance, 3.3);
L.put("watch", dyed(WL.soldier.make, [0.01, 0.03, 0.1], [0.16, 0.36, 0.95], [0.8, 0.6, 0.15]), WL.soldier.R, WL.soldier.stance, 7.9);
L.put("smith", dyed(WL.folk.innkeeper, [0.03, 0.02, 0.016], [0.5, 0.24, 0.1], [0.5, 0.15, 0.035]), WL.folk.R1, WL.folk.STANCE.innkeeper, 5.2);
L.put("chandler", dyed(WL.villager.make, [0.16, 0.012, 0.012], [0.95, 0.24, 0.1], [0.75, 0.72, 0.66]), WL.villager.R, WL.villager.stance, 2.7);
/** And the child, who is the warden without the bow, in red, with a head as big as a child's is. */
{ const F = WL.folk, HEAD = 1.5, R = { ...F.R2, pose(a, at, yaw, size, ground, M) {
    F.R2.pose(a, at, yaw, size, ground, M); const h = F.B.head * 16, J = F.R2.J.head, c = [0, 1, 2].map((r) => M[h + r] * J[0] + M[h + 4 + r] * J[1] + M[h + 8 + r] * J[2] + M[h + 12 + r]);
    for (const n of F.NAMES) if (/^(head|jaw|lid|eye)/.test(n)) { const o = F.B[n] * 16; for (let q = 0; q < 12; q++) if (q % 4 < 3) M[o + q] *= HEAD; for (let r = 0; r < 3; r++) M[o + 12 + r] = c[r] + (M[o + 12 + r] - c[r]) * HEAD; } return M; } };
  // From one foot to the other, and looking up at him.
  const stance = (t, a) => { const p = F.STANCE.warden(t * 1.7, a), up = Math.abs(Math.sin(t * 2.1)); return { ...p, hip: [Math.sin(t * 2.1) * 1.1, p.hip[1] + up * 0.7, 0], head: [p.head[0] - 0.26 * a.near, p.head[1], p.head[2] + 0.1 * Math.sin(t * 0.8)], hl: [-4.2, -29.2, -4.4], el: [-0.7, 0, 0.8], gl: [-0.25, -0.1, 1], dl: [-0.05, -1, -0.2] }; };
  L.put("child", dyed((fine) => F.warden(fine, true), [0.1, 0.006, 0.008], [1.0, 0.09, 0.05], [0.4, 0.2, 0.06]), R, stance, 1.9); }
WL.shades = true;
});
(() => {
const K = WL.keep, U = WL.gulch, goer = WL.goer; if (!WL.shades || !goer || !K || !U?.GORGE) { WL.shades = null; return; }
const G = WL.geo, { mix, smooth, add, noise, h3, MAT } = G, TAU = Math.PI * 2, KX = 20000, at = (x, h, y) => [x, h, -y], realm = window.RPG("realms").realm;
const TORC = { x: KX + 874, y: 232 }, FONT = { x: KX + 800, y: 434, h: 48 }, PAY = realm("gulch").actors.find((q) => q.id === "masons-scrolls"), RX = PAY.x - 70, RY = PAY.y + 8, UP = 60;
const STONE = [0.27, 0.285, 0.345, 1], mas = [MAT.masonry, 0.8, 0, 0], gilt = [MAT.iron, 0.24, 1, 0], wood = [MAT.wood, 0.8, 0, 0], GOLD = [1, 0.62, 0.17, 1];
const plain = [MAT.plain, 0.85, 0, 0], pale = (a, b) => { const k = 0.75 + 0.5 * noise(a, b, 3) - 0.25 * smooth(0.62, 0.8, noise(a * 3, b * 3, 5)); return [0.78 * k, 0.77 * k, 0.84 * k, 1]; };
/** Turned, from the floor up: [height, how far out]. */
const turned = (m, x, y, h, P, o) => m.tube(P.map(([a]) => at(x, h + a, y)), (u) => { const q = u * (P.length - 1), i = Math.min(P.length - 2, Math.floor(q)); return mix(P[i][1], P[i + 1][1], q - i); }, { sides: 8, seg: (P.length - 1) * 4, ...o });
function font() { const m = new G.Mesh(); turned(m, FONT.x, FONT.y, FONT.h, [[0, 12], [2.4, 12], [3, 9.5], [5, 8], [6, 5], [13, 4.2], [16, 5.4], [18.5, 10], [21, 12.4], [25, 12.8], [25.6, 12.2], [25.4, 10.6], [23, 9.8]], { col: (u, v) => pale(u * 9, v * 14), mat: plain }); for (let i = 0; i < 8; i++) { const a = (i + 0.5) / 8 * TAU; m.tube([at(FONT.x + Math.sin(a) * 11.2, FONT.h + 22, FONT.y + Math.cos(a) * 11.2), at(FONT.x + Math.sin(a) * 12.6, FONT.h + 22, FONT.y + Math.cos(a) * 12.6)], 1.3, { sides: 10, seg: 2, col: GOLD, mat: gilt }); } return m; }
function pool() { const m = new G.Mesh(); m.grid(12, 40, (u, v) => at(FONT.x + Math.sin(v * TAU) * u * 10.6, FONT.h + 24.4, FONT.y + Math.cos(v * TAU) * u * 10.6), { wrap: true, pole: () => [0, 1, 0], col: (u, v) => { const w = 0.5 + 0.5 * Math.sin(u * 16 + Math.sin(v * TAU * 3) * 1.4); return [mix(0.05, 0.5, w * w), mix(0.28, 0.95, w * w), mix(0.62, 1.3, w * w), 1]; }, mat: [MAT.glow, 1, 0.12, 0] }); return m; }
function stub() { const m = new G.Mesh(); turned(m, TORC.x, TORC.y, 0, [[0, 8], [2, 8], [2.6, 6.4], [9, 5.8], [11, 6.4], [12.2, 6.2]], { col: (u, v) => pale(u * 6, v * 9), mat: plain, sides: 12 }); m.box(TORC.x - 5.4, 12, -TORC.y - 5.4, TORC.x + 5.4, 13.4, -TORC.y + 5.4, { col: [0.36, 0.016, 0.03, 1], mat: [MAT.cloth, 0.9, 0, 0] }); return m; }
/** The torc, twisted, with a ball at either end of it, stood on its edge. */
function torc() { const m = new G.Mesh(), P = Array.from({ length: 41 }, (_, i) => { const a = 0.34 + i / 40 * (TAU - 0.68); return [Math.sin(a) * 5, 5.4 - Math.cos(a) * -5, 0]; }); m.tube(P, (u, a) => 0.78 + 0.2 * Math.sin(u * 110 + a * 2), { sides: 14, seg: 160, col: GOLD, mat: gilt }); for (const p of [P[0], P[40]]) m.tube([-1.5, -1.2, -0.6, 0, 0.6, 1.2, 1.5].map((d) => add(p, [0, d, 0])), (u) => 1.55 * Math.sqrt(Math.max(0.001, 1 - (u * 2 - 1) ** 2)), { sides: 16, seg: 16, col: [1, 0.5, 0.12, 1], mat: gilt }); return m; }
/** Where he slept: straw and a blanket, a table he made too well, a barrel, and his tools up against the wall. */
function lodging() {
  const m = new G.Mesh(), bx = RX + 88, by = RY + 20, W = [0.2, 0.11, 0.055, 1], r = G.dice(8);
  m.box(bx - 13, UP, -by - 9, bx + 13, UP + 4, -by + 9, { col: W, mat: wood }); m.grid(26, 18, (u, v) => at(bx - 12 + u * 24, UP + 4 + 2.6 * Math.sin(Math.min(1, v * 6, (1 - v) * 6) * 1.57) * Math.min(1, u * 7, (1 - u) * 7) + 0.7 * noise(u * 7, v * 6, 2), by - 8 + v * 16), { uv: (u, v) => [u * 14, v * 9], col: (u, v) => (u < 0.24 ? [0.62, 0.56, 0.45, 1] : [...(Math.floor(v * 7) % 2 ? [0.5, 0.05, 0.035] : [0.55, 0.3, 0.04]), 1]), mat: [MAT.cloth, 0.9, 0, 0] });
  const tx = RX + 86, ty = RY - 24; m.box(tx - 14, UP + 12, -ty - 6, tx + 14, UP + 13.6, -ty + 6, { col: W, mat: wood }); for (const a of [-1, 1]) for (const b of [-1, 1]) m.box(tx + a * 11.5 - 1, UP, -ty + b * 4 - 1, tx + a * 11.5 + 1, UP + 12, -ty + b * 4 + 1, { col: W, mat: wood });
  m.tube([[0, 4.8], [2, 5.2], [7, 6.2], [12, 5.2], [14, 4.8]].map(([h]) => at(RX + 42, UP + h, RY - 26)), (u) => 4.8 + 1.4 * Math.sin(u * Math.PI), { sides: 20, seg: 14, col: W, mat: wood }); for (const h of [2.6, 11]) m.tube([at(RX + 42, UP + h, RY - 26), at(RX + 42, UP + h + 1.2, RY - 26)], 6.05, { sides: 20, seg: 2, col: [0.09, 0.095, 0.115, 1], mat: [MAT.iron, 0.45, 0, 0] });
  // A mallet, a chisel, a pair of dividers and a block with a line scratched across it that is quite straight.
  m.tube([at(tx - 8, UP + 14.6, ty), at(tx - 1, UP + 14.6, ty + 1)], 0.55, { sides: 8, seg: 4, col: W, mat: wood }); m.tube([at(tx - 1.4, UP + 15.4, ty - 1.6), at(tx - 1.4, UP + 15.4, ty + 3.6)], 1.7, { sides: 10, seg: 4, col: [0.34, 0.2, 0.09, 1], mat: wood }); m.tube([at(tx + 4, UP + 14.2, ty - 2), at(tx + 9, UP + 14.2, ty + 2)], (u) => 0.5 * (1 - 0.6 * u), { sides: 6, seg: 4, col: [0.3, 0.31, 0.34, 1], mat: [MAT.iron, 0.3, 0, 0] });
  // And the ground about the foot of his two blocks, so that there is no seeing under them.
  m.grid(30, 24, (u, v) => { const x = RX - 116 + u * 122, y = RY - 58 + v * 100; return at(x, -1.6 + 1.2 * noise(x * 0.06, y * 0.06, 2), y); }, { flip: true, uv: (u, v) => [u * 7, v * 6], col: (u, v) => { const k = 0.7 + 0.5 * noise(u * 20, v * 16, 3); return [0.085 * k, 0.08 * k, 0.07 * k, 1]; }, mat: [MAT.turf, 0.9, 0, 0] }); m.grid(30, 24, (u, v) => { const x = RX - 116 + u * 122, y = RY - 58 + v * 100; return at(x, -1.6 + 1.2 * noise(x * 0.06, y * 0.06, 2), y); }, { uv: (u, v) => [u * 7, v * 6], col: (u, v) => { const k = 0.7 + 0.5 * noise(u * 20, v * 16, 3); return [0.085 * k, 0.08 * k, 0.07 * k, 1]; }, mat: [MAT.turf, 0.9, 0, 0] });
  for (const [x, y, s] of [[RX + 52, RY + 28, 7], [RX + 64, RY + 29, 5]]) m.box(x - s, UP, -y - 5, x + s, UP + s * 1.3, -y + 5, { col: STONE, mat: mas }); for (let i = 0; i < 160; i++) { const x = bx + r(-19, 17), y = by + r(-14, 10), a = r(0, TAU); m.tube([at(x, UP + r(0.2, 1), y), at(x + Math.cos(a) * 5, UP + r(0.2, 1.6), y + Math.sin(a) * 5)], 0.17, { sides: 3, seg: 1, col: [0.42, 0.3, 0.1, 1], mat: [MAT.plain, 0.9, 0, 0] }); }
  return m;
}
/** The rock round it: a vault, two ends to that, the way in, and the face of the cliff over the way in. */
function cave() {
  const m = new G.Mesh(), arc = (a, half, spring, rise) => [Math.cos(a) * half, spring + Math.sin(a) * rise], hue = (x, h, y) => { const k = 0.6 + 0.7 * noise(x * 0.12, h * 0.12, y * 0.12), o = smooth(0.55, 0.8, noise(x * 0.05, h * 0.1, y * 0.05)); return [mix(0.17, 0.42, o) * k, mix(0.15, 0.27, o) * k, mix(0.21, 0.12, o) * k, 1]; };
  const both = (n, k, f) => { for (const flip of [false, true]) m.grid(n, k, (u, v) => { const [x, h, y] = f(u, v), b = 2.2 * (noise(x * 0.11, h * 0.11, y * 0.11) - 0.5); return at(x + b, h + b, y + b); }, { flip, uv: (u, v) => { const [x, h, y] = f(u, v); return [(x + y) * 0.06, h * 0.06]; }, col: (u, v) => hue(...f(u, v)), mat: [MAT.rock, 0.85, 0, 0] }); };
  // Across the room, wall and vault and wall; v goes from one side's floor over to the other's.
  const over = (v, half, spring, rise) => (v < 0.25 ? [half, spring * v * 4] : v > 0.75 ? [-half, spring * (1 - v) * 4] : arc((v - 0.25) * 2 * Math.PI, half, spring, rise)), x0 = RX + 24, x1 = RX + 106;
  both(30, 60, (u, v) => { const [a, h] = over(v, 38, 34, 20); return [mix(x0, x1, u), UP - 1 + h, RY + a]; }); both(16, 60, (u, v) => { const [a, h] = over(v, 38, 34, 20); return [x1 - 0.5, UP - 1 + h * mix(0.02, 1, u), RY + a * u]; });
  both(14, 44, (u, v) => { const [a, h] = over(v, 20.5, 28, 20); return [RX - 3 + u * 28, UP - 1 + h, RY + a]; });
  // The face of it, out from the arch to where the cliff takes over; and the same again on the inside.
  both(22, 60, (u, v) => { const [a, h] = over(v, 20.5, 28, 20), t = v * Math.PI, w = u ** 0.9; return [RX - 3 + 9 * u * u + 5 * u * (noise(v * 9, u * 5, 2) - 0.5), UP + mix(h - 1, v < 0.12 || v > 0.88 ? h - 14 * u : 40 + 58 * Math.sin(t), w), RY + mix(a, Math.cos(t) * 62, w)]; });
  both(8, 60, (u, v) => { const [a, h] = over(v, 20.5, 28, 20), [b, g] = over(v, 38, 34, 20); return [RX + 24, UP - 1 + mix(h, g, u), RY + mix(a, b, u)]; });
  // And a lid, for whoever looks down on it from the bridge.
  both(24, 24, (u, v) => [RX + 2 + u * 116, UP + 92 + 34 * smooth(0, 0.3, u) + 14 * (noise(u * 6, v * 6, 4) - 0.5), RY - 58 + v * 116]);
  return m;
}
/** Four hundred years' wages, in the bag they were paid in. */
function purse() { const m = new G.Mesh(), r = G.dice(4), P = [[0, 1], [0.6, 4], [2, 5], [4, 4.6], [6, 2.8], [7, 1.4], [8, 1.7], [9, 2.6]]; m.tube(P.map(([h]) => [0, h, 0]), (u, a) => { const q = u * (P.length - 1), i = Math.min(P.length - 2, Math.floor(q)); return mix(P[i][1], P[i + 1][1], q - i) * (1 + 0.1 * Math.sin(a * 9) * smooth(0.4, 0.8, u)); }, { sides: 40, seg: 36, uv: (u, v) => [v * 4, u * 3], col: [0.3, 0.12, 0.05, 1], mat: [MAT.leather ?? MAT.cloth, 0.7, 0, 0] }); m.tube(Array.from({ length: 25 }, (_, i) => [Math.sin(i / 24 * TAU) * 1.75, 7, Math.cos(i / 24 * TAU) * 1.75]), 0.34, { sides: 6, seg: 30, col: GOLD, mat: gilt }); for (let i = 0; i < 17; i++) { const a = r(0, TAU), d = r(4.6, 9), c = [Math.sin(a) * d, 0.25 + r(0, 0.5), Math.cos(a) * d]; m.tube([c, add(c, [r(-0.12, 0.12), 0.36, r(-0.12, 0.12)])], 1.15, { sides: 14, seg: 2, col: GOLD, mat: gilt }); m.grid(3, 14, (u, v) => add(c, [Math.sin(v * TAU) * u * 1.15, 0.38, Math.cos(v * TAU) * u * 1.15]), { wrap: true, pole: () => [0, 1, 0], col: GOLD, mat: gilt }); } return m; }
let ring = null, bag = null; const T = WL.M4.trs;
K.parts.push([font], [pool, { noShadow: 1, glow: 1 }], [stub], [torc, {}, (o) => (ring = o)]); K.lit.push({ x: 800, y: 434, z: FONT.h + 27, reach: 90, col: [0.2, 0.62, 1], k: 60 }, { x: 874, y: 232, z: 18, reach: 56, col: [1, 0.7, 0.26], k: 26, gone: "keep-torc" });
K.each = (g, t) => { if (ring) { ring.hidden = g.taken.has("keep-torc"); ring.model = T([TORC.x, 13.2 + 0.5 * Math.sin(t * 1.4), -TORC.y], t * 0.7, 1); } };
const P = U.GORGE, each = P.each; P.nook = (k, x, y) => x > 288 && x < 496 && y > 416 && y < 496 && [20, 40, 60].includes(Math.round(P.C.floor[k])); P.parts.push([cave], [lodging], [purse, {}, (o) => { bag = o; o.model = T([PAY.x, UP, -PAY.y], 0.4, 1); }]); P.fires.push({ x: PAY.x - 34000 + 24, y: PAY.y + 6, z: UP + 30, none: 1, col: [1, 0.55, 0.2], k: 120, reach: 110, rank: 0.9, when: () => true });
P.each = (s, dt, t, first) => { each?.(s, dt, t, first); if (bag) bag.hidden = s.him.g.taken.has(PAY.id); };
WL.goer = (D, solids, more) => { const h = goer(D, [...solids, [TORC.x, TORC.y, 9, 1e9]], more); if (h.by) for (const d of [realm("keep").actors.find((q) => q.id === "keep-torc"), PAY]) (h.finds ??= []).push({ id: d.id, d, x: d.x, y: d.y, get gone() { return h.g.taken.has(d.id); } }); return h; };
})();
