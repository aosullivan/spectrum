// A walled town by the road, a little way east of where she begins: a street
// in from the gate, a market square, and a hall with a bell over it.
//
// Where everything stands. What it looks like is townface.ts. Its houses are
// the village's (village.ts), but that they face whatever street they are on:
// each is laid out as if it faced south, and `turn` says how many quarters
// round it really goes: 1 west, 2 north, 3 east.

import { BB, BG, BR, BW, M } from "@/lib/rpg/palette";
import type { Box } from "@/lib/rpg/structures";
import { houseBoxes, houseLeaf, type Doorway, type House } from "@/lib/rpg/village";

/** The middle of its walls, all the way round. */
export const TOWN = { x0: 900, x1: 1385, y0: -48, y1: 352 } as const;
export const TOWN_POS = { x: (TOWN.x0 + TOWN.x1) / 2, y: (TOWN.y0 + TOWN.y1) / 2 } as const;
export const SQUARE = { x0: 1064, x1: 1300, y0: 64, y1: 178 } as const;
const STREET = 128;
const LANE = 1045;
export const WALL_TOP = 50;

export function inTown(x: number, y: number, over = 0): boolean {
  return x > TOWN.x0 - over && x < TOWN.x1 + over && y > TOWN.y0 - over && y < TOWN.y1 + over;
}

/** A point as it would be if the house it belongs to faced south. */
export function unturn(turn: number, x: number, y: number): [number, number] {
  return turn === 1 ? [-y, x] : turn === 2 ? [-x, -y] : turn === 3 ? [y, -x] : [x, y];
}
/** And back. */
export function turnBy(turn: number, x: number, y: number): [number, number] {
  return unturn((4 - turn) % 4, x, y);
}
function turned(turn: number, about: { x: number; y: number }, b: Box): Box {
  const [dx, dy] = turnBy(turn, b.x - about.x, b.y - about.y);
  return { ...b, x: about.x + dx, y: about.y + dy, ...(turn & 1 ? { w: b.d, d: b.w } : {}) };
}

// ------------------------------------------------------------------- houses

const house = (id: string, turn: number, x: number, face: number, w: number, d: number, more: Partial<House>): House => ({
  id, turn, x, w, d,
  // `face` is where its front stands, along whichever way it faces.
  y: turn === 0 ? face + d / 2 : turn === 2 ? face - d / 2 : x,
  lived: true, eave: 84, levels: 5, rise: 7, doorW: 24, doorH: 40, chimney: 30,
  windows: { south: [22, w - 22], west: [], east: [] },
  ...more,
});

/** The one with a sign, and a door that opens. */
const TAVERN = house("tavern", 0, 1144, 178, 160, 160, {
  doorW: 28, doorH: 46, chimney: -58, wash: BR, roofing: "tile", eave: 86, rise: 8,
  windows: { south: [47, 113], west: [80], east: [64] },
});
export const TOWN_HOUSES: readonly House[] = [
  // The street in.
  house("chandler", 0, 971, 160, 110, 96, { roofing: "slate", wash: BB, windows: { south: [23, 87], west: [], east: [48] } }),
  house("cooper", 2, 971, 96, 110, 96, { lived: false, windows: { south: [23, 87], west: [48], east: [48] }, eave: 58, rise: 8 }),
  // Round the square.
  TAVERN,
  house("weaver", 0, 1284, 178, 96, 104, { wash: BG, roofing: "tile", windows: { south: [19, 77], west: [], east: [] }, eave: 80, chimney: 34 }),
  house("baker", 2, 1126, 64, 100, 96, { wash: BW, roofing: "slate", eave: 80, windows: { south: [20, 80], west: [48], east: [] } }),
  house("smith", 2, 1234, 64, 100, 96, { eave: 56, rise: 9, chimney: -34, roofing: "tile" }),
  // The hall, across the end of it.
  {
    ...house("hall", 1, 0, 0, 116, 72, { roofing: "slate", wash: M, eave: 88, rise: 9, chimney: 999, windows: { south: [22, 94], west: [], east: [] } }),
    x: 1336, y: 106, doorW: 30, doorH: 46,
  },
];

