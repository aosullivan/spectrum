// Things people have put down: hearths, barrels, beds, the well. Modelled in
// clay like the cast (sculpt.ts), because they stand next to it.

import { ITEM_BELL, ITEM_COAL, ITEM_EGG, ITEM_HORN, ITEM_LAMP, ITEM_LANTERN, ITEM_MASK, ITEM_PURSE, ITEM_RING, ITEM_STAR, ITEM_THREAD } from "@/lib/rpg/items";
import { BB, B, BC, BM, BR, BW, BY, C, G, BG, K, M, R, W, Y } from "@/lib/rpg/palette";
import { BELLS_BLUE, BELLS_GOLD, BELLS_ROSE, BIG_SKULL, CAULDRON, CRYSTAL_ASLEEP, CRYSTAL_BLUE, CRYSTAL_GOLD, CRYSTAL_ROSE, GLASS, HANDCART, LAMP_DARK, LAMP_LIT, PALM, RAG_POST, RIBS, ROPE, TENT, TOADSTOOLS, WAYSTONE } from "@/lib/rpg/props";
import { HEARTH, HERB_RACK, WOODPILE } from "@/lib/rpg/hermitage";
import { sixteenBit } from "@/lib/rpg/look";
import type { Sprite } from "@/lib/rpg/screen";
import { TIMBER0 } from "@/lib/rpg/sixteen";
import type { Clay, Figure, Material } from "@/lib/rpg/sculpt";
import { BARREL, BED, INN_SIGN, TRESTLE, VILLAGE_WELL } from "@/lib/rpg/village";

const OAK: Material = { inks: [K, Y, Y], blend: 0.9 };
const STONE: Material = { inks: [K, B, W, W], blend: 0.5 };
const IRON: Material = { inks: [K, B, BB], blend: 0.4 };
const LINEN: Material = { inks: [B, W, BW], blend: 0.4 };
const FIRE: Material = { inks: [R, BR, Y, BY, BW], blend: 0.8, glows: true };
const still = (aspect: number, build: (c: Clay) => void): Figure => ({ aspect, frames: 1, fps: 0, build });

const hearthAt = (lit: boolean): Figure => ({
  aspect: 2, frames: lit ? 8 : 1, fps: 9,
  build(c, p) {
    const a = p * Math.PI * 2;
    // Back stones, fire, then the front stones across its foot.
    for (const [x, y, r] of [[-40, 66, 17], [-14, 60, 16], [14, 60, 17], [41, 66, 16]] as const) c.ball(x, y, r, r * 0.75, STONE);
    c.limb(-34, 80, 30, 62, 6, 6, OAK).limb(34, 80, -28, 64, 6, 6, OAK);
    for (let i = -2; lit && i <= 2; i++) {
      const lean = Math.sin(a + i * 1.9) * 7;
      const tall = 52 - Math.abs(i) * 13 + Math.sin(a * 2 + i * 2.4) * 6;
      c.limb(i * 10, 72, i * 8 + lean, 72 - tall, 11 - Math.abs(i) * 1.6, 1.4, FIRE, { lift: 0.1 - Math.abs(i) * 0.13, fused: true });
    }
    for (const [x, y, r] of [[-62, 80, 18], [62, 80, 18], [-33, 88, 18], [0, 91, 17], [33, 88, 18]] as const) c.ball(x, y, r, r * 0.68, STONE);
  },
});
const hearth = hearthAt(true);
/** The sister's, and she has gone to the grove. */
const coldHearth = hearthAt(false);

const barrel = still(0.8, (c) => {
  c.drape([[8, -28, 28], [28, -34, 34], [55, -37, 37], [80, -34, 34], [98, -28, 28]], OAK, { folds: 7, foldDepth: 0.16 });
  c.ball(0, 9, 28, 7, OAK, { lift: 0.2 });
  c.ball(0, 9.5, 22, 4.4, { inks: [K, K, Y], blend: 0.8 }, { fused: true });
  for (const [y, w] of [[25, 34], [80, 34.5]] as const) c.drape([[y, -w, w], [y + 6.5, -w - 0.5, w + 0.5]], IRON, { lift: 0.1 });
  c.ball(0, 62, 4, 4, IRON);
});

const trestle = still(24 / 11, (c) => {
  for (const x of [-76, 70]) c.limb(x, 40, x - 14, 98, 6, 5, OAK).limb(x, 40, x + 14, 98, 6, 5, OAK);
  c.limb(-72, 72, 68, 72, 4, 4, OAK, { lift: -0.1 });
  c.drape([[30, -100, 100], [38, -106, 106], [50, -106, 106]], OAK, { folds: 2, lift: 0.08 });
  c.limb(-104, 37, 104, 37, 2, 2, { inks: [Y, BY], blend: 0.6 }, { fused: true });
  // A jug, a loaf and somebody's cup.
  c.ball(-46, 18, 13, 15, STONE).limb(-46, 6, -46, 2, 7, 8, STONE, { fused: true });
  c.ball(8, 24, 22, 9, OAK, { lift: 0.25 });
  c.drape([[10, 46, 62], [31, 47, 61]], IRON, { lift: 0.2 });
});

