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
// which nothing else comes for her unless she walks right on to it.

import { deathBillboard, type DeathStyle } from "@/lib/rpg/death";
import { GARGOYLE, GHOUL, RAVEN, SPIDER } from "@/lib/rpg/bestiary";
import type { Billboard } from "@/lib/rpg/projection";
import {
  REFERENCE_BRUTE,
  REFERENCE_GOBLIN,
  REFERENCE_SKELETON,
  REFERENCE_WRAITH,
} from "@/lib/rpg/reference-art.generated";
import { hash, type Sprite } from "@/lib/rpg/screen";
import type { Cue } from "@/lib/rpg/sound";
import type { Cry, Mood } from "@/lib/rpg/voices";
import type { Stance } from "@/lib/rpg/sculpt";
import { CAMP_POS, GRAVES_POS, HENGE_POS, ROOKERY_POS, resolveMove } from "@/lib/rpg/world";

export type Kind = "goblin" | "orc" | "ghoul" | "spider" | "wraith" | "raven" | "gargoyle";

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
};

/**
 * Who lives where. Each race keeps to the ground that suits it, and the lairs
 * stand far enough apart that a fight at one is not a fight at the next.
 */
const LAIRS: Readonly<Record<string, ReadonlyArray<{
  kind: Kind; x: number; y: number; h: number; phase: number;
  /** What it sits on until it is roused. */
  perch?: number;
}>>> = {
  // Waiting by the road north, off to one side of it.
  road: [
    { kind: "goblin", x: 96, y: 462, h: 19, phase: 0 },
    { kind: "goblin", x: 142, y: 498, h: 18, phase: 1.3 },
    { kind: "goblin", x: 128, y: 440, h: 18, phase: 3.9 },
  ],
  // Round a fire where the moor meets the greenwood.
  camp: [
    { kind: "goblin", x: CAMP_POS.x - 26, y: CAMP_POS.y - 38, h: 19, phase: 2.6 },
    { kind: "goblin", x: CAMP_POS.x + 28, y: CAMP_POS.y - 2, h: 18, phase: 0.7 },
    { kind: "goblin", x: CAMP_POS.x - 4, y: CAMP_POS.y + 38, h: 20, phase: 4.1 },
    { kind: "goblin", x: CAMP_POS.x + 40, y: CAMP_POS.y + 36, h: 18, phase: 5.4 },
    { kind: "goblin", x: CAMP_POS.x + 16, y: CAMP_POS.y - 48, h: 19, phase: 1.8 },
  ],
  // A flock over the south of the dead wood.
  rookery: [0, 1, 2, 3, 4, 5].map((i) => ({ kind: "raven" as const, ...ROOKERY_POS, h: 13 + (i % 2), phase: i * 1.05 })),
  // Deep in it, clear of the stones and the hermit both.
  web: [
    { kind: "spider", x: -600, y: 610, h: 14, phase: 2.2 },
    { kind: "spider", x: -648, y: 566, h: 15, phase: 5 },
    { kind: "spider", x: -585, y: 668, h: 14, phase: 0.3 },
    { kind: "spider", x: -650, y: 640, h: 16, phase: 3.4 },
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
  // The keep's own: two on the road at the gate, and two on its towers.
  gate: [
    { kind: "orc", x: -62, y: 1078, h: 26, phase: 0.4 },
    { kind: "orc", x: 66, y: 1096, h: 27, phase: 3.1 },
  ],
  towers: [
    { kind: "gargoyle", x: -108, y: 1236, h: 25, phase: 0, perch: 120 },
    { kind: "gargoyle", x: 108, y: 1236, h: 25, phase: 2, perch: 104 },
  ],
};

export type State = "idle" | "alert" | "hunt" | "warn" | "strike" | "recover" | "reel" | "held" | "home" | "dead";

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
  /** Seconds left of having just been hurt. */
  smart: number;
  /** Seconds since she was last near enough to bother with. */
  lost: number;
  /** Seconds it cannot be shaken for. */
  firm: number;
  /** One blow to an attack. */
  landed: boolean;
  /** Hits taken since a wraith last slipped away. */
  stung: number;
  /** Seconds of the stream that have gone into it, dying away. */
  soaked: number;
  /** Seconds until it will cry out again. */
  hoarse: number;
  /** How far off the ground it is, for what has wings; and where it sits. */
  up: number;
  perch: number;
  /** When it was stopped where it stood, and how it was standing. */
  heldAt: number;
  heldAs?: Stance;
  /** Which way round her it drifts while waiting. */
  drift: 1 | -1;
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
}

