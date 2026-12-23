// The land's own furniture under the low sun: trees, stones, logs and reeds,
// modelled in the same clay as the cast (sculpt.ts).
//
// They are drawn in a code rather than in colours. K is the dark of the shape,
// Y the part the light grazes, W the part it strikes, G and BG the same two
// for leaf, and lowsun.ts turns the code into the ground's own tones by
// distance. The gold edge is not in the art at all: the blitter finds it on
// screen (see Screen.blitLit), so it is a clean line at any range instead of
// a row of enlarged squares.
//
// A forest is two hundred of these at once, so unlike the cast they are not
// drawn to the pixel. Each is made at a handful of sizes and the nearest one
// up is used.

import {
  BOULDER_MOSSY, DEAD_BRACKEN, FUNGI_SHELF, MENHIR, MENHIR_LEY, STONE_LEANING,
  TREE_BONE_FAR, TREE_DEAD_PINE, TREE_GNARLED_A, TREE_GNARLED_B, TREE_GNARLED_C,
} from "@/lib/rpg/art";
import { DOLMEN, STONE_L, STONE_M, STONE_S } from "@/lib/rpg/assets";
import {
  BUSH, FALLEN_LOGS, MUSHROOM_PATCH, REEDS, SARSEN_FALLEN, SARSEN_TALL,
  TREE_BIRCH, TREE_OAK, TREE_PINE_LIVE, TREE_WILLOW, TRILITHON,
} from "@/lib/rpg/flora";
import { BC, BG, C, G, K, W, Y } from "@/lib/rpg/palette";
import type { Leaf } from "@/lib/rpg/lowsun";
import { hash, type Sprite } from "@/lib/rpg/screen";
import { sixteenBit } from "@/lib/rpg/look";
import { sculpt, type Clay, type Figure, type Material } from "@/lib/rpg/sculpt";

const BARK: Material = { inks: [K, K, Y, W], blend: 0.7 };
const PALE: Material = { inks: [K, Y, W, W], blend: 0.6 };
const LEAF: Material = { inks: [K, K, G, BG], blend: 0.8 };
const ROCK: Material = { inks: [K, K, Y, W], blend: 0.5 };
const MOSS: Material = { inks: [K, G, BG], blend: 0.8 };
const LEY: Material = { inks: [C, BC], blend: 0.5, glows: true };

/** A repeatable run of numbers 0..1, so a tree is the same tree every time. */
function dice(seed: number): () => number {
  let s = seed * 7919 + 17;
  return () => {
    s = (s * 1103515245 + 12345) & 0x7fffffff;
    return s / 0x7fffffff;
  };
}

/**
 * A limb that bends as it grows and forks as it thins. Angles are from
 * straight up. `droop` pulls the tips down, `curl` is how crooked it is.
 */
function grow(
  c: Clay, r: () => number, x: number, y: number, angle: number,
  length: number, thick: number, depth: number, curl: number, m: Material,
  tip?: (x: number, y: number, depth: number) => void,
): void {
  const joints = 4;
  let a = angle;
  let w = thick;
  for (let i = 0; i < joints; i++) {
    a += (r() - 0.5) * curl;
    const nx = x + (Math.sin(a) * length) / joints;
    const ny = y - (Math.cos(a) * length) / joints;
    const nw = w * (depth > 0 ? 0.88 : 0.68);
    c.limb(x, y, nx, ny, w, nw, m, { fused: true, folds: 2, foldDepth: 0.22, phase: x });
    if (depth > 0 && i > 0 && r() > 0.45) {
      const d = r() > 0.5 ? 1 : -1;
      grow(c, r, nx, ny, a + d * (0.7 + r() * 0.5), length * (0.42 + r() * 0.2), nw * 0.6, depth - 1, curl * 1.15, m, tip);
    }
    x = nx;
    y = ny;
    w = nw;
  }
  if (depth <= 0) {
    tip?.(x, y, depth);
    return;
  }
  for (const d of [-1, 1]) {
    grow(c, r, x, y, a + d * (0.35 + r() * 0.35), length * (0.58 + r() * 0.16), w * 0.74, depth - 1, curl * 1.1, m, tip);
  }
}

