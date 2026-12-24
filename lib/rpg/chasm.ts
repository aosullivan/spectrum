// The chasm: what the trolls' hall is on the edge of. It has no other side and
// no bottom, only rocks with nothing under them and something shining a long
// way down.
//
// Three crystals are asleep on the rocks. Each one that is woken puts out a
// bridge of light to the next, and at the far end of the last is a star that
// somebody let fall. There is a way out up there as well, to the open air, so
// that it does not all have to be walked twice.

import { starsAllRound } from "@/lib/rpg/beyond";
import { Chamber, NONE, OPEN } from "@/lib/rpg/chamber";
import { noise } from "@/lib/rpg/dither";
import { SPIRIT_WISP } from "@/lib/rpg/flora";
import { ITEM_STAR } from "@/lib/rpg/items";
import { B, BC, BM, CHASM, K, M, W } from "@/lib/rpg/palette";
import { CRYSTAL_ASLEEP, CRYSTAL_BLUE, CRYSTAL_GOLD, CRYSTAL_ROSE, TOADSTOOLS } from "@/lib/rpg/props";
import { hash } from "@/lib/rpg/screen";
import { BLACK, DIRT, GEODE, GOLD, LIGHTWAY, STEP } from "@/lib/rpg/skins";
import { Site, type Plan } from "@/lib/rpg/site";
import { GULCH_DOORSTEP } from "@/lib/rpg/thresholds";

const W0 = 900;
const D0 = 1080;

interface Isle { x: number; y: number; r: number; z: number }
/** Where she comes out; the one with the first crystal; and so on round. */
const ISLES = {
  shore: { x: 452, y: 96, r: 76, z: 0 },
  rose: { x: 452, y: 330, r: 92, z: 40 },
  gold: { x: 168, y: 440, r: 78, z: 64 },
  blue: { x: 240, y: 716, r: 82, z: 96 },
  wide: { x: 556, y: 668, r: 122, z: 120 },
  top: { x: 640, y: 944, r: 84, z: 176 },
} as const satisfies Record<string, Isle>;

/** The rocks that go out to the little isle from the one with the first crystal, and the isle. */
const STONES: readonly Isle[] = [{ x: 584, y: 322, r: 28, z: 57 }, { x: 656, y: 338, r: 28, z: 74 }, { x: 728, y: 322, r: 28, z: 91 }];
const LITTLE: Isle = { x: 824, y: 338, r: 54, z: 108 };

