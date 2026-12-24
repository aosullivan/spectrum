// Off the ground: how high a jump goes, how long it lasts, and how a fall ends.
//
// Rules only, like mage.ts. What there is to come down on, and what is in the
// way, is footing.ts's to say; the game asks it, and tells this.

/** How far up a jump goes. It is more than a stair and less than any wall. */
export const RISE = 25;
const GRAVITY = 460;
/** No faster than this going down: there is a good deal of cloth in that robe, and it catches the air. */
const DRIFTS = 170;
/** Pressed this much before he is down, it still counts. */
export const LEAP_EAGER = 0.14;
/** How fast he is carried sideways to clear ground, if he is not over any. */
export const CARRIED = 80;
/** And how fast he comes away from the side of a thing he has come down against. */
export const EASED = 170;
/** Fallen this far with nothing under him, there is nothing. */
export const BOTTOMLESS = 170;

export interface Leap {
  /** Where his feet are, and how fast they are going up. */
  z: number;
  vz: number;
  /** Where he left the ground, and how high that was. */
  readonly from: { readonly x: number; readonly y: number; readonly z: number };
  age: number;
  /** Where he is being let down, if he has gone over the side of something with no room beside it. */
  to: { readonly x: number; readonly y: number } | null;
  /** The highest he has been since. */
  top: number;
}

export function leapFrom(x: number, y: number, z: number): Leap {
  return { z, vz: Math.sqrt(2 * GRAVITY * RISE), from: { x, y, z }, age: 0, to: null, top: z };
}

/** How high he will be in so long, if he does not come down on anything first. */
export const heightSoon = (l: Leap, dt: number): number => l.z + Math.max(-DRIFTS, l.vz - (GRAVITY * dt) / 2) * dt;

/** One frame up or down. `floor` is what is under him, if anything is. True once he is on it. */
export function rise(l: Leap, dt: number, floor: number | null, lid: number): boolean {
  l.age += dt;
  l.vz = Math.max(-DRIFTS, l.vz - GRAVITY * dt);
  l.z += l.vz * dt;
  l.top = Math.max(l.top, l.z);
  if (l.z > lid) {
    l.z = Math.min(l.z, Math.max(lid, l.from.z));
    l.vz = Math.min(l.vz, 0);
  }
  if (floor === null || l.vz > 0 || l.z > floor) return false;
  l.z = floor;
  return true;
}

/**
 * How far up the picture he is while he is in the air, in world units: the eye
 * goes up with him, but not all of the way, or it would look like the ground
 * going down. In a fall it keeps up.
 */
export function clearOfGround(l: Leap): number {
  return Math.max(0, Math.min(10, (l.z - l.from.z) * 0.42));
}
