// The mage's own body: how she moves, what she can spend, what she can take.
//
// Rules only, like combat.ts. It is told what is held down and answers how far
// she goes this frame; the game decides whether there is a wall in the way.

import type { Cue } from "@/lib/rpg/sound";

export const TURN_RATE = 2.3; // rad/s
export const GLIDE_SPEED = 78; // world units/s
export const BOOST_SPEED = 140;
const REVERSE_SPEED = 52;
/** Sideways. It starts and turns about at once, because it is how she dodges. */
export const SLIDE_SPEED = 100;
const SLIDE_ACCEL = 900;
const ACCEL = 240;
/** Indoors she drifts a little slower: the chambers are close. */
const INDOOR_SCALE = 0.85;

/** Shares of a full bar. */
export const BOLT_COST = 0.09;
/** What gathering the whole of a charge takes. */
const CHARGE_COST = 0.5;
const POWER_BACK = 0.32;
/** Seconds after spending any before it starts to come back. */
const POWER_WAIT = 0.4;
/** Held this long, a press begins to gather, and this long after that it is full. */
const CHARGE_FROM = 0.16;
export const CHARGE_TIME = 3.4;
/** Let go with less than this of it and nothing goes. */
const CHARGE_LEAST = 0.1;
/** How fast it gathers with no power left, as a share of how fast it does with. */
const DRY = 0.5;
/** What a blow leaves of it. */
const JARRED = 0.5;
const CHARGING_SLOWS = 0.8;
export const FIRE_COOLDOWN = 0.26;
/** From one swing of the staff to the next. */
const SWING_COOLDOWN = 0.42;
/** A key pressed this much too soon still counts, as soon as it can. */
const EAGER = 0.2;

/** After a blow she cannot be struck again for this long. */
const MERCY = 0.95;
const THROWN = 190;
/** Speed a lunge begins at; it carries about an eighth of this. */
const LUNGE = 170;

/** As far as levels go, hers and theirs. */
export const TOP = 50;
/** What it takes to be done with the first level, and how much more with each after it. */
const FIRST = 12;
const STEEPER = 1.85;
const toNext = (level: number) => FIRST + (level - 1) * STEEPER;
/**
 * What an errand is worth, as a share of whatever level she is. By measure it
 * would be nothing late on, and early on three of them would be four levels.
 */
const ERRAND = 1 / 3;
/** What a thing is worth out of a lair she has cleared before, of what it was the first time. */
export const STALE = 1 / 4;

/** What level `earned` comes to, and how much of the way it is to the next. */
export function standing(earned: number): { level: number; along: number } {
  let level = 1;
  let left = earned;
  while (level < TOP && left >= toNext(level)) left -= toNext(level++);
  return { level, along: level < TOP ? left / toNext(level) : 1 };
}
/** `earned`, with an errand run. */
export const withErrand = (earned: number): number => earned + toNext(standing(earned).level) * ERRAND;

/** How far past full hearts can take her at the first level, and at the top. */
const PAST_FULL = [0.1, 0.9] as const;

export interface Held {
  forward: boolean;
  back: boolean;
  boost: boolean;
}

export class Mage {
  /** Of a full bar. Hearts can take it past 1, and nothing else does. */
  life = 1;
  /** All she has learnt by, from fights and from errands. It only goes up. */
  earned = 0;
  power = 1;
  speed = 0;
  /** Seconds the fire key has been down on this press. */
  private held = 0;
  /** How much has gathered in the staff, to 1. */
  charge = 0;
  /** Seconds left of the grace a blow buys her. */
  mercy = 0;
  /** Seconds left of nothing being able to touch her, but for the wyrm. */
  ward = 0;
  /** What she has been given, as shares of what she began with. `shade` is of what fire does to her, `thrift` of what a charge costs. */
  readonly gifts = { power: 1, hide: 1, staff: 1, pace: 1, shade: 1, thrift: 1 };
  /** What the going leaves of her pace: less than 1 in deep water. */
  drag = 1;
  /** Seconds left of having just been struck, for the screen to show. */
  smart = 0;
  private side = 0;
  private shoveX = 0;
  private shoveY = 0;
  /** How much of that is a step she took into a swing, and not a blow. */
  stepX = 0;
  stepY = 0;
  private wait = 0;
  private cooling = 0;
  /** The key has been down since a bolt went. */
  private gathering = false;
  private shotAsked = 0;
  /** The key has been down since a press that has yet to loose anything. */
  private waiting = false;
  readonly cues: Cue[] = [];

