// People: the innkeeper and the warden. Made as the goblin was, out of round
// shapes run together, with the tools at the bottom of goblin.js; what is new is
// a human face, five fingers, and cloth that hangs. Who they are follows
// lib/rpg/cast.ts: he is stout, bald and whiskered, in red with a linen apron and
// a tankard held clear of him; the warden is a green hood and a tall bow.
//
// Load it after people.js, northland.js and goblin.js. A hundred to the height,
// facing -z, with +x to the right hand.
"use strict";
window.WL = window.WL || {};
WL.part(() => {
const G = WL.geo, { clamp, mix, smooth, add, sub, mul, dot, cross, norm, len, dice, noise, fbm, MAT } = G, { ell, ball, rod, smin, smax, skinOver, reach, hanging, Limbed, R3, mm, mv, bent, frame, tr, blend } = WL.clay;
const TAU = Math.PI * 2, EYE = 17, FACE = 18, GOLD = [1, 0.62, 0.2, 1], gilt = [MAT.gold, 0.34, 0, 0];

// ---------------------------------------------------------------- joints
const NAMES = ["hips", "spine", "chest", "neck", "head", "jaw", "lids", "eyeL", "eyeR", "armL", "foreL", "handL", "armR", "foreR", "handR", "legL", "shinL", "footL", "legR", "shinR", "footR"], B = Object.fromEntries(NAMES.map((n, i) => [n, i]));
const LINK = { spine: "hips", chest: "spine", neck: "chest", head: "neck", jaw: "head", lids: "head", eyeL: "head", eyeR: "head" };
const all = (n) => () => [[B[n], 1]], between = (a, b, k) => k <= 0 ? [[B[a], 1]] : k >= 1 ? [[B[b], 1]] : [[B[a], 1 - k], [B[b], k]];
/** Where the joints are, given those of the middle and of the right-hand side; and how to stand them. */
function rig(j) {
  const J = {}; for (const n of ["hips", "spine", "chest", "neck", "head", "jaw", "lids"]) J[n] = j[n];
  for (const n of ["eye", "arm", "fore", "hand", "leg", "shin", "foot"]) { J[n + "R"] = j[n]; J[n + "L"] = [-j[n][0], j[n][1], j[n][2]]; }
  const FD = norm(sub(J.handR, J.foreR)), b0 = [0.05, 0.25, -1], BD = norm(sub(b0, mul(FD, dot(b0, FD)))), IN = cross(BD, FD);
  const LIMB = Object.fromEntries([["arm", "fore", "hand"], ["leg", "shin", "foot"]].flatMap((l) => ["L", "R"].map((s) => { const [a, b, c] = l.map((n) => J[n + s]), d = norm(sub(c, a)), side = norm(sub(sub(b, a), mul(d, dot(sub(b, a), d)))); return [l[0] + s, { l1: len(sub(b, a)), l2: len(sub(c, b)), u: tr(frame(sub(b, a), side)), d: tr(frame(sub(c, b), side)) }]; })));
  const HOLD = { R: tr(frame(BD, FD)), L: tr(frame([-BD[0], BD[1], BD[2]], [-FD[0], FD[1], FD[2]])) };
  /** A shape said in the hand's own terms: along it, towards the thumb, and into the palm. Its points come back with `at`. */
  const k = j.hands ?? 1, [hx, hy, hz] = J.handR, inHand = (g) => (x, y, z) => { const a = Math.abs(x) - hx, b = y - hy, c = z - hz; return g((a * FD[0] + b * FD[1] + c * FD[2]) / k, (a * BD[0] + b * BD[1] + c * BD[2]) / k, (a * IN[0] + b * IN[1] + c * IN[2]) / k) * k; };
  const at = (s, f, b, i) => { const p = add(J.handR, mul(add(mul(FD, f), add(mul(BD, b), mul(IN, i))), k)); return [s * p[0], p[1], p[2]]; };
  // What moves the soft part of somebody.
  const bones = j.bones.concat(...["L", "R"].map((s) => { const q = s === "L" ? -1 : 1, m = (p) => [q * p[0], p[1], p[2]]; return j.limbs.map(([n, a, b, r]) => [n + s, m(a), m(b), r]); }));
  const hang = hanging(bones, B);
  /** The same, but only from the joints named. */
  const only = (re, on = NAMES.map((n) => re.test(n))) => (x, y, z) => { const l = hang(x, y, z).filter((q) => on[q[0]]), s = l.reduce((a, q) => a + q[1], 0); return s ? l.map(([i, w]) => [i, w / s]) : [[B.chest, 1]]; };
  function pose(p, where, yaw, size, ground, M) {
    const T = {}, put = (n, r, t) => { T[n] = { r, t }; }, hang2 = (n, r) => { const o = T[LINK[n]]; put(n, mm(o.r, r), add(o.t, mv(o.r, sub(J[n], J[LINK[n]])))); };
    put("hips", bent(p.tilt), add(J.hips, p.hip)); hang2("spine", bent(p.back)); hang2("chest", bent(p.chest)); hang2("neck", bent(mul(p.head, 0.4))); hang2("head", bent(mul(p.head, 0.6))); hang2("jaw", R3.x(-p.jaw)); hang2("lids", R3.x(-p.shut * 0.95 - Math.max(0, p.gaze[0]) * 0.7)); for (const s of ["L", "R"]) hang2("eye" + s, bent([...p.gaze, 0]));
    const cy = Math.cos(yaw), sy = Math.sin(yaw);
    const limb = (n, s, a, to, pole) => { const L = LIMB[n + s], d = sub(to, a), l = len(d) || 1e-3, D = clamp(l, Math.abs(L.l1 - L.l2) + 0.5, L.l1 + L.l2 - 0.06), e = mul(d, 1 / l), c = clamp((L.l1 * L.l1 + D * D - L.l2 * L.l2) / (2 * L.l1 * D), -1, 1), side = norm(sub(pole, mul(e, dot(pole, e)))), mid = add(a, add(mul(e, L.l1 * c), mul(side, L.l1 * Math.sqrt(1 - c * c)))), end = add(a, mul(e, D)), [q, w] = n === "arm" ? ["arm", "fore"] : ["leg", "shin"]; put(q + s, mm(frame(sub(mid, a), side), L.u), a); put(w + s, mm(frame(sub(end, mid), side), L.d), mid); return [end, norm(sub(end, mid))]; };
    // Each hand: where it is from the shoulder, which way the elbow goes, which way the thumb is, and which way the fingers.
    for (const [s, h, e, b, d] of [["R", p.hr, p.er, p.gr, p.dr], ["L", p.hl, p.el, p.gl, p.dl]]) { const o = T.chest, a = add(o.t, mv(o.r, sub(J["arm" + s], J.chest))), [w, f] = limb("arm", s, a, add(a, h), e), hb = norm(b), way = len(d) > 0.1 ? norm(add(mul(norm(d), Math.min(1, len(d))), mul(f, Math.max(0, 1 - len(d))))) : f; let y = sub(way, mul(hb, dot(way, hb))); if (len(y) < 0.1) y = [0, -1, 0.1]; put("hand" + s, mm(frame(hb, y), HOLD[s]), w); }
    for (const [s, f] of [["L", p.fl], ["R", p.fr]]) { const a = add(T.hips.t, mv(T.hips.r, sub(J["leg" + s], J.hips))), g = (ground(where[0] + (f[0] * cy + f[2] * sy) * size, where[2] + (-f[0] * sy + f[2] * cy) * size) - where[1]) / size, x = s === "L" ? -1 : 1, [w] = limb("leg", s, a, [f[0], f[1] + clamp(g, -9, 9), f[2]], [x * 0.3, 0, -1]); put("foot" + s, mm(R3.y(-x * 0.2), R3.x(-(p["p" + s.toLowerCase()] ?? 0))), w); }
    const W = R3.y(yaw); NAMES.forEach((n, i) => { const r = mm(W, T[n].r), t = mv(W, T[n].t), q = mv(r, J[n]); for (let c = 0; c < 3; c++) { for (let v = 0; v < 3; v++) M[i * 16 + c * 4 + v] = r[c * 3 + v] * size; M[i * 16 + c * 4 + 3] = 0; M[i * 16 + 12 + c] = where[c] + (t[c] - q[c]) * size; } M[i * 16 + 15] = 1; });
    return M;
  }
  return { J, inHand, at, hang, only, pose };
}

// -------------------------------------------------------------------- hands
const PALM = (f, b, i) => smin(rod(f, b, i, -1.8, 0, 0, 1.2, 0, 0, 1.7, 1.7), ell(f, b, i, 3.3, 0, 0, 3, 2.35, 1.2), 1.3), chain = (f, b, i, l, k) => { let d = 9; for (let n = 0; n < l.length - 1; n++) { const p = l[n], q = l[n + 1]; d = smin(d, rod(f, b, i, p[0], p[1], p[2], q[0], q[1], q[2], p[3], q[3]), 0.25); } return d; };
/** Shut on something the thickness of a handle, and open with the fingers a little curled. */
const hand = (fingers, thumb) => (f, b, i) => { let d = PALM(f, b, i); for (let n = 0; n < 4; n++) d = smin(d, chain(f, b, i, fingers[n]), 0.35); return smin(d, chain(f, b, i, thumb), 0.5); };
const FIST = hand([-1.68, -0.56, 0.56, 1.68].map((o) => [[5, o, 0, 0.7], [7.1, o, 0.9, 0.66], [6.9, o, 2.8, 0.6], [5, o * 0.95, 3.1, 0.5]]), [[1.8, 1.9, 0.6, 0.85], [4, 2.9, 2, 0.74], [6.2, 2.2, 3.7, 0.54]]);
const OPEN = hand([[-1.7, 0.78], [-0.58, 0.95], [0.58, 1], [1.7, 0.92]].map(([o, l]) => [[5, o, 0, 0.68], [5 + 2.4 * l, o * 1.12, 0.35, 0.6], [5 + 4.1 * l, o * 1.17, 1.1, 0.53], [5 + 5.2 * l, o * 1.18, 2, 0.42]]), [[1.6, 1.8, 0.5, 0.85], [3.8, 3.5, 1.2, 0.7], [6, 4, 2, 0.5]]);

// ------------------------------------------------------------------- painting
/** How shut in a place is: 1 out in the open. */
const shut = (f, p, n, step = 1.1) => { let a = 1; for (let i = 1; i <= 4; i++) { const d = i * step; a -= Math.max(0, d - f(p[0] + n[0] * d, p[1] + n[1] * d, p[2] + n[2] * d)) / step * 0.46 / i; } return clamp(a, 0.14, 1); };
const q3 = (c, k, a = 1) => [c[0] * k, c[1] * k, c[2] * k, a], mix3 = (a, b, k) => [mix(a[0], b[0], k), mix(a[1], b[1], k), mix(a[2], b[2], k)];
/** Cloth, dyed `c`: which way the weave goes is by where it is. */
const cloth = (c, f, k = 0.2) => (p, n) => { const s = 0.86 + 0.5 * fbm(p[0] * 0.14, p[1] * 0.1, p[2] * 0.14 + 3, 3); return { c: q3(c, s, shut(f, p, n)), m: [MAT.cloth, 0.88, 1], u: Math.abs(n[0]) > 0.7 ? [p[2] * k, p[1] * k] : [p[0] * k, p[1] * k] }; };
const hide = (c, f) => (p, n) => ({ c: q3(c, 0.8 + 0.6 * fbm(p[0] * 0.2, p[1] * 0.2, p[2] * 0.2 + 7, 3), shut(f, p, n)), m: [MAT.leather, 0.5, 0], u: [p[0] * 0.2, p[1] * 0.2] });

// --------------------------------------------------------------------- a face
// Said with the line of the eyes at nothing and fourteen from chin to crown, so
// that the same words do for a broad face and a narrow one.
const EX = 1.95, EZ = -4.15, ER = 0.98;
const almond = (o, X, y) => { const u = X - EX, v = y - o.slant * u, a = o.eye, lens = (b, s) => { const R = (a * a + b * b) / (2 * b); return Math.hypot(u, s * v + R - b) - R; }; return Math.max(lens(o.open * 0.9, 1), lens(o.open * 0.86, -1)); };
/** A soft swelling, 1 in the middle of it, and one that runs from one place to another. */
const swell = (x, y, cx, cy, rx, ry) => { const a = (x - cx) / rx, b = (y - cy) / ry, q = a * a + b * b; return q > 6 ? 0 : Math.exp(-q); };
const line = (x, y, ax, ay, bx, by, r) => { const dx = bx - ax, dy = by - ay, t = clamp(((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy)), a = x - ax - dx * t, b = y - ay - dy * t, q = (a * a + b * b) / (r * r); return q > 6 ? 0 : Math.exp(-q) * Math.sin(Math.PI * (0.12 + 0.76 * t)); };
/** Where the lips meet, and the colour of them: how far inside the edge of them a place is. */
const lipAt = (o, x) => -4.3 + Math.min(x * x, 3.4) * o.smile, lipsAt = (o, x, y) => { const X = Math.abs(x) / 1.62, v = y - lipAt(o, x), k = Math.max(0, 1 - X * X), top = (0.34 + 0.2 * o.lip) * k ** 0.7 * (1 + 0.22 * Math.exp(-((Math.abs(x) - 0.42) ** 2) * 9) - 0.16 * Math.exp(-x * x * 16)), low = (0.4 + 0.3 * o.lip) * k ** 0.6; return v > 0 ? top - v : low + v; };
const skull = (o) => {
  const w = o.wide, k = o.nose, j = o.jaw, F = o.fat, young = o.young ? 1 : 0, fold = o.fold ?? (young ? 0.1 : 0.5 + 0.3 * F), bone = o.bone ?? (young ? 0.35 : 0.6);
  return (x, y, z) => {
    const X = Math.abs(x); let d = ell(x, y, z, 0, 2.1, 1.3, 5.15 * w, 5.1, 6.4);
    if (d > 9) return d;
    // The middle of the face, the jaw from under the ear round to the chin, and what fills it in between.
    d = smin(d, ell(x, y, z, 0, -1.7, -1.4, 3.85 * w, 4.6, 4.05), 1.8);
    d = smin(d, rod(X, y, z, 2.95 * j * w, -3.7, 0.1, 0.75 * o.chin, -6.05 + 0.3 * F, -3.95, 1.05 + 0.2 * F, 0.95), 2.2);
    d = smin(d, ell(x, y, z, 0, -4.9, -1.9, 2.7 * j, 1.8, 3), 1.4); d = smin(d, ell(x, y, z, 0, -5.98 + 0.25 * F, -4.48, 0.95 * o.chin, 0.66 + 0.26 * o.chin, 0.95), 1.1);
    if (F > 0.3) d = smin(d, ell(x, y, z, 0, -5.95, -1.7, 3, 1.2 * F ** 0.5, 2.4), 1.4);
    // Cheekbones, back to the ear; the brow; and the hollow that the eye is in, with its lids over it.
    d = smin(d, rod(X, y, z, 2.35, -1.45, -4.05, 4.2 * w, -0.9, -1.4, 0.8 + 0.12 * F, 0.68), 1.5);
    d = smin(d, rod(X, y, z, 0.75, 1.05, -4.95, 3.35, 1.15 + 0.4 * o.arch, -3.85, 0.42 + 0.16 * bone, 0.42), 0.9);
    d = smax(d, -ell(X, y, z, EX - 0.05, 0.05, -6.25, 1.7, 0.98, 1.42), 0.75); d = smin(d, ball(X, y, z, EX, 0, EZ, ER + 0.13), 0.32);
    // Nose: the bridge, the tip, the wings and what is under them.
    let n = rod(x, y, z, 0, 0.45, -4.85, 0, -1.85, -6 - 0.38 * k, 0.4, 0.36 + 0.14 * k); n = smin(n, ball(x, y, z, 0, -2.3, -6.15 - 0.4 * k, 0.44 + 0.17 * k), 0.45); n = smin(n, ell(X, y, z, 0.56 + 0.24 * k, -2.55, -5.72 - 0.12 * k, 0.3 + 0.14 * k, 0.38 + 0.1 * k, 0.58), 0.3); n = smax(n, -ell(X, y, z, 0.36 + 0.16 * k, -3.04, -6 - 0.18 * k, 0.17 + 0.05 * k, 0.2, 0.36), 0.12); d = smin(d, n, 0.75);
    // The mouth, over the teeth.
    d = smin(d, ell(x, y, z, 0, -4.25, -4.2, 2.35, 1.75, 1.2), 1.1);
    const L = lipAt(o, x), v = y - L, full = 0.5 + 0.5 * o.lip; d = smin(d, ell(x, v + 0.09 * Math.exp(-x * x * 12), z, 0, 0.27, -5.03, 1.66, 0.29 + 0.13 * full, 0.68), 0.26); d = smin(d, ell(x, v, z, 0, -0.38, -4.99, 1.36, 0.33 + 0.17 * full, 0.72), 0.26);
    d = smin(d, rod(x, y, z, 0, -4, 1.2, 0, -13, 2, 2.6 * o.neck, 3.1 * o.neck), 1.2);
    if (o.ears) { const e = smax(ell(X, y, z, 5 * w, -0.5, 0.9, 0.5, 1.75, 1.05), -ell(X, y, z, 5.6 * w, -0.35, 0.75, 0.42, 1.2, 0.62), 0.2); d = smin(d, smin(e, ell(X, y, z, 5.05 * w, -1.75, 0.55, 0.34, 0.6, 0.45), 0.2), 0.25); }
    // What is soft over all that, pushed out and drawn in.
    if (z < -0.5 && Math.abs(d) < 1.6) {
      const s = smooth(-0.5, -2.2, z); let h = 0;
      h += (0.16 + 0.42 * F + 0.26 * young) * swell(X, y, 2.6, -2.5, 1.5, 1.4) + 0.2 * F * swell(X, y, 2.5, -4.6, 1.5, 1.2);
      h -= 0.2 * bone * (1 - F * 0.8) * swell(X, y, 3.2, -3.4, 0.9, 1.2) + 0.22 * swell(X, y, 4.4 * w, 1.3, 1, 1.4);
      h -= 0.13 * fold * line(X, y, 1.45, -2.75, 2.3, -4.4, 0.36); h += 0.12 * fold * line(X, y, 1.9, -2.5, 2.75, -4.1, 0.6);
      h -= 0.13 * fold * line(X, y, 1.05, -0.8, 2.3, -1.5, 0.3); h -= 0.07 * swell(x, y, 0, -3.5, 0.24, 0.42);
      h -= 0.15 * swell(x, y, 0, -5.28, 1.25, 0.26); h -= 0.1 * swell(X, y, 1.86, lipAt(o, 1.8), 0.3, 0.3) + 0.13 * swell(X, y, 0, lipAt(o, x), 2, 0.17); h -= (o.cleft ?? 0) * swell(x, y, 0, -6.1, 0.2, 0.5);
      d -= h * s;
    }
    return smax(d, -Math.max(almond(o, X, y), z - EZ), 0.05);
  };
};
/** The skin of a face cut along the line of the lips, so that they come apart there and nowhere else. */
const CORNER = 1.52, parted = (o, sk) => {
  const { P, N, I } = sk, v = P.map((p) => (p[2] < -3 && Math.abs(p[0]) < CORNER + 0.7 ? p[1] - lipAt(o, p[0]) : 9)), out = [], made = new Map();
  for (let i = 0; i < P.length; i++) if (Math.abs(v[i]) < 0.012) { v[i] = v[i] < 0 ? -0.012 : 0.012; P[i] = [P[i][0], lipAt(o, P[i][0]) + v[i], P[i][2]]; }
  const at = (a, b) => { const k = a < b ? a + "," + b : b + "," + a; if (!made.has(k)) { const t = v[a] / (v[a] - v[b]), p = P[a].map((c, q) => mix(c, P[b][q], t)), n = norm(N[a].map((c, q) => mix(c, N[b][q], t))); p[1] = lipAt(o, p[0]); const two = Math.abs(p[0]) < CORNER, i = P.length; P.push([p[0], p[1] + 0.004, p[2]]); N.push(n); if (two) { P.push([p[0], p[1] - 0.004, p[2]]); N.push(n); } made.set(k, [i, two ? i + 1 : i]); } return made.get(k); };
  for (let i = 0; i < I.length; i += 3) { const t = [I[i], I[i + 1], I[i + 2]], up = t.filter((q) => v[q] > 0).length; if (up === 0 || up === 3 || t.some((q) => v[q] === 9)) { out.push(...t); continue; } const lone = t.findIndex((q) => (up === 1) === v[q] > 0), a = t[lone], b = t[(lone + 1) % 3], c = t[(lone + 2) % 3], q = up === 1 ? 0 : 1, ab = at(a, b), ac = at(a, c); out.push(a, ab[q], ac[q], ab[1 - q], b, c, ab[1 - q], c, ac[1 - q]); }
  sk.I = out; return sk;
};
/** How much of a place in the face goes with the jaw: all of the lower lip, none of the upper, and the cheeks between the two of them. */
const jawAt = (o, p) => { const v = p[1] - lipAt(o, p[0]), c = 0.5 * smooth(0.5, 1, Math.abs(p[0]) / CORNER); return (v > 0 ? c * smooth(1.5, 0, v) : 1 - c * smooth(-1.5, 0, v)) * smooth(1.6, -1.6, p[2]) * smooth(-10, -7, p[1]); };
/** A head with its eyes in it, put on `m` with the line of the eyes at `at` and `s` times the size. */
function face(m, o, at, s, fine) {
  const f = skull(o), W = (p) => add(at, mul(p, s)), q = (n) => Math.max(3, Math.round(n / fine)), put = (g, h) => { const n = new G.Mesh(); Object.assign(n, g); n.p = []; for (let i = 0; i < g.p.length; i += 3) n.p.push(...W(g.p.slice(i, i + 3))); m.hung(n, h); };
  const front = (x, y) => [x, y, -20 + reach(f, [x, y, -20], [0, 0, 1], 40)], z0 = (p) => smooth(0.5, -1.5, p[2]), c = 0.17 * fine, sk = skinOver(f, [-6.8 * o.wide, -11, -9], [6.8 * o.wide, 8, 9], c), pts = parted(o, sk).P, near = (x, y, z, r0, r1) => (p) => smooth(r1, r0, Math.hypot(Math.abs(p[0]) - x, p[1] - y, p[2] - z));
  const cheek = near(2.7, -2, -4.7, 0.3, 2.6), tip = near(0, -2.4, -6.8, 0.3, 1.5), rim = near(5.4 * o.wide, -0.5, 0.6, 0.8, 2), socket = (p) => swell(Math.abs(p[0]), p[1], EX, 0.35, 1.25, 0.75) * smooth(-3, -4.2, p[2]), under = (p) => swell(Math.abs(p[0]), p[1], EX - 0.25, -0.85, 1, 0.3) * smooth(-3, -4.2, p[2]);
  // Blood nearer the skin on the cheeks, the nose and the ears; paler and yellower over the brow; and the shadow of a beard on whoever has one.
  const red = [1.12, 0.66, 0.6], paint = sk.P.map((p, i) => { const n = sk.N[i], f0 = z0(p), mouth = smooth(-0.07, 0.1, lipsAt(o, p[0], p[1])) * smooth(-4.4, -4.9, p[2]), mulC = (c, t, k) => c.map((v, q) => v * mix(1, t[q], clamp(k))); let c = o.skin;
    c = mulC(c, [1.03, 1.03, 0.94], smooth(1.4, 3.4, p[1])); c = mulC(c, red, (cheek(p) * 1.05 + tip(p) * 0.85 + rim(p) * 0.8) * o.blush); c = mulC(c, [0.86, 0.68, 0.66], socket(p) * 0.75); c = mulC(c, [0.88, 0.76, 0.8], under(p) * (o.tired ?? 0.6)); if (o.shade) c = mulC(c, [0.72, 0.76, 0.82], o.shade * f0 * smooth(-2.9, -3.9, p[1] + Math.abs(p[0]) * 0.12) * (1 - mouth)); c = mix3(c, mix3(o.lips, o.skin, 0.15), mouth * 0.95);
    // Where the lids meet the eye.
    if (almond(o, Math.abs(p[0]), p[1]) < 0.07 && p[2] < EZ - 0.4) c = mul(o.skin, 0.5).map((v, q) => v * [1.1, 0.6, 0.55][q]);
    const k = 0.965 + 0.09 * fbm(p[0] * 0.5, p[1] * 0.5, p[2] * 0.5, 3), v = p[1] - lipAt(o, p[0]); return { c: q3(c, k, mix(shut(f, p, n, 0.45), 1, 0.3)), m: [FACE, mix(0.58, 0.44, Math.max(tip(p) * 0.8, mouth, smooth(3, 6, p[1]) * 0.5)), 1], u: [p[0], Math.abs(v) < 1 ? v - 4.3 : p[1]] }; });
  sk.P = pts.map(W); let i = 0; m.skin(sk, () => paint[i++], (x, y, z) => { const p = mul(sub([x, y, z], at), 1 / s), k = jawAt(o, p); return k > 0.01 ? [[B.jaw, k], [B.head, 1 - k]] : between("head", "neck", smooth(-6, -9, p[1])); });
  // What is behind the lips: dark, and a row of teeth above and below, a little way in.
  { const lipZ = (x) => front(x, lipAt(o, x) + 0.02)[2], bag = new G.Mesh(), up = new G.Mesh(), low = new G.Mesh(), X = CORNER * 0.97, zs = Array.from({ length: 17 }, (_, k) => lipZ((k / 8 - 1) * X)), zAt = (x) => { const t = clamp((x / X + 1) * 8, 0, 15.999), k = Math.floor(t); return mix(zs[k], zs[k + 1], t - k); };
    bag.grid(q(8), q(24), (u, v) => { const a = v * TAU, r = Math.sin(u * Math.PI / 2), x = Math.cos(a) * r * X; return [x, lipAt(o, x) + Math.sin(a) * r * 0.42, mix(-3.6, zAt(x) + 0.14, u ** 2)]; }, { wrap: true, pole: () => [0, 0, -1], col: (u) => q3([0.3, 0.05, 0.04], mix(0.3, 1, u ** 2)), mat: [MAT.plain, 0.6, 0, 0] }); outward(bag, [0, -4.3, 4]); put(bag, (x, y, z) => { const p = mul(sub([x, y, z], at), 1 / s), k = p[1] > lipAt(o, p[0]) ? 0 : 1; return k ? all("jaw")() : all("head")(); });
    const teeth = (g, y0, y1, w) => g.grid(q(3), q(26), (u, v) => { const x = (v * 2 - 1) * w, gap = Math.abs(Math.sin(v * Math.PI * 8)); return [x, lipAt(o, 0) + mix(y0, y1, u), zAt(x) + 0.3 + 0.12 * x * x - 0.03 * gap]; }, { col: (u, v) => q3([0.62, 0.55, 0.42], 0.55 + 0.45 * Math.abs(Math.sin(v * Math.PI * 8)) ** 0.4), mat: [MAT.plain, 0.3, 0, 0] });
    teeth(up, 0.36, -0.17, 1.12); teeth(low, -0.5, -0.16, 0.95); outward(up, [0, -4.3, 4]); outward(low, [0, -4.3, 4]); put(up, all("head")); put(low, all("jaw")); }
  for (const e of [-1, 1]) {
    const o3 = [e * EX, 0, EZ], g = new G.Mesh(); g.grid(q(14), q(22), (u, v) => { const a = u * 1.7, b = v * TAU; return add(o3, [Math.sin(a) * Math.cos(b) * ER, Math.sin(a) * Math.sin(b) * ER, -Math.cos(a) * ER]); }, { wrap: true, uv: (u, v) => [Math.sin(u * 1.7) * Math.cos(v * TAU), Math.sin(u * 1.7) * Math.sin(v * TAU)], pole: () => [0, 0, -1], col: [...o.iris, 1], mat: [EYE, 0.1, 0, 0] }); outward(g, o3); put(g, all(e < 0 ? "eyeL" : "eyeR"));
    // The lid that comes down, and the lashes along the edge of it.
    const l = new G.Mesh(), on = (a, el, r) => add(o3, [Math.sin(a) * Math.cos(el) * r, Math.sin(el) * r, -Math.cos(a) * Math.cos(el) * r]), low = (a) => 0.3 + (o.open - 0.42) * 0.8 - 0.2 * a * a + o.slant * e * a * 0.7; l.grid(q(6), q(16), (u, v) => { const a = (v - 0.5) * 2.7; return on(a, mix(low(a), 1.75, u), ER + 0.045); }, { col: [o.skin[0] * 0.78, o.skin[1] * 0.6, o.skin[2] * 0.55, 0.8], mat: [FACE, 0.45, 0, 0] }); outward(l, o3);
    l.tube(Array.from({ length: 9 }, (_, k) => { const a = (k / 8 - 0.5) * 2.5; return on(a, low(a) - 0.02, ER + 0.08); }), (u) => (0.06 + 0.055 * o.lash) * Math.sin(clamp(u * 0.94 + 0.03) * Math.PI) ** 0.5, { sides: 6, seg: q(16), col: [0.035, 0.02, 0.015, 0.9], mat: [MAT.plain, 0.6, 0, 0] }); put(l, all("lids"));
  }
  return { f, W, q, put, front, s };
}
/** Turn a sheet right side out, seen from outside of `c`. */
function outward(g, c) { let s = 0; for (let i = 0; i < g.p.length; i += 3) s += (g.p[i] - c[0]) * g.n[i] + (g.p[i + 1] - c[1]) * g.n[i + 1] + (g.p[i + 2] - c[2]) * g.n[i + 2]; if (s < 0) { g.n = g.n.map((v) => -v); for (let i = 0; i < g.i.length; i += 3) [g.i[i + 1], g.i[i + 2]] = [g.i[i + 2], g.i[i + 1]]; } return g; }
/** One lock of hair along a path, thin at the end. */
const lock = (g, path, w, c, i, seg = 7, stir = 0) => g.tube(path, (u) => w * (1 - Math.pow(u, 2.4)) * (0.75 + 0.5 * Math.sin(Math.min(1, u * 2.4 + 0.25) * 1.57)) * 0.8 + 0.025, { sides: 5, seg, uv: (u, v) => [v * 2 + i, u * 5], col: (u) => [...c, mix(0.5, 1, smooth(0, 0.45, u))], mat: (u) => [MAT.hair, 0.5, 0, u * u * stir] });
const browAt = (o, t) => [mix(0.72, 3.65, t), 1.28 + o.arch * Math.sin(t * 2.3) * 0.9 + 0.35 * Math.sin(t * 2.6) - t * t * 0.5];
const brows = (h, o, n, l, w, col, r) => { for (const e of [-1, 1]) { const g = new G.Mesh(), wide = (t) => (0.1 + 1.15 * w) * Math.sin(Math.PI * clamp(0.18 + 0.82 * t)) ** 0.8 * (1 - 0.45 * t), on = (x, y, k) => { const p = h.front(e * x, y); return [p[0] + e * 0.02 * x, p[1], p[2] - k]; };
  // The mass of it close to the skin, and then the hairs, that lie along it and up at the inner end.
  const under = new G.Mesh(); under.grid(h.q(5), h.q(18), (u, v) => { const [x, y] = browAt(o, v), q = (u - 0.5) * 2; return on(x, y + q * wide(v), 0.02 + 0.07 * (1 - q * q)); }, { uv: (u, v) => [u * 1.4, v * 4], col: q3(col, 0.85), mat: [MAT.hair, 0.6, 0, 0] }); outward(under, [0, 0, 0]); h.put(under, all("head"));
  for (let i = 0; i < n * 1.7; i++) { const t = ((i + r()) / (n * 1.7)) ** 1.05, [x, y] = browAt(o, t), q = (r() - 0.5) * 2, a = mix(0.8, -0.38, smooth(0, 0.5, t)) - q * 0.25 + (r() - 0.5) * 0.25, k = l * (0.62 + r() * 0.3) * (1 - 0.25 * t) * mix(0.55, 1, smooth(0, 0.4, t)), y1 = y + q * wide(t) * 0.85, end = [x + Math.cos(a) * k, y1 + Math.sin(a) * k]; lock(g, [on(x, y1, 0.03), on(mix(x, end[0], 0.5), mix(y1, end[1], 0.5), 0.11), on(end[0], end[1], 0.07)], w * 0.42 * (1 - 0.3 * t), q3(col, 0.8 + r() * 0.45).slice(0, 3), i, 4); } h.put(g, all("head")); } };

// ------------------------------------------------------------ the innkeeper
const HOST = { wide: 1.12, jaw: 1.12, chin: 1.25, fat: 1, nose: 1, arch: 0.15, slant: -0.04, eye: 0.92, open: 0.36, lip: 0.3, neck: 1.35, ears: true, blush: 0.75, lash: 0, smile: 0.04, iris: [0.06, 0.12, 0.2], skin: [0.6, 0.34, 0.23], lips: [0.42, 0.16, 0.12] };
const WHISKER = [0.2, 0.105, 0.05], FROST = [0.5, 0.46, 0.42];
function hostHead(m, at, s, fine) {
  const r = dice(31), h = face(m, HOST, at, s, fine), g = new G.Mesh(), hair = (t) => q3(mix3(WHISKER, FROST, clamp(t)), 0.7 + r() * 0.55).slice(0, 3), n = (k) => Math.round(k / fine);
  // The beard: a mass of it first, and then locks laid all the way down that.
  const mass = (x, y, z) => { const X = Math.abs(x); let d = smin(ell(x, y, z, 0, -5.9, -2.7, 4.9, 3.2, 3.7), ell(x, y, z, 0, -8.6, -3.9, 3.5, 3.9, 2.6), 2.4); d = smin(d, rod(X, y, z, 5.5, -0.4, -0.6, 4.6, -4.4, -1.7, 0.45, 1.3), 1.2); return smax(d, -ell(x, y, z, 0, -4.3, -7, 1.5, 0.5, 2.4), 0.3); };
  const sk = skinOver(mass, [-7.5, -14, -9], [7.5, 1.5, 3], 0.42 * fine), P = sk.P; sk.P = P.map(h.W); let j = 0; m.skin(sk, () => { const p = P[j], v = sk.N[j++]; return { c: q3(mix3(WHISKER, FROST, smooth(-7, -12, p[1]) * 0.5), 0.55, shut(mass, p, v, 0.5) * 0.7), m: [MAT.hair, 0.6, 0], u: [Math.atan2(p[0], -p[2]) * 7, p[1] * 0.6] }; }, (x, y, z) => { const p = mul(sub([x, y, z], at), 1 / s); return between("head", "jaw", smooth(-3.6, -5.4, p[1]) * smooth(0.5, -2.5, p[2]) * 0.85); });
  const over = (a, y, off) => { const d = [Math.sin(a), 0, -Math.cos(a)], c = [0, y, -2.4 - smooth(-6, -11, y) * 1.4], k = reach((x, y, z) => Math.min(mass(x, y, z), h.f(x, y, z)), c, d, 9); return add(c, mul(d, k + off)); };
  for (let i = 0; i < n(330); i++) { const a = (r() - 0.5) * 3.5, e = Math.abs(a) / 1.75, top = mix(-4.9, -0.9, Math.pow(e, 1.5)) - r() * 5.2, l = 2.6 + r() * 2.2, path = []; for (let k = 0; k <= 5; k++) { const t = k / 5, y = Math.max(top - l * t, -12.2 + e * 5), b = a * (1 - 0.22 * t) + Math.sin(t * 5 + i) * 0.05; path.push(add(over(b, y, 0.02 + 0.34 * Math.sin(t * 2.4) + r() * 0.08), [0, top - l * t - y, 0])); } lock(g, path, 0.36, hair((-top - 6) * 0.1 + r() * 0.3), i, 7); }
  h.put(g, (x, y, z) => { const p = mul(sub([x, y, z], at), 1 / s); return between("head", "jaw", smooth(-3.6, -5.4, p[1]) * smooth(0.5, -2.5, p[2]) * 0.85); });
  // Moustache: two wings of it, turned up at the ends.
  const t2 = new G.Mesh(); for (const e of [-1, 1]) for (let i = 0; i < n(46); i++) { const u = r(), y = -3.25 - u * 0.75, x0 = 0.15 + r() * 0.5, p = h.front(e * x0, y), l = 3.4 + r() * 1.3; lock(t2, [add(p, [0, 0, 0.05]), add(p, [e * l * 0.3, 0.05 - u * 0.25, -0.62 + u * 0.1]), add(p, [e * l * 0.62, -0.75 - u * 0.4, -0.1 + l * 0.05]), add(p, [e * l * 0.86, -1.05 - u * 0.35, 0.75]), add(p, [e * l * 1.02, -0.35 - u * 0.3, 1.25])], 0.36, hair(r() * 0.35), i, 10); } h.put(t2, all("head"));
  brows(h, HOST, n(34), 1.15, 0.2, mix3(WHISKER, FROST, 0.35), r);
  // What hair he has left goes round the back from ear to ear.
  const back = new G.Mesh(); for (let i = 0; i < n(230); i++) { const a = mix(-1.95, 1.95, r()), y0 = mix(1.7, -4, r()) + Math.cos(a) * 0.7, l = 1.8 + r() * 1.4, path = []; for (let k = 0; k <= 4; k++) { const t = k / 4, y = y0 - l * t, d = [Math.sin(a), 0, Math.cos(a)], c = [0, y, 0.8]; path.push(add(c, mul(d, reach(h.f, c, d, 12) + 0.05 + 0.3 * Math.sin(t * 2.7)))); } if (Math.abs(path[0][0]) > 4.7 && path[0][2] < 2.4 && y0 < 1.4) continue; lock(back, path, 0.34, hair(0.15 + r() * 0.5), i, 6); } h.put(back, all("head"));
  return h;
}

// --------------------------------------------------------------- the warden
const ELF = { wide: 0.93, jaw: 0.82, chin: 0.8, fat: 0, nose: 0.3, arch: 0.5, slant: 0.2, eye: 1.06, open: 0.5, lip: 0.9, neck: 0.92, ears: false, blush: 0.55, lash: 1, young: true, smile: 0.085, iris: [0.07, 0.2, 0.06], skin: [0.68, 0.34, 0.21], lips: [0.5, 0.13, 0.1] };
const COPPER = [0.42, 0.115, 0.025];
/** An ear of theirs: long, and well out from the head. `e` is the side it is on. */
const pointed = (q, e, skin) => { const g = new G.Mesh(), dir = norm([e * 0.86, 0.42, 0.3]), up = norm(sub([0, 1, 0], mul(dir, dir[1]))), nor = mul(cross(dir, up), e), root = [e * 4.3, -0.6, 0.4]; g.grid(q(26), q(20), (u, v) => { const a = v * TAU, w = 1.75 * Math.pow(u + 0.05, 0.3) * Math.pow(1 - u, 0.8) + 0.03, c = Math.cos(a) * w, th = Math.sin(a) * mix(0.42, 0.12, u); return add(root, add(mul(dir, u * 9.4), add(mul(up, c + Math.sin(u * 2.6) * 0.7), mul(nor, th + c * c * 0.3)))); }, { wrap: true, flip: e > 0, pole: () => dir, col: (u, v) => { const inner = smooth(-0.1, 0.5, Math.sin(v * TAU)); return [...mix3(skin, [0.66, 0.24, 0.17], 0.3 + 0.35 * u + inner * 0.2), mix(0.55, 1, smooth(0, 0.25, u)) * mix(1, 0.72, inner)]; }, mat: [FACE, 0.5, 0, 0] }); return g; };
function elfHead(m, at, s, fine, ears = true) {
  const r = dice(12), h = face(m, ELF, at, s, fine), n = (k) => Math.round(k / fine);
  brows(h, ELF, n(34), 0.5, 0.06, q3(COPPER, 0.42), r);
  // Ears: long, and well out from the head, so that they come through the hood.
  if (ears) for (const e of [-1, 1]) h.put(pointed(h.q, e, ELF.skin), all("head"));
  // Hair, parted in the middle, down both sides of the face and over the chest.
  const g = new G.Mesh(), cap = (u, v) => { const x = (v - 0.5) * 6.4, y = mix(5.5 - Math.abs(x) * 0.42, 7.1, u), p = h.front(x * (1 - 0.35 * u), Math.min(y, 6.9)); return [p[0], p[1] + 0.12, Math.min(p[2] - 0.1, -1.5)]; }; g.grid(h.q(8), h.q(28), cap, { col: q3(COPPER, 0.5, 0.8), mat: [MAT.hair ?? MAT.plain, 0.6, 0, 0] }); outward(g, [0, 0, 0]); for (const e of [-1, 1]) for (let i = 0; i < n(230); i++) { const u = r(), w = r(), deep = r(), x0 = mix(0.04, 4.3, Math.pow(u, 0.85)), y0 = mix(4.9 + deep * 1.7, 1.2 + deep, Math.pow(u, 1.6)) + (r() - 0.5) * 0.3, p = h.front(e * Math.min(x0, 4.1), y0), end = -11 - r() * 7, out = 0.25 + w * 0.8; const path = [add(p, [0, 0, 0.35 + u * 0.8]), add(p, [e * (1.4 * (1 - u) + 0.2), -1 - u * 0.4, -0.12 + u * 0.4]), [e * (4.55 + out * 0.5), 1.9 + (r() - 0.5), -3.7 + w * 1.7], [e * (4.6 + out * 0.6), -1.2 + (r() - 0.5), -3.5 + w * 1.6], [e * (4.6 + out), -5, -4.6 + w * 1.4], [e * (4.3 + out * 1.4), -8.8, -7.6 - w * 0.7], [e * (4.6 + out * 1.9 + Math.sin(i) * 0.4), -13, -9.1 - w * 0.6], [e * (4.4 + out * 1.7 + Math.sin(i * 1.7) * 0.8), end - 2.5, -10.9 - w * 0.6]]; lock(g, path, 0.42, q3(COPPER, 0.62 + r() * 0.75).slice(0, 3), i, 14, 0.5); }
  h.put(g, (x, y, z) => { const p = mul(sub([x, y, z], at), 1 / s); return between("head", "chest", smooth(-4, -9, p[1])); });
  return h;
}

// ------------------------------------------------------- what they have in common
const HEM = (u) => u > 0.955, legsOf = (x, k) => { const s = smooth(-4, 4, x); return [[B.hips, 1 - k], [B.legL, k * (1 - s)], [B.legR, k * s]]; };
/** A band round somebody at a height, by the shape of them. */
const about = (f, y, a, off, c = [0, 0]) => { const d = [Math.sin(a), 0, -Math.cos(a)], k = reach(f, [c[0], y, c[1]], d, 30) + off; return [c[0] + d[0] * k, y, c[1] + d[2] * k]; };
const ringOf = (c, ax, rx, ry, n = 25) => { const s = norm(cross(ax, Math.abs(ax[1]) > 0.8 ? [1, 0, 0] : [0, 1, 0])), t = cross(ax, s); return Array.from({ length: n }, (_, i) => { const a = i / (n - 1) * TAU; return add(c, add(mul(s, Math.cos(a) * rx), mul(t, Math.sin(a) * ry))); }); };

// ------------------------------------------------------------- the innkeeper, whole
const HS = 1.15, HA = [0, 91, -1.8], hostAt = (p) => add(HA, mul(p, HS));
const INN = { hands: 1.08, hips: [0, 47, 0], spine: [0, 54, 0], chest: [0, 66, 0.5], neck: [0, 80, 0.6], head: [0, 85, 0], jaw: hostAt([0, -2.5, 0.5]), lids: hostAt([0, 0, EZ]), eye: hostAt([EX, 0, EZ]), arm: [12.5, 75.5, 0.8], fore: [17.3, 60.5, 2], hand: [19.3, 46.8, -1], leg: [6.3, 47, 0], shin: [7.2, 26.5, -1], foot: [7.7, 5.5, 1.2],
  bones: [["hips", [-4, 46, 0], [4, 46, 0], 11], ["spine", [0, 54, -1], [0, 60, -1], 12], ["chest", [0, 67, 0], [0, 76, 0], 11], ["neck", [0, 80, 1], [0, 84, 1], 5], ["head", [0, 90, 0], [0, 95, 0], 7]],
  limbs: [["arm", [13.6, 73.5, 0.9], [17.3, 60.5, 2], 5], ["fore", [17.3, 60.5, 2], [19.3, 46.8, -1], 3.6], ["hand", [19.3, 46.8, -1], [20.4, 38, -2.6], 3], ["leg", [6.6, 43, 0], [7.2, 26.5, -1], 6], ["shin", [7.2, 26.5, -1], [7.7, 5.5, 1.2], 4.5], ["foot", [7.7, 5.5, 1.2], [8.6, 2, -6], 4]] }, R1 = rig(INN);
// He has a real head (visage.js), of the ordinary size for a man of his height, and his joints are where that has them.
const fitted = (body, real) => rig({ ...body, ...Object.fromEntries(["eye", "jaw"].flatMap((n) => { const p = WL.heads?.[real.name]?.[n]; return p ? [[n, add(real.at, mul(p, real.k))]] : []; })) });
const REAL = { name: "Male_Adult_14", at: [0, 91.6, -6.6], k: 0.69 }, RI = fitted(INN, REAL);
const BELLY = (x, y, z) => { const X = Math.abs(x); let d = smin(ell(x, y, z, 0, 68, 0.8, 12.8, 11.5, 9.6), ell(x, y, z, 0, 57.5, -3, 14.6, 12.5, 12.8), 5); d = smin(d, ell(x, y, z, 0, 47, 0.8, 12.6, 8, 10.2), 4); d = smin(d, rod(X, y, z, 3.5, 78, 1, 12, 75.6, 0.8, 4.2, 5), 3); return smin(d, rod(x, y, z, 0, 76, 1, 0, 86, -0.4, 5.2, 4.8), 3); };
function innkeeper(fine, headless = false) {   // the others who are made out of him (shades.js) have the old head still
  const m = new Limbed(), r = dice(5), q = (n) => Math.max(3, Math.round(n / fine)), RED = [0.36, 0.022, 0.018], LINEN = [0.56, 0.47, 0.34], BROWN = [0.17, 0.08, 0.036], WOOL = [0.62, 0.54, 0.41];
  const sleeve = (x, y, z) => { const X = Math.abs(x); return smin(rod(X, y, z, 12.8, 75.2, 0.8, 17.3, 60.5, 2, 5.5, 5), rod(X, y, z, 17.3, 60.5, 2, 17.8, 57, 1.3, 5, 4.9), 1.6) + 0.42 * Math.sin(y * 1.25 + X * 0.6 + Math.sin(z * 0.7) * 1.3) * smooth(74, 63, y); }, shirt = (x, y, z) => smax(smin(BELLY(x, y, z) - 0.35, sleeve(x, y, z), 2.4), y - 82, 0.6);
  const arm = (x, y, z) => { const X = Math.abs(x); return smin(rod(X, y, z, 17.3, 60.5, 2, 19.3, 46.8, -1, 3.7, 2.35), ell(X, y, z, 18.1, 55.4, 1.2, 3.9, 5.4, 3.8), 2); };
  const legs = (x, y, z) => { const X = Math.abs(x); return smax(smin(rod(X, y, z, 6.3, 47, 0, 7.2, 26.5, -1, 7.4, 5.4), rod(X, y, z, 7.2, 26.5, -1, 7.6, 14, 0.4, 5.4, 4.6), 2) + 0.35 * Math.sin(y * 0.9 + X + Math.sin(z * 0.5)) * smooth(38, 28, y), 20.5 - y, 0.4); }, boot = (x, y, z) => { const X = Math.abs(x); let d = smin(rod(X, y, z, 7.35, 22, -0.6, 7.7, 6, 1.2, 5.9, 3.8), rod(X, y, z, 7.8, 3.7, 1.7, 8.9, 2.9, -7, 3.6, 2.9), 2.2); d = smax(d, y - 22.5, 0.5); return smax(d + 0.25 * Math.sin(y * 1.6 + z * 0.4) * smooth(14, 9, y) * smooth(3, 6, y), -y, 0.5); };
  const whole = (x, y, z) => Math.min(shirt(x, y, z), legs(x, y, z));
  const front1 = (x, y, z) => { const d = smax(BELLY(x, y, z) - 0.35, y - 82, 0.6); return headless ? smax(d, -rod(x, y, z, 0, 79.6, -0.6, 0, 90, -2.4, 5.1, 6.1), 0.5) : d; }; m.skin(skinOver(front1, [-18, 38, -18], [18, 84, 13], 0.95 * fine), cloth(RED, shirt), R1.only(/hips|spine|chest|neck/)); m.skin(skinOver((x, y, z) => smax(sleeve(x, y, z), 8.5 - Math.abs(x), 0.4), [-25, 50, -7], [25, 83, 9], 0.8 * fine), cloth(RED, shirt), R1.only(/chest|arm|fore/)); m.skin(skinOver(legs, [-16, 8, -10], [16, 56, 10], 1.1 * fine), cloth([0.06, 0.055, 0.075], whole), R1.only(/hips|leg|shin/)); m.skin(skinOver(boot, [-15, -1, -12], [15, 26, 8], 0.8 * fine), hide([0.12, 0.055, 0.025], boot), R1.only(/shin|foot/));
  const bare = (p, n) => ({ c: q3(mix3(HOST.skin, [0.62, 0.24, 0.17], 0.25 * smooth(0.2, 0.6, noise(p[0] * 0.5, p[1] * 0.5, p[2] * 0.5))), 0.95, shut(arm, p, n)), m: [FACE, 0.55, 0] }); m.skin(skinOver((x, y, z) => smax(arm(x, y, z), y - 55.6, 0.4), [-25, 42, -7], [25, 59, 8], 0.8 * fine), bare, R1.only(/fore|hand/));
  for (const s of [-1, 1]) { const L = s < 0 ? "L" : "R", f = R1.inHand(s < 0 ? OPEN : FIST), c = R1.J["hand" + L], sk = skinOver(f, [c[0] - 9, 33, -13], [c[0] + 9, 51, 7], 0.42 * fine); m.skin(sk, (p, n) => ({ c: q3(mix3(HOST.skin, [0.64, 0.25, 0.18], smooth(42, 38, p[1]) * 0.45), 0.95, shut(f, p, n, 0.6)), m: [FACE, 0.5, 0] }), (x, y) => between("hand" + L, "fore" + L, smooth(46.4, 49, y)));
    // His sleeve is rolled to the elbow.
    const g = new G.Mesh(), a = [s * 17.45, 59.4, 1.8], b = [s * 18, 54.9, 0.9]; g.tube([a, mul(add(a, b), 0.5), b], (u, v) => 4.75 + 0.75 * Math.pow(Math.sin(clamp(u * 0.96 + 0.02) * Math.PI), 0.35) + 0.2 * Math.sin(u * 13 + v * 2), { sides: q(30), seg: q(14), uv: (u, v) => [v * 5, u], col: q3(RED, 1.15), mat: [MAT.cloth, 0.88, 1, 0] }); g.grid(q(14), q(24), (u, v) => { const e = u * Math.PI, a = v * TAU; return add([s * 17.35, 59.9, 1.9], [Math.sin(e) * Math.cos(a) * 4.95, Math.cos(e) * 4.95, Math.sin(e) * Math.sin(a) * 4.95]); }, { wrap: true, pole: (u) => [0, u < 0.5 ? 1 : -1, 0], uv: (u, v) => [v * 5, u * 2], col: q3(RED, 1), mat: [MAT.cloth, 0.88, 1, 0] }); m.hung(g, all("fore" + L)); }
  // A sleeveless coat of hide with the wool left on inside, open down the front.
  const gap = (y) => 1.6 + Math.max(0, y - 55) * 0.3, coat = (x, y, z) => { const X = Math.abs(x); let d = smax(smax(BELLY(x, y, z) - 1.35, y - 79.5, 0.6), 43.5 - y, 0.6); d = smax(d, -ball(X, y, z, 14.8, 74.6, 0.8, 7.2), 0.7); return smax(d, -Math.max(X - gap(y), z), 0.5); };
  m.skin(skinOver(coat, [-18, 41, -19], [18, 82, 14], 0.95 * fine), hide(BROWN, coat), R1.only(/hips|spine|chest/));
  // The wool: a thick roll of it round his neck and down both edges, and then curls laid close all over that.
  const roll = Array.from({ length: 41 }, (_, i) => { const u = i / 40 * 2 - 1, e = Math.abs(u), n = Math.sign(u) || 1; if (e > 0.42) { const y = mix(77.5, 57.6, (e - 0.42) / 0.58), x = n * (gap(y) + 1.1); return [x, y, -29.6 + reach(BELLY, [x, y, -30], [0, 0, 1], 40) - 1.7]; } const a = Math.PI + u / 0.42 * 2.32; return about(BELLY, 80.2 - 2.6 * smooth(0.12, 0.42, e), a, 1.7, [0, 0.8]); }), thick = (u) => 1.55 + 1.15 * smooth(0.5, 0.24, Math.abs(u - 0.5));
  const woolly = (x, y, z) => { let d = 99; for (let i = 0; i < 40; i++) { const a = roll[i], b = roll[i + 1]; if (Math.abs(a[1] - y) > 9 || Math.abs(a[0] - x) > 9) continue; d = Math.min(d, rod(x, y, z, a[0], a[1], a[2], b[0], b[1], b[2], thick(i / 40), thick((i + 1) / 40))); } return d > 3 ? d : d + 0.5 * noise(x * 0.5, y * 0.5, z * 0.5); }, ws = skinOver(woolly, [-18, 53, -22], [18, 87, 15], 0.7 * fine), nap = R1.only(/spine|chest|neck/), fleece = new G.Mesh();
  m.skin(ws, (p, n) => ({ c: q3(WOOL, 0.9, shut((x, y, z) => Math.min(woolly(x, y, z), BELLY(x, y, z) - 0.4), p, n) * 0.8), m: [MAT.plain, 0.95, 0] }), nap);
  for (let i = 0; i < Math.round(3600 / fine ** 0.75); i++) { const k = Math.floor(r() * ws.P.length), p = ws.P[k], n = ws.N[k]; if (BELLY(...p) < 0.6) continue; const w = [(r() - 0.5) * 1.7, -0.75 + (r() - 0.5) * 0.7, (r() - 0.5) * 1.7], t = norm(sub(w, mul(n, dot(w, n)))), l = 0.85 + r() * 0.65; lock(fleece, [sub(p, mul(n, 0.15)), add(p, add(mul(t, l * 0.45), mul(n, 0.5))), add(p, add(mul(t, l), mul(n, 0.42))), add(p, add(mul(t, l * 1.45), mul(n, 0.02)))], 0.4 * Math.pow(fine, 0.3), q3(WOOL, 0.78 + r() * 0.36).slice(0, 3), i, 4); } m.hung(fleece, nap);
  // The apron goes out over his belly and then straight down.
  const top = 56.5, tab = []; const out = (y, a) => { const i = Math.round((a + 2) * 40), t = tab[i] ??= (() => { const l = []; let k = 0; for (let v = top + 0.5; v >= 43; v -= 0.75) { k = Math.max(k * 0.995, reach(BELLY, [0, v, 0], [Math.sin(i / 40 - 2), 0, -Math.cos(i / 40 - 2)], 30)); l.push(k); } return l; })(); return t[Math.min(t.length - 1, Math.max(0, Math.round((top + 0.5 - y) / 0.75)))] + 1.9; };
  const ap = new G.Mesh(), sheet = (u, v, in2 = 0) => { const a = (v - 0.5) * mix(2.6, 2.45, u), y = mix(top, 20 + Math.cos(a * 2.2) * -1.5, u), low = smooth(0.2, 1, u), k = out(y, a) + low * (1.1 + 0.9 * smooth(0.5, 1.1, Math.abs(a))) + (Math.sin(a * 7.5 + 0.6) * 0.75 + Math.sin(a * 13 + u * 2) * 0.35) * low + 0.12 * Math.sin(a * 23) * (1 - low) - in2; return [Math.sin(a) * k, y, -Math.cos(a) * k]; }, soft = (x, y) => legsOf(x, smooth(48, 20, y) * 0.55);
  const weave = (u, v) => { const st = smooth(0.12, 0.4, fbm(u * 3.2, v * 3.6, 3, 3)) * 0.4, hem = u > 0.95 || Math.abs(v - 0.5) > 0.485 ? 0.8 : 1; return [LINEN[0] * hem * (1 - st * 0.45), LINEN[1] * hem * (1 - st * 0.62), LINEN[2] * hem * (1 - st * 0.8), mix(0.55, 1, smooth(0, 0.12, u))]; };
  ap.grid(q(46), q(64), (u, v) => sheet(u, v), { uv: (u, v) => [v * 7, u * 8], col: weave, mat: (u) => [MAT.cloth, 0.9, 1, u * u * 0.5] }); outward(ap, [0, 40, 0]); m.hung(ap, soft); const ap2 = new G.Mesh(); ap2.grid(q(20), q(30), (u, v) => sheet(0.3 + u * 0.7, v, 0.3), { uv: (u, v) => [v * 7, u * 8], col: [...LINEN.map((v) => v * 0.6), 0.6], mat: (u) => [MAT.cloth, 0.9, 1, (0.3 + u * 0.7) ** 2 * 0.5] }); outward(ap2, [0, 40, 0]); ap2.n = ap2.n.map((v) => -v); for (let i = 0; i < ap2.i.length; i += 3) [ap2.i[i + 1], ap2.i[i + 2]] = [ap2.i[i + 2], ap2.i[i + 1]]; m.hung(ap2, soft);
  // Belt and buckle, a ring of keys on one side and a cloth on the other.
  const belt = new G.Mesh(); belt.grid(6, q(80), (u, v) => { const e = Math.abs(u - 0.5) * 2; return about(BELLY, top - 0.4 + (u - 0.5) * 3.3, v * TAU, 2.7 - e ** 3 * 0.6); }, { wrap: true, uv: (u, v) => [v * 20, u], col: (u) => [0.12, 0.05, 0.02, mix(1, 0.6, Math.abs(u - 0.5) * 2)], mat: [MAT.leather, 0.42, 0, 0] }); outward(belt, [0, top, 0]);
  const bz = about(BELLY, top - 0.4, 0, 3)[2]; belt.tube(ringOf([0, top - 0.4, bz - 0.2], [0, 0, 1], 2.5, 2.5, 29).map((p) => [clamp(p[0], -2.1, 2.1) * 1.15, top - 0.4 + clamp(p[1] - top + 0.4, -2, 2), p[2]]), 0.42, { sides: 7, seg: q(40), col: GOLD, mat: gilt }); belt.tube([[-0.2, top - 0.4, bz - 0.6], [2.5, top - 0.4, bz - 0.55]], 0.3, { sides: 6, seg: 3, col: GOLD, mat: gilt });
  const kp = about(BELLY, top - 3.6, 0.98, 3.6), kd = norm([kp[2], 0, -kp[0]]); belt.tube(ringOf(kp, norm([kp[0], 0, kp[2]]), 1.9, 1.9), 0.2, { sides: 6, seg: q(30), col: [0.4, 0.38, 0.36, 1], mat: [MAT.iron, 0.35, 0, 0] }); for (const [o, l] of [[-0.9, 5], [0.1, 6.2], [1, 4.4]]) { const a = add(kp, add(mul(kd, o * 0.9), [0, -1.7, 0])), b = add(a, add(mul(kd, o * 0.8), [0, -l, 0])); belt.tube([a, b], 0.26, { sides: 6, seg: 3, col: GOLD, mat: gilt }); belt.tube(ringOf(add(b, [0, -0.7, 0]), norm([kp[0], 0, kp[2]]), 0.8, 0.8, 13), 0.22, { sides: 5, seg: q(14), col: GOLD, mat: gilt }); belt.tube([add(a, [0, -0.9, 0]), add(add(a, [0, -0.9, 0]), mul(kd, 1.1))], 0.28, { sides: 5, seg: 2, col: GOLD, mat: gilt }); }
  m.hung(belt, all("spine"));
  const rag = new G.Mesh(); rag.grid(q(20), q(12), (u, v) => { const a = -1.12 + (v - 0.5) * 0.36 * (1 + u * 0.5), p = about(BELLY, Math.max(44, top + 1.2 - u * 15), a, 3.4 + Math.sin(v * 9 + u * 2) * 0.5 + u * 0.6); return [p[0], top + 1.2 - u * (13 + v * 4), p[2]]; }, { uv: (u, v) => [v * 2, u * 4], col: (u) => [...(u > 0.78 && u < 0.9 ? [0.05, 0.12, 0.3] : [0.6, 0.55, 0.46]), 1], mat: (u) => [MAT.cloth, 0.9, 1, u * u * 0.5] }); outward(rag, [0, 50, 0]); m.hung(rag, all("hips"));
  // A tankard: staves, two hoops of brass, and more head on it than there should be.
  const pot = new G.Mesh(), H = (f, b, i = 0) => R1.at(1, f, b, 1.75 + i), rad = (b) => 3.75 - b * 0.045, OAK = [0.26, 0.125, 0.045], C = 11.9; pot.grid(q(16), q(44), (u, v) => { const b = mix(-5, 4.8, u), a = v * TAU, k = rad(b) * (1 - 0.035 * smooth(0.8, 1, Math.abs(Math.cos(a * 5.5)))); return H(C + Math.cos(a) * k, b, Math.sin(a) * k); }, { wrap: true, uv: (u, v) => [v * 11, u * 7], col: (u, v) => { const k = 0.75 + 0.5 * G.h3(Math.floor(v * 11), 3, 1); return [...OAK.map((c) => c * k), 1 - 0.55 * smooth(0.8, 1, Math.abs(Math.cos(v * TAU * 5.5)))]; }, mat: [MAT.wood, 0.55, 0, 0] }); outward(pot, H(C, 0));
  for (const b of [-3.4, 3.2]) { const g = new G.Mesh(); g.grid(5, q(40), (u, v) => { const a = v * TAU, k = rad(b) + 0.12 + 0.3 * Math.sin(u * Math.PI); return H(C + Math.cos(a) * k, b + (u - 0.5) * 1.25, Math.sin(a) * k); }, { wrap: true, col: GOLD, mat: gilt }); pot.merge(outward(g, H(C, b))); }
  pot.tube([H(C - 3.4, 3.4), H(7.4, 3.5), H(5.6, 2.9), H(5.2, 0), H(5.6, -2.9), H(7.4, -3.4), H(C - 3.4, -3.2)], 0.78, { sides: 9, seg: q(30), uv: (u, v) => [v * 2, u * 6], col: [...OAK, 1], mat: [MAT.wood, 0.55, 0, 0] });
  const foam = new G.Mesh(); foam.grid(q(18), q(36), (u, v) => { const a = v * TAU, e = u * 1.75, k = 3.95 * Math.sin(Math.min(e, 1.57)) + 0.28 * noise(Math.cos(a) * 3, u * 5, Math.sin(a) * 3); return H(C + Math.cos(a) * k, 4.6 + 1.9 * Math.cos(e) + 0.4 * noise(Math.cos(a) * u * 4, Math.sin(a) * u * 4, 2) - Math.max(0, u - 0.86) * 9 * Math.max(0, noise(a * 1.3, 4) + 0.25), Math.sin(a) * k); }, { wrap: true, pole: () => H(C, 1).map((v, i) => v - H(C, 0)[i]), col: [0.8, 0.74, 0.6, 1], mat: [MAT.plain, 0.7, 0, 0] }); pot.merge(outward(foam, H(C, 3))); m.hung(pot, all("handR"));
  if (!headless) hostHead(m, HA, HS, fine < 2 ? Math.min(fine, 1.1) : fine); return m;
}

// ---------------------------------------------------------------- the warden, whole
const WS = 0.94, WA = [0, 91.2, -0.8], elfAt = (p) => add(WA, mul(p, WS));
const WARD = { hands: 0.92, hips: [0, 52, 0], spine: [0, 58, 0], chest: [0, 68, 0.3], neck: [0, 81, 0.6], head: [0, 85.5, 0], jaw: elfAt([0, -2.5, 0.5]), lids: elfAt([0, 0, EZ]), eye: elfAt([EX, 0, EZ]), arm: [9.2, 78.5, 0.6], fore: [12, 61, 1.8], hand: [13.4, 47.3, -1.2], leg: [4.4, 51.5, 0], shin: [5, 28, -1], foot: [5.4, 5.5, 1.2],
  bones: [["hips", [-3, 51, 0], [3, 51, 0], 8], ["spine", [0, 58, 0], [0, 63, 0], 7], ["chest", [0, 69, 0], [0, 78, 0], 8], ["neck", [0, 81, 0.6], [0, 85, 0.3], 4], ["head", [0, 90, 0], [0, 95, 0], 6]],
  limbs: [["arm", [10, 76, 0.7], [12, 61, 1.8], 3.4], ["fore", [12, 61, 1.8], [13.4, 47.3, -1.2], 2.7], ["hand", [13.4, 47.3, -1.2], [14.2, 40, -2.6], 2.4], ["leg", [4.6, 48, 0], [5, 28, -1], 4.6], ["shin", [5, 28, -1], [5.4, 5.5, 1.2], 3.4], ["foot", [5.4, 5.5, 1.2], [6, 2, -5.5], 3]] }, R2 = rig(WARD);
// And he has the head of a man who has been out in the weather for thirty years, but for the ears.
/** How wide a long ear is at `s` of the way to its tip, and how far up and back it has bent by then; and how far forward its edges are of its middle, `c` across. */
const earAt = (o, s) => { const w = o.wide * Math.pow(s + 0.03, 0.22) * Math.pow(1 - s, 0.72) + 0.05; return { w, up: Math.sin(s * 2.7) * o.long * 0.055, back: 0.08 * s * s * o.long, cup: (c) => (c * c - 0.55) * w * 0.42 * (1 - 0.5 * s) }; };
const GREY = { name: "Male_Adult_03", at: [0, 91.4, -4.7], k: 0.58, over: 0.5, ears: { root: [7.6, -1.6, 9.4], dir: [0.86, 0.42, 0.3], long: 14, wide: 3, skin: [0.5, 0.845, 0.14, 0.032], own: [7.6, -7, 2, 7, 11], left: 0.3 } }, RW = fitted(WARD, GREY);
const SLIM = (x, y, z) => { const X = Math.abs(x); let d = smin(ell(x, y, z, 0, 70.5, 0.4, 8.6, 10.5, 6.3), ell(x, y, z, 0, 60, 0, 6.8, 8.5, 5.2), 4); d = smin(d, ell(x, y, z, 0, 52.5, 0.4, 8.2, 7.5, 6.3), 4); d = smin(d, rod(X, y, z, 2.5, 79.8, 0.7, 9, 78.3, 0.6, 2.9, 3.1), 2.5); return smin(d, rod(x, y, z, 0, 78, 0.8, 0, 87, -0.2, 2.9, 2.6), 2); };
function warden(fine, small = false, headless = false) {   // `small` is without the bow, the arrows and the ears (shades.js); and the others who are made out of him have the old head
  const m = new Limbed(), r = dice(9), q = (n) => Math.max(3, Math.round(n / fine)), GREEN = [0.022, 0.088, 0.034], AMBER = [0.5, 0.2, 0.03], TEAL = [0.02, 0.105, 0.125], TAN = [0.2, 0.095, 0.04];
  const arms = (x, y, z) => { const X = Math.abs(x); return smin(rod(X, y, z, 9.2, 78.4, 0.6, 12, 61, 1.8, 3.6, 3.05), rod(X, y, z, 12, 61, 1.8, 13.3, 48.6, -0.9, 3.05, 2.3), 1.5) + 0.26 * Math.sin(y * 1.5 + X * 0.8 + Math.sin(z) * 1.2) * smooth(75, 65, y); }, trunk = (x, y, z) => smax(SLIM(x, y, z) - 0.7 + 0.16 * Math.sin(Math.abs(x) * 2 + y * 0.3) * smooth(66, 58, y), y - 84, 0.5), tunic = (x, y, z) => Math.min(arms(x, y, z), trunk(x, y, z));
  const legs = (x, y, z) => { const X = Math.abs(x); return smin(rod(X, y, z, 4.4, 51, 0, 5, 28, -1, 5, 3.6), rod(X, y, z, 5, 28, -1, 5.3, 12, 0.5, 3.6, 2.8), 1.6); }, boot = (x, y, z) => { const X = Math.abs(x); let d = smin(rod(X, y, z, 5, 25, -0.8, 5.4, 6, 1.2, 4.1, 2.75), rod(X, y, z, 5.5, 3, 1.5, 6.2, 2.1, -6.6, 2.7, 1.9), 1.8); d = smax(d, y - 26, 0.4); return smax(d + 0.18 * Math.sin(y * 1.4 + z * 0.5) * smooth(3, 7, y), -y, 0.4); };
  m.skin(skinOver(trunk, [-14, 43, -9], [14, 86, 9], 0.8 * fine), cloth(TEAL, tunic), R2.only(/hips|spine|chest|neck/)); m.skin(skinOver((x, y, z) => smax(arms(x, y, z), 6.5 - Math.abs(x), 0.4), [-18, 45, -7], [18, 84, 7], 0.66 * fine), cloth(TEAL, tunic), R2.only(/chest|arm|fore/)); m.skin(skinOver(legs, [-12, 8, -8], [12, 58, 8], 0.95 * fine), hide([0.1, 0.06, 0.04], legs), R2.only(/hips|leg|shin/)); m.skin(skinOver(boot, [-11, -1, -11], [11, 28, 7], 0.68 * fine), hide(TAN, boot), R2.only(/shin|foot/));
  const trim = new G.Mesh(), shin = new G.Mesh(); for (const s of [-1, 1]) { const L = s < 0 ? "L" : "R"; shin.tube([[s * 5, 24.4, -0.85], [s * 5, 26.8, -0.95]], (u) => 4.3 + 0.35 * Math.sin(u * Math.PI), { sides: q(24), seg: 6, col: [0.3, 0.16, 0.07, 1], mat: [MAT.leather, 0.5, 0, 0] });
    // Bracers, laced, with an edge of gold; and the hands.
    const g = new G.Mesh(), a = [s * 12.35, 58, 1.1], b = [s * 13.35, 48.2, -1]; g.tube([a, mul(add(a, b), 0.5), b], (u, v) => mix(3.45, 2.6, u) + 0.12 * Math.sin(u * 40), { sides: q(26), seg: q(26), uv: (u, v) => [v * 3, u * 3], col: [...TAN, 1], mat: [MAT.leather, 0.5, 0, 0] }); for (const u of [0.02, 0.98]) { const c = add(a, mul(sub(b, a), u)); g.tube(ringOf(c, norm(sub(b, a)), mix(3.5, 2.65, u), mix(3.5, 2.65, u)), 0.3, { sides: 6, seg: q(28), col: GOLD, mat: gilt }); } m.hung(g, all("fore" + L));
    const f = R2.inHand(s < 0 ? FIST : OPEN), c = R2.J["hand" + L]; m.skin(skinOver(f, [c[0] - 7.5, 35, -11], [c[0] + 7.5, 51, 6], 0.36 * fine), (p, n) => ({ c: q3(mix3(headless ? [0.46, 0.265, 0.19] : ELF.skin, headless ? [0.5, 0.24, 0.17] : [0.66, 0.28, 0.2], smooth(42, 38, p[1]) * 0.3), 0.95, shut(f, p, n, 0.5)), m: [FACE, 0.5, 0] }), (x, y) => between("hand" + L, "fore" + L, smooth(46.8, 49, y))); }
  m.hung(shin, (x) => [[B[x < 0 ? "shinL" : "shinR"], 1]]);
  // The skirt of the tunic, and a belt over the top of it.
  const pleat = (a) => Math.sin(a * 9 + 0.5) * 0.7 + Math.sin(a * 16 + 1) * 0.3, skirt = new G.Mesh(); skirt.grid(q(26), q(90), (u, v) => { const a = v * TAU, y = mix(59, 40.5 + Math.cos(a * 2) * 1.2, u), rr = Math.hypot(...[0, 2].map((i) => about(SLIM, Math.max(y, 52), a, 1.25)[i])) + (u * 3.2 + pleat(a) * u * 1.5) * (1 - 0.6 * Math.max(0, -Math.cos(a))); return [Math.sin(a) * rr, y, -Math.cos(a) * rr]; }, { wrap: true, uv: (u, v) => [v * 12, u * 5], col: (u, v) => u > 0.93 ? GOLD : q3(TEAL, 1.1, mix(0.55, 1, clamp(0.5 + pleat(v * TAU) * 0.6 * u + (1 - u) * 0.5))), mat: (u) => u > 0.93 ? [MAT.gold, 0.4, 0, u * u * 0.4] : [MAT.cloth, 0.88, 1, u * u * 0.4] }); outward(skirt, [0, 48, 0]); m.hung(skirt, (x, y) => legsOf(x, smooth(54, 38, y) * 0.6));
  trim.grid(6, q(64), (u, v) => { const e = Math.abs(u - 0.5) * 2; return about(SLIM, 58.6 + (u - 0.5) * 2.8, v * TAU, 2.1 - e ** 3 * 0.5); }, { wrap: true, uv: (u, v) => [v * 14, u], col: (u) => Math.abs(u - 0.5) > 0.36 ? GOLD : [...TAN, 1], mat: (u) => Math.abs(u - 0.5) > 0.36 ? gilt : [MAT.leather, 0.42, 0, 0] }); outward(trim, [0, 58.6, 0]);
  /** A leaf of gold, `l` long, lying flat to `n` and pointing along `d`. */
  const leaf = (g, c, d, n, l) => { const s = cross(d, n); g.grid(q(12), 10, (u, v) => { const a = v * TAU, w = l * 0.3 * Math.sin(Math.PI * Math.pow(u, 0.75)) + 0.02; return add(c, add(mul(d, (u - 0.3) * l), add(mul(s, Math.cos(a) * w), mul(n, Math.sin(a) * 0.28 + (1 - Math.abs(Math.cos(a))) * 0.25)))); }, { wrap: true, flip: true, pole: () => n, col: GOLD, mat: gilt }); };
  { const z = about(SLIM, 58.6, 0, 2.4)[2]; leaf(trim, [0, 59.4, z], [0, -1, 0], [0, 0, -1], 5); } m.hung(trim, all("spine"));
  // The cloak, down the back and round to the sides, green without and amber within.
  const fold = (a, y) => Math.sin(a * 5 + 0.4) * 0.6 + Math.pow(1 - Math.abs(Math.sin(a * 4.2 + Math.sin(y * 0.06) * 0.5)), 1.5) * 1.3 - 0.5, fall = (u, v, off = 0) => { const a = (v - 0.5) * 2 * mix(1.42, 1.62, u), y = mix(79, 11 + Math.abs(v - 0.5) * 5 + Math.sin(a * 6) * 0.6, u), low = smooth(0.05, 1, u), k = fold(a, y) * mix(0.3, 2, low) + off; return [Math.sin(a) * (mix(10.5, 17.5, Math.pow(low, 0.7)) + k), y, Math.cos(a) * (mix(6.8, 14, Math.pow(low, 0.6)) + k) + low * low * 2.5 + 0.6]; };
  const cl = new G.Mesh(), under = new G.Mesh(), hems = (u, v) => u > 0.965 || Math.abs(v - 0.5) > 0.487; cl.grid(q(56), q(100), (u, v) => fall(u, v), { uv: (u, v) => [v * 14, u * 14], col: (u, v) => hems(u, v) ? GOLD : q3(GREEN, 0.9 + 0.35 * noise(u * 7, v * 9, 2), mix(0.5, 1, clamp(0.45 + fold((v - 0.5) * 3, 79 - u * 66) * 0.5))), mat: (u, v) => hems(u, v) ? [MAT.gold, 0.42, 0, u * u * 1.1] : [MAT.cloth, 0.88, 1, u * u * 1.1] }); outward(cl, [0, 45, 0]); under.grid(q(40), q(70), (u, v) => fall(u, v, -0.35), { uv: (u, v) => [v * 14, u * 14], col: [...AMBER, 0.75], mat: (u) => [MAT.cloth, 0.9, 1, u * u * 1.1] }); outward(under, [0, 45, 0]); under.n = under.n.map((v) => -v); for (let i = 0; i < under.i.length; i += 3) [under.i[i + 1], under.i[i + 2]] = [under.i[i + 2], under.i[i + 1]];
  const drop = (x, y, z) => { const k = smooth(80, 56, y), l = smooth(56, 30, y); return [[B.chest, 1 - k], [B.spine, k * (1 - l)], [B.hips, k * l]]; }; m.hung(cl, drop); m.hung(under, drop);
  // Over the shoulders a short cape, cut at the edge into leaves.
  const cape = (u, v, off = 0) => { const a = v * TAU, back = Math.max(0, -Math.cos(a)), side = Math.abs(Math.sin(a)), tooth = 1 - Math.abs(Math.sin(a * 6.5)), y = mix(84.5, 66.5 - back * 4 + side * 1.5 - tooth * 3.4 + Math.max(0, Math.cos(a)) * 1.5, u), t = clamp((84.5 - y) / 18), fl = Math.sin(a * 13 + 1.6) * 0.45 * u + off, k = 4.4 + 9.2 * Math.pow(t, 0.52) + 1.5 * t + fl, kx = 4.8 + 9.8 * Math.pow(t, 0.31) + 1.2 * t + fl; return [Math.sin(a) * kx * 1.2, y, -Math.cos(a) * k * (0.8 + back * 0.12) + 0.5]; };
  const mantle = new G.Mesh(); mantle.grid(q(34), q(150), (u, v) => cape(u, v), { wrap: true, uv: (u, v) => [v * 16, u * 5], col: (u, v) => u > 0.93 ? GOLD : q3(GREEN, 1.1 + 0.3 * noise(u * 5, v * 14, 6), mix(0.55, 1, smooth(0, 0.35, u))), mat: (u) => u > 0.93 ? [MAT.gold, 0.4, 0, 0.12] : [MAT.cloth, 0.88, 1, u * u * 0.15] }); outward(mantle, [0, 74, 0]); m.hung(mantle, R2.only(/chest|arm/));
  // The hood: thick enough to be sewn, open in front, with a point to the back.
  const shell = (x, y, z) => { let d = smin(rod(x * 0.98, y, z, 0, 1, -5.5, 0, 1.6, 2.4, 6.5, 6.9), ell(x, y, z, 0, -5.4, 0.2, 7.6, 6, 7.2), 3); d = smin(d, rod(x, y, z, 0, 6.6, -7, 0, 7.4, 4, 1.3, 1.9), 2.6); return smin(d, rod(x, y, z, 0, 6.4, 5.5, 0, 3.6, 12, 3, 0.8), 3) + 0.2 * Math.sin(y * 0.8 + z * 0.9 + Math.abs(x) * 0.5); }, cutAt = (y) => -3.3 - 0.21 * (y + 7);
  const hood = (x, y, z) => { let d = shell(x, y, z); d = smax(d, -(d + 0.8), 0.25); d = smax(d, cutAt(y) - z, 0.25); d = smax(d, -7.5 - y, 0.3); const e = Math.hypot(x / 1.1, z - 1) - 5.4, w = (y + 9.4) / 0.9; return smin(d, Math.hypot(e - 0.5, w) - 2 + 0.2 * Math.sin(Math.atan2(x, z) * 7 + y * 1.4), 1.4); };
  const hs = skinOver(hood, [-10.5, -13, -9.5], [10.5, 12, 14.5], 0.42 * Math.min(fine, 1.1)), hp = hs.P; hs.P = hp.map(elfAt); let j = 0; m.skin(hs, () => { const p = hp[j], n = hs.N[j++], inside = shell(...p) < -0.45 && p[1] > -7; return { c: q3(inside ? mul(AMBER, 0.55) : GREEN, 0.95 + 0.4 * fbm(p[0] * 0.3, p[1] * 0.3, p[2] * 0.3, 3) + (inside ? 0 : 0.2), shut(hood, p, n, 0.8)), m: [MAT.cloth, 0.88, 1], u: Math.abs(n[0]) > 0.7 ? [p[2] * 0.25, p[1] * 0.25] : [p[0] * 0.25, (p[1] + p[2]) * 0.25] }; }, (x, y) => between("head", "chest", smooth(-5, -10, (y - WA[1]) / WS)));
  const edge = new G.Mesh(), rim = Array.from({ length: 41 }, (_, i) => { const a = (i / 40 - 0.5) * 4.7; let t = 2; const at = (t) => { const y = 0.4 + Math.cos(a) * t; return [Math.sin(a) * t, y, cutAt(y) - 0.05]; }; while (t < 12 && shell(...at(t)) < -0.35) t += 0.05; return elfAt(at(t)); }); edge.tube(rim, 0.42, { sides: 7, seg: q(80), col: GOLD, mat: gilt }); m.hung(edge, (x, y) => between("head", "chest", smooth(-5, -10, (y - WA[1]) / WS)));
  // Where the ears of a real head (GREY) come out through the hood it is cut, and hemmed as the front is.
  if (headless) for (const e of [-1, 1]) { const { root, dir, long } = GREY.ears, side = (v) => [v[0] * e, v[1], v[2]], from = add(GREY.at, mul(side(root), GREY.k)), d = norm(side(dir)), up = norm(sub([0, 1, 0], mul(d, d[1]))), bk = mul(cross(d, up), e), g = new G.Mesh();
    g.tube(Array.from({ length: 33 }, (_, i) => { const a = i / 32 * TAU, c = Math.cos(a), on = (s) => { const r = earAt(GREY.ears, s); return add(from, mul(add(mul(d, s * long), add(mul(up, c * (r.w + 0.25) + r.up), mul(bk, r.back - r.cup(c) + Math.sin(a) * 0.55))), GREY.k)); }; let s = 0; while (s < 0.95 && shell(...sub(on(s), WA).map((v) => v / WS)) < 0.02) s += 0.006; return on(s); }), 0.2, { sides: 7, seg: q(44), col: GOLD, mat: gilt }); m.hung(g, all("head")); }
  const pin = new G.Mesh(), pz = elfAt([0, -9.9, -7.6]); for (const a of [-0.95, 0, 0.95]) leaf(pin, pz, norm([Math.sin(a), -Math.cos(a), -0.12]), [0, 0.12, -1], 3.9); { const g = new G.Mesh(); g.grid(q(8), q(14), (u, v) => add(pz, [Math.sin(u * 1.7) * Math.cos(v * TAU) * 0.75, Math.sin(u * 1.7) * Math.sin(v * TAU) * 0.75, -0.35 - Math.cos(u * 1.7) * 0.5]), { wrap: true, pole: () => [0, 0, -1], col: [0.5, 0.12, 0.01, 1], mat: [MAT.plain, 0.08, 0, 0] }); pin.merge(outward(g, pz)); } m.hung(pin, all("chest"));
  // On the back a quiver, and what is in it.
  const qv = new G.Mesh(), a0 = [-1.5, 58, 14.6], a1 = [8.6, 82, 11.4], ax = norm(sub(a1, a0)), al = len(sub(a1, a0)); qv.tube([add(a0, mul(ax, -0.4)), a0, mul(add(a0, a1), 0.5), a1], (u) => mix(2.1, 2.9, u) * smooth(-0.02, 0.05, u), { sides: q(22), seg: q(24), uv: (u, v) => [v * 3, u * 6], col: [...TAN, 1], mat: [MAT.leather, 0.5, 0, 0] }); for (const u of [0.1, 0.62, 1]) qv.tube(ringOf(add(a0, mul(ax, al * u)), ax, mix(2.15, 2.95, u), mix(2.15, 2.95, u)), 0.34, { sides: 6, seg: q(26), col: GOLD, mat: gilt });
  for (let i = 0; i < 8; i++) { const a = i * 2.4, o = add(mul(norm(cross(ax, [0, 0, 1])), Math.cos(a) * 1.7), mul(norm(cross(ax, cross(ax, [0, 0, 1]))), Math.sin(a) * 1.7)), p = add(add(a1, o), mul(ax, -3)), e = add(p, add(mul(ax, 11 + (i % 3) * 1.4), mul(o, 0.5))), d = norm(sub(e, p)); qv.tube([p, e], 0.26, { sides: 5, seg: 2, col: [0.45, 0.3, 0.15, 1], mat: [MAT.wood, 0.6, 0, 0] }); for (let k = 0; k < 3; k++) { const n = norm(add(mul(norm(cross(d, [0, 0, 1])), Math.cos(k * 2.09 + i)), mul(cross(d, norm(cross(d, [0, 0, 1]))), Math.sin(k * 2.09 + i)))), c = i % 3 ? [0.75, 0.72, 0.64, 1] : [0.6, 0.1, 0.03, 1]; for (const f of [1, -1]) qv.grid(5, 2, (u, v) => add(add(e, mul(d, -0.6 - u * 4.6)), mul(n, 0.2 + v * 1.25 * Math.sin(Math.PI * Math.pow(u, 0.6) * 0.96 + 0.05))), { flip: f < 0, col: c, mat: [MAT.plain, 0.8, 0, 0] }); } } if (!small) m.hung(qv, all("chest"));
  // The bow, tall and turned back at the tips, held in the left hand.
  const bow = new G.Mesh(), H = (f, b, i = 0) => R2.at(-1, 5.2 + f, b, 1.7 + i), T = 45, bend = (t) => -8.6 * Math.pow(Math.abs(t), 1.75) + 4.2 * smooth(0.8, 1, Math.abs(t)) ** 2, YEW = [0.34, 0.155, 0.045]; bow.tube(Array.from({ length: 41 }, (_, i) => { const t = i / 20 - 1; return H(bend(t), t * T); }), (u) => { const t = Math.abs(u * 2 - 1); return mix(1.02, 0.36, Math.pow(t, 0.8)) * (t < 0.075 ? 0.95 : 1); }, { sides: 9, seg: q(90), uv: (u, v) => [v * 2, u * 40], col: (u) => { const t = Math.abs(u * 2 - 1); return t < 0.08 ? [0.1, 0.04, 0.02, 1] : (t > 0.1 && t < 0.125) || (t > 0.52 && t < 0.535) || t > 0.955 ? GOLD : [...YEW, 1]; }, mat: (u) => { const t = Math.abs(u * 2 - 1); return t < 0.08 ? [MAT.leather, 0.6, 0, 0] : (t > 0.1 && t < 0.125) || (t > 0.52 && t < 0.535) || t > 0.955 ? gilt : [MAT.wood, 0.45, 0, 0]; } }); bow.tube([H(bend(0.955), -0.955 * T), H(bend(0.955), 0.955 * T)], 0.13, { sides: 4, seg: 2, col: [0.75, 0.7, 0.6, 1], mat: [MAT.plain, 0.6, 0, 0] }); if (!small) m.hung(bow, all("handL"));
  if (!headless) elfHead(m, WA, WS, fine < 2 ? Math.min(fine, 1.1) : fine, !small); return m;
}

// ---------------------------------------------------------------- how they carry themselves
const REST = { hip: [0, 0, 0], tilt: [0, 0, 0], back: [0, 0, 0], chest: [0, 0, 0], head: [0, 0, 0], jaw: 0, shut: 0, gaze: [0, 0], er: [0.8, -0.4, 0.5], el: [-0.8, -0.4, 0.5], dr: [0, 0, 0], dl: [0, 0, 0] };
/** `a` is what is going on: look, how far round he is whom they look at; near and talk, from nothing to one; words, how open the mouth is; blink. */
const STANCE = {
  innkeeper(t, a) {
    const b = Math.sin(t * 1.5), w = Math.sin(t * 0.43), g = Math.sin(t * 2.3) * a.talk, at = -clamp(a.look, -1.1, 1.1), k = { hip: [w * 0.9, -0.7 + b * 0.12, 0], tilt: [-0.03, 0, w * 0.02], back: [-0.04, 0, w * -0.02], chest: [0.02 + b * 0.012, at * 0.14, 0], head: [0.05 + a.near * 0.02 + g * 0.035, at * 0.72, w * 0.03 + Math.sin(t * 1.1) * 0.05 * a.talk], jaw: a.words * 0.22, shut: a.blink, gaze: [0.02, clamp(at * 0.2, -0.3, 0.3)], fl: [-8.1, 5.5, -1.2], fr: [8.4, 5.5, 1.6],
      hr: [4.6, -16.5 + b * 0.35 + g * 0.5, -14.5], er: [0.9, -0.5, 0.35], gr: [-0.1 + w * 0.03, 1, 0.06], dr: [-0.3, 0.05, -0.95] };
    const hipped = { ...REST, ...k, hl: [-7.6, -22, -2.2], el: [-1, 0.05, 0.45], gl: [-0.15, 1, 0.1], dl: [0.5, -0.3, -0.8] }, says = { ...REST, ...k, hl: [-3.8 - g * 1.5, -12 + Math.sin(t * 3.1) * 1.4, -17.5], el: [-0.8, -0.6, 0.3], gl: [-0.9, 0.45, 0.1], dl: [0.2 - g * 0.12, 0.15 + g * 0.1, -0.95] }; return blend(hipped, says, a.talk);
  },
  warden(t, a) {
    const b = Math.sin(t * 1.3), w = Math.sin(t * 0.37), g = Math.sin(t * 1.9) * a.talk, at = -clamp(a.look, -1.1, 1.1), k = { hip: [-1.1 + w * 0.6, -0.8 + b * 0.1, 0], tilt: [0, 0, -0.03], back: [-0.02, 0, 0.03], chest: [b * 0.012 - 0.02, at * 0.12, 0.01], head: [0.03 + g * 0.03, at * 0.72, -0.05 + w * 0.03 - a.talk * 0.05], jaw: a.words * 0.15, shut: a.blink, gaze: [0, clamp(at * 0.2, -0.3, 0.3)], fl: [-6.6, 5.5, -2.2], fr: [6.2, 5.5, 1.8],
      hl: [-9.4, -23.5 + b * 0.25, -11], el: [-1, -0.2, 0.5], gl: [0.05 + w * 0.012, 1, 0.09], dl: [-0.12, 0, -1] };
    const easy = { ...REST, ...k, hr: [4.2, -29.4 + b * 0.2, -4.2], er: [0.7, 0, 0.8], gr: [-0.25, 0.1, -1], dr: [0.05, -1, -0.2] }, hail = { ...REST, ...k, hr: [4.6 + g * 1.1, -8.5 + Math.sin(t * 2.6) * 0.8, -15], er: [0.9, -0.6, 0.2], gr: [-0.95, 0.1, -0.2], dr: [0.12 + g * 0.1, 0.85, -0.5] }; return blend(easy, hail, a.talk);
  },
};
/** Somebody for people.js: made twice over, once for close to, and moved by how things stand. */
const figure = (make, rig, stance, seed, real) => (E) => {
  const near = E.uploadSkin(make(1)), far = E.uploadSkin(make(2.6)), head = [real && WL.visage?.(E, real.name, real.at, real.k, B, real.ears)].filter(Boolean), M = new Float32Array(NAMES.length * 16); let yaw = null, was = null, look = 0, close = 0, talk = 0, step = 0;
  const Hd = B.head * 16, eyes = () => [0, 1, 2].map((c) => M[Hd + c] * real.at[0] + M[Hd + 4 + c] * real.at[1] + M[Hd + 8 + c] * real.at[2] + M[Hd + 12 + c]);
  return { eyes: head.length ? eyes : null, big: real?.k, over: real?.over ?? 0, draw(p) {
    if (p.away > 1100) { was = null; return null; } const dt = was === null ? 1 : clamp(p.t - was, 0, 0.1), ease = (v, to, k) => v + (to - v) * (1 - Math.exp(-k * dt)); was = p.t;
    const turn = yaw === null ? 0 : Math.atan2(Math.sin(p.yaw - yaw), Math.cos(p.yaw - yaw)); yaw = p.yaw; step = ease(step, dt > 0 ? Math.min(1, Math.abs(turn) / Math.max(dt, 0.004) / 0.9) : 0, 9);
    const off = Math.atan2(Math.sin((p.to ?? p.yaw) - p.yaw), Math.cos((p.to ?? p.yaw) - p.yaw)); look = ease(look, off + (1 - close) * 0.35 * Math.sin(p.t * 0.31 + seed) * smooth(0.1, 0.6, Math.abs(Math.sin(p.t * 0.17 + seed))), 5); close = ease(close, p.away < 110 ? 1 : 0, 3); talk = ease(talk, p.talking ? 1 : 0, 4.5);
    // With a real face he says what he is saying, and when he has said it he waits.
    const says = head.length && p.talking ? WL.visage.saying(p.said?.text ?? "GOOD DAY TO YOU. WHAT WILL YOU HAVE?", p.said?.for ?? p.t % 4) : null;
    const s = p.t * 2.1 + seed, words = head.length ? (says ? clamp(says.aa + says.oh * 0.5) : 0) : talk * clamp(0.35 + 0.5 * Math.sin(p.t * 13.7) + 0.45 * Math.sin(p.t * 8.9 + 1)) * smooth(-0.75, -0.35, Math.sin(p.t * 1.35)), wink = (p.t * 0.29 + seed) % 1, blink = wink < 0.045 ? Math.sin(wink / 0.045 * Math.PI) : 0, a = stance(s, { look, near: close, talk: says?.over ? talk * 0.35 : talk, words, blink });
    const face = head.length ? { aa: says?.aa ?? 0, oh: says?.oh ?? 0, ee: says?.ee ?? 0, up: says?.up ?? 0, shut: Math.min(1, blink * 1.15), smile: close * (says && !says.over ? 0.22 : 0.5) } : null;
    // Turning round, they step round.
    const pace = p.t * 9; a.fl = [a.fl[0], a.fl[1] + Math.max(0, Math.sin(pace)) * 2.6 * step, a.fl[2]]; a.fr = [a.fr[0], a.fr[1] + Math.max(0, -Math.sin(pace)) * 2.6 * step, a.fr[2]];
    rig.pose(a, p.at, -p.yaw, p.height / 100, p.ground ?? (() => p.at[1]), M); return [{ bones: M, parts: [p.away < 170 ? near : far, ...head], cast: [far, ...head], face }];
  } };
};
if (WL.people) Object.assign(WL.people.figures, { innkeeper: figure(WL.mould("innkeeper", (fine) => innkeeper(fine, true)), RI, STANCE.innkeeper, 0.4, REAL), warden: figure(WL.mould("warden", (fine) => warden(fine, false, true)), RW, STANCE.warden, 2.7, GREY) });
WL.folk = { innkeeper, warden, R1, R2, STANCE, rig, face, hostHead, elfHead, skull, NAMES, B, all, between, outward, lock, brows, FIST, OPEN, shut, q3, mix3, cloth, hide, EYE, FACE, GOLD, gilt, EX, EZ, REST, figure, about, ringOf, legsOf, earAt, GREY };
});
