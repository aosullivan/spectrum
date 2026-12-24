// The peaceful half of who is out on the moor; the other half is in combat.ts.
// Everything here roams a fixed orbit around its home ground - deterministic,
// so the world is the same every session - and carries something to say.

import {
  ELF_ARCHER,
  NPC_HERMIT,
  NPC_NOMAD,
  NPC_SHADE,
  NPC_TINKER,
  RAVEN,
  WATER_SPIRIT,
  WATER_SPIRIT_FRAMES,
} from "@/lib/rpg/bestiary";
import { LADDER } from "@/lib/rpg/boughs";
import { SPIRIT_WISP } from "@/lib/rpg/flora";
import type { Actor } from "@/lib/rpg/interact";
import {
  REFERENCE_DRAGON,
} from "@/lib/rpg/reference-art.generated";
import { LASTPOST_POS, LOOKOUT_POS, OASIS_POS, REEDCUTTER_POS } from "@/lib/rpg/lands";
import { GROVE_POS, HENGE_POS, HERMITAGE_POS } from "@/lib/rpg/world";
import { TINKER_POS, TOWN } from "@/lib/rpg/town";
import { TOWER_POS } from "@/lib/rpg/thresholds";
import { WYRM } from "@/lib/rpg/wyrm";
import {
  TOWN_BAKER,
  TOWN_CHILD,
  TOWN_REEVE,
  TOWN_WATCH,
  VILLAGE_INNKEEPER,
  VILLAGE_POS,
  VILLAGE_WANDERER,
} from "@/lib/rpg/village";

export interface Denizen extends Actor {
  /** Home ground; the creature orbits this point. */
  originX: number;
  originY: number;
  /** Standing where it is, with something better to do; and how long it has. */
  held?: boolean;
  late?: number;
  /** Orbit radii and rate - two axes so the path is an ellipse, not a circle. */
  roamX: number;
  roamY: number;
  rate: number;
  phase: number;
}

function denizen(d: Omit<Denizen, "x" | "y">): Denizen {
  return { ...d, x: d.originX, y: d.originY };
}

/**
 * The dragon crosses the western moor in sight of the starting leyline, and
 * south of the stone circle so its orbit never carries it into the stones.
 */
export const DRAGON_HOME = { x: -520, y: 420 };
/** The elves keep to a grove east of the line. */
const GROVE = { x: 540, y: 230 };

