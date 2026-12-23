// The stones you can walk between: posts with a lintel over them, as solid as
// the buildings are.
//
// A billboard of an arch always turns its face to you, so there is no side to
// go in by. Here every post is a rough pillar standing where its shadow and
// its collider say it does. Each column of the screen is traced to it, so the
// way through opens and closes as you walk round, and the lintel goes by
// overhead.

import { bayer, noise } from "@/lib/rpg/dither";
import { sixteenBit } from "@/lib/rpg/look";
import { BW, DIM0, K, RAMP_F0, W } from "@/lib/rpg/palette";
import { FOCAL, eyeHeight, eyeOf, forward, type CameraState } from "@/lib/rpg/projection";
import { HORIZON, HUD_TOP, SCREEN_W, hash, type Screen } from "@/lib/rpg/screen";
import { LIGHT_AZIMUTH } from "@/lib/rpg/shadow";
import { STONE0, STONE_N } from "@/lib/rpg/sixteen";
import type { FaceDraw } from "@/lib/rpg/structures";
import { ARCHES, archPosts, type Arch } from "@/lib/rpg/world";

const NEAR = 7;
const FAR = 1500;
const SUN_X = Math.sin(LIGHT_AZIMUTH);
const SUN_Y = Math.cos(LIGHT_AZIMUTH);

/** Shadow to sunlit edge. The Spectrum has no grey ladder, only its whites. */
const SPECTRUM = [K, DIM0 + W, DIM0 + W, W, W, BW, BW] as const;

/** A tone of stone, 0 to 1, with a short seam between one and the next. */
function stone(level: number, sx: number, sy: number): number {
  const l = Math.max(0, Math.min(0.9999, level)) * (STONE_N - 1);
  const i = Math.floor(l);
  const step = bayer(sx, sy) < (l - i - 0.5) / 0.7 + 0.5 ? i + 1 : i;
  return sixteenBit() ? STONE0 + step : SPECTRUM[step];
}

/**
 * How light a place on a stone is. (nx, ny) is the way it faces; `u` and `h`
 * are where on the surface it is, for the weathering, and `pixel` how many
 * units one pixel covers, so that far stones carry no detail they cannot hold.
 */
function weathered(nx: number, ny: number, u: number, h: number, seed: number, pixel: number, sx: number, sy: number): number {
  const sun = nx * SUN_X + ny * SUN_Y;
  let light = 0.36 + sun * 0.3 + (sun > 0 ? sun * 0.12 : 0);
  light += (noise(hash, u + seed * 31, h * 0.8, 17) - 0.5) * 0.24;
  if (pixel < 1.6) light += (noise(hash, u * 1.3 + seed * 7, h, 5) - 0.5) * 0.16;
  // Long cracks from top to bottom, each with a lit lip.
  const crack = noise(hash, u + seed * 13, h * 0.28, 11) - 0.5;
  if (pixel < 1.1 && Math.abs(crack) < 0.018) return stone(light - 0.3, sx, sy);
  if (pixel < 0.8 && crack > 0.018 && crack < 0.04) light += 0.1;
  // Damp at the foot, and moss where it stays damp.
  light *= 0.76 + 0.24 * Math.min(1, h / 14);
  if (pixel < 1.8 && h < 15 && noise(hash, u + seed, h * 1.4, 6) > 0.36 + h * 0.04) {
    return RAMP_F0 + (light > 0.42 ? 4 : light > 0.28 ? 3 : 2);
  }
  return stone(light, sx, sy);
}

interface View {
  ex: number;
  ey: number;
  eh: number;
  fx: number;
  fy: number;
}

/** What each arch has painted this frame, so its lintel goes behind its own posts. */
const drawnZ = new Float32Array(SCREEN_W * HUD_TOP);
const drawnBy = new Int32Array(SCREEN_W * HUD_TOP);
let serial = 0;

const hidden = (s: Screen, at: number, z: number) => s.groundZ !== null && s.groundZ[at] < z - s.groundSlack;

