// Where she stands on the moor when she has come out of somewhere.

import { LADDER } from "@/lib/rpg/boughs";

export const KEEP_DOORSTEP = { x: 0, y: 2254 };
/** The black tower, and the foot of its steps. */
export const TOWER_POS = { x: -1225, y: 2065 };
export const TOWER_DOORSTEP = { x: TOWER_POS.x, y: TOWER_POS.y - 144 };
/** The crack in the rock that the gulch is through. */
export const CLEFT_POS = { x: -1260, y: 2800 };
export const GULCH_DOORSTEP = { x: CLEFT_POS.x, y: CLEFT_POS.y - 124 };
/** The cliff in the dead wood, and where she stands at the foot of the crack in it. */
export const CLIFF_POS = { x: -1225, y: 77 };
export const CLIFF_DOORSTEP = { x: CLIFF_POS.x - 32, y: CLIFF_POS.y - 186 };
/** The stone that says who goes up it, and how. */
export const CLIFF_STONE_POS = { x: -949, y: -3 };
/** The witch's house, on the driest ground in the mire. */
export const HOVEL_POS = { x: -2270, y: 1670 };
export const HOVEL_DOORSTEP = { x: HOVEL_POS.x, y: HOVEL_POS.y - 104 };
/** The foot of the ladder in the enchanted forest. */
export const LADDER_FOOT = { x: LADDER.x, y: LADDER.footY };
