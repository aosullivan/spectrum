// The odd one out on its own. When there is one, what it is, where it is put down and how strong it is are all the game's
// (lib/rpg/strays.ts, combat.ts): none before he is level 3, but in hard country at any time, and never more than one. This
// keeps it out of what is not in the game's own map, says when it has seen him, and gives it a look of its own. Load it before
// fight.js. `WL.strays.on = false` and there are none, which is how the checks of everything else are played.
"use strict";
window.WL = window.WL || {};
(() => {
const LOOK = {
  troll: { skin: [0.62, 1.05, 1.0], kit: ["tree", "belt", "curtain", "beard"] }, orc: { skin: [1.7, 0.62, 0.42], cloth: [0.1, 0.12, 0.5] }, ghoul: { skin: [0.42, 0.4, 0.5], cloth: [1.1, 0.42, 0.02], kit: ["wheel", "helm", "cape"] },
  spider: { skin: [1.9, 1.5, 1.9] }, wraith: { skin: [0.5, 1.5, 0.7] }, gargoyle: { skin: [1.7, 1.75, 1.9] }, devil: {},
};
WL.strays = {
  on: true, LOOK, is: (f) => f.pack === "stray",
  /** Whether this is somewhere one could be put down: on the page's ground, with room about it, and nobody's doorstep. */
  room: (him, x, y) => { if (him.leave(x, y) > -120 || him.walled(x, y)) return false; for (let a = 0; a < 8; a++) { const px = x + Math.sin(a * Math.PI / 4) * 45, py = y + Math.cos(a * Math.PI / 4) * 45; if (him.walled(px, py)) return false; } const [rx, ry] = him.round(x, y, 0); if (Math.hypot(rx - x, ry - y) > 0.01) return false; return !(him.people ?? []).some((p) => Math.hypot(p.x - x, p.y - y) < 320); },
  /** The game's own choice of where, asked again for as long as it is somewhere there is nothing. */
  lay(him) { const M = window.RPG("strays"), own = (M.first ??= M.layStray); M.layStray = (her, lairs, roll) => { for (let i = 0; i < 12; i++) { const n = own(her, lairs, roll); if (n && WL.strays.room(him, n.x, n.y)) return n; } return null; }; },
  /** What there is to say about it: only that it has seen him, and what it is. */
  word(g) { const w = g.word, n = g.fray.strayed(); return n && w && g.t < w.until && w.text.startsWith(n.title) ? w.text : null; },
};
})();
