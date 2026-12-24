// Sound, as the 128K's AY-3-8912 would make it.
//
// The chip has three square-wave channels and one noise source, sixteen
// logarithmic volume steps, and a program that pokes its registers fifty times
// a second. So an effect here is a little program: for frame n, what are the
// pitch, the noise and the volume of each channel? `render` runs one into
// samples with no browser in sight; SoundPlayer is the only part that needs one.

import { MUSIC_RATE, play } from "@/lib/rpg/music";
import { renderSampled } from "@/lib/rpg/sampled";
import { TUNES, type TuneId } from "@/lib/rpg/tunes";
import { CRY_NAMES, chipCry, isCry, renderCry, type Cry } from "@/lib/rpg/voices";

/** What the game can ask to be heard. */
export type Cue =
  | "bolt"
  | "hit"
  | "doorOpen"
  | "doorShut"
  | "talk"
  | "page"
  | "take"
  | "bless"
  // A level come to.
  | "level"
  | "map"
  | "stairs"
  // Off the ground, and on it again.
  | "leap"
  | "land"
  // Fighting.
  | "warn"
  | "swing"
  | "slam"
  | "orb"
  | "block"
  | "vanish"
  | "dry"
  | "hurt"
  | "fall"
  | "roar"
  | "flame"
  // A charge come to the full, and let go.
  | "ready"
  | "strike"
  // A barrel going up, a heart, and a gate that will not open.
  | "burst"
  | "heart"
  | "coins"
  | "barred"
  // Scrolls: finding one, and each of the four being read.
  | "scroll"
  | "nova"
  | "ward"
  | "hush"
  | "mend"
  // A hand on a rope, a crystal waking, a rock let go of, something taking hold of her, and shaking it off.
  | "rope"
  | "wake"
  | "heave"
  | "grab"
  | "loose"
  // A lamp taking light, and one being put out.
  | "lamp"
  | "snuff";

/** What is going on all the time behind that. */
export type Air = "wind" | "night" | "fire" | "hall" | "cave" | "sky";

/**
 * What goes on for as long as the mage does it: being under way, which has no
 * feet in it to hear, and gathering lightning.
 */
export type Motion = "glide" | "storm";

type Sound = Cue | Cry | Air | Motion;

/** One channel for one fiftieth of a second. Zero hertz or noise is off. */
interface Voice {
  hz?: number;
  noise?: number;
  vol: number;
}
export interface Program {
  frames: number;
  /** How loud its loudest moment is, of 1. */
  gain: number;
  at: (n: number) => readonly Voice[];
}

const CLOCK = 1773400 / 16;
const FRAME = 1 / 50;
/** The chip's volume steps are about three decibels apart. */
const LEVEL = Array.from({ length: 16 }, (_, v) => (v === 0 ? 0 : 10 ** ((v - 15) * 0.15)));

const note = (semitones: number) => 220 * 2 ** (semitones / 12);
const fade = (n: number, from: number, rate: number) => Math.max(0, from - n * rate);

/** Notes one after another on a channel, each struck and let ring. */
function tune(n: number, notes: readonly number[], each: number, from: number, rate: number): Voice {
  const i = Math.min(notes.length - 1, Math.floor(n / each));
  return { hz: note(notes[i]), vol: fade(n - i * each, from, rate) };
}

