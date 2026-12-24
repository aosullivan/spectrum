// The control panel of the sixteen-bit game: his face, how he is, the scrolls
// he can cast with their keys, and the dial. Chosen by the user from four
// (2026-12-22). See panel.ts for the Spectrum's own.

import { drawDial } from "@/lib/rpg/dial";
import { beating, drawCarried, drawGems, drawPurse, drawText, faint, type PanelState } from "@/lib/rpg/panel";
import { textWidth } from "@/lib/rpg/assets";
import { BC, BR, BW, BY, C, K, M, R, W } from "@/lib/rpg/palette";
import { HUD_TOP, SCREEN_W, type Screen } from "@/lib/rpg/screen";
import { DROP, EDGE_DARK, EDGE_LIGHT, EDGE_MID, mixInk } from "@/lib/rpg/sixteen";
import { EYES, portrait } from "@/lib/rpg/hero";
import { drawn } from "@/lib/rpg/icons";
import { SPELLS, spellInks } from "@/lib/rpg/spells";

/** Something let into the panel: dark, with its lower lip catching light. */
function well(s: Screen, x: number, y: number, w: number, h: number): void {
  s.rect(x + 1, y, w - 2, h, EDGE_DARK);
  s.rect(x, y + 1, w, h - 2, EDGE_DARK);
  s.rect(x + 1, y + 1, w - 2, h - 2, DROP);
  s.rect(x + 1, y + h - 1, w - 2, 1, EDGE_MID);
}

/** A frame one pixel wide with its corners off. */
function frame(s: Screen, x: number, y: number, w: number, h: number, ink: number): void {
  s.rect(x + 1, y, w - 2, 1, ink);
  s.rect(x + 1, y + h - 1, w - 2, 1, ink);
  s.rect(x, y + 1, 1, h - 2, ink);
  s.rect(x + w - 1, y + 1, 1, h - 2, ink);
}

const share = (v: number) => Math.max(0, Math.min(1, v));
/** Light to deep, for a thing that is round. */
const roundly = (hi: number, lo: number) => [mixInk(hi, BW), hi, mixInk(hi, lo), lo];
/** Life is red, however much of it there is; and what there is over a full bar of it, paler. */
const LIFE = roundly(BR, R);
const OVER = roundly(mixInk(BR, BW), BR);

/** A tube with something in it, and what was there a moment ago still draining. */
function tube(s: Screen, x: number, y: number, w: number, h: number, v: number, trail: number, inks: readonly number[]): void {
  well(s, x, y, w, h);
  fill(s, x + 2, y + 2, w - 4, h - 4, v, trail, inks);
}
function fill(s: Screen, x: number, y: number, span: number, deep: number, v: number, trail: number, inks: readonly number[]): void {
  const full = Math.round(share(v) * span);
  const was = Math.round(share(trail) * span);
  if (was > full) s.rect(x + full, y, was - full, deep, BW);
  for (let i = 0; i < deep && full > 0; i++) {
    s.rect(x, y + i, full, 1, inks[Math.min(inks.length - 1, Math.floor((i / deep) * inks.length))]);
  }
}

/** The key that does it, as a key. */
function keycap(s: Screen, x: number, y: number, n: number, lit: boolean): void {
  s.rect(x, y, 7, 9, K);
  s.rect(x, y, 7, 8, lit ? EDGE_LIGHT : EDGE_MID);
  s.rect(x, y + 7, 7, 1, lit ? EDGE_MID : EDGE_DARK);
  const d = String(n);
  drawText(s, d, x + ((7 - textWidth(d, 1)) >> 1), y + 1, 1, DROP);
}

/** What the frame of a slot has to say: just found, at work, or ready. */
function rim(p: PanelState, i: number): number {
  if (p.fresh === i) return Math.floor(p.t * 10) & 1 ? BW : BY;
  if (p.working[i] > 0) return spellInks(i).ink;
  return p.scrolls[i] > 0 ? EDGE_MID : EDGE_DARK;
}

/** How much longer it lasts, along the foot of its slot. */
function lasting(s: Screen, x: number, y: number, w: number, p: PanelState, i: number): void {
  if (p.working[i] <= 0) return;
  s.rect(x, y, w, 2, K);
  s.rect(x, y, Math.max(1, Math.round(w * share(p.working[i]))), 2, BW);
}

const beat = (p: PanelState) => p.lifeforce <= 0.3 && (Math.floor(p.t * 5) & 1) === 0;

