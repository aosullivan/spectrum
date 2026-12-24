// The underworld: one cavern, seen all at once from the ledge she comes out on.
//
// A river of fire runs across it with one bridge over, and beyond the bridge
// the ground goes up in steps to where the dead queen keeps the only other
// light down here.

import { Chamber, SOLID } from "@/lib/rpg/chamber";
import { depthsBelow } from "@/lib/rpg/beyond";
import { noise } from "@/lib/rpg/dither";
import { NPC_SHADE } from "@/lib/rpg/bestiary";
import { ITEM_COAL } from "@/lib/rpg/items";
import { BR, BY, K, M, R, UNDERWORLD, W } from "@/lib/rpg/palette";
import { hash } from "@/lib/rpg/screen";
import { ASHLAR, BASALT, BLACK, BONES, DIRT, LAVA, ROCK, STEP } from "@/lib/rpg/skins";
import { Site, type Plan } from "@/lib/rpg/site";

const W0 = 720;
const LEDGE = 120;

export function underworld(): Plan {
  const c = new Chamber(W0, 880, ROCK, 0);
  const at = new Site(c);
  const edge = (x: number, y: number) => (noise(hash, x, y, 60) - 0.5) * 80 + (noise(hash, x + 50, y, 22) - 0.5) * 26;
  // The cavern: a long hollow with a ragged edge, and teeth in its roof.
  c.each(0, 40, W0, 840, (i, x, y) => {
    const d = Math.hypot((x - 360) / 310, (y - 440) / 385);
    if (d * 340 + edge(x, y) > 325) return;
    c.floor[i] = 0;
    c.skin[i] = DIRT;
    const roof = 250 - d * d * 90;
    const tooth = noise(hash, x * 1.7 + 300, y * 1.7, 24);
    c.ceil[i] = roof - (tooth > 0.68 ? (tooth - 0.68) * 340 : 0) - noise(hash, x, y, 16) * 14;
  });
  // The ledge at the south end, and the stair down from it by the west wall.
  c.room(288, 40, 432, 96, { floor: LEDGE, ceil: LEDGE + 90, skin: DIRT, face: ROCK });
  c.each(200, 64, 520, 168, (i, x, y) => {
    if (y < 132 + edge(x * 1.3, 7) * 0.5 && c.floor[i] < SOLID) {
      c.floor[i] = LEDGE;
      c.ceil[i] = Math.max(c.ceil[i], LEDGE + 80);
    }
  });
  c.room(208, 88, 512, 128, { floor: LEDGE, ceil: 250, skin: DIRT });
  c.stair(168, 96, 208, 320, "south", 0, LEDGE, { skin: STEP, face: ROCK });
  c.room(168, 88, 208, 96, { floor: LEDGE, ceil: 240, skin: DIRT });
  c.each(168, 88, 208, 320, (i) => (c.ceil[i] = 240));
  c.each(136, 96, 168, 320, (i, _, y) => {
    if (c.floor[i] < SOLID && c.floor[i] < 40) c.floor[i] = Math.max(0, LEDGE - (y - 96) * 0.4);
  });
  // The river, wandering, and the bridge, which stands on both its banks.
  c.each(0, 340, W0, 520, (i, x, y) => {
    const mid = 430 + Math.sin(x * 0.013) * 26;
    if (c.floor[i] >= SOLID) return;
    const d = Math.abs(y - mid);
    if (d < 40 + (noise(hash, x, 5, 30) - 0.5) * 18) {
      c.floor[i] = -40;
      c.skin[i] = LAVA;
    }
  });
  // The far bank runs out at its east end in a shelf that leads nowhere.
  c.each(624, 488, 680, 520, (i) => {
    if (c.skin[i] === LAVA) return;
    c.floor[i] = SOLID;
    c.face[i] = ROCK;
  });
  const [south, north] = [344, 496];
  const hump = (y: number) => Math.sin(((y - south) / (north - south)) * Math.PI) * 14;
  c.each(336, south, 384, north, (i, _, y) => {
    c.floor[i] = Math.round(hump(y) / 3) * 3;
    c.skin[i] = STEP;
    c.face[i] = BASALT;
  });
  for (const px of [328, 384]) {
    c.each(px, south, px + 8, north, (i, _, y) => {
      c.floor[i] = 14 + hump(y);
      c.face[i] = BASALT;
    });
  }
  // The queen's steps, and the place at the top of them.
  c.room(232, 640, 488, 800, { floor: 54, ceil: 230, skin: BASALT, face: BASALT });
  c.stair(280, 568, 440, 640, "north", 0, 54, { skin: STEP, face: BASALT });
  for (const px of [240, 464]) for (const py of [656, 712, 768]) c.block(px, py, px + 16, py + 16, 150 - (py - 656) * 0.3, { face: BONES });
  c.block(336, 760, 384, 792, 70, { skin: BASALT, face: BONES });
  c.block(328, 784, 392, 800, SOLID, { face: ASHLAR });
  // No getting round the back of it.
  c.each(232, 800, 488, 880, (i) => (c.floor[i] = SOLID));
  // Standing stones and heaps, to go round.
  for (const [x, y, r, h] of [[250, 270, 17, 60], [470, 262, 21, 84], [540, 330, 15, 40], [204, 560, 19, 70], [520, 560, 22, 92], [420, 330, 11, 26]] as const) {
    c.each(x - r, y - r, x + r, y + r, (i, px, py) => {
      const d = Math.hypot(px - x, py - y) / r;
      if (d < 1) {
        c.floor[i] = Math.max(16, h * (1 - d * d * 0.8));
        c.face[i] = ROCK;
      }
    });
  }
  c.roughen(0, 60, W0, 640, (x, y) => (noise(hash, x, y, 40) - 0.5) * 9 + (noise(hash, x, y, 15) - 0.5) * 4);
  c.each(0, 0, W0, 880, (i) => {
    if (c.skin[i] !== DIRT || c.floor[i] > 0) c.rough[i] = 0;
  });
  // The way back up.
  c.arch({ x: 360, y: 48, to: "south", half: 24, deep: 24, base: LEDGE, spring: 44, rise: 26, stuff: { skin: STEP, face: BASALT } });
  c.room(336, 8, 384, 24, { floor: LEDGE, ceil: LEDGE + 80, skin: BLACK, face: BLACK });
  at.way(336, 0, 384, 26, { kind: "realm", id: "keep", x: 368, y: 822, yaw: Math.PI });

  for (let x = 110; x <= 610; x += 62) at.glow(x, 430, 20, 270, 0.85);
  at.torch(322, 56, 44, 130).torch(398, 56, 44, 130).torch(216, 100, 44, 130).torch(500, 100, 44, 130).glow(360, 250, 130, 260, 0.35);
  at.brazier(264, 648, 150).brazier(456, 648, 150).brazier(300, 780, 130).brazier(420, 780, 130);
  at.glow(360, 776, 100, 160, 1.1);
  at.who(318, 356, {
    sprite: NPC_SHADE, height: 30, id: "ferryman", reach: 40, label: "SPEAK TO THE FERRYMAN",
    interaction: {
      kind: "talk", name: "THE FERRYMAN",
      lines: [
        "THERE WAS WATER IN THIS ONCE. I HAD A BOAT. NOW THERE IS A BRIDGE AND NOBODY PAYS ME.",
        "THE PALE QUEEN SITS AT THE TOP OF THE STEPS WITH THE FIRST COAL BEHIND HER. IT WAS THE SUN'S. SHE SAYS SHE FOUND IT.",
        "SHE IS SLOW TO GET UP. AFTER THAT SHE IS NOT SLOW AT ALL.",
      ],
    },
  });
  at.who(360, 774, {
    sprite: ITEM_COAL, height: 15, glow: true, id: "first-coal", reach: 40, label: "TAKE THE FIRST COAL",
    interaction: { kind: "pickup", item: "FIRST COAL", kept: "queen", onTake: "THE FIRST COAL. IT WAS THE SUN'S, AND IT IS STILL LIT. SOMEBODY A LONG WAY UP WILL WANT IT." },
  });

  c.bake(at.lamps, (_, y) => (y > 560 ? 0.2 : 0.17));
  return {
    ...at, chamber: c, inks: { stone: [K, R, M, W], ground: [K, R, BR, BY] }, haze: 1100,
    beyond: depthsBelow, palette: () => UNDERWORLD,
    name: (_, y) => (y > 620 ? "THE PALE QUEEN'S SEAT" : y > 480 ? "OVER THE BRIDGE" : "THE UNDERWORLD"),
    air: "cave",
  };
}
