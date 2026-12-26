// The one under the sand: the great devil at the middle of the devil's mouth. It is one of
// the devils (devils.js) as far as its bones go, and twice the height; the rest of it is what
// the fire has made of it since. Load it after devils.js and before mouth.js.
"use strict";
window.WL = window.WL || {};
WL.part(() => {
const G = WL.geo, { clamp, mix, smooth, add, sub, mul, norm, cross, dice, noise, MAT } = G, { reach, Limbed, blend } = WL.clay, D = WL.devils, { devil, TORSO, BODY, HEAD, R, horn, on, all, HS } = D.clay, P0 = D.POSE, of = D.of, TAU = Math.PI * 2, n01 = (...p) => 0.5 + 0.5 * noise(...p);
const JET = [0.028, 0.012, 0.018], SLAG = [0.13, 0.03, 0.03], TOOTH = [0.72, 0.52, 0.32], FIRE = [1.55, 0.34, 0.025, 1], WHITE = [1.9, 0.95, 0.22, 1], glow = (k = 0.1) => [15, 0.07, k, 0];
/** A point on the front of it: so far round from the middle, so far up, and so far out from the hide. */
const skin = (a, y, out = 0) => { const d = [Math.sin(a), 0, -Math.cos(a)], c = [0, y, 1]; return add(c, mul(d, reach(TORSO, c, d, 30) + out)); };
const tyrant = (fine) => {
  const m = devil(fine), q = (n) => Math.max(3, Math.round(n / fine)), r = dice(404), hang = (x, y, z) => R.hang(x, y, z), kit = (m.kit.great = new Limbed()), put = (g, h) => kit.hung(g, h);
  // ---- The mouth in the front of it: from the breastbone to the belly, open, with the fire inside.
  const Y0 = 7, Y1 = 40, wide = (u) => 0.5 * Math.sin(Math.PI * clamp(u, 0, 1)) ** 0.72 * (0.82 + 0.36 * u), g = new G.Mesh();
  g.grid(q(56), q(22), (u, v) => { const s = (v - 0.5) * 2, y = mix(Y0, Y1, u); return skin(s * wide(u), y, 0.22 - 0.1 * s * s); }, { flip: false, col: (u, v) => { const s = Math.abs(v - 0.5) * 2, e = smooth(1, 0.35, s) * smooth(0, 0.1, u) * smooth(1, 0.9, u), h = n01(u * 9, v * 5, 2); const deep = e * (0.3 + 0.75 * h * h); return [mix(0.05, 1.25, deep), mix(0.003, 0.36, deep ** 2.1), mix(0.001, 0.035, deep ** 3), 1]; }, mat: glow(0.08) });
  put(g, hang); const lips = new G.Mesh(), teeth = new G.Mesh();
  for (const s of [-1, 1]) {
    lips.tube(Array.from({ length: 27 }, (_, i) => { const u = i / 26; return skin(s * (wide(u) + 0.045), mix(Y0 - 0.8, Y1 + 0.8, u), 0.1); }), (u, a) => (0.55 + 1.25 * Math.sin(Math.PI * u) ** 0.6) * (1 + 0.22 * (n01(u * 22, a * 1.3, s) - 0.5) + 0.12 * Math.sin(u * 60)), { sides: q(12), seg: q(110), uv: (u, v) => [v * 2, u * 9], col: (u, v) => [...mul(SLAG, 0.7 + 0.8 * n01(u * 20, v * 6)), 1], mat: [MAT.skin, 0.32, 0.4, 0] });
    for (let i = 0; i < 11; i++) { const u = 0.075 + (i + (s > 0 ? 0.5 : 0)) / 11 * 0.87, y = mix(Y0, Y1, u), w = wide(u), a = skin(s * (w + 0.05), y, 0.5), long = 0.36 + 0.5 * r(), tip = skin(s * w * (1 - long * 1.55), y - 0.9 - r() * 1.3, 1.5), mid = add(mul(add(a, tip), 0.5), [0, 0.45, -0.75]); horn(teeth, [a, mid, tip], 0.8 + 0.5 * r(), 0, q); }
  }
  put(lips, hang); for (let i = 0; i < teeth.count; i++) { const k = 0.7 + 0.5 * n01(i * 0.13, 1.5, 0.3); for (let j = 0; j < 3; j++) teeth.c[i * 4 + j] = JET[j] * 1.3 * k; } put(teeth, hang);
  // ---- Cracks all over it, that wander and part and stop.
  const cr = new G.Mesh(), crack = (at, a, y, da, dy, steps, w, deep = 0) => { const l = [at(a, y)]; for (let i = 0; i < steps; i++) { a += da * (0.6 + 0.8 * r()) + (r() - 0.5) * 0.1; y += dy * (0.6 + 0.8 * r()) + (r() - 0.5) * 1.1; l.push(at(a, y)); if (deep < 2 && r() < 0.24) crack(at, a, y, da * (r() < 0.5 ? -0.9 : 1.2) + (r() - 0.5) * 0.08, dy * (r() - 0.3) + (r() - 0.5) * 1.6, Math.ceil(steps * 0.5), w * 0.65, deep + 1); } if (l.length > 2) cr.tube(l, (u) => w * (0.35 + 0.9 * Math.sin(Math.PI * Math.min(1, 0.1 + u * 0.9))) * (0.7 + 0.6 * n01(u * 7, a * 5, 1)) + 0.02, { sides: q(6), seg: q(l.length * 5), col: (u) => (n01(u * 5, y, 2) > 0.62 ? WHITE : FIRE), mat: glow(0.08) }); };
  const front = (a, y) => skin(a, clamp(y, -10, 46), -0.12); for (let i = 0; i < 17; i++) { const s = i % 2 ? 1 : -1, y = mix(6, 43, i / 16); crack(front, s * (wide((y - Y0) / (Y1 - Y0)) * 1.0 + 0.12), y, s * 0.13, (r() - 0.4) * 1.2, 5 + Math.floor(r() * 7), 0.34); }
  for (let i = 0; i < 9; i++) crack(front, 2.3 + r() * 1.7, 4 + r() * 38, (r() - 0.5) * 0.2, 1.4 * (r() - 0.5), 7, 0.3);
  const limb = (s) => (a, y) => { const u = clamp(y), k = u < 0.5 ? u * 2 : (u - 0.5) * 2, c = u < 0.5 ? mul(add([s * 16.5, 40, 0.5], mul([s * 6.5, -16.5, 2], k)), 1) : add([s * 23, 23.5, 2.5], mul([s * 2, -17, -5], k)), d = [Math.sin(a), 0.05, -Math.cos(a)]; return add(c, mul(d, reach(BODY, c, d, 12) - 0.1)); };
  for (const s of [-1, 1]) for (let i = 0; i < 9; i++) { const y0 = 0.06 + i * 0.09; let a = r() * TAU, y = y0; const l = [], f = limb(s); for (let j = 0; j < 8; j++) { l.push(f(a, y)); a += (r() - 0.5) * 0.7; y += 0.026 + 0.02 * r(); } cr.tube(l, (u) => 0.3 * Math.sin(Math.PI * Math.min(1, 0.08 + u * 0.92)) + 0.02, { sides: q(6), seg: q(34), col: FIRE, mat: glow(0.08) }); }
  put(cr, hang);
  // ---- What it wears on its head: a pair of horns as thick as an arm that go out, round and forward, a crest of black glass, and tusks.
  const h = new G.Mesh(), hot = new G.Mesh(); for (const s of [-1, 1]) {
    const path = [[4.2, 3.6, 2.4], [10, 6.4, 7], [18, 5.6, 9.6], [24, 0.4, 6.4], [25.4, -6.2, -1.6], [22.4, -10.4, -9.6], [17.4, -11, -15.4]].map(([x, y, z]) => on([s * x, y, z])); horn(h, path, 4.3 * HS, 26, q, 0.75);
    horn(h, [[s * 5.2, -5.4, -3.6], [s * 8.4, -8.6, -6.4], [s * 8.6, -11.2, -11], [s * 6.4, -10.2, -15.4]].map(on), 1.35 * HS, 0, q);
    for (const [x, y, z, l, t] of [[1.6, 6.6, -1.6, 9.5, 0.12], [3.4, 6, 1, 7.4, 0.34], [4.6, 5, 3.8, 5.6, 0.5]]) { const b = on([s * x, y - 1.4, z]), e = add(b, [s * l * t, l, l * 0.34]); h.tube([b, add(b, [s * l * t * 0.35, l * 0.5, l * 0.1]), e], (u, a) => (1.5 * (1 - u) ** 0.8 + 0.04) * (1 + 0.24 * Math.cos(a * 4)), { sides: q(9), seg: q(14), uv: (u, v) => [v, u * 3], col: (u) => [...(u < 0.3 ? SLAG : JET), 1], mat: [MAT.leather, 0.16, 0, 0] }); }
    // The same fire up the grooves of the great pair.
    for (let i = 0; i < 4; i++) { const a0 = i * 1.6 + 0.4; hot.tube(Array.from({ length: 12 }, (_, j) => { const u = j / 11 * 0.5 + 0.02 * i, t = u * (path.length - 1), k = Math.min(path.length - 2, Math.floor(t)), c = [0, 1, 2].map((e) => mix(path[k][e], path[k + 1][e], t - k)), ax = norm(sub(path[k + 1], path[k])), p1 = norm(cross(ax, [0, 1, 0.2])), p2 = cross(ax, p1), a = a0 + Math.sin(j * 1.7 + i) * 0.3, w = 4.3 * HS * (1 - u) ** 0.75 * 0.99; return add(c, add(mul(p1, Math.cos(a) * w), mul(p2, Math.sin(a) * w))); }), (u) => 0.3 * (1 - u) + 0.04, { sides: q(5), seg: q(40), col: FIRE, mat: glow(0.07) }); }
    // A brow like a ledge, right down over the eye.
    h.tube([[s * 0.5, 0.6, -8.3], [s * 2.2, 1.15, -8.15], [s * 4.3, 2.0, -6.9], [s * 6.6, 3.7, -4.2], [s * 8.2, 5.6, -1.6]].map(on), (u, a) => 1.28 * Math.sin(Math.PI * (0.14 + 0.78 * u)) ** 0.7 * (1 + 0.18 * Math.cos(a * 3 + u * 8) + 0.12 * Math.sin(u * 40)), { sides: q(12), seg: q(40), uv: (u, v) => [v * 2, u * 5], col: (u, v) => [...mul(mix(0, 1, u) > 0.7 ? JET : SLAG, 0.6 + 0.6 * n01(u * 9, v * 7, 1)), 1], mat: [MAT.leather, 0.22, 0, 0] });
  } put(h, all("head")); put(hot, all("head"));
  // ---- And on its shoulders, plates of what the sand has turned into, with blades along them.
  for (const s of [-1, 1]) { const pl = new G.Mesh(); for (let k = 0; k < 3; k++) { const c = [s * (14.6 + k * 3.7), 43.4 - k * 4.2, 1 + k * 0.5], tilt = 0.35 + k * 0.42, C = Math.cos(tilt), S = Math.sin(tilt), W = 8.4 - k * 0.9; const at = (x, y, z) => add(c, [s * (x * C + y * S), -x * S + y * C, z]); pl.grid(q(12), q(34), (u, v) => { const a = v * TAU, q2 = u * W * (0.86 + 0.24 * n01(Math.cos(a) * 1.8 + k, Math.sin(a) * 1.8, s)), dome = 4.8 * Math.sqrt(Math.max(0, 1 - (u * 0.94) ** 2)) + 0.7 * (n01(Math.cos(a) * q2 * 0.4, Math.sin(a) * q2 * 0.4, k + 5) - 0.5); return at(Math.cos(a) * q2 * 0.9, dome, Math.sin(a) * q2 * 1.05); }, { wrap: true, flip: s > 0, pole: () => [s * S, C, 0], uv: (u, v) => [v * 5, u * 3], col: (u, v) => [...mul(u > 0.86 ? SLAG : JET, 0.8 + 0.7 * n01(u * 6, v * 9, k)), 1], mat: [MAT.leather, 0.14, 0, 0] });
      for (let i = 0; i < 3; i++) { const z = (i - 1) * W * 0.55, b = at(W * 0.35, 3.4, z), e = at(W * 0.75, 3.4 + (7.4 - k * 1.6) * (i === 1 ? 1.2 : 0.75), z * 1.35); pl.tube([b, mul(add(b, add(e, [0, -0.8, 0])), 0.5), e], (u, a) => (1.55 * (1 - u) ** 0.85 + 0.03) * (1 + 0.25 * Math.cos(a * 3)), { sides: q(9), seg: q(12), uv: (u, v) => [v, u * 2], col: (u) => [...(u < 0.2 ? SLAG : JET), 1], mat: [MAT.leather, 0.13, 0, 0] }); } } put(pl, (x, y, z) => { const w = smooth(47, 36, y); return R.hang(s * 17.5, 42.5 - w * 3.5, 0.5); }); }
  return m;
};

// ------------------------------------------------------------------ how it moves
const shift = (p, o) => { const e = { ...p }; for (const k in o) e[k] = add(p[k], o[k]); return e; };
const POSE = { ...P0,
  /** It wants something out of the sky: up as far as it goes, back, both hands open to it, and its other mouth open too. */
  call: (k, fixed, t) => { const a = smooth(0, 0.7, k), w = Math.sin(t * 2.6), j = fixed * Math.sin(t * 53) * 0.35; return of({ hip: [j, mix(-20, 2, a) + w * 0.6, mix(0, 6, a) + fixed * 3], tilt: [mix(0.1, -0.2, a) - fixed * 0.12, 0, w * 0.015], back: [mix(0, -0.2, a), 0, 0], chest: [mix(0, -0.26, a) - fixed * 0.1, 0, 0], head: [mix(-0.2, -0.3, a) + fixed * 0.35, w * 0.08 * (1 - fixed), 0], jaw: mix(0.2, 1.05, a), hr: [mix(9, 21, a) + j, mix(-14, 23, a) + w, mix(-14, -4, a) + fixed * 8], hl: [mix(-9, -21, a) + j, mix(-14, 23, a) - w, mix(-14, -4, a) + fixed * 8], er: [1, -0.3, 0.3], el: [-1, -0.3, 0.3], gr: [-0.2, -0.35, -0.8], gl: [0.2, -0.35, -0.8], dr: [0.35, 0.9, -0.1], dl: [-0.35, 0.9, -0.1] }); },
  /** And then it brings the whole of it down on him, with both arms. */
  hurl: (k) => { const s = smooth(0, 0.55, k); return of({ hip: [0, mix(2, -9, s), mix(8, -7, s)], tilt: [mix(-0.3, 0.42, s), 0, 0], back: [mix(-0.2, 0.2, s), 0, 0], chest: [mix(-0.34, 0.16, s), 0, 0], head: [mix(0.05, -0.55, s), 0, 0], jaw: 1.1, hr: [mix(21, 13, s), mix(23, -9, s), mix(2, -27, s)], hl: [mix(-21, -13, s), mix(23, -9, s), mix(2, -27, s)], er: [1, 0, 0.2], el: [-1, 0, 0.2], gr: [-0.3, mix(-0.3, -1, s), mix(-0.8, 0, s)], gl: [0.3, mix(-0.3, -1, s), mix(-0.8, 0, s)], dr: [0.1, mix(0.9, -0.2, s), -0.8], dl: [-0.1, mix(0.9, -0.2, s), -0.8] }); },
  /** He is no more than a handful to it. */
  grip: (u, w, t) => { const p = P0.grip(u, w, t); return { ...shift(p, { hip: [0, -5, -2], tilt: [0.16, 0, 0], hr: [2.5, -10.5, -4], hl: [-2.5, -7.5, -4], head: [-0.22, 0, 0] }) }; },
};
const stance = (v, T, t) => {
  const f = v.f, st = f.state, w = f.warning || 1.4; if (st === "warn" && f.throws) return POSE.call(clamp(T / Math.max(0.3, w - 0.5)), smooth(w - 0.44, w - 0.2, T), t); if ((st === "strike" || st === "recover") && f.throws) return st === "strike" ? POSE.hurl(clamp(T / 0.26)) : blend(POSE.hurl(1), POSE.swim(0.15, 0, 0, t), smooth(0.35, 1.1, T));
  if (st === "grip") return POSE.grip(v.held ?? 0, v.wrench ?? 0, t); return D.stance(v, T, t);
};
WL.tyrant = { ...D, make: WL.mould("tyrant", tyrant), POSE, stance, sand: true, KIT: [["great", "rings", "collar"]], SKIN: [[0.5, 0.95, 1.4]], CLOTH: [[1, 1, 1]], crown: [0, 104, -8], point: undefined, trail: [1.4, 0.4, 0.08],
  /** Where the fire gathers in each hand, and where the light of its other mouth comes from. */
  PALM: { handL: [-26.5, -5, -9], handR: [26.5, -5, -9] }, MAW: [0, 25, -11],
  lunge: (f, at, d) => (f.state === "grip" ? clamp(d - 24, -14, 20) : f.state === "strike" && !f.throws ? clamp(d - 27, 0, 9) * smooth(0, 0.26, at) : 0) };
});
