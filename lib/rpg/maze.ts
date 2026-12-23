// The labyrinth, under the gulch. Nobody drew this: it comes out of a seed, the
// same way each time, with some extra ways through knocked in it so that there
// is always more than one way round to anywhere.
//
// It has four quarters, and each is built of something else, so she can tell
// where she has been. In the middle is a room, and in the room is the bull. The
// short way back is a door that only opens for whoever has the thread.

import { SPIRIT_WISP } from "@/lib/rpg/flora";
import { gloomAbove } from "@/lib/rpg/beyond";
import { Chamber, OPEN, SOLID } from "@/lib/rpg/chamber";
import { ITEM_THREAD } from "@/lib/rpg/items";
import { B, BG, G, K, LABYRINTH, W, Y } from "@/lib/rpg/palette";
import { BIG_SKULL, RIBS, TOADSTOOLS } from "@/lib/rpg/props";
import { ASHLAR, BASALT, BLACK, BONES, CARPET, DIRT, FLAGS, GOLD, MARBLE, MOSS, PLANKS, ROCK, WATER, type Skin } from "@/lib/rpg/skins";
import { Site, type Plan } from "@/lib/rpg/site";

const N = 13;
const PITCH = 56;
const EDGE = 32;
const LANE = 40;
const SIDE = EDGE * 2 + N * PITCH - 16;
const HIGH = 74;
/** The middle: squares MID0 to MID1 each way are the bull's. */
const MID0 = 4;
const MID1 = 8;
const GATE_COL = 6;
const mid = (n: number) => EDGE + n * PITCH + LANE / 2;

/** Which of a square's four sides are open: east, north. */
function carve(): { east: boolean[]; north: boolean[] } {
  const east = new Array<boolean>(N * N).fill(false);
  const north = new Array<boolean>(N * N).fill(false);
  const heart = (x: number, y: number) => x >= MID0 && x <= MID1 && y >= MID0 && y <= MID1;
  // The straight way in from the door, which is only a way once the door is open.
  const kept = (x: number, y: number) => heart(x, y) || (x === GATE_COL && y > 0 && y < MID0);
  const been = new Set<number>();
  let seed = 41;
  const roll = (n: number) => Math.floor(((seed = (seed * 16807) % 2147483647) / 2147483647) * n);
  const open = (x: number, y: number, dx: number, dy: number) => {
    if (dx > 0) east[y * N + x] = true;
    else if (dx < 0) east[y * N + x - 1] = true;
    else if (dy > 0) north[y * N + x] = true;
    else north[(y - 1) * N + x] = true;
  };
  const stack = [[GATE_COL, 0]];
  been.add(GATE_COL);
  while (stack.length > 0) {
    const [x, y] = stack[stack.length - 1];
    const next = [[1, 0], [-1, 0], [0, 1], [0, -1]].filter(([dx, dy]) => {
      const [u, v] = [x + dx, y + dy];
      return u >= 0 && v >= 0 && u < N && v < N && !kept(u, v) && !been.has(v * N + u);
    });
    if (next.length === 0) {
      stack.pop();
      continue;
    }
    const [dx, dy] = next[roll(next.length)];
    open(x, y, dx, dy);
    been.add((y + dy) * N + x + dx);
    stack.push([x + dx, y + dy]);
  }
  for (let k = 0, made = 0; k < 400 && made < 16; k++) {
    const [x, y] = [roll(N - 1), roll(N - 1)];
    const up = roll(2) === 1;
    if (kept(x, y) || kept(x + (up ? 0 : 1), y + (up ? 1 : 0))) continue;
    const side = up ? north : east;
    if (side[y * N + x]) continue;
    side[y * N + x] = true;
    made++;
  }
  // Two ways in to the middle, on the sides away from the door, and the one that is shut.
  north[MID1 * N + 5] = true;
  east[7 * N + MID0 - 1] = true;
  for (let y = 1; y < MID0; y++) north[y * N + GATE_COL] = true;
  return { east, north };
}

