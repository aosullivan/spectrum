// Where anything may stand, go, fly and be seen from, wherever it is: on the
// moor, which is flat and has walls on it, or in one of the realms, which are
// neither. Everything that moves asks here and need not know which it is in.

import { FOREST_POS, FOREST_R, LIP, boardsOver, roomAloft, slide, underfoot } from "@/lib/rpg/boughs";
import { GRAIN, NONE, SOLID } from "@/lib/rpg/chamber";
import { floorIn, offMoor, onMoor, realm, realmAt, walkIn } from "@/lib/rpg/realms";
import { RISE } from "@/lib/rpg/leap";
import { LAVA } from "@/lib/rpg/skins";
import { clearOf as clearOnMoor, resolveMove as acrossMoor, roomButForCaps, roomToStand, stopsBolts } from "@/lib/rpg/world";

interface Point {
  x: number;
  y: number;
}

/** Slide a move against whatever is in the way of it. */
export function resolveMove(fromX: number, fromY: number, toX: number, toY: number): Point {
  const r = realmAt(fromX);
  return r ? walkIn(r, fromX, fromY, toX, toY) : acrossMoor(fromX, fromY, toX, toY);
}

/** Whether a thing thrown can go on that far. Water does not stop one, and a gorge does not. */
export function openTo(fromX: number, fromY: number, toX: number, toY: number): boolean {
  const r = realmAt(fromX);
  if (!r) return !stopsBolts(toX, toY);
  const to = walkIn(r, fromX, fromY, toX, toY);
  return to.x === toX && to.y === toY;
}

/** How high the floor is there. The moor's is nought, whatever the hills look like. */
export function floorAt(x: number, y: number): number {
  const r = realmAt(x);
  return r ? floorIn(r, x, y) : 0;
}

// ------------------------------------------------------------- off the ground

/** How wide he is. */
const NARROW = 7;
const amongTrees = (x: number, y: number) => Math.hypot(x - FOREST_POS.x, y - FOREST_POS.y) < FOREST_R;

/** How far up off the ground the trunks and the rocks are in his way. */
const THICKET = 44;
/**
 * Room for him in the air of the enchanted forest, less than nothing if there
 * is none: among the boards, and lower down among what stands on the ground,
 * all but the toadstools, which are for coming down on.
 */
function roomAmong(x: number, y: number, z: number): number {
  const among = roomAloft(x, y, z, NARROW);
  if (among < 0 || z > THICKET || roomButForCaps(x, y)) return among;
  return -1;
}

/**
 * Slide a move made in the air, with the feet at height `z`. Nothing need be
 * under it. On the moor whatever stops a walk stops a jump too, or the rivers
 * and the gorge would be no use; but among the great trees there are boards at
 * every height, and it is asked of each.
 */
export function flyMove(fromX: number, fromY: number, toX: number, toY: number, z: number): Point {
  const r = realmAt(fromX);
  if (!r) {
    if (!amongTrees(fromX, fromY)) return acrossMoor(fromX, fromY, toX, toY);
    return slide((x, y) => roomAmong(x, y, z), fromX, fromY, toX, toY);
  }
  const at = r.chamber.fly(fromX - r.ox, fromY, toX - r.ox, toY, z, NARROW);
  for (const p of r.posts) {
    const d = Math.hypot(at.x + r.ox - p.x, at.y - p.y);
    if (d < p.solid + NARROW && d < Math.hypot(fromX - p.x, fromY - p.y)) return { x: fromX, y: fromY };
  }
  return { x: at.x + r.ox, y: at.y };
}

/** What he would come down on there from height `z`; null if there is no bottom to it. */
export function landingAt(x: number, y: number, z: number): number | null {
  const r = realmAt(x);
  if (!r) {
    const on = amongTrees(x, y) ? underfoot(x, y) : null;
    return on !== null && z >= on - LIP ? on : 0;
  }
  const over = r.over?.();
  return r.chamber.under(x - r.ox, y, z) ?? (over ? -over.up : null);
}

/** Whether what he would come down on there is molten, and too far below where he jumped from to get out of. */
export function intoFire(x: number, y: number, from: number): boolean {
  const c = realmAt(x);
  if (!c) return false;
  const i = c.chamber.at(x - c.ox, y);
  return c.chamber.skin[i] === LAVA && c.chamber.floor[i] < from - RISE;
}

