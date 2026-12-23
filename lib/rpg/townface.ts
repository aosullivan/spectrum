// The town, as it looks. See town.ts for where everything is.

import { bayer, noise } from "@/lib/rpg/dither";
import {
  CLEAR, ashlar, beam, boxFaces, depthOf, facing, houseFaces, mod, oak, roofing, rung, slab, tiles, turnView, upright, viewOf,
  type Skin, type View,
} from "@/lib/rpg/facade";
import { sixteenBit } from "@/lib/rpg/look";
import { B, BC, BG, BR, BW, BY, C, G, K, R, RAMP_K0, RAMP_S0, W, Y } from "@/lib/rpg/palette";
import type { CameraState } from "@/lib/rpg/projection";
import { hash } from "@/lib/rpg/screen";
import { arch, cone, coursed, drum, rampart, type RoundSkin } from "@/lib/rpg/shapes";
import { mixInk } from "@/lib/rpg/sixteen";
import type { Box, FaceDraw } from "@/lib/rpg/structures";
import {
  BELFRY, FOUNTAIN, GATE, LAMPS, STALL, STALLS, TOWN_DOORWAYS, TOWN_GATES, TOWN_HOUSES, TOWN_TOWERS, TOWN_WALLS,
  type Stall, type TownGate,
} from "@/lib/rpg/town";

const SLATE = () => roofing({ roofing: "slate" });
/** Courses of slate round a pointed roof, with a lit edge to it. */
function hat(top: number): RoundSkin {
  const laid = SLATE();
  return (u, h, light, z, sx, sy, rim) => {
    const at = tiles(u + 90, (top - h) * 1.08, light * (rim < 0.1 ? 0.7 : 1.08), z / 110, sx, sy);
    return laid ? laid[at] : RAMP_K0 + at;
  };
}
const GILT: RoundSkin = (_, __, light, ___, sx, sy) => (light > 0.62 ? BW : bayer(sx, sy) < light * 1.5 ? BY : Y);

/** A round tower with a hat on, a slit or two, and a light in the top of it. */
function tower(out: FaceDraw[], v: View, box: Box): void {
  const r = box.w / 2;
  const stone = coursed(10, Math.round(box.x + box.y) & 255, 1.06);
  drum(out, v, box.x, box.y, r, 0, box.top, (u, h, light, z, sx, sy, rim) => {
    for (const at of [-r * 0.9, r * 0.35]) {
      const du = Math.abs(u - at);
      if (h > box.top - 26 && h < box.top - 12 && du < 2.4) return du < 1.4 ? (sixteenBit() ? Y : BY) : rung(RAMP_K0, 0.2, sx, sy);
    }
    // A band of darker stone under the eaves, where it oversails.
    if (h > box.top - 7) return rung(RAMP_K0, light * (mod(u, 6) < 2.4 ? 0.4 : 0.8), sx, sy);
    return stone(u, h, light, z, sx, sy, rim);
  }, { solid: true });
  cone(out, v, box.x, box.y, r * 1.24, box.top - 1, box.top + r * 2.1, hat(box.top + r * 2.1));
  drum(out, v, box.x, box.y, 0.9, box.top + r * 2, box.top + r * 2 + 9, GILT);
}

function gateway(out: FaceDraw[], v0: View, g: TownGate): void {
  // Drawn as one whose way out is west, which is a quarter less than a house's.
  const v = turnView(v0, (g.turn + 3) % 4, g.x, g.y);
  const deep = GATE.deep;
  const top = GATE.top - 6;
  arch(out, v, { x: g.x, y: g.y, half: g.half, deep, spring: GATE.spring, crown: GATE.crown, top: top + 9 }, (side) => {
    const light = facing(side) * 1.05;
    return (u, h, z, sx, sy) => {
      if (h > top) return mod(u + 3, 12) < 7 ? ashlar(u, h, z, light, 9, 8, sx, sy) : CLEAR;
      // The town's badge over the way in: a bell, gilt, on blue.
      const du = u - g.half;
      const dh = h - 63.5;
      if (Math.abs(du) < 7 && dh > -5 - (7 - Math.abs(du)) * 0.2 && dh < 6.5) {
        if (Math.abs(du) > 6 || dh > 5.6) return Y;
        const bell = Math.abs(du) < (dh > 1 ? 1.6 : dh > -2 ? 2.4 : 3.6) && dh < 3.4 && dh > -3.4;
        return bell ? BY : B;
      }
      return ashlar(u, h, z, light, 9, 6, sx, sy);
    };
  });
  // The grating, drawn up into the top of it.
  const teeth: Skin = (u, h) => {
    const bar = mod(u, 6) < 1.3;
    if (h < GATE.crown - 12 + (bar ? -2 : 0)) return CLEAR;
    if (Math.hypot((u - g.half) / g.half, (h - GATE.spring) / (GATE.crown - GATE.spring)) > 1) return CLEAR;
    return bar || mod(h, 6) < 1.2 ? K : CLEAR;
  };
  const grate = upright(v, [g.x + 4, g.y - g.half], [g.x + 4, g.y + g.half], GATE.spring, GATE.crown, 0, teeth, true);
  if (grate) out.push(grate);
}

