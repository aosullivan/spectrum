// Maze setting mockups — one identical screen layout, four art settings.
// Attribute law: PAPER black everywhere, colour is coloured INK, BRIGHT is a
// foreground/depth cue only (see memory: spectrum-art-polarity).
import { deflateSync } from "node:zlib";
import { writeFileSync } from "node:fs";

const W = 256, H = 192, CW = 32, CH = 24;
const PLAY_CH = 20;               // 20 cells of play field, 4 of status panel
const NORM = 0xd7, BRT = 0xff;
const K = 0, B = 1, R = 2, M = 3, G = 4, C = 5, Y = 6, Wh = 7;
function rgb(c, bright) { const v = bright ? BRT : NORM; return [c & 2 ? v : 0, c & 4 ? v : 0, c & 1 ? v : 0]; }

let seed = 1;
function srnd(s) { seed = s; }
function rnd() { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff; }

let bitmap, inkMap, paperMap, brightMap;
function reset() {
  bitmap = new Uint8Array(W * H);
  inkMap = new Uint8Array(CW * CH).fill(Wh);
  paperMap = new Uint8Array(CW * CH).fill(K);
  brightMap = new Uint8Array(CW * CH).fill(0);
}
function px(x, y, v = 1) { if (x >= 0 && y >= 0 && x < W && y < H) bitmap[y * W + x] = v; }
function cell(cx, cy, ink, bright) {
  if (cx < 0 || cy < 0 || cx >= CW || cy >= CH) return;
  const i = cy * CW + cx;
  if (ink != null) inkMap[i] = ink;
  if (bright != null) brightMap[i] = bright ? 1 : 0;
}
function fillRect(x0, y0, x1, y1, v = 1) { for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) px(x, y, v); }

// ---------- shared maze layout: same for every setting ----------
// 32x20 grid. 1 = wall mass, 0 = floor. Exits N/S/E/W punched through.
function buildLayout() {
  const g = Array.from({ length: PLAY_CH }, () => new Uint8Array(CW));
  const wall = (x0, y0, x1, y1) => { for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) if (y >= 0 && x >= 0 && y < PLAY_CH && x < CW) g[y][x] = 1; };
  const clear = (x0, y0, x1, y1) => { for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) if (y >= 0 && x >= 0 && y < PLAY_CH && x < CW) g[y][x] = 0; };
  const blob = (cx, cy, rx, ry) => { for (let y = cy - ry; y <= cy + ry; y++) for (let x = cx - rx; x <= cx + rx; x++) {
    const dx = (x - cx) / rx, dy = (y - cy) / ry;
    if (dx * dx + dy * dy <= 1 + rnd() * 0.35) wall(x, y, x, y); } };
  wall(0, 0, CW - 1, 2); wall(0, PLAY_CH - 3, CW - 1, PLAY_CH - 1);
  wall(0, 0, 2, PLAY_CH - 1); wall(CW - 3, 0, CW - 1, PLAY_CH - 1);
  blob(6, 1, 4, 2); blob(26, 2, 4, 2); blob(3, 16, 3, 3); blob(28, 17, 4, 3);
  clear(13, 0, 18, 3); clear(13, PLAY_CH - 4, 18, PLAY_CH - 1);
  clear(0, 8, 3, 12); clear(CW - 4, 8, CW - 1, 12);
  blob(8, 6, 4, 2); blob(12, 7, 2, 2); blob(23, 6, 4, 3); blob(11, 14, 4, 2);
  blob(24, 14, 3, 2); blob(16, 10, 2, 1);
  return g;
}

