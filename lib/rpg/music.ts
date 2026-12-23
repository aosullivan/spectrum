// Music for the sixteen-bit look: three tunes to choose between.
//
// A tune is a score, not a recording. Each part is a line of notes for one
// instrument, and it is played into a loop when it is first wanted, the way
// that console would have done it: single cycles of a waveform read round and
// round at the pitch of the note, eight voices or so, all of it through one
// soft echo. `play` has no browser in sight; sound.ts does the rest.

import { dice } from "@/lib/rpg/sampled";

/** The console ran its sound at this rate, and half the character is in that. */
export const MUSIC_RATE = 32000;

type Voice =
  | "flute"
  | "oboe"
  | "horn"
  | "brass"
  | "strings"
  | "choir"
  | "harp"
  | "bell"
  | "bass"
  | "timpani"
  | "snare"
  | "cymbal";

/** Beats, and semitones as MIDI counts them. */
interface Struck {
  at: number;
  len: number;
  key: number;
  vol: number;
}
interface Part {
  say: Voice;
  vol: number;
  /** -1 left to 1 right. */
  pan: number;
  notes: readonly Struck[];
}
export interface Tune {
  name: string;
  /** Beats to the minute, beats to the bar, and bars before it comes round. */
  pace: number;
  beats: number;
  bars: number;
  /** The echo, in beats, so that it falls in time. */
  echo: number;
  parts: readonly Part[];
}

// ------------------------------------------------------------------- scores

const LETTER: Record<string, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
const bend = (s: string) => (s.includes("#") ? 1 : 0) - (s.includes("b") ? 1 : 0);

/** "F#5" to a number of semitones. */
function keyOf(name: string): number {
  return 12 * (Number(name.at(-1)) + 1) + LETTER[name[0]] + bend(name);
}

/**
 * A line of tune: bars between strokes, each note a name and its beats, "-" for
 * a rest. A bar left empty is silent. `from` is the bar it starts at.
 */
function line(from: number, beats: number, score: string): Struck[] {
  const out: Struck[] = [];
  score.split("|").forEach((bar, b) => {
    let at = 0;
    for (const word of bar.trim().split(/\s+/).filter(Boolean)) {
      const [name, count] = word.split(":");
      const len = Number(count);
      // The first of the bar leans, and what falls between beats is lighter.
      const vol = at === 0 ? 1 : at % 1 === 0 ? 0.92 : 0.82;
      if (name !== "-") out.push({ at: (from + b) * beats + at, len, key: keyOf(name), vol });
      at += len;
    }
    if (at !== 0 && Math.abs(at - beats) > 1e-6) throw new Error(`bar ${from + b} has ${at} beats: ${bar}`);
  });
  return out;
}

