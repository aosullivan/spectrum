// What stands in the haunted desert, and when it is that the sky comes down.
//
// Only what is where. Where the desert is and how far it goes is in lands.ts,
// the shape of the sand in terrain.ts, the bones are drawn by bones.ts and the
// fire by darkfire.ts.

import { BONES_POS, MOUTH_POS, OASIS_POS, POOL_POS, TEMPLE_POS, desertness } from "@/lib/rpg/lands";
import { FLOWERS, REEDS } from "@/lib/rpg/flora";
import { BIG_SKULL, GLASS, PALM, RAG_POST, RIBS, TENT } from "@/lib/rpg/props";
import { hash, type Sprite } from "@/lib/rpg/screen";

/** One great curved thing standing up out of the sand: a rib, or a tooth. */
export interface Rib {
  x: number;
  y: number;
  /** The way it curls over, as a unit vector on the ground. */
  inX: number;
  inY: number;
  height: number;
  /** How far it swells out first, and how far in the tip of it comes. */
  out: number;
  over: number;
  girth: number;
  /** Black glass, and not bone. */
  dark?: boolean;
}

/** Where along one a place `u` of the way up it is: how far toward the middle, and how high. */
export function alongRib(r: Rib, u: number): { lean: number; up: number; thick: number } {
  return {
    lean: -r.out * Math.sin(Math.PI * Math.min(1, u * 1.3)) + r.over * u ** 2.3,
    up: r.height * Math.sin((u * Math.PI) / 2) ** 0.92,
    thick: r.girth * (1 - 0.82 * u ** 1.4),
  };
}

/** How far apart the two sides of it are, and how far it is from one rib to the next. */
const CHEST = 44;
const NEXT = 36;
/** What lay down here was a good deal bigger than a wyrm. You go in between its ribs. */
const CHESTED: readonly Rib[] = [-3, -2, -1, 0, 1, 2, 3].flatMap((i) =>
  [-1, 1].flatMap((side): Rib[] => {
    // Two have gone, and one is a stump.
    if ((i === 1 && side === 1) || (i === -3 && side === -1)) return [];
    const big = 1 - Math.abs(i + 0.4) * 0.09;
    const stump = i === 2 && side === -1;
    return [{
      x: BONES_POS.x + i * NEXT, y: BONES_POS.y + side * CHEST * big, inX: 0.1, inY: -side,
      height: stump ? 26 : 74 * big, out: 11 * big, over: stump ? -4 : 34 * big, girth: 5.6 * big,
    }];
  }),
);
/** And something under the sand has its mouth open. */
const TEETH: readonly Rib[] = Array.from({ length: 11 }, (_, i): Rib => {
  // A gap to the north, which is the way in.
  const a = ((i + 1) / 12) * Math.PI * 2;
  const tall = 52 + (hash(i, 77) % 34);
  const r = 128 + (hash(i, 31) % 10);
  return { x: MOUTH_POS.x + Math.sin(a) * r, y: MOUTH_POS.y + Math.cos(a) * r, inX: -Math.sin(a), inY: -Math.cos(a), height: tall, out: 8, over: 26 + (hash(i, 5) % 14), girth: 7.5, dark: true };
});
export const STANDING_BONES: readonly Rib[] = [...CHESTED, ...TEETH];

interface Set {
  x: number;
  y: number;
  sprite: Sprite;
  height: number;
  solid?: number;
}
const about = (o: { x: number; y: number }, all: ReadonlyArray<readonly [number, number, Sprite, number, number?]>): Set[] =>
  all.map(([dx, dy, sprite, height, solid]) => ({ x: o.x + dx, y: o.y + dy, sprite, height, solid }));

export const DESERT_THINGS: readonly Set[] = [
  // The oasis: palms round the water, and tents where there is shade from them.
  ...about(POOL_POS, [
    [-66, 22, PALM, 58], [-34, -52, PALM, 70, 3], [22, 50, PALM, 76, 3], [66, 26, PALM, 60, 3], [74, -26, PALM, 72, 3], [30, -56, PALM, 52, 3], [-62, -34, PALM, 46],
    [-46, -26, REEDS, 13], [46, 22, REEDS, 12], [38, -32, REEDS, 15], [-20, 38, REEDS, 11], [2, -42, REEDS, 13],
    [-72, -8, FLOWERS, 5], [56, 46, FLOWERS, 5], [-10, 54, FLOWERS, 4], [80, 4, FLOWERS, 5],
  ]),
  ...about(OASIS_POS, [[-62, 26, TENT, 42, 19], [-50, -44, TENT, 34, 15]]),
  // Whatever it was, it died facing the sun.
  ...about(BONES_POS, [[-158, 4, BIG_SKULL, 58, 24], [70, 74, RIBS, 17], [-60, -86, BIG_SKULL, 15], [116, -58, RIBS, 13]]),
  ...about(TEMPLE_POS, [[-150, 128, BIG_SKULL, 13], [122, 84, RIBS, 15], [-96, 196, GLASS, 22]]),
  ...about(MOUTH_POS, [
    [-96, -44, GLASS, 26], [84, -70, GLASS, 32], [-52, 92, GLASS, 18], [98, 38, GLASS, 22], [-22, -104, GLASS, 28], [-150, 120, GLASS, 30], [160, 96, GLASS, 24],
    [58, 88, RIBS, 14], [-88, 48, BIG_SKULL, 12],
  ]),
];

/** What lies about in the open, by the square: `h` is a roll of 0 to 999 for it. */
export function strewn(h: number, x: number, y: number): { sprite: Sprite; height: number } | null {
  // The nearer the mouth, the more often the sand has been struck, and turned to glass.
  const struck = 1 - Math.min(1, Math.hypot(x - MOUTH_POS.x, y - MOUTH_POS.y) / 620);
  if (h < 60 + struck * 330) return { sprite: GLASS, height: 9 + (h % 5) * 4 };
  if (h > 940) return { sprite: RIBS, height: 10 + (h % 4) * 3 };
  if (h > 900) return { sprite: BIG_SKULL, height: 8 + (h % 3) * 2 };
  return null;
}
/** What the ways are marked with, where there is no stone to be had. */
export const POST = RAG_POST;

// ----------------------------------------------------------------- the storms

/** Seconds from the start of one storm to the start of the next, and how much of that it blows for. */
const EVERY = 48;
const BLOWS = 0.62;

/** How hard the sky is coming down on a place, 0 to 1. Over the mouth it never lets up. */
export function fury(x: number, y: number, t: number): number {
  const deep = desertness(y);
  if (deep === 0) return 0;
  const q = ((t / EVERY + 0.72) % 1) / BLOWS;
  const storm = q < 1 ? Math.min(1, Math.min(q, 1 - q) * 7) : 0;
  const mouth = 1 - Math.min(1, Math.max(0, (Math.hypot(x - MOUTH_POS.x, y - MOUTH_POS.y) - 190) / 130));
  return deep * Math.max(storm, mouth * 0.7);
}
