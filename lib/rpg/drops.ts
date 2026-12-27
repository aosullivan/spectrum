// What a fight throws up: the hearts, wild spells and gold that things let fall,
// and the barrels that go up when lightning finds them.
//
// A heart gives back a little. A wild spell goes off where it lies, the moment
// he runs over it: there is no key for it and no keeping it, and nothing to be
// learnt first. Neither lies there for long, which is the reason to go and get
// it. Every kind of thing has something of its own that it is likeliest to
// leave (CARRIES). Gold, and scrolls to keep, are only to be had from big ones.

import { bearingOf, forgives, type Bearing, type Billboard, type CameraState } from "@/lib/rpg/projection";
import { drawn, type Power } from "@/lib/rpg/icons";
import { BARREL } from "@/lib/rpg/village";
import type { Kill, Kind } from "@/lib/rpg/combat";
import type { Spell } from "@/lib/rpg/spells";
import { clearOf } from "@/lib/rpg/footing";
import { KEGS } from "@/lib/rpg/world";
import { DRAWS_AT, DRAWS_FROM } from "@/lib/rpg/wares";

/** What a heart gives back. */
export const HEART_MENDS = 0.16;
/** A wild flame is a smaller thing than one read off a scroll. */
export const WILD = { reach: 80, harm: 6, ward: 3.5, hush: 2.4 } as const;
/** And so is a barrel. */
export const KEG = { reach: 58, harm: 6 } as const;

/**
 * What each of them is likeliest to have on it, which can be told by looking at
 * it: goblins and sand devils play with fire, the dead carry shields and so do
 * statues, wraiths are cold, spiders and ravens have been eating, and whatever
 * is big and greedy has gold. A small one leaves it loose, to go off when it is run
 * over; what is worst of its kind has it on a scroll.
 */
const CARRIES: Readonly<Record<Kind, Spell | "gold">> = {
  goblin: "nova", devil: "nova", ghoul: "ward", gargoyle: "ward", wraith: "hush",
  spider: "mend", raven: "mend", lamplighter: "mend", orc: "gold", troll: "gold", bull: "gold",
};
/** The chance of a wild spell from whatever carries one; and of one heart more from what would have a healing one, for which hearts do. */
const WILDS = 0.35;
const HEARTIER = 0.06;
const KEG_HOLDS = 0.15;

/**
 * What is tougher than this is big: likelier to have a heart on it, of what
 * would have left nothing (a third of the time for an orc, and nearly always for
 * the great ones), and it may have gold. What is no tougher never has, or the
 * little fights would pay for themselves.
 */
const COMMON = 4;
const LIKELIEST = 0.9;
const likelier = (tough: number) => Math.min(LIKELIEST, (Math.sqrt(tough) - Math.sqrt(COMMON)) / 3.6);
/** To somebody with more than this left it is only a heart as often as not. */
const HURT = 0.9;
const SPARED = 0.5;

/** As tough as this and it is one of the great ones, which there is only ever one of. */
const GREAT = 17;
/** The chance of gold from what is greedy, and from any other big one. Those and the ones that go about alone always have it. */
const GREEDY = 0.8;
const GILDED = 0.35;
/** The chance of a scroll from one that goes about alone, and from any other big one. */
const LONE_READS = 0.35;
const BIG_READS = 0.08;
/** What he has killed before has this much of what gold it had. */
const STALE_GOLD = 0.25;
/** What there is on one of so `tough` and such a `level`, with luck anywhere from 0 to 1. */
const goldOn = (tough: number, level: number, luck: number) => tough * (0.7 + 0.6 * luck) * (0.5 + level / 6);

/** Half of one, and a little over: what a bolt cannot get past. */
const KEG_WIDE = 9;

const REACH = 17;
/** Out of the body and on to the ground, before it can be taken. */
const FALLS = 0.45;
const LASTS: Readonly<Record<Power, number>> = { nova: 13, ward: 13, hush: 13, mend: 13, heart: 26, gold: 45 };
/** Gold need only be come near. */
const GOLD_REACH = 26;
/** It gutters for this long at the end. */
const GOING = 4;
/** A barrel is there again after this, if she is elsewhere. */
const KEG_BACK = 240;
const KEG_BEYOND = 460;
/** One barrel sets off the next after this. */
const FUSE = 0.13;

