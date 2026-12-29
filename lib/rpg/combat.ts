// Everything on the moor that means her harm, and what it does about it.
//
// Rules only: no drawing, no browser, no clock of its own. It is handed a
// slice of time and where the mage is, and says what moved, what struck and
// what should be heard, so a test can play a thousand fights in a second.
//
// Every attack is the same three beats, whatever is making it. A WARNING, in
// which the creature stops and shows what is coming; part way through it the
// aim is fixed (`locked`), and from there moving out of the way always works.
// Then the STRIKE. Then a RECOVERY in which it can only stand there, which is
// the opening the dodge was for. A stream of lightning kept on it breaks a
// warning off; a single bolt never does. All of the numbers live in KINDS.
//
// Everything belongs somewhere (LAIRS). It keeps to its own ground, only one
// lair is ever roused at a time, and when that is dealt with there is a lull in
// which nothing else comes for her unless she walks right on to it. All but
// one: see strays.ts.

import { deathBillboard, type DeathStyle } from "@/lib/rpg/death";
import { BULL, DEVIL, GARGOYLE, GHOUL, LAMPLIGHTER, RAVEN, SPIDER, TROLL, TROLL_COOK, TROLL_OLD } from "@/lib/rpg/bestiary";
import { bearingOf, forgives, type Bearing, type Billboard, type CameraState } from "@/lib/rpg/projection";
import {
  REFERENCE_BRUTE,
  REFERENCE_GOBLIN,
  REFERENCE_SKELETON,
  REFERENCE_WRAITH,
} from "@/lib/rpg/reference-art.generated";
import { hash, type Sprite } from "@/lib/rpg/screen";
import type { Cue } from "@/lib/rpg/sound";
import { takes, type Cry, type Mood } from "@/lib/rpg/voices";
import type { Stance } from "@/lib/rpg/sculpt";
import {
  BARROWS_POS,
  CAIRN_POS,
  CARRION_POS,
  CINDER_POS,
  BONES_POS,
  FORT_POS,
  MOUTH_POS,
  TEMPLE_POS,
  HOLLOW_POS,
  RAIDERS_POS,
  RING_POS,
  SLAG_POS,
  SNOWCAMP_POS,
  SUNKEN_POS,
  WATCHTOWER_POS,
  BAND_POS,
  FROST_POS,
  GALLOWS_POS,
  REEDS_POS,
  SOUTHROAD_POS,
  STATUES_POS,
  THICKET_POS,
  WATCHERS_POS,
} from "@/lib/rpg/lands";
import { WATCHTOWER_TOP } from "@/lib/rpg/ruins";
import { airAt, floorAt, inSight, openTo, resolveMove, standsAt } from "@/lib/rpg/footing";
import { midAt } from "@/lib/rpg/gulch";
import { Lamps, type Lamp } from "@/lib/rpg/lamplight";
import { sixteenBit } from "@/lib/rpg/look";
import { placeIn, whichRealm } from "@/lib/rpg/realms";
import { bites, levelAt, levelOf, weighs } from "@/lib/rpg/levels";
import { layStray, type Stray } from "@/lib/rpg/strays";
import { GONE_AFTER, wraithAct, type Act } from "@/lib/rpg/wraithact";
import { CAMP_POS, GRAVES_POS, HENGE_POS, KEEP_POS, ROOKERY_POS } from "@/lib/rpg/world";

export type Kind = "goblin" | "orc" | "ghoul" | "spider" | "wraith" | "raven" | "gargoyle" | "troll" | "bull" | "devil" | "lamplighter";

interface Temper {
  sprite: Sprite;
  lod?: ReadonlyArray<{ minH: number; sprite: Sprite }>;
  death: DeathStyle;
  /** Bolts it takes. The stream is counted in the same. */
  life: number;
  /** World units a second when hunting. She glides at 78 and races at 140. */
  speed: number;
  /** How near she comes before it stirs. */
  notice: number;
  /** The distance it keeps while waiting its turn. */
  stand: number;
  /** The distance it attacks from. */
  reach: number;
  /** Seconds of warning, and how long before the end of it the aim is fixed. */
  warn: number;
  lock: number;
  strike: number;
  recover: number;
  /** Seconds between its own attacks, beyond the recovery. */
  rest: number;
  /** Share of a full life that one blow takes. */
  harm: number;
  /** How high it keeps, if it has wings. */
  flies?: number;
  /** How far it will go from its own ground after her, if not so far as the rest. */
  leash?: number;
}

export const KINDS: Record<Kind, Temper> = {
  // Quick, weak and never alone: runs at where you were standing.
  goblin: {
    sprite: REFERENCE_GOBLIN, death: "corporeal",
    life: 4, speed: 96, notice: 150, stand: 62, reach: 56,
    warn: 0.74, lock: 0.42, strike: 0.32, recover: 0.7, rest: 0.45,
    harm: 0.25,
  },
  // Slow, and it hits a whole patch of ground.
  orc: {
    sprite: REFERENCE_BRUTE, death: "corporeal",
    life: 12, speed: 58, notice: 160, stand: 50, reach: 42,
    warn: 1.05, lock: 0.5, strike: 0.16, recover: 1.15, rest: 0.5,
    harm: 0.34,
  },
  // Its shield turns quick bolts until it has to lower it to swing.
  ghoul: {
    sprite: GHOUL, lod: [{ minH: 34, sprite: REFERENCE_SKELETON }], death: "corporeal",
    life: 6, speed: 70, notice: 150, stand: 50, reach: 38,
    warn: 0.76, lock: 0.42, strike: 0.16, recover: 0.95, rest: 0.6,
    harm: 0.2,
  },
  // Circles out of reach, then comes down where you were.
  spider: {
    sprite: SPIDER, death: "corporeal",
    life: 3, speed: 112, notice: 165, stand: 88, reach: 100,
    warn: 0.62, lock: 0.3, strike: 0.46, recover: 0.8, rest: 0.8,
    harm: 0.15,
  },
  // Keeps away and throws; hurt it and it is somewhere else.
  wraith: {
    sprite: REFERENCE_WRAITH, death: "spirit",
    life: 7, speed: 64, notice: 190, stand: 132, reach: 175,
    warn: 0.8, lock: 0.12, strike: 0.2, recover: 0.7, rest: 1.1,
    harm: 0.18,
  },
  // Wheels overhead with the rest of its flock and stoops through you.
  raven: {
    sprite: RAVEN, death: "corporeal",
    life: 2, speed: 118, notice: 175, stand: 74, reach: 86,
    warn: 0.66, lock: 0.36, strike: 0.62, recover: 0.5, rest: 1.5,
    harm: 0.1, flies: 31,
  },
  // Stone until you come close. Hangs over you, then drops like what it is.
  gargoyle: {
    sprite: GARGOYLE, death: "corporeal",
    life: 9, speed: 82, notice: 170, stand: 78, reach: 112,
    warn: 1.05, lock: 0.46, strike: 0.2, recover: 1.35, rest: 0.9,
    harm: 0.28, flies: 38,
  },
  // Slams what is near, and throws the floor at what is not.
  troll: {
    sprite: TROLL, death: "corporeal",
    life: 16, speed: 54, notice: 300, stand: 52, reach: 46,
    warn: 1, lock: 0.42, strike: 0.16, recover: 1.05, rest: 0.9,
    harm: 0.26, leash: 640,
  },
  // Puts its head down and runs, and does not stop until it meets a wall.
  bull: {
    sprite: BULL, death: "corporeal",
    life: 26, speed: 60, notice: 150, stand: 84, reach: 150,
    warn: 1.05, lock: 0.42, strike: 1.1, recover: 1.5, rest: 0.6,
    harm: 0.3, leash: 340,
  },
  // Swims about under the sand. What it gets hold of it takes down with it.
  devil: {
    sprite: DEVIL, death: "corporeal",
    life: 5, speed: 92, notice: 190, stand: 44, reach: 40,
    warn: 0.85, lock: 0.4, strike: 0.26, recover: 1.3, rest: 1.4,
    harm: 0.12, leash: 330,
  },
  // Only there where a lamp shines on him, and he cannot leave a lamp alone.
  lamplighter: {
    sprite: LAMPLIGHTER, death: "snuffed",
    life: 30, speed: 66, notice: 118, stand: 84, reach: 40,
    warn: 0.62, lock: 0.3, strike: 0.18, recover: 0.8, rest: 0.8,
    harm: 0.24, leash: 330,
  },
};

/** One of those who live in a lair. */
interface Resident {
  kind: Kind; x: number; y: number; h: number; phase: number;
  /** How high the floor it lives on is, in the places that have more than one. */
  z?: number;
  /** What it sits on until it is roused. */
  perch?: number;
  /** What it can take, if that is more than most of its kind. */
  life?: number;
  /** How much harder it hits than they do, and how much further it reaches. */
  might?: number;
  size?: number;
  /** What it looks like, if not like the rest of its kind. */
  sprite?: Sprite;
}

/**
 * Who lives where. Each race keeps to the ground that suits it, and the lairs
 * stand far enough apart that a fight at one is not a fight at the next.
 *
 * What the six great ones can take and how hard they hit was settled by playing
 * them thousands of times over, and the results are in docs/rpg-design.md.
 * Anything that gives the mage more to hit with wants them played again.
 */
