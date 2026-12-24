// Up in the treehouses of the enchanted forest: what can be stood on, who lives
// there and what they have.
//
// It is a place like the others in realms.ts, off to the east of everything,
// but it is not drawn as they are. It is the moor's own picture taken from
// higher up (place.ts), with the same boards under her that were over her a
// moment ago, so there is no going through anything on the ladder. Where the
// boards are is in boughs.ts; what they look like is in treehouses.ts.

import { CAPS, DECKS, FOREST_POS, HOSTS, HUTS, LADDER, LIP, REACH, boardsOver, roomAloft, roomAt, slide, solidAt, underfoot } from "@/lib/rpg/boughs";
import { ELF_ARCHER, NPC_SEER, ROOK } from "@/lib/rpg/bestiary";
import { Chamber, NONE, OPEN, SOLID } from "@/lib/rpg/chamber";
import { BUSH, SPIRIT_WISP } from "@/lib/rpg/flora";
import type { Interaction } from "@/lib/rpg/interact";
import { ITEM_FEATHER } from "@/lib/rpg/items";
import { K } from "@/lib/rpg/palette";
import { BELLS_BLUE, BELLS_GOLD, BELLS_ROSE, CAULDRON, CRYSTAL_BLUE, CRYSTAL_ROSE, ROPE, TOADSTOOLS } from "@/lib/rpg/props";
import type { Sprite } from "@/lib/rpg/screen";
import { Site, type Plan } from "@/lib/rpg/site";
import { LEADS } from "@/lib/rpg/skins";
import { BARREL, BED, TOWN_BAKER, TOWN_CHILD, TRESTLE, VILLAGE_WANDERER } from "@/lib/rpg/village";

/** Where the south-west corner of it is, over the moor. */
export const CANOPY = { x: FOREST_POS.x - REACH, y: FOREST_POS.y - REACH };

/** Boards on trees: round, and hung at every angle, so it is not asked of squares. */
class Canopy extends Chamber {
  /** Slide a move along the edge of things, which up here is never straight. */
  override walk(fromX: number, fromY: number, toX: number, toY: number, r = 7): { x: number; y: number } {
    return slide((x, y) => roomAt(x + CANOPY.x, y + CANOPY.y, r), fromX, fromY, toX, toY);
  }

  override fits(x: number, y: number, z: number, r = 6): boolean {
    return roomAloft(x + CANOPY.x, y + CANOPY.y, z, r) >= 0;
  }
  override fly(fromX: number, fromY: number, toX: number, toY: number, z: number, r = 6): { x: number; y: number } {
    return slide((x, y) => roomAloft(x + CANOPY.x, y + CANOPY.y, z, r), fromX, fromY, toX, toY);
  }
  override under(x: number, y: number, z: number): number | null {
    const on = underfoot(x + CANOPY.x, y + CANOPY.y);
    return on !== null && z >= on - LIP ? on : null;
  }
  override lidOver(x: number, y: number, z: number): number {
    return boardsOver(x + CANOPY.x, y + CANOPY.y, z);
  }

  override heightAt(x: number, y: number): number {
    const [px, py] = [x + CANOPY.x, y + CANOPY.y];
    const on = underfoot(px, py);
    if (on !== null) return on;
    let [best, h] = [Infinity, this.base];
    for (const d of [...DECKS, ...CAPS]) {
      const off = Math.hypot(px - d.x, py - d.y) - d.r;
      if (off < best) [best, h] = [off, d.h];
    }
    return h;
  }

  override sight(x0: number, y0: number, z0: number, x1: number, y1: number, z1: number): number {
    const n = Math.max(1, Math.ceil(Math.hypot(x1 - x0, y1 - y0) / 3));
    for (let k = 1; k <= n; k++) {
      const q = k / n;
      if (solidAt(x0 + (x1 - x0) * q + CANOPY.x, y0 + (y1 - y0) * q + CANOPY.y, z0 + (z1 - z0) * q)) return (k - 1) / n;
    }
    return 1;
  }
}

const talk = (name: string, ...lines: string[]): Interaction => ({ kind: "talk", name, lines });

