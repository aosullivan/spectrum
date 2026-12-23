// What the things on the moor sound like, each after its own kind.
//
// A creature is written once, as a short score of what makes the noise: a
// throat, bones knocking, breath through teeth, a weight coming down. Both
// machines play from it. The sixteen-bit one works each part out as a sound
// with a mouth round it; the chip gets by on a square wave and a hiss.
//
// What goes on two legs has words as well, on the sixteen-bit machine only: a
// few lines for each mood, said by speech.ts in a voice of its own.

import type { Kind } from "@/lib/rpg/combat";
import { dice, finish } from "@/lib/rpg/sampled";
import type { Program } from "@/lib/rpg/sound";
import { speak } from "@/lib/rpg/speech";

/** Seeing her, going for her, being hurt by her, and dying of it. */
export type Mood = "call" | "rage" | "hurt" | "die";
/** With no number, the noise it makes; numbered, one of the things it says. */
export type Cry = `${Kind}-${Mood}` | `${Kind}-${Mood}-${number}`;

interface Part {
  say: "throat" | "scream" | "bones" | "hiss" | "thud";
  at?: number;
  len: number;
  /** Pitch, through as many turns as it takes, evenly along its length. */
  hz: readonly number[];
  vol?: number;
  attack?: number;
  release?: number;
  /** The two notes a mouth gives a voice, and where it moves them to. */
  mouth?: readonly (readonly [number, number])[];
  /** 0 a clean note, 1 a growl. */
  rough?: number;
  /** How much of it is only air. */
  breath?: number;
  /** Broken up this many times a second: a cackle, a chitter. */
  beat?: number;
  /** For bones: how many knocks, and how they bunch. Under 1 they quicken. */
  knocks?: number;
  bunch?: number;
}
interface Score {
  /** How loud it is on the chip. The other machine goes by LOUD. */
  gain: number;
  parts: readonly Part[];
}

const AH = [820, 1500] as const;
const EH = [680, 2000] as const;
const EE = [380, 2700] as const;
const OO = [340, 820] as const;
const UH = [560, 1020] as const;
const RR = [430, 1150] as const;

