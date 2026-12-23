// Sound for the sixteen-bit look.
//
// That console did not make tones, it played back very short recordings:
// a single cycle of a string, a pluck, a breath, looped and shaped by an
// envelope, smoothed on the way out by a filter that took the top off
// everything, and sent through an echo. The instruments here are drawn rather
// than recorded, but they are put together the same way. The echo belongs to
// the player (sound.ts); what is rendered here is dry.

import type { Air, Cue, Motion } from "@/lib/rpg/sound";

type Timbre = "harp" | "string" | "bell" | "flute" | "drum" | "breath";

interface Note {
  /** Seconds in, and how long until it is let go. */
  at?: number;
  len: number;
  say: Timbre;
  /** Pitch, and the pitch it slides to. For breath, how bright it is. */
  hz: number;
  to?: number;
  vol?: number;
  attack?: number;
  release?: number;
  vibrato?: number;
}
interface Patch {
  gain: number;
  notes: readonly Note[];
}

const step = (n: number) => 220 * 2 ** (n / 12);
const run = (say: Timbre, notes: readonly number[], every: number, len: number, vol = 1): Note[] =>
  notes.map((n, i) => ({ say, at: i * every, len, hz: step(n), vol }));

const PATCHES: Record<Cue, Patch> = {
  // A bell struck and flung: the shimmer goes up as the weight falls away.
  bolt: {
    gain: 0.32,
    notes: [
      { say: "bell", len: 0.3, hz: 1250, to: 520, vol: 0.8, release: 0.2 },
      { say: "breath", len: 0.24, hz: 5200, to: 900, vol: 0.9, attack: 0.004, release: 0.14 },
      { say: "string", len: 0.22, hz: 420, to: 130, vol: 0.7, attack: 0.004, release: 0.1 },
    ],
  },
  hit: {
    gain: 0.36,
    notes: [
      { say: "drum", len: 0.16, hz: 190, to: 70 },
      { say: "breath", len: 0.07, hz: 3200, to: 700, vol: 0.9, attack: 0.002, release: 0.07 },
    ],
  },
  slain: {
    gain: 0.38,
    notes: [
      { say: "drum", len: 0.26, hz: 170, to: 48 },
      { say: "string", len: 0.4, hz: 240, to: 82, vol: 0.55, attack: 0.01, release: 0.2, vibrato: 0.03 },
      { say: "drum", at: 0.27, len: 0.24, hz: 96, to: 40, vol: 0.9 },
      { say: "breath", at: 0.27, len: 0.1, hz: 900, to: 260, vol: 0.7, attack: 0.004, release: 0.16 },
    ],
  },
  banished: {
    gain: 0.3,
    notes: [
      { say: "flute", len: 0.75, hz: 392, to: 1180, vol: 0.8, attack: 0.05, release: 0.35, vibrato: 0.02 },
      { say: "flute", len: 0.75, hz: 466, to: 1400, vol: 0.55, attack: 0.09, release: 0.35, vibrato: 0.025 },
      { say: "breath", len: 0.7, hz: 700, to: 4200, vol: 0.45, attack: 0.15, release: 0.3 },
      { say: "bell", at: 0.62, len: 0.5, hz: 1568, vol: 0.3, release: 0.4 },
    ],
  },
  // Wood under strain, then the latch.
  doorOpen: {
    gain: 0.24,
    notes: [
      { say: "drum", len: 0.05, hz: 420, to: 260, vol: 0.7 },
      { say: "string", at: 0.05, len: 0.2, hz: 104, to: 138, vol: 0.7, attack: 0.04, release: 0.08, vibrato: 0.09 },
      { say: "string", at: 0.27, len: 0.22, hz: 122, to: 174, vol: 0.55, attack: 0.05, release: 0.12, vibrato: 0.09 },
      { say: "breath", at: 0.05, len: 0.4, hz: 380, to: 620, vol: 0.4, attack: 0.1, release: 0.15 },
    ],
  },
  doorShut: {
    gain: 0.36,
    notes: [
      { say: "drum", len: 0.2, hz: 128, to: 52 },
      { say: "breath", len: 0.05, hz: 1100, to: 300, vol: 0.7, attack: 0.002, release: 0.09 },
      { say: "drum", at: 0.09, len: 0.04, hz: 640, to: 480, vol: 0.35 },
    ],
  },
  talk: { gain: 0.2, notes: run("harp", [7, 12], 0.07, 0.16) },
  page: { gain: 0.15, notes: run("harp", [12], 0, 0.12) },
  take: {
    gain: 0.32,
    notes: [
      ...run("harp", [3, 7, 10, 15, 19], 0.085, 0.5),
      { say: "bell", at: 0.34, len: 0.7, hz: step(27), vol: 0.4, release: 0.5 },
      { say: "string", at: 0.3, len: 0.6, hz: step(3), vol: 0.35, attack: 0.12, release: 0.5 },
      { say: "string", at: 0.3, len: 0.6, hz: step(10), vol: 0.3, attack: 0.12, release: 0.5 },
    ],
  },
  bless: {
    gain: 0.32,
    notes: [
      ...run("harp", [0, 7, 12, 16, 19, 24, 28], 0.13, 0.8, 0.9),
      ...[-12, 0, 7, 16].map(
        (n): Note => ({ say: "string", len: 1.5, hz: step(n), vol: 0.32, attack: 0.4, release: 0.7, vibrato: 0.006 }),
      ),
      { say: "bell", at: 0.95, len: 0.9, hz: step(36), vol: 0.22, release: 0.6 },
    ],
  },
  map: {
    gain: 0.16,
    notes: [
      { say: "breath", len: 0.12, hz: 1800, to: 3600, vol: 0.9, attack: 0.03, release: 0.07 },
      { say: "harp", at: 0.07, len: 0.14, hz: step(10), vol: 0.5 },
    ],
  },
  stairs: {
    gain: 0.24,
    notes: [0, 1, 2, 3].map((i): Note => ({ say: "drum", at: i * 0.15, len: 0.1, hz: 150 + i * 22, to: 80 + i * 10, vol: 1 - i * 0.14 })),
  },
};

