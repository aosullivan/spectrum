// The treehouses, drawn: the great trees, the decks round them, the huts, the
// bridges and the ladder. boughs.ts says where they are and solids.ts how a
// thing is looked at from under it and from on top; this is what each is like.

import {
  CAPS, DECKS, DOOR_HALF, EAVES, GAPS, HOSTS, HUTS, LADDER, LINTEL, OVERHANG, PEAK, SPANS, SPAN_HALF, THICK,
  railed, spanAt, type Blossom, type Cap, type Deck, type Host, type Hut, type Span,
} from "@/lib/rpg/boughs";
import { bayer, noise } from "@/lib/rpg/dither";
import { mod, oak, rung } from "@/lib/rpg/facade";
import { lowMoon, sixteenBit } from "@/lib/rpg/look";
import { BB, BC, BM, BR, BW, BY, C, RAMP_F0, RAMP_K0, RAMP_L0, RAMP_S0, W, Y } from "@/lib/rpg/palette";
import type { CameraState } from "@/lib/rpg/projection";
import { hash, type Screen } from "@/lib/rpg/screen";
import { CHALK0, HEATH0, HEATH_N, washed } from "@/lib/rpg/sixteen";
import { CLEAR, Solids, type FloorSkin, type LeafSkin, type RoundSkin } from "@/lib/rpg/solids";

/** They are drawn from no further off than this. Past it there is their shape on the skyline. */
export const BOUGHS_CULL = 920;

// ----------------------------------------------------------------- textures
//
// What leaves and bark are speckled with is looked up and not worked out: there
// may be forty thousand pixels of it.

const TILE = 128;
/** Noise that meets itself at the edges, at two sizes, 0 to 1. */
const speckle = (() => {
  const out = new Float32Array(TILE * TILE);
  const lattice = (cell: number, seed: number) => {
    const n = TILE / cell;
    const wrap = (x: number, y: number) => hash(((x % n) + n) % n + seed, ((y % n) + n) % n) / 1000;
    return (x: number, y: number) => noise((gx, gy) => wrap(gx, gy) * 1000, x, y, cell);
  };
  const big = lattice(16, 5);
  const small = lattice(4, 91);
  for (let y = 0; y < TILE; y++) for (let x = 0; x < TILE; x++) out[y * TILE + x] = big(x, y) * 0.55 + small(x, y) * 0.45;
  return out;
})();
const fleck = (x: number, y: number) => speckle[(Math.floor(y) & (TILE - 1)) * TILE + (Math.floor(x) & (TILE - 1))];

/** The seven tones of a kind of leaf. */
function leafInk(kind: Blossom | "blue", level: number, sx: number, sy: number): number {
  if (!sixteenBit()) return rung(RAMP_F0, level, sx, sy);
  if (kind === "green") return rung(RAMP_F0, level, sx, sy);
  if (kind === "blue") return rung(RAMP_L0, level * 0.8, sx, sy);
  if (kind === "gold") return rung(oak(), 0.12 + level * 0.88, sx, sy);
  // Five of these and not seven.
  const l = Math.max(0, Math.min(0.9999, level)) * (HEATH_N - 1);
  const i = Math.floor(l);
  return HEATH0 + (bayer(sx, sy) < (l - i - 0.5) / 0.6 + 0.5 ? i + 1 : i);
}

// -------------------------------------------------------------------- trees

