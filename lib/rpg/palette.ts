// The 15 Spectrum colours as an indexed palette. Every pixel the engine touches
// is a palette index; RGB exists only at present time (and in the CSS shell).
//
// Index layout mirrors the ULA: 0-7 normal, 8-15 bright. Index 8 — bright
// black on real hardware, which does not exist — is the *earth* slot: a tone
// darker than any normal colour that only terrain may emit, and only when
// LOOK.earth is on (see look.ts). With the flag off nothing emits it and the
// strict 15-colour fiction holds.
//
// A *table* is the RGB triples those indices resolve to. The art never
// knows which table is in force, so a region can be repainted wholesale without
// touching a single sprite: see regions.ts for which part of the world gets
// which table.
//
// Above the ULA rows sit the ULAplus rows: value ramps that terrain, sky,
// masonry and distance shading walk, and which sprite art never names
// directly. A real ULAplus part gives 64 colours; this table uses 63 of them,
// and every one is derived from the sixteen a table already declares, so a
// new region palette is still authored as sixteen colours and its weather.

export const K = 0; // black
export const B = 1; // blue
export const R = 2; // red
export const M = 3; // magenta
export const G = 4; // green
export const C = 5; // cyan
export const Y = 6; // yellow
export const W = 7; // white
export const E = 8; // earth: terrain-only deep tone (see look.ts)
export const BB = 9; // bright blue
export const BR = 10; // bright red
export const BM = 11; // bright magenta
export const BG = 12; // bright green
export const BC = 13; // bright cyan
export const BY = 14; // bright yellow
export const BW = 15; // bright white

// ------------------------------------------------------------ ULAplus rows
//
// Each ramp runs dark to light and is *interleaved*: the shades a table
// authors land on the even entries and the engine fills the odd ones with
// their midpoints. So the shipped four-step ladders survive exactly — they
// are the even subset — and every new shade sits between two old ones rather
// than displacing them. That is what makes the old look and the shaded look
// A/B-able: same value curve, sampled twice as finely.
//
// Sprites and the HUD still never name these rows, so the 15-colour art rules
// hold for everything that moves; the ramps are lighting, not paint.

/** Ground: 11 steps, deep soil to lit grass. Evens are the authored soil rows, then G, BG. */
export const RAMP_G0 = 16;
export const RAMP_G_N = 11;
/** Sky: 7 steps, zenith to horizon. Evens are the authored sky rows. */
export const RAMP_S0 = 27;
export const RAMP_S_N = 7;
/** Stone: 7 steps, unlit masonry to a moonlit face. Evens end at W, BW. */
export const RAMP_K0 = 34;
export const RAMP_K_N = 7;
/** Leaf: 7 steps, canopy shadow to lit foliage. Evens end at G, BG. */
export const RAMP_F0 = 41;
export const RAMP_F_N = 7;
/** Glow: 7 steps, deep water to ley-light. Evens end at C, BC. */
export const RAMP_L0 = 48;
export const RAMP_L_N = 7;
/**
 * One dim shade per normal ULA hue, at `DIM0 + (colour & 7)`. Red, blue,
 * magenta and yellow have no ramp of their own; without a rung below them a
 * distant thing painted in one of them cannot recede at all.
 */
export const DIM0 = 55;

/** Total entries in a table. */
export const PALETTE_N = 63;

/** Transparent marker for sprite data (never a drawable colour). */
export const T = 255;

export type Rgb = readonly [number, number, number];
export type PaletteTable = ReadonlyArray<Rgb>;

function rgbOf(hex: string): Rgb {
  return [
    parseInt(hex.slice(0, 2), 16),
    parseInt(hex.slice(2, 4), 16),
    parseInt(hex.slice(4, 6), 16),
  ] as const;
}

/**
 * Blend two colours. Straight sRGB, matching how regions.ts crossfades two
 * tables: a ramp built one way and blended another drifts off its own curve
 * halfway between regions, which is exactly where nobody is looking for a
 * bug.
 */
function mixRgb(a: Rgb, b: Rgb, t: number): Rgb {
  return [
    Math.round(a[0] + (b[0] - a[0]) * t),
    Math.round(a[1] + (b[1] - a[1]) * t),
    Math.round(a[2] + (b[2] - a[2]) * t),
  ] as const;
}

/**
 * `anchors` laid on the even entries of a `2n-1`-step ramp, odd entries being
 * the midpoint of their neighbours. Interleaving rather than resampling is
 * what keeps an authored ladder intact inside the finer one.
 */
function interleave(anchors: readonly Rgb[]): Rgb[] {
  const out: Rgb[] = [anchors[0]];
  for (let i = 1; i < anchors.length; i++) {
    out.push(mixRgb(anchors[i - 1], anchors[i], 0.5), anchors[i]);
  }
  return out;
}

