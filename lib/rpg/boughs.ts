// The treehouses of the enchanted forest, as numbers: where every trunk, deck,
// hut and bridge is, and what may be walked on.
//
// They are seen from two places, the ground under them and the decks themselves,
// and everything that has to agree about them (what is drawn, what is walked on,
// where the forest leaves room for them) reads it from here. It is all on the
// moor's own measure; the place up there (canopy.ts) is the same, moved over.

/** The middle of the glade, and of the ring of houses over it. */
export const FOREST_POS = { x: 1290, y: 2430 };
/** The glade is open to here; the wood is at its thickest beyond it, and gives out by there. */
export const GLADE_R = 318;
export const FOREST_R = 455;

/** Everything up there is inside a square this far each way from the middle. */
export const REACH = 340;

export type Blossom = "green" | "bloom" | "gold";

/** A great tree with a house in it: how thick, how high its floor is, and how high it goes. */
export interface Host {
  x: number;
  y: number;
  girth: number;
  floor: number;
  tall: number;
  leaf: Blossom;
}
/** A round of planks. Two that touch are one floor, and are at one height. */
export interface Deck {
  x: number;
  y: number;
  r: number;
  h: number;
  /** Which way its planks are laid. */
  lay: number;
}
/** A round house on a deck. `door` is the way it faces, from north round by east. */
export interface Hut {
  x: number;
  y: number;
  r: number;
  h: number;
  door: number;
  /** Where its windows are, the same way. */
  windows: readonly number[];
  thatch: Blossom | "blue";
}
/** A bridge of planks and rope from the edge of one deck to the edge of another. */
export interface Span {
  x0: number;
  y0: number;
  h0: number;
  x1: number;
  y1: number;
  h1: number;
  long: number;
  /** How far it hangs down in the middle. */
  sag: number;
}

const at = <T extends { x: number; y: number }>(p: T): T => ({ ...p, x: FOREST_POS.x + p.x, y: FOREST_POS.y + p.y });

export const HOSTS: readonly Host[] = ([
  // By the ladder, the cottage, the garden, the elder tree, the lamplighter's, the nest.
  { x: 30, y: -211, girth: 15, floor: 84, tall: 226, leaf: "green" },
  { x: -216, y: -92, girth: 14, floor: 96, tall: 236, leaf: "bloom" },
  { x: -206, y: 90, girth: 14, floor: 108, tall: 244, leaf: "gold" },
  { x: 4, y: 136, girth: 25, floor: 118, tall: 300, leaf: "green" },
  { x: 208, y: -42, girth: 13, floor: 100, tall: 232, leaf: "gold" },
  { x: 252, y: 166, girth: 12, floor: 138, tall: 262, leaf: "bloom" },
  // And the rook's, which no bridge goes to.
  { x: 58, y: 312, girth: 12, floor: 204, tall: 316, leaf: "green" },
] satisfies Host[]).map(at);

export const DECKS: readonly Deck[] = ([
  { x: -10, y: -196, r: 50, h: 84, lay: 0.1 },
  { x: -186, y: -116, r: 54, h: 96, lay: 0.9 },
  { x: -236, y: -178, r: 56, h: 96, lay: 0.9 },
  { x: -176, y: 70, r: 54, h: 108, lay: 2.2 },
  { x: 4, y: 110, r: 66, h: 118, lay: 1.5 },
  { x: 84, y: 176, r: 67, h: 118, lay: 1.5 },
  { x: 178, y: -64, r: 50, h: 100, lay: 0.6 },
  { x: 232, y: -116, r: 50, h: 100, lay: 0.6 },
  { x: 236, y: 150, r: 38, h: 138, lay: 0.3 },
  { x: 46, y: 290, r: 36, h: 204, lay: 1.1 },
] satisfies Deck[]).map(at);

