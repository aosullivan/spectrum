// Places made of heights.
//
// interior.ts knows a room as squares that are wall or floor, which is a plan
// and not a building: nothing in it can be climbed, looked down from or walked
// under. Here every square, eight units across, has a floor at some height and
// a ceiling at some other, and the picture is made by walking a ray out from
// the eye for each column and drawing what it crosses: the floor it passes
// over, the face of each rise, the underside of each arch. A stair is then
// only floors at rising heights, a doorway a low ceiling in a thick wall, a
// window one that lets on to somewhere else, and all of them have insides.
//
// What it is all made of is skins.ts; the places themselves are in realms.ts.

import { FOCAL, eyeHeight, eyeOf, forward, type CameraState } from "@/lib/rpg/projection";
import { HORIZON, HUD_TOP, SCREEN_W, type Screen } from "@/lib/rpg/screen";
import { OUT, paintBand, paintFace, type Skin } from "@/lib/rpg/skins";

/** World units to a square. */
export const GRAIN = 8;
/** A floor nobody gets over, the lack of a ceiling, and the lack of a floor. */
export const SOLID = 1e5;
export const OPEN = 1e5;
export const NONE = -1e5;
/** How much of a rise she takes in her stride, and how much of a drop. */
const STRIDE = 10;
const DROP = 12;
const HEADROOM = 34;
/** In the air: how tall she is, and how far short of the top of a thing a foot can be and still get on to it. */
const TALL = 30;
const LIP = 5;
const FAR = 1240;

/** The underside of an arch or a vault. */
export interface Bend {
  /** The way it curves across: an arch over a passage running north curves in x. */
  across: "x" | "y";
  mid: number;
  half: number;
  spring: number;
  rise: number;
  pointed: boolean;
  /** Not curved but leaning, from one side to the other: over a stair. */
  lean?: boolean;
}

/** Something burning, or that shines as if it were. */
export interface Lamp {
  x: number;
  y: number;
  z: number;
  reach: number;
  /** Of 1, for the ones that are less than a torch. */
  power?: number;
}

export function bendAt(b: Bend, x: number, y: number): number {
  if (b.lean) return b.spring + b.rise * Math.max(0, Math.min(1, ((b.across === "x" ? x : y) - b.mid) / b.half / 2 + 0.5));
  const q = Math.min(1, Math.abs((b.across === "x" ? x : y) - b.mid) / b.half);
  return b.spring + b.rise * (b.pointed ? (1 - q) * (1 + q * 0.62) : Math.sqrt(1 - q * q));
}

/** An opening's surround, for the wall it is cut through. */
export interface Trim {
  bend: Bend;
  base: number;
}

interface Stuff {
  floor?: number;
  ceil?: number;
  /** Where the stone over the ceiling leaves off, if there is sky above it. */
  cap?: number;
  /** What the floor is, what the walls round it are, and what is overhead. */
  skin?: Skin;
  face?: Skin;
  lid?: Skin;
}

export class Chamber {
  readonly w: number;
  readonly h: number;
  readonly floor: Float32Array;
  readonly ceil: Float32Array;
  readonly cap: Float32Array;
  readonly skin: Uint8Array;
  readonly face: Uint8Array;
  readonly lid: Uint8Array;
  /** Which of `bends` is overhead, less one; and which of `trims` is round about. */
  readonly bend: Uint8Array;
  readonly trim: Uint8Array;
  readonly bends: Bend[] = [];
  readonly trims: Trim[] = [];
  /** Uneven ground: how far each corner is off its square's own height. */
  readonly bump: Float32Array;
  readonly rough: Uint8Array;
  /** Light as it falls, how high it comes from, and which flame it is mostly. */
  readonly lit: Float32Array;
  readonly high: Float32Array;
  readonly flame: Uint8Array;
  readonly base: number;
  /** What is drawn as rock on a plan, though the sky is over it: ground that is only there to be looked at. */
  bluff: ((i: number) => boolean) | null = null;
  /** Where the ley runs under the floor, for the squares it runs under. */
  vein = 0;
  /** The height of the ground it stands up out of, where that is not its own: every face with nothing before it goes down to there. */
  ground: number | null = null;
  /** The sun is on it: what is under the sky is lit by which way it faces, and not by lamps. */
  sunny = false;