const SCORES: Record<Kind, Record<Mood, Score>> = {
  // Small, quick and pleased with itself.
  goblin: {
    call: {
      gain: 0.3,
      parts: [{ say: "throat", len: 0.62, hz: [430, 520, 400, 330], mouth: [EH, AH, EH], rough: 0.35, breath: 0.12, beat: 8.5, release: 0.05 }],
    },
    rage: {
      gain: 0.22,
      parts: [{ say: "throat", len: 0.34, hz: [340, 610, 700], mouth: [EH, EE], rough: 0.45, breath: 0.15, attack: 0.02, release: 0.08 }],
    },
    hurt: {
      gain: 0.24,
      parts: [{ say: "throat", len: 0.13, hz: [620, 760, 480], mouth: [AH, EE], rough: 0.25, breath: 0.2, attack: 0.006, release: 0.06 }],
    },
    die: {
      gain: 0.32,
      parts: [
        { say: "throat", len: 0.5, hz: [720, 560, 330, 210], mouth: [EE, AH, UH], rough: 0.5, breath: 0.2, release: 0.14 },
        { say: "thud", at: 0.46, len: 0.2, hz: [120, 48], vol: 0.8 },
      ],
    },
  },
  // Most of it is chest.
  orc: {
    call: {
      gain: 0.36,
      parts: [
        { say: "throat", len: 0.85, hz: [84, 128, 118, 78], mouth: [RR, AH, UH], rough: 0.9, breath: 0.22, attack: 0.07, release: 0.2 },
        { say: "hiss", len: 0.7, hz: [500, 900, 420], vol: 0.25, attack: 0.1, release: 0.2 },
      ],
    },
    rage: {
      gain: 0.27,
      parts: [{ say: "throat", len: 0.6, hz: [72, 92, 140], mouth: [UH, RR, AH], rough: 0.85, breath: 0.2, attack: 0.08, release: 0.12 }],
    },
    hurt: {
      gain: 0.27,
      parts: [{ say: "throat", len: 0.17, hz: [128, 86], mouth: [UH, UH], rough: 0.7, breath: 0.35, attack: 0.008, release: 0.09 }],
    },
    die: {
      gain: 0.38,
      parts: [
        { say: "throat", len: 0.95, hz: [132, 112, 74, 52], mouth: [AH, UH, OO], rough: 0.8, breath: 0.3, attack: 0.03, release: 0.25 },
        { say: "thud", at: 0.8, len: 0.36, hz: [82, 30] },
      ],
    },
  },
  // Nothing left to shout with. What you hear is bones.
  ghoul: {
    call: {
      gain: 0.3,
      parts: [
        { say: "bones", len: 0.75, hz: [900, 1500], knocks: 13, bunch: 0.6 },
        { say: "hiss", len: 0.7, hz: [700, 420], vol: 0.35, attack: 0.25, release: 0.2 },
      ],
    },
    rage: {
      gain: 0.24,
      parts: [
        { say: "bones", len: 0.2, hz: [1700, 1300], knocks: 4 },
        { say: "hiss", at: 0.06, len: 0.32, hz: [900, 1900], vol: 0.5, attack: 0.1, release: 0.1 },
      ],
    },
    hurt: { gain: 0.24, parts: [{ say: "bones", len: 0.12, hz: [1350, 850], knocks: 4 }] },
    die: {
      gain: 0.36,
      parts: [
        { say: "bones", len: 0.95, hz: [1500, 420], knocks: 21, bunch: 1.7 },
        { say: "thud", at: 0.12, len: 0.14, hz: [190, 90], vol: 0.6 },
        { say: "hiss", len: 0.6, hz: [600, 250], vol: 0.3, attack: 0.05, release: 0.3 },
      ],
    },
  },
  spider: {
    call: { gain: 0.24, parts: [{ say: "hiss", len: 0.6, hz: [3300, 4700, 3600], beat: 27, attack: 0.03, release: 0.08 }] },
    rage: { gain: 0.21, parts: [{ say: "hiss", len: 0.4, hz: [2300, 5600], attack: 0.14, release: 0.05 }] },
    hurt: {
      gain: 0.2,
      parts: [
        { say: "throat", len: 0.1, hz: [1500, 2100, 1100], mouth: [EE, EE], breath: 0.35, attack: 0.004, release: 0.05 },
        { say: "hiss", len: 0.1, hz: [4600, 3200], vol: 0.5, release: 0.05 },
      ],
    },
    die: {
      gain: 0.28,
      parts: [
        { say: "hiss", len: 0.6, hz: [5200, 2600, 1100], attack: 0.01, release: 0.25 },
        { say: "throat", len: 0.4, hz: [1900, 1300, 620], mouth: [EE, EE], vol: 0.6, breath: 0.4, beat: 21, release: 0.1 },
        { say: "bones", at: 0.4, len: 0.3, hz: [2100, 1600], knocks: 6, bunch: 1.5, vol: 0.4 },
      ],
    },
  },
  // Wind in an empty house that turns out to be somebody.
  wraith: {
    call: {
      gain: 0.3,
      parts: [
        { say: "throat", len: 1.1, hz: [196, 294, 277, 185], mouth: [OO, UH, OO], breath: 0.4, attack: 0.25, release: 0.35 },
        { say: "throat", len: 1.1, hz: [199, 289, 282, 175], mouth: [OO, UH, OO], breath: 0.4, vol: 0.7, attack: 0.3, release: 0.35 },
      ],
    },
    rage: {
      gain: 0.22,
      parts: [{ say: "throat", len: 0.65, hz: [262, 370, 622], mouth: [OO, AH], breath: 0.3, attack: 0.12, release: 0.12 }],
    },
    hurt: { gain: 0.22, parts: [{ say: "throat", len: 0.2, hz: [520, 392], mouth: [AH, OO], breath: 0.6, attack: 0.02, release: 0.14 }] },
    die: {
      gain: 0.32,
      parts: [
        { say: "throat", len: 1.15, hz: [392, 587, 784, 1175], mouth: [AH, OO, OO], breath: 0.4, attack: 0.04, release: 0.4 },
        { say: "hiss", len: 1.1, hz: [700, 3600], vol: 0.35, attack: 0.3, release: 0.4 },
      ],
    },
  },
  // Nothing about it is a song. It starts at the top of its voice, and tears.
  raven: {
    call: {
      gain: 0.28,
      parts: [
        { say: "scream", len: 0.5, hz: [1500, 2250, 2050, 1350], mouth: [[2300, 3900], [2900, 4600], [1900, 3300]], rough: 0.75, breath: 0.25, attack: 0.015, release: 0.1 },
        { say: "scream", at: 0.62, len: 0.36, hz: [1650, 2100, 1250], mouth: [[2500, 4100], [1900, 3300]], rough: 0.9, breath: 0.3, vol: 0.85, attack: 0.012, release: 0.1 },
      ],
    },
    rage: {
      gain: 0.22,
      parts: [{ say: "scream", len: 0.52, hz: [1300, 2300, 2500, 2350], mouth: [[2200, 3700], [3100, 4900]], rough: 0.85, breath: 0.25, attack: 0.02, release: 0.09 }],
    },
    hurt: { gain: 0.22, parts: [{ say: "scream", len: 0.13, hz: [2300, 1700], mouth: [[2700, 4300]], rough: 1, breath: 0.35, attack: 0.004, release: 0.06 }] },
    die: {
      gain: 0.3,
      parts: [
        { say: "scream", len: 0.62, hz: [2400, 2100, 1300, 800], mouth: [[2900, 4600], [1500, 2700]], rough: 1, breath: 0.35, attack: 0.006, release: 0.16 },
        { say: "thud", at: 0.62, len: 0.12, hz: [150, 80], vol: 0.5 },
      ],
    },
  },
  // Stone dragged over stone, with something alive a long way inside it.
  gargoyle: {
    call: {
      gain: 0.34,
      parts: [
        { say: "hiss", len: 0.55, hz: [240, 420, 300], beat: 17, attack: 0.05, release: 0.1 },
        { say: "bones", len: 0.4, hz: [420, 260], knocks: 7, vol: 0.6 },
        { say: "throat", at: 0.4, len: 0.6, hz: [300, 780, 640], mouth: [RR, EE, AH], rough: 0.8, breath: 0.25, attack: 0.05, release: 0.18 },
      ],
    },
    rage: {
      gain: 0.26,
      parts: [
        { say: "throat", len: 0.7, hz: [480, 880, 960], mouth: [AH, EE], rough: 0.75, breath: 0.25, attack: 0.1, release: 0.1 },
        { say: "throat", len: 0.7, hz: [92, 124], mouth: [RR, RR], rough: 0.8, vol: 0.6, attack: 0.1, release: 0.1 },
      ],
    },
    hurt: {
      gain: 0.25,
      parts: [
        { say: "bones", len: 0.08, hz: [620, 380], knocks: 3 },
        { say: "throat", len: 0.16, hz: [240, 170], mouth: [UH, RR], rough: 0.8, breath: 0.3, vol: 0.7, release: 0.08 },
      ],
    },
    die: {
      gain: 0.4,
      parts: [
        { say: "throat", len: 0.6, hz: [860, 420, 160], mouth: [EE, UH, OO], rough: 0.85, breath: 0.3, vol: 0.8, release: 0.12 },
        { say: "bones", at: 0.45, len: 0.8, hz: [520, 170], knocks: 16, bunch: 1.6 },
        { say: "thud", at: 0.45, len: 0.42, hz: [92, 28] },
        { say: "hiss", at: 0.45, len: 0.6, hz: [600, 160], vol: 0.5, attack: 0.01, release: 0.4 },
      ],
    },
  },
  // Slower than an orc in every way, and there is more of him.
  troll: {
    call: {
      gain: 0.38,
      parts: [
        { say: "throat", len: 1.1, hz: [58, 84, 72, 50], mouth: [OO, UH, OO], rough: 0.8, breath: 0.25, attack: 0.12, release: 0.25 },
        { say: "hiss", len: 0.9, hz: [300, 520, 260], vol: 0.25, attack: 0.2, release: 0.3 },
      ],
    },
    rage: {
      gain: 0.3,
      parts: [{ say: "throat", len: 0.75, hz: [54, 70, 108], mouth: [OO, UH, AH], rough: 0.85, breath: 0.2, attack: 0.12, release: 0.14 }],
    },
    hurt: { gain: 0.28, parts: [{ say: "throat", len: 0.24, hz: [96, 62], mouth: [UH, OO], rough: 0.65, breath: 0.35, attack: 0.01, release: 0.12 }] },
    die: {
      gain: 0.42,
      parts: [
        { say: "throat", len: 1.3, hz: [98, 84, 56, 38], mouth: [AH, UH, OO], rough: 0.75, breath: 0.3, attack: 0.04, release: 0.3 },
        { say: "thud", at: 1.05, len: 0.5, hz: [64, 24] },
        { say: "bones", at: 1.12, len: 0.4, hz: [320, 140], knocks: 9, bunch: 1.6, vol: 0.5 },
      ],
    },
  },
  // Cattle, but not as anybody has kept them.
  bull: {
    call: {
      gain: 0.4,
      parts: [
        { say: "throat", len: 1.3, hz: [92, 128, 150, 118, 76], mouth: [OO, UH, AH, OO], rough: 0.6, breath: 0.2, attack: 0.1, release: 0.25 },
        { say: "hiss", at: 1.2, len: 0.35, hz: [900, 420], vol: 0.5, attack: 0.02, release: 0.2 },
      ],
    },
    rage: {
      gain: 0.32,
      parts: [
        { say: "hiss", len: 0.3, hz: [700, 1500, 500], vol: 0.8, attack: 0.03, release: 0.12 },
        { say: "throat", at: 0.22, len: 0.6, hz: [84, 140, 126], mouth: [OO, AH], rough: 0.7, breath: 0.2, attack: 0.05, release: 0.12 },
      ],
    },
    hurt: { gain: 0.28, parts: [{ say: "throat", len: 0.26, hz: [150, 96], mouth: [UH, OO], rough: 0.6, breath: 0.3, attack: 0.01, release: 0.12 }] },
    die: {
      gain: 0.42,
      parts: [
        { say: "throat", len: 1.4, hz: [150, 138, 92, 60, 44], mouth: [AH, UH, OO], rough: 0.7, breath: 0.35, attack: 0.03, release: 0.3 },
        { say: "thud", at: 1.1, len: 0.5, hz: [72, 26] },
      ],
    },
  },
  // Sand running, and something laughing under it.
  devil: {
    call: {
      gain: 0.32,
      parts: [
        { say: "hiss", len: 0.8, hz: [2600, 1400, 3000], vol: 0.6, attack: 0.1, release: 0.2 },
        { say: "throat", at: 0.12, len: 0.62, hz: [210, 260, 200, 150], mouth: [EH, AH, UH], rough: 0.8, breath: 0.3, beat: 7, release: 0.1 },
      ],
    },
    rage: {
      gain: 0.28,
      parts: [
        { say: "hiss", len: 0.45, hz: [1800, 3600], vol: 0.7, attack: 0.12, release: 0.08 },
        { say: "throat", len: 0.45, hz: [170, 300], mouth: [RR, EE], rough: 0.9, breath: 0.25, attack: 0.08, release: 0.08 },
      ],
    },
    hurt: { gain: 0.24, parts: [{ say: "throat", len: 0.16, hz: [340, 210], mouth: [EE, UH], rough: 0.8, breath: 0.3, attack: 0.006, release: 0.08 }] },
    die: {
      gain: 0.34,
      parts: [
        { say: "throat", len: 0.6, hz: [420, 300, 160, 90], mouth: [EE, AH, OO], rough: 0.85, breath: 0.35, release: 0.12 },
        { say: "hiss", at: 0.3, len: 0.9, hz: [3200, 900], vol: 0.7, attack: 0.05, release: 0.5 },
      ],
    },
  },
  // An old man calling up a stair, and a bell that nobody is ringing.
  lamplighter: {
    call: {
      gain: 0.32,
      parts: [
        { say: "throat", len: 1.05, hz: [147, 175, 165, 131], mouth: [OO, AH, OO], rough: 0.2, breath: 0.35, attack: 0.16, release: 0.3 },
        { say: "throat", at: 0.05, len: 1.05, hz: [221, 262, 248, 196], mouth: [OO, UH, OO], breath: 0.5, vol: 0.4, attack: 0.25, release: 0.35 },
        { say: "bones", at: 0.7, len: 0.5, hz: [1320, 1300], knocks: 3, bunch: 1, vol: 0.35 },
      ],
    },
    rage: { gain: 0.26, parts: [{ say: "throat", len: 0.55, hz: [165, 247, 208], mouth: [OO, AH], rough: 0.3, breath: 0.3, attack: 0.06, release: 0.12 }] },
    hurt: { gain: 0.24, parts: [{ say: "throat", len: 0.24, hz: [294, 196], mouth: [AH, OO], rough: 0.2, breath: 0.45, attack: 0.01, release: 0.14 }] },
    die: {
      gain: 0.34,
      parts: [
        { say: "throat", len: 1.5, hz: [196, 220, 262, 330], mouth: [AH, OO, OO], breath: 0.45, attack: 0.08, release: 0.6 },
        { say: "hiss", len: 1.3, hz: [600, 2800], vol: 0.3, attack: 0.4, release: 0.5 },
      ],
    },
  },
};

