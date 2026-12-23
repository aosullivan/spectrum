// BARROWKEEP look v3 — oblique 3/4 view, authored tiles, wide corridors.
//
// The view: walls are masses with a TOP surface (plan) and a short south-facing
// FACE (elevation). Top occupies the tile's upper cell row, face the lower one,
// so a wall carries two banded colours the way the owner's reference art does —
// and the face is where torches, banners and stone courses can be drawn.
//
// Corridors are >= 2 tiles (32px) so a 16px hero always fits with room to dodge.
import { deflateSync } from "node:zlib";
import { writeFileSync } from "node:fs";

const W = 256, H = 192, CW = 32, CH = 24, PLAY_CH = 20;
const NORM = 0xd7, BRT = 0xff;
const K = 0, BLU = 1, RED = 2, MAG = 3, GRN = 4, CYA = 5, YEL = 6, WHT = 7;
const rgb = (c, b) => { const v = b ? BRT : NORM; return [c & 2 ? v : 0, c & 4 ? v : 0, c & 1 ? v : 0]; };

let seed = 7;
const srnd = (s) => { seed = s; };
const rnd = () => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff; };

let bmp, ink, brt;
const reset = () => { bmp = new Uint8Array(W * H); ink = new Uint8Array(CW * CH).fill(K); brt = new Uint8Array(CW * CH); };
const px = (x, y, v = 1) => { if (x >= 0 && y >= 0 && x < W && y < H) bmp[y * W + x] = v; };
const cell = (cx, cy, i, b) => { if (cx < 0 || cy < 0 || cx >= CW || cy >= CH) return; const n = cy * CW + cx; if (i != null) ink[n] = i; if (b != null) brt[n] = b ? 1 : 0; };
const hline = (x0, x1, y, v = 1) => { for (let x = x0; x <= x1; x++) px(x, y, v); };
const vline = (x, y0, y1, v = 1) => { for (let y = y0; y <= y1; y++) px(x, y, v); };
const rect = (x0, y0, x1, y1, v = 1) => { for (let y = y0; y <= y1; y++) hline(x0, x1, y, v); };
function dither(x0, y0, x1, y1, kind) {
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
    const chk = (x + y) & 1, sparse = (x & 1) === 0 && (y & 1) === 0;
    if (kind === 1 ? chk : kind === 2 ? sparse : !sparse) px(x, y);
  }
}
// band a tile: upper cell row one colour, lower another
function band(cx, cy, topInk, topBrt, faceInk, faceBrt) {
  cell(cx, cy, topInk, topBrt); cell(cx + 1, cy, topInk, topBrt);
  cell(cx, cy + 1, faceInk, faceBrt); cell(cx + 1, cy + 1, faceInk, faceBrt);
}

// ------------------------------ tiles ------------------------------
const T = {};

