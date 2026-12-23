// The control panel: a compact Dragontorc-style spell strip matching the
// Wraithlight reference frames, and in the right-hand corner the local dial —
// a heading-up radar of the ground she is actually standing on.
//
// It is drawn after the attribute pass, so the full Spectrum palette remains
// available for crisp runes and status lights.
//
// The dial and the AREA MAP are two instruments, not one drawn twice: the map
// is a chart of fixed places, opened deliberately, and the dial is what is
// near and moving, read at a glance. They share an ink vocabulary — defined
// here, since this is the module the map already imports — so a red cross
// means the same thing on both.

import { glyph } from "@/lib/rpg/assets";
import { lowMoon, lowSun, sixteenBit } from "@/lib/rpg/look";
import { DROP, EDGE_DARK, EDGE_LIGHT, EDGE_MID } from "@/lib/rpg/sixteen";
import { drawn } from "@/lib/rpg/icons";
import { MOST, SPELLS, spellInks } from "@/lib/rpg/spells";
import { B, BB, BC, BG, BM, BR, BW, BY, C, G, K, M, R, T, W, Y } from "@/lib/rpg/palette";
import { HUD_TOP, SCREEN_W, type Screen, type Sprite } from "@/lib/rpg/screen";
import { DOORWAYS, GREENWOOD_X, KEEP_BOXES, KEEP_POS, featuresNear } from "@/lib/rpg/world";
import { HERMITAGE_BOXES } from "@/lib/rpg/hermitage";
import { RUIN_BOXES } from "@/lib/rpg/ruins";
import { VILLAGE_BOXES } from "@/lib/rpg/village";

/**
 * The panel's own colours: the frames round things, not the things. Under the
 * low sun the metalwork turns from blue and cyan to rust and gold with the
 * rest of the world. Marks, runes, the ley thread and the lifeforce keep their
 * inks at every hour, because those are read as a code: a friend is cyan and a
 * find is yellow, and a frame may change colour where a meaning may not.
 */
export function chrome(): { line: number; edge: number; lit: number } {
  if (sixteenBit()) return { line: EDGE_MID, edge: EDGE_DARK, lit: EDGE_LIGHT };
  return lowSun() && !lowMoon()
    ? { line: R, edge: Y, lit: BY }
    : { line: B, edge: C, lit: BC };
}

/** What a mark on either instrument stands for. */
export type MarkKind = "foe" | "friend" | "item" | "way";

export const MARK_INK: Record<MarkKind, number> = {
  foe: BR,
  friend: BC,
  item: BY,
  way: BG,
};

/** How far the dial sees outdoors, in world units — about two screens of moor. */
export const RADAR_RANGE = 290;

/**
 * Indoors it tightens to about a room's width: at this range a grid cell is
 * three pixels, so the keep's nine-cell hall spans the dial and she can see
 * the shape of the room she is in rather than a smudge in the middle of it.
 */
const PLAN_RANGE = 170;

export interface Blip {
  x: number;
  y: number;
  kind: MarkKind;
}

/** The plan of the room she is in, when there is one. Rows run south to north. */
export interface DialPlan {
  readonly rows: readonly string[];
  /** World units per cell. */
  readonly cell: number;
  /** Which column the ley vein runs down, where one does. */
  readonly leyCellX?: number;
}

export interface PanelState {
  /** How many of each scroll she has, in the order of their keys. */
  scrolls: readonly number[];
  /** How many of the spells she knows, from the first. */
  known: number;
  /** The one just picked up, or -1. */
  fresh: number;
  /** How much is left, 0 to 1, of a spell that lasts. */
  working: readonly number[];
  /** Seconds, for whatever blinks. */
  t: number;
  /** What her life was a moment ago, catching up with what it is. */
  trail: number;
  /** 0..1. */
  lifeforce: number;
  /** 0..1. */
  power: number;
  gems: readonly boolean[];
  carried: readonly string[];
  /** Where she stands and which way she looks. The dial is heading-up. */
  cam: { x: number; y: number; yaw: number };
  /** Everything near enough to be worth a mark. */
  blips: readonly Blip[];
  /** Set indoors; the dial draws the room instead of the moor. */
  plan?: DialPlan;
}

