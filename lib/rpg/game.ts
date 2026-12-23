// Game state and simulation: the spirit-mage gliding over the moor, and
// through the keep gate into the dark. Fixed-timestep update, render every
// animation frame.

import { makeDenizens, roam, type Denizen } from "@/lib/rpg/denizens";
import { Fray, fixedFor, isHunting, poseOf, type Foe, type Outcome } from "@/lib/rpg/combat";
import { Mage, TURN_RATE } from "@/lib/rpg/mage";
import {
  BLAST_HARM,
  BLAST_REACH,
  BLAST_SPEED,
  HUSH_REACH,
  HUSH_TIME,
  SPELLS,
  Satchel,
  WARD_TIME,
  type Spell,
} from "@/lib/rpg/spells";
import { Drops, HEART_MENDS, KEG, WILD, type Keg } from "@/lib/rpg/drops";
import {
  ALL_AWAKE,
  Errands,
  LEY_STONES,
  TITLES,
  WAYSTONES,
  lostThings,
  stoneActors,
  waystoneActors,
} from "@/lib/rpg/errands";
import { LAND_NAMES, LASTPOST_POS, LOOKOUT_POS, PLACES_BEYOND, REEDCUTTER_POS, landAt, type Land } from "@/lib/rpg/lands";
import { Wrath } from "@/lib/rpg/wyrm";
import { goalOf, goalsFrom, type Goal, type Progress } from "@/lib/rpg/goals";
import {
  actorInReach,
  wrapText,
  type Actor,
} from "@/lib/rpg/interact";
import {
  CELL,
  ROOF_HEIGHT,
  SITES,
  SITE_NAMES,
  TOWER_INTERIOR,
  entryOf,
  floorHeightAt,
  interiorRayRange,
  onExit,
  resolveInteriorMove,
  type Interior,
} from "@/lib/rpg/interior";
import { renderInterior } from "@/lib/rpg/interior";
import {
  ROOF_ACTORS,
  ROOF_PLATFORM,
  ROOF_PROPS,
  resolveRoofMove,
  roofEntry,
} from "@/lib/rpg/roof";
import {
  bearingOf,
  forgives,
  forward,
  mageColumn,
  type Billboard,
  type CameraState,
} from "@/lib/rpg/projection";
import {
  drawLightning,
  drawOverlay,
  renderFrame,
  type HudState,
  type LightningState,
  type OverlayState,
} from "@/lib/rpg/render";
import { Screen } from "@/lib/rpg/screen";
import { RADAR_RANGE, type Blip } from "@/lib/rpg/dial";
import { daylight, lowSun, sixteenBit } from "@/lib/rpg/look";
import { drawBalls, type FightView } from "@/lib/rpg/fx";
import type { HeroPose } from "@/lib/rpg/hero";
import { BARREL } from "@/lib/rpg/village";
import { BC, C, HALL, type PaletteTable } from "@/lib/rpg/palette";
import type { Air, Cue, Motion } from "@/lib/rpg/sound";
import type { Cry } from "@/lib/rpg/voices";
import { roomPalette } from "@/lib/rpg/parlour";
import { paletteAt } from "@/lib/rpg/regions";
import {
  drawAreaMap,
  sheetAt,
  sheetBeside,
  sheetLight,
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
  clearOf,
  onLava,
  resolveMove,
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
  /** Edge-triggered: keep facing the foe ahead, or stop. */
  lock: boolean;
  /** Edge-triggered: opens or closes the area map. */
  toggleMap: boolean;
  /** Edge-triggered: set about something else than what the compass points to. */
  other: boolean;
  /** Edge-triggered: cast the scroll of this number, 1 to 4; 0 is none. */
  cast: number;
  /** Edge-triggered: which way to turn the map, while it is open. */
  leaf: Leaf;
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
    lock: false,
    toggleMap: false,
    other: false,
    cast: 0,
    leaf: "",
  };
}

/** How far a bolt carries, and a charge: no further, or she need never be seen. */
const BOLT_RANGE = 210;
/**
 * What a charge does, in bolts, and how that grows with it: waiting has to pay
 * better than tapping would have in the same time, and best at the end.
 */
const STRIKE_HARM = 14;
const strikeHarm = (full: number) => 1 + (STRIKE_HARM - 1) * full ** 1.3;
/**
 * From what it strikes it goes on to the next, and the next, through all of
 * them: this far at a hop when it has hardly gathered, and this far at the
 * full. Each after the first takes a share, a little less at every hop.
 */
const HOP = { from: 74, to: 125 } as const;
const HOP_SHARE = 0.42;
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

