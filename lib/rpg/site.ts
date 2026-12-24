// What a place of heights has besides its stone: the fires in it, who and what
// stands there, the ways in and out, and whatever about it can change.

import { type Beyond, Chamber, type Lamp } from "@/lib/rpg/chamber";
import type { Actor } from "@/lib/rpg/interact";
import type { PaletteTable } from "@/lib/rpg/palette";
import type { Billboard } from "@/lib/rpg/projection";
import { BRAZIER, ROPE, TORCH_FLAME_ALT, WALL_TORCH } from "@/lib/rpg/props";
import type { Inks } from "@/lib/rpg/skins";

export type RealmId =
  | "keep" | "tower" | "loft" | "summit" | "under" | "heavens" | "roof"
  | "gulch" | "trolls" | "maze" | "chasm" | "hovel" | "cliff" | "boughs";

/**
 * Where a way goes: into another such place, or out of doors. `flush` is when
 * the two lie over one another there, and she is not to know that she has gone
 * from one to the other: she comes out exactly where she was, and as she was.
 */
export type Passage =
  | { kind: "realm"; id: RealmId; x: number; y: number; yaw: number; flush?: true }
  | { kind: "moor"; x: number; y: number; yaw: number; flush?: true };

/** Walk into the box and she is through it. */
export interface Way {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
  to: Passage;
}

/** Something about the stone that is one way until a thing is done, and then another. */
export interface Change {
  id: string;
  /** Seconds it takes over it. */
  takes: number;
  /** Set the stone as it is `q` of the way through. */
  set(c: Chamber, q: number): void;
}

/** Something hanging down a cliff that can be climbed: its foot, and where she stands at the top of it. */
export interface Rope {
  x: number;
  y: number;
  topY: number;
}

/** That it stands up on the moor, which is to be seen all round it. */
export interface Aloft {
  /** Where on the moor its south-west corner is, and how far up its nought is. */
  x: number;
  y: number;
  up: number;
  /** What of the moor is not to be drawn, being this. */
  omit?: string;
  /** Or it is part of the moor, which draws it from up here as it does from below. */
  part?: boolean;
  /** The moor's map does for it, and it has none of its own. */
  mapless?: boolean;
}

/** A place, in its own coordinates: its south-west corner is nought. */
export interface Plan {
  chamber: Chamber;
  props: readonly Billboard[];
  actors: readonly Actor[];
  ways: readonly Way[];
  changes: readonly Change[];
  ropes: readonly Rope[];
  inks: Inks;
  /** How far off the light is half gone; nought for never. */
  haze: number;
  beyond: Beyond;
  /** Up on the moor, and where; asked for when it is wanted, since the moor is built of places too. */
  over?: () => Aloft;
  /** Open to the sky, or without a bottom: what is all round it. */
  round?: Beyond;
  /** How deep what floats goes down before it stops. */
  thick?: number;
  /** Its own colours, or null for those of the moor round about. */
  palette: ((x: number, y: number) => PaletteTable) | null;
  name(x: number, y: number): string;
  air: "hall" | "wind" | "cave" | "sky";
  /** Where in it nothing will follow her, and she mends. */
  safe?(x: number, y: number): boolean;
  /** How far along the ley runs under it, where it does. */
  ley?: number;
  /** The size of square it is mapped by, if it has passages narrower than most. */
  fine?: number;
  /** Where she gets down from it to the moor, if that is not a way she can walk through. */
  down?: { x: number; y: number };
  /** Where in it can only be got to by jumping, a point to each: for putting her back there when she has saved. */
  leapt?: readonly { x: number; y: number }[];
  /** Nobody has a map of it: hers has only as much on it as she has walked. */
  unmapped?: boolean;
}

const TORCH_FRAMES = [WALL_TORCH, TORCH_FLAME_ALT];

export class Site {
  readonly lamps: Lamp[] = [];
  readonly props: Billboard[] = [];
  readonly actors: Actor[] = [];
  readonly ways: Way[] = [];
  readonly changes: Change[] = [];
  readonly ropes: Rope[] = [];
  readonly c: Chamber;
  constructor(c: Chamber) {
    this.c = c;
  }

  /** A torch on a wall, `up` above the floor it hangs over. */
  torch(x: number, y: number, up = 44, reach = 120): this {
    const z = this.c.heightAt(x, y);
    this.props.push({ x, y, sprite: WALL_TORCH, height: 22, elevate: up - 12, stands: z, frames: TORCH_FRAMES });
    this.lamps.push({ x, y, z: z + up, reach });
    return this;
  }

  brazier(x: number, y: number, reach = 130): this {
    const z = this.c.heightAt(x, y);
    this.props.push({ x, y, sprite: BRAZIER, height: 36, stands: z, solid: 8 });
    this.lamps.push({ x, y, z: z + 34, reach });
    return this;
  }

  /** Light with nothing to show for it: what comes in at a door, or up from a fire. */
  glow(x: number, y: number, z: number, reach: number, power = 1): this {
    this.lamps.push({ x, y, z, reach, power });
    return this;
  }

  put(x: number, y: number, b: Omit<Billboard, "x" | "y">): this {
    this.props.push({ x, y, stands: this.c.heightAt(x, y), ...b });
    return this;
  }

  /** Somebody or something she can do something with. */
  who(x: number, y: number, a: Omit<Actor, "x" | "y">): this {
    this.actors.push({ x, y, stands: this.c.heightAt(x, y), ...a });
    return this;
  }

  /** A rope down a cliff from `topY` to `y`, and a way of going up it and down. */
  rope(x: number, y: number, topY: number): this {
    const n = this.ropes.push({ x, y, topY }) - 1;
    const foot = this.c.heightAt(x, y);
    const top = this.c.heightAt(x, topY);
    this.props.push({ x, y: y + 9, sprite: ROPE, height: top - foot + 7, stands: foot });
    const climb = { reach: 30, height: 0, sprite: ROPE, interaction: { kind: "climb" as const, rope: n } };
    this.actors.push(
      { ...climb, x, y, stands: foot, id: `rope-${n}-foot`, label: "CLIMB THE ROPE" },
      { ...climb, x, y: topY, stands: top, id: `rope-${n}-top`, label: "CLIMB DOWN THE ROPE" },
    );
    return this;
  }

  way(x0: number, y0: number, x1: number, y1: number, to: Passage): this {
    this.ways.push({ x0, y0, x1, y1, to });
    return this;
  }
}