export function drawText(
  s: Screen,
  str: string,
  x: number,
  y: number,
  scale: number,
  colour: number,
): void {
  if (sixteenBit() && colour !== DROP) drawText(s, str, x + 1, y + 1, scale, DROP);
  let cx = x;
  for (const ch of str) {
    const g = glyph(ch, colour);
    if (g) {
      s.blit(g, cx, y, scale);
      cx += (g.w + 1) * scale;
    } else {
      cx += 4 * scale;
    }
  }
}

/** Black panel with a thin coloured border and bright corner pins. */
export function drawWindow(
  s: Screen,
  x: number,
  y: number,
  w: number,
  h: number,
  ink = chrome().line,
): void {
  if (sixteenBit()) {
    s.pane(x, y, w, h, false);
    return;
  }
  s.rect(x, y, w, h, K);
  s.rect(x, y, w, 1, ink);
  s.rect(x, y + h - 1, w, 1, ink);
  s.rect(x, y, 1, h, ink);
  s.rect(x + w - 1, y, 1, h, ink);
  s.px(x, y, BW);
  s.px(x + w - 1, y, BW);
  s.px(x, y + h - 1, BW);
  s.px(x + w - 1, y + h - 1, BW);
}

const POINTS = ["N", "NE", "E", "SE", "S", "SW", "W", "NW"];

/** Compass point for a yaw. Yaw 0 faces north; the area map draws it. */
export function headingOf(yaw: number): string {
  const turn = Math.PI * 2;
  const a = ((yaw % turn) + turn) % turn;
  return POINTS[Math.round(a / (Math.PI / 4)) % 8];
}

// ------------------------------------------------------------------- dial

/**
 * Thirty-two pixels square, inset in its own window in the corner. Both
 * origins are EVEN on purpose: every texture below is screen-anchored and
 * tested on sums of px and py, so from an odd corner a two-step scan gives an
 * odd sum at every sample and the dither silently draws nothing at all.
 */
export const DIAL = { x: 218, y: 156, size: 32 };

/**
 * Half the horizontal field of view. The renderer's focal length is 110 and
 * the screen is 256 across, so the window spans a little under a right angle.
 * The dial ticks the same wedge at its rim — enough to tell a blip she can
 * see from one at her back, without ruling an X across a 32-pixel dial.
 */
const HALF_FOV = Math.atan(128 / 110);

/** The four sides of a pixel, hoisted so a blip pass allocates nothing. */
const CROSS = [
  [0, -1],
  [-1, 0],
  [1, 0],
  [0, 1],
] as const;

/**
 * Heading-up: the world turns under a fixed needle, so left on the dial is
 * left through the window with no mental arithmetic while something is
 * charging at you. Screen up is her forward (sin yaw, cos yaw) and screen
 * right is that turned a quarter clockwise, (cos yaw, -sin yaw).
 */
export function drawDial(s: Screen, p: PanelState): void {
  const { x, y, size } = DIAL;
  const half = size / 2;
  const cx = x + (size >> 1);
  const cy = y + (size >> 1);
  const range = p.plan ? PLAN_RANGE : RADAR_RANGE;
  const sin = Math.sin(p.cam.yaw);
  const cos = Math.cos(p.cam.yaw);
  const perUnit = half / range;

  s.rect(x, y, size, size, sixteenBit() ? DROP : K);

  /** World point to dial pixel. */
  const toDial = (wx: number, wy: number) => {
    const rx = wx - p.cam.x;
    const ry = wy - p.cam.y;
    return {
      px: cx + Math.round((rx * cos - ry * sin) * perUnit),
      py: cy - Math.round((rx * sin + ry * cos) * perUnit),
    };
  };
  const inside = (px: number, py: number) =>
    px >= x && px < x + size && py >= y && py < y + size;

  if (p.plan) drawRoom(s, p.plan, p, cx, cy, sin, cos, range);
  else drawGround(s, p, cx, cy, sin, cos, range);

  // In her own magenta: in the frame's ink these were red by day, which on
  // this dial is what an enemy is.
  const line = M;
  // The edge of what she can see, ticked at the rim only. Drawn full length
  // it ruled an X across the dial and read as two more things in the world.
  for (let side = -1; side <= 1; side += 2) {
    const wx = Math.sin(HALF_FOV) * side;
    const wy = -Math.cos(HALF_FOV);
    for (let i = half - 3; i <= half + 5; i++) {
      const px = cx + Math.round(wx * i);
      const py = cy + Math.round(wy * i);
      if (inside(px, py)) s.px(px, py, line);
    }
  }

  // Every mark is bedded on black first: a cyan friend on the ley thread, or
  // a green way on the woodland stipple, is no mark at all.
  for (const b of p.blips) {
    const { px, py } = toDial(b.x, b.y);
    const ink = MARK_INK[b.kind];
    if (b.kind === "foe") {
      // Threats read heavier than everything else without spending a second
      // ink: a two-pixel block on a cleared field.
      for (let dy = -1; dy <= 2; dy++) {
        for (let dx = -1; dx <= 2; dx++) {
          if (inside(px + dx, py + dy)) s.px(px + dx, py + dy, K);
        }
      }
      for (let dy = 0; dy < 2; dy++) {
        for (let dx = 0; dx < 2; dx++) {
          if (inside(px + dx, py + dy)) s.px(px + dx, py + dy, ink);
        }
      }
    } else {
      // One pixel, cleared on its four sides only. A full field is three
      // cells wide indoors, and rubbed out the lit way-out it stands on.
      for (const [dx, dy] of CROSS) {
        if (inside(px + dx, py + dy)) s.px(px + dx, py + dy, K);
      }
      if (inside(px, py)) s.px(px, py, ink);
    }
  }

  // Her, at the centre, in the map's magenta — the one ink that means "you"
  // on both instruments — with a stalk up the dial for the way she faces.
  s.rect(cx - 1, cy - 1, 3, 3, K);
  for (let i = 1; i <= 3; i++) s.px(cx, cy - i, BM);
  s.px(cx, cy, BW);
}

