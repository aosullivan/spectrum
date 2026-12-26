// The goblin. A body worked out of round shapes run together, as you would in
// clay, then given joints, clothes and a knife. What is at the bottom of the
// file is how he stands, runs, crouches, springs, reels and falls: none of it
// recorded from anybody, all of it worked out from where his feet and hands
// ought to be. Design and proportions follow lib/rpg/cast.ts: ears first.
"use strict";
window.WL = window.WL || {};
WL.part(() => {
const G = WL.geo, { clamp, mix, smooth, add, sub, mul, dot, cross, norm, len, dice, noise, fbm, hyp, MAT } = G, TAU = Math.PI * 2, EYE = 16;

// ------------------------------------------------------- clay: how far off a shape is
const ell = (x, y, z, cx, cy, cz, rx, ry, rz) => { const a = (x - cx) / rx, b = (y - cy) / ry, c = (z - cz) / rz, k = Math.sqrt(a * a + b * b + c * c), a2 = a / rx, b2 = b / ry, c2 = c / rz, q = Math.sqrt(a2 * a2 + b2 * b2 + c2 * c2); return q < 1e-9 ? -Math.min(rx, ry, rz) : k * (k - 1) / q; };
const ball = (x, y, z, cx, cy, cz, r) => Math.sqrt((x - cx) * (x - cx) + (y - cy) * (y - cy) + (z - cz) * (z - cz)) - r;
const rod = (x, y, z, ax, ay, az, bx, by, bz, ra, rb) => { const px = x - ax, py = y - ay, pz = z - az, dx = bx - ax, dy = by - ay, dz = bz - az; let t = (px * dx + py * dy + pz * dz) / (dx * dx + dy * dy + dz * dz); t = t < 0 ? 0 : t > 1 ? 1 : t; const ex = px - dx * t, ey = py - dy * t, ez = pz - dz * t; return Math.sqrt(ex * ex + ey * ey + ez * ez) - ra - (rb - ra) * t; };
const smin = (a, b, k) => { const h = k - Math.abs(a - b); return h > 0 ? Math.min(a, b) - h * h / k * 0.25 : Math.min(a, b); }, smax = (a, b, k) => -smin(-a, -b, k);
const slope = (f, x, y, z, e = 0.12) => norm([f(x + e, y, z) - f(x - e, y, z), f(x, y + e, z) - f(x, y - e, z), f(x, y, z + e) - f(x, y, z - e)]);
/** Which way is out: as `slope` has it, put into `to`. */
const outOf = (f, x, y, z, to, e = 0.12) => { const a = f(x + e, y, z) - f(x - e, y, z), b = f(x, y + e, z) - f(x, y - e, z), c = f(x, y, z + e) - f(x, y, z - e), l = hyp(a, b, c) || 1; to[0] = a / l; to[1] = b / l; to[2] = c / l; };
/** The edges of a square block, corner to corner, and where each corner is in it. */
const EDGE = [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]].flat();
/** A skin over whatever `f` is less than nothing inside of, in squares about `c` across. */
function skinOver(f, lo, hi, c) {
  const [nx, ny, nz] = [0, 1, 2].map((i) => Math.ceil((hi[i] - lo[i]) / c / 4) * 4 + 1), [lx, ly, lz] = lo, Y = nx, Z = nx * ny, F = new Float32Array(nx * ny * nz).fill(9);
  // Only where the skin is near is every point worth looking at.
  for (let k = 0; k < nz; k += 4) for (let j = 0; j < ny; j += 4) for (let i = 0; i < nx; i += 4) { const d = f(lx + (i + 2) * c, ly + (j + 2) * c, lz + (k + 2) * c), far = Math.abs(d) > c * 6.2, K = Math.min(k + 4, nz), J = Math.min(j + 4, ny), I = Math.min(i + 4, nx); for (let w = k; w < K; w++) for (let v = j; v < J; v++) for (let u = i, o = w * Z + v * Y + i; u < I; u++, o++) F[o] = far ? d : f(lx + u * c, ly + v * c, lz + w * c); }
  const id = new Int32Array(F.length).fill(-1), P = [], N = [], I = [], v = new Float64Array(8), g = [0, 0, 0], at8 = [0, 1, Y, Y + 1, Z, Z + 1, Z + Y, Z + Y + 1];
  for (let k = 0; k < nz - 1; k++) for (let j = 0; j < ny - 1; j++) for (let i = 0, o = k * Z + j * Y; i < nx - 1; i++, o++) {
    const s0 = F[o] < 0; if (F[o + 1] < 0 === s0 && F[o + Y] < 0 === s0 && F[o + Y + 1] < 0 === s0 && F[o + Z] < 0 === s0 && F[o + Z + 1] < 0 === s0 && F[o + Z + Y] < 0 === s0 && F[o + Z + Y + 1] < 0 === s0) continue;
    for (let q = 0; q < 8; q++) v[q] = F[o + at8[q]];
    let x = 0, y = 0, z = 0, s = 0; for (let e = 0; e < 24; e += 2) { const a = EDGE[e], b = EDGE[e + 1]; if (v[a] < 0 !== v[b] < 0) { const t = v[a] / (v[a] - v[b]), a0 = a & 1, a1 = (a >> 1) & 1, a2 = a >> 2; x += a0 + ((b & 1) - a0) * t; y += a1 + (((b >> 1) & 1) - a1) * t; z += a2 + ((b >> 2) - a2) * t; s++; } }
    let px = lx + (i + x / s) * c, py = ly + (j + y / s) * c, pz = lz + (k + z / s) * c; for (let q = 0; q < 2; q++) { outOf(f, px, py, pz, g); const d = clamp(f(px, py, pz), -c * 0.5, c * 0.5); px -= g[0] * d; py -= g[1] * d; pz -= g[2] * d; }
    id[o] = P.length; P.push([px, py, pz]); const n = [0, 0, 0]; outOf(f, px, py, pz, n); N.push(n);
  }
  const quad = (a, b, d, e, flip) => { if (a < 0 || b < 0 || d < 0 || e < 0) return; if (flip) I.push(a, d, b, a, e, d); else I.push(a, b, d, a, d, e); };
  for (let k = 1; k < nz - 1; k++) for (let j = 1; j < ny - 1; j++) for (let i = 1, q = k * Z + j * Y + 1; i < nx - 1; i++, q++) { const o = F[q] < 0;
    if (o !== F[q + 1] < 0) quad(id[q - Y - Z], id[q - Z], id[q], id[q - Y], !o);
    if (o !== F[q + Y] < 0) quad(id[q - 1 - Z], id[q - 1], id[q], id[q - Z], !o);
    if (o !== F[q + Z] < 0) quad(id[q - 1 - Y], id[q - Y], id[q], id[q - 1], !o); }
  return { P, N, I };
}
/** How far from `o` along `d` until it comes out of the shape (or into it, from outside). */
const reach = (f, o, d, most = 60) => { let t = 0; const s = f(...o) < 0 ? -1 : 1; for (let i = 0; i < 60 && t < most; i++) { const v = f(o[0] + d[0] * t, o[1] + d[1] * t, o[2] + d[2] * t) * s; if (v < 0.02) break; t += Math.max(v * 0.8, 0.03); } return t; };

// ---------------------------------------------------------------- joints
/** Where each joint is before he moves: a hundred to his height, facing -z, +x his right. */
const J = { hips: [0, 38, 0], spine: [0, 45, 0.5], chest: [0, 53, 1], neck: [0, 62, -1], head: [0, 68, -4], jaw: [0, 70.5, -6], earL: [-10, 76, -4], earR: [10, 76, -4],
  armL: [-13, 59.5, 0.5], foreL: [-23, 47.5, 1.5], handL: [-31, 36, -1.5], armR: [13, 59.5, 0.5], foreR: [23, 47.5, 1.5], handR: [31, 36, -1.5],
  legL: [-6.5, 37, 0], shinL: [-9, 20.5, -3], footL: [-9.5, 5, 1.5], legR: [6.5, 37, 0], shinR: [9, 20.5, -3], footR: [9.5, 5, 1.5] };
const NAMES = Object.keys(J), B = Object.fromEntries(NAMES.map((n, i) => [n, i]));
const LINK = { spine: "hips", chest: "spine", neck: "chest", head: "neck", jaw: "head", earL: "head", earR: "head" };
/** The bones the soft part of him hangs on: from, to, how thick, and which joint moves it. */
const BONES = [["hips", [0, 34, 0], [0, 42, 0], 8], ["spine", [0, 43, 0], [0, 50, 0], 8.5], ["chest", [0, 53, 0.5], [0, 61, 1], 9], ["neck", [0, 62, -1], [0, 67, -3], 4.6], ["head", [0, 70, -5], [0, 79, -5], 9],
  ...["L", "R"].flatMap((s) => { const k = s === "L" ? -1 : 1; return [["arm" + s, [k * 14.5, 57.8, 0.6], J["fore" + s], 4], ["fore" + s, J["fore" + s], J["hand" + s], 3], ["hand" + s, J["hand" + s], [k * 35, 30, -2.5], 2.6], ["leg" + s, [k * 7, 34, -0.4], J["shin" + s], 5], ["shin" + s, J["shin" + s], J["foot" + s], 3], ["foot" + s, J["foot" + s], [k * 10.5, 2, -6], 3]]; })];
/** What hangs on which of `bones`, and how much: the four nearest of them, for their thickness, and the nearer the more. */
const hanging = (bones, B) => {
  const n = bones.length, at = bones.map((b) => B[b[0]]), E = new Float64Array(bones.flatMap(([, a, b, r]) => [...a, ...b, r])), D = new Float64Array(4), W = new Int32Array(4);
  return (x, y, z) => {
    let m = 0; for (let i = 0, o = 0; i < n; i++, o += 7) { const d = Math.max(rod(x, y, z, E[o], E[o + 1], E[o + 2], E[o + 3], E[o + 4], E[o + 5], 0, 0) / E[o + 6], 0.05); if (m === 4 && !(d < D[3])) continue; let k = m < 4 ? m++ : 3; while (k > 0 && d < D[k - 1]) { D[k] = D[k - 1]; W[k] = W[k - 1]; k--; } D[k] = d; W[k] = i; }
    let s = 0; for (let k = 0; k < m; k++) s += D[k] = Math.pow(D[k], -5.5); const l = []; for (let k = 0; k < m; k++) l.push([at[W[k]], D[k] / s]); return l;
  };
};
const hang = hanging(BONES, B);

/** A mesh that knows what each point of it hangs on. */
class Limbed {
  constructor() { this.v = []; this.i = []; this.n = 0; }
  vert(p, n, u, c, m, h) { const [a, b, d, e] = h; this.v.push(p[0], p[1], p[2], n[0], n[1], n[2], u[0], u[1], c[0], c[1], c[2], c[3] ?? 1, m[0], m[1] ?? 0.7, m[2] ?? 0, m[3] ?? 0, a ? a[0] : 0, b ? b[0] : 0, d ? d[0] : 0, e ? e[0] : 0, a ? a[1] : 0, b ? b[1] : 0, d ? d[1] : 0, e ? e[1] : 0); this.n++; }
  /** A skin, painted: `paint(p, n)` gives its colour, what it is made of, and where on the cloth it is. */
  skin(s, paint, holds) { const o = this.n; s.P.forEach((p, i) => { const q = paint(p, s.N[i]); this.vert(p, s.N[i], q.u ?? [0, 0], q.c, q.m, holds(p[0], p[1], p[2])); }); for (const i of s.I) this.i.push(o + i); }
  /** One of the ordinary meshes, hung on a joint or on several. */
  hung(m, holds) { const o = this.n, h = typeof holds === "function" ? holds : () => [[B[holds], 1]]; const { p, n, u, c, m: s } = m; for (let i = 0, k = m.count; i < k; i++) { const a = i * 3, b = i * 2, d = i * 4; this.vert([p[a], p[a + 1], p[a + 2]], [n[a], n[a + 1], n[a + 2]], [u[b], u[b + 1]], [c[d], c[d + 1], c[d + 2], c[d + 3]], [s[d], s[d + 1], s[d + 2], s[d + 3]], h(p[a], p[a + 1], p[a + 2])); } for (const i of m.i) this.i.push(o + i); }
}

// ------------------------------------------------------------------ the shapes
const TORSO = (x, y, z) => { const X = Math.abs(x); let d = ell(x, y, z, 0, 39, 0.6, 10, 7.6, 8.2);
  d = smin(d, ell(x, y, z, 0, 46, -2.6, 10.8, 8.4, 9.8), 4); d = smin(d, ell(x, y, z, 0, 55, 0.8, 12, 9, 8.4), 4); d = smin(d, ell(x, y, z, 0, 60.5, 5, 9, 5.6, 5.4), 4);
  d = smin(d, rod(X, y, z, 3, 64, 2, 12.5, 61, 0.8, 3.8, 4.4), 3); d = smin(d, ell(X, y, z, 5, 56.8, -5.6, 5.2, 3.8, 3), 2); return smin(d, rod(x, y, z, 0, 60, 0, 0, 70, -3.6, 5.2, 4.7), 3); };
const BODY = (x, y, z) => { const X = Math.abs(x); let d = TORSO(x, y, z);
  let a = rod(X, y, z, 14, 59.2, 0.5, 23, 47.5, 1.5, 4.4, 3.1); a = smin(a, ball(X, y, z, 14.2, 59.2, 0.5, 5.2), 2.4); a = smin(a, ell(X, y, z, 18.4, 53.4, -1.2, 3.4, 4, 3.4), 2); a = smin(a, rod(X, y, z, 23, 47.5, 1.5, 31, 36, -1.5, 3.2, 2.2), 1.6); a = smin(a, ell(X, y, z, 25, 44.4, 0.9, 3.7, 4.6, 3.6), 2.2); a = smin(a, ball(X, y, z, 23.4, 47.6, 3.4, 1.9), 1.6); d = smin(d, a, 2.4);
  let l = rod(X, y, z, 6.8, 36.5, 0.2, 9, 20.5, -3, 6.2, 3.8); l = smin(l, ball(X, y, z, 9, 20.4, -4.6, 3), 2); l = smin(l, rod(X, y, z, 9, 20.5, -3, 9.5, 5, 1.5, 3.5, 2.3), 1.8); l = smin(l, ell(X, y, z, 9.3, 15, 1.6, 3.3, 5, 3.3), 2.2); return smin(d, l, 2.6); };
const FOOT = (x, y, z) => { const X = Math.abs(x) - 9.5; let d = rod(X, y, z, 0, 6.5, 1.5, 0, 3, 2.4, 2.5, 2.7); d = smin(d, rod(X, y, z, 0, 3.8, 0.8, 0.7, 2.2, -5.4, 2.8, 2.7), 2.6); d = smin(d, ell(X, y, z, 0.7, 1.9, -5.8, 3.9, 1.9, 3), 1.6);
  for (const [a, l] of [[-2.7, 8.8], [0.4, 10.4], [3.4, 9.2]]) { d = smin(d, rod(X, y, z, a * 0.8 + 0.4, 1.9, -6, a + 0.6, 1.4, -l, 1.6, 1.25), 0.7); } return smax(d, -y, 0.8); };
const HEAD = (x, y, z) => { const X = Math.abs(x), Y = y - 75, Z = z + 6; let d = ell(x, Y, Z, 0, 3.6, 1.6, 10.8, 9.4, 11);
  d = smin(d, ell(X, Y, Z, 5.6, -2, -6.2, 4.3, 3.6, 4.6), 2.6); d = smin(d, ell(x, Y, Z, 0, -6.2, -4.4, 7.6, 5.2, 8), 3.2); d = smin(d, ell(x, Y, Z, 0, -10, -10, 3, 2.6, 2.9), 2.4);
  d = smin(d, rod(X, Y, Z, 0.9, 2.9, -11.6, 8, 6.3, -7.2, 1.9, 2.2), 1.5); d = smin(d, rod(x, Y, Z, 0, -7, 2.4, 0, -13, 4, 5, 4.6), 3);
  d = smax(d, -ell(X, Y, Z, 4.5, 0.7, -12.2, 3.3, 2.5, 3.4), 1.1);
  let n = rod(x, Y, Z, 0, 2.6, -11, 0, -1.8, -19, 1.6, 2.3); n = smin(n, rod(x, Y, Z, 0, -1.8, -19, 0, -5.4, -20.8, 2.1, 0.8), 1.4); n = smin(n, ball(X, Y, Z, 2.1, -3, -16, 1.6), 1.2); n = smax(n, -ball(X, Y, Z, 1.5, -4.7, -16.9, 0.75), 0.5); d = smin(d, n, 1.7);
  // Lips, and the grin between them that goes up at the ends.
  const G2 = X * X * 0.05; d = smin(d, smax(ell(x, Y - G2, Z, 0, -6.6, -6.5, 8.1, 1.9, 7.6), -ell(x, Y - G2, Z, 0, -6.6, -4, 6.6, 9, 6.6), 0.6), 0.9); return smax(d, -ell(x, Y - G2, Z, 0, -6.7, -9.5, 7.3, 0.85, 7), 0.55); };
/** Which way the hand on the end of the right arm is, and which way what it holds. */
const FD = norm(sub(J.handR, J.foreR)), BD = norm(sub([0.05, 0.25, -1], mul(FD, dot([0.05, 0.25, -1], FD)))), IN = cross(BD, FD), HAND = (f, b, i) => add(J.handR, add(mul(FD, f), add(mul(BD, b), mul(IN, i))));
const inHand = (g) => (x, y, z) => { const p = [Math.abs(x) - J.handR[0], y - J.handR[1], z - J.handR[2]]; return g(dot(p, FD), dot(p, BD), dot(p, IN)); };
const PALM = (f, b, i) => smin(rod(f, b, i, -2.5, 0, 0, 1, 0, 0, 2.2, 2.1), ell(f, b, i, 3.4, 0, 0, 3, 2.9, 1.6), 1.6);
const FIST = inHand((f, b, i) => { let d = PALM(f, b, i); for (const o of [-1.9, 0, 1.9]) { let q = rod(f, b, i, 5, o, 0, 7.7, o, 1.2, 1.15, 1.05); q = smin(q, rod(f, b, i, 7.7, o, 1.2, 7.1, o, 3.4, 1.05, 0.95), 0.5); q = smin(q, rod(f, b, i, 7.1, o, 3.4, 4.8, o, 3.4, 0.95, 0.7), 0.5); d = smin(d, q, 0.6); } return smin(d, smin(rod(f, b, i, 2.4, 2.4, 0.8, 4.6, 3.5, 2.4, 1.15, 1), rod(f, b, i, 4.6, 3.5, 2.4, 6.6, 2.6, 3.6, 1, 0.7), 0.5), 0.7); });
const CLAW = inHand((f, b, i) => { let d = PALM(f, b, i); for (const [o, s] of [[-2, -1.4], [0, 0], [2, 1.2]]) { let q = rod(f, b, i, 5, o, 0, 8.4, o + s * 0.8, 0.1, 1.15, 1); q = smin(q, rod(f, b, i, 8.4, o + s * 0.8, 0.1, 11.2, o + s * 1.5, 1.8, 1, 0.75), 0.5); d = smin(d, q, 0.6); } return smin(d, smin(rod(f, b, i, 2.2, 2.4, 0.6, 4.6, 5, 1.4, 1.2, 1), rod(f, b, i, 4.6, 5, 1.4, 7, 5.6, 2.6, 1, 0.7), 0.5), 0.7); });

const LINEN = [0.42, 0.34, 0.22], HIDE = [0.13, 0.062, 0.03], BONE = [0.72, 0.62, 0.42], STEEL = [0.36, 0.36, 0.4], BRASS = [1, 0.62, 0.2, 1];

// ----------------------------------------------------------------- putting him together
/** `fine` is how small the squares are: 1 for close to. Gives back the body every goblin has, and the things only some of them do. */
function goblin(fine = 1) {
  const m = new Limbed(), r = dice(17), q = (n) => Math.max(3, Math.round(n / fine)), whole = (x, y, z) => Math.min(BODY(x, y, z), HEAD(x, y, z));
  const shut = (f, p, n) => { let a = 1; for (let i = 1; i <= 4; i++) { const d = i * 1.1; a -= Math.max(0, d - f(p[0] + n[0] * d, p[1] + n[1] * d, p[2] + n[2] * d)) * 0.42 / i; } return clamp(a, 0.12, 1); };
  // Green, paler underneath, darker down the back, and red where the blood is near the skin.
  const green = (p, n, red = 0, f = whole) => { const back = smooth(-0.5, 0.8, n[2]) * 0.55 + smooth(0.2, 1, n[1]) * 0.25, spot = fbm(p[0] * 0.13 + 3, p[1] * 0.13, p[2] * 0.13, 3), c = [mix(0.4, 0.13, back), mix(0.5, 0.25, back), mix(0.13, 0.06, back)].map((v) => v * (1 + spot * 0.55)), k = clamp(red); return { c: [mix(c[0], 0.62, k), mix(c[1], 0.2, k), mix(c[2], 0.1, k), shut(f, p, n)], m: [MAT.skin, 0.52, 0] }; };
  const rough = (s, k, w) => { s.P = s.P.map((p, i) => add(p, mul(s.N[i], fbm(p[0] * w, p[1] * w, p[2] * w, 3) * k))); return s; };
  m.skin(rough(skinOver((x, y, z) => smax(BODY(x, y, z), y - 68, 0.4), [-37, 3, -16], [37, 71, 16], 0.95 * fine), 0.5, 0.2), (p, n) => green(p, n, Math.abs(p[0]) > 20 ? smooth(2.6, 0.4, Math.hypot(Math.abs(p[0]) - 23.4, p[1] - 47.6)) * 0.3 : smooth(3.4, 1, Math.hypot(Math.abs(p[0]) - 9, p[1] - 20.4, p[2] + 6)) * 0.4), hang);
  // The head: the lower lip and everything under it goes with the jaw.
  const jaws = (x, y, z) => { const Y = y - 75 - x * x * 0.05, k = smooth(-6.3, -7.1, Y) * smooth(1, -6, z + 4) * smooth(-13.5, -10.5, y - 75); return k > 0.01 ? [[B.jaw, k], [B.head, 1 - k]] : y < 65 ? [[B.neck, smooth(66, 62, y)], [B.head, 1 - smooth(66, 62, y)]] : [[B.head, 1]]; };
  m.skin(rough(skinOver(HEAD, [-14, 60, -29], [14, 90, 9], 0.56 * fine), 0.22, 0.4), (p, n) => { const Y = p[1] - 75 - p[0] * p[0] * 0.05, Z = p[2] + 6, inside = Math.abs(Y + 6.7) < 1 && Math.abs(p[0]) < 7 && HEAD(p[0], p[1], p[2] - 1.6) < 0.4, g = green(p, n, smooth(-14, -20, Z) * 0.75 + smooth(1.6, 0.2, Math.abs(Y + 6.7)) * smooth(-6, -9, Z) * 0.35 + smooth(0.5, -2.5, p[1] - 75) * smooth(3, 6, Math.abs(p[0])) * smooth(-5, -9, Z) * 0.25, HEAD); if (inside) { g.c = [0.16, 0.018, 0.02, 0.35]; g.m = [MAT.skin, 0.3, 0]; } const pit = smooth(3.4, 2, Math.hypot(Math.abs(p[0]) - 4.5, p[1] - 75.7)) * smooth(-7, -9, Z); g.c = [g.c[0] * mix(1, 0.4, pit), g.c[1] * mix(1, 0.28, pit), g.c[2] * mix(1, 0.4, pit), g.c[3]]; return g; }, jaws);
  for (const s of [-1, 1]) {
    const L = s < 0 ? "L" : "R";
    // Ears: a long leaf of skin, cupped forward, with a bite out of one of them.
    const e = new G.Mesh(), dir = norm([s * 0.93, 0.27, 0.26]), up = norm(sub([0, 1, 0], mul(dir, dir[1]))), nor = mul(cross(dir, up), s), root = [s * 9.2, 75.4, -4.6];
    e.grid(q(40), q(28), (u, v) => { const a = v * TAU, t = u, w = 7.4 * Math.pow(t + 0.03, 0.36) * Math.pow(1 - t, 0.82) + 0.05, ca = Math.cos(a), nick = s > 0 ? 1 - 0.55 * smooth(0.05, 0, Math.abs(t - 0.6)) * smooth(-0.3, -0.9, ca) : 1 - 0.4 * smooth(0.035, 0, Math.abs(t - 0.44)) * smooth(0.3, 0.9, ca), c = ca * w * nick, th = Math.sin(a) * (mix(1.15, 0.3, t) + 0.5 * smooth(0.6, 1, Math.abs(ca)) * (1 - t)); return add(root, add(mul(dir, t * 31), add(mul(up, c - t * t * 7 + Math.sin(t * 3) * 1.4), mul(nor, th + (ca * ca) * w * 0.34 - w * 0.12 + Math.sin(t * 9 + ca * 2) * 0.16)))); }, { wrap: true, flip: s > 0, uv: (u, v) => [u * 4, v * 3], pole: () => dir,
      col: (u, v) => { const inner = smooth(-0.1, 0.4, Math.sin(v * TAU)), k = mix(0.18, 0.7, inner) * mix(1, 0.75, u) + smooth(0.8, 1, u) * 0.2, vein = 0.85 + 0.2 * noise(u * 9, Math.cos(v * TAU) * 2.2 + u * 3, 4); return [mix(0.34, 0.72, k) * vein, mix(0.42, 0.24, k) * vein, mix(0.1, 0.13, k) * vein, mix(0.5, 1, smooth(0, 0.2, u)) * mix(1, 0.72, inner)]; }, mat: [MAT.skin, 0.55, 1, 0] });
    m.hung(e, (x) => { const k = smooth(9.5, 13, Math.abs(x)); return [[B["ear" + L], k], [B.head, 1 - k]]; });
    // Eyes, and the lids he looks out from under.
    const eye = [s * 4.4, 75.75, -15.7], look = norm([s * 0.16, -0.05, -1]), side = norm(cross(look, [0, 1, 0])), top = cross(side, look), g = new G.Mesh(), on = (a, b, k) => { const c = Math.cos(b); return add(eye, mul(add(mul(look, Math.cos(a)), add(mul(side, Math.sin(a) * c), mul(top, Math.sin(a) * Math.sin(b)))), k)); };
    g.grid(q(14), q(20), (u, v) => on(u * 1.9, v * TAU, 2.65), { wrap: true, flip: true, uv: (u, v) => [Math.sin(u * 1.9) * Math.cos(v * TAU), Math.sin(u * 1.9) * Math.sin(v * TAU)], pole: () => look, col: [1, 0.66, 0.08, 1], mat: [EYE, 0.12, 0, 0] });
    for (const [k, w, tilt] of [[1, 0.82, s * -0.34], [-1, 0.98, s * -0.1]]) g.grid(q(8), q(18), (u, v) => { const a = (v - 0.5) * 3.2, el = k * mix(1.62, w * 0.62, u), y = Math.sin(el), c = Math.cos(el), x = Math.sin(a) * c, z = Math.cos(a) * c, x2 = x * Math.cos(tilt) - y * Math.sin(tilt), y2 = x * Math.sin(tilt) + y * Math.cos(tilt), R = 2.95 - (u > 0.93 ? 0.22 : 0); return add(eye, add(mul(look, z * R), add(mul(side, x2 * R), mul(top, y2 * R)))); }, { flip: k > 0, col: [0.27, 0.32, 0.09, 0.8], mat: [MAT.skin, 0.45, 0, 0] });
    m.hung(g, "head");
    // Feet, and the claws on them.
    m.skin(skinOver((x, y, z) => FOOT(x, y, z), s < 0 ? [-17, -1, -14] : [2, -1, -14], s < 0 ? [-2, 9.5, 8] : [17, 9.5, 8], 0.75 * fine), (p, n) => { const g2 = green(p, n, smooth(-6, -9, p[2]) * 0.35, FOOT); return g2; }, (x, y) => { const k = smooth(5, 8.5, y); return [[B["shin" + L], k], [B["foot" + L], 1 - k]]; });
    const nails = new G.Mesh(); for (const [a, l] of [[-2.7, 8.8], [0.4, 10.4], [3.4, 9.2]]) nails.tube([[s * (9.5 + a + 0.6), 1.9, -l - 0.3], [s * (9.5 + a + 0.7), 1.8, -l - 1.8], [s * (9.5 + a + 0.7), 0.5, -l - 3]], (u) => 0.85 * (1 - u) + 0.04, { sides: 7, seg: q(6), col: [0.09, 0.07, 0.05, 1], mat: [MAT.plain, 0.3, 0, 0] }); m.hung(nails, "foot" + L);
    // Hands: one shut on the knife and the other open.
    const c = J["hand" + L], f = s < 0 ? CLAW : FIST; m.skin(skinOver(f, s < 0 ? [-42, 21, -14] : [26, 21, -12], s < 0 ? [-26, 40, 7] : [42, 40, 7], 0.62 * fine), (p, n) => green(p, n, smooth(5, 8, dot(sub([Math.abs(p[0]), p[1], p[2]], J.handR), FD)) * 0.35, f), (x, y, z) => { const k = smooth(1.2, -2, dot(sub([Math.abs(x), y, z], J.handR), FD)); return [[B["fore" + L], k], [B["hand" + L], 1 - k]]; });
    if (s < 0) { const cl = new G.Mesh(), at = (...v) => { const p = HAND(...v); return [-p[0], p[1], p[2]]; }; for (const [o, k] of [[-2, -1.4], [0, 0], [2, 1.2]]) cl.tube([at(11, o + k * 1.5, 1.7), at(12.6, o + k * 1.8, 3), at(13, o + k * 1.9, 4.9)], (u) => 0.72 * (1 - u) + 0.03, { sides: 6, seg: q(6), col: [0.1, 0.075, 0.05, 1], mat: [MAT.plain, 0.3, 0, 0] }); m.hung(cl, "handL"); }
    // Rag wound about wrist and shin.
    const wind = (a, b, t0, t1, turns, f2, off) => { const w = new G.Mesh(), ax = norm(sub(b, a)), sd = norm(cross(ax, [0.3, 0, 1])), tw = cross(ax, sd), n = q(turns * 22); w.grid(n, 3, (u, v) => { const an = u * turns * TAU, t = mix(t0, t1, u), o = add(a, mul(sub(b, a), t)), d = add(mul(sd, Math.cos(an)), mul(tw, Math.sin(an))), k = reach(f2, o, d, 9), edge = Math.abs(v - 0.5) * 2; return add(add(o, mul(ax, (v - 0.5) * 2.3 + Math.sin(an * 2.3) * 0.2)), mul(d, k + off - edge * edge * 0.3)); }, { flip: false, uv: (u, v) => [v * 1.4, u * turns * 5], col: (u, v) => { const k = 0.75 + 0.35 * noise(u * 40, v * 3, 2); return [LINEN[0] * k, LINEN[1] * k, LINEN[2] * k, mix(0.55, 1, 1 - Math.abs(v - 0.5) * 1.6)]; }, mat: [MAT.cloth, 0.9, 1, 0] }); return w; };
    m.hung(wind(J["fore" + L], J["hand" + L], 0.5, 0.98, 4, BODY, 0.45), hang); m.hung(wind(J["shin" + L], J["foot" + L], 0.42, 0.92, 4.3, BODY, 0.45), hang);
  }
  // Teeth: small ones in a row, and two below that come up outside his lip.
  const face = (x, Y) => { const o = [x, 75 + Y, -40]; return -40 + reach((a, b, c) => { const X = Math.abs(a), k = X * X * 0.05; let d = ell(a, b - 75, c + 6, 0, -6.2, -4.4, 7.6, 5.2, 8); return Math.min(d, ell(a, b - 75 - k, c + 6, 0, -6.6, -6.5, 8.1, 1.9, 7.6)); }, o, [0, 0, 1]); };
  const up = new G.Mesh(), low = new G.Mesh(), tooth = (g, x, k, l, w) => { const g2 = x * x * 0.05, y = -6.7 + g2 - k * 0.7, z = face(x, y) + 0.9; g.tube([[x, 75 + y, z + 0.5], [x * 1.02, 75 + y + k * l * 0.6, z - (l > 2 ? 0.9 : 0.1)], [x * 1.0, 75 + y + k * l, z - (l > 2 ? 0.6 : 0)]], (u) => w * (1 - u * u) + 0.03, { sides: 7, seg: q(6), col: [...BONE, 0.9], mat: [MAT.plain, 0.3, 0, 0] }); };
  for (const s of [-1, 1]) { for (const x of [0.8, 2.3, 5.2]) tooth(up, s * x, -1, 1.7, 0.6); for (const x of [0.9, 2.2]) tooth(low, s * x, 1, 1.4, 0.55); tooth(low, s * 3.9, 1, 4.2 - (s > 0 ? 0 : 0.9), 0.95); } m.hung(up, "head"); m.hung(low, "jaw");

  // Leather over his chest, open at the throat, cut round at the shoulder.
  const vest = (x, y, z) => { const X = Math.abs(x); let d = TORSO(x, y, z) - 1.25; d = smax(d, y - 63.5 - Math.max(0, z) * 0.35, 0.5); d = smax(d, 37 - y, 0.5); d = smax(d, -ball(X, y, z, 15.6, 60, 0.4, 6.4), 0.7); return smax(d, -Math.max(X - Math.max(0, (y - 45.5) * 0.36), z), 0.5); };
  m.skin(rough(skinOver(vest, [-16, 35, -15], [16, 69, 14], 0.9 * fine), 0.35, 0.3), (p, n) => { const e = clamp((p[1] - 60) / 4), k = 0.75 + fbm(p[0] * 0.2, p[1] * 0.2, p[2] * 0.2 + 7, 3) * 0.9 + e * 0.4, seam = Math.abs(Math.abs(p[0]) - Math.max(0, (p[1] - 45.5) * 0.36) - 1.1) < 0.4 && p[2] < 0 ? 0.5 : 1; return { c: [HIDE[0] * 1.5 * k * seam, HIDE[1] * 1.5 * k * seam, HIDE[2] * 1.5 * k * seam, shut((x, y, z) => Math.min(whole(x, y, z), vest(x, y, z)), p, n)], m: [MAT.leather, 0.5, 0], u: [p[0] * 0.2, p[1] * 0.2] }; }, (x, y, z) => hang(x, y, z).filter(([i]) => !/arm|fore|hand/.test(NAMES[i])).map(([i, w], _, l) => [i, w / l.reduce((a, o) => a + o[1], 0)]));
  // Lacing across the front of it.
  const lace = new G.Mesh(); for (let i = 0; i < 4; i++) { const y = 47.2 + i * 2.4, w = (y - 45.5) * 0.36 + 1.2, z = (x) => -(reach(TORSO, [x, y, -30], [0, 0, 1], 40) * -1 + 30) - 1.6; for (const s of [-1, 1]) lace.tube([[-w * s, y, z(w)], [0, y + 1.1, z(0) - 0.2], [w * s, y + 2.2, z(w)]], 0.3, { sides: 5, seg: q(10), col: [...LINEN, 1], mat: [MAT.cloth, 0.9, 1, 0] }); } m.hung(lace, (x, y, z) => [[B.spine, smooth(55, 47, y)], [B.chest, 1 - smooth(55, 47, y)]]);
  // Belt, buckle, and rags hung from it that go with his legs.
  const round = (y, a, off) => { const d = [Math.cos(a), 0, Math.sin(a)], k = reach(TORSO, [0, y, 0], d, 20) + off; return [d[0] * k, y, d[2] * k]; };
  const belt = new G.Mesh(); belt.grid(6, q(72), (u, v) => { const e = Math.abs(u - 0.5) * 2; return round(41 + (u - 0.5) * 4.4, v * TAU, 2.5 - e * e * e * 0.9); }, { wrap: true, flip: false, uv: (u, v) => [v * 18, u], col: (u) => [0.2, 0.085, 0.03, mix(1, 0.6, Math.abs(u - 0.5) * 2)], mat: [MAT.leather, 0.42, 0, 0] });
  for (let i = 0; i < 14; i++) { const a = (i + 0.5) / 14 * TAU; if (Math.abs(Math.sin(a) + 1) < 0.12) continue; const p = round(41, a, 2.6), g = new G.Mesh(); g.grid(3, 8, (u, v) => add(p, [Math.cos(v * TAU) * Math.sin(u * 1.5) * 0.8 * Math.abs(Math.sin(a)) + Math.cos(a) * Math.cos(u * 1.5) * 0.6, Math.sin(v * TAU) * Math.sin(u * 1.5) * 0.8, Math.cos(v * TAU) * Math.sin(u * 1.5) * 0.8 * Math.abs(Math.cos(a)) + Math.sin(a) * Math.cos(u * 1.5) * 0.6]), { wrap: true, flip: false, col: BRASS, mat: [MAT.gold, 0.35, 0, 0], pole: () => [Math.cos(a), 0, Math.sin(a)] }); belt.merge(g); }
  const bz = round(41, -Math.PI / 2, 2.6)[2]; belt.tube(Array.from({ length: 13 }, (_, i) => { const a = i / 12 * TAU; return [Math.sign(Math.cos(a)) * Math.pow(Math.abs(Math.cos(a)), 0.6) * 3.5, 41 + Math.sign(Math.sin(a)) * Math.pow(Math.abs(Math.sin(a)), 0.6) * 3, bz - 0.4]; }), 0.62, { sides: 8, seg: q(40), col: BRASS, mat: [MAT.gold, 0.32, 0, 0] }); belt.tube([[-3.2, 41, bz - 0.7], [0, 41.1, bz - 1.1], [3.2, 41, bz - 0.7]], 0.4, { sides: 6, seg: 6, col: BRASS, mat: [MAT.gold, 0.32, 0, 0] }); m.hung(belt, (x, y) => [[B.hips, 1]]);
  const legs = (x, u) => { const k = smooth(0.05, 1, u) * 0.8, s = smooth(-5, 5, x); return [[B.hips, 1 - k], [B.legL, k * (1 - s)], [B.legR, k * s]]; };
  for (let i = 0; i < 11; i++) { const a = i / 11 * TAU + 0.2, w = TAU / 11 * (0.62 + r() * 0.12), l = 13 + r() * 5 + (Math.abs(Math.sin(a)) > 0.7 ? 5 : 0), g = new G.Mesh(), red = i % 3 !== 1, s0 = r() * 9, c = red ? [0.5, 0.5, 0.5] : [HIDE[0] * 1.9, HIDE[1] * 1.9, HIDE[2] * 1.9];
    const us = []; g.grid(q(16), q(10), (u, v) => { const f = v - 0.5, rag = 1 - 0.32 * Math.abs(noise(v * 5 + s0, s0)) - Math.abs(f) * 0.25, y = 40.4 - u * l * rag, b = a + f * 2 * w * mix(1, 0.86, u), p = round(Math.max(y, 35), b, 2.1 + u * 2.6 + Math.sin(f * 9 + s0) * 0.5 * u + (red ? 0.35 : 0)); return [p[0], y, p[2]]; }, { flip: false, uv: (u, v) => [v * 3 + s0, u * 6], col: (u, v) => { const k = (0.8 + 0.4 * noise(u * 6, v * 5, s0)) * mix(1, 0.62, u); return [c[0] * k, c[1] * k, c[2] * k, mix(0.45, 1, smooth(0, 0.3, u))]; }, mat: (u) => [red ? MAT.cloth : MAT.leather, 0.85, 0, u * u * 0.5] });
    m.hung(g, (x, y) => legs(x, clamp((40.4 - y) / 16))); }
  // Teeth of something bigger, round his neck.
  const neck = new G.Mesh(), ring = (a, off) => { const d = [Math.sin(a), 0, -Math.cos(a)], y = 63 - Math.max(0, Math.cos(a)) * 7.5, k = reach(TORSO, [0, y, 0], d, 30) + off; return [d[0] * k, y, d[2] * k]; }; neck.tube(Array.from({ length: 31 }, (_, i) => ring((i / 30 - 0.5) * 5.6, 0.6)), 0.3, { sides: 5, seg: q(60), col: [0.05, 0.03, 0.02, 1], mat: [MAT.leather, 0.6, 0, 0] }); for (let i = -3; i <= 3; i++) { const p = ring(i * 0.26, 0.9), l = 3.4 - Math.abs(i) * 0.35; neck.tube([p, add(p, [i * 0.1, -l * 0.6, -0.5]), add(p, [i * 0.15, -l, -0.1])], (u) => 0.62 * (1 - u * 0.95), { sides: 6, seg: q(5), col: [...BONE, 1], mat: [MAT.plain, 0.4, 0, 0] }); } m.hung(neck, "chest");

  // ---- what only some of them have
  const kit = {}, part = (k, g, on) => { (kit[k] ??= new Limbed()).hung(g, on); };
  const grip = new G.Mesh(), C = [5.4, 0, 1.75], H = (b, f = 0, i = 0) => HAND(C[0] + f, b, C[2] + i); grip.tube([H(-4.6), H(-1), H(3.8)], (u) => 0.95 + 0.12 * Math.sin(u * 60), { sides: 10, seg: q(26), uv: (u, v) => [v * 2, u * 8], col: [0.17, 0.08, 0.035, 1], mat: [MAT.leather, 0.7, 0, 0] }); grip.tube([H(-5.6), H(-4.4)], (u) => 1.5 - u * 0.4, { sides: 10, seg: 3, col: BRASS, mat: [MAT.gold, 0.35, 0, 0] });
  /** A blade along what he holds: how wide it is, how it bends, how thick. */
  const blade = (l, wide, bend, back) => { const g = new G.Mesh(), n = q(44); g.grid(n, 12, (u, v) => { const a = v * TAU, w = wide(u), x = Math.cos(a), t = Math.sin(a) * 0.55 * (1 - u * 0.6) * (1 - Math.pow(Math.max(0, x), 3)), nick = x > 0.5 ? (Math.abs(noise(u * 13, 5)) > 0.42 ? 0.35 : 0) + 0.12 * noise(u * 40, 2) : 0; return H(3.6 + u * l, bend(u) + (x > 0 ? x * w - nick * (w > 0.8 ? 1 : 0) : x * w * back), t); }, { wrap: true, flip: true, uv: (u, v) => [u * 6, v], pole: () => BD, col: (u, v) => { const e = smooth(0.55, 0.95, Math.cos(v * TAU)), rust = smooth(0.05, 0.4, fbm(u * 9, v * 4, 3, 3)); return [mix(mix(STEEL[0], 0.26, rust), 0.9, e), mix(mix(STEEL[1], 0.13, rust), 0.88, e), mix(mix(STEEL[2], 0.08, rust), 0.85, e), 1]; }, mat: [MAT.iron, 0.3, 0, 0] }); return g; };
  part("knife", grip, "handR"); part("knife", blade(27, (u) => 2.7 * Math.pow(1 - u, 0.55) * (0.72 + 0.5 * Math.sin(u * 2.6)) + 0.05, (u) => -u * u * 6 + u * 2.4, 0.55), "handR"); { const g = new G.Mesh(); g.tube([H(3.6, -4), H(3.9, 0), H(3.4, 3.6)], (u) => 0.8 + 0.3 * Math.abs(u - 0.5), { sides: 8, seg: 8, col: BRASS, mat: [MAT.gold, 0.4, 0, 0] }); part("knife", g, "handR"); }
  part("cleaver", grip, "handR"); part("cleaver", blade(23, (u) => u < 0.16 ? mix(1.2, 5, smooth(0.04, 0.16, u)) : 5 + u * 1.4 - 4.5 * smooth(0.94, 1, u), (u) => 0.6, 0.3), "handR");
  // A cap of boiled leather with a rim of iron to it, cut to go over the ears.
  const cap = new G.Mesh(), skull = (a, e, off) => { const d = [Math.cos(e) * Math.cos(a), Math.sin(e), Math.cos(e) * Math.sin(a)], o = [0, 77.5, -4], k = reach((x, y, z) => ell(x, y - 75, z + 6, 0, 3.6, 1.6, 10.8, 9.4, 11), o, d, 30) + off; return add(o, mul(d, k)); }, brow = (a) => 0.42 - 0.2 * Math.max(0, Math.sin(a)) + 0.16 * Math.pow(Math.abs(Math.cos(a)), 6);
  cap.grid(q(16), q(48), (u, v) => skull(v * TAU, mix(Math.PI / 2 - 0.001, brow(v * TAU), u), 1.3 + Math.abs(Math.cos(v * TAU * 2)) ** 14 * 0.5), { wrap: true, flip: true, uv: (u, v) => [v * 8, u * 4], pole: () => [0, 1, 0], col: (u, v) => { const k = 0.85 + 0.4 * noise(u * 5, v * 11, 6); return [HIDE[0] * 1.7 * k, HIDE[1] * 1.7 * k, HIDE[2] * 1.7 * k, mix(1, 0.75, u)]; }, mat: [MAT.leather, 0.45, 0, 0] });
  cap.grid(4, q(64), (u, v) => skull(v * TAU, brow(v * TAU) - 0.04 + u * 0.17, 1.5 + Math.sin(u * Math.PI) * 0.6), { wrap: true, flip: false, uv: (u, v) => [v * 20, u], col: [...STEEL, 1], mat: [MAT.iron, 0.4, 0, 0] }); cap.tube([skull(0, 1.57, 0.6), skull(0, 1.57, 3), skull(0.4, 1.56, 7)], (u) => 1.7 * (1 - u) + 0.05, { sides: 10, seg: q(8), col: [...STEEL, 1], mat: [MAT.iron, 0.35, 0, 0] }); part("cap", cap, "head");
  // Hair in a knot, or a red rag tied round his brow.
  const knot = new G.Mesh(); for (let i = 0; i < q(80); i++) { const a = r() * TAU, e = 1.15 + r() * 0.4, p = skull(a, e, -0.3), o = [0, 90, 1.5], k = 0.05 + r() * 0.06, end = add(o, [(r() - 0.5) * 9, 6 + r() * 6, 7 + r() * 8]); knot.tube([p, add(mul(add(p, o), 0.5), [0, 1.2, 0]), o, add(mul(add(o, end), 0.5), [0, 3, 0]), end], (u) => 0.62 * (1 - u * 0.85), { sides: 4, seg: q(10), uv: (u, v) => [v * 2 + i, u * 6], col: [k * 1.5, k, k * 0.8, 1], mat: (u) => [MAT.hair, 0.5, 0, u * u * 0.3] }); } knot.tube([[0, 88.6, 1.1], [0, 91, 1.8]], 1.9, { sides: 10, seg: 3, col: BRASS, mat: [MAT.gold, 0.4, 0, 0] }); part("knot", knot, "head");
  const rag = new G.Mesh(); rag.grid(5, q(64), (u, v) => { const a = v * TAU; return skull(a, 0.34 - 0.1 * Math.sin(a) + 0.12 * Math.abs(Math.cos(a)) ** 6 + (u - 0.5) * 0.3, 0.75 + Math.sin(u * Math.PI) * 0.45 + 0.18 * Math.sin(a * 9 + u * 6)); }, { wrap: true, flip: false, uv: (u, v) => [v * 22, u * 2], col: [0.5, 0.5, 0.5, 0.95], mat: [MAT.cloth, 0.85, 0, 0] }); for (const k of [-1, 1]) rag.grid(q(12), 4, (u, v) => { const p = skull(Math.PI / 2 + k * 0.08, 0.24, 1.2); return add(p, [k * (u * 5 + (v - 0.5) * 2.6), -u * (9 + k * 2) + Math.sin(u * 5) * 0.8, 1 + u * 5 + (v - 0.5) * 0.8]); }, { uv: (u, v) => [v * 2, u * 5], col: [0.5, 0.5, 0.5, 0.9], mat: (u) => [MAT.cloth, 0.85, 0, u * u * 1.2] }); part("rag", rag, "head");
  // A plate on one shoulder, and the pelt of something under it.
  const pad = new G.Mesh(), sh = [14.4, 60.4, 0.5], pd = norm([0.62, 0.78, 0]), pu = [0, 0, 1], pw = cross(pd, pu), on = (e, a, k) => add(sh, mul(add(mul(pd, Math.cos(e)), mul(add(mul(pu, Math.cos(a)), mul(pw, Math.sin(a))), Math.sin(e))), k)); for (const [k, e0, c] of [[7.4, 1.15, 1], [8.3, 0.72, 1.25]]) pad.grid(q(10), q(30), (u, v) => on(u * e0, v * TAU, k + (u > 0.88 ? 0.35 : 0) + Math.sin(u * 3) * 0.2), { wrap: true, flip: true, uv: (u, v) => [v * 6, u * 2], pole: () => pd, col: STEEL.map((v) => v * c).concat(1), mat: [MAT.iron, 0.36, 0, 0] }); for (const a of [0.6, 2.6, 4.7]) pad.tube([on(0.42, a, 8), on(0.42, a, 10), on(0.46, a, 13)], (u) => 0.95 * (1 - u) + 0.03, { sides: 8, seg: q(6), col: [...STEEL, 1], mat: [MAT.iron, 0.3, 0, 0] });
  for (let i = 0; i < q(120); i++) { const a = (i / q(120)) * TAU + r() * 0.1, d = [Math.cos(a), 0, Math.sin(a)], y = 64.6 - Math.max(0, -d[2]) * 1.5, k = reach(TORSO, [0, y, 0.5], d, 20), p = [d[0] * (k + 0.8), y, 0.5 + d[2] * (k + 0.8)], l = 4.5 + r() * 3.5, c = 0.05 + r() * 0.07; pad.tube([p, add(p, [d[0] * l * 0.55, l * 0.1, d[2] * l * 0.55]), add(p, [d[0] * l * 0.9 + (r() - 0.5) * 2, -l * 0.55, d[2] * l * 0.9 + (r() - 0.5) * 2])], (u) => 0.75 * (1 - u * 0.9), { sides: 4, seg: q(6), uv: (u, v) => [v * 2 + i, u * 4], col: (u) => [mix(c, 0.3, u * u), mix(c * 0.8, 0.22, u * u), mix(c * 0.6, 0.14, u * u), mix(0.5, 1, u)], mat: (u) => [MAT.hair, 0.6, 0, u * 0.1] }); }
  part("pad", pad, (x, y, z) => x > 8 && y > 60 ? [[B.chest, 0.45], [B.armR, 0.55]] : [[B.chest, 1]]);
  m.kit = kit; m.edge = [H(29, -2), H(12, 1)]; return m;
}

// ------------------------------------------------------------------- moving him
const R3 = { x: (a) => { const c = Math.cos(a), s = Math.sin(a); return [1, 0, 0, 0, c, s, 0, -s, c]; }, y: (a) => { const c = Math.cos(a), s = Math.sin(a); return [c, 0, -s, 0, 1, 0, s, 0, c]; }, z: (a) => { const c = Math.cos(a), s = Math.sin(a); return [c, s, 0, -s, c, 0, 0, 0, 1]; } };
const mm = (a, b) => { const o = new Array(9); for (let c = 0; c < 3; c++) for (let r = 0; r < 3; r++) o[c * 3 + r] = a[r] * b[c * 3] + a[3 + r] * b[c * 3 + 1] + a[6 + r] * b[c * 3 + 2]; return o; };
const mv = (a, v) => [a[0] * v[0] + a[3] * v[1] + a[6] * v[2], a[1] * v[0] + a[4] * v[1] + a[7] * v[2], a[2] * v[0] + a[5] * v[1] + a[8] * v[2]];
/** Leaning forward, turned to his left, and over to one side. */
const bent = ([p, y, r]) => mm(R3.y(y), mm(R3.x(-p), R3.z(r)));
const frame = (x, y) => { const a = norm(x), b = norm(sub(y, mul(a, dot(y, a)))), c = cross(a, b); return [...a, ...b, ...c]; }, tr = (m) => [m[0], m[3], m[6], m[1], m[4], m[7], m[2], m[5], m[8]];
const LIMB = Object.fromEntries([["arm", "fore", "hand"], ["leg", "shin", "foot"]].flatMap((l) => ["L", "R"].map((s) => { const [a, b, c] = l.map((n) => J[n + s]), d = norm(sub(c, a)), side = norm(sub(sub(b, a), mul(d, dot(sub(b, a), d)))); return [l[0] + s, { l1: len(sub(b, a)), l2: len(sub(c, b)), u: tr(frame(sub(b, a), side)), d: tr(frame(sub(c, b), side)) }]; })));
const HOLD = { R: tr(frame(BD, FD)), L: tr(frame([-BD[0], BD[1], BD[2]], [-FD[0], FD[1], FD[2]])) };
/** A stance is a handful of numbers: where the middle of him is, how he bends, where each hand and foot is. */
const STAND = { hip: [0, -5, 2], tilt: [0.24, 0, 0], back: [0.24, 0, 0], chest: [0.16, 0, 0], head: [-0.5, 0, 0], jaw: 0.08, ear: 0, up: 0, tip: 0, hr: [5, -21, -10], hl: [-7, -22, -6], er: [0.7, 0, 0.8], el: [-0.7, 0, 0.8], blade: [-0.1, 0.35, -1], thumb: [0.2, 0.1, -1], fl: [-9.5, 5, -2.5], fr: [10, 5, 4], pl: 0, pr: 0 };
const blend = (a, b, k) => { if (k <= 0) return a; if (k >= 1) return b; const o = {}; for (const n in a) o[n] = typeof a[n] === "number" ? mix(a[n], b[n], k) : a[n].map((v, i) => mix(v, b[n][i], k)); return o; };
const with_ = (o) => ({ ...STAND, ...o });
const POSE = {
  /** Stood about: breathing, shifting his weight, looking round. */
  idle: (t, s) => { const b = Math.sin(t * 2.1 + s * 9), w = Math.sin(t * 0.7 + s * 5), l = smooth(-0.2, 0.3, Math.sin(t * 0.43 + s * 20)) * 2 - 1; return with_({ hip: [w * 1.6, -5 + b * 0.5, 2], chest: [0.16 + b * 0.03, 0, w * 0.04], head: [-0.46 + b * 0.02, l * 0.55, l * 0.08], ear: Math.max(0, Math.sin(t * 3.1 + s * 30) - 0.93) * 5, hr: [5 + w, -21 + b, -10], blade: [-0.1, 0.35 + b * 0.12, -1], jaw: 0.05 + 0.04 * b }); },
  /** Down on his heels at the fire. */
  squat: (t, s) => { const b = Math.sin(t * 1.9 + s * 9), l = Math.sin(t * 0.5 + s * 14); return with_({ hip: [0, -20.5 + b * 0.4, 5], tilt: [0.42, 0, 0], back: [0.26, 0, 0], chest: [0.2 + b * 0.03, l * 0.1, 0], head: [-0.62 + b * 0.02, l * 0.5, 0], hr: [2, -14, -16], hl: [-1, -10 + b * 1.2, -21], blade: [-0.7, 0.35, -0.8], er: [1, 0, 0.1], el: [-1, 0, 0.1], fl: [-9.5, 5, -4], fr: [9.5, 5, -2.5], jaw: 0.05 + Math.max(0, Math.sin(t * 7 + s * 5)) * smooth(0.5, 0.8, Math.sin(t * 0.37 + s * 8)) * 0.3 }); },
  /** He has seen him: up straight, knife in the air, and a yell. */
  alert: (k) => { const u = Math.sin(clamp(k * 1.25) * Math.PI); return with_({ hip: [0, -1 + u * 5, 1], tilt: [0.02, 0, 0], back: [-0.06, 0, 0], chest: [-0.08, -0.2, 0], head: [-0.1, 0.12, 0], jaw: 0.75 * smooth(0, 0.25, k), ear: -0.45, hr: [9, 17, -3], hl: [-12, -10, -8], blade: [0.1, 1, -0.25], er: [1, -0.2, 0.3], fl: [-11, 5 + u * 7, -4], fr: [11, 5 + u * 7, 4], pl: u * 0.4, pr: u * 0.4, up: u * 1.2 }); },
  /** `p` is how far through a pace he is, `v` how fast, and `d` which way over the ground, against the way he faces. */
  run: (p, v, d, t) => {
    const f = smooth(28, 95, v), g = smooth(2, 22, v), half = mix(13, 26, f) * g, on = duty(v), lift = mix(6, 15, f) * g, foot = (q) => { q -= Math.floor(q); if (q < on) { const s = q / on; return [half * (1 - 2 * s), 0, smooth(0.6, 1, s) * 0.55 * f - smooth(0.2, 0, s) * 0.25 * f]; } const s = (q - on) / (1 - on), e = s * s * (3 - 2 * s); return [half * (2 * e - 1), Math.sin(Math.PI * s) * lift, mix(1.05, -0.3, smooth(0, 0.8, s)) * f]; };
    const l = foot(p), r = foot(p + 0.5), sw = Math.sin(p * TAU), bob = Math.cos(p * 2 * TAU + 0.6), ahead = -d[1], put = (x, q) => [x + d[0] * q[0], 5 + q[1] + Math.max(0, q[2]) * 4, d[1] * q[0] + 1];
    return with_({ hip: [sw * 1.2, mix(-7, -8, f) + bob * mix(0.8, 2.2, f) * g, mix(2, -1, f)], tilt: [mix(0.3, 0.52, f) * mix(0.6, 1, ahead * 0.5 + 0.5), sw * 0.18 * f, d[0] * -0.12 * f], back: [mix(0.26, 0.3, f), sw * -0.2 * f, 0], chest: [0.14, sw * -0.22 * f, 0], head: [mix(-0.55, -0.92, f), sw * 0.2 * f, 0], jaw: mix(0.12, 0.4, f), ear: mix(0.05, 0.75, f) + bob * 0.1 * f,
      hr: [mix(6, 9, f), mix(-16, -13, f) + bob * 1.5, mix(-13, -3, f) + sw * 9 * f], hl: [mix(-8, -8, f), mix(-16, -13, f) - bob, mix(-13, -6, f) - sw * 11 * f], blade: [0.25, mix(0.5, 0.75, f), mix(-1, -0.75, f)], er: [0.9, -0.1, 0.7], el: [-0.9, -0.1, 0.7], fl: put(-8.5, l), fr: put(8.5, r), pl: l[2], pr: r[2] }); },
  /** Down and back, knife up behind his ear, the other hand out to measure him. `fixed` is from when he has made up his mind. */
  warn: (k, fixed, t) => { const a = smooth(0, 0.45, k), j = fixed * Math.sin(t * 58) * 0.35; return blend(with_({ hip: [0, -7, 1], hr: [8, -8, -8] }), with_({ hip: [1.5 + j, mix(-12, -15.5, fixed), mix(5, 7.5, fixed)], tilt: [0.5, -0.32, 0], back: [0.2, -0.32, 0], chest: [0.05, -0.3, -0.08], head: [-0.62, 0.82, 0], jaw: mix(0.35, 0.8, fixed), ear: 0.55, hr: [9 + j, mix(9, 13, fixed), mix(9, 12, fixed)], hl: [-1, -5, -23], blade: [-0.05, 0.95, 0.35], er: [1, 0.1, 0.5], el: [-1, -0.3, 0], fl: [-10, 5, -13], fr: [11.5, 5, 13], pl: 0, pr: 0.35 }), a); },
  /** All of him off the ground and behind the point. */
  strike: (k) => { const s = smooth(0, 0.3, k); return with_({ hip: [0, mix(-10, 2, s), mix(4, -4, s)], tilt: [mix(0.55, 0.95, s), 0.3, 0], back: [0.12, 0.3, 0], chest: [0.05, 0.34, 0], head: [-0.98, -0.72, 0], jaw: 0.95, ear: 1, hr: [-3, mix(14, -5, smooth(0, 0.42, k)), mix(2, -28, smooth(0.05, 0.45, k))], hl: [-13, -5, 12], blade: [-0.05, mix(0.7, -0.12, smooth(0, 0.42, k)), -1], er: [1, 0.3, 0.2], el: [-0.6, 0.2, 1], fl: [-8, mix(5, 15, s), mix(-10, 21, smooth(0, 0.6, k))], fr: [9, mix(5, 12, s), mix(12, 30, s)], pl: 1.1 * s, pr: 1.3 * s, up: Math.sin(clamp(k) * Math.PI) * 4.2 }); },
  /** Down again on all he has got, and a moment to get up. */
  land: (k, t) => { const up = smooth(0.45, 1, k), s = Math.sin(t * 9) * (1 - up); return blend(with_({ hip: [1, -16.5, -2], tilt: [0.72, 0.18, 0.06], back: [0.3, 0.12, 0], chest: [0.16, 0.1, 0], head: [-0.72 + s * 0.06, -0.2 + s * 0.28, s * 0.1], jaw: 0.5, ear: 0.7, hr: [3, -19, -15], hl: [-9, -20, -9], blade: [-0.35, 0.1, -1], fl: [-12, 5, -12], fr: [12.5, 5, 14], pr: 0.7 }), POSE.idle(t, 0.3), up); },
  /** Hit hard enough to stop him. */
  reel: (k, t) => { const a = Math.sin(Math.pow(clamp(k), 0.6) * Math.PI); return blend(POSE.idle(t, 0.3), with_({ hip: [0, -6, 6], tilt: [-0.32, 0.25, 0.1], back: [-0.24, 0.12, 0], chest: [-0.2, 0.1, 0], head: [0.24, -0.3, 0.2], jaw: 0.9, ear: 1, hr: [15, 2, 6], hl: [-15, 5, 2], blade: [0.8, 0.5, 0.3], fl: [-11, 5, 12], fr: [10, 9, -9], pr: -0.5 }), a); },
  /** Off his feet, on to his back, and that is that. `s` says which way he sprawls. */
  fall: (t, s) => { const k = clamp(t / 0.62), a = k * k * (3 - 2 * k) * 0.35 + k * 0.65, b = t > 0.62 ? Math.exp(-(t - 0.62) * 7) * Math.abs(Math.sin((t - 0.62) * 13)) : 0, w = s > 0.5 ? 1 : -1; return with_({ hip: [0, mix(-4, -1, a), 2], tilt: [mix(-0.3, 0, a), 0, w * 0.1], back: [mix(-0.3, -0.06, a), w * 0.1 * a, 0], chest: [mix(-0.2, 0, a), 0, 0], head: [mix(0.3, 0.05, a), w * 0.75 * a, 0], jaw: mix(0.9, 0.3, a), ear: 0.5, hr: [mix(16, 20, a), mix(8, 10, a), mix(-4, 3.5, a)], hl: [mix(-16, -21, a), mix(8, -4, a), mix(-6, 3.5, a)], blade: [1, 0.5, 0], er: [1, 0, 0.6], el: [-1, 0, 0.6], fl: [-13, mix(7, 9, a), mix(-14, -1, a)], fr: [11, mix(8, 14, a), mix(-20, -9 * w - 5, a)], pl: 0.4, pr: 0.5, tip: 1.5 * a - b * 0.07, up: Math.sin(clamp(t / 0.55) * Math.PI) * 3.4 + a * 1.3 + b * 0.6 }); },
};
const duty = (v) => mix(0.56, 0.28, smooth(28, 95, v)), pace = (v) => 2 * mix(13, 26, smooth(28, 95, v)) / duty(v);
const M4 = WL.M4 ?? null;
/**
 * Every joint's place for a stance. `at` is where he stands and `yaw` the way he
 * faces, `k` how big he is, and `ground(x, z)` how high it is under each foot.
 */
function pose(p, at, yaw, k, ground, out) {
  const T = {}, put = (n, r, t) => { T[n] = { r, t }; }, hang2 = (n, r) => { const o = T[LINK[n]]; put(n, mm(o.r, r), add(o.t, mv(o.r, sub(J[n], J[LINK[n]])))); };
  put("hips", bent(p.tilt), add(J.hips, p.hip)); hang2("spine", bent(p.back)); hang2("chest", bent(p.chest)); hang2("neck", bent([p.head[0] * 0.35, p.head[1] * 0.3, 0])); hang2("head", bent([p.head[0] * 0.65, p.head[1] * 0.7, p.head[2]])); hang2("jaw", R3.x(-p.jaw * 0.62)); for (const s of ["L", "R"]) { const q = s === "L" ? 1 : -1; hang2("ear" + s, mm(R3.y(q * p.ear * 0.75), R3.z(q * p.ear * 0.35))); }
  const cy = Math.cos(yaw), sy = Math.sin(yaw);
  const limb = (n, s, a, to, pole) => { const L = LIMB[n + s], d = sub(to, a), l = len(d) || 1e-3, D = clamp(l, Math.abs(L.l1 - L.l2) + 0.5, L.l1 + L.l2 - 0.06), e = mul(d, 1 / l), c = clamp((L.l1 * L.l1 + D * D - L.l2 * L.l2) / (2 * L.l1 * D), -1, 1), side = norm(sub(pole, mul(e, dot(pole, e)))), mid = add(a, add(mul(e, L.l1 * c), mul(side, L.l1 * Math.sqrt(1 - c * c)))), end = add(a, mul(e, D)); const [q, w] = n === "arm" ? ["arm", "fore"] : ["leg", "shin"]; put(q + s, mm(frame(sub(mid, a), side), L.u), a); put(w + s, mm(frame(sub(end, mid), side), L.d), mid); return [end, norm(sub(end, mid))]; };
  for (const [s, h, e, b] of [["R", p.hr, p.er, p.blade], ["L", p.hl, p.el, p.thumb]]) { const o = T.chest, a = add(o.t, mv(o.r, sub(J["arm" + s], J.chest))), [w, f] = limb("arm", s, a, add(a, h), e), hb = norm(b); let y = sub(f, mul(hb, dot(f, hb))); if (len(y) < 0.15) y = [0, -1, 0.1]; put("hand" + s, mm(frame(hb, y), HOLD[s]), w); }
  for (const [s, f, q] of [["L", p.fl, p.pl], ["R", p.fr, p.pr]]) { const a = add(T.hips.t, mv(T.hips.r, sub(J["leg" + s], J.hips))), g = p.tip > 0.3 ? 0 : (ground(at[0] + (f[0] * cy + f[2] * sy) * k, at[2] + (-f[0] * sy + f[2] * cy) * k) - at[1]) / k, to = [f[0], f[1] + clamp(g, -12, 12), f[2]], x = s === "L" ? -1 : 1, [w] = limb("leg", s, a, to, [x * 0.45, 0, -1]); put("foot" + s, mm(R3.y(-x * 0.22), R3.x(-q)), w); }
  // Then all of that is stood in the world, tipped on to his back if need be.
  const W = mm(R3.y(yaw), R3.x(p.tip)), o = [at[0], at[1] + p.up, at[2]], M = out ?? new Float32Array(NAMES.length * 16);
  NAMES.forEach((n, i) => { const r = mm(W, T[n].r), t = mv(W, T[n].t), j = mv(r, J[n]); for (let c = 0; c < 3; c++) { M[i * 16 + c * 4] = r[c * 3] * k; M[i * 16 + c * 4 + 1] = r[c * 3 + 1] * k; M[i * 16 + c * 4 + 2] = r[c * 3 + 2] * k; M[i * 16 + c * 4 + 3] = 0; } M[i * 16 + 12] = o[0] + (t[0] - j[0]) * k; M[i * 16 + 13] = o[1] + (t[1] - j[1]) * k; M[i * 16 + 14] = o[2] + (t[2] - j[2]) * k; M[i * 16 + 15] = 1; });
  return M;
}
/** Where a point of him that hangs on one joint has got to. */
const where = (M, n, p) => { const i = B[n] * 16; return [0, 1, 2].map((r) => M[i + r] * p[0] + M[i + 4 + r] * p[1] + M[i + 8 + r] * p[2] + M[i + 12 + r]); };
/** The clay and the joints, for whoever else is to be made of them (folk.js). */
WL.clay = { ell, ball, rod, smin, smax, slope, skinOver, reach, hanging, Limbed, R3, mm, mv, bent, frame, tr, blend };
WL.goblin = { make: WL.mould("goblin", goblin), POSE, blend, pose, where, pace, duty, J, B, count: NAMES.length };
});
