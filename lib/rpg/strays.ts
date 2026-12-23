// The odd one out on its own: bigger than its kind, belonging to no lair, and
// somewhere different every time.
//
// There is never more than one abroad. It is put down well out of sight, near
// a way she might be going, and walks about there; she can see it from far off
// and go round it if she likes. When it is dead, or she has left it behind,
// there is a while with none, and then there is another somewhere else.
//
// What can turn up where is in STRAYS. How they fight is all in combat.ts.

import { lookAt, nearBorder } from "@/lib/rpg/borders";
import type { Kind } from "@/lib/rpg/combat";
import { DRAGON_HOME } from "@/lib/rpg/denizens";
import { PLACES_BEYOND, TRACKS, landAt, type Land } from "@/lib/rpg/lands";
import { SHELTER } from "@/lib/rpg/shelter";
import { KEEP_POS, onLava, resolveMove } from "@/lib/rpg/world";

export interface Stray {
  kind: Kind;
  /** What it says when it has seen her, and what it is called when it is dead. */
  title: string;
  name: string;
  h: number;
  life: number;
  might: number;
  size: number;
}

const TROLL: Stray = { kind: "troll", title: "A LONE TROLL", name: "THE LONE TROLL", h: 52, life: 30, might: 1.2, size: 1.15 };
const OGRE: Stray = { kind: "orc", title: "AN OGRE", name: "THE OGRE", h: 37, life: 26, might: 1.1, size: 1.25 };
const SPIDER: Stray = { kind: "spider", title: "A GIANT SPIDER", name: "THE GIANT SPIDER", h: 25, life: 26, might: 1.55, size: 1.35 };
const KNIGHT: Stray = { kind: "ghoul", title: "A BONE KNIGHT", name: "THE BONE KNIGHT", h: 32, life: 28, might: 1.1, size: 1.25 };
const PHANTOM: Stray = { kind: "wraith", title: "A TALL PHANTOM", name: "THE TALL PHANTOM", h: 36, life: 26, might: 1.2, size: 1.2 };
const STATUE: Stray = { kind: "gargoyle", title: "A LIVING STATUE", name: "THE LIVING STATUE", h: 34, life: 26, might: 1, size: 1.2 };
const DEVIL: Stray = { kind: "devil", title: "A GREAT SAND DEVIL", name: "THE SAND DEVIL", h: 39, life: 38, might: 1.3, size: 1.4 };

export const STRAYS: Readonly<Record<Land, readonly Stray[]>> = {
  moor: [TROLL, OGRE, KNIGHT, SPIDER, PHANTOM],
  mire: [SPIDER, KNIGHT, PHANTOM],
  fells: [TROLL, OGRE, STATUE],
  waste: [OGRE, STATUE, KNIGHT],
  desert: [DEVIL, PHANTOM, STATUE],
};

/** How near to her one is put down, and how far. */
const NEAREST = 640;
const FURTHEST = 1100;
/** How far to the side of a way it keeps. */
const ASIDE = 80;
const FURTHER_ASIDE = 90;
/** No nearer than this to anybody's lair, or to the wyrm. */
const APART = 280;

/** Every so often along every way there is, the leyline with them. */
const ALONG: ReadonlyArray<{ x: number; y: number; nx: number; ny: number }> = [
  [[0, 40], [0, KEEP_POS.y - 240]] as const,
  ...TRACKS,
].flatMap((way) =>
  way.slice(1).flatMap(([bx, by], i) => {
    const [ax, ay] = way[i];
    const len = Math.hypot(bx - ax, by - ay);
    return Array.from({ length: Math.ceil(len / 60) }, (_, k) => {
      const t = (k * 60) / len;
      return { x: ax + (bx - ax) * t, y: ay + (by - ay) * t, nx: (by - ay) / len, ny: (ax - bx) / len };
    });
  }),
);

/** Room for something big to walk about in, away from anywhere that is somebody's. */
function roomFor(x: number, y: number, lairs: ReadonlyArray<{ x: number; y: number }>): boolean {
  const off = (p: { x: number; y: number }) => Math.hypot(x - p.x, y - p.y);
  if (nearBorder(x, y) && lookAt(x, y).free < 90) return false;
  if (lairs.some((l) => off(l) < APART) || off(DRAGON_HOME) < APART + 60) return false;
  if (off(KEEP_POS) < 340 || SHELTER.some((s) => off(s) < s.r + 150)) return false;
  if (PLACES_BEYOND.some((p) => off(p) < p.open + 130)) return false;
  for (let a = 0; a < 8; a++) {
    const px = x + Math.sin((a / 8) * Math.PI * 2) * 60;
    const py = y + Math.cos((a / 8) * Math.PI * 2) * 60;
    const to = resolveMove(x, y, px, py);
    if (to.x !== px || to.y !== py || onLava(px, py)) return false;
  }
  return !onLava(x, y);
}

/**
 * Somewhere for the next to be: in the land she is in, near a way, ahead of her
 * sooner than behind, and far enough off that she does not see it come. Null if a few tries found
 * nowhere, which is no matter: it is asked again.
 */
export function layStray(
  her: { x: number; y: number; fx: number; fy: number },
  lairs: ReadonlyArray<{ x: number; y: number }>,
  roll: () => number,
): { stray: Stray; x: number; y: number } | null {
  const land = landAt(her.x, her.y);
  const near = ALONG.filter((p) => {
    if (landAt(p.x, p.y) !== land) return false;
    const d = Math.hypot(p.x - her.x, p.y - her.y);
    return d > NEAREST && d < FURTHEST && (p.x - her.x) * her.fx + (p.y - her.y) * her.fy > -0.3 * d;
  });
  for (let i = 0; i < 6; i++) {
    let x: number;
    let y: number;
    if (near.length > 0) {
      const p = near[Math.floor(roll() * near.length)];
      const aside = (ASIDE + roll() * FURTHER_ASIDE) * (roll() < 0.5 ? -1 : 1);
      x = p.x + p.nx * aside;
      y = p.y + p.ny * aside;
    } else {
      const turn = Math.atan2(her.fx, her.fy) + (roll() - 0.5) * 2.4;
      const far = NEAREST + roll() * (FURTHEST - NEAREST);
      x = her.x + Math.sin(turn) * far;
      y = her.y + Math.cos(turn) * far;
    }
    if (Math.hypot(x - her.x, y - her.y) < NEAREST || landAt(x, y) !== land || !roomFor(x, y, lairs)) continue;
    const of = STRAYS[landAt(x, y)];
    return { stray: of[Math.floor(roll() * of.length)], x, y };
  }
  return null;
}
