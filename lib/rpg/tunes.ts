// The tunes. What they are written in is in notation.ts, and which of them is
// wanted where is in score.ts.

import { again, broken, held, hits, line, over, rootOf, type Struck, type Tune } from "@/lib/rpg/notation";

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

// ---- Four: the moor again, on a better day.

const HEATH_A = "G D Em C G C D G";
const HEATH_B = "Em Bm C G Am Em C D";
const HEATH_ALL = `${HEATH_A} ${HEATH_B} ${HEATH_A}`;
const HEATH_TUNE = line(0, 3, `D5:2 B4:1 | A4:2 D5:1 | G5:2 F#5:1 | E5:3 | D5:1 G5:1 B5:1 | A5:1.5 G5:.5 E5:1 |
  F#5:2 A5:1 | G5:3`);

const heath: Tune = {
  name: "BELL HEATHER",
  pace: 104,
  beats: 3,
  bars: 24,
  echo: 1,
  parts: [
    { say: "oboe", vol: 0.85, pan: 0.12, notes: [...HEATH_TUNE, ...line(16, 3, "| | | -:1 G5:1 E5:1 | | | | -:1 D5:1 B4:1")] },
    {
      say: "flute",
      vol: 0.95,
      pan: -0.12,
      notes: [
        ...line(8, 3, `B5:2 G5:1 | F#5:2 D5:1 | E5:1 G5:1 C6:1 | B5:2 D5:1 | C6:1.5 B5:.5 A5:1 | G5:2 E5:1 |
          E5:1 G5:1 E5:1 | D5:2 F#5:1`),
        ...again(HEATH_TUNE, 48),
      ],
    },
    // Under it, when it comes round, a third below for the most part.
    { say: "horn", vol: 0.5, pan: -0.3, notes: line(16, 3, "B4:2 G4:1 | F#4:2 A4:1 | B4:2 B4:1 | G4:3 | B4:1 D5:1 G4:1 | E4:2 G4:1 | A4:2 F#4:1 | G4:3") },
    { say: "lute", vol: 0.8, pan: 0.35, notes: over(0, 3, HEATH_ALL, broken(50, [0, 2, 3, 4, 3, 2], 0.5, 1.2)) },
    { say: "strings", vol: 0.24, pan: -0.35, notes: over(8, 3, `${HEATH_B} ${HEATH_A}`, held(55, 2.9)) },
    { say: "bass", vol: 0.9, pan: 0, notes: over(0, 3, HEATH_ALL, (c) => [{ at: 0, len: 2, key: rootOf(c, 36), vol: 1 }]) },
    { say: "bell", vol: 0.45, pan: 0.5, notes: line(7, 3, "-:1 D6:1 G6:1 | | | | | | | | | | | | | | | | -:1 B5:1 D6:1") },
  ],
};

// ---- Five: high up, where a horn is a long time coming back.

const HIGH_A = "Bm G D A Bm G Em F#";
const HIGH_B = "G A Bm D Em G A Bm";
const HIGH_ALL = `${HIGH_A} ${HIGH_B}`;
const CALL = line(0, 4, `F#4:1.5 B4:.5 D5:2 | D5:1 B4:1 G4:2 | A4:1.5 D5:.5 F#5:2 | E5:3 C#5:1 | D5:1.5 C#5:.5 B4:2 |
  B4:1 D5:1 G5:2 | G5:1 F#5:.5 E5:.5 B4:2 | C#5:2 A#4:2`);

