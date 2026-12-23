// The outsides of buildings, under the low sun and its night.
//
// structures.ts fills a wall with one tone and rules lines across it, which up
// close is a dark sheet with string on it. Here a wall is a surface: every
// pixel is traced back to the point of masonry or timber it lands on, asks
// what is there, and climbs that material's ramp by how much light reaches it.
// Plaster and stone use the stone row, thatch the soil row, lamps the inks.
//
// A door is a hole IN the wall drawn by the same pass as the wall round it:
// jambs, lintel and sill are the wall's own timbers, the leaf hangs in the
// plane of the hole, and through it you see the room the threshold leads to.
//
// Walls are cut into short lengths, each sorted at its own depth, so a figure
// beside the far end of a long wall is not painted over by its near end.

import { bayer, noise } from "@/lib/rpg/dither";
import { lowMoon, sixteenBit } from "@/lib/rpg/look";
import { wallMap } from "@/lib/rpg/lowsun";
import { TIMBER0 } from "@/lib/rpg/sixteen";
import { B, BM, BR, BW, BY, DIM0, K, M, PALETTE_N, R, RAMP_G0, RAMP_K0, Y } from "@/lib/rpg/palette";
import { FOCAL, eyeHeight, eyeOf, forward, type CameraState } from "@/lib/rpg/projection";
import { HORIZON, HUD_TOP, SCREEN_W, hash, type Screen } from "@/lib/rpg/screen";
import type { Box, FaceDraw } from "@/lib/rpg/structures";
import { washed } from "@/lib/rpg/sixteen";
import { unturn } from "@/lib/rpg/town";
import type { Doorway, House } from "@/lib/rpg/village";

const NEAR = 6;
export const CLEAR = -1;
/** The seven tones of thatch and oak. */
export const oak = () => (sixteenBit() ? TIMBER0 : RAMP_G0);
export const mod = (v: number, n: number) => ((v % n) + n) % n;
const clamp = (v: number) => Math.max(0, Math.min(0.9999, v));

/** A rung of a seven-step ramp, dithered only close to the change. */
export function rung(base: number, level: number, x: number, y: number): number {
  const l = clamp(level) * 6;
  const i = Math.floor(l);
  return base + (bayer(x, y) < (l - i - 0.5) / 0.6 + 0.5 ? i + 1 : i);
}

/** Everything about the eye a surface needs, worked out once a frame. */
export interface View {
  ex: number;
  ey: number;
  eh: number;
  fx: number;
  fy: number;
  /**
   * For each screen column, the solid wall that hides the most of it: its
   * depth, and the rows it fills. Half of what a keep is made of stands behind
   * the other half, and working out stone nobody will see is most of the cost.
   */
  coverZ: Float32Array;
  coverTop: Int16Array;
  coverEnd: Int16Array;
  /** Quarters the house in hand is turned from facing south; its own frame is the one drawn in. */
  turn: number;
}

const ROUND: readonly Side[] = ["south", "west", "north", "east"];
/** Which way a side really faces. */
const truly = (v: View, side: Side): Side => ROUND[(ROUND.indexOf(side) + v.turn) % 4];
/** The same eye, as something turned so many quarters about a point would have it. */
export function turnView(v: View, turn: number, x: number, y: number): View {
  if (turn === 0) return v;
  const [ex, ey] = unturn(turn, v.ex - x, v.ey - y);
  const [fx, fy] = unturn(turn, v.fx, v.fy);
  return { ...v, ex: x + ex, ey: y + ey, fx, fy, turn };
}

/** What is at a point of a surface: an ink, or CLEAR for nothing. */
export type Skin = (u: number, v: number, z: number, sx: number, sy: number) => number;

export const depthOf = (v: View, x: number, y: number) => (x - v.ex) * v.fx + (y - v.ey) * v.fy;

function put(s: Screen, at: number, ink: number, z: number): void {
  if (ink < 0) return;
  // There may be a hill between.
  if (s.groundZ && s.groundZ[at] < z - s.groundSlack) return;
  // Inks W and BW are lamps here, not chalk lines: only distance recolours.
  s.fb[at] = z > 650 && ink < PALETTE_N ? wallMap(z)[ink] : ink;
}

/** Screen columns a run of ground points covers, or null when all behind. */
function columns(v: View, pts: ReadonlyArray<readonly [number, number]>): [number, number] | null {
  let lo = Infinity;
  let hi = -Infinity;
  let behind = false;
  let ahead = false;
  for (const [x, y] of pts) {
    const z = depthOf(v, x, y);
    if (z < NEAR) {
      behind = true;
      continue;
    }
    ahead = true;
    const c = 128 + (((x - v.ex) * v.fy - (y - v.ey) * v.fx) * FOCAL) / z;
    lo = Math.min(lo, c);
    hi = Math.max(hi, c);
  }
  if (!ahead) return null;
  if (behind) return [0, SCREEN_W - 1];
  const a = Math.max(0, Math.floor(lo));
  const b = Math.min(SCREEN_W - 1, Math.ceil(hi));
  return a > b ? null : [a, b];
}

/**
 * An upright surface from a to b. `u` runs in world units from `from`, `v` is
 * height. `both` for a door leaf, which has two sides; walls show one.
 */