/** The bell tower at the back of the hall. */
export const BELFRY = { x: 1354, y: 106, half: 19, top: 132, spire: 214 } as const;

// ------------------------------------------------------------ walls and gates

/** Ways through the wall: `turn` is which way out faces. */
export interface TownGate {
  x: number;
  y: number;
  turn: number;
  half: number;
}
export const TOWN_GATES: readonly TownGate[] = [
  { x: TOWN.x0, y: STREET, turn: 1, half: 24 },
  { x: LANE, y: TOWN.y1, turn: 2, half: 20 },
];
export const GATE = { deep: 26, spring: 36, crown: 56, top: 78, tower: 36 } as const;
const THICK = 16;

const upright = (x: number, y0: number, y1: number): Box => ({
  x, y: (y0 + y1) / 2, w: THICK, d: y1 - y0, base: 0, top: WALL_TOP, detail: "wall",
});
const level = (y: number, x0: number, x1: number): Box => ({
  x: (x0 + x1) / 2, y, w: x1 - x0, d: THICK, base: 0, top: WALL_TOP, detail: "wall",
});
const reach = (g: TownGate) => g.half + GATE.tower;
export const TOWN_WALLS: readonly Box[] = [
  upright(TOWN.x0, TOWN.y0, STREET - reach(TOWN_GATES[0]) + 2),
  upright(TOWN.x0, STREET + reach(TOWN_GATES[0]) - 2, TOWN.y1),
  upright(TOWN.x1, TOWN.y0, TOWN.y1),
  level(TOWN.y0, TOWN.x0, TOWN.x1),
  level(TOWN.y1, TOWN.x0, LANE - reach(TOWN_GATES[1]) + 2),
  level(TOWN.y1, LANE + reach(TOWN_GATES[1]) - 2, TOWN.x1),
];
/** The drums either side of a gate, and at the corners; all with a hat on. */
export const TOWN_TOWERS: readonly Box[] = [
  ...TOWN_GATES.flatMap((g) => [-1, 1].map((side) => {
    const [dx, dy] = turnBy(g.turn, side * (g.half + GATE.tower / 2), 0);
    return { x: g.x + dx, y: g.y + dy, w: GATE.tower, d: GATE.tower, base: 0, top: GATE.top, detail: "tower" as const };
  })),
  ...[[TOWN.x0, TOWN.y0], [TOWN.x1, TOWN.y0], [TOWN.x0, TOWN.y1], [TOWN.x1, TOWN.y1]].map(([x, y]) => ({
    x, y, w: 42, d: 42, base: 0, top: 70, detail: "tower" as const,
  })),
];

// -------------------------------------------------------------- the market

export interface Stall {
  x: number;
  y: number;
  turn: number;
  cloth: number;
}
export const STALLS: readonly Stall[] = [
  { x: 1100, y: 156, turn: 0, cloth: BR },
  { x: 1232, y: 154, turn: 0, cloth: BB },
  { x: 1236, y: 88, turn: 2, cloth: BG },
];
export const STALL = { w: 40, d: 14, top: 12, eave: 30, ridge: 38 } as const;
export const FOUNTAIN = { x: 1172, y: 118, r: 21, lip: 9 } as const;
/** Outside the west gate, where the road comes in: the tinker is not let past it, and neither is her cart. */
export const TINKER_POS = { x: 846, y: 172 } as const;
/** Lamps on posts, where the ways meet. */
export const LAMPS: ReadonlyArray<readonly [number, number]> = [
  [1072, 172], [1072, 72], [1292, 172], [940, 154], [1010, 102], [1066, 316],
];

