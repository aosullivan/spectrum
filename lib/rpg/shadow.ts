// Cast shadows (the `shadows` look).
//
// Nothing in the world used to touch the ground it stood on: a tree was a
// cut-out pinned to the moor, and the keep sat on the grass like a card. A
// shadow is the cheapest thing that fixes it, and on this display it costs no
// colour at all — a shadowed patch of ground is the same ground a few rungs
// down its own ramp, which is the one way this renderer ever darkens anything.
//
// The shadow is a property of the WORLD, not of the screen. Each caster's own
// silhouette is laid flat on the ground away from the light and stamped into
// a mask, and the ground pass asks that mask about the world point it is
// painting. So a bone tree throws a bone tree, branches and all; the keep
// throws its crenellations; and because the ground pass is the only thing
// that reads it, perspective, relief and ridge occlusion are already right.
//
// Trees and masonry never move and neither does the light, so their mask is
// built once per tile and kept. Things that walk are tested per pixel
// instead — there are only ever a handful of them near enough to matter.

import { LIGHT_AZIMUTH, lowSun } from "@/lib/rpg/look";
import { stillOf } from "@/lib/rpg/redrawn";
import { standing } from "@/lib/rpg/painted";
import { T } from "@/lib/rpg/palette";
import type { Sprite } from "@/lib/rpg/screen";
import type { Box } from "@/lib/rpg/structures";
import type { Act } from "@/lib/rpg/wraithact";
import { shadeOfBoughs } from "@/lib/rpg/enchanted";
import { STANDING_BONES, alongRib } from "@/lib/rpg/desert";
import { RUIN_BOXES } from "@/lib/rpg/ruins";
import { CLIFF_CASTS } from "@/lib/rpg/cliffrock";
import { CRAG_BOXES } from "@/lib/rpg/crag";
import { DARK_BOXES } from "@/lib/rpg/darktower";
import { HUT_BOXES } from "@/lib/rpg/witchhut";
import { TOWN_BOXES } from "@/lib/rpg/town";
import { VILLAGE_BOXES } from "@/lib/rpg/village";
import { HERMITAGE_BOXES, KEEP_BOXES, featuresNear, type Arch } from "@/lib/rpg/world";


/** Unit vector pointing AWAY from the light: the way a shadow falls. */
const AX = -Math.sin(LIGHT_AZIMUTH);
const AY = -Math.cos(LIGHT_AZIMUTH);

/**
 * Shadow length per unit of height. The disc in the sky sits lower than
 * this implies; an honest sixteen degrees would lay every trunk three times
 * its own height across the moor and bury the woods in stripes. A little
 * longer than the thing is tall reads as a low sun without doing that.
 */
const REACH = 1.2;

/** Beyond this the ground pass stops asking: a far shadow is under a pixel. */
export const SHADOW_RANGE = 620;

const TILE = 64;
/** Mask texels per world unit. Two keeps a branch from breaking up. */
const RES = 2;
const N = TILE * RES;
/** The longest shadow anything throws, plus half its width: the search reach. */
const MAX_CAST = 170;

interface BoxShadow {
  x0: number;
  x1: number;
  y0: number;
  y1: number;
  /** Along-the-light range the box sweeps: base and top, times REACH. */
  s0: number;
  s1: number;
  /** World bounds of the shadow, for rejecting a tile outright. */
  bx0: number;
  bx1: number;
  by0: number;
  by1: number;
}

/** Holes and joinery throw nothing: light goes through a gateway. */
const NO_SHADOW: ReadonlySet<string> = new Set(["opening", "door", "timberDoor"]);

function boxShadows(boxes: readonly Box[]): BoxShadow[] {
  const out: BoxShadow[] = [];
  for (const b of boxes) {
    if (NO_SHADOW.has(b.detail ?? "")) continue;
    const x0 = b.x - b.w / 2;
    const x1 = b.x + b.w / 2;
    const y0 = b.y - b.d / 2;
    const y1 = b.y + b.d / 2;
    const s0 = b.base * REACH;
    const s1 = b.top * REACH;
    out.push({
      x0,
      x1,
      y0,
      y1,
      s0,
      s1,
      bx0: x0 + Math.min(AX * s0, AX * s1),
      bx1: x1 + Math.max(AX * s0, AX * s1),
      by0: y0 + Math.min(AY * s0, AY * s1),
      by1: y1 + Math.max(AY * s0, AY * s1),
    });
  }
  return out;
}

let masonry: BoxShadow[] | null = null;

const tiles = new Map<number, Uint8Array | null>();

function tileKey(tx: number, ty: number): number {
  return (tx + 4096) * 8192 + (ty + 4096);
}