function bark(t: Host): RoundSkin {
  const seed = Math.round(t.x * 3 + t.y);
  return (a, h, light, z, sx, sy, r) => {
    const u = a * 9 + seed;
    // Long ribs of it, wandering, and a dark crack between each and the next.
    const wander = fleck(h * 0.35 + seed, a * 6) * 2.4;
    const rib = mod(u + wander, 3.6) / 3.6;
    let l = light * (0.52 + Math.sin(rib * Math.PI) * 0.5) + (fleck(u * 3, h * 0.6) - 0.5) * 0.16;
    if (z < 260 && rib < 0.1) l *= 0.45;
    // The light does not get down here so well.
    l *= 0.72 + 0.28 * Math.min(1, h / 60);
    // Moss up the side that is away from the sun, most of it near the ground.
    const moss = fleck(u * 1.6 + 40, h * 0.9) + 0.32 * Math.exp(-h / 26) - (light - 0.4) * 0.35;
    if (moss > 0.66) return rung(RAMP_F0, l * 0.95 + 0.06, sx, sy);
    // Shelves of something that shines.
    if (sixteenBit() && z < 420 && r > 6) {
      const cu = Math.floor(u / 5);
      const ch = Math.floor(h / 9);
      const roll = hash(cu + seed, ch * 7);
      if (roll < 46) {
        const du = mod(u, 5) / 5 - 0.5;
        const dh = mod(h, 9) / 9;
        if (Math.abs(du) < 0.42 && dh > 0.35 && dh < 0.62 - Math.abs(du) * 0.3) return dh > 0.52 ? BC : C;
      }
    }
    return rung(oak(), l * 0.92, sx, sy);
  };
}

const crownSkin = (t: Host, puff: number): LeafSkin => (light, facing, x, y, h, z, sx, sy) => {
  const pixel = z / 110;
  const grain = pixel > 3 ? 0.4 : 0.85;
  const f = fleck((x + y * 0.6) * grain + puff * 17, (h + y * 0.5) * grain);
  // Nothing a leaf thick has an outline: it comes to pieces at the edge.
  if (facing < 0.42 * f + (z < 90 ? 0.1 : 0)) return CLEAR;
  let l = light * 0.95 + (f - 0.5) * 0.62;
  if (f < 0.3) l *= 0.6;
  if (sixteenBit() && f > 0.74 && l > 0.55 && z < 500) return t.leaf === "green" ? (hash(Math.floor(x / 5), Math.floor((h + y) / 5)) % 5 === 0 ? BY : RAMP_F0 + 6) : t.leaf === "bloom" ? BM : BY;
  return leafInk(t.leaf, l, sx, sy);
};

/** The masses of leaf over a tree: x and y off it, how high, how wide and how deep. */
const PUFFS: ReadonlyArray<ReadonlyArray<readonly [number, number, number, number, number]>> = HOSTS.map((t, n) => {
  const from = t.floor + 66;
  const up = t.tall - from;
  const big = 0.8 + t.girth / 46;
  const out: (readonly [number, number, number, number, number])[] = [];
  const spread = 44 * big;
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + n * 0.7;
    const wild = (hash(n * 11 + i, 5) % 100) / 100;
    out.push([Math.sin(a) * spread * (0.9 + wild * 0.3), Math.cos(a) * spread * (0.9 + wild * 0.3), from + up * (0.16 + wild * 0.26), (36 + wild * 10) * big, (23 + wild * 6) * big]);
  }
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2 + n * 1.9 + 0.5;
    out.push([Math.sin(a) * 24 * big, Math.cos(a) * 24 * big, from + up * 0.66, 38 * big, 26 * big]);
  }
  out.push([0, 0, from + up * 0.9, 34 * big, 25 * big]);
  return out;
});

function tree(o: Solids, t: Host, n: number, far: boolean): void {
  const skin = bark(t);
  const g = t.girth;
  // Roots out over the ground, the trunk, and what is left of it among the leaves.
  o.taper(t.x, t.y, 0, g * 1.75, 9, g * 1.22, skin);
  o.taper(t.x, t.y, 9, g * 1.22, 40, g * 1.02, skin);
  o.taper(t.x, t.y, 40, g * 1.02, t.floor + 40, g * 0.88, skin);
  o.taper(t.x, t.y, t.floor + 40, g * 0.88, t.tall - 40, g * 0.34, skin);
  if (!far) {
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2 + n;
      const r = g * (2.5 + (hash(i, n) % 10) / 9);
      o.line(t.x + Math.sin(a) * g, t.y + Math.cos(a) * g, 7, t.x + Math.sin(a) * r, t.y + Math.cos(a) * r, 0, g * 0.3, (_, across, sx, sy) => rung(across < 0 ? RAMP_F0 : oak(), 0.44 - across * 0.4, sx, sy));
    }
  }
  const skinOf = PUFFS[n];
  skinOf.forEach(([dx, dy, h, r, tall], i) => {
    o.leaf(t.x + dx, t.y + dy, h, r, tall, crownSkin(t, i));
    // The bough that holds it.
    if (i < 6) {
      const root = Math.max(t.floor + 40, h - 52);
      o.line(t.x, t.y, root, t.x + dx * 0.9, t.y + dy * 0.9, h - tall * 0.3, g * 0.34, (_, across, sx, sy) => rung(oak(), 0.36 - across * 0.34, sx, sy));
    }
  });
}

