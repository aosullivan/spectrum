// LOOK B - HIGH KEEP. The same oblique view with the face grown from one cell
// row to five. Walls become architecture: arcades, windows, a gatehouse. Moon
// through the glass is the light source and lands on the floor.
import { BLU, RED, GRN, CYA, YEL, WHT, MAG, BR, CW, PLAY } from "./screen.mjs";
import * as A from "./art.mjs";
import { at, depthOf } from "./rooms.mjs";
import { panel } from "./panel.mjs";
import { STONE } from "./torchlight.mjs";

/** The colours of solid things: ink, then the paper it is on. Those in shade are not bright. */
export const LIT_STONE = [BR, WHT], RED_BRICK = [YEL, RED], BLUE_STONE = [WHT, BLU], BLUE_TILE = [CYA | BR, BLU], OLD_BRICK = [BLU, CYA], CLOTH = [MAG | BR, YEL], GLASS_LIT = [YEL | BR, BLU], LEAF = [0, GRN], LEAF_LIT = [BR, GRN], BARK = [YEL, RED], WATER = [CYA | BR, BLU], IVY = [GRN, RED];

export const maps = {
  hall: [
    "WWWWWWWWWWWWWWWW", "WWWWWWWWWWWWWWWW", "WWWWWWWWWWWWWWWW",
    "................", "................",
    "WWWWWW..WWWWW..W", "WWWWWW..WWWWW..W",
    "W..............W", "W..............W",
    "WWWWWW..WWWWWWWW",
  ],
  bailey: [
    "TTTTT..TTTTTTTTT", "TTTTT..TTTTTTTTT", "TTTTT..TTTTTTTTT",
    "................", "................",
    "TTT...TTTT...TTT", "TTT...TTTT...TTT",
    "T..............T", "T..........SS..T",
    "TTTTTT..TTTSSTTT",
  ],
  curtain: [
    "WWWWWWWWDDWWWWWW", "WWWWWWWWDDWWWWWW", "WWWWWWWWDDWWWWWW",
    "................", "................",
    "W..WWWWWW..WWWWW", "W..WWWWWW..WWWWW",
    "W...............", "W...............",
    "WWWWWWW..WWWWWWW",
  ],
  barbican: [
    "WWWWWWWWWWWWWWWW", "WWWWWWWWWWWWWWWW", "WWWWWWWWWWWWWWWW", "WWWWWWWWWWWWWWWW",
    "................", "................",
    "~~~~~~....~~~~~~", "~~~~~~....~~~~~~",
    "TTT..........TTT", "TTT..........TTT",
  ],
  undercroft: [
    "WWDDWWWWWWWWWWWW", "WWDDWWWWWWWWWWWW", "WWDDWWWWWWWWWWWW",
    "................", "................",
    "WWWWW..WWWWWW..W", "WWWWW..WWWWWW..W",
    "W..............W", "W..............W",
    "WWWWWWWWWWWWWWWW",
  ],
};