// Interiors are built, not grown: rooms and corridors on straight lines.
function buildLayoutBuilt() {
  const g = Array.from({ length: PLAY_CH }, () => new Uint8Array(CW));
  const wall = (x0, y0, x1, y1) => { for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) if (y >= 0 && x >= 0 && y < PLAY_CH && x < CW) g[y][x] = 1; };
  const clear = (x0, y0, x1, y1) => { for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) if (y >= 0 && x >= 0 && y < PLAY_CH && x < CW) g[y][x] = 0; };
  wall(0, 0, CW - 1, 2); wall(0, PLAY_CH - 3, CW - 1, PLAY_CH - 1);
  wall(0, 0, 2, PLAY_CH - 1); wall(CW - 3, 0, CW - 1, PLAY_CH - 1);
  clear(14, 0, 17, 3); clear(14, PLAY_CH - 4, 17, PLAY_CH - 1);   // doorways N/S
  clear(0, 9, 3, 11); clear(CW - 4, 9, CW - 1, 11);               // doorways W/E
  wall(6, 5, 12, 8); wall(19, 5, 26, 8);                          // two chambers
  wall(6, 13, 12, 16); wall(19, 13, 26, 16);
  wall(15, 6, 16, 7); wall(15, 14, 16, 15);                       // pillars
  return g;
}

// Which side of a wall cell faces open floor — used to define the mass edge.
function edgesOf(g, cx, cy) {
  const at = (x, y) => (x < 0 || y < 0 || x >= CW || y >= PLAY_CH ? 1 : g[y][x]);
  return { n: !at(cx, cy - 1), s: !at(cx, cy + 1), w: !at(cx - 1, cy), e: !at(cx + 1, cy) };
}

// ---------- texture brushes ----------
// Wall cells are continuous mass (25-40% ink, irregular 2-4px organic clumps);
// floor cells are near-black with the occasional tuft. Anything in between
// reads as grit (memory: spectrum-art-polarity).
function leafClump(x, y) {
  const w = 2 + ((rnd() * 2) | 0), h = 2 + ((rnd() * 2) | 0);
  for (let dy = 0; dy < h; dy++) for (let dx = 0; dx < w; dx++) if (rnd() < 0.85) px(x + dx, y + dy);
  if (rnd() < 0.5) px(x - 1, y + 1);
  if (rnd() < 0.5) px(x + w, y + h - 2);
}
function massCell(cx, cy, e, density, crisp) {
  for (let i = 0; i < density; i++) leafClump(cx * 8 + ((rnd() * 6) | 0), cy * 8 + ((rnd() * 6) | 0));
  // define the edge that faces floor so the mass has a silhouette
  const X = cx * 8, Y = cy * 8;
  const p1 = crisp ? 1 : 0.8, p2 = crisp ? 1 : 0.45;
  if (e.n) for (let x = 0; x < 8; x++) { if (rnd() < p1) px(X + x, Y); if (rnd() < p2) px(X + x, Y + 1); }
  if (e.s) for (let x = 0; x < 8; x++) { if (rnd() < p1) px(X + x, Y + 7); if (rnd() < p2) px(X + x, Y + 6); }
  if (e.w) for (let y = 0; y < 8; y++) { if (rnd() < p1) px(X, Y + y); if (rnd() < p2) px(X + 1, Y + y); }
  if (e.e) for (let y = 0; y < 8; y++) { if (rnd() < p1) px(X + 7, Y + y); if (rnd() < p2) px(X + 6, Y + y); }
}
function tuft(x, y) { px(x, y); px(x + 1, y); px(x, y - 1); if (rnd() < 0.5) px(x + 2, y); }
// Coarse hash over 3-cell blocks: accent colour arrives in patches, so a
// second ink reads as a different growth, not as damage to the first.
function patch(cx, cy, salt) {
  let h = Math.imul((cx / 3) | 0, 374761393) + Math.imul((cy / 3) | 0, 668265263) + Math.imul(salt, 362437);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967295;
}
function cellScatter(cx, cy, density) {
  for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) if (rnd() < density) px(cx * 8 + x, cy * 8 + y);
}

