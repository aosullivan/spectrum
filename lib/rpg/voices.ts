// What the things on the moor sound like, each after its own kind.
//
// A creature is written once, as a short score of what makes the noise: a
// throat, bones knocking, breath through teeth, a weight coming down. Both
// machines play from it. The sixteen-bit one works each part out as a sound
// with a mouth round it; the chip gets by on a square wave and a hiss.

import type { Kind } from "@/lib/rpg/combat";
import { dice, finish } from "@/lib/rpg/sampled";
import type { Program } from "@/lib/rpg/sound";

/** Seeing her, going for her, being hurt by her, and dying of it. */
export type Mood = "call" | "rage" | "hurt" | "die";
export type Cry = `${Kind}-${Mood}`;

interface Part {
  say: "throat" | "bones" | "hiss" | "thud";
  at?: number;
  len: number;
  /** Pitch, through as many turns as it takes, evenly along its length. */
  hz: readonly number[];
  vol?: number;
  attack?: number;
  release?: number;
  /** The two notes a mouth gives a voice, and where it moves them to. */
  mouth?: readonly (readonly [number, number])[];
  /** 0 a clean note, 1 a growl. */
  rough?: number;
  /** How much of it is only air. */
  breath?: number;
  /** Broken up this many times a second: a cackle, a chitter. */
  beat?: number;
  /** For bones: how many knocks, and how they bunch. Under 1 they quicken. */
  knocks?: number;
  bunch?: number;
}
interface Score {
  gain: number;
  parts: readonly Part[];
}

const AH = [820, 1500] as const;
const EH = [680, 2000] as const;
const EE = [380, 2700] as const;
const OO = [340, 820] as const;
const UH = [560, 1020] as const;
const RR = [430, 1150] as const;

