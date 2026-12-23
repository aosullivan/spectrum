// What places are made of, for chamber.ts: every floor, wall and ceiling in
// them, a pixel at a time.
//
// A skin says how light and dark lie on a surface and nothing about colour.
// That is the place's own table, whose stone goes from its shadows to its
// firelight, so the same courses are blue and gold in the keep and black and
// red under the ground.

import type { Chamber, Ray } from "@/lib/rpg/chamber";
import { bayer, noise, rampColour, type Ramp } from "@/lib/rpg/dither";
import { sixteenBit } from "@/lib/rpg/look";
import { B, BB, BC, BM, BR, BW, BY, C, K, M, R, RAMP_F0, RAMP_G0, RAMP_K0, RAMP_K_N, W, Y } from "@/lib/rpg/palette";
import { FOCAL } from "@/lib/rpg/projection";
import { HORIZON, SCREEN_W, hash, type Screen } from "@/lib/rpg/screen";
import { CHALK0, HEATH0, HEATH_N, mixInk } from "@/lib/rpg/sixteen";

export type Skin = number;
export const FLAGS = 0;
export const ASHLAR = 1;
export const STEP = 2;
export const CARPET = 3;
export const BASALT = 4;
export const ROCK = 5;
export const DIRT = 6;
export const LAVA = 7;
export const MARBLE = 8;
export const CLOUD = 9;
export const PLANKS = 10;
export const BONES = 11;
/** Not stone at all: the place ends here and something else is beyond. */
export const OUT = 12;
export const GOLD = 13;
export const VEIN = 14;
export const WATER = 15;
export const BLACK = 16;
/** Slabs with the weather on them, for a floor with no roof over it. */
export const LEADS = 17;
/** Bare rock with something growing on it. */
export const MOSS = 18;
/** Water coming down a rock face, and lying quiet with light in it. */
export const FALL = 19;
/** Cut stone with an arch through it at the foot, for water to go under. */
export const CULVERT = 20;
/** Light, stood upon. */
export const LIGHTWAY = 21;
/** Rock with crystal all through it. */
export const GEODE = 22;
/** What three trolls have carried home. */
export const HOARD = 23;
/** Rushes, on a floor of earth. */
export const RUSHES = 24;
/** Mud and sticks, and a post here and there. */
export const DAUB = 25;

/** A cliff's face, in beds, with ivy down it; what grows on the top of one; and steps cut in it. */
export const CRAG = 26;
export const TURF = 27;
export const HEWN = 28;
/** The same rock, from inside it. */
export const HOLLOW = 30;
/** Ground that is somebody else's to draw: it is stood on, and that is all. */
export const UNSEEN = 29;

/** What a place is drawn in where there are only fifteen inks to draw it in. */
export interface Inks {
  stone: Ramp;
  ground: Ramp;
}
let inks: Inks = { stone: [K, B, BB, W], ground: [K, B, C] };
let many = true;
const flick = new Float32Array(8).fill(1);
let now = 0;
/** Distance at which the light is half gone. */
let haze = 0;

/** Say what the next picture is to be drawn with. */
export function dress(set: Inks, t: number, fog: number): void {
  inks = set;
  many = sixteenBit();
  now = t;
  haze = fog;
  for (let i = 0; i < 8; i++) flick[i] = 1 + Math.sin(t * 8 + i * 2.3) * 0.045 + Math.sin(t * 21 + i) * 0.025;
}

const mod = (v: number, n: number) => ((v % n) + n) % n;

function rung(base: number, level: number, x: number, y: number): number {
  const l = Math.max(0, Math.min(0.9999, level)) * (RAMP_K_N - 1);
  const i = Math.floor(l);
  return base + (bayer(x, y) < l - i ? i + 1 : i);
}
const stone = (level: number, x: number, y: number) => (many ? rung(RAMP_K0, level, x, y) : rampColour(inks.stone, level * 0.9, x, y));
const ground = (level: number, x: number, y: number) => (many ? rung(RAMP_G0, level, x, y) : rampColour(inks.ground, level * 0.8, x, y));

const chalk = (level: number, x: number, y: number) => (many ? rung(CHALK0, level, x, y) : rampColour(inks.stone, level * 0.9, x, y));
const leaf = (level: number, x: number, y: number) => (many ? rung(RAMP_F0, level, x, y) : rampColour(inks.ground, level * 0.8, x, y));

const LEYLIGHT = () => mixInk(C, RAMP_G0 + 1);
/** Cloth, from its folds to where the light is on it. */
const RED = [mixInk(mixInk(R, K), K), mixInk(R, K), R, mixInk(R, BR), BR];
const HOT = [mixInk(R, K), R, mixInk(R, BR), BR, mixInk(BR, BY), BY, BW];
const pick = (set: readonly number[], level: number, x: number, y: number) => {
  const l = Math.max(0, Math.min(0.9999, level)) * (set.length - 1);
  const i = Math.floor(l);
  return bayer(x, y) < (l - i - 0.5) / 0.35 + 0.5 ? set[i + 1] : set[i];
};
const HOT15 = [R, BR, BY];
const RED15 = [K, R, BR];

