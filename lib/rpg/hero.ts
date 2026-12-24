// The mage, from behind: a figure like the rest of the cast, but always the
// same size and never still. The staff is apart from him, because it is swung,
// lifted and pointed, and whoever wants to know where its head is asks here.

import { sixteenBit } from "@/lib/rpg/look";
import { B, BB, BC, BW, BY, C, K, W, Y } from "@/lib/rpg/palette";
import { HUD_TOP, type Screen, type Sprite } from "@/lib/rpg/screen";
import { Clay, type Material } from "@/lib/rpg/sculpt";
import { CLOAK0, HIDE0, TRIM0, UNDER0 } from "@/lib/rpg/sixteen";

/** What he is doing, as far as it shows. */
export interface HeroPose {
  /** Lightning gathered in the staff, 0 to 1. */
  charge: number;
  /** How far round the staff is in a swing, 0 to 1, or null. */
  swing: number | null;
  /** Seconds since he last loosed anything, or null if it was a while ago. */
  loosed: number | null;
  /** How fast he is going over the ground, 0 to 1. */
  pace: number;
  /** On a rope: how many times he has reached for the next of it, or null. */
  climb?: number | null;
  /** How many pixels of him have gone into the ground. */
  sunk?: number;
  /** He is in the air. */
  leaping?: boolean;
  /** How many pixels he is up off the bottom of the picture. */
  aloft?: number;
  /** It is lamplight that he has in the staff now. */
  gilt?: boolean;
}
/** The two inks of the light in the staff, dim and bright. */
export const staffLight = (gilt?: boolean): readonly [number, number] => (gilt ? [Y, BY] : [C, BC]);
export const AT_REST: HeroPose = { charge: 0, swing: null, loosed: null, pace: 0 };

interface Cloth {
  cloak: Material;
  under: Material;
  trim: Material;
  hide: Material;
  skin: Material;
}
const steps = (from: number, n: number) => Array.from({ length: n }, (_, i) => from + i);
const CLOTH: Cloth = {
  cloak: { inks: steps(CLOAK0, 5), whole: true },
  under: { inks: steps(UNDER0, 4), whole: true },
  trim: { inks: steps(TRIM0, 3), whole: true },
  hide: { inks: [K, ...steps(HIDE0, 2)], whole: true },
  skin: { inks: [HIDE0, HIDE0 + 1, TRIM0 + 2], whole: true },
};
/** The Spectrum dresses him out of its fifteen. */
const PLAIN: Cloth = {
  cloak: { inks: [K, B, BB], blend: 0.5 },
  under: { inks: [B, W, BW], blend: 0.4 },
  trim: { inks: [Y, BY], blend: 0.3 },
  hide: { inks: [K, Y], blend: 0.4 },
  skin: { inks: [Y, W], blend: 0.4 },
};

/** The arm that holds the staff, and the hand. */
function arm(c: Clay, m: Cloth, raised: number): void {
  // Swinging, both of them are out in front of him.
  if (raised < 0) return;
  const hx = HAND.x + raised * 1;
  const hy = HAND.y - raised * 12;
  c.limb(13, 37, 21, 49 - raised * 7, 6.4, 6, m.cloak, { lift: 0.06 });
  c.limb(21, 49 - raised * 7, hx - 2, hy + 1, 5.6, 6.8, m.cloak, { lift: 0.1, fused: true });
  c.limb(hx - 4.5, hy - 3.5, hx - 2.5, hy + 5.5, 1.7, 1.7, m.trim);
  c.ball(hx, hy, 3.6, 3.4, m.skin);
}

