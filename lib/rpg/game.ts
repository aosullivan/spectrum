// Game state and simulation: the spirit-mage gliding over the moor, and
// through the keep gate into the dark. Fixed-timestep update, render every
// animation frame.

import { makeDenizens, roam, type Denizen } from "@/lib/rpg/denizens";
import { actOf, Fray, HOMES, LEVELS, STRAY, UNDER, fixedFor, isHunting, staffMeets, poseOf, type Foe, type Outcome } from "@/lib/rpg/combat";
import { Mage, TURN_RATE } from "@/lib/rpg/mage";
import {
  BLAST_HARM,
  BLAST_FADES,
  BLAST_REACH,
  BLAST_SPEED,
  HUSH_REACH,
  HUSH_TIME,
  SPELLS,
  Satchel,
  WARD_TIME,
  readsAt,
  roomAt,
} from "@/lib/rpg/spells";
import { Drops, HEART_MENDS, KEG, WILD, type Drop, type Keg } from "@/lib/rpg/drops";
import {
  ALL_AWAKE,
  ERRANDS,
  Errands,
  LEY_STONES,
  TITLES,
  WITH_THEM_GONE,
  WAYSTONES,
  CLIFF_STONE,
  lostThings,
  met,
  stoneActors,
  waystoneActors,
  type Errand,
  type Waystone,
} from "@/lib/rpg/errands";
import { fury } from "@/lib/rpg/desert";
import { LAMP_HIGH, lampId, lampOf, type Lamp } from "@/lib/rpg/lamplight";
import { LAND_NAMES, PLACES_BEYOND, desertness, landAt, type Land } from "@/lib/rpg/lands";
import { inTown } from "@/lib/rpg/town";
import { DOWSES, JARRED_FOR, RUNS_ON, WARES, keptAs, type WareId } from "@/lib/rpg/wares";
import { WYRM, Wrath } from "@/lib/rpg/wyrm";
import { TELL_OF_TOWER, TOLD_OF_TOWER, goalOf, goalsFrom, listed, type Goal, type Progress } from "@/lib/rpg/goals";
import { atThisPace, CHARGES_AT, GATES, Gates, NEWS, STALE, THIS_PACE, askedFrom, gatesTo, inHandAt, leapsAt, learntBetween, levelOfErrand, mayBeAsked, odds, overHim, standing, upTo, wages, withErrand, type GateId } from "@/lib/rpg/levels";
import { BREAKS, FALLS, fallBy, outOfFall, resolveFall } from "@/lib/rpg/rockfall";
import {
  actorInReach,
  wrapText,
  type Actor,
} from "@/lib/rpg/interact";
import {
  CELL,
  SITES,
  SITE_NAMES,
  entryOf,
  interiorRayRange,
  atWayOut,
  renderInterior,
  resolveInteriorMove,
  type Interior,
} from "@/lib/rpg/interior";
import { ashoreFrom, crossingAt, lengthOf, routeTo, storminess } from "@/lib/rpg/borders";
import { LADDER } from "@/lib/rpg/boughs";
import { inForest } from "@/lib/rpg/enchanted";
import { clearBelow, clearOf, easeOff, floorAt, flyMove, handOver, inSight, intoFire, landingAt, lidAt, resolveMove, unstuck } from "@/lib/rpg/footing";
import { BOTTOMLESS, CARRIED, EASED, LEAP_EAGER, clearOfGround, heightSoon, leapFrom, rise, type Leap } from "@/lib/rpg/leap";
import { drawPlace, upInTheTrees } from "@/lib/rpg/place";
import { CLIFF_CULL } from "@/lib/rpg/cliffrock";
import { LAMP_DARK, LAMP_LIT, ROPE } from "@/lib/rpg/props";
import { CLIFF_POS, LADDER_FOOT } from "@/lib/rpg/thresholds";
import { WAYS_IN, eyeByCliff, eyeIn, landing, offMoor, onMoor, overhead, planOf, realm, realmAt, settle, toward, wayAt, whichRealm, type Realm } from "@/lib/rpg/realms";
import type { Passage, RealmId, Rope } from "@/lib/rpg/site";
import {
  bearingOf,
  forgives,
  forward,
  CAM_BACK,
  FOCAL,
  eyeOf,
  mageColumn,
  type Billboard,
  type CameraState,
} from "@/lib/rpg/projection";
import {
  drawFront,
  renderFrame,
  type HudState,
  type LightningState,
  type OverlayState,
} from "@/lib/rpg/render";
import { PACE, drawCallers, drawGuide } from "@/lib/rpg/compass";
import { headingOf } from "@/lib/rpg/panel";
import { hash, Screen } from "@/lib/rpg/screen";
import { RADAR_RANGE, type Blip } from "@/lib/rpg/dial";
import { daylight, lowSun, sixteenBit } from "@/lib/rpg/look";
import { GAIN_LASTS, drawBalls, type FightView } from "@/lib/rpg/fx";
import { TOWER_DOORWAY } from "@/lib/rpg/darktower";
import type { HeroPose } from "@/lib/rpg/hero";
import { LAVA } from "@/lib/rpg/skins";
import { BARREL, inVillageClearing } from "@/lib/rpg/village";
import { BC, C, type PaletteTable } from "@/lib/rpg/palette";
import type { Scene } from "@/lib/rpg/score";
import type { Air, Cue, Motion } from "@/lib/rpg/sound";
import { COLD_HARM, COLD_LEAVES, Toil, goingAt } from "@/lib/rpg/toil";
import { sheltered } from "@/lib/rpg/shelter";
import { readSaved, type Keeper, type Saved } from "@/lib/rpg/saved";
import type { Cry } from "@/lib/rpg/voices";
import { roomPalette } from "@/lib/rpg/parlour";
import { paletteAt } from "@/lib/rpg/regions";
import {
  drawAreaMap,
  sheetAt,
  sheetBeside,
  sheetLight,
  WORDS,
  type MapState,
  type MarkKind,
} from "@/lib/rpg/areamap";
import {
  CAMP_POS,
  CIRCLE_POS,
  DOORWAYS,
  GRAVES_POS,
  GROVE_POS,
  HENGE_POS,
  HERMITAGE_POS,
  KEEP_GATE_Y,
  KEEP_POS,
  ROOKERY_POS,
  VILLAGE_POS,
  DEAD_WOOD_X,
  onLava,
  type Doorway,
} from "@/lib/rpg/world";

export interface InputState {
  forward: boolean;
  back: boolean;
  /** Turn. It lets go of whatever she was keeping her face to. */
  left: boolean;
  right: boolean;
  slideLeft: boolean;
  slideRight: boolean;
  boost: boolean;
  /** Edge-triggered: set on key-down, cleared once the game consumes it. */
  interact: boolean;
  /** Edge-triggered: cast the selected spell straight ahead. */
  fire: boolean;
  /** Held: the fire key is still down, and it gathers in the staff. */
  charge: boolean;
  /** Edge-triggered: off the ground. */
  jump: boolean;
  /** Edge-triggered: keep facing the foe ahead, or stop. */
  lock: boolean;
  /** Edge-triggered: opens or closes the area map. */
  toggleMap: boolean;
  /** Edge-triggered: opens or closes the list of what there is to do. */
  missions: boolean;
  /** Edge-triggered: set about something else than what the compass points to. */
  other: boolean;
  /** Edge-triggered: cast the scroll of this number, 1 to 4; 0 is none. */
  cast: number;
  /** Edge-triggered: which way to turn the map, while it is open. */
  leaf: Leaf;
  /** Begin the whole game again, asked of the map. */
  again: boolean;
}

export type Leaf = "" | "left" | "right" | "up" | "down";
const LEAVES: Readonly<Record<Leaf, readonly [right: number, up: number]>> = {
  "": [0, 0],
  left: [-1, 0],
  right: [1, 0],
  up: [0, 1],
  down: [0, -1],
};

export function emptyInput(): InputState {
  return {
    forward: false,
    back: false,
    left: false,
    right: false,
    slideLeft: false,
    slideRight: false,
    boost: false,
    interact: false,
    fire: false,
    charge: false,
    jump: false,
    lock: false,
    toggleMap: false,
    missions: false,
    other: false,
    cast: 0,
    leaf: "",
    again: false,
  };
}

/** How far a bolt carries, and a charge: no further, or she need never be seen. */
const BOLT_RANGE = 210;
/**
 * What a charge does, in bolts, and how that grows with it: waiting has to pay
 * better than tapping would have in the same time, all the way up, and best at
 * the end. It was 14 in 3.4 seconds, which is what tapping comes to, and it was
 * felt to be weaker, as it was: a blow jars half of it loose.
 */
export const STRIKE_HARM = 24;
const strikeHarm = (full: number) => 1 + (STRIKE_HARM - 1) * full ** 1.3;
/**
 * From what it strikes it goes on to the next, and the next, to as many as he
 * is strong enough for (leapsAt): this far at a hop when it has hardly gathered,
 * and this far at the full. Each after the first takes a share, a little less
 * at every hop. The share is small, or a charge from out of sight would be the
 * end of a whole lair that never woke.
 */
const HOP = { from: 74, to: 125 } as const;
const HOP_SHARE = 0.3;
const HOP_KEEPS = 0.92;
/** Seconds from one to the next: seen to travel, and over before they can answer. */
const HOP_TIME = 0.05;
/** A barrel this near to where it lands goes up. */
const HOP_LIGHTS = 26;
/** Gathered this far, it finds something in front of her with nothing lined up. */
const SEEKS_FROM = 0.45;

/** How much further out of line than a foe a barrel can be and still be what she meant. */
const KEG_FAVOUR = 6;

/** The staff itself, when there is no power left for a bolt. */
const SWING = {
  /** Seconds from the key: when it can meet something, and when it is done. */
  from: 0.06, to: 0.2, lasts: 0.34,
  reach: 48,
  /** Cosine of how far to either side: about sixty-five degrees. */
  wide: 0.42,
  harm: 0.8,
  /** What is no further off than this is stepped up to. */
  lunges: 74,
} as const;

/** She steps up to nothing that is further than this above her or below. */
const LUNGE_STEP = 26;

/** What lightning came to: a foe, the wyrm, or the end of its reach. */
interface Aim {
  fx: number;
  fy: number;
  foe: Foe | null;
  keg: Keg | null;
  /** A barrel in somebody's house, which is only furniture. */
  cask?: Billboard;
  /** A lamp with no light in it. */
  lamp?: Lamp;
  wyrm: boolean;
  x: number;
  y: number;
  height: number;
}
/** Lightning on its way from one to the next. */
interface Link {
  foe: Foe;
  harm: number;
  full: number;
  fromX: number;
  fromY: number;
  due: number;
}

/** The middle of a thing, wherever that is off the ground. */
const heart = (f: Foe) => ({ x: f.x, y: f.y, height: f.z + (f.elevate ?? 0) + f.height * 0.6 });
/** A lock is lost beyond this, and is looked for within the second. */
const LOCK_KEEPS = 290;
const LOCK_FINDS = 240;
const LOCK_TURN = 5.5; // rad/s

/** The world stops dead for this long when a blow lands. It is what weight is. */
const STOP = { quick: 0.022, strike: 0.06, blast: 0.075, kill: 0.07, link: 0.03, staff: 0.045, hurt: 0.1, fall: 0.22 } as const;

/** How far to one side the view stands in a fight, in world units. */
const SHOULDER = 13;

/** Shoot from sheltered ground and for this long it shelters nobody. */
const PROVOKED = 14;

/** What molten rock takes, and how often: about five seconds in it is death. */
const LAVA_HARM = 0.09;
const LAVA_EVERY = 0.42;

/** What standing on the ley gives back, in full lives a second. */
const LEY_MENDS = 0.12;
/** What a clot of dark fire takes, and what is left of that through a cloak of shade. */
const DARK_HARM = 0.15;
const SHADE = 0.4;
const REST_MENDS = 0.025;
/** Seconds of quiet before anything mends. */
const QUIET = 2.5;
/** From falling to waking at the stones. */
const FALL_TIME = 3;
/** No nearer than this to where she saved does a thing she had killed come back. */
const CAMP_CLEAR = 200;
/** How hard the storm blows at its worst, in units a second: faster than anybody runs. */
const GALE = 330;
/** How near she has to come to a blue fire to know it again. */
const FIRE_FOUND = 95;
/** Where she wakes: by the stone circle, clear of the stones, facing the road. */
const WAKING: CameraState = { x: CIRCLE_POS.x + 78, y: CIRCLE_POS.y - 96, yaw: 1.9 };

/**
 * What the Lamplighter kept, and what a charge costs whoever has it, of what it
 * did. Not a tap: at anything off that it comes back as fast as it is spent, and
 * the great ones are much the easier for it.
 */
const LAMP = "undying-lamp";
const THRIFT = 0.8;
/** What there is in the places that have to be jumped to, and what the second of them does for how fast her power comes back. */
const FEATHER = "rook-feather";
const SPLINTER = "star-splinter";
const SPARKS = 1.25;
/** What she is told of each thing that is hers for good. */
const KEEPSAKES: Readonly<Record<string, string>> = {
  [LAMP]: "YOUR LIGHTNING IS LAMPLIGHT NOW   A CHARGE COSTS LESS",
  [FEATHER]: "LIGHTER ON YOUR FEET   YOU CAN RUN FOR LONGER",
  [SPLINTER]: "THE STAFF HUMS   YOUR POWER COMES BACK FASTER",
};
/** What each of the stones gives her when it wakes, as a share of what she had. */
const BOONS = { power: 1.4, hide: 0.72, staff: 1.4 } as const;
/** What a scale off the wyrm turns of a blow, on top of that. */
const SCALE_HIDE = 0.84;
/** And how much faster she goes in the shoes the witch made. */
const STAR_SHOES = 1.28;
/** Set down among the places he has been: that there is somebody who takes gold, and that he has met her. */
const TOLD_OF_TINKER = "TOLD OF THE TINKER";
const MET_TINKER = "THE TINKER";
/** What an errand pays, in a word or two. */
const payOf = (e: Errand): string => {
  const pay = e.pays === "gold" ? `${wages(levelOfErrand(e))} GOLD` : e.pays === "life" ? "HEALING" : e.pays === "scroll" ? "A SCROLL" : "";
  return e.gives ? (pay ? `${pay} AND A GIFT` : "A GIFT") : pay;
};
/** And that there is a list of what he has been asked. */
const TOLD_OF_LIST = "TOLD OF THE LIST";
/** What it costs to jump off where there is no bottom, and what it leaves her. */
const ABYSS_HARM = 0.16;
const ABYSS_LEAVES = 0.1;
/** With the light of the sky on her, the first time she would fall she does not. */
const RISES_WITH = 0.5;
const RISES_CLEAR = 130;

/** Something she is climbing: where it is on the plane and how high its ends are; and whatever is at the top of it, if that is another place. */
interface Climb extends Rope {
  low: number;
  high: number;
  down: boolean;
  q: number;
  fromX: number;
  fromY: number;
  into?: RealmId;
}
/** The foot of the ladder in the enchanted forest. */
const LADDER_ACTOR: Actor = {
  ...LADDER_FOOT, id: "ladder-foot", sprite: ROPE, height: 0, reach: 34, label: "CLIMB THE LADDER", interaction: { kind: "ladder" },
};

/** He has run over a wild spell, and so knows what they do. */
const WILD_ONE = "wild";
/** What he is not told of until he is strong enough for it. */
const CHARGE = "charge";
const HINTS: ReadonlyArray<readonly [string, string]> = [
  ["fire", "SPACE   LOOSE A BOLT"],
  [CHARGE, "HOLD SPACE TO CHARGE   LET GO TO STRIKE"],
  ["slide", "A AND D   SLIDE OUT OF THE WAY"],
  ["lock", "Q   KEEP FACING IT UNTIL YOU TURN"],
];

/**
 * How far out the open map marks creatures. The chart is fully revealed, but
 * what is moving on it is only known where she can sense it.
 */
const MAP_MARK_RANGE = 520;
/** How near a thing has to be for its level to show: further off than any of them stirs, so there is time to think better of it. */
const LEVEL_SHOWS = 280;
/** Set down among the places she has been to, whichever part of it she comes to first. */
const HEAVENS = "THE HEAVENS";
/** And this when she first goes in at the door of the black tower, which has the same name inside and out. */
const IN_TOWER = "INSIDE THE BLACK TOWER";

/** Seconds for a leaf to swing wide, and to fall shut again. */
const DOOR_OPEN_TIME = 0.42;
const DOOR_SHUT_TIME = 0.7;
/** How far a door must have swung before she will step through it. */
const DOOR_CLEAR = 0.72;
/** Units of rope in a second. */
const CLIMBS = 62;
/** How far down a devil has him by the end of it, in pixels of him. */
const SINKS = 30;

/** How long she has to walk at the inside of a door to be let out by it. */
const PUSHES = 0.22;
/** How strong what lives in each of the lands is, from the least to the most of it. */
const RANGES = Object.fromEntries(
  (Object.keys(LAND_NAMES) as Land[]).map((land) => {
    const all = Object.entries(HOMES).filter(([, h]) => whichRealm(h.x) === null && landAt(h.x, h.y) === land).map(([pack]) => LEVELS[pack]);
    return [land, [Math.min(...all), Math.max(...all)]];
  }),
) as unknown as Readonly<Record<Land, readonly [number, number]>>;
/** The squares a realm's plan is drawn in. */
const PLAN_CELL = 32;
/** How far to either side of her goes on to a map she is making as she goes. */
const WALKED = 76;
/** How near she has to be to a locked door for it to be tried; and where in the keep that is. */
const AT_LOCK = 62;
/** What has to be woken in the chasm, in the order they can be got to. */
const CRYSTALS = ["crystal-rose", "crystal-gold", "crystal-blue"];
const CRYPT_DOOR = [612, 168] as const;
/** And the way on down out of the gaoler's hall. */
const UNDER_DOOR = [368, 840] as const;
/** How near he can come to the rocks before he is told about them, and to do something about it. */
const BY_ROCKS = 70;
/** The way into a place is not clear until this much of the time it takes to come apart. */
const ROCKS_CLEAR = 0.55;
/** A charge has to be at least this much to shift them. */
const SHIFTS_FROM = 0.45;

/** A ring of flame: a scroll's, a wild one's or a barrel's. */
interface Wave {
  x: number;
  y: number;
  /** How high the floor it is going out over is, where that is not simply the ground. */
  z?: number;
  out: number;
  reach: number;
  harm: number;
  /** Whom it has met already. */
  met: Set<string>;
  /** A barrel's goes up in a ball, which is seen for longer than it burns. */
  ball?: { age: number; lasts: number };
}

