// Sound, as the 128K's AY-3-8912 would make it.
//
// The chip has three square-wave channels and one noise source, sixteen
// logarithmic volume steps, and a program that pokes its registers fifty times
// a second. So an effect here is a little program: for frame n, what are the
// pitch, the noise and the volume of each channel? `render` runs one into
// samples with no browser in sight; SoundPlayer is the only part that needs one.

import { renderSampled } from "@/lib/rpg/sampled";

/** What the game can ask to be heard. */
export type Cue =
  | "bolt"
  | "hit"
  | "slain"
  | "banished"
  | "doorOpen"
  | "doorShut"
  | "talk"
  | "page"
  | "take"
  | "bless"
  | "map"
  | "stairs";

/** What is going on all the time behind that. */
export type Air = "wind" | "night" | "fire" | "hall";

/** The mage under way. He has no feet to hear: it is one unbroken sound. */
export type Motion = "glide";

/** One channel for one fiftieth of a second. Zero hertz or noise is off. */
interface Voice {
  hz?: number;
  noise?: number;
  vol: number;
}
interface Program {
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
  // Flesh goes down heavily, in two falls.
  slain: {
    frames: 34,
    gain: 0.36,
    at: (n) => [
      { hz: Math.max(45, 330 - n * 11 + (n % 4) * 14), vol: fade(n, 14, 0.45) },
      { noise: 14 + (n >> 1), vol: n < 12 ? fade(n, 14, 1.2) : fade(n - 14, n < 14 ? 0 : 13, 1) },
    ],
  },
  // A spirit goes up and out.
  banished: {
    frames: 44,
    gain: 0.26,
    at: (n) => [
      { hz: 330 * 1.035 ** n + Math.sin(n * 1.3) * 18, vol: fade(n, 13, 0.3) },
      { hz: 495 * 1.035 ** n - Math.sin(n * 1.1) * 18, vol: fade(n, 10, 0.24) },
      { noise: Math.max(1, 14 - n / 3), vol: fade(n, 7, 0.18) },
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
};

export const CUE_NAMES = Object.keys(CUES) as Cue[];
export const AIR_NAMES = Object.keys(AIRS) as (Air | Motion)[];

/** Run a program through the chip. */
export function render(name: Cue | Air | Motion, rate: number): Float32Array<ArrayBuffer> {
  const program = name in CUES ? CUES[name as Cue] : AIRS[name as Air | Motion];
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
  if (name in CUES) {
    const tail = Math.min(out.length, Math.floor(rate * 0.004));
    for (let i = 0; i < tail; i++) out[out.length - 1 - i] *= i / tail;
  }
  return out;
}

const VOLUME = 0.8;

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
  private gliding: { node: AudioBufferSourceNode; gain: GainNode } | null = null;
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
    }
    if (this.ctx.state === "suspended" && !document.hidden) void this.ctx.resume();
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

  private buffer(name: Cue | Air | Motion): AudioBuffer | null {
    if (!this.ctx) return null;
    const key = `${this.sampled}|${name}`;
    let hit = this.made.get(key);
    if (!hit) {
      const data = (this.sampled ? renderSampled : render)(name, this.ctx.sampleRate);
      hit = this.ctx.createBuffer(1, data.length, this.ctx.sampleRate);
      hit.copyToChannel(data, 0);
      this.made.set(key, hit);
    }
    return hit;
  }

  play(name: Cue): void {
    if (this.quiet || !this.ctx || !this.out || this.ctx.state !== "running") return;
    const node = this.ctx.createBufferSource();
    node.buffer = this.buffer(name);
    node.connect(this.out);
    if (this.sampled && this.echo) node.connect(this.echo);
    node.start();
  }

  /** Change machines. Whatever is sounding all the time starts again on the new one. */
  setSampled(on: boolean): void {
    if (on === this.sampled) return;
    this.sampled = on;
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    for (const held of [this.air, this.gliding]) {
      held?.gain.gain.setTargetAtTime(0, now, 0.08);
      held?.node.stop(now + 0.6);
    }
    this.air = null;
    this.gliding = null;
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

  /** How fast he is moving, 0 at rest to 1 at full tilt. */
  setGlide(speed: number): void {
    if (!this.ctx || !this.out) return;
    if (!this.gliding) {
      if (speed <= 0) return;
      const gain = this.ctx.createGain();
      gain.gain.value = 0;
      const node = this.ctx.createBufferSource();
      node.buffer = this.buffer("glide");
      node.loop = true;
      node.connect(gain).connect(this.out);
      node.start();
      this.gliding = { node, gain };
    }
    this.gliding.gain.gain.setTargetAtTime(speed, this.ctx.currentTime, 0.12);
  }

  close(): void {
    this.closed = true;
    void this.ctx?.close();
    this.ctx = null;
    this.out = null;
    this.echo = null;
    this.air = null;
    this.gliding = null;
  }
}