// ---------- settings ----------
// wallTex/floorTex draw one 8x8 cell; colours are inks over black paper.
const SETTINGS = {
  jungle: {
    title: "JUNGLE", sub: "vine walls, orchid lures",
    wallInk: G, wallInk2: C, floorInk: G, itemInk: M, heroInk: Y, foeInk: R, foe2Ink: C,
    panelInk: G, panelAccent: Y,
    wallTex: (cx, cy, e) => { massCell(cx, cy, e, 5); if (rnd() < 0.4) { const x = cx * 8 + ((rnd() * 7) | 0); for (let y = 0; y < 8; y++) if (rnd() < 0.7) px(x, cy * 8 + y); } },
    floorTex: (cx, cy) => { if (rnd() < 0.30) tuft(cx * 8 + 1 + ((rnd() * 5) | 0), cy * 8 + 2 + ((rnd() * 5) | 0)); },
    wallInk2Rule: (cx, cy) => patch(cx, cy, 1) > 0.58,
  },
  hedge: {
    title: "THE ESTATE", sub: "clipped hedge, marble things",
    wallInk: G, wallInk2: Wh, floorInk: Y, itemInk: C, heroInk: Wh, foeInk: M, foe2Ink: C,
    panelInk: C, panelAccent: Wh,
    wallTex: (cx, cy, e) => { massCell(cx, cy, e, 6, true); for (let y = 2; y < 8; y += 3) for (let x = 0; x < 8; x++) if (rnd() < 0.30) px(cx * 8 + x, cy * 8 + y); },
    floorTex: (cx, cy) => { if ((cx + cy) % 4 === 0) { for (let x = 0; x < 8; x += 2) px(cx * 8 + x, cy * 8 + 7 * ((cx + cy) % 8 === 0 ? 1 : 0)); } if (rnd() < 0.18) px(cx * 8 + ((rnd() * 8) | 0), cy * 8 + ((rnd() * 8) | 0)); },
    wallInk2Rule: (cx, cy) => patch(cx, cy, 2) > 0.8,
  },
  reef: {
    title: "THE REEF", sub: "coral heads, drifting light",
    wallInk: C, wallInk2: M, floorInk: B, itemInk: Y, heroInk: Wh, foeInk: R, foe2Ink: Y,
    panelInk: C, panelAccent: M,
    wallTex: (cx, cy, e) => { massCell(cx, cy, e, 4); for (let i = 0; i < 3; i++) { const bx = cx * 8 + 1 + ((rnd() * 5) | 0), by = cy * 8 + 1 + ((rnd() * 5) | 0); px(bx, by - 1); px(bx - 1, by); px(bx + 1, by); px(bx, by + 1); } },
    floorTex: (cx, cy) => { if (rnd() < 0.22) { const x = cx * 8 + ((rnd() * 6) | 0), y = cy * 8 + ((rnd() * 6) | 0); px(x, y); px(x + 1, y + 1); px(x + 2, y); } },
    wallInk2Rule: (cx, cy) => patch(cx, cy, 3) > 0.55,
  },
  fungal: {
    title: "THE UNDERBLOOM", sub: "cap forest, spore glow",
    wallInk: M, wallInk2: Y, floorInk: B, itemInk: G, heroInk: Wh, foeInk: C, foe2Ink: R,
    panelInk: M, panelAccent: G,
    wallTex: (cx, cy, e) => { massCell(cx, cy, e, 3); for (let i = 0; i < 2; i++) { const bx = cx * 8 + 2 + ((rnd() * 3) | 0), by = cy * 8 + 2 + ((rnd() * 3) | 0); for (let x = -2; x <= 2; x++) px(bx + x, by); px(bx - 1, by - 1); px(bx, by - 1); px(bx + 1, by - 1); px(bx, by + 1); px(bx, by + 2); } },
    floorTex: (cx, cy) => { if (rnd() < 0.25) { const x = cx * 8 + ((rnd() * 7) | 0), y = cy * 8 + ((rnd() * 7) | 0); px(x, y); px(x + 2, y + 1); } },
    wallInk2Rule: (cx, cy) => patch(cx, cy, 4) > 0.58,
  },
};

