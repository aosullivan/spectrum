// The way into the gulch: a crack in a crag, at the western end of the moor.
// What is on the other side of it is gulch.ts.
//
// It is made of boxes like anything else that is built, with the tops and the
// corners broken off them, and spurs leaning up against the foot.

import { noise } from "@/lib/rpg/dither";
import { CLEAR, boxFaces, facing, mod, rung, upright, viewOf, type Side, type Skin } from "@/lib/rpg/facade";
import { RAMP_F0, RAMP_K0 } from "@/lib/rpg/palette";
import type { CameraState } from "@/lib/rpg/projection";
import { hash } from "@/lib/rpg/screen";
import { cone, type RoundSkin } from "@/lib/rpg/shapes";
import type { Box, FaceDraw } from "@/lib/rpg/structures";
import { CLEFT_POS } from "@/lib/rpg/thresholds";
import type { Doorway } from "@/lib/rpg/village";

export const CRAG_HEIGHT = 170;
export const CRAG_CULL = 900;

const { x: X, y: Y0 } = CLEFT_POS;
const HALF = 18;
const MOUTH = Y0 - 58;
const BACK = Y0 + 14;

const at = (x0: number, x1: number, y0: number, y1: number, base: number, top: number): Box => ({
  x: X + (x0 + x1) / 2, y: Y0 + (y0 + y1) / 2, w: x1 - x0, d: y1 - y0, base, top, detail: "wall",
});

/** Either side of the crack, what is behind it, and what has fallen across the top. */
const MASSES: readonly Box[] = [
  at(-74, -HALF, -58, 40, 0, 136),
  at(-122, -74, -34, 60, 0, 98),
  at(HALF, 66, -52, 40, 0, 122),
  at(66, 116, -26, 62, 0, 84),
  at(-90, 84, 14, 86, 0, CRAG_HEIGHT),
];
const LINTEL = at(-HALF - 6, HALF + 6, -36, -10, 82, 112);
export const CRAG_BOXES: readonly Box[] = [...MASSES, LINTEL];

/** Leaning up against the foot of it: x, y, how thick and how tall. */
export const SPURS: ReadonlyArray<readonly [number, number, number, number]> = [
  [-58, -66, 19, 74], [-98, -44, 24, 62], [54, -60, 16, 58], [92, -36, 25, 66], [-130, 10, 26, 70], [124, 18, 24, 52], [-34, -70, 9, 26], [36, -74, 8, 20],
];

export const CLEFT_DOORWAY: Doorway = {
  id: "cleft", site: "gulch", x: X, y: MOUTH + 22, halfW: 18,
  noticeAt: 90, enterAt: 13, doorstepY: Y0 - 124, leaves: [],
};

/** What a crag is made of: slanting sheets of it, cracked across, green where the wet stays. */
function crag(p: number, h: number, light: number, top: number, z: number, sx: number, sy: number): number {
  const pixel = z / 110;
  const slow = noise(hash, p + 700, h * 0.6 + 40, 34);
  const sheet = mod(p * 0.8 + h * 0.5 + slow * 44, 31);
  const crack = sheet < Math.max(0.9, pixel * 0.8) || Math.abs(noise(hash, p * 1.3 + 90, h * 0.4, 19) - 0.5) < 0.018;
  const grain = (noise(hash, p * 2, h * 1.6, 5) - 0.5) * 0.16;
  const l = light * (crack ? 0.34 : 0.62 + (sheet > 17 ? 0.26 : 0) + (sheet > 28 ? 0.24 : 0)) * (0.7 + 0.3 * Math.min(1, h / 26)) + grain;
  const wet = noise(hash, p + 31, h * 0.8 + 200, 22) + Math.max(0, 1 - (top - h) / 22) * 0.34 + Math.max(0, 1 - h / 18) * 0.24;
  return wet > 0.72 ? rung(RAMP_F0, l * 0.95, sx, sy) : rung(RAMP_K0, l, sx, sy);
}

function rock(box: Box): (side: Side, length: number) => Skin {
  const x0 = box.x - box.w / 2;
  const y0 = box.y - box.d / 2;
  return (side) => {
    const light = facing(side) * 0.9;
    const runs = side === "south" || side === "north";
    const [px, py] = side === "north" ? [x0, y0 + box.d] : side === "east" ? [x0 + box.w, y0] : [x0, y0];
    return (u, h, z, sx, sy) => {
      // By where it is in the world, so that two faces of a corner break at the same height.
      const p = runs ? px + u + py * 0.7 : px + (py + u) * 0.7;
      const top = box.top - 4 - noise(hash, p + 11, box.top, 13) * 26 - (noise(hash, p, box.top, 4) - 0.5) * 7;
      if (h > top) return CLEAR;
      return crag(p, h, light, top, z, sx, sy);
    };
  };
}

const spur: RoundSkin = (u, h, light, z, sx, sy) => crag(u * 1.2 + 300, h, light * 1.05, 60, z, sx, sy);

export function collectCrag(cam: CameraState): FaceDraw[] {
  const v = viewOf(cam);
  const out: FaceDraw[] = [];
  for (const box of MASSES) boxFaces(out, v, box, rock(box), box.top - 36);
  boxFaces(out, v, LINTEL, (side) => (u, h, z, sx, sy) => {
    const bite = noise(hash, u + 5, side === "north" ? 2 : 1, 9) * 9;
    return h < LINTEL.base + bite || h > LINTEL.top - bite ? CLEAR : crag(u + 60, h, facing(side) * 0.8, LINTEL.top, z, sx, sy);
  }, LINTEL.base);
  // Where it goes on into the dark, with the mist off the water lying in it.
  const dark = upright(v, [X + HALF, BACK - 1], [X - HALF, BACK - 1], 0, 96, 0, (u, h, z, sx, sy) => {
    const side = Math.abs(u - HALF) / HALF;
    const edge = 1 - noise(hash, u * 0.6, h * 0.5, 7) * 0.3 - Math.max(0, (h - 62) / 34);
    if (side > edge) return CLEAR;
    const mist = Math.max(0, 1 - h / 30) * (1 - side * 0.6);
    return mist > 0.12 ? rung(RAMP_F0, mist * 0.62, sx, sy) : rung(RAMP_K0, 0.04, sx, sy);
  });
  if (dark) out.push(dark);
  for (const [x, y, r, h] of SPURS) {
    cone(out, v, X + x, Y0 + y, r, 0, h, spur, { lean: (k) => [-Math.sign(x) * k * r * 0.7, k * r * 0.8] });
  }
  return out;
}
