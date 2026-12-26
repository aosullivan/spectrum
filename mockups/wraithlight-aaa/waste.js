// The burnt land, east of the river of fire: the bridge over it, the last soldier's post, and the raiders' camp. Load it
// after data/waste.js, oasis.js, keep.js and mire.js. Where all of it lies, who is in it and what burns are the game's own
// (lib/rpg/lands.ts, borders.ts, world.ts); this says how far he can go in it, what it looks like, and what light falls on it.
"use strict";
window.WL = window.WL || {};
if (window.WASTE && WL.sands) (() => {
const G = WL.geo, { clamp, add, sub, mul, norm, MAT, h3, noise } = G, TAU = Math.PI * 2, W = window.WASTE, P = W.places, { lin } = WL;
const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); }, mix = (a, b, t) => a + (b - a) * t, mix3 = (a, b, t) => a.map((v, i) => mix(v, b[i], t)), k3 = (c, m) => c.map((v) => v * m), q4 = (c, k = 1) => [c[0] * k, c[1] * k, c[2] * k, 1], n = (v, f, least = 3) => Math.max(least, Math.round(v / f));
window.GLIDE.feats = window.GLIDE.feats.concat([...W.feats, ...(window.FORT?.feats ?? []), ...(window.FELLS?.feats ?? [])].filter((q) => q[0] !== "?" && q[0] !== "FALLEN_LOG"));
// Nothing white lies on worked stone here either (keep.js has said so for under a roof).
{ const S = WL.glsl, sub1 = (x) => (typeof x === "string" ? x.replace("&&vP.x<1e4) al=", "&&vP.x<1960.) al=") : x); if (WL.keep && !S.MESH_F.includes("&&vP.x<1e4) al=")) window.FAILED = "snow on stone is not where it was"; S.MESH_F = sub1(S.MESH_F); for (const k in S.ALL) S.ALL[k] = S.ALL[k].map(sub1); }
// ------------------------------------------------------------------ how far he can go
const PATH = [[600, 1580, 170], [750, 1671, 190], [1028, 1559, 200], [1270, 1293, 200], [1400, 1176, 190], [1593, 1169, 190], [1925, 1253, 190], [2130, 1288, 170], [2400, 1295, 230], [2640, 1000, 225], [2850, 750, 215]];
const beyond = (x, y) => { let d = Infinity; for (let i = 1; i < PATH.length; i++) { const [ax, ay, ar] = PATH[i - 1], [bx, by, br] = PATH[i], t = clamp(((x - ax) * (bx - ax) + (y - ay) * (by - ay)) / ((bx - ax) ** 2 + (by - ay) ** 2)); d = Math.min(d, Math.hypot(x - ax - (bx - ax) * t, y - ay - (by - ay) * t) - ar - (br - ar) * t); } return d; };
const was = WL.sands.beyond; WL.sands.beyond = (x, y) => Math.min(was(x, y), beyond(x, y));
const deep = (x, y) => smooth(1960, 2260, x) * smooth(-380, -200, y);
// ---------------------------------------------------------------------- its light
// It is always late here. The sun is a red one, low down behind smoke, and the fire shows on the under side of the cloud.
const RED = { sunCol: k3([1, 0.5, 0.24], 6.4), zen: k3(lin("#3b3358"), 1.0), mid: k3(lin("#8d5268"), 1.0), hor: k3(lin("#ff8f45"), 1.25), gold: k3(lin("#ffb04a"), 1.9), bounce: [0.15, 0.05, 0.028], fogD: 0.0011 }, COLS = ["zen", "mid", "hor", "gold", "bounce"];
const weather = WL.sands.weather; WL.sands.weather = (s, dt) => {
  weather(s, dt); const e = s.cam.eye, h = e[0] > 1e4 ? 0 : deep(e[0], -e[2]); if (h <= 0) { if (s.ash) { for (const c of COLS) s[c] = WL.DUSK[c]; if (s.motes[1]) s.motes[1].n = s.ash.n; s.ash = null; } return; }
  s.ash ??= { n: s.motes[1]?.n ?? 0 }; for (const c of COLS) s[c] = mix3(WL.DUSK[c], RED[c], h); const away = s.sunCol[0] / WL.DUSK.sunCol[0]; s.sunCol = k3(mix3(WL.DUSK.sunCol, RED.sunCol, h), away); s.fogD += h * (RED.fogD - WL.DUSK.fogD); if (s.motes[1]) s.motes[1].n = Math.round(s.ash.n * (1 - h));
};
// ------------------------------------------------------------------ the ground, let out to the east, and the river cut into it
const OVER = W.fire.crossings.find((c) => c.what === "bridge"), C = { x: (OVER.near.x + OVER.far.x) / 2, y: (OVER.near.y + OVER.far.y) / 2 }, SPAN = Math.hypot(OVER.far.x - OVER.near.x, OVER.far.y - OVER.near.y), DX = (OVER.far.x - OVER.near.x) / SPAN, DY = (OVER.far.y - OVER.near.y) / SPAN, LONG = 47, WIDE = 17;
/** How far along the bridge a place is, from the middle of it, and how far to one side. */
const along = (x, y) => [(x - C.x) * DX + (y - C.y) * DY, -(x - C.x) * DY + (y - C.y) * DX];
const LINE = W.fire.line, midAt = (y) => { const q = LINE.findIndex((p, i) => i && y <= p[1] && y >= LINE[i - 1][1]); return q < 1 ? null : mix(LINE[q - 1][0], LINE[q][0], (y - LINE[q - 1][1]) / (LINE[q][1] - LINE[q - 1][1])); };
let isLava = () => false;
{ const f = window.GLIDE.fine, un = (t) => { const r = atob(t), b = new Uint8Array(r.length); for (let i = 0; i < r.length; i++) b[i] = r.charCodeAt(i); return b; }, strips = [W, window.FORT, window.FELLS].filter(Boolean); let N = f.n, h = new Int16Array(un(f.h).buffer), w = un(f.s);
  // One strip further at a time: this land first, and then what is round the fort at the far end of it (data/fort.js), if that is loaded.
  for (const V of strips) { const M = N, h0 = h, w0 = w, h1 = new Int16Array(un(V.h).buffer), s1 = un(V.s); let e = 0; if (V.was !== M) { window.FAILED = "the ground does not join on at " + M; break; } N = V.n; h = new Int16Array(N * N); w = new Uint8Array(N * N * 4);
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const k = j * N + i; w[k * 4 + 3] = 255; if (i < M && j < M) { const o = j * M + i; h[k] = h0[o]; w[k * 4] = w0[o * 4]; w[k * 4 + 1] = w0[o * 4 + 1]; w[k * 4 + 2] = w0[o * 4 + 2]; } else { h[k] = h1[e]; w[k * 4] = s1[e * 3]; w[k * 4 + 1] = s1[e * 3 + 1]; w[k * 4 + 2] = s1[e * 3 + 2]; e++; } } }
  // Nothing grows on what used to be a floor.
  if (window.FORT) { const A = window.FORT.at; for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) if (Math.abs(f.x0 + i * f.step - A.x) < 182 && Math.abs(f.y0 + j * f.step - A.y) < 152) w[(j * N + i) * 4] = w[(j * N + i) * 4 + 1] = 0; }
  const hot = new Uint8Array(N * N); for (const V of strips) for (const q of V.lava) { const i = q % V.n, j = Math.floor(q / V.n), k = j * N + i, x = f.x0 + i * f.step, y = f.y0 + j * f.step, m = midAt(y); if (m !== null && Math.abs(x - m) < 70) continue; hot[k] = 1; w[k * 4 + 2] = 255; w[k * 4] = 0; h[k] -= 3 * 64; }
  for (let j = 0; j < N; j++) { const y = f.y0 + j * f.step, m = midAt(y); if (m === null) continue; const at = (x) => h[j * N + Math.round((x - f.x0) / f.step)] / 64, lvl = Math.min(at(m - 72), at(m + 72)) - 7; for (let i = Math.floor((m - 80 - f.x0) / f.step); f.x0 + i * f.step < m + 80; i++) { const k = j * N + i, x = f.x0 + i * f.step, d = Math.abs(x - m) + 7 * (noise(x * 0.05, y * 0.05, 3) - 0.5), cut = smooth(W.fire.half + 9, W.fire.half - 7, d); if (cut <= 0) continue; h[k] = Math.round(mix(h[k] / 64, lvl, cut) * 64); w[k * 4] = 0; w[k * 4 + 1] = 252; if (cut > 0.8) { w[k * 4 + 2] = 255; hot[k] = 1; } } }
  const pack = (u) => { let t = ""; for (let i = 0; i < u.length; i += 32768) t += String.fromCharCode.apply(null, u.subarray(i, i + 32768)); return btoa(t); }; f.h = pack(new Uint8Array(h.buffer)); f.s = pack(w); f.n = N;
  isLava = (x, y) => { const i = Math.round((x - f.x0) / f.step), j = Math.round((y - f.y0) / f.step); return i >= 0 && j >= 0 && i < N && j < N && !!hot[j * N + i] && !(Math.abs(along(x, y)[0]) < LONG + 9 && Math.abs(along(x, y)[1]) < WIDE + 2); }; }
