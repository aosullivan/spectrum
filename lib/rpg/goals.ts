// What to do next, and where that is.
//
// There was always a list of things to do, but it was on the map and only had
// on it what somebody had already asked for; from the start of the game to the
// first conversation there was nothing on it at all. So there is always one
// thing here that is the thing to do. It is kept until it is done or she turns
// to another, so that it never flits from one to the next as she walks.

import type { Denizen } from "@/lib/rpg/denizens";
import { ERRANDS, LEY_STONES, type Errands } from "@/lib/rpg/errands";
import { LAND_NAMES } from "@/lib/rpg/lands";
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
}

/** What the game knows that a goal depends on. */
export interface Progress {
  errands: Errands;
  awake: readonly boolean[];
  denizens: readonly Denizen[];
  /** A lair that will not fill again has been emptied. */
  beaten: (pack: string) => boolean;
}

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
  const person = (id: string) => p.denizens.find((d) => d.id === id);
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
    const giver = person(e.giver);
    if (e.ready && giver) {
      const text = e.item ? `TAKE THE ${e.item} TO THE ${e.who}` : `TELL THE ${e.who} IT IS DONE`;
      all.push({ id: e.id, text, x: giver.x, y: giver.y, high: giver.height + 8, close: true, rank: COLLECT });
    } else all.push({ id: e.id, text: e.goal, x: e.at.x, y: e.at.y, high: 44, close: e.item !== undefined, rank: ASKED });
  }
  for (const e of ERRANDS) {
    const giver = person(e.giver);
    if (!giver || p.errands.heard(e.id)) continue;
    all.push({ id: e.id, text: `SPEAK TO THE ${e.who}`, x: giver.x, y: giver.y, high: giver.height + 8, close: true, rank: OPEN });
  }
  if (!p.beaten("gate")) {
    all.push({ id: "gate", text: "BEAT THE GUARDS AT THE KEEP", x: KEEP_POS.x, y: KEEP_GATE_Y - 40, high: 60, close: false, rank: OPEN });
  }
  const far = (g: Goal) => Math.hypot(g.x - x, g.y - y);
  return all.sort((a, b) => a.rank - b.rank || far(a) - far(b));
}

/** The one she is on: whichever it was, while there is still something to it. */
export function goalOf(p: Progress, chosen: string | null, x: number, y: number): Goal | null {
  const all = goalsFrom(p, x, y);
  return all.find((g) => g.id === chosen) ?? all[0] ?? null;
}