// floor: near-black. A faint slab seam every other tile, nothing more.
T["."] = (X, Y, cx, cy, s) => {
  if (s.inlay && s.inlay(cx, cy)) {                      // woven runner: border + lozenge motif
    const e = s.inlayEdge(cx, cy);
    if (e.n) hline(X, X + 15, Y + 1); if (e.s) hline(X, X + 15, Y + 14);
    if (e.w) vline(X + 1, Y, Y + 15); if (e.e) vline(X + 14, Y, Y + 15);
    for (const [mx, my] of [[4, 4], [12, 12]]) {
      for (let d = 0; d < 4; d++) { px(X + mx - d, Y + my); px(X + mx + d, Y + my); px(X + mx, Y + my - d); px(X + mx, Y + my + d); }
      px(X + mx - 2, Y + my - 2); px(X + mx + 2, Y + my + 2); px(X + mx - 2, Y + my + 2); px(X + mx + 2, Y + my - 2);
    }
    band(cx, cy, s.inlayInk, 0, s.inlayInk, 0);
    return;
  }
  band(cx, cy, s.floor, 0, s.floor, 0);
};
// earth floor: occasional 3px tuft, black otherwise
T[","] = (X, Y, cx, cy, s) => {
  // tufts arrive in clumps, so ground reads as patchy earth rather than confetti
  let h = Math.imul((cx >> 2) + 31, 668265263) ^ Math.imul((cy >> 2) + 17, 374761393);
  h = (Math.imul(h ^ (h >>> 15), 1274126177) >>> 0) / 4294967295;
  const n = h > 0.62 ? 3 : h > 0.4 ? 1 : 0;
  for (let i = 0; i < n; i++) { const x = X + 2 + ((rnd() * 11) | 0), y = Y + 5 + ((rnd() * 9) | 0); px(x, y); px(x + 1, y); px(x, y - 1); px(x + 2, y - 1); px(x + 1, y - 2); }
  band(cx, cy, s.floor, 0, s.floor, 0);
};
// wall interior: TOP surface only — slabs seen from above
T["#"] = (X, Y, cx, cy, s) => {
  rect(X, Y, X + 15, Y + 15);
  for (let y = Y; y <= Y + 15; y += 8) hline(X, X + 15, y, 0);
  for (let y = Y; y < Y + 16; y += 8) vline(X + (((y - Y) / 8) & 1 ? 4 : 11), y, y + 7, 0);
  dither(X + 1, Y + 1, X + 14, Y + 6, 2);
  band(cx, cy, s.wallTop, 0, s.wallTop, 0);
};
// wall southern edge: top strip + drawn FACE below
function faceCourses(X, Y) {
  rect(X, Y + 6, X + 15, Y + 15);
  hline(X, X + 15, Y + 6, 0);
  hline(X, X + 15, Y + 7);                                     // string-course, catches light
  for (let y = Y + 9; y <= Y + 15; y += 3) hline(X, X + 15, y, 0);
  for (let y = Y + 7; y < Y + 15; y += 3) { const off = ((y - Y) % 6 === 1) ? 0 : 5; for (let x = X + off; x < X + 16; x += 10) vline(x, y, y + 1, 0); }
}
T["v"] = (X, Y, cx, cy, s) => {
  rect(X, Y, X + 15, Y + 5);                       // top surface caught by the light
  dither(X + 1, Y + 1, X + 14, Y + 4, 2);
  faceCourses(X, Y);
  band(cx, cy, s.wallTop, 1, s.wallFace, 0);
};
// torch mounted on a wall face
T["T"] = (X, Y, cx, cy, s) => {
  rect(X, Y, X + 15, Y + 5); dither(X + 1, Y + 1, X + 14, Y + 4, 2);
  faceCourses(X, Y);
  rect(X + 6, Y + 12, X + 9, Y + 15, 0);
  rect(X + 6, Y + 13, X + 9, Y + 15);              // bracket
  for (const [dx, dy] of [[7,11],[8,11],[6,10],[7,10],[8,10],[9,10],[6,9],[7,9],[8,9],[9,9],[7,8],[8,8],[7,7],[8,7]]) px(X + dx, Y + dy);
  cell(cx, cy, s.wallTop, 1); cell(cx + 1, cy, s.wallTop, 1);
  cell(cx, cy + 1, YEL, 1); cell(cx + 1, cy + 1, YEL, 1);   // flame owns the face row
};
// banner hung on a wall face
T["B"] = (X, Y, cx, cy, s) => {
  rect(X, Y, X + 15, Y + 5); dither(X + 1, Y + 1, X + 14, Y + 4, 2);
  faceCourses(X, Y);
  rect(X + 3, Y + 6, X + 12, Y + 15, 0);
  rect(X + 4, Y + 6, X + 11, Y + 14);
  vline(X + 7, Y + 8, Y + 14, 0);
  for (let x = X + 4; x <= X + 11; x += 3) { px(x, Y + 15); px(x + 1, Y + 15); }
  cell(cx, cy, s.wallTop, 1); cell(cx + 1, cy, s.wallTop, 1);
  cell(cx, cy + 1, s.banner, 1); cell(cx + 1, cy + 1, s.banner, 1);
};
// pillar: disc top + short cylinder face, banded
T["C"] = (X, Y, cx, cy, s) => {                    // pillar: capital disc + upper shaft
  for (let y = 0; y < 7; y++) for (let x = 0; x < 16; x++) {
    const dx = (x - 7.5) / 7.4, dy = (y - 3.5) / 3.2;
    if (dx * dx + dy * dy <= 1) px(X + x, Y + y);
  }
  for (let x = 1; x < 15; x++) px(X + x, Y + 2, 0);            // abacus groove
  rect(X + 3, Y + 8, X + 12, Y + 15);                          // shaft
  dither(X + 4, Y + 8, X + 6, Y + 15, 1);                      // lit flute
  vline(X + 10, Y + 8, Y + 15, 0); vline(X + 11, Y + 8, Y + 15, 0);
  band(cx, cy, s.pillarTop, 1, s.pillarFace, 0);
};
T["i"] = (X, Y, cx, cy, s) => {                    // pillar: shaft continuing, then base
  rect(X + 3, Y, X + 12, Y + 10);
  dither(X + 4, Y, X + 6, Y + 10, 1);
  vline(X + 10, Y, Y + 10, 0); vline(X + 11, Y, Y + 10, 0);
  rect(X + 1, Y + 11, X + 14, Y + 14);                         // spreading base
  hline(X + 2, X + 13, Y + 12, 0);
  band(cx, cy, s.pillarFace, 0, s.pillarBase, 1);
};
// wall alcove holding a pale figure
T["N"] = (X, Y, cx, cy, s) => {
  rect(X, Y, X + 15, Y + 5); dither(X + 1, Y + 1, X + 14, Y + 4, 2);
  faceCourses(X, Y);
  rect(X + 3, Y + 8, X + 12, Y + 15, 0);                 // recess cut into the face
  for (let y = 0; y < 8; y++) for (let x = 0; x < 10; x++) { const dx = (x - 4.5) / 4.6, dy = (y - 7) / 7; if (dx * dx + dy * dy <= 1) px(X + 3 + x, Y + 8 + y); }
  rect(X + 6, Y + 10, X + 9, Y + 15, 0);
  rect(X + 6, Y + 11, X + 9, Y + 15);                    // the figure
  px(X + 7, Y + 10); px(X + 8, Y + 10);
  cell(cx, cy, s.wallTop, 1); cell(cx + 1, cy, s.wallTop, 1);
  cell(cx, cy + 1, WHT, 1); cell(cx + 1, cy + 1, WHT, 1);
};
// standing brazier on the floor
T["b"] = (X, Y, cx, cy, s) => {
  rect(X + 5, Y + 11, X + 10, Y + 12);
  vline(X + 7, Y + 12, Y + 15); vline(X + 8, Y + 12, Y + 15);
  px(X + 5, Y + 15); px(X + 6, Y + 15); px(X + 9, Y + 15); px(X + 10, Y + 15);
  rect(X + 4, Y + 9, X + 11, Y + 10);
  for (const [dx, dy] of [[6,8],[7,8],[8,8],[9,8],[5,7],[6,7],[7,7],[8,7],[9,7],[10,7],[6,6],[7,6],[8,6],[9,6],[7,5],[8,5],[6,4],[9,4],[7,3],[8,2]]) px(X + dx, Y + dy);
  cell(cx, cy, YEL, 1); cell(cx + 1, cy, YEL, 1);
  cell(cx, cy + 1, s.stone, 0); cell(cx + 1, cy + 1, s.stone, 0);
};
// long trestle table
T["="] = (X, Y, cx, cy, s) => {
  rect(X, Y + 5, X + 15, Y + 9);
  hline(X, X + 15, Y + 6, 0);
  vline(X + 2, Y + 10, Y + 14); vline(X + 13, Y + 10, Y + 14);
  band(cx, cy, s.wood ?? WHT, 0, s.wood ?? WHT, 0);
};
// thorn clump: rounded mass, bright tips, black around it
T["X"] = (X, Y, cx, cy, s) => {
  for (let i = 0; i < 11; i++) { const bx = X + ((rnd() * 12) | 0), by = Y + 4 + ((rnd() * 11) | 0); rect(bx, by, bx + 4, by + 3); px(bx, by, 0); px(bx + 4, by + 3, 0); }
  for (let i = 0; i < 10; i++) { const x = X + ((rnd() * 15) | 0), y = Y + ((rnd() * 5) | 0); vline(x, y, y + 4); px(x - 1, y + 2); px(x + 1, y + 1); }
  band(cx, cy, s.thornTip, 0, s.thorn, 0);
};
// ruined wall: dressed courses with the top broken away
T["r"] = (X, Y, cx, cy, s) => {
  rect(X, Y + 3, X + 15, Y + 15);
  hline(X, X + 15, Y + 3, 0);
  hline(X, X + 15, Y + 4);
  for (let y = Y + 7; y <= Y + 15; y += 4) hline(X, X + 15, y, 0);
  for (let y = Y + 5; y < Y + 15; y += 4) { const off = ((y - Y) % 8 === 5) ? 0 : 6; for (let x = X + off; x < X + 16; x += 12) vline(x, y, y + 2, 0); }
  for (let x = X; x < X + 16; x += 3) if (rnd() < 0.5) { rect(x, Y + 3, x + 2, Y + 4, 0); }
  band(cx, cy, s.stone, 1, s.stone, 0);
};
// standing stone: monolith, shaded flank, moss cap
T["S"] = (X, Y, cx, cy, s) => {
  rect(X + 2, Y + 2, X + 13, Y + 15);
  px(X + 2, Y + 2, 0); px(X + 13, Y + 2, 0); px(X + 2, Y + 3, 0);
  dither(X + 9, Y + 4, X + 13, Y + 15, 1);
  rect(X + 3, Y, X + 12, Y + 2);
  vline(X + 6, Y + 6, Y + 15, 0);
  band(cx, cy, GRN, 0, s.stone, 0);
};
// rubble
T["R"] = (X, Y, cx, cy, s) => {
  for (const [ox, oy, w] of [[1, 11, 5], [8, 12, 4], [4, 14, 6], [11, 10, 3]]) { rect(X + ox, Y + oy, X + ox + w, Y + oy + 2); px(X + ox, Y + oy, 0); px(X + ox + w, Y + oy, 0); }
  band(cx, cy, s.stone, 0, s.stone, 0);
};
// well
T["W"] = (X, Y, cx, cy, s) => {
  for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) { const dx = (x - 7.5) / 7.5, dy = (y - 10) / 6, d = dx * dx + dy * dy; if (d < 1 && d > 0.34) px(X + x, Y + y); }
  rect(X + 3, Y + 3, X + 12, Y + 4); vline(X + 3, Y, Y + 4); vline(X + 12, Y, Y + 4); px(X + 13, Y + 2); px(X + 14, Y + 3);
  band(cx, cy, s.stone, 1, s.stone, 0);
};
// shrine flame on a plinth — the wildcard
T["*"] = (X, Y, cx, cy, s) => {
  rect(X + 4, Y + 12, X + 11, Y + 15); hline(X + 3, X + 12, Y + 11);
  for (const [dx, dy] of [[7,10],[8,10],[6,9],[7,9],[8,9],[9,9],[5,8],[6,8],[7,8],[8,8],[9,8],[10,8],[6,7],[7,7],[8,7],[9,7],[7,6],[8,6],[7,5],[8,4],[7,3]]) px(X + dx, Y + dy);
  cell(cx, cy, YEL, 1); cell(cx + 1, cy, YEL, 1);
  cell(cx, cy + 1, s.stone, 0); cell(cx + 1, cy + 1, s.stone, 0);
};

