// The open world: deterministic terrain sampling plus chunked feature
// placement. World units are roughly "pixels at the hero's depth"; +x is
// east, +y is north. Everything is derived from hashes — no stored map yet
// (authored biome data arrives with the first dungeon milestone).

import { CAPS, HOSTS } from "@/lib/rpg/boughs";
import { PLANTED, enchantment, growthIn } from "@/lib/rpg/enchanted";
import {
  BOULDER_MOSSY,
  DEAD_BRACKEN,
  FUNGI_SHELF,
  MENHIR,
  MENHIR_LEY,
  STONE_LEANING,
  TREE_BONE_FAR,
  TREE_DEAD_PINE,
  TREE_GNARLED_A,
  TREE_GNARLED_B,
  TREE_GNARLED_C,
} from "@/lib/rpg/art";
import { DOLMEN, STONE_L, STONE_M, STONE_S } from "@/lib/rpg/assets";
import {
  BUSH,
  FALLEN_LOGS,
  FLOWERS,
  MUSHROOM_PATCH,
  REEDS,
  SARSEN_FALLEN,
  SARSEN_TALL,
  TREE_BIRCH,
  TREE_OAK,
  TREE_PINE_LIVE,
  TREE_WILLOW,
  TRILITHON,
} from "@/lib/rpg/flora";
import { bayer, fbm, noise, rampColour, type Ramp } from "@/lib/rpg/dither";
import { CROSSINGS, alongBrink, barred, lookAt, nearBorder, walled } from "@/lib/rpg/borders";
import { brink, molten, stillWater, underfoot } from "@/lib/rpg/brink";
import {
  HEARTH,
  HEARTH_ALT,
  HERMITAGE_BOXES,
  HERMITAGE_POS,
  HERMITAGE_PROPS,
  HERMITAGE_R,
  WOODPILE,
} from "@/lib/rpg/hermitage";
import {
  BARROWS_POS,
  CAIRN_POS,
  CARRION_POS,
  CINDER_POS,
  FORT_POS,
  MOUTH_POS,
  OASIS_POS,
  TEMPLE_POS,
  HOLLOW_POS,
  LASTPOST_POS,
  LEY_STONE_SPOTS,
  PLACES_BEYOND,
  RAIDERS_POS,
  RING_POS,
  SLAG_POS,
  SNOWCAMP_POS,
  SUNKEN_POS,
  TRACK_HALF,
  WAYMARKS,
  fellness,
  desertness,
  fromPool,
  landAt,
  type Land,
  mireness,
  offTrack,
  wasteness,
  onPitch,
  BAND_POS,
  FROST_POS,
  GALLOWS_POS,
  REEDS_POS,
  SOUTHROAD_POS,
  STATUES_POS,
  THICKET_POS,
  WATCHERS_POS,
} from "@/lib/rpg/lands";
import { LOOK, allSoilMat, crispDay, daylight, lowSun, sixteenBit } from "@/lib/rpg/look";
import {
  B,
  BB,
  BC,
  BG,
  BW,
  C,
  E,
  G,
  K,
  R,
  RAMP_G0,
  RAMP_G_N,
  RAMP_L0,
  W,
  Y,
} from "@/lib/rpg/palette";
import { hash, type Sprite } from "@/lib/rpg/screen";
import { DESERT_THINGS, POST, STANDING_BONES, strewn } from "@/lib/rpg/desert";
import { RUIN_BOXES } from "@/lib/rpg/ruins";
import type { Box } from "@/lib/rpg/structures";
import {
  VILLAGE_BOXES,
  HOUSES,
  VILLAGE_DOORWAYS,
  VILLAGE_POS,
  VILLAGE_PROPS,
  VILLAGE_YARD,
  inVillageClearing,
  type Doorway,
} from "@/lib/rpg/village";

import { CLEFT_POS, HOVEL_POS, TOWER_POS } from "@/lib/rpg/thresholds";
import { HANDCART } from "@/lib/rpg/props";
import { FOUNTAIN, TINKER_POS, TOWN, TOWN_BOXES, TOWN_DOORWAYS, inTown, pavedAt, townLamp } from "@/lib/rpg/town";
import { CLIFF_DOORWAY, onCliff, rockOnMoor } from "@/lib/rpg/cliffrock";
import { CLEFT_DOORWAY, CRAG_BOXES, SPURS } from "@/lib/rpg/crag";
import { DARK_BOXES, FANGS, TOWER_DOORWAY } from "@/lib/rpg/darktower";
import { HOVEL_DOORWAY, HUT_BOXES, HUT_POSTS } from "@/lib/rpg/witchhut";

export { VILLAGE_POS } from "@/lib/rpg/village";
export type { Doorway } from "@/lib/rpg/village";
export { HERMITAGE_BOXES, HERMITAGE_POS } from "@/lib/rpg/hermitage";

// ------------------------------------------------------------------- places

/**
 * Places are laid out as a journey, not a cluster. The leyline is the spine:
 * it runs due north from spawn to the keep, and the named places lie east and
 * west of it. No two are nearer than about 450 units, six seconds' glide: they
 * were at half that once, with the village, the keep, a wood and a camp all in
 * one view, and it was "too crammed in". From any of them the next should be a
 * walk across open ground, begun before what is there can be made out.
 *
 *      y 2450   THE KEEP ......................... on the line
 *      y 2065   BLACK TOWER ...................... far west
 *      y 1925   .............. THE VILLAGE ....... east
 *      y 1650   THE HERMITAGE ..... THE HENGE .... west / far east
 *      y 1000   STONE CIRCLE ...... THE GROVE .... west / east
 *      y  150   ............... THE TOWN ......... east
 *      y   40   spawn ............................ on the line
 */

/** The keep the player can see from spawn and walk to. */
export const KEEP_POS = { x: 0, y: 2450 };
/** Shared exterior/interior footprint. */
export const KEEP_SIZE = { width: 288, depth: 320 } as const;
/** The visible south threshold where the leyline enters the keep. */
export const KEEP_GATE_Y = KEEP_POS.y - KEEP_SIZE.depth / 2;
/** A stone circle off the leyline — landmark and future save shrine. */
export const CIRCLE_POS = { x: -600, y: 910 };
/** Trees stand off the stones, or the circle is invisible inside the wood. */
const CIRCLE_R = 150;
/** The sacred grove: still water, living ground, and the lady who rises. */
export const GROVE_POS = { x: 1020, y: 1060 };
export const POOL_R = 62;
export const GROVE_R = 190;
/**
 * Where things that hunt her live (see LAIRS in combat.ts), so that the ground
 * says so before they do: a fire on the moor, graves, and trees full of birds.
 */
export const CAMP_POS = { x: 425, y: 1185 };
export const GRAVES_POS = { x: -415, y: 1520 };
export const ROOKERY_POS = { x: 630, y: 610 };
/**
 * The world splits into three bands. West of WOODS_EDGE_X the moor decays
 * into ancient dead woodland — bare gnarled limbs, nothing living. East of
 * GREENWOOD_EDGE_X it becomes living greenwood: oak, birch, bracken, and
 * the henge. Between them lies the open moor with the leyline running north.
 */
export const DEAD_WOOD_X = -450;
const WOODS_EDGE_X = DEAD_WOOD_X;
export const GREENWOOD_X = 450;
export const GREENWOOD_EDGE_X = GREENWOOD_X;
/** The henge stands deep in the greenwood. */
export const HENGE_POS = { x: 1470, y: 1715 };
const HENGE_R = 210;

// ------------------------------------------------------------------ terrain

/**
 * Biome ground ramps, dark to light. The field and the dither above them
 * never change; the look only changes what darkness is made of. Classic
 * starts at black — the moor lit by nothing but the leyline, shadow as the
 * ground's resting state. The earth look floors it at the region's earth
 * tone instead. The ULAplus look walks the palette's soil rows up into
 * grass, so far ground fades to dark soil rather than to void.
 * Steps are neighbours in tone, so a cell shaded between two of them holds
 * exactly two colours and survives the attribute pass unaltered.
 */
const GROUND_RAMP: Ramp = [K, K, G, BG];
const GROUND_RAMP_EARTH: Ramp = [E, E, G, BG];
/**
 * The soil rows a table authors, then the living greens: the ladder the
 * `ramps` look shipped. Its rungs are the *even* entries of the finer ramp
 * below, so the two differ in resolution and in nothing else.
 */
const GROUND_RAMP_ULAPLUS: Ramp = [
  RAMP_G0,
  RAMP_G0 + 2,
  RAMP_G0 + 4,
  G,
  BG,
];
/**
 * The same ladder with a shade between every pair. The old one crossed from
 * dark soil straight to full green in one step, so all the ground a player
 * actually walks on sat at that step or either side of it and the moor read
 * as two colours in a dither. The rungs in between are where turf lives.
 */
const GROUND_RAMP_SHADED: Ramp = Array.from(
  { length: RAMP_G_N },
  (_, i) => RAMP_G0 + i,
);
// The keyed ladders (see look.ts), one per resolution. The ladder the tables
// ship with climbs from soil into green ink, which is why the near field
// could go neon; every key anyone plays in ends the mat in soil instead.
// "moonlit" and "day" are the authored soil span alone (its adopted coarse
// form was the four anchors; under shades, the same span sampled twice as
// finely) — the same span, and the same reason: green marks growth, never
// ground, whether the light comes from a moon or a sun. "meadow" keeps one
// green step so bright ink survives at the tuft crests.
//
// The day key needs no ladder of its own because its *anchors* are different
// (see applyKey in palette.ts): the same rungs resolve to shadowed earth
// through lit turf rather than to soil in the dark.
const GROUND_RAMP_MEADOW: Ramp = [
  RAMP_G0,
  RAMP_G0 + 2,
  RAMP_G0 + 4,
  RAMP_G0 + 6,
  G,
];
const GROUND_RAMP_SOIL: Ramp = [
  RAMP_G0,
  RAMP_G0 + 2,
  RAMP_G0 + 4,
  RAMP_G0 + 6,
];
/** The soil span of the shaded ladder: interleave(soil), rows 16..22. */
const GROUND_RAMP_SOIL_SHADED: Ramp = Array.from(
  { length: 7 },
  (_, i) => RAMP_G0 + i,
);
/** Everything but the bright-green rung: soil, turf bridges, green. */
const GROUND_RAMP_MEADOW_SHADED: Ramp = Array.from(
  { length: RAMP_G_N - 1 },
  (_, i) => RAMP_G0 + i,
);

/** Is the ground drawn as flat shapes rather than one long blend? */
export function flatGround(): boolean {
  return LOOK.crispGround && crispDay();
}

/** The ground ramp the current look shades through. */
export function groundRamp(): Ramp {
  if (LOOK.ramps) {
    if (LOOK.shades) {
      // Flat shapes want the four authored soils, not the blends between.
      if (flatGround()) return sixteenBit() ? GROUND_RAMP_SOIL_SHADED : GROUND_RAMP_SOIL;
      if (LOOK.key === "meadow") return GROUND_RAMP_MEADOW_SHADED;
      if (allSoilMat()) return GROUND_RAMP_SOIL_SHADED;
      return GROUND_RAMP_SHADED;
    }
    if (LOOK.key === "meadow") return GROUND_RAMP_MEADOW;
    if (allSoilMat()) return GROUND_RAMP_SOIL;
    return GROUND_RAMP_ULAPLUS;
  }
  return LOOK.earth ? GROUND_RAMP_EARTH : GROUND_RAMP;
}

