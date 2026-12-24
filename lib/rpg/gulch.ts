// The gulch: a crack in the moor that goes on for longer than it should.
//
// She goes in at the south, under the moor and out again into a night of its
// own. Half way along, old masons put the stream through a culvert, with a
// bridge over it and a stair down beside it; the tunnel at the bottom of the
// stair is the labyrinth's (maze.ts). At the far end the rock goes straight up
// and the only way on is a rope, to a ledge and the trolls' front door.

import { Chamber, OPEN } from "@/lib/rpg/chamber";
import { gloomAbove, moorBeyond } from "@/lib/rpg/beyond";
import { TREE_DEAD_PINE } from "@/lib/rpg/art";
import { NPC_SHADE } from "@/lib/rpg/bestiary";
import { noise } from "@/lib/rpg/dither";
import { MUSHROOM_PATCH, REEDS, SPIRIT_WISP } from "@/lib/rpg/flora";
import { B, BG, GULCH, K, M, W, G } from "@/lib/rpg/palette";
import { ITEM_PURSE } from "@/lib/rpg/items";
import { BRAZIER } from "@/lib/rpg/props";
import { hash } from "@/lib/rpg/screen";
import { ASHLAR, BLACK, CULVERT, DIRT, FALL, FLAGS, MOSS, OUT, ROCK, STEP, WATER } from "@/lib/rpg/skins";
import { Site, type Plan } from "@/lib/rpg/site";
import { GULCH_DOORSTEP } from "@/lib/rpg/thresholds";
import { BARREL, BED, TRESTLE } from "@/lib/rpg/village";

const W0 = 768;
const D0 = 1504;
const MID = 384;
/** The bridge, the channel under it, and how far down that is. */
export const BRIDGE_Y = 648;
const CUT = 48;
const DEEP = -64;
/** The cliff at the end, and the height of its ledge. */
export const CLIFF_Y = 1328;
const LEDGE = 136;

/** The middle of the mouth of the mason's room, and how far up the wall it is. */
const MASONS = { x: 384, y: 456, up: 60 };

const near = (y: number, at: number, wide: number) => {
  const t = Math.max(0, 1 - Math.abs(y - at) / wide);
  return t * t * (3 - 2 * t);
};
/** Down the middle of it, and how wide it is there to one side. */
export const midAt = (y: number) =>
  MID + (Math.sin(y * 0.0098 + 0.4) * 104 + Math.sin(y * 0.021 + 1) * 34) * (1 - Math.max(near(y, 40, 190), near(y, BRIDGE_Y, 230), near(y, CLIFF_Y, 240)));
const halfAt = (y: number) =>
  50 + (noise(hash, 3, y, 90) - 0.3) * 34 + 146 * near(y, BRIDGE_Y, 190) + 128 * near(y, CLIFF_Y - 60, 230) - 14 * near(y, 60, 120);

