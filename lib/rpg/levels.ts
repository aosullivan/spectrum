// How strong he is, how strong everything else is, and what is shut to him
// until he is strong enough.
//
// There is one rule for the land: the further it is to walk to, the higher the
// level of whatever lives there. What is under a roof has a level of its own.
// A fight between two of the same level is the fight as it was made and tried
// (combat.ts); all a level does is weigh the blows of one against the other,
// so there is only ever the difference between them to think about.
//
// He gets stronger by what he does: whatever he kills, a lair cleared for the
// first time, and an errand done. What is far beneath him teaches him nothing.

import { CROSSINGS, lengthOf, routeTo, sideOf } from "@/lib/rpg/borders";
import type { Errand } from "@/lib/rpg/errands";
import { landAt } from "@/lib/rpg/lands";
import { whichRealm } from "@/lib/rpg/realms";
import type { RealmId } from "@/lib/rpg/site";

export const TOP = 10;

// --------------------------------------------------------------- the country

const START = { x: 0, y: 40 };
/** How far there is to walk before it begins to get harder, and how much further for each level. */
const EASY = 400;
const EACH = 560;
/** As hard as it gets where there is nothing to stop anybody going. */
const OPEN_TOP = 8;

/** Under a roof, or over one. */
const INDOORS: Readonly<Record<RealmId, number>> = {
  hovel: 1, boughs: 1, cliff: 4, keep: 4, roof: 4, gulch: 5, maze: 6, trolls: 7, chasm: 7,
  tower: 8, loft: 9, summit: 9, heavens: 9, under: 9,
};
/** The great ones, and whoever is further in than the rest. */
const OWN: Readonly<Record<string, number>> = { well: 5, gaoler: 5, bull: 6, queen: 10 };

/** The level of whatever is to be met with at (x, y). */
export function levelAt(x: number, y: number): number {
  const id = whichRealm(x);
  if (id) return INDOORS[id];
  const to = { x, y };
  const far = lengthOf(START, routeTo(START, to));
  const most = landAt(x, y) === "fells" ? TOP - 1 : OPEN_TOP;
  return Math.max(1, Math.min(most, Math.floor(1 + (far - EASY) / EACH)));
}

/** The level of a lair, that has its home at (x, y). */
export const levelOf = (pack: string, x: number, y: number): number => OWN[pack] ?? levelAt(x, y);

const asked = new Map<string, number>();
/** The level of a thing somebody wants done. */
export function levelOfErrand(e: Errand): number {
  let level = asked.get(e.id);
  if (level === undefined) {
    const at = e.within ?? e.at;
    asked.set(e.id, (level = e.item === "FIRST COAL" ? OWN.queen : levelOf(e.lair ?? "", at.x, at.y)));
  }
  return level;
}

// ----------------------------------------------------------- blow for blow

/** Beyond this many between them it makes no more odds. */
const MOST_APART = 6;
const apart = (a: number, b: number) => Math.max(-MOST_APART, Math.min(MOST_APART, a - b));

/** What is above him is a good deal more trouble than what is beneath him is less. */
const weigh = (over: number, above: number, beneath: number) => (over > 0 ? above : beneath) ** over;

/** What a blow of his is worth against something of level `its`. */
export const bites = (his: number, its: number): number => 1 / weigh(apart(its, his), 1.2, 1.14);
/** And what one of its is worth against him. */
export const weighs = (its: number, his: number): number => weigh(apart(its, his), 1.26, 1.15);

// ------------------------------------------------------------- what it earns

/** What it takes to be of each level, from the first. */
const NEEDS = [0, 60, 140, 380, 820, 1500, 2100, 2900, 3400, 4100] as const;

export function levelFor(worth: number): number {
  let level = 1;
  while (level < TOP && worth >= NEEDS[level]) level++;
  return level;
}
/** What it takes to be of a level. */
export const needsFor = (level: number): number => NEEDS[Math.min(TOP, Math.max(1, level)) - 1];

/** How far he is from this level to the next, to 1. */
export function toNext(worth: number): number {
  const level = levelFor(worth);
  if (level === TOP) return 1;
  return (worth - NEEDS[level - 1]) / (NEEDS[level] - NEEDS[level - 1]);
}

/** What is so far beneath him that there is nothing left to be learnt from it. */
const STALE = 4;
/** For killing something that took `whole` to kill. */
export function forKilling(whole: number, its: number, his: number): number {
  const stale = Math.max(0, Math.min(1, (his - its) / STALE));
  return Math.round(whole * (0.5 + its * 0.18) * (1 - stale));
}
/** For the first time a lair is cleared, and for an errand. */
export const forClearing = (its: number): number => 8 * its;
export const forErrand = (its: number): number => 20 * its;