const LAIRS: Readonly<Record<string, readonly Resident[]>> = {
  // Waiting by the road north, off to one side of it.
  road: [
    { kind: "goblin", x: 124, y: 816, h: 19, phase: 0 },
    { kind: "goblin", x: 170, y: 852, h: 18, phase: 1.3 },
    { kind: "goblin", x: 156, y: 794, h: 18, phase: 3.9 },
  ],
  // Round a fire where the moor meets the greenwood.
  camp: [
    { kind: "goblin", x: CAMP_POS.x - 26, y: CAMP_POS.y - 38, h: 19, phase: 2.6 },
    { kind: "goblin", x: CAMP_POS.x + 28, y: CAMP_POS.y - 2, h: 18, phase: 0.7 },
    { kind: "goblin", x: CAMP_POS.x - 4, y: CAMP_POS.y + 38, h: 20, phase: 4.1 },
    { kind: "goblin", x: CAMP_POS.x + 40, y: CAMP_POS.y + 36, h: 18, phase: 5.4 },
    { kind: "goblin", x: CAMP_POS.x + 16, y: CAMP_POS.y - 48, h: 19, phase: 1.8 },
  ],
  // A flock over the south of the dead wood, and the old one that they follow.
  rookery: [
    { kind: "raven", ...ROOKERY_POS, h: 25, phase: 0, life: 14, might: 1.8, size: 1.5 },
    ...[1, 2, 3, 4, 5, 6, 7].map((i) => ({ kind: "raven" as const, ...ROOKERY_POS, h: 13 + (i % 2), phase: i * 0.78 })),
  ],
  // Deep in it, clear of the stones and the hermit both.
  web: [
    { kind: "spider", x: -1070, y: 1079, h: 14, phase: 2.2 },
    { kind: "spider", x: -1118, y: 1035, h: 15, phase: 5 },
    { kind: "spider", x: -1055, y: 1137, h: 14, phase: 0.3 },
    { kind: "spider", x: -1120, y: 1109, h: 16, phase: 3.4 },
  ],
  // Out of the old graves.
  graves: [
    { kind: "ghoul", x: GRAVES_POS.x - 11, y: GRAVES_POS.y - 34, h: 23, phase: 1.9 },
    { kind: "ghoul", x: GRAVES_POS.x + 37, y: GRAVES_POS.y + 2, h: 22, phase: 0.8 },
    { kind: "ghoul", x: GRAVES_POS.x - 25, y: GRAVES_POS.y + 32, h: 23, phase: 3.6 },
  ],
  // What is left of whoever raised the henge.
  henge: [
    { kind: "wraith", x: HENGE_POS.x - 40, y: HENGE_POS.y - 50, h: 26, phase: 0 },
    { kind: "wraith", x: HENGE_POS.x + 40, y: HENGE_POS.y + 30, h: 26, phase: 2.4 },
    { kind: "wraith", x: HENGE_POS.x - 10, y: HENGE_POS.y + 50, h: 26, phase: 4.3 },
  ],
  // The keep's own: one either side of the gate, which is barred while either
  // stands (see sealed below), and two on its towers.
  gate: [
    { kind: "orc", x: KEEP_POS.x - 46, y: KEEP_POS.y - 212, h: 26, phase: 0.4, life: 14 },
    { kind: "orc", x: KEEP_POS.x + 46, y: KEEP_POS.y - 212, h: 27, phase: 3.1, life: 14 },
  ],
  towers: [
    { kind: "gargoyle", x: KEEP_POS.x - 108, y: KEEP_POS.y - 164, h: 25, phase: 0, perch: 120 },
    { kind: "gargoyle", x: KEEP_POS.x + 108, y: KEEP_POS.y - 164, h: 25, phase: 2, perch: 104 },
  ],

  // ---- on the bare stretches between: see PITCHES in lands.ts
  band: [
    { kind: "goblin", x: BAND_POS.x - 28, y: BAND_POS.y - 24, h: 19, phase: 0.6 },
    { kind: "goblin", x: BAND_POS.x + 24, y: BAND_POS.y - 30, h: 18, phase: 2.8 },
    { kind: "orc", x: BAND_POS.x - 4, y: BAND_POS.y + 34, h: 26, phase: 4.7 },
  ],
  southroad: [
    { kind: "goblin", x: SOUTHROAD_POS.x - 26, y: SOUTHROAD_POS.y + 22, h: 19, phase: 1.1 },
    { kind: "goblin", x: SOUTHROAD_POS.x + 30, y: SOUTHROAD_POS.y + 26, h: 18, phase: 3.2 },
    { kind: "goblin", x: SOUTHROAD_POS.x + 2, y: SOUTHROAD_POS.y - 36, h: 20, phase: 5.3 },
  ],
  thicket: [
    { kind: "spider", x: THICKET_POS.x - 26, y: THICKET_POS.y + 14, h: 15, phase: 0.9 },
    { kind: "spider", x: THICKET_POS.x + 28, y: THICKET_POS.y - 6, h: 14, phase: 3 },
    { kind: "spider", x: THICKET_POS.x, y: THICKET_POS.y - 30, h: 16, phase: 5.1 },
  ],
  gallows: [
    { kind: "raven", ...GALLOWS_POS, h: 13, phase: 0.3 },
    { kind: "raven", ...GALLOWS_POS, h: 14, phase: 2.4 },
    { kind: "raven", ...GALLOWS_POS, h: 13, phase: 4.5 },
    { kind: "ghoul", x: GALLOWS_POS.x - 14, y: GALLOWS_POS.y - 30, h: 23, phase: 1.4 },
  ],
  watchers: [
    { kind: "wraith", x: WATCHERS_POS.x - 24, y: WATCHERS_POS.y - 12, h: 26, phase: 0.5 },
    { kind: "wraith", x: WATCHERS_POS.x + 26, y: WATCHERS_POS.y + 14, h: 27, phase: 3.3 },
  ],

  // ---- the mire
  reeds: [
    { kind: "ghoul", x: REEDS_POS.x - 24, y: REEDS_POS.y - 10, h: 23, phase: 0.7 },
    { kind: "ghoul", x: REEDS_POS.x + 28, y: REEDS_POS.y + 8, h: 22, phase: 2.9 },
    { kind: "spider", x: REEDS_POS.x + 2, y: REEDS_POS.y - 38, h: 15, phase: 4.6 },
  ],
  hollow: [
    { kind: "spider", x: HOLLOW_POS.x - 24, y: HOLLOW_POS.y + 20, h: 15, phase: 1 },
    { kind: "spider", x: HOLLOW_POS.x + 32, y: HOLLOW_POS.y + 14, h: 14, phase: 2.6 },
    { kind: "spider", x: HOLLOW_POS.x + 8, y: HOLLOW_POS.y - 34, h: 16, phase: 4.2 },
    { kind: "spider", x: HOLLOW_POS.x - 40, y: HOLLOW_POS.y - 22, h: 14, phase: 5.5 },
    { kind: "spider", x: HOLLOW_POS.x + 14, y: HOLLOW_POS.y + 48, h: 15, phase: 0.2 },
  ],
  sunken: [
    { kind: "ghoul", x: SUNKEN_POS.x - 40, y: SUNKEN_POS.y - 16, h: 23, phase: 0.5 },
    { kind: "ghoul", x: SUNKEN_POS.x + 44, y: SUNKEN_POS.y - 4, h: 22, phase: 2.1 },
    { kind: "ghoul", x: SUNKEN_POS.x + 4, y: SUNKEN_POS.y + 38, h: 24, phase: 3.9 },
  ],
  carrion: [0, 1, 2, 3, 4, 5, 6].map((i) => ({ kind: "raven" as const, ...CARRION_POS, h: 13 + (i % 2), phase: i * 0.9 })),
  brood: [
    { kind: "spider", x: RING_POS.x, y: RING_POS.y - 6, h: 38, phase: 0, life: 48, might: 2.1, size: 1.6 },
    { kind: "spider", x: RING_POS.x - 52, y: RING_POS.y - 26, h: 14, phase: 1.4 },
    { kind: "spider", x: RING_POS.x + 54, y: RING_POS.y - 18, h: 14, phase: 3.3 },
  ],

  // ---- the fells
  frost: [
    { kind: "ghoul", x: FROST_POS.x - 34, y: FROST_POS.y - 14, h: 23, phase: 0.2 },
    { kind: "ghoul", x: FROST_POS.x + 32, y: FROST_POS.y - 8, h: 24, phase: 2.3 },
    { kind: "ghoul", x: FROST_POS.x, y: FROST_POS.y + 18, h: 22, phase: 4.4 },
  ],
  barrows: [
    { kind: "wraith", x: BARROWS_POS.x - 60, y: BARROWS_POS.y - 14, h: 26, phase: 0.6 },
    { kind: "wraith", x: BARROWS_POS.x + 6, y: BARROWS_POS.y - 4, h: 27, phase: 2.2 },
    { kind: "wraith", x: BARROWS_POS.x + 70, y: BARROWS_POS.y - 18, h: 26, phase: 4.8 },
  ],
  snowcamp: [
    { kind: "goblin", x: SNOWCAMP_POS.x - 30, y: SNOWCAMP_POS.y - 26, h: 19, phase: 0.3 },
    { kind: "goblin", x: SNOWCAMP_POS.x + 26, y: SNOWCAMP_POS.y - 8, h: 18, phase: 1.9 },
    { kind: "orc", x: SNOWCAMP_POS.x - 34, y: SNOWCAMP_POS.y + 6, h: 26, phase: 5 },
  ],
  watchtower: [
    { kind: "gargoyle", x: WATCHTOWER_POS.x + 16, y: WATCHTOWER_POS.y - 16, h: 25, phase: 0.4, perch: WATCHTOWER_TOP },
    { kind: "gargoyle", x: WATCHTOWER_POS.x + 20, y: WATCHTOWER_POS.y + 18, h: 24, phase: 2.7, perch: WATCHTOWER_TOP },
  ],
  giant: [
    { kind: "orc", x: CAIRN_POS.x, y: CAIRN_POS.y - 8, h: 50, phase: 0, life: 56, might: 1.15, size: 1.5 },
  ],

  // ---- the burnt land
  // Two among the standing stones that are not stones.
  statues: [
    { kind: "gargoyle", x: STATUES_POS.x - 34, y: STATUES_POS.y - 4, h: 26, phase: 0.8, perch: 0 },
    { kind: "gargoyle", x: STATUES_POS.x + 36, y: STATUES_POS.y - 8, h: 25, phase: 3.5, perch: 0 },
  ],
  raiders: [
    { kind: "goblin", x: RAIDERS_POS.x - 30, y: RAIDERS_POS.y - 34, h: 19, phase: 0.9 },
    { kind: "goblin", x: RAIDERS_POS.x + 34, y: RAIDERS_POS.y + 2, h: 18, phase: 2.4 },
    { kind: "goblin", x: RAIDERS_POS.x - 6, y: RAIDERS_POS.y + 40, h: 20, phase: 3.8 },
    { kind: "orc", x: RAIDERS_POS.x + 44, y: RAIDERS_POS.y + 38, h: 26, phase: 1.6 },
  ],
  cinder: [
    { kind: "wraith", x: CINDER_POS.x - 36, y: CINDER_POS.y - 10, h: 26, phase: 1.1 },
    { kind: "wraith", x: CINDER_POS.x + 40, y: CINDER_POS.y + 12, h: 26, phase: 3 },
    { kind: "raven", x: CINDER_POS.x, y: CINDER_POS.y, h: 13, phase: 0.4 },
    { kind: "raven", x: CINDER_POS.x, y: CINDER_POS.y, h: 14, phase: 2.5 },
    { kind: "raven", x: CINDER_POS.x, y: CINDER_POS.y, h: 13, phase: 4.6 },
  ],
  slag: [
    { kind: "orc", x: SLAG_POS.x - 30, y: SLAG_POS.y, h: 27, phase: 0.7 },
    { kind: "orc", x: SLAG_POS.x + 34, y: SLAG_POS.y + 18, h: 26, phase: 3.6 },
  ],
  king: [
    { kind: "ghoul", x: FORT_POS.x, y: FORT_POS.y + 18, h: 42, phase: 0, life: 40, might: 1.3, size: 1.45 },
    { kind: "ghoul", x: FORT_POS.x - 56, y: FORT_POS.y - 20, h: 23, phase: 1.8 },
    { kind: "ghoul", x: FORT_POS.x + 56, y: FORT_POS.y - 16, h: 23, phase: 4.1 },
  ],

  // ---- the desert
  drifts: [
    { kind: "devil", x: 9, y: -1687, h: 27, phase: 0.4 },
    { kind: "devil", x: 51, y: -1753, h: 25, phase: 2.9 },
  ],
  bones: [
    { kind: "devil", x: BONES_POS.x + 58, y: BONES_POS.y + 2, h: 27, phase: 0.9 },
    { kind: "devil", x: BONES_POS.x - 20, y: BONES_POS.y - 6, h: 26, phase: 2.5 },
    { kind: "devil", x: BONES_POS.x - 92, y: BONES_POS.y + 8, h: 28, phase: 4.3 },
  ],
  temple: [
    { kind: "devil", x: TEMPLE_POS.x - 4, y: TEMPLE_POS.y + 168, h: 27, phase: 1.2 },
    { kind: "devil", x: TEMPLE_POS.x + 6, y: TEMPLE_POS.y + 88, h: 27, phase: 3.4 },
    { kind: "wraith", x: TEMPLE_POS.x - 104, y: TEMPLE_POS.y + 66, h: 26, phase: 0.3 },
    { kind: "wraith", x: TEMPLE_POS.x + 100, y: TEMPLE_POS.y + 74, h: 26, phase: 5.1 },
  ],
  mouth: [
    { kind: "devil", x: MOUTH_POS.x, y: MOUTH_POS.y - 16, h: 54, phase: 0, life: 34, might: 1.2, size: 1.55 },
    { kind: "devil", x: MOUTH_POS.x - 62, y: MOUTH_POS.y + 34, h: 26, phase: 1.9 },
    { kind: "devil", x: MOUTH_POS.x + 64, y: MOUTH_POS.y + 30, h: 26, phase: 4.4 },
  ],
  vultures: [0, 1, 2, 3, 4].map((i) => ({ kind: "raven" as const, x: -980, y: -2450, h: 14 + (i % 2), phase: i * 1.25 })),
  mirage: [
    { kind: "wraith", x: 1355, y: -1195, h: 26, phase: 0.8 },
    { kind: "wraith", x: 1425, y: -1145, h: 27, phase: 3.1 },
  ],

  // ---- under the keep
  guardroom: [
    { kind: "ghoul", ...placeIn("keep", 330, 214), z: -96, h: 23, phase: 0.4 },
    { kind: "ghoul", ...placeIn("keep", 322, 124), z: -96, h: 22, phase: 2.2 },
    { kind: "ghoul", ...placeIn("keep", 404, 224), z: -96, h: 23, phase: 4 },
  ],
  cells: [
    { kind: "spider", ...placeIn("keep", 180, 168), z: -96, h: 14, phase: 1.2 },
    { kind: "spider", ...placeIn("keep", 110, 166), z: -96, h: 16, phase: 3.1 },
    { kind: "spider", ...placeIn("keep", 84, 216), z: -96, h: 14, phase: 5.2 },
  ],
  well: [
    { kind: "wraith", ...placeIn("keep", 420, 470), z: -168, h: 26, phase: 0.8 },
    { kind: "wraith", ...placeIn("keep", 372, 572), z: -168, h: 26, phase: 3.4 },
  ],
  gaoler: [
    { kind: "orc", ...placeIn("keep", 368, 770), z: -168, h: 46, phase: 0, life: 38, might: 0.85, size: 1.45 },
    { kind: "goblin", ...placeIn("keep", 318, 730), z: -168, h: 19, phase: 1.6 },
    { kind: "goblin", ...placeIn("keep", 418, 730), z: -168, h: 18, phase: 3.7 },
  ],

  // ---- the black tower
  shaft: [0, 1, 2, 3].map((i) => ({ kind: "raven" as const, ...placeIn("tower", 184, 190), z: 40, h: 14 + (i % 2), phase: i * 1.55 })),
  loft: [
    { kind: "gargoyle", ...placeIn("loft", 68, 284), z: 66, h: 25, phase: 0.6 },
    { kind: "gargoyle", ...placeIn("loft", 300, 284), z: 132, h: 25, phase: 2.9 },
  ],
  crown: [
    { kind: "gargoyle", ...placeIn("summit", 200, 252), z: 0, h: 46, phase: 0, life: 46, might: 0.84, size: 1.4 },
  ],

  // ---- the underworld
  shore: [
    { kind: "ghoul", ...placeIn("under", 250, 250), z: 0, h: 23, phase: 0.2 },
    { kind: "ghoul", ...placeIn("under", 420, 230), z: 0, h: 22, phase: 2.5 },
    { kind: "ghoul", ...placeIn("under", 480, 330), z: 0, h: 24, phase: 4.4 },
  ],
  bank: [
    { kind: "wraith", ...placeIn("under", 236, 566), z: 0, h: 26, phase: 1 },
    { kind: "wraith", ...placeIn("under", 560, 560), z: 0, h: 26, phase: 3.9 },
  ],
  queen: [
    { kind: "wraith", ...placeIn("under", 360, 726), z: 54, h: 50, phase: 0, life: 51, might: 1.25, size: 1.25 },
    { kind: "ghoul", ...placeIn("under", 284, 690), z: 54, h: 23, might: 0.6, life: 5, phase: 1.9 },
    { kind: "ghoul", ...placeIn("under", 436, 690), z: 54, h: 23, might: 0.6, life: 5, phase: 4.6 },
  ],

  // ---- the gulch, and what is through it
  bats: [0, 1, 2, 3].map((i) => ({ kind: "raven" as const, ...placeIn("gulch", midAt(390), 390), z: 0, h: 13 + (i % 2), phase: i * 1.5 })),
  gulch: [
    { kind: "wraith", ...placeIn("gulch", midAt(1030) - 20, 1030), z: 0, h: 26, phase: 0.7 },
    { kind: "wraith", ...placeIn("gulch", midAt(1130) + 24, 1130), z: 0, h: 26, phase: 3.2 },
  ],
  trolls: [
    { kind: "troll", ...placeIn("trolls", 470, 640), z: 0, h: 50, phase: 0.4, life: 16, might: 0.85, size: 1.12 },
    { kind: "troll", ...placeIn("trolls", 720, 650), z: 0, h: 58, phase: 2.4, life: 20, size: 1.25, sprite: TROLL_COOK },
    { kind: "troll", ...placeIn("trolls", 600, 828), z: 0, h: 70, phase: 4.4, life: 26, might: 1.15, size: 1.42, sprite: TROLL_OLD },
  ],
  webs: [
    { kind: "spider", ...placeIn("maze", 164, 164), z: 0, h: 15, phase: 0.5 },
    { kind: "spider", ...placeIn("maze", 108, 332), z: 0, h: 16, phase: 2.7 },
  ],
  lost: [
    { kind: "ghoul", ...placeIn("maze", 108, 612), z: 0, h: 23, phase: 1.1 },
    { kind: "ghoul", ...placeIn("maze", 276, 668), z: 0, h: 23, phase: 3.3 },
  ],
  bull: [
    { kind: "bull", ...placeIn("maze", 388, 444), z: 0, h: 50, phase: 0, life: 30, size: 1.4 },
  ],
  far: [
    { kind: "raven", ...placeIn("chasm", 560, 650), z: 118, h: 14, phase: 0.4 },
    { kind: "raven", ...placeIn("chasm", 560, 650), z: 118, h: 13, phase: 2.4 },
    { kind: "raven", ...placeIn("chasm", 560, 650), z: 118, h: 14, phase: 4.4 },
    { kind: "wraith", ...placeIn("chasm", 600, 690), z: 118, h: 28, phase: 1.4 },
    { kind: "wraith", ...placeIn("chasm", 520, 700), z: 118, h: 28, phase: 3.7 },
  ],

  // ---- the top of the cliff
  lamplighter: [
    { kind: "lamplighter", ...placeIn("cliff", 280, 362), z: 200, h: 46, phase: 0, life: 46, might: 1.2, size: 1.3 },
  ],
};