/** The highest his feet can be there, for what is over his head. */
export function lidAt(x: number, y: number, z: number): number {
  const r = realmAt(x);
  return (r ? r.chamber.lidOver(x - r.ox, y, z) : amongTrees(x, y) ? boardsOver(x, y, z) : Infinity) - TALL;
}
const TALL = 30;

/** Off whatever he has come down against the side of: by the shortest way, and no further than his own width. */
export function easeOff(x: number, y: number, z: number): Point {
  const r = realmAt(x);
  if (!r && !amongTrees(x, y)) return { x, y };
  const fits = (px: number, py: number) =>
    r ? r.chamber.fits(px - r.ox, py, z, NARROW) && !r.posts.some((p) => Math.hypot(px - p.x, py - p.y) < p.solid + NARROW) : roomAmong(px, py, z) >= 0;
  if (fits(x, y)) return { x, y };
  for (let d = 1.5; d <= 13; d += 1.5) {
    for (let k = 0; k < 16; k++) {
      const a = (k / 16) * Math.PI * 2;
      const at = { x: x + Math.sin(a) * d, y: y + Math.cos(a) * d };
      if (fits(at.x, at.y)) return at;
    }
  }
  return { x, y };
}

/**
 * The same point where it belongs. Off the edge of a place that stands up on
 * the moor, he is over the moor, once he is clear of what he jumped from; come
 * down on boards from under them, he is up in the trees. `z` changes with it,
 * the heights of the two not being counted from the same nought.
 */
export function handOver(x: number, y: number, z: number, landed: boolean): { x: number; y: number; z: number } | null {
  const r = realmAt(x);
  if (!r) {
    if (!landed) return null;
    return z > 0 ? { ...offMoor(realm("boughs"), { x, y }), z } : roomToStand(x, y) ? null : { ...roomNear(x, y), z };
  }
  const over = r.over?.();
  if (!over || r.chamber.under(x - r.ox, y, z) !== null) return null;
  const at = onMoor(r, { x, y });
  const up = z + over.up;
  if (landed) return { ...roomNear(at.x, at.y), z: up };
  if (over.part ? beyond(r.chamber.w * GRAIN, x - r.ox) || beyond(r.chamber.h * GRAIN, y) : canLeave(at.x, at.y)) return { ...at, z: up };
  return null;
}
/** Whether there is room to stand there on the moor, and to walk away. Among fallen rock there can be the one and not the other. */
function canLeave(x: number, y: number): boolean {
  if (!roomToStand(x, y)) return false;
  for (let k = 0; k < 12; k++) {
    const a = (k / 12) * Math.PI * 2;
    let at = { x, y };
    for (let i = 0; i < 14; i++) at = acrossMoor(at.x, at.y, at.x + Math.sin(a) * 4, at.y + Math.cos(a) * 4);
    if (Math.hypot(at.x - x, at.y - y) > 40) return true;
  }
  return false;
}
/**
 * Falling past the side of something that stands up on the moor, the nearest
 * place to come down that is clear of it; null for anybody who is not.
 */
export function clearBelow(x: number, y: number, z: number): Point | null {
  const r = realmAt(x);
  const over = r?.over?.();
  if (!r || !over || over.part || r.chamber.under(x - r.ox, y, z) !== null) return null;
  const at = onMoor(r, { x, y });
  return offMoor(r, roomNear(at.x, at.y));
}
/** The nearest place on the moor with room to stand in it. */
function roomNear(x: number, y: number): Point {
  if (canLeave(x, y)) return { x, y };
  for (let d = 2; d < 120; d += 2) {
    for (let k = 0; k < 16; k++) {
      const a = (k / 16) * Math.PI * 2;
      const by = { x: x + Math.sin(a) * d, y: y + Math.cos(a) * d };
      if (canLeave(by.x, by.y)) return by;
    }
  }
  return { x, y };
}
const beyond = (wide: number, at: number) => at < 12 || at > wide - 12;

