// Things that can be looked at from any side, from under them and from on top.
//
// facade.ts draws a building as faces sorted by how far off they are, which is
// right for something that stands on the ground and is walked round. It is no
// use for a floor that is over her head from here and under her feet from
// there, with a bridge going away from it. So these are drawn a pixel at a time
// with the distance of each kept: what is nearer wins, whatever was drawn first.
//
// There are few shapes and each is exact: a round of floor, a pitched strip of
// it, a round thing that tapers (a trunk, a wall, a roof), a mass of leaf, and
// a line. What is ON any of them is asked of a skin, as in facade.ts, once the
// pixel is known to be seen. Drawing the near ones first saves most of that.

import { FOCAL, eyeHeight, eyeOf, forward, type CameraState } from "@/lib/rpg/projection";
import { HORIZON, HUD_TOP, SCREEN_W, type Screen } from "@/lib/rpg/screen";

/** What is not there at all: seen through. */
export const CLEAR = -1;
const NEAREST = 5;

/** A face of something cut: which way it looks, and how far out from the middle it is, of 1. */
export type Facet = readonly [nx: number, ny: number, nh: number, out: number];
/** Something cut: which face, how near an edge of it, where it is, and how far off. */
export type FacetSkin = (face: number, edge: number, x: number, y: number, h: number, z: number, sx: number, sy: number) => number;

/** A floor: where on it, how far off, where on the screen, and whether from below. */
export type FloorSkin = (x: number, y: number, z: number, sx: number, sy: number, under: boolean) => number;
/** Something round: which way round it (from north by east), how high, how lit, how far, where, and how thick it is there. */
export type RoundSkin = (a: number, h: number, light: number, z: number, sx: number, sy: number, r: number) => number;
/** Leaf: how lit, how squarely it faces her, where it is. */
export type LeafSkin = (light: number, facing: number, x: number, y: number, h: number, z: number, sx: number, sy: number) => number;

/** Which way the light is: along the ground from the north-west, and a little down. */
const SUN = { x: -0.62, y: 0.7, h: 0.36 };
/** How much of it falls on an upright thing that faces so. */
const falls = (nx: number, ny: number) => 0.46 + Math.max(-0.14, (nx * -0.66 + ny * 0.75) * 0.42);

/** How far off what is at each pixel is, of these. The rest of the picture has `Screen.groundZ`. */
const near = new Float32Array(SCREEN_W * HUD_TOP);

interface Part {
  z: number;
  draw: () => void;
}

export class Solids {
  readonly ex: number;
  readonly ey: number;
  readonly eh: number;
  readonly fx: number;
  readonly fy: number;
  private readonly s: Screen;
  private readonly parts: Part[] = [];

  constructor(s: Screen, cam: CameraState) {
    const { ex, ey } = eyeOf(cam);
    const { fx, fy } = forward(cam.yaw);
    [this.ex, this.ey, this.fx, this.fy, this.eh, this.s] = [ex, ey, fx, fy, eyeHeight(cam), s];
  }

  depth(x: number, y: number): number {
    return (x - this.ex) * this.fx + (y - this.ey) * this.fy;
  }
  private side(x: number, y: number): number {
    return (x - this.ex) * this.fy - (y - this.ey) * this.fx;
  }

  /** The columns something `r` round a point can be in, or null if it is out of the picture. */
  private columns(x: number, y: number, r: number): [number, number] | null {
    const z = this.depth(x, y);
    if (z + r < NEAREST) return null;
    const l = this.side(x, y);
    if (z - r < NEAREST) {
      // Beside her or about her: only which side of the middle it is on is known.
      if (z > 0 && Math.abs(l) - r > (z + r) * 1.3) return null;
      return [0, SCREEN_W - 1];
    }
    const lo = 128 + Math.min(((l - r) * FOCAL) / (z - r), ((l - r) * FOCAL) / (z + r));
    const hi = 128 + Math.max(((l + r) * FOCAL) / (z - r), ((l + r) * FOCAL) / (z + r));
    if (hi < 0 || lo >= SCREEN_W) return null;
    return [Math.max(0, Math.floor(lo)), Math.min(SCREEN_W - 1, Math.ceil(hi))];
  }