/** Molten, and moving: dark crust in plates with the heat showing between. */
function molten(x: number, y: number, sx: number, sy: number): number {
  const drift = now * 5;
  const a = noise(hash, x + drift, y + 7, 22);
  const b = noise(hash, x - drift * 0.6 + 50, y + 30, 11);
  const crack = 1 - Math.min(1, Math.abs(a + b * 0.5 - 0.72) * 5);
  const heat = 0.18 + crack * 0.72 + Math.sin(now * 1.7 + a * 9) * 0.06;
  return many ? pick(HOT, heat, sx, sy) : rampColour(HOT15, heat, sx, sy);
}

function floorInk(c: Chamber, i: number, skin: Skin, x: number, y: number, l: number, pixel: number, sx: number, sy: number): number {
  const line = Math.max(0.8, pixel);
  switch (skin) {
    case LAVA:
      return molten(x, y, sx, sy);
    case BLACK:
      return K;
    case CARPET: {
      const cx = x - Math.floor(x / 8) * 8;
      const cy = y - Math.floor(y / 8) * 8;
      const hem = 1.7;
      const edge =
        (cx < hem && c.skin[i - 1] !== CARPET) || (cx > 8 - hem && c.skin[i + 1] !== CARPET) ||
        (cy < hem && c.skin[i - c.w] !== CARPET) || (cy > 8 - hem && c.skin[i + c.w] !== CARPET);
      if (edge) return l > 0.4 ? BY : Y;
      const wear = (noise(hash, x, y, 5) - 0.5) * 0.14;
      return many ? pick(RED, l * 1.05 + wear, sx, sy) : rampColour(RED15, l + 0.2, sx, sy);
    }
    case VEIN: {
      const d = Math.abs(x - c.vein);
      const beat = 0.75 + 0.25 * Math.sin(y * 0.09 - now * 2.4);
      if (d < 1.1 + pixel * 0.4) return BC;
      if (d < 3.2 * beat + pixel * 0.4) return C;
      if (d < 7.5 * beat && many) return LEYLIGHT();
      return flags(x, y, l, line, pixel, sx, sy);
    }
    case STEP:
      return ground(l * (1.06 + (noise(hash, x, y, 7) - 0.5) * 0.16), sx, sy);
    case ROCK:
    case DIRT: {
      const wear = noise(hash, x, y, 26) * 0.5 + noise(hash, x + 31, y - 17, 9) * 0.34 + noise(hash, x, y, 3.4) * 0.16;
      const grit = pixel < 1.6 && hash(Math.floor(x / 2.4), Math.floor(y / 2.4)) % 100 < 5 ? 0.16 : 0;
      return ground(l * (0.66 + wear * 0.7) + grit * l, sx, sy);
    }
    case BASALT: {
      // Six-sided setts, near enough: rows half a stone out from each other.
      const row = Math.floor(y / 14);
      const u = x + (row & 1) * 8;
      const e = Math.min(mod(u, 16), 16 - mod(u, 16), mod(y, 14), 14 - mod(y, 14));
      if (e < line * 0.7) return ground(l * 0.32, sx, sy);
      const tone = (hash(Math.floor(u / 16) + 9, row) % 100) / 100;
      return ground(l * (0.76 + tone * 0.3) + (e < line * 1.8 && tone > 0.6 ? 0.07 : 0), sx, sy);
    }
    case MARBLE: {
      const a = Math.floor(x / 24);
      const b = Math.floor(y / 24);
      const e = Math.min(mod(x, 24), mod(y, 24));
      if (e < line * 0.7) return stone(l * 0.62, sx, sy);
      const dark = (a + b) & 1;
      const v = Math.abs(noise(hash, x + y * 0.4, y, 13) - 0.5);
      return stone(l * (dark ? 0.8 : 1) - (v < 0.035 ? 0.12 : 0), sx, sy);
    }
    case CLOUD: {
      const puff = noise(hash, x + now * 1.5, y, 30) * 0.6 + noise(hash, x - now, y + 40, 12) * 0.4;
      return stone(0.5 + (puff - 0.35) * 0.95 * Math.min(1.1, l + 0.2), sx, sy);
    }
    case PLANKS: {
      const b = mod(x, 11);
      if (b < line * 0.7) return ground(l * 0.35, sx, sy);
      const grain = noise(hash, x * 1.6, y * 0.12, 1.2);
      return ground(l * (0.7 + grain * 0.4 + ((hash(Math.floor(x / 11), 3) % 10) - 5) * 0.02), sx, sy);
    }
    case WATER: {
      const w = Math.sin(y * 0.21 + Math.sin(x * 0.07 + now) * 2 + now * 1.3) * 0.5 + noise(hash, x + now * 4, y, 16) - 0.5;
      return many ? (w > 0.52 ? C : w > 0.34 ? mixInk(B, C) : ground(l * 0.35, sx, sy)) : w > 0.4 ? C : B;
    }
    case LEADS: {
      const row = Math.floor(y / 26);
      const u = x + (row & 1) * 17;
      if (Math.min(mod(u, 34), mod(y, 26)) < line * 0.8) return stone(l * 0.4, sx, sy);
      const tone = ((hash(Math.floor(u / 34) * 5 + 3, row) % 100) / 100 - 0.5) * 0.14;
      const stain = (noise(hash, x, y, 34) - 0.5) * 0.3 + (noise(hash, x, y, 7) - 0.5) * 0.14;
      return stone(l * (0.62 + tone + stain), sx, sy);
    }
    case GOLD:
      return l > 0.55 ? BY : l > 0.3 ? Y : many ? mixInk(Y, K) : Y;
    case MOSS: {
      const thick = noise(hash, x, y, 30) * 0.62 + noise(hash, x + 17, y, 8) * 0.38;
      const nap = (noise(hash, x, y, 2.6) - 0.5) * 0.2;
      if (thick < 0.4) return stone(l * (0.5 + thick * 0.9 + nap), sx, sy);
      return ground(l * (0.72 + (thick - 0.4) * 1.2 + nap), sx, sy);
    }
    case TURF: {
      // Heather and grass where they can, and the rock coming through.
      const thick = noise(hash, x, y, 38) * 0.6 + noise(hash, x + 17, y + 60, 12) * 0.4;
      if (thick > 0.33) return heather(l * (thick < 0.36 ? 0.7 : 1), x, y, sx, sy);
      return chalk(l * (0.56 + thick * 0.7 + (noise(hash, x, y, 4) - 0.5) * 0.16), sx, sy);
    }
    case HEWN:
      return chalk(l * (0.8 + (noise(hash, x, y, 7) - 0.5) * 0.24 + (noise(hash, x, y, 30) - 0.5) * 0.2), sx, sy);
    case LIGHTWAY: {
      const run = Math.sin((x + y) * 0.11 - now * 3) * 0.5 + noise(hash, x, y - now * 14, 9) - 0.5;
      return many ? (run > 0.5 ? BW : run > 0.12 ? BC : mixInk(BC, C)) : run > 0.2 ? BW : BC;
    }
    case GEODE: {
      const wear = noise(hash, x, y, 26) * 0.5 + noise(hash, x + 31, y - 17, 9) * 0.5;
      const f = hash(Math.floor(x / 5), Math.floor(y / 5)) % 97;
      if (f < 5 && pixel < 3) return Math.sin(now * 2 + f * 5 + x) > 0.2 ? BC : many ? mixInk(BM, M) : BM;
      return ground(l * (0.7 + wear * 0.66), sx, sy);
    }
    case HOARD: {
      const c1 = hash(Math.floor(x / 3), Math.floor(y / 3)) % 100;
      if (c1 < 3) return BR;
      if (c1 < 5) return BC;
      const q = l * (0.5 + noise(hash, x, y, 5) * 0.7) + (c1 % 7) * 0.03;
      return q > 0.72 ? BW : q > 0.42 ? BY : q > 0.22 ? Y : many ? mixInk(Y, K) : K;
    }
    case RUSHES: {
      const lie = Math.floor(noise(hash, x, y, 20) * 4) * 0.8;
      const along = x * Math.cos(lie) + y * Math.sin(lie);
      const over = y * Math.cos(lie) - x * Math.sin(lie);
      const straw = noise(hash, over * 1.5, along * 0.12, 1.3);
      return ground(l * (0.62 + straw * 0.5 + (noise(hash, x, y, 11) - 0.5) * 0.2), sx, sy);
    }
    default:
      return flags(x, y, l, line, pixel, sx, sy);
  }
}

