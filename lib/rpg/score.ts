// Which tune is wanted, and when to go on to another.
//
// Three tunes that he had to choose between by hand were one tune, in practice,
// for as long as anybody played. So every kind of place has some of its own and
// goes round them, and a fight has another, and nobody has to press anything.
// The rules are all here: sound.ts plays what it is told.

import type { Land } from "@/lib/rpg/lands";
import type { RealmId } from "@/lib/rpg/site";
import { lasts, type TuneId } from "@/lib/rpg/tunes";

/** What is going on, as far as the music minds. */
export type Scene = Land | RealmId | "town" | "indoors" | "fight" | "great";

const PROGRAMME: Readonly<Record<Scene, readonly TuneId[]>> = {
  moor: ["moor", "heath", "ley"],
  mire: ["ley", "turning"],
  fells: ["high", "heath"],
  waste: ["ride", "sand"],
  desert: ["sand", "high"],
  town: ["jig", "heath"],
  indoors: ["heath", "jig"],

  keep: ["vault", "ride"],
  tower: ["vault", "turning"],
  loft: ["vault", "turning"],
  summit: ["above"],
  under: ["turning", "vault"],
  heavens: ["above", "ley"],
  roof: ["above", "ley"],

  gulch: ["turning", "high"],
  trolls: ["feet", "turning"],
  maze: ["turning", "feet"],
  chasm: ["above", "ley"],
  hovel: ["pot"],
  cliff: ["above", "high"],
  // The wood it is in has the same, and nothing stops on the ladder.
  boughs: ["heath", "above", "ley"],

  fight: ["stand", "ride"],
  great: ["huge"],
};
const isFight = (s: Scene) => s === "fight" || s === "great";

/** Seconds of being hunted before the music says so: a rat is not worth it. */
const ALARM = 0.6;
/** And of peace before it believes in it. */
const RELIEF = 4;
/** Seconds in a new place first, so that walking along the edge of two does not go to and fro. */
const SETTLE = 2;
/** About how long to go on with one before another, in seconds. */
const ENOUGH = 60;

export class Conductor {
  private scene: Scene = "moor";
  /** What it would be now, and for how long it would have been. */
  private next: Scene = "moor";
  private for = 0;
  /** How far down its own list each place has got. */
  private readonly turn = new Map<Scene, number>();
  /** Which tune is wanted, and how fast to change to it. */
  tune: TuneId = PROGRAMME.moor[0];
  fade = 0.4;

  /** `rounds` is how many times the one that is playing has been right through. */
  listen(scene: Scene, rounds: number, dt: number): void {
    if (scene !== this.next) {
      // From one sort of trouble to another is still trouble.
      if (!(isFight(scene) && isFight(this.next))) this.for = 0;
      this.next = scene;
    }
    this.for += dt;
    if (this.next !== this.scene) {
      const [was, will] = [isFight(this.scene), isFight(this.next)];
      // It does not get less just because the big one has stopped to breathe.
      const wait = will ? (was && this.next === "fight" ? Infinity : ALARM) : was ? RELIEF : SETTLE;
      if (this.for >= wait) {
        // A fight has a different one next time; a place goes on from where it was.
        if (was) this.on(this.scene);
        this.scene = this.next;
        this.fade = will ? 0.12 : was ? 0.9 : 0.5;
        // Out on the moor again, or in at a door: if what is playing would do
        // there as well, there is no call to stop it. Anywhere else says where it is.
        const same = PROGRAMME[this.scene].indexOf(this.tune);
        if (same >= 0 && (this.scene === "moor" || this.scene === "indoors")) this.turn.set(this.scene, same);
        this.tune = this.due();
      }
      return;
    }
    if (rounds > 0 && rounds * lasts(this.tune) >= ENOUGH && PROGRAMME[this.scene].length > 1) {
      this.on(this.scene);
      this.fade = 0.5;
      this.tune = this.due();
    }
  }

  /** What it may be asked for before long, soonest first. */
  soon(): TuneId[] {
    const after = (s: Scene) => PROGRAMME[s][((this.turn.get(s) ?? 0) + 1) % PROGRAMME[s].length];
    const fight = PROGRAMME.fight[(this.turn.get("fight") ?? 0) % PROGRAMME.fight.length];
    return [fight, after(this.scene), "huge"];
  }

  private on(s: Scene): void {
    this.turn.set(s, (this.turn.get(s) ?? 0) + 1);
  }
  private due(): TuneId {
    const list = PROGRAMME[this.scene];
    return list[(this.turn.get(this.scene) ?? 0) % list.length];
  }
}
