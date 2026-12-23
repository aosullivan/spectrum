// The top of the keep: the leads, a wall round them with a turret at each
// corner, and the little house at the head of the stair, whose door is the way
// back down. What is round it is the moor itself, drawn from up here.

import { Chamber, NONE, OPEN } from "@/lib/rpg/chamber";
import { B, BB, C, K, W } from "@/lib/rpg/palette";
import { ASHLAR, BLACK, LEADS } from "@/lib/rpg/skins";
import { Site, type Plan } from "@/lib/rpg/site";
import { BEACON } from "@/lib/rpg/tower";
import { KEEP_POS } from "@/lib/rpg/world";

/** The middle of it, which is over the middle of the keep, and how high that is. */
export const LEADS_MID = { x: 160, y: 176 };
export const LEADS_UP = 108;

export function keepRoof(): Plan {
  const { x, y } = LEADS_MID;
  const c = new Chamber(x * 2, y * 2, ASHLAR, 0);
  const at = new Site(c);
  c.each(0, 0, x * 2, y * 2, (i) => (c.floor[i] = NONE));
  c.room(16, 16, x * 2 - 16, y * 2 - 16, { floor: 0, ceil: OPEN, skin: LEADS });
  // The parapet: a merlon, a gap, a merlon, low enough to see over.
  const wall = (x0: number, y0: number, x1: number, y1: number) =>
    c.each(x0, y0, x1, y1, (i, px, py) => {
      const n = Math.floor((x1 - x0 > y1 - y0 ? px - x0 : py - y0) / 24);
      c.floor[i] = n & 1 ? 9 : 21;
      c.skin[i] = LEADS;
    });
  wall(16, 16, x * 2 - 16, 24);
  wall(16, y * 2 - 24, x * 2 - 16, y * 2 - 16);
  wall(16, 16, 24, y * 2 - 16);
  wall(x * 2 - 24, 16, x * 2 - 16, y * 2 - 16);
  // A turret at each corner, no two alike.
  for (const [tx, ty, tall] of [[40, 40, 34], [280, 40, 18], [40, 312, 26], [280, 312, 14]] as const) {
    c.block(tx - 32, ty - 32, tx + 32, ty + 32, tall, { skin: LEADS });
    c.each(tx - 32, ty - 32, tx + 32, ty + 32, (i, px, py) => {
      const [u, v] = [Math.abs(px - tx), Math.abs(py - ty)];
      if (Math.max(u, v) > 24 && (Math.floor((px + 4) / 16) + Math.floor((py + 4) / 16)) & 1) c.floor[i] = tall + 11;
    });
  }
  // The head of the stair.
  c.block(x - 32, 56, x + 32, 104, 62, { skin: LEADS });
  c.block(x - 24, 64, x + 24, 96, 70, { skin: LEADS });
  c.arch({ x, y: 104, to: "south", half: 16, deep: 32, base: 0, spring: 34, rise: 18, stuff: { skin: LEADS, cap: 62 } });
  c.room(x - 16, 72, x + 16, 80, { floor: 0, ceil: 52, cap: 70, skin: BLACK, face: BLACK, lid: BLACK });
  c.each(x - 16, 56, x + 16, 72, (i) => (c.face[i] = BLACK));
  at.way(x - 16, 70, x + 16, 90, { kind: "realm", id: "keep", x: 800, y: 622, yaw: Math.PI });
  c.block(x - 24, 40, x + 24, 56, 12, { skin: LEADS });
  at.put(104, 232, { sprite: BEACON, height: 34, solid: 10 });
  c.bake([], () => 0.86);
  return {
    ...at, chamber: c, inks: { stone: [K, B, BB, W], ground: [K, B, C] }, haze: 0,
    beyond: () => {}, thick: LEADS_UP,
    over: () => ({ x: KEEP_POS.x - LEADS_MID.x, y: KEEP_POS.y - LEADS_MID.y, up: LEADS_UP, omit: "keep", mapless: true }),
    palette: null, name: () => "THE KEEP ROOF", air: "wind", safe: () => true,
  };
}