export class Game {
  /**
   * What has happened since anyone last listened. The game only says so; the
   * page plays them (sound.ts), so the engine still runs with no browser.
   */
  private cues: Cue[] = [];
  private cam: CameraState = { x: 0, y: 40, yaw: 0 };
  private t = 0;
  /** The house she is in, if she is in one. The bigger places are realms.ts. */
  private interior: Interior | null = null;
  /** Seconds she has spent walking at the inside of its door. */
  private pushing = 0;
  /** 1 on coming through into somewhere, dying away; and whether that is into the light. */
  private through = 0;
  private bright = false;
  /** Where she last came outdoors, so a building takes its ground's palette. */
  private doorstep: CameraState = { x: 0, y: 0, yaw: 0 };
  /** Blocks re-triggering the doorway you are standing in. */
  private transitionLock = false;
  /** In the air, and how; and when the key for it was last pressed. */
  private leap: Leap | null = null;
  private sprung = -1;
  /** How far out behind her the eye was, of as far as it goes, and when and where that was. */
  private readonly was: { out: number; t: number; up: string | null } = { out: 1, t: 0, up: null };
  /** How far up the picture she is drawn for it, in world units: it settles after she has landed. */
  private aloft = 0;
  /** The rope she is on, which way she is going on it, how far she has got, and where she took hold. */
  private climbing: Climb | null = null;
  /** Whether the gaoler's door has been tried and has told her so. */
  private tried = false;
  /** How far each door has swung, 0 shut to 1 wide, by doorway id. */
  private readonly doors = new Map<string, number>();

  /** This game's own flock; roam moves them, so they must not be shared. */
  private readonly denizens = makeDenizens();

  /** What hunts her, and what she has to meet it with. */
  private readonly fray = new Fray();
  private readonly mage = new Mage();
  /** The wyrm is a friend until she makes it otherwise. */
  private readonly wrath = new Wrath();
  /** The scrolls she has, and the ones she has yet to find. */
  private readonly satchel = new Satchel(() => this.mage.level);
  /** What he has been paid, and has found on the dead. A fall does not take it. */
  private gold = 0;
  /** What things let fall, and the barrels. */
  private readonly drops = new Drops();
  /** Rings of flame on their way out from where they began. */
  private waves: Wave[] = [];
  /** The lairs she has cleared at least once. */
  private readonly cleared = new Set<string>();
  /** Those he has killed before, by id: they come back when he falls, and are not worth as much again. */
  private readonly taught = new Set<string>();
  /** What people have asked of her. */
  private readonly errands = new Errands((e) => this.fits(e));
  /** What is shut to him, and what has given way. */
  private readonly gates = new Gates(() => this.mage.level, (id) => this.errands.done(id));
  /** When each of the rockfalls was blown apart, for as long as it takes. */
  private readonly breaking = new Map<GateId, number>();
  /** What he has just learnt, and where; and the level he has come to by it. */
  private gains: { x: number; y: number; z?: number; worth: number; gold?: boolean; at: number }[] = [];
  /** Lines waiting for the one after next. */
  private news: string[] = [];
  /** He has been told what he lacks for whatever he is standing at. */
  private lacking: GateId | null = null;
  /** Which of the three stones have the light back in them. */
  private readonly awake: [boolean, boolean, boolean] = [false, false, false];
  /** The last waystone she touched, which is where she wakes. */
  private waystone = WAYSTONES[0].id;
  /** What stands or lies about outdoors that she can do something with. */
  private readonly lost = [...lostThings(), CLIFF_STONE];
  private standing: Actor[];
  /** What she has set herself to do, by its id in goals.ts. */
  private goal: string | null = null;
  /** What there is to be said of her level, once nothing that matters more is being said. */
  private tidings: string | null = null;
  /** When it last went up. */
  private rose = -10;
  /** Something to do that she has just heard of and not turned to. */
  private heardOf: string | null = null;
  /** The lair that is awake, as of the last frame. */
  private stirred: string | null = null;
  /** The next line to go up, when the one that is up has had its time. */
  private next: string | null = null;
  /** She is at the keep's gate, and has been told why it is shut. */
  private refused = false;
  /** The last scroll cast: which, where and when. */
  private last: { spell: number; x: number; y: number; z?: number; at: number } = { spell: -1, x: 0, y: 0, at: -9 };
  /** When he last came by any gold. */
  private paidAt = -9;
  /** The last picked up, for the panel to point at. */
  private found = { spell: -1, at: -9 };
  /** The screen going white for an instant, dying away. */
  private flare = 0;
  /** One line at the top of the screen, up out of the way of a fight. */
  private word: { text: string; until: number } | null = null;
  /** The light has saved her once, and will not again until she has rested at a stone. */
  private risen = false;
  /** The blue fires she has come to, by id. */
  private readonly fires = new Set<string>([WAYSTONES[0].id]);
  /** She is choosing which of them to go to: how far down the list she is. */
  private journey: { at: number } | null = null;
  /** What there is to be bought is open: which of it the mark is against, and what she last said. */
  private shop: { at: number; name: string; says: string | null } | null = null;
  /** The list of what there is to do, while it is open, and which of it the mark is against. */
  private book: { of: readonly Goal[]; at: number } | null = null;
  /** What the country takes out of her, and what she has been given against it. */
  private readonly toil = new Toil();
  private readonly kit = { cloak: false, shade: false, boots: false, feather: false, ring: false };
  /** How many times as long as they did shield and freeze go on. */
  private runsOn = 1;
  /** She is standing in molten rock, and the seconds until it bites again. */
  private inLava = false;
  private sear = 0;
  /** It was the wyrm that killed her. */
  private burnt = false;
  /** The foe she is keeping her face to, by id. */
  private lock: string | null = null;
  /** Seconds the world is stopped for, when a blow lands. */
  private pause = 0;
  /** Seconds until she wakes, having fallen; 0 while she lives. */
  private down = 0;
  /** When a shield last turned a bolt of hers. */
  private baffled = -9;
  /** The last time a bolt went through somebody. */
  private missed = -9;
  /** How she is moving over the ground, smoothed: what they aim by. */
  private going = { x: 0, y: 0, stepX: 0, stepY: 0 };
  /** Seconds since anything was after her. */
  private calm = QUIET;
  /** Seconds, at its worst, until the desert sky next comes down, and how often it has. */
  private sky = 2;
  private strikes = 1;
  /** How hard the view is being shaken, dying away. */
  private jolt = 0;
  /** How far over the shoulder the view has come, in world units. */
  private aside = 0;
  /** Seconds until the shelter she shot out of is one again. */
  private provoked = 0;
  /** 1 on waking at the stones, dying away. */
  private woke = 0;
  /** Which of the fighting keys she has found. */
  private readonly learned = new Set<string>();
  /** Seconds she has spent turning by hand. */
  private turned = 0;
  /** For how long she has gone at her fastest. */
  private raced = 0;

  /** Rewritten in place each frame by refreshPanel; the dial reads it. */
  private readonly dialBlips: Blip[] = [];

  private readonly hud: HudState = {
    lifeforce: 1,
    level: 1,
    along: 0,
    risen: false,
    trail: 1,
    power: 1,
    gems: this.awake,
    place: "THE MOOR",
    carried: [],
    scrolls: this.satchel.held,
    known: 1,
    fresh: -1,
    working: [0, 0, 0, 0],
    room: 1,
    gold: 0,
    richer: false,
    cam: this.cam,
    guide: null,
    after: [],
    callers: [],
    breath: 1,
    spent: false,
    chill: 0,
    blips: this.dialBlips,
  };

  /** Where the game is written down, if it is anywhere. */
  private readonly keeper: Keeper | undefined;
  /** What the map has just told her, and until when. */
  private told: { text: string; until: number } | null = null;
  /** She has asked once to begin again, and has until then to mean it. */
  private sure = 0;
  /** Where she last wrote the game down, if no waystone has been touched since. */
  private camp: { cam: CameraState; dead: ReadonlySet<string> } | null = null;
  /** She has wiped it all out. Whoever runs this should make another. */
  over = false;

  /** True while the area map is open; the world holds still behind it. */
  private mapOpen = false;
  /** The sheet of it she has turned to. */
  private sheet: Land = "moor";
  /** The places beyond the moor she has set foot in. */
  private readonly seen = new Set<string>();

  /** Ids of items already taken and one-shot conversations already had. */
  private readonly taken = new Set<string>();
  /** Where she has walked, in what has no map, and what that comes to on one. */
  private readonly paced = { at: "", of: [] as readonly string[], rows: [] as readonly string[], been: new Map<string, Set<number>>() };
  /** What the mage is carrying. */
  private readonly carried: string[] = [];
  /** The open conversation, if any. */
  private talk: { name: string; pages: string[][]; page: number; sells?: boolean } | null = null;
  /** A transient line — "YOU TAKE THE TORC" — and when it expires. */
  private notice: { text: string; until: number } | null = null;
  private lightning: LightningState | null = null;
  /** The rest of a charge, still to land. */
  private links: Link[] = [];
  /** The staff on its way round: for how long, and whom it has met. */
  private swing: { age: number; met: Set<string> } | null = null;
  /** When lightning last left the staff. */
  private loosedAt = -9;
  private shotSeed = 0;

  /** `keeper` is where the game is written down; with none, it is not. */
  constructor(keeper?: Keeper) {
    this.keeper = keeper;
    this.standing = this.stones();
    const was = readSaved(keeper?.read() ?? null);
    if (was) this.resume(was);
  }

  /** The three stones, and the blue fires, as they are now. */
  private stones(): Actor[] {
    return [...stoneActors(this.awake), ...waystoneActors(this.waystone, this.fires.size)];
  }

  /** Everything that is to be there when she comes back. */
  private written(): Saved {
    const at = this.interior ? this.doorstep : this.cam;
    return {
      v: 2,
      at: { x: at.x, y: at.y, yaw: at.yaw },
      life: this.mage.life,
      power: this.mage.power,
      held: [...this.satchel.held],
      known: this.satchel.known,
      scrolls: this.satchel.written(),
      gold: this.gold,
      lying: this.satchel.ages(this.t),
      cleared: [...this.cleared],
      earned: this.mage.earned,
      pace: THIS_PACE,
      taught: this.fray.foes.filter((f) => this.taught.has(f.id) && !this.cleared.has(f.pack)).map((f) => f.id),
      ...this.fray.toll(),
      errands: this.errands.standing(),
      awake: [...this.awake],
      waystone: this.waystone,
      seen: [...this.seen],
      taken: [...this.taken],
      carried: [...this.carried],
      learned: [...this.learned],
      goal: this.goal ?? undefined,
      fires: [...this.fires],
      opened: this.gates.all(),
    };
  }

  private resume(was: Saved): void {
    if (WAYSTONES.some((w) => w.id === was.waystone)) this.waystone = was.waystone;
    const moved = was.v === 1 && whichRealm(was.at.x) === null;
    this.cam = moved ? this.byWaystone() : this.standingAt(was.at);
    this.transitionLock = true;
    this.mage.power = Math.max(0, Math.min(1, was.power));
    for (const [all, some] of [[this.cleared, was.cleared], [this.seen, was.seen], [this.taken, was.taken], [this.learned, was.learned]] as const) {
      for (const one of some) all.add(one);
    }
    this.carried.push(...was.carried);
    this.errands.resume(was.errands);
    this.goal = was.goal ?? null;
    // What was written before they were counted says only where else she had been.
    for (const w of WAYSTONES) {
      if (w.id === this.waystone || (was.fires ? was.fires.includes(w.id) : w.by && was.seen.includes(w.by))) this.fires.add(w.id);
    }
    const dead = new Set(was.dead);
    for (const id of was.taught ?? was.dead) this.taught.add(id);
    this.fray.resume(was.beaten, dead, this.t);
    was.awake.forEach((lit, i) => {
      if (lit && i < 3) this.awake[i] = true;
    });
    this.count();
    const { earned } = was;
    this.mage.earned = Math.max(0, earned === undefined ? this.reckon() : atThisPace(earned, was.pace ?? 1));
    // What he can read and has room for goes by that.
    this.satchel.resume(was.held, was.scrolls, was.lying, this.t);
    this.gold = Math.max(0, Math.floor(was.gold ?? 0));
    this.mage.life = Math.max(0.1, Math.min(this.mage.most(), was.life));
    this.openBehind(was);
    this.standing = this.stones();
    this.settleHere(Infinity);
    // Places have been altered since some of these were written.
    this.cam = this.standingAt({ ...unstuck(this.cam.x, this.cam.y), yaw: this.cam.yaw });
    // There is a river now where there was a field.
    if (whichRealm(this.cam.x) === null) {
      const ashore = ashoreFrom(this.cam.x, this.cam.y);
      // And good ground at the foot of the rocks is not to be found by going into them.
      this.cam = { ...this.cam, ...outOfFall(ashore, this.cam, this.blocked) };
    }
    this.camp = { cam: { x: this.cam.x, y: this.cam.y, yaw: this.cam.yaw }, dead };
    this.word = { text: moved ? "THE LAND HAS GROWN SINCE YOU SAVED" : "YOU ARE BACK WHERE YOU SAVED", until: this.t + 4 };
  }

  /**
   * Whatever has let him by is open: what was, when this was written, and what
   * there must have been a way through for him to be where he is, or to have
   * been where he has. Nobody is to wake up shut in.
   */
  private openBehind(was: Saved): void {
    for (const id of was.opened ?? []) if (id in GATES) this.gates.open(id as GateId);
    const been = [
      this.cam,
      ...WAYSTONES.filter((w) => this.fires.has(w.id)),
      ...[...this.cleared].flatMap((pack) => HOMES[pack] ?? []),
      ...PLACES_BEYOND.filter((p) => this.seen.has(p.name)),
      ...ERRANDS.filter((e) => this.errands.done(e.id)).map((e) => e.within ?? e.at),
    ];
    for (const { x, y } of been) for (const id of gatesTo(x, y)) this.gates.open(id);
    // Or he was on his way through when they came down.
    const under = whichRealm(this.cam.x) === null && fallBy(this.cam.x, this.cam.y, 0, () => true);
    if (under) this.gates.open(under.id);
  }

  /** The two things the map can be asked for: to keep her place, and to begin again. */
  private keep(save: boolean, again: boolean): void {
    const tell = (text: string, cue: Cue) => {
      this.told = { text, until: this.t + 3 };
      this.cue(cue);
    };
    if (again) {
      if (this.t < this.sure) {
        this.keeper?.write(null);
        this.over = true;
        return;
      }
      this.sure = this.t + 4;
      tell("PRESS R AGAIN TO WIPE IT ALL", "dry");
      this.told!.until = this.sure;
    } else if (save) {
      this.sure = 0;
      if (this.hunted()) {
        tell("NOT WITH SOMETHING AFTER YOU", "dry");
        return;
      }
      // She would wake in it, for ever.
      if (this.inLava) {
        tell("NOT STANDING IN FIRE", "dry");
        return;
      }
      const was = this.written();
      if (!this.keeper?.write(JSON.stringify(was))) {
        tell("IT COULD NOT BE SAVED", "dry");
        return;
      }
      this.camp = { cam: { ...was.at }, dead: new Set(was.dead) };
      tell("SAVED. YOU WILL WAKE HERE.", "take");
    }
  }

  /** Hand over the sounds due and forget them. */
  takeCues(): readonly Cue[] {
    const due = this.cues;
    if (due.length > 0) this.cues = [];
    return due;
  }

  private cue(name: Cue): void {
    // With nobody listening they must not pile up.
    if (this.cues.length < 16) this.cues.push(name);
  }

  /** Hand over what has cried out: how loud from here, and from which side. */
  takeCalls(): readonly { cry: Cry; level: number; side: number; pitch: number }[] {
    const due = this.fray.calls;
    if (due.length === 0) return [];
    const { fx, fy } = forward(this.cam.yaw);
    const heard = due.map((c) => {
      const dx = c.x - this.cam.x;
      const dy = c.y - this.cam.y;
      const d = Math.hypot(dx, dy);
      return {
        cry: c.cry,
        pitch: c.pitch,
        level: Math.max(0.35, 1 - d / 440),
        side: ((dx * fy - dy * fx) / Math.max(40, d)) * 0.7,
      };
    });
    due.length = 0;
    return heard;
  }

  /** How hard she is doing what makes a sound for as long as it lasts, to 1. */
  motion(what: Motion): number {
    if (this.down > 0) return 0;
    if (what === "glide") return this.mage.pace();
    return this.mage.charge > 0 ? 0.25 + this.mage.charge * 0.75 : 0;
  }

  /** How loud the music should be, of 1. It stands back for a death. */
  music(): number {
    return this.down > 0 ? 0.25 : 1;
  }

  /** What is going on, for whoever is choosing the music. */
  scene(): Scene {
    if (this.down <= 0) {
      if (this.wrath.angry || this.fray.dire()) return "great";
      if (this.fray.hunted()) return "fight";
    }
    if (this.interior) return "indoors";
    const { x, y } = this.cam;
    if (inForest(x, y)) return "boughs";
    return this.realm()?.id ?? (inTown(x, y, 40) || inVillageClearing(x, y) ? "town" : landAt(x, y));
  }

  /** Everything outdoors she could walk up to. */
  private within(r: Realm): Actor[] {
    // What the realm has of its own, and any waystone that is in it.
    return [...r.actors, ...this.standing.filter((a) => realmAt(a.x) === r)];
  }

  private outdoors(): Actor[] {
    return [...this.denizens, ...this.standing, LADDER_ACTOR, ...this.rocks(), ...this.lost.filter((a) => !this.taken.has(a.id))];
  }

  /** Whether that heap is still there. */
  private readonly blocked = (id: GateId): boolean => {
    const since = this.breaking.get(id);
    return !this.gates.isOpen(id) || (since !== undefined && this.t - since < BREAKS * ROCKS_CLEAR);
  };

  /** The rocks he is in front of, if he is up to shifting them. */
  private rocks(): Actor[] {
    const f = fallBy(this.cam.x, this.cam.y, BY_ROCKS, (id) => !this.gates.isOpen(id));
    if (!f || !this.gates.may(f.id)) return [];
    return [{ id: f.id, x: this.cam.x, y: this.cam.y, sprite: ROPE, height: 0, reach: 9, label: "BREAK THE ROCKS", interaction: { kind: "rocks", which: f.id } }];
  }

