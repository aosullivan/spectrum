// What lies between one land and the next, and where it can be crossed; and
// what lies round all of them, which cannot be.
//
// The moor has a river down its west side, a river of fire down its east, a
// wall of mountains to the north and a gorge to the south. Each is a line with
// a width to it and a few crossings. Past the lands there is sea, or cliffs,
// and south of the desert a storm (storm.ts) that nobody gets through.
//
// Only the shape of it. Whoever paints the ground (brink.ts), lifts it
// (terrain.ts), walks on it (world.ts) or draws a map of it asks here.

import { noise } from "@/lib/rpg/dither";
import { hash } from "@/lib/rpg/screen";

interface Spot {
  readonly x: number;
  readonly y: number;
}
type Point = readonly [x: number, y: number];
export type Outer = "mire" | "waste" | "fells" | "desert";
export type Bar = "river" | "fire" | "ridge" | "gorge";

/** A way over, or through. `near` is the end of it that is on the moor. */
export interface Crossing {
  id: string;
  name: string;
  what: "bridge" | "ford" | "arch" | "causeway" | "pass";
  to: Outer;
  near: Spot;
  far: Spot;
  /** Half as wide as it is. */
  w: number;
}

interface Border {
  bar: Bar;
  to: Outer;
  /** Half as wide as it is. */
  half: number;
  line: readonly Point[];
  crossings: readonly Crossing[];
}

/** One that goes straight over at `at`, along (dx, dy), and `reach` to each side of the middle. */
function over(id: string, name: string, what: Crossing["what"], to: Outer, at: Point, dx: number, dy: number, reach: number, w: number): Crossing {
  const n = Math.hypot(dx, dy);
  const [ux, uy] = [(dx / n) * reach, (dy / n) * reach];
  return { id, name, what, to, w, near: { x: at[0] - ux, y: at[1] - uy }, far: { x: at[0] + ux, y: at[1] + uy } };
}

/**
 * The first of each is where the trodden way goes (TRACKS, in lands.ts). The
 * other is for whoever goes looking.
 */
export const BORDERS: readonly Border[] = [
  {
    bar: "river", to: "mire", half: 42,
    line: [[-1770, -260], [-1700, 150], [-1750, 480], [-1690, 840], [-1655, 1259], [-1665, 1600], [-1745, 1950], [-1700, 2350], [-1770, 2720], [-1750, 3000]],
    crossings: [
      over("river-bridge", "THE LONG BRIDGE", "bridge", "mire", [-1655, 1259], -492, -52, 60, 17),
      over("river-ford", "THE FORD", "ford", "mire", [-1750, 480], -1, 0, 60, 36),
    ],
  },
  {
    bar: "fire", to: "waste", half: 36,
    line: [[2060, -260], [2150, 200], [2085, 620], [2165, 960], [2130, 1288], [2190, 1650], [2120, 2000], [2200, 2350], [2140, 2700], [2210, 3120]],
    crossings: [
      over("fire-bridge", "THE FIRE BRIDGE", "bridge", "waste", [2130, 1288], 425, 72, 54, 17),
      over("fire-crust", "THE BLACK CAUSEWAY", "causeway", "waste", [2200, 2350], 1, 0, 54, 24),
    ],
  },
  {
    bar: "ridge", to: "fells", half: 125,
    line: [[-2000, 3040], [-1500, 3130], [-1260, 3155], [-900, 3070], [-500, 3110], [-91, 3080], [350, 3125], [760, 3050], [1150, 3090], [1550, 3040], [1950, 3120], [2500, 3080]],
    crossings: [
      over("ridge-pass", "THE PASS", "pass", "fells", [-91, 3080], 97, 377, 142, 36),
      over("ridge-gap", "THE GOAT PASS", "pass", "fells", [1150, 3090], -20, 280, 142, 24),
    ],
  },
  {
    bar: "gorge", to: "desert", half: 48,
    line: [[-2000, -640], [-1500, -765], [-1050, -700], [-620, -760], [-250, -715], [167, -735], [600, -775], [1000, -690], [1450, -765], [2400, -680]],
    crossings: [
      over("gorge-neck", "THE ROCK BRIDGE", "arch", "desert", [167, -735], -21, -297, 66, 21),
      over("gorge-arch", "THE OLD ARCH", "arch", "desert", [-620, -760], 0, -1, 66, 15),
    ],
  },
];
export const CROSSINGS: readonly Crossing[] = BORDERS.flatMap((b) => b.crossings);