/**
 * A ramp from the table's own black up to `top`, through a mid anchor, so
 * every family (stone, leaf, ley-light) gets its dark rungs for free from the
 * one colour that names it. The two fractions are where the authored anchors
 * sit: low enough that the bottom of the ramp is nearly out, far enough apart
 * that the steps between them read as separate tones rather than as noise.
 */
function familyRamp(black: Rgb, mid: Rgb, top: Rgb): Rgb[] {
  return interleave([
    mixRgb(black, mid, 0.13),
    mixRgb(black, mid, 0.42),
    mid,
    top,
  ]);
}


/**
 * The ground ladder from four soil anchors. It climbs out of the soil rows
 * and on into the living greens, so one ramp carries bare earth and turf
 * without a seam where they meet. The soil rows interleave with their own
 * midpoints; the long haul from the top soil to full green gets two bridging
 * tones instead, placed by eye rather than by halving — a midpoint between
 * dark olive and a saturated green is most of the way to the green already,
 * so halving that gap spends a rung on nothing and leaves the climb as steep
 * as it was.
 *
 * Named rather than inlined because the key swaps these anchors at runtime
 * (see applyKey) and a ladder built two ways is a ladder that drifts.
 */
function groundLadder(soil: readonly Rgb[], green: Rgb, brightGreen: Rgb): Rgb[] {
  return [
    ...interleave(soil),
    ...[0.28, 0.6].map((t) => mixRgb(soil[3], green, t)),
    green,
    brightGreen,
  ];
}

/**
 * Twenty-four `rrggbb` words in ULA index order — the normal row on the
 * first line, the bright row on the second, so a table reads like the
 * hardware — plus a third line of authored ULAplus anchors: four soil tones
 * (dark to light) and four sky tones (zenith to horizon). Index 8 is the
 * table's earth tone: the colour of bare ground when LOOK.earth is on,
 * darker than every normal colour so black stays black for water, sky and
 * sprite work.
 *
 * Everything above index 15 is derived from those words: the ramps are the
 * authored anchors interleaved with their own midpoints, and the dim row is
 * each normal hue taken most of the way out. A table therefore still says
 * only what a Spectrum artist would have chosen — sixteen colours and the
 * weather — and the sixty-three the renderer sees follow from it.
 *
 * The third line is the anchors under the key the tables ship in. The other
 * keys supply their own; see applyKey.
 *
 * A table may add a fourth line, four stone tones, where masonry should not
 * simply be its white taken down: under the low sun a wall is dark and brown
 * and only its lit rungs are gold.
 */
function table(...hex: string[]): PaletteTable {
  const ula = hex.slice(0, 16).map(rgbOf);
  const soil = hex.slice(16, 20).map(rgbOf);
  const sky = hex.slice(20, 24).map(rgbOf);
  const stone = hex.slice(24, 28).map(rgbOf);
  const black = ula[K];
  const out: Rgb[] = [
    ...ula,
    ...groundLadder(soil, ula[G], ula[BG]),
    ...interleave(sky),
    ...(stone.length ? interleave(stone) : familyRamp(black, ula[W], ula[BW])),
    ...familyRamp(black, ula[G], ula[BG]),
    ...familyRamp(black, ula[C], ula[BC]),
    ...ula.slice(0, 8).map((c) => mixRgb(black, c, 0.38)),
  ];
  if (out.length !== PALETTE_N) {
    throw new Error(`palette table is ${out.length} entries, expected ${PALETTE_N}`);
  }
  return out;
}

/** Pure primaries at 0xD8, brights at 0xFF: the emulator default. */
export const ULA_STANDARD = table(
  "000000", "0000d8", "d80000", "d800d8", "00d800", "00d8d8", "d8d800", "d8d8d8",
  "101c0a", "0000ff", "ff0000", "ff00ff", "00ff00", "00ffff", "ffff00", "ffffff",
  "0b1407", "13220b", "1d3410", "2a4a18", "04060a", "0a1226", "121e44", "1c2f66",
);

/** Hues pulled off the pure axes toward what a period CRT put on the glass. */
export const PAL_TELEVISION = table(
  "0a0c12", "1a1ea8", "c22a20", "c034a8", "1ea838", "1cb0b4", "d0b23a", "c4c4c0",
  "141c12", "303ae8", "f63e30", "f848e0", "3eee56", "44f4f6", "fae860", "fcfcf8",
  "0e150d", "162112", "20301a", "2c4024", "060810", "0c1220", "141e38", "1e2c52",
);

