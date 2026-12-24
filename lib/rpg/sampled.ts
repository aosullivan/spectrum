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
  level: {
    gain: 0.36,
    notes: [
      ...run("harp", [0, 4, 7, 12, 16, 19, 24], 0.07, 0.6),
      ...[-12, 0, 7, 12, 16].map(
        (n): Note => ({ say: "string", at: 0.46, len: 1.1, hz: step(n), vol: 0.4, attack: 0.05, release: 0.7, vibrato: 0.006 }),
      ),
      { say: "bell", at: 0.46, len: 1.1, hz: step(28), vol: 0.4, release: 0.7 },
      { say: "bell", at: 0.62, len: 1, hz: step(36), vol: 0.24, release: 0.7 },
      { say: "drum", at: 0.45, len: 0.3, hz: 120, to: 60, vol: 0.7 },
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
  // Cloth, going up; and a soft thump with the last of the air going out of it.
  leap: {
    gain: 0.2,
    notes: [
      { say: "breath", len: 0.1, hz: 700, to: 1900, attack: 0.02, release: 0.12, vol: 0.8 },
      { say: "flute", len: 0.07, hz: step(5), to: step(11), attack: 0.01, release: 0.08, vol: 0.3 },
    ],
  },
  land: {
    gain: 0.26,
    notes: [
      { say: "drum", len: 0.07, hz: 82, to: 48, release: 0.08, vol: 0.9 },
      { say: "breath", len: 0.05, hz: 900, to: 380, release: 0.12, vol: 0.5 },
    ],
  },
  rope: {
    gain: 0.18,
    notes: [
      { say: "breath", len: 0.12, hz: 900, to: 1700, vol: 0.7, attack: 0.03, release: 0.06 },
      { say: "string", len: 0.1, hz: 150, to: 190, vol: 0.4, attack: 0.02, release: 0.06, vibrato: 0.08 },
    ],
  },
  wake: {
    gain: 0.3,
    notes: [
      ...run("bell", [12, 19, 24, 28, 31, 36], 0.1, 0.9, 0.7),
      ...[0, 7, 16].map((n): Note => ({ say: "string", len: 1.3, hz: step(n), vol: 0.3, attack: 0.3, release: 0.8, vibrato: 0.006 })),
    ],
  },
  heave: {
    gain: 0.34,
    notes: [
      { say: "breath", len: 0.3, hz: 260, to: 900, vol: 0.9, attack: 0.1, release: 0.12 },
      { say: "drum", at: 0.05, len: 0.2, hz: 90, to: 140, vol: 0.8 },
    ],
  },
  grab: {
    gain: 0.36,
    notes: [
      { say: "string", len: 0.34, hz: 240, to: 82, attack: 0.01, release: 0.16, vibrato: 0.1 },
      { say: "breath", len: 0.4, hz: 1500, to: 240, vol: 0.9, attack: 0.01, release: 0.2 },
      { say: "drum", len: 0.24, hz: 120, to: 44 },
    ],
  },
  loose: {
    gain: 0.3,
    notes: [...run("harp", [7, 14, 19], 0.05, 0.2), { say: "breath", len: 0.16, hz: 900, to: 4200, vol: 0.8, attack: 0.01, release: 0.1 }],
  },
  // Gas catching, and the glass ringing with it.
  lamp: {
    gain: 0.3,
    notes: [
      { say: "breath", len: 0.26, hz: 420, to: 2400, vol: 0.9, attack: 0.05, release: 0.14 },
      { say: "bell", at: 0.08, len: 0.5, hz: step(24), vol: 0.7, release: 0.4 },
      { say: "bell", at: 0.15, len: 0.6, hz: step(31), vol: 0.45, release: 0.5 },
    ],
  },
  // A bell with nothing in it, let down over a flame.
  snuff: {
    gain: 0.34,
    notes: [
      { say: "breath", len: 0.42, hz: 3000, to: 260, vol: 0.9, attack: 0.01, release: 0.3 },
      { say: "bell", len: 0.4, hz: step(-5), to: step(-9), vol: 0.6, release: 0.3 },
      { say: "drum", at: 0.03, len: 0.16, hz: 110, to: 50, vol: 0.6 },
    ],
  },
  // High, short and always the same: it is the sound she dodges by.
  warn: {
    gain: 0.28,
    notes: [
      { say: "bell", len: 0.09, hz: 1480, release: 0.05 },
      { say: "bell", at: 0.08, len: 0.16, hz: 1975, release: 0.1 },
    ],
  },
  swing: { gain: 0.26, notes: [{ say: "breath", len: 0.16, hz: 900, to: 3400, attack: 0.03, release: 0.09 }] },
  slam: {
    gain: 0.46,
    notes: [
      { say: "drum", len: 0.34, hz: 120, to: 32 },
      { say: "breath", len: 0.1, hz: 1500, to: 220, vol: 0.9, attack: 0.002, release: 0.2 },
      { say: "drum", at: 0.05, len: 0.2, hz: 70, to: 38, vol: 0.7 },
    ],
  },
  orb: {
    gain: 0.26,
    notes: [
      { say: "flute", len: 0.34, hz: 620, to: 250, attack: 0.02, release: 0.16, vibrato: 0.05 },
      { say: "breath", len: 0.26, hz: 2400, to: 600, vol: 0.5, attack: 0.01, release: 0.14 },
    ],
  },
  block: {
    gain: 0.32,
    notes: [
      { say: "bell", len: 0.22, hz: 2210, release: 0.14 },
      { say: "bell", len: 0.16, hz: 3050, vol: 0.6, release: 0.1 },
      { say: "drum", len: 0.05, hz: 420, to: 240, vol: 0.6 },
    ],
  },
  vanish: {
    gain: 0.22,
    notes: [
      { say: "flute", len: 0.24, hz: 440, to: 1500, attack: 0.02, release: 0.14 },
      { say: "breath", len: 0.24, hz: 900, to: 4600, vol: 0.6, attack: 0.04, release: 0.12 },
    ],
  },
  ready: { gain: 0.24, notes: run("harp", [24, 31], 0.06, 0.26) },
  // A bolt that has been saved up for: the same crack, and the ground answering.
  strike: {
    gain: 0.52,
    notes: [
      { say: "bell", len: 0.6, hz: 1900, to: 300, vol: 0.8, release: 0.35 },
      { say: "breath", len: 0.5, hz: 6400, to: 420, attack: 0.003, release: 0.3 },
      { say: "string", len: 0.5, hz: 330, to: 55, vol: 0.9, attack: 0.004, release: 0.25 },
      { say: "drum", len: 0.5, hz: 150, to: 32 },
      { say: "drum", at: 0.12, len: 0.5, hz: 82, to: 28, vol: 0.7 },
    ],
  },
  burst: {
    gain: 0.46,
    notes: [
      { say: "drum", len: 0.45, hz: 140, to: 34 },
      { say: "breath", len: 0.4, hz: 2600, to: 240, attack: 0.003, release: 0.3 },
      // Staves, coming down.
      ...[0.2, 0.29, 0.35, 0.46].map((at, i): Note => ({ say: "drum", at, len: 0.05, hz: 420 - i * 45, to: 210, vol: 0.26 })),
    ],
  },
  heart: { gain: 0.26, notes: [...run("harp", [15, 22], 0.07, 0.4, 0.9), { say: "flute", len: 0.22, hz: step(15), vol: 0.35, attack: 0.02, release: 0.15 }] },
  coins: { gain: 0.22, notes: [...run("bell", [34, 39, 36, 41], 0.045, 0.16, 0.7)] },
  barred: {
    gain: 0.34,
    notes: [0, 0.19].flatMap((at): Note[] => [
      { say: "drum", at, len: 0.16, hz: 105, to: 62 },
      { say: "breath", at, len: 0.05, hz: 640, to: 260, vol: 0.6, attack: 0.002, release: 0.06 },
    ]),
  },
  scroll: {
    gain: 0.26,
    notes: [
      { say: "breath", len: 0.12, hz: 1500, to: 4200, vol: 0.6, attack: 0.02, release: 0.08 },
      ...run("harp", [12, 19, 24], 0.055, 0.4, 0.9),
    ],
  },
  // A breath drawn in, then everything at once and a long time going.
  nova: {
    gain: 0.56,
    notes: [
      { say: "drum", at: 0.03, len: 0.75, hz: 110, to: 27 },
      { say: "drum", at: 0.1, len: 0.5, hz: 74, to: 30, vol: 0.8 },
      { say: "breath", at: 0.02, len: 0.95, hz: 5200, to: 180, attack: 0.006, release: 0.4 },
      { say: "string", at: 0.02, len: 0.8, hz: 220, to: 41, vol: 0.8, attack: 0.004, release: 0.4 },
      { say: "bell", len: 0.9, hz: 1900, to: 210, vol: 0.6, release: 0.5 },
    ],
  },
  ward: {
    gain: 0.3,
    notes: [
      ...[0, 7, 12, 19].map((n, i): Note => ({ say: "bell", at: i * 0.05, len: 0.7, hz: step(n + 12), vol: 0.4, release: 0.5 })),
      ...[-12, 0, 7].map((n): Note => ({ say: "string", len: 0.7, hz: step(n), vol: 0.45, attack: 0.12, release: 0.5, vibrato: 0.008 })),
    ],
  },
  // Glass, and the air going out of everything.
  hush: {
    gain: 0.3,
    notes: [
      ...[34, 31, 27, 22].map((n, i): Note => ({ say: "bell", at: i * 0.07, len: 0.6, hz: step(n), vol: 0.45, release: 0.5 })),
      { say: "breath", len: 0.7, hz: 5200, to: 500, vol: 0.6, attack: 0.02, release: 0.35 },
      { say: "flute", at: 0.05, len: 0.7, hz: step(22), to: step(10), vol: 0.4, attack: 0.05, release: 0.4 },
    ],
  },
  mend: {
    gain: 0.3,
    notes: [
      ...run("harp", [3, 7, 10, 15, 19, 22, 27], 0.07, 0.7, 0.9),
      ...[3, 10, 15].map((n): Note => ({ say: "string", len: 0.9, hz: step(n), vol: 0.3, attack: 0.25, release: 0.5, vibrato: 0.006 })),
    ],
  },
  roar: {
    gain: 0.5,
    notes: [
      { say: "string", len: 0.95, hz: 62, to: 44, attack: 0.09, release: 0.3, vibrato: 0.09 },
      { say: "string", len: 0.95, hz: 93, to: 61, vol: 0.8, attack: 0.05, release: 0.3, vibrato: 0.12 },
      { say: "string", len: 0.7, hz: 187, to: 98, vol: 0.45, attack: 0.03, release: 0.3, vibrato: 0.14 },
      { say: "breath", len: 0.9, hz: 700, to: 260, vol: 0.9, attack: 0.08, release: 0.35 },
      { say: "drum", len: 0.4, hz: 80, to: 30, vol: 0.8 },
    ],
  },
  flame: {
    gain: 0.42,
    notes: [
      { say: "breath", len: 0.95, hz: 1300, to: 800, attack: 0.05, release: 0.22 },
      { say: "breath", len: 0.95, hz: 340, to: 240, attack: 0.03, release: 0.22 },
      { say: "string", len: 0.9, hz: 49, to: 41, vol: 0.5, attack: 0.06, release: 0.2, vibrato: 0.1 },
    ],
  },
  dry: { gain: 0.18, notes: [{ say: "drum", len: 0.09, hz: 150, to: 95 }] },
  hurt: {
    gain: 0.42,
    notes: [
      { say: "string", len: 0.24, hz: 392, to: 185, attack: 0.004, release: 0.1, vibrato: 0.05 },
      { say: "drum", len: 0.18, hz: 160, to: 60, vol: 0.9 },
      { say: "breath", len: 0.06, hz: 2600, to: 700, vol: 0.7, attack: 0.002, release: 0.08 },
    ],
  },
  fall: {
    gain: 0.36,
    notes: [
      ...run("harp", [12, 8, 5, 1, -4], 0.2, 0.9),
      ...[-16, -9, -4].map((n): Note => ({ say: "string", len: 1.4, hz: step(n), vol: 0.4, attack: 0.3, release: 0.6, vibrato: 0.01 })),
      { say: "drum", len: 0.4, hz: 90, to: 34, vol: 0.9 },
    ],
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
export function dice(seed: number): () => number {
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
export function finish(out: Float32Array<ArrayBuffer>, rate: number, gain: number): Float32Array<ArrayBuffer> {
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
  /** Seconds round, if not the usual. */
  loop?: number;
  /** The value at a moment; `air` is noise already softened to `hz`. */
  hz: (t: number) => number;
  level: (t: number) => number;
  /** Anything that is not wind. */
  also?: (t: number, roll: () => number) => number;
}

/** Slow movement that meets itself at the end of the loop. */
const tide = (t: number, turns: number, phase = 0) => 0.5 + 0.5 * Math.sin((t / LOOP) * Math.PI * 2 * turns + phase);

let crackle = 0;
let snap = 0;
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
  // Something turning over a long way down.
  cave: {
    gain: 0.034,
    hz: () => 120,
    level: (t) => 0.5 + 0.3 * tide(t, 1),
    also: (t) => (Math.sin(t * Math.PI * 2 * 41.25) * (0.6 + 0.4 * tide(t, 2)) + Math.sin(t * Math.PI * 2 * 61.5) * 0.4 * tide(t, 1, 2)) * 0.13,
  },
  // A chord that nobody is playing, very high up.
  sky: {
    gain: 0.022,
    hz: () => 1500,
    level: () => 0.25,
    also: (t) =>
      (Math.sin(t * Math.PI * 2 * 330) * tide(t, 1) + Math.sin(t * Math.PI * 2 * 495) * 0.7 * tide(t, 2, 1) + Math.sin(t * Math.PI * 2 * 660) * 0.5 * tide(t, 1, 3) + Math.sin(t * Math.PI * 2 * 831.5) * 0.3 * tide(t, 3, 2)) * 0.09,
  },
  // Lightning gathering: a hum with the current's own pitch, torn all over.
  storm: {
    gain: 0.26,
    loop: 2,
    hz: (t) => 3400 + Math.sin(t * Math.PI * 11) * 1300,
    level: () => 0.55,
    also: (t, roll) => {
      if (roll() > 0.985) snap = 0.5 + Math.abs(roll()) * 0.5;
      snap *= 0.9965;
      const buzz = ((t * 110) % 1) * 2 - 1 + (((t * 165.5) % 1) * 2 - 1) * 0.6;
      return roll() * snap * 1.5 + buzz * (0.2 + snap * 0.35);
    },
  },
  // The mage under way: silk drawn through air, with no beat to it anywhere.
  glide: { gain: 0.1, hz: (t) => 620 + tide(t, 1) * 180, level: () => 1 },
};

function bed(name: Air | Motion, rate: number): Float32Array<ArrayBuffer> {
  const b = BEDS[name];
  const size = Math.floor((b.loop ?? LOOP) * rate);
  const lap = Math.min(size >> 2, Math.floor(LAP * rate));
  const roll = dice(name.length * 977 + name.charCodeAt(0));
  const long = new Float32Array(size + lap);
  crackle = snap = 0;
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
