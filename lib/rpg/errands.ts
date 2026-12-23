// What there is to be done, and who wants it done.
//
// One thing runs through all of it: three stones that the ley went through have
// gone dark, one in each of the lands beyond the moor, and something large has
// moved in on top of each. The rest are favours. People ask, the map keeps the
// list, and whoever asked fills her satchel.

import type { Actor } from "@/lib/rpg/interact";
import type { Sprite } from "@/lib/rpg/screen";
import { ITEM_BELL, ITEM_HORN, ITEM_LANTERN } from "@/lib/rpg/items";
import { MENHIR, MENHIR_LEY } from "@/lib/rpg/art";
import { WAYSTONE } from "@/lib/rpg/props";
import {
  FORT_POS,
  HOLLOW_POS,
  LASTPOST_POS,
  LEY_STONE_SPOTS,
  LOOKOUT_POS,
  RAIDERS_POS,
  REEDCUTTER_POS,
  WATCHTOWER_POS,
  type Land,
  type Spot,
} from "@/lib/rpg/lands";
import { CAMP_POS, CIRCLE_POS, GRAVES_POS } from "@/lib/rpg/world";

// --------------------------------------------------------------- the stones

export type Boon = "power" | "hide" | "staff";

export interface LeyStone extends Spot {
  land: Exclude<Land, "moor">;
  /** The lair of what has to be dead first, and what that is called. */
  keeper: string;
  title: string;
  boon: Boon;
  says: string;
}

export const LEY_STONES: readonly LeyStone[] = [
  {
    ...LEY_STONE_SPOTS.mire, land: "mire", keeper: "brood", title: "THE BROOD MOTHER", boon: "power",
    says: "THE STONE IN THE MIRE IS AWAKE. YOUR POWER COMES BACK FASTER NOW.",
  },
  {
    ...LEY_STONE_SPOTS.fells, land: "fells", keeper: "giant", title: "THE FELL GIANT", boon: "hide",
    says: "THE STONE ON THE FELLS IS AWAKE. BLOWS HURT YOU LESS NOW.",
  },
  {
    ...LEY_STONE_SPOTS.waste, land: "waste", keeper: "king", title: "THE BURNT KING", boon: "staff",
    says: "THE STONE IN THE FORT IS AWAKE. YOUR STAFF FILLS FASTER NOW.",
  },
];
export const ALL_AWAKE = "ALL THREE STONES ARE AWAKE AND THE LEY IS WHOLE. IT WILL MEND YOU WHEREVER YOU STAND.";

/** The names of the great ones, by the lairs they keep. */
export const TITLES: Readonly<Record<string, string>> = Object.fromEntries(LEY_STONES.map((s) => [s.keeper, s.title]));

/** The stones themselves, as they stand: dark, or with the light back in them. */
export function stoneActors(awake: readonly boolean[]): Actor[] {
  return LEY_STONES.map((s, which) => ({
    id: `stone-${s.land}`, x: s.x, y: s.y, sprite: awake[which] ? MENHIR_LEY : MENHIR, height: 58, reach: 40, scenery: true,
    glow: awake[which], label: "TOUCH THE STONE",
    interaction: awake[which] ? undefined : { kind: "stone", which },
  }));
}

// ------------------------------------------------------------- the waystones

/** Touch one, and that is where she wakes if she falls. The first is the circle's. */
export interface Waystone extends Spot {
  id: string;
  name: string;
}
export const WAYSTONES: readonly Waystone[] = [
  { id: "way-circle", name: "THE STONE CIRCLE", x: CIRCLE_POS.x + 96, y: CIRCLE_POS.y - 62 },
  { id: "way-mire", name: "THE REEDCUTTER'S FIRE", x: REEDCUTTER_POS.x + 34, y: REEDCUTTER_POS.y - 52 },
  { id: "way-fells", name: "THE LOOKOUT", x: LOOKOUT_POS.x - 46, y: LOOKOUT_POS.y + 26 },
  { id: "way-waste", name: "THE LAST POST", x: LASTPOST_POS.x - 40, y: LASTPOST_POS.y + 34 },
];

/** All but the one she would wake at anyway have something to be done to them. */
export function waystoneActors(at: string): Actor[] {
  return WAYSTONES.map((w) => ({
    id: w.id, x: w.x, y: w.y, sprite: WAYSTONE, height: 28, reach: 34, glow: w.id === at,
    label: "WAKE HERE IF YOU FALL", interaction: w.id === at ? undefined : { kind: "waystone" },
  }));
}

