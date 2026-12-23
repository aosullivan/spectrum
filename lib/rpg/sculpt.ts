// Modelling clay: figures built from rounded parts instead of typed bitmaps.
//
// A typed bitmap has one size and one light. Everything out on the moor is
// seen at any height from eight pixels to a hundred and fifty, under a sun
// that is on its left or its right depending on where you stand, so a bitmap
// is always being stretched and is always lit from the wrong side. A figure
// here is a short list of limbs, drapes and plates in a space a hundred units
// tall. It is rasterised at exactly the height the screen wants, with the lit
// side facing the light, in the same fifteen inks as any other sprite.
//
// The rules that keep it looking drawn rather than rendered: every material
// is two to four inks, the step between them is a short dither, parts are
// parted by a black line, and one row of pixels along the lit edge is the
// light itself.

import { bayer } from "@/lib/rpg/dither";
import { sixteenBit } from "@/lib/rpg/look";
import { K, T } from "@/lib/rpg/palette";
import { between } from "@/lib/rpg/sixteen";
import type { Ghost } from "@/lib/rpg/mist";
import type { Sprite } from "@/lib/rpg/screen";

/** Inks from shadow to light, and how gradually one gives way to the next. */
export interface Material {
  inks: readonly number[];
  /** 0 is a hard edge between tones, 1 an even blend. */
  blend?: number;
  /** It has a tone for every step already, and is not to be given more between. */
  whole?: boolean;
  /** Lit from inside: takes no rim and no shading by side. */
  glows?: boolean;
}

export interface ClayOptions {
  /** Pixel height of the finished sprite. */
  h: number;
  /** Width as a share of the height. */
  aspect: number;
  /** Which side the light is on. */
  side: "left" | "right";
  /** The ink of the lit edge; omitted, there is none. */
  rim?: number;
  /** A black line round the outside. Off for scenery, which is dark already. */
  outline?: boolean;
}

export interface PartOptions {
  /** Added to the light: negative puts the part in shadow. */
  lift?: number;
  /** Long grooves running with a limb, or folds hanging in a drape. */
  folds?: number;
  foldDepth?: number;
  phase?: number;
  /** Leave out the black line where this part crosses what is behind it. */
  fused?: boolean;
  /** Break the outline up, as leaves or fur do. In units. */
  ragged?: number;
}

const wobble = (x: number, y: number) => {
  const v = Math.sin(x * 12.9898 + y * 78.233) * 43758.5453;
  return v - Math.floor(v);
};

/** Smooth noise, about -1..1, on a lattice of `cell` units. */
function ruffle(x: number, y: number, cell: number): number {
  const gx = Math.floor(x / cell);
  const gy = Math.floor(y / cell);
  const fx = x / cell - gx;
  const fy = y / cell - gy;
  const sx = fx * fx * (3 - 2 * fx);
  const sy = fy * fy * (3 - 2 * fy);
  const top = wobble(gx, gy) * (1 - sx) + wobble(gx + 1, gy) * sx;
  const low = wobble(gx, gy + 1) * (1 - sx) + wobble(gx + 1, gy + 1) * sx;
  return (top * (1 - sy) + low * sy) * 2 - 1;
}

export class Clay {
  readonly w: number;
  readonly h: number;
  readonly s: number;
  readonly half: number;
  private readonly data: Uint16Array;
  private readonly glow: Uint8Array;
  private readonly sun: number;
  private readonly o: ClayOptions;
  private readonly smooth = sixteenBit();

  constructor(o: ClayOptions) {
    this.o = o;
    this.h = Math.max(2, Math.round(o.h));
    this.w = Math.max(2, Math.round(this.h * o.aspect));
    this.s = this.h / 100;
    this.half = this.w / this.s / 2;
    this.data = new Uint16Array(this.w * this.h).fill(T);
    this.glow = new Uint8Array(this.w * this.h);
    this.sun = o.side === "left" ? -1 : 1;
  }

