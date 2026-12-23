// The keep and its stair, for the sixteen-bit look.
//
// interior.ts carves these rooms out of black with one blue ink, which is the
// Spectrum's way with stone and nobody else's. Here they are surfaces, as the
// houses are in parlour.ts: coursed blocks between flat pillars, a ribbed
// ceiling, polished flags. The room's table (HALL) runs its stone from night
// blue through mauve to gold, so the ramp a wall climbs as it nears a flame is
// itself the change from cold to warm, and no tint has to be laid on.

import { noise, bayer } from "@/lib/rpg/dither";
import type { Interior } from "@/lib/rpg/interior";
import type { RoomFire, WallHit } from "@/lib/rpg/parlour";
import { BC, BY, C, K, R, RAMP_G0, RAMP_K0, W, Y, M } from "@/lib/rpg/palette";
import { CAM_HEIGHT, FOCAL, eyeHeight, eyeOf, forward, type CameraState } from "@/lib/rpg/projection";
import { HORIZON, HUD_TOP, SCREEN_W, hash, type Screen } from "@/lib/rpg/screen";
import { mixInk } from "@/lib/rpg/sixteen";

const mod = (v: number, n: number) => ((v % n) + n) % n;

function rung(base: number, level: number, x: number, y: number): number {
  const l = Math.max(0, Math.min(0.9999, level)) * 6;
  const i = Math.floor(l);
  return base + (bayer(x, y) < l - i ? i + 1 : i);
}

const COURSE = 13;
const BLOCK = 27;
/** Flat pillars stand along every wall at this pitch. */
const BAY = 48;
const PILLAR = 5.5;

/** A hanging on a wall: which wall, how far along, and its cloth. */
export interface Hanging {
  wall: "west" | "east" | "north";
  /** The wall's own plane, in world units. */
  plane: number;
  at: number;
  foot: number;
  height: number;
  red: boolean;
}