const bed = still(2, (c) => {
  for (const x of [-90, 88]) c.limb(x, 14, x, 97, 5, 5, OAK);
  c.drape([[24, -90, -84], [60, -90, -84]], OAK);
  c.drape([[56, -88, 88], [84, -88, 88]], OAK, { folds: 1 });
  c.limb(-78, 48, 82, 50, 13, 13, LINEN);
  c.drape([[36, -32, 86], [48, -36, 88], [76, -38, 88]], { inks: [K, R, BR], blend: 0.6 }, { folds: 7, foldDepth: 0.2 });
  c.drape([[35, -37, 86], [43, -39, 88]], LINEN, { folds: 5 });
  c.ball(-62, 35, 20, 11, LINEN, { lift: 0.15, tilt: -0.1 });
});

const well = still(20 / 16, (c) => {
  for (const x of [-42, 42]) c.limb(x, 26, x, 74, 3.6, 3.6, OAK);
  c.limb(-44, 40, 44, 40, 3.4, 3.4, OAK);
  c.ball(0, 40, 12, 6, OAK, { folds: 5 });
  c.limb(0, 44, 0, 58, 0.8, 0.8, LINEN).drape([[56, -7, 7], [68, -5.5, 5.5]], OAK);
  c.drape([[66, -50, 50], [98, -47, 47]], STONE);
  c.ball(0, 66, 50, 8, STONE, { lift: 0.12 });
  c.ball(0, 67, 41, 5, { inks: [K, K] }, { fused: true });
  for (let r = 0; r < 3; r++) {
    const y = 76 + r * 8;
    c.cut(-49, y, 49, y);
    for (let k = -3; k < 4; k++) c.cut(k * 15 + (r % 2 ? 7 : 0), y, k * 15 + (r % 2 ? 7 : 0), y + 8);
  }
  c.plate([[-60, 29], [-34, 4], [34, 4], [60, 29]], OAK, 0.5, { folds: 1, foldDepth: 0.3 });
  c.limb(-35, 4, 35, 4, 3, 3, OAK, { lift: 0.3 });
  for (const y of [12, 20]) c.cut(-52, y, 52, y);
});

const sign = still(15 / 13, (c) => {
  c.limb(-50, 8, 44, 8, 3.4, 3.4, IRON).limb(-50, 34, -22, 8, 2.4, 2.4, IRON);
  c.limb(-14, 8, -14, 26, 1.2, 1.2, IRON).limb(30, 8, 30, 26, 1.2, 1.2, IRON);
  c.drape([[25, -28, 44], [90, -28, 44]], OAK, { folds: 3, lift: 0.12 });
  // The lantern the inn is called for.
  c.ball(8, 58, 13, 17, { inks: [Y, BY, BW], blend: 0.8, glows: true }, { lift: 0.1 });
  c.limb(-4, 41, 20, 41, 2.6, 2.6, IRON).limb(-4, 76, 20, 76, 2.6, 2.6, IRON);
  c.cut(8, 42, 8, 75);
});

const woodpile = still(2, (c) => {
  for (const x of [-86, 86]) c.limb(x, 12, x, 98, 5, 5, OAK);
  const end: Material = { inks: [Y, Y, BY], blend: 0.8 };
  for (let row = 0; row < 3; row++) {
    for (let i = 0; i < 6 - row; i++) {
      const x = -66 + i * 27 + row * 13;
      const y = 85 - row * 24;
      c.ball(x, y, 14.5, 13.5, OAK);
      c.ball(x, y, 11, 10, end, { fused: true });
      c.ball(x + 1, y, 5, 4.6, OAK, { fused: true, lift: 0.2 });
    }
  }
});

const rack = still(18 / 16, (c) => {
  for (const x of [-46, 46]) c.limb(x, 6, x, 98, 3, 3.4, OAK);
  c.limb(-52, 12, 52, 12, 2.8, 2.8, OAK);
  const herb: Material = { inks: [K, G, BG], blend: 0.8 };
  for (const [x, l, m] of [[-30, 34, herb], [-10, 42, { inks: [K, M, M], blend: 0.8 }], [11, 36, herb], [31, 44, herb]] as const) {
    c.limb(x, 14, x, 22, 1, 1, LINEN);
    c.limb(x, 24, x, 14 + l, 3, 7, m, { ragged: 3 });
    c.limb(x - 3, 24, x + 3, 24, 1.6, 1.6, { inks: [R, R] });
  }
});