/** Roots gripping the ground: what stops a trunk looking like a post. */
function roots(c: Clay, x: number, y: number, thick: number, spread: number, m: Material): void {
  for (const [d, k] of [[-1, 1], [1, 0.9], [-0.45, 0.6], [0.5, 0.65]] as const) {
    c.limb(x + d * thick * 0.4, y - thick * 1.5, x + d * spread * k, y, thick * 0.62, thick * 0.16, m, { fused: true, folds: 1 });
  }
}

const tree = (aspect: number, build: (c: Clay) => void): Figure => ({
  aspect, frames: 1, fps: 0, outline: false, build,
});

const gnarledA = tree(27 / 40, (c) => {
  const r = dice(11);
  roots(c, 0, 99, 9, 21, BARK);
  c.limb(0, 98, -2, 66, 9, 7, BARK, { folds: 3, foldDepth: 0.3, fused: true });
  grow(c, r, -2, 68, -0.35, 34, 5.4, 2, 0.5, BARK);
  grow(c, r, 0, 66, 0.42, 36, 5.6, 2, 0.5, BARK);
  c.limb(2, 78, 14, 66, 3, 1.8, BARK, { fused: true }).limb(14, 66, 17, 54, 1.8, 0.7, BARK, { fused: true });
  c.ball(1, 80, 2.4, 4, { inks: [K, K] }, { fused: true });
});
const gnarledC = tree(31 / 30, (c) => {
  const r = dice(29);
  roots(c, 2, 99, 12, 30, BARK);
  c.limb(2, 98, 0, 62, 13, 9, BARK, { folds: 4, foldDepth: 0.3, fused: true });
  grow(c, r, -4, 64, -0.95, 40, 6, 2, 0.6, BARK);
  grow(c, r, 1, 60, 0.05, 34, 6, 2, 0.6, BARK);
  grow(c, r, 5, 64, 0.95, 40, 6, 2, 0.6, BARK);
  c.ball(-1, 80, 3.6, 6, { inks: [K, K] }, { fused: true });
});
const gnarledB = tree(13 / 18, (c) => {
  const r = dice(47);
  roots(c, 0, 99, 8, 20, BARK);
  c.limb(0, 98, 3, 58, 8, 5, BARK, { folds: 2, foldDepth: 0.3, fused: true });
  grow(c, r, 2, 60, 0.35, 34, 4.4, 1, 0.8, BARK);
  grow(c, r, 1, 66, -0.7, 34, 4, 1, 0.8, BARK);
});
const deadPine = tree(11 / 24, (c) => {
  roots(c, 0, 99, 4, 9, BARK);
  c.limb(0, 98, 0.6, 3, 3.6, 0.8, BARK, { folds: 1, fused: true });
  const r = dice(5);
  for (let i = 0; i < 13; i++) {
    const y = 14 + i * 5.6 + r() * 2;
    const d = i % 2 ? 1 : -1;
    const len = (5 + i * 1.15) * (r() > 0.25 ? 1 : 0.45);
    c.limb(0, y, d * len, y + 1 + r() * 4, 1.3, 0.9, BARK, { fused: true });
    c.limb(d * len, y + 2.5, d * len * 1.15, y - 2, 0.9, 0.4, BARK, { fused: true });
  }
});

/** A crown: masses of leaf, back ones first, each round and lit on its own. */
function crown(c: Clay, lumps: ReadonlyArray<readonly [number, number, number]>, m: Material, rag: number): void {
  for (const [x, y, s] of lumps) c.ball(x, y, s * 1.15, s, m, { ragged: rag, fused: true });
}

