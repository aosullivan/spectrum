// Which palette table each part of the world is painted in.
//
// The Spectrum has one palette at a time, so this is not a lighting model: the
// whole screen — sky, ground, sprites, HUD — resolves through whichever table
// the player is standing in. Crossing between regions therefore has to be
// gradual, or the picture snaps. Every edge is a fade band, and the table the
// renderer receives is usually a blend of two.
//
// This module sits downstream of both palette.ts and world.ts on purpose:
// world.ts imports colour indices from palette.ts, so the region mapping cannot
// live in either of them without a cycle.

import { FOREST_POS, FOREST_R } from "@/lib/rpg/boughs";
import { desertness, fellness, mireness, wasteness } from "@/lib/rpg/lands";
import { LOOK, lowMoon, lowSun, sixteenBit } from "@/lib/rpg/look";
import {
  applyKey,
  DEEP_CONTRAST,
  EMBER_DUSK,
  FAIR_DESERT,
  FAIR_EAST,
  FAIR_ENCHANTED,
  FAIR_GROVE,
  FAIR_MIRE,
  FAIR_MOOR,
  FAIR_WASTE,
  FAIR_WEST,
  LOW_MOON_DESERT,
  LOW_MOON_EAST,
  LOW_MOON_ENCHANTED,
  LOW_MOON_FELLS,
  LOW_MOON_GROVE,
  LOW_MOON_MIRE,
  LOW_MOON_MOOR,
  LOW_MOON_WASTE,
  LOW_MOON_WEST,
  LOW_SUN_DESERT,
  LOW_SUN_EAST,
  LOW_SUN_ENCHANTED,
  LOW_SUN_FELLS,
  LOW_SUN_GROVE,
  LOW_SUN_MIRE,
  LOW_SUN_MOOR,
  LOW_SUN_WASTE,
  LOW_SUN_WEST,
  MOONLIT,
  PAL_TELEVISION,
  ULA_STANDARD,
  type PaletteTable,
} from "@/lib/rpg/palette";
import {
  DEAD_WOOD_X,
  GREENWOOD_EDGE_X,
  GROVE_POS,
  GROVE_R,
} from "@/lib/rpg/world";

interface Weathers {
  west: PaletteTable;
  moor: PaletteTable;
  east: PaletteTable;
  grove: PaletteTable;
  enchanted: PaletteTable;
  mire: PaletteTable;
  fells: PaletteTable;
  waste: PaletteTable;
  desert: PaletteTable;
}

/** The regions as the day and night keys light them. */
const UNDER_KEY: Weathers = {
  west: EMBER_DUSK,
  moor: ULA_STANDARD,
  east: PAL_TELEVISION,
  grove: MOONLIT,
  enchanted: MOONLIT,
  mire: PAL_TELEVISION,
  fells: MOONLIT,
  waste: DEEP_CONTRAST,
  desert: EMBER_DUSK,
};

/** The same four under the low sun, which authors its own. */
const UNDER_LOW_SUN: Weathers = {
  west: LOW_SUN_WEST,
  moor: LOW_SUN_MOOR,
  east: LOW_SUN_EAST,
  grove: LOW_SUN_GROVE,
  enchanted: LOW_SUN_ENCHANTED,
  mire: LOW_SUN_MIRE,
  fells: LOW_SUN_FELLS,
  waste: LOW_SUN_WASTE,
  desert: LOW_SUN_DESERT,
};

/** And as the sixteen-bit game has them. */
const UNDER_FAIR_SUN: Weathers = {
  west: FAIR_WEST,
  moor: FAIR_MOOR,
  east: FAIR_EAST,
  grove: FAIR_GROVE,
  enchanted: FAIR_ENCHANTED,
  mire: FAIR_MIRE,
  fells: LOW_SUN_FELLS,
  waste: FAIR_WASTE,
  desert: FAIR_DESERT,
};

/** And once it has set. */
const UNDER_LOW_MOON: Weathers = {
  west: LOW_MOON_WEST,
  moor: LOW_MOON_MOOR,
  east: LOW_MOON_EAST,
  grove: LOW_MOON_GROVE,
  enchanted: LOW_MOON_ENCHANTED,
  mire: LOW_MOON_MIRE,
  fells: LOW_MOON_FELLS,
  waste: LOW_MOON_WASTE,
  desert: LOW_MOON_DESERT,
};