function brick(s, x0, y0, w, h, c, skip = () => false) {
  for (let y = y0; y < y0 + h; y++) for (let x = x0; x < x0 + w; x++) {
    const r = y >> 2, u = (x + (r & 1 ? 4 : 0)) & 7;
    if ((y & 3) !== 3 && u !== 7 && !skip(x, y)) s.set(x, y, c);
  }
}
/** Dressed stone told by its lit edges, black in the body: 30% ink, not 85%. */
export function ashlar(s, cx, cy, c) {
  const X = cx * 8, Y = cy * 8, off = cy & 1 ? 8 : 0;
  for (let x = 0; x < 8; x++) {
    const u = (X + x + off) & 15;
    if (u < 14) s.set(X + x, Y, c);
    if (u === 0) s.v(X + x, Y, 6, c);
    if (u === 1) s.v(X + x, Y, 5, c);
    if (u > 3 && u < 13 && (u * 5 + (cy & 1) * 7) % 11 < 2) { s.set(X + x, Y + 3, c); s.set(X + x + (x < 7), Y + 4, c); }
    if (u === 13) s.set(X + x, Y + 5, c);
  }
}
export function merlons(s, cx, cy, n, c) {
  for (let i = 0; i < n; i++) {                  // 16px repeat, so one tile makes any length
    const X = (cx + i) * 8, Y = cy * 8, odd = (cx + i) & 1;
    if (odd) { s.rect(X, Y, 4, 5, c); s.rect(X, Y + 2, 2, 1, 0); } else { s.rect(X + 1, Y, 7, 5, c); s.rect(X + 3, Y + 2, 5, 1, 0); }
    s.rect(X, Y + 6, 8, 2, c);
  }
}
const PIER_CAP = A.parse(`
################
.##############.
..#.##.##.##.#..
..############..
................
...##########...
...##########...
................`);
const PIER_BASE = A.parse(`
...####.##.##...
...####.##.##...
...####.##.##...
................
..############..
.####.########..
.##############.
################`);
function pier(s, cx, cy, rows) {
  s.stamp(cx * 8, cy * 8, PIER_CAP, CYA);
  for (let r = 1; r < rows - 1; r++) for (let y = 0; y < 8; y++) { const Y = (cy + r) * 8 + y; s.h(cx * 8 + 3, Y, 4, WHT); s.h(cx * 8 + 8, Y, 2, WHT); s.set(cx * 8 + 11, Y, WHT); if (y & 1) s.set(cx * 8 + 12, Y, WHT); }
  s.stamp(cx * 8, (cy + rows - 1) * 8, PIER_BASE, WHT); s.paint(cx, cy, 2, 1, BLUE_TILE);
}
/** Six cells wide, voussoirs only: what hangs inside keeps to its own cells. */
function arch(s, cx, cy, c, rows = 5) {
  const mx = cx * 8 + 23.5, my = cy * 8 + 23.5;
  for (let y = cy * 8; y < (cy + rows) * 8; y++) for (let x = cx * 8; x < cx * 8 + 48; x++) {
    const dx = x - mx, dy = Math.min(0, y - my), r = Math.hypot(dx, dy);
    if (r > 24 || r < 17.8) continue;
    const joint = y < my ? (Math.floor(((Math.atan2(dy, dx) + Math.PI) / Math.PI) * 11) !== Math.floor(((Math.atan2(dy + 0.9, dx + (dx < 0 ? -0.9 : 0.9) * 0) + Math.PI) / Math.PI) * 11)) : (y & 7) === 7;
    if (!joint && (r > 19.4 || r < 18.8)) s.set(x, y, c);
  }
}
const GLASS = A.parse(`
.......##.......
.....##..##.....
...##.#..#.##...
..#.#.####.#.#..
..#..##..##..#..
..###.#..#.###..
..#..##..##..#..
..#.#.####.#.#..`);
function window(s, cx, cy) {           // cx = left cell of the arch
  s.clearCells(cx + 2, cy + 1, 2, 1); s.clearCells(cx + 1, cy + 2, 4, 2);
  s.stamp((cx + 2) * 8, (cy + 1) * 8, GLASS, CYA | BR);
  for (let y = 0; y < 18; y++) for (let x = 0; x < 32; x++) {
    const mull = x === 0 || x === 31 || x === 15 || x === 16, pane = ((x + y) % 8 === 0 || (x - y + 64) % 8 === 0);
    const lancet = y > 6 - Math.min(7, Math.min(x % 16, 15 - (x % 16)));
    const X = (cx + 1) * 8 + x, Y = (cy + 2) * 8 + y;
    if (y < 16 && (mull ? false : lancet && !pane)) s.set(X, Y, CYA | BR);
  }
  s.paint(cx + 2, cy + 1, 2, 1, GLASS_LIT); s.paint(cx + 1, cy + 2, 4, 2, GLASS_LIT);
}
/** The window again, thrown long across the flags. */
function moonfall(s, m, cx, cy, rows) {
  for (let y = 0; y < rows * 8 - 2; y++) for (let x = 0; x < 32; x++) {
    const X = (cx + 1) * 8 + x + (y >> 1), Y = cy * 8 + y, u = x & 15, v = y % 10;
    const edge = v < 9 && u > 0 && u < 15 && (v === 0 || v === 8 || u === 1 || u === 14), glint = v > 1 && v < 7 && u > 2 && u < 13 && (u + v * 2) % 6 === 0 && y < 20;
    if ((edge || glint) && X < 256 && m[Y >> 4]?.[X >> 4] === ".") s.set(X, Y, BLU | BR);
  }
}
const BANNER = A.parse(`
################################
################################
################################
.#############....#############.
.############......############.
.###########..##..#.###########.
.##########..####....##########.
.##########.##..##.#.##########.
.##########.##..##...##########.
.##########..####..#.##########.
.###########......##.##########.
.############.##.###.##########.
.#######..........##.##########.
.######..########....##########.
.######.###....#######..#######.
.######.##..##...###...########.
.######.##.####......##########.
.######.###....###.#.##########.
.######..#########.#.##########.
.#######...........############.
.##############################.
.#####.#######...#######.#####..
..###...#####.....#####...###...
...#.....###.......###.....#....`);
const NICHE = A.parse(`
.....######.....
...##########...
..####....####..
.###........###.
.##..........##.
.##...####...##.
.##..######..##.
.##..#.##.#..##.
.##..######..##.
.##...####...##.
.##...#..#...##.
.##..........##.
.##.########.##.
.##############.
.##############.
................`);
const CANDLES = A.parse(`
.......#........
...#..##..#.....
...#..##..#.....
..##..#..##.....
..##..##.##.....
..#...##..#.....
................
..##.###.##.....
..##.###.##.....
.############...
..##########....
.....####.......
.....####.......
....######......
..##########....
................`);
const lozenge = (s, m) => { // inlaid floor: one lozenge every two tiles, off the light
  for (let ty = 0; ty < 10; ty++) for (let tx = 0; tx < 16; tx++) if (m[ty][tx] === "." && ((tx + ty * 2) & 3) === 0) {
    const x = tx * 16 + 4, y = ty * 16 + 5; if (![0, 1].every((a) => s.cellEmpty(tx * 2 + a, ty * 2) && s.cellEmpty(tx * 2 + a, ty * 2 + 1))) continue;
    for (let j = -3; j <= 3; j++) for (let i = -6; i <= 6; i++) { const d = Math.abs(i) + Math.abs(j) * 2; if (d === 6 || d === 5 || d < 2) s.set(tx * 16 + 8 + i, y + j - 1, MAG); }
  }
};
const motif = (s) => { for (let cx = 0; cx < 32; cx++) { s.rect(cx * 8, 160, 8, 2, WHT); s.rect(cx * 8 + 1, 163, 6, 2, WHT); s.rect(cx * 8 + 2, 165, 4, 1, WHT); } };
const withEmpty2 = (s) => { s.cellEmpty2 = (cx, cy) => { for (let j = 0; j < 8; j++) for (let i = 0; i < 8; i++) { const c = s.get(cx * 8 + i, cy * 8 + j); if (c && c !== (BLU | BR)) return false; } return true; }; return s; };

