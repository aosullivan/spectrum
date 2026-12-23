// Ways out, as doorways you can see through.
//
// The old marker was a slab of striped light: unmistakable, and nothing you
// would call a door. This is a frame standing on the floor with the place it
// leads to in the opening. Out of doors is the moor at the hour it is, with
// the leyline running away from the sill; up is a lit stair climbing; down is
// a stair falling toward firelight. What you see is what the key will do.

import { bayer } from "@/lib/rpg/dither";
import { sixteenBit } from "@/lib/rpg/look";
import { between } from "@/lib/rpg/sixteen";
import { lowMoon } from "@/lib/rpg/look";
import { B, BB, BC, BR, BW, BY, C, K, M, R, T, W, Y } from "@/lib/rpg/palette";
import type { Sprite } from "@/lib/rpg/screen";

/** `stone` and `timber` look out on the moor; `up` and `down` are stairs. */
export type GateKind = "stone" | "timber" | "up" | "down";

/** Width as a share of the height. Units below are a hundred to the height. */
export const GATE_ASPECT = 0.72;
const HALF = 36;
const SILL = 93;
/** Half the opening, and the row its arch springs from. */
const OPEN = 21;
const SPRING = 35;
const FRAME = 32;

const mixAt = (inks: readonly number[], level: number, px: number, py: number) => {
  const l = Math.max(0, Math.min(0.9999, level)) * (inks.length - 1);
  const i = Math.floor(l);
  if (sixteenBit()) return between(inks[i], inks[Math.min(inks.length - 1, i + 1)], l - i);
  return bayer(px, py) < l - i ? inks[i + 1] : inks[i];
};

const DUSK_SKY = [B, M, M, R, BR, Y, BY];
const NIGHT_SKY = [K, K, B, B, B, BB];

/** The moor through the door. */
function outside(x: number, y: number, px: number, py: number, night: boolean): number {
  const horizon = 60;
  const far = horizon - 3 - Math.sin(x * 0.17 + 1) * 3 - Math.sin(x * 0.41) * 1.2;
  if (y < far) {
    if (night) {
      const moon = Math.hypot(x + 8, y - 30);
      const bite = Math.hypot(x + 5, y - 28.5);
      if (moon < 5.5 && bite > 4.8) return BW;
      const star = Math.sin(Math.floor(px / 2) * 12.99 + Math.floor(py / 2) * 78.2) * 43758.5;
      if (y < 48 && (px & 1) === 0 && (py & 1) === 0 && star - Math.floor(star) > 0.95) return W;
      return mixAt(NIGHT_SKY, (y - 12) / 46, px, py);
    }
    const sun = Math.hypot(x + 7, y - 52);
    if (sun < 6.4) return sun < 4.6 ? BW : BY;
    return mixAt(DUSK_SKY, (y - 14) / 42, px, py);
  }
  if (y < horizon) return night ? K : bayer(px, py) < 0.4 ? M : K;
  const depth = (y - horizon) / (SILL - horizon);
  const path = 0.8 + depth * 6.5;
  const mid = Math.sin(depth * 5) * 1.4 * (1 - depth);
  if (Math.abs(x - mid) < path * 0.45) return BC;
  if (Math.abs(x - mid) < path) return bayer(px, py) < 0.62 ? C : BC;
  // Light lies along the ground in bars, longer the nearer they are.
  const bar = Math.sin(Math.pow(depth, 0.6) * 21 + x * 0.05);
  return night
    ? mixAt([K, B, B], 0.3 + bar * 0.2 + depth * 0.15, px, py)
    : mixAt([K, R, Y], 0.5 + bar * 0.22 - depth * 0.12, px, py);
}

/** A flight of steps seen from its foot, or from its head. */
function stairs(x: number, y: number, px: number, py: number, up: boolean): number {
  const n = 9;
  if (up) {
    // Treads get shallower and narrower as they climb into the light.
    let base = SILL;
    for (let i = 0; i < n; i++) {
      const rise = 8.6 * Math.pow(0.87, i);
      const half = 21 * Math.pow(0.9, i);
      const top = base - rise;
      if (y >= top) {
        if (Math.abs(x) > half) return mixAt([K, B, C], (SILL - y) / 90, px, py);
        const glow = i / n;
        if (y < top + rise * 0.34) return mixAt([C, BC, BW], 0.15 + glow, px, py);
        return mixAt([K, B, C], 0.2 + glow * 0.8, px, py);
      }
      base = top;
    }
    const d = Math.hypot(x / 15, (y - 34) / 19);
    return mixAt([BW, BC, C, B], d, px, py);
  }
  // Looking down: the flight falls away between its walls to a lit arch.
  const end = 50;
  if (Math.abs(x) < 7 && y < end && (y > 34 || Math.hypot(x, y - 34) < 7)) {
    return mixAt([BW, BY, Y], Math.hypot(x / 9, (y - 44) / 14), px, py);
  }
  const fall = (y - end) / (SILL - end);
  const half = 7 + fall * 15;
  const near = Math.max(0, 1 - Math.hypot(x / 24, (y - 44) / 38));
  if (y < end || Math.abs(x) > half) return mixAt([K, K, R, Y], near * 0.95, px, py);
  const k = 7 / (0.16 + fall);
  const f = k - Math.floor(k);
  return f > 0.62 ? K : mixAt([R, Y, BY], 0.35 + near * 0.6, px, py);
}

