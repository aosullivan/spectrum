// What is to be seen out of a door or a window, or over an edge.
//
// It is painted by direction and not by place, so that it stays where it is
// when she moves and the frame she sees it through does not. That is all it
// takes for a hole in a wall to look like one.

import type { Ray } from "@/lib/rpg/chamber";
import { bayer, noise, rampColour } from "@/lib/rpg/dither";
import { lowMoon, sixteenBit } from "@/lib/rpg/look";
import { B, BB, BC, BM, BR, BW, BY, C, K, M, R, RAMP_K0, RAMP_K_N, RAMP_S0, RAMP_S_N, W, Y } from "@/lib/rpg/palette";
import { FOCAL } from "@/lib/rpg/projection";
import { HORIZON, SCREEN_W, hash, type Screen } from "@/lib/rpg/screen";
import { between, mixInk } from "@/lib/rpg/sixteen";

const mixAt = (inks: readonly number[], level: number, px: number, py: number) => {
  const l = Math.max(0, Math.min(0.9999, level)) * (inks.length - 1);
  const i = Math.floor(l);
  if (sixteenBit()) return between(inks[i], inks[Math.min(inks.length - 1, i + 1)], l - i);
  return bayer(px, py) < l - i ? inks[i + 1] : inks[i];
};
const STONE = Array.from({ length: RAMP_K_N }, (_, i) => RAMP_K0 + i);
const HEAVEN = Array.from({ length: RAMP_S_N }, (_, i) => RAMP_S0 + i);
const DUSK = [B, M, M, R, BR, Y, BY];
/** The country by the last of the light: woods, heath, and the paler heath between. */
const LAND = () => (sixteenBit() ? [K, mixInk(M, K, 0.8), mixInk(Y, K, 0.8), mixInk(Y, K, 0.62)] : [K, K, R, R]);
const NIGHT = [K, K, B, B, B, BB];

/** Something that varies with the way she faces, made to meet itself due south. */
function allRound(turn: number, f: (turn: number) => number): number {
  const w = (Math.abs(turn) - Math.PI + 0.4) / 0.8;
  return w <= 0 ? f(turn) : f(turn) * (1 - w) + f(turn - Math.sign(turn) * Math.PI * 2) * w;
}

/**
 * The moor, `up` below the floor she stands on, with the sun going down at
 * `sun` radians round from north and the leyline running off along `ley`.
 */
export function moorBeyond(sun: number, up = 0, ley: number | null = null) {
  return (s: Screen, sx: number, y0: number, y1: number, ray: Ray): void => {
    const night = lowMoon();
    const turn = Math.atan2(ray.dx, ray.dy);
    const far = Math.hypot(ray.dx, ray.dy);
    const off = Math.atan2(Math.sin(turn - sun), Math.cos(turn - sun));
    const hills = allRound(turn, (a) => 3 + noise(hash, a * 60 + 900, 3, 9) * 7 + noise(hash, a * 60 + 900, 9, 3) * 2);
    for (let sy = y0; sy < y1; sy++) {
      const at = sy * SCREEN_W + sx;
      const down = (sy + 0.5 - HORIZON) / far;
      let ink: number;
      if (down < 0) {
        const rise = -down;
        if (rise < hills * 0.7) ink = night ? K : sixteenBit() ? mixInk(M, K) : bayer(sx, sy) < 0.4 ? M : K;
        else if (night) {
          const star = hash(Math.floor(turn * 90), sy) % 1000;
          const moon = Math.hypot(off * FOCAL, rise - 34);
          ink = moon < 6 ? BW : star > 990 ? W : mixAt(NIGHT, 1 - rise / 60, sx, sy);
        } else {
          const disc = Math.hypot(off * FOCAL, rise - 13);
          ink = disc < 9 ? (disc < 6.6 ? BW : BY) : sixteenBit()
            ? rampColour(HEAVEN, 1 - (rise - 4) / 64 + Math.max(0, 0.16 - Math.abs(off) * 0.2), sx, sy)
            : mixAt(DUSK, 1 - (rise - 4) / 52 + Math.max(0, 0.16 - Math.abs(off) * 0.2), sx, sy);
        }
      } else {
        const z = ((ray.eye + up) * FOCAL) / (sy + 0.5 - HORIZON);
        const x = ray.ex + ray.dx * z;
        const y = ray.ey + ray.dy * z;
        const side = ley === null ? Infinity : Math.abs(x - ley);
        if (side < 2 + z * 0.006) ink = BC;
        else if (side < 5 + z * 0.012) ink = C;
        else {
          // Woods and open ground, the pattern of it widening with the distance
          // so that it never comes to be finer than a pixel, and here and
          // there a window with somebody at home.
          const grain = Math.max(1, z / 700);
          const wood = noise(hash, x, y, 150) * 0.62 + noise(hash, x, y, 34 * grain) * 0.38;
          const wear = noise(hash, x, y, 11 * grain) * 0.3;
          const lit = z > 300 && hash(Math.floor(x / 60), Math.floor(y / 60)) < 6 && Math.abs(((x % 60) + 60) % 60 - 30) < z / 200 && Math.abs(((y % 60) + 60) % 60 - 30) < z / 24;
          const l = (wood - 0.34) * 1.9 + wear - 0.1;
          // Far off it all goes into the colour of the hills.
          const haze = sixteenBit() && !night && z > 1500 && bayer(sx, sy) < (z - 1500) / 5000;
          ink = lit ? BY : haze ? mixInk(M, K) : night ? mixAt([K, B, B], l * 0.7, sx, sy) : mixAt(LAND(), l, sx, sy);
        }
      }
      s.fb[at] = ink;
    }
  };
}