// ------------------------------ screens ------------------------------
// 16x10 tiles. '#' wall top, 'v' wall south edge, 'T' torch, 'B' banner,
// 'C' pillar, '.'/',' floor, others as above.
const SCREENS = {
  "v3-bailey": {
    title: "THE OUTER BAILEY",
    stars: true,
    style: { floor: YEL, wallTop: WHT, wallFace: WHT, stone: WHT, thorn: GRN, thornTip: CYA, banner: RED, pillarTop: WHT, pillarFace: WHT, pillarBase: WHT, hero: WHT, foe: RED, panel: CYA,
             inlayInk: GRN, inlay: null },
    map: [
      "###v#######vv###",
      ",,,,,,,,,,,,,,,,",
      "XX,,,,,,,,,,,W,,",
      "XX,,,,rrrr,,,,,,",
      ",,,,,,,,,,,,,,XX",
      ",,,,S,,,,,,,,,XX",
      ",,,,,,,,,,,R,,,,",
      ",,,,,,,*,,,,,,,,",
      ",,,,,,,,,,,,,,,,",
      "##vv######v#####",
    ],
  },
  "v3-hall": {
    title: "THE GREAT HALL",
    stars: false,
    style: { floor: WHT, wallTop: WHT, wallFace: MAG, stone: WHT, thorn: GRN, thornTip: CYA, banner: RED, pillarTop: CYA, pillarFace: WHT, pillarBase: WHT, hero: WHT, foe: RED, panel: CYA,
             inlayInk: MAG, inlay: (cx, cy) => cy >= 8 && cy <= 13 && cx >= 12 && cx <= 19 },
    map: [
      "##T####BB####T##",
      "vvvvvvvvvvvvvvvv",
      "..C..........C..",
      "..i..........i..",
      "................",
      "................",
      "..C.....*....C..",
      "..i..........i..",
      "###vv######vv###",
      "################",
    ],
  },
};

