// The devil's mouth, due south of the oasis: a ring of black teeth as high as houses with a
// gap to the north, sand burnt to glass, fire that never leaves off, and the one that lives
// in the middle of it, which is half as big again as any of the others and has the sky to
// throw. Where the teeth are and what it does is the game's (lib/rpg/desert.ts, combat.ts).
// Load it after temple.js.
"use strict";
window.WL = window.WL || {};
(() => {
if (!WL.sands || !WL.temple || !window.SOUTH) return;
const G = WL.geo, { clamp } = G, AT = { x: 50, y: -2625 }, TEETH = window.SOUTH.bones.filter((r) => r.dark);
/** The way there from the pool, and room enough round the teeth to stand off from whatever is in them. */
const PATH = [[290, -1400, 170], [190, -1900, 200], [70, -2440, 270], [50, -2625, 330]];
const beyond = (x, y) => { let d = Infinity; for (let i = 1; i < PATH.length; i++) { const [ax, ay, ar] = PATH[i - 1], [bx, by, br] = PATH[i], t = clamp(((x - ax) * (bx - ax) + (y - ay) * (by - ay)) / ((bx - ax) ** 2 + (by - ay) ** 2)); d = Math.min(d, Math.hypot(x - ax - (bx - ax) * t, y - ay - (by - ay) * t) - ar - (br - ar) * t); } return d; };
const was = WL.sands.beyond; WL.sands.beyond = (x, y) => Math.min(was(x, y), beyond(x, y));
WL.sands.packs.push("mouth"); WL.sands.places.mouth = AT;
const ROUND = TEETH.map((r) => [r.x, r.y, r.line[0][3] + 6.5, 1e9]), own = WL.goer;
WL.goer = (D, solids, more) => own(D, [...solids, ...ROUND], more);

// ----------------------------------------------------------------- the teeth
const { mix, smooth, add, sub, mul, norm, cross, h3, dice, MAT } = G, TAU = Math.PI * 2, noise = (...p) => 0.5 + 0.5 * G.noise(...p), n = (v, f, least = 3) => Math.max(least, Math.round(v / f)), mix3 = (a, b, t) => a.map((v, i) => mix(v, b[i], t)), GLASS = 22;
const JET = [0.03, 0.013, 0.02], ROOT = [0.17, 0.035, 0.03], WORN = [0.34, 0.2, 0.17], HOT = [1.5, 0.3, 0.02];
/** One tooth up a run of points with how thick it is at each: grooved from root to tip, chipped along the edges, and sharp behind as well as in front. */
const fang = (m, path, seed, f, inward) => {
  const K = (u) => { const t = clamp(u) * (path.length - 1), i = Math.min(path.length - 2, Math.floor(t)); return mix(path[i][3], path[i + 1][3], t - i); }, tall = path[path.length - 1][1] - path[0][1];
  m.tube(path.map((p) => p.slice(0, 3)), (u, a) => { const c = Math.cos(a), g = Math.abs((((a / TAU * 9 + u * 0.35 + seed) % 1) + 1) % 1 - 0.5) * 2, chip = Math.max(0, noise(u * 17, Math.round(a / TAU * 5), seed * 7) - 0.78) * 0.8; return K(u) * (1 - smooth(0.8, 1, u) ** 2 * 0.97) * (0.8 + 0.34 * c * c) * (1 - 0.19 * g ** 4 * (1 - 0.6 * u) - chip * smooth(0.12, 0.3, u)) * (1 + 0.09 * (noise(u * 11, a * 1.1, seed) - 0.5)) * (1 + 0.5 * smooth(0.16, 0, u)); }, { sides: n(38, f, 9), seg: n(tall * 1.5, f, 12), uv: (u, v) => [v * 5, u * tall * 0.12],
    col: (u, v) => { const w = smooth(0.62, 1, u + 0.16 * (noise(u * 9, v * 9, seed) - 0.5)), r = smooth(0.24, 0.02, u + 0.1 * (noise(v * 12, seed) - 0.5)); return [...mul(mix3(mix3(JET, ROOT, r), WORN, w * 0.55), 0.75 + 0.6 * noise(u * 30, v * 14, seed)), 1 - 0.55 * smooth(0.12, 0, u)]; }, mat: [GLASS, 0.14, 0, 0] });
  // The fire has got into the root of it.
  const r = dice(Math.floor(seed * 91) + 5); for (let i = 0; i < n(7, f, 3); i++) { const a0 = i / 7 * TAU + r(), l = 0.12 + 0.2 * r(), steps = 9, pts = []; let a = a0; for (let j = 0; j <= steps; j++) { const u = 0.055 + l * j / steps; a += (r() - 0.5) * 0.34; const t = u * (path.length - 1), k = Math.min(path.length - 2, Math.floor(t)), c = [0, 1, 2].map((q) => mix(path[k][q], path[k + 1][q], t - k)), w = K(u) * (0.8 + 0.34 * Math.cos(a) ** 2) * (1 + 0.5 * smooth(0.16, 0, u)); pts.push(add(c, [Math.cos(a) * w * 0.96, 0, Math.sin(a) * w * 0.96])); } m.tube(pts, (u) => (0.3 * (1 - u) + 0.05) * Math.min(1.6, tall / 30), { sides: 5, seg: n(18, f, 6), col: [...HOT, 1], mat: [15, 0.07, 0.1, 0] }); }
};
/** What the teeth stand in: sand run together into slag, in lumps, as high as his knee and too steep to walk up. */
const gum = (m, c, R, h, seed, f) => m.grid(n(16, f, 5), n(46, f, 12), (u, v) => { const a = v * TAU, w = 1 + 0.3 * (noise(Math.cos(a) * 1.6 + seed, Math.sin(a) * 1.6, 3) - 0.5) + 0.14 * (noise(Math.cos(a) * 5, Math.sin(a) * 5, seed) - 0.5), q = R * w * (0.25 + 0.75 * u), l = 0.7 + 0.6 * noise(Math.cos(a) * q * 0.22 + seed, Math.sin(a) * q * 0.22, 7); return add(c, [Math.cos(a) * q, h * l * (1 - smooth(0.25, 1, u) ** 0.8) - 0.5 * u, Math.sin(a) * q]); }, { wrap: true, flip: true, uv: (u, v) => [v * 9, u * 3], col: (u, v) => [...mul(mix3(ROOT, JET, noise(u * 4, v * 14, seed)), 0.7 + 0.5 * noise(u * 13, v * 40)), 1 - 0.5 * smooth(0.4, 0.05, u)], mat: [GLASS, 0.24, 0, 0] });
const mouthful = (f) => {
  const m = new G.Mesh(), r = dice(31); TEETH.forEach((t, i) => { const at = t.line.map(([x, y, up, w]) => [x - AT.x, up, AT.y - y, w]), foot = at[0], out = norm([foot[0], 0, foot[2]]), side = [-out[2], 0, out[0]], seed = h3(i, 3, 9); fang(m, [[foot[0] + out[0] * 1.5, -6, foot[2] + out[2] * 1.5, foot[3] * 1.15], ...at], seed, f); gum(m, [foot[0], 0, foot[2]], 15.5, 5.2, i * 3.7, f);
    // And small ones that have come up crooked beside it.
    for (let j = 0; j < 4; j++) { const s = j % 2 ? 1 : -1, o = 7.5 + 4 * r(), l = 9 + 17 * r() * (j < 2 ? 1 : 0.5), d = (r() - 0.6) * 8, b = add(foot.slice(0, 3), add(mul(side, s * o), mul(out, d))), lean = add(mul(side, s * (0.12 + 0.3 * r())), mul(out, -0.3)); fang(m, Array.from({ length: 7 }, (_, k) => { const u = k / 6; return [b[0] + lean[0] * l * u * u, -2 + (l + 2) * u, b[2] + lean[2] * l * u * u, (1.5 + l * 0.075) * (1 - u ** 1.7) + 0.08]; }), seed + j, f * 1.7); } }); return m;
};
/** One splash of sand that was struck and stood where it splashed: a crown of black glass, one across. */
const splash = (f) => { const m = new G.Mesh(), r = dice(8); gum(m, [0, 0, 0], 0.62, 0.12, 4, f * 1.4); for (let i = 0; i < 11; i++) { const a = i / 11 * TAU + r() * 0.3, d = [Math.cos(a), 0, Math.sin(a)], l = 0.3 + 0.5 * r(), b = 0.3 + 0.1 * r(); m.tube([0, 0.35, 0.7, 1].map((u) => add(mul(d, b + l * 0.55 * u * u), [0, -0.05 + l * u, 0])), (u) => 0.085 * (1 - u) ** 0.8 + 0.006, { sides: n(7, f, 4), seg: n(12, f, 4), uv: (u, v) => [v, u], col: (u) => [...mix3(ROOT, JET, u), 1], mat: [GLASS, 0.12, 0, 0] }); if (i % 3 === 0) { const e = add(mul(d, b + l * 0.55), [0, -0.05 + l, 0]); m.tube([add(e, [0, -0.045, 0]), e, add(e, [0, 0.045, 0])], (u) => 0.05 * Math.sin(Math.PI * clamp(u, 0.04, 0.96)), { sides: n(8, f, 5), seg: n(6, f, 4), col: [...JET, 1], mat: [GLASS, 0.1, 0, 0] }); } } return m; };
const SPLASH = (() => { const r = dice(19), out = []; for (let i = 0; i < 46; i++) { const a = r() * TAU, q = 150 + 190 * r() ** 1.4, x = Math.sin(a) * q, y = Math.cos(a) * q; if (y > 60 && Math.abs(x) < 46) continue; out.push([AT.x + x, AT.y + y, 3 + 9 * r() ** 2, r() * 6.3]); } return out; })();
/** The last dune, right across the south, where the land this page has comes to an end. */
const ridge = (H) => { const m = new G.Mesh(), x0 = -3050, x1 = 2850, y0 = -2968, deep = 560; m.grid(22, 420, (u, v) => { const x = mix(x0, x1, v), foot = y0 - 26 * (noise(x * 0.006, 2) - 0.5) * smooth(0, 0.1, u), y = foot - deep * u, crest = 74 + 70 * (noise(x * 0.0021, 5) - 0.35) + 26 * (noise(x * 0.009, 8) - 0.5), up = smooth(0, 0.52, u) ** 1.25 * crest * (1 - 0.45 * smooth(0.52, 0.8, u)) + 7 * (noise(x * 0.02, y * 0.02, 3) - 0.5) * smooth(0, 0.2, u); return [x, mix(H(x, y0) - 2, 4, smooth(0, 0.3, u)) + up, -y]; }, { flip: false, uv: (u, v) => [v * 90, u * 9], col: [1, 1, 1, 1], mat: [23, 0.85, 0, 0] }); return m; };

const scene = WL.scenes.glide;
WL.scenes.glide = (E, more) => {
  const s = scene(E, more), H = (x, y) => WL.heightAt(E.inFine(s, x, y) ? s.fine : s.far, x, -y), base = [AT.x, H(AT.x, AT.y), -AT.y], sets = [];
  const pair = (make, by, far, o = {}) => { const l = [1, 2.6].map((f) => ({ gpu: E.upload(make(f), !!o.at), sway: 0, ...(o.at ? {} : { model: WL.M4.trs(base, 0, 1) }) })); if (o.at) for (const q of l) E.place(q.gpu, o.at); sets.push([by, far, l]); s.things.push(...l); };
  pair(mouthful, 380, 3600); pair(splash, 230, 900, { at: SPLASH.map(([x, y, k, a], i) => [x, H(x, y) - 0.03 * k, -y, k, a, 1, h3(i, 5, 1), 1]) });
  const last = { gpu: E.upload(ridge(H)), sway: 0, noShadow: true, model: WL.M4.trs([0, 0, 0], 0, 1) }; s.things.push(last);
  let hot = null; const go = s.go; s.go = (dt, t) => { go(dt, t); const d = Math.hypot(s.where.x - AT.x, s.where.y - AT.y); const king = s.him.foes?.find((f) => f.pack === "mouth" && f.size > 1.3), low = king?.state === "dead" ? 0.1 : 1; if (s.heat) { hot = hot === null || dt === 0 ? low : hot + (low - hot) * (1 - Math.exp(-0.5 * dt)); s.heat[2] = hot; } last.hidden = s.where.y > -1500; for (const [by, far, l] of sets) { l[0].hidden = d > by; l[1].hidden = d <= by || d > far; l[1].noShadow = d > 1300; } if (d < 620) s.lights.splice(2, 0, { at: add(base, [0, 11, 0]), r: 190, col: [1, 0.3, 0.05], k: (95 + 18 * Math.sin(t * 1.1) + 7 * Math.sin(t * 7.3)) * (hot ?? 1), fog: 0.5, low: 1 }); };
  return s;
};
/** What goes on round the great one: the fire that gathers in its hands before it throws it, the ground on the boil before it comes for him, and the end of it. */
const great = (T, v, dt, t) => {
  const { ground, puff, throwBit, burst, rnd, PUFF, lights, state, brawl } = T, f = v.f, st = f.state, Q = v.Q, at = [v.x, ground(v.x, v.y), -v.y], w = f.warning || 1.4; if (st === "idle" && (v.last?.hip?.[1] ?? -56) < -50) { v.mark = st; return; }
  const maw = Q.where(v.bones, "chest", Q.MAW), up = clamp(((v.last?.hip?.[1] ?? -56) + 50) / 40); if (st !== "dead") lights.push({ at: maw, r: 95, col: [1, 0.34, 0.05], k: up * (26 + 8 * Math.sin(t * 5.3) + (st === "warn" ? 34 * clamp(v.at / w) : 0)), fog: 0.45, low: 1 }); if (st !== "dead" && up > 0.4 && Math.random() < dt * 22) throwBit(add(maw, [rnd(-2, 2), rnd(-8, 8), rnd(-2, 2)]), [rnd(-5, 5), rnd(4, 16), rnd(-5, 5)], { col: [3, 0.9, 0.12], life: rnd(0.5, 1.2), size: rnd(0.2, 0.5), fall: -5, drag: 0.8 });
  if (st === "warn" && f.throws) { const u = clamp(v.at / w), k = smooth(0.08, 0.85, u); for (const hand of ["handL", "handR"]) { const p = Q.where(v.bones, hand, Q.PALM[hand]); puff(p, 2 + 9 * k, [3.4 * k + 0.4, 1.15 * k + 0.08, 0.14], 0.9, PUFF.fire, 1.7 * (hand === "handL"), (t * 1.4) % 1); puff(p, 1 + 5.5 * k, [3.6, 1.9, 0.5], 0.6, PUFF.fire, 3, (t * 1.9 + 0.4) % 1); puff(p, 8 + 15 * k, [0.55 * k, 0.13 * k, 0.012], 0, PUFF.spark); lights.push({ at: p, r: 80, col: [1, 0.42, 0.08], k: 8 + 46 * k, fog: 0.5 });
      // Out of the cracks and into its hands.
      for (let i = 0; i < 2; i++) if (Math.random() < dt * 50) { const a = rnd(0, TAU), o = [Math.cos(a) * rnd(9, 24), rnd(-22, 2), Math.sin(a) * rnd(9, 24)]; throwBit(add(p, o), mul(o, -2.1), { col: [3, 1, 0.14], life: 0.45, size: rnd(0.25, 0.6), fall: 0, drag: 0.2 }); } } }
  if (st === "warn" && !f.throws) { const u = clamp(v.at / w), R = 34; for (let i = 0; i < 3; i++) if (Math.random() < dt * (14 + 60 * u)) { const a = rnd(0, TAU), q = R * Math.sqrt(Math.random()), p = add(at, [Math.cos(a) * q, 0.4, Math.sin(a) * q]); throwBit(p, [rnd(-3, 3), rnd(10, 26) * (0.5 + u), rnd(-3, 3)], { col: i ? [3.4, 0.9, 0.1] : [0.05, 0.02, 0.03], life: rnd(0.4, 0.9), size: rnd(0.4, 1.1), fall: 52, drag: 0.4 }); if (i === 0) throwBit(p, [0, 7, 0], { kind: PUFF.fire, size: rnd(1.6, 3.6), grow: 5, life: 0.4, col: [2.6, 0.7, 0.08], a: 0.7, drag: 1 }); }
    puff(add(at, [0, 0.9, 0]), R * 1.04, [2.2 * u, 0.42 * u, 0.03], 0, PUFF.ring, 0, 0.12 + 0.05 * Math.sin(t * 16)); }
  if (st !== v.mark) { const was = v.mark; v.mark = st; if (was !== undefined) { if (st === "strike" && f.throws) for (const hand of ["handL", "handR"]) burst(Q.where(v.bones, hand, Q.PALM[hand]), 26, 46, { col: [3, 0.9, 0.14], life: 0.5, fall: 30 }, 12);
      if (st === "alert") { brawl.shake[1] += 1.4; burst(add(at, [0, 4, 0]), 110, 90, { col: [3.2, 0.9, 0.12], life: 1.1, fall: 70 }, 46); state.flash.push({ at: add(at, [0, 12, 0]), col: [1, 0.4, 0.08], k: 420, age: 0, life: 0.7, r: 220 }); }
      if (st === "dead") { brawl.shake[1] += 1.6; burst(maw, 160, 80, { col: [3.6, 1.2, 0.2], life: 1.3, fall: 46 }, 30); state.flash.push({ at: maw, col: [1, 0.5, 0.14], k: 620, age: 0, life: 1, r: 260 }); } } }
  // Everything there is in it goes out through its mouth.
  if (st === "dead" && v.at < 2.3) { const u = v.at / 2.3; for (let i = 0; i < 3; i++) if (Math.random() < dt * 60) throwBit(add(maw, [rnd(-3, 3), rnd(-6, 6), rnd(-3, 3)]), [rnd(-12, 12), rnd(24, 60), rnd(-12, 12)], { kind: PUFF.fire, size: rnd(3, 7) * (1 - u * 0.5), grow: 6, life: rnd(0.4, 0.9), col: [3.2, 0.95, 0.13], a: 0.8, drag: 1.2 }); lights.push({ at: maw, r: 170, col: [1, 0.4, 0.08], k: 190 * (1 - u), fog: 0.6 }); }
};
/** Sparks and smoke out of the cracks, wherever he is near enough to see them. */
const under = (T, dt, t, hero, eye) => { const { ground, throwBit, rnd, PUFF } = T, far = Math.hypot(AT.x - eye[0], -AT.y - eye[2]); if (far > 560) return; const near = smooth(560, 200, far);
  const fire = T.seen.some((v) => v.Q === WL.tyrant && v.f.state === "dead") ? 0.15 : 1; if (Math.random() < dt * 46 * near * fire) { const a = rnd(0, TAU), q = Math.sqrt(Math.random()) * 118, x = AT.x + Math.cos(a) * q, y = AT.y + Math.sin(a) * q; throwBit([x, ground(x, y) + 0.6, -y], [rnd(-4, 6), rnd(9, 30), rnd(-5, 4)], { col: [3.2, 0.95, 0.12], life: rnd(1.2, 3), size: rnd(0.16, 0.42), fall: -3, drag: 0.5 }); }
  if (Math.random() < dt * 7 * near) { const a = rnd(0, TAU), q = rnd(10, 112), x = AT.x + Math.cos(a) * q, y = AT.y + Math.sin(a) * q; throwBit([x, ground(x, y) + 1, -y], [rnd(1, 6), rnd(5, 11), rnd(-4, 1)], { kind: PUFF.smoke, size: rnd(3, 6), grow: 6, life: rnd(1.6, 3.4), col: [0.07, 0.03, 0.045], a: 0.36, drag: 0.5 }); }
  for (const v of T.seen) if (v.Q === WL.tyrant && v.x !== undefined) great(T, v, dt, t); };
WL.mouth = { AT, TEETH, PATH, beyond, under, mouthful, splash };
})();