/** For laying a hand on one of the three stones, or on the lamp: as much as an errand. */
export const forWaking = forErrand;

// ---------------------------------------------------------- what is shut to him

export type GateId = "ridge-pass" | "ridge-gap" | "tower" | "under";

export interface Gate {
  id: GateId;
  /** One under that of what is beyond it: there is a first step to be taken up. */
  level: number;
  /** An errand that has to have been done as well, and how to say so. */
  errand?: string;
  want?: string;
}

/**
 * Rocks have come down in both of the ways through the mountains, and it takes
 * some strength to shift them. The two worst places are sealed, and what opens
 * them is whose favour he is in as well.
 */
export const GATES: Readonly<Record<GateId, Gate>> = {
  "ridge-pass": { id: "ridge-pass", level: 6 },
  "ridge-gap": { id: "ridge-gap", level: 6 },
  tower: { id: "tower", level: 7, errand: "gaoler", want: "KILL THE GAOLER FOR THE WYRM" },
  under: { id: "under", level: 8, errand: "egg", want: "TAKE THE WYRM ITS EGG" },
};
export const PASSES = CROSSINGS.filter((c) => c.what === "pass");
const MOUNTAINS: readonly GateId[] = ["ridge-pass", "ridge-gap"];
const NONE: readonly GateId[] = [];
/** Short of this they are foothills, and there is no need to go through the mountains to come to them. */
const FELLS_FROM = 3200;

/** What there is between the start and (x, y), any one of which is enough. */
export function gatesTo(x: number, y: number): readonly GateId[] {
  const id = whichRealm(x);
  if (id === "under") return ["under"];
  if (id === "tower" || id === "loft" || id === "summit" || id === "heavens") return ["tower"];
  return id === null && y > FELLS_FROM && sideOf(x, y) === "fells" ? MOUNTAINS : NONE;
}

/** What there is to be told once it would open to him. */
export const NEWS: Readonly<Record<GateId, string>> = {
  "ridge-pass": "YOU CAN BREAK THE ROCKS IN THE MOUNTAIN PASS",
  "ridge-gap": "YOU CAN BREAK THE ROCKS IN THE MOUNTAIN PASS",
  tower: "THE BLACK TOWER WILL OPEN TO YOU NOW",
  under: "THE DOOR BENEATH THE KEEP WILL OPEN NOW",
};

/** How strong he has got, and what has given way to him. */
export class Rise {
  /** All that he has learnt, ever. */
  worth = 0;
  private readonly opened = new Set<GateId>();
  private readonly paid: (errand: string) => boolean;

  constructor(paid: (errand: string) => boolean) {
    this.paid = paid;
  }

  get level(): number {
    return levelFor(this.worth);
  }

  /** He has learnt this much more. The level he has come to by it, if he has. */
  learn(worth: number): number | null {
    const was = this.level;
    this.worth += Math.max(0, worth);
    return this.level > was ? this.level : null;
  }

  open(id: GateId): void {
    this.opened.add(id);
  }
  isOpen(id: GateId): boolean {
    return this.opened.has(id);
  }
  all(): GateId[] {
    return [...this.opened];
  }

  /** Whether it would open to him now. */
  may(id: GateId): boolean {
    const { level, errand } = GATES[id];
    return this.level >= level && (errand === undefined || this.paid(errand));
  }

  /** What he lacks for it, to be told to him. */
  lacks(id: GateId): string {
    const { level, errand, want } = GATES[id];
    const strong = this.level >= level;
    const owed = errand !== undefined && !this.paid(errand);
    if (!owed) return `COME BACK AT LEVEL ${level}`;
    return strong ? `${want} FIRST` : `LEVEL ${level}   ${want}`;
  }

  /** Whether there is no getting to (x, y) yet. */
  shut(x: number, y: number): boolean {
    const by = gatesTo(x, y);
    return by.length > 0 && !by.some((id) => this.opened.has(id) || this.may(id));
  }
}

/** How much of a match something is for him: beneath him, his own size, more than that, and a good deal more. */
export type Odds = "easy" | "even" | "hard" | "grim";
export function odds(its: number, his: number): Odds {
  return its < his ? "easy" : its === his ? "even" : its <= his + 2 ? "hard" : "grim";
}
