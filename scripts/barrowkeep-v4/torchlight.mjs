// LOOK A - TORCHLIGHT. The keep is unlit. Stone is one masonry tile drawn the
// same everywhere; the ATTRIBUTES are the lamp. Heat falls off yellow, red,
// blue, black, so a room is read by its fires.
import { LIT, BLU, RED, GRN, CYA, YEL, WHT, MAG, BR, CW, PLAY } from "./screen.mjs";
import * as A from "./art.mjs";
import { ROOMS, at, depthOf } from "./rooms.mjs";
import { panel } from "./panel.mjs";

const solid = (m, cx, cy) => at(m, cx >> 1, cy >> 1) !== ".";
const kind = (m, cx, cy) => at(m, cx >> 1, cy >> 1);

function lightMap(s, lights, ramp) {
  const lv = new Float32Array(CW * PLAY);
  for (let cy = 0; cy < PLAY; cy++) for (let cx = 0; cx < CW; cx++) for (const l of lights) {
    const dx = cx + 0.5 - l.x, dy = (cy + 0.5 - l.y) * 1.15;
    lv[cy * CW + cx] = Math.max(lv[cy * CW + cx], 1 - Math.hypot(dx, dy) / l.r);
  }
  for (let i = 0; i < lv.length; i++) s.light[i] = lv[i] > 0.74 ? ramp[0] : lv[i] > 0.48 ? ramp[1] : lv[i] > 0.18 ? ramp[2] : ramp[3];
  return (cx, cy) => (cx < 0 || cy < 0 || cx >= CW || cy >= PLAY ? 0 : lv[cy * CW + cx]);
}

// One 16x8 course: solid block, black joint, a worn corner on alternate stones.
function course(s, cx, cy) {
  const X = cx * 8, Y = cy * 8, off = cy & 1 ? 8 : 0;
  for (let x = 0; x < 8; x++) {
    const u = (X + x + off) & 15;
    for (let y = 0; y < 7; y++) if (u !== 15) s.set(X + x, Y + y, LIT);
    if (u === 0 || u === 14) { s.set(X + x, Y, 0); s.set(X + x, Y + 6, 0); }
  }
  const n = ((X + off) >> 4) * 3 + cy * 5;
  if (((X + off) & 15) === 8 && n % 7 === 2) { s.rect(X + 2, Y + 4, 4, 1, 0); s.set(X + 1, Y + 3, 0); }
  if (((X + off) & 15) === 0 && n % 5 === 1) { s.rect(X + 3, Y + 2, 3, 1, 0); s.set(X + 6, Y + 3, 0); }
}

function walls(s, m) {
  for (let cy = 0; cy < PLAY; cy++) for (let cx = 0; cx < CW; cx++) {
    if (kind(m, cx, cy) !== "W") continue;
    let d = 0; while (cy + d + 1 < PLAY && solid(m, cx, cy + d + 1)) d++;
    const open = cy + d + 1 < PLAY;
    if (open && d < 3 && !(d === 1 && cy > 0 && !solid(m, cx, cy - 1)) && !(cy > 0 && !solid(m, cx, cy - 1))) course(s, cx, cy);
    // the top: a black mass, told only by the light on its lip
    if (cy > 0 && !solid(m, cx, cy - 1)) { s.rect(cx * 8, cy * 8, 8, 2, LIT); s.set(cx * 8 + 3, cy * 8 + 4, LIT); s.set(cx * 8 + 6, cy * 8 + 5, LIT); if (open && d <= 1) s.rect(cx * 8, cy * 8 + 7, 8, 1, LIT); }
    if (cx > 0 && !solid(m, cx - 1, cy)) s.rect(cx * 8, cy * 8, 2, 8, LIT);
    if (cx < 31 && !solid(m, cx + 1, cy)) s.rect(cx * 8 + 6, cy * 8, 2, 8, LIT);
    if (open && d === 3) s.rect(cx * 8, cy * 8 + 5, 8, 3, LIT);
  }
}

// Flagstones: two authored tiles and bare black. Light picks which, cell by cell.
function flags(s, m, lv) {
  for (let cy = 0; cy < PLAY; cy++) for (let cx = 0; cx < CW; cx++) {
    if (solid(m, cx, cy) || !s.cellEmpty(cx, cy)) continue;
    const l = lv(cx, cy), tile = l > 0.48 ? A.FLAG_LIT : l > 0.24 ? A.FLAG_WORN : null;
    if (tile) for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) if (tile[(cy & 1) * 8 + y][(cx & 1) * 8 + x] === "#") s.set(cx * 8 + x, cy * 8 + y, LIT);
  }
}
// A fire on a wall throws its own streak down the wet flags beneath it.
function streak(s, cx, cy, n) {
  const w = [14, 10, 12, 8, 10, 6, 6, 4, 2];
  for (let i = 0; i < n; i++) { s.rect(cx * 8, (cy) * 8 + i * 4, 16, 4, 0); s.h(cx * 8 + 8 - (w[i] >> 1), cy * 8 + i * 4 + 1, w[i], LIT); if (i < 5) s.h(cx * 8 + 9 - (w[i] >> 2), cy * 8 + i * 4 + 2, w[i] >> 1, LIT); }
}
const motif = (s) => { for (let cx = 0; cx < 32; cx++) { course(s, cx, 20); s.light[20 * 32 + cx] = Math.abs(cx - 15.5) < 3 ? YEL : Math.abs(cx - 15.5) < 7 ? RED : BLU; } s.rect(0, 160, 256, 1, 0); };