/** A toadstool big enough to stand on. The only way on to one is to jump, and the same goes for what they lead to. */
export interface Cap {
  x: number;
  y: number;
  r: number;
  h: number;
}
export const CAPS: readonly Cap[] = ([
  // Up from the glade to the first of the decks, for whoever will not use a ladder.
  { x: 40, y: -306, r: 17, h: 19 },
  { x: 96, y: -290, r: 17, h: 38 },
  { x: 112, y: -235, r: 17, h: 57 },
  { x: 78, y: -190, r: 17, h: 74 },
  // And round the back of the elder tree, up to the rook's.
  { x: -60, y: 195, r: 17, h: 135 },
  { x: -104, y: 232, r: 17, h: 152 },
  { x: -78, y: 284, r: 17, h: 169 },
  { x: -23, y: 303, r: 17, h: 186 },
] satisfies Cap[]).map(at);
/** Which deck has a gap in its railing for which of them. */
const STEPS_OFF = [[0, 3], [4, 4], [9, 7]] as const;

export const HUTS: readonly Hut[] = ([
  { x: -236, y: -178, r: 40, h: 96, door: 0.7, windows: [2.1, -0.6, -2.3], thatch: "bloom" },
  { x: 84, y: 176, r: 46, h: 118, door: -2.32, windows: [-0.9, 0.5, 2.6, 1.55], thatch: "green" },
  { x: 232, y: -116, r: 36, h: 100, door: -0.8, windows: [-2.3, 0.7, 2.2], thatch: "blue" },
] satisfies Hut[]).map(at);
/** How high a hut's wall is, and its door; how far to either side of its middle that opens. */
export const EAVES = 42;
export const LINTEL = 34;
export const DOOR_HALF = 13;
/** How far a roof goes out past the wall under it, and up from it. */
export const OVERHANG = 9;
export const PEAK = 46;

/** Half as wide as a bridge is, how deep the planks of a deck are. */
export const SPAN_HALF = 15;
export const THICK = 5;

/** Bridges, by which deck they go from and to. */
const LINKS = [[0, 1], [1, 3], [3, 4], [4, 6], [6, 0], [5, 8]] as const;
export const SPANS: readonly Span[] = LINKS.map(([i, j]) => {
  const a = DECKS[i];
  const b = DECKS[j];
  const d = Math.hypot(b.x - a.x, b.y - a.y);
  const [ux, uy] = [(b.x - a.x) / d, (b.y - a.y) / d];
  // Let a little way into the edge of each, so that there is no crack.
  const [near, far] = [a.r - 3, b.r - 3];
  const long = d - near - far;
  return { x0: a.x + ux * near, y0: a.y + uy * near, h0: a.h, x1: b.x - ux * far, y1: b.y - uy * far, h1: b.h, long, sag: long * 0.075 };
});

/** The ladder, on the south side of the first of them: where it hangs, and where she stands at each end. */
export const LADDER = { x: DECKS[0].x, y: DECKS[0].y - DECKS[0].r - 3, high: DECKS[0].h, footY: DECKS[0].y - DECKS[0].r - 15, topY: DECKS[0].y - DECKS[0].r + 17 };

/** How high a bridge is, `u` along it. */
export function spanAt(s: Span, u: number): number {
  const q = Math.max(0, Math.min(1, u / s.long));
  return s.h0 + (s.h1 - s.h0) * q - s.sag * 4 * q * (1 - q);
}
/** Where a point is along a bridge, and how far off the middle of it. */
export function onSpan(s: Span, x: number, y: number): [u: number, v: number] {
  const [ux, uy] = [(s.x1 - s.x0) / s.long, (s.y1 - s.y0) / s.long];
  const [dx, dy] = [x - s.x0, y - s.y0];
  return [dx * ux + dy * uy, dx * uy - dy * ux];
}

/** The way round from a hut's middle to a point, off the way its door faces. */
const offDoor = (h: Hut, x: number, y: number) => {
  const a = Math.atan2(x - h.x, y - h.y) - h.door;
  return Math.atan2(Math.sin(a), Math.cos(a));
};
/** Whether something `body` across could be going in at the door there. */
function inDoor(h: Hut, x: number, y: number, body: number): boolean {
  const a = offDoor(h, x, y);
  return Math.abs(a) < 1.2 && Math.abs(Math.sin(a)) * Math.hypot(x - h.x, y - h.y) < DOOR_HALF - body;
}