/** Lay one upright silhouette flat along the light and stamp it. */
function stampSprite(
  mask: Uint8Array,
  ox: number,
  oy: number,
  fx: number,
  fy: number,
  sprite: Sprite,
  height: number,
): boolean {
  const len = height * REACH;
  const width = (height * sprite.w) / sprite.h;
  const half = width / 2;
  // Bounds of the laid-out parallelogram, clipped to this tile.
  const cx = [fx - AY * half, fx + AY * half, fx + AX * len - AY * half, fx + AX * len + AY * half];
  const cy = [fy + AX * half, fy - AX * half, fy + AY * len + AX * half, fy + AY * len - AX * half];
  const i0 = Math.max(0, Math.floor((Math.min(...cx) - ox) * RES));
  const i1 = Math.min(N - 1, Math.ceil((Math.max(...cx) - ox) * RES));
  const j0 = Math.max(0, Math.floor((Math.min(...cy) - oy) * RES));
  const j1 = Math.min(N - 1, Math.ceil((Math.max(...cy) - oy) * RES));
  let any = false;
  for (let j = j0; j <= j1; j++) {
    const dy = oy + (j + 0.5) / RES - fy;
    for (let i = i0; i <= i1; i++) {
      const dx = ox + (i + 0.5) / RES - fx;
      const along = dx * AX + dy * AY;
      if (along < 0 || along >= len) continue;
      const u = (dx * AY - dy * AX) / width + 0.5;
      if (u < 0 || u >= 1) continue;
      const row = Math.min(sprite.h - 1, Math.floor((1 - along / len) * sprite.h));
      if (sprite.data[row * sprite.w + Math.floor(u * sprite.w)] === T) continue;
      mask[j * N + i] = 1;
      any = true;
    }
  }
  return any;
}

/** What an arch keeps the light off: two posts and what lies across them, where they stand. */
function stampArch(mask: Uint8Array, ox: number, oy: number, arch: Arch): boolean {
  const ux = Math.cos(arch.turn);
  const uy = -Math.sin(arch.turn);
  // The way the shadow falls, in the arch's own plan.
  const lu = AX * ux + AY * uy;
  const lv = AX * uy - AY * ux;
  const base = arch.height * (1 - arch.slab) * REACH;
  const long = arch.half + arch.girth * 1.35;
  const deep = arch.girth * 0.92;
  const [ru, rv] = [arch.girth, arch.girth * 0.8];
  const du = lu / ru;
  const dv = lv / rv;
  const dd = du * du + dv * dv;
  // As much of this tile as it could reach.
  const round = long + arch.girth;
  const len = arch.height * REACH;
  const cell = (at: number, from: number) => Math.max(0, Math.min(N, Math.ceil((at - from) * RES)));
  const i0 = cell(arch.x - round + Math.min(0, AX * len) - 1, ox);
  const i1 = cell(arch.x + round + Math.max(0, AX * len) + 1, ox);
  const j0 = cell(arch.y - round + Math.min(0, AY * len) - 1, oy);
  const j1 = cell(arch.y + round + Math.max(0, AY * len) + 1, oy);
  let any = false;
  for (let j = j0; j < j1; j++) {
    for (let i = i0; i < i1; i++) {
      const dx = ox + (i + 0.5) / RES - arch.x;
      const dy = oy + (j + 0.5) / RES - arch.y;
      const u = dx * ux + dy * uy;
      const v = dx * uy - dy * ux;
      let dark = false;
      for (const side of [-arch.half, arch.half]) {
        const pu = (u - side) / ru;
        const pv = v / rv;
        const s = Math.max(0, Math.min(base, (pu * du + pv * dv) / dd));
        dark ||= Math.hypot(pu - du * s, pv - dv * s) < 1;
      }
      if (!dark) {
        const lo = Math.max(base, Math.min((u - long) / lu, (u + long) / lu), Math.min((v - deep) / lv, (v + deep) / lv));
        const hi = Math.min(arch.height * REACH, Math.max((u - long) / lu, (u + long) / lu), Math.max((v - deep) / lv, (v + deep) / lv));
        dark = lo < hi;
      }
      if (!dark) continue;
      mask[j * N + i] = 1;
      any = true;
    }
  }
  return any;
}