const CUES: Record<Cue, Program> = {
  // A crack, then the channel falling away through two octaves.
  bolt: {
    frames: 15,
    gain: 0.3,
    at: (n) => [
      { hz: 1900 * 0.8 ** n + (n & 1) * 90, vol: fade(n, 14, 1) },
      { hz: 950 * 0.82 ** n, vol: fade(n, 11, 1) },
      { noise: 2 + n, vol: fade(n, 13, 2) },
    ],
  },
  hit: {
    frames: 9,
    gain: 0.34,
    at: (n) => [
      { hz: 210 - n * 16, vol: fade(n, 14, 1.7) },
      { noise: 12 + n, vol: fade(n, 14, 1.8) },
    ],
  },
  // Dry hinges: short complaints, each a little higher.
  doorOpen: {
    frames: 24,
    gain: 0.2,
    at: (n) => {
      const on = [1, 1, 1, 0, 1, 1, 0][n % 7];
      return [
        { hz: 95 + n * 4.5 + (n % 3) * 22, vol: on * Math.min(11, 4 + n * 0.6) * (n > 19 ? 0.5 : 1) },
        { noise: 20, vol: n < 3 ? 11 - n * 3 : on * 4 },
      ];
    },
  },
  doorShut: {
    frames: 14,
    gain: 0.36,
    at: (n) => [
      { hz: 92 - n * 4, vol: fade(n, 15, 1.3) },
      { noise: 26, vol: fade(n, 13, 1.9) },
      { hz: 610, vol: n === 3 || n === 5 ? 8 : 0 },
    ],
  },
  talk: { frames: 9, gain: 0.18, at: (n) => [tune(n, [7, 12, 10], 3, 11, 1.5)] },
  page: { frames: 5, gain: 0.15, at: (n) => [{ hz: note(12), vol: fade(n, 10, 2.2) }] },
  // Four notes up, the last one held over its fifth.
  take: {
    frames: 40,
    gain: 0.28,
    at: (n) => [
      tune(n, [3, 7, 10, 15], 5, 13, n < 15 ? 1 : 0.5),
      n < 15 ? { vol: 0 } : { hz: note(22) + Math.sin(n) * 4, vol: fade(n - 15, 10, 0.42) },
      n < 15 ? { vol: 0 } : { hz: note(3), vol: fade(n - 15, 9, 0.38) },
    ],
  },
  bless: {
    frames: 90,
    gain: 0.28,
    at: (n) => [
      tune(n, [0, 7, 12, 16, 19, 24], 8, 12, n < 40 ? 0.6 : 0.24),
      { hz: note(n < 24 ? 0 : 7) + Math.sin(n * 0.7) * 2, vol: Math.min(9, n * 0.4) * Math.min(1, (90 - n) / 40) },
      { hz: note(-12), vol: Math.min(10, n * 0.5) * Math.min(1, (90 - n) / 40) },
    ],
  },
  // Up, and up again, and then all of it at once.
  level: {
    frames: 74,
    gain: 0.32,
    at: (n) => [
      tune(n, [0, 4, 7, 12, 7, 12, 16, 24], 4, 14, n < 32 ? 1 : 0.32),
      n < 32 ? { hz: note(n < 16 ? 0 : 5), vol: 7 } : { hz: note(16) + Math.sin(n) * 3, vol: fade(n - 32, 11, 0.27) },
      n < 32 ? { vol: 0 } : { hz: note(0), vol: fade(n - 32, 11, 0.26) },
    ],
  },
  map: {
    frames: 8,
    gain: 0.16,
    at: (n) => [{ noise: 6 + n * 2, vol: fade(n, 9, 1.2) }, { hz: note(n < 3 ? 3 : 10), vol: fade(n, 8, 1) }],
  },
  stairs: {
    frames: 30,
    gain: 0.24,
    at: (n) => [
      { hz: 110 + Math.floor(n / 6) * 14, vol: fade(n % 6, 11, 2.6) },
      { noise: 18, vol: fade(n % 6, 9, 3) },
    ],
  },
  // Something is about to happen. Short, high and always the same, because
  // it is the sound she dodges by.
  warn: { frames: 9, gain: 0.26, at: (n) => [{ hz: 700 + n * 95, vol: n % 3 === 2 ? 0 : 13 }] },
  swing: { frames: 8, gain: 0.24, at: (n) => [{ noise: 3 + n * 2, vol: fade(n, 13, 1.7) }] },
  slam: {
    frames: 20,
    gain: 0.42,
    at: (n) => [{ hz: Math.max(34, 130 - n * 9), vol: fade(n, 15, 0.8) }, { noise: 20 + (n >> 1), vol: fade(n, 15, 1) }],
  },
  orb: {
    frames: 18,
    gain: 0.24,
    at: (n) => [{ hz: 520 - n * 17 + Math.sin(n * 1.9) * 40, vol: fade(n, 12, 0.6) }, { hz: 347 - n * 11, vol: fade(n, 9, 0.5) }],
  },
  block: { frames: 10, gain: 0.3, at: (n) => [{ hz: 2350, vol: fade(n, 14, 1.5) }, { hz: 3170, vol: fade(n, 11, 1.4) }] },
  vanish: { frames: 14, gain: 0.2, at: (n) => [{ hz: 300 * 1.13 ** n, vol: fade(n, 11, 0.8) }, { noise: 8 - n / 3, vol: fade(n, 7, 0.6) }] },
  ready: { frames: 9, gain: 0.24, at: (n) => [tune(n, [24, 31], 3, 13, 1.3)] },
  // A bolt that has been saved up for: the same crack, and the ground answering.
  strike: {
    frames: 40,
    gain: 0.5,
    at: (n) => [
      { hz: 1900 * 0.87 ** n + (n & 1) * 160, vol: fade(n, 15, 0.45) },
      { hz: Math.max(34, 300 * 0.9 ** n), vol: fade(n, 15, 0.36) },
      { noise: Math.min(31, 1 + n), vol: fade(n, 15, 0.42) },
    ],
  },
  burst: {
    frames: 30,
    gain: 0.42,
    at: (n) => [
      { hz: Math.max(32, 170 * 0.9 ** n), vol: fade(n, 15, 0.5) },
      { noise: Math.min(31, 7 + n * 2), vol: fade(n, 15, 0.5) },
      // Staves, coming down.
      { noise: 3 + (n % 5), vol: n > 9 && n % 4 === 0 ? fade(n, 15, 0.45) : 0 },
    ],
  },
  heart: { frames: 14, gain: 0.24, at: (n) => [tune(n, [15, 22], 4, 13, 1.1), { hz: note(3), vol: fade(n, 8, 0.7) }] },
  // Two or three of them, one on another.
  coins: {
    frames: 13,
    gain: 0.2,
    at: (n) => [tune(n, [31, 36, 34, 38], 3, 11, 1.6), { hz: note(43), vol: n % 3 === 0 ? fade(n, 8, 0.6) : 0 }],
  },
  barred: {
    frames: 20,
    gain: 0.3,
    at: (n) => {
      const k = n % 9;
      return [{ hz: 92 - k * 5, vol: fade(k, 14, 2.2) }, { noise: 24, vol: fade(k, 11, 3) }];
    },
  },
  leap: { frames: 11, gain: 0.2, at: (n) => [{ hz: 190 * 1.07 ** n, vol: fade(n, 9, 0.9) }, { noise: Math.max(3, 13 - n), vol: fade(n, 10, 1) }] },
  land: { frames: 7, gain: 0.24, at: (n) => [{ hz: 120 * 0.86 ** n, vol: fade(n, 12, 2) }, { noise: 20 + n, vol: fade(n, 9, 1.8) }] },
  rope: { frames: 9, gain: 0.16, at: (n) => [{ noise: 10 + n * 2, vol: n % 3 === 2 ? 0 : fade(n, 10, 1.1) }, { hz: 130 + n * 9, vol: fade(n, 6, 0.9) }] },
  wake: {
    frames: 60,
    gain: 0.28,
    at: (n) => [
      tune(n, [12, 19, 24, 28, 31, 36], 5, 12, n < 28 ? 0.9 : 0.36),
      { hz: note(0) + Math.sin(n * 0.8) * 3, vol: Math.min(9, n * 0.5) * Math.min(1, (60 - n) / 30) },
      { hz: note(7), vol: Math.min(8, n * 0.3) * Math.min(1, (60 - n) / 30) },
    ],
  },
  heave: { frames: 16, gain: 0.3, at: (n) => [{ noise: 26 - n, vol: fade(n, 13, 0.8) }, { hz: 70 + n * 9, vol: fade(n, 12, 0.7) }] },
  grab: { frames: 22, gain: 0.36, at: (n) => [{ hz: 240 * 0.92 ** n + (n & 1) * 24, vol: fade(n, 14, 0.6) }, { noise: 8 + n, vol: fade(n, 13, 0.6) }] },
  loose: { frames: 12, gain: 0.3, at: (n) => [tune(n, [7, 14, 19], 3, 13, 1.2), { noise: 4 + n, vol: fade(n, 11, 1) }] },
  lamp: { frames: 20, gain: 0.26, at: (n) => [tune(n, [12, 16, 24], 4, 12, 0.9), { noise: Math.max(2, 14 - n), vol: fade(n, 10, 1) }] },
  snuff: { frames: 18, gain: 0.28, at: (n) => [{ hz: 420 * 0.88 ** n, vol: fade(n, 11, 0.9) }, { noise: 4 + n, vol: fade(n, 13, 0.8) }] },
  scroll: { frames: 16, gain: 0.24, at: (n) => [tune(n, [12, 19, 24], 3, 13, 1.1), { noise: 5 + (n >> 1), vol: fade(n, 8, 1.2) }] },
  // The great ones. The blast is the only thing on the moor as loud as the wyrm.
  nova: {
    frames: 62,
    gain: 0.5,
    at: (n) => [
      { hz: Math.max(30, 210 * 0.93 ** n + (n & 1) * 18), vol: fade(n, 15, 0.26) },
      { hz: 1900 * 0.9 ** n + (n % 3) * 90, vol: fade(n, 14, 0.5) },
      { noise: Math.min(31, 3 + n), vol: fade(n, 15, 0.27) },
    ],
  },
  ward: {
    frames: 36,
    gain: 0.26,
    at: (n) => [
      tune(n, [0, 7, 12, 19], 4, 12, n < 16 ? 1 : 0.5),
      { hz: note(-12) + Math.sin(n * 0.9) * 3, vol: Math.min(11, n) * Math.min(1, (36 - n) / 14) },
    ],
  },
  hush: {
    frames: 44,
    gain: 0.26,
    at: (n) => [
      { hz: 2600 * 0.965 ** n, vol: fade(n, 13, 0.3) },
      { hz: 2600 * 1.335 * 0.965 ** n, vol: fade(n, 11, 0.3) },
      { noise: 1 + n / 9, vol: fade(n, 9, 0.35) },
    ],
  },
  mend: {
    frames: 48,
    gain: 0.27,
    at: (n) => [
      tune(n, [3, 7, 10, 15, 19, 22], 5, 13, n < 25 ? 0.8 : 0.45),
      { hz: note(n < 20 ? -9 : -2), vol: Math.min(9, n * 0.5) * Math.min(1, (48 - n) / 20) },
    ],
  },
  // The wyrm. As low as the chip goes, with a rasp over it.
  roar: {
    frames: 52,
    gain: 0.46,
    at: (n) => {
      const swell = Math.min(1, n / 9) * Math.min(1, (52 - n) / 18);
      return [
        { hz: 58 + Math.sin(n * 0.12) * 26 + (n % 3) * 7, vol: Math.round(15 * swell) },
        { hz: 87 + Math.sin(n * 0.12) * 34 + (n % 2) * 9, vol: Math.round(13 * swell) },
        { noise: 24 + (n % 4) * 2, vol: Math.round(11 * swell) },
      ];
    },
  },
  flame: {
    frames: 50,
    gain: 0.4,
    at: (n) => [
      { noise: 6 + ((n * 7) % 9), vol: Math.round(14 * Math.min(1, n / 5) * Math.min(1, (50 - n) / 10)) },
      { hz: 46 + ((n * 5) % 7) * 4, vol: Math.round(9 * Math.min(1, (50 - n) / 10)) },
    ],
  },
  dry: { frames: 5, gain: 0.16, at: (n) => [{ hz: 130 - n * 9, vol: fade(n, 10, 2) }] },
  hurt: {
    frames: 16,
    gain: 0.4,
    at: (n) => [{ hz: 380 - n * 19 + (n & 1) * 45, vol: fade(n, 15, 0.9) }, { noise: 9 + n, vol: fade(n, 13, 1.6) }],
  },
  fall: {
    frames: 80,
    gain: 0.34,
    at: (n) => [
      tune(n, [12, 8, 5, 1, -4], 11, 13, n < 44 ? 0.8 : 0.36),
      { hz: note(-16) + Math.sin(n) * 2, vol: Math.min(10, n * 0.4) * Math.min(1, (80 - n) / 30) },
      { noise: 26, vol: fade(n, 12, 0.7) },
    ],
  },
};