const LEY: Material = { inks: [B, C, BC, BW], blend: 0.8, glows: true };
/** A stone bowl on a stem, with the ley burning in it. */
const waystone: Figure = {
  aspect: 0.8, frames: 8, fps: 8,
  build(c, p) {
    const a = p * Math.PI * 2;
    for (let i = -2; i <= 2; i++) {
      const tall = 40 - Math.abs(i) * 11 + Math.sin(a * 2 + i * 2.2) * 5;
      c.limb(i * 9, 42, i * 7 + Math.sin(a + i * 1.7) * 5, 42 - tall, 10 - Math.abs(i) * 1.6, 1.2, LEY, { lift: 0.1 - Math.abs(i) * 0.12, fused: true });
    }
    c.drape([[40, -36, 36], [46, -37, 37], [56, -28, 28], [63, -13, 13]], STONE, { folds: 2, foldDepth: 0.12 });
    c.drape([[62, -9, 9], [72, -7, 7], [84, -10, 10]], STONE);
    c.drape([[84, -22, 22], [91, -25, 25]], STONE).drape([[91, -31, 31], [99, -34, 34]], STONE);
    c.cut(-32, 48, 32, 48);
    c.limb(0, 52, 0, 58, 1.6, 1.6, LEY, { fused: true });
  },
};

const BRASS: Material = { inks: [K, Y, BY, BW], blend: 0.7 };
const lantern = still(0.62, (c) => {
  c.limb(-13, 14, 0, 3, 2, 2, IRON).limb(0, 3, 13, 14, 2, 2, IRON);
  c.plate([[-21, 32], [-9, 16], [9, 16], [21, 32]], IRON, 0.7);
  c.drape([[32, -18, 18], [60, -21, 21], [84, -18, 18]], { inks: [Y, BY, BY, BW], blend: 0.8, glows: true });
  c.ball(0, 62, 7, 15, { inks: [BW, BW], glows: true }, { fused: true });
  for (const x of [-20, -7, 7, 20]) c.limb(x * 0.86, 32, x, 84, 1.7, 1.7, IRON, { fused: Math.abs(x) < 10 });
  c.drape([[84, -23, 23], [95, -26, 26]], IRON);
});
/** A post with a lamp on it, taller than he is. */
const lampPost = (lit: boolean): Figure => ({
  aspect: 0.46, frames: lit ? 8 : 1, fps: 8,
  build(c, p) {
    const a = p * Math.PI * 2;
    c.drape([[88, -7, 7], [94, -13, 13], [99, -15, 15]], IRON);
    c.limb(0, 40, 0, 92, 2.6, 3.4, IRON);
    c.ball(0, 62, 5, 3, IRON).ball(0, 42, 6.4, 3, IRON);
    // The arms that hold the glass, the glass, and a hat on top of it.
    c.drape([[13, -11, 11], [38, -7.6, 7.6]], lit ? { inks: [Y, BY, BY, BW], blend: 0.8, glows: true } : { inks: [K, K, B], blend: 0.5 });
    if (lit) c.limb(Math.sin(a) * 0.8, 33, Math.sin(a + 1) * 1.6, 17 + Math.sin(a * 2) * 1.6, 4.4, 1.2, { inks: [BW, BW], glows: true }, { fused: true });
    for (const d of [-1, 0, 1]) c.limb(d * 11, 13, d * 7.6, 39, 1.5, 1.5, IRON, { fused: d === 0 });
    c.plate([[-14, 13], [-5, 4], [5, 4], [14, 13]], IRON, 0.7);
    c.limb(0, 5, 0, -1, 2.2, 1, IRON);
  },
});
/** Glass and gold, with a flame in it that nobody has to feed. */
const undying: Figure = {
  aspect: 0.9, frames: 8, fps: 8,
  build(c, p) {
    const a = p * Math.PI * 2;
    for (const d of [-1, 1]) c.limb(d * 17, 34, d * 25, 15, 2.6, 2.2, BRASS).limb(d * 25, 15, 0, 4, 2.2, 2.2, BRASS, { fused: true });
    c.ball(0, 5, 5, 4, BRASS);
    c.ball(0, 50, 25, 25, { inks: [R, Y, BY, BW], blend: 0.9, glows: true });
    c.limb(Math.sin(a) * 2, 60, Math.sin(a + 1.2) * 4, 32 + Math.sin(a * 2) * 3, 9, 1.4, { inks: [BW, BW], glows: true }, { fused: true });
    c.drape([[24, -13, 13], [31, -17, 17]], BRASS);
    c.drape([[70, -17, 17], [78, -12, 12], [90, -20, 20], [98, -27, 27]], BRASS, { folds: 3, foldDepth: 0.14 });
    c.ball(0, 74, 14, 4, BRASS, { lift: 0.2 });
  },
};
const bell = still(0.8, (c) => {
  c.limb(0, 4, 0, 28, 7, 6, OAK);
  c.ball(0, 88, 7, 8, IRON);
  c.drape([[26, -11, 11], [36, -18, 18], [60, -23, 23], [76, -31, 31], [86, -37, 37]], BRASS, { folds: 1.4, foldDepth: 0.14 });
  c.cut(-26, 70, 26, 70);
});
const horn = still(1.3, (c) => {
  const BONE: Material = { inks: [K, Y, W, BW], blend: 0.6 };
  const at = (q: number) => [-56 + q * 108, 78 - Math.sin(q * 1.9) * 14 - q * q * 44] as const;
  for (let i = 0; i < 7; i++) {
    const [ax, ay] = at(i / 7);
    const [bx, by] = at((i + 1) / 7);
    c.limb(ax, ay, bx, by, 4 + i * 2.1, 6 + i * 2.1, BONE, { fused: i > 0 });
  }
  for (const q of [0.25, 0.62]) {
    const [x, y] = at(q);
    c.limb(x - 2, y - 9 - q * 7, x + 5, y + 9 + q * 7, 3, 3, BRASS);
  }
  c.ball(54, 24, 8, 17, { inks: [K, K, Y], blend: 0.8 }, { fused: true, tilt: 0.3 });
});