function flags(x: number, y: number, l: number, line: number, pixel: number, sx: number, sy: number): number {
  const row = Math.floor(y / 32);
  const u = x + (row & 1) * 16;
  const joint = mod(u, 32) < line || mod(y, 32) < line;
  if (joint) return ground(l * 0.42, sx, sy);
  const lip = mod(u, 32) < line * 2.2 && pixel < 1.4;
  const tone = ((hash(Math.floor(u / 32) * 5 + 3, row) % 100) / 100 - 0.5) * 0.12;
  const wear = (noise(hash, x, y, 9) - 0.5) * 0.12;
  return ground(l * (1 + tone + wear) + (lip ? 0.08 : 0), sx, sy);
}

const COURSE = 13;
const BLOCK = 27;

function courses(u: number, h: number, l: number, line: number, pixel: number, sx: number, sy: number): number {
  const row = Math.floor(h / COURSE);
  const shift = u + (row & 1) * BLOCK * 0.5 + (hash(row, 9) % 6);
  const inU = mod(shift, BLOCK);
  const inH = mod(h, COURSE);
  if (pixel < 3.4 && (inU < line || inH < line)) return stone(l * (pixel < 1.8 ? 0.44 : 0.6), sx, sy);
  const tone = ((hash(Math.floor(shift / BLOCK) * 7 + 5, row * 3) % 100) / 100 - 0.5) * 0.2;
  const wear = (noise(hash, u + 40, h * 1.3, 6) - 0.5) * 0.2;
  const lit = inH > COURSE - line * 1.1 && pixel < 2.4 ? 0.09 : 0;
  return stone(l * (0.92 + tone + wear) + lit, sx, sy);
}

