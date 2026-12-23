// The enchanted forest, from the ground: what grows in it, and where it gives out.
//
// Every other wood on this moor is dead or dying, and one tree in a hundred has
// a leaf on it. Here they all have, and not only green ones. There is a glade in
// the middle, kept open so that the houses over it can be seen on the way in
// (boughs.ts), and the great wood stands all round it.
//
// world.ts asks this what to put on the ground, so nothing here may ask world.ts.

import { BOULDER_MOSSY } from "@/lib/rpg/art";
import { DECKS, FOREST_POS, FOREST_R, GLADE_R, HOSTS, LADDER, fromBoughs } from "@/lib/rpg/boughs";
import { steadyNoise } from "@/lib/rpg/dither";
import { BUSH, FALLEN_LOGS, MUSHROOM_PATCH, TREE_BIRCH, TREE_OAK, TREE_WILLOW } from "@/lib/rpg/flora";
import { offTrack } from "@/lib/rpg/lands";
import { BELLS_BLUE, BELLS_GOLD, BELLS_ROSE, CRYSTAL_BLUE, CRYSTAL_GOLD, CRYSTAL_ROSE, TOADSTOOLS } from "@/lib/rpg/props";
import { hash, type Sprite } from "@/lib/rpg/screen";

export interface Growth {
  x: number;
  y: number;
  sprite: Sprite;
  height: number;
}

const wander = steadyNoise(hash, 120);
/** How far past its edge it goes on thinning. */
const FRAY = 90;

/** How much of the forest there is at a place: 1 well inside it and nought out on the moor. */
export function enchantment(x: number, y: number): number {
  const dx = x - FOREST_POS.x;
  const dy = y - FOREST_POS.y;
  const far = FOREST_R + FRAY;
  if (dx > far || dx < -far || dy > far || dy < -far) return 0;
  const d = Math.hypot(dx, dy) + (wander(x + 900, y - 300) - 0.5) * 80;
  return Math.max(0, Math.min(1, (far - d) / (FRAY * 1.6)));
}
export const inForest = (x: number, y: number) => enchantment(x, y) > 0.5;

/** The ring of toadstools in the middle of the glade, and what is inside it. */
export const RING = { x: FOREST_POS.x + 6, y: FOREST_POS.y - 52, r: 46 };

/** One great tree to every square of this, but where there has to be room. */
const STAND = 58;

/**
 * Room for the trees to have been let alone in: not up against the houses, nor
 * over the way in, which is as wide as it has to be to see them down it.
 */
const roomFor = (x: number, y: number) =>
  Math.hypot(x - FOREST_POS.x, y - FOREST_POS.y) > GLADE_R && fromBoughs(x, y) > 64 && offTrack(x, y) > (y > FOREST_POS.y - FOREST_R - 40 ? 84 : 40);

function treeIn(gx: number, gy: number): Growth | null {
  const roll = hash(gx * 7 + 3, gy * 11 + 5);
  const x = (gx + 0.5) * STAND + ((roll % 41) - 20);
  const y = (gy + 0.5) * STAND + ((Math.floor(roll / 7) % 41) - 20);
  const here = enchantment(x, y);
  // Thinning toward the edge, and smaller.
  if (here < 0.1 || (roll % 100) / 100 > 0.35 + here || !roomFor(x, y)) return null;
  const size = 0.62 + 0.38 * here;
  const most = underRail(x, y);
  const kind = Math.floor(roll / 3) % 10;
  if (kind < 5) return { x, y, sprite: TREE_OAK, height: Math.min(most, (112 + (roll % 5) * 8) * size) };
  if (kind < 8) return { x, y, sprite: TREE_BIRCH, height: Math.min(most, (92 + (roll % 5) * 8) * size) };
  return { x, y, sprite: TREE_WILLOW, height: Math.min(most, (88 + (roll % 4) * 7) * size) };
}

/**
 * How tall a tree there may be and not come up past the eye of whoever is on
 * the nearest deck. One that did would rear up at her as she walked towards it;
 * one that does not goes down out of sight under the rail.
 */
function underRail(x: number, y: number): number {
  let most = Infinity;
  for (const d of DECKS) {
    const gap = Math.hypot(x - d.x, y - d.y) - d.r;
    if (gap < 210) most = Math.min(most, d.h - 10 + gap * 0.16);
  }
  return most;
}

