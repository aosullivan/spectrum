// The sixteen-bit look: the same world as the console after next would draw it.
//
// The engine goes on painting palette indices, and everything that decides
// WHAT is at a pixel is untouched. What changes is what happens between two
// colours. The Spectrum looks stipple; a SNES had 32,768 colours, 256 of them
// at once, and simply used the one in between. So:
//
//  - indices past the 63 of a table are colours worked out from it: a sky with
//    a colour of its own for every line (HDMA), window gradients, and MIXES,
//    the tone halfway between two inks, which is what a figure is shaded with;
//  - `compose`, the last thing before the glass, reads the stipple still in
//    the picture as the blend it stands for, adds the glow round lamps (colour
//    maths), and rounds to five bits a gun, which is all the machine had.
//
// Nothing here runs unless `sixteenBit()` says so.

import {
  B, BC, BR, BW, BY, C, DIM0, K, PALETTE_N, R, RAMP_F0, RAMP_G0,
  RAMP_K0, RAMP_L0, RAMP_S0, RAMP_S_N, T, W, Y, type PaletteTable,
} from "@/lib/rpg/palette";
import { bayer } from "@/lib/rpg/dither";
import { lowMoon, sixteenBit } from "@/lib/rpg/look";
import type { Mist } from "@/lib/rpg/mist";
import { HORIZON, HUD_TOP, SCREEN_H, SCREEN_W } from "@/lib/rpg/size";
import { WRAITH_RGB } from "@/lib/rpg/wraith-art.generated";

/** The sky: one index, whose colour `compose` changes on every line. */
export const SKY = 64;
/** A window's own colours, top to foot: as many as five bits a gun can tell apart. */
export const PANE0 = SKY + 1;
export const PANE_N = 14;
/** Window furniture. */
export const EDGE_LIGHT = PANE0 + PANE_N;
export const EDGE_MID = EDGE_LIGHT + 1;
export const EDGE_DARK = EDGE_LIGHT + 2;
export const DROP = EDGE_LIGHT + 3;
/** The local map's flat colours, unlit and lit: its own, so that it reads the same in every land. */
const MAP0 = DROP + 1;
const MAP_RGB = {
  open: [[52, 72, 60], [92, 122, 78]],
  wood: [[20, 44, 44], [30, 70, 54]],
  snow: [[112, 122, 156], [164, 178, 208]],
  sand: [[140, 88, 84], [214, 158, 104]],
  water: [[34, 48, 116], [48, 84, 176]],
  lava: [[132, 44, 24], [208, 76, 20]],
  track: [[138, 108, 72], [218, 178, 112]],
  wall: [[132, 128, 140], [196, 192, 200]],
  ley: [[32, 124, 140], [64, 216, 232]],
} as const;
type MapGround = keyof typeof MAP_RGB;
export const MAP = Object.fromEntries(
  (Object.keys(MAP_RGB) as MapGround[]).map((k, i) => [k, [MAP0 + i * 2, MAP0 + i * 2 + 1] as const]),
) as Readonly<Record<MapGround, readonly [number, number]>>;
/** Standing stones: grey, out of nobody's ladder, from shadow to the edge the light is on. */
export const STONE0 = MAP0 + Object.keys(MAP_RGB).length * 2;
const STONE_SUN = [[34, 32, 50], [60, 60, 80], [90, 92, 108], [124, 126, 136], [162, 160, 160], [204, 196, 182], [248, 230, 194]] as const;
const STONE_MOON = [[14, 16, 32], [26, 32, 56], [46, 54, 86], [70, 82, 118], [104, 118, 154], [146, 162, 198], [202, 216, 242]] as const;
export const STONE_N = STONE_SUN.length;
/** Shadow to sunlit edge. The Spectrum has no grey ladder, only its whites. */
const SPECTRUM = [K, DIM0 + W, DIM0 + W, W, W, BW, BW] as const;

