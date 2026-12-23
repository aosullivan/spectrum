// The players: what turns a score into something to listen to.
//
// Each part of a tune is a line of notes for one instrument, and the whole of
// it is played into a loop when it is first wanted, the way that console would
// have done it: single cycles of a waveform read round and round at the pitch
// of the note, eight voices or so, all of it through one soft echo. `play` has
// no browser in sight; sound.ts does the rest.

import type { Part, Struck, Tune, Voice } from "@/lib/rpg/notation";
import { dice } from "@/lib/rpg/sampled";

/** The console ran its sound at this rate, and half the character is in that. */
export const MUSIC_RATE = 32000;

// -------------------------------------------------------------- instruments

interface Tone {
  /** How strong each overtone is, by its number and its pitch. */
  over: (n: number, hz: number) => number;
  /** The same for the first moment, if it starts brighter than it goes on. */
  first?: (n: number, hz: number) => number;
  /** How fast that brightness goes, and how fast the note itself does. */
  dims?: number;
  dies?: number;
  attack: number;
  release: number;
  /** Players a hair apart: how far, as a part of the pitch. */
  wide?: number;
  vibrato?: number;
  breath?: number;
}
/** A hump in the spectrum that stays put as the note moves, as a throat's does. */
const hump = (hz: number, at: number, wide: number) => Math.exp(-(((hz - at) / wide) ** 2));

const TONES: Record<Exclude<Voice, "timpani" | "drum" | "snare" | "cymbal" | "bell">, Tone> = {
  flute: { over: (n) => [0, 1, 0.34, 0.16, 0.05, 0.02][n] ?? 0, attack: 0.05, release: 0.12, vibrato: 0.006, breath: 0.05 },
  oboe: { over: (n, hz) => 0.25 / n + hump(hz, 1300, 700) * 0.7, attack: 0.03, release: 0.1, vibrato: 0.005 },
  horn: { over: (n, hz) => (1 / n) * Math.exp(-hz / 900), attack: 0.06, release: 0.16, wide: 0.0016 },
  brass: {
    over: (n, hz) => (1 / n ** 0.7) * Math.exp(-hz / 1700),
    first: (n, hz) => (1 / n ** 0.4) * Math.exp(-hz / 2600),
    dims: 7,
    attack: 0.022,
    release: 0.09,
    wide: 0.0014,
    vibrato: 0.004,
  },
  strings: { over: (n, hz) => (1 / n) * Math.exp(-hz / 3200), attack: 0.07, release: 0.2, wide: 0.0042, vibrato: 0.004 },
  lute: {
    over: (n) => 1 / n ** 1.7,
    first: (n) => 1 / n ** 0.8,
    dims: 10,
    dies: 3.4,
    attack: 0.002,
    release: 0.12,
  },
  reed: { over: (n, hz) => 0.4 / n + hump(hz, 480, 260) * 0.9, attack: 0.028, release: 0.08, vibrato: 0.003 },
  // Pipes, not a voice: only the octaves and the fifths of it, and it neither swells nor sways.
  organ: { over: (n) => [0, 1, 0.8, 0.42, 0.5, 0, 0.24, 0, 0.3][n] ?? 0, attack: 0.03, release: 0.22, wide: 0.0012 },
  choir: {
    over: (n, hz) => (0.35 / n) * Math.exp(-hz / 700) + (hump(hz, 640, 230) + hump(hz, 1080, 220) * 0.5 + hump(hz, 2600, 400) * 0.09) / n ** 0.3,
    attack: 0.3,
    release: 0.45,
    wide: 0.005,
    vibrato: 0.005,
  },
  harp: {
    over: (n) => 1 / n ** 2.6,
    first: (n) => 1 / n ** 1.2,
    dims: 7,
    dies: 2.3,
    attack: 0.002,
    release: 0.3,
  },
  bass: { over: (n, hz) => (1 / n) * Math.exp(-hz / 420), first: (n, hz) => (1 / n) * Math.exp(-hz / 1100), dims: 9, dies: 0.5, attack: 0.012, release: 0.08 },
};

/** How loud a tune is on the whole, under everything that happens over it, and at its loudest. */
const LOUD = 0.04;
const PEAK = 0.26;

const CYCLE = 1024;
const TOP = MUSIC_RATE * 0.36;
const SINE = Float32Array.from({ length: CYCLE + 1 }, (_, i) => Math.sin((i / CYCLE) * Math.PI * 2));
const cycles = new Map<string, Float32Array>();