/** A cloak to the ground, hanging in folds, its hem edged. */
function cloak(c: Clay, m: Cloth, s: number, b: number): void {
  const l = (x: number) => -x - b;
  const r = (x: number) => x + b;
  c.limb(-6 + s * 0.3, 90, -7 + s * 0.3, 97, 4.2, 4.6, m.hide);
  c.limb(6 + s * 0.3, 90, 7 + s * 0.3, 97, 4.2, 4.6, m.hide);
  c.drape(
    [
      [28, -9, 9], [34, -15, 15], [50, l(16) + s * 0.1, r(16) + s * 0.1], [70, l(19) + s * 0.45, r(19) + s * 0.45],
      [86, l(23.5) + s * 0.9, r(23) + s * 0.9], [94, l(26) + s, r(25) + s],
    ],
    m.cloak, { folds: 3.6, foldDepth: 0.34, phase: 0.5 + s * 0.12, fused: true },
  );
  c.drape([[90.5, l(24.9) + s * 0.95, r(24) + s * 0.95], [95, l(26.4) + s, r(25.4) + s]], m.trim, { folds: 3.6, foldDepth: 0.3, phase: 0.5 + s * 0.12, fused: true });
}

/**
 * From behind. `s` is how far the cloak has swung to one side, `b` how far it is
 * blown out, `raised` how far up the arm is; less than none, it is out of sight.
 */
function back(c: Clay, m: Cloth, s: number, b: number, raised: number): void {
  cloak(c, m, s, b);
  // A satchel on his hip, and its strap over the other shoulder.
  c.ball(-17 + s * 0.3, 63, 7, 8.4, m.hide, { lift: 0.1 });
  c.limb(-22 + s * 0.3, 59, -12 + s * 0.3, 58.5, 2, 2, m.hide, { lift: 0.25 });
  arm(c, m, raised);
  // The cape across his shoulders.
  c.drape([[27, -8, 8], [33, -17, 16], [45, -20.5, 19], [50, -15 + s * 0.1, 15 + s * 0.1]], m.cloak, { folds: 2.4, foldDepth: 0.2, phase: 1, lift: 0.13 });
  c.limb(-20, 45.6, 0, 51, 1.3, 1.3, m.trim, { fused: true });
  c.limb(0, 51, 19, 45.6, 1.3, 1.3, m.trim, { fused: true });
  // White hair, down to his shoulders.
  c.drape([[20, -9, 9], [30, -10.5, 10.5], [39, -7 + s * 0.1, 7 + s * 0.1], [45, -2.4 + s * 0.15, 2.4 + s * 0.15]], m.under, { folds: 3.2, foldDepth: 0.36, phase: 0.8 });
  // And the hat: a brim that has been rained on, and a point that has given up.
  c.ball(0, 21.5, 23.5, 5.6, m.cloak, { tilt: -0.06, lift: 0.04 });
  c.limb(0, 19, 1.5, 9, 10.4, 6.6, m.cloak, { lift: 0.08 });
  c.limb(1.5, 9.5, -3.5, 3.2, 6.2, 3.4, m.cloak, { lift: 0.08, fused: true });
  c.limb(-3.5, 3.4, -13 + s * 0.2, 5.6, 3.3, 1, m.cloak, { lift: 0.02, fused: true });
  c.limb(-9.8, 17.8, 9.8, 17.2, 1.7, 1.7, m.trim);
}

/** Both hands on a rope in front of him, one over the other. `q` goes round once for each pair of reaches. */
function hauling(c: Clay, m: Cloth, q: number): void {
  const swap = Math.sin(q * Math.PI * 2);
  for (const side of [-1, 1]) {
    const up = 9 - side * swap * 7;
    c.limb(side * 13, 38, side * 25, 30 + up * 0.35, 6.2, 5.8, m.cloak, { lift: 0.06 });
    c.limb(side * 25, 30 + up * 0.35, side * 7, up + 1, 5.4, 4.8, m.cloak, { lift: 0.1, fused: true });
    c.limb(side * 9, up + 4, side * 5.4, up - 0.5, 1.7, 1.7, m.trim);
    c.ball(side * 3.4, up - 2, 3.8, 3.6, m.skin);
  }
  back(c, m, swap * 3, 0, -1);
}

