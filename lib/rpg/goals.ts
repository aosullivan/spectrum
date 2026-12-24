// What to do next, and where that is.
//
// There was always a list of things to do, but it was on the map and only had
// on it what somebody had already asked for; from the start of the game to the
// first conversation there was nothing on it at all. So there is always one
// thing here that is the thing to do. It is kept until it is done or she turns
// to another, so that it never flits from one to the next as she walks.

import { lengthOf, routeTo } from "@/lib/rpg/borders";
import type { Denizen } from "@/lib/rpg/denizens";
import { ERRANDS, LEY_STONES, type Errand, type Errands } from "@/lib/rpg/errands";
import type { Spot } from "@/lib/rpg/lands";
import { LAND_NAMES } from "@/lib/rpg/lands";
import { placeIn } from "@/lib/rpg/realms";
import { CLIFF_DOORSTEP, CLIFF_STONE_POS, TOWER_DOORSTEP } from "@/lib/rpg/thresholds";
import { KEEP_GATE_Y, KEEP_POS } from "@/lib/rpg/world";

export interface Goal {
  id: string;
  /** What to do, said as somebody would say it. */
  text: string;
  x: number;
  y: number;
  /** How high over the ground a pointer to it should hang. */
  high: number;
  /** It is somebody or something to walk up to, and not a place to clear. */
  close: boolean;
  /** Where it really is, if that is under or over the moor and (x, y) is only the door to it. */
  within?: Spot;
  /** What there is to be made for first, if that is not it, and how far it all comes to. */
  via?: Spot;
  far?: number;
}

/** What the game knows that a goal depends on. */
export interface Progress {
  errands: Errands;
  awake: readonly boolean[];
  denizens: readonly Denizen[];
  /** A lair that will not fill again has been emptied. */
  beaten: (pack: string) => boolean;
  /** She has been to a place, by its name, or has taken a thing, by its id. */
  seen: (place: string) => boolean;
  taken: (id: string) => boolean;
}

/** Set down among the places she has been to when somebody speaks of the black tower, though she has only heard of it. */
export const TOLD_OF_TOWER = "TOLD OF THE BLACK TOWER";
/** Those who do. */
export const TELL_OF_TOWER: ReadonlySet<string> = new Set(["hermit", "watch", "child", "landlady", "keep-seer"]);

/** Soonest first: what is only waiting to be collected, then what was asked, then the rest. */
const COLLECT = 0;
const ASKED = 1;
const OPEN = 2;

interface Ranked extends Goal {
  rank: number;
}

/** Everything there is to do just now, best first from (x, y). */
export function goalsFrom(p: Progress, x: number, y: number): Goal[] {
  const all: Ranked[] = [];
  /** Whoever asks for one, wherever they are to be found. */
  const asker = (e: Errand): Pick<Goal, "x" | "y" | "high" | "within"> | null => {
    const who = p.denizens.find((d) => d.id === e.giver);
    if (who) return { x: who.x, y: who.y, high: who.height + 8 };
    return e.home ? { ...e.home, high: 60, within: e.hearth } : null;
  };
  LEY_STONES.forEach((s, i) => {
    if (p.awake[i]) return;
    const dead = p.beaten(s.keeper);
    all.push({
      id: `stone-${s.land}`, x: s.x, y: s.y, high: 66, close: dead, rank: dead ? COLLECT : OPEN,
      text: dead ? `TOUCH THE STONE IN ${LAND_NAMES[s.land]}` : `KILL ${s.title}`,
    });
  });
  const open = p.errands.open();
  for (const e of open) {
    const giver = asker(e);
    if (e.ready && giver) {
      const text = e.item ? `TAKE THE ${e.item} TO THE ${e.who}` : `TELL THE ${e.who} IT IS DONE`;
      all.push({ id: e.id, text, ...giver, close: true, rank: COLLECT });
    } else all.push({ id: e.id, text: e.goal, x: e.at.x, y: e.at.y, high: 44, close: e.item !== undefined || e.within !== undefined, within: e.within, rank: ASKED });
  }
  ERRANDS.forEach((e, i) => {
    const giver = asker(e);
    if (!giver || p.errands.heard(e.id)) return;
    // Nobody asks for a second thing before the first is done.
    if (ERRANDS.slice(0, i).some((o) => o.giver === e.giver && !p.errands.done(o.id))) return;
    // There is no way up to the sky until the black tower has been won.
    if (e.after && !p.beaten(e.after)) return;
    all.push({ id: e.id, text: `SPEAK TO THE ${e.who}`, ...giver, close: true, rank: OPEN });
  });
  if (!p.beaten("gate")) {
    all.push({ id: "gate", text: "BEAT THE GUARDS AT THE KEEP", x: KEEP_POS.x, y: KEEP_GATE_Y - 40, high: 60, close: false, rank: OPEN });
  }
  // Nobody tells her about the cliff. She has to have come across it.
  if (p.seen("THE CLIFF") && !p.taken("undying-lamp")) {
    const been = p.seen("INSIDE THE CLIFF");
    const dead = p.beaten("lamplighter");
    all.push({
      id: "cliff", ...(been ? CLIFF_DOORSTEP : CLIFF_STONE_POS), high: 44, close: !been || dead, rank: dead ? COLLECT : OPEN,
      text: dead ? "TAKE THE LAMP FROM THE SHRINE" : been ? "BEAT THE LAMPLIGHTER ON THE CLIFF" : "FIND A WAY UP THE CLIFF",
      within: been ? placeIn("cliff", 272, dead ? 216 : 340) : undefined,
    });
  }
  // Nor is there anything to be done up the black tower that anybody asks for, until the wyrm does.
  if ((p.seen("THE BLACK TOWER") || p.seen(TOLD_OF_TOWER)) && !p.beaten("crown") && !p.errands.heard("egg")) {
    all.push({
      id: "tower", text: "FIND WHAT IS UP THE BLACK TOWER", ...TOWER_DOORSTEP, high: 44, close: true, rank: OPEN,
      within: placeIn("summit", 200, 300),
    });
  }
  const far = new Map(all.map((g) => [g, lengthOf({ x, y }, routeTo({ x, y }, g))]));
  return all.sort((a, b) => a.rank - b.rank || far.get(a)! - far.get(b)!);
}

/** The one she is on: whichever it was, while there is still something to it. */
export function goalOf(p: Progress, chosen: string | null, x: number, y: number): Goal | null {
  const all = goalsFrom(p, x, y);
  return all.find((g) => g.id === chosen) ?? all[0] ?? null;
}