/** `u` along the wall, `h` its height; `foot` and `top` where the face begins and ends. */
function wallInk(skin: Skin, u: number, h: number, foot: number, top: number, l: number, pixel: number, sx: number, sy: number, bare: boolean): number {
  const line = Math.max(0.9, pixel);
  switch (skin) {
    case STEP:
      return ground(h > top - Math.max(1, pixel * 0.9) ? l * 1.5 + 0.1 : l * 0.56, sx, sy);
    case CARPET:
      return many ? pick(RED, l * 0.6, sx, sy) : rampColour(RED15, l * 0.6, sx, sy);
    case BASALT: {
      // Great upright slabs, split down their length and never quite level.
      const col = Math.floor(u / 15);
      const slip = (hash(col, 31) % 40) - 20;
      const v = mod(h + slip, 58);
      const e = mod(u, 15);
      if (pixel < 5 && (e < line || v < line)) return stone(l * 0.3, sx, sy);
      const tone = ((hash(col, Math.floor((h + slip) / 58) * 5) % 100) / 100 - 0.5) * 0.3;
      const cut = (noise(hash, u * 2.2, h * 0.35, 5) - 0.5) * 0.24;
      const rim = e > 15 - line * 1.3 && pixel < 2.6 ? 0.14 * l : 0;
      return stone(l * (0.8 + tone + cut) + rim, sx, sy);
    }
    case ROCK:
    case DIRT: {
      const lump = noise(hash, u, h * 1.7, 21) * 0.55 + noise(hash, u + 13, h * 1.4, 8) * 0.3 + noise(hash, u, h, 3) * 0.15;
      const seam = Math.abs(noise(hash, u * 0.45 + 77, h * 2.4 + u * 0.3, 19) - 0.42) < 0.022 ? 0.68 : 1;
      return stone(l * (0.42 + lump * 1.02) * seam, sx, sy);
    }
    case MARBLE: {
      const up = h - foot;
      if (top - h < 3 || (up < 5 && top - foot > 20)) return top - h < 3 && top - h > 1.6 ? (l > 0.4 ? BY : Y) : stone(l * 1.08, sx, sy);
      const flute = Math.abs(mod(u, 8) - 4) / 4;
      return stone(l * (0.9 + flute * 0.22) + 0.05, sx, sy);
    }
    case CLOUD: {
      const puff = noise(hash, u + 5, h * 1.5, 18) * 0.7 + noise(hash, u, h, 6) * 0.3;
      return stone(0.3 + puff * 0.6 * l + Math.max(0, 1 - (top - h) / 16) * 0.24, sx, sy);
    }
    case PLANKS: {
      const b = mod(u, 9);
      const iron = mod(h - foot, 26) < 4.5;
      if (iron) return mod(u, 9) > 3 && mod(u, 9) < 6 && mod(h - foot, 26) > 1.4 && mod(h - foot, 26) < 3.4 ? (many ? W : BW) : stone(l * 0.5, sx, sy);
      if (b < line) return ground(l * 0.3, sx, sy);
      const grain = noise(hash, u * 1.1, h * 0.1, 1.7);
      const age = (hash(Math.floor(u / 9), 17) % 10) * 0.018;
      return many ? pick([K, mixInk(Y, K), mixInk(Y, K), Y, mixInk(Y, BY)], l * (0.62 + grain * 0.3 + age) + 0.1, sx, sy) : rampColour([K, Y, BY], l * (0.6 + grain * 0.4), sx, sy);
    }
    case BONES: {
      // The dead, stacked. A row of brows, and long bones laid end on between.
      const v = mod(h, 15);
      if (v < 5.5) {
        const d = Math.hypot(mod(u, 5) - 2.5, v - 2.7);
        return stone(d < 1 ? l * 0.2 : d < 2.3 ? l * 1.05 : l * 0.26, sx, sy);
      }
      const row = Math.floor(h / 15);
      const w = mod(u + (row & 1) * 5, 10) - 5;
      const y = v - 11;
      const skull = (w * w) / 17 + (y * y) / 13;
      const jaw = Math.abs(w) < 2.4 && v > 5.8 && v < 9;
      if (skull > 1 && !jaw) return stone(l * 0.16, sx, sy);
      if (Math.hypot(Math.abs(w) - 1.8, y + 0.5) < 1.25) return stone(l * 0.08, sx, sy);
      if (Math.abs(w) < 0.6 && y < -1.6 && y > -3) return stone(l * 0.2, sx, sy);
      return stone(l * (1.14 - skull * 0.34 + ((hash(Math.floor((u + (row & 1) * 5) / 10), row) % 10) - 5) * 0.025), sx, sy);
    }
    case GOLD:
      return l > 0.5 ? BY : Y;
    case BLACK:
      return K;
    case MOSS: {
      // It hangs over the top of the rock, and thins going down it.
      const lump = noise(hash, u, h * 1.7, 21) * 0.55 + noise(hash, u + 13, h * 1.4, 8) * 0.3 + noise(hash, u, h, 3) * 0.15;
      const down = (top - h) / Math.max(20, Math.min(70, top - foot));
      const grown = noise(hash, u, h * 0.5, 13) * 0.7 + noise(hash, u, h, 4) * 0.3 - down * 0.62;
      if (grown > 0.12) return ground(l * (0.62 + lump * 0.7), sx, sy);
      const seam = Math.abs(noise(hash, u * 0.45 + 77, h * 2.4 + u * 0.3, 19) - 0.42) < 0.022 ? 0.68 : 1;
      return stone(l * (0.42 + lump * 1.02) * seam, sx, sy);
    }
    case HEWN: {
      const nose = h > top - Math.max(1.2, pixel);
      return chalk(l * (nose ? 1.12 : 0.5 + (noise(hash, u, h, 6) - 0.5) * 0.24), sx, sy);
    }
    case CRAG:
      return crag(u, h, foot, top, l, pixel, sx, sy, false);
    case HOLLOW:
      return crag(u, h, foot, top, l, pixel, sx, sy, true);
    case FALL: {
      const strand = noise(hash, u * 1.2, h * 0.16 + now * 9, 3.2) * 0.7 + noise(hash, u * 0.5 + 40, h * 0.1 + now * 7, 5) * 0.3;
      const foam = Math.max(0, 1 - (h - foot) / 14);
      const v = strand + foam * 0.5;
      return many ? (v > 0.82 ? BW : v > 0.62 ? BC : v > 0.44 ? C : v > 0.28 ? mixInk(B, C) : B) : v > 0.7 ? BW : v > 0.45 ? BC : v > 0.3 ? C : B;
    }
    case LIGHTWAY:
      return many ? mixInk(BC, C) : BC;
    case GEODE: {
      const lump = noise(hash, u, h * 1.7, 21) * 0.55 + noise(hash, u + 13, h * 1.4, 8) * 0.45;
      const v = noise(hash, u * 0.7 + 9, h * 0.7, 9);
      const shard = v > 0.74 ? (v > 0.8 ? (Math.sin(now * 1.6 + u * 0.3) > 0 ? BC : BM) : C) : -1;
      return shard >= 0 && pixel < 4 ? shard : stone(l * (0.44 + lump * 0.95), sx, sy);
    }
    case HOARD: {
      const c1 = hash(Math.floor(u / 3), Math.floor(h / 3)) % 100;
      const q = l * (0.4 + noise(hash, u, h, 5) * 0.7);
      return c1 < 3 ? BR : q > 0.62 ? BW : q > 0.36 ? BY : q > 0.18 ? Y : many ? mixInk(Y, K) : K;
    }
    case DAUB: {
      const post = mod(u, 46);
      if (post < 6) return ground(l * (0.42 + noise(hash, u * 2, h * 0.14, 1.5) * 0.5) * (post < line ? 0.5 : 1), sx, sy);
      const belly = noise(hash, u, h, 24) * 0.5 + noise(hash, u, h, 5) * 0.3;
      const fallen = noise(hash, u + 60, h + 20, 13) > 0.78;
      if (fallen) return mod(h, 5) < line || mod(u + Math.floor(h / 5) * 4, 9) < line ? ground(l * 0.24, sx, sy) : ground(l * 0.6, sx, sy);
      return stone(l * (0.66 + belly * 0.6), sx, sy);
    }
    default: {
      // Plinth, string course: the lines that say how big it is.
      const up = h - foot;
      if (bare) return courses(u, h, l, line, pixel, sx, sy);
      if (top - foot < 26) return h > top - Math.max(1, pixel) ? stone(l * 1.3 + 0.05, sx, sy) : courses(u, h, l * 0.9, line, pixel, sx, sy);
      if (up < 9) return stone(up > 9 - line * 1.2 ? l * 1.35 : l * 0.82, sx, sy);
      const belt = mod(h, 96) - 48;
      if (Math.abs(belt) < 2) return stone(l * (belt > 2 - line * 1.2 ? 1.4 : 1.12), sx, sy);
      if (belt < 0 && belt > -2 - line * 1.4) return stone(l * 0.4, sx, sy);
      return courses(u, h, l, line, pixel, sx, sy);
    }
  }
}

