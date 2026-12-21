// LOOK C - KNOTWORK. The maze is an illuminated page: the top of every wall is
// one unbroken interlace that follows the wall round its corners. A tile's
// drawing depends only on which of its four neighbours are wall, so the whole
// thing is sixteen 16x16 tiles, however complicated the room.
import { BLU, RED, GRN, CYA, YEL, WHT, MAG, BR, CW, PLAY } from "./screen.mjs";
import * as A from "./art.mjs";
import { ROOMS, at } from "./rooms.mjs";
import { panel } from "./panel.mjs";
import { STONE } from "./torchlight.mjs";

const mid = { n: [8, 0], e: [16, 8], s: [8, 16], w: [0, 8] };
const insetBy = (d) => ({ n: [8, d], e: [16 - d, 8], s: [8, 16 - d], w: [d, 8] });
const bez = (p, t) => { const u = 1 - t; return [0, 1].map((k) => u * u * u * p[0][k] + 3 * u * u * t * p[1][k] + 3 * u * t * t * p[2][k] + t * t * t * p[3][k]); };

/** One quarter-strand joining two neighbouring edges of a tile. */
function strand(a, b, open, inset) {
  const end = (k, o) => {
    const P = open[k] ? mid[k] : inset[k], q = mid[o];
    const dx = Math.sign(q[0] - 8), dy = Math.sign(q[1] - 8), ix = Math.sign(8 - mid[k][0]), iy = Math.sign(8 - mid[k][1]);
    const T = open[k] ? [(dx + ix) * 3, (dy + iy) * 3] : [dx * 5, dy * 5];
    return [P, [P[0] + T[0], P[1] + T[1]]];
  };
  const [p0, c0] = end(a, b), [p3, c3] = end(b, a);
  return [p0, c0, c3, p3];
}
function dab(s, x, y, r, c, X, Y) {
  for (let j = Math.floor(y - r); j <= y + r; j++) for (let i = Math.floor(x - r); i <= x + r; i++)
    if (i >= X && i < X + 16 && j >= Y && j < Y + 16 && (i + 0.5 - x) ** 2 + (j + 0.5 - y) ** 2 <= r * r) s.set(i, j, c);
}
function interlace(s, m, want, inkOf) {
  const same = (x, y, k) => x < 0 || x > 15 || y < 0 || y > 9 || at(m, x, y) === k;
  const under = [], over = [];
  for (let ty = 0; ty < 10; ty++) for (let tx = 0; tx < 16; tx++) {
    const k = at(m, tx, ty); if (!want.includes(k)) continue;
    const open = { n: same(tx, ty - 1, k), e: same(tx + 1, ty, k), s: same(tx, ty + 1, k), w: same(tx - 1, ty, k) };
    for (const [a, b] of [["n", "e"], ["e", "s"], ["s", "w"], ["w", "n"]]) {
      const c = strand(a, b, open, insetBy(k === "T" ? 5.5 : 3));
      const slope = a === "n" || a === "s" ? "\\" : "/";       // n-e and s-w fall, e-s and w-n rise
      for (const [k2, t0, t1] of [[a, 0, 0.5], [b, 0.5, 1]]) {
        const isOver = open[k2] && ((k2 === "e" || k2 === "w") ? slope === "\\" : slope === "/");
        (isOver ? over : under).push({ c, t0, t1, X: tx * 16, Y: ty * 16, tx, ty });
      }
    }
  }
  // strands run on past an open edge so the neighbour can take them up
  const e0 = (q, e) => (q.t0 === 0 ? 0.12 : e), e1 = (q, e) => (q.t1 === 1 ? 0.12 : e);
  const run = (l, r, on, ext = 0) => { for (const q of l) for (let i = 0; i <= 30; i++) { const [x, y] = bez(q.c, q.t0 - e0(q, ext) + (q.t1 - q.t0 + e0(q, ext) + e1(q, ext)) * i / 30); dab(s, q.X + x, q.Y + y, r, on ? inkOf(q.tx, q.ty) : 0, q.X, q.Y); } };
  // each band is ruled down its middle, so it reads as cord and not as wire
  run(under, 2.7, true); run(under, 0.62, false);
  run(over, 3.7, false); run(over, 2.7, true, 0.1); run(over, 0.62, false, 0.1);
  const joint = [...under, ...over].map((q) => ({ ...q, t0: 0.4, t1: 0.6 }));
  run(joint, 2.7, true); run(joint, 0.62, false, 0.1);
}
/** Recolour so each cell has one ink; the ink is chosen per cell, not per band. */
function settle(s, inkAt) {
  for (let cy = 0; cy < PLAY; cy++) for (let cx = 0; cx < CW; cx++) for (let j = 0; j < 8; j++) for (let i = 0; i < 8; i++) if (s.get(cx * 8 + i, cy * 8 + j)) s.set(cx * 8 + i, cy * 8 + j, inkAt(cx, cy));
}
/** Below each wall: a short dark face, cut with a fret. */
function skirts(s, m, k, c) {
  for (let ty = 0; ty < 9; ty++) for (let tx = 0; tx < 16; tx++) if (at(m, tx, ty) === k && at(m, tx, ty + 1) === ".") {
    const Y = ty * 16 + 16;
    for (let x = 0; x < 16; x++) { s.set(tx * 16 + x, Y + 1, c); const u = x & 7; if (u < 6) { s.set(tx * 16 + x, Y + 3, c); if (u === 0 || u === 5) s.v(tx * 16 + x, Y + 3, 3, c); if (u > 1 && u < 6) s.set(tx * 16 + x, Y + 5, c); } }
  }
}
function thorns(s, m, c) {
  const f = (x, y) => x >= 0 && x < 16 && y >= 0 && y < 10 && at(m, x, y) === ".";
  for (let ty = 0; ty < 10; ty++) for (let tx = 0; tx < 16; tx++) if (at(m, tx, ty) === "T") {
    const X = tx * 16, Y = ty * 16;
    if (f(tx, ty - 1)) s.stamp(X + 5, Y, ["..#...", ".##...", ".##.#."], c);
    if (f(tx, ty + 1)) s.stamp(X + 5, Y + 13, [".#.##.", "...##.", "...#.."], c);
    if (f(tx - 1, ty)) s.stamp(X, Y + 6, [".##", "###", "..#", ".##"], c);
    if (f(tx + 1, ty)) s.stamp(X + 13, Y + 6, ["##.", "###", "#..", "##."], c);
  }
}
/** The claim under test: one bitmap per neighbour mask. */
export function tileCount(s, m, k) {
  const seen = new Map();
  for (let ty = 0; ty < 10; ty++) for (let tx = 0; tx < 16; tx++) if (at(m, tx, ty) === k) {
    const o = (x, y) => (x < 0 || x > 15 || y < 0 || y > 9 || at(m, x, y) === k ? 1 : 0), mask = [o(tx, ty - 1), o(tx + 1, ty), o(tx, ty + 1), o(tx - 1, ty)].join("");
    let b = ""; for (let j = 0; j < 16; j++) for (let i = 0; i < 16; i++) b += s.get(tx * 16 + i, ty * 16 + j) ? 1 : 0;
    seen.set(mask, (seen.get(mask) ?? new Set()).add(b));
  }
  console.log(`   knot tiles '${k}': ${seen.size} masks used, bitmaps per mask ${[...seen.values()].map((v) => v.size).join(",")}`);
}
// Beast heads close the loose ends of the wall, as on a carved ship's prow.
const BEAST = A.parse(`
.....###........
...#######......
#.####..####....
####..##..####..
###..####..#####
##...#..#...####
###..####..#####
.##...##..######
#.##....#######.
##..######.#.#..
####.####.......
.######.........
..######.#.#....
...##########...
.....#######....
................`);
const ROUNDEL = (() => { // worn into the hall floor: a four-lobed knot in a ring
  const R = []; for (let y = 0; y < 40; y++) { let r = ""; for (let x = 0; x < 40; x++) { const dx = x - 19.5, dy = y - 19.5, d = Math.hypot(dx, dy), a = Math.atan2(dy, dx); const lobe = 10 + 4 * Math.cos(4 * a), lobe2 = 7 - 4 * Math.cos(4 * a); r += (d < 19.9 && d > 18.5) || (d < 17 && d > 15.9 && (Math.floor((a + 7) * 7) & 1)) || Math.abs(d - lobe) < 1.1 || Math.abs(d - lobe2) < 0.8 || d < 1.8 ? "#" : "."; } R.push(r); } return R;
})();
const motif = (s) => { for (let x = 0; x < 256; x++) { const p = x / 16 * Math.PI, a = 163.5 + 2.6 * Math.sin(p), b = 163.5 - 2.6 * Math.sin(p), up = Math.floor(x / 16) & 1; for (const [y, o] of up ? [[a, 0], [b, 1]] : [[b, 0], [a, 1]]) { if (o) for (let j = -2; j <= 2; j++) s.set(x, Math.round(y) + j, 0); s.set(x, Math.round(y), RED); s.set(x, Math.round(y) + 1, RED); } } };