// -------------------------------------------------------------------- decks

/** Boards, `u` along them and `v` across. */
function boards(u: number, v: number, wide: number, light: number, z: number, sx: number, sy: number): number {
  const n = Math.floor(v / wide);
  const across = v - n * wide;
  const pixel = z / 110;
  const own = (hash(n, 71) % 100) / 100;
  let l = light * (0.86 + own * 0.24);
  if (across < Math.max(0.7, Math.min(1.3, pixel * 0.7))) l *= pixel > 2.6 ? 0.82 : 0.44;
  else {
    const end = mod(u + own * 90, 38);
    if (end < 0.8 && z < 240) l *= 0.5;
    l += (fleck(u * 0.5 + own * 90, v * 2.4) - 0.5) * 0.2;
  }
  return rung(oak(), l, sx, sy);
}

const deckSkin = (d: Deck, hut: Hut | undefined): FloorSkin => {
  const [cu, su] = [Math.cos(d.lay), Math.sin(d.lay)];
  return (x, y, z, sx, sy, under) => {
    const [dx, dy] = [x - d.x, y - d.y];
    const u = dx * cu + dy * su;
    const v = dx * su - dy * cu;
    const out = Math.hypot(dx, dy) / d.r;
    if (under) {
      // Beams from the trunk outward, with the boards over them.
      const a = Math.atan2(dx, dy);
      if (Math.abs(mod(a, 0.7854) - 0.39) * out * d.r < 2.4) return rung(oak(), 0.42, sx, sy);
      return boards(u, v, 7, 0.2 + out * 0.1, z, sx, sy);
    }
    if (hut) {
      const [hx, hy] = [x - hut.x, y - hut.y];
      const r = Math.hypot(hx, hy);
      if (r < hut.r) return hutFloor(hut, hx, hy, r, z, sx, sy);
    }
    // Moss has come in from the edge, and there are petals about.
    const m = fleck(x * 0.7, y * 0.7);
    if (out > 0.8 && m > 0.62 - (out - 0.8) * 1.1) return rung(RAMP_F0, 0.42 + m * 0.4, sx, sy);
    if (sixteenBit() && z < 150) {
      const roll = hash(Math.floor(x / 4), Math.floor(y / 4));
      if (roll < 26 && Math.hypot(mod(x, 4) - 2, mod(y, 4) - 2) < 1.1) return roll & 1 ? BM : HEATH0 + 4;
    }
    let l = 0.68;
    // Darker by what stands on it.
    if (hut) l *= 0.62 + 0.38 * Math.min(1, (Math.hypot(x - hut.x, y - hut.y) - hut.r) / 12);
    for (const t of HOSTS) {
      const r = Math.hypot(x - t.x, y - t.y) - t.girth;
      if (r < 11) l *= 0.5 + (r / 11) * 0.5;
    }
    return boards(u, v, 7, l, z, sx, sy);
  };
};
const rimOf = (d: Deck) => (u: number, v: number, z: number, sx: number, sy: number) => {
  if (v > THICK - 1.3) return rung(oak(), 0.78, sx, sy);
  // The ends of the boards, and here and there something that has grown over them.
  if (fleck(u * 0.7 + d.x, v * 2) > 0.6) return rung(RAMP_F0, 0.4 + v * 0.05, sx, sy);
  return rung(oak(), mod(u, 7) < 0.9 ? 0.16 : 0.4, sx, sy);
};