  /** All that is in the staff, into the heap. */
  private shift(id: GateId): void {
    const f = FALLS.find((one) => one.id === id);
    if (!f || this.gates.isOpen(id)) return;
    this.gates.open(id);
    this.breaking.set(id, this.t);
    this.lightning = { x: f.x, y: f.y, height: 34, hit: true, strength: 1, seed: ++this.shotSeed, until: this.t + 0.4 };
    this.loosedAt = this.t;
    this.flameOut(f.x, f.y, 0, 0, 1, true);
    for (const cue of ["strike", "burst", "slam"] as const) this.cue(cue);
    this.word = { text: "THE WAY THROUGH THE MOUNTAINS IS OPEN", until: this.t + 5 };
  }

  /** He is at something that is shut to him: he is told what he lacks, once, for as long as he stays there. */
  private lack(id: GateId, what: string): void {
    this.word = { text: `${what}   ${this.gates.lacks(id)}`, until: this.t + 0.6 };
    if (this.lacking !== id) this.cue("barred");
    this.lacking = id;
  }

  /** What is in the way of him, out of doors. */
  private atRocks(): void {
    const f = this.realm() || this.interior ? null : fallBy(this.cam.x, this.cam.y, BY_ROCKS, (id) => !this.gates.isOpen(id));
    if (f && !this.gates.may(f.id)) this.lack(f.id, "ROCKS BLOCK THE PASS");
    else if (this.lacking === "ridge-pass" || this.lacking === "ridge-gap") this.lacking = null;
  }

  /** Do that, and if there is anything it opens to him, say so. */
  private tellOf<T>(what: () => T): T {
    const shut = (Object.keys(GATES) as GateId[]).filter((id) => !this.gates.isOpen(id) && !this.gates.may(id));
    const came = what();
    for (const line of new Set(shut.filter((id) => this.gates.may(id)).map((id) => NEWS[id]))) this.news.push(line);
    return came;
  }

  private progress(): Progress {
    return {
      errands: this.errands, awake: this.awake, denizens: this.denizens, beaten: (pack) => this.fray.done(pack),
      seen: (place) => this.seen.has(place), taken: (id) => this.taken.has(id),
      cleared: (pack) => this.cleared.has(pack), level: this.mage.level, shut: (x, y) => this.gates.shut(x, y),
    };
  }

  /** What there is to do next, which stays so until it is done. */
  private aim(): Goal | null {
    const { x, y } = this.above();
    const goal = goalOf(this.progress(), this.goal, x, y);
    this.goal = goal?.id ?? null;
    return goal;
  }

  /** The same out of doors, by whatever has to be crossed on the way. */
  private byWay(goal: Goal): Goal {
    const by = routeTo(this.cam, goal);
    return by.length > 1 ? { ...goal, via: by[0], far: lengthOf(this.cam, by) } : goal;
  }

  /**
   * The same from inside a realm, by the realm's own measure: the thing itself
   * if it is in there with her, or whatever she has to go through next to come
   * nearer to it.
   */
  private leading(goal: Goal | null, r: Realm): Goal | null {
    if (!goal) return null;
    const real = goal.within ?? goal;
    let to = toward(r, real.x, real.y);
    let { text, high } = goal;
    if (whichRealm(real.x) !== r.id) high = 48;
    const [lockX, lockY] = CRYPT_DOOR;
    if (r.id === "keep" && to.x - r.ox < lockX && this.cam.x - r.ox > lockX && !this.taken.has("crypt-door")) {
      const key = r.actors.find((a) => a.id === "keep-key");
      if (key && !this.taken.has(key.id)) {
        to = key;
        text = "FIND THE IRON KEY";
      } else to = { x: r.ox + lockX, y: lockY };
      high = 34;
    }
    if (r.id === "chasm") {
      // Until the bridges are back there is no getting to the far side of it.
      const asleep = CRYSTALS.map((id) => r.actors.find((a) => a.id === id)).find((a) => a && !this.taken.has(a.id));
      if (asleep && whichRealm(real.x) === r.id) {
        to = asleep;
        text = "WAKE THE CRYSTALS";
      } else if (asleep) {
        const back = r.ways.find((w) => w.to.kind !== "moor" && w.to.id === "trolls");
        if (back) to = { x: (back.x0 + back.x1) / 2, y: (back.y0 + back.y1) / 2 };
      }
    }
    return { ...goal, text, x: to.x - r.ox, y: to.y, high: floorAt(to.x, to.y) + high, close: true };
  }

  /** Set about something else. */
  private turnTo(): void {
    const every = goalsFrom(this.progress(), ...this.aboveXY());
    const all = listed(every, this.mage.level, this.goal);
    // What she has only just heard of comes before the next in the list.
    const news = every.find((g) => g.id === this.heardOf && g.id !== this.goal);
    this.heardOf = null;
    if (!news && all.length < 2) return;
    this.goal = (news ?? all[(all.findIndex((g) => g.id === this.goal) + 1) % all.length]).id;
    this.cue("page");
  }

  /** Whether an errand is worth his being asked yet: it is done already, or he is up to it and can get to it. */
  private fits(e: Errand): boolean {
    const { x, y } = e.within ?? e.at;
    return met(e, this.cleared, this.carried) || (!this.busy() && mayBeAsked(levelOfErrand(e), this.mage.level) && !this.gates.shut(x, y));
  }

  /**
   * Whether he has as much in hand as anybody would trust him with. What is only to be paid for is done,
   * and what he was asked before he was up to it is not counted, or it could be all he ever had.
   */
  private busy(): boolean {
    const { level } = this.mage;
    return this.errands.open().filter((e) => !e.ready && upTo(levelOfErrand(e), level)).length >= inHandAt(level);
  }

  /** If whoever this is will have something to ask of him later on, say when. */
  private notYet(giver: string): void {
    const e = this.errands.keeps(giver);
    if (!e) return;
    const { x, y } = e.within ?? e.at;
    const from = askedFrom(levelOfErrand(e));
    if (from > this.mage.level) this.news.push(`A MISSION HERE AT LEVEL ${from}`);
    else if (this.gates.shut(x, y)) this.news.push(`A MISSION HERE LATER   ${this.gates.lacks(gatesTo(x, y)[0])}`);
    else if (this.busy()) this.news.push("A MISSION HERE ONCE YOU FINISH ONE YOU HAVE");
  }

  /** Everything there is to do, or as much as is worth his while, with the mark against what he is about. */
  private openBook(): void {
    const of = listed(goalsFrom(this.progress(), ...this.aboveXY()), this.mage.level, this.goal);
    if (of.length === 0) return;
    this.book = { of, at: Math.max(0, of.findIndex((g) => g.id === this.goal)) };
    this.mapOpen = false;
    this.mage.still();
    this.cue("map");
  }

  /** The list is open. `up` moves the mark on it, and `go` sets him about whatever that is against. */
  private lookOver(up: number, go: boolean, leave: boolean): void {
    const on = this.book!;
    this.mage.still();
    if (up !== 0) {
      on.at = (on.at - up + on.of.length) % on.of.length;
      this.cue("page");
    }
    if (!go && !leave) return;
    this.book = null;
    this.cue("map");
    if (leave) return;
    this.goal = on.of[on.at].id;
    this.heardOf = null;
    this.say("FOLLOW THE GOLD MARK");
  }

  /** What is written against each of them. */
  private bookView(): NonNullable<OverlayState["missions"]> {
    const { of, at } = this.book!;
    const [x, y] = this.aboveXY();
    const his = this.mage.level;
    const line = (g: Goal) => ({
      kind: g.kind, text: g.kind !== "mission" || !g.errand ? g.text : g.ready ? `TELL THE ${g.errand.who}` : g.errand.short,
      paces: Math.round(g.away / PACE), ready: g.ready === true, on: g.id === this.goal, level: overHim(g.level, his) ? g.level : null, odds: odds(g.level, his),
    });
    const g = of[at];
    const pay = g.errand && payOf(g.errand);
    const about =
      g.kind === "new" ? "SOMEBODY WITH A NEW MISSION" : g.kind === "hunt" ? "NOBODY ASKED   GOOD PRACTICE" : g.kind === "great" ? "ONE OF THE GREAT ONES" :
        !g.errand ? "THERE FOR THE TAKING" : g.ready ? `DONE   COLLECT ${pay}` : `FOR THE ${g.errand.who}   PAYS ${pay}`;
    const way = g.away < 60 ? "IT IS CLOSE BY." : `GO ${WORDS[headingOf(Math.atan2(g.x - x, g.y - y))]}.`;
    return { of: of.map(line), at, done: this.errands.paid(), all: ERRANDS.length, about, says: wrapText(`${g.text}. ${way}`, 220, 1) };
  }

  /** Put a line in front of the player from outside the game. */
  say(text: string): void {
    this.word = { text, until: this.t + 2.5 };
  }

  /** The sound of the place she is in. */
  air(): Air {
    const room = this.interior;
    const air = this.realm()?.air ?? "wind";
    if (!room) return air === "wind" && !daylight() ? "night" : air;
    return room.props.some((p) => p.light) ? "fire" : daylight() ? "wind" : "night";
  }

  update(dt: number, input: InputState): void {
    // A blow has just landed. Nothing is read, so nothing pressed is lost.
    if (this.pause > 0) {
      this.pause -= dt;
      return;
    }
    this.t += dt;
    this.jolt = Math.max(0, this.jolt - dt * 4);
    this.hud.trail = Math.max(this.mage.life, this.hud.trail - dt * 0.45);
    const fighting =
      !this.interior && this.down <= 0 && (this.lock !== null || this.calm < 0.8);
    this.aside += ((fighting ? SHOULDER : 0) - this.aside) * Math.min(1, dt * 5);
    if (Math.abs(this.aside) < 0.05) this.aside = 0;
    this.woke = Math.max(0, this.woke - dt * 0.8);
    this.through = Math.max(0, this.through - dt * 2.2);
    if (this.lightning && this.t >= this.lightning.until) this.lightning = null;

    const pressed = input.interact;
    input.interact = false;
    const fired = input.fire;
    input.fire = false;
    if (input.jump) this.sprung = this.t;
    input.jump = false;
    const locking = input.lock;
    input.lock = false;
    const leaf = input.leaf;
    input.leaf = "";
    const other = input.other;
    input.other = false;
    const casting = input.cast;
    input.cast = 0;
    const again = input.again;
    input.again = false;
    const listing = input.missions;
    input.missions = false;
    this.flare = Math.max(0, this.flare - dt * 3.4);
    if (this.gains.length > 0) this.gains = this.gains.filter((g) => this.t - g.at < GAIN_LASTS);

    if (this.down > 0) {
      input.toggleMap = false;
      this.down -= dt;
      this.fight(dt, false);
      if (this.down <= 0) this.wakeAtStones();
      return;
    }

    if (this.journey) {
      this.choose(LEAVES[leaf][1], pressed, input.toggleMap);
      input.toggleMap = false;
      return;
    }

    if (this.shop) {
      this.browse(LEAVES[leaf][1], pressed, input.toggleMap);
      input.toggleMap = false;
      return;
    }

    if (this.book) {
      this.lookOver(LEAVES[leaf][1], pressed, listing || input.toggleMap);
      input.toggleMap = false;
      return;
    }
    if (listing && !this.leap && !this.talk && !this.climbing) {
      this.openBook();
      return;
    }

    // The map is modal: opening it stops the world, as the spellbook does.
    // Nor can it be got out in the air.
    if (this.leap) input.toggleMap = false;
    if (input.toggleMap) {
      input.toggleMap = false;
      this.mapOpen = !this.mapOpen;
      const { x, y } = this.above();
      this.sheet = sheetAt(x, y);
      this.cue("map");
    }
    if (this.mapOpen) {
      if (other) this.turnTo();
      this.mage.still();
      const [right, up] = LEAVES[leaf];
      const next = leaf && !this.interior && !this.indoorsPlan() ? sheetBeside(this.sheet, right, up) : null;
      if (next) {
        this.sheet = next;
        this.cue("page");
      }
      this.keep(pressed, again);
      return;
    }

    // A conversation holds the world still; the same key turns the page.
    if (this.talk) {
      if (pressed) {
        this.talk.page++;
        this.cue("page");
        if (this.talk.page >= this.talk.pages.length) {
          if (this.talk.sells) this.openShop(this.talk.name);
          this.talk = null;
        }
      }
      this.mage.still();
      return;
    }

    if (this.climbing) {
      this.climb(dt);
      return;
    }

    if (other) this.turnTo();
    if (locking) this.toggleLock();
    // The arrows turn her, whatever else is going on.
    if (input.left || input.right) {
      this.lock = null;
      if ((this.turned += dt) > 0.7) this.learned.add("turn");
    }
    if (input.forward && input.boost && (this.raced += dt) > 1.5) this.learned.add("race");
    const target = this.lockedOn();
    if (target) {
      const want = Math.atan2(target.x - this.cam.x, target.y - this.cam.y);
      const off = Math.atan2(Math.sin(want - this.cam.yaw), Math.cos(want - this.cam.yaw));
      const most = LOCK_TURN * dt;
      this.cam.yaw += Math.max(-most, Math.min(most, off));
    } else {
      if (input.left) this.cam.yaw -= TURN_RATE * dt;
      if (input.right) this.cam.yaw += TURN_RATE * dt;
    }
    const across = (input.slideRight ? 1 : 0) - (input.slideLeft ? 1 : 0);
    if (across !== 0 && this.hunted()) this.learned.add("slide");

    // With something holding on to her there is no going anywhere, and the key
    // that looses lightning is what gets her out of it.
    const { grip } = this.fray;
    if (grip) {
      this.mage.still();
      this.notice = { text: "PRESS SPACE AGAIN AND AGAIN", until: this.t + 0.3 };
      if (fired && this.fray.wrench(this.t)) {
        this.jolt = 0.7;
        this.mage.mercy = Math.max(this.mage.mercy, 1);
      }
    }
    const { stepX, stepY } = this.mage;
    const wild = !this.interior && !this.realm();
    const pelted = wild ? storminess(this.cam.x, this.cam.y) : 0;
    const bound = input.forward || across !== 0;
    const boost = this.toil.step(dt, wild ? goingAt(this.cam.x, this.cam.y) : "fire", input.boost && bound, this.hunted(), this.kit);
    this.mage.drag = this.toil.drag;
    if (!grip && !this.leap && this.t - this.sprung < LEAP_EAGER) {
      this.mage.pushOff(input, across);
      this.spring();
    }
    const go = this.mage.move(dt, this.cam.yaw, { ...input, boost }, across, this.interior !== null);
    // Nobody goes far into the storm. It blows them out again.
    go.y += GALE * pelted * dt;
    if (pelted > 0.08) this.word = { text: "THE STORM TURNS YOU BACK", until: this.t + 0.5 };
    else if (!this.word || this.t >= this.word.until) {
      const text = this.toil.says(this.t);
      if (text) this.word = { text, until: this.t + 4 };
    }
    if (this.toil.bitten) this.mage.wear(COLD_HARM * dt, COLD_LEAVES);
    // She does not go through whoever is standing there, unless it is over them.
    // Before the walls and the gates, so that nobody can put her through one.
    const way = { x: this.cam.x + go.x, y: this.cam.y + go.y };
    const { x: nextX, y: nextY } = this.interior || this.leap || grip ? way : this.fray.bar(this.cam, way, this.footed(), dt);
    let moved = this.interior
      ? resolveInteriorMove(this.interior, this.cam.x, this.cam.y, nextX, nextY)
      : this.leap ? flyMove(this.cam.x, this.cam.y, nextX, nextY, this.leap.z) : resolveMove(this.cam.x, this.cam.y, nextX, nextY);
    if (this.interior) {
      const leaving = atWayOut(this.interior, moved.x, moved.y) && go.y < 0 && moved.y - nextY > -go.y * 0.5;
      this.pushing = leaving ? this.pushing + dt : 0;
      if (this.pushing > PUSHES) {
        this.leaveInterior();
        return;
      }
    } else if (!this.realm()) {
      moved = this.resolveWyrmMove(this.cam.x, this.cam.y, moved.x, moved.y);
      // A door that will not open is a wall.
      const shut = (at: number, step: number) => {
        if (Math.abs(moved.x - at) < 30 && this.cam.y <= step && moved.y > step) moved = { x: moved.x, y: step };
      };
      if (this.barred()) shut(KEEP_POS.x, KEEP_GATE_Y - 20);
      if (!this.gates.isOpen("tower")) shut(TOWER_DOORWAY.x, TOWER_DOORWAY.y - TOWER_DOORWAY.enterAt - 2);
      moved = resolveFall(this.cam.x, this.cam.y, moved.x, moved.y, this.blocked);
    }
    if (moved.x === this.cam.x && moved.y === this.cam.y) this.mage.speed = 0;
    const k = Math.min(1, dt * 9);
    this.going.x += ((moved.x - this.cam.x) / dt - this.going.x) * k;
    this.going.y += ((moved.y - this.cam.y) / dt - this.going.y) * k;
    this.going.stepX += (stepX - this.going.stepX) * k;
    this.going.stepY += (stepY - this.going.stepY) * k;
    this.cam.x = moved.x;
    this.cam.y = moved.y;

    if (this.leap) this.fly(this.leap, dt);
    else {
      // The floor comes up under her on a stair, a little after her.
      const floor = this.interior ? 0 : floorAt(this.cam.x, this.cam.y);
      this.cam.elev = floor + ((this.cam.elev ?? 0) - floor) * Math.exp(-dt * 16);
      if (Math.abs(this.cam.elev - floor) < 0.05) this.cam.elev = floor;
    }
    const up = this.leap ? clearOfGround(this.leap) : 0;
    this.aloft += (up - this.aloft) * Math.min(1, dt * (this.leap ? 22 : 13));
    if (this.aloft < 0.05) this.aloft = 0;

    this.swingDoors(dt);
    this.atRocks();
    this.settleHere(dt);
    // A doorway, and whatever burns or drowns, is on the ground.
    if (!this.leap) this.checkDoorways();
    this.findFires();
    const open = !this.interior;
    this.mage.tick(dt, open && this.onLey());
    const shot = grip ? 0 : this.mage.trigger(dt, fired, input.charge);
    if (this.mage.tooSoon && !this.learned.has("soon")) {
      this.learned.add("soon");
      this.news.push(`AT LEVEL ${CHARGES_AT} YOU CAN HOLD SPACE TO CHARGE`);
    }
    if (shot === "bolt") this.loose();
    else if (shot === "swing") this.swingStaff();
    else if (shot > 0) this.strike(shot);
    this.carry(dt);
    this.travel();
    if (casting > 0) this.cast(casting - 1);
    if (open && !this.leap) this.wade(dt);
    if (open) {
      // The last of a lair is paid for before the lair is known to be cleared.
      this.study();
      this.snatch(dt);
      this.gather();
    }
    this.spread(dt);
    if (pressed) this.tryInteract();

    this.fight(dt, true);
    roam(this.denizens, this.t, dt);
  }

