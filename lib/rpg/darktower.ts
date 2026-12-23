// The black tower, from outside: four times the height of the keep, and to be
// seen from most of the moor. What is in it is blacktower.ts.

import { noise } from "@/lib/rpg/dither";
import { CLEAR, ashlar, boxFaces, facing, mod, rung, turnView, upright, viewOf, type Side, type Skin } from "@/lib/rpg/facade";
import { sixteenBit } from "@/lib/rpg/look";
import { B, BR, BY, K, R, RAMP_K0, Y } from "@/lib/rpg/palette";
import type { CameraState } from "@/lib/rpg/projection";
import { hash } from "@/lib/rpg/screen";
import { arch, cone, ember, rampart, type RoundSkin } from "@/lib/rpg/shapes";
import { kindred, mixInk } from "@/lib/rpg/sixteen";
import type { Box, FaceDraw } from "@/lib/rpg/structures";
import { TOWER_POS } from "@/lib/rpg/thresholds";
import type { Doorway } from "@/lib/rpg/village";

export const DARK_HEIGHT = 500;
/** How far off it is still drawn as built, and not as a shape on the skyline. */
export const DARK_CULL = 1700;

const { x: X, y: Y0 } = TOWER_POS;
/** The porch: how far south its mouth is, and the wall at the back of it. */
const MOUTH = Y0 - 100;
const BACK = Y0 - 58;
const PORCH = { half: 20, spring: 40, crown: 74, top: 92 } as const;

