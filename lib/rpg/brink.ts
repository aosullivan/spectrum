// What the ground is at the edge of things: water, fire, bare rock, and the
// boards of a bridge. Where they are is borders.ts; how high, terrain.ts.

import { bayer, noise, rung } from "@/lib/rpg/dither";
import { lieAt, lookAt, nearBorder, type Here, type Lie } from "@/lib/rpg/borders";
import { LIGHT_AZIMUTH, sixteenBit } from "@/lib/rpg/look";
import { BR, BW, BY, K, R, RAMP_G0, RAMP_K0, RAMP_S0, RAMP_S_N, W, Y } from "@/lib/rpg/palette";
import { hash } from "@/lib/rpg/screen";
import { TIMBER0, stone } from "@/lib/rpg/sixteen";

const mod = (v: number, n: number) => ((v % n) + n) % n;
const clamp = (v: number) => Math.max(0, Math.min(1, v));

/** Still water, which is whatever sky it lies under: the zenith at her feet, the horizon far off. */
export function stillWater(wx: number, wy: number, t: number, far: number, deep: number): number {
  const lap = noise(hash, wx + t * 5, wy * 2.4, 13) - 0.5;
  const sky = (1 - far) * 7.5 + lap * 1.5 + (deep < 1.12 ? 1.4 : 0);
  return RAMP_S0 + 1 + Math.max(0, Math.min(RAMP_S_N - 2, Math.round(sky)));
}

/** Rock that has run, `hot` being 1 at the edge of it: dark plates adrift, slowly, and the light coming up between them. */
export function molten(wx: number, wy: number, t: number, hot: number): number {
  const plate = noise(hash, wx + t * 1.6, wy - t, 17) * 0.75 + noise(hash, wx, wy + t * 2, 6) * 0.25;
  const glow = 1 - Math.abs(plate - 0.5) * 5 + Math.min(0.35, (hot - 1) * 0.5);
  return glow > 1.1 ? BY : glow > 0.8 ? Y : glow > 0.42 ? BR : glow > 0.05 ? R : RAMP_G0 + 1;
}

/** What else the painter wants to know: that this is earth or timber, and not ground with something growing on it. */
export const underfoot = { earth: false };

/** The colour of a place at the brink of something, or over it; or less than nothing if it is only ground. */
export function brink(wx: number, wy: number, footprint: number, t: number, sx: number, sy: number, far: number): number {
  underfoot.earth = false;
  if (!nearBorder(wx, wy)) return -1;
  const l = lieAt(wx, wy);
  if (l.what === null || l.free > 62) return -1;
  // The wide ones by the quick way. Only a river has a current, and boards over it.
  if (l.what === "sea") return sea(wx, wy, t, far, footprint, l, sx, sy);
  if (l.what === "gorge") return l.free > 0 ? lip(wx, wy, l, sx, sy) : gorge(wx, wy, footprint, l, sx, sy);
  if (l.what !== "river" && l.what !== "fire") return l.free > 0 ? scree(wx, wy, footprint, l, sx, sy) : rock(wx, wy, footprint, l, sx, sy);
  const h = lookAt(wx, wy);
  if (h.on && h.free > 0) {
    if (h.on.what === "bridge") return boards(h, footprint, sx, sy);
    if (h.on.what === "ford") return shallows(wx, wy, t, far, footprint, h);
    if (h.on.what === "causeway") return crust(wx, wy, t, h, sx, sy);
  }
  return h.what === "fire" ? fire(wx, wy, t, h) : river(wx, wy, t, far, footprint, h, sx, sy);
}

const earth = (level: number, sx: number, sy: number): number => {
  underfoot.earth = true;
  return rung(RAMP_G0, clamp(level), sx, sy);
};

function river(wx: number, wy: number, t: number, far: number, footprint: number, h: Readonly<Here>, sx: number, sy: number): number {
  const wet = -h.free;
  if (wet < 0) return wet > -9 ? earth(0.16 + (noise(hash, wx, wy, 7) - 0.5) * 0.3 - wet * 0.02, sx, sy) : -1;
  // It runs south, to the sea, in long threads.
  const run = noise(hash, h.along * 0.42 + t * 15, wet * 2.2 + (h.nx > 0 ? 400 : 0), 9) - 0.5;
  const eddy = noise(hash, wx + 40, wy + t * 9, 21) - 0.5;
  if (footprint < 4 && wet < 7 && noise(hash, h.along + t * 6, wet * 3, 5) > 0.55 + wet * 0.05) return BW;
  if (footprint < 2.4 && run > 0.36) return sixteenBit() ? RAMP_S0 + 6 : W;
  const sky = (1 - far) * 7 + run * 3.4 + eddy * 1.6 + (wet < 12 ? 1.3 : 0);
  return RAMP_S0 + 1 + Math.max(0, Math.min(RAMP_S_N - 2, Math.round(sky)));
}