export function upright(
  v: View,
  a: readonly [number, number],
  b: readonly [number, number],
  h0: number,
  h1: number,
  from: number,
  skin: Skin,
  both = false,
  /** Height to which it is solid from its foot, with nothing to see through. */
  solidTo = -1,
): FaceDraw | null {
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  const len = Math.hypot(dx, dy);
  // Outward is to the left of the run from a to b.
  if (!both && (v.ex - a[0]) * dy - (v.ey - a[1]) * dx >= 0) return null;
  const span = columns(v, [a, b]);
  if (!span) return null;
  if (solidTo > h0) {
    for (let sx = span[0]; sx <= span[1]; sx++) {
      const k = (sx - 128) / FOCAL;
      const rx = v.fx + v.fy * k;
      const ry = v.fy - v.fx * k;
      const det = rx * dy - ry * dx;
      if (Math.abs(det) < 1e-6) continue;
      const z = ((a[0] - v.ex) * dy - (a[1] - v.ey) * dx) / det;
      const t = ((a[0] - v.ex) * ry - (a[1] - v.ey) * rx) / det;
      if (z < NEAR || t < 0 || t >= 1) continue;
      const top = Math.max(0, Math.ceil(HORIZON + ((v.eh - solidTo) * FOCAL) / z));
      const end = Math.min(HUD_TOP, Math.ceil(HORIZON + ((v.eh - h0) * FOCAL) / z));
      if (end - top > v.coverEnd[sx] - v.coverTop[sx]) {
        v.coverZ[sx] = z;
        v.coverTop[sx] = top;
        v.coverEnd[sx] = end;
      }
    }
  }
  return {
    z: depthOf(v, a[0] + dx / 2, a[1] + dy / 2),
    paint: (s) => {
      for (let sx = span[0]; sx <= span[1]; sx++) {
        const k = (sx - 128) / FOCAL;
        const rx = v.fx + v.fy * k;
        const ry = v.fy - v.fx * k;
        const det = rx * dy - ry * dx;
        if (Math.abs(det) < 1e-6) continue;
        const z = ((a[0] - v.ex) * dy - (a[1] - v.ey) * dx) / det;
        if (z < NEAR) continue;
        const t = ((a[0] - v.ex) * ry - (a[1] - v.ey) * rx) / det;
        if (t < 0 || t >= 1) continue;
        const y0 = Math.max(0, Math.ceil(HORIZON + ((v.eh - h1) * FOCAL) / z));
        const y1 = Math.min(HUD_TOP - 1, Math.ceil(HORIZON + ((v.eh - h0) * FOCAL) / z) - 1);
        const hidden = z > v.coverZ[sx] + 0.5;
        for (let sy = y0; sy <= y1; sy++) {
          if (hidden && sy >= v.coverTop[sx] && sy < v.coverEnd[sx]) {
            sy = v.coverEnd[sx] - 1;
            continue;
          }
          const h = v.eh - ((sy - HORIZON) * z) / FOCAL;
          put(s, sy * SCREEN_W + sx, skin(from + t * len, h, z, sx, sy), z);
        }
      }
    },
  };
}

/** An upright surface in lengths, so each sorts where it stands. */
export function run(
  out: FaceDraw[],
  v: View,
  a: readonly [number, number],
  b: readonly [number, number],
  h0: number,
  h1: number,
  skin: Skin,
  step = 32,
  solidTo = -1,
): void {
  const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
  const n = Math.max(1, Math.round(len / step));
  const at = (i: number): [number, number] => [
    a[0] + ((b[0] - a[0]) * i) / n,
    a[1] + ((b[1] - a[1]) * i) / n,
  ];
  for (let i = 0; i < n; i++) {
    const job = upright(v, at(i), at(i + 1), h0, h1, (len * i) / n, skin, false, solidTo);
    if (job) out.push(job);
  }
}

/**
 * A level or pitched rectangle: height h0 at y0 running to h1 at y1. The skin
 * is told world x and y, and whether it is being seen from beneath.
 */
export function slab(
  v: View,
  x0: number,
  x1: number,
  y0: number,
  y1: number,
  h0: number,
  h1: number,
  z: number,
  skin: (x: number, y: number, z: number, sx: number, sy: number, under: boolean) => number,
): FaceDraw | null {
  const lo = Math.min(y0, y1);
  const hi = Math.max(y0, y1);
  const span = columns(v, [[x0, y0], [x1, y0], [x0, y1], [x1, y1]]);
  if (!span) return null;
  const pitch = (h1 - h0) / (y1 - y0);
  const over = v.eh - (h0 + (v.ey - y0) * pitch);
  return {
    z,
    paint: (s) => {
      let top = Infinity;
      let bottom = -Infinity;
      for (const [x, y, h] of [[x0, y0, h0], [x1, y0, h0], [x0, y1, h1], [x1, y1, h1]]) {
        const d = depthOf(v, x, y);
        if (d < NEAR) {
          top = 0;
          bottom = HUD_TOP;
          break;
        }
        const row = HORIZON + ((v.eh - h) * FOCAL) / d;
        top = Math.min(top, row);
        bottom = Math.max(bottom, row);
      }
      const r0 = Math.max(0, Math.floor(top));
      const r1 = Math.min(HUD_TOP - 1, Math.ceil(bottom));
      for (let sx = span[0]; sx <= span[1]; sx++) {
        const k = (sx - 128) / FOCAL;
        const rx = v.fx + v.fy * k;
        const ry = v.fy - v.fx * k;
        // How near and how far this column can meet the rectangle at all.
        let d0 = NEAR;
        let d1 = 1400;
        if (Math.abs(rx) > 1e-6) {
          const p = (x0 - v.ex) / rx;
          const q = (x1 - v.ex) / rx;
          d0 = Math.max(d0, Math.min(p, q));
          d1 = Math.min(d1, Math.max(p, q));
        }
        if (Math.abs(ry) > 1e-6) {
          const p = (lo - v.ey) / ry;
          const q = (hi - v.ey) / ry;
          d0 = Math.max(d0, Math.min(p, q));
          d1 = Math.min(d1, Math.max(p, q));
        }
        if (d0 > d1) continue;
        const rowAt = (d: number) => HORIZON + (over / d - ry * pitch) * FOCAL;
        const ra = Math.max(r0, Math.floor(Math.min(rowAt(d0), rowAt(d1))));
        const rb = Math.min(r1, Math.ceil(Math.max(rowAt(d0), rowAt(d1))));
        for (let sy = ra; sy <= rb; sy++) {
          const fall = (sy - HORIZON) / FOCAL + ry * pitch;
          const d = over / fall;
          if (!(d >= NEAR) || d > 1400) continue;
          if (d > v.coverZ[sx] + 0.5 && sy >= v.coverTop[sx] && sy < v.coverEnd[sx]) continue;
          const x = v.ex + rx * d;
          const y = v.ey + ry * d;
          if (x < x0 || x >= x1 || y < lo || y >= hi) continue;
          put(s, sy * SCREEN_W + sx, skin(x, y, d, sx, sy, over < 0), d);
        }
      }
    },
  };
}