/** The road goes up a little over it, and down again. */
const deck = (a) => 1.2 + 3.4 * (1 - (a / (LONG + 9)) ** 2);
const heightAt = WL.heightAt; if (heightAt) WL.heightAt = (F, x, z) => { if (x < C.x + 90 && x > C.x - 90 && Math.abs(-z - C.y) < 90) { const [a, o] = along(x, -z); if (Math.abs(a) < LONG + 9 && Math.abs(o) < WIDE + 1.5) return mix(deck(a), Math.max(0, heightAt(F, x, z)), smooth(LONG - 2, LONG + 9, Math.abs(a))); } return heightAt(F, x, z); };
const bare = WL.sands.bare, onPost = (x, y) => Math.hypot(x - P.soldier.x, y - P.soldier.y) < 62, onCamp = (x, y) => Math.hypot(x - P.raiders.x, y - P.raiders.y) < 74; WL.sands.bare = (x, y) => { if (x < C.x + 90 && x > C.x - 90 && Math.abs(y - C.y) < 90) { const [a, o] = along(x, y); if (Math.abs(a) < LONG + 12 && Math.abs(o) < 30) return true; } return (x > 2300 && (onPost(x, y) || onCamp(x, y))) || bare(x, y); };
// ------------------------------------------------------------------ what is left standing there
const COAL = [0.02, 0.017, 0.019], ROT = [0.075, 0.045, 0.036];
/** A tree that has been burnt: black, cracked in squares, and in the cracks, low down, not out yet. */
const burnt = (seed, girth, o = {}) => (f) => { const m = G.gnarled(seed, { fine: f < 2 ? 2 : 1, girth, lean: 0.14, ...o }); for (let i = 0; i < m.p.length / 3; i++) { const y = m.p[i * 3 + 1], u = m.p[i * 3] * 60, v = y * 34, w = m.p[i * 3 + 2] * 60, a = Math.abs(noise(u, v, w) - 0.5), lit = smooth(0.075, 0.02, a) * smooth(0.5, 0.06, y) * smooth(0.35, 0.6, noise(u * 0.2 + 5, v * 0.2, w * 0.2)), c = mix3(COAL, ROT, noise(u * 0.4, v * 0.3, w * 0.4 + 9) * 0.8); if (lit > 0.4 && f < 2) { m.c[i * 4] = 1; m.c[i * 4 + 1] = 0.2; m.c[i * 4 + 2] = 0.02; m.m[i * 4] = MAT.glow; m.m[i * 4 + 1] = 1; m.m[i * 4 + 2] = 0.16 * lit; } else { m.c[i * 4] = c[0]; m.c[i * 4 + 1] = c[1]; m.c[i * 4 + 2] = c[2]; } } return m; };
Object.assign(WL.KINDS, { burnt: [() => burnt(41, 0.05)(1), () => burnt(41, 0.05)(3.2)], burnt2: [() => burnt(93, 0.07, { spread: 0.8 })(1), () => burnt(93, 0.07, { spread: 0.8 })(3.2)] });
const tree = (kind, x, y, s) => (x < 2010 || y < -300 || y > 3000 ? kind : s > 0.45 ? "burnt" : "burnt2");
// ------------------------------------------------------------------ the bridge
const BASALT = [0.13, 0.108, 0.122], PALE = [0.27, 0.215, 0.2], stone = (k = 1, c = BASALT) => ({ col: q4(c, k), mat: [MAT.masonry, 0.78, 0, 0] }), IRON = { col: [0.05, 0.045, 0.05, 1], mat: [MAT.iron, 0.42, 0, 0] }, WOOD = [0.11, 0.075, 0.055], wood = (k = 1, c = WOOD) => ({ col: q4(c, k), mat: [MAT.wood, 0.85, 0, 0] });
/** Something square-edged from one place to another, `w` across and `h` deep. */
const beam = (m, a, b, w, h, o) => { const t = new G.Mesh(), d = sub(b, a), L = Math.hypot(...d), Z = norm(d), X = norm(G.cross(Math.abs(Z[1]) > 0.95 ? [1, 0, 0] : [0, 1, 0], Z)), Y = G.cross(Z, X); t.box(-w / 2, -h / 2, 0, w / 2, h / 2, L, { ...o, under: true }); for (let i = 0; i < t.p.length; i += 3) { const [x, y, z] = [t.p[i], t.p[i + 1], t.p[i + 2]], [u, v, q] = [t.n[i], t.n[i + 1], t.n[i + 2]]; for (let k = 0; k < 3; k++) { t.p[i + k] = a[k] + X[k] * x + Y[k] * y + Z[k] * z; t.n[i + k] = X[k] * u + Y[k] * v + Z[k] * q; } } m.merge(t); };
const line = (m, a, b, sag, r, o, seg = 10) => m.tube(Array.from({ length: seg + 1 }, (_, i) => { const u = i / seg; return add(add(a, mul(sub(b, a), u)), [0, -sag * 4 * u * (1 - u), 0]); }), r, { sides: 5, seg, uv: (u, v) => [v, u * 30], ...o });
/** x along it, z across. One great arch, with the fire on the under side of it, a wall each side that has lost some of its stones, and four posts with a fire on each. */
function bridge(f) {
  const m = new G.Mesh(), r = G.dice(8), L = LONG + 9, under = (x) => { const t = Math.abs(x) / 38; return t < 1 ? -7 + 6.6 * Math.sqrt(1 - t * t) * 1.02 : -9; }, mas = [MAT.masonry, 0.78, 0, 0];
  for (const s of [-1, 1]) m.grid(n(72, f, 24), n(8, f, 3), (u, v) => { const x = (u - 0.5) * 2 * L; return [x, mix(under(x), deck(x) - 0.3, v), s * (WIDE + 2.2)]; }, { flip: s < 0, uv: (u, v) => [(u - 0.5) * 2 * L, v * 12], col: (u, v, p) => { const g = smooth(2, -7, p[1]); return [0.13 + 0.2 * g, 0.108 + 0.02 * g, 0.12, 1]; }, mat: mas });
  m.grid(n(72, f, 24), 4, (u, v) => { const x = (u - 0.5) * 2 * L; return [x, under(x), (v - 0.5) * 2 * (WIDE + 2.2)]; }, { flip: true, uv: (u, v) => [u * 110, v * 40], col: [0.3, 0.075, 0.03, 1], mat: mas });
  // The way over: slabs, sunk and split, none of them quite level.
  for (let x = -L; x < L - 1; x += 6.2) for (let k = 0; k < 4; k++) { const w = WIDE / 2, z = (k - 2) * w + (Math.round(x / 6.2) % 2 ? 1.6 : 0), y = deck(x + 3) + (r() - 0.5) * 0.35, t = r(); m.box(x + 0.15, y - 1.6, Math.max(-WIDE, z + 0.15), x + 6.05, y, Math.min(WIDE, z + w - 0.15), { ...stone(0.9 + r() * 0.9, t < 0.3 ? PALE : BASALT) }); }
  for (const s of [-1, 1]) for (let x = -L + 3; x < L - 6; x += 7.4) { const gone = r(), h = gone < 0.16 ? 0.8 : gone < 0.34 ? 3 + r() * 2 : 7.2 + r() * 0.5, y = deck(x + 3.5); m.box(x, y - 2, s * (WIDE + 2) - 1.9, x + 7.2, y + h, s * (WIDE + 2) + 1.9, stone(0.9 + r() * 0.5)); if (h > 7) m.box(x - 0.3, y + h, s * (WIDE + 2) - 2.5, x + 7.5, y + h + 1.3, s * (WIDE + 2) + 2.5, stone(1.2, PALE)); }
  for (const s of [-1, 1]) for (const e of [-1, 1]) { const x = e * (LONG + 5), z = s * (WIDE + 3.2), y = deck(x); m.box(x - 3.6, y - 8, z - 3.6, x + 3.6, y + 15, z + 3.6, stone(1)); m.box(x - 4.5, y + 15, z - 4.5, x + 4.5, y + 17, z + 4.5, stone(1.2, PALE)); m.box(x - 4.3, y - 1, z - 4.3, x + 4.3, y + 2.5, z + 4.3, stone(1.1, PALE)); m.tube([[x, y + 17, z], [x, y + 18.4, z], [x, y + 20.6, z]], (u) => 1.5 + 2.6 * u, { sides: n(14, f, 6), seg: 4, ...IRON }); for (let k = 0; k < 6; k++) { const a = k / 6 * TAU; m.tube([[x + Math.cos(a) * 4.1, y + 20.4, z + Math.sin(a) * 4.1], [x + Math.cos(a) * 4.9, y + 22.6, z + Math.sin(a) * 4.9]], (u) => 0.4 * (1 - u) + 0.05, { sides: 5, seg: 2, ...IRON }); } }
  return m;
}
const FIRES = [-1, 1].flatMap((s) => [-1, 1].map((e) => { const a = e * (LONG + 5), o = s * (WIDE + 3.2); return [C.x + DX * a - DY * o, deck(a) + 20.4, -(C.y + DY * a + DX * o)]; }));
WL.waste = { packs: ["raiders"], beyond, deep, tree, places: P, PATH, C, along, isLava, deck, FIRES, tools: { n, beam, line, stone, wood, IRON, WOOD, BASALT, PALE, COAL, smooth, mix, mix3, q4 }, sets: [], lit: [] };