  /** A solid block, `width` by `depth` units, to cut into; `face` is what of. */
  constructor(width: number, depth: number, face: Skin, base: number) {
    this.w = Math.ceil(width / GRAIN);
    this.h = Math.ceil(depth / GRAIN);
    const n = this.w * this.h;
    this.floor = new Float32Array(n).fill(SOLID);
    this.ceil = new Float32Array(n).fill(OPEN);
    this.cap = new Float32Array(n).fill(OPEN);
    this.skin = new Uint8Array(n);
    this.face = new Uint8Array(n).fill(face);
    this.lid = new Uint8Array(n).fill(face);
    this.bend = new Uint8Array(n);
    this.trim = new Uint8Array(n);
    this.bump = new Float32Array((this.w + 1) * (this.h + 1));
    this.rough = new Uint8Array(n);
    this.lit = new Float32Array(n);
    this.high = new Float32Array(n);
    this.flame = new Uint8Array(n);
    this.base = base;
  }

  /** The square at a point, or -1 outside. */
  at(x: number, y: number): number {
    const cx = Math.floor(x / GRAIN);
    const cy = Math.floor(y / GRAIN);
    return cx < 0 || cy < 0 || cx >= this.w || cy >= this.h ? -1 : cy * this.w + cx;
  }

  // ------------------------------------------------------------------ cutting

  /** Every square whose middle is in the box. */
  each(x0: number, y0: number, x1: number, y1: number, f: (i: number, x: number, y: number) => void): void {
    const c0 = Math.max(0, Math.round(Math.min(x0, x1) / GRAIN));
    const c1 = Math.min(this.w, Math.round(Math.max(x0, x1) / GRAIN));
    const r0 = Math.max(0, Math.round(Math.min(y0, y1) / GRAIN));
    const r1 = Math.min(this.h, Math.round(Math.max(y0, y1) / GRAIN));
    for (let r = r0; r < r1; r++) {
      for (let c = c0; c < c1; c++) f(r * this.w + c, (c + 0.5) * GRAIN, (r + 0.5) * GRAIN);
    }
  }

  private lay(i: number, s: Stuff): void {
    if (s.floor !== undefined) this.floor[i] = s.floor;
    if (s.ceil !== undefined) this.ceil[i] = s.ceil;
    if (s.cap !== undefined) this.cap[i] = s.cap;
    if (s.skin !== undefined) this.skin[i] = s.skin;
    if (s.face !== undefined) this.face[i] = s.face;
    if (s.lid !== undefined) this.lid[i] = s.lid;
  }

  /** Clear a box, and floor and roof it. */
  room(x0: number, y0: number, x1: number, y1: number, s: Stuff): this {
    this.each(x0, y0, x1, y1, (i) => {
      this.lay(i, s);
      this.bend[i] = 0;
    });
    return this;
  }

  /** The same, round. */
  round(x: number, y: number, r: number, s: Stuff): this {
    this.each(x - r, y - r, x + r, y + r, (i, cx, cy) => {
      if (Math.hypot(cx - x, cy - y) < r) this.lay(i, s);
    });
    return this;
  }