/** Deterministic, so a loop sounds the same every time and can be tested. */
const chance = (n: number, salt: number) => {
  const v = Math.sin(n * 127.1 + salt * 311.7) * 43758.5453;
  return v - Math.floor(v);
};

const LOOP = 400; // eight seconds
/** Rises and falls that come back to where they began when the loop does. */
const swell = (n: number, turns: number, phase = 0) =>
  0.5 + 0.5 * Math.sin((n / LOOP) * Math.PI * 2 * turns + phase);

const AIRS: Record<Air | Motion, Program> = {
  // Never the same from one fiftieth to the next, over a hum that is.
  storm: {
    frames: 100,
    gain: 0.2,
    at: (n) => [
      { noise: 1 + chance(n, 21) * 7, vol: 9 + chance(n, 22) * 6 },
      { hz: 96 + (n & 1) * 14, vol: 12 },
      { hz: 900 + chance(n, 23) * 2600, vol: chance(n, 24) > 0.6 ? 12 : 0 },
    ],
  },
  // Cloth and air, with nothing in it that repeats often enough to be a pace.
  // The volume never steps; how fast he is going is the player's business.
  glide: {
    frames: LOOP,
    gain: 0.07,
    at: (n) => [
      { noise: 10 + swell(n, 2) * 7, vol: 12 },
      { noise: 24 + swell(n, 3, 2) * 6, vol: 11 },
    ],
  },
  wind: {
    frames: LOOP,
    gain: 0.016,
    at: (n) => [
      { noise: 14 + swell(n, 3) * 10, vol: 9 + swell(n, 2, 1) * 2 + swell(n, 5) },
      { hz: 0, vol: 0 },
    ],
  },
  night: {
    frames: LOOP,
    gain: 0.016,
    at: (n) => {
      // The same wind lower down, and crickets answering across the lane.
      const chirp = n % 50 < 12 && n % 4 < 2 && chance(Math.floor(n / 50), 3) > 0.35;
      const far = (n + 23) % 80 < 9 && n % 3 === 0;
      return [
        { noise: 24 + swell(n, 2) * 6, vol: 9 + swell(n, 3, 2) * 2 },
        { hz: 3900, vol: chirp ? 5 : 0 },
        { hz: 4400, vol: far ? 3 : 0 },
      ];
    },
  },
  fire: {
    frames: LOOP,
    gain: 0.055,
    at: (n) => [
      { noise: 28, vol: 5 + chance(n >> 2, 1) * 2 },
      { noise: 3, vol: chance(n, 7) > 0.94 ? 8 + chance(n, 9) * 5 : 0 },
    ],
  },
  hall: {
    frames: LOOP,
    gain: 0.02,
    at: (n) => [
      { hz: 55, vol: 5 + swell(n, 2) * 3 },
      { hz: 55.5 * 1.5, vol: 2 + swell(n, 3, 1) * 3 },
      { noise: 30, vol: 2 + swell(n, 1) * 3 },
    ],
  },
  // Under the ground: something turning over a long way down, and a drip.
  cave: {
    frames: LOOP,
    gain: 0.022,
    at: (n) => [
      { hz: 41, vol: 7 + swell(n, 2) * 4 },
      { noise: 31, vol: 5 + swell(n, 3, 1) * 4 },
      { hz: 1240 - (n % 90) * 60, vol: n % 90 < 3 && chance(Math.floor(n / 90), 5) > 0.5 ? 6 : 0 },
    ],
  },
  // A chord that nobody is playing, very high up.
  sky: {
    frames: LOOP,
    gain: 0.014,
    at: (n) => [
      { hz: 660, vol: 3 + swell(n, 2) * 6 },
      { hz: 990, vol: 2 + swell(n, 3, 2) * 6 },
      { noise: 9, vol: 3 + swell(n, 1, 1) * 4 },
    ],
  },
};