SCREENS["v3-hall-furnished"] = {
  title: "THE GREAT HALL",
  stars: false,
  style: { floor: WHT, wallTop: WHT, wallFace: MAG, stone: WHT, thorn: GRN, thornTip: CYA, banner: RED,
           pillarTop: CYA, pillarFace: WHT, pillarBase: WHT, hero: WHT, foe: RED, panel: CYA, wood: YEL,
           inlayInk: MAG, inlay: (cx, cy) => cy >= 8 && cy <= 15 && cx >= 12 && cx <= 19 },
  map: [
    "#T##N####N##T###",
    "vvvvvvvvvvvvvvvv",
    "..C..........C..",
    "..i..........i..",
    "................",
    ".b......==.....b",
    "..C..........C..",
    "..i..........i..",
    "##vvN######Nvv##",
    "################",
  ],
};

// ------------------------------ sprites ------------------------------
const parse = (rows) => rows.map((r) => r.split("").map((c) => (c === "#" ? 1 : 0)));
// 16x24 hero, oblique 3/4: helm wider than boots, sword arm out to the right,
// solid mass with black carved for detail.
const HERO = parse([
  ".....#####......",
  "....#######.....",
  "...#########....",
  "...##.....##....",
  "...##.###.##....",
  "...##.###.##....",
  "...#########....",
  "....#######.....",
  "..###########...",
  ".#############..",
  "####.......####.",
  "###.........####",
  "###..........###",
  "###...........##",
  "####.........###",
  ".####.......####",
  "..###########...",
  "...####.####....",
  "...####.####....",
  "...###...###....",
  "...###...###....",
  "..####...####...",
  "..###.....###...",
  ".####.....####..",
]);
const BOAR = parse([
  "................",
  "...##......##...",
  "..####....####..",
  ".######..######.",
  "################",
  "##.############.",
  "################",
  "################",
  ".##############.",
  "..############..",
  "..###.####.###..",
  "..##...##...##..",
  "..##...##...##..",
  ".###...##...###.",
  ".##....##....##.",
  "................",
]);
// crown fragment: a run of merlons on a broken band
const PIECE = parse([
  "................",
  "................",
  "..#...#...#.....",
  ".###.###.###....",
  ".###########....",
  ".###########....",
  "..#########.....",
  "...#######......",
  "................",
  "................",
  "................",
  "................",
  "................",
  "................",
  "................",
  "................",
]);
const blit = (sp, X, Y2) => { for (let y = 0; y < sp.length; y++) for (let x = 0; x < sp[y].length; x++) if (sp[y][x]) px(X + x, Y2 + y); };
function putSprite(sp, cx, cy, inkc) {
  const wc = Math.ceil(sp[0].length / 8), hc = Math.ceil(sp.length / 8);
  for (let y = cy * 8; y < (cy + hc) * 8; y++) for (let x = cx * 8; x < (cx + wc) * 8; x++) px(x, y, 0);
  blit(sp, cx * 8, cy * 8);
  for (let y = cy; y < cy + hc; y++) for (let x = cx; x < cx + wc; x++) cell(x, y, inkc, 1);
}