/**
 * How far up the ramp a lushness `level` sits once distance has had its say.
 *
 * At night distance is simply an absence of light: the field scales toward
 * the bottom of the ramp and the moor fades into its own darkness. Daylight
 * works the other way round — air is not empty, and the far moor is *paler
 * and flatter* than the near one, not darker. So the day key blends toward a
 * fixed mid-ramp haze instead of toward zero, which lifts the distance and,
 * because the blend also shrinks the field's swing, quiets its noise at the
 * same time.
 */
const HAZE_LEVEL = 0.56;

export function groundLevel(level: number, far: number): number {
  return daylight() ? level * far + HAZE_LEVEL * (1 - far) : level * far;
}

/** How hard the seam between two flat areas is: 1 is the plain blend. */
const SEAM = 9;

/**
 * `rampColour` with the blend squeezed into a narrow stippled seam, so each
 * soil reads as an area with an edge rather than as a fog between two others.
 */
function flatColour(level: number, sx: number, sy: number): number {
  const ramp = groundRamp();
  if (sixteenBit()) return rampColour(ramp, level, sx, sy);
  const l = Math.max(0, Math.min(0.99999, level)) * (ramp.length - 1);
  const step = Math.floor(l);
  return bayer(sx, sy) < (l - step - 0.5) * SEAM + 0.5 ? ramp[step + 1] : ramp[step];
}

/** Spacing of the grass clumps on flat ground, in world units. */
const CLUMP = 22;

/**
 * The tuft roll for flat ground: per-pixel noise only inside a clump, and
 * nothing between them. Returned on the same 0..999 scale as the hash it
 * stands in for, where the bottom is a tuft, the top a scrape, and the
 * middle plain ground.
 */
function clumpedTuft(wx: number, wy: number, roll: number): number {
  const plain = 500;
  const cx = Math.floor(wx / CLUMP);
  const cy = Math.floor(wy / CLUMP);
  const c = hash(cx ^ 0x4d2, cy);
  if (c > 520) return plain;
  const dx = wx - (cx * CLUMP + 5 + (c % 12));
  const dy = wy - (cy * CLUMP + 5 + ((c >> 3) % 12));
  if (dx * dx + dy * dy * 1.4 > 26) return plain;
  return roll < 420 ? 999 : roll < 560 ? 0 : plain;
}

/**
 * Ground that is deliberately *not* the mat — a swept yard, a trodden path,
 * the margin of a sown bed. At night these return black outright, which is
 * why they read as worn: the mat's darkness becomes soil under the look's
 * ramp, and theirs does not. Under the sun black is no longer a surface at
 * all, so the same ground takes a low rung of the ladder and keeps its marks;
 * it is still the one patch around with no growth on it.
 */
function bareEarth(): number {
  return daylight() ? RAMP_G0 + 2 : K;
}

/** How near standing water a place in the mire is: over 1 is in it. */
export function wetness(wx: number, wy: number): number {
  return (fbm(hash, wx - 700, wy + 90, 150) - 0.52) / 0.09 + 1;
}
/** And how near a place in the burnt land is to where it is still alight. */
export function heat(wx: number, wy: number): number {
  // Nobody could have lived, or fought, on top of it.
  for (const p of [LASTPOST_POS, RAIDERS_POS, FORT_POS, STATUES_POS]) {
    if (Math.abs(wx - p.x) < 170 && Math.abs(wy - p.y) < 170) return 0;
  }
  return (fbm(hash, wx + 1300, wy - 40, 120) - 0.75) / 0.1 + 1;
}

/** How far on to a trodden way a place is, to 1. Nothing wet or alight lies across one. */
function trodden(wx: number, wy: number): number {
  return Math.max(0, 1 - offTrack(wx + (noise(hash, wx, wy, 17) - 0.5) * 9, wy) / (TRACK_HALF * 1.4));
}

/** Does the mire stand in water here, or the oasis? */
export function isWater(wx: number, wy: number): boolean {
  if (fromPool(wx, wy) < 1) return true;
  return mireness(wx, wy) > 0.5 && wetness(wx, wy) > 1 && trodden(wx, wy) < 0.2;
}

/** Is she standing in molten rock? Just inside what `groundColour` paints as it. */
export function onLava(wx: number, wy: number): boolean {
  return wasteness(wx, wy) > 0.5 && heat(wx, wy) > 1.05 && trodden(wx, wy) < 0.2;
}

/** Lamplight on the street before an occupied house, 0 to 1. */
export function streetLamp(wx: number, wy: number): number {
  if (inTown(wx, wy)) return townLamp(wx, wy);
  let best = 0;
  // Asked of every pixel of ground there is, so say no quickly.
  if (wx < VILLAGE_POS.x - 70 || wx > VILLAGE_POS.x + 230 || wy < VILLAGE_POS.y - 160 || wy > VILLAGE_POS.y + 50) return 0;
  for (const h of HOUSES) {
    if (!h.lived) continue;
    const out = h.y - h.d / 2 - wy;
    const across = wx - h.x;
    if (out < -4 || out > 62 || Math.abs(across) > 66) continue;
    best = Math.max(
      best,
      1 - Math.hypot((across - 12) / 46, out / 60),
      (1 - Math.hypot((across + 33) / 15, (out - 16) / 28)) * 0.7,
      (1 - Math.hypot((across - 33) / 15, (out - 16) / 28)) * 0.7,
    );
  }
  return best;
}

/** The bit of street before a door: its flags, and whatever its lamp lights. */
function apron(wx: number, wy: number): boolean {
  return (
    streetLamp(wx, wy) > 0 ||
    HOUSES.some((h) => {
      const out = h.y - h.d / 2 - wy;
      return Math.abs(wx - h.x) < 17 && out > -4 && out < 60;
    })
  );
}

/**
 * The village street under the low sun: earth trodden hard, with flags laid
 * from the lane to each door. All three houses stand in their own shade and
 * so does the street, so it starts light enough to be ground once the shadow
 * has taken its share, and lamps and lit windows lie on it by the walls.
 */
function swept(wx: number, wy: number, sx: number, sy: number, footprint: number): number {
  let level = 4.1 + (fbm(hash, wx, wy, 34) - 0.5) * 2.6;
  for (const h of HOUSES) {
    const face = h.y - h.d / 2;
    const out = face - wy;
    if (out < -4 || out > 86) continue;
    const across = wx - h.x;
    if (Math.abs(across) < 17) {
      // Flags, each its own tone, sunk a little and worn along the middle.
      const row = Math.floor(wy / 11);
      const shift = across + 40 + (row & 1) * 7 + (hash(row, 3) % 5);
      const col = Math.floor(shift / 14);
      const joint = Math.max(0.9, footprint);
      const inX = ((shift % 14) + 14) % 14;
      const inY = ((wy % 11) + 11) % 11;
      if (footprint < 2.5 && (inX < joint || inY < joint)) level = 3.1;
      else level = 5.1 + (hash(col * 5 + row, 17) % 100) / 95;
    }
  }
  const lamp = streetLamp(wx, wy);
  // Lamplit ground is not shaded again (see streetLamp), so it is set down at
  // what the shade would have left, and lifted from there.
  if (lamp > 0) level += lamp * 4.4 - 3;
  const l = Math.max(0, Math.min(5.99, level));
  const i = Math.floor(l);
  // A short seam between tones, as the rest of this ground has.
  const up = bayer(sx, sy) < (l - i - 0.5) / 0.5 + 0.5 ? 1 : 0;
  return RAMP_G0 + Math.min(6, i + up);
}

/** Underfoot in the town: earth in the yards, cobbles in the street, and flags in the square. */
function townGround(kind: 1 | 2 | 3, wx: number, wy: number, sx: number, sy: number, footprint: number): number {
  const joint = Math.max(0.9, footprint);
  let level = 3 + (fbm(hash, wx, wy, 34) - 0.5) * 2.4;
  if (kind === 2) {
    // Setts, in rows across the way, no two the same.
    const row = Math.floor(wy / 7);
    const shift = wx + (row & 1) * 4 + (hash(row, 9) % 3);
    const lost = footprint > 1.9;
    level = !lost && (mod(shift, 8) < joint || mod(wy, 7) < joint) ? 2.5 : 4 + (lost ? 0.4 : (hash(Math.floor(shift / 8), row) % 100) / 60);
  } else if (kind === 3) {
    const dx = wx - FOUNTAIN.x;
    const dy = wy - FOUNTAIN.y;
    const d = Math.hypot(dx, dy);
    if (d < 58) {
      // Laid in rings about the fountain, and one of them in the pale.
      const ring = Math.floor(d / 12);
      const n = Math.max(6, ring * 6);
      const a = (Math.atan2(dy, dx) / (Math.PI * 2)) * n + (ring & 1) * 0.5;
      const far = Math.min(mod(a, 1), 1 - mod(a, 1)) * ((d * Math.PI * 2) / n);
      const cut = footprint < 2.6 && (mod(d, 12) < joint || far < joint * 0.5);
      level = cut ? 2.8 : (ring === 3 ? 5.7 : 4.6) + (hash(Math.floor(a) + 40, ring) % 100) / 110;
    } else {
      const col = Math.floor(wx / 19);
      const row = Math.floor((wy + (col & 1) * 9) / 19);
      const cut = footprint < 2.6 && (mod(wx, 19) < joint || mod(wy + (col & 1) * 9, 19) < joint);
      level = cut ? 2.8 : 4.5 + (hash(col, row) % 100) / 95;
    }
  }
  const lamp = townLamp(wx, wy);
  if (lamp > 0) level += lamp * 4 - 2.6;
  const l = Math.max(0, Math.min(5.99, level));
  const i = Math.floor(l);
  return RAMP_G0 + Math.min(6, i + (bayer(sx, sy) < (l - i - 0.5) / 0.5 + 0.5 ? 1 : 0));
}
const mod = (v: number, n: number) => ((v % n) + n) % n;

/**
 * Index of the highest rung of the ground ramp in force that is still bare
 * earth rather than anything living. Anything shading ground *upward* stops
 * here inside the dead wood, so it cannot manufacture grass in the one band
 * whose premise is that nothing grows there — the relief pass lighting a slope
 * that faces the moon does that, and so do the litter drifts, which is the one
 * that actually needed a ceiling.
 *
 * Derived rather than tabulated: there are seven ground ladders now (coarse
 * and shaded, times day / moonlit / meadow, plus the two non-ULAplus ones) and
 * they disagree about where soil ends — the moonlit pair are soil all the way
 * up and have no living rung at all. A hardcoded index was right for exactly
 * one of them and silently wrong for the rest, so this walks the ramp instead
 * and finds the last rung still inside the authored soil span.
 */
export function bareRampTop(): number {
  const ramp = groundRamp();
  // The non-ULAplus ladders are [K, K, G, BG]: the two black rungs are "bare".
  if (!LOOK.ramps) return 1;
  // interleave(soil) occupies the first seven ULAplus ground rows; everything
  // above them bridges into turf and on into green ink (see palette.ts).
  let top = 0;
  for (let i = 0; i < ramp.length; i++) {
    if (ramp[i] >= RAMP_G0 && ramp[i] <= RAMP_G0 + 6) top = i;
  }
  return top;
}

