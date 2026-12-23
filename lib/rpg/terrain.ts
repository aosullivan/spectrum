// Rolling relief for the open world: smooth value-noise hills, flattened to
// level aprons around every built site so walls, stones and the leyline road
// keep their footing. Height is a pure function of world position — the same
// determinism rule as the rest of the terrain.

import { CROSSINGS, lieAt } from "@/lib/rpg/borders";
import { FOREST_POS, REACH } from "@/lib/rpg/boughs";
import { HERMITAGE_POS, HERMITAGE_R } from "@/lib/rpg/hermitage";
import {
  BONES_POS,
  CAIRN_POS,
  FORT_POS,
  MOUTH_POS,
  OASIS_POS,
  RING_POS,
  TEMPLE_POS,
  WATCHTOWER_POS,
  desertness,
  fellness,
  mireness,
} from "@/lib/rpg/lands";
import { CLEFT_POS, CLIFF_POS, HOVEL_POS, TOWER_POS } from "@/lib/rpg/thresholds";
import { TOWN_POS } from "@/lib/rpg/town";
import { LOOK } from "@/lib/rpg/look";
import { hash } from "@/lib/rpg/screen";
import {
  CIRCLE_POS,
  GROVE_POS,
  GROVE_R,
  HENGE_POS,
  KEEP_POS,
  VILLAGE_POS,
} from "@/lib/rpg/world";

/** Smoothly interpolated lattice noise, 0..1. */
function vnoise(x: number, y: number, cell: number, seed: number): number {
  const gx = Math.floor(x / cell);
  const gy = Math.floor(y / cell);
  const fx = x / cell - gx;
  const fy = y / cell - gy;
  const sx = fx * fx * (3 - 2 * fx);
  const sy = fy * fy * (3 - 2 * fy);
  const h00 = hash(gx ^ seed, gy);
  const h10 = hash((gx + 1) ^ seed, gy);
  const h01 = hash(gx ^ seed, gy + 1);
  const h11 = hash((gx + 1) ^ seed, gy + 1);
  const a = h00 + (h10 - h00) * sx;
  const b = h01 + (h11 - h01) * sx;
  return (a + (b - a) * sy) / 999;
}

/** Level aprons: centre, fully-flat radius, and feather-out radius. */
const APRONS: ReadonlyArray<{ x: number; y: number; r0: number; r1: number }> = [
  { x: KEEP_POS.x, y: KEEP_POS.y, r0: 280, r1: 460 },
  { x: VILLAGE_POS.x, y: VILLAGE_POS.y, r0: 210, r1: 340 },
  { x: GROVE_POS.x, y: GROVE_POS.y, r0: GROVE_R + 30, r1: GROVE_R + 150 },
  { x: HENGE_POS.x, y: HENGE_POS.y, r0: 250, r1: 390 },
  { x: CIRCLE_POS.x, y: CIRCLE_POS.y, r0: 120, r1: 210 },
  { x: HERMITAGE_POS.x, y: HERMITAGE_POS.y, r0: HERMITAGE_R + 40, r1: HERMITAGE_R + 170 },
  { x: FORT_POS.x, y: FORT_POS.y, r0: 275, r1: 420 },
  { x: WATCHTOWER_POS.x, y: WATCHTOWER_POS.y, r0: 120, r1: 230 },
  { x: RING_POS.x, y: RING_POS.y, r0: 150, r1: 280 },
  { x: CAIRN_POS.x, y: CAIRN_POS.y, r0: 120, r1: 250 },
  { x: TOWN_POS.x, y: TOWN_POS.y, r0: 325, r1: 450 },
  { x: TOWER_POS.x, y: TOWER_POS.y, r0: 210, r1: 380 },
  { x: CLEFT_POS.x, y: CLEFT_POS.y - 10, r0: 180, r1: 320 },
  { x: HOVEL_POS.x, y: HOVEL_POS.y - 20, r0: 120, r1: 230 },
  { x: CLIFF_POS.x, y: CLIFF_POS.y, r0: 300, r1: 430 },
  { x: OASIS_POS.x + 20, y: OASIS_POS.y - 10, r0: 120, r1: 250 },
  { x: BONES_POS.x, y: BONES_POS.y, r0: 130, r1: 250 },
  { x: TEMPLE_POS.x, y: TEMPLE_POS.y, r0: 220, r1: 350 },
  { x: MOUTH_POS.x, y: MOUTH_POS.y, r0: 165, r1: 290 },
  // So that a bridge is seen before he is on it.
  ...CROSSINGS.map((c) => ({ x: (c.near.x + c.far.x) / 2, y: (c.near.y + c.far.y) / 2, r0: 100, r1: 270 })),
  // All of what is over it is drawn from ground at nought, so it is all level.
  { ...FOREST_POS, r0: REACH, r1: REACH + 170 },
];

/**
 * A dune: up the long side of it with the wind, and down the short one. They run
 * across the way south in long bent lines, no two as high as each other.
 */
function dunes(x: number, y: number): number {
  const u = (x * 0.4 - y * 0.92) / 250 + vnoise(x, y, 360, 0x2b) * 2.2;
  const f = u - Math.floor(u);
  const s = f < 0.7 ? f / 0.7 : (1 - f) / 0.3;
  return s * s * (3 - 2 * s) * (10 + 26 * vnoise(x, y, 290, 0x77));
}

function smooth01(t: number): number {
  const c = Math.min(1, Math.max(0, t));
  return c * c * (3 - 2 * c);
}

/**
 * Ground elevation at a world point, in world units. Zero when the look has
 * hills off, and zero along the leyline corridor and inside site aprons —
 * the road runs the valley floor, which is also why you can see it at all.
 */
export function terrainHeight(wx: number, wy: number): number {
  if (!LOOK.hills) return 0;
  const { keep, add } = lieAt(wx, wy);
  return keep === 0 ? add : rolling(wx, wy) * keep + add;
}

/** That, but for the river banks and the mountains and whatever else lies between the lands. */
function rolling(wx: number, wy: number): number {
  // Level ground first: it is asked about tens of thousands of times a frame,
  // and round the keep and the village most of the answers are nought.
  const desert = desertness(wy);
  let factor = Math.max(desert, smooth01((Math.abs(wx) - 30) / 95));
  if (factor === 0) return 0;
  for (const a of APRONS) {
    const dx = wx - a.x;
    const dy = wy - a.y;
    const d2 = dx * dx + dy * dy;
    if (d2 >= a.r1 * a.r1) continue;
    if (d2 <= a.r0 * a.r0) return 0;
    factor = Math.min(factor, smooth01((Math.hypot(dx, dy) - a.r0) / (a.r1 - a.r0)));
  }
  // Two octaves: long moor swells and short heather humps.
  const swell = (vnoise(wx, wy, 310, 0x51) - 0.5) * 2 * 46;
  const humps = (vnoise(wx, wy, 92, 0x9d) - 0.5) * 2 * 9;
  // A mire lies level, and a fell does not.
  const lie = (swell + humps) * factor * (1 - mireness(wx, wy) * 0.75 + fellness(wy) * 0.3 - desert * 0.7);
  return desert > 0 ? lie + dunes(wx, wy) * desert * factor : lie;
}