const high: Tune = {
  name: "THE HIGH COLD",
  pace: 76,
  beats: 4,
  bars: 16,
  echo: 1.5,
  parts: [
    { say: "horn", vol: 1.1, pan: -0.15, notes: [...CALL, ...line(8, 4, "D4:4 | E4:4 | F#4:4 | F#4:4 | G4:4 | G4:4 | E4:2 A4:2 | F#4:4")] },
    {
      say: "flute",
      vol: 0.9,
      pan: 0.2,
      notes: line(8, 4, `B5:1.5 A5:.5 G5:1 D5:1 | C#6:1.5 B5:.5 A5:1 E5:1 | D6:2 C#6:1 B5:1 | A5:3 F#5:1 |
        G5:1 B5:1 E6:1.5 D6:.5 | D6:1 B5:1 G5:2 | A5:1 C#6:1 E5:1 A5:1 | B5:4`),
    },
    { say: "strings", vol: 0.42, pan: -0.35, notes: over(0, 4, HIGH_ALL, held(54, 3.95)) },
    { say: "strings", vol: 0.2, pan: 0.35, notes: over(8, 4, HIGH_B, held(66, 3.95)) },
    { say: "harp", vol: 0.55, pan: 0.4, notes: over(4, 4, HIGH_ALL.split(" ").slice(4).join(" "), broken(47, [0, 2, 4, 5, 7, 5, 4, 2], 0.5, 1.8)) },
    { say: "bass", vol: 0.9, pan: 0, notes: over(0, 4, HIGH_ALL, (c) => [{ at: 0, len: 3.7, key: rootOf(c, 35), vol: 1 }]) },
    { say: "timpani", vol: 0.45, pan: -0.1, notes: [0, 32].flatMap((at) => [{ at, len: 2, key: 35, vol: 1 }, { at: at + 1.5, len: 1, key: 35, vol: 0.4 }]) },
    { say: "cymbal", vol: 0.4, pan: 0.25, notes: [{ at: 28, len: 4, key: 1, vol: 1 }] },
  ],
};

// ---- Six: sand, and what the heat does to a tune.

const SAND_A = "E E F E Am E F E";
const SAND_B = "Am Am Dm E F C Dm E";
const SAND_C = "E F E Dm Am F E E";
const SAND_ALL = `${SAND_A} ${SAND_B} ${SAND_C}`;

const sand: Tune = {
  name: "THE SAND REMEMBERS",
  pace: 98,
  beats: 4,
  bars: 24,
  echo: 0.75,
  parts: [
    {
      say: "oboe",
      vol: 0.95,
      pan: 0.1,
      notes: [
        ...line(0, 4, `B4:1 C5:.5 B4:.5 A4:.5 G#4:.5 B4:1 | E5:3 -:1 | F5:1 E5:.5 D5:.5 C5:1 A4:1 | B4:3 -:1 |
          A4:.5 B4:.5 C5:1 E5:1.5 D5:.5 | D5:.5 C5:.5 B4:1.5 -:.5 G#4:1 | A4:1 C5:.5 B4:.5 A4:1 F4:1 | G#4:.5 F4:.5 E4:2 -:1`),
        ...line(16, 4, `E5:.5 F5:.5 E5:.5 D5:.5 E5:1 B4:1 | C5:.5 D5:.5 C5:.5 B4:.5 A4:2 | B4:.5 C5:.5 B4:.5 A4:.5 G#4:1 E4:1 |
          F4:1 A4:1 D5:2 | E5:1 C5:.5 D5:.5 E5:1 A5:1 | F5:1.5 E5:.5 D5:.5 C5:.5 A4:1 |
          B4:1 C5:.5 B4:.5 A4:.5 G#4:.5 F4:1 | E4:3 -:1`),
      ],
    },
    {
      say: "strings",
      vol: 0.85,
      pan: -0.15,
      notes: line(8, 4, `E5:2 C5:1 E5:1 | A5:2.5 G5:.5 E5:1 | F5:1.5 E5:.5 D5:1 F5:1 | E5:3 -:1 |
        A5:1.5 G5:.5 F5:1 C5:1 | G5:1.5 F5:.5 E5:2 | D5:1 F5:1 E5:.5 D5:.5 C5:1 | B4:2 G#4:1 B4:1`),
    },
    { say: "lute", vol: 0.85, pan: 0.35, notes: over(0, 4, SAND_ALL, broken(52, [0, 2, 3, 2, 4, 3, 2, 1], 0.5, 0.7)) },
    // One note that never moves, whatever goes over it.
    { say: "reed", vol: 0.32, pan: -0.3, notes: over(0, 4, SAND_ALL, () => [{ at: 0, len: 4, key: 52, vol: 1 }]) },
    { say: "bass", vol: 0.9, pan: 0, notes: over(0, 4, SAND_ALL, (c) => [{ at: 0, len: 1.4, key: rootOf(c, 33), vol: 1 }, { at: 2, len: 1, key: rootOf(c, 33), vol: 0.8 }]) },
    { say: "drum", vol: 1, pan: -0.05, notes: hits(0, 24, 4, 43, [[0, 1], [2, 0.85]]) },
    { say: "drum", vol: 0.6, pan: 0.2, notes: hits(0, 24, 4, 67, [[0.5, 0.9], [1.5, 0.9], [2.75, 0.35], [3, 0.9], [3.5, 0.4], [3.75, 0.3]]) },
    { say: "cymbal", vol: 0.35, pan: 0.3, notes: [28, 60].map((at) => ({ at, len: 4, key: 1, vol: 1 })) },
  ],
};