/** A house's own floor: boards round and round it, a rug in the middle. */
function hutFloor(hut: Hut, dx: number, dy: number, r: number, z: number, sx: number, sy: number): number {
  if (r < 17) {
    if (r > 15.4 || (r > 11 && r < 12)) return sixteenBit() ? BY : Y;
    const star = Math.abs(mod(Math.atan2(dx, dy) * (4 / Math.PI), 1) - 0.5) * 2;
    if (r < 10 && star * 9 + 1 > r) return hut.thatch === "bloom" ? BM : hut.thatch === "blue" ? BB : BR;
    return leafInk(hut.thatch === "green" ? "bloom" : hut.thatch, 0.42, sx, sy);
  }
  return boards(Math.atan2(dx, dy) * r, r, 6, 0.66 - 0.2 * (r / hut.r), z, sx, sy);
}

// --------------------------------------------------------------------- huts

const facingOf = (hut: Hut, a: number, to: number) => Math.sin(a - to) * hut.r * (Math.cos(a - to) > 0 ? 1 : 1e3);

/** The hole of a door or a window: how far out from the middle of it, 1 being its edge. */
function hole(du: number, h: number, half: number, base: number, spring: number, crown: number): number {
  if (h < base) return 9;
  if (h < spring) return Math.abs(du) / half;
  return Math.hypot(du / half, (h - spring) / (crown - spring));
}
const PANE = 6.4;
const SILL = 22;

function hutWall(hut: Hut): RoundSkin {
  const wash = sixteenBit() ? washed(RAMP_K0, 7, hut.thatch === "bloom" ? BM : hut.thatch === "blue" ? BC : BY) : null;
  return (a, high, light, z, sx, sy) => {
    const h = high - hut.h;
    const pixel = z / 110;
    const door = facingOf(hut, a, hut.door);
    const d = hole(door, h, DOOR_HALF, 0, LINTEL - 11, LINTEL);
    if (d < 1) return CLEAR;
    if (h < LINTEL + 4 && hole(door, h, DOOR_HALF + 3.4, 0, LINTEL - 11, LINTEL + 3.6) < 1) return rung(oak(), light + 0.12, sx, sy);
    for (const w of hut.windows) {
      const du = facingOf(hut, a, w);
      const r = Math.hypot(du, h - SILL);
      if (r < PANE) return Math.min(Math.abs(du), Math.abs(h - SILL)) < Math.max(0.55, pixel * 0.5) ? oak() + 1 : bayer(sx, sy) < 1.1 - r * 0.1 ? BY : Y;
      if (r < PANE + 2.2) return rung(oak(), light + 0.14, sx, sy);
      // A box under it with something growing in it.
      if (Math.abs(du) < PANE + 2.5 && h < SILL - PANE - 1.5 && h > SILL - PANE - 9) {
        const bush = fleck(du * 2 + hut.x, h * 2);
        if (h > SILL - PANE - 5.5) return bush > 0.62 && sixteenBit() ? (hash(Math.floor(du), Math.floor(h)) & 1 ? BM : BW) : bush > 0.24 ? rung(RAMP_F0, 0.3 + bush * 0.7, sx, sy) : RAMP_F0 + 1;
        return rung(oak(), light * 0.8, sx, sy);
      }
    }
    const u = a * hut.r;
    // Uprights, a rail along the foot of it and one under the thatch.
    if (h < 4 || h > EAVES - 3.5 || mod(u + 5, hut.r * 0.5236) < 2.4) return rung(oak(), light * 0.95, sx, sy);
    const l = (light + 0.26) * (0.7 + 0.3 * Math.min(1, h / 14)) * (0.6 + 0.4 * Math.min(1, (EAVES - h) / 11)) + (fleck(u * 0.8, h * 0.8) - 0.5) * 0.16;
    // Ivy up one side.
    if (fleck(u * 0.9 + 60, h * 0.6) + (Math.cos(a - hut.door - 2) - 0.75) * 0.7 > 0.66) return rung(RAMP_F0, 0.2 + l * 0.7, sx, sy);
    const at = rung(RAMP_K0, l, sx, sy);
    return wash ? wash[at - RAMP_K0] : at;
  };
}

