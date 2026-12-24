// The Leyline renderer: azimuth-anchored sky, Mode-7 rotating ground plane,
// painter-sorted billboards, the hovering hero, and the windowed HUD.

import {
  MOON,
  SPELL_DOT,
  glyph,
  textWidth,
} from "@/lib/rpg/assets";
import { KEEP_MID, KEEP_NEAR } from "@/lib/rpg/art";
import { bayer, rampColour, type Ramp } from "@/lib/rpg/dither";
import { spirit } from "@/lib/rpg/death";
import { FLAT, drawBurning, drawCharge, drawFightGlass, drawGrip, drawSpells, fightJobs, type FightView } from "@/lib/rpg/fx";
import { LIGHT_AZIMUTH, LOOK, daylight, lowMoon, lowSun, sixteenBit } from "@/lib/rpg/look";
import { AT_REST, HERO_TALL, drawMage, heroShade, staffLight, staffTip, type HeroPose } from "@/lib/rpg/hero";
import { DROP, SKY, mixInk } from "@/lib/rpg/sixteen";
import { FAR_RANGE, SUN } from "@/lib/rpg/lowsun";
import { B, BC, BG, BR, BW, BY, C, G, K, R, RAMP_G0, RAMP_G_N, RAMP_S0, RAMP_S_N, W, Y, dimmed, isLeyLight } from "@/lib/rpg/palette";
import { terrainHeight } from "@/lib/rpg/terrain";
import {
} from "@/lib/rpg/reference-art.generated";
import {
  CAM_BACK,

  FOCAL,
  collectBillboards,
  eyeHeight,
  eyeOf,
  mageColumn,
  forward,
  heightRow,
  type Billboard,
  type CameraState,
} from "@/lib/rpg/projection";
import { drawBoard } from "@/lib/rpg/board";
import { BELOW_COMPASS, drawCallers, drawCompass, drawGuide, type Caller, type Guide } from "@/lib/rpg/compass";
import type { Blip, DialPlan } from "@/lib/rpg/dial";
import { chrome, drawCoin, drawPanel } from "@/lib/rpg/panel";
import { pictureOf, type Ware } from "@/lib/rpg/wares";
import type { GoalKind } from "@/lib/rpg/goals";
import type { Odds } from "@/lib/rpg/levels";
import { ODDS_INK } from "@/lib/rpg/text";
import {
  SHADOW_RANGE,
  setShadowCasters,
  shadowAt,
} from "@/lib/rpg/shadow";
import { collectBuilding, collectVillage } from "@/lib/rpg/facade";
import { collectFaces, collectLeaf, type FaceDraw } from "@/lib/rpg/structures";
import { HORIZON, HUD_TOP, SCREEN_W, Screen, hash } from "@/lib/rpg/screen";
import {
  CIRCLE_POS,
  DOORWAYS,
  GROVE_POS,
  HENGE_POS,
  HERMITAGE_BOXES,
  HERMITAGE_POS,
  KEEP_BOXES,
  KEEP_GATE_Y,
  KEEP_POS,
  VILLAGE_POS,
  bareRampTop,
  deadness,
  featuresNear,
  flatGround,
  groundColour,
  streetLamp,
  groundLevel,
  groundRamp,
} from "@/lib/rpg/world";
import { CAIRN_POS, FORT_POS, RING_POS, TEMPLE_POS, WATCHTOWER_POS, desertness } from "@/lib/rpg/lands";
import { collectBones } from "@/lib/rpg/bones";
import { FOREST_POS } from "@/lib/rpg/boughs";
import { drawRockfalls } from "@/lib/rpg/rockfall";
import { BOUGHS_CULL, drawBoughs } from "@/lib/rpg/treehouses";
import { drawDarkRain } from "@/lib/rpg/darkfire";
import { CRAG_BOXES, CRAG_CULL, CRAG_HEIGHT, collectCrag } from "@/lib/rpg/crag";
import { HUT_BOXES, HUT_CULL, HUT_HEIGHT, collectWitchHut } from "@/lib/rpg/witchhut";
import { DARK_BOXES, DARK_CULL, DARK_HEIGHT, collectDarkTower } from "@/lib/rpg/darktower";
import { CLIFF_CULL } from "@/lib/rpg/cliffrock";
import { collectIvy } from "@/lib/rpg/ivy";
import { drawAmong, realm } from "@/lib/rpg/realms";
import { CLEFT_POS, CLIFF_POS, HOVEL_POS, TOWER_POS } from "@/lib/rpg/thresholds";
import { BELFRY, TOWN_BOXES, TOWN_POS } from "@/lib/rpg/town";
import { collectTown } from "@/lib/rpg/townface";
import { RUINS } from "@/lib/rpg/ruins";
import { sward } from "@/lib/rpg/meadow";
import { drawBreath, drawFrost, drawGale, drawStormBank } from "@/lib/rpg/weather";
import { collectRails } from "@/lib/rpg/rails";
import { collectArches } from "@/lib/rpg/stones";
import { HOUSES, INN_SIGN, VILLAGE_BOXES, WELL_BOX } from "@/lib/rpg/village";

export type { Billboard as WorldEntity, CameraState };

/** Pixels of sky per radian of yaw (linearised; good enough at this FOV). */
const SKY_PX_PER_RAD = 149;
const SKY_PERIOD = Math.round(Math.PI * 2 * SKY_PX_PER_RAD);

