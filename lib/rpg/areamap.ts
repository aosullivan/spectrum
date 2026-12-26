// The AREA MAP, opened with M. Modal — the world stops while she reads it —
// and it shows one of two things depending on where she is standing.
//
// Outdoors it is a chart in five sheets, one to a land, all to one scale, and
// each takes in what lies round its land and where that can be crossed. It
// opens at the sheet she is on, and the arrows turn to the others. Places on
// the moor are all named; those beyond it are a question mark until she has
// been there. A sheet slides along with her: she is always well inside it.
// Down the side is the compass, and what she has been asked to do, numbered as
// it is on the chart.
//
// Indoors it is the plan of the room she is in. The outdoor chart plotted
// with a room coordinate is nonsense — it pinned her to a corner and reported
// her seventy units off the edge of a country she was standing in the middle
// of.
//
// Both carry a compass and mark what is moving nearby, because the map is the
// only place in the game with the room to draw them, and the Seer sends you
// looking for a key in the east alcove.

import { wrapText } from "@/lib/rpg/interact";
import { FOREST_POS, FOREST_R, GLADE_R } from "@/lib/rpg/boughs";
import { CLIFF_POS, TOWER_POS } from "@/lib/rpg/thresholds";
import { TOWN_POS } from "@/lib/rpg/town";
import { CROSSINGS, lieAt, nearBorder, routeTo, storminess, type Step } from "@/lib/rpg/borders";
import { LAND_NAMES, PLACES_BEYOND, TRACKS, fromPool, landAt, type Land } from "@/lib/rpg/lands";
import { odds, overHim } from "@/lib/rpg/levels";
import { RUINS } from "@/lib/rpg/ruins";
import { terrainHeight } from "@/lib/rpg/terrain";
import {
  chrome,
  drawGems,
  drawText,
  drawWindow,
  headingOf,
} from "@/lib/rpg/panel";
import { MARK_INK, type MarkKind } from "@/lib/rpg/dial";
import { textWidth } from "@/lib/rpg/assets";
import { ODDS_INK } from "@/lib/rpg/text";
import { noise } from "@/lib/rpg/dither";
import { sixteenBit } from "@/lib/rpg/look";
import { B, BB, BC, BG, BM, BR, BW, BY, C, G, K, R, RAMP_F0, RAMP_G0, RAMP_K0, RAMP_L0, RAMP_S0, W, Y } from "@/lib/rpg/palette";
import { DROP, MAP, TIMBER0, mixInk, stone } from "@/lib/rpg/sixteen";
import { SCREEN_H, SCREEN_W, hash, type Screen } from "@/lib/rpg/screen";
import {
  CIRCLE_POS,
  GREENWOOD_X,
  GROVE_POS,
  HENGE_POS,
  HERMITAGE_POS,
  KEEP_POS,
  heat,
  DEAD_WOOD_X,
  VILLAGE_POS,
  wetness,
} from "@/lib/rpg/world";

/** The five sheets, and which way each is from the moor's. */
interface Sheet {
  x0: number;
  y0: number;
  col: number;
  row: number;
}
/**
 * As much as gets the whole of the moor on to one, with the river, the fire,
 * the mountains and the gorge round it, and what they are crossed by. The
 * others are to the same scale, and take in some of the moor beside them.
 */
const WIDE = 4410;
const TALL = 4052;
const SHEETS: Readonly<Record<Land, Sheet>> = {
  moor: { x0: -1978, y0: -851, col: 0, row: 0 },
  mire: { x0: -4560, y0: -560, col: -1, row: 0 },
  waste: { x0: 550, y0: -440, col: 1, row: 0 },
  fells: { x0: -2055, y0: 1700, col: 0, row: 1 },
  desert: { x0: -1955, y0: -3170, col: 0, row: -1 },
};
const LANDS = Object.keys(SHEETS) as Land[];

/** The sheet for a place is the one for the land it is in. */
export const sheetAt: (x: number, y: number) => Land = landAt;

/** The next sheet that way, if there is one. */
export function sheetBeside(from: Land, right: number, up: number): Land | null {
  const { col, row } = SHEETS[from];
  return LANDS.find((l) => SHEETS[l].col === col + right && SHEETS[l].row === row + up) ?? null;
}

/** The place whose light a sheet is to be seen by, with her at (x, y). */
export function sheetLight(sheet: Land, x: number, y: number): { x: number; y: number } {
  if (sheet === "moor" && landAt(x, y) === "moor") return { x, y };
  const { x0, y0 } = SHEETS[sheet];
  return sheet === "moor" ? { x: 0, y: 1225 } : { x: x0 + WIDE / 2, y: y0 + TALL / 2 };
}

/** Where the chart is drawn, and the column beside it. */
const VIEW = { x: 13, y: 26, w: 148, h: 136 };
const SIDE = { x: 170, w: 73 };

/**
 * One line under the chart, and the reason VIEW stops short of the legend.
 * The off-chart notice used to be drawn two pixels below the chart, which put
 * it straight through the legend; giving it a row of its own means no reading
 * of the map can ever put two lines of text on top of each other.
 */
const CAPTION_Y = 164;
/** The foot of the side column: writing the game down, and wiping it out. */
const KEEP_Y = 144;

/** The legend strip, and the rule above it. */
const LEGEND_Y = SCREEN_H - 16;

const SCALE = Math.min(VIEW.w / WIDE, VIEW.h / TALL);

/** The chart's own rectangle on screen, centred in VIEW. */
const EDGE = {
  x0: Math.round(VIEW.x + VIEW.w / 2 - (WIDE * SCALE) / 2),
  x1: Math.round(VIEW.x + VIEW.w / 2 + (WIDE * SCALE) / 2),
  y0: Math.round(VIEW.y + VIEW.h / 2 - (TALL * SCALE) / 2),
  y1: Math.round(VIEW.y + VIEW.h / 2 + (TALL * SCALE) / 2),
};

/** World point to chart pixel. North (+y) is up, so the y axis inverts. */
function plot(sheet: Sheet, wx: number, wy: number): { px: number; py: number } {
  return {
    px: Math.round(VIEW.x + VIEW.w / 2 + (wx - sheet.x0 - WIDE / 2) * SCALE),
    py: Math.round(VIEW.y + VIEW.h / 2 - (wy - sheet.y0 - TALL / 2) * SCALE),
  };
}
/** And back: what is at a pixel. */
function unplot(sheet: Sheet, px: number, py: number): { wx: number; wy: number } {
  return {
    wx: sheet.x0 + WIDE / 2 + (px - VIEW.x - VIEW.w / 2) / SCALE,
    wy: sheet.y0 + TALL / 2 - (py - VIEW.y - VIEW.h / 2) / SCALE,
  };
}
const onSheet = (sheet: Sheet, x: number, y: number) =>
  x >= sheet.x0 && x <= sheet.x0 + WIDE && y >= sheet.y0 && y <= sheet.y0 + TALL;

/** How far in from the edge of the paper she is kept. */
const MARGIN = 330;
/** The open sheet as it lies: where it always does, or if she is on it, slid along until she is well in from every side. */
function lying(state: MapState): Sheet {
  const sheet = SHEETS[state.sheet];
  const { x, y } = state.cam;
  if (sheetAt(x, y) !== state.sheet) return sheet;
  const slid = (at: number, from: number, size: number) => Math.min(at - MARGIN, Math.max(at + MARGIN - size, from));
  return { ...sheet, x0: slid(x, sheet.x0, WIDE), y0: slid(y, sheet.y0, TALL) };
}