/**
 * Smooth 0..1 crossing between two world coordinates. The bands used to
 * differ by which ramp they picked, which put a hard seam down the map where
 * one gave way to the next — invisible when the ground was sparse marks,
 * glaring once it is shaded. Every biome now sits on the one ramp and differs
 * only in how far up it it sits, blended across a wide margin.
 */
function band(v: number, a: number, b: number): number {
  const t = Math.max(0, Math.min(1, (v - a) / (b - a)));
  return t * t * (3 - 2 * t);
}

/**
 * How completely the dying wood has taken over at a world x: 1 deep in the old
 * woods, 0 out on the moor. Shared by the ground shading, the relief pass and
 * the sky, all of which need to know how much of the band's own weather to
 * apply — and needing it as a fade, not as the hard edge at DEAD_WOOD_X, or
 * the wood's colour snaps on in a single step as you walk in.
 */
export function deadness(wx: number): number {
  return 1 - band(wx, DEAD_WOOD_X - 130, DEAD_WOOD_X + 130);
}

/**
 * How far up its ramp the ground mat sits, and so how much of the near moor
 * is lit at all. This is the dial between the two things the look wants at
 * once: the design's black-dominant moor, and the density that makes dither
 * shading read as ground rather than as scattered marks.
 *
 * The noise field averages 0.5, so this lands almost exactly on the fraction
 * of near ground that takes green. It is touchy — the ramp step is a hard
 * boundary, so 0.8 thins back out into the old line-work and 1.2 closes the
 * mat over and hands the frame to green. Distance scales it down on top.
 */
const MAT_DENSITY = 1.05;

/**
 * Ground colour at a world point, or K for bare dark earth.
 * The look: the ground is *shaded* rather than stippled — a smooth lushness
 * field resolved into two neighbouring ramp colours by an ordered dither,
 * darkness itself set by the look's ramp (see groundRamp). The cyan leyline
 * runs north along x=0 to the keep gate.
 *
 * `footprint` is how many world units one screen pixel spans at this depth —
 * distant samples widen thin features (the leyline must reach the horizon)
 * and thin out point features (or they alias into noise).
 *
 * `sx`/`sy` are the *screen* pixel being painted. The dither threshold has to
 * be screen-anchored, like the attribute grid: fixed to the glass while the
 * world turns beneath it. Anchored in world space it swims and aliases as the
 * camera rotates. `far` is the distance falloff, 1 near and 0 at the horizon;
 * it scales the whole field, so detail thins into the dark on its own instead
 * of needing cutoffs.
 */
/**
 * What kind of ground `groundColour` was last asked about, for whoever paints
 * it (meadow.ts). It is asked of every pixel, and worked out on the way.
 */
export const lie = { earth: false, strange: 0, mire: false, green: 0 };

/**
 * Sand, as a share of the way up the ramp: nearly all of it light, in long
 * slow patches, combed fine by the wind where it is near enough to see.
 */
function sand(wx: number, wy: number, footprint: number): number {
  let level = 0.72 + (fbm(hash, wx + 70, wy * 1.3, 190) - 0.5) * 0.5;
  const comb = 1 - footprint / 1.9;
  if (comb > 0) level += Math.sin((wy + wx * 0.28) * 0.62 + noise(hash, wx, wy, 46) * 12) * 0.055 * comb;
  // Where the sky keeps striking it, it has gone to black glass.
  const struck = 1 - Math.hypot(wx - MOUTH_POS.x, wy - MOUTH_POS.y) / 520;
  if (struck > 0) level -= Math.max(0, Math.min(1, (noise(hash, wx + 300, wy, 58) * 0.7 + noise(hash, wx, wy, 19) * 0.3 - 0.74 + struck * 0.42) * 7)) * 0.52;
  return level;
}