/** The same wall from the inside: boards, shelves and the light of a lamp. */
function hutInside(hut: Hut): RoundSkin {
  return (a, high, _light, z, sx, sy) => {
    const h = high - hut.h;
    const door = facingOf(hut, a, hut.door);
    if (hole(door, h, DOOR_HALF, 0, LINTEL - 11, LINTEL) < 1) return CLEAR;
    if (hole(door, h, DOOR_HALF + 3, 0, LINTEL - 11, LINTEL + 3) < 1) return rung(oak(), 0.8, sx, sy);
    for (const w of hut.windows) {
      const r = Math.hypot(facingOf(hut, a, w), h - SILL);
      if (r < PANE) return Math.min(Math.abs(facingOf(hut, a, w)), Math.abs(h - SILL)) < 0.6 ? oak() + 1 : sixteenBit() ? RAMP_S0 + (h > SILL ? 5 : 6) : lowMoon() ? BB : W;
      if (r < PANE + 2) return rung(oak(), 0.86, sx, sy);
    }
    const u = a * hut.r;
    const l = 0.44 + 0.26 * Math.min(1, h / 20);
    // A shelf, all round but for where the door is, and what is on it.
    if (Math.cos(a - hut.door) < 0.55) {
      if (h > 31 && h < 32.6) return rung(oak(), 0.9, sx, sy);
      const n = Math.floor(u / 5.5);
      const roll = hash(n + 11, Math.round(hut.x)) % 12;
      const du = mod(u, 5.5) - 2.75;
      const tall = 3.4 + (roll % 4) * 1.1;
      if (roll < 8 && h >= 32.6 && h < 32.6 + tall && Math.abs(du) < 1.9 - (h > 31.4 + tall ? 0.8 : 0)) return [BC, BM, BY, BR, BB, BW, RAMP_F0 + 5, Y][roll];
    }
    if (mod(u, hut.r * 0.5236) < 2.4 || h < 3) return rung(oak(), l * 0.8, sx, sy);
    const plank = Math.floor(h / 7);
    return rung(oak(), l * (mod(h, 7) < 0.8 ? 0.55 : 0.9 + ((hash(plank, 3) % 10) - 5) * 0.016) + (fleck(u * 0.5, h * 2 + plank * 9) - 0.5) * 0.12, sx, sy);
  };
}

/** Thatch in courses, each with a ragged foot. */
function thatch(hut: Hut): RoundSkin {
  return (a, high, light, z, sx, sy) => {
    const h = high - hut.h - EAVES;
    const n = 14;
    const course = 6.5;
    const down = mod(h + fleck(a * 40, 9) * 3.4, course) / course;
    const row = Math.floor((h + 3) / course);
    // Leaves laid like tiles, every other row between the two below.
    const tile = mod((a / Math.PI) * n + (row & 1) * 0.5, 1);
    let l = light * 1.05 + 0.1 - (1 - h / PEAK) * 0.06;
    l *= down < 0.2 && z < 330 ? 0.5 : 0.72 + down * 0.4;
    if (z < 230) l *= tile < 0.1 ? 0.7 : 1;
    l += (fleck(a * 60, h * 1.7) - 0.5) * 0.24;
    if (sixteenBit() && fleck(a * 33 + 50, h * 0.9) > 0.735) return hut.thatch === "bloom" ? BM : hut.thatch === "blue" ? BC : BY;
    return leafInk(hut.thatch, l, sx, sy);
  };
}
/** Up under it: rafters, and lamplight on them. */
const rafters: RoundSkin = (a, _h, _light, _z, sx, sy, r) => rung(oak(), mod(a, 0.5236) * r < 2.2 ? 0.5 : 0.26 + r * 0.003, sx, sy);

function house(o: Solids, hut: Hut): void {
  o.taper(hut.x, hut.y, hut.h, hut.r, hut.h + EAVES, hut.r, hutWall(hut), hutInside(hut));
  const wide = hut.r + OVERHANG;
  const base = hut.h + EAVES - 4;
  // Shallow at the foot of it and steep above, like a hat.
  o.taper(hut.x, hut.y, base, wide, base + PEAK * 0.34, wide * 0.52, thatch(hut), rafters);
  o.taper(hut.x, hut.y, base + PEAK * 0.34, wide * 0.52, base + PEAK, 0.4, thatch(hut), rafters);
  o.spark(hut.x, hut.y, base + PEAK + 2, 2.4, (d) => (d < 0.6 ? BW : BY));
}

// ------------------------------------------------------- ropes, rails, lamps

