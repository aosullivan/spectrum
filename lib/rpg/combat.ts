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
// the opening the dodge was for. A charged bolt breaks a warning off; a quick one
// never does. All of the numbers live in KINDS.

import { deathBillboard, type DeathStyle } from "@/lib/rpg/death";
import { GHOUL, SPIDER } from "@/lib/rpg/bestiary";
import type { Billboard } from "@/lib/rpg/projection";
import {
  REFERENCE_BRUTE,
  REFERENCE_GOBLIN,
  REFERENCE_SKELETON,
  REFERENCE_WRAITH,
} from "@/lib/rpg/reference-art.generated";
import { hash, type Sprite } from "@/lib/rpg/screen";
import type { Cue } from "@/lib/rpg/sound";
import { resolveMove } from "@/lib/rpg/world";

export type Kind = "goblin" | "orc" | "ghoul" | "spider" | "wraith";

interface Temper {
  sprite: Sprite;
  lod?: ReadonlyArray<{ minH: number; sprite: Sprite }>;
  death: DeathStyle;
  /** Bolts it takes: a quick one counts one, a charged one CHARGED_WEIGHT. */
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
}

/** How much a charged bolt counts for, against a quick one's one. */
export const CHARGED_WEIGHT = 3;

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
};

/** Who lives where, and who comes when whom is woken. */
const ROSTER: ReadonlyArray<{
  id: string; kind: Kind; x: number; y: number; h: number; phase: number; pack: string;
}> = [
  // The road north begins with two, off to one side of it.
  { id: "gob-1", kind: "goblin", x: 96, y: 372, h: 19, phase: 0, pack: "road" },
  { id: "gob-2", kind: "goblin", x: 142, y: 408, h: 18, phase: 1.3, pack: "road" },
  { id: "wraith-1", kind: "wraith", x: -96, y: 590, h: 26, phase: 0, pack: "drift" },
  // A camp of three.
  { id: "gob-3", kind: "goblin", x: 216, y: 640, h: 19, phase: 2.6, pack: "camp" },
  { id: "gob-4", kind: "goblin", x: 270, y: 676, h: 18, phase: 0.7, pack: "camp" },
  { id: "gob-5", kind: "goblin", x: 238, y: 716, h: 20, phase: 4.1, pack: "camp" },
  { id: "ghoul-1", kind: "ghoul", x: 46, y: 800, h: 23, phase: 1.9, pack: "bones" },
  // Spiders hunt the dead wood between the stones and the hermitage, clear of
  // both clearings, so neither place is walked into fighting.
  { id: "spider-1", kind: "spider", x: -600, y: 610, h: 14, phase: 2.2, pack: "web" },
  { id: "spider-5", kind: "spider", x: -648, y: 566, h: 15, phase: 5.0, pack: "web" },
  { id: "spider-2", kind: "spider", x: -330, y: 770, h: 15, phase: 0.3, pack: "hollow" },
  { id: "spider-4", kind: "spider", x: -378, y: 812, h: 14, phase: 3.6, pack: "hollow" },
  { id: "spider-3", kind: "spider", x: 300, y: 905, h: 14, phase: 1.1, pack: "verge" },
  { id: "wraith-2", kind: "wraith", x: 176, y: 890, h: 26, phase: 2.4, pack: "verge" },
  // The keep's approach.
  { id: "orc-1", kind: "orc", x: -96, y: 1030, h: 26, phase: 0.4, pack: "gate" },
  { id: "gob-6", kind: "goblin", x: -138, y: 1064, h: 19, phase: 5.2, pack: "gate" },
  { id: "orc-2", kind: "orc", x: 126, y: 1130, h: 27, phase: 3.1, pack: "warden" },
  { id: "ghoul-2", kind: "ghoul", x: -240, y: 1190, h: 22, phase: 0.8, pack: "barrow" },
];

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
  /** When it was stopped where it stood, and how it was standing. */
  heldAt: number;
  heldAs?: "wind" | "strike";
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