/** One pillar: an oval in plan, narrowing upward, its sides worn uneven. */
function pillar(v: View, arch: Arch, x: number, y: number, seed: number, top: number, me: number): FaceDraw | null {
  const ax = Math.cos(arch.turn);
  const ay = -Math.sin(arch.turn);
  const ru = arch.girth;
  const rv = arch.girth * 0.8;
  const dx = v.ex - x;
  const dy = v.ey - y;
  const depth = -(dx * v.fx + dy * v.fy);
  if (depth < NEAR - ru || depth > FAR) return null;
  // The eye, and later each ray, in the stone's own plan, where it is round.
  const ou = (dx * ax + dy * ay) / ru;
  const ov = (dx * ay - dy * ax) / rv;
  return {
    z: depth,
    paint: (s) => {
      const reach = depth > ru * 1.5 ? (ru * 1.3 * FOCAL) / (depth - ru) + 2 : SCREEN_W;
      const mid = 128 - ((dx * v.fy - dy * v.fx) * FOCAL) / Math.max(1, depth);
      const x0 = Math.max(0, Math.floor(mid - reach));
      const x1 = Math.min(SCREEN_W - 1, Math.ceil(mid + reach));
      for (let sx = x0; sx <= x1; sx++) {
        const k = (sx - 128) / FOCAL;
        const rx = v.fx + v.fy * k;
        const ry = v.fy - v.fx * k;
        const du = (rx * ax + ry * ay) / ru;
        const dv = (rx * ay - ry * ax) / rv;
        const a = du * du + dv * dv;
        const b = ou * du + ov * dv;
        const c = ou * ou + ov * ov;
        let z = depth;
        const sy0 = Math.max(0, Math.floor(HORIZON + ((v.eh - top) * FOCAL) / Math.max(NEAR, depth - ru)) - 2);
        const sy1 = Math.min(HUD_TOP - 1, Math.ceil(HORIZON + (v.eh * FOCAL) / Math.max(NEAR, depth - ru * 1.3)));
        for (let sy = sy0; sy <= sy1; sy++) {
          let hit = false;
          let h = 0;
          // Twice: how thick it is depends on the height, and the height on how far off it is.
          for (let pass = 0; pass < 2; pass++) {
            h = v.eh - ((sy - HORIZON) * z) / FOCAL;
            const up = Math.max(0, Math.min(1, h / top));
            const thick = 1.1 - up * 0.26 + (noise(hash, h + seed * 57, seed, 19) - 0.5) * 0.24;
            const disc = b * b - a * (c - thick * thick);
            hit = disc > 0;
            if (!hit) break;
            z = (-b - Math.sqrt(disc)) / a;
          }
          if (!hit) {
            z = depth;
            continue;
          }
          if (z < NEAR || h < 0 || h > top) continue;
          const at = sy * SCREEN_W + sx;
          if (hidden(s, at, z)) continue;
          const nu = ou + du * z;
          const nv = ov + dv * z;
          const len = Math.hypot(nu, nv) || 1;
          // Dressed square, once: the light turns the corner quicker than on a drum.
          const qu = Math.sign(nu) * Math.abs(nu / len) ** 1.7;
          const qv = Math.sign(nv) * Math.abs(nv / len) ** 1.7;
          const q = Math.hypot(qu, qv) || 1;
          const turn = Math.atan2(nv, nu) * ru;
          s.fb[at] = weathered((qu * ax + qv * ay) / q, (qu * ay - qv * ax) / q, turn, h, seed, z / FOCAL, sx, sy);
          drawnZ[at] = z;
          drawnBy[at] = me;
        }
      }
    },
  };
}