/** Footprints of everything you can walk round, and where their doors are. */
const BUILT = [
  ...[...KEEP_BOXES, ...VILLAGE_BOXES, ...HERMITAGE_BOXES].filter(
    (b) => b.base === 0 && b.w > 20 && b.d > 20 && b.detail !== "opening",
  ),
  ...RUIN_BOXES.filter((b) => b.base === 0),
];

/**
 * The ground about her as it actually is: every tree where it stands and every
 * building in plan, with its door lit. It used to be a green weave fixed to
 * the dial, the same one wherever she was in the wood, so nothing on it moved
 * as she walked and the village was not on it at all.
 */
function drawGround(
  s: Screen,
  p: PanelState,
  cx: number,
  cy: number,
  sin: number,
  cos: number,
  range: number,
): void {
  const { x, y, size } = DIAL;
  const half = size / 2;
  const plot = (wx: number, wy: number, ink: number) => {
    const rx = wx - p.cam.x;
    const ry = wy - p.cam.y;
    const px = cx + Math.round(((rx * cos - ry * sin) * half) / range);
    const py = cy - Math.round(((rx * sin + ry * cos) * half) / range);
    if (px >= x && px < x + size && py >= y && py < y + size) s.px(px, py, ink);
  };
  for (const f of featuresNear(p.cam.x, p.cam.y, range * 1.42)) {
    if (!f.scenery || f.height < 30) continue;
    // The dead wood is dim all over; only living trees catch the light.
    plot(f.x, f.y, f.x > GREENWOOD_X && f.height > 62 ? BG : G);
  }
  const reach = range * 1.42;
  const near = BUILT.filter(
    (b) =>
      Math.abs(b.x - p.cam.x) < reach + b.w / 2 && Math.abs(b.y - p.cam.y) < reach + b.d / 2,
  );
  if (near.length > 0) {
    for (let py = y; py < y + size; py++) {
      for (let px = x; px < x + size; px++) {
        const side = ((px - cx) / half) * range;
        const along = ((cy - py) / half) * range;
        const wx = p.cam.x + side * cos + along * sin;
        const wy = p.cam.y - side * sin + along * cos;
        if (near.some((b) => Math.abs(wx - b.x) < b.w / 2 && Math.abs(wy - b.y) < b.d / 2)) {
          s.px(px, py, W);
        }
      }
    }
    for (const d of DOORWAYS) plot(d.x, d.y - 6, BY);
  }

  // The leyline, the road she travels, running north along world x = 0 as far
  // as the keep. Half
  // its pixels, so it reads as a thread laid over the ground rather than as a
  // cyan bar cutting the dial in two.
  const rx = -p.cam.x;
  for (let ry = -range; ry <= Math.min(range, KEEP_POS.y - p.cam.y); ry += 3) {
    const px = cx + Math.round(((rx * cos - ry * sin) * half) / range);
    const py = cy - Math.round(((rx * sin + ry * cos) * half) / range);
    if (((px + py) & 1) === 0 && px >= x && px < x + size && py >= y && py < y + size) {
      s.px(px, py, C);
    }
  }
}