export function chasm(): Plan {
  const c = new Chamber(W0, D0, GEODE, 0);
  const at = new Site(c);
  c.each(0, 0, W0, D0, (i) => {
    c.floor[i] = NONE;
    c.face[i] = GEODE;
  });
  const ragged = (x: number, y: number) => (noise(hash, x, y, 34) - 0.5) * 34 + (noise(hash, x, y, 13) - 0.5) * 12;
  const isle = (o: Isle) => c.each(o.x - o.r - 24, o.y - o.r - 24, o.x + o.r + 24, o.y + o.r + 24, (i, x, y) => {
    const d = Math.hypot(x - o.x, y - o.y) + ragged(x, y);
    if (d > o.r) return;
    c.floor[i] = o.z;
    c.ceil[i] = OPEN;
    c.skin[i] = d > o.r - 12 || noise(hash, x + 40, y, 40) > 0.5 ? GEODE : DIRT;
  });
  for (const o of Object.values(ISLES)) isle(o);
  // Small ones, that go nowhere.
  for (const [x, y, r, z] of [[300, 210, 24, 26], [640, 220, 30, 70], [330, 590, 18, 120], [700, 460, 26, 150], [90, 620, 22, 40], [420, 850, 28, 90], [800, 780, 24, 210], [440, 1010, 20, 230]] as const) isle({ x, y, r, z });

  // And some that do, if she can jump: off to the east, and there is no bridge to it.
  for (const o of STONES) c.round(o.x, o.y, o.r, { floor: o.z, ceil: OPEN, skin: GEODE, face: GEODE });
  isle(LITTLE);

  // Stone, where there is any: up from the shore, and up to the top.
  c.stair(452 - 24, 160, 452 + 24, 256, "north", 0, 40, { ceil: OPEN, skin: STEP, face: GEODE });
  c.stair(616 - 24, 776, 616 + 24, 880, "north", 120, 176, { ceil: OPEN, skin: STEP, face: GEODE });

  /** A bridge that is only there once `id` is awake: it comes out from one end. */
  const bridge = (id: string, x0: number, y0: number, x1: number, y1: number, half: number, from: number, to: number) => {
    const squares: [number, number][] = [];
    const far = Math.hypot(x1 - x0, y1 - y0);
    const [ux, uy] = [(x1 - x0) / far, (y1 - y0) / far];
    c.each(Math.min(x0, x1) - half, Math.min(y0, y1) - half, Math.max(x0, x1) + half, Math.max(y0, y1) + half, (i, x, y) => {
      const along = (x - x0) * ux + (y - y0) * uy;
      const off = Math.abs((x - x0) * uy - (y - y0) * ux);
      if (off < half && along > 0 && along < far && c.floor[i] <= NONE) squares.push([i, along / far]);
    });
    at.changes.push({
      id, takes: 2.4,
      set: (chamber, q) => {
        for (const [i, p] of squares) {
          const there = p <= q && q > 0;
          chamber.floor[i] = there ? from + (to - from) * p : NONE;
          chamber.skin[i] = chamber.face[i] = there ? LIGHTWAY : GEODE;
          chamber.ceil[i] = OPEN;
        }
      },
    });
  };
  bridge("crystal-rose", 400, 350, 210, 424, 21, ISLES.rose.z, ISLES.gold.z);
  bridge("crystal-gold", 180, 490, 226, 664, 21, ISLES.gold.z, ISLES.blue.z);
  bridge("crystal-blue", 296, 706, 470, 684, 21, ISLES.blue.z, ISLES.wide.z);
  const crystal = (o: Isle, dx: number, dy: number, id: string, woken: typeof CRYSTAL_ROSE, says: string) =>
    at.who(o.x + dx, o.y + dy, { sprite: CRYSTAL_ASLEEP, woken, height: 46, solid: 11, id, reach: 46, label: "WAKE THE CRYSTAL", interaction: { kind: "wake", says } })
      .glow(o.x + dx, o.y + dy, o.z + 30, 130, 0.8);
  crystal(ISLES.rose, 26, 34, "crystal-rose", CRYSTAL_ROSE, "IT SINGS   A WAY OPENS WEST");
  crystal(ISLES.gold, -30, 6, "crystal-gold", CRYSTAL_GOLD, "IT SINGS   A WAY OPENS NORTH");
  crystal(ISLES.blue, -24, 26, "crystal-blue", CRYSTAL_BLUE, "IT SINGS   A WAY OPENS EAST");

  /** A lump of the rock with a way through it, to somewhere that is not this. */
  const gate = (x: number, y: number, z: number, to: "north" | "south") => {
    const s = to === "north" ? 1 : -1;
    c.each(x - 60, y, x + 60, y + s * 56, (i, px, py) => {
      const d = Math.hypot((px - x) / 58, (py - y) / 74);
      if (d + (noise(hash, px, py, 16) - 0.5) * 0.3 > 1) return;
      c.floor[i] = z + 60 + 46 * (1 - d) + noise(hash, px, py, 12) * 22;
      c.skin[i] = c.face[i] = GEODE;
    });
    c.arch({ x, y, to, half: 20, deep: 40, base: z, spring: 34, rise: 30, pointed: true, plain: true, stuff: { skin: DIRT, face: GEODE, cap: z + 92 } });
    const back = y + s * 40;
    c.room(x - 20, Math.min(back, back + s * 16), x + 20, Math.max(back, back + s * 16), { floor: z, ceil: z + 70, cap: z + 92, skin: BLACK, face: BLACK, lid: BLACK });
    c.each(x - 20, back + s * 16, x + 20, back + s * 24, (i) => {
      c.floor[i] = z + 92;
      c.face[i] = BLACK;
    });
  };
  gate(452, 64, 0, "south");
  at.way(452 - 26, 0, 452 + 26, 38, { kind: "realm", id: "trolls", x: 910, y: 936, yaw: -Math.PI / 2 });
  gate(640, 1000, ISLES.top.z, "north");
  at.way(640 - 26, 1026, 640 + 26, 1070, { kind: "moor", ...GULCH_DOORSTEP, yaw: Math.PI });

  c.block(ISLES.top.x - 52, ISLES.top.y - 12, ISLES.top.x - 20, ISLES.top.y + 20, ISLES.top.z + 8, { skin: GOLD, face: GEODE });
  at.who(ISLES.top.x - 36, ISLES.top.y + 4, {
    sprite: ITEM_STAR, height: 17, elevate: 14, id: "star", reach: 44, label: "TAKE THE FALLEN STAR",
    interaction: { kind: "pickup", item: "FALLEN STAR", onTake: "IT IS WARM   AND IT HUMS" },
  }).glow(ISLES.top.x - 36, ISLES.top.y + 4, ISLES.top.z + 24, 150, 1);

  at.who(LITTLE.x + 14, LITTLE.y + 6, {
    sprite: ITEM_STAR, height: 10, elevate: 8, id: "star-splinter", reach: 32, label: "TAKE THE SPLINTER",
    interaction: { kind: "pickup", item: "SPLINTER", onTake: "A BIT THAT CAME OFF WHEN IT LANDED. IT GOES STRAIGHT TO THE HEAD OF THE STAFF AND STAYS THERE." },
  }).glow(LITTLE.x + 14, LITTLE.y + 6, LITTLE.z + 18, 130, 0.9);
  at.put(LITTLE.x - 18, LITTLE.y + 22, { sprite: TOADSTOOLS, height: 11 });
  for (const o of STONES) at.glow(o.x, o.y, o.z + 20, 80, 0.5);

  // Lights that have got loose, over the drop as well as over the rocks.
  for (const [x, y, z] of [[380, 200, 40], [540, 240, 66], [330, 330, 84], [260, 520, 90], [130, 560, 120], [380, 620, 130], [420, 760, 150], [650, 560, 160], [700, 800, 190], [560, 980, 210], [760, 640, 150]] as const) {
    at.props.push({ x, y, sprite: SPIRIT_WISP, height: 13, stands: z });
    at.glow(x, y, z + 6, 110, 0.4);
  }
  for (const [x, y, h] of [[500, 118, 12], [398, 372, 13], [130, 470, 14], [286, 748, 12], [612, 640, 16], [500, 726, 13], [690, 930, 12], [410, 80, 9]] as const) at.put(x, y, { sprite: TOADSTOOLS, height: h });

  c.bake(at.lamps, () => 0.52);
  return {
    ...at, chamber: c, inks: { stone: [K, B, M, BM, W], ground: [K, B, BC] }, haze: 0,
    beyond: starsAllRound, round: starsAllRound, thick: 110, palette: () => CHASM,
    leapt: [...STONES, LITTLE],
    name: (x, y) => (x > LITTLE.x - LITTLE.r && y < 440 ? "THE LITTLE ISLE" : y > 850 ? "WHERE THE STAR FELL" : y < 200 ? "THE EDGE OF THE CHASM" : "THE CHASM"),
    air: "sky",
  };
}
