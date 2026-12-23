// Solids that are not boxes, for facade.ts's kind of drawing: arches, round
// towers, cones, and the teeth along the top of a wall.
//
// A round thing is drawn on the upright plane through the middle of it that
// faces the eye, and works out from where on that plane a pixel is what part
// of the round it would really be. Nothing round is ever turned (facade.ts's
// `turnView`), so the light may be taken straight from where it is.

import { bayer } from "@/lib/rpg/dither";
import { CLEAR, ashlar, boxFaces, depthOf, facing, masonrySkin, mod, rung, run, slab, upright, type Skin, type View } from "@/lib/rpg/facade";
import { lowMoon } from "@/lib/rpg/look";
import { K, RAMP_K0 } from "@/lib/rpg/palette";
import type { Box, FaceDraw } from "@/lib/rpg/structures";

/** Which way the light is, along the ground: the north-west. */
const LIGHT = { x: -0.66, y: 0.75 };

/** What a round surface shows: how far round it, how high, how lit, and how near its rim. */
export type RoundSkin = (u: number, h: number, light: number, z: number, sx: number, sy: number, rim: number) => number;

/** How much light falls on a round thing `s` of the way across it, -1 to 1. */
function lightAcross(v: View): (s: number) => number {
  const across = v.fy * LIGHT.x - v.fx * LIGHT.y;
  const toward = -(v.fx * LIGHT.x + v.fy * LIGHT.y);
  const moon = lowMoon() ? 0.92 : 1;
  return (s) => {
    const n = s * across + Math.sqrt(Math.max(0, 1 - s * s)) * toward;
    return (0.46 + Math.max(-0.12, n * 0.42)) * moon;
  };
}

/** A round tower, post or basin. `lid` paints its top, if that can be seen. */
export function drum(
  out: FaceDraw[], v: View, x: number, y: number, r: number, base: number, top: number, skin: RoundSkin,
  { solid = false, over = 0 }: { solid?: boolean; over?: number } = {},
): void {
  const z0 = depthOf(v, x, y);
  if (z0 < 8) return;
  const lit = lightAcross(v);
  const near = Math.max(0.2, (z0 - r) / z0);
  // Rows it can reach on that plane, its near rim being nearer than the plane.
  const hi = v.eh + (top - v.eh) * (top > v.eh ? 1 / near : 1);
  const lo = v.eh + (base - v.eh) * (base < v.eh ? 1 / near : 1);
  const face: Skin = (u, h, z, sx, sy) => {
    const s = (u - r) / r;
    const c = Math.sqrt(Math.max(0, 1 - s * s)) * r;
    const real = v.eh + (h - v.eh) * ((z - c) / z);
    if (real < base || real > top) return CLEAR;
    return skin(Math.asin(Math.max(-1, Math.min(1, s))) * r, real, lit(s), z - c, sx, sy, 1 - Math.abs(s));
  };
  const a: [number, number] = [x - v.fy * r, y + v.fx * r];
  const b: [number, number] = [x + v.fy * r, y - v.fx * r];
  const job = upright(v, a, b, lo, hi, 0, face, true, solid ? top : -1);
  if (!job) return;
  job.z = z0 - r * 0.8 - over;
  out.push(job);
}

/** A pointed hat. `lean` pushes a height of it (0 to 1) sideways, in the world. */
export function cone(
  out: FaceDraw[], v: View, x: number, y: number, r: number, base: number, top: number, skin: RoundSkin,
  { lean, over = 0 }: { lean?: (t: number) => readonly [number, number]; over?: number } = {},
): void {
  const z0 = depthOf(v, x, y);
  if (z0 < 8) return;
  const lit = lightAcross(v);
  const wide = lean ? r * 3 : r;
  const face: Skin = (u, h, z, sx, sy) => {
    let dx = u - wide;
    const t = Math.max(0, (h - base) / (top - base));
    if (lean) {
      const [lx, ly] = lean(Math.min(1, t));
      dx -= lx * v.fy - ly * v.fx;
    }
    if (Math.abs(dx) > r) return CLEAR;
    const c = Math.sqrt(1 - (dx / r) ** 2) * r;
    if (base > v.eh) {
      // From below: the far rim of it, then its underside, then its near rim.
      const far = v.eh + ((base - v.eh) * z) / (z + c);
      if (h < far) return CLEAR;
      if (h < v.eh + ((base - v.eh) * z) / Math.max(1, z - c)) return rung(RAMP_K0, 0.12, sx, sy);
    } else if (h < base) return CLEAR;
    const here = r * (1 - t);
    if (Math.abs(dx) > here) return CLEAR;
    const s = dx / Math.max(0.01, here);
    return skin(Math.asin(s) * here, h, lit(s), z, sx, sy, 1 - Math.abs(s));
  };
  const low = base > v.eh ? v.eh + ((base - v.eh) * z0) / (z0 + r) : base;
  const job = upright(v, [x - v.fy * wide, y + v.fx * wide], [x + v.fy * wide, y - v.fx * wide], low, top, 0, face, true);
  if (!job) return;
  job.z = z0 - r - over;
  out.push(job);
}

