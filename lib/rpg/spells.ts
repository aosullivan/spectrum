// The scrolls: four spells she can only cast as often as she has found them.
//
// They lie about the moor and the last of a band to fall leaves one behind.
// Walking over one is enough to take it, and casting it uses it up. What each
// spell does to the world is the game's business and the fray's; this is what
// there is of them, and where.

import { sixteenBit } from "@/lib/rpg/look";
import { B, BB, BC, BG, BM, BR, BW, BY, C, G, K, M, R, T, Y } from "@/lib/rpg/palette";
import type { Billboard } from "@/lib/rpg/projection";
import { sprite, type Sprite } from "@/lib/rpg/screen";
import { mixInk } from "@/lib/rpg/sixteen";

export type Spell = "nova" | "ward" | "hush" | "mend";

/** In the order of the keys that cast them. */
export const SPELLS: ReadonlyArray<{
  id: Spell;
  /** What the panel calls it, and what its scroll is called. */
  name: string;
  colour: string;
}> = [
  { id: "nova", name: "BLAST", colour: "RED" },
  { id: "ward", name: "SHIELD", colour: "BLUE" },
  { id: "hush", name: "FREEZE", colour: "VIOLET" },
  { id: "mend", name: "HEAL", colour: "GREEN" },
];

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

/** How far the blast goes, how fast, and what it takes off whatever it meets. */
export const BLAST_REACH = 155;
export const BLAST_SPEED = 430;
export const BLAST_HARM = 12;
export const WARD_TIME = 6;
export const HUSH_TIME = 5;
export const HUSH_REACH = 330;

const FOUND = 17;
/** One that was taken lies there again this long after, if she is elsewhere. */
const AGAIN_AFTER = 260;
const AGAIN_BEYOND = 460;

/** Where they lie. The first is on the road, where she cannot but find it. */
const LYING: ReadonlyArray<readonly [Spell, number, number]> = [
  ["nova", 8, 158],
  ["mend", -34, 470],
  ["ward", 128, 548],
  ["hush", 334, 748],
  ["mend", -44, 906],
  ["ward", 78, 1016],
  ["nova", -268, 1236],
  ["hush", -470, 690],
  ["mend", 236, 1204],
];

/** What the last of each band leaves behind. The great ones come from the hard fights. */
const LEFT_BY: Readonly<Record<string, Spell>> = {
  road: "ward",
  drift: "mend",
  camp: "nova",
  bones: "hush",
  web: "nova",
  hollow: "mend",
  verge: "mend",
  gate: "nova",
  warden: "ward",
  barrow: "hush",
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
  private scrolls: Scroll[] = [];

  constructor() {
    this.restore();
  }

  /** She has none, and they all lie where they did. */
  restore(): void {
    this.held.fill(0);
    this.scrolls = LYING.map(([spell, x, y]) => ({ spell, x, y, taken: null, dropped: false }));
  }

  /** The last of a band has fallen here. */
  leave(pack: string, x: number, y: number): void {
    const spell = LEFT_BY[pack];
    if (spell) this.scrolls.push({ spell, x, y, taken: null, dropped: true });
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
      if (found?.took || d > FOUND) continue;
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
    return this.scrolls.filter((s) => s.taken === null);
  }

  /** The same, to be drawn: a little off the ground, turning over in the light. */
  shown(t: number): Billboard[] {
    return this.lying().map((s) => ({
      x: s.x,
      y: s.y,
      sprite: scrollSprite(s.spell),
      height: 14,
      elevate: 4 + Math.sin(t * 2.2 + s.x) * 1.6,
      glow: true,
    }));
  }
}

const drawn = new Map<string, Sprite>();

/**
 * An open scroll, rolled at head and foot, all of it in the colour of its
 * spell: at eight pixels a coloured ribbon is nothing, and the colour is the
 * whole of what it says.
 */
export function scrollSprite(spell: Spell): Sprite {
  const key = `${sixteenBit()}|${spell}`;
  let hit = drawn.get(key);
  if (!hit) {
    const { ink, deep } = spellInks(slot(spell));
    const mid = sixteenBit() ? mixInk(ink, deep) : ink;
    const pale = sixteenBit() ? mixInk(ink, BW) : BW;
    hit = sprite(
      [
        "..kkkkkkkkkkkk..",
        ".kPPPPPPPPPPPPk.",
        "kYkIIIIIIIIIIkYk",
        "kykDDDDDDDDDDkyk",
        ".kkkkkkkkkkkkkk.",
        "...kPPIIIIIMk...",
        "...kPwwwwwIMk...",
        "...kPIIIIIIMk...",
        "...kPwwwwIIMk...",
        "...kPIIIIIIMk...",
        "...kPwwwwwIMk...",
        "...kIIIIIIMMk...",
        "..kkkkkkkkkkkk..",
        ".kPPPPPPPPPPPPk.",
        "kYkIIIIIIIIIIkYk",
        "kykDDDDDDDDDDkyk",
        ".kkkkkkkkkkkkkk.",
      ],
      { ".": T, k: K, Y, y: BY, w: BW, P: pale, I: ink, M: mid, D: deep },
    );
    drawn.set(key, hit);
  }
  return hit;
}