interface Place {
  pos: { x: number; y: number };
  name: string;
  built: boolean;
  /** Not on it until she has come across it: nobody has told her of this one. */
  found?: true;
}
const ON_THE_MOOR: readonly Place[] = [
  { pos: KEEP_POS, name: "THE KEEP", built: true },
  { pos: VILLAGE_POS, name: "VILLAGE", built: true },
  { pos: HENGE_POS, name: "THE HENGE", built: false },
  { pos: TOWN_POS, name: "THE TOWN", built: true },
  { pos: TOWER_POS, name: "BLACK TOWER", built: true },
  { pos: HERMITAGE_POS, name: "THE HERMITAGE", built: true },
  { pos: GROVE_POS, name: "GROVE", built: false },
  { pos: CIRCLE_POS, name: "STONE CIRCLE", built: false },
  { pos: FOREST_POS, name: "ENCHANTED FOREST", built: false },
  { pos: CLIFF_POS, name: "THE CLIFF", built: false, found: true },
];
/** The rest: a question mark until she has been there. */
const FURTHER: readonly Place[] = PLACES_BEYOND.filter((p) => !ON_THE_MOOR.some((m) => m.pos.x === p.x && m.pos.y === p.y)).map((p) => ({
  pos: p,
  name: p.name,
  built: RUINS.some((r) => r.x === p.x && r.y === p.y),
}));
/** The places on a sheet, as it lies, but for any there is not the room to mark. */
function placesOn(sheet: Sheet): readonly Place[] {
  return [...ON_THE_MOOR, ...FURTHER].filter(({ pos }) => {
    const { px, py } = plot(sheet, pos.x, pos.y);
    return px >= EDGE.x0 + 3 && px <= EDGE.x1 - 3 && py >= EDGE.y0 + 5 && py <= EDGE.y1 - 3;
  });
}

/** What a mark on the map stands for. Places are drawn separately. */
export type { MarkKind };

export interface MapMark {
  x: number;
  y: number;
  kind: MarkKind;
}

/** The plan of the room she is standing in, drawn instead of the land. */
export interface RoomPlan {
  /** Row strings: '#' solid, '.' floor, 'X' the way back out. */
  rows: readonly string[];
  /** World units per cell. */
  cell: number;
  /** Which column the ley vein runs down, so the plan matches the floor. */
  leyCellX?: number;
}

export interface MapState {
  cam: { x: number; y: number; yaw: number };
  /** Where she is, named — the same caption the panel shows. */
  place: string;
  /** Living things and loose treasure near enough to be worth marking. */
  marks: readonly MapMark[];
  /** Set indoors. Absent outdoors, when the chart is drawn instead. */
  plan?: RoomPlan;
  /** The sheet she has turned to. */
  sheet: Land;
  /** The places beyond the moor she has been to, by name. */
  seen: ReadonlySet<string>;
  /** What she has been asked to do; the ready are to be told to whoever asked. */
  todo: readonly { id: string; text: string; x: number; y: number; ready: boolean; level: number }[];
  /** How strong he is; how strong what lives on this sheet is, from the least to the most of it; and which ways through the mountains are shut. */
  level: number;
  range: readonly [number, number];
  shut: ReadonlySet<string>;
  /** What came of the last thing she asked of the map, if it was just now. */
  told: string | null;
  /** The one of them, or the thing besides them, that the compass points to; and whether it can be marked on what is open. */
  goal: { id: string; text: string; x: number; y: number; shown: boolean; level: number } | null;
  /** The three stones, and which are awake. */
  stones: readonly { x: number; y: number }[];
  awake: readonly boolean[];
}

/** A tower glyph for a built place; a ring of stones for the old ones. */
function drawPlaceMark(s: Screen, px: number, py: number, built: boolean): void {
  if (built) {
    s.rect(px - 3, py - 4, 7, 1, BW);
    s.px(px - 3, py - 5, BW);
    s.px(px - 1, py - 5, BW);
    s.px(px + 1, py - 5, BW);
    s.px(px + 3, py - 5, BW);
    s.rect(px - 2, py - 3, 5, 5, W);
    s.rect(px - 1, py - 1, 2, 2, K);
  } else {
    for (const [dx, dy] of [
      [0, -3],
      [3, -1],
      [2, 2],
      [-2, 2],
      [-3, -1],
    ]) {
      s.px(px + dx, py + dy, W);
      s.px(px + dx, py + dy - 1, BW);
    }
  }
}

/**
 * A creature or a loose item. Every mark is bedded on black first, for the
 * same reason the place names are: a cyan blip on the cyan leyline, or a
 * green one in the grove, is no mark at all.
 */
function drawMark(s: Screen, px: number, py: number, kind: MarkKind): void {
  s.rect(px - 2, py - 2, 5, 5, K);
  const ink = MARK_INK[kind];
  if (kind === "foe") {
    // A cross, so a hostile reads differently from everything else even
    // before you have worked out what the colours mean.
    s.rect(px - 1, py, 3, 1, ink);
    s.rect(px, py - 1, 1, 3, ink);
  } else {
    s.rect(px - 1, py - 1, 3, 3, ink);
    s.px(px, py, BW);
  }
}

/** Her arrow: a body, and a stalk showing which way she faces. */
function drawHero(
  s: Screen,
  px: number,
  py: number,
  yaw: number,
  ink: number,
): void {
  s.rect(px - 2, py - 2, 5, 5, K);
  s.rect(px - 1, py - 1, 3, 3, ink);
  s.px(px, py, BW);
  const fx = Math.sin(yaw) * 5;
  const fy = -Math.cos(yaw) * 5;
  for (let i = 2; i <= 5; i++) {
    s.px(px + Math.round((fx * i) / 5), py + Math.round((fy * i) / 5), ink);
  }
}

// ------------------------------------------------------------------ compass

const ROSE = { x: SIDE.x + 36, y: 44, r: 9 };

/**
 * A compass at the head of the column. It is here because the game asks for
 * it — the Seer will tell you there is a key in the east alcove, and until
 * now nothing on screen could tell you which way east was.
 */
function drawCompass(s: Screen, yaw: number, to: number | null): void {
  const { line } = chrome();
  for (let a = 0; a < 32; a++) {
    const t = (a / 32) * Math.PI * 2;
    s.px(
      ROSE.x + Math.round(Math.sin(t) * ROSE.r),
      ROSE.y - Math.round(Math.cos(t) * ROSE.r),
      a % 8 === 0 ? W : line,
    );
  }
  drawText(s, "N", ROSE.x - 2, ROSE.y - ROSE.r - 7, 1, BY);
  drawText(s, "S", ROSE.x - 2, ROSE.y + ROSE.r + 3, 1, W);
  drawText(s, "E", ROSE.x + ROSE.r + 3, ROSE.y - 2, 1, W);
  drawText(s, "W", ROSE.x - ROSE.r - 8, ROSE.y - 2, 1, W);

  // The needle, in her own colour, so the map has one thing that means "you".
  const fx = Math.sin(yaw);
  const fy = -Math.cos(yaw);
  for (let i = 0; i <= ROSE.r - 2; i++) {
    s.px(ROSE.x + Math.round(fx * i), ROSE.y + Math.round(fy * i), BM);
    if (i > 2) s.px(ROSE.x - Math.round(fx * i), ROSE.y - Math.round(fy * i), line);
  }
  s.px(ROSE.x, ROSE.y, BW);
  // And on the rim, in the gold of the mark on the strip, the way to go.
  if (to !== null) drawGoal(s, ROSE.x + Math.round(Math.sin(to) * ROSE.r), ROSE.y - Math.round(Math.cos(to) * ROSE.r));
}