/** Same hues, normal row dropped to 0x98: the bright bit becomes a value step. */
export const DEEP_CONTRAST = table(
  "000000", "000098", "980000", "980098", "009800", "009898", "989800", "989898",
  "0e160a", "0000ff", "ff0000", "ff00ff", "00ff00", "00ffff", "ffff00", "ffffff",
  "0a1206", "121e0a", "1a2c10", "243c16", "040608", "081020", "101c3c", "182c58",
);

/** True black ground, deep saturated normals, brights kept hot. */
export const JEWEL = table(
  "000000", "00208c", "b01818", "a8208c", "00963c", "00a4a8", "c8a020", "c8ccc4",
  "0c1806", "2854ff", "ff382c", "ff48d0", "30e058", "40e8f0", "ffe048", "ffffff",
  "0a1405", "12220a", "1c3410", "264a16", "030509", "091126", "111d46", "1a2e6a",
);

/** A cold cast over everything, with red left hot so fire still reads warm. */
export const MOONLIT = table(
  "06080f", "1a2a96", "ac2030", "96309e", "128a64", "189cbe", "bebe96", "b0bece",
  "0e1820", "3c58ff", "f04848", "dc5af0", "3cebb4", "60f0ff", "ecf0be", "ecf6ff",
  "0b1418", "12222a", "1a323c", "24444c", "05070e", "0b1424", "12203e", "1c305a",
);

/** Amber, olive and bone over a black with warmth in it: firelight, late sun. */
export const EMBER_DUSK = table(
  "0e0806", "2e1c8c", "d02c14", "c83078", "78a028", "3ca0a0", "e2a428", "d0c4b0",
  "1c1208", "5c48f0", "ff5828", "ff60a8", "ace848", "78ece0", "ffd058", "fff8e8",
  "150d06", "221709", "31220e", "422f14", "0a0510", "180b28", "281444", "3c2060",
);

/**
 * Torchlit stone, for interiors: slate blue-grey masonry instead of signal
 * blue, amber fire instead of acid yellow, the ley a deep-water teal, whites
 * gone to bone. The one palette where nothing is allowed to shout — a keep
 * hall is all half-light, and the saturated table read as a stage set.
 */
export const TORCHLIT = table(
  "07080c", "3c4c72", "b02820", "8c3898", "3c9050", "3a9eae", "d09a30", "a8a69a",
  "141008", "6a86c0", "ff5040", "d858e8", "52d878", "7ae8f2", "ffd75e", "f2f2ee",
  "150d06", "221709", "31220e", "422f14", "0a0510", "180b28", "281444", "3c2060",
);

// ----------------------------------------------------------------- low sun
//
// The four regions again, an hour before dark (see lowsun.ts). They share
// their sixteen colours and their stone, so sprites and the panel do not
// change hue as you walk; only the soil and the sky are a region's own. The
// sky runs violet to gold and the soil burnt brown to orange, and the black
// under both is a dark plum rather than nothing.

const LOW_SUN_INKS = [
  "140a18", "40307c", "c83428", "b03880", "5c7c34", "28a8b0", "f09a30", "d8b8a4",
  "1c0f1c", "6c58d0", "ff5c38", "ff68a8", "b0d050", "78f4f0", "ffd460", "fff4e0",
];
const LOW_SUN_STONE = ["1c0f1c", "482430", "b86844", "ffd890"];

const lowSunTable = (...weather: string[]) =>
  table(...LOW_SUN_INKS, ...weather, ...LOW_SUN_STONE);
/** What is built on the fells is built of what is there, and has snow on it. */
const FELL_STONE = ["1c2040", "3c4474", "8488b4", "f4e4e4"];

/** The moor: orange turf going to rust, under purple and red. */
export const LOW_SUN_MOOR = lowSunTable(
  "1e101e", "44202c", "7c3a2c", "c4682c", "241444", "742458", "d44c34", "ffc458",
);
/** The dead wood, where the sun is going down: the reddest air there is. */
export const LOW_SUN_WEST = lowSunTable(
  "1c0c18", "4c1c22", "8c3420", "d86820", "2c1040", "8c2048", "e84c28", "ffc850",
);
/** The greenwood: olive ground, and the colour cooling out of the sky. */
export const LOW_SUN_EAST = lowSunTable(
  "161420", "30282c", "5c4830", "a0783c", "20183c", "602c5c", "c05440", "fcc068",
);
/** The grove, in its own dusk already: slate turf under a violet sky. */
export const LOW_SUN_GROVE = lowSunTable(
  "141a28", "24343c", "3c5450", "80946c", "1c1c44", "503468", "a8586c", "f8c088",
);

/** The enchanted forest: green gone to teal, under rose. */
export const LOW_SUN_ENCHANTED = lowSunTable(
  "101c30", "1c4048", "34705c", "9cb878", "201850", "603880", "b85c88", "fcb8b0",
);