const egg = still(0.78, (c) => {
  const shell: Material = { inks: [R, Y, BY, BW], blend: 0.8 };
  c.ball(0, 56, 34, 40, shell).ball(0, 42, 24, 34, shell, { fused: true });
  // Scales on it, in rows, the way the parent has them.
  for (let r = 0; r < 5; r++) {
    for (let k = -2; k <= 2; k++) {
      const x = (k + (r & 1) * 0.5) * 13;
      const y = 28 + r * 14;
      if (Math.hypot(x / 30, (y - 54) / 40) < 0.86) c.cut(x - 5, y, x, y + 5, R).cut(x, y + 5, x + 5, y, R);
    }
  }
});
const ring = still(1, (c) => {
  for (let i = 0; i < 18; i++) {
    const a = (i / 18) * Math.PI * 2;
    const b = ((i + 1) / 18) * Math.PI * 2;
    c.limb(Math.cos(a) * 30, 58 + Math.sin(a) * 32, Math.cos(b) * 30, 58 + Math.sin(b) * 32, 6.4, 6.4, BRASS, { fused: true });
  }
  c.ball(0, 22, 11, 9, { inks: [R, BR, BW], blend: 0.8 }, { lift: 0.3 });
});
/** Leather, full, and tied at the neck, with a few that would not go in. */
const HIDE: Material = { inks: [K, R, Y, Y], blend: 0.7 };
const purse = still(1.05, (c) => {
  c.ball(0, 66, 34, 28, HIDE).ball(-10, 72, 26, 22, HIDE, { fused: true }).ball(12, 73, 25, 21, HIDE, { fused: true });
  c.drape([[22, -17, 17], [34, -7, 7], [42, -14, 14]], HIDE);
  c.limb(-9, 35, 9, 35, 3, 3, BRASS, { lift: 0.3 });
  for (const [x, y] of [[-34, 90], [30, 91], [42, 86]] as const) c.ball(x, y, 9, 6, BRASS, { lift: 0.3 });
});
const coal: Figure = {
  aspect: 1, frames: 8, fps: 8,
  build(c, p) {
    const a = p * Math.PI * 2;
    const hot: Material = { inks: [R, BR, BY, BW], blend: 0.8, glows: true };
    for (let i = -2; i <= 2; i++) {
      const tall = 46 - Math.abs(i) * 10 + Math.sin(a * 2 + i * 2.2) * 6;
      c.limb(i * 10, 62, i * 8 + Math.sin(a + i * 1.7) * 5, 62 - tall, 11 - Math.abs(i) * 1.6, 1.2, hot, { lift: 0.06 - Math.abs(i) * 0.1, fused: true });
    }
    const lump: Material = { inks: [K, K, R, BR], blend: 0.8 };
    c.ball(-16, 76, 21, 17, lump).ball(17, 78, 22, 16, lump).ball(0, 82, 22, 15, lump);
    for (const [x0, y0, x1, y1] of [[-26, 76, -8, 82], [-8, 82, 6, 74], [6, 74, 26, 82]] as const) c.limb(x0, y0, x1, y1, 1.8, 1.8, hot, { fused: true });
  },
};

const rope = still(0.04, (c) => {
  const hemp: Material = sixteenBit() ? { inks: [TIMBER0 + 1, TIMBER0 + 2, TIMBER0 + 4, TIMBER0 + 5], blend: 0.7 } : { inks: [K, Y, Y, BY], blend: 0.7 };
  c.limb(0, 0, 0, 97, 0.36, 0.36, hemp);
  for (let y = 4; y < 97; y += 7) c.ball(0, y, 0.85, 0.8, hemp);
});

