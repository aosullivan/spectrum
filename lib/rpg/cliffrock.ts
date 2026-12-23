// The shape of the cliff that stands up out of the dead wood, west of where
// the ley comes in.
//
// This is only how high the rock is at any point of it, so that the moor can
// know what cannot be walked through without knowing what is inside. What is
// cut into it, and what is on the top, is cliff.ts; both of them measure from
// its own south-west corner, and one is laid exactly over the other, so that
// the rock seen from the moor and the rock climbed are the same rock.

import { noise } from "@/lib/rpg/dither";
import { hash } from "@/lib/rpg/screen";
import { CLIFF_POS } from "@/lib/rpg/thresholds";
import type { Box } from "@/lib/rpg/structures";
import type { Doorway } from "@/lib/rpg/village";

/** How much ground it is measured over, with a margin all round it that is only grass. */
export const CLIFF_W = 464;
export const CLIFF_D = 512;
/** How high the top is. */
export const CLIFF_TOP = 200;
/** Its south-west corner, on the moor. */
export const CLIFF_AT = { x: CLIFF_POS.x - CLIFF_W / 2, y: CLIFF_POS.y - CLIFF_D / 2 };

/** The crack at the foot of it: in the angle of a buttress, where nobody coming from the east can see it. */
export const MOUTH = { x: 200, y: 96, half: 16 };
/** The way up the west face: from here to here, and how high at each. */
export const LEDGE = { x0: 40, x1: 80, y0: 192, y1: 424, low: 65, high: 165 };

/** How far inside a box a point is; less than nothing is outside it. */
const within = (x: number, y: number, x0: number, y0: number, x1: number, y1: number) => Math.min(x - x0, x1 - x, y - y0, y1 - y);

/** The height of the rock at a point of it, or nothing where there is none. */
export function rockAt(x: number, y: number): number {
  const n = noise(hash, x + 40, y + 9, 30);
  const m = noise(hash, x, y + 300, 11);
  const bite = (n - 0.5) * 22 + (m - 0.5) * 8;
  // The buttress, and the crest that runs back from it to the west.
  const spur = within(x, y, 236, 44, 420, 204) + bite * 0.8;
  const crest = within(x, y, 40, MOUTH.y, 244, 192) + (y < 150 && Math.abs(x - MOUTH.x) > 34 ? bite * 0.7 : 0);
  if (crest > 0) return 248 + n * 30 - Math.max(0, 10 - crest) * 2.4;
  if (spur > 0) return 178 + n * 52 + Math.min(34, spur * 1.1);
  // The top, and the ridge down the west side of it that the way up is behind.
  const top = within(x, y, 80, 190, 424, 472);
  if (top > 0) {
    const ridge = Math.max(136 - x, 0);
    if (ridge > 0) return 222 + n * 26;
    const edge = Math.min(424 - x, 472 - y) + bite;
    // The last of it is further down than he will step: there would be no stepping back.
    return edge < 0 ? 0 : edge < 9 ? 142 + m * 40 : edge < 16 ? 172 + n * 14 : CLIFF_TOP;
  }
  if (within(x, y, LEDGE.x0, LEDGE.y0, LEDGE.x1, 472) > 0) return y > LEDGE.y1 ? 214 + n * 26 : LEDGE.low;
  // What has come down off it, lying about the foot.
  const out = Math.max(spur, within(x, y, 80, 190, 424, 472) + bite, x < 150 ? crest : -99);
  const heap = noise(hash, x + 500, y, 26);
  return out > -26 && heap > 0.6 && Math.abs(x - MOUTH.x) > 44 ? (heap - 0.5) * 230 * Math.min(1, (out + 26) / 16) : 0;
}

/** Whether there is rock at a point of the moor. The mouth of the crack is not rock. */
export function rockOnMoor(x: number, y: number, r: number): boolean {
  const u = x - CLIFF_AT.x;
  const v = y - CLIFF_AT.y;
  if (u < -r || v < -r || u > CLIFF_W + r || v > CLIFF_D + r) return false;
  for (let k = 0; k < 9; k++) {
    // By the square it is in, as it is drawn.
    const px = (Math.floor((u + ((k % 3) - 1) * r) / 8) + 0.5) * 8;
    const py = (Math.floor((v + (Math.floor(k / 3) - 1) * r) / 8) + 0.5) * 8;
    if (Math.abs(px - MOUTH.x) < MOUTH.half && py < MOUTH.y + 40) continue;
    if (rockAt(px, py) > 0) return true;
  }
  return false;
}

/** On the moor, nothing grows this near it. */
export const onCliff = (x: number, y: number, by: number): boolean =>
  Math.abs(x - CLIFF_POS.x) < CLIFF_W / 2 - 40 + by && Math.abs(y - CLIFF_POS.y) < CLIFF_D / 2 - 40 + by;

/** What throws its shadow: less than all of it, or it would be night as far as the ley. */
const cast = (x0: number, x1: number, y0: number, y1: number, top: number): Box => ({
  x: CLIFF_AT.x + (x0 + x1) / 2, y: CLIFF_AT.y + (y0 + y1) / 2, w: x1 - x0, d: y1 - y0, base: 0, top, detail: "wall",
});
export const CLIFF_CASTS: readonly Box[] = [cast(240, 418, 48, 200, 120), cast(44, 240, 100, 200, 120), cast(80, 416, 200, 464, 110)];

export const CLIFF_CULL = 1150;
export const CLIFF_DOORWAY: Doorway = {
  id: "cliff-crack", site: "cliff", x: CLIFF_AT.x + MOUTH.x, y: CLIFF_AT.y + MOUTH.y + 14, halfW: MOUTH.half,
  noticeAt: 70, enterAt: 12, doorstepY: CLIFF_AT.y + MOUTH.y - 26, leaves: [],
};