// ------------------------------------------------------------------- light

export type Side = "south" | "north" | "west" | "east";

/** The light hangs in the north-west; a face turned from it has the sky. */
export function facing(side: Side): number {
  const moon = lowMoon();
  if (side === "north") return moon ? 0.74 : 0.8;
  if (side === "west") return moon ? 0.68 : 0.76;
  if (side === "east") return moon ? 0.46 : 0.5;
  return moon ? 0.5 : 0.55;
}

/**
 * Lamplight over a surface. By day it is a lift up the same warm ramp; after
 * dark the ramp is blue, so it is laid in as amber through the dither.
 */
export function lamplit(ink: number, glow: number, dark: boolean, sx: number, sy: number): number {
  if (!lowMoon() || glow <= 0.04) return ink;
  const b = bayer(sx, sy);
  if (dark) return b < glow * 0.55 ? DIM0 + Y : ink;
  return b < glow - 0.45 ? Y : b < glow * 1.3 ? DIM0 + Y : ink;
}

// ------------------------------------------------------------------- stone

/** Coursed blocks: a tone each, a dark joint, and a lit upper arris. */
export function ashlar(
  u: number,
  h: number,
  z: number,
  light: number,
  course: number,
  seed: number,
  sx: number,
  sy: number,
): number {
  const pixel = z / FOCAL;
  const row = Math.floor(h / course);
  const long = course * 2.1;
  const shift = u + (row & 1) * long * 0.5 + (hash(row, seed) % 7);
  const col = Math.floor(shift / long);
  const inU = mod(shift, long);
  const inH = mod(h, course);
  const joint = Math.max(0.9, pixel);
  const fine = pixel < course * 0.3;
  if (fine && (inU < joint || inH < joint)) return rung(RAMP_K0, light * 0.32, sx, sy);
  const tone = ((hash(col * 7 + seed, row * 3) % 100) / 100 - 0.5) * 0.17;
  const wear = (noise(hash, u + seed * 13, h * 1.3, 6) - 0.5) * 0.16;
  const arris = fine && inH > course - joint ? 0.13 : 0;
  return rung(RAMP_K0, light * (0.9 + tone + wear) + arris, sx, sy);
}

const DETAIL_COURSE: Record<string, number> = { tower: 12, gate: 13, wall: 11 };

/** One wall of a stone box: blocks, a slit or two, and its edges alight. */
export function masonrySkin(box: Box, side: Side, length: number): Skin {
  const light = facing(side) * (box.detail ? 0.86 : 0.95);
  const course = Math.min(DETAIL_COURSE[box.detail ?? ""] ?? 9, (box.top - box.base) / 1.5);
  const seed = Math.round(box.x * 3 + box.y) & 255;
  const slits =
    (box.detail === "tower" || box.detail === "gate") && box.base === 0
      ? length > 54 ? [length * 0.34, length * 0.66] : [length / 2]
      : [];
  const night = lowMoon();
  // Which end of the face the light comes from, as `u` runs.
  const sunward = side === "south" ? 0 : side === "north" ? length : side === "west" ? 0 : length;
  return (u, h, z, sx, sy) => {
    const pixel = z / FOCAL;
    for (const c of slits) {
      const du = Math.abs(u - c);
      if (h > 38 && h < 62 && du < 4) {
        if (du < 1.3 + (h < 42 ? 1 : 0)) return night && h < 52 ? DIM0 + Y : K;
        return rung(RAMP_K0, light * (u < c ? 0.6 : 1.2), sx, sy);
      }
    }
    const edge = Math.max(1, pixel);
    if (h > box.top - edge) return rung(RAMP_K0, light + 0.3, sx, sy);
    if (Math.abs(u - sunward) < edge) return rung(RAMP_K0, light + 0.24, sx, sy);
    let l = light;
    // Damp at the foot, and dark under a merlon's own weight.
    if (box.base === 0) l *= 0.7 + 0.3 * Math.min(1, h / 16);
    return ashlar(u, h, z, l, course, seed, sx, sy);
  };
}

// ------------------------------------------------------------------ timber

/** A squared beam: grain along it, dark at its lower edge, bright at the top. */
export function beam(across: number, width: number, along: number, light: number, pixel: number, sx: number, sy: number): number {
  const line = Math.max(0.7, pixel);
  if (across < line) return RAMP_K0;
  const fair = sixteenBit();
  if (width - across < line && pixel < 1.4) return rung(fair ? TIMBER0 : RAMP_K0, light * 0.62, sx, sy);
  const grain = Math.sin(across * 2.6 + Math.sin(along * 0.16) * 1.5) * 0.05;
  return rung(fair ? TIMBER0 : RAMP_K0, light * (fair ? 0.38 : 0.27) + grain, sx, sy);
}

/** Boards, nailed and hinged: a leaf, or the shut face of a small door. */
export function planks(u: number, h: number, width: number, height: number, light: number, pixel: number, sx: number, sy: number, warded: boolean): number {
  const line = Math.max(0.8, pixel);
  const edge = Math.min(u, width - u, height - h);
  if (edge < line) return RAMP_K0;
  // The ring, on the free side, and two long iron straps from the hinge.
  const ring = Math.hypot(u - width * 0.82, h - height * 0.46);
  if (ring < 2.2 && ring > (pixel < 0.7 ? 1.1 : 0)) return BY;
  for (const at of [0.2, 0.8]) {
    const dy = Math.abs(h - height * at);
    if (dy < 1.7 && u < width * 0.72) {
      const stud = pixel < 0.8 && mod(u, 5) < 1.2 && dy < 0.7;
      return stud ? RAMP_K0 + 5 : dy > 1.7 - line * 0.6 && h > height * at ? RAMP_K0 + 2 : K;
    }
  }
  const board = width / (warded ? 4 : 5);
  if (mod(u, board) < line) return RAMP_K0;
  const n = Math.floor(u / board);
  const tone = (hash(n, warded ? 9 : 3) % 100) / 700;
  const grain = Math.sin(u * 2.4 + Math.sin(h * 0.2 + n) * 1.8) * 0.07;
  // Oak is redder than the frame about it: the soil row, not the stone.
  return rung(oak(), light * (0.82 + tone) + grain, sx, sy);
}

