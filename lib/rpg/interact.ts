// Things in the world you can do something with: people who talk, items you
// take, and the way out. Dragontorc's grammar — you walk up, a windowed
// prompt appears, and one key does the deed.

import { textWidth } from "@/lib/rpg/assets";
import type { GateId } from "@/lib/rpg/levels";
import type { Billboard } from "@/lib/rpg/projection";
import type { Sprite } from "@/lib/rpg/screen";

export type Interaction =
  | {
      kind: "talk";
      /** Shown as the speaker's name in the dialogue window. */
      name: string;
      /** One window-full per entry; the player pages through them. */
      lines: readonly string[];
    }
  /** `kept` is the lair of whatever will not let her have it. If it is `gold`, it is so much of it. */
  | { kind: "pickup"; item: string; onTake: string; kept?: string; gold?: number }
  /**
   * Says its piece, then mends the mage. Repeatable — the pool does not run
   * out.
   */
  | { kind: "bless"; name: string; lines: readonly string[] }
  /** Says her piece the first time, and then it is what she has to sell (wares.ts). */
  | { kind: "shop"; name: string; lines: readonly string[] }
  /** Where she will wake, from now on. */
  | { kind: "waystone" }
  /** From the fire she wakes at to any other she has been to. */
  | { kind: "travel" }
  /** One of the three that have gone dark (errands.ts), by which land it is in. */
  | { kind: "stone"; which: number }
  /** Up a rope, or down it: which of the place's own. */
  | { kind: "climb"; rope: number }
  /** The one out of doors, which is up from the moor or down to it (boughs.ts). */
  | { kind: "ladder" }
  /** What has come down in a way through the mountains, to be blown out of it (rockfall.ts). */
  | { kind: "rocks"; which: GateId }
  /** One of the lamps on the cliff, to be lit (lamplight.ts). */
  | { kind: "lamp"; which: number }
  /** Something that wakes when it is touched, and changes the place (site.ts). */
  | { kind: "wake"; says: string }
  | { kind: "exit" };

export interface Actor extends Billboard {
  /** Stable id, so a taken item stays taken. */
  id: string;
  /** How close you must be, in world units. */
  reach: number;
  /** Verb shown in the prompt, e.g. "SPEAK TO THE HERMIT". */
  label: string;
  /**
   * What pressing the key does. Creatures with nothing to say — a spider,
   * an orc — leave this out and simply prowl.
   */
  interaction?: Interaction;
  /** What it looks like once it has been woken or lit, for what does not go away when it is touched. */
  woken?: Sprite;
}

/** The nearest actor within its own reach, or null. */
export function actorInReach(
  actors: readonly Actor[],
  x: number,
  y: number,
  skip: ReadonlySet<string>,
): Actor | null {
  let best: Actor | null = null;
  let bestDist = Infinity;
  for (const a of actors) {
    if (skip.has(a.id) || !a.interaction) continue;
    const dx = x - a.x;
    const dy = y - a.y;
    const d = dx * dx + dy * dy;
    if (d < a.reach * a.reach && d < bestDist) {
      best = a;
      bestDist = d;
    }
  }
  return best;
}

/**
 * Break text into lines that fit `maxPx` at `scale`. The pixel font has no
 * lower case, so callers pass upper-case copy — which is period-correct
 * anyway.
 */
export function wrapText(text: string, maxPx: number, scale: number): string[] {
  const words = text.split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let line = "";
  for (const word of words) {
    const candidate = line ? `${line} ${word}` : word;
    if (line && textWidth(candidate, scale) > maxPx) {
      lines.push(line);
      line = word;
    } else {
      line = candidate;
    }
  }
  if (line) lines.push(line);
  return lines;
}
