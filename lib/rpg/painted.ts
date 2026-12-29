// Figures that somebody painted: a sheet of cells for each thing they do, eight
// ways round, a column to a frame. Everything else that moves is modelled and
// drawn at the size it is wanted (sculpt.ts); these are only ever made bigger or
// smaller, by taking the nearest pixel, so that they stay as sharp as they were.
//
// What a sheet is packed into, and how, is scripts/build-rpg-wraith.mjs.

import { T } from "@/lib/rpg/palette";
import type { Sprite } from "@/lib/rpg/screen";
import { WRAITH0 } from "@/lib/rpg/sixteen";
import { WRAITH } from "@/lib/rpg/wraith-art.generated";
import type { Act } from "@/lib/rpg/wraithact";

export interface Sheet {
  w: number;
  h: number;
  /** Rows of a cell that are under its foot. */
  below: number;
  /** How tall it stands, in the same pixels: from the foot to the top of its head. */
  tall: number;
  /** How far the three letters for nothing, and the three for a colour, run on. */
  clear: readonly number[];
  solid: readonly number[];
  acts: Readonly<Record<Act["name"], { frames: number; seconds: number; loops: boolean; cells: readonly string[] }>>;
}

/** The ways round there are, from facing whoever is looking and on to its left. */
const WAYS = 8;

const cells = new Map<string, Sprite>();

function unpack(sheet: Sheet, text: string): Sprite {
  const data = new Uint16Array(sheet.w * sheet.h).fill(T);
  let at = 0;
  for (let i = 0; i < text.length; i++) {
    const c = text.charCodeAt(i);
    const code = c - 35 - (c > 92 ? 1 : 0);
    const colour = Math.floor(code / 3);
    const n = (colour === 0 ? sheet.clear : sheet.solid)[code % 3];
    if (colour > 0) data.fill(WRAITH0 + colour - 1, at, at + n);
    at += n;
  }
  return { w: sheet.w, h: sheet.h, data };
}

/**
 * Which row of a sheet shows it, to an eye looking along (vx, vy) at a thing
 * that faces along (hx, hy): the first for face to face, and the third for
 * facing off to the right.
 */
export function wayRound(hx: number, hy: number, vx: number, vy: number): number {
  const toward = -(hx * vx + hy * vy);
  const right = hx * vy - hy * vx;
  return (Math.round(Math.atan2(right, toward) / (Math.PI / 4)) + WAYS) % WAYS;
}

/** One cell of it, and what it was cut from. */
export function cellOf(act: Act, way: number): { cell: Sprite; sheet: Sheet } {
  const sheet = WRAITH;
  const { frames, cells: all } = sheet.acts[act.name];
  const i = way * frames + Math.min(frames - 1, act.frame);
  const key = `${act.name}${i}`;
  let cell = cells.get(key);
  if (!cell) cells.set(key, (cell = unpack(sheet, all[i])));
  return { cell, sheet };
}

const feet = new WeakMap<Sprite, Sprite>();
/**
 * As much of it as is over the ground, seen by an eye looking along (vx, vy),
 * and how high that is when the figure in it is `height`: what throws its shadow.
 */
export function standing(act: Act, height: number, vx: number, vy: number): { sprite: Sprite; height: number } {
  const { cell, sheet } = cellOf(act, wayRound(act.faceX, act.faceY, vx, vy));
  const h = sheet.h - sheet.below;
  let sprite = feet.get(cell);
  if (!sprite) feet.set(cell, (sprite = { w: cell.w, h, data: cell.data.subarray(0, cell.w * h) }));
  return { sprite, height: (height * h) / sheet.tall };
}
