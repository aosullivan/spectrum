// The scrolls: spells she can only cast as often as she has found them.
//
// She begins knowing one, the ring of flame, and comes to the others by
// clearing lairs; until then nobody is asked to remember a key for them, and
// none of them is to be found. They lie about the moor and the last of a band
// to fall leaves one behind.
// Walking over one is enough to take it, and casting it uses it up. What each
// spell does to the world is the game's business and the fray's; this is what
// there is of them, and where.

import { sixteenBit } from "@/lib/rpg/look";
import { drawn } from "@/lib/rpg/icons";
import { B, BB, BC, BG, BM, BR, C, G, M, R } from "@/lib/rpg/palette";
import type { Billboard } from "@/lib/rpg/projection";
import { mixInk } from "@/lib/rpg/sixteen";

export type Spell = "nova" | "ward" | "hush" | "mend";

/** In the order of the keys that cast them. */
export const SPELLS: ReadonlyArray<{
  id: Spell;
  /** What the panel calls it, and what its scroll is called. */
  name: string;
}> = [
  { id: "nova", name: "FLAME" },
  { id: "ward", name: "SHIELD" },
  { id: "hush", name: "FREEZE" },
  { id: "mend", name: "HEAL" },
];

/** How many different lairs she must have cleared to know each of them. */
export const LEARNT_AT = [0, 2, 5, 9] as const;

/**
 * The light and the deep of each one's colour, which must look like the name it
 * is called by: this palette's bright blue is a violet and its magenta is pink.
 */
export function spellInks(i: number): { ink: number; deep: number } {
  if (sixteenBit()) {
    if (i === 1) return { ink: mixInk(BC, BB), deep: mixInk(BB, C) };
    if (i === 2) return { ink: mixInk(BM, BB), deep: mixInk(M, B) };
  }
  return [
    { ink: BR, deep: R },
    { ink: BC, deep: C },
    { ink: BB, deep: B },
    { ink: BG, deep: G },
  ][i];
}

/** No more than this many of a colour. */
export const MOST = 3;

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
/** One that was taken lies there again this long after, if she is elsewhere. */
const AGAIN_AFTER = 900;
const AGAIN_BEYOND = 460;

/** Where they lie. The first is on the road, where she cannot but find it. */
const LYING: ReadonlyArray<readonly [Spell, number, number]> = [
  ["nova", 8, 159],
  ["mend", -59, 823],
  ["ward", 163, 908],
  ["hush", 540, 1274],
  ["mend", -77, 1586],
  ["ward", 247, 1805],
  ["hush", -799, 1175],
  ["mend", 556, 2029],
  // Along the ways out, and by the places that are worth getting to.
  ["nova", -1645, 1253],
  ["mend", -2195, 1218],
  ["ward", -2957, 1400],
  ["hush", -2850, 1850],
  ["nova", 2146, 1291],
  ["mend", 2730, 1411],
  ["ward", 3146, 1650],
  ["hush", 3761, 1785],
  ["mend", 42, 3710],
  ["ward", 116, 4253],
  ["hush", 533, 4485],
];

/**
 * What the last of a lair leaves behind, for the ones that are hard to beat; the
 * rest leave nothing. A spell is for getting out of trouble. When every lair
 * paid for the next with a flame, there was no trouble.
 */
const LEFT_BY: Readonly<Record<string, Spell>> = {
  camp: "nova",
  graves: "hush",
  gate: "ward",
  sunken: "hush",
  brood: "mend",
  barrows: "ward",
  giant: "mend",
  raiders: "nova",
  king: "mend",
  watchers: "hush",
  frost: "ward",
};

interface Scroll {
  spell: Spell;
  x: number;
  y: number;
  /** When it was taken, if it was. */
  taken: number | null;
  /** Left by something she killed: once taken it is gone for good. */
  dropped: boolean;
}

const slot = (spell: Spell) => SPELLS.findIndex((s) => s.id === spell);

export class Satchel {
  /** How many of each she has, in the order of SPELLS. */
  readonly held = [0, 0, 0, 0];
  /** How many of SPELLS she knows, from the first. Nothing takes that away. */
  known = 1;
  private scrolls: Scroll[] = [];

  constructor() {
    this.restore();
  }

  /** What the lairs she has cleared have taught her: a spell, or nothing new. */
  learn(cleared: number): Spell | null {
    if (this.known >= SPELLS.length || cleared < LEARNT_AT[this.known]) return null;
    const { id } = SPELLS[this.known];
    this.held[this.known++] = 1;
    return id;
  }

  /** The ones she knows, in order. */
  knows(): Spell[] {
    return SPELLS.slice(0, this.known).map((s) => s.id);
  }

  /** She has none, and they all lie where they did. */
  restore(): void {
    this.held.fill(0);
    this.scrolls = LYING.map(([spell, x, y]) => ({ spell, x, y, taken: null, dropped: false }));
  }

  /** The last of a band has fallen here. What she could not read is not there. */
  leave(pack: string, x: number, y: number): void {
    const spell = LEFT_BY[pack];
    if (spell && slot(spell) < this.known) this.scrolls.push({ spell, x, y, taken: null, dropped: true });
  }

  /** One of those she can read, left at (x, y) by something that kept no lair. */
  leaveOne(x: number, y: number, t: number): void {
    const { id } = SPELLS[Math.floor(t * 10) % this.known];
    this.scrolls.push({ spell: id, x, y, taken: null, dropped: true });
  }

  /** One more of each that she can read. It is what people pay in. */
  add(): void {
    for (let i = 0; i < this.known; i++) this.held[i] = Math.min(MOST, this.held[i] + 1);
  }

  /** Which of those that lie about she has taken, and how long ago. */
  ages(t: number): (number | null)[] {
    return LYING.map(([, x, y]) => {
      const s = this.scrolls.find((q) => !q.dropped && q.x === x && q.y === y);
      return s && s.taken !== null ? t - s.taken : null;
    });
  }

  /** As it was when it was written down. */
  resume(held: readonly number[], known: number, ages: readonly (number | null)[], t: number): void {
    this.restore();
    this.known = Math.max(1, Math.min(SPELLS.length, Math.floor(known)));
    for (let i = 0; i < this.known; i++) this.held[i] = Math.max(0, Math.min(MOST, Math.floor(held[i] ?? 0)));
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
      if (found?.took || d > FOUND || slot(s.spell) >= this.known) continue;
      found = { spell: s.spell, took: this.count(s.spell) < MOST };
      if (!found.took) continue;
      s.taken = t;
      this.held[slot(s.spell)]++;
    }
    if (found?.took) this.scrolls = this.scrolls.filter((s) => !s.dropped || s.taken === null);
    return found;
  }

  /** The ones still lying there. */
  lying(): readonly { spell: Spell; x: number; y: number }[] {
    return this.scrolls.filter((s) => s.taken === null && slot(s.spell) < this.known);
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