const SCORES: Record<Kind, Record<Mood, Score>> = {
  // Small, quick and pleased with itself.
  goblin: {
    call: {
      gain: 0.3,
      parts: [{ say: "throat", len: 0.62, hz: [430, 520, 400, 330], mouth: [EH, AH, EH], rough: 0.35, breath: 0.12, beat: 8.5, release: 0.05 }],
    },
    rage: {
      gain: 0.22,
      parts: [{ say: "throat", len: 0.34, hz: [340, 610, 700], mouth: [EH, EE], rough: 0.45, breath: 0.15, attack: 0.02, release: 0.08 }],
    },
    hurt: {
      gain: 0.24,
      parts: [{ say: "throat", len: 0.13, hz: [620, 760, 480], mouth: [AH, EE], rough: 0.25, breath: 0.2, attack: 0.006, release: 0.06 }],
    },
    die: {
      gain: 0.32,
      parts: [
        { say: "throat", len: 0.5, hz: [720, 560, 330, 210], mouth: [EE, AH, UH], rough: 0.5, breath: 0.2, release: 0.14 },
        { say: "thud", at: 0.46, len: 0.2, hz: [120, 48], vol: 0.8 },
      ],
    },
  },
  // Most of it is chest.
  orc: {
    call: {
      gain: 0.36,
      parts: [
        { say: "throat", len: 0.85, hz: [84, 128, 118, 78], mouth: [RR, AH, UH], rough: 0.9, breath: 0.22, attack: 0.07, release: 0.2 },
        { say: "hiss", len: 0.7, hz: [500, 900, 420], vol: 0.25, attack: 0.1, release: 0.2 },
      ],
    },
    rage: {
      gain: 0.27,
      parts: [{ say: "throat", len: 0.6, hz: [72, 92, 140], mouth: [UH, RR, AH], rough: 0.85, breath: 0.2, attack: 0.08, release: 0.12 }],
    },
    hurt: {
      gain: 0.27,
      parts: [{ say: "throat", len: 0.17, hz: [128, 86], mouth: [UH, UH], rough: 0.7, breath: 0.35, attack: 0.008, release: 0.09 }],
    },
    die: {
      gain: 0.38,
      parts: [
        { say: "throat", len: 0.95, hz: [132, 112, 74, 52], mouth: [AH, UH, OO], rough: 0.8, breath: 0.3, attack: 0.03, release: 0.25 },
        { say: "thud", at: 0.8, len: 0.36, hz: [82, 30] },
      ],
    },
  },
  // Nothing left to shout with. What you hear is bones.
  ghoul: {
    call: {
      gain: 0.3,
      parts: [
        { say: "bones", len: 0.75, hz: [900, 1500], knocks: 13, bunch: 0.6 },
        { say: "hiss", len: 0.7, hz: [700, 420], vol: 0.35, attack: 0.25, release: 0.2 },
      ],
    },
    rage: {
      gain: 0.24,
      parts: [
        { say: "bones", len: 0.2, hz: [1700, 1300], knocks: 4 },
        { say: "hiss", at: 0.06, len: 0.32, hz: [900, 1900], vol: 0.5, attack: 0.1, release: 0.1 },
      ],
    },
    hurt: { gain: 0.24, parts: [{ say: "bones", len: 0.12, hz: [1350, 850], knocks: 4 }] },
    die: {
      gain: 0.36,
      parts: [
        { say: "bones", len: 0.95, hz: [1500, 420], knocks: 21, bunch: 1.7 },
        { say: "thud", at: 0.12, len: 0.14, hz: [190, 90], vol: 0.6 },
        { say: "hiss", len: 0.6, hz: [600, 250], vol: 0.3, attack: 0.05, release: 0.3 },
      ],
    },
  },
  spider: {
    call: { gain: 0.24, parts: [{ say: "hiss", len: 0.6, hz: [3300, 4700, 3600], beat: 27, attack: 0.03, release: 0.08 }] },
    rage: { gain: 0.21, parts: [{ say: "hiss", len: 0.4, hz: [2300, 5600], attack: 0.14, release: 0.05 }] },
    hurt: {
      gain: 0.2,
      parts: [
        { say: "throat", len: 0.1, hz: [1500, 2100, 1100], mouth: [EE, EE], breath: 0.35, attack: 0.004, release: 0.05 },
        { say: "hiss", len: 0.1, hz: [4600, 3200], vol: 0.5, release: 0.05 },
      ],
    },
    die: {
      gain: 0.28,
      parts: [
        { say: "hiss", len: 0.6, hz: [5200, 2600, 1100], attack: 0.01, release: 0.25 },
        { say: "throat", len: 0.4, hz: [1900, 1300, 620], mouth: [EE, EE], vol: 0.6, breath: 0.4, beat: 21, release: 0.1 },
        { say: "bones", at: 0.4, len: 0.3, hz: [2100, 1600], knocks: 6, bunch: 1.5, vol: 0.4 },
      ],
    },
  },
  // Wind in an empty house that turns out to be somebody.
  wraith: {
    call: {
      gain: 0.3,
      parts: [
        { say: "throat", len: 1.1, hz: [196, 294, 277, 185], mouth: [OO, UH, OO], breath: 0.4, attack: 0.25, release: 0.35 },
        { say: "throat", len: 1.1, hz: [199, 289, 282, 175], mouth: [OO, UH, OO], breath: 0.4, vol: 0.7, attack: 0.3, release: 0.35 },
      ],
    },
    rage: {
      gain: 0.22,
      parts: [{ say: "throat", len: 0.65, hz: [262, 370, 622], mouth: [OO, AH], breath: 0.3, attack: 0.12, release: 0.12 }],
    },
    hurt: { gain: 0.22, parts: [{ say: "throat", len: 0.2, hz: [520, 392], mouth: [AH, OO], breath: 0.6, attack: 0.02, release: 0.14 }] },
    die: {
      gain: 0.32,
      parts: [
        { say: "throat", len: 1.15, hz: [392, 587, 784, 1175], mouth: [AH, OO, OO], breath: 0.4, attack: 0.04, release: 0.4 },
        { say: "hiss", len: 1.1, hz: [700, 3600], vol: 0.35, attack: 0.3, release: 0.4 },
      ],
    },
  },
  raven: {
    call: {
      gain: 0.28,
      parts: [0, 0.34].map((at) => ({
        say: "throat" as const, at, len: 0.22, hz: [560, 500, 430], mouth: [[950, 1750], [820, 1500]] as const,
        rough: 1, breath: 0.35, attack: 0.012, release: 0.08,
      })),
    },
    rage: {
      gain: 0.22,
      parts: [{ say: "throat", len: 0.3, hz: [520, 700, 640], mouth: [[950, 1750], [1100, 2100]], rough: 0.95, breath: 0.35, attack: 0.012, release: 0.07 }],
    },
    hurt: { gain: 0.22, parts: [{ say: "throat", len: 0.09, hz: [760, 620], mouth: [[1100, 2100]], rough: 0.7, breath: 0.35, attack: 0.005, release: 0.05 }] },
    die: {
      gain: 0.3,
      parts: [
        { say: "throat", len: 0.48, hz: [700, 560, 300], mouth: [[1100, 2100], [700, 1300]], rough: 1, breath: 0.4, attack: 0.01, release: 0.14 },
        { say: "thud", at: 0.5, len: 0.1, hz: [150, 80], vol: 0.6 },
      ],
    },
  },
  // Stone dragged over stone, with something alive a long way inside it.
  gargoyle: {
    call: {
      gain: 0.34,
      parts: [
        { say: "hiss", len: 0.55, hz: [240, 420, 300], beat: 17, attack: 0.05, release: 0.1 },
        { say: "bones", len: 0.4, hz: [420, 260], knocks: 7, vol: 0.6 },
        { say: "throat", at: 0.4, len: 0.6, hz: [300, 780, 640], mouth: [RR, EE, AH], rough: 0.8, breath: 0.25, attack: 0.05, release: 0.18 },
      ],
    },
    rage: {
      gain: 0.26,
      parts: [
        { say: "throat", len: 0.7, hz: [480, 880, 960], mouth: [AH, EE], rough: 0.75, breath: 0.25, attack: 0.1, release: 0.1 },
        { say: "throat", len: 0.7, hz: [92, 124], mouth: [RR, RR], rough: 0.8, vol: 0.6, attack: 0.1, release: 0.1 },
      ],
    },
    hurt: {
      gain: 0.25,
      parts: [
        { say: "bones", len: 0.08, hz: [620, 380], knocks: 3 },
        { say: "throat", len: 0.16, hz: [240, 170], mouth: [UH, RR], rough: 0.8, breath: 0.3, vol: 0.7, release: 0.08 },
      ],
    },
    die: {
      gain: 0.4,
      parts: [
        { say: "throat", len: 0.6, hz: [860, 420, 160], mouth: [EE, UH, OO], rough: 0.85, breath: 0.3, vol: 0.8, release: 0.12 },
        { say: "bones", at: 0.45, len: 0.8, hz: [520, 170], knocks: 16, bunch: 1.6 },
        { say: "thud", at: 0.45, len: 0.42, hz: [92, 28] },
        { say: "hiss", at: 0.45, len: 0.6, hz: [600, 160], vol: 0.5, attack: 0.01, release: 0.4 },
      ],
    },
  },
};