  private put(at: number, z: number, ink: number): void {
    if (ink < 0) return;
    this.s.fb[at] = ink;
    near[at] = z;
  }
  /** Whether something so far off would be seen there. */
  private open(at: number, z: number): boolean {
    const gz = this.s.groundZ;
    return z < near[at] && !(gz && gz[at] < z - this.s.groundSlack);
  }

  /** A round floor with its top at `h`. `rim` is what its edge looks like, `u` round it and `v` up it. */
  round(x: number, y: number, r: number, h: number, thick: number, skin: FloorSkin, rim: (u: number, v: number, z: number, sx: number, sy: number) => number): void {
    const span = this.columns(x, y, r);
    if (!span) return;
    this.parts.push({
      z: this.depth(x, y) - r,
      draw: () => {
        const wx = this.ex - x;
        const wy = this.ey - y;
        for (let sx = span[0]; sx <= span[1]; sx++) {
          const k = (sx + 0.5 - 128) / FOCAL;
          const dx = this.fx + this.fy * k;
          const dy = this.fy - this.fx * k;
          const a = 1 + k * k;
          const b = wx * dx + wy * dy;
          const c = wx * wx + wy * wy - r * r;
          const root = b * b - a * c;
          if (root <= 0) continue;
          const q = Math.sqrt(root);
          const d1 = (-b + q) / a;
          const d0 = (-b - q) / a;
          if (d1 < NEAREST) continue;
          this.level(sx, dx, dy, Math.max(NEAREST, d0), d1, h, thick, skin);
          if (d0 < NEAREST) continue;
          const px = wx + dx * d0;
          const py = wy + dy * d0;
          const top = HORIZON + ((this.eh - h) * FOCAL) / d0;
          const foot = HORIZON + ((this.eh - h + thick) * FOCAL) / d0;
          const u = Math.atan2(px, py) * r;
          for (let sy = Math.max(0, Math.ceil(top - 0.5)); sy + 0.5 < foot && sy < HUD_TOP; sy++) {
            const at = sy * SCREEN_W + sx;
            if (this.open(at, d0)) this.put(at, d0, rim(u, ((foot - sy - 0.5) / (foot - top)) * thick, d0, sx, sy));
          }
        }
      },
    });
  }

  /** The top or the underside of a floor, down one column. */
  private level(sx: number, dx: number, dy: number, d0: number, d1: number, h: number, thick: number, skin: FloorSkin): void {
    const under = this.eh < h - thick;
    if (!under && this.eh <= h) return;
    const up = this.eh - (under ? h - thick : h);
    const ya = HORIZON + (up * FOCAL) / d0;
    const yb = HORIZON + (up * FOCAL) / d1;
    for (let sy = Math.max(0, Math.ceil(Math.min(ya, yb) - 0.5)); sy + 0.5 < Math.max(ya, yb) && sy < HUD_TOP; sy++) {
      const z = (up * FOCAL) / (sy + 0.5 - HORIZON);
      const at = sy * SCREEN_W + sx;
      if (this.open(at, z)) this.put(at, z, skin(this.ex + dx * z, this.ey + dy * z, z, sx, sy, under));
    }
  }

