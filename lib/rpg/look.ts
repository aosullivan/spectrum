// The look flags. The renderer consults this mutable singleton so aesthetic
// variants can be toggled per frame — from a grab script or a debug key —
// without forking the drawing code. The default is the low sun (adopted
// 2026-12-21) over everything the rounds before it settled: Relief, the
// peopled skyline ring, cast shadows, and the clear day's flat ground. Every
// earlier look survives as a preset for A/B, the moonlit night among them.
//
// Two dials from the first prototype round — undergrowth cover and the
// banded distance fade — retired in the merge with main's dither-shading
// work: the mat density and the smooth `far` falloff in world.ts do those
// jobs better, for every look at once.

/**
 * How the designed-clash pass runs. "8x8" is the true ULA grid; "8x1" keeps
 * two colours per 8x1 strip (the Timex hi-colour fiction — far less blocky,
 * still attribute-shaped); "off" drops the clash entirely.
 */
export type AttributeMode = "8x8" | "8x1" | "off";

/**
 * The key: what light the world is under. Every mode swaps the ULAplus
 * anchors a region authored and picks the ladder the ground mat walks —
 * nothing else in the engine changes, because the anchors are where a
 * region's weather lives.
 *
 * The night gradations (2026-08 round, from the graveyard concept frame) are
 * how much of the frame's brightness the ground is allowed to keep: "sky"
 * lifts the zenith to a just-visible navy and fills in the starfield but
 * leaves the ground alone; "meadow" additionally walks the ground ramp
 * through the lit-soil step so bright green ink survives only at tuft
 * crests; "moonlit" removes ink green from the mat entirely.
 *
 * "day" (2026-08-15, from the user's lit-landscape reference) is the sun up:
 * daylight soil and sky anchors, and the same all-soil mat moonlit uses, for
 * the same reason. Green marks growth, never ground — the one rule that
 * holds at every hour, and the only thing keeping a lush biome from reading
 * as a lawn.
 */
export type KeyMode = "off" | "sky" | "meadow" | "moonlit" | "day";

/**
 * The skyline ring (design law two made visible): sites beyond their draw
 * range keep a silhouette on the horizon at their true bearing, sized by
 * true distance. "sites" draws the real places only; "peopled" adds
 * azimuth-anchored ruin fragments and lone menhirs between them, so any
 * turn of the camera sweeps something past. The keep is exempt — its
 * distant billboard already draws at any range.
 */
export type SkylineMode = "off" | "sites" | "peopled";

export interface Look {
  /** Bare ground floors at a deep earth tone (palette index 8), not black. */
  earth: boolean;
  /** Thin dithered horizon glow rising into the night sky. */
  skyGlow: boolean;
  attribute: AttributeMode;
  /**
   * The ULAplus fiction: terrain and sky shade through 4-step value ramps
   * (palette 16..23) — soil-floored ground, a gradient night sky, the
   * leyline's verge lit. Subsumes `earth` and `skyGlow`.
   */
  ramps: boolean;
  /** Rolling value-noise relief; ridges occlude and stand against the sky. */
  hills: boolean;
  /**
   * The finer ULAplus rows: ground and sky ramps at twice the resolution,
   * masonry shaded through a stone ladder instead of a white dither, and
   * distance spent in value — a far billboard steps down its own ramp rather
   * than being dithered into holes. Needs `ramps`, which is where the ground
   * and sky ladders come from in the first place.
   */
  shades: boolean;
  key: KeyMode;
  skyline: SkylineMode;
  /**
   * Cast shadows: every tree, stone, wall and creature lays its own
   * silhouette on the ground away from the light, as the ground's own ramp
   * stepped down. See shadow.ts.
   */
  shadows: boolean;
  /**
   * Masonry that reads under either light. The stone ladder was authored for
   * moonlight — it floors at black, and a wall turned from the light is
   * charcoal — and black is not a surface the sun can produce: with this on,
   * a day wall keeps an ambient floor, its mortar is shadowed stone rather
   * than ink, thatch is darker than the wall under it, and a timbered house
   * is pale daub in a dark frame instead of the reverse. At either hour it
   * also stops a wall that runs past the eye from losing its courses.
   */
  masonry: boolean;
  /** Fair-weather cloud drifting over the day sky. */
  clouds: boolean;
  /**
   * Slope light graded rather than switched: a hillside eases into its
   * shadow through a dithered half-step instead of crossing a threshold, so
   * the relief stops drawing hard-edged bands along every fold.
   */
  softSlope: boolean;
  /**
   * Far trees and stones leave white behind: silver, then grey, then the
   * ground's own dark, so a distant wood is a dark wood and not a pale strip
   * along the horizon. See scenery.ts. Daylight only.
   */
  recede: boolean;
  /**
   * Bone trees and standing stones are silver-grey up close as well, which
   * leaves the mage the one white figure on the moor. Daylight only.
   */
  silver: boolean;
  /**
   * The ground as flat areas with a narrow stippled seam between them and
   * grass standing in clumps, rather than one long blend with grit all over
   * it. Daylight only.
   */
  crispGround: boolean;
  /**
   * The day at its last hour: a banded purple-to-gold sky with the sun sitting
   * in the hills, and everything standing on the ground near-black with one
   * edge alight. Its own four region tables, so nothing here touches the older
   * day. See lowsun.ts. Under the moonlit key the same drawing is lit by the
   * moon instead: silver edges, indigo air, stars. Needs the finer ramps, and
   * under any other key it does nothing.
   */
  lowSun: boolean;
  /**
   * The low sun's world as a sixteen-bit console would show it: blended tones
   * in place of stipple, figures shaded in more of them, a sky with a colour
   * for every line, light that spills, and glass windows. See sixteen.ts.
   */
  sixteen: boolean;
}