/** A tone of stone, 0 to 1, with a short seam between one and the next. */
export function stone(level: number, sx: number, sy: number): number {
  const l = Math.max(0, Math.min(0.9999, level)) * (STONE_N - 1);
  const i = Math.floor(l);
  const step = bayer(sx, sy) < (l - i - 0.5) / 0.7 + 0.5 ? i + 1 : i;
  return sixteenBit() ? STONE0 + step : SPECTRUM[step];
}

/**
 * What the mage wears, in colours nothing else has, so that he is the same man
 * in every land: five tones of cloak, four of what is under it, three of trim,
 * two of leather.
 */
export const CLOAK0 = STONE0 + STONE_N;
export const UNDER0 = CLOAK0 + 5;
export const TRIM0 = UNDER0 + 4;
export const HIDE0 = TRIM0 + 3;
const HERO_RGB = [
  "131237", "22255f", "35408f", "5068bd", "86a4e0",
  "5c6488", "98a2c0", "d0d6e6", "fbfaf4",
  "8a5320", "d8983a", "ffdf86",
  "4c2a22", "9a6238",
] as const;
/**
 * Timber, thatch, bark and trodden earth: brown in every land, whatever colour
 * the ground is there. Everywhere else it is the ground's own ladder that does.
 */
export const TIMBER0 = CLOAK0 + HERO_RGB.length;
const TIMBER_SUN = [[30, 18, 38], [62, 36, 48], [98, 58, 50], [138, 88, 58], [180, 126, 74], [222, 174, 104], [252, 226, 160]] as const;
const TIMBER_MOON = [[14, 14, 32], [28, 30, 54], [46, 48, 78], [68, 72, 106], [98, 106, 140], [140, 152, 182], [198, 210, 230]] as const;
export const TIMBER_N = TIMBER_SUN.length;
/** Heather, dark to light. */
export const HEATH0 = TIMBER0 + TIMBER_N;
const HEATH_SUN = [[36, 28, 68], [66, 46, 98], [108, 68, 128], [158, 98, 156], [212, 148, 188]] as const;
const HEATH_MOON = [[18, 18, 44], [34, 32, 74], [58, 52, 108], [90, 82, 146], [140, 134, 192]] as const;
export const HEATH_N = HEATH_SUN.length;
/** The cliff: pale rock, plum where the sun is off it and cream where it is on. */
export const CHALK0 = HEATH0 + HEATH_N;
const CHALK_SUN = [[44, 28, 66], [84, 54, 96], [128, 86, 116], [176, 124, 124], [216, 166, 138], [244, 210, 166], [254, 240, 206]] as const;
const CHALK_MOON = [[18, 20, 46], [36, 40, 76], [62, 68, 110], [94, 104, 146], [132, 146, 184], [176, 190, 220], [222, 232, 250]] as const;
export const CHALK_N = CHALK_SUN.length;
/** What the wraith was painted in, dark to light: the same everywhere, since it goes about in its own light. */
export const WRAITH0 = CHALK0 + CHALK_N;
export const WRAITH_N = WRAITH_RGB.length;
export const MIX0 = WRAITH0 + WRAITH_N;
/**
 * As many colours as there can be, and the places for mixes among them: every
 * one after the fixed ones but T. That is twice what the machine had, but they
 * are for the whole game. No one place comes near to showing 256 of them.
 */
export const INKS = 512;
const MIXES = INKS - MIX0 - 1;
const mixInkAt = (i: number) => (MIX0 + i < T ? MIX0 + i : MIX0 + i + 1);
const mixOfInk = (ink: number) => (ink < T ? ink - MIX0 : ink - MIX0 - 1);

// ------------------------------------------------------------------- mixes

/** What an ink becomes, for each of the 63. */
export type InkMap = Uint8Array | Uint16Array;

const mixA: number[] = [];
const mixB: number[] = [];
const mixT: number[] = [];
const mixOf = new Map<number, number>();

