// The black tower: two floors of stair round a shaft with fire at the bottom
// of it, and a crown of spikes at the top.
//
// The stair goes up round the inside of the wall, and there is no rail. From
// anywhere on it the rest of the climb is across the way and overhead.

import { Chamber, NONE, OPEN, SOLID } from "@/lib/rpg/chamber";
import { moorBeyond } from "@/lib/rpg/beyond";
import { ITEM_EGG } from "@/lib/rpg/items";
import { B, BLACK_TOWER, BM, BR, K, M, R } from "@/lib/rpg/palette";
import { BASALT, LAVA, MARBLE, OUT, STEP, BLACK } from "@/lib/rpg/skins";
import { Site, type Passage, type Plan } from "@/lib/rpg/site";

/** The middle of a floor of it, how far that is from the walls, and how wide the stair is. */
const MID = 184;
const WALL = 144;
const WIDE = 56;
/** How far she climbs along each wall. */
const CLIMB = 66;
/** Just inside the door at the top of a floor. */
const HEAD = { x: MID + WALL - 26, y: MID - WALL + WIDE / 2, yaw: -Math.PI / 2 };
const INKS = { stone: [K, B, M, BM], ground: [K, R, BR] };

/**
 * One floor of it: in at the south, up along the west wall, the north and the
 * east, with a landing at each corner, and out over where she came in.
 * `sky` is how far up its door is; `down` and `up`, where its ends lead.
 */
function shaft(sky: number, down: Passage, up: Passage): Plan {
  const c = new Chamber(MID * 2, MID * 2, BASALT, 0);
  const at = new Site(c);
  const [near, far] = [MID - WALL, MID + WALL];
  const [a, b] = [near + WIDE, far - WIDE];
  const top = CLIMB * 3;
  c.room(near, near, far, far, { floor: -100, ceil: top + 150, skin: LAVA });
  c.block(near, near, far - WIDE, a, 0, { skin: BASALT });
  c.stair(near, a, a, b, "north", 0, CLIMB, { skin: STEP }, undefined, 2);
  c.block(near, b, a, far, CLIMB, { skin: BASALT });
  c.stair(a, b, b, far, "east", CLIMB, CLIMB * 2, { skin: STEP }, undefined, 2);
  c.block(b, b, far, far, CLIMB * 2, { skin: BASALT });
  c.stair(b, a, far, b, "south", CLIMB * 2, top, { skin: STEP }, undefined, 2);
  c.block(b, near, far, a, top, { skin: BASALT });
  // A post at each inside corner, all the way up.
  for (const [px, py] of [[a, a], [a, b], [b, b], [b, a]] as const) c.block(px === a ? a - 8 : b, py === a ? a - 8 : b, px === a ? a : b + 8, py === a ? a : b + 8, SOLID);

  c.arch({ x: MID, y: near + 8, to: "south", half: 20, deep: 32, base: 0, spring: 40, rise: 34, pointed: true, stuff: { skin: BASALT } });
  c.room(MID - 20, near - 32, MID + 20, near - 24, { floor: 0, ceil: OPEN, skin: down.kind === "moor" ? OUT : BLACK, face: BLACK });
  at.way(MID - 20, near - 32, MID + 20, near - 12, down);
  const door = near + WIDE / 2;
  c.arch({ x: far - 8, y: door, to: "east", half: 16, deep: 24, base: top, spring: 40, rise: 30, pointed: true, stuff: { skin: BASALT } });
  c.room(far + 16, door - 16, far + 24, door + 16, { floor: top, ceil: top + 90, skin: BLACK, face: BLACK, lid: BLACK });
  at.way(far + 6, door - 16, far + 30, door + 16, up);
  // Windows, over the first two landings.
  for (const [x, y, to, z] of [[near + 8, b + WIDE / 2, "west", CLIMB], [b + WIDE / 2, far - 8, "north", CLIMB * 2], [near + 8, MID, "west", CLIMB / 2 + 6]] as const) {
    c.arch({ x, y, to, half: 12, deep: 24, base: z + 18, spring: 32, rise: 28, pointed: true });
    const ns = to === "north";
    c.room(ns ? x - 12 : near - 24, ns ? far + 16 : y - 12, ns ? x + 12 : near - 16, ns ? far + 24 : y + 12, { floor: z + 18, ceil: OPEN, skin: OUT });
    at.glow(ns ? x : near + 2, ns ? far - 2 : y, z + 50, 110, 0.7);
  }
  at.torch(near + 7, near + 28, 46, 140).torch(near + 28, far - 7, 46, 140).torch(far - 7, far - 28, 46, 140).torch(far - 28, near + 7, 46, 140);
  at.torch(MID - 30, near + 7, 46, 110).torch(MID + 30, near + 7, 46, 110);
  for (const [x, y] of [[MID, MID], [MID - 60, MID + 60], [MID + 60, MID - 60]] as const) at.glow(x, y, -30, 260, 0.9);
  if (down.kind === "moor") at.glow(MID, near - 24, 40, 110, 0.8);
  c.bake(at.lamps, () => 0.2);
  const view = moorBeyond(-1.1, sky);
  return {
    ...at, chamber: c, inks: INKS, haze: 1200, beyond: view, palette: () => BLACK_TOWER, name: () => "THE BLACK TOWER", air: "hall",
  };
}

