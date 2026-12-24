// What a fight throws up: the hearts and wild spells that things let fall, and
// the barrels that go up when lightning finds them.
//
// A heart gives back a little. A wild spell goes off where it lies, the moment
// she runs over it: there is no key for it and no keeping it. Neither lies
// there for long, which is the reason to go and get it.

import { bearingOf, forgives, type Bearing, type Billboard, type CameraState } from "@/lib/rpg/projection";
import { drawn, type Power } from "@/lib/rpg/icons";
import { BARREL } from "@/lib/rpg/village";
import type { Kill } from "@/lib/rpg/combat";
import { clearOf } from "@/lib/rpg/footing";
import { KEGS } from "@/lib/rpg/world";

/** What a heart gives back. */
export const HEART_MENDS = 0.16;
/** A wild flame is a smaller thing than one read off a scroll. */
export const WILD = { reach: 80, harm: 6, ward: 3.5, hush: 2.4 } as const;
/** And so is a barrel. */
export const KEG = { reach: 58, harm: 6 } as const;

/** The chance that a thing killed leaves a wild spell, and that a barrel held one. */
const KILL_LEAVES = 0.06;
const KEG_HOLDS = 0.15;

/**
 * What is of a higher level than this is likelier to have something on it, of
 * what would have left nothing: a third of the time for an orc, and nearly
 * always for the great ones. What is no higher leaves what it always did, or
 * the little fights would pay for themselves.
 */
const COMMON = 4;
const LIKELIEST = 0.9;
const likelier = (level: number) => Math.min(LIKELIEST, (Math.sqrt(level) - Math.sqrt(COMMON)) / 3.6);
/** To somebody with less than this it is a heart. Whole, it is as often a scroll. */
const HURT = 0.9;
const SCROLLS = 0.5;

/** Half of one, and a little over: what a bolt cannot get past. */
const KEG_WIDE = 9;

const REACH = 17;
/** Out of the body and on to the ground, before it can be taken. */
const FALLS = 0.45;
const LASTS = 16;
const HEART_LASTS = 26;
/** It gutters for this long at the end. */
const GOING = 4;
/** A barrel is there again after this, if she is elsewhere. */
const KEG_BACK = 240;
const KEG_BEYOND = 460;
/** One barrel sets off the next after this. */
const FUSE = 0.13;

export interface Drop {
  what: Power;
  x: number;
  y: number;
  /** Where it came from, to be seen coming. */
  fromX: number;
  fromY: number;
  at: number;
}

export interface Keg {
  id: number;
  x: number;
  y: number;
  height: number;
  /** When it went up, if it has. */
  gone: number | null;
  /** When it will, if its neighbour has. */
  lit: number | null;
}

export class Drops {
  private list: Drop[] = [];
  readonly kegs: Keg[] = KEGS.map(([x, y, height], id) => ({ id, x, y, height, gone: null, lit: null }));
  private dice = 7;
  /** Things killed since anything last fell: luck may not stay out for ever. */
  private dry = 0;

  restore(): void {
    this.list = [];
    for (const k of this.kegs) k.gone = k.lit = null;
  }

  private roll(): number {
    this.dice = (this.dice * 16807) % 2147483647;
    return this.dice / 2147483647;
  }

  /**
   * Something has died. What it leaves goes by how badly she needs it, and by
   * how much there was of it; `wild` are the spells she knows, and what a flame
   * killed leaves none, or one would pay for the next for ever. True if what it
   * had was a scroll, which is the satchel's to lay down.
   */
  slain({ x, y, level, byFlame, lone }: Omit<Kill, "pack">, life: number, wild: readonly Power[], her: { x: number; y: number }, t: number): boolean {
    this.dry++;
    const luck = this.roll();
    const heart = (life > 0.9 ? 0.08 : 0.2 + (1 - life) * 0.34) + (life < 0.6 ? this.dry * 0.05 : 0);
    if (luck < heart) this.drop("heart", x, y, her, t);
    else if (!byFlame && luck < heart + KILL_LEAVES && wild.length > 0) this.drop(this.pick(wild), x, y, her, t);
    else if (level > COMMON && this.roll() < likelier(level)) {
      if (life >= HURT && !byFlame && !lone && this.roll() < SCROLLS) return true;
      this.drop("heart", x, y, her, t);
    }
    return false;
  }

  private pick(wild: readonly Power[]): Power {
    // The flame is what they mostly carry.
    return this.roll() < 0.5 ? wild[0] : wild[Math.floor(this.roll() * wild.length)];
  }