  restore(): void {
    this.life = this.power = 1;
    this.still();
    this.mercy = this.ward = this.smart = this.wait = this.cooling = 0;
  }

  /** Stop where she is: a conversation, a map, a doorway. */
  still(): void {
    this.speed = this.side = this.shoveX = this.shoveY = this.stepX = this.stepY = this.held = this.charge = this.shotAsked = 0;
    this.gathering = this.waiting = false;
  }

  /** The clocks that run whatever she is doing. `well` is standing on the ley. */
  tick(dt: number, well: boolean): void {
    this.smart = Math.max(0, this.smart - dt);
    this.mercy = Math.max(0, this.mercy - dt);
    this.ward = Math.max(0, this.ward - dt);
    this.cooling = Math.max(0, this.cooling - dt);
    this.wait = Math.max(0, this.wait - dt);
    if (this.wait === 0) {
      this.power = Math.min(1, this.power + POWER_BACK * this.gifts.power * (well ? 1.7 : 1) * dt);
    }
  }

  /**
   * How far she goes this frame. `across` is -1 to slide left, 1 right. Turning
   * is the caller's business.
   */
  move(dt: number, yaw: number, held: Held, across: number, indoors: boolean): { x: number; y: number } {
    const scale = (indoors ? INDOOR_SCALE : 1) * this.gifts.pace * this.drag * (this.charge > 0 ? CHARGING_SLOWS : 1);
    const reach = (now: number, want: number, by: number) =>
      now < want ? Math.min(want, now + by * dt) : Math.max(want, now - by * dt);
    const along = held.forward ? (held.boost ? BOOST_SPEED : GLIDE_SPEED) : held.back ? -REVERSE_SPEED : 0;
    this.speed = reach(this.speed, along * scale, ACCEL);
    this.side = reach(this.side, across * (held.boost ? BOOST_SPEED : SLIDE_SPEED) * scale, SLIDE_ACCEL);
    const fx = Math.sin(yaw);
    const fy = Math.cos(yaw);
    const x = (fx * this.speed + fy * this.side + this.shoveX) * dt;
    const y = (fy * this.speed - fx * this.side + this.shoveY) * dt;
    const keep = Math.max(0, 1 - dt * 8);
    this.shoveX = Math.abs(this.shoveX) < 3 ? 0 : this.shoveX * keep;
    this.shoveY = Math.abs(this.shoveY) < 3 ? 0 : this.shoveY * keep;
    this.stepX *= keep;
    this.stepY *= keep;
    return { x, y };
  }

  /** Off the ground, and off whichever foot is behind her: a jump from standing goes as far as one from a walk. */
  pushOff(held: Held, across: number): void {
    const scale = this.gifts.pace * this.drag;
    if (held.forward) this.speed = Math.max(this.speed, GLIDE_SPEED * scale);
    if (across !== 0) this.side = across * Math.max(across * this.side, SLIDE_SPEED * scale);
  }

  /** A step into a swing, to reach what is only just too far away. */
  lunge(yaw: number): void {
    this.shoveX += Math.sin(yaw) * LUNGE;
    this.shoveY += Math.cos(yaw) * LUNGE;
    this.stepX += Math.sin(yaw) * LUNGE;
    this.stepY += Math.cos(yaw) * LUNGE;
  }

  /** How fast she is going over the ground, of her fastest. */
  pace(): number {
    return Math.min(1, Math.hypot(this.speed, this.side) / BOOST_SPEED);
  }

