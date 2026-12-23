// The country beyond the moor: a mire to the west, fells to the north, burnt
// ground to the east and a desert to the south, each as big again as everything
// round the ley.
//
// Only where things are. The ground, the trees and the stones are laid out by
// world.ts, the light by regions.ts, what lives there by combat.ts and what
// there is to be done about it by errands.ts, and all of them ask here.

import { CLEFT_POS, HOVEL_POS, TOWER_POS } from "@/lib/rpg/thresholds";
import { TOWN_POS } from "@/lib/rpg/town";

export interface Spot {
  readonly x: number;
  readonly y: number;
}

export type Land = "moor" | "mire" | "fells" | "waste" | "desert";
/** The lands the ley went on through. It gives out under the sand. */
export type LeyLand = Exclude<Land, "moor" | "desert">;

/** Where one land has become the next, and how far either side it takes. */
const MIRE_X = -980;
const WASTE_X = 1240;
const FELLS_Y = 1760;
const DESERT_Y = -420;
const FRAY = 100;
/** Sand blows about. It is further from all moor to all desert. */
const DRIFT = 130;

function smooth(v: number, lo: number, hi: number): number {
  const t = Math.max(0, Math.min(1, (v - lo) / (hi - lo)));
  return t * t * (3 - 2 * t);
}

/** How far into the fells, the desert, the mire or the waste a place is, 0 to 1. */
export function fellness(y: number): number {
  return smooth(y, FELLS_Y - FRAY, FELLS_Y + FRAY);
}
export function desertness(y: number): number {
  return y > DESERT_Y + DRIFT ? 0 : 1 - smooth(y, DESERT_Y - DRIFT, DESERT_Y + DRIFT);
}
export function mireness(x: number, y: number): number {
  return x > MIRE_X + FRAY ? 0 : (1 - smooth(x, MIRE_X - FRAY, MIRE_X + FRAY)) * (1 - fellness(y)) * (1 - desertness(y));
}
export function wasteness(x: number, y: number): number {
  return x < WASTE_X - FRAY ? 0 : smooth(x, WASTE_X - FRAY, WASTE_X + FRAY) * (1 - fellness(y)) * (1 - desertness(y));
}

export function landAt(x: number, y: number): Land {
  return y > FELLS_Y ? "fells" : y < DESERT_Y ? "desert" : x < MIRE_X ? "mire" : x > WASTE_X ? "waste" : "moor";
}

export const LAND_NAMES: Readonly<Record<Land, string>> = {
  moor: "THE MOOR",
  mire: "THE MIRE",
  fells: "THE FELLS",
  waste: "THE BURNT LAND",
  desert: "THE HAUNTED DESERT",
};

// ------------------------------------------------------------------ the mire

/** Where the reedcutter has his fire, just inside. */
export const REEDCUTTER_POS: Spot = { x: -1190, y: 700 };
export const HOLLOW_POS: Spot = { x: -1430, y: 400 };
export const SUNKEN_POS: Spot = { x: -1520, y: 1120 };
export const CARRION_POS: Spot = { x: -1860, y: 560 };
export const RING_POS: Spot = { x: -2120, y: 940 };

// ----------------------------------------------------------------- the fells

export const LOOKOUT_POS: Spot = { x: -30, y: 1910 };
export const BARROWS_POS: Spot = { x: -480, y: 2290 };
export const SNOWCAMP_POS: Spot = { x: 570, y: 2170 };
export const WATCHTOWER_POS: Spot = { x: 460, y: 2670 };
export const CAIRN_POS: Spot = { x: 80, y: 2870 };

// ----------------------------------------------------------------- the waste

export const LASTPOST_POS: Spot = { x: 1370, y: 740 };
export const RAIDERS_POS: Spot = { x: 1640, y: 430 };
export const CINDER_POS: Spot = { x: 2330, y: 620 };
export const SLAG_POS: Spot = { x: 2300, y: 1420 };
export const FORT_POS: Spot = { x: 1900, y: 1190 };