/** Walls seen only from above: a paved walk, kerbed and crenellated at its edge. */
function plan(s, m, c = WHT, from = 6, face = null, top = face) {
  const sol = (cx, cy) => at(m, cx >> 1, cy >> 1) !== ".", w = (cx, cy) => at(m, cx >> 1, cy >> 1) === "W";
  for (let cy = from; cy < PLAY; cy++) for (let cx = 0; cx < CW; cx++) if (w(cx, cy) && s.cellEmpty(cx, cy)) {
    let d = 0; while (cy + d + 1 < PLAY && sol(cx, cy + d + 1)) d++;
    if (cy + d + 1 < PLAY && d < 4) continue;                       // a face will stand here
    const X = cx * 8, Y = cy * 8, n = !sol(cx, cy - 1), e = cx < 31 && !sol(cx + 1, cy), l = cx > 0 && !sol(cx - 1, cy);
    if (n) merlons(s, cx, cy, 1, c);
    else { if (cy & 1) s.h(X, Y + 7, cx & 1 ? 6 : 8, c); if ((cx & 1) && !(cy & 1)) s.v(X + 3, Y + 1, 5, c); if (!(cx & 1) && (cy & 1)) { s.set(X + 6, Y + 3, c); s.set(X + 5, Y + 4, c); } }
    if (e) { s.rect(X + 3, Y, 5, 8, 0); if (cy & 1) s.rect(X + 3, Y, 4, 7, c); s.v(X + 7, Y, 8, c); if (cy & 1) s.v(X + 5, Y + 1, 5, 0); }
    if (l) { s.rect(X, Y, 5, 8, 0); if (cy & 1) s.rect(X + 1, Y, 4, 7, c); s.v(X, Y, 8, c); if (cy & 1) s.v(X + 2, Y + 1, 5, 0); }
    if (face) s.paint(cx, cy, 1, 1, n && cy < 12 ? top : face);
  }
}
/** Open doorway: the way out through a tall wall is a stair climbing into the dark. */
const STAIR = A.parse(`
................................
................................
..........############..........
................................
.........##############.........
.........#............#.........
........################........
................................
.......##################.......
.......#................#.......
......####################......
................................
.....######################.....
.....#....................#.....
....########################....
................................
...##########################...
...#........................#...
..############################..
................................
.##############################.
.#............................#.
################################
................................`);
const door = (s, cx, c = WHT, ring = WHT, stone = null) => { s.clearCells(cx, 1, 6, 5); arch(s, cx, 1, ring); if (stone) hollow(s, cx, stone); s.stamp((cx + 1) * 8, 24, STAIR, c); };
/** An arch of this stone, dark inside. */
const hollow = (s, cx, stone) => { s.paint(cx, 1, 6, 5, stone); s.unpaint(cx + 1, 2, 4, 4); s.paint(cx + 1, 2, 4, 1, [stone[0], 0]); };