// ---- Dark-ages castle: one world, four registers ----
// Masonry uses non-bright WHITE ink, which is the Spectrum's grey; BRIGHT is
// held back for torchlight and sprites so the light sources actually read.
function courses(cx, cy, e, mortarEvery, jitter) {
  const X = cx * 8, Y = cy * 8;
  for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) {
    const course = ((cy * 8 + y) / mortarEvery) | 0;
    const onMortar = (cy * 8 + y) % mortarEvery === 0;
    const joint = (cx * 8 + x + (course % 2) * 4) % 8 === 0;
    if (!onMortar && !joint && rnd() > jitter) px(X + x, Y + y);
  }
}
function torchAt(cx, cy) {
  const X = cx * 8, Y = cy * 8;
  fillRect(X + 2, Y + 6, X + 5, Y + 7);                       // iron bracket
  px(X + 3, Y + 5); px(X + 4, Y + 5);
  // teardrop flame, solid heart, widest at the base (memory: keep-interior torches)
  const flame = [[3,4],[4,4],[2,3],[3,3],[4,3],[5,3],[1,2],[2,2],[3,2],[4,2],[5,2],[6,2],
                 [2,1],[3,1],[4,1],[5,1],[3,0],[4,0]];
  for (const [dx, dy] of flame) px(X + dx, Y + dy);
  for (const [dx, dy] of [[3,-1],[4,-1],[2,-2],[5,-2],[3,-3],[4,-4],[1,-3],[6,-3]]) px(X + dx, Y + dy);
}

SETTINGS.bailey = {
  title: "THE OUTER BAILEY", sub: "thorn and rubble, dusk",
  layout: "organic",
  wallInk: G, wallInk2: Wh, floorInk: Y, itemInk: C, heroInk: Wh, foeInk: R, foe2Ink: M,
  panelInk: Y, panelAccent: R,
  wallTex: (cx, cy, e) => { massCell(cx, cy, e, 5, false); if (patch(cx, cy, 9) > 0.72) courses(cx, cy, e, 4, 0.45); },
  floorTex: (cx, cy) => { if (rnd() < 0.28) tuft(cx * 8 + 1 + ((rnd() * 5) | 0), cy * 8 + 2 + ((rnd() * 5) | 0)); },
  wallInk2Rule: (cx, cy) => patch(cx, cy, 9) > 0.72,
};
SETTINGS.curtain = {
  title: "THE CURTAIN WALL", sub: "dressed stone, banners",
  layout: "built",
  wallInk: Wh, wallInk2: R, floorInk: Y, itemInk: C, heroInk: Wh, foeInk: R, foe2Ink: M,
  panelInk: Wh, panelAccent: R,
  wallTex: (cx, cy, e) => {
    courses(cx, cy, e, 4, 0.18);
    const X = cx * 8, Y = cy * 8;
    if (e.n) for (let x = 0; x < 8; x++) px(X + x, Y);
    if (e.s) for (let x = 0; x < 8; x++) px(X + x, Y + 7);
    if (e.w) for (let y = 0; y < 8; y++) px(X, Y + y);
    if (e.e) for (let y = 0; y < 8; y++) px(X + 7, Y + y);
  },
  floorTex: (cx, cy) => { for (let x = 0; x < 8; x++) { if ((cx * 8 + x) % 16 === 0) px(cx * 8 + x, cy * 8 + 7); } if ((cy % 2) === 0) for (let x = 0; x < 8; x++) if (rnd() < 0.10) px(cx * 8 + x, cy * 8 + 7); },
  wallInk2Rule: (cx, cy) => patch(cx, cy, 11) > 0.86,
};
SETTINGS.hall = {
  title: "THE GREAT HALL", sub: "torchlight, hung cloth",
  layout: "built",
  wallInk: B, wallInk2: R, floorInk: Wh, itemInk: Y, heroInk: Wh, foeInk: R, foe2Ink: C,
  panelInk: Y, panelAccent: R,
  wallTex: (cx, cy, e) => {
    if (patch(cx, cy, 13) > 0.80) {                            // hung cloth: folds + hem
      const X = cx * 8, Y = cy * 8;
      for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) if ((x + ((y / 5) | 0)) % 4 !== 0) px(X + x, Y + y);
      if (cy % 3 === 2) for (let x = 0; x < 8; x += 2) px(X + x, Y + 7, 0);
    } else courses(cx, cy, e, 4, 0.10);
  },
  floorTex: (cx, cy) => {                                      // flagstones: joints only
    const X = cx * 8, Y = cy * 8;
    if (cy % 2 === 0) for (let x = 0; x < 8; x++) { if (rnd() < 0.22) px(X + x, Y + 7); }
    if ((cx + (cy % 2) * 2) % 4 === 0) for (let y = 4; y < 8; y++) if (rnd() < 0.35) px(X, Y + y);
  },
  wallInk2Rule: (cx, cy) => patch(cx, cy, 13) > 0.80,
  torches: [[8, 5], [22, 5], [9, 13], [23, 13]],
};
SETTINGS.undercroft = {
  title: "THE UNDERCROFT", sub: "wet stone, standing water",
  layout: "built",
  wallInk: M, wallInk2: B, floorInk: C, itemInk: Y, heroInk: Wh, foeInk: G, foe2Ink: R,
  panelInk: C, panelAccent: M,
  wallTex: (cx, cy, e) => { courses(cx, cy, e, 5, 0.30); },
  floorTex: (cx, cy) => { if ((cy % 4) === 1 && patch(cx, cy, 23) > 0.4) for (let x = 0; x < 8; x++) { if (rnd() < 0.45) px(cx * 8 + x, cy * 8 + 3); } if (rnd() < 0.06) px(cx * 8 + ((rnd() * 8) | 0), cy * 8 + ((rnd() * 8) | 0)); },
  wallInk2Rule: (cx, cy) => patch(cx, cy, 17) > 0.62,
  torches: [[10, 13], [24, 5]],
};

