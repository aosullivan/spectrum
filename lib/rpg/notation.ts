// How a tune is written down.
//
// A tune is a score, not a recording: each part is a line of notes for one
// instrument. This is the paper it is written on; the tunes themselves are in
// tunes.ts, and music.ts is what plays them.

export type Voice =
  | "flute"
  | "oboe"
  | "horn"
  | "brass"
  | "strings"
  | "choir"
  | "harp"
  | "lute"
  | "reed"
  | "organ"
  | "bell"
  | "bass"
  | "timpani"
  | "drum"
  | "snare"
  | "cymbal";

/** Beats, and semitones as MIDI counts them. */
export interface Struck {
  at: number;
  len: number;
  key: number;
  vol: number;
}
export interface Part {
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
export function line(from: number, beats: number, score: string): Struck[] {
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
export const rootOf = (name: string, low: number) => low + ((chordOf(name)[0] - low + 120) % 12);

/** Every note of the chord from `low` upward, so that near chords share notes. */
export function rungs(name: string, low: number): number[] {
  const tones = chordOf(name);
  return Array.from({ length: 36 }, (_, i) => low + i).filter((k) => tones.includes(k % 12));
}

/** Something played over each chord in turn, a bar to a chord. */
export function over(from: number, beats: number, chords: string, play: (chord: string, bar: number) => Struck[]): Struck[] {
  return chords
    .trim()
    .split(/\s+/)
    .flatMap((c, b) => play(c, b).map((n) => ({ ...n, at: n.at + (from + b) * beats })));
}
/** A broken chord, climbing the rungs given. */
export const broken = (low: number, order: readonly number[], every: number, ring: number) => (chord: string): Struck[] => {
  const r = rungs(chord, low);
  return order.map((n, i) => ({ at: i * every, len: ring, key: r[n], vol: i === 0 ? 1 : i % 2 ? 0.74 : 0.86 }));
};
/** Three notes held for the bar. */
export const held = (low: number, len: number) => (chord: string): Struck[] =>
  rungs(chord, low)
    .slice(0, 3)
    .map((key) => ({ at: 0, len, key, vol: 1 }));

/** Beats of a bar that something without a pitch falls on. */
export const hits = (from: number, bars: number, beats: number, key: number, on: ReadonlyArray<readonly [number, number]>) =>
  Array.from({ length: bars }, (_, b) => on.map(([at, vol]): Struck => ({ at: (from + b) * beats + at, len: 0.5, key, vol }))).flat();

/** The same line again somewhere else in the tune, and so many semitones off. */
export const again = (notes: readonly Struck[], beats: number, up = 0): Struck[] =>
  notes.map((n) => ({ ...n, at: n.at + beats, key: n.key + up }));
