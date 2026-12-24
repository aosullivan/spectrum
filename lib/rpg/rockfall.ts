// What has come down in the two ways through the mountains, and what is left
// of it once he has blown it apart.
//
// It is a heap of boulders from one wall of the pass to the other, and too high
// to see over. Whether it is still there is up to whoever is playing
// (levels.ts), and not to the mountains: borders.ts knows nothing about it.

import { noise } from "@/lib/rpg/dither";
import { rung } from "@/lib/rpg/facade";
import { PASSES, type GateId } from "@/lib/rpg/levels";
import { RAMP_F0 } from "@/lib/rpg/palette";
import type { CameraState } from "@/lib/rpg/projection";
import { hash, type Screen } from "@/lib/rpg/screen";
import { stone } from "@/lib/rpg/sixteen";
import { Solids, type Facet, type FacetSkin } from "@/lib/rpg/solids";
import { terrainHeight } from "@/lib/rpg/terrain";

const CULL = 900;
/** How far through the pass from the middle of it, toward the moor, the middle of the heap is. */
const SOUTH_OF = 34;
/** How far out from that it goes along the pass, for anybody walking up to it. */
const DEEP = 46;
const CLEAR = 0.5;
/** How long it takes to come apart. */
export const BREAKS = 1.1;

interface Rock {
  /** Along the pass and across it, how far up, how thick and how tall. */
  u: number;
  v: number;
  h: number;
  r: number;
  tall: number;
  faces: readonly Facet[];
  lights: readonly number[];
}
interface Fall {
  id: GateId;
  x: number;
  y: number;
  /** The way through it, from the moor. */
  ux: number;
  uy: number;
  w: number;
  rocks: readonly Rock[];
  rubble: readonly Rock[];
}

const roll = (i: number, n: number) => (hash(i, n) % 1000) / 1000;

/** A lump of the mountain, broken square: which way each side of it looks, and how the light takes it. */
function broken(k: number): Pick<Rock, "faces" | "lights"> {
  const turn = roll(k, 51) * Math.PI;
  const lean = (roll(k, 53) - 0.5) * 0.5;
  const faces: Facet[] = [[lean, -lean * 0.6, 1, 0.78 + roll(k, 55) * 0.16], [0, 0, -1, 0.8]];
  const sides = 5 + (hash(k, 57) % 2);
  for (let i = 0; i < sides; i++) {
    const a = turn + ((i + (roll(k + i, 59) - 0.5) * 0.5) / sides) * Math.PI * 2;
    faces.push([Math.sin(a), Math.cos(a), (roll(k + i, 61) - 0.3) * 0.5, 0.74 + roll(k + i, 63) * 0.22]);
    // And the corners off, some of them.
    if (roll(k + i, 65) > 0.35) {
      const b = a + (Math.PI / sides) * (0.7 + roll(k + i, 67) * 0.6);
      faces.push([Math.sin(b) * 0.76, Math.cos(b) * 0.76, 0.65, 0.86 + roll(k + i, 69) * 0.12]);
    }
  }
  const lights = faces.map(([nx, ny, nh]) => {
    const n = Math.hypot(nx, ny, nh);
    return 0.36 + (nh / n) * 0.36 - (nx / n) * 0.2 + (ny / n) * 0.06;
  });
  return { faces, lights };
}

export const FALLS: readonly Fall[] = PASSES.map((c, which) => {
  const long = Math.hypot(c.far.x - c.near.x, c.far.y - c.near.y);
  const [ux, uy] = [(c.far.x - c.near.x) / long, (c.far.y - c.near.y) / long];
  const rocks: Rock[] = [];
  const seed = 900 + which * 50;
  // Two rows of the big ones along the bottom, and smaller up on top between them.
  for (const [row, along, up, size] of [[0, -17, 0, 25], [1, 15, 4, 26], [2, -2, 30, 22], [3, 0, 52, 15]] as const) {
    const wide = c.w + 20 - Math.max(0, row - 1) * 5;
    const n = Math.max(3, Math.round((wide * 2) / (size * 1.45)));
    for (let i = 0; i < n; i++) {
      const k = seed + row * 13 + i;
      const r = size * (0.88 + roll(k, 3) * 0.34);
      rocks.push({
        u: along + (roll(k, 5) - 0.5) * 9, v: -wide + ((i + 0.5) / n) * wide * 2 + (roll(k, 7) - 0.5) * 9,
        h: up + r * 0.5 + roll(k, 9) * 6, r, tall: r * (0.78 + roll(k, 11) * 0.3), ...broken(k),
      });
    }
  }
  for (let i = 0; i < 9; i++) {
    const k = seed + i;
    const r = 5 + roll(k, 13) * 7;
    rocks.push({ u: (i % 2 ? 1 : -1) * (36 + roll(k, 15) * 12), v: (roll(k, 17) - 0.5) * 2 * (c.w + 4), h: r * 0.4, r, tall: r * 0.8, ...broken(k + 200) });
  }
  const rubble = Array.from({ length: 16 }, (_, i): Rock => {
    const k = seed + i;
    const r = 3.5 + roll(k, 23) * 6;
    return { u: (roll(k, 25) - 0.5) * 120, v: (i % 2 ? 1 : -1) * (c.w + roll(k, 27) * 12), h: r * 0.3, r, tall: r * 0.75, ...broken(k + 300) };
  });
  const x = (c.near.x + c.far.x) / 2 - ux * SOUTH_OF;
  const y = (c.near.y + c.far.y) / 2 - uy * SOUTH_OF;
  return { id: c.id as GateId, x, y, ux, uy, w: c.w, rocks, rubble };
});