/** How strong whatever keeps each of them is: one answer for the lair, by where the middle of it is. */
export const LEVELS: Readonly<Record<string, number>> = Object.fromEntries(
  Object.entries(LAIRS).map(([pack, all]) => {
    const mid = (of: (r: Resident) => number) => all.reduce((sum, r) => sum + of(r), 0) / all.length;
    return [pack, levelOf(pack, mid((r) => r.x), mid((r) => r.y))];
  }),
);
/** Where each of them is. */
export const HOMES: Readonly<Record<string, { x: number; y: number }>> = Object.fromEntries(Object.entries(LAIRS).map(([pack, [r]]) => [pack, { x: r.x, y: r.y }]));
/** However much the stronger, nothing takes more than this of a whole life at a blow, or there is no learning from it. */
const MOST_DEALT = 0.8;

const GATE = "gate";
/** The one that belongs to no lair (strays.ts). It is dead for as long as there is none abroad. */
export const STRAY = "stray";
/** Seconds before the first, and after one is dead, and after one is left behind; and as much again at most. */
const FIRST_STRAY = 25;
const NEXT_STRAY = 55;
const LOST_STRAY = 12;
/**
 * There is none about the start until he is this strong: the lairs are enough to
 * be learning on. In country of this level and over they are there whatever he
 * is, and as strong as it is, to keep away whoever has come too soon.
 */
const STRAYS_FROM = 2;
const STRAYS_IN = 3;
/** How far off it is as good as left behind. */
const FORGOTTEN = 1350;
/** It goes further after her than those with a lair to keep, but minds its own business until she is this near. */
const STRAY_LEASH = 420;
const STRAY_NOTICE = 180;
/** How much life makes one of them something to worry about. */
const DIRE = 16;
/** The great ones, and the gate's: beaten once, they are beaten. */
export const FOR_GOOD: ReadonlySet<string> = new Set([GATE, "brood", "giant", "king", "gaoler", "crown", "queen", "trolls", "bull", "mouth", "lamplighter"]);

/** "grip" is having hold of her. */
export type State = "idle" | "alert" | "hunt" | "warn" | "strike" | "recover" | "reel" | "held" | "grip" | "home" | "dead";

export interface Foe extends Billboard {
  id: string;
  kind: Kind;
  pack: string;
  homeX: number;
  homeY: number;
  phase: number;
  state: State;
  /** Seconds spent in the state it is in. */
  clock: number;
  /** Length of this warning; longer when she cannot see it coming. */
  warning: number;
  /** Bolts left in it. */
  life: number;
  /** The most it can have. */
  whole: number;
  /** How much harder it hits than most of its kind, and how much bigger it is. */
  might: number;
  size: number;
  /** How strong it is, by the same count as he is, which goes by where it lives (levels.ts). */
  level: number;
  /** How much there is to be afraid of in it, wherever that is. It goes for what it leaves and what it teaches. */
  tough: number;
  /** Seconds until it may attack again. */
  rest: number;
  /** The way it is attacking, once it has made up its mind. */
  aimX: number;
  aimY: number;
  /** A spider's landing. */
  landX: number;
  landY: number;
  /** Speed it was given by being hit, dying away. */
  shoveX: number;
  shoveY: number;
  /** Seconds left of having just been hurt, and when it last was. */
  smart: number;
  hurtAt: number;
  /** The way it is facing, for what has a back to it, and how fast it is going. */
  faceX: number;
  faceY: number;
  pace: number;
  /** Where it was a moment ago. */
  wasX: number;
  wasY: number;
  /** Seconds since she was last near enough to bother with. */
  lost: number;
  /** Seconds it cannot be shaken for. */
  firm: number;
  /** One blow to an attack. */
  landed: boolean;
  /** What it has begun is a throw. */
  throws: boolean;
  /** Hits taken since a wraith last slipped away. */
  stung: number;
  /** Seconds until it will cry out again. */
  hoarse: number;
  /** How far off the ground it is, for what has wings; and where it sits. */
  up: number;
  perch: number;
  /** How high the floor under it is, or for what is flying the one it is keeping to; and at home. */
  z: number;
  homeZ: number;
  /** Where it last saw her. */
  seenX: number;
  seenY: number;
  /** When it was stopped where it stood, and how it was standing. */
  heldAt: number;
  heldAs?: Stance;
  /** Which way round her it drifts while waiting. */
  drift: 1 | -1;
  /** There is no lamplight on it, and it is not all there. */
  faint: boolean;
  /** How much of it there is to see, 0 to 1. It is hit or missed by `faint`; this only comes after. */
  there: number;
  /** The lamp it is putting out, and seconds until it will go to another. */
  snuffs: Lamp | null;
  wick: number;
  diedAt: number;
}

/** A wraith's bolt, in the air. */
export interface Orb {
  x: number;
  y: number;
  vx: number;
  vy: number;
  left: number;
  harm: number;
  /** How high it is going, above where the moor is, and how fast that changes. */
  z?: number;
  rise: number;
}

/** Something on its way down: a rock out of a troll's hands, fire out of the sky, or what he puts lamps out with. */
export interface Fall {
  what: "rock" | "fire" | "snuffer";
  /** Where it will land, how high the floor is there, and how much of it there is for it to land on. */
  x: number;
  y: number;
  z?: number;
  wide: number;
  /** Seconds since it was let go, and until it lands. */
  age: number;
  lasts: number;
  harm: number;
  /** Seconds it burns for where it lands, if it is fire and that is not the usual. */
  burns?: number;
  /** Where it was let go from. */
  fromX: number;
  fromY: number;
  fromZ: number;
}

/** Ground that is alight for a while, and hurts to stand on. */
export interface Burn {
  x: number;
  y: number;
  wide: number;
  from: number;
  until: number;
}

/** What has hold of her, how long it has had, and how near she is to being out of it, to 1. */
export interface Grip {
  foe: Foe;
  held: number;
  wrench: number;
}

/** Something that happened somewhere, for whoever is drawing. */
export interface Mark {
  what: "slam" | "land" | "block" | "vanish" | "burst" | "held" | "fire";
  x: number;
  y: number;
  at: number;
  /** Bigger than most, for something bigger than most. */
  size?: number;
  /** The height of the floor there, if that is not simply the ground. */
  z?: number;
}

/**
 * How long before it lands a blow's aim is fixed. What is bigger covers more
 * ground, so it has to be slower about it or there is no getting clear.
 */
export function fixedFor(f: { kind: Kind; size: number }): number {
  return KINDS[f.kind].lock * f.size ** 1.5;
}

/**
 * How much more there is to kill in one than the tables say. The tables stay
 * as they are, since what a thing teaches and leaves is worked out from them
 * (toughness, below), and that is the pace he goes up at. It came of ordinary
 * fights being next to nothing: somebody standing still won 97 of 100.
 * It is more for those at a higher level, because by then he can charge, and
 * then his lightning leaps (levels.ts). The great ones have it only for what a
 * charge gained at the same time.
 */
const STURDY = { least: 1.3, each: 0.13, most: 1.8, great: 1.5 } as const;
const sturdy = (pack: string, level: number) => (ordinary(pack) ? Math.min(STURDY.most, STURDY.least + STURDY.each * (level - 1)) : STURDY.great);

/** What being taken all the way down by a devil costs. */
const DRAGS = 0.3;
/** And how much of that to reckon it by, as most get out of it. */
const DRAGS_MOSTLY = 0.2;

/**
 * How much there is to be afraid of in one of these: what it can take and how
 * hard it hits, together. A raven is 1, an orc 10 and the burnt king 24.
 * Worked out and not written down, so that a change to either in the tables is a
 * change to what is to be had for it. STURDY and the rest of what makes them all
 * more trouble is left out of it, or he would go up faster for it.
 */
export function toughness(kind: Kind, whole: number, might: number): number {
  const harm = (kind === "devil" ? DRAGS_MOSTLY : KINDS[kind].harm) * might;
  return Math.min(TOUGHEST, Math.round(1 + whole * harm * TOUGH));
}
/** So that the Fell Giant, the worst of them, comes out one short of the most there is. */
const TOUGHEST = 50;
const TOUGH = 2.2;

/** How far off the middle of it can be for a staff this long to meet it: something big is nearer than that. */
export const staffMeets = (f: { height: number }, reach: number) => reach + f.height * 0.2;

/** What she is to the things hunting her. */
export interface Quarry {
  x: number;
  y: number;
  /** Unit vector of the way she faces: what she can see. */
  fx: number;
  fy: number;
  /** How she is moving, in units a second: they aim at where she will be. */
  vx: number;
  vy: number;
  /** How much of that is only a step into a swing of the staff. */
  stepX: number;
  stepY: number;
  /** On ground they will not cross into, or under a roof. */
  safe: boolean;
  /** How high the floor under her is. */
  z: number;
}

export interface Blow {
  harm: number;
  fromX: number;
  fromY: number;
  /** It was fire. */
  fire?: boolean;
  /** How much of her power it takes as well. */
  drains?: number;
}

/** "block" is a shield doing its job, and "through" is there having been nothing there to hit. */
export type Outcome = "hit" | "block" | "kill" | "through";

/** Something that has died: where, how much there was of it, and whether it was fire that did it. */
export interface Kill {
  id: string;
  x: number;
  y: number;
  /** How high it stood, if it was not on the ground. */
  z?: number;
  kind: Kind;
  tough: number;
  level: number;
  pack: string;
  byFlame: boolean;
  /** It kept no lair, but went about on its own. */
  lone: boolean;
}

/** A voice, and where it came from. */
export interface Call {
  cry: Cry;
  x: number;
  y: number;
  /** Every throat is its own: this much higher or lower than its kind's. */
  pitch: number;
}