// --------------------------------------------------------------- the errands

export interface Errand {
  id: string;
  /** Who asks: one of denizens.ts. */
  giver: string;
  /** Who that is, for the list, and what is wanted, in a line of it. */
  who: string;
  short: string;
  /** The same said in full, for under the compass. */
  goal: string;
  ask: readonly string[];
  waiting: string;
  thanks: string;
  /** A lair to be cleared, or a thing to be brought back. */
  lair?: string;
  item?: string;
  at: Spot;
}

export const ERRANDS: readonly Errand[] = [
  {
    id: "road", giver: "village-innkeeper", who: "INNKEEPER", short: "CLEAR THE ROAD", goal: "DRIVE THE GOBLINS OFF THE ROAD", lair: "road",
    at: { x: 122, y: 467 },
    ask: ["THREE GOBLINS HAVE A CART OF MINE ON THE ROAD, SOUTH AND WEST OF HERE. SEE THEM OFF AND I WILL FILL YOUR SATCHEL."],
    waiting: "ARE THE GOBLINS STILL ON THE ROAD? THEN SO IS MY CART.",
    thanks: "I SAW THE LIGHTNING FROM HERE. TAKE ALL THE SCROLLS YOU CAN CARRY.",
  },
  {
    id: "camp", giver: "elf-warden", who: "WARDEN", short: "GOBLIN CAMP", goal: "CLEAR OUT THE GOBLIN CAMP", lair: "camp", at: CAMP_POS,
    ask: ["THEY HAVE A CAMP NORTH OF HERE, WHERE THE MOOR MEETS THE TREES. THERE ARE BARRELS THERE THAT DO NOT LIKE LIGHTNING. PUT AN END TO IT."],
    waiting: "WE STILL SEE THEIR FIRE AT NIGHT.",
    thanks: "THEIR FIRE IS OUT. THE GREENWOOD PAYS WHAT IT OWES.",
  },
  {
    id: "graves", giver: "hermit", who: "HERMIT", short: "QUIET THE GRAVES", goal: "LAY THE GRAVES TO REST", lair: "graves", at: GRAVES_POS,
    ask: ["THE DEAD EAST OF ME HAVE STOPPED LYING DOWN. THEY CARRY SHIELDS, SO CHARGE UP BEFORE YOU STRIKE. LET THEM REST."],
    waiting: "I CAN STILL HEAR THEM WALKING ABOUT OVER THERE.",
    thanks: "QUIET AT LAST. HERE. I ONLY EVER USED THESE TO LIGHT THE FIRE.",
  },
  {
    id: "lantern", giver: "village-wanderer", who: "VILLAGER", short: "FIND THE LANTERN", goal: "FIND THE LANTERN AT THE BURNT FORT", item: "LANTERN",
    at: { x: FORT_POS.x + 116, y: FORT_POS.y - 46 },
    ask: ["MY SISTER WENT EAST TO THE BURNT FORT AND CAME HOME WITHOUT HER LANTERN. IT WAS OUR MOTHER'S. WOULD YOU LOOK?"],
    waiting: "THE FORT IS FAR TO THE EAST, PAST THE HENGE. FOLLOW THE STONES WITH THE LIGHT IN THEM.",
    thanks: "YOU FOUND IT! SHE WILL NEVER HEAR THE END OF THIS. TAKE THESE, PLEASE.",
  },
  {
    id: "bell", giver: "reedcutter", who: "REEDCUTTER", short: "FIND THE BELL", goal: "FIND THE BELL IN THE HOLLOW", item: "BELL",
    at: { x: HOLLOW_POS.x + 6, y: HOLLOW_POS.y - 8 },
    ask: ["I RANG A BELL TO KEEP THE SPIDERS OFF. NOW THE SPIDERS HAVE THE BELL. IT IS IN THE HOLLOW, SOUTH AND WEST OF MY FIRE."],
    waiting: "LISTEN FOR IT. SOUTH AND WEST, WHERE THE TREES CLOSE UP.",
    thanks: "THAT IS THE ONE. I SHALL RING IT ALL NIGHT. THESE ARE YOURS.",
  },
  {
    id: "horn", giver: "lookout", who: "LOOKOUT", short: "FIND THE HORN", goal: "FIND THE HORN BY THE WATCHTOWER", item: "HORN",
    at: { x: WATCHTOWER_POS.x - 8, y: WATCHTOWER_POS.y - 52 },
    ask: ["I KEPT THE WATCHTOWER, NORTH AND EAST OF HERE, UNTIL THE STATUES ON TOP OF IT MOVED. MY HORN IS AT THE FOOT OF IT."],
    waiting: "WATCH THE TOP OF THE TOWER, NOT THE DOOR.",
    thanks: "IT STILL SOUNDS! IF THE GIANT COMES DOWN NOW, THE WHOLE MOOR WILL HEAR. TAKE THESE.",
  },
  {
    id: "raiders", giver: "soldier", who: "SOLDIER", short: "DRIVE OUT RAIDERS", goal: "DRIVE OUT THE RAIDERS", lair: "raiders", at: RAIDERS_POS,
    ask: ["I DIED HOLDING THIS ROAD AND I AM HOLDING IT STILL. THERE ARE RAIDERS TO THE NORTH AND EAST. I CANNOT LEAVE MY POST. YOU CAN."],
    waiting: "I HAVE STOOD HERE SIXTY YEARS. I CAN WAIT.",
    thanks: "THEN THE ROAD IS HELD. TAKE WHAT IS IN MY PACK. I DO NOT NEED IT.",
  },
];

