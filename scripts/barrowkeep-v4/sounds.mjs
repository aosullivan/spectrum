// Every effect, as numbers for one short player in the interrupt. All on
// channel C, so none of them ever costs the music a note.
//   frames, loudness, fade (drops one every 2^fade frames; 0 holds),
//   period (110838 / Hz), slide a frame, wobble added on alternate pairs of
//   frames, noise pitch (0 none, 31 lowest), and what follows it.
import { SOUNDS } from "./story.mjs";
const S = {
  SWING: [8, 9, 2, 90, 16, 0, 0], HIT: [9, 12, 3, 700, 64, 0, 0], HURT: [12, 13, 3, 500, 0, 500, 0],
  TAKE: [8, 11, 0, 189, 0, 0, 0, "TAKE2"], TAKE2: [8, 11, 0, 141, 0, 0, 0, "TAKE3"], TAKE3: [16, 11, 1, 94, 0, 0, 0],
  GATE: [44, 11, 3, 2200, 6, 256, 14], BOON: [8, 11, 0, 377, 0, 0, 0, "BOON2"], BOON2: [8, 11, 0, 252, 0, 0, 0, "BOON3"], BOON3: [8, 11, 0, 224, 0, 0, 0, "BOON4"], BOON4: [16, 11, 1, 189, 0, 1, 0],
  BANE: [32, 11, 0, 300, 32, 64, 0], TALK: [5, 8, 1, 240, -8, 60, 0], READ: [5, 7, 1, 420, 10, 0, 0],
  THORN: [11, 14, 1, 400, 40, 0, 5], CLANG: [24, 12, 1, 62, 0, 9, 0], PASS: [12, 9, 1, 1100, -40, 0, 26],
  BELL1: [90, 14, 3, 566, 0, 2, 0], BELL2: [90, 14, 3, 424, 0, 2, 0], BELL3: [90, 14, 3, 283, 0, 1, 0],
  STONE1: [40, 13, 2, 1500, 0, 22, 0], STONE2: [40, 13, 2, 1130, 0, 18, 0], STONE3: [40, 13, 2, 755, 0, 12, 0],
  WRONG: [22, 12, 2, 1200, 30, 300, 0], LEVER: [36, 13, 2, 1600, -10, 800, 18],
  PRAY: [7, 10, 0, 377, 0, 0, 0, "PRAY2"], PRAY2: [7, 10, 0, 317, 0, 0, 0, "PRAY3"], PRAY3: [7, 11, 0, 252, 0, 0, 0, "PRAY4"], PRAY4: [7, 11, 0, 189, 0, 0, 0, "PRAY5"], PRAY5: [48, 12, 2, 126, 0, 1, 0],
  THUNDER: [80, 15, 3, 2600, 14, 300, 31], SILENT: [44, 9, 3, 1500, 8, 0, 0],
  EMBER: [15, 12, 1, 700, -24, 0, 9], RIME: [20, 11, 2, 60, 3, 14, 0], MIRROR: [26, 11, 2, 200, 0, 120, 0], HOLLOW: [30, 12, 2, 1500, -40, 40, 0],
  DEFLECT: [14, 14, 1, 110, -5, 8, 0], BANISH: [16, 13, 0, 150, 40, 0, 4, "BANISH2"], BANISH2: [28, 13, 1, 1800, 20, 0, 28],
  LAID: [10, 10, 0, 504, 0, 0, 0, "LAID2"], LAID2: [10, 10, 0, 377, 0, 0, 0, "LAID3"], LAID3: [36, 11, 2, 252, 0, 1, 0], LIGHT: [11, 10, 1, 170, -9, 0, 0],
  WIND: [17, 11, 0, 2600, -120, 90, 0], THUD: [26, 15, 1, 2800, 40, 0, 30], WOUND: [18, 14, 2, 900, 90, 200, 0], FALL: [50, 15, 0, 500, 40, 140, 16, "FALL2"], FALL2: [90, 15, 3, 2700, 8, 0, 31],
  GIFT: [10, 11, 0, 283, 0, 0, 0, "GIFT2"], GIFT2: [10, 11, 0, 212, 0, 0, 0, "GIFT3"], GIFT3: [36, 12, 2, 141, 0, 1, 0],
  DRINK: [26, 9, 0, 500, -10, 160, 0], BURN: [15, 14, 1, 300, 20, 0, 3], CROWS: [44, 12, 0, 170, 4, 90, 9],
  COIN: [14, 12, 1, 70, 0, 24, 0], CHOP: [30, 15, 1, 1400, -30, 200, 12], RUMBLE: [30, 11, 0, 3000, 4, 200, 31], STOMP: [9, 11, 0, 2600, 60, 0, 28],
};
export const SOUND_BYTES = 10;
export function soundTable() {
  const word = (v) => [v & 255, (v >> 8) & 255], out = Array(SOUND_BYTES).fill(0);
  for (const n of SOUNDS.slice(1)) {
    const d = S[n]; if (!d) throw new Error(`no sound called ${n}`); const [frames, loud, fade, period, slide, wobble, noise, next] = d, last = period + slide * frames;
    if (Math.min(period, last) < 20 || Math.max(period, last) + wobble > 4095 || loud > 15 || noise > 31) throw new Error(`${n} goes out of range`);
    out.push(frames, loud | (noise ? 128 : 0), fade ? (1 << fade) - 1 : 255, ...word(period), ...word(slide), wobble >> 2, noise, next ? SOUNDS.indexOf(next) : 0);
  }
  for (const n of Object.keys(S)) if (!SOUNDS.includes(n)) throw new Error(`${n} is never used`);
  return out;
}
