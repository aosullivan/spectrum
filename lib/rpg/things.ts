// Things people have put down: hearths, barrels, beds, the well. Modelled in
// clay like the cast (sculpt.ts), because they stand next to it.

import { ITEM_BELL, ITEM_HORN, ITEM_LANTERN } from "@/lib/rpg/items";
import { BB, B, BC, BR, BW, BY, C, G, BG, K, M, R, W, Y } from "@/lib/rpg/palette";
import { WAYSTONE } from "@/lib/rpg/props";
import { HEARTH, HERB_RACK, WOODPILE } from "@/lib/rpg/hermitage";
import type { Sprite } from "@/lib/rpg/screen";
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

const THINGS = new Map<Sprite, Figure>([
  [WAYSTONE, waystone], [ITEM_LANTERN, lantern], [ITEM_BELL, bell], [ITEM_HORN, horn],
  [HEARTH, hearth], [WOODPILE, woodpile], [HERB_RACK, rack],
  [BARREL, barrel], [TRESTLE, trestle], [BED, bed], [VILLAGE_WELL, well], [INN_SIGN, sign],
]);

export function thingFor(spr: Sprite, burning = true): Figure | undefined {
  if (spr === HEARTH && !burning) return coldHearth;
  return THINGS.get(spr);
}
