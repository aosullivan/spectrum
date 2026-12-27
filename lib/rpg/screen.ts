// The indexed framebuffer and its drawing verbs. 256x192 palette indices,
// drawn back-to-front each frame, then presented to a canvas in one pass.

import { LOOK, sixteenBit } from "@/lib/rpg/look";
import { Mist, type Ghost } from "@/lib/rpg/mist";
import { K, PALETTE_RGB, T, dimTable, type PaletteTable } from "@/lib/rpg/palette";
import { EDGE_DARK, EDGE_LIGHT, EDGE_MID, PANE0, PANE_N, INKS, MIX0, compose, mapInk, type Glow, type InkMap } from "@/lib/rpg/sixteen";
import { HORIZON, HUD_TOP, SCREEN_H, SCREEN_W } from "@/lib/rpg/size";

export { HORIZON, HUD_TOP, SCREEN_H, SCREEN_W };

export interface Sprite {
  w: number;
  h: number;
  /** Palette indices, T for transparent, row-major. Two bytes each: sixteen.ts has more than 255. */
  data: Uint16Array;
  /**
   * Leaves rather than cloth or stone. Blown up close, a solid field of this
   * art is punched through with sky (see `blitScaled`) — a canopy two paces
   * away is gaps and light, and painting it as a slab is what made the near
   * field the weakest thing on screen.
   */
  canopy?: boolean;
  /** 1 wherever it is lit from inside: what still shows of a ghost when the rest does not. */
  bright?: Uint8Array;
}

/** Parse string-art rows + char->palette legend into an indexed sprite. */
export function sprite(rows: string[], legend: Record<string, number>): Sprite {
  const h = rows.length;
  const w = rows[0].length;
  const data = new Uint16Array(w * h).fill(T);
  for (let y = 0; y < h; y++) {
    const row = rows[y];
    for (let x = 0; x < row.length; x++) {
      const ch = row.charAt(x);
      if (ch !== ".") data[y * w + x] = legend[ch] ?? T;
    }
  }
  return { w, h, data };
}

/** The same, for art that is foliage: see `Sprite.canopy`. */
export function foliage(rows: string[], legend: Record<string, number>): Sprite {
  return { ...sprite(rows, legend), canopy: true };
}

const flipCache = new WeakMap<Sprite, Sprite>();

/**
 * The sprite upside down, for reflections in still water. Cached per sprite:
 * reflections are drawn every frame and the art never changes.
 */
export function flippedV(spr: Sprite): Sprite {
  const hit = flipCache.get(spr);
  if (hit) return hit;
  const data = new Uint16Array(spr.w * spr.h);
  for (let y = 0; y < spr.h; y++) {
    data.set(
      spr.data.subarray(y * spr.w, (y + 1) * spr.w),
      (spr.h - 1 - y) * spr.w,
    );
  }
  const out: Sprite = { w: spr.w, h: spr.h, data, canopy: spr.canopy };
  flipCache.set(spr, out);
  return out;
}

/** Deterministic 2D hash -> 0..999. Same recipe as the concept art. */
export function hash(x: number, y: number): number {
  let h = (x * 374761393 + y * 668265263) | 0;
  h = (h ^ (h >>> 13)) | 0;
  h = (h * 1274126177) | 0;
  return ((h ^ (h >>> 16)) >>> 0) % 1000;
}

/**
 * A 4x4 ordered dither expressed as an offset in source pixels. Used to break
 * up the seams of a heavily magnified sprite (see `blitScaled`). The values
 * are the Bayer sequence rescaled to +/- half a pixel.
 */
const JITTER = [
  -0.47, 0.03, -0.34, 0.16, 0.28, -0.22, 0.41, -0.09, -0.28, 0.22, -0.41, 0.09,
  0.47, -0.03, 0.34, -0.16,
];

/**
 * Past this magnification a source pixel covers a visible tile of screen
 * rather than a pixel of it, and nearest-neighbour reads as a grid of flat
 * squares instead of as art.
 */
const SOFTEN_AT = 2.6;