interface Line {
  /** As speech.ts spells it, and seconds to say it in. */
  say: string;
  len: number;
  hz: readonly number[];
  /** What else is to be heard while it says it. */
  with?: readonly Part[];
}
interface Speaker {
  size: number;
  rough: number;
  breath: number;
  /** A second voice under the first, this much out of tune with it. */
  under?: number;
  lines: Record<Mood, readonly Line[]>;
}

const RATTLE: Part = { say: "bones", len: 0.6, hz: [900, 1500], knocks: 9, bunch: 0.7, vol: 0.4 };
const COLLAPSE: Part = { say: "bones", at: 0.3, len: 0.9, hz: [1500, 420], knocks: 19, bunch: 1.7, vol: 0.7 };
const GRIND: Part = { say: "hiss", len: 0.6, hz: [240, 420, 300], beat: 17, attack: 0.05, release: 0.2, vol: 0.35 };
const CRUMBLE: Part = { say: "bones", at: 0.4, len: 0.8, hz: [520, 170], knocks: 16, bunch: 1.6, vol: 0.7 };
const DROPS: Part = { say: "thud", at: 0.75, len: 0.36, hz: [82, 30], vol: 0.8 };

const SPEAKERS: Partial<Record<Kind, Speaker>> = {
  goblin: {
    size: 0.74, rough: 0.3, breath: 0.08,
    lines: {
      call: [
        { say: "IH N T R UW D ER", len: 0.85, hz: [270, 330, 300, 250] }, // Intruder!
        { say: "G EH T . HH IH M", len: 0.62, hz: [280, 330, 390, 300] }, // Get him!
        { say: "OW V ER . DH EH R", len: 0.8, hz: [260, 300, 370, 270] }, // Over there!
        { say: "SH AY N IY . S T IH K", len: 0.95, hz: [270, 350, 300, 360, 260] }, // Shiny stick!
      ],
      rage: [
        { say: "S T AE B . S T AE B", len: 0.78, hz: [300, 340, 310, 380] }, // Stab, stab!
        { say: "M AY N", len: 0.52, hz: [260, 390, 330] }, // Mine!
        { say: "G IH V . IH T", len: 0.52, hz: [290, 390, 320] }, // Give it!
      ],
      hurt: [
        { say: "AW", len: 0.3, hz: [420, 470, 300] }, // Ow!
        { say: "HH EY", len: 0.32, hz: [330, 440, 360] }, // Hey!
      ],
      die: [
        { say: "N AA T . F EH R", len: 0.95, hz: [360, 390, 300, 190] }, // Not fair!
        { say: "OW . N OW", len: 0.95, hz: [380, 340, 260, 170] }, // Oh no.
      ],
    },
  },
  orc: {
    size: 1.16, rough: 0.7, breath: 0.1,
    lines: {
      call: [
        { say: "HH UW . G OW Z . DH EH R", len: 1.15, hz: [92, 104, 116, 98, 126] }, // Who goes there?
        { say: "F R EH SH . M IY T", len: 0.98, hz: [96, 118, 104, 84] }, // Fresh meat.
        { say: "K IY P . AW T", len: 0.85, hz: [98, 120, 112, 82] }, // Keep out!
      ],
      rage: [
        { say: "S M AE SH", len: 0.68, hz: [92, 130, 104] }, // Smash!
        { say: "K R AH SH . Y UW", len: 0.85, hz: [92, 124, 116, 90] }, // Crush you!
        { say: "D AY", len: 0.55, hz: [96, 132, 100] }, // Die!
      ],
      hurt: [
        { say: "AH G", len: 0.3, hz: [130, 92] }, // Ugh!
        { say: "G AA", len: 0.32, hz: [118, 96] }, // Gah!
      ],
      die: [
        { say: "N OW . M AO R", len: 1.15, hz: [118, 104, 82, 56], with: [DROPS] }, // No more.
        { say: "AY . F AO L", len: 1.05, hz: [112, 100, 78, 54], with: [DROPS] }, // I fall.
      ],
    },
  },
  // It has no breath to speak with, and does.
  ghoul: {
    size: 0.96, rough: 0.5, breath: 0.72,
    lines: {
      call: [
        { say: "HH UW . W EY K S . AH S", len: 1.25, hz: [118, 130, 112, 92], with: [RATTLE] }, // Who wakes us?
        { say: "JH OY N . AH S", len: 1.05, hz: [116, 126, 100, 84], with: [RATTLE] }, // Join us.
      ],
      rage: [
        { say: "Y AO R . B OW N Z", len: 0.85, hz: [120, 140, 118] }, // Your bones.
        { say: "K OW L D", len: 0.72, hz: [126, 138, 104] }, // Cold.
      ],
      hurt: [],
      die: [
        { say: "AE T . L AE S T", len: 1.0, hz: [124, 112, 88, 70], with: [COLLAPSE] }, // At last.
        { say: "R EH S T", len: 0.9, hz: [120, 104, 78], with: [COLLAPSE] }, // Rest.
      ],
    },
  },
  wraith: {
    size: 0.9, rough: 0.05, breath: 0.34, under: 1.024,
    lines: {
      call: [
        { say: "W AY . AA R . Y UW . HH IY R", len: 1.55, hz: [208, 262, 247, 220, 196] }, // Why are you here?
        { say: "K AH M . T UW . M IY", len: 1.35, hz: [196, 233, 247, 294, 262] }, // Come to me.
      ],
      rage: [
        { say: "Y AO R . S OW L", len: 0.98, hz: [247, 330, 392, 349] }, // Your soul.
        { say: "M AY N", len: 0.75, hz: [262, 392, 440] }, // Mine.
      ],
      hurt: [{ say: "N OW", len: 0.38, hz: [440, 370, 294] }], // No!
      die: [
        { say: "F R IY", len: 1.25, hz: [330, 440, 587, 698] }, // Free.
        { say: "AE T . L AE S T", len: 1.35, hz: [349, 392, 523, 659] }, // At last.
      ],
    },
  },
  gargoyle: {
    size: 1.24, rough: 0.85, breath: 0.16,
    lines: {
      call: [
        { say: "N AH N . SH AE L . P AE S", len: 1.35, hz: [78, 88, 82, 96, 70], with: [GRIND] }, // None shall pass.
        { say: "AY . W EY K", len: 1.0, hz: [76, 92, 84, 68], with: [GRIND] }, // I wake.
      ],
      rage: [
        { say: "F AO L", len: 0.68, hz: [82, 108, 84] }, // Fall!
        { say: "G OW . B AE K", len: 0.85, hz: [84, 98, 106, 80] }, // Go back!
      ],
      hurt: [],
      die: [{ say: "D AH S T", len: 1.0, hz: [92, 80, 58], with: [CRUMBLE, DROPS] }], // Dust.
    },
  },
  troll: {
    size: 1.38, rough: 0.6, breath: 0.12,
    lines: {
      call: [
        { say: "S UW P", len: 0.85, hz: [62, 84, 58] }, // Soup.
        { say: "S AH M TH IH N . IH N . DH AH . P AO T", len: 1.7, hz: [62, 74, 68, 80, 56] }, // Something in the pot.
        { say: "HH IY . IH Z . M AY N", len: 1.25, hz: [64, 80, 72, 54] }, // He is mine.
      ],
      rage: [
        { say: "S IH T . D AW N", len: 0.95, hz: [60, 86, 66] }, // Sit down!
        { say: "S K W AH SH", len: 0.8, hz: [62, 92, 70] }, // Squash!
        { say: "HH OW L D . S T IH L", len: 1.05, hz: [60, 82, 74, 58] }, // Hold still!
      ],
      hurt: [
        { say: "OW", len: 0.4, hz: [92, 66] }, // Oh!
        { say: "DH AE T . HH ER T", len: 0.8, hz: [78, 88, 60] }, // That hurt.
      ],
      die: [
        { say: "N OW . S UW P", len: 1.35, hz: [84, 70, 52, 38], with: [DROPS] }, // No soup.
        { say: "S L IY P . N AW", len: 1.35, hz: [80, 66, 50, 38], with: [DROPS] }, // Sleep now.
      ],
    },
  },
  devil: {
    size: 0.94, rough: 0.75, breath: 0.4, under: 0.94,
    lines: {
      call: [
        { say: "D AW N . W IH DH . Y UW", len: 1.1, hz: [150, 190, 160, 120] }, // Down with you.
        { say: "S OW . D R AY", len: 0.95, hz: [160, 210, 150, 120] }, // So dry.
        { say: "S T EY . HH IY R", len: 0.95, hz: [150, 200, 170, 130] }, // Stay here.
      ],
      rage: [
        { say: "D AW N", len: 0.6, hz: [150, 230, 130] }, // Down!
        { say: "K AH M . AH N D ER", len: 0.85, hz: [150, 210, 180, 130] }, // Come under!
      ],
      hurt: [],
      die: [
        { say: "S AE N D", len: 0.95, hz: [200, 150, 90] }, // Sand.
        { say: "L EH T . G OW", len: 0.95, hz: [220, 170, 110] }, // Let go.
      ],
    },
  },
  lamplighter: {
    size: 1.06, rough: 0.22, breath: 0.4, under: 1.01,
    lines: {
      call: [
        { say: "N AA T . F AO R . Y UW", len: 1.35, hz: [131, 165, 147, 117] }, // Not for you.
        { say: "DH AH . L AY T . IH Z . N AA T . Y AO R Z", len: 1.8, hz: [131, 175, 156, 165, 117] }, // The light is not yours.
      ],
      rage: [
        { say: "P UH T . IH T . AW T", len: 0.95, hz: [147, 196, 233, 147] }, // Put it out!
        { say: "D AA R K", len: 0.75, hz: [165, 220, 139] }, // Dark.
        { say: "SH IY . IH Z . N AA T . HH IY R", len: 1.25, hz: [147, 208, 185, 131] }, // She is not here.
      ],
      hurt: [{ say: "T UW . B R AY T", len: 0.7, hz: [220, 277, 175] }], // Too bright!
      die: [
        { say: "L IY V . IH T . L IH T", len: 1.7, hz: [165, 196, 220, 262] }, // Leave it lit.
      ],
    },
  },
};