const at = (dx: number, dy: number, w: number, d: number, base: number, top: number): Box => ({
  x: X + dx, y: Y0 + dy, w, d, base, top, detail: "wall",
});
const four = (r: number, w: number, base: number, top: number) =>
  [[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([a, b]) => at(a * r, b * r, w, w, base, top));

const TRUNK: readonly Box[] = [
  at(0, 0, 116, 116, 0, 176),
  ...four(62, 28, 0, 142),
  ...four(58, 19, 142, 204),
  at(0, 0, 90, 90, 176, 306),
  at(0, 0, 72, 72, 318, 396),
];
/** Two floors of it lean out over what is under them, with teeth round the edge. */
const LEDGES: readonly Box[] = [at(0, 0, 114, 114, 306, 318), at(0, 0, 98, 98, 396, 410)];
const PIERS: readonly Box[] = [-1, 1].map((side) => at(side * (PORCH.half + 10), (MOUTH + BACK) / 2 - Y0, 20, BACK - MOUTH, 0, PORCH.top));

export const DARK_BOXES: readonly Box[] = [...TRUNK, ...LEDGES, ...PIERS];

export const TOWER_DOORWAY: Doorway = {
  id: "black-tower", site: "tower", x: X, y: MOUTH + 14, halfW: 20,
  noticeAt: 100, enterAt: 12, doorstepY: MOUTH - 44, leaves: [],
};

/** Teeth of rock either side of the way up to it: x, y, how thick and how tall. */
export const FANGS: ReadonlyArray<readonly [number, number, number, number]> = [
  [-46, -136, 6, 44], [50, -142, 6, 52], [-58, -196, 7, 62], [60, -204, 6, 40], [-52, -262, 5, 34], [56, -268, 7, 56],
  [-128, -92, 9, 74], [132, -70, 8, 58], [-140, 40, 8, 50], [138, 66, 10, 80],
];

let dark: Uint16Array | null = null;
/** The keep's stone with the light gone out of it, and something else let in. */
function black(ink: number): number {
  if (!sixteenBit()) return ink > RAMP_K0 + 1 && ink < RAMP_K0 + 7 ? RAMP_K0 + ((ink - RAMP_K0) >> 1) : ink;
  dark ??= kindred(Uint16Array.from({ length: 7 }, (_, i) => mixInk(mixInk(RAMP_K0 + i, B), K)));
  return ink >= RAMP_K0 && ink < RAMP_K0 + 7 ? dark[ink - RAMP_K0] : ink;
}
const EMBERS = [K, R, BR, Y, BY];

function wall(box: Box, side: Side, length: number, t: number): Skin {
  const light = facing(side) * 0.84;
  const seed = Math.round(box.w + box.base) & 255;
  // Windows, tall and pointed, one over another, where a wall is wide enough.
  const lit = length > 60 ? [length / 2 - 15, length / 2 + 15] : length > 24 ? [length / 2] : [];
  const sunward = side === "north" || side === "east" ? length : 0;
  return (u, h, z, sx, sy) => {
    const pixel = z / 110;
    const floor = Math.floor((h - 60) / 58);
    const up = mod(h - 60, 58);
    if (h > 60 && up < 30 && h + 30 - up < box.top - 4 && h - up > box.base + 2) {
      for (const at of lit) {
        const du = Math.abs(u - at);
        const half = up < 18 ? 3.6 : 3.6 * Math.sqrt(Math.max(0, 1 - ((up - 18) / 11) ** 2));
        if (du < half) {
          const beat = Math.sin(t * 2.3 + floor * 2 + at) * 0.1;
          return ember(0.98 - du * 0.12 - Math.abs(up - 11) * 0.028 + beat, EMBERS, sx, sy);
        }
        if (du < half + Math.max(1.6, pixel) && up < 30) return black(rung(RAMP_K0, 0.12, sx, sy));
      }
    }
    // Ribs up the face of it, and a rim where the light catches the corner.
    if (Math.abs(u - sunward) < Math.max(1.2, pixel) || h > box.top - Math.max(1, pixel)) return rung(RAMP_K0, light * 0.62, sx, sy);
    const rib = length > 60 && mod(u - length / 2 + 4, 30) < 8 && up > 36 ? 0.16 : 0;
    const streak = (noise(hash, u * 1.7, h * 0.13 + seed, 5) - 0.5) * 0.34;
    return black(ashlar(u, h, z, light * (0.86 + streak) + rib, 14, seed, sx, sy));
  };
}

const horn: RoundSkin = (u, h, light, z, sx, sy, rim) => {
  if (rim < 0.16 && light > 0.55) return rung(RAMP_K0, 0.5, sx, sy);
  return black(rung(RAMP_K0, light * (mod(h, 11) < 1.6 ? 0.45 : 0.95), sx, sy));
};

export function collectDarkTower(cam: CameraState, open: number, t: number): FaceDraw[] {
  const v = viewOf(cam);
  const out: FaceDraw[] = [];
  for (const box of TRUNK) boxFaces(out, v, box, (side, length) => wall(box, side, length, t));
  for (const box of LEDGES) rampart(out, v, box, 13, black);
  // The soffits of the two that lean out: without them there is sky in it.
  for (const box of LEDGES) boxFaces(out, v, { ...box, top: box.base + 0.5 }, () => () => RAMP_K0);
  for (const box of PIERS) boxFaces(out, v, box, (side, length) => (u, h, z, sx, sy) =>
    black(ashlar(u, h, z, facing(side) * (Math.min(u, length - u) < 2 ? 1.3 : 0.95), 11, 5, sx, sy)));

  // The porch, drawn as one whose way out is west (see shapes.ts).
  const p = turnView(v, 3, X, Y0);
  const depth = BACK - MOUTH;
  arch(out, p, {
    x: X + (MOUTH + BACK) / 2 - Y0, y: Y0, half: PORCH.half, deep: depth, spring: PORCH.spring, crown: PORCH.crown, top: PORCH.top, point: 1.7,
  }, () => (u, h, z, sx, sy) => {
    // Something over the door that looks back.
    const du = Math.abs(u - PORCH.half) - 5;
    const dh = h - 84 - du * 0.35;
    if (Math.abs(du) < 3 && Math.abs(dh) < 1.5 - Math.abs(du) * 0.3) return Math.abs(du) < 1 ? BY : BR;
    return black(ashlar(u, h, z, 0.5, 11, 9, sx, sy));
  }, { ring: 0.62, soffit: 0.2, tint: black, both: false });
  const hole = upright(v, [X + PORCH.half, BACK - 1], [X - PORCH.half, BACK - 1], 0, PORCH.crown, 0, (u, h, z, sx, sy) => {
    const du = Math.abs(u - PORCH.half);
    const step = Math.floor(h / 5) * 5;
    const glow = 0.86 - du * 0.02 - h * 0.012 + Math.sin(t * 3 + h * 0.1) * 0.04;
    // The first of a great many stairs.
    return ember(glow * (h < 30 ? (h - step < 1.4 ? 0.95 : 0.5 + h * 0.008) : 0.8), EMBERS, sx, sy);
  });
  if (hole) out.push(hole);
  // A grating stands in the mouth of it, and goes up as she comes.
  const lift = open * (PORCH.crown - 8);
  const grate = upright(v, [X + PORCH.half, MOUTH + 8], [X - PORCH.half, MOUTH + 8], lift, PORCH.crown, 0, (u, h) => {
    const over = Math.hypot((Math.abs(u - PORCH.half) / PORCH.half) ** 1.7, (h - PORCH.spring) / (PORCH.crown - PORCH.spring));
    if (h > PORCH.spring && over > 1) return CLEAR;
    const bar = mod(u, 8) - 4;
    const tip = h - lift;
    if (Math.abs(bar) < (tip < 5 ? tip * 0.32 : 1.5)) return bar < -0.4 ? RAMP_K0 + 3 : RAMP_K0 + 1;
    return tip > 6 && mod(tip, 13) < 2.2 ? RAMP_K0 + 1 : CLEAR;
  }, true);
  if (grate) out.push(grate);

  // Horns: on the corners low down, and a crown of them that closes over the top.
  for (const [a, b] of [[-1, -1], [1, -1], [-1, 1], [1, 1]] as const) {
    cone(out, v, X + a * 58, Y0 + b * 58, 10, 204, 262, horn, { over: 2 });
    cone(out, v, X + a * 41, Y0 + b * 41, 9.5, 410, DARK_HEIGHT, horn, {
      lean: (k) => {
        const q = Math.sin(k * 2.7) * 17 - k * k * 13;
        return [a * q, b * q];
      },
    });
    const [c, d] = a === b ? [a, 0] : [0, a];
    cone(out, v, X + c * 45, Y0 + d * 45, 6.5, 410, 456, horn, {
      lean: (k) => [c * Math.sin(k * 2.4) * 9, d * Math.sin(k * 2.4) * 9],
    });
  }
  for (const [x, y, r, h] of FANGS) {
    cone(out, v, X + x, Y0 + y, r, 0, h, horn, { lean: (k) => [Math.sign(x) * k * k * h * 0.16, -k * k * h * 0.1] });
  }
  return out;
}
