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
/** What pouring it out takes, a second. */
const POUR_COST = 0.3;
const POWER_BACK = 0.32;
/** Seconds after spending any before it starts to come back. */
const POWER_WAIT = 0.4;
/** Held this long, a press goes on into a stream. */
const POUR_FROM = 0.16;
/** It begins at this strength, and takes this long to come to the whole. */
const POUR_LEAST = 0.35;
const POUR_BUILDS = 0.9;
const POURING_SLOWS = 0.62;
export const FIRE_COOLDOWN = 0.26;
/** A key pressed this much too soon still counts, as soon as it can. */
const EAGER = 0.2;

/** After a blow she cannot be struck again for this long. */
const MERCY = 0.95;
const THROWN = 190;

export interface Held {
  forward: boolean;
  back: boolean;
  boost: boolean;
}

export class Mage {
  life = 1;
  power = 1;
  speed = 0;
  /** Seconds the fire key has been down on this press. */
  held = 0;
  /** Seconds left of the grace a blow buys her. */
  mercy = 0;
  /** Seconds left of nothing being able to touch her, but for the wyrm. */
  ward = 0;
  /** Seconds left of having just been struck, for the screen to show. */
  smart = 0;
  private side = 0;
  private shoveX = 0;
  private shoveY = 0;
  private wait = 0;
  private cooling = 0;
  /** The key has been down since a bolt went, and there has been power for it. */
  private flowing = false;
  private shotAsked = 0;
  readonly cues: Cue[] = [];

  restore(): void {
    this.life = this.power = 1;
    this.still();
    this.mercy = this.ward = this.smart = this.wait = this.cooling = 0;
  }

  /** Stop where she is: a conversation, a map, a doorway. */
  still(): void {
    this.speed = this.side = this.shoveX = this.shoveY = this.held = this.shotAsked = 0;
    this.flowing = false;
  }

  /** How strongly it is pouring out of her, building to 1; 0 when it is not. */
  stream(): number {
    if (!this.flowing || this.held < POUR_FROM) return 0;
    return Math.min(1, POUR_LEAST + ((this.held - POUR_FROM) / POUR_BUILDS) * (1 - POUR_LEAST));
  }

  /** The clocks that run whatever she is doing. `well` is standing on the ley. */
  tick(dt: number, well: boolean): void {
    this.smart = Math.max(0, this.smart - dt);
    this.mercy = Math.max(0, this.mercy - dt);
    this.ward = Math.max(0, this.ward - dt);
    this.cooling = Math.max(0, this.cooling - dt);
    this.wait = Math.max(0, this.wait - dt);
    if (this.wait === 0) {
      this.power = Math.min(1, this.power + POWER_BACK * (well ? 1.7 : 1) * dt);
    }
  }

  /**
   * How far she goes this frame. `across` is -1 to slide left, 1 right. Turning
   * is the caller's business.
   */
  move(dt: number, yaw: number, held: Held, across: number, indoors: boolean): { x: number; y: number } {
    const scale = (indoors ? INDOOR_SCALE : 1) * (this.stream() > 0 ? POURING_SLOWS : 1);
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
    return { x, y };
  }

  /** How fast she is going over the ground, of her fastest. */
  pace(): number {
    return Math.min(1, Math.hypot(this.speed, this.side) / BOOST_SPEED);
  }

  /**
   * A press looses a bolt at once, and true says that one has gone. Keep the
   * key down and it goes on into a stream, for as long as there is power for
   * it; when that runs out the key has to be let up and pressed again.
   */
  trigger(dt: number, pressed: boolean, down: boolean): boolean {
    this.shotAsked = pressed ? EAGER : Math.max(0, this.shotAsked - dt);
    if (this.shotAsked > 0 && this.cooling <= 0) {
      this.shotAsked = this.held = 0;
      this.flowing = down && this.power >= BOLT_COST;
      if (this.power < BOLT_COST) {
        this.cues.push("dry");
        return false;
      }
      this.spend(BOLT_COST);
      return true;
    }
    if (!down) this.flowing = false;
    if (!this.flowing) {
      this.held = 0;
      return false;
    }
    this.held += dt;
    if (this.held < POUR_FROM) return false;
    this.power = Math.max(0, this.power - POUR_COST * dt);
    this.wait = POWER_WAIT;
    if (this.power === 0) {
      this.flowing = false;
      this.cues.push("dry");
    }
    return false;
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
    this.life = Math.max(0, this.life - harm);
    if (this.life < 0.005) this.life = 0;
    this.mercy = MERCY;
    this.smart = 0.4;
    const n = Math.hypot(awayX, awayY) || 1;
    this.shoveX = (awayX / n) * THROWN;
    this.shoveY = (awayY / n) * THROWN;
    // It breaks off what was pouring out of her; it gathers again from nothing.
    this.speed = this.side = this.held = 0;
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
    this.life = this.life - harm < 0.005 ? 0 : this.life - harm;
    // The fire is all over the screen already, and red would drown it.
    this.smart = 0.14;
    this.held = 0;
    this.cues.push(this.life > 0 ? "hurt" : "fall");
    return true;
  }

  /** Everything back that she can have. */
  heal(): void {
    this.life = this.power = 1;
    this.wait = 0;
  }

  mend(amount: number): void {
    if (this.life > 0) this.life = Math.min(1, this.life + amount);
  }
}