/** The look as first shipped: void-black moor and the 8x8 clash. */
const CLASSIC: Look = {
  earth: false,
  skyGlow: false,
  attribute: "8x8",
  ramps: false,
  hills: false,
  shades: false,
  key: "off",
  skyline: "off",
  shadows: false,
  masonry: false,
  clouds: false,
  softSlope: false,
  recede: false,
  silver: false,
  crispGround: false,
  lowSun: false,
  sixteen: false,
};

/** Earth-floored ground, horizon glow, 8x1 weave. */
const DUSK: Look = {
  earth: true,
  skyGlow: true,
  attribute: "8x1",
  ramps: false,
  hills: false,
  shades: false,
  key: "off",
  skyline: "off",
  shadows: false,
  masonry: false,
  clouds: false,
  softSlope: false,
  recede: false,
  silver: false,
  crispGround: false,
  lowSun: false,
  sixteen: false,
};

/** Dusk under ULAplus value ramps, standing on the rolling heightfield. */
const RELIEF: Look = { ...DUSK, ramps: true, hills: true };

/** Relief with the ramps at full ULAplus depth. */
const SHADED: Look = { ...RELIEF, shades: true };

/**
 * Shaded relief under the moonlit night key: navy zenith, deep starfield,
 * all-soil mat — green ink marks growth, light marks light, the ground
 * keeps neither.
 */
const MOONLIT_NIGHT: Look = { ...SHADED, key: "moonlit" };

/**
 * The moonlit night with the peopled skyline ring: far sites hold their
 * bearing on the horizon, with ruin stubs and lone menhirs between them.
 * Adopted 2026-08-15, the same round as the night key.
 */
const RINGED_NIGHT: Look = { ...MOONLIT_NIGHT, skyline: "peopled" };

/**
 * The same world with the sun up, adopted 2026-08-15 from the user's
 * lit-landscape reference. It differs from the moonlit night in the anchors
 * alone: the ground walks the identical all-soil ladder, because the rule
 * that keeps green off the ground holds at noon exactly as it holds at
 * midnight.
 */
const RINGED_DAY: Look = { ...RINGED_NIGHT, key: "day" };

/**
 * The day with shadows on the ground, adopted 2026-12-21 — the one change
 * the user took from a round of four. `N` only swaps the key, so the
 * moonlit night casts them too, shallower.
 */
const SHADOWED_DAY: Look = { ...RINGED_DAY, shadows: true };

/**
 * The rest of that round, built and rendered but not adopted: sunlit
 * masonry, cloud, and slopes that ease into their shade. Kept as dials so
 * the question can be asked again against whatever the look becomes.
 */
const GROUNDED_DAY: Look = {
  ...SHADOWED_DAY,
  masonry: true,
  clouds: true,
  softSlope: true,
};

/**
 * The day cleared up, adopted 2026-12-21 from a round of three: the wood goes
 * dark with distance and silver up close, and the ground flattens into
 * shapes. All three dials are daylight's alone, so `N` still reaches exactly
 * the night it always did.
 */
const CLEAR_DAY: Look = {
  ...SHADOWED_DAY,
  recede: true,
  silver: true,
  crispGround: true,
};