  /** A strip of floor between two points, `half` to either side, from one height to another. */
  strip(x0: number, y0: number, h0: number, x1: number, y1: number, h1: number, half: number, skin: FloorSkin): void {
    const long = Math.hypot(x1 - x0, y1 - y0);
    const mx = (x0 + x1) / 2;
    const my = (y0 + y1) / 2;
    const span = this.columns(mx, my, long / 2 + half);
    if (!span) return;
    const ux = (x1 - x0) / long;
    const uy = (y1 - y0) / long;
    this.parts.push({
      z: this.depth(mx, my) - long / 2,
      draw: () => {
        const wx = this.ex - x0;
        const wy = this.ey - y0;
        const pitch = (h1 - h0) / long;
        for (let sx = span[0]; sx <= span[1]; sx++) {
          const k = (sx + 0.5 - 128) / FOCAL;
          const dx = this.fx + this.fy * k;
          const dy = this.fy - this.fx * k;
          // Along it and across it, for a step along the ray.
          const du = dx * ux + dy * uy;
          const dv = dx * uy - dy * ux;
          const u0 = wx * ux + wy * uy;
          const v0 = wx * uy - wy * ux;
          let lo = NEAREST;
          let hi = 1e6;
          for (const [from, by, a, b] of [[u0, du, 0, long], [v0, dv, -half, half]] as const) {
            if (Math.abs(by) < 1e-6) {
              if (from < a || from > b) hi = -1;
              continue;
            }
            const [p, q] = [(a - from) / by, (b - from) / by];
            lo = Math.max(lo, Math.min(p, q));
            hi = Math.min(hi, Math.max(p, q));
          }
          if (hi <= lo) continue;
          // The height of it along the ray is a + b * d.
          const a = h0 + pitch * u0;
          const b = pitch * du;
          const up = this.eh - a;
          const under = up < 0;
          const ya = HORIZON + ((up - b * lo) * FOCAL) / lo;
          const yb = HORIZON + ((up - b * hi) * FOCAL) / hi;
          for (let sy = Math.max(0, Math.floor(Math.min(ya, yb))); sy <= Math.max(ya, yb) && sy < HUD_TOP; sy++) {
            const z = up / ((sy + 0.5 - HORIZON) / FOCAL + b);
            if (!(z >= lo - 0.01 && z <= hi + 0.01)) continue;
            const at = sy * SCREEN_W + sx;
            if (this.open(at, z)) this.put(at, z, skin(u0 + du * z, v0 + dv * z, z, sx, sy, under));
          }
        }
      },
    });
  }

  /**
   * Something round that goes from one thickness at one height to another at
   * another. `inside` is what is to be seen of the far side of it, where the
   * near side is not there: with none, there is no seeing into it.
   */
  taper(x: number, y: number, h0: number, r0: number, h1: number, r1: number, skin: RoundSkin, inside?: RoundSkin): void {
    const wide = Math.max(r0, r1);
    const span = this.columns(x, y, wide);
    if (!span) return;
    const z0 = this.depth(x, y);
    this.parts.push({
      z: z0 - wide,
      draw: () => {
        const wx = this.ex - x;
        const wy = this.ey - y;
        const m = (r1 - r0) / (h1 - h0);
        const alpha = r0 + m * (this.eh - h0);
        const close = Math.max(NEAREST, z0 - wide);
        const far = z0 + wide;
        const rows = (h: number) => [HORIZON + ((this.eh - h) * FOCAL) / close, HORIZON + ((this.eh - h) * FOCAL) / far];
        const top = Math.max(0, Math.floor(Math.min(...rows(h1))));
        const foot = Math.min(HUD_TOP - 1, Math.ceil(Math.max(...rows(h0))));
        const around = wx * wx + wy * wy;
        for (let sx = span[0]; sx <= span[1]; sx++) {
          const k = (sx + 0.5 - 128) / FOCAL;
          const dx = this.fx + this.fy * k;
          const dy = this.fy - this.fx * k;
          const dd = 1 + k * k;
          const wd = wx * dx + wy * dy;
          // Nothing down this column comes within its widest.
          if (wd * wd - dd * (around - wide * wide) < 0) continue;
          for (let sy = top; sy <= foot; sy++) {
            const q = (sy + 0.5 - HORIZON) / FOCAL;
            const beta = m * q;
            const a = dd - beta * beta;
            const b = wd + alpha * beta;
            const c = around - alpha * alpha;
            const root = b * b - a * c;
            if (root < 0 || a < 1e-6) continue;
            const at = sy * SCREEN_W + sx;
            const s = Math.sqrt(root);
            for (let turn = 0; turn < 2; turn++) {
              if (turn === 1 && !inside) break;
              const z = (-b + (turn === 0 ? -s : s)) / a;
              if (z < NEAREST) continue;
              const h = this.eh - q * z;
              const r = alpha - beta * z;
              if (h < h0 || h > h1 || r <= 0.01) continue;
              if (!this.open(at, z)) break;
              const nx = (wx + dx * z) / r;
              const ny = (wy + dy * z) / r;
              // The second of the two is always the far wall of it, seen from within.
              const ink = turn === 0
                ? skin(Math.atan2(nx, ny), h, falls(nx, ny), z, sx, sy, r)
                : inside!(Math.atan2(nx, ny), h, falls(-nx, -ny), z, sx, sy, r);
              if (ink < 0) continue;
              this.put(at, z, ink);
              break;
            }
          }
        }
      },
    });
  }