/** One cycle of an instrument at a pitch, and nothing in it too high to play. */
function cycleOf(say: string, over: Tone["over"], key: number): Float32Array {
  const id = `${say}${key}`;
  const hit = cycles.get(id);
  if (hit) return hit;
  const hz = pitch(key);
  const out = new Float32Array(CYCLE + 1);
  let power = 0;
  for (let n = 1; n <= 40 && n * hz < TOP; n++) {
    const v = over(n, n * hz);
    if (v < 0.002) continue;
    power += (v * v) / 2;
    for (let i = 0; i <= CYCLE; i++) out[i] += v * SINE[(i * n) % CYCLE];
  }
  // As loud as one another, so a part's volume means the same for them all.
  const even = 0.35 / Math.sqrt(power || 1);
  for (let i = 0; i <= CYCLE; i++) out[i] *= even;
  cycles.set(id, out);
  return out;
}
const pitch = (key: number) => 440 * 2 ** ((key - 69) / 12);
const read = (w: Float32Array, phase: number) => {
  const p = (phase - Math.floor(phase)) * CYCLE;
  const i = p | 0;
  return w[i] + (w[i + 1] - w[i]) * (p - i);
};

type Sides = readonly [Float32Array<ArrayBuffer>, Float32Array<ArrayBuffer>];

/**
 * One note, from sample `start`, wrapping past the end of the loop on to its
 * beginning, which is all that is needed for it to have no seam.
 */
function sound(out: Sides, start: number, part: Part, n: Struck, hold: number, seed: number): void {
  const size = out[0].length;
  const { say } = part;
  const left = Math.sqrt(0.5 - part.pan / 2) * part.vol * n.vol;
  const right = Math.sqrt(0.5 + part.pan / 2) * part.vol * n.vol;
  const put = (i: number, v: number) => {
    const at = (start + i) % size;
    out[0][at] += v * left;
    out[1][at] += v * right;
  };
  const roll = dice(seed * 7919 + 13);
  const dt = 1 / MUSIC_RATE;

  if (say === "drum") {
    // A skin and a hand: the low ones are the flat of it, the high ones the fingers.
    const count = Math.ceil(0.4 * MUSIC_RATE);
    const hz = pitch(n.key);
    const slap = Math.min(1, Math.max(0, (n.key - 40) / 30));
    let phase = 0;
    let low = 0;
    for (let i = 0; i < count; i++) {
      const t = i * dt;
      phase += hz * (1 + 0.35 * Math.exp(-t * 60)) * dt;
      low += (roll() - low) * (0.15 + slap * 0.5);
      const skin = Math.sin(phase * 6.2832) * Math.exp(-t * (11 + slap * 16)) * (1 - slap * 0.45);
      const hand = low * Math.exp(-t * 70) * (0.5 + slap * 0.6);
      put(i, (skin + hand) * 0.8 * Math.min(1, (count - i) / 400));
    }
    return;
  }

  if (say === "timpani" || say === "snare" || say === "cymbal") {
    const swell = say === "cymbal" && n.len > 1 ? hold : 0;
    const count = Math.ceil((say === "timpani" ? 1.1 : say === "snare" ? 0.24 : swell + 1.5) * MUSIC_RATE);
    const hz = pitch(n.key + 12);
    let low = 0;
    let slow = 0;
    let phase = 0;
    for (let i = 0; i < count; i++) {
      const t = i * dt;
      const ends = Math.min(1, (count - i) / 400);
      if (say === "timpani") {
        phase += hz * (1 + 0.5 * Math.exp(-t * 45)) * dt;
        low += (roll() - low) * 0.12;
        put(i, ends * (Math.sin(phase * 6.2832) * Math.exp(-t * 4.2) + Math.sin(phase * 9.42) * 0.3 * Math.exp(-t * 9) + low * 1.2 * Math.exp(-t * 60)) * 0.62);
        continue;
      }
      const r = roll();
      low += (r - low) * 0.62;
      slow += (low - slow) * (say === "snare" ? 0.12 : 0.45);
      if (say === "snare") {
        phase += 196 * dt;
        put(i, ends * ((low - slow) * Math.exp(-t * 21) * 0.62 + Math.sin(phase * 6.2832) * Math.exp(-t * 34) * 0.5));
      } else {
        const env = t < swell ? (t / swell) ** 3 : Math.exp(-(t - swell) * 3.4);
        put(i, ends * (low - slow) * env);
      }
    }
    return;
  }

  const hz = pitch(n.key);
  if (say === "bell") {
    // Struck glass: a second tone bends the first, less and less.
    const count = Math.ceil(2.2 * MUSIC_RATE);
    let a = 0;
    let b = 0;
    let ring = 0.42;
    let edge = 0.24;
    for (let i = 0; i < count; i++) {
      a += hz * dt;
      b += hz * 3.5 * dt;
      ring *= 0.99992;
      edge *= 0.99972;
      const v = read(SINE, a + read(SINE, b) * edge) + read(SINE, a * 2) * 0.12;
      put(i, v * ring * Math.min(1, i / 50) * Math.min(1, (count - i) / 4000));
    }
    return;
  }

  const tone = TONES[say];
  const main = cycleOf(say, tone.over, n.key);
  const first = tone.first ? cycleOf(`${say}!`, tone.first, n.key) : null;
  // Short notes are bowed short: the attack is never most of the note.
  const attack = Math.min(tone.attack, hold * 0.35);
  const count = Math.ceil((hold + tone.release) * MUSIC_RATE);
  const players = tone.wide ? [1, 1 + tone.wide, 1 - tone.wide] : [1];
  const each = 1 / Math.sqrt(players.length);
  const phase = players.map((_, i) => i * 0.37);
  let bright = first ? 1 : 0;
  let body = 1;
  let low = 0;
  const dim = Math.exp(-(tone.dims ?? 0) * dt);
  const die = Math.exp(-(tone.dies ?? 0) * dt);
  for (let i = 0; i < count; i++) {
    const t = i * dt;
    // It takes a player a moment to settle into a note before it sways.
    const sway = tone.vibrato && t > 0.18 ? 1 + read(SINE, t * 5.4) * tone.vibrato * Math.min(1, (t - 0.18) * 3) : 1;
    let v = 0;
    for (let p = 0; p < players.length; p++) {
      phase[p] += hz * players[p] * sway * dt;
      const m = read(main, phase[p]);
      v += first ? m + (read(first, phase[p]) - m) * bright : m;
    }
    v *= each;
    bright *= dim;
    body *= die;
    if (tone.breath) {
      low += (roll() - low) * 0.3;
      v += low * tone.breath;
    }
    const up = t < attack ? t / attack : 1;
    const down = t > hold ? (1 - (t - hold) / tone.release) ** 2 : 1;
    put(i, v * up * down * body);
  }
}