/** What is about on the floor of it, by how often. */
function smallIn(gx: number, gy: number, side: number): Growth | null {
  const roll = hash(gx * 13 + 1, gy * 17 + 9);
  const x = (gx + 0.5) * side + ((roll % 23) - 11);
  const y = (gy + 0.5) * side + ((Math.floor(roll / 5) % 23) - 11);
  if (enchantment(x, y) < 0.3 || offTrack(x, y) < 17) return null;
  if (HOSTS.some((t) => Math.hypot(x - t.x, y - t.y) < t.girth * 2.6)) return null;
  // The foot of the ladder and the ring are kept clear.
  if (Math.hypot(x - LADDER.x, y - LADDER.footY) < 34 || Math.hypot(x - RING.x, y - RING.y) < RING.r + 10) return null;
  const n = roll % 40;
  // Each sort of flower has its own part of the wood.
  const bed = wander(x * 1.6 + 400, y * 1.6);
  if (n < 13) return { x, y, sprite: bed < 0.45 ? BELLS_BLUE : bed < 0.58 ? BELLS_ROSE : BELLS_GOLD, height: 7 + (roll % 4) };
  if (n < 16) return { x, y, sprite: TOADSTOOLS, height: 9 + (roll % 5) * 3 };
  if (n < 18) return { x, y, sprite: MUSHROOM_PATCH, height: 9 + (roll % 3) };
  if (n < 23) return { x, y, sprite: BUSH, height: 11 + (roll % 4) * 3 };
  if (n < 24) return { x, y, sprite: [CRYSTAL_BLUE, CRYSTAL_ROSE, CRYSTAL_GOLD][Math.floor(roll / 40) % 3], height: 12 + (roll % 4) * 3 };
  if (n < 25) return { x, y, sprite: BOULDER_MOSSY, height: 8 + (roll % 3) * 2 };
  if (n < 26 && fromBoughs(x, y) > 10) return { x, y, sprite: FALLEN_LOGS[roll % FALLEN_LOGS.length], height: 12 };
  return null;
}

/** All that grows with its foot in a square of the moor. */
export function growthIn(x0: number, y0: number, side: number): Growth[] {
  const far = FOREST_R + FRAY + side;
  if (Math.abs(x0 + side / 2 - FOREST_POS.x) > far || Math.abs(y0 + side / 2 - FOREST_POS.y) > far) return [];
  const out: Growth[] = [];
  const over = (step: number, make: (gx: number, gy: number) => Growth | null) => {
    for (let gy = Math.floor(y0 / step) - 1; gy <= (y0 + side) / step + 1; gy++) {
      for (let gx = Math.floor(x0 / step) - 1; gx <= (x0 + side) / step + 1; gx++) {
        const g = make(gx, gy);
        if (g && g.x >= x0 && g.x < x0 + side && g.y >= y0 && g.y < y0 + side) out.push(g);
      }
    }
  };
  over(STAND, treeIn);
  over(33, (gx, gy) => smallIn(gx, gy, 33));
  return out;
}

/** What was put where it is: the ring, and something that shines at the foot of every great tree. */
export const PLANTED: readonly Growth[] = [
  ...Array.from({ length: 15 }, (_, i) => {
    const a = (i / 15) * Math.PI * 2;
    return { x: RING.x + Math.sin(a) * RING.r, y: RING.y + Math.cos(a) * RING.r, sprite: TOADSTOOLS, height: 8 + ((i * 7) % 5) * 1.6 };
  }),
  ...HOSTS.flatMap((t, i) =>
    [0.6, 2.4, 4.4].map((a, k) => ({
      x: t.x + Math.sin(a + i) * t.girth * 2.3,
      y: t.y + Math.cos(a + i) * t.girth * 2.3,
      sprite: k === 0 ? [CRYSTAL_ROSE, CRYSTAL_BLUE, CRYSTAL_GOLD][i % 3] : k === 1 ? TOADSTOOLS : BUSH,
      height: k === 0 ? 17 : k === 1 ? 19 : 14,
    })),
  ),
].filter((g) => Math.hypot(g.x - LADDER.x, g.y - LADDER.footY) > 40);

// ---------------------------------------------------------------- the shade

/**
 * What the decks and the trunks keep the light off in a square of the ground,
 * `ax`, `ay` being the way it falls for each unit up: to be asked of any point
 * in it, or null if they keep it off none.
 */
export function shadeOfBoughs(x0: number, y0: number, side: number, ax: number, ay: number): ((x: number, y: number) => boolean) | null {
  const [mx, my, wide] = [x0 + side / 2, y0 + side / 2, side * 0.71];
  const decks = DECKS.map((d) => ({ x: d.x + ax * d.h, y: d.y + ay * d.h, r: d.r })).filter((d) => Math.hypot(mx - d.x, my - d.y) < d.r + wide);
  const len = Math.hypot(ax, ay);
  const [ux, uy] = [ax / len, ay / len];
  const trunks = HOSTS.map((t) => ({ x: t.x, y: t.y, long: t.tall * len, half: t.girth * 0.95 })).filter((t) => {
    const along = Math.max(0, Math.min(t.long, (mx - t.x) * ux + (my - t.y) * uy));
    return Math.hypot(mx - t.x - ux * along, my - t.y - uy * along) < t.half + wide;
  });
  if (decks.length + trunks.length === 0) return null;
  return (x, y) =>
    decks.some((d) => (x - d.x) ** 2 + (y - d.y) ** 2 < d.r * d.r) ||
    trunks.some((t) => {
      const along = (x - t.x) * ux + (y - t.y) * uy;
      return along > 0 && along < t.long && Math.abs((x - t.x) * uy - (y - t.y) * ux) < t.half;
    });
}