/** The mage's own size, for being struck. */
const HER = 7;
const GOBLIN_RUN = 235;
const GOBLIN_WIDE = 9;
export const SLAM_AHEAD = 22;
export const SLAM_WIDE = 27;
const SWING_REACH = 44;
/** How far to either side of its aim a swing carries, in radians. */
const SWING_WIDE = 1.05;
const LAND_WIDE = 15;
const STOOP = 210;
export const DROP_WIDE = 23;
const DROP_FROM = 64;
/** A blow on one floor is nothing to somebody on another. */
const A_FLOOR = 26;
/** How far off anything in a building can be made out. */
const IN_VIEW = 420;
/** How fast a thing with wings changes its height. */
const CLIMB = 110;
const ORB_SPEED = 98;
const ORB_WIDE = 7;
/** Seconds from letting fly to arriving, for each unit of distance. */
const FLIGHT: Record<Kind, number> = {
  goblin: 1 / GOBLIN_RUN,
  orc: 0,
  ghoul: 0,
  spider: 0.0046,
  wraith: 1 / ORB_SPEED,
  raven: 1 / STOOP,
  gargoyle: 0,
  troll: 0,
  bull: 1 / 250,
  devil: 0.002,
  lamplighter: 0,
};
const BULL_RUN = 250;
const BULL_WIDE = 11;
/** A troll throws at what is further off than this, and nearer than that. */
const THROW_FROM = 108;
const THROW_TO = 380;
export const THROW_TIME = 1.05;
const ROCK_WIDE = 24;
/** What he lets down over her out of the dark: from how far off, how long it is coming, how much ground it covers and what it takes. */
const SNUFFS_FROM = 62;
const SNUFFS_TO = 330;
const SNUFF_TIME = 1.15;
export const SNUFF_WIDE = 22;
const SNUFF_DRAINS = 0.22;
/** Seconds he is at putting out a lamp, how near he has to be, and how many bolts it takes to drive him off it. */
const AT_LAMP = 1.5;
const TO_LAMP = 17;
const LEAVES_LAMP = 4;
/** How much of him is to be seen out of the light, and how fast it brings him out. */
const UNLIT = 0.34;
const APPEARS = 7;
/** How long before he goes to the next: after putting one out, after being driven off, and at the most when one has just been lit. */
const WICK = { done: 5, driven: 3.4, lit: 1.3 };
/** From when he sees her until all but one are out. */
const DARKENS = 1.5;

/** What a devil can reach, and how long she has before she is under. */
const GRAB = 34;
export const UNDER = 4;
/** How much of the way out of it one pull is. */
const PULL = 0.17;
const BURNS = 2.6;
/** How far off a thing can come down and be heard doing it. */
const EARSHOT = 170;
/** What there is no shaking with a stick, or pushing far. */
const HEAVY: ReadonlySet<Kind> = new Set<Kind>(["orc", "gargoyle", "troll", "bull"]);
/** No more than this many attack at once, and never two together. */
const AT_ONCE = 2;
const STAGGERED = 0.8; // long enough to be out of one's way before the next
/**
 * What the ordinary ones are, beyond what their tables say; the great ones and
 * whoever stands by them were tried as they are, and are left at it. How much
 * further off they notice her, how much less they wait between one blow and
 * the next, how far apart two of them strike, how far from home they come, and
 * how much harder they hit. Under a roof there is less room to get out of the
 * way, and as much again there was too much.
 */
const KEEN = { notice: 1.2, rest: 0.55, apart: 0.55, leash: 380, harm: 1.4 } as const;
const ROOFED = { ...KEEN, rest: 0.8, apart: 0.7, harm: 1.15 } as const;
/** Closing on her from further than this beyond where it means to stand, it runs. But she can always outrun it. */
const RUNS_FROM = 26;
const RUNS_AT = 1.35;
const FASTEST = 132;
/** They get in front of somebody who is going somewhere, this many seconds ahead at the most, and stand this far apart about it. */
const HEADS_OFF = 0.9;
const ABREAST = 0.55;
/** No further than this to either side of where she is going is in front of her. */
const AHEAD = 0.9;
/** Going forward faster than the first of these she is going somewhere, and by the second there is no doubt of it. */
const GOING = [24, 64] as const;
/** She cannot walk through one on its feet. She can shove it along, slowly, so there is nowhere it can shut her in. */
const ELBOWS = 6;
const GIRTH = 0.3;
const SHOVED = 30;
/** One of them having spoken, the rest only grunt for this long. */
const SAYS_NO_MORE = 1.5;
/** Once shaken it stands firm this long, or charge after charge would hold it. */
const FIRM = 2.4;
/** Higher off the ground than this the staff cannot reach. */
const BASH_HIGH = 42;
/** Warnings from behind her are longer by this much. */
const UNSEEN = 1.6;
/** How full a charge has to be to shake a thing out of what it is doing. */
const SHAKES = 0.3;
/** Beyond this from its own ground it lets her go. */
const LEASH = 230;
/** Unless she shot first, when it comes this far for her. */
const GRUDGE = 430;
/** With a lair dealt with, how long nothing else comes for her; and if she only ran. */
const LULL = 24;
const BREATHER = 12;
/** In a lull, or with a fight on already, she has to walk on to one to rouse it. */
const TRODDEN = 44;
/** What guards something does not leave it, and nobody comes up to it unchallenged. */
const GUARDED = 78;
/** And they give ground to her, from this far off and no further than that. */
const WARY = 115;
const GIVES = 150;
/** A dead thing is back on its ground this long after, if she is elsewhere. */
const RETURN_AFTER = 240;
const RETURN_BEYOND = 460;

export class Fray {
  readonly foes: Foe[];
  readonly orbs: Orb[] = [];
  /** Cleared by whoever reads them. */
  readonly cues: Cue[] = [];
  readonly calls: Call[] = [];
  marks: Mark[] = [];
  readonly falls: Fall[] = [];
  /** The lamps on the cliff, which he lights and puts out. */
  readonly lamps = new Lamps(placeIn("cliff", 0, 0).x);
  burns: Burn[] = [];
  grip: Grip | null = null;
  /** Seconds left of nothing here being able to stir. */
  hush = 0;
  /** How strong he is, which is what every blow is weighed by. */
  against = 1;
  /** Whatever has died and where, for whoever sees to what it leaves, and what it had been. */
  readonly slain: Kill[] = [];
  /** The lairs whose last has fallen, and where, for whoever wants to know. */
  readonly ended: { pack: string; x: number; y: number }[] = [];
  /** Seconds left of being let alone. */
  lull = BREATHER;
  /** Whether anything was after her a moment ago. */
  private roused = false;
  /** The lair she fired on before it had seen her. */
  private wronged: string | null = null;
  /** The lairs that will not be filled again. */
  private readonly beaten = new Set<string>();
  private gap = 0;
  /** Seconds until any of them may speak again, and how often they have. */
  private talked = 0;
  private said = 0;
  private dice = 1;
  /** The one abroad, or that was last; what it is; and how long until there is another. */
  private readonly stray: Foe;
  private strayIs: Stray | null = null;
  private strayIn = FIRST_STRAY;

  constructor() {
    this.foes = Object.entries(LAIRS).flatMap(([pack, all]) => all.map((r, i) => born(r, pack, i, LEVELS[pack])));
    this.stray = born({ kind: "orc", x: 0, y: 0, h: 26, phase: 0 }, STRAY, 0, 1);
    this.foes.push(this.stray);
    this.putAway();
  }

  /** Which of the gate's two guards still stand, west and then east. */
  sealed(): readonly [boolean, boolean] {
    const [west, east] = this.foes.filter((f) => f.pack === GATE);
    return [west.state !== "dead", east.state !== "dead"];
  }

  /** Anything awake and after her. */
  hunted(): boolean {
    return this.foes.some((f) => HUNTING.has(f.state)) || this.orbs.length > 0;
  }

  /** Is one of the big ones among them? */
  dire(): boolean {
    return this.foes.some((f) => f.whole >= DIRE && HUNTING.has(f.state));
  }

  /** Which lair is awake, if one is. */
  stirred(): string | null {
    return this.foes.find((f) => HUNTING.has(f.state))?.pack ?? null;
  }

  /** Whether a lair has been put down for good. */
  done(pack: string): boolean {
    return this.beaten.has(pack);
  }

  /** The lairs put down for good, and everything that is dead at this moment. */
  toll(): { beaten: string[]; dead: string[] } {
    return { beaten: [...this.beaten], dead: this.foes.filter((f) => f.state === "dead" && f.pack !== STRAY).map((f) => f.id) };
  }

  /** Those of `ids` whose ground is within `r` of (x, y). */
  near(x: number, y: number, r: number, ids: ReadonlySet<string>): ReadonlySet<string> {
    return new Set(this.foes.filter((f) => ids.has(f.id) && Math.hypot(f.homeX - x, f.homeY - y) < r).map((f) => f.id));
  }

  /** Everything as it was, but that these are dead already, and have been a while. */
  resume(beaten: readonly string[], dead: ReadonlySet<string>, t: number): void {
    for (const pack of beaten) this.beaten.add(pack);
    this.restore();
    for (const f of this.foes) {
      if (!dead.has(f.id) && !this.beaten.has(f.pack)) continue;
      this.enter(f, "dead");
      f.life = 0;
      f.diedAt = t - 60;
    }
  }

  anyDone(): boolean {
    return this.beaten.size > 0;
  }

  /** Everything forgets her and is as it was, but for what is beaten for good. */
  restore(): void {
    for (const f of this.foes) if (!this.beaten.has(f.pack) && f !== this.stray) this.revive(f);
    this.putAway();
    this.orbs.length = this.falls.length = this.ended.length = this.slain.length = 0;
    this.marks = [];
    this.burns = [];
    this.grip = null;
    this.hush = 0;
    this.lull = BREATHER;
    this.roused = false;
    this.wronged = null;
  }

  /** What the lone one abroad is called, for as long as anybody might want to know. */
  strayed(): Stray | null {
    return this.strayIs;
  }

  strayLevel(): number {
    return this.stray.level;
  }

  /** There is none abroad, and none dead either. */
  private putAway(): void {
    this.enter(this.stray, "dead");
    this.stray.diedAt = -99;
    this.strayIs = null;
    this.strayIn = FIRST_STRAY;
  }

  /** See to it that there is a lone one somewhere about, but not always. */
  private prowl(dt: number, her: Quarry): void {
    const f = this.stray;
    if (f.state !== "dead") {
      if (Math.hypot(f.x - her.x, f.y - her.y) < FORGOTTEN || HUNTING.has(f.state)) return;
      this.putAway();
      this.strayIn = LOST_STRAY * (1 + this.roll());
      return;
    }
    // It keeps to the time she spends going about in peace.
    if (this.lull > 0 || this.roused || her.safe) return;
    this.strayIn -= dt;
    if (this.strayIn > 0) return;
    if (this.against < STRAYS_FROM && levelAt(her.x, her.y) < STRAYS_IN) {
      this.strayIn = 1;
      return;
    }
    // How she came to be just here is as good as dice, and no two games agree on it.
    this.dice = 1 + ((this.dice + Math.abs(Math.round(her.x * 7919 + her.y * 104729))) % 2147483646);
    const lairs = this.foes.filter((o) => o !== f && o.stands === undefined).map((o) => ({ x: o.homeX, y: o.homeY }));
    const next = layStray(her, lairs, () => this.roll());
    this.strayIn = 1;
    if (!next) return;
    this.strayIs = next.stray;
    const { kind, h, life, might, size } = next.stray;
    Object.assign(f, born({ kind, x: next.x, y: next.y, h, life, might, size, phase: this.roll() * 6, perch: 0 }, STRAY, 0, levelAt(next.x, next.y)));
  }

  private revive(f: Foe): void {
    f.x = f.homeX;
    f.y = f.homeY;
    f.life = f.whole;
    f.rest = f.smart = f.lost = f.firm = f.stung = f.shoveX = f.shoveY = f.pace = 0;
    f.hurtAt = -9;
    f.wasX = f.x;
    f.wasY = f.y;
    f.up = f.perch;
    f.z = f.homeZ;
    if (f.stands !== undefined) f.stands = f.z;
    if (f.kind === "lamplighter") this.settle(f);
    this.enter(f, "idle");
  }

  /** He has the place to himself again, and lights his lamps. */
  private settle(f: Foe): void {
    this.lamps.relight();
    f.snuffs = null;
    f.wick = 0;
    f.faint = false;
  }

  /** A lamp takes light, and he will not have it. */
  kindle(lamp: Lamp): boolean {
    if (lamp.burning) return false;
    lamp.burning = true;
    this.cues.push("lamp");
    for (const f of this.foes) if (f.kind === "lamplighter") f.wick = Math.min(f.wick, WICK.lit);
    return true;
  }

  private snuff(lamp: Lamp): void {
    if (!lamp.burning) return;
    lamp.burning = false;
    this.cues.push("snuff");
  }

  /** As he sees her he puts them out, all but the one nearest her. True once he is done. */
  private darken(f: Foe, her: Quarry): boolean {
    const off = (l: Lamp) => Math.hypot(l.x - her.x, l.y - her.y);
    const lit = this.lamps.all.filter((l) => l.burning).sort((a, b) => off(b) - off(a));
    const keeps = 1 + Math.ceil((1 - f.clock / DARKENS) * (this.lamps.all.length - 1));
    if (lit.length > Math.max(1, keeps)) this.snuff(lit[0]);
    if (f.clock < DARKENS) return false;
    f.wick = 2.6;
    return true;
  }