export function hall(s) {
  const { map: m, title } = ROOMS.hall;
  const lights = [{ x: 6, y: 2.4, r: 8.5 }, { x: 22, y: 2.4, r: 8.5 }, { x: 19, y: 13, r: 6.5 }, { x: 3.5, y: 17, r: 6 }];
  const lv = lightMap(s, lights, [YEL | BR, YEL, RED, BLU]);
  walls(s, m); s.lanes(m); flags(s, m, lv);
  for (const tx of [5, 21]) { s.sprite(tx, 1, A.TORCH, YEL | BR); s.sprite(tx, 3, ["......####......", ".......##......."], YEL | BR); streak(s, tx, 4, 9); }
  // banner between the fires, lit from both sides
  s.clearCells(12, 1, 4, 3);
  s.stamp(96, 8, A.parse(`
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
.##############.###############.
.#####.#######...#######.#####..
..###...#####.....#####...###...
...#.....###.......###.....#....
..........#.........#...........`), RED | BR);
  s.sprite(17, 11, A.FLAME, YEL | BR); s.sprite(1, 15, A.FLAME, YEL | BR);   // brazier, shrine
  s.sprite(27, 2, SKULL, BLU | BR); 
  s.actor(11, 14, A.HERO, WHT | BR); s.actor(24, 7, A.HOUND, RED | BR);
  s.sprite(27, 15, A.SHARD, YEL | BR); s.actor(2, 5, A.STALKER, MAG | BR);
  panel(s, title, { motif });
}
const SKULL = A.parse(`
.....######.....
...##########...
..############..
..############..
..##..####..##..
..#....##....#..
..##..####..##..
...####..####...
....###..###....
....########....
....#.#.#.##....
.....#.#.#......
................
..############..
.##############.
................`);

export function bailey(s) {
  const { map: m, title } = ROOMS.bailey;
  const lights = [{ x: 11.5, y: 14, r: 8 }, { x: 25, y: 2.6, r: 7.5 }];
  const lv = lightMap(s, lights, [YEL | BR, YEL, RED, BLU]);
  walls(s, m); A.thicket(s, (x, y) => at(m, x, y) === "T", depthOf(m), LIT);
  s.lanes(m);
  // foliage keeps its own hue, and only its light changes
  for (let cy = 0; cy < PLAY; cy++) for (let cx = 0; cx < CW; cx++) if (kind(m, cx, cy) === "T" || (!s.cellEmpty(cx, cy) && kind(m, cx, cy) === ".")) s.light[cy * CW + cx] = lv(cx, cy) > 0.55 ? YEL : lv(cx, cy) > 0.02 ? GRN : CYA;
  flags(s, m, lv);
  s.sprite(24, 1, A.TORCH, YEL | BR); s.sprite(24, 3, ["......####......"], YEL | BR); streak(s, 24, 4, 6);
  for (const [x, y] of [[8, 5], [7, 6], [12, 2], [13, 3], [2, 11], [4, 12], [20, 13], [19, 14], [23, 15], [22, 17]]) if (s.cellEmpty(x, y)) { s.stamp(x * 8, y * 8 + 2, A.TUFT, GRN); }
  for (const [x, y] of [[21, 12], [27, 11], [14, 4]]) if (s.cellEmpty(x, y)) s.stamp(x * 8, y * 8 + 3, A.PEBBLES, BLU);
  s.sprite(16, 16, STONE, [CYA, CYA, WHT, WHT]);
  s.sprite(11, 13, A.FLAME, YEL | BR);
  s.actor(6, 14, A.HERO, WHT | BR); s.actor(18, 6, A.BOAR, RED | BR); s.actor(27, 7, A.CROW, CYA | BR); s.sprite(27, 15, A.SHARD, YEL | BR);
  panel(s, title, { motif });
}
export const STONE = A.parse(`
..........########..............
.......#############............
.....#####.##########...........
....####.############.#.........
....###.#############.##........
...####.############.###........
...###.#############.###........
...###.#############.####.......
...###.######..#####.####.......
..####.####......###.####.......
..####.###..####..##.####.......
..####.###.##..##.##.#.##.......
..####.###.#.##.#.##.#.##.......
..####.###.##.#.#.##.####.......
..####.###..###.#.##.####.......
..####.####....##.##.####.......
..####.######.###.##.####.......
..####.####...#...##.#.##.......
..####.###..#...#.##.###........
..####.###.###.##.##.####.......
..####.###..#...#.##.####.......
..####.####...#...##.####.......
..####.######.######.####.......
..####.######.######.#.##.......
..####.#############.####.......
.#####.#############.#####......
.#####.######.######.#####......
.####..############.######......
.#..##.############.###.###.....
..######.#.######..####.#.##....
.###.##.####.#.###.##.###.###...
................................`);
