// The moor of play.js in the north: which trees stand on it, what light falls on
// it and what falls out of the sky. Load it after play.js; north.js has the shaders.
"use strict";
(() => {
const G = WL.geo, { lin } = WL, k = (c, m) => c.map((v) => v * m), dirOf = (az, el) => [Math.sin(az) * Math.cos(el), Math.sin(el), -Math.cos(az) * Math.cos(el)], heather = G.heather;
WL.only = true;   // no stills on this page: they have another sky
G.heather = (a, b) => heather(a, b, [0.75, 0.85, 1.4]);
Object.assign(WL.TREES, { TREE_GNARLED_B: "fir", TREE_GNARLED_C: "fir", TREE_DEAD_PINE: "dead", TREE_OAK: "fir", TREE_BIRCH: "fir", TREE_WILLOW: "fir", TREE_PINE_LIVE: "fir" });
// play.js takes the light from here for every frame, so it is changed here and not on the scene.
Object.assign(WL.DUSK, { sunDir: dirOf(-1.2, 0.5), disc: 0, sunCol: k([1, 0.92, 0.8], 5.4), away: 0.92, fine: 62, zen: k(lin("#5d7188"), 1.1), mid: k(lin("#8596a5"), 1.05), hor: k(lin("#b4c0c6"), 1.05), gold: k(lin("#d9d2bd"), 1.1), bounce: [0.07, 0.075, 0.08], fogD: 0.00085, fogH: 34, fogB: -12, ley: 0.9, exposure: 0.92, bloom: 0.06 });
const scene = WL.scenes.glide;
WL.scenes.glide = (E, more) => {
  const s = scene(E, more); s.motes[0].n = 260; s.motes[1].n = 1500; s.pano = WL.paintPeaks(E, s);
  // The heather, near, middling and far: the only beds that fade out at the very edge.
  s.solid = true; for (const t of s.things) if (t.fade && t.fade[0] >= 265 && !t.castOnly) t.solid = true;
  // Lamps and lightning were set for the dusk, and would put his eyes out on snow by day.
  const go = s.go; s.go = (dt, t) => { go(dt, t); WL.sands?.weather(s, dt); s.lights = s.lights.map((l) => ({ ...l, k: (l.k ?? 1) * 0.5 })); };
  return s;
};
})();