// ---- Seven: a town that has a wall round it, and is pleased about that.

const JIG_A = "G G C D G Em D G";
const JIG_B = "Em D C G Am Em C D Em D C G Am D G G";
const JIG_ALL = `${JIG_A} ${JIG_A} ${JIG_B}`;
const JIG = line(0, 6, `D5:2 B4:1 G4:1 B4:1 D5:1 | G5:2 F#5:1 G5:1 D5:1 B4:1 | C5:1 E5:1 G5:1 E5:2 C5:1 |
  A4:1 D5:1 F#5:1 A5:2 F#5:1 | G5:1 F#5:1 G5:1 D5:1 B4:1 D5:1 | E5:2 G5:1 B5:1 A5:1 G5:1 |
  F#5:1 A5:1 F#5:1 D5:1 E5:1 F#5:1 | G5:3 G5:2 D5:1`);

const jig: Tune = {
  name: "MARKET DAY",
  // Two in a bar, counted in the small beats, of which each has three.
  pace: 336,
  beats: 6,
  bars: 32,
  echo: 3,
  parts: [
    {
      say: "flute",
      vol: 1,
      pan: 0.12,
      notes: [
        ...JIG,
        ...again(JIG, 48),
        ...line(16, 6, `E5:1 F#5:1 G5:1 B5:2 G5:1 | F#5:1 E5:1 D5:1 A5:2 F#5:1 | E5:1 D5:1 C5:1 G5:2 E5:1 | D5:3 B4:2 D5:1 |
          C5:1 E5:1 A5:1 A5:2 G5:1 | G5:1 F#5:1 E5:1 B4:2 E5:1 | C5:1 E5:1 G5:1 E5:1 D5:1 C5:1 | D5:1 F#5:1 A5:1 F#5:2 D5:1 |
          E5:1 F#5:1 G5:1 B5:2 G5:1 | A5:1 F#5:1 D5:1 F#5:2 A5:1 | G5:1 E5:1 C5:1 E5:2 G5:1 | B5:2 A5:1 G5:1 D5:1 B4:1 |
          C5:1 D5:1 E5:1 A5:2 E5:1 | F#5:1 A5:1 F#5:1 D5:1 E5:1 F#5:1 | G5:1 D5:1 B4:1 G4:1 B4:1 D5:1 | G5:3 G5:2 -:1`),
      ],
    },
    { say: "oboe", vol: 0.55, pan: -0.2, notes: [...again(JIG, 48, -12), ...line(24, 6, "G4:3 E4:3 | F#4:3 A4:3 | G4:3 E4:3 | D4:3 G4:3 | E4:3 A4:3 | F#4:3 D4:3 | G4:3 B4:3 | G4:5 -:1")] },
    {
      say: "lute",
      vol: 0.85,
      pan: 0.35,
      notes: over(0, 6, JIG_ALL, (c) => [2, 5].flatMap((at) => held(55, 0.8)(c).map((n) => ({ ...n, at, vol: at === 2 ? 0.8 : 0.65 })))),
    },
    { say: "bass", vol: 0.9, pan: 0, notes: over(0, 6, JIG_ALL, (c) => [{ at: 0, len: 1.8, key: rootOf(c, 36), vol: 1 }, { at: 3, len: 1.5, key: rootOf(c, 36) + 7, vol: 0.75 }]) },
    { say: "drum", vol: 0.8, pan: -0.1, notes: hits(4, 28, 6, 45, [[0, 1], [3, 0.8]]) },
    { say: "drum", vol: 0.4, pan: 0.15, notes: hits(4, 28, 6, 69, [[2, 0.9], [4, 0.4], [5, 0.9]]) },
  ],
};