/**
 * How far, in source pixels, a jittered sample may wander. Just under half a
 * pixel: the stipple eats into both sides of a seam and never reaches past
 * the neighbouring pixel, so fine detail survives while flat edges dissolve.
 */
const SOFTEN_REACH = 0.96;

/**
 * Magnification past which a canopy is thinned. Higher than SOFTEN_AT: at
 * three times life size the art still carries its own texture, and it is only
 * beyond that the solid runs in it turn into slabs.
 */
const LEAF_AT = 3;

/**
 * Fraction of the dither matrix that becomes gaps in a thinned canopy — one
 * value in sixteen here, so a sixteenth of the flat field is punched out.
 *
 * It was a quarter, set when the canopies were near-solid fields of leaf
 * characters and the stipple was the only thing letting sky through them.
 * The woods were redrawn since and the art carries its own gaps now: the oak
 * is 27.9% holes through the middle against 18.9% then, with dark clusters
 * carved into it besides. A further quarter on top of that stopped reading as
 * light through leaves and started reading as a wash — walk under the elder
 * oak and the crown went pale and blotchy, the weakest thing on screen, which
 * is the very fault the thinning was added to cure. A sixteenth still breaks
 * the slab without bleaching it.
 *
 * Tied to the art, not to the renderer: redraw the canopies denser and this
 * wants to go back up.
 */
const LEAF_GAP = 0.42;

/**
 * True where `spr` runs on at (sx, sy) — the pixel has at least two of its
 * four neighbours in its own colour, so it is part of a mass rather than a
 * detail. Canopy art is a green/black dither, so demanding all four match
 * finds almost nothing; two is what separates a leaf bank from a twig.
 */
function inFlatField(spr: Sprite, sx: number, sy: number): boolean {
  if (sx < 1 || sy < 1 || sx >= spr.w - 1 || sy >= spr.h - 1) return false;
  const c = spr.data[sy * spr.w + sx];
  let same = 0;
  if (spr.data[sy * spr.w + sx - 1] === c) same++;
  if (spr.data[sy * spr.w + sx + 1] === c) same++;
  if (spr.data[(sy - 1) * spr.w + sx] === c) same++;
  if (spr.data[(sy + 1) * spr.w + sx] === c) same++;
  return same >= 2;
}

/** No colour, nor the want of one. */
const UNCAST = -99;

export class Screen {
  readonly fb = new Uint16Array(SCREEN_W * SCREEN_H);
  /**
   * Per-pixel ground depth, set only by the relief renderer: billboards
   * behind a ridge must not paint over it. Null whenever the frame's ground
   * is flat — clear() resets it so an outdoor buffer never occludes an
   * interior drawn a frame later.
   */
  groundZ: Float32Array | null = null;
  /** How far behind it a thing may be and still show: hills are drawn roughly. */
  groundSlack = 24;
  private zbuf: Float32Array | null = null;
  /** How far off what is being put down a pixel at a time is, so that stone hides it; 0, it is not. */
  veil = 0;

  /** Borrow the (lazily created) depth buffer, reset to infinity. */
  acquireGroundZ(): Float32Array {
    this.zbuf ??= new Float32Array(SCREEN_W * SCREEN_H);
    this.zbuf.fill(Infinity);
    this.groundZ = this.zbuf;
    return this.zbuf;
  }
  /**
   * The RGB the framebuffer's indices resolve to. Set per frame from the
   * player's position (see regions.ts); the drawing verbs never consult it, so
   * changing it repaints everything already drawn and nothing has to be redrawn.
   */
  palette: PaletteTable = PALETTE_RGB;
  /**
   * An index map `px` paints through while it is set: the light something is
   * standing in, for drawing that names its own inks and cannot take a map as
   * an argument. Whoever sets it clears it.
   */
  inks: InkMap | null = null;
  /**
   * Topmost ground row per column — where land meets sky. The flat renderer
   * leaves it at HORIZON (clear() resets it); the relief march records each
   * column's crest, so horizon dressing (the skyline ring) can stand on the
   * hills instead of being swallowed by them.
   */
  readonly horizonRow = new Int16Array(SCREEN_W);
  private readonly ctx: CanvasRenderingContext2D;
  private readonly image: ImageData;
  /** Scratch histogram for the minifying blit; reused to stay allocation-free. */
  private readonly tally = new Uint16Array(INKS);

