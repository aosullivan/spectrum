// The compass: a strip along the top of the view with the way she is facing in
// the middle of it, the thing to do next marked on it in gold, and underneath,
// in words, what that is and how far.

import { textWidth } from "@/lib/rpg/assets";
import { sixteenBit } from "@/lib/rpg/look";
import { odds, overHim } from "@/lib/rpg/levels";
import { BR, BW, BY, K, W, Y } from "@/lib/rpg/palette";
import { chrome, drawCoin, drawText } from "@/lib/rpg/panel";
import { FOCAL, eyeHeight, eyeOf, forward, type CameraState } from "@/lib/rpg/projection";
import { HORIZON, HUD_TOP, SCREEN_W, type Screen } from "@/lib/rpg/screen";
import { DROP, EDGE_LIGHT, EDGE_MID } from "@/lib/rpg/sixteen";
import { ODDS_INK } from "@/lib/rpg/text";

export interface Guide {
  text: string;
  x: number;
  y: number;
  high: number;
  close: boolean;
  /** What to make for first, when there is no going straight there, and how far it is by that way. */
  via?: { x: number; y: number };
  far?: number;
  /** How strong what is there is, and he is, if it is more than he is. */
  level?: number;
  his?: number;
}

/** Everything the strip needs: where she is, where to go, and what is after her. */
export interface CompassState {
  cam: { x: number; y: number; yaw: number };
  guide: Guide | null;
  foes: readonly { x: number; y: number }[];
}

const STRIP = { x: 58, y: 3, w: 140, h: 13 } as const;
const MIDDLE = 128;
/** Pixels to a radian: seventy-odd degrees either side of straight ahead. */
const SPREAD = 50;
const HALF = STRIP.w / 2 - 6;
/** Where whatever is written under it goes, and where a window under it does. */
const LINE_Y = 19;
export const BELOW_COMPASS = 18;
/** World units to a pace. */
export const PACE = 5;

const POINTS = ["N", "NE", "E", "SE", "S", "SW", "W", "NW"];
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

/** A gold lozenge, dark round the edge so that it stands on anything. */
function lozenge(s: Screen, x: number, y: number, r: number): void {
  for (let dy = -r - 1; dy <= r + 1; dy++) {
    for (let dx = -r - 1; dx <= r + 1; dx++) {
      const d = Math.abs(dx) + Math.abs(dy);
      if (d <= r + 1) s.px(x + dx, y + dy, d > r ? K : d === r || dx + dy > 0 ? (d < r ? BY : Y) : BW);
    }
  }
}

/** The same, off the end of the strip: turn this way. */
function pointer(s: Screen, x: number, y: number, side: number): void {
  for (let i = 0; i < 6; i++) {
    const half = 5 - i;
    s.rect(x + side * i, y - half - 1, 1, half * 2 + 3, K);
    if (half > 0) s.rect(x + side * i, y - half, 1, half * 2 + 1, i === 0 ? BW : BY);
  }
  s.rect(x - side, y - 5, 1, 11, K);
}

export function drawCompass(s: Screen, c: CompassState, quiet: boolean): void {
  const { x, y, w, h } = STRIP;
  const rich = sixteenBit();
  if (rich) s.pane(x, y, w, h);
  else {
    s.rect(x, y, w, h, K);
    s.rect(x, y, w, 1, chrome().line);
    s.rect(x, y + h - 1, w, 1, chrome().line);
  }
  const mid = y + (h >> 1);
  const at = (bearing: number) => wrap(bearing - c.cam.yaw) * SPREAD;
  for (let i = 0; i < 24; i++) {
    const a = (i * Math.PI) / 12;
    const off = at(a);
    if (Math.abs(off) > HALF) continue;
    const px = Math.round(MIDDLE + off);
    if (i % 3 !== 0) {
      s.rect(px, mid - 1, 1, 3, rich ? EDGE_MID : W);
      continue;
    }
    const name = POINTS[i / 3];
    const ink = i % 6 === 0 ? BW : rich ? EDGE_LIGHT : W;
    const wide = textWidth(name, 1);
    drawText(s, name, px - (wide >> 1), mid - 2, 1, ink);
    // The four quarters are the ones to steer by.
    if (i % 6 === 0) s.rect(px, y + h - 3, 1, 1, ink);
  }
  // Straight ahead.
  for (let i = 0; i < 3; i++) s.rect(MIDDLE - 2 + i, y + h - 1 + i, 5 - i * 2, 1, rich ? EDGE_LIGHT : BW);

  for (const f of c.foes) {
    const off = at(Math.atan2(f.x - c.cam.x, f.y - c.cam.y));
    if (Math.abs(off) > HALF) continue;
    const px = Math.round(MIDDLE + off);
    s.rect(px - 2, y + 1, 5, 4, K);
    s.rect(px - 1, y + 1, 3, 2, BR);
    s.rect(px, y + 3, 1, 1, BR);
  }

  if (!c.guide) return;
  const { x: toX, y: toY } = c.guide.via ?? c.guide;
  const dx = toX - c.cam.x;
  const dy = toY - c.cam.y;
  const away = c.guide.far ?? Math.hypot(dx, dy);
  const off = at(Math.atan2(dx, dy));
  if (Math.hypot(dx, dy) > 30) {
    if (Math.abs(off) <= HALF) lozenge(s, Math.round(MIDDLE + off), mid, 4);
    else pointer(s, off > 0 ? x + w - 1 : x, mid, Math.sign(off));
  }
  if (quiet) return;
  const paces = `${Math.max(1, Math.round(away / PACE))}`;
  const there = away <= 60;
  // Only of what is more than a match for him is there any need to be told.
  const { level = 1, his = level } = c.guide;
  const warned = overHim(level, his) ? `LEVEL ${level}` : "";
  const long = textWidth(c.guide.text, 1) + (warned ? 8 + textWidth(warned, 1) : 0) + (there ? 0 : 8 + textWidth(paces, 1));
  const left = MIDDLE - (long >> 1);
  // Set on its own shadow, all round: the sky behind it may be any colour.
  const write = (text: string, tx: number, ink: number) => {
    const dark = rich ? DROP : K;
    for (const [ox, oy] of [[-1, 0], [1, 0], [0, -1], [0, 1], [1, 1], [-1, 1]]) drawText(s, text, tx + ox, LINE_Y + oy, 1, dark);
    drawText(s, text, tx, LINE_Y, 1, ink);
  };
  write(c.guide.text, left, BW);
  if (warned) write(warned, left + textWidth(c.guide.text, 1) + 8, ODDS_INK[odds(level, his)]);
  if (!there) write(paces, left + long - textWidth(paces, 1), BY);
}