// ---------- sprites ----------
const parse = (rows) => rows.map((r) => r.split("").map((c) => (c === "#" ? 1 : 0)));
function blit(sp, x0, y0) { for (let y = 0; y < sp.length; y++) for (let x = 0; x < sp[y].length; x++) if (sp[y][x]) px(x0 + x, y0 + y); }
function clearCells(cx0, cy0, cx1, cy1) { for (let y = cy0 * 8; y < (cy1 + 1) * 8; y++) for (let x = cx0 * 8; x < (cx1 + 1) * 8; x++) px(x, y, 0); }

// 16x24 hero: pith-helmet head bigger than feet, sabre out to the right
const HERO = parse([
  "....######......",
  "...########.....",
  "..##########....",
  ".############...",
  "..##########....",
  "...########.....",
  "....##..##......",
  "...########.....",
  "..##########..#.",
  ".####....####.#.",
  ".###......###.#.",
  ".###......####..",
  ".####....#####..",
  "..##########....",
  "..####..####....",
  "...###..###.....",
  "...###..###.....",
  "...###..###.....",
  "...###..###.....",
  "..####..####....",
  "..###....###....",
  ".####....####...",
  ".####....####...",
  "..###....###....",
]);
const BEAST = parse([   // 16x16 quadruped, head bigger than rear
  "..####....##....",
  ".######..####...",
  "########.#####..",
  "##.####.######..",
  "########.#####..",
  ".##############.",
  "################",
  "################",
  "################",
  ".##############.",
  "..############..",
  "..##.##.##.##...",
  "..##.##.##.##...",
  ".###.##.##.###..",
  ".##..##.##..##..",
  ".##..##.##..##..",
]);
const DRIFTER = parse([ // 16x16 floating/swimming foe
  "....######......",
  "..##########....",
  ".############...",
  "###.######.###..",
  "################",
  "################",
  ".##############.",
  "..############..",
  "...##########...",
  "..##.##..##.##..",
  ".##..##..##..##.",
  ".#...##..##...#.",
  "....##....##....",
  "...##......##...",
  "..##........##..",
  ".##..........##.",
]);
const ITEM = parse([   // 16x16 collectible: a segmented amulet piece
  "......##........",
  ".....####.......",
  "....######......",
  "...###..###.....",
  "..###....###....",
  ".###..##..###...",
  "###..####..###..",
  "###.######.###..",
  "###.######.###..",
  "###..####..###..",
  ".###..##..###...",
  "..###....###....",
  "...###..###.....",
  "....######......",
  ".....####.......",
  "......##........",
]);