/** The lands, each a box with its corners off. They run in under one another. */
const LANDS: ReadonlyArray<readonly [x0: number, y0: number, x1: number, y1: number, r: number]> = [
  [-1715, -760, 2190, 3150, 260],
  [-4450, -60, -1300, 2800, 520],
  [1750, 0, 4850, 3100, 520],
  [-1650, 2650, 1950, 5560, 520],
  [-1450, -3500, 1950, -335, 420],
];
/** North of here the edge is cliffs, and south of it the sea. */
const HEAD_FROM = 2300;
const HEAD_TO = 2560;

/** How far south the storm begins, and how much further it is to where it cannot be walked against. */
export const STORM = { from: -2880, deep: 260 } as const;
export function storminess(x: number, y: number): number {
  if (y > STORM.from || x > 20000) return 0;
  return Math.min(1, (STORM.from - y) / STORM.deep);
}

const clamp = (v: number) => Math.max(0, Math.min(1, v));
function smooth(v: number): number {
  const t = clamp(v);
  return t * t * (3 - 2 * t);
}

/** How far in from the edge of everything a place is, before the edge is roughened. */
function ruled(x: number, y: number): number {
  let best = -9999;
  for (const [x0, y0, x1, y1, r] of LANDS) {
    const qx = Math.abs(x - (x0 + x1) / 2) - (x1 - x0) / 2 + r;
    const qy = Math.abs(y - (y0 + y1) / 2) - (y1 - y0) / 2 + r;
    const out = Math.hypot(Math.max(0, qx), Math.max(0, qy)) + Math.min(0, Math.max(qx, qy)) - r;
    if (-out > best) best = -out;
  }
  return best;
}
/** And after: headlands and bays. */
function ashore(x: number, y: number): number {
  return ruled(x, y) + (noise(hash, x + 5100, y - 330, 300) - 0.5) * 170 + (noise(hash, x - 70, y + 910, 74) - 0.5) * 40;
}
const RAGGED = 105;

interface Leg {
  border: Border;
  ax: number;
  ay: number;
  dx: number;
  dy: number;
  len2: number;
  /** How far along the whole line it begins. */
  from: number;
}
const legsOf = (border: Border): Leg[] => {
  let from = 0;
  return border.line.slice(1).map(([bx, by], i) => {
    const [ax, ay] = border.line[i];
    const leg = { border, ax, ay, dx: bx - ax, dy: by - ay, len2: (bx - ax) ** 2 + (by - ay) ** 2, from };
    from += Math.sqrt(leg.len2);
    return leg;
  });
};
const LEGS = BORDERS.flatMap(legsOf);

/** How far across and along a crossing a place is. */
function against(c: Crossing, x: number, y: number): { along: number; across: number; long: number } {
  const dx = c.far.x - c.near.x;
  const dy = c.far.y - c.near.y;
  const long = Math.hypot(dx, dy);
  const [ux, uy] = [dx / long, dy / long];
  const px = x - c.near.x;
  const py = y - c.near.y;
  return { along: px * ux + py * uy, across: px * uy - py * ux, long };
}

// ------------------------------------------------------------ what is near

/**
 * Asked of every pixel of ground, and nearly always there is nothing: so the
 * country is ruled in squares, and each knows whether there is any point.
 */
const CELL = 128;
const GX = -6000;
const GY = -5000;
const GW = 100;
const GH = 100;
const FEELS = 80;
const cells: (readonly Leg[] | null | undefined)[] = new Array(GW * GH);
const NONE: readonly Leg[] = [];

