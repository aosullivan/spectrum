// The inn on the road north, which the innkeeper stands in front of. In the game they are out of doors in the middle of a
// village; that is a long way round by the edge of the moor, and here they are the first person he meets, so the inn has come
// to them. Built the way the town's houses are (town.js), with a yard: a bench, barrels, a woodpile, and a board by the road.
//
// The ground is cut level for it and everything that grew there is gone. Load it after town.js and people.js.
"use strict";
window.WL = window.WL || {};
if (WL.town?.house && WL.waste) (() => {
const G = WL.geo, { MAT, add, clamp } = G, TAU = Math.PI * 2, { n, beam, line, smooth, mix, q4, IRON } = WL.waste.tools;
const INN = { id: "inn", x: -92, y: 262, w: 140, d: 100, turn: 3, doorW: 28, doorH: 46, eave: 80, chimney: -48, roofing: "slate", lived: true, windows: { south: [22, 118], east: [50], north: [35, 105], west: [50] } }, LEVEL = 2.6, FRONT = INN.d / 2;
/** A place `x` along the front of it and `z` out from its middle, on the map. */
const at = (x, z) => [INN.x + z, INN.y + x], rise = INN.d * 0.52;
const BOARD = [34, 196], THINGS = [[-58, FRONT + 9, 6], [-46, FRONT + 8, 6], [-52, FRONT + 19, 6], [40, FRONT + 9, 6], [52, FRONT + 9, 6]].map(([x, z, r]) => [...at(x, z), r, 1e9]), PILE = [...at(0, -FRONT - 12)];
// -------------------------------------------------- the ground, level under it and trodden before it
const out = (x, y, x0, y0, x1, y1) => Math.hypot(Math.max(x0 - x, 0, x - x1), Math.max(y0 - y, 0, y - y1)), SITE = [INN.x - INN.d / 2 - 16, INN.y - INN.w / 2 - 12, 6, INN.y + INN.w / 2 + 12];
const offSite = (x, y) => out(x, y, ...SITE), offYard = (x, y) => Math.min(out(x, y, INN.x + FRONT, INN.y - 64, INN.x + FRONT + 26, INN.y + 64), out(x, y, INN.x + FRONT, INN.y - 9, 64, INN.y + 9) + 2);
{
  const D = window.GLIDE, f = D.fine, bytes = (s) => { const b = atob(s), w = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) w[i] = b.charCodeAt(i); return w; }, text = (w) => { let t = ""; for (let i = 0; i < w.length; i += 32768) t += String.fromCharCode.apply(null, w.subarray(i, i + 32768)); return btoa(t); };
  const h = bytes(f.h), hi = new Int16Array(h.buffer), s = bytes(f.s);
  for (let j = Math.floor((SITE[1] - 90 - f.y0) / f.step); f.y0 + j * f.step < SITE[3] + 90; j++) for (let i = Math.floor((SITE[0] - 90 - f.x0) / f.step); f.x0 + i * f.step < SITE[2] + 90; i++) {
    const k = j * f.n + i, x = f.x0 + i * f.step, y = f.y0 + j * f.step, u = 1 - smooth(4, 62, offSite(x, y)), road = offYard(x, y); hi[k] = Math.round(mix(hi[k], LEVEL * 64, u)); if (road < 60) s[k * 4 + 1] = Math.min(s[k * 4 + 1], Math.round(road * 4));
  }
  f.h = text(h); f.s = text(s); D.feats = D.feats.filter((q) => offSite(q[1], q[2]) > 14 && Math.hypot(q[1] - BOARD[0], q[2] - BOARD[1]) > 26);
}
const bare = WL.sands.bare; WL.sands.bare = (x, y) => offSite(x, y) < 2 && x < INN.x + FRONT + 3 || offYard(x, y) < 3 || bare(x, y);
// -------------------------------------------------- the yard
const OAK = [0.1, 0.06, 0.036], wood = (k = 1, c = OAK) => ({ col: q4(c, k), mat: [MAT.wood, 0.8, 0, 0] }), GILT = { col: [0.95, 0.6, 0.18, 1], mat: [MAT.gold, 0.34, 0, 0] };
const barrel = (m, p, h, R, f, k = 1) => { m.tube([p, add(p, [0, h * 0.5, 0]), add(p, [0, h, 0])], (u) => R * (0.82 + 0.18 * Math.sin(u * Math.PI)), { sides: n(18, f, 8), seg: n(8, f, 4), uv: (u, v) => [v * 24, u * h], ...wood(1.5 * k) }); m.grid(1, n(18, f, 8), (u, v) => add(p, [Math.cos(v * TAU) * R * 0.8 * u, h - 0.5, Math.sin(v * TAU) * R * 0.8 * u]), { wrap: true, flip: true, pole: () => [0, 1, 0], ...wood(1.1 * k) }); for (const q of [0.14, 0.34, 0.68, 0.88]) m.tube([add(p, [0, h * q - 0.5, 0]), add(p, [0, h * q + 0.5, 0])], R * (0.84 + 0.18 * Math.sin(q * Math.PI)), { sides: n(18, f, 8), seg: 1, ...IRON }); };
/** Before the house: about the middle of it, with the front to the south as the house has it. */
function yard(f) {
  const m = new G.Mesh(), r = G.dice(12), F = FRONT; barrel(m, [-58, 0, F + 9], 14, 5.4, f); barrel(m, [-46, 0, F + 8], 14, 5.4, f, 0.85); barrel(m, [-52, 0, F + 19], 12, 5, f, 1.1);
  // A bench under the window, with a mug left on it.
  m.box(32, 7, F + 5, 60, 8.4, F + 13, wood(1.7)); for (const x of [35, 57]) m.box(x - 1, 0, F + 6, x + 1, 7, F + 12, wood(1.2)); m.tube([[54, 8.4, F + 9], [54, 11.4, F + 9]], 1.2, { sides: n(12, f, 6), seg: 2, ...wood(2) }); m.tube([[55.2, 10.8, F + 9], [56.4, 10, F + 9], [55.2, 9, F + 9]], 0.25, { sides: 5, seg: n(8, f, 3), ...IRON });
  // Flags from the step to the road, and no two alike.
  for (let i = 0; i < n(26, f, 14); i++) { const z = F + 14 + r() * 62, x = (r() - 0.5) * 20, a = 3 + r() * 2.6, b = 2.4 + r() * 2; m.box(x - a, -1.6, z - b, x + a, 0.35 + r() * 0.35, z + b, { col: q4([0.3, 0.29, 0.3], 0.75 + r() * 0.5), mat: [MAT.masonry, 0.8, 0, 0] }); }
  // Logs, stacked against the back of it for the winter.
  for (let row = 0; row < 5; row++) for (let i = 0; i < n(15 - row, f, 6); i++) { const x = -34 + row * 2.4 + i * (68 - row * 4.8) / Math.max(1, n(15 - row, f, 6) - 1), y = 2.3 + row * 4, k = 2 + r() * 0.5; m.tube([[x, y, -F - 17 - r() * 2], [x, y, -F - 5]], k, { sides: n(9, f, 5), seg: 1, uv: (u, v) => [v * 9, u * 12], ...wood(1.2 + r() * 0.6) }); m.grid(1, n(9, f, 5), (u, v) => [x + Math.cos(v * TAU) * k * u, y + Math.sin(v * TAU) * k * u, -F - 19.05], { wrap: true, flip: true, pole: () => [0, 0, -1], col: q4([0.5, 0.33, 0.17], 0.8 + r() * 0.4), mat: [MAT.wood, 0.9, 0, 0] }); }
  return m;
}
/** Beside the road, for whoever is coming up it: a post, an arm, and a gilt moon on a blue board. */
function board(f) {
  const m = new G.Mesh(); m.box(-2, -8, -2, 2, 52, 2, wood(1.2)); m.tube([[0, 52, 0], [0, 54, 0], [0, 57, 0]], (u) => 2.7 * (1 - u) + 0.1, { sides: 4, seg: 1, ...wood(0.8) }); m.box(-24, 46, -1.2, 2, 48.4, 1.2, wood(1.2)); beam(m, [-1, 35, 0], [-12, 46, 0], 1.8, 1.8, wood(1)); for (const x of [-20, -7]) line(m, [x, 46, 0], [x, 42, 0], 0, 0.3, IRON, 2);
  m.box(-23, 25, -0.9, -4, 42, 0.9, { col: [0.045, 0.09, 0.26, 1], mat: [MAT.wood, 0.7, 0, 0] }); for (const [a, b, c, d] of [[-24, 24, -3, 25.4], [-24, 41.6, -3, 43], [-24, 24, -22.6, 43], [-4.4, 24, -3, 43]]) m.box(a, b, -1.4, c, d, 1.4, wood(1.6));
  for (const e of [-1, 1]) { const N = n(22, f, 9); m.grid(2, N, (u, v) => { const a = mix(-2.1, 2.1, v), R = 6.2, o = [Math.cos(a + Math.PI) * R, Math.sin(a + Math.PI) * R], q = Math.cos(a) * 3.4, i = [o[0] * 0.8 + 2.7 * Math.max(0, q / 3.4) + 1.1, o[1] * 0.86]; return [-13.2 + mix(o[0], i[0], u), 33.6 + mix(o[1], i[1], u), e * 1.2]; }, { flip: e < 0, ...GILT }); for (const [x, y, k] of [[-9.4, 36.5, 0.9], [-7.4, 31.4, 0.6]]) for (const a of [0, TAU / 8]) m.box(x - (a ? 0.25 : k), y - (a ? k : 0.25), e > 0 ? 0.9 : -1.3, x + (a ? 0.25 : k), y + (a ? k : 0.25), e > 0 ? 1.3 : -0.9, GILT); }
  return m;
}
// -------------------------------------------------- stood up
const WALLS = [[INN.x, INN.y, INN.d, INN.w], [PILE[0] - 1, PILE[1], 16, 76]], goer = WL.goer;
WL.goer = (D, solids, more) => { if (!D.walls.some((w) => w[0] === INN.x && w[1] === INN.y)) D.walls.push(...WALLS); return goer(D, [...solids, ...THINGS, [...BOARD, 4, 1e9]], more); };
WL.waste.sets.push(({ near, two, T, H }) => {
  const a = -INN.turn * Math.PI / 2, M = T([INN.x, H(INN.x, INN.y), -INN.y], a, 1); near(INN, 300, 3200, ...two(WL.town.house(INN), M)); near(INN, 240, 1100, ...two(yard, M)); near({ x: BOARD[0], y: BOARD[1] }, 240, 1300, ...two(board, T([BOARD[0], H(...BOARD), -BOARD[1]], 0.12, 1)));
  const lit = [[...at(23, FRONT + 9), 38], [...at(-48, FRONT + 20), 30], [...at(48, FRONT + 20), 30]].map(([x, y, z]) => [x, H(x, y) + z, -y]);
  WL.waste.lit.push((s, t, x, y) => { if (Math.hypot(x - INN.x, y - INN.y) > 700) return; lit.forEach((p, i) => s.lights.splice(2, 0, { at: p, r: i ? 80 : 95, col: [1, 0.52, 0.18], k: (i ? 9 : 18) + 1.4 * Math.sin(t * 7 + i * 2), fog: 0.3 })); });
});
const under = WL.waste.under; WL.waste.under = (Q, dt, t, hero, eye) => {
  under?.(Q, dt, t, hero, eye); if (Math.hypot(eye[0] - INN.x, eye[2] + INN.y) > 1500) return; const { puff, PUFF, ground } = Q, [x, y] = at(INN.chimney, -INN.d * 0.17), base = ground(INN.x, INN.y) + INN.eave + rise + 27;
  for (let i = 0; i < 8; i++) { const u = (t * 0.045 + i / 8) % 1; puff([x + u * u * 60 + 3 * Math.sin(i * 2.3 + t * 0.3), base + u * 100, -y - u * 16 + 3 * Math.cos(i * 3.1)], 4 + 20 * u, [0.32, 0.31, 0.37], 0.34 * smooth(0, 0.1, u) * (1 - u), PUFF.smoke ?? 0, i + t * 0.05); }
};
WL.inn = { barrel, INN, WALLS, THINGS, BOARD, SITE, offSite, yard, board };
})();