// ------------------------------------------------------------------ thatch

function thatch(x: number, down: number, light: number, pixel: number, sx: number, sy: number): number {
  // Straw lies down the slope in overlapping coats, each casting on the next.
  const wave = Math.sin(x * 0.11) * 1.6 + Math.sin(x * 0.37) * 0.8;
  const coat = mod(down + wave, 13) / 13;
  const straw = pixel < 1.6 ? ((hash(Math.floor(x * 0.9), Math.floor((down + wave) / 13)) % 100) / 100 - 0.5) * 0.2 : 0;
  const patch = (noise(hash, x, down * 1.6, 19) - 0.5) * 0.18;
  return rung(oak(), light * (coat > 0.86 ? 0.52 : 0.84 + coat * 0.2) + straw + patch, sx, sy);
}

/** Courses of tile or slate, as a rung from 0 to 6: each its own tone, and lapping the one below. */
export function tiles(x: number, down: number, light: number, pixel: number, sx: number, sy: number): number {
  const course = Math.floor(down / 6);
  const in6 = mod(down, 6);
  const shift = x + (course & 1) * 3.5;
  const tone = ((hash(Math.floor(shift / 7), course) % 100) / 100 - 0.5) * 0.26;
  const lap = pixel < 2.2 && in6 > 6 - Math.max(1, pixel) ? 0.42 : 1;
  const gap = pixel < 0.9 && mod(shift, 7) < 0.9 ? 0.6 : 1;
  return rung(0, light * lap * gap * (0.86 + in6 * 0.03) + tone, sx, sy);
}

/** The tones a roof is laid in, if it is not thatch. */
export function roofing({ roofing: kind }: Pick<House, "roofing">): Uint16Array | null {
  if (kind === undefined || kind === "thatch") return null;
  if (!sixteenBit()) return Uint16Array.from({ length: 7 }, (_, i) => (kind === "tile" ? RAMP_G0 : RAMP_K0) + i);
  return kind === "tile" ? washed(oak(), 7, BR) : washed(RAMP_K0, 7, B, true);
}
/** How much of the light a pitch gets, by the way it faces. */
const ROOF_LIGHT: Record<Side, number> = { south: 0.66, north: 0.95, west: 0.92, east: 0.7 };

// ------------------------------------------------------------------- houses

const WINDOW = { half: 9, sill: 20, head: 36 };
const UPSTAIRS = 39;
const OVER = 7;

/** A window from the street: frame, leaded panes, and whoever is in. */
function pane(du: number, h: number, light: number, lived: boolean, pixel: number, sx: number, sy: number): number {
  const line = Math.max(0.8, pixel);
  const out = Math.max(Math.abs(du) - WINDOW.half, WINDOW.sill - h, h - WINDOW.head);
  if (out > 0) {
    if (h < WINDOW.sill) return rung(RAMP_K0, light * 1.25, sx, sy);
    return out > 2.2 - line ? RAMP_K0 : rung(RAMP_K0, light * 0.36, sx, sy);
  }
  if (Math.abs(du) < line * 0.7 || Math.abs(h - 29) < line * 0.6) return RAMP_K0;
  if (pixel < 0.6 && (mod(du + h, 5) < 0.55 || mod(du - h, 5) < 0.55)) return RAMP_K0 + (lived ? 2 : 0);
  if (!lived) {
    // Nobody home: the sky in the glass, and that only at the top.
    return rung(RAMP_K0, 0.1 + (h - 20) * 0.018 + (du + h * 0.6 > 14 && du + h * 0.6 < 19 ? 0.3 : 0), sx, sy);
  }
  const fire = 1 - Math.hypot(du * 0.75, (h - 25) * 0.9) / 13;
  const b = bayer(sx, sy);
  return b < fire * 1.5 - 0.35 ? BY : b < fire * 1.3 + 0.55 ? Y : R;
}

/** Through an open door: the ray carries on into the actual room. */
function within(house: House, v: View, sx: number, sy: number): number {
  const k = (sx - 128) / FOCAL;
  const rx = v.fx + v.fy * k;
  const ry = v.fy - v.fx * k;
  const face = house.y - house.d / 2;
  const back = ry > 0.02 ? (face + house.d - 32 - v.ey) / ry : 9999;
  const side = rx > 0.001 ? (house.x + 48 - v.ex) / rx : rx < -0.001 ? (house.x - 48 - v.ex) / rx : 9999;
  const floor = sy > HORIZON ? (v.eh * FOCAL) / (sy - HORIZON) : 9999;
  const z = Math.min(back, side > 0 ? side : 9999, floor);
  const x = v.ex + rx * z - house.x;
  const y = v.ey + ry * z - face;
  const h = v.eh - ((sy - HORIZON) * z) / FOCAL;
  const b = bayer(sx, sy);
  const far = Math.hypot(x, y - (house.d - 36), h - 6);
  const l = house.lived ? 0.25 + Math.max(0, 1 - far / 130) * 0.75 : 0.22;
  if (z === back && Math.abs(x) < 13 && h < 20) {
    if (!house.lived) return K;
    const fire = 1 - Math.hypot(x / 13, (h - 3) / 15);
    return b < fire * 1.8 - 0.6 ? BY : b < fire * 1.6 ? Y : R;
  }
  if (z === floor) {
    if (mod(x, 10.5) < 1) return K;
    return house.lived ? (b < l - 0.3 ? Y : b < l + 0.1 ? DIM0 + Y : DIM0 + R) : rung(RAMP_K0, l * 0.7, sx, sy);
  }
  if (h > house.eave - 16) return K;
  return house.lived ? (b < l - 0.55 ? Y : b < l + 0.15 ? DIM0 + Y : DIM0 + R) : rung(RAMP_K0, l, sx, sy);
}

