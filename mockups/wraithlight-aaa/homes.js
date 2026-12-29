// Two people who used to be stood out on the open moor, and what is round each of them now: the warden's lookout at the edge
// of the trees, with the goblins' camp due north of it, and the villager's cottage by the road. Neither is in the game, where
// the one stands in a wood and the other in a village. Where they are to stand is in people.js.
//
// The ground is made level for both, and what grew there is gone. Load it after inn.js and people.js.
"use strict";
window.WL = window.WL || {};
if (WL.inn && WL.town?.house && WL.waste) (() => {
const G = WL.geo, { MAT, add, h3 } = G, TAU = Math.PI * 2, { n, beam, line, smooth, mix, mix3, q4, IRON } = WL.waste.tools, noise = (...p) => 0.5 + 0.5 * G.noise(...p);
const CAMP = { x: 474, y: 899, level: 28.6 }, FIRE = [479, 886], HOUSE = { id: "cottage", x: 716, y: 1778, w: 78, d: 56, turn: 0, doorW: 20, doorH: 34, eave: 48, chimney: 22, roofing: "shake", lived: true, sign: false, windows: { south: [12, 66], east: [28], north: [22, 58], west: [28] } }, FRONT = HOUSE.d / 2;
// -------------------------------------------------- the ground
const out = (x, y, [x0, y0, x1, y1]) => Math.hypot(Math.max(x0 - x, 0, x - x1), Math.max(y0 - y, 0, y - y1));
/** Each of them: what is level, how high, how far off that is let down to what is round it, and what is trodden. */
const SITES = [
  { box: [448, 874, 516, 916], level: CAMP.level, wide: 46, trod: (x, y) => Math.min(Math.hypot((x - 468) / 1.25, y - 896) - 15, out(x, y, [494, 878, 517, 912])) },
  { box: [634, 1730, 800, 1812], level: 0, wide: 40, trod: (x, y) => Math.min(out(x, y, [677, 1750, 755, 1806]), out(x, y, [712, 1730, 720, 1750]), Math.abs(x - mix(716, 727, smooth(1735, 1664, y))) - 6 + (y < 1660 || y > 1750 ? 99 : 0), out(x, y, [640, 1738, 668, 1788])) },
];
{
  const D = window.GLIDE, f = D.fine, bytes = (s) => { const b = atob(s), w = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) w[i] = b.charCodeAt(i); return w; }, text = (w) => { let t = ""; for (let i = 0; i < w.length; i += 32768) t += String.fromCharCode.apply(null, w.subarray(i, i + 32768)); return btoa(t); };
  const h = bytes(f.h), hi = new Int16Array(h.buffer), s = bytes(f.s);
  for (const { box, level, wide, trod } of SITES) for (let j = Math.floor((box[1] - 90 - f.y0) / f.step); f.y0 + j * f.step < box[3] + 90; j++) for (let i = Math.floor((box[0] - 90 - f.x0) / f.step); f.x0 + i * f.step < box[2] + 90; i++) {
    const k = j * f.n + i, x = f.x0 + i * f.step, y = f.y0 + j * f.step, d = Math.max(0, trod(x, y)); hi[k] = Math.round(mix(hi[k], level * 64, 1 - smooth(4, wide, out(x, y, box)))); if (d < 60) s[k * 4 + 1] = Math.min(s[k * 4 + 1], Math.round(d * 4));
  }
  f.h = text(h); f.s = text(s); D.feats = D.feats.filter((q) => SITES.every(({ box }) => out(q[1], q[2], box) > (/TREE/.test(q[0]) ? 12 : 3)));
}
const bare = WL.sands.bare; WL.sands.bare = (x, y) => SITES.some((q) => q.trod(x, y) < 1) || bare(x, y);
// -------------------------------------------------- what they are made of
const BARK = [0.2, 0.145, 0.1], RUST = [0.4, 0.2, 0.07], FIR = [0.05, 0.13, 0.06], STRAW = [0.62, 0.42, 0.15], CLOTH = [MAT.cloth, 0.9, 1, 0], HAIR = [MAT.hair, 0.85, 0, 0], wood = (k = 1, c = [0.1, 0.06, 0.036]) => ({ col: q4(c, k), mat: [MAT.wood, 0.8, 0, 0] }), HEMP = { col: [0.4, 0.29, 0.14, 1], mat: CLOTH };
const stick = (m, a, b, r, f, k = 1, bend = 0.5) => m.tube([a, [mix(a[0], b[0], 0.5) + bend, mix(a[1], b[1], 0.5) + bend * 0.4, mix(a[2], b[2], 0.5) - bend], b], (u, v) => r * (1 - 0.25 * u) * (1 + 0.12 * Math.sin(v * 3 + u * 11)), { sides: n(8, f, 4), seg: n(8, f, 3), uv: (u, v) => [v * 2, u * 6], col: q4(BARK, k), mat: [MAT.bark, 0.85, 0, 0] });
/** A log on its side, sawn at both ends. */
const log = (m, a, b, R, f, k = 1) => { m.tube([a, b], (u, v) => R * (1 + 0.05 * Math.sin(v * 5)), { sides: n(14, f, 7), seg: n(4, f, 1), uv: (u, v) => [v * 6, u * 6], col: q4(BARK, k), mat: [MAT.bark, 0.9, 0, 0] }); const d = G.norm(G.sub(b, a)), x = G.norm(G.cross([0, 1, 0], d)), y = G.cross(d, x); for (const [c, e] of [[a, -1], [b, 1]]) m.grid(n(4, f, 2), n(14, f, 7), (u, v) => [0, 1, 2].map((i) => c[i] + (x[i] * Math.cos(v * TAU) + y[i] * Math.sin(v * TAU)) * R * u + d[i] * e * 0.05), { wrap: true, flip: e > 0, pole: () => G.mul(d, e), col: (u) => q4([0.55, 0.37, 0.19], 0.75 + 0.25 * Math.sin(u * 19)), mat: [MAT.wood, 0.9, 0, 0] }); };
/** Something round, stood up: how wide it is at each height, from the bottom to the top. */
const turned = (m, [x, y, z], h, R, f, o) => m.grid(n(18, f, 7), n(22, f, 9), (u, v) => [x + Math.sin(v * TAU) * R(u), y + u * h, z + Math.cos(v * TAU) * R(u)], { wrap: true, pole: (u) => [0, u > 0.5 ? 1 : -1, 0], ...o });
/** Cloth hung or laid, in stripes. `at(u, v)` is where it is, and `c` its colours. */
const cloth = (m, at, c, f, across = 7, seen = [0, 1, 0]) => { for (const e of [0, 1]) { const g = new G.Mesh(); g.grid(n(14, f, 4), n(20, f, 6), (u, v) => add(at(u, v), G.mul(seen, e ? -0.12 : 0.12)), { flip: !!e, uv: (u, v) => [v * 9, u * 7], col: (u, v) => q4(c[Math.floor(u * across) % c.length], 0.85 + 0.3 * noise(u * 9, v * 9, e)), mat: CLOTH }); m.merge(g); } };
// -------------------------------------------------- the warden's
const C = (x, y, h = 0) => [x - CAMP.x, h, CAMP.y - y];
/** Poles from a ridge down to the ground, open to the west and the fire, and covered with bracken and fir: she built it in an afternoon. */
function shelter(f) {
  const m = new G.Mesh(), r = G.dice(31), [X0, X1, Y0, Y1, TOP] = [495, 519, 877, 913, 23], at = (u, v, o = 0) => C(mix(X1, X0 - 2.5, u) + o * 0.69, mix(Y0 - 2, Y1 + 2, v), mix(0.2, TOP + 1.6, u) + o * 0.72);
  for (const y of [Y0, Y1]) { stick(m, C(X0, y, -2), C(X0 + 0.4, y, TOP), 1.5, f, 1.1, 0.3); for (const e of [-1, 1]) stick(m, C(X0 + 0.3, y, TOP - 1.5), C(X0 + e * 2.6, y + 0.4, TOP + 4), 0.8, f, 1.1, 0.1); } stick(m, C(X0 + 0.3, Y0 - 5, TOP + 0.8), C(X0 + 0.3, Y1 + 5, TOP + 1.2), 1.25, f, 1.2, 0.4);
  for (let i = 0; i < n(9, f, 4); i++) { const v = (i + 0.5) / n(9, f, 4); stick(m, at(-0.06, v), at(1.09, v + 0.02 * Math.sin(i * 3)), 0.75, f, 0.8 + r() * 0.5, 0.3); }
  // The cover, in five coats from the bottom up, and a good deal of it hanging loose.
  const coat = (u, v) => { const w = u * 5 + 0.2 * noise(v * 7, Math.floor(u * 5)); return 1.2 + 1.5 * (1 - (w % 1)) ** 1.5 + 0.7 * noise(v * 40, u * 12, 3); }, tone = (u, v, k) => q4(mix3(mix3(RUST, [0.28, 0.19, 0.09], noise(v * 11, u * 6)), FIR, smooth(0.52, 0.64, noise(v * 4.2, u * 3.1, 9))), k * (0.6 + 0.8 * noise(v * 60, u * 7, 2)));
  for (const e of [0, 1]) m.grid(n(34, f, 8), n(70, f, 12), (u, v) => at(u * 1.02, v, e ? 0.6 : coat(u, v)), { flip: !e, uv: (u, v) => [v * 50, u * 12], col: (u, v) => tone(u, v, e ? 0.35 : 1), mat: HAIR });
  for (let i = 0; i < n(1500, f, 90); i++) { const u = (Math.floor(r() * 5) + 0.05 + r() * 0.5) / 5, v = r(), l = 2.5 + r() * 3.4, a = at(u + 0.03, v, coat(u, v)), b = at(Math.max(-0.02, u - l / 33), v + (r() - 0.5) * 0.09, coat(u, v) + 0.4 + r()); m.tube([a, add(G.mul(add(a, b), 0.5), [0, 0.5, 0]), b], (t) => 0.3 * (1 - 0.8 * t), { sides: 4, seg: 2, uv: (t, w) => [w, t * 3], col: tone(u, v, 0.85 + r() * 0.6), mat: HAIR }); }
  // A windbreak at the far end, and what is slept on and under.
  for (let i = 0; i < n(12, f, 5); i++) { const x = mix(X0 + 2, X1 - 3, i / (n(12, f, 5) - 1)); stick(m, C(x, Y1 + 1, -1), C(x - 0.4, Y1 + 0.6, mix(TOP - 1, 3.4, i / (n(12, f, 5) - 1))), 0.95, f, 0.7 + r() * 0.6, 0.15); }
  const bed = (u, v, o = 0) => { const a = u * 2 - 1, b = v * 2 - 1, k = Math.max(0, (1 - a ** 6) * (1 - b ** 6)); return C(505.5 + a * 6.6, 895 + b * 13.5, 0.2 + (2.6 + o) * k ** 0.4 + (o ? 0.8 * noise(u * 4, v * 6) : 0)); };
  m.grid(n(16, f, 6), n(24, f, 8), (u, v) => bed(u, v), { uv: (u, v) => [v * 20, u * 9], col: (u, v) => q4(mix3(RUST, STRAW, noise(u * 9, v * 20)), 0.7 + 0.5 * noise(u * 20, v * 50)), mat: HAIR });
  cloth(m, (u, v) => bed(0.03 + v * 0.94, 0.03 + u * 0.66, 0.9), [[0.42, 0.04, 0.06], [0.42, 0.04, 0.06], [0.75, 0.46, 0.08], [0.03, 0.24, 0.27], [0.75, 0.46, 0.08]], f, 15); { const p = C(499.6, 905.6, 4), q = C(510.6, 905, 4); m.tube([p, G.mul(add(p, q), 0.5), q], (u) => 2 * Math.sin(Math.min(1, 0.25 + u * 5, 0.25 + (1 - u) * 5) * Math.PI / 2), { sides: n(14, f, 6), seg: n(14, f, 5), uv: (u, v) => [v * 3, u * 6], col: (u) => q4(u % 0.2 < 0.05 ? [0.75, 0.46, 0.08] : [0.05, 0.16, 0.36], 1), mat: CLOTH }); }
  // The bow against the post, and the arrows.
  const w = C(X0 - 1.8, Y0 + 1.5); m.tube(Array.from({ length: 13 }, (_, i) => { const u = i / 12 * 2 - 1; return add(w, [-2.4 + 2.6 * u * u + 0.02 * i, 11 + u * 10.6, 0.8 - u * 0.7]); }), (u) => 0.42 * (1 - 0.6 * Math.abs(u * 2 - 1)), { sides: n(8, f, 4), seg: n(24, f, 6), col: [0.34, 0.12, 0.05, 1], mat: [MAT.wood, 0.4, 0, 0] }); line(m, add(w, [0.2, 0.6, 1.5]), add(w, [0.4, 21.4, 0.1]), 0, 0.09, HEMP, 2);
  const c = C(X0 - 2.6, Y1 - 3); m.tube([add(c, [0, 0, 0]), add(c, [1.6, 10, 0])], 1.55, { sides: n(12, f, 6), seg: 2, uv: (u, v) => [v * 4, u * 5], col: [0.22, 0.08, 0.035, 1], mat: [MAT.leather ?? MAT.cloth, 0.6, 0, 0] }); for (const u of [0.12, 0.9]) m.tube([add(c, [1.6 * u, 10 * u - 0.4, 0]), add(c, [1.6 * u + 0.12, 10 * u + 0.4, 0])], 1.72, { sides: n(12, f, 6), seg: 1, col: [0.95, 0.6, 0.18, 1], mat: [MAT.gold, 0.35, 0, 0] });
  for (let i = 0; i < n(9, f, 5); i++) { const a = i * 2.4, p = add(c, [1.6 + Math.cos(a) * 0.8, 9.6, Math.sin(a) * 0.8]), e = add(p, [0.7 + Math.cos(a) * 0.5, 5 + (i % 3) * 0.6, Math.sin(a) * 0.5]); line(m, p, e, 0, 0.12, wood(3), 1); for (let k = 0; k < 3; k++) { const b = k * TAU / 3 + i, o = [Math.cos(b) * 0.55, 0, Math.sin(b) * 0.55]; m.grid(1, 2, (u, v) => add(add(e, [-0.35 * v, -2.4 * v, 0]), G.mul(o, u * Math.sin(0.4 + v * 2.2))), { col: i % 2 ? [0.7, 0.07, 0.05, 1] : [0.1, 0.42, 0.4, 1], mat: CLOTH }); m.grid(1, 2, (u, v) => add(add(e, [-0.35 * v, -2.4 * v, 0]), G.mul(o, u * Math.sin(0.4 + v * 2.2))), { flip: true, col: i % 2 ? [0.7, 0.07, 0.05, 1] : [0.1, 0.42, 0.4, 1], mat: CLOTH }); } }
  return m;
}
/** Stones, ash, a kettle over it, and something to sit on. */
function hearth(f) {
  const m = new G.Mesh(), r = G.dice(8), o = C(...FIRE); m.grid(3, n(20, f, 8), (u, v) => add(o, [Math.cos(v * TAU) * 6 * u, 0.35 - u * 0.3, Math.sin(v * TAU) * 6 * u]), { wrap: true, flip: true, pole: () => [0, 1, 0], col: (u) => [mix(0.5, 0.05, u), mix(0.12, 0.045, u), 0.04, 1], mat: [MAT.plain, 1, 0, 0] });
  for (let i = 0; i < 10; i++) { const a = i / 10 * TAU + r() * 0.2, k = 1.7 + r() * 0.7; m.rock(70 + i, { at: add(o, [Math.cos(a) * 6.6, 0.4, Math.sin(a) * 6.6]), size: [k, k * 0.8, k * 0.9], n: n(16, f, 7), planes: 12, wear: 9, rough: 0.05, box: false, col: [0.3, 0.29, 0.31, 1] }); }
  for (let i = 0; i < 4; i++) { const a = i * 1.55 + 0.4; log(m, add(o, [Math.cos(a) * 4.6, 0.7, Math.sin(a) * 4.6]), add(o, [-Math.cos(a) * 1.2, 2 + i * 0.3, -Math.sin(a) * 1.2]), 0.8, f, 0.45); }
  for (let i = 0; i < 3; i++) { const a = i * TAU / 3 + 0.5; stick(m, add(o, [Math.cos(a) * 9, -1, Math.sin(a) * 9]), add(o, [-Math.cos(a) * 0.9, 19.5, -Math.sin(a) * 0.9]), 0.7, f, 1.1, 0.2); } line(m, add(o, [0, 17.6, 0]), add(o, [0, 13.2, 0]), 0, 0.22, IRON, 3);
  turned(m, add(o, [0, 7.2, 0]), 5, (u) => 3.3 * Math.sqrt(Math.max(0, 1 - (u * 1.75 - 0.86) ** 2)) + 0.02, f, IRON); m.tube(Array.from({ length: 9 }, (_, i) => { const a = i / 8 * Math.PI; return add(o, [Math.cos(a) * 2.7, 10.6 + Math.sin(a) * 2.8, 0]); }), 0.25, { sides: 5, seg: n(14, f, 5), ...IRON }); m.tube([add(o, [2.6, 9, 0.6]), add(o, [4.3, 10, 1]), add(o, [4.9, 11.4, 1.1])], (u) => 0.75 - u * 0.35, { sides: n(9, f, 5), seg: n(7, f, 3), ...IRON });
  log(m, C(461.5, 877, 2.6), C(474, 872.5, 2.7), 2.7, f, 1.1); log(m, C(485, 872, 1.3), C(493, 871, 1.3), 1.3, f, 0.9); log(m, C(485.4, 874.6, 1.2), C(492, 873.8, 1.2), 1.2, f, 1.2); log(m, C(486, 873.2, 3.3), C(492.6, 872.6, 3.3), 1.2, f, 1);
  return m;
}
/** Where the screen is: woven of withies, as high as her chest, with fir stuck in it but for one place that is left to look through. */
const SCREEN = Array.from({ length: 9 }, (_, i) => { const u = i / 8; return [mix(439, 485, u), 921 + 5 * Math.sin(u * Math.PI)]; }), along = (u) => [mix(439, 485, u), 921 + 5 * Math.sin(u * Math.PI)];
function screen(f) {
  const m = new G.Mesh(), r = G.dice(5), N = n(12, f, 6); for (let i = 0; i <= N; i++) { const [x, y] = along(i / N); stick(m, C(x, y, -2), C(x + r() - 0.5, y, 13 + r() * 2), 0.75, f, 0.9 + r() * 0.4, 0.1); }
  for (let j = 0; j < n(13, f, 5); j++) { const h = 0.8 + j * 11.4 / n(13, f, 5), S = n(60, f, 14), k = r(); m.tube(Array.from({ length: S + 1 }, (_, i) => { const u = i / S, [x, y] = along(-0.02 + 1.04 * u); return C(x, y + Math.cos(u * N * Math.PI + j * Math.PI) * 0.95, h + 0.35 * noise(u * 9, j) + 0.3 * Math.sin(i + j)); }), 0.42 + r() * 0.12, { sides: n(6, f, 4), seg: S, uv: (u, v) => [v, u * 40], col: q4(mix3(BARK, [0.42, 0.24, 0.1], k), 0.85 + r() * 0.4), mat: [MAT.bark, 0.85, 0, 0] }); }
  for (let i = 0; i < n(26, f, 10); i++) { const u = r(), [x, y] = along(u); if (Math.abs(u - 0.4) < 0.13) continue; const a = C(x, y + 0.9, 6 + r() * 6), b = add(a, [(r() - 0.5) * 7, 5 + r() * 5, -1.5 - r() * 2]); stick(m, a, b, 0.3, f, 0.8, 0.2); for (let k = 0; k < n(26, f, 8); k++) { const t = 0.1 + 0.9 * r(), p = [0, 1, 2].map((q) => mix(a[q], b[q], t)), w = 2.6 * (1.15 - t), g = r() * TAU; m.tube([p, add(p, [Math.cos(g) * w, 0.6 - r() * 1.4, Math.sin(g) * w])], (q) => 0.3 * (1 - 0.7 * q), { sides: 4, seg: 1, uv: (q, v) => [v, q * 3], col: q4(FIR, 0.7 + r() * 0.9), mat: HAIR }); } }
  // A board to keep count on. There are five of them.
  { const p = C(487.5, 915); stick(m, add(p, [0, -2, 0]), add(p, [0, 15, 0]), 1, f, 1, 0.1); m.box(p[0] - 4.4, 8, p[2] + 0.9, p[0] + 4.4, 14, p[2] + 1.7, wood(3)); for (let i = 0; i < 5; i++) m.box(p[0] - 3.4 + i * 1.5, 9.2, p[2] + 1.7, p[0] - 2.9 + i * 1.5, 12.8, p[2] + 1.85, { col: [0.62, 0.06, 0.03, 1], mat: [MAT.plain, 0.8, 0, 0] }); }
  return m;
}
// -------------------------------------------------- the villager's
const V = (x, y, h = 0) => [x - HOUSE.x, h, HOUSE.y - y], BED = [640, 1738, 668, 1788], POLE = [799, 1748], LINE_FROM = [HOUSE.x + HOUSE.w / 2 + 1, 1764], HIVES = [[660, 1797], [671, 1797]];
const FENCE = [[[638, 1736], [670, 1736]], [[638, 1736], [638, 1790]], [[670, 1752], [670, 1790]], [[638, 1790], [670, 1790]]], RAILS = [[[600, 1815], [678, 1815]], [[678, 1815], [678, 1880]], [[822, 1824], [822, 1860]], [[822, 1860], [778, 1860]], [[778, 1860], [778, 1880]]] /* the first houses of the village begin there in the game, and stop him; nothing is to be seen of them here, so there is a fence */, PILE = [HOUSE.x, HOUSE.y + FRONT + 7];
/** How much higher or lower the ground is than it is under the house: it falls away to the road, and up behind. */
let lie = () => 0;
function garden(f) {
  const m = new G.Mesh(), r = G.dice(17);
  for (let i = 0; i < n(15, f, 8); i++) { const y = 1735 - i * 70 / n(15, f, 8), x = mix(716, 727, smooth(1735, 1664, y)) + (r() - 0.5) * 7, a = 3 + r() * 1.8, b = 2.1 + r() * 1.2, h = lie(x, y) - 1.75 /* trodden earth is drawn a unit and a half lower than it is reckoned, give or take (shaders.js, H) */, p = V(x, y); m.box(p[0] - a, h - 1.6, p[2] - b, p[0] + a, h + 0.35 + r() * 0.35, p[2] + b, { col: q4([0.3, 0.29, 0.3], 0.75 + r() * 0.5), mat: [MAT.masonry, 0.8, 0, 0] }); }
  // Pickets, all of them painted once, and rows of what is eaten with bacon.
  for (const [a, b] of FENCE) { const L = Math.hypot(b[0] - a[0], b[1] - a[1]), K = Math.round(L / (f < 2 ? 3 : 7)); for (let i = 0; i <= K; i++) { const x = mix(a[0], b[0], i / K), y = mix(a[1], b[1], i / K), h = 8.6 + r() * 1.2, k = 0.8 + r() * 0.5, p = V(x, y), w = f < 2 ? 0.85 : 2; m.box(p[0] - w, -1.5, p[2] - w * 0.6, p[0] + w, h, p[2] + w * 0.6, wood(k, [0.36, 0.4, 0.42])); m.tube([[p[0], h, p[2]], [p[0], h + 1.6, p[2]]], (u) => w * 1.2 * (1 - u) + 0.03, { sides: 4, seg: 1, ...wood(k, [0.36, 0.4, 0.42]) }); } for (const h of [3, 7]) beam(m, V(...a, h), V(...b, h), 0.8, 1.3, wood(1, [0.32, 0.36, 0.38])); }
  for (const [a, b] of RAILS) { const K = Math.max(1, Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) / 15)); for (let i = 0; i <= K; i++) { const post = (i) => { const x = mix(a[0], b[0], i / K), y = mix(a[1], b[1], i / K); return V(x, y, lie(x, y)); }, p = post(i); stick(m, add(p, [0, -2, 0]), add(p, [r() - 0.5, 12 + r() * 1.5, r() - 0.5]), 1.3, f, 1.1, 0.1); if (i < K) for (const h of [4.5, 9.5]) { const q = post(i + 1), d = G.mul(G.norm(G.sub(q, p)), 1.6); stick(m, add(G.sub(p, d), [0, h + r(), 0]), add(add(q, d), [0, h + r() * 1.4, 0]), 0.85, f, 0.9 + r() * 0.5, 0.25); } } }
  for (let i = 0; i < 3; i++) { m.grid(n(6, f, 3), n(18, f, 6), (u, v) => V(645 + i * 9 + (u - 0.5) * 7, mix(1741, 1786, v), 0.1 + 1.5 * Math.sin(u * Math.PI) + 0.3 * noise(u * 4, v * 30, i)), { flip: true, uv: (u, v) => [v * 9, u * 2], col: (u, v) => q4([0.085, 0.052, 0.034], 0.8 + 0.5 * noise(u * 9, v * 40, i)), mat: [MAT.plain, 0.95, 0, 0] });
    for (let j = 0; j < 6; j++) { const [x, y] = [645 + i * 9, 1744 + j * 7.8], k = 2.3 + r() * 0.8, c = i === 1 ? [0.27, 0.06, 0.24] : i ? [0.13, 0.33, 0.13] : [0.16, 0.36, 0.27], o = V(x, y, 1.6); turned(m, o, k * 1.5, (u) => k * 0.8 * Math.sqrt(Math.max(0, 1 - (u * 1.7 - 0.7) ** 2)) + 0.02, f * 1.6, { col: q4(c, 1.25), mat: [MAT.plain, 0.55, 0, 0] });
      for (let q = 0; q < n(9, f, 5); q++) { const a = q * 2.4 + r(), up = 0.35 + (q % 3) * 0.33, s = k * (1.5 - (q % 3) * 0.2); for (const e of [0, 1]) m.grid(n(5, f, 2), n(6, f, 3), (u, v) => { const w = (v - 0.5) * 1.5 * Math.sin(0.35 + u * 2.35), l = u * s, t = a + w * 0.75; return add(o, [Math.cos(t) * l * Math.cos(up * u * 1.5), Math.sin(up + u * 0.5) * l + 0.12 * Math.sin(v * 19) * u, Math.sin(t) * l * Math.cos(up * u * 1.5)]); }, { flip: !e, col: (u, v) => q4(mix3(c, [0.5, 0.6, 0.45], Math.abs(v - 0.5) < 0.1 ? 0.35 : 0), 0.7 + 0.6 * u), mat: [MAT.plain, 0.55, 0, 0] }); } } }
  // Two straw hives on a plank.
  { const b = V(665.5, 1797); m.box(b[0] - 12, 4, b[2] - 5, b[0] + 12, 5.4, b[2] + 5, wood(1.8)); for (const e of [-9, 9]) m.box(b[0] + e - 1, -1, b[2] - 4, b[0] + e + 1, 4, b[2] + 4, wood(1.4)); for (const [x, y] of HIVES) { turned(m, V(x, y, 5.4), 9, (u) => 4.4 * Math.sqrt(Math.max(0, 1 - u ** 2.6)) * (1 + 0.05 * Math.sin(u * 50)) + 0.02, f * 0.7, { uv: (u, v) => [v * 24, u * 9], col: (u) => q4(STRAW, 0.75 + 0.35 * Math.sin(u * 50)), mat: HAIR }); const p = V(x, y - 4.2, 6.6); m.box(p[0] - 0.9, 5.4, p[2] - 0.6, p[0] + 0.9, 7.2, p[2] + 0.35, { col: [0.02, 0.015, 0.01, 1], mat: [MAT.plain, 1, 0, 0] }); } }
  // The wash, which has frozen, and is dry enough.
  { const p = V(...POLE), a = V(...LINE_FROM, 27), b = V(...POLE, 25); stick(m, add(p, [0, -2, 0]), add(p, [0, 27, 0]), 1.1, f, 1.2, 0.2); line(m, a, b, 2.4, 0.16, HEMP, n(16, f, 6)); const hang = (u) => add(add(a, G.mul(G.sub(b, a), u)), [0, -2.4 * 4 * u * (1 - u), 0]), d = G.norm(G.sub(b, a)), out1 = [d[2], 0, -d[0]];
    for (const [u0, u1, l, c] of [[0.1, 0.3, 11, [[0.62, 0.07, 0.06]]], [0.35, 0.56, 13, [[0.72, 0.68, 0.6], [0.72, 0.68, 0.6], [0.07, 0.2, 0.5]]], [0.61, 0.73, 8, [[0.85, 0.5, 0.06]]], [0.77, 0.93, 12, [[0.05, 0.33, 0.32], [0.05, 0.33, 0.32], [0.8, 0.5, 0.12]]]]) cloth(m, (u, v) => { const t = mix(u0, u1, v), w = Math.sin(v * 9 + l) * 0.7 * u; return add(add(hang(t), [0, -l * u, 0]), G.mul(out1, w + 1.6 * u * u)); }, c, f, 9, out1); }
  // Logs under the eaves behind.
  for (let row = 0; row < 5; row++) for (let i = 0; i < n(13 - row, f, 6); i++) { const N = n(13 - row, f, 6), x = HOUSE.x - 29 + row * 2.2 + i * (58 - row * 4.4) / (N - 1), k = 1.9 + r() * 0.45; log(m, V(x, PILE[1] + 6, 2.2 + row * 3.8), V(x, PILE[1] - 5, 2.2 + row * 3.8), k, f, 0.8 + r() * 0.6); }
  WL.inn.barrel(m, V(HOUSE.x + 32, HOUSE.y - FRONT - 7), 12, 4.8, f, 1.2); return m;
}
// -------------------------------------------------- stood up
const box = ([a, b], w = 2) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, Math.abs(a[0] - b[0]) + w, Math.abs(a[1] - b[1]) + w];
const WALLS = [[HOUSE.x, HOUSE.y, HOUSE.w, HOUSE.d], [PILE[0], PILE[1] + 1, 62, 12], ...FENCE.map((q) => box(q)), [512, 895, 14, 36]];
const THINGS = [...SCREEN.map(([x, y]) => [x, y, 2.4, 15]), [...FIRE, 8, 1e9], [495, 877, 2, 1e9], [495, 913, 2, 1e9], [465, 876, 3, 5], [471, 874, 3, 5], [488, 873, 4, 5], [487.5, 915, 1.5, 15], [...POLE, 2, 1e9], ...HIVES.map(([x, y]) => [x, y, 6, 15]), [HOUSE.x + 32, HOUSE.y - FRONT - 7, 5, 12]];
const goer = WL.goer; WL.goer = (D, solids, more) => { if (!D.walls.some((w) => w[0] === HOUSE.x && w[1] === HOUSE.y)) D.walls.push(...WALLS); return goer(D, [...solids, ...THINGS], more); };
WL.waste.sets.push(({ near, two, T, H, E, s }) => {
  const M = T([CAMP.x, H(CAMP.x, CAMP.y), -CAMP.y], 0, 1), N = T([HOUSE.x, H(HOUSE.x, HOUSE.y), -HOUSE.y], 0, 1), by = { x: 716, y: 1760 }; lie = (x, y) => H(x, y) - H(HOUSE.x, HOUSE.y);
  near(CAMP, 210, 1500, ...two(shelter, M)); near(CAMP, 170, 700, ...two(hearth, M)); near(CAMP, 190, 900, ...two(screen, M)); near(HOUSE, 280, 2600, ...two(WL.town.house(HOUSE), N)); near(by, 220, 1000, ...two(garden, N));
  const h = H(...FIRE), flames = { gpu: E.upload(WL.fire.tongues()), sway: 4, noShadow: true, model: T([FIRE[0], h + 1, -FIRE[1]], 0.7, 0.62) }; s.things.push(flames);
  const lit = [[HOUSE.x + 18, HOUSE.y - FRONT - 8, 26], [HOUSE.x - 27, HOUSE.y - FRONT - 16, 22]].map(([x, y, z]) => [x, H(x, y) + z, -y]);
  WL.waste.lit.push((s, t, x, y) => {
    const d = Math.hypot(x - CAMP.x, y - CAMP.y); flames.hidden = d > 1100; flames.glow = 0.9 + 0.14 * Math.sin(t * 11) + 0.1 * Math.sin(t * 27);
    if (d < 520) s.lights.splice(2, 0, { at: [FIRE[0], h + 9, -FIRE[1]], r: 105, col: [1, 0.46, 0.14], k: 30 * flames.glow, fog: 0.4 });
    if (Math.hypot(x - HOUSE.x, y - HOUSE.y) < 600) lit.forEach((p, i) => s.lights.splice(2, 0, { at: p, r: i ? 70 : 85, col: [1, 0.52, 0.18], k: (i ? 8 : 15) + 1.2 * Math.sin(t * 7 + i * 2), fog: 0.3 }));
  });
});
const under = WL.waste.under; WL.waste.under = (Q, dt, t, hero, eye) => {
  under?.(Q, dt, t, hero, eye); const { puff, PUFF, ground } = Q, smoke = (x, y, z, k, tall) => { for (let i = 0; i < 7; i++) { const u = (t * 0.05 + i / 7) % 1; puff([x + u * u * 46 * k + 2 * Math.sin(i * 2.3 + t * 0.3), z + u * tall, -y - u * 12 + 2 * Math.cos(i * 3.1)], (2.6 + 15 * u) * k, [0.32, 0.31, 0.37], 0.3 * smooth(0, 0.1, u) * (1 - u), PUFF.smoke ?? 0, i + t * 0.05); } };
  if (Math.hypot(eye[0] - CAMP.x, eye[2] + CAMP.y) < 900) smoke(...FIRE, ground(...FIRE) + 14, 0.7, 60); if (Math.hypot(eye[0] - HOUSE.x, eye[2] + HOUSE.y) < 1300) smoke(HOUSE.x + HOUSE.chimney, HOUSE.y + FRONT * 0.34, ground(HOUSE.x, HOUSE.y) + HOUSE.eave + HOUSE.d * 0.52 + 27, 1, 90);
};
WL.homes = { CAMP, FIRE, HOUSE, SITES, WALLS, THINGS, SCREEN, shelter, hearth, screen, garden };
})();