export const blackTower = (out: { x: number; y: number }): Plan =>
  shaft(0, { kind: "moor", ...out, yaw: Math.PI }, { kind: "realm", id: "loft", x: MID, y: 62, yaw: 0 });

export const blackLoft = (): Plan =>
  shaft(
    230,
    { kind: "realm", id: "tower", ...HEAD },
    { kind: "realm", id: "summit", x: 200, y: 92, yaw: 0 },
  );

/** The top. Whatever keeps it is dead before there is any way on from here. */
export function blackSummit(): Plan {
  const c = new Chamber(400, 560, BASALT, 0);
  const at = new Site(c);
  const [x, y] = [200, 200];
  c.each(0, 0, 400, 560, (i) => (c.floor[i] = NONE));
  c.round(x, y, 144, { floor: 0, ceil: OPEN, skin: BASALT });
  // Teeth round the edge of it, every third one a spike.
  c.each(40, 40, 360, 360, (i, px, py) => {
    const d = Math.hypot(px - x, py - y);
    if (d < 128 || d >= 144) return;
    const a = Math.atan2(px - x, py - y);
    if (Math.abs(a) < 0.2) return;
    // How near the middle of its own tooth, and whether that one is a spike.
    const turn = ((a + Math.PI) / (Math.PI * 2)) * 16;
    const off = Math.abs(turn - Math.floor(turn) - 0.5) * 2;
    const tall = Math.floor(turn) % 2 === 0;
    c.floor[i] = tall ? Math.max(15, 104 * (1 - off * 1.15) * (1 - Math.abs(d - 136) / 22)) : off < 0.55 ? 26 : 14;
  });
  // The head of the stair she came up by.
  c.stair(x - 20, 72, x + 20, 104, "north", -24, 0, { skin: STEP });
  c.block(x - 20, 56, x + 20, 72, -24, { skin: BLACK });
  for (const s of [-1, 1]) c.block(x + s * 24 - 4, 56, x + s * 24 + 4, 104, 14);
  at.way(x - 20, 50, x + 20, 74, { kind: "realm", id: "loft", ...HEAD });
  // The stair of light. It is not there until it is.
  const flight = (o: Chamber, q: number) =>
    o.each(x - 24, 344, x + 24, 536, (i, _, py) => {
      const k = Math.floor((py - 344) / 16);
      o.floor[i] = k < q * 12 ? 4 + k * 9 : NONE;
      o.skin[i] = MARBLE;
      o.face[i] = MARBLE;
      o.lit[i] = 1;
      o.high[i] = 4 + k * 9;
    });
  at.changes.push({ id: "sky-stair", takes: 4, set: flight });
  at.way(x - 24, 500, x + 24, 540, { kind: "realm", id: "heavens", x: 400, y: 70, yaw: 0 });
  c.block(x - 12, 288, x + 12, 312, 10);
  at.brazier(x - 92, y - 40, 170).brazier(x + 92, y - 40, 170).brazier(x - 80, y + 60, 170).brazier(x + 80, y + 60, 170);
  at.who(x, 300, {
    sprite: ITEM_EGG, height: 16, stands: 10, glow: true, id: "tower-egg", reach: 40, label: "TAKE THE EGG",
    interaction: { kind: "pickup", item: "EGG", kept: "crown", onTake: "AN EGG AS BIG AS YOUR HEAD, AND WARM. SOMETHING IN IT KNOCKS BACK. THE DRAGON WILL WANT THIS." },
  });
  c.bake(at.lamps, () => 0.36);
  const view = moorBeyond(-1.1, 520);
  return {
    ...at, chamber: c, inks: INKS, haze: 0, beyond: view, round: view, thick: 400,
    palette: () => BLACK_TOWER, name: () => "TOP OF THE BLACK TOWER", air: "wind",
  };
}