function legsAt(x: number, y: number): readonly Leg[] | null {
  const i = Math.floor((x - GX) / CELL);
  const j = Math.floor((y - GY) / CELL);
  // Beyond the paper it is all edge.
  if (i < 0 || j < 0 || i >= GW || j >= GH) return x < 20000 - 9000 ? NONE : null;
  const k = j * GW + i;
  const hit = cells[k];
  if (hit !== undefined) return hit;
  const mx = GX + (i + 0.5) * CELL;
  const my = GY + (j + 0.5) * CELL;
  const legs = LEGS.filter((l) => {
    const t = clamp(((mx - l.ax) * l.dx + (my - l.ay) * l.dy) / l.len2);
    return Math.hypot(mx - l.ax - l.dx * t, my - l.ay - l.dy * t) < l.border.half + CELL * 0.71 + FEELS;
  });
  return (cells[k] = legs.length === 0 && ruled(mx, my) > RAGGED + CELL * 0.71 + FEELS ? null : legs);
}

/** Is there anything here that the rest of this file has something to say about? */
export const nearBorder = (x: number, y: number): boolean => legsAt(x, y) !== null;

export interface Here {
  /** How far off the nearest place he cannot go is; less than nothing if this is one. */
  free: number;
  what: Bar | "sea" | "cliff" | null;
  /** Which way that place faces: out of it, to where he can go. */
  nx: number;
  ny: number;
  /** How far along the line of it this is. */
  along: number;
  /** The way over he is on, if he is on one; and where on it. */
  on: Crossing | null;
  at: number;
  across: number;
}
const here: Here = { free: 999, what: null, nx: 0, ny: 0, along: 0, on: null, at: 0, across: 0 };

/** What is about a place. It is the same object every time, so read it and be done. */
export function lookAt(x: number, y: number): Readonly<Here> {
  here.free = 999;
  here.what = null;
  here.on = null;
  const legs = legsAt(x, y);
  if (legs === null) return here;
  let done: Border | null = null;
  for (const l of legs) {
    if (l.border === done) continue;
    done = l.border;
    // The nearest point of the whole line, of those legs of it that are about.
    let far = Infinity;
    let along = 0;
    let nx = 0;
    let ny = 0;
    for (const m of legs) {
      if (m.border !== done) continue;
      const t = clamp(((x - m.ax) * m.dx + (y - m.ay) * m.dy) / m.len2);
      const dx = x - m.ax - m.dx * t;
      const dy = y - m.ay - m.dy * t;
      const d = Math.hypot(dx, dy);
      if (d >= far) continue;
      far = d;
      along = m.from + Math.sqrt(m.len2) * t;
      nx = dx / (d || 1);
      ny = dy / (d || 1);
    }
    let free = far - done.half - rough(done, along);
    for (const c of done.crossings) {
      const p = against(c, x, y);
      if (p.along < -30 || p.along > p.long + 30) continue;
      const room = c.w - Math.abs(p.across);
      if (room > 0) {
        here.on = c;
        here.at = p.along;
        here.across = p.across;
      }
      if (room <= free) continue;
      free = room;
      // Its own sides face in.
      const side = p.across > 0 ? -1 : 1;
      nx = (side * (c.far.y - c.near.y)) / p.long;
      ny = (-side * (c.far.x - c.near.x)) / p.long;
    }
    if (free < here.free) {
      here.free = free;
      here.what = done.bar;
      here.nx = nx;
      here.ny = ny;
      here.along = along;
    }
  }
  // Nobody is out at sea on a bridge.
  if (ruled(x, y) < RAGGED + FEELS) {
    const free = ashore(x, y);
    if (free < here.free) {
      here.free = free;
      here.what = y > (HEAD_FROM + HEAD_TO) / 2 ? "cliff" : "sea";
      here.along = x * 0.7 + y;
      const e = ruled(x, y);
      const nx = ruled(x + 4, y) - e;
      const ny = ruled(x, y + 4) - e;
      const n = Math.hypot(nx, ny) || 1;
      here.nx = nx / n;
      here.ny = ny / n;
      if (free < 0) here.on = null;
    }
  }
  return here;
}

/** No bank is ruled. */
function rough(b: Border, along: number): number {
  const s = b.bar === "ridge" ? 44 : 15;
  return (noise(hash, along, b.half * 9, b.bar === "ridge" ? 88 : 46) - 0.5) * s;
}