export function gulch(): Plan {
  const c = new Chamber(W0, D0, MOSS, 0);
  const at = new Site(c);
  const crag = (x: number, y: number) => (noise(hash, x, y, 34) - 0.5) * 34 + (noise(hash, x + 90, y, 12) - 0.5) * 12;
  // The floor of it, and rock going up either side in shelves.
  c.each(0, 0, W0, D0, (i, x, y) => {
    const out = Math.abs(x - midAt(y)) - halfAt(y) - crag(x, y) * 0.6;
    const n = noise(hash, x, y, 40);
    c.floor[i] = out < 0 ? 0 : out < 16 ? 24 + n * 34 : out < 50 ? 52 + n * 44 : out < 110 ? 78 + n * 52 : 104 + n * 64;
    c.skin[i] = out < 0 && Math.abs(x - midAt(y)) < 20 + n * 22 ? DIRT : MOSS;
  });
  // The rock closes over the way in, and once more further on.
  const roofed = (y0: number, y1: number, low: number, high: number) =>
    c.each(0, y0, W0, y1, (i, x, y) => {
      if (c.floor[i] > 0) return;
      const d = (x - midAt(y)) / (halfAt(y) + 20);
      c.ceil[i] = Math.max(60, low + (high - low) * Math.sqrt(Math.max(0, 1 - d * d)) - noise(hash, x, y, 15) * 16);
      c.cap[i] = 130 + noise(hash, x, 9, 50) * 40;
    });
  roofed(24, 168, 50, 92);
  roofed(888, 936, 74, 128);
  c.arch({ x: MID, y: 24, to: "south", half: 26, deep: 16, base: 0, spring: 40, rise: 34, pointed: true, plain: true, stuff: { skin: DIRT, face: MOSS } });
  c.room(MID - 26, 0, MID + 26, 8, { floor: 0, ceil: OPEN, skin: OUT });
  at.way(MID - 32, -10, MID + 32, 22, { kind: "moor", x: GULCH_DOORSTEP.x, y: GULCH_DOORSTEP.y, yaw: Math.PI });

  // The culvert: a cut across from wall to wall, walled in stone.
  const [south, north] = [BRIDGE_Y - CUT, BRIDGE_Y + CUT];
  const [west, east] = [176, 592];
  c.each(west, south, east, north, (i, x, y) => {
    const wet = x > west + 72 && Math.abs(y - BRIDGE_Y) < 20;
    c.floor[i] = wet ? DEEP - 8 : DEEP;
    c.skin[i] = wet ? WATER : FLAGS;
    c.face[i] = ASHLAR;
    c.ceil[i] = OPEN;
  });
  // Dressed stone round the lip of it, for the faces that look into it.
  c.each(west - 16, south - 8, east + 16, north + 8, (i, x, y) => {
    if (c.floor[i] <= DEEP) return;
    c.face[i] = ASHLAR;
    if (x > west && x < east && (y < south || y > north) && c.floor[i] < 30) {
      c.floor[i] = 0;
      c.skin[i] = FLAGS;
    }
  });
  // Down beside the bridge, along the south wall of the cut.
  c.stair(west + 40, south - 40, 312, south, "east", DEEP, 0, { skin: STEP, face: ASHLAR });
  c.block(west, south - 40, west + 40, south, DEEP, { skin: FLAGS, face: ASHLAR });
  c.block(312, south - 40, 352, south, 0, { skin: FLAGS, face: ASHLAR });
  c.each(west, south - 48, 304, south - 40, (i) => {
    c.floor[i] = Math.max(12, c.floor[i] < 30 ? 12 : c.floor[i]);
    c.face[i] = ASHLAR;
    c.skin[i] = STEP;
  });
  // And on the far side of the bridge, where nobody meant to go, what fell out of the wall: a way back up for a jump.
  c.block(464, south, 504, south + 24, DEEP + 22, { skin: STEP, face: ASHLAR });
  c.block(424, south, 464, south + 24, DEEP + 43, { skin: STEP, face: ASHLAR });
  // The bridge, humped, with a wall along each side; and the water goes on under it.
  c.trims.push({ bend: { across: "y", mid: BRIDGE_Y, half: 32, spring: DEEP + 22, rise: 26, pointed: false }, base: DEEP - 8 });
  const hump = (y: number) => Math.sin(Math.max(0, Math.min(1, (y - south + 24) / (CUT * 2 + 48))) * Math.PI) * 18;
  c.each(MID - 32, south - 24, MID + 32, north + 24, (i, x, y) => {
    const rail = Math.abs(x - MID) > 24;
    c.floor[i] = rail ? 13 + hump(y) : Math.round(hump(y) / 3) * 3;
    c.skin[i] = rail ? STEP : FLAGS;
    c.face[i] = CULVERT;
    c.trim[i] = c.trims.length;
  });
  // One way along the bottom to the labyrinth, and one only the water takes.
  c.arch({ x: west, y: BRIDGE_Y, to: "west", half: 20, deep: 40, base: DEEP, spring: 34, rise: 22, stuff: { skin: FLAGS, face: ASHLAR, cap: 92 } });
  c.room(west - 56, BRIDGE_Y - 20, west - 40, BRIDGE_Y + 20, { floor: DEEP, ceil: DEEP + 70, cap: 96, skin: BLACK, face: BLACK, lid: BLACK });
  at.way(west - 60, BRIDGE_Y - 24, west - 26, BRIDGE_Y + 24, { kind: "realm", id: "maze", x: 392, y: 60, yaw: 0 });
  c.arch({ x: east, y: BRIDGE_Y, to: "east", half: 20, deep: 24, base: DEEP - 8, spring: 26, rise: 20, stuff: { skin: WATER, face: ASHLAR, cap: 92 } });
  c.room(east + 24, BRIDGE_Y - 20, east + 40, BRIDGE_Y + 20, { floor: DEEP - 8, ceil: DEEP + 50, cap: 90, skin: BLACK, face: BLACK, lid: BLACK });

  // The stream, down from a fall at the head of the gulch and over into the cut.
  const [fallX, fallY] = [MID + 118, CLIFF_Y - 50];
  const bed = (y: number) => {
    const t = near(y, fallY, 200);
    return (midAt(y) + halfAt(y) * 0.6 * (1 - t * 0.3)) * (1 - t) + fallX * t - 60 * near(y, north, 90) * (1 - t);
  };
  c.each(0, north, W0, CLIFF_Y, (i, x, y) => {
    if (c.floor[i] > 0 || (Math.abs(x - MID) < 36 && y < north + 24)) return;
    const d = Math.abs(x - bed(y));
    const pool = Math.hypot(x - fallX, (y - fallY) * 1.2);
    if (d > 9 && pool > 40) return;
    c.floor[i] = -4;
    c.skin[i] = WATER;
  });
  c.each(0, north - 8, W0, north, (i, x) => {
    if (Math.abs(x - bed(north + 4)) < 10 && c.floor[i] <= DEEP) c.skin[i] = WATER;
  });
  c.each(0, north, W0, north + 8, (i, x) => {
    if (Math.abs(x - bed(north + 4)) < 10) {
      c.skin[i] = WATER;
      c.floor[i] = -4;
      c.face[i] = FALL;
    }
  });

  // The cliff, and the ledge along the top of it.
  c.each(120, CLIFF_Y, W0 - 120, CLIFF_Y + 88, (i, x, y) => {
    if (Math.abs(x - MID) > 120 + crag(x, y)) {
      c.floor[i] = Math.max(c.floor[i], 150 + noise(hash, x, y, 30) * 46);
      return;
    }
    c.floor[i] = LEDGE;
    c.skin[i] = MOSS;
    c.face[i] = MOSS;
  });
  c.each(0, CLIFF_Y + 88, W0, D0, (i, x, y) => {
    c.floor[i] = 196 + noise(hash, x, y, 36) * 46;
    c.skin[i] = MOSS;
  });
  c.each(fallX - 14, CLIFF_Y, fallX + 14, CLIFF_Y + 88, (i, _, y) => {
    c.floor[i] = y < CLIFF_Y + 16 ? 166 : 172;
    c.face[i] = FALL;
    c.skin[i] = WATER;
  });
  c.arch({ x: MID, y: CLIFF_Y + 88, to: "north", half: 26, deep: 40, base: LEDGE, spring: 40, rise: 36, pointed: true, plain: true, stuff: { skin: DIRT, face: MOSS, cap: 236 } });
  c.room(MID - 26, CLIFF_Y + 128, MID + 26, CLIFF_Y + 144, { floor: LEDGE, ceil: LEDGE + 90, cap: 236, skin: BLACK, face: BLACK, lid: BLACK });
  at.way(MID - 30, CLIFF_Y + 116, MID + 30, CLIFF_Y + 150, { kind: "realm", id: "trolls", x: 600, y: 84, yaw: 0 });
  at.rope(MID - 34, CLIFF_Y - 14, CLIFF_Y + 24);

  // Where the mason slept: a room in the east wall, and two blocks to it that he
  // cut, each too high to step on to. It is the only part of the wall there is any getting up.
  const { x: rx, y: ry, up } = MASONS;
  c.each(rx, ry - 56, rx + 128, ry + 56, (i, x, y) => {
    if (c.floor[i] > 0) c.floor[i] = Math.max(c.floor[i], 132 + noise(hash, x, y, 26) * 34);
  });
  const shelf = new Set<number>();
  const rock = (x0: number, y0: number, x1: number, y1: number, floor: number) => {
    c.block(x0, y0, x1, y1, floor, { skin: FLAGS, face: ASHLAR, ceil: OPEN });
    c.each(x0, y0, x1, y1, (i) => shelf.add(i));
  };
  rock(rx - 96, ry - 36, rx - 48, ry + 12, up / 3);
  rock(rx - 48, ry - 24, rx, ry + 24, (up * 2) / 3);
  const cell = { skin: DIRT, face: ROCK, lid: ROCK, cap: 168 };
  c.arch({ x: rx, y: ry, to: "east", half: 20, deep: 24, base: up, spring: 28, rise: 20, pointed: true, plain: true, stuff: cell });
  c.room(rx + 24, ry - 36, rx + 104, ry + 36, { floor: up, ceil: up + 54, ...cell });
  c.vault(rx + 24, ry - 36, rx + 104, ry + 36, "y", up + 40, 18);
  c.each(rx, ry - 36, rx + 104, ry + 36, (i) => c.floor[i] === up && shelf.add(i));

  c.roughen(0, 24, W0, CLIFF_Y, (x, y) => (noise(hash, x, y, 34) - 0.5) * 7 + (noise(hash, x, y, 13) - 0.5) * 3);
  c.each(0, 0, W0, D0, (i, x, y) => {
    if (c.floor[i] !== 0 || (c.skin[i] !== DIRT && c.skin[i] !== MOSS) || Math.abs(y - BRIDGE_Y) < CUT + 50 && x < 360) c.rough[i] = 0;
  });

  // ---- what stands in it
  let seed = 5;
  const roll = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  /** Somewhere on the floor off to one side, at `y`; or nowhere, if there is no room. */
  const beside = (y: number, side: number, far: number): [number, number] | null => {
    const x = midAt(y) + side * halfAt(y) * far;
    const i = c.at(x, y);
    return i >= 0 && c.floor[i] === 0 && c.skin[i] !== WATER && Math.abs(y - BRIDGE_Y) > CUT + 34 ? [x, y] : null;
  };
  for (let y = 210; y < CLIFF_Y - 40; y += 46) {
    const side = roll() < 0.5 ? -1 : 1;
    const spot = beside(y + roll() * 30, side, 0.62 + roll() * 0.2);
    const tall = 58 + roll() * 46;
    if (spot) at.put(...spot, { sprite: TREE_DEAD_PINE, height: tall, solid: 5, scenery: true });
    const other = beside(y + roll() * 40, -side, 0.5 + roll() * 0.4);
    if (other) at.put(...other, { sprite: roll() < 0.5 ? MUSHROOM_PATCH : REEDS, height: roll() < 0.5 ? 9 : 14 });
  }
  // Things that are awake in here, and give what light there is at the bottom.
  for (const [y, far, up] of [[250, 0.5, 20], [400, -0.6, 26], [505, 0.4, 18], [800, -0.5, 24], [890, 0.4, 20], [1010, -0.6, 28], [1120, 0.5, 20], [1230, -0.7, 26]] as const) {
    const x = midAt(y) + halfAt(y) * far;
    at.put(x, y, { sprite: SPIRIT_WISP, height: 13, elevate: up, stands: 0 });
    at.glow(x, y, up + 12, 130, 0.6);
  }
  for (const [x, y] of [[MID - 48, south - 36], [MID + 48, south - 36], [MID - 48, north + 36], [MID + 48, north + 36]] as const) {
    at.put(x, y, { sprite: BRAZIER, height: 30, solid: 8 }).glow(x, y, 30, 110, 0.62);
  }
  at.torch(west + 4, BRIDGE_Y - 30, 40, 120).torch(west + 4, BRIDGE_Y + 30, 40, 120);
  at.torch(MID - 38, CLIFF_Y + 82, 42, 104).torch(MID + 38, CLIFF_Y + 82, 42, 104);
  at.glow(MID, 30, 40, 120, 0.8);
  at.who(midAt(520) - 62, 500, {
    sprite: NPC_SHADE, height: 30, solid: 6, id: "mason", reach: 42, label: "SPEAK TO THE MASON",
    interaction: {
      kind: "talk", name: "THE MASON",
      lines: [
        "I BUILT THAT BRIDGE. THE STREAM GOES UNDER IT, THE ROAD GOES OVER IT, AND I FELL OFF IT.",
        "THERE IS A STAIR DOWN TO THE WATER. THE DOOR AT THE BOTTOM OF IT IS THE LABYRINTH'S. THAT WAS NOT ONE OF MINE. I LIKE A STRAIGHT LINE.",
        "I SLEPT UP THERE IN THE EAST WALL, OUT OF THE DAMP. THE TWO BLOCKS ARE THE STEPS. I CUT THEM TO MY OWN SIZE. YOU WILL HAVE TO JUMP.",
        "GO ON NORTH AND THERE IS A CLIFF WITH A ROPE DOWN IT. THREE TROLLS LIVE AT THE TOP. THEY TAKE THE ROPE IN WHEN THEY REMEMBER.",
      ],
    },
  });

  at.put(rx + 88, ry + 20, { sprite: BED, height: 14, solid: 9 }).put(rx + 40, ry - 26, { sprite: BARREL, height: 14, solid: 5 });
  at.put(rx + 88, ry - 22, { sprite: TRESTLE, height: 13, solid: 7 });
  at.torch(rx + 100, ry, 34, 120).glow(rx - 4, ry, up + 26, 90, 0.7);
  at.who(rx + 70, ry - 8, {
    // It was scrolls before 25 December 2026, and whoever took those has had it.
    sprite: ITEM_PURSE, height: 12, elevate: 1, glow: true, id: "masons-scrolls", reach: 28, label: "TAKE THE MASON'S PAY",
    interaction: { kind: "pickup", item: "GOLD", gold: 120, onTake: "FOUR HUNDRED YEARS OF NOBODY TO SPEND IT ON. IT WOULD BE RUDE NOT TO." },
  });

  c.bake(at.lamps, (x, y) => {
    const z = c.heightAt(x, y);
    // The moon is over the far end, and shines on what faces it.
    return z === LEDGE ? 0.36 : z > 90 ? 0.56 : z > 20 ? 0.44 : z < -20 ? 0.24 : 0.34 + 0.12 * near(y, CLIFF_Y - 60, 260);
  });
  c.bluff = (i) => c.floor[i] > 20 && c.floor[i] !== LEDGE && !shelf.has(i);
  const sky = gloomAbove(0.42);
  const moor = moorBeyond(-0.7, 2);
  return {
    ...at, chamber: c, inks: { stone: [K, B, M, W], ground: [K, G, BG] }, haze: 900,
    beyond: moor, round: sky, thick: 60, palette: () => GULCH,
    leapt: [{ x: rx - 72, y: ry - 12 }, { x: rx - 24, y: ry }, { x: rx + 60, y: ry }],
    name: (x, y) => (x > rx && Math.abs(y - ry) < 40 ? "THE MASON'S ROOM" : y < 520 ? "THE GULCH" : y < 780 ? "THE CULVERT BRIDGE" : y < 1130 ? "THE GULCH" : y < CLIFF_Y ? "THE ROPE CLIFF" : "THE TROLLS' LEDGE"),
    air: "wind",
  };
}