/** On the boil, over what is left of a fire. */
const cauldron: Figure = {
  aspect: 1.16, frames: 8, fps: 6,
  build(c, p) {
    const a = p * Math.PI * 2;
    for (let i = -2; i <= 2; i++) c.limb(i * 11, 96, i * 12 + Math.sin(a + i * 2) * 4, 80 - Math.abs(Math.sin(a * 2 + i)) * 7, 7, 1.4, FIRE, { fused: true });
    for (const d of [-1, 1]) c.limb(d * 28, 78, d * 34, 97, 4, 3, IRON);
    c.ball(0, 58, 42, 32, IRON);
    c.ball(-9, 52, 21, 17, IRON, { lift: 0.1, fused: true });
    c.ball(0, 32, 45, 9, IRON, { lift: 0.22 });
    c.ball(0, 31, 38, 6.4, { inks: [G, G, BG, BW], blend: 0.8, glows: true });
    for (let i = 0; i < 5; i++) {
      const up = (p + i / 5) % 1;
      c.ball(-26 + ((i * 23) % 53), 29 - up * 16, 5.4 * (1 - up * 0.5), 5 * (1 - up * 0.5), { inks: [G, BG, BG, BW], blend: 0.6, glows: true });
    }
    for (const d of [-1, 1]) c.ball(d * 46, 41, 5, 5, IRON);
  },
};

const toadstools = still(1.5, (c) => {
  const cap: Material = { inks: [K, R, BR, BM], blend: 0.6 };
  const stalk: Material = { inks: [B, W, BW], blend: 0.6 };
  for (const [x, foot, tall, r] of [[-44, 96, 42, 19], [38, 95, 58, 24], [-6, 98, 86, 34]] as const) {
    c.limb(x, foot, x + 2, foot - tall * 0.7, r * 0.24, r * 0.18, stalk);
    c.drape([[foot - tall, -r * 0.16 + x, r * 0.16 + x], [foot - tall * 0.86, -r * 0.7 + x, r * 0.7 + x], [foot - tall * 0.62, -r + x, r + x]], cap);
    c.ball(x, foot - tall * 0.62, r, r * 0.24, stalk, { lift: -0.3, fused: true });
    for (const [dx, dy] of [[-0.34, 0.74], [0.3, 0.8], [0.02, 0.9], [0.55, 0.7]]) c.ball(x + dx * r, foot - tall * dy, r * 0.13, r * 0.1, stalk, { fused: true });
  }
});

/** A clump of bellflowers: a few big ones, or at this size there is nothing to see. */
const bellsOf = (...inks: number[]): Figure => ({
  aspect: 1.2, frames: 1, fps: 0, outline: false,
  build(c) {
    const leaf: Material = { inks: [K, G, G, BG], blend: 0.8 };
    const bell: Material = { inks, blend: 0.8 };
    for (const [x, lean, top] of [[-22, -26, 60], [-6, -8, 50], [12, 16, 54], [26, 30, 64]] as const) c.limb(x * 0.5, 98, x + lean * 0.5, top, 5, 1.6, leaf, { fused: true });
    for (const [x, y, r] of [[-34, 40, 12], [-12, 18, 14], [13, 30, 13], [36, 44, 12], [2, 54, 10]] as const) {
      c.limb(x * 0.3, 92, x, y - r * 0.6, 1.6, 1.6, leaf, { fused: true });
      c.drape([[y - r, -r * 0.45 + x, r * 0.45 + x], [y, -r * 0.85 + x, r * 0.85 + x], [y + r, -r * 1.1 + x, r * 1.1 + x]], bell, { lift: 0.1 });
    }
  },
});

const crystalOf = (inks: readonly number[], awake: boolean): Figure => ({
  aspect: 0.8, frames: awake ? 8 : 1, fps: 5,
  build(c, p) {
    const m: Material = { inks, blend: awake ? 0.9 : 0.5, glows: awake };
    const beat = awake ? Math.sin(p * Math.PI * 2) * 0.12 : 0;
    for (const [x, lean, top, w] of [[-24, -9, 52, 8], [25, 10, 44, 9], [-12, -4, 28, 9], [13, 5, 22, 10], [0, 0, 3, 13]] as const) {
      c.plate([[x - w, 88], [x + lean - w * 0.86, top + 16], [x + lean, top], [x, 92]], m, 0.95 + beat);
      c.plate([[x + w, 88], [x + lean + w * 0.86, top + 16], [x + lean, top], [x, 92]], m, 0.5 + beat, { fused: true });
    }
    for (const [x, y, r] of [[-26, 92, 13], [2, 95, 17], [27, 92, 12]] as const) c.ball(x, y, r, r * 0.45, STONE);
  },
});

const ribs = still(1.9, (c) => {
  const bone: Material = { inks: [B, W, BW], blend: 0.4 };
  c.limb(-88, 90, 86, 84, 5, 4, bone);
  for (let i = 0; i < 6; i++) {
    const x = -70 + i * 28;
    const tall = 74 - Math.abs(i - 2.2) * 13;
    c.limb(x, 90, x - 7, 90 - tall * 0.62, 4, 3.6, bone).limb(x - 7, 90 - tall * 0.62, x + 12, 90 - tall, 3.6, 1.2, bone, { fused: true });
  }
});

