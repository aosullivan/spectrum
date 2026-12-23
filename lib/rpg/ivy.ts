// The ivy over the crack in the cliff.
//
// It hangs in front of the rock, not on it, so it can be drawn aside: which it
// is, a little, by whatever draught comes down the stair behind it, and all the
// way by anybody who comes close.

import { CLIFF_AT, MOUTH } from "@/lib/rpg/cliffrock";
import { noise } from "@/lib/rpg/dither";
import { CLEAR, facing, upright, viewOf } from "@/lib/rpg/facade";
import { FOCAL, type CameraState } from "@/lib/rpg/projection";
import { hash } from "@/lib/rpg/screen";
import { ivy } from "@/lib/rpg/skins";
import type { FaceDraw } from "@/lib/rpg/structures";

/** As much of the wall as it covers, to either side of the crack, and how high. */
const WIDE = { west: 40, east: 34 };
const TALL = 124;

/** `cam` is on the moor; `open` is how far it has been drawn aside, of 1. */
export function collectIvy(cam: CameraState, open: number, t: number): FaceDraw[] {
  const mid = CLIFF_AT.x + MOUTH.x;
  const y = CLIFF_AT.y + MOUTH.y - 1.5;
  const v = viewOf(cam);
  const within = v.ey > y;
  const light = facing("south") * (within ? 0.34 : 1.15);
  const job = upright(v, [mid + WIDE.east, y], [mid - WIDE.west, y], 0, TALL, 0, (along, h, z, sx, sy) => {
    // Along it from the middle of the crack, going east, as it hangs just now.
    const u = WIDE.east - along;
    const low = Math.max(0, 1 - h / 70);
    const sway = (Math.sin(t * 1.1 + u * 0.14) * 1.5 + Math.sin(t * 2.3 + u * 0.4) * 0.5) * low;
    const held = Math.sign(u) * open * 13 * Math.min(1, low * 1.7) * Math.max(0, 1 - Math.abs(u) / 40);
    const at = u - held + sway;
    // What is drawn aside hangs in a bunch down either edge of the crack.
    const gap = open * 13.5 * Math.min(1, low * 2.4);
    if (Math.abs(u + sway) < gap + (noise(hash, h, u > 0 ? 7 : 3, 6) - 0.5) * 4) return CLEAR;
    const rope = noise(hash, at, 21, 3.4);
    const over = Math.abs(u) < MOUTH.half + 6;
    if (h < (over ? 1 + rope * 9 : (rope - 0.3) * 40 + Math.abs(u) * 1.2)) return CLEAR;
    const top = TALL - 6 - noise(hash, at, 60, 13) * 42 - rope * 14 - Math.abs(u) * 0.5;
    if (h > top) return CLEAR;
    const side = (u < 0 ? WIDE.west : WIDE.east) - 4 - noise(hash, h, u < 0 ? 11 : 31, 12) * 13;
    if (Math.abs(u) > side) return CLEAR;
    const strand = Math.abs(rope - 0.5) < 0.06 ? 0.62 : 1;
    return ivy(at, h, light * strand * (top - h < 5 ? 0.8 : 1), z / FOCAL, sx, sy);
  }, true);
  return job ? [job] : [];
}