/** What each quarter is built of, and floored with. */
const quarter = (x: number, y: number): { face: Skin; skin: Skin } =>
  y < SIDE / 2 ? (x < SIDE / 2 ? { face: MOSS, skin: MOSS } : { face: BASALT, skin: BASALT }) : x < SIDE / 2 ? { face: BONES, skin: DIRT } : { face: MARBLE, skin: MARBLE };

export function maze(): Plan {
  const c = new Chamber(SIDE, SIDE, ASHLAR, 0);
  const at = new Site(c);
  const { east, north } = carve();
  c.each(0, 0, SIDE, SIDE, (i, x, y) => {
    c.face[i] = quarter(x, y).face;
    const rim = x < EDGE - 8 || y < EDGE - 8 || x > SIDE - EDGE + 8 || y > SIDE - EDGE + 8;
    c.floor[i] = rim ? SOLID : HIGH;
    c.ceil[i] = OPEN;
    c.skin[i] = ROCK;
  });
  // To anybody drawing it, what stands up is stone.
  c.bluff = (i) => c.floor[i] > 60;
  const lane = (x0: number, y0: number, x1: number, y1: number) => c.each(x0, y0, x1, y1, (i, x, y) => {
    c.floor[i] = 0;
    c.skin[i] = quarter(x, y).skin;
  });
  for (let y = 0; y < N; y++) {
    for (let x = 0; x < N; x++) {
      const [px, py] = [EDGE + x * PITCH, EDGE + y * PITCH];
      lane(px, py, px + LANE, py + LANE);
      if (east[y * N + x]) lane(px + LANE, py, px + PITCH, py + LANE);
      if (north[y * N + x]) lane(px, py + LANE, px + LANE, py + PITCH);
    }
  }

  // The middle. Four pillars, which are there for him to run into.
  const [h0, h1] = [EDGE + MID0 * PITCH, EDGE + MID1 * PITCH + LANE];
  c.room(h0, h0, h1, h1, { floor: 0, skin: FLAGS, face: ASHLAR });
  c.each(h0 - 16, h0 - 16, h1 + 16, h1 + 16, (i) => {
    if (c.floor[i] > 0) {
      c.floor[i] = 104;
      c.face[i] = ASHLAR;
    }
  });
  const [hx, hy] = [mid(6), mid(6)];
  c.round(hx, hy, 52, { skin: CARPET });
  c.round(hx, hy, 40, { skin: MARBLE });
  for (const [dx, dy] of [[-68, -68], [68, -68], [-68, 68], [68, 68]] as const) c.block(hx + dx - 12, hy + dy - 12, hx + dx + 12, hy + dy + 12, 116, { skin: GOLD, face: BASALT });
  // What it is all for, on the north side, up a step.
  c.block(hx - 28, h1 - 40, hx + 28, h1, 8, { skin: MARBLE, face: GOLD });
  c.each(hx - 12, h0 - 16, hx + 12, hy - 40, (i) => (c.skin[i] = CARPET));

  // The door across the straight way, and how it goes down into the floor.
  const gy = EDGE + LANE;
  const gx = EDGE + GATE_COL * PITCH;
  c.each(gx, gy, gx + LANE, gy + 16, (i) => {
    c.floor[i] = HIGH;
    c.face[i] = PLANKS;
    c.skin[i] = GOLD;
  });
  at.changes.push({
    id: "thread", takes: 2.6,
    set: (chamber, q) => chamber.each(gx, gy, gx + LANE, gy + 16, (i) => {
      chamber.floor[i] = HIGH * (1 - q);
      chamber.skin[i] = q < 1 ? GOLD : FLAGS;
    }),
  });

  // Out by the way she came, and where the stream has got in.
  c.arch({ x: gx + LANE / 2, y: EDGE, to: "south", half: 20, deep: 16, base: 0, spring: 40, rise: 20, plain: true, stuff: { skin: FLAGS, face: ASHLAR, cap: HIGH } });
  c.room(gx, 0, gx + LANE, 16, { floor: 0, ceil: 62, cap: HIGH, skin: BLACK, face: BLACK, lid: BLACK });
  c.each(gx, 0, gx + LANE, 8, (i) => (c.floor[i] = HIGH));
  at.way(gx - 8, 0, gx + LANE + 8, 24, { kind: "realm", id: "gulch", x: 200, y: 648, yaw: Math.PI / 2 });
  for (const [x, y] of [[2, 5], [10, 2], [1, 9], [11, 10]] as const) c.round(mid(x), mid(y), 13, { floor: -3, skin: WATER });

  // ---- light, and what stands about
  const lit: [number, number][] = [];
  for (let y = 0; y < N; y++) {
    for (let x = 0; x < N; x++) {
      if ((x * 2 + y * 3) % 5 !== 0 || (x >= MID0 && x <= MID1 && y >= MID0 && y <= MID1)) continue;
      lit.push([x, y]);
    }
  }
  for (const [x, y] of lit) {
    // On whichever side of the square there is a wall to hang it on.
    const to = !north[y * N + x] ? [0, 15] : !east[y * N + x] ? [15, 0] : x === 0 || !east[y * N + x - 1] ? [-15, 0] : null;
    if (to) at.torch(mid(x) + to[0], mid(y) + to[1], 44, 150);
    else at.put(mid(x), mid(y), { sprite: SPIRIT_WISP, height: 12, elevate: 30 }).glow(mid(x), mid(y), 34, 140, 0.8);
  }
  for (const [x, y] of [[-84, -84], [84, -84], [-84, 84], [84, 84]] as const) at.brazier(hx + x * 1.18, hy + y * 1.18, 190);
  at.glow(hx, h1 - 30, 70, 150, 0.9).glow(hx, hy, 120, 230, 0.5).glow(gx + 20, gy - 20, 44, 110, 0.7);
  for (const [x, y, s, h] of [[3, 11, BIG_SKULL, 15], [0, 7, RIBS, 13], [2, 9, RIBS, 12], [0, 12, BIG_SKULL, 11], [1, 3, TOADSTOOLS, 12], [3, 1, TOADSTOOLS, 14], [0, 5, TOADSTOOLS, 10], [9, 11, BIG_SKULL, 9], [12, 3, RIBS, 11]] as const) {
    at.put(mid(x) + 11, mid(y) + 11, { sprite: s, height: h });
  }
  at.put(hx - 92, hy + 96, { sprite: RIBS, height: 16 }).put(hx + 88, hy - 90, { sprite: BIG_SKULL, height: 15 }).put(hx + 100, hy + 50, { sprite: BIG_SKULL, height: 11 });
  at.who(hx, h1 - 20, {
    sprite: ITEM_THREAD, height: 13, elevate: 14, id: "thread", reach: 40, label: "TAKE THE THREAD",
    interaction: { kind: "pickup", item: "THREAD", onTake: "SOMEWHERE A DOOR HAS OPENED", kept: "bull" },
  });

  c.bake(at.lamps, () => 0.44);
  return {
    ...at, chamber: c, inks: { stone: [K, B, W], ground: [K, G, BG, Y] }, haze: 700,
    beyond: gloomAbove(0.7), palette: () => LABYRINTH,
    name: (x, y) => (x > h0 && x < h1 && y > h0 && y < h1 ? "THE BULL'S ROOM" : y < SIDE / 2 ? (x < SIDE / 2 ? "THE GREEN QUARTER" : "THE BLACK QUARTER") : x < SIDE / 2 ? "THE BONE QUARTER" : "THE WHITE QUARTER"),
    air: "cave", fine: 8, unmapped: true,
  };
}