// The three lands beyond (lands.ts), and the only ones that are far from the
// moor's own colours: that you are somewhere else has to be plain at a glance.
/** The mire: drowned green ground under a sallow haze. */
export const LOW_SUN_MIRE = lowSunTable(
  "10181c", "203430", "3e5840", "80904c", "1c2444", "405070", "94847c", "f0d088",
);
/** The fells: snow, blue where the sun is off it and rose where it is on. */
export const LOW_SUN_FELLS = table(
  ...LOW_SUN_INKS,
  "343c62", "6470a4", "a8a8d0", "fae0dc", "1c2660", "5450a0", "bc7cac", "ffc8a8",
  ...FELL_STONE,
);
/** The burnt land: char, and a sky still lit by whatever did it. */
export const LOW_SUN_WASTE = lowSunTable(
  "140a10", "2c161c", "562624", "9c4426", "1c0814", "5a1424", "b83420", "ff9430",
);
/** The desert: warm sand under a sky with no business being that colour. */
export const LOW_SUN_DESERT = lowSunTable(
  "281428", "6c3438", "b87840", "f4d088", "140e40", "1e4c74", "4c9490", "e4e0a0",
);

// The same lands for the sixteen-bit game, which can afford to be somewhere
// you would want to go. The light is still an hour before dark and still comes
// from low in the north-west, but it falls on things that have colours of their
// own: green ground under a sky that is blue before it is gold. Brown is left
// to what is brown, which is timber and trodden earth (see sixteen.ts).

const FAIR_INKS = [
  "140c20", "3c3c90", "c83428", "b03880", "44803c", "28a8b0", "f09a30", "dccabc",
  "1c1226", "6c6cdc", "ff5c38", "ff78b0", "a8dc54", "78f4f0", "ffd460", "fff6e4",
];
const FAIR_STONE = ["241c38", "5a4e6a", "b09c94", "ffecc8"];
const fairTable = (...weather: string[]) => table(...FAIR_INKS, ...weather, ...FAIR_STONE);

/** The moor: rough grass, green in the hollows and straw where the sun has it. */
export const FAIR_MOOR = fairTable(
  "1a1c38", "2c4444", "5c7840", "c0b450", "20306c", "6a4c98", "e87c70", "ffe08c",
);
/** The dead wood: russet and gold, with the shadows gone violet. */
export const FAIR_WEST = fairTable(
  "20143a", "4a2c4c", "9c5438", "eca848", "2a2464", "7c3c84", "f06c50", "ffd46c",
);
/** The greenwood: deep, wet green. */
export const FAIR_EAST = fairTable(
  "10203c", "1c4440", "3c7840", "a0c050", "1c3470", "50589c", "d8948c", "ffe4a0",
);
/** The grove: blue-green, and quiet. */
export const FAIR_GROVE = fairTable(
  "102440", "1c505c", "3c8878", "a8dca0", "1c2868", "5450a0", "b484b4", "fcd4b4",
);
/** The enchanted forest: teal moss, and a sky that has gone the colour of foxgloves. */
export const FAIR_ENCHANTED = fairTable(
  "0e2040", "1a5058", "3c9870", "c4eca4", "281c64", "6844a4", "d480bc", "ffd4e0",
);
/** The mire: reeds and drowned grass, under air you could wring out. */
export const FAIR_MIRE = fairTable(
  "0e2434", "1c4848", "4c7848", "b0b858", "1c3860", "40748c", "90b4a8", "f4eca8",
);
/** The burnt land: char gone purple with cold, and embers under it. */
export const FAIR_WASTE = fairTable(
  "180e28", "342048", "6c3448", "bc6048", "200e3c", "682050", "dc4438", "ffac48",
);
/** The desert: rose and gold, violet where the sun is off it, and a green sky. */
export const FAIR_DESERT = fairTable(
  "3a1e50", "904860", "e4985c", "ffe4a4", "180f50", "1c5890", "48b4ac", "f0f4b4",
);

// Houses under the same sun. The soil row is timber here and the stone row is
// limewash, which is how a room gets its own two materials without the table
// growing. The sky row stays the hour's: it is what shows through the windows.
const EVENING = ["241444", "742458", "d44c34", "ffc458"];

/** A room with a fire going: amber wood, buttered plaster. */
export const ROOM_WARM = table(
  ...LOW_SUN_INKS, "170b10", "4a2418", "8e4c22", "d8903c", ...EVENING,
  "1c1014", "60382a", "b07c4c", "f8d498",
);
/** One without: the same boards in the last of the daylight. */
export const ROOM_COLD = table(
  ...LOW_SUN_INKS, "130c18", "382230", "6c443c", "ac7850", ...EVENING,
  "18101e", "4a344a", "8c6870", "dcb49c",
);