/**
 * Thick beds of pale rock, each standing out over the one below and split
 * upright into blocks, with what has got a hold on it hanging down over them.
 * A block is a few flat planes, as if it had been struck off with a hammer.
 */
function crag(u: number, h: number, foot: number, top: number, l: number, pixel: number, sx: number, sy: number, bare: boolean): number {
  const drop = top - h;
  const lie = h + u * 0.07 + (noise(hash, u * 0.5 + 60, h * 0.2, 44) - 0.5) * 46 + (noise(hash, u, h * 0.5 + 7, 90) - 0.5) * 40;
  const deep = 27;
  const bed = Math.floor(lie / deep);
  const v = lie / deep - bed;
  const at = u + (hash(bed, 7) % 60) + (noise(hash, u, h * 0.7, 12) - 0.5) * 13;
  const wide = 30 + (hash(bed, 19) % 18);
  const n = Math.floor(at / wide);
  const b = at / wide - n;
  const line = Math.max(1.3, pixel * 1.1);

  let shade = 1;
  if (!bare && top - foot > 30) {
    // Ivy: ropes of it from wherever it is rooted, thick at the top and in tails
    // below, and what has started up from the ground to meet it.
    const root = noise(hash, u * 0.8 + 900, Math.floor(top / 60) * 40, 40);
    const tails = (noise(hash, u, 40, 9) - 0.5) * 54 + (noise(hash, u, 90, 3.4) - 0.5) * 20;
    const climb = (noise(hash, u * 0.8 + 300, 12, 34) - 0.66) * 330 + tails * 0.7 - (h - foot);
    const grown = Math.max((root - 0.63) * 620 + tails - drop, climb);
    if (grown > 0) return ivy(u, h, l * (grown < 6 ? 0.66 : 1), pixel, sx, sy);
    // Its shadow, down and to the right of it.
    if (grown > -8) shade = 0.7;
    if (drop < 2.5 + noise(hash, u, 3, 7) * 7) return heather(l * (0.95 - drop * 0.04), u, h, sx, sy);
  }

  // Gullies the whole height of it, where the rain has always come down.
  const gully = Math.abs(noise(hash, u * 0.9 + 140, h * 0.12, 34) - 0.5);
  if (gully < 0.018) return chalk(l * 0.16, sx, sy);
  const worn = gully < 0.075 ? 0.72 : 1;
  const split = hash(n + 40, bed * 5) % 10;
  if (v < (line / deep) * (split < 3 ? 0.4 : 1)) return chalk(l * 0.24, sx, sy);
  if (split > 3 && b * wide < line * (split > 7 ? 1.6 : 0.8)) return chalk(l * 0.28, sx, sy);
  // The planes: a lit top edge, a face, a side turned off, and an undercut.
  const tone = ((hash(n * 11 + 3, bed * 3 + 5) % 100) / 100 - 0.5) * 0.18;
  const facet = b + (v - 0.5) * 0.34 + (noise(hash, u, h, 9) - 0.5) * 0.3;
  const plane = v > 0.84 ? 0.98 : v < 0.24 + (noise(hash, u, bed * 9, 8) - 0.5) * 0.2 ? 0.44 : facet > 0.72 ? 0.58 : facet < 0.2 ? 0.86 : 0.74;
  const grain = (noise(hash, u * 1.2, h * 1.6, 4) - 0.5) * 0.1;
  const face = 0.84 + noise(hash, u * 0.8, h * 0.6 + 400, 52) * 0.34;
  return chalk(l * (plane + tone + grain) * shade * worn * face, sx, sy);
}