const oak = tree(34 / 42, (c) => {
  const r = dice(3);
  crown(c, [[-20, 40, 17], [22, 38, 17], [0, 34, 22]], { inks: [K, K, G] , blend: 0.8 }, 3);
  roots(c, 0, 99, 8, 19, BARK);
  c.limb(0, 98, 0, 60, 7.5, 6, BARK, { folds: 3, foldDepth: 0.3, fused: true });
  for (const a of [-0.8, -0.2, 0.75]) grow(c, r, 0, 64, a, 26, 4, 0, 0.4, BARK);
  crown(c, [[-22, 25, 13], [20, 23, 14], [-2, 15, 15], [-28, 41, 10], [29, 42, 10], [-9, 38, 13], [12, 40, 12], [1, 27, 11]], LEAF, 3);
});
const birch = tree(20 / 38, (c) => {
  const r = dice(9);
  crown(c, [[-6, 38, 12], [8, 30, 12]], { inks: [K, K, G], blend: 0.8 }, 2.6);
  c.limb(1, 99, -1, 18, 3.4, 1.4, PALE, { fused: true });
  for (let i = 0; i < 9; i++) {
    const y = 92 - i * 7;
    c.cut(-3, y, -0.5 + (i % 3), y + 0.6);
  }
  for (const [y, a] of [[56, -0.7], [48, 0.7], [38, -0.6], [30, 0.6]] as const) grow(c, r, 0, y, a, 17, 1.4, 0, 0.4, PALE);
  crown(c, [[-13, 44, 8], [13, 40, 8], [-11, 28, 9], [11, 24, 9], [0, 13, 10], [1, 35, 8]], LEAF, 2.4);
});
const pine = tree(21 / 42, (c) => {
  roots(c, 0, 99, 4, 9, BARK);
  c.limb(0, 98, 0, 30, 3.6, 2, BARK, { fused: true, folds: 1 });
  for (let i = 0; i < 6; i++) {
    const y = 88 - i * 14;
    const w = 24 - i * 3.6;
    for (const d of [-1, 1]) {
      for (let k = 0; k < 4; k++) {
        const u = 1 - k * 0.24;
        c.limb(0, y - 13 + k, d * w * u, y - k * 2.6, 3.4, 1, LEAF, { fused: true, ragged: 1.6, lift: k * 0.07 });
      }
    }
    c.ball(0, y - 10, w * 0.45, 8, LEAF, { ragged: 2, fused: true });
  }
  c.limb(0, 14, 0, 2, 2.6, 0.7, LEAF, { fused: true });
});
const willow = tree(34 / 46, (c) => {
  const r = dice(13);
  crown(c, [[-10, 22, 16], [12, 21, 16]], { inks: [K, K, G], blend: 0.8 }, 2.6);
  roots(c, 0, 99, 7, 17, BARK);
  c.limb(0, 98, 2, 52, 7, 5.4, BARK, { folds: 3, foldDepth: 0.3, fused: true });
  for (const a of [-0.7, 0, 0.7]) grow(c, r, 1, 54, a, 28, 3.6, 0, 0.4, BARK);
  crown(c, [[-18, 20, 11], [18, 19, 11], [0, 12, 12]], LEAF, 2.4);
  // Curtains, hanging nearly to the ground, thin enough to see through.
  for (let i = 0; i < 26; i++) {
    const x = -34 + i * 2.7;
    const edge = Math.abs(x) / 34;
    const y0 = 16 + edge * 12 + r() * 6;
    const y1 = y0 + 26 + r() * 26 + edge * 14;
    if (Math.abs(x) < 9 && r() > 0.4) continue;
    c.limb(x * 0.94, y0, x + Math.sin(i * 1.7) * 1.4, Math.min(92, y1), 1.7, 0.6, LEAF, { fused: true, lift: (i % 3) * 0.12 - 0.05 });
  }
});
const bush = tree(18 / 11, (c) => {
  crown(c, [[-44, 72, 24], [44, 74, 22], [-20, 50, 32], [24, 52, 30], [0, 66, 34], [-54, 84, 14], [58, 86, 12]], LEAF, 7);
});

