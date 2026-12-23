// Rooms people live in: the inn and the cottages, under the low sun.
//
// The keep's renderer carves stone out of ink, and studwork drawn that way
// came out as static on black with no lid on it. A house is surfaces: board
// floor, panelled skirting, plaster between posts, joists overhead. So every
// pixel here asks what it is made of and how much light reaches it, and walks
// that material's own ramp. Wood climbs the soil row, plaster and stone the
// masonry row; the room's table (roomPalette) says what those rows are, so a
// house with a fire in it is amber and one without is the hour outside.

import { bayer, noise } from "@/lib/rpg/dither";
import type { Interior } from "@/lib/rpg/interior";
import { lowMoon, sixteenBit } from "@/lib/rpg/look";
import {
  BY, DIM0, K, R, RAMP_G0, RAMP_K0, RAMP_S0, W, Y,
  ROOM_COLD, ROOM_COLD_NIGHT, ROOM_WARM, ROOM_WARM_NIGHT, B, BR, G, M,
  type PaletteTable,
} from "@/lib/rpg/palette";
import { CAM_HEIGHT, FOCAL, eyeHeight, eyeOf, forward, type CameraState } from "@/lib/rpg/projection";
import { HORIZON, HUD_TOP, SCREEN_W, hash, type Screen } from "@/lib/rpg/screen";

export interface WallHit {
  side: number;
  z: number;
  top: number;
  bot: number;
  hitX: number;
  hitY: number;
}
export interface RoomFire { x: number; y: number; z: number; r: number }

/** What is fixed to a room's walls and laid on its floor. World units. */
export interface Fittings {
  /** Windows, by wall and by how far along it. */
  windows?: ReadonlyArray<{ wall: "west" | "east" | "south"; at: number }>;
  /** The way out, through the middle of the south wall: the street door. */
  door?: { half: number; height: number };
  /** Shelves of crockery. */
  shelves?: ReadonlyArray<{ wall: "west" | "east" | "north"; at: number; half: number }>;
  /** A fireplace built into the north wall, centred on this x. */
  hearthX?: number;
  rug?: { x: number; y: number; halfX: number; halfY: number };
}

/** A fire's back wall, cold to hot. */
const EMBERS = [K, DIM0 + R, DIM0 + Y, Y, BY];

const RUNGS = 7;
/** A rung of a seven-step ramp, with a short dither between rungs. */
function rung(base: number, level: number, x: number, y: number): number {
  const l = Math.max(0, Math.min(0.9999, level)) * (RUNGS - 1);
  const i = Math.floor(l);
  return base + (bayer(x, y) < (l - i - 0.5) / 0.55 + 0.5 ? i + 1 : i);
}

const mod = (v: number, n: number) => ((v % n) + n) % n;

export function roomPalette(interior: Interior): PaletteTable {
  const warm = interior.props.some((p) => p.light);
  return lowMoon() ? (warm ? ROOM_WARM_NIGHT : ROOM_COLD_NIGHT) : warm ? ROOM_WARM : ROOM_COLD;
}

const WINDOW = { half: 9, sill: 20, head: 36 };
const JOIST = 32;
const JOIST_W = 6;
const JOIST_DROP = 6;

/** The view through a window: the real bearing and height, so it slides. */
function view(sx: number, sy: number, yaw: number, night: boolean): number {
  const az = Math.floor((yaw + Math.atan((sx - 128) / FOCAL)) * 110);
  const hill = HORIZON - 3 - Math.round(3 * Math.sin(az * 0.045) + 2 * Math.sin(az * 0.11 + 2));
  if (sy >= HORIZON) {
    // The street, with the last light lying along it in bars.
    const bar = Math.sin((sy - HORIZON) * 1.7 + Math.sin(az * 0.07) * 1.5) * 0.2;
    return bayer(sx, sy) < (night ? 0.3 : 0.45) + bar ? DIM0 + (night ? B : R) : K;
  }
  if (sy >= hill) return K;
  if (night && hash(az, sy * 3) < 16) return W;
  return rung(RAMP_S0, (sy / HORIZON) * 1.12 - 0.05, sx, sy);
}