/** Leaves, in clumps, with the light coming down on them from the left. */
export function ivy(u: number, h: number, l: number, pixel: number, sx: number, sy: number): number {
  const lump = (a: number, b: number) => noise(hash, a * 0.9, b * 0.9 + 40, 9) * 0.6 + noise(hash, a, b, 3.6) * 0.4;
  const n = lump(u, h);
  const near = Math.max(0.25, 1 - pixel / 5);
  const relief = (n - lump(u + 1.6, h + 2.2)) * 1.7 * near;
  const mass = noise(hash, u * 0.7 + 80, h * 0.5, 26);
  return leaf(l * (0.36 + mass * 0.34 + (n - 0.5) * 0.5 - relief), sx, sy);
}

/** Heather, and the grass between. */
function heather(l: number, x: number, y: number, sx: number, sy: number): number {
  if (!many) return ground(l, sx, sy);
  const where = noise(hash, x + 210, y, 46) * 0.62 + noise(hash, x, y + 90, 13) * 0.38;
  if (where < 0.47) return ground(l * (0.42 + where * 0.7), sx, sy);
  const sprig = (noise(hash, x * 1.2, y * 1.6, 3) - 0.5) * 0.44;
  const k = Math.max(0, Math.min(0.9999, l * (0.34 + where * 0.5) + sprig * l)) * (HEATH_N - 1);
  const i = Math.floor(k);
  return HEATH0 + (bayer(sx, sy) < k - i ? i + 1 : i);
}