  /** Off the ground. */
  private spring(): void {
    const { x, y } = this.cam;
    this.sprung = -1;
    this.leap = leapFrom(x, y, this.interior ? 0 : floorAt(x, y));
    this.learned.add("jump");
    this.inLava = false;
    this.cue("leap");
  }

  /** The up and down of it, and what is under her when she comes down. */
  private fly(leap: Leap, dt: number): void {
    const { cam } = this;
    const [floor, lid] = this.interior ? [0, Infinity] : [landingAt(cam.x, cam.y, leap.z), lidAt(cam.x, cam.y, leap.z)];
    const landed = rise(leap, dt, floor, lid);
    if (!this.interior) {
      if (!landed) {
        const off = easeOff(cam.x, cam.y, leap.z);
        const far = Math.hypot(off.x - cam.x, off.y - cam.y);
        const by = Math.min(1, (EASED * dt) / Math.max(0.01, far));
        cam.x += (off.x - cam.x) * by;
        cam.y += (off.y - cam.y) * by;
      }
      if (!landed && leap.vz < 0) leap.to ??= clearBelow(cam.x, cam.y, leap.z);
      if (leap.to && whichRealm(leap.to.x) === whichRealm(cam.x)) {
        const [dx, dy] = [leap.to.x - cam.x, leap.to.y - cam.y];
        const by = Math.min(1, (CARRIED * dt) / Math.max(0.01, Math.hypot(dx, dy)));
        Object.assign(cam, flyMove(cam.x, cam.y, cam.x + dx * by, cam.y + dy * by, leap.z));
      }
      const to = handOver(cam.x, cam.y, leap.z, landed);
      if (to) {
        Object.assign(cam, { x: to.x, y: to.y });
        leap.z = to.z;
        // Whatever she was facing is not where she has gone.
        if (!landed) this.lock = null;
      }
    }
    cam.elev = leap.z;
    if (landed && !this.interior && intoFire(cam.x, cam.y, leap.from.z)) this.fished(leap, "flame", "NOT THAT WAY   YOU ARE PUT BACK");
    else if (landed) {
      this.leap = null;
      this.cue("land");
      const fell = leap.top - leap.z;
      if (fell > 60) {
        this.jolt = Math.max(this.jolt, 0.42);
        if (!this.learned.has("drift")) this.say("A ROBE IS MOSTLY SAIL");
        this.learned.add("drift");
      }
    } else if (floor === null && leap.z < leap.from.z - BOTTOMLESS) this.fished(leap, "hurt", "THERE IS NO BOTTOM   YOU ARE PUT BACK");
  }

  /** There was no bottom to that, or there was and it was on fire. She is put back where she jumped from, and it is not free. */
  private fished(leap: Leap, cue: Cue, says: string): void {
    this.leap = null;
    this.cam = this.standingAt({ x: leap.from.x, y: leap.from.y, yaw: this.cam.yaw });
    this.mage.still();
    this.mage.wear(ABYSS_HARM, ABYSS_LEAVES);
    this.through = 1;
    this.cue(cue);
    this.say(says);
  }

  /** Take hold of a rope, at whichever end of it she is. */
  private takeRope(rope: Rope): void {
    const down = Math.abs(this.cam.y - rope.topY) < Math.abs(this.cam.y - rope.y);
    const x = rope.x + (this.realm()?.ox ?? 0);
    this.takeHold({ ...rope, x, low: floorAt(x, rope.y), high: floorAt(x, rope.topY), down });
  }

  /**
   * The ladder up into the trees, or down out of them. All of the climb is on
   * the moor, whichever end she starts from: she is only somewhere else once
   * she has her feet on the boards, and the picture is the same from both.
   */
  private takeLadder(): void {
    const r = this.realm();
    if (r) Object.assign(this.cam, onMoor(r, this.cam));
    this.takeHold({ x: LADDER.x, y: LADDER.footY, topY: LADDER.topY, low: 0, high: LADDER.high, down: r !== null, into: r ? undefined : "boughs" });
  }

  private takeHold(on: Omit<Climb, "q" | "fromX" | "fromY">): void {
    this.leap = null;
    this.climbing = { ...on, q: 0, fromX: this.cam.x, fromY: this.cam.y };
    this.lock = null;
    this.mage.still();
    this.going = { x: 0, y: 0, stepX: 0, stepY: 0 };
    this.cue("rope");
  }

  /** Up it hand over hand, or down. Nothing can be done meanwhile, and nothing can get at her. */
  private climb(dt: number): void {
    const { climbing: on } = this;
    if (!on) return;
    const { x, low, high } = on;
    const was = Math.floor(this.reaches());
    on.q = Math.min(1, on.q + dt / (0.7 + (high - low) / CLIMBS));
    if (Math.floor(this.reaches()) !== was) this.cue("rope");
    // To the rope, up it, and over the edge.
    const q = on.down ? 1 - on.q : on.q;
    const to = Math.min(1, on.q / 0.12);
    const over = Math.max(0, (q - 0.88) / 0.12);
    this.cam.x = on.fromX + (x - on.fromX) * to;
    this.cam.y = on.y + (on.topY - on.y) * over;
    if (to < 1) this.cam.y = on.fromY + (this.cam.y - on.fromY) * to;
    this.cam.elev = low + (high - low) * Math.max(0, Math.min(1, (q - 0.1) / 0.78));
    const turn = Math.atan2(Math.sin(this.cam.yaw), Math.cos(this.cam.yaw));
    this.cam.yaw = turn * Math.exp(-dt * 7);
    this.mage.tick(dt, false);
    this.settleHere(dt);
    this.fight(dt, true);
    if (on.q >= 1) {
      this.climbing = null;
      if (on.into) Object.assign(this.cam, offMoor(realm(on.into), this.cam));
      this.cam.elev = floorAt(this.cam.x, this.cam.y);
    }
  }

  /** How many times she has reached for the next of it. */
  private reaches(): number {
    const { climbing: on } = this;
    return on ? on.q * ((Math.abs(on.high - on.low) || 90) / 26) : 0;
  }

  /** Keep the camera outside the wyrm while always allowing the player to escape. */
  private resolveWyrmMove(
    fromX: number,
    fromY: number,
    toX: number,
    toY: number,
  ): { x: number; y: number } {
    const wyrm = this.wyrm();
    if (!wyrm) return { x: toX, y: toY };
    const radius = WYRM.girth;
    const radialX = fromX - wyrm.x;
    const radialY = fromY - wyrm.y;
    const fromDistance = Math.hypot(radialX, radialY);
    const moveX = toX - fromX;
    const moveY = toY - fromY;
    const toDistance = Math.hypot(toX - wyrm.x, toY - wyrm.y);

    if (toDistance >= radius) return { x: toX, y: toY };

    // A roaming wyrm can overlap the player between frames. In that case,
    // retain outward and tangential movement instead of trapping the player.
    if (fromDistance < 0.001) return { x: toX, y: toY };
    const normalX = radialX / fromDistance;
    const normalY = radialY / fromDistance;
    const inward = moveX * normalX + moveY * normalY;
    if (inward >= 0) return { x: toX, y: toY };

    return {
      x: fromX + moveX - inward * normalX,
      y: fromY + moveY - inward * normalY,
    };
  }

  /** The realm she is in, or null on the moor or in one of its houses. */
  private realm(): Realm | null {
    return this.interior ? null : realmAt(this.cam.x);
  }

  /** In a realm that has a plan of its own to be shown, and is not simply up above the moor. */
  private indoorsPlan(): Realm | null {
    const r = this.realm();
    return r && !r.over?.().mapless ? r : null;
  }

  /** Where she would be put on a map of the moor. */
  private above(): { x: number; y: number } {
    if (this.interior) return this.doorstep;
    return overhead(this.cam.x, this.cam.y);
  }

  private aboveXY(): [number, number] {
    const { x, y } = this.above();
    return [x, y];
  }

  private standingAt(cam: { x: number; y: number; yaw: number }): CameraState {
    return { x: cam.x, y: cam.y, yaw: cam.yaw, elev: floorAt(cam.x, cam.y) };
  }

  /** Whether one of the things that change a place for good has been done. */
  private readonly changed = (id: string): boolean => {
    const lamp = lampOf(id);
    if (lamp >= 0) return this.fray.lamps.all[lamp].burning;
    if (id === "under-door") return this.gates.isOpen("under");
    return id === "sky-stair" ? this.fray.done("crown") : id === "cliff-dawn" ? this.fray.done("lamplighter") : this.taken.has(id);
  };

  /** Whatever is on the move in the stone about her goes on moving. */
  private settleHere(dt: number): void {
    const r = this.realm();
    if (!r) return;
    settle(r, this.changed, dt);
    if (r.id !== "keep") return;
    this.atUnder(r);
    if (this.taken.has("crypt-door")) return;
    const far = Math.hypot(this.cam.x - r.ox - CRYPT_DOOR[0], this.cam.y - CRYPT_DOOR[1]);
    if (far > AT_LOCK * 1.5) this.tried = false;
    if (far > AT_LOCK || this.tried) return;
    this.tried = true;
    if (this.carried.includes("IRON KEY")) {
      this.taken.add("crypt-door");
      this.cue("doorOpen");
      this.say("THE IRON KEY TURNS");
    } else {
      this.cue("barred");
      this.say("LOCKED   THERE MUST BE A KEY");
    }
  }

  /** The door at the far end of the gaoler's hall. It goes up by itself, for whoever it will go up for. */
  private atUnder(r: Realm): void {
    if (this.gates.isOpen("under")) return;
    if (Math.hypot(this.cam.x - r.ox - UNDER_DOOR[0], this.cam.y - UNDER_DOOR[1]) > AT_LOCK) {
      if (this.lacking === "under") this.lacking = null;
    } else if (this.gates.may("under")) {
      this.gates.open("under");
      this.cue("doorOpen");
      this.say("THE DOOR KNOWS WHAT YOU HAVE DONE");
    } else this.lack("under", "SEALED");
  }

  /** Go through into wherever `to` comes out. */
  private pass(to: Passage): void {
    this.leap = null;
    const was = whichRealm(this.cam.x);
    if (to.flush) {
      const r = realm(to.kind === "realm" ? to.id : was!);
      const at = to.kind === "realm" ? offMoor(r, this.cam) : onMoor(r, this.cam);
      this.cam = { ...at, yaw: this.cam.yaw, elev: floorAt(at.x, at.y) };
      this.lock = null;
      this.transitionLock = true;
      this.settleHere(Infinity);
      return;
    }
    this.cam = landing(to);
    this.mage.still();
    this.going = { x: 0, y: 0, stepX: 0, stepY: 0 };
    this.lock = null;
    this.lightning = null;
    this.links = [];
    this.swing = null;
    this.inLava = false;
    this.waves = [];
    this.aside = 0;
    this.transitionLock = true;
    this.interior = null;
    this.through = 1;
    this.bright = to.kind === "realm" && to.id === "heavens";
    this.settleHere(Infinity);
    if (to.kind === "moor") {
      // It is still open behind her.
      const door = DOORWAYS.find((d) => WAYS_IN[d.site] && was !== null && Math.abs(d.x - to.x) < 60 && Math.abs(d.y - to.y) < 120);
      if (door) this.doors.set(door.id, 1);
      this.cue("doorOpen");
    } else this.cue(was === null ? "doorOpen" : "stairs");
  }

  private hunted(): boolean {
    return this.fray.hunted() || this.wrath.angry;
  }

  private wyrm(): Denizen | undefined {
    return this.denizens.find((d) => d.id === "wyrm");
  }

  /** Is she standing in the light of the leyline? */
  private onLey(): boolean {
    const r = this.realm();
    if (r) return r.ley !== undefined && Math.abs(this.cam.x - r.ox - r.ley) < 15;
    return Math.abs(this.cam.x) < 15 && this.cam.y < KEEP_POS.y - 160 && desertness(this.cam.y) < 0.5;
  }

  /** The foe she is locked on to, letting go of it if it is gone. */
  private lockedOn(): Foe | null {
    if (!this.lock) return null;
    const foe = this.fray.foes.find((f) => f.id === this.lock);
    const gone =
      !foe ||
      this.interior !== null ||
      Math.hypot(foe.x - this.cam.x, foe.y - this.cam.y) > LOCK_KEEPS;
    // With no light on him there is nothing to keep her eyes on, for as long as that is.
    if (!gone && foe.state !== "dead") return foe.faint ? null : foe;
    // One down: turn to whoever else is after her, if anyone is.
    this.lock = gone ? null : (this.nextFoe(true)?.id ?? null);
    return null;
  }

  private toggleLock(): void {
    this.lock = this.lock || this.interior ? null : (this.nextFoe(false)?.id ?? null);
    if (this.lock) this.learned.add("lock");
  }

  /** The foe most nearly in front of her and nearest; anywhere, if it hunts her. */
  private nextFoe(huntingOnly: boolean): Foe | null {
    const { fx, fy } = forward(this.cam.yaw);
    let best: Foe | null = null;
    let least = Infinity;
    for (const f of this.fray.foes) {
      if (f.state === "dead" || f.faint || (huntingOnly && !isHunting(f))) continue;
      const dx = f.x - this.cam.x;
      const dy = f.y - this.cam.y;
      const d = Math.hypot(dx, dy) || 1;
      if (d > LOCK_FINDS) continue;
      const ahead = (dx * fx + dy * fy) / d;
      if (ahead < 0.3 && !isHunting(f)) continue;
      if (!this.fray.clear(f, this.cam.x, this.cam.y, (this.cam.elev ?? 0) + 18)) continue;
      const score = d * (1.7 - ahead);
      if (score < least) {
        least = score;
        best = f;
      }
    }
    return best;
  }

  /**
   * Everything after her takes its turn, and what it lands on her counts.
   * She has other coordinates in a house, so while she is in one they are told
   * she is gone, from where she went in.
   */
  private fight(dt: number, alive: boolean): void {
    this.provoked = Math.max(0, this.provoked - dt);
    const open = !this.interior;
    const at = open ? this.cam : this.doorstep;
    const { fx, fy } = forward(at.yaw);
    this.fray.against = this.mage.level;
    if (open && alive && !this.realm()) this.storm(dt, at);
    const blows = this.fray.update(dt, this.t, {
      x: at.x, y: at.y, fx, fy, vx: this.going.x, vy: this.going.y,
      stepX: this.going.stepX, stepY: this.going.stepY,
      safe: !open || !alive || this.climbing !== null || (this.provoked <= 0 && sheltered(at.x, at.y)),
      z: open ? this.footed() : 0,
    });
    const stirred = this.fray.stirred();
    const title = stirred === STRAY ? this.fray.strayed()?.title : TITLES[stirred ?? ""];
    if (title && stirred !== this.stirred) {
      // One that is a good deal more than he is had better be run from, and he had better be told.
      const its = this.fray.strayLevel();
      this.word = { text: stirred === STRAY && overHim(its, this.mage.level) ? `${title}   LEVEL ${its}` : title, until: this.t + 3 };
      this.jolt = Math.max(this.jolt, 0.5);
    }
    this.stirred = stirred;
    for (const m of this.fray.marks) {
      if (m.what === "slam" && m.at === this.t) {
        this.jolt = Math.max(this.jolt, 0.9 - Math.hypot(m.x - at.x, m.y - at.y) / 200);
      }
    }
    if (open && alive) {
      for (const b of blows) {
        if (!this.mage.struck(b.harm * (b.fire ? this.mage.gifts.shade : 1), this.cam.x - b.fromX, this.cam.y - b.fromY)) continue;
        if (b.drains) this.mage.power = Math.max(0, this.mage.power - b.drains);
        this.pause = STOP.hurt;
        this.jolt = 1;
        if (this.mage.life <= 0) {
          this.fall();
          break;
        }
      }
    }
    this.burn(dt, open && !this.realm() && alive && this.down <= 0);
    if (alive && this.down <= 0) {
      this.calm = this.hunted() ? 0 : this.calm + dt;
      if (this.calm > QUIET && !this.toil.bitten && !this.toil.parched) {
        const well = !open || this.onLey() || sheltered(this.cam.x, this.cam.y) || this.awake.every(Boolean);
        this.mage.mend((well ? LEY_MENDS : REST_MENDS) * dt);
      }
    }
    for (const list of [this.fray.cues, this.mage.cues, this.wrath.cues]) {
      for (const cue of list) this.cue(cue);
      list.length = 0;
    }
  }

  /**
   * The sky coming down on the desert. Some of it is meant for her, and falls
   * where she will be if she goes on as she is going; the rest falls about her,
   * where it can be seen. Every one of them is a ring on the ground first.
   */
  private storm(dt: number, at: { x: number; y: number }): void {
    const hard = fury(at.x, at.y, this.t);
    if (hard < 0.15) return;
    // With something after her as well, there is enough to look out for.
    this.sky -= dt * hard * (this.calm < 0.8 ? 0.55 : 1);
    if (this.sky > 0) return;
    const n = this.strikes++;
    const roll = (which: number) => hash(n * 13 + which, 77) / 1000;
    this.sky = 0.28 + roll(0) * 0.4;
    const hers = n % 6 === 0;
    const lasts = hers ? 1.7 : 1.4;
    let x: number;
    let y: number;
    if (hers) {
      x = at.x + this.going.x * lasts * 0.85 + (roll(1) - 0.5) * 34;
      y = at.y + this.going.y * lasts * 0.85 + (roll(2) - 0.5) * 34;
    } else {
      const a = this.cam.yaw + (roll(3) - 0.5) * 2;
      const far = 90 + roll(4) * 330;
      x = at.x + Math.sin(a) * far;
      y = at.y + Math.cos(a) * far;
    }
    if (sheltered(x, y)) return;
    this.fray.falls.push({
      what: "fire", x, y, wide: 25, age: 0, lasts, harm: DARK_HARM, burns: 3 + roll(5) * 3,
      fromX: x + 60 + roll(6) * 40, fromY: y + (roll(7) - 0.5) * 90, fromZ: 230,
    });
  }

