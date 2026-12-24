// The scrolls: spells he can only cast as often as he has found them.
//
// There are four, the strongest last, and he comes to each by getting stronger
// himself: until then nobody is asked to remember a key for it, and no scroll
// of it is to be found. How many of a kind he has room for goes by his level
// as well. They are for getting out of trouble, and there are few of them: some
// lie about, the worst of what he can kill has one on it, and those who know
// anything about magic pay in them.
// Walking over one is enough to take it, and casting it uses it up. What each
// spell does to the world is the game's business and the fray's; this is what
// there is of them, and where.

import { sixteenBit } from "@/lib/rpg/look";
import { drawn } from "@/lib/rpg/icons";
import { B, BB, BC, BM, BR, C, M, R } from "@/lib/rpg/palette";
import type { Billboard } from "@/lib/rpg/projection";
import { mixInk } from "@/lib/rpg/sixteen";

export type Spell = "nova" | "ward" | "hush" | "mend";

/** In the order of the keys that cast them. */
export const SPELLS: ReadonlyArray<{
  id: Spell;
  /** What the panel calls it, and what its scroll is called. */
  name: string;
}> = [
  { id: "ward", name: "SHIELD" },
  { id: "mend", name: "HEAL" },
  { id: "hush", name: "FREEZE" },
  { id: "nova", name: "FLAME" },
];

/** The level from which he can read each of them. */
export const READS_AT = [1, 6, 11, 16] as const;
/** No more than this many of a colour, however strong he is. */
export const MOST = 3;
/** And how many of each he has room for, from which level. */
const ROOM: ReadonlyArray<readonly [level: number, of: number]> = [[1, 1], [8, 2], [15, MOST]];

/** How many of them somebody of `level` can read, from the first. */
export const readsAt = (level: number): number => READS_AT.filter((at) => level >= at).length;
/** How many of each he can carry. */
export const roomAt = (level: number): number => ROOM.reduce((most, [from, of]) => (level >= from ? of : most), 1);

/**
 * The light and the deep of each one's colour, which must look like the name it
 * is called by: this palette's bright blue is a violet and its magenta is pink.
 */
export function spellInks(i: number): { ink: number; deep: number } {
  const deep = sixteenBit();
  switch (SPELLS[i].id) {
    case "ward":
      return deep ? { ink: mixInk(BC, BB), deep: mixInk(BB, C) } : { ink: BC, deep: C };
    case "hush":
      return deep ? { ink: mixInk(BM, BB), deep: mixInk(M, B) } : { ink: BB, deep: B };
    default:
      return { ink: BR, deep: R };
  }
}

/** How far the blast goes, how fast, and what it takes off whatever is right beside her. */
export const BLAST_REACH = 120;
export const BLAST_SPEED = 430;
export const BLAST_HARM = 9;
/**
 * How much of that is gone by the time it is spent. At one harm all the way out
 * it emptied a lair from the edge of it; this way she has to let them come.
 */
export const BLAST_FADES = 0.65;
export const WARD_TIME = 6;
export const HUSH_TIME = 4;
export const HUSH_REACH = 170;

const FOUND = 17;
/** One that was taken lies there again this long after, if he is elsewhere: long enough that nobody waits for it. */
const AGAIN_AFTER = 2700;
const AGAIN_BEYOND = 460;

/**
 * Where they lie. The first is on the road, where he cannot but find it, and
 * the rest by the places that are worth getting to.
 */
const LYING: ReadonlyArray<readonly [Spell, number, number]> = [
  ["ward", 8, 159],
  ["mend", -77, 1586],
  ["hush", 540, 1274],
  ["ward", -2957, 1400],
  ["hush", -2195, 1218],
  ["mend", 2730, 1411],
  ["nova", 3761, 1785],
  ["ward", 42, 3710],
  ["nova", 533, 4485],
];

interface Scroll {
  spell: Spell;
  x: number;
  y: number;
  /** When it was taken, if it was. */
  taken: number | null;
  /** Left by something he killed: once taken it is gone for good. */
  dropped: boolean;
}

const slot = (spell: Spell) => SPELLS.findIndex((s) => s.id === spell);
/** The order they were in before 25 December 2026, for what was written down then. */
const ONCE: readonly Spell[] = ["nova", "ward", "hush", "mend"];