/** How many things it has to say in that mood. */
export const takes = (kind: Kind, mood: Mood): number => SPEAKERS[kind]?.lines[mood].length ?? 0;

const MOODS: readonly Mood[] = ["call", "rage", "hurt", "die"];
export const CRY_NAMES: readonly Cry[] = (Object.keys(SCORES) as Kind[]).flatMap((kind) =>
  MOODS.flatMap((mood) => [
    `${kind}-${mood}` as const,
    ...Array.from({ length: takes(kind, mood) }, (_, i) => `${kind}-${mood}-${i + 1}` as const),
  ]),
);
export const isCry = (name: string): name is Cry => name.includes("-");
const parse = (name: Cry) => {
  const [kind, mood, take] = name.split("-") as [Kind, Mood, string | undefined];
  const speaker = SPEAKERS[kind];
  return { score: SCORES[kind][mood], mood, speaker, line: take ? speaker?.lines[mood][Number(take) - 1] : undefined };
};

/** Where a path of values has got to, `u` of the way along it. */
function along(path: readonly number[], u: number): number {
  const p = Math.min(1, u) * (path.length - 1);
  const i = Math.min(path.length - 2, Math.floor(p));
  return path.length === 1 ? path[0] : path[i] * (path[i + 1] / path[i]) ** (p - i);
}
const RELEASE = 0.06;
const ends = (parts: readonly Part[]) => Math.max(0, ...parts.map((p) => (p.at ?? 0) + p.len + (p.release ?? RELEASE)));