/** Something that happened somewhere, for whoever is drawing. */
export interface Mark {
  what: "slam" | "land" | "block" | "vanish" | "burst" | "held";
  x: number;
  y: number;
  at: number;
}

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
  /** On ground they will not cross into, or under a roof. */
  safe: boolean;
}

export interface Blow {
  harm: number;
  fromX: number;
  fromY: number;
}

/** "block" is a shield doing its job. */
export type Outcome = "hit" | "block" | "kill";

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
const SWING_COS = Math.cos(1.05);
const LAND_WIDE = 15;
const STOOP = 210;
export const DROP_WIDE = 23;
const DROP_FROM = 64;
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
};
/** No more than this many attack at once, and never two together. */
const AT_ONCE = 2;
const STAGGERED = 0.8; // long enough to be out of one's way before the next
/** Once shaken it stands firm this long, or charge after charge would hold it. */
const FIRM = 2.4;
/** Warnings from behind her are longer by this much. */
const UNSEEN = 1.6;
/** How long the stream must be kept on a thing to shake it out of what it is doing. */
const SHAKEN = 0.45;
/** Beyond this from its own ground it lets her go. */
const LEASH = 230;
/** With a lair dealt with, how long nothing else comes for her; and if she only ran. */
const LULL = 24;
const BREATHER = 12;
/** In a lull, or with a fight on already, she has to walk on to one to rouse it. */
const TRODDEN = 44;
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
  /** Seconds left of nothing here being able to stir. */
  hush = 0;
  /** The lairs whose last has fallen, and where, for whoever wants to know. */
  readonly ended: { pack: string; x: number; y: number }[] = [];
  /** Seconds left of being let alone. */
  lull = BREATHER;
  /** Whether anything was after her a moment ago. */
  private roused = false;
  private gap = 0;
  private dice = 1;

  constructor() {
    this.foes = Object.entries(LAIRS).flatMap(([pack, all]) =>
      all.map((r, i): Foe => {
        const k = KINDS[r.kind];
        const perch = r.perch ?? k.flies ?? 0;
        return {
          id: `${pack}-${i + 1}`, kind: r.kind, pack, sprite: k.sprite, lod: k.lod, height: r.h,
          x: r.x, y: r.y, homeX: r.x, homeY: r.y, phase: r.phase,
          state: "idle", clock: 0, warning: k.warn, life: k.life, rest: 0,
          aimX: 0, aimY: 1, landX: 0, landY: 0, shoveX: 0, shoveY: 0,
          smart: 0, lost: 0, firm: 0, landed: false, stung: 0, soaked: 0, hoarse: 0,
          up: perch, perch, elevate: perch || undefined, heldAt: 0,
          drift: hash(r.x + i * 7, r.y) & 1 ? 1 : -1, diedAt: 0,
        };
      }),
    );
  }

  /** Anything awake and after her. */
  hunted(): boolean {
    return this.foes.some((f) => HUNTING.has(f.state)) || this.orbs.length > 0;
  }

  /** Everything forgets her and is as it was: she has died, or a new day. */
  restore(): void {
    for (const f of this.foes) this.revive(f);
    this.orbs.length = this.ended.length = 0;
    this.marks = [];
    this.hush = 0;
    this.lull = BREATHER;
    this.roused = false;
  }

  private revive(f: Foe): void {
    f.x = f.homeX;
    f.y = f.homeY;
    f.life = KINDS[f.kind].life;
    f.rest = f.smart = f.lost = f.firm = f.stung = f.soaked = f.shoveX = f.shoveY = 0;
    f.up = f.perch;
    this.enter(f, "idle");
  }

  private enter(f: Foe, state: State): void {
    f.state = state;
    f.clock = 0;
    if (state !== "strike" && state !== "held") f.elevate = f.up || undefined;
  }

  /** It gives voice. What it says when hurt it cannot say ten times a second. */
  private cry(f: Foe, mood: Mood): void {
    if (mood === "hurt") {
      if (f.hoarse > 0) return;
      f.hoarse = 0.5;
    }
    // With nobody listening they must not pile up.
    if (this.calls.length < 16) this.calls.push({ cry: `${f.kind}-${mood}`, x: f.x, y: f.y, pitch: 0.92 + (hash(f.homeX | 0, (f.phase * 10) | 0) % 16) / 100 });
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
    if (this.hush > 0) {
      this.hush = Math.max(0, this.hush - dt);
      if (this.hush === 0) this.thaw(her);
    }
    if (this.marks.length > 0) this.marks = this.marks.filter((m) => t - m.at < 1);
    let busy = 0;
    let after: string | null = null;
    for (const f of this.foes) {
      if (f.state === "warn" || f.state === "strike") busy++;
      if (HUNTING.has(f.state)) after = f.pack;
    }
    // One fight at a time, and then a rest from it.
    this.lull = Math.max(0, this.lull - dt);
    if (this.roused && !after) {
      this.lull = Math.max(this.lull, BREATHER);
    }
    this.roused = after !== null;
    const wary = (f: Foe) => this.lull > 0 || (after !== null && after !== f.pack);
    // What is up out of her way need not mind her at all.
    const heed = (f: Foe, far: number) => (!wary(f) ? far : KINDS[f.kind].flies ? 0 : TRODDEN);

    for (const f of this.foes) {
      const k = KINDS[f.kind];
      f.clock += dt;
      f.rest = Math.max(0, f.rest - dt);
      f.smart = Math.max(0, f.smart - dt);
      f.firm = Math.max(0, f.firm - dt);
      f.hoarse = Math.max(0, f.hoarse - dt);
      f.soaked = Math.max(0, f.soaked - dt * 0.5);
      this.soar(f, k, dt, t);
      if (f.state === "dead") {
        const far = Math.hypot(her.x - f.homeX, her.y - f.homeY) > RETURN_BEYOND;
        if (f.clock > RETURN_AFTER && far) this.revive(f);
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
      const ux = dx / d;
      const uy = dy / d;

      if (HUNTING.has(f.state) && f.state !== "held") {
        f.lost = d > 300 || her.safe ? f.lost + dt : 0;
        const strayed = Math.hypot(f.x - f.homeX, f.y - f.homeY) > LEASH;
        // It finishes what it has started, then gives up.
        if ((f.lost > (her.safe ? 0.4 : 2.5) || strayed) && f.state !== "strike") {
          this.enter(f, "home");
        }
      }

      switch (f.state) {
        case "idle":
          this.linger(f, k, dt, t, wary(f) && d < WARY, ux, uy);
          if (!her.safe && this.hush <= 0 && d < heed(f, k.notice)) this.wake((after = f.pack));
          break;

        case "home": {
          const [hx, hy] = ground(f, t);
          const gx = hx - f.x;
          const gy = hy - f.y;
          const far = Math.hypot(gx, gy);
          const pace = k.speed * 0.8 * dt;
          if (far <= pace + 0.6) {
            f.life = k.life;
            this.enter(f, "idle");
          } else this.step(f, (gx / far) * pace, (gy / far) * pace, true);
          if (!her.safe && this.hush <= 0 && d < heed(f, k.notice * 0.8) && far < LEASH * 0.6) this.wake((after = f.pack));
          break;
        }

        case "alert":
          if (f.clock > 0.45) this.enter(f, "hunt");
          break;

        case "hunt": {
          this.stalk(f, k, d, ux, uy, dt);
          if (f.rest <= 0 && d < k.reach && busy < AT_ONCE && this.gap <= 0) {
            busy++;
            this.gap = STAGGERED;
            const seen = ux * her.fx + uy * her.fy < -0.55;
            f.warning = k.warn * (seen ? 1 : UNSEEN);
            this.enter(f, "warn");
            this.cues.push("warn");
            this.cry(f, "rage");
          }
          break;
        }

        case "warn": {
          const left = f.warning - f.clock;
          if (left > k.lock) {
            // Aimed where she will be if she goes on round it as she is going,
            // so sliding steadily one way is no answer; stopping, or turning
            // back, once the aim is fixed always is.
            const until = left + FLIGHT[f.kind] * d;
            const round = Math.max(-1.3, Math.min(1.3, ((her.vy * ux - her.vx * uy) / d) * until));
            const far = Math.max(12, d + (her.vx * ux + her.vy * uy) * until);
            f.aimX = ux * Math.cos(round) - uy * Math.sin(round);
            f.aimY = uy * Math.cos(round) + ux * Math.sin(round);
            const leap = Math.min(far, k.reach + 30);
            f.landX = f.x + f.aimX * leap;
            f.landY = f.y + f.aimY * leap;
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
              const { aimX: ax, aimY: ay } = f;
              this.orbs.push({ x: f.x + ax * 8, y: f.y + ay * 8, vx: ax * ORB_SPEED, vy: ay * ORB_SPEED, left: 3, harm: k.harm });
              this.cues.push("orb");
            } else this.cues.push(f.kind === "orc" || f.kind === "gargoyle" ? "slam" : "swing");
          }
          break;
        }

        case "strike": {
          const hit = this.strike(f, k, d, ux, uy, dt, t);
          if (hit && !f.landed) {
            f.landed = true;
            blows.push({ harm: k.harm, fromX: f.x, fromY: f.y });
          }
          if (f.clock >= k.strike) {
            f.rest = k.recover + k.rest * (0.7 + this.roll() * 0.6);
            this.enter(f, "recover");
          }
          break;
        }

        case "recover":
          if (f.clock >= k.recover) this.enter(f, "hunt");
          break;

        case "reel":
          if (f.clock >= 0.55) this.enter(f, "hunt");
          break;
      }
    }

    for (let i = this.orbs.length - 1; i >= 0; i--) {
      const o = this.orbs[i];
      const nx = o.x + o.vx * dt;
      const ny = o.y + o.vy * dt;
      const free = resolveMove(o.x, o.y, nx, ny);
      o.left -= dt;
      const struck = Math.hypot(nx - her.x, ny - her.y) < HER + ORB_WIDE;
      if (struck) blows.push({ harm: o.harm, fromX: nx - o.vx, fromY: ny - o.vy });
      if (struck || o.left <= 0 || free.x !== nx || free.y !== ny || her.safe) {
        this.marks.push({ what: "burst", x: nx, y: ny, at: t });
        this.orbs.splice(i, 1);
        continue;
      }
      o.x = nx;
      o.y = ny;
    }
    return blows;
  }

  /** About its own business; but it has seen what became of the others. */
  private linger(f: Foe, k: Temper, dt: number, t: number, wary: boolean, ux: number, uy: number): void {
    const [gx, gy] = ground(f, t);
    const far = Math.hypot(gx - f.x, gy - f.y);
    if (wary && !k.flies) {
      if (Math.hypot(f.x - ux - f.homeX, f.y - uy - f.homeY) < GIVES) this.step(f, -ux * k.speed * dt, -uy * k.speed * dt);
    } else if (far > k.speed * dt) {
      this.step(f, ((gx - f.x) / far) * k.speed * 0.6 * dt, ((gy - f.y) / far) * k.speed * 0.6 * dt, true);
    } else [f.x, f.y] = [gx, gy];
  }

  private wake(pack: string): void {
    let first = true;
    for (const f of this.foes) {
      if (f.pack !== pack || (f.state !== "idle" && f.state !== "home")) continue;
      f.lost = 0;
      // They do not all come at once.
      f.rest = 0.5 + this.roll() * 0.9;
      this.enter(f, "alert");
      if (first) this.cry(f, "call");
      first = false;
    }
  }

  /** Close to its own distance, drift round her, and keep out of each other's way. */
  private stalk(f: Foe, k: Temper, d: number, ux: number, uy: number, dt: number): void {
    // When it is ready it comes in to where it can strike from.
    const want = f.rest <= 0 ? Math.min(k.stand, k.reach * 0.85) : k.stand;
    const off = d - want;
    const press = Math.max(-1, Math.min(1, off / 14));
    const side = Math.abs(off) < 40 ? (f.kind === "spider" || f.kind === "raven" ? 0.85 : 0.4) * f.drift : 0;
    let vx = ux * press - uy * side;
    let vy = uy * press + ux * side;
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
    if (!this.step(f, (vx / n) * k.speed * dt, (vy / n) * k.speed * dt, k.flies !== undefined)) f.drift = f.drift === 1 ? -1 : 1;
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
      this.marks.push({ what: "land", x: f.x, y: f.y, at: t });
      return Math.hypot(f.x - f.landX, f.y - f.landY) < 12 && d < LAND_WIDE + HER;
    }
    if (f.kind === "raven") {
      // Down through her and up again; only the bottom of it can touch her.
      this.step(f, f.aimX * STOOP * dt, f.aimY * STOOP * dt, true);
      const low = Math.sin(p * Math.PI);
      f.up = (k.flies ?? 0) * (1 - low) + 9 * low;
      f.elevate = f.up;
      return low > 0.62 && d < GOBLIN_WIDE + HER;
    }
    if (f.kind === "gargoyle") {
      f.up = DROP_FROM * (1 - p * p);
      f.elevate = f.up || undefined;
      if (p < 1 || f.landed) return false;
      this.marks.push({ what: "slam", x: f.x, y: f.y, at: t });
      return d < DROP_WIDE + HER;
    }
    if (f.kind === "orc") {
      if (p < 1) return false;
      const sx = f.x + f.aimX * SLAM_AHEAD;
      const sy = f.y + f.aimY * SLAM_AHEAD;
      this.marks.push({ what: "slam", x: sx, y: sy, at: t });
      return Math.hypot(d * ux + f.x - sx, d * uy + f.y - sy) < SLAM_WIDE + HER;
    }
    if (f.kind === "ghoul") {
      this.step(f, f.aimX * 60 * dt, f.aimY * 60 * dt);
      return d < SWING_REACH && ux * f.aimX + uy * f.aimY > SWING_COS;
    }
    return false;
  }

  /** Move, sliding on walls and stones. False if it got nowhere. */
  private step(f: Foe, mx: number, my: number, through = false): boolean {
    if (through) {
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

  /** The nearest thing a bolt along (fx, fy) would meet. */
  aimed(x: number, y: number, fx: number, fy: number, range: number): Foe | null {
    let best: Foe | null = null;
    let near = range;
    for (const f of this.foes) {
      if (f.state === "dead") continue;
      const dx = f.x - x;
      const dy = f.y - y;
      const along = dx * fx + dy * fy;
      if (along < 4 || along > near) continue;
      // Kinder with distance, where a hair's turn is a wide miss.
      if (Math.abs(dx * fy - dy * fx) > Math.max(12, f.height * 0.55, along * 0.15)) continue;
      best = f;
      near = along;
    }
    return best;
  }

  /** Put a bolt into something. */
  hurt(f: Foe, fx: number, fy: number, t: number): Outcome {
    this.stir(f);
    if (f.kind === "ghoul" && (f.state === "hunt" || f.state === "alert")) {
      this.cues.push("block");
      this.marks.push({ what: "block", x: f.x, y: f.y, at: t });
      return "block";
    }
    f.life -= 1;
    f.smart = 0.14;
    this.cues.push("hit");
    if (this.spent(f, t)) return "kill";
    this.cry(f, "hurt");
    const push = 70 * (f.kind === "orc" ? 0.4 : 1);
    f.shoveX = fx * push;
    f.shoveY = fy * push;
    if (f.state !== "held" && f.kind === "wraith" && ++f.stung >= 2) this.slip(f, t);
    return "hit";
  }

  /**
   * `dt` seconds of the stream, doing `harm`. It goes round a shield, and kept
   * up it shakes a thing out of whatever it had begun.
   */
  sear(f: Foe, harm: number, dt: number, fx: number, fy: number, t: number): Outcome {
    this.stir(f);
    f.life -= harm;
    // It flickers. White for as long as it lasted, there would be nothing to see.
    if (Math.floor(t * 9) & 1) f.smart = 0.07;
    if (this.spent(f, t)) return "kill";
    this.cry(f, "hurt");
    const push = f.kind === "orc" || f.kind === "gargoyle" ? 14 : 34;
    f.shoveX = fx * push;
    f.shoveY = fy * push;
    f.soaked += dt * 1.5;
    if (f.state === "held" || f.soaked < SHAKEN) return "hit";
    if (f.kind === "wraith") {
      f.soaked = 0;
      this.slip(f, t);
    } else if (f.state !== "strike" && f.firm <= 0) {
      f.soaked = 0;
      f.firm = FIRM;
      this.enter(f, "reel");
    }
    return "hit";
  }

  /** Where the stream goes on to from the thing it has hold of: the nearest others after her. */
  beside(f: Foe, reach: number, most: number): Foe[] {
    return this.foes
      .filter((o) => o !== f && HUNTING.has(o.state) && Math.hypot(o.x - f.x, o.y - f.y) < reach)
      .sort((a, b) => Math.hypot(a.x - f.x, a.y - f.y) - Math.hypot(b.x - f.x, b.y - f.y))
      .slice(0, most);
  }

  /** Whatever else it was doing, it knows about her now. */
  private stir(f: Foe): void {
    if (f.state === "idle" || f.state === "home") this.wake(f.pack);
    f.lost = 0;
  }

  private spent(f: Foe, t: number): boolean {
    if (f.life > 0) return false;
    this.kill(f, t);
    this.cry(f, "die");
    return true;
  }

  private kill(f: Foe, t: number): void {
    this.enter(f, "dead");
    f.diedAt = t;
    if (this.foes.every((o) => o.pack !== f.pack || o.state === "dead")) {
      this.ended.push({ pack: f.pack, x: f.x, y: f.y });
      // Here, not when the fight is seen to end: a blast can clear a lair that
      // never woke, and there is no fight to end.
      this.lull = LULL;
    }
  }

  /**
   * A wave that has got as far as `out` from (x, y). No shield is any use
   * against it. `had` is everyone it has met already: they run in as it runs
   * out, and would be over its edge between one frame and the next if only the
   * edge counted. Returns how many it met this time.
   */
  sweep(x: number, y: number, out: number, had: Set<string>, harm: number, t: number): number {
    let met = 0;
    const fell = new Set<Kind>();
    for (const f of this.foes) {
      if (f.state === "dead" || had.has(f.id)) continue;
      const dx = f.x - x;
      const dy = f.y - y;
      const d = Math.hypot(dx, dy) || 0.001;
      if (d > out) continue;
      had.add(f.id);
      met++;
      this.stir(f);
      f.life -= harm;
      f.smart = 0.14;
      if (f.life <= 0) {
        this.kill(f, t);
        // One voice for however many of a kind went together.
        if (!fell.has(f.kind)) this.cry(f, "die");
        fell.add(f.kind);
      } else {
        f.shoveX = (dx / d) * 260;
        f.shoveY = (dy / d) * 260;
      }
    }
    this.burst(t, (o) => Math.hypot(o.x - x, o.y - y) <= out);
    return met;
  }

  /** Put out the bolts in the air that `which` picks. */
  private burst(t: number, which: (o: Orb) => boolean): void {
    for (let i = this.orbs.length - 1; i >= 0; i--) {
      const o = this.orbs[i];
      if (!which(o)) continue;
      this.marks.push({ what: "burst", x: o.x, y: o.y, at: t });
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
      if (f.state === "dead" || Math.hypot(f.x - x, f.y - y) > reach) continue;
      if (f.state !== "held") {
        f.heldAt = t;
        f.heldAs = poseOf(f);
      }
      this.enter(f, "held");
      this.marks.push({ what: "held", x: f.x, y: f.y, at: t });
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
      const after = f.life < k.life || Math.hypot(f.x - her.x, f.y - her.y) < k.notice;
      this.enter(f, after && !her.safe ? "hunt" : "home");
    }
  }

  /** A wraith is hurt enough to be somewhere else. */
  private slip(f: Foe, t: number): void {
    f.stung = 0;
    this.marks.push({ what: "vanish", x: f.x, y: f.y, at: t });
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
    if (f.state === "warn") this.enter(f, "hunt");
  }

  /** The bodies, while there is anything left of them. */
  fallen(t: number): Billboard[] {
    const out: Billboard[] = [];
    for (const f of this.foes) {
      if (f.state !== "dead") continue;
      // What dies in the air comes down.
      const age = t - f.diedAt;
      const elevate = f.up > 0 ? Math.max(0, f.up - 170 * age * age) : undefined;
      const body = deathBillboard({ x: f.x, y: f.y, sprite: f.sprite, height: f.height, elevate }, f.diedAt, t, KINDS[f.kind].death);
      if (body) out.push(body);
    }
    return out;
  }
}

/** The states in which a thing is after her. */
const HUNTING: ReadonlySet<State> = new Set(["alert", "hunt", "warn", "strike", "recover", "reel", "held"]);
export const isHunting = (f: Foe) => HUNTING.has(f.state);

/** The pose it is held in, if it is not simply going about. */
export function poseOf(f: Foe): Stance | undefined {
  if (f.state === "held") return f.heldAs;
  if (f.state === "warn") return "wind";
  if (f.state === "strike" || (f.state === "recover" && f.clock < 0.3)) return "strike";
  return f.state === "idle" && f.kind === "gargoyle" ? "perch" : undefined;
}

/** Where it would be if it had never seen her: round its own patch, by the clock. */
function ground(f: Foe, t: number): [number, number] {
  if (f.kind === "gargoyle") return [f.homeX, f.homeY];
  if (f.kind === "raven") {
    // Round and round on the same air, one behind another.
    const a = t * 0.9 + f.phase;
    return [f.homeX + Math.sin(a) * 58, f.homeY + Math.cos(a) * 44];
  }
  const slow = f.kind === "wraith";
  const rate = slow ? 0.4 : 0.3;
  return [
    f.homeX + Math.sin(t * rate + f.phase) * (slow ? 46 : 40),
    f.homeY + Math.cos(t * rate * 0.8 + f.phase) * 30,
  ];
}
