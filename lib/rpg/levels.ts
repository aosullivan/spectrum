// How strong he is, how strong everything else is, and what is shut to him
// until he is strong enough.
//
// Everybody goes by the one count, 1 to 50. There is one rule for the land: the
// further it is to walk to, the higher the level of whatever lives there. What
// is under a roof has a level of its own. A fight between two of the same level
// is the fight as it was made and tried (combat.ts); all a level does is weigh
// the blows of one against the other, so there is only ever the difference
// between them to think about.
//
// How much there is to be afraid of in a thing, wherever it lives, is another
// matter (`toughness`, combat.ts). That is what it leaves goes by, and what
// there is to be learnt from it.
//
// He gets stronger by what he does: whatever he kills, and an errand done.

import { CROSSINGS, lengthOf, routeTo, sideOf } from "@/lib/rpg/borders";
import type { Errand } from "@/lib/rpg/errands";
import { landAt } from "@/lib/rpg/lands";
import { whichRealm } from "@/lib/rpg/realms";
import type { RealmId } from "@/lib/rpg/site";

export const TOP = 50;

// --------------------------------------------------------------- his own climb

/** What it takes to be done with the first level, and how much more with each after it. */
const FIRST = 24;
const STEEPER = 3.2;
const toNext = (level: number) => FIRST + (level - 1) * STEEPER;
/**
 * What an errand is worth, as a share of whatever level he is. By measure it
 * would be nothing late on, and early on three of them would be two levels.
 */
const ERRAND = 1 / 5;
/** What a thing is worth out of a lair he has cleared before, of what it was the first time. */
export const STALE = 1 / 4;

/** What level `earned` comes to, and how much of the way it is to the next. */
export function standing(earned: number): { level: number; along: number } {
  let level = 1;
  let left = earned;
  while (level < TOP && left >= toNext(level)) left -= toNext(level++);
  return { level, along: level < TOP ? left / toNext(level) : 1 };
}
/** What it takes in all to be of a level. */
export const takes = (level: number): number => Array.from({ length: Math.min(TOP, level) - 1 }, (_, i) => toNext(i + 1)).reduce((a, b) => a + b, 0);
/**
 * He went up half as fast again until 25 December 2026, and everything there is
 * at a level was moved down to match. This is what somebody had learnt by then,
 * as it would be now: the number is lower, and there is nothing he could read, do
 * or open that he cannot still.
 */
export function atThisPace(earned: number): number {
  let was = 1;
  let left = earned;
  const next = () => 12 + (was - 1) * 1.85;
  while (was < TOP && left >= next()) {
    left -= next();
    was++;
  }
  const at = was + (was < TOP ? left / next() : 0);
  const i = Math.max(1, WAS_AT.findIndex(([then]) => then > at));
  const [[from, to], [upTo, beyond]] = [WAS_AT[i - 1], WAS_AT[i] ?? WAS_AT[WAS_AT.length - 1]];
  const now = Math.min(TOP, to + ((at - from) / (upTo - from)) * (beyond - to));
  const level = Math.floor(now + 1e-9);
  return takes(level) + Math.max(0, now - level) * toNext(level);
}
const WAS_AT = [[1, 1], [4, 3], [6, 4], [8, 5], [9, 6], [11, 7], [13, 8], [15, 10], [17, 11], [20, 13], [21, 14], [24, 16], [50, 34], [51, 35]] as const;
/** `earned`, with an errand run. */
export const withErrand = (earned: number): number => earned + toNext(standing(earned).level) * ERRAND;

// --------------------------------------------------------------- the country

/**
 * The land goes up by ten steps, and this is the level he is at when he has
 * done what there is to do on the way to each. It is measured and not chosen:
 * a change to what anything is worth moves it, and if it is not moved to match
 * there will be a gate that he cannot come up to with what is on his own side.
 */
const STEPS = [1, 2, 3, 5, 7, 9, 11, 13, 15, 16] as const;
/** The level of something `step` up, counting from 1; it can be part of the way. */
const at = (step: number): number => {
  const i = Math.max(0, Math.min(STEPS.length - 2, Math.floor(step) - 1));
  return Math.round(STEPS[i] + (STEPS[i + 1] - STEPS[i]) * (Math.min(step, STEPS.length) - 1 - i));
};
/** And how many steps up a level is, which goes on past the last of them. */
const stepsTo = (level: number): number => {
  let i = 0;
  while (i < STEPS.length - 2 && level > STEPS[i + 1]) i++;
  return i + 1 + (level - STEPS[i]) / (STEPS[i + 1] - STEPS[i]);
};

const START = { x: 0, y: 40 };
/** How far there is to walk before it begins to get harder, and how much further for each step. */
const EASY = 680;
const EACH = 560;
/** As hard as it gets where there is nothing to stop anybody going, and beyond the mountains. */
const OPEN_TOP = 8;
const FELLS_TOP = 9;

/** Under a roof, or over one: how many steps up. */
const INDOORS: Readonly<Record<RealmId, number>> = {
  hovel: 1, boughs: 1, cliff: 4, keep: 4, roof: 4, gulch: 5, maze: 6, trolls: 7, chasm: 7,
  tower: 8, loft: 9, summit: 9, heavens: 9, under: 9,
};
/** The great ones, and whoever is further in than the rest. */
const OWN: Readonly<Record<string, number>> = { well: 5, gaoler: 5, bull: 6, queen: 10 };

/** The level of whatever is to be met with at (x, y). */
export function levelAt(x: number, y: number): number {
  const id = whichRealm(x);
  if (id) return at(INDOORS[id]);
  const to = { x, y };
  const far = lengthOf(START, routeTo(START, to));
  const most = landAt(x, y) === "fells" ? FELLS_TOP : OPEN_TOP;
  return at(Math.max(1, Math.min(most, 1 + (far - EASY) / EACH)));
}

