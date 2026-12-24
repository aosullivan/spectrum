// What each power looks like, wherever it is shown: in its slot on the panel,
// on its scroll, and loose on the ground. The picture is the power itself, so
// that nobody has to remember what a colour stood for.

import { sixteenBit } from "@/lib/rpg/look";
import { B, BB, BC, BM, BR, BW, BY, C, K, R, T, W, Y } from "@/lib/rpg/palette";
import { sprite, type Sprite } from "@/lib/rpg/screen";
import { mixInk } from "@/lib/rpg/sixteen";
import type { Spell } from "@/lib/rpg/spells";

/** The spells, and what is not a spell. */
export type Power = Spell | "heart" | "gold";

/** A ball of fire with its tongues going up. */
const FLAME = [
  "........r........",
  ".......rRr...r...",
  "..r....rRRr.rr...",
  "..rr..rRRRrrRr...",
  "..rRr.rRyRRRRr...",
  "..rRRrRRyyRRRRr..",
  ".rRRRRRyyyyRRRr..",
  ".rRRyRRyYYyRRRRr.",
  ".rRRyyyYYYyyRRRr.",
  "rRRyyYYYwYYyyRRr.",
  "rRRyYYwwwwYYyRRRr",
  "rRRyYwwwwwwYyyRRr",
  "rRRyYwwwwwwYyyRRr",
  ".rRRyYwwwwYYyRRr.",
  ".rrRRyYYYYYyRRrr.",
  "..rrRRyyyyyRRrr..",
  "....rrrRRRrrr....",
];

/** A shield, quartered, with a boss. */
const SHIELD = [
  "kkkkkkkkkkkkkkk",
  "kwwwwwwiiiiiiik",
  "kwIIIIIiDDDDDik",
  "kwIIIIIiDDDDDik",
  "kwIIIIIiDDDDDik",
  "kwIIIkwwwkDDDik",
  "kwwwwwIIDwiiiik",
  "kiiiiwIIDwwwwwk",
  "kiDDDwDDDwIIIwk",
  "kiDDDkwwwkIIIwk",
  "kiDDDDDwIIIIIwk",
  ".kiDDDDwIIIIwk.",
  ".kiDDDDwIIIIwk.",
  "..kiDDDwIIIwk..",
  "...kiiDwIwwk...",
  "....kkiwwkk....",
  "......kkk......",
];

/** A flake of snow, six ways. */
const FLAKE = [
  ".......ww.......",
  "....w..ww..w....",
  "....ww.ww.ww....",
  ".ww..wwwwww..ww.",
  ".www..iwwi..www.",
  "..iww..ww..wwi..",
  "wwwwww.ww.wwwwww",
  ".iiiwwwwwwwwiii.",
  ".iiiwwwwwwwwiii.",
  "wwwwww.ww.wwwwww",
  "..iww..ww..wwi..",
  ".www..iwwi..www.",
  ".ww..wwwwww..ww.",
  "....ww.ww.ww....",
  "....w..ww..w....",
  ".......ww.......",
];

const HEART = [
  "..kkkk...kkkk..",
  ".kIIIIk.kIIIDk.",
  "kIwwIIIkIIIIIDk",
  "kIwwIIIIIIIIIDk",
  "kIwIIIIIIIIIDDk",
  "kIIIIIIIIIIIDDk",
  "kIIIIIIIIIIIDDk",
  ".kIIIIIIIIIDDk.",
  "..kIIIIIIIDDk..",
  "...kIIIIIDDk...",
  "....kIIIDDk....",
  ".....kIDDk.....",
  "......kDk......",
  ".......k.......",
];

