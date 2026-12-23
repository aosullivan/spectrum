// Title: the keep on its barrow, and the thing that lives under it.
import { GRN, CYA, YEL, WHT, MAG, BR } from "./screen.mjs";
import * as A from "./art.mjs";
import { ashlar, merlons, LOOP } from "./highkeep.mjs";

// Letters are pen strokes; a nib held at one angle gives the thick and thin.
const L = {
  B: [[5, 2, 5, 28], [5, 4, 17, 0, 17, 15, 6, 15], [6, 15, 23, 12, 21, 31, 5, 28]],
  A: [[6, 3, 18, 28], [12, 16, 0, 13, -1, 32, 14, 26]],
  R: [[5, 2, 5, 29], [5, 4, 20, 0, 20, 17, 7, 16], [8, 16, 18, 29]],
  O: [[12, 3, -2, 3, -2, 29, 11, 29], [11, 3, 23, 3, 23, 29, 11, 29]],
  W: [[4, 3, -1, 32, 9, 31, 11, 25], [11, 7, 11, 26], [11, 25, 13, 32, 24, 30, 18, 3]],
  K: [[5, 1, 5, 29], [18, 4, 7, 16], [8, 15, 18, 29]],
  E: [[18, 6, 9, -2, 1, 8, 2, 17], [2, 17, 2, 30, 12, 32, 19, 26], [4, 16, 14, 15]],
  P: [[5, 2, 5, 30], [5, 4, 22, -1, 22, 20, 7, 18]],
};
function pen(s, X, Y, st, ink) {
  for (let i = 0; i <= 90; i++) {
    const t = i / 90, u = 1 - t; let x, y;
    if (st.length === 4) { x = st[0] * u + st[2] * t; y = st[1] * u + st[3] * t; }
    else { x = u ** 3 * st[0] + 3 * u * u * t * st[2] + 3 * u * t * t * st[4] + t ** 3 * st[6]; y = u ** 3 * st[1] + 3 * u * u * t * st[3] + 3 * u * t * t * st[5] + t ** 3 * st[7]; }
    for (let n = -2.6; n <= 2.6; n += 0.25) for (const h of [0, 1]) { const yy = Math.round(Y + y - n * 0.6 + h); s.set(Math.round(X + x + n), yy, ink(yy)); }
  }
}
export function title(s) {
  // the mound first: turf drawn as short strokes lying along the slope
  for (let y = 100; y < 160; y += 5) for (let x = 0; x < 256; x += 9) {
    const X = x + (((y / 5) | 0) & 1 ? 4 : 0), dx = (X - 128) / 124, top = 158 - 52 * Math.sqrt(Math.max(0, 1 - dx * dx));
    if (y < top + 3) continue; const sl = dx * 0.55;
    for (let i = 0; i < 6; i++) if ((X * 7 + y * 3) % 5 !== 0) s.set(X + i, Math.round(y + i * sl - (i === 2 || i === 3 ? 1 : 0)), GRN);
  }
  for (let x = 4; x < 252; x++) { const dx = (x - 128) / 124, top = 158 - 52 * Math.sqrt(Math.max(0, 1 - dx * dx)); s.set(x, Math.round(top), GRN); if (x % 5) s.set(x, Math.round(top) + 1, GRN); if (x % 7 === 3) s.set(x, Math.round(top) - 1, GRN); }
  [..."BARROWKEEP"].forEach((ch, i) => { for (const st of L[ch]) pen(s, 9 + i * 24, 8, st, (y) => (y < 24 ? YEL | BR : YEL)); });
  // moon and stars
  const mx = 212, my = 76; for (let y = -16; y < 16; y++) for (let x = -16; x < 16; x++) if ((x + .5) ** 2 + (y + .5) ** 2 < 210 && !([[-5, -4, 3], [4, 3, 4], [-3, 7, 2], [6, -7, 2]].some(([a, b, r]) => (x - a) ** 2 + (y - b) ** 2 < r * r && (x + y) & 1))) s.set(mx + x, my + y, WHT | BR);
  for (const [x, y] of [[20, 60], [44, 88], [70, 64], [28, 112], [178, 60], [240, 108], [182, 92], [60, 104], [12, 84]]) { s.set(x, y, CYA); if (x % 3 === 0) { s.set(x - 1, y, CYA); s.set(x + 1, y, CYA); s.set(x, y - 1, CYA); s.set(x, y + 1, CYA); } }
  // the keep: great tower, two shoulders, a broken one
  const block = (cx, cy, w, h, c) => { s.clearCells(cx, cy, w, h); merlons(s, cx, cy, w, c); for (let y = cy + 1; y < cy + h; y++) for (let x = cx; x < cx + w; x++) ashlar(s, x, y, c); };
  block(9, 11, 14, 4, CYA); block(13, 7, 6, 8, WHT); block(9, 9, 3, 6, WHT); block(20, 10, 3, 5, WHT);
  s.clearCells(9, 9, 1, 1);
  for (const [cx, cy] of [[14, 9], [17, 9], [10, 11], [21, 12]]) s.stamp(cx * 8, cy * 8, LOOP, YEL | BR, { opaque: true });
  s.sprite(15, 11, A.parse(`
.....######.....
...##......##...
..#..######..#..
.#..###..###..#.
.#.###.##.###.#.
.#.###.##.###.#.
.#.##.####.##.#.
.#.##########.#.
.#.###.##.###.#.
.#.##########.#.
.#.###.##.###.#.
.#.###.##.###.#.
.#.##########.#.
.#.###.##.###.#.
################
................`), YEL | BR);
  // the barrow door, and who is standing in it
  s.clearCells(13, 16, 6, 4);
  s.stamp(104, 128, A.parse(`
..############################################..
.##############################################.
.####.###########.####################.########.
.######.#############.############.############.
..############################################..
................................................
...########..........................########...
...#######............................#######...`), WHT);
  for (const X of [104, 144]) for (let y = 136; y < 160; y++) for (let x = 0; x < 8; x++) if (!(x === 0 && y % 7 < 2) && !(x === 7 && y % 5 === 0) && !(x === (y % 11) && y % 3 === 0)) s.set(X + x, y, WHT);
  s.stamp(120, 136, A.STALKER, MAG | BR);
  s.sprite(6, 17, A.HERO, WHT | BR);
  for (const [cx, h] of [[3, 3], [23, 3], [26, 2]]) { s.clearCells(cx, 20 - h, 2, h); for (let y = 160 - h * 8; y < 160; y++) for (let x = 1; x < 15; x++) { const e = Math.max(0, 4 - (y - (160 - h * 8))); if (x > e + (y % 9 === 0) && x < 14 - e * 1.4 && !(x > 9 && (x + y) & 1) && !(x === 5 && y % 6 > 2)) s.set(cx * 8 + x, y, CYA); } }
  A.text(s, 5, 21, "THE CROWN LIES IN FOUR", CYA);
  A.text(s, 8, 23, "PRESS 0 TO ENTER", WHT);
}