/** A standing stone: a leaning slab with one worn shoulder and a split. */
function slab(c: Clay, x: number, base: number, top: number, wide: number, lean: number, m: Material): void {
  const h = base - top;
  c.drape(
    [
      [top, x + lean - wide * 0.34, x + lean + wide * 0.22],
      [top + h * 0.05, x + lean - wide * 0.62, x + lean + wide * 0.55],
      [top + h * 0.16, x + lean * 0.9 - wide * 0.8, x + lean * 0.9 + wide * 0.86],
      [top + h * 0.5, x + lean * 0.5 - wide * 0.9, x + lean * 0.5 + wide * 0.95],
      [base - h * 0.06, x - wide, x + wide * 1.04],
      [base, x - wide * 1.14, x + wide * 1.18],
    ],
    m, { ragged: Math.min(1.1, wide * 0.09), folds: 1.6, foldDepth: 0.16, phase: x, fused: true },
  );
  c.cut(x + lean * 0.8 + wide * 0.1, top + h * 0.14, x + lean * 0.6 - wide * 0.12, top + h * 0.38);
  c.cut(x + lean * 0.6 - wide * 0.12, top + h * 0.38, x + lean * 0.5 + wide * 0.16, top + h * 0.56);
  c.cut(x - wide * 0.7, top + h * 0.7, x - wide * 0.2, top + h * 0.74);
}

const stone = (aspect: number, lean: number, fill = 0.72) =>
  tree(aspect, (c) => slab(c, -lean * 0.3, 100, 2, c.half * fill, lean, ROCK));

const sarsen = stone(18 / 46, 2);
const menhir = stone(14 / 22, 4);
const menhirLey = tree(14 / 22, (c) => {
  slab(c, -1, 100, 2, c.half * 0.72, 4, ROCK);
  // A spiral and a stroke, lit from inside: the ley runs under this one.
  for (let i = 0; i < 16; i++) {
    const a = i * 0.55;
    const q = (i + 1) * 0.55;
    c.limb(2 + Math.cos(a) * (1.4 + i * 0.52), 34 + Math.sin(a) * (1.4 + i * 0.52),
      2 + Math.cos(q) * (1.9 + i * 0.52), 34 + Math.sin(q) * (1.9 + i * 0.52), 1.1, 1.1, LEY, { fused: true });
  }
  c.limb(1, 48, 0, 72, 1.2, 1.2, LEY, { fused: true });
});
const leaning = tree(17 / 12, (c) => slab(c, -20, 100, 8, 26, 42, ROCK));
const trilithon = tree(46 / 54, (c) => {
  slab(c, -25, 100, 18, 10.5, 1.5, ROCK);
  slab(c, 25, 100, 18, 11.5, -1.5, ROCK);
  c.drape([[1.5, -36, 33], [5, -40, 39], [15, -41, 41], [20, -38, 40]], ROCK, { ragged: 1, folds: 2.4, foldDepth: 0.14, fused: true });
  c.cut(-38, 20.5, 38, 20.5);
  c.cut(-8, 3, -5, 12).cut(-5, 12, -9, 19);
});
const fallen = tree(40 / 14, (c) => {
  // One long worn block on its side: a top that takes the light and a face that does not.
  c.drape(
    [[60, -122, 118], [74, -130, 127], [92, -127, 130], [100, -121, 126]],
    ROCK, { ragged: 1.2, folds: 1.2, foldDepth: 0.1, lift: -0.1, fused: true },
  );
  c.drape(
    [[24, -58, 30], [28, -96, 72], [38, -117, 104], [52, -125, 120], [63, -124, 121]],
    ROCK, { ragged: 1.4, lift: 0.16, fused: true },
  );
  c.cut(-46, 34, -36, 62).cut(-36, 62, -44, 96).cut(52, 44, 60, 66).cut(60, 66, 54, 82);
  c.ball(-92, 97, 26, 9, MOSS, { ragged: 2, fused: true });
  c.ball(88, 99, 32, 8, MOSS, { ragged: 2, fused: true });
});
const boulder = tree(19 / 9, (c) => {
  c.ball(-14, 66, 66, 52, ROCK, { ragged: 1.6 });
  c.ball(56, 80, 36, 28, ROCK, { ragged: 1.4 });
  c.cut(-30, 40, -20, 62).cut(-20, 62, -28, 84);
  c.ball(-26, 24, 34, 9, MOSS, { ragged: 3, fused: true });
  c.ball(-54, 40, 13, 7, MOSS, { ragged: 3, fused: true });
});
const dolmen = tree(11 / 7, (c) => {
  slab(c, -44, 100, 34, 13, 3, ROCK);
  slab(c, 40, 100, 34, 14, -2, ROCK);
  c.limb(-58, 26, 60, 20, 17, 19, ROCK, { ragged: 3, folds: 1 });
});