/** Over the thing itself, once it is near enough to be looked for: this one. */
export function drawGuide(
  s: Screen,
  cam: CameraState,
  guide: Guide,
  t: number,
  ground: ((x: number, y: number) => number) | null,
): void {
  const { fx, fy } = forward(cam.yaw);
  const { ex, ey } = eyeOf(cam);
  const dx = guide.x - ex;
  const dy = guide.y - ey;
  const z = dx * fx + dy * fy;
  const away = Math.hypot(guide.x - cam.x, guide.y - cam.y);
  // A place to be cleared is where they are, and that will be plain enough.
  if (z < 24 || z > 520 || (!guide.close && away < 130)) return;
  const x = Math.round(128 + ((dx * fy - dy * fx) * FOCAL) / z);
  if (x < 6 || x > SCREEN_W - 7) return;
  const rise = ground ? ground(cam.x, cam.y) - ground(guide.x, guide.y) : 0;
  const top = HORIZON + ((eyeHeight(cam) + rise - guide.high) * FOCAL) / z;
  const y = Math.round(Math.max(34, Math.min(HUD_TOP - 20, top - 6)) + Math.sin(t * 3.4) * 1.5);
  const r = z < 220 ? 5 : 4;
  for (let i = -1; i <= r + 1; i++) {
    const half = r - i;
    s.rect(x - half - 1, y - r + i, half * 2 + 3, 1, K);
  }
  for (let i = 0; i <= r; i++) {
    const half = r - i;
    s.rect(x - half, y - r + i, half * 2 + 1, 1, i === 0 ? BW : i < r * 0.6 ? BY : Y);
  }
}

/** Somebody with something new to ask, or with money ready for what has been done. */
export interface Caller {
  x: number;
  y: number;
  high: number;
  pays: boolean;
}
/** How far off that can be told. */
const CALLS = 420;

/** Over the heads of any of those: a small gold mark, or a coin. */
export function drawCallers(s: Screen, cam: CameraState, all: readonly Caller[], t: number, ground: ((x: number, y: number) => number) | null): void {
  const { fx, fy } = forward(cam.yaw);
  const { ex, ey } = eyeOf(cam);
  for (const c of all) {
    const dx = c.x - ex;
    const dy = c.y - ey;
    const z = dx * fx + dy * fy;
    if (z < 24 || z > CALLS) continue;
    const x = Math.round(128 + ((dx * fy - dy * fx) * FOCAL) / z);
    if (x < 4 || x > SCREEN_W - 5) continue;
    const rise = ground ? ground(cam.x, cam.y) - ground(c.x, c.y) : 0;
    const y = Math.round(HORIZON + ((eyeHeight(cam) + rise - c.high) * FOCAL) / z + Math.sin(t * 2.6 + c.x) * 0.8);
    if (y < 30 || y > HUD_TOP - 14) continue;
    if (c.pays) {
      s.rect(x - 3, y - 7, 7, 7, K);
      drawCoin(s, x - 2, y - 6);
      continue;
    }
    s.rect(x - 2, y - 9, 4, 10, K);
    s.rect(x - 1, y - 8, 2, 5, BY);
    s.rect(x - 1, y - 8, 1, 1, BW);
    s.rect(x - 1, y - 2, 2, 2, BY);
  }
}
