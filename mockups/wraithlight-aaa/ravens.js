// The ravens in the dead pines. A body worked out of round shapes like the rest
// of them (goblin.js), and then every feather put on by itself: ten long ones to
// a hand, ten to a forearm, and shorter ones over the roots of those, so that
// the wing shuts the way a wing does, by its joints. What each one is up to is
// the game's (KINDS.raven in combat.ts); this says how that looks.
//
// Load it after fight.js and goblin.js. Without it there are no ravens to fight.
"use strict";
window.WL = window.WL || {};
WL.part(() => {
const G = WL.geo, { clamp, mix, smooth, add, sub, mul, dot, cross, norm, len, dice, noise, MAT } = G, { ell, rod, smin, smax, skinOver, reach, Limbed, R3, mm, mv, bent, blend } = WL.clay, TAU = Math.PI * 2, FEATHER = 20, GLOW = 15, EYE = 16;

// ---------------------------------------------------------------- joints
/** Wings out, facing -z, +x to his right. He is about sixty from the feet to the top of a wing held up. */
const J = { hips: [0, 0, 0], chest: [0, 1, -5], neck: [0, 3.5, -13], head: [0, 7.5, -20.5], jaw: [0, 6.6, -25.5], tail: [0, 1, 12],
  armL: [-5, 4.5, -9], foreL: [-17, 6, -2.5], handL: [-31, 6, -11], armR: [5, 4.5, -9], foreR: [17, 6, -2.5], handR: [31, 6, -11],
  legL: [-3.6, -5, 3], footL: [-4, -12.5, 4.5], legR: [3.6, -5, 3], footR: [4, -12.5, 4.5] };
const NAMES = Object.keys(J), B = Object.fromEntries(NAMES.map((n, i) => [n, i])), UP = { chest: "hips", neck: "chest", head: "neck", jaw: "head", tail: "hips", armL: "chest", foreL: "armL", handL: "foreL", armR: "chest", foreR: "armR", handR: "foreR", legL: "hips", footL: "legL", legR: "hips", footR: "legR" };
const INK = [0.022, 0.03, 0.075], HORN = [0.045, 0.05, 0.075];

/** One feather, from its root along `d`, lying on whatever is under it (`n` is up from that): `w` is half its width. */
function feather(m, o, d, n, l, w, { cut = 0, bend = 0, nu = 9, nv = 4, col = INK, dark = 0.45, blunt = 6, stir = 0 } = {}) {
  d = norm(d); const s = norm(cross(d, n)); n = cross(s, d);
  m.grid(nu, nv, (u, v) => { const x = (v - 0.5) * 2, k = w * Math.min(1, Math.sqrt(u / 0.1 + 0.02)) * mix(1, 1 - cut, smooth(0.42, 0.62, u)) * Math.sqrt(Math.max(0.0004, 1 - Math.pow(u, blunt))), q = x * k * (x < 0 ? 0.8 : 1.15); return add(add(o, mul(d, u * l)), add(mul(s, q), mul(n, bend * u * u * l - x * x * k * 0.3 + (1 - Math.abs(x)) * k * 0.1))); },
    { uv: (u, v) => [v, u * l / 9], col: (u) => [col[0], col[1], col[2], mix(dark, 1, smooth(0, 0.55, u))], mat: (u) => [FEATHER, 0.42, 0, stir * (u ?? 1)] });
}
const HEAD = (x, y, z) => smin(ell(x, y, z, 0, 8.6, -23, 4.5, 4.7, 5.8), ell(x, y, z, 0, 8, -27, 2.7, 2.7, 3), 2), TORSO = (x, y, z) => { let d = ell(x, y, z, 0, 0, 0, 7, 6.6, 14.5); d = smin(d, ell(x, y, z, 0, -1.6, -7, 6.8, 7.2, 8.6), 4); d = smin(d, rod(x, y, z, 0, 2.5, -11, 0, 7.6, -20.5, 5.8, 4.4), 4); return smin(d, HEAD(x, y, z), 3); };
/** What part of him a place on his body goes with. */
const along = (z) => { const l = [[8, "hips"], [-5, "chest"], [-14, "neck"], [-21, "head"]]; for (let i = 1; i < l.length; i++) if (z > l[i][0]) { const k = smooth(l[i - 1][0], l[i][0], z); return [[B[l[i][1]], k], [B[l[i - 1][1]], 1 - k]]; } return [[B.head, 1]]; };

function raven(fine = 1) {
  const m = new Limbed(), kit = {}, r = dice(31), q = (n, least = 3) => Math.max(least, Math.round(n / fine)), close = fine < 1.5, on = (n) => () => [[B[n], 1]], put = (g, h) => m.hung(g, typeof h === "string" ? on(h) : h);
  m.skin(skinOver(TORSO, [-9, -11, -31], [9, 15, 16], (close ? 1 : 1.7)), (p, n) => ({ c: [INK[0], INK[1], INK[2], 0.4 + 0.3 * n[1]], m: [FEATHER, 0.5, 0], u: [p[0] * 0.2, p[2] * 0.2] }), (x, y, z) => along(z));
  // Feathered all over, each row over the roots of the one behind it: long on the breast, small on the face, and shaggy at the throat.
  for (let z = 13; z > -26.5; z -= mix(1.5, 2.6, smooth(-22, 0, z)) * (close ? 1 : 2)) {
    const axis = z < -20 ? 8.4 : mix(8.4, 0, smooth(-21, -4, z)), n = q(mix(15, 21, smooth(-26, -6, z)), 8), size = mix(2.6, 7.4, smooth(-24, 2, z)) * (close ? 1 : 1.35);
    for (let i = 0; i < n; i++) { const a = (i + r() * 0.5 + (Math.round(z * 3) % 2) * 0.5) / n * TAU, d = [Math.cos(a), Math.sin(a), 0], o = [0, axis, z + r() * 0.7], k = reach(TORSO, o, d, 20), p = add(o, mul(d, k)), e = 0.6, g = (f) => TORSO(p[0] + f[0], p[1] + f[1], p[2] + f[2]), nor = norm([g([e, 0, 0]) - g([-e, 0, 0]), g([0, e, 0]) - g([0, -e, 0]), g([0, 0, e]) - g([0, 0, -e])]), shag = smooth(-0.3, -0.95, d[1]) * smooth(-25, -21, z) * smooth(-8, -14, z);
      const back = norm(sub([0, -0.9 * shag, 1], mul(nor, dot([0, -0.9 * shag, 1], nor) - 0.16 - 0.22 * shag))), f = new G.Mesh(); feather(f, add(p, mul(nor, -0.15)), back, nor, size * (0.85 + r() * 0.3) * (1 + shag * 0.9), size * mix(0.34, 0.17, shag), { nu: q(5), nv: 2, bend: 0.03 + r() * 0.05, blunt: shag > 0.3 ? 2 : 4, dark: 0.5, stir: shag * 0.3 }); put(f, () => along(p[2])); }
  }
  // The beak: a great deal of it, hooked at the end, and red inside.
  const oval = (a, w, h) => 1 / Math.hypot(Math.cos(a) / w, Math.sin(a) / h), beak = (path, w, h, name) => { const g = new G.Mesh(); g.tube(path, (u, a) => oval(a, w(u), h(u)), { sides: q(12, 6), seg: q(18, 7), col: (u, v) => [HORN[0], HORN[1], HORN[2], 1], mat: [MAT.plain, 0.24, 0, 0] }); put(g, name); };
  beak([[0, 8.6, -26.5], [0, 8.8, -30], [0, 8.3, -35], [0, 7.1, -38.4], [0, 5.9, -39.4]], (u) => 1.95 * (1 - u) ** 0.7 + 0.12, (u) => 2.3 * (1 - u) ** 0.62 + 0.12, "head"); beak([[0, 6.7, -26], [0, 6.2, -30], [0, 5.9, -34], [0, 6.1, -37]], (u) => 1.7 * (1 - u) ** 0.7 + 0.1, (u) => 1.15 * (1 - u) ** 0.6 + 0.1, "jaw");
  { const g = new G.Mesh(); g.grid(q(8), 6, (u, v) => { const x = (v - 0.5) * 2; return [x * 1.45 * (1 - u) ** 0.7, 7.15 - 0.35 * x * x - u * 0.4, -26 - u * 9.6]; }, { flip: true, col: [0.62, 0.035, 0.05, 1], mat: [MAT.skin, 0.25, 0, 0] }); put(g, "jaw"); }
  for (const s of [-1, 1]) { const eye = [s * 3.75, 9.7, -25.2], look = norm([s * 0.93, 0.08, -0.42]), side = norm(cross(look, [0, 1, 0])), top = cross(side, look), g = new G.Mesh(); g.grid(q(9), q(14, 8), (u, v) => { const a = u * 1.8, b = v * TAU; return add(eye, mul(add(mul(look, Math.cos(a)), mul(add(mul(side, Math.cos(b)), mul(top, Math.sin(b))), Math.sin(a))), 1.25)); }, { wrap: true, flip: true, uv: (u, v) => [Math.sin(u * 1.8) * Math.cos(v * TAU) * 1.05, Math.sin(u * 1.8) * Math.sin(v * TAU) * 1.05], pole: () => look, col: [1, 0.6, 0.05, 1], mat: [EYE, 0.1, 0, 0] }); put(g, "head");
    // A brow over it, which is what makes him look as if he meant it.
    const b = new G.Mesh(); for (let i = 0; i < 5; i++) feather(b, [s * (2.6 + i * 0.2), 11 - i * 0.12, -28 + i * 1.1], [s * 0.45, 0.05, 1], norm([s * 0.6, 1, 0]), 3.6, 0.8, { nu: 4, nv: 2, dark: 0.7 }); put(b, "head"); }
  for (let i = -5; i <= 5; i++) { const f = new G.Mesh(), a = i * 0.062, long = 25 - Math.abs(i) * 1.15; feather(f, [i * 0.42, 1.2 - Math.abs(i) * 0.16, 11], [Math.sin(a * 1.7), -0.03, Math.cos(a * 1.7)], [0, 1, 0], long, 2.5, { nu: q(9), nv: q(4, 2), blunt: 5, bend: -0.03, dark: 0.55 }); put(f, "tail"); }

  for (const [s, k] of [["R", 1], ["L", -1]]) {
    const X = (p) => [k * p[0], p[1], p[2]], S = J.armR, E = J.foreR, W = J.handR, T = [45, 6, -9.5], arm = on("arm" + s), fore = on("fore" + s), hand = on("hand" + s), both = (a, b, w) => () => [[B[a + s], 1 - w], [B[b + s], w]];
    const quill = (o, d, l, w, h, opt, y = 0, under = 1) => { const f = new G.Mesh(); feather(f, X([o[0], o[1] + y, o[2]]), X(d), [0, under, 0], l, w, { nu: q(10, 4), nv: q(4, 2), ...opt }); put(f, h); };
    for (let i = 0; i < 10; i++) { const u = i / 9, o = add(W, mul(sub(T, W), u)), a = mix(0.16, 1.42, Math.pow(u, 0.85)), l = [27, 28.5, 30, 31.5, 33, 34, 34, 32.5, 29.5, 24][i]; quill(o, [Math.sin(a), 0.02, Math.cos(a)], l, 2.75 - u * 0.5, i < 2 ? both("fore", "hand", 0.6 + i * 0.3) : hand, { cut: 0.52 * smooth(0.3, 0.6, u), bend: 0.05, blunt: 5 }, -i * 0.13); }
    for (let i = 0; i < 10; i++) { const u = (i + 0.5) / 10, o = add(W, mul(sub(E, W), u)); quill(o, [mix(0.14, -0.06, u), 0, 1], mix(26, 21, u), 2.7, u < 0.16 ? both("hand", "fore", 0.75) : fore, { bend: -0.02, blunt: 5 }, i * 0.1); }
    for (let i = 0; i < 5; i++) { const u = (i + 0.5) / 5, o = add(E, mul(sub(S, E), u)); quill(o, [-0.08 - u * 0.12, 0, 1], mix(20, 13, u), 2.9, u > 0.7 ? () => [[B["arm" + s], 0.6], [B.chest, 0.4]] : arm, { bend: -0.04 }, 1 + i * 0.1); }
    // Over the roots of all those, above and below, three rows of shorter ones.
    const chain = (t) => (t < 1 ? [add(S, mul(sub(E, S), t)), both("arm", "fore", smooth(0.8, 1, t) * 0.5)] : t < 2 ? [add(E, mul(sub(W, E), t - 1)), t < 1.2 ? both("arm", "fore", 0.5 + smooth(1, 1.2, t) * 0.5) : both("fore", "hand", smooth(1.8, 2, t) * 0.5)] : [add(W, mul(sub(T, W), t - 2)), both("fore", "hand", 0.5 + smooth(2, 2.2, t) * 0.5)]);
    for (const under of [1, -1]) for (const [row, n, l, w, z] of [[0, 23, 13.5, 2.3, 0.4], [1, 25, 8.6, 2, -0.8], [2, 27, 5.4, 1.7, -2]]) { if (!close && row === 2 && under < 0) continue; for (let i = 0; i < q(n, 11); i++) { const t = (i + 0.5) / q(n, 11) * 2.96, [o, h] = chain(t), a = t < 2 ? 0.05 : mix(0.15, 1.35, t - 2); quill([o[0], o[1], o[2] + z * (t < 2 ? 1 : 1.3 - (t - 2) * 0.6)], [Math.sin(a), 0, Math.cos(a)], l * (0.9 + r() * 0.2) * (t > 2 ? 1.1 : 1), w * (close ? 1 : 1.9), h, { nu: q(6), nv: 2, bend: -0.05, dark: 0.6 }, under * (0.75 + row * 0.42), under); } }
    for (const [a, b, h, w0, w1] of [[S, E, arm, 3.1, 2.1], [E, W, fore, 2.1, 1.5], [W, T, hand, 1.5, 0.7]]) { const g = new G.Mesh(); g.tube([X(sub(a, [0, 0, 0.9])), X(sub(mul(add(a, b), 0.5), [0, 0, 1.1])), X(sub(b, [0, 0, 0.9]))], (u, v) => mix(w0, w1, u) * oval(v, 1, 0.72), { sides: q(9, 5), seg: q(7), uv: (u, v) => [v * 2, u * 3], col: [...INK, 0.7], mat: [FEATHER, 0.5, 0, 0] }); put(g, h); }
    // Legs: feathered to the knee and scaled below it, and what is on the end of them.
    const g = new G.Mesh(), scale = (u) => { const c = 0.8 + 0.35 * Math.abs(Math.sin(u * 40)); return [HORN[0] * 1.6 * c, HORN[1] * 1.6 * c, HORN[2] * 1.7 * c, 1]; }, horny = { col: scale, mat: [MAT.plain, 0.34, 0, 0] }, leg = new G.Mesh(); leg.tube([X([3.4, -3, 2.4]), X([3.8, -8, 3.6]), X([4, -12.6, 4.5])], (u) => mix(3, 1, u), { sides: q(9, 5), seg: q(8), col: [...INK, 0.7], mat: [FEATHER, 0.5, 0, 0] }); put(leg, "leg" + s);
    for (let i = 0; i < q(16, 6); i++) { const a = i / q(16, 6) * TAU, f = new G.Mesh(), u = (i % 3) / 3; feather(f, X([3.5 + Math.cos(a) * 1.9, -5 - u * 4, 3 + Math.sin(a) * 1.9]), [k * Math.cos(a) * 0.25, -1, 0.2 + Math.sin(a) * 0.25], [k * Math.cos(a), 0.2, Math.sin(a)], 5.2, 1.1, { nu: 4, nv: 2 }); put(f, "leg" + s); }
    g.tube([X([4, -12, 4.4]), X([4, -16, 4.6]), X([4, -19.6, 4.4])], (u) => 0.95 + 0.25 * Math.abs(u - 0.5), { sides: q(8, 5), seg: q(16, 5), ...horny }); for (const [a, l] of [[-0.55, 5.4], [0, 6.4], [0.55, 5.4], [Math.PI, 4.6]]) { const d = [Math.sin(a), 0, -Math.cos(a)], at = (f, y) => X(add([4, -19.4 + y, 4.4], mul(d, f))); g.tube([at(0, 0), at(l * 0.45, 0.9), at(l, -0.7)], (u) => 0.85 - 0.25 * u, { sides: q(7, 4), seg: q(9, 4), ...horny }); g.tube([at(l - 0.2, -0.5), at(l + 1.7, -0.9), at(l + 2.5, -3.3)], (u) => 0.62 * (1 - u) + 0.03, { sides: q(6, 4), seg: q(7, 3), col: [0.02, 0.02, 0.028, 1], mat: [MAT.plain, 0.14, 0, 0] }); } put(g, "foot" + s);
  }

  // ---- what they have made off with
  const part = (k, g, h) => (kit[k] ??= new Limbed()).hung(g, on(h));
  { const g = new G.Mesh(); for (const [d, l, x] of [[0.5, 26, 0], [-0.4, 20, 2]]) g.grid(q(22, 8), 3, (u, v) => [4 + d * u * 5 + Math.sin(u * 9 + x) * 1.6 * u, -15 - u * 3 + (v - 0.5) * 2.3 * Math.cos(u * 5 + x) + Math.sin(u * 7) * u * 1.5, 5 + u * l], { uv: (u, v) => [v * 3, u * 14], col: (u, v) => [0.85, 0.02, 0.03, 1 - 0.3 * Math.abs(v - 0.5)], mat: (u) => [MAT.cloth, 0.8, 1, 0.9 * (u ?? 1)] }); g.tube(Array.from({ length: 13 }, (_, i) => { const a = i / 12 * TAU; return [4 + Math.cos(a) * 1.5, -15.2, 4.5 + Math.sin(a) * 1.5]; }), 0.7, { sides: 6, seg: q(18, 8), col: [0.8, 0.02, 0.03, 1], mat: [MAT.cloth, 0.8, 1, 0] }); part("ribbon", g, "footR"); }
  { const g = new G.Mesh(), gold = { col: [1, 0.62, 0.17, 1], mat: [MAT.gold, 0.26, 0, 0] }, n = close ? 17 : 8; for (const s of [-1, 1]) for (let i = 0; i < n; i++) { const u = (i + 0.5) / n, c = [s * mix(1.1, 4.2, Math.pow(1 - u, 0.6)) - 4, -19.6 - Math.pow(u, 0.8) * 12, 1.5 + u * 1.5], w = i % 2; g.tube(Array.from({ length: 9 }, (_, j) => { const a = j / 8 * TAU, x = Math.cos(a) * 0.55, y = Math.sin(a) * 0.8; return w ? [c[0] + x, c[1] + y, c[2]] : [c[0], c[1] + y, c[2] + x]; }), 0.2, { sides: 5, seg: 12, ...gold }); } g.grid(q(5), q(20, 9), (u, v) => [-4 + Math.sin(u * 1.57) * 2.5 * Math.cos(v * TAU), -33.6 + Math.sin(u * 1.57) * 2.5 * Math.sin(v * TAU), 2.6 - Math.cos(u * 1.57) * 0.7], { wrap: true, flip: true, pole: () => [0, 0, -1], ...gold }); g.grid(q(5), q(12, 7), (u, v) => [-4 + Math.sin(u * 1.5) * 1.1 * Math.cos(v * TAU), -33.6 + Math.sin(u * 1.5) * 1.1 * Math.sin(v * TAU), 1.95 - Math.cos(u * 1.5) * 0.8], { wrap: true, flip: true, pole: () => [0, 0, -1], col: [0.02, 0.5, 0.2, 1], mat: [MAT.plain, 0.06, 0, 0] }); part("chain", g, "footL"); }
  { const g = new G.Mesh(), n = 15; for (let i = 0; i < n; i++) { const a = i / n * TAU, d = [Math.cos(a), Math.sin(a), 0], o = [0, 5.4, -16.8], k = reach(TORSO, o, d, 20) + 0.9 + 0.8 * smooth(0, -1, d[1]), c = add(add(o, mul(d, k)), [0, 0, -Math.max(0, -d[1]) * 1.6]), w = 0.85 + 0.35 * smooth(0.2, -1, d[1]); g.grid(q(7, 4), q(9, 5), (u, v) => add(c, [Math.sin(u * Math.PI) * Math.cos(v * TAU) * w, Math.cos(u * Math.PI) * w, Math.sin(u * Math.PI) * Math.sin(v * TAU) * w]), { wrap: true, flip: true, pole: (u) => [0, u < 0.5 ? 1 : -1, 0], col: [0.95, 0.74, 0.72, 1], mat: [MAT.plain, 0.12, 0, 0] }); } part("pearls", g, "neck"); }
  m.kit = kit; m.edge = [[74, 6, 2], [40, 6, -9]]; return m;
}

// ------------------------------------------------------------- how he carries himself
/** A wing: up, back, turned on its length, bent at the elbow and at the wrist, and how far the end of it droops. */
const STILL = { lift: 30, tilt: [0, 0, 0], chest: [0, 0, 0], neck: [0, 0, 0], head: [0, 0, 0], jaw: 0.02, ear: 0, tail: [0, 0, 0], wl: [0.16, 0.05, 0, 0.05, 0.08, -0.12], wr: [0.16, 0.05, 0, 0.05, 0.08, -0.12], ll: [1.35, 0.55, 0], lr: [1.35, 0.55, 0] }, like = (o) => ({ ...STILL, ...o }), pair = (w) => ({ wl: w, wr: [...w] });
/** One beat, `a` high: down with the wing flat and its end bent up, and up again with it half shut. */
const beat = (p, a, o = {}) => { const c = Math.cos(p * TAU), s = Math.sin(p * TAU), up = Math.max(0, -s), k = Math.min(1, a); return like({ ...pair([0.2 + a * c + 0.1 * a, 0.08 + up * 0.35 * k, -0.34 * s * k, 0.08 + up * 0.75 * k, 0.12 + up * 0.95 * k, -0.34 * s * k + 0.06]), lift: 30 - 2.6 * k * c, chest: [0.05 * c * k, 0, 0], ...o }); };
const POSE = {
  idle: (t, seed = 0) => { const k = smooth(-0.15, 0.35, Math.sin(t * 0.9 + seed * 20)), g = like({ tilt: [0.03, 0, 0], head: [0.12, 0.35 * Math.sin(t * 0.8 + seed * 9), 0], ...pair([0.2 + 0.04 * Math.sin(t * 3 + seed), 0.03, 0, 0.04, 0.04, -0.16]) }); return blend(g, beat(t * 2.3 + seed, 0.62, { head: g.head }), k); },
  /** After him: quicker, and hanging back on the air when he is near. */
  hunt: (p, v, d, near) => { const k = smooth(95, 40, near ?? 90); return beat(p, mix(0.72, 0.9, k), { tilt: [mix(0.1, -0.5, k), 0, 0], neck: [mix(0, 0.22, k), 0, 0], head: [mix(0.05, 0.4, k), 0, 0], jaw: 0.12, tail: [mix(0, 0.45, k), 0, 0], ll: [mix(1.35, 0.5, k), mix(0.55, 0.3, k), 0], lr: [mix(1.35, 0.35, k), mix(0.55, 0.2, k), 0] }); },
  alert: (k, t) => beat(t * 5, 0.8, { tilt: [-0.45, 0, 0], neck: [-0.1, 0, 0], head: [0.3, 0.2 * Math.sin(t * 30), 0], jaw: 0.62 * Math.sin(clamp(k * 1.1) * Math.PI), tail: [0.4, 0, 0], ll: [0.6, 0.4, 0], lr: [0.6, 0.4, 0] }),
  /** Up on end with both wings over his back; and once he has made up his mind, nose down and they begin to shut. */
  warn: (k, fixed, t) => { const q = smooth(0, 0.55, k), j = 0.05 * fixed * Math.sin(t * 60), a = beat(t * 4, 0.7), up = like({ tilt: [-0.85, 0, 0], neck: [0.2, 0, 0], head: [0.75, 0, 0], jaw: 0.75, tail: [0.75, 0, 0], ...pair([1.02 + j, 0.05, 0.25, 0.22, 0.12, -0.3]), ll: [-0.35, 0.1, 0.25], lr: [-0.2, 0.1, 0.25], lift: 33 }), set = like({ tilt: [0.3, 0, 0], neck: [0.05, 0, 0], head: [0.1, 0, 0], jaw: 0.25, ...pair([0.75 + j, 0.45, 0.1, 0.75, 0.9, 0]), ll: [0.8, 0.4, 0], lr: [0.8, 0.4, 0], lift: 33 }); return blend(blend(a, up, q), set, smooth(0.55, 1, fixed)); },
  /** Down with his wings shut, open at the bottom with his feet first, and away up. */
  strike: (p, t) => { const slope = 0.52 * Math.cos(p * Math.PI), dive = like({ tilt: [slope + 0.16, 0, 0], head: [-0.2, 0, 0], jaw: 0.2, ...pair([0.42, 0.62, 0, 0.95, 1.2, 0]), ll: [1.1, 0.4, 0], lr: [1.1, 0.4, 0] }), grab = like({ tilt: [slope - 0.42, 0, 0], neck: [0.15, 0, 0], head: [0.42, 0, 0], jaw: 0.85, tail: [0.55, 0, 0], ...pair([0.72, 0.1, 0.3, 0.3, 0.3, -0.25]), ll: [-0.75, -0.25, 0.3], lr: [-0.6, -0.2, 0.3] }), go = beat(t * 5.2, 0.85, { tilt: [slope - 0.05, 0, 0], ll: [0.7, 0.4, 0], lr: [0.7, 0.4, 0] }); return blend(blend(dive, grab, smooth(0.2, 0.42, p)), go, smooth(0.62, 0.84, p)); },
  reel: (k, t) => { const a = Math.sin(clamp(k) * Math.PI); return beat(t * 7, 0.7, { tilt: [-0.5 * a, 0.4 * Math.sin(t * 9) * a, 0.9 * Math.sin(t * 11) * a], jaw: 0.8 * a, head: [-0.3 * a, 0.4 * a, 0], ll: [0.4, 0.2, 0.3 * a], lr: [0.7, 0.3, 0.3 * a], wl: [0.6 + 0.7 * Math.sin(t * 31), 0.4, 0.3, 0.7, 0.8, 0.3], wr: [0.5 - 0.7 * Math.sin(t * 27), 0.2, -0.3, 0.4, 0.5, 0.2] }); },
  /** Over and over, with nothing holding the wings; and then on his back in the heather. `down` is when he comes to the ground. */
  fall: (t, down, seed) => { const k = smooth(down - 0.03, down + 0.16, t), s = seed > 0.5 ? 1 : -1, over = 2.75 * s * smooth(0, down, t), j = Math.exp(-Math.max(0, t - down) * 5) * Math.sin(Math.max(0, t - down) * 26); return blend(like({ lift: 28, tilt: [0.7 * smooth(0, down * 0.7, t), 0.8 * s * t, over], jaw: 0.5, neck: [-0.2, 0, 0], head: [-0.3, 0.3 * s, 0], wl: [1.1 + 0.2 * Math.sin(t * 23), 0.3, 0.2, 0.6, 0.6, -0.3], wr: [0.9 + 0.2 * Math.sin(t * 19 + 1), 0.2, -0.1, 0.5, 0.7, -0.2], ll: [0.4, 0.3, 0.2], lr: [0.8, 0.2, 0.3] }),
    like({ lift: 7.5, tilt: [0.05, 0.8 * s * down, 2.95 * s], jaw: 0.42, neck: [-0.35, 0.3 * s, 0], head: [-0.2, 0.7 * s, 0.3], tail: [-0.1, 0, 0], wl: [-0.06 + 0.2 * j, 0.15, 0, 0.35, 0.3, 0.02], wr: [-0.1 + 0.16 * j, 0.5, 0, 1, 1.15, 0.02], ll: [0.5 + 0.2 * j, 0.9, 0.12], lr: [0.2, 1.2, 0.2] }), k); },
};
const DROP = 170, height = (v, T) => Math.max(0, (v.upAt ?? 31) - DROP * T * T), pace = () => 40;
/** What `v` is up to, in the game's own times. He keeps his own count of beats, so that going faster does not jump. */
const stance = (v, T, t) => {
  const f = v.f, st = f.state, w = f.warning || 0.66, dt = clamp(t - (v.wasT ?? t), 0, 0.1), off = Math.atan2(Math.sin(v.yaw - (v.wasYaw ?? v.yaw)), Math.cos(v.yaw - (v.wasYaw ?? v.yaw))); v.wasT = t; v.wasYaw = v.yaw; if (dt > 0) v.lean = mix(v.lean ?? 0, clamp(off / dt * 0.32, -0.75, 0.75), 1 - Math.exp(-6 * dt)); v.beats = (v.beats ?? v.seed) + dt * (st === "hunt" ? 3.6 : 3);
  const bank = (p) => ({ ...p, tilt: [p.tilt[0], p.tilt[1], p.tilt[2] - (v.lean ?? 0)] });
  if (st === "dead") return POSE.fall(Math.max(T, 1e-4), Math.sqrt((v.upAt ?? 31) / DROP), v.seed); if (st === "alert") return POSE.alert(T / 0.45, t); if (st === "warn") return POSE.warn(T / Math.max(0.2, w - 0.36), smooth(w - 0.36, w, T), t); if (st === "strike") return POSE.strike(clamp(T / 0.62), t); if (st === "reel") return POSE.reel(T / 0.55, t);
  return bank(st === "idle" || st === "home" ? POSE.idle(t, v.seed) : POSE.hunt(v.beats, v.v, v.dir, v.near));
};

const vec = (M, p) => mv(M, p);
function pose(p, at, yaw, size, ground, out) {
  const M = out ?? new Float32Array(NAMES.length * 16), turn = {}, spot = {}, wing = (w, k, n) => (n === 0 ? mm(R3.z(k * w[0]), mm(R3.y(-k * w[1]), R3.x(w[2]))) : n === 1 ? mm(R3.y(k * w[3]), R3.z(-k * w[5] * 0.4)) : mm(R3.y(-k * w[4]), R3.z(-k * w[5]))), leg = (l, k, n) => (n ? R3.x(l[1]) : mm(R3.x(l[0]), R3.z(k * l[2])));
  const local = { hips: bent(p.tilt), chest: bent(p.chest), neck: bent(p.neck), head: bent(p.head), jaw: R3.x(-p.jaw * 0.62), tail: bent([p.tail[0], p.tail[1], p.tail[2]]), armL: wing(p.wl, -1, 0), foreL: wing(p.wl, -1, 1), handL: wing(p.wl, -1, 2), armR: wing(p.wr, 1, 0), foreR: wing(p.wr, 1, 1), handR: wing(p.wr, 1, 2), legL: leg(p.ll, -1, 0), footL: leg(p.ll, -1, 1), legR: leg(p.lr, 1, 0), footR: leg(p.lr, 1, 1) };
  NAMES.forEach((n, i) => { const u = UP[n]; if (!u) { turn[n] = mm(R3.y(yaw), local[n]); spot[n] = [at[0], at[1] + p.lift * size, at[2]]; } else { turn[n] = mm(turn[u], local[n]); spot[n] = add(spot[u], mul(vec(turn[u], sub(J[n], J[u])), size)); }
    const r = turn[n], o = i * 16, b = vec(r, J[n]); for (let c = 0; c < 3; c++) { M[o + c * 4] = r[c * 3] * size; M[o + c * 4 + 1] = r[c * 3 + 1] * size; M[o + c * 4 + 2] = r[c * 3 + 2] * size; M[o + c * 4 + 3] = 0; M[o + 12 + c] = spot[n][c] - b[c] * size; } M[o + 15] = 1; });
  return M;
}
const where = (M, n, p) => { const i = B[n] * 16; return [0, 1, 2].map((r) => M[i + r] * p[0] + M[i + 4 + r] * p[1] + M[i + 8 + r] * p[2] + M[i + 12 + r]); };
WL.ravens = { make: WL.mould("raven", raven), feather, POSE, blend, pose, where, pace, stance, height, J, B, NAMES, count: NAMES.length, tall: 60, flies: true, crown: [0, 16, -23], point: ["head", [0, 6, -39]], slide: -16, KIT: [["ribbon"], [], ["chain"], ["pearls"]], CLOTH: [[1, 1, 1], [0.8, 0.85, 1.2], [0.75, 1.35, 1], [1.3, 0.8, 1.05]] };

// ----------------------------------------------------------- what comes off them
/** Feathers knocked loose: down, rocking from side to side as they go, and then there they lie for a while. */
const own = WL.brawl;
WL.brawl = (E, H, him, P) => {
  const s = own(E, H, him, P); if (!s.foes.some((v) => v.Q === WL.ravens)) return s;
  const m = new G.Mesh(); feather(m, [0, 0, -0.5], [0, 0.12, 1], [0.35, 1, 0], 1, 0.13, { nu: 8, nv: 4, bend: 0.14, col: [0.035, 0.05, 0.15] }); for (let i = 0; i < m.m.length; i += 4) { m.m[i] = MAT.plain; m.m[i + 1] = 0.3; }
  const loose = [], thing = { gpu: E.upload(m, true), sway: 0, noShadow: true }, rnd = (a, b) => a + Math.random() * (b - a), draw = s.draw; s.things.push(thing);
  const shed = (v, n, k) => { for (let i = 0; i < n; i++) { if (loose.length > 90) loose.shift(); const c = where(v.bones, "chest", [rnd(-6, 6), rnd(-5, 5), rnd(-10, 8)]); loose.push({ p: c, v: [rnd(-k, k), rnd(0, k * 0.8), rnd(-k, k)], size: rnd(2, 4.6), turn: rnd(0, TAU), spin: rnd(-3, 3), seed: rnd(0, TAU), age: 0, life: rnd(5, 9) }); } };
  s.draw = (dt, t, ...rest) => {
    draw(dt, t, ...rest); for (const v of s.foes) if (v.Q === WL.ravens && v.x !== undefined) { if (v.hit > 0.98 && !v.shed) { v.shed = true; shed(v, 7, 26); } if (v.hit < 0.5) v.shed = false; if (v.f.state !== v.moult) { if (v.f.state === "dead" && v.moult) shed(v, 22, 34); v.moult = v.f.state; } }
    for (let i = loose.length - 1; i >= 0; i--) { const f = loose[i]; f.age += dt; if (f.age > f.life) { loose.splice(i, 1); continue; } const floor = H(f.p[0], f.p[2]) + 0.5; if (f.p[1] > floor) { const q = Math.exp(-2.6 * dt); f.v = [f.v[0] * q, mix(-6.5, f.v[1], q), f.v[2] * q]; const w = Math.cos(f.age * 3.1 + f.seed) * 7; f.p = [f.p[0] + (f.v[0] + w) * dt, Math.max(floor, f.p[1] + f.v[1] * dt), f.p[2] + (f.v[2] + w * 0.6) * dt]; f.turn += f.spin * dt; } }
    E.place(thing.gpu, loose.map((f) => [...f.p, f.size * Math.min(1, (f.life - f.age) * 2), f.turn, 1, f.seed / TAU, 1]));
  };
  return s;
};
});