export interface Drop {
  what: Power;
  /** How much of it, if it is gold. */
  worth: number;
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
  /** How many times as long a loose spell lasts as it did, and whether gold and hearts come to him (wares.ts). */
  keeps = 1;
  draws = false;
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
   * Something has died. What it leaves goes by what it was, how much of it there
   * was, and for hearts how badly he needs one. What a flame killed leaves no
   * other, or one would pay for the next for ever; and nor does the last of a
   * fight, when there is nobody left for it (`more` is that there is somebody).
   * `stale` is out of a lair he has cleared before, and has no scroll; `again` is one that he has killed
   * before, there or anywhere, and has less gold. It gives back what scroll there was on it, if any that
   * he `reads`, which is the satchel's to lay down.
   */
  slain({ x, y, kind, tough, level, byFlame, lone }: Omit<Kill, "pack">, stale: boolean, again: boolean, more: boolean, life: number, reads: (s: Spell) => boolean, her: { x: number; y: number }, t: number): Spell | null {
    this.dry++;
    const own = CARRIES[kind];
    const big = tough > COMMON;
    const great = tough >= GREAT;
    const luck = this.roll();
    const heart = (life > 0.9 ? 0.08 : 0.2 + (1 - life) * 0.34) + (life < 0.6 ? this.dry * 0.05 : 0) + (own === "mend" ? HEARTIER : 0);
    if (luck < heart) this.drop("heart", x, y, her, t);
    else if (own !== "gold" && own !== "mend" && more && !byFlame && luck < heart + WILDS) this.drop(own, x, y, her, t);
    else if (big && this.roll() < likelier(tough) && (life < HURT || this.roll() < SPARED)) this.drop("heart", x, y, her, t);
    if (!big) return null;
    if (lone || great || this.roll() < (own === "gold" ? GREEDY : GILDED)) {
      this.drop("gold", x, y, her, t, Math.max(1, Math.round(goldOn(tough, level, this.roll()) * (again ? STALE_GOLD : 1))));
    }
    if (stale || own === "gold" || !reads(own)) return null;
    return this.roll() < (lone ? LONE_READS : great ? 1 : BIG_READS) ? own : null;
  }

  /** What a barrel holds is mostly fire. */
  private pick(): Spell {
    const luck = this.roll();
    return luck < 0.6 ? "nova" : luck < 0.8 ? "ward" : "hush";
  }

  private drop(what: Power, x: number, y: number, her: { x: number; y: number }, t: number, worth = 0): void {
    if (what !== "gold") this.dry = 0;
    // A thing that dies on a wall must not leave it up there.
    const at = clearOf(x, y, her);
    const a = this.roll() * Math.PI * 2;
    const to = clearOf(at.x + Math.cos(a) * 9, at.y + Math.sin(a) * 9, at);
    this.list.push({ what, worth, x: to.x, y: to.y, fromX: x, fromY: y, at: t });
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
  burst(k: Keg, life: number, t: number): void {
    k.gone = t;
    k.lit = null;
    const luck = this.roll();
    if (luck < KEG_HOLDS) this.drop(this.pick(), k.x, k.y, k, t);
    else if (luck < KEG_HOLDS + (life < 0.9 ? 0.3 : 0.1)) this.drop("heart", k.x, k.y, k, t);
  }

  /** The barrels whose time has come; and those long gone are put back. */
  due(t: number, x: number, y: number): Keg[] {
    for (const k of this.kegs) {
      if (k.gone !== null && t - k.gone > KEG_BACK && Math.hypot(k.x - x, k.y - y) > KEG_BEYOND) k.gone = null;
    }
    return this.kegs.filter((k) => k.gone === null && k.lit !== null && t >= k.lit);
  }

  /** How long this one lies there. */
  private lasts(d: Drop): number {
    return LASTS[d.what] * (d.what === "gold" || d.what === "heart" ? 1 : this.keeps);
  }

  /** What a lodestone moves comes to (x, y), and hearts among it only if he `wants` them. */
  comeTo(x: number, y: number, wants: boolean, dt: number, t: number): void {
    if (!this.draws) return;
    for (const d of this.list) {
      if ((d.what !== "gold" && (d.what !== "heart" || !wants)) || t - d.at < FALLS) continue;
      const off = Math.hypot(x - d.x, y - d.y);
      if (off > DRAWS_FROM || off < 1) continue;
      const by = Math.min(1, (DRAWS_AT * dt) / off);
      d.x += (x - d.x) * by;
      d.y += (y - d.y) * by;
    }
  }

  /** Whatever she has run over. Hearts are left lying if she has no `room` for one. */
  taken(x: number, y: number, room: boolean, t: number): Drop[] {
    const got: Drop[] = [];
    this.list = this.list.filter((d) => {
      const age = t - d.at;
      if (age > this.lasts(d)) return false;
      if (age < FALLS || Math.hypot(d.x - x, d.y - y) > (d.what === "gold" ? GOLD_REACH : REACH) || (d.what === "heart" && !room)) return true;
      got.push(d);
      return false;
    });
    return got;
  }

  /** All the gold that lies about. */
  gold(): number {
    return this.list.reduce((all, d) => all + (d.what === "gold" ? d.worth : 0), 0);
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
      const left = this.lasts(d) - age;
      if (left < GOING && Math.floor(t * 9) & 1) continue;
      const p = Math.min(1, age / FALLS);
      out.push({
        x: d.fromX + (d.x - d.fromX) * p,
        y: d.fromY + (d.y - d.fromY) * p,
        sprite: drawn(d.what, "bare"),
        height: d.what === "heart" ? 10 : d.what === "gold" ? 11 : 13,
        // Gold lies where it fell. The rest hang in the air.
        elevate: Math.sin(p * Math.PI) * 17 + (d.what === "gold" ? 0 : 3 + Math.sin(t * 5 + d.x) * 1.2),
        glow: true,
      });
    }
    return out;
  }
}
