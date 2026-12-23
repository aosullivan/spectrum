// What is between him and the glass: blown sand, frost, and how much breath
// he has left. And the storm itself, a long way off, standing over the desert.

import { STORM, storminess } from "@/lib/rpg/borders";
import { bayer } from "@/lib/rpg/dither";
import { sixteenBit } from "@/lib/rpg/look";
import { BG, BR, BW, BY, K, RAMP_G0, RAMP_G_N, W, Y } from "@/lib/rpg/palette";
import { FOCAL, type CameraState } from "@/lib/rpg/projection";
import { HORIZON, HUD_TOP, SCREEN_W, hash, type Screen } from "@/lib/rpg/screen";

const sand = (level: number) => RAMP_G0 + Math.max(0, Math.min(RAMP_G_N - 1, Math.round(level)));
const SEEN = 1500;

/** A wall of dust along the end of the world. */
export function drawStormBank(s: Screen, cam: CameraState, t: number): void {
  const off = cam.y - STORM.from;
  if (off > SEEN || Math.cos(cam.yaw) > 0.75) return;
  const rich = sixteenBit();
  for (let x = 0; x < SCREEN_W; x++) {
    const a = cam.yaw + Math.atan2(x - 128, FOCAL);
    const south = -Math.cos(a);
    if (south < 0.06) continue;
    const far = Math.max(90, off + 130) / south;
    if (far > SEEN) continue;
    const wx = cam.x + Math.sin(a) * far;
    const roll = Math.sin(wx * 0.011 + t * 0.22) * 0.5 + Math.sin(wx * 0.027 - t * 0.4) * 0.3 + Math.sin(wx * 0.071 + t * 0.7) * 0.2;
    const thin = Math.min(1, (SEEN - far) / 500);
    const tall = Math.min(HORIZON + 4, (30000 / (far + 160)) * (1 + roll * 0.28) * thin);
    const top = Math.round(HORIZON - tall);
    for (let y = Math.max(0, top); y < HORIZON + 3; y++) {
      const up = (HORIZON - y) / tall;
      const billow = Math.sin(wx * 0.034 + up * 5 + t * 0.5) + Math.sin(wx * 0.015 - up * 9);
      if (up > 0.86 && bayer(x, y) < (up - 0.86) * 7) continue;
      if (rich) s.px(x, y, sand(3.3 + billow * 0.8 + up * 1.1 + (bayer(x, y) - 0.5) * 0.9));
      else if (bayer(x, y) < 0.4 + billow * 0.16) s.px(x, y, Y);
      else s.px(x, y, K);
    }
  }
}

/** The same with him in it. */
export function drawGale(s: Screen, cam: { x: number; y: number }, t: number): void {
  const hard = storminess(cam.x, cam.y + 60);
  if (hard <= 0) return;
  const rich = sixteenBit();
  const thick = Math.min(0.62, hard * 1.3);
  for (let y = 0; y < HUD_TOP; y++) {
    const row = hash(y, 5) / 1000;
    const gust = Math.floor(t * (210 + row * 260) + row * 900);
    for (let x = 0; x < SCREEN_W; x++) {
      const streak = hash((x + gust) >> 3, y) / 1000;
      if (streak < thick * 0.42) s.px(x, y, rich ? sand(3.6 + row * 2) : row > 0.5 ? Y : BY);
    }
  }
}

/** Frost, creeping in from the corners. */
export function drawFrost(s: Screen, chill: number): void {
  const deep = (chill - 0.25) / 0.75;
  if (deep <= 0) return;
  for (let y = 0; y < HUD_TOP; y++) {
    for (let x = 0; x < SCREEN_W; x++) {
      const side = Math.min(x, SCREEN_W - 1 - x) / 128;
      const end = Math.min(y, HUD_TOP - 1 - y) / 76;
      const inward = side + end + Math.min(side, end) * 1.4;
      const reach = deep * 0.62;
      if (inward > reach) continue;
      const fern = hash(x >> 1, y >> 1) / 1000;
      if (fern < (1 - inward / reach) * 0.8) s.px(x, y, fern > 0.3 ? W : BW);
    }
  }
}

const TALL = 26;
/** Beside him, and only while there is less than all of it. */
export function drawBreath(s: Screen, breath: number, spent: boolean): void {
  if (breath >= 1) return;
  const [x, y] = [101, 118];
  s.rect(x - 1, y - 1, 5, TALL + 2, K);
  const left = Math.max(1, Math.round(breath * TALL));
  s.rect(x, y + TALL - left, 3, left, spent ? BR : breath < 0.35 ? BY : BG);
}
