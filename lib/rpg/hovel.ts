// The witch's hovel: one round room under a thatch that has been smoked for a
// hundred years. The pot is in the middle, where it can be seen from outside
// through the open door, and everything else is wherever it was put down.

import { moorBeyond } from "@/lib/rpg/beyond";
import { CAT, NPC_WITCH } from "@/lib/rpg/bestiary";
import { Chamber, SOLID } from "@/lib/rpg/chamber";
import { HEARTH, HEARTH_ALT, HERB_RACK, WOODPILE } from "@/lib/rpg/hermitage";
import { HOVEL, K, R, W, Y } from "@/lib/rpg/palette";
import { BIG_SKULL, CAULDRON, CRYSTAL_BLUE, TOADSTOOLS } from "@/lib/rpg/props";
import { CARPET, DAUB, OUT, PLANKS, ROCK, RUSHES } from "@/lib/rpg/skins";
import { Site, type Plan } from "@/lib/rpg/site";
import { HOVEL_DOORSTEP } from "@/lib/rpg/thresholds";
import { BARREL, BED, TRESTLE } from "@/lib/rpg/village";

const MID = 104;
const DEEP = 136;

export function hovel(): Plan {
  const c = new Chamber(208, 248, DAUB, 0);
  const at = new Site(c);
  c.each(0, 24, 208, 240, (i, x, y) => {
    const d = Math.hypot((x - MID) / 88, (y - DEEP) / 98);
    if (d > 1) return;
    c.floor[i] = 0;
    c.skin[i] = RUSHES;
    c.lid[i] = RUSHES;
    c.ceil[i] = 62 + (1 - d) * 62;
  });
  // Where the smoke goes out, when it goes out.
  c.arch({ x: MID, y: 48, to: "south", half: 18, deep: 32, base: 0, spring: 40, rise: 14, plain: true, stuff: { skin: RUSHES, face: PLANKS, lid: PLANKS } });
  c.room(MID - 18, 0, MID + 18, 16, { floor: 0, ceil: 54, skin: OUT, face: PLANKS });
  at.way(MID - 22, 0, MID + 22, 26, { kind: "moor", ...HOVEL_DOORSTEP, yaw: Math.PI });
  // A window each side, with no glass in either.
  for (const [x0, x1, out] of [[8, 40, 0], [168, 200, 200]] as const) {
    c.each(x0, 72, x1, 88, (i) => {
      if (c.floor[i] < SOLID) return;
      c.floor[i] = 18;
      c.ceil[i] = 42;
      c.skin[i] = c.face[i] = c.lid[i] = PLANKS;
    });
    c.room(out, 72, out + 8, 88, { floor: 18, ceil: 42, skin: OUT });
  }
  c.round(MID, 128, 44, { skin: CARPET });
  c.round(MID, 128, 34, { skin: RUSHES });
  // Shelves, along the back, and a chimney breast on the east side.
  c.each(56, 200, 152, 240, (i, _, y) => {
    if (c.floor[i] < SOLID && y > 212) {
      c.floor[i] = 26;
      c.skin[i] = c.face[i] = PLANKS;
    }
  });
  c.each(160, 104, 200, 160, (i, x) => {
    if (c.floor[i] >= SOLID) return;
    if (x > 176) c.floor[i] = SOLID;
    else c.ceil[i] = 34;
    c.face[i] = ROCK;
    c.lid[i] = ROCK;
  });
  // A bed, let into the wall opposite.
  c.each(16, 144, 48, 200, (i) => {
    if (c.floor[i] >= SOLID) return;
    c.face[i] = PLANKS;
  });

  at.put(MID, 128, { sprite: CAULDRON, height: 30, solid: 15 }).glow(MID, 128, 40, 120, 0.95);
  at.put(166, 132, { sprite: HEARTH, height: 15, frames: [HEARTH, HEARTH_ALT], fps: 6, solid: 8 }).glow(158, 132, 18, 120, 1);
  at.put(40, 172, { sprite: BED, height: 15, solid: 13 }).put(38, 104, { sprite: HERB_RACK, height: 34, solid: 7 }).put(170, 92, { sprite: WOODPILE, height: 12, solid: 7 });
  at.put(158, 182, { sprite: TRESTLE, height: 15, solid: 10 }).put(150, 74, { sprite: BARREL, height: 16, solid: 7 }).put(60, 78, { sprite: BARREL, height: 14, solid: 7 });
  for (const [x, sprite, h] of [[72, BIG_SKULL, 11], [92, TOADSTOOLS, 10], [114, CRYSTAL_BLUE, 13], [134, BIG_SKULL, 8]] as const) at.put(x, 218, { sprite, height: h });
  at.glow(114, 210, 38, 70, 0.6);
  at.put(28, 128, { sprite: TOADSTOOLS, height: 8 });
  at.put(66, 200, { sprite: CAT, height: 10 });
  at.who(MID + 6, 166, {
    sprite: NPC_WITCH, height: 30, id: "witch", reach: 58, solid: 7, label: "SPEAK TO THE WITCH",
    interaction: { kind: "talk", name: "THE WITCH", lines: ["YOU AGAIN. THERE IS SOUP, IF YOU DO NOT ASK WHAT IS IN IT. MIND THE CAT."] },
  });

  at.glow(MID, 40, 30, 90, 0.8).glow(20, 80, 34, 70, 0.7).glow(188, 80, 34, 70, 0.7);
  c.bake(at.lamps, () => 0.36);
  return {
    ...at, chamber: c, inks: { stone: [K, R, W], ground: [K, R, Y] }, haze: 0,
    beyond: moorBeyond(-1.1), palette: () => HOVEL, name: () => "THE WITCH'S HOVEL", air: "hall", fine: 16,
    safe: () => true,
  };
}
