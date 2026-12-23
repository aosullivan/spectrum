// The low sun: what the last hour of daylight does to everything standing up.
//
// The look is one idea. The sun is in the hills in front of or beside you, so
// a tree is not a pale thing on dark ground any more but a near-black shape
// with one edge alight, and depth is that edge going out. The ground and sky say the same thing in their region
// tables (LOW_SUN_* in palette.ts); this module is the part that is drawing.
//
// Two mechanisms, and neither repaints any art. The rim is derived from a
// sprite's own outline, once per sprite per side, in two of the fifteen
// colours; distance is an index map applied by the blitter after the block
// vote, exactly as scenery.ts does it for the clear day.
//
// At night the moon hangs on the same bearing and does the same work, so the
// only thing that changes here is the colour of the edge: gold to silver.

import type { Ramp } from "@/lib/rpg/dither";
import { lowMoon, sixteenBit } from "@/lib/rpg/look";
import { HEATH0, STONE0, TIMBER0, mixInk } from "@/lib/rpg/sixteen";
import {
  BC,
  BG,
  BW,
  BY,
  C,
  DIM0,
  G,
  K,
  PALETTE_N,
  RAMP_F0,
  RAMP_G0,
  RAMP_K0,
  RAMP_K_N,
  RAMP_S0,
  T,
  W,
  Y,
} from "@/lib/rpg/palette";
import type { Sprite } from "@/lib/rpg/screen";
import { LIGHT_AZIMUTH } from "@/lib/rpg/shadow";

function inkMap(change: Record<number, number>): Uint8Array {
  const map = new Uint8Array(PALETTE_N);
  for (let i = 0; i < PALETTE_N; i++) map[i] = change[i] ?? i;
  return map;
}

// --------------------------------------------------------------------- rim

/** Which edge of a thing the sun is on, as you see it. */
export type SunSide = "left" | "right";

type Rims = Record<SunSide, WeakMap<Sprite, Sprite>>;
const sunRims: Rims = { left: new WeakMap(), right: new WeakMap() };
const moonRims: Rims = { left: new WeakMap(), right: new WeakMap() };

/**
 * The sun's side of something at (x, y) seen from (ex, ey). The bearing is the
 * world's — the same one the disc hangs at and the shadows fall away from —
 * so walking round a tree moves the lit edge round it.
 */
export function sunSide(x: number, y: number, ex: number, ey: number): SunSide {
  const bearing = Math.atan2(x - ex, y - ey);
  return Math.sin(LIGHT_AZIMUTH - bearing) > 0 ? "right" : "left";
}

/**
 * A sprite as a silhouette with its sunward edge and its top alight. Work a
 * single pixel wide has no edge to light and stays dark, or every twig would
 * be all rim and a tree would come out as a gold scribble. Ley-light is left
 * alone: a waymark is its own lamp.
 */
export function rimLit(spr: Sprite, side: SunSide): Sprite {
  const moon = lowMoon();
  const rims = moon ? moonRims : sunRims;
  const hit = rims[side].get(spr);
  if (hit) return hit;
  const edge = moon ? W : BY;
  const { w, h } = spr;
  const open = (x: number, y: number) =>
    x < 0 || y < 0 || x >= w || y >= h || spr.data[y * w + x] === T;
  const data = new Uint8Array(spr.data);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const at = y * w + x;
      const colour = spr.data[at];
      if (colour === T || colour === C || colour === BC) continue;
      const left = open(x - 1, y);
      const right = open(x + 1, y);
      const sunward = side === "left" ? left : right;
      const lit = (sunward || open(x, y - 1)) && !(left && right);
      data[at] = lit ? edge : K;
    }
  }
  const out: Sprite = { ...spr, data };
  rims[side].set(spr, out);
  return out;
}

// ---------------------------------------------------------------- distance

/**
 * Trees and stones by distance: the edge goes out first, and past the middle
 * distance a wood is one dark mass. Keep the edges lit any further and forty
 * trees close into a strip of brown noise that hides whatever walks in front.
 */