  /** A flight, rising toward `to`. Overhead keeps pace with it if `clear` is given. */
  stair(
    x0: number, y0: number, x1: number, y1: number,
    to: "north" | "south" | "east" | "west",
    low: number, high: number, s: Stuff = {}, clear?: number, tread = 1,
  ): this {
    const up = to === "north" || to === "south";
    const back = to === "south" || to === "west";
    const [a, b] = up ? [Math.min(y0, y1), Math.max(y0, y1)] : [Math.min(x0, x1), Math.max(x0, x1)];
    const n = Math.round((b - a) / GRAIN);
    this.each(x0, y0, x1, y1, (i, x, y) => {
      let k = Math.floor(((up ? y : x) - a) / GRAIN);
      if (back) k = n - 1 - k;
      const floor = low + ((high - low) * (Math.floor(k / tread) + 1) * tread) / n;
      this.lay(i, { ...s, floor, ...(clear === undefined ? {} : { ceil: floor + clear }) });
      if (clear !== undefined) this.bend[i] = this.bends.length + 1;
    });
    if (clear !== undefined) {
      const [from, by] = back ? [high, low - high] : [low, high - low];
      this.bends.push({ across: up ? "y" : "x", mid: (a + b) / 2, half: (b - a) / 2, spring: from + clear, rise: by, pointed: false, lean: true });
    }
    return this;
  }

  /** An arched way through a wall: `x`, `y` is the middle of its near mouth. */
  arch(o: {
    x: number; y: number; to: "north" | "south" | "east" | "west"; half: number; deep: number;
    base: number; spring: number; rise: number; pointed?: boolean; plain?: boolean; stuff?: Stuff;
  }): this {
    const ns = o.to === "north" || o.to === "south";
    const sign = o.to === "north" || o.to === "east" ? 1 : -1;
    const bend: Bend = {
      across: ns ? "x" : "y", mid: ns ? o.x : o.y, half: o.half,
      spring: o.base + o.spring, rise: o.rise, pointed: o.pointed ?? false,
    };
    this.bends.push(bend);
    const id = this.bends.length;
    const far = (ns ? o.y : o.x) + sign * o.deep;
    const [x0, x1, y0, y1] = ns ? [o.x - o.half, o.x + o.half, o.y, far] : [o.x, far, o.y - o.half, o.y + o.half];
    this.each(x0, y0, x1, y1, (i) => {
      this.lay(i, { floor: o.base, ceil: o.base + o.spring + o.rise, ...o.stuff });
      this.bend[i] = id;
    });
    if (o.plain) return this;
    this.trims.push({ bend, base: o.base });
    const t = this.trims.length;
    const m = GRAIN;
    this.each(ns ? x0 - m : x0, ns ? y0 : y0 - m, ns ? x1 + m : x1, ns ? y1 : y1 + m, (i) => {
      this.trim[i] = t;
    });
    return this;
  }

  /** A curved ceiling over what is already there. */
  vault(x0: number, y0: number, x1: number, y1: number, across: "x" | "y", spring: number, rise: number, pointed = false): this {
    const [a, b] = across === "x" ? [x0, x1] : [y0, y1];
    this.bends.push({ across, mid: (a + b) / 2, half: Math.abs(b - a) / 2, spring, rise, pointed });
    const id = this.bends.length;
    this.each(x0, y0, x1, y1, (i) => {
      if (this.floor[i] < SOLID) this.bend[i] = id;
    });
    return this;
  }

  /** Bring the floor of a box up, or down, to a height: a plinth, a pier, a pit. */
  block(x0: number, y0: number, x1: number, y1: number, floor: number, s: Stuff = {}): this {
    this.each(x0, y0, x1, y1, (i) => this.lay(i, { ...s, floor }));
    return this;
  }

  /** Ground nobody levelled. `by` is how far off, at a corner. */
  roughen(x0: number, y0: number, x1: number, y1: number, by: (x: number, y: number) => number): this {
    this.each(x0, y0, x1, y1, (i) => {
      this.rough[i] = 1;
      const c = i % this.w;
      const r = (i - c) / this.w;
      for (const [dx, dy] of [[0, 0], [1, 0], [0, 1], [1, 1]]) {
        this.bump[(r + dy) * (this.w + 1) + c + dx] = by((c + dx) * GRAIN, (r + dy) * GRAIN);
      }
    });
    return this;
  }

  // ------------------------------------------------------------------ asking

