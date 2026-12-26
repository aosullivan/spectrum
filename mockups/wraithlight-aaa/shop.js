// The tinker's shop: the cart outside the town's west gate, what is on it, and the list of what is for sale. Load it after
// town.js and fires.js. What there is, what it costs, what is said about it and what it does are all the game's (lib/rpg/
// wares.ts and game.ts); this is the cart, the list on the screen and the keys for it.
"use strict";
window.WL = window.WL || {};
if (WL.town && WL.waste) (() => {
const G = WL.geo, { add, MAT, noise } = G, TAU = Math.PI * 2, { n, beam, line, smooth, mix3, q4, IRON } = WL.waste.tools, { WARES, DOWSES, keptAs } = window.RPG("wares"), CART = { x: 858, y: 212 }, SPOT = { x: 846, y: 172 };
const GLOW = [MAT.glow, 0.3, 1, 0], GILT = { col: [0.95, 0.58, 0.16, 1], mat: [MAT.gold, 0.34, 0, 0] }, COPPER = { col: [0.85, 0.36, 0.17, 1], mat: [MAT.gold, 0.4, 0, 0] }, wood = (c, k = 1) => ({ col: q4(c, k), mat: [MAT.wood, 0.72, 0, 0] }), PLUM = [0.24, 0.05, 0.22], TEAL = [0.03, 0.24, 0.26], OAK = [0.16, 0.09, 0.05];
/** Four wheels, a round roof in patches, a shelf let down at the side, and things hung wherever there was a nail. Its long side to the south. */
function cart(f) {
  const m = new G.Mesh(), r = G.dice(31), L = 21, W = 10.5, y0 = 9;
  for (let i = 0; i < 6; i++) for (const s of [-1, 1]) m.box(-L, y0 + i * 3, s * W - 0.6, L, y0 + i * 3 + 2.8, s * W + 0.6, wood(i % 2 ? TEAL : PLUM, 0.85 + 0.3 * r())); for (const s of [-1, 1]) m.box(s * L - 0.6, y0, -W, s * L + 0.6, y0 + 18, W, wood(TEAL)); m.box(-L - 1, y0 - 1.6, -W - 1, L + 1, y0, W + 1, { ...wood(OAK), under: true }); m.box(-L - 1.4, y0 + 17.6, -W - 1.4, L + 1.4, y0 + 19.2, W + 1.4, wood([0.62, 0.4, 0.08]));
  for (const x of [-13, 13]) for (const s of [-1, 1]) { const c = [x, 7, s * (W + 2.6)], S = n(30, f, 12); m.tube(Array.from({ length: S + 1 }, (_, i) => add(c, [Math.cos(i / S * TAU) * 7, Math.sin(i / S * TAU) * 7, 0])), 0.95, { sides: n(8, f, 4), seg: S, ...wood([0.6, 0.36, 0.06]) }); for (let k = 0; k < 8; k++) { const a = k / 8 * TAU; beam(m, add(c, [Math.cos(a), Math.sin(a), 0]), add(c, [Math.cos(a) * 6.6, Math.sin(a) * 6.6, 0]), 0.8, 0.8, wood([0.5, 0.06, 0.05])); } m.tube([add(c, [0, 0, -1.4]), add(c, [0, 0, 1.6])], 1.6, { sides: n(10, f, 5), seg: 1, ...IRON }); }
  // The roof: hoops, and cloth over them that has been mended with whatever there was.
  const P = [PLUM, TEAL, [0.55, 0.3, 0.05], [0.42, 0.06, 0.06], [0.1, 0.14, 0.4], [0.5, 0.44, 0.34]], roof = (u, v, o) => { const a = (v - 0.5) * Math.PI * 1.04; return [(u - 0.5) * 2 * (L + 3), y0 + 19 + Math.cos(a) * (12.5 + o) + 0.5 * Math.sin(u * 19) * Math.cos(a), Math.sin(a) * (W + 3 + o)]; };
  for (const o of [0, -0.3]) m.grid(n(48, f, 12), n(40, f, 10), (u, v) => roof(u, v, o), { flip: o < 0, uv: (u, v) => [u * 40, v * 36], col: (u, v) => { const i = Math.floor(u * 7 + 0.4 * noise(v * 3, u * 3)), j = Math.floor(v * 6), e = Math.min((u * 7) % 1, (v * 6) % 1) < 0.06; return q4(P[Math.floor(G.h3(i, j, 5) * 5.99)], e ? 0.45 : 0.9 + 0.3 * noise(u * 30, v * 30)); }, mat: [MAT.cloth, 0.92, 0, 0] });
  m.tube([[9, y0 + 28, -3], [9, y0 + 38, -3], [12, y0 + 41, -3]], 1.3, { sides: n(9, f, 5), seg: 6, ...IRON });
  // The shelf, on two chains, and the things that are not pots.
  m.box(-17, y0 + 6, W, 17, y0 + 7.4, W + 9, wood([0.62, 0.4, 0.08])); for (const x of [-16, 16]) line(m, [x, y0 + 17, W + 0.6], [x, y0 + 7, W + 8.6], 0.1, 0.24, IRON, 5); const Y = y0 + 7.4, Z = W + 4.6;
  { const c = [-13, Y + 2.1, Z]; m.tube(Array.from({ length: 19 }, (_, i) => add(c, [Math.cos(i / 18 * TAU) * 1.7, Math.sin(i / 18 * TAU) * 1.7, 0])), 0.42, { sides: 6, seg: 18, ...GILT }); }
  m.grid(6, 10, (u, v) => { const a = u * Math.PI, b = v * TAU, k = 2.1 + 0.4 * noise(u * 5, v * 4, 2); return [-7.6 + Math.sin(a) * Math.cos(b) * k, Y + 1.7 + Math.cos(a) * k * 0.85, Z + Math.sin(a) * Math.sin(b) * k]; }, { wrap: true, flip: true, pole: (u) => [0, u < 0.5 ? 1 : -1, 0], col: [0.1, 0.1, 0.13, 1], mat: [MAT.iron, 0.35, 0, 0] });
  m.tube([[-2.4, Y, Z], [-2.4, Y + 1, Z], [-2.4, Y + 4, Z], [-2.4, Y + 5.2, Z], [-2.4, Y + 6.2, Z]], (u) => (u < 0.7 ? 1.9 : 1), { sides: n(14, f, 6), seg: n(10, f, 5), col: [0.5, 0.18, 1.0, 1], mat: [MAT.glow, 0.2, 1.1, 0] }); m.tube([[-2.4, Y + 6, Z], [-2.4, Y + 7.2, Z]], 1.15, { sides: 9, seg: 1, ...wood([0.4, 0.25, 0.12]) });
  m.tube([[3, Y + 0.6, Z + 3], [3, Y + 1, Z], [1.2, Y + 1.4, Z - 3.6]], 0.42, { sides: 6, seg: 6, ...wood([0.4, 0.25, 0.12]) }); m.tube([[3, Y + 1, Z], [4.8, Y + 1.4, Z - 3.6]], 0.4, { sides: 6, seg: 4, ...wood([0.4, 0.25, 0.12]) });
  for (const e of [0, 6.4]) m.tube([[8.4, Y + e, Z], [8.4, Y + e + 0.7, Z]], 1.9, { sides: n(12, f, 6), seg: 1, ...GILT }); m.tube([[8.4, Y + 0.7, Z], [8.4, Y + 2.2, Z], [8.4, Y + 3.6, Z], [8.4, Y + 5, Z], [8.4, Y + 6.4, Z]], (u) => 0.35 + 1.15 * Math.abs(u - 0.5) * 2, { sides: n(12, f, 6), seg: n(12, f, 6), col: [0.95, 0.7, 0.3, 1], mat: [MAT.plain, 0.08, 0.3, 0] });
  m.tube([[13.4, Y, Z], [13.4, Y + 2, Z], [13.4, Y + 4.4, Z], [13.4, Y + 5.4, Z]], (u) => 2.4 * Math.sin(0.7 + u * 2.1), { sides: n(12, f, 6), seg: n(10, f, 5), col: [0.24, 0.1, 0.035, 1], mat: [MAT.leather, 0.6, 0, 0] });
  // Pans, ladles and bunches of something along the edge of the roof; and a lantern.
  for (let i = 0; i < 9; i++) { const x = -18 + i * 4.5, k = i % 3, t = [x, y0 + 18.4, W + 3.4], b = add(t, [0, -2.4 - r() * 1.5, 0]); line(m, t, b, 0, 0.12, IRON, 1); if (k === 0) { m.tube([b, add(b, [0, -3.2, 0])], 0.3, { sides: 5, seg: 1, ...COPPER }); m.grid(3, n(16, f, 7), (u, v) => add(b, [Math.cos(v * TAU) * 2 * u, -5.2 + Math.sin(v * TAU) * 2 * u, 0.8 * (1 - u * u)]), { wrap: true, flip: false, pole: () => [0, 0, 1], ...COPPER }); } else if (k === 1) for (let j = 0; j < n(7, f, 3); j++) { const a = j * 2.4; m.tube([b, add(b, [Math.cos(a) * 0.7, -2.2, Math.sin(a) * 0.7]), add(b, [Math.cos(a) * 1.5, -4.6 - r(), Math.sin(a) * 1.5])], (u) => 0.16 + 0.5 * smooth(0.4, 0.9, u), { sides: 5, seg: 5, col: (u) => q4(mix3([0.07, 0.13, 0.04], [[0.5, 0.36, 0.05], [0.4, 0.08, 0.3], [0.55, 0.1, 0.04]][i % 3 === 1 ? (i / 3 | 0) : 0], smooth(0.4, 0.8, u))), mat: [MAT.plain, 0.85, 0, 0] }); } else m.tube([b, add(b, [0, -2, 0]), add(b, [0, -4, 0])], (u) => 0.9 + 0.7 * u, { sides: n(10, f, 5), seg: 4, ...IRON }); }
  { const p = [-L - 3, y0 + 16, W]; line(m, add(p, [0, 6, 0]), p, 0, 0.16, IRON, 1); m.tube([p, add(p, [0, -4.4, 0])], 1.5, { sides: 6, seg: 2, col: [0.2, 1.0, 0.55, 1], mat: GLOW }); for (const y of [0.3, -4.7]) m.tube([add(p, [0, y, 0]), add(p, [0, y + 0.7, 0])], 1.9, { sides: 6, seg: 1, ...IRON }); }
  // Two shafts with nothing between them, let down on the grass, and steps up at the back.
  for (const s of [-1, 1]) beam(m, [-L, y0, s * 6], [-L - 19, 0.8, s * 5], 1.4, 1.4, wood([0.5, 0.06, 0.05])); for (let i = 0; i < 3; i++) m.box(L + 1 + i * 3.2, 6 - i * 2.6, -4.5, L + 4.4 + i * 3.2, 7 - i * 2.6, 4.5, wood([0.62, 0.4, 0.08]));
  return m;
}
const TURN = -0.62, SOLID = [-15, -5, 5, 15].map((d) => [CART.x + Math.cos(TURN) * d, CART.y + Math.sin(TURN) * d, 12, 1e9]);
// ------------------------------------------------------------------ the list
const goer = WL.goer; WL.goer = (D, solids, more) => {
  const him = goer(D, [...solids, ...SOLID], more), g = him.g; if (!him.by) return him; const update = g.update.bind(g), word = him.word; let up = true, down = true; const has = (w) => g.taken.has(keptAs(w.id)), L = WL.people.letters;
  /** What is for sale, and at the end of it going without, so that there is no other key to learn. */
  him.stall = () => (g.shop ? { of: WARES.map((w) => ({ name: L(w.name), price: has(w) ? "Yours" : w.price + " gold", dear: !has(w) && w.price > g.gold, his: has(w) })), at: him.at ?? 0, says: L(g.shop.says ?? (WARES[him.at]?.does ?? "Come back when something heavy has fallen over.")), gold: g.gold } : null);
  g.update = (dt, input) => {
    if (!g.shop) { update(dt, input); if (g.shop) { him.press = false; him.at = g.shop.at; up = down = true; } return; }
    const N = WARES.length + 1, go = him.press || input.fire; him.press = input.fire = input.jump = input.interact = false; const was = him.at; if (input.forward && !up) him.at = (him.at + N - 1) % N; if (input.back && !down) him.at = (him.at + 1) % N; up = input.forward; down = input.back; input.forward = input.back = false; if (was !== him.at) g.shop.says = null;
    if (go) { if (him.at === WARES.length) { g.browse(0, false, true); return; } g.shop.at = him.at; g.browse(0, true, false); return; } update(dt, input);
  };
  him.word = () => (g.shop ? null : word()); return him;
};
WL.waste.sets.push(({ near, two, T, H, s }) => {
  const y = Math.min(H(CART.x, CART.y), H(CART.x - 14, CART.y + 10), H(CART.x + 14, CART.y - 10)); near(CART, 200, 1300, ...two(cart, T([CART.x, y, -CART.y], TURN + Math.PI / 2 * 0, 1)));
  WL.waste.lit.push((s, t, x, y2) => { if (Math.hypot(x - CART.x, y2 - CART.y) < 420) s.lights.splice(2, 0, { at: [CART.x - 14, y + 17, -CART.y + 22], r: 80, col: [0.35, 1, 0.6], k: 13 + Math.sin(t * 3), fog: 0.4 }, { at: [SPOT.x + 2, y + 22, -SPOT.y - 6], r: 60, col: [1, 0.55, 0.22], k: 9, fog: 0.2 }); }); void s;
});
const scene = WL.scenes.glide; WL.scenes.glide = (E, more) => {
  const s = scene(E, more), him = s.him, g = him.g, go = s.go; s.go = (dt, t) => {
    go(dt, t); const l = him.stall?.(); if (l) s.hud.choice = { title: "The tinker", purse: `You have ${l.gold} gold`, of: [...l.of.map((w) => w.name), "Nothing, thank you"], side: l.of.map((w) => w.price), dim: l.of.map((w) => w.dear || w.his), at: l.at, says: l.says, foot: l.at < l.of.length ? "Up and down choose, E buys" : "Up and down choose, E goes" };
    // What the dowsing rod is for.
    const D = s.hud.dial; if (D?.dots && him.x < 1e4 && has(g, "rod")) s.hud.dial = { ...D, dots: [...D.dots, ...g.satchel.lying().filter((q) => Math.hypot(q.x - him.x, q.y - him.y) < DOWSES).map((q) => ({ x: q.x, y: q.y, r: 3.5, fill: "#e08bff", col: "#f6dcff" }))] };
  }; return s;
};
const has = (g, id) => g.taken.has(keptAs(id));
WL.shop = { CART, SPOT, cart, SOLID };
})();