  /** A mass of leaf, `r` round and `tall` from its middle to its top. */
  leaf(x: number, y: number, h: number, r: number, tall: number, skin: LeafSkin): void {
    const span = this.columns(x, y, r);
    if (!span) return;
    const z0 = this.depth(x, y);
    // From within one it would be all there was to see.
    if (Math.hypot(x - this.ex, y - this.ey) < r * 1.15 && Math.abs(h - this.eh) < tall * 1.15) return;
    this.parts.push({
      z: z0 - r,
      draw: () => {
        const wx = this.ex - x;
        const wy = this.ey - y;
        const wh = (this.eh - h) * (r / tall);
        const squash = r / tall;
        const close = Math.max(NEAREST, z0 - r);
        const row = (up: number) => HORIZON + ((this.eh - up) * FOCAL) / (up > this.eh ? close : z0 + r);
        const top = Math.max(0, Math.floor(row(h + tall)));
        const foot = Math.min(HUD_TOP - 1, Math.ceil(HORIZON + ((this.eh - h + tall) * FOCAL) / (h - tall > this.eh ? z0 + r : close)));
        const c = wx * wx + wy * wy + wh * wh - r * r;
        const look = 1 / Math.max(1, Math.hypot(wx, wy, wh));
        for (let sx = span[0]; sx <= span[1]; sx++) {
          const k = (sx + 0.5 - 128) / FOCAL;
          const dx = this.fx + this.fy * k;
          const dy = this.fy - this.fx * k;
          const dd = 1 + k * k;
          const wd = wx * dx + wy * dy;
          for (let sy = top; sy <= foot; sy++) {
            const dh = (-(sy + 0.5 - HORIZON) / FOCAL) * squash;
            const a = dd + dh * dh;
            const b = wd + wh * dh;
            const root = b * b - a * c;
            if (root < 0) continue;
            const z = (-b - Math.sqrt(root)) / a;
            const at = sy * SCREEN_W + sx;
            if (z < NEAREST || !this.open(at, z)) continue;
            const nx = (wx + dx * z) / r;
            const ny = (wy + dy * z) / r;
            const nh = (wh + dh * z) / r;
            const light = 0.5 + (nx * SUN.x + ny * SUN.y + nh * SUN.h) * 0.5;
            this.put(at, z, skin(light, (nx * wx + ny * wy + nh * wh) * look, x + nx * r, y + ny * r, h + nh * tall, z, sx, sy));
          }
        }
      },
    });
  }

