// The game as it was when she last wrote it down.
//
// It is what she has done and what she has, and where she stood. It is not the
// moment itself: whatever was in the air, or half way through a blow, is not
// in it, which is why she cannot do it with something after her.

import type { Standing } from "@/lib/rpg/errands";
import { THIS_PACE } from "@/lib/rpg/levels";
import type { Spell } from "@/lib/rpg/spells";

/** Whoever keeps it. The engine knows no more about where than this. */
export interface Keeper {
  read(): string | null;
  /** Null is to forget it. False if it could not be done. */
  write(text: string | null): boolean;
}

export interface Saved {
  /** 1 was the smaller moor, before 23 December 2026: out of doors, `at` means nothing on this one. */
  v: 1 | 2;
  at: { x: number; y: number; yaw: number };
  life: number;
  power: number;
  held: number[];
  known: number;
  /** The same by name. Not in what was written before 25 December 2026, when `held` was in another order and `lying` was of other places. */
  scrolls?: Partial<Record<Spell, number>>;
  /** Not in that either. */
  gold?: number;
  /** For each scroll that lies about, how long ago it was taken, or null. */
  lying: (number | null)[];
  cleared: string[];
  /** All she had learnt by. Not in what was written before there were fifty levels. */
  earned?: number;
  /** How fast he went up when it was written (THIS_PACE, levels.ts). Not in what was written before 26 December 2026, when it was the first of them. */
  pace?: number;
  /** Those he has killed before, by id, in lairs he has not cleared. Not in what was written before 27 December 2026. */
  taught?: string[];
  beaten: string[];
  /** The foes that were dead, by id. */
  dead: string[];
  errands: [string, Standing][];
  awake: boolean[];
  waystone: string;
  seen: string[];
  taken: string[];
  carried: string[];
  learned: string[];
  /** What she had set herself to do. */
  goal?: string;
  /** The blue fires she has been to. Not in what was written before 24 December 2026. */
  fires?: string[];
  /** What has given way to him (levels.ts). Not in what was written before 25 December 2026. */
  opened?: string[];
}

const number = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);
const listOf = (v: unknown, is: (x: unknown) => boolean) => Array.isArray(v) && v.every(is);
const word = (v: unknown) => typeof v === "string";

/** What was written, or null if it is not something this game wrote. */
export function readSaved(text: string | null): Saved | null {
  if (!text) return null;
  try {
    const s = JSON.parse(text) as Partial<Saved> | null;
    const whole =
      (s?.v === 1 || s?.v === 2) &&
      number(s.at?.x) && number(s.at?.y) && number(s.at?.yaw) &&
      (s.goal === undefined || word(s.goal)) &&
      (s.fires === undefined || listOf(s.fires, word)) &&
      (s.earned === undefined || number(s.earned)) &&
      (s.pace === undefined || (number(s.pace) && s.pace >= 1 && s.pace <= THIS_PACE)) &&
      (s.taught === undefined || listOf(s.taught, word)) &&
      (s.gold === undefined || number(s.gold)) &&
      (s.scrolls === undefined || (typeof s.scrolls === "object" && s.scrolls !== null && Object.values(s.scrolls).every(number))) &&
      (s.opened === undefined || listOf(s.opened, word)) &&
      number(s.life) && number(s.power) && number(s.known) && word(s.waystone) &&
      listOf(s.held, number) &&
      listOf(s.lying, (x) => x === null || number(x)) &&
      listOf(s.awake, (x) => typeof x === "boolean") &&
      listOf(s.errands, (x) => listOf(x, word)) &&
      [s.cleared, s.beaten, s.dead, s.seen, s.taken, s.carried, s.learned].every((l) => listOf(l, word));
    return whole ? (s as Saved) : null;
  } catch {
    return null;
  }
}