/**
 * The keep for the sixteen-bit look (underkeep.ts). Its stone goes from night blue
 * to gold, so a wall warms as it brightens; the soil row is the floor's.
 */
export const HALL = table(
  "0a0a18", "384c9c", "b83030", "8c3898", "4c8c58", "28a4b8", "e09c38", "b8b0b4",
  "0e1020", "7088e0", "ff6448", "e068e8", "78e090", "78f0fc", "ffd868", "fff8ec",
  "0c0e20", "242c58", "665068", "e0a460", ...EVENING,
  "0c1024", "2c3a70", "7c6880", "ffd48c",
);

// The same four by moonlight. One lamp again and one cast over everything, so
// it is indigo down to the black; the ley, the mage and firelight are the
// colours left with any heat in them.

const LOW_MOON_INKS = [
  "080914", "283a80", "b83040", "9840a0", "2e7460", "2898b4", "d8a850", "a4b0cc",
  "0e1020", "5070d8", "f05848", "e070d0", "68c8a0", "70f0ff", "ffd880", "eef4ff",
];
const LOW_MOON_STONE = ["10121f", "222a44", "5c6a94", "c0d0f0"];

const lowMoonTable = (...weather: string[]) =>
  table(...LOW_MOON_INKS, ...weather, ...LOW_MOON_STONE);

const MIDNIGHT = ["070818", "10143a", "2a2458", "6c3c5c"];

/** Firelight does not care what time it is, only how dark the corners are. */
export const ROOM_WARM_NIGHT = table(
  ...LOW_MOON_INKS, "0c0a14", "38201e", "7c4424", "cc883c", ...MIDNIGHT,
  "0f0d18", "483034", "986c4c", "f0cc94",
);
/** No fire and no sun. */
export const ROOM_COLD_NIGHT = table(
  ...LOW_MOON_INKS, "0a0b16", "1c2138", "363f60", "5c6a90", ...MIDNIGHT,
  "0c0e1a", "262e4c", "505e88", "94a4c8",
);

/** The moor: slate turf, with the last plum of the sunset on the horizon. */
export const LOW_MOON_MOOR = lowMoonTable(
  "10121f", "1c2136", "2c3550", "46547a", "070818", "10143a", "2a2458", "6c3c5c",
);
/** The dead wood keeps an ember of it: the warmest corner of the night. */
export const LOW_MOON_WEST = lowMoonTable(
  "14101c", "241c30", "3a2c46", "5a4868", "0a0818", "1a1238", "3c2050", "8c3c4c",
);
/** The greenwood: the slate leans to green. */
export const LOW_MOON_EAST = lowMoonTable(
  "0d141c", "182630", "263c46", "3c5a60", "060a16", "0e1834", "20284e", "503c5c",
);
/** The grove: teal, and no sunset in it at all. */
export const LOW_MOON_GROVE = lowMoonTable(
  "0c161e", "142a34", "20444c", "38686c", "060c18", "0c1c36", "1c3052", "3c4868",
);

/** The enchanted forest by night: the moss keeps some light of its own, and the sky some violet. */
export const LOW_MOON_ENCHANTED = lowMoonTable(
  "0a1828", "12344a", "1e5c68", "4c9c94", "0a0826", "1c1450", "3c2470", "743c84",
);

/** The mire by night: drowned green, and a mist that holds the last light. */
export const LOW_MOON_MIRE = lowMoonTable(
  "0a1418", "142a2c", "244640", "44705c", "060c16", "0c2234", "1e444c", "50705c",
);
/** The fells: the snow is the brightest thing there is. */
export const LOW_MOON_FELLS = lowMoonTable(
  "1a2244", "38467c", "6c80b8", "c0d0f4", "060822", "0e1a4c", "283c80", "6c78b8",
);
/** The burnt land: its fires show on the sky. */
export const LOW_MOON_WASTE = lowMoonTable(
  "0e0a12", "221420", "40202a", "74343a", "0a0612", "200c22", "4c182a", "a83c2c",
);
/** The desert by night: bone-pale, and the green still low in the sky. */
export const LOW_MOON_DESERT = lowMoonTable(
  "161030", "342a54", "645882", "aca0bc", "04061c", "0a2044", "175058", "4c8878",
);

