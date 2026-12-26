// The inside of the keep. Everything under a roof lies twenty thousand to the east by the
// game's own reckoning, and is told there in squares of eight: how high the floor is in
// each, how high the roof, and which arch the roof belongs to (lib/rpg/chamber.ts). The
// stone is built from those same squares, so that what he can see and what he can walk
// into are one thing; and then whatever makes it a place is put in by hand.
//
// Load it after mouth.js and before play.js makes a scene.
"use strict";
window.WL = window.WL || {};
(() => {
const INDOORS = 1e4, FURTHER = 3e4;
WL.keep = { packs: ["gate", "guardroom", "cells"], stands: false };
const TAKE = ["keep-key", "cell-ring"], goer = WL.goer; if (!goer) return;
const K = window.RPG("realms").realm("keep"), C = K.chamber, W = C.w, N = C.h, X0 = K.ox ?? 20000, open = (i, j) => i >= 0 && j >= 0 && i < W && j < N && C.ceil[j * W + i] > C.floor[j * W + i];
WL.goer = (D, solids, more) => {
  const him = goer(D, solids, more), g = him.g, by = him.by; if (!by) return him; const things = K.actors;
  him.finds = TAKE.map((id) => { const d = things.find((q) => q.id === id); return { id, d, x: d.x, y: d.y, get gone() { return g.taken.has(id); } }; });
  him.by = () => { const p = by(); if (p || g.talk || g.leap || g.down > 0 || him.x < INDOORS) return p; const id = g.nearby()?.id; return him.finds.find((q) => q.id === id && !q.gone) ?? null; };
  return him;
};
/** The next place to make for from in there, as the game itself would have it: the key first, and then the door that it opens. */
WL.keep.leads = (g, q) => { const l = g.leading(q, K); return { ...q, text: l.text, x: l.x + X0, y: l.y }; };
/** How high the floor is, in there. */
WL.keep.floor = (x, y) => { const i = Math.floor((x - X0) / 8), j = Math.floor(y / 8); return open(i, j) ? C.floor[j * W + i] : -96; };
if (!WL.heightAt) return;
const G = WL.geo, { clamp, mix, smooth, add, sub, mul, norm, MAT, noise } = G;
const heightAt = WL.heightAt; WL.heightAt = (F, x, z) => (x > INDOORS ? WL.keep.floor(x, -z) : heightAt(F, x, z));
// No snow falls in there.
for (const S of [WL.glsl]) { const from = "float snowAt(vec2 p){ ", to = "float snowAt(vec2 p){ if(p.x>1e4) return 0.; "; let n = 0; for (const k in S) if (typeof S[k] === "string" && S[k].includes(from)) { S[k] = S[k].replace(from, to); n++; } for (const k in S.ALL) S.ALL[k] = S.ALL[k].map((x) => (typeof x === "string" ? x.replace(from, to) : x)); if (!n) window.FAILED = "snow is not where it was"; }
for (const [from, to] of [["if(abs(N.y)<.7){ al*=mix(1.,.72+.56*q,fade)", "if(abs(N.y)<.7||vP.x>1e4){ al*=mix(1.,.72+.56*q,fade)"], ["if(normalize(vN).y>.6) al=", "if(normalize(vN).y>.6&&vP.x<1e4) al="]]) { const S = WL.glsl; if (!S.MESH_F.includes(from)) window.FAILED = "blocks are not where they were"; S.MESH_F = S.MESH_F.replace(from, to); for (const k in S.ALL) S.ALL[k] = S.ALL[k].map((x) => (typeof x === "string" ? x.replace(from, to) : x)); }

// ------------------------------------------------------------------ the stone
const arch = (b, x, y) => { const q = clamp(Math.abs((b.across === "x" ? x : y) - b.mid) / b.half); return b.spring + b.rise * (b.pointed ? (1 - q) * (1 + q * 0.62) : Math.sqrt(1 - q * q)); };
/** The roof over a corner of a square, as the square itself has it. */
const roof = (k, x, y) => { const b = C.bends[C.bend[k] - 1]; return b && !b.lean ? Math.max(arch(b, x, y), C.floor[k] + 1) : C.ceil[k]; };
const SQUARE = 8, wall = [MAT.masonry, 0.82, 0, 0], flag = [MAT.masonry, 0.62, 0, 0], STONE = [0.2, 0.215, 0.27], FLOOR = [0.3, 0.29, 0.31], VAULT = [0.15, 0.165, 0.215];
/** Four corners just laid, turned so that they face the way they say they do: the shader lights a back as a back. */
const wind = (m, o, n) => { const at = (q) => m.p.slice(q * 3, q * 3 + 3), a = at(o), t = G.cross(sub(at(o + 1), a), sub(at(o + 2), a)), u = G.cross(sub(at(o + 2), a), sub(at(o + 3), a)); if (G.dot(add(t, u), n) >= 0) m.i.push(o, o + 1, o + 2, o, o + 2, o + 3); else m.i.push(o, o + 2, o + 1, o, o + 3, o + 2); };
function shell() {
  const held = [19, 20, 21, 22].map((j) => j * W + 76).map((k) => [k, C.floor[k], C.ceil[k], C.bend[k]]); for (const [k] of held) { C.floor[k] = 0; C.ceil[k] = 54; C.bend[k] = 17; }
  const m = new G.Mesh(), shut = (i, j) => (open(i, j) ? 0 : 1);
  /** How shut in a corner of the grid is: walls beside it make it darker. */
  const dim = (i, j) => 1 - 0.13 * (shut(i, j) + shut(i - 1, j) + shut(i, j - 1) + shut(i - 1, j - 1));
  const quad = (P, n, c, mat, a, uv) => { const o = m.count; P.forEach((p, q) => m.vert([X0 + p[0], p[1], -p[2]], n, uv ? uv(p) : [p[0], p[2]], [c[0], c[1], c[2], a[q]], mat)); wind(m, o, n); };
  for (let j = 0; j < N; j++) for (let i = 0; i < W; i++) {
    if (!open(i, j)) continue; const k = j * W + i, x = i * 8, y = j * 8, f = C.floor[k], R = (a, b) => roof(k, a, b), c4 = [[x, y], [x + 8, y], [x + 8, y + 8], [x, y + 8]], d4 = [dim(i, j), dim(i + 1, j), dim(i + 1, j + 1), dim(i, j + 1)];
    quad(c4.map(([a, b]) => [a, f, b]), [0, 1, 0], FLOOR, flag, d4, (e) => [e[0] * 0.62, e[2] * 0.62]);
    { const h = c4.map(([a, b]) => R(a, b)), n = norm([h[1] - h[0] + h[2] - h[3], -16, -(h[3] - h[0] + h[2] - h[1])]); quad(c4.map(([a, b], q) => [a, h[q], b]), n, VAULT, wall, d4.map((q) => q * 0.85), (e) => { const v = C.bends[C.bend[k] - 1]; if (!v) return [e[0] * 0.7, e[2] * 0.7]; const w = (v.across === "x" ? e[0] : e[2]) - v.mid; return [v.across === "x" ? e[2] : e[0], Math.sign(w) * Math.hypot(w, e[1] - v.spring - v.rise) + 700]; }); }
    for (const [di, dj, p, q] of [[1, 0, [x + 8, y], [x + 8, y + 8]], [-1, 0, [x, y + 8], [x, y]], [0, 1, [x + 8, y + 8], [x, y + 8]], [0, -1, [x, y], [x + 8, y]]]) {
      const a = i + di, b = j + dj, k2 = b * W + a, o = open(a, b), n = [-di, 0, dj], face = (lo0, lo1, hi0, hi1) => { const top = Math.max(hi0, hi1), low = Math.min(lo0, lo1); if (top - low < 0.02) return; const S = Math.max(1, Math.ceil((top - low) / 14)); for (let s = 0; s < S; s++) { const u = s / S, v = (s + 1) / S, mh = mix(low, top, (u + v) / 2); if (dj === 1 && y + 8 === ROSE.y && Math.abs(x + 4 - ROSE.x) < 16 && Math.abs(mh - ROSE.h) < 18) continue; const at = (e, w) => mix(e ? lo1 : lo0, e ? hi1 : hi0, w), sh = (h) => mix(0.5, 1, smooth(0, 11, h - f)) * mix(0.62, 1, smooth(0, 13, R(x + 4, y + 4) - h)); const y4 = [at(0, u), at(1, u), at(1, v), at(0, v)]; quad([[p[0], y4[0], p[1]], [q[0], y4[1], q[1]], [q[0], y4[2], q[1]], [p[0], y4[3], p[1]]], n, STONE, wall, y4.map(sh), (e) => [di ? e[2] : e[0], e[1]]); } };
      if (!o) face(f, f, R(...p), R(...q)); else { if (C.floor[k2] > f + 0.01) face(f, f, C.floor[k2], C.floor[k2]); const r0 = roof(k2, ...p), r1 = roof(k2, ...q), h0 = R(...p), h1 = R(...q); if (h0 > r0 + 0.01 || h1 > r1 + 0.01) face(Math.min(r0, h0), Math.min(r1, h1), h0, h1); }
    }
  }
  for (const [k, f, c, b] of held) { C.floor[k] = f; C.ceil[k] = c; C.bend[k] = b; }
  return m;
}

// ------------------------------------------------------------------ what was put in by hand
const TAU = Math.PI * 2, ROSE = { x: 800, y: 464, h: 152, r: 17 }, DOOR = { x: 612, y0: 152, y1: 184 };
const P3 = (x, h, y) => [X0 + x, h, -y], IRON = [0.09, 0.095, 0.115, 1], WOOD = [0.16, 0.085, 0.042, 1], PALE = [0.27, 0.285, 0.345, 1], irn = [MAT.iron, 0.45, 0, 0], wod = [MAT.wood, 0.8, 0, 0], mas = [MAT.masonry, 0.8, 0, 0], cls = [MAT.cloth, 0.9, 0, 0], gld = [MAT.gold, 0.3, 0, 0];
const plate = (m, P, n, c, mat, uv) => { const o = m.count; P.forEach((p, q) => m.vert(p, n, uv ? uv[q] : [p[0], p[1]], c, mat)); wind(m, o, n); };
const block = (m, x0, y0, x1, y1, lo, hi, c = PALE, mat = mas, o = {}) => m.box(X0 + x0, lo, -y1, X0 + x1, hi, -y0, { col: c, mat, under: true, ...o });
/** The pillars' feet and shoulders, and the ribs that carry the roof from one to the next. */
function ribs() {
  const m = new G.Mesh(), nave = C.bends[0], stone = { col: PALE, mat: mas, sides: 8 };
  for (const y of [72, 136, 200, 264, 328]) {
    for (const [a, b, s] of [[736, 752, 1], [848, 864, -1]]) {
      block(m, a - 2.2, y - 10.2, b + 2.2, y + 10.2, 0, 4); block(m, a - 1.2, y - 9.2, b + 1.2, y + 9.2, 4, 7, PALE, mas, { taper: 0.05 });
      block(m, a - 0.9, y - 8.9, b + 0.9, y + 8.9, 40.5, 42.4); block(m, a - 2, y - 10, b + 2, y + 10, 42.4, 45);
      const w = s > 0 ? b : a; m.tube([[0, 45], [0, 70], [0, 95.6]].map(([, h]) => P3(w + s * 0.6, h, y)), 2.1, { ...stone, seg: 6 }); block(m, w - 3.4, y - 3.4, w + 3.4, y + 3.4, 93.4, 97.6);
    }
    m.tube(Array.from({ length: 25 }, (_, i) => { const x = 752.6 + 94.8 * i / 24; return P3(x, arch(nave, x, y) - 0.7, y); }), 2.3, { ...stone, seg: 48 });
  }
  m.tube([44, 120, 200, 280, 335].map((y) => P3(800, 147.2, y)), 1.7, { ...stone, seg: 12 });
  // The bay ribs cross from pillar to pillar.
  for (const y of [72, 136, 200, 264]) for (const s of [1, -1]) m.tube(Array.from({ length: 21 }, (_, i) => { const u = i / 20, x = 752.6 + 94.8 * u; return P3(x, arch(nave, x, y) - 0.3, s > 0 ? y + 64 * u : y + 64 - 64 * u); }), 1.35, { ...stone, seg: 40 });
  // The round window's stone.
  const N = 48; for (let i = 0; i < N; i++) { const a0 = i / N * TAU, a1 = (i + 1) / N * TAU, at = (a, r, d) => P3(ROSE.x + Math.cos(a) * r, ROSE.h + Math.sin(a) * r, ROSE.y - d), out = (a) => { const c = Math.cos(a), s = Math.sin(a), q = 25 / Math.max(Math.abs(c), Math.abs(s)); return at(a, Math.min(q, 31), 0.35); }; plate(m, [at(a0, ROSE.r, 0.35), at(a1, ROSE.r, 0.35), out(a1), out(a0)], [0, 0, 1], PALE, mas); }
  m.tube(Array.from({ length: 41 }, (_, i) => P3(ROSE.x + Math.cos(i / 40 * TAU) * (ROSE.r + 0.6), ROSE.h + Math.sin(i / 40 * TAU) * (ROSE.r + 0.6), ROSE.y - 0.8)), 1.5, { ...stone, seg: 60 });
  m.tube(Array.from({ length: 41 }, (_, i) => P3(ROSE.x + Math.cos(i / 40 * TAU) * 5.2, ROSE.h + Math.sin(i / 40 * TAU) * 5.2, ROSE.y - 0.4)), 0.55, { ...stone, seg: 40, sides: 6 });
  for (let i = 0; i < 12; i++) { const a = (i + 0.5) / 12 * TAU; m.tube([5.2, 11, 17].map((r) => P3(ROSE.x + Math.cos(a) * r, ROSE.h + Math.sin(a) * r, ROSE.y - 0.4)), 0.5, { ...stone, seg: 3, sides: 6 }); }
  return m;
}
/** The coloured glass, which gives light and stops none. */
function rose() {
  const m = new G.Mesh(), hue = [[0.1, 0.32, 1.5], [0.95, 0.09, 0.28], [0.12, 0.85, 0.75], [1.35, 0.62, 0.08]], glow = [MAT.glow, 0.4, 0.12, 0];
  const pane = (a0, a1, r0, r1, c) => { const at = (a, r) => P3(ROSE.x + Math.cos(a) * r, ROSE.h + Math.sin(a) * r, ROSE.y + 0.6); plate(m, [at(a0, r0), at(a1, r0), at(a1, r1), at(a0, r1)], [0, 0, 1], [...c, 1], glow); };
  for (let i = 0; i < 48; i++) { const p = Math.floor(i / 4), a = (i - 2) / 48 * TAU + TAU / 24, b = a + TAU / 48, dim = 0.7 + 0.5 * G.h3(p, i, 5); pane(a, b, 5, 11.2, mul(hue[p % 2 ? 0 : 1], dim)); pane(a, b, 11.2, 17.4, mul(hue[p % 2 ? 2 : 0], dim)); pane(a, b, 0, 5.2, mul(hue[3], 0.9)); }
  return m;
}
/** The carpet up the middle, the hangings, and what holds the torches. */
function cloths() {
  const m = new G.Mesh(), RED = [0.33, 0.018, 0.03, 1], GOLD = [0.75, 0.48, 0.12, 1], f = (y) => C.floor[Math.floor(y / 8) * W + 100], nave = C.bends[0];
  for (let y = 44; y < 416; y += 4) { const h = f(y + 1) + 0.28, z = (a, b, q, c, mat) => plate(m, [P3(a, h + q, y), P3(b, h + q, y), P3(b, h + q, y + 4), P3(a, h + q, y + 4)], [0, 1, 0], c, mat, [[a, y], [b, y], [b, y + 4], [a, y + 4]]); z(789, 811, 0, RED, cls); z(790.2, 791.6, 0.06, GOLD, gld); z(808.4, 809.8, 0.06, GOLD, gld); const up = f(Math.min(y + 5, 415)) + 0.28; if (up > h + 0.1) plate(m, [P3(789, h, y + 3.7), P3(811, h, y + 3.7), P3(811, up, y + 3.7), P3(789, up, y + 3.7)], [0, 0, 1], RED, cls); }
  const BLUE = [0.04, 0.16, 0.85, 1], PLUM = [0.42, 0.035, 0.6, 1];
  [136, 200, 264].forEach((y, k) => [771, 829].forEach((x, e) => {
    const c = (k + e) % 2 ? BLUE : PLUM, w = 7.6, top = 119, low = 71, at = (u, v) => P3(x + (u - 0.5) * 2 * w, mix(top, low - (1 - Math.abs(u * 2 - 1)) * 9, v), y - 3 - (0.5 + 0.9 * Math.sin(u * 8 + k * 2 + e * 3) * v + 1.6 * Math.sin(v * 3 + k) * v));
    m.grid(30, 16, (v, u) => at(u, v), { col: c, mat: cls });
    for (const f of [0.25, -0.25]) { for (const q of [0.06, 0.94]) m.tube(Array.from({ length: 15 }, (_, i) => add(at(q, i / 14), [0, 0, f])), 0.36, { col: GOLD, mat: gld, sides: 5, seg: 28 }); m.tube(Array.from({ length: 15 }, (_, i) => add(at(i / 14, 0.985), [0, 0, f])), 0.45, { col: GOLD, mat: gld, sides: 5, seg: 28 }); for (let i = 0; i < 16; i++) { const a = i / 16 * TAU, o = (r, b) => add(at(0.5 + Math.cos(b) * r / 15.2, 0.44 + Math.sin(b) * r / 48), [0, 0, f * 1.4]); plate(m, [o(1.6, a - 0.17), o(1.6, a + 0.17), o(i % 2 ? 3.1 : 5, a + 0.03), o(i % 2 ? 3.1 : 5, a - 0.03)], [0, 0, Math.sign(f)], GOLD, gld); } }
    m.tube([P3(x - 9.2, top + 0.5, y - 3), P3(x, top + 0.5, y - 3), P3(x + 9.2, top + 0.5, y - 3)], 0.7, { col: WOOD, mat: wod, sides: 8, seg: 4 });
    for (const q of [-7, 7]) m.tube([P3(x + q, top + 0.5, y - 3), P3(x + q, arch(nave, x + q, y) - 1, y - 0.5)], 0.22, { col: IRON, mat: irn, sides: 5, seg: 2 });
  }));
  return m;
}
const FIRES = K.lamps.filter((l) => ![[800, 14], [800, 648], [368, 936], [540, 185], [988, 168]].some(([a, b]) => a === l.x && b === l.y)).map((l) => { const near = [[-1, 0], [1, 0], [0, -1], [0, 1]].map(([a, b]) => { for (let d = 1; d < 26; d++) { const i = Math.floor((l.x + a * d) / 8), j = Math.floor((l.y + b * d) / 8); if (!open(i, j)) return [d, a, b]; } return [99, a, b]; }).sort((p, q) => p[0] - q[0])[0], bowl = K.posts.some((p) => Math.hypot(p.x - X0 - l.x, p.y - l.y) < 4); return { x: l.x, y: l.y, h: l.z, bowl, d: near[0], a: near[1], b: near[2], floor: WL.keep.floor(X0 + l.x, l.y) }; });
function holders() {
  const m = new G.Mesh(), ir = { col: IRON, mat: irn, sides: 7 };
  for (const q of FIRES) {
    if (q.bowl) { m.tube([P3(q.x, q.floor, q.y), P3(q.x, q.floor + 14, q.y), P3(q.x, q.h - 6, q.y)], (u) => 1.1 + 2.4 * (1 - u) ** 6 + 0.4 * Math.exp(-(((u - 0.55) / 0.06) ** 2)), { ...ir, seg: 24, sides: 10 }); m.tube([P3(q.x, q.h - 6.5, q.y), P3(q.x, q.h - 4, q.y), P3(q.x, q.h - 0.5, q.y)], (u) => 1.2 + 5 * Math.sqrt(u), { ...ir, seg: 12, sides: 16 }); continue; }
    const wall = [q.x + q.a * q.d, q.y + q.b * q.d], out = [q.x - q.a * 0.6, q.y - q.b * 0.6]; if (q.d > 24) continue;
    m.tube([P3(wall[0], q.h - 11, wall[1]), P3(...((t) => [t[0], q.h - 11.6, t[1]])([mix(wall[0], out[0], 0.55), mix(wall[1], out[1], 0.55)])), P3(out[0], q.h - 7.5, out[1])], 0.5, { ...ir, seg: 8 });
    m.tube([P3(wall[0], q.h - 14, wall[1]), P3(wall[0], q.h - 7, wall[1])], 1.2, { ...ir, seg: 2, sides: 6 }); m.tube([P3(out[0], q.h - 8.2, out[1]), P3(out[0], q.h - 6, out[1])], 1.35, { ...ir, seg: 3 });
    m.tube([P3(out[0], q.h - 13, out[1]), P3(out[0], q.h - 5, out[1]), P3(out[0], q.h - 1.2, out[1])], (u) => 0.55 + 0.75 * smooth(0.55, 1, u), { col: WOOD, mat: wod, sides: 8, seg: 10 });
  }
  return m;
}
/** The iron door, told from its hinge: it hangs on the north side and swings in, down the stair. */
function leaf() {
  const m = new G.Mesh(), w = 31, top = (u) => 38 + 15.4 * Math.sqrt(Math.max(0, 1 - (u * 2 - 1) ** 2)), wide = 6;
  for (let i = 0; i < wide; i++) { const a = i / wide, b = (i + 1) / wide - 0.006, n = 4; for (let k = 0; k < n; k++) { const u0 = mix(a, b, k / n), u1 = mix(a, b, (k + 1) / n); for (const s of [1, -1]) plate(m, [[s * 1.3, 0.4, u0 * w], [s * 1.3, 0.4, u1 * w], [s * 1.3, top(u1), u1 * w], [s * 1.3, top(u0), u0 * w]], [s, 0, 0], [0.1, 0.1, 0.12, 1], irn, [[u0 * w, 0], [u1 * w, 0], [u1 * w, 50], [u0 * w, 50]]); } }
  for (const h of [7, 21, 35]) { m.box(-2, h, 0.3, 2, h + 3.2, w - 0.3, { col: [0.055, 0.057, 0.07, 1], mat: irn, under: true }); for (let i = 0; i < 9; i++) for (const s of [1, -1]) m.tube([[s * 1.8, h + 1.6, 2 + i * 3.4], [s * 2.7, h + 1.6, 2 + i * 3.4]], (u) => 0.62 * (1 - u * 0.6), { col: [0.2, 0.2, 0.23, 1], mat: irn, sides: 7, seg: 2 }); }
  for (const s of [1, -1]) { m.tube(Array.from({ length: 17 }, (_, i) => [s * 2.6, 27 + Math.sin(i / 16 * TAU) * 2.3, w - 5 + Math.cos(i / 16 * TAU) * 2.3]), 0.42, { col: [0.3, 0.27, 0.22, 1], mat: irn, sides: 6, seg: 24 }); m.box(Math.min(s * 1.4, s * 2.3), 22.5, w - 6.6, Math.max(s * 1.4, s * 2.3), 32, w - 3, { col: [0.16, 0.14, 0.11, 1], mat: irn }); }
  return m;
}
/** Down below: bars and chains, straw to lie on, a post with a nail in it, and what the spiders have hung there. */
function below() {
  const m = new G.Mesh(), r = G.dice(77), F = -96, ir = { col: [0.13, 0.085, 0.06, 1], mat: irn, sides: 7 };
  for (const cx of [96, 160, 224]) for (const [wall, s] of [[144, -1], [192, 1]]) {
    // A gate of bars, each left standing open against the wall inside.
    const x0 = cx + 12.4, y0 = wall + s * 9; for (let i = 0; i < 6; i++) { const y = y0 + s * i * 4.1; m.tube([P3(x0, F + 0.5, y), P3(x0, F + 34, y)], 0.62, { ...ir, seg: 3 }); } for (const h of [3, 17, 33]) m.tube([P3(x0, F + h, y0 - s * 0.6), P3(x0, F + h, y0 + s * 21.4)], 0.75, { ...ir, seg: 2 });
    // Straw, along the far wall.
    const far = wall + s * 44; for (let i = 0; i < 150; i++) { const x = cx + r(-18, 6), y = far - s * r(1, 13), a = r(0, TAU), L = r(3, 7), h = F + r(0.3, 2.2); m.tube([P3(x, h, y), P3(x + Math.cos(a) * L, h + r(-0.2, 0.9), y + Math.sin(a) * L)], 0.17, { col: [0.42 + r(-0.08, 0.1), 0.31 + r(-0.06, 0.07), 0.11, 1], mat: [MAT.plain, 0.9, 0, 0], sides: 3, seg: 1 }); }
    // A chain from the wall.
    const px = cx - 15, link = (i) => add(P3(px + Math.sin(i * 0.7) * 0.5, F + 27 - i * 2.05, far - s * (1.6 + 0.12 * i)), [0, 0, 0]); for (let i = 0; i < 9; i++) { const c = link(i), t = i % 2; m.tube(Array.from({ length: 11 }, (_, k) => { const a = k / 10 * TAU; return add(c, [t ? Math.cos(a) * 0.8 : 0, Math.sin(a) * 1.5, t ? 0 : Math.cos(a) * 0.8]); }), 0.25, { ...ir, sides: 5, seg: 12 }); } const e = link(9.4); m.tube(Array.from({ length: 15 }, (_, k) => { const a = k / 14 * TAU; return add(e, [Math.cos(a) * 2.1, Math.sin(a) * 2.1 - 1, 0]); }), 0.5, { ...ir, seg: 18 });
  }
  // The post with the nail: the ring hangs here (cell-ring, 92,224).
  block(m, 90.2, 227, 93.8, 230.6, F, F + 27, WOOD, wod); block(m, 82, 227.4, 102, 230.2, F + 20.5, F + 23, WOOD, wod); m.tube([P3(92, F + 19, 227.4), P3(92, F + 19.5, 224.6)], 0.24, { ...ir, seg: 2, sides: 5 });
  // Webs: spokes from a corner of the roof, and threads across them.
  const web = (x, y, h, a0, a1, R, tilt) => { const c = P3(x, h, y), n = 7, arm = (k) => { const a = mix(a0, a1, k / (n - 1)), L = R * (0.8 + 0.35 * G.h3(k, x, y)); return [Math.cos(a) * L, -Math.abs(Math.sin(k * 1.7)) * tilt * L - 0.3 * L, -Math.sin(a) * L]; }, A = Array.from({ length: n }, (_, k) => arm(k)), th = { col: [0.62, 0.66, 0.78, 1], mat: [MAT.plain, 0.5, 0, 0], sides: 3 }; for (const v of A) m.tube([c, add(c, v)], 0.07, { ...th, seg: 1 }); for (let q = 1; q < 8; q++) for (let k = 0; k + 1 < n; k++) { const u = q / 8.3, p = add(c, mul(A[k], u)), e = add(c, mul(A[k + 1], u)), mid = add(mul(add(p, e), 0.5), [0, -0.12 * R * u, 0]); m.tube([p, mid, e], 0.055, { ...th, seg: 4 }); } };
  web(65, 187.5, -29, -1.5, 0, 22, 0.5); web(65, 148.5, -29, 0, 1.5, 19, 0.5); web(271, 187.5, -29, Math.PI, 4.7, 20, 0.5); web(271, 148.5, -29, 1.6, Math.PI, 24, 0.5); for (const cx of [96, 160, 224]) { web(cx - 23, 243.5, -29.5, -1.5, 0, 17, 0.6); web(cx + 23, 92.5, -29.5, 1.6, Math.PI, 18, 0.6); } web(289, 247, -6, -1.5, 0, 30, 0.5); web(447, 89, -6, 1.6, Math.PI, 28, 0.5);
  return m;
}
/** Stands between the hall and the moon, a little way off, with only the round window open in it. */
function night() { const m = new G.Mesh(), y = ROSE.y + 5, R = ROSE.r, c = [1, 1, 1, 1], w = (x0, x1, a, b) => plate(m, [P3(x0, a, y), P3(x1, a, y), P3(x1, b, y), P3(x0, b, y)], [0, 0, 1], c, mas); w(580, 1010, -10, ROSE.h - R); w(580, 1010, ROSE.h + R, 420); w(580, ROSE.x - R, ROSE.h - R, ROSE.h + R); w(ROSE.x + R, 1010, ROSE.h - R, ROSE.h + R); return m; }
/** What comes down in front of the gate, and goes up again when there is nobody to say it should not. */
function grate() { const m = new G.Mesh(), o = { col: [0.055, 0.05, 0.06, 1], mat: irn }; for (let i = -3; i <= 3; i++) { m.box(i * 7.6 - 0.95, 4, -0.95, i * 7.6 + 0.95, 74, 0.95, { ...o, under: true }); m.tube([[i * 7.6, 4.2, 0], [i * 7.6, -0.6, 0]], (u) => 1.25 * (1 - u) + 0.05, { ...o, sides: 6, seg: 2 }); } for (let h = 8; h < 74; h += 9.4) m.box(-25.5, h, -1.5, 25.5, h + 1.7, 0.2, { ...o, under: true }); return m; }
/** The key on its table, and the plain ring. */
function table() { const m = new G.Mesh(); block(m, 953, 178, 967, 190, 0, 3); block(m, 956, 180.5, 964, 187.5, 3, 15.5); block(m, 952, 177, 968, 191, 15.5, 18); return m; }
function key() { const m = new G.Mesh(), o = { col: [0.42, 0.36, 0.3, 1], mat: [MAT.iron, 0.3, 0, 0], sides: 8 }; m.tube(Array.from({ length: 21 }, (_, i) => [-4.2 + Math.cos(i / 20 * TAU) * 1.7, 0, Math.sin(i / 20 * TAU) * 1.7]), 0.42, { ...o, seg: 26 }); m.tube([[-2.6, 0, 0], [1, 0, 0], [5.4, 0, 0]], (u) => 0.44 + 0.2 * Math.exp(-(((u - 0.1) / 0.05) ** 2)), { ...o, seg: 16 }); for (const x of [3.2, 4.6]) m.box(x, -0.25, 0, x + 0.9, 0.25, 2.5, { ...o, under: true }); return m; }
function band() { const m = new G.Mesh(); m.tube(Array.from({ length: 25 }, (_, i) => [Math.cos(i / 24 * TAU) * 0.95, Math.sin(i / 24 * TAU) * 0.95, 0]), 0.21, { col: [1, 0.68, 0.22, 1], mat: gld, sides: 8, seg: 32 }); return m; }

// ------------------------------------------------------------------ and into the scene
/** The fires: a hot heart, and tongues that lean and go out. */
WL.keep.under = (T, dt, t, hero, eye) => {
  if (eye[0] < INDOORS || eye[0] > FURTHER) return; const { puff, throwBit, rnd, PUFF } = T;
  for (const q of FIRES) { const p = P3(q.x, q.h, q.y), d = Math.hypot(p[0] - eye[0], p[2] - eye[2]); if (d > 330) continue; const b = q.bowl ? 1.9 : 1, sd = q.x * 0.37 + q.y * 0.71;
    puff(add(p, [0, 0.4 * b, 0]), 2.1 * b, [4.6, 2.5, 0.75], 0.95, PUFF.fire, sd, (t * 1.3 + sd) % 1); puff(add(p, [Math.sin(t * 5 + sd) * 0.4, 2.3 * b, 0]), 2.7 * b, [3.8, 1.35, 0.2], 0.85, PUFF.fire, sd + 2, (t * 1.7 + sd * 3) % 1); puff(add(p, [Math.sin(t * 7.3 + sd * 2) * 0.7, 4.6 * b, Math.cos(t * 6 + sd) * 0.4]), 2.1 * b, [2.8, 0.62, 0.07], 0.6, PUFF.fire, sd + 4, (t * 2.1 + sd * 5) % 1);
    if (d < 150 && Math.random() < dt * 1.6 * b) throwBit(add(p, [rnd(-1, 1), 3, rnd(-1, 1)]), [rnd(-3, 3), rnd(9, 20), rnd(-3, 3)], { col: [3.6, 1.2, 0.2], life: rnd(0.5, 1.2), size: rnd(0.12, 0.28), fall: -3 }); }
};
/** For whatever is further down: more to be made, more to see by, and what this was made with. */
Object.assign(WL.keep, { parts: [], lit: [], tools: { P3, plate, block } });
const scene = WL.scenes.glide;
WL.scenes.glide = (E, more) => {
  const s = scene(E, more), him = s.him, inside = [], lamps = [...K.lamps, ...WL.keep.lit].map((l) => ({ ...l, seed: G.h3(l.x, l.y, 3) })); let was = false, kept = null, pulled = 47;
  let door = null, swung = 0, prizes = [];
  // Made a piece at a time on his way to the gate, or all that is left of it if he is in there before that.
  const PARTS = [[() => { /* Its walls are made with the last door up, or there would be stone across the way when it goes. */ const c = K.changes.find((q) => q.id === "under-door"), f = K.far?.get("under-door") ?? 0; c?.set(C, 1); try { return shell(); } finally { c?.set(C, f); } }], [ribs], [rose, { noShadow: 1, glow: 1.6 }], [cloths], [holders, { noShadow: 1 }], [below, { noShadow: 1 }], [table], [night, { castOnly: 1 }], [leaf, {}, (o) => { door = o; }], [key, {}, (o) => prizes.push({ o, id: "keep-key", at: P3(960, 19.2, 184) })], [band, {}, (o) => prizes.push({ o, id: "cell-ring", at: P3(92, -96 + 18.6, 225.2) })], ...WL.keep.parts], took = [];
  const build = () => { const q = PARTS.shift(); if (!q) return; const t0 = performance.now(), o = { gpu: E.upload(q[0](), !!q[1]?.many), sway: 0, ...q[1] }; inside.push(o); q[2]?.(o, E); took.push(q[0].name + " " + (performance.now() - t0).toFixed(0)); if (!PARTS.length) WL.keep.took = took.join(", "); };
  let due = 0;
  const clear = (a, b) => { const n = Math.ceil(Math.hypot(...sub(b, a)) / 2.5); for (let q = 1; q <= n; q++) { const p = add(a, mul(sub(b, a), q / n)), i = Math.floor((p[0] - X0) / 8), j = Math.floor(-p[2] / 8), k = j * W + i; if (!open(i, j) || p[1] < C.floor[k] + 2.5 || p[1] > roof(k, p[0] - X0, -p[2]) - 2.5) return (q - 1) / n; } return 1; };
  /** Whether there is a doorway, or a wall close to, anywhere between him and the eye: it would have the door's own side across half of what he can see. */
  const strait = (a, b) => { const d = [b[0] - a[0], 0, b[2] - a[2]], L = Math.hypot(d[0], d[2]) || 1, n = [-d[2] / L, d[0] / L], N = Math.ceil(L / 3), shut = (x, z) => { const i = Math.floor((x - X0) / 8), j = Math.floor(-z / 8); return !open(i, j) || roof(j * W + i, x - X0, -z) < a[1] + 2; }; for (let q = 0; q <= N; q++) { const x = a[0] + d[0] * q / N, z = a[2] + d[2] * q / N; if (shut(x + n[0] * 13, z + n[1] * 13) || shut(x - n[0] * 13, z - n[1] * 13)) return true; } return false; };
  let room = 47, lift = null; const bars = { gpu: E.upload(grate()), sway: 0 }, sill = WL.heightAt(s.fine, 0, -2292); s.things.push(bars);
  const go = s.go; s.go = (dt, t) => {
    if (kept) { Object.assign(s, kept); kept = null; } go(dt, t); const now = him.x > INDOORS && him.x < FURTHER && !WL.gulch?.here(him.x), up = WL.keep.stands ? 1 : 0; lift = lift === null ? up : lift + clamp(up - lift, -dt / 2.6, dt / 2.6); bars.model = WL.M4.trs([0, sill + smooth(0, 1, lift) * 46, -2287.4], 0, 1); bars.hidden = Math.hypot(him.x, him.y - 2290) > 1500; s.within = now; if (!now) { was = false; if (PARTS.length && --due < 0 && Math.hypot(him.x, him.y - 2290) < 1100) { build(); due = 12; } return; } while (PARTS.length) build(); const first = !was; was = true;
    const x = him.x - X0, y = him.y, deep = him.g.cam.elev < -30, low = x < 520 && y > 384, hall = x > 690, ahead = [him.x + Math.sin(him.yaw) * 50, him.y + Math.cos(him.yaw) * 50];
    kept = { things: s.things, motes: s.motes, sunCol: s.sunCol, sunDir: s.sunDir, zen: s.zen, mid: s.mid, hor: s.hor, gold: s.gold, bounce: s.bounce, fogD: s.fogD, fogH: s.fogH, fogB: s.fogB, exposure: s.exposure, shadowR: s.shadowR, bloom: s.bloom };
    const wide = him.g.taken.has("crypt-door") ? 1 : 0; swung = first ? wide : mix(swung, wide, 1 - Math.exp(-dt * 1.8)); door.model = WL.M4.trs(P3(DOOR.x, 0, DOOR.y1 - 0.5), swung * 1.75, 1);
    // The door past the gaoler goes up as far as the game says it has, and what is behind it lights the hall as it does.
    WL.keep.each?.(him.g, t); for (const l of lamps) if (l.gone && him.g.taken.has(l.gone)) l.k = 0;
    if (WL.keep.slab) { const { slab, ember, pit } = WL.keep, f = K.far?.get("under-door") ?? 0, e = smooth(0, 1, f); slab.model = WL.M4.trs([0, e * 79, 0], 0, 1); slab.hidden = f >= 1; ember.hidden = f > 0.03; pit.hidden = !f; for (const l of lamps) if (l.x === 368 && l.y === 936) { l.col = [1, 0.17, 0.045]; l.k = 150 * e; } else if (l.x === 368 && l.y === 838) l.k = 20 * (1 - e); }
    for (const { o, id, at } of prizes) { o.hidden = him.g.taken.has(id); o.model = WL.M4.trs(at, id === "keep-key" ? 0.5 : 0.35 * Math.sin(t * 0.9), 1); }
    s.things = [...inside, ...s.things.filter((q) => q.his || s.brawl?.things.includes(q))]; s.motes = [];
    Object.assign(s, { sunCol: hall ? [2.6, 3.6, 6.4] : [0, 0, 0], sunDir: norm([0.05, 0.62, -0.86]), zen: low ? [0.062, 0.076, 0.15] : [0.034, 0.05, 0.1], mid: low ? [0.074, 0.068, 0.098] : [0.036, 0.044, 0.07], hor: [0.03, 0.028, 0.03], gold: [0, 0, 0], bounce: [0.03, 0.022, 0.016], fogD: 0.0008, fogH: 60, fogB: him.g.cam.elev < -130 ? -168 : deep ? -96 : 0, shadowR: [70, 170, 420], exposure: (s.exposure ?? 1) * 1.5 });
    const near = lamps.map((l) => [Math.hypot(X0 + l.x - ahead[0], l.y - ahead[1]) + 0.5 * Math.hypot(X0 + l.x - him.x, l.y - him.y) + (Math.abs((l.y ?? 0)) < 0 ? 0 : 0), l]).sort((a, b) => a[0] - b[0]).slice(0, 5);
    s.lights = [{ ...s.lights[0], k: 14 }, ...near.map(([, l]) => { const f = 0.86 + 0.1 * Math.sin(t * 9 + l.seed * 40) + 0.07 * Math.sin(t * 23 + l.seed * 90); return { at: [X0 + l.x, l.z + 3, -l.y], r: l.reach * 1.3, col: l.col ?? [1, 0.47, 0.15], k: (l.k ?? (l.y > 610 && l.x < 520 ? 135 : l.y > 380 && l.x < 520 ? 80 : 46)) * f, fog: 0.2 }; })];
    // The eye comes in as far as it has to, and goes out again slowly.
    if (s.cam && !s.cam.held) { const c = s.cam, head = [c.at[0], Math.max(c.at[1], c.eye[1] - 3), c.at[2]], h = [him.x, WL.keep.floor(him.x, him.y) + 23, -him.y], far = clear(h, c.eye), d = Math.hypot(...sub(c.eye, h)), tight = strait(h, c.eye) ? 25 : 60; room = first ? tight : mix(room, tight, 1 - Math.exp(-dt * (tight < room ? 7 : 2.5))); const want = Math.min(room, Math.max(9, d * far - 1.5)); pulled = first || want < pulled ? want : Math.min(want, pulled + dt * 40); const eye = add(h, mul(sub(c.eye, h), Math.min(1, pulled / d))); /* Brought up close behind him it goes on looking the way it was, and not down at his feet. */ s.cam = { ...c, eye, at: add(c.at, mul(sub(eye, c.eye), smooth(0.8, 0.35, pulled / d))) }; }
  };
  return s;
};
})();