/** One cycle of each looped voice, by how strong its overtones are. */
const CYCLE = 256;
const cycle = (partials: readonly number[]): Float32Array => {
  const out = new Float32Array(CYCLE + 1);
  for (let i = 0; i <= CYCLE; i++) {
    partials.forEach((v, n) => (out[i] += v * Math.sin(((n + 1) * i * Math.PI * 2) / CYCLE)));
  }
  return out;
};
const CYCLES: Record<Exclude<Timbre, "breath" | "drum" | "bell">, Float32Array> = {
  harp: cycle([1, 0.42, 0.2, 0.09, 0.05]),
  string: cycle([0.8, 0.45, 0.34, 0.24, 0.18, 0.12, 0.08, 0.05]),
  flute: cycle([1, 0.12, 0.07]),
};

/** The same roll of the dice every time, so a sound is itself every time. */
function dice(seed: number): () => number {
  let s = seed | 1;
  return () => {
    s ^= s << 13;
    s ^= s >>> 17;
    s ^= s << 5;
    return (s >>> 0) / 2147483648 - 1;
  };
}

function strike(out: Float32Array, rate: number, n: Note, seed: number): void {
  const start = Math.floor((n.at ?? 0) * rate);
  const release = n.release ?? 0.08;
  const count = Math.min(out.length - start, Math.ceil((n.len + release) * rate));
  const attack = n.attack ?? 0.003;
  const roll = dice(seed * 7919 + 13);
  let phase = 0;
  let under = 0;
  let f1 = 0;
  let f2 = 0;
  for (let i = 0; i < count; i++) {
    const t = i / rate;
    const along = Math.min(1, t / n.len);
    let hz = n.to === undefined ? n.hz : n.hz * (n.to / n.hz) ** along;
    if (n.vibrato) hz *= 1 + Math.sin(t * 34) * n.vibrato * Math.min(1, t * 6);
    let env = Math.min(1, t / attack);
    if (n.say === "harp" || n.say === "bell") env *= Math.exp(-t * (n.say === "bell" ? 5 : 7));
    if (n.say === "drum") env *= Math.exp((-t * 4) / n.len);
    if (t > n.len) env *= Math.max(0, 1 - (t - n.len) / release) ** 2;
    phase += hz / rate;
    let v: number;
    if (n.say === "breath") {
      // Noise through two gentle filters, which is a breath and not a hiss.
      const k = 1 - Math.exp((-2 * Math.PI * hz) / rate);
      f1 += (roll() - f1) * k;
      f2 += (f1 - f2) * k;
      v = (f2 - f1 * 0.25) * 2.2;
    } else if (n.say === "drum") {
      v = Math.sin(phase * Math.PI * 2) + Math.sin(phase * Math.PI * 3.2) * 0.3 * Math.exp(-t * 40);
    } else if (n.say === "bell") {
      under += (hz * 2.76) / rate;
      v = Math.sin(phase * Math.PI * 2 + Math.sin(under * Math.PI * 2) * 1.6 * Math.exp(-t * 9));
    } else {
      const p = (phase % 1) * CYCLE;
      const at = Math.floor(p);
      const w = CYCLES[n.say];
      v = w[at] + (w[at + 1] - w[at]) * (p - at);
      if (n.say === "string") {
        // Two of them, a hair apart, is what makes it an ensemble.
        under += (hz * 1.006) / rate;
        const q = (under % 1) * CYCLE;
        const b = Math.floor(q);
        v = (v + w[b] + (w[b + 1] - w[b]) * (q - b)) * 0.6;
      }
    }
    out[start + i] += v * env * (n.vol ?? 1);
  }
}