export const CRY_NAMES = Object.entries(SCORES).flatMap(([kind, moods]) => Object.keys(moods).map((m) => `${kind}-${m}` as Cry));
export const isCry = (name: string): name is Cry => name.includes("-");
const score = (name: Cry): Score => {
  const [kind, mood] = name.split("-") as [Kind, Mood];
  return SCORES[kind][mood];
};

/** Where a path of values has got to, `u` of the way along it. */
function along(path: readonly number[], u: number): number {
  const p = Math.min(1, u) * (path.length - 1);
  const i = Math.min(path.length - 2, Math.floor(p));
  return path.length === 1 ? path[0] : path[i] * (path[i + 1] / path[i]) ** (p - i);
}
const RELEASE = 0.06;
const ends = (s: Score) => Math.max(...s.parts.map((p) => (p.at ?? 0) + p.len + (p.release ?? RELEASE)));

/** How loud a part is at `t` seconds into itself. */
function shape(p: Part, t: number): number {
  const release = p.release ?? RELEASE;
  let v = Math.min(1, t / (p.attack ?? 0.012));
  if (t > p.len) v *= Math.max(0, 1 - (t - p.len) / release) ** 2;
  if (p.beat) v *= 0.06 + 0.94 * Math.max(0, Math.sin(Math.PI * ((t * p.beat) % 1))) ** 0.8;
  return v * (p.vol ?? 1);
}