/** Where the uprights go: the corners, either side of a hole, and between. */
function posts(length: number, holes: ReadonlyArray<{ at: number; half: number }>): number[] {
  const out = [2.4, length - 2.4];
  for (const hole of holes) out.push(hole.at - hole.half - 2.4, hole.at + hole.half + 2.4);
  out.sort((a, b) => a - b);
  const all: number[] = [];
  for (let i = 0; i < out.length; i++) {
    if (i > 0) {
      const gap = out[i] - out[i - 1];
      const inHole = holes.some((q) => q.at > out[i - 1] && q.at < out[i]);
      const n = inHole ? 1 : Math.max(1, Math.round(gap / 34));
      for (let j = 1; j < n; j++) all.push(out[i - 1] + (gap * j) / n);
    }
    all.push(out[i]);
  }
  return all;
}

interface Front {
  /** Centre of the doorway along the wall. */
  at: number;
  half: number;
  height: number;
}

/** A timbered wall: stone foot, oak frame, plaster between, holes and all. */
function houseSkin(house: House, v: View, side: Side, length: number, windows: readonly number[], door: Front | null): Skin {
  const base = facing(truly(v, side));
  const lime = house.wash !== undefined && sixteenBit() ? washed(RAMP_K0, 7, house.wash) : null;
  const eave = house.eave;
  const frame = posts(length, [
    ...windows.map((at) => ({ at, half: WINDOW.half + 1.5 })),
    ...(door ? [{ at: door.at, half: door.half }] : []),
  ]);
  const lamp = door && house.lived ? { u: door.at + door.half + 2.4, h: door.height - 7 } : null;
  const seed = Math.round(house.x) & 255;
  const half = house.d / 2;
  const pitch = pitchOf(house);
  const lantern = (u: number, h: number, pixel: number, sx: number, sy: number): number => {
    if (!lamp) return CLEAR;
    const du = Math.abs(u - lamp.u);
    const dh = h - lamp.h;
    if (du < 2.6 && dh > -4 && dh < 4) {
      if (dh > 2.8 || dh < -3 || (pixel < 0.8 && du > 2)) return K;
      return du < 1.2 && Math.abs(dh) < 1.7 ? BW : bayer(sx, sy) < 0.5 ? BY : Y;
    }
    return du < Math.max(0.6, pixel / 2) && dh >= 4 && dh < 7 ? K : CLEAR;
  };
  return (u, h, z, sx, sy) => {
    const pixel = z / FOCAL;
    // The end walls run up into the pitch of the roof.
    const under = side === "west" || side === "east" ? eave + (half - Math.abs(u - half)) * pitch : eave;
    if (h > under) return CLEAR;
    if (door) {
      const du = Math.abs(u - door.at);
      if (du < door.half && h < door.height && h > 2) {
        // The wall's own thickness, down the side you can see of it.
        return within(house, v, sx, sy);
      }
    }
    const lit = lantern(u, h, pixel, sx, sy);
    if (lit !== CLEAR) return lit;

    let glow = 0;
    if (lamp) glow = Math.max(0, 1 - Math.hypot(u - lamp.u, (h - lamp.h) * 0.9) / 38) ** 1.4;
    if (house.lived) {
      for (const at of windows) {
        const d = Math.hypot(Math.max(0, Math.abs(u - at) - 9), Math.max(0, Math.abs(h - 27) - 8));
        glow = Math.max(glow, Math.max(0, 1 - d / 13) * 0.4);
      }
    }
    // Deep shade under the thatch, and rain-splash at the foot.
    const drop = under - h;
    let l = base * (0.55 + 0.45 * Math.min(1, Math.max(0, drop - 3) / 13));
    l *= 0.8 + 0.2 * Math.min(1, h / 14);
    l += glow * 0.42;

    if (h < 7) return lamplit(ashlar(u, h + 0.3, z, l * 0.9, 3.6, seed, sx, sy), glow, false, sx, sy);
    const aged = (ink: number) => lamplit(ink, glow, true, sx, sy);
    if (door) {
      // The lintel oversails both jambs and is the heaviest thing on the wall.
      const du = Math.abs(u - door.at);
      if (h >= door.height && h < door.height + 6 && du < door.half + 7.5) {
        return aged(beam(h - door.height, 6, u, l * 1.25, pixel, sx, sy));
      }
      if (du >= door.half && du < door.half + 5 && h < door.height) {
        return aged(beam(du - door.half, 5, h, l * 1.25, pixel, sx, sy));
      }
    }
    for (const at of windows) {
      const du = u - at;
      // A tall house has a floor over the first, with windows of its own.
      const up = h > 50 && eave >= UPSTAIRS + WINDOW.head + 8 ? h - UPSTAIRS : h;
      if (Math.abs(du) < WINDOW.half + 2.2 && up > WINDOW.sill - 2.4 && up < WINDOW.head + 2.2) {
        return pane(du, up, l, house.lived && (up === h || (at + eave) % 3 !== 1), pixel, sx, sy);
      }
    }
    if (h < 10.5) return aged(beam(h - 7, 3.5, u, l, pixel, sx, sy));
    if (h > eave - 5 && h < eave) return aged(beam(h - eave + 5, 5, u, l, pixel, sx, sy));
    if (h >= eave) {
      // The gable is boarded: weather gets at it, and plaster would not last.
      const board = mod(u, 7);
      if (board < Math.max(0.8, pixel)) return RAMP_K0;
      const tone = (hash(Math.floor(u / 7), seed) % 100) / 900;
      return rung(RAMP_K0, l * (0.42 + tone) + Math.sin(u * 2 + Math.sin(h * 0.2)) * 0.03, sx, sy);
    }
    let i = 0;
    while (i < frame.length && frame[i] < u) i++;
    const left = frame[i - 1] ?? -99;
    const right = frame[i] ?? 9999;
    if (u - left < 2.4) return aged(beam(u - left + 2.4, 4.8, h, l, pixel, sx, sy));
    if (right - u < 2.4) return aged(beam(2.4 - (right - u), 4.8, h, l, pixel, sx, sy));
    const tall = eave > 60;
    if (tall && h > 50 && h < 54) return aged(beam(h - 50, 4, u, l, pixel, sx, sy));
    // A curved brace in each end bay, foot at the corner.
    const end = i === 1 ? u - left : i === frame.length - 1 ? right - u : -1;
    if (end >= 0) {
      const wide = right - left;
      const lift = (eave - 16) * Math.sqrt(clamp(end / wide));
      const off = (h - 10.5 - lift) * 0.66;
      if (Math.abs(off) < 2) return aged(beam(off + 2, 4, u, l, pixel, sx, sy));
    }
    // Plaster: patched, stained, and darker in the angle of every timber.
    const tuck = Math.min(u - left - 2.4, right - u - 2.4, h - 10.5, eave - 5 - h);
    const angle = tuck < 1.6 && pixel < 1.2 ? 0.86 : 1;
    const stain = (noise(hash, u + seed, h, 15) - 0.5) * 0.26 + (noise(hash, u * 1.4, h + seed, 4) - 0.5) * 0.1;
    const tone = rung(RAMP_K0, l * angle * (0.98 + stain), sx, sy);
    return lamplit(lime ? lime[tone - RAMP_K0] : tone, glow, false, sx, sy);
  };
}