export type Standing = "asked" | "ready" | "paid";

/** What she has been asked to do, and how far each of it has got. */
export class Errands {
  private readonly at = new Map<string, Standing>();

  /** Those not yet paid for, for the map to list. */
  open(): readonly (Errand & { ready: boolean })[] {
    return ERRANDS.filter((e) => this.at.has(e.id) && this.at.get(e.id) !== "paid").map((e) => ({
      ...e,
      ready: this.at.get(e.id) === "ready",
    }));
  }

  /** Bring them up to date with what she has done and what she carries. */
  note(cleared: ReadonlySet<string>, carried: readonly string[]): Errand | null {
    let done: Errand | null = null;
    for (const e of ERRANDS) {
      if (this.at.get(e.id) !== "asked" || !met(e, cleared, carried)) continue;
      this.at.set(e.id, "ready");
      done = e;
    }
    return done;
  }

  /** What `giver` has to say about it, if anything, and whether that settles it. */
  speak(
    giver: string,
    cleared: ReadonlySet<string>,
    carried: readonly string[],
  ): { id: string; lines: readonly string[]; first: boolean; settles: Errand | null } | null {
    const e = ERRANDS.find((q) => q.giver === giver);
    if (!e || this.at.get(e.id) === "paid") return null;
    if (met(e, cleared, carried)) {
      const known = this.at.has(e.id);
      this.at.set(e.id, "paid");
      return { id: e.id, lines: [e.thanks], first: !known, settles: e };
    }
    const first = !this.at.has(e.id);
    this.at.set(e.id, "asked");
    return { id: e.id, lines: first ? e.ask : [e.waiting], first, settles: null };
  }

  /** Whether it has been asked of her at all. */
  heard(id: string): boolean {
    return this.at.has(id);
  }

  paid(): number {
    return [...this.at.values()].filter((s) => s === "paid").length;
  }
}

function met(e: Errand, cleared: ReadonlySet<string>, carried: readonly string[]): boolean {
  return e.lair !== undefined ? cleared.has(e.lair) : carried.includes(e.item!);
}

// ---------------------------------------------------------------- the things

const THINGS: Readonly<Record<string, { sprite: Sprite; says: string }>> = {
  LANTERN: { sprite: ITEM_LANTERN, says: "A BRASS LANTERN, STILL WARM. SOMEBODY IN THE VILLAGE WILL WANT THIS." },
  BELL: { sprite: ITEM_BELL, says: "A HAND BELL. IT IS THE REEDCUTTER'S." },
  HORN: { sprite: ITEM_HORN, says: "A WATCHMAN'S HORN. THE LOOKOUT WILL WANT IT BACK." },
};

/** The things people have lost, lying where they lost them. */
export function lostThings(): Actor[] {
  return ERRANDS.filter((e) => e.item).map((e) => ({
    id: `lost-${e.id}`, x: e.at.x, y: e.at.y, sprite: THINGS[e.item!].sprite, height: 13, elevate: 4, glow: true, reach: 30,
    label: `TAKE THE ${e.item}`,
    interaction: { kind: "pickup", item: e.item!, onTake: THINGS[e.item!].says },
  }));
}