export function drawHall(
  s: Screen,
  interior: Interior,
  cam: CameraState,
  hits: ReadonlyArray<WallHit | null>,
  fires: readonly RoomFire[],
  hangings: readonly Hanging[],
  open: (x: number, y: number) => boolean,
  wallH: number,
  t: number,
): Float32Array {
  const { fx, fy } = forward(cam.yaw);
  const { ex, ey } = eyeOf(cam);
  const eyeY = eyeHeight(cam);
  const depth = new Float32Array(SCREEN_W).fill(Infinity);
  const flick = fires.map((_, i) => 1 + Math.sin(t * 8 + i * 2.3) * 0.04 + Math.sin(t * 21 + i) * 0.02);
  const vein = interior.leyCellX === undefined ? undefined : (interior.leyCellX + 0.5) * 32;
  const climb = interior.climb;

  const light = (x: number, y: number, z: number): number => {
    let l = 0.24;
    for (let i = 0; i < fires.length; i++) {
      const f = fires[i];
      const dx = x - f.x;
      const dy = y - f.y;
      const dz = z - f.z;
      const reach = f.r * 2.3;
      const d2 = dx * dx + dy * dy + dz * dz;
      if (d2 >= reach * reach) continue;
      const q = 1 - Math.sqrt(d2) / reach;
      l += q * q * 0.82 * flick[i];
    }
    return l;
  };

  // ---- ceiling: heavy ribs across the room, and dark slabs between
  const lid = wallH - eyeY;
  for (let sy = 0; sy < HORIZON; sy++) {
    const far = (lid * FOCAL) / (HORIZON - sy - 0.5);
    if (far > 620) continue;
    const pixel = far / FOCAL;
    for (let sx = 0; sx < SCREEN_W; sx++) {
      const hit = hits[sx];
      if (hit && far > hit.z + 1) continue;
      const k = (sx - 128) / FOCAL;
      const x = ex + (fx + fy * k) * far;
      const y = ey + (fy - fx * k) * far;
      if (!open(x, y)) continue;
      const across = mod(y + 6, BAY);
      const rib = across < 12;
      const l = light(x, y, wallH - 6);
      const edge = Math.min(across, Math.abs(12 - across));
      const seam = mod(x, 24) < Math.max(0.8, pixel);
      s.fb[sy * SCREEN_W + sx] = edge < Math.max(0.8, pixel * 0.8)
        ? RAMP_K0
        : rung(RAMP_K0, rib ? l * 0.95 + 0.04 : seam ? l * 0.35 : l * 0.62, sx, sy);
    }
  }

  // ---- flags, polished: each flame lays a streak of itself toward the eye
  const streaks = fires.flatMap((f) => {
    const dx = f.x - ex;
    const dy = f.y - ey;
    const z = dx * fx + dy * fy;
    if (z < 26) return [];
    return [{
      z,
      x: 128 + ((dx * fy - dy * fx) * FOCAL) / z,
      row: HORIZON + (CAM_HEIGHT * FOCAL) / z,
      w: 2 + 420 / z,
    }];
  });
  for (let sy = HORIZON + 1; sy < HUD_TOP; sy++) {
    const dist = (CAM_HEIGHT * FOCAL) / (sy - HORIZON);
    if (dist > 620) continue;
    const pixel = dist / FOCAL;
    for (let sx = 0; sx < SCREEN_W; sx++) {
      const k = (sx - 128) / FOCAL;
      const x = ex + (fx + fy * k) * dist;
      const y = ey + (fy - fx * k) * dist;
      if (!open(x, y)) continue;
      const at = sy * SCREEN_W + sx;
      let l = light(x, y, climb ? eyeY - CAM_HEIGHT : 0) * 0.92;
      // Dark along the foot of a wall.
      if (!open(x - 6, y) || !open(x + 6, y) || !open(x, y + 6)) l *= 0.76;
      for (const q of streaks) {
        const off = Math.abs(sx - q.x) / q.w;
        if (off < 1 && sy > q.row && dist < q.z) {
          const down = (sy - q.row) / 46;
          if (down < 1) l += (1 - off * off) * (1 - down) * 0.34;
        }
      }
      if (vein !== undefined && !climb) {
        // The ley under the floor: a bright seam, and its light in the stone.
        const d = Math.abs(x - vein);
        const beat = 0.75 + 0.25 * Math.sin(y * 0.09 - t * 2.4);
        if (d < 1.1 + pixel * 0.4) {
          s.fb[at] = BC;
          continue;
        }
        if (d < 3.2 * beat + pixel * 0.4) {
          s.fb[at] = C;
          continue;
        }
        if (d < 7.5 * beat) {
          s.fb[at] = mixInk(C, RAMP_G0 + 1);
          continue;
        }
      }
      if (climb) {
        // The stair: a lit nosing to each tread, and the riser's shade behind.
        const step = mod(y, 14);
        const nose = step < Math.max(1, pixel);
        s.fb[at] = rung(RAMP_K0, nose ? l * 1.5 + 0.12 : l * (0.6 + (step / 14) * 0.45), sx, sy);
        continue;
      }
      const row = Math.floor(y / 32);
      const u = x + (row & 1) * 16;
      const joint = mod(u, 32) < Math.max(0.9, pixel) || mod(y, 32) < Math.max(0.9, pixel);
      const lip = mod(u, 32) < Math.max(0.9, pixel) * 2.2 && pixel < 1.4;
      const tone = ((hash(Math.floor(u / 32) * 5 + 3, row) % 100) / 100 - 0.5) * 0.12;
      const wear = (noise(hash, x, y, 9) - 0.5) * 0.12;
      s.fb[at] = rung(RAMP_G0, joint ? l * 0.42 : l * (1 + tone + wear) + (lip ? 0.08 : 0), sx, sy);
    }
  }

  // ---- walls
  for (let sx = 0; sx < SCREEN_W; sx++) {
    const hit = hits[sx];
    if (!hit) continue;
    depth[sx] = hit.z;
    const across = hit.side === 0;
    const along = across ? hit.hitY : hit.hitX;
    const y0 = Math.max(0, Math.ceil(hit.top));
    const y1 = Math.min(HUD_TOP - 1, Math.floor(hit.bot));
    const pixel = hit.z / FOCAL;
    const line = Math.max(0.9, pixel);
    const x = hit.hitX + (across ? (fx + fy * ((sx - 128) / FOCAL) > 0 ? -1 : 1) : 0);
    const y = hit.hitY + (across ? 0 : fy - fx * ((sx - 128) / FOCAL) > 0 ? -1 : 1);
    // Darker where the wall turns a corner.
    const near = across
      ? Math.min(open(x, y + 9) ? 9 : 4, open(x, y - 9) ? 9 : 4)
      : Math.min(open(x + 9, y) ? 9 : 4, open(x - 9, y) ? 9 : 4);
    const nook = near < 9 ? 0.8 : 1;
    const face = across ? 1 : 0.88;
    const p = mod(along + BAY / 2, BAY) - BAY / 2;
    const cloth = hangings.find((h) => {
      const plane = across ? hit.hitX : hit.hitY;
      return (h.wall === "north") !== across && Math.abs(h.plane - plane) < 3 && Math.abs(along - h.at) < 9;
    });
    for (let sy = y0; sy <= y1; sy++) {
      const at = sy * SCREEN_W + sx;
      const h = eyeY - ((sy - HORIZON) * hit.z) / FOCAL;
      const high = 1 - Math.max(0, h - 40) * 0.0028;
      const l = light(x, y, h) * face * nook * high;
      if (cloth) {
        const v = h - cloth.foot;
        const u = along - cloth.at;
        const tail = 9 - Math.abs(u);
        if (v < cloth.height && v > 8 - tail) {
          s.fb[at] = weave(u, v, cloth, l, sx, sy);
          continue;
        }
        if (v >= cloth.height && v < cloth.height + 2) {
          s.fb[at] = l > 0.4 ? BY : Y;
          continue;
        }
      }
      // Plinth, string course and cornice: the lines that say how big it is.
      if (h < 9) {
        s.fb[at] = rung(RAMP_K0, h > 9 - line * 1.2 ? l * 1.35 : l * 0.82, sx, sy);
        continue;
      }
      if (Math.abs(h - 48) < 2 || h > wallH - 7) {
        const top = h > 48 && h < 50.5 && h > 50 - line * 1.2;
        s.fb[at] = rung(RAMP_K0, l * (top ? 1.4 : 1.12), sx, sy);
        continue;
      }
      if (Math.abs(h - 45.4) < line) {
        s.fb[at] = rung(RAMP_K0, l * 0.4, sx, sy);
        continue;
      }
      if (Math.abs(p) < PILLAR) {
        // Half round, so it catches the light down one side.
        const turn = p / PILLAR;
        const drum = mod(h, 26) < line * 0.8;
        s.fb[at] = rung(RAMP_K0, drum ? l * 0.6 : l * (1.18 - turn * turn * 0.62) + 0.02, sx, sy);
        continue;
      }
      if (Math.abs(p) < PILLAR + 1.6) {
        s.fb[at] = rung(RAMP_K0, l * 0.42, sx, sy);
        continue;
      }
      const row = Math.floor(h / COURSE);
      const shift = along + (row & 1) * BLOCK * 0.5 + (hash(row, 9) % 6);
      const inU = mod(shift, BLOCK);
      const inH = mod(h, COURSE);
      if (pixel < 4 && (inU < line || inH < line)) {
        s.fb[at] = rung(RAMP_K0, l * 0.44, sx, sy);
        continue;
      }
      const tone = ((hash(Math.floor(shift / BLOCK) * 7 + 5, row * 3) % 100) / 100 - 0.5) * 0.2;
      const wear = (noise(hash, along + 40, h * 1.3, 6) - 0.5) * 0.2;
      const lit = inH > COURSE - line * 1.1 && pixel < 2.4 ? 0.09 : 0;
      s.fb[at] = rung(RAMP_K0, l * (0.92 + tone + wear) + lit, sx, sy);
    }
  }
  return depth;
}

/** Heavy cloth with a gold border and the ley's own mark on it. */
function weave(u: number, v: number, c: Hanging, l: number, sx: number, sy: number): number {
  const cy = v - c.height * 0.62;
  if (Math.abs(u) > 7.4) return l > 0.45 ? BY : Y;
  const ring = Math.abs(Math.hypot(u, cy) - 4.2);
  if (ring < 0.9 || (Math.abs(u) < 0.8 && cy < 0 && cy > -13)) return l > 0.4 ? BY : Y;
  const fold = l * 1.25 + Math.sin(u * 1.25 + v * 0.03) * 0.13;
  const ink = c.red ? R : M;
  const dark = mixInk(ink, K);
  const f = Math.max(0, Math.min(0.999, fold)) * 3;
  const i = Math.floor(f);
  const tones = [mixInk(dark, K), dark, ink, mixInk(ink, W)];
  return bayer(sx, sy) < (f - i - 0.5) / 0.3 + 0.5 ? tones[i + 1] : tones[i];
}