  private tone(m: Material, light: number, px: number, py: number): number {
    const n = m.inks.length - 1;
    const l = Math.max(0, Math.min(0.9999, light)) * n;
    const step = Math.floor(l);
    if (m.whole) return m.inks[Math.round(l)];
    if (this.smooth) return between(m.inks[step], m.inks[Math.min(n, step + 1)], l - step);
    const blend = m.blend ?? 0.4;
    const f = blend <= 0 ? (l - step < 0.5 ? 0 : 1) : (l - step - 0.5) / blend + 0.5;
    return bayer(px, py) < f ? m.inks[step + 1] : m.inks[step];
  }

  /** Paint one pixel of a surface facing (nx, ny). */
  private put(px: number, py: number, m: Material, nx: number, ny: number, lift: number): void {
    const nz = Math.sqrt(Math.max(0, 1 - nx * nx - ny * ny));
    const light = m.glows
      ? nz + lift
      : 0.3 + (nx * this.sun * 0.72 - ny * 0.48 + nz * 0.32) * 0.72 + lift;
    const at = py * this.w + px;
    this.data[at] = this.tone(m, light, px, py);
    this.glow[at] = m.glows ? 1 : 0;
  }

  private each(
    x0: number,
    y0: number,
    x1: number,
    y1: number,
    visit: (ux: number, uy: number, px: number, py: number) => void,
  ): void {
    const { s, half, w, h } = this;
    const ax = Math.max(0, Math.floor((x0 + half) * s) - 1);
    const bx = Math.min(w - 1, Math.ceil((x1 + half) * s) + 1);
    const ay = Math.max(0, Math.floor(y0 * s) - 1);
    const by = Math.min(h - 1, Math.ceil(y1 * s) + 1);
    for (let py = ay; py <= by; py++) {
      for (let px = ax; px <= bx; px++) visit((px + 0.5) / s - half, (py + 0.5) / s, px, py);
    }
  }

  private part(px: number, py: number, over: number, fused?: boolean): void {
    // The black line round a part, but only where it lies over another: the
    // outside of the figure gets its own outline at the end.
    if (fused || this.h < 26 || over > 1 / this.s) return;
    const at = py * this.w + px;
    if (this.data[at] !== T) this.data[at] = K;
  }