export const CUE_NAMES = Object.keys(CUES) as Cue[];
export const AIR_NAMES = Object.keys(AIRS) as (Air | Motion)[];

/** Run a program through the chip. */
export function render(name: Sound, rate: number): Float32Array<ArrayBuffer> {
  const program = isCry(name) ? chipCry(name) : name in CUES ? CUES[name as Cue] : AIRS[name as Air | Motion];
  const out = new Float32Array(Math.ceil(program.frames * FRAME * rate));
  const phase = [0, 0, 0];
  // A seventeen-bit shift register, as on the chip, one per voice that wants it.
  const shift = [1, 0x1a5a5, 0x0f0f1];
  const tick = [0, 0, 0];
  let frame = -1;
  let voices: { step: number; noise: number; level: number }[] = [];
  for (let i = 0; i < out.length; i++) {
    const n = Math.min(program.frames - 1, Math.floor(i / rate / FRAME));
    if (n !== frame) {
      frame = n;
      voices = program.at(n).map((v) => {
        // Pitch lands on the chip's own divider, which is why it is never quite in tune.
        const period = v.hz ? Math.max(1, Math.min(4095, Math.round(CLOCK / v.hz))) : 0;
        return {
          step: period ? CLOCK / period / rate : 0,
          noise: v.noise ? CLOCK / 2 / Math.max(1, Math.min(31, Math.round(v.noise))) / rate : 0,
          level: LEVEL[Math.max(0, Math.min(15, Math.round(v.vol)))],
        };
      });
    }
    let sum = 0;
    for (let c = 0; c < voices.length; c++) {
      const v = voices[c];
      if (v.level === 0) continue;
      let high = 1;
      if (v.step > 0) {
        phase[c] = (phase[c] + v.step) % 1;
        high = phase[c] < 0.5 ? 1 : -1;
      }
      if (v.noise > 0) {
        // Averaged over the sample, or the fast hiss folds back as a whistle.
        tick[c] += v.noise;
        let total = 0;
        let count = 0;
        while (tick[c] >= 1) {
          tick[c] -= 1;
          const bit = (shift[c] ^ (shift[c] >> 3)) & 1;
          shift[c] = (shift[c] >> 1) | (bit << 16);
          total += shift[c] & 1 ? 1 : -1;
          count++;
        }
        high = count > 0 ? total / count : shift[c] & 1 ? 1 : -1;
      }
      if (v.step === 0 && v.noise === 0) continue;
      sum += high * v.level;
    }
    out[i] = sum / 3;
  }
  // The chip's volume steps are steep, so what a program adds up to says little
  // about how loud it comes out. Each is brought to the level it asks for.
  let peak = 0;
  for (const v of out) peak = Math.max(peak, Math.abs(v));
  if (peak > 0) for (let i = 0; i < out.length; i++) out[i] *= program.gain / peak;
  // Take the click off the very end.
  if (!(name in AIRS)) {
    const tail = Math.min(out.length, Math.floor(rate * 0.004));
    for (let i = 0; i < tail; i++) out[out.length - 1 - i] *= i / tail;
  }
  return out;
}

