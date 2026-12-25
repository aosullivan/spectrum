// What the country takes out of anybody who crosses it: his breath, when he
// runs, and what each of the outer lands does to him off the ways through it.
//
// Running costs him breath wherever he does it, in a fight as much as out of
// one. On a trodden way, on the ley, indoors and by a fire it costs less and
// comes back sooner. The rest is mild, none of it kills, and there is none
// of it in any of those places, or while something is after him.

import { lookAt, nearBorder } from "@/lib/rpg/borders";
import { WAYSTONES } from "@/lib/rpg/errands";
import { SNOWCAMP_POS, landAt, offTrack } from "@/lib/rpg/lands";
import { sheltered } from "@/lib/rpg/shelter";
import { KEEP_POS, isWater } from "@/lib/rpg/world";

/** "trodden" is easy going; "fire" is that and warm; "open" is only rough. */
export type Going = "trodden" | "fire" | "open" | "deep" | "cold" | "heat";

/** How far off the middle of a way is still on it. */
const TRODDEN = 26;
const WARMS = 110;
const BANK = 22;

export function goingAt(x: number, y: number): Going {
  if (nearBorder(x, y)) {
    const { on } = lookAt(x, y);
    if (on?.what === "ford") {
      const [dx, dy] = [on.far.x - on.near.x, on.far.y - on.near.y];
      const long = Math.hypot(dx, dy);
      const along = ((x - on.near.x) * dx + (y - on.near.y) * dy) / long;
      // The banks at the two ends of it are dry.
      if (along > BANK && along < long - BANK) return "deep";
    }
  }
  const by = (p: { x: number; y: number }) => (x - p.x) ** 2 + (y - p.y) ** 2 < WARMS * WARMS;
  if (sheltered(x, y) || by(SNOWCAMP_POS) || WAYSTONES.some(by)) return "fire";
  if (offTrack(x, y) < TRODDEN || (Math.abs(x) < TRODDEN && y > 0 && y < KEEP_POS.y)) return "trodden";
  const land = landAt(x, y);
  if (land === "mire") return isWater(x, y) ? "deep" : "open";
  return land === "fells" ? "cold" : land === "desert" ? "heat" : "open";
}

/** Seconds he can run for on rough ground, and to have all of it back. */
const RUNS = 6;
const RESTS = 6;
/** On easy ground, how much of that it costs him, and how many times as fast it comes back. */
const EASY = 0.75;
const EASY_REST = 1.5;
/** Seconds after he stops running before any of it comes back, and after he has run right out. */
const CATCHES = 0.6;
const GASPS = 2;
/** Run right out, he has to have this much again before he can. */
const SECOND_WIND = 0.5;
/** In the heat it goes this many times as fast, and comes back as many times slower. */
const HEAT = 1.8;
/** How fast he tires with a rook's feather in his hat. */
const LIGHTER = 0.55;
/** Seconds in the snow before the cold begins to hurt, and to lose it on a way, and by a fire. */
const FREEZES = 26;
const THAWS = 9;
const WARMED = 2.5;
/** Shares of a life a second, and what it leaves him. */
export const COLD_HARM = 0.018;
export const COLD_LEAVES = 0.25;
/** What is left of his pace in deep water. */
const WADES = 0.6;
/** Seconds before he is told the same thing twice. */
const TOLD = 45;

export interface Kit {
  /** From the innkeeper: the cold does nothing. */
  cloak: boolean;
  /** From the nomad: nor the heat. */
  shade: boolean;
  /** From the rook: he is lighter on his feet, and does not tire so soon. */
  feather: boolean;
  /** Bought: deep water is no slower than dry land. */
  ring: boolean;
}

export class Toil {
  /** To 1. */
  breath = 1;
  /** How cold he has got: at 1 it hurts. */
  chill = 0;
  /** How much of his pace he has. */
  drag = 1;
  /** He is losing life to it, or only not getting any back. */
  bitten = false;
  parched = false;
  private winded = false;
  /** Seconds before any of it begins to come back. */
  private gasp = 0;
  /** He has run himself right out, and has to get some of it back. */
  get spent(): boolean {
    return this.winded;
  }
  private readonly told = new Map<string, number>();

  /** One frame of it. `running` is that he means to; what comes back is whether he does. */
  step(dt: number, on: Going, running: boolean, hunted: boolean, kit: Kit): boolean {
    const hot = on === "heat" && !kit.shade && !hunted;
    const easy = on === "trodden" || on === "fire";
    const runs = running && !this.winded;
    if (runs) {
      this.breath = Math.max(0, this.breath - (dt / RUNS) * (easy ? EASY : hot ? HEAT : 1) * (kit.feather ? LIGHTER : 1));
      this.winded = this.breath <= 0;
      this.gasp = this.winded ? GASPS : CATCHES;
    } else if ((this.gasp -= dt) <= 0) {
      this.breath = Math.min(1, this.breath + (dt / RESTS) * (easy ? EASY_REST : hot ? 1 / HEAT : 1));
      if (this.breath >= SECOND_WIND) this.winded = false;
    }

    const cold = on === "cold" && !kit.cloak;
    if (cold && !hunted) this.chill = Math.min(1, this.chill + dt / FREEZES);
    else if (!cold) this.chill = Math.max(0, this.chill - dt / (on === "fire" ? WARMED : THAWS));
    this.bitten = cold && !hunted && this.chill >= 1;
    this.parched = hot;
    this.drag = on === "deep" && !hunted && !kit.ring ? WADES : 1;
    return runs;
  }

  /** Something he should be told now, if there is anything and he has not lately been. */
  says(t: number): string | null {
    const news =
      this.bitten ? "THE COLD HURTS   FIND A PATH OR A FIRE"
      : this.chill > 0.4 ? "COLD   A PATH OR A FIRE WILL WARM YOU"
      : this.winded ? "OUT OF BREATH   THE PATHS ARE EASIER"
      : this.parched ? "THE HEAT TIRES YOU   KEEP TO THE PATHS"
      : this.drag < 1 ? "DEEP WATER SLOWS YOU"
      : null;
    if (!news || t - (this.told.get(news) ?? -TOLD) < TOLD) return null;
    this.told.set(news, t);
    return news;
  }

  /** As he is on waking. */
  rest(): void {
    this.breath = this.drag = 1;
    this.chill = this.gasp = 0;
    this.winded = this.bitten = this.parched = false;
  }
}
