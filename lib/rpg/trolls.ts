// The trolls' hall: the biggest hole there is. She comes in on a shelf at the
// south end of it and can see the whole thing from there, which is as well,
// because so can they.
//
// Three of them live here (combat.ts). There is a hole in the roof with the
// moon in it, a fire under the pot, three beds and everything they have ever
// carried home. Past that, at the back, is the way through to the chasm.

import { TREE_DEAD_PINE } from "@/lib/rpg/art";
import { gloomAbove } from "@/lib/rpg/beyond";
import { Chamber, OPEN, SOLID } from "@/lib/rpg/chamber";
import { noise } from "@/lib/rpg/dither";
import { SPIRIT_WISP } from "@/lib/rpg/flora";
import { CLIFF_Y } from "@/lib/rpg/gulch";
import { B, BY, K, R, TROLLHOLE, W, Y } from "@/lib/rpg/palette";
import { BIG_SKULL, CAULDRON, RIBS, TOADSTOOLS } from "@/lib/rpg/props";
import { hash } from "@/lib/rpg/screen";
import { ASHLAR, BLACK, DIRT, HOARD, MOSS, ROCK, RUSHES, STEP, WATER } from "@/lib/rpg/skins";
import { Site, type Plan } from "@/lib/rpg/site";

const W0 = 1200;
const D0 = 1184;
const MID = 600;
const SHELF = 72;
/** The water, and the hole in the roof the moon comes down to it by. */
const POOL = { x: 330, y: 560, r: 92 };
const FIRE = { x: 610, y: 700 };

