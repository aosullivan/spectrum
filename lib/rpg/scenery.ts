// What daylight does to the things standing on the moor: how a tree or a
// stone changes colour with distance, and what it is made of up close.
//
// Both answers are index maps, applied by the blitter after the block vote,
// so the art stays fifteen colours and the lighting stays out of it — the
// same bargain `dimTable` makes. They exist beside it because dimming has
// nothing to say about bone: the first two rungs below bright white are
// #ececec and #d8d8d8, so forty distant white trees dimmed by the book are
// still forty white trees, and they closed into one pale strip along the
// horizon that hid the keep and anything walking in front of it.

import { LOOK, crispDay } from "@/lib/rpg/look";
import {
  B,
  BB,
  BG,
  BM,
  BR,
  BW,
  BY,
  G,
  K,
  M,
  PALETTE_N,
  R,
  RAMP_F0,
  RAMP_G0,
  RAMP_K0,
  W,
  Y,
} from "@/lib/rpg/palette";
import type { Sprite } from "@/lib/rpg/screen";

function inkMap(change: Record<number, number>): Uint8Array {
  const map = new Uint8Array(PALETTE_N);
  for (let i = 0; i < PALETTE_N; i++) map[i] = change[i] ?? i;
  return map;
}

/**
 * Everything a sprite can be painted in, reduced to lit, body and shade —
 * except ley-light, which is a lamp and does not take the colour of the air:
 * a waymark has to be a cyan spark from as far off as it can be seen.
 */
function tones(
  lit: number,
  body: number,
  shade: number,
  keep: Record<number, number> = {},
): Uint8Array {
  return inkMap({
    [BW]: lit,
    [W]: body,
    [Y]: body,
    [BG]: body,
    [BR]: body,
    [BM]: body,
    [BY]: body,
    [K]: shade,
    [B]: shade,
    [BB]: shade,
    [R]: shade,
    [M]: shade,
    [G]: shade,
    ...keep,
  });
}

type Bands = ReadonlyArray<{ beyond: number; map: Uint8Array }>;

/**
 * Silvered wood and weathered stone: white stepped down to where only the
 * mage is still white, and the indigo rim — moonlight's idea of a shadow —
 * turned to plain grey. Moss, fungus and dead leaf keep their colours.
 */
const SILVER = inkMap({
  [BW]: RAMP_K0 + 4,
  [W]: RAMP_K0 + 3,
  [B]: RAMP_K0 + 2,
  [BB]: RAMP_K0 + 2,
});

/** Bone and stone by distance: silver, then grey, then the ground's own dark. */
const BARE_BANDS: Bands = [
  { beyond: 900, map: new Uint8Array(PALETTE_N).fill(RAMP_G0 + 2) },
  { beyond: 450, map: tones(RAMP_G0 + 2, RAMP_G0 + 1, RAMP_G0) },
  { beyond: 320, map: tones(RAMP_K0 + 3, RAMP_K0 + 2, RAMP_G0) },
  { beyond: 240, map: SILVER },
];

/** Anything in leaf stays green, and goes down the leaf ramp instead. */
const LEAF_BANDS: Bands = [
  {
    beyond: 420,
    map: tones(RAMP_G0 + 2, RAMP_G0 + 1, RAMP_F0 + 1, {
      [G]: RAMP_F0 + 2,
      [BG]: RAMP_F0 + 3,
    }),
  },
  {
    beyond: 240,
    map: tones(RAMP_G0 + 2, RAMP_G0 + 1, RAMP_F0 + 2, {
      [G]: RAMP_F0 + 3,
      [BG]: G,
    }),
  },
];

const leafCache = new WeakMap<Sprite, boolean>();

/** In leaf, as opposed to bone with a little lichen on it. */
function inLeaf(spr: Sprite): boolean {
  const hit = leafCache.get(spr);
  if (hit !== undefined) return hit;
  let green = 0;
  let pale = 0;
  for (const c of spr.data) {
    if (c === G || c === BG) green++;
    else if (c === W || c === BW) pale++;
  }
  const out = green > pale;
  leafCache.set(spr, out);
  return out;
}

/**
 * The ink map for a piece of scenery at depth `z`, or null when it is drawn
 * as painted (and dimmed by distance the ordinary way).
 */
export function sceneryMap(spr: Sprite, z: number): Uint8Array | null {
  if (!crispDay()) return null;
  const leaf = inLeaf(spr);
  if (LOOK.recede) {
    for (const band of leaf ? LEAF_BANDS : BARE_BANDS) {
      if (z > band.beyond) return band.map;
    }
  }
  return LOOK.silver && !leaf ? SILVER : null;
}
