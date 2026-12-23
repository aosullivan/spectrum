// The one question the rest of the engine asks about the redrawn art: under
// this look, what stands in for this bitmap? The world's tables still name the
// older bitmaps, so every earlier look keeps its own art untouched.

import { figureFor } from "@/lib/rpg/cast";
import { lowSun } from "@/lib/rpg/look";
import type { Sprite } from "@/lib/rpg/screen";
import { sculpt, type Figure } from "@/lib/rpg/sculpt";
import { thingFor } from "@/lib/rpg/things";
import { scenerySprite } from "@/lib/rpg/woods";

/** The figure drawn in place of a bitmap, or undefined to draw the bitmap. */
export function redrawn(spr: Sprite, burning = true): Figure | undefined {
  return lowSun() ? (figureFor(spr) ?? thingFor(spr, burning)) : undefined;
}

/**
 * One still picture of whatever a bitmap is drawn as now: what its shadow is
 * cut from, and what falls over when it dies.
 */
export function stillOf(spr: Sprite): Sprite {
  if (!lowSun()) return spr;
  const fig = figureFor(spr) ?? thingFor(spr);
  return fig ? sculpt(fig, 56, "left", undefined) : (scenerySprite(spr, 48, "left") ?? spr);
}
