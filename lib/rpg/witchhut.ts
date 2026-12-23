// The witch's house, from outside: a daub drum with a hat on. What is in it is
// hovel.ts.

import { bayer, noise } from "@/lib/rpg/dither";
import { boxFaces, facing, mod, oak, rung, viewOf, type View } from "@/lib/rpg/facade";
import { BG, BR, BW, BY, G, K, R, RAMP_G0, RAMP_K0, Y } from "@/lib/rpg/palette";
import { FOCAL, type CameraState } from "@/lib/rpg/projection";
import { HORIZON, hash } from "@/lib/rpg/screen";
import { cone, drum, type RoundSkin } from "@/lib/rpg/shapes";
import type { Box, FaceDraw } from "@/lib/rpg/structures";
import { HOVEL_POS } from "@/lib/rpg/thresholds";
import type { Doorway } from "@/lib/rpg/village";

export const HUT_CULL = 760;
export const HUT_HEIGHT = 138;

const { x: X, y: Y0 } = HOVEL_POS;
const R0 = 45;
const WALL = 42;
const DOOR = { half: 11.5, spring: 24, crown: 35 } as const;

/** Near enough for a shadow, for walking round, and for the plainer looks. */
export const HUT_BOXES: readonly Box[] = [
  { x: X, y: Y0, w: 76, d: 76, base: 0, top: WALL, detail: "timber" },
  { x: X, y: Y0, w: 96, d: 96, base: WALL, top: WALL + 14, detail: "roof" },
  { x: X, y: Y0, w: 72, d: 72, base: WALL + 14, top: WALL + 34, detail: "roof" },
  { x: X, y: Y0, w: 44, d: 44, base: WALL + 34, top: WALL + 56, detail: "roof" },
  { x: X, y: Y0, w: 18, d: 18, base: WALL + 56, top: HUT_HEIGHT - 14, detail: "roof" },
  { x: X, y: Y0 - 39, w: 20, d: 3, base: 0, top: 32, detail: "timberDoor" },
];
/** The posts that hold the eave up by the door. */
export const HUT_POSTS: ReadonlyArray<readonly [number, number]> = [[-19, -60], [19, -60]];

export const HOVEL_DOORWAY: Doorway = {
  id: "hovel", site: "hovel", x: X, y: Y0 - R0, halfW: 14,
  noticeAt: 60, enterAt: 15, doorstepY: Y0 - 104, leaves: [],
};

const POT = { y: 4, r: 11, rim: 15 } as const;
const GREEN = [K, G, G, BG, BG, BW];

/** In at the door: the ray goes on to the far wall of the room, or the pot in the middle of it. */
function within(v: View, sx: number, sy: number, t: number): number {
  const k = (sx - 128) / FOCAL;
  const rx = v.fx + v.fy * k;
  const ry = v.fy - v.fx * k;
  const ox = v.ex - X;
  const oy = v.ey - Y0;
  const a = rx * rx + ry * ry;
  const meet = (r: number, cy: number, far: boolean): number => {
    const b = ox * rx + (oy - cy) * ry;
    const c = ox * ox + (oy - cy) ** 2 - r * r;
    const d = b * b - a * c;
    return d < 0 ? 9999 : (-b + (far ? 1 : -1) * Math.sqrt(d)) / a;
  };
  const tall = (z: number) => v.eh - ((sy - HORIZON) * z) / FOCAL;
  const beat = 0.92 + 0.08 * Math.sin(t * 5) * Math.sin(t * 3.1);
  const pot = meet(POT.r, POT.y, false);
  const potH = tall(pot);
  if (pot < 9999 && potH > 0 && potH < POT.rim) {
    if (potH > POT.rim - 2.4) return bayer(sx, sy) < 0.7 ? BG : BW;
    const across = (ox + rx * pot) / POT.r;
    return potH < 3 ? (bayer(sx, sy) < 0.6 * beat ? BR : BY) : rung(RAMP_K0, 0.24 - across * 0.14, sx, sy);
  }
  const wall = meet(R0 - 5, 0, true);
  const floor = sy > HORIZON ? (v.eh * FOCAL) / (sy - HORIZON) : 9999;
  const z = Math.min(wall, floor);
  const x = ox + rx * z;
  const y = oy + ry * z;
  const h = tall(z);
  // Steam off it, going up out of sight.
  const rise = meet(POT.r * 0.9, POT.y, false);
  if (rise < 9999) {
    const up = tall(rise) - POT.rim;
    const curl = noise(hash, (ox + rx * rise) * 1.6 + 50, up * 0.8 - t * 22 + 4000, 8);
    if (up > 0 && curl > 0.46 + up * 0.012) return bayer(sx, sy) < 0.6 ? G : BG;
  }
  const near = Math.max(0, 1 - Math.hypot(x, y - POT.y, (h - 14) * 0.8) / 52) * beat;
  if (z === floor) return bayer(sx, sy) < near * 0.7 ? G : rung(oak(), 0.2 + near * 0.5, sx, sy);
  // Shelves, and what is on them.
  const along = Math.atan2(x, y) * R0;
  if (h > 12 && h < 34) {
    const shelf = mod(h - 12, 11);
    if (shelf < 1.4) return rung(oak(), 0.3, sx, sy);
    const jar = mod(along, 7.5);
    const kind = hash(Math.floor(along / 7.5) + 40, Math.floor((h - 12) / 11)) % 7;
    if (jar > 1.4 && jar < 6.2 && shelf < 5 + (kind % 3) * 1.4) return [R, G, Y, BR, BG, K, BY][kind];
  }
  return rung(oak(), 0.1 + near * 0.62, sx, sy);
}

