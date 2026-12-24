// The places that are not under the open sky of the moor, or not under any.
//
// Each is a Chamber (chamber.ts) and what stands in it (site.ts). They lie on
// the same plane as the moor, a long way off to the east where nobody can walk
// to, so everything that keeps to a place by its coordinates (foes, what they
// drop, where she fell, what she saved) works in them without being told.

import { blackLoft, blackSummit, blackTower } from "@/lib/rpg/blacktower";
import { canopy } from "@/lib/rpg/canopy";
import { GRAIN, SOLID, drawChamber, drawnIn, type Chamber } from "@/lib/rpg/chamber";
import { chasm } from "@/lib/rpg/chasm";
import { cliff } from "@/lib/rpg/cliff";
import { gulch } from "@/lib/rpg/gulch";
import { heavens } from "@/lib/rpg/heavens";
import { hovel } from "@/lib/rpg/hovel";
import type { Actor } from "@/lib/rpg/interact";
import { maze } from "@/lib/rpg/maze";
import { HUD_TOP, SCREEN_W, type Screen } from "@/lib/rpg/screen";
import { eyeHeight, eyeOf, forward, FOCAL, type Billboard, type CameraState } from "@/lib/rpg/projection";
import type { Passage, Plan, RealmId, Way } from "@/lib/rpg/site";
import { LAVA, dress } from "@/lib/rpg/skins";
import { trolls } from "@/lib/rpg/trolls";
import { underkeep } from "@/lib/rpg/underkeep";
import { underworld } from "@/lib/rpg/underworld";
import { CLIFF_DOORSTEP, GULCH_DOORSTEP, HOVEL_DOORSTEP, KEEP_DOORSTEP, LADDER_FOOT, TOWER_DOORSTEP } from "@/lib/rpg/thresholds";
import { keepRoof } from "@/lib/rpg/leads";

export type { RealmId };

/** Nobody walks this far. */
export const REALMS_X = 20000;
/** They stand in a row, this far apart. */
const APART = 2000;

/** In this order and no other: where she saved is written down by where it is. */
const BUILD: Readonly<Record<RealmId, () => Plan>> = {
  keep: () => underkeep(KEEP_DOORSTEP),
  tower: () => blackTower(TOWER_DOORSTEP),
  loft: blackLoft,
  summit: blackSummit,
  under: underworld,
  heavens,
  roof: keepRoof,
  gulch, trolls, maze, chasm, hovel, cliff,
  boughs: canopy,
};
const IDS = Object.keys(BUILD) as RealmId[];

/** Where the doors on the moor that lead to one of them come out, by what world.ts says is behind them. */
export const WAYS_IN: Readonly<Record<string, Passage>> = {
  keep: { kind: "realm", id: "keep", x: 800, y: 52, yaw: 0 },
  tower: { kind: "realm", id: "tower", x: 184, y: 50, yaw: 0 },
  gulch: { kind: "realm", id: "gulch", x: 384, y: 44, yaw: 0 },
  hovel: { kind: "realm", id: "hovel", x: 104, y: 44, yaw: 0 },
  cliff: { kind: "realm", id: "cliff", x: 200, y: 108, yaw: 0, flush: true },
};

export interface Realm extends Plan {
  readonly id: RealmId;
  /** Its south-west corner on the plane is (ox, 0). */
  readonly ox: number;
  /** How far each of its changes has got, to 1. */
  readonly far: Map<string, number>;
  /** What in it cannot be walked through, besides the stone. */
  readonly posts: ReadonlyArray<{ x: number; y: number; solid: number }>;
  /** Its plan, by the size of the squares, until something in it changes. */
  readonly plans: Map<number, string[]>;
}

/** A point of a place, on the plane. */
export function placeIn(id: RealmId, x: number, y: number): { x: number; y: number } {
  return { x: REALMS_X + IDS.indexOf(id) * APART + x, y };
}

const built = new Map<RealmId, Realm>();

export function realm(id: RealmId): Realm {
  let r = built.get(id);
  if (!r) {
    const { x: ox } = placeIn(id, 0, 0);
    const plan = BUILD[id]();
    for (const change of plan.changes) change.set(plan.chamber, 0);
    const shift = <T extends { x: number }>(all: readonly T[]) => all.map((one) => ({ ...one, x: one.x + ox }));
    const props = shift<Billboard>(plan.props);
    const actors = shift<Actor>(plan.actors);
    r = {
      ...plan, id, ox, props, actors, far: new Map(), plans: new Map(),
      posts: [...props, ...actors].flatMap((p) => (p.solid ? [{ x: p.x, y: p.y, solid: p.solid }] : [])),
      down: plan.down && { x: plan.down.x + ox, y: plan.down.y },
      leapt: plan.leapt?.map((p) => ({ x: p.x + ox, y: p.y })),
      ways: plan.ways.map((w): Way => ({ ...w, x0: w.x0 + ox, x1: w.x1 + ox })),
    };
    built.set(id, r);
  }
  return r;
}