/** How much to do before stopping for breath, in samples. */
const BREATH = 60000;

/** The echo, sent round twice so that the loop opens on its own last tail. */
function* echo(dry: Sides, delay: number): Generator<void, void> {
  const size = dry[0].length;
  const lines = [new Float32Array(delay), new Float32Array(delay)];
  const dull = [0, 0];
  const wet = [new Float32Array(size), new Float32Array(size)];
  let at = 0;
  for (let i = 0; i < size * 2; i++) {
    if (i % BREATH === 0) yield;
    const k = i % size;
    const back = [lines[0][at], lines[1][at]];
    for (let c = 0; c < 2; c++) {
      dull[c] += (back[c] - dull[c]) * 0.36;
      wet[c][k] = dull[c];
      // What comes back on one side goes out again on the other.
      lines[1 - c][at] = dry[1 - c][k] + dull[c] * 0.4;
    }
    at = (at + 1) % delay;
  }
  for (let c = 0; c < 2; c++) {
    yield;
    for (let k = 0; k < size; k++) dry[c][k] += wet[c][k] * 0.3;
  }
}

/**
 * Play a tune into a loop, left and right. It takes the better part of a second,
 * so it stops for breath between notes, and the caller says when to go on.
 */
export function* play(tune: Tune, only?: number): Generator<void, Sides> {
  const beat = 60 / tune.pace;
  const size = Math.round(tune.bars * tune.beats * beat * MUSIC_RATE);
  const out: Sides = [new Float32Array(size), new Float32Array(size)];
  for (const [p, part] of tune.parts.entries()) {
    if (only !== undefined && p !== only) continue;
    for (const [i, n] of part.notes.entries()) {
      // Let go a little before the next, or a line has no tonguing in it.
      const hold = n.len * beat * (n.len > 0.9 ? 0.95 : 0.88);
      sound(out, Math.round(n.at * beat * MUSIC_RATE), part, n, hold, p * 131 + i);
      yield;
    }
  }
  yield* echo(out, Math.round(tune.echo * beat * MUSIC_RATE));
  if (only !== undefined) return out;
  let peak = 0;
  let sum = 0;
  for (const side of out) {
    yield;
    for (const v of side) {
      sum += v * v;
      if (v > peak) peak = v;
      else if (-v > peak) peak = -v;
    }
  }
  const gain = Math.min(LOUD / Math.sqrt(sum / size / 2), PEAK / peak);
  for (const side of out) {
    yield;
    for (let i = 0; i < size; i++) side[i] *= gain;
  }
  return out;
}
