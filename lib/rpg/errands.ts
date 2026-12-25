// What there is to be done, and who wants it done.
//
// One thing runs through all of it: three stones that the ley went through have
// gone dark, one in each of the lands beyond the moor, and something large has
// moved in on top of each. The rest are favours. People ask, the map keeps the
// list, and whoever asked pays for it: in gold as a rule, some by mending him,
// and only those who know anything about magic in magic.

import type { Actor } from "@/lib/rpg/interact";
import type { Sprite } from "@/lib/rpg/screen";
import { ITEM_BELL, ITEM_HORN, ITEM_LANTERN, ITEM_MASK } from "@/lib/rpg/items";
import { MENHIR, MENHIR_LEY } from "@/lib/rpg/art";
import { WAYSTONE } from "@/lib/rpg/props";
import {
  BONES_POS,
  FORT_POS,
  HOLLOW_POS,
  LASTPOST_POS,
  LEY_STONE_SPOTS,
  LOOKOUT_POS,
  MOUTH_POS,
  OASIS_POS,
  RAIDERS_POS,
  REEDCUTTER_POS,
  TEMPLE_POS,
  WATCHTOWER_POS,
  type LeyLand,
  type Spot,
} from "@/lib/rpg/lands";
import { floorIn, placeIn, realmAt } from "@/lib/rpg/realms";
import { CLIFF_STONE_POS, GULCH_DOORSTEP, HOVEL_DOORSTEP, KEEP_DOORSTEP, TOWER_DOORSTEP, TOWER_POS } from "@/lib/rpg/thresholds";
import { CAMP_POS, CIRCLE_POS, GRAVES_POS, ROOKERY_POS } from "@/lib/rpg/world";

// --------------------------------------------------------------- the stones

export type Boon = "power" | "hide" | "staff";

export interface LeyStone extends Spot {
  land: LeyLand;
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
export const TITLES: Readonly<Record<string, string>> = {
  ...Object.fromEntries(LEY_STONES.map((s) => [s.keeper, s.title])),
  rookery: "THE OLD RAVEN",
  gaoler: "THE GAOLER",
  crown: "THE STONE WARDEN",
  queen: "THE PALE QUEEN",
  trolls: "THE TROLLS",
  bull: "THE BULL",
  mouth: "THE ONE UNDER THE SAND",
  lamplighter: "THE LAMPLIGHTER",
};
/** And what there is to be said with one of them out of the way. */
export const WITH_THEM_GONE: Readonly<Record<string, string>> = {
  ...Object.fromEntries(LEY_STONES.map((s) => [s.keeper, "   TOUCH THE STONE"])),
  crown: "   CLIMB THE LIGHT",
  queen: "   TAKE THE COAL",
  bull: "   TAKE THE THREAD",
  lamplighter: "   TAKE THE LAMP",
};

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
  /** What the place it is at is called, among those she has seen (lands.ts). */
  by?: string;
}
export const WAYSTONES: readonly Waystone[] = [
  { id: "way-circle", name: "THE STONE CIRCLE", x: CIRCLE_POS.x + 96, y: CIRCLE_POS.y - 62 },
  { id: "way-mire", name: "THE REEDCUTTER'S FIRE", by: "THE REEDCUTTER", x: REEDCUTTER_POS.x + 34, y: REEDCUTTER_POS.y - 52 },
  { id: "way-fells", name: "THE LOOKOUT", by: "THE LOOKOUT", x: LOOKOUT_POS.x - 46, y: LOOKOUT_POS.y + 26 },
  { id: "way-waste", name: "THE LAST POST", by: "THE LAST POST", x: LASTPOST_POS.x - 40, y: LASTPOST_POS.y + 34 },
  { id: "way-desert", name: "THE OASIS", by: "THE OASIS", x: OASIS_POS.x + 24, y: OASIS_POS.y + 60 },
  { id: "way-town", name: "THE TOWN SQUARE", by: "THE TOWN", x: 1084, y: 104 },
  { id: "way-tower", name: "THE BLACK TOWER", by: "THE BLACK TOWER", x: TOWER_POS.x + 74, y: TOWER_POS.y - 176 },
  { id: "way-under", name: "THE UNDERWORLD", ...placeIn("under", 408, 104) },
];