  constructor(ctx: CanvasRenderingContext2D) {
    this.ctx = ctx;
    this.image = ctx.createImageData(SCREEN_W, SCREEN_H);
  }

  /** Squared RGB distance between two palette entries, in the table in force. */
  private colourDistance(a: number, b: number): number {
    const [ar, ag, ab] = this.palette[a];
    const [br, bg, bb] = this.palette[b];
    const dr = ar - br;
    const dg = ag - bg;
    const db = ab - bb;
    return dr * dr + dg * dg + db * db;
  }

  clear(colour = K): void {
    this.fb.fill(colour);
    this.groundZ = null;
    this.groundSlack = 24;
    this.veil = 0;
    this.glazed = false;
    this.haunted = false;
    this.glows.length = 0;
    this.horizonRow.fill(HORIZON);
  }

  px(x: number, y: number, colour: number): void {
    if (x >= 0 && x < SCREEN_W && y >= 0 && y < SCREEN_H) {
      if (this.veil > 0 && this.groundZ && this.groundZ[y * SCREEN_W + x] < this.veil - this.groundSlack) return;
      this.fb[y * SCREEN_W + x] = this.inks ? mapInk(this.inks, colour) : colour;
    }
  }

  rect(x: number, y: number, w: number, h: number, colour: number): void {
    const x0 = Math.max(0, x | 0);
    const y0 = Math.max(0, y | 0);
    const x1 = Math.min(SCREEN_W, (x + w) | 0);
    const y1 = Math.min(SCREEN_H, (y + h) | 0);
    for (let yy = y0; yy < y1; yy++) {
      this.fb.fill(colour, yy * SCREEN_W + x0, yy * SCREEN_W + x1);
    }
  }

  /** Blit at integer position and integer scale (pixel-art enlargement). */
  blit(spr: Sprite, x: number, y: number, scale = 1): void {
    for (let sy = 0; sy < spr.h; sy++) {
      for (let sx = 0; sx < spr.w; sx++) {
        const colour = spr.data[sy * spr.w + sx];
        if (colour !== T) {
          this.rect(x + sx * scale, y + sy * scale, scale, scale, colour);
        }
      }
    }
  }