/** World units either side of a band edge over which one table becomes another. */
const BAND_FADE = 130;
/** The grove's edge is softer still — you should not be able to name the line. */
const GROVE_FADE = 70;
/** And the forest's comes on for some way before the trees of it. */
const FOREST_FADE = 170;

/** Smoothstep from 0 at `lo` to 1 at `hi`. */
function ramp(v: number, lo: number, hi: number): number {
  const t = Math.min(1, Math.max(0, (v - lo) / (hi - lo)));
  return t * t * (3 - 2 * t);
}

function newTable(): [number, number, number][] {
  return Array.from(
    { length: ULA_STANDARD.length },
    () => [0, 0, 0] as [number, number, number],
  );
}

// Blending runs every frame, so the two working tables are reused rather than
// reallocated. `into` is never one of the inputs, which keeps the aliasing
// question from arising at all.
const banded = newTable();
const blended = newTable();
const beyond = newTable();
const above = newTable();
const stormy = newTable();

function mix(
  a: PaletteTable,
  b: PaletteTable,
  t: number,
  into: [number, number, number][],
): PaletteTable {
  if (t <= 0) return a;
  if (t >= 1) return b;
  for (let i = 0; i < a.length; i++) {
    for (let c = 0; c < 3; c++) {
      into[i][c] = Math.round(a[i][c] + (b[i][c] - a[i][c]) * t);
    }
  }
  return into;
}

/**
 * The table for a world position.
 *
 * West to east the world runs dead wood, moor, greenwood, and each band has its
 * own weather: the old wood is dying under a late warm sun, the moor is the
 * cold electric baseline, the greenwood is softened like a picture on a
 * television. The grove overrides whichever band it sits in — still water is
 * the one place that should not look like the forest around it. The lands beyond
 * come over the top of all of it, the fells and the desert last, since they cross
 * the north and the south.
 */
export function paletteAt(x: number, y: number, gloom = 0): PaletteTable {
  // The key swaps ground- and sky-row values inside the base tables, so it
  // has to land before any of them is read or blended from.
  applyKey(LOOK.key === "off" ? "off" : LOOK.key === "day" ? "day" : "night");
  const land = lowMoon() ? UNDER_LOW_MOON : lowSun() ? (sixteenBit() ? UNDER_FAIR_SUN : UNDER_LOW_SUN) : UNDER_KEY;
  let out: PaletteTable = land.moor;
  if (x < DEAD_WOOD_X + BAND_FADE) {
    out = mix(
      land.west,
      land.moor,
      ramp(x, DEAD_WOOD_X - BAND_FADE, DEAD_WOOD_X + BAND_FADE),
      banded,
    );
  } else if (x > GREENWOOD_EDGE_X - BAND_FADE) {
    out = mix(
      land.moor,
      land.east,
      ramp(x, GREENWOOD_EDGE_X - BAND_FADE, GREENWOOD_EDGE_X + BAND_FADE),
      banded,
    );
  }
  const grove = Math.hypot(x - GROVE_POS.x, y - GROVE_POS.y);
  if (grove < GROVE_R + GROVE_FADE) {
    out = mix(
      land.grove,
      out,
      ramp(grove, GROVE_R - GROVE_FADE, GROVE_R + GROVE_FADE),
      blended,
    );
  }
  // The forest is nowhere near the grove, so it may use the same scratch.
  const wood = Math.hypot(x - FOREST_POS.x, y - FOREST_POS.y);
  if (wood < FOREST_R + FOREST_FADE) out = mix(land.enchanted, out, ramp(wood, FOREST_R - 100, FOREST_R + FOREST_FADE), blended);
  const mire = mireness(x, y);
  const waste = wasteness(x, y);
  if (mire > 0) out = mix(out, land.mire, mire, beyond);
  else if (waste > 0) out = mix(out, land.waste, waste, beyond);
  const desert = desertness(y);
  if (desert === 0) return mix(out, land.fells, fellness(y), above);
  out = mix(out, land.desert, desert, above);
  if (gloom <= 0) return out;
  // With a storm over it the red and the green go out of the light, and leave the
  // violet. Only out of the land: what he is wearing and what he reads stay as they are.
  for (let i = 0; i < out.length; i++) {
    const [r, g, b] = out[i];
    const dim = i < 16 ? 0 : gloom;
    stormy[i][0] = Math.round(r * (1 - dim * 0.26));
    stormy[i][1] = Math.round(g * (1 - dim * 0.42));
    stormy[i][2] = Math.round(b * (1 - dim * 0.04));
  }
  return stormy;
}