function lidInk(skin: Skin, x: number, y: number, h: number, l: number, pixel: number, curved: boolean, sx: number, sy: number): number {
  const line = Math.max(0.8, pixel);
  if (skin === ROCK || skin === DIRT) {
    const lump = noise(hash, x, y, 24) * 0.6 + noise(hash, x + 9, y, 8) * 0.4;
    return stone(l * (0.2 + lump * 0.8), sx, sy);
  }
  if (skin === HOLLOW) return chalk(l * (0.24 + noise(hash, x, y, 24) * 0.5 + noise(hash, x + 9, y, 8) * 0.34), sx, sy);
  if (skin === MOSS || skin === GEODE || skin === CRAG) return lidInk(ROCK, x, y, h, l, pixel, curved, sx, sy);
  if (skin === RUSHES) {
    // Thatch, from under it: the rafters, and what lies across them.
    const rafter = mod(x, 30);
    if (rafter < 4) return ground(l * (rafter < line ? 0.3 : 0.7), sx, sy);
    return ground(l * (0.24 + noise(hash, x * 0.2, y * 1.6, 1.8) * 0.4), sx, sy);
  }
  if (skin === MARBLE) return stone(l * 0.9, sx, sy);
  if (skin === BLACK) return K;
  if (skin === PLANKS) return floorInk(null as never, 0, PLANKS, x, y, l * 0.8, pixel, sx, sy);
  if (curved) {
    const e = Math.min(mod(y, 12), mod(x + Math.floor(y / 12) * 9, 18));
    return stone(l * (e < line ? 0.36 : 0.74), sx, sy);
  }
  const across = mod(y + 6, 48);
  const edge = Math.min(across, Math.abs(12 - across));
  if (edge < line * 0.8) return stone(l * 0.2, sx, sy);
  if (across < 12) return stone(l * 0.95 + 0.04, sx, sy);
  return stone(mod(x, 24) < line ? l * 0.35 : l * 0.62, sx, sy);
}

/** Light that has come a long way is less light. */
const dim = (l: number, z: number) => (haze > 0 ? l * Math.pow(0.5, z / haze) : l);

/** Rows of a floor or a ceiling at height `h`, met between two distances. */
export function paintBand(
  s: Screen, zs: Float32Array, c: Chamber, i: number, ray: Ray, sx: number,
  y0: number, y1: number, h: number, z0: number, z1: number, floor: boolean,
): void {
  const skin = floor ? c.skin[i] : c.lid[i];
  if (skin === UNSEEN) return;
  const f = flick[c.flame[i]];
  const curved = c.bend[i] > 0;
  for (let sy = y0; sy < y1; sy++) {
    const z = Math.max(z0, Math.min(z1, ((ray.eye - h) * FOCAL) / (sy + 0.5 - HORIZON)));
    const x = ray.ex + ray.dx * z;
    const y = ray.ey + ray.dy * z;
    const at = sy * SCREEN_W + sx;
    if (zs[at] < z - 4 - z * 0.03) continue;
    const l = dim(c.lightAt(x, y) * f, z);
    s.fb[at] = floor
      ? floorInk(c, i, skin, x, y, l * 0.94 * c.slopeAt(i, x, y), z / FOCAL, sx, sy)
      : lidInk(skin, x, y, h, l * 0.9, z / FOCAL, curved, sx, sy);
    zs[at] = z;
  }
}

/** The sun is low in the north-west: what each side of a thing has of it, by which way it is looked at. */
const sunOn = (side: number, away: number) => (side === 0 ? (away > 0 ? 1.06 : 0.66) : away > 0 ? 0.74 : 1.1);

