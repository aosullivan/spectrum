// The wyrm's temper. It is the kindest thing on the moor until a bolt lands on
// it, and nothing on the moor survives it for long after that.
//
// Rules only, like combat.ts. It is not a fight: nothing hurts it, and there is
// no opening to wait for, and it reaches further than she can run from anywhere a
// bolt would have reached it. Getting under a roof is the only way out.

import type { Cue } from "@/lib/rpg/sound";

/** Its size, in the world: how tall, how near she can stand to it, and what a bolt has to hit. */
export const WYRM = { height: 124, girth: 100, deep: 26, wide: 56, heart: 58 } as const;

export type Mood = "calm" | "roused" | "breathing" | "drawing";

/** It rears and roars for this long. All the warning there is. */
const ROUSE = 0.75;
/** One breath, and the one it takes before the next. */
const BREATH = 3.2;
const DRAW = 0.9;
/** How far fire carries, and how fast the end of it comes after her. */
export const FIRE_REACH = 560;
const FIRE_SPEED = 480;
const FIRE_WIDE = 24;
/** What the fire takes each time it bites, in full lives, and how often. */
const BITE = 0.26;
const BITE_EVERY = 0.24;
/** Out of its reach for this long and it lets the matter drop. */
const FORGETS = 3;

export class Wrath {
  mood: Mood = "calm";
  /** Seconds in this mood. */
  clock = 0;
  /** Where the end of the fire is. */
  tipX = 0;
  tipY = 0;
  readonly cues: Cue[] = [];
  private bite = 0;
  private lost = 0;
  private hush = 0;

  get angry(): boolean {
    return this.mood !== "calm";
  }

  private turn(mood: Mood): void {
    this.mood = mood;
    this.clock = 0;
  }

  /** A bolt has landed on it. */
  rouse(): void {
    this.lost = 0;
    if (this.angry) return;
    this.turn("roused");
    this.cues.push("roar");
  }

  soothe(): void {
    this.turn("calm");
    this.lost = this.bite = 0;
  }

  /**
   * Move the fire on. Returns how much of a life it takes this instant.
   * `gone` is under a roof, or already dead.
   */
  update(dt: number, x: number, y: number, her: { x: number; y: number; gone: boolean }): number {
    if (this.mood === "calm") return 0;
    this.clock += dt;
    this.bite = Math.max(0, this.bite - dt);
    const away = Math.hypot(her.x - x, her.y - y);
    this.lost = her.gone || away > FIRE_REACH ? this.lost + dt : 0;

    if (this.mood === "roused" && this.clock >= ROUSE) this.breathe(x, y);
    else if (this.mood === "drawing" && this.clock >= DRAW) {
      if (her.gone || this.lost > FORGETS) this.soothe();
      else if (this.lost === 0) this.breathe(x, y);
    }
    if (this.mood !== "breathing") return 0;
    if (her.gone || this.clock >= BREATH) {
      this.turn("drawing");
      return 0;
    }

    this.hush -= dt;
    if (this.hush <= 0) {
      this.hush = 0.9;
      this.cues.push("flame");
    }
    const dx = her.x - this.tipX;
    const dy = her.y - this.tipY;
    const d = Math.hypot(dx, dy);
    const go = Math.min(d, FIRE_SPEED * dt);
    if (d > 0.01) {
      this.tipX += (dx / d) * go;
      this.tipY += (dy / d) * go;
    }
    const out = Math.hypot(this.tipX - x, this.tipY - y);
    if (out > FIRE_REACH) {
      this.tipX = x + ((this.tipX - x) / out) * FIRE_REACH;
      this.tipY = y + ((this.tipY - y) / out) * FIRE_REACH;
    }
    if (this.bite > 0 || Math.hypot(her.x - this.tipX, her.y - this.tipY) > FIRE_WIDE) return 0;
    this.bite = BITE_EVERY;
    return BITE;
  }

  private breathe(x: number, y: number): void {
    this.turn("breathing");
    this.tipX = x;
    this.tipY = y;
    this.hush = 0;
  }
}
