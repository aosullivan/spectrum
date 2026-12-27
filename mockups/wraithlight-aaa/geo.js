// Shapes. Everything in both scenes is built here out of code: no models, no
// scans, no bought textures. One idea does nearly all of it: `grid` bends a
// sheet into a tube, a cloak, a hat brim or a stone, and works out its normals.
"use strict";
window.WL = window.WL || {};
// A part is kept as well as run, so that forge.js can send it to another core and have
// shapes made there. A mould is a maker of shapes known by name: it looks first for one
// that has come back from there already, then for the promise of one, and makes it here if
// there is neither.
Object.assign(WL, { parts: [], moulds: {}, cast: new Map(), part: (f) => { WL.parts.push(f); f(); }, mould: (name, make) => { WL.moulds[name] = make; return (fine) => { const m = WL.cast.get(name + " " + fine); return m ? (WL.cast.delete(name + " " + fine), m) : WL.later?.(name, fine) ?? make(fine); }; } });
WL.part(() => {
const TAU = Math.PI * 2;
const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
const mix = (a, b, t) => a + (b - a) * t;
const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };
const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const mul = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
/** Math.hypot to the last bit, as Chrome works it out, and five times quicker: half of all the time here once went on it. */
const hyp = (x, y, z) => { x = Math.abs(x); y = Math.abs(y); z = Math.abs(z); const m = Math.max(x, y, z); if (m === 0) return 0; let n = x / m, s = n * n, c = 0, a, p; n = y / m; a = n * n; p = s + a; c = p - s - a; s = p; n = z / m; a = n * n - c; return Math.sqrt(s + a) * m; };
const len = (a) => hyp(a[0], a[1], a[2]);
const norm = (a) => { const l = len(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
const dice = (seed) => { let s = seed >>> 0 || 1; return () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };
const h3 = (x, y, z) => { let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(z, 1274126177); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
function noise(x, y, z = 0) {
  const X = Math.floor(x), Y = Math.floor(y), Z = Math.floor(z), f = (t) => t * t * (3 - 2 * t);
  const u = f(x - X), v = f(y - Y), w = f(z - Z), L = mix;
  return L(L(L(h3(X, Y, Z), h3(X + 1, Y, Z), u), L(h3(X, Y + 1, Z), h3(X + 1, Y + 1, Z), u), v), L(L(h3(X, Y, Z + 1), h3(X + 1, Y, Z + 1), u), L(h3(X, Y + 1, Z + 1), h3(X + 1, Y + 1, Z + 1), u), v), w) * 2 - 1;
}
const fbm = (x, y, z, o = 4) => { let a = 0.5, s = 0; for (let i = 0; i < o; i++) { s += a * noise(x, y, z); x = x * 2.03 + 7.1; y = y * 2.03 + 3.7; z = z * 2.03 + 1.3; a *= 0.5; } return s; };

/** What a surface is made of; the numbers are the ones shaders.js switches on. */
const MAT = { plain: 0, rock: 1, bark: 2, cloth: 3, gold: 4, hair: 5, wood: 6, crystal: 7, masonry: 8, iron: 9, glass: 10, leaf: 11, turf: 12, skin: 13, leather: 14, glow: 15 };

let planks = 0;
class Mesh {
  constructor() { this.p = []; this.n = []; this.u = []; this.c = []; this.m = []; this.i = []; }
  get count() { return this.p.length / 3; }
  vert(p, n, uv, c, m) { this.p.push(p[0], p[1], p[2]); this.n.push(n[0], n[1], n[2]); this.u.push(uv[0], uv[1]); this.c.push(c[0], c[1], c[2], c[3] ?? 1); this.m.push(m[0], m[1] ?? 0.8, m[2] ?? 0, m[3] ?? 0); return this.count - 1; }
  /** A sheet nu by nv, `at(u, v)` saying where each point goes. `col` and `mat` may be functions of u, v. */
  grid(nu, nv, at, o = {}) {
    const base = this.count, wrap = !!o.wrap, P = [];
    for (let i = 0; i <= nu; i++) for (let j = 0; j <= nv; j++) P.push(at(i / nu, j / nv));
    const id = (i, j) => i * (nv + 1) + j;
    // Said out at length, with no small lists made along the way: this is where most of the moor comes from.
    const { p: tp, n: tn, u: tu, c: tc, m: tm } = this, colour = typeof o.col === "function" ? o.col : null, matter = typeof o.mat === "function" ? o.mat : null, col0 = o.col ?? [1, 1, 1, 1], mat0 = o.mat ?? [0, 0.8, 0, 0];
    for (let i = 0; i <= nu; i++) for (let j = 0; j <= nv; j++) {
      const p = P[id(i, j)], a = P[id(Math.max(0, i - 1), j)], b = P[id(Math.min(nu, i + 1), j)];
      const c = wrap && j === 0 ? P[id(i, nv - 1)] : P[id(i, Math.max(0, j - 1))];
      const d = wrap && j === nv ? P[id(i, 1)] : P[id(i, Math.min(nv, j + 1))];
      const ex = b[0] - a[0], ey = b[1] - a[1], ez = b[2] - a[2], fx = d[0] - c[0], fy = d[1] - c[1], fz = d[2] - c[2], u = i / nu, v = j / nv;
      let nx = ey * fz - ez * fy, ny = ez * fx - ex * fz, nz = ex * fy - ey * fx, l = hyp(nx, ny, nz);
      if (l < 1e-9) { if (o.pole) { const q = o.pole(u, p); nx = q[0]; ny = q[1]; nz = q[2]; } else { nx = 0; ny = 1; nz = 0; } l = hyp(nx, ny, nz); }
      l ||= 1; nx /= l; ny /= l; nz /= l; if (o.flip) { nx *= -1; ny *= -1; nz *= -1; }
      const uv = o.uv ? o.uv(u, v) : null, k = colour ? colour(u, v, p) : col0, s = matter ? matter(u, v) : mat0;
      tp.push(p[0], p[1], p[2]); tn.push(nx, ny, nz); if (uv) tu.push(uv[0], uv[1]); else tu.push(u, v); tc.push(k[0], k[1], k[2], k[3] ?? 1); tm.push(s[0], s[1] ?? 0.8, s[2] ?? 0, s[3] ?? 0);
    }
    for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) {
      const a = base + id(i, j), b = base + id(i + 1, j), c = base + id(i + 1, j + 1), d = base + id(i, j + 1);
      if (o.flip) this.i.push(a, c, b, a, d, c); else this.i.push(a, b, c, a, c, d);
    }
    return this;
  }
  /** A pipe along a run of points, `r(u, angle)` thick. */
  tube(path, r, o = {}) {
    const N = path.length - 1, seg = o.seg ?? N, sides = o.sides ?? 10;
    const at = (u) => { const t = clamp(u) * N, k = Math.min(N - 1, Math.floor(t)), f = t - k; const g = (i) => path[clamp(i, 0, N)]; const [a, b, c, d] = [g(k - 1), g(k), g(k + 1), g(k + 2)];
      return [0, 1, 2].map((q) => 0.5 * (2 * b[q] + (c[q] - a[q]) * f + (2 * a[q] - 5 * b[q] + 4 * c[q] - d[q]) * f * f + (3 * b[q] - a[q] - 3 * c[q] + d[q]) * f * f * f)); };
    const F = []; let side = null;
    for (let i = 0; i <= seg; i++) {
      const u = i / seg, p = at(u), t = norm(sub(at(Math.min(1, u + 0.01)), at(Math.max(0, u - 0.01))));
      if (!side) side = norm(cross(Math.abs(t[1]) > 0.9 ? [0, 0, 1] : [0, 1, 0], t)); else side = norm(sub(side, mul(t, dot(side, t))));
      F.push([p, side, cross(t, side)]);
    }
    const rf = typeof r === "function" ? r : () => r;
    return this.grid(seg, sides, (u, v) => { const [p, s, b] = F[Math.round(u * seg)], a = v * TAU, q = rf(u, a); return add(p, add(mul(s, Math.cos(a) * q), mul(b, Math.sin(a) * q))); }, { wrap: true, flip: true, ...o });
  }
  /**
   * A box with its edges taken off a little, so that they catch the light. For the photographs in surfaces.js, timber has its grain
   * along the longer side of every face and no two boards out of the same plank, and `wall` is stone laid in courses, on whatever
   * faces have room for some. Those are 1 and 5 in the third number of the material.
   */
  box(x0, y0, z0, x1, y1, z1, o = {}) {
    const col = o.col ?? [1, 1, 1, 1], mat = o.mat ?? [MAT.masonry, 0.9, 0, 0], tp = o.taper ?? 0, wood = mat[0] === MAT.wood;
    const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, k = 1 - tp;
    const b = [[x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1]], t = [[x0, y1, z0], [x1, y1, z0], [x1, y1, z1], [x0, y1, z1]].map((p) => [cx + (p[0] - cx) * k, p[1], cz + (p[2] - cz) * k]);
    const quad = (a, b2, c, d) => { const n = norm(cross(sub(b2, a), sub(d, a))); const L = len(sub(b2, a)), H = len(sub(d, a)), M = wood ? [mat[0], mat[1], mat[2] || 1, mat[3]] : o.wall && L > 12 && H > 12 ? [mat[0], mat[1], 5, mat[3]] : mat, x = wood ? h3(planks, 1, 7) * 34 : 0, y = wood ? h3(planks++, 2, 7) * 34 : 0, uv = (s, t) => (wood && L > H ? [t + x, s + y] : [s + x, t + y]); const s = this.vert(a, n, uv(0, 0), col, M); this.vert(b2, n, uv(L, 0), col, M); this.vert(c, n, uv(L, H), col, M); this.vert(d, n, uv(0, H), col, M); this.i.push(s, s + 1, s + 2, s, s + 2, s + 3); };
    quad(b[1], b[0], t[0], t[1]); quad(b[2], b[1], t[1], t[2]); quad(b[3], b[2], t[2], t[3]); quad(b[0], b[3], t[3], t[0]); quad(t[3], t[2], t[1], t[0]);
    if (o.under) quad(b[0], b[1], b[2], b[3]);
    return this;
  }
  /** A lump of stone: a many-sided block with its corners worn, then roughened. */
  rock(seed, o = {}) {
    const r = dice(seed), { at = [0, 0, 0], size = [1, 1, 1], n = 40, planes = 14, wear = 12, rough = 0.05, col = [0.5, 0.5, 0.5, 1], box = true, turn = 0, mat = [MAT.rock, 0.9, 0, 0], taper = 0 } = o;
    const pl = [];
    if (box) for (const [x, y, z] of [[1, 0, 0], [-1, 0, 0], [0, 0, 1], [0, 0, -1], [0, 1, 0], [0, -1, 0]]) pl.push([norm([x + (r() - 0.5) * 0.16, y + (r() - 0.5) * 0.16 + (y === 0 ? taper : 0), z + (r() - 0.5) * 0.16]), 1]);
    for (let i = 0; i < planes; i++) { const a = r() * TAU, y = r() * 1.9 - 0.9, q = Math.sqrt(Math.max(0, 1 - y * y)); pl.push([norm([Math.cos(a) * q, y, Math.sin(a) * q]), box ? 1.12 + r() * 0.42 : 0.78 + r() * 0.3]); }
    const [ct, st] = [Math.cos(turn), Math.sin(turn)], big = Math.max(...size);
    return this.grid(n, Math.round(n * 1.5), (u, v) => {
      const th = u * Math.PI, ph = v * TAU, d = [Math.sin(th) * Math.cos(ph), Math.cos(th), Math.sin(th) * Math.sin(ph)];
      let s = 0; for (const [q, w] of pl) { const k = dot(q, d) / w; if (k > 0) s += Math.pow(k, wear); }
      const R = 1 / Math.pow(s, 1 / wear); let p = [d[0] * R * size[0], d[1] * R * size[1], d[2] * R * size[2]];
      const f = 3.2 / big, k = fbm(p[0] * f + seed, p[1] * f, p[2] * f, 5), c = Math.abs(noise(p[0] * f * 1.7, p[1] * f * 0.8 + seed, p[2] * f * 1.7));
      const e = (k * rough * 2.4 - Math.max(0, 0.12 - c) * rough * 5) * big; p = [p[0] + d[0] * e, p[1] + d[1] * e * 0.5, p[2] + d[2] * e];
      return [at[0] + p[0] * ct + p[2] * st, at[1] + p[1], at[2] - p[0] * st + p[2] * ct];
    }, { wrap: true, flip: true, col, mat, pole: (u) => [0, u < 0.5 ? -1 : 1, 0] });
  }
  merge(o, at = [0, 0, 0], k = 1, turn = 0) {
    const base = this.count, c = Math.cos(turn), s = Math.sin(turn);
    for (let i = 0, n = o.count * 3; i < n; i += 3) { const x = o.p[i] * k, y = o.p[i + 1] * k, z = o.p[i + 2] * k, a = o.n[i], b = o.n[i + 1], d = o.n[i + 2]; this.p.push(at[0] + x * c + z * s, at[1] + y, at[2] - x * s + z * c); this.n.push(a * c + d * s, b, -a * s + d * c); }
    for (const q of o.u) this.u.push(q); for (const q of o.c) this.c.push(q); for (const q of o.m) this.m.push(q); for (const q of o.i) this.i.push(q + base);
    return this;
  }
}

// ---------------------------------------------------------------- the mage

/**
 * From behind, in hundredths of his height, facing -z: a drooping hat, white
 * hair, a cape edged in gold over a cloak to the ground, a satchel, and the staff.
 * Colours and proportions follow lib/rpg/hero.ts.
 */
function mage() {
  const m = new Mesh(), r = dice(7);
  const blue = (k = 1) => [0.062 * k, 0.12 * k, 0.33 * k], gold = [1, 0.66, 0.18, 1];
  const S = 1; // swing of the cloak, taken from the wind in the shader
  // How the cloth is gathered: a few deep pleats, never two alike.
  const pleat = (a, y, seed, n) => { let s = 0; for (let k = 0; k < n; k++) { const f = 5 + k * 3 + Math.floor(h3(seed, k, 1) * 3), w = 1 - Math.abs(Math.sin(a * f * 0.5 + h3(seed, k, 2) * TAU + Math.sin(y * 0.055 + k * 1.7) * 0.7)); s += Math.pow(w, 1.35) * (k ? 0.42 : 0.62); } return s - 0.42; };
  const R = (y) => y > 60 ? mix(12.4, 8.2, (y - 60) / 10) : y > 34 ? mix(14.6, 12.4, (y - 34) / 26) : mix(23.5, 14.6, Math.pow(y / 34, 0.72));
  const cloak = (u, v, out = 0) => {
    const a = v * TAU, hem = 3.4 + 1.5 * Math.sin(a * 3 + 1) * 0.6 + noise(Math.cos(a) * 2, Math.sin(a) * 2, 4) * 1.2, y = mix(70, hem, u);
    const low = smooth(64, 4, y), k = R(y) + pleat(a, y, 11, 4) * mix(1.4, 6.6, Math.pow(low, 0.9)) + noise(a * 3, y * 0.12, 2) * 0.35 + out;
    const back = Math.max(0, Math.sin(a)); // +z is toward the eye
    return [Math.cos(a) * k * 1.02 - low * low * 2.6, y + back * low * -1.2, Math.sin(a) * k * 0.86 + low * low * (2.5 + back * 4.5)];
  };
  m.grid(90, 220, (u, v) => cloak(u, v), { wrap: true, flip: false, uv: (u, v) => [v * 26, u * 14], mat: (u) => [u > 0.945 ? MAT.gold : MAT.cloth, u > 0.945 ? 0.42 : 0.86, 0, Math.pow(u, 1.6) * 0.9],
    col: (u, v, p) => u > 0.945 ? gold : [...blue(mix(1.05, 0.72, smooth(0.55, 0.95, u)) * (0.92 + 0.16 * noise(p[0] * 0.2, p[1] * 0.12, p[2] * 0.2))), mix(0.42, 1, clamp((pleat(v * TAU, p[1], 11, 4) + 0.42) * 1.1)) * mix(0.45, 1, smooth(0.2, 0.42, u))] });
  // A second, thinner line of gold above the hem.
  m.grid(3, 220, (u, v) => cloak(0.905 + u * 0.012, v, 0.12), { wrap: true, uv: (u, v) => [v * 26, u], mat: [MAT.gold, 0.42, 0, 0.78], col: gold });
  // The lining, seen under the hem.
  m.grid(24, 120, (u, v) => { const p = cloak(0.55 + u * 0.45, v, -0.5); return p; }, { wrap: true, flip: true, mat: (u) => [MAT.cloth, 0.9, 0, Math.pow(0.55 + u * 0.45, 1.6) * 0.9], col: [0.03, 0.05, 0.16, 0.6] });
  // The cape: longest in the middle of his back, where the gold comes to a point.
  const cape = (u, v) => {
    const a = v * TAU, back = Math.max(0, Math.sin(a)), end = 55.5 - Math.pow(back, 2.2) * 9 + Math.abs(Math.cos(a)) * 1.6, y = mix(74.5, end, u), q = (74.5 - y) / 20;
    const k = 5.6 + 11.4 * Math.pow(clamp(q), 0.5) + 1.4 * q + (Math.pow(1 - Math.abs(Math.sin(a * 6.5 + 0.4 + Math.sin(a * 3) * 0.5)), 1.6) - 0.35) * 2.3 * Math.pow(u, 1.2) + (Math.pow(1 - Math.abs(Math.sin(a * 11 + 2)), 2) - 0.3) * 0.9 * u;
    return [Math.cos(a) * k * 1.13, y + noise(a * 2, u * 3, 8) * 0.4, Math.sin(a) * k * 0.92 + 0.4];
  };
  m.grid(44, 160, cape, { wrap: true, uv: (u, v) => [v * 24, u * 8], mat: (u) => [u > 0.9 ? MAT.gold : MAT.cloth, u > 0.9 ? 0.42 : 0.84, 0, u * u * 0.14], col: (u, v, p) => u > 0.9 ? gold : [...blue(1.25 + 0.2 * noise(p[0] * 0.3, p[1] * 0.3, 1)), mix(1, 0.5 + 0.62 * Math.pow(1 - Math.abs(Math.sin(v * TAU * 6.5 + 0.4 + Math.sin(v * TAU * 3) * 0.5)), 1.1), smooth(0.1, 0.6, u)) * mix(0.6, 1, smooth(0, 0.3, u))] });
  m.grid(4, 160, (u, v) => { const p = cape(1 - u * 0.02, v), q = norm([p[0], 0, p[2]]); return add(p, mul(q, -0.7 * u)); }, { wrap: true, mat: [MAT.gold, 0.4, 0, 0.14], col: gold });
  // Collar.
  m.tube([[0, 73, 0], [0, 75.5, 0.2], [0, 77.5, 0.4]], (u, a) => 6.4 + u * 1.1 + Math.sin(a * 5) * 0.2, { sides: 40, seg: 6, col: [...blue(1.1), 0.8], mat: [MAT.cloth, 0.85, 0, 0] });
  // Head, for what shows of it under the brim.
  m.grid(18, 28, (u, v) => { const a = v * TAU, t = u * Math.PI; return [Math.sin(t) * Math.cos(a) * 7, 76 + Math.cos(t) * 6, Math.sin(t) * Math.sin(a) * 7.6]; }, { wrap: true, flip: false, col: [0.62, 0.6, 0.6, 0.7], mat: [MAT.hair, 0.6, 0, 0], pole: () => [0, 1, 0] });
  // White hair to between his shoulders, a few hundred locks of it.
  for (let i = 0; i < 420; i++) {
    const a = mix(-0.35, Math.PI + 0.35, r()), out = 0.6 + r() * 1.7, x = Math.cos(a) * 7.4, z = Math.sin(a) * 7.6, drop = 14 + r() * 12 + Math.sin(a) * 5, w = (r() - 0.5) * 2.6, k = Math.max(0, Math.sin(a));
    const path = []; for (let q = 0; q <= 7; q++) { const t = q / 7, y = 79.9 - t * drop, wide = 1 + smooth(0, 0.45, t) * 0.2 - smooth(0.45, 1, t) * 0.62, over = y < 74 ? Math.pow((74 - y) / 20, 0.55) * 8.8 * k : 0; path.push([x * wide + w * t + Math.sin(t * 7 + i) * 0.45, y, z * (1 + t * 0.12) + over + out * (0.4 + t * 0.6) + Math.sin(t * 6 + i * 2.1) * 0.3]); }
    const shade = 0.72 + r() * 0.34; m.tube(path, (u) => (0.62 + 0.3 * Math.sin(i)) * (1 - Math.pow(u, 2.2)) + 0.04, { sides: 5, seg: 12, uv: (u, v) => [v * 2 + i, u * 6], col: (u) => [shade, shade * 0.98, shade * 0.96, 0.62 + 0.38 * smooth(0.1, 0.5, u)], mat: (u) => [MAT.hair, 0.5, 0, u * u * 0.12] });
  }
  // The brim: it has been rained on.
  const brim = (q, a) => { const w = Math.sin(a * 2 + 0.6) * 1.5 + Math.sin(a * 3 - 0.8) * 1.1 + Math.cos(a) * 1.2; const rr = q * (20.5 + Math.sin(a * 2 - 0.4) * 0.8); return [Math.cos(a) * rr, 81.6 - Math.pow(q, 2) * 2.6 + w * q * q + noise(Math.cos(a) * q * 3, Math.sin(a) * q * 3, 5) * 0.5, Math.sin(a) * rr * 0.94 + 0.6]; };
  m.grid(40, 110, (u, v) => { const a = v * TAU, top = u < 0.5, q = mix(0.36, 1, top ? u * 2 : 2 - u * 2), p = brim(q, a), e = Math.sqrt(Math.max(0, 1 - Math.pow(clamp((q - 0.9) / 0.1), 2))) * 0.42; return [p[0], p[1] + (top ? e : -e), p[2]]; },
    { wrap: true, flip: false, uv: (u, v) => [v * 22, u * 8], col: (u) => [...blue(u < 0.5 ? 1.18 : 0.7), u < 0.5 ? mix(0.6, 1, smooth(0, 0.16, u)) : 0.6], mat: [MAT.cloth, 0.88, 0, 0.02] });
  // And the point, that has given up.
  const spine = [[0, 80.5, 0.6], [0.8, 86, 0.7], [1.8, 91, 0.6], [0.8, 95.4, 1.2], [-3.2, 97.6, 2.6], [-8, 96.4, 4.2], [-11.8, 92.6, 5.2], [-13.4, 88.6, 5.4]];
  m.tube(spine, (u, a) => { const b = [8.9, 7.9, 6.7, 5.4, 4.1, 2.9, 1.7, 0.35], t = u * 7, k = Math.min(6, Math.floor(t)), q = mix(b[k], b[k + 1], t - k); return q * (1 + 0.05 * Math.sin(u * 46 + Math.sin(a * 2 + 1) * 2.6) * smooth(0.12, 0.4, u) + 0.05 * Math.sin(a * 3 + u * 6) + 0.03 * noise(Math.cos(a) * 3, u * 14, Math.sin(a) * 3)); },
    { sides: 60, seg: 100, uv: (u, v) => [v * 14, u * 16], col: (u, v, p) => [...blue(1.16 + 0.25 * noise(p[0] * 0.3, p[1] * 0.3, p[2] * 0.3)), mix(0.72, 1, smooth(0, 0.14, u))], mat: [MAT.cloth, 0.88, 0, 0.03] });
  m.tube(Array.from({ length: 3 }, (_, i) => [0.1 + i * 0.15, 82.2 + i * 1.5, 0.62]), (u, a) => 9.25 - u * 0.45 + 0.25 * Math.sin(u * Math.PI), { sides: 60, seg: 8, uv: (u, v) => [v * 26, u], col: gold, mat: [MAT.gold, 0.38, 0, 0] });
  // Sleeves: the staff arm held out from his side, the other lost in the cloak.
  const cuff = (path, w) => {
    m.tube(path, (u, a) => mix(w * 0.98, w * 0.86, smooth(0, 0.45, u)) + smooth(0.5, 1, u) * w * 0.55 + 0.32 * Math.sin(a * 4 + u * 9) + 0.42 * Math.sin(u * 26 + Math.sin(a) * 2) * smooth(0.2, 0.5, u) * (1 - smooth(0.75, 0.9, u)), { sides: 36, seg: 48, uv: (u, v) => [v * 10, u * 10], col: (u) => u > 0.93 ? gold : [...blue(1.1), mix(0.7, 1, smooth(0, 0.3, u))], mat: (u) => [u > 0.93 ? MAT.gold : MAT.cloth, u > 0.93 ? 0.4 : 0.86, 0, u * u * 0.05] });
    const e = path[path.length - 1], f = path[path.length - 2], d = norm(sub(e, f)); m.tube([e, sub(e, mul(d, 3)), sub(e, mul(d, 6))], (u) => w * 1.36 - u * w * 0.5, { sides: 24, seg: 4, flip: false, col: [0.02, 0.03, 0.1, 0.5], mat: [MAT.cloth, 0.9, 0, 0] });
  };
  cuff([[7, 62, -0.5], [13.5, 58.5, -0.4], [19.4, 53.2, -1.6], [23, 52.2, -5.6]], 4.9);
  cuff([[-7, 62, -0.5], [-13.2, 56.5, 0], [-16.8, 47.5, -2], [-13.8, 41.5, -8]], 4.9);
  // The hand on the staff.
  const hx = 25.1, hy = 52.6, hz = -8.4, skin = [0.6, 0.36, 0.25, 0.9], sk = [MAT.skin, 0.6, 0, 0];
  m.tube([[23.4, 52.4, -5], [24.2, 52.5, -7.4]], 2.1, { sides: 12, seg: 4, col: skin, mat: sk });
  for (let f = 0; f < 4; f++) { const y = hy + 2.1 - f * 1.35; m.tube([[hx - 1.6, y, hz + 1.7], [hx + 0.4, y + 0.1, hz + 2.2], [hx + 2, y, hz + 0.9], [hx + 1.6, y - 0.1, hz - 1], [hx - 0.2, y - 0.1, hz - 1.7]], (u) => 0.74 - u * 0.14, { sides: 8, seg: 14, col: skin, mat: sk }); }
  m.tube([[hx - 1.8, hy + 1, hz + 0.8], [hx - 1.5, hy + 2.4, hz - 0.6], [hx - 0.4, hy + 3.1, hz - 1.7]], 0.72, { sides: 8, seg: 8, col: skin, mat: sk });
  // A satchel on his hip, and its strap over the other shoulder.
  const bag = new Mesh(), hide = [0.2, 0.095, 0.045, 1], lm = [MAT.leather, 0.62, 0, 0.1];
  const sup = (u, v, sx, sy, sz, e) => { const t = u * Math.PI, a = v * TAU, w = (q) => Math.sign(q) * Math.pow(Math.abs(q), e); return [w(Math.sin(t)) * w(Math.cos(a)) * sx, w(Math.cos(t)) * sy, w(Math.sin(t)) * w(Math.sin(a)) * sz]; };
  bag.grid(26, 48, (u, v) => sup(u, v, 6.2, 5.6, 2.5, 0.42), { wrap: true, uv: (u, v) => [v * 4, u * 2], col: hide, mat: lm, pole: (u) => [0, u < 0.5 ? 1 : -1, 0] });
  bag.grid(14, 20, (u, v) => { const x = (v - 0.5) * 12.8, y = 5.7 - u * 7.4 - Math.pow(Math.abs(v - 0.5) * 2, 3) * -1.4 * u; return [x, y, 2.55 + Math.sin(u * 2.4) * 0.6]; }, { uv: (u, v) => [v * 3, u * 2], flip: true, col: [0.25, 0.12, 0.055, 1], mat: lm });
  bag.box(-1, -3, 2.9, 1, -1, 3.7, { col: gold, mat: [MAT.gold, 0.4, 0, 0.1] });
  m.merge(bag, [-14.6, 38.5, 13.2], 1, -0.62);
  const strap = [[13.6, 60, 8.6], [8, 54, 12.8], [0, 47.5, 14.5], [-7, 42.5, 15.4], [-11.4, 43.4, 14.9]];
  m.grid(40, 4, (u, v) => { const t = u * 4, k = Math.min(3, Math.floor(t)), f = t - k, q = add(mul(strap[k], 1 - f), mul(strap[k + 1], f)); return [q[0] + (v - 0.5) * 0.9, q[1] + (v - 0.5) * 1.8, q[2] + 0.35]; }, { flip: true, uv: (u, v) => [u * 9, v], col: hide, mat: lm });
  // The staff: a limb of something old, with a stone held in the end of it.
  const st = [[25.3, 0.5, -7.6], [25.6, 18, -8.2], [24.9, 36, -8.6], [25.2, 52, -8.4], [25.7, 68, -8.2], [25, 84, -8.4], [25.3, 93, -8.4]];
  m.tube(st, (u, a) => 1.12 + 0.16 * Math.sin(a * 3 + u * 40) + 0.2 * noise(u * 34, Math.cos(a), Math.sin(a)) + smooth(0.86, 1, u) * 0.6, { sides: 16, seg: 150, uv: (u, v) => [v * 2, u * 26], col: [0.27, 0.15, 0.07, 1], mat: [MAT.wood, 0.7, 0, 0] });
  for (const y of [47, 57.5, 88]) m.tube([[25.2, y, -8.4], [25.3, y + 1.6, -8.4]], (u) => 1.55 + 0.25 * Math.sin(u * Math.PI), { sides: 18, seg: 6, col: gold, mat: [MAT.gold, 0.36, 0, 0] });
  for (let i = 0; i < 4; i++) { const a = i / 4 * TAU + 0.5, c = Math.cos(a), s = Math.sin(a); m.tube([[25.3 + c * 0.8, 91.5, -8.4 + s * 0.8], [25.3 + c * 3.1, 95, -8.4 + s * 3.1], [25.3 + c * 3.5, 99.5, -8.4 + s * 3.5], [25.3 + c * 1.9, 104 + (i % 2), -8.4 + s * 1.9]], (u) => 0.78 * (1 - u * 0.82), { sides: 8, seg: 18, uv: (u, v) => [v, u * 6], col: [0.24, 0.13, 0.06, 1], mat: [MAT.wood, 0.66, 0, 0] }); }
  const cr = new Mesh(); cr.grid(4, 6, (u, v) => { const y = [-5.2, -2.6, 2, 3.4, 6][Math.round(u * 4)], q = [0, 2.1, 2.3, 1.7, 0][Math.round(u * 4)], a = v * TAU; return [Math.cos(a) * q, y, Math.sin(a) * q]; }, { wrap: true, flip: true, col: [0.25, 0.95, 1, 1], mat: [MAT.crystal, 0.1, 1, 0], pole: (u) => [0, u < 0.5 ? -1 : 1, 0] });
  m.merge(cr, [25.3, 98.6, -8.4]);
  m.tip = [25.3, 98.6, -8.4];
  return m;
}

// ---------------------------------------------------------------- the woods

/** A bare old tree, one unit tall. `fine` is how much of the small stuff to make. */
function gnarled(seed, o = {}) {
  const { fine = 3, sides = 12, spread = 1, lean = 0.12, leaf = 0, leafCol = [0.3, 0.35, 0.05] } = o, m = new Mesh(), r = dice(seed), tips = [];
  const col = (k) => (u, v) => [0.2 * k, 0.145 * k, 0.115 * k, 1];
  const limb = (p, d, L, R, depth) => {
    const n = Math.max(3, Math.round(9 - depth * 1.5)), path = [p]; let q = p, dir = d; const knee = 0.34 + depth * 0.1;
    for (let i = 0; i < n; i++) { dir = norm([dir[0] + (r() - 0.5) * knee * 2, dir[1] + (r() - 0.5) * knee + (depth ? 0.1 : 0.12), dir[2] + (r() - 0.5) * knee * 2]); q = add(q, mul(dir, L / n)); path.push(q); }
    const end = depth >= fine ? 0.12 : 0.42, ph = r() * 9;
    m.tube(path, (u, a) => { let k = R * mix(1, end, Math.pow(u, 0.8)); if (!depth) { const f = Math.pow(1 - clamp(u * 3.4), 2.4); k *= 1 + f * (0.9 + 0.75 * Math.pow(Math.abs(Math.sin(a * 2.5 + ph)), 2)) + 0.16 * Math.sin(a * 5 + u * 7 + ph) + 0.1 * Math.sin(a * 3 - u * 11); } else if (depth < 2) k *= 1 + 0.1 * Math.sin(a * 3 + u * 9 + ph); return k; },
      { sides: Math.max(4, Math.round(sides / (1 + depth * 0.7))), seg: n * (depth === 0 && fine > 2 ? 4 : fine > 2 ? 2 : 1), uv: (u, v) => [v * Math.max(1, Math.round(R * 90)), u * L * 7], col: col(depth ? 0.94 : 1), mat: (u) => [MAT.bark, 0.92, 0, depth ? 0.02 * depth * depth : 0] });
    if (depth >= fine) { tips.push([path, R]); return; }
    const kids = depth === 0 ? 5 + Math.floor(r() * 2) : 3 + Math.floor(r() * 2);
    for (let i = 0; i < kids; i++) {
      const t = depth === 0 ? 0.42 + 0.58 * (i + r() * 0.6) / kids : 0.25 + 0.75 * (i + r() * 0.8) / kids, k = clamp(Math.floor(t * n), 0, n - 1), f = clamp(t * n - k), at = add(mul(path[k], 1 - f), mul(path[k + 1], f)), a = i * 2.4 + r() * 1.4, up = depth === 0 ? 0.35 + r() * 0.5 : r() * 0.7 - 0.12;
      const out = norm(add(mul([Math.cos(a) * spread, up, Math.sin(a) * spread], 1), mul(dir, 0.35)));
      limb(at, out, L * (depth === 0 ? 0.62 : 0.6) * (0.65 + r() * 0.5), R * mix(1, end, t) * (0.5 + r() * 0.16), depth + 1);
    }
  };
  limb([0, -0.05, 0], norm([(r() - 0.5) * lean * 3, 1, (r() - 0.5) * lean * 3]), 0.58, o.girth ?? 0.052, 0);
  if (leaf) for (const [path] of tips) for (let i = 0; i < leaf; i++) {
    const q = path[1 + Math.floor(r() * (path.length - 1))], p = add(q, [(r() - 0.5) * 0.09, (r() - 0.5) * 0.07, (r() - 0.5) * 0.09]), a = r() * TAU, t = (r() - 0.5) * 1.8, s = 0.011 + r() * 0.009;
    const x = [Math.cos(a) * s, Math.sin(t) * s, Math.sin(a) * s], y = norm(cross(x, [0.3, 1, 0.2])), n = norm(add(norm(cross(x, y)), mul(norm(sub(p, [0, 0.6, 0])), 1.4))), k = 0.7 + r() * 0.6, c = [leafCol[0] * k, leafCol[1] * k, leafCol[2] * k, 0.65 + 0.35 * r()], M = [MAT.leaf, 0.7, 0, 0.12];
    const b = m.vert(sub(p, mul(x, 1.3)), n, [0, 0], c, M); m.vert(add(p, mul(y, s * 0.75)), n, [0, 1], c, M); m.vert(add(p, mul(x, 1.3)), n, [1, 1], c, M); m.vert(sub(p, mul(y, s * 0.75)), n, [1, 0], c, M); m.i.push(b, b + 1, b + 2, b, b + 2, b + 3);
  }
  let top = 0; for (let i = 1; i < m.p.length; i += 3) top = Math.max(top, m.p[i]); for (let i = 0; i < m.p.length; i++) m.p[i] /= top;
  return m;
}

/** Firs, dead or living, a unit tall. */
function fir(seed, live, fine = 2) {
  const m = new Mesh(), r = dice(seed), bark = [0.17, 0.125, 0.105, 1];
  m.tube([[0, -0.04, 0], [0.012, 0.35, 0.008], [-0.006, 0.7, 0], [0, 1, 0]], (u) => 0.026 * (1 - u) + 0.0015 + 0.02 * Math.pow(1 - clamp(u * 9), 2), { sides: 8, seg: 14, uv: (u, v) => [v * 3, u * 9], col: bark, mat: [MAT.bark, 0.9, 0, 0] });
  const tiers = fine > 1 ? 58 : 26;
  for (let i = 0; i < tiers; i++) {
    const t = i / tiers, y = 0.16 + t * 0.82, a = i * 2.399 + r(), L = (live ? 0.24 : 0.17) * Math.pow(1 - t, 0.75) * (0.7 + r() * 0.5) + 0.012, e = [Math.cos(a) * L, y - L * (live ? 0.42 : 0.2) + r() * 0.02, Math.sin(a) * L];
    if (!live && r() < 0.3) continue;
    m.tube([[0, y, 0], mul(add([0, y, 0], e), 0.5), e], (u) => 0.0052 * (1 - u * 0.85) * (1.1 - t * 0.6), { sides: 4, seg: 4, uv: (u, v) => [v, u * 3], col: bark, mat: [MAT.bark, 0.9, 0, 0.05] });
    if (live) for (let k = 0; k < (fine > 1 ? 7 : 3); k++) { const f = 0.25 + k * (fine > 1 ? 0.125 : 0.3), p = [e[0] * f, y + (e[1] - y) * f, e[2] * f], s = (0.062 * (1 - t * 0.6)) * (1.15 - f * 0.4), side = [-Math.sin(a) * s, -s * 0.5, Math.cos(a) * s], fw = [Math.cos(a) * s * 1.2, -s * 0.35, Math.sin(a) * s * 1.2], c = [0.03, 0.075 + r() * 0.02, 0.045, 0.7], M = [MAT.leaf, 0.8, 0, 0.05], n = norm([Math.cos(a) * 0.5, 0.85, Math.sin(a) * 0.5]);
      const b = m.vert(p, n, [0, 0], c, M); m.vert(add(p, side), n, [0, 0], c, M); m.vert(add(p, fw), n, [0, 0], c, M); m.vert(sub(p, [side[0], -side[1], side[2]]), n, [0, 0], c, M); m.i.push(b, b + 1, b + 2, b, b + 2, b + 3); }
  }
  return m;
}

/** A tuft of heather: woody stems, and a spike of small bells on each. */
function heather(seed, fine = true, tint = [1, 1, 1]) {
  const m = new Mesh(), r = dice(seed), n = fine ? 46 : 40;
  for (let i = 0; i < n; i++) {
    const a = r() * TAU, q = Math.sqrt(r()), l = 0.62 + r() * 0.4 - q * 0.16, tip = [Math.cos(a) * q * 0.86, l, Math.sin(a) * q * 0.86], foot = [tip[0] * 0.3, -0.06, tip[2] * 0.3], mid = [tip[0] * 0.7, l * 0.52, tip[2] * 0.7];
    if (fine) m.tube([foot, mid, tip], (u) => 0.018 * (1 - u * 0.6), { sides: 3, seg: 2, col: [0.1, 0.085, 0.05, 0.5], mat: [MAT.plain, 0.9, 0, 0.3] });
    const bells = fine ? 9 : 5, hue = r();
    for (let k = 0; k < bells; k++) {
      const f = fine ? 0.34 + 0.66 * k / (bells - 1) : 0.42 + 0.58 * k / (bells - 1), p = [mix(foot[0], tip[0], f), l * f, mix(foot[2], tip[2], f)], s = (fine ? 0.05 : 0.058) * (1.15 - f * 0.45) * (0.8 + r() * 0.4), o2 = fine ? [(r() - 0.5) * 0.06, 0, (r() - 0.5) * 0.06] : [0, 0, 0], c0 = f < 0.52 ? [0.075, 0.12, 0.045] : hue < 0.62 ? [0.21, 0.055, 0.25] : hue < 0.88 ? [0.3, 0.1, 0.32] : [0.13, 0.05, 0.24], c = [...c0.map((x, j) => x * (f < 0.52 ? 1 : tint[j]) * (0.75 + r() * 0.5)), mix(0.4, 1, f)];
      const at = add(p, o2), nn = norm([tip[0] * 0.8, 0.9, tip[2] * 0.8]), M = [MAT.leaf, 0.75, 0, 0.3 + f * 0.7], b = m.vert(add(at, [0, s * 1.5, 0]), nn, [0, 0], c, M), g = r() * 2;
      for (let e = 0; e < 3; e++) m.vert(add(at, [Math.cos(g + e * 2.094) * s, -s * 0.5, Math.sin(g + e * 2.094) * s]), norm(add(nn, [Math.cos(g + e * 2.094) * 0.7, 0, Math.sin(g + e * 2.094) * 0.7])), [0, 0], c, M);
      m.i.push(b, b + 1, b + 2, b, b + 2, b + 3, b, b + 3, b + 1);
    }
  }
  return m;
}
/** Bracken: arching fronds from one root, each leaflet cut into smaller ones. */
function fern(seed, tint, fine = true) {
  const m = new Mesh(), r = dice(seed), M = (t) => [MAT.leaf, 0.85, 0, 0.12 + t * 0.4];
  for (let i = 0; i < 8; i++) {
    const a = i / 8 * TAU + r() * 0.7, L = 0.7 + r() * 0.5, up = 0.8 + r() * 0.6, at = (t) => [Math.cos(a) * L * t, up * Math.sin(t * 2.35) * 0.8, Math.sin(a) * L * t], s = [-Math.sin(a), 0, Math.cos(a)], f = [Math.cos(a), 0, Math.sin(a)], n = norm([f[0] * 0.35, 1, f[2] * 0.35]), N = fine ? 20 : 9;
    if (fine) m.tube([0, 0.33, 0.66, 1].map(at), (u) => 0.012 * (1 - u * 0.8), { sides: 3, seg: 8, col: [0.12, 0.07, 0.03, 0.7], mat: [MAT.plain, 0.9, 0, 0.1] });
    for (let k = 2; k < N; k++) for (const e of [-1, 1]) {
      const t = k / N, p = at(t), w = 0.3 * Math.pow(Math.sin(Math.min(1, t * 1.15 + 0.1) * Math.PI), 0.8) * (1.15 - t * 0.55), dir = norm(add(mul(s, e), add(mul(f, 0.45), [0, -0.3 - r() * 0.25, 0]))), kk = 0.6 + r() * 0.6, J = fine ? 6 : 1;
      for (let j = 0; j < J; j++) for (const g of fine ? [-1, 1] : [1]) { const q = add(p, mul(dir, w * j / J)), z = fine ? 0.055 * (1 - j / J * 0.75) * (w / 0.3 + 0.3) : 0.05, tip = fine ? add(q, add(mul(f, g * z), mul(dir, z * 0.55))) : add(p, mul(dir, w)), q2 = add(q, fine ? mul(dir, w / J * 0.8) : mul(f, 0.055)), c = [tint[0] * kk, tint[1] * kk * (0.9 + r() * 0.3), tint[2] * kk, 0.4 + 0.6 * t]; const b = m.vert(q, n, [0, 0], c, M(t)); m.vert(q2, n, [0, 0], c, M(t)); m.vert(tip, n, [0, 0], c, M(t)); m.i.push(b, b + 1, b + 2); }
    }
  }
  return m;
}

// ---------------------------------------------------------------- the stones

/** A standing stone a unit tall; `rune` cuts the ley's marks into the face of it. */
const menhir = (seed, w = 0.2, d = 0.13, o = {}) => new Mesh().rock(seed, { at: [0, 0.44, 0], size: [w, 0.56, d], n: o.n ?? 64, planes: 20, wear: 16, rough: 0.03, taper: 0.09, col: [0.42, 0.41, 0.43, 1], mat: [MAT.rock, 0.88, o.rune ? 1 : 0, 0] });
const boulder = (seed, n = 40) => new Mesh().rock(seed, { at: [0, 0.3, 0], size: [1, 0.72, 0.8], n, planes: 18, wear: 10, rough: 0.06, box: false, col: [0.4, 0.4, 0.42, 1] });
function trilithon(a) {
  const m = new Mesh(), H = a.height, s = H * a.slab, st = { n: a.n ?? 80, planes: 18, wear: 18, rough: 0.022, col: [0.42, 0.41, 0.43, 1] };
  for (const e of [-1, 1]) m.rock(31 + e, { at: [e * a.half, (H - s) / 2 - 1.5, 0], size: [a.girth, (H - s) / 2 + 2.4, a.girth * 0.72], ...st });
  return m.rock(77, { at: [0, H - s / 2, 0], size: [a.half + a.girth * 1.25, s / 2, a.girth * 0.86], ...st });
}

// ------------------------------------------------------------- what men built

const STONE = [0.33, 0.3, 0.31, 1];
/** From the game's own boxes (x, y, w, d, base, top, what), with y going north, which is -z here. */
function boxes(m, list, o = {}) {
  for (const [x, y, w, d, b, t, what] of list) if (what !== "opening") m.box(x - w / 2, b - (b ? 0 : 6), -y - d / 2, x + w / 2, t, -y + d / 2, { col: STONE, mat: [MAT.masonry, 0.92, 0, 0], ...o });
  return m;
}
const slit = (m, x, y, z, w, h, axis, col = [1, 0.48, 0.13, 1], k = 0.32) => { const e = 0.7; const M = { col, mat: [MAT.glow, 1, k, 0] }; if (axis === "z") m.box(x - w / 2, y, z - e, x + w / 2, y + h, z + e, M); else m.box(x - e, y, z - w / 2, x + e, y + h, z + w / 2, M); };
function keep(list) {
  const m = boxes(new Mesh(), list, { wall: true }); const towers = list.filter((b) => b[6] === "tower"), S = 0.45;
  for (const [x, y, w, d, , t] of towers) {
    m.box(x - w / 2 - 5, -8, -y - d / 2 - 5, x + w / 2 + 5, 16, -y + d / 2 + 5, { wall: true, col: STONE, taper: 0.1 });
    for (const [g, h] of [[3.4, 5], [1.7, 9]]) m.box(x - w / 2 - g, t - h, -y - d / 2 - g, x + w / 2 + g, t - h + 4, -y + d / 2 + g, { wall: true, col: STONE, under: true });
    for (let k = 0; k < 2; k++) for (const e of [-1, 1]) { slit(m, x + e * 14, t * (0.42 + k * 0.28), -y + d / 2, 3.4, 11, "z", undefined, h3(x | 0, k, e) > 0.45 ? 0.35 : 0.01); slit(m, x + w / 2, t * (0.42 + k * 0.28), -y + e * 14, 3.4, 11, "x", undefined, h3(y | 0, k, e) > 0.5 ? 0.35 : 0.01); slit(m, x - w / 2, t * (0.42 + k * 0.28), -y + e * 14, 3.4, 11, "x", undefined, h3(y | 0, k, e + 4) > 0.5 ? 0.35 : 0.01); }
  }
  // A roof on each tower, and a pennon.
  for (const [x, y, w, , , t] of towers) { m.tube([[x, t, -y], [x, t + 40, -y]], 0.6, { sides: 5, seg: 1, col: [0.1, 0.08, 0.07, 1] }); m.grid(10, 2, (u, v) => [x + u * 26, t + 39 - v * 8 * (1 - u * 0.8) - u * 4, -y + Math.sin(u * 7 + x) * 2.4 * u], { col: [0.12, 0.03, 0.05, 1], mat: [MAT.plain, 0.9, 0, 0.3] }); }
  // The gate, with the hall alight behind it.
  const gy = 2290; m.grid(12, 1, (u, v) => { const a = u * Math.PI, w = 25; return [Math.cos(a) * w, v ? (u === 0 || u === 1 ? 0 : 42 + Math.sin(a) * 27) : -2, -gy - 16]; }, { flip: true, col: [1, 0.5, 0.16, 1], mat: [MAT.glow, 1, 0.2, 0] });
  for (let i = -3; i <= 3; i++) m.box(i * 7.2 - 0.6, 34, -gy + 1, i * 7.2 + 0.6, 72, -gy + 2.4, { col: [0.05, 0.045, 0.05, 1], mat: [MAT.iron, 0.6, 0, 0] });
  for (const e of [-1, 1]) { const x = e * 66, z = -2262; m.tube([[x, -2, z], [x, 13, z]], (u) => 1.6 + Math.pow(Math.abs(u - 0.5) * 2, 3) * 1.6, { sides: 8, seg: 8, col: [0.06, 0.05, 0.06, 1], mat: [MAT.iron, 0.6, 0, 0] }); m.tube([[x, 12.5, z], [x, 17, z]], (u) => 2.4 + u * 3, { sides: 10, seg: 3, col: [0.06, 0.05, 0.06, 1], mat: [MAT.iron, 0.6, 0, 0] }); for (let i = 0; i < 5; i++) { const a = i * 1.3; m.tube([[x + Math.cos(a) * 2, 16, z + Math.sin(a) * 2], [x + Math.cos(a) * 2.4, 20, z + Math.sin(a) * 2.4], [x + Math.cos(a + 1) * 0.8, 24 + (i % 3) * 3, z]], (u) => 1.7 * (1 - u), { sides: 6, seg: 6, col: [1, 0.42, 0.09, 1], mat: [MAT.glow, 1, 0.9, 0.6] }); } }
  // Buttresses, a string course, and the hall's own roof behind the wall.
  for (const x of [-118, -92, 92, 118]) m.box(x - 5, -6, -gy - 6, x + 5, 58, -gy + 8, { wall: true, col: STONE, taper: 0.18 });
  for (const e of [-1, 1]) m.box(Math.min(e * 30, e * 144), 52, -gy - 2, Math.max(e * 30, e * 144), 55, -gy + 2.2, { wall: true, col: STONE, under: true });
  m.box(-66, 0, -2520, 66, 128, -2400, { wall: true, col: STONE }); for (let i = -3; i <= 3; i += 1) m.box(i * 19 - 6, 128, -2402, i * 19 + 6, 138, -2396, { wall: true, col: STONE }); for (const x of [-38, 0, 38]) slit(m, x, 92, -2400, 5, 18, "z", undefined, 0.35);
  return m;
}
/** A raven on the wing. */
function raven() { const m = new Mesh(), c = [0.02, 0.018, 0.025, 1], M = [MAT.plain, 0.6, 0, 0]; m.tube([[0, 0, -1.5], [0, 0.12, -0.6], [0, 0, 0.6], [0, 0, 1.9]], (u) => 0.32 * Math.sin(Math.pow(u, 0.7) * Math.PI) + 0.05, { sides: 6, seg: 10, col: c, mat: M }); for (const e of [-1, 1]) m.grid(8, 3, (u, v) => { const x = u * 3.4, w = (1.15 - u * 0.75) * (u > 0.85 ? 0.6 : 1); return [e * x, 0.15 + Math.sin(u * 2.2) * 0.85 - u * u * 0.3, -0.75 + u * 0.75 + v * w * 1.35 + (u > 0.6 ? Math.sin(v * 9) * 0.12 : 0)]; }, { col: c, mat: M }); return m; }
/** A moor flower: a stalk and a ring of petals. */
function flower(col, petals = 5) { const m = new Mesh(); m.tube([[0, -0.05, 0], [0.04, 0.5, 0.02], [0, 1, 0]], 0.012, { sides: 3, seg: 3, col: [0.07, 0.12, 0.03, 0.6], mat: [MAT.plain, 0.9, 0, 0.3] }); const M = [MAT.leaf, 0.8, 0, 0.6]; for (let h = 0; h < 3; h++) { const cx = [0, 0.16, -0.13][h], cy = [1, 0.84, 0.72][h], cz = [0, 0.1, -0.12][h], s = 0.075; for (let i = 0; i < petals; i++) { const a = i / petals * TAU, d = TAU / petals * 0.42, p = (q, l, y) => [cx + Math.cos(q) * l, cy + y, cz + Math.sin(q) * l], b = m.vert([cx, cy, cz], [0, 1, 0], [0, 0], [col[0] * 0.7, col[1] * 0.6, col[2] * 0.4, 1], M); m.vert(p(a - d, s * 0.8, 0.035), [0, 1, 0], [0, 0], col, M); m.vert(p(a, s * 1.15, 0.05), [0, 1, 0], [0, 0], col, M); m.vert(p(a + d, s * 0.8, 0.035), [0, 1, 0], [0, 0], col, M); m.i.push(b, b + 1, b + 2, b, b + 2, b + 3); } } return m; }
function darkTower(list, fangs, at) {
  const [X, Y] = at, m = new Mesh(), ink = [0.075, 0.065, 0.1, 1], M = [MAT.masonry, 0.75, 0, 0];
  for (const [x, y, w, d, b, t] of list) m.box(x - w / 2, b - (b ? 0 : 8), -y - d / 2, x + w / 2, t, -y + d / 2, { col: ink, mat: M, under: b > 0, taper: b < 300 && t - b > 60 ? 0.07 : 0 });
  const horn = (x, y, z, h, r, lean, a) => m.tube([[x, y, z], [x + Math.cos(a) * lean * 0.3, y + h * 0.5, z + Math.sin(a) * lean * 0.3], [x + Math.cos(a) * lean, y + h, z + Math.sin(a) * lean]], (u) => r * (1 - u) + 0.1, { sides: 6, seg: 8, col: ink, mat: M });
  for (let i = 0; i < 4; i++) { const a = i / 4 * TAU + TAU / 8, c = Math.cos(a), s = Math.sin(a); horn(X + c * 82, 142, -Y + s * 82, 62, 11, 8, a); horn(X + c * 74, 318, -Y + s * 74, 58, 9, 16, a); horn(X + c * 60, 410, -Y + s * 60, 96, 9, -14, a); horn(X + c * 84, 40, -Y + s * 84, 90, 14, 10, a); }
  for (let i = 0; i < 12; i++) { const a = i / 12 * TAU; horn(X + Math.cos(a) * 52, 408, -Y + Math.sin(a) * 52, 22 + (i % 3) * 6, 3.4, 5, a); }
  horn(X, 408, -Y, 128, 17, 0, 0);
  for (const [dx, dy, r, h] of fangs) horn(X + dx, -4, -(Y + dy), h, r * 1.3, h * 0.2, h);
  for (const [w, y0, n] of [[108, 60, 3], [86, 200, 3], [70, 332, 2]]) for (let k = 0; k < n; k++) for (const e of [-1, 0, 1]) for (const [ax, sg] of [["z", 1], ["z", -1], ["x", 1], ["x", -1]]) { const y = y0 + k * 34 + (e ? 0 : 12), on = h3(y | 0, e + 5, sg + (ax === "z" ? 2 : 7)) > 0.42; const q = w / 2 * (1 - 0.035) + 0.2; if (ax === "z") slit(m, X + e * w * 0.27, y, -Y + sg * q, 4.6, 15, "z", [1, 0.13, 0.02, 1], on ? 0.9 : 0.01); else slit(m, X + sg * q, y, -Y + e * w * 0.27, 4.6, 15, "x", [1, 0.13, 0.02, 1], on ? 0.9 : 0.01); }
  return m;
}

/** One of the shrine's lamps: a six-sided post, and a lantern with panes in it. */
function lamp(lit) {
  const m = new Mesh(), iron = { col: [0.075, 0.07, 0.11, 1], mat: [MAT.iron, 0.45, 0, 0] }, six = (y, q) => (u) => q(u), P = (y0, y1) => [[0, y0, 0], [0, (y0 + y1) / 2, 0], [0, y1, 0]];
  const turned = (y0, y1, f, sides = 12, seg = 14, o = iron) => m.tube(P(y0, y1), f, { sides, seg, ...o });
  turned(-1.5, 1.4, (u) => 4.4 - u * 0.5, 6, 2); turned(1.4, 5.5, (u) => 3.3 - 1.9 * Math.pow(u, 0.6) + 0.35 * Math.sin(u * 9), 12, 20); turned(5.5, 25.5, (u) => 1.02 - u * 0.22 + 0.14 * Math.sin(u * 60) * (u < 0.12 || u > 0.88 ? 1 : 0) + 0.5 * Math.exp(-Math.pow((u - 0.52) * 24, 2)), 10, 60); turned(25.5, 28.6, (u) => 0.9 + 2.7 * Math.pow(u, 1.8), 6, 8);
  turned(28.6, 29.5, () => 3.9, 6, 2);
  // The panes lean out as they go up; between them the bars.
  const w = (u) => 2.75 + u * 1.15; m.grid(6, 6, (u, v) => { const a = v * TAU; return [Math.cos(a) * w(u), 29.5 + u * 8.4, Math.sin(a) * w(u)]; }, { wrap: true, flip: true, col: lit ? [1, 0.62, 0.22, 1] : [0.02, 0.025, 0.05, 1], mat: [MAT.glass, 0.1, 0, 0] });
  for (let i = 0; i < 6; i++) { const a = i / 6 * TAU, c = Math.cos(a), s = Math.sin(a); m.tube([[c * 2.85, 29.4, s * 2.85], [c * 4.05, 38, s * 4.05]], 0.24, { sides: 5, seg: 2, ...iron }); m.tube([[c * 0.9, 24.4, s * 0.9], [c * 2.5, 25.4, s * 2.5], [c * 3.3, 27.6, s * 3.3], [c * 2.9, 29.2, s * 2.9]], 0.2, { sides: 5, seg: 10, ...iron }); }
  turned(37.7, 38.7, () => 4.55, 6, 2); turned(38.7, 43.4, (u) => 5.2 * (1 - u) * (1 - 0.35 * Math.sin(u * 3)) + 0.7, 6, 8); turned(43.4, 47, (u) => 0.35 + 0.75 * Math.sin(u * Math.PI) * (1 - u * 0.5), 10, 14);
  if (lit) m.tube([[0, 30.5, 0], [0.12, 32, 0], [-0.1, 33.6, 0.05], [0, 35.6, 0]], (u) => 0.95 * Math.sin(Math.pow(1 - u, 0.6) * Math.PI * 0.86) + 0.02, { sides: 10, seg: 12, col: [1, 0.72, 0.3, 1], mat: [MAT.glow, 1, 3, 0.05] });
  return m;
}
/** The shrine: three steps, a floor of flags, and a roof on pillars, broken at one corner. */
function shrine(o) {
  const m = new Mesh(), { x, z, top } = o, st = [0.3, 0.29, 0.33, 1], M = [MAT.masonry, 0.85, 0, 0], B = (x0, y0, z0, x1, y1, z1, q = {}) => m.box(x + x0, top + y0, z + z0, x + x1, top + y1, z + z1, { col: st, mat: M, ...q });
  B(-80, -4, -16, 80, 6, 64); B(-72, 6, -8, 72, 12, 64); B(-76, 0, -12, 76, 9, 64, {});
  for (const px of [-60, -20, 20, 60]) { const p = (y0, y1, f, sides = 28, seg = 24) => m.tube([[x + px, top + y0, z + 4], [x + px, top + (y0 + y1) / 2, z + 4], [x + px, top + y1, z + 4]], f, { sides, seg, uv: (u, v) => [v * 26, u * (y1 - y0)], col: st, mat: [MAT.rock, 0.85, 0, 0] }); p(12, 16, (u) => 6.2 - 1.4 * u, 28, 6); p(16, 62, (u, a) => 4.5 - u * 0.6 - 0.32 * Math.pow(Math.abs(Math.sin(a * 6)), 3), 72, 30); p(62, 67, (u) => 3.9 + 2.6 * u * u, 28, 6); }
  B(-72, 67, -4, 72, 73, 12, { under: true }); B(-76, 73, -8, 76, 77, 14, { under: true }); B(-70, 77, -4, 70, 85, 12);
  return m;
}
/** The top of the cliff, from the game's own heights: turf, broken edges, and the crest beside it. */
function crag(C, h) {
  const m = new Mesh(), S = 1, nx = Math.round(C.w / 2) * S, ny = Math.round(C.d / 2) * S, at = (i, j) => h[clamp(Math.round(j / S), 0, C.ny - 1) * C.nx + clamp(Math.round(i / S), 0, C.nx - 1)];
  m.grid(ny, nx, (v, u) => { const i = u * nx, j = v * ny, x = i * C.step / S, y = j * C.step / S; let q = at(i, j); let k = 0, n = 0; for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) { k += at(i + a, j + b); n++; } const flat = Math.abs(q - C.top) < 1 && Math.abs(k / n - C.top) < 2; q = flat ? q + fbm(x * 0.05, y * 0.05, 1, 3) * 1.6 : mix(q, k / n, 0.45); const r = flat ? 0 : 5.5, X = C.at.x + x, Z = -(C.at.y + y); return [X + noise(x * 0.09, y * 0.09, q * 0.045) * r + noise(x * 0.31, q * 0.13, y * 0.31) * r * 0.45, (q > 1 ? q : -14) + (flat ? 0 : fbm(x * 0.11, y * 0.11, 7, 4) * 9), Z + noise(y * 0.09, q * 0.045, x * 0.09) * r + noise(q * 0.13, x * 0.31, y * 0.31) * r * 0.45]; }, { flip: false, col: [0.27, 0.25, 0.31, 1], mat: [MAT.turf, 0.92, 0, 0] });
  return m;
}
/** What is left of the Lamplighter that is not smoke: a hat that was somebody's best, a beard, his pole and his hands. In world units, facing +z. */
function lamplighter() {
  const m = new Mesh(), r = dice(41), felt = [0.13, 0.06, 0.24, 1], P = (y0, y1) => [[0, y0, 0], [0.15, (y0 + y1) / 2, 0], [0.5, y1, -0.4]];
  m.tube(P(40.6, 51.6), (u, a) => 4.15 - 0.55 * Math.sin(u * Math.PI) + u * 0.55 + 0.12 * Math.sin(a * 3 + u * 5) + 0.16 * Math.sin(u * 21 + Math.sin(a * 2)), { sides: 48, seg: 40, uv: (u, v) => [v * 12, u * 6], col: felt, mat: [MAT.cloth, 0.8, 0, 0] });
  m.grid(10, 48, (u, v) => { const a = v * TAU, q = (1 - u) * 4.65; return [0.5 + Math.cos(a) * q, 51.6 - (1 - u) * (1 - u) * 0.0 + Math.sin(u * Math.PI) * -0.25 + Math.sin(a * 2) * 0.2 * (1 - u), -0.4 + Math.sin(a) * q]; }, { wrap: true, flip: true, uv: (u, v) => [v * 12, u], col: felt, mat: [MAT.cloth, 0.8, 0, 0] });
  m.grid(24, 72, (u, v) => { const a = v * TAU, top = u < 0.5, q = mix(0.42, 1, top ? u * 2 : 2 - u * 2), rr = q * 7.9, curl = Math.pow(q, 3) * (1.5 * Math.pow(Math.abs(Math.cos(a)), 2) - 0.7) + 0.4 * Math.sin(a * 3 + 1) * q * q; return [Math.cos(a) * rr, 40.5 + curl + (top ? 0.18 : -0.18), Math.sin(a) * rr * 0.92]; }, { wrap: true, flip: false, uv: (u, v) => [v * 16, u * 4], col: (u) => [...felt.slice(0, 3).map((c) => c * (u < 0.5 ? 1.2 : 0.6)), 1], mat: [MAT.cloth, 0.8, 0, 0] });
  m.tube([[0, 41.2, 0], [0.05, 42.2, 0], [0.1, 43.3, 0]], 4.22, { sides: 48, seg: 4, uv: (u, v) => [v * 14, u], col: [0.42, 0.33, 0.5, 1], mat: [MAT.cloth, 0.6, 0, 0] });
  // The beard: long, and thin enough at the end to see through.
  for (let i = 0; i < 260; i++) { const x = (r() - 0.5) * 5.4, z = 2.3 + r() * 1.1 - Math.abs(x) * 0.3, l = (10 + r() * 7) * (1 - Math.abs(x) * 0.1), path = []; for (let q = 0; q <= 6; q++) { const t = q / 6; path.push([x * (1 - t * 0.72) + Math.sin(t * 5 + i) * 0.35 * t, 36.6 - Math.abs(x) * -0.35 - t * l, z + Math.sin(t * 2.4) * 1.5 + Math.sin(t * 6 + i * 2) * 0.25]); } const k = 0.75 + r() * 0.35; m.tube(path, (u) => 0.24 * (1 - Math.pow(u, 2)) + 0.02, { sides: 4, seg: 10, uv: (u, v) => [v + i, u * 5], col: [0.62 * k, 0.85 * k, 0.95 * k, 1], mat: (u) => [MAT.hair, 0.5, 0, u * u * 0.8] }); }
  for (const e of [-1, 1]) m.grid(8, 12, (u, v) => { const t = u * Math.PI, a = v * TAU; return [e * 1.75 + Math.sin(t) * Math.cos(a) * 0.62, 37.9 + Math.cos(t) * 0.5, 3.4 + Math.sin(t) * Math.sin(a) * 0.4]; }, { wrap: true, flip: false, col: [0.04, 1, 0.22, 1], mat: [MAT.glow, 1, 0.34, 0], pole: () => [0, 1, 0] });
  // The pole he goes round with, and the snuffer off the end of it.
  const pole = [[-15.5, 2, 3], [-14.6, 18, 5.5], [-13.8, 34, 7.4], [-13, 50, 9], [-12.6, 58, 10]], wood = { col: [0.13, 0.1, 0.16, 1], mat: [MAT.wood, 0.6, 0, 0] }, brass = { col: [0.75, 0.5, 0.2, 1], mat: [MAT.gold, 0.35, 0, 0] };
  m.tube(pole, (u) => 0.42 - u * 0.1, { sides: 10, seg: 60, uv: (u, v) => [v * 2, u * 18], ...wood }); m.tube([[-12.6, 57, 10], [-12.3, 61, 11.4], [-11.2, 62.2, 14.5], [-10.4, 60, 16.6], [-10.3, 57.6, 16.9]], 0.24, { sides: 8, seg: 24, ...brass });
  m.tube([[-10.3, 57.8, 16.9], [-10.3, 55.4, 17], [-10.3, 53, 17]], (u) => 0.25 + 1.9 * Math.pow(u, 0.7) + (u > 0.9 ? 0.25 : 0), { sides: 24, seg: 14, ...brass }); for (const t of [0.42, 0.64]) { const q = t * 4, k = Math.floor(q), c = add(mul(pole[k], 1 - q + k), mul(pole[k + 1], q - k)); m.tube([add(c, [0, -0.7, 0]), add(c, [0, 0.7, 0])], 0.62, { sides: 12, seg: 2, ...brass }); }
  // His hands, which are only the light on the bones of them.
  const hand = (c, d) => { for (let f = 0; f < 4; f++) m.tube([add(c, [-d * 0.9, 0.9 - f * 0.62, -0.5]), add(c, [-d * 0.1, 1 - f * 0.62, 0.75]), add(c, [d * 0.75, 0.85 - f * 0.62, 0.5]), add(c, [d * 0.7, 0.7 - f * 0.62, -0.35])], (u) => 0.27 - u * 0.1, { sides: 6, seg: 10, col: [0.5, 0.8, 0.85, 1], mat: [MAT.hair, 0.5, 0, 0] }); };
  hand([-14.35, 24, 6.2], 1); hand([13.6, 26.5, 8.4], -1);
  return m;
}
WL.geo = { lamp, shrine, crag, lamplighter, TAU, clamp, mix, smooth, add, sub, mul, dot, cross, norm, len, hyp, dice, noise, fbm, h3, MAT, Mesh, mage, gnarled, fir, heather, fern, menhir, boulder, trilithon, keep, darkTower, raven, flower, boxes, slit };
});