  /** Read a scroll. One that would be wasted is not spent. */
  private cast(which: number): void {
    const spell = SPELLS[which];
    if (!spell || which >= this.satchel.known || this.t - this.last.at < 0.35) return;
    const open = !this.interior;
    const { id, name } = spell;
    const no =
      this.satchel.count(id) === 0
        ? `YOU HAVE NO ${name} SCROLL`
        : id === "mend"
          ? this.mage.life > 0.995 && "YOU ARE NOT HURT"
          : !open
            ? `${name} IS NOT FOR SOMEBODY'S HOUSE`
            : ((id === "ward" && this.mage.ward > 1.5) || (id === "hush" && this.fray.hush > 1.5)) &&
              `${name} IS STILL WORKING`;
    if (no) {
      this.cue("dry");
      this.say(no);
      return;
    }
    this.satchel.spend(id);
    this.last = { spell: which, x: this.cam.x, y: this.cam.y, z: this.stands(), at: this.t };
    this.word = null;
    this.cue(id);
    if (id === "mend") this.mage.heal();
    else if (id === "ward") this.mage.ward = WARD_TIME * this.runsOn;
    else if (id === "hush") this.fray.still(this.cam.x, this.cam.y, HUSH_REACH, HUSH_TIME * this.runsOn, this.t);
    else this.flameOut(this.cam.x, this.cam.y, BLAST_REACH, BLAST_HARM, 1);
  }

  /** What a foe takes her height to be. A hop is not a way out from under a blow; a long way up in the air is. */
  private footed(): number {
    const { leap } = this;
    if (!leap) return this.cam.elev ?? 0;
    const floor = landingAt(this.cam.x, this.cam.y, leap.z) ?? leap.from.z;
    return leap.z - floor < 40 ? floor : leap.z;
  }

  /** The height of the floor she is on, in the places that have more than one. */
  private stands(): number | undefined {
    return this.realm() ? this.cam.elev : undefined;
  }

  /** A ring of flame sets out. `force` is how much of the screen it shakes. */
  private flameOut(x: number, y: number, reach: number, harm: number, force: number, ball = false): void {
    this.waves.push({ x, y, z: realmAt(x) ? floorAt(x, y) : undefined, out: 0, reach, harm, met: new Set(), ball: ball ? { age: 0, lasts: 0.6 } : undefined });
    this.pause = Math.max(this.pause, STOP.blast * force);
    this.jolt = Math.max(this.jolt, force);
    this.flare = Math.max(this.flare, force * force);
  }

  /** They go on out, through everything. */
  private spread(dt: number): void {
    const wyrm = this.wyrm();
    for (const w of this.waves) {
      if (w.ball) w.ball.age += dt;
      if (w.out >= w.reach) continue;
      w.out = Math.min(w.reach, w.out + BLAST_SPEED * dt);
      if (this.fray.sweep(w.x, w.y, w.out, w.met, (d) => w.harm * (1 - (BLAST_FADES * d) / w.reach), this.t) > 0 && sheltered(w.x, w.y)) {
        this.provoked = PROVOKED;
      }
      this.drops.light(w.x, w.y, w.out, this.t);
      const away = wyrm ? Math.hypot(wyrm.x - w.x, wyrm.y - w.y) : Infinity;
      if (away <= w.out && !this.wrath.angry) this.wrath.rouse();
    }
    this.waves = this.waves.filter((w) => (w.ball ? w.ball.age < w.ball.lasts : w.out < w.reach));
    if (this.interior) return;
    for (const keg of this.drops.due(this.t, this.cam.x, this.cam.y)) this.burst(keg);
  }

  /** A barrel goes up. */
  private burst(keg: Keg): void {
    this.drops.burst(keg, this.mage.life, this.t);
    this.cue("burst");
    const near = Math.max(0, 1 - Math.hypot(keg.x - this.cam.x, keg.y - this.cam.y) / 260);
    this.flameOut(keg.x, keg.y, KEG.reach, KEG.harm, 0.3 + near * 0.3, true);
  }

  /** A barrel under a roof: it goes up as well, and hurts nobody's things but itself. */
  private breakCask(cask: Billboard): void {
    if (!this.interior) return;
    // A room is shared by every game there is, so it is a copy that loses it.
    this.interior = { ...this.interior, props: this.interior.props.filter((p) => p !== cask) };
    this.cue("burst");
    this.flameOut(cask.x, cask.y, 0, 0, 0.5, true);
  }

  /** So much gold, and where he came by it. */
  private grow(worth: number, x: number, y: number, z?: number): void {
    this.gold += worth;
    this.paidAt = this.t;
    this.gains.push({ x, y, z, worth, gold: true, at: this.t });
    // The first time there is anything he could have for it, he is told where.
    if (this.gold < WARES[0].price || this.seen.has(TOLD_OF_TINKER)) return;
    this.seen.add(TOLD_OF_TINKER);
    this.news.push("THE TINKER BY THE TOWN GATE TAKES GOLD");
  }

  /** Gold comes to him, and is seen to off his left shoulder, where there is nothing in front of it. */
  private pocket(worth: number): void {
    const { fx, fy } = forward(this.cam.yaw);
    this.grow(worth, this.cam.x + fx * 40 - fy * 26, this.cam.y + fy * 40 + fx * 26, this.stands());
    this.cue("coins");
  }

  /** What she has run over does what it does, there and then. */
  private snatch(dt: number): void {
    const more = this.fray.foes.some(isHunting);
    for (const f of this.fray.slain) {
      const stale = this.cleared.has(f.pack);
      const scroll = this.drops.slain(f, stale, stale || this.taught.has(f.id), more, this.mage.life, (s) => this.satchel.reads(s), this.cam, this.t);
      // Not until now, or the first time would be taken for the second. There is always another stray.
      if (!f.lone) this.taught.add(f.id);
      if (!scroll) continue;
      // A little to one side, or it would lie on top of what else there was.
      const at = clearOf(f.x, f.y, this.cam);
      const by = clearOf(at.x + 14, at.y, at);
      this.satchel.lay(scroll, by.x, by.y);
    }
    this.fray.slain.length = 0;
    const most = this.mage.most();
    const room = this.mage.life < most - 0.015;
    if (!room && !this.word && this.drops.heartAt(this.cam.x, this.cam.y, this.t)) this.say(`NO MORE LIFE TO BE HAD AT LEVEL ${this.mage.level}`);
    // Hearts wait for the end of it, or a fight is won with less of him spent on it.
    this.drops.comeTo(this.cam.x, this.cam.y, room && !this.hunted(), dt, this.t);
    for (const { what, worth } of this.drops.taken(this.cam.x, this.cam.y, room, this.t)) {
      if (what === "gold") {
        this.pocket(worth);
        continue;
      }
      if (what === "heart") {
        this.mage.mend(HEART_MENDS, most);
        this.cue("heart");
        continue;
      }
      this.learned.add(WILD_ONE);
      this.last = { spell: SPELLS.findIndex((s) => s.id === what), x: this.cam.x, y: this.cam.y, z: this.stands(), at: this.t };
      this.cue(what);
      if (what === "ward") this.mage.ward = Math.max(this.mage.ward, WILD.ward * this.runsOn);
      else if (what === "hush") this.fray.still(this.cam.x, this.cam.y, HUSH_REACH, Math.max(this.fray.hush, WILD.hush * this.runsOn), this.t);
      else this.flameOut(this.cam.x, this.cam.y, WILD.reach, WILD.harm, 0.8);
    }
  }

  /** What she has killed goes to her account, by how much there was of it to be afraid of. */
  private study(): void {
    let { earned } = this.mage;
    for (const { id, x, y, z, tough, pack, lone } of this.fray.slain) {
      // There is always another stray, so they are worth no more than an old lair is.
      const stale = lone || this.cleared.has(pack) || this.taught.has(id);
      earned += tough * (stale ? STALE : 1);
      // What there is next to nothing in is not worth holding up.
      if (!stale) this.gains.push({ x, y, z, worth: tough, at: this.t });
    }
    if (earned > this.mage.earned) this.tellOf(() => this.earn(earned));
  }

  /** She has learnt by so much in all. */
  private earn(earned: number): void {
    const was = this.mage.level;
    this.mage.earned = earned;
    const { level } = this.mage;
    if (level === was) return;
    this.rose = this.t;
    this.cue("level");
    for (let i = readsAt(was); i < readsAt(level); i++) {
      // There is one to be going on with.
      this.satchel.give(SPELLS[i].id);
      this.found = { spell: i, at: this.t };
      this.news.push(`NEW SPELL   PRESS ${i + 1} FOR ${SPELLS[i].name}`);
    }
    if (roomAt(level) > roomAt(was)) this.news.push(`YOU HAVE ROOM FOR ${this.satchel.room} OF EACH SCROLL NOW`);
    this.news.push(...learntBetween(was, level));
    this.tidings = was === 1 ? `LEVEL ${level}   HEARTS CAN TAKE YOU FURTHER PAST FULL` : `YOU ARE LEVEL ${level}`;
  }

  /** What it would all have come to, for a game written down before it was kept. */
  private reckon(): number {
    const fought = this.fray.foes.reduce((all, f) => all + (this.cleared.has(f.pack) ? f.tough : 0), 0);
    return Array.from({ length: this.errands.paid() }).reduce<number>(withErrand, fought);
  }

  /** Whether she can tell what level one of them is. */
  private plain(f: Foe): boolean {
    if (f.faint || Math.hypot(f.x - this.cam.x, f.y - this.cam.y) > LEVEL_SHOWS) return false;
    // One that passes for a statue, or is under the sand, is not given away.
    return isHunting(f) || f.id === this.lock || (f.kind !== "gargoyle" && f.kind !== "devil");
  }

  /** Pick up any scroll she is walking over, and see what bands there is an end of. */
  private gather(): void {
    for (const e of this.fray.ended) {
      if (e.pack === STRAY) {
        this.say(`${this.fray.strayed()?.name ?? "IT"} IS DEAD`);
        continue;
      }
      this.cleared.add(e.pack);
      this.say(e.pack === "gate" ? "THE GATE IS OPEN" : "ALL IS QUIET");
      if (TITLES[e.pack]) this.next = `${TITLES[e.pack]} IS DEAD${WITH_THEM_GONE[e.pack] ?? ""}`;
      // Up is the way to go now, unless it is the egg she came for.
      if (e.pack === "crown" && this.goal !== "egg" && !this.errands.heard("coal")) this.goal = "coal";
      this.take(null);
    }
    this.fray.ended.length = 0;
    const found = this.satchel.gather(this.cam.x, this.cam.y, this.t);
    if (!found) return;
    const at = SPELLS.findIndex((s) => s.id === found.spell);
    const { name } = SPELLS[at];
    if (!found.took) {
      if (!this.word) this.say(`NO ROOM FOR ANOTHER ${name} SCROLL`);
      return;
    }
    this.found = { spell: at, at: this.t };
    this.cue("scroll");
    this.word = { text: `${name} SCROLL   PRESS ${at + 1} TO USE IT`, until: this.t + 3.5 };
  }

  private fall(): void {
    if (this.errands.done("coal") && !this.risen) {
      // Not this time.
      this.risen = true;
      this.mage.life = RISES_WITH;
      this.mage.mercy = 1.6;
      this.fray.shove(this.cam.x, this.cam.y, RISES_CLEAR);
      this.flare = 1;
      this.cue("bless");
      this.word = { text: "THE LIGHT WILL NOT LET YOU FALL", until: this.t + 3 };
      return;
    }
    this.down = FALL_TIME;
    this.pause = STOP.fall;
    this.lock = null;
    this.notice = null;
  }

  /** Molten rock, if she has gone out on it. */
  private wade(dt: number): void {
    const { x, y } = this.cam;
    const r = this.realm();
    // The moor's sort is worked out from where it is, and the realms are not on it.
    const molten = r ? r.chamber.skin[r.chamber.at(x - r.ox, y)] === LAVA : !this.kit.boots && onLava(x, y);
    this.inLava = this.down <= 0 && molten;
    this.sear = Math.max(0, this.sear - dt);
    if (!this.inLava) return;
    // It mends nothing while it burns.
    this.calm = Math.min(this.calm, 0.8);
    this.word = { text: "THE GROUND IS BURNING YOU", until: this.t + 0.5 };
    if (this.sear > 0) return;
    this.sear = LAVA_EVERY;
    if (!this.mage.singed(LAVA_HARM)) return;
    this.cue("flame");
    this.jolt = Math.max(this.jolt, 0.35);
    if (this.mage.life <= 0) this.fall();
  }

  /** The wyrm's fire, if it has been given a reason. It stands to breathe it. */
  private burn(dt: number, here: boolean): void {
    const wyrm = this.wyrm();
    if (!wyrm) return;
    wyrm.held = this.wrath.angry;
    const harm = this.wrath.update(dt, wyrm.x, wyrm.y, { x: this.cam.x, y: this.cam.y, gone: !here });
    if (this.wrath.mood === "roused") this.jolt = Math.max(this.jolt, 0.4);
    if (harm <= 0 || !this.mage.scorched(harm)) return;
    this.jolt = Math.max(this.jolt, 0.7);
    if (this.mage.life <= 0) {
      this.fall();
      this.burnt = true;
    }
  }

  /** Beside the last waystone she touched. */
  private byWaystone(): CameraState {
    const way = WAYSTONES.find((w) => w.id === this.waystone);
    return this.standingAt(way && way !== WAYSTONES[0] ? { x: way.x + 14, y: way.y - 26, yaw: 0 } : WAKING);
  }

  /** The stones take her back, and the moor is as it was. */
  private wakeAtStones(): void {
    this.leap = null;
    this.aloft = 0;
    this.down = 0;
    this.interior = null;
    this.talk = null;
    this.mapOpen = false;
    this.transitionLock = false;
    this.lightning = null;
    this.links = [];
    this.swing = null;
    this.inLava = false;
    this.cam = this.camp ? this.standingAt(this.camp.cam) : this.byWaystone();
    this.settleHere(Infinity);
    this.mage.restore();
    this.toil.rest();
    this.journey = null;
    this.shop = null;
    this.book = null;
    this.risen = false;
    // What she had cleared from about where she wakes does not wake with her.
    if (this.camp) this.fray.resume([], this.fray.near(this.cam.x, this.cam.y, CAMP_CLEAR, this.camp.dead), this.t);
    else this.fray.restore();
    // Gold he had not got to yet comes with him: there will not be as much on whoever it was next time.
    const won = this.drops.gold();
    this.drops.restore();
    if (won) this.pocket(won);
    this.waves = [];
    this.word = null;
    this.wrath.soothe();
    this.calm = QUIET;
    this.provoked = 0;
    this.jolt = 0;
    this.woke = 1;
    this.cue("bless");
    this.notice = {
      text: this.burnt
        ? "THE STONES CALL YOU BACK. THE WYRM HAS FORGIVEN YOU. DO NOT DO THAT AGAIN."
        : this.fray.anyDone()
          ? "THE STONES CALL YOU BACK. WHAT GUARDED THE GATE AND THE STONES IS GONE FOR GOOD. THE REST IS NOT."
          : "THE STONES CALL YOU BACK. THE MOOR HAS FORGOTTEN YOU, AND ALL YOU DID TO IT.",
      until: this.t + 5,
    };
    this.burnt = false;
  }

  /**
   * What lightning sent the way she faces would come to within `reach`. It
   * goes by what is lined up on the screen (`bearingOf`), and of a foe and a
   * barrel to whichever is more nearly so, leaning to a barrel that would take
   * the foe with it.
   */
  private along(reach: number): Aim {
    // Locked on, it goes to the foe itself, if she has come most of the way
    // round to it: she may still be turning.
    const at = this.lockedOn();
    let yaw = this.cam.yaw;
    if (at) {
      const to = Math.atan2(at.x - this.cam.x, at.y - this.cam.y);
      if (Math.cos(to - yaw) > 0.7) yaw = to;
    }
    const { fx, fy } = forward(yaw);
    const room = this.interior;
    const r = this.realm();
    const up = (this.cam.elev ?? 0) + 18;
    const range = room ? interiorRayRange(room, this.cam.x, this.cam.y, this.cam.yaw, reach)
      : r ? reach * Math.max(0.1, r.chamber.sight(this.cam.x - r.ox, this.cam.y, up, this.cam.x - r.ox + fx * reach, this.cam.y + fy * reach, up))
      : reach;
    const open = !room;
    const wyrm = open && !r ? this.wyrmAlong(fx, fy, range) : null;
    // Turned to face a foe, its own line is the only one there is.
    const view = { ...this.cam, aside: at && yaw !== this.cam.yaw ? 0 : this.aside };
    const till = wyrm ? wyrm.along : range;
    // Where there are walls, whether one is in the way is asked of each of them.
    const met = open ? this.fray.aimed(view, fx, fy, r ? reach : till, up) : null;
    const foe = met?.foe ?? null;
    // Locked on, a barrel off to the side is not what she is shooting at.
    const cask = open && !r && !(foe && foe === at) ? this.drops.aimed(view, fx, fy, till) : null;
    if (cask) {
      const { keg } = cask;
      // If it would take the foe with it, there is no choosing wrongly.
      const both = met !== null && Math.hypot(met.foe.x - keg.x, met.foe.y - keg.y) < KEG.reach;
      if (!met || cask.at.line < met.at.line + (both ? KEG_FAVOUR : -1)) {
        return { fx, fy, foe: null, keg, wyrm: false, x: keg.x, y: keg.y, height: keg.height * 0.6 };
      }
    }
    const lamp = r?.id === "cliff" && !(foe && foe === at) ? this.lampAlong(view, fx, fy, reach, up) : null;
    if (lamp && (!met || lamp.line < met.at.line - 1)) {
      return { fx, fy, foe: null, keg: null, lamp: lamp.lamp, wyrm: false, x: lamp.lamp.x, y: lamp.lamp.y, height: floorAt(lamp.lamp.x, lamp.lamp.y) + LAMP_HIGH * 0.74 };
    }
    if (foe) return { fx, fy, foe, keg: null, wyrm: false, ...heart(foe) };
    if (wyrm) return { fx, fy, foe, keg: null, wyrm: true, x: wyrm.x, y: wyrm.y, height: WYRM.heart };
    const inside = room?.props.find((p) => {
      if (p.sprite !== BARREL) return false;
      const { along, off } = bearingOf(this.cam, fx, fy, p.x, p.y);
      return along > 4 && along < range + 8 && off < forgives(p.height, along);
    });
    if (inside) return { fx, fy, foe, keg: null, cask: inside, wyrm: false, x: inside.x, y: inside.y, height: inside.height * 0.6 };
    return {
      fx, fy, foe, keg: null, wyrm: false,
      x: this.cam.x + fx * range,
      y: this.cam.y + fy * range,
      height: up,
    };
  }