function shallows(wx: number, wy: number, t: number, far: number, footprint: number, h: Readonly<Here>): number {
  const wet = Math.min(h.at, Math.hypot(h.on!.far.x - h.on!.near.x, h.on!.far.y - h.on!.near.y) - h.at) - 16;
  if (wet < 0) return -1;
  // Flat stones to go over by, with the water white round the upstream side of them.
  const [i, j] = [Math.floor(wx / 15), Math.floor(wy / 13)];
  const r = hash(i ^ 0x35, j);
  if (r < 620) {
    const d = Math.hypot(wx - (i + 0.35 + (r % 5) / 14) * 15, (wy - (j + 0.35 + (r % 7) / 20) * 13) * 1.2);
    const size = 3.4 + (r % 3) * 0.9;
    if (d < size) return stone(0.5 + (r % 9) / 24 - d * 0.03, Math.floor(wx), Math.floor(wy));
    if (d < size + Math.max(1.1, footprint * 0.8)) return BW;
  }
  const lap = noise(hash, wx * 1.5, wy * 0.5 + t * 14, 8) - 0.5;
  if (lap > 0.34 && footprint < 3) return BW;
  return RAMP_S0 + Math.max(3, Math.min(RAMP_S_N - 1, Math.round(4 + (1 - far) * 2 + lap * 2.4)));
}

/** Sawn boards laid across two beams. */
function boards(h: Readonly<Here>, footprint: number, sx: number, sy: number): number {
  const c = h.on!;
  const long = Math.hypot(c.far.x - c.near.x, c.far.y - c.near.y);
  if (h.at < 2 || h.at > long - 2) return -1;
  const edge = c.w - Math.abs(h.across);
  if (c.to === "waste") {
    // That one is stone, and black with it.
    const [i, j] = [Math.floor(h.at / 11), Math.floor((h.across + (Math.floor(h.at / 11) & 1) * 6) / 12)];
    const joint = mod(h.at, 11) < Math.max(0.9, footprint * 0.7) || mod(h.across + (i & 1) * 6, 12) < Math.max(0.8, footprint * 0.6);
    return stone(joint && footprint < 3 ? 0.08 : 0.3 + (hash(i, j + 60) % 100) / 480 + (edge < 3 ? 0.16 : 0), sx, sy);
  }
  const board = Math.floor(h.at / 6.5);
  const joint = mod(h.at, 6.5) < Math.max(0.9, footprint * 0.75);
  if (joint && footprint < 3.4) return earth(0.05, sx, sy);
  const worn = Math.max(0, 1 - Math.abs(h.across) / 9) * 0.14;
  return earth(0.52 + (hash(board, 71) % 100) / 330 + worn - (edge < 2.4 ? 0.22 : 0), sx, sy);
}

/** Where the fire has gone over to a skin thick enough to walk on. */
function crust(wx: number, wy: number, t: number, h: Readonly<Here>, sx: number, sy: number): number {
  const c = h.on!;
  const over = Math.min(h.at, Math.hypot(c.far.x - c.near.x, c.far.y - c.near.y) - h.at);
  if (over < 12) return -1;
  const seam = Math.abs(noise(hash, wx, wy, 13) - 0.5);
  if (seam < 0.028 + (h.free < 5 ? 0.05 : 0)) return Math.sin(t * 1.4 + wx * 0.1) > 0.2 ? BR : R;
  return stone(0.1 + noise(hash, wx + 9, wy, 6) * 0.22, sx, sy);
}

function fire(wx: number, wy: number, t: number, h: Readonly<Here>): number {
  const deep = -h.free;
  if (deep < 0) {
    if (deep < -16) return -1;
    // Baked black, and cracked, and still going in the cracks.
    const seam = Math.abs(noise(hash, wx, wy, 11) - 0.5);
    if (seam < 0.05 * (1 + deep / 16)) return Math.sin(t * 2 + wx * 0.2 + wy * 0.13) > -0.3 ? R : BR;
    return deep > -12 + noise(hash, wx, wy, 8) * 8 - 6 ? RAMP_G0 : -1;
  }
  return molten(wx, wy * 0.7 + t * 9, t, 1 + Math.min(1, deep / 16));
}

/** Shingle, and then the waves coming in over it. */
function sea(wx: number, wy: number, t: number, far: number, footprint: number, h: Readonly<Lie>, sx: number, sy: number): number {
  const out = -h.free;
  if (out < 0) {
    if (out < -46 + (noise(hash, wx, wy, 15) - 0.5) * 24) return -1;
    const wet = out > -7;
    return rung(RAMP_K0, 0.5 + (noise(hash, wx, wy, 4) - 0.5) * (footprint < 2 ? 0.5 : 0.1) + (wet ? -0.28 : 0.12), sx, sy);
  }
  const swell = noise(hash, wx, wy, 60);
  const beat = mod(out / 34 + t * 0.16 + swell * 1.7, 1);
  const breaks = clamp(1.25 - out / 150);
  if (out < 5 || beat < 0.05 + 0.12 * breaks) {
    if (footprint < 9 && noise(hash, wx + t * 3, wy, 7) < 0.3 + breaks * 0.5) return sixteenBit() || breaks > 0.4 ? BW : W;
  }
  const lap = noise(hash, wx + t * 6, wy * 1.8, 17) - 0.5;
  const sky = (1 - far) * 7 + lap * 2 + (beat < 0.4 ? 0.9 : 0) + clamp(1 - out / 70) * 1.6;
  return RAMP_S0 + 1 + Math.max(0, Math.min(RAMP_S_N - 2, Math.round(sky)));
}