/** Rise of the roof for each unit in from the eave. */
function pitchOf(house: House): number {
  return (house.levels * house.rise * 1.35) / (house.d / 2);
}

export function houseFaces(out: FaceDraw[], v: View, house: House, door: Doorway | undefined, open: number): void {
  const x0 = house.x - house.w / 2;
  const x1 = house.x + house.w / 2;
  const y0 = house.y - house.d / 2;
  const y1 = house.y + house.d / 2;
  const pitch = pitchOf(house);
  const front: Front = { at: house.w / 2, half: house.doorW / 2, height: house.doorH };
  const ridge = house.eave + (house.d / 2) * pitch;

  // Runs go so that outward is on the left; `u` is fitted to match.
  // An odd number of lengths, so that the door is all in the middle one and
  // the leaf has only that to be in front of.
  const lengths = Math.max(1, Math.round(house.w / 64 - 0.5) * 2 + 1);
  run(out, v, [x1, y0], [x0, y0], 0, house.eave, flip(houseSkin(house, v, "south", house.w, house.windows.south, front), house.w), house.w / lengths, house.eave);
  run(out, v, [x0, y1], [x1, y1], 0, house.eave, houseSkin(house, v, "north", house.w, [], null), 32, house.eave);
  run(out, v, [x0, y0], [x0, y1], 0, ridge, houseSkin(house, v, "west", house.d, house.windows.west, null), 32, house.eave);
  run(out, v, [x1, y1], [x1, y0], 0, ridge, flip(houseSkin(house, v, "east", house.d, house.windows.east, null), house.d), 32, house.eave);

  // The leaf hangs in the plane of the hole and turns on its west jamb.
  // Shut, it is not there from behind: that is an eye backed into the house.
  if (door && (open > 0 || v.ey < y0)) {
    const hx = house.x - house.doorW / 2;
    const hy = y0 - 0.3;
    const angle = Math.PI / 2 + door.leaves[0].swing * open;
    // Shut, it laps the jambs a little: no chink of what is behind it.
    const lap = open > 0 ? 0 : 0.8;
    const tip: [number, number] = [hx + Math.sin(angle) * (house.doorW + lap), hy + Math.cos(angle) * house.doorW];
    const lamp = house.lived ? 0.16 : 0;
    const leaf = upright(v, [hx - lap, hy], tip, 2, house.doorH, 0, (u, h, z, sx, sy) =>
      planks(u, h - 2, house.doorW, house.doorH - 2, facing(truly(v, "south")) * 1.1 + lamp, z / FOCAL, sx, sy, false), true);
    if (leaf) {
      leaf.z = Math.min(leaf.z, depthOf(v, house.x, y0)) - 0.4;
      out.push(leaf);
    }
    // A worn step, so the door meets the street.
    const step = { half: house.doorW / 2 + 5, out: 8, h: 2 };
    const nose = upright(v, [house.x + step.half, y0 - step.out], [house.x - step.half, y0 - step.out], 0, step.h, 0,
      (u, h, z, sx, sy) => rung(RAMP_K0, 0.22 + h * 0.04, sx, sy));
    const tread = slab(v, house.x - step.half, house.x + step.half, y0 - step.out, y0, step.h, step.h,
      depthOf(v, house.x, y0) - 0.2,
      (x, y, z, sx, sy) => {
        const joint = Math.abs(x - house.x - 4) < Math.max(0.6, z / FOCAL);
        return rung(RAMP_K0, joint ? 0.2 : 0.52 + lamp + (noise(hash, x, y, 4) - 0.5) * 0.2, sx, sy);
      });
    if (tread) out.push(tread);
    if (nose) out.push(nose);
  }

  // The roof: two pitches of thatch oversailing the walls on every side.
  const laid = roofing(house);
  const covering: typeof thatch = laid ? (x, down, l, pixel, sx, sy) => laid[tiles(x, down, l, pixel, sx, sy)] : thatch;
  for (const south of [true, false]) {
    const eaveY = south ? y0 - OVER : y1 + OVER;
    const low = house.eave - OVER * pitch;
    const light = ROOF_LIGHT[truly(v, south ? "south" : "north")] * (lowMoon() ? 0.92 : 1);
    const slope = house.d / 2 + OVER;
    const cover = (x: number, y: number, z: number, sx: number, sy: number, under: boolean) => {
      if (under) {
        // From below there is only the overhang to see.
        return x > x0 && x < x1 && y > y0 && y < y1 ? CLEAR : rung(RAMP_K0, 0.1, sx, sy);
      }
      const down = slope - Math.abs(y - eaveY);
      if (down < 6) {
        // The ridge: a thick roll, pegged down with crossed hazel.
        const cross = Math.abs(mod(x, 12) - 6) - down;
        const spar = Math.abs(cross) < Math.max(0.7, z / FOCAL) || down > 6 - Math.max(0.8, z / FOCAL);
        if (laid) return laid[rung(0, (Math.abs(mod(x, 11) - 5) < 0.7 ? 0.5 : 1.1) * light, sx, sy)];
        return rung(oak(), spar ? 0.2 : light * 1.12, sx, sy);
      }
      return covering(x, down, light, z / FOCAL, sx, sy);
    };
    const tile = (xa: number, xb: number, ya: number, yb: number, z: number) => {
      const at = (y: number) => low + Math.abs(y - eaveY) * pitch;
      const job = slab(v, xa, xb, ya, yb, at(ya), at(yb), z, cover);
      if (job) out.push(job);
    };
    const n = Math.round(house.w / 32);
    for (let i = 0; i < n; i++) {
      const xa = x0 + (house.w * i) / n;
      const xb = x0 + (house.w * (i + 1)) / n;
      tile(xa, xb, eaveY, house.y, depthOf(v, (xa + xb) / 2, eaveY) - 0.5);
    }
    // The verge past each end wall, in short lengths beside the wall's own.
    const m = Math.round(slope / 30);
    for (const west of [true, false]) {
      const xa = west ? x0 - OVER : x1;
      const outer = west ? x0 - OVER : x1 + OVER;
      for (let i = 0; i < m; i++) {
        const ya = eaveY + ((house.y - eaveY) * i) / m;
        const yb = eaveY + ((house.y - eaveY) * (i + 1)) / m;
        const z = depthOf(v, outer, (ya + yb) / 2);
        tile(xa, xa + OVER, ya, yb, z - 0.3);
        // Its cut edge: straw in section, over a barge board.
        const edge: Skin = (u, h, d, sx, sy) => {
          const y = ya + ((yb - ya) * u) / Math.abs(yb - ya);
          const drop = low + Math.abs(y - eaveY) * pitch - h;
          if (drop < 0 || drop > 6) return CLEAR;
          if (drop > 4) return rung(RAMP_K0, 0.16, sx, sy);
          const l = facing(truly(v, west ? "west" : "east")) * (drop < 1.2 ? 1.1 : 0.8);
          return laid ? laid[rung(0, l, sx, sy)] : rung(oak(), l, sx, sy);
        };
        const job = upright(v, [outer, ya], [outer, yb], low - 6, ridge + 1, 0, edge, true);
        if (job) {
          job.z = z - 0.6;
          out.push(job);
        }
      }
    }
    // The eave: the thatch's thickness, cut ragged.
    const lip: Skin = (u, h, z, sx, sy) => {
      const drop = low - h;
      const rag = 4.4 + (hash(Math.floor(u / 1.6), 5) % 100) / 70;
      if (laid) return drop > 3 ? CLEAR : laid[rung(0, light * (drop < 1 ? 1.1 : 0.5), sx, sy)];
      if (drop > rag) return CLEAR;
      return rung(oak(), light * (drop < 1 ? 1.15 : 0.72 - drop * 0.09) + ((hash(Math.floor(u), 11) % 100) / 100 - 0.5) * 0.12, sx, sy);
    };
    const from: [number, number] = south ? [x1 + OVER, eaveY] : [x0 - OVER, eaveY];
    const to: [number, number] = south ? [x0 - OVER, eaveY] : [x1 + OVER, eaveY];
    const lips: FaceDraw[] = [];
    run(lips, v, from, to, low - 6, low, lip);
    for (const job of lips) out.push({ z: job.z - 0.7, paint: job.paint });
  }

  if (house.chimney > house.w) return;
  const cx = house.x + house.chimney;
  const stack: Box = { x: cx, y: house.y + house.d * 0.1, w: 14, d: 16, base: ridge - 14, top: ridge + 20 };
  boxFaces(out, v, stack);
}

