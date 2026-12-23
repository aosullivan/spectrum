// The control panel of the sixteen-bit game: his face, how he is, the scrolls
// he can cast with their keys, and the dial. Chosen by the user from four
// (2026-12-22). See panel.ts for the Spectrum's own.

import { DIAL, drawCarried, drawDial, drawGems, drawText, faint, type PanelState } from "@/lib/rpg/panel";
import { textWidth } from "@/lib/rpg/assets";
import { BC, BG, BR, BW, BY, C, G, K, M, R, W, Y } from "@/lib/rpg/palette";
import { HUD_TOP, SCREEN_W, type Screen } from "@/lib/rpg/screen";
import { DROP, EDGE_DARK, EDGE_LIGHT, EDGE_MID, ROBE0, mixInk } from "@/lib/rpg/sixteen";
import { drawn } from "@/lib/rpg/icons";
import { MOST, SPELLS, spellInks } from "@/lib/rpg/spells";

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
/** It goes from green to gold to red as it empties. */
const lifeInks = (v: number): [number, number] => (v > 0.5 ? [BG, G] : v > 0.25 ? [BY, Y] : [BR, R]);

/** A tube with something in it, and what was there a moment ago still draining. */
function tube(s: Screen, x: number, y: number, w: number, h: number, v: number, trail: number, inks: readonly number[]): void {
  well(s, x, y, w, h);
  const span = w - 4;
  const full = Math.round(share(v) * span);
  const was = Math.round(share(trail) * span);
  const deep = h - 4;
  if (was > full) s.rect(x + 2 + full, y + 2, was - full, deep, BW);
  for (let i = 0; i < deep && full > 0; i++) {
    s.rect(x + 2, y + 2 + i, full, 1, inks[Math.min(inks.length - 1, Math.floor((i / deep) * inks.length))]);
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

/** Her hood, from the front, with nothing in it but two lights. */
function face(s: Screen, x: number, y: number, p: PanelState): void {
  well(s, x, y, 34, 36);
  const hurt = p.trail - p.lifeforce > 0.02;
  const low = beat(p);
  for (let py = 1; py < 34; py++) {
    for (let px = 1; px < 33; px++) {
      const u = (px - 16.5) / 16;
      const v = (py - 17) / 17;
      // Sky behind, going down to the moor.
      let ink = py < 12 ? mixInk(M, K) : py < 20 ? M : py < 25 ? mixInk(M, R) : mixInk(R, K);
      if (hurt) ink = R;
      const hood = Math.hypot(u / 0.72, (v + 0.1) / 0.84);
      const cloak = v > 0.32 && Math.abs(u) < 0.5 + (v - 0.32) * 0.95;
      if (hood < 1 || cloak) {
        const fold = Math.sin(u * 15 + v * 5) * 0.12;
        const light = 0.62 - u * 0.42 - v * 0.26 + fold;
        ink = ROBE0 + Math.max(0, Math.min(4, Math.floor(light * 5)));
        if (hood > 0.93 && !cloak) ink = K;
      }
      const within = Math.hypot((u - 0.03) / 0.43, (v + 0.02) / 0.56);
      if (within < 1) ink = within > 0.86 ? ROBE0 : K;
      s.px(x + px, y + py, ink);
    }
  }
  if ((p.t * 0.31) % 1 > 0.035) {
    for (const side of [-1, 1]) {
      const ex = x + 17 + side * 4;
      const eye = low ? BR : BC;
      s.rect(ex - 1, y + 16, 3, 2, eye);
      s.px(ex, y + 16, BW);
      s.px(ex - side * 2, y + 17, low ? R : C);
    }
  }
  frame(s, x, y, 34, 36, hurt || low ? BR : BY);
}

export function drawBoard(s: Screen, p: PanelState): void {
  s.pane(0, HUD_TOP, SCREEN_W, 40, false);
  face(s, 5, 154, p);
  drawText(s, "LIFE", 43, 156, 1, W);
  tube(s, 42, 162, 62, 9, p.lifeforce, p.trail, roundly(...lifeInks(p.lifeforce)));
  drawText(s, "POWER", 43, 173, 1, W);
  tube(s, 42, 179, 62, 8, p.power, p.power, roundly(BC, C));
  drawGems(s, 85, 156, p.gems);
  drawCarried(s, 72, 173, p.carried);
  for (let i = 0; i < 4; i++) {
    const x = 108 + i * 27;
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
    for (let k = 0; k < MOST; k++) {
      const px = x + 11 + k * 4;
      s.rect(px, 178, 4, 9, K);
      s.rect(px + 1, 179, 2, 7, k < n ? ink : EDGE_DARK);
      if (k < n) s.rect(px + 1, 179, 1, 5, BW);
    }
    lasting(s, x + 1, 187, 23, p, i);
  }
  well(s, DIAL.x - 2, DIAL.y - 2, DIAL.size + 4, DIAL.size + 4);
  drawDial(s, p);
}