/** A cross, in the red that life is everywhere: what mends. */
const CROSS = [
  "....kkkkkkk....",
  "....kwIIIDk....",
  "....kwIIIDk....",
  "....kwIIIDk....",
  "kkkkkwIIIDkkkkk",
  "kwwwwwIIIIIIIDk",
  "kwIIIIIIIIIIIDk",
  "kwIIIIIIIIIIIDk",
  "kwIIIIIIIIIIIDk",
  "kDDDDIIIIIDDDDk",
  "kkkkkwIIIDkkkkk",
  "....kwIIIDk....",
  "....kwIIIDk....",
  "....kDDDDDk....",
  "....kkkkkkk....",
];

/** Three coins: one up on its edge, and two lying flat at the foot of it. */
const COINS = [
  "......kkkkk......",
  "....kkwYYYYkk....",
  "...kwwYYYYYYyk...",
  "...kwYYyyyYYyk...",
  "..kwYYyYYYyYYyk..",
  "..kYYYyYYYyYYyk..",
  "..kYYYyYYYyYYyk..",
  "...kYYYyyyYYyk...",
  ".kkkkYYYYYYykkkk.",
  "kYwwYkkyyykkYwwYk",
  "kYYYYYykkkyYYYYYk",
  "kyyyyyyk.kyyyyyyk",
  ".kkkkkk...kkkkkk.",
];

const SHAPES: Record<Power, readonly string[]> = { nova: FLAME, ward: SHIELD, hush: FLAKE, mend: CROSS, heart: HEART, gold: COINS };

function inksOf(p: Power): Record<string, number> {
  const all = { ".": T, k: K, w: BW };
  const deep = sixteenBit();
  switch (p) {
    case "nova":
      return { ...all, r: R, R: BR, y: Y, Y: BY };
    case "ward":
      return { ...all, i: BC, I: deep ? mixInk(BC, BB) : BC, D: deep ? mixInk(BB, C) : C };
    case "hush":
      return { ...all, i: deep ? mixInk(BM, BB) : BB };
    case "mend":
      return { ...all, I: BR, D: R };
    case "heart":
      return { ...all, I: BR, D: R };
    case "gold":
      return { ...all, y: deep ? mixInk(Y, R) : Y, Y: BY };
  }
}

/** Put one drawing on another. */
function over(ground: string[], what: readonly string[], x: number, y: number): string[] {
  return ground.map((row, j) => {
    const line = what[j - y];
    if (!line) return row;
    return [...row].map((ch, i) => (line[i - x] && line[i - x] !== "." ? line[i - x] : ch)).join("");
  });
}

/**
 * Rolled at head and foot, with the power painted on it. It has no outline but
 * its own dark ends: from across a clearing it is ten pixels tall, and a black
 * line round everything is then most of what there is.
 */
function scroll(icon: readonly string[]): string[] {
  const wide = 23;
  const roll = ["qPPPPPPPPPPPPPPPPPPPPPq", "qpppppppppppppppppppppq", ".qqqqqqqqqqqqqqqqqqqqq."];
  const page = Array.from({ length: icon.length + 2 }, () => "..PPPPPPPPPPPPPPPPPPp..");
  // Its lines go too, but for those inside it.
  return over([...roll, ...page, ...roll], icon.map((l) => l.replace(/k/g, "s")), (wide - icon[0].length) >> 1, 4);
}

/** What stands for an outline on white. */
const DARK: Record<Power, number> = { nova: R, ward: B, hush: B, mend: R, heart: R, gold: R };

const made = new Map<string, Sprite>();

/**
 * "bare" is the power alone, as it stands in a slot or lies loose; "scroll" is
 * the same thing painted on what she can pick up and keep.
 */
export function drawn(p: Power, how: "bare" | "scroll"): Sprite {
  const key = `${sixteenBit()}|${p}|${how}`;
  let hit = made.get(key);
  if (!hit) {
    const inks = inksOf(p);
    hit =
      how === "bare"
        ? sprite([...SHAPES[p]], inks)
        : sprite(scroll(SHAPES[p]), { ...inks, s: DARK[p], P: BW, p: W, q: Y, ...(p === "hush" ? { w: inks.i } : {}) });
    made.set(key, hit);
  }
  return hit;
}