/**
 * The colour halfway between two inks, as an index of its own, or `t` of the
 * way to the second. There is room for MIXES of them and no more, so ask for
 * the tone wanted in one step and not by way of others.
 */
export function mixInk(a: number, b: number, t = 0.5): number {
  if (a === b) return a;
  if (a === T || b === T) return a;
  const key = t === 0.5 ? Math.min(a, b) * INKS + Math.max(a, b) : (Math.round(t * 64) * INKS + a) * INKS + b;
  const hit = mixOf.get(key);
  if (hit !== undefined) return hit;
  if (mixA.length >= MIXES) {
    // No room. Whatever there already is that looks most like it.
    let best = b;
    let least = Infinity;
    for (let i = 1; i < INKS; i++) {
      if ((i >= SKY && i < MIX0) || i === T) continue;
      let off = 0;
      for (let c = 0; c < 3; c++) off += (RGB[i * 3 + c] - RGB[a * 3 + c] * (1 - t) - RGB[b * 3 + c] * t) ** 2;
      if (off < least) [best, least] = [i, off];
    }
    mixOf.set(key, best);
    return best;
  }
  const at = mixInkAt(mixA.length);
  mixA.push(a);
  mixB.push(b);
  mixT.push(t);
  mixOf.set(key, at);
  return at;
}

/** How many of the places for mixes are taken, and how many there are. */
export const mixesUsed = (): readonly [number, number] => [mixA.length, MIXES];

/** Put an ink through a map made for the 63: a mix goes through by halves. */
export function mapInk(map: InkMap, ink: number): number {
  if (ink < MIX0) return ink < map.length ? map[ink] : ink;
  const i = mixOfInk(ink);
  return i < mixA.length ? mixInk(mapInk(map, mixA[i]), mapInk(map, mixB[i]), mixT[i]) : ink;
}

/**
 * Between two tones `f` of the way: the first, the one between, or the second.
 * Flat areas with clean edges, as sprites on that machine were drawn, and no
 * stipple anywhere.
 */
export function between(a: number, b: number, f: number): number {
  return f < 0.34 ? a : f < 0.67 ? mixInk(a, b) : b;
}

// ----------------------------------------------------------------- colours

const RGB = new Float32Array(INKS * 3);
/** What the sky's one index is worth on each line. */
const SKY_LINES = new Float32Array(HORIZON * 3);

const set = (i: number, r: number, g: number, b: number) => {
  RGB[i * 3] = r;
  RGB[i * 3 + 1] = g;
  RGB[i * 3 + 2] = b;
};
const blend = (into: number, a: number, b: number, t: number) => {
  for (let c = 0; c < 3; c++) RGB[into * 3 + c] = RGB[a * 3 + c] * (1 - t) + RGB[b * 3 + c] * t;
};

/** Pull colour away from grey and lift the middle: cartridge colour. */
function richer(palette: PaletteTable, i: number): void {
  const [r, g, b] = palette[i];
  const grey = r * 0.3 + g * 0.59 + b * 0.11;
  const lift = (v: number) => {
    const full = Math.max(0, Math.min(255, grey + (v - grey) * 1.14)) / 255;
    return 255 * Math.pow(full, 0.86);
  };
  set(i, lift(r), lift(g), lift(b));
}