/** Whether there is nothing but air at height `z` there, with room for a wing. */
export function airAt(x: number, y: number, z: number): boolean {
  const r = realmAt(x);
  if (!r) return true;
  const i = r.chamber.at(x - r.ox, y);
  return i >= 0 && r.chamber.floor[i] < z && r.chamber.ceil[i] > z + 10;
}

/** Whether there is anything to stand on there, at about height `z`. */
export function standsAt(x: number, y: number, z: number): boolean {
  const r = realmAt(x);
  if (!r) return true;
  const i = r.chamber.at(x - r.ox, y);
  return i >= 0 && r.chamber.floor[i] < SOLID && Math.abs(r.chamber.floor[i] - z) < 14;
}

/** Whether one point can be seen from another. On the moor what stands in the way is not asked. */
export function inSight(x0: number, y0: number, z0: number, x1: number, y1: number, z1: number): boolean {
  const r = realmAt(x0);
  if (!r) return realmAt(x1) === null;
  return r === realmAt(x1) && r.chamber.sight(x0 - r.ox, y0, z0, x1 - r.ox, y1, z1) >= 1;
}

/** How far apart the points are that `unstuck` tries, and how far in from the edges of the blocks. */
const APART = 4;
const IN = 2;

/**
 * Where to put her that she can walk away from: here, or as near to here as can
 * be got to on foot from one of the doors of the place. It walks out from all of
 * them to see, which takes a moment, so it is for when a game is taken up again.
 */
export function unstuck(x: number, y: number): Point {
  const r = realmAt(x);
  if (!r) return { x, y };
  const c = r.chamber;
  const across = Math.floor((c.w * GRAIN) / APART);
  const near = (px: number, py: number) => Math.round((py - IN) / APART) * across + Math.round((px - r.ox - IN) / APART);
  const spot = (k: number): Point => ({ x: r.ox + (k % across) * APART + IN, y: Math.floor(k / across) * APART + IN });
  const stands = (p: Point) => {
    const i = c.at(p.x - r.ox, p.y);
    return i >= 0 && c.floor[i] < SOLID && c.floor[i] > NONE;
  };
  const seen = new Set<number>();
  const todo: number[] = [];
  for (const w of r.ways) {
    for (let py = w.y0; py < w.y1; py += APART) {
      for (let px = w.x0; px < w.x1; px += APART) {
        const k = near(px, py);
        if (seen.has(k) || !stands(spot(k))) continue;
        seen.add(k);
        todo.push(k);
      }
    }
  }
  for (const p of [...(r.down ? [r.down] : []), ...(r.leapt ?? [])]) todo.push(near(p.x, p.y));
  let best: Point | null = null;
  let least = Infinity;
  for (let k = todo.pop(); k !== undefined; k = todo.pop()) {
    const at = spot(k);
    const d = Math.hypot(at.x - x, at.y - y);
    // She is let back where she was if it is that near to being somewhere.
    if (d < least && c.skin[c.at(at.x - r.ox, at.y)] !== LAVA) [best, least] = [at, d];
    for (const [dx, dy] of [[APART, 0], [-APART, 0], [0, APART], [0, -APART]]) {
      const to = walkIn(r, at.x, at.y, at.x + dx, at.y + dy);
      const j = near(to.x, to.y);
      const on = spot(j);
      if (seen.has(j) || Math.hypot(on.x - to.x, on.y - to.y) > 0.01) continue;
      seen.add(j);
      todo.push(j);
    }
  }
  return best && (least >= APART || !stands({ x, y })) ? best : { x, y };
}

/** The nearest ground to (x, y) that can be stood on, on the way to `to`. */
export function clearOf(x: number, y: number, to: Point): Point {
  const r = realmAt(x);
  if (!r) return clearOnMoor(x, y, to);
  const z = floorIn(r, to.x, to.y);
  const far = Math.hypot(to.x - x, to.y - y) || 1;
  for (let d = 0; d < far; d += 4) {
    const at = { x: x + ((to.x - x) * d) / far, y: y + ((to.y - y) * d) / far };
    const on = floorIn(r, at.x, at.y);
    const got = walkIn(r, at.x, at.y, at.x + 0.01, at.y);
    if (standsAt(at.x, at.y, on) && Math.abs(on - z) < 90 && got.x > at.x) return at;
  }
  return { x: to.x, y: to.y };
}
