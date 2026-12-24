// What there is to spend gold on: a few magic things, each bought once and kept.
//
// They are for getting about and for making more of what is found. None of them
// makes his lightning any stronger or a blow any lighter: that comes of his
// level and of what people give him, and the fights are weighed for it.

import { sixteenBit } from "@/lib/rpg/look";
import { B, BB, BC, BR, BW, BY, C, K, R, T, W, Y } from "@/lib/rpg/palette";
import { sprite, type Sprite } from "@/lib/rpg/screen";
import { mixInk } from "@/lib/rpg/sixteen";

export type WareId = "ring" | "lodestone" | "jar" | "rod" | "hourglass" | "satchel";

export interface Ware {
  id: WareId;
  name: string;
  price: number;
  /** What it does, as she says it. */
  does: string;
}

/**
 * Dearest last. What the gold mark brings him in is about 90 by level 4, 315 by
 * 8, 670 by 12, 1000 by 16 and 1800 in all, so it is a while before he can have
 * the next of them, and there is some over for whatever else is to be sold.
 */
export const WARES: readonly Ware[] = [
  { id: "ring", name: "OTTER RING", price: 60, does: "DEEP WATER WILL NOT SLOW YOU. IT THINKS YOU ARE AN OTTER." },
  { id: "lodestone", name: "LODESTONE", price: 100, does: "GOLD COMES TO YOU. SO DO HEARTS, ONCE IT IS QUIET." },
  { id: "jar", name: "SPELL JAR", price: 160, does: "LOOSE SPELLS LAST TWICE AS LONG BEFORE THEY GO OUT." },
  { id: "rod", name: "DOWSING ROD", price: 220, does: "SCROLLS SHOW AT THE EDGE OF YOUR DIAL FROM FAR OFF." },
  { id: "hourglass", name: "HOURGLASS", price: 320, does: "SHIELD AND FREEZE LAST HALF AS LONG AGAIN." },
  { id: "satchel", name: "DEEP SATCHEL", price: 500, does: "ROOM FOR ONE MORE OF EVERY SCROLL. DO NOT PUT YOUR HEAD IN." },
];

/** What it is set down as among the things he has taken. Nothing in the world has such a name. */
export const keptAs = (id: WareId): string => `ware-${id}`;

/** From how far off the lodestone draws, and how fast. */
export const DRAWS_FROM = 95;
export const DRAWS_AT = 130;
/** How many times as long a loose spell lasts in the jar. */
export const JARRED_FOR = 2;
/** How far off the rod knows a scroll. */
export const DOWSES = 900;
/** How many times as long shield and freeze go on by the hourglass. */
export const RUNS_ON = 1.5;

// --------------------------------------------------------------- pictures