// ------------------------------------------------------------------ all of it stood up
const ROUND = [-1, 1].flatMap((e) => Array.from({ length: 29 }, (_, i) => { const a = -LONG - 9 + i * 4, o = e * (WIDE + 2.2); return [C.x + DX * a - DY * o, C.y + DY * a + DX * o, 4, 1e9]; }));
const HARM = 0.09, EVERY = 0.42;
const goer = WL.goer; WL.goer = (D, solids, more) => goer(D, [...solids, ...ROUND, ...(WL.waste.solids ?? [])], more);
const scene = WL.scenes.glide; WL.scenes.glide = (E, more) => {
  const s = scene(E, more), him = s.him, g = him.g, H = (x, y) => WL.heightAt(E.inFine?.(s, x, y) === false ? s.far : s.fine, x, -y), sets = [], T = WL.M4.trs, near = (p, by, far, ...pair) => { sets.push({ p, by, far, pair }); s.things.push(...pair); }, two = (make, model, o = {}) => [1, 2.6].map((f) => ({ gpu: E.upload(make(f)), model, sway: 0, ...o }));
  near(C, 260, 1700, ...two(bridge, T([C.x, 0, -C.y], Math.atan2(DY, DX), 1))); for (const make of WL.waste.sets) make({ near, two, T, H, E, s });
  const fires = FIRES.map((p, i) => ({ gpu: null, sway: 4, noShadow: true, model: T(p, i, 0.42) })), tongues = E.upload(WL.fire.tongues()); for (const q of fires) { q.gpu = tongues; s.things.push(q); }
  let sear = 0; const go = s.go; s.go = (dt, t) => {
    go(dt, t); const { x, y } = s.where; for (const { p, by, far, pair } of sets) { const d = Math.hypot(x - p.x, y - p.y), close = d < by; pair[0].hidden = !close; pair[1].hidden = close || d > far; pair[1].noShadow = pair[0].noShadow || d > 1200; }
    const d = Math.hypot(x - C.x, y - C.y); fires.forEach((q, i) => { q.hidden = d > 1300; q.glow = 0.9 + 0.14 * Math.sin(t * 11 + i * 2) + 0.1 * Math.sin(t * 27 + i); }); if (d < 500) FIRES.forEach((p, i) => s.lights.splice(2, 0, { at: add(p, [0, 4, 0]), r: 80, col: [1, 0.42, 0.12], k: 12 + 2 * Math.sin(t * 9 + i * 2), fog: 0.45 }));
    for (const f of WL.waste.lit) f(s, t, x, y);
    // What the game does with molten rock (game.ts, wade): so much, so often, until he is out of it, or has the soldier's boots on.
    sear = Math.max(0, sear - dt); if (g.down <= 0 && !g.kit.boots && x > 1960 && isLava(him.x, him.y) && !(him.air)) { him.note = ["The ground is burning you", g.t + 0.5]; if (sear <= 0) { sear = EVERY; if (g.mage.singed(HARM)) { g.jolt = Math.max(g.jolt ?? 0, 0.35); if (g.mage.life <= 0) g.fall?.(); } } }
  };
  return s;
};
/** Heat over the fire: sparks going up out of it, slow smoke, and light on whatever is by it. */
const under = (T, dt, t, hero, eye) => {
  const { ground, puff, throwBit, rnd, PUFF, lights } = T; if (eye[0] < 1700 || eye[0] > 1e4) return; const near = -eye[2], spots = [];
  for (let k = -5; k <= 5; k++) { const y = Math.round(near / 60) * 60 + k * 60, x = midAt(y); if (x !== null) spots.push([x, y]); }
  spots.forEach(([x, y]) => { const far = Math.hypot(x - eye[0], y - near); if (far > 420) return; const base = ground(x, y); if (Math.random() < dt * 5) throwBit([x + rnd(-28, 28), base + 1, -y + rnd(-28, 28)], [rnd(-3, 3), rnd(9, 22), rnd(-3, 3)], { col: [4, 1.1, 0.15], life: rnd(1, 2.6), size: rnd(0.16, 0.34), fall: -3, drag: 0.5 }); const i = h3(x, y, 2) * 9, u = (t * 0.06 + i) % 1; puff([x + 14 * Math.sin(i * 7), base + 4 + u * 46, -y + 12 * Math.cos(i * 5)], 13 + u * 26, [0.05, 0.035, 0.04], 0.2 * Math.sin(u * Math.PI), PUFF.smoke ?? 0, i + t * 0.03); });
  spots.map(([x, y]) => [Math.hypot(x - hero.x, y - hero.y), x, y]).sort((a, b) => a[0] - b[0]).slice(0, 3).forEach(([d, x, y]) => { if (d < 260) lights.push({ at: [x, ground(x, y) + 9, -y], r: 105, col: [1, 0.3, 0.06], k: 26 + 4 * Math.sin(t * 1.3 + y), fog: 0.35 }); });
};
WL.waste.under = under;
})();