/** Him from the front, with nothing to be seen of his face but two lights. */
function face(s: Screen, x: number, y: number, p: PanelState): void {
  well(s, x, y, 34, 36);
  const hurt = p.trail - p.lifeforce > 0.02;
  const low = beat(p);
  for (let py = 1; py < 34; py++) {
    for (let px = 1; px < 33; px++) {
      // Sky behind, going down to the moor.
      let ink = py < 12 ? mixInk(M, K) : py < 20 ? M : py < 25 ? mixInk(M, R) : mixInk(R, K);
      if (hurt) ink = R;
      s.px(x + px, y + py, ink);
    }
  }
  s.blit(portrait(33, 32 / 33), x + 1, y + 1, 1);
  if ((p.t * 0.31) % 1 > 0.035) {
    const { row, apart } = EYES;
    for (const side of [-1, 1]) {
      const ex = x + 17 + side * apart;
      s.rect(ex - 1, y + row, 3, 2, low ? BR : BC);
      s.px(ex, y + row, BW);
      s.px(ex - side * 2, y + row + 1, low ? R : C);
    }
  }
  const level = `LV${p.level}`;
  s.rect(x + 1, y + 23, textWidth(level, 1) + 3, 8, K);
  drawText(s, level, x + 3, y + 24, 1, p.risen && beating(p.t) ? BY : W);
  // How far on he is to the next.
  s.rect(x + 1, y + 31, 32, 4, K);
  s.rect(x + 2, y + 32, 30, 1, EDGE_DARK);
  s.rect(x + 2, y + 32, Math.round(30 * p.along), 1, BY);
  frame(s, x, y, 34, 36, hurt || low ? BR : BY);
}

export function drawBoard(s: Screen, p: PanelState): void {
  drawPurse(s, p);
  s.pane(0, HUD_TOP, SCREEN_W, 40, false);
  face(s, 5, 154, p);
  drawText(s, "LIFE", 43, 156, 1, W);
  tube(s, 42, 162, 58, 9, p.lifeforce, p.trail, LIFE);
  // What is over a full bar lies on top of it, from the same end.
  const over = p.lifeforce - 1;
  if (over > 0.005) {
    fill(s, 44, 164, 54, 5, over, p.trail - 1, OVER);
    s.rect(44 + Math.min(53, Math.round(over * 54)), 164, 1, 5, BW);
    // There is no plus among the letters.
    for (const [ink, by] of [[DROP, 1], [OVER[1], 0]]) {
      s.rect(62 + by, 158 + by, 3, 1, ink);
      s.rect(63 + by, 157 + by, 1, 3, ink);
    }
    drawText(s, String(Math.max(1, Math.round(over * 100))), 67, 156, 1, OVER[1]);
  }
  drawText(s, "POWER", 43, 173, 1, W);
  tube(s, 42, 179, 58, 8, p.power, p.power, roundly(BC, C));
  drawGems(s, 82, 156, p.gems);
  drawCarried(s, 72, 173, p.carried);
  for (let i = 0; i < 4; i++) {
    const x = 102 + i * 26;
    const n = p.scrolls[i];
    well(s, x, 154, 25, 36);
    // One she has yet to learn is only a place in the panel, with a lid on it.
    if (i >= p.known) {
      s.rect(x + 2, 156, 21, 32, EDGE_DARK);
      s.rect(x + 2, 156, 21, 1, EDGE_MID);
      for (const [rx, ry] of [[4, 158], [20, 158], [4, 185], [20, 185]]) s.px(x + rx, ry, EDGE_MID);
      continue;
    }
    // The slot is lit from within by what is in it.
    const { ink, deep } = spellInks(i);
    if (n > 0) {
      const half = mixInk(deep, K);
      const steps = [mixInk(half, K), half, mixInk(half, deep), deep];
      for (let y = 0; y < 34; y++) s.rect(x + 1, 155 + y, 23, 1, steps[y >> 3] ?? deep);
    }
    frame(s, x, 154, 25, 36, rim(p, i));
    const art = drawn(SPELLS[i].id, "bare");
    s.blit(n > 0 ? art : faint(art, EDGE_MID, EDGE_DARK), x + ((25 - art.w) >> 1), 157 + ((19 - art.h) >> 1));
    keycap(s, x + 3, 178, i + 1, n > 0);
    // As many places as he has room for of it, close together if there are four.
    for (let k = 0; k < p.room; k++) {
      const px = x + 11 + k * (p.room > 3 ? 3 : 4);
      s.rect(px, 178, 4, 9, K);
      s.rect(px + 1, 179, 2, 7, k < n ? ink : EDGE_DARK);
      if (k < n) s.rect(px + 1, 179, 1, 5, BW);
    }
    lasting(s, x + 1, 187, 23, p, i);
  }
  drawDial(s, p, { cx: 230, cy: 166, r: 20, round: true });
}