const VOLUME = 0.8;
/** How many tunes to keep once they have been made. */
const SHELF = 6;
/** No more voices than this at once, and how much of the music is left under one. */
const CROWD = 3;
const STANDS_BACK = 0.6;

/**
 * Plays cues and holds the air. Browsers only allow sound after a key or a
 * click, so make one and call `wake` from the handler of the first of those.
 */
export class SoundPlayer {
  private ctx: AudioContext | null = null;
  private out: GainNode | null = null;
  private readonly made = new Map<string, AudioBuffer>();
  /** Which machine is making the noise: the chip here, or sampled.ts. */
  private sampled = false;
  private echo: GainNode | null = null;
  private air: { name: Air; node: AudioBufferSourceNode; gain: GainNode } | null = null;
  private readonly going = new Map<Motion, { node: AudioBufferSourceNode; gain: GainNode }>();
  /** Where voices go, so that a crowd of them is held down together. */
  private voices: DynamicsCompressorNode | null = null;
  /** What the music goes through, to stand back while something is speaking. */
  private under: GainNode | null = null;
  /** When each voice now sounding will be done. */
  private talking: number[] = [];
  /** `from` is when it would have begun, had it begun at the beginning. */
  private music: { tune: TuneId; level: number; from: number; node: AudioBufferSourceNode; gain: GainNode } | null = null;
  /** Those that have been made, the last used last, and how far into each it had got. */
  private readonly loops = new Map<TuneId, AudioBuffer>();
  private readonly left = new Map<TuneId, number>();
  /** A tune part way through being made, and which it is. */
  private making: { tune: TuneId; steps: ReturnType<typeof play> } | null = null;
  /** How many of the voices have been made ready, and how often it has been asked for. */
  private rehearsed = 0;
  private asked = 0;
  private quiet = false;
  private closed = false;

