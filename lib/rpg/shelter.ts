// Ground nothing hostile will follow her on to.

import { FOREST_POS } from "@/lib/rpg/boughs";
import { HERMITAGE_POS } from "@/lib/rpg/hermitage";
import { LASTPOST_POS, LOOKOUT_POS, OASIS_POS, REEDCUTTER_POS } from "@/lib/rpg/lands";
import { realmAt } from "@/lib/rpg/realms";
import { TINKER_POS, TOWN_POS } from "@/lib/rpg/town";
import { VILLAGE_POS } from "@/lib/rpg/village";
import { CIRCLE_POS, GROVE_POS } from "@/lib/rpg/world";

/** The stones, the hermit's clearing, the village, the pool, the elves' stand and the place she began. */
export const SHELTER: ReadonlyArray<{ x: number; y: number; r: number }> = [
  { ...CIRCLE_POS, r: 150 },
  { ...HERMITAGE_POS, r: 160 },
  { ...VILLAGE_POS, r: 205 },
  { ...TOWN_POS, r: 262 },
  { ...GROVE_POS, r: 175 },
  { x: 550, y: 240, r: 95 },
  { x: 0, y: 40, r: 110 },
  { ...REEDCUTTER_POS, r: 120 },
  { ...LOOKOUT_POS, r: 120 },
  { ...LASTPOST_POS, r: 115 },
  { ...OASIS_POS, r: 150 },
  { ...FOREST_POS, r: 330 },
  // She is just outside the wall, and he stands with his back to the moor to buy.
  { ...TINKER_POS, r: 95 },
];

export function sheltered(x: number, y: number): boolean {
  const r = realmAt(x);
  if (r) return r.safe?.(x - r.ox, y) ?? false;
  return SHELTER.some((s) => (x - s.x) ** 2 + (y - s.y) ** 2 < s.r * s.r);
}