function wrapAngle(a: number): number {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

// ---------------------------------------------------------------------- sky

// The opening view mirrors the reference frame: moon over the western stones,
// wyrm to the left, and the keep straight up the leyline.
const MOON_AZIMUTH = LIGHT_AZIMUTH;

/** Where the sun went down, and where the old woods' afterglow still sits. */
const EMBER_AZIMUTH = 2.5;

/** Night air thickening toward the horizon. Two steps is all it needs. */
const SKY_RAMP: Ramp = [K, B];

/** The ULAplus sky rows: a real zenith-to-horizon gradient (see palette.ts). */
const SKY_RAMP_ULAPLUS: Ramp = [RAMP_S0, RAMP_S0 + 2, RAMP_S0 + 4, RAMP_S0 + 6];

/**
 * The same gradient with a step between each pair. Sky is a third of the
 * frame and almost entirely flat field, so it is where the ordered dither
 * shows most: four steps over sixty rows leaves three visible bands of weave,
 * and seven leaves none.
 */
const SKY_RAMP_SHADED: Ramp = Array.from({ length: RAMP_S_N }, (_, i) => RAMP_S0 + i);

/**
 * Height of a range of hills above the horizon at an azimuth, in pixels.
 * Built from harmonics of the sky's own period so the land closes on itself
 * exactly once per turn — a ridge that did not wrap would tear as you spun.
 */
function ridgeAt(wx: number, range: number): number {
  const a = (wx / SKY_PERIOD) * Math.PI * 2;
  // The harmonics have to be high enough to undulate within ONE SCREEN. The
  // view spans about a quarter of a turn, so a ridge built from the first
  // two or three harmonics is very nearly flat across the picture and reads
  // as a dashed rule drawn across the sky rather than as hills.
  if (range === 0) {
    return (
      15 +
      Math.sin(a * 2 + 0.3) * 6 +
      Math.sin(a * 5 + 1.1) * 4 +
      Math.sin(a * 9 + 2.3) * 2.5
    );
  }
  return (
    7 +
    Math.sin(a * 3 + 0.4) * 5 +
    Math.sin(a * 7 + 2.0) * 3.5 +
    Math.sin(a * 13 + 1.4) * 2
  );
}

// ------------------------------------------------------------- skyline ring
//
// Design law two made visible (the `skyline` look): a site whose real
// geometry has culled keeps its place on the horizon — a one-to-two colour
// silhouette at its TRUE bearing, sized by its true distance, standing on
// the near ridge like the copse does. Each fades in over a dithered band
// past its cull range, so the handoff from real geometry never pops. The
// keep is exempt on purpose: its distant billboard already draws at any
// range, and two keeps are worse than one.

const TOWN_CULL = 980;

interface SkySite {
  x: number;
  y: number;
  /** World size of the silhouette mass. */
  w: number;
  h: number;
  /** Range its real geometry stops drawing at — the fade-in starts here. */
  cull: number;
  kind: "village" | "henge" | "grove" | "stones" | "hut" | "spire" | "horned" | "boughs";
}

const SKY_SITES: SkySite[] = [
  { ...VILLAGE_POS, w: 170, h: 46, cull: 850, kind: "village" },
  { ...HENGE_POS, w: 320, h: 60, cull: 900, kind: "henge" },
  { ...GROVE_POS, w: 360, h: 78, cull: 900, kind: "grove" },
  { ...CIRCLE_POS, w: 300, h: 30, cull: 900, kind: "stones" },
  { ...HERMITAGE_POS, w: 64, h: 34, cull: 700, kind: "hut" },
  { ...FORT_POS, w: 350, h: 80, cull: 820, kind: "village" },
  { ...TEMPLE_POS, w: 236, h: 104, cull: 860, kind: "stones" },
  { ...WATCHTOWER_POS, w: 66, h: 90, cull: 760, kind: "hut" },
  { ...RING_POS, w: 240, h: 50, cull: 900, kind: "stones" },
  { ...CAIRN_POS, w: 170, h: 60, cull: 900, kind: "stones" },
  { ...TOWN_POS, w: 440, h: 84, cull: TOWN_CULL, kind: "village" },
  { ...BELFRY, w: 36, h: 214, cull: TOWN_CULL, kind: "spire" },
  { ...TOWER_POS, w: 116, h: DARK_HEIGHT, cull: DARK_CULL, kind: "horned" },
  { ...CLEFT_POS, w: 230, h: CRAG_HEIGHT, cull: CRAG_CULL, kind: "stones" },
  { ...HOVEL_POS, w: 100, h: HUT_HEIGHT, cull: HUT_CULL, kind: "hut" },
  { ...FOREST_POS, w: 760, h: 236, cull: BOUGHS_CULL, kind: "boughs" },
];

/**
 * Column mass with a crest, per-pixel dithered by `fade`. Pale masses are
 * moonlit stone — a W/K weave dense enough to eat the stars behind it —
 * with a near-solid crest; dark masses (leafed crowns) are the absence of
 * stars with a dashed crest.
 *
 * By day the polarity inverts, for the same reason it was chosen at night:
 * these silhouettes stand exactly where the sky is at its palest, so what
 * reads at 4-10px is whatever contrasts with the air behind them. On navy
 * that is a pale weave; under a bright horizon it is a dark one, and a
 * distant site becomes a shape cut out of the light rather than a smear in
 * it. It takes the ground ladder's darkest rung, which is also what the near
 * ridge and the copse are made of — one silhouette tone for the whole
 * skyline.
 */
function silhouetteColumn(
  s: Screen,
  x: number,
  foot: number,
  top: number,
  fade: number,
  crest: number,
  dark = false,
): void {
  if (top <= 0) return;
  const day = daylight();
  for (let yy = foot - top; yy <= foot; yy++) {
    if (yy < 2) continue;
    if (hash(x, yy * 3 + 41) >= fade * 1024) continue;
    let ink: number;
    if (day) ink = RAMP_G0;
    else if (yy === foot - top) ink = hash(x, 883) < 680 ? crest : dark ? K : W;
    else if (dark) ink = K;
    else ink = hash(x, yy * 7 + 3) < 540 ? W : K;
    s.px(x, yy, ink);
  }
}

function drawSiteShape(
  s: Screen,
  site: SkySite,
  cx: number,
  sw: number,
  sh: number,
  fade: number,
): void {
  const half = sw >> 1;
  for (let j = -half; j <= half; j++) {
    const x = cx + j;
    if (x < 0 || x >= SCREEN_W) continue;
    const foot = s.horizonRow[x] - 1;
    let top = 0;
    let crest = W;
    let dark = false;
    switch (site.kind) {
      case "village": {
        // Two gabled masses, the second lower, ridge catching the moon.
        const split = Math.round(sw * 0.42) - half;
        const block = j < split ? sh : Math.max(2, Math.round(sh * 0.62));
        const edge = j === -half || j === half || j === split;
        top = block - (edge ? 1 : 0);
        break;
      }
      case "henge": {
        // Three trilithons: paired posts under a lintel, sky between.
        const g = Math.max(4, Math.round(sw / 3));
        const inGroup = (j + half) % g;
        const post = inGroup < 2 || inGroup >= g - 2;
        if (post) top = sh;
        else if (sh >= 4) {
          // Lintels hang at the posts' height, not on the ridge. They take
          // the same polarity as the posts they span (see silhouetteColumn).
          const ink = daylight() ? RAMP_G0 : W;
          for (let yy = foot - sh; yy < foot - sh + 2; yy++) {
            if (yy >= 2 && hash(x, yy * 3 + 41) < fade * 1024) s.px(x, yy, ink);
          }
        }
        break;
      }
      case "grove": {
        // A broadleaf crown: stepped, still leafed — the one green crest.
        const n = hash(cx + (j >> 2), 313) % 400;
        top = Math.max(1, Math.round(sh * (0.55 + n / 900)));
        crest = hash(x, 714) < 560 ? G : W;
        dark = true;
        break;
      }
      case "stones": {
        // A ring seen edge-on: pale nubs in a row, sky between them.
        if ((j + half) % 3 === 0) top = 2 + (hash(cx + j, 515) % 2);
        break;
      }
      case "boughs": {
        // The wood, and the few great crowns over it, each a dome.
        const u = (j + half) / Math.max(1, sw);
        const crowns = [[0.14, 0.12, 0.8], [0.36, 0.11, 0.78], [0.52, 0.15, 1], [0.74, 0.11, 0.78], [0.9, 0.09, 0.84]];
        const over = Math.max(...crowns.map(([at, wide, high]) => high * Math.sqrt(Math.max(0, 1 - ((u - at) / wide) ** 2))));
        top = Math.max(1, Math.round(sh * Math.max(over, (0.4 + (hash(j >> 1, 313) % 100) / 900) * Math.min(1, 6 * Math.min(u, 1 - u)))));
        crest = hash(j, 714) < 560 ? G : W;
        dark = true;
        break;
      }
      case "spire": {
        top = Math.round(sh * (Math.abs(j) < 2 ? 1 : 0.62));
        break;
      }
      case "horned": {
        // Waisted, and forked at the top.
        const r = Math.abs(j) / half;
        top = Math.round(sh * (r > 0.75 ? 0.4 : r > 0.55 ? 1 : r > 0.2 ? 0.84 : 0.9));
        dark = true;
        crest = K;
        break;
      }
      case "hut": {
        top = sh - Math.min(Math.abs(j), 1);
        break;
      }
    }
    silhouetteColumn(s, x, foot, top, fade, crest, dark);
  }
  // A hearth left burning: the one warm pixel on the night skyline.
  if (site.kind === "village" && sh >= 4 && fade > 0.5) {
    const hx = cx - (half >> 1);
    if (hx >= 0 && hx < SCREEN_W) s.px(hx, s.horizonRow[hx] - 2, Y);
  }
}

function drawSkylineRing(s: Screen, cam: CameraState): void {
  if (LOOK.skyline === "off") return;
  const yaw = cam.yaw;
  for (const site of SKY_SITES) {
    const dx = site.x - cam.x;
    const dy = site.y - cam.y;
    const dist = Math.hypot(dx, dy);
    if (dist < site.cull) continue;
    const d = wrapAngle(Math.atan2(dx, dy) - yaw);
    if (Math.abs(d) > 1.15) continue;
    const cx = Math.round(128 + d * SKY_PX_PER_RAD);
    const scale = SKY_PX_PER_RAD / dist;
    // The black tower is meant to be seen, and to be the size it is.
    const horned = site.kind === "horned";
    const sh = horned ? Math.round((site.h * FOCAL) / dist) : Math.max(2, Math.min(16, Math.round(site.h * scale)));
    const sw = Math.max(4, Math.min(34, Math.round(site.w * scale)));
    const fade = Math.min(1, (dist - site.cull) / 250);
    drawSiteShape(s, site, cx, sw, sh, fade);
  }
  if (LOOK.skyline !== "peopled") return;
  // Between the real places, ruin the horizon a little: broken wall stubs
  // and lone menhirs at fixed azimuths, so any turn sweeps something past.
  // Nameless dressing, same fiction as the ranges behind them.
  const scroll = Math.round(yaw * SKY_PX_PER_RAD);
  for (let x = -6; x < SCREEN_W + 6; x += 16) {
    const wx = (((x + scroll) % SKY_PERIOD) + SKY_PERIOD) % SKY_PERIOD;
    const cell = wx - (wx % 16);
    const t = hash(cell, 2029);
    if (t >= 96) continue;
    const tx = x + (t % 9) - 4;
    if (tx < 0 || tx >= SCREEN_W) continue;
    if (t < 66) {
      // A wall stub, one end still standing a little taller.
      const rw = 3 + (t % 4);
      const rh = 2 + ((t >> 2) % 3);
      for (let j = 0; j < rw; j++) {
        const x2 = tx + j;
        if (x2 >= SCREEN_W) break;
        const top = rh + (j === 0 ? 1 : 0) - ((t >> (j & 7)) & 1);
        silhouetteColumn(s, x2, s.horizonRow[x2] - 1, top, 1, W);
      }
    } else {
      // A lone menhir: a pale sliver you could walk toward and never reach.
      const foot = s.horizonRow[tx] - 1;
      const mh = 3 + (t % 2);
      for (let yy = foot - mh; yy <= foot; yy++) {
        if (yy >= 2) s.px(tx, yy, yy === foot - mh ? W : hash(tx, yy * 7 + 3) < 540 ? W : K);
      }
    }
  }
}

/** Row the sun's disc is centred on. */
const SUN_ROW = 18;

/** Cloud cells per turn of the sky. SKY_PERIOD divides by it exactly. */
const CLOUD_CELLS = 13;

/**
 * Fair-weather cloud (the `clouds` look). Day took the stars away and put
 * nothing back: two-thirds of the sky was a bare gradient, and the only
 * thing in it that moved when you turned was the sun.
 *
 * Built the way a cloud is on this hardware — a row of overlapping discs
 * cut off flat along the bottom, bright on top, plain white in the belly,
 * and a broken base where the underside is in its own shade. Two decks: a
 * few big ones overhead and a line of flat ones low down, which is the
 * cheapest depth cue a sky has. They are anchored to azimuth like the stars
 * were, so they wheel as you turn, and each deck drifts at its own pace.
 */
function drawClouds(
  s: Screen,
  scroll: number,
  t: number,
  /** Screen column of the sun's disc, or null when it is out of frame. */
  sunX: number | null,
): void {
  const cell = SKY_PERIOD / CLOUD_CELLS;
  for (let deck = 0; deck < 2; deck++) {
    const high = deck === 0;
    const offset = scroll + Math.round(t * (high ? 2.4 : 1.3));
    const first = Math.floor((offset - 48) / cell);
    const last = Math.floor((offset + SCREEN_W + 48) / cell);
    for (let c = first; c <= last; c++) {
      const id = ((c % CLOUD_CELLS) + CLOUD_CELLS) % CLOUD_CELLS;
      const h = hash(id * 7 + deck * 131, 4409 + deck * 17);
      if (h >= (high ? 640 : 560)) continue;
      const cx = c * cell + cell / 2 + (h % 17) - 8 - offset;
      const base = high ? 12 + (h % 12) : 36 + (h % 8);
      const half = high ? 12 + ((h >> 3) % 13) : 10 + ((h >> 3) % 12);
      const big = high ? 5 + ((h >> 5) % 4) : 2 + ((h >> 5) % 2);
      const puffs = 3 + ((h >> 2) % 3);
      for (let x = Math.floor(cx - half - big - 1); x <= cx + half + big + 1; x++) {
        if (x < 0 || x >= SCREEN_W) continue;
        // The cloud's upper edge in this column: the highest disc over it.
        let top = base + 1;
        for (let i = 0; i < puffs; i++) {
          const along = puffs === 1 ? 0 : (i / (puffs - 1)) * 2 - 1;
          const r =
            big * (0.55 + 0.45 * Math.cos(along * 1.25)) + ((h >> (i + 1)) & 1);
          const dx = x - (cx + along * half);
          if (Math.abs(dx) >= r) continue;
          top = Math.min(top, base - r * 0.55 - Math.sqrt(r * r - dx * dx));
        }
        const from = Math.max(0, Math.ceil(top));
        const depth = base - from + 1;
        for (let y = from; y <= base; y++) {
          if (sunX !== null) {
            // The sun burns through whatever drifts across it. A white disc
            // behind a white cloud is no disc at all, and the one light in
            // the sky should not go out every half a minute.
            const r = Math.hypot(x - sunX, y - SUN_ROW);
            if (r < 14 || (r < 20 && hash(x, y * 3 + 1) < ((20 - r) / 6) * 1000)) {
              continue;
            }
          }
          if (y === base && depth > 2) {
            // The underside, in its own shade: a broken line in the sky's
            // darker air, so the base reads flat without being ruled.
            s.px(x, y, ((x + (h & 1)) & 1) === 0 ? W : RAMP_S0 + 2);
          } else {
            s.px(x, y, (y - from) / depth < 0.6 ? BW : W);
          }
        }
      }
    }
  }
}

/**
 * `dead` is how much of the sky the old woods own, 0..1 — a fade rather than
 * the hard switch at DEAD_WOOD_X it used to be, so the band's own weather
 * comes up as you walk into it instead of snapping over in one step.
 */
function drawSky(s: Screen, cam: CameraState, dead: number, t = 0): void {
  const yaw = cam.yaw;
  const deep = dead > 0.5;
  const day = daylight();
  const low = lowSun();
  const moon = lowMoon();
  const scroll = Math.round(yaw * SKY_PX_PER_RAD);
  const skyline = low ? RAMP_G0 : deep && !day ? W : G;
  // The sky's ground tone goes down first, so the stars, the ranges and the
  // copse all stand in front of it. Under the ULAplus ramps it is a true
  // zenith-to-horizon gradient through the palette's sky rows; otherwise a
  // thin dither of blue into black low down — faint on purpose, since much
  // past a fifth coverage it stops being air and becomes a painted band
  // competing with the horizon.
  if (low) {
    // Banded, not blended: seven flat colours with one checked row between
    // each pair. A dither across the whole sky turns these hues to mud, and
    // the bands are most of what makes it look like a sunset at all.
    const top = SKY_RAMP_SHADED.length - 1;
    for (let y = 0; y < HORIZON; y++) {
      if (sixteenBit()) {
        s.rect(0, y, SCREEN_W, 1, SKY);
        continue;
      }
      const level = Math.pow(y / (HORIZON - 1), 1.05) * top;
      const band = Math.floor(level);
      const seam = level - band > 0.82;
      for (let x = 0; x < SCREEN_W; x++) {
        const step = seam && ((x + y) & 1) === 1 ? 1 : 0;
        s.px(x, y, SKY_RAMP_SHADED[Math.min(top, band + step)]);
      }
    }
  } else if (LOOK.ramps) {
    const ramp = LOOK.shades ? SKY_RAMP_SHADED : SKY_RAMP_ULAPLUS;
    // Night air thickens fast and then stays thick, so the gradient is
    // barely off its zenith until it is nearly down at the land. Daylight
    // spends the same rungs far more evenly: the pale band above the horizon
    // is a third of the sky, not a fringe, and it is most of what makes the
    // picture read as light.
    const curve = day ? 0.85 : 1.7;
    for (let y = 0; y < HORIZON; y++) {
      const level = Math.pow(y / (HORIZON - 1), curve);
      for (let x = 0; x < SCREEN_W; x++) {
        s.px(x, y, rampColour(ramp, level, x, y));
      }
    }
  } else if (LOOK.skyGlow) {
    const glowTop = HORIZON - 18;
    for (let y = glowTop; y < HORIZON; y++) {
      const level = ((y - glowTop) / 18) * 0.2;
      for (let x = 0; x < SCREEN_W; x++) {
        if (rampColour(SKY_RAMP, level, x, y) !== K) s.px(x, y, B);
      }
    }
  }
  // The land itself, standing between the stars and the moor: a far range
  // and a nearer one. Hills on a black sky are not painted, they are the
  // absence of stars, so their profile is worked out first and everything
  // above is drawn against it.
  const far: number[] = [];
  const near: number[] = [];
  for (let x = 0; x < SCREEN_W; x++) {
    const wx = (((x + scroll) % SKY_PERIOD) + SKY_PERIOD) % SKY_PERIOD;
    far.push(ridgeAt(wx, 0));
    near.push(ridgeAt(wx, 1));
    // The ranges are part of the visible skyline: fold their crest into
    // horizonRow so horizon dressing stands on whatever the eye reads as
    // the land's edge — these ridges here, the relief's crest when it
    // climbs higher (the ground pass keeps the minimum).
    s.horizonRow[x] = Math.min(
      s.horizonRow[x],
      HORIZON - 1 - Math.round(Math.max(far[x], near[x])),
    );
  }
  // Stars, anchored to azimuth so they wheel as you turn, and denser in a
  // band across the sky — a night this dark should have a milky way in it.
  // The night look deepens the field: a finer grid, three magnitudes with
  // the faintest in blue, a dust of blue grain along the band, and the odd
  // great star drawn as a cross — the one light in the sky you could name.
  const rich = LOOK.key !== "off";
  const stepX = rich ? 5 : 7;
  if (day && LOOK.clouds) {
    const toSun = wrapAngle(MOON_AZIMUTH - yaw);
    drawClouds(
      s,
      scroll,
      t,
      Math.abs(toSun) < 1.1 ? Math.round(128 + toSun * SKY_PX_PER_RAD) + 1 : null,
    );
  }
  // No stars at noon: on pale air the faintest magnitude is a dark blue speck.
  for (let y = 2; (!day || moon) && y < HORIZON - 3; y += rich ? 2 : 3) {
    for (let x = 0; x < SCREEN_W; x += stepX) {
      const wx = (((x + scroll) % SKY_PERIOD) + SKY_PERIOD) % SKY_PERIOD;
      const h = hash(wx - (wx % stepX), y);
      // The band runs at a slant, so turning sweeps along it.
      const band = Math.abs(y - (14 + Math.sin((wx / SKY_PERIOD) * Math.PI * 2) * 13));
      const ceiling = HORIZON - 1 - Math.max(far[x] ?? 0, near[x] ?? 0);
      const threshold = rich
        ? band < 11
          ? 250 - band * 16
          : 74
        : band < 9
          ? 210 - band * 14
          : 62;
      if (h >= threshold) {
        // Stars too faint to resolve: a grain of blue dust in the band.
        if (rich && band < 10 && hash(wx, y * 13 + 5) < 76 - band * 7) {
          const dy = y + ((h >> 2) % 2);
          if (dy <= ceiling) s.px(x + (h % stepX), dy, B);
        }
        continue;
      }
      const py = y + ((h >> 3) % 3);
      if (py > ceiling) continue;
      const px = x + (h % 5);
      if (!rich) {
        s.px(px, py, h % 9 === 0 ? BW : W);
        continue;
      }
      s.px(px, py, h % 29 === 0 ? BW : h % 3 === 0 ? W : B);
      if (h === 0 && py > 2 && py < ceiling - 2) {
        // A great star: bright heart, four faint points.
        s.px(px - 1, py, W);
        s.px(px + 1, py, W);
        s.px(px, py - 1, W);
        s.px(px, py + 1, W);
        s.px(px, py, BW);
      }
    }
  }
  // Whatever lights the world holds its bearing in the sky: the crescent at
  // night, and by day the sun the far slopes and the water are already lit
  // from. Both hang at MOON_AZIMUTH, so nothing else about the lighting has
  // to know which one is up there.
  const d = wrapAngle(MOON_AZIMUTH - yaw);
  if (Math.abs(d) < 1.1) {
    const mx = Math.round(128 + d * SKY_PX_PER_RAD) - 10;
    if (low && !moon) {
      // Large, flat and down among the hills. No glare: the sky around it is
      // already the colour of the glare, and the ranges drawn over its lower
      // half are what say how low it is.
      for (let hy = -SUN.r; hy <= SUN.r; hy++) {
        for (let hx = -SUN.r; hx <= SUN.r; hx++) {
          const r = Math.hypot(hx, hy);
          if (r > SUN.r) continue;
          s.px(mx + 11 + hx, SUN.row + hy, r < SUN.r * SUN.core ? BW : BY);
        }
      }
    } else if (day && !moon) {
      // A burnt-out disc and the glare around it, thinning to nothing. Drawn
      // in bright white on a sky that is already pale: the sun reads by
      // being the one thing up there with no dither in it at all.
      for (let hy = -11; hy <= 11; hy++) {
        for (let hx = -11; hx <= 11; hx++) {
          const r = Math.sqrt(hx * hx + hy * hy);
          if (r > 11) continue;
          if (r > 5.4 && hash(mx + hx, hy * 5 + 3) > 700 * (1 - (r - 5.4) / 5.6)) {
            continue;
          }
          s.px(mx + 11 + hx, SUN_ROW + hy, BW);
        }
      }
    } else if (sixteenBit()) {
      // A round moon in its first quarter, its dark side just to be seen.
      for (let hy = -11; hy <= 11; hy++) {
        for (let hx = -11; hx <= 11; hx++) {
          if (Math.hypot(hx, hy) > 11) continue;
          const bite = Math.hypot(hx - 6, hy + 2) - 10.4;
          s.px(mx + 11 + hx, 18 + hy, bite > 1 ? BW : bite > 0 ? W : bite > -1 ? mixInk(W, RAMP_S0) : RAMP_S0 + 2);
        }
      }
    } else {
      // A thin halo hugging the disc: thinning outward so it reads as air
      // around the moon rather than as a panel pasted behind it.
      for (let hy = -4; hy <= 26; hy++) {
        for (let hx = -6; hx <= 28; hx++) {
          const n = Math.sqrt((hx - 11) ** 2 / 210 + (hy - 11) ** 2 / 175);
          if (n > 1 || n < 0.62) continue;
          if (hash(mx + hx, hy * 3) > 340 * (1 - n)) continue;
          s.px(mx + hx, 6 + hy, W);
        }
      }
      s.blit(MOON, mx, 6, 2);
    }
  }
  // The dying sun. EMBER_DUSK is a table of amber, olive and bone described in
  // palette.ts as firelight and late sun, and nothing in the band ever emitted
  // the warm end of it — the wood is bone-white by decision, and the sky over
  // it was the same cold gradient the moor gets. This is the light those
  // colours are supposed to be lit BY, put back on the one bearing it can come
  // from, banked low in the west where the sun went.
  //
  // It may be warm and bright this low in the frame for the same reason the
  // leyline may: it is a light SOURCE, and everything stands in front of it.
  // Pale haze over the same rows does the opposite — on black paper, adding
  // light to the far field makes it the brightest thing on screen and drags it
  // forward, which is how the moor's earlier attempt at horizon mist failed.
  // Under the low sun the real thing is up there, and one is enough.
  if (dead > 0.02 && !low) {
    const centre = 128 + wrapAngle(EMBER_AZIMUTH - yaw) * SKY_PX_PER_RAD;
    for (let x = 0; x < SCREEN_W; x++) {
      // Wide and low. Narrower than this it reads as a second moon; and with
      // the falloff squared it rises to a point over the bearing and becomes
      // a mountain standing in the sky, so the profile is deliberately flatter
      // than linear across the middle and only steepens at the edges.
      const across = 1 - Math.min(1, Math.abs(x - centre) / 104);
      if (across <= 0) continue;
      // Banked on the near ridge rather than on the horizon row: everything
      // from that crest down is about to be filled solid black as the near
      // range's mass, so a glow drawn at the horizon is painted out entirely.
      // Sitting above the crest also puts the hills in front of it, black
      // against the light, which is what a sunset behind a ridge looks like.
      const base = HORIZON - 1 - Math.round(near[x]);
      const reach = 16 * Math.pow(across, 0.7) * dead;
      for (let y = base; y > base - reach; y--) {
        const up = (base - y) / Math.max(1, reach);
        // Never solid even at its heart — about two-thirds cover along the
        // skyline, falling away fast, so it stays air rather than paint.
        if (hash(x * 3, y * 7 + 5) > 660 * (1 - up) ** 1.8) continue;
        s.px(x, y, up < 0.22 ? BY : up < 0.62 ? Y : R);
      }
    }
  }
  // The far range: at night a moonlit slope, drawn as a flank that thins
  // downward. A crest line alone is a wire strung across the sky — hills
  // only read as land when the ground below the crest has some light on it.
  //
  // By day the range is solid instead, painted in the sky's own zenith rung.
  // That is the whole of aerial perspective in one line: distance is not
  // darker, it is *bluer and flatter*, and a far hill is nearer the colour
  // of the sky above it than anything on the ground. Standing several rungs
  // under the pale air at the horizon it separates cleanly, and a broken
  // white cap gives the tops their snow.
  for (let x = 0; x < SCREEN_W; x++) {
    const wx = (((x + scroll) % SKY_PERIOD) + SKY_PERIOD) % SKY_PERIOD;
    const crest = HORIZON - 1 - Math.round(far[x]);
    if (day) {
      for (let y = crest; y < HORIZON; y++) s.px(x, y, low ? FAR_RANGE : RAMP_S0);
      if (low) continue;
      if (hash(wx, 91) < 560) {
        s.px(x, crest, W);
        if (hash(wx, 137) < 420) s.px(x, crest + 1, W);
      }
      continue;
    }
    for (let y = crest; y < HORIZON; y++) {
      const down = (y - crest) / Math.max(1, HORIZON - crest);
      const lit = y === crest ? 880 : 130 * (1 - down) ** 2;
      if (hash(wx, y * 7 + 11) < lit) s.px(x, y, W);
    }
  }
  // The near range in front of it, turned away from the light: a dark mass
  // that eats the far slope, with one bright edge along its top. It belongs
  // here in the sky pass, behind everything standing on the ground — drawn
  // after the billboards it lays a dashed white rule across the treetops.
  //
  // Black at night, because an unlit hill IS the absence of stars. By day it
  // takes the bottom of the ground ladder instead: the same shadowed earth
  // the near moor's hollows are made of, which reads as a wooded ridge under
  // the sun rather than as a hole cut in the sky.
  const mass = day ? RAMP_G0 : K;
  for (let x = 0; x < SCREEN_W; x++) {
    const wx = (((x + scroll) % SKY_PERIOD) + SKY_PERIOD) % SKY_PERIOD;
    const crest = HORIZON - 1 - Math.round(near[x]);
    for (let y = crest; y < HORIZON; y++) s.px(x, y, mass);
    if (!low && (((wx >> 1) & 1) === 0 || hash(wx, 407) < 500)) {
      s.px(x, crest, deep && !day ? W : BW);
    }
  }
  // A distant copse made from individual trunks and branches. It shares the
  // sky's azimuth, so it turns continuously instead of sliding as a pasted
  // image.
  //
  // Sparse on purpose, and rooted on the near ridge rather than on the
  // horizon row: a continuous picket of white deadwood along the skyline is
  // the same value and the same band as the hills behind it, and the two
  // together read as one strip of noise. A few trees standing against the
  // sky on a hilltop are worth more than forty in a row.
  for (let x = -5; x < SCREEN_W + 5; x += 8) {
    const wx = (((x + scroll) % SKY_PERIOD) + SKY_PERIOD) % SKY_PERIOD;
    const cell = wx - (wx % 8);
    const t = hash(cell, 1313);
    // Nothing grows on the skyline of a desert.
    if (t >= (deep ? 420 : 210) || desertness(cam.y) > 0.5) continue;
    const tx = x + (t % 5) - 2;
    const th = 8 + (t % (deep ? 15 : 11));
    // White deadwood against a black sky; by day the polarity flips and the
    // same trees are dark shapes standing on a bright one.
    const ink = day ? mass : deep || t % 4 !== 0 ? W : G;
    // Stand them on the ridge the eye reads as the near skyline.
    const foot =
      HORIZON - 1 - Math.round(near[Math.max(0, Math.min(SCREEN_W - 1, tx))] ?? 0);
    for (let k = 0; k < th; k++) {
      if (k < 3 || ((k + t) & 3) !== 0) s.px(tx, foot - k, ink);
    }
    for (let k = 4; k < th - 1; k += 4) {
      const reach = 1 + ((t >> (k % 8)) & 3);
      const by = foot - k;
      for (let arm = 1; arm <= reach; arm++) {
        s.px(tx - arm, by - Math.floor(arm / 2), ink);
        if ((t + k) % 3 !== 0) s.px(tx + arm, by - Math.ceil(arm / 2), ink);
      }
    }
  }
  // Low scrub catching the light along the foot of the near ridge. The old
  // broken horizon line has gone with it: the ridge crest IS the skyline
  // now, and two skylines a few pixels apart only ever read as one smear.
  for (let x = 0; x < SCREEN_W; x++) {
    const wx = (((x + scroll) % SKY_PERIOD) + SKY_PERIOD) % SKY_PERIOD;
    const t = hash(wx - (wx % 23), 777);
    if (t >= 200) continue;
    const tx = (t % 19) + wx - (wx % 23);
    if (tx !== wx) continue;
    const th = 2 + (t % 3);
    for (let k = 0; k < th; k++) s.px(x, HORIZON - 2 - k, skyline);
    s.px(x + 1, HORIZON - 1 - th + (t % 2), skyline);
  }
}

// ------------------------------------------------------------------- ground

/**
 * Draw the ground plane. Leyline pixels are returned instead of drawn:
 * the leyline is light, not paint, so it is composited after the attribute
 * pass (a 2px cyan core must not lose a cell's two-colour vote to moor
 * green and vanish).
 */
function drawGround(s: Screen, cam: CameraState, t: number): number[] {
  const ley: number[] = [];
  const sin = Math.sin(cam.yaw);
  const cos = Math.cos(cam.yaw);
  const { ex: cx, ey: cy } = eyeOf(cam);
  const eyeY = eyeHeight(cam);
  for (let sy = HORIZON; sy < HUD_TOP; sy++) {
    const depth = sy - HORIZON || 0.5;
    // Raising the eye pushes the same screen row further out across the
    // moor — the whole trick behind the view from the tower top.
    const z = (eyeY * FOCAL) / depth;
    // Distance falloff: the ground is shaded, so the whole field simply gets
    // darker with range and the dither thins itself out. The curve has to be
    // gentle in z — perspective crushes the far half of the world into a few
    // scanlines, and a linear falloff spends the entire fade in about four of
    // them, which puts a hard edge back on the horizon.
    const far = 1 - Math.min(1, (z / 2400) ** 0.55);
    const footprint = z / FOCAL;
    const rowBase = sy * SCREEN_W;
    for (let sx = 0; sx < SCREEN_W; sx++) {
      const l = ((sx - 128) * z) / FOCAL;
      const wx = cx + sin * z + cos * l;
      const wy = cy + cos * z - sin * l;
      const colour = groundColour(wx, wy, footprint, t, sx, sy, far);
      if (colour === K) continue;
      // Leyline light never fades with distance and skips the clash pass.
      if (isLeyLight(colour)) {
        ley.push(rowBase + sx, colour);
        continue;
      }
      const lit =
        LOOK.shadows && shadowReaches(z, sx, sy) && shadowAt(wx, wy)
          ? inShadow(colour)
          : colour;
      s.fb[rowBase + sx] = lowSun() && sixteenBit() ? sward(lit, wx, wy, z, footprint, sx, sy) : lit;
    }
  }
  return ley;
}

/**
 * Slope shading: move a colour one step along the look's ground ramp.
 * Colours that are not on the ramp — stones, water, cobbles — keep their
 * own light and pass through untouched.
 */
function shiftInRamp(colour: number, shade: number, top = Infinity): number {
  const ramp = groundRamp();
  const i = ramp.indexOf(colour);
  if (i < 0) return colour;
  const ceiling = Math.min(ramp.length - 1, top);
  return ramp[Math.min(ceiling, Math.max(0, i + shade))];
}

/**
 * Ground in shadow: the same ground, further down its own ramp. Things that
 * are not on the ramp — a cobble, a fallen leaf, standing water — take their
 * hue's dim rung instead, so a shadow never leaves sunlit grit inside it.
 *
 * The drop is a fraction of the ladder rather than a count of rungs, because
 * the ladders differ in length and a shadow should cost the same share of
 * the light on any of them. Moonlight is the weaker lamp and its shadows are
 * shallower: the night ground starts dark, and a deep step there is a hole.
 */
function inShadow(colour: number): number {
  const ramp = groundRamp();
  const i = ramp.indexOf(colour);
  if (i < 0) return colour === K ? K : dimmed(colour, 1);
  // Flat ground uses every other rung, and one of those is too shallow a
  // shadow and two too deep: take the same three fine rungs the blend does.
  if (flatGround()) return Math.max(RAMP_G0, colour - 3);
  const drop = Math.max(1, Math.round((ramp.length - 1) * (daylight() ? 0.42 : 0.3)));
  return ramp[Math.max(0, i - drop)];
}

/**
 * Does the shadow mask have anything to say at this depth? Past the range it
 * does not, and over the last quarter of it the answer thins through the
 * dither, so shadows fade out up the moor rather than ending on a line.
 */
function shadowReaches(z: number, sx: number, sy: number): boolean {
  if (z >= SHADOW_RANGE) return false;
  const edge = SHADOW_RANGE * 0.72;
  if (sixteenBit()) return z < SHADOW_RANGE * 0.86;
  return z < edge || bayer(sx, sy) > (z - edge) / (SHADOW_RANGE - edge);
}

/** Past this depth the ground under the low sun gives up a rung of light. */
const LOW_SUN_FAR = 1000;

/**
 * The relief ground: per-column voxel-space march over the heightfield.
 * Near-to-far, each column fills upward from the last drawn row, so a near
 * ridge naturally occludes the valley behind it and crests rise past the
 * flat-world horizon into the sky. Returns leyline light for post-pass
 * compositing, exactly like the flat renderer.
 */
function drawGroundRelief(s: Screen, cam: CameraState, t: number): number[] {
  const ley: number[] = [];
  const sin = Math.sin(cam.yaw);
  const cos = Math.cos(cam.yaw);
  const { ex: cx, ey: cy } = eyeOf(cam);
  const eyeAbs = eyeHeight(cam) + terrainHeight(cam.x, cam.y);
  // Ridges occlude what stands behind them: every painted ground pixel
  // records its depth, and blitScaled refuses to paint a farther sprite
  // over a nearer hillside.
  const gz = s.acquireGroundZ();
  const cast = LOOK.shadows;
  const low = lowSun();
  const fair = low && sixteenBit();
  /** Up to the top of the glass: a mountain close by has no sky over it. */
  const CAP = 0;
  // Her back to a cliff, the eye would be inside it. What is between the two of
  // them is never higher than what she stands on.
  const under = eyeAbs - eyeHeight(cam) + 3;
  for (let sx = 0; sx < SCREEN_W; sx++) {
    let bottom = HUD_TOP;
    let prevRow = HUD_TOP + 8;
    let prevWx = cx;
    let prevWy = cy;
    let prevH = eyeAbs - eyeHeight(cam);
    let prevZ = 1;
    for (let z = 12; z < 3800 && bottom > CAP; z += 2 + z * 0.02) {
      const l = ((sx - 128) * z) / FOCAL;
      const wx = cx + sin * z + cos * l;
      const wy = cy + cos * z - sin * l;
      let h = terrainHeight(wx, wy);
      if (z < CAM_BACK + 4 && h > under) h = under;
      const row = HORIZON + ((eyeAbs - h) * FOCAL) / z;
      if (row < bottom) {
        // Slopes rising away present their face to the viewer and catch
        // the moon; falling ground turns away into shadow. The step is in
        // ramp rungs, so a finer ramp needs more of them to shift a hillside
        // by the same amount of light.
        const grade = (h - prevH) / Math.max(1, z - prevZ);
        const step = LOOK.shades && !flatGround() ? 2 : 1;
        const shade = grade > 0.055 ? step : grade < -0.055 ? -step : 0;
        // Graded, the same light arrives over twice the run of slope: half
        // of it by the old threshold, all of it by double that, and the
        // fraction in between resolved per pixel through the dither below.
        const soft = LOOK.softSlope
          ? Math.max(-1, Math.min(1, grade / 0.11)) * step
          : 0;
        // The same falloff as the flat renderer, so a hillside recedes on
        // exactly the terms the level moor does.
        const far = 1 - Math.min(1, (z / 2400) ** 0.55);
        const top = Math.max(Math.ceil(row), CAP);
        for (let y = bottom - 1; y >= top; y--) {
          const f = (y - row) / (prevRow - row);
          const swx = wx + (prevWx - wx) * f;
          const swy = wy + (prevWy - wy) * f;
          let colour = groundColour(swx, swy, z / FOCAL, t, sx, y, far);
          const idx = y * SCREEN_W + sx;
          if (isLeyLight(colour)) {
            // Leyline light overlays after the clash pass; the hillside
            // under it is mid-ramp soil, not a hole.
            ley.push(idx, colour);
            colour = rampColour(groundRamp(), groundLevel(0.45, far), sx, y);
          } else if (LOOK.softSlope) {
            if (soft !== 0) {
              const whole = Math.floor(soft);
              colour = shiftInRamp(
                colour,
                whole + (bayer(sx, y) < soft - whole ? 1 : 0),
                deadness(swx) > 0.5 ? bareRampTop() : Infinity,
              );
            }
          } else if (shade !== 0) {
            // A moonlit slope steps one rung up the ground ladder — and that
            // ladder runs on past bare soil into turf, so in the dead wood a
            // slope facing the moon can grow the grass the band is defined by
            // not having. It is a small effect on its own; it is the litter
            // drifts that make it worth stopping, since they put much more of
            // this floor on the top soil rung for the slope to step off.
            colour = shiftInRamp(
              colour,
              shade,
              deadness(swx) > 0.5 ? bareRampTop() : Infinity,
            );
          }
          if (
            cast &&
            shadowReaches(z, sx, y) &&
            shadowAt(swx, swy) &&
            !(low && streetLamp(swx, swy) > 0)
          ) {
            colour = inShadow(colour);
          }
          if (low && !fair && z > LOW_SUN_FAR && colour > RAMP_G0 + 1 && colour < RAMP_G0 + RAMP_G_N) {
            // The last light rakes what is near; the far moor sinks a rung.
            colour--;
          }
          s.fb[idx] = fair ? sward(colour, swx, swy, z, z / FOCAL, sx, y) : colour;
          gz[idx] = z;
        }
        bottom = top;
      }
      prevRow = row;
      prevWx = wx;
      prevWy = wy;
      prevH = h;
      prevZ = z;
    }
    s.horizonRow[sx] = Math.min(s.horizonRow[sx], bottom);
  }
  return ley;
}

// --------------------------------------------------------------------- hero

function drawHero(s: Screen, t: number, fight?: FightView): void {
  const mid = fight?.column ?? 128;
  if (fight && fight.fallen !== null) {
    // Going out: he comes apart upward, as the spirits do.
    const stage = Math.min(5, Math.floor(fight.fallen * 4.2));
    if (fight.fallen > 1.45) return;
    const gone = spirit(heroShade(), stage);
    s.blit(gone, mid - 4 - (gone.w >> 1), HUD_TOP - gone.h - 2, 1);
    return;
  }
  // Struck a moment ago, and not to be struck again just yet.
  if (fight?.blinking && Math.floor(t * 18) & 1) return;

  // Ley-glow pools on the ground UNDER the mage, so it goes down first —
  // drawn after, it washed over the robe.
  const glowY = HUD_TOP - 3;
  for (let gy = glowY - 3; gy <= glowY + 1 && !fight?.pose.leaping; gy++) {
    const dy = gy - glowY;
    const half = Math.max(3, Math.round(Math.sqrt(Math.max(0, 1 - (dy * dy) / 16)) * 13));
    for (let gx = mid - half; gx <= mid + half; gx++) {
      const edge = Math.abs(gx - mid) > half - 3;
      if (!edge && !sixteenBit() && ((gx + gy) & 1) !== 0) continue;
      s.px(gx, gy, Math.abs(gx - mid) < 2 ? BC : C);
    }
  }
  const pose = fight?.pose ?? AT_REST;
  drawMage(s, mid, t, pose);
  if (!fight) return;
  const tip = staffTip(mid, t, pose);
  if (fight.burning) drawBurning(s, mid, t);
  if (fight.grip) drawGrip(s, mid, fight.grip, t);
  drawSpells(s, mid, tip.x, tip.y, fight, t);
  drawCharge(s, tip.x, tip.y, pose.charge, t, staffLight(pose.gilt));
}

export interface LightningState {
  /** World-space impact point. */
  x: number;
  y: number;
  height: number;
  hit: boolean;
  /** How full the charge was, to 1; a single bolt has none. */
  strength?: number;
  /** Whom it goes on to from there, one after another, and when it gets to each. */
  hops?: readonly { foe: Billboard; from: number }[];
  seed: number;
  until: number;
}

function lightningLine(
  s: Screen,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  colour: number,
): void {
  let x = Math.round(x0);
  let y = Math.round(y0);
  const tx = Math.round(x1);
  const ty = Math.round(y1);
  const dx = Math.abs(tx - x);
  const sx = x < tx ? 1 : -1;
  const dy = -Math.abs(ty - y);
  const sy = y < ty ? 1 : -1;
  let error = dx + dy;
  while (true) {
    if (y < HUD_TOP) s.px(x, y, colour);
    if (x === tx && y === ty) break;
    const twice = error * 2;
    if (twice >= dy) {
      error += dy;
      x += sx;
    }
    if (twice <= dx) {
      error += dx;
      y += sy;
    }
  }
}

/** One strand of lightning, crooked in the middle and true at both ends. */
function strand(
  s: Screen,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  seed: number,
  wild: number,
  /** Lines laid side by side, outermost first: how far off, across or down, and the ink. */
  lay: ReadonlyArray<readonly [number, number, number]>,
  gilt?: boolean,
): void {
  const [dim, bright] = staffLight(gilt);
  const segments = 9;
  const pts: [number, number][] = [[x0, y0]];
  for (let i = 1; i <= segments; i++) {
    const p = i / segments;
    const taper = i === segments ? 0 : Math.sin(p * Math.PI) * wild;
    pts.push([
      x0 + (x1 - x0) * p + ((hash(seed * 43 + i, 701) % 13) - 6) * taper,
      y0 + (y1 - y0) * p + ((hash(seed * 71, i * 37) % 7) - 3) * taper,
    ]);
  }
  for (const [ox, oy, ink] of lay) {
    for (let i = 1; i < pts.length; i++) {
      lightningLine(s, pts[i - 1][0] + ox, pts[i - 1][1] + oy, pts[i][0] + ox, pts[i][1] + oy, ink === C ? dim : ink === BC ? bright : ink);
    }
  }
}

/** Eight rays from where lightning lands. */
function spark(s: Screen, x: number, y: number, r: number, seed: number, gilt?: boolean): void {
  const turn = (hash(seed, 7) % 100) / 60;
  for (let i = 0; i < 8; i++) {
    const a = (i * Math.PI) / 4 + turn;
    lightningLine(s, x, y, x + Math.cos(a) * r, y + Math.sin(a) * r, i % 2 === 0 ? BW : staffLight(gilt)[1]);
  }
}

/** Fine threads, a bolt, and what is laid round a bolt for a charge that has gathered. */
const THREAD = [[0, 1, C], [0, 0, BC]] as const;
const BOLT = [[-1, 0, C], [1, 0, BC], [0, 0, BW]] as const;
const LAID = [
  [[-1, 0, C], [1, 0, C], [0, -1, BC], [0, 1, BC], [0, 0, BW]],
  [[-2, 0, C], [2, 0, C], [0, 2, C], [-1, 0, BC], [1, 0, BC], [0, 1, BW], [0, 0, BW]],
  [[-3, 0, C], [3, 0, C], [0, -3, C], [0, 3, C], [-2, 0, BC], [2, 0, BC], [0, 2, BC], [0, -1, BW], [0, 1, BW], [0, 0, BW]],
] as const;

/** The lightning, from the head of the staff to wherever in the world it ends. */
export function drawLightning(
  s: Screen,
  cam: CameraState,
  t: number,
  bolt: LightningState,
  /** Ground elevation, outdoors: a hill lifts what stands on it. */
  terrain: ((x: number, y: number) => number) | null = null,
  pose: HeroPose = AT_REST,
): void {
  const { fx, fy } = forward(cam.yaw);
  const { ex, ey } = eyeOf(cam);
  const place = (p: { x: number; y: number; height: number }) => {
    const dx = p.x - ex;
    const dy = p.y - ey;
    const z = dx * fx + dy * fy;
    if (z < 12) return null;
    const rise = terrain ? terrain(p.x, p.y) - terrain(cam.x, cam.y) : 0;
    return { x: 128 + ((dx * fy - dy * fx) * FOCAL) / z, y: heightRow(p.height + rise, z, eyeHeight(cam)) };
  };
  const end = place(bolt);
  if (!end) return;

  const { x: startX, y: startY } = staffTip(mageColumn(cam), t, pose);

  const { strength = 0 } = bolt;
  // A charge crackles for as long as it is seen; a bolt is over too soon to.
  const seed = strength > 0 ? bolt.seed + Math.floor(t * 24) : bolt.seed;
  if (strength > 0) {
    // Threads that go their own way round it, and more of them as it builds.
    for (let i = 0; i < 1 + Math.floor(strength * 3.2); i++) {
      const wide = 6 + strength * 14;
      const ox = ((hash(seed, 811 + i) % 100) / 50 - 1) * wide;
      const oy = ((hash(seed, 823 + i) % 100) / 50 - 1) * wide * 0.6;
      strand(s, startX, startY, end.x + ox, end.y + oy, seed + i * 7 + 3, 2.6, THREAD, pose.gilt);
    }
    let last: { x: number; y: number } | null = end;
    for (const [i, { foe, from }] of (bolt.hops ?? []).entries()) {
      if (t < from) break;
      const to = place({ x: foe.x, y: foe.y, height: (foe.stands ?? 0) + (foe.elevate ?? 0) + foe.height * 0.6 });
      if (to && last) {
        // A thread or two that miss, the body of it, and a star where it lands.
        strand(s, last.x, last.y, to.x, to.y + 3, seed + i * 11 + 5, 2.4, THREAD, pose.gilt);
        strand(s, last.x, last.y, to.x, to.y, seed + i * 11, 1.5, LAID[strength >= 0.6 ? 1 : 0], pose.gilt);
        const fresh = Math.max(0, 1 - (t - from) / 0.16);
        spark(s, to.x, to.y, 4 + Math.round(fresh * 9), seed + i, pose.gilt);
      }
      last = to;
    }
    strand(s, startX, startY, end.x, end.y, seed, 1.2, LAID[Math.min(2, Math.floor(strength * 3))], pose.gilt);
  } else strand(s, startX, startY, end.x, end.y, seed, 1, BOLT, pose.gilt);

  if (bolt.hit) {
    const burst = 6 + Math.round(strength * 9) + (seed & 1);
    const turn = strength > 0 ? (hash(seed, 7) % 100) / 60 : 0;
    for (let i = 0; i < 8; i++) {
      const a = (i * Math.PI) / 4 + turn;
      lightningLine(s, end.x, end.y, end.x + Math.cos(a) * burst, end.y + Math.sin(a) * burst, i % 2 === 0 ? BW : staffLight(pose.gilt)[1]);
    }
  }
}

// ---------------------------------------------------------------------- HUD

function drawText(
  s: Screen,
  text: string,
  x: number,
  y: number,
  scale: number,
  colour: number,
): void {
  if (sixteenBit() && colour !== DROP) drawText(s, text, x + 1, y + 1, scale, DROP);
  let cx = x;
  for (const ch of text) {
    const g = glyph(ch, colour);
    if (g) {
      s.blit(g, cx, y, scale);
      cx += (g.w + 1) * scale;
    } else {
      cx += 4 * scale;
    }
  }
}


export interface HudState {
  /** 1 is full. Hearts can take it past that. */
  lifeforce: number;
  /** His own, from 1 to 50, how far he is on to the next, 0 to 1, and whether it has just gone up. */
  level: number;
  along: number;
  risen: boolean;
  /** What it was a moment ago, catching up. */
  trail: number;
  /** 0..1, what she has to cast with. */
  power: number;
  gems: [boolean, boolean, boolean];
  /** Where she is, named. Captions the area map. */
  place: string;
  /** What she is carrying. */
  carried: readonly string[];
  /** How many of each scroll she has, in the order of their keys. */
  scrolls: readonly number[];
  /** How many of the spells she knows, from the first. */
  known: number;
  /** The one just picked up, or -1. */
  fresh: number;
  /** How much is left, 0 to 1, of a spell that lasts. */
  working: readonly number[];
  /** How many of each scroll there is room for. */
  room: number;
  /** What he has to spend, and whether he has just come by some of it. */
  gold: number;
  richer: boolean;
  /** Where she stands and which way she looks, for the corner dial. */
  cam: { x: number; y: number; yaw: number };
  /** What the dial marks. Refreshed each frame, in place. */
  blips: readonly Blip[];
  /** What there is to do next and where, by the same measure as `cam`; null in a house. */
  guide: Guide | null;
  /** How much running she has left in her, and whether she has run right out. */
  breath: number;
  spent: boolean;
  /** How cold she has got, to 1. */
  chill: number;
  /** Whoever about has something to ask, or to pay her for. */
  callers: readonly Caller[];
  /** Whatever is after her. */
  after: readonly { x: number; y: number }[];
  /** Set indoors; the dial draws the room instead of the moor. */
  plan?: DialPlan;
}

/** The control panel lives in its own module. */
function drawHud(s: Screen, hud: HudState, t: number): void {
  (sixteenBit() ? drawBoard : drawPanel)(s, { ...hud, t });
}

// ------------------------------------------------------------ text windows

/** A framed window in the Dragontorc manner: black field, double border. */
function drawWindow(s: Screen, x: number, y: number, w: number, h: number): void {
  if (sixteenBit()) {
    s.pane(x, y, w, h);
    return;
  }
  const { line } = chrome();
  s.rect(x, y, w, h, K);
  s.rect(x, y, w, 1, BW);
  s.rect(x, y + h - 1, w, 1, BW);
  s.rect(x, y, 1, h, BW);
  s.rect(x + w - 1, y, 1, h, BW);
  s.rect(x + 2, y + 2, w - 4, 1, line);
  s.rect(x + 2, y + h - 3, w - 4, 1, line);
  s.rect(x + 2, y + 2, 1, h - 4, line);
  s.rect(x + w - 3, y + 2, 1, h - 4, line);
}

/** Everything there is to do, and what there is to say of the one under the mark. */
export interface MissionList {
  of: ReadonlyArray<{
    kind: GoalKind;
    text: string;
    paces: number;
    /** Done, and to be paid for; and what the gold mark is on now. */
    ready: boolean;
    on: boolean;
    /** How strong what is there is, if that is more than he is. */
    level: number | null;
    odds: Odds;
  }>;
  at: number;
  /** How many he has done, of all there are. */
  done: number;
  all: number;
  about: string;
  says: readonly string[];
}

export interface OverlayState {
  /** One-line "walk up to it" hint, e.g. "E  SPEAK TO THE HERMIT". */
  prompt: string | null;
  /** What a key does, while there is a fight to learn it in: up out of the way. */
  hint?: string | null;
  /**
   * An open conversation or a wrapped notice, already broken to the window
   * width. An empty `name` renders as a plain message with no speaker.
   */
  dialogue: { name: string; lines: readonly string[]; more: boolean } | null;
  /** A list to pick one from, and which of them the mark is against. */
  choice?: { title: string; of: readonly string[]; at: number };
  /** What somebody has to sell, which of it the mark is against, and what is said of that. */
  missions?: MissionList;
  shop?: { name: string; gold: number; of: ReadonlyArray<Ware & { his: boolean }>; at: number; says: readonly string[] };
}

function drawPrompt(s: Screen, text: string, y = 132): void {
  const w = Math.min(244, textWidth(text, 1) + 22);
  const x = 128 - (w >> 1);
  drawWindow(s, x, y, w, 18);
  s.blit(SPELL_DOT, x + 6, y + 7);
  drawText(s, text, x + 13, y + 6, 1, BY);
}

function drawDialogue(
  s: Screen,
  d: NonNullable<OverlayState["dialogue"]>,
  t: number,
): void {
  const named = d.name.length > 0;
  const top = named ? 17 : 7;
  const h = top + 3 + d.lines.length * 9;
  const y = HUD_TOP - h - 4;
  drawWindow(s, 6, y, 244, h);
  if (named) {
    drawText(s, d.name, 14, y + 6, 1, BC);
    s.rect(14, y + 13, 228, 1, chrome().line);
  }
  for (let i = 0; i < d.lines.length; i++) {
    drawText(s, d.lines[i], 14, y + top + i * 9, 1, named ? W : BY);
  }
  // A blinking chevron, so "there is more" is unmistakable.
  if (d.more && Math.floor(t * 2) % 2 === 0) {
    for (let i = 0; i < 4; i++) s.rect(232 - i, y + h - 8 - i, 1 + i * 2, 1, BY);
  }
}

function drawChoice(s: Screen, c: NonNullable<OverlayState["choice"]>): void {
  const foot = "ARROWS CHOOSE   E GO   M STAY";
  const w = Math.max(textWidth(foot, 1), ...c.of.map((o) => textWidth(o, 1) + 12)) + 24;
  const h = 34 + c.of.length * 10;
  const x = 128 - (w >> 1);
  const y = Math.max(4, (HUD_TOP >> 1) - (h >> 1));
  drawWindow(s, x, y, w, h);
  drawText(s, c.title, x + 12, y + 7, 1, BC);
  s.rect(x + 12, y + 14, w - 24, 1, chrome().line);
  c.of.forEach((text, i) => {
    const on = i === c.at;
    if (on) s.blit(SPELL_DOT, x + 12, y + 20 + i * 10);
    drawText(s, text, x + 24, y + 19 + i * 10, 1, on ? BY : W);
  });
  drawText(s, foot, x + 12, y + h - 11, 1, BG);
}

/** Her list: what each thing costs, and the one under the mark with a picture of it and what it does. */
function drawShop(s: Screen, c: NonNullable<OverlayState["shop"]>): void {
  const [x, y, w] = [6, 27, 244];
  const right = x + w - 12;
  drawWindow(s, x, y, w, 113);
  const coins = (n: number, ty: number, ink: number) => {
    const text = String(n);
    const tx = right - textWidth(text, 1);
    drawText(s, text, tx, ty, 1, ink);
    drawCoin(s, tx - 8, ty);
  };
  drawText(s, c.name, x + 12, y + 7, 1, BC);
  coins(c.gold, y + 7, BY);
  s.rect(x + 12, y + 14, w - 24, 1, chrome().line);
  c.of.forEach(({ name, price, his }, i) => {
    const on = i === c.at;
    const ty = y + 19 + i * 10;
    if (on) s.blit(SPELL_DOT, x + 12, ty + 1);
    drawText(s, name, x + 24, ty, 1, on ? BY : his ? BG : W);
    if (his) drawText(s, "YOURS", right - textWidth("YOURS", 1), ty, 1, BG);
    else coins(price, ty, price > c.gold ? BR : on ? BY : W);
  });
  s.rect(x + 12, y + 79, w - 24, 1, chrome().line);
  const art = pictureOf(c.of[c.at].id);
  s.blit(art, x + 12 + ((17 - art.w) >> 1), y + 82 + ((17 - art.h) >> 1));
  c.says.forEach((line, i) => drawText(s, line, x + 36, y + (c.says.length > 1 ? 84 : 88) + i * 9, 1, W));
  drawText(s, "ARROWS CHOOSE   E BUY   M LEAVE", x + 12, y + 103, 1, BG);
}

const HEADS: Readonly<Record<GoalKind, string>> = {
  mission: "YOUR MISSIONS", new: "NEW MISSIONS", great: "THE GREAT ONES", hunt: "PRACTICE",
};
/** How many lines of the list there is room for at once. */
const LIST_ROWS = 8;

/** The list of what there is to do, under a heading for each sort, as much of it at a time as there is room for. */
function drawMissions(s: Screen, c: MissionList): void {
  const [x, y, w, h] = [6, 4, 244, 137];
  const [left, right] = [x + 12, x + w - 12];
  drawWindow(s, x, y, w, h);
  drawText(s, "MISSIONS", left, y + 6, 1, BC);
  const tally = `${c.done} OF ${c.all} DONE`;
  drawText(s, tally, right - textWidth(tally, 1), y + 6, 1, W);
  s.rect(left, y + 14, w - 24, 1, chrome().line);
  const lines = c.of.flatMap((o, i) => (i > 0 && c.of[i - 1].kind === o.kind ? [i] : [HEADS[o.kind], i]));
  // The mark is kept to the middle of it, as far as there is any more to be shown.
  const top = Math.max(0, Math.min(lines.length - LIST_ROWS, lines.indexOf(c.at) - (LIST_ROWS >> 1)));
  lines.slice(top, top + LIST_ROWS).forEach((line, n) => {
    const ty = y + 19 + n * 9;
    if (typeof line === "string") {
      drawText(s, line, left, ty, 1, BC);
      return;
    }
    const o = c.of[line];
    const at = line === c.at;
    if (at) s.blit(SPELL_DOT, left, ty + 1);
    if (o.on) for (let j = -2; j <= 2; j++) s.rect(left + 11 - (2 - Math.abs(j)), ty + 2 + j, 5 - Math.abs(j) * 2, 1, j < 0 ? BW : BY);
    drawText(s, o.text, left + 18, ty, 1, at ? BY : o.ready ? BG : W);
    const off = String(o.paces);
    const end = right - 8;
    // In full, if there is room for it after what it is of.
    const full = `LEVEL ${o.level}`;
    const strong = left + 18 + textWidth(o.text, 1) + 6 + textWidth(full, 1) <= end - 26 ? full : `L${o.level}`;
    drawText(s, off, end - textWidth(off, 1), ty, 1, at ? BY : W);
    if (o.level !== null) drawText(s, strong, end - 26 - textWidth(strong, 1), ty, 1, ODDS_INK[o.odds]);
    else if (o.ready) drawText(s, "DONE", end - 26 - textWidth("DONE", 1), ty, 1, BG);
  });
  // And which way there is more of it.
  for (let i = 0; i < 3; i++) {
    if (top > 0) s.rect(right - 3 - i, y + 20 + i, 1 + i * 2, 1, BY);
    if (top + LIST_ROWS < lines.length) s.rect(right - 3 - i, y + 88 - i, 1 + i * 2, 1, BY);
  }
  s.rect(left, y + 93, w - 24, 1, chrome().line);
  drawText(s, c.about, left, y + 98, 1, BC);
  c.says.forEach((line, i) => drawText(s, line, left, y + 107 + i * 8, 1, W));
  drawText(s, "ARROWS CHOOSE   E FOLLOW   J CLOSE", left, y + 126, 1, BG);
}

// -------------------------------------------------------------------- frame

/**
 * The hero, the HUD, and any open window, composited over whatever scene was
 * drawn. Outdoors and indoors share this so the mage, her spellbook and her
 * conversations never change shape.
 */
export function drawOverlay(
  s: Screen,
  hud: HudState,
  t: number,
  overlay: OverlayState | undefined,
  fight?: FightView,
): void {
  drawHero(s, t, fight);
  drawBreath(s, hud.breath, hud.spent);
  if (!hud.plan) drawGale(s, hud.cam, t);
  drawFrost(s, hud.chill);
  if (overlay?.missions) drawMissions(s, overlay.missions);
  else if (overlay?.choice) drawChoice(s, overlay.choice);
  else if (overlay?.shop) drawShop(s, overlay.shop);
  else if (overlay?.dialogue) drawDialogue(s, overlay.dialogue, t);
  else if (overlay?.prompt) drawPrompt(s, overlay.prompt);
  // In a house there is one room to look at and no north to it.
  const open = !hud.plan || !!hud.guide;
  // Mid-fight is no time to be told where else to go.
  const quiet = hud.after.length > 0 || !!overlay?.dialogue || !hud.guide;
  if (open && !overlay?.missions) drawCompass(s, { cam: hud.cam, guide: hud.guide, foes: hud.after }, quiet);
  if (overlay?.hint) drawPrompt(s, overlay.hint, !open ? 5 : quiet ? BELOW_COMPASS : BELOW_COMPASS + 10);
  drawHud(s, hud, t);
}

/** What is different about how the moor is to be drawn. */
export interface MoorView {
  /** Features to leave out: she cannot see the keep from its own roof. */
  omit?: ReadonlySet<string>;
  /** How far each door has swung, by doorway id. Absent means shut. */
  doors?: ReadonlyMap<string, number>;
  /** Whatever fighting is going on. */
  fight?: FightView;
  /** She is up on something, and not on it. */
  aloft?: boolean;
  /** How far each of the rockfalls has come apart, to 1. Absent means whole. */
  broken?: ReadonlyMap<string, number>;
}
const NONE_BROKEN: ReadonlyMap<string, number> = new Map();

/** The moor and everything on it, but for the mage. */
export function drawMoor(
  s: Screen,
  cam: CameraState,
  entities: readonly Billboard[],
  t: number,
  { omit, doors, fight, aloft, broken }: MoorView,
): void {
  s.clear();
  if (LOOK.shadows) {
    // Whatever walks casts too, the mage included — though his own shadow
    // mostly falls behind the sprite or under the HUD, and only shows when
    // the light is off to one side.
    //
    // Up on the leads she does not: hers belongs on them, not on the moor.
    const near = entities.filter(
      (e) =>
        !e.elevate &&
        !e.stands &&
        e.height >= 3 &&
        Math.abs(e.x - cam.x) < SHADOW_RANGE &&
        Math.abs(e.y - cam.y) < SHADOW_RANGE,
    );
    setShadowCasters(
      aloft
        ? near
        : [
            ...near,
            {
              x: cam.x,
              y: cam.y,
              sprite: heroShade(),
              height: (HERO_TALL * CAM_BACK) / FOCAL,
            },
          ],
    );
  }
  drawSky(s, cam, deadness(cam.x), t);
  drawDarkRain(s, cam, t);
  const ley = LOOK.hills ? drawGroundRelief(s, cam, t) : drawGround(s, cam, t);
  // The far sites' silhouettes stand where the drawn land actually meets the
  // sky — after the ground pass so the relief cannot swallow them, before
  // the attribute pass so they clash-vote like any background art.
  drawSkylineRing(s, cam);
  drawStormBank(s, cam, t);
  s.attributePass(0, HUD_TOP);
  // On the sixteen-bit screen the ley's outer light lies over the ground; only
  // the heart of it is a colour by itself.
  const faint = sixteenBit() ? mixInk(C, RAMP_G0 + 3) : C;
  for (let i = 0; i < ley.length; i += 2) s.fb[ley[i]] = ley[i + 1] === C ? faint : ley[i + 1];
  // Before whatever stands about, which is hidden by what of it is nearer.
  if (Math.hypot(cam.x - FOREST_POS.x, cam.y - FOREST_POS.y) < BOUGHS_CULL) {
    drawBoughs(s, LOOK.hills ? { ...cam, elev: (cam.elev ?? 0) + terrainHeight(cam.x, cam.y) } : cam, t);
  }
  if (cam.y > 2100) drawRockfalls(s, LOOK.hills ? { ...cam, elev: (cam.elev ?? 0) + terrainHeight(cam.x, cam.y) } : cam, broken ?? NONE_BROKEN);
  // The cliff is the same rock from here as it is to climb, and goes down before
  // whatever is in front of it or behind it: how far off it is, is written down.
  if (!omit?.has("cliff") && Math.hypot(cam.x - CLIFF_POS.x, cam.y - CLIFF_POS.y) < CLIFF_CULL) {
    drawAmong(s, realm("cliff"), LOOK.hills ? { ...cam, elev: (cam.elev ?? 0) + terrainHeight(cam.x, cam.y) } : cam, t);
  }
  const features = featuresNear(cam.x, cam.y, 900).filter(
    (f) => !(f.id && omit?.has(f.id)) && !(f.arch && lowSun()),
  ).map((f) =>
    // The inn has a window where its sign used to hang: up over it goes the sign.
    f.sprite === INN_SIGN && lowSun() ? { ...f, x: f.x - 1, elevate: 41 } : f,
  );
  const keepDistance = Math.hypot(cam.x - KEEP_POS.x, cam.y - KEEP_GATE_Y);
  const villageDistance = Math.hypot(cam.x - VILLAGE_POS.x, cam.y - VILLAGE_POS.y);
  const hermitageDistance = Math.hypot(
    cam.x - HERMITAGE_POS.x,
    cam.y - HERMITAGE_POS.y,
  );
  const distantKeep: Billboard[] =
    !omit?.has("keep") && keepDistance > 800
      ? [{
          x: KEEP_POS.x,
          y: KEEP_GATE_Y + 14,
          sprite: KEEP_MID,
          height: 220,
          landmark: true,
          maxScreenHeight: 30,
          lod: [{ minH: 17, sprite: KEEP_NEAR }],
        }]
      : [];
  // Door leaves are collected separately from the masonry they hang in: a
  // swung door is at an angle to both world axes, so it cannot be a box.
  const leaves: FaceDraw[] = [];
  const surfaced = lowSun();
  // Whatever is built stands on level ground; she may not be.
  const lift = LOOK.hills ? terrainHeight(cam.x, cam.y) : 0;
  const eye = lift === 0 ? cam : { ...cam, elev: (cam.elev ?? 0) + lift };
  const townDistance = Math.hypot(cam.x - TOWN_POS.x, cam.y - TOWN_POS.y);
  const towerDistance = Math.hypot(cam.x - TOWER_POS.x, cam.y - TOWER_POS.y);
  for (const door of surfaced ? [] : DOORWAYS) {
    if (omit?.has("keep") && door.id === "keep-gate") continue;
    if (Math.hypot(cam.x - door.x, cam.y - door.y) > 900) continue;
    for (const leaf of door.leaves) {
      const job = collectLeaf(cam, leaf, doors?.get(door.id) ?? 0);
      if (job) leaves.push(job);
    }
  }
  // Masonry and sprites are interleaved by depth, so a tree in front of the
  // keep occludes it and one behind does not. Standing on the keep's own
  // leads, its masonry is omitted — you cannot see a building from inside it.
  const jobs = [
    ...leaves,
    ...(omit?.has("keep") || keepDistance > 800
      ? []
      : surfaced
        ? collectBuilding(eye, KEEP_BOXES, DOORWAYS.find((d) => d.id === "keep-gate"), doors, fight?.seal)
        : collectFaces(eye, KEEP_BOXES)),
    ...(villageDistance > 850
      ? []
      : surfaced
        ? collectVillage(eye, HOUSES, DOORWAYS, WELL_BOX, doors)
        : collectFaces(eye, VILLAGE_BOXES)),
    ...(hermitageDistance > 700
      ? []
      : surfaced
        ? collectBuilding(eye, HERMITAGE_BOXES)
        : collectFaces(eye, HERMITAGE_BOXES)),
    ...(townDistance > TOWN_CULL ? [] : surfaced ? collectTown(eye, doors, t) : collectFaces(eye, TOWN_BOXES)),
    ...(towerDistance > DARK_CULL
      ? []
      : surfaced
        ? collectDarkTower(eye, doors?.get("black-tower") ?? 0, t)
        : collectFaces(eye, DARK_BOXES)),
    ...(Math.hypot(cam.x - CLEFT_POS.x, cam.y - CLEFT_POS.y) > CRAG_CULL ? [] : surfaced ? collectCrag(eye) : collectFaces(eye, CRAG_BOXES)),
    ...(omit?.has("cliff") || Math.hypot(cam.x - CLIFF_POS.x, cam.y - CLIFF_POS.y) > CLIFF_CULL ? [] : collectIvy(eye, doors?.get("cliff-crack") ?? 0, t)),
    ...(Math.hypot(cam.x - HOVEL_POS.x, cam.y - HOVEL_POS.y) > HUT_CULL ? [] : surfaced ? collectWitchHut(eye, t) : collectFaces(eye, HUT_BOXES)),
    ...RUINS.filter((r) => Math.hypot(cam.x - r.x, cam.y - r.y) < r.cull).flatMap((r) =>
      surfaced ? collectBuilding(eye, r.boxes) : collectFaces(eye, r.boxes),
    ),
    ...collectBillboards(
      cam,
      [...distantKeep, ...features, ...entities],
      t,
      null,
      LOOK.hills ? terrainHeight : null,
    ),
    ...collectRails(eye),
    ...(surfaced ? collectArches(cam, LOOK.hills ? terrainHeight : null) : []),
    ...(desertness(cam.y - 500) > 0 ? collectBones(cam, LOOK.hills ? terrainHeight : null) : []),
    ...(fight ? fightJobs(cam, fight, t, LOOK.hills ? { here: terrainHeight(cam.x, cam.y), at: terrainHeight } : FLAT) : []),
  ];
  jobs.sort((a, b) => b.z - a.z);
  for (const j of jobs) j.paint(s);
}

export function renderFrame(
  s: Screen,
  cam: CameraState,
  entities: readonly Billboard[],
  hud: HudState,
  t: number,
  overlay?: OverlayState,
  /** Current cast, if its brief flash has not expired. */
  lightning?: LightningState,
  view: MoorView = {},
): void {
  drawMoor(s, cam, entities, t, view);
  const terrain = LOOK.hills ? terrainHeight : null;
  if (!overlay?.dialogue && hud.after.length === 0) drawCallers(s, cam, hud.callers, t, terrain);
  if (hud.guide && !overlay?.dialogue) drawGuide(s, cam, hud.guide, t, terrain);
  drawFront(s, cam, hud, t, overlay, lightning, view.fight, terrain);
}

/** What is nearer than anything in the place: her lightning, the mage, the words and the panel. */
export function drawFront(
  s: Screen,
  cam: CameraState,
  hud: HudState,
  t: number,
  overlay: OverlayState | undefined,
  lightning: LightningState | undefined,
  fight: FightView | undefined,
  terrain: ((x: number, y: number) => number) | null = null,
): void {
  if (lightning && t < lightning.until) drawLightning(s, cam, t, lightning, terrain, fight?.pose);
  if (fight) drawFightGlass(s, cam, fight, t);
  drawOverlay(s, hud, t, overlay, fight);
}