  /**
   * Billboard blit: destination is `dw`x`dh` pixels, nearest-neighbour sampled,
   * anchored at bottom-centre (bx, by). Fractional sizes are how distant
   * things stay small. `dither` fades far billboards into the dark:
   * 0 solid, 1 checkerboard, 2 sparse (1 in 4). `tint` paints every opaque
   * pixel one colour, which is how a silhouette gets smeared into a halo.
   * `depth` is the per-column wall distance from the raycaster: any column
   * whose wall is nearer than `z` is skipped, so stone hides what is behind
   * it. Without it billboards paint straight over the walls.
   *
   * Past SOFTEN_AT the sample point is jittered by an ordered dither, so the
   * seam between two source pixels becomes a stipple instead of a hard step.
   * Without it a tree three paces away is a grid of flat squares with square
   * holes in it: the art is 34 pixels wide and the screen wants 170.
   */
  blitScaled(
    spr: Sprite,
    bx: number,
    by: number,
    dw: number,
    dh: number,
    dither = 0,
    tint?: number,
    depth?: Float32Array | null,
    z = 0,
    shade = 0,
    inks: InkMap | null = null,
  ): void {
    // Distance as tone: every opaque pixel steps that many rungs down its own
    // family's ladder (see palette.ts). A lookup rather than a call per pixel
    // — a near billboard is a thousand pixels wide. `inks` replaces that
    // ladder outright, for scenery whose distance is a change of colour.
    const dim = inks ?? dimTable(shade);
    const w = Math.max(1, Math.round(dw));
    const h = Math.max(1, Math.round(dh));
    const x0 = Math.round(bx - w / 2);
    const y0 = Math.round(by - h);
    const soften = w >= spr.w * SOFTEN_AT && h >= spr.h * SOFTEN_AT;
    // The opposite end of the same problem softening answers. Shrinking hard,
    // one source pixel per destination pixel is the wrong question to ask: a
    // skeleton drawn from bone-wide white lines lands its samples in the gaps
    // and disappears, and whichever pixels do survive are the ones the
    // rounding happened to pick, so the sprite crawls as it scales. Past this
    // ratio each destination pixel takes a vote of the block it covers, and
    // thin work thickens into a silhouette instead of dissolving into speckle.
    const shrunk = spr.w > w * 1.3 && spr.h > h * 1.3;
    const thin = soften && spr.canopy === true && w >= spr.w * LEAF_AT;
    const stepX = spr.w / w;
    const stepY = spr.h / h;
    // Clipped to the screen rather than trusting `px` to drop what falls off
    // it. A billboard at arm's length is a thousand pixels wide and mostly
    // off-frame, and every one of those pixels now costs a dither.
    const dyEnd = Math.min(h, SCREEN_H - y0);
    const dxEnd = Math.min(w, SCREEN_W - x0);
    for (let dy = Math.max(0, -y0); dy < dyEnd; dy++) {
      const py = y0 + dy;
      const rowY = (dy + 0.5) * stepY;
      const flat = Math.min(spr.h - 1, Math.floor(dy * stepY));
      for (let dx = Math.max(0, -x0); dx < dxEnd; dx++) {
        const px = x0 + dx;
        if (depth && px >= 0 && px < SCREEN_W && depth[px] < z) continue;
        // The 24-unit slack is a body depth: ground sampled at a sprite's
        // own footing must never clip the sprite standing on it, while a
        // genuinely nearer ridge still hides what walks behind it.
        if (
          this.groundZ &&
          z > 0 &&
          px >= 0 &&
          px < SCREEN_W &&
          py >= 0 &&
          py < SCREEN_H &&
          this.groundZ[py * SCREEN_W + px] < z - this.groundSlack
        ) {
          continue;
        }
        if (dither === 1 && ((px + py) & 1) !== 0) continue;
        if (dither === 2 && ((px & 1) !== 0 || (py & 1) !== 0)) continue;
        let sx: number;
        let sy: number;
        if (soften) {
          // Two taps of the same matrix, read on transposed axes, so the
          // horizontal and vertical wander do not agree and the seams break
          // into a stipple rather than a staircase of diagonals.
          const cell = (py & 3) * 4 + (px & 3);
          const wander = JITTER[cell];
          sx = Math.floor((dx + 0.5) * stepX + wander * SOFTEN_REACH);
          sy = Math.floor(rowY + JITTER[(px & 3) * 4 + (py & 3)] * SOFTEN_REACH);
          if (sx < 0) sx = 0;
          else if (sx >= spr.w) sx = spr.w - 1;
          if (sy < 0) sy = 0;
          else if (sy >= spr.h) sy = spr.h - 1;
          if (thin && wander > LEAF_GAP && inFlatField(spr, sx, sy)) continue;
        } else {
          sx = Math.min(spr.w - 1, Math.floor(dx * stepX));
          sy = flat;
        }
        const colour = shrunk
          ? this.vote(
              spr,
              sx,
              Math.min(spr.w, Math.max(sx + 1, Math.ceil((dx + 1) * stepX))),
              sy,
              Math.min(spr.h, Math.max(sy + 1, Math.ceil((dy + 1) * stepY))),
            )
          : spr.data[sy * spr.w + sx];
        if (colour !== T) this.px(px, py, tint ?? (dim ? mapInk(dim, colour) : colour));
      }
    }
  }