const HOUSE_BOXES = TOWN_HOUSES.flatMap((h) => houseBoxes(h).map((b) => turned(h.turn ?? 0, h, b)));
export const TOWN_BOXES: readonly Box[] = [
  ...HOUSE_BOXES,
  ...TOWN_WALLS,
  ...TOWN_TOWERS,
  ...TOWN_GATES.map((g) => ({
    x: g.x, y: g.y, w: g.turn & 1 ? GATE.deep : g.half * 2, d: g.turn & 1 ? g.half * 2 : GATE.deep,
    base: GATE.crown, top: GATE.top - 6, detail: "gate" as const,
  })),
  { x: BELFRY.x, y: BELFRY.y, w: BELFRY.half * 2, d: BELFRY.half * 2, base: 0, top: BELFRY.top, detail: "wall" },
  { x: FOUNTAIN.x, y: FOUNTAIN.y, w: FOUNTAIN.r * 1.7, d: FOUNTAIN.r * 1.7, base: 0, top: FOUNTAIN.lip, detail: "wall" },
  ...STALLS.map((s) => ({ x: s.x, y: s.y, w: STALL.w, d: STALL.d, base: 0, top: STALL.top, detail: "timber" as const })),
];

/** The only one of its doors that opens. */
export const TOWN_DOORWAYS: readonly Doorway[] = [{
  id: "tavern", site: "tavern", x: TAVERN.x, y: TAVERN.y - TAVERN.d / 2, halfW: TAVERN.doorW / 2 + 4,
  noticeAt: 52, enterAt: 17, doorstepY: TAVERN.y - TAVERN.d / 2 - 42, leaves: [houseLeaf(TAVERN)],
}];

// -------------------------------------------------------------- underfoot

// 0 nothing of the town's, 1 trodden earth, 2 cobbles, 3 the flags of the square.
const inRect = (x: number, y: number, x0: number, y0: number, x1: number, y1: number) => x > x0 && x < x1 && y > y0 && y < y1;

/** What the ground is, within the walls and just outside the gates. */
export function pavedAt(x: number, y: number): 0 | 1 | 2 | 3 {
  if (inRect(x, y, SQUARE.x0, SQUARE.y0, SQUARE.x1, SQUARE.y1)) return 3;
  if (inRect(x, y, TOWN.x0 - 26, STREET - 30, SQUARE.x0 + 1, STREET + 30)) return 2;
  if (inRect(x, y, LANE - 19, STREET, LANE + 19, TOWN.y1 + 26)) return 2;
  return inTown(x, y) ? 1 : 0;
}

/** Lamplight on the ground, 0 to 1, worked out once in four-unit squares. */
const LAMP_CELL = 4;
const LW = Math.ceil((TOWN.x1 - TOWN.x0) / LAMP_CELL);
const LH = Math.ceil((TOWN.y1 - TOWN.y0) / LAMP_CELL);
let lampMap: Float32Array | null = null;
function bakeLamps(): Float32Array {
  const map = new Float32Array(LW * LH);
  for (let j = 0; j < LH; j++) {
    for (let i = 0; i < LW; i++) {
      const x = TOWN.x0 + (i + 0.5) * LAMP_CELL;
      const y = TOWN.y0 + (j + 0.5) * LAMP_CELL;
      let best = 0;
      for (const [lx, ly] of LAMPS) best = Math.max(best, 1 - Math.hypot(x - lx, y - ly) / 58);
      for (const h of TOWN_HOUSES) {
        if (!h.lived) continue;
        const [across, up] = unturn(h.turn ?? 0, x - h.x, y - h.y);
        const out = -h.d / 2 - up;
        if (out < -4 || out > 62 || Math.abs(across) > h.w / 2) continue;
        best = Math.max(best, 1 - Math.hypot((across - 12) / 42, out / 56));
        for (const at of h.windows.south) best = Math.max(best, (1 - Math.hypot((across + h.w / 2 - at) / 15, (out - 14) / 26)) * 0.7);
      }
      map[j * LW + i] = Math.max(0, best);
    }
  }
  return map;
}
export function townLamp(x: number, y: number): number {
  if (!inTown(x, y)) return 0;
  lampMap ??= bakeLamps();
  const i = Math.floor((x - TOWN.x0) / LAMP_CELL);
  const j = Math.floor((y - TOWN.y0) / LAMP_CELL);
  return lampMap[Math.min(LH - 1, j) * LW + Math.min(LW - 1, i)];
}