/** When each knock of a rattle falls, how loud and how high. */
function rattle(p: Part): { at: number; vol: number; hz: number }[] {
  const roll = dice(Math.round(p.hz[0] * 7 + p.len * 1000));
  const n = p.knocks ?? 6;
  return Array.from({ length: n }, (_, i) => {
    const u = Math.min(1, Math.max(0, (i + roll() * 0.3) / n));
    return { at: u ** (p.bunch ?? 1) * p.len, vol: 0.75 + roll() * 0.25, hz: along(p.hz, u) * (1 + roll() * 0.16) };
  });
}

const TAU = Math.PI * 2;

function voice(out: Float32Array, rate: number, p: Part, seed: number): void {
  const start = Math.floor((p.at ?? 0) * rate);
  const count = Math.min(out.length - start, Math.ceil((p.len + (p.release ?? RELEASE)) * rate));
  const roll = dice(seed);
  if (p.say === "bones") {
    // Two notes that have nothing to do with each other, and gone at once.
    for (const k of rattle(p)) {
      const from = start + Math.floor(k.at * rate);
      for (let i = 0; i < rate * 0.05 && from + i < out.length; i++) {
        const t = i / rate;
        const v = Math.sin(t * k.hz * TAU) + Math.sin(t * k.hz * 2.71 * TAU) * 0.5 + (t < 0.002 ? roll() * 0.8 : 0);
        out[from + i] += v * Math.exp(-t * 115) * k.vol * (p.vol ?? 1);
      }
    }
    return;
  }
  // Three notes a mouth holds; each is a pair of its last values.
  const held = [0, 0, 0, 0, 0, 0];
  const turn = [0, 0, 0];
  const keep = [0, 0, 0];
  const lift = [0, 0, 0];
  let phase = 0;
  let growl = 0;
  let shake = 0;
  let chest = 0;
  const under = 1 - Math.exp((-TAU * 350) / rate);
  for (let i = 0; i < count; i++) {
    const t = i / rate;
    const u = t / p.len;
    const env = shape(p, t);
    const hz = along(p.hz, u);
    let v = 0;
    if (p.say === "thud") {
      phase += hz / rate;
      v = Math.sin(phase * TAU) * Math.exp((-t * 4) / p.len);
    } else {
      const throat = p.say === "throat";
      if (i % 32 === 0) {
        const m = p.mouth ?? [AH];
        const f1 = throat ? along(m.map((x) => x[0]), u) : hz;
        const f2 = throat ? along(m.map((x) => x[1]), u) : hz * 1.35;
        [f1, f2, Math.max(2900, f2 * 1.4)].forEach((f, k) => {
          keep[k] = Math.exp((-Math.PI * (throat ? 90 + k * 60 : hz * 0.45)) / rate);
          const w = (TAU * Math.min(f, rate * 0.45)) / rate;
          turn[k] = 2 * keep[k] * Math.cos(w);
          // So that each lets its own note through at the height it came in.
          lift[k] = (1 - keep[k]) * Math.sqrt(1 - 2 * keep[k] * Math.cos(2 * w) + keep[k] ** 2);
        });
      }
      let push = roll();
      if (throat) {
        const rough = p.rough ?? 0;
        shake += (roll() - shake) * 0.004;
        phase += (hz * (1 + shake * (0.25 + rough) + Math.sin(t * 36) * 0.012)) / rate;
        // Folds that open slowly and shut at once, and every other time badly.
        const at = phase % 1;
        const air = push * (0.35 + 0.65 * (at < 0.6 ? 1 : 0.2));
        growl += ((phase % 2 < 1 ? 1 : 1 - rough * 0.75) - growl) * 0.05;
        const breath = p.breath ?? 0.1;
        push = ((at < 0.92 ? at / 0.46 - 1 : 1 - (at - 0.92) / 0.04) * (1 - breath) + air * breath * 1.5) * growl;
        push *= 1 + shake * rough * 5;
      }
      for (let k = 0; k < (throat ? 3 : 2); k++) {
        const now = push * lift[k] + turn[k] * held[k * 2] - keep[k] * keep[k] * held[k * 2 + 1];
        held[k * 2 + 1] = held[k * 2];
        held[k * 2] = now;
        v += now * [1, 0.9, 0.5][k];
      }
      if (throat) {
        v += push * 0.03;
        // What is left at the bottom is a hum, and small speakers have no bottom.
        chest += (v - chest) * under;
        v -= chest * 0.8;
      }
    }
    out[start + i] += v * env * (p.say === "hiss" ? 0.8 : 1);
  }
}