export function groundColour(
  wx: number,
  wy: number,
  footprint = 1,
  t = 0,
  sx = 0,
  sy = 0,
  far = 1,
): number {
  const ix = Math.floor(wx);
  const iy = Math.floor(wy);
  lie.earth = true;
  lie.strange = 0;
  lie.mire = false;
  lie.green = 0;

  const over = brink(wx, wy, footprint, t, sx, sy, far);
  if (over >= 0) {
    lie.earth = underfoot.earth;
    return over;
  }

  // --- the sacred pool: black glass under the moon ---
  // Still water is not painted water. It is deliberate black — K returned
  // here passes through every look untouched, unlike the mat's darkness,
  // which the look's ramp turns to soil — and everything the water says is
  // laid ON the black: a moon-glade of broken glitter running
  // toward the moon's bearing, single star-glints, two thin rings widening
  // from where the lady stands, and lily pads rafted near the shore. The
  // old look — a solid bright rim around a 50% blue checkerboard — read as
  // a paddling pool; a mirror reads as what it reflects.
  const gx = wx - GROVE_POS.x;
  const gy = wy - GROVE_POS.y;
  const gd = Math.sqrt(gx * gx + gy * gy);
  if (gd < POOL_R) {
    // Lily pads raft in the shallows, never the middle: flat world-plane
    // discs, so perspective foreshortens them like real pads. A moonward
    // bright edge models each one; no flowers — a lone white pixel loses
    // the cell's two-colour vote and becomes grit.
    if (gd > POOL_R - 26 && footprint < 2.6) {
      const px = Math.floor(wx / 9);
      const py = Math.floor(wy / 9);
      const ph = hash(px, py ^ 0x77);
      if (ph < 260) {
        const pcx = px * 9 + 3 + (ph % 4);
        const pcy = py * 9 + 3 + ((ph >> 2) % 4);
        const pdx = wx - pcx;
        const pdy = (wy - pcy) * 1.9;
        if (pdx * pdx + pdy * pdy < 7.5) return pdy < -1.6 ? BG : G;
      }
    }
    // Rings spreading from the lady, thin as a held breath, gone before
    // they reach the shore.
    if (gd < 48) {
      const ring = (((gd - t * 5) % 24) + 24) % 24;
      if (ring < 1.1) return C;
    }
    // The moon-glade: the moon's path laid on the water along its true
    // bearing (see MOON_AZIMUTH), dense at the centre line, frayed at the
    // edges, and twitching pixel by pixel — glitter, not paint.
    const glade = Math.abs(gx * 0.752 + gy * 0.659);
    if (glade < 7) {
      const tw = Math.floor(t * 2.5);
      const sparkle = hash(ix + tw, iy * 3);
      if (sparkle < 300 * (1 - glade / 7)) return sparkle < 55 ? BW : W;
    }
    // Star-glints: single pixels, appearing and going out.
    if (hash(ix * 3 + Math.floor(t * 1.5), iy * 5) < 5) return BW;
    // A whisper of deep blue in the black keeps it reading as water.
    // A whisper of deep blue in the black keeps it reading as water. By day
    // a mirror reflects a bright sky, so the pair steps up rather than
    // changing character: bright blue broken over blue. Not C — the ground
    // pass reads cyan as leyline light and lifts it out of the clash, which
    // is right for the rings above and wrong for the body of the water.
    // The sixteen-bit game has colours enough to put the sky itself in it.
    if (sixteenBit() && daylight()) return stillWater(wx, wy, t, far, 2);
    if (hash(ix >> 1, iy >> 1) < 85 && (ix + iy) % 2 === 0) {
      return daylight() ? BB : B;
    }
    return daylight() ? B : K;
  }
  if (gd < GROVE_R) {
    // The shore: a dark wet lip, then a silvered verge where the moon
    // catches the grass — brightest at the waterline, gone in a few paces.
    if (gd < POOL_R + 2.2) return B;
    if (gd < POOL_R + 10) {
      const vh = hash(ix, iy ^ 0x3c3c);
      if (vh < 350 * (1 - (gd - POOL_R - 2.2) / 8)) return BG;
      if (vh > 986) return W;
    }
    // The pilgrim path: bare trodden earth wandering in from the western
    // tree-gap to the water's edge, the one line that leads the eye (and
    // the feet) straight to the lady.
    if (gx < 4) {
      const wob = ((hash(ix >> 4, 991) % 5) - 2) * 0.9;
      if (Math.abs(gy - wob) < 3.2) {
        return hash(ix, iy + 17) < 55 ? W : bareEarth();
      }
    }
  }
  if (wx > TOWN.x0 - 30 && wx < TOWN.x1 && wy > TOWN.y0 && wy < TOWN.y1 + 30) {
    const kind = pavedAt(wx, wy);
    if (kind !== 0) return townGround(kind, wx, wy, sx, sy, footprint);
  }

  // --- village lane and yard: a swept yard, not moorland ---
  // Bare earth with a cobble stipple, and no mat over it — the village reads
  // as trodden ground precisely because the shading stops at its edge. That
  // edge is frayed against a coarse hash rather than drawn true: a clean
  // ellipse of bare earth reads as a plot someone pegged out, and the yard
  // has to stop short of the treeline anyway, or the ring of grass between
  // the two goes with it.
  const yx = (wx - VILLAGE_YARD.x) / VILLAGE_YARD.rx;
  const yy = (wy - VILLAGE_YARD.y) / VILLAGE_YARD.ry;
  const yard = Math.sqrt(yx * yx + yy * yy);
  const southLane =
    Math.abs(wx - VILLAGE_POS.x) < 17 && wy > VILLAGE_POS.y - 254 && wy < VILLAGE_YARD.y;
  if (
    yard < 1 - (hash(ix >> 3, iy >> 3) % 80) / 1000 ||
    southLane ||
    (yard < 1.6 && lowSun() && apron(wx, wy))
  ) {
    if (lowSun()) return swept(wx, wy, sx, sy, footprint);
    const cobble = hash(ix >> 1, iy >> 1);
    if (cobble < 95 && (ix + iy) % 3 === 0) return W;
    if ((iy & 15) === 0 && (ix & 7) < 3) return W;
    return bareEarth();
  }

  // --- the hermit's plot: the one bed of living green in the dead wood, and
  // the reason there is anything on his drying rack ---
  const hx = wx - (HERMITAGE_POS.x + 30);
  const hy = wy - (HERMITAGE_POS.y - 76);
  if (Math.abs(hx) < 46 && Math.abs(hy) < 30) {
    // Sown in rows, so it reads as tended rather than as a patch of weed.
    if (Math.abs(hy) > 26 || Math.abs(hx) > 42) return bareEarth();
    if (iy % 7 < 3 && hash(ix, iy + 3131) < 620) {
      return hash(ix, iy + 4242) < 90 ? BG : G;
    }
  }

  // --- the leyline: bright core, dithered fringe, shining to the horizon ---
  // The dark halves of the core's breaks and the fringe dither never return
  // black outright: they fall through to the mat, so the gaps in the light
  // show the turf beneath it — on the looks whose ground is soil rather than
  // void, a hard K here read as a burnt strip beside the light.
  // It goes under where the sand begins, in patches and then for good.
  const ax = Math.abs(wx);
  const desert = desertness(wy);
  if (wy < KEEP_POS.y && (desert === 0 || noise(hash, wx, wy, 21) > desert * 1.15)) {
    const core = Math.max(1.6, footprint * 0.7);
    // Broken along its length near to hand. Walk along the vein rather than
    // across it and a solid core lies over the whole near floor as one flat
    // cyan slab; dashed, it reads as light coming up through the turf.
    if (ax < core) {
      if (footprint > 3) return BC;
      // Broken irregularly, not on a modulo: a strict repeat up the middle
      // of the screen reads as a chain or a ladder rather than as light.
      if (hash(ix, iy) <= 660) return (iy & 3) === 0 ? BC : C;
    } else if (ax < core + 3.4) {
      if ((ix + iy) % 2 === 0) return C;
    } else if (ax < core + 6.4) {
      if (hash(ix, iy) < 140) return C;
    } else if (
      // And a wide, thinning spill either side: the ley is the one light
      // source on the moor, so the ground near it should know about it.
      // Sparse enough that it never competes with the core it is cast from.
      ax < core + 30 &&
      hash(ix, iy + 77) < 120 * (1 - (ax - core - 6.4) / 24)
    ) {
      // The spill used to thin by count alone — the same cyan, fewer of it,
      // which past a few paces is indistinguishable from grit. Graded down
      // the glow ramp it dims as well as thins, so the far edge of the light
      // is light rather than speckle.
      if (!LOOK.shades) return C;
      const out = (ax - core - 6.4) / 24;
      return out < 0.3 ? C : out < 0.62 ? RAMP_L0 + 3 : RAMP_L0 + 2;
    }
  }

  // --- the lands beyond, whose ground is not the moor's (see lands.ts) ---
  const mire = mireness(wx, wy);
  const waste = wasteness(wx, wy);
  const fells = fellness(wy);
  const strange = Math.min(1, mire + waste + fells + desert);
  const trod = trodden(wx, wy);
  lie.earth = trod > 0.3 && fells < 0.5 && desert < 0.5;
  lie.strange = strange;
  lie.mire = mire > 0.5;
  if (mire > 0.5 && trod < 0.2) {
    const wet = wetness(wx, wy);
    if (wet > 1) return stillWater(wx, wy, t, far, wet);
  }
  // What there is of green in the desert is round the one pool of water in it.
  const wet = desert > 0 ? fromPool(wx, wy) + (noise(hash, wx, wy, 23) - 0.5) * 0.5 : 9;
  if (wet < 1) return stillWater(wx, wy, t, far, wet > 0.86 ? 1.05 : 2);
  lie.green = Math.max(0, Math.min(1, (3.3 - wet) / 1.1));
  const hot = waste > 0.5 && trod < 0.2 ? heat(wx, wy) : 0;
  if (hot > 1) return molten(wx, wy, t, hot);

  // --- the mat: two octaves of noise dithered into a ramp ---
  let level = (fbm(hash, wx, wy, 90) * 0.62 + fbm(hash, wx, wy, 26) * 0.38) * MAT_DENSITY;

  // --- biome: dying woodland west, living greenwood east, moor between ---
  const dead = deadness(wx) * (1 - strange);
  const greenwood = band(wx, GREENWOOD_EDGE_X - 130, GREENWOOD_EDGE_X + 130) * (1 - strange);
  // The eastern wood keeps only a whisper of extra green: the concept's
  // forest floor is black-dominant, moss pooling between the trees rather
  // than a sward closing over — the bone trees need dark ground to stand on.
  level += greenwood * 0.05 - dead * 0.5;

  if (mire > 0) level -= mire * (0.08 + 0.3 * Math.max(0, wetness(wx, wy)));
  if (waste > 0) level += waste * (Math.max(0, hot) * 0.42 - 0.2);
  // Snow lies in long drifts, and is all but smooth.
  if (fells > 0) level += (0.5 + (fbm(hash, wx * 0.6, wy, 170) - 0.5) * 1.5 - level * 0.75) * fells;

  if (desert > 0) level += ((lie.green > 0.5 ? 0.62 + (level - 0.5) * 0.5 : sand(wx, wy, footprint)) - level) * desert;

  // --- the living ground ringing the sacred pool ---
  // A gentle lift only: the old 0.34 closed the mat into wall-to-wall mint
  // speckle and the grove lost every shadow it had. The grove reads sacred
  // by being CALMER than the moor — the sward smooths out (the tuft noise
  // below is damped by `grove`), and what light there is gathers at the
  // silvered verge and the glade on the water.
  const grove = gd < GROVE_R ? 1 - gd / GROVE_R : 0;
  level += 0.16 * grove;

  // --- moss patches: elliptical blooms on a coarse lattice ---
  const mx = Math.floor(wx / 56);
  const my = Math.floor(wy / 56);
  const mh = hash(mx, my ^ 0x55);
  if (mh < 300 && footprint < 6) {
    const cx = mx * 56 + 12 + (mh % 32);
    const cy = my * 56 + 12 + ((mh >> 3) % 32);
    const dx = wx - cx;
    const dy = (wy - cy) * 2.6;
    if (dx * dx + dy * dy < 230) level += 0.16;
  }

  // --- tufts standing proud, and bare scrapes worn through ---
  // Per-pixel detail only survives close up; further out it aliases into
  // noise, and the falloff is already thinning the field for us. Damped
  // toward the pool: the grove's sward is tended by something, and calm
  // ground against a busy moor is half of what makes it feel set apart.
  //
  // This is the one part of the shading that is not attribute-cheap. The
  // smooth field crosses at most one ramp step inside an 8x8 cell, so it
  // leaves the clash pass almost nothing to do (measured: 18 of 608 cells
  // over two colours). These per-pixel jumps are large enough to skip a step,
  // which takes it to 179 of 608. It stays because the pass absorbs it
  // invisibly — strays merge to the nearest ramp neighbour, which is a tonal
  // nudge rather than a break — and because without it the ground shades too
  // smoothly to read as 8-bit. Widen the jumps and that stops being true.
  if (footprint < 3) {
    const roll = hash(ix, iy);
    const tuft = flatGround() ? clumpedTuft(wx, wy, roll) : roll;
    // Nothing tufts in the dead wood. The moor's grass noise ran through the
    // band unchanged, which put green speckle across a floor whose whole
    // premise is that nothing grows on it.
    if (tuft < (70 + greenwood * 10) * (1 - grove * 0.8) * (1 - dead * 0.9) * (1 - Math.max(fells, waste, desert - lie.green))) {
      level += 0.22;
    } else if (tuft > 972 && grove < 0.3 && fells < 0.5 && desert < 0.5) level -= 0.4;
  }

  // --- the dead wood's floor: leaf litter, not turf ---
  // The band's ground was the mat at its darkest, unbroken: one flat brown
  // slab under white trees, and half of every westward frame spent saying
  // nothing. What is on it now is what the trees dropped when they died.
  //
  // Two layers, because doing it in one is a trap. Drifts come first and carry
  // no new hue at all — they only lift the mat, so the floor gains its texture
  // through the soil rungs it already had. The actual fallen leaves go on top
  // and stay small and sparse: at full saturation and any real coverage, amber
  // stops reading as leaves on a woodland floor and starts reading as litter
  // in the other sense of the word.
  if (dead > 0.2) {
    const dx0 = Math.floor(wx / 34);
    const dy0 = Math.floor(wy / 34);
    const dh = hash(dx0 ^ 0x1b7f, dy0);
    if (dh < 460) {
      const ddx = wx - (dx0 * 34 + 6 + (dh % 22));
      const ddy = (wy - (dy0 * 34 + 6 + ((dh >> 3) % 22))) * 1.8;
      if (ddx * ddx + ddy * ddy < 150) level += 0.24 * dead;
    }
  }
  if (dead > 0.2 && footprint < 2.2) {
    const cell = 5;
    const lx = Math.floor(wx / cell);
    const ly = Math.floor(wy / cell);
    const lh = hash(lx, ly ^ 0x3c1d);
    if (lh < 210 * dead * far) {
      const dx = wx - (lx * cell + (lh % cell));
      const dy = (wy - (ly * cell + ((lh >> 4) % cell))) * 1.6;
      if (dx * dx + dy * dy < 1.1 + (lh % 3) * 0.4) return lh % 4 === 0 ? R : Y;
    }
  }

  // The dead band never climbs into the ramp's living rungs, whatever the
  // noise, the moss and the drifts happen to add up to. The ground ladder runs
  // bare soil up through turf into full green, so a high enough peak in the
  // field grows grass in the one band that must not have any.
  //
  // This is a guard on the drifts above rather than a fix for something that
  // was wrong: measured over twelve frames deep in the wood, the ground
  // ladder's green rungs were 0.06% of ground pixels before this pass and the
  // drifts took that to 0.27%. Small either way — but it is the drifts' own
  // doing, so they pay for it, and the ceiling costs one subtraction.
  // Nor does the desert, for the same reason.
  const barren = Math.max(dead, lie.green > 0.5 ? 0 : desert);
  if (barren > 0) {
    const ceiling = bareRampTop() / (groundRamp().length - 1);
    level -= Math.max(0, level - ceiling) * barren;
  }

  // --- the ways: pale where the earth is trodden bare, dark where it is snow ---
  if (trod > 0) level += ((fells > 0.5 ? 0.34 : desert > 0.5 ? 0.5 : 0.66) - level) * Math.min(1, trod * 2.4);

  // --- loose stones scattered through it ---
  if (
    dead < 0.5 &&
    fells < 0.5 &&
    desert < 0.5 &&
    trod === 0 &&
    footprint < 2.5 &&
    hash(ix >> 2, iy >> 2) < 5 &&
    (ix & 3) < 2 &&
    (iy & 3) < 2
  ) {
    return W;
  }

  // The Spectrum has one green for all of it, and lays it over the sand.
  if (lie.green > 0 && !sixteenBit() && bayer(sx, sy) < lie.green * 0.62) return G;
  const lit = groundLevel(level, far);
  return flatGround() ? flatColour(lit, sx, sy) : rampColour(groundRamp(), lit, sx, sy);
}

// ------------------------------------------------------------------ features

/** Two standing stones and one across them, and a way between. */
export interface Arch {
  x: number;
  y: number;
  /** The bearing you go through it on. */
  turn: number;
  /** From the middle of the way to the middle of either post. */
  half: number;
  /** Half the width of a post at its foot. */
  girth: number;
  height: number;
  /** How much of the height is the stone on top. */
  slab: number;
}

const tomb = (x: number, y: number, height: number, turn = 0): Arch => ({
  x, y, turn, height, half: height * 0.36 + 9, girth: height * 0.09 + 3, slab: 0.27,
});

export const ARCHES: readonly Arch[] = [
  // The henge: five in a ring, each far taller than the mage and each facing
  // the middle, so that every one of them is a way in.
  ...[0, 1, 2, 3, 4].map((i) => {
    const a = (i / 5) * Math.PI * 2 + 0.3;
    return {
      x: HENGE_POS.x + Math.sin(a) * 150,
      y: HENGE_POS.y + Math.cos(a) * 150,
      turn: a, half: 41, girth: 14, height: 114, slab: 0.17,
    };
  }),
  { x: CIRCLE_POS.x, y: CIRCLE_POS.y, turn: 1.9, half: 27, girth: 8, height: 62, slab: 0.17 },
  tomb(GRAVES_POS.x + 4, GRAVES_POS.y + 74, 40),
  tomb(BARROWS_POS.x - 66, BARROWS_POS.y + 24, 38, 0.5),
  tomb(BARROWS_POS.x + 6, BARROWS_POS.y + 48, 48),
  tomb(BARROWS_POS.x + 78, BARROWS_POS.y + 20, 37, -0.5),
  // The tomb at the end of the high cairn's avenue.
  { x: CAIRN_POS.x, y: CAIRN_POS.y + 118, turn: 0, half: 38, girth: 13, height: 80, slab: 0.24 },
];

