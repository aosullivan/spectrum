// The way up the cliff, and what is on the top of it.
//
// In at a crack behind the ivy, up through the rock, out on to a ledge on the
// far side with nothing under one elbow, and through a cut on to the top, with
// everywhere she has come from laid out below. The rock is cliffrock.ts's; this
// is only what has been hollowed out of it, and it all lies exactly over the
// moor, so that there is no telling when she has gone from the one to the other.

import { Chamber, NONE, OPEN } from "@/lib/rpg/chamber";
import { CLIFF_AT, CLIFF_D, CLIFF_TOP, CLIFF_W, LEDGE, MOUTH, rockAt } from "@/lib/rpg/cliffrock";
import { noise } from "@/lib/rpg/dither";
import { ITEM_LAMP } from "@/lib/rpg/items";
import { LAMP_HIGH, LAMP_LIGHTS, LAMP_SPOTS, lampId } from "@/lib/rpg/lamplight";
import { B, BB, G, K, W, BG } from "@/lib/rpg/palette";
import { LAMP_DARK, LAMP_LIT } from "@/lib/rpg/props";
import { hash } from "@/lib/rpg/screen";
import { ASHLAR, CRAG, DIRT, FLAGS, HEWN, HOLLOW, TURF, UNSEEN } from "@/lib/rpg/skins";
import { Site, type Plan } from "@/lib/rpg/site";
import { CLIFF_DOORSTEP } from "@/lib/rpg/thresholds";

const TOP = CLIFF_TOP;
/** The shrine: the middle of its front, and the floor of it. */
export const SHRINE = { x: 272, y: 256, up: TOP + 12 };

/** How much light there is on the top while he has the keeping of it. */
const GLOOM = 0.4;

/** Something that adds to the light on the ground as it comes about, and takes the same away again. */
function brighten(c: Chamber, by: (i: number, x: number, y: number) => number): (c: Chamber, q: number) => void {
  const share: [number, number][] = [];
  c.each(0, 0, CLIFF_W, CLIFF_D, (i, x, y) => {
    const add = by(i, x, y);
    if (add > 0) share.push([i, add]);
  });
  let was = 0;
  return (_, q) => {
    for (const [i, add] of share) c.lit[i] += add * (q - was);
    was = q;
  };
}

