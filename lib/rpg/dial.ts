// The local map in the corner: the ground round about her, as it lies.
//
// It used to be a black square with a green dot for every tree on it, and in a
// wood that is all there was to see. A map says what kind of ground is where,
// in flat colour, and keeps its marks for the few things that matter: who is
// after her, who may be spoken to, and where she is going. What she can see
// through the window is lit on it, so the one can be read off the other.
//
// The dial and the AREA MAP are two instruments, not one drawn twice: the map
// is a chart of fixed places, opened deliberately, and the dial is what is
// near and moving, read at a glance. They share the inks of their marks, which
// are defined here, so that red means the same thing on both.

import { lookAt, nearBorder } from "@/lib/rpg/borders";
import { offTrack } from "@/lib/rpg/lands";
import { sixteenBit } from "@/lib/rpg/look";
import { BC, BG, BM, BR, BW, BY, C, G, K, R, W, Y, B, BB } from "@/lib/rpg/palette";
import { glyph } from "@/lib/rpg/assets";
import { DROP, EDGE_DARK, EDGE_LIGHT, EDGE_MID, MAP } from "@/lib/rpg/sixteen";
import type { Screen } from "@/lib/rpg/screen";
import { HERMITAGE_BOXES } from "@/lib/rpg/hermitage";
import { RUIN_BOXES } from "@/lib/rpg/ruins";
import { CLIFF_CASTS } from "@/lib/rpg/cliffrock";
import { CRAG_BOXES } from "@/lib/rpg/crag";
import { DARK_BOXES } from "@/lib/rpg/darktower";
import { HUT_BOXES } from "@/lib/rpg/witchhut";
import { TOWN_BOXES } from "@/lib/rpg/town";
import { VILLAGE_BOXES } from "@/lib/rpg/village";
import { desertness, fellness, fromPool } from "@/lib/rpg/lands";
import { GROVE_POS, KEEP_BOXES, KEEP_POS, POOL_R, featuresNear, isWater, onLava } from "@/lib/rpg/world";

/** What a mark on either instrument stands for. */
export type MarkKind = "foe" | "friend" | "item" | "way";

export const MARK_INK: Record<MarkKind, number> = {
  foe: BR,
  friend: BC,
  item: BY,
  way: BG,
};

/** How far the dial sees outdoors, in world units, from the middle to the rim. */
export const RADAR_RANGE = 240;
/** Indoors it is about a room's width, so that she can see the shape of the room. */
const PLAN_RANGE = 170;

export interface Blip {
  x: number;
  y: number;
  kind: MarkKind;
  /** Further off than the dial goes, and to be shown at the edge of it. */
  far?: boolean;
  /** Somebody with something new to ask. */
  asks?: boolean;
}

/** The plan of the room she is in, when there is one. Rows run south to north. */
export interface DialPlan {
  readonly rows: readonly string[];
  /** World units per cell. */
  readonly cell: number;
  /** Which column the ley vein runs down, where one does. */
  readonly leyCellX?: number;
}

/** Where it is on the screen: a disc, or on the Spectrum's panel a square. */
export interface DialAt {
  cx: number;
  cy: number;
  r: number;
  round: boolean;
}

export interface DialState {
  /** Where she stands and which way she looks: that way is up. */
  cam: { x: number; y: number; yaw: number };
  blips: readonly Blip[];
  /** Seconds, for whatever blinks. */
  t: number;
  /** Where she is going, which is on the rim when it is further off than that. */
  guide: { x: number; y: number; via?: { x: number; y: number } } | null;
  /** Set indoors; the dial draws the room instead of the moor. */
  plan?: DialPlan;
}

/** Half of what can be seen through the window: the screen is 256 across at 110. */
const HALF_FOV = Math.atan(128 / 110);

// -------------------------------------------------------- what is on the ground

type Ground = "open" | "sand" | "wood" | "snow" | "water" | "lava" | "track" | "wall" | "ley";

/** What each is painted with: not lit, and lit. The Spectrum has no half tones. */
const inks = (g: Ground): readonly [number, number] => {
  if (sixteenBit()) return MAP[g];
  const flat = { open: K, sand: K, wood: G, snow: K, water: B, lava: R, track: Y, wall: W, ley: C }[g];
  return [flat, flat];
};

/** Footprints of everything that has to be walked round. */
const BUILT = [
  ...[...KEEP_BOXES, ...VILLAGE_BOXES, ...TOWN_BOXES, ...DARK_BOXES, ...CRAG_BOXES, ...CLIFF_CASTS, ...HUT_BOXES, ...HERMITAGE_BOXES].filter(
    (b) => b.base === 0 && b.w > 20 && b.d > 20 && b.detail !== "opening",
  ),
  ...RUIN_BOXES.filter((b) => b.base === 0),
];

/** None of it ever changes, so each scrap of ground is looked at once. */
const FINE = 8;
const COARSE = 40;
const fine = new Map<number, Ground>();
const coarse = new Map<number, number>();
const keyOf = (i: number, j: number) => (i + 4096) * 8192 + j + 4096;