  /**
   * Something with flat sides, and corners where they meet: whatever is within
   * all of its faces, `r` round and `tall` up from its middle. The faces have to
   * close it in, or it goes on for ever.
   */
  cut(x: number, y: number, h: number, r: number, tall: number, faces: readonly Facet[], skin: FacetSkin): void {
    // A corner can stand a good deal further out than any face.
    const reach = r * 1.5;
    const span = this.columns(x, y, reach);
    if (!span) return;
    const z0 = this.depth(x, y);
    this.parts.push({
      z: z0 - r,
      draw: () => {
        const close = Math.max(NEAREST, z0 - reach);
        const row = (up: number) => HORIZON + ((this.eh - up) * FOCAL) / (up > this.eh ? close : z0 + reach);
        const top = Math.max(0, Math.floor(row(h + tall * 1.5)));
        const foot = Math.min(HUD_TOP - 1, Math.ceil(HORIZON + ((this.eh - h + tall * 1.5) * FOCAL) / (h - tall * 1.5 > this.eh ? z0 + reach : close)));
        // In its own measure, where it is one round and one tall.
        const [ox, oy, oh] = [(this.ex - x) / r, (this.ey - y) / r, (this.eh - h) / tall];
        const from = faces.map(([nx, ny, nh, out]) => out - (nx * ox + ny * oy + nh * oh));
        const up = faces.map((f) => f[2] / tall);
        const flat = new Float64Array(faces.length);
        let middle = -1;
        for (let sx = span[0]; sx <= span[1]; sx++) {
          const k = (sx + 0.5 - 128) / FOCAL;
          const dx = this.fx + this.fy * k;
          const dy = this.fy - this.fx * k;
          for (let j = 0; j < faces.length; j++) flat[j] = (faces[j][0] * dx + faces[j][1] * dy) / r;
          // It is all in one piece, so what there is of it in a column is too: it is
          // found from where it was in the last one, and followed up and down from there.
          let first = foot + 1;
          let last = top - 1;
          const seen = (sy: number): boolean => {
            const dh = -(sy + 0.5 - HORIZON) / FOCAL;
            let into = -Infinity;
            let next = -Infinity;
            let out = Infinity;
            let face = -1;
            for (let j = 0; j < faces.length; j++) {
              const by = flat[j] + up[j] * dh;
              if (by > -1e-9 && by < 1e-9) {
                if (from[j] < 0) return false;
                continue;
              }
              const z = from[j] / by;
              if (by > 0) {
                if (z < out) out = z;
              } else if (z > into) [next, into, face] = [into, z, j];
              else if (z > next) next = z;
              if (into >= out) return false;
            }
            if (face < 0 || into < NEAREST) return false;
            first = Math.min(first, sy);
            last = Math.max(last, sy);
            const at = sy * SCREEN_W + sx;
            if (this.open(at, into)) this.put(at, into, skin(face, Math.min(into - next, out - into), this.ex + dx * into, this.ey + dy * into, this.eh + dh * into, into, sx, sy));
            return true;
          };
          let sy = middle;
          if (middle < 0 || !seen(middle)) for (sy = top; sy <= foot && !seen(sy); sy++);
          for (let k = sy - 1; k >= top && seen(k); k--);
          for (let k = sy + 1; k <= foot && seen(k); k++);
          middle = last < first ? -1 : (first + last) >> 1;
        }
      },
    });
  }