/** How loud a part is at `t` seconds into itself. */
function shape(p: Part, t: number): number {
  const release = p.release ?? RELEASE;
  let v = Math.min(1, t / (p.attack ?? 0.012));
  if (t > p.len) v *= Math.max(0, 1 - (t - p.len) / release) ** 2;
  if (p.beat) v *= 0.06 + 0.94 * Math.max(0, Math.sin(Math.PI * ((t * p.beat) % 1))) ** 0.8;
  return v * (p.vol ?? 1);
}

/** When each knock of a rattle falls, how loud and how high. */
function rattle(p: Part): { at: number; vol: number; hz: number }[] {
  const roll = dice(Math.round(p.hz[0] * 7 + p.len * 1000));
  const n = p.knocks ?? 6;
  return Array.from({ length: n }, (_, i) => {
    const u = Math.min(1, Math.max(0, (i + roll() * 0.3) / n));
    return { at: u ** (p.bunch ?? 1) * p.len, vol: 0.75 + roll() * 0.25, hz: along(p.hz, u) * (1 + roll() * 0.16) };
  });
}

const TAU = Math.PI * 2;

function voice(out: Float32Array, rate: number, p: Part, seed: number): void {
  const start = Math.floor((p.at ?? 0) * rate);
  const count = Math.min(out.length - start, Math.ceil((p.len + (p.release ?? RELEASE)) * rate));
  const roll = dice(seed);
  if (p.say === "bones") {
    // Two notes that have nothing to do with each other, and gone at once.
    for (const k of rattle(p)) {
      const from = start + Math.floor(k.at * rate);
      for (let i = 0; i < rate * 0.05 && from + i < out.length; i++) {
        const t = i / rate;
        const v = Math.sin(t * k.hz * TAU) + Math.sin(t * k.hz * 2.71 * TAU) * 0.5 + (t < 0.002 ? roll() * 0.8 : 0);
        out[from + i] += v * Math.exp(-t * 115) * k.vol * (p.vol ?? 1);
      }
    }
    return;
  }
  // Three notes a mouth holds; each is a pair of its last values.
  const held = [0, 0, 0, 0, 0, 0];
  const turn = [0, 0, 0];
  const keep = [0, 0, 0];
  const lift = [0, 0, 0];
  let phase = 0;
  let growl = 0;
  let shake = 0;
  let chest = 0;
  const under = 1 - Math.exp((-TAU * 350) / rate);
  for (let i = 0; i < count; i++) {
    const t = i / rate;
    const u = t / p.len;
    const env = shape(p, t);
    const hz = along(p.hz, u);
    let v = 0;
    if (p.say === "thud") {
      phase += hz / rate;
      v = Math.sin(phase * TAU) * Math.exp((-t * 4) / p.len);
    } else {
      const scream = p.say === "scream";
      const throat = p.say === "throat" || scream;
      if (i % 32 === 0) {
        const m = p.mouth ?? [AH];
        const f1 = throat ? along(m.map((x) => x[0]), u) : hz;
        const f2 = throat ? along(m.map((x) => x[1]), u) : hz * 1.35;
        [f1, f2, Math.max(2900, f2 * 1.4)].forEach((f, k) => {
          keep[k] = Math.exp((-Math.PI * (scream ? 380 + k * 160 : throat ? 90 + k * 60 : hz * 0.45)) / rate);
          const w = (TAU * Math.min(f, rate * 0.45)) / rate;
          turn[k] = 2 * keep[k] * Math.cos(w);
          // So that each lets its own note through at the height it came in.
          lift[k] = (1 - keep[k]) * Math.sqrt(1 - 2 * keep[k] * Math.cos(2 * w) + keep[k] ** 2);
        });
      }
      let push = roll();
      if (throat) {
        const rough = p.rough ?? 0;
        shake += (roll() - shake) * 0.004;
        phase += (hz * (1 + shake * (0.25 + rough) + Math.sin(t * 36) * 0.012)) / rate;
        // Folds that open slowly and shut at once, and every other time badly.
        const at = phase % 1;
        const air = push * (0.35 + 0.65 * (at < 0.6 ? 1 : 0.2));
        growl += ((phase % 2 < 1 ? 1 : 1 - rough * 0.75) - growl) * 0.05;
        const breath = p.breath ?? 0.1;
        push = ((at < 0.92 ? at / 0.46 - 1 : 1 - (at - 0.92) / 0.04) * (1 - breath) + air * breath * 1.5) * growl;
        push *= 1 + shake * rough * 5;
        // A scream is a note torn across some eighty times a second, and never evenly.
        if (scream) push *= 1 - rough * (0.5 + 0.5 * Math.sin(t * (510 + shake * 900) + Math.sin(t * 61) * 2));
      }
      for (let k = 0; k < (throat ? 3 : 2); k++) {
        const now = push * lift[k] + turn[k] * held[k * 2] - keep[k] * keep[k] * held[k * 2 + 1];
        held[k * 2 + 1] = held[k * 2];
        held[k * 2] = now;
        v += now * [1, 0.9, 0.5][k];
      }
      if (throat) {
        v += push * 0.03;
        // What is left at the bottom is a hum, and small speakers have no bottom.
        chest += (v - chest) * under;
        v -= chest * 0.8;
      }
    }
    out[start + i] += v * env * (p.say === "hiss" ? 0.8 : 1);
  }
}