  /** The dark lamp most nearly in the way of a bolt. */
  private lampAlong(view: CameraState, fx: number, fy: number, reach: number, up: number): { lamp: Lamp; line: number } | null {
    let best: { lamp: Lamp; line: number } | null = null;
    for (const lamp of this.fray.lamps.all) {
      if (lamp.burning) continue;
      const { along, off, line } = bearingOf(view, fx, fy, lamp.x, lamp.y);
      if (along < 4 || along > reach || off > forgives(LAMP_HIGH, along) || line >= (best?.line ?? Infinity)) continue;
      if (inSight(this.cam.x, this.cam.y, up, lamp.x, lamp.y, floorAt(lamp.x, lamp.y) + LAMP_HIGH * 0.74)) best = { lamp, line };
    }
    return best;
  }

  /** Whether that went through somebody who was not all there. */
  private wasted(at: Aim): void {
    if (at.foe || at.lamp) return;
    const through = this.fray.foes.some((f) => {
      if (!f.faint || !isHunting(f)) return false;
      const { along, off } = bearingOf({ ...this.cam, aside: this.aside }, at.fx, at.fy, f.x, f.y);
      return along > 4 && along < BOLT_RANGE && off < forgives(f.height, along);
    });
    if (through) this.missed = this.t;
  }

  /** Let go a bolt, into the first thing it meets. */
  private loose(): void {
    this.cue("bolt");
    if (this.fray.hunted()) this.learned.add("fire");
    const at = this.along(BOLT_RANGE);
    this.pierce(at);
    let outcome: Outcome | null = null;
    if (at.foe) {
      outcome = this.fray.hurt(at.foe, at.fx, at.fy, this.t);
      if (outcome === "block") this.baffled = this.t;
      this.pause = outcome === "kill" ? STOP.kill : outcome === "hit" ? STOP.quick : 0;
      this.provoke();
    } else if (at.keg) this.burst(at.keg);
    else if (at.lamp) this.fray.kindle(at.lamp);
    else if (at.cask) this.breakCask(at.cask);
    else if (at.wyrm) this.glance(at);
    this.wasted(at);
    this.loosedAt = this.t;
    this.lightning = {
      x: at.x, y: at.y, height: at.height,
      hit: outcome === "hit" || outcome === "kill" || at.keg !== null || at.cask !== undefined || at.lamp !== undefined,
      seed: ++this.shotSeed,
      until: this.t + 0.15,
    };
  }

  /** Any barrel standing between her and where a bolt lands goes up on its way by. */
  private pierce(at: Aim): void {
    if (this.interior || this.realm()) return;
    for (const keg of this.drops.between(this.cam.x, this.cam.y, at.x, at.y)) if (keg !== at.keg) this.burst(keg);
  }

  /**
   * Let go what has gathered in the staff. It strikes one thing with all of
   * it, and goes on from that to everything else it can get to.
   */
  private strike(full: number): void {
    this.cue(full > 0.3 ? "strike" : "bolt");
    if (full > 0.5 && this.fray.hunted()) this.learned.add("charge");
    let at = this.along(BOLT_RANGE);
    if (!at.foe && !at.keg && !at.lamp && !at.wyrm && full >= SEEKS_FROM) {
      const foe = this.inView(BOLT_RANGE);
      if (foe) at = { ...at, foe, ...heart(foe) };
    }
    this.pierce(at);
    // With nothing else in front of it but the rocks, it is the rocks.
    if (full >= SHIFTS_FROM && !at.foe && !at.keg && !at.wyrm) {
      const [heap] = this.interior || this.realm() ? [] : this.rocks();
      const f = heap && FALLS.find((one) => one.id === heap.id);
      if (f && (f.x - this.cam.x) * at.fx + (f.y - this.cam.y) * at.fy > 0) {
        this.shift(f.id);
        return;
      }
    }
    const harm = strikeHarm(full);
    let hops: Foe[] = [];
    if (at.foe || at.keg) {
      hops = this.fray.chain(at.x, at.y, at.foe?.z ?? 0, at.foe, HOP.from + (HOP.to - HOP.from) * full, leapsAt(this.mage.level));
      let from: { x: number; y: number } = at;
      let share = harm * HOP_SHARE;
      hops.forEach((foe, i) => {
        this.links.push({ foe, harm: share, full: full * 0.75, fromX: from.x, fromY: from.y, due: this.t + HOP_TIME * (i + 1) });
        share *= HOP_KEEPS;
        from = foe;
      });
      this.drops.light(at.x, at.y, HOP_LIGHTS, this.t);
    }
    if (at.foe) {
      const killed = this.fray.smite(at.foe, harm, full, at.fx, at.fy, this.t) === "kill";
      this.pause = killed ? STOP.kill : STOP.strike * full;
      this.provoke();
    } else if (at.keg) this.burst(at.keg);
    else if (at.lamp) this.fray.kindle(at.lamp);
    else if (at.cask) this.breakCask(at.cask);
    else if (at.wyrm) this.glance(at);
    this.wasted(at);
    this.jolt = Math.max(this.jolt, full * 0.9);
    if (full >= 1) this.flare = Math.max(this.flare, 0.35);
    this.loosedAt = this.t;
    this.lightning = {
      x: at.x, y: at.y, height: at.height,
      hit: at.foe !== null || at.keg !== null || at.cask !== undefined || at.lamp !== undefined,
      strength: full,
      hops: hops.map((foe, i) => ({ foe, from: this.t + HOP_TIME * (i + 1) })),
      seed: ++this.shotSeed,
      until: this.t + 0.18 + full * 0.22 + hops.length * HOP_TIME,
    };
  }

  /** The nearest thing after her that she can see, whichever way it lies. */
  private inView(reach: number): Foe | null {
    if (this.interior) return null;
    const { fx, fy } = forward(this.cam.yaw);
    const up = (this.cam.elev ?? 0) + 18;
    let best: Foe | null = null;
    let near = reach;
    for (const f of this.fray.foes) {
      if (!isHunting(f) || f.faint) continue;
      const { along, off } = bearingOf({ ...this.cam, aside: this.aside }, fx, fy, f.x, f.y);
      const d = Math.hypot(f.x - this.cam.x, f.y - this.cam.y);
      if (d >= near || along < 0 || off > along + 12 || !this.fray.clear(f, this.cam.x, this.cam.y, up)) continue;
      best = f;
      near = d;
    }
    return best;
  }

  /** Lightning goes on from one to the next, and lands as it gets there. */
  private travel(): void {
    if (this.links.length === 0) return;
    const due = this.links.filter((l) => l.due <= this.t);
    if (due.length === 0) return;
    this.links = this.links.filter((l) => l.due > this.t);
    for (const { foe, harm, full, fromX, fromY } of due) {
      this.drops.light(foe.x, foe.y, HOP_LIGHTS, this.t);
      if (foe.state === "dead") continue;
      const d = Math.hypot(foe.x - fromX, foe.y - fromY) || 1;
      const killed = this.fray.smite(foe, harm, full, (foe.x - fromX) / d, (foe.y - fromY) / d, this.t) === "kill";
      this.pause = Math.max(this.pause, killed ? STOP.link : 0);
    }
  }

  /** No power for a bolt, so it is the staff. */
  private swingStaff(): void {
    this.swing = { age: 0, met: new Set() };
    if (!this.learned.has("swing")) {
      this.learned.add("swing");
      this.say("OUT OF POWER   HIT THEM WITH THE STAFF");
    }
    if (this.interior) return;
    const { fx, fy } = forward(this.cam.yaw);
    const up = this.stands() ?? 0;
    let near = Infinity;
    let arm = 0;
    for (const f of this.fray.foes) {
      if (f.state === "dead" || f.faint) continue;
      const dx = f.x - this.cam.x;
      const dy = f.y - this.cam.y;
      const d = Math.hypot(dx, dy) || 1;
      // Not off the edge of one floor at something on another.
      if (d >= SWING.lunges || Math.abs(f.z - up) > LUNGE_STEP || !this.fray.clear(f, this.cam.x, this.cam.y, up + 18)) continue;
      if (d >= near || (dx * fx + dy * fy) / d <= SWING.wide) continue;
      near = d;
      // Only as near to a great one as the staff needs. Step after step took her
      // in under its arm, where nothing it did could touch her.
      arm = f.size > 1 ? staffMeets(f, SWING.reach) - 4 : SWING.reach * 0.8;
    }
    if (near > arm && near < SWING.lunges) this.mage.lunge(this.cam.yaw);
  }

  /** The staff on its way round, and whatever it meets. */
  private carry(dt: number): void {
    const { swing } = this;
    if (!swing) return;
    swing.age += dt;
    if (swing.age >= SWING.lasts) this.swing = null;
    if (swing.age < SWING.from || swing.age > SWING.to) return;
    const { fx, fy } = forward(this.cam.yaw);
    const { x, y } = this.cam;
    const within = (bx: number, by: number) => {
      const d = Math.hypot(bx - x, by - y) || 1;
      return d < SWING.reach && ((bx - x) * fx + (by - y) * fy) / d > SWING.wide;
    };
    if (this.interior) {
      const cask = this.interior.props.find((p) => p.sprite === BARREL && within(p.x, p.y));
      if (cask) this.breakCask(cask);
      return;
    }
    const met = this.fray.bash(x, y, this.stands() ?? 0, fx, fy, SWING.reach, SWING.wide, SWING.harm, swing.met, this.t);
    if (met.length > 0) {
      this.pause = met.includes("kill") ? STOP.kill : STOP.staff;
      this.jolt = Math.max(this.jolt, 0.25);
      this.provoke();
    }
    for (const keg of this.drops.kegs) if (keg.gone === null && within(keg.x, keg.y)) this.burst(keg);
    for (const lamp of this.fray.lamps.all) if (within(lamp.x, lamp.y)) this.fray.kindle(lamp);
  }

  /** It is no use on the wyrm. That is not the same as going unnoticed. */
  private glance(at: Aim): void {
    this.fray.marks.push({ what: "block", x: at.x, y: at.y, at: this.t });
    this.cue("block");
    this.wrath.rouse();
  }

  /** She has drawn blood from sheltered ground, and it is not that for a while. */
  private provoke(): void {
    if (sheltered(this.cam.x, this.cam.y)) this.provoked = PROVOKED;
  }

  /** Where a bolt along (fx, fy) would meet the wyrm's near side, if it would. */
  private wyrmAlong(fx: number, fy: number, range: number): { x: number; y: number; along: number } | null {
    const wyrm = this.wyrm();
    if (!wyrm) return null;
    const dx = wyrm.x - this.cam.x;
    const dy = wyrm.y - this.cam.y;
    const along = dx * fx + dy * fy - WYRM.deep;
    if (along < 4 || along > range || Math.abs(dx * fy - dy * fx) > WYRM.wide) return null;
    return { x: this.cam.x + fx * along, y: this.cam.y + fy * along, along };
  }

  /** She has cleared something out, or come by something. Somebody may want to know. */
  private take(item: string | null): void {
    if (item) this.carried.push(item);
    const due = this.errands.note(this.cleared, this.carried);
    if (due) this.next = `${due.short} DONE   TELL THE ${due.who}`;
  }

  /** Reckon up what she has been given. */
  private count(): void {
    const { gifts } = this.mage;
    gifts.power = gifts.hide = gifts.staff = gifts.pace = gifts.shade = 1;
    LEY_STONES.forEach(({ boon }, i) => {
      if (this.awake[i]) gifts[boon] = BOONS[boon];
    });
    if (this.errands.done("egg")) gifts.hide *= SCALE_HIDE;
    if (this.errands.done("star")) gifts.pace = STAR_SHOES;
    if (this.errands.done("mouth")) gifts.shade = SHADE;
    this.kit.cloak = this.errands.done("road");
    this.kit.shade = this.errands.done("mouth");
    this.kit.boots = this.errands.done("raiders");
    gifts.thrift = this.taken.has(LAMP) ? THRIFT : 1;
    if (this.taken.has(SPLINTER)) gifts.power *= SPARKS;
    this.kit.feather = this.taken.has(FEATHER);
    // And what he has bought.
    this.kit.ring = this.owns("ring");
    this.drops.draws = this.owns("lodestone");
    this.drops.keeps = this.owns("jar") ? JARRED_FOR : 1;
    this.runsOn = this.owns("hourglass") ? RUNS_ON : 1;
    this.satchel.more = this.owns("satchel") ? 1 : 0;
  }

  private owns(id: WareId): boolean {
    return this.taken.has(keptAs(id));
  }

  /** Lay her hand on one of the three. */
  private touch(which: number): void {
    const stone = LEY_STONES[which];
    if (!this.fray.done(stone.keeper)) {
      this.cue("dry");
      this.say("COLD AND DARK   ITS KEEPER STILL LIVES");
      return;
    }
    this.awake[which] = true;
    this.standing = this.stones();
    this.count();
    this.mage.heal();
    this.cue("bless");
    this.flare = 0.6;
    this.jolt = Math.max(this.jolt, 0.6);
    this.word = this.next = null;
    const whole = this.awake.every(Boolean);
    this.talk = {
      name: "THE LEY",
      pages: [stone.says, ...(whole ? [ALL_AWAKE] : [])].map((l) => wrapText(l, 224, 1)),
      page: 0,
    };
    this.mage.still();
  }

  /** The actor the mage is close enough to act on, indoors or out. */
  private nearby(): Actor | null {
    if (this.climbing || this.leap) return null;
    const r = this.realm();
    const up = this.cam.elev ?? 0;
    const actors = r
      ? this.within(r).filter((a) => Math.abs((a.stands ?? 0) - up) < 44 && !this.changed(a.id))
      : this.interior
        ? this.interior.actors
        : this.outdoors();
    const actor = actorInReach(actors, this.cam.x, this.cam.y, this.taken);
    // There is no talking to it now.
    return actor?.id === "wyrm" && this.wrath.angry ? null : actor;
  }

  private tryInteract(): void {
    const actor = this.nearby();
    if (!actor?.interaction) return;
    const what = actor.interaction;
    if (what.kind === "talk" || what.kind === "bless") {
      const told = this.tellOf(() => {
        const said = this.errands.speak(actor.id, this.cleared, this.carried);
        if (said?.settles) this.earn(withErrand(this.mage.earned));
        return said;
      });
      const lines = !told ? what.lines : told.first && !told.settles ? [...what.lines, ...told.lines] : told.lines;
      this.cue(told?.settles ? "take" : what.kind);
      // What she has just been asked to do is what she is doing.
      const asked = told && (told.settles ? told.id !== told.settles.id : told.first) ? ERRANDS.find((e) => e.id === told.id) : undefined;
      // Unless it is more than he is up to yet, when there is time enough for it.
      const early = asked !== undefined && !upTo(levelOfErrand(asked), this.mage.level);
      if (asked && !early) this.goal = asked.id;
      if (actor.id === CLIFF_STONE.id) this.goal = "cliff";
      // Somebody still waiting on an errand talks of nothing else.
      const news = lines !== told?.lines && TELL_OF_TOWER.has(actor.id) && !this.seen.has(TOLD_OF_TOWER);
      if (news) {
        this.seen.add(TOLD_OF_TOWER);
        this.heardOf = "tower";
      }
      this.talk = { name: what.name, pages: lines.map((line) => wrapText(line, 224, 1)), page: 0 };
      this.mage.still();
      if (what.kind === "bless") this.mage.heal();
      if (told?.settles) {
        this.next = this.settleUp(told.settles, actor);
        const { item } = told.settles;
        if (item) this.carried.splice(this.carried.indexOf(item), 1);
        this.count();
      } else if (told?.first && !early) this.next = "FOLLOW THE GOLD MARK";
      else if (news && !this.gates.isOpen("tower") && !this.gates.may("tower")) {
        this.next = "THE BLACK TOWER IS SEALED";
        this.news.push(this.gates.lacks("tower"));
      } else if (news && goalsFrom(this.progress(), ...this.aboveXY()).some((o) => o.id === "tower")) this.next = "PRESS G TO MAKE FOR THE BLACK TOWER";
      if (early) this.news.push(`THAT IS A LEVEL ${levelOfErrand(asked)} MISSION   YOU ARE LEVEL ${this.mage.level}`);
      if (asked && !this.seen.has(TOLD_OF_LIST)) {
        this.seen.add(TOLD_OF_LIST);
        this.news.push("J LISTS YOUR MISSIONS");
      }
      this.notYet(actor.id);
    } else if (what.kind === "pickup" && what.kept && !this.fray.done(what.kept)) {
      this.cue("dry");
      this.say(`NOT WHILE ${TITLES[what.kept]} LIVES`);
    } else if (what.kind === "pickup") {
      this.taken.add(actor.id);
      this.cue("take");
      this.notice = { text: what.onTake, until: this.t + 3.5 };
      const keeps = KEEPSAKES[actor.id];
      if (keeps) {
        // It is for keeping, and not for carrying to anybody.
        this.count();
        this.mage.heal();
        this.flare = 0.8;
        this.cue("bless");
        this.next = keeps;
      } else if (what.gold) {
        this.grow(what.gold, actor.x, actor.y, actor.stands);
        this.next = `${what.gold} GOLD`;
      } else this.take(what.item);
    } else if (what.kind === "climb") {
      const rope = this.realm()?.ropes[what.rope];
      if (rope) this.takeRope(rope);
    } else if (what.kind === "ladder") {
      this.takeLadder();
    } else if (what.kind === "wake") {
      this.taken.add(actor.id);
      this.cue("wake");
      this.jolt = Math.max(this.jolt, 0.5);
      this.flare = Math.max(this.flare, 0.5);
      this.notice = { text: what.says, until: this.t + 3.5 };
    } else if (what.kind === "lamp") {
      this.fray.kindle(this.fray.lamps.all[what.which]);
    } else if (what.kind === "rocks") {
      this.shift(what.which);
    } else if (what.kind === "stone") {
      this.touch(what.which);
    } else if (what.kind === "waystone") {
      this.waystone = actor.id;
      this.risen = false;
      this.camp = null;
      this.standing = this.stones();
      this.cue("bless");
      this.mage.heal();
      this.say("YOU WILL WAKE HERE IF YOU FALL");
    } else if (what.kind === "shop") {
      if (this.hunted()) {
        this.cue("dry");
        this.say("NOT WITH SOMETHING AFTER YOU");
        return;
      }
      this.mage.still();
      this.notice = null;
      if (this.seen.has(MET_TINKER)) {
        this.openShop(what.name);
        return;
      }
      this.seen.add(MET_TINKER).add(TOLD_OF_TINKER);
      this.cue("talk");
      this.talk = { name: what.name, pages: what.lines.map((line) => wrapText(line, 224, 1)), page: 0, sells: true };
    } else if (what.kind === "travel") {
      if (this.hunted()) {
        this.cue("dry");
        this.say("NOT WITH SOMETHING AFTER YOU");
        return;
      }
      this.cue("map");
      this.mage.still();
      this.notice = null;
      this.journey = { at: 0 };
    } else {
      this.leaveInterior();
    }
  }