const skull = still(1.3, (c) => {
  const bone: Material = { inks: [B, W, W, BW], blend: 0.4 };
  for (const d of [-1, 1]) c.limb(d * 26, 40, d * 52, 34, 8, 6, bone).limb(d * 52, 34, d * 60, 8, 6, 1.4, bone, { fused: true });
  c.ball(0, 44, 34, 30, bone);
  c.drape([[56, -22, 22], [80, -16, 16], [96, -12, 12]], bone, { fused: true });
  for (const d of [-1, 1]) c.ball(d * 14, 48, 8, 9, { inks: [K] });
  c.ball(-4, 76, 3, 5, { inks: [K] }).ball(4, 76, 3, 5, { inks: [K] });
  for (const x of [-8, 0, 8]) c.cut(x, 88, x, 96);
});

const ragPost: Figure = {
  aspect: 0.7, frames: 8, fps: 5,
  build(c, p) {
    const a = p * Math.PI * 2;
    c.limb(-12, 97, -9, 5, 2.4, 2, OAK);
    c.plate([[-8, 9], [10 + Math.sin(a) * 2, 12], [30, 9 + Math.sin(a + 1) * 4], [25, 21 + Math.sin(a + 1) * 4], [32, 32 + Math.sin(a + 1.6) * 4], [8, 32 + Math.sin(a) * 2], [-8, 31]], { inks: [K, R, BR], blend: 0.6 }, 0.6, { folds: 2, foldDepth: 0.2 });
    c.ball(-9, 5, 4.4, 4.4, { inks: [B, W, BW], blend: 0.4 });
    for (const x of [-20, 1]) c.ball(x, 96, 11, 5, STONE);
  },
};

/** A bent trunk in rings, and a dozen leaves going up and over from the top of it. */
const palm: Figure = {
  aspect: 0.92, frames: 1, fps: 0, outline: false,
  build(c) {
    const bark: Material = { inks: [K, Y, Y, BY], blend: 0.8 };
    const leaf: Material = { inks: [K, G, G, BG], blend: 0.8 };
    const under: Material = { inks: [K, K, G], blend: 0.8 };
    const [tx, ty] = [9, 27];
    const frond = (far: number, rise: number, drop: number, m: Material) => {
      let [x, y] = [tx, ty];
      for (let i = 1; i <= 7; i++) {
        const u = i / 7;
        const nx = tx + far * Math.sin(u * 1.5);
        const ny = ty - rise * Math.sin(u * Math.PI * 0.8) + drop * u ** 2.4;
        c.limb(x, y, nx, ny, 4.4 - Math.abs(u - 0.35) * 4.6, 4.2 - Math.abs(u - 0.35) * 5.2, m, { ragged: 1.6, fused: true });
        [x, y] = [nx, ny];
      }
    };
    for (const [far, rise, drop] of [[-26, 14, 36], [24, 15, 38], [-12, 20, 16], [13, 21, 14]]) frond(far, rise, drop, under);
    let [x, y] = [-8, 98];
    for (let i = 1; i <= 9; i++) {
      const u = i / 9;
      const nx = -8 + 17 * u ** 1.7;
      const ny = 98 - 71 * u;
      c.limb(x, y, nx, ny, 4.4 - u * 1.7, 3.6 - u * 1.4, bark, { fused: i > 1 });
      [x, y] = [nx, ny];
    }
    for (const [dx, dy] of [[-4, 3], [3, 4], [0, 6]]) c.ball(tx + dx, ty + dy, 3, 3, { inks: [R, BR, Y], blend: 0.8 });
    for (const [far, rise, drop] of [[-39, 11, 26], [37, 12, 24], [-31, 19, 6], [30, 20, 5], [-4, 23, -2]]) frond(far, rise, drop, leaf);
  },
};

/** Round, and the same all the way round, with the door of it tied shut against the sand. */
const tent = still(1.24, (c) => {
  const cloth: Material[] = [{ inks: [B, BB, C, BW], blend: 0.8 }, { inks: [R, Y, BY, BW], blend: 0.8 }];
  const GORES = 9;
  const edge = (i: number, w: number) => Math.sin((i / GORES - 0.5) * Math.PI) * w;
  for (let i = 0; i < GORES; i++) {
    const m = cloth[i & 1];
    const light = 0.86 - (i / GORES) * 0.5;
    c.plate([[edge(i, 3), 14], [edge(i + 1, 3), 14], [edge(i + 1, 50), 60], [edge(i, 50), 60]], m, light, { fused: true });
    c.plate([[edge(i, 50), 60], [edge(i + 1, 50), 60], [edge(i + 1, 56), 98], [edge(i, 56), 98]], m, light - 0.14, { fused: true });
  }
  // The edge of the roof, hanging over the wall.
  for (let i = 0; i < GORES; i++) c.ball((edge(i, 52) + edge(i + 1, 52)) / 2, 61, (edge(i + 1, 52) - edge(i, 52)) / 2 + 0.4, 4.4, cloth[i & 1], { lift: 0.12, fused: true });
  c.cut(0, 68, 0, 98).cut(-1.4, 68, -1.4, 98);
  c.limb(0, 16, 0, 1, 1.4, 1, OAK);
  c.plate([[1, 2], [17, 5], [1, 10]], cloth[1], 0.8);
});