export function hall(s) {
  withEmpty2(s); const m = maps.hall;
  s.rect(0, 0, 256, 3, WHT); for (let x = 0; x < 256; x += 8) s.rect(x + 1, 4, 5, 3, WHT);
  for (let b = 0; b < 4; b++) {
    const c = b * 8; pier(s, c, 1, 4); arch(s, c + 2, 1, WHT, 4);
    if (b === 0 || b === 2) { window(s, c + 2, 1); }
  }
  brickIn(s, 10); plinth(s, 0, 5, 32, WHT); door(s, 26);     // the last bay is the stair down to the undercroft
  s.clearCells(11, 3, 4, 2); s.stamp(88, 24, [1, 3, 5, 6, 7, 8, 9, 10, 11, 12, 13, 15, 16, 18, 21, 22].map((i) => BANNER[i]), RED | BR); // short: the face's last row stays plain
  // inner walls: walk on top, blind arcade below
  for (const [x0, n] of [[0, 12], [16, 10]]) {
    merlons(s, x0, 10, n, WHT);
    for (let i = 0; i < n; i += 4) { s.stamp((x0 + i) * 8, 88, NICHE, MAG); if (i + 2 < n) brick(s, (x0 + i + 2) * 8, 88, 16, 16, MAG); }
    plinth(s, x0, 13, n, MAG);
  }
  plan(s, m); s.lanes(m);
  moonfall(s, m, 2, 6, 4); moonfall(s, m, 18, 6, 4);
  s.sprite(3, 14, A.FLAME, YEL | BR);
  s.actor(13, 14, A.HERO, WHT | BR); s.actor(25, 7, A.HOUND, RED | BR); s.pickup(27, 15, A.SHARD, YEL | BR); s.actor(13, 7, A.GUARD, RED | BR);
  lozenge(s, m);
  panel(s, "THE GREAT HALL", { motif });
}
function brickIn(s, cx) { for (const [x, y, w] of [[cx + 2, 2, 2], [cx + 1, 3, 4], [cx + 1, 4, 4]] ) brick(s, x * 8, y * 8, w * 8, 8, BLU); }

const TRUNK = A.parse(`
....#.##.##.#...
....#.##.##.#...
....#.#.###.#...
....###.##.##...
....#.#.##.##...
....#.####.##...
....#.##.#.##...
....#.##.###....
...##.##.#.##...
...#.###.#.##...
..##.##.##.###..
..#.###.##.#.##.
.##.#.#.###.#.##
##.##.#..#.##..#
#..#..#..##.##..
..##.##...#..#..`);
const EYES = A.parse(`
................
................
................
..###.....###...
..#.##...##.#...
...###...###....
................
................`);
export const LOOP = A.parse(`
...##...
...##...
...##...
.######.
...##...
...##...
...##...
...##...`);
/** Feet collide, heads do not, so the last cell row of any face stays plain. */
const plinth = (s, x0, y, n, c) => { s.h(x0 * 8, y * 8, n * 8, c); s.h(x0 * 8, y * 8 + 2, n * 8, c); for (let x = x0 * 8; x < (x0 + n) * 8; x++) if (x % 16 !== 15) { s.set(x, y * 8 + 4, c); if (x % 16 === 0) s.v(x, y * 8 + 4, 4, c); } };
/** Woodland is solid, and lit along its upper edge. */
const leaves = (s, inside) => { for (let cy = 0; cy < PLAY; cy++) for (let cx = 0; cx < CW; cx++) if (inside(cx >> 1, cy >> 1)) s.paint(cx, cy, 1, 1, cy < 2 || !inside(cx >> 1, (cy >> 1) - 1) && !(cy & 1) ? LEAF_LIT : LEAF); };
const tuft = (s, l) => { for (const [x, y] of l) if (s.cellEmpty(x, y)) s.stamp(x * 8, y * 8 + 2, A.TUFT, GRN); };