export function hall(s) {
  const { map: m, title } = ROOMS.hall;
  interlace(s, m, "W", () => YEL);
  settle(s, (cx, cy) => (cy < 4 ? YEL : cx > 29 ? YEL : cy >= 18 ? YEL : CYA));
  s.lanes(m); tileCount(s, m, "W");
  skirts(s, m, "W", RED);
  s.stamp(13 * 8, 40, ROUNDEL, BLU);
  for (const [cx, cy, f] of [[8, 10, true], [16, 12, false], [26, 10, true]]) { /* wall ends */ if (cy !== 12) s.sprite(cx, cy, BEAST, CYA, { flip: f }); }
  s.sprite(6, 1, A.TORCH, YEL | BR); s.sprite(24, 1, A.TORCH, YEL | BR);
  s.sprite(3, 14, A.FLAME, YEL | BR);
  s.actor(11, 14, A.HERO, WHT | BR); s.actor(24, 7, A.HOUND, RED | BR); s.sprite(27, 15, A.SHARD, YEL | BR); s.actor(3, 5, A.STALKER, MAG | BR);
  panel(s, title, { motif });
}
export function bailey(s) {
  const { map: m, title } = ROOMS.bailey;
  interlace(s, m, "TW", () => GRN); tileCount(s, m, "W"); tileCount(s, m, "T"); thorns(s, m, GRN);
  settle(s, (cx, cy) => (at(m, cx >> 1, cy >> 1) === "W" ? WHT : GRN));
  s.lanes(m);
  skirts(s, m, "W", MAG);
  s.sprite(16, 16, STONE, [CYA, CYA, WHT, WHT]);
  s.sprite(24, 1, A.TORCH, YEL | BR);
  for (const [x, y] of [[8, 5], [7, 7], [12, 3], [2, 11], [5, 11], [20, 13], [18, 14], [23, 15], [27, 12]]) if (s.cellEmpty(x, y)) s.stamp(x * 8, y * 8 + 2, A.TUFT, GRN);
  s.sprite(11, 13, A.FLAME, YEL | BR);
  s.actor(6, 14, A.HERO, WHT | BR); s.actor(18, 6, A.BOAR, RED | BR); s.actor(25, 6, A.CROW, CYA | BR); s.sprite(27, 15, A.SHARD, YEL | BR);
  panel(s, title, { motif });
}