/**
 * The room she is standing in: floor as a dim field, stone left black, the
 * way out lit, and the ley vein down the floor she can see underfoot. Drawn
 * by asking each pixel which cell it lands in, so it turns with the heading
 * like everything else on the dial.
 */
function drawRoom(
  s: Screen,
  plan: DialPlan,
  p: PanelState,
  cx: number,
  cy: number,
  sin: number,
  cos: number,
  range: number,
): void {
  const { x, y, size } = DIAL;
  const half = size / 2;
  for (let py = y; py < y + size; py++) {
    for (let px = x; px < x + size; px++) {
      const side = ((px - cx) / half) * range;
      const along = ((cy - py) / half) * range;
      const wx = p.cam.x + side * cos + along * sin;
      const wy = p.cam.y - side * sin + along * cos;
      const gx = Math.floor(wx / plan.cell);
      const gy = Math.floor(wy / plan.cell);
      if (gy < 0 || gy >= plan.rows.length || gx < 0) continue;
      const ch = plan.rows[gy].charAt(gx);
      if (ch === "" || ch === "#") {
        // The face of a wall, where it looks onto floor.
        const step = range / half;
        const floor = (ox: number, oy: number) => {
          const c = plan.rows[Math.floor((wy + oy) / plan.cell)]?.charAt(Math.floor((wx + ox) / plan.cell));
          return c !== undefined && c !== "" && c !== "#";
        };
        if (floor(step, 0) || floor(-step, 0) || floor(0, step) || floor(0, -step)) s.px(px, py, W);
        continue;
      }
      // The way out solid, everything else a half-tone. As slabs the floor
      // swallowed the marks standing on it and the ley vein read as a river.
      if (ch === "X") s.px(px, py, BY);
      else if (sixteenBit()) s.px(px, py, gx === plan.leyCellX ? C : EDGE_DARK);
      else if (((px + py) & 1) === 0) {
        s.px(px, py, gx === plan.leyCellX ? C : BB);
      }
    }
  }
}

// --------------------------------------------------------------- trinkets

export function drawGems(s: Screen, x: number, y: number, lit: readonly boolean[]): void {
  for (let i = 0; i < lit.length; i++) {
    const gx = x + i * 6;
    s.px(gx + 2, y, M);
    s.px(gx, y + 2, M);
    s.px(gx + 4, y + 2, M);
    s.px(gx + 2, y + 4, M);
    if (lit[i]) {
      s.rect(gx + 1, y + 1, 3, 3, M);
      s.px(gx + 2, y + 2, BW);
    } else {
      s.px(gx + 1, y + 1, M);
      s.px(gx + 3, y + 1, M);
      s.px(gx + 1, y + 3, M);
      s.px(gx + 3, y + 3, M);
    }
  }
}

/** The lost things: a lantern, a bell, a horn. */
const FOUND: Readonly<Record<string, readonly string[]>> = {
  LANTERN: [".yy.", "yooy", "yowy", "yooy", "yyyy"],
  BELL: ["..y..", ".yoy.", ".yoy.", "yyyyy", "..w.."],
  HORN: ["....w", "o..oy", "yooy.", ".yy.."],
};

/** Tiny inventory marks sit under the gems without changing the HUD grid. */
export function drawCarried(s: Screen, x: number, y: number, carried: readonly string[]): void {
  let cx = x;
  // What there is room for, the latest found first to be shown.
  for (const item of carried.slice(-3)) {
    const mark = FOUND[item];
    if (mark) {
      mark.forEach((row, j) => {
        for (let i = 0; i < row.length; i++) {
          if (row[i] !== ".") s.px(cx + i, y + j, row[i] === "o" ? BY : row[i] === "w" ? BW : Y);
        }
      });
      cx += mark[0].length + 2;
    } else if (item === "TORC") {
      s.rect(cx + 1, y, 4, 1, Y);
      s.px(cx, y + 1, BY);
      s.px(cx + 5, y + 1, BY);
      s.px(cx + 2, y + 3, Y);
      s.px(cx + 3, y + 3, Y);
      cx += 8;
    } else {
      s.rect(cx + 1, y, 3, 1, W);
      s.px(cx, y + 1, W);
      s.px(cx + 4, y + 1, W);
      s.rect(cx + 2, y + 2, 1, 4, W);
      s.px(cx + 3, y + 3, W);
      cx += 7;
    }
  }
}