function loadColours(palette: PaletteTable): void {
  for (let i = 0; i < PALETTE_N; i++) richer(palette, i);
  for (let y = 0; y < HORIZON; y++) {
    const l = Math.pow(y / (HORIZON - 1), 1.05) * (RAMP_S_N - 1);
    const i = Math.min(RAMP_S_N - 2, Math.floor(l));
    blend(SKY, RAMP_S0 + i, RAMP_S0 + i + 1, l - i);
    for (let c = 0; c < 3; c++) SKY_LINES[y * 3 + c] = RGB[SKY * 3 + c];
  }
  for (let y = 0; y < PANE_N; y++) {
    const t = y / (PANE_N - 1);
    set(PANE0 + y, 46 - 28 * t, 52 - 38 * t, 132 - 72 * t);
  }
  set(EDGE_LIGHT, 248, 244, 232);
  set(EDGE_MID, 160, 164, 208);
  set(EDGE_DARK, 66, 66, 120);
  set(DROP, 10, 8, 32);
  for (const k of Object.keys(MAP_RGB) as MapGround[]) {
    MAP[k].forEach((at, i) => {
      const [r, g, b] = MAP_RGB[k][i];
      set(at, r, g, b);
    });
  }
  HERO_RGB.forEach((hex, i) => {
    // By moonlight everything he has on goes a little blue, and he is lit less.
    const part = (at: number) => parseInt(hex.slice(at, at + 2), 16);
    const night = lowMoon();
    set(CLOAK0 + i, part(0) * (night ? 0.7 : 1), part(2) * (night ? 0.78 : 1), Math.min(255, part(4) * (night ? 0.96 : 1)));
  });
  const lay = (from: number, tones: ReadonlyArray<readonly [number, number, number]>) =>
    tones.forEach(([r, g, b], i) => set(from + i, r, g, b));
  lay(STONE0, lowMoon() ? STONE_MOON : STONE_SUN);
  lay(TIMBER0, lowMoon() ? TIMBER_MOON : TIMBER_SUN);
  lay(HEATH0, lowMoon() ? HEATH_MOON : HEATH_SUN);
  lay(CHALK0, lowMoon() ? CHALK_MOON : CHALK_SUN);
  WRAITH_RGB.forEach((hex, i) => {
    const c = parseInt(hex, 16);
    set(WRAITH0 + i, c >> 16, (c >> 8) & 255, c & 255);
  });
  for (let i = 0; i < mixA.length; i++) blend(mixInkAt(i), mixA[i], mixB[i], mixT[i]);
}

// ------------------------------------------------------- stipple into blend

/** Which colours are the two halves of one stipple: a square of them, and SELF the step down its middle. */
const SELF = INKS + 1;
const KIN: Uint8Array = (() => {
  const kin = new Uint8Array(INKS * INKS);
  const pair = (a: number, b: number) => {
    kin[a * INKS + b] = 1;
    kin[b * INKS + a] = 1;
  };
  for (const [base, n] of [[RAMP_G0, 11], [RAMP_S0, 7], [RAMP_K0, 7], [RAMP_F0, 7], [RAMP_L0, 7], [STONE0, STONE_N], [TIMBER0, TIMBER_N], [HEATH0, HEATH_N], [CHALK0, CHALK_N]]) {
    for (let i = 0; i < n; i++) {
      kin[(base + i) * SELF] = 1;
      if (i > 0) pair(base + i - 1, base + i);
    }
  }
  // Where one thing growing gives way to another, and where it all goes into the air.
  for (let i = 0; i < 7; i++) {
    for (const other of [RAMP_F0 + i, TIMBER0 + i, HEATH0 + Math.min(HEATH_N - 1, i)]) pair(RAMP_G0 + i, other);
    pair(RAMP_G0 + i, RAMP_S0 + 2);
    pair(HEATH0 + Math.min(HEATH_N - 1, i), RAMP_S0 + 2);
    pair(RAMP_F0 + i, RAMP_S0 + 2);
  }
  // Lamplight and firelight, which are laid over a wall through the stipple.
  const heat = [K, DIM0 + R, DIM0 + Y, Y, BY];
  for (let i = 0; i < heat.length; i++) {
    kin[heat[i] * SELF] = 1;
    if (i > 0) pair(heat[i - 1], heat[i]);
  }
  for (let i = 0; i < 7; i++) pair(DIM0 + Y, RAMP_K0 + i);
  for (let i = 3; i < 7; i++) pair(Y, RAMP_K0 + i);
  pair(DIM0 + R, RAMP_K0);
  pair(DIM0 + B, K);
  pair(R, BR);
  pair(R, Y);
  return kin;
})();

