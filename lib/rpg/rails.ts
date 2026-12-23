// What keeps anybody from walking off the side of a bridge.

import { CROSSINGS, type Crossing } from "@/lib/rpg/borders";
import { CLEAR, mod, oak, rung, upright, viewOf, type Skin } from "@/lib/rpg/facade";
import type { CameraState } from "@/lib/rpg/projection";
import { hash } from "@/lib/rpg/screen";
import { stone } from "@/lib/rpg/sixteen";
import type { FaceDraw } from "@/lib/rpg/structures";

const SEEN = 760;
const BRIDGES = CROSSINGS.filter((c) => c.what === "bridge");

/** Posts, and two poles along them. */
const wooden: Skin = (u, h, z, sx, sy) => {
  const post = Math.abs(mod(u, 20) - 10);
  const k = Math.max(0, z / 110 - 1) * 0.4;
  if (post < 1.6 + k) return h < 16 ? rung(oak(), 0.62 + (h > 14.4 ? 0.3 : 0) - post * 0.12, sx, sy) : CLEAR;
  const sag = (post * post) / 60;
  const pole = Math.min(Math.abs(h - 12.6 - sag * 0.6), Math.abs(h - 6.4 - sag * 0.6));
  return pole < 1 + k ? rung(oak(), 0.5 + (hash(Math.floor(u / 20), h > 9 ? 1 : 0) % 100) / 500, sx, sy) : CLEAR;
};

/** Black blocks, with a taller one every so often. */
const stony: Skin = (u, h, z, sx, sy) => {
  const block = Math.floor(u / 18);
  const tall = mod(block, 2) === 0;
  if (h > (tall ? 14 : 8)) return CLEAR;
  const joint = mod(u, 18) < Math.max(0.8, z / 160);
  // The light of what runs under it is on the foot of it.
  return stone(joint ? 0.06 : 0.24 + (hash(block, 33) % 100) / 640 + (h > (tall ? 12.4 : 6.6) ? 0.2 : 0), sx, sy);
};

function sides(c: Crossing): [readonly [number, number], readonly [number, number]][] {
  const dx = c.far.x - c.near.x;
  const dy = c.far.y - c.near.y;
  const n = Math.hypot(dx, dy);
  const [ux, uy] = [dx / n, dy / n];
  return [-1, 1].map((s) => {
    const ox = uy * (c.w + 1) * s;
    const oy = -ux * (c.w + 1) * s;
    return [[c.near.x + ux * 3 + ox, c.near.y + uy * 3 + oy], [c.far.x - ux * 3 + ox, c.far.y - uy * 3 + oy]];
  });
}
/** In lengths, each at its own depth, or he would be behind the near end and before the far one at once. */
const LENGTHS = 6;
const RAILS = BRIDGES.map((c) => ({
  x: (c.near.x + c.far.x) / 2,
  y: (c.near.y + c.far.y) / 2,
  skin: c.to === "waste" ? stony : wooden,
  tall: 17,
  runs: sides(c).flatMap(([a, b]) =>
    Array.from({ length: LENGTHS }, (_, i) => {
      const at = (k: number): [number, number] => [a[0] + ((b[0] - a[0]) * k) / LENGTHS, a[1] + ((b[1] - a[1]) * k) / LENGTHS];
      return { a: at(i), b: at(i + 1), from: (Math.hypot(b[0] - a[0], b[1] - a[1]) * i) / LENGTHS };
    }),
  ),
}));

export function collectRails(cam: CameraState): FaceDraw[] {
  const out: FaceDraw[] = [];
  for (const r of RAILS) {
    if (Math.hypot(cam.x - r.x, cam.y - r.y) > SEEN) continue;
    const v = viewOf(cam);
    for (const { a, b, from } of r.runs) {
      const face = upright(v, a, b, 0, r.tall, from, r.skin, true);
      if (face) out.push(face);
    }
  }
  return out;
}
