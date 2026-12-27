// What a wraith is seen to be doing, from what it is doing. The pictures are in
// painted.ts; there is nothing here but which of them.

import type { Foe } from "@/lib/rpg/combat";
import { WRAITH } from "@/lib/rpg/wraith-art.generated";

export interface Act {
  name: "idle" | "drift" | "attack" | "hit" | "death";
  frame: number;
  /** The way it is facing, on the ground. */
  faceX: number;
  faceY: number;
  /** How much light it gives off, 0 to 1. */
  light: number;
}

const { idle: IDLE, drift: DRIFT, attack: ATTACK, hit: HIT, death: DEATH } = WRAITH.acts;
/** Half of it is raising its arms, which it does for as long as it gives warning; and then the throw. */
const RAISE = { frames: ATTACK.frames / 2, seconds: ATTACK.seconds };
const HELD_LIGHT = 0.3;
/** Slower than this, in units a second, it is only shifting about. */
const MOVES_AT = 7;

const runs = (of: { frames: number; seconds: number }, t: number) => Math.floor(t / of.seconds) % of.frames;
const once = (of: { frames: number; seconds: number }, t: number) => Math.min(of.frames - 1, Math.max(0, Math.floor(t / of.seconds)));

/** Seconds it takes to go. */
export const GONE_AFTER = DEATH.frames * DEATH.seconds;

/** `strike` is how long its throw takes, after which it is still following it through. */
export function wraithAct(f: Foe, now: number, strike: number): Act {
  const { faceX, faceY } = f;
  // Stopped where it stood, it is stopped in whatever it was at.
  const t = f.state === "held" ? f.heldAt : now;
  // No two of them keep step.
  const own = t + f.phase;
  const act = (name: Act["name"], frame: number, light = 1): Act => ({ name, frame, faceX, faceY, light });
  if (f.state === "dead") return act("death", once(DEATH, now - f.diedAt), Math.max(0, 1 - (now - f.diedAt) / GONE_AFTER));
  if (f.state === "warn") return act("attack", once(RAISE, f.clock), 1 + 0.25 * Math.min(1, f.clock / f.warning));
  if (f.state === "strike") return act("attack", RAISE.frames + once(RAISE, f.clock));
  if (f.state === "recover" && strike + f.clock < RAISE.frames * RAISE.seconds) return act("attack", RAISE.frames + once(RAISE, strike + f.clock));
  // Held, the fire in it is as good as out, or it would show through the colour of what holds it.
  if (f.state === "held" && f.heldAs) return act("attack", f.heldAs === "strike" ? RAISE.frames : RAISE.frames - 1, HELD_LIGHT);
  if (f.state === "held") return act("idle", runs(IDLE, own), HELD_LIGHT);
  if (t - f.hurtAt < HIT.frames * HIT.seconds) return act("hit", once(HIT, t - f.hurtAt));
  return f.pace > MOVES_AT ? act("drift", runs(DRIFT, own)) : act("idle", runs(IDLE, own));
}