const washes = new Map<string, Uint16Array>();
/**
 * A run of `n` tones with a colour through it: limewash, tile, slate. `strong`
 * for half of each and not a quarter. Next to each other they blend as the run
 * they were made from does.
 */
export function washed(base: number, n: number, wash: number, strong = false): Uint16Array {
  const key = `${base},${n},${wash},${strong}`;
  let run = washes.get(key);
  if (!run) {
    run = Uint16Array.from({ length: n }, (_, i) => mixInk(base + i, wash, strong ? 0.5 : 0.25));
    washes.set(key, kindred(run));
  }
  return run;
}
/** Say that tones next to each other in a run are two halves of one stipple. */
export function kindred(run: Uint16Array): Uint16Array {
  for (let i = 0; i < run.length; i++) {
    KIN[run[i] * SELF] = 1;
    if (i > 0) KIN[run[i] * INKS + run[i - 1]] = KIN[run[i - 1] * INKS + run[i]] = 1;
  }
  return run;
}

/**
 * Weights over five pixels that make any pattern four wide come out even: the
 * stipple repeats every eight, but nearly all of it is in the four.
 */
const TAP = [1, 2, 2, 2, 1];

// ------------------------------------------------ light that something carries

/** Something in the picture that gives off a warm light, and where on the glass that falls. */
export interface Glow {
  /** The middle of it, and where on the ground it stands. */
  x: number;
  y: number;
  footY: number;
  /** How far it reaches round the middle; how far over the ground, across and up the picture. */
  reach: number;
  poolX: number;
  poolY: number;
  power: number;
  /** Some of the pixels it was drawn in, and how many of those there would be if nothing hid it. */
  at: number[];
  whole: number;
  /** The picture as it was then. What has changed since is nearer than it is, and has its back to the light. */
  behind: Uint16Array;
}

/** The colour of its light. Only laid on by adding, as a lamp's is, it turns heather pink. */
const WARM = [1.75, 0.98, 0.34] as const;
const warmth = new Float32Array(SCREEN_W * HUD_TOP);

/** Lay the light of each of them, by as much of it as nothing has been drawn in front of. */
function gatherWarmth(fb: Uint16Array, glows: readonly Glow[]): boolean {
  let any = false;
  for (const g of glows) {
    let shows = 0;
    for (const i of g.at) if (fb[i] === g.behind[i]) shows++;
    const power = g.power * Math.min(1, shows / Math.max(1, g.whole));
    if (power < 0.02) continue;
    if (!any) warmth.fill(0);
    any = true;
    const x0 = Math.max(0, Math.floor(g.x - Math.max(g.reach, g.poolX)));
    const x1 = Math.min(SCREEN_W - 1, Math.ceil(g.x + Math.max(g.reach, g.poolX)));
    const y0 = Math.max(0, Math.floor(Math.min(g.y - g.reach, g.footY - g.poolY)));
    const y1 = Math.min(HUD_TOP - 1, Math.ceil(Math.max(g.y + g.reach, g.footY + g.poolY)));
    for (let y = y0; y <= y1; y++) {
      for (let x = x0; x <= x1; x++) {
        const i = y * SCREEN_W + x;
        if (fb[i] !== g.behind[i]) continue;
        const near = Math.max(0, 1 - ((x - g.x) ** 2 + (y - g.y) ** 2) / g.reach ** 2);
        const pool = Math.max(0, 1 - ((x - g.x) / g.poolX) ** 2 - ((y - g.footY) / g.poolY) ** 2);
        warmth[i] += power * Math.max(0.6 * near * near, pool * pool);
      }
    }
  }
  return any;
}
/** How much of it each ink takes. There is not much in the sky for it to fall on, and it is not lit by itself. */
const TAKES = Float32Array.from({ length: INKS }, (_, c) => (c === SKY ? 0.3 : c >= WRAITH0 && c < MIX0 ? 0 : 0.82));

// ------------------------------------------------------------------- lamps