export function bailey(s) {                      // the grounds: no masonry at all
  const m = maps.bailey;
  A.thicket(s, (x, y) => at(m, x, y) === "T", depthOf(m), GRN);
  const boles = (cx, cy, n, eyes) => { s.clearCells(cx, cy, n * 2, 2); for (let i = 0; i < n; i += 2) s.stamp((cx + i * 2) * 8, cy * 8, TRUNK, YEL); for (const e of eyes) s.stamp((cx + e * 2) * 8, cy * 8, EYES, RED | BR); };
  boles(0, 4, 5, [3]); boles(14, 4, 9, [1, 5]); boles(0, 12, 3, []); boles(12, 12, 4, [1]); s.clearCells(18, 12, 2, 2); boles(26, 12, 3, []);
  s.stamp(18 * 8, 12 * 8, TRUNK, YEL);
  s.lanes(m);
  s.sprite(22, 16, STONE, [CYA, CYA, WHT, WHT]);
  tuft(s, [[3, 7], [8, 9], [13, 6], [20, 7], [28, 9], [7, 12], [10, 13], [23, 12], [3, 16], [14, 15], [18, 17], [28, 15]]);
  s.sprite(5, 14, A.FLAME, YEL | BR);
  s.actor(11, 14, A.HERO, WHT | BR); s.actor(17, 7, A.BOAR, RED | BR); s.actor(24, 11, A.CROW, CYA | BR); s.pickup(27, 16, A.SHARD, YEL | BR);
  panel(s, "THE OUTER BAILEY", { motif, held: [0, 0, 0, 0] });
}

const BUTTRESS = A.parse(`
....########....
...##########...
..############..
................
..##.####.###...
..##.####.###...
..##.####.###...
................
..####.##.###...
..####.##.###...
..####.##.###...
................
.##############.
################
................
.###.####.####..
.###.####.####..
.###.####.####..
................
.#####.###.###..
.#####.###.###..
.#####.###.###..
................
.###.####.####..
.###.####.####..
.###.####.####..
................
################
################
................
####.#####.####.
####.#####.####.
####.#####.####.
................
#####.####.#####
#####.####.#####
#####.####.#####
................
################
################`);
const ivy = (s, cx, cy, h) => { s.clearCells(cx, cy, 2, h); for (let j = 0; j < h * 8 - 4; j++) { const w = [6, 7, 7, 5, 3, 6, 7, 4][j & 7] - (j > h * 8 - 10 ? 3 : 0); for (let i = -w; i < w; i++) if ((i * 3 + j * 5 + 90) % 7 > 1 && !((j & 7) === 4 && Math.abs(i) < 2)) s.set(cx * 8 + 8 + i, cy * 8 + j, GRN); } };
// A room is a map plus a short list of what stands where: this is all the game stores.
export const CURTAIN = {
  curtain: { door: 15, buttress: [1, 12, 21, 29], banner: [6, 24], inner: [[6, 12], [22, 10]], loop: [8, 13, 24, 29], ivy: [12, 26],
    tuft: [[3, 8], [9, 7], [22, 9], [27, 6], [4, 12], [19, 12], [7, 15], [14, 17], [25, 15]], flame: [3, 15], shard: [28, 16], cast: [[13, 14, A.HERO, WHT], [24, 7, A.HOUND, RED], [6, 7, A.CROW, CYA]] },
  curtain2: { door: 23, buttress: [4, 14, 19, 30], banner: [8], inner: [[0, 8], [14, 12]], loop: [3, 16, 22], ivy: [6, 18],
    tuft: [[2, 8], [12, 7], [20, 9], [28, 8], [10, 12], [27, 13], [5, 16], [17, 15]], flame: [27, 14], shard: [3, 15], cast: [[10, 13, A.HERO, WHT], [17, 7, A.GUARD, RED], [22, 15, A.HOUND, RED]] },
};
maps.curtain2 = [
  "WWWWWWWWWWWWDDWW", "WWWWWWWWWWWWDDWW", "WWWWWWWWWWWWDDWW",
  "................", "................",
  "WWWW...WWWWWW..W", "WWWW...WWWWWW..W",
  "...............W", "...............W",
  "WWWWWWWWWWWWWWWW",
];
function curtainWall(s, key) {                   // dressed stone, banners, every kind of exit
  const m = maps[key], d = CURTAIN[key];
  merlons(s, 0, 0, 32, WHT);
  for (let cy = 1; cy < 5; cy++) for (let cx = 0; cx < 32; cx++) ashlar(s, cx, cy, WHT);
  plinth(s, 0, 5, 32, WHT);
  for (const cx of d.buttress) { s.clearCells(cx, 1, 2, 5); s.stamp(cx * 8, 8, BUTTRESS, CYA); }
  for (const cx of d.banner) { s.clearCells(cx, 1, 4, 3); s.stamp(cx * 8, 8, BANNER, RED | BR); }
  door(s, d.door);
  for (const [x0, n] of d.inner) { merlons(s, x0, 10, n, WHT); for (let cx = x0; cx < x0 + n; cx++) for (const cy of [11, 12]) ashlar(s, cx, cy, WHT); plinth(s, x0, 13, n, WHT); }
  for (const cx of d.loop) s.stamp(cx * 8, 88, LOOP, YEL | BR, { opaque: true });
  for (const cx of d.ivy) ivy(s, cx, 11, 2);
  plan(s, m); s.lanes(m); tuft(s, d.tuft);
  s.sprite(...d.flame, A.FLAME, YEL | BR);
  for (const [x, y, who, ink] of d.cast) s.actor(x, y, who, ink | BR);
  s.pickup(...d.shard, A.SHARD, YEL | BR);
  panel(s, "THE CURTAIN WALL", { motif, held: [1, 0, 0, 0] });
}
export const curtain = (s) => curtainWall(s, "curtain");
export const curtain2 = (s) => curtainWall(s, "curtain2");