export function cliff(): Plan {
  const c = new Chamber(CLIFF_W, CLIFF_D, CRAG, 0);
  const at = new Site(c);
  c.ground = 0;
  c.sunny = true;
  c.each(0, 0, CLIFF_W, CLIFF_D, (i, x, y) => {
    const rock = rockAt(x, y);
    c.floor[i] = rock > 0 ? rock : NONE;
    c.skin[i] = TURF;
  });
  const whole = c.floor.slice();

  // In at the crack.
  const { x: mx, y: my, half } = MOUTH;
  c.room(mx - 24, my - 24, mx + 24, my, { floor: 0, skin: UNSEEN });
  at.way(mx - 24, my - 26, mx + 24, my - 6, { kind: "moor", x: CLIFF_DOORSTEP.x, y: CLIFF_DOORSTEP.y, yaw: Math.PI, flush: true });
  const inside = { skin: DIRT, face: CRAG, lid: HOLLOW };
  c.arch({ x: mx, y: my, to: "north", half, deep: 24, base: 0, spring: 34, rise: 30, pointed: true, plain: true, stuff: inside });
  // The cave, and the stair out of the back of it.
  c.room(168, my + 24, 232, 184, { floor: 0, ceil: 78, ...inside });
  c.vault(168, my + 24, 232, 184, "x", 52, 30);
  c.stair(80, 144, 184, 176, "west", 0, LEDGE.low, { skin: HEWN, face: CRAG, lid: HOLLOW }, 58);
  c.room(48, 144, 80, 176, { floor: LEDGE.low, ceil: LEDGE.low + 62, ...inside });
  c.arch({ x: 64, y: 176, to: "north", half, deep: 16, base: LEDGE.low, spring: 36, rise: 26, pointed: true, plain: true, stuff: inside });
  c.each(40, my, 244, LEDGE.y0, (i) => {
    if (c.ceil[i] < OPEN) c.cap[i] = whole[i];
  });

  // Up the outside.
  const step = { skin: HEWN, face: CRAG };
  const half1 = (LEDGE.low + LEDGE.high) / 2;
  c.stair(LEDGE.x0, 192, LEDGE.x1, 272, "north", LEDGE.low, half1, step);
  c.block(LEDGE.x0, 272, LEDGE.x1, 304, half1, { skin: TURF });
  c.stair(LEDGE.x0, 304, LEDGE.x1, 384, "north", half1, LEDGE.high, step);
  c.block(LEDGE.x0, 384, LEDGE.x1, LEDGE.y1, LEDGE.high, { skin: TURF });
  c.stair(LEDGE.x1, 384, 136, LEDGE.y1, "east", LEDGE.high, TOP, step);

  // The top.
  c.each(136, 192, 424, 472, (i) => {
    if (c.floor[i] === TOP) c.rough[i] = 1;
  });
  c.roughen(136, 264, 424, 472, (x, y) => (noise(hash, x, y, 40) - 0.5) * 5);
  c.each(0, 0, CLIFF_W, CLIFF_D, (i) => {
    if (c.floor[i] !== TOP) c.rough[i] = 0;
  });

  // The shrine: three steps up to a floor of flags, and a roof on pillars.
  const { x: sx, y: sy } = SHRINE;
  c.block(sx - 80, 192, sx + 80, sy + 16, TOP + 6, { skin: FLAGS, face: ASHLAR });
  c.block(sx - 72, 192, sx + 72, sy + 8, TOP + 12, { skin: FLAGS, face: ASHLAR });
  c.room(sx - 64, 200, sx + 64, sy, { floor: TOP + 12, ceil: TOP + 66, cap: TOP + 84, skin: FLAGS, face: ASHLAR, lid: ASHLAR });
  for (const px of [-64, -24, 16, 56]) {
    for (const py of [200, sy - 8]) c.block(sx + px, py, sx + px + 8, py + 8, TOP + 84, { face: ASHLAR });
  }
  c.block(sx - 8, 208, sx + 8, 224, TOP + 26, { skin: FLAGS, face: ASHLAR });

  // What he kept, and the lamps he keeps.
  at.who(sx, 216, {
    sprite: ITEM_LAMP, height: 15, id: "undying-lamp", reach: 40, label: "TAKE THE LAMP",
    interaction: { kind: "pickup", item: "LAMP", kept: "lamplighter", onTake: "THE LAMP THAT NEVER GOES OUT. HE KEPT IT BURNING FOR SOMEBODY. IT WILL DO FOR YOU." },
  });
  LAMP_SPOTS.forEach(([x, y], which) => {
    at.who(x, y, {
      sprite: LAMP_DARK, woken: LAMP_LIT, height: LAMP_HIGH, solid: 3, id: lampId(which), reach: 30, label: "LIGHT THE LAMP",
      interaction: { kind: "lamp", which },
    });
  });

  at.glow(mx, my + 8, 40, 110, 0.7);
  at.torch(172, 178, 40, 100).torch(228, 178, 40, 90);
  at.glow(sx, 224, TOP + 50, 90, 0.7);
  const top = (y: number) => y > 192;
  c.bake(at.lamps, (x, y) => {
    const i = c.at(x, y);
    return c.ceil[i] < OPEN ? (top(y) ? 0.4 : 0.16) : c.floor[i] >= TOP - 40 ? GLOOM : 0.9;
  });
  // It is dark up here for as long as he is, but for what his lamps throw.
  at.changes.push({ id: "cliff-dawn", takes: 4, set: brighten(c, (i, x, y) => (top(y) && c.floor[i] >= TOP - 40 ? (c.ceil[i] < OPEN ? 0.2 : 0.9 - GLOOM) : 0)) });
  LAMP_SPOTS.forEach(([x, y], which) => {
    const high = TOP + LAMP_HIGH * 0.74;
    at.changes.push({ id: lampId(which), takes: 0.35, set: brighten(c, (i, px, py) => {
      const d = Math.hypot(px - x, py - y);
      // Even as far as he can be hit in it, and then gone.
      const q = Math.max(0, Math.min(1, (LAMP_LIGHTS + 5 - d) / 13));
      return q > 0 && c.floor[i] < TOP + 60 && c.sight(x, y, high, px, py, c.floor[i] + 6) >= 1 - 9 / Math.max(9, d) ? q * (0.95 - (d / LAMP_LIGHTS) * 0.35) : 0;
    }) });
  });
  // Only what can be walked on goes on a map of it.
  c.bluff = (i) => c.floor[i] === whole[i] && Math.abs(whole[i] - TOP) > 1;
  return {
    ...at, chamber: c, inks: { stone: [K, B, BB, W], ground: [K, G, BG] }, haze: 0,
    beyond: () => {}, palette: null,
    over: () => ({ ...CLIFF_AT, up: 0, omit: "cliff" }),
    name: (_, y) => (y < 192 ? "INSIDE THE CLIFF" : "THE CLIFF TOP"),
    air: "wind",
  };
}
