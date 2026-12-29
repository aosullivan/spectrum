// The moor to go about in. How he goes, and who is after him, is the game's own
// (fight.js); this says what is standing near enough to draw, where the eye is,
// and what the keys are.
"use strict";
window.WL = window.WL || {};
(() => {
const G = WL.geo, { clamp, mix } = G, STEP = 1 / 60, TAU = Math.PI * 2;
const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };
const near = (now, want, rate, dt) => now + (want - now) * (1 - Math.exp(-rate * dt));
const turnTo = (now, want, rate, dt) => now + Math.atan2(Math.sin(want - now), Math.cos(want - now)) * (1 - Math.exp(-rate * dt));

// --------------------------------------------------------- a few more things
const LOG = (seed) => { const m = new G.Mesh(), r = G.dice(seed), bark = [0.2, 0.15, 0.115, 1], M = (u) => [G.MAT.bark, 0.92, 0, 0];
  m.tube([[-1.35, 0.3, 0.05], [-0.5, 0.3, -0.03], [0.4, 0.28, 0.04], [1.4, 0.25, -0.05]], (u, a) => (0.34 - u * 0.09) * (1 + 0.1 * Math.sin(a * 3 + u * 5) + 0.07 * Math.sin(a * 7)), { sides: 16, seg: 14, uv: (u, v) => [v * 4, u * 6], col: bark, mat: M });
  for (const [x, k] of [[-1.35, 0.33], [1.4, 0.245]]) { const c = m.vert([x + Math.sign(x) * 0.03, x < 0 ? 0.3 : 0.25, 0], [Math.sign(x), 0, 0], [0, 0], [0.4, 0.29, 0.17, 1], [G.MAT.wood, 0.8, 0, 0]); for (let i = 0; i < 16; i++) { const a = i / 16 * TAU; m.vert([x, (x < 0 ? 0.3 : 0.25) + Math.sin(a) * k, Math.cos(a) * k], [Math.sign(x), 0, 0], [Math.cos(a), Math.sin(a)], [0.33, 0.23, 0.14, 0.8], [G.MAT.wood, 0.8, 0, 0]); } for (let i = 0; i < 16; i++) m.i.push(c, c + 1 + i, c + 1 + ((i + 1) % 16)); }
  for (let i = 0; i < 4; i++) { const x = -0.9 + i * 0.6, a = r() * 2.6 + 0.3, l = 0.35 + r() * 0.35; m.tube([[x, 0.3, 0], [x + 0.08, 0.3 + Math.sin(a) * l * 0.7, Math.cos(a) * l * 0.7], [x + 0.2, 0.3 + Math.sin(a) * l, Math.cos(a) * l]], (u) => 0.07 * (1 - u * 0.6), { sides: 6, seg: 4, uv: (u, v) => [v, u * 2], col: bark, mat: M }); }
  return m; };
const CAPS = (seed, col) => { const m = new G.Mesh(), r = G.dice(seed); for (let i = 0; i < 9; i++) { const a = r() * TAU, q = Math.sqrt(r()) * 0.95, x = Math.cos(a) * q, z = Math.sin(a) * q, h = 0.28 + r() * 0.5, k = 0.12 + r() * 0.14;
    m.tube([[x, -0.05, z], [x + 0.02, h * 0.6, z], [x, h, z]], () => 0.045, { sides: 6, seg: 3, col: [0.62, 0.55, 0.42, 0.7], mat: [G.MAT.plain, 0.8, 0, 0] });
    m.grid(6, 12, (u, v) => { const b = v * TAU, t = u * 1.55; return [x + Math.sin(t) * Math.cos(b) * k, h - 0.02 + Math.cos(t) * k * 0.7, z + Math.sin(t) * Math.sin(b) * k]; }, { wrap: true, flip: false, col: (u) => [col[0], col[1], col[2], mix(1, 0.6, u)], mat: [G.MAT.plain, 0.45, 0, 0] }); } return m; };
const TONGUES = () => { const m = new G.Mesh(), r = G.dice(5); for (let i = 0; i < 9; i++) { const a = r() * TAU, q = r() * 2.2, h = 5 + r() * 5.5, x = Math.cos(a) * q, z = Math.sin(a) * q; m.tube([[x, 0.4, z], [x * 0.8, h * 0.45, z * 0.8], [x * 0.35, h, z * 0.35]], (u) => 1.25 * Math.sin(Math.min(1, u * 1.15 + 0.12) * Math.PI) * (1 - u * 0.55) + 0.02, { sides: 7, seg: 9, col: [1, mix(0.32, 0.5, r()), 0.09, 1], mat: (u) => [G.MAT.glow, 1, 0.5 - u * 0.2, u * 0.5] }); } return m; };
WL.fire = { tongues: TONGUES, log: LOG };
Object.assign(WL.KINDS, { log: [() => LOG(4), () => LOG(4)], caps: [() => CAPS(3, [0.62, 0.075, 0.04]), () => CAPS(3, [0.62, 0.075, 0.04])], fungi: [() => CAPS(8, [0.6, 0.36, 0.12]), () => CAPS(8, [0.6, 0.36, 0.12])] });
/** What a thing in the game is here: its kind, how big, how far off it goes simple and how far off it goes. */
const AS = [
  [/MENHIR_LEY/, (h, s) => ["rune", h, 1, 260, 1e9, -1]], [/MENHIR|SARSEN_TALL|STONE_LEANING/, (h, s) => [s < 0.5 ? "stone" : "stone2", h, 1, 260, 1e9, -1]],
  [/BOULDER|SARSEN_FALLEN/, (h, s, t, n) => [s < 0.5 ? "rock" : "rock2", h * (n[0] === "S" ? 0.95 : 0.75), n[0] === "S" ? 1.7 : 1, 220, 1400, -h * 0.12]],
  [/^BUSH/, (h) => ["bush", h * 1.1, 1.1, 200, 1100, -0.6]], [/LOG/, (h) => ["log", h * 0.8, 1, 200, 900, -0.8]], [/MUSHROOM|TOADSTOOL/, (h) => ["caps", h * 0.46, 1, 100, 260, -0.3]], [/FUNGI/, (h) => ["fungi", h * 0.42, 1, 100, 260, -0.3]],
];

// ------------------------------------------------------------ what is stood up
/** Everything on the moor, loaded once; `show` picks out each frame what is in the picture, and what throws a shadow into it. */
function stand(E, D, F, clear) {
  const H = (x, z) => WL.heightAt(E.inFine(F, x, -z) ? F.fine : F.far, x, z), all = [], kinds = {}, things = [], solids = [], arches = [], r = G.dice(99);
  const add = (k, rec, lod, far, more = {}) => { kinds[k] ??= 0; kinds[k]++; all.push({ k, rec, h: rec[3], lod, far, ...more }); };
  for (const f of D.feats) {
    const [n, x, y, h] = f, s = G.h3(x, y, 5), t = G.h3(x, y, 9), turn = s * TAU, z = -y, base = H(x, z); if (clear(x, y) || (WL.keep && WL.TREES[n] && Math.abs(x) < 85 && y > 2120 && y < 2270)) continue; let k = WL.TREES[n]; if (k && WL.sands && y < -735) k = "dead"; if (k && WL.mire) k = WL.mire.tree(n, x, y, k, s); if (k && WL.waste) k = WL.waste.tree(k, x, y, s);
    if (k) { if (k === "a" && s > 0.5) k = "a2"; if (k === "oak" && t < 0.4) k = "gold"; const tall = h * 1.18; add(k, [x, base - h * 0.015, z, tall, turn, 0.8 + t * 0.4, s, 1], 330, 1e9, { tree: 1 }); solids.push([x, y, tall * 0.05 + 3, 1e9]); continue; }
    if (n === "ARCH") { const a = { height: h, half: f[5], girth: f[6], slab: f[7] }, model = WL.M4.trs([x, base, z], -f[4], 1), two = [80, 24].map((n) => ({ gpu: E.upload(G.trilithon({ ...a, n })), model, name: "arch" })); two[1].minCascade = 1; things.push(...two); arches.push({ x, z, h: h + f[5], two }); continue; }
    if (n === "DEAD_BRACKEN") { for (let i = 0; i < 4; i++) { const a = r() * TAU, q = i * 4.5, fx = x + Math.cos(a) * q, fz = z - Math.sin(a) * q; add("fern", [fx, H(fx, fz) - 0.6, fz, h * 0.62, r() * TAU, 0.75 + r() * 0.5, r(), 1], 170, 620); } continue; }
    if (WL.sands?.mine?.(n, h)) continue; const as = (WL.sands?.as ?? []).concat(AS).find(([re]) => re.test(n)); if (!as) continue; const [kind, tall, wide, lod, far, dy] = as[1](h, s, t, n);
    add(kind, [x, base + dy, z, tall, kind === "rune" ? 0.25 + (s - 0.5) * 0.7 : turn, 0.85 + t * 0.3, s, wide], lod, far);
    if (kind === "palm") solids.push([x, y, 4.5, 1e9]); else if (/glass|skull|ribs/.test(kind)) solids.push([x, y, tall * (kind === "glass" ? 0.42 : 0.62), tall * 0.8]); else if (kind === "ragpost") solids.push([x, y, 3, tall]); else if (/rock/.test(kind)) solids.push([x, y, tall * wide * 0.85 + 2.5, tall * 0.8]); else if (/stone|rune/.test(kind)) solids.push([x, y, tall * 0.2 + 3, tall]); else if (kind === "log") for (const q of [-0.9, 0, 0.9]) solids.push([x + Math.cos(turn) * q * tall, y + Math.sin(turn) * q * tall, tall * 0.34 + 2, tall * 0.6]);
  }
  // Three lots of copies of each: in the picture close to and far off, and out of it but for a shadow, close to and far off.
  const sets = {}; for (const k in kinds) {
    const [a, b] = [0, 1].map((l) => E.upload(WL.KINDS[k][l](), true)), n = kinds[k], arr = () => new Float32Array(n * 8), still = /rock|stone|rune|log|caps|fungi|glass|ribs|skull/.test(k);
    const s = (sets[k] = { near: { u: a, f: arr(), n: 0 }, far: { u: b, f: arr(), n: 0 }, dark: { u: E.twin(a), f: arr(), n: 0 }, dim: { u: E.twin(b), f: arr(), n: 0 } }), sway = still ? 0 : 1;
    things.push({ gpu: s.near.u, sway, noShadow: true, name: k }, { gpu: s.far.u, sway, noShadow: true, name: k }, { gpu: s.dark.u, sway, castOnly: true, maxCascade: 0 }, { gpu: s.dim.u, sway, castOnly: true, minCascade: 1, maxCascade: /fern|caps|fungi/.test(k) ? 1 : 2 });
  }
  const put = (q, rec) => { q.f.set(rec, q.n * 8); q.n++; };
  /**
   * How much there is to be seen of a stone, which is all of it or none. Anything else that comes between the eye and him
   * has a hole worn in it to see him by; but a standing stone is as wide as the picture when it is that close, and most of the
   * picture was the edge of the hole. It goes and comes back in a fifth of a second, and its shadow stays where it was.
   */
  const whole = (o, eye, see, dt) => {
    const [x, y, z, h] = o.rec, wide = h * 0.2 * (/rock/.test(o.k) ? o.rec[7] * 2.6 : 1) + 13.5 + (o.gone ? 3 : 0), dx = see[0] - eye[0], dz = see[2] - eye[2], l2 = dx * dx + dz * dz || 1, u = clamp(((x - eye[0]) * dx + (z - eye[2]) * dz) / l2), way = u < 0.98 && Math.hypot(x - eye[0] - dx * u, z - eye[2] - dz * u) < wide && y + h > mix(eye[1], see[1], u) - 5;
    o.gone = clamp((o.gone ?? 0) + (dt > 0 ? (way ? dt : -dt) / 0.2 : way ? 1 : -1)); return 1 - o.gone;
  }, part = new Float32Array(8);
  const show = (eye, f, wide, sun, see = null, dt = 0) => {
    for (const k in sets) for (const l in sets[k]) sets[k][l].n = 0;
    const sees = (dx, dz, pad) => { const on = dx * f[0] + dz * f[1]; return on > -pad && Math.abs(dx * f[1] - dz * f[0]) < Math.max(on, 0) * wide + pad; }, long = 1 / Math.tan(Math.asin(sun[1])), sl = Math.hypot(sun[0], sun[2]), sx = -sun[0] / sl, sz = -sun[2] / sl;
    for (const o of all) {
      const dx = o.rec[0] - eye[0], dz = o.rec[2] - eye[2], d = Math.hypot(dx, dz); if (d > o.far) continue; const s = sets[o.k];
      const k = see && d < 110 && /^(stone|rune|rock)/.test(o.k) ? whole(o, eye, see, dt) : 1;   // written into the one number that is only ever used to tell one stone from another
      if (k > 0 && sees(dx, dz, o.h * 0.8 + 6)) { if (k < 1) { part.set(o.rec); part[6] = -(1 + Math.floor(k * 63)) - Math.min(0.999, o.rec[6]); } put(d < o.lod ? s.near : s.far, k < 1 ? part : o.rec); }
      if (d > 1700) continue; const L = Math.min(o.h * long, 480);
      let hits = false; for (let i = 0; i <= 3 && !hits; i++) hits = sees(dx + sx * L * i / 3, dz + sz * L * i / 3, 40 + L / 6); if (!hits) continue; put(s.dim, o.rec);
      const t = clamp(-(dx * sx + dz * sz), 0, L); if (Math.hypot(dx + sx * t, dz + sz * t) < 160) put(s.dark, o.rec);
    }
    for (const a of arches) { const dx = a.x - eye[0], dz = a.z - eye[2], near = Math.hypot(dx, dz) < 420, seen = sees(dx, dz, a.h * 0.8 + 20) || sees(dx + sx * 240, dz + sz * 240, 280); a.two[0].hidden = !seen || !near; a.two[1].hidden = !seen || near; }
    for (const k in sets) for (const l in sets[k]) E.pour(sets[k][l].u, sets[k][l].f, sets[k][l].n);
  };
  return { things, solids, show, H };
}

/** Heather, flowers, bracken and stones, a patch at a time as he comes to them. */
function sow(E, F, clear) {
  const gap = 4.4, side = 6, size = gap * side, R = 330, patches = new Map(), H = (x, z) => WL.heightAt(F.fine, x, z), inside = (x, z) => E.inFine(F, x, -z);
  const make = (px, pz) => {
    const out = [[], [], [], [], [], []];
    for (let i = 0; i < side; i++) for (let j = 0; j < side; j++) {
      const cx = px * side + i, cz = pz * side + j, x = (cx + G.h3(cx, cz, 1)) * gap, z = (cz + G.h3(cx, cz, 2)) * gap; if (!inside(x, z) || Math.abs(x) < 13 || clear(x, -z)) continue;
      const [lay, way] = WL.sodAt(F.fine, x, z), q = G.h3(cx, cz, 3), s = G.h3(cx, cz, 4); if (WL.sands?.bare(x, -z)) { if (q < 0.006) out[1].push(x, H(x, z) - 0.35, z, 0.5 + s * s * s * 6, s * 30, 0.8 + s * 0.4, s, 1.2); continue; } const e = lay + (s - 0.5) * 0.05, y = H(x, z);
      if (e > 0.548 && way > 9 && q < 0.9) out[0].push(x, y - 0.35, z, 2.9 + s * 2.6, q * 40, 0.72 + G.h3(cx, cz, 6) * 0.56, s, 1.15);
      else if (q < 0.03) out[1].push(x, y - 0.35, z, 0.7 + s * s * 3.4, s * 30, 0.8 + q * 9, s, 1); else if (q > 0.985 && way > 14) out[2].push(x, y - 0.4, z, 5 + s * 3, s * 30, 0.7 + s * 0.5, s, 1);
      const drift = G.noise(x * 0.028 + 5, z * 0.028, 3); if (e < 0.545 && way > 8 && drift > 0.12 && q < 0.15 + drift * 0.6) { const kind = G.noise(x * 0.011, z * 0.011, 9) > 0 ? 3 : G.noise(x * 0.013, z * 0.013, 4) > 0 ? 4 : 5; for (let b = 0; b < 3; b++) { const bx = x + (G.h3(cx, cz, 20 + b) - 0.5) * 4, bz = z + (G.h3(cx, cz, 30 + b) - 0.5) * 4; out[kind].push(bx, H(bx, bz) - 0.3, bz, 2.6 + s * 1.6, q * 90 + b, 0.8 + s * 0.4, s, 1.15); } }
      if (way < 12 && q > 0.8) out[1].push(x, y - 0.5, z, 0.35 + s * 1.1, s * 30, 0.9, s, 1);
    }
    return { x: (px + 0.5) * size, z: (pz + 0.5) * size, out: out.map((a) => new Float32Array(a)) };
  };
  const violet = [0.56, 0.9, 2.1], bed = (m, room, more) => ({ u: E.upload(m, true), f: new Float32Array(room * 8), n: 0, more });
  const twin = (b, room, more) => ({ u: E.twin(b.u), f: new Float32Array(room * 8), n: 0, more });
  const beds = [bed(G.heather(1, true, violet), 6000, { noShadow: true, fade: [270, 330] }), bed(G.heather(2, false, violet), 24000, { minCascade: 1, maxCascade: 1, fade: [265, 325] }), bed(G.boulder(11, 22), 6000, { sway: 0, maxCascade: 0, fade: [210, 320] }), bed(G.fern(8, [0.17, 0.12, 0.03]), 2000, { maxCascade: 0, fade: [230, 320] }),
    ...[[0.8, 0.78, 0.7, 1], [0.85, 0.55, 0.06, 1], [0.24, 0.26, 0.75, 1]].map((k) => bed(G.flower(k), 9000, { noShadow: true, fade: [105, 150] }))]; beds.push(twin(beds[1], 12000, { maxCascade: 1 }), twin(beds[1], 6000, { castOnly: true, maxCascade: 0 }));   // the last throws the shadow of the first
  const put = (b, a) => { if ((b.n * 8 + a.length) <= b.f.length) { b.f.set(a, b.n * 8); b.n += a.length / 8; } };
  /** Makes at most `most` new patches, so that no one frame has them all to do. */
  const show = (eye, f, wide, most) => {
    for (const b of beds) b.n = 0; const n = Math.ceil(R / size), ox = Math.floor(eye[0] / size), oz = Math.floor(eye[2] / size); let made = 0;
    for (let i = -n; i <= n; i++) for (let j = -n; j <= n; j++) {
      const px = ox + i, pz = oz + j, dx = (px + 0.5) * size - eye[0], dz = (pz + 0.5) * size - eye[2], d = Math.hypot(dx, dz); if (d > R + size) continue; const key = px * 100003 + pz; let p = patches.get(key);
      const on = dx * f[0] + dz * f[1], seen = on > -size && Math.abs(dx * f[1] - dz * f[0]) < Math.max(on, 0) * wide + size; if (!p) { if (made >= most || (!seen && made >= most / 2)) continue; made++; patches.set(key, (p = make(px, pz))); }
      if (!seen) continue; const fine = WL.DUSK.fine ?? 88; put(beds[d < fine ? 0 : d < 175 ? 7 : 1], p.out[0]); if (d < fine) put(beds[8], p.out[0]); put(beds[2], p.out[1]); put(beds[3], p.out[2]); if (d < 175) for (const b of [3, 4, 5]) put(beds[b + 1], p.out[b]);
    }
    if (patches.size > 2600) for (const [k, p] of patches) if (Math.hypot(p.x - eye[0], p.z - eye[2]) > R * 2) patches.delete(k);
    for (const b of beds) E.pour(b.u, b.f, b.n);
  };
  return { things: beds.map((b) => ({ gpu: b.u, sway: 0.5, ...b.more })), show };
}

// ---------------------------------------------------------------- the scene
WL.scenes.glide = (E, more) => {
  const D = window.GLIDE, F = { fine: E.field(D.fine), far: E.field(D.far) }, P = D.places, camp = (x, y) => Math.hypot(x - P.camp.x, y - P.camp.y) < 24 || !!WL.hut?.clear(x, y) || !!WL.rook?.clear(x, y);
  D.trodden = (x, y) => (Math.abs(x) < 26 && y > 0 && y < 2450) || WL.sodAt(F.fine, x, -y)[1] < 26;
  const kept = (x, y) => Math.abs(x) < 170 && y > 2270 && y < 2640, S = stand(E, D, F, (x, y) => camp(x, y) || kept(x, y)), W = sow(E, F, (x, y) => camp(x, y) || kept(x, y) || !!WL.fells?.bare(x, y) || !!WL.town?.paved(x, y));
  for (const [x, y, g] of D.posts) S.solids.push([x, y, g + 5, 1e9]); S.solids.push([P.camp.x, P.camp.y, 11, 1e9]);
  const him = WL.goer(D, S.solids, more), g = him.g, ground = (x, y) => S.H(x, -y);
  const s = { name: "glide", ...WL.DUSK, ...F, roams: true, cam: { eye: [0, 0, 0], at: [0, 0, -1], fov: 47, focus: 47 }, motes: [{ kind: 0, n: 460 }, { kind: 1, n: 260, at: [0, 0, 0] }] }, calm = s.fogD;
  const keep = { gpu: E.upload(G.keep(D.keep)), name: "keep", glow: 1 }; s.things = [...S.things, ...W.things, keep, { gpu: E.upload(G.darkTower(D.dark, D.fangs, [-1225, 2065])), name: "tower" }];
  // The fire the goblins sit round.
  const hearth = [P.camp.x, ground(P.camp.x, P.camp.y), -P.camp.y], fire = { gpu: E.upload(TONGUES()), sway: 5, noShadow: true, model: WL.M4.trs(hearth, 0, 1) }, ring = E.upload(G.boulder(11, 22), true), wood = E.upload(LOG(9), true);
  E.place(ring, Array.from({ length: 11 }, (_, i) => { const a = i / 11 * TAU, x = hearth[0] + Math.cos(a) * 6.4, z = hearth[2] + Math.sin(a) * 6.4; return [x, S.H(x, z) - 0.4, z, 1.5 + G.h3(i, 1, 1) * 0.8, i * 2, 0.6, i / 11, 1]; }));
  E.place(wood, [[...hearth, 3, 0.4, 0.5, 0.2, 0.9], [hearth[0], hearth[1] + 0.5, hearth[2], 3, 1.9, 0.5, 0.6, 0.9], ...[[34, 14, 10, 0.5], [-20, 24, 9, 2.4], [8, 44, 5, 0.2], [10, 48, 5, 0.3], [9, 46, 4.6, 0.25]].map(([x, y, h, a], i) => [hearth[0] + x, S.H(hearth[0] + x, hearth[2] - y) - 0.5 + (i === 4 ? 3 : 0), hearth[2] - y, h, a, 1, i / 5, 1])]);
  s.things.push(fire, { gpu: ring, sway: 0, maxCascade: 0 }, { gpu: wood, sway: 0, maxCascade: 1 });
  const birds = { gpu: E.upload(G.raven(), true), noShadow: true }; s.things.push(birds); const flocks = [[-395, 1830, 150, 13], ...(WL.ravens ? [] : [[P.rookery.x - 60, P.rookery.y + 20, 95, 11]])];
  const M = G.mage(), hero = { gpu: E.upload(M), sway: 5.5, his: true, name: "mage", maxCascade: 1, trail: [0, 0, 0] }; s.things.push(hero);
  const B = WL.brawl(E, S.H, him, P); s.things.push(...B.things); s.over = B.over; s.him = him; s.brawl = B;

  // Where to: each in turn, or whichever he likes with G. A lair is done with when nobody in it is left alive.
  const dead = (pack) => him.foes.length > 0 && him.foes.filter((f) => f.pack === pack).every((f) => f.state === "dead"), road = him.foes.filter((f) => f.pack === "road"), mid = road.length ? { x: road.reduce((a, f) => a + f.homeX, 0) / road.length, y: road.reduce((a, f) => a + f.homeY, 0) / road.length } : { x: 150, y: 820 };
  const goals = [["Goblins by the road", mid, 0, "road"], ["The stone circle", P.circle, 95], ["The goblin camp", P.camp, 0, "camp"], WL.bones ? ["The graves", P.graves, 0, "graves"] : ["The graves", P.graves, 85], ...(WL.ravens && WL.rook ? [["The dead pines", P.rookery, 0, "rookery"]] : []), ...(WL.sands && WL.devils ? [["The great bones", WL.sands.places.bones, 0, "bones"]] : []), ...(WL.temple ? [["The buried temple", WL.sands.places.temple, 0, "temple"]] : []), ...(WL.mouth ? [["The devil's mouth", WL.sands.places.mouth, 0, "mouth"]] : []), ["The gate of the keep", P.gate, 62]].map(([name, at, r, pack]) => ({ name, at, r: r || 60, pack: him.foes.length ? pack : undefined, been: false }));
  let goal = 0, told = null; const next = () => { for (let i = 1; i <= goals.length; i++) { const j = (goal + i) % goals.length; if (!goals[j].been) return j; } return (goal + 1) % goals.length; };
  /** Where there are people to ask things of him the places are only for when nobody does, and then a few of them at a time: `s.among` gives back which (people.js). */
  const some = (on) => { const l = s.among(goals), i = l.indexOf(goals[goal]); if (l.length && (on || i < 0)) goal = goals.indexOf(l[(i + 1) % l.length]); };
  s.held = WL.heldKeys(); const stood = () => ({ x: him.x, y: him.y, yaw: him.yaw, z: him.z, feet: him.feet ?? null }); let was = stood(), left = 0, woke = him.woke, wokeAt = -9, slump = 0, cy = null, lean = [0, 0], tug = [0, 0, 0], tugV = [0, 0, 0], back = 47, fov = 47, last = null, dip = 0, brawl = 0;
  s.at = (x, y, yaw) => { him.put(x, y, yaw); was = { ...stood(), z: 0 }; cy = null; s.ready = false; };
  /** `dt` is how long the last frame was; he goes in the game's own sixtieths, and is drawn between two of them. */
  s.go = (dt, t) => {
    left += Math.min(dt, 0.1); while (left >= STEP) { was = stood(); him.step(STEP, s.held); if (Math.hypot(him.x - was.x, him.y - was.y) > 200) was = stood(); left -= STEP; }
    // He has fallen, and woken at the stones: the eye is there already, not on its way.
    if (him.woke !== woke) { woke = him.woke; wokeAt = t; was = stood(); cy = null; s.ready = false; }
    const k = left / STEP, x = mix(was.x, him.x, k), y = mix(was.y, him.y, k), yaw = mix(was.yaw, him.yaw, k), z = mix(was.z, him.z, k); him.seen = { x, y, yaw, z };
    if (s.among) { some(s.held.other); s.held.other = false; } else if (s.held.other) { s.held.other = false; goal = (goal + 1) % goals.length; }
    for (const q of goals) if (!q.been && (q.pack ? dead(q.pack) : Math.hypot(x - q.at.x, y - q.at.y) < q.r)) { q.been = true; const n = goals.filter((o) => o.been).length; told = [q.name, s.peopled ? (q.pack ? "All dead" : "") : n === goals.length ? "You have done everything there is to do, so far" : q.pack ? "All dead" : `${n} of ${goals.length} done`, t]; if (goals[goal] === q && !s.among) goal = next(); }
    if (!s.among && goals[goal].been && !goals.every((q) => q.been)) goal = next();
    // The figure: he leans into it, and the cloth comes after him.
    const f = [Math.sin(yaw), 0, -Math.cos(yaw)], rt = [Math.cos(yaw), 0, Math.sin(yaw)], along = (him.vx * f[0] - him.vy * f[2]) / 140, side = (him.vx * rt[0] - him.vy * rt[2]) / 140;
    lean = [near(lean[0], along * 0.2 + (z > 0 ? 0.05 : 0), 7, dt), near(lean[1], side * 0.2 + him.turn * 0.07 * (0.4 + Math.abs(along)), 7, dt)];
    const c0 = Math.cos(yaw), n0 = Math.sin(yaw), want = [-(side * 7 + him.turn * 1.8), z > 0 ? clamp(-(him.air?.vz ?? 0) / 150, -1, 1.2) * 1.6 : Math.min(1, Math.abs(along)) * 0.9, along * 9]; for (let i = 0; i < 3; i++) { tugV[i] += ((want[i] - tug[i]) * 70 - tugV[i] * 9) * Math.min(dt, 0.033); tug[i] += tugV[i] * Math.min(dt, 0.033); }
    hero.trail = [rt[0] * tug[0] - f[0] * tug[2], tug[1], rt[2] * tug[0] - f[2] * tug[2]];
    const gy = him.feet === undefined && was.feet === null ? ground(x, y) : mix(was.feet ?? ground(x, y), him.feet ?? ground(x, y), k) /* boughs.js: it is not always the ground that he is on */, p = [x, gy + 1.9 + Math.sin(t * 1.5) * 0.35 * (1 - Math.min(1, Math.abs(along))) + z, -y];
    // Struck down he goes over on his face; a bolt pushes him back a little, and he goes right round with the staff.
    const sunk = B.sink === null ? 0 : smooth(0.05, 0.95, B.sink); slump = B.sink === null ? 0 : sunk; p[1] -= sunk * 2.4 + (B.drag ?? 0) * 10;
    hero.model = tilt(p, -yaw + B.whirl * TAU, lean[0] - B.kick * 0.13 + slump * 1.42 + (B.hurt ?? 0) * -0.16, lean[1] + slump * 0.2, WL.K); hero.glow = (1 + 0.12 * Math.sin(t * 5) + g.mage.charge * 1.5 + B.kick) * (1 - slump * 0.85); s.tip = apply(hero.model, M.tip);
    // The eye: behind him and a little to his left, never under the ground nor in a wall.
    if (cy === null) { cy = gy; last = yaw; fov = 47; back = 47; } cy = near(cy, gy + z * 0.8, 9, dt); last = turnTo(last, yaw, 13, dt); fov = near(fov, 47 + 7 * smooth(0.6, 1, along), 3, dt); brawl = near(brawl, g.fray.hunted() || g.down > 0 ? 1 : 0, g.fray.hunted() ? 3 : 1.3, dt); dip = near(dip, him.down && him.t - him.down < 0.14 ? -1.1 : 0, 16, dt);
    const cf = [Math.sin(last), -Math.cos(last)], cr = [Math.cos(last), Math.sin(last)]; let clear = 47; for (let d = 12; d <= 47; d += 5) if (!him.tavern?.inside && D.walls.some(([bx, by, w, h]) => Math.abs(x - cf[0] * d + cr[0] * 5.5 - bx) < w / 2 + 4 && Math.abs(-y - cf[1] * d + cr[1] * 5.5 + by) < h / 2 + 4)) { clear = Math.max(13, d - 6); break; }
    back = clear < back ? near(back, clear, 18, dt) : near(back, clear, 3, dt); const b = back + 3 * smooth(0.6, 1, along) + 4 * brawl * Math.min(1, back / 47), o = mix(5.5, 18, brawl) * Math.min(1, back / 30), aside = mix(4.2, 12.5, brawl), eye = [x - cf[0] * b + cr[0] * o, cy + 17 + dip + brawl * 2, -y - cf[1] * b + cr[1] * o]; Object.assign(him.eye, { over: o, to: aside, back: b });
    let low = -1e9; for (const u of [1, 0.75, 0.5, 0.25]) low = Math.max(low, S.H(mix(x, eye[0], u), mix(-y, eye[2], u)) + 6 * u + 3); eye[1] = Math.max(eye[1], low); eye[0] += cr[0] * B.shake[0]; eye[2] += cr[1] * B.shake[0]; eye[1] += B.shake[1];
    B.draw(dt, t, k, { x, y, yaw, z }, s.tip, eye, cf); s.skins = B.skins;
    s.cam = { eye, at: [x + cf[0] * 60 + cr[0] * aside, cy + 20 + dip - Math.max(0, eye[1] - cy - 17) * 0.3, -y + cf[1] * 60 + cr[1] * aside], fov, focus: b }; s.see = [p[0], p[1] + 9, p[2], 9];
    // The evening was set for looking into the sun; with it behind him the eye would close down a little.
    const into = cf[0] * s.sunDir[0] + cf[1] * s.sunDir[2]; s.sunCol = WL.DUSK.sunCol.map((v) => v * mix(WL.DUSK.away ?? 0.36, 1, smooth(-0.35, 0.75, into)));
    s.fogD = calm * (1 + him.mist * 9); s.where = { x, y, yaw };
    const wide = Math.tan(fov * Math.PI / 360) * innerWidth / innerHeight * 1.06; S.show(eye, cf, wide, s.sunDir, s.see, dt); W.show(eye, cf, wide, s.ready ? 6 : 1e9); s.ready = true;
    E.place(birds.gpu, flocks.flatMap(([bx, by, up, n], w) => Array.from({ length: n }, (_, i) => { const a = t * (0.1 + G.h3(i, 1, 1 + w) * 0.07) + i * 1.9, r = 34 + G.h3(i, 2, 1 + w) * 95; return [bx + Math.cos(a) * r, up + G.h3(i, 3, 1 + w) * 80 + Math.sin(t * 0.7 + i) * 4, -by + Math.sin(a) * r * 0.7, 3.4 + G.h3(i, 4, 1) * 1.6, -a - Math.PI / 2, 1, i / 13, 1]; })));
    // The gate is lit to be seen from across the moor, and would blind him at the foot of it.
    const gate = smooth(70, 520, Math.hypot(x - P.gate.x, y - P.gate.y)); keep.glow = mix(0.22, 1, gate);
    const fl = 1 + 0.16 * Math.sin(t * 11) + 0.1 * Math.sin(t * 27.3); fire.glow = 0.9 * fl; const by = (l) => Math.hypot(l.at[0] - eye[0], l.at[2] - eye[2]) < l.r + 500;
    s.lights = [{ at: s.tip, r: 60, col: [0.2, 0.85, 1], k: 24, fog: 0.35 }, { at: [p[0], p[1] - 0.9, p[2]], r: 22, col: [0.12, 0.8, 1], k: 5, fog: 0.4 }, { at: [0, 26, -2250], r: 200, col: [1, 0.42, 0.12], k: mix(9, 70, gate), fog: mix(0.15, 0.8, gate) }, { at: [hearth[0], hearth[1] + 9, hearth[2]], r: 130, col: [1, 0.45, 0.13], k: 46 * fl, fog: 0.7 }].filter((l, i) => i < 2 || by(l)); s.lights.push(...B.lights); s.lights.length = Math.min(6, s.lights.length);
    s.motes[2] = by({ at: hearth, r: 0 }) ? { kind: 2, n: 46, at: [hearth[0], hearth[1] + 3, hearth[2]] } : undefined; if (!s.motes[2]) s.motes.length = 2;
    const q = goals[goal], far = Math.hypot(q.at.x - x, q.at.y - y), m = g.mage; s.hud = { goal: { text: q.name, far: String(Math.round(far / 10) * 10), bearing: Math.atan2(q.at.x - x, q.at.y - y) }, life: clamp(m.life), over: Math.max(0, m.life - 1), power: clamp(m.power), breath: him.toil.breath, level: m.level, gold: g.gold, scrolls: ["ward", "mend", "hush", "nova"].slice(0, g.satchel.known).map((id) => ({ id, left: g.satchel.count(id) })), ward: m.ward, dial, word: him.word(),
      told: g.down > 0 ? null : him.says && him.t < him.says[1] ? [him.says[0], "", null] : told && t - told[2] < 5 ? told : null, hurt: Math.max(B.hurt ?? 0, m.life < 0.36 && g.down <= 0 ? 0.3 + 0.12 * Math.sin(t * 5) : 0), dark: B.sink !== null ? smooth(1.7, 2.7, B.sink) : clamp(1 - (t - wokeAt) / 0.9) };
    dial.dots = [...goals.filter((q, i) => !s.peopled || (s.among && i === goal)).map((q) => [q, goals.indexOf(q)]).map(([q, i]) => ({ ...q.at, col: i === goal ? "#ffd27a" : "#cfe8ff", fill: i === goal ? "#ffd27a" : q.been ? "#cfe8ff88" : "none", r: i === goal ? 5 : 4 })), ...him.foes.filter((f) => f.state !== "dead" && !(f.kind === "devil" && (f.state === "idle" || f.state === "home")) && Math.hypot(f.x - x, f.y - y) < 520).map((f) => ({ x: f.x, y: f.y, col: "#ff5a48", fill: "#ff5a48", r: 3 }))];
  };
  const dial = { reach: 900, lines: [{ at: [[0, -400], [0, 2262]], col: "#5fe6ff", w: 2.4 }, { at: [[-70, 2262], [70, 2262], [70, 2400], [-70, 2400], [-70, 2262]], col: "#ffd9a0", w: 1.6 }], dots: [] };
  s.update = (t) => s.go(0, t);
  return s;
};
const { M4 } = WL;
/** Stood at `p`, turned, and then leant forward and over to one side from the ground up. */
const tilt = (p, yaw, fwd, side, k) => { const rx = (a) => { const c = Math.cos(a), s = Math.sin(a); return new Float32Array([1, 0, 0, 0, 0, c, s, 0, 0, -s, c, 0, 0, 0, 0, 1]); }, rz = (a) => { const c = Math.cos(a), s = Math.sin(a); return new Float32Array([c, s, 0, 0, -s, c, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]); }; return M4.mul(M4.trs(p, yaw, k), M4.mul(rx(-fwd), rz(-side))); };
const apply = (m, v) => [0, 1, 2].map((r) => m[r] * v[0] + m[4 + r] * v[1] + m[8 + r] * v[2] + m[12 + r]);

// ------------------------------------------------------------ keys and clock
const KEYS = { KeyW: "forward", ArrowUp: "forward", KeyS: "back", ArrowDown: "back", KeyA: "slideLeft", ArrowLeft: "left", KeyD: "slideRight", ArrowRight: "right", ShiftLeft: "boost", ShiftRight: "boost", Space: "charge" }, ONCE = { KeyF: "jump", KeyG: "other", KeyQ: "lock", Space: "fire" };
WL.play = (E, s, q) => {
  window.SCENE = { s, E };
  if (q.has("at")) s.at(...q.get("at").split(",").map(Number));
  s.go(0, 0); const draw = q.get("hud") === "0" ? () => {} : WL.hud(s), pin = q.has("ss") ? Number(q.get("ss")) : null, sizes = [1, 0.85, 0.72, 0.6, 0.5], say = document.createElement("div"); say.id = "say"; document.body.append(say);
  let size = 1, held = false, before = null, t = 0, idle = 0, slow = [], hold = 0, n = 0, moved = false; const log = (window.LOG = []), wide = () => [innerWidth, innerHeight].map((v) => Math.round(v * (pin ?? sizes[size])));
  const help = "<p>Up or W goes forward, down or S goes back. Left and right turn. A and D slide.</p><p>Space throws lightning. Shift runs, F jumps, Q keeps you facing whoever is after you.</p><p>G goes to the next thing there is to do. X turns the sound on. H hides the panel. P pauses.</p>"; say.innerHTML = help; say.className = "low";
  // The game's own sounds. No page may make any until a key has been pressed.
  const { SoundPlayer } = window.RPG("sound"), sound = new SoundPlayer(), game = s.him.g; sound.setSampled(true); sound.toggle(); window.SCENE.sound = sound;   // quiet until X is pressed
  let note = null;
  const hear = () => { for (const c of game.takeCues()) sound.play(c); for (const c of game.takeCalls()) sound.play(c.cry, c.level, c.side, c.pitch); sound.rehearse(); sound.setAir(game.air()); sound.setMotion("glide", game.motion("glide")); sound.setMotion("storm", game.motion("storm")); };
  // Red at the edges when he is hurt, and dark when he falls.
  const veil = ["radial-gradient(ellipse at center,transparent 42%,rgba(190,0,22,.85) 115%)", "#05040a"].map((b) => { const d = document.createElement("div"); d.style.cssText = `position:fixed;inset:0;pointer-events:none;display:none;background:${b}`; document.body.insertBefore(d, say); return d; }), cover = () => [s.hud.hurt, s.hud.dark].forEach((v, i) => { const d = veil[i], on = v > 0.01; if (on) d.style.opacity = v.toFixed(2); if (on !== (d.style.display === "block")) d.style.display = on ? "block" : "none"; });
  const stop = (why) => { if (held) return; held = true; sound.rest(); Object.assign(s.held, WL.heldKeys()); say.innerHTML = `<p class="big">${why}</p>${help}<p>Press any key or click to go on.</p>`; say.className = "held"; };
  const on = () => { if (window.FAILED) return; sound.wake(); if (!held) return; held = false; before = null; idle = 0; say.innerHTML = help; say.className = moved ? "low gone" : "low"; requestAnimationFrame(frame); };
  const key = (down) => (e) => { if (down && (e.metaKey || e.ctrlKey || e.altKey)) return; idle = 0; if (down && !held) sound.wake(); if (down && !e.repeat && e.code === "KeyX") { note = [sound.toggle() ? "Sound off" : "Sound on", t + 2]; if (!held) return; } if (down && held) { on(); if (e.code === "KeyP") return; } else if (down && !e.repeat && (e.code === "KeyP" || e.code === "Escape")) { stop("Paused"); return; }
    if (KEYS[e.code]) { s.held[KEYS[e.code]] = down; if (down && !moved) { moved = true; setTimeout(() => { if (!held) say.className = "low gone"; }, 3500); } e.preventDefault(); } if (down && !e.repeat && ONCE[e.code]) s.held[ONCE[e.code]] = true; if (down && !e.repeat && /^(Digit|Numpad)[1-4]$/.test(e.code)) s.held.cast = Number(e.code.slice(-1)); };
  addEventListener("keydown", key(true)); addEventListener("keyup", key(false)); addEventListener("pointerdown", on); addEventListener("blur", () => stop("Paused")); document.addEventListener("visibilitychange", () => document.hidden && stop("Paused"));
  const frame = (now) => {
    if (window.FAILED || held) return;
    // Sixty a second and no more: a screen that asks for twice that would get them unevenly.
    if (before !== null && now - before < 12) { requestAnimationFrame(frame); return; }
    const dt = before === null ? STEP : Math.min(0.1, (now - before) / 1000), gap = before === null ? 0 : now - before; before = now; t += dt; idle += dt;
    // Left alone with nobody at the keys it rests, so that a page left open does not keep the machine working.
    if (idle > 90 && !Object.values(s.held).some(Boolean)) { stop("Resting"); return; }
    const a = performance.now(); s.go(dt, t); hear(); cover(); if (note) { if (t < note[1]) s.hud.word = note[0]; else note = null; } const b = performance.now(); E.render(s, s.cam, t, ...wide()); const c = performance.now(); if (n % 2 === 0) draw(); if (log.length < 6000) log.push([gap, E.gpuMs, b - a, c - b, performance.now() - c]); n++;
    // The picture gets smaller when the machine cannot keep up, and larger again when there is plenty to spare.
    if (pin === null && gap) { slow.push(gap); if (slow.length >= 40) { const m = slow.sort((x, y) => x - y)[26]; slow = []; hold--; if (m > 18.6 && size < sizes.length - 1) { size++; hold = 12; } else if (m < 17.4 && E.gpuMs > 0 && E.gpuMs < 8.5 && size > 0 && hold <= 0) { size--; hold = 30; } } }
    window.INFO = { n, size: wide(), him: [s.him.x, s.him.y, s.him.yaw, s.him.z].map((v) => +v.toFixed(2)), breath: +s.him.toil.breath.toFixed(2), life: +game.mage.life.toFixed(2), foes: s.him.foes.map((f) => f.state).join(), gpuMs: +E.gpuMs.toFixed(1), fogD: s.fogD }; if (n === 30) window.READY = true; requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
};
})();