export interface CastResult {
  foe: Foe;
  /** "block" is a shield doing its job. */
  outcome: "hit" | "block" | "kill";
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
const ORB_SPEED = 98;
const ORB_WIDE = 7;
/** Seconds from letting fly to arriving, for each unit of distance. */
const FLIGHT: Record<Kind, number> = {
  goblin: 1 / GOBLIN_RUN,
  orc: 0,
  ghoul: 0,
  spider: 0.0046,
  wraith: 1 / ORB_SPEED,
};
/** No more than this many attack at once, and never two together. */
const AT_ONCE = 2;
const STAGGERED = 0.8; // long enough to be out of one's way before the next
/** Once shaken it stands firm this long, or charge after charge would hold it. */
const FIRM = 2.4;
/** Warnings from behind her are longer by this much. */
const UNSEEN = 1.6;
/** How much less they notice while someone else has her. */
const CROWDED = 0.4;
const LEASH = 260;
/** A dead thing is back on its ground this long after, if she is elsewhere. */
const RETURN_AFTER = 150;
const RETURN_BEYOND = 460;

export class Fray {
  readonly foes: Foe[];
  readonly orbs: Orb[] = [];
  /** Cleared by whoever reads them. */
  readonly cues: Cue[] = [];
  marks: Mark[] = [];
  /** Seconds left of nothing here being able to stir. */
  hush = 0;
  /** The bands whose last has fallen, and where, for whoever wants to know. */
  readonly ended: { pack: string; x: number; y: number }[] = [];
  private gap = 0;
  private dice = 1;

  constructor() {
    this.foes = ROSTER.map((r) => {
      const k = KINDS[r.kind];
      return {
        id: r.id, kind: r.kind, pack: r.pack, sprite: k.sprite, lod: k.lod, height: r.h,
        x: r.x, y: r.y, homeX: r.x, homeY: r.y, phase: r.phase,
        state: "idle", clock: 0, warning: k.warn, life: k.life, rest: 0,
        aimX: 0, aimY: 1, landX: 0, landY: 0, shoveX: 0, shoveY: 0,
        smart: 0, lost: 0, firm: 0, landed: false, stung: 0, heldAt: 0,
        drift: hash(r.x, r.y) & 1 ? 1 : -1, diedAt: 0,
      };
    });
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
  }

  private revive(f: Foe): void {
    f.x = f.homeX;
    f.y = f.homeY;
    f.life = KINDS[f.kind].life;
    f.rest = f.smart = f.lost = f.firm = f.stung = f.shoveX = f.shoveY = 0;
    f.elevate = undefined;
    this.enter(f, "idle");
  }