/** Cut and coursed stone round a drum. */
export function coursed(course: number, seed: number, dim = 1): RoundSkin {
  return (u, h, light, z, sx, sy) => ashlar(u + 200, h, z, light * dim * (0.72 + 0.28 * Math.min(1, h / 14)), course, seed, sx, sy);
}

const TOOTH = 17;
/** A length of wall with teeth along the top of it, cut through to the sky. */
export function rampart(out: FaceDraw[], v: View, box: Box, rise = 9, paint?: (ink: number) => number): void {
  const faces: FaceDraw[] = [];
  boxFaces(faces, v, { ...box, top: box.top + rise }, (side, length) => {
    const wall = masonrySkin(box, side, length);
    const n = Math.max(1, Math.round(length / TOOTH));
    const pitch = length / n;
    const light = facing(side);
    return (u, h, z, sx, sy) => {
      if (h > box.top) {
        const t = mod(u + pitch * 0.25, pitch) / pitch;
        if (t > 0.58) return CLEAR;
        const edge = Math.max(1, z / 110);
        const ink = h > box.top + rise - edge ? rung(RAMP_K0, light + 0.3, sx, sy) : ashlar(u, h, z, light * 0.9, 9, 4, sx, sy);
        return paint ? paint(ink) : ink;
      }
      const ink = wall(u, h, z, sx, sy);
      return paint ? paint(ink) : ink;
    };
  }, box.top);
  out.push(...faces);
}

/** An arch through a wall, its passage running west to east in the view it is given. */
export interface Arch {
  x: number;
  y: number;
  half: number;
  deep: number;
  spring: number;
  crown: number;
  top: number;
  /** How pointed it comes: 1 is round. */
  point?: number;
}
export function arch(
  out: FaceDraw[], v: View, a: Arch, wall: (side: "west" | "east") => Skin,
  { ring = 0.86, soffit = 0.16, tint, both = true }: { ring?: number; soffit?: number; tint?: (ink: number) => number; both?: boolean } = {},
): void {
  const { half, spring, crown, point = 1 } = a;
  const x0 = a.x - a.deep / 2;
  const x1 = a.x + a.deep / 2;
  const put = (ink: number) => (tint && ink >= 0 ? tint(ink) : ink);
  // How far a place over the opening is from the middle of it; 1 is the edge.
  const from = (du: number, h: number) => Math.hypot((Math.abs(du) / half) ** point, (h - spring) / (crown - spring));
  for (const side of both ? (["west", "east"] as const) : (["west"] as const)) {
    const stone = wall(side);
    const skin: Skin = (u, h, z, sx, sy) => {
      const du = u - half;
      const d = h > spring ? from(du, h) : 0;
      if (d < 1) return CLEAR;
      const pixel = z / 110;
      if (d < 1.04 + pixel * 0.02) return put(rung(RAMP_K0, ring, sx, sy));
      if (d < 1.34) {
        const k = (Math.atan2(h - spring, du) / Math.PI) * 11;
        return put(mod(k, 1) < 0.09 ? RAMP_K0 : rung(RAMP_K0, ring * (0.62 + 0.09 * (Math.floor(k) % 3)), sx, sy));
      }
      return stone(u, h, z, sx, sy);
    };
    const [p, q]: [[number, number], [number, number]] =
      side === "west" ? [[x0, a.y - half], [x0, a.y + half]] : [[x1, a.y + half], [x1, a.y - half]];
    const job = upright(v, p, q, spring, a.top, 0, skin);
    if (job) out.push(job);
  }
  // Up inside it: the curve in short straight lengths.
  const n = 10;
  const at = (i: number): [number, number] => {
    const t = (i / n) * Math.PI;
    const s = Math.sin(t);
    const c = Math.cos(t);
    return [a.y - Math.sign(c) * half * Math.abs(c) ** (1 / point), spring + (crown - spring) * s];
  };
  for (let i = 0; i < n; i++) {
    const [ya, ha] = at(i);
    const [yb, hb] = at(i + 1);
    if (Math.abs(yb - ya) < 0.01) continue;
    const job = slab(v, x0, x1, ya, yb, ha, hb, depthOf(v, a.x, (ya + yb) / 2),
      (x, y, z, sx, sy, under) => {
        if (!under) return CLEAR;
        return put(rung(RAMP_K0, soffit * (mod(x + (i & 1) * 5, 10) < 1 ? 0.3 : 1) + (i === 0 || i === n - 1 ? 0.08 : 0), sx, sy));
      });
    if (job) out.push(job);
  }
}

/** Something seen only as a glow in the dark: 0 is black and 1 is the heart of it. */
export function ember(level: number, inks: readonly number[], sx: number, sy: number): number {
  const l = Math.max(0, Math.min(0.9999, level)) * inks.length;
  const i = Math.floor(l);
  return bayer(sx, sy) < l - i ? inks[Math.min(inks.length - 1, i + 1)] ?? K : inks[i] ?? K;
}
export { run };