/**
 * The one she would wake at is the one she can travel from, if she has been to
 * any other. `known` is how many she has.
 */
export function waystoneActors(at: string, known = 1): Actor[] {
  const underfoot = ({ x, y }: Spot) => {
    const r = realmAt(x);
    return r ? floorIn(r, x, y) : undefined;
  };
  return WAYSTONES.map((w) => ({
    id: w.id, x: w.x, y: w.y, stands: underfoot(w), sprite: WAYSTONE, height: 28, reach: 34, glow: w.id === at,
    ...(w.id !== at
      ? { label: "WAKE HERE IF YOU FALL", interaction: { kind: "waystone" } }
      : { label: "TRAVEL TO ANOTHER BLUE FIRE", interaction: known > 1 ? { kind: "travel" } : undefined }),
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
  /** Where it really is, when `at` is only the door on the moor that leads there. */
  within?: Spot;
  /** Where on the moor to go to get to them, if they are not out on it, and where they really are. */
  home?: Spot;
  hearth?: Spot;
  /** What it is paid in: gold, by its level; life, as much as he has room for; or a scroll. */
  pays?: "gold" | "life" | "scroll";
  /** What comes of it besides, or instead. */
  gives?: string;
  /** Somebody who has to be beaten before there is any getting to whoever asks. */
  after?: string;
}

export const ERRANDS: readonly Errand[] = [
  {
    id: "road", giver: "village-innkeeper", who: "INNKEEPER", short: "CLEAR THE ROAD", goal: "DRIVE THE GOBLINS OFF THE ROAD", lair: "road",
    at: { x: 150, y: 821 },
    ask: ["THREE GOBLINS HAVE A CART OF MINE ON THE ROAD, SOUTH AND WEST OF HERE. SEE THEM OFF AND I WILL PAY YOU FOR IT."],
    waiting: "ARE THE GOBLINS STILL ON THE ROAD? THEN SO IS MY CART.",
    thanks: "I SAW THE LIGHTNING FROM HERE. HERE IS YOUR MONEY, AND TAKE THIS CLOAK. IT IS THE WARMEST I HAVE, AND THERE IS SNOW NORTH OF THE KEEP.",
    pays: "gold", gives: "A WARM CLOAK   SNOW CANNOT CHILL YOU",
  },
  {
    id: "camp", giver: "elf-warden", who: "WARDEN", short: "GOBLIN CAMP", goal: "CLEAR OUT THE GOBLIN CAMP", lair: "camp", at: CAMP_POS,
    ask: ["THEY HAVE A CAMP NORTH OF HERE, WHERE THE MOOR MEETS THE TREES. THERE ARE BARRELS THERE THAT DO NOT LIKE LIGHTNING. PUT AN END TO IT."],
    waiting: "WE STILL SEE THEIR FIRE AT NIGHT.",
    thanks: "THEIR FIRE IS OUT. HOLD STILL. THE GREENWOOD LOOKS AFTER ITS FRIENDS.",
    pays: "life",
  },
  {
    id: "graves", giver: "hermit", who: "HERMIT", short: "QUIET THE GRAVES", goal: "LAY THE GRAVES TO REST", lair: "graves", at: GRAVES_POS,
    ask: ["THE DEAD EAST OF ME HAVE STOPPED LYING DOWN. THEY CARRY SHIELDS, SO CHARGE UP BEFORE YOU STRIKE. LET THEM REST."],
    waiting: "I CAN STILL HEAR THEM WALKING ABOUT OVER THERE.",
    thanks: "QUIET AT LAST. SIT DOWN. THERE IS NOT MUCH WRONG WITH ANYBODY THAT MY BROTH WILL NOT MEND.",
    pays: "life",
  },
  {
    id: "lantern", giver: "village-wanderer", who: "VILLAGER", short: "FIND THE LANTERN", goal: "FIND THE LANTERN AT THE BURNT FORT", item: "LANTERN",
    at: { x: FORT_POS.x + 116, y: FORT_POS.y - 46 },
    ask: ["MY SISTER WENT EAST TO THE BURNT FORT AND CAME HOME WITHOUT HER LANTERN. IT WAS OUR MOTHER'S. WOULD YOU LOOK?"],
    waiting: "THE FORT IS FAR TO THE EAST, PAST THE HENGE. FOLLOW THE STONES WITH THE LIGHT IN THEM.",
    thanks: "YOU FOUND IT! SHE WILL NEVER HEAR THE END OF THIS. TAKE THIS, PLEASE. IT IS WHAT WE HAVE PUT BY.",
    pays: "gold",
  },
  {
    id: "bell", giver: "reedcutter", who: "REEDCUTTER", short: "FIND THE BELL", goal: "FIND THE BELL IN THE HOLLOW", item: "BELL",
    at: { x: HOLLOW_POS.x + 6, y: HOLLOW_POS.y - 8 },
    ask: ["I RANG A BELL TO KEEP THE SPIDERS OFF. NOW THE SPIDERS HAVE THE BELL. IT IS IN THE HOLLOW, SOUTH AND WEST OF MY FIRE."],
    waiting: "LISTEN FOR IT. SOUTH AND WEST, WHERE THE TREES CLOSE UP.",
    thanks: "THAT IS THE ONE. I SHALL RING IT ALL NIGHT. NOW EAT. THAT IS EEL. IT WILL PUT THE LIFE BACK INTO YOU.",
    pays: "life",
  },
  {
    id: "horn", giver: "lookout", who: "LOOKOUT", short: "FIND THE HORN", goal: "FIND THE HORN BY THE WATCHTOWER", item: "HORN",
    at: { x: WATCHTOWER_POS.x - 8, y: WATCHTOWER_POS.y - 52 },
    ask: ["I KEPT THE WATCHTOWER, NORTH AND EAST OF HERE, UNTIL THE STATUES ON TOP OF IT MOVED. MY HORN IS AT THE FOOT OF IT."],
    waiting: "WATCH THE TOP OF THE TOWER, NOT THE DOOR.",
    thanks: "IT STILL SOUNDS! IF THE GIANT COMES DOWN NOW, THE WHOLE MOOR WILL HEAR. TAKE MY WAGES. THERE IS NOWHERE UP HERE TO SPEND THEM.",
    pays: "gold",
  },
  {
    id: "raiders", giver: "soldier", who: "SOLDIER", short: "DRIVE OUT RAIDERS", goal: "DRIVE OUT THE RAIDERS", lair: "raiders", at: RAIDERS_POS,
    ask: ["I DIED HOLDING THIS ROAD AND I AM HOLDING IT STILL. THERE ARE RAIDERS TO THE NORTH AND EAST. I CANNOT LEAVE MY POST. YOU CAN."],
    waiting: "I HAVE STOOD HERE SIXTY YEARS. I CAN WAIT.",
    thanks: "THEN THE ROAD IS HELD. TAKE WHAT IS IN MY PACK, AND MY BOOTS. FIRE NEVER GOT THROUGH THEM, AND I AM DONE WALKING.",
    pays: "gold", gives: "FIREPROOF BOOTS   WALK ON BURNING GROUND",
  },
  {
    id: "rookery", giver: "reeve", who: "REEVE", short: "CLEAR THE ROOKERY", goal: "CLEAR THE DEAD PINES BY THE TOWN", lair: "rookery", at: ROOKERY_POS,
    ask: [
      "THE RAVENS IN THE DEAD PINES HAVE HAD THE HENS, AND NOW THEY ARE LOOKING AT THE CHILDREN.",
      "THERE IS AN OLD ONE AMONG THEM AS BIG AS A DOG, AND THE REST DO AS IT DOES. IT HAS SEEN OFF EVERYBODY I SENT.",
      "IT IS JUST OUTSIDE THE WALL, TO THE NORTH AND WEST. SEE TO THEM AND THE TOWN WILL SEE TO YOU.",
    ],
    waiting: "THE DEAD PINES, OUTSIDE THE WALL, NORTH AND WEST. WHEN THE OLD ONE COMES DOWN, SLIDE OUT OF ITS WAY.",
    thanks: "NOT A FEATHER ON THE ROOFS THIS MORNING. THE TOWN PAYS WHAT IT OWES. HERE.",
    pays: "gold",
  },
  {
    id: "ring", giver: "baker", who: "BAKER", short: "THE BAKER'S RING", goal: "FIND THE RING UNDER THE KEEP", item: "RING", at: KEEP_DOORSTEP, within: placeIn("keep", 92, 224),
    ask: [
      "MY WILL WENT DOWN UNDER THE KEEP FOR A WAGER, AND HE DID NOT COME UP. THEY SAY THERE ARE CELLS.",
      "I KNOW WHAT YOU WILL FIND. BUT HE HAD A RING, AND I SHOULD LIKE IT BACK.",
    ],
    waiting: "THE CELLS UNDER THE KEEP. THROUGH THE IRON DOOR, DOWN, AND THEN WEST.",
    thanks: "YES. THAT IS HIS. TAKE THIS. IT IS WHAT HE WOULD HAVE WON, IF HE HAD COME UP.",
    pays: "gold",
  },
  // The witch asks three times, and each is further in than the last.
  {
    id: "trolls", giver: "witch", who: "WITCH", short: "THE THREE TROLLS", goal: "KILL THE THREE TROLLS IN THE GULCH", lair: "trolls",
    at: GULCH_DOORSTEP, within: placeIn("trolls", 600, 660), home: HOVEL_DOORSTEP, hearth: placeIn("hovel", 104, 150),
    ask: [
      "WIPE YOUR FEET. NOW. THREE TROLLS HAVE MOVED IN UNDER THE FELLS AND THEY HAVE EATEN MY OTHER CAT.",
      "NORTH AND EAST OF HERE THE HILL IS SPLIT DOWN THE MIDDLE. GO IN AT THE CLEFT, OVER THE BRIDGE, AND UP THE ROPE AT THE FAR END.",
    ],
    waiting: "THE CLEFT IS NORTH AND EAST OF HERE. THEY THROW THINGS. KEEP MOVING AND THEY MISS.",
    thanks: "ALL THREE? GOOD. THE CAT WOULD HAVE LIKED YOU. IT LIKED NOBODY. TAKE THIS SCROLL. I WROTE IT MYSELF, SO DO NOT READ IT INDOORS.",
    pays: "scroll",
  },
  {
    id: "thread", giver: "witch", who: "WITCH", short: "THE SILVER THREAD", goal: "TAKE THE THREAD FROM THE BULL", item: "THREAD",
    at: GULCH_DOORSTEP, within: placeIn("maze", 388, 500), home: HOVEL_DOORSTEP, hearth: placeIn("hovel", 104, 150),
    ask: [
      "I AM MAKING SOMETHING, AND I NEED THREAD THAT DOES NOT BREAK. A GIRL LEFT SOME IN A LABYRINTH, LONG AGO. THE BULL SITS ON IT.",
      "GO DOWN BESIDE THE BRIDGE IN THE GULCH AND FOLLOW THE WATER WEST. YOU WILL HAVE TO MAKE YOUR OWN MAP. EVERYBODY DOES.",
    ],
    waiting: "UNDER THE BRIDGE IN THE GULCH, AND WEST. WHEN HE PUTS HIS HEAD DOWN, STEP ASIDE AND LET HIM HAVE THE WALL.",
    thanks: "THIS IS IT. NOT ONE KNOT IN IT. HERE IS A SCROLL FOR IT. NOW THERE IS ONLY THE OTHER THING.",
    pays: "scroll",
  },
  {
    id: "star", giver: "witch", who: "WITCH", short: "THE FALLEN STAR", goal: "FIND THE STAR ACROSS THE CHASM", item: "FALLEN STAR",
    at: GULCH_DOORSTEP, within: placeIn("chasm", 604, 948), home: HOVEL_DOORSTEP, hearth: placeIn("hovel", 104, 150),
    gives: "SHOES OF STARLIGHT   YOU GO FASTER",
    ask: [
      "A STAR CAME DOWN BEHIND THE TROLLS' HALL, WHERE THERE IS NO GROUND FOR IT TO LAND ON. IT IS SITTING ON A ROCK OUT THERE, SULKING.",
      "THERE ARE THREE CRYSTALS ASLEEP ON THE ROCKS. WAKE THEM. THEY REMEMBER WHERE THE BRIDGES WERE.",
    ],
    waiting: "THROUGH THE TROLLS' HALL AND OUT AT THE BACK. WAKE THE CRYSTALS, ONE AND THEN THE NEXT.",
    thanks: "COME HERE, YOU SULKY THING. THERE. THREAD AND STARLIGHT. THEY ARE SHOES, YOU GOOSE. PUT THEM ON.",
  },
  // The nomad asks three times too, and each is further into the sand.
  {
    id: "devils", giver: "nomad", who: "NOMAD", short: "THE GREAT BONES", goal: "DRIVE THE DEVILS OUT OF THE BONES", lair: "bones", at: BONES_POS,
    ask: [
      "SIT. DRINK. THE SAND DOES NOT COME IN HERE, AND NEITHER DO THEY. OUT THERE THEY SWIM UNDER IT, AND ALL YOU SEE IS THE HORNS.",
      "WE USED TO CAMP IN THE GREAT BONES, WEST OF HERE. NOW THEY DO. IF ONE GETS HOLD OF YOU, PULL. PULL AGAIN AND AGAIN, OR YOU GO UNDER.",
    ],
    waiting: "WEST, INSIDE THE BONES. WATCH THE SAND FOR HORNS. AND WATCH THE SKY. WHERE THERE IS A RING ON THE GROUND, DO NOT BE IN IT.",
    thanks: "I HEARD THEM GO. THEY MAKE A NOISE LIKE A KETTLE. DRINK. A FRIEND OF THIS FIRE DOES NOT LEAVE IT THIRSTY.",
    pays: "life",
  },
  {
    id: "mask", giver: "nomad", who: "NOMAD", short: "THE SUN MASK", goal: "FIND THE SUN MASK AT THE BURIED TEMPLE", item: "SUN MASK",
    at: { x: TEMPLE_POS.x, y: TEMPLE_POS.y + 16 },
    ask: [
      "THE FIRE DID NOT ALWAYS FALL. THERE WAS A TEMPLE TO THE SUN, SOUTH AND EAST OF HERE, AND A GOLD FACE THAT LOOKED UP AT THE SKY AND KEPT IT WHERE IT WAS.",
      "SOMEBODY KNOCKED IT DOWN. IT WILL BE LYING AT THE FOOT OF THE STEPS. BRING IT TO ME.",
    ],
    waiting: "BETWEEN THE PILLARS, AT THE FOOT OF THE STEPS. SOUTH AND EAST. MIND THE SAND BETWEEN THEM.",
    thanks: "LOOK AT IT. IT LOOKS BACK. NOW THEN. THERE IS ONE THING LEFT, AND IT IS THE THING THAT KNOCKED IT DOWN. THIS GOLD IS FOR THE FINDING.",
    pays: "gold",
  },
  {
    id: "mouth", giver: "nomad", who: "NOMAD", short: "THE DEVIL'S MOUTH", goal: "KILL THE ONE UNDER THE SAND", lair: "mouth", at: MOUTH_POS, pays: "gold", gives: "A CLOAK OF SHADE   FROM FIRE AND HEAT",
    ask: [
      "DUE SOUTH THE SAND HAS TEETH. THE FIRE NEVER STOPS THERE, AND THE BIGGEST OF THEM SITS IN THE MIDDLE OF IT WITH ITS MOUTH OPEN.",
      "IT IS SLOW COMING UP. WHEN THE SAND BOILS, BE SOMEWHERE ELSE.",
    ],
    waiting: "SOUTH, WHERE THE SAND HAS TEETH. GO IN FROM THIS SIDE. DO NOT STAND STILL.",
    thanks: "DOWN? DOWN AND NOT COMING UP? THEN TAKE THIS. MY MOTHER WOVE IT OUT OF SHADE, AND THERE IS NOT MUCH OF THAT HERE. FIRE WILL HARDLY KNOW YOU.",
  },
  // The wyrm asks twice, the second time for something that matters to it.
  {
    id: "gaoler", giver: "wyrm", who: "WYRM", short: "KILL THE GAOLER", goal: "KILL THE GAOLER UNDER THE KEEP", lair: "gaoler", at: KEEP_DOORSTEP, within: placeIn("keep", 368, 770),
    ask: [
      "NOW, A FAVOUR. THERE IS A DUNGEON UNDER THE KEEP, AND THE GAOLER IN IT ONCE KEPT ME ON A CHAIN. HE IS STILL THERE. I STILL MIND.",
      "GET PAST THE TWO AT THE GATE. THE IRON KEY IS IN THE HALL, AND THE DOOR IT FITS IS ON THE WEST SIDE. THEN GO DOWN, AND KEEP GOING DOWN.",
    ],
    waiting: "THE KEEP, THEN DOWN. PAST THE CELLS AND PAST THE WELL. YOU WILL KNOW HIM. HE IS THE WIDE ONE.",
    thanks: "I FELT THAT FROM HERE. GOOD. THERE IS A SCROLL UNDER MY LEFT FOOT. IT CAME WITH SOMEBODY. HAVE IT.",
    pays: "scroll",
  },
  {
    id: "egg", giver: "wyrm", who: "WYRM", short: "THE WYRM'S EGG", goal: "FIND THE EGG UP THE BLACK TOWER", item: "EGG", at: TOWER_DOORSTEP, within: placeIn("summit", 200, 300), gives: "A WYRM'S SCALE   BLOWS HURT LESS",
    ask: [
      "THEN I WILL TELL YOU WHAT I REALLY WANT. I HAD AN EGG. IT IS AT THE TOP OF THE BLACK TOWER, IN THE DEAD WOOD, NORTH OF THE HERMIT.",
      "I AM TOO BIG FOR THE STAIR, AND SOMETHING MADE OF STONE SITS WITH IT. BRING IT HOME TO ME.",
    ],
    waiting: "THE BLACK TOWER, NORTH OF THE HERMIT. ALL THE WAY UP. DO NOT LOOK DOWN THE MIDDLE.",
    thanks: "IT IS WARM. IT KNOCKED BACK. THREE HUNDRED YEARS, LITTLE LIGHT. TAKE THIS SCALE. IT HAS TURNED WORSE THAN ANYTHING OUT HERE.",
  },
  {
    id: "coal", giver: "sky-lord", who: "SKY LORD", short: "THE FIRST COAL", goal: "TAKE THE COAL FROM THE PALE QUEEN", item: "FIRST COAL", at: KEEP_DOORSTEP, within: placeIn("under", 360, 774),
    home: TOWER_DOORSTEP, hearth: placeIn("heavens", 400, 850), after: "crown",
    gives: "THE LIGHT WILL CATCH YOU IF YOU FALL",
    ask: [
      "I LIT THE SUN FROM ONE COAL, AND IT WAS STOLEN. THE PALE QUEEN HAS IT, AT THE BOTTOM OF EVERYTHING. EVERY YEAR THE SUN IS A LITTLE LOWER.",
      "THERE IS A WAY DOWN TO HER PAST THE GAOLER, UNDER THE KEEP. BRING THE COAL BACK UP TO ME.",
    ],
    waiting: "UNDER THE KEEP, PAST THE GAOLER, OVER THE BURNING RIVER. SHE WILL NOT GIVE IT UP FOR ASKING.",
    thanks: "THERE. DO YOU FEEL IT? THAT IS TOMORROW. YOU CARRIED THE SUN UP OUT OF THE GROUND, AND I WILL NOT LET YOU FALL FOR NOTHING.",
  },
];

export type Standing = "asked" | "ready" | "paid";

/** What she has been asked to do, and how far each of it has got. */
export class Errands {
  private readonly at = new Map<string, Standing>();

  /** Whether one is worth his being asked yet. */
  private readonly fits: (e: Errand) => boolean;

  constructor(fits: (e: Errand) => boolean = () => true) {
    this.fits = fits;
  }

  /** What `giver` would ask of him next, whether or not he is up to it. */
  private after(giver: string): Errand | undefined {
    return ERRANDS.find((q) => q.giver === giver && !this.done(q.id));
  }

  /** What `giver` has to ask of him that he has not heard, if he is up to it. */
  asks(giver: string): Errand | null {
    const e = this.after(giver);
    return e && !this.heard(e.id) && this.fits(e) ? e : null;
  }

  /** Whether `giver` has something to pay him for, that he was asked to do. */
  owes(giver: string): boolean {
    return ERRANDS.some((e) => e.giver === giver && this.at.get(e.id) === "ready");
  }

  /** And what there will be, once he is. */
  keeps(giver: string): Errand | null {
    const e = this.after(giver);
    return e && !this.heard(e.id) && !this.fits(e) ? e : null;
  }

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
    // One at a time, in the order they are asked, and none that is too much for him.
    const e = this.after(giver);
    if (!e || (!this.heard(e.id) && !this.fits(e))) return null;
    if (met(e, cleared, carried)) {
      const known = this.at.has(e.id);
      this.at.set(e.id, "paid");
      const next = this.after(giver);
      const more = next && (this.heard(next.id) || this.fits(next)) ? next : undefined;
      if (more && !this.at.has(more.id)) this.at.set(more.id, met(more, cleared, carried) ? "ready" : "asked");
      return { id: more?.id ?? e.id, lines: [e.thanks, ...(more?.ask ?? [])], first: !known, settles: e };
    }
    const first = !this.at.has(e.id);
    this.at.set(e.id, "asked");
    return { id: e.id, lines: first ? e.ask : [e.waiting], first, settles: null };
  }

  /** Whether it has been asked of her at all. */
  heard(id: string): boolean {
    return this.at.has(id);
  }

  standing(): [string, Standing][] {
    return [...this.at];
  }

  resume(was: readonly (readonly [string, Standing])[]): void {
    this.at.clear();
    for (const [id, how] of was) if (ERRANDS.some((e) => e.id === id)) this.at.set(id, how);
  }

  /** Whether it has been done, and thanked for. */
  done(id: string): boolean {
    return this.at.get(id) === "paid";
  }

  paid(): number {
    return [...this.at.values()].filter((s) => s === "paid").length;
  }
}

export function met(e: Errand, cleared: ReadonlySet<string>, carried: readonly string[]): boolean {
  return e.lair !== undefined ? cleared.has(e.lair) : carried.includes(e.item!);
}

// ---------------------------------------------------------------- the things

const THINGS: Readonly<Record<string, { sprite: Sprite; says: string }>> = {
  LANTERN: { sprite: ITEM_LANTERN, says: "A BRASS LANTERN, STILL WARM. SOMEBODY IN THE VILLAGE WILL WANT THIS." },
  BELL: { sprite: ITEM_BELL, says: "A HAND BELL. IT IS THE REEDCUTTER'S." },
  "SUN MASK": { sprite: ITEM_MASK, says: "A FACE OF BEATEN GOLD, AND IT IS WARM. THE NOMAD WILL WANT THIS." },
  HORN: { sprite: ITEM_HORN, says: "A WATCHMAN'S HORN. THE LOOKOUT WILL WANT IT BACK." },
};

/** By the cliff, for anybody who comes across it and wonders. */
export const CLIFF_STONE: Actor = {
  id: "cliff-stone", ...CLIFF_STONE_POS, sprite: MENHIR, height: 40, reach: 40, scenery: true, label: "READ THE STONE",
  interaction: {
    kind: "talk", name: "CUT IN THE STONE",
    lines: [
      "THE LAMPLIGHTER GOES UP AT DUSK, TO SET A LIGHT FOR SOMEBODY WHO DID NOT COME HOME.",
      "HE GOES IN ON THE SOUTH SIDE, WHERE THE IVY IS THICKEST. HE HAS BEEN DEAD A HUNDRED YEARS. HE STILL GOES UP.",
    ],
  },
};

/** The things people have lost, lying where they lost them. */
export function lostThings(): Actor[] {
  return ERRANDS.filter((e) => e.item && THINGS[e.item]).map((e) => ({
    id: `lost-${e.id}`, x: e.at.x, y: e.at.y, sprite: THINGS[e.item!].sprite, height: 13, elevate: 4, glow: true, reach: 30,
    label: `TAKE THE ${e.item}`,
    interaction: { kind: "pickup", item: e.item!, onTake: THINGS[e.item!].says },
  }));
}