// ---- Eight: big slow things that live in holes.

const FEET_A = "Gm Gm Cm D Gm Eb Cm D";
const FEET_B = "Bb F Gm D Eb Cm D Gm";
const FEET_ALL = `${FEET_A} ${FEET_B}`;

const feet: Tune = {
  name: "HEAVY FEET",
  pace: 80,
  beats: 4,
  bars: 16,
  echo: 1,
  parts: [
    {
      say: "reed",
      vol: 1.2,
      pan: 0.1,
      notes: [
        ...line(0, 4, `G3:1 Bb3:.5 A3:.5 G3:1 D3:1 | G3:.5 A3:.5 Bb3:1 D4:2 | Eb4:1 D4:.5 C4:.5 G3:1 C4:1 | D4:1 C4:.5 A3:.5 F#3:2 |
          G3:1 Bb3:.5 A3:.5 G3:1 D3:1 | G3:.5 Bb3:.5 Eb4:1 G4:1.5 F4:.5 | Eb4:1 C4:1 G3:1 Eb4:1 | D4:1.5 C4:.5 A3:1 F#3:1`),
        ...line(8, 4, "Bb2:1 D3:1 F3:2 | A2:1 C3:1 F3:2 | G2:1 Bb2:1 D3:2 | F#2:1 A2:1 D3:2 | G2:1 Bb2:1 Eb3:2 | G2:1 C3:1 Eb3:2 | D3:1 C3:1 A2:1 F#2:1 | G2:3 -:1"),
      ],
    },
    {
      say: "horn",
      vol: 1,
      pan: -0.2,
      notes: line(8, 4, `D4:1.5 F4:.5 Bb4:2 | A4:1 G4:.5 F4:.5 C4:2 | Bb4:1.5 A4:.5 G4:1 D4:1 | F#4:2 A4:2 |
        G4:1.5 F4:.5 Eb4:1 Bb4:1 | G4:1 Eb4:1 C4:1 Eb4:1 | D4:1 F#4:.5 A4:.5 C5:1 A4:1 | G4:3 -:1`),
    },
    { say: "strings", vol: 0.55, pan: 0.35, notes: over(4, 4, FEET_ALL.split(" ").slice(4).join(" "), (c) => [1, 3].flatMap((at) => held(55, 0.35)(c).map((n) => ({ ...n, at })))) },
    { say: "choir", vol: 0.25, pan: 0, notes: over(8, 4, FEET_B, held(50, 3.9)) },
    { say: "bass", vol: 1.1, pan: 0, notes: over(0, 4, FEET_ALL, (c) => [{ at: 0, len: 0.8, key: rootOf(c, 31), vol: 1 }, { at: 2, len: 0.8, key: rootOf(c, 31), vol: 0.85 }]) },
    { say: "timpani", vol: 0.8, pan: -0.1, notes: over(0, 4, FEET_ALL, (c, b) => [0, 2, ...(b % 4 === 3 ? [3, 3.5] : [])].map((at) => ({ at, len: 1, key: rootOf(c, 31), vol: at ? 0.6 : 1 }))) },
    { say: "bell", vol: 0.35, pan: 0.5, notes: line(1, 4, "-:3.5 D6:.5 | | -:2.5 A5:.5 -:1 | | | -:3.5 G5:.5 | | -:1.5 F6:.5 -:2 | | | | -:2.5 Eb6:.5 -:1") },
  ],
};

// ---- Nine: between walls, and the same wall again.

const TURN_A = "Cm Db Cm Bdim Fm Db G G";
const TURN_B = "Ab Fm Db Cm Ab Ddim G Cm";
const TURN_ALL = `${TURN_A} ${TURN_B}`;