/** What there is to go by on the way there, the thing itself last. */
const stepsTo = (state: MapState): Step[] => (state.plan ? [state.goal!] : routeTo(state.cam, state.goal!));

/** The way from her to what she is about, or null if she is there, or it cannot be told from in here. */
function wayTo(state: MapState): number | null {
  if (!state.goal?.shown) return null;
  const [next] = stepsTo(state);
  const dx = next.x - state.cam.x;
  const dy = next.y - state.cam.y;
  return Math.hypot(dx, dy) > 30 ? Math.atan2(dx, dy) : null;
}

// -------------------------------------------------------------------- chart

/**
 * The land, in the three bands the terrain actually has: dead wood west, open
 * moor down the middle carrying the leyline, living greenwood east. Charting
 * only the western trees was what made the map look half empty — one solid
 * block of texture on the left and bare paper everywhere else.
 *
 * Every pattern below is screen-anchored and tested on (px + py), so the scan
 * has to start on an even pixel: from an odd corner the sum is odd everywhere
 * and each dither silently draws nothing at all.
 */
function drawLand(s: Screen, sheet: Sheet): void {
  if (sixteenBit()) {
    drawPaintedLand(s, sheet);
    return;
  }
  const step = 2;
  for (let py = EDGE.y0 + (EDGE.y0 & 1); py < EDGE.y1; py += step) {
    for (let px = EDGE.x0 + (EDGE.x0 & 1); px < EDGE.x1; px += step) {
      const { wx, wy } = unplot(sheet, px, py);
      if (drawBrink(s, px, py, wx, wy)) continue;
      const land = landAt(wx, wy);
      if (land !== "moor") {
        // Water, snow and embers, each no thicker than the woods are.
        if (land === "mire") {
          if (wetness(wx, wy) > 1) s.px(px, py, (px + py) % 4 === 0 ? BB : B);
          else if ((px * 3 + py) % 6 === 0) s.px(px, py, G);
        } else if (land === "fells") {
          if ((px + py) % 4 === 0) s.px(px, py, W);
          else if (noise(hash, wx, wy, 130) > 0.62 && (px * 3 + py) % 6 === 0) s.px(px, py, G);
        } else if (land === "desert") {
          const pool = fromPool(wx, wy);
          if (pool < 3.4) s.px(px, py, pool < 1.5 ? BB : (px + py) % 4 === 0 ? BG : G);
          else if ((px * 3 + py) % (terrainHeight(wx, wy) > 14 ? 6 : 12) === 0) s.px(px, py, Y);
        } else if (heat(wx, wy) > 0.8) s.px(px, py, (px + py) % 4 === 0 ? BR : R);
        else if ((px * 3 + py) % 10 === 0) s.px(px, py, R);
        continue;
      }

      // The sacred grove reads as canopy dense enough to be a place, not
      // just more trees: it is the only solid green on the chart.
      if (Math.hypot(wx - GROVE_POS.x, wy - GROVE_POS.y) < 190) {
        if ((px + py) % 4 === 0) s.px(px, py, BG);
        else if ((px + py) % 2 === 0) s.px(px, py, G);
        continue;
      }

      const forest = forested(wx, wy);
      if (forest > 0) {
        if (forest < 2 && (px + py) % 4 === 0) s.px(px, py, (px & 4) === 0 ? BM : BG);
        else if ((px + py) % 2 === 0) s.px(px, py, forest < 2 ? G : C);
        continue;
      }

      // A treeline is not a ruled boundary; fray both of them.
      const fray = Math.sin(wy * 0.011) * 46 + Math.sin(wy * 0.031) * 22;
      const east = Math.sin(wy * 0.009) * 40 + Math.sin(wy * 0.027) * 26;

      if (wx < DEAD_WOOD_X + fray) {
        // Two glades hold the western places open. Without them the wood
        // closes over the stones and the hut and they read as marks
        // floating on texture rather than clearings you can walk into.
        if (Math.hypot(wx - CIRCLE_POS.x, wy - CIRCLE_POS.y) < 150) continue;
        if (Math.hypot(wx - HERMITAGE_POS.x, wy - HERMITAGE_POS.y) < 170) {
          continue;
        }
        // Dying, so: dim, sparse, and thinning as it meets the moor.
        const deep = (DEAD_WOOD_X + fray - wx) / 170;
        if ((px * 3 + py) % 6 === 0 && (deep > 1 || (px + py) % 4 === 0)) {
          s.px(px, py, G);
        }
      } else if (wx > GREENWOOD_X + east) {
        // Living, so: the same scatter at full strength, lit with bright
        // growth. A regular lattice here fills in as a solid green slab and
        // swallows the grove, which has to stay the densest thing charted.
        if (Math.hypot(wx - HENGE_POS.x, wy - HENGE_POS.y) < 150) continue;
        if ((px * 3 + py) % 6 === 0) s.px(px, py, G);
        else if ((px * 5 + py) % 14 === 0) s.px(px, py, BG);
      }
    }
  }
}

/** The enchanted forest: 1 among the trees of it, 2 in the glade, and nought outside. */
function forested(wx: number, wy: number): number {
  const d = Math.hypot(wx - FOREST_POS.x, wy - FOREST_POS.y);
  return d > FOREST_R + 20 ? 0 : d > GLADE_R * 0.72 ? 1 : 2;
}

/**
 * Whatever cannot be crossed there, or false if it is only land. A mountain has
 * the sun on the one side of it, as they do on any old map.
 */
function drawBrink(s: Screen, px: number, py: number, wx: number, wy: number): boolean {
  if (storminess(wx, wy) > 0) {
    const gust = Math.sin(px * 0.5 + Math.sin(py * 0.9) * 2.2) + storminess(wx, wy);
    if (sixteenBit()) s.px(px, py, RAMP_G0 + (gust > 0.7 ? 5 : gust > -0.2 ? 4 : 3));
    else if (gust > 0.4 && (px + py) % 4 === 0) s.px(px, py, Y);
    return true;
  }
  if (!nearBorder(wx, wy)) return false;
  const { free, what, nx, ny, add } = lieAt(wx, wy);
  if (free > 0) return false;
  const rich = sixteenBit();
  if (what === "sea") {
    const out = -free;
    const [dark, light] = MAP.water;
    if (rich) s.px(px, py, out < 26 ? mixInk(light, BW) : out < 70 || (px + py * 3) % 11 === 0 ? light : out < 150 ? mixInk(dark, light) : dark);
    else if (out < 26 || (px * 3 + py) % 12 === 0) s.px(px, py, BB);
    else if ((px + py) % 4 === 0) s.px(px, py, B);
  } else if (what === "river") s.px(px, py, rich ? mixInk(MAP.water[1], BW) : BB);
  else if (what === "fire") s.px(px, py, (px + py) % 3 === 0 ? Y : BR);
  else if (what === "gorge") s.px(px, py, rich ? (free < -20 ? DROP : TIMBER0 + 2) : free < -20 ? K : Y);
  else if (free > -150) {
    const sun = nx * -0.66 + ny * 0.75;
    const snow = add > 118 && sun > -0.5;
    if (rich) s.px(px, py, snow ? (sun > 0.1 ? BW : stone(0.8, px, py)) : stone(0.34 + sun * 0.24, px, py));
    else if (snow || (sun > 0 && (px + py) % 2 === 0)) s.px(px, py, snow ? BW : W);
  }
  return true;
}