const dimmed = (ink: number) => (sixteenBit() ? mixInk(ink, K) : ink === BR ? R : ink === BG ? G : B);
function stall(out: FaceDraw[], v0: View, s: Stall): void {
  const v = turnView(v0, s.turn, s.x, s.y);
  const x0 = s.x - STALL.w / 2;
  const x1 = s.x + STALL.w / 2;
  const front = s.y - STALL.d / 2;
  const back = s.y + STALL.d / 2;
  boxFaces(out, v, { x: s.x, y: s.y, w: STALL.w, d: STALL.d, base: 0, top: STALL.top }, (side, length) => (u, h, z, sx, sy) =>
    h > STALL.top - 1.6 ? beam(h - STALL.top + 1.6, 1.6, u, facing(side) * 2.4, z / 110, sx, sy)
      : mod(u, length / 6) < Math.max(0.8, z / 110) ? RAMP_K0 : rung(oak(), facing(side) * (0.8 + (Math.floor((u * 6) / length) % 3) * 0.12) + Math.sin(h * 2.2 + u * 0.1) * 0.05, sx, sy));
  // What there is today, in heaps.
  const heap: Skin = (u, h) => {
    const n = Math.floor(u / 13);
    const du = mod(u, 13) - 6.5;
    const dh = h - STALL.top;
    if (dh > 5.6 - Math.abs(du) * 0.9) return CLEAR;
    const cell = Math.floor((du + 7) / 2.6) + Math.floor(dh / 2.4) * 7;
    const kinds = [[BR, R], [BY, Y], [BG, G], [W, Y]][(hash(n, s.x) + n) % 4];
    const round = Math.hypot(mod(du + 7, 2.6) - 1.3, mod(dh, 2.4) - 1.2);
    return round > 1.35 ? K : kinds[(hash(cell, n) & 3) === 0 ? 1 : 0];
  };
  const goods = upright(v, [x0 + 1, s.y - 2], [x1 - 1, s.y - 2], STALL.top, STALL.top + 6, 0, heap, true);
  if (goods) {
    goods.z = Math.min(goods.z, depthOf(v, s.x, s.y) - 2);
    out.push(goods);
  }
  const post: RoundSkin = (_, __, light, ___, sx, sy) => rung(RAMP_K0, light * 0.5, sx, sy);
  for (const [px, py, h] of [[x0 + 1, front, STALL.eave], [x1 - 1, front, STALL.eave], [x0 + 1, back, STALL.ridge], [x1 - 1, back, STALL.ridge]]) {
    drum(out, v, px, py, 1, 0, h, post);
  }
  const lie = facing("north") > 0.7 ? 0.75 : 0.6;
  const striped = (u: number, shade: boolean) => {
    const band = mod(u - x0, 10) < 5;
    if (band) return shade ? dimmed(s.cloth) : s.cloth;
    return RAMP_K0 + (shade ? 2 : 6);
  };
  const cover = slab(v, x0 - 3, x1 + 3, front - 6, back + 2, STALL.eave, STALL.ridge, depthOf(v, s.x, s.y) - 6,
    (x, _y, _z, sx, sy, under) => striped(x, under || bayer(sx, sy) > lie + 0.2));
  if (cover) out.push(cover);
  const lip = upright(v, [x1 + 3, front - 6], [x0 - 3, front - 6], STALL.eave - 4, STALL.eave + 0.5, 0, (u, h) => {
    const at = x1 + 3 - u;
    return h < STALL.eave - 1 - Math.sqrt(Math.max(0, 6.25 - (mod(at - x0, 5) - 2.5) ** 2)) ? CLEAR : striped(at, false);
  }, true);
  if (lip) {
    lip.z -= 1;
    out.push(lip);
  }
}