  get muted(): boolean {
    return this.quiet;
  }

  get playing(): boolean {
    return this.ctx?.state === "running";
  }

  wake(): void {
    if (this.closed) return;
    if (!this.ctx) {
      this.ctx = new AudioContext();
      this.out = this.ctx.createGain();
      this.out.gain.value = this.quiet ? 0 : VOLUME;
      this.out.connect(this.ctx.destination);
      // The sixteen-bit machine's echo: a tail that loses its top each time
      // round. Only cues go to it. On a background, which never stops, it
      // would be nothing but more background.
      this.echo = this.ctx.createGain();
      this.echo.gain.value = 0.34;
      const delay = this.ctx.createDelay(1);
      delay.delayTime.value = 0.16;
      const dull = this.ctx.createBiquadFilter();
      dull.type = "lowpass";
      dull.frequency.value = 2400;
      const again = this.ctx.createGain();
      again.gain.value = 0.42;
      this.echo.connect(delay).connect(dull).connect(this.out);
      dull.connect(again).connect(delay);
      this.voices = this.ctx.createDynamicsCompressor();
      this.voices.threshold.value = -9;
      this.voices.knee.value = 6;
      this.voices.ratio.value = 6;
      this.voices.attack.value = 0.004;
      this.voices.release.value = 0.12;
      // It lifts whatever it is given by what it expects to take off it. Not here.
      const level = this.ctx.createGain();
      level.gain.value = 0.72;
      this.voices.connect(level).connect(this.out);
      // Less of the echo than a blow gets, or it says everything twice.
      const some = this.ctx.createGain();
      some.gain.value = 0.35;
      level.connect(some).connect(this.echo);
      this.under = this.ctx.createGain();
      this.under.connect(this.out);
    }
    // Not only "suspended": some browsers call it "interrupted" when the sound is taken off
    // them, as by headphones going to another machine, and that is not woken by itself.
    if (this.ctx.state !== "running" && !document.hidden) void this.ctx.resume();
  }