const faints = new Map<Sprite, Map<number, Sprite>>();
/** A power she has no scroll of: its shape, in one ink. */
export function faint(of: Sprite, ink: number, bed = K): Sprite {
  let inks = faints.get(of);
  if (!inks) faints.set(of, (inks = new Map()));
  // The hour changes the panel's inks, and so these.
  const key = ink * 256 + bed;
  let hit = inks.get(key);
  if (!hit) {
    hit = { w: of.w, h: of.h, data: of.data.map((v) => (v === T ? T : v === K ? bed : ink)) };
    inks.set(key, hit);
  }
  return hit;
}

/**
 * The Spectrum's panel: a slot for each scroll along the top, with the key that
 * casts it, what it does and a light for each one she has, and the lifeforce rail
 * under them. The sixteen-bit game has its own (board.ts).
 */
export function drawPanel(s: Screen, p: PanelState): void {
  const { line, edge, lit } = chrome();
  s.rect(0, HUD_TOP, SCREEN_W, 40, K);
  s.rect(0, HUD_TOP, SCREEN_W, 1, lit);
  s.rect(0, 191, SCREEN_W, 1, lit);
  s.rect(0, HUD_TOP, 1, 40, edge);
  s.rect(SCREEN_W - 1, HUD_TOP, 1, 40, edge);
  s.rect(0, HUD_TOP + 1, SCREEN_W, 1, line);
  s.rect(0, 190, SCREEN_W, 1, line);

  for (const x of [0, SCREEN_W - 2]) {
    s.rect(x, HUD_TOP, 2, 2, BW);
    s.rect(x, 190, 2, 2, BW);
  }

  SPELLS.forEach(({ id }, i) => {
    const { ink } = spellInks(i);
    const x = 3 + i * 53;
    // One she has yet to learn is only a place on the panel.
    if (i >= p.known) {
      drawWindow(s, x, 154, 52, 20, line);
      return;
    }
    const n = p.scrolls[i];
    const fresh = p.fresh === i && (Math.floor(p.t * 10) & 1) === 0;
    drawWindow(s, x, 154, 52, 20, fresh ? BW : p.working[i] > 0 ? ink : n > 0 ? lit : line);
    drawText(s, String(i + 1), x + 4, 159, 2, n > 0 ? BW : line);
    const art = drawn(id, "bare");
    s.blit(n > 0 ? art : faint(art, line), x + 14, 155 + ((18 - art.h) >> 1));
    for (let k = 0; k < MOST; k++) {
      s.rect(x + 33 + k * 6, 161, 5, 7, k < n ? ink : line);
      if (k >= n) s.rect(x + 34 + k * 6, 162, 3, 5, K);
    }
    if (p.working[i] > 0) s.rect(x + 1, 172, Math.max(1, Math.round(50 * p.working[i])), 1, BW);
  });

  drawText(s, "LIFEFORCE", 4, 179, 1, W);
  s.rect(52, 177, 134, 12, K);
  s.rect(52, 177, 134, 1, W);
  s.rect(52, 188, 134, 1, W);
  s.rect(52, 177, 1, 12, W);
  s.rect(185, 177, 1, 12, W);
  s.rect(54, 179, 130, 1, line);
  // What there is to cast with: a bright line along the foot of the rail.
  s.rect(54, 187, 130, 2, K);
  s.rect(54, 187, Math.round(130 * p.power), 2, BC);

  const segments = 13;
  const filled = Math.max(0, Math.min(segments, p.lifeforce * segments));
  for (let i = 0; i < segments; i++) {
    const sx = 54 + i * 10;
    if (i + 1 <= filled) {
      s.rect(sx, 181, 8, 5, G);
      s.rect(sx, 181, 8, 1, BG);
    } else if (i < filled) {
      for (let py = 0; py < 5; py++) {
        for (let px = 0; px < 8; px++) {
          if (((px + py) & 1) === 0) s.px(sx + px, 181 + py, G);
        }
      }
    } else {
      s.rect(sx, 181, 8, 1, line);
    }
  }

  drawGems(s, 191, 177, p.gems);
  drawCarried(s, 191, 183, p.carried);

  drawWindow(s, 216, 154, 36, 36, line);
  drawDial(s, p);
}
