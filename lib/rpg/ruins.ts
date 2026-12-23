// What is left standing beyond the moor, in the same masonry as the keep.

import { FORT_POS, WATCHTOWER_POS, type Spot } from "@/lib/rpg/lands";
import type { Box } from "@/lib/rpg/structures";

const at = (o: Spot, x: number, y: number, w: number, d: number, top: number, detail: Box["detail"] = "wall", base = 0): Box => ({
  x: o.x + x,
  y: o.y + y,
  w,
  d,
  base,
  top,
  detail,
});

/**
 * Four walls with holes in them, and the way in from the south. There has to be
 * room inside to get out of the king's way: any closer and a wall is what kills.
 */
export const FORT_BOXES: readonly Box[] = [
  at(FORT_POS, -118, -148, 124, 16, 46),
  at(FORT_POS, 110, -148, 108, 16, 32),
  at(FORT_POS, -54, -148, 16, 24, 62),
  at(FORT_POS, 54, -148, 16, 24, 50),
  at(FORT_POS, -176, -64, 16, 108, 38),
  at(FORT_POS, -176, 76, 16, 84, 24),
  at(FORT_POS, 176, -70, 16, 84, 20),
  at(FORT_POS, 176, 60, 16, 108, 42),
  at(FORT_POS, -84, 148, 136, 16, 50),
  at(FORT_POS, 100, 148, 114, 16, 28),
  at(FORT_POS, -176, 148, 60, 60, 92, "tower"),
  at(FORT_POS, -188, 160, 30, 30, 114, "tower", 92),
  at(FORT_POS, 176, 148, 54, 54, 70, "tower"),
  at(FORT_POS, 176, -148, 54, 54, 56, "tower"),
  at(FORT_POS, -176, -148, 50, 50, 34, "tower"),
];

/** The height of the tower's broken top, for what sits on it. */
export const WATCHTOWER_TOP = 82;
export const WATCHTOWER_BOXES: readonly Box[] = [
  at(WATCHTOWER_POS, 0, 0, 66, 66, WATCHTOWER_TOP, "tower"),
  at(WATCHTOWER_POS, -20, 18, 26, 30, WATCHTOWER_TOP + 26, "tower", WATCHTOWER_TOP),
  at(WATCHTOWER_POS, 62, 10, 58, 14, 22),
  at(WATCHTOWER_POS, -56, -24, 46, 14, 14),
];

/** Each, with where it is and how far off it is still drawn as built. */
export const RUINS: ReadonlyArray<Spot & { cull: number; boxes: readonly Box[] }> = [
  { ...FORT_POS, cull: 820, boxes: FORT_BOXES },
  { ...WATCHTOWER_POS, cull: 760, boxes: WATCHTOWER_BOXES },
];
export const RUIN_BOXES: readonly Box[] = RUINS.flatMap((r) => r.boxes);