/** How near his feet come to the brink of anything. */
const FOOT = 4;
export function barred(x: number, y: number): boolean {
  return legsAt(x, y) !== null && lookAt(x, y).free < FOOT;
}
/** Whether it would stop what flies as well: rock does, and water does not. */
export function walled(x: number, y: number): boolean {
  if (legsAt(x, y) === null) return false;
  const { free, what } = lookAt(x, y);
  return free < FOOT && (what === "ridge" || what === "cliff");
}

/**
 * A step that would have gone over the brink, turned to go along it. The banks
 * lie every way, and a wall that only lets him slide due north or due east
 * would hold him fast at most of them.
 */
export function alongBrink(fromX: number, fromY: number, toX: number, toY: number): Spot {
  let x = toX;
  let y = toY;
  const long = Math.hypot(toX - fromX, toY - fromY);
  for (let i = 0; i < 3 && barred(x, y); i++) {
    const f = lookAt(x, y).free;
    const gx = lookAt(x + 2, y).free - f;
    const gy = lookAt(x, y + 2).free - f;
    const n = Math.hypot(gx, gy);
    if (n < 1e-6) break;
    const push = Math.min(FOOT - f + 0.05, long * 1.5 + 1);
    x += (gx / n) * push;
    y += (gy / n) * push;
  }
  if (barred(x, y)) return { x: fromX, y: fromY };
  // Never further than he was going.
  const went = Math.hypot(x - fromX, y - fromY);
  if (went <= long || went === 0) return { x, y };
  const at = { x: fromX + ((x - fromX) * long) / went, y: fromY + ((y - fromY) * long) / went };
  return barred(at.x, at.y) ? { x: fromX, y: fromY } : at;
}

// ------------------------------------------------------------------- heights

const DEPTHS: Readonly<Record<string, readonly [down: number, over: number]>> = {
  river: [7, 10], fire: [12, 9], gorge: [120, 17], sea: [6, 26],
};
/** How high the rock goes at its highest there. */
function crest(x: number, y: number, what: "ridge" | "cliff"): number {
  const peaks = 1 - Math.abs(noise(hash, x + 330, y * 1.4, what === "ridge" ? 230 : 300) * 2 - 1);
  return (what === "ridge" ? 96 : 128) + peaks * 118 + noise(hash, x, y + 77, 84) * 42;
}

const lift = { keep: 1, add: 0 };
/** What becomes of the lie of the land: how much of its rolling is kept, and what is put on it. */
function worked(x: number, y: number): Readonly<typeof lift> {
  lift.keep = 1;
  lift.add = 0;
  const { free, what, on } = lookAt(x, y);
  if (what === null) return lift;
  lift.keep = smooth((free - 6) / 64);
  if (free >= 0) return lift;
  const deep = -free;
  if (what === "sea" || what === "cliff") {
    // A headland gets up out of the water where the one becomes the other.
    const head = smooth((y - HEAD_FROM) / (HEAD_TO - HEAD_FROM));
    lift.add = head > 0 ? crest(x, y, "cliff") * smooth(deep / 105) * head + crags(x, y, deep) * head : -DEPTHS.sea[0] * smooth(deep / DEPTHS.sea[1]);
  } else if (what === "ridge") {
    lift.add = crest(x, y, "ridge") * smooth(deep / 100) + crags(x, y, deep);
  } else {
    const [down, wide] = DEPTHS[what];
    lift.add = -(on?.what === "ford" ? 2 : down) * smooth(deep / wide);
  }
  return lift;
}
function crags(x: number, y: number, deep: number): number {
  return (noise(hash, x, y, 26) - 0.3) * 30 * Math.min(1, deep / 34);
}

/**
 * All that again, for whoever has a screen to fill and asks forty thousand
 * times to do it: worked out once, every few units, and read off in between.
 */