// ------------------------------ font + panel ------------------------------
const FONT = {
  A:[0x0e,0x11,0x11,0x1f,0x11,0x11,0x11],B:[0x1e,0x11,0x11,0x1e,0x11,0x11,0x1e],
  C:[0x0e,0x11,0x10,0x10,0x10,0x11,0x0e],D:[0x1e,0x11,0x11,0x11,0x11,0x11,0x1e],
  E:[0x1f,0x10,0x10,0x1e,0x10,0x10,0x1f],F:[0x1f,0x10,0x10,0x1e,0x10,0x10,0x10],
  G:[0x0e,0x11,0x10,0x17,0x11,0x11,0x0f],H:[0x11,0x11,0x11,0x1f,0x11,0x11,0x11],
  I:[0x0e,0x04,0x04,0x04,0x04,0x04,0x0e],K:[0x11,0x12,0x14,0x18,0x14,0x12,0x11],
  L:[0x10,0x10,0x10,0x10,0x10,0x10,0x1f],M:[0x11,0x1b,0x15,0x15,0x11,0x11,0x11],
  N:[0x11,0x11,0x19,0x15,0x13,0x11,0x11],O:[0x0e,0x11,0x11,0x11,0x11,0x11,0x0e],
  P:[0x1e,0x11,0x11,0x1e,0x10,0x10,0x10],R:[0x1e,0x11,0x11,0x1e,0x14,0x12,0x11],
  S:[0x0f,0x10,0x10,0x0e,0x01,0x01,0x1e],T:[0x1f,0x04,0x04,0x04,0x04,0x04,0x04],
  U:[0x11,0x11,0x11,0x11,0x11,0x11,0x0e],V:[0x11,0x11,0x11,0x11,0x11,0x0a,0x04],
  W:[0x11,0x11,0x11,0x15,0x15,0x15,0x0a],Y:[0x11,0x11,0x0a,0x04,0x04,0x04,0x04],
  "0":[0x0e,0x11,0x13,0x15,0x19,0x11,0x0e],"1":[0x04,0x0c,0x04,0x04,0x04,0x04,0x0e],
  "2":[0x0e,0x11,0x01,0x02,0x04,0x08,0x1f],"3":[0x1f,0x02,0x04,0x02,0x01,0x11,0x0e],
  "4":[0x02,0x06,0x0a,0x12,0x1f,0x02,0x02],"5":[0x1f,0x10,0x1e,0x01,0x01,0x11,0x0e],
  "6":[0x06,0x08,0x10,0x1e,0x11,0x11,0x0e],"7":[0x1f,0x01,0x02,0x04,0x08,0x08,0x08],
  "8":[0x0e,0x11,0x11,0x0e,0x11,0x11,0x0e],"9":[0x0e,0x11,0x11,0x0f,0x01,0x02,0x0c],
  " ":[0,0,0,0,0,0,0],
};
const text = (x, y, str) => { for (const ch of str) { const g = FONT[ch.toUpperCase()] ?? FONT[" "]; for (let r = 0; r < 7; r++) for (let b = 0; b < 5; b++) if (g[r] & (0x10 >> b)) px(x + b, y + r); x += 6; } };
const heart = (X, Y2) => { for (const [dx, dy] of [[1,0],[2,0],[4,0],[5,0],[0,1],[1,1],[2,1],[3,1],[4,1],[5,1],[6,1],[0,2],[1,2],[2,2],[3,2],[4,2],[5,2],[6,2],[1,3],[2,3],[3,3],[4,3],[5,3],[2,4],[3,4],[4,4],[3,5]]) px(X + dx, Y2 + dy); };
const crownIcon = (X, Y2) => { for (const [dx, dy] of [[0,2],[1,1],[2,2],[3,0],[4,2],[5,1],[6,2],[0,3],[1,3],[2,3],[3,3],[4,3],[5,3],[6,3],[0,4],[1,4],[2,4],[3,4],[4,4],[5,4],[6,4]]) px(X + dx, Y2 + dy); };
function panel(s, title) {
  const PY = PLAY_CH * 8;
  hline(0, W - 1, PY + 1); hline(0, W - 1, PY + 3);
  for (let x = 0; x < W; x += 8) { px(x + 3, PY + 2); px(x + 4, PY + 2); }
  for (let cx = 0; cx < CW; cx++) cell(cx, PLAY_CH, s.panel, 0);
  // health: four hearts, three filled — colour set per heart's own cells
  for (let i = 0; i < 4; i++) {
    const hx = 6 + i * 12;
    if (i < 3) heart(hx, PY + 10); else { for (const [dx, dy] of [[1,0],[2,0],[4,0],[5,0],[0,1],[6,1],[0,2],[6,2],[1,3],[5,3],[2,4],[4,4],[3,5]]) px(hx + dx, PY + 10 + dy); }
    for (let cx = hx >> 3; cx <= (hx + 6) >> 3; cx++) cell(cx, PLAY_CH + 1, i < 3 ? RED : WHT, 1);
  }
  // crown pieces held: two of four
  for (let i = 0; i < 4; i++) {
    const cxp = 72 + i * 12;
    if (i < 2) crownIcon(cxp, PY + 11); else { for (const [dx, dy] of [[0,2],[3,0],[6,2],[0,4],[3,4],[6,4],[1,3],[5,3]]) px(cxp + dx, PY + 11 + dy); }
    for (let cx = cxp >> 3; cx <= (cxp + 6) >> 3; cx++) cell(cx, PLAY_CH + 1, i < 2 ? YEL : WHT, 1);
  }
  text(128, PY + 11, "LIVES 3");
  for (let cx = 16; cx < 23; cx++) cell(cx, PLAY_CH + 1, CYA, 0);
  text(196, PY + 11, "005010");
  for (let cx = 24; cx < 32; cx++) cell(cx, PLAY_CH + 1, YEL, 1);
  text(6, PY + 20, title);
  for (let cx = 0; cx < CW; cx++) { cell(cx, PLAY_CH + 2, s.panel, 0); cell(cx, PLAY_CH + 3, s.panel, 0); }
}

