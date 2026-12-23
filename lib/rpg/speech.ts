// A mouth, for the things on the moor that have something to say.
//
// Words are written as the sounds they are made of, a space between sounds and
// a full stop between words: "DH EH R . HH IY . IH Z". Each sound is a shape
// the mouth holds, and speech is mostly the getting from one to the next, so
// the shapes are only points on a path that is walked without stopping.

import { dice } from "@/lib/rpg/sampled";

/** The three notes that make a vowel what it is, for a grown man's head. */
type Shape = readonly [number, number, number];

interface Sound {
  /** Where the mouth is, and where it ends up if it moves. None: wherever it was going. */
  at?: Shape;
  to?: Shape;
  /** Seconds, said at an ordinary pace. */
  len: number;
  /** How much of it is the voice, how much breath through the same mouth. */
  voice?: number;
  air?: number;
  /** Noise made at the teeth: how much, how high and how wide. */
  hiss?: number;
  high?: number;
  wide?: number;
}

const V = (len: number, at: Shape, to?: Shape): Sound[] => [{ at, to, len, voice: 1 }];
const S = (len: number, hiss: number, high: number, wide: number, voice = 0): Sound[] => [{ len, hiss, high, wide, voice }];
/** Shut, then let go: with a puff of breath after it if the voice is not in it. */
const P = (at: Shape, high: number, wide: number, voiced: boolean): Sound[] => [
  { at, len: voiced ? 0.05 : 0.065, voice: voiced ? 0.16 : 0 },
  { at, len: voiced ? 0.012 : 0.02, hiss: voiced ? 0.55 : 0.85, high, wide, voice: voiced ? 0.4 : 0 },
  ...(voiced ? [] : [{ len: 0.035, air: 0.55 }]),
];

const LIPS: Shape = [230, 850, 2200];
const TEETH: Shape = [240, 1750, 2650];
const THROAT: Shape = [240, 1900, 2350];

const SOUNDS: Readonly<Record<string, Sound[]>> = {
  IY: V(0.15, [290, 2280, 3000]),
  IH: V(0.1, [400, 1980, 2570]),
  EH: V(0.12, [560, 1820, 2500]),
  AE: V(0.17, [710, 1720, 2450]),
  AA: V(0.17, [750, 1120, 2500]),
  AO: V(0.17, [590, 880, 2450]),
  AH: V(0.1, [640, 1220, 2450]),
  UH: V(0.1, [450, 1060, 2300]),
  UW: V(0.16, [310, 900, 2250]),
  ER: V(0.16, [480, 1320, 1650]),
  AY: V(0.24, [760, 1180, 2500], [380, 2080, 2650]),
  EY: V(0.19, [500, 1880, 2520], [330, 2250, 2850]),
  OW: V(0.21, [560, 1020, 2400], [370, 820, 2300]),
  AW: V(0.23, [760, 1250, 2450], [420, 900, 2300]),
  OY: V(0.25, [540, 860, 2450], [370, 2050, 2600]),
  W: [{ at: [290, 640, 2200], len: 0.07, voice: 0.7 }],
  Y: [{ at: [270, 2300, 3050], len: 0.06, voice: 0.7 }],
  R: [{ at: [330, 1080, 1480], len: 0.08, voice: 0.75 }],
  L: [{ at: [340, 1080, 2750], len: 0.08, voice: 0.65 }],
  M: [{ at: [250, 950, 2200], len: 0.08, voice: 0.42 }],
  N: [{ at: [260, 1700, 2600], len: 0.075, voice: 0.42 }],
  HH: [{ len: 0.07, air: 0.75 }],
  S: S(0.12, 0.6, 6100, 2400),
  Z: S(0.1, 0.36, 6000, 2400, 0.4),
  SH: S(0.14, 0.75, 3000, 1500),
  F: S(0.1, 0.2, 6800, 7000),
  V: S(0.07, 0.1, 6000, 7000, 0.45),
  TH: S(0.09, 0.2, 6500, 6000),
  DH: [{ at: [280, 1400, 2600], len: 0.055, voice: 0.5, hiss: 0.06, high: 6000, wide: 6000 }],
  P: P(LIPS, 900, 1200, false),
  B: P(LIPS, 800, 1200, true),
  T: P(TEETH, 4600, 2600, false),
  D: P(TEETH, 4200, 2600, true),
  K: P(THROAT, 1900, 900, false),
  G: P(THROAT, 1800, 900, true),
  JH: [...P(TEETH, 3200, 1800, true).slice(0, 1), ...S(0.075, 0.6, 2900, 1700, 0.35)],
  CH: [...P(TEETH, 3200, 1800, false).slice(0, 1), ...S(0.1, 0.75, 3000, 1700)],
  ".": [{ len: 0.018, voice: 0.5 }],
  "-": [{ len: 0.12 }],
};

const HOLDS = ["voice", "air", "hiss", "high", "wide"] as const;
type Held = Record<(typeof HOLDS)[number], number>;

