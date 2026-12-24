// Letters on the screen. By itself, so that anything can write a word without
// having the whole of the panel, and the map in its corner, to do it with.

import { glyph } from "@/lib/rpg/assets";
import type { Odds } from "@/lib/rpg/levels";
import { sixteenBit } from "@/lib/rpg/look";
import { BG, BR, BW, BY } from "@/lib/rpg/palette";
import type { Screen } from "@/lib/rpg/screen";
import { DROP } from "@/lib/rpg/sixteen";

/** What colour the level of a thing is written in, by what sort of a match it is for him. */
export const ODDS_INK: Readonly<Record<Odds, number>> = { easy: BG, even: BW, hard: BY, grim: BR };

export function drawText(
  s: Screen,
  str: string,
  x: number,
  y: number,
  scale: number,
  colour: number,
): void {
  if (sixteenBit() && colour !== DROP) drawText(s, str, x + 1, y + 1, scale, DROP);
  let cx = x;
  for (const ch of str) {
    const g = glyph(ch, colour);
    if (g) {
      s.blit(g, cx, y, scale);
      cx += (g.w + 1) * scale;
    } else {
      cx += 4 * scale;
    }
  }
}