/** Where they can be. Two strokes, the way it goes over. */
function drawCrossings(s: Screen, sheet: Sheet, shut: ReadonlySet<string>): void {
  for (const c of CROSSINGS) {
    const { px, py } = plot(sheet, (c.near.x + c.far.x) / 2, (c.near.y + c.far.y) / 2);
    if (px < EDGE.x0 + 4 || px > EDGE.x1 - 4 || py < EDGE.y0 + 4 || py > EDGE.y1 - 4) continue;
    const along = Math.abs(c.far.x - c.near.x) > Math.abs(c.far.y - c.near.y);
    const half = c.what === "pass" ? 6 : 3;
    const [w, h] = along ? [half * 2 + 1, 3] : [3, half * 2 + 1];
    s.rect(px - (w >> 1), py - (h >> 1), w, h, K);
    if (along) for (const dy of [-2, 2]) s.rect(px - half, py + dy, w, 1, BW);
    else for (const dx of [-2, 2]) s.rect(px + dx, py - half, 1, h, BW);
    s.rect(along ? px - half : px, along ? py : py - half, along ? w : 1, along ? 1 : h, Y);
    if (!shut.has(c.id)) continue;
    // There are rocks in it.
    for (let i = -3; i <= 3; i++) for (const [x, y] of [[px + i, py + i], [px + i, py - i]]) s.rect(x - 1, y - 1, 3, 3, K);
    for (let i = -3; i <= 3; i++) for (const [x, y] of [[px + i, py + i], [px + i, py - i]]) s.px(x, y, BR);
  }
}

/** The land as painted country, for the sixteen-bit look: one colour a pixel. */
function drawPaintedLand(s: Screen, sheet: Sheet): void {
  const shade = (ramp: number, level: number, px: number, py: number) => {
    const i = Math.max(0, Math.min(5, Math.floor(level)));
    s.px(px, py, level - i > 0.5 ? mixInk(ramp + i, ramp + i + 1) : ramp + i);
  };
  for (let py = EDGE.y0; py <= EDGE.y1; py++) {
    for (let px = EDGE.x0; px <= EDGE.x1; px++) {
      const corner = Math.min(px - EDGE.x0, EDGE.x1 - px) + Math.min(py - EDGE.y0, EDGE.y1 - py);
      if (corner < 3) continue;
      const { wx, wy } = unplot(sheet, px, py);
      if (drawBrink(s, px, py, wx, wy)) continue;
      const relief = noise(hash, wx, wy, 210) * 2 + noise(hash, wx, wy, 70);
      const fray = Math.sin(wy * 0.011) * 46 + Math.sin(wy * 0.031) * 22;
      const east = Math.sin(wy * 0.009) * 40 + Math.sin(wy * 0.027) * 26;
      const grove = Math.hypot(wx - GROVE_POS.x, wy - GROVE_POS.y);
      const west = wx < DEAD_WOOD_X + fray;
      const green = wx > GREENWOOD_X + east;
      const glade =
        Math.hypot(wx - CIRCLE_POS.x, wy - CIRCLE_POS.y) < 150 ||
        Math.hypot(wx - HERMITAGE_POS.x, wy - HERMITAGE_POS.y) < 170 ||
        Math.hypot(wx - HENGE_POS.x, wy - HENGE_POS.y) < 150;
      // Trees, a crown each, lit on the one side.
      const tx = px + ((py >> 2) & 1) * 2;
      const crown = (tx & 3) === 1 && (py & 3) === 1 ? 1.3 : (tx & 3) === 3 || (py & 3) === 3 ? -1 : 0;
      const land = landAt(wx, wy);
      const wood = noise(hash, wx, wy, 130);
      if (land === "mire" && wetness(wx, wy) > 1) s.px(px, py, RAMP_S0 + (wetness(wx, wy) > 1.5 ? 3 : 4));
      else if (land === "mire") shade(RAMP_G0, 1.6 + crown * 0.5 + relief * 0.5, px, py);
      else if (land === "fells") {
        if (wood > 0.62) shade(RAMP_G0, 2.2 + crown * 0.8 + relief * 0.4, px, py);
        else shade(RAMP_G0, 3 + relief * 0.8, px, py);
      } else if (land === "waste") {
        const hot = heat(wx, wy);
        if (hot > 0.8) s.px(px, py, hot > 1.7 ? Y : hot > 1.2 ? BR : R);
        else shade(RAMP_G0, 0.9 + relief * 0.8, px, py);
      } else if (land === "desert") {
        const pool = fromPool(wx, wy);
        if (pool < 1.6) s.px(px, py, RAMP_S0 + 4);
        else if (pool < 3.6) shade(RAMP_F0, 2.6 + crown, px, py);
        // The dunes, by the side of them the sun is on.
        else shade(RAMP_G0, 3.5 + relief * 0.5 + (terrainHeight(wx, wy) - terrainHeight(wx - 26, wy + 26)) * 0.09, px, py);
      } else if (forested(wx, wy) > 0) {
        // Every colour there is, by the crown, and a hole in the middle of it.
        const own = hash(px >> 2, py >> 2) % 10;
        if (forested(wx, wy) > 1) shade(RAMP_L0, 1 + relief * 0.4, px, py);
        else if (crown > 0 && own < 4) s.px(px, py, own < 2 ? BM : BY);
        else shade(RAMP_F0, 2 + crown + relief * 0.4, px, py);
      } else if (grove < 190) shade(RAMP_F0, 2.4 + crown + relief * 0.4, px, py);
      else if (green && !glade) shade(RAMP_F0, 1.1 + crown * 0.8 + relief * 0.45, px, py);
      else if (west && !glade) shade(RAMP_G0, 1 + crown * 0.7 + relief * 0.4, px, py);
      else shade(RAMP_G0, 1.9 + relief * 0.8, px, py);
    }
  }
}

/** Something written on the chart, on a bed of its own so that it can be read. */
function label(s: Screen, text: string, x: number, y: number, ink: number): void {
  s.rect(x - 2, y - 1, textWidth(text, 1) + 4, 7, sixteenBit() ? DROP : K);
  drawText(s, text, x, y, 1, ink);
}