function buildTile(tx: number, ty: number): Uint8Array | null {
  const ox = tx * TILE;
  const oy = ty * TILE;
  const mask = new Uint8Array(N * N);
  let any = false;

  const mx = ox + TILE / 2;
  const my = oy + TILE / 2;
  const reach = TILE * 0.71 + MAX_CAST;
  for (const f of featuresNear(mx, my, reach)) {
    if (f.arch && lowSun()) {
      if (stampArch(mask, ox, oy, f.arch)) any = true;
      continue;
    }
    if (Math.abs(f.x - mx) > reach || Math.abs(f.y - my) > reach) continue;
    // The nearest art a feature owns: a shadow is only ever seen close to.
    const sprite = f.lod?.[0]?.sprite ?? f.sprite;
    if (stampSprite(mask, ox, oy, f.x, f.y, stillOf(sprite), f.height)) any = true;
  }

  // A bone is bent, so its shadow is laid down a bit at a time.
  for (const rib of STANDING_BONES) {
    if (Math.abs(rib.x - mx) > reach || Math.abs(rib.y - my) > reach) continue;
    for (let i = 0; i <= 20; i++) {
      const { lean, up, thick } = alongRib(rib, i / 20);
      const px = rib.x + rib.inX * lean + AX * up * REACH - ox;
      const py = rib.y + rib.inY * lean + AY * up * REACH - oy;
      const wide = Math.max(1.2, thick * 0.9);
      for (let j = Math.max(0, Math.floor((py - wide) * RES)); j <= Math.min(N - 1, (py + wide) * RES); j++) {
        for (let k = Math.max(0, Math.floor((px - wide) * RES)); k <= Math.min(N - 1, (px + wide) * RES); k++) {
          mask[j * N + k] = 1;
          any = true;
        }
      }
    }
  }

  // The treehouses are neither sprites nor boxes, and say for themselves.
  const under = shadeOfBoughs(ox, oy, TILE, AX * REACH, AY * REACH);
  if (under) {
    for (let j = 0; j < N; j++) {
      for (let i = 0; i < N; i++) {
        if (!under(ox + (i + 0.5) / RES, oy + (j + 0.5) / RES)) continue;
        mask[j * N + i] = 1;
        any = true;
      }
    }
  }

  masonry ??= boxShadows([...KEEP_BOXES, ...VILLAGE_BOXES, ...TOWN_BOXES, ...DARK_BOXES, ...CRAG_BOXES, ...CLIFF_CASTS, ...HUT_BOXES, ...HERMITAGE_BOXES, ...RUIN_BOXES]);
  for (const b of masonry) {
    if (b.bx1 < ox || b.bx0 > ox + TILE || b.by1 < oy || b.by0 > oy + TILE) continue;
    for (let j = 0; j < N; j++) {
      const py = oy + (j + 0.5) / RES;
      // A point is shadowed if walking from it TOWARD the light, for some
      // distance the box's height allows, lands inside the box's footprint.
      // Each axis gives the stretch of that walk it is satisfied for.
      const ya = (py - b.y1) / AY;
      const yb = (py - b.y0) / AY;
      const yLo = Math.max(b.s0, Math.min(ya, yb));
      const yHi = Math.min(b.s1, Math.max(ya, yb));
      if (yLo > yHi) continue;
      for (let i = 0; i < N; i++) {
        const px = ox + (i + 0.5) / RES;
        const xa = (px - b.x1) / AX;
        const xb = (px - b.x0) / AX;
        if (Math.max(yLo, Math.min(xa, xb)) <= Math.min(yHi, Math.max(xa, xb))) {
          mask[j * N + i] = 1;
          any = true;
        }
      }
    }
  }
  return any ? mask : null;
}

/** A thing that moves, and so cannot live in the cached mask. */
export interface ShadowCaster {
  x: number;
  y: number;
  sprite: Sprite;
  height: number;
  act?: Act;
}

interface Laid {
  x: number;
  y: number;
  sprite: Sprite;
  len: number;
  width: number;
  /** Everything it can shadow lies within this of its foot. */
  r: number;
}

let walkers: Laid[] = [];
let cutUnderLowSun = false;

/** This frame's moving casters. Call once before the ground pass. */
export function setShadowCasters(list: readonly ShadowCaster[]): void {
  // The tiles hold silhouettes of whatever art was in force when they were
  // cut, so a change of look starts them again.
  if (lowSun() !== cutUnderLowSun) {
    cutUnderLowSun = lowSun();
    tiles.clear();
    lastKey = -1;
  }
  walkers = list.map((raw) => {
    // What is painted throws the side of it that the light is on.
    const c = raw.act ? { ...raw, ...standing(raw.act, raw.height, AX, AY) } : { ...raw, sprite: stillOf(raw.sprite) };
    const len = c.height * REACH;
    const width = (c.height * c.sprite.w) / c.sprite.h;
    return { x: c.x, y: c.y, sprite: c.sprite, len, width, r: len + width };
  });
}

let lastKey = -1;
let lastTile: Uint8Array | null = null;

/** Is this world point in shadow? */
export function shadowAt(wx: number, wy: number): boolean {
  const tx = Math.floor(wx / TILE);
  const ty = Math.floor(wy / TILE);
  const key = tileKey(tx, ty);
  if (key !== lastKey) {
    let tile = tiles.get(key);
    if (tile === undefined) {
      // A long walk should not keep every tile it ever crossed.
      if (tiles.size > 1600) tiles.clear();
      tile = buildTile(tx, ty);
      tiles.set(key, tile);
    }
    lastKey = key;
    lastTile = tile;
  }
  if (lastTile) {
    const i = Math.floor((wx - tx * TILE) * RES);
    const j = Math.floor((wy - ty * TILE) * RES);
    if (lastTile[j * N + i] === 1) return true;
  }
  for (let k = 0; k < walkers.length; k++) {
    const c = walkers[k];
    const dx = wx - c.x;
    const dy = wy - c.y;
    if (dx > c.r || dx < -c.r || dy > c.r || dy < -c.r) continue;
    const along = dx * AX + dy * AY;
    if (along < 0 || along >= c.len) continue;
    const u = (dx * AY - dy * AX) / c.width + 0.5;
    if (u < 0 || u >= 1) continue;
    const s = c.sprite;
    const row = Math.min(s.h - 1, Math.floor((1 - along / c.len) * s.h));
    if (s.data[row * s.w + Math.floor(u * s.w)] !== T) return true;
  }
  return false;
}