  private enter(f: Foe, state: State): void {
    f.state = state;
    f.clock = 0;
    if (state !== "strike" && state !== "held") f.elevate = undefined;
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
    const packs = new Set<string>();
    for (const f of this.foes) {
      if (f.state === "warn" || f.state === "strike") busy++;
      if (HUNTING.has(f.state)) packs.add(f.pack);
    }
    // One fight at a time: with others already at her, a pack has to be walked
    // into before it joins them.
    const heed = (pack: string) => (packs.size > 0 && !packs.has(pack) ? CROWDED : 1);

    for (const f of this.foes) {
      const k = KINDS[f.kind];
      f.clock += dt;
      f.rest = Math.max(0, f.rest - dt);
      f.smart = Math.max(0, f.smart - dt);
      f.firm = Math.max(0, f.firm - dt);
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
          [f.x, f.y] = ground(f, t);
          if (!her.safe && this.hush <= 0 && d < k.notice * heed(f.pack)) this.wake(f.pack);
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
          if (!her.safe && this.hush <= 0 && d < k.notice * 0.8 * heed(f.pack) && far < LEASH * 0.6) this.wake(f.pack);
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
            this.cues.push(f.kind === "orc" ? "warnHeavy" : "warn");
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
          if (left <= 0) {
            f.landed = false;
            this.enter(f, "strike");
            if (f.kind === "wraith") {
              const { aimX: ax, aimY: ay } = f;
              this.orbs.push({ x: f.x + ax * 8, y: f.y + ay * 8, vx: ax * ORB_SPEED, vy: ay * ORB_SPEED, left: 3, harm: k.harm });
              this.cues.push("orb");
            } else this.cues.push(f.kind === "orc" ? "slam" : "swing");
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

  private wake(pack: string): void {
    let first = true;
    for (const f of this.foes) {
      if (f.pack !== pack || (f.state !== "idle" && f.state !== "home")) continue;
      f.lost = 0;
      // They do not all come at once.
      f.rest = 0.5 + this.roll() * 0.9;
      this.enter(f, "alert");
      if (first) this.cues.push("alert");
      first = false;
    }
  }

  /** Close to its own distance, drift round her, and keep out of each other's way. */
  private stalk(f: Foe, k: Temper, d: number, ux: number, uy: number, dt: number): void {
    // When it is ready it comes in to where it can strike from.
    const want = f.rest <= 0 ? Math.min(k.stand, k.reach * 0.85) : k.stand;
    const off = d - want;
    const press = Math.max(-1, Math.min(1, off / 14));
    const side = Math.abs(off) < 40 ? (f.kind === "spider" ? 0.85 : 0.4) * f.drift : 0;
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
    if (!this.step(f, (vx / n) * k.speed * dt, (vy / n) * k.speed * dt)) f.drift = f.drift === 1 ? -1 : 1;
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
  hurt(f: Foe, charged: boolean, fx: number, fy: number, t: number): CastResult {
    const k = KINDS[f.kind];
    if (f.state === "idle" || f.state === "home") this.wake(f.pack);
    f.lost = 0;
    const guarded = f.kind === "ghoul" && (f.state === "hunt" || f.state === "alert");
    if (guarded && !charged) {
      this.cues.push("block");
      this.marks.push({ what: "block", x: f.x, y: f.y, at: t });
      return { foe: f, outcome: "block" };
    }
    f.life -= charged ? CHARGED_WEIGHT : 1;
    f.smart = 0.14;
    if (f.life <= 0) {
      this.kill(f, t);
      this.cues.push(k.death === "spirit" ? "banished" : "slain");
      return { foe: f, outcome: "kill" };
    }
    this.cues.push("hit");
    const push = (charged ? 210 : 70) * (f.kind === "orc" ? 0.4 : 1);
    f.shoveX = fx * push;
    f.shoveY = fy * push;
    if (f.state === "held") return { foe: f, outcome: "hit" };
    if (charged && f.state !== "strike" && f.firm <= 0) {
      f.firm = FIRM;
      this.enter(f, "reel");
    }
    if (f.kind === "wraith" && (charged || ++f.stung >= 2)) this.slip(f, t);
    return { foe: f, outcome: "hit" };
  }

  private kill(f: Foe, t: number): void {
    this.enter(f, "dead");
    f.diedAt = t;
    if (this.foes.every((o) => o.pack !== f.pack || o.state === "dead")) {
      this.ended.push({ pack: f.pack, x: f.x, y: f.y });
    }
  }

  /**
   * A wave going out from (x, y) that has got from `from` to `to`. No shield
   * is any use against it. Returns how many it met.
   */
  sweep(x: number, y: number, from: number, to: number, harm: number, t: number): number {
    let met = 0;
    let fell: DeathStyle | null = null;
    for (const f of this.foes) {
      if (f.state === "dead") continue;
      const dx = f.x - x;
      const dy = f.y - y;
      const d = Math.hypot(dx, dy) || 0.001;
      if (d > to || d <= from) continue;
      met++;
      if (f.state === "idle" || f.state === "home") this.wake(f.pack);
      f.life -= harm;
      f.smart = 0.14;
      f.lost = 0;
      if (f.life <= 0) {
        this.kill(f, t);
        fell = KINDS[f.kind].death;
      } else {
        f.shoveX = (dx / d) * 260;
        f.shoveY = (dy / d) * 260;
      }
    }
    // One sound for however many went together.
    if (fell) this.cues.push(fell === "spirit" ? "banished" : "slain");
    this.burst(t, (o) => Math.hypot(o.x - x, o.y - y) <= to);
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
        f.heldAs = f.state === "warn" ? "wind" : f.state === "strike" ? "strike" : undefined;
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
      const body = deathBillboard({ x: f.x, y: f.y, sprite: f.sprite, height: f.height }, f.diedAt, t, KINDS[f.kind].death);
      if (body) out.push(body);
    }
    return out;
  }
}

/** The states in which a thing is after her. */
const HUNTING: ReadonlySet<State> = new Set(["alert", "hunt", "warn", "strike", "recover", "reel", "held"]);
export const isHunting = (f: Foe) => HUNTING.has(f.state);

/** Where it would be if it had never seen her: round its own patch, by the clock. */
function ground(f: Foe, t: number): [number, number] {
  const slow = f.kind === "wraith";
  const rate = slow ? 0.4 : 0.3;
  return [
    f.homeX + Math.sin(t * rate + f.phase) * (slow ? 46 : 40),
    f.homeY + Math.cos(t * rate * 0.8 + f.phase) * 30,
  ];
}
