// Things light goes through.
//
// A figure on this machine is opaque, and what is not all there is a stipple:
// every other pixel. A SNES could lay one picture over another and add them,
// and did it for exactly this, so under the sixteen-bit look a ghost is kept
// out of the frame. What is behind it is painted as if it were not there, and
// it is laid over that at the very end, when inks have become colours, by as
// much as there is of it at each place.
//
// Where it lies the frame's ink carries a mark. Whatever is painted over it
// afterwards rubs the mark out with it, so what stands in front of a ghost
// hides it without being told to.

import { bayer } from "@/lib/rpg/dither";
import { sixteenBit } from "@/lib/rpg/look";
import { T } from "@/lib/rpg/palette";
import type { Screen, Sprite } from "@/lib/rpg/screen";
import { PANE0, PANE_N, mapInk, type InkMap } from "@/lib/rpg/sixteen";
import { SCREEN_H, SCREEN_W } from "@/lib/rpg/size";

export type Rgb = readonly [number, number, number];

/** What sort of ghost. Lengths are in hundredths of its height. */
export interface Ghost {
  /** How much of it is there where it is thickest, 0 to 1. */
  body: number;
  /** How far down it begins to go, and where it has gone: 0 the crown, 1 the foot. */
  goes: readonly [number, number];
  /** It ripples: how many waves from crown to foot, how fast, how wide. */
  waves: number;
  rate: number;
  sway: number;
  /** How many of where it has just been are still to be seen. */
  echoes: number;
  /** Its colours from dark to light, at the crown and at the foot. */
  crown: readonly Rgb[];
  foot: readonly Rgb[];
  /** The light it gives off, and how strong. */
  glow: Rgb;
  aura: number;
}

/** On an ink in the frame: there is a ghost over this. Above every ink there is. */
const MARK = 0x8000;
/** What of a ghost is laid on as light and hides nothing. */
const ADDED = 0.12;
/** How far its light carries. */
const REACH = 0.13;

/** Where on a ramp, 0 to 1. */
function along(ramp: readonly Rgb[], l: number, c: 0 | 1 | 2): number {
  const at = l * (ramp.length - 1);
  const i = Math.min(ramp.length - 2, at | 0);
  return ramp[i][c] + (ramp[i + 1][c] - ramp[i][c]) * (at - i);
}

/** The ghosts in one frame: one sort of them at a time. */
export class Mist {
  /** How much of a ghost is over each pixel, and how much of its light. */
  private readonly there = new Float32Array(SCREEN_W * SCREEN_H);
  private readonly aura = new Float32Array(SCREEN_W * SCREEN_H);
  private readonly ink = new Uint16Array(SCREEN_W * SCREEN_H);
  /** How far down it, for its colour; under 0, the ink's own colour is wanted. */
  private readonly down = new Float32Array(SCREEN_W * SCREEN_H);
  private sort: Ghost | null = null;
  private settled = false;

  start(sort: Ghost): void {
    this.sort = sort;
    this.settled = false;
    this.there.fill(0);
    this.aura.fill(0);
  }

  shine(fb: Uint16Array, i: number, much: number): void {
    this.aura[i] = Math.max(this.aura[i], much);
    fb[i] |= MARK;
  }

  put(fb: Uint16Array, i: number, much: number, ink: number, down: number): void {
    this.there[i] = much;
    this.ink[i] = ink;
    this.down[i] = down;
    fb[i] |= MARK;
  }

  /**
   * The frame is done: take the marks off it, and off what lies beneath its
   * windows, and forget what was painted over.
   */
  settle(fb: Uint16Array, under: Uint16Array | null): void {
    if (this.settled) return;
    this.settled = true;
    for (let i = 0; i < fb.length; i++) {
      if (fb[i] & MARK) {
        fb[i] ^= MARK;
        continue;
      }
      // Behind glass it is still to be seen, but not through the writing on it.
      const behind = under !== null && (under[i] & MARK) !== 0;
      if (behind) under[i] ^= MARK;
      if (!behind || fb[i] < PANE0 || fb[i] >= PANE0 + PANE_N) this.there[i] = this.aura[i] = 0;
    }
  }

  /** Whether there is any of one at `i`. */
  over(i: number): boolean {
    return this.there[i] > 0 || this.aura[i] > 0;
  }

  /** Lay what is at `i` over the colour in `to`. */
  lay(i: number, rgb: Float32Array, to: Float32Array): void {
    const g = this.sort;
    if (!g) return;
    const a = this.there[i];
    const k = this.ink[i] * 3;
    const light = Math.min(1, (rgb[k] * 0.3 + rgb[k + 1] * 0.59 + rgb[k + 2] * 0.11) / 215);
    const own = this.down[i] < 0;
    const v = Math.max(0, Math.min(1, (this.down[i] - 0.2) / 0.7));
    for (const c of [0, 1, 2] as const) {
      // Least where it is bright already, or against pale stone it is lost in its own light.
      const behind = to[c] + g.glow[c] * this.aura[i] * Math.max(0, 1 - to[c] / 235);
      const top = along(g.crown, light, c);
      const body = own ? rgb[k + c] : top + (along(g.foot, light, c) - top) * v;
      to[c] = Math.min(255, behind * (1 - a * (own ? 1 : 1 - ADDED)) + body * a);
    }
  }
}

const halos = new WeakMap<Sprite, { pad: number; w: number; data: Float32Array }>();

