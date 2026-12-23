// Bones too big to be pictures of bones: you walk in between them.
//
// Like the stones in stones.ts these are where their shadows and their footing
// say they are. Each is a bent horn, thick at the foot and going to a point,
// followed along its length and painted as the round thing it is.

import { bayer } from "@/lib/rpg/dither";
import { STANDING_BONES, alongRib } from "@/lib/rpg/desert";
import { sixteenBit } from "@/lib/rpg/look";
import { B, BM, BW, DIM0, K, M, RAMP_K0, W } from "@/lib/rpg/palette";
import { FOCAL, eyeHeight, eyeOf, forward, type CameraState } from "@/lib/rpg/projection";
import { HORIZON, HUD_TOP, SCREEN_W, type Screen } from "@/lib/rpg/screen";
import { LIGHT_AZIMUTH } from "@/lib/rpg/shadow";
import { between } from "@/lib/rpg/sixteen";
import type { FaceDraw } from "@/lib/rpg/structures";

const NEAR = 8;
const FAR = 1100;
const JOINTS = 15;
const SUN_X = Math.sin(LIGHT_AZIMUTH);
const SUN_Y = Math.cos(LIGHT_AZIMUTH);
/** Black glass, from its shadow to where the light runs along it. */
const GLASS = [K, K, B, M, BM, BW] as const;
const BONE = [K, DIM0 + W, W, W, BW, BW] as const;

function tone(dark: boolean, light: number, sx: number, sy: number): number {
  const l = Math.max(0, Math.min(0.9999, light));
  if (!dark && sixteenBit()) {
    const at = 1 + l * 5;
    const i = Math.floor(at);
    return RAMP_K0 + Math.min(6, i + (bayer(sx, sy) < at - i ? 1 : 0));
  }
  const run = dark ? GLASS : BONE;
  const at = l * (run.length - 1);
  const i = Math.floor(at);
  if (sixteenBit()) return between(run[i], run[i + 1], at - i);
  return bayer(sx, sy) < at - i ? run[i + 1] : run[i];
}

interface Joint { x: number; y: number; z: number; r: number }

export function collectBones(cam: CameraState, heightAt: ((x: number, y: number) => number) | null): FaceDraw[] {
  const { fx, fy } = forward(cam.yaw);
  const { ex, ey } = eyeOf(cam);
  const eye = eyeHeight(cam) + (heightAt ? heightAt(cam.x, cam.y) : 0);
  const across = SUN_X * fy - SUN_Y * fx;
  const toward = -(SUN_X * fx + SUN_Y * fy);
  const out: FaceDraw[] = [];
  for (const rib of STANDING_BONES) {
    const depth = (rib.x - ex) * fx + (rib.y - ey) * fy;
    if (depth < -rib.over || depth > FAR) continue;
    if (Math.abs((rib.x - ex) * fy - (rib.y - ey) * fx) > depth * 1.3 + 90) continue;
    const foot = eye - (heightAt ? heightAt(rib.x, rib.y) : 0);
    const joints: Joint[] = [];
    let far = 0;
    for (let i = 0; i <= JOINTS; i++) {
      const { lean, up, thick } = alongRib(rib, i / JOINTS);
      const dx = rib.x + rib.inX * lean - ex;
      const dy = rib.y + rib.inY * lean - ey;
      const z = dx * fx + dy * fy;
      far = Math.max(far, z);
      if (z < NEAR) continue;
      // Its foot goes on down into the sand.
      const h = i === 0 ? -3 : up;
      joints.push({ x: 128 + ((dx * fy - dy * fx) * FOCAL) / z, y: HORIZON + ((foot - h) * FOCAL) / z, z, r: Math.max(0.55, (thick * FOCAL) / z) });
    }
    if (joints.length > 1) out.push({ z: depth, paint: (s) => bend(s, joints, !!rib.dark, across, toward) });
  }
  return out;
}

/** How near the middle of the one being painted each pixel has come so far, and which one that was. */
const nearest = new Float32Array(SCREEN_W * HUD_TOP);
const whose = new Int32Array(SCREEN_W * HUD_TOP);
let serial = 0;

/**
 * One of them, joint by joint. Every pixel goes to whichever joint has it
 * nearest its own middle, so that there is one long smooth thing and no seams.
 */
function bend(s: Screen, joints: readonly Joint[], dark: boolean, across: number, toward: number): void {
  const me = ++serial;
  for (let i = 1; i < joints.length; i++) {
    const a = joints[i - 1];
    const b = joints[i];
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const len2 = dx * dx + dy * dy || 1;
    const len = Math.sqrt(len2);
    const r = Math.max(a.r, b.r);
    const x0 = Math.max(0, Math.floor(Math.min(a.x, b.x) - r));
    const x1 = Math.min(SCREEN_W - 1, Math.ceil(Math.max(a.x, b.x) + r));
    const y0 = Math.max(0, Math.floor(Math.min(a.y, b.y) - r));
    const y1 = Math.min(HUD_TOP - 1, Math.ceil(Math.max(a.y, b.y) + r));
    for (let y = y0; y <= y1; y++) {
      for (let x = x0; x <= x1; x++) {
        const px = x + 0.5 - a.x;
        const py = y + 0.5 - a.y;
        const u = Math.max(0, Math.min(1, (px * dx + py * dy) / len2));
        const ox = px - dx * u;
        const oy = py - dy * u;
        const rad = a.r + (b.r - a.r) * u;
        const d2 = (ox * ox + oy * oy) / (rad * rad);
        if (d2 > 1) continue;
        const at = y * SCREEN_W + x;
        if (whose[at] === me && nearest[at] <= d2) continue;
        if (s.groundZ !== null && s.groundZ[at] < a.z + (b.z - a.z) * u - s.groundSlack) continue;
        whose[at] = me;
        nearest[at] = d2;
        // Across it, by the way it runs: which side of it the light is on.
        const side = (ox * -dy + oy * dx) / (len * rad);
        const nx = (side * -dy) / len;
        const ny = -(side * dx) / len;
        const nz = Math.sqrt(Math.max(0, 1 - side * side));
        const groove = rad > 2.4 ? Math.sin(side * 8 + 1) * 0.05 : 0;
        const lit = nx * across * 0.85 + nz * toward * 0.55 + ny * 0.4;
        const light = dark ? 0.16 + Math.max(0, lit) ** 2 * 1.15 : 0.5 + lit * 0.52 + groove;
        s.fb[at] = tone(dark, light, x, y);
      }
    }
  }
}