export function collectWitchHut(cam: CameraState, t: number): FaceDraw[] {
  const v = viewOf(cam);
  const out: FaceDraw[] = [];
  // Where in the world a point of the drum is, from how far across it the pixel fell.
  const spot = (u: number, r: number): [number, number] => {
    const s = Math.sin(u / r);
    const c = Math.cos(u / r);
    return [v.fy * s * r - v.fx * c * r, -v.fx * s * r - v.fy * c * r];
  };
  const wall: RoundSkin = (u, h, light, z, sx, sy) => {
    const [x, y] = spot(u, R0);
    const pixel = z / FOCAL;
    if (y < 0 && Math.abs(x) < DOOR.half + 4.5) {
      const over = h < DOOR.spring ? Math.abs(x) / DOOR.half : Math.hypot(x / DOOR.half, (h - DOOR.spring) / (DOOR.crown - DOOR.spring));
      if (over < 1) return within(v, sx, sy, t);
      const ring = h < DOOR.spring ? (Math.abs(x) + 4.5) / (DOOR.half + 4.5) : Math.hypot(x / (DOOR.half + 4.5), (h - DOOR.spring) / (DOOR.crown + 4.5 - DOOR.spring));
      if (ring < 1 || (h < DOOR.spring && Math.abs(x) < DOOR.half + 4.5)) {
        return rung(oak(), light * (0.75 + noise(hash, x * 2, h * 0.4, 3) * 0.5), sx, sy);
      }
    }
    const a = Math.atan2(x, -y);
    // Two small round windows, one either side, green like the door.
    for (const w of [-0.95, 0.95]) {
      const d = Math.hypot((a - w) * R0, h - 24);
      if (d < 5.4) return Math.abs((a - w) * R0) < Math.max(0.6, pixel * 0.6) || Math.abs(h - 24) < Math.max(0.6, pixel * 0.6) ? K : bayer(sx, sy) < 0.75 - d * 0.09 ? BG : G;
      if (d < 7.6) return rung(oak(), light * 0.8, sx, sy);
    }
    const glow = y < 0 ? Math.max(0, 1 - Math.hypot(x, h - 14) / 34) : 0;
    const stain = (noise(hash, a * R0 + 300, h, 12) - 0.5) * 0.34;
    const l = light * (0.94 + stain) * (0.62 + 0.38 * Math.min(1, (WALL - h) / 15)) * (0.75 + 0.25 * Math.min(1, h / 12));
    // Uprights under the daub, showing where it has come away.
    if (mod(a * R0, 15.7) < 2.4 || h < 5) return rung(oak(), l * 0.9, sx, sy);
    if (glow > 0.3 && bayer(sx, sy) < glow * 0.55) return G;
    return rung(RAMP_K0, l, sx, sy);
  };
  drum(out, v, X, Y0, R0, 0, WALL, wall, { solid: true });

  // The hat. It has been on a long time, and the point of it has gone over.
  const thatch: RoundSkin = (u, h, light, z, sx, sy, rim) => {
    const pixel = z / FOCAL;
    const down = mod(h * 0.9 + noise(hash, u, 7, 9) * 5, 12);
    const l = light * (down < Math.max(1.3, pixel) ? 0.42 : 0.72 + down * 0.028) + (noise(hash, u * 2.4, h * 0.5, 3) - 0.5) * 0.2;
    if (h < WALL + 1.6 && rim > 0.02) return rung(oak(), l * 0.55, sx, sy);
    return rung(oak(), l, sx, sy);
  };
  const bend = (k: number): readonly [number, number] => [Math.max(0, k - 0.42) ** 1.6 * 58, -(Math.max(0, k - 0.5) ** 1.5) * 24];
  cone(out, v, X, Y0, 66, WALL - 5, HUT_HEIGHT, thatch, { lean: bend, over: 2 });

  for (const [dx, dy] of HUT_POSTS) {
    boxFaces(out, v, { x: X + dx, y: Y0 + dy, w: 3.4, d: 3.4, base: 0, top: WALL - 3 }, (side) => (u, h, z, sx, sy) =>
      rung(oak(), facing(side) * (0.7 + noise(hash, u, h * 0.3, 3) * 0.4), sx, sy));
    // A lantern on each, with the same light in it as there is in the pot.
    drum(out, v, X + dx, Y0 + dy - 4, 2.7, 24, 31, (_u, h, _l, _z, sx, sy) =>
      h < 25.2 || h > 29.8 ? RAMP_G0 : GREEN[Math.min(5, 3 + Math.floor((Math.sin(t * 6 + dx) * 0.25 + 0.5 + bayer(sx, sy) * 0.6) * 2.4))], { over: 2 });
  }
  return out;
}