// --------------------------------------------------------------------- keys
//
// A key is the light the world is under, and a region's weather under it is
// nothing but its eight ULAplus anchors — four soil, four sky. Swapping
// values under fixed indices is what a real ULAplus palette reload did, so
// the fiction holds; keeping it a runtime swap keeps every older preset
// bit-for-bit when the dial is off, since the tables ship in their own key
// and are only written to when another one is asked for.
//
// The NIGHT anchors lift the sky ramp from near-black to a just-visible navy
// — night air instead of void — each table in its own cast: cold navy on the
// moor, softened in the greenwood, warmed toward violet in the ember west.
// The ground keeps the shipped soil under every night mode; how far up it the
// mat is allowed to climb is a ramp question, not a palette one (see
// groundRamp in world.ts).
//
// The DAY anchors are the whole of the daylight key. Soil first: shadowed
// earth, turned earth, dry ochre, lit turf — the ground gets real colours
// rather than degrees of darkness, and because the ladder derives from these
// four, so do the turf bridges above them. Then sky: a banded blue opening to
// a pale horizon. Nothing else about the sun needs saying here.
//
// TORCHLIT is absent from both on purpose: it paints interiors, and no
// interior draws a sky or a moor.

interface KeyAnchors {
  /** Four soil tones, dark to lit. Absent means "keep the shipped soil". */
  soil?: readonly Rgb[];
  /** Four sky tones, zenith to horizon. */
  sky: readonly Rgb[];
}

const anchors = (soil: string[] | null, sky: string[]): KeyAnchors => ({
  soil: soil?.map(rgbOf),
  sky: sky.map(rgbOf),
});

const KEYED: ReadonlyArray<[PaletteTable, KeyAnchors, KeyAnchors]> = [
  [
    ULA_STANDARD,
    anchors(null, ["0a1430", "132242", "1c3058", "24386a"]),
    anchors(
      ["3c2e1c", "6f5228", "8c7a30", "86b83c"],
      ["3d72c4", "55a0d4", "86cce0", "bceaf0"],
    ),
  ],
  [
    PAL_TELEVISION,
    anchors(null, ["0c1428", "141f3a", "1c2c50", "263862"]),
    anchors(
      ["34301e", "5c5828", "78843a", "62b048"],
      ["4a7ab8", "62a6c8", "92d0d8", "c4ece8"],
    ),
  ],
  [
    DEEP_CONTRAST,
    anchors(null, ["0a1226", "101c3a", "182a52", "22386a"]),
    anchors(
      ["342818", "645020", "8c7c2c", "68b034"],
      ["3468bc", "4ca0d4", "84cce4", "c0ecf4"],
    ),
  ],
  [
    JEWEL,
    anchors(null, ["0a1230", "121f44", "1a2d5e", "243c78"]),
    anchors(
      ["3a2c18", "6c5024", "a08034", "70bc34"],
      ["2c6cc8", "48a8dc", "80cce8", "bcecf8"],
    ),
  ],
  [
    MOONLIT,
    anchors(null, ["0c1626", "14223c", "1c3054", "263e66"]),
    // The grove is the coolest ground in the world at any hour: silvered
    // turf under a sky that keeps more of its blue than the moor's does.
    anchors(
      ["2c3c38", "4c6458", "6e8c74", "80c498"],
      ["3a6cb0", "5298c8", "8cc4d4", "bce4e8"],
    ),
  ],
  [
    EMBER_DUSK,
    anchors(null, ["140b26", "22123c", "321c54", "46286c"]),
    // The dead wood by day stands on dust and dry bracken, under a sky the
    // heat has bleached toward straw at the horizon.
    anchors(
      ["463018", "745224", "a08238", "b4c850"],
      ["5c80bc", "84aacc", "b4cedc", "e8e8c8"],
    ),
  ],
];

/** The tables as authored, copied before any swap so "off" restores exactly. */
const SHIPPED: ReadonlyArray<{ ground: PaletteTable; sky: PaletteTable }> = KEYED.map(
  ([t]) => ({
    ground: t.slice(RAMP_G0, RAMP_G0 + RAMP_G_N).map((c) => [...c] as const),
    sky: t.slice(RAMP_S0, RAMP_S0 + RAMP_S_N).map((c) => [...c] as const),
  }),
);

function writeRows(into: PaletteTable, at: number, rows: readonly Rgb[]): void {
  for (let r = 0; r < rows.length; r++) {
    const dst = into[at + r] as unknown as [number, number, number];
    dst[0] = rows[r][0];
    dst[1] = rows[r][1];
    dst[2] = rows[r][2];
  }
}

let applied: "off" | "night" | "day" = "off";

/**
 * Install a key's anchors in every table, in place. The night modes share
 * one set of anchors — they differ in how far up the ground ramp the mat
 * climbs, which is not a palette question — so this only distinguishes the
 * three states the tables can actually be in.
 */