  /** On his way to put out a lamp, or at it. False if he has nothing of the sort in mind. */
  private tends(f: Foe, k: Temper, dt: number): boolean {
    f.wick -= dt;
    if (f.wick > 0) return false;
    const lamp = this.lamps.nearest(f.x, f.y, true);
    if (!lamp) return false;
    const dx = lamp.x - f.x;
    const dy = lamp.y - f.y;
    const d = Math.hypot(dx, dy) || 1;
    [f.aimX, f.aimY] = [dx / d, dy / d];
    if (d > TO_LAMP) {
      this.step(f, f.aimX * k.speed * 1.15 * dt, f.aimY * k.speed * 1.15 * dt);
      return true;
    }
    f.stung = 0;
    f.throws = false;
    f.warning = AT_LAMP;
    this.enter(f, "warn");
    f.snuffs = lamp;
    this.cry(f, "rage");
    return true;
  }

  /** He has been hurt enough to leave a lamp be. */
  private driven(f: Foe): void {
    f.wick = WICK.driven;
    f.firm = 0;
    this.enter(f, "reel");
  }

  /** Its height, where there are floors to be on: the one below it, or for wings the one she is on. */
  private level(f: Foe, k: Temper, dt: number, her: Quarry): void {
    let want = f.homeZ;
    if (!k.flies) want = standsAt(f.x, f.y, f.z) ? floorAt(f.x, f.y) : f.z;
    else if (HUNTING.has(f.state) && f.lost === 0) want = her.z;
    const most = (k.flies ? 70 : 120) * dt;
    f.z += Math.max(-most, Math.min(most, want - f.z));
    f.stands = f.z;
  }

  /** Whether one of them and she could see each other. */
  private sees(f: Foe, her: Quarry, d: number): boolean {
    if (f.stands === undefined) return true;
    return d < IN_VIEW && this.clear(f, her.x, her.y, her.z + 18);
  }

  private enter(f: Foe, state: State): void {
    if (state !== "grip" && this.grip?.foe === f) this.grip = null;
    if (state !== "warn") f.snuffs = null;
    f.state = state;
    f.clock = 0;
    if (state !== "strike" && state !== "held") f.elevate = f.up || undefined;
  }

  /**
   * It gives voice. What it says when hurt it cannot say ten times a second.
   * One that has words uses them if nobody else has just been talking, and goes
   * through all it has to say before it says any of it again.
   */
  private cry(f: Foe, mood: Mood): void {
    if (mood === "hurt") {
      // Nor over the top of somebody else.
      if (f.hoarse > 0 || this.talked > SAYS_NO_MORE * 0.5) return;
      f.hoarse = 0.8;
    }
    const lines = takes(f.kind, mood);
    // A flock does not scream all at once, nor go on without drawing breath.
    if (takes(f.kind, "call") === 0) {
      if (mood === "rage" && this.talked > 0) return;
      this.talked = Math.max(this.talked, SAYS_NO_MORE * 0.6);
    }
    const speaks = lines > 0 && (mood === "call" || this.talked <= 0) && (mood !== "hurt" || this.said % 3 === 0);
    if (speaks) this.talked = SAYS_NO_MORE;
    const take = speaks ? (`-${(this.said % lines) + 1}` as `-${number}`) : "";
    this.said++;
    // With nobody listening they must not pile up.
    if (this.calls.length < 16) this.calls.push({ cry: `${f.kind}-${mood}${take}`, x: f.x, y: f.y, pitch: (0.92 + (hash(f.homeX | 0, (f.phase * 10) | 0) % 16) / 100) / f.size ** 0.8 });
  }

  /** Where something with wings ought to be, off the ground. */
  private soar(f: Foe, k: Temper, dt: number, t: number): void {
    if (!k.flies || f.state === "held" || f.state === "strike") return;
    const want =
      f.state === "idle" ? f.perch
      : f.state === "home" ? Math.max(k.flies, f.perch)
      : f.state === "reel" ? 6
      : f.state === "warn" ? (f.kind === "gargoyle" ? DROP_FROM : k.flies + 12)
      : f.state === "recover" && f.kind === "gargoyle" ? 0
      : k.flies + Math.sin(t * 2.3 + f.phase) * 5;
    const most = CLIMB * dt;
    f.up += Math.max(-most, Math.min(most, want - f.up));
    f.elevate = f.up || undefined;
  }

  private roll(): number {
    this.dice = (this.dice * 16807) % 2147483647;
    return this.dice / 2147483647;
  }

  /** Move everything on by `dt`; returns whatever landed on her. */
  update(dt: number, t: number, her: Quarry): Blow[] {
    const blows: Blow[] = [];
    this.gap = Math.max(0, this.gap - dt);
    this.talked = Math.max(0, this.talked - dt);
    if (this.hush > 0) {
      this.hush = Math.max(0, this.hush - dt);
      if (this.hush === 0) this.thaw(her);
    }
    if (this.marks.length > 0) this.marks = this.marks.filter((m) => t - m.at < 1);
    let busy = this.grip ? AT_ONCE : 0;
    let after: string | null = null;
    for (const f of this.foes) {
      if (f.state === "warn" || f.state === "strike") busy++;
      if (HUNTING.has(f.state)) after = f.pack;
    }
    // One fight at a time, and then a rest from it.
    this.lull = Math.max(0, this.lull - dt);
    if (this.roused && !after) {
      this.lull = Math.max(this.lull, BREATHER);
      this.wronged = null;
    }
    this.roused = after !== null;
    const wary = (f: Foe) => this.lull > 0 || (after !== null && after !== f.pack);
    const place = whichRealm(her.x);
    if (place === null) this.prowl(dt, her);
    // What is up out of her way need not mind her at all.
    const heed = (f: Foe, far: number) =>
      !wary(f) ? far : KINDS[f.kind].flies ? 0 : FOR_GOOD.has(f.pack) ? GUARDED : TRODDEN;

    for (const f of this.foes) {
      const k = KINDS[f.kind];
      f.clock += dt;
      f.rest = Math.max(0, f.rest - dt);
      f.smart = Math.max(0, f.smart - dt);
      f.firm = Math.max(0, f.firm - dt);
      f.hoarse = Math.max(0, f.hoarse - dt);
      if (f.stands !== undefined && whichRealm(f.homeX) !== place) {
        // Nobody is there to see: it is back where it was.
        if (this.grip?.foe === f) this.grip = null;
        if (f.state !== "dead" && (f.state !== "idle" || f.life < f.whole)) this.revive(f);
        if (f.state !== "dead") continue;
      }
      this.soar(f, k, dt, t);
      if (f.state === "dead") {
        const far = Math.hypot(her.x - f.homeX, her.y - f.homeY) > RETURN_BEYOND;
        // Of the great ones' lairs, half of one comes back whole; the whole of one does not.
        if (f.clock > RETURN_AFTER && far && !this.beaten.has(f.pack) && f !== this.stray) this.revive(f);
        continue;
      }
      if (f.shoveX !== 0 || f.shoveY !== 0) {
        this.step(f, f.shoveX * dt, f.shoveY * dt);
        const keep = Math.max(0, 1 - dt * 7);
        f.shoveX = Math.abs(f.shoveX) < 4 ? 0 : f.shoveX * keep;
        f.shoveY = Math.abs(f.shoveY) < 4 ? 0 : f.shoveY * keep;
      }

      const dx = her.x - f.x;
      const dy = her.y - f.y;
      const d = Math.hypot(dx, dy) || 0.001;
      if (f.kind === "wraith") this.face(f, dt, dx / d, dy / d);
      let ux = dx / d;
      let uy = dy / d;
      let off = d;
      if (f.stands !== undefined) this.level(f, k, dt, her);
      f.faint = f.kind === "lamplighter" && !this.lamps.on(f.x, f.y);
      f.there += ((f.faint ? UNLIT : 1) - f.there) * Math.min(1, dt * APPEARS);
      const sees = this.sees(f, her, d);
      if (sees) [f.seenX, f.seenY] = [her.x, her.y];
      else if (f.state === "hunt") {
        // Round the corner after her, as far as where it saw her go.
        off = Math.hypot(f.seenX - f.x, f.seenY - f.y) || 0.001;
        ux = (f.seenX - f.x) / off;
        uy = (f.seenY - f.y) / off;
      }

      if (HUNTING.has(f.state) && f.state !== "held") {
        f.lost = d > Math.max(300, notices(f) * 1.5) || her.safe || !sees ? f.lost + dt : 0;
        const leash = f.pack === STRAY ? STRAY_LEASH : k.leash ?? keen(f)?.leash ?? LEASH;
        const strayed = Math.hypot(f.x - f.homeX, f.y - f.homeY) > (f.pack === this.wronged ? Math.max(GRUDGE, k.leash ?? 0) : leash);
        // It finishes what it has started, then gives up.
        if ((f.lost > (her.safe ? 0.4 : 2.5) || strayed) && f.state !== "strike" && f.state !== "grip") {
          this.enter(f, "home");
        }
      }

      switch (f.state) {
        case "idle":
          this.linger(f, k, dt, t, wary(f) && d < WARY && !FOR_GOOD.has(f.pack), ux, uy);
          if (!her.safe && this.hush <= 0 && d < heed(f, notices(f)) && sees) this.wake((after = f.pack));
          break;

        case "home": {
          const [hx, hy] = ground(f, t);
          const gx = hx - f.x;
          const gy = hy - f.y;
          const far = Math.hypot(gx, gy);
          const pace = k.speed * 0.8 * dt;
          if (far <= pace + 0.6) {
            f.life = f.whole;
            if (f.kind === "lamplighter") this.settle(f);
            this.enter(f, "idle");
          } else this.step(f, (gx / far) * pace, (gy / far) * pace, true);
          // There may be a wall in the way of the straight way home.
          if (f.stands !== undefined && f.clock > 7 && !sees) this.revive(f);
          if (!her.safe && this.hush <= 0 && d < heed(f, notices(f) * 0.8) && far < LEASH * 0.6 && sees) this.wake((after = f.pack));
          break;
        }

        case "alert":
          if (f.kind === "lamplighter" ? this.darken(f, her) : f.clock > 0.45) this.enter(f, "hunt");
          break;

        case "hunt": {
          if (f.kind === "lamplighter" && this.tends(f, k, dt)) break;
          this.stalk(f, k, sees ? off : off + k.stand * f.size, ux, uy, dt, sees ? her : null);
          const near = f.kind === "wraith" || k.flies !== undefined || Math.abs(her.z - f.z) < A_FLOOR;
          // The great devil has the sky to throw.
          const throws = f.kind === "lamplighter" ? d > SNUFFS_FROM && d < SNUFFS_TO : (f.kind === "troll" || (f.kind === "devil" && f.size > 1.3)) && d > THROW_FROM && d < THROW_TO;
          if (f.rest <= 0 && sees && near && (throws || d < k.reach * f.size) && busy < AT_ONCE && this.gap <= 0) {
            const seen = ux * her.fx + uy * her.fy < -0.55;
            const warning = k.warn * f.size ** 1.5 * (seen ? 1 : UNSEEN);
            const apart = keen(f)?.apart ?? STAGGERED;
            if (this.crowds(warning, apart)) break;
            f.throws = throws;
            busy++;
            this.gap = apart;
            f.warning = warning;
            this.enter(f, "warn");
            this.cues.push("warn");
            this.cry(f, "rage");
          }
          break;
        }

        case "warn": {
          const left = f.warning - f.clock;
          if (f.snuffs) {
            if (left > 0) break;
            this.snuff(f.snuffs);
            f.wick = WICK.done;
            this.enter(f, "recover");
            break;
          }
          if (left > fixedFor(f)) {
            // Aimed where she will be if she goes on round it as she is going,
            // so sliding steadily one way is no answer; stopping, or turning
            // back, once the aim is fixed always is.
            // A great one is not taken in by a step into a swing, which is over
            // in a moment: it threw their blows wide, and swinging was a dodge.
            const vx = f.size > 1 ? her.vx - her.stepX : her.vx;
            const vy = f.size > 1 ? her.vy - her.stepY : her.vy;
            const until = left + (f.throws ? (f.kind === "lamplighter" ? SNUFF_TIME : THROW_TIME) : FLIGHT[f.kind] * d);
            const round = Math.max(-1.3, Math.min(1.3, ((vy * ux - vx * uy) / d) * until));
            const far = Math.max(12, d + (vx * ux + vy * uy) * until);
            f.aimX = ux * Math.cos(round) - uy * Math.sin(round);
            f.aimY = uy * Math.cos(round) + ux * Math.sin(round);
            const leap = f.throws ? Math.min(far, THROW_TO + 40) : Math.min(far, k.reach * f.size + 30);
            f.landX = f.x + f.aimX * leap;
            f.landY = f.y + f.aimY * leap;
            // Not over the edge, nor into a wall.
            if (!standsAt(f.landX, f.landY, her.z)) [f.landX, f.landY] = [her.x, her.y];
          }
          if (f.kind === "gargoyle") {
            // It gets over the place before it lets go.
            const gx = f.landX - f.x;
            const gy = f.landY - f.y;
            const go = Math.min(1, (190 * dt) / (Math.hypot(gx, gy) || 1));
            this.step(f, gx * go, gy * go, true);
          }
          if (left <= 0) {
            f.landed = false;
            this.enter(f, "strike");
            if (f.kind === "wraith") {
              // A great one throws a handful, with room to stand between them.
              for (const turn of f.size > 1 ? [-0.42, 0, 0.42] : [0]) {
                const ax = f.aimX * Math.cos(turn) - f.aimY * Math.sin(turn);
                const ay = f.aimY * Math.cos(turn) + f.aimX * Math.sin(turn);
                this.orbs.push({
                  x: f.x + ax * 8, y: f.y + ay * 8, vx: ax * ORB_SPEED, vy: ay * ORB_SPEED, left: 3, harm: this.deals(f, k.harm * f.might),
                  z: f.stands, rise: Math.max(-90, Math.min(90, ((her.z - f.z) * ORB_SPEED) / Math.max(d, 30))),
                });
              }
              this.cues.push("orb");
            } else if (f.throws && f.kind === "lamplighter") {
              // One; and once he is hurt three, one behind another across her way.
              for (const side of f.life > f.whole / 2 ? [0] : [0, 50, -50]) {
                const [x, y] = [f.landX - f.aimY * side, f.landY + f.aimX * side];
                if (Math.abs(floorAt(x, y) - floorAt(f.landX, f.landY)) > 12) continue;
                this.falls.push({
                  what: "snuffer", x, y, z: floorAt(f.landX, f.landY), wide: SNUFF_WIDE, age: 0, lasts: SNUFF_TIME + Math.abs(side) / 160 + (side < 0 ? 0.3 : 0),
                  harm: this.deals(f, k.harm * f.might * 0.8), fromX: x, fromY: y, fromZ: 170,
                });
              }
              this.cues.push("heave");
            } else if (f.throws) {
              // Three at once, side by side, with room between them.
              for (const side of f.kind === "devil" ? [-54, 0, 54] : []) {
                this.falls.push({
                  what: "fire", x: f.landX - f.aimY * side, y: f.landY + f.aimX * side, wide: 24, age: 0, lasts: THROW_TIME + 0.2 + Math.abs(side) / 180,
                  harm: this.deals(f, 0.16), fromX: f.x + f.aimX * 10, fromY: f.y + f.aimY * 10, fromZ: f.height * 1.4,
                });
              }
              if (f.kind === "troll") this.falls.push({
                what: "rock", x: f.landX, y: f.landY, z: f.stands === undefined ? undefined : floorAt(f.landX, f.landY), wide: ROCK_WIDE * f.size ** 0.6,
                age: 0, lasts: THROW_TIME, harm: this.deals(f, k.harm * f.might), fromX: f.x + f.aimX * 10, fromY: f.y + f.aimY * 10, fromZ: f.height * 1.05,
              });
              this.cues.push("heave");
            } else this.cues.push(f.kind === "bull" ? "roar" : HEAVY.has(f.kind) ? "slam" : "swing");
          }
          break;
        }

        case "strike": {
          const hit = this.strike(f, k, d, ux, uy, dt, t);
          if (hit && !f.landed && Math.abs(her.z - f.z) < A_FLOOR && sees) {
            f.landed = true;
            if (f.kind !== "devil") blows.push({ harm: this.deals(f, k.harm * f.might), fromX: f.x, fromY: f.y });
            else if (!this.grip) {
              this.grip = { foe: f, held: 0, wrench: 0 };
              this.enter(f, "grip");
              this.cues.push("grab");
              break;
            }
          }
          if (f.clock >= k.strike) {
            f.rest = k.recover + k.rest * (0.7 + this.roll() * 0.6) * (keen(f)?.rest ?? 1);
            this.enter(f, "recover");
          }
          break;
        }

        case "recover":
          if (f.clock >= k.recover * f.size) this.enter(f, "hunt");
          break;

        case "reel":
          if (f.clock >= (f.kind === "devil" ? 1.4 : 0.55)) this.enter(f, "hunt");
          break;

        case "grip": {
          const grip = this.grip;
          if (grip?.foe !== f) {
            this.enter(f, "hunt");
            break;
          }
          grip.held += dt;
          grip.wrench = Math.max(0, grip.wrench - dt * 0.13);
          if (her.safe) this.unhand(0);
          else if (grip.held >= UNDER) {
            // All the way down, and it does not like the taste of her either.
            blows.push({ harm: this.deals(f, DRAGS * f.might), fromX: f.x, fromY: f.y });
            this.unhand(0);
          }
          break;
        }
      }
    }

    if (this.hush <= 0) this.come(dt, t, her, blows);
    for (let i = this.orbs.length - 1; i >= 0; i--) {
      const o = this.orbs[i];
      const nx = o.x + o.vx * dt;
      const ny = o.y + o.vy * dt;
      const open = o.z === undefined ? openTo(o.x, o.y, nx, ny) : airAt(nx, ny, (o.z += o.rise * dt) + 12);
      o.left -= dt;
      const struck = Math.hypot(nx - her.x, ny - her.y) < HER + ORB_WIDE && Math.abs((o.z ?? 0) - her.z) < A_FLOOR;
      if (struck) blows.push({ harm: o.harm, fromX: nx - o.vx, fromY: ny - o.vy });
      if (struck || o.left <= 0 || !open || her.safe) {
        this.marks.push({ what: "burst", x: nx, y: ny, at: t, z: o.z });
        this.orbs.splice(i, 1);
        continue;
      }
      o.x = nx;
      o.y = ny;
    }
    return blows;
  }