/** Where an arch's two posts stand. */
export function archPosts(arch: Arch): { x: number; y: number }[] {
  return [-1, 1].map((side) => ({
    x: arch.x + Math.cos(arch.turn) * arch.half * side,
    y: arch.y - Math.sin(arch.turn) * arch.half * side,
  }));
}

export interface Feature {
  /** It is one of `ARCHES`, and the low sun builds it instead of standing up a picture. */
  arch?: Arch;
  /** More than one picture of it, and how fast they turn over. */
  frames?: readonly Sprite[];
  fps?: number;
  /** Named so a scene can omit it — you cannot see the keep from its roof. */
  id?: string;
  x: number;
  y: number;
  sprite: Sprite;
  /** Body radius in world units. Omitted features can be walked through. */
  solid?: number;
  /** World height in units; width follows the sprite's aspect. */
  height: number;
  /** Landmarks stay visible (min on-screen scale) at any distance. */
  landmark?: boolean;
  /**
   * Level-of-detail swaps, best first: the first entry whose `minH`
   * (on-screen pixel height) the projection reaches is drawn instead of
   * `sprite`. Lets the keep grow a real facade as the player approaches.
   */
  lod?: ReadonlyArray<{ minH: number; sprite: Sprite }>;
  /** Part of the land rather than a creature on it: see scenery.ts. */
  scenery?: boolean;
}

const CHUNK = 96;
const chunkCache = new Map<string, Feature[]>();

/**
 * The keep, as masonry rather than a poster: two towers, a curtain wall,
 * and a gatehouse built from two piers under a lintel. A warded oak door
 * closes the opening and marks the direct transition into the roofed hall.
 */
export const KEEP_BOXES: readonly Box[] = [
  // Four corner towers establish the same footprint as the nine-cell hall.
  { x: KEEP_POS.x - 108, y: KEEP_POS.y - 124, w: 72, d: 72, base: 0, top: 120, detail: "tower" },
  { x: KEEP_POS.x + 108, y: KEEP_POS.y - 124, w: 72, d: 72, base: 0, top: 104, detail: "tower" },
  { x: KEEP_POS.x - 108, y: KEEP_POS.y + 124, w: 72, d: 72, base: 0, top: 108, detail: "tower" },
  { x: KEEP_POS.x + 108, y: KEEP_POS.y + 124, w: 72, d: 72, base: 0, top: 96, detail: "tower" },
  // Front wall split around a real 56-unit opening, plus the other sides.
  { x: KEEP_POS.x - 86, y: KEEP_GATE_Y + 14, w: 116, d: 28, base: 0, top: 76, detail: "wall" },
  { x: KEEP_POS.x + 86, y: KEEP_GATE_Y + 14, w: 116, d: 28, base: 0, top: 76, detail: "wall" },
  { x: KEEP_POS.x, y: KEEP_POS.y + 146, w: 288, d: 28, base: 0, top: 76, detail: "wall" },
  { x: KEEP_POS.x - 130, y: KEEP_POS.y, w: 28, d: 320, base: 0, top: 76, detail: "wall" },
  { x: KEEP_POS.x + 130, y: KEEP_POS.y, w: 28, d: 320, base: 0, top: 76, detail: "wall" },
  // Gatehouse piers project south of the wall; the lintel is high enough to
  // pass beneath and is therefore absent from ground collision.
  { x: KEEP_POS.x - 44, y: KEEP_GATE_Y - 9, w: 32, d: 46, base: 0, top: 98, detail: "gate" },
  { x: KEEP_POS.x + 44, y: KEEP_GATE_Y - 9, w: 32, d: 46, base: 0, top: 98, detail: "gate" },
  { x: KEEP_POS.x, y: KEEP_GATE_Y - 8, w: 52, d: 3, base: 0, top: 70, detail: "opening" },
  { x: KEEP_POS.x, y: KEEP_GATE_Y - 9, w: 120, d: 46, base: 74, top: 98, detail: "gate" },
  // Crenellations use the same wall runs, so the silhouette follows the
  // collision footprint rather than an unrelated facade.
  ...crenellate(KEEP_POS.x - 108, KEEP_POS.y - 124, 72, 72, 120, 7),
  ...crenellate(KEEP_POS.x + 108, KEEP_POS.y - 124, 72, 72, 104, 7).filter(
    (_, i) => i !== 1 && i !== 4,
  ),
  ...crenellate(KEEP_POS.x - 108, KEEP_POS.y + 124, 72, 72, 108, 7),
  ...crenellate(KEEP_POS.x + 108, KEEP_POS.y + 124, 72, 72, 96, 7),
  ...crenellate(KEEP_POS.x - 86, KEEP_GATE_Y + 14, 116, 28, 76, 8),
  ...crenellate(KEEP_POS.x + 86, KEEP_GATE_Y + 14, 116, 28, 76, 8),
  ...crenellate(KEEP_POS.x, KEEP_POS.y + 146, 288, 28, 76, 18),
  ...crenellateY(KEEP_POS.x - 130, KEEP_POS.y, 28, 320, 76, 20),
  ...crenellateY(KEEP_POS.x + 130, KEEP_POS.y, 28, 320, 76, 20),
  ...crenellate(KEEP_POS.x, KEEP_GATE_Y - 9, 120, 46, 98, 8),
];

/** Merlons along the top of a box: the tooth-and-gap of a battlement. */
function crenellate(
  cx: number,
  cy: number,
  w: number,
  d: number,
  top: number,
  count: number,
): Box[] {
  const out: Box[] = [];
  const pitch = w / count;
  for (let i = 0; i < count; i += 2) {
    out.push({
      x: cx - w / 2 + pitch * (i + 0.5),
      y: cy,
      w: pitch * 0.86,
      d,
      base: top,
      top: top + 9,
    });
  }
  return out;
}

/** Merlons along a north/south wall. */
function crenellateY(
  cx: number,
  cy: number,
  w: number,
  d: number,
  top: number,
  count: number,
): Box[] {
  const out: Box[] = [];
  const pitch = d / count;
  for (let i = 0; i < count; i += 2) {
    out.push({
      x: cx,
      y: cy - d / 2 + pitch * (i + 0.5),
      w,
      d: pitch * 0.86,
      base: top,
      top: top + 9,
    });
  }
  return out;
}

/** Leaning rows of small stones about a place. */
function rows(o: { x: number; y: number }, all: ReadonlyArray<readonly [number, number, number, number]>): Feature[] {
  return all.map(([dx, dy, kind, height]) => ({
    x: o.x + dx,
    y: o.y + dy,
    sprite: [STONE_LEANING, MENHIR, SARSEN_TALL][kind],
    height,
  }));
}

/** Something to sit round, and on. */
function campfire(o: { x: number; y: number }): Feature[] {
  return [
    { x: o.x, y: o.y, sprite: HEARTH, frames: [HEARTH, HEARTH_ALT], fps: 5, height: 12 },
    { x: o.x + 36, y: o.y + 16, sprite: FALLEN_LOGS[0], height: 12 },
    { x: o.x - 10, y: o.y + 46, sprite: WOODPILE, height: 13 },
  ];
}