/** The same gate with the portcullis up: the way into the castle. */
export const barbicanOpen = (s) => { s.open = true; barbican(s); };
maps.barbicanOpen = maps.barbican;
export function barbican(s) {                    // the gate between the halves of the world
  const m = maps.barbican;
  for (let cy = 1; cy < 7; cy++) for (const cx of [0, 1, 30, 31]) ashlar(s, cx, cy, WHT);
  for (const x0 of [0, 30]) { merlons(s, x0, 0, 2, WHT); plinth(s, x0, 7, 2, WHT); s.paint(x0, 0, 2, 1, LIT_STONE); s.paint(x0, 1, 2, 7, RED_BRICK); }
  drum(s, 2, 8, 8); drum(s, 22, 8, 8);
  // two orders of arch, then bars wherever the arch left a cell alone
  const mx = 127.5, my = 59.5;
  for (let y = 16; y < 64; y++) for (let x = 80; x < 176; x++) {
    const dy = Math.min(0, y - my), r = Math.hypot(x - mx, dy), a = Math.atan2(dy, x - mx);
    const joint = y < my ? Math.abs(((a / Math.PI) * 17) % 1) < 0.13 : y % 8 === 7;
    if ((r < 44 && r > 37.5 && !joint) || (r < 36 && r > 33.4)) s.set(x, y, WHT);
  }
  const free = []; for (let cy = 2; cy < 8; cy++) for (let cx = 11; cx < 21; cx++) { if (Math.hypot(cx * 8 + 4 - mx, Math.min(0, cy * 8 + 4 - my)) < 32 && s.cellEmpty(cx, cy)) free.push([cx, cy]); }
  s.gate = free; const way = new Set(free.map(String)); for (let cy = 2; cy < 8; cy++) for (let cx = 10; cx < 22; cx++) if (!way.has(`${cx},${cy}`)) s.paint(cx, cy, 1, 1, Math.hypot(cx * 8 + 4 - mx, Math.min(0, cy * 8 + 4 - my)) < 36 ? [YEL, 0] : RED_BRICK);       // dark up to the inner order
  if (!s.open) for (const [cx, cy] of free) for (let j = 0; j < 8; j++) for (let i = 0; i < 8; i++) { if (cy === 7 && j > 3) { if ((i === 3 || i === 4) && j < 7) s.set(cx * 8 + i, cy * 8 + j, YEL); continue; } if (i === 3 || i === 4 || j === 3 || j === 4) if (!(i === 5 || j === 2)) s.set(cx * 8 + i, cy * 8 + j, YEL); }
  // the lock: two sockets for the two outdoor pieces. One is home, so it is still shut.
  s.clearCells(13, 0, 6, 2);
  A.CROWN.forEach((r, y) => [...r.slice(0, 16)].forEach((c, x) => { const home = !s.bare && x < 8, on = (a, b) => a < 16 && A.CROWN[b]?.[a] === "#"; if (c === "#" && (home || !(on(x - 1, y) && on(x + 1, y) && on(x, y - 1) && on(x, y + 1)))) s.set(120 + x, y, home ? YEL | BR : BLU | BR); }));
  for (const cx of [4, 24]) { s.clearCells(cx, 3, 4, 3); s.stamp(cx * 8, 24, BANNER, RED | BR); s.paint(cx, 3, 4, 3, CLOTH); }
  A.thicket(s, (x, y) => at(m, x, y) === "T", depthOf(m), GRN); leaves(s, (x, y) => at(m, x, y) === "T");
  // moat: quay lip, then three rows of authored ripple
  const RIPPLE = A.parse(`
................
..#####.........
.#.....##....###
.........####...
................
####........###.
....###...##...#
.......###......`);
  for (let cx = 0; cx < 32; cx++) if (at(m, cx >> 1, 6) === "~") { s.h(cx * 8, 97, 8, WHT); s.h(cx * 8, 98, 8, WHT); s.h(cx * 8 + (cx & 1), 100, 7, WHT); s.h(cx * 8 + (cx & 1), 101, 7, WHT); for (let cy = 13; cy < 16; cy++) for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) if (RIPPLE[y][((cx & 1) * 8 + x + cy * 6) & 15] === "#") s.set(cx * 8 + x, cy * 8 + y, BLU | BR); }
  for (let cx = 0; cx < 32; cx++) if (at(m, cx >> 1, 6) === "~") { s.paint(cx, 12, 1, 1, BLUE_STONE); s.paint(cx, 13, 1, 3, WATER); }
  s.lanes(m);
  // causeway boards, and the worn way up to the gate
  for (let y = 96; y < 128; y += 8) { s.h(97, y, 62, YEL); for (const x of [99, 126, 154]) s.set(x, y + 3, YEL); s.rect(96, y, 2, 6, YEL); s.rect(158, y, 2, 6, YEL); }
  for (let y = 65; y < 95; y++) { const k = (y - 65) >> 2, h = 34 - (k >> 1), r = (y - 65) % 7, n = ((y - 65) / 7) | 0; for (let x = 128 - h; x < 128 + h; x++) { const u = (x + n * 6) % 13; if ((r === 0 || r === 4) && u < 9 || r < 4 && (u === 0 || u === 9)) s.set(x, y, BLU | BR); } }
  tuft(s, [[2, 9], [5, 11], [26, 9], [29, 11], [8, 17], [21, 18], [24, 16]]);
  s.sprite(7, 16, A.FLAME, YEL | BR);
  s.actor(15, 13, A.HERO, WHT | BR); s.actor(20, 8, A.GUARD, RED | BR); s.actor(6, 9, A.CROW, CYA | BR);
  panel(s, "THE BARBICAN", { motif, held: [1, 0, 0, 0] });
}