/** Which of them a point on the plane is in, without going to look at it; or null for the moor. */
export const whichRealm = (x: number): RealmId | null => (x < REALMS_X - 100 ? null : (IDS[Math.floor((x - REALMS_X) / APART)] ?? null));

/** Which of them a point on the plane is in, or null for the moor. */
export function realmAt(x: number): Realm | null {
  const id = whichRealm(x);
  return id && realm(id);
}

/** Bring what can change in it on toward what has been done, by `dt` of its time. */
export function settle(r: Realm, done: (id: string) => boolean, dt = Infinity): void {
  for (const change of r.changes) {
    const was = r.far.get(change.id) ?? 0;
    const want = done(change.id) ? 1 : 0;
    if (was === want) continue;
    const by = dt / change.takes;
    const now = was + Math.max(-by, Math.min(by, want - was));
    change.set(r.chamber, now);
    r.far.set(change.id, now);
    r.plans.clear();
  }
}

/** It drawn small: the ways out of it marked X, and what is molten ~. */
export function planOf(r: Realm, cell: number): readonly string[] {
  let rows = r.plans.get(cell);
  if (!rows) {
    rows = r.chamber.plan(cell).map((row, cy) =>
      [...row].map((ch, cx) => {
        const x = (cx + 0.5) * cell + r.ox;
        const y = (cy + 0.5) * cell;
        const on = (w: Way) => x + cell / 2 > w.x0 && x - cell / 2 < w.x1 && y + cell / 2 > w.y0 && y - cell / 2 < w.y1;
        if (ch !== ".") return ch;
        if (r.ways.some(on)) return "X";
        return r.chamber.skin[r.chamber.at(x - r.ox, y)] === LAVA ? "~" : ch;
      }).join(""),
    );
    r.plans.set(cell, rows);
  }
  return rows;
}

/** The way she is standing in, if it is one. */
export const wayAt = (r: Realm, x: number, y: number): Way | undefined =>
  r.ways.find((w) => x > w.x0 && x < w.x1 && y > w.y0 && y < w.y1);

/** The plane's own coordinates for wherever a passage comes out, if it is in one of these. */
export function landing(to: Passage): CameraState {
  if (to.kind === "moor") return { x: to.x, y: to.y, yaw: to.yaw };
  const at = placeIn(to.id, to.x, to.y);
  return { ...at, yaw: to.yaw, elev: floorIn(realm(to.id), at.x, at.y) };
}

/** A place in one that stands up on the moor, as a place on that. */
export function onMoor(r: Realm, at: { x: number; y: number }): { x: number; y: number } {
  const over = r.over?.();
  return over ? { x: at.x - r.ox + over.x, y: at.y + over.y } : { x: at.x, y: at.y };
}
/** And a place on the moor, as one in it. */
export function offMoor(r: Realm, at: { x: number; y: number }): { x: number; y: number } {
  const over = r.over?.();
  return over ? { x: at.x - over.x + r.ox, y: at.y - over.y } : { x: at.x, y: at.y };
}

/** Where on the moor she is, if she is up on it; or where the way in to it is, for whatever has to be put on a map of that. */
export function overhead(x: number, y: number): { x: number; y: number } {
  const id = whichRealm(x);
  if (id && realm(id).over) return onMoor(realm(id), { x, y });
  return id ? DOORSTEPS[first(id)] ?? { x, y } : { x, y };
}

/** What each of them is reached through; none of them has more than the one way to it. */
const THROUGH: Readonly<Record<RealmId, RealmId | null>> = {
  keep: null, roof: "keep", under: "keep", tower: null, loft: "tower", summit: "loft", heavens: "summit",
  gulch: null, maze: "gulch", trolls: "gulch", chasm: "trolls", hovel: null, cliff: null, boughs: null,
};
/** The one with a door on the moor that it is reached through in the end, and where that door is. */
const first = (id: RealmId): RealmId => {
  const next = THROUGH[id];
  return next ? first(next) : id;
};
const DOORSTEPS: Partial<Record<RealmId, { x: number; y: number }>> = {
  keep: KEEP_DOORSTEP, tower: TOWER_DOORSTEP, gulch: GULCH_DOORSTEP, hovel: HOVEL_DOORSTEP, cliff: CLIFF_DOORSTEP, boughs: LADDER_FOOT,
};
const wayTo = (id: RealmId | null): readonly (RealmId | null)[] => (id === null ? [null] : [...wayTo(THROUGH[id]), id]);

/** From somewhere in `r`, the place to make for next to get to a place on the plane: itself, or a way out. */
export function toward(r: Realm, x: number, y: number): { x: number; y: number } {
  const there = whichRealm(x);
  if (there === r.id) return { x, y };
  if (r.down) return r.down;
  const on = wayTo(there);
  const at = on.indexOf(r.id);
  const back = there === null && r.ways.some((w) => w.to.kind === "moor") ? null : THROUGH[r.id];
  const next = at >= 0 ? on[at + 1] : back;
  const way = r.ways.find((w) => (w.to.kind === "moor" ? null : w.to.id) === next);
  return way ? { x: (way.x0 + way.x1) / 2, y: (way.y0 + way.y1) / 2 } : { x, y };
}