  /**
   * Billboard blit for the land under the low sun: a dark shape, and a clean
   * line of light down the side the sun is on. The line is found here, on the
   * screen's own pixels, rather than carried in the art. Painted into the art
   * it is enlarged along with it, and a tree at arm's length wears a chain of
   * gold squares; found here it is a pixel or two wide at every range.
   */
  blitLit(
    spr: Sprite,
    bx: number,
    by: number,
    dw: number,
    dh: number,
    side: "left" | "right",
    rim: number,
    map: InkMap,
    depth: Float32Array | null,
    z: number,
  ): void {
    const w = Math.max(1, Math.round(dw));
    const h = Math.max(1, Math.round(dh));
    const x0 = Math.round(bx - w / 2);
    const y0 = Math.round(by - h);
    const stepX = spr.w / w;
    const stepY = spr.h / h;
    const shrunk = stepX > 1.3 && stepY > 1.3;
    // Every pixel is asked about for itself and again by its neighbours, and
    // a vote is a good deal of counting, so each is only taken once.
    const votes = shrunk ? this.ballot(w * h) : null;
    const sample = (dx: number, dy: number): number => {
      if (dx < 0 || dy < 0 || dx >= w || dy >= h) return T;
      if (votes && votes[dy * w + dx] !== UNCAST) return votes[dy * w + dx];
      const sx = Math.floor(dx * stepX);
      const sy = Math.floor(dy * stepY);
      if (!votes) return spr.data[Math.min(spr.h - 1, sy) * spr.w + Math.min(spr.w - 1, sx)];
      return (votes[dy * w + dx] = this.vote(
        spr,
        sx,
        Math.min(spr.w, Math.max(sx + 1, Math.ceil((dx + 1) * stepX))),
        sy,
        Math.min(spr.h, Math.max(sy + 1, Math.ceil((dy + 1) * stepY))),
      ));
    };
    const sun = side === "left" ? -1 : 1;
    const reach = h > 170 ? 2 : 1;
    const dyEnd = Math.min(h, HUD_TOP - y0);
    const dxEnd = Math.min(w, SCREEN_W - x0);
    for (let dy = Math.max(0, -y0); dy < dyEnd; dy++) {
      const py = y0 + dy;
      for (let dx = Math.max(0, -x0); dx < dxEnd; dx++) {
        const px = x0 + dx;
        if (depth && depth[px] < z) continue;
        if (this.groundZ && this.groundZ[py * SCREEN_W + px] < z - this.groundSlack) continue;
        const colour = sample(dx, dy);
        if (colour === T) continue;
        // A twig a pixel wide stays dark: all rim and no tree is a scribble.
        const lit =
          (sample(dx + sun * reach, dy) === T &&
            sample(dx - sun, dy) !== T &&
            sample(dx - sun * 2, dy) !== T) ||
          (sample(dx, dy - 1) === T &&
            sample(dx, dy + 1) !== T &&
            sample(dx, dy + 2) !== T &&
            sample(dx - sun, dy) !== T);
        this.fb[py * SCREEN_W + px] = lit ? rim : mapInk(map, colour);
      }
    }
  }

  private votes = new Int32Array(4096);
  /** Room for so many votes, none of them cast. */
  private ballot(n: number): Int32Array {
    if (this.votes.length < n) this.votes = new Int32Array(n);
    this.votes.fill(UNCAST, 0, n);
    return this.votes;
  }