/** The light round a figure: its own shape, blurred, and less of it lower down. */
function haloOf(spr: Sprite) {
  const had = halos.get(spr);
  if (had) return had;
  const pad = Math.max(2, Math.round(spr.h * REACH));
  const w = spr.w + pad * 2;
  const h = spr.h + pad * 2;
  let from = new Float32Array(w * h);
  let to = new Float32Array(w * h);
  for (let y = 0; y < spr.h; y++) {
    for (let x = 0; x < spr.w; x++) {
      if (spr.data[y * spr.w + x] !== T) from[(y + pad) * w + x + pad] = 1 - (0.6 * y) / spr.h;
    }
  }
  // Twice each way, with a running total, so that it costs the same however wide.
  const k = Math.max(1, pad >> 1);
  const run = (lines: number, long: number, line: number, step: number) => {
    for (let n = 0; n < lines; n++) {
      let sum = 0;
      for (let i = -k; i < long; i++) {
        if (i + k < long) sum += from[n * line + (i + k) * step];
        if (i - k > 0) sum -= from[n * line + (i - k - 1) * step];
        if (i >= 0) to[n * line + i * step] = sum / (k * 2 + 1);
      }
    }
    [from, to] = [to, from];
  };
  for (let pass = 0; pass < 2; pass++) {
    run(h, w, w, 1);
    run(w, h, 1, w);
  }
  const made = { pad, w, data: from };
  halos.set(spr, made);
  return made;
}

/**
 * A ghost with its foot at (bx, by), `tall` pixels high: figures are made to
 * measure only up to a size, and past that this is to be enlarged. `there` is how much of it there is, 0 to 1:
 * what shines in it is to be seen however little of the rest is. `flash` is as
 * for anything else that is hit, and for that moment it is a solid thing.
 */
export function drawGhost(
  s: Screen,
  spr: Sprite,
  bx: number,
  by: number,
  tall: number,
  g: Ghost,
  there: number,
  t: number,
  depth: Float32Array | null,
  z: number,
  flash: InkMap | null,
): void {
  const h = Math.max(1, Math.round(tall));
  const scale = h / spr.h;
  const w = Math.max(1, Math.round(spr.w * scale));
  const x0 = Math.round(bx - w / 2);
  const y0 = Math.round(by - h);
  const mist = sixteenBit() ? s.haunt(g) : null;
  /** The pixel, if there is nothing nearer in it. */
  const at = (px: number, py: number): number => {
    if (px < 0 || px >= SCREEN_W || py < 0 || py >= SCREEN_H || (depth && depth[px] < z)) return -1;
    const i = py * SCREEN_W + px;
    return s.groundZ && s.groundZ[i] < z - s.groundSlack ? -1 : i;
  };
  const ripple = (y: number) => {
    const v = Math.max(0, Math.min(1, y / h));
    return Math.round(Math.sin(v * g.waves * Math.PI * 2 - t * g.rate) * ((g.sway * h) / 100) * Math.max(0, v - 0.18) * 1.2);
  };

  if (mist) {
    const { pad, w: wide, data } = haloOf(spr);
    const strong = g.aura * (0.35 + 0.65 * there);
    const out = Math.floor(pad * scale);
    for (let y = Math.max(-out, -y0); y < Math.min(h + out, SCREEN_H - y0); y++) {
      const shift = x0 + ripple(y);
      const row = (Math.floor((y + 0.5) / scale) + pad) * wide + pad;
      for (let x = Math.max(-out, -shift); x < Math.min(w + out, SCREEN_W - shift); x++) {
        const much = data[row + Math.floor((x + 0.5) / scale)];
        if (much < 0.01) continue;
        const i = at(shift + x, y0 + y);
        if (i >= 0) mist.shine(s.fb, i, much * strong);
      }
    }
  }

  // Not a level edge to where it goes, but tongues that come and go.
  const tongue = Float32Array.from({ length: w }, (_, x) =>
    0.05 * (Math.sin((x / w) * 19 + t * 1.3) + Math.sin((x / w) * 7 - t * 0.9)));
  const [goes, gone] = g.goes;
  for (let echo = mist ? g.echoes : 0; echo >= 0; echo--) {
    const off = echo * h * 0.055 * Math.sin(t * 1.7 + echo * 1.1);
    const up = Math.round(echo * h * 0.012);
    const share = echo ? 0.2 / echo : 1;
    const lit = echo ? null : flash;
    for (let y = Math.max(0, up - y0); y < Math.min(h, SCREEN_H - y0 + up); y++) {
      const v = (y + 0.5) / h;
      const shift = Math.round(x0 + ripple(y) + off);
      const row = Math.min(spr.h - 1, Math.floor((y + 0.5) / scale)) * spr.w;
      for (let x = Math.max(0, -shift); x < Math.min(w, SCREEN_W - shift); x++) {
        const from = row + Math.min(spr.w - 1, Math.floor((x + 0.5) / scale));
        const c = spr.data[from];
        if (c === T) continue;
        const i = at(shift + x, y0 + y - up);
        if (i < 0) continue;
        const k = Math.max(0, Math.min(1, (v + tongue[x] - goes) / (gone - goes)));
        const left = 1 - k * k * (3 - 2 * k);
        const bright = !echo && spr.bright?.[from] === 1;
        const much = bright ? 0.35 + 0.65 * there : lit ? 0.8 * left : g.body * there * left * share;
        const ink = lit ? mapInk(lit, c) : c;
        if (!mist) {
          if (much > bayer(shift + x, y0 + y)) s.fb[i] = ink;
        } else if (bright && there > 0.9) {
          // As solid as any lamp, and lights what is round it as they do.
          s.fb[i] = ink;
        } else if (much > 0.03) {
          mist.put(s.fb, i, much, ink, bright || lit ? -1 : v);
        }
      }
    }
  }
}