/** How far outside the opening a point is; negative inside. */
function gap(x: number, y: number, square: boolean): number {
  if (square) return Math.max(Math.abs(x) - OPEN, 15 - y);
  return y < SPRING ? Math.hypot(x, y - SPRING) - OPEN : Math.abs(x) - OPEN;
}

function build(kind: GateKind, h: number, night: boolean): Sprite {
  const w = Math.max(3, Math.round(h * GATE_ASPECT));
  const s = h / 100;
  const data = new Uint16Array(w * h).fill(T);
  const timber = kind === "timber";
  const fine = h >= 40;
  for (let py = 0; py < h; py++) {
    for (let px = 0; px < w; px++) {
      const x = (px + 0.5) / s - w / s / 2;
      const y = (py + 0.5) / s;
      const at = py * w + px;
      if (y >= SILL) {
        // Two worn steps: the top of each catches what comes through.
        const lower = y > SILL + 3.6;
        if (Math.abs(x) > (lower ? HALF : HALF - 3)) continue;
        const lip = y - SILL - (lower ? 3.6 : 0) < 1.5;
        const near = 1 - Math.abs(x) / HALF;
        const warm = kind === "up" ? [B, C, BC] : night && kind !== "down" ? [B, BB, W] : [B, Y, BY];
        data[at] = lip ? mixAt(warm, near * 1.3, px, py) : mixAt(timber ? [K, Y] : [K, B], 0.35, px, py);
        continue;
      }
      const g = gap(x, y, timber);
      if (g <= 0) {
        data[at] = kind === "up" || kind === "down"
          ? stairs(x, y, px, py, kind === "up")
          : outside(x, y, px, py, night);
        // The reveal: the wall's thickness, dark on one side of the view.
        if (x > 0 && (timber ? x > OPEN - 2.6 : g > -2.6)) data[at] = K;
        continue;
      }
      if (timber) {
        // Two posts and a lintel that overhangs them, pegged.
        const lintel = y > 5 && y < 15;
        if (!lintel && (g > 8 || y <= 5)) continue;
        if (lintel && Math.abs(x) > HALF - 1.5) continue;
        const grain = lintel ? Math.sin(y * 2.3 + Math.sin(x * 0.16) * 1.6) : Math.sin(x * 2.1 + Math.sin(y * 0.13) * 1.8);
        const edge = lintel ? y > 13.2 && Math.abs(x) < OPEN + 1 : g < 1.4;
        const top = lintel ? y < 6.6 : false;
        data[at] = edge ? (night ? W : BY) : top ? Y : mixAt([K, Y], 0.42 + grain * 0.24, px, py);
        if (fine && (lintel ? y > 14.3 : g > 7.2)) data[at] = K;
        if (Math.hypot(Math.abs(x) - OPEN - 4, y - 10) < 1.4) data[at] = K;
        continue;
      }
      if (g > FRAME - OPEN) {
        // A hood of narrow stones over the arch; nothing beside the jambs.
        if (y < SPRING && g < FRAME - OPEN + 3) data[at] = fine ? (g < FRAME - OPEN + 1 ? K : B) : B;
        continue;
      }
      // Dressed stone: wedges round the arch, long and short work below.
      let joint: number;
      let block: number;
      if (y < SPRING) {
        const a = (Math.atan2(x, SPRING - y) / Math.PI) * 9 + 0.5;
        block = Math.floor(a);
        joint = Math.min(a - block, block + 1 - a) * 9;
      } else {
        const row = (y - SPRING) / 9.6;
        block = Math.floor(row) + 20;
        joint = Math.min(row % 1, 1 - (row % 1)) * 9.6;
      }
      const key = y < SPRING && block === 0;
      if (g < 1.6) {
        data[at] = kind === "up" ? BC : night && kind !== "down" ? W : BY;
      } else if (fine && joint < 0.75) {
        data[at] = K;
      } else {
        const tone = ((block * 37) % 5) * 0.06;
        const falloff = 1 - g / (FRAME - OPEN);
        data[at] = mixAt([B, BB, W], (key ? 0.62 : 0.12) + tone + falloff * 0.46, px, py);
        if (fine && g > FRAME - OPEN - 0.9) data[at] = K;
      }
    }
  }
  return { w, h, data };
}

const cache = new Map<string, Sprite>();

/** The doorway at a screen height. Past `MAX` the blitter enlarges it. */
const MAX = 220;
export function gateSprite(kind: GateKind, h: number): Sprite {
  const px = Math.max(4, Math.min(MAX, Math.round(h)));
  const night = lowMoon();
  const key = `${kind}|${px}|${night}|${sixteenBit()}`;
  let hit = cache.get(key);
  if (!hit) {
    if (cache.size > 160) cache.clear();
    cache.set(key, (hit = build(kind, px, night)));
  }
  return hit;
}