const turning: Tune = {
  name: "NO WAY BUT ON",
  pace: 72,
  beats: 4,
  bars: 16,
  echo: 1.5,
  parts: [
    {
      say: "bell",
      vol: 1,
      pan: 0.3,
      notes: line(0, 4, `G5:2 Eb5:1 C5:1 | F5:2 Db5:2 | G5:1 Eb5:1 C5:2 | D5:1 F5:1 Ab5:2 | C6:2 Ab5:1 F5:1 | Ab5:2 F5:1 Db5:1 |
        D5:3 B4:1 | B4:3 -:1 | | -:2 C6:1 Ab5:1 | | -:2 G5:1 C6:1 | | | | -:2 Eb6:1 C6:1`),
    },
    {
      say: "flute",
      vol: 0.85,
      pan: -0.2,
      notes: line(8, 4, `Eb5:1.5 F5:.5 Eb5:1 C5:1 | C5:1 Ab4:1 F4:1 Ab4:1 | F5:1.5 Gb5:.5 F5:1 Db5:1 | Eb5:3 D5:1 |
        C5:1 Eb5:1 Ab5:1.5 G5:.5 | F5:1 D5:1 Ab4:2 | B4:1 D5:1 F5:1 D5:1 | C5:3 -:1`),
    },
    { say: "choir", vol: 0.4, pan: 0, notes: over(0, 4, TURN_ALL, held(48, 3.95)) },
    // It goes round in threes under a tune in fours, so that it is never quite where it was.
    { say: "lute", vol: 0.6, pan: 0.4, notes: over(0, 4, TURN_ALL, (c, b) => broken(48, [0, 2, 4], 1.5, 1.4)(c).map((n) => ({ ...n, at: n.at + (b % 3) * 0.5 })).filter((n) => n.at < 4)) },
    { say: "strings", vol: 0.2, pan: -0.4, notes: over(8, 4, TURN_B, held(67, 3.9)) },
    { say: "bass", vol: 0.95, pan: 0, notes: over(0, 4, TURN_ALL, (c) => [{ at: 0, len: 3.6, key: rootOf(c, 31), vol: 1 }]) },
    { say: "drum", vol: 0.6, pan: 0, notes: Array.from({ length: 8 }, (_, i) => [{ at: i * 8, len: 0.5, key: 36, vol: 1 }, { at: i * 8 + 0.5, len: 0.5, key: 36, vol: 0.6 }]).flat() },
  ],
};

// ---- Ten: a long way up, or a long way down with the lights on.

const AIR_A = "D E F#m A D E A A";
const AIR_B = "Bm F#m D E D Bm E A";
const AIR_ALL = `${AIR_A} ${AIR_B}`;

const above: Tune = {
  name: "ABOVE EVERYTHING",
  pace: 84,
  beats: 4,
  bars: 16,
  echo: 0.75,
  parts: [
    {
      say: "flute",
      vol: 0.9,
      pan: 0.15,
      notes: [
        ...line(0, 4, `A5:3 F#5:1 | G#5:2 B5:2 | A5:1.5 G#5:.5 F#5:2 | E5:3 C#5:1 | D5:1 F#5:1 A5:2 | B5:1.5 A5:.5 G#5:1 E5:1 |
          C#6:3 B5:1 | A5:4`),
        ...line(12, 4, "D6:2 A5:1 F#5:1 | F#5:1 B5:1 D6:1 C#6:1 | B5:2 G#5:1 E5:1 | A5:4"),
      ],
    },
    {
      say: "strings",
      vol: 0.8,
      pan: -0.15,
      notes: line(8, 4, `D5:1 F#5:1 B5:2 | A5:1 C#6:1 F#5:2 | A5:1.5 B5:.5 A5:1 F#5:1 | E5:1 G#5:1 B5:2 |
        F#5:2 D5:2 | D5:2 F#5:2 | G#5:2 E5:1 B4:1 | C#5:4`),
    },
    { say: "harp", vol: 0.75, pan: 0.38, notes: over(0, 4, AIR_ALL, broken(50, [0, 2, 3, 5, 6, 5, 3, 2], 0.5, 1.8)) },
    { say: "choir", vol: 0.42, pan: 0, notes: over(0, 4, AIR_ALL, held(61, 3.95)) },
    { say: "bass", vol: 0.8, pan: 0, notes: over(0, 4, AIR_ALL, (c) => [{ at: 0, len: 3.6, key: rootOf(c, 33), vol: 1 }]) },
    { say: "bell", vol: 0.5, pan: -0.4, notes: line(3, 4, "-:2 E6:1 A6:1 | | | | -:1 C#6:1 E6:1 A6:1 | | | -:2 F#6:1 A6:1 | | | | | -:1 A6:1 E6:1 C#6:1") },
    { say: "cymbal", vol: 0.35, pan: 0.2, notes: [{ at: 28, len: 4, key: 1, vol: 1 }] },
  ],
};