/** The fixed, hand-placed world: the stone circle and the henge. */
const PLACED: Feature[] = ([
  ...VILLAGE_PROPS,
  ...HERMITAGE_PROPS,

  // The village's own trees, composed rather than rolled for. The clearing
  // above takes the wood out wholesale, and a bald ellipse in the greenwood
  // looks as wrong as the thicket did — so a few go back, chosen for where
  // they stand: one great oak on the green beside the well, which is the
  // tree a village is built around; two behind the cottages, which put
  // canopy on the skyline without standing between you and a door; and a
  // pair either side of the lane's mouth, so the approach is a way in
  // through trees rather than an opening in a hedge. Nothing stands on the
  // square itself or in front of a frontage.
  ...(
    [
      { x: VILLAGE_POS.x - 58, y: VILLAGE_POS.y - 68, sprite: TREE_OAK, height: 96 },
      { x: VILLAGE_POS.x + 256, y: VILLAGE_POS.y + 120, sprite: TREE_OAK, height: 78 },
      { x: VILLAGE_POS.x - 228, y: VILLAGE_POS.y + 166, sprite: TREE_BIRCH, height: 66 },
      { x: VILLAGE_POS.x - 130, y: VILLAGE_POS.y + 210, sprite: TREE_OAK, height: 72 },
      { x: VILLAGE_POS.x - 78, y: VILLAGE_POS.y - 134, sprite: TREE_BIRCH, height: 62 },
      { x: VILLAGE_POS.x + 82, y: VILLAGE_POS.y - 134, sprite: TREE_OAK, height: 70 },
      { x: VILLAGE_POS.x + 234, y: VILLAGE_POS.y - 98, sprite: TREE_BIRCH, height: 58 },
    ] as const
  ).map((t) => ({ ...t })),
  // Scrub along the verge, where the swept ground gives out.
  ...(
    [
      { x: VILLAGE_POS.x - 108, y: VILLAGE_POS.y + 232, h: 13 },
      { x: VILLAGE_POS.x + 126, y: VILLAGE_POS.y + 230, h: 12 },
      { x: VILLAGE_POS.x - 232, y: VILLAGE_POS.y + 48, h: 11 },
      { x: VILLAGE_POS.x + 244, y: VILLAGE_POS.y + 36, h: 12 },
      { x: VILLAGE_POS.x - 44, y: VILLAGE_POS.y - 118, h: 10 },
    ] as const
  ).map((b) => ({ x: b.x, y: b.y, sprite: BUSH, height: b.h })),
  // The goblins' camp: a log to sit on and a fire. Their barrels are in KEGS.
  { x: CAMP_POS.x, y: CAMP_POS.y, sprite: HEARTH, frames: [HEARTH, HEARTH_ALT], fps: 5, height: 12 },
  { x: CAMP_POS.x + 34, y: CAMP_POS.y + 14, sprite: FALLEN_LOGS[0], height: 12 },
  { x: CAMP_POS.x + 8, y: CAMP_POS.y + 44, sprite: WOODPILE, height: 13 },
  // The graves: a tomb with its mouth open, and rows of stones going over.
  ...(
    [
      [-58, -44, 0, 17], [-20, -52, 1, 14], [22, -46, 2, 19], [60, -36, 0, 14],
      [-66, 2, 1, 16], [-26, -4, 2, 15], [18, 4, 0, 18], [62, 10, 1, 15],
      [-50, 46, 2, 18], [54, 52, 1, 17],
    ] as const
  ).map(([dx, dy, kind, height]) => ({
    x: GRAVES_POS.x + dx,
    y: GRAVES_POS.y + dy,
    sprite: [STONE_LEANING, MENHIR, SARSEN_TALL][kind],
    height,
  })),
  // The rookery: three dead pines standing clear above the wood.
  { x: ROOKERY_POS.x, y: ROOKERY_POS.y + 6, sprite: TREE_DEAD_PINE, height: 78 },
  { x: ROOKERY_POS.x - 46, y: ROOKERY_POS.y + 34, sprite: TREE_DEAD_PINE, height: 62 },
  { x: ROOKERY_POS.x + 40, y: ROOKERY_POS.y + 26, sprite: TREE_DEAD_PINE, height: 66 },
  // Opening tableau: pale sarsens establish the near, middle, and far planes
  // visible in the reference frame while remaining ordinary world objects.
  { x: 126, y: 220, sprite: SARSEN_FALLEN, height: 22 },
  { x: -138, y: 236, sprite: SARSEN_TALL, height: 62 },
  // And bone trees leaning in over the first steps of the ley, so the very
  // first frame is seen through the wood the way the concept frame is.
  {
    x: -88,
    y: 118,
    sprite: TREE_BONE_FAR,
    lod: [{ minH: 20, sprite: TREE_GNARLED_A }],
    height: 62,
  },
  {
    x: 102,
    y: 148,
    sprite: TREE_BONE_FAR,
    lod: [{ minH: 16, sprite: TREE_GNARLED_C }],
    height: 52,
  },
  {
    x: 174,
    y: 264,
    sprite: TREE_BONE_FAR,
    lod: [{ minH: 20, sprite: TREE_GNARLED_A }],
    height: 60,
  },
  // The tableau waymark stands beside the starting ley, so it carries the
  // seam — a cyan spark on the horizon the first time you look north.
  {
    x: 92,
    y: 244,
    sprite: MENHIR_LEY,
    height: 42,
    lod: [{ minH: 11, sprite: SARSEN_TALL }],
  },
  { x: -330, y: 700, sprite: SARSEN_TALL, height: 70 },
  { x: 260, y: 600, sprite: SARSEN_TALL, height: 68 },

  {
    x: CIRCLE_POS.x - 34,
    y: CIRCLE_POS.y - 14,
    sprite: STONE_L,
    height: 18,
    lod: [{ minH: 11, sprite: SARSEN_TALL }],
  },
  {
    x: CIRCLE_POS.x + 30,
    y: CIRCLE_POS.y - 10,
    sprite: MENHIR,
    height: 16,
    lod: [{ minH: 11, sprite: SARSEN_TALL }],
  },
  {
    x: CIRCLE_POS.x - 20,
    y: CIRCLE_POS.y + 26,
    sprite: STONE_M,
    height: 14,
    lod: [{ minH: 10, sprite: SARSEN_TALL }],
  },
  {
    x: CIRCLE_POS.x + 22,
    y: CIRCLE_POS.y + 22,
    sprite: STONE_L,
    height: 17,
    lod: [{ minH: 11, sprite: SARSEN_TALL }],
  },
  {
    x: CIRCLE_POS.x + 2,
    y: CIRCLE_POS.y + 34,
    sprite: STONE_S,
    height: 10,
    lod: [{ minH: 9, sprite: SARSEN_TALL }],
  },
  {
    x: CIRCLE_POS.x - 48,
    y: CIRCLE_POS.y + 6,
    sprite: MENHIR,
    height: 15,
    lod: [{ minH: 10, sprite: SARSEN_TALL }],
  },

  // Everything with a lintel, for the looks that have only a picture of one.
  ...ARCHES.map((arch) => ({
    x: arch.x,
    y: arch.y,
    sprite: arch.slab > 0.2 ? DOLMEN : TRILITHON,
    height: arch.height,
    landmark: arch.height > 70,
    arch,
  })),
  // The henge's outliers stand round its ring of arches. They are solid:
  // walking through a megalith is bad enough on its own, and it also puts the
  // eye inside a sprite, where even a capped billboard is a wall of grey.
  // One of the six lands inside the village, so it is dropped: the ring is
  // outliers fallen around the henge, and an outlier fewer on the far side is
  // not something anyone can count.
  ...[0, 1, 2, 3, 4, 5]
    .map((i) => {
      const a = (i / 6) * Math.PI * 2;
      return {
        x: HENGE_POS.x + Math.sin(a) * 250,
        y: HENGE_POS.y + Math.cos(a) * 250,
        sprite: i % 3 === 0 ? SARSEN_FALLEN : SARSEN_TALL,
        height: i % 3 === 0 ? 26 : 84,
        solid: i % 3 === 0 ? 26 : 14,
      };
    })
    .filter((s) => !inVillageClearing(s.x, s.y)),

  // The grove, composed rather than distributed. The old ring — eight
  // near-identical trees at one radius — read as a municipal hedge. Now the
  // willows lean over the water where the moon-glade lands, birches catch
  // the light in the middle distance, the elder oak stands north behind the
  // lady, and the west stays open for the pilgrim path, flanked by two
  // gate-stones where it passes the tree line. Bearings are chosen so the
  // pool reads framed from every approach, never fenced.
  ...(
    [
      { a: 0.85, r: 118, sprite: TREE_WILLOW, height: 66 },
      { a: -2.35, r: 126, sprite: TREE_WILLOW, height: 72 },
      { a: -0.3, r: 168, sprite: TREE_OAK, height: 86 },
      { a: 1.45, r: 150, sprite: TREE_BIRCH, height: 56 },
      { a: 2.2, r: 176, sprite: TREE_BIRCH, height: 60 },
      { a: -1.05, r: 182, sprite: TREE_BIRCH, height: 54 },
      { a: 2.75, r: 190, sprite: TREE_OAK, height: 66 },
      { a: -2.9, r: 196, sprite: TREE_OAK, height: 70 },
      // Gate-stones flanking the path's mouth in the western tree-gap.
      { a: -1.44, r: 148, sprite: SARSEN_TALL, height: 30 },
      { a: -1.72, r: 146, sprite: SARSEN_TALL, height: 24 },
      // Two mossed pilgrim stones at the water's edge.
      { a: -0.55, r: 86, sprite: SARSEN_TALL, height: 26 },
      { a: 1.15, r: 92, sprite: SARSEN_TALL, height: 18 },
    ] as const
  ).map((p) => ({
    x: GROVE_POS.x + Math.sin(p.a) * p.r,
    y: GROVE_POS.y + Math.cos(p.a) * p.r,
    sprite: p.sprite,
    height: p.height,
  })),
  // Reeds stand in the shallows' verge, and flower tufts drift through the
  // sward — small enough to only speak up close, which is exactly when the
  // grove has to feel tended.
  ...([0.5, 1.7, 2.9, -0.95, -2.05] as const).map((a, i) => ({
    x: GROVE_POS.x + Math.sin(a) * (66 + (i % 3) * 3),
    y: GROVE_POS.y + Math.cos(a) * (66 + ((i + 1) % 3) * 3),
    sprite: REEDS,
    height: 10 + (i % 3) * 2,
  })),
  ...([0.25, 1.0, 1.9, 2.6, 3.05, -0.6, -2.3, -2.75] as const).map((a, i) => ({
    x: GROVE_POS.x + Math.sin(a) * (84 + (i * 29) % 64),
    y: GROVE_POS.y + Math.cos(a) * (84 + ((i * 41) % 58)),
    sprite: FLOWERS,
    height: 4 + (i % 2),
  })),

  ...PLANTED,

  // ---- beyond the moor (lands.ts)
  // A pair of lit stones at each end of every way across, to be steered by.
  ...CROSSINGS.flatMap((c) =>
    [c.near, c.far].flatMap((end) => {
      const long = Math.hypot(c.far.x - c.near.x, c.far.y - c.near.y);
      const [ox, oy] = [((c.far.y - c.near.y) / long) * (c.w + 8), (-(c.far.x - c.near.x) / long) * (c.w + 8)];
      return [-1, 1].map((s) => ({ x: end.x + ox * s, y: end.y + oy * s, sprite: MENHIR_LEY, height: 38 }));
    }),
  ),
  ...WAYMARKS.map((p, i) => ({ ...p, ...(landAt(p.x, p.y) === "desert" ? { sprite: POST } : { sprite: MENHIR_LEY }), height: 26 + (i % 3) * 5 })),
  ...DESERT_THINGS,
  { x: TINKER_POS.x - 30, y: TINKER_POS.y + 22, sprite: HANDCART, height: 36, solid: 15 },
  { x: OASIS_POS.x - 8, y: OASIS_POS.y - 10, sprite: HEARTH, frames: [HEARTH, HEARTH_ALT], fps: 5, height: 12 },
  // The sunken graves, half under.
  ...rows(SUNKEN_POS, [
    [-62, -40, 0, 15], [-18, -48, 1, 12], [30, -44, 2, 17], [66, -22, 0, 12], [-70, 10, 1, 14],
    [-28, 6, 2, 13], [22, 12, 0, 16], [70, 26, 1, 13], [-46, 50, 2, 16], [34, 56, 0, 14],
  ]),
  // The drowned ring: seven stones in the water, and one down.
  ...[0, 1, 2, 3, 4, 5, 6].map((i) => {
    const a = (i / 7) * Math.PI * 2 + 0.45;
    return {
      x: RING_POS.x + Math.sin(a) * 124,
      y: RING_POS.y + Math.cos(a) * 124,
      sprite: i === 3 ? SARSEN_FALLEN : i % 3 === 1 ? STONE_LEANING : SARSEN_TALL,
      height: i === 3 ? 20 : i % 3 === 1 ? 44 : 62 + i * 3,
      solid: i === 3 ? 18 : 11,
    };
  }),
  // Dead pines where the crows are.
  { x: CARRION_POS.x, y: CARRION_POS.y + 4, sprite: TREE_DEAD_PINE, height: 80 },
  { x: CARRION_POS.x - 50, y: CARRION_POS.y + 30, sprite: TREE_DEAD_PINE, height: 60 },
  { x: CARRION_POS.x + 44, y: CARRION_POS.y + 38, sprite: TREE_DEAD_PINE, height: 70 },
  // The hollow is choked with them.
  ...[0, 1, 2, 3, 4, 5, 6, 7].map((i) => ({
    x: HOLLOW_POS.x + Math.sin(i * 0.8) * (84 + (i % 3) * 14),
    y: HOLLOW_POS.y + Math.cos(i * 0.8) * (84 + (i % 2) * 20),
    sprite: TREE_BONE_FAR,
    lod: [{ minH: 20, sprite: i & 1 ? TREE_GNARLED_A : TREE_GNARLED_C }],
    height: 46 + (i % 4) * 8,
  })),
  // The barrows: three tombs in a row on the open snow.
  { x: BARROWS_POS.x - 30, y: BARROWS_POS.y - 40, sprite: MENHIR, height: 24 },
  { x: BARROWS_POS.x + 40, y: BARROWS_POS.y - 46, sprite: STONE_LEANING, height: 20 },
  // The goblins have a fire even up here.
  ...campfire(SNOWCAMP_POS),
  ...campfire(RAIDERS_POS),
  // Beside the long bare stretches, whoever has taken to waiting there.
  ...campfire(BAND_POS),
  ...campfire(SOUTHROAD_POS),
  ...[0, 1, 2, 3, 4].map((i) => ({
    x: THICKET_POS.x + Math.sin(i * 1.26 + 0.5) * (66 + (i % 2) * 16),
    y: THICKET_POS.y + Math.cos(i * 1.26 + 0.5) * (66 + (i % 3) * 10),
    sprite: TREE_BONE_FAR,
    lod: [{ minH: 20, sprite: i & 1 ? TREE_GNARLED_A : TREE_GNARLED_C }],
    height: 48 + (i % 3) * 9,
  })),
  { x: GALLOWS_POS.x + 4, y: GALLOWS_POS.y + 16, sprite: TREE_DEAD_PINE, height: 76 },
  ...rows(GALLOWS_POS, [[-48, -6, 0, 15], [-20, 30, 2, 17], [40, -12, 1, 14], [58, 26, 0, 13]]),
  ...rows(WATCHERS_POS, [[-46, 0, 2, 58], [42, -14, 0, 40], [4, 46, 2, 50]]),
  ...rows(REEDS_POS, [[-50, -14, 1, 14], [-8, 30, 0, 16], [46, -4, 2, 15]]),
  ...rows(FROST_POS, [[-56, 8, 0, 16], [-20, 38, 2, 20], [22, 34, 1, 17], [58, 2, 0, 15]]),
  ...rows(STATUES_POS, [[-70, 24, 2, 44], [0, 52, 2, 52], [70, 20, 2, 40]]),
  // The high cairn: a way up to it between stones, and the tomb at the end.
  ...[-250, -170, -90].flatMap((y, i) =>
    [-1, 1].map((side) => ({
      x: CAIRN_POS.x + side * (46 + i * 9),
      y: CAIRN_POS.y + y,
      sprite: SARSEN_TALL,
      height: 56 + i * 9,
      solid: 11,
    })),
  ),
  // Stumps still standing in the cinders.
  ...[0, 1, 2, 3, 4, 5, 6, 7, 8].map((i) => ({
    x: CINDER_POS.x + Math.sin(i * 0.72 + 0.3) * (64 + (i % 3) * 26),
    y: CINDER_POS.y + Math.cos(i * 0.72 + 0.3) * (64 + (i % 2) * 34),
    sprite: TREE_DEAD_PINE,
    height: 44 + (i % 4) * 9,
  })),
] satisfies Feature[]).map((f) => ({ ...f, scenery: true }));