  /**
   * What he is paid for an errand, done for `by`. It gives back what he is told
   * of it. Only those who pay in life mend him.
   */
  private settleUp(e: Errand, by: Actor): string | null {
    const spell = e.pays === "scroll" ? this.satchel.giveBest() : null;
    let told: string | null = null;
    if (spell) {
      const i = SPELLS.findIndex((s) => s.id === spell);
      this.found = { spell: i, at: this.t };
      told = `A ${SPELLS[i].name} SCROLL   PRESS ${i + 1} TO USE IT`;
    } else if (e.pays === "life") {
      this.mage.heal();
      this.mage.mend(Infinity, this.mage.most());
      told = "WHOLE AGAIN, AND MORE";
    } else if (e.pays) {
      // Or he has no room for another scroll of any kind.
      const gold = wages(levelOfErrand(e));
      this.grow(gold, by.x, by.y, by.stands);
      told = `${gold} GOLD`;
    }
    if (!e.gives) return told;
    if (told) this.news.unshift(told);
    return e.gives;
  }

  /** She has only to come to one of the blue fires to be able to come back to it. */
  private findFires(): void {
    if (this.interior) return;
    const near = WAYSTONES.find((w) => !this.fires.has(w.id) && Math.hypot(w.x - this.cam.x, w.y - this.cam.y) < FIRE_FOUND);
    if (!near) return;
    this.fires.add(near.id);
    this.standing = this.stones();
    this.cue("wake");
    this.say("A BLUE FIRE   YOU CAN TRAVEL BACK HERE");
  }

  /** The blue fires she could go to from this one, in the order they are always in. */
  private others(): readonly Waystone[] {
    return WAYSTONES.filter((w) => w.id !== this.waystone && this.fires.has(w.id));
  }

  /** The list is open. `up` moves the mark on it. */
  private choose(up: number, go: boolean, stay: boolean): void {
    const all = this.others();
    const on = this.journey!;
    this.mage.still();
    if (up !== 0) {
      on.at = (on.at - up + all.length) % all.length;
      this.cue("page");
    }
    if (!go && !stay) return;
    this.journey = null;
    if (stay) {
      this.cue("map");
      return;
    }
    const to = all[on.at];
    this.waystone = to.id;
    this.risen = false;
    this.camp = null;
    this.lock = null;
    this.lightning = null;
    this.links = [];
    this.waves = [];
    this.transitionLock = true;
    this.cam = this.byWaystone();
    this.settleHere(Infinity);
    this.toil.rest();
    this.mage.heal();
    this.standing = this.stones();
    this.woke = 1;
    this.cue("bless");
    this.say(to.name);
  }

  /** What she has to sell, with the mark against the first of it that is not his. */
  private openShop(name: string): void {
    this.shop = { at: Math.max(0, WARES.findIndex((w) => !this.owns(w.id))), name, says: null };
    this.cue("map");
  }

  /** Her list is open. `up` moves the mark on it. It stays open until he has done with it. */
  private browse(up: number, buy: boolean, leave: boolean): void {
    const on = this.shop!;
    this.mage.still();
    if (leave) {
      this.shop = null;
      this.cue("map");
      return;
    }
    if (up !== 0) {
      on.at = (on.at - up + WARES.length) % WARES.length;
      on.says = null;
      this.cue("page");
    }
    if (!buy) return;
    const { id, price } = WARES[on.at];
    const short = price - this.gold;
    if (this.owns(id) || short > 0) {
      on.says = this.owns(id) ? "YOU HAVE ONE. NOBODY NEEDS TWO." : `THAT IS ${short} MORE THAN YOU HAVE. I CAN WAIT.`;
      this.cue("dry");
      return;
    }
    this.gold -= price;
    this.taken.add(keptAs(id));
    this.count();
    on.says = "DONE. IT IS YOURS, AND IT KNOWS IT.";
    this.cue("take");
  }

  /** Out of the house, on to its doorstep. */
  private leaveInterior(): void {
    this.cue("doorOpen");
    this.interior = null;
    this.pushing = 0;
    this.waves = [];
    this.cam = { ...this.doorstep };
    this.mage.still();
    this.transitionLock = true;
  }

  /** What the overlay should show this frame. */
  private overlay(): OverlayState {
    // Before anything else there may be to read: the keys are the list's.
    if (this.journey) {
      return { prompt: null, dialogue: null, choice: { title: "TRAVEL TO", of: this.others().map((w) => w.name), at: this.journey.at } };
    }
    if (this.book) return { prompt: null, dialogue: null, missions: this.bookView() };
    if (this.shop) {
      const { at, name, says } = this.shop;
      const on = WARES[at];
      return {
        prompt: null, dialogue: null,
        shop: { name, gold: this.gold, of: WARES.map((w) => ({ ...w, his: this.owns(w.id) })), at, says: wrapText(says ?? on.does, 196, 1) },
      };
    }
    if (this.talk) {
      return {
        prompt: null,
        dialogue: {
          name: this.talk.name,
          lines: this.talk.pages[this.talk.page] ?? [],
          more: this.talk.page < this.talk.pages.length - 1,
        },
      };
    }
    if (this.notice && this.t < this.notice.until) {
      // Notices go in the wrapped window, not the one-line prompt — a long
      // line used to run straight off the right edge.
      return {
        prompt: null,
        dialogue: {
          name: "",
          lines: wrapText(this.notice.text, 224, 1),
          more: false,
        },
      };
    }
    if (this.down > 0) return { prompt: null, dialogue: null };
    const actor = this.nearby();
    return { prompt: actor ? `E   ${actor.label}` : null, hint: this.hint(), dialogue: null };
  }

  /** Whether it is a spell lying loose, and near. */
  private isWild(d: Drop): boolean {
    return d.what !== "heart" && d.what !== "gold" && Math.hypot(d.x - this.cam.x, d.y - this.cam.y) < 200;
  }

  /** The fighting keys, one at a time, until she has used each in earnest. */
  private hint(): string | null {
    if (this.word && this.t < this.word.until) return this.word.text;
    const other = this.next ?? this.news.shift();
    const due = other ?? this.tidings;
    if (other === undefined) this.tidings = null;
    this.next = null;
    this.word = due === null ? null : { text: due, until: this.t + 4 };
    if (this.word) return this.word.text;
    if (this.interior) return null;
    if (this.wrath.angry) return "YOU HAVE ANGERED THE WYRM";
    const loose = !this.learned.has(WILD_ONE) && this.drops.lying().some((d) => this.isWild(d)) ? "RUN OVER A LOOSE SPELL TO SET IT OFF" : null;
    if (this.fray.hunted()) {
      if (this.t - this.baffled < 3) return this.mage.level < CHARGES_AT ? "SHIELDED   SHOOT AS IT SWINGS" : "SHIELDED   CHARGE UP TO BREAK THROUGH";
      if (this.fray.stirred() === "lamplighter") {
        if (this.t - this.missed < 3) return "HE IS ONLY REAL WHERE A LAMP SHINES ON HIM";
        if (this.fray.lamps.all.every((l) => !l.burning)) return "SHOOT A LAMP TO LIGHT IT";
      }
      const next = HINTS.find(([key]) => !this.learned.has(key) && (key !== CHARGE || this.mage.level >= CHARGES_AT));
      // How to stay alive comes first.
      return next ? next[1] : loose;
    }
    if (loose) return loose;
    if (this.mage.life < 0.6 && this.calm > 0.5 && !this.onLey()) return desertness(this.cam.y) > 0.5 ? "THE OASIS WILL MEND YOU" : "THE LEYLINE WILL MEND YOU";
    if (!this.learned.has("turn")) return "ARROWS TURN   A AND D SLIDE";
    if (!this.learned.has("race")) return "HOLD SHIFT TO GO FASTER";
    if (!this.learned.has("jump")) return "F   JUMP";
    return null;
  }

  /**
   * True when the mage is standing in the mouth of a doorway, within `depth`
   * of its face. A bounded box, not a half-plane: the keep's old test was
   * "anywhere north of this line", which swallowed anyone who walked round to
   * the back of it.
   */
  private atDoor(door: Doorway, depth: number): boolean {
    return (
      Math.abs(this.cam.x - door.x) < door.halfW &&
      this.cam.y > door.y - depth &&
      this.cam.y < door.y + 6
    );
  }

  /**
   * Swing every door in the world toward where it ought to be.
   *
   * A door opens because she walked into it — there is no key for it — and
   * falls shut on its own once she is past or away. Shutting is the slower of
   * the two so that stepping back out onto a doorstep leaves the leaf standing
   * open behind you for a moment before it closes.
   *
   * Every door is shut while she is indoors, which is also what closes the one
   * she just came through: cross a threshold and it swings to behind you.
   */
  private swingDoors(dt: number): void {
    const r = this.realm();
    const outside = !this.interior && !r;
    // What hangs over a crack does not mind which side of it she is.
    const by = this.interior || (r && !r.over) ? null : this.above();
    for (const door of DOORWAYS) {
      const open = this.doors.get(door.id) ?? 0;
      const hangs = WAYS_IN[door.site]?.flush;
      let wants = hangs
        ? by !== null && Math.hypot(by.x - door.x, by.y - door.y) < door.noticeAt
        : outside && this.atDoor(door, door.noticeAt);
      if (door.site === "keep") {
        const shut = wants && this.barred();
        if (shut) {
          wants = false;
          this.word = { text: "BARRED   BOTH GUARDS MUST FALL", until: this.t + 0.6 };
          if (!this.refused) this.cue("barred");
        }
        this.refused = shut;
      }
      if (door.site === "tower" && !this.gates.isOpen("tower")) {
        if (wants && this.gates.may("tower")) {
          this.gates.open("tower");
          this.say("THE BLACK TOWER LETS YOU IN");
        } else if (wants) this.lack("tower", "SEALED");
        else if (this.lacking === "tower") this.lacking = null;
        wants = this.gates.isOpen("tower");
      }
      const next = wants
        ? Math.min(1, open + dt / DOOR_OPEN_TIME)
        : Math.max(0, open - dt / DOOR_SHUT_TIME);
      if (wants && open === 0) this.cue(hangs ? "rope" : "doorOpen");
      if (!wants && open > 0 && next <= 0 && !hangs) this.cue("doorShut");
      if (next <= 0) this.doors.delete(door.id);
      else this.doors.set(door.id, next);
    }
  }

  /** The keep's gate stays shut for as long as either of its guards stands. */
  private barred(): boolean {
    return this.fray.sealed().some(Boolean);
  }

  /** Walk through a way and she is where it goes. */
  private checkDoorways(): void {
    if (this.interior) return;
    const r = this.realm();
    if (r) {
      const way = wayAt(r, this.cam.x, this.cam.y);
      if (!way) this.transitionLock = false;
      else if (!this.transitionLock) this.pass(way.to);
      return;
    }

    const mouth = DOORWAYS.find((door) => this.atDoor(door, door.enterAt));
    if (!mouth) {
      this.transitionLock = false;
      return;
    }
    if (this.transitionLock) return;
    // The leaves have to be clear first. This is the whole sequence the doors
    // exist for: walk into it, watch it swing, then go in.
    if ((this.doors.get(mouth.id) ?? 0) < DOOR_CLEAR) return;
    // Step back out facing away from the building, clear of the threshold.
    this.doorstep = { x: mouth.x, y: mouth.doorstepY, yaw: Math.PI };
    const way = WAYS_IN[mouth.site];
    if (way) {
      this.pass(way);
      return;
    }
    const site = SITES[mouth.site];
    if (!site) return;
    this.interior = site;
    this.waves = [];
    this.links = [];
    this.cam = entryOf(site);
    this.mage.still();
    this.pushing = 0;
    this.transitionLock = true;
  }

  /** Name the ground she is standing on, for the panel caption. */
  private whereAmI(): string {
    const r = this.realm();
    if (r) {
      const name = r.name(this.cam.x - r.ox, this.cam.y);
      if (r.id === "cliff" && !this.seen.has(name)) {
        // Whoever has found the way in means to go up it.
        this.seen.add(name);
        this.goal = "cliff";
      }
      if (r.id === "tower" && !this.seen.has(IN_TOWER)) {
        // And so does whoever goes in at that door, but for one who was sent there.
        this.seen.add(IN_TOWER);
        if (!this.fray.done("crown") && !this.errands.heard("egg")) this.goal = "tower";
      }
      if (r.id === "heavens" && !this.seen.has(HEAVENS)) {
        // Nobody comes up here by chance, and there is one thing to be done here.
        this.seen.add(HEAVENS);
        if (!this.errands.heard("coal")) {
          this.goal = "coal";
          this.next = "SOMEBODY IS WAITING UP THE LONG STAIR";
        }
      }
      return name;
    }
    if (this.interior) return SITE_NAMES[this.interior.id] ?? "INDOORS";
    const near = (p: { x: number; y: number }, r: number) =>
      Math.abs(this.cam.x - p.x) < r && Math.abs(this.cam.y - p.y) < r;
    if (near(KEEP_POS, 300)) return "THE KEEP";
    if (near(VILLAGE_POS, 280)) return "THE VILLAGE";
    if (near(HENGE_POS, 260)) return "THE HENGE";
    if (near(GROVE_POS, 210)) return "THE GROVE";
    if (near(CIRCLE_POS, 160)) return "STONE CIRCLE";
    if (near(HERMITAGE_POS, 170)) return "THE HERMITAGE";
    if (near(CAMP_POS, 90)) return "GOBLIN CAMP";
    if (near(GRAVES_POS, 100)) return "THE GRAVES";
    if (near(ROOKERY_POS, 110)) return "THE ROOKERY";
    if (near(CLIFF_POS, 330)) {
      this.seen.add("THE CLIFF");
      return "THE CLIFF";
    }
    const { x, y } = this.cam;
    const place = PLACES_BEYOND.find((p) => near(p, p.r));
    if (place) {
      this.seen.add(place.name);
      return place.name;
    }
    const land = landAt(x, y);
    const way = crossingAt(x, y);
    if (way) return way.name;
    return land === "moor" && x < DEAD_WOOD_X ? "ANCIENT WOODS" : LAND_NAMES[land];
  }

  /**
   * Refresh the panel's live readouts before it is drawn. Unlike the area
   * map's marks, the dial's blips are wanted every frame — that is what makes
   * it a dial and not a chart — so they are rewritten into one array rather
   * than rebuilt, and only things within its reach are considered at all.
   */
  private refreshPanel(): void {
    this.hud.place = this.whereAmI();
    this.hud.carried = this.carried;
    this.hud.scrolls = this.satchel.held;
    this.hud.known = this.satchel.known;
    this.hud.fresh = this.t - this.found.at < 1.4 ? this.found.spell : -1;
    this.hud.working = SPELLS.map(({ id }) => (id === "ward" ? this.mage.ward / (WARD_TIME * this.runsOn) : id === "hush" ? this.fray.hush / (HUSH_TIME * this.runsOn) : 0));
    this.hud.room = this.satchel.room;
    this.hud.gold = this.gold;
    this.hud.richer = this.t - this.paidAt < 1.2;
    this.hud.lifeforce = this.mage.life;
    const { level, along } = standing(this.mage.earned);
    this.hud.level = level;
    this.hud.along = along;
    this.hud.risen = this.t - this.rose < 3;
    this.hud.power = this.mage.power;
    this.hud.breath = this.toil.breath;
    this.hud.spent = this.toil.spent;
    this.hud.chill = this.toil.chill;
    const r = this.realm();
    const place = whichRealm(this.cam.x);
    const local = <T extends { x: number }>(p: T): T => (r ? { ...p, x: p.x - r.ox } : p);
    this.hud.cam = local(this.cam);
    const goal = this.aim();
    const guide = this.interior ? null : r ? this.leading(goal, r) : goal && this.byWay(goal);
    this.hud.guide = guide && { ...guide, his: this.mage.level };
    // Whoever has something to ask or something to pay, and is not what the gold mark is over already.
    this.hud.callers = (r ? this.within(r) : this.interior ? [] : this.denizens).flatMap((d) => {
      const pays = this.errands.owes(d.id);
      if ((!pays && !this.errands.asks(d.id)) || (guide && Math.hypot(guide.x - local(d).x, guide.y - d.y) < 4)) return [];
      return [{ ...local({ x: d.x, y: d.y }), high: (r ? floorAt(d.x, d.y) : 0) + d.height + 5, pays }];
    });
    this.hud.after = this.fray.foes.filter((f) => isHunting(f) && whichRealm(f.homeX) === place).map(local);
    const blips = this.dialBlips;
    blips.length = 0;
    if (r) {
      this.hud.plan = this.planHere(r);
      for (const m of this.marksIn(r)) blips.push(m);
      return;
    }
    if (this.interior) {
      this.hud.plan = {
        rows: this.interior.plan,
        cell: CELL,
      };
      for (const a of this.interior.actors) {
        if (this.taken.has(a.id)) continue;
        blips.push({ x: a.x, y: a.y, kind: this.markOf(a) });
      }
      return;
    }
    this.hud.plan = undefined;
    const near = (x: number, y: number) =>
      Math.abs(x - this.cam.x) <= RADAR_RANGE &&
      Math.abs(y - this.cam.y) <= RADAR_RANGE;
    for (const d of this.denizens) {
      if (near(d.x, d.y)) blips.push({ x: d.x, y: d.y, kind: "friend", asks: this.errands.asks(d.id) !== null });
    }
    for (const a of [...this.standing, ...this.lost]) {
      if (a.interaction && !this.taken.has(a.id) && near(a.x, a.y)) blips.push({ x: a.x, y: a.y, kind: "item" });
    }
    if (near(LADDER_ACTOR.x, LADDER_ACTOR.y)) blips.push({ x: LADDER_ACTOR.x, y: LADDER_ACTOR.y, kind: "way" });
    const rod = this.owns("rod");
    for (const s of this.satchel.lying()) {
      if (near(s.x, s.y)) blips.push({ x: s.x, y: s.y, kind: "item" });
      else if (rod && Math.hypot(s.x - this.cam.x, s.y - this.cam.y) < DOWSES) blips.push({ x: s.x, y: s.y, kind: "item", far: true });
    }
    for (const d of this.drops.lying()) {
      if (near(d.x, d.y)) blips.push({ x: d.x, y: d.y, kind: "item" });
    }
    for (const f of this.fray.foes) {
      if (f.state === "dead" || !near(f.x, f.y)) continue;
      blips.push({ x: f.x, y: f.y, kind: "foe" });
    }
  }