export class Satchel {
  /** How many of each he has, in the order of SPELLS. */
  readonly held = [0, 0, 0, 0];
  private scrolls: Scroll[] = LYING.map(([spell, x, y]) => ({ spell, x, y, taken: null, dropped: false }));
  private readonly level: () => number;
  /** How many more of each there is room for than his level says (wares.ts). */
  more = 0;

  constructor(level: () => number) {
    this.level = level;
  }

  /** How many of SPELLS he can read, from the first. */
  get known(): number {
    return readsAt(this.level());
  }
  /** And how many of each he has room for. */
  get room(): number {
    return roomAt(this.level()) + this.more;
  }

  reads(spell: Spell): boolean {
    return slot(spell) < this.known;
  }

  /** One left at (x, y) by something that is dead. */
  lay(spell: Spell, x: number, y: number): void {
    this.scrolls.push({ spell, x, y, taken: null, dropped: true });
  }

  /** One more of it, if he can read it and there is room. False if not. */
  give(spell: Spell): boolean {
    const i = slot(spell);
    if (!this.reads(spell) || this.held[i] >= this.room) return false;
    this.held[i]++;
    return true;
  }

  /** The strongest that he can read and has room for, given to him; or null if there is none. */
  giveBest(): Spell | null {
    return SPELLS.map((s) => s.id).findLast((id) => this.give(id)) ?? null;
  }

  /** Which of those that lie about he has taken, and how long ago. */
  ages(t: number): (number | null)[] {
    return LYING.map(([, x, y]) => {
      const s = this.scrolls.find((q) => !q.dropped && q.x === x && q.y === y);
      return s && s.taken !== null ? t - s.taken : null;
    });
  }

  /** What he has, to be written down: by name, so that they can be put in another order again. */
  written(): Record<Spell, number> {
    return Object.fromEntries(SPELLS.map(({ id }, i) => [id, this.held[i]])) as Record<Spell, number>;
  }

  /**
   * As it was when it was written down. `by` is not in what was written when
   * they came in the old order and lay in other places. What he can no longer
   * read or has no room for is gone.
   */
  resume(held: readonly number[], by: Partial<Record<Spell, number>> | undefined, ages: readonly (number | null)[], t: number): void {
    const { known, room } = this;
    SPELLS.forEach(({ id }, i) => {
      const had = (by ? by[id] : held[ONCE.indexOf(id)]) ?? 0;
      this.held[i] = i < known ? Math.max(0, Math.min(room, Math.floor(had))) : 0;
    });
    if (!by) return;
    this.scrolls.forEach((s, i) => {
      const age = ages[i] ?? null;
      s.taken = age === null ? null : t - age;
    });
  }

  count(spell: Spell): number {
    return this.held[slot(spell)];
  }

  spend(spell: Spell): void {
    const i = slot(spell);
    this.held[i] = Math.max(0, this.held[i] - 1);
  }

  /** Take whatever is underfoot, or say that there is no room for it. */
  gather(x: number, y: number, t: number): { spell: Spell; took: boolean } | null {
    let found: { spell: Spell; took: boolean } | null = null;
    for (const s of this.scrolls) {
      const d = Math.hypot(s.x - x, s.y - y);
      if (s.taken !== null) {
        if (!s.dropped && t - s.taken > AGAIN_AFTER && d > AGAIN_BEYOND) s.taken = null;
        continue;
      }
      if (found?.took || d > FOUND || !this.reads(s.spell)) continue;
      found = { spell: s.spell, took: this.give(s.spell) };
      if (found.took) s.taken = t;
    }
    if (found?.took) this.scrolls = this.scrolls.filter((s) => !s.dropped || s.taken === null);
    return found;
  }

  /** The ones still lying there. */
  lying(): readonly { spell: Spell; x: number; y: number }[] {
    return this.scrolls.filter((s) => s.taken === null && this.reads(s.spell));
  }

  /** The same, to be drawn: a little off the ground, turning over in the light. */
  shown(t: number): Billboard[] {
    return this.lying().map((s) => ({
      x: s.x,
      y: s.y,
      sprite: drawn(s.spell, "scroll"),
      height: 17,
      elevate: 4 + Math.sin(t * 2.2 + s.x) * 1.6,
      glow: true,
    }));
  }
}