/** What is underfoot up there, or null for the air. */
export function underfoot(x: number, y: number): number | null {
  for (const d of DECKS) if ((x - d.x) ** 2 + (y - d.y) ** 2 < d.r * d.r) return d.h;
  for (const s of SPANS) {
    const [u, v] = onSpan(s, x, y);
    if (u > -4 && u < s.long + 4 && Math.abs(v) < SPAN_HALF) return spanAt(s, u);
  }
  for (const c of CAPS) if ((x - c.x) ** 2 + (y - c.y) ** 2 < c.r * c.r) return c.h;
  return null;
}

/**
 * How much room there is round a point for something `body` across that has to
 * keep its feet on the planks: less than nought is over the edge, or in the wood.
 */
export function roomAt(x: number, y: number, body: number): number {
  let room = -Infinity;
  for (const d of DECKS) room = Math.max(room, d.r - body - Math.hypot(x - d.x, y - d.y));
  for (const s of SPANS) {
    const [u, v] = onSpan(s, x, y);
    // On to the deck at each end by a stride, or there is a step between them that is on neither.
    room = Math.max(room, Math.min(SPAN_HALF - body * 0.6 - Math.abs(v), u + body + 8, s.long + body + 8 - u));
  }
  for (const c of CAPS) room = Math.max(room, c.r - body * 0.4 - Math.hypot(x - c.x, y - c.y));
  for (const t of HOSTS) room = Math.min(room, Math.hypot(x - t.x, y - t.y) - t.girth * 1.06 - body);
  for (const h of HUTS) {
    if (inDoor(h, x, y, body * 0.7)) continue;
    room = Math.min(room, Math.abs(Math.hypot(x - h.x, y - h.y) - h.r) - body);
  }
  return room;
}

// ---------------------------------------------------------------- in the air

/** A way off the edge of a deck: which way it is from the middle, and how far to either side it goes. */
export interface Gap {
  a: number;
  half: number;
}
/** Where round the edge of each deck there is a way off it, and none of the railing. */
export const GAPS: readonly (readonly Gap[])[] = DECKS.map((d, n) => {
  const out: Gap[] = [];
  for (const s of SPANS) {
    for (const [x, y] of [[s.x0, s.y0], [s.x1, s.y1]]) {
      const r = Math.hypot(x - d.x, y - d.y);
      if (Math.abs(r - d.r) < 6) out.push({ a: Math.atan2(x - d.x, y - d.y), half: (SPAN_HALF + 2) / d.r });
    }
  }
  if (n === 0) out.push({ a: Math.PI, half: 13 / d.r });
  for (const [deck, cap] of STEPS_OFF) {
    if (deck === n) out.push({ a: Math.atan2(CAPS[cap].x - d.x, CAPS[cap].y - d.y), half: 15 / d.r });
  }
  return out;
});
const turnOff = (a: number, b: number) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)));
/** Whether a deck has its railing, that way from the middle of it. */
export function railed(n: number, a: number): boolean {
  const d = DECKS[n];
  const [x, y] = [d.x + Math.sin(a) * (d.r - 2.5), d.y + Math.cos(a) * (d.r - 2.5)];
  return !GAPS[n].some((g) => turnOff(a, g.a) < g.half) && !DECKS.some((o) => o !== d && Math.hypot(x - o.x, y - o.y) < o.r - 3);
}

/** A foot this far short of the top of a thing still gets on to it. */
export const LIP = 6;
/** How tall whoever is in the air is, and how far up a railing the feet have to be to go over it. */
export const HEAD = 32;
const OVER_RAIL = 9;

/**
 * The same as `roomAt` for somebody off the ground, with their feet at `z`:
 * there is nothing they have to keep over, only what they cannot go through.
 */
