// The keep, from its roof to what is under it.
//
// One place and not four: the hall, the dais, the stair up through the north
// wall to the leads, and behind the iron door the stair down. Every way from
// one part to another is an opening she can see through before she takes it.

import { Chamber, OPEN, SOLID } from "@/lib/rpg/chamber";
import { moorBeyond } from "@/lib/rpg/beyond";
import { NPC_SEER, NPC_SHADE } from "@/lib/rpg/bestiary";
import { ITEM_KEY, ITEM_RING, ITEM_TORC, TORC_FRAMES } from "@/lib/rpg/items";
import { B, BB, C, CRYPT, HALL, K, W } from "@/lib/rpg/palette";
import { BANNER, BANNER_RED, LEY_FONT } from "@/lib/rpg/props";
import { ASHLAR, BLACK, BONES, CARPET, FLAGS, OUT, PLANKS, STEP, VEIN, WATER } from "@/lib/rpg/skins";
import { Site, type Plan } from "@/lib/rpg/site";

/** The middle of the nave, and how deep the dungeon lies. */
export const NAVE = 800;
const DEEP = -96;
const DEEPER = -168;

export function underkeep(out: { x: number; y: number }): Plan {
  const c = new Chamber(1008, 960, ASHLAR, 0);
  const at = new Site(c);
  const x = NAVE;

  // ---- the hall: a high nave between two lines of piers, and low aisles
  c.room(x - 96, 48, x + 96, 336, { floor: 0, ceil: 84, skin: FLAGS });
  c.room(x - 48, 48, x + 48, 336, { ceil: 150 });
  c.vault(x - 48, 48, x + 48, 336, "x", 96, 52, true);
  for (let y = 64; y < 336; y += 64) {
    for (const s of [-1, 1]) {
      c.block(x + s * 56 - 8, y, x + s * 56 + 8, y + 16, SOLID);
      if (y + 64 < 336) {
        c.arch({
          x: x + s * 48, y: y + 40, to: s < 0 ? "west" : "east", half: 24, deep: 16,
          base: 0, spring: 44, rise: 30, pointed: true, stuff: { skin: FLAGS },
        });
      }
    }
  }
  c.vein = x;
  c.each(x - 8, 48, x + 8, 336, (i) => (c.skin[i] = VEIN));
  // The way out: the thickness of the wall, and then the moor.
  c.arch({ x, y: 48, to: "south", half: 24, deep: 40, base: 0, spring: 48, rise: 28, stuff: { skin: FLAGS } });
  c.each(x - 8, 8, x + 8, 48, (i) => (c.skin[i] = VEIN));
  c.room(x - 24, 0, x + 24, 8, { floor: 0, ceil: OPEN, skin: OUT });
  at.way(x - 24, 0, x + 24, 22, { kind: "moor", ...out, yaw: Math.PI });

  // ---- the dais, and the stair behind it
  c.room(x - 48, 336, x + 48, 464, { floor: 48, ceil: 180, skin: FLAGS });
  c.stair(x - 48, 336, x + 48, 400, "north", 0, 48, { skin: STEP });
  c.vault(x - 48, 336, x + 48, 464, "x", 130, 52, true);
  c.each(x - 16, 320, x + 16, 464, (i) => (c.skin[i] = CARPET));
  c.arch({ x, y: 464, to: "north", half: 20, deep: 16, base: 48, spring: 44, rise: 26, stuff: { skin: CARPET } });
  c.stair(x - 20, 480, x + 20, 592, "north", 48, 108, { skin: STEP }, 80);
  c.room(x - 20, 592, x + 20, 632, { floor: 108, ceil: 188, skin: FLAGS });
  c.arch({ x, y: 632, to: "north", half: 16, deep: 24, base: 108, spring: 40, rise: 20, stuff: { skin: FLAGS } });
  c.room(x - 16, 656, x + 16, 664, { floor: 108, ceil: OPEN, skin: OUT });
  at.way(x - 16, 642, x + 16, 664, { kind: "realm", id: "roof", x: 160, y: 134, yaw: 0 });

  // ---- either side: where the key is, and the door it opens
  c.arch({ x: x + 96, y: 168, to: "east", half: 20, deep: 16, base: 0, spring: 40, rise: 24, stuff: { skin: FLAGS } });
  c.room(x + 112, 120, x + 192, 216, { floor: 0, ceil: 80, skin: FLAGS });
  c.arch({ x: x - 96, y: 168, to: "west", half: 20, deep: 16, base: 0, spring: 40, rise: 24, stuff: { skin: FLAGS } });
  c.room(x - 168, 128, x - 112, 208, { floor: 0, ceil: 80, skin: FLAGS });
  c.arch({ x: x - 168, y: 168, to: "west", half: 16, deep: 24, base: 0, spring: 38, rise: 16, stuff: { skin: FLAGS } });
  const leaf = [x - 192, 152, x - 184, 184] as const;
  at.changes.push({
    id: "crypt-door",
    takes: 1.6,
    // It goes up into the wall, like the other sort of gate.
    set: (o, q) => o.each(...leaf, (i) => {
      o.floor[i] = 0;
      o.ceil[i] = 78 * q;
      o.face[i] = PLANKS;
      o.lid[i] = PLANKS;
    }),
  });

  // ---- under it: down to the guard room
  c.stair(x - 352, 148, x - 192, 188, "east", DEEP, 0, { skin: STEP }, 74);
  c.room(...leaf, { floor: 0, ceil: 78, skin: STEP });
  c.room(288, 88, 448, 248, { floor: DEEP, ceil: DEEP + 92, skin: FLAGS });
  for (const px of [328, 392]) for (const py of [128, 192]) c.block(px, py, px + 16, py + 16, SOLID);

  // West of it, the cells.
  c.arch({ x: 288, y: 168, to: "west", half: 16, deep: 16, base: DEEP, spring: 38, rise: 18, stuff: { skin: FLAGS } });
  c.room(64, 148, 272, 188, { floor: DEEP, ceil: DEEP + 68, skin: FLAGS });
  for (const cx of [96, 160, 224]) {
    for (const s of [-1, 1]) {
      const y = s < 0 ? 148 : 188;
      c.arch({ x: cx, y, to: s < 0 ? "south" : "north", half: 12, deep: 8, base: DEEP, spring: 34, rise: 12, stuff: { skin: FLAGS } });
      c.room(cx - 24, s < 0 ? 92 : 196, cx + 24, s < 0 ? 140 : 244, { floor: DEEP, ceil: DEEP + 60, skin: FLAGS });
    }
  }

  // North, a passage lined with the dead, to the well.
  c.arch({ x: 368, y: 248, to: "north", half: 20, deep: 16, base: DEEP, spring: 40, rise: 24, stuff: { skin: FLAGS } });
  c.each(336, 264, 400, 384, (i) => (c.face[i] = BONES));
  c.room(348, 264, 388, 384, { floor: DEEP, ceil: DEEP + 76, skin: FLAGS });
  c.vault(348, 264, 388, 384, "x", DEEP + 54, 20);

  // The well: a gallery round three sides of a sunk floor, and water in it.
  c.room(264, 384, 472, 600, { floor: DEEP, ceil: DEEP + 128, skin: FLAGS });
  c.room(312, 432, 424, 600, { floor: DEEPER, skin: FLAGS, face: ASHLAR });
  c.stair(312, 440, 336, 568, "south", DEEPER, DEEP, { skin: STEP });
  c.block(312, 432, 336, 440, DEEP, { skin: FLAGS });
  c.block(352, 472, 408, 536, DEEPER - 10, { skin: WATER });
  // A low wall to the gallery, but at the head of the stair.
  c.block(336, 424, 432, 432, DEEP + 16);
  c.block(424, 432, 432, 600, DEEP + 16);
  c.block(304, 440, 312, 600, DEEP + 16);

  // The way on from the bottom of it, to the gaoler's hall.
  c.arch({ x: 368, y: 600, to: "north", half: 20, deep: 32, base: DEEPER, spring: 42, rise: 24, stuff: { skin: FLAGS } });
  c.room(248, 632, 488, 840, { floor: DEEPER, ceil: DEEPER + 130, skin: FLAGS });
  for (const px of [296, 424]) for (const py of [672, 736, 800]) c.block(px, py, px + 16, py + 16, SOLID);
  // And at the end of that, the stair with the red light coming up it.
  c.arch({ x: 368, y: 840, to: "north", half: 24, deep: 16, base: DEEPER, spring: 46, rise: 28, stuff: { skin: STEP } });
  c.stair(344, 856, 392, 936, "south", DEEPER - 44, DEEPER, { skin: STEP }, 76);
  // Shut, until he has any business down there. Raised, it is all up inside the arch.
  const slab: number[] = [];
  c.each(344, 848, 392, 856, (i) => slab.push(i));
  const over = slab.map((i) => ({ ceil: c.ceil[i], face: c.face[i], lid: c.lid[i], bend: c.bend[i] }));
  at.changes.push({
    id: "under-door",
    takes: 2.4,
    set: (o, q) => slab.forEach((i, n) => {
      const was = over[n];
      // What is wall either side of the arch stays wall.
      if (was.ceil <= DEEPER || c.floor[i] >= SOLID) return;
      const up = DEEPER + 78 * q;
      const gone = up >= was.ceil;
      o.ceil[i] = gone ? was.ceil : up;
      // The head of the arch is round, and the foot of the door is not.
      o.bend[i] = gone ? was.bend : 0;
      o.face[i] = gone ? was.face : PLANKS;
      o.lid[i] = gone ? was.lid : PLANKS;
    }),
  });
  c.room(344, 936, 392, 952, { floor: DEEPER - 44, ceil: DEEPER + 32, skin: BLACK, face: BLACK, lid: BLACK });
  at.way(344, 916, 392, 952, { kind: "realm", id: "under", x: 360, y: 60, yaw: 0 });

  // ---- light
  at.torch(x - 45, 72).torch(x + 45, 72).torch(x - 45, 264).torch(x + 45, 264);
  at.torch(x - 92, 104, 40).torch(x + 92, 104, 40).torch(x - 92, 296, 40).torch(x + 92, 296, 40);
  at.brazier(x - 36, 324).brazier(x + 36, 324);
  at.torch(x - 26, 460, 44, 110).torch(x + 26, 460, 44, 110).torch(x + 17, 556, 44, 90);
  at.torch(x + 188, 168, 40, 100).torch(x - 140, 204, 40, 90).torch(x - 140, 132, 40, 90);
  at.torch(540, 185, 40, 100).torch(460, 151, 40, 80);
  at.torch(368, 91, 44, 120).torch(292, 208, 44, 110).torch(340, 244, 44, 80).torch(396, 244, 44, 80);
  at.torch(176, 185, 40, 90).torch(68, 168, 40, 90);
  at.torch(352, 324, 40, 80).torch(384, 372, 40, 80);
  at.torch(268, 456, 44, 130).torch(468, 456, 44, 130).torch(336, 596, 48, 120).torch(400, 596, 48, 120);
  // Right in the corners, so that there is nowhere to be caught behind one.
  at.brazier(264, 648, 150).brazier(472, 648, 150).brazier(264, 824, 150).brazier(472, 824, 150);
  at.torch(290, 744, 50, 100).torch(446, 744, 50, 100);
  at.glow(x, 14, 40, 120, 0.9).glow(x, 648, 150, 90, 0.9).glow(368, 936, DEEPER - 10, 150, 1.3);

  // ---- who and what is here
  at.put(x, 434, { sprite: LEY_FONT, height: 30, solid: 12 });
  for (const s of [-1, 1]) {
    at.put(x + s * 46, 296, { sprite: s < 0 ? BANNER : BANNER_RED, height: 40, elevate: 60 });
  }
  at.who(x - 74, 136, {
    sprite: NPC_SHADE, height: 30, id: "keep-shade", reach: 42, label: "SPEAK TO THE SHADE",
    interaction: {
      kind: "talk", name: "THE SHADE",
      lines: [
        "I HELD THIS GATE FOR NINE WINTERS. THE COLD TOOK ME BEFORE THE ENEMY DID.",
        "THE IRON DOOR ON THE WEST SIDE GOES DOWN TO THE CELLS. WE LOCKED IT FROM OUT HERE, AND WE HAD OUR REASONS.",
        "THE KEY IS ACROSS THE HALL. I WOULD LEAVE IT THERE.",
      ],
    },
  });
  at.who(x + 74, 232, {
    sprite: ITEM_TORC, height: 13, glow: true, frames: TORC_FRAMES, fps: 4, id: "keep-torc", reach: 40, label: "TAKE THE TORC",
    interaction: { kind: "pickup", item: "TORC", onTake: "YOU TAKE THE TORC. IT IS WARM, AND IT HUMS LIKE A STRUCK WIRE." },
  });
  at.who(x - 34, 416, {
    sprite: NPC_SEER, height: 26, id: "keep-seer", reach: 36, label: "SPEAK TO THE SEER",
    interaction: {
      kind: "talk", name: "THE SEER",
      lines: [
        "I SAT DOWN HERE TO READ THE WATER AND I HAVE NOT STOOD UP SINCE. THAT WAS SOME TIME AGO.",
        "THE FONT SHOWS ME A BLACK TOWER, AND A STAIR MADE OF LIGHT ON TOP OF IT. IT SHOWS ME A FIRE UNDER THE GROUND.",
        "ASK THE DRAGON. IT IS OLD ENOUGH TO REMEMBER BOTH.",
      ],
    },
  });
  at.who(x + 160, 184, {
    sprite: ITEM_KEY, height: 15, glow: true, id: "keep-key", reach: 40, label: "TAKE THE IRON KEY",
    interaction: { kind: "pickup", item: "IRON KEY", onTake: "AN OLD IRON KEY, COLD AS THE FLOOR IT LAY ON. THERE IS AN IRON DOOR ACROSS THE HALL." },
  });

  at.who(92, 224, {
    sprite: ITEM_RING, height: 9, glow: true, id: "cell-ring", reach: 34, label: "TAKE THE RING",
    interaction: { kind: "pickup", item: "RING", onTake: "A PLAIN RING, ON A NAIL, WHERE HE COULD SEE IT. THE BAKER IN THE TOWN WILL KNOW IT." },
  });

  c.bake(at.lamps, (px) => (px < 610 ? 0.19 : 0.2));
  const moor = moorBeyond(Math.PI + 0.12, 0, x);
  const leads = moorBeyond(0.9, 108);
  return {
    ...at, chamber: c,
    inks: { stone: [K, B, BB, W], ground: [K, B, C] },
    haze: 900,
    beyond: (s, sx, y0, y1, ray) => (ray.dy > 0 ? leads : moor)(s, sx, y0, y1, ray),
    palette: (px) => (px < 604 ? CRYPT : HALL),
    name: (px, py) =>
      px >= 604 ? "THE KEEP" : py > 616 ? "THE GAOLER'S HALL" : py > 384 ? "THE WELL" : px < 288 ? "THE CELLS" : "THE DUNGEON",
    air: "hall",
    safe: (px) => px >= 604,
    ley: NAVE,
  };
}