  floorAt(i: number, x: number, y: number): number {
    const f = this.floor[i];
    if (this.rough[i] === 0 || f >= SOLID || f <= NONE) return f;
    const c = i % this.w;
    const r = (i - c) / this.w;
    const u = Math.max(0, Math.min(1, x / GRAIN - c));
    const v = Math.max(0, Math.min(1, y / GRAIN - r));
    const at = r * (this.w + 1) + c;
    const b = this.bump;
    const up = at + this.w + 1;
    return f + (b[at] * (1 - u) + b[at + 1] * u) * (1 - v) + (b[up] * (1 - u) + b[up + 1] * u) * v;
  }

  /** How ground that is not level takes the light: 1 where it is. */
  slopeAt(i: number, x: number, y: number): number {
    if (this.rough[i] === 0) return 1;
    const c = i % this.w;
    const r = (i - c) / this.w;
    const at = r * (this.w + 1) + c;
    const b = this.bump;
    const up = at + this.w + 1;
    const u = x / GRAIN - c;
    const v = y / GRAIN - r;
    const east = (b[at + 1] - b[at]) * (1 - v) + (b[up + 1] - b[up]) * v;
    const north = (b[up] - b[at]) * (1 - u) + (b[up + 1] - b[at + 1]) * u;
    return Math.max(0.5, Math.min(1.5, 1 - east * 0.05 - north * 0.09));
  }

  ceilAt(i: number, x: number, y: number): number {
    const b = this.bend[i];
    return b === 0 ? this.ceil[i] : bendAt(this.bends[b - 1], x, y);
  }

  /** How high the floor is under a point: the last place she could stand, if none. */
  heightAt(x: number, y: number): number {
    const i = this.at(x, y);
    if (i < 0) return this.base;
    const f = this.floorAt(i, x, y);
    return f >= SOLID || f <= NONE ? this.base : f;
  }

  /** Whether something `r` across, standing at `from`, may put itself at a point. */
  private bars(x: number, y: number, r: number, from: number): boolean {
    // Not the corners only: a post is thin enough to stand between them.
    for (let k = 0; k < 9; k++) {
      const px = x + ((k % 3) - 1) * r;
      const py = y + (Math.floor(k / 3) - 1) * r;
      const i = this.at(px, py);
      if (i < 0) return true;
      const f = this.floorAt(i, px, py);
      if (f - from > STRIDE || from - f > DROP || this.ceil[i] - f < HEADROOM) return true;
    }
    return false;
  }

  /** Slide a move along whatever is in the way of it. */
  walk(fromX: number, fromY: number, toX: number, toY: number, r = 7): { x: number; y: number } {
    const from = this.heightAt(fromX, fromY);
    if (this.bars(fromX, fromY, r, from)) {
      // Caught on something already: let go of it, but not over an edge.
      const i = this.at(toX, toY);
      return i >= 0 && Math.abs(this.floorAt(i, toX, toY) - from) <= STRIDE ? { x: toX, y: toY } : { x: fromX, y: fromY };
    }
    if (!this.bars(toX, toY, r, from)) return { x: toX, y: toY };
    if (!this.bars(toX, fromY, r, from)) return { x: toX, y: fromY };
    if (!this.bars(fromX, toY, r, from)) return { x: fromX, y: toY };
    return { x: fromX, y: fromY };
  }

  /** Whether somebody `r` across can be there with their feet at `z`, and nothing need be under them. */
  fits(x: number, y: number, z: number, r = 6): boolean {
    for (let k = 0; k < 9; k++) {
      const px = x + ((k % 3) - 1) * r;
      const py = y + (Math.floor(k / 3) - 1) * r;
      const i = this.at(px, py);
      if (i < 0 || this.floorAt(i, px, py) > z + LIP || this.ceilAt(i, px, py) < z + TALL) return false;
      // Rock that is only there to be looked at is not there to be got up on to.
      if (this.ground === null && this.bluff?.(i)) return false;
    }
    return true;
  }

  /** Slide a move made in the air at height `z` along whatever is in the way of it. */
  fly(fromX: number, fromY: number, toX: number, toY: number, z: number, r = 6): { x: number; y: number } {
    if (this.fits(toX, toY, z, r)) return { x: toX, y: toY };
    if (this.fits(toX, fromY, z, r)) return { x: toX, y: fromY };
    if (this.fits(fromX, toY, z, r)) return { x: fromX, y: toY };
    return { x: fromX, y: fromY };
  }