// ---- Eleven: something on the boil, and best not to ask.

const POT_A = "Em B Em Am Em F B Em";
const POT_B = "Am Em F B Am Em B Em";
const POT_ALL = `${POT_A} ${POT_B} ${POT_A} ${POT_B}`;
const POT = line(0, 3, `B3:1 E4:1 G4:1 | F#4:1 A4:1 D#4:1 | E4:1 G4:1 B4:1 | C5:2 A4:1 | B4:1 G4:1 E4:1 | F4:1 A4:1 C5:1 |
  B4:1 A4:.5 F#4:.5 D#4:1 | E4:2 -:1 | E5:1 C5:1 A4:1 | B4:1 G4:1 E4:1 | C5:1 A4:1 F4:1 | D#5:2 B4:1 |
  C5:.5 D5:.5 C5:1 A4:1 | G4:.5 A4:.5 G4:1 E4:1 | F#4:1 B4:1 D#5:1 | E5:2 -:1`);

const pot: Tune = {
  name: "WHAT IS IN THE POT",
  pace: 132,
  beats: 3,
  bars: 32,
  echo: 1,
  parts: [
    { say: "reed", vol: 1, pan: -0.12, notes: [...POT, ...line(16, 3, "E3:3 | D#3:3 | E3:3 | A3:3 | G3:3 | F3:3 | F#3:2 B3:1 | E3:2 -:1 | A3:3 | G3:3 | F3:3 | F#3:3 | A3:3 | G3:3 | F#3:2 D#3:1 | E3:2 -:1")] },
    { say: "oboe", vol: 0.8, pan: 0.18, notes: again(POT, 48, 12) },
    { say: "strings", vol: 0.5, pan: 0.35, notes: over(0, 3, POT_ALL, (c) => [1, 2].flatMap((at) => held(55, 0.25)(c).map((n) => ({ ...n, at, vol: at === 1 ? 1 : 0.7 })))) },
    { say: "bass", vol: 1, pan: 0, notes: over(0, 3, POT_ALL, (c, b) => [{ at: 0, len: 0.7, key: rootOf(c, 35) + (b % 2 ? 7 : 0), vol: 1 }]) },
    { say: "bell", vol: 0.4, pan: 0.5, notes: line(7, 3, "-:1 E6:1 B5:1 | | | | | | | | -:1 B5:1 E6:1 | | | | | | | | -:1 E6:1 B5:1") },
    { say: "drum", vol: 0.45, pan: 0.1, notes: hits(16, 16, 3, 64, [[1, 0.8], [2, 0.6], [2.5, 0.3]]) },
  ],
};

// ---- Twelve: under a great deal of stone that somebody put there on purpose.

const VAULT_A = "Dm A Dm Gm Bb F Gm A";
const VAULT_B = "Dm C Bb A Gm Dm A Dm";
const VAULT_ALL = `${VAULT_A} ${VAULT_B}`;

const vault: Tune = {
  name: "UNDER THE STONE",
  pace: 68,
  beats: 4,
  bars: 16,
  echo: 1,
  parts: [
    {
      say: "organ",
      vol: 0.95,
      pan: 0.05,
      notes: [
        ...line(0, 4, `D5:2 F5:1 E5:1 | C#5:2 E5:2 | F5:1.5 G5:.5 A5:2 | Bb5:1 A5:1 G5:2 | F5:2 D5:1 F5:1 | A5:2 C5:2 |
          Bb4:1 D5:1 G5:1 F5:1 | E5:4`),
        ...line(8, 4, "F4:4 | G4:4 | D4:2 F4:2 | E4:4 | D4:2 G4:2 | F4:4 | C#4:4 | D4:4"),
      ],
    },
    {
      say: "choir",
      vol: 0.9,
      pan: -0.1,
      notes: line(8, 4, `A5:2 F5:1 D5:1 | G5:2 E5:1 C5:1 | F5:2 D5:1 Bb4:1 | E5:3 C#5:1 | D5:1 G5:1 Bb5:2 | A5:2 F5:2 |
        E5:1.5 F5:.5 E5:1 C#5:1 | D5:4`),
    },
    { say: "organ", vol: 0.3, pan: -0.3, notes: over(0, 4, VAULT_ALL, held(50, 3.9)) },
    // Somebody walking about down there, evenly.
    {
      say: "bass",
      vol: 0.95,
      pan: 0,
      notes: over(0, 4, VAULT_ALL, (c) => {
        const r = rootOf(c, 33);
        const third = c.endsWith("m") ? 3 : 4;
        return [r, r + third, r + 7, r + third].map((key, at) => ({ at, len: 0.9, key, vol: at ? 0.8 : 1 }));
      }),
    },
    { say: "timpani", vol: 0.45, pan: -0.1, notes: [0, 16, 32, 48].map((at) => ({ at, len: 2, key: 38, vol: 1 })) },
    { say: "bell", vol: 0.3, pan: 0.45, notes: line(3, 4, "-:3 D6:1 | | | | -:3 A5:1 | | | | -:3 C#6:1") },
  ],
};