/** The level of a lair, that has its home at (x, y). */
export const levelOf = (pack: string, x: number, y: number): number => (pack in OWN ? at(OWN[pack]) : levelAt(x, y));

const asked = new Map<string, number>();
/** The level of a thing somebody wants done. */
export function levelOfErrand(e: Errand): number {
  let level = asked.get(e.id);
  if (level === undefined) {
    const where = e.within ?? e.at;
    asked.set(e.id, (level = levelOf(e.item === "FIRST COAL" ? "queen" : (e.lair ?? ""), where.x, where.y)));
  }
  return level;
}

/** What an errand of a `level` is paid, if it is paid in gold. */
export const wages = (level: number): number => 5 * Math.round((25 + 12.5 * level) / 5);

// ----------------------------------------------------------- blow for blow

/**
 * Whether somebody would ask him to do a thing of level `its` yet. To begin with
 * it is only what he is a match for already, so that he has to get stronger between
 * one errand and the next. Once he knows his way about he is told of what is a bit
 * further off too, and then further, or somebody who does not trouble with every
 * lair would run out of things to do.
 */
const KNOWS_HIS_WAY = 5;
const KNOWN_ABOUT = 8;
export const mayBeAsked = (its: number, his: number): boolean => apart(its, his) <= (his < KNOWS_HIS_WAY ? 0.5 : his < KNOWN_ABOUT ? 1 : 2);
/** How many he can have in hand before nobody will give him another. */
export const inHandAt = (level: number): number => (level < 3 ? 1 : level < 7 ? 2 : 3);
/** And the first level at which they would. */
export function askedFrom(its: number): number {
  let level = 1;
  while (!mayBeAsked(its, level)) level++;
  return level;
}

/** Beyond this many steps between them it makes no more odds. */
const MOST_APART = 6;
const apart = (a: number, b: number) => (a === b ? 0 : Math.max(-MOST_APART, Math.min(MOST_APART, stepsTo(a) - stepsTo(b))));

/** What is above him is a good deal more trouble than what is beneath him is less. */
const weigh = (over: number, above: number, beneath: number) => (over > 0 ? above : beneath) ** over;

/** What a blow of his is worth against something of level `its`. */
export const bites = (his: number, its: number): number => 1 / weigh(apart(its, his), 1.2, 1.14);
/** And what one of its is worth against him. */
export const weighs = (its: number, his: number): number => weigh(apart(its, his), 1.26, 1.15);

/** How much of a match something is for him: beneath him, about his own size, more than that, and a good deal more. */
export type Odds = "easy" | "even" | "hard" | "grim";
export function odds(its: number, his: number): Odds {
  const over = apart(its, his);
  return over < -0.5 ? "easy" : over <= 0.5 ? "even" : over <= 2 ? "hard" : "grim";
}
/** Whether it is enough more than he is for him to be told. */
export const overHim = (its: number, his: number): boolean => apart(its, his) > 0.5;
/** Whether it is worth his while to try it yet; and whether it is, for one of the great ones. */
export const upTo = (its: number, his: number): boolean => apart(its, his) <= 1;
export const readyFor = (its: number, his: number): boolean => apart(its, his) <= 0.5;

// ------------------------------------------------- what his lightning comes to

/** From this level he can hold it back in the staff, and let it all go at once. */
export const CHARGES_AT = 3;
/** And from each of these a charge goes on from what it strikes to so many more. */
const LEAPS: ReadonlyArray<readonly [level: number, to: number]> = [[6, 2], [8, 3], [11, 4], [14, Infinity]];

/** How many more a charge goes on to, for somebody of `level`. */
export const leapsAt = (level: number): number => LEAPS.reduce((most, [from, to]) => (level >= from ? to : most), 0);

/** What there is to be told of all that came to him between one level and another. */
export function learntBetween(was: number, now: number): string[] {
  const came = (at: number) => at > was && at <= now;
  const out = came(CHARGES_AT) ? ["NOW HOLD SPACE TO CHARGE   LET GO TO STRIKE"] : [];
  const [level, to] = LEAPS.findLast(([at]) => came(at)) ?? [];
  if (level === undefined || to === undefined) return out;
  return [...out, level === LEAPS[0][0] ? `A CHARGE NOW LEAPS ON TO ${to} MORE` : to === Infinity ? "A CHARGE NOW LEAPS ON TO ALL OF THEM" : `A CHARGE NOW LEAPS ON TO ${to}`];
}

// ---------------------------------------------------------- what is shut to him

export type GateId = "ridge-pass" | "ridge-gap" | "tower" | "under";

export interface Gate {
  id: GateId;
  /** A step under that of what is beyond it: there is a first one to be taken up. */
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
  "ridge-pass": { id: "ridge-pass", level: at(6) },
  "ridge-gap": { id: "ridge-gap", level: at(6) },
  tower: { id: "tower", level: at(7), errand: "gaoler", want: "KILL THE GAOLER FOR THE WYRM" },
  under: { id: "under", level: at(8), errand: "egg", want: "TAKE THE WYRM ITS EGG" },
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

/** What has given way to him, and what would. */
export class Gates {
  private readonly opened = new Set<GateId>();
  private readonly his: () => number;
  private readonly paid: (errand: string) => boolean;

  constructor(his: () => number, paid: (errand: string) => boolean) {
    this.his = his;
    this.paid = paid;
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
    return this.his() >= level && (errand === undefined || this.paid(errand));
  }

  /** What he lacks for it, to be told to him. */
  lacks(id: GateId): string {
    const { level, errand, want } = GATES[id];
    const strong = this.his() >= level;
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