/** An arrow at each edge that has another sheet over it, and whose that is. */
function drawNeighbours(s: Screen, from: Land, sheet: Sheet, taken: Box[]): void {
  const head = (x: number, y: number, dx: number, dy: number) => {
    for (let i = 0; i < 4; i++) {
      for (let j = -i; j <= i; j++) s.px(x - dx * i + dy * j, y - dy * i + dx * j, BY);
    }
  };
  // Short, or it would go over where she begins.
  const name = (land: Land) => (land === "desert" ? "THE DESERT" : LAND_NAMES[land]);
  // Low on the moor's sides, where there is nothing else written.
  const low = EDGE.y1 - 16;
  for (const side of [-1, 1] as const) {
    const land = sheetBeside(from, side, 0);
    if (!land) continue;
    const w = textWidth(name(land), 1);
    const x = side < 0 ? EDGE.x0 + 9 : EDGE.x1 - 8 - w;
    const at = roomFor([low, low - 12, low - 24, low - 36, low - 48, low - 60].map((y) => ({ x: x - 7, y, w: w + 14, h: 6 })), taken);
    head(side < 0 ? EDGE.x0 + 2 : EDGE.x1 - 2, at.y + 2, side, 0);
    label(s, name(land), x, at.y, BY);
  }
  for (const side of [1, -1] as const) {
    const land = sheetBeside(from, 0, side);
    // Slid far enough along, it is some other land that is over the edge.
    if (!land || sheetAt(sheet.x0 + WIDE / 2, SHEETS[land].y0 + TALL / 2) !== land) continue;
    const w = textWidth(name(land), 1);
    const y = side > 0 ? EDGE.y0 + 3 : EDGE.y1 - 7;
    const at = roomFor([EDGE.x0 + 8, EDGE.x1 - w - 16, (EDGE.x0 + EDGE.x1 - w) >> 1].map((x) => ({ x, y, w: w + 11, h: 6 })), taken);
    head(at.x + 4, side > 0 ? EDGE.y0 + 3 : EDGE.y1 - 3, 0, -side);
    label(s, name(land), at.x + 11, y, BY);
  }
}

/** A piece of the chart with something on it. */
interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}
/** The first of these with nothing on it, or the one with least; and that is then taken. */
function roomFor(where: readonly Box[], taken: Box[], worse: (box: Box) => number = () => 0): Box {
  const over = (a: Box, b: Box) =>
    Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x)) * Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y));
  let best = where[0];
  let least = Infinity;
  for (const box of where) {
    const n = taken.reduce((sum, t) => sum + over(box, t), worse(box));
    if (n < least) [best, least] = [box, n];
  }
  taken.push(best);
  return best;
}
const around = (px: number, py: number, r: number): Box => ({ x: px - r, y: py - r, w: r * 2 + 1, h: r * 2 + 1 });

/** The number of a thing to be done, on the chart and against it in the list. */
function drawNumber(s: Screen, x: number, y: number, n: number, ready: boolean): void {
  s.rect(x - 1, y - 1, 7, 9, ready ? BG : BY);
  s.rect(x, y, 5, 7, K);
  drawText(s, String(n), x + 1, y + 1, 1, ready ? BG : BY);
}

/**
 * What else there is to be done on the sheet she has turned to, and which of it
 * there is room to say in the margin. Only that is numbered: a number on the
 * chart with nothing to say what it is of would be one more thing to puzzle at.
 * What she is about now has the gold mark, and is not counted.
 */
function jobsOn(state: MapState): { y: number; listed: Listed[]; bare: Job[]; left: number } {
  const others = state.todo.filter((job) => job.id !== state.goal?.id);
  const sheet = lying(state);
  const here = others.filter((job) => state.plan || onSheet(sheet, job.x, job.y));
  const y = TODO_Y + (state.goal ? goalLines(state).length * 7 + 13 : 0) + 10;
  const listed: Listed[] = [];
  const bare: Job[] = [];
  let at = y;
  for (const job of here) {
    const lines = [...wrapText(job.text, SIDE.w - 9, 1)];
    // How strong what is there is, if that is a good deal more than he is: after the last word, where there is room.
    let warns = overHim(job.level, state.level) ? `LEVEL ${job.level}` : "";
    if (warns && !fitsAfter(lines[lines.length - 1], warns)) {
      if (at + lines.length * 7 + 20 > KEEP_Y) warns = `L${job.level}`;
      else lines.push("");
    }
    // The last line is kept back, to say how many more there are.
    if (at + lines.length * 7 > KEEP_Y - 8) bare.push(job);
    else {
      listed.push({ job, lines, warns });
      at += lines.length * 7 + 3;
    }
  }
  return { y, listed, bare, left: others.length - listed.length };
}
type Job = MapState["todo"][number];
interface Listed { job: Job; lines: readonly string[]; warns: string }
const fitsAfter = (line: string, more: string) => textWidth(line, 1) + 6 + textWidth(more, 1) <= SIDE.w - 9;

/** The points of the compass, said in full. */
export const WORDS: Readonly<Record<string, string>> = {
  N: "NORTH", NE: "NORTH EAST", E: "EAST", SE: "SOUTH EAST", S: "SOUTH", SW: "SOUTH WEST", W: "WEST", NW: "NORTH WEST",
};
/** What she is about, and in words which way that is. */
function goalLines(state: MapState): readonly { text: string; ink: number }[] {
  const { goal } = state;
  if (!goal) return [];
  const lines = wrapText(goal.text, SIDE.w - 9, 1).map((text) => ({ text, ink: BW }));
  if (overHim(goal.level, state.level)) lines.push({ text: `LEVEL ${goal.level}`, ink: ODDS_INK[odds(goal.level, state.level)] });
  if (!goal.shown) return lines;
  const to = wayTo(state);
  const [{ over }] = stepsTo(state);
  return [
    ...lines,
    { text: to === null ? "CLOSE BY" : `GO ${WORDS[headingOf(to)]}`, ink: BG },
    ...(over ? wrapText(`BY ${over.name}`, SIDE.w - 9, 1).map((text) => ({ text, ink: BG })) : []),
  ];
}
const TODO_Y = 70;