  /** A rope, a rail or a post: `wide` units thick, and never less than a pixel. */
  line(x0: number, y0: number, h0: number, x1: number, y1: number, h1: number, wide: number, ink: (t: number, across: number, sx: number, sy: number) => number): void {
    let za = this.depth(x0, y0);
    let zb = this.depth(x1, y1);
    if (za < BEHIND && zb < BEHIND) return;
    let [la, lb, ha, hb] = [this.side(x0, y0), this.side(x1, y1), h0, h1];
    let [ta, tb] = [0, 1];
    if (za < BEHIND || zb < BEHIND) {
      const t = (BEHIND - za) / (zb - za);
      const [l, h] = [la + (lb - la) * t, ha + (hb - ha) * t];
      if (za < BEHIND) [za, la, ha, ta] = [BEHIND, l, h, t];
      else [zb, lb, hb, tb] = [BEHIND, l, h, t];
    }
    const xa = 128 + (la * FOCAL) / za;
    const xb = 128 + (lb * FOCAL) / zb;
    if (Math.max(xa, xb) < -6 || Math.min(xa, xb) > SCREEN_W + 6) return;
    const ya = HORIZON + ((this.eh - ha) * FOCAL) / za;
    const yb = HORIZON + ((this.eh - hb) * FOCAL) / zb;
    if (Math.max(ya, yb) < -6 || Math.min(ya, yb) > HUD_TOP + 6) return;
    this.parts.push({
      z: Math.min(za, zb),
      draw: () => {
        const flat = Math.abs(xb - xa) > Math.abs(yb - ya);
        const n = Math.max(1, Math.ceil(flat ? Math.abs(xb - xa) : Math.abs(yb - ya)));
        for (let i = 0; i <= n; i++) {
          const q = i / n;
          const z = 1 / ((1 - q) / za + q / zb);
          const px = xa + (xb - xa) * q;
          const py = ya + (yb - ya) * q;
          const thick = Math.max(1, Math.round((wide * FOCAL) / z));
          // How far along the thing itself, which is not how far along the picture of it.
          const t = ta + (tb - ta) * ((q / zb) * z);
          for (let j = 0; j < thick; j++) {
            const off = j - (thick - 1) / 2;
            const sx = Math.floor(flat ? px : px + off);
            const sy = Math.floor(flat ? py + off : py);
            if (sx < 0 || sx >= SCREEN_W || sy < 0 || sy >= HUD_TOP) continue;
            const at = sy * SCREEN_W + sx;
            if (this.open(at, z - 0.8)) this.put(at, z, ink(t, thick === 1 ? 0 : off / thick, sx, sy));
          }
        }
      },
    });
  }

  /** Something small and bright, the same from every side. */
  spark(x: number, y: number, h: number, r: number, ink: (d: number, sx: number, sy: number) => number): void {
    const z = this.depth(x, y);
    if (z < BEHIND) return;
    const cx = 128 + (this.side(x, y) * FOCAL) / z;
    const cy = HORIZON + ((this.eh - h) * FOCAL) / z;
    const wide = Math.max(0.8, (r * FOCAL) / z);
    if (cx < -wide || cx > SCREEN_W + wide || cy < -wide || cy > HUD_TOP + wide) return;
    this.parts.push({
      z: z - r,
      draw: () => {
        for (let sy = Math.max(0, Math.floor(cy - wide)); sy <= Math.min(HUD_TOP - 1, cy + wide); sy++) {
          for (let sx = Math.max(0, Math.floor(cx - wide)); sx <= Math.min(SCREEN_W - 1, cx + wide); sx++) {
            const d = Math.hypot(sx + 0.5 - cx, sy + 0.5 - cy) / wide;
            const at = sy * SCREEN_W + sx;
            if (d <= 1 && this.open(at, z - 1)) this.put(at, z - 1, ink(d, sx, sy));
          }
        }
      },
    });
  }

  /**
   * Draw it all, and write down how far off it is among everything else, so that
   * whatever is put into the picture after goes in front of it or behind.
   */
  paint(): void {
    if (this.parts.length === 0) return;
    near.fill(Infinity);
    this.parts.sort((a, b) => a.z - b.z);
    for (const p of this.parts) p.draw();
    const gz = this.s.groundZ;
    if (!gz) return;
    // Hills are drawn roughly and are given a good deal of slack. These are not.
    const slack = this.s.groundSlack - 4;
    for (let i = 0; i < near.length; i++) if (near[i] < Infinity) gz[i] = Math.min(gz[i], near[i] - slack);
  }
}
/** Lines and lamps nearer than this are between her and whoever is looking, and are left out. */
const BEHIND = 28;