/** Far too deep to see the bottom of, but for the light coming up from it. */
export function depthsBelow(s: Screen, sx: number, y0: number, y1: number): void {
  for (let sy = y0; sy < y1; sy++) s.fb[sy * SCREEN_W + sx] = K;
}

/**
 * All sky: blue going to cream where it meets the clouds, and the tops of the
 * clouds below, lit from the far side and drifting.
 */
export function skyAllRound(up: number) {
  return (s: Screen, sx: number, y0: number, y1: number, ray: Ray): void => {
    const many = sixteenBit();
    const turn = Math.atan2(ray.dx, ray.dy);
    const far = Math.hypot(ray.dx, ray.dy);
    for (let sy = y0; sy < y1; sy++) {
      const at = sy * SCREEN_W + sx;
      const down = (sy + 0.5 - HORIZON) / far;
      let l: number;
      if (down < 0) {
        const rise = -down;
        // Towers of cloud standing on the edge of it.
        const tall = allRound(turn, (a) => 6 + noise(hash, a * 46 + 700, 5, 14) * 20 + noise(hash, a * 46 + 700, 31, 5) * 7);
        if (rise < tall) {
          const puff = allRound(turn, (a) => noise(hash, a * 60 + 400, rise * 1.4, 8));
          l = 0.6 + puff * 0.34 + (tall - rise < 3 ? 0.16 : 0) - (1 - rise / tall) * 0.12;
          s.fb[at] = many ? rampColour(STONE, l, sx, sy) : bayer(sx, sy) < l - 0.35 ? BW : C;
          continue;
        }
        const wisp = allRound(turn, (a) => noise(hash, a * 50 + rise * 0.4 + 300, rise * 4.6, 13));
        if (many) s.fb[at] = wisp > 0.7 ? rampColour(HEAVEN, 0.62 + (wisp - 0.7) * 1.2, sx, sy) : rampColour(HEAVEN, Math.min(0.98, 0.94 - (rise - 6) / 62), sx, sy);
        else s.fb[at] = wisp > 0.72 ? W : bayer(sx, sy) < 0.7 - rise / 70 ? BB : B;
        continue;
      }
      const z = ((ray.eye + up) * FOCAL) / (sy + 0.5 - HORIZON);
      const x = ray.ex + ray.dx * z + ray.t * 6;
      const y = ray.ey + ray.dy * z;
      const a = noise(hash, x, y, 150) * 0.55 + noise(hash, x + 40, y - 90, 58) * 0.45;
      const b = z < 1500 ? noise(hash, x, y, 24) : 0.5;
      const lit = noise(hash, x - 26, y - 34, 150) * 0.55 + noise(hash, x + 14, y - 124, 58) * 0.45;
      l = 0.56 + (a - lit) * 1.5 + (a - 0.5) * 0.4 + (b - 0.5) * 0.16;
      l += (0.84 - l) * Math.min(1, z / 2600);
      s.fb[at] = many ? rampColour(STONE, l, sx, sy) : bayer(sx, sy) < l - 0.2 ? BW : C;
    }
  };
}

/**
 * Night with a great low moon in it, `at` radians round from north, and things
 * going across the face of that. Down is the dark at the foot of the rock.
 */