/** Two wheels, a striped cloth, a lamp, and a shelf of things that shine by themselves. */
const handcart: Figure = {
  aspect: 1.42, frames: 8, fps: 5,
  build(c, p) {
    const a = p * Math.PI * 2;
    const shine = (...inks: number[]): Material => ({ inks, blend: 0.8, glows: true });
    // Posts, and the back of it in the dark under the cloth.
    c.plate([[-48, 24], [48, 24], [48, 66], [-48, 66]], { inks: [K, K, R], blend: 0.8 }, 0.45);
    for (const x of [-49, 49]) c.limb(x, 20, x, 72, 2.2, 2.2, OAK);
    c.limb(-48, 45, 48, 45, 1.7, 1.7, OAK, { lift: 0.1 });
    // On the shelf, and on the boards under it.
    const jar = (x: number, y: number, r: number, inks: number[], beat = 0) => {
      c.ball(x, y - r, r, r * 1.12, shine(...inks), { lift: 0.08 + Math.sin(a + beat) * 0.1 }).limb(x, y - r * 2.2, x, y - r * 2, r * 0.45, r * 0.45, OAK);
    };
    jar(-37, 43.6, 5, [B, BB, BC, BW]);
    jar(-23, 43.6, 4, [M, BM, BM, BW], 2);
    jar(24, 43.6, 4.4, [G, BG, BG, BW], 4);
    jar(38, 43.6, 5, [R, BR, BY, BW], 1);
    c.limb(-9, 43.6, -9, 31, 1.4, 1.4, BRASS).limb(9, 43.6, 9, 31, 1.4, 1.4, BRASS).limb(-10, 31, 10, 31, 1.8, 1.8, BRASS);
    c.ball(0, 37.5, 4, 5, BRASS, { lift: 0.3 });
    jar(-34, 65, 6.4, [R, Y, BY, BW], 3);
    jar(-16, 65, 5, [B, C, BC, BW], 5);
    c.ball(4, 58, 9, 7.4, HIDE).limb(-2, 50, 9, 50, 1.6, 1.6, BRASS, { lift: 0.2 });
    jar(23, 65, 5, [M, BM, BM, BW]);
    c.limb(34, 65, 42, 50, 1.6, 1.6, OAK, { lift: 0.3 }).ball(42, 50, 2.8, 2.8, shine(C, BC, BW));
    // The bed of it, the shafts it is pulled by, and the wheels.
    c.plate([[-56, 65], [56, 65], [52, 79], [-52, 79]], OAK, 0.62, { lift: 0.1 });
    for (const x of [-30, -4, 24]) c.cut(x, 66, x * 0.97, 78);
    c.limb(52, 70, 70, 92, 2.4, 1.8, OAK);
    for (const x of [-34, 34]) {
      c.ball(x, 83, 15, 15, OAK).ball(x, 83, 11, 11, { inks: [K, K, B], blend: 0.4 }, { fused: true });
      for (let k = 0; k < 4; k++) c.limb(x - Math.cos(k * 0.785) * 11, 83 - Math.sin(k * 0.785) * 11, x + Math.cos(k * 0.785) * 11, 83 + Math.sin(k * 0.785) * 11, 1.2, 1.2, OAK, { lift: 0.2, fused: true });
      c.ball(x, 83, 3, 3, IRON, { lift: 0.3 });
    }
    // The cloth, in stripes, with its edge hanging over.
    const GORES = 8;
    const stripe: Material[] = [{ inks: [M, BM, BM, BW], blend: 0.8 }, { inks: [R, Y, BY, BW], blend: 0.8 }];
    for (let i = 0; i < GORES; i++) {
      const x0 = -1 + (i / GORES) * 2;
      const x1 = -1 + ((i + 1) / GORES) * 2;
      c.plate([[x0 * 44, 4], [x1 * 44, 4], [x1 * 57, 22], [x0 * 57, 22]], stripe[i & 1], 0.84 - (i / GORES) * 0.3, { fused: true });
      c.ball(((x0 + x1) / 2) * 57, 23, 57 / GORES, 4.6, stripe[i & 1], { lift: 0.08, fused: true });
    }
    c.limb(-54, 26, -54, 33, 0.9, 0.9, IRON).ball(-54, 38, 4.4, 5.6, shine(Y, BY, BW), { lift: 0.1 + Math.sin(a * 2) * 0.1 });
  },
};