const SUN_X = Math.sin(LIGHT_AZIMUTH);
const SUN_Y = Math.cos(LIGHT_AZIMUTH);
/** Far off, all rock is the colour of the air. */
const airy = (footprint: number, sx: number, sy: number) => bayer(sx, sy) < clamp((footprint - 5) / 23) * 0.8;

/** Bare rock, in slanting sheets, lit from the one side, and snow lying on what of it is high. */
function rock(wx: number, wy: number, footprint: number, h: Readonly<Lie>, sx: number, sy: number): number {
  if (airy(footprint, sx, sy)) return RAMP_S0 + 2;
  const { nx, ny, free, add: high } = h;
  const p = wx * 0.8 + wy * 0.62;
  const grain = noise(hash, p * 1.5, high * 1.3 + wy * 0.3, 7) - 0.5;
  const sheet = mod(p * 0.7 + high * 0.8 + noise(hash, wx, wy, 34) * 46, 33);
  const crack = footprint < 2.4 && (sheet < Math.max(1, footprint * 0.8) || Math.abs(noise(hash, p * 1.2, high * 0.5, 17) - 0.5) < 0.02);
  // Every shoulder of it turns a little from the next.
  const turn = (noise(hash, wx + 600, wy, 47) - 0.5) * 2.6;
  const sun = (nx * SUN_X + ny * SUN_Y) * Math.cos(turn) + (nx * SUN_Y - ny * SUN_X) * Math.sin(turn);
  let light = 0.4 + sun * 0.24 + grain * 0.22 + (sheet > 24 ? 0.12 : 0) - (crack ? 0.26 : 0);
  light *= 0.68 + 0.32 * clamp(high / 40);
  const line = 92 + (noise(hash, wx, wy + 60, 40) - 0.5) * 78 - grain * 26;
  if (high > line && !(sheet < 6 && high < line + 60)) {
    // It has blown into ribs, and there is blue in the hollows of it.
    const rib = noise(hash, p * 0.7 + high * 0.9, high * 0.4, 15) - 0.5;
    const white = 0.74 + sun * 0.34 + grain * 0.12 + rib * 0.5;
    if (!sixteenBit()) return white > 0.62 ? BW : W;
    return white > 0.7 ? BW : stone(white < 0.5 ? 0.7 : 0.86, sx, sy);
  }
  if (free > -9 && noise(hash, wx, wy, 6) > 0.6) light += 0.12;
  return stone(light, sx, sy);
}

/** What has come down off it. */
function scree(wx: number, wy: number, footprint: number, h: Readonly<Lie>, sx: number, sy: number): number {
  if (h.free > 20 || footprint > 4) return -1;
  const [i, j] = [Math.floor(wx / 7), Math.floor(wy / 7)];
  const r = hash(i, j ^ 0x91);
  if (r > 560 * (1 - h.free / 22)) return -1;
  const dx = wx - (i + 0.3 + (r % 5) / 12) * 7;
  const dy = wy - (j + 0.3 + (r % 7) / 16) * 7;
  const size = 1.4 + (r % 4) * 0.6;
  if (dx * dx + dy * dy > size * size) return -1;
  return stone(0.44 - dx * 0.07 + dy * 0.05, sx, sy);
}

function lip(wx: number, wy: number, h: Readonly<Lie>, sx: number, sy: number): number {
  if (h.free > 7 + (noise(hash, wx, wy, 9) - 0.5) * 9) return -1;
  return earth(0.62 + (noise(hash, wx, wy, 5) - 0.5) * 0.4, sx, sy);
}

/** Red earth and yellow, in the beds it was laid down in, and at the foot of it the dark. */
function gorge(wx: number, wy: number, footprint: number, h: Readonly<Lie>, sx: number, sy: number): number {
  const down = -h.add;
  const p = wx * 0.9 + wy * 0.4;
  const bed = down + (noise(hash, p, down * 0.3, 40) - 0.5) * 16;
  const sun = h.nx * SUN_X + h.ny * SUN_Y;
  const flute = noise(hash, p * 1.6, down * 0.16, 9) - 0.5;
  const dark = clamp((down - 40) / 74);
  let light = 0.52 + sun * 0.22 + flute * 0.36 + (mod(bed, 23) < 7 ? 0.17 : mod(bed, 23) > 19 ? -0.16 : 0);
  light *= 1 - dark * 0.86;
  if (down > 108) return noise(hash, wx, wy, 24) > 0.62 ? rung(RAMP_K0, 0.16, sx, sy) : K;
  if (footprint > 7 && airy(footprint, sx, sy)) return RAMP_S0 + 2;
  return sixteenBit() ? rung(TIMBER0, clamp(light), sx, sy) : light < 0.12 ? K : rung(RAMP_K0, clamp(light), sx, sy);
}