export function trolls(): Plan {
  const c = new Chamber(W0, D0, ROCK, 0);
  const at = new Site(c);
  const edge = (x: number, y: number) => (noise(hash, x, y, 80) - 0.5) * 120 + (noise(hash, x + 50, y, 26) - 0.5) * 34;
  // One hollow, higher than the keep, with teeth in the roof of it.
  c.each(0, 40, W0, D0 - 40, (i, x, y) => {
    const d = Math.hypot((x - MID) / 540, (y - 610) / 500);
    if (d * 520 + edge(x, y) > 500) return;
    c.floor[i] = 0;
    c.skin[i] = noise(hash, x + 90, y, 70) > 0.47 ? MOSS : DIRT;
    const tooth = noise(hash, x * 1.4 + 300, y * 1.4, 30);
    c.ceil[i] = 372 - d * d * 170 - (tooth > 0.66 ? (tooth - 0.66) * 460 : 0) - noise(hash, x, y, 18) * 18;
  });
  // Where the roof has come in.
  c.each(POOL.x - 110, POOL.y - 110, POOL.x + 110, POOL.y + 110, (i, x, y) => {
    if (Math.hypot(x - POOL.x, y - POOL.y) + (noise(hash, x, y, 20) - 0.5) * 40 < 74) c.ceil[i] = OPEN;
  });
  // Stone that has met itself coming the other way.
  for (const [px, py, r] of [[250, 330, 30], [410, 250, 22], [880, 300, 34], [960, 520, 26], [220, 780, 28], [860, 830, 24], [430, 880, 20]] as const) {
    c.each(px - r * 2.6, py - r * 2.6, px + r * 2.6, py + r * 2.6, (i, x, y) => {
      if (c.floor[i] >= SOLID) return;
      const d = (Math.hypot(x - px, y - py) + (noise(hash, x, y, 14) - 0.5) * 12) / r;
      if (d < 1) {
        c.floor[i] = SOLID;
        return;
      }
      if (d < 1.9) c.ceil[i] = Math.min(c.ceil[i], 60 + (d - 1) ** 0.6 * 330);
      if (d < 1.35) c.floor[i] = 30 * (1.35 - d) * 3;
    });
  }
  // And stone that has not got there yet.
  for (const [px, py, r, h] of [[520, 380, 20, 66], [700, 420, 16, 44], [760, 960, 22, 90], [1010, 700, 26, 110], [470, 1000, 18, 60], [330, 960, 24, 84]] as const) {
    c.each(px - r, py - r, px + r, py + r, (i, x, y) => {
      const d = Math.hypot(x - px, y - py) / r;
      if (d < 1) c.floor[i] = Math.max(16, h * (1 - d ** 1.4 * 0.86));
    });
  }

  // The shelf she comes out on, and the way down off it.
  c.each(360, 56, 860, 196, (i, x, y) => {
    if (y < 150 + edge(x * 0.7, 9) * 0.4) {
      c.floor[i] = SHELF;
      c.skin[i] = DIRT;
      c.face[i] = ROCK;
      c.ceil[i] = Math.max(210, 300 - Math.abs(x - MID) * 0.3) - noise(hash, x, y, 18) * 18;
    }
  });
  c.room(MID - 40, 48, MID + 40, 168, { floor: SHELF, ceil: 240, skin: DIRT });
  c.stair(MID - 40, 152, MID + 40, 312, "south", 0, SHELF, { skin: STEP, face: ROCK });
  c.each(MID - 40, 152, MID + 40, 312, (i) => (c.ceil[i] = 330));
  c.arch({ x: MID, y: 64, to: "south", half: 34, deep: 40, base: SHELF, spring: 56, rise: 44, plain: true, stuff: { skin: DIRT, face: ROCK } });
  c.room(MID - 34, 8, MID + 34, 24, { floor: SHELF, ceil: SHELF + 100, skin: BLACK, face: BLACK, lid: BLACK });
  at.way(MID - 40, 0, MID + 40, 34, { kind: "realm", id: "gulch", x: 384, y: CLIFF_Y + 70, yaw: Math.PI });

  // The pool, with a rim to it.
  c.each(POOL.x - 110, POOL.y - 110, POOL.x + 110, POOL.y + 110, (i, x, y) => {
    const d = Math.hypot(x - POOL.x, (y - POOL.y) * 1.1) + (noise(hash, x, y, 24) - 0.5) * 26;
    if (d < POOL.r) {
      c.floor[i] = -6;
      c.skin[i] = WATER;
    } else if (d < POOL.r + 26) c.skin[i] = MOSS;
  });

  // Three beds, made for the sizes of them.
  const beds = [[760, 520, 36], [840, 640, 44], [820, 760, 54]] as const;
  for (const [x, y, half] of beds) {
    c.block(x - half * 1.4, y - half * 0.7, x + half * 1.4, y + half * 0.7, 8, { skin: RUSHES, face: ROCK });
    c.block(x + half * 1.1, y - half * 0.7, x + half * 1.4, y + half * 0.7, 30 + half * 0.3, { skin: ROCK, face: ROCK });
  }
  // Seats, round the fire.
  for (const [dx, dy, r, h] of [[-74, -10, 14, 15], [66, 34, 16, 17], [-20, 78, 17, 19]] as const) {
    c.each(FIRE.x + dx - r, FIRE.y + dy - r, FIRE.x + dx + r, FIRE.y + dy + r, (i, x, y) => {
      if (Math.hypot(x - FIRE.x - dx, y - FIRE.y - dy) < r) c.floor[i] = h;
    });
  }

  // The back of the hall, and what is heaped up there.
  c.each(430, 900, 800, 1130, (i, x, y) => {
    const d = Math.hypot((x - 615) / 180, (y - 1040) / 100);
    if (d + (noise(hash, x, y, 30) - 0.5) * 0.3 < 1) {
      c.floor[i] = Math.min(c.floor[i], 0);
      c.ceil[i] = Math.max(190, c.ceil[i] < OPEN ? c.ceil[i] : 0) - noise(hash, x, y, 18) * 14;
    }
  });
  for (const [px, py, r, h] of [[560, 1056, 80, 34], [664, 1068, 76, 38], [610, 1010, 48, 16], [490, 1024, 40, 14], [730, 1036, 38, 14]] as const) {
    c.each(px - r, py - r, px + r, py + r, (i, x, y) => {
      const d = Math.hypot(x - px, y - py) / r;
      if (d >= 1 || c.floor[i] >= SOLID) return;
      c.floor[i] = Math.max(c.floor[i], h * (0.5 + Math.cos(d * Math.PI) * 0.5) + noise(hash, x, y, 9) * 2);
      c.skin[i] = c.face[i] = HOARD;
    });
  }

  // Out of the east side, at the back: the first of the light from the chasm is in it.
  const far = { x: 936, y: 940 };
  c.each(760, 850, 960, 1000, (i, x, y) => {
    if (Math.abs(y - far.y - (x - far.x) * 0.1) < 34 + (noise(hash, x, y, 20) - 0.5) * 12) {
      c.floor[i] = Math.min(c.floor[i], 0);
      c.ceil[i] = c.ceil[i] >= OPEN ? 130 : Math.max(120, c.ceil[i]);
    }
  });
  c.arch({ x: 956, y: far.y, to: "east", half: 26, deep: 64, base: 0, spring: 46, rise: 40, pointed: true, stuff: { skin: DIRT, face: ASHLAR } });
  c.room(1020, far.y - 26, 1036, far.y + 26, { floor: 0, ceil: 96, skin: BLACK, face: BLACK, lid: BLACK });
  at.way(1008, far.y - 32, 1044, far.y + 32, { kind: "realm", id: "chasm", x: 450, y: 84, yaw: 0 });

  c.roughen(0, 60, W0, D0, (x, y) => (noise(hash, x, y, 46) - 0.5) * 9 + (noise(hash, x, y, 15) - 0.5) * 4);
  c.each(0, 0, W0, D0, (i, x, y) => {
    if ((c.skin[i] !== DIRT && c.skin[i] !== MOSS && c.skin[i] !== HOARD) || c.floor[i] > 60 || c.floor[i] < 0 || y < 316 && Math.abs(x - MID) < 52) c.rough[i] = 0;
  });

  // ---- lamps, and what stands about
  at.put(FIRE.x, FIRE.y, { sprite: CAULDRON, height: 44, solid: 20 }).glow(FIRE.x, FIRE.y - 20, 40, 330, 1.05).glow(FIRE.x, FIRE.y, 210, 420, 0.4);
  at.glow(POOL.x, POOL.y, 190, 330, 0.95).glow(POOL.x, POOL.y, 30, 200, 0.6);
  at.torch(MID - 48, 92, 46, 130).torch(MID + 48, 92, 46, 130);
  at.glow(600, 1030, 90, 210, 0.9).glow(1010, far.y, 40, 150, 0.8).glow(900, 640, 80, 220, 0.5).glow(860, 330, 60, 230, 0.5).glow(MID, 300, 170, 300, 0.4);
  for (const [x, y] of [[960, 610], [946, 900], [230, 460], [440, 720]] as const) {
    at.put(x, y, { sprite: SPIRIT_WISP, height: 13, elevate: 26 }).glow(x, y, 34, 150, 0.6);
  }
  for (const [x, y, h] of [[250, 640, 15], [410, 640, 11], [380, 460, 13], [900, 400, 14], [480, 300, 12], [690, 350, 10], [300, 860, 14], [1000, 780, 12]] as const) at.put(x, y, { sprite: TOADSTOOLS, height: h });
  for (const [x, y, h] of [[520, 560, 20], [700, 800, 24], [420, 780, 18]] as const) at.put(x, y, { sprite: RIBS, height: h });
  at.put(690, 610, { sprite: BIG_SKULL, height: 17 }).put(540, 800, { sprite: BIG_SKULL, height: 13 }).put(870, 950, { sprite: BIG_SKULL, height: 24, solid: 8 });
  at.put(252, 566, { sprite: TREE_DEAD_PINE, height: 70, solid: 4, scenery: true }).put(404, 610, { sprite: TREE_DEAD_PINE, height: 54, solid: 4, scenery: true });

  c.bake(at.lamps, (_, y) => (y < 200 ? 0.24 : 0.2));
  return {
    ...at, chamber: c, inks: { stone: [K, B, W], ground: [K, R, Y, BY] }, haze: 1500,
    beyond: gloomAbove(-0.5), palette: () => TROLLHOLE,
    name: (x, y) => (y > 940 && x < 820 ? "THE TROLLS' HOARD" : y < 190 ? "THE TROLLS' DOORSTEP" : "THE TROLLS' HALL"),
    air: "cave",
  };
}