/** What lightning came to: a foe, the wyrm, or the end of its reach. */
interface Aim {
  fx: number;
  fy: number;
  foe: Foe | null;
  keg: Keg | null;
  /** A barrel in somebody's house, which is only furniture. */
  cask?: Billboard;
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
const heart = (f: Foe) => ({ x: f.x, y: f.y, height: (f.elevate ?? 0) + f.height * 0.6 });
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
const REST_MENDS = 0.025;
/** Seconds of quiet before anything mends. */
const QUIET = 2.5;
/** From falling to waking at the stones. */
const FALL_TIME = 3;
/** Where she wakes: by the stone circle, clear of the stones, facing the road. */
const WAKING: CameraState = { x: CIRCLE_POS.x + 78, y: CIRCLE_POS.y - 96, yaw: 1.9 };

/** What each of the stones gives her when it wakes, as a share of what she had. */
const BOONS = { power: 1.4, hide: 0.72, staff: 1.4 } as const;

/**
 * Ground nothing hostile will follow her on to: the stones, the hermit's
 * clearing, the village, the pool, the elves' stand and the place she began.
 */
const SHELTER: ReadonlyArray<{ x: number; y: number; r: number }> = [
  { ...CIRCLE_POS, r: 150 },
  { ...HERMITAGE_POS, r: 160 },
  { ...VILLAGE_POS, r: 205 },
  { ...GROVE_POS, r: 175 },
  { x: 390, y: 160, r: 95 },
  { x: 0, y: 40, r: 110 },
  { ...REEDCUTTER_POS, r: 120 },
  { ...LOOKOUT_POS, r: 120 },
  { ...LASTPOST_POS, r: 115 },
];
const sheltered = (x: number, y: number) =>
  SHELTER.some((s) => (x - s.x) ** 2 + (y - s.y) ** 2 < s.r * s.r);

const HINTS: ReadonlyArray<readonly [string, string]> = [
  ["fire", "SPACE   LOOSE A BOLT"],
  ["charge", "HOLD SPACE TO CHARGE   LET GO TO STRIKE"],
  ["slide", "A AND D   SLIDE OUT OF THE WAY"],
  ["lock", "Q   KEEP FACING IT UNTIL YOU TURN"],
];

/** From the leads, the keep is under your feet — never in front of you. */
const OMIT_ON_ROOF: ReadonlySet<string> = new Set(["keep"]);

/**
 * How far out the open map marks creatures. The chart is fully revealed, but
 * what is moving on it is only known where she can sense it.
 */
const MAP_MARK_RANGE = 520;

/** Seconds for a leaf to swing wide, and to fall shut again. */
const DOOR_OPEN_TIME = 0.42;
const DOOR_SHUT_TIME = 0.7;
/** How far a door must have swung before she will step through it. */
const DOOR_CLEAR = 0.72;

/**
 * One storey of the way back: where she was standing, and in what. A null
 * interior is the open world, so the same stack unwinds roof to stair, stair
 * to hall, hall to the moor, and common room to village square.
 */
interface Return {
  interior: Interior | null;
  cam: CameraState;
}

/** A ring of flame: a scroll's, a wild one's or a barrel's. */
interface Wave {
  x: number;
  y: number;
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
  /** Null outdoors; the room plan when inside a site. */
  private interior: Interior | null = null;
  /** True when standing on the leads at the top of the keep. */
  private onRoof = false;
  /** Where to put her back, innermost last. */
  private readonly returns: Return[] = [];
  /** Where she last came outdoors, so a building takes its ground's palette. */
  private doorstep: CameraState = { x: 0, y: 0, yaw: 0 };
  /** Blocks re-triggering the doorway you are standing in. */
  private transitionLock = false;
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
  private readonly satchel = new Satchel();
  /** What things let fall, and the barrels. */
  private readonly drops = new Drops();
  /** Rings of flame on their way out from where they began. */
  private waves: Wave[] = [];
  /** The lairs she has cleared at least once. It is how she comes by spells. */
  private readonly cleared = new Set<string>();
  /** What people have asked of her. */
  private readonly errands = new Errands();
  /** Which of the three stones have the light back in them. */
  private readonly awake: [boolean, boolean, boolean] = [false, false, false];
  /** The last waystone she touched, which is where she wakes. */
  private waystone = WAYSTONES[0].id;
  /** What stands or lies about outdoors that she can do something with. */
  private readonly lost = lostThings();
  private standing: Actor[] = [...stoneActors(this.awake), ...waystoneActors(this.waystone)];
  /** What she has set herself to do, by its id in goals.ts. */
  private goal: string | null = null;
  /** The lair that is awake, as of the last frame. */
  private stirred: string | null = null;
  /** The next line to go up, when the one that is up has had its time. */
  private next: string | null = null;
  /** She is at the keep's gate, and has been told why it is shut. */
  private refused = false;
  /** The last scroll cast: which, where and when. */
  private last = { spell: -1, x: 0, y: 0, at: -9 };
  /** The last picked up, for the panel to point at. */
  private found = { spell: -1, at: -9 };
  /** The screen going white for an instant, dying away. */
  private flare = 0;
  /** One line at the top of the screen, up out of the way of a fight. */
  private word: { text: string; until: number } | null = null;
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
  /** How she is moving over the ground, smoothed: what they aim by. */
  private going = { x: 0, y: 0 };
  /** Seconds since anything was after her. */
  private calm = QUIET;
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

  /** Rewritten in place each frame by refreshPanel; the dial reads it. */
  private readonly dialBlips: Blip[] = [];

  private readonly hud: HudState = {
    lifeforce: 1,
    trail: 1,
    power: 1,
    gems: this.awake,
    place: "THE MOOR",
    carried: [],
    scrolls: this.satchel.held,
    known: 1,
    fresh: -1,
    working: [0, 0, 0, 0],
    cam: this.cam,
    guide: null,
    after: [],
    blips: this.dialBlips,
  };

  /** True while the area map is open; the world holds still behind it. */
  private mapOpen = false;
  /** The sheet of it she has turned to. */
  private sheet: Land = "moor";
  /** The places beyond the moor she has set foot in. */
  private readonly seen = new Set<string>();

  /** Ids of items already taken and one-shot conversations already had. */
  private readonly taken = new Set<string>();
  /** What the mage is carrying. */
  private readonly carried: string[] = [];
  /** The open conversation, if any. */
  private talk: { name: string; pages: string[][]; page: number } | null = null;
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
        level: Math.max(0.2, 1 - d / 300),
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

  /** Everything outdoors she could walk up to. */
  private outdoors(): Actor[] {
    return [...this.denizens, ...this.standing, ...this.lost.filter((a) => !this.taken.has(a.id))];
  }

  private progress(): Progress {
    return { errands: this.errands, awake: this.awake, denizens: this.denizens, beaten: (pack) => this.fray.done(pack) };
  }

  /** What there is to do next, which stays so until it is done. */
  private aim(): Goal | null {
    const { x, y } = this.interior && !this.onRoof ? this.doorstep : this.cam;
    const goal = goalOf(this.progress(), this.goal, x, y);
    this.goal = goal?.id ?? null;
    return goal;
  }