/** The same man from the front, for the panel. */
function front(c: Clay, m: Cloth): void {
  c.drape([[62, -22, 22], [76, -42, 42], [100, -52, 52]], m.cloak, { folds: 3, foldDepth: 0.2 });
  c.limb(-34, 76, 0, 92, 2, 2, m.trim, { fused: true }).limb(0, 92, 34, 76, 2, 2, m.trim, { fused: true });
  c.drape([[34, -20, 20], [60, -24, 24], [74, -18, 18]], m.under, { folds: 2.6, foldDepth: 0.3 });
  c.ball(0, 48, 16.5, 17, { inks: [K, HIDE0] , whole: true }, { fused: true });
  c.drape([[54, -15, 15], [66, -17, 17], [84, -9, 9], [97, -2, 2]], m.under, { folds: 3.4, foldDepth: 0.34, phase: 0.6 });
  c.limb(-11, 55.5, 0, 53.5, 3.2, 2.6, m.under, { lift: 0.25 }).limb(11, 55.5, 0, 53.5, 3.2, 2.6, m.under, { lift: 0.25 });
  c.ball(0, 36, 47, 9.6, m.cloak, { tilt: -0.05 });
  c.limb(0, 31, 3, 14, 19, 12, m.cloak, { lift: 0.08 });
  c.limb(3, 14, -7, 4, 11, 5, m.cloak, { lift: 0.08, fused: true });
  c.limb(-19, 29.4, 19, 28.4, 3, 3, m.trim);
}

/** Where in that his eyes are: the row, and how far each is from the middle. */
export const EYES = { row: 16, apart: 3 };

// ------------------------------------------------------------------ drawing

/** He is this many pixels from the point of his hat to his boots, and this wide with an arm out. */
const TALL = 72;
const ASPECT = 0.86;
/** His hand, in the figure's hundredths, with nothing going on. */
const HAND = { x: 25.5, y: 48 };
const UNIT = TALL / 100;

const cloth = (): Cloth => (sixteenBit() ? CLOTH : PLAIN);
const made = new Map<string, Sprite>();
function figure(sway: number, blown: number, raised: number): Sprite {
  const key = `${sixteenBit()}|${sway}|${blown}|${raised}`;
  const hit = made.get(key);
  if (hit) return hit;
  const c = new Clay({ h: TALL, aspect: ASPECT, side: "left", rim: undefined, outline: true });
  back(c, cloth(), sway, blown, raised / 3);
  const out = c.finish();
  if (made.size > 400) made.clear();
  made.set(key, out);
  return out;
}

const REACHES = 8;
function onRope(q: number): Sprite {
  const step = Math.floor((q - Math.floor(q)) * REACHES);
  const key = `rope|${sixteenBit()}|${step}`;
  const hit = made.get(key);
  if (hit) return hit;
  const c = new Clay({ h: TALL, aspect: ASPECT, side: "left", rim: undefined, outline: true });
  hauling(c, cloth(), step / REACHES);
  const out = c.finish();
  made.set(key, out);
  return out;
}

/** His face, for the panel, `h` pixels high. */
export function portrait(h: number, aspect: number): Sprite {
  const key = `face|${sixteenBit()}|${h}`;
  const hit = made.get(key);
  if (hit) return hit;
  const c = new Clay({ h, aspect, side: "left", outline: true });
  front(c, cloth());
  const out = c.finish();
  made.set(key, out);
  return out;
}

/** The outline he throws on the ground. */
export const heroShade = (): Sprite => figure(0, 0, 0);
export const HERO_TALL = TALL;

interface Held {
  /** The hand, the head of the staff and its foot, on the screen. */
  hand: [number, number];
  tip: [number, number];
  foot: [number, number];
}

const ease = (v: number) => v * v * (3 - 2 * v);
const breathe = (t: number) => Math.round(Math.sin(t * 2.1) * 1.4);
const lifted = (p: HeroPose) => Math.max(Math.min(1, p.charge * 2.2), p.loosed !== null ? 1 - p.loosed / 0.3 : 0);