const ROPE_H = 13;
const cord = (_: number, across: number, sx: number, sy: number) => rung(oak(), 0.72 - across * 0.4, sx, sy);
const stake = (_: number, across: number, sx: number, sy: number) => rung(oak(), 0.56 - across * 0.5, sx, sy);

/** The posts of every deck's railing, and which of them have rope to the next. */
const RAILS: ReadonlyArray<ReadonlyArray<{ x: number; y: number; h: number; next: boolean }>> = DECKS.map((d, k) => {
  const n = Math.round((Math.PI * 2 * d.r) / 19);
  const gaps = GAPS[k];
  const r = d.r - 2.5;
  const free = (a: number) => railed(k, a);
  const posts: { x: number; y: number; h: number; next: boolean }[] = [];
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    if (!free(a)) continue;
    const to = ((i + 1) / n) * Math.PI * 2;
    posts.push({ x: d.x + Math.sin(a) * r, y: d.y + Math.cos(a) * r, h: d.h, next: free(to) && free((a + to) / 2) });
  }
  // One each side of every gap, whatever the rest do.
  for (const g of gaps) {
    for (const side of [-1, 1]) {
      const a = g.a + side * g.half;
      posts.push({ x: d.x + Math.sin(a) * r, y: d.y + Math.cos(a) * r, h: d.h, next: false });
    }
  }
  return posts;
});

const LAMPS = [BY, BC, BM] as const;
/** A lamp on a cord: a warm one, or one with something living in it. */
function lamp(o: Solids, x: number, y: number, h: number, t: number, which: number, size = 2.6): void {
  const beat = 0.9 + Math.sin(t * 2.2 + x) * 0.1;
  const ink = LAMPS[which % LAMPS.length];
  o.spark(x, y, h, size, (d, sx, sy) => (d < 0.5 * beat ? BW : d < 0.86 ? ink : which % 3 === 0 ? (bayer(sx, sy) < 0.5 ? Y : ink) : ink));
}

function rail(o: Solids, n: number, t: number, far: boolean): void {
  const posts = RAILS[n];
  posts.forEach((p, i) => {
    o.line(p.x, p.y, p.h, p.x, p.y, p.h + ROPE_H + 1.5, 2.2, stake);
    if (p.next && !far) {
      const q = posts[i + 1] ?? posts[0];
      const [mx, my] = [(p.x + q.x) / 2, (p.y + q.y) / 2];
      if (Math.hypot(p.x - q.x, p.y - q.y) < 26) {
        for (const up of [ROPE_H, ROPE_H * 0.52]) {
          o.line(p.x, p.y, p.h + up, mx, my, p.h + up - 1.6, 0.8, cord);
          o.line(mx, my, p.h + up - 1.6, q.x, q.y, p.h + up, 0.8, cord);
        }
      }
    }
    if (i % 5 === 2) lamp(o, p.x, p.y, p.h + ROPE_H + 4, t, n + i);
  });
}

function bridge(o: Solids, s: Span, n: number, t: number, far: boolean): void {
  const steps = Math.max(4, Math.ceil(s.long / 13));
  const [ux, uy] = [(s.x1 - s.x0) / s.long, (s.y1 - s.y0) / s.long];
  const point = (u: number, v: number): [number, number] => [s.x0 + ux * u + uy * v, s.y0 + uy * u - ux * v];
  for (let i = 0; i < steps; i++) {
    const u0 = (i / steps) * s.long;
    const u1 = ((i + 1) / steps) * s.long;
    const [ax, ay] = point(u0, 0);
    const [bx, by] = point(u1, 0);
    const [ha, hb] = [spanAt(s, u0), spanAt(s, u1)];
    o.strip(ax, ay, ha, bx, by, hb, SPAN_HALF, (u, v, z, sx, sy, under) => {
      const along = u + u0;
      const b = Math.floor(along / 5.4);
      const own = (hash(b, n + 40) % 100) / 100;
      // The boards are not all of a length, and there is air between them.
      if (mod(along, 5.4) < 1.1 && z < 210) return CLEAR;
      if (Math.abs(v) > SPAN_HALF - 1.6 + own * 1.6) return CLEAR;
      if (under) return rung(oak(), 0.2 + own * 0.1, sx, sy);
      const edge = Math.abs(v) > SPAN_HALF - 4.4 && Math.abs(v) < SPAN_HALF - 3;
      const l = 0.54 + own * 0.24 + (fleck(v * 0.7 + own * 80, along * 2) - 0.5) * 0.2;
      if (fleck(along * 0.6 + n * 30, v * 0.6) > 0.72) return rung(RAMP_F0, l * 0.9, sx, sy);
      return rung(oak(), edge ? l * 0.6 : l, sx, sy);
    });
    if (far) continue;
    for (const side of [-1, 1]) {
      const [px, py] = point(u0, side * (SPAN_HALF - 0.5));
      const [qx, qy] = point(u1, side * (SPAN_HALF - 0.5));
      o.line(px, py, ha + ROPE_H, qx, qy, hb + ROPE_H, 1.2, cord);
      if (i > 0) o.line(px, py, ha, px, py, ha + ROPE_H, 0.7, cord);
      if (i % 3 === 2) lamp(o, px, py, ha + ROPE_H - 3.4, t, i + n + (side > 0 ? 1 : 0), 2);
    }
  }
}

