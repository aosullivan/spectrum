// The country beyond the moor: a mire to the west, fells to the north, burnt
// ground to the east and a desert to the south, each as big again as everything
// round the ley.
//
// Only where things are. The ground, the trees and the stones are laid out by
// world.ts, the light by regions.ts, what lives there by combat.ts and what
// there is to be done about it by errands.ts, and all of them ask here.

import { lookAt, nearBorder, sideOf } from "@/lib/rpg/borders";
import { FOREST_POS } from "@/lib/rpg/boughs";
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
const MIRE_X = -1715;
const WASTE_X = 2170;
const FELLS_Y = 3080;
const DESERT_Y = -735;
const FRAY = 150;
/** Sand blows about. It is further from all moor to all desert. */
const DRIFT = 200;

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

/** Whichever side of the river it is, or of the mountains, or the fire, or the gorge. */
export const landAt: (x: number, y: number) => Land = sideOf;

export const LAND_NAMES: Readonly<Record<Land, string>> = {
  moor: "THE MOOR",
  mire: "THE MIRE",
  fells: "THE FELLS",
  waste: "THE BURNT LAND",
  desert: "THE HAUNTED DESERT",
};

// ------------------------------------------------------------------ the mire

/** Where the reedcutter has his fire, just inside. */
export const REEDCUTTER_POS: Spot = { x: -2000, y: 1170 };
export const HOLLOW_POS: Spot = { x: -2630, y: 560 };
export const SUNKEN_POS: Spot = { x: -2800, y: 2010 };
export const CARRION_POS: Spot = { x: -3260, y: 960 };
export const RING_POS: Spot = { x: -3700, y: 1750 };

// ----------------------------------------------------------------- the fells

export const LOOKOUT_POS: Spot = { x: -50, y: 3340 };
export const BARROWS_POS: Spot = { x: -840, y: 4010 };
export const SNOWCAMP_POS: Spot = { x: 1000, y: 3800 };
export const WATCHTOWER_POS: Spot = { x: 805, y: 4670 };
export const CAIRN_POS: Spot = { x: 140, y: 5020 };

// ----------------------------------------------------------------- the waste

export const LASTPOST_POS: Spot = { x: 2400, y: 1295 };
export const RAIDERS_POS: Spot = { x: 2850, y: 750 };
export const CINDER_POS: Spot = { x: 4080, y: 1100 };
export const SLAG_POS: Spot = { x: 4310, y: 2650 };
export const FORT_POS: Spot = { x: 3310, y: 2085 };

// ---------------------------------------------------------------- the desert

/** The one green place in it, and the pool that makes it so. */
export const OASIS_POS: Spot = { x: 300, y: -1330 };
export const POOL_POS: Spot = { x: OASIS_POS.x + 58, y: OASIS_POS.y - 24 };
export const BONES_POS: Spot = { x: -580, y: -1750 };
export const TEMPLE_POS: Spot = { x: 1030, y: -2120 };
export const MOUTH_POS: Spot = { x: 50, y: -2625 };

/**
 * Lairs that are nowhere in particular: on the long bare stretches of the
 * ways, a little to one side. They have no name on the map, only something
 * standing there that says who it is, and trees keep back from it.
 */
export const BAND_POS: Spot = { x: -180, y: 1790 };
export const THICKET_POS: Spot = { x: 1450, y: 880 };
export const GALLOWS_POS: Spot = { x: -800, y: 2660 };
/** These two sit where the ways go over: the rock bridge, and the long one. */
export const SOUTHROAD_POS: Spot = { x: 92, y: -588 };
export const WATCHERS_POS: Spot = { x: -1496, y: 1346 };
export const REEDS_POS: Spot = { x: -2875, y: 1235 };
export const FROST_POS: Spot = { x: 225, y: 4050 };
export const STATUES_POS: Spot = { x: 2690, y: 1545 };
const PITCHES: readonly Spot[] = [BAND_POS, THICKET_POS, GALLOWS_POS, SOUTHROAD_POS, WATCHERS_POS, REEDS_POS, FROST_POS, STATUES_POS];
const PITCH_R = 66;
export function onPitch(x: number, y: number): boolean {
  return PITCHES.some((p) => Math.abs(x - p.x) < PITCH_R && Math.hypot(x - p.x, y - p.y) < PITCH_R);
}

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
  { ...FOREST_POS, r: 400, name: "ENCHANTED FOREST", open: 0 },
];

// ------------------------------------------------------------------ the ways

/** Trodden ways, from where they leave the ley to what they lead to. */
export const TRACKS: ReadonlyArray<ReadonlyArray<readonly [number, number]>> = [
  [[0, 1330], [-273, 1330], [-693, 1259], [-1223, 1305], [-1715, 1253], [-1970, 1134], [-2590, 1330], [-3115, 1453], [-3540, 1720], [-3640, 1740]],
  [[0, 1330], [326, 1388], [750, 1671], [1028, 1559], [1270, 1293], [1400, 1176], [1593, 1169], [1925, 1253], [2350, 1325], [2800, 1400], [3238, 1813], [3310, 1935]],
  [[-693, 1259], [-939, 1205], [-1182, 1369], [-1311, 1540], [-1241, 1885], [-1225, 1945]],
  [[-222, 2450], [-619, 2509], [-1042, 2569], [-1230, 2652], [-1260, 2720]],
  [[-1970, 1134], [-2028, 1212], [-2162, 1315], [-2270, 1586]],
  [[0, 128], [238, 156], [490, 212], [876, 128]],
  [[1045, 376], [1064, 402], [1140, 520], [1270, 760], [1330, 1010], [1290, 1180], [1270, 1293]],
  // Off the east road and north, between the village and the henge, to the ladder.
  [[1028, 1559], [1060, 1760], [1112, 1950], [1158, 2080], [1218, 2142], [1252, 2164]],
  [[-20, 2200], [-190, 2254], [-222, 2450], [-208, 2642], [-137, 2903], [-40, 3280], [70, 3745], [105, 4270], [140, 4930]],
  // South, and in among the dunes.
  [[24, 20], [51, -139], [182, -525], [161, -822], [258, -1209], [280, -1286]],
  [[258, -1209], [167, -1361], [-193, -1593], [-411, -1739], [-512, -1750]],
  [[258, -1209], [202, -1312], [197, -1423], [455, -1732], [843, -1874], [925, -1829], [1015, -1853]],
  [[197, -1423], [98, -1796], [158, -2117], [60, -2495]],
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
  let left = 230;
  let side = 1;
  for (let i = 1; i < way.length; i++) {
    const [ax, ay] = way[i - 1];
    const dx = way[i][0] - ax;
    const dy = way[i][1] - ay;
    const len = Math.hypot(dx, dy);
    for (; left < len; left += 330) {
      const t = left / len;
      out.push({ x: ax + dx * t + (dy / len) * 22 * side, y: ay + dy * t - (dx / len) * 22 * side });
      side = -side;
    }
    left -= len;
  }
  const [ex, ey] = way[way.length - 1];
  const dry = ({ x, y }: Spot) => !nearBorder(x, y) || lookAt(x, y).free > 16;
  return out.filter((w) => Math.hypot(w.x - ex, w.y - ey) > 90 && dry(w));
});