  /** A tapering limb from a to b. */
  limb(
    ax: number, ay: number, bx: number, by: number,
    ra: number, rb: number, m: Material, o: PartOptions = {},
  ): this {
    const thin = 0.55 / this.s;
    const r0 = Math.max(thin, ra);
    const r1 = Math.max(thin, rb);
    const dx = bx - ax;
    const dy = by - ay;
    const len2 = dx * dx + dy * dy || 1e-6;
    const len = Math.sqrt(len2);
    const pad = Math.max(r0, r1) + (o.ragged ?? 0);
    this.each(
      Math.min(ax, bx) - pad, Math.min(ay, by) - pad,
      Math.max(ax, bx) + pad, Math.max(ay, by) + pad,
      (x, y, px, py) => {
        const t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / len2));
        const ox = x - ax - dx * t;
        const oy = y - ay - dy * t;
        let r = r0 + (r1 - r0) * t;
        if (o.ragged) r += ruffle(x, y, o.ragged * 2.2) * o.ragged;
        const d = Math.hypot(ox, oy);
        if (d > r) {
          this.part(px, py, d - r, o.fused);
          return;
        }
        let lift = o.lift ?? 0;
        if (o.folds) {
          const across = (ox * -dy + oy * dx) / len / r;
          lift += Math.sin(across * o.folds * Math.PI + Math.sin(t * len * 0.12 + (o.phase ?? 0)) * 1.4) *
            (o.foldDepth ?? 0.2);
        }
        this.put(px, py, m, (ox / r) * 0.96, (oy / r) * 0.96, lift);
      },
    );
    return this;
  }

  /** An egg. `tilt` in radians. */
  ball(cx: number, cy: number, rx: number, ry: number, m: Material, o: PartOptions & { tilt?: number } = {}): this {
    const c = Math.cos(o.tilt ?? 0);
    const n = Math.sin(o.tilt ?? 0);
    const thin = 0.55 / this.s;
    const ax = Math.max(thin, rx);
    const ay = Math.max(thin, ry);
    const pad = Math.max(ax, ay) + (o.ragged ?? 0);
    this.each(cx - pad, cy - pad, cx + pad, cy + pad, (x, y, px, py) => {
      const dx = x - cx;
      const dy = y - cy;
      const u = (dx * c + dy * n) / ax;
      const v = (-dx * n + dy * c) / ay;
      let d = Math.hypot(u, v);
      if (o.ragged) d -= (ruffle(x, y, o.ragged * 2.2) * o.ragged) / Math.min(ax, ay);
      if (d > 1) {
        this.part(px, py, (d - 1) * Math.min(ax, ay), o.fused);
        return;
      }
      let lift = o.lift ?? 0;
      if (o.folds) lift += Math.sin(u * o.folds * Math.PI + (o.phase ?? 0)) * (o.foldDepth ?? 0.2);
      if (o.ragged) lift += ruffle(x + 31, y, o.ragged * 1.5) * 0.3;
      const k = d > 1e-3 ? Math.min(0.96, d) / d : 0;
      this.put(px, py, m, (u * c - v * n) * k, (u * n + v * c) * k, lift);
    });
    return this;
  }

  /** Cloth hung from top to bottom: rows of [y, left, right]. */
  drape(rows: ReadonlyArray<readonly [number, number, number]>, m: Material, o: PartOptions = {}): this {
    const last = rows.length - 1;
    const x0 = Math.min(...rows.map((r) => r[1]));
    const x1 = Math.max(...rows.map((r) => r[2]));
    this.each(x0, rows[0][0], x1, rows[last][0], (x, y, px, py) => {
      if (y < rows[0][0] || y > rows[last][0]) return;
      let i = 0;
      while (i < last - 1 && y > rows[i + 1][0]) i++;
      const t = (y - rows[i][0]) / (rows[i + 1][0] - rows[i][0] || 1);
      let l = rows[i][1] + (rows[i + 1][1] - rows[i][1]) * t;
      let r = rows[i][2] + (rows[i + 1][2] - rows[i][2]) * t;
      if (o.ragged) {
        l += ruffle(1, y, 5) * o.ragged;
        r += ruffle(9, y, 5) * o.ragged;
        if (y > rows[last][0] - o.ragged * 3 && ruffle(x, (o.phase ?? 0) * 3, 4) > 0.1) {
          if (y > rows[last][0] - o.ragged * 3 * wobble(Math.floor(x / 4), 3)) return;
        }
      }
      if (x < l || x > r) {
        this.part(px, py, x < l ? l - x : x - r, o.fused);
        return;
      }
      const u = ((x - l) / (r - l || 1)) * 2 - 1;
      const down = (y - rows[0][0]) / (rows[last][0] - rows[0][0] || 1);
      let lift = o.lift ?? 0;
      if (o.folds) {
        lift += Math.sin(u * o.folds * Math.PI + (o.phase ?? 0) + down * 1.3) *
          (o.foldDepth ?? 0.22) * Math.min(1, 0.25 + down);
      }
      this.put(px, py, m, u * 0.92, -0.12, lift);
    });
    return this;
  }

  /** A flat plate: a wing, a blade, a hat brim. `light` is its one tone. */
  plate(pts: ReadonlyArray<readonly [number, number]>, m: Material, light: number, o: PartOptions = {}): this {
    const xs = pts.map((p) => p[0]);
    const ys = pts.map((p) => p[1]);
    this.each(Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys), (x, y, px, py) => {
      let inside = false;
      let near = 1e9;
      for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
        const [xi, yi] = pts[i];
        const [xj, yj] = pts[j];
        if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
        const ex = xj - xi;
        const ey = yj - yi;
        const t = Math.max(0, Math.min(1, ((x - xi) * ex + (y - yi) * ey) / (ex * ex + ey * ey || 1)));
        near = Math.min(near, Math.hypot(x - xi - ex * t, y - yi - ey * t));
      }
      if (!inside) {
        this.part(px, py, near, o.fused);
        return;
      }
      const at = py * this.w + px;
      const lift = o.folds ? ruffle(x, y, 9) * (o.foldDepth ?? 0.2) : 0;
      this.data[at] = this.tone(m, light + lift, px, py);
      this.glow[at] = m.glows ? 1 : 0;
    });
    return this;
  }

  /** A spot of one ink on what is already there: eyes, buckles. Never lost. */
  spot(cx: number, cy: number, r: number, ink: number): this {
    const rr = Math.max(0.5 / this.s, r);
    const px = Math.floor((cx + this.half) * this.s);
    const py = Math.floor(cy * this.s);
    let any = false;
    this.each(cx - rr, cy - rr, cx + rr, cy + rr, (x, y, qx, qy) => {
      if (Math.hypot(x - cx, y - cy) > rr) return;
      this.mark(qx, qy, ink);
      any = true;
    });
    if (!any) this.mark(px, py, ink);
    return this;
  }

  /** A line scored into the surface. */
  cut(ax: number, ay: number, bx: number, by: number, ink = K): this {
    if (this.h < 24) return this;
    const n = Math.ceil(Math.hypot(bx - ax, by - ay) * this.s * 1.5) + 1;
    for (let i = 0; i <= n; i++) {
      const x = ax + ((bx - ax) * i) / n;
      const y = ay + ((by - ay) * i) / n;
      this.mark(Math.floor((x + this.half) * this.s), Math.floor(y * this.s), ink);
    }
    return this;
  }

  private mark(px: number, py: number, ink: number): void {
    if (px < 0 || py < 0 || px >= this.w || py >= this.h) return;
    const at = py * this.w + px;
    if (this.data[at] === T) return;
    this.data[at] = ink;
    this.glow[at] = 1;
  }

  finish(): Sprite {
    const { w, h, data, glow, o } = this;
    const open = (x: number, y: number) =>
      x < 0 || y < 0 || x >= w || (y < h && data[y * w + x] === T);
    const out = new Uint16Array(data);
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const at = y * w + x;
        if (data[at] === T) {
          if (!o.outline || h < 18) continue;
          if (!open(x - this.sun, y) || (y > 0 && !open(x, y - 1))) out[at] = K;
          continue;
        }
        if (o.rim === undefined || glow[at]) continue;
        const lit = open(x + this.sun, y);
        const top = open(x, y - 1);
        const back = open(x - this.sun, y);
        // Only what is three pixels thick has an edge to light. A bowstave or
        // a finger all in rim is a scribble, and a crowd of them is wire.
        const thick = !back && !open(x - this.sun * 2, y);
        if ((lit && thick) || (top && thick && !open(x, y + 1) && !open(x, y + 2))) out[at] = o.rim;
      }
    }
    return { w, h, data: out, bright: glow };
  }
}