  /**
   * What goes from the staff this instant: 0 for nothing, "bolt" for the one a
   * press looses at once, "swing" for the staff itself when there is no power
   * for one, or how full a charge was when the key was let up.
   * It gathers only as fast as there is power for it, and keeps what it has.
   */
  trigger(dt: number, pressed: boolean, down: boolean): "bolt" | "swing" | number {
    this.shotAsked = pressed ? EAGER : Math.max(0, this.shotAsked - dt);
    // A tap too soon is soon forgotten, but not a key that is still down: a swing
    // takes longer than EAGER, and the whole of that press would come to nothing.
    this.waiting = pressed || (this.waiting && down);
    if ((this.shotAsked > 0 || this.waiting) && this.cooling <= 0) {
      this.waiting = false;
      this.shotAsked = this.held = this.charge = 0;
      this.gathering = down;
      if (this.power < BOLT_COST) {
        // Power goes on coming back while she swings: it costs her none.
        this.cooling = SWING_COOLDOWN;
        this.cues.push("swing");
        return "swing";
      }
      this.spend(BOLT_COST);
      return "bolt";
    }
    if (!down) {
      const full = this.gathering ? this.charge : 0;
      this.gathering = false;
      this.held = this.charge = 0;
      if (full < CHARGE_LEAST) return 0;
      this.spend(0);
      return full;
    }
    if (!this.gathering) return 0;
    this.held += dt;
    if (this.held < CHARGE_FROM || this.charge >= 1) return 0;
    // With nothing left to spend it still gathers, but slowly: a key held down
    // and nothing coming of it is only ever taken for a fault.
    const pace = (dt * this.gifts.staff) / CHARGE_TIME;
    const cost = CHARGE_COST * this.gifts.thrift;
    const paid = Math.min(1 - this.charge, pace, this.power / cost);
    const more = Math.max(paid, Math.min(1 - this.charge, pace * DRY));
    this.charge += more;
    if (1 - this.charge < 1e-6) {
      this.charge = 1;
      this.cues.push("ready");
    }
    this.power = Math.max(0, this.power - paid * cost);
    this.wait = POWER_WAIT;
    return 0;
  }

  private spend(cost: number): void {
    this.power = Math.max(0, this.power - cost);
    this.wait = POWER_WAIT;
    this.cooling = FIRE_COOLDOWN;
  }

  /** Something struck her. False if she is still reeling from the last. */
  struck(harm: number, awayX: number, awayY: number): boolean {
    if (this.mercy > 0 || this.life <= 0) return false;
    if (this.ward > 0) {
      this.cues.push("block");
      return false;
    }
    this.life = Math.max(0, this.life - harm * this.gifts.hide);
    if (this.life < 0.005) this.life = 0;
    this.mercy = MERCY;
    this.smart = 0.4;
    const n = Math.hypot(awayX, awayY) || 1;
    this.shoveX = (awayX / n) * THROWN;
    this.shoveY = (awayY / n) * THROWN;
    this.stepX = this.stepY = 0;
    // Some of what she had gathered is jarred out of the staff.
    this.speed = this.side = 0;
    this.charge *= JARRED;
    this.cues.push(this.life > 0 ? "hurt" : "fall");
    return true;
  }

  /**
   * The wyrm's fire, which does not wait for her to recover and goes through
   * any ward. False if there is
   * nothing left of her to burn.
   */
  scorched(harm: number): boolean {
    if (this.life <= 0) return false;
    // What she has over goes at the first touch, or with enough of it she could outrun this.
    const left = Math.min(1, this.life) - harm;
    this.life = left < 0.005 ? 0 : left;
    // The fire is all over the screen already, and red would drown it.
    this.smart = 0.14;
    this.charge *= JARRED;
    this.cues.push(this.life > 0 ? "hurt" : "fall");
    return true;
  }

  /**
   * The ground she is standing on is alight. It does not throw her off, or she
   * could be thrown further in; and a ward keeps it out. False if it did.
   */
  singed(harm: number): boolean {
    if (this.life <= 0 || this.ward > 0) return false;
    const burnt = harm * this.gifts.shade;
    this.life = this.life - burnt < 0.005 ? 0 : this.life - burnt;
    this.smart = 0.26;
    this.charge *= JARRED;
    this.cues.push(this.life > 0 ? "hurt" : "fall");
    return true;
  }

  /** Life going a little at a time, but never past `least`. */
  wear(harm: number, least: number): void {
    this.life = Math.max(Math.min(this.life, least), this.life - harm);
  }

  /** Everything back, and what she has over left as it is. */
  heal(): void {
    this.life = Math.max(1, this.life);
    this.power = 1;
    this.wait = 0;
  }

  /** From 1 to TOP, by the same measure as theirs. */
  get level(): number {
    return standing(this.earned).level;
  }

  /** The most life she can have, of a full bar. */
  most(): number {
    const [least, most] = PAST_FULL;
    return 1 + least + ((most - least) * (this.level - 1)) / (TOP - 1);
  }

  /** Life coming back, as far as `most` and no further. */
  mend(amount: number, most = 1): void {
    if (this.life > 0 && this.life < most) this.life = Math.min(most, this.life + amount);
  }
}
