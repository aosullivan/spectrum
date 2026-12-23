// What is left standing beyond the moor, in the same masonry as the keep.

import { FORT_POS, TEMPLE_POS, WATCHTOWER_POS, type Spot } from "@/lib/rpg/lands";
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

/**
 * A hill of steps with the top gone, and what is left of the way up to it: two
 * rows of pillars, some broken short and all of them up to the knees in sand.
 */
export const TEMPLE_BOXES: readonly Box[] = [
  at(TEMPLE_POS, 0, -96, 236, 176, 24),
  at(TEMPLE_POS, 0, -104, 178, 128, 50, "wall", 24),
  at(TEMPLE_POS, -4, -110, 122, 88, 78, "wall", 50),
  at(TEMPLE_POS, -14, -114, 64, 54, 104, "wall", 78),
  ...([[-58, 36, 58], [58, 36, 40], [-58, 92, 30], [58, 92, 60], [-58, 148, 52], [58, 148, 20], [-58, 204, 18], [58, 204, 46]] as const).map(
    ([x, y, tall]) => at(TEMPLE_POS, x, y, 17, 17, tall),
  ),
  at(TEMPLE_POS, -150, 30, 16, 118, 22),
  at(TEMPLE_POS, 154, 64, 16, 92, 15),
];

/** Each, with where it is and how far off it is still drawn as built. */
export const RUINS: ReadonlyArray<Spot & { cull: number; boxes: readonly Box[] }> = [
  { ...FORT_POS, cull: 820, boxes: FORT_BOXES },
  { ...WATCHTOWER_POS, cull: 760, boxes: WATCHTOWER_BOXES },
  { ...TEMPLE_POS, cull: 860, boxes: TEMPLE_BOXES },
];
export const RUIN_BOXES: readonly Box[] = RUINS.flatMap((r) => r.boxes);
