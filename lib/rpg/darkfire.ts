// The sky over the desert, coming down: fire with the light taken out of it.
//
// What falls near enough to hurt is in combat.ts and drawn by fx.ts. This is
// all the rest of it, a long way off, over the edge of the land. It is drawn
// before the land is, and so goes down behind it.

import { fury } from "@/lib/rpg/desert";
import { desertness } from "@/lib/rpg/lands";
import { BM, B, K, M } from "@/lib/rpg/palette";
import { FOCAL, type CameraState } from "@/lib/rpg/projection";
import { HORIZON, SCREEN_W, hash, type Screen } from "@/lib/rpg/screen";

const STREAMS = 22;
/** How much of its time each spends falling, and how much then lighting up where it fell. */
const FALLS = 0.42;
const GLOWS = 0.34;

export function drawDarkRain(s: Screen, cam: CameraState, t: number): void {
  const here = desertness(cam.y);
  // From out on the moor it is only to be seen low down, to the south.
  const off = cam.y > 700 ? 0 : 1 - here;
  if (here === 0 && off === 0) return;
  const much = here * (0.16 + 0.8 * fury(cam.x, cam.y, t)) + off * 0.4;
  for (let i = 0; i < STREAMS; i++) {
    const every = 2.3 + (hash(i, 3) % 100) / 60;
    const n = t / every + (hash(i, 9) % 100) / 100;
    const turn = Math.floor(n);
    if (hash(turn, i * 7 + 1) > much * 1000) continue;
    const q = n - turn;
    const roll = hash(i * 13 + 5, turn);
    // Anywhere round her, or from the moor only over the desert.
    const bearing = here > 0.5 ? (roll / 1000) * Math.PI * 2 : Math.PI + (roll / 1000 - 0.5) * 1.5;
    const side = Math.atan2(Math.sin(bearing - cam.yaw), Math.cos(bearing - cam.yaw));
    if (Math.abs(side) > 1) continue;
    const landX = 128 + Math.tan(side) * FOCAL;
    const slant = 9 + (roll % 17);
    const top = here > 0.5 ? -8 : HORIZON - 30;
    const size = (here > 0.5 ? 1.7 : 0.9) + (roll % 10) / 9;
    if (q < FALLS) {
      const u = (q / FALLS) ** 1.5;
      streak(s, landX + slant * (1 - u), top + (HORIZON - 1 - top) * u, slant / (HORIZON - top), size, t, i);
    } else if (q < FALLS + GLOWS) {
      glow(s, landX, (q - FALLS) / GLOWS, size, t);
    }
  }
}

/** A clot of it, and what it leaves on the air behind it. */
function streak(s: Screen, x: number, y: number, lean: number, size: number, t: number, seed: number): void {
  const long = 12 + size * 7;
  for (let k = long; k >= -1; k--) {
    const wide = size * (k < 0 ? 0.7 : 1 - k / long) + 0.3;
    const py = Math.round(y - k);
    if (py < 0 || py >= HORIZON) continue;
    const wave = Math.sin(k * 0.7 + t * 11 + seed) * 0.5 * (k / long);
    const cx = x + lean * k + wave;
    for (let px = Math.round(cx - wide); px <= Math.round(cx + wide); px++) {
      if (px < 0 || px >= SCREEN_W) continue;
      const edge = Math.abs(px - cx) / wide;
      if (k > long * 0.5 && hash(px, py + Math.floor(t * 24)) < 420) continue;
      s.px(px, py, edge > 0.66 || k > long * 0.7 ? (k > long * 0.4 ? M : BM) : k > long * 0.35 ? B : K);
    }
  }
}

/** Where it went down: a low dome of it, dying away. */
function glow(s: Screen, x: number, q: number, size: number, t: number): void {
  const wide = (5 + size * 5) * (0.5 + q);
  const high = (4 + size * 3.4) * (1 - q) * (0.7 + 0.3 * Math.min(1, q * 8));
  for (let px = Math.max(0, Math.floor(x - wide)); px <= Math.min(SCREEN_W - 1, x + wide); px++) {
    const d = (px - x) / wide;
    const up = high * (1 - d * d) * (0.65 + (hash(px >> 1, Math.floor(t * 14)) % 100) / 220);
    // Down to the edge of the land, which goes over the foot of it.
    for (let k = -3; k < up; k++) {
      const py = Math.round(HORIZON - 1 - k);
      if (py >= 0) s.px(px, py, k > up - 1.6 ? M : k > up * 0.45 ? BM : B);
    }
  }
}