export function gloomAbove(at: number) {
  return (s: Screen, sx: number, y0: number, y1: number, ray: Ray): void => {
    const many = sixteenBit();
    const turn = Math.atan2(ray.dx, ray.dy);
    const far = Math.hypot(ray.dx, ray.dy);
    const off = Math.atan2(Math.sin(turn - at), Math.cos(turn - at)) * FOCAL;
    for (let sy = y0; sy < y1; sy++) {
      const i = sy * SCREEN_W + sx;
      const rise = (HORIZON - sy - 0.5) / far;
      if (rise < 0) {
        s.fb[i] = K;
        continue;
      }
      const d = Math.hypot(off, rise - 40);
      if (d < 13) {
        // Seas on it, and now and then a bat.
        let bat = false;
        for (let k = 0; k < 3; k++) {
          const bx = ((ray.t * (5 + k * 2) + k * 23) % 60) - 30;
          const by = 40 + Math.sin(ray.t * 1.3 + k * 2) * 5 + (k - 1) * 4;
          const wing = Math.abs(off - bx);
          if (wing < 3.4 && Math.abs(rise - by - wing * 0.5 * Math.sin(ray.t * 13 + k)) < 0.8) bat = true;
        }
        const sea = noise(hash, off + 60, rise * 1.2, 7);
        s.fb[i] = bat ? K : sea > 0.62 ? W : d > 11.6 ? W : BW;
        continue;
      }
      const star = hash(Math.floor(turn * 100) + 5000, sy) % 1000;
      if (star > 991 && rise > 14) {
        s.fb[i] = star > 997 ? BW : W;
        continue;
      }
      const l = 0.94 - rise / 74 + Math.max(0, 1 - d / 44) * 0.34;
      s.fb[i] = many ? rampColour(HEAVEN, l, sx, sy) : mixAt([K, K, B, M], l * 0.9, sx, sy);
    }
  };
}

/** What is all round the chasm, and under it: dark with lights a long way in, and slow bands of colour. */
export function starsAllRound(s: Screen, sx: number, y0: number, y1: number, ray: Ray): void {
  const many = sixteenBit();
  const turn = Math.atan2(ray.dx, ray.dy);
  const far = Math.hypot(ray.dx, ray.dy);
  const t = ray.t;
  // Curtains of light, hung round the sky and swaying.
  const sway = allRound(turn, (a) => Math.sin(a * 2 + t * 0.13) * 9 + Math.sin(a * 5 - t * 0.21) * 4 + noise(hash, a * 40 + 500 + t * 0.6, 7, 11) * 12);
  const tall = allRound(turn, (a) => 16 + noise(hash, a * 90 + 300 - t * 0.9, 3, 3) * 24);
  for (let sy = y0; sy < y1; sy++) {
    const i = sy * SCREEN_W + sx;
    const rise = (HORIZON - sy - 0.5) / far;
    const cell = hash(Math.floor(turn * 74) + 7000, Math.floor(rise / 2) + 600);
    const twinkle = cell % 1000;
    if (twinkle > 986 && (sy & 1) === 0 && Math.sin(t * 1.7 + cell) > -0.5) {
      s.fb[i] = twinkle > 996 ? BW : twinkle > 991 ? BC : BM;
      continue;
    }
    if (rise > 0) {
      const up = rise - 12 - sway;
      const veil = up > 0 && up < tall ? (1 - up / tall) * Math.min(1, up / 3) : 0;
      const l = 0.1 + veil * 0.86 + Math.max(0, 0.34 - rise / 40);
      s.fb[i] = many ? rampColour(HEAVEN, l, sx, sy) : mixAt([K, B, M, BM], l * 0.9, sx, sy);
      continue;
    }
    // Below: it goes on down, and there is something shining at the bottom.
    const z = (ray.eye + 700) * FOCAL / (sy + 0.5 - HORIZON);
    const x = ray.ex + ray.dx * z;
    const y = ray.ey + ray.dy * z;
    const a = noise(hash, x + t * 7, y, 260) * 0.6 + noise(hash, x, y - t * 9, 90) * 0.4;
    const l = Math.max(0.06, 0.5 - Math.abs(a - 0.5) * 6.4) + Math.max(0, 0.3 + rise / 60);
    s.fb[i] = many ? rampColour(HEAVEN, l, sx, sy) : mixAt([K, B, M, BM], l * 0.8, sx, sy);
  }
}