const log = (seed: number, broken: boolean) => tree(38 / 15, (c) => {
  const r = dice(seed);
  // A stub of branch behind, the trunk, and the sawn or torn end.
  c.limb(20, 50, 44, 8, 9, 3, BARK, { fused: true });
  c.limb(-86, 66, 90, 70, 31, 25, BARK, { folds: 1.4, foldDepth: 0.09, ragged: 1.3, lift: 0.05 });
  c.cut(-58, 62, -24, 64).cut(-6, 76, 34, 77).cut(22, 58, 58, 60);
  if (broken) for (let i = 0; i < 5; i++) c.limb(84, 50 + i * 9, 108 + r() * 14, 46 + i * 11, 6, 1, BARK, { fused: true });
  c.ball(-90, 66, 22, 31, PALE, { ragged: 1.6 });
  c.ball(-91, 66, 14, 21, BARK, { fused: true });
  c.ball(-92, 66, 8, 12, { inks: [K, K] }, { fused: true });
  for (let i = 0; i < 4; i++) c.ball(-50 + i * 30 + r() * 10, 40 + r() * 4, 15, 7, MOSS, { ragged: 5, fused: true });
});

const reeds = tree(13 / 12, (c) => {
  const r = dice(21);
  for (let i = 0; i < 15; i++) {
    const x = -34 + i * 5;
    const bend = (r() - 0.45) * 22;
    const top = 8 + r() * 34;
    c.limb(x * 0.8, 100, x + bend * 0.4, (100 + top) / 2, 2.6, 2, LEAF, { fused: true, lift: 0.1 });
    c.limb(x + bend * 0.4, (100 + top) / 2, x + bend, top, 2, 0.8, LEAF, { fused: true, lift: 0.1 });
    if (i % 4 === 1) c.limb(x + bend, top + 2, x + bend * 1.05, top + 18, 3.6, 3.6, BARK, { lift: 0.2, fused: true });
  }
});
const bracken = tree(22 / 10, (c) => {
  const r = dice(33);
  for (let i = 0; i < 11; i++) {
    const a = -1.25 + i * 0.25;
    const l = 74 + r() * 28;
    const x = Math.sin(a) * l;
    const y = 100 - Math.cos(a) * l * 0.92;
    c.limb(0, 100, x * 0.55, y * 0.5 + 36, 3.4, 2.8, BARK, { fused: true, lift: 0.1 });
    c.limb(x * 0.55, y * 0.5 + 36, x, y + 16, 2.8, 1, BARK, { fused: true, lift: 0.1 });
    for (let k = 1; k < 5; k++) {
      const u = 0.4 + k * 0.13;
      c.limb(x * u, 100 + (y + 8 - 100) * u, x * u + (i < 5 ? -11 : 11), 100 + (y + 8 - 100) * u + 13, 2, 0.8, BARK, { fused: true });
    }
  }
});
const caps = (list: ReadonlyArray<readonly [number, number, number]>, aspect: number) => tree(aspect, (c) => {
  for (const [x, y, s] of list) {
    c.limb(x, 100, x, y, s * 0.26, s * 0.22, PALE, { lift: 0.1 });
    c.ball(x, y, s, s * 0.52, PALE, { lift: 0.08 });
    c.ball(x, y + s * 0.3, s * 0.8, s * 0.2, { inks: [K, K] }, { fused: true });
  }
});
const mushrooms = caps([[-52, 60, 26], [48, 66, 22], [-6, 32, 34], [22, 76, 15], [-30, 80, 14]], 22 / 12);
const shelf = caps([[-40, 62, 32], [34, 48, 38], [0, 80, 24]], 14 / 8);