function fountain(out: FaceDraw[], v: View, t: number): void {
  const { x, y, r, lip } = FOUNTAIN;
  drum(out, v, x, y, r, 0, lip, (u, h, light, z, sx, sy) =>
    h > lip - 1.6 ? rung(RAMP_K0, light + 0.34, sx, sy) : ashlar(u + 90, h, z, light, 4.5, 7, sx, sy));
  const bed = slab(v, x - r, x + r, y - r, y + r, lip, lip, depthOf(v, x, y) + 1, (wx, wy, z, sx, sy) => {
    const d = Math.hypot(wx - x, wy - y);
    if (d > r) return CLEAR;
    if (d > r - 3.4) return rung(RAMP_K0, 0.86, sx, sy);
    const ring = Math.sin(d * 1.5 - t * 7) * (1 - d / r);
    const lap = noise(hash, wx + t * 6, wy * 1.6, 5);
    return ring > 0.62 ? W : lap > 0.72 ? C : RAMP_S0 + 1 + Math.round(lap * 1.6);
  });
  if (bed) out.push(bed);
  const stem: RoundSkin = (_, __, light, ___, sx, sy) => rung(RAMP_K0, light * 1.15, sx, sy);
  drum(out, v, x, y, 3, lip - 1, 25, stem);
  drum(out, v, x, y, 9, 24, 27, stem, { over: 1 });
  // Water over the edge of the bowl, all the way round.
  drum(out, v, x, y, 8.6, lip, 24.5, (u, h, light) => {
    // In threads, that thin as they fall and run together where they land.
    const fall = noise(hash, u * 3.1 + 60, h * 0.16 + t * 5, 3) + (h < lip + 3 ? 0.12 : 0) - (24.5 - h) * 0.006;
    return fall > 0.66 ? BW : fall > 0.54 ? (light > 0.4 ? BC : C) : fall > 0.42 ? RAMP_S0 + 4 : CLEAR;
  }, { over: 2 });
  drum(out, v, x, y, 3, 27, 34, (u, h, light, z, sx, sy, rim) => {
    const across = Math.sin(u / 3) * 3;
    return Math.hypot(across, h - 30.5) > 3 ? CLEAR : GILT(u, h, light + (h - 30.5) * 0.08, z, sx, sy, rim);
  }, { over: 1 });
}

function lampPost(out: FaceDraw[], v: View, x: number, y: number): void {
  drum(out, v, x, y, 1.1, 0, 27, (_, __, light, ___, sx, sy) => rung(RAMP_K0, light * 0.45, sx, sy));
  drum(out, v, x, y, 3, 27, 34, (u, h, _light, z, _sx, _sy, rim) =>
    h < 28 || h > 33.2 || (z < 90 && mod(u + 0.5, 3) < 0.7) ? K : rim > 0.4 ? BW : BY, { over: 1 });
  cone(out, v, x, y, 3.8, 34, 38, () => K, { over: 1 });
}

/** The bell in its tower, over the roof of the hall. */
function belfry(out: FaceDraw[], v: View): void {
  const { x, y, half, top, spire } = BELFRY;
  const sill = top - 34;
  boxFaces(out, v, { x, y, w: half * 2, d: half * 2, base: 0, top }, (side, length) => {
    const light = facing(side) * 1.02;
    return (u, h, z, sx, sy) => {
      const du = Math.abs(u - length / 2);
      const head = top - 12;
      const in_ = du < 9 && h > sill && (h < head ? true : Math.hypot(du / 9, (h - head) / 8) < 1);
      if (in_) {
        if (h < sill + 6) return mod(u, 4) < 1.6 ? rung(RAMP_K0, light, sx, sy) : K;
        const bell = h > sill + 10 && h < head + 3 && du < 2.6 + Math.max(0, head - 1 - h) * 0.32;
        if (bell) return u < length / 2 - 1 ? BY : bayer(sx, sy) < 0.6 ? Y : BY;
        return K;
      }
      if (du < 11 && h > sill - 2 && h < head + 9) return rung(RAMP_K0, light + 0.22, sx, sy);
      if (Math.abs(h - (sill - 6)) < 2 || h > top - 3) return rung(RAMP_K0, light + 0.28, sx, sy);
      return ashlar(u, h, z, light, 10, 12, sx, sy);
    };
  });
  cone(out, v, x, y, half * 1.5, top - 1, spire, hat(spire));
  drum(out, v, x, y, 1.4, spire - 4, spire + 14, GILT);
  drum(out, v, x, y, 3.4, spire + 2, spire + 7, GILT);
}

const SHUT = { leaves: [{ swing: 0 }] } as unknown as (typeof TOWN_DOORWAYS)[number];

export function collectTown(cam: CameraState, doors: ReadonlyMap<string, number> | undefined, t: number): FaceDraw[] {
  const v = viewOf(cam);
  const out: FaceDraw[] = [];
  for (const h of TOWN_HOUSES) {
    const own = turnView(v, h.turn ?? 0, h.x, h.y);
    houseFaces(out, own, h, TOWN_DOORWAYS.find((d) => d.id === h.id) ?? SHUT, doors?.get(h.id) ?? 0);
  }
  for (const w of TOWN_WALLS) rampart(out, v, w);
  for (const b of TOWN_TOWERS) tower(out, v, b);
  for (const g of TOWN_GATES) gateway(out, v, g);
  belfry(out, v);
  fountain(out, v, t);
  for (const s of STALLS) stall(out, v, s);
  for (const [x, y] of LAMPS) lampPost(out, v, x, y);
  return out;
}