const CELL = 8;
const GW = SCREEN_W / CELL;
const GH = HUD_TOP / CELL;
const glow = new Float32Array(GW * GH * 3);
const spread = new Float32Array(GW * GH * 3);

/** What gives off light, and how much of a cell it must fill to count. */
const LAMP = new Float32Array(INKS);
LAMP[BC] = 1;
LAMP[C] = 0.6;
LAMP[Y] = 0.7;
LAMP[BY] = 1;
LAMP[BR] = 0.5;
LAMP[RAMP_L0 + 5] = 0.6;
LAMP[RAMP_L0 + 6] = 1;

/** Pools of light round whatever is alight, by adding, as colour maths did. */
function gatherGlow(fb: Uint16Array): boolean {
  glow.fill(0);
  let any = false;
  for (let gy = 0; gy < GH; gy++) {
    for (let gx = 0; gx < GW; gx++) {
      let r = 0, g = 0, b = 0, n = 0;
      for (let y = gy * CELL; y < (gy + 1) * CELL; y++) {
        for (let x = gx * CELL; x < (gx + 1) * CELL; x++) {
          const c = fb[y * SCREEN_W + x];
          const l = LAMP[c];
          if (l === 0) continue;
          n += l;
          r += RGB[c * 3] * l;
          g += RGB[c * 3 + 1] * l;
          b += RGB[c * 3 + 2] * l;
        }
      }
      // A lit edge is a line and does not shine; a lamp fills its cell.
      const full = n / (CELL * CELL) - 0.17;
      if (full <= 0) continue;
      any = true;
      const k = Math.min(0.5, full) / n;
      const at = (gy * GW + gx) * 3;
      glow[at] = r * k;
      glow[at + 1] = g * k;
      glow[at + 2] = b * k;
    }
  }
  if (!any) return false;
  for (let pass = 0; pass < 2; pass++) {
    spread.set(glow);
    for (let gy = 0; gy < GH; gy++) {
      for (let gx = 0; gx < GW; gx++) {
        for (let c = 0; c < 3; c++) {
          let sum = 0;
          for (let dy = -1; dy <= 1; dy++) {
            for (let dx = -1; dx <= 1; dx++) {
              const x = Math.max(0, Math.min(GW - 1, gx + dx));
              const y = Math.max(0, Math.min(GH - 1, gy + dy));
              sum += spread[(y * GW + x) * 3 + c] * (dx === 0 ? 2 : 1) * (dy === 0 ? 2 : 1);
            }
          }
          glow[(gy * GW + gx) * 3 + c] = sum / 16;
        }
      }
    }
  }
  return true;
}

/** One pixel, while something is laid over it. */
const seen = new Float32Array(3);

/** Five bits a gun. */
const FIVE = Uint8Array.from({ length: 512 }, (_, v) => {
  const five = Math.min(31, Math.round((v * 31) / 255));
  return Math.round((five * 255) / 31);
});

/**
 * The finished picture. `under` is what lies beneath a window, where there is
 * one: windows let a third of it through. `mist` is what there is to be laid
 * over it that can be seen through, and `glows` what is going about with a light.
 */