  /** What is on its way down comes down, and what is alight goes on burning. */
  private come(dt: number, t: number, her: Quarry, blows: Blow[]): void {
    for (let i = this.falls.length - 1; i >= 0; i--) {
      const f = this.falls[i];
      f.age += dt;
      if (f.age < f.lasts) continue;
      this.falls.splice(i, 1);
      this.marks.push({ what: f.what === "fire" ? "fire" : "slam", x: f.x, y: f.y, at: t, z: f.z, size: f.wide / SLAM_WIDE });
      if (f.what === "snuffer") {
        // It is what he puts lamps out with, and it is not particular.
        const under = this.lamps.nearest(f.x, f.y, true, f.wide);
        if (under) this.snuff(under);
      }
      if (Math.hypot(f.x - her.x, f.y - her.y) < EARSHOT) this.cues.push(f.what === "fire" ? "flame" : "slam");
      if (f.what === "fire") this.burns.push({ x: f.x, y: f.y, wide: f.wide * 0.8, from: t, until: t + (f.burns ?? BURNS) });
      if (!her.safe && !this.grip && Math.hypot(her.x - f.x, her.y - f.y) < f.wide + HER && Math.abs((f.z ?? her.z) - her.z) < A_FLOOR) {
        blows.push({ harm: f.harm, fromX: f.x, fromY: f.y, fire: f.what === "fire", drains: f.what === "snuffer" ? SNUFF_DRAINS : undefined });
      }
    }
    if (this.burns.length === 0) return;
    this.burns = this.burns.filter((b) => b.until > t);
    if (her.safe || this.grip) return;
    const on = this.burns.find((b) => t - b.from > 0.4 && b.until - t > 0.5 && Math.hypot(her.x - b.x, her.y - b.y) < b.wide);
    if (on) blows.push({ harm: 0.06, fromX: on.x, fromY: on.y, fire: true });
  }

  /** One pull against what has hold of her. True if she is out of it. */
  wrench(t: number): boolean {
    const { grip } = this;
    if (!grip) return false;
    grip.wrench += PULL;
    this.cues.push("rope");
    if (grip.wrench < 1) return false;
    const { foe } = grip;
    this.unhand(200);
    foe.life -= 2 * bites(this.against, foe.level);
    foe.smart = 0.2;
    foe.hurtAt = t;
    this.cues.push("loose");
    if (!this.spent(foe, t)) this.cry(foe, "hurt");
    return true;
  }

  /** It lets go, thrown back or not, and is a while thinking about it. */
  private unhand(push: number): void {
    const f = this.grip?.foe;
    this.grip = null;
    if (!f) return;
    const n = Math.hypot(f.aimX, f.aimY) || 1;
    f.shoveX = (-f.aimX / n) * push;
    f.shoveY = (-f.aimY / n) * push;
    f.firm = FIRM;
    f.rest = KINDS.devil.rest + 1.2;
    this.enter(f, "reel");
  }

  /** About its own business; but it has seen what became of the others. */
  private linger(f: Foe, k: Temper, dt: number, t: number, wary: boolean, ux: number, uy: number): void {
    const [gx, gy] = ground(f, t);
    const far = Math.hypot(gx - f.x, gy - f.y);
    if (wary && !k.flies) {
      if (Math.hypot(f.x - ux - f.homeX, f.y - uy - f.homeY) < GIVES) this.step(f, -ux * k.speed * dt, -uy * k.speed * dt);
    } else if (far > k.speed * dt) {
      this.step(f, ((gx - f.x) / far) * k.speed * 0.6 * dt, ((gy - f.y) / far) * k.speed * 0.6 * dt, true);
    } else if (f.stands !== undefined) this.step(f, gx - f.x, gy - f.y, true);
    else [f.x, f.y] = [gx, gy];
  }

  private wake(pack: string): void {
    let first = true;
    for (const f of this.foes) {
      if (f.pack !== pack || (f.state !== "idle" && f.state !== "home")) continue;
      f.lost = 0;
      // They do not all come at once.
      f.rest = (0.5 + this.roll() * 0.9) * (keen(f)?.rest ?? 1);
      this.enter(f, "alert");
      if (first) this.cry(f, "call");
      first = false;
    }
  }

  /**
   * Would a blow landing in `warning` seconds land along with another? Starting
   * apart is not enough: a great one is slower about it, and what began after
   * him can catch him up.
   */
  private crowds(warning: number, apart: number): boolean {
    return this.foes.some((o) => o.state === "warn" && Math.abs(o.warning - o.clock - warning) < apart);
  }

  /**
   * Close to its own distance, drift round her, and keep out of each other's
   * way. But if she is going somewhere it gets in front of her, with the rest
   * of its lair to either side. `her` is null if it cannot see her.
   */
  private stalk(f: Foe, k: Temper, d: number, ux: number, uy: number, dt: number, her: Quarry | null): void {
    // When it is ready it comes in to where it can strike from.
    const want = (f.rest <= 0 ? Math.min(k.stand, k.reach * 0.85) : k.stand) * f.size;
    const off = d - want;
    const press = Math.max(-1, Math.min(1, off / 14));
    const side = Math.abs(off) < 40 ? (f.kind === "spider" || f.kind === "raven" ? 0.85 : 0.4) * f.drift : 0;
    let vx = ux * press - uy * side;
    let vy = uy * press + ux * side;
    const pace = off > RUNS_FROM && keen(f) ? Math.max(k.speed, Math.min(FASTEST, k.speed * RUNS_AT)) : k.speed;
    const bent = her && keen(f) ? Math.max(0, Math.min(1, (her.vx * her.fx + her.vy * her.fy - GOING[0]) / (GOING[1] - GOING[0]))) : 0;
    if (her && bent > 0) {
      const [x, y] = this.across(f, her, want, d, pace);
      vx += (x - vx) * bent;
      vy += (y - vy) * bent;
    }
    for (const o of this.foes) {
      if (o === f || o.state === "dead") continue;
      const ox = f.x - o.x;
      const oy = f.y - o.y;
      const gap = Math.hypot(ox, oy);
      if (gap > 0.01 && gap < 30) {
        vx += (ox / gap) * (1 - gap / 30) * 1.4;
        vy += (oy / gap) * (1 - gap / 30) * 1.4;
      }
    }
    const n = Math.max(1, Math.hypot(vx, vy));
    if (!this.step(f, (vx / n) * pace * dt, (vy / n) * pace * dt, k.flies !== undefined)) f.drift = f.drift === 1 ? -1 : 1;
  }

  /**
   * Which way for it to go to be in front of her, and how hard, to 1. They take
   * places side by side across where she is going, each the one nearest it, and
   * go round her to them and not through. One that is there already comes for
   * her and stands its ground: giving way at its own distance, it would only
   * have walked ahead of her.
   */
  private across(f: Foe, her: Quarry, want: number, d: number, pace: number): [number, number] {
    const going = Math.atan2(her.vx, her.vy);
    const from = (o: Foe, x: number, y: number) => {
      const a = Math.atan2(o.x - x, o.y - y) - going;
      return Math.atan2(Math.sin(a), Math.cos(a));
    };
    const its = from(f, her.x, her.y);
    let before = 0;
    let all = 1;
    for (const o of this.foes) {
      if (o === f || o.pack !== f.pack || !HUNTING.has(o.state)) continue;
      all++;
      const other = from(o, her.x, her.y);
      if (other < its || (other === its && o.id < f.id)) before++;
    }
    const place = Math.max(-1.2, Math.min(1.2, (before - (all - 1) / 2) * ABREAST));
    if (Math.abs(its) < AHEAD) {
      const round = (place - its) * Math.max(d, want);
      const out = Math.min(0, want - d);
      const [sin, cos] = [(f.x - her.x) / d, (f.y - her.y) / d];
      return eased(sin * out + cos * round, cos * out - sin * round);
    }
    // Straight for its place in front of her, but round her and not through.
    const lead = Math.min(HEADS_OFF, d / pace);
    const x = her.x + her.vx * lead + Math.sin(going + place) * want - f.x;
    const y = her.y + her.vy * lead + Math.cos(going + place) * want - f.y;
    const part = Math.max(0, Math.min(1, ((her.x - f.x) * x + (her.y - f.y) * y) / (x * x + y * y || 1)));
    if (Math.hypot(f.x + x * part - her.x, f.y + y * part - her.y) > want * 0.6) return eased(x, y);
    const side = its < 0 ? -want : want;
    return eased(her.x + her.vx * lead * 0.5 + Math.cos(going) * side - f.x, her.y + her.vy * lead * 0.5 - Math.sin(going) * side - f.y);
  }