// ---- Thirteen: they have seen him.

const STAND_A = "Dm Dm Bb C Dm Dm Gm A";
const STAND_B = "Bb C Dm F Gm Bb A A";
const STAND_ALL = `${STAND_A} ${STAND_B}`;

const stand: Tune = {
  name: "STAND YOUR GROUND",
  pace: 152,
  beats: 4,
  bars: 16,
  echo: 0.5,
  parts: [
    {
      say: "brass",
      vol: 0.95,
      pan: 0.08,
      notes: [
        ...line(0, 4, `D5:1.5 A4:.5 D5:.5 E5:.5 F5:1 | E5:.5 F5:.5 E5:.5 D5:.5 A4:2 | Bb4:1 D5:1 F5:1.5 E5:.5 | E5:1 D5:.5 C5:.5 E5:2 |
          D5:1.5 A4:.5 D5:.5 E5:.5 F5:1 | A5:1.5 G5:.5 F5:1 D5:1 | Bb5:1 A5:.5 G5:.5 D5:1 G5:1 | E5:1 F5:.5 E5:.5 C#5:2`),
        // Only the edges of it, while the strings have the tune.
        ...line(8, 4, "Bb4:.5 -:1 Bb4:.5 D5:1 -:1 | C5:.5 -:1 C5:.5 E5:1 -:1 | A4:.5 -:1 A4:.5 D5:1 -:1 | A4:.5 -:1 A4:.5 C5:1 -:1 | Bb4:.5 -:1 Bb4:.5 D5:1 -:1 | Bb4:.5 -:1 Bb4:.5 D5:1 -:1 | A4:1 C#5:1 E5:1 C#5:1 | A4:1 C#5:1 E5:1 G5:1"),
      ],
    },
    {
      say: "strings",
      vol: 1,
      pan: -0.12,
      notes: line(8, 4, `F5:3 D5:1 | G5:3 E5:1 | A5:2 F5:1 D5:1 | C5:1 F5:1 A5:2 | Bb5:1.5 A5:.5 G5:1 D5:1 | F5:1 D5:1 Bb4:1 D5:1 |
        E5:1.5 F5:.5 E5:1 C#5:1 | A4:1 C#5:1 E5:1 G5:1`),
    },
    { say: "strings", vol: 0.75, pan: 0.38, notes: over(0, 4, STAND_ALL, broken(50, [0, 0, 1, 0, 2, 0, 1, 0], 0.5, 0.25)) },
    { say: "horn", vol: 0.5, pan: -0.32, notes: over(0, 4, STAND_ALL, held(53, 3.6)) },
    { say: "bass", vol: 1.05, pan: 0, notes: over(0, 4, STAND_ALL, (c) => [0, 1, 1.5, 2, 3, 3.5].map((at) => ({ at, len: 0.4, key: rootOf(c, 33) + (at === 3.5 ? 7 : 0), vol: at % 2 ? 0.75 : 1 }))) },
    { say: "timpani", vol: 0.9, pan: -0.1, notes: over(0, 4, STAND_ALL, (c, b) => [0, 1.5, ...(b % 4 === 3 ? [2.5, 3, 3.25, 3.5, 3.75] : [3])].map((at) => ({ at, len: 0.5, key: rootOf(c, 33), vol: at === 0 ? 1 : 0.7 }))) },
    { say: "snare", vol: 1.1, pan: 0.14, notes: hits(0, 16, 4, 1, [[1, 1], [2.5, 0.5], [3, 1], [3.5, 0.4], [3.75, 0.55]]) },
    { say: "cymbal", vol: 0.8, pan: 0.25, notes: [0, 32].map((at) => ({ at, len: 0.1, key: 1, vol: 1 })) },
  ],
};