/** Off the ways, and out of the places that are meant to be open. */
function standsClear(f: Feature): boolean {
  // Nor where the wyrm turns over in its sleep: nothing tall is left there.
  if (f.height > 30 && Math.hypot((f.x + 520) / 235, (f.y - 420) / 165) < 1) return false;
  return (
    offTrack(f.x, f.y) > TRACK_HALF + 9 &&
    !onPitch(f.x, f.y) &&
    offBrink(f.x, f.y, f.height) &&
    !PLACES_BEYOND.some((p) => Math.abs(f.x - p.x) < p.open && Math.hypot(f.x - p.x, f.y - p.y) < p.open)
  );
}

/** Nothing grows on a bridge, or out of the water, or where it would hide the way over. */
function offBrink(x: number, y: number, height: number): boolean {
  if (!nearBorder(x, y)) return true;
  const { free, on } = lookAt(x, y);
  return on === null && free > (height > 20 ? 16 : 7);
}

/** What grows, or did, in the lands beyond the moor. */
function beyondFeatures(cx: number, cy: number, land: Exclude<Land, "moor">): Feature[] {
  const out: Feature[] = [];
  const roll = (n: number) => hash(cx * 11 + n * 5, cy * 13 + n * 17);
  const put = (h: number, sprite: Sprite, height: number, more?: Partial<Feature>) =>
    out.push({ x: cx * CHUNK + (h % CHUNK), y: cy * CHUNK + ((h * 7) % CHUNK), sprite, height, ...more });
  const bare = (h: number, height: number) =>
    put(h, TREE_BONE_FAR, height, { lod: [{ minH: 20, sprite: h & 1 ? TREE_GNARLED_A : TREE_GNARLED_C }] });
  if (land === "desert") {
    for (let i = 0; i < 2; i++) {
      const h = roll(i);
      const thing = strewn(h, cx * CHUNK, cy * CHUNK);
      if (thing) put(h, thing.sprite, thing.height);
      else if (h % 9 === 0) bare(h, 22 + (h % 4) * 7);
    }
  } else if (land === "mire") {
    for (let i = 0; i < 6; i++) {
      const h = roll(i);
      const x = cx * CHUNK + (h % CHUNK);
      const y = cy * CHUNK + ((h * 7) % CHUNK);
      const wet = wetness(x, y);
      // Reeds along the edge of the water, and trees back from it.
      if (wet > 0.55 && wet < 1.25) put(h, REEDS, 13 + (h % 4) * 3);
      else if (wet < 0.3 && h < 300) bare(h, 34 + (h % 4) * 9);
      else if (wet < 0.4 && h > 860) put(h, TREE_WILLOW, 52 + (h % 3) * 8);
      else if (wet < 0.5 && h > 700) put(h, DEAD_BRACKEN, 9 + (h % 3) * 2);
    }
    const s = roll(9);
    if (s < 170) put(s, s & 1 ? STONE_LEANING : BOULDER_MOSSY, 9 + (s % 4) * 4);
  } else if (land === "fells") {
    for (let i = 0; i < 3; i++) {
      const h = roll(i);
      if (h < 330) put(h, TREE_PINE_LIVE, 48 + (h % 5) * 11);
      else if (h < 410) put(h, TREE_DEAD_PINE, 34 + (h % 4) * 8);
    }
    const s = roll(9);
    if (s < 330) put(s, [BOULDER_MOSSY, STONE_LEANING, BOULDER_MOSSY, MENHIR][s % 4], 9 + (s % 5) * 3);
  } else {
    for (let i = 0; i < 3; i++) {
      const h = roll(i);
      if (h < 210) bare(h, 24 + (h % 4) * 7);
      else if (h < 300) put(h, TREE_DEAD_PINE, 30 + (h % 4) * 8);
    }
    const s = roll(9);
    if (s < 260) put(s, s % 3 === 0 ? SARSEN_FALLEN : BOULDER_MOSSY, 9 + (s % 4) * 3);
  }
  return out;
}

/**
 * How thickly the wood stands about a place, 0 to 1. It grows in stands with
 * open glades between, so there is always somewhere to be out of the trees and
 * somewhere else to be seen from it.
 */
function woodAt(x: number, y: number): number {
  return Math.max(0, Math.min(1, (noise(hash, x + 410, y - 230, 330) - 0.38) / 0.26));
}

function chunkFeatures(cx: number, cy: number): Feature[] {
  const key = `${cx},${cy}`;
  const hit = chunkCache.get(key);
  if (hit) return hit;

  const baseX = cx * CHUNK;
  const baseY = cy * CHUNK;
  const land = landAt(baseX + CHUNK / 2, baseY + CHUNK / 2);
  if (land !== "moor") {
    const far = beyondFeatures(cx, cy, land).filter(standsClear);
    for (const f of far) f.scenery = true;
    chunkCache.set(key, far);
    return far;
  }

  const out: Feature[] = [];
  const woods = baseX < WOODS_EDGE_X;
  const greenwood = baseX > GREENWOOD_EDGE_X;
  // The whole wood is bone trees now, per the concept frame: dense stands in
  // both wooded bands, a thinner scatter flanking the open moor so the ley
  // is always seen through trees. Only the grove keeps anything in leaf.
  // The tall silhouettes serve a hand-drawn far glyph until the projection
  // can afford the real art — shrunk past half size, two-pixel limbs lose
  // the block vote and a wood of elms becomes a wood of dashes.
  const treeRolls = greenwood || woods ? 5 : 2;
  for (let i = 0; i < treeRolls; i++) {
    const h = hash(cx * 5 + i, cy * 7 + i * 3);
    if (h < (greenwood ? 600 : woods ? 640 : 260)) {
      const kind = h % 8;
      const inWood = greenwood || woods;
      const x = baseX + (h % CHUNK);
      const y = baseY + ((h >> 3) % CHUNK);
      if (inWood && (h * 7) % 100 > 8 + woodAt(x, y) * 92) continue;
      const tree =
        kind < 3
          ? {
              sprite: TREE_BONE_FAR,
              lod: [{ minH: 20, sprite: TREE_GNARLED_A }],
              height: (inWood ? 44 : 36) + (h % 5) * 8,
            }
          : kind < 5
            ? {
                sprite: TREE_BONE_FAR,
                lod: [{ minH: 16, sprite: TREE_GNARLED_C }],
                height: (inWood ? 32 : 28) + (h % 4) * 7,
              }
            : kind < 7
              ? { sprite: TREE_GNARLED_B, height: 14 + (h % 3) * 6 }
              : { sprite: TREE_DEAD_PINE, height: 28 + (h % 4) * 6 };
      out.push({
        x,
        y,
        ...tree,
      });
    }
  }
  // The old wood's own understory: dead bracken thickly, since it is the band's
  // main body of colour at eye level and the thing that stops the middle
  // distance being empty dark between trunks — and fungus rationed hard, since
  // it is the brightest thing on the floor and scattered freely it would read
  // as flowers in a wood that is supposed to be dying.
  if (woods) {
    for (let i = 0; i < 2; i++) {
      const bh = hash((cx ^ 0x2c71) + i * 47, cy ^ 0x6b3d);
      if (bh < 520) {
        out.push({
          x: baseX + (bh % CHUNK),
          y: baseY + ((bh >> 5) % CHUNK),
          sprite: DEAD_BRACKEN,
          height: 9 + (bh % 4) * 2,
        });
      }
    }
    const fh = hash(cx ^ 0x77a3, cy ^ 0x1e59);
    if (fh < 150) {
      out.push({
        x: baseX + ((fh * 3) % CHUNK),
        y: baseY + ((fh * 5) % CHUNK),
        sprite: FUNGI_SHELF,
        height: 6 + (fh % 3),
      });
    }
  }
  // Scrub in the eastern wood — low living bracken under the dead canopy.
  if (greenwood) {
    for (let i = 0; i < 2; i++) {
      const sh = hash((cx ^ 0x51ed) + i * 31, cy ^ 0x2f9a);
      if (sh < 560) {
        out.push({
          x: baseX + (sh % CHUNK),
          y: baseY + ((sh >> 5) % CHUNK),
          sprite: BUSH,
          height: 11 + (sh % 4) * 3,
        });
      }
    }
  }
  // Fallen timber and small bright fungi break both woods into authored
  // clearings, rather than an even wall of tree cards. The hash also picks
  // which deadfall, so the wood is not one repeated log.
  if (greenwood || woods) {
    const dh = hash(cx ^ 0x63d1, cy ^ 0x4ac7);
    if (dh < 330) {
      out.push({
        x: baseX + ((dh * 3) % CHUNK),
        y: baseY + ((dh * 7) % CHUNK),
        sprite: dh < 190 ? FALLEN_LOGS[dh % FALLEN_LOGS.length] : MUSHROOM_PATCH,
        height: dh < 190 ? 14 : 10,
      });
    }
  }
  // Standing stones and mossy boulders, everywhere and no longer shy: the
  // concept scatters real monoliths through the trees, near player height,
  // not ankle stones. Menhirs within sight of the ley carry the live seam
  // instead of runes: waymarks answering the line they stand by.
  const bh = hash(cx ^ 0x9e37, cy ^ 0x79b9);
  if (bh < 240) {
    const kind = bh % 4;
    const sx = baseX + (bh % CHUNK);
    const stone =
      kind === 0
        ? { sprite: SARSEN_FALLEN, height: 10 + (bh % 4) * 3 }
        : kind === 1
          ? { sprite: STONE_LEANING, height: 9 + (bh % 4) * 3 }
          : kind === 2
            ? { sprite: BOULDER_MOSSY, height: 7 + (bh % 3) * 2 }
            : {
                sprite: Math.abs(sx) < 120 ? MENHIR_LEY : MENHIR,
                height: 16 + (bh % 5) * 4,
              };
    out.push({
      x: sx,
      y: baseY + ((bh >> 2) % CHUNK),
      ...stone,
    });
  }

  // Keep the leyline clear of clutter, and keep every named place genuinely
  // open — scattered woodland inside them would stand between the player and
  // the thing they came to see. The two western places need this most: the
  // dead wood is dense enough to swallow a stone circle whole.
  for (const f of out) f.scenery = true;
  const clear = out.filter((f) => {
    if (Math.abs(f.x) < 14 && f.y < KEEP_POS.y) return false;
    if (!standsClear(f)) return false;
    // Where the enchanted forest is, nothing of this is: it has its own (enchanted.ts).
    if (enchantment(f.x, f.y) > 0.1) return false;
    // The village needs this more than any of them. It stands east of
    // GREENWOOD_EDGE_X, where the chunk roll is at its densest — four
    // attempts a chunk at better than even odds — and it was the one named
    // place with no clearing at all, so the wood grew through the houses,
    // stood in the doorways and closed over the lane. Trees inside the
    // village are authored below, not rolled for.
    if (inVillageClearing(f.x, f.y) || inTown(f.x, f.y, 34) || Math.hypot(f.x - TINKER_POS.x, f.y - TINKER_POS.y) < 46 || onCliff(f.x, f.y, 34)) return false;
    if (Math.hypot(f.x - GROVE_POS.x, f.y - GROVE_POS.y) < GROVE_R) return false;
    if (Math.hypot(f.x - HENGE_POS.x, f.y - HENGE_POS.y) < HENGE_R) return false;
    if (Math.hypot(f.x - CIRCLE_POS.x, f.y - CIRCLE_POS.y) < CIRCLE_R) return false;
    if (
      Math.hypot(f.x - HERMITAGE_POS.x, f.y - HERMITAGE_POS.y) < HERMITAGE_R
    ) {
      return false;
    }
    return true;
  });
  for (const g of growthIn(baseX, baseY, CHUNK)) clear.push({ ...g, scenery: true });
  chunkCache.set(key, clear);
  return clear;
}