const SCENERY_BANDS: ReadonlyArray<{ beyond: number; map: Uint8Array }> = [
  { beyond: 700, map: inkMap({ [BY]: RAMP_G0 + 1, [W]: RAMP_G0 + 1, [K]: RAMP_G0 + 1 }) },
  { beyond: 430, map: inkMap({ [BY]: RAMP_G0 + 2, [W]: RAMP_G0 + 2, [K]: RAMP_G0 }) },
  { beyond: 320, map: inkMap({ [BY]: RAMP_G0 + 3, [W]: RAMP_G0 + 3, [K]: RAMP_G0 }) },
  { beyond: 250, map: inkMap({ [BY]: RAMP_G0 + 4, [W]: RAMP_G0 + 4, [K]: RAMP_G0 }) },
];

export function silhouetteMap(z: number): Uint8Array | null {
  for (const band of SCENERY_BANDS) if (z > band.beyond) return band.map;
  return null;
}

/**
 * The same distances for the modelled scenery (woods.ts), which says dark,
 * grazed and struck rather than naming colours, for bark and for leaf. The
 * rim is a colour of its own because the blitter lays it on separately.
 */
const wood = (k: number, y: number, w: number, g: number, bg: number) =>
  inkMap({ [K]: k, [Y]: y, [W]: w, [G]: g, [BG]: bg });
const WOOD_BANDS: ReadonlyArray<{ beyond: number; rim: number; map: Uint8Array }> = [
  { beyond: 700, rim: RAMP_G0 + 1, map: wood(RAMP_G0 + 1, RAMP_G0 + 1, RAMP_G0 + 1, RAMP_G0 + 1, RAMP_G0 + 1) },
  { beyond: 430, rim: RAMP_G0 + 2, map: wood(RAMP_G0, RAMP_G0, RAMP_G0 + 1, RAMP_G0, RAMP_G0 + 1) },
  { beyond: 320, rim: RAMP_G0 + 3, map: wood(RAMP_G0, RAMP_G0 + 1, RAMP_G0 + 1, RAMP_F0 + 1, RAMP_F0 + 1) },
  { beyond: 250, rim: RAMP_G0 + 4, map: wood(RAMP_G0, RAMP_G0 + 1, RAMP_G0 + 2, RAMP_F0 + 1, RAMP_F0 + 2) },
];
const NEAR_WOOD = wood(K, RAMP_G0 + 2, RAMP_G0 + 4, RAMP_F0 + 2, RAMP_F0 + 4);

/** The sixteen-bit game's trees: brown bark, and not every tree in green leaf. */
export type Leaf = "green" | "gold" | "bloom";
const LEAVES: Record<Leaf, readonly [number, number]> = {
  green: [RAMP_F0, 1],
  gold: [TIMBER0 + 1, 1],
  bloom: [HEATH0, 0.72],
};
const FAIR_BANDS: ReadonlyArray<{ beyond: number; bark: readonly [number, number, number]; leaf: readonly [number, number] }> = [
  { beyond: 700, bark: [0, 1, 1], leaf: [1, 1] },
  { beyond: 430, bark: [0, 1, 2], leaf: [1, 2] },
  { beyond: 250, bark: [0, 2, 3], leaf: [1, 3] },
  { beyond: 0, bark: [0, 2, 4], leaf: [3, 5] },
];
const fairWoods = new Map<string, { rim: number; map: Uint8Array }>();
function fairWood(z: number, leaf: Leaf): { rim: number; map: Uint8Array } {
  const n = FAIR_BANDS.findIndex((band) => z > band.beyond);
  const band = FAIR_BANDS[n < 0 ? FAIR_BANDS.length - 1 : n];
  const key = `${band.beyond}|${leaf}|${lowMoon()}`;
  const hit = fairWoods.get(key);
  if (hit) return hit;
  const [k, y, w] = band.bark;
  const [from, scale] = LEAVES[leaf];
  const tone = (i: number) =>
    // The brightest of the gold is a colour of its own, or it would only be more bark.
    leaf === "gold" && i >= 3 ? mixInk(Y, TIMBER0 + (i > 3 ? 5 : 2)) : from + Math.min(leaf === "bloom" ? 4 : 5, Math.round(i * scale));
  const made = {
    rim: band.beyond > 0 ? TIMBER0 + 2 + (band.beyond < 700 ? 1 : 0) + (band.beyond < 430 ? 1 : 0) : TIMBER0 + 5,
    map: wood(TIMBER0 + k, TIMBER0 + y, TIMBER0 + w, tone(band.leaf[0]), tone(band.leaf[1])),
  };
  fairWoods.set(key, made);
  return made;
}

