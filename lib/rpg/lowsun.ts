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
import { mixInk } from "@/lib/rpg/sixteen";
import {
  BC,
  BG,
  BW,
  BY,
  C,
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
const NEAR_WOOD_SIXTEEN = wood(RAMP_G0, RAMP_G0 + 3, RAMP_G0 + 5, RAMP_F0 + 3, RAMP_F0 + 5);

export function woodLight(z: number): { rim: number; map: Uint8Array } {
  for (const band of WOOD_BANDS) if (z > band.beyond) return band;
  // A softer edge on a tree that has more than black behind it.
  if (sixteenBit()) return { rim: mixInk(rimInk(), RAMP_G0 + 4), map: NEAR_WOOD_SIXTEEN };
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