/**
 * Where a move that starts in one of them ends. A long stride is taken as short
 * ones, or it could carry her over into a corner that no short one leads out of.
 */
export function walkIn(r: Realm, fromX: number, fromY: number, toX: number, toY: number): { x: number; y: number } {
  const n = Math.max(1, Math.ceil(Math.hypot(toX - fromX, toY - fromY) / PACE));
  let at = { x: fromX, y: fromY };
  for (let k = 0; k < n; k++) at = pace(r, at.x, at.y, at.x + (toX - fromX) / n, at.y + (toY - fromY) / n);
  return at;
}
const PACE = 1.4;
function pace(r: Realm, fromX: number, fromY: number, toX: number, toY: number): { x: number; y: number } {
  const at = r.chamber.walk(fromX - r.ox, fromY, toX - r.ox, toY);
  const to = { x: at.x + r.ox, y: at.y };
  for (const p of r.posts) {
    const reach = p.solid + BODY;
    const d = Math.hypot(to.x - p.x, to.y - p.y);
    if (d >= reach || d >= Math.hypot(fromX - p.x, fromY - p.y)) continue;
    // Round it, if that is not into a wall.
    const out = d < 0.01 ? 0 : reach / d;
    const by = r.chamber.walk(fromX - r.ox, fromY, p.x + (to.x - p.x) * out - r.ox, p.y + (to.y - p.y) * out);
    return Math.hypot(by.x + r.ox - p.x, by.y - p.y) >= reach - 0.5 ? { x: by.x + r.ox, y: by.y } : { x: fromX, y: fromY };
  }
  return to;
}
/** How far from the middle of a post she has to keep, beyond the post. */
const BODY = 7;

export const floorIn = (r: Realm, x: number, y: number): number => r.chamber.heightAt(x - r.ox, y);

/** The view brought in off the wall behind her, still on the plane. */
export function eyeIn(r: Realm, cam: CameraState): CameraState {
  const c: Chamber = r.chamber;
  const over = r.over?.();
  // Off the edge of a place on the moor, what is round her is that.
  if (over && !over.part && c.under(cam.x - r.ox, cam.y, SOLID) === null) return offRock(c, cam, cam.x - r.ox, cam.y);
  const local = drawnIn(c, { ...cam, x: cam.x - r.ox });
  return { ...local, x: local.x + r.ox };
}

/** The same for somebody on the moor with her back to the cliff. */
export function eyeByCliff(cam: CameraState): CameraState {
  const r = realm("cliff");
  const c = r.chamber;
  const at = offMoor(r, cam);
  const [x, y] = [at.x - r.ox, at.y];
  return x < -CLOSE || y < -CLOSE || x > c.w * GRAIN + CLOSE || y > c.h * GRAIN + CLOSE ? cam : offRock(c, cam, x, y);
}
const CLOSE = 50;

/** The view from (x, y) in there brought in off any rock that is behind it, there being only more moor off the edges. */
function offRock(c: Chamber, cam: CameraState, x: number, y: number): CameraState {
  const { ex, ey } = eyeOf(cam);
  const z = eyeHeight(cam);
  const [dx, dy] = [ex - cam.x, ey - cam.y];
  for (let q = 0; q <= 1.16; q += 0.04) {
    const i = c.at(x + dx * q, y + dy * q);
    if (i < 0 || c.floor[i] <= z) continue;
    const back = Math.max(0.1, q - 0.2) - 1;
    return { ...cam, x: cam.x + dx * back, y: cam.y + dy * back };
  }
  return cam;
}

/** One that stands up on the moor, as it is seen from there: a thing among other things. */
export function drawAmong(s: Screen, r: Realm, cam: CameraState, t: number): void {
  dress(r.inks, t, 0);
  drawChamber(s, r.chamber, { ...cam, ...offMoor(r, cam), x: offMoor(r, cam).x - r.ox }, r.beyond, t, 0, true);
}

/** The stone of it, and what is round it. */
export function drawRealm(s: Screen, r: Realm, cam: CameraState, t: number): void {
  const local = { ...cam, x: cam.x - r.ox };
  if (r.round) {
    const { fx, fy } = forward(local.yaw);
    const { ex, ey } = eyeOf(local);
    const eye = eyeHeight(local);
    for (let sx = 0; sx < SCREEN_W; sx++) {
      const k = (sx + 0.5 - 128) / FOCAL;
      r.round(s, sx, 0, HUD_TOP, { ex, ey, eye, dx: fx + fy * k, dy: fy - fx * k, t });
    }
  }
  dress(r.inks, t, r.haze);
  drawChamber(s, r.chamber, local, r.beyond, t, r.thick);
}