export function canopy(): Plan {
  const c = new Canopy(REACH * 2, REACH * 2, LEADS, DECKS[0].h);
  const at = new Site(c);
  // For whatever asks the squares: the map in the corner, and what flies.
  c.each(0, 0, REACH * 2, REACH * 2, (i, x, y) => {
    const [px, py] = [x + CANOPY.x, y + CANOPY.y];
    const on = underfoot(px, py);
    c.ceil[i] = OPEN;
    c.skin[i] = LEADS;
    c.floor[i] = on === null ? NONE : roomAt(px, py, 0) < 1 && solidAt(px, py, on + 10) ? SOLID : on;
  });

  /** Beside a thing, by which way from it and how far. */
  const by = (of: { x: number; y: number }, a: number, r: number): [number, number] => [of.x - CANOPY.x + Math.sin(a) * r, of.y - CANOPY.y + Math.cos(a) * r];
  const put = (of: { x: number; y: number }, a: number, r: number, sprite: Sprite, height: number, solid?: number, elevate?: number) =>
    at.put(...by(of, a, r), { sprite, height, solid, elevate, scenery: sprite === BUSH });

  const [landing, porch, , garden, hall, , lamps, lampHut, nest, loft] = DECKS;
  const [cottage, elder, workshop] = HUTS;

  // The top of the ladder.
  put(landing, -2.3, 39, BARREL, 15, 6);
  put(landing, -1.9, 41, BELLS_BLUE, 9);
  put(landing, -0.2, 43, BUSH, 9, 5);
  at.who(LADDER.x - CANOPY.x, LADDER.topY - CANOPY.y, {
    sprite: ROPE, height: 0, id: "ladder-top", reach: 24, label: "CLIMB DOWN THE LADDER", interaction: { kind: "ladder" },
  });

  // The cottage, whose door is shut to nobody.
  put(cottage, cottage.door + Math.PI, 25, BED, 14, 9);
  put(cottage, cottage.door + 1.7, 27, TRESTLE, 13, 7);
  put(cottage, cottage.door - 1.7, 28, BARREL, 14, 5);
  put(porch, 2.9, 44, TOADSTOOLS, 12);
  at.who(...by(cottage, cottage.door - 2.5, 19), {
    sprite: VILLAGE_WANDERER, height: 27, id: "tree-weaver", reach: 32, solid: 6, label: "SPEAK TO THE WEAVER",
    interaction: talk("THE WEAVER",
      "OH! COME IN, COME IN. NOBODY EVER COMES UP. THEY LOOK AT THE LADDER AND THEY SAY ANOTHER DAY.",
      "I MADE THE BRIDGES. ALL OF THEM, WITH THESE HANDS. IF ONE SWINGS, THAT IS THE BRIDGE BEING FRIENDLY.",
    ),
  });

  // The garden, and who bakes in it.
  for (const [a, r, sprite, high] of [
    [-0.1, 43, BELLS_GOLD, 10], [-0.35, 45, BUSH, 10], [0.4, 44, TOADSTOOLS, 13], [-1.75, 46, BUSH, 10], [-2.1, 44, BELLS_ROSE, 10], [-2.45, 45, BUSH, 9],
    [2.2, 44, BELLS_BLUE, 9], [2.6, 43, TOADSTOOLS, 11],
  ] as const) put(garden, a, r, sprite, high, sprite === BUSH ? 5 : undefined);
  at.who(...by(garden, -1.9, 24), {
    sprite: TOWN_BAKER, height: 26, id: "tree-baker", reach: 34, solid: 6, label: "SPEAK TO THE BAKER",
    interaction: talk("THE HONEY BAKER",
      "HONEY CAKES. MIND THE EDGE. THREE TRAYS HAVE GONE OVER IT, AND NOW THERE ARE BADGERS WHO WAIT.",
      "EVERY OTHER WOOD ON THE MOOR IS DYING. THIS ONE NEVER HEARD ABOUT IT, AND WE HAVE AGREED NOT TO SAY.",
    ),
  });

  // The elder tree, and the oldest of them, who does the mending.
  put(hall, 3.0, 54, CRYSTAL_ROSE, 19, 6);
  put(hall, -2.6, 55, TOADSTOOLS, 15);
  put(elder, elder.door + 2.2, 32, CAULDRON, 17, 8);
  put(elder, elder.door - 2.2, 33, TRESTLE, 14, 8);
  put(elder, elder.door - 1.25, 36, CRYSTAL_BLUE, 15, 5);
  put(elder, elder.door + 1.3, 36, BARREL, 15, 6);
  at.who(...by(elder, elder.door + Math.PI, 27), {
    sprite: NPC_SEER, height: 29, id: "tree-elder", reach: 40, solid: 7, label: "SPEAK TO THE ELDEST",
    interaction: {
      kind: "bless", name: "THE ELDEST",
      lines: [
        "SIT. DRINK THIS. IT IS ONLY HONEY AND RAIN, BUT THE RAIN CAME A LONG WAY DOWN THROUGH THE LEAVES.",
        "THIS TREE WAS OLD WHEN THE STONES WERE PUT UP. IT REMEMBERS THE LEY WHEN IT WAS WIDE AS A RIVER.",
        "WAKE THE THREE STONES AND IT MAY BE AGAIN. COME BACK WHENEVER YOU ARE HURT. IT IS ONLY A LADDER.",
      ],
    },
  });

  // The lamplighter's, where all the lamps come from.
  put(workshop, workshop.door + Math.PI, 23, TRESTLE, 13, 7);
  put(workshop, workshop.door + 1.8, 25, BARREL, 14, 5);
  put(workshop, workshop.door - 1.8, 25, CRYSTAL_ROSE, 13, 5);
  put(lamps, -2.75, 42, CRYSTAL_BLUE, 14, 5);
  for (const [a, up] of [[0.4, 25], [2.5, 30], [-2.6, 22]] as const) put(lampHut, workshop.door + a, 15, SPIRIT_WISP, 7, undefined, up);
  at.who(...by(lamps, 2.95, 24), {
    sprite: ELF_ARCHER, height: 27, id: "tree-lamplighter", reach: 34, solid: 6, label: "SPEAK TO THE LAMPLIGHTER",
    interaction: talk("THE LAMPLIGHTER",
      "THE GOLD ONES ARE OIL. THE OTHERS ARE NOT LAMPS. THEY JUST LIKE TO SIT WHERE THE LAMPS ARE.",
      "TWO HUNDRED AND SIX EVERY EVENING. BY THE TIME I HAVE LIT THE LAST THE FIRST IS OUT. IT IS A LIVING.",
    ),
  });

  // The nest: as high as there are boards.
  put(nest, 2.0, 30, BELLS_GOLD, 8);
  at.who(...by(nest, 2.6, 18), {
    sprite: TOWN_CHILD, height: 17, id: "tree-child", reach: 30, solid: 5, label: "SPEAK TO THE CHILD",
    interaction: talk("A CHILD",
      "I CAN SEE YOUR HOUSE FROM HERE. DO YOU HAVE A HOUSE?",
      "ONLY THE ROOK IS HIGHER. IT HAS NO BRIDGE. YOU GO ROUND THE BACK OF THE BIG TREE AND YOU JUMP. I AM NOT ALLOWED.",
      "THAT IS THE KEEP OVER THERE. I WAVE AT IT EVERY NIGHT AND IT NEVER WAVES BACK.",
    ),
  });
  // The rook's, that nobody built a bridge to.
  put(loft, 1.9, 27, BARREL, 14, 5);
  put(loft, 2.7, 26, BELLS_BLUE, 9);
  put(loft, 0.9, 28, BUSH, 9, 5);
  put(loft, -2.6, 25, CRYSTAL_BLUE, 12, 5);
  at.who(...by(loft, 3.1, 19), {
    sprite: ITEM_FEATHER, height: 13, elevate: 3, glow: true, id: "rook-feather", reach: 24, label: "TAKE THE FEATHER",
    interaction: { kind: "pickup", item: "FEATHER", onTake: "A ROOK'S FEATHER. IT WEIGHS LESS THAN NOTHING, AND NOW SO DO YOU, A LITTLE." },
  });
  at.who(...by(loft, 1.75, 25), {
    sprite: ROOK, height: 16, elevate: 14, id: "rook", reach: 26, label: "SPEAK TO THE ROOK",
    interaction: talk("THE ROOK",
      "YOU JUMPED. THEY ALL SAY THEY WILL, AND THEN THEY LOOK DOWN.",
      "HAVE A FEATHER. I DROP THEM ALL OVER. A THING THAT HAS ONE DOES NOT TIRE SO SOON.",
      "THERE ARE OTHER PLACES NOBODY GOES. A MASON SLEPT IN THE WALL OF THE GULCH. A BIT OF A STAR IS ON A ROCK IN THE CHASM. I HAVE SAT ON BOTH.",
    ),
  });
  // Something that lives in each of the trees.
  for (const t of HOSTS) at.props.push({ x: t.x - CANOPY.x + t.girth + 1, y: t.y - CANOPY.y - 6, sprite: SPIRIT_WISP, height: 6, stands: t.floor, elevate: 34 });

  return {
    ...at, chamber: c, inks: { stone: [K, K], ground: [K, K] }, haze: 0, beyond: () => {},
    palette: null, air: "wind", safe: () => true, fine: 8,
    over: () => ({ ...CANOPY, up: 0, part: true, mapless: true }),
    name: (x, y) => {
      const [px, py] = [x + CANOPY.x, y + CANOPY.y];
      return Math.hypot(px - loft.x, py - loft.y) < loft.r ? "THE ROOK'S LOFT" : CAPS.some((c) => Math.hypot(px - c.x, py - c.y) < c.r) ? "THE TOADSTOOLS" : "THE TREEHOUSES";
    },
    down: { x: LADDER.x - CANOPY.x, y: LADDER.topY - CANOPY.y },
    leapt: [...CAPS, { x: loft.x - 8, y: loft.y }].map((p) => ({ x: p.x - CANOPY.x, y: p.y - CANOPY.y })),
  };
}