/** Where the staff is, for a mage standing in column `mid`. */
function held(mid: number, t: number, p: HeroPose): Held {
  const up = lifted(p);
  const base = HUD_TOP - 1 - TALL + breathe(t) + (p.sunk ?? 0) - (p.aloft ?? 0);
  const hx = mid + (HAND.x + up) * UNIT;
  const hy = base + (HAND.y - up * 12) * UNIT;
  if (p.swing !== null) {
    // Level, from out on his right, round in front and away to his left. What
    // is in front of him is further off, so the staff shortens as it goes by.
    const a = -0.35 + ease(p.swing) * 3.5;
    const reach = 43;
    const x = mid + 11 * Math.cos(a) + 3;
    const y = base + 40 * UNIT - Math.sin(a) * 5;
    return {
      hand: [x, y],
      tip: [x + Math.cos(a) * reach, y - Math.sin(a) * reach * 0.42 + 4],
      foot: [x - Math.cos(a) * 15, y + Math.sin(a) * 7 + 2],
    };
  }
  // Thrown forward as he looses, which from behind is over and in.
  const kick = p.loosed !== null ? Math.max(0, 1 - p.loosed / 0.22) : 0;
  const lean = 0.05 + kick * 0.34 - p.charge * 0.05;
  const long = 41 - kick * 7;
  return {
    hand: [hx, hy],
    tip: [hx - Math.sin(lean) * long, hy - Math.cos(lean) * long + 6],
    foot: [hx + Math.sin(lean) * 34, Math.min(HUD_TOP - 2, hy + Math.cos(lean) * (36 - up * 6))],
  };
}

/** The point the lightning leaves from. */
export function staffTip(mid: number, t: number, p: HeroPose): { x: number; y: number } {
  const [x, y] = held(mid, t, p).tip;
  return { x: Math.round(x), y: Math.round(y) };
}

function rod(s: Screen, [x0, y0]: readonly [number, number], [x1, y1]: readonly [number, number], lay: ReadonlyArray<readonly [number, number, number]>): void {
  const n = Math.max(1, Math.ceil(Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0))));
  for (const [ox, oy, ink] of lay) {
    for (let i = 0; i <= n; i++) {
      const y = Math.round(y0 + ((y1 - y0) * i) / n) + oy;
      if (y >= 0 && y < HUD_TOP) s.px(Math.round(x0 + ((x1 - x0) * i) / n) + ox, y, ink);
    }
  }
}

function staff(s: Screen, h: Held, gilt?: boolean): void {
  const [dim, bright] = staffLight(gilt);
  const smooth = sixteenBit();
  const [dark, pale, light] = smooth ? [HIDE0, HIDE0 + 1, TRIM0 + 2] : [K, Y, BY];
  const dx = h.tip[0] - h.foot[0];
  const dy = h.tip[1] - h.foot[1];
  const len = Math.hypot(dx, dy) || 1;
  const [ux, uy] = [dx / len, dy / len];
  const flat = Math.abs(dx) > Math.abs(dy);
  const neck: [number, number] = [h.tip[0] - ux * 5, h.tip[1] - uy * 5];
  rod(s, h.foot, neck, flat
    ? [[0, -2, K], [0, 2, K], [0, 1, dark], [0, 0, pale], [0, -1, light]]
    : [[-2, 0, K], [2, 0, K], [1, 0, dark], [0, 0, pale], [-1, 0, light]]);
  // A claw of root, open at the top, with the stone in it.
  for (const side of [-1, 1]) {
    const out: [number, number] = [neck[0] - uy * 4.6 * side, neck[1] + ux * 4.6 * side];
    const end: [number, number] = [h.tip[0] + ux * 3 - uy * 3.6 * side, h.tip[1] + uy * 3 + ux * 3.6 * side];
    rod(s, neck, out, [[-1, 0, K], [1, 0, K], [0, 1, K], [0, 0, pale]]);
    rod(s, out, end, [[-1, 0, K], [1, 0, K], [0, -1, K], [0, 0, side < 0 ? light : pale]]);
  }
  const [tx, ty] = [Math.round(h.tip[0]), Math.round(h.tip[1])];
  for (let y = -4; y <= 4; y++) {
    for (let x = -3; x <= 3; x++) {
      const d = Math.abs(x) * 1.25 + Math.abs(y);
      if (d > 4.4 || ty + y < 0 || ty + y >= HUD_TOP) continue;
      s.px(tx + x, ty + y, d > 3.4 ? dim : x < 0 && y < 1 && d < 2.6 ? BW : bright);
    }
  }
}

