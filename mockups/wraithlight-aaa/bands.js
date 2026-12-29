// The goblins on the road north, for the innkeeper: three bands of them, where in the game there is one, and each more than
// the last. The furthest has his cart. He is not paid until there is an end of all three, in whatever order they are come
// upon; and once a band is done with it is done with, and does not get up again if he falls to the next.
//
// Everything they do is the game's (combat.ts). Load it after post.js, whose cart it is, and before save.js. None of it is in
// the game on `/rpg`, where there is a village full of people a good way off and this is not the first thing there is to do.
"use strict";
window.WL = window.WL || {};
(() => {
const goer = WL.goer; if (!goer) return;
const BANDS = ["road", "road-near", "road-far"], ALL = "road-clear", ODD = { "road-near": { x: -150, y: 575 }, "road-far": { x: -118, y: 1118 } }, CART = { x: -168, y: 1136 };
/** Where, from the middle of it; how tall; and for the one that is in charge how much more of him there is. What each is worth to have beaten is less than the first three, or the road would be most of a level by itself. */
const WHO = {
  "road-near": [[-20, 14, 18, 0.7], [24, 24, 19, 2.4], [4, -24, 18, 4.1]],
  "road-far": [[-34, 10, 19, 0.4], [26, 28, 18, 1.9], [12, -30, 18, 3.3], [-6, 34, 23, 5, { size: 1.18, more: 1.9, tough: 2 }]],
};
const mod = window.RPG("combat"), { Fray, LEVELS, HOMES } = mod;
for (const n in ODD) { LEVELS[n] = LEVELS.road; HOMES[n] = ODD[n]; }
mod.Fray = class extends Fray { constructor(...a) {
  super(...a); const one = this.foes.find((f) => f.pack === "road");
  for (const pack in WHO) WHO[pack].forEach(([dx, dy, height, phase, o = {}], i) => { const x = ODD[pack].x + dx, y = ODD[pack].y + dy, whole = one.whole * (o.more ?? 1); this.foes.push({ ...one, id: `${pack}-${i + 1}`, pack, height, phase, x, y, homeX: x, homeY: y, life: whole, whole, size: o.size ?? 1, tough: o.tough ?? 1, drift: i % 2 ? 1 : -1 }); });
} };
// The errand is the game's too, but for what it takes, and what is said of it.
const E = window.RPG("errands").ERRANDS.find((e) => e.id === "road"), LEFT = ["", "THE LAST BAND OF GOBLINS HAS THE CART", "TWO BANDS OF GOBLINS LEFT ON THE ROAD", "DRIVE THREE BANDS OF GOBLINS OFF THE ROAD"], SAYS = ["", "One band to go. They have the cart.", "One band gone. Two to go."];
window.RPG("levels").levelOfErrand(E); E.lair = ALL; E.waiting = "THREE BANDS OF THEM, UP THE ROAD. THE ONES WITH THE CART ARE THE FURTHEST. MIND THE BIG ONE.";
WL.goer = (D, solids, more) => {
  const him = goer(D, [...solids, [CART.x, CART.y, 15, 1e9]], more), g = him.g, F = g.fray, gather = g.gather.bind(g), left = () => BANDS.filter((b) => !g.cleared.has(b));
  /** There is an end of them: they are not there to be brought back when he falls, nor when he has been away. */
  const settle = (b) => { g.cleared.add(b); F.beaten.add(b); for (const f of F.foes) if (f.pack === b && f.state !== "dead") { F.enter(f, "dead"); f.life = 0; f.diedAt = g.t - 60; } };
  /** The gold mark is on the nearest of those that are left, or the furthest along the road once the rest are gone. */
  const mark = () => { const l = left(); E.goal = LEFT[l.length] || LEFT[3]; const at = l.map((b) => ODD[b] ?? { x: 150, y: 821 }).sort((a, b) => Math.hypot(a.x - him.x, a.y - him.y) - Math.hypot(b.x - him.x, b.y - him.y))[0]; if (at) E.at = { ...at }; };
  // What was written down when there was one band is as good as it was: paid is paid, and what was only to be paid for still is.
  if (["ready", "paid"].includes(g.errands.at.get("road"))) BANDS.forEach(settle); for (const b of BANDS) if (g.cleared.has(b)) settle(b); if (!left().length) g.cleared.add(ALL); mark();
  let next = 0; g.gather = () => {
    gather(); if (g.t > next) { next = g.t + 0.5; mark(); } const now = BANDS.filter((b) => g.cleared.has(b) && !F.beaten.has(b)); if (!now.length) return;
    now.forEach(settle); mark(); if (left().length) { if (g.errands.heard("road")) him.note = [SAYS[left().length], g.t + 4]; } else { g.cleared.add(ALL); g.take(null); }
  };
  him.bands = { names: BANDS, left, at: (b) => ODD[b] ?? { x: 150, y: 821 } }; return him;
};
WL.bands = { packs: ["road-near", "road-far"], BANDS, CART };
WL.waste?.sets.push(({ near, two, T, H }) => { if (WL.waste.cart) near(CART, 240, 1500, ...two(WL.waste.cart, T([CART.x, H(CART.x, CART.y), -CART.y], 2.2, 1))); });
})();