/** How far along its pass from the heap a place is, if it is in that pass at all. */
function along(f: Fall, x: number, y: number): number | null {
  const [dx, dy] = [x - f.x, y - f.y];
  return Math.abs(dx * f.uy - dy * f.ux) < f.w + 60 ? dx * f.ux + dy * f.uy : null;
}

/** The heap that is within `reach` of (x, y), of those `up`. */
export function fallBy(x: number, y: number, reach: number, up: (id: GateId) => boolean): Fall | null {
  return FALLS.find((f) => {
    const u = along(f, x, y);
    return u !== null && Math.abs(u) < DEEP + reach && up(f.id);
  }) ?? null;
}

/** A step from one place to another, stopped at the foot of a heap. Whoever is in one can only go back out on the side he is nearest. */
export function resolveFall(fromX: number, fromY: number, toX: number, toY: number, up: (id: GateId) => boolean): { x: number; y: number } {
  for (const f of FALLS) {
    const [a, b] = [along(f, fromX, fromY), along(f, toX, toY)];
    if (a === null || b === null || !up(f.id)) continue;
    // By which side of it they end up, so that nothing is fast enough to be through
    // it; and a hair short of it, or it would do to have been stopped once.
    const most = a < 0 ? Math.min(b, Math.max(a, -DEEP - CLEAR)) : Math.max(b, Math.min(a, DEEP + CLEAR));
    if (most === b) continue;
    return { x: toX + f.ux * (most - b), y: toY + f.uy * (most - b) };
  }
  return { x: toX, y: toY };
}

/** `at`, or the foot of the heap it is in, on the side that `by` is: for somebody who is put down somewhere and did not walk there. */
export function outOfFall(at: { x: number; y: number }, by: { x: number; y: number }, up: (id: GateId) => boolean): { x: number; y: number } {
  for (const f of FALLS) {
    const a = along(f, at.x, at.y);
    if (a === null || Math.abs(a) >= DEEP + CLEAR || !up(f.id)) continue;
    const to = ((along(f, by.x, by.y) ?? a) < 0 ? -1 : 1) * (DEEP + CLEAR);
    return { x: at.x + f.ux * (to - a), y: at.y + f.uy * (to - a) };
  }
  return { x: at.x, y: at.y };
}

const skin = (rock: Rock, n: number): FacetSkin => (face, edge, x, y, h, z, sx, sy) => {
  const pixel = z / 110;
  const slow = noise(hash, x * 0.9 + n * 31, h * 1.2 + y * 0.8, 15);
  const grain = (noise(hash, x * 2.2 + n, h * 2 + y * 1.4, 4) - 0.5) * 0.12;
  const crack = Math.abs(noise(hash, x * 0.8 + n * 17, h * 1.1 + y * 0.6, 19) - 0.5) < 0.016;
  // The corners have caught the most weather, and are paler for it.
  const worn = edge < Math.max(1.3, pixel) ? 0.14 : 0;
  const l = rock.lights[face] + worn + (slow - 0.5) * 0.18 + grain - (crack ? 0.2 : 0);
  // Green where the wet lies on it.
  if (rock.faces[face][2] > 0.6 && slow > 0.54 && rock.r > 9) return rung(RAMP_F0, l * 0.92, sx, sy);
  return stone(Math.max(0.05, l), sx, sy);
};

/** `apart` is how far each has come apart, to 1: nothing for one that is whole. */
export function drawRockfalls(s: Screen, cam: CameraState, apart: ReadonlyMap<string, number>): void {
  const near = FALLS.filter((f) => Math.hypot(f.x - cam.x, f.y - cam.y) < CULL);
  if (near.length === 0) return;
  const o = new Solids(s, cam);
  for (const f of near) {
    const q = Math.min(1, apart.get(f.id) ?? 0);
    const put = (r: Rock, i: number, out: number, up: number, size: number) => {
      const [u, v] = [r.u + Math.sign(r.u || 1) * out * 70, r.v * (1 + out * 0.9)];
      const x = f.x + f.ux * u + f.uy * v;
      const y = f.y + f.uy * u - f.ux * v;
      const base = terrainHeight(x, y);
      const h = base + r.h + up;
      o.cut(x, y, h, r.r * size, r.tall * size, r.faces, skin(r, i));
    };
    if (q > 0) f.rubble.forEach((r, i) => put(r, i + 60, 0, 0, Math.min(1, q * 1.6)));
    if (q >= 1) continue;
    f.rocks.forEach((r, i) => put(r, i, q * (0.5 + roll(i, 41)), q * (1 - q) * 4 * (30 + roll(i, 43) * 90) - q * q * r.h, 1 - q * q));
  }
  o.paint();
}