  /** What there is under a point to come down on from `z`, or null for nothing at all. */
  under(x: number, y: number, z: number): number | null {
    const i = this.at(x, y);
    const f = i < 0 ? NONE : this.floorAt(i, x, y);
    return f > NONE && f <= z + LIP ? f : null;
  }

  /** And what there is over it to hit her head on. */
  lidOver(x: number, y: number, z: number): number {
    const i = this.at(x, y);
    const c = i < 0 ? OPEN : this.ceilAt(i, x, y);
    return c > z ? c : OPEN;
  }

  /** How far a line from one height to another gets, of 1, before stone. */
  sight(x0: number, y0: number, z0: number, x1: number, y1: number, z1: number): number {
    const d = Math.hypot(x1 - x0, y1 - y0);
    const n = Math.max(1, Math.ceil(d / 4));
    for (let k = 1; k <= n; k++) {
      const q = k / n;
      const i = this.at(x0 + (x1 - x0) * q, y0 + (y1 - y0) * q);
      if (i < 0) return (k - 1) / n;
      const z = z0 + (z1 - z0) * q;
      if (this.floor[i] > z || this.ceil[i] < z) return (k - 1) / n;
    }
    return 1;
  }

  // ------------------------------------------------------------------ light

  /** Let the light of every lamp fall where it can, once, before anyone looks. */
  bake(lamps: readonly Lamp[], ambient: (x: number, y: number) => number): void {
    this.lit.fill(0);
    lamps.forEach((l, k) => {
      const r = l.reach;
      this.each(l.x - r, l.y - r, l.x + r, l.y + r, (i, x, y) => {
        if (this.floor[i] >= SOLID) return;
        const d = Math.hypot(x - l.x, y - l.y, (Math.max(this.floor[i], l.z - 90) - l.z) * 0.6);
        if (d >= r) return;
        if (this.sight(l.x, l.y, l.z, x, y, Math.max(this.floor[i], NONE + 1) + 6) < 1 - 9 / Math.max(9, d)) return;
        const q = 1 - d / r;
        const add = q * q * (l.power ?? 1);
        const was = this.lit[i];
        this.lit[i] = was + add;
        this.high[i] = (this.high[i] * was + l.z * add) / (was + add);
        if (add > was) this.flame[i] = k & 7;
      });
    });
    this.each(0, 0, this.w * GRAIN, this.h * GRAIN, (i, x, y) => {
      if (this.floor[i] < SOLID) this.lit[i] += ambient(x, y);
    });
    // Stone is as bright as the best of what is beside it, and a little less,
    // which leaves the foot of every wall in its own shade.
    const was = this.lit.slice();
    for (let i = 0; i < was.length; i++) {
      if (this.floor[i] < SOLID) continue;
      let best = 0;
      for (const j of [i - 1, i + 1, i - this.w, i + this.w]) {
        if (j >= 0 && j < was.length && this.floor[j] < SOLID && was[j] > best) {
          best = was[j];
          this.high[i] = this.high[j];
          this.flame[i] = this.flame[j];
        }
      }
      this.lit[i] = best * 0.74;
    }
  }

  /** Light at a point, smoothed between squares. */
  lightAt(x: number, y: number): number {
    const u = x / GRAIN - 0.5;
    const v = y / GRAIN - 0.5;
    const c = Math.max(0, Math.min(this.w - 2, Math.floor(u)));
    const r = Math.max(0, Math.min(this.h - 2, Math.floor(v)));
    const fu = Math.max(0, Math.min(1, u - c));
    const fv = Math.max(0, Math.min(1, v - r));
    const i = r * this.w + c;
    const l = this.lit;
    return (l[i] * (1 - fu) + l[i + 1] * fu) * (1 - fv) + (l[i + this.w] * (1 - fu) + l[i + this.w + 1] * fu) * fv;
  }

