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
import {
  BAND_POS, BARROWS_POS, CARRION_POS, CINDER_POS, FROST_POS, GALLOWS_POS, HOLLOW_POS, LAND_NAMES, REEDS_POS, SLAG_POS, SNOWCAMP_POS, SOUTHROAD_POS, STATUES_POS,
  SUNKEN_POS, TEMPLE_POS, THICKET_POS, WATCHERS_POS, WATCHTOWER_POS,
} from "@/lib/rpg/lands";
import { FOR_GOOD, HOMES } from "@/lib/rpg/combat";
import { TOP, levelAt, levelOf, levelOfErrand, readyFor, upTo } from "@/lib/rpg/levels";
import { placeIn } from "@/lib/rpg/realms";
import { CLIFF_DOORSTEP, CLIFF_STONE_POS, TOWER_DOORSTEP } from "@/lib/rpg/thresholds";
import { HENGE_POS, KEEP_GATE_Y, KEEP_POS } from "@/lib/rpg/world";

/** Something she was asked to do or is to be paid for, somebody with something to ask, one of the great ones, or a lair for the practice. */
export type GoalKind = "mission" | "new" | "great" | "hunt";

export interface Goal {
  id: string;
  kind: GoalKind;
  /** How far there is to walk to it, and the errand it is, if it is one. */
  away: number;
  errand?: Errand;
  /** Done, and to be paid for. */
  ready?: boolean;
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
  /** How strong whatever is to be met with there is. */
  level: number;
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
  /** A lair has been emptied at least once. */
  cleared: (pack: string) => boolean;
  /** How strong he is, and whether there is no getting to a place yet. */
  level: number;
  shut: (x: number, y: number) => boolean;
}

/** Set down among the places she has been to when somebody speaks of the black tower, though she has only heard of it. */
export const TOLD_OF_TOWER = "TOLD OF THE BLACK TOWER";
/** Those who do. */
export const TELL_OF_TOWER: ReadonlySet<string> = new Set(["hermit", "watch", "child", "landlady", "keep-seer"]);

/**
 * Whatever is nearest first, whether it is to be done, or paid for, or asked
 * about; and with none of that left that he is a match for, something to get
 * stronger by. What is a good deal more than a match for him comes after it all.
 */
const TO_DO = 0;
const HUNT = 1;
const BEYOND_HIM = 2;
/** One of the great ones, that is a little above him: not until there is nothing better to do. */
const GREAT = HUNT + 0.5;
const great = (pack: string | undefined, item?: string) => FOR_GOOD.has(pack ?? "") || item === "EGG" || item === "FIRST COAL";

interface Ranked extends Omit<Goal, "away"> {
  rank: number;
  /** One of those that is only to be beaten the once. */
  great?: boolean;
}

/** Lairs that nobody asks about, for whoever wants the practice. */
const HUNTS: ReadonlyArray<readonly [pack: string, text: string, at: Spot]> = [
  ["southroad", "CLEAR THE SOUTH ROAD", SOUTHROAD_POS],
  ["thicket", "CLEAR THE SPIDERS FROM THE THICKET", THICKET_POS],
  ["band", "BREAK UP THE BAND SOUTH OF THE KEEP", BAND_POS],
  ["watchers", "LAY THE WATCHERS IN THE WEST", WATCHERS_POS],
  ["henge", "CLEAR THE HENGE", HENGE_POS],
  ["gallows", "CLEAR THE GALLOWS", GALLOWS_POS],
  ["temple", "CLEAR THE BURIED TEMPLE", TEMPLE_POS],
  ["hollow", "CLEAR THE SPIDER HOLLOW", HOLLOW_POS],
  ["reeds", "CLEAR THE REEDS", REEDS_POS],
  ["statues", "BREAK THE STATUES ON THE FIRE ROAD", STATUES_POS],
  ["sunken", "CLEAR THE SUNKEN GRAVES", SUNKEN_POS],
  ["carrion", "CLEAR THE GIBBETS", CARRION_POS],
  ["frost", "CLEAR THE FROZEN DEAD", FROST_POS],
  ["snowcamp", "CLEAR THE SNOW CAMP", SNOWCAMP_POS],
  ["cinder", "CLEAR THE CINDER WOOD", CINDER_POS],
  ["slag", "CLEAR THE SLAG PITS", SLAG_POS],
  ["web", "CLEAR THE WEBS IN THE WEST", HOMES.web],
  ["towers", "BRING DOWN THE GARGOYLES ON THE KEEP", HOMES.towers],
  ["mirage", "LAY THE WRAITHS IN THE DESERT", HOMES.mirage],
  ["vultures", "DRIVE OFF THE VULTURES", HOMES.vultures],
  ["barrows", "LAY THE DEAD IN THE BARROWS", BARROWS_POS],
  ["watchtower", "CLEAR THE WATCHTOWER", WATCHTOWER_POS],
];