/**
 * Every door in the world, keep gate and cottage alike.
 *
 * The keep's threshold used to be a bespoke box test bolted to the side of
 * the update loop, which is why it was the only building you could walk into.
 * One list, one rule: come within `noticeAt` and the leaves swing; come within
 * `enterAt` with them clear and you are through.
 *
 * The gate takes two leaves rather than one — a fifty-unit slab swinging off a
 * single hinge is a barn door — and they open outward like every other door
 * here. Inward was the first instinct, and it made them invisible: swung back
 * into an unlit gateway a black leaf against a black opening says nothing at
 * all. Outward they come round against the moonlit ground in full view, and
 * because each leaf stays on its own side of the arch neither one sweeps the
 * line you walk up.
 */
export const DOORWAYS: readonly Doorway[] = [
  {
    id: "keep-gate",
    site: "keep",
    x: KEEP_POS.x,
    y: KEEP_GATE_Y + 28,
    halfW: 28,
    noticeAt: 96,
    enterAt: 36,
    doorstepY: KEEP_GATE_Y - 34,
    leaves: [
      {
        hx: KEEP_POS.x - 26,
        hy: KEEP_GATE_Y - 8,
        shut: Math.PI / 2,
        swing: 1.62,
        width: 26,
        base: 0,
        top: 70,
        detail: "door",
      },
      {
        hx: KEEP_POS.x + 26,
        hy: KEEP_GATE_Y - 8,
        shut: -Math.PI / 2,
        swing: -1.62,
        width: 26,
        base: 0,
        top: 70,
        detail: "door",
      },
    ],
  },
  ...VILLAGE_DOORWAYS,
  ...TOWN_DOORWAYS,
  TOWER_DOORWAY,
  CLEFT_DOORWAY,
  HOVEL_DOORWAY,
  CLIFF_DOORWAY,
];

/**
 * Solid footprints the hero cannot glide through. The keep is a wall, not a
 * poster: you pull up at its facade, with only the scripted door passable.
 */
const WORLD_COLLIDERS = [
  ...KEEP_BOXES,
  ...VILLAGE_BOXES,
  ...TOWN_BOXES,
  ...DARK_BOXES,
  ...CRAG_BOXES,
  ...HUT_BOXES,
  ...HERMITAGE_BOXES,
  ...RUIN_BOXES,
].filter(
  (box) =>
    box.base === 0 &&
    box.detail !== "door" &&
    box.detail !== "timberDoor" &&
    box.detail !== "opening",
);
const OUTDOOR_BODY_R = 10;
const MEGALITHS: ReadonlyArray<{ x: number; y: number; solid?: number }> = [
  ...PLACED.filter((f) => f.solid !== undefined),
  ...Object.values(LEY_STONE_SPOTS).map((p) => ({ ...p, solid: 9 })),
  ...STANDING_BONES.map((r) => ({ x: r.x, y: r.y, solid: r.girth * 0.6 })),
  ...FANGS.map(([x, y, r]) => ({ x: TOWER_POS.x + x, y: TOWER_POS.y + y, solid: r })),
  ...SPURS.map(([x, y, r]) => ({ x: CLEFT_POS.x + x, y: CLEFT_POS.y + y, solid: r * 0.8 })),
  ...HUT_POSTS.map(([x, y]) => ({ x: HOVEL_POS.x + x, y: HOVEL_POS.y + y, solid: 2 })),
  ...ARCHES.flatMap((arch) => archPosts(arch).map((p) => ({ ...p, solid: arch.girth * 0.8 }))),
  ...HOSTS.map((t) => ({ x: t.x, y: t.y, solid: t.girth * 1.15 })),
];

/** Barrels, and what is in them does not like lightning (see drops.ts). */
export const KEGS: ReadonlyArray<readonly [x: number, y: number, height: number]> = [
  [CAMP_POS.x - 36, CAMP_POS.y + 22, 15],
  [CAMP_POS.x - 24, CAMP_POS.y + 30, 13],
  [CAMP_POS.x + 34, CAMP_POS.y - 34, 15],
  // Off the back of the cart the road goblins stopped.
  [132, 840, 15],
  [144, 848, 13],
  // Stores for the guard, stacked where the guard stands.
  [KEEP_POS.x - 74, KEEP_POS.y - 214, 15],
  [KEEP_POS.x - 84, KEEP_POS.y - 224, 13],
  [KEEP_POS.x + 76, KEEP_POS.y - 216, 15],
  // And wherever else anything has been carried off to.
  [SNOWCAMP_POS.x - 34, SNOWCAMP_POS.y + 26, 15],
  [SNOWCAMP_POS.x + 40, SNOWCAMP_POS.y - 24, 14],
  [RAIDERS_POS.x - 44, RAIDERS_POS.y + 18, 15],
  [RAIDERS_POS.x - 34, RAIDERS_POS.y + 30, 13],
  [RAIDERS_POS.x + 46, RAIDERS_POS.y - 26, 15],
  [BAND_POS.x - 36, BAND_POS.y + 22, 15],
  [SOUTHROAD_POS.x + 40, SOUTHROAD_POS.y - 22, 15],
  [SOUTHROAD_POS.x + 51, SOUTHROAD_POS.y - 12, 13],
  [FORT_POS.x - 92, FORT_POS.y - 104, 15],
  [FORT_POS.x + 118, FORT_POS.y + 26, 15],
  [FORT_POS.x + 128, FORT_POS.y + 38, 13],
  [SLAG_POS.x + 62, SLAG_POS.y - 20, 14],
  [TEMPLE_POS.x + 96, TEMPLE_POS.y + 26, 15],
  [TEMPLE_POS.x + 108, TEMPLE_POS.y + 38, 13],
];

function blocked(x: number, y: number): boolean {
  return built(x, y) || underCap(x, y) || barred(x, y);
}

/** Whether there is room to stand there. */
export const roomToStand = (x: number, y: number): boolean => !blocked(x, y);
/** And whether there would be if it were not for the toadstools. */
export const roomButForCaps = (x: number, y: number): boolean => !built(x, y) && !barred(x, y);

/** Whatever would stop a thing thrown. */
export function stopsBolts(x: number, y: number): boolean {
  return built(x, y) || walled(x, y);
}

/** The toadstools that are too low to walk under. A jump is what gets on to them. */
const LOW_CAPS = CAPS.filter((c) => c.h < 42);
const underCap = (x: number, y: number) => LOW_CAPS.some((c) => Math.hypot(x - c.x, y - c.y) < c.r * 0.9 + OUTDOOR_BODY_R);

function built(x: number, y: number): boolean {
  // Only the handful of authored megaliths are solid; the scattered woodland
  // stays walk-through, or the greenwood becomes a maze of invisible posts.
  return (
    rockOnMoor(x, y, OUTDOOR_BODY_R - 1) ||
    WORLD_COLLIDERS.some(
      (box) =>
        Math.abs(x - box.x) < box.w / 2 + OUTDOOR_BODY_R &&
        Math.abs(y - box.y) < box.d / 2 + OUTDOOR_BODY_R,
    ) ||
    MEGALITHS.some((f) => {
      const dx = x - f.x;
      const dy = y - f.y;
      const reach = (f.solid ?? 0) + OUTDOOR_BODY_R;
      return dx * dx + dy * dy < reach * reach;
    })
  );
}

/** Behind the keep's own walls, where nobody walks but what flies may die. */
function walledIn(x: number, y: number): boolean {
  return (
    Math.abs(x - KEEP_POS.x) < KEEP_SIZE.width / 2 + 6 && Math.abs(y - KEEP_POS.y) < KEEP_SIZE.depth / 2 + 6
  );
}

/** The nearest ground to (x, y) that can be stood on, on the way to `to`. */
export function clearOf(x: number, y: number, to: { x: number; y: number }): { x: number; y: number } {
  const far = Math.hypot(to.x - x, to.y - y) || 1;
  for (let d = 0; d < far; d += 5) {
    const at = { x: x + ((to.x - x) * d) / far, y: y + ((to.y - y) * d) / far };
    if (!blocked(at.x, at.y) && !walledIn(at.x, at.y)) return at;
  }
  return { x: to.x, y: to.y };
}

/**
 * Slide a move against solid footprints: try the full move, then each axis
 * alone, so grazing a wall glides along it instead of sticking.
 */
export function resolveMove(
  fromX: number,
  fromY: number,
  toX: number,
  toY: number,
): { x: number; y: number } {
  // Whatever is already inside a wall can always walk out of it.
  if (!blocked(toX, toY) || blocked(fromX, fromY)) return { x: toX, y: toY };
  if (barred(toX, toY)) {
    const at = alongBrink(fromX, fromY, toX, toY);
    return built(at.x, at.y) ? { x: fromX, y: fromY } : at;
  }
  if (!blocked(toX, fromY)) return { x: toX, y: fromY };
  if (!blocked(fromX, toY)) return { x: fromX, y: toY };
  return { x: fromX, y: fromY };
}

/** All features within `radius` of (x, y), plus every landmark. */
export function featuresNear(x: number, y: number, radius: number): Feature[] {
  const out: Feature[] = [];
  const c0x = Math.floor((x - radius) / CHUNK);
  const c1x = Math.floor((x + radius) / CHUNK);
  const c0y = Math.floor((y - radius) / CHUNK);
  const c1y = Math.floor((y + radius) / CHUNK);
  for (let cy = c0y; cy <= c1y; cy++) {
    for (let cx = c0x; cx <= c1x; cx++) out.push(...chunkFeatures(cx, cy));
  }
  for (const f of PLACED) {
    const dx = f.x - x;
    const dy = f.y - y;
    if (f.landmark || dx * dx + dy * dy < radius * radius) out.push(f);
  }
  return out;
}