// ---------------------------------------------------------------- the desert

/** The one green place in it, and the pool that makes it so. */
export const OASIS_POS: Spot = { x: 170, y: -760 };
export const POOL_POS: Spot = { x: OASIS_POS.x + 58, y: OASIS_POS.y - 24 };
export const BONES_POS: Spot = { x: -330, y: -1000 };
export const TEMPLE_POS: Spot = { x: 590, y: -1210 };
export const MOUTH_POS: Spot = { x: 30, y: -1500 };

/** How far out from the middle of the pool a place is: 1 is the edge of the water. */
export function fromPool(x: number, y: number): number {
  return Math.hypot((x - POOL_POS.x) / 52, (y - POOL_POS.y) / 38);
}

/** The three stones the ley went through (errands.ts). They are solid. */
export const LEY_STONE_SPOTS: Readonly<Record<LeyLand, Spot>> = {
  mire: { x: RING_POS.x, y: RING_POS.y + 46 },
  fells: { x: CAIRN_POS.x, y: CAIRN_POS.y + 40 },
  waste: { x: FORT_POS.x, y: FORT_POS.y + 104 },
};

/** Every place out there with a name, how far round it that holds, and whether trees stand off it. */
export const PLACES_BEYOND: ReadonlyArray<Spot & { r: number; name: string; open: number }> = [
  { ...REEDCUTTER_POS, r: 130, name: "THE REEDCUTTER", open: 120 },
  { ...HOLLOW_POS, r: 130, name: "SPIDER HOLLOW", open: 60 },
  { ...SUNKEN_POS, r: 130, name: "SUNKEN GRAVES", open: 110 },
  { ...CARRION_POS, r: 120, name: "THE GIBBETS", open: 70 },
  { ...RING_POS, r: 190, name: "DROWNED RING", open: 190 },
  { ...LOOKOUT_POS, r: 130, name: "THE LOOKOUT", open: 120 },
  { ...BARROWS_POS, r: 140, name: "THE BARROWS", open: 120 },
  { ...SNOWCAMP_POS, r: 120, name: "SNOW CAMP", open: 110 },
  { ...WATCHTOWER_POS, r: 130, name: "THE WATCHTOWER", open: 120 },
  { ...CAIRN_POS, r: 190, name: "THE HIGH CAIRN", open: 200 },
  { ...LASTPOST_POS, r: 130, name: "THE LAST POST", open: 110 },
  { ...RAIDERS_POS, r: 130, name: "RAIDERS' CAMP", open: 120 },
  { ...CINDER_POS, r: 130, name: "CINDER WOOD", open: 50 },
  { ...SLAG_POS, r: 130, name: "THE SLAG PITS", open: 90 },
  { ...FORT_POS, r: 250, name: "THE BURNT FORT", open: 285 },
  { ...OASIS_POS, r: 150, name: "THE OASIS", open: 150 },
  { ...BONES_POS, r: 170, name: "THE GREAT BONES", open: 150 },
  { ...TEMPLE_POS, r: 220, name: "THE BURIED TEMPLE", open: 230 },
  { ...MOUTH_POS, r: 200, name: "THE DEVIL'S MOUTH", open: 170 },
  { ...TOWER_POS, r: 210, name: "THE BLACK TOWER", open: 190 },
  { ...CLEFT_POS, r: 200, name: "THE CLEFT", open: 185 },
  { ...HOVEL_POS, r: 130, name: "THE WITCH'S HOVEL", open: 120 },
  { ...TOWN_POS, r: 245, name: "THE TOWN", open: 0 },
];

// ------------------------------------------------------------------ the ways