const STEP = 8;
const SIDE = CELL / STEP + 1;
interface Patch {
  free: Float32Array;
  add: Float32Array;
  keep: Float32Array;
  /** What each corner is nearest to, by its place in WHATS. */
  what: Uint8Array;
}
const WHATS = [null, "river", "fire", "ridge", "gorge", "sea", "cliff"] as const;
const patches: (Patch | undefined)[] = new Array(GW * GH);
const blank = (): Patch => ({
  free: new Float32Array(SIDE * SIDE), add: new Float32Array(SIDE * SIDE), keep: new Float32Array(SIDE * SIDE), what: new Uint8Array(SIDE * SIDE),
});
/** So far out that there is nothing but water, or nothing but the back of a mountain. */
const far = (what: "sea" | "cliff"): Patch => {
  const p = blank();
  p.free.fill(-400);
  p.add.fill(what === "sea" ? -DEPTHS.sea[0] : 150);
  p.what.fill(WHATS.indexOf(what));
  return p;
};
const OUT_AT_SEA = far("sea");
const BEHIND = far("cliff");
const FAR_OUT = RAGGED + 130;

function patchAt(i: number, j: number): Patch {
  const x0 = GX + i * CELL;
  const y0 = GY + j * CELL;
  const north = y0 > (HEAD_FROM + HEAD_TO) / 2;
  if (i < 0 || j < 0 || i >= GW || j >= GH) return north ? BEHIND : OUT_AT_SEA;
  const k = j * GW + i;
  const hit = patches[k];
  if (hit) return hit;
  let p: Patch;
  const mixed = y0 <= HEAD_TO && y0 + CELL >= HEAD_FROM;
  if (!mixed && ruled(x0 + CELL / 2, y0 + CELL / 2) < -FAR_OUT - CELL * 0.71) p = north ? BEHIND : OUT_AT_SEA;
  else fill((p = blank()), x0, y0);
  return (patches[k] = p);
}
function fill(p: Patch, x0: number, y0: number): void {
  for (let v = 0, n = 0; v < SIDE; v++) {
    for (let u = 0; u < SIDE; u++, n++) {
      const { keep, add } = worked(x0 + u * STEP, y0 + v * STEP);
      p.keep[n] = keep;
      p.add[n] = add;
      p.free[n] = here.free;
      p.what[n] = WHATS.indexOf(here.what);
    }
  }
}

export interface Lie {
  free: number;
  what: Here["what"];
  /** Which way is out of it. */
  nx: number;
  ny: number;
  keep: number;
  add: number;
}
const lie: Lie = { free: 999, what: null, nx: 0, ny: 0, keep: 1, add: 0 };
/** How the land lies at a place, near enough. The same object every time. */
export function lieAt(x: number, y: number): Readonly<Lie> {
  lie.what = null;
  lie.free = 999;
  lie.keep = 1;
  lie.add = 0;
  if (legsAt(x, y) === null) return lie;
  const i = Math.floor((x - GX) / CELL);
  const j = Math.floor((y - GY) / CELL);
  const p = patchAt(i, j);
  const gx = (x - GX - i * CELL) / STEP;
  const gy = (y - GY - j * CELL) / STEP;
  const u = Math.min(SIDE - 2, gx | 0);
  const v = Math.min(SIDE - 2, gy | 0);
  const fx = gx - u;
  const fy = gy - v;
  const n = v * SIDE + u;
  const m = n + SIDE;
  const a = (1 - fx) * (1 - fy);
  const b = fx * (1 - fy);
  const c = (1 - fx) * fy;
  const d = fx * fy;
  const { free } = p;
  lie.free = free[n] * a + free[n + 1] * b + free[m] * c + free[m + 1] * d;
  lie.keep = p.keep[n] * a + p.keep[n + 1] * b + p.keep[m] * c + p.keep[m + 1] * d;
  lie.add = p.add[n] * a + p.add[n + 1] * b + p.add[m] * c + p.add[m + 1] * d;
  lie.nx = (free[n + 1] - free[n] + free[m + 1] - free[m]) / (2 * STEP);
  lie.ny = (free[m] - free[n] + free[m + 1] - free[n + 1]) / (2 * STEP);
  lie.what = WHATS[p.what[fx < 0.5 ? (fy < 0.5 ? n : m) : fy < 0.5 ? n + 1 : m + 1]];
  return lie;
}

// -------------------------------------------------------------- whose it is