/** The path the mouth takes: where it is to be, and when; and what is coming out of it. */
function plan(line: string): { long: number; points: [number, Shape][]; spans: (Held & { until: number })[] } {
  const points: [number, Shape][] = [];
  const spans: (Held & { until: number })[] = [];
  const names = line.split(" ");
  let t = 0;
  names.forEach((name, i) => {
    let parts = SOUNDS[name];
    if (!parts) throw new Error(`No such sound: ${name}`);
    // "STAB" has no puff in it, and a T that ends a word is hardly let go.
    const last = names[i + 1] === undefined || names[i + 1] === "." || names[i + 1] === "-";
    if (parts.length === 3 && (names[i - 1] === "S" || last)) parts = parts.slice(0, 2);
    for (const p of parts) {
      // The end of a line is drawn out.
      const len = p.len * (i >= names.length - 2 && p.voice === 1 ? 1.35 : 1);
      if (p.at) {
        points.push([t + len * (p.to || p.voice === 1 ? 0.25 : 0.5), p.at]);
        if (p.to || p.voice === 1) points.push([t + len * 0.8, p.to ?? p.at]);
      }
      t += len;
      spans.push({ until: t, voice: p.voice ?? 0, air: p.air ?? 0, hiss: p.hiss ?? 0, high: p.high ?? 4000, wide: p.wide ?? 2000 });
    }
  });
  if (points.length === 0) points.push([0, [500, 1500, 2500]]);
  return { long: t, points, spans };
}

export interface Say {
  line: string;
  /** Pitch at `u` of the way through. */
  hz: (u: number) => number;
  /** Seconds, start to finish: the line is hurried or drawn out to fit. */
  len: number;
  /** The size of the head it comes out of, as a man's is 1: less is smaller. */
  size: number;
  /** 0 a clean voice, 1 a growl. */
  rough: number;
  /** 0 a voice, 1 a whisper. */
  breath: number;
}

const TAU = Math.PI * 2;
const STEP = 32;

/** Say it, into `out` from `start`. */
export function speak(out: Float32Array, start: number, rate: number, say: Say, seed: number): void {
  const { long, points, spans } = plan(say.line);
  const roll = dice(seed);
  const count = Math.min(out.length - start, Math.ceil(say.len * rate));
  // Five notes one inside another, as in a throat; then the pair at the teeth.
  const F = [0, 0, 0, 3500, 4500];
  const BROAD = [80, 110, 160, 240, 320];
  const a = new Float64Array(7);
  const b = new Float64Array(7);
  const c = new Float64Array(7);
  const y1 = new Float64Array(7);
  const y2 = new Float64Array(7);
  const now: Held = { voice: 0, air: 0, hiss: 0, high: 4000, wide: 2000 };
  let phase = 0;
  let was = 0;
  let growl = 1;
  let shake = 0;
  let span = 0;
  let point = 0;
  const set = (k: number, f: number, broad: number) => {
    const w = Math.min(f, rate * 0.46);
    c[k] = -Math.exp((-TAU * broad) / rate);
    b[k] = 2 * Math.exp((-Math.PI * broad) / rate) * Math.cos((TAU * w) / rate);
    a[k] = 1 - b[k] - c[k];
  };
  const through = (k: number, x: number) => {
    const y = a[k] * x + b[k] * y1[k] + c[k] * y2[k];
    y2[k] = y1[k];
    y1[k] = y;
    return y;
  };
  for (let i = 0; i < count; i++) {
    const u = i / count;
    const t = u * long;
    while (span < spans.length - 1 && t >= spans[span].until) span++;
    if (i % STEP === 0) {
      while (point < points.length - 1 && t >= points[point + 1][0]) point++;
      const [ta, from] = points[point];
      const [tb, to] = points[Math.min(points.length - 1, point + 1)];
      const p = tb > ta ? Math.min(1, Math.max(0, (t - ta) / (tb - ta))) : 0;
      const s = p * p * (3 - 2 * p);
      for (let k = 0; k < 3; k++) F[k] = (from[k] + (to[k] - from[k]) * s) / say.size;
      for (let k = 0; k < 5; k++) set(k, k < 3 ? F[k] : F[k] / say.size, BROAD[k] * (1 + say.breath * 0.5));
    }
    // What comes out of it follows quickly, but not at once, or it clicks.
    for (const k of HOLDS) now[k] += (spans[span][k] - now[k]) * (220 / rate);
    if (i % STEP === 0) {
      set(5, now.high / Math.sqrt(say.size), now.wide);
      set(6, (now.high * 1.25) / Math.sqrt(say.size), now.wide);
    }
    const noise = roll();
    shake += (roll() - shake) * 0.004;
    phase += (say.hz(u) * (1 + shake * (0.2 + say.rough) + Math.sin((i / rate) * 34) * 0.012)) / rate;
    const at = phase % 1;
    growl += ((phase % 2 < 1 ? 1 : 1 - say.rough * 0.7) - growl) * 0.05;
    const folds = (at < 0.9 ? at / 0.45 - 1 : 1 - (at - 0.9) / 0.05) * growl * (1 + shake * say.rough * 5);
    // A throat gives less and less the higher you listen, and what tells one
    // word from another is up there. So lean on it, as a mouth's opening does.
    const lean = folds - was * 0.975;
    was = folds;
    let v = lean * 5 * now.voice * (1 - say.breath) + noise * (now.air * 0.5 + now.voice * say.breath * 0.7) * (at < 0.6 ? 1 : 0.5);
    for (let k = 0; k < 5; k++) v = through(k, v);
    const teeth = now.hiss > 0.002 || Math.abs(y1[6]) > 1e-5 ? through(6, through(5, noise) - y2[5]) * now.hiss : 0;
    out[start + i] += v + teeth * 0.27;
  }
}