/** How thick the trees stand round a corner of the coarse grid. */
function trees(i: number, j: number): number {
  const key = keyOf(i, j);
  let n = coarse.get(key);
  if (n === undefined) {
    const x = i * COARSE;
    const y = j * COARSE;
    n = 0;
    for (const f of featuresNear(x, y, COARSE)) {
      if (f.scenery && f.height >= 28) n += Math.max(0, 1 - Math.hypot(f.x - x, f.y - y) / (COARSE * 1.5));
    }
    if (coarse.size > 60000) coarse.clear();
    coarse.set(key, n);
  }
  return n;
}

function wooded(x: number, y: number): boolean {
  const gx = x / COARSE;
  const gy = y / COARSE;
  const i = Math.floor(gx);
  const j = Math.floor(gy);
  const u = gx - i;
  const v = gy - j;
  const south = trees(i, j) * (1 - u) + trees(i + 1, j) * u;
  const north = trees(i, j + 1) * (1 - u) + trees(i + 1, j + 1) * u;
  return south * (1 - v) + north * v > 0.62;
}

/** What there is where he cannot go, and the ways over it. */
function overBrink(x: number, y: number): Ground | undefined {
  const { free, what, on } = lookAt(x, y);
  if (on && free > 0) return on.what === "pass" ? undefined : "track";
  if (free > 0) return undefined;
  return what === "river" || what === "sea" ? "water" : what === "fire" ? "lava" : "wall";
}

function groundAt(wx: number, wy: number): Ground {
  const i = Math.floor(wx / FINE);
  const j = Math.floor(wy / FINE);
  const key = keyOf(i, j);
  let g = fine.get(key);
  if (g === undefined) {
    const x = (i + 0.5) * FINE;
    const y = (j + 0.5) * FINE;
    if (BUILT.some((b) => Math.abs(x - b.x) < b.w / 2 + 3 && Math.abs(y - b.y) < b.d / 2 + 3)) g = "wall";
    else if (nearBorder(x, y) && (g = overBrink(x, y)) !== undefined) void 0;
    else if (Math.abs(x) < 7 && y < KEEP_POS.y && desertness(y) < 0.5) g = "ley";
    else if (offTrack(x, y) < 10) g = "track";
    else if (Math.hypot(x - GROVE_POS.x, y - GROVE_POS.y) < POOL_R || isWater(x, y)) g = "water";
    else if (onLava(x, y)) g = "lava";
    else if (wooded(x, y)) g = "wood";
    else if (desertness(y) > 0.5) g = fromPool(x, y) < 2.9 ? "wood" : "sand";
    else g = fellness(y) > 0.5 ? "snow" : "open";
    if (fine.size > 120000) fine.clear();
    fine.set(key, g);
  }
  return g;
}

// ------------------------------------------------------------------- drawing