/** Drawing back to strike, and striking; and, for what has wings, sitting. */
export type Stance = "wind" | "strike" | "perch";

/** Something that can be drawn at any size, from either side, at any moment. */
export interface Figure {
  aspect: number;
  /** Frames in its cycle, and how fast they turn over. */
  frames: number;
  fps: number;
  outline?: boolean;
  /** Not all there, and drawn as that is: see mist.ts. */
  ghost?: Ghost;
  /** `p` runs 0..1 through the cycle; `stance` is a pose held instead of it. */
  build: (c: Clay, p: number, stance?: Stance) => void;
}

const CACHE_LIMIT = 700;
const cache = new Map<string, Sprite>();
const ids = new WeakMap<Figure, number>();
let nextId = 0;

/** A figure at one size, side and frame. Kept, because most frames repeat. */
export function sculpt(
  fig: Figure,
  h: number,
  side: "left" | "right",
  rim: number | undefined,
  t = 0,
  stance?: Stance,
): Sprite {
  let id = ids.get(fig);
  if (id === undefined) ids.set(fig, (id = nextId++));
  const px = Math.max(2, Math.round(h));
  const frame = fig.frames > 1 && !stance ? Math.floor(t * fig.fps) % fig.frames : 0;
  const key = `${id}|${px}|${side}|${rim}|${frame}|${stance ?? ""}|${sixteenBit()}`;
  const hit = cache.get(key);
  if (hit) return hit;
  const clay = new Clay({ h: px, aspect: fig.aspect, side, rim, outline: fig.outline ?? true });
  fig.build(clay, frame / fig.frames, stance);
  const made = clay.finish();
  if (cache.size >= CACHE_LIMIT) {
    // Oldest first: a Map keeps insertion order, and sizes you have walked
    // past are the ones that come out.
    const oldest = cache.keys().next().value;
    if (oldest !== undefined) cache.delete(oldest);
  }
  cache.set(key, made);
  return made;
}