  /** Set about something else. */
  private turnTo(): void {
    const all = goalsFrom(this.progress(), this.cam.x, this.cam.y);
    if (all.length < 2) return;
    this.goal = all[(all.findIndex((g) => g.id === this.goal) + 1) % all.length].id;
    this.cue("page");
  }

  /** Put a line in front of the player from outside the game. */
  say(text: string): void {
    this.word = { text, until: this.t + 2.5 };
  }

  /** The sound of the place she is in. */
  air(): Air {
    const room = this.room();
    if (!room) return daylight() ? "wind" : "night";
    if (room.material !== "timber") return "hall";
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
      !this.interior && !this.onRoof && this.down <= 0 && (this.lock !== null || this.calm < 0.8);
    this.aside += ((fighting ? SHOULDER : 0) - this.aside) * Math.min(1, dt * 5);
    if (Math.abs(this.aside) < 0.05) this.aside = 0;
    this.woke = Math.max(0, this.woke - dt * 0.8);
    if (this.lightning && this.t >= this.lightning.until) this.lightning = null;

    const pressed = input.interact;
    input.interact = false;
    const fired = input.fire;
    input.fire = false;
    const locking = input.lock;
    input.lock = false;
    const leaf = input.leaf;
    input.leaf = "";
    const other = input.other;
    input.other = false;
    const casting = input.cast;
    input.cast = 0;
    this.flare = Math.max(0, this.flare - dt * 3.4);

    if (this.down > 0) {
      input.toggleMap = false;
      this.down -= dt;
      this.fight(dt, false);
      if (this.down <= 0) this.wakeAtStones();
      return;
    }

    // The map is modal: opening it stops the world, as the spellbook does.
    if (input.toggleMap) {
      input.toggleMap = false;
      this.mapOpen = !this.mapOpen;
      const { x, y } = this.interior ? this.doorstep : this.cam;
      this.sheet = sheetAt(x, y);
      this.cue("map");
    }
    if (this.mapOpen) {
      if (other) this.turnTo();
      this.mage.still();
      const [right, up] = LEAVES[leaf];
      const next = leaf && !this.interior ? sheetBeside(this.sheet, right, up) : null;
      if (next) {
        this.sheet = next;
        this.cue("page");
      }
      return;
    }

    // A conversation holds the world still; the same key turns the page.
    if (this.talk) {
      if (pressed) {
        this.talk.page++;
        this.cue("page");
        if (this.talk.page >= this.talk.pages.length) this.talk = null;
      }
      this.mage.still();
      return;
    }

    if (other) this.turnTo();
    if (locking) this.toggleLock();
    // The arrows turn her, whatever else is going on.
    if (input.left || input.right) {
      this.lock = null;
      if ((this.turned += dt) > 0.7) this.learned.add("turn");
    }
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

    const go = this.mage.move(dt, this.cam.yaw, input, across, this.interior !== null);
    const nextX = this.cam.x + go.x;
    const nextY = this.cam.y + go.y;
    let moved = this.onRoof
      ? resolveRoofMove(nextX, nextY)
      : this.interior
        ? resolveInteriorMove(this.interior, this.cam.x, this.cam.y, nextX, nextY)
        : resolveMove(this.cam.x, this.cam.y, nextX, nextY);
    if (!this.interior && !this.onRoof) {
      moved = this.resolveWyrmMove(this.cam.x, this.cam.y, moved.x, moved.y);
      // A door that will not open is a wall.
      const step = KEEP_GATE_Y - 20;
      if (this.barred() && Math.abs(moved.x - KEEP_POS.x) < 30 && this.cam.y <= step && moved.y > step) moved.y = step;
    }
    if (moved.x === this.cam.x && moved.y === this.cam.y) this.mage.speed = 0;
    const k = Math.min(1, dt * 9);
    this.going.x += ((moved.x - this.cam.x) / dt - this.going.x) * k;
    this.going.y += ((moved.y - this.cam.y) / dt - this.going.y) * k;
    this.cam.x = moved.x;
    this.cam.y = moved.y;

    // The floor comes up under her on a stair; on the roof it is simply high.
    this.cam.elev = this.onRoof
      ? ROOF_HEIGHT
      : this.interior
        ? floorHeightAt(this.interior, this.cam.y)
        : 0;

    this.swingDoors(dt);
    this.checkDoorways();
    const open = !this.interior && !this.onRoof;
    this.mage.tick(dt, open && this.onLey());
    const shot = this.mage.trigger(dt, fired, input.charge);
    if (shot === "bolt") this.loose();
    else if (shot === "swing") this.swingStaff();
    else if (shot > 0) this.strike(shot);
    this.carry(dt);
    this.travel();
    if (casting > 0) this.cast(casting - 1);
    if (open) this.wade(dt);
    if (open) {
      this.gather();
      this.snatch();
    }
    this.spread(dt);
    if (pressed) this.tryInteract();

    this.fight(dt, true);
    roam(this.denizens, this.t, dt);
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
    const radius = 66;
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

  /**
   * The room around her, or null under open sky. On the roof `interior` still
   * holds the stair she climbed, for the way back down, so anything asking
   * about light or walls has to ask here instead.
   */
  private room(): Interior | null {
    return this.onRoof ? null : this.interior;
  }

  private hunted(): boolean {
    return this.fray.hunted() || this.wrath.angry;
  }

  private wyrm(): Denizen | undefined {
    return this.denizens.find((d) => d.id === "wyrm");
  }

  /** Is she standing in the light of the leyline? */
  private onLey(): boolean {
    return Math.abs(this.cam.x) < 15 && this.cam.y < KEEP_POS.y - 160;
  }

  /** The foe she is locked on to, letting go of it if it is gone. */
  private lockedOn(): Foe | null {
    if (!this.lock) return null;
    const foe = this.fray.foes.find((f) => f.id === this.lock);
    const gone =
      !foe ||
      this.interior !== null ||
      this.onRoof ||
      Math.hypot(foe.x - this.cam.x, foe.y - this.cam.y) > LOCK_KEEPS;
    if (!gone && foe.state !== "dead") return foe;
    // One down: turn to whoever else is after her, if anyone is.
    this.lock = gone ? null : (this.nextFoe(true)?.id ?? null);
    return null;
  }

  private toggleLock(): void {
    this.lock = this.lock || this.interior || this.onRoof ? null : (this.nextFoe(false)?.id ?? null);
    if (this.lock) this.learned.add("lock");
  }

  /** The foe most nearly in front of her and nearest; anywhere, if it hunts her. */
  private nextFoe(huntingOnly: boolean): Foe | null {
    const { fx, fy } = forward(this.cam.yaw);
    let best: Foe | null = null;
    let least = Infinity;
    for (const f of this.fray.foes) {
      if (f.state === "dead" || (huntingOnly && !isHunting(f))) continue;
      const dx = f.x - this.cam.x;
      const dy = f.y - this.cam.y;
      const d = Math.hypot(dx, dy) || 1;
      if (d > LOCK_FINDS) continue;
      const ahead = (dx * fx + dy * fy) / d;
      if (ahead < 0.3 && !isHunting(f)) continue;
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
   * They live in the open world and she has other coordinates indoors, so under
   * a roof they are told she is gone, from where she went in.
   */
  private fight(dt: number, alive: boolean): void {
    this.provoked = Math.max(0, this.provoked - dt);
    const open = !this.interior && !this.onRoof;
    const at = open ? this.cam : this.doorstep;
    const { fx, fy } = forward(at.yaw);
    const blows = this.fray.update(dt, this.t, {
      x: at.x, y: at.y, fx, fy, vx: this.going.x, vy: this.going.y,
      safe: !open || !alive || (this.provoked <= 0 && sheltered(at.x, at.y)),
    });
    const stirred = this.fray.stirred();
    if (stirred && stirred !== this.stirred && TITLES[stirred]) {
      this.word = { text: TITLES[stirred], until: this.t + 3 };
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
        if (!this.mage.struck(b.harm, this.cam.x - b.fromX, this.cam.y - b.fromY)) continue;
        this.pause = STOP.hurt;
        this.jolt = 1;
        if (this.mage.life <= 0) {
          this.fall();
          break;
        }
      }
    }
    this.burn(dt, open && alive && this.down <= 0);
    if (alive && this.down <= 0) {
      this.calm = this.hunted() ? 0 : this.calm + dt;
      if (this.calm > QUIET) {
        const well = !open || this.onLey() || sheltered(this.cam.x, this.cam.y) || this.awake.every(Boolean);
        this.mage.mend((well ? LEY_MENDS : REST_MENDS) * dt);
      }
    }
    for (const list of [this.fray.cues, this.mage.cues, this.wrath.cues]) {
      for (const cue of list) this.cue(cue);
      list.length = 0;
    }
  }

  /** Read a scroll. One that would be wasted is not spent. */
  private cast(which: number): void {
    const spell = SPELLS[which];
    if (!spell || which >= this.satchel.known || this.t - this.last.at < 0.35) return;
    const open = !this.interior && !this.onRoof;
    const { id, name } = spell;
    const no =
      this.satchel.count(id) === 0
        ? `YOU HAVE NO ${name} SCROLL`
        : id === "mend"
          ? this.mage.life > 0.995 && "YOU ARE NOT HURT"
          : !open
            ? `${name} IS FOR OUT OF DOORS`
            : ((id === "ward" && this.mage.ward > 1.5) || (id === "hush" && this.fray.hush > 1.5)) &&
              `${name} IS STILL WORKING`;
    if (no) {
      this.cue("dry");
      this.say(no);
      return;
    }
    this.satchel.spend(id);
    this.last = { spell: which, x: this.cam.x, y: this.cam.y, at: this.t };
    this.word = null;
    this.cue(id);
    if (id === "mend") this.mage.heal();
    else if (id === "ward") this.mage.ward = WARD_TIME;
    else if (id === "hush") this.fray.still(this.cam.x, this.cam.y, HUSH_REACH, HUSH_TIME, this.t);
    else this.flameOut(this.cam.x, this.cam.y, BLAST_REACH, BLAST_HARM, 1);
  }

  /** A ring of flame sets out. `force` is how much of the screen it shakes. */
  private flameOut(x: number, y: number, reach: number, harm: number, force: number, ball = false): void {
    this.waves.push({ x, y, out: 0, reach, harm, met: new Set(), ball: ball ? { age: 0, lasts: 0.6 } : undefined });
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
      if (this.fray.sweep(w.x, w.y, w.out, w.met, w.harm, this.t) > 0 && sheltered(w.x, w.y)) {
        this.provoked = PROVOKED;
      }
      this.drops.light(w.x, w.y, w.out, this.t);
      const away = wyrm ? Math.hypot(wyrm.x - w.x, wyrm.y - w.y) : Infinity;
      if (away <= w.out && !this.wrath.angry) this.wrath.rouse();
    }
    this.waves = this.waves.filter((w) => (w.ball ? w.ball.age < w.ball.lasts : w.out < w.reach));
    if (this.interior || this.onRoof) return;
    for (const keg of this.drops.due(this.t, this.cam.x, this.cam.y)) this.burst(keg);
  }

  /** A barrel goes up. */
  private burst(keg: Keg): void {
    this.drops.burst(keg, this.wild(), this.mage.life, this.t);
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

  /** The spells that things may let fall: what she knows, but for healing, which hearts do. */
  private wild(): Spell[] {
    return this.satchel.knows().filter((s) => s !== "mend");
  }

  /** What she has run over does what it does, there and then. */
  private snatch(): void {
    for (const f of this.fray.slain) this.drops.slain(f.x, f.y, this.mage.life, this.wild(), f.byFlame, this.cam, this.t);
    this.fray.slain.length = 0;
    for (const what of this.drops.taken(this.cam.x, this.cam.y, this.mage.life, this.t)) {
      if (what === "heart") {
        this.mage.mend(HEART_MENDS);
        this.cue("heart");
        continue;
      }
      this.last = { spell: SPELLS.findIndex((s) => s.id === what), x: this.cam.x, y: this.cam.y, at: this.t };
      this.cue(what);
      if (what === "ward") this.mage.ward = Math.max(this.mage.ward, WILD.ward);
      else if (what === "hush") this.fray.still(this.cam.x, this.cam.y, HUSH_REACH, Math.max(this.fray.hush, WILD.hush), this.t);
      else this.flameOut(this.cam.x, this.cam.y, WILD.reach, WILD.harm, 0.8);
    }
  }

  /** Pick up any scroll she is walking over, and whatever a band has left. */
  private gather(): void {
    for (const e of this.fray.ended) {
      const at = clearOf(e.x, e.y, this.cam);
      this.satchel.leave(e.pack, at.x, at.y);
      this.cleared.add(e.pack);
      const learnt = this.satchel.learn(this.cleared.size);
      if (learnt) {
        this.cue("bless");
        this.found = { spell: this.satchel.known - 1, at: this.t };
        this.word = { text: `NEW SPELL   PRESS ${this.satchel.known} FOR ${SPELLS[this.satchel.known - 1].name}`, until: this.t + 6 };
      } else this.say(e.pack === "gate" ? "THE GATE IS OPEN" : "ALL IS QUIET");
      if (TITLES[e.pack]) this.next = `${TITLES[e.pack]} IS DEAD   TOUCH THE STONE`;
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
    this.down = FALL_TIME;
    this.pause = STOP.fall;
    this.lock = null;
    this.notice = null;
  }

  /** Molten rock, if she has gone out on it. */
  private wade(dt: number): void {
    this.inLava = this.down <= 0 && onLava(this.cam.x, this.cam.y);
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

  /** The stones take her back, and the moor is as it was. */
  private wakeAtStones(): void {
    this.down = 0;
    this.interior = null;
    this.onRoof = false;
    this.returns.length = 0;
    this.talk = null;
    this.mapOpen = false;
    this.transitionLock = false;
    this.lightning = null;
    this.links = [];
    this.swing = null;
    this.inLava = false;
    const way = WAYSTONES.find((w) => w.id === this.waystone);
    this.cam = way && way !== WAYSTONES[0] ? { x: way.x + 14, y: way.y - 26, yaw: 0 } : { ...WAKING };
    this.mage.restore();
    this.fray.restore();
    this.satchel.restore();
    this.drops.restore();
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
    const room = this.room();
    const range = room ? interiorRayRange(room, this.cam.x, this.cam.y, this.cam.yaw, reach) : reach;
    // Nothing on the moor is drawn from the leads, so nothing there can be hit.
    const open = !room && !this.onRoof;
    const wyrm = open ? this.wyrmAlong(fx, fy, range) : null;
    // Turned to face a foe, its own line is the only one there is.
    const view = { ...this.cam, aside: at && yaw !== this.cam.yaw ? 0 : this.aside };
    const till = wyrm ? wyrm.along : range;
    const met = open ? this.fray.aimed(view, fx, fy, till) : null;
    const foe = met?.foe ?? null;
    // Locked on, a barrel off to the side is not what she is shooting at.
    const cask = open && !(foe && foe === at) ? this.drops.aimed(view, fx, fy, till) : null;
    if (cask) {
      const { keg } = cask;
      // If it would take the foe with it, there is no choosing wrongly.
      const both = met !== null && Math.hypot(met.foe.x - keg.x, met.foe.y - keg.y) < KEG.reach;
      if (!met || cask.at.line < met.at.line + (both ? KEG_FAVOUR : -1)) {
        return { fx, fy, foe: null, keg, wyrm: false, x: keg.x, y: keg.y, height: keg.height * 0.6 };
      }
    }
    if (foe) return { fx, fy, foe, keg: null, wyrm: false, ...heart(foe) };
    if (wyrm) return { fx, fy, foe, keg: null, wyrm: true, x: wyrm.x, y: wyrm.y, height: 34 };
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
      // Level with her, wherever she stands: the roof is a long way up.
      height: (this.cam.elev ?? 0) + 18,
    };
  }

  /** Let go a bolt, into the first thing it meets. */
  private loose(): void {
    this.cue("bolt");
    if (this.fray.hunted()) this.learned.add("fire");
    const at = this.along(BOLT_RANGE);
    this.through(at);
    let outcome: Outcome | null = null;
    if (at.foe) {
      outcome = this.fray.hurt(at.foe, at.fx, at.fy, this.t);
      if (outcome === "block") this.baffled = this.t;
      this.pause = outcome === "kill" ? STOP.kill : outcome === "hit" ? STOP.quick : 0;
      this.provoke();
    } else if (at.keg) this.burst(at.keg);
    else if (at.cask) this.breakCask(at.cask);
    else if (at.wyrm) this.glance(at);
    this.loosedAt = this.t;
    this.lightning = {
      x: at.x, y: at.y, height: at.height,
      hit: outcome === "hit" || outcome === "kill" || at.keg !== null || at.cask !== undefined,
      seed: ++this.shotSeed,
      until: this.t + 0.15,
    };
  }

  /** Any barrel standing between her and where a bolt lands goes up on its way by. */
  private through(at: Aim): void {
    if (this.interior || this.onRoof) return;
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
    if (!at.foe && !at.keg && !at.wyrm && full >= SEEKS_FROM) {
      const foe = this.inView(BOLT_RANGE);
      if (foe) at = { ...at, foe, ...heart(foe) };
    }
    this.through(at);
    const harm = strikeHarm(full);
    let hops: Foe[] = [];
    if (at.foe || at.keg) {
      hops = this.fray.chain(at.x, at.y, at.foe, HOP.from + (HOP.to - HOP.from) * full);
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
    else if (at.cask) this.breakCask(at.cask);
    else if (at.wyrm) this.glance(at);
    this.jolt = Math.max(this.jolt, full * 0.6);
    if (full >= 1) this.flare = Math.max(this.flare, 0.35);
    this.loosedAt = this.t;
    this.lightning = {
      x: at.x, y: at.y, height: at.height,
      hit: at.foe !== null || at.keg !== null || at.cask !== undefined,
      strength: full,
      hops: hops.map((foe, i) => ({ foe, from: this.t + HOP_TIME * (i + 1) })),
      seed: ++this.shotSeed,
      until: this.t + 0.18 + full * 0.22 + hops.length * HOP_TIME,
    };
  }

  /** The nearest thing after her that she can see, whichever way it lies. */
  private inView(reach: number): Foe | null {
    if (this.interior || this.onRoof) return null;
    const { fx, fy } = forward(this.cam.yaw);
    let best: Foe | null = null;
    let near = reach;
    for (const f of this.fray.foes) {
      if (!isHunting(f)) continue;
      const { along, off } = bearingOf({ ...this.cam, aside: this.aside }, fx, fy, f.x, f.y);
      const d = Math.hypot(f.x - this.cam.x, f.y - this.cam.y);
      if (d >= near || along < 0 || off > along + 12) continue;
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
    if (this.interior || this.onRoof) return;
    const { fx, fy } = forward(this.cam.yaw);
    let near = Infinity;
    for (const f of this.fray.foes) {
      if (f.state === "dead") continue;
      const dx = f.x - this.cam.x;
      const dy = f.y - this.cam.y;
      const d = Math.hypot(dx, dy) || 1;
      if ((dx * fx + dy * fy) / d > SWING.wide) near = Math.min(near, d);
    }
    if (near > SWING.reach * 0.8 && near < SWING.lunges) this.mage.lunge(this.cam.yaw);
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
    if (this.onRoof) return;
    if (this.interior) {
      const cask = this.interior.props.find((p) => p.sprite === BARREL && within(p.x, p.y));
      if (cask) this.breakCask(cask);
      return;
    }
    const met = this.fray.bash(x, y, fx, fy, SWING.reach, SWING.wide, SWING.harm, swing.met, this.t);
    if (met.length > 0) {
      this.pause = met.includes("kill") ? STOP.kill : STOP.staff;
      this.jolt = Math.max(this.jolt, 0.25);
      this.provoke();
    }
    for (const keg of this.drops.kegs) if (keg.gone === null && within(keg.x, keg.y)) this.burst(keg);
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
    const along = dx * fx + dy * fy - 14;
    if (along < 4 || along > range || Math.abs(dx * fy - dy * fx) > 34) return null;
    return { x: this.cam.x + fx * along, y: this.cam.y + fy * along, along };
  }

  /** She has cleared something out, or come by something. Somebody may want to know. */
  private take(item: string | null): void {
    if (item) this.carried.push(item);
    const due = this.errands.note(this.cleared, this.carried);
    if (due) this.next = `${due.short} DONE   TELL THE ${due.who}`;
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
    this.standing = [...stoneActors(this.awake), ...waystoneActors(this.waystone)];
    this.mage.gifts[stone.boon] = BOONS[stone.boon];
    this.mage.life = this.mage.power = 1;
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

  /** The actor the mage is close enough to act on, indoors, out, or aloft. */
  private nearby(): Actor | null {
    const actors = this.onRoof
      ? ROOF_ACTORS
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
      const told = this.errands.speak(actor.id, this.cleared, this.carried);
      const lines = !told ? what.lines : told.first && !told.settles ? [...what.lines, ...told.lines] : told.lines;
      this.cue(told?.settles ? "take" : what.kind);
      // What she has just been asked to do is what she is doing.
      if (told?.first && !told.settles) this.goal = told.id;
      this.talk = { name: what.name, pages: lines.map((line) => wrapText(line, 224, 1)), page: 0 };
      this.mage.still();
      if (what.kind === "bless") this.mage.life = this.mage.power = 1;
      if (told?.settles) {
        this.satchel.fill();
        this.mage.life = this.mage.power = 1;
        const { item } = told.settles;
        if (item) this.carried.splice(this.carried.indexOf(item), 1);
        this.next = "YOUR SATCHEL IS FULL";
      } else if (told?.first) this.next = "FOLLOW THE GOLD MARK";
    } else if (what.kind === "pickup") {
      this.taken.add(actor.id);
      this.cue("take");
      this.take(what.item);
      this.notice = { text: what.onTake, until: this.t + 3.5 };
    } else if (what.kind === "stone") {
      this.touch(what.which);
    } else if (what.kind === "waystone") {
      this.waystone = actor.id;
      this.standing = [...stoneActors(this.awake), ...waystoneActors(this.waystone)];
      this.cue("bless");
      this.mage.life = this.mage.power = 1;
      this.say("YOU WILL WAKE HERE IF YOU FALL");
    } else if (what.kind === "enter") {
      // Remember the doorway so "go back down" returns you to it.
      const site = SITES[what.site];
      if (!site) return;
      this.cue("stairs");
      this.returns.push({ interior: this.interior, cam: { ...this.cam } });
      this.interior = site;
      this.waves = [];
      this.cam = entryOf(site);
      this.mage.still();
      this.transitionLock = true;
    } else if (what.kind === "roof") {
      this.cue("stairs");
      this.returns.push({ interior: this.interior, cam: { ...this.cam } });
      this.onRoof = true;
      this.cam = roofEntry();
      this.mage.still();
    } else {
      this.leaveInterior();
    }
  }

  /** Back one storey: roof to stair, stair to hall, hall or room to outdoors. */
  private leaveInterior(): void {
    const back = this.returns.pop();
    this.cue(this.onRoof || back?.interior ? "stairs" : "doorOpen");
    if (this.onRoof) {
      this.onRoof = false;
      this.interior = back?.interior ?? TOWER_INTERIOR;
      this.cam = { ...(back?.cam ?? entryOf(TOWER_INTERIOR)) };
      this.mage.still();
      return;
    }
    this.interior = back?.interior ?? null;
    this.waves = [];
    this.cam = { ...(back?.cam ?? this.doorstep) };
    this.mage.still();
    this.transitionLock = true;
  }

  /** What the overlay should show this frame. */
  private overlay(): OverlayState {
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

  /** The fighting keys, one at a time, until she has used each in earnest. */
  private hint(): string | null {
    if (this.word && this.t < this.word.until) return this.word.text;
    this.word = this.next ? { text: this.next, until: this.t + 4 } : null;
    this.next = null;
    if (this.word) return this.word.text;
    if (this.interior || this.onRoof) return null;
    if (this.wrath.angry) return "YOU HAVE ANGERED THE WYRM";
    if (this.fray.hunted()) {
      if (this.t - this.baffled < 3) return "SHIELDED   CHARGE UP TO BREAK THROUGH";
      const next = HINTS.find(([key]) => !this.learned.has(key));
      return next ? next[1] : null;
    }
    if (this.mage.life < 0.6 && this.calm > 0.5 && !this.onLey()) return "THE LEYLINE WILL MEND YOU";
    if (!this.learned.has("turn")) return "ARROWS TURN   A AND D SLIDE";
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
    const outside = !this.interior && !this.onRoof;
    for (const door of DOORWAYS) {
      const open = this.doors.get(door.id) ?? 0;
      let wants = outside && this.atDoor(door, door.noticeAt);
      if (door.site === "keep") {
        const shut = wants && this.barred();
        if (shut) {
          wants = false;
          this.word = { text: "BARRED   BOTH GUARDS MUST FALL", until: this.t + 0.6 };
          if (!this.refused) this.cue("barred");
        }
        this.refused = shut;
      }
      const next = wants
        ? Math.min(1, open + dt / DOOR_OPEN_TIME)
        : Math.max(0, open - dt / DOOR_SHUT_TIME);
      if (wants && open === 0) this.cue("doorOpen");
      if (!wants && open > 0 && next <= 0) this.cue("doorShut");
      if (next <= 0) this.doors.delete(door.id);
      else this.doors.set(door.id, next);
    }
  }

  /** The keep's gate stays shut for as long as either of its guards stands. */
  private barred(): boolean {
    return this.fray.sealed().some(Boolean);
  }

  /** Walk into an open door to cross; press the key at the arch to leave. */
  private checkDoorways(): void {
    if (this.interior || this.onRoof) {
      // Leaving is deliberate — walk to the lit arch and press the key.
      // Drifting over a tile used to teleport you out with no warning.
      if (this.interior && !onExit(this.interior, this.cam.x, this.cam.y)) {
        this.transitionLock = false;
      }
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
    const site = SITES[mouth.site];
    if (!site) return;
    // Step back out facing away from the building, clear of the threshold.
    this.doorstep = { x: mouth.x, y: mouth.doorstepY, yaw: Math.PI };
    this.returns.push({ interior: null, cam: { ...this.doorstep } });
    this.interior = site;
    this.waves = [];
    this.links = [];
    this.cam = entryOf(site);
    this.mage.still();
    this.transitionLock = true;
  }

  /** Name the ground she is standing on, for the panel caption. */
  private whereAmI(): string {
    if (this.onRoof) return "THE KEEP ROOF";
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
    const { x, y } = this.cam;
    const place = PLACES_BEYOND.find((p) => near(p, p.r));
    if (place) {
      this.seen.add(place.name);
      return place.name;
    }
    const land = landAt(x, y);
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
    this.hud.working = [0, this.mage.ward / WARD_TIME, this.fray.hush / HUSH_TIME, 0];
    this.hud.lifeforce = this.mage.life;
    this.hud.power = this.mage.power;
    this.hud.cam = this.cam;
    this.hud.guide = this.interior && !this.onRoof ? null : this.aim();
    this.hud.after = this.fray.foes.filter(isHunting);
    const blips = this.dialBlips;
    blips.length = 0;
    if (this.interior && !this.onRoof) {
      this.hud.plan = {
        rows: this.interior.plan,
        cell: CELL,
        leyCellX: this.interior.leyCellX,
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
      if (near(d.x, d.y)) blips.push({ x: d.x, y: d.y, kind: "friend" });
    }
    for (const a of [...this.standing, ...this.lost]) {
      if (a.interaction && !this.taken.has(a.id) && near(a.x, a.y)) blips.push({ x: a.x, y: a.y, kind: "item" });
    }
    for (const s of this.satchel.lying()) {
      if (near(s.x, s.y)) blips.push({ x: s.x, y: s.y, kind: "item" });
    }
    for (const d of this.drops.lying()) {
      if (near(d.x, d.y)) blips.push({ x: d.x, y: d.y, kind: "item" });
    }
    for (const f of this.fray.foes) {
      if (f.state === "dead" || !near(f.x, f.y)) continue;
      blips.push({ x: f.x, y: f.y, kind: "foe" });
    }
  }

  /** What a thing in a room is, to the map's eye. */
  private markOf(actor: Actor): MarkKind {
    const kind = actor.interaction?.kind;
    if (kind === "pickup") return "item";
    if (kind === "exit" || kind === "enter" || kind === "roof") return "way";
    return "friend";
  }

  /**
   * Everything the open map should mark. Built here rather than every frame:
   * the map is modal, so this runs while the world is stopped and the cost is
   * paid once per keypress instead of sixty times a second.
   */
  private mapState(): MapState {
    const cam = { x: this.cam.x, y: this.cam.y, yaw: this.cam.yaw };
    const common = {
      cam,
      sheet: this.sheet,
      seen: this.seen,
      stones: LEY_STONES,
      awake: this.awake,
      goal: this.aim(),
      todo: this.errands.open().map((e) => {
        // Once it is done the place to go is wherever they asked her.
        const to = (e.ready && this.denizens.find((d) => d.id === e.giver)) || e.at;
        return { id: e.id, text: e.ready ? `TELL THE ${e.who}` : e.short, x: to.x, y: to.y, ready: e.ready };
      }),
    };
    if (this.interior && !this.onRoof) {
      return {
        ...common,
        place: this.hud.place,
        plan: {
          rows: this.interior.plan,
          cell: CELL,
          leyCellX: this.interior.leyCellX,
        },
        marks: this.interior.actors
          .filter((a) => !this.taken.has(a.id))
          .map((a) => ({ x: a.x, y: a.y, kind: this.markOf(a) })),
      };
    }
    const near = (x: number, y: number) =>
      Math.hypot(x - this.cam.x, y - this.cam.y) <= MAP_MARK_RANGE;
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
    const open = !this.interior && !this.onRoof;
    return {
      foes: open ? this.fray.foes : [],
      orbs: open ? this.fray.orbs : [],
      marks: open ? this.fray.marks : [],
      lock: this.lock,
      wyrm: open ? this.fireView() : null,
      seal: this.fray.sealed(),
      burning:
        open &&
        (this.inLava ||
          (this.wrath.mood === "breathing" &&
            Math.hypot(this.wrath.tipX - this.cam.x, this.wrath.tipY - this.cam.y) < 26)),
      column: open ? mageColumn({ ...this.cam, aside: this.aside }) : 128,
      blinking: this.mage.mercy > 0,
      fallen: this.down > 0 ? FALL_TIME - this.down : null,
      waves: this.waves,
      pose: this.pose(),
      ward: this.mage.ward,
      cast: this.t - this.last.at < 1.2 ? { ...this.last, age: this.t - this.last.at } : null,
    };
  }

  private pose(): HeroPose {
    const since = this.t - Math.max(this.loosedAt, this.last.at);
    return {
      charge: this.mage.charge,
      swing: this.swing ? Math.min(1, this.swing.age / SWING.lasts) : null,
      loosed: since < 0.3 ? since : null,
      pace: this.mage.pace(),
    };
  }

  /** The whole picture goes red with a blow, dark with a fall, and pale on waking. */
  private stain(palette: PaletteTable): PaletteTable {
    const hurt = this.down > 0 ? 0 : (this.mage.smart / 0.4) * 0.42;
    const dark = this.down > 0 ? Math.min(0.82, (FALL_TIME - this.down) / 2.4) : 0;
    const pale = this.woke > 0 ? this.woke * 0.8 : 0;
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
      dark > 0 && (i === BC || i === C) ? ink : ([to(ink[0], 0), to(ink[1], 1), to(ink[2], 2)] as const),
    );
  }

  render(screen: Screen): void {
    // A room with its own light paints in its own table. Otherwise indoors
    // the camera is in room coordinates, so a building takes the palette of
    // the ground it stands on rather than of the origin.
    const room = this.room();
    const ground = room ? this.doorstep : this.mapOpen ? sheetLight(this.sheet, this.cam.x, this.cam.y) : this.cam;
    const house = room?.material === "timber" && lowSun() && !this.mapOpen;
    screen.palette = house
      ? roomPalette(room)
      : (sixteenBit() && room && room.material !== "timber" ? HALL : room?.palette) ?? paletteAt(ground.x, ground.y);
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
    if (this.onRoof) {
      // The outdoor renderer, eye raised to the leads: the moor below is the
      // real one, only the battlements are local scenery.
      renderFrame(
        screen,
        this.cam,
        [...ROOF_PROPS, ...ROOF_ACTORS.map(halo)],
        this.hud,
        this.t,
        overlay,
        OMIT_ON_ROOF,
        ROOF_PLATFORM,
        this.lightning ?? undefined,
        this.doors,
        this.fightView(),
      );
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
      if (this.lightning) drawLightning(screen, this.cam, this.t, this.lightning, null, this.pose());
      drawOverlay(screen, this.hud, this.t, overlay, this.fightView());
      return;
    }
    const foes = this.fray.foes
      .filter((f) => f.state !== "dead")
      .map((f) => ({
        ...f,
        energy: f.life < f.whole || f.id === this.lock ? f.life / f.whole : undefined,
        stopped: f.state === "held" ? f.heldAt : undefined,
        stance: poseOf(f),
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
    const view: CameraState = { ...this.cam, aside: this.aside };
    if (shake > 0) {
      view.yaw += Math.sin(this.t * 71) * shake;
      view.elev = Math.sin(this.t * 53) * shake * 26;
    }
    renderFrame(
      screen,
      view,
      [...foes, ...this.satchel.shown(this.t), ...this.drops.shown(this.t, this.down > 0 ? null : this.along(BOLT_RANGE).keg), ...this.denizens.map(halo).map(posed), ...[...this.standing, ...this.lost.filter((a) => !this.taken.has(a.id))].map(halo), ...this.fray.fallen(this.t)],
      this.hud,
      this.t,
      overlay,
      undefined,
      undefined,
      this.lightning ?? undefined,
      this.doors,
      this.fightView(),
    );
  }
}