  /**
   * Where she gets to, going from `at` to `to`, with whoever is on its feet in
   * the way. She slides round it, and shoves it along if she goes straight at
   * it. What is reeling, frozen, or in the middle of its own blow is no bar to
   * her, nor what has wings: one coming down on her in a corner kept her there.
   */
  bar(at: { x: number; y: number }, to: { x: number; y: number }, z: number, dt: number): { x: number; y: number } {
    let { x, y } = to;
    for (const f of this.foes) {
      if (!BARS.has(f.state) || f.faint || KINDS[f.kind].flies !== undefined || Math.abs(f.z - z) > A_FLOOR) continue;
      const wide = HER + ELBOWS + f.height * GIRTH;
      const dx = x - f.x;
      const dy = y - f.y;
      const d = Math.hypot(dx, dy) || 0.001;
      if (d >= wide) continue;
      // Out to its edge, but no faster than she is going: standing still, there
      // is nothing it can push her into.
      const by = Math.min(wide - d, Math.hypot(to.x - at.x, to.y - at.y));
      x += (dx / d) * by;
      y += (dy / d) * by;
      if (Math.hypot(to.x - f.x, to.y - f.y) < Math.hypot(at.x - f.x, at.y - f.y)) {
        const shoved = (SHOVED * dt) / (this.heavy(f) ? 2 : 1) / f.size;
        this.step(f, (-dx / d) * shoved, (-dy / d) * shoved);
      }
    }
    return { x, y };
  }

  /** One frame of an attack under way; true while it is touching her. */
  private strike(f: Foe, k: Temper, d: number, ux: number, uy: number, dt: number, t: number): boolean {
    const p = Math.min(1, f.clock / k.strike);
    if (f.kind === "goblin") {
      this.step(f, f.aimX * GOBLIN_RUN * dt, f.aimY * GOBLIN_RUN * dt);
      return d < GOBLIN_WIDE + HER;
    }
    if (f.kind === "spider") {
      const leap = 1 / Math.max(1, (k.strike - f.clock) / dt + 1);
      this.step(f, (f.landX - f.x) * leap, (f.landY - f.y) * leap);
      f.elevate = Math.sin(p * Math.PI) * 34;
      if (p < 1 || f.landed) return false;
      this.marks.push({ what: f.size > 1 ? "slam" : "land", x: f.x, y: f.y, at: t, z: f.stands });
      return Math.hypot(f.x - f.landX, f.y - f.landY) < 12 && d < LAND_WIDE * f.size + HER;
    }
    if (f.kind === "raven") {
      // Down through her and up again; only the bottom of it can touch her.
      this.step(f, f.aimX * STOOP * dt, f.aimY * STOOP * dt, true);
      const low = Math.sin(p * Math.PI);
      f.up = (k.flies ?? 0) * (1 - low) + 9 * low;
      f.elevate = f.up;
      return low > 0.62 && d < GOBLIN_WIDE * f.size + HER;
    }
    if (f.kind === "gargoyle") {
      f.up = DROP_FROM * (1 - p * p);
      f.elevate = f.up || undefined;
      if (p < 1 || f.landed) return false;
      this.marks.push({ what: "slam", x: f.x, y: f.y, at: t, z: f.stands, size: f.size });
      return d < DROP_WIDE * f.size + HER;
    }
    if (f.kind === "bull") {
      // Into a wall, and it is a moment finding its feet.
      if (!this.step(f, f.aimX * BULL_RUN * dt, f.aimY * BULL_RUN * dt) && f.clock > 0.05) {
        this.marks.push({ what: "slam", x: f.x + f.aimX * 12, y: f.y + f.aimY * 12, at: t, size: 1.1, z: f.stands });
        this.cues.push("slam");
        f.clock = k.strike;
      }
      return d < BULL_WIDE * f.size + HER;
    }
    if (f.kind === "devil") {
      this.step(f, f.aimX * 70 * dt, f.aimY * 70 * dt);
      // A bigger one starts from further off, and has the arms for it.
      return d < (f === this.stray ? GRAB * f.size : GRAB) && ux * f.aimX + uy * f.aimY > 0.3;
    }
    if (f.kind === "orc" || f.kind === "troll") {
      if (p < 1 || f.throws) return false;
      const sx = f.x + f.aimX * SLAM_AHEAD * f.size;
      const sy = f.y + f.aimY * SLAM_AHEAD * f.size;
      this.marks.push({ what: "slam", x: sx, y: sy, at: t, size: f.size, z: f.stands });
      return Math.hypot(d * ux + f.x - sx, d * uy + f.y - sy) < SLAM_WIDE * f.size + HER;
    }
    if (f.kind === "ghoul" || f.kind === "lamplighter") {
      this.step(f, f.aimX * 60 * dt, f.aimY * 60 * dt);
      return d < SWING_REACH * f.size && ux * f.aimX + uy * f.aimY > Math.cos(SWING_WIDE / f.size);
    }
    return false;
  }

  /** Move, sliding on walls and stones. False if it got nowhere. */
  private step(f: Foe, mx: number, my: number, through = false): boolean {
    if (f.stands !== undefined && KINDS[f.kind].flies) {
      // It minds walls and not edges.
      const z = f.z + f.up + 4;
      const free = (x: number, y: number) => airAt(x + Math.sign(mx) * 6, y + Math.sign(my) * 6, z);
      const [x, y] = free(f.x + mx, f.y + my) ? [f.x + mx, f.y + my] : free(f.x + mx, f.y) ? [f.x + mx, f.y] : free(f.x, f.y + my) ? [f.x, f.y + my] : [f.x, f.y];
      const moved = x !== f.x || y !== f.y;
      f.x = x;
      f.y = y;
      return moved;
    }
    if (through && f.stands === undefined) {
      // Going home it takes the straight way, or it could stick for good.
      f.x += mx;
      f.y += my;
      return true;
    }
    const to = resolveMove(f.x, f.y, f.x + mx, f.y + my);
    const moved = to.x !== f.x || to.y !== f.y;
    f.x = to.x;
    f.y = to.y;
    return moved;
  }

  /**
   * Whether a thing is to be seen from `z` up at (x, y): the middle of it, or
   * its head over the edge of whatever it stands on. By the middle alone, the
   * queen could be looked in the eye from her steps and neither of them touched.
   */
  clear(f: Foe, x: number, y: number, z: number): boolean {
    if (f.stands === undefined) return true;
    const foot = f.z + f.up;
    return inSight(x, y, z, f.x, f.y, foot + Math.min(24, f.height * 0.6)) || inSight(x, y, z, f.x, f.y, foot + f.height * 0.9);
  }

  /** The nearest thing a bolt along (fx, fy) would meet, as `cam` sees it, let go from `z` up. */
  aimed(cam: CameraState, fx: number, fy: number, range: number, z = 0): { foe: Foe; at: Bearing } | null {
    let best: { foe: Foe; at: Bearing } | null = null;
    for (const foe of this.foes) {
      if (foe.state === "dead" || foe.faint) continue;
      const at = bearingOf(cam, fx, fy, foe.x, foe.y);
      if (at.along < 4 || at.along > (best?.at.along ?? range) || at.off > forgives(foe.height, at.along)) continue;
      if (!this.clear(foe, cam.x, cam.y, z)) continue;
      best = { foe, at };
    }
    return best;
  }

  /** Put a bolt into something. */
  hurt(f: Foe, fx: number, fy: number, t: number): Outcome {
    if (f.faint) return "through";
    this.stir(f);
    if (f.kind === "ghoul" && (f.state === "hunt" || f.state === "alert")) {
      this.cues.push("block");
      this.marks.push({ what: "block", x: f.x, y: f.y, at: t, z: f.stands });
      return "block";
    }
    f.life -= bites(this.against, f.level);
    f.smart = 0.14;
    f.hurtAt = t;
    this.cues.push("hit");
    if (this.spent(f, t)) return "kill";
    this.cry(f, "hurt");
    const push = (70 * (this.heavy(f) ? 0.4 : 1)) / f.size;
    f.shoveX = fx * push;
    f.shoveY = fy * push;
    if (f.state !== "held" && f.kind === "wraith" && ++f.stung >= 2) this.slip(f, t);
    if (f.snuffs && f.state !== "held" && ++f.stung >= LEAVES_LAMP) this.driven(f);
    return "hit";
  }

  /**
   * A charge let go into it, `full` of the way to the whole. It goes round a
   * shield, and shakes a thing out of whatever it had begun.
   */
  smite(f: Foe, harm: number, full: number, fx: number, fy: number, t: number): Outcome {
    if (f.faint) return "through";
    this.stir(f);
    f.life -= harm * bites(this.against, f.level);
    f.smart = 0.2;
    f.hurtAt = t;
    this.cues.push("hit");
    if (this.spent(f, t)) return "kill";
    this.cry(f, "hurt");
    const push = (this.heavy(f) ? 70 : 170) * ((0.4 + full * 0.6) / f.size);
    f.shoveX = fx * push;
    f.shoveY = fy * push;
    if (f.state === "grip" && full >= SHAKES) this.unhand(120);
    if (f.state === "held" || full < SHAKES) return "hit";
    if (f.kind === "wraith") this.slip(f, t);
    else if (f.snuffs) this.driven(f);
    else if (f.state !== "strike" && f.firm <= 0) {
      f.firm = FIRM;
      this.enter(f, "reel");
    }
    return "hit";
  }

  /**
   * Where a charge goes on to from (x, y), over a floor `z` up, one after
   * another: each time the nearest it has not been to, for as long as there is
   * one within `reach` of the last, with no wall between. It stays with whoever
   * is after her, and with the lair of what it struck first, or it would wake
   * the next one along. From a barrel it may begin with whoever is standing
   * nearest. `most` is how many it goes on to.
   */
  chain(x: number, y: number, z: number, first: Foe | null, reach: number, most: number): Foe[] {
    const left = new Set(this.foes.filter((o) => o !== first && o.state !== "dead" && !o.faint));
    let pack = first?.pack ?? null;
    let at = { x, y, z };
    const hops: Foe[] = [];
    while (hops.length < most) {
      let next: Foe | null = null;
      let near = reach;
      for (const o of left) {
        if (!HUNTING.has(o.state) && pack !== null && o.pack !== pack) continue;
        const d = Math.hypot(o.x - at.x, o.y - at.y, o.z - at.z);
        if (d < near && this.clear(o, at.x, at.y, at.z + 18)) [next, near] = [o, d];
      }
      if (!next) break;
      left.delete(next);
      hops.push(next);
      pack ??= next.pack;
      at = next;
    }
    return hops;
  }

  /**
   * The staff itself, brought round on everything in front of her that it has
   * not met yet this swing, on a floor `z` up. No shield is up against that.
   * Returns whom it met.
   */
  bash(x: number, y: number, z: number, fx: number, fy: number, reach: number, wide: number, harm: number, met: Set<string>, t: number): Outcome[] {
    const out: Outcome[] = [];
    for (const f of this.foes) {
      if (f.state === "dead" || f.faint || met.has(f.id)) continue;
      const over = f.z - z + (f.elevate ?? 0);
      if (over > BASH_HIGH || over < -BASH_HIGH) continue;
      const dx = f.x - x;
      const dy = f.y - y;
      const d = Math.hypot(dx, dy) || 0.001;
      if (d > staffMeets(f, reach) || (d > 14 && (dx * fx + dy * fy) / d < wide)) continue;
      if (!this.clear(f, x, y, z + 18)) continue;
      met.add(f.id);
      this.stir(f);
      f.life -= harm * bites(this.against, f.level);
      f.smart = 0.16;
      f.hurtAt = t;
      this.cues.push("hit");
      if (this.spent(f, t)) {
        out.push("kill");
        continue;
      }
      out.push("hit");
      this.cry(f, "hurt");
      const heavy = this.heavy(f);
      const push = (heavy ? 60 : 190) / f.size;
      f.shoveX = (dx / d) * push;
      f.shoveY = (dy / d) * push;
      if (heavy || f.size > 1 || f.state === "held" || f.state === "strike" || f.firm > 0) continue;
      f.firm = FIRM;
      this.enter(f, "reel");
    }
    return out;
  }

  /** What a blow of its comes to, against somebody as strong as he is. */
  private deals(f: Foe, harm: number): number {
    const whole = harm * (keen(f)?.harm ?? 1);
    const more = weighs(f.level, this.against);
    return more <= 1 ? whole * more : Math.max(whole, Math.min(MOST_DEALT, whole * more));
  }

  /** What is alone is big enough to stand its ground, or being shot at would hold it off for ever. */
  private heavy(f: Foe): boolean {
    return HEAVY.has(f.kind) || f === this.stray;
  }