/**
 * Stones are stone coloured: the same three words for light, said in grey. What
 * grows on them stays green. Far off they go paler and flatter, not brown.
 */
const rock = (k: number, y: number, w: number, leaf: number) =>
  inkMap({ [K]: STONE0 + k, [Y]: STONE0 + y, [W]: STONE0 + w, [G]: RAMP_F0 + leaf, [BG]: RAMP_F0 + leaf + 2 });
const ROCK_BANDS: ReadonlyArray<{ beyond: number; rim: number; map: Uint8Array }> = [
  { beyond: 700, rim: STONE0 + 2, map: rock(1, 2, 2, 0) },
  { beyond: 430, rim: STONE0 + 3, map: rock(1, 2, 3, 0) },
  { beyond: 250, rim: STONE0 + 4, map: rock(1, 2, 3, 1) },
  { beyond: 0, rim: STONE0 + 6, map: rock(1, 3, 4, 3) },
];
/** The Spectrum's greys are its two whites and a dim one. */
const SPECTRUM_ROCK = wood(K, DIM0 + W, W, RAMP_F0 + 2, RAMP_F0 + 4);

export function woodLight(z: number, stone = false, leaf: Leaf = "green"): { rim: number; map: Uint8Array } {
  if (stone) {
    if (!sixteenBit()) return { rim: z > 430 ? W : BW, map: SPECTRUM_ROCK };
    return ROCK_BANDS.find((band) => z > band.beyond) ?? ROCK_BANDS[ROCK_BANDS.length - 1];
  }
  if (sixteenBit()) return fairWood(z, leaf);
  for (const band of WOOD_BANDS) if (z > band.beyond) return band;
  return { rim: rimInk(), map: NEAR_WOOD };
}

/** The light itself: gold while the sun is up, silver after. */
export function rimInk(): number {
  return lowMoon() ? W : BY;
}

/** The far keep: gold on black at any range, because it is where you are going. */
export const LANDMARK_MAP = inkMap({ [K]: RAMP_G0, [W]: Y, [BW]: BY });

/** The parapet and the hatch, filled in as stone for the sixteen-bit roof. */
export const ROOF_INKS = inkMap({ [K]: RAMP_K0 + 2, [W]: RAMP_K0 + 4, [BW]: RAMP_K0 + 6 });

// ----------------------------------------------------------------- masonry

/** Walls climb the whole stone ladder; it is already brown at the bottom. */
export const WALL_RAMP: Ramp = Array.from({ length: RAMP_K_N }, (_, i) => RAMP_K0 + i);

/** Up close, only the marks scored on a wall change: white becomes lit stone. */
const NEAR_WALL = inkMap({ [W]: RAMP_K0 + 3, [BW]: RAMP_K0 + 5 });

/** Past this a building goes over to the ground's colours, as the trees have. */
const WALL_FAR = 650;
const FAR_WALL = inkMap({
  [K]: RAMP_G0 + 1,
  [RAMP_K0]: RAMP_G0 + 2,
  [RAMP_K0 + 1]: RAMP_G0 + 2,
  [RAMP_K0 + 2]: RAMP_G0 + 3,
  [RAMP_K0 + 3]: RAMP_G0 + 4,
  [RAMP_K0 + 4]: RAMP_G0 + 5,
  [RAMP_K0 + 5]: RAMP_G0 + 5,
  [W]: RAMP_G0 + 4,
  [BW]: RAMP_G0 + 5,
});

export function wallMap(z: number): Uint8Array {
  return z > WALL_FAR ? FAR_WALL : NEAR_WALL;
}

// --------------------------------------------------------------- the sky

/** The far range, in the sky's own second band. */
export const FAR_RANGE = RAMP_S0 + 2;
/** The sun: radius, the row it is centred on, and how much of it is white. */
export const SUN = { r: 13, row: 40, core: 0.72 };