function drawChart(s: Screen, state: MapState): void {
  const sheet = lying(state);
  drawLand(s, sheet);
  const { line } = chrome();

  // Corner ticks marking where the sheet stops. A full box would fight the
  // window frame; the corners say "edge of the chart" quietly.
  for (const [ex, ey, sx, sy] of [
    [EDGE.x0, EDGE.y0, 1, 1],
    [EDGE.x1, EDGE.y0, -1, 1],
    [EDGE.x0, EDGE.y1, 1, -1],
    [EDGE.x1, EDGE.y1, -1, -1],
  ] as const) {
    for (let i = 0; i < 7; i++) {
      s.px(ex + sx * i, ey, line);
      s.px(ex, ey + sy * i, line);
    }
  }

  // The trodden ways, and over them the leyline: bright, running north to the
  // keep.
  const dot = (wx: number, wy: number, ink: number) => {
    if (!onSheet(sheet, wx, wy)) return;
    const { px, py } = plot(sheet, wx, wy);
    s.px(px, py, ink);
  };
  for (const way of TRACKS) {
    for (let i = 1; i < way.length; i++) {
      const [ax, ay] = way[i - 1];
      const len = Math.hypot(way[i][0] - ax, way[i][1] - ay);
      for (let d = 0; d < len; d += 26) {
        dot(ax + ((way[i][0] - ax) * d) / len, ay + ((way[i][1] - ay) * d) / len, sixteenBit() ? K : Y);
      }
    }
  }
  if (onSheet(sheet, 0, sheet.y0) && sheet.y0 < KEEP_POS.y) {
    for (let wy = Math.max(sheet.y0, SHEETS.moor.y0 - MARGIN); wy <= KEEP_POS.y; wy += 4) {
      dot(0, wy, BC);
      if (wy % 40 < 4) dot(14, wy, C);
    }
  }

  drawCrossings(s, sheet, state.shut);

  // Places, and their names. Mark and name both sit on cleared paper — white
  // line-work laid straight over the woodland dither is unreadable at this
  // size — and every clearing is cut before anything is written into any of
  // them, because interleaved one place's mark erases the middle of its
  // neighbour's name.
  const found = placesOn(sheet).filter((p) => !p.found || state.seen.has(p.name)).map((p) => {
    const known = ON_THE_MOOR.includes(p) || state.seen.has(p.name);
    // What is only over the river from the land this is of is marked, and not named.
    return { ...p, ...plot(sheet, p.pos.x, p.pos.y), known, named: known && landAt(p.pos.x, p.pos.y) === state.sheet };
  });
  // What must not be written over: the places, her, and where she is going.
  const taken: Box[] = found.map((p) => around(p.px, p.py, 4));
  for (const c of CROSSINGS) {
    const { px, py } = plot(sheet, (c.near.x + c.far.x) / 2, (c.near.y + c.far.y) / 2);
    taken.push(around(px, py, 4));
  }
  const { cam, goal } = state;
  const her = pin(sheet, cam.x, cam.y);
  const here = sheetAt(cam.x, cam.y) === state.sheet;
  taken.push(around(her.px, her.py, 6));
  const legs = goal?.shown ? legsOn(sheet, here ? her : null, cam, stepsTo(state)) : [];
  const to = !goal?.shown ? null : here ? legs[legs.length - 1][1] : pin(sheet, goal.x, goal.y);
  if (to) {
    // Both of them off the same side: one below the other.
    if (!here && to.off && Math.hypot(to.px - her.px, to.py - her.py) < 14) {
      if (Math.abs(Math.sin(her.yaw)) > 0.7) to.py = her.py + (her.py > VIEW.y + VIEW.h / 2 ? -14 : 14);
      else to.px = her.px + (her.px > VIEW.x + VIEW.w / 2 ? -14 : 14);
    }
    taken.push(around(to.px, to.py, 5));
  }
  for (const mark of state.marks) {
    if (!onSheet(sheet, mark.x, mark.y)) continue;
    const { px, py } = plot(sheet, mark.x, mark.y);
    taken.push(around(px, py, 2));
  }
  // Beside its mark, or over it, or under: wherever there is room. The long
  // ones go down first, there being fewer places for them.
  const laid = [...found].sort((a, b) => b.name.length - a.name.length).map((p) => {
    const w = textWidth(p.name, 1);
    const { px, py } = p;
    if (!p.named) return { ...p, lx: 0, ly: 0, w };
    const at = roomFor(
      [[px + 7, py - 3], [px - 6 - w, py - 3], [px + 6, py + 3], [px - 5 - w, py + 3], [px + 6, py - 9], [px - 5 - w, py - 9], [px - (w >> 1), py + 6], [px - (w >> 1), py - 13], [px - 4, py + 7], [px + 5 - w, py + 7], [px - 4, py - 13], [px + 5 - w, py - 13], [px - 4, py + 13], [px + 5 - w, py + 13]]
        .map(([x, y]) => ({ x: x - 1, y: y - 1, w: w + 2, h: 8 }))
        .filter((b) => b.x > EDGE.x0 && b.x + b.w < EDGE.x1 && b.y > EDGE.y0 && b.y + b.h < EDGE.y1),
      taken,
      // Up against the mark of some other place it would be read as that one's.
      (b) => found.filter((o) => o.pos !== p.pos && o.px > b.x - 9 && o.px < b.x + b.w + 9 && o.py > b.y - 5 && o.py < b.y + b.h + 5).length * 40,
    );
    return { ...p, lx: at.x + 1, ly: at.y + 1, w };
  });
  drawNeighbours(s, state.sheet, sheet, taken);
  if (!sixteenBit()) for (const p of laid) {
    s.rect(p.px - 5, p.py - 7, 11, 12, K);
    if (p.named) s.rect(p.lx - 2, p.ly - 1, p.w + 4, 7, K);
  }
  for (const p of laid) {
    if (p.known) drawPlaceMark(s, p.px, p.py, p.built);
    else drawText(s, "?", p.px - 1, p.py - 3, 1, BW);
    if (p.named) drawText(s, p.name, p.lx, p.ly, 1, BW);
  }

  state.stones.forEach((p, i) => {
    if (!onSheet(sheet, p.x, p.y)) return;
    const { px, py } = plot(sheet, p.x, p.y);
    s.rect(px - 4, py - 9, 7, 7, K);
    drawGems(s, px - 3, py - 8, [state.awake[i]]);
  });
  const { listed, bare } = jobsOn(state);
  for (const job of bare) {
    const { px, py } = plot(sheet, job.x, job.y);
    s.rect(px - 2, py - 2, 5, 5, K);
    s.rect(px - 1, py - 1, 3, 3, job.ready ? BG : BY);
  }
  listed.forEach(({ job }, i) => {
    const { px, py } = plot(sheet, job.x, job.y);
    drawNumber(s, Math.max(EDGE.x0 + 1, Math.min(EDGE.x1 - 6, px - 2)), py - 3, i + 1, job.ready);
  });

  for (const mark of state.marks) {
    if (!onSheet(sheet, mark.x, mark.y)) continue;
    const { px, py } = plot(sheet, mark.x, mark.y);
    drawMark(s, px, py, mark.kind);
  }

  // The way there from here, in gold, by whatever has to be crossed, to the
  // goal or to the edge it is over.
  if (to) {
    let left = here ? 10 : 0;
    for (const [a, b] of legs) {
      const far = Math.hypot(b.px - a.px, b.py - a.py);
      for (; left < far; left += 5) {
        const x = Math.round(a.px + ((b.px - a.px) * left) / far);
        const y = Math.round(a.py + ((b.py - a.py) * left) / far);
        if (Math.hypot(x - to.px, y - to.py) < 6) continue;
        s.rect(x - 1, y - 1, 4, 4, K);
        s.rect(x, y, 2, 2, BY);
        taken.push({ x: x - 1, y: y - 1, w: 4, h: 4 });
      }
      left -= far;
    }
    if (to.off) drawArrow(s, to.px, to.py, to.yaw, BY);
    else drawGoal(s, to.px, to.py);
  }

  // And her: which way she faces, or if this is not her sheet, which way she is.
  // Magenta, which nothing else on the chart is, and always the same.
  drawArrow(s, her.px, her.py, here ? cam.yaw : her.yaw, BM);
  const w = textWidth("YOU", 1);
  const { px, py } = her;
  const name = roomFor(
    [[px + 9, py - 3], [px - 8 - w, py - 3], [px - (w >> 1), py - 14], [px - (w >> 1), py + 9], [px + 7, py - 11], [px + 7, py + 6], [px - 6 - w, py - 11], [px - 6 - w, py + 6]]
      .map(([x, y]) => ({ x: x - 1, y: y - 1, w: w + 2, h: 8 }))
      .filter((b) => b.x >= EDGE.x0 && b.x + b.w <= EDGE.x1 && b.y >= EDGE.y0 && b.y + b.h <= EDGE.y1),
    taken,
  );
  for (const [ox, oy] of [[-1, 0], [1, 0], [0, -1], [0, 1], [1, 1], [-1, 1], [1, -1], [-1, -1]]) {
    drawText(s, "YOU", name.x + 1 + ox, name.y + 1 + oy, 1, sixteenBit() ? DROP : K);
  }
  drawText(s, "YOU", name.x + 1, name.y + 1, 1, BM);
  const [from, most] = state.range;
  const land = LAND_NAMES[state.sheet];
  const about = from === most ? `LEVEL ${from}` : `LEVELS ${from}-${most}`;
  drawText(s, land, VIEW.x, CAPTION_Y, 1, sixteenBit() ? W : G);
  drawText(s, about, VIEW.x + textWidth(land, 1) + 8, CAPTION_Y, 1, ODDS_INK[odds(from, state.level)]);
  // As much of it as there is room for before which way he is facing.
  const room = SCREEN_W - 13 - textWidth(`FACING ${headingOf(cam.yaw)}`, 1) - 6 - (VIEW.x + textWidth(land, 1) + textWidth(about, 1) + 16);
  drawText(s, ["ARROWS SHOW MORE", "ARROWS TURN"].find((t) => textWidth(t, 1) <= room) ?? "", VIEW.x + textWidth(land, 1) + textWidth(about, 1) + 16, CAPTION_Y, 1, sixteenBit() ? W : G);
}

