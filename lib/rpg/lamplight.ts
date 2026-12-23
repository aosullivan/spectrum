// The lamps round the shrine on the cliff, and which of them are burning.
//
// It matters more than most lamps do: he who tends them is only there to be hit
// where one of them is shining on him (see combat.ts).

/** Where they stand, in the cliff's own coordinates (cliff.ts). */
export const LAMP_SPOTS: ReadonlyArray<readonly [number, number]> = [[196, 306], [348, 306], [386, 388], [282, 428], [182, 400]];
/** How far round itself one lights, and how high it stands. */
export const LAMP_LIGHTS = 52;
export const LAMP_HIGH = 40;
/** What a lamp is called, to whatever has to change with it. */
export const lampId = (which: number) => `lamp-${which + 1}`;
export const lampOf = (id: string): number => (id.startsWith("lamp-") ? Number(id.slice(5)) - 1 : -1);

export interface Lamp {
  x: number;
  y: number;
  burning: boolean;
}

export class Lamps {
  readonly all: readonly Lamp[];

  /** `west` is where on the plane the cliff begins. */
  constructor(west: number) {
    this.all = LAMP_SPOTS.map(([x, y]) => ({ x: west + x, y, burning: true }));
  }

  /** Is there lamplight on this? */
  on(x: number, y: number): boolean {
    return this.all.some((l) => l.burning && Math.hypot(l.x - x, l.y - y) < LAMP_LIGHTS);
  }

  /** The nearest that is or is not burning, if there is one within `reach`. */
  nearest(x: number, y: number, burning: boolean, reach = Infinity): Lamp | null {
    let best: Lamp | null = null;
    let near = reach;
    for (const l of this.all) {
      const d = Math.hypot(l.x - x, l.y - y);
      if (l.burning === burning && d < near) [best, near] = [l, d];
    }
    return best;
  }

  /** As he likes them. */
  relight(): void {
    for (const l of this.all) l.burning = true;
  }
}