  /** Nothing should go on playing in a tab nobody is looking at. */
  rest(): void {
    if (this.ctx?.state === "running") void this.ctx.suspend();
  }

  toggle(): boolean {
    this.quiet = !this.quiet;
    if (this.ctx && this.out) {
      this.out.gain.setTargetAtTime(this.quiet ? 0 : VOLUME, this.ctx.currentTime, 0.02);
    }
    return this.quiet;
  }

  private buffer(name: Sound): AudioBuffer | null {
    if (!this.ctx) return null;
    const key = `${this.sampled}|${name}`;
    let hit = this.made.get(key);
    if (!hit) {
      const rate = this.ctx.sampleRate;
      const data = !this.sampled ? render(name, rate) : isCry(name) ? renderCry(name, rate) : renderSampled(name, rate);
      hit = this.ctx.createBuffer(1, data.length, this.ctx.sampleRate);
      hit.copyToChannel(data, 0);
      this.made.set(key, hit);
    }
    return hit;
  }

  /** Once through: `level` of 1, from -1 on the left to 1, and this much higher. */
  play(name: Cue | Cry, level = 1, side = 0, pitch = 1): void {
    if (this.quiet || !this.ctx || !this.out || this.ctx.state !== "running") return;
    const voice = isCry(name);
    const now = this.ctx.currentTime;
    if (voice) {
      // Three at a time can be told apart. More is a din.
      this.talking = this.talking.filter((until) => until > now);
      if (this.talking.length >= CROWD) return;
    }
    const node = this.ctx.createBufferSource();
    node.buffer = this.buffer(name);
    node.playbackRate.value = pitch;
    let from: AudioNode = node;
    if (level !== 1 || side !== 0) {
      const gain = this.ctx.createGain();
      gain.gain.value = level;
      const pan = this.ctx.createStereoPanner();
      pan.pan.value = Math.max(-1, Math.min(1, side));
      from = node.connect(gain).connect(pan);
    }
    if (voice && this.sampled && this.voices && this.under) {
      from.connect(this.voices);
      const long = node.buffer!.duration / pitch;
      const until = Math.max(now + long, ...this.talking);
      this.talking.push(now + long);
      const { gain } = this.under;
      gain.cancelScheduledValues(now);
      gain.setTargetAtTime(STANDS_BACK, now, 0.05);
      gain.setTargetAtTime(1, until, 0.3);
    } else {
      from.connect(this.out);
      if (this.sampled && this.echo) from.connect(this.echo);
    }
    node.start();
  }

  /**
   * Make one more of the voices, if any are still to be made. They take longer
   * than a frame can spare in the middle of a fight, so it is done beforehand,
   * a little at a time. Asked every frame.
   */
  rehearse(): void {
    if (!this.ctx || !this.sampled || this.ctx.state !== "running" || ++this.asked % 6 !== 0) return;
    const next = CRY_NAMES[this.rehearsed];
    if (!next) return;
    this.rehearsed++;
    this.buffer(next);
  }

  /** Change machines. Whatever is sounding all the time starts again on the new one. */
  setSampled(on: boolean): void {
    if (on === this.sampled) return;
    this.sampled = on;
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    for (const held of [this.air, ...this.going.values()]) {
      held?.gain.gain.setTargetAtTime(0, now, 0.08);
      held?.node.stop(now + 0.6);
    }
    this.air = null;
    this.going.clear();
  }

  /** Cross to another place's background; the same one again does nothing. */
  setAir(name: Air): void {
    if (!this.ctx || !this.out || this.air?.name === name) return;
    const now = this.ctx.currentTime;
    if (this.air) {
      this.air.gain.gain.setTargetAtTime(0, now, 0.25);
      this.air.node.stop(now + 1.5);
    }
    const gain = this.ctx.createGain();
    gain.gain.value = 0;
    gain.gain.setTargetAtTime(1, now, 0.4);
    const node = this.ctx.createBufferSource();
    node.buffer = this.buffer(name);
    node.loop = true;
    node.connect(gain).connect(this.out);
    node.start();
    this.air = { name, node, gain };
  }