  /** It as she would find it drawn on a plan: a square for every `cell` units. */
  plan(cell: number): string[] {
    const rows: string[] = [];
    const n = cell / GRAIN;
    for (let r = 0; r < this.h; r += n) {
      let row = "";
      for (let c = 0; c < this.w; c += n) {
        let free = 0;
        for (let dy = 0; dy < n; dy++) {
          for (let dx = 0; dx < n; dx++) {
            const i = (r + dy) * this.w + c + dx;
            if (r + dy < this.h && c + dx < this.w && this.floor[i] < SOLID && this.floor[i] > NONE && !this.bluff?.(i)) free++;
          }
        }
        row += free * 3 > n * n ? "." : "#";
      }
      rows.push(row);
    }
    return rows;
  }
}

// ------------------------------------------------------------------- the eye

/**
 * The view with the eye brought in off whatever is behind her. It stands a
 * fixed way back, and in a passage that is often inside the wall.
 */
export function drawnIn(c: Chamber, cam: CameraState): CameraState {
  const { ex, ey } = eyeOf(cam);
  const z = eyeHeight(cam);
  const dx = ex - cam.x;
  const dy = ey - cam.y;
  const free = c.sight(cam.x, cam.y, z, ex + dx * 0.16, ey + dy * 0.16, z) * 1.16 - 0.16;
  if (free >= 1) return cam;
  const q = Math.max(0.1, free);
  return { ...cam, x: cam.x + dx * (q - 1), y: cam.y + dy * (q - 1) };
}

/** What is to be seen where the place leaves off: rows y0 to y1 of a column. */
export type Beyond = (s: Screen, sx: number, y0: number, y1: number, ray: Ray) => void;
export interface Ray {
  ex: number;
  ey: number;
  eye: number;
  dx: number;
  dy: number;
  t: number;
}

/**
 * Draw it. Rows the place does not reach are left as they were, and what is
 * drawn has its distance written down, so whatever stands in it is hidden by
 * what it stands behind. `among` is when it is one thing on ground that has
 * been drawn already, and so may be hidden by that.
 */