const PICTURES: Readonly<Record<WareId, readonly string[]>> = {
  ring: [
    ".....kkkkkk.....",
    "....kwCCccbk....",
    "....kCCccbbk....",
    ".....kCcbbk.....",
    "...kkkykkykkk...",
    "..kwYYyyyyYYyk..",
    ".kwYykkkkkkyYyk.",
    ".kYyk......kyyk.",
    "kwYk........kYyk",
    "kYyk........kyyk",
    "kYyk........kyyk",
    "kYYk........kyyk",
    ".kYyk......kyyk.",
    ".kYYykkkkkkyyyk.",
    "..kyYYYyyyyyyk..",
    "...kkyyyyyykk...",
    ".....kkkkkk.....",
  ],
  lodestone: [
    ".kkkkk.....kkkkk.",
    ".kwwWk.....kwwWk.",
    ".kwwWk.....kwwWk.",
    ".kwwWk.....kwwWk.",
    ".kkkkk.....kkkkk.",
    ".kIIRk.....kIIRk.",
    ".kIIRk.....kIIRk.",
    ".kIIRk.....kIIRk.",
    ".kIIRk.....kIIRk.",
    ".kIIIRk...kIIIRk.",
    ".kIwIIRkkkIIIIRk.",
    "..kIwIIIIIIIIRk..",
    "..kIIwIIIIIIRRk..",
    "...kIIIIIIIRRk...",
    "....kRRRRRRRk....",
    ".....kkkkkkk.....",
  ],
  jar: [
    "....kkkkkkk....",
    "...kwYYYyyyk...",
    "...kYYYyyyyk...",
    "...kkkkkkkkk...",
    "...kwc...cbk...",
    "..kw...R...bk..",
    ".kw...RR....bk.",
    ".kw..RRRR...bk.",
    ".kw..RIIRR..bk.",
    ".kc.RRIYIRR.bk.",
    ".kc.RIYYYIR.bk.",
    ".kc.RIYwYIR.bk.",
    ".kc..RYwYR..bk.",
    ".kcc..RRR..cbk.",
    "..kccccccccbk..",
    "...kkkkkkkkk...",
  ],
  rod: [
    ".kk...........kk.",
    "kYyk.........kYyk",
    "kYyk.........kYyk",
    ".kYyk.......kYyk.",
    "..kYyk.....kYyk..",
    "...kYyk...kYyk...",
    "....kYyk.kYyk....",
    ".....kYykYyk.....",
    "......kYYyk......",
    ".......kYyk......",
    ".......kYyk......",
    "....c..kYyk..c...",
    "...c...kwCk...c..",
    "...c..kwwCCk..c..",
    "...c..kwCCCk..c..",
    "....c..kkkk..c...",
    ".....cc....cc....",
  ],
  hourglass: [
    "kkkkkkkkkkkkkkk",
    "kwYYYYYyyyyyyyk",
    "kkkkkkkkkkkkkkk",
    ".kyk.......kyk.",
    ".kykIIIIIIIkyk.",
    ".kykwIIIIIckyk.",
    ".kyk.kIIIk.kyk.",
    ".kyk..kIk..kyk.",
    ".kyk..kIk..kyk.",
    ".kyk.kwIck.kyk.",
    ".kykw..I..ckyk.",
    ".kykw.III.ckyk.",
    ".kykIIIIIIIkyk.",
    "kkkkkkkkkkkkkkk",
    "kwYYYYYyyyyyyyk",
    "kkkkkkkkkkkkkkk",
  ],
  satchel: [
    ".....kkkkkkk.....",
    "....kIkkkkkIk....",
    "...kIk.....kIk...",
    "..kkkkkkkkkkkkk..",
    ".kwIIIIIIIIIIIDk.",
    ".kIIIIIIIIIIIDDk.",
    ".kIIIIIIIIIIIDDk.",
    ".kDIIIkkkkkIIDDk.",
    ".kkDIkwYYyykIDkk.",
    ".kIkkkYkkyykkkDk.",
    ".kIIIkYYyyykIIDk.",
    ".kIIIIkkkkkIIDDk.",
    ".kIIIIIIIIIIIDDk.",
    ".kIIIIIIIIIIDDDk.",
    ".kDDDDDDDDDDDDDk.",
    "..kkkkkkkkkkkkk..",
  ],
};

const made = new Map<string, Sprite>();
/** One of them as it is shown in her list. */
export function pictureOf(id: WareId): Sprite {
  const deep = sixteenBit();
  const key = `${deep}|${id}`;
  let hit = made.get(key);
  if (!hit) {
    hit = sprite([...PICTURES[id]], {
      ".": T, k: K, w: BW, W, Y: BY, y: Y, C: BC, c: C, b: deep ? mixInk(BB, B) : B,
      R: deep ? mixInk(BR, R) : R, D: deep ? mixInk(R, K) : R,
      // Leather, sand with the light in it, or what is on fire.
      I: id === "satchel" ? (deep ? mixInk(Y, K) : Y) : id === "hourglass" ? BC : BR,
    });
    made.set(key, hit);
  }
  return hit;
}