export function applyKey(key: "off" | "night" | "day"): void {
  if (key === applied) return;
  applied = key;
  KEYED.forEach(([into, night, day], i) => {
    const set = key === "day" ? day : key === "night" ? night : null;
    const ula = into as unknown as Rgb[];
    writeRows(
      into,
      RAMP_G0,
      set?.soil ? groundLadder(set.soil, ula[G], ula[BG]) : SHIPPED[i].ground,
    );
    writeRows(into, RAMP_S0, set ? interleave(set.sky) : SHIPPED[i].sky);
  });
}


/** Palette index -> [r, g, b]. The table in force when no region says otherwise. */
export const PALETTE_RGB: PaletteTable = ULA_STANDARD;

// ------------------------------------------------------------------ dimming
//
// One step darker, in index space rather than in RGB. It has to be index
// space: regions.ts crossfades two tables into a scratch buffer every frame,
// so a mapping computed from RGB would be recomputed per frame or, worse,
// cached and stale. Every table shares this layout, so the chains below hold
// whichever weather the player is standing in.

function chain(base: number, n: number, ...tail: number[]): number[] {
  return [K, ...Array.from({ length: n }, (_, i) => base + i), ...tail];
}

/**
 * The ladders a colour walks down as it recedes. Each is dark to light, and
 * `dimmer` reads them as "the rung below". The ULA colours are spliced into
 * their own family's ladder — a distant white wall steps down through stone,
 * not through some nearest-RGB accident.
 */
const LADDERS: readonly number[][] = [
  // Stone, leaf and ley-light. A family ramp ends on its own copies of the
  // ULA pair that names it, so those two rungs are skipped and the ULA
  // colours spliced in instead: without that the chain spends two of its
  // steps moving between colours that are the same colour, and a distant
  // wall dims by nothing at all.
  [...chain(RAMP_K0, RAMP_K_N - 3), W, RAMP_K0 + RAMP_K_N - 2, BW],
  [...chain(RAMP_F0, RAMP_F_N - 3), G, RAMP_F0 + RAMP_F_N - 2, BG],
  [...chain(RAMP_L0, RAMP_L_N - 3), C, RAMP_L0 + RAMP_L_N - 2, BC],
  chain(RAMP_G0, RAMP_G_N),
  chain(RAMP_S0, RAMP_S_N),
  // The four hues with no ramp of their own get the one dim rung below them.
  ...[B, R, M, Y].map((h) => [K, DIM0 + h, h, h + 8]),
];

/** How many steps of dimming are worth precomputing (see `dimmer`). */
const DIM_STEPS = 4;

const DIM_TABLES: Uint8Array[] = (() => {
  const one = new Uint8Array(PALETTE_N);
  for (let i = 0; i < PALETTE_N; i++) one[i] = i;
  for (const ladder of LADDERS) {
    for (let i = 1; i < ladder.length; i++) one[ladder[i]] = ladder[i - 1];
  }
  one[K] = K;
  const tables = [one];
  for (let step = 1; step < DIM_STEPS; step++) {
    const prev = tables[step - 1];
    const next = new Uint8Array(PALETTE_N);
    for (let i = 0; i < PALETTE_N; i++) next[i] = one[prev[i]];
    tables.push(next);
  }
  return tables;
})();

/**
 * The colour `steps` rungs further from the light — how a thing recedes when
 * there are shades to recede through. Distance used to be spent by dithering
 * a sprite into holes; a ladder spends it in value instead, which is what the
 * eye actually reads as air.
 */
export function dimmed(colour: number, steps: number): number {
  if (steps <= 0 || colour >= PALETTE_N) return colour;
  return DIM_TABLES[Math.min(DIM_STEPS, steps) - 1][colour];
}

/**
 * True for the colours the ground may emit as *light* rather than as paint:
 * the two ULA cyans and the ley-light ramp below them. The renderer holds
 * these back and composites them after the clash pass, or a two-pixel core
 * loses its cell's vote to the turf around it and the leyline goes out.
 */
export function isLeyLight(colour: number): boolean {
  return (
    colour === C ||
    colour === BC ||
    (colour >= RAMP_L0 && colour < RAMP_L0 + RAMP_L_N)
  );
}

/** The whole lookup for one dimming step, for inner loops. */
export function dimTable(steps: number): Uint8Array | null {
  if (steps <= 0) return null;
  return DIM_TABLES[Math.min(DIM_STEPS, steps) - 1];
}

/** Under the keep: wet stone, green in its shadows, and little to see it by. */
export const CRYPT = table(
  "070b0c", "2a4448", "a83028", "7a3c80", "4c7c50", "2c98a0", "d09040", "b0b4a4",
  "0c1412", "5c8890", "ff6040", "c868d0", "78c888", "78e8ec", "ffc860", "fff4dc",
  "080d0f", "1a2c30", "4c5c50", "c8a068", "060a0c", "0c1618", "142224", "1c3030",
  "080e10", "20363a", "64705c", "f4cc80",
);