  /**
   * Keep this tune going, or none. Asked every frame, because making one takes
   * longer than a frame has: each time it is asked it does a little more. What
   * is playing goes on until there is something to put in its place, and one
   * that was broken off goes on from there. `soon` is worth making ready.
   */
  setTune(tune: TuneId | null, level = 1, fade = 0.2, soon: readonly TuneId[] = []): void {
    if (!this.ctx || !this.out) return;
    const now = this.ctx.currentTime;
    if (tune === null) {
      this.hush(now, 0.2);
      return;
    }
    if (this.music?.tune === tune) {
      if (this.music.level !== level) this.music.gain.gain.setTargetAtTime(level, now, 0.3);
      this.music.level = level;
      const next = soon.find((t) => !this.loops.has(t));
      if (next) this.compose(next, 1.5, soon);
      return;
    }
    const loop = this.loops.get(tune);
    if (!loop) {
      this.compose(tune, 4);
      return;
    }
    this.hush(now, fade);
    this.loops.delete(tune);
    this.loops.set(tune, loop);
    const gain = this.ctx.createGain();
    gain.gain.value = 0;
    gain.gain.setTargetAtTime(level, now, fade / 2);
    const node = this.ctx.createBufferSource();
    node.buffer = loop;
    node.loop = true;
    node.connect(gain).connect(this.under ?? this.out);
    // What comes in suddenly comes in at its beginning.
    const at = fade < 0.2 ? 0 : (this.left.get(tune) ?? 0);
    node.start(now, at);
    this.music = { tune, level, from: now - at, node, gain };
  }

  /** How many times this one has been all the way through, if it is what is playing. */
  rounds(tune: TuneId): number {
    if (!this.ctx || this.music?.tune !== tune || !this.music.node.buffer) return 0;
    return Math.floor((this.ctx.currentTime - this.music.from) / this.music.node.buffer.duration);
  }

  /** Let what is playing die away. */
  private hush(now: number, fade: number): void {
    if (!this.music) return;
    const { tune, node, gain, from } = this.music;
    gain.gain.setTargetAtTime(0, now, fade);
    node.stop(now + fade * 6 + 0.2);
    this.left.set(tune, node.buffer ? (now - from) % node.buffer.duration : 0);
    this.music = null;
  }

  private compose(tune: TuneId, ms: number, keep: readonly TuneId[] = []): void {
    if (this.making?.tune !== tune) this.making = { tune, steps: play(TUNES[tune]) };
    const until = performance.now() + ms;
    while (performance.now() < until) {
      const step = this.making.steps.next();
      if (!step.done) continue;
      const loop = this.ctx!.createBuffer(2, step.value[0].length, MUSIC_RATE);
      step.value.forEach((side, c) => loop.copyToChannel(side, c));
      this.loops.set(tune, loop);
      this.making = null;
      // Each is some ten megabytes, so the one longest out of use makes way.
      for (const old of this.loops.keys()) {
        if (this.loops.size <= SHELF) break;
        if (old !== this.music?.tune && old !== tune && !keep.includes(old)) this.loops.delete(old);
      }
      return;
    }
  }

  /** How hard he is doing one of the things that go on: 0 not at all, to 1. */
  setMotion(name: Motion, level: number): void {
    if (!this.ctx || !this.out) return;
    let held = this.going.get(name);
    if (!held) {
      // Made the first time it is asked about and not the first time it is
      // wanted: that takes long enough to feel, and he would be under fire.
      const gain = this.ctx.createGain();
      gain.gain.value = 0;
      const node = this.ctx.createBufferSource();
      node.buffer = this.buffer(name);
      node.loop = true;
      node.connect(gain).connect(this.out);
      node.start();
      this.going.set(name, (held = { node, gain }));
    }
    held.gain.gain.setTargetAtTime(level, this.ctx.currentTime, name === "storm" ? 0.03 : 0.12);
    // What gathers climbs as it gathers, so that how full it is can be heard.
    if (name === "storm" && level > 0) held.node.playbackRate.value = 0.55 + level * 0.75;
  }

  close(): void {
    this.closed = true;
    void this.ctx?.close();
    this.ctx = null;
    this.out = null;
    this.echo = this.voices = this.under = null;
    this.air = null;
    this.going.clear();
    this.music = null;
  }
}