const DENIZENS: readonly Denizen[] = [
  denizen({
    id: "wyrm",
    originX: DRAGON_HOME.x,
    originY: DRAGON_HOME.y,
    roamX: 150,
    roamY: 90,
    rate: 0.11,
    phase: 0,
    sprite: REFERENCE_DRAGON,
    height: WYRM.height,
    reach: WYRM.girth + 34,
    label: "GREET THE WYRM",
    interaction: {
      kind: "talk",
      name: "THE WYRM",
      lines: [
        "HELLO, LITTLE LIGHT. YOU ARE THE FIRST THING TO WALK UP TO ME IN THREE HUNDRED YEARS.",
        "MOST RUN. IT IS A WASTE - I HAVE NOT EATEN ANYONE SINCE THE OLD KING, AND HE DISAGREED WITH ME.",
        "THE LEY RAN THROUGH THREE STONES ONCE. ONE WEST IN THE MIRE, ONE NORTH IN THE SNOW, ONE EAST WHERE IT ALL BURNT. THEY ARE DARK NOW.",
        "WAKE THEM AND IT WILL REMEMBER YOU. FOLLOW THE MARKED STONES OUT FROM THE CROSSING. MIND THE THINGS THAT CRAWL.",
      ],
    },
  }),

  // The kind folk of the greenwood.
  denizen({
    id: "elf-warden",
    originX: GROVE.x,
    originY: GROVE.y,
    roamX: 26,
    roamY: 18,
    rate: 0.22,
    phase: 0.6,
    sprite: ELF_ARCHER,
    height: 24,
    reach: 40,
    label: "SPEAK TO THE WARDEN",
    interaction: {
      kind: "talk",
      name: "GREENWOOD WARDEN",
      lines: [
        "PEACE, SPIRIT. WE KNOW WHAT YOU ARE - THE LEY CARRIES YOU AND WE FEEL IT MOVE.",
        "GOBLINS CAME DOWN OFF THE MOOR AT THE LAST DARK MOON. WE PUT ARROWS IN THREE. MORE CAME.",
        "IF YOU GO TO THE KEEP, GO ARMED WITH SOMETHING BETTER THAN COURAGE.",
      ],
    },
  }),
  denizen({
    id: "elf-scout",
    originX: GROVE.x + 62,
    originY: GROVE.y + 34,
    roamX: 34,
    roamY: 22,
    rate: 0.19,
    phase: 2.1,
    sprite: ELF_ARCHER,
    height: 23,
    reach: 38,
    label: "SPEAK TO THE SCOUT",
    interaction: {
      kind: "talk",
      name: "GREENWOOD SCOUT",
      lines: [
        "STAND STILL A MOMENT. THERE - DID YOU HEAR IT? SPIDERS. THEY HUNT THE HOLLOWS AT NIGHT.",
        "THE WYRM TO THE WEST WILL NOT HARM YOU. IT IS LONELY, AND IT TALKS. THAT IS ALL IT DOES NOW.",
      ],
    },
  }),

  // One of the people of the treehouses, who is let down to keep the ladder.
  denizen({
    id: "ladder-keeper",
    originX: LADDER.x - 34,
    originY: LADDER.footY - 6,
    roamX: 7,
    roamY: 5,
    rate: 0.17,
    phase: 0.9,
    sprite: ELF_ARCHER,
    height: 26,
    reach: 30,
    label: "SPEAK TO THE KEEPER",
    interaction: {
      kind: "talk",
      name: "THE LADDER KEEPER",
      lines: [
        "WELCOME TO THE ENCHANTED FOREST. THE LADDER IS THERE. IT GOES UP, AND THEN IF YOU ARE CAREFUL IT GOES DOWN.",
        "WE LIVE UP TOP. EVERY HOUSE HAS A BRIDGE TO THE NEXT, AND EVERY DOOR IS OPEN. NOTHING THAT BITES CAN CLIMB.",
      ],
    },
  }),

  // A hermit keeping his own company in the ancient woods, pottering in the
  // yard between his door, his hearth and his herb bed.
  denizen({
    id: "hermit",
    originX: HERMITAGE_POS.x + 26,
    originY: HERMITAGE_POS.y - 46,
    roamX: 22,
    roamY: 14,
    rate: 0.15,
    phase: 1.4,
    sprite: NPC_HERMIT,
    height: 27,
    reach: 42,
    label: "SPEAK TO THE HERMIT",
    interaction: {
      kind: "talk",
      name: "THE HERMIT",
      lines: [
        "EH? OH. YOU ARE ONE OF THE LEY-WALKERS. WE USED TO GET A LOT OF YOU.",
        "THE STONES EAST OF HERE WERE RAISED TO HOLD SOMETHING DOWN, NOT TO MARK A GRAVE. MIND THAT.",
        "IF YOU MEET THE WYRM, BE POLITE. IT IS OLDER THAN THE STONES AND IT HAS MANNERS.",
        "THE BLACK TOWER IS NORTH OF ME. ON A STILL NIGHT THERE IS A VOICE OVER THE TOP OF IT, ASKING FOR SOMETHING BACK.",
      ],
    },
  }),

  denizen({
    id: "village-innkeeper",
    originX: VILLAGE_POS.x + 42,
    originY: VILLAGE_POS.y + 5,
    roamX: 18,
    roamY: 13,
    rate: 0.17,
    phase: 0.4,
    sprite: VILLAGE_INNKEEPER,
    height: 25,
    reach: 42,
    label: "SPEAK TO THE INNKEEPER",
    interaction: {
      kind: "talk",
      name: "THE INNKEEPER",
      lines: [
        "THE LANTERN IS LIT, BUT THE COMMON ROOM IS QUIET. FOLK HAVE HEARD THINGS MOVING BY THE KEEP.",
        "GO IN AND WARM YOURSELF - THE DOOR WILL OPEN TO YOU. THERE IS ALE, AND THE FIRE IS BANKED HIGH.",
      ],
    },
  }),
  denizen({
    id: "village-wanderer",
    originX: VILLAGE_POS.x - 52,
    originY: VILLAGE_POS.y - 73,
    roamX: 33,
    roamY: 24,
    rate: 0.14,
    phase: 2.2,
    sprite: VILLAGE_WANDERER,
    height: 24,
    reach: 40,
    label: "SPEAK TO THE VILLAGER",
    interaction: {
      kind: "talk",
      name: "A VILLAGER",
      lines: [
        "THE EAST COTTAGE IS MINE. THE OTHER BELONGS TO MY SISTER, THOUGH SHE HAS GONE TO THE GROVE.",
        "THE RED WYRM WILL TALK YOUR EAR OFF, BUT IT HAS NEVER HARMED THIS VILLAGE. THE MOOR-THINGS ARE WORSE.",
      ],
    },
  }),

  // The town: a man on the gate, and whoever is out in the square.
  denizen({
    id: "watch", originX: TOWN.x0 - 26, originY: 88, roamX: 0, roamY: 0, rate: 0.1, phase: 0,
    sprite: TOWN_WATCH, height: 27, reach: 42, label: "SPEAK TO THE WATCHMAN",
    interaction: {
      kind: "talk", name: "THE WATCHMAN",
      lines: [
        "HALT. OH. YOU ARE ONLY A LIGHT. GO IN, GO IN.",
        "THIS GATE IS SHUT TO GOBLINS, TINKERS AND THE DRAGON. THE DRAGON ASKED VERY NICELY.",
        "THE TINKER ONLY WENT AND SET UP NEXT TO IT. SHE TAKES GOLD. DO NOT LET HER SEE THAT YOU HAVE ANY.",
        "SEE THAT, OUT WEST OVER THE TREES? THE BLACK TOWER. IF YOU MUST GO, GO BY DAY. IT DOES NOT HELP, BUT YOU WILL SEE IT COMING.",
      ],
    },
  }),
  // And whoever he will not let in.
  denizen({
    id: "tinker", originX: TINKER_POS.x, originY: TINKER_POS.y, roamX: 5, roamY: 0, rate: 0.2, phase: 0.6,
    sprite: NPC_TINKER, height: 27, reach: 46, label: "SEE WHAT THE TINKER HAS",
    interaction: {
      kind: "shop", name: "THE TINKER",
      lines: [
        "TINKER, HE CALLS ME. TINKERS MEND POTS. I AM A HEDGE WITCH, AND THESE ARE NOT POTS. DO NOT TOUCH THAT ONE.",
        "IT IS ALL REAL AND NONE OF IT IS CHEAP. THE BIG ONES OUT THERE CARRY GOLD, AND FOLK PAY YOU FOR FAVOURS. BRING IT TO ME.",
      ],
    },
  }),
  denizen({
    id: "reeve", originX: 1218, originY: 126, roamX: 12, roamY: 9, rate: 0.16, phase: 0.8,
    sprite: TOWN_REEVE, height: 27, reach: 44, label: "SPEAK TO THE REEVE",
    interaction: {
      kind: "talk", name: "THE REEVE",
      lines: ["WELCOME TO THE TOWN. IT IS THE ONLY ONE WE HAVE. WIPE YOUR FEET, IF THAT IS WHAT THOSE ARE."],
    },
  }),
  denizen({
    id: "baker", originX: 1100, originY: 168, roamX: 9, roamY: 0, rate: 0.3, phase: 2,
    sprite: TOWN_BAKER, height: 25, reach: 46, label: "SPEAK TO THE BAKER",
    interaction: {
      kind: "talk", name: "THE BAKER",
      lines: ["BREAD? NO, I DO NOT SUPPOSE YOU DO. IT IS NICE TO BE ASKED, THOUGH."],
    },
  }),
  denizen({
    id: "smith", originX: 1236, originY: 75, roamX: 8, roamY: 0, rate: 0.24, phase: 1,
    sprite: VILLAGE_INNKEEPER, height: 26, reach: 46, label: "SPEAK TO THE SMITH",
    interaction: {
      kind: "talk", name: "THE SMITH",
      lines: [
        "SWORDS? NO. NAILS. NOBODY WHO BUYS A SWORD EVER COMES BACK FOR A SECOND ONE.",
        "MY GRANDFATHER MADE THE IRON DOOR UNDER THE KEEP. HE MADE ONE KEY. IT IS STILL IN THERE SOMEWHERE.",
      ],
    },
  }),
  denizen({
    id: "child", originX: 1268, originY: 118, roamX: 22, roamY: 26, rate: 0.9, phase: 0,
    sprite: TOWN_CHILD, height: 17, reach: 38, label: "SPEAK TO THE CHILD",
    interaction: {
      kind: "talk", name: "A CHILD",
      lines: [
        "ARE YOU A GHOST? MY SISTER SAYS YOU ARE A GHOST.",
        "THERE IS A LIGHT ON TOP OF THE BLACK TOWER. IT BLINKED AT ME. THERE ARE STAIRS ON IT THAT GO UP AND DO NOT STOP.",
      ],
    },
  }),

  // Three who live, or did, just inside the lands beyond, each by a waystone.
  denizen({
    id: "reedcutter",
    originX: REEDCUTTER_POS.x,
    originY: REEDCUTTER_POS.y,
    roamX: 16,
    roamY: 11,
    rate: 0.16,
    phase: 0.9,
    sprite: VILLAGE_WANDERER,
    height: 24,
    reach: 42,
    label: "SPEAK TO THE REEDCUTTER",
    interaction: {
      kind: "talk",
      name: "THE REEDCUTTER",
      lines: [
        "MIND YOUR FEET. NOT THAT YOU HAVE ANY. THE WATER WILL BEAR YOU, I EXPECT.",
        "THE OLD RING IS WEST OF HERE, STANDING IN THE LAKE. SOMETHING WITH TOO MANY LEGS SITS IN THE MIDDLE OF IT.",
      ],
    },
  }),
  denizen({
    id: "lookout",
    originX: LOOKOUT_POS.x + 24,
    originY: LOOKOUT_POS.y,
    roamX: 14,
    roamY: 12,
    rate: 0.18,
    phase: 1.7,
    sprite: ELF_ARCHER,
    height: 24,
    reach: 42,
    label: "SPEAK TO THE LOOKOUT",
    interaction: {
      kind: "talk",
      name: "THE LOOKOUT",
      lines: [
        "NOBODY COMES UP HERE FOR THE VIEW, SO YOU WILL BE WANTING THE CAIRN. NORTH, BETWEEN THE TALL STONES.",
        "THERE IS A GIANT ON IT. HE IS SLOW, AND HE ONLY HAS TO HIT YOU ONCE OR TWICE.",
      ],
    },
  }),
  denizen({
    id: "soldier",
    originX: LASTPOST_POS.x,
    originY: LASTPOST_POS.y,
    roamX: 9,
    roamY: 7,
    rate: 0.12,
    phase: 0.3,
    sprite: NPC_SHADE,
    height: 27,
    reach: 42,
    label: "SPEAK TO THE SOLDIER",
    interaction: {
      kind: "talk",
      name: "THE LAST SOLDIER",
      lines: [
        "HALT. NO, GO ON. IT HAS BEEN A LONG TIME SINCE THERE WAS ANYTHING TO GUARD.",
        "OUR KING IS IN THE FORT YET, EAST OF HERE. HE BURNT WITH IT AND HE DID NOT STOP. HE CARRIES A SHIELD.",
      ],
    },
  }),

  denizen({
    id: "nomad",
    originX: OASIS_POS.x - 24,
    originY: OASIS_POS.y + 10,
    roamX: 7,
    roamY: 5,
    rate: 0.14,
    phase: 2.2,
    sprite: NPC_NOMAD,
    height: 27,
    reach: 46,
    label: "SPEAK TO THE NOMAD",
    interaction: {
      kind: "talk",
      name: "THE NOMAD",
      lines: [
        "COME IN OUT OF IT, BLUE ONE. THERE IS WATER HERE, AND THERE IS SHADE, AND THERE IS NOT MUCH OF EITHER ANYWHERE ELSE.",
      ],
    },
  }),

  // The lady of the sacred pool. She rises where the water is stillest,
  // drifting slowly on it, her cascade animated and her light doubled in
  // the black water below her.
  denizen({
    id: "pool-lady",
    originX: GROVE_POS.x,
    originY: GROVE_POS.y,
    roamX: 0,
    roamY: 4,
    rate: 0.5,
    phase: 0,
    sprite: WATER_SPIRIT,
    frames: WATER_SPIRIT_FRAMES,
    fps: 4,
    mirror: true,
    height: 56,
    elevate: 2,
    reach: 104,
    label: "RECEIVE THE BLESSING",
    interaction: {
      kind: "bless",
      name: "THE LADY OF THE POOL",
      lines: [
        "COME TO THE WATER, LITTLE LIGHT. I HAVE STOOD HERE SINCE BEFORE THE STONES WERE RAISED.",
        "BE MENDED. WHAT THE MOOR TOOK FROM YOU, THE POOL GIVES BACK.",
        "GO WELL. THE HENGE IS EAST OF HERE, AND WHAT SLEEPS UNDER IT IS NOT MINE TO WAKE.",
      ],
    },
  }),

  // Wisps drifting among the henge stones and the greenwood — and two that
  // keep to the grove, circling low over the pool, their light doubled in
  // the water. Their orbits stay inside the pool's radius so the mirror
  // image never lands on grass.
  ...([
    { id: "wisp-1", x: HENGE_POS.x - 60, y: HENGE_POS.y + 40, p: 0.0 },
    { id: "wisp-2", x: HENGE_POS.x + 80, y: HENGE_POS.y - 30, p: 1.7 },
    { id: "wisp-3", x: HENGE_POS.x + 10, y: HENGE_POS.y + 120, p: 3.0 },
    { id: "wisp-5", x: 700, y: 420, p: 0.9 },
  ] as const).map((w) =>
    denizen({
      id: w.id,
      originX: w.x,
      originY: w.y,
      roamX: 58,
      roamY: 40,
      rate: 0.24,
      phase: w.p,
      sprite: SPIRIT_WISP,
      height: 20,
      elevate: 16,
      reach: 0,
      label: "",
    }),
  ),
  // What goes round and round the black tower, and has done for a long time.
  ...[0, 1, 2, 3, 4, 5, 6].map((i) =>
    denizen({
      id: `kite-${i}`, originX: TOWER_POS.x, originY: TOWER_POS.y, roamX: 130 + (i % 3) * 34, roamY: 120 + (i % 2) * 50,
      rate: 0.34 + (i % 3) * 0.05, phase: i * 0.93, sprite: RAVEN, height: 15, elevate: 190 + ((i * 53) % 190), reach: 0, label: "",
    }),
  ),
  ...([
    { id: "wisp-pool-1", rx: 38, ry: 26, e: 22, p: 2.3, rate: 0.19 },
    { id: "wisp-pool-2", rx: 27, ry: 36, e: 13, p: 5.1, rate: 0.26 },
  ] as const).map((w) =>
    denizen({
      id: w.id,
      originX: GROVE_POS.x,
      originY: GROVE_POS.y,
      roamX: w.rx,
      roamY: w.ry,
      rate: w.rate,
      phase: w.p,
      sprite: SPIRIT_WISP,
      mirror: true,
      height: 13,
      elevate: w.e,
      reach: 0,
      label: "",
    }),
  ),
];

/**
 * The moor's population, built fresh for one Game. `roam` writes positions
 * into the denizen objects, so handing every Game the same module-level
 * array would let one session's clock leak into the next one's opening
 * frame — new games in the same process (remounts, the dev look-shot
 * route) rendered denizens wherever the last game left them. Sprites and
 * interactions are shared by reference; they are never written to.
 */
export function makeDenizens(): Denizen[] {
  return DENIZENS.map((d) => ({ ...d }));
}

/** Walk every denizen along its orbit, by the clock, less any time it was held. */
export function roam(denizens: readonly Denizen[], t: number, dt: number): void {
  for (const d of denizens) {
    if (d.held) {
      d.late = (d.late ?? 0) + dt;
      continue;
    }
    const own = (t - (d.late ?? 0)) * d.rate;
    d.x = d.originX + Math.sin(own + d.phase) * d.roamX;
    d.y = d.originY + Math.cos(own * 0.8 + d.phase) * d.roamY;
  }
}