function ladder(o: Solids): void {
  const { x, y, high } = LADDER;
  const half = 7;
  const top = high + ROPE_H + 5;
  for (const side of [-1, 1]) o.line(x + side * half, y - 4, 0, x + side * half, y, top, 2.2, stake);
  for (let h = 5; h < high + 4; h += 7.5) {
    const back = -4 + (h / top) * 4;
    o.line(x - half, y + back, h, x + half, y + back, h, 1.7, (_, across, sx, sy) => rung(oak(), 0.76 - across * 0.4, sx, sy));
  }
}

/** Props from the trunk out to the edge of the floor it holds up. */
function struts(o: Solids, d: Deck): void {
  const t = HOSTS.reduce((a, b) => (Math.hypot(a.x - d.x, a.y - d.y) < Math.hypot(b.x - d.x, b.y - d.y) ? a : b));
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * Math.PI * 2 + d.lay;
    const [x, y] = [d.x + Math.sin(a) * d.r * 0.82, d.y + Math.cos(a) * d.r * 0.82];
    if (Math.hypot(x - t.x, y - t.y) < t.girth * 2) continue;
    o.line(t.x, t.y, d.h - 44, x, y, d.h - THICK, 3.4, (_, across, sx, sy) => rung(oak(), 0.4 - across * 0.36, sx, sy));
  }
}

/** Creepers let down from the edges, with a flower at the end of some. */
const CREEPERS = DECKS.flatMap((d, n) =>
  Array.from({ length: 9 }, (_, i) => {
    const a = (i / 9) * Math.PI * 2 + n * 0.37;
    const roll = hash(n * 13 + i, 77);
    return { x: d.x + Math.sin(a) * (d.r - 1), y: d.y + Math.cos(a) * (d.r - 1), h: d.h - 2, long: 10 + (roll % 26), bud: roll % 3 };
  }).filter((c) => Math.abs(c.x - LADDER.x) > 18 || c.y > LADDER.y + 30),
);
/** Strings of little lights from one tree to the next. */
const STRINGS = [[0, 1], [1, 2], [2, 3], [3, 4], [4, 0]].map(([i, j]) => [HOSTS[i], HOSTS[j]] as const);