// ---------- 5x7 font ----------
const FONT = {
  A:[0x0e,0x11,0x11,0x1f,0x11,0x11,0x11],B:[0x1e,0x11,0x11,0x1e,0x11,0x11,0x1e],
  C:[0x0e,0x11,0x10,0x10,0x10,0x11,0x0e],D:[0x1e,0x11,0x11,0x11,0x11,0x11,0x1e],
  E:[0x1f,0x10,0x10,0x1e,0x10,0x10,0x1f],F:[0x1f,0x10,0x10,0x1e,0x10,0x10,0x10],
  G:[0x0e,0x11,0x10,0x17,0x11,0x11,0x0f],H:[0x11,0x11,0x11,0x1f,0x11,0x11,0x11],
  I:[0x0e,0x04,0x04,0x04,0x04,0x04,0x0e],J:[0x07,0x02,0x02,0x02,0x02,0x12,0x0c],
  K:[0x11,0x12,0x14,0x18,0x14,0x12,0x11],L:[0x10,0x10,0x10,0x10,0x10,0x10,0x1f],
  M:[0x11,0x1b,0x15,0x15,0x11,0x11,0x11],N:[0x11,0x11,0x19,0x15,0x13,0x11,0x11],
  O:[0x0e,0x11,0x11,0x11,0x11,0x11,0x0e],P:[0x1e,0x11,0x11,0x1e,0x10,0x10,0x10],
  Q:[0x0e,0x11,0x11,0x11,0x15,0x12,0x0d],R:[0x1e,0x11,0x11,0x1e,0x14,0x12,0x11],
  S:[0x0f,0x10,0x10,0x0e,0x01,0x01,0x1e],T:[0x1f,0x04,0x04,0x04,0x04,0x04,0x04],
  U:[0x11,0x11,0x11,0x11,0x11,0x11,0x0e],V:[0x11,0x11,0x11,0x11,0x11,0x0a,0x04],
  W:[0x11,0x11,0x11,0x15,0x15,0x15,0x0a],X:[0x11,0x11,0x0a,0x04,0x0a,0x11,0x11],
  Y:[0x11,0x11,0x0a,0x04,0x04,0x04,0x04],Z:[0x1f,0x01,0x02,0x04,0x08,0x10,0x1f],
  "0":[0x0e,0x11,0x13,0x15,0x19,0x11,0x0e],"1":[0x04,0x0c,0x04,0x04,0x04,0x04,0x0e],
  "2":[0x0e,0x11,0x01,0x02,0x04,0x08,0x1f],"3":[0x1f,0x02,0x04,0x02,0x01,0x11,0x0e],
  "4":[0x02,0x06,0x0a,0x12,0x1f,0x02,0x02],"5":[0x1f,0x10,0x1e,0x01,0x01,0x11,0x0e],
  "6":[0x06,0x08,0x10,0x1e,0x11,0x11,0x0e],"7":[0x1f,0x01,0x02,0x04,0x08,0x08,0x08],
  "8":[0x0e,0x11,0x11,0x0e,0x11,0x11,0x0e],"9":[0x0e,0x11,0x11,0x0f,0x01,0x02,0x0c],
  ".":[0,0,0,0,0,0x0c,0x0c],":":[0,0x0c,0x0c,0,0x0c,0x0c,0],"-":[0,0,0,0x1f,0,0,0],
  " ":[0,0,0,0,0,0,0],
};
function text(x, y, s) {
  for (const ch of s) { const g = FONT[ch.toUpperCase()] ?? FONT[" "];
    for (let r = 0; r < 7; r++) for (let b = 0; b < 5; b++) if (g[r] & (0x10 >> b)) px(x + b, y + r);
    x += 6; }
}