export function compose(
  fb: Uint16Array,
  palette: PaletteTable,
  under: Uint16Array | null,
  mist: Mist | null,
  glows: readonly Glow[],
  out: Uint8ClampedArray,
): void {
  loadColours(palette);
  mist?.settle(fb, under);
  const lit = gatherGlow(fb);
  const warm = glows.length > 0 && gatherWarmth(fb, glows);
  for (let y = 0; y < SCREEN_H; y++) {
    const view = y < HUD_TOP;
    if (y < HORIZON) for (let c = 0; c < 3; c++) RGB[SKY * 3 + c] = SKY_LINES[y * 3 + c];
    for (let x = 0; x < SCREEN_W; x++) {
      const i = y * SCREEN_W + x;
      const c = fb[i];
      let r = RGB[c * 3];
      let g = RGB[c * 3 + 1];
      let b = RGB[c * 3 + 2];
      if (view && KIN[c * SELF] === 1) {
        // Nothing round it but itself is the common case, and costs nothing.
        const inner = x > 1 && x < SCREEN_W - 2 && y > 1 && y < HUD_TOP - 2;
        if (!inner || fb[i - 1] !== c || fb[i + 1] !== c || fb[i - SCREEN_W] !== c || fb[i + SCREEN_W] !== c) {
          let sr = 0, sg = 0, sb = 0, n = 0;
          const row = c * INKS;
          for (let dy = -2; dy <= 2; dy++) {
            if (!inner && (y + dy < 0 || y + dy >= HUD_TOP)) continue;
            const at = i + dy * SCREEN_W;
            const wy = TAP[dy + 2];
            for (let dx = -2; dx <= 2; dx++) {
              if (!inner && (x + dx < 0 || x + dx >= SCREEN_W)) continue;
              const o = fb[at + dx];
              if (KIN[row + o] === 0) continue;
              const w = wy * TAP[dx + 2];
              sr += RGB[o * 3] * w;
              sg += RGB[o * 3 + 1] * w;
              sb += RGB[o * 3 + 2] * w;
              n += w;
            }
          }
          r = sr / n;
          g = sg / n;
          b = sb / n;
        }
      }
      if (under && c >= PANE0 && c < PANE0 + PANE_N && under[i] !== T) {
        const u = under[i] * 3;
        seen[0] = RGB[u];
        seen[1] = RGB[u + 1];
        seen[2] = RGB[u + 2];
        if (mist?.over(i)) mist.lay(i, RGB, seen);
        r = r * 0.72 + seen[0] * 0.28;
        g = g * 0.72 + seen[1] * 0.28;
        b = b * 0.72 + seen[2] * 0.28;
      } else if (lit && view && c < PANE0) {
        const fx = Math.max(0, Math.min(GW - 1.001, (x - 3.5) / CELL));
        const fy = Math.max(0, Math.min(GH - 1.001, (y - 3.5) / CELL));
        const gx = fx | 0;
        const gy = fy | 0;
        const tx = fx - gx;
        const ty = fy - gy;
        const a = (gy * GW + gx) * 3;
        const d = a + GW * 3;
        const w0 = (1 - tx) * (1 - ty);
        const w1 = tx * (1 - ty);
        const w2 = (1 - tx) * ty;
        const w3 = tx * ty;
        r += glow[a] * w0 + glow[a + 3] * w1 + glow[d] * w2 + glow[d + 3] * w3;
        g += glow[a + 1] * w0 + glow[a + 4] * w1 + glow[d + 1] * w2 + glow[d + 4] * w3;
        b += glow[a + 2] * w0 + glow[a + 5] * w1 + glow[d + 2] * w2 + glow[d + 5] * w3;
      }
      if (warm && view && warmth[i] > 0 && TAKES[c] > 0) {
        const w = Math.min(1, warmth[i]) * TAKES[c];
        // No brighter than its red can go, or on sunlit grass it is yellow.
        const l = Math.min(150, 52 + r * 0.36 + g * 0.6 + b * 0.16);
        r = Math.min(255, r + (l * WARM[0] - r) * w);
        g = Math.min(255, g + (l * WARM[1] - g) * w);
        b = Math.min(255, b + (l * WARM[2] - b) * w);
      }
      if (mist?.over(i) && (c < PANE0 || c >= PANE0 + PANE_N)) {
        seen[0] = r;
        seen[1] = g;
        seen[2] = b;
        mist.lay(i, RGB, seen);
        r = seen[0];
        g = seen[1];
        b = seen[2];
      }
      const o = i * 4;
      out[o] = FIVE[r | 0];
      out[o + 1] = FIVE[g | 0];
      out[o + 2] = FIVE[b | 0];
      out[o + 3] = 255;
    }
  }
}