/**
 * The low sun, adopted 2026-12-21 from a round of four full reskins (black
 * paper, low sun, manuscript, morning mist). It stands on the clear day's flat
 * ground and cast shadows and replaces its colours. `N` goes to its own night,
 * adopted 2026-12-22: the same shapes under the moon. The night before that is
 * the `night` preset.
 */
const LOW_SUN: Look = { ...CLEAR_DAY, lowSun: true };

/** The game itself since 2026-12-22. `B` goes to the Spectrum version, LOW_SUN. */
const SIXTEEN: Look = { ...LOW_SUN, sixteen: true, attribute: "off" };

export const LOOK: Look = { ...SIXTEEN };

export function setLook(look: Partial<Look>): void {
  Object.assign(LOOK, look);
}

/**
 * Bearing of whatever lights the world — the moon at night, the sun by day.
 * One bearing for both, so the sky, the masonry and the shadows cannot
 * disagree about where the light is.
 */
export const LIGHT_AZIMUTH = -0.72;

/** Is this the low sun's own night: its shapes, with the moon for a lamp? */
export function lowMoon(): boolean {
  return LOOK.lowSun && LOOK.key === "moonlit" && LOOK.ramps && LOOK.shades;
}

/**
 * Is the world drawn by the daylight rules? Asked wherever the older night and
 * day want different drawing. The low sun's night answers yes: it is the low
 * sun's picture in other colours, down to the ground and the haze, and what
 * is really the moon's (the disc, the stars, the rim) asks lowMoon().
 */
export function daylight(): boolean {
  return LOOK.key === "day" || lowMoon();
}

/**
 * Are the daylight dials (`recede`, `silver`, `crispGround`, `lowSun`) allowed to speak?
 * They are authored against the day anchors and the finer ramps, so at night
 * and on the older, coarser looks they stand aside.
 */
export function crispDay(): boolean {
  return daylight() && LOOK.ramps && LOOK.shades;
}

/** Is the world in the low sun's shapes, by day or night? The gate that look asks. */
export function lowSun(): boolean {
  return LOOK.lowSun && crispDay();
}

/** Is the picture being made the sixteen-bit way? */
export function sixteenBit(): boolean {
  return LOOK.sixteen && lowSun();
}

/** Go between the sixteen-bit picture and the Spectrum one under it. */
export function swapMachine(): void {
  const sixteen = !LOOK.sixteen;
  // The coarse shading (`V`) is the Spectrum's alone and must not come along.
  setLook({ sixteen, shades: true, attribute: sixteen ? SIXTEEN.attribute : LOW_SUN.attribute });
}

/**
 * Does the ground mat end in soil rather than climbing into ink green? True
 * under both the keys anyone actually plays in — the moonlit night and the
 * day — and the reason neither of them can produce a neon field.
 */
export function allSoilMat(): boolean {
  return LOOK.key === "moonlit" || LOOK.key === "day";
}

/**
 * One preset per question the prototype rounds asked, kept for side-by-side
 * renders: each changes a single thing against `classic`, `dusk` combines
 * the first round, and `relief` is the adopted default.
 */
export const LOOK_PRESETS: Record<string, Look> = {
  baseline: { ...CLASSIC },
  earth: { ...CLASSIC, earth: true },
  skyglow: { ...CLASSIC, skyGlow: true },
  weave: { ...CLASSIC, attribute: "8x1" },
  smooth: { ...CLASSIC, attribute: "off" },
  dusk: { ...DUSK },
  ramps: { ...DUSK, ramps: true },
  relief: { ...RELIEF },
  shaded: { ...SHADED },
  nightsky: { ...SHADED, key: "sky" },
  nightmeadow: { ...SHADED, key: "meadow" },
  nightmoonlit: { ...MOONLIT_NIGHT },
  skysites: { ...MOONLIT_NIGHT, skyline: "sites" },
  skypeopled: { ...RINGED_NIGHT },
  ringedday: { ...RINGED_DAY },
  night: { ...SHADOWED_DAY, key: "moonlit" },
  day: { ...SHADOWED_DAY },
  recede: { ...SHADOWED_DAY, recede: true },
  silver: { ...SHADOWED_DAY, recede: true, silver: true },
  clearday: { ...CLEAR_DAY },
  lowsun: { ...LOW_SUN },
  lowmoon: { ...LOW_SUN, key: "moonlit" },
  sixteen: { ...SIXTEEN },
  masonry: { ...SHADOWED_DAY, masonry: true },
  clouds: { ...SHADOWED_DAY, clouds: true },
  softslope: { ...SHADOWED_DAY, softSlope: true },
  grounded: { ...GROUNDED_DAY },
};