const about = new Map<string, number>();
/** How strong what is round somebody is. They do not go far enough for it to change. */
function levelBy(id: string, at: Spot): number {
  let level = about.get(id);
  if (level === undefined) about.set(id, (level = levelAt(at.x, at.y)));
  return level;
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
      id: `stone-${s.land}`, kind: dead ? "mission" : "great", ready: dead, x: s.x, y: s.y, high: 66, close: dead, rank: TO_DO, level: dead ? 1 : levelBy(s.keeper, s), great: !dead,
      text: dead ? `TOUCH THE STONE IN ${LAND_NAMES[s.land]}` : `KILL ${s.title}`,
    });
  });
  const open = p.errands.open();
  for (const e of open) {
    const giver = asker(e);
    if (e.ready && giver) {
      const text = e.item ? `TAKE THE ${e.item} TO THE ${e.who}` : `TELL THE ${e.who} IT IS DONE`;
      all.push({ id: e.id, kind: "mission", errand: e, ready: true, text, ...giver, close: true, rank: TO_DO, level: 1 });
    } else all.push({ id: e.id, kind: "mission", errand: e, text: e.goal, x: e.at.x, y: e.at.y, high: 44, close: e.item !== undefined || e.within !== undefined, within: e.within, rank: TO_DO, level: levelOfErrand(e), great: great(e.lair, e.item) });
  }
  ERRANDS.forEach((e) => {
    const giver = asker(e);
    // Nobody asks for a second thing before the first is done, or for what he is not up to.
    if (!giver || p.errands.asks(e.giver)?.id !== e.id) return;
    // There is no way up to the sky until the black tower has been won.
    if (e.after && !p.beaten(e.after)) return;
    all.push({ id: e.id, kind: "new", errand: e, text: `SPEAK TO THE ${e.who}`, ...giver, close: true, rank: TO_DO, level: levelBy(e.giver, giver.within ?? giver) });
  });
  if (!p.beaten("gate")) {
    all.push({ id: "gate", kind: "great", text: "BEAT THE GUARDS AT THE KEEP", x: KEEP_POS.x, y: KEEP_GATE_Y - 40, high: 60, close: false, rank: TO_DO, level: levelBy("gate", KEEP_POS), great: true });
  }
  // Nobody tells her about the cliff. She has to have come across it.
  if (p.seen("THE CLIFF") && !p.taken("undying-lamp")) {
    const been = p.seen("INSIDE THE CLIFF");
    const dead = p.beaten("lamplighter");
    all.push({
      id: "cliff", kind: dead ? "mission" : "great", ready: dead, ...(been ? CLIFF_DOORSTEP : CLIFF_STONE_POS), high: 44, close: !been || dead, rank: TO_DO, great: !dead, level: dead ? 1 : levelOf("lamplighter", placeIn("cliff", 272, 340).x, 340),
      text: dead ? "TAKE THE LAMP FROM THE SHRINE" : been ? "BEAT THE LAMPLIGHTER ON THE CLIFF" : "FIND A WAY UP THE CLIFF",
      within: been ? placeIn("cliff", 272, dead ? 216 : 340) : undefined,
    });
  }
  // Nor is there anything to be done up the black tower that anybody asks for, until the wyrm does.
  if ((p.seen("THE BLACK TOWER") || p.seen(TOLD_OF_TOWER)) && !p.beaten("crown") && !p.errands.heard("egg")) {
    const within = placeIn("summit", 200, 300);
    all.push({ id: "tower", kind: "great", text: "FIND WHAT IS UP THE BLACK TOWER", ...TOWER_DOORSTEP, high: 44, close: true, rank: TO_DO, within, great: true, level: levelBy("crown", within) });
  }
  for (const [pack, text, at] of HUNTS) {
    if (!p.cleared(pack)) all.push({ id: `hunt-${pack}`, kind: "hunt", text, x: at.x, y: at.y, high: 44, close: false, rank: HUNT, level: levelBy(pack, at) });
  }
  // What there is no getting to yet is not something to be set about, though he may have been asked for it.
  const shut = (g: Ranked) => p.shut((g.within ?? g).x, (g.within ?? g).y);
  const can = all.filter((g) => g.kind === "mission" || !shut(g));
  for (const g of can) {
    if (g.kind === "mission" && shut(g)) g.rank = BEYOND_HIM + TOP + g.level;
    else if (!upTo(g.level, p.level)) g.rank = BEYOND_HIM + g.level;
    else if (g.great && !readyFor(g.level, p.level)) g.rank = GREAT;
  }
  // Somebody to talk to is nothing to be warned of, unless he would have to go through what is too much for him.
  for (const g of can) if (g.kind === "new" && upTo(g.level, p.level)) g.level = Math.min(g.level, p.level);
  return can.map((g) => ({ ...g, away: lengthOf({ x, y }, routeTo({ x, y }, g)) })).sort((a, b) => a.rank - b.rank || a.away - b.away);
}

/** No more than this many of what nobody has asked him to do, or they bury what somebody has. */
const NEW_LISTED = 4;
const HUNTS_LISTED = 3;

/**
 * As much of that as is worth putting in front of somebody of `level`, in the
 * order it is listed in: all he was asked, and the nearest of the rest that he is
 * up to. `on` is what he is about, which is there whatever it is.
 */
export function listed(all: readonly Goal[], level: number, on: string | null): Goal[] {
  const near = (kind: GoalKind, most: number) => {
    const of = all.filter((g) => g.kind === kind).sort((a, b) => a.away - b.away);
    const few = new Set(kind === "mission" ? of : of.filter((g) => upTo(g.level, level)).slice(0, most));
    return of.filter((g) => few.has(g) || g.id === on);
  };
  const out = [...near("mission", Infinity), ...near("new", NEW_LISTED), ...near("great", Infinity), ...near("hunt", HUNTS_LISTED)];
  return out.length > 0 ? out : all.slice(0, 1);
}

/** The one she is on: whichever it was, while there is still something to it. */
export function goalOf(p: Progress, chosen: string | null, x: number, y: number): Goal | null {
  const all = goalsFrom(p, x, y);
  return all.find((g) => g.id === chosen) ?? all[0] ?? null;
}