  /** Whatever else it was doing, it knows about her now. */
  private stir(f: Foe): void {
    if (f.state === "idle" || f.state === "home") {
      this.wronged = f.pack;
      this.wake(f.pack);
    }
    f.lost = 0;
  }

  private spent(f: Foe, t: number): boolean {
    if (f.life > 0) return false;
    this.kill(f, t);
    this.cry(f, "die");
    return true;
  }

  private kill(f: Foe, t: number, byFlame = false): void {
    this.enter(f, "dead");
    f.diedAt = t;
    if (f.kind === "lamplighter") this.settle(f);
    if (this.slain.length < 32) this.slain.push({ id: f.id, x: f.x, y: f.y, z: f.stands, kind: f.kind, tough: f.tough, level: f.level, byFlame, pack: f.pack, lone: f === this.stray });
    if (this.foes.every((o) => o.pack !== f.pack || o.state === "dead")) {
      this.ended.push({ pack: f.pack, x: f.x, y: f.y });
      if (FOR_GOOD.has(f.pack)) this.beaten.add(f.pack);
      if (f === this.stray) this.strayIn = NEXT_STRAY * (1 + this.roll());
      // Here, not when the fight is seen to end: a blast can clear a lair that
      // never woke, and there is no fight to end.
      this.lull = LULL;
    }
  }

  /**
   * A wave that has got as far as `out` from (x, y). No shield is any use
   * against it. `had` is everyone it has met already: they run in as it runs
   * out, and would be over its edge between one frame and the next if only the
   * edge counted. `harm` is what it does to a thing
   * that far from the middle of it.
   * Returns how many it met this time.
   */
  sweep(x: number, y: number, out: number, had: Set<string>, harm: (d: number) => number, t: number): number {
    let met = 0;
    const fell = new Set<Kind>();
    for (const f of this.foes) {
      if (f.state === "dead" || f.faint || had.has(f.id)) continue;
      const dx = f.x - x;
      const dy = f.y - y;
      const d = Math.hypot(dx, dy) || 0.001;
      if (d > out || !this.clear(f, x, y, floorAt(x, y) + 18)) continue;
      had.add(f.id);
      met++;
      this.stir(f);
      f.life -= harm(d) * bites(this.against, f.level);
      f.smart = 0.14;
      f.hurtAt = t;
      if (f.life <= 0) {
        this.kill(f, t, true);
        // One voice for however many of a kind went together.
        if (!fell.has(f.kind)) this.cry(f, "die");
        fell.add(f.kind);
      } else {
        f.shoveX = (dx / d) * 260;
        f.shoveY = (dy / d) * 260;
      }
    }
    this.burst(t, (o) => Math.hypot(o.x - x, o.y - y) <= out);
    for (const l of this.lamps.all) if (Math.hypot(l.x - x, l.y - y) <= out) this.kindle(l);
    return met;
  }

  /** Throw everything within `reach` of (x, y) back from it, and out of whatever it was doing. */
  shove(x: number, y: number, reach: number): void {
    for (const f of this.foes) {
      const d = Math.hypot(f.x - x, f.y - y) || 0.001;
      if (f.state === "dead" || f.faint || d > reach) continue;
      f.shoveX = ((f.x - x) / d) * 260;
      f.shoveY = ((f.y - y) / d) * 260;
      if (HUNTING.has(f.state) && f.state !== "held") this.enter(f, "reel");
    }
    this.orbs.length = 0;
  }

  /** Put out the bolts in the air that `which` picks. */
  private burst(t: number, which: (o: Orb) => boolean): void {
    for (let i = this.orbs.length - 1; i >= 0; i--) {
      const o = this.orbs[i];
      if (!which(o)) continue;
      this.marks.push({ what: "burst", x: o.x, y: o.y, at: t, z: o.z });
      this.orbs.splice(i, 1);
    }
  }

  /**
   * Stop everything within reach where it stands. It is a state of its own and
   * not a stopped clock, or a blow half begun would land the moment it ended.
   */
  still(x: number, y: number, reach: number, seconds: number, t: number): void {
    this.hush = seconds;
    this.burst(t, () => true);
    for (const f of this.foes) {
      if (f.state === "dead" || f.faint || Math.hypot(f.x - x, f.y - y) > reach || !this.clear(f, x, y, floorAt(x, y) + 18)) continue;
      if (f.state !== "held") {
        f.heldAt = t;
        f.heldAs = poseOf(f);
      }
      this.enter(f, "held");
      this.marks.push({ what: "held", x: f.x, y: f.y, at: t, z: f.stands });
    }
  }

  /** It wears off: what was after her is again, with its blow to begin afresh. */
  private thaw(her: Quarry): void {
    this.gap = STAGGERED;
    for (const f of this.foes) {
      if (f.state !== "held") continue;
      const k = KINDS[f.kind];
      f.lost = 0;
      f.rest = 0.5 + this.roll() * 0.9;
      const after = f.life < f.whole || Math.hypot(f.x - her.x, f.y - her.y) < k.notice;
      this.enter(f, after && !her.safe ? "hunt" : "home");
    }
  }

  /** A wraith is hurt enough to be somewhere else. */
  private slip(f: Foe, t: number): void {
    f.stung = 0;
    this.marks.push({ what: "vanish", x: f.x, y: f.y, at: t, z: f.stands });
    this.cues.push("vanish");
    // To one side of where it was, never behind her back.
    const turn = (0.5 + this.roll() * 0.5) * (this.roll() < 0.5 ? -1 : 1) * 60;
    const n = Math.hypot(f.shoveX, f.shoveY) || 1;
    const px = -f.shoveY / n;
    const py = f.shoveX / n;
    const to = resolveMove(f.x, f.y, f.x + px * turn, f.y + py * turn);
    f.x = to.x;
    f.y = to.y;
    f.shoveX = f.shoveY = 0;
    f.rest = Math.max(f.rest, 0.5);
    // Alone, it would never get a bolt away if being shot at were enough to stop it.
    if (f.state === "warn" && f !== this.stray) this.enter(f, "hunt");
  }

  /** It turns to her when it is after her, and otherwise the way it is going; stopped, it does not turn. */
  private face(f: Foe, dt: number, ux: number, uy: number): void {
    const [mx, my] = [f.x - f.wasX, f.y - f.wasY];
    f.wasX = f.x;
    f.wasY = f.y;
    if (f.state === "held" || dt <= 0) return;
    const gone = Math.hypot(mx, my);
    // Not when it has been somewhere else all at once.
    const pace = gone > 12 ? 0 : gone / dt;
    f.pace += (pace - f.pace) * Math.min(1, dt * 9);
    const after = HUNTING.has(f.state);
    if (!after && f.pace < 2) return;
    const [tx, ty] = after ? [ux, uy] : gone > 0 && gone <= 12 ? [mx / gone, my / gone] : [f.faceX, f.faceY];
    const off = Math.atan2(f.faceX * ty - f.faceY * tx, f.faceX * tx + f.faceY * ty);
    const turn = Math.max(-TURNS * dt, Math.min(TURNS * dt, off));
    const [c, s] = [Math.cos(turn), Math.sin(turn)];
    [f.faceX, f.faceY] = [f.faceX * c - f.faceY * s, f.faceX * s + f.faceY * c];
  }

  /** The bodies, while there is anything left of them. */
  fallen(t: number): Billboard[] {
    const out: Billboard[] = [];
    for (const f of this.foes) {
      if (f.state !== "dead") continue;
      // What dies in the air comes down.
      const age = t - f.diedAt;
      const floor = f.stands === undefined ? 0 : Math.max(-900, floorAt(f.x, f.y));
      const up = f.z + f.up - floor;
      const elevate = up > 0 ? Math.max(0, up - 170 * age * age) || undefined : undefined;
      if (isPainted(f)) {
        if (age < GONE_AFTER) out.push({ x: f.x, y: f.y, stands: f.stands === undefined ? undefined : floor, sprite: f.sprite, height: f.height, elevate, act: actOf(f, t) });
        continue;
      }
      const body = deathBillboard({ x: f.x, y: f.y, stands: f.stands === undefined ? undefined : floor, sprite: f.sprite, height: f.height, elevate }, f.diedAt, t, KINDS[f.kind].death);
      if (body) out.push(body);
    }
    return out;
  }
}


/** One of them, whole and at home. */
function born(r: Resident, pack: string, i: number, level: number): Foe {
  const k = KINDS[r.kind];
  const perch = r.perch ?? k.flies ?? 0;
  const listed = r.life ?? k.life;
  const whole = listed * sturdy(pack, level);
  const might = r.might ?? 1;
  return {
    id: `${pack}-${i + 1}`, kind: r.kind, pack, sprite: r.sprite ?? k.sprite, lod: k.lod, height: r.h,
    x: r.x, y: r.y, homeX: r.x, homeY: r.y, phase: r.phase,
    state: "idle", clock: 0, warning: k.warn, life: whole, whole, might, size: r.size ?? 1, level, tough: toughness(r.kind, listed, might), rest: 0,
    aimX: 0, aimY: 1, landX: 0, landY: 0, shoveX: 0, shoveY: 0,
    smart: 0, hurtAt: -9, faceX: 0, faceY: -1, pace: 0, wasX: r.x, wasY: r.y, lost: 0, firm: 0, landed: false, throws: false, stung: 0, hoarse: 0,
    up: perch, perch, elevate: perch || undefined, heldAt: 0,
    z: r.z ?? 0, homeZ: r.z ?? 0, stands: r.z, seenX: 0, seenY: 0,
    drift: hash(r.x + i * 7, r.y) & 1 ? 1 : -1, diedAt: 0,
    faint: false, there: 1, snuffs: null, wick: 0,
  };
}

/** A way to go, no harder than flat out, and gently at the end of it. */
const eased = (x: number, y: number): [number, number] => {
  const n = Math.max(14, Math.hypot(x, y));
  return [x / n, y / n];
};

/** How near she comes before it stirs. */
const notices = (f: Foe) => (f.pack === STRAY ? STRAY_NOTICE : KINDS[f.kind].notice * (keen(f)?.notice ?? 1));

/** Whether a lair is one of the many, and not one of the great ones'. What goes about alone is. */
const ordinary = (pack: string) => pack === GATE || !FOR_GOOD.has(pack);
const keen = (f: Foe) => (!ordinary(f.pack) ? null : f.stands === undefined ? KEEN : ROOFED);

/** How fast a thing with a back to it can turn round, in radians a second. */
const TURNS = 7;
/** Whether there is a painted sheet of it (painted.ts), and a screen that can show one. */
const isPainted = (f: Foe): boolean => f.kind === "wraith" && f.sprite === REFERENCE_WRAITH && sixteenBit();
/** What a painted one is to be seen doing. */
export const actOf = (f: Foe, t: number): Act | undefined => (isPainted(f) ? wraithAct(f, t, KINDS[f.kind].strike) : undefined);

/** The states in which a thing is in the way of whoever would walk past it. */
const BARS: ReadonlySet<State> = new Set(["alert", "hunt", "warn", "recover"]);

/** The states in which a thing is after her. */
const HUNTING: ReadonlySet<State> = new Set(["alert", "hunt", "warn", "strike", "recover", "reel", "held", "grip"]);
export const isHunting = (f: Foe) => HUNTING.has(f.state);

/** The pose it is held in, if it is not simply going about. */
export function poseOf(f: Foe): Stance | undefined {
  if (f.state === "held") return f.heldAs;
  if (f.state === "warn") return f.throws || f.snuffs ? "perch" : "wind";
  if (f.state === "strike" || f.state === "grip" || (f.state === "recover" && f.clock < 0.3)) return "strike";
  if (f.kind === "devil") return f.state === "idle" || f.state === "home" ? "perch" : undefined;
  return f.state === "idle" && f.kind === "gargoyle" ? "perch" : undefined;
}

/** Where it would be if it had never seen her: round its own patch, by the clock. */
function ground(f: Foe, t: number): [number, number] {
  if (f.kind === "gargoyle") return [f.homeX, f.homeY];
  // Round his lamps, one after another.
  if (f.kind === "lamplighter") return [f.homeX + Math.sin(t * 0.24) * 82, f.homeY + Math.cos(t * 0.24) * 54];
  // On guard: it shifts its weight, and no more.
  if (f.pack === GATE) return [f.homeX + Math.sin(t * 0.5 + f.phase) * 3, f.homeY];
  // With no ground to keep it goes a good deal further, and slowly.
  if (f.pack === STRAY) return [f.homeX + Math.sin(t * 0.13 + f.phase) * 120, f.homeY + Math.cos(t * 0.1 + f.phase) * 90];
  // Between walls there is less to wander about in.
  const room = f.stands === undefined ? 1 : 0.35;
  if (f.kind === "raven") {
    // Round and round on the same air, one behind another.
    const a = t * 0.9 + f.phase;
    return [f.homeX + Math.sin(a) * 58, f.homeY + Math.cos(a) * 44];
  }
  const slow = f.kind === "wraith";
  const rate = slow ? 0.4 : 0.3;
  return [
    f.homeX + Math.sin(t * rate + f.phase) * (slow ? 46 : 40) * room,
    f.homeY + Math.cos(t * rate * 0.8 + f.phase) * 30 * room,
  ];
}