/** A skin with its run reversed: the same wall read from its other end. */
export function flip(skin: Skin, length: number): Skin {
  return (u, h, z, sx, sy) => skin(length - u, h, z, sx, sy);
}

// -------------------------------------------------------------------- boxes

export function boxFaces(
  out: FaceDraw[], v: View, box: Box, skinFor?: (side: Side, length: number) => Skin,
  /** How high there is nothing to be seen through it. */
  solid = box.top,
): void {
  const x0 = box.x - box.w / 2;
  const x1 = box.x + box.w / 2;
  const y0 = box.y - box.d / 2;
  const y1 = box.y + box.d / 2;
  const skin = skinFor ?? ((side: Side, length: number) => masonrySkin(box, truly(v, side), length));
  run(out, v, [x1, y0], [x0, y0], box.base, box.top, flip(skin("south", box.w), box.w), 40, solid);
  run(out, v, [x0, y1], [x1, y1], box.base, box.top, skin("north", box.w), 40, solid);
  run(out, v, [x0, y0], [x0, y1], box.base, box.top, skin("west", box.d), 40, solid);
  run(out, v, [x1, y1], [x1, y0], box.base, box.top, flip(skin("east", box.d), box.d), 40, solid);
  // A lid seen from above, or a soffit from below. Leaving the soffit out is
  // what let the sky show between the keep's gate and the arch over it.
  if (solid === box.top && (box.top < v.eh || box.base > v.eh)) {
    const h = box.top < v.eh ? box.top : box.base;
    const job = slab(v, x0, x1, y0, y1, h, h, depthOf(v, box.x, box.y) - (box.base > v.eh ? 0 : 1),
      (x, y, z, sx, sy, under) =>
        under
          ? rung(RAMP_K0, 0.14 + (mod(y, 9) < 1 ? -0.1 : 0), sx, sy)
          : box.detail === "roof"
            ? thatch(x, y - y0, 0.8, z / FOCAL, sx, sy)
            : ashlar(x, y, z, facing("north") * 0.95, 9, 3, sx, sy));
    if (job) out.push(job);
  }
}