  /**
   * The commonest opaque colour in a source block, or T when too little of
   * the block is covered to be worth drawing. The coverage threshold is what
   * decides how a shrinking sprite dies: too high and line art evaporates,
   * too low and every distant creature bloats into the same blob.
   *
   * It counts every index there is. It used to count the sixteen inks alone,
   * which was all that art was made of; the sixteen-bit game's figures carry
   * blends too, and each of those that won a block left a hole in the figure.
   */
  private vote(spr: Sprite, x0: number, x1: number, y0: number, y1: number): number {
    const counts = this.tally;
    let opaque = 0;
    for (let y = y0; y < y1; y++) {
      for (let x = x0; x < x1; x++) {
        const c = spr.data[y * spr.w + x];
        if (c === T) continue;
        counts[c]++;
        opaque++;
      }
    }
    if (opaque === 0) return T;
    let best = T;
    let bestCount = 0;
    // Over the same few pixels again, which is fewer than there are colours,
    // leaving the tally clear for the next.
    for (let y = y0; y < y1; y++) {
      for (let x = x0; x < x1; x++) {
        const c = spr.data[y * spr.w + x];
        if (c === T) continue;
        const n = counts[c];
        // Of two as common, the plain ink before the blend, and of two blends
        // the one met first: their numbers go by which was wanted soonest.
        if (n > bestCount || (n === bestCount && n > 0 && c < MIX0 && c < best)) {
          bestCount = n;
          best = c;
        }
        counts[c] = 0;
      }
    }
    return opaque * 4 < (x1 - x0) * (y1 - y0) ? T : best;
  }

  /**
   * The "designed clash" pass: reduce every 8x8 cell of the region drawn so
   * far to its two most frequent colours (the cell's ink and paper). Runs on
   * the background only — sprites drawn after it are exempt, like a real
   * Spectrum game compositing software sprites over attribute-safe art.
   */
  attributePass(yTop = 0, yBottom = HUD_TOP): void {
    if (LOOK.attribute === "off") return;
    // "8x1" strips are the Timex hi-colour fiction: the clash survives as a
    // texture but stops carving the picture into 8x8 tiles.
    const cellH = LOOK.attribute === "8x1" ? 1 : 8;
    // Sized for the full table so the ULAplus ramps vote like any colour —
    // a typed array silently drops out-of-range writes, which would exempt
    // ramp pixels from the clash entirely.
    const counts = new Uint16Array(this.palette.length);
    for (let cy = yTop; cy < yBottom; cy += cellH) {
      const yEnd = Math.min(cy + cellH, yBottom);
      for (let cx = 0; cx < SCREEN_W; cx += 8) {
        counts.fill(0);
        for (let y = cy; y < yEnd; y++) {
          for (let x = cx; x < cx + 8; x++) counts[this.fb[y * SCREEN_W + x]]++;
        }
        let ink = K;
        let paper = K;
        let best = -1;
        let second = -1;
        for (let c = 0; c < counts.length; c++) {
          if (counts[c] > best) {
            second = best;
            paper = ink;
            best = counts[c];
            ink = c;
          } else if (counts[c] > second) {
            second = counts[c];
            paper = c;
          }
        }
        if (second <= 0) continue; // already one colour
        for (let y = cy; y < yEnd; y++) {
          for (let x = cx; x < cx + 8; x++) {
            const i = y * SCREEN_W + x;
            const colour = this.fb[i];
            if (colour !== ink && colour !== paper) {
              // Snap strays to the nearer survivor in RGB, not by the bright
              // bit: a bright-white pixel in a white-on-black cell must land
              // on white, and matching bright bits would send it to black.
              this.fb[i] =
                this.colourDistance(colour, ink) <= this.colourDistance(colour, paper)
                  ? ink
                  : paper;
            }
          }
        }
      }
    }
  }

  /** What a glass window was drawn over, T where there is none. */
  private under: Uint16Array | null = null;
  private glazed = false;

  /**
   * A sixteen-bit window: a gradient you can half see through, in a raised
   * frame with its corners off.
   */
  pane(x: number, y: number, w: number, h: number, glass = true): void {
    this.under ??= new Uint16Array(SCREEN_W * SCREEN_H);
    if (!this.glazed) this.under.fill(T);
    this.glazed = true;
    for (let dy = 0; dy < h; dy++) {
      const tone = PANE0 + Math.min(PANE_N - 1, Math.floor((dy / h) * PANE_N));
      for (let dx = 0; dx < w; dx++) {
        const nx = Math.min(dx, w - 1 - dx);
        const ny = Math.min(dy, h - 1 - dy);
        if (nx + ny < 2) continue;
        const at = (y + dy) * SCREEN_W + x + dx;
        const edge = Math.min(nx, ny);
        const rim = nx + ny === 2 ? 0 : edge;
        if (rim >= 2) {
          this.under[at] = glass ? this.fb[at] : T;
          this.fb[at] = tone;
        } else if (rim === 0) {
          this.fb[at] = EDGE_DARK;
        } else {
          // Lit from the top left, like everything else on such a screen.
          this.fb[at] = dy === 1 || dx === 1 ? EDGE_LIGHT : EDGE_MID;
        }
      }
    }
  }