/** Where a line that runs west to east, or south to north, is when it gets to `v`. */
function lineAt(line: readonly Point[], by: 0 | 1, v: number): number {
  for (let i = 1; i < line.length; i++) {
    if (v > line[i][by] && i < line.length - 1) continue;
    const [a, b] = [line[i - 1], line[i]];
    const t = clamp((v - a[by]) / (b[by] - a[by]));
    return a[1 - by] + (b[1 - by] - a[1 - by]) * t;
  }
  return line[0][1 - by];
}
const lineOf = (to: Outer) => BORDERS.find((b) => b.to === to)!.line;
const NORTH = lineOf("fells");
const SOUTH = lineOf("desert");
const WEST = lineOf("mire");
const EAST = lineOf("waste");

/** Which land a place is in: whichever side of the lines it is. */
export function sideOf(x: number, y: number): Outer | "moor" {
  if (y > 2960 && y > lineAt(NORTH, 0, x)) return "fells";
  if (y < -600 && y < lineAt(SOUTH, 0, x)) return "desert";
  if (x < -1600 && x < lineAt(WEST, 1, y)) return "mire";
  if (x > 2030 && x > lineAt(EAST, 1, y)) return "waste";
  return "moor";
}

/** The crossing a place is on, if it is between the two ends of one. */
export function crossingAt(x: number, y: number): Crossing | null {
  if (legsAt(x, y) === null) return null;
  return lookAt(x, y).on;
}

/** Somewhere to make for on the way, and what it is an end of. */
export interface Step extends Spot {
  over?: Crossing;
}

/** Where to come at one from, or be clear of it by: out past the stones at that end. */
const CLEAR_OF = 44;
function mouth(c: Crossing, end: "near" | "far"): Step {
  const [a, b] = end === "near" ? [c.near, c.far] : [c.far, c.near];
  const long = Math.hypot(a.x - b.x, a.y - b.y);
  return { x: a.x + ((a.x - b.x) / long) * CLEAR_OF, y: a.y + ((a.y - b.y) / long) * CLEAR_OF, over: c };
}

/**
 * The way from one place to another on foot: the ends of whatever has to be
 * crossed, in order, and then the place itself.
 */
export function routeTo(from: Spot, to: Spot): Step[] {
  const a = sideOf(from.x, from.y);
  const b = sideOf(to.x, to.y);
  if (a === b || from.x > 15000 || to.x > 15000) return [to];
  const ways = (land: Outer | "moor") => (land === "moor" ? [null] : BORDERS.find((q) => q.to === land)!.crossings);
  let best: Step[] = [to];
  let least = Infinity;
  for (const out of ways(a)) {
    for (const into of ways(b)) {
      const by: Step[] = [
        ...(out ? [mouth(out, "far"), mouth(out, "near")] : []),
        ...(into ? [mouth(into, "near"), mouth(into, "far")] : []),
        to,
      ];
      const long = lengthOf(from, by);
      if (long < least) [best, least] = [by, long];
    }
  }
  // On it already, or square in front of it: make for the other end.
  const [first, next] = best;
  const over = Math.hypot(next.x - first.x, next.y - first.y);
  const [ux, uy] = [(next.x - first.x) / over, (next.y - first.y) / over];
  const along = (from.x - first.x) * ux + (from.y - first.y) * uy;
  const aside = Math.abs((from.x - first.x) * uy - (from.y - first.y) * ux);
  if (along > -20 && aside < first.over!.w) best.shift();
  return best;
}
export function lengthOf(from: Spot, by: readonly Spot[]): number {
  let long = 0;
  let at = from;
  for (const p of by) {
    long += Math.hypot(p.x - at.x, p.y - at.y);
    at = p;
  }
  return long;
}

/** The nearest ground that can be stood on, for a game that was written down before all this was here. */
export function ashoreFrom(x: number, y: number): Spot {
  const ok = (px: number, py: number) => !barred(px, py) && lookAt(px, py).free > 14 && storminess(px, py) < 0.2;
  if (ok(x, y)) return { x, y };
  for (let r = 12; r < 9000; r += r < 400 ? 12 : 60) {
    const n = Math.max(12, Math.round(r / 9));
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2;
      const px = x + Math.sin(a) * r;
      const py = y + Math.cos(a) * r;
      if (ok(px, py)) return { x: px, y: py };
    }
  }
  return { x: 0, y: 40 };
}