// ---- Fourteen: it is a good deal bigger than he is.

const HUGE_A = "Cm Cm Ab G Cm Fm Db G";
const HUGE_B = "Ab Bb Cm Eb Fm Db G G";
const HUGE_ALL = `${HUGE_A} ${HUGE_B}`;
/** Three, three and two. */
const LURCH = [0, 1.5, 3];

const huge: Tune = {
  name: "BIGGER THAN YOU",
  pace: 144,
  beats: 4,
  bars: 16,
  echo: 0.5,
  parts: [
    {
      say: "choir",
      vol: 1.1,
      pan: 0,
      notes: line(0, 4, `C5:3 G4:1 | Eb5:2 D5:1 C5:1 | C5:2 Ab4:1 C5:1 | B4:3 D5:1 | C5:2 D5:1 Eb5:1 | F5:2 Eb5:1 C5:1 |
        Db5:2 F5:1 Ab5:1 | G5:3 -:1 | C5:4 | D5:4 | Eb5:4 | G5:4 | Ab5:4 | F5:4 | D5:4 | B4:3 -:1`),
    },
    {
      say: "brass",
      vol: 1,
      pan: 0.1,
      notes: line(8, 4, `Eb5:1.5 C5:.5 Ab4:1 C5:1 | F5:1.5 D5:.5 Bb4:1 D5:1 | G5:1.5 Eb5:.5 C5:1 Eb5:1 | Bb5:1.5 G5:.5 Eb5:2 |
        Ab5:1.5 G5:.5 F5:1 C5:1 | F5:1.5 Eb5:.5 Db5:1 Ab4:1 | B4:1 D5:1 G5:1 F5:1 | D5:1 B4:1 G4:2`),
    },
    { say: "brass", vol: 0.75, pan: -0.25, notes: over(0, 4, HUGE_ALL, (c) => LURCH.map((at) => ({ at, len: at === 3 ? 0.9 : 1.2, key: rootOf(c, 43), vol: at ? 0.85 : 1 }))) },
    { say: "organ", vol: 0.4, pan: -0.2, notes: over(0, 4, HUGE_ALL, held(48, 3.9)) },
    { say: "strings", vol: 0.7, pan: 0.38, notes: over(0, 4, HUGE_ALL, broken(55, [2, 1, 0, 2, 1, 0, 2, 1], 0.5, 0.28)) },
    { say: "bass", vol: 1.1, pan: 0, notes: over(0, 4, HUGE_ALL, (c) => LURCH.map((at) => ({ at, len: at === 3 ? 0.8 : 1.2, key: rootOf(c, 31), vol: 1 }))) },
    { say: "timpani", vol: 1, pan: -0.1, notes: over(0, 4, HUGE_ALL, (c) => [...LURCH, 3.5].map((at) => ({ at, len: 0.6, key: rootOf(c, 31), vol: at === 0 ? 1 : 0.75 }))) },
    { say: "snare", vol: 0.9, pan: 0.14, notes: hits(4, 12, 4, 1, [[1, 0.9], [2.25, 0.35], [2.5, 0.5], [3, 0.9]]) },
    { say: "cymbal", vol: 0.9, pan: 0.25, notes: [0, 16, 32, 48].map((at) => ({ at, len: 0.1, key: 1, vol: 1 })) },
  ],
};

/** Every one of them, by the name the rest of the game knows it by. */
export const TUNES = { moor, heath, ride, ley, high, sand, jig, feet, turning, above, pot, vault, stand, huge } as const satisfies Record<string, Tune>;
export type TuneId = keyof typeof TUNES;
export const TUNE_IDS = Object.keys(TUNES) as readonly TuneId[];
/** How long one goes on before it comes round, in seconds. */
export const lasts = (id: TuneId): number => (TUNES[id].bars * TUNES[id].beats * 60) / TUNES[id].pace;
