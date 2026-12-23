// Where anything may stand, go, fly and be seen from, wherever it is: on the
// moor, which is flat and has walls on it, or in one of the realms, which are
// neither. Everything that moves asks here and need not know which it is in.

import { GRAIN, NONE, SOLID } from "@/lib/rpg/chamber";
import { floorIn, realmAt, walkIn } from "@/lib/rpg/realms";
import { LAVA } from "@/lib/rpg/skins";
import { clearOf as clearOnMoor, resolveMove as acrossMoor, stopsBolts } from "@/lib/rpg/world";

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
  if (r.down) todo.push(near(r.down.x, r.down.y));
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