function inlayEdgeFor(fn) {
  return (cx, cy) => ({ n: !fn(cx, cy - 2), s: !fn(cx, cy + 2), w: !fn(cx - 2, cy), e: !fn(cx + 2, cy) });
}

function drawScreen(key) {
  const scr = SCREENS[key], s = scr.style;
  reset(); srnd(90210);
  if (s.inlay) s.inlayEdge = inlayEdgeFor(s.inlay);
  for (let ty = 0; ty < 10; ty++) for (let tx = 0; tx < 16; tx++) {
    (T[scr.map[ty][tx]] ?? T["."])(tx * 16, ty * 16, tx * 2, ty * 2, s);
  }
  if (scr.stars) for (let i = 0; i < 14; i++) { const x = (rnd() * W) | 0, y = (rnd() * 40) | 0; if (!bmp[y * W + x]) px(x, y); }
  putSprite(HERO, 6, 10, s.hero);
  putSprite(BOAR, 20, 6, s.foe);
  putSprite(PIECE, 24, 13, YEL);
  panel(s, scr.title);
  return key;
}

// ------------------------------ PNG ------------------------------
const CRC = new Int32Array(256);
for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; CRC[n] = c; }
const crc32 = (b) => { let c = -1; for (let i = 0; i < b.length; i++) c = CRC[(c ^ b[i]) & 0xff] ^ (c >>> 8); return (c ^ -1) >>> 0; };
const chunk = (t, d) => { const l = Buffer.alloc(4); l.writeUInt32BE(d.length); const body = Buffer.concat([Buffer.from(t), d]); const c = Buffer.alloc(4); c.writeUInt32BE(crc32(body)); return Buffer.concat([l, body, c]); };
function writePng(path, scale) {
  const ow = W * scale, oh = H * scale, raw = Buffer.alloc(oh * (ow * 3 + 1));
  let p = 0;
  for (let y = 0; y < oh; y++) {
    raw[p++] = 0; const sy = (y / scale) | 0;
    for (let x = 0; x < ow; x++) { const sx = (x / scale) | 0, ci = ((sy >> 3) * CW) + (sx >> 3); const [r, g, b] = rgb(bmp[sy * W + sx] ? ink[ci] : K, brt[ci]); raw[p++] = r; raw[p++] = g; raw[p++] = b; }
  }
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(ow, 0); ihdr.writeUInt32BE(oh, 4); ihdr[8] = 8; ihdr[9] = 2;
  writeFileSync(path, Buffer.concat([Buffer.from([0x89,0x50,0x4e,0x47,0x0d,0x0a,0x1a,0x0a]), chunk("IHDR", ihdr), chunk("IDAT", deflateSync(raw, { level: 9 })), chunk("IEND", Buffer.alloc(0))]));
}
for (const key of Object.keys(SCREENS)) { drawScreen(key); writePng(`docs/maze/${key}.png`, 3); console.log(`wrote docs/maze/${key}.png`); }