/** A toadstool to be stood on: a pale stalk, a skirt of gills, and a cap as flat as a table with spots on it. */
function toadstool(o: Solids, c: Cap, n: number, t: number, far: boolean): void {
  const kind = n % 3 === 1 ? "gold" : "bloom";
  const spot = (u: number, v: number) => {
    const [a, b] = [Math.floor(u / 7.5), Math.floor(v / 7.5)];
    const roll = hash(a * 5 + n, b * 9 + 3);
    if (roll % 5 < 2) return false;
    return Math.hypot(u - (a + 0.34 + (roll % 4) * 0.1) * 7.5, v - (b + 0.34 + ((roll >> 3) % 4) * 0.1) * 7.5) < 1.5 + (roll % 3) * 0.5;
  };
  const pale = sixteenBit() ? CHALK0 : RAMP_K0;
  const stalk: RoundSkin = (a, h, light, _z, sx, sy) => rung(pale, 0.34 + light * 0.5 + (fleck(a * 22, h * 0.4) - 0.5) * 0.24, sx, sy);
  const deep = 7;
  o.taper(c.x, c.y, 0, 5.5 + c.h * 0.012, 7, 3.8 + c.h * 0.01, stalk);
  o.taper(c.x, c.y, 7, 3.8 + c.h * 0.01, c.h - deep, 3, stalk);
  // The side of the cap, and the light that comes from under it.
  o.taper(c.x, c.y, c.h - deep, c.r + 0.6, c.h, c.r - 1.2, (a, h, light, _z, sx, sy) =>
    h < c.h - deep + 1.1 ? (sixteenBit() ? CHALK0 + 6 : W) : spot(a * c.r, h - c.h) ? BW : leafInk(kind, 0.24 + light * 0.44 + (h - c.h + deep) * 0.03, sx, sy));
  o.round(c.x, c.y, c.r - 0.8, c.h, deep, (x, y, _z, sx, sy, under) => {
    const [dx, dy] = [x - c.x, y - c.y];
    const r = Math.hypot(dx, dy);
    if (under) return rung(pale, mod(Math.atan2(dx, dy) * 9, 1) < 0.3 ? 0.34 : 0.74 - (r / c.r) * 0.16, sx, sy);
    if (r > c.r - 2.6) return leafInk(kind, 0.86, sx, sy);
    return spot(dx + 40, dy + 40) ? BW : leafInk(kind, 0.62 - (r / c.r) * 0.16 + (fleck(x, y) - 0.5) * 0.16, sx, sy);
  }, () => CLEAR);
  if (far) return;
  for (let i = 0; i < 3; i++) {
    const a = i * 2.1 + n;
    lamp(o, c.x + Math.sin(a) * (c.r - 2), c.y + Math.cos(a) * (c.r - 2), c.h - deep - 3 - Math.sin(t * 1.3 + i + n) * 1.2, t, 1 + ((i + n) % 2), 1.5);
  }
}

/** Everything they have built up there, put into a picture that has its ground already. */
export function drawBoughs(s: Screen, cam: CameraState, t: number): void {
  const o = new Solids(s, cam);
  HOSTS.forEach((h, i) => tree(o, h, i, Math.hypot(h.x - cam.x, h.y - cam.y) > 420));
  DECKS.forEach((d, n) => {
    const far = Math.hypot(d.x - cam.x, d.y - cam.y) > 380;
    o.round(d.x, d.y, d.r, d.h, THICK, deckSkin(d, HUTS.find((h) => h.x === d.x && h.y === d.y)), rimOf(d));
    rail(o, n, t, far);
    if (!far && o.eh < d.h) struts(o, d);
  });
  for (const h of HUTS) house(o, h);
  CAPS.forEach((c, n) => toadstool(o, c, n, t, Math.hypot(c.x - cam.x, c.y - cam.y) > 380));
  SPANS.forEach((b, n) => bridge(o, b, n, t, Math.hypot((b.x0 + b.x1) / 2 - cam.x, (b.y0 + b.y1) / 2 - cam.y) > 430));
  ladder(o);
  for (const c of CREEPERS) {
    if (Math.hypot(c.x - cam.x, c.y - cam.y) > 330) continue;
    const sway = Math.sin(t * 0.8 + c.x) * 1.6;
    o.line(c.x, c.y, c.h, c.x + sway, c.y, c.h - c.long, 1.1, (q, _, sx, sy) => rung(RAMP_F0, 0.62 - q * 0.3, sx, sy));
    if (c.bud > 0 && sixteenBit()) o.spark(c.x + sway, c.y, c.h - c.long, 1.8, () => (c.bud === 1 ? BM : BC));
  }
  STRINGS.forEach(([a, b], n) => {
    const m = 9;
    const [ha, hb] = [a.floor + 54, b.floor + 54];
    for (let i = 1; i < m; i++) {
      const q = i / m;
      lamp(o, a.x + (b.x - a.x) * q, a.y + (b.y - a.y) * q, ha + (hb - ha) * q - 4 * 26 * q * (1 - q), t, i + n, 1.7);
    }
  });
  o.paint();
}
