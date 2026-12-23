// The peaceful half of who is out on the moor; the other half is in combat.ts.
// Everything here roams a fixed orbit around its home ground - deterministic,
// so the world is the same every session - and carries something to say.

import {
  ELF_ARCHER,
  NPC_HERMIT,
  NPC_SHADE,
  WATER_SPIRIT,
  WATER_SPIRIT_FRAMES,
} from "@/lib/rpg/bestiary";
import { SPIRIT_WISP } from "@/lib/rpg/flora";
import type { Actor } from "@/lib/rpg/interact";
import {
  REFERENCE_DRAGON,
} from "@/lib/rpg/reference-art.generated";
import { LASTPOST_POS, LOOKOUT_POS, REEDCUTTER_POS } from "@/lib/rpg/lands";
import { GROVE_POS, HENGE_POS, HERMITAGE_POS } from "@/lib/rpg/world";
import {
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
export const DRAGON_HOME = { x: -340, y: 280 };
/** The elves keep to a grove east of the line. */
const GROVE = { x: 380, y: 150 };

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
    height: 72,
    reach: 96,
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
    { id: "wisp-5", x: 620, y: 260, p: 0.9 },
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
