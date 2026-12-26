// The two pictures: what is standing where, and what light it is in. Places
// come from data/, which is the game's own; the rest is how it is dressed.
"use strict";
window.WL = window.WL || {};
(() => {
const G = WL.geo, { clamp, mix, dice, MAT } = G, lin = WL.lin;
const K = 0.21; // his model is in hundredths of him, and he is 21 units tall
const scale = (c, k) => c.map((x) => x * k);
const dirOf = (az, el) => [Math.sin(az) * Math.cos(el), Math.sin(el), -Math.cos(az) * Math.cos(el)];
const TREES = { TREE_GNARLED_A: "a", TREE_GNARLED_C: "c", TREE_GNARLED_B: "b", TREE_OAK: "oak", TREE_BIRCH: "birch", TREE_WILLOW: "oak", TREE_DEAD_PINE: "dead", TREE_PINE_LIVE: "fir" };

/** Each kind close to, and simpler for far off. */
const KINDS = {
  a: [() => G.gnarled(3), () => G.gnarled(3, { fine: 2, sides: 6 })], a2: [() => G.gnarled(12, { spread: 1.15 }), () => G.gnarled(12, { fine: 2, sides: 6 })], c: [() => G.gnarled(8, { spread: 0.9, girth: 0.044 }), () => G.gnarled(8, { fine: 2, sides: 5 })], b: [() => G.gnarled(21, { fine: 2, girth: 0.034 }), () => G.gnarled(21, { fine: 1, sides: 4 })],
  oak: [() => G.gnarled(5, { leaf: 26, leafCol: [0.16, 0.24, 0.035] }), () => G.gnarled(5, { fine: 2, sides: 5, leaf: 22, leafCol: [0.16, 0.24, 0.035] })], gold: [() => G.gnarled(6, { leaf: 26, leafCol: [0.62, 0.34, 0.04] }), () => G.gnarled(6, { fine: 2, sides: 5, leaf: 22, leafCol: [0.62, 0.34, 0.04] })], birch: [() => G.gnarled(17, { leaf: 20, girth: 0.03, leafCol: [0.5, 0.36, 0.05] }), () => G.gnarled(17, { fine: 2, sides: 5, girth: 0.03, leaf: 18, leafCol: [0.5, 0.36, 0.05] })],
  dead: [() => G.fir(4, false), () => G.fir(4, false, 1)], fir: [() => G.fir(9, true), () => G.fir(9, true, 1)], stone: [() => G.menhir(5, 0.17, 0.11), () => G.menhir(5, 0.17, 0.11, { n: 18 })], stone2: [() => G.menhir(9, 0.23, 0.12), () => G.menhir(9, 0.23, 0.12, { n: 18 })], rune: [() => G.menhir(14, 0.17, 0.1, { rune: true, n: 80 }), () => G.menhir(14, 0.17, 0.1, { rune: true, n: 20 })], rock: [() => G.boulder(2), () => G.boulder(2, 14)], rock2: [() => G.boulder(6), () => G.boulder(6, 14)], fern: [() => G.fern(3, [0.2, 0.085, 0.025]), () => G.fern(3, [0.2, 0.085, 0.025], false)], bush: [() => G.gnarled(31, { fine: 2, girth: 0.03, spread: 1.6, leaf: 30, leafCol: [0.08, 0.15, 0.035] }), () => G.gnarled(31, { fine: 1, sides: 4, girth: 0.03, spread: 1.6, leaf: 26, leafCol: [0.08, 0.15, 0.035] })],
};

/** Everything that grows and stands on the moor, near versions close to and simple ones far off. */
function dress(E, d, near, eye, o = {}) {
  const things = [], F = near, H = (x, y) => WL.heightAt(E.inFine(F, x, y) ? F.fine : F.far, x, -y), put = {};
  const add = (k, q) => (put[k] ??= []).push(q);
  const r = dice(99); for (const f of d.feats) {
    const [n, x, y, h] = f; if (o.skip?.(x, y, n)) continue; const dx = x - eye[0], dz = -y - eye[2], dist = Math.hypot(dx, dz), on = dx * o.fwd[0] + dz * o.fwd[2]; if (dist > 90 && on < dist * 0.56) continue; const s = G.h3(x, y, 5), t = G.h3(x, y, 9), turn = s * 6.28, base = H(x, y), lod = (l) => (dist < l ? 0 : 1); let k = TREES[n];
    if (k) { if (k === "a" && s > 0.5) k = "a2"; if (k === "oak" && t < 0.4) k = "gold"; add(k + lod(330), [x, base - h * 0.015, -y, h * (o.trees ?? 1.18), turn, 0.8 + t * 0.4, s, 1]); }
    else if (n === "ARCH") { const m = G.trilithon({ height: h, half: f[5], girth: f[6], slab: f[7] }); things.push({ gpu: E.upload(m), model: WL.M4.trs([x, base, -y], -f[4], 1) }); }
    else if (n === "MENHIR_LEY") add("rune" + lod(260), [x, base - 1, -y, h, 0.25 + (s - 0.5) * 0.7, 0.9 + t * 0.2, s, 1]);
    else if (/MENHIR|SARSEN_TALL|STONE_LEANING/.test(n)) add((s < 0.5 ? "stone" : "stone2") + lod(260), [x, base - 1, -y, h, turn, 0.85 + t * 0.3, s, 1]);
    else if (/BOULDER|SARSEN_FALLEN/.test(n)) add((s < 0.5 ? "rock" : "rock2") + lod(220), [x, base - h * 0.12, -y, h * (n[0] === "S" ? 0.95 : 0.75), turn, 0.85 + t * 0.3, s, n[0] === "S" ? 1.7 : 1]);
    else if (n === "DEAD_BRACKEN") for (let i = 0; i < 4; i++) { const a = r() * 6.28, q = i * 4.5; add("fern" + lod(220), [x + Math.cos(a) * q, H(x + Math.cos(a) * q, y + Math.sin(a) * q) - 0.6, -y - Math.sin(a) * q, h * 0.62, r() * 6.28, 0.75 + r() * 0.5, r(), 1]); }
    else if (n === "BUSH") add("bush" + lod(260), [x, base - 0.6, -y, h * 1.1, turn, 0.8 + t * 0.4, s, 1.1]);
  }
  for (const k in put) { const l = Number(k.at(-1)), m = KINDS[k.slice(0, -1)][l](); const u = E.upload(m, true); E.place(u, put[k]); things.push({ gpu: u, sway: 1, minCascade: l, maxCascade: /fern|rock/.test(k) ? 1 : l ? 2 : 1, name: k }); if (!l) things.push({ gpu: u, sway: 1, minCascade: 2, castOnly: true }); }
  return things;
}
/** Tufts of heather, ferns and small stones close about, by what the ground says it is. */
function scatter(E, F, eye, fwd, R, o = {}) {
  const near = [], far = [], stones = [], ferns = [], blooms = [[], [], []], r = dice(5), gap = 4.4, n = Math.ceil(R / gap); const H = (x, z) => WL.heightAt(F.fine, x, z);
  for (let i = -n; i <= n; i++) for (let j = -n; j <= n; j++) {
    const cx = Math.floor(eye[0] / gap) + i, cz = Math.floor(eye[2] / gap) + j, x = (cx + G.h3(cx, cz, 1)) * gap, z = (cz + G.h3(cx, cz, 2)) * gap, dx = x - eye[0], dz = z - eye[2], d = Math.hypot(dx, dz); if (d > R || dx * fwd[0] + dz * fwd[2] < -12 || Math.abs(dx * fwd[2] - dz * fwd[0]) > (dx * fwd[0] + dz * fwd[2]) * 1.2 + 26) continue;
    const [lay, way] = WL.sodAt(F.fine, x, z), q = G.h3(cx, cz, 3), s = G.h3(cx, cz, 4), e = lay + (s - 0.5) * 0.05; if (Math.abs(x) < 13 || (o.clear?.(x, z))) continue;
    if (e > 0.548 && way > 9 && q < 0.9) (d < 78 ? near : far).push([x, H(x, z) - 0.35, z, (2.9 + s * 2.6) * (d > 78 ? 1.12 : 1), q * 40, 0.72 + G.h3(cx, cz, 6) * 0.56, s, 1.15]);
    else if (q < 0.03) stones.push([x, H(x, z) - 0.35, z, 0.7 + s * s * 3.4, s * 30, 0.8 + q * 9, s, 1]); else if (q > 0.985 && way > 14) ferns.push([x, H(x, z) - 0.4, z, 5 + s * 3, s * 30, 0.7 + s * 0.5, s, 1]);
    const drift = G.noise(x * 0.028 + 5, z * 0.028, 3); if (d < 150 && e < 0.545 && way > 8 && drift > 0.12 && q < 0.15 + drift * 0.6) { const kind = G.noise(x * 0.011, z * 0.011, 9) > 0 ? 0 : G.noise(x * 0.013, z * 0.013, 4) > 0 ? 1 : 2; for (let b = 0; b < 3; b++) { const bx = x + (G.h3(cx, cz, 20 + b) - 0.5) * 4, bz = z + (G.h3(cx, cz, 30 + b) - 0.5) * 4; blooms[kind].push([bx, H(bx, bz) - 0.3, bz, 2.6 + s * 1.6, q * 90 + b, 0.8 + s * 0.4, s, 1.15]); } }
    if (way < 12 && q > 0.8) stones.push([x, H(x, z) - 0.5, z, 0.35 + s * 1.1, s * 30, 0.9, s, 1]);
  }
  const make = (m, l, more = {}) => { const u = E.upload(m, true); E.place(u, l); return { gpu: u, sway: 0.5, maxCascade: 0, ...more }; };
  return [make(G.heather(1, true, [0.56, 0.9, 2.1]), near), make(G.heather(2, false, [0.56, 0.9, 2.1]), far, { noShadow: false, maxCascade: 1 }), make(G.boulder(11, 22), stones, { sway: 0 }), make(G.fern(8, [0.17, 0.12, 0.03]), ferns), ...[[0.8, 0.78, 0.7, 1], [0.85, 0.55, 0.06, 1], [0.24, 0.26, 0.75, 1]].map((k, i) => make(G.flower(k), blooms[i], { noShadow: true }))];
}
WL.Engine.prototype.inFine = (F, x, y) => { const [x0, y0, s, n] = F.fine.r; return x > x0 + 2 * s && y > y0 + 2 * s && x < x0 + (n - 3) * s && y < y0 + (n - 3) * s; };

// ------------------------------------------------- one: the moor, at low sun
const DUSK = {
  night: false, sunDir: dirOf(-0.72, 0.155), disc: 0.088, sunCol: scale([1, 0.56, 0.25], 12), zen: scale(lin("#20387c"), 1.25), mid: scale(lin("#7a4c9c"), 1.05), hor: scale(lin("#ec7c68"), 1.05), gold: scale(lin("#ffc060"), 1.5), bounce: [0.06, 0.055, 0.05],
  fogD: 0.0005, fogH: 40, fogB: -20, ley: 1.6, wind: [0.75, -0.35], exposure: 0.95, bloom: 0.075,
  grass: [{ gap: 0.44, n: 440, tall: 2.6, wide: 0.075, seg: 5, fade: [-2, -1, 62, 92] }, { gap: 1.1, n: 500, tall: 3.1, wide: 0.18, seg: 3, fade: [48, 86, 210, 270] }, { gap: 3.2, n: 440, tall: 3.7, wide: 0.52, seg: 2, fade: [180, 250, 600, 800] }],
};
function moor(E) {
  const D = window.MOOR, F = { fine: E.field(D.fine), far: E.field(D.far) }, yaw = -0.42, at = [-7, 1200], fwd = [Math.sin(yaw), 0, -Math.cos(yaw)], right = [Math.cos(yaw), 0, Math.sin(yaw)];
  const foot = [at[0], 0, -at[1]]; foot[1] = WL.heightAt(F.fine, foot[0], foot[2]) + 1.2;
  const eye = [0, 1, 2].map((i) => foot[i] - fwd[i] * 47 + right[i] * 5.5); eye[1] = foot[1] + 15.8; const look = [0, 1, 2].map((i) => foot[i] + fwd[i] * 60 + right[i] * 4.2); look[1] = foot[1] + 18.8;
  const s = {
    name: "moor", ...DUSK, ...F, land: E.land(), cam: { eye, at: look, fov: 47, focus: 47 },
    motes: [{ kind: 0, n: 460 }, { kind: 1, n: 260, at: [0, 0, 0] }],
  };
  s.things = [...dress(E, D, F, eye, { fwd, skip: (x, y, n) => Math.hypot(x - at[0], y - at[1]) < 34 }), ...scatter(E, F, eye, fwd, 330)];
  s.things.push({ gpu: E.upload(G.keep(D.keep)), name: "keep" }, { gpu: E.upload(G.darkTower(D.dark, D.fangs, [-1225, 2065])), name: "tower" });
  const birds = { gpu: E.upload(G.raven(), true), noShadow: true }; s.things.push(birds);
  const M = G.mage(), hero = { gpu: E.upload(M), sway: 5.5, name: "mage" }; s.things.push(hero);
  s.update = (t) => {
    const bob = Math.sin(t * 1.5) * 0.35, p = [foot[0], foot[1] + 0.9 + bob, foot[2]], turn = -yaw - 0.1; hero.model = WL.M4.trs(p, turn, K); hero.glow = 1 + 0.12 * Math.sin(t * 5);
    const c = Math.cos(turn), n = Math.sin(turn), q = M.tip.map((v) => v * K); s.tip = [p[0] + q[0] * c + q[2] * n, p[1] + q[1], p[2] - q[0] * n + q[2] * c];
    E.place(birds.gpu, Array.from({ length: 13 }, (_, i) => { const a = t * (0.1 + G.h3(i, 1, 1) * 0.07) + i * 1.9, q = 34 + G.h3(i, 2, 1) * 95; return [-395 + Math.cos(a) * q, 150 + G.h3(i, 3, 1) * 80 + Math.sin(t * 0.7 + i) * 4, -1830 + Math.sin(a) * q * 0.7, 3.4 + G.h3(i, 4, 1) * 1.6, -a - Math.PI, 1, 0, 1]; }));
    s.lights = [{ at: s.tip, r: 60, col: [0.2, 0.85, 1], k: 24, fog: 0.35 }, { at: [p[0], p[1] - 0.4, p[2]], r: 22, col: [0.12, 0.8, 1], k: 5, fog: 0.4 }, { at: [0, 26, -2250], r: 200, col: [1, 0.42, 0.12], k: 70, fog: 0.8 }];
  };
  s.where = { x: at[0], y: at[1], yaw };
  s.where = { x: at[0], y: at[1], yaw };
  s.hud = { goal: { text: "Speak to the wyrm", far: "187", bearing: yaw - 2.15 }, life: 1, power: 1, gems: 0, dial: { reach: 900, lines: [{ at: [[0, -400], [0, 2262]], col: "#5fe6ff", w: 2.4 }, { at: [[-70, 2262], [70, 2262], [70, 2400], [-70, 2400], [-70, 2262]], col: "#ffd27a", fill: "#ffd27a55", w: 1.6 }], dots: D.feats ? D.feats.filter((f) => /MENHIR_LEY|ARCH|SARSEN_TALL/.test(f[0]) && Math.hypot(f[1] - at[0], f[2] - at[1]) < 900).map((f) => ({ x: f[1], y: f[2], r: 2.6, col: "#8fdcff" })) : [] } };
  return s;
}

// ---------------------------------------------- two: the Lamplighter, by night
function lamplighter(E) {
  const D = window.CLIFF, raw = new Int16Array(Uint8Array.from(atob(D.h), (q) => q.charCodeAt(0)).buffer), h = Float32Array.from(raw, (v) => v / 64), F = { fine: E.field(D.fine), far: E.field(D.far) }, gl = E.gl, T = D.top;
  // The cliff's own measure to the world's: x east, y north from its corner.
  const at = (x, y, z = T) => [D.at.x + x, z, -(D.at.y + y)], BURNS = 4, him = at(231, 379, T + 1.5), foot = at(303, 302, T + 1.4), yaw = -0.47, fwd = [Math.sin(yaw), 0, -Math.cos(yaw)];
  const eye = at(319, 259, T + 17.5), look = G.add(eye, [fwd[0] * 100, 1.2, fwd[2] * 100]), wick = at(...D.lamps[BURNS], T + 33);
  const s = {
    name: "lamplighter", night: true, ...F, land: E.land(), sunDir: dirOf(-0.79, 0.4), disc: 0.285, sunCol: scale([0.5, 0.66, 1], 2.3), zen: scale(lin("#0e1644"), 0.9), mid: scale(lin("#2c2468"), 0.95), hor: scale(lin("#54408c"), 0.8), gold: scale(lin("#9c5a8c"), 0.62), bounce: [0.012, 0.012, 0.03],
    fogD: 0.0021, fogH: 44, fogB: 0, ley: 0, wind: [0.8, -0.3], exposure: 1.5, bloom: 0.085, shadowR: [95, 330, 1400], cam: { eye, at: look, fov: 50, focus: 47 },
    cliff: { x0: D.at.x, y0: D.at.y, step: D.step, nx: D.nx, ny: D.ny, top: T, tex: E.tex2d(gl.R32F, D.nx, D.ny, gl.RED, gl.FLOAT, h, gl.NEAREST) },
    grass: [{ gap: 0.5, n: 420, tall: 2, wide: 0.07, seg: 4, fade: [-2, -1, 80, 104] }, { gap: 1.2, n: 260, tall: 2.3, wide: 0.17, seg: 3, fade: [70, 100, 210, 260] }],
    motes: [{ kind: 1, n: 170, at: [0, T, 0] }, { kind: 2, n: 60, at: at(...D.lamps[BURNS], T + 36) }], spot: { at: wick, to: at(258, 352, T + 4), fov: 118 },
  };
  s.things = [{ gpu: E.upload(G.crag(D, h)), name: "cliff" }, { gpu: E.upload(G.shrine({ x: D.at.x + D.shrine.x, z: -(D.at.y + D.shrine.y), top: T })), name: "shrine" }, ...dress(E, D, F, eye, { fwd, trees: 1.5, skip: (x, y) => Math.abs(x - D.at.x - 232) < 250 && Math.abs(y - D.at.y - 256) < 270 }), { gpu: E.upload(G.darkTower(D.dark, D.fangs, [-1225, 2065])), name: "tower" }];
  // The lamps: his, burning, and the four he has put out.
  const out = E.upload(G.lamp(false), true), on = E.upload(G.lamp(true), true), post = (l, i) => [...at(l[0], l[1], T), 1, i * 0.7, 1, i / 5, 1]; E.place(out, D.lamps.map(post).filter((_, i) => i !== BURNS)); E.place(on, [post(D.lamps[BURNS], BURNS)]); s.things.push({ gpu: out }, { gpu: on, glow: 9, noShadow: true });
  // Heather in drifts, as it lies there now, and clear ground where they fight.
  const drifts = [[], []]; for (let y = 280; y < 470; y += 3.4) for (let x = 144; x < 440; x += 3.4) { const a = G.h3(x, y, 1), b = G.h3(x, y, 2), c = G.h3(x, y, 3), px = x + a * 3.4, py = y + b * 3.4, ex = px - 319, ey = py - 259, on = ex * fwd[0] - ey * fwd[2], away = Math.hypot(ex, ey), aside = Math.abs(ex * fwd[2] + ey * fwd[0]);
    if (aside > on * 0.9 + 8) continue; const q = h[Math.round(py / 2) * D.nx + Math.round(px / 2)]; if (Math.abs(q - T) > 1 || Math.hypot(px - 303, py - 302) < 13 || Math.hypot(px - 231, py - 379) < 17 || D.lamps.some((l) => Math.hypot(l[0] - px, l[1] - py) < 6) || G.noise(px * 0.034 + 2, py * 0.034, 6) + (c - 0.5) * 0.12 < 0.07) continue; drifts[away < 112 ? 0 : 1].push([...at(px, py, T - 0.2), 2.1 + c * 2.3, a * 40, 0.75 + b * 0.5, c, 1.2]); }
  for (const i of [0, 1]) { const u = E.upload(G.heather(5 + i, !i), true); E.place(u, drifts[i]); s.things.push({ gpu: u, sway: 0.5, maxCascade: 0, noShadow: i === 1 }); }
  // Loose stone, and a dead tree on the crest.
  const r = dice(17), bits = [], slabs = []; for (let i = 0; i < 260; i++) { const x = 150 + r() * 270, y = 275 + r() * 190, q = h[Math.round(y / 2) * D.nx + Math.round(x / 2)]; if (Math.abs(q - T) > 1 || D.lamps.some((l) => Math.hypot(l[0] - x, l[1] - y) < 7) || Math.hypot(x - 300, y - 303) < 9) continue; (r() < 0.16 ? slabs : bits).push([...at(x, y, T - 0.25), 0.35 + r() * r() * 2.6, r() * 6.28, 0.7 + r() * 0.5, r(), 1]); }
  const stones = E.upload(G.boulder(11, 22), true), flat = E.upload(new G.Mesh().rock(8, { at: [0, 0.05, 0], size: [1.6, 0.3, 1.1], n: 26, wear: 14, rough: 0.05, col: [0.32, 0.31, 0.36, 1] }), true); E.place(stones, bits); E.place(flat, slabs.map((q) => { q[3] = 2.2 + q[3]; return q; })); s.things.push({ gpu: stones }, { gpu: flat });
  const tree = E.upload(G.gnarled(12, { spread: 1.15 }), true); E.place(tree, [[...at(398, 440, T - 1), 44, 2.2, 0.8, 0.3, 1], [...at(116, 442, 226), 38, 0.4, 0.8, 0.7, 1]]); s.things.push({ gpu: tree });
  const M = G.mage(), hero = { gpu: E.upload(M), sway: 6.5 }, L = { gpu: E.upload(G.lamplighter()), sway: 1.4, noShadow: true }; s.things.push(hero, L);
  // Lightning: a line broken in the middle, and broken again, with side branches.
  const arcs = { vao: gl.createVertexArray(), buf: gl.createBuffer(), runs: [] }; gl.bindVertexArray(arcs.vao); gl.bindBuffer(gl.ARRAY_BUFFER, arcs.buf); for (const i of [0, 1]) { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, 4, gl.FLOAT, false, 32, i * 16); } gl.bindVertexArray(null);
  const strike = (a, b, t) => {
    const q = dice(Math.floor(t * 15) * 7919 + 13), data = [], runs = []; const run = (p, w, k) => { const from = data.length / 8; p.forEach((c0, i) => { const d = G.norm(G.sub(p[Math.min(p.length - 1, i + 1)], p[Math.max(0, i - 1)])), u = i / (p.length - 1), ww = w * (k > 0.9 ? 1 : 1 - u * 0.8); for (let e = 0; e < 2; e++) data.push(...c0, ww, ...d, k * (k > 0.9 ? 1 : 1 - u * 0.75)); }); runs.push([from, p.length * 2]); };
    const line = (p0, p1, j, n) => { let p = [p0, p1]; for (let i = 0; i < n; i++) { const o = []; for (let k = 0; k < p.length - 1; k++) { const d = G.len(G.sub(p[k + 1], p[k])) * j; o.push(p[k], G.add(G.mul(G.add(p[k], p[k + 1]), 0.5), [(q() - 0.5) * d, (q() - 0.5) * d, (q() - 0.5) * d])); } o.push(p.at(-1)); p = o; } return p; };
    const main = line(a, b, 0.2, 6); run(main, 1.7, 1); run(line(a, b, 0.24, 6), 0.8, 0.5); for (let i = 0; i < 6; i++) { const k = 6 + Math.floor(q() * (main.length - 14)), p = main[k], d = G.norm(G.sub(b, a)), l = 5 + q() * 11; run(line(p, G.add(p, [d[0] * l * 0.7 + (q() - 0.5) * l * 1.5, (q() - 0.35) * l * 1.3, d[2] * l * 0.7 + (q() - 0.5) * l * 1.5]), 0.26, 4), 0.62, 0.6); }
    for (let i = 0; i < 5; i++) { const e = [(q() - 0.5) * 15, (q() - 0.4) * 19, (q() - 0.5) * 12]; run(line(b, G.add(b, e), 0.34, 4), 0.6, 0.75); }
    gl.bindBuffer(gl.ARRAY_BUFFER, arcs.buf); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(data), gl.DYNAMIC_DRAW); arcs.runs = runs;
  };
  const toHim = Math.atan2(him[0] - foot[0], -(him[2] - foot[2])), toMage = Math.atan2(foot[0] - him[0], foot[2] - him[2]);
  s.update = (t) => {
    const bob = Math.sin(t * 1.5) * 0.35, p = [foot[0], foot[1] + 0.8 + bob, foot[2]], turn = -toHim + 0.16; hero.model = WL.M4.trs(p, turn, K); hero.glow = 1.7 + 0.3 * Math.sin(t * 23); const c = Math.cos(turn), n = Math.sin(turn), q = M.tip.map((v) => v * K); s.tip = [p[0] + q[0] * c + q[2] * n, p[1] + q[1], p[2] - q[0] * n + q[2] * c];
    const g = [him[0] + Math.sin(t * 0.8) * 0.8, him[1] + 2.4 + Math.sin(t * 1.1) * 1.1, him[2]]; s.ghost = { at: g, yaw: toMage - 0.12 }; L.model = WL.M4.trs(g, s.ghost.yaw, 1);
    const hit = G.add(g, [8, 30, 0.4]), flick = 0.8 + 0.35 * G.h3(Math.floor(t * 15), 3, 1); strike(s.tip, hit, t); const lampK = 1 + 0.05 * Math.sin(t * 11) + 0.04 * Math.sin(t * 27);
    s.lights = [{ at: wick, r: 210, col: [1, 0.55, 0.19], k: 165 * lampK, fog: 0.42 }, { at: s.tip, r: 75, col: [0.25, 0.75, 1], k: 11 * flick, fog: 0.4 }, { at: G.add(hit, [2, 0, 5]), r: 85, col: [0.35, 0.75, 1], k: 2.4 * flick, fog: 0.4 }, { at: G.add(g, [0, 17, 0]), r: 46, col: [0.2, 1, 0.5], k: 5, fog: 0.2 }];
  };
  const hands = new Float32Array([-14.35, 24, 6.2, 13.6, 26.5, 8.4]);
  s.over = (E2) => { const S = WL.glsl; gl.blendFuncSeparate(gl.ONE, gl.SRC_ALPHA, gl.ZERO, gl.ONE); E2.use(E2.prog("ghost", S.QUAD, S.GHOST_F), { uG0: s.ghost.at, uGY: s.ghost.yaw, uFaint: 0.42, uHands: hands }); gl.bindVertexArray(E2.empty); gl.drawArrays(gl.TRIANGLES, 0, 3); gl.blendFunc(gl.ONE, gl.ONE); E2.use(E2.prog("arc", S.ARC_V, S.ARC_F), { uTint: [0.08, 0.5, 1] }); gl.bindVertexArray(arcs.vao); for (const [f, n] of arcs.runs) gl.drawArrays(gl.TRIANGLE_STRIP, f, n); };
  s.where = { x: D.at.x + 303, y: D.at.y + 302, yaw };
  const W = (p) => [D.at.x + p[0], D.at.y + p[1]], edge = []; for (let x = 140; x <= 460; x += 8) { let y = 500; while (y > 200 && h[Math.round(y / 2) * D.nx + Math.round(x / 2)] < T - 3) y -= 2; edge.push(W([x, y])); }
  s.hud = { goal: { text: "Beat the Lamplighter on the cliff", bearing: toHim }, boss: { name: "The Lamplighter", life: 0.64 }, life: 0.71, power: 0.38, gems: 1, dial: { reach: 190, lines: [{ at: edge, col: "#cfc4ff", w: 2, op: 0.8 }], dots: [...D.lamps.map((l, i) => ({ x: W(l)[0], y: W(l)[1], r: 4, col: "#ffd27a", fill: i === BURNS ? "#ffd27a" : undefined })), { x: W([231, 379])[0], y: W([231, 379])[1], r: 5.5, col: "#ff6a4a", fill: "#ff6a4a" }] } };
  return s;
}
WL.scenes = { moor, lamplighter };
Object.assign(WL, { KINDS, TREES, DUSK, K });
})();