/** Trodden ways, from where they leave the ley to what they lead to. */
export const TRACKS: ReadonlyArray<ReadonlyArray<readonly [number, number]>> = [
  [[0, 760], [-150, 752], [-400, 735], [-700, 748], [-980, 716], [-1160, 664], [-1480, 760], [-1780, 830], [-1960, 910], [-2060, 930]],
  [[0, 760], [180, 806], [430, 846], [640, 822], [720, 726], [800, 672], [910, 668], [1100, 716], [1320, 770], [1600, 800], [1830, 930], [1900, 1040]],
  [[-400, 735], [-520, 700], [-690, 770], [-752, 880], [-716, 1000], [-700, 1060]],
  [[-222, 1400], [-380, 1436], [-560, 1430], [-690, 1452], [-720, 1520]],
  [[-1160, 664], [-1218, 742], [-1296, 800], [-1310, 876]],
  [[0, 128], [180, 118], [330, 132], [476, 128]],
  [[645, 376], [664, 402], [724, 470], [742, 580], [722, 660], [720, 726]],
  [[-20, 1150], [-190, 1204], [-222, 1400], [-206, 1590], [-100, 1730], [-20, 1850], [40, 2140], [60, 2440], [80, 2780]],
  // South, and in among the dunes.
  [[24, 20], [44, -120], [104, -300], [92, -470], [128, -640], [150, -716]],
  [[128, -640], [40, -790], [-110, -910], [-176, -990], [-262, -1000]],
  [[128, -640], [72, -742], [70, -850], [260, -990], [430, -1000], [500, -962], [576, -960]],
  [[70, -850], [70, -1040], [90, -1210], [40, -1370]],
];
export const TRACK_HALF = 11;

interface Leg {
  ax: number;
  ay: number;
  dx: number;
  dy: number;
  len2: number;
}
const LEGS: Leg[] = TRACKS.flatMap((way) =>
  way.slice(1).map(([bx, by], i) => {
    const [ax, ay] = way[i];
    return { ax, ay, dx: bx - ax, dy: by - ay, len2: (bx - ax) ** 2 + (by - ay) ** 2 };
  }),
);

function fromLeg(l: Leg, x: number, y: number): number {
  const t = Math.max(0, Math.min(1, ((x - l.ax) * l.dx + (y - l.ay) * l.dy) / l.len2));
  return Math.hypot(x - l.ax - l.dx * t, y - l.ay - l.dy * t);
}

/** Which legs come near each square of the country: it is asked of every pixel. */
const SQUARE = 128;
const squares = new Map<number, readonly Leg[]>();

/** How far off the nearest trodden way is; a large number if none is near. */
export function offTrack(x: number, y: number): number {
  const cx = Math.floor(x / SQUARE);
  const cy = Math.floor(y / SQUARE);
  const key = (cx + 4096) * 8192 + cy + 4096;
  let legs = squares.get(key);
  if (!legs) {
    const mx = (cx + 0.5) * SQUARE;
    const my = (cy + 0.5) * SQUARE;
    legs = LEGS.filter((l) => fromLeg(l, mx, my) < SQUARE * 0.71 + 60);
    if (squares.size > 20000) squares.clear();
    squares.set(key, legs);
  }
  let best = 999;
  for (const l of legs) best = Math.min(best, fromLeg(l, x, y));
  return best;
}

/**
 * Stones set up along the ways, one side and then the other. None close to the
 * end of one, where it would stand in the door of what the way leads to.
 */
export const WAYMARKS: readonly Spot[] = TRACKS.flatMap((way) => {
  const out: Spot[] = [];
  let left = 150;
  let side = 1;
  for (let i = 1; i < way.length; i++) {
    const [ax, ay] = way[i - 1];
    const dx = way[i][0] - ax;
    const dy = way[i][1] - ay;
    const len = Math.hypot(dx, dy);
    for (; left < len; left += 235) {
      const t = left / len;
      out.push({ x: ax + dx * t + (dy / len) * 22 * side, y: ay + dy * t - (dx / len) * 22 * side });
      side = -side;
    }
    left -= len;
  }
  const [ex, ey] = way[way.length - 1];
  return out.filter((w) => Math.hypot(w.x - ex, w.y - ey) > 90);
});
