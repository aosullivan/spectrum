// The two ways over the gorge into the desert, barred until he has done what there is to do on this side of it: the road, the
// camp, the graves and the ravens. In the game anybody can walk over at any time, and be eaten by what is under the sand.
// Load it after town.js and people.js, and before save.js.
"use strict";
window.WL = window.WL || {};
if (WL.waste && WL.sands) (() => {
const G = WL.geo, { MAT, add } = G, { n, beam, line, q4, IRON } = WL.waste.tools, OPEN = "desert-open", RIM = -690;
const FIRST = [["road", "the goblins on the road"], ["camp", "the goblin camp"], ["graves", "the graves"], ["rookery", "the ravens"]], AFTER = ["devils", "mask", "mouth"];
/** Where each is: a little way out on to the stone. What stops him goes on past the ends of it, over the drop, or a bar he slides along would put him off the edge and he would come round by the air. */
const AT = [{ x: 170, y: -702, half: 25, turn: 0.07 }, { x: -620, y: -727, half: 21, turn: 0 }], WALLS = AT.map((b) => [b.x, b.y, 170, 9]);
const list = (l) => (l.length < 2 ? l.join("") : l.slice(0, -1).join(", ") + " and " + l[l.length - 1]);
const { WAYSTONES } = window.RPG("errands");
const goer = WL.goer; WL.goer = (D, solids, more) => {
  const him = goer(D, solids, more), g = him.g, step = him.step, has = g.taken, left = () => FIRST.filter(([id]) => !g.errands.done(id));
  // Nobody is shut in on the far side, nor kept from what they have begun there.
  const been = () => (g.cam.y < RIM && g.cam.x < 1e4) || AFTER.some((id) => g.errands.heard(id) || g.errands.done(id)) || ["drifts", "bones", "temple", "mouth"].some((p) => g.cleared.has(p) || g.seen.has(p)) || WAYSTONES.some((w) => w.y < RIM && w.x < 1e4 && g.fires.has(w.id));
  him.bridge = { get open() { return has.has(OPEN); }, left }; let ready = false;
  const bars = () => { if (!has.has(OPEN) && (!left().length || (!ready && been()))) { has.add(OPEN); if (ready) g.news.push("THE WAY SOUTH TO THE DESERT IS OPEN"); } ready = true; for (const w of WALLS) { const i = D.walls.indexOf(w); if (has.has(OPEN)) { if (i >= 0) D.walls.splice(i, 1); } else if (i < 0) D.walls.push(w); } };
  const shut = him.barred; him.barred = (x, y) => (!has.has(OPEN) && y < RIM && x < 1e4) || !!shut?.(x, y); him.step = (...a) => { bars(); const o = step.apply(him, a); if (!has.has(OPEN) && !g.talk && AT.some((b) => Math.hypot(him.x - b.x, him.y - b.y) < 48)) him.note = [`The way south is barred. Still to do: ${list(left().map(([, w]) => w))}.`, g.t + 0.6]; return o; }; return him;
};
const OAK = [0.12, 0.075, 0.045], wood = (k = 1) => ({ col: q4(OAK, k), mat: [MAT.wood, 0.8, 0, 0] });
/** What stays when it is open: a post at each side, bound in iron, with a lamp on one. */
const posts = (b) => (f) => { const m = new G.Mesh(), W = b.half + 2; for (const e of [-1, 1]) { m.box(e * W - 2.6, -14, -2.6, e * W + 2.6, 34, 2.6, wood(1.1)); for (const y of [6, 26]) m.box(e * W - 3, y, -3, e * W + 3, y + 2.2, 3, IRON); m.tube([[e * W, 34, 0], [e * W, 36, 0], [e * W, 40, 0]], (u) => 3.4 * (1 - u) + 0.2, { sides: 4, seg: 1, ...wood(0.8) }); beam(m, [e * W, 22, 0], [e * (W + 9), -8, 0], 2.4, 2.4, wood(0.9)); } void f; return m; };
/** And what goes: three trunks across, two more over them, spikes, a chain, and a board with a skull burnt into it. */
const bar = (b) => (f) => {
  const m = new G.Mesh(), W = b.half + 3, r = G.dice(5); for (const [y, z] of [[7, 0], [16, 0.4], [25, -0.3]]) m.tube(Array.from({ length: 6 }, (_, i) => [-W + i * 2 * W / 5, y + (r() - 0.5) * 1.2, z + (r() - 0.5) * 0.8]), (u) => 2.3 + 0.3 * Math.sin(u * 9 + y), { sides: n(10, f, 5), seg: n(24, f, 6), uv: (u, v) => [v * 8, u * 40], ...wood(1.25) });
  beam(m, [-W + 2, 3, 3], [W - 2, 30, 3], 3.4, 2, wood(1)); beam(m, [W - 2, 3, 3.6], [-W + 2, 30, 3.6], 3.4, 2, wood(0.9));
  for (let i = 0; i < 9; i++) { const x = -W + 5 + i * (2 * W - 10) / 8; m.tube([[x, 24, 0], [x + (r() - 0.5) * 3, 33, 5], [x + (r() - 0.5) * 4, 39, 9]], (u) => 1.1 * (1 - u) + 0.08, { sides: 5, seg: 3, ...wood(1.5) }); }
  line(m, [-W, 21, 4], [W, 21, 4], 6, 0.75, IRON, n(26, f, 10)); if (f < 2) for (let i = 1; i < 26; i++) { const u = i / 26; m.tube([[-W + u * 2 * W - 1.1, 21 - 24 * u * (1 - u), 4], [-W + u * 2 * W + 1.1, 21 - 24 * u * (1 - u), 4]], 1.15, { sides: 6, seg: 1, ...IRON }); }
  m.box(-11, 11, 5.2, 11, 25, 6.4, wood(1.7)); const S = { col: [0.72, 0.66, 0.55, 1], mat: [MAT.plain, 0.8, 0, 0] }, D = { col: [0.01, 0.008, 0.008, 1], mat: [MAT.plain, 1, 0, 0] }; m.tube([[0, 18.8, 6.4], [0, 18.8, 7]], 4, { sides: n(18, f, 8), seg: 1, ...S }); m.grid(1, n(18, f, 8), (u, v) => [Math.cos(v * 6.2832) * 4 * u, 18.8 + Math.sin(v * 6.2832) * 4 * u, 7], { wrap: true, flip: false, pole: () => [0, 0, 1], ...S }); m.box(-2.2, 13, 6.4, 2.2, 16.4, 7, S); for (const x of [-1.6, 1.6]) m.box(x - 0.9, 18, 6.9, x + 0.9, 20, 7.2, D); m.box(-0.4, 16.4, 6.9, 0.4, 17.4, 7.2, D); for (const x of [-1.1, 0, 1.1]) m.box(x - 0.14, 13, 6.9, x + 0.14, 15.4, 7.2, D);
  return m;
};
WL.waste.sets.push(({ near, two, T, H, s }) => {
  const him = s.him, gone = AT.map((b) => { const M = T([b.x, H(b.x, b.y), -b.y], Math.PI + b.turn, 1); near(b, 260, 1500, ...two(posts(b), M)); const own = two(bar(b), M); near(b, 260, 1500, ...own); return { b, own, lamp: add([b.x, H(b.x, b.y), -b.y], [0, 40, -10]) }; });
  WL.waste.lit.push((s, t, x, y) => { for (const { b, own, lamp } of gone) { if (him.bridge?.open) for (const o of own) o.hidden = true; else if (Math.hypot(x - b.x, y - b.y) < 500) s.lights.splice(2, 0, { at: lamp, r: 75, col: [1, 0.3, 0.1], k: 9 + Math.sin(t * 8), fog: 0.25 }); } });
});
WL.barred = { AT, WALLS, FIRST, OPEN, RIM, bar, posts };
})();