  /** What is in the picture that can be seen through: see mist.ts. */
  private mist: Mist | null = null;
  private haunted = false;

  /** There is a ghost in this one, of this sort. */
  haunt(sort: Ghost): Mist {
    this.mist ??= new Mist();
    if (!this.haunted) this.mist.start(sort);
    this.haunted = true;
    return this.mist;
  }

  /** What is in the picture that goes about with a light of its own. */
  private readonly glows: Glow[] = [];
  /** Copies of the picture for them, kept to be used again. */
  private readonly behinds: Uint16Array[] = [];

  /**
   * A painted figure, made bigger or smaller by the nearest pixel and by nothing
   * else: no stipple close to, no vote far off, so that it is as sharp as it was
   * painted. (bx, by) is the middle of the foot of the whole cell. With `glow`
   * it lights what is round it, by as much of it as can be seen.
   */
  blitNearest(
    spr: Sprite,
    bx: number,
    by: number,
    dw: number,
    dh: number,
    depth: Float32Array | null,
    z: number,
    inks: InkMap | null,
    glow?: Omit<Glow, "at" | "whole" | "behind">,
  ): void {
    const w = Math.max(1, Math.round(dw));
    const h = Math.max(1, Math.round(dh));
    const x0 = Math.round(bx - w / 2);
    const y0 = Math.round(by - h);
    const at: number[] = [];
    let whole = 0;
    // A few hundred of its pixels say as well as all of them how much of it is hidden.
    const some = Math.max(1, Math.round(Math.sqrt((w * h) / 900)));
    for (let dy = 0; dy < h; dy++) {
      const py = y0 + dy;
      const row = Math.min(spr.h - 1, Math.floor(((dy + 0.5) * spr.h) / h)) * spr.w;
      for (let dx = 0; dx < w; dx++) {
        const colour = spr.data[row + Math.min(spr.w - 1, Math.floor(((dx + 0.5) * spr.w) / w))];
        if (colour === T) continue;
        const px = x0 + dx;
        const counts = glow !== undefined && dx % some === 0 && dy % some === 0;
        if (counts) whole++;
        if (px < 0 || px >= SCREEN_W || py < 0 || py >= HUD_TOP) continue;
        if (depth && depth[px] < z) continue;
        const i = py * SCREEN_W + px;
        if (this.groundZ && z > 0 && this.groundZ[i] < z - this.groundSlack) continue;
        this.fb[i] = inks ? inks[colour] : colour;
        if (counts) at.push(i);
      }
    }
    if (!glow || at.length === 0) return;
    const behind = (this.behinds[this.glows.length] ??= new Uint16Array(SCREEN_W * HUD_TOP));
    behind.set(this.fb.subarray(0, behind.length));
    this.glows.push({ ...glow, at, whole, behind });
  }

  /** The picture as it will be seen, four bytes a pixel. */
  resolve(out: Uint8ClampedArray): void {
    if (sixteenBit()) {
      compose(this.fb, this.palette, this.glazed ? this.under : null, this.haunted ? this.mist : null, this.glows, out);
      return;
    }
    for (let i = 0; i < this.fb.length; i++) {
      const [r, g, b] = this.palette[this.fb[i]];
      const o = i * 4;
      out[o] = r;
      out[o + 1] = g;
      out[o + 2] = b;
      out[o + 3] = 255;
    }
  }

  /** Write the framebuffer to the backing 256x192 canvas. */
  present(): void {
    this.resolve(this.image.data);
    this.ctx.putImageData(this.image, 0, 0);
  }
}