export function roomAloft(x: number, y: number, z: number, body: number): number {
  let room = Infinity;
  for (const t of HOSTS) if (z < t.tall) room = Math.min(room, Math.hypot(x - t.x, y - t.y) - t.girth * 1.06 - body);
  for (const h of HUTS) {
    if (z + HEAD < h.h || z > h.h + EAVES + PEAK || inDoor(h, x, y, body * 0.7)) continue;
    room = Math.min(room, Math.abs(Math.hypot(x - h.x, y - h.y) - h.r) - body);
  }
  /** Boards at a height, and how far outside the edge of them this is. */
  const boards = (h: number, out: number) => {
    if (z < h - LIP && z + HEAD > h - THICK) room = Math.min(room, out - 4);
  };
  DECKS.forEach((d, n) => {
    const out = Math.hypot(x - d.x, y - d.y) - d.r;
    boards(d.h, out);
    if (Math.abs(out) < body && z > d.h - LIP && z < d.h + OVER_RAIL && railed(n, Math.atan2(x - d.x, y - d.y))) room = Math.min(room, Math.abs(out) - body);
  });
  for (const c of CAPS) boards(c.h, Math.hypot(x - c.x, y - c.y) - c.r);
  for (const s of SPANS) {
    const [u, v] = onSpan(s, x, y);
    if (u < -20 || u > s.long + 20 || Math.abs(v) > 40) continue;
    const h = spanAt(s, u);
    boards(h, Math.hypot(Math.max(0, -u, u - s.long), Math.max(0, Math.abs(v) - SPAN_HALF)) || -1);
    const side = Math.abs(Math.abs(v) - SPAN_HALF);
    if (u > 4 && u < s.long - 4 && z > h - LIP && z < h + OVER_RAIL) room = Math.min(room, side - body * 0.6);
  }
  return room;
}
/** The boards overhead there, for a head to meet; or none. */
export function boardsOver(x: number, y: number, z: number): number {
  const on = underfoot(x, y);
  return on !== null && z < on - LIP ? on - THICK : Infinity;
}

/**
 * Where a move ends that has a certain amount of room everywhere: along the edge
 * of whatever is in the way of it, which among round things is never straight.
 */
export function slide(room: (x: number, y: number) => number, fromX: number, fromY: number, toX: number, toY: number): { x: number; y: number } {
  if (room(toX, toY) >= 0) return { x: toX, y: toY };
  const from = { x: fromX, y: fromY };
  // Caught on something already: no further into it than this, which leaves going along it and away.
  const least = Math.min(0, room(fromX, fromY));
  // Back off whatever it is, by the shortest way.
  let [x, y] = [toX, toY];
  for (let k = 0; k < 4; k++) {
    const short = room(x, y) - least;
    if (short >= 0) break;
    const [gx, gy] = [room(x + 0.2, y) - room(x - 0.2, y), room(x, y + 0.2) - room(x, y - 0.2)];
    const g = Math.hypot(gx, gy);
    if (g < 1e-6) return from;
    x += (gx / g) * (0.01 - short);
    y += (gy / g) * (0.01 - short);
  }
  const far = Math.hypot(toX - fromX, toY - fromY);
  return room(x, y) >= least && Math.hypot(x - fromX, y - fromY) <= far * 1.01 ? { x, y } : from;
}

/** Whether a point `z` up in the air is inside something that cannot be seen through. */
export function solidAt(x: number, y: number, z: number): boolean {
  for (const t of HOSTS) if (z < t.tall && (x - t.x) ** 2 + (y - t.y) ** 2 < (t.girth * 1.05) ** 2) return true;
  for (const h of HUTS) {
    const up = z - h.h;
    if (up < -THICK || up > EAVES + PEAK) continue;
    const d = Math.hypot(x - h.x, y - h.y);
    if (up > EAVES) {
      if (Math.abs(d - (h.r + OVERHANG) * (1 - (up - EAVES) / PEAK)) < 4) return true;
    } else if (Math.abs(d - h.r) < 3 && !(up < LINTEL && inDoor(h, x, y, 1))) return true;
  }
  const floor = underfoot(x, y);
  return floor !== null && z < floor + 1 && z > floor - THICK;
}

/** How near a point is to anything of theirs overhead: nought is under it. */
export function fromBoughs(x: number, y: number): number {
  let d = Infinity;
  for (const k of DECKS) d = Math.min(d, Math.hypot(x - k.x, y - k.y) - k.r);
  for (const s of SPANS) {
    const [u, v] = onSpan(s, x, y);
    d = Math.min(d, Math.hypot(Math.max(0, -u, u - s.long), Math.max(0, Math.abs(v) - SPAN_HALF)));
  }
  return Math.max(0, d);
}