const glass = still(0.9, (c) => {
  const m: Material = { inks: [K, K, B, M, BM], blend: 0.9 };
  for (const [x, lean, top, w] of [[-26, -13, 46, 8], [24, 14, 34, 9], [-9, -9, 20, 9], [8, 5, 4, 11]] as const) {
    c.plate([[x - w, 98], [x + lean - w * 0.4, top + 20], [x + lean, top], [x + 1, 98]], m, 0.88);
    c.plate([[x + w, 98], [x + lean + w * 0.4, top + 24], [x + lean, top], [x + 1, 98]], m, 0.26, { fused: true });
  }
});

/** The sun's own face, with the light still coming off it. */
const mask = still(1, (c) => {
  const gold: Material = { inks: [R, Y, BY, BW], blend: 0.9 };
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    const far = i & 1 ? 40 : 48;
    c.plate([[Math.sin(a - 0.17) * 27, 50 - Math.cos(a - 0.17) * 27], [Math.sin(a) * far, 50 - Math.cos(a) * far], [Math.sin(a + 0.17) * 27, 50 - Math.cos(a + 0.17) * 27]], gold, 0.62 - Math.sin(a) * 0.2 + Math.cos(a) * 0.16);
  }
  c.ball(0, 50, 30, 31, gold);
  for (const d of [-1, 1]) c.ball(d * 11, 44, 6.4, 4, { inks: [K] });
  c.ball(0, 53, 3.4, 8, gold, { lift: 0.16 });
  c.ball(0, 67, 9, 2.6, { inks: [K] });
});

const SILVER: Material = { inks: [B, BB, W, BW], blend: 0.8 };
const thread = still(1.1, (c) => {
  c.ball(0, 56, 40, 38, SILVER, { folds: 7, foldDepth: 0.3 });
  for (let i = -3; i <= 3; i++) c.cut(-32 + Math.abs(i) * 4, 56 + i * 11 - 5, 32 - Math.abs(i) * 4, 56 + i * 11 + 5, B);
  c.limb(30, 80, 50, 94, 1.6, 1.4, SILVER).limb(50, 94, 30, 97, 1.4, 1.2, SILVER, { fused: true });
  c.spot(-14, 36, 4, BW);
});
const star: Figure = {
  aspect: 1, frames: 8, fps: 7,
  build(c, p) {
    const m: Material = { inks: [M, BM, BC, BW], blend: 1, glows: true };
    const a0 = Math.sin(p * Math.PI * 2) * 0.1;
    const pts: [number, number][] = [];
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2 + a0;
      const r = i % 4 === 0 ? 46 : i % 2 === 0 ? 30 : 15;
      pts.push([Math.sin(a) * r, 50 - Math.cos(a) * r]);
    }
    c.plate(pts, m, 0.6);
    c.ball(0, 50, 13, 13, { inks: [BC, BW], blend: 1, glows: true }, { fused: true });
  },
};

const THINGS = new Map<Sprite, Figure>([
  [CAULDRON, cauldron], [TOADSTOOLS, toadstools], [RIBS, ribs], [BIG_SKULL, skull], [RAG_POST, ragPost],
  [PALM, palm], [TENT, tent], [GLASS, glass], [HANDCART, handcart], [ITEM_MASK, mask],
  [BELLS_BLUE, bellsOf(B, BB, BB, BC, BW)], [BELLS_ROSE, bellsOf(M, M, BM, BM, BW)], [BELLS_GOLD, bellsOf(R, Y, BY, BY, BW)],
  [CRYSTAL_ASLEEP, crystalOf([K, B, BB, W], false)],
  [CRYSTAL_ROSE, crystalOf([M, M, BM, BM, BW], true)],
  [CRYSTAL_GOLD, crystalOf([R, BR, Y, BY, BW], true)],
  [CRYSTAL_BLUE, crystalOf([B, BB, C, BC, BW], true)],
  [ITEM_THREAD, thread], [ITEM_STAR, star],
  [ROPE, rope],
  [WAYSTONE, waystone], [ITEM_LANTERN, lantern], [LAMP_LIT, lampPost(true)], [LAMP_DARK, lampPost(false)], [ITEM_LAMP, undying], [ITEM_BELL, bell], [ITEM_HORN, horn], [ITEM_EGG, egg], [ITEM_COAL, coal], [ITEM_RING, ring], [ITEM_PURSE, purse],
  [HEARTH, hearth], [WOODPILE, woodpile], [HERB_RACK, rack],
  [BARREL, barrel], [TRESTLE, trestle], [BED, bed], [VILLAGE_WELL, well], [INN_SIGN, sign],
]);

export function thingFor(spr: Sprite, burning = true): Figure | undefined {
  if (spr === HEARTH && !burning) return coldHearth;
  return THINGS.get(spr);
}