/** Bring to a level, and take off the top the way the machine's filter did. */
function finish(out: Float32Array<ArrayBuffer>, rate: number, gain: number): Float32Array<ArrayBuffer> {
  const k = 1 - Math.exp((-2 * Math.PI * 7000) / rate);
  let low = 0;
  let peak = 0;
  for (let i = 0; i < out.length; i++) {
    low += (out[i] - low) * k;
    out[i] = low;
    peak = Math.max(peak, Math.abs(low));
  }
  if (peak > 0) for (let i = 0; i < out.length; i++) out[i] *= gain / peak;
  return out;
}

// --------------------------------------------------------------- background

const LOOP = 8;
const LAP = 0.8;

interface Bed {
  gain: number;
  /** The value at a moment; `air` is noise already softened to `hz`. */
  hz: (t: number) => number;
  level: (t: number) => number;
  /** Anything that is not wind. */
  also?: (t: number, roll: () => number) => number;
}

/** Slow movement that meets itself at the end of the loop. */
const tide = (t: number, turns: number, phase = 0) => 0.5 + 0.5 * Math.sin((t / LOOP) * Math.PI * 2 * turns + phase);

let crackle = 0;
const BEDS: Record<Air | Motion, Bed> = {
  wind: { gain: 0.034, hz: (t) => 320 + tide(t, 2) * 260, level: (t) => 0.75 + tide(t, 1, 2) * 0.25 },
  night: {
    gain: 0.03,
    hz: (t) => 220 + tide(t, 2) * 120,
    level: () => 0.8,
    also: (t) => {
      // Crickets a long way off.
      const beat = t % 1.6;
      const on = beat < 0.42 && Math.floor(t / 1.6) !== 2;
      return on ? Math.sin(t * Math.PI * 2 * 3300) * Math.max(0, Math.sin(beat * Math.PI * 2 * 19)) * Math.sin((beat / 0.42) * Math.PI) * 0.05 : 0;
    },
  },
  fire: {
    gain: 0.05,
    hz: () => 210,
    level: (t) => 0.7 + tide(t, 3) * 0.2,
    also: (_t, roll) => {
      if (roll() > 0.9996) crackle = 0.5 + roll() * 0.3;
      crackle *= 0.985;
      return crackle * roll();
    },
  },
  hall: {
    gain: 0.032,
    hz: () => 170,
    level: () => 0.45,
    also: (t) =>
      (Math.sin(t * Math.PI * 2 * 55) + Math.sin(t * Math.PI * 2 * 82.5) * 0.5 * tide(t, 1) + Math.sin(t * Math.PI * 2 * 110.125) * 0.25 * tide(t, 2, 1)) * 0.11,
  },
  // The mage under way: silk drawn through air, with no beat to it anywhere.
  glide: { gain: 0.1, hz: (t) => 620 + tide(t, 1) * 180, level: () => 1 },
};

function bed(name: Air | Motion, rate: number): Float32Array<ArrayBuffer> {
  const b = BEDS[name];
  const size = Math.floor(LOOP * rate);
  const lap = Math.floor(LAP * rate);
  const roll = dice(name.length * 977 + name.charCodeAt(0));
  const long = new Float32Array(size + lap);
  crackle = 0;
  let f1 = 0;
  let f2 = 0;
  let slow = 0;
  for (let i = 0; i < long.length; i++) {
    const t = i / rate;
    const k = 1 - Math.exp((-2 * Math.PI * b.hz(t)) / rate);
    f1 += (roll() - f1) * k;
    f2 += (f1 - f2) * k;
    slow += (f2 - slow) * 0.002;
    // Quieter as it darkens, so divide that back out.
    long[i] = ((f2 - slow) / Math.sqrt(k)) * b.level(t) + (b.also?.(t, roll) ?? 0);
  }
  // Lay the last of it over the first, so there is no seam to hear.
  const out = new Float32Array(size);
  for (let i = 0; i < size; i++) {
    const f = i < lap ? i / lap : 1;
    out[i] = long[i] * Math.sqrt(f) + (i < lap ? long[size + i] * Math.sqrt(1 - f) : 0);
  }
  return finish(out, rate, b.gain);
}

/** The same sounds as sound.ts, from the other machine. */
export function renderSampled(name: Cue | Air | Motion, rate: number): Float32Array<ArrayBuffer> {
  if (!(name in PATCHES)) return bed(name as Air | Motion, rate);
  const patch = PATCHES[name as Cue];
  const end = Math.max(...patch.notes.map((n) => (n.at ?? 0) + n.len + (n.release ?? 0.08)));
  const out = new Float32Array(Math.ceil(end * rate));
  patch.notes.forEach((n, i) => strike(out, rate, n, i + name.length));
  finish(out, rate, patch.gain);
  const tail = Math.min(out.length, Math.floor(rate * 0.006));
  for (let i = 0; i < tail; i++) out[out.length - 1 - i] *= i / tail;
  return out;
}