// ---------- scene ----------
function draw(key) {
  const s = SETTINGS[key];
  reset(); srnd(20260817);
  const g = s.layout === "built" ? buildLayoutBuilt() : buildLayout();

  for (let cy = 0; cy < PLAY_CH; cy++) for (let cx = 0; cx < CW; cx++) {
    if (g[cy][cx]) {
      s.wallTex(cx, cy, edgesOf(g, cx, cy));
      const accent = s.wallInk2Rule(cx, cy);
      cell(cx, cy, accent ? s.wallInk2 : s.wallInk, 0);
    } else {
      s.floorTex(cx, cy);
      cell(cx, cy, s.floorInk, 0);
    }
  }

  if (s.torches) for (const [tx, ty] of s.torches) { torchAt(tx, ty); cell(tx, ty, Y, 1); cell(tx, ty - 1, Y, 1); }

  // sprites: whole cells go to the sprite's bright ink (black paper makes this free)
  const put = (sp, cx, cy, ink) => {
    const wc = sp[0].length / 8, hc = sp.length / 8;
    clearCells(cx, cy, cx + wc - 1, cy + hc - 1);
    blit(sp, cx * 8, cy * 8);
    for (let y = cy; y < cy + hc; y++) for (let x = cx; x < cx + wc; x++) cell(x, y, ink, 1);
  };
  put(HERO, 14, 15, s.heroInk);
  put(BEAST, 4, 9, s.foeInk);
  put(DRIFTER, 26, 3, s.foe2Ink);
  put(ITEM, 18, 6, s.itemInk);

  // status panel: framed with a thematic motif band, per period convention
  for (let cy = PLAY_CH; cy < CH; cy++) for (let cx = 0; cx < CW; cx++) cell(cx, cy, s.panelInk, 0);
  for (let x = 0; x < W; x++) { px(x, PLAY_CH * 8 + 1); px(x, PLAY_CH * 8 + 3); }
  for (let x = 0; x < W; x += 8) { px(x + 2, PLAY_CH * 8 + 2); px(x + 3, PLAY_CH * 8 + 2); px(x + 5, PLAY_CH * 8); px(x + 6, PLAY_CH * 8); }
  text(6, PLAY_CH * 8 + 8, s.title);
  text(6, PLAY_CH * 8 + 17, s.sub.toUpperCase().slice(0, 24));
  text(176, PLAY_CH * 8 + 8, "PIECES 2");
  text(176, PLAY_CH * 8 + 17, "LIVES  3");
  for (let cx = 22; cx < 32; cx++) cell(cx, PLAY_CH + 1, s.panelAccent, 1);
  for (let cx = 22; cx < 32; cx++) cell(cx, PLAY_CH + 2, s.panelAccent, 0);
  return key;
}

// ---------- PNG ----------
const CRC = new Int32Array(256);
for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; CRC[n] = c; }
function crc32(b) { let c = -1; for (let i = 0; i < b.length; i++) c = CRC[(c ^ b[i]) & 0xff] ^ (c >>> 8); return (c ^ -1) >>> 0; }
function chunk(t, d) { const l = Buffer.alloc(4); l.writeUInt32BE(d.length); const body = Buffer.concat([Buffer.from(t), d]); const c = Buffer.alloc(4); c.writeUInt32BE(crc32(body)); return Buffer.concat([l, body, c]); }
function writePng(path, scale) {
  const ow = W * scale, oh = H * scale;
  const raw = Buffer.alloc(oh * (ow * 3 + 1));
  let p = 0;
  for (let y = 0; y < oh; y++) {
    raw[p++] = 0; const sy = (y / scale) | 0;
    for (let x = 0; x < ow; x++) {
      const sx = (x / scale) | 0;
      const ci = ((sy >> 3) * CW) + (sx >> 3);
      const [r, gg, b] = rgb(bitmap[sy * W + sx] ? inkMap[ci] : paperMap[ci], brightMap[ci]);
      raw[p++] = r; raw[p++] = gg; raw[p++] = b;
    }
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(ow, 0); ihdr.writeUInt32BE(oh, 4); ihdr[8] = 8; ihdr[9] = 2;
  writeFileSync(path, Buffer.concat([Buffer.from([0x89,0x50,0x4e,0x47,0x0d,0x0a,0x1a,0x0a]), chunk("IHDR", ihdr), chunk("IDAT", deflateSync(raw, { level: 9 })), chunk("IEND", Buffer.alloc(0))]));
}

for (const key of Object.keys(SETTINGS)) {
  draw(key);
  writePng(`docs/maze/${key}.png`, 3);
  console.log(`wrote docs/maze/${key}.png`);
}