/** Rows of an upright face, from `foot` to `top`, `z` off. */
export function paintFace(
  s: Screen, zs: Float32Array, c: Chamber, j: number, i: number, side: number, along: number, z: number,
  ray: Ray, sx: number, y0: number, y1: number, foot: number, top: number, over: boolean,
): void {
  const back = 4;
  const x = ray.ex + ray.dx * z - (side === 0 ? Math.sign(ray.dx) * back : 0);
  const y = ray.ey + ray.dy * z - (side === 1 ? Math.sign(ray.dy) * back : 0);
  const sun = c.sunny && c.ceil[i] >= 1e5;
  const near = dim(c.lightAt(x, y) * flick[c.flame[i]], z) * (sun ? sunOn(side, side === 0 ? ray.dx : ray.dy) : side === 0 ? 1 : 0.88);
  let skin: Skin = c.skin[j] === LAVA && !over ? LAVA : !over && top < 1e4 && (c.skin[j] === STEP || c.skin[j] === CARPET || (c.skin[j] === HEWN && top - foot < 24)) ? c.skin[j] : c.face[j];
  if (skin === CRAG && c.ceil[i] < 1e5) skin = HOLLOW;
  const pixel = z / FOCAL;
  const high = c.high[i];
  const trim = c.trim[j] > 0 ? c.trims[c.trim[j] - 1] : null;
  const across = trim && (trim.bend.across === "x") === (side === 1) ? along - trim.bend.mid : null;
  const ragged = c.ground === null && (foot < -1e3 || (c.floor[i] <= -1e4 && !over));
  const hang = ragged ? (top - foot) * (0.35 + 0.65 * noise(hash, along + (side ? 0 : 300), 5, 23)) : 0;
  for (let sy = y0; sy < y1; sy++) {
    const h = ray.eye - ((sy + 0.5 - HORIZON) * z) / FOCAL;
    if (ragged && top - h > hang) continue;
    const at = sy * SCREEN_W + sx;
    if (zs[at] < z - 4 - z * 0.03) continue;
    zs[at] = z;
    if (skin === LAVA) {
      s.fb[at] = molten(along, h * 2, sx, sy);
      continue;
    }
    const dh = (h - high) / 120;
    const l = sun ? near : near * (1 - 0.55 * Math.min(1, dh * dh));
    if (across !== null) {
      const ring = surround(trim!, across, h);
      if (ring >= 0 && ring < 6.4) {
        s.fb[at] = dressed(trim!, across, h, ring, l, Math.max(0.9, pixel), sx, sy);
        continue;
      }
      if (ring < 0 && skin === CULVERT) {
        s.fb[at] = under(trim!, across, h, l, sx, sy);
        continue;
      }
    }
    s.fb[at] = wallInk(skin, along, h, foot, Math.min(top, 1e4), l, pixel, sx, sy, over || c.skin[i] === STEP);
  }
}

/** In under a bridge: black, and what light there is lying on the water. */
function under(t: { bend: { half: number }; base: number }, u: number, h: number, l: number, sx: number, sy: number): number {
  const up = h - t.base;
  const in_ = 1 - Math.abs(u) / t.bend.half;
  if (up < 9) {
    const w = Math.sin(up * 2.1 + now * 2.4 + u * 0.2) + noise(hash, u + now * 6, up * 3, 4) - 0.5;
    return w > 0.75 ? C : w > 0.2 ? (many ? mixInk(B, C) : B) : ground(l * 0.18, sx, sy);
  }
  return stone(l * 0.2 * (1 - in_) + 0.02, sx, sy);
}

/** How far outside an opening's edge a point is on the wall round it, or -1 within. */
function surround(t: { bend: { half: number; spring: number; rise: number; pointed: boolean }; base: number }, u: number, h: number): number {
  const { half, spring, rise, pointed } = t.bend;
  if (h < t.base) return 99;
  const a = Math.abs(u);
  if (h < spring) return a < half ? -1 : a - half;
  // Near enough the distance to the curve, for as thin a ring as this is.
  const q = Math.min(1, a / half);
  const edge = spring + rise * (pointed ? (1 - q) * (1 + q * 0.62) : Math.sqrt(1 - q * q));
  if (a < half && h < edge) return -1;
  const n = Math.hypot(a / half, (h - spring) / rise);
  return pointed ? Math.min(h - edge, 99) * (0.55 + 0.45 * (1 - q)) : Math.max(0, (n - 1) * Math.min(half, rise));
}

/** The stones set round it: wedges over the arch, long and short below. */
function dressed(t: { bend: { half: number; spring: number; rise: number }; base: number }, u: number, h: number, ring: number, l: number, line: number, sx: number, sy: number): number {
  const over = h >= t.bend.spring;
  const step = over ? (Math.atan2(u, Math.max(0.01, h - t.bend.spring)) / Math.PI) * 11 + 0.5 : (h - t.base) / 9;
  const block = Math.floor(step);
  const joint = Math.min(step - block, block + 1 - step) * (over ? 5 : 9);
  if (ring < Math.max(1, line * 0.8)) return stone(l * 1.55 + 0.12, sx, sy);
  if (joint < line * 0.6 || ring > 6.4 - line * 0.8) return stone(l * 0.34, sx, sy);
  const key = over && block === 0;
  return stone(l * (1.06 + ((block * 37) % 5) * 0.05 + (key ? 0.2 : 0)) + 0.05, sx, sy);
}