/** How loud each mood is, as the ear has it: see `heard`. */
const LOUD: Record<Mood, number> = { call: 0.17, rage: 0.14, hurt: 0.11, die: 0.16 };
/** Nothing it says goes further than this, however quiet the rest of it. */
const CEILING = 0.72;

/**
 * How loud it seems, which is not how far it swings: the loudest fifth of a
 * second of it, with what small speakers and ears make little of taken out.
 */
function heard(out: Float32Array, rate: number): number {
  const window = Math.min(out.length, Math.round(rate * 0.2));
  const k = 1 - Math.exp((-TAU * 300) / rate);
  const line = new Float32Array(window);
  let low = 0;
  let sum = 0;
  let most = 0;
  for (let i = 0; i < out.length; i++) {
    low += (out[i] - low) * k;
    const e = (out[i] - low) ** 2;
    sum += e - line[i % window];
    line[i % window] = e;
    most = Math.max(most, sum);
  }
  return Math.sqrt(most / window);
}

/** One voice, from the sixteen-bit machine. */
export function renderCry(name: Cry, rate: number): Float32Array<ArrayBuffer> {
  const { score, mood, speaker, line } = parse(name);
  const parts = line ? (line.with ?? []) : score.parts;
  const long = Math.max(ends(parts), line ? line.len + 0.08 : 0);
  const out = new Float32Array(Math.ceil(long * rate));
  /** Each part to the same height first, so `vol` means the same for all of them. */
  const add = (one: Float32Array, vol: number) => {
    let peak = 1e-6;
    for (const v of one) peak = Math.max(peak, Math.abs(v));
    for (let k = 0; k < out.length; k++) out[k] += (one[k] / peak) * vol;
  };
  const seed = name.length * 131 + 5;
  parts.forEach((p, i) => {
    const one = new Float32Array(out.length);
    voice(one, rate, { ...p, vol: 1 }, seed + i * 17);
    add(one, p.vol ?? 1);
  });
  if (line && speaker) {
    for (const [n, tune] of (speaker.under ? [1, speaker.under] : [1]).entries()) {
      const one = new Float32Array(out.length);
      speak(one, 0, rate, { ...speaker, line: line.say, len: line.len, hz: (u) => along(line.hz, u) * tune }, seed + n * 101);
      add(one, n ? 0.7 : 1);
    }
  }
  finish(out, rate, 1);
  const lift = LOUD[mood] / Math.max(1e-6, heard(out, rate));
  const tail = Math.min(out.length, Math.floor(rate * 0.006));
  for (let i = 0; i < out.length; i++) out[i] = CEILING * Math.tanh((out[i] * lift) / CEILING);
  for (let i = 0; i < tail; i++) out[out.length - 1 - i] *= i / tail;
  return out;
}