  private drop(what: Power, x: number, y: number, her: { x: number; y: number }, t: number): void {
    this.dry = 0;
    // A thing that dies on a wall must not leave it up there.
    const at = clearOf(x, y, her);
    const a = this.roll() * Math.PI * 2;
    const to = clearOf(at.x + Math.cos(a) * 9, at.y + Math.sin(a) * 9, at);
    this.list.push({ what, x: to.x, y: to.y, fromX: x, fromY: y, at: t });
  }

  /**
   * The barrel she is aiming at along (fx, fy): of those lined up at all, the
   * one most nearly so. It forgives as much as it does with a foe.
   */
  aimed(cam: CameraState, fx: number, fy: number, range: number): { keg: Keg; at: Bearing } | null {
    let best: { keg: Keg; at: Bearing } | null = null;
    for (const keg of this.kegs) {
      if (keg.gone !== null) continue;
      const at = bearingOf(cam, fx, fy, keg.x, keg.y);
      if (at.along < 4 || at.along > range || at.off > forgives(keg.height, at.along)) continue;
      if (!best || at.line < best.at.line) best = { keg, at };
    }
    return best;
  }

  /** The barrels standing in the way of a bolt from (x, y) to (toX, toY), nearest first. */
  between(x: number, y: number, toX: number, toY: number): Keg[] {
    const long = Math.hypot(toX - x, toY - y) || 1;
    const fx = (toX - x) / long;
    const fy = (toY - y) / long;
    const on = (k: Keg) => (k.x - x) * fx + (k.y - y) * fy;
    return this.kegs
      .filter((k) => k.gone === null && on(k) > 0 && on(k) < long && Math.abs((k.x - x) * fy - (k.y - y) * fx) < KEG_WIDE)
      .sort((a, b) => on(a) - on(b));
  }

  /** Every barrel within `out` of a flame catches. */
  light(x: number, y: number, out: number, t: number): void {
    for (const k of this.kegs) {
      if (k.gone === null && k.lit === null && Math.hypot(k.x - x, k.y - y) < out) k.lit = t + FUSE;
    }
  }

  /** It goes up, and leaves what was in it. */
  burst(k: Keg, wild: readonly Power[], life: number, t: number): void {
    k.gone = t;
    k.lit = null;
    const luck = this.roll();
    if (luck < KEG_HOLDS) this.drop(this.pick(wild), k.x, k.y, k, t);
    else if (luck < KEG_HOLDS + (life < 0.9 ? 0.3 : 0.1)) this.drop("heart", k.x, k.y, k, t);
  }

  /** The barrels whose time has come; and those long gone are put back. */
  due(t: number, x: number, y: number): Keg[] {
    for (const k of this.kegs) {
      if (k.gone !== null && t - k.gone > KEG_BACK && Math.hypot(k.x - x, k.y - y) > KEG_BEYOND) k.gone = null;
    }
    return this.kegs.filter((k) => k.gone === null && k.lit !== null && t >= k.lit);
  }

  /** Whatever she has run over. Hearts are left lying if she has no `room` for one. */
  taken(x: number, y: number, room: boolean, t: number): Power[] {
    const got: Power[] = [];
    this.list = this.list.filter((d) => {
      const age = t - d.at;
      if (age > (d.what === "heart" ? HEART_LASTS : LASTS)) return false;
      if (age < FALLS || Math.hypot(d.x - x, d.y - y) > REACH || (d.what === "heart" && !room)) return true;
      got.push(d.what);
      return false;
    });
    return got;
  }

  /** Whether there is a heart under her feet. */
  heartAt(x: number, y: number, t: number): boolean {
    return this.list.some((d) => d.what === "heart" && t - d.at >= FALLS && Math.hypot(d.x - x, d.y - y) <= REACH);
  }

  lying(): readonly Drop[] {
    return this.list;
  }

  /** `aimed` is the one a bolt would find now, and is lit up to say so. */
  shown(t: number, aimed: Keg | null = null): Billboard[] {
    const out: Billboard[] = [];
    for (const k of this.kegs) {
      if (k.gone === null) out.push({ x: k.x, y: k.y, sprite: BARREL, height: k.height, highlight: k === aimed });
    }
    for (const d of this.list) {
      const age = t - d.at;
      const left = (d.what === "heart" ? HEART_LASTS : LASTS) - age;
      if (left < GOING && Math.floor(t * 9) & 1) continue;
      const p = Math.min(1, age / FALLS);
      out.push({
        x: d.fromX + (d.x - d.fromX) * p,
        y: d.fromY + (d.y - d.fromY) * p,
        sprite: drawn(d.what, "bare"),
        height: d.what === "heart" ? 10 : 13,
        elevate: 3 + Math.sin(p * Math.PI) * 17 + Math.sin(t * 5 + d.x) * 1.2,
        glow: true,
      });
    }
    return out;
  }
}