export function drawParlour(
  s: Screen,
  interior: Interior,
  cam: CameraState,
  hits: ReadonlyArray<WallHit | null>,
  fires: readonly RoomFire[],
  open: (x: number, y: number) => boolean,
  wallH: number,
  t: number,
): Float32Array {
  const fit = interior.fittings ?? {};
  const night = lowMoon();
  const { fx, fy } = forward(cam.yaw);
  const { ex, ey } = eyeOf(cam);
  const eyeY = eyeHeight(cam);
  const warm = fires.length > 0;
  const depth = new Float32Array(SCREEN_W).fill(Infinity);
  const flick = fires.map((_, i) => 1 + Math.sin(t * 9 + i * 2.1) * 0.03 + Math.sin(t * 23 + i) * 0.02);
  const midX = 80;

  /** Light reaching a point, before what it lands on has a say. */
  const light = (x: number, y: number, z: number): number => {
    let l = warm ? 0.3 : night ? 0.36 : 0.47;
    for (let i = 0; i < fires.length; i++) {
      const f = fires[i];
      const dx = x - f.x;
      const dy = y - f.y;
      const dz = z - f.z;
      const reach = f.r * 1.9;
      const d2 = dx * dx + dy * dy + dz * dz;
      if (d2 >= reach * reach) continue;
      const q = 1 - Math.sqrt(d2) / reach;
      l += q * q * 0.8 * flick[i];
    }
    // The doorway, always standing open on the last of the day.
    const dd = Math.hypot(x - midX, y - 30, (z - 14) * 0.8);
    if (dd < 76) l += (1 - dd / 76) ** 2 * (night ? 0.22 : 0.4);
    return l;
  };

  /** Through the door: the sky, and flags running away from the step. */
  const street = (sx: number, sy: number): number => {
    if (sy <= HORIZON) return view(sx, sy, cam.yaw, night);
    const k = (sx - 128) / FOCAL;
    const far = (eyeY * FOCAL) / (sy - HORIZON);
    const gx = ex + (fx + fy * k) * far;
    const gy = ey + (fy - fx * k) * far;
    const b = bayer(sx, sy);
    if (Math.abs(gx - midX) < 17 && gy > -54) {
      const row = Math.floor(gy / 11);
      const joint = mod(gy, 11) < 1.4 || mod(gx + (row & 1) * 7, 14) < 1.2;
      return joint ? K : night ? (b < 0.35 ? RAMP_K0 + 3 : RAMP_K0 + 2) : b < 0.4 ? Y : RAMP_G0 + 4;
    }
    return b < 0.4 ? DIM0 + (night ? B : R) : K;
  };

  // ---- the lid: joists running across the room under dark boards
  const lid = wallH - eyeY;
  const low = lid - JOIST_DROP;
  for (let sy = 0; sy < HORIZON; sy++) {
    const near = (low * FOCAL) / (HORIZON - sy - 0.5);
    const far = (lid * FOCAL) / (HORIZON - sy - 0.5);
    if (near > 420) continue;
    for (let sx = 0; sx < SCREEN_W; sx++) {
      const k = (sx - 128) / FOCAL;
      const lx = ex + (fx + fy * k) * near;
      const ly = ey + (fy - fx * k) * near;
      const hx = ex + (fx + fy * k) * far;
      const hy = ey + (fy - fx * k) * far;
      const hit = hits[sx];
      if (hit && near > hit.z + 1) continue;
      let colour = K;
      const phase = mod(ly, JOIST);
      if (phase < JOIST_W) {
        // The underside, worn round at the edges, with its grain along it.
        const grain = noise(hash, lx * 0.5, ly * 4, 9);
        const edge = phase < 0.9 || phase > JOIST_W - 0.9;
        colour = edge ? RAMP_G0 : rung(RAMP_G0, light(lx, ly, wallH - 8) * (0.72 + grain * 0.12), sx, sy);
      } else {
        // Did the ray meet a joist's flank on its way up to the boards?
        const step = Math.floor(ly / JOIST) !== Math.floor(hy / JOIST) || mod(hy, JOIST) < JOIST_W;
        if (step) {
          colour = rung(RAMP_G0, light(lx, ly, wallH - 6) * 0.42, sx, sy);
        } else if (open(hx, hy)) {
          const seam = mod(hx, 9) < 0.8;
          colour = seam ? K : rung(RAMP_G0, light(hx, hy, wallH) * 0.44, sx, sy);
        }
      }
      s.fb[sy * SCREEN_W + sx] = colour;
    }
  }

  // ---- boards
  const solids = interior.props.filter((p) => p.solid && !p.elevate);
  for (let sy = HORIZON + 1; sy < HUD_TOP; sy++) {
    const dist = (CAM_HEIGHT * FOCAL) / (sy - HORIZON);
    if (dist > 420) continue;
    const pixel = dist / FOCAL;
    for (let sx = 0; sx < SCREEN_W; sx++) {
      const k = (sx - 128) / FOCAL;
      const wx = ex + (fx + fy * k) * dist;
      const wy = ey + (fy - fx * k) * dist;
      if (!open(wx, wy)) continue;
      let l = light(wx, wy, 0);
      // What stands on the floor darkens it: without this it all floats.
      for (const p of solids) {
        const d = Math.hypot(wx - p.x, (wy - p.y) * 1.2) / ((p.solid ?? 8) * 1.5);
        if (d < 1 && !p.light) l -= (1 - d) * 0.42;
      }
      // Under the walls too.
      const inset = Math.min(wx - 32, 128 - wx);
      if (inset >= 0 && inset < 7) l *= 0.68 + (inset / 7) * 0.32;
      // Low light through each window, lying across the boards with its bars.
      for (const w of fit.windows ?? []) {
        if (w.wall === "south") continue;
        const inX = w.wall === "west" ? wx - 32 : 128 - wx;
        const slant = wy - w.at - inX * 0.35;
        if (inX > 14 && inX < 46 && Math.abs(slant) < WINDOW.half) {
          const bar = Math.abs(slant) < 0.9 || Math.abs(inX - 30) < 1.1;
          if (!bar) l += night ? 0.14 : 0.3;
        }
      }
      const at = sy * SCREEN_W + sx;
      const rug = fit.rug;
      if (rug) {
        const u = Math.abs(wx - rug.x);
        const v = Math.abs(wy - rug.y);
        if (u < rug.halfX && v < rug.halfY) {
          const rim = Math.min(rug.halfX - u, rug.halfY - v);
          const weave = mod(u + v, 12) < 4;
          const ink = rim < 1.6 ? Y : rim < 4 ? M : weave ? Y : R;
          const lit = l + (bayer(sx, sy) - 0.5) * 0.18;
          s.fb[at] = lit > 0.5 ? (lit > 0.95 && ink === R ? BR : ink) : lit > 0.24 ? DIM0 + ink : K;
          continue;
        }
      }
      const board = Math.floor(wx / 10.5);
      const along = wy + hash(board, 5) * 0.09;
      const end = mod(along, 58);
      if (mod(wx, 10.5) < Math.max(0.7, pixel * 0.7) || end < Math.max(0.7, pixel)) {
        s.fb[at] = dist > 240 ? RAMP_G0 + 1 : RAMP_G0;
        continue;
      }
      // Each board its own tree: a tone, and a grain running with it.
      const tone = (hash(board * 3 + 1, Math.floor(along / 58)) % 100) / 700;
      const grain = Math.sin(wx * 1.9 + Math.sin(wy * 0.11 + board) * 2.2) * 0.035;
      s.fb[at] = rung(RAMP_G0, l * (0.72 + tone) + grain, sx, sy);
    }
  }

  // ---- walls
  for (let sx = 0; sx < SCREEN_W; sx++) {
    let hit = hits[sx];
    if (!hit) continue;
    // The plan leaves a gap in the south wall for the way out. It is filled
    // with wall, and the door cut in that, so the two share a face.
    if (fit.door) {
      const k = (sx - 128) / FOCAL;
      const ry = fy - fx * k;
      const z = ry < -1e-4 ? (32 - ey) / ry : -1;
      const x = ex + (fx + fy * k) * z;
      if (z > 1 && z < hit.z && x > 64 && x < 96) {
        hit = {
          side: 1,
          z,
          top: HORIZON + ((eyeY - wallH) * FOCAL) / z,
          bot: HORIZON + (eyeY * FOCAL) / z,
          hitX: x,
          hitY: 32,
        };
      }
    }
    depth[sx] = hit.z;
    const y0 = Math.max(0, Math.ceil(hit.top));
    const y1 = Math.min(HUD_TOP - 1, Math.floor(hit.bot));
    const across = hit.side === 0;
    const along = across ? hit.hitY : hit.hitX;
    const wall = across ? (hit.hitX > midX ? "east" : "west") : hit.hitY > 60 ? "north" : "south";
    const porch = hit.hitY < 31.5;
    const pixel = hit.z / FOCAL;
    const face = across ? 1 : 0.92;
    const x = across ? hit.hitX + (wall === "east" ? -1 : 1) : hit.hitX;
    const y = across ? hit.hitY : hit.hitY + (wall === "north" ? -1 : 1);
    // Dark gathers where two walls meet.
    const last = interior.plan.length - 1;
    const corner = across
      ? Math.min(hit.hitY - 32, last * 32 - hit.hitY)
      : Math.min(hit.hitX - 32, 128 - hit.hitX);
    const nook = corner >= 0 && corner < 9 ? 0.72 + (corner / 9) * 0.28 : 1;
    const post = mod(along, 32) < 2.4 || mod(along, 32) > 29.6;
    const win = (fit.windows ?? []).find((w) => w.wall === wall && Math.abs(along - w.at) < WINDOW.half + 2.6);
    const shelf = (fit.shelves ?? []).find((q) => q.wall === wall && Math.abs(along - q.at) < q.half);
    const u = wall === "north" && fit.hearthX !== undefined ? along - fit.hearthX : 1e9;

    for (let sy = y0; sy <= y1; sy++) {
      const at = sy * SCREEN_W + sx;
      const h = eyeY - ((sy - HORIZON) * hit.z) / FOCAL;
      const l = light(x, y, h) * face * nook;
      const wood = (albedo: number, seed: number, v: number) =>
        rung(RAMP_G0, l * albedo + Math.sin(seed * 1.7 + Math.sin(v * 0.17) * 1.6) * 0.03, sx, sy);

      if (porch) {
        s.fb[at] = mod(hit.hitY, 8) < 0.8 ? RAMP_G0 : wood(0.6, along, h);
        continue;
      }
      const out = wall === "south" && fit.door ? Math.abs(along - midX) - fit.door.half : 1e9;
      if (fit.door && out < 5 && h < fit.door.height + 5) {
        const over = h - fit.door.height;
        if (out < 0 && over < 0) {
          // The evening, or the night, with the wall's thickness beside it.
          const reveal = (along - ex) * (along - midX) > 0 && out > -2.2;
          s.fb[at] = h < 1.4 ? rung(RAMP_K0, l * 0.8, sx, sy) : reveal ? wood(0.42, h, along) : street(sx, sy);
        } else {
          const lip = Math.max(0.8, pixel * 0.8);
          const near = over >= 0 ? (out < 0 ? over : Math.min(over, 9)) : out;
          s.fb[at] = near < lip
            ? night ? RAMP_G0 + 4 : Y
            : (over >= 0 ? over > 5 - lip : out > 5 - lip) ? RAMP_G0
            : wood(0.8, over >= 0 ? h : along, over >= 0 ? along : h);
        }
        continue;
      }
      if (Math.abs(u) < 31) {
        const a = Math.abs(u);
        const breast = 26 - Math.max(0, h - 32) * 0.35;
        const arch = h < 13 ? 13 : 13 * Math.sqrt(Math.max(0, 1 - ((h - 13) / 9) ** 2));
        if (h > 27 && h < 32) {
          // The mantel: one squared beam, its lip catching the fire.
          s.fb[at] = h < 28.2 ? rung(RAMP_G0, l * 1.15, sx, sy) : h > 31 ? RAMP_G0 : wood(0.78, h * 2, along);
          continue;
        }
        if (h < 22 && a < arch) {
          // The firebox, sooted black, red at the back where it is burning.
          const ember = warm ? Math.max(0, 1 - Math.hypot(u / 13, (h - 3) / 15)) * flick[0] : 0;
          if (sixteenBit()) {
            const heat = Math.max(0, Math.min(3.999, ember * 5 - 0.4));
            const i = Math.floor(heat);
            s.fb[at] = bayer(sx, sy) < heat - i ? EMBERS[i + 1] : EMBERS[i];
            continue;
          }
          s.fb[at] = bayer(sx, sy) < ember * 1.1 - 0.25 ? Y : bayer(sx, sy) < ember * 1.7 ? R : bayer(sx, sy) < 0.2 ? RAMP_K0 : K;
          continue;
        }
        if (a < breast) {
          // Rough stones, laid in courses, a ring of long ones over the arch.
          const ring = h > 10 && Math.hypot(a / 17.5, Math.max(0, h - 13) / 13) < 1;
          const course = ring ? Math.floor((Math.atan2(h - 11, u) / Math.PI) * 9) : Math.floor(h / 6.4);
          const bx = u + (course & 1 ? 5.5 : 0) + (hash(course, 7) % 5) * 0.5;
          const gap = Math.max(0.7, pixel * 0.8);
          const joint = ring
            ? mod((Math.atan2(h - 11, u) / Math.PI) * 9, 1) * 6 < gap
            : mod(h, 6.4) < gap || mod(bx, 11) < gap;
          const cut = (hash(course * 5 + (ring ? 90 : 0), ring ? 1 : Math.floor(bx / 11)) % 100) / 330;
          s.fb[at] = joint ? RAMP_K0 : rung(RAMP_K0, l * (0.5 + cut), sx, sy);
          continue;
        }
      }
      if (win && h > WINDOW.sill - 3 && h < WINDOW.head + 3) {
        const a = Math.abs(along - win.at);
        if (a < WINDOW.half && h > WINDOW.sill && h < WINDOW.head) {
          const bar = a < Math.max(0.7, pixel * 0.7) || Math.abs(h - 30) < Math.max(0.7, pixel * 0.7);
          s.fb[at] = bar ? RAMP_G0 : view(sx, sy, cam.yaw, night);
        } else {
          // Frame and sill, with the evening along their inner edge.
          const inner = a < WINDOW.half + 0.9 && h > WINDOW.sill - 0.9 && h < WINDOW.head + 0.9;
          s.fb[at] = inner ? (night ? B : Y) : rung(RAMP_G0, l * 0.85 + 0.08, sx, sy);
        }
        continue;
      }
      if (h > wallH - 5) {
        s.fb[at] = h < wallH - 4.2 ? RAMP_G0 : wood(0.62, h * 1.4, along);
        continue;
      }
      if (h < 1.6) {
        s.fb[at] = RAMP_G0;
        continue;
      }
      if (shelf && h > 25 && h < 38) {
        const d = along - shelf.at;
        if (h < 27) {
          s.fb[at] = h > 26.2 ? rung(RAMP_G0, l * 1.1 + 0.05, sx, sy) : RAMP_G0 + 1;
          continue;
        }
        // Jugs, jars and plates, one to every five units.
        const slot = Math.floor(d / 5.4);
        const c = mod(d, 5.4) - 2.7;
        const kind = hash(slot + 20, shelf.at) % 4;
        const tall = [8, 5.4, 6.6, 9][kind];
        const v = h - 27;
        const wide = kind === 1 ? Math.sqrt(Math.max(0, 7.3 - (v - 2.7) ** 2)) : v > tall - 2.4 ? 0.9 : 1.9;
        if (v < tall && Math.abs(c) < wide) {
          const ink = [G, W, R, B][kind];
          s.fb[at] = c < -wide * 0.35 && l > 0.42 ? (kind === 1 ? RAMP_K0 + 6 : BY) : l > 0.34 ? ink : DIM0 + ink;
          continue;
        }
      }
      if (h < 16) {
        // Panelled skirting: upright boards under a rail.
        s.fb[at] = h > 14.2
          ? h > 15.4 ? rung(RAMP_G0, l * 1.02, sx, sy) : wood(0.7, h, along)
          : mod(along, 7) < Math.max(0.6, pixel * 0.8)
            ? RAMP_G0
            : wood(0.58 + (hash(Math.floor(along / 7), 3) % 100) / 900, along, h);
        continue;
      }
      // Posts, and a brace across every other bay.
      const bay = Math.floor(along / 32);
      const rise = ((h - 16) / (wallH - 21)) * 32;
      const lean = mod(along, 32) - (bay & 1 ? rise : 32 - rise);
      const brace = !win && !shelf && Math.abs(u) > 31 && (bay + (wall === "east" ? 1 : 0)) % 2 === 0 && Math.abs(lean) < 2.2;
      if (post || brace) {
        const edge = post ? Math.abs(mod(along + 16, 32) - 16) > 1.8 : Math.abs(lean) > 1.6;
        s.fb[at] = edge && pixel < 1.2 ? RAMP_G0 : wood(0.6, along, h);
        continue;
      }
      // Limewash over daub: uneven, and yellowed toward the ceiling.
      const blot = noise(hash, along + bay * 40, h, 7);
      const smoke = Math.max(0, (h - wallH * 0.6) / wallH) * 0.3;
      s.fb[at] = rung(RAMP_K0, l * (0.88 + blot * 0.16) - smoke, sx, sy);
    }
  }
  return depth;
}