/** The stone laid across. From beneath you see its under side go over. */
function lintel(v: View, arch: Arch, base: number, nearest: number, me: number): FaceDraw | null {
  const ax = Math.cos(arch.turn);
  const ay = -Math.sin(arch.turn);
  const L = arch.half + arch.girth * 1.35;
  const D = arch.girth * 0.92;
  const dx = v.ex - arch.x;
  const dy = v.ey - arch.y;
  const depth = -(dx * v.fx + dy * v.fy);
  if (depth < -L || depth > FAR) return null;
  const ou = dx * ax + dy * ay;
  const ov = dx * ay - dy * ax;
  const seed = Math.round(arch.x + arch.y * 3) & 63;
  return {
    z: nearest - 0.1,
    paint: (s) => {
      for (let sx = 0; sx < SCREEN_W; sx++) {
        const k = (sx - 128) / FOCAL;
        const rx = v.fx + v.fy * k;
        const ry = v.fy - v.fx * k;
        const du = rx * ax + ry * ay;
        const dv = rx * ay - ry * ax;
        const u0 = (-Math.sign(du) * L - ou) / du;
        const u1 = (Math.sign(du) * L - ou) / du;
        const v0 = (-Math.sign(dv) * D - ov) / dv;
        const v1 = (Math.sign(dv) * D - ov) / dv;
        const into = Math.max(u0, v0);
        const out = Math.min(u1, v1);
        if (!(out > into) || out < NEAR) continue;
        const end = u0 > v0;
        const z = Math.max(into, NEAR);
        const u = ou + du * z;
        // Sagging and chipped, thinner toward its ends.
        const worn = (noise(hash, u + seed * 9, seed, 14) - 0.5) * arch.height * 0.05;
        const low = base + worn * 0.5;
        const high = arch.height + worn - Math.abs(u / L) ** 5 * arch.height * 0.035;
        const sy0 = Math.max(0, Math.floor(HORIZON + ((v.eh - high) * FOCAL) / z));
        const sy1 = Math.min(HUD_TOP - 1, Math.ceil(HORIZON + ((v.eh - low) * FOCAL) / out) + 1);
        for (let sy = sy0; sy <= sy1; sy++) {
          const at = sy * SCREEN_W + sx;
          const h = v.eh - ((sy - HORIZON) * z) / FOCAL;
          let depthHere = z;
          let ink: number;
          if (h > high) continue;
          if (h >= low) {
            if (into < NEAR) continue;
            const side = end ? -Math.sign(du) : -Math.sign(dv);
            const nx = end ? side * ax : side * ay;
            const ny = end ? side * ay : -side * ax;
            // Its upper edge catches the sky, whichever way it faces.
            const pixel = z / FOCAL;
            ink = high - h < Math.max(1.2, pixel)
              ? stone(0.86, sx, sy)
              : weathered(nx, ny, end ? ov + dv * z : u, h + 40, seed + 5, pixel, sx, sy);
          } else {
            if (sy >= HORIZON) continue;
            const under = ((v.eh - low) * FOCAL) / (sy - HORIZON);
            if (under < z || under > out || under < NEAR) continue;
            depthHere = under;
            ink = stone(0.12 + (noise(hash, ou + du * under, ov + dv * under, 9) - 0.5) * 0.16, sx, sy);
          }
          if (hidden(s, at, depthHere) || (drawnBy[at] === me && drawnZ[at] < depthHere)) continue;
          s.fb[at] = ink;
        }
      }
    },
  };
}

/** Every arch near enough to see. `terrain` is the ground's own height, where it has one. */
export function collectArches(cam: CameraState, terrain: ((x: number, y: number) => number) | null): FaceDraw[] {
  const eye = eyeOf(cam);
  const ahead = forward(cam.yaw);
  const eh = eyeHeight(cam) + (terrain ? terrain(cam.x, cam.y) : 0);
  const out: FaceDraw[] = [];
  for (const arch of ARCHES) {
    if (Math.hypot(arch.x - cam.x, arch.y - cam.y) > FAR) continue;
    const v: View = { ...eye, ...ahead, eh: eh - (terrain ? terrain(arch.x, arch.y) : 0) };
    const me = ++serial;
    const base = arch.height * (1 - arch.slab);
    let nearest = Infinity;
    archPosts(arch).forEach((p, i) => {
      const depth = (p.x - v.ex) * v.fx + (p.y - v.ey) * v.fy;
      nearest = Math.min(nearest, depth);
      const job = pillar(v, arch, p.x, p.y, (Math.round(p.x * 3 + p.y) & 63) + i, base + 1.5, me);
      if (job) out.push(job);
    });
    const over = lintel(v, arch, base, nearest, me);
    if (over) out.push(over);
  }
  return out;
}