/** Where on the chart a thing is; or, if it is over the edge, where on that edge. */
interface Pin {
  px: number;
  py: number;
  off: boolean;
  /** And if so which way from there, as she would face it. */
  yaw: number;
}
function pin(sheet: Sheet, x: number, y: number, from?: Pin): Pin {
  const at = plot(sheet, x, y);
  const [x0, x1, y0, y1] = [EDGE.x0 + 4, EDGE.x1 - 4, EDGE.y0 + 4, EDGE.y1 - 4];
  let { px, py } = at;
  if (from && !onSheet(sheet, x, y)) {
    // On the straight line there, so that the dots do lead to it.
    const [dx, dy] = [at.px - from.px, at.py - from.py];
    const kx = dx ? ((dx > 0 ? x1 : x0) - from.px) / dx : Infinity;
    const ky = dy ? ((dy > 0 ? y1 : y0) - from.py) / dy : Infinity;
    const k = Math.max(0, Math.min(kx, ky, 1));
    [px, py] = [from.px + dx * k, from.py + dy * k];
  }
  px = Math.round(Math.max(x0, Math.min(x1, px)));
  py = Math.round(Math.max(y0, Math.min(y1, py)));
  return { px, py, off: !onSheet(sheet, x, y), yaw: Math.atan2(at.px - px, py - at.py) };
}

/** As much of the way there as is on this sheet, a leg at a time: from her, if she is on it. */
function legsOn(sheet: Sheet, her: Pin | null, from: { x: number; y: number }, by: readonly Step[]): [Pin, Pin][] {
  const legs: [Pin, Pin][] = [];
  if (her) {
    let at = her;
    for (const step of by) {
      const next = pin(sheet, step.x, step.y, at);
      legs.push([at, next]);
      at = next;
      if (next.off) break;
    }
    return legs;
  }
  let was = from;
  for (const step of by) {
    const [a, b] = [onSheet(sheet, was.x, was.y), onSheet(sheet, step.x, step.y)];
    if (a) {
      const start = pin(sheet, was.x, was.y);
      legs.push([start, pin(sheet, step.x, step.y, start)]);
    } else if (b) {
      const end = pin(sheet, step.x, step.y);
      legs.push([pin(sheet, was.x, was.y, end), end]);
    }
    was = step;
  }
  return legs;
}

/** An arrowhead with a notch in the tail, as she is on the dial, but turned any way. */
function drawArrow(s: Screen, px: number, py: number, yaw: number, ink: number): void {
  const [fx, fy] = [Math.sin(yaw), -Math.cos(yaw)];
  const inside = (x: number, y: number) => {
    const along = x * fx + y * fy;
    const side = Math.abs(y * fx - x * fy);
    return along > -4.6 && along < 5.4 && side < (5.4 - along) * 0.46 && side > (-1.6 - along) * 1.1;
  };
  for (let y = -7; y <= 7; y++) {
    for (let x = -7; x <= 7; x++) {
      if (inside(x, y)) s.px(px + x, py + y, x * -fy + y * fx < -0.5 ? BW : ink);
      else if (inside(x - 1, y) || inside(x + 1, y) || inside(x, y - 1) || inside(x, y + 1)) s.px(px + x, py + y, K);
    }
  }
}

/** A gold lozenge, as it is on the compass and the dial. */
function drawGoal(s: Screen, px: number, py: number): void {
  for (let dy = -3; dy <= 3; dy++) {
    for (let dx = -3; dx <= 3; dx++) {
      const d = Math.abs(dx) + Math.abs(dy);
      if (d <= 3) s.px(px + dx, py + dy, d === 3 ? K : dx + dy < 0 ? BW : BY);
    }
  }
}

/** What there is to be done, under the compass: what she is about first. */
function drawTodo(s: Screen, state: MapState): void {
  const { x } = SIDE;
  let y = TODO_Y;
  if (state.goal) {
    // The gold mark on the compass, and what it is there for.
    drawGoal(s, x + 3, y + 3);
    for (const { text, ink } of goalLines(state)) {
      drawText(s, text, x + 9, y, 1, ink);
      y += 7;
    }
    y += 1;
    drawText(s, "J   LIST", x + 9, y, 1, BY);
    y += 12;
  }
  drawText(s, "WAKE STONES", x, y, 1, state.awake.every(Boolean) ? BG : W);
  drawGems(s, x + textWidth("WAKE STONES", 1) + 5, y, state.awake);
  y += 10;
  const { y: from, listed, left } = jobsOn(state);
  y = from;
  for (const [i, { job, lines, warns }] of listed.entries()) {
    drawNumber(s, x, y - 1, i + 1, job.ready);
    for (const [n, text] of lines.entries()) drawText(s, text, x + 9, y + n * 7, 1, job.ready ? BG : W);
    if (warns) {
      const last = lines[lines.length - 1];
      drawText(s, warns, x + 9 + (last ? textWidth(last, 1) + 6 : 0), y + (lines.length - 1) * 7, 1, ODDS_INK[odds(job.level, state.level)]);
    }
    y += lines.length * 7 + 3;
  }
  if (left > 0) drawText(s, `AND ${left} MORE`, x, y, 1, W);
}

/** Keeping her place, and beginning again; or what came of asking. */
function drawKeep(s: Screen, told: string | null): void {
  const { x, w } = SIDE;
  if (told) {
    wrapText(told, w, 1).forEach((line, n) => drawText(s, line, x, KEEP_Y + n * 8, 1, BG));
    return;
  }
  for (const [n, [key, does]] of [["E", "SAVE HERE"], ["R", "START AGAIN"]].entries()) {
    drawText(s, key, x, KEEP_Y + n * 10, 1, BY);
    drawText(s, does, x + 10, KEEP_Y + n * 10, 1, W);
  }
}

// --------------------------------------------------------------------- plan

/**
 * The room she is standing in, north up like the chart, so the compass means
 * the same thing on both. Grid row 0 is the low-y (southern) edge of the
 * plan, so it is drawn at the BOTTOM.
 */