  private planHere(r: Realm): { rows: readonly string[]; cell: number; leyCellX?: number } {
    const cell = r.fine ?? PLAN_CELL;
    if (r.unmapped) return { rows: this.walked(r, cell), cell };
    return { rows: planOf(r, cell), cell, leyCellX: r.ley === undefined ? undefined : Math.floor(r.ley / PLAN_CELL) };
  }

  /** As much of a plan as she has been near enough to put on it. */
  private walked(r: Realm, cell: number): readonly string[] {
    const plan = planOf(r, cell);
    const spot = `${r.id} ${Math.floor((this.cam.x - r.ox) / 16)} ${Math.floor(this.cam.y / 16)}`;
    if (this.paced.at === spot && this.paced.of === plan) return this.paced.rows;
    const far = WALKED / cell;
    const [cx, cy] = [(this.cam.x - r.ox) / cell, this.cam.y / cell];
    let been = this.paced.been.get(r.id);
    if (!been) this.paced.been.set(r.id, (been = new Set()));
    for (let y = Math.max(0, Math.floor(cy - far)); y <= Math.min(plan.length - 1, cy + far); y++) {
      for (let x = Math.max(0, Math.floor(cx - far)); x <= cx + far; x++) if (Math.hypot(x - cx, y - cy) < far) been.add(y * 512 + x);
    }
    const seen = been;
    this.paced.at = spot;
    this.paced.of = plan;
    this.paced.rows = plan.map((row, y) => [...row].map((ch, x) => (seen.has(y * 512 + x) ? ch : "?")).join(""));
    return this.paced.rows;
  }

  /** Whatever is in a realm to be marked on its plan. */
  private marksIn(r: Realm): Blip[] {
    const here = (p: { x: number; y: number }, kind: MarkKind): Blip => ({ x: p.x - r.ox, y: p.y, kind });
    return [
      ...this.within(r).filter((a) => a.interaction && !this.taken.has(a.id)).map((a) => here(a, this.markOf(a))),
      ...[...this.satchel.lying(), ...this.drops.lying()].filter((s) => whichRealm(s.x) === r.id).map((s) => here(s, "item")),
      ...this.fray.foes.filter((f) => f.state !== "dead" && whichRealm(f.homeX) === r.id).map((f) => here(f, "foe")),
    ];
  }

  /** What a thing in a room is, to the map's eye. */
  private markOf(actor: Actor): MarkKind {
    const kind = actor.interaction?.kind;
    if (kind === "pickup") return "item";
    if (kind === "exit" || kind === "ladder") return "way";
    return "friend";
  }

  /** What she is about, for the map: by the measure of `within`, if that is what is open. */
  private marked(within: Realm | null): MapState["goal"] {
    const goal = this.aim();
    if (!goal) return null;
    return { ...(within ? (this.leading(goal, within) ?? goal) : goal), shown: within !== null || !this.interior };
  }

  /**
   * Everything the open map should mark. Built here rather than every frame:
   * the map is modal, so this runs while the world is stopped and the cost is
   * paid once per keypress instead of sixty times a second.
   */
  private mapState(): MapState {
    const within = this.indoorsPlan();
    const at = within ? { x: this.cam.x - within.ox, y: this.cam.y } : this.interior ? this.cam : this.above();
    const common = {
      cam: { x: at.x, y: at.y, yaw: this.cam.yaw },
      sheet: this.sheet,
      seen: this.seen,
      told: this.told && this.t < this.told.until ? this.told.text : null,
      stones: LEY_STONES,
      awake: this.awake,
      goal: this.marked(within),
      todo: this.errands.open().map((e) => {
        // Once it is done the place to go is wherever they asked her.
        const to = (e.ready && (this.denizens.find((d) => d.id === e.giver) ?? e.home)) || e.at;
        return { id: e.id, text: e.ready ? `TELL ${e.who}` : e.short, x: to.x, y: to.y, ready: e.ready, level: e.ready ? 1 : levelOfErrand(e) };
      }),
      level: this.mage.level,
      range: RANGES[this.sheet],
      shut: new Set(FALLS.map((f) => f.id).filter((id) => !this.gates.isOpen(id))),
    };
    if (within) return { ...common, place: this.hud.place, plan: this.planHere(within), marks: this.marksIn(within) };
    if (this.interior) {
      return {
        ...common,
        place: this.hud.place,
        plan: {
          rows: this.interior.plan,
          cell: CELL,
        },
        marks: this.interior.actors
          .filter((a) => !this.taken.has(a.id))
          .map((a) => ({ x: a.x, y: a.y, kind: this.markOf(a) })),
      };
    }
    const near = (x: number, y: number) =>
      Math.hypot(x - at.x, y - at.y) <= MAP_MARK_RANGE;
    return {
      ...common,
      place: this.hud.place,
      marks: [
        ...this.denizens
          .filter((d) => near(d.x, d.y))
          .map((d) => ({ x: d.x, y: d.y, kind: "friend" as MarkKind })),
        ...this.satchel
          .lying()
          .filter((s) => near(s.x, s.y))
          .map((s) => ({ x: s.x, y: s.y, kind: "item" as MarkKind })),
        ...this.fray.foes
          .filter((f) => f.state !== "dead" && near(f.x, f.y))
          .map((f) => ({ x: f.x, y: f.y, kind: "foe" as MarkKind })),
      ],
    };
  }

  private fireView(): FightView["wyrm"] {
    const wyrm = this.wyrm();
    if (!wyrm || !this.wrath.angry) return null;
    const { mood, clock, tipX, tipY } = this.wrath;
    return { x: wyrm.x, y: wyrm.y, mood, clock, tipX, tipY };
  }

  private fightView(): FightView {
    const open = !this.interior;
    const place = whichRealm(this.cam.x);
    return {
      foes: open ? this.fray.foes.filter((f) => whichRealm(f.homeX) === place) : [],
      orbs: open ? this.fray.orbs : [],
      marks: open ? this.fray.marks : [],
      falls: open ? this.fray.falls : [],
      burns: open && place === null ? this.fray.burns : [],
      grip: open ? this.fray.grip : null,
      lock: this.lock,
      wyrm: open && place === null ? this.fireView() : null,
      seal: this.fray.sealed(),
      burning:
        open &&
        (this.inLava ||
          (place === null &&
            this.wrath.mood === "breathing" &&
            Math.hypot(this.wrath.tipX - this.cam.x, this.wrath.tipY - this.cam.y) < 26)),
      column: open ? mageColumn({ ...this.cam, aside: this.aside }) : 128,
      blinking: this.mage.mercy > 0,
      fallen: this.down > 0 ? FALL_TIME - this.down : null,
      waves: this.waves,
      pose: this.pose(),
      ward: this.mage.ward,
      gains: this.gains.map((g) => ({ ...g, age: this.t - g.at })).filter((g) => g.age < GAIN_LASTS && whichRealm(g.x) === place),
      cast: this.t - this.last.at < 1.2 ? { ...this.last, age: this.t - this.last.at } : null,
    };
  }

  /** How far each of the rockfalls has come apart. */
  private apart(): Map<string, number> {
    return new Map(this.gates.all().map((id) => [id, Math.min(1, (this.t - (this.breaking.get(id) ?? -BREAKS)) / BREAKS)]));
  }

  private pose(): HeroPose {
    const since = this.t - Math.max(this.loosedAt, this.last.at);
    return {
      charge: this.mage.charge,
      swing: this.swing ? Math.min(1, this.swing.age / SWING.lasts) : null,
      loosed: since < 0.3 ? since : null,
      pace: this.mage.pace(),
      climb: this.climbing ? this.reaches() / 2 : null,
      gilt: this.taken.has(LAMP),
      leaping: this.leap !== null,
      aloft: Math.round((this.aloft * FOCAL) / CAM_BACK),
      sunk: this.fray.grip ? Math.round((this.fray.grip.held / UNDER) * SINKS) : 0,
    };
  }

  /** The whole picture goes red with a blow, dark with a fall, and pale on waking. */
  private stain(palette: PaletteTable): PaletteTable {
    const hurt = this.down > 0 ? 0 : (this.mage.smart / 0.4) * 0.42;
    const dark = this.down > 0 ? Math.min(0.82, (FALL_TIME - this.down) / 2.4) : this.bright ? 0 : this.through;
    const pale = Math.max(this.woke * 0.8, this.bright ? this.through : 0);
    // While they are held the whole moor holds its breath.
    const cold = Math.min(1, this.fray.hush * 1.5) * 0.2;
    const hot = this.flare * 0.6;
    if (hurt <= 0 && dark <= 0 && pale <= 0 && cold <= 0 && hot <= 0) return palette;
    const to = (was: number, c: number) => {
      const w = was + ([150, 70, 232][c] - was) * cold;
      const v = w + ([255, 236, 196][c] - w) * hot;
      const a = v + ([232, 30, 34][c] - v) * hurt;
      const b = a + ([14, 12, 46][c] - a) * dark;
      return Math.round(b + ([214, 248, 255][c] - b) * pale);
    };
    // In the dark that follows a fall, the ley's own light is the last thing lit.
    return palette.map((ink, i) =>
      this.down > 0 && dark > 0 && (i === BC || i === C) ? ink : ([to(ink[0], 0), to(ink[1], 1), to(ink[2], 2)] as const),
    );
  }

  /** What is to be seen from the moor of whoever is on top of the cliff, and of the lights up there. */
  private upThere(foes: readonly Billboard[]): Billboard[] {
    if (Math.hypot(this.cam.x - CLIFF_POS.x, this.cam.y - CLIFF_POS.y) > CLIFF_CULL) return [];
    const r = realm("cliff");
    const lamps = this.fray.lamps.all.map((l) => ({ x: l.x, y: l.y, sprite: l.burning ? LAMP_LIT : LAMP_DARK, height: LAMP_HIGH, glow: false }));
    return [...lamps, ...foes.filter((f) => whichRealm(f.x) === "cliff")].map((b) => ({ ...b, ...onMoor(r, b), stands: floorAt(b.x, b.y) }));
  }

  /**
   * Where the eye is, `at` being where it would be if it took no time getting
   * there. Up and down past the side of a thing that would be all the way in and
   * all the way out again between one frame and the next. It must never be later
   * in than the wall allows, or it is in the wall: so while she is in the air it
   * looks to where she will be in a moment, and sets off before it has to.
   */
  private seenFrom(view: CameraState, at: (v: CameraState) => CameraState): CameraState {
    const all = eyeOf(view);
    const [dx, dy] = [all.ex - view.x, all.ey - view.y];
    const freeAt = (v: CameraState) => {
      const eye = at(v);
      return 1 - Math.hypot(eye.x - v.x, eye.y - v.y) / Math.hypot(dx, dy);
    };
    let want = freeAt(view);
    if (this.leap) {
      let [x, y, z, aloft] = [this.cam.x, this.cam.y, this.leap.z, this.aloft];
      for (let k = 1; k <= 6; k++) {
        ({ x, y } = flyMove(x, y, x + this.going.x / 60, y + this.going.y / 60, z));
        z = Math.max(heightSoon(this.leap, k / 60), landingAt(x, y, z) ?? -Infinity);
        aloft += (clearOfGround({ ...this.leap, z }) - aloft) * (22 / 60);
        want = Math.min(want, freeAt({ ...view, x, y, elev: z - aloft }) + k / 6);
      }
    }
    const { was } = this;
    const dt = this.t - was.t;
    const up = this.realm()?.id === "boughs" ? null : whichRealm(view.x);
    was.out = dt > 0.2 || dt < 0 || up !== was.up ? want : Math.min(want, was.out + dt * 3.4);
    was.t = this.t;
    was.up = up;
    return was.out >= 1 ? view : { ...view, x: view.x + dx * (was.out - 1), y: view.y + dy * (was.out - 1) };
  }

  render(screen: Screen): void {
    // A room with its own light paints in its own table. Otherwise indoors
    // the camera is in room coordinates, so a building takes the palette of
    // the ground it stands on rather than of the origin.
    const room = this.interior;
    const r = this.realm();
    const ground = this.mapOpen && !room && !this.indoorsPlan() ? sheetLight(this.sheet, ...this.aboveXY()) : this.above();
    const house = room && lowSun() && !this.mapOpen;
    screen.palette = house
      ? roomPalette(room)
      : (sixteenBit() && !(this.mapOpen && !this.indoorsPlan()) && r?.palette?.(this.cam.x - r.ox, this.cam.y)) || (room?.palette ?? paletteAt(ground.x, ground.y, this.mapOpen ? 0 : fury(ground.x, ground.y, this.t)));
    screen.palette = this.stain(screen.palette);
    const overlay = this.overlay();
    // The haloed actor is the one the key would act on — the same test the
    // prompt uses, so the two can never disagree about what you are near.
    const near = this.talk ? null : this.nearby();
    const halo = <T extends Actor>(a: T) =>
      a.id === near?.id && a.id !== "wyrm" ? { ...a, highlight: true } : a;
    this.refreshPanel();
    if (this.mapOpen) {
      drawAreaMap(screen, this.mapState());
      return;
    }
    if (this.interior) {
      const visible = this.interior.actors
        .filter((a) => !this.taken.has(a.id))
        .map(halo);
      renderInterior(
        screen,
        this.interior,
        this.cam,
        [],
        this.t,
        visible,
      );
      drawBalls(screen, this.cam, this.waves, this.t);
      drawFront(screen, this.cam, this.hud, this.t, overlay, this.lightning ?? undefined, this.fightView());
      return;
    }
    // The one he is keeping his face to, or else the one he would be, has its level over its head.
    const met = this.down > 0 ? null : (this.lockedOn() ?? this.nextFoe(false));
    const foes = this.fray.foes
      .filter((f) => f.state !== "dead")
      .map((f) => ({
        ...f,
        energy: !f.faint && (f.life < f.whole || f.id === this.lock) ? f.life / f.whole : undefined,
        mark: f === met && this.plain(f) ? { level: f.level, odds: odds(f.level, this.mage.level), up: f.state === "alert" ? 10 : 0 } : undefined,
        there: f.there,
        stopped: f.state === "held" ? f.heldAt : undefined,
        stance: poseOf(f),
        act: actOf(f, this.t),
        flash:
          f.smart > 0.05
            ? ("hurt" as const)
            : f.state === "warn" && f.warning - f.clock < fixedFor(f) && f.warning - f.clock > fixedFor(f) - 0.07
              ? ("glint" as const)
              : f.state === "held"
                ? ("held" as const)
                : undefined,
      }));
    const { mood } = this.wrath;
    const posed = <T extends Denizen>(d: T) =>
      d.id !== "wyrm" || mood === "calm"
        ? d
        : { ...d, stance: mood === "breathing" ? ("strike" as const) : ("wind" as const) };
    // A blow shakes the view, not the mage or what she reads.
    const shake = this.jolt * this.jolt * 0.045;
    const view: CameraState = { ...this.cam, aside: this.aside, elev: (this.cam.elev ?? 0) - this.aloft };
    if (shake > 0) {
      view.yaw += Math.sin(this.t * 71) * shake;
      view.elev = view.elev! + Math.sin(this.t * 53) * shake * 26;
    }
    // The barrel that a bolt would find now is lit up to say so, and so is a lamp.
    const aim = (r && r.id !== "cliff") || this.down > 0 ? null : this.along(BOLT_RANGE);
    const keg = aim?.keg ?? null;
    const lamp = aim?.lamp ? lampId(this.fray.lamps.all.indexOf(aim.lamp)) : null;
    const loose = [...this.satchel.shown(this.t), ...this.drops.shown(this.t, keg)];
    const about = this.denizens.map(halo).map(posed);
    if (r) {
      const mine = <T extends { x: number }>(all: readonly T[]) => all.filter((b) => whichRealm(b.x) === r.id);
      const fight = this.fightView();
      const eye = this.seenFrom(view, (v) => eyeIn(r, v));
      drawPlace(
        screen, r, view, eye,
        [
          ...r.props, ...mine(foes), ...mine(this.fray.fallen(this.t)),
          ...mine(loose).map((b) => ({ ...b, stands: floorAt(b.x, b.y) })),
          ...this.within(r).filter((a) => a.height > 0 && !this.changed(a.id)).map(halo).map((a) => (lampOf(a.id) >= 0 && a.id === lamp ? { ...a, highlight: true } : a)),
          ...this.within(r).flatMap((a) => (a.woken && this.changed(a.id) ? [{ ...a, sprite: a.woken }] : [])),
        ],
        about, this.t, fight, { doors: this.doors, broken: this.apart() },
      );
      const { guide } = this.hud;
      if (!overlay.dialogue && this.hud.after.length === 0) {
        const seen = this.hud.callers.filter((c) => r.chamber.sight(this.cam.x - r.ox, this.cam.y, (this.cam.elev ?? 0) + 18, c.x, c.y, c.high) >= 1);
        drawCallers(screen, { ...eye, x: eye.x - r.ox }, seen, this.t, null);
      }
      const up = (this.cam.elev ?? 0) + 18;
      if (guide && !overlay.dialogue && r.chamber.sight(this.cam.x - r.ox, this.cam.y, up, guide.x, guide.y, guide.high) >= 1) {
        drawGuide(screen, { ...eye, x: eye.x - r.ox }, guide, this.t, null);
      }
      drawFront(screen, eye, this.hud, this.t, overlay, this.lightning ?? undefined, fight);
      return;
    }
    renderFrame(
      screen,
      this.seenFrom(view, eyeByCliff),
      [...foes, ...loose, ...about, ...this.upThere(foes), ...[...this.standing, ...this.lost.filter((a) => !this.taken.has(a.id))].map(halo), ...this.fray.fallen(this.t), ...upInTheTrees(view)],
      this.hud,
      this.t,
      overlay,
      this.lightning ?? undefined,
      { doors: this.doors, fight: this.fightView(), aloft: this.climbing !== null || (this.cam.elev ?? 0) > 34, broken: this.apart() },
    );
  }
}