const TOMB = A.parse(`
......######....................
....##########..................
...###.####.#################...
..##.#.##.#.##################..
..##########.##.###.###.###.##..
...########.##.###.###.###.##...
................................
################################
################################
................................
.##############################.
.#..##..#..##..#..##..#..##..##.
.#.#..#.#.#..#.#.#..#.#.#..#.##.
.#.#..#.#.#..#.#.#..#.#.#..#.##.
.#..##..#..##..#..##..#..##..##.
.##############################.
................................
################################
################################
................................`);
const LOCULUS = A.parse(`
################################
#..............................#
#..####........................#
#.######.......................#
#.#.#.##..#.#.#.#..............#
#.######.###########.########..#
#..#.#....#.#.#.#...########...#
#..............................#
################################
.##############################.
#..............................#
#.##..##..##...######...##..##.#
#.############..####..########.#
#.##..##..##...##..##...##..##.#
#..............................#
################################`);
const DRIP = A.parse(`
########
.######.
.#####..
..###...
..###...
...#....
...#....
........`);
export function undercroft(s) {                  // no windows: candles, and what they catch
  const m = maps.undercroft;
  for (let cx = 0; cx < 32; cx++) if (cx % 3 !== 1) s.stamp(cx * 8, 0, DRIP, BLU); else s.h(cx * 8, 0, 8, BLU), s.h(cx * 8, 1, 8, BLU);
  brick(s, 0, 8, 256, 32, BLU); plinth(s, 0, 5, 32, BLU);
  for (const c of [3, 12, 21]) { s.clearCells(c, 1, 6, 5); arch(s, c, 1, CYA); }
  s.stamp(32, 24, STAIR, WHT);
  s.stamp(104, 28, TOMB, WHT);
  // a barred drain, and roots that have found it
  for (let y = 24; y < 46; y++) for (let x = 176; x < 208; x++) if (x % 8 < 2 || y % 11 < 2) s.set(x, y, MAG);
  s.sprite(10, 2, CANDLES, YEL | BR); s.sprite(28, 2, CANDLES, YEL | BR);
  for (const [x0, n] of [[0, 10], [14, 12]]) {
    merlons(s, x0, 10, n, CYA); brick(s, x0 * 8, 88, n * 8, 16, BLU); plinth(s, x0, 13, n, BLU);
  }
  for (const cx of [3, 15, 21]) { s.clearCells(cx, 11, 4, 2); s.stamp(cx * 8, 88, LOCULUS, CYA); }
  plan(s, m, CYA); s.lanes(m);
  // standing water: you wade it
  for (let y = 114; y < 142; y++) for (let x = 132; x < 238; x++) {
    const d = Math.hypot((x + 0.5 - 184) / 50, (y + 0.5 - 128) / 13), rim = d < 1 && d > 0.93, ring = Math.abs(d - 0.62) < 0.05 || Math.abs(d - 0.3) < 0.07;
    if (rim || (ring && (x + 3) % 17 < 12)) s.set(x, y, BLU | BR);
  }
  for (const cx of [10, 28]) for (let i = 0; i < 4; i++) s.h(cx * 8 + 3 + i, 50 + i * 4, 10 - i * 2, YEL);
  s.sprite(4, 15, A.FLAME, YEL | BR);
  s.actor(11, 14, A.HERO, WHT | BR); s.actor(17, 7, A.STALKER, MAG | BR); s.actor(22, 8, A.BAT, RED | BR); s.pickup(28, 15, A.SHARD, YEL | BR);
  panel(s, "THE UNDERCROFT", { motif, held: [1, 1, 1, 0] });
}
function drum(s, cx, w = 4, h = 6) {             // courses bow, so it bulges out of the wall
  const R = w * 4; s.clearCells(cx, 0, w, h);
  for (let y = 0; y < h * 8; y++) for (let x = 0; x < R * 2; x++) {
    const u = (x - R + 0.5) / R, bow = Math.sqrt(1 - u * u) * 4, yy = y + 4 - bow;
    if (y < 8) { if (x % 11 < 8 && y < 7 && y > 4 - bow - 1) s.set(cx * 8 + x, y, WHT); continue; }
    if (y >= h * 8 - 8) { if (yy % 8 < 1.1 || (yy % 8 > 2.4 && yy % 8 < 3.5)) s.set(cx * 8 + x, y, CYA); continue; }
    const r = Math.floor(yy / 7), v = yy - r * 7, f = (Math.asin(u) * R * 0.6 + (r & 1 ? 3 : 0) + 40) % (w > 4 ? 9 : 6);
    if (v < 1.1 || (f < 0.7 && v < 6) || (u < -0.55 && v < 5 && f > 1.3)) s.set(cx * 8 + x, y, CYA);
  }
  s.stamp((cx + (w >> 1) - 1) * 8 + (w > 4 ? 0 : 0), w > 4 ? 8 : 24, LOOP, YEL | BR, { opaque: true });
  s.paint(cx, 1, w, h - 1, BLUE_TILE); s.paint(cx + (w >> 1) - 1, w > 4 ? 1 : 3, 1, 1, GLASS_LIT);
}

/** The parts the big map is built from: realm.mjs. */
export { arch, door, window, moonfall, pier, brick, brickIn, lozenge, motif, withEmpty2, plan, plinth, tuft, ivy, drum, BANNER, BUTTRESS, NICHE, CANDLES, TRUNK, EYES, DRIP, TOMB, LOCULUS, STAIR, hollow, leaves };