function drawPlan(s: Screen, state: MapState, plan: RoomPlan): void {
  const cols = Math.max(...plan.rows.map((r) => r.length));
  const rows = plan.rows.length;
  const fits = Math.min(VIEW.w / cols, VIEW.h / rows);
  if (fits < 4) return drawFine(s, state, plan, cols, rows, fits);
  const size = fits | 0;
  const x0 = VIEW.x + ((VIEW.w - cols * size) >> 1);
  const y0 = VIEW.y + ((VIEW.h - rows * size) >> 1);

  /** Top-left of grid cell (cx, cy), with row 0 at the bottom. */
  const cellAt = (cx: number, cy: number) => ({
    px: x0 + cx * size,
    py: y0 + (rows - 1 - cy) * size,
  });
  /** Room world units to screen, sharing the plan's north-up orientation. */
  const place = (wx: number, wy: number) => ({
    px: Math.round(x0 + (wx / plan.cell) * size),
    py: Math.round(y0 + rows * size - (wy / plan.cell) * size),
  });

  for (let cy = 0; cy < rows; cy++) {
    for (let cx = 0; cx < cols; cx++) {
      const ch = plan.rows[cy].charAt(cx) || "#";
      const { px, py } = cellAt(cx, cy);
      if (ch === "#") {
        // Stone, as a quarter-tone lattice. A half-tone reads as the subject
        // of the drawing; the room is the subject and the stone is its border.
        if (sixteenBit()) {
          s.rect(px, py, size, size, RAMP_K0 + 2);
          s.rect(px, py, size, 1, RAMP_K0 + 3);
          s.rect(px, py + size - 1, size, 1, RAMP_K0 + 1);
          continue;
        }
        // A square lattice, not a diagonal one — anything on a diagonal at
        // this size resolves into stripes.
        for (let y = py; y < py + size; y += 2) {
          for (let x = px; x < px + size; x += 2) s.px(x, y, W);
        }
      } else {
        // Floor: a dim joint at each corner, so the room reads as flagged
        // ground rather than as a hole in the drawing.
        if (ch === "~") s.rect(px, py, size, size, sixteenBit() ? MAP.lava[0] : R);
        else if (sixteenBit()) s.rect(px, py, size, size, RAMP_G0 + 1);
        s.px(px, py, B);
        s.px(px + size - 1, py, B);
        s.px(px, py + size - 1, B);
        s.px(px + size - 1, py + size - 1, B);
        if (ch === "X") {
          s.rect(px + 2, py + 2, size - 4, size - 4, BY);
          s.rect(px + 3, py + 3, size - 6, size - 6, Y);
        }
      }
    }
  }

  // The ley vein down the floor, the one thing she can see underfoot and on
  // the plan at the same time. It runs the open floor only — it is a light in
  // the flags, not a wire through the walls.
  const leyCellX = plan.leyCellX;
  if (leyCellX !== undefined) {
    const vein = x0 + Math.round((leyCellX + 0.5) * size);
    for (let cy = 0; cy < rows; cy++) {
      if (plan.rows[cy].charAt(leyCellX) === "#") continue;
      const { py } = cellAt(leyCellX, cy);
      for (let y = py; y < py + size; y += 2) s.px(vein, y, BC);
    }
  }

  for (const mark of state.marks) {
    const { px, py } = place(mark.x, mark.y);
    drawMark(s, px, py, mark.kind);
  }

  if (state.goal?.shown) {
    const to = place(state.goal.x, state.goal.y);
    drawGoal(s, to.px, to.py);
  }
  const { px, py } = place(state.cam.x, state.cam.y);
  drawHero(s, px, py, state.cam.yaw, BM);
}

/** The same, of somewhere with more to it than there is room for a drawing of. */
function drawFine(s: Screen, state: MapState, plan: RoomPlan, cols: number, rows: number, size: number): void {
  const [w, h] = [Math.floor(cols * size), Math.floor(rows * size)];
  const x0 = VIEW.x + ((VIEW.w - w) >> 1);
  const y0 = VIEW.y + ((VIEW.h - h) >> 1);
  const rich = sixteenBit();
  const place = (wx: number, wy: number) => ({
    px: Math.round(x0 + (wx / plan.cell) * size),
    py: Math.round(y0 + h - (wy / plan.cell) * size),
  });
  const what = (x: number, y: number) => plan.rows[Math.floor((h - 1 - y) / size)]?.charAt(Math.floor(x / size)) || "#";
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const ch = what(x, y);
      if (ch === "?") s.px(x0 + x, y0 + y, rich ? RAMP_K0 : K);
      else if (ch === "#") {
        const edge = what(x, y - 1) !== "#" || what(x, y + 1) !== "#" || what(x - 1, y) !== "#" || what(x + 1, y) !== "#";
        s.px(x0 + x, y0 + y, rich ? (edge ? MAP.wall[1] : RAMP_K0 + 2) : edge ? W : K);
      } else s.px(x0 + x, y0 + y, ch === "X" ? BY : rich ? MAP.open[1] : BB);
    }
  }
  for (const mark of state.marks) {
    const { px, py } = place(mark.x, mark.y);
    if (what(px - x0, py - y0) !== "?") drawMark(s, px, py, mark.kind);
  }
  if (state.goal?.shown) {
    const to = place(state.goal.x, state.goal.y);
    drawGoal(s, to.px, to.py);
  }
  const { px, py } = place(state.cam.x, state.cam.y);
  drawHero(s, px, py, state.cam.yaw, BM);
}

// -------------------------------------------------------------------- frame

/** One swatch and its word in the legend strip. */
function legendItem(
  s: Screen,
  x: number,
  label: string,
  draw: (sx: number) => void,
): void {
  draw(x);
  drawText(s, label, x + 6, LEGEND_Y, 1, W);
}

export function drawAreaMap(s: Screen, state: MapState): void {
  s.clear();

  const { line } = chrome();
  drawWindow(s, 4, 4, SCREEN_W - 8, SCREEN_H - 8, line);
  drawText(s, "AREA MAP", 12, 10, 2, BY);
  drawText(s, state.place, SCREEN_W - 12 - textWidth(state.place, 1), 12, 1, BG);
  s.rect(12, 22, SCREEN_W - 24, 1, line);

  if (state.plan) drawPlan(s, state, state.plan);
  else drawChart(s, state);

  drawCompass(s, state.cam.yaw, wayTo(state));
  drawTodo(s, state);
  drawKeep(s, state.told);
  const facing = `FACING ${headingOf(state.cam.yaw)}`;
  drawText(
    s,
    facing,
    SCREEN_W - 13 - textWidth(facing, 1),
    CAPTION_Y,
    1,
    BY,
  );

  s.rect(12, LEGEND_Y - 4, SCREEN_W - 24, 1, line);
  legendItem(s, 14, "YOU", (x) => s.rect(x, LEGEND_Y + 1, 3, 3, BM));
  if (state.plan) {
    legendItem(s, 48, "WAY OUT", (x) => s.rect(x, LEGEND_Y + 1, 3, 3, BY));
    legendItem(s, 100, "STONE", (x) => {
      s.px(x, LEGEND_Y + 1, W);
      s.px(x + 2, LEGEND_Y + 1, W);
      s.px(x + 1, LEGEND_Y + 2, W);
      s.px(x, LEGEND_Y + 3, W);
      s.px(x + 2, LEGEND_Y + 3, W);
    });
  } else {
    legendItem(s, 48, "LEYLINE", (x) => {
      s.px(x, LEGEND_Y + 2, BC);
      s.px(x + 1, LEGEND_Y + 2, BC);
    });
    legendItem(s, 100, "WOODS", (x) => {
      s.px(x, LEGEND_Y + 2, G);
      s.px(x + 2, LEGEND_Y + 1, BG);
    });
  }
  legendItem(s, 150, "FOE", (x) => {
    s.rect(x, LEGEND_Y + 2, 3, 1, BR);
    s.rect(x + 1, LEGEND_Y + 1, 1, 3, BR);
  });
  drawText(s, "M CLOSES", 190, LEGEND_Y, 1, BY);
}