export function drawDial(s: Screen, p: DialState, at: DialAt): void {
  const { cx, cy, r, round } = at;
  const range = p.plan ? PLAN_RANGE : RADAR_RANGE;
  const step = range / r;
  const sin = Math.sin(p.cam.yaw);
  const cos = Math.cos(p.cam.yaw);
  const rich = sixteenBit();
  const inside = (dx: number, dy: number, by = 0) =>
    round ? Math.hypot(dx, dy) <= r - by + 0.4 : Math.abs(dx) <= r - by && Math.abs(dy) <= r - by;

  const wall = p.plan && roomOf(p.plan);
  for (let dy = -r; dy <= r; dy++) {
    for (let dx = -r; dx <= r; dx++) {
      if (!inside(dx, dy)) continue;
      // Up the dial is the way she faces, so left on it is left through the window.
      const wx = p.cam.x + (dx * cos - dy * sin) * step;
      const wy = p.cam.y + (-dx * sin - dy * cos) * step;
      if (wall) {
        s.px(cx + dx, cy + dy, wall(wx, wy, step));
        continue;
      }
      const seen = dy < 0 && Math.abs(dx) <= -dy * Math.tan(HALF_FOV) + 0.5;
      s.px(cx + dx, cy + dy, inks(groundAt(wx, wy))[seen ? 1 : 0]);
    }
  }

  /** Where a thing in the world comes on the dial, from its middle. */
  const toDial = (wx: number, wy: number) => {
    const rx = wx - p.cam.x;
    const ry = wy - p.cam.y;
    return { dx: (rx * cos - ry * sin) / step, dy: -(rx * sin + ry * cos) / step };
  };
  /** A block bedded on black, or a friend on a green field is no mark at all. */
  const mark = (dx: number, dy: number, size: number, ink: number) => {
    const x = Math.round(dx - (size - 1) / 2);
    const y = Math.round(dy - (size - 1) / 2);
    if (!inside(dx, dy, 1)) return;
    for (let j = -1; j <= size; j++) {
      for (let i = -1; i <= size; i++) {
        const edge = i < 0 || j < 0 || i === size || j === size;
        if (edge && (i < 0 || i === size) && (j < 0 || j === size)) continue;
        if (inside(x + i, y + j)) s.px(cx + x + i, cy + y + j, edge ? K : ink);
      }
    }
  };
  // The least first, so that what matters most lies on top.
  for (const kind of ["item", "way", "friend", "foe"] as const) {
    for (const b of p.blips) {
      if (b.kind !== kind) continue;
      let { dx, dy } = toDial(b.x, b.y);
      if (b.far) {
        const k = (r - 2) / (round ? Math.hypot(dx, dy) : Math.max(Math.abs(dx), Math.abs(dy)));
        // On and off, or it would be taken for something that is there.
        if (k < 1) [dx, dy] = [dx * k, dy * k];
        if (Math.floor(p.t * 2.5) & 1) mark(dx, dy, 2, BW);
        continue;
      }
      mark(dx, dy, kind === "item" ? 1 : kind === "foe" ? 3 : 2, b.asks ? BY : kind === "item" && rich ? BW : MARK_INK[kind]);
    }
  }

  // Her: an arrowhead, which way is always up.
  for (let j = -4; j <= 3; j++) {
    const half = j < 2 ? (j + 4) >> 1 : 3;
    for (let i = -half - 1; i <= half + 1; i++) {
      const notch = j === 3 ? Math.abs(i) > 3 || Math.abs(i) < 1 : false;
      if (notch) continue;
      const body = Math.abs(i) <= half - (j === 2 ? 1 : 0) && j > -4 && j < 3 && !(j === 2 && i === 0);
      s.px(cx + i, cy + j, body ? (i < 0 ? BW : BM) : K);
    }
  }

  if (round) drawRim(s, p, at);
  if (p.guide) {
    const to = toDial((p.guide.via ?? p.guide).x, (p.guide.via ?? p.guide).y);
    const far = Math.hypot(to.dx, to.dy);
    const lim = round ? r : r - 2;
    const k = far > lim ? lim / (round ? far : Math.max(Math.abs(to.dx), Math.abs(to.dy))) : 1;
    if (far > 5) lozenge(s, cx + Math.round(to.dx * k), cy + Math.round(to.dy * k));
  }
}

/** Where she is going, in the gold of the mark on the compass. */
function lozenge(s: Screen, x: number, y: number): void {
  for (let dy = -3; dy <= 3; dy++) {
    for (let dx = -3; dx <= 3; dx++) {
      const d = Math.abs(dx) + Math.abs(dy);
      if (d <= 3) s.px(x + dx, y + dy, d === 3 ? K : dx + dy < 0 ? BW : BY);
    }
  }
}

/** The ring round it, with north marked on that. */
function drawRim(s: Screen, p: DialState, { cx, cy, r }: DialAt): void {
  const out = r + 3;
  for (let dy = -out - 1; dy <= out + 1; dy++) {
    for (let dx = -out - 1; dx <= out + 1; dx++) {
      const d = Math.hypot(dx, dy);
      if (d <= r + 0.4 || d > out + 0.9) continue;
      const lit = (-dx - dy) / (d * 1.42);
      const ink = d <= r + 1.2 ? DROP : d <= out ? (lit > 0.35 ? EDGE_LIGHT : lit > -0.35 ? EDGE_MID : EDGE_DARK) : DROP;
      s.px(cx + dx, cy + dy, ink);
    }
  }
  const n = glyph("N", BW);
  if (!n || p.plan) return;
  const x = cx - Math.round(Math.sin(p.cam.yaw) * (r - 1));
  const y = cy - Math.round(Math.cos(p.cam.yaw) * (r - 1));
  s.rect(x - (n.w >> 1) - 1, y - (n.h >> 1) - 1, n.w + 2, n.h + 2, DROP);
  s.blit(n, x - (n.w >> 1), y - (n.h >> 1), 1);
}

/** What colour each place in a room is: its floor, its walls, and the way out. */
function roomOf(plan: DialPlan): (x: number, y: number, step: number) => number {
  const rich = sixteenBit();
  const what = (x: number, y: number) =>
    plan.rows[Math.floor(y / plan.cell)]?.charAt(Math.floor(x / plan.cell)) ?? "";
  const floor = (x: number, y: number) => {
    const c = what(x, y);
    return c !== "" && c !== "#" && c !== "?";
  };
  return (x, y, step) => {
    if (floor(x, y)) {
      if (what(x, y) === "X") return BY;
      if (what(x, y) === "~") return rich ? MAP.lava[1] : R;
      if (Math.floor(x / plan.cell) === plan.leyCellX) return C;
      return rich ? MAP.open[1] : BB;
    }
    // The face of a wall, where it looks on to the floor.
    const face = floor(x + step, y) || floor(x - step, y) || floor(x, y + step) || floor(x, y - step);
    return face ? (rich ? MAP.wall[1] : W) : rich ? DROP : K;
  };
}