/** The same, for the chip: three channels, fifty steps a second, and no words. */
export function chipCry(name: Cry): Program {
  const { score: s } = parse(name);
  const knocks = s.parts.map((p) => (p.say === "bones" ? rattle(p) : []));
  return {
    frames: Math.ceil(ends(s.parts) * 50),
    gain: s.gain * 0.9,
    at: (n) =>
      s.parts
        .map((p, i) => {
          const t = n / 50 - (p.at ?? 0);
          if (t < 0) return { vol: 0 };
          if (p.say === "bones") {
            const k = knocks[i].findLast((x) => x.at <= t + 0.019);
            const age = k ? t - k.at : 9;
            return k && age < 0.045 ? { hz: k.hz, vol: 14 - age * 180 } : { vol: 0 };
          }
          const hz = along(p.hz, t / p.len);
          const loud = shape(p, Math.max(0.01, t));
          const vol = loud < 0.05 ? 0 : 15 + Math.log10(loud) / 0.15;
          if (p.say === "thud") return { hz: Math.max(30, hz), vol: vol - (t / p.len) * 9 };
          if (p.say === "hiss") return { noise: Math.max(1, 15000 / hz), vol };
          // It cannot growl, but it can jump between two notes as fast as it can be told to.
          const wide = 1 + (p.rough ?? 0) * 0.3 * ((n & 1) - 0.5);
          return { hz: hz * wide, vol: vol - (p.breath ?? 0) * 3 };
        })
        .sort((a, b) => b.vol - a.vol)
        .slice(0, 3),
  };
}