export function drawChamber(s: Screen, c: Chamber, cam: CameraState, beyond: Beyond, t: number, thick = 0, among = false): Float32Array {
  const { fx, fy } = forward(cam.yaw);
  const { ex, ey } = eyeOf(cam);
  const eye = eyeHeight(cam);
  const zs = (among && s.groundZ) || s.acquireGroundZ();
  if (!among) s.groundSlack = 5;
  const [wide, deep] = [c.w * GRAIN, c.h * GRAIN];
  const depth = new Float32Array(SCREEN_W).fill(Infinity);
  const ray: Ray = { ex, ey, eye, dx: 0, dy: 0, t };
  const row = (h: number, z: number) => Math.ceil(HORIZON + ((eye - h) * FOCAL) / z - 0.5);

  for (let sx = 0; sx < SCREEN_W; sx++) {
    const k = (sx + 0.5 - 128) / FOCAL;
    const dx = fx + fy * k;
    const dy = fy - fx * k;
    ray.dx = dx;
    ray.dy = dy;
    // Where the look comes into it, if it begins outside.
    let z0 = 0;
    if (among && (ex < 0 || ey < 0 || ex >= wide || ey >= deep)) {
      const [ax, bx] = dx === 0 ? (ex < 0 || ex >= wide ? [Infinity, Infinity] : [-Infinity, Infinity]) : [-ex / dx, (wide - ex) / dx];
      const [ay, by] = dy === 0 ? (ey < 0 || ey >= deep ? [Infinity, Infinity] : [-Infinity, Infinity]) : [-ey / dy, (deep - ey) / dy];
      z0 = Math.max(Math.min(ax, bx), Math.min(ay, by));
      if (z0 < 0 || z0 > FAR || z0 >= Math.min(Math.max(ax, bx), Math.max(ay, by))) continue;
      z0 += 0.01;
    }
    let cx = Math.floor((ex + dx * z0) / GRAIN);
    let cy = Math.floor((ey + dy * z0) / GRAIN);
    const sX = dx < 0 ? -1 : 1;
    const sY = dy < 0 ? -1 : 1;
    const dX = dx === 0 ? Infinity : GRAIN / Math.abs(dx);
    const dY = dy === 0 ? Infinity : GRAIN / Math.abs(dy);
    let tX = dx === 0 ? Infinity : ((dx < 0 ? ex - cx * GRAIN : (cx + 1) * GRAIN - ex)) / Math.abs(dx);
    let tY = dy === 0 ? Infinity : ((dy < 0 ? ey - cy * GRAIN : (cy + 1) * GRAIN - ey)) / Math.abs(dy);
    let yt = 0;
    let yb = HUD_TOP;
    let i = cx < 0 || cy < 0 || cx >= c.w || cy >= c.h ? -1 : cy * c.w + cx;
    // Begun inside the stone: nothing to see until it is out.
    let buried = i >= 0 && (c.floor[i] > eye || c.ceil[i] < eye);
    // Begun on the doorstep, looking in: that is not the view from the door.
    let step = i >= 0 && c.skin[i] === OUT;
    for (let guard = 0; guard < 340 && yt < yb; guard++) {
      const side = tX < tY ? 0 : 1;
      const zn = side === 0 ? tX : tY;
      if (zn > FAR) break;
      const xn = ex + dx * zn;
      const yn = ey + dy * zn;
      let f = NONE;
      let top = OPEN;
      if (i >= 0 && !buried) {
        f = c.floorAt(i, xn, yn);
        top = c.ceilAt(i, xn, yn);
        if (f > NONE && f < SOLID) {
          const y = row(f, zn);
          if (y < yb && zn > 0.5) {
            paintBand(s, zs, c, i, ray, sx, Math.max(yt, y), yb, f, z0, zn, true);
            yb = Math.max(yt, y);
          }
        }
        if (top < OPEN) {
          const y = row(top, zn);
          if (y > yt && zn > 0.5) {
            paintBand(s, zs, c, i, ray, sx, yt, Math.min(yb, y), top, z0, zn, false);
            yt = Math.min(yb, y);
          }
        }
      }
      if (side === 0) {
        tX += dX;
        cx += sX;
      } else {
        tY += dY;
        cy += sY;
      }
      z0 = zn;
      const j = cx < 0 || cy < 0 || cx >= c.w || cy >= c.h ? -1 : cy * c.w + cx;
      if (j < 0) break;
      if (buried) {
        const g = c.floorAt(j, xn, yn);
        const d = c.ceilAt(j, xn, yn);
        buried = g > eye || d < eye;
        i = j;
        continue;
      }
      step = step && c.skin[j] === OUT;
      if (!step && c.skin[j] === OUT && c.floor[j] < SOLID) {
        beyond(s, sx, yt, yb, ray);
        yt = yb;
        break;
      }
      const g = c.floorAt(j, xn, yn);
      if (g > f) {
        const y = Math.max(yt, g >= SOLID ? yt : row(g, zn));
        if (y < yb) {
          const foot = f > NONE ? f : (c.ground ?? g - thick);
          const under = f > NONE ? yb : Math.min(yb, row(foot, zn));
          paintFace(s, zs, c, j, i, side, side === 0 ? yn : xn, zn, ray, sx, y, under, foot, g, false);
          yb = y;
        }
        if (g >= SOLID) {
          depth[sx] = zn;
          break;
        }
      }
      const d = c.ceilAt(j, xn, yn);
      if (d < top) {
        const y = Math.min(yb, row(d, zn));
        if (y > yt) {
          // What is over a doorway that stands in the open is only sky.
          const cap = Math.min(top, c.cap[j]);
          paintFace(s, zs, c, j, i, side, side === 0 ? yn : xn, zn, ray, sx, cap < OPEN ? Math.max(yt, Math.min(y, row(cap, zn))) : yt, y, d, cap, true);
          yt = y;
        }
      }
      i = j;
    }
  }
  return depth;
}