/** One voice, from the sixteen-bit machine. */
export function renderCry(name: Cry, rate: number): Float32Array<ArrayBuffer> {
  const s = score(name);
  const out = new Float32Array(Math.ceil(ends(s) * rate));
  s.parts.forEach((p, i) => {
    // Each part to the same height first, so `vol` means the same for all of them.
    const one = new Float32Array(out.length);
    voice(one, rate, { ...p, vol: 1 }, name.length * 131 + i * 17 + 5);
    let peak = 1e-6;
    for (const v of one) peak = Math.max(peak, Math.abs(v));
    for (let k = 0; k < out.length; k++) out[k] += (one[k] / peak) * (p.vol ?? 1);
  });
  finish(out, rate, s.gain);
  const tail = Math.min(out.length, Math.floor(rate * 0.006));
  for (let i = 0; i < tail; i++) out[out.length - 1 - i] *= i / tail;
  return out;
}

/** The same, for the chip: three channels, fifty steps a second. */
export function chipCry(name: Cry): Program {
  const s = score(name);
  const knocks = s.parts.map((p) => (p.say === "bones" ? rattle(p) : []));
  return {
    frames: Math.ceil(ends(s) * 50),
    gain: s.gain * 0.9,
    at: (n) =>
      s.parts
        .map((p, i) => {
          const t = n / 50 - (p.at ?? 0);
          if (t < 0) return { vol: 0 };
          if (p.say === "bones") {
            const k = knocks[i].findLast((x) => x.at <= t + 0.019);
            const age = k ? t - k.at : 9;
            return k && age < 0.045 ? { hz: k.hz, vol: 14 - age * 180 } : { vol: 0 };
          }
          const hz = along(p.hz, t / p.len);
          const loud = shape(p, Math.max(0.01, t));
          const vol = loud < 0.05 ? 0 : 15 + Math.log10(loud) / 0.15;
          if (p.say === "thud") return { hz: Math.max(30, hz), vol: vol - (t / p.len) * 9 };
          if (p.say === "hiss") return { noise: Math.max(1, 15000 / hz), vol };
          // It cannot growl, but it can jump between two notes as fast as it can be told to.
          const wide = 1 + (p.rough ?? 0) * 0.3 * ((n & 1) - 0.5);
          return { hz: hz * wide, vol: vol - (p.breath ?? 0) * 3 };
        })
        .sort((a, b) => b.vol - a.vol)
        .slice(0, 3),
  };
}