const WOODS = new Map<Sprite, Figure>([
  [TREE_GNARLED_A, gnarledA], [TREE_GNARLED_B, gnarledB], [TREE_GNARLED_C, gnarledC],
  [TREE_BONE_FAR, gnarledB], [TREE_DEAD_PINE, deadPine],
  [TREE_OAK, oak], [TREE_BIRCH, birch], [TREE_PINE_LIVE, pine], [TREE_WILLOW, willow], [BUSH, bush],
  [SARSEN_TALL, sarsen], [MENHIR, menhir], [MENHIR_LEY, menhirLey], [STONE_LEANING, leaning],
  [STONE_S, menhir], [STONE_M, menhir], [STONE_L, menhir], [DOLMEN, dolmen],
  [TRILITHON, trilithon], [SARSEN_FALLEN, fallen], [BOULDER_MOSSY, boulder],
  [REEDS, reeds], [DEAD_BRACKEN, bracken], [MUSHROOM_PATCH, mushrooms], [FUNGI_SHELF, shelf],
  ...FALLEN_LOGS.map((s, i) => [s, log(61 + i, i === 2)] as const),
]);

const ROCKS: ReadonlySet<Sprite> = new Set([
  SARSEN_TALL, MENHIR, MENHIR_LEY, STONE_LEANING, STONE_S, STONE_M, STONE_L, DOLMEN, TRILITHON, SARSEN_FALLEN, BOULDER_MOSSY,
]);
/** Is a bitmap one of the stones, and so grey? */
export const isRock = (spr: Sprite): boolean => ROCKS.has(spr);

/** What colour the leaf of a tree is: its own from one end of the game to the other. */
export function leafOf(spr: Sprite, x: number, y: number): Leaf {
  if (spr !== TREE_OAK && spr !== TREE_BIRCH && spr !== BUSH) return "green";
  const roll = hash(Math.round(x) ^ 0x71, Math.round(y)) % 100;
  if (spr === TREE_BIRCH) return roll < 45 ? "bloom" : roll < 75 ? "gold" : "green";
  return roll < (spr === BUSH ? 22 : 14) ? "bloom" : roll < 40 ? "gold" : "green";
}

/** Sizes each is made at: two or three pixels of art to one of screen at most. */
const SIZES = [12, 24, 48, 96, 192];
type Kept = Map<Figure, Record<"left" | "right", (Sprite | undefined)[]>>;
/** Kept apart for each machine: they are not made of the same inks. */
const spectrumMade: Kept = new Map();
const sixteenMade: Kept = new Map();

/** The scenery art for a bitmap at a screen height, or null if it has none. */
export function scenerySprite(spr: Sprite, h: number, side: "left" | "right"): Sprite | null {
  const fig = WOODS.get(spr);
  if (!fig) return null;
  const made = sixteenBit() ? sixteenMade : spectrumMade;
  let slots = made.get(fig);
  if (!slots) made.set(fig, (slots = { left: [], right: [] }));
  let i = 0;
  while (i < SIZES.length - 1 && SIZES[i] < h) i++;
  // Kept here for good, outside the cast's cache: there are only a few
  // hundred of these, and a wood asks for all of them every frame.
  return (slots[side][i] ??= sculpt(fig, SIZES[i], side, undefined));
}

export const WOODS_LIST: ReadonlyArray<readonly [Sprite, Figure]> = [...WOODS];
