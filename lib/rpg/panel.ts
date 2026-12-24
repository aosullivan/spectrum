// The control panel: a compact Dragontorc-style spell strip matching the
// Wraithlight reference frames, and in the right-hand corner the local map
// (dial.ts).
//
// It is drawn after the attribute pass, so the full Spectrum palette remains
// available for crisp runes and status lights.

import { lowMoon, lowSun, sixteenBit } from "@/lib/rpg/look";
import { EDGE_DARK, EDGE_LIGHT, EDGE_MID } from "@/lib/rpg/sixteen";
import { drawn } from "@/lib/rpg/icons";
import { SPELLS, spellInks } from "@/lib/rpg/spells";
import { B, BC, BR, BW, BY, C, K, M, R, T, W, Y } from "@/lib/rpg/palette";
import { HUD_TOP, SCREEN_W, type Screen, type Sprite } from "@/lib/rpg/screen";
import { drawDial, type DialState } from "@/lib/rpg/dial";
import { textWidth } from "@/lib/rpg/assets";
import { drawText } from "@/lib/rpg/text";

export { drawText };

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

export interface PanelState extends DialState {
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
  /** 1 is full. Hearts can take it past that. */
  lifeforce: number;
  /** His own, from 1 to 50, how far he is on to the next, 0 to 1, and whether it has just gone up. */
  level: number;
  along: number;
  risen: boolean;
  /** 0..1. */
  power: number;
  gems: readonly boolean[];
  carried: readonly string[];
  /** How many of each scroll there is room for. */
  room: number;
  /** What he has to spend, and whether he has just come by some of it. */
  gold: number;
  richer: boolean;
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

/** On and off, for what wants looking at. */
export const beating = (t: number): boolean => (Math.floor(t * 6) & 1) === 0;

const POINTS = ["N", "NE", "E", "SE", "S", "SW", "W", "NW"];

/** Compass point for a yaw. Yaw 0 faces north; the area map draws it. */
export function headingOf(yaw: number): string {
  const turn = Math.PI * 2;
  const a = ((yaw % turn) + turn) % turn;
  return POINTS[Math.round(a / (Math.PI / 4)) % 8];
}

// --------------------------------------------------------------- trinkets

const COIN = [".yyy.", "yYwYo", "yYYYo", "yYYYo", ".ooo."];
/** A coin, small enough to go beside a number. */
export function drawCoin(s: Screen, x: number, y: number): void {
  COIN.forEach((row, j) => {
    for (let i = 0; i < row.length; i++) if (row[i] !== ".") s.px(x + i, y + j, row[i] === "w" ? BW : row[i] === "Y" ? BY : row[i] === "y" ? Y : R);
  });
}

/** What he has to spend, on a tab standing up off the panel at the left. */
export function drawPurse(s: Screen, p: PanelState): void {
  const text = String(p.gold);
  const w = textWidth(text, 1) + 15;
  drawWindow(s, 2, HUD_TOP - 11, w, 12);
  drawCoin(s, 6, HUD_TOP - 8);
  drawText(s, text, 13, HUD_TOP - 8, 1, p.richer && beating(p.t) ? BW : BY);
}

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
  const key = ink * 512 + bed;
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
  drawPurse(s, p);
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
    for (let k = 0; k < p.room; k++) {
      const [px, wide] = p.room > 3 ? [x + 32 + k * 5, 4] : [x + 33 + k * 6, 5];
      s.rect(px, 161, wide, 7, k < n ? ink : line);
      if (k >= n) s.rect(px + 1, 162, wide - 2, 5, K);
    }
    if (p.working[i] > 0) s.rect(x + 1, 172, Math.max(1, Math.round(50 * p.working[i])), 1, BW);
  });

  drawText(s, `LIFE LV${p.level}`, 4, 178, 1, p.risen && beating(p.t) ? BY : W);
  s.rect(4, 186, 44, 1, line);
  s.rect(4, 186, Math.round(44 * p.along), 1, BY);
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
  const over = Math.round((p.lifeforce - 1) * segments);
  for (let i = 0; i < segments; i++) {
    const sx = 54 + i * 10;
    if (i + 1 <= filled) {
      // What is over a full rail of it puts a light along the top of the first of them.
      s.rect(sx, 181, 8, 5, BR);
      if (i < over) s.rect(sx, 181, 8, 2, BW);
    } else if (i < filled) {
      for (let py = 0; py < 5; py++) {
        for (let px = 0; px < 8; px++) {
          if (((px + py) & 1) === 0) s.px(sx + px, 181 + py, BR);
        }
      }
    } else {
      s.rect(sx, 181, 8, 1, line);
    }
  }

  drawGems(s, 191, 177, p.gems);
  drawCarried(s, 191, 183, p.carried);

  drawWindow(s, 216, 154, 36, 36, line);
  drawDial(s, p, { cx: 233, cy: 171, r: 15, round: false });
}