/** The hermit's hut and lean-to: split logs, thatch, and a plank door. */
function hutSkin(box: Box): (side: Side, length: number) => Skin {
  return (side, length) => (u, h, z, sx, sy) => {
    const pixel = z / FOCAL;
    const light = facing(side);
    if (box.detail === "timberDoor") {
      return planks(u, h, length, box.top, light * 1.05, pixel, sx, sy, false);
    }
    if (box.detail === "roof") {
      const line = h < box.base + Math.max(0.8, pixel);
      return line ? oak() : thatch(u, box.top * 1.7 - h, light, pixel, sx, sy);
    }
    const shade = light * (0.5 + 0.5 * Math.min(1, (box.top - h) / 12));
    // Beside the door the hut has a frame for it to hang in.
    const du = Math.abs(u - length / 2);
    if (side === "south" && box.w > 50 && ((du >= 8 && du < 12 && h < 28) || (h >= 24 && h < 28 && du < 14))) {
      return h >= 24 ? beam(h - 24, 4, u, shade * 1.3, pixel, sx, sy) : beam(du - 8, 4, h, shade * 1.3, pixel, sx, sy);
    }
    const log = mod(h, 5.5) / 5.5;
    if (log < Math.max(0.14, pixel / 5.5)) return RAMP_K0;
    const grain = Math.sin(h * 3 + Math.sin(u * 0.13) * 1.7) * 0.05;
    return rung(RAMP_K0, shade * (0.4 + 0.32 * Math.sin(log * Math.PI)) + grain, sx, sy);
  };
}

/** The keep's gate: an arch cut through the front of its gatehouse. */
function gateFaces(out: FaceDraw[], v: View, opening: Box, lintel: Box, door: Doorway | undefined, open: number, seal?: readonly [boolean, boolean]): void {
  const half = 28;
  const y = lintel.y - lintel.d / 2;
  const spring = 46;
  const crown = lintel.base;
  const wall = facing("south") * 0.86;
  // The spandrels: what is left of the wall between the piers and the arch.
  const face = upright(v, [opening.x + half, y], [opening.x - half, y], spring, crown, 0, (u, h, z, sx, sy) => {
    const du = Math.abs(u - half);
    const d = Math.hypot(du / half, (h - spring) / (crown - spring - 4));
    if (d < 1) return CLEAR;
    const pixel = z / FOCAL;
    const a = (Math.atan2(h - spring, u - half) / Math.PI) * 11;
    if (d < 1.03 + pixel * 0.02) return rung(RAMP_K0, 0.86, sx, sy);
    if (d < 1.3) {
      if (mod(a, 1) < 0.1) return RAMP_K0;
      return rung(RAMP_K0, wall * 1.2 + ((hash(Math.floor(a), 4) % 100) / 100 - 0.5) * 0.12, sx, sy);
    }
    return ashlar(u, h, z, wall, 9, 6, sx, sy);
  });
  if (face) out.push(face);

  // Behind the leaves, the hall: torchlight on a floor and nothing you can name.
  const hole = upright(v, [opening.x + half, opening.y + 2], [opening.x - half, opening.y + 2], 0, crown, 0, (u, h, z, sx, sy) => {
    const glow = 1 - Math.hypot((u - half) / 24, (h - 12) / 34);
    const b = bayer(sx, sy);
    return b < glow - 0.35 ? Y : b < glow * 0.9 ? DIM0 + Y : b < glow + 0.25 ? DIM0 + R : K;
  });
  if (hole) out.push(hole);
  const hy = opening.y;
  for (const west of [true, false]) {
    const swing = (door?.leaves[west ? 0 : 1].swing ?? 0) * open;
    const angle = (west ? Math.PI / 2 : -Math.PI / 2) + swing;
    const hx = opening.x + (west ? -half : half);
    const leaf = upright(v, [hx, hy], [hx + Math.sin(angle) * half, hy + Math.cos(angle) * half], 0, crown, 0, (u, h, z, sx, sy) => {
      // Half the ley-ward on each leaf: shut, they make one diamond. While the
      // guard on that side stands his half is filled, and it is his colour.
      const ward = (half - u) * 0.8 + Math.abs(h - 38) - 12;
      const thin = Math.max(0.9, (z / FOCAL) * 0.7);
      if (seal?.[west ? 0 : 1]) {
        if (u < half - 0.7 && ward < thin) return ward > -thin * 1.5 ? BM : ward > -7 ? M : BM;
      } else if (u < half - 1 && Math.abs(ward) < thin) return WARD;
      return planks(u, h, half, crown, facing("south") * 0.85, z / FOCAL, sx, sy, true);
    }, true);
    if (leaf) {
      leaf.z -= 0.5;
      out.push(leaf);
    }
  }
}
const WARD = 13; // bright cyan: the ley's own colour

// ------------------------------------------------------------------ collect

export function viewOf(cam: CameraState): View {
  return {
    ...eyeOf(cam),
    ...forward(cam.yaw),
    eh: eyeHeight(cam),
    coverZ: new Float32Array(SCREEN_W).fill(Infinity),
    coverTop: new Int16Array(SCREEN_W),
    coverEnd: new Int16Array(SCREEN_W),
    turn: 0,
  };
}

/** The three houses and the well, as they stand under the low sun. */
export function collectVillage(
  cam: CameraState,
  houses: readonly House[],
  doorways: readonly Doorway[],
  well: Box,
  doors?: ReadonlyMap<string, number>,
): FaceDraw[] {
  const v = viewOf(cam);
  const out: FaceDraw[] = [];
  for (const house of houses) {
    houseFaces(out, v, house, doorways.find((d) => d.id === house.id), doors?.get(house.id) ?? 0);
  }
  boxFaces(out, v, well);
  return out;
}

/** The keep, or the hermitage: boxes, with the keep's gate cut through. */
export function collectBuilding(
  cam: CameraState,
  boxes: readonly Box[],
  gate?: Doorway,
  doors?: ReadonlyMap<string, number>,
  seal?: readonly [boolean, boolean],
): FaceDraw[] {
  const v = viewOf(cam);
  const out: FaceDraw[] = [];
  const opening = boxes.find((b) => b.detail === "opening");
  for (const box of boxes) {
    if (box === opening) continue;
    const hut = box.detail === "timber" || box.detail === "timberDoor" || box.detail === "roof";
    boxFaces(out, v, box, hut ? hutSkin(box) : undefined);
  }
  const lintel = boxes.find((b) => b.detail === "gate" && b.base > 0);
  if (opening && lintel) gateFaces(out, v, opening, lintel, gate, doors?.get(gate?.id ?? "") ?? 0, seal);
  return out;
}