/** The light the head of the staff leaves behind it as it is swung. */
function streak(s: Screen, mid: number, t: number, p: HeroPose): void {
  const [dim, bright] = staffLight(p.gilt);
  const at = p.swing ?? 0;
  const N = 110;
  for (let i = 0; i < N; i++) {
    const back = i / N;
    const then = at - back * 0.42;
    if (then <= 0.04) break;
    const h = held(mid, t, { ...p, swing: then });
    const wide = 12 * (1 - back) ** 0.8 * Math.min(1, at * 5) * (at > 0.85 ? (1 - at) / 0.15 : 1);
    const ax = h.tip[0] - h.hand[0];
    const ay = h.tip[1] - h.hand[1];
    const len = Math.hypot(ax, ay) || 1;
    for (let k = 0; k <= wide; k++) {
      const q = 1 - k / 44;
      const x = Math.round(h.hand[0] + ax * q + (ax / len) * 2);
      const y = Math.round(h.hand[1] + ay * q + (ay / len) * 2);
      if (y < 0 || y >= HUD_TOP) continue;
      s.px(x, y, k < wide * 0.3 && back < 0.6 ? BW : k < wide * 0.65 ? bright : dim);
    }
  }
}

/** All of him, standing in column `mid`. */
export function drawMage(s: Screen, mid: number, t: number, p: HeroPose): void {
  if (p.climb !== undefined && p.climb !== null) {
    const art = onRope(p.climb);
    const y = HUD_TOP - 9 - art.h + Math.round(Math.abs(Math.sin(p.climb * Math.PI * 2)) * 3);
    s.blit(art, mid - (art.w >> 1), y, 1);
    // The staff goes across his back.
    staff(s, { hand: [mid, y + 40], tip: [mid + 23, y + 17], foot: [mid - 19, y + 66] }, p.gilt);
    return;
  }
  const h = held(mid, t, p);
  // The cloak swings with his pace, and stands out when he gathers a charge.
  const wide = 1.4 + p.pace * 2.6 + p.charge * 2.2;
  const sway = p.swing !== null ? Math.round(5 - ease(p.swing) * 10) : Math.round(Math.sin(t * (2.4 + p.pace * 4 + p.charge * 9)) * wide);
  const art = figure(sway, Math.round(p.pace * 2 + p.charge * 4), p.swing !== null ? -3 : Math.round(lifted(p) * 3));
  const x = mid - (art.w >> 1);
  const y = HUD_TOP - 1 - art.h + breathe(t) + (p.sunk ?? 0) - (p.aloft ?? 0);
  // In a swing the staff goes by in front of him, which is behind him from here.
  const beyond = p.swing !== null && p.swing > 0.12 && p.swing < 0.9;
  if (p.swing !== null) streak(s, mid, t, p);
  if (beyond) staff(s, h);
  s.blit(art, x, y, 1);
  if (beyond) return;
  staff(s, h, p.gilt);
  // The fingers close over it.
  const [hx, hy] = [Math.round(h.hand[0]), Math.round(h.hand[1])];
  const [skin, shade] = sixteenBit() ? [TRIM0 + 2, HIDE0 + 1] : [W, Y];
  s.rect(hx - 2, hy - 2, 4, 5, K);
  s.rect(hx - 2, hy - 1, 4, 3, skin);
  s.rect(hx + 1, hy - 1, 1, 3, shade);
}