/** The notes of a chord: "Bb", "Gm", "Bdim". */
function chordOf(name: string): number[] {
  const root = (LETTER[name[0]] + bend(name[1] === "#" || name[1] === "b" ? name[1] : "") + 12) % 12;
  const kind = name.replace(/^[A-G][#b]?/, "");
  return [0, kind === "" ? 4 : 3, kind === "dim" ? 6 : 7].map((n) => (root + n) % 12);
}
const rootOf = (name: string, low: number) => low + ((chordOf(name)[0] - low + 120) % 12);

/** Every note of the chord from `low` upward, so that near chords share notes. */
function rungs(name: string, low: number): number[] {
  const tones = chordOf(name);
  return Array.from({ length: 36 }, (_, i) => low + i).filter((k) => tones.includes(k % 12));
}

/** Something played over each chord in turn, a bar to a chord. */
function over(from: number, beats: number, chords: string, play: (chord: string, bar: number) => Struck[]): Struck[] {
  return chords
    .trim()
    .split(/\s+/)
    .flatMap((c, b) => play(c, b).map((n) => ({ ...n, at: n.at + (from + b) * beats })));
}
/** A broken chord, climbing the rungs given. */
const broken = (low: number, order: readonly number[], every: number, ring: number) => (chord: string): Struck[] => {
  const r = rungs(chord, low);
  return order.map((n, i) => ({ at: i * every, len: ring, key: r[n], vol: i === 0 ? 1 : i % 2 ? 0.74 : 0.86 }));
};
/** Three notes held for the bar. */
const held = (low: number, len: number) => (chord: string): Struck[] =>
  rungs(chord, low)
    .slice(0, 3)
    .map((key) => ({ at: 0, len, key, vol: 1 }));

/** Beats of a bar that something without a pitch falls on. */
const hits = (from: number, bars: number, beats: number, key: number, on: ReadonlyArray<readonly [number, number]>) =>
  Array.from({ length: bars }, (_, b) => on.map(([at, vol]): Struck => ({ at: (from + b) * beats + at, len: 0.5, key, vol }))).flat();

// ---- One: wistful. An open road and the light going.

const MOOR_A = "Dm Bb F C Dm Bb Gm A";
const MOOR_B = "Dm Bb F C Gm Dm A Dm";
const MOOR_C = "Bb C Am Dm Bb C Gm A";
const MOOR_ALL = `${MOOR_A} ${MOOR_B} ${MOOR_C}`;

const moor: Tune = {
  name: "THE LONG MOOR",
  pace: 88,
  beats: 4,
  bars: 24,
  echo: 0.75,
  parts: [
    {
      say: "flute",
      vol: 1,
      pan: 0.12,
      notes: [
        ...line(0, 4, `D5:1.5 E5:.5 F5:1 A5:1 | G5:1.5 F5:.5 D5:2 | C5:1.5 D5:.5 F5:1 G5:1 | E5:3 -:1 |
          D5:1.5 E5:.5 F5:1 A5:1 | Bb5:1.5 A5:.5 F5:2 | G5:1 F5:.5 E5:.5 D5:1 Bb4:1 | C#5:3 E5:1`),
        ...line(8, 4, `A5:2 F5:1 E5:.5 F5:.5 | D5:2.5 C5:.5 D5:1 | A5:2 G5:.5 F5:.5 G5:.5 A5:.5 | G5:3 E5:1 |
          Bb5:1.5 A5:.5 G5:1 F5:1 | A5:1.5 G5:.5 F5:1 D5:1 | E5:1.5 F5:.5 E5:1 C#5:1 | D5:4`),
        // The strings have the tune now, and it only answers.
        ...line(16, 4, "| | | -:2 A5:1 D6:1 | D6:3 -:1 | C6:3 -:1 | D6:4 | C#6:3 -:1"),
      ],
    },
    {
      say: "strings",
      vol: 0.95,
      pan: -0.15,
      notes: line(16, 4, `F5:2 D5:1 F5:1 | G5:2 E5:1 G5:1 | A5:1.5 G5:.5 E5:2 | F5:1.5 E5:.5 D5:2 |
        D5:1 F5:1 Bb5:1.5 A5:.5 | G5:1.5 A5:.5 G5:1 E5:1 | Bb5:1 A5:1 G5:1 F5:1 | E5:2 C#5:2`),
    },
    { say: "horn", vol: 0.5, pan: -0.3, notes: line(8, 4, "F4:4 | F4:4 | A4:4 | G4:4 | Bb4:4 | A4:4 | G4:2 E4:2 | F4:4") },
    { say: "harp", vol: 0.8, pan: 0.35, notes: over(0, 4, MOOR_ALL, broken(50, [0, 2, 3, 4, 5, 4, 3, 2], 0.5, 1.6)) },
    { say: "strings", vol: 0.26, pan: -0.35, notes: over(4, 4, MOOR_ALL.split(" ").slice(4).join(" "), held(55, 3.9)) },
    {
      say: "bass",
      vol: 1.1,
      pan: 0,
      notes: over(4, 4, MOOR_ALL.split(" ").slice(4).join(" "), (c) => [
        { at: 0, len: 2.8, key: rootOf(c, 38), vol: 1 },
        { at: 3, len: 0.9, key: rootOf(c, 38) + (c === "A" ? 0 : 7), vol: 0.7 },
      ]),
    },
    { say: "bell", vol: 0.5, pan: 0.5, notes: line(3, 4, "-:2 G6:1 E6:1 | | | | -:2 E6:1 A6:1 | | | | | | | | -:2 A6:1 D6:1") },
    { say: "cymbal", vol: 0.5, pan: 0.2, notes: [{ at: 60, len: 4, key: 1, vol: 1 }] },
  ],
};

// ---- Two: driving. Going there anyway.

const RIDE_A = "Em C D Em Em C D B";
const RIDE_B = "G D Am Em C G Am B";
const RIDE_C = "Em C D Em C D B Em";
const RIDE_ALL = `${RIDE_A} ${RIDE_B} ${RIDE_C}`;
const gallop = (chord: string): Struck[] =>
  [0, 1, 2, 3].flatMap((b) => {
    const low = rootOf(chord, 35);
    return [
      { at: b, len: 0.42, key: low, vol: b === 0 ? 1 : 0.86 },
      { at: b + 0.5, len: 0.2, key: low, vol: 0.62 },
      { at: b + 0.75, len: 0.2, key: b === 3 ? low + 7 : low, vol: 0.72 },
    ];
  });

const ride: Tune = {
  name: "RIDE FOR THE KEEP",
  pace: 132,
  beats: 4,
  bars: 24,
  echo: 0.5,
  parts: [
    {
      say: "brass",
      vol: 0.9,
      pan: 0.08,
      notes: [
        ...line(0, 4, `E5:1.5 B4:.5 E5:1 F#5:1 | G5:2 F#5:.5 E5:.5 G5:1 | F#5:1.5 D5:.5 A4:1 D5:1 | E5:3 -:1 |
          E5:1.5 B4:.5 E5:1 F#5:1 | G5:1 A5:1 B5:1.5 A5:.5 | A5:1.5 G5:.5 F#5:1 D5:1 | D#5:3 F#5:1`),
        ...line(16, 4, `E5:1.5 B4:.5 E5:1 F#5:1 | G5:2 F#5:.5 E5:.5 G5:1 | F#5:1.5 D5:.5 A4:1 D5:1 | E5:3 B4:1 |
          C5:1 E5:1 G5:1.5 A5:.5 | F#5:1 A5:1 D6:1.5 C6:.5 | B5:1.5 A5:.5 F#5:1 D#5:1 | E5:3 -:1`),
      ],
    },
    {
      say: "strings",
      vol: 0.95,
      pan: -0.12,
      notes: line(8, 4, `B5:2 A5:1 G5:1 | A5:2 F#5:1 D5:1 | C5:1 E5:1 A5:1.5 G5:.5 | G5:2 E5:2 |
        E5:1 G5:1 C6:1.5 B5:.5 | B5:1.5 A5:.5 G5:2 | A5:1 G5:1 E5:1 C5:1 | D#5:1 F#5:1 B5:2`),
    },
    {
      say: "horn",
      vol: 0.62,
      pan: -0.32,
      notes: [
        ...line(8, 4, "D4:4 | F#4:4 | E4:4 | B4:4 | G4:4 | D4:4 | E4:4 | F#4:2 D#4:2"),
        ...line(16, 4, `B4:1.5 G4:.5 B4:1 B4:1 | E5:2 D5:.5 C5:.5 E5:1 | D5:1.5 A4:.5 F#4:1 A4:1 | B4:3 G4:1 |
          G4:1 C5:1 E5:1.5 E5:.5 | D5:1 F#5:1 A5:1.5 A5:.5 | F#5:1.5 F#5:.5 D#5:1 B4:1 | B4:3 -:1`),
      ],
    },
    { say: "strings", vol: 0.8, pan: 0.38, notes: over(0, 4, RIDE_ALL, broken(55, [2, 1, 0, 1, 2, 1, 0, 1], 0.5, 0.3)) },
    { say: "strings", vol: 0.22, pan: -0.4, notes: over(8, 4, `${RIDE_B} ${RIDE_C}`, held(55, 3.8)) },
    { say: "bass", vol: 1.05, pan: 0, notes: over(0, 4, RIDE_ALL, gallop) },
    {
      say: "timpani",
      vol: 0.8,
      pan: -0.1,
      notes: over(0, 4, RIDE_ALL, (c, b) => {
        const low = rootOf(c, 35);
        const roll = b % 8 === 7 ? [2.5, 3, 3.25, 3.5, 3.75] : [];
        return [{ at: 0, len: 1, key: low, vol: 1 }, { at: 2, len: 1, key: low, vol: 0.7 }, ...roll.map((at) => ({ at, len: 0.4, key: low, vol: at * 0.22 }))];
      }),
    },
    { say: "snare", vol: 1.1, pan: 0.14, notes: hits(0, 24, 4, 1, [[1, 1], [1.75, 0.35], [2.5, 0.45], [3, 1], [3.5, 0.4], [3.75, 0.5]]) },
    { say: "cymbal", vol: 0.8, pan: 0.25, notes: [0, 8, 16].map((b) => ({ at: b * 4, len: 0.1, key: 1, vol: 1 })) },
  ],
};

// ---- Three: eerie. Whatever runs under the ground, and has always run there.

const LEY_A = "Am Fm Am Fm C Ab Bdim E";
const LEY_B = "F G Em Am Dm Am Ab E";
const LEY_ALL = `${LEY_A} ${LEY_A} ${LEY_B}`;
const LEY_TUNE = `E5:1 A5:1 B5:1 | C6:2 Ab5:1 | E5:1 A5:1 C6:1 | C6:1 Ab5:2 |
  G5:2 E5:1 | Eb5:1 Ab5:1 C6:1 | B5:2 F5:1 | E5:1 G#5:2`;

const ley: Tune = {
  name: "LEY LIGHTS",
  pace: 92,
  beats: 3,
  bars: 24,
  echo: 1,
  parts: [
    {
      say: "bell",
      vol: 1.5,
      pan: 0.18,
      notes: [
        ...line(0, 3, LEY_TUNE),
        ...line(8, 3, `E5:1 A5:1 B5:1 | C6:2 Ab5:1 | A5:1 C6:1 E6:1 | C6:1 Ab5:2 |
          E6:1.5 D6:.5 C6:1 | Eb6:1 C6:1 Ab5:1 | F5:1 B5:1 D6:1 | B5:2 G#5:1`),
        ...line(16, 3, "| | | -:1 E6:1 A6:1 | | | | -:1 E6:1 B6:1"),
      ],
    },
    {
      say: "flute",
      vol: 0.8,
      pan: -0.2,
      notes: [
        // Under the bells the second time, slowly, an octave down.
        ...line(8, 3, "A4:3 | Ab4:3 | C5:3 | Ab4:3 | G4:3 | Ab4:3 | F4:3 | G#4:2 B4:1"),
        ...line(16, 3, `A5:1.5 G5:.5 F5:1 | B5:1.5 A5:.5 G5:1 | G5:1 B5:1 E6:1 | C6:3 |
          A5:1 D6:1 F6:1 | E6:1.5 D6:.5 C6:1 | Eb6:2 C6:1 | B5:1 G#5:1 E5:1`),
      ],
    },
    { say: "choir", vol: 0.34, pan: 0, notes: over(0, 3, LEY_ALL, held(57, 2.95)) },
    { say: "harp", vol: 0.75, pan: 0.4, notes: over(4, 3, LEY_ALL.split(" ").slice(4).join(" "), broken(45, [0, 2, 3, 4, 3, 2], 0.5, 1.5)) },
    { say: "strings", vol: 0.26, pan: -0.3, notes: over(16, 3, LEY_B, held(60, 2.9)) },
    { say: "bass", vol: 1, pan: 0, notes: over(0, 3, LEY_ALL, (c) => [{ at: 0, len: 2.7, key: rootOf(c, 33), vol: 1 }]) },
    { say: "timpani", vol: 0.4, pan: -0.1, notes: [0, 8, 16].map((b) => ({ at: b * 3, len: 2, key: 33 + (b === 16 ? 8 : 0), vol: 1 })) },
    { say: "cymbal", vol: 0.45, pan: -0.3, notes: [{ at: 45, len: 3, key: 1, vol: 1 }] },
  ],
};

export const TUNES: readonly Tune[] = [moor, ride, ley];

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

const TONES: Record<Exclude<Voice, "timpani" | "snare" | "cymbal" | "bell">, Tone> = {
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