/** The black tower: basalt, lit from a long way below by something burning. */
export const BLACK_TOWER = table(
  "08050c", "342450", "b02420", "8c2c78", "4c5838", "3c8ca8", "d87828", "b0a0a8",
  "0e0810", "6048a0", "ff4c28", "e050b8", "90a058", "8ce8f8", "ffc048", "fff0dc",
  "0a0710", "1c1424", "4c2830", "d86c38", "1c0c34", "74205c", "e04c28", "ffc450",
  "0a0710", "22182c", "5c2c38", "ff9c58",
);
/** Under everything: ash and embers, and rock that has never been cold. */
export const UNDERWORLD = table(
  "0a0406", "3c2850", "b82818", "802c60", "4c5438", "409498", "e08020", "b8a498",
  "120608", "6c50a8", "ff5020", "d84c98", "90985c", "90ece4", "ffc440", "fff0d4",
  "0e0608", "2c1418", "64302a", "d8804c", "060205", "180608", "340c10", "58181a",
  "0e0608", "2a1420", "6c3438", "ffb074",
);
/** Over everything: pale stone, gold on it, and light from all round. */
export const HEAVENS = table(
  "2a2c5c", "4c68b8", "d85848", "c078c0", "78b878", "58b8d0", "f0b850", "e8e4ec",
  "383a6c", "88a8f0", "ff8c6c", "f8a8e0", "b0e8a0", "a8f4fc", "ffe088", "ffffff",
  "5c68a8", "94a0d0", "d0ccdc", "fff4e0", "3858b0", "6c98d8", "b8d0ec", "fff0d8",
  "505c9c", "8c94c8", "d8d0dc", "fffaf0",
);
/** The gulch: violet rock and green moss, by a moon that never gets any further over. */
export const GULCH = table(
  "0a0c1c", "3a3878", "a83848", "8c48a0", "3c8868", "38a8a8", "c89c48", "b8bcd0",
  "141630", "6c68c8", "ff6c5c", "d078e0", "78d898", "98f8e8", "ffe088", "f4fff4",
  "0c1424", "1c3c44", "3c7860", "b0dc98", "0c0a28", "28205c", "5c4898", "c894c8",
  "100c24", "34305c", "74689c", "dcd0e8",
);
/** The trolls' cavern: firelight one side of it and daylight down the middle. */
export const TROLLHOLE = table(
  "0c0a10", "345078", "b04428", "845080", "5c8838", "48a0b0", "d89c38", "c4b8a0",
  "161018", "6c98d0", "ff7840", "d078b0", "a0cc58", "a8f0f4", "ffd864", "fff6e0",
  "120e14", "3c3024", "7c6840", "e8d088", "142038", "345c88", "7cb4d0", "f0f8e8",
  "0e1020", "2c3c54", "707c70", "f0dca4",
);
/** The labyrinth: old gold stone over a floor the colour of deep water. */
export const LABYRINTH = table(
  "080c14", "30487c", "a83c30", "7c4488", "4c8050", "2c90a0", "d0a040", "c0b490",
  "101420", "6888d0", "ff6c44", "c870c8", "88d078", "88ecf0", "ffd068", "fff6dc",
  "0a1420", "1c4050", "50888c", "d8e0b0", "080c14", "1c2840", "486080", "a8c0c8",
  "0e0c1a", "443450", "a07c58", "fce0a0",
);
/** The chasm: every colour there is after dark. */
export const CHASM = table(
  "080620", "3c34a0", "b83878", "a040c8", "40a098", "30a8e0", "e0a868", "c0b8e8",
  "100c34", "7470f0", "ff70a8", "ec80ff", "80f0c0", "90f4ff", "ffe4a0", "ffffff",
  "0c0a30", "34287c", "7c60cc", "e8c8ff", "0c0830", "38208c", "9040b8", "ff98c8",
  "0e0a34", "3c2c80", "8c70c8", "f4e0ff",
);
/** The witch's: one fire, and something green in the pot. */
export const HOVEL = table(
  "0e0a0c", "40486c", "a83c30", "8c4884", "5c8c38", "48988c", "c88c38", "c8b088",
  "181010", "7480b0", "f86840", "d070b8", "a8dc50", "a0f0c8", "ffd06c", "fff4d8",
  "160e0e", "44301e", "8c6438", "f0c880", "0c0a18", "201c38", "4c4870", "9890b0",
  "140c1c", "3c2a50", "80608c", "ecc8d8",
);
