// What a fight looks like, over and above the creatures in it: marks on the
// ground where a blow will land, bolts in the air, sparks, the mage's own
// streaks and stars, and the warning at the screen's edge for what is behind
// her. Combat.ts says what is so; nothing here changes any of it.

import { DROP_WIDE, KINDS, SLAM_AHEAD, SLAM_WIDE, UNDER, fixedFor, type Burn, type Fall, type Foe, type Mark, type Orb } from "@/lib/rpg/combat";
import { textWidth } from "@/lib/rpg/assets";
import { drawText } from "@/lib/rpg/panel";
import { B, BB, BC, BG, BM, BR, BW, BY, C, G, K, M, R, W, Y } from "@/lib/rpg/palette";
import { HUSH_REACH, SPELLS, spellInks } from "@/lib/rpg/spells";
import { FOCAL, eyeHeight, eyeOf, forward, type CameraState, type SpriteDraw } from "@/lib/rpg/projection";
import type { HeroPose } from "@/lib/rpg/hero";
import { WYRM, type Mood } from "@/lib/rpg/wyrm";
import { HORIZON, HUD_TOP, SCREEN_W, hash, type Screen } from "@/lib/rpg/screen";

export interface FightView {
  foes: readonly Foe[];
  orbs: readonly Orb[];
  marks: readonly Mark[];
  /** What is on its way down, and what is still alight from the last of it. */
  falls: readonly Fall[];
  burns: readonly Burn[];
  /** Something has her by the legs: how long it has had her, and how near she is to being out of it. */
  grip: { held: number; wrench: number } | null;
  /** The wyrm with its temper up: where it stands and where its fire has got to. */
  wyrm: { x: number; y: number; mood: Mood; clock: number; tipX: number; tipY: number } | null;
  /** That fire is on her. */
  burning: boolean;
  /** The foe she is locked on to. */
  lock: string | null;
  /** Which of the two guards that hold the keep's gate shut still stand. */
  seal: readonly [boolean, boolean];
  /** The screen column she stands in. */
  column: number;
  /** She has just been hurt and cannot be hurt again yet. */
  blinking: boolean;
  /** Seconds since she fell, or null while she stands. */
  fallen: number | null;
  /** Rings of flame on their way out: how far each has got, and will. */
  waves: readonly Ring[];
  /** What the mage is doing, for his own picture. */
  pose: HeroPose;
  /** Seconds left of the ward. */
  ward: number;
  /** What he has just learnt, where whatever taught it to him fell, and how long since. */
  gains: readonly { x: number; y: number; z?: number; worth: number; age: number }[];
  /** The level he has just come to, and how long since. */
  grown: { level: number; age: number } | null;
  /** The scroll cast a moment ago. */
  cast: { spell: number; x: number; y: number; z?: number; age: number } | null;
}

interface Ring {
  x: number;
  y: number;
  out: number;
  reach: number;
  /** The height it goes out at, where that is not simply the ground's. */
  z?: number;
  /** It goes up rather than out: a barrel's. Seconds since, of how many. */
  ball?: { age: number; lasts: number };
}

/** What everything is standing on. */
export interface Ground {
  /** How high it is under her, where the view has not been told. */
  here: number;
  at(x: number, y: number): number;
  /** There are walls, and what is behind them is not to be seen. */
  walls?: boolean;
}
export const FLAT: Ground = { here: 0, at: () => 0 };
/** The same, but all of it at one height: where a thing has said how high it is. */
const level = (g: Ground, z: number | undefined): Ground => (z === undefined ? g : { here: 0, at: () => z, walls: g.walls });
interface Spot { x: number; y: number; z: number; scale: number }

/** Where a point `h` above the ground is on the screen; null behind the eye. */
function spot(cam: CameraState, x: number, y: number, h: number, ground: Ground): Spot | null {
  const { fx, fy } = forward(cam.yaw);
  const { ex, ey } = eyeOf(cam);
  const dx = x - ex;
  const dy = y - ey;
  const z = dx * fx + dy * fy;
  if (z < 10) return null;
  const scale = FOCAL / z;
  const eye = eyeHeight(cam) + ground.here - ground.at(x, y);
  return { x: 128 + (dx * fy - dy * fx) * scale, y: HORIZON + (eye - h) * scale, z, scale };
}

/** How long what he has learnt is up for, and the level he has come to. */
export const GAIN_LASTS = 1.1;
export const GROWN_LASTS = 2.8;

function outlined(s: Screen, text: string, x: number, y: number, size: number, ink: number): void {
  for (let oy = -1; oy <= 1; oy++) for (let ox = -1; ox <= 1; ox++) if (ox || oy) drawText(s, text, x + ox * Math.min(2, size), y + oy * Math.min(2, size), size, K);
  drawText(s, text, x, y, size, ink);
}

function dot(s: Screen, x: number, y: number, ink: number): void {
  if (y >= 0 && y < HUD_TOP) s.px(Math.round(x), Math.round(y), ink);
}

function line(s: Screen, x0: number, y0: number, x1: number, y1: number, ink: number): void {
  const n = Math.min(400, Math.max(1, Math.ceil(Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0)))));
  for (let i = 0; i <= n; i++) dot(s, x0 + ((x1 - x0) * i) / n, y0 + ((y1 - y0) * i) / n, ink);
}

function disc(s: Screen, x: number, y: number, r: number, ink: number): void {
  for (let dy = -Math.ceil(r); dy <= r; dy++) {
    for (let dx = -Math.ceil(r); dx <= r; dx++) if (dx * dx + dy * dy <= r * r + 0.4) dot(s, x + dx, y + dy, ink);
  }
}

/** Rays from a point: a hit, a spark, a star. */
function star(s: Screen, x: number, y: number, from: number, to: number, rays: number, turn: number, inks: readonly number[]): void {
  for (let i = 0; i < rays; i++) {
    const a = turn + (i * Math.PI * 2) / rays;
    const cx = Math.cos(a);
    const cy = Math.sin(a);
    line(s, x + cx * from, y + cy * from, x + cx * to, y + cy * to, inks[i % inks.length]);
  }
}

/** A circle lying on the ground, two pixels thick up close. */
function ring(s: Screen, cam: CameraState, ground: Ground, x: number, y: number, r: number, ink: number): void {
  const N = 40;
  let last: Spot | null = null;
  for (let i = 0; i <= N; i++) {
    const a = (i / N) * Math.PI * 2;
    const p = spot(cam, x + Math.cos(a) * r, y + Math.sin(a) * r, 0, ground);
    if (p && last && Math.abs(p.x - last.x) < 200) {
      if (s.veil > 0) s.veil = p.z;
      line(s, last.x, last.y, p.x, p.y, ink);
      if (p.scale > 1.2) line(s, last.x, last.y + 1, p.x, p.y + 1, ink);
    }
    last = p;
  }
}

const FLAME = [R, BR, Y, BY, BW];
/** Fire with the light taken out of it: brightest at the edge, and nothing at the heart. */
const DARK_FLAME = [BM, M, B, K, K];
interface Puff { x: number; y: number; r: number; heat: number }
const HEAT = new Float32Array(SCREEN_W * HUD_TOP);

/**
 * Fire: every puff adds its heat to the same picture, and the picture is
 * coloured by how hot it came out. So a jet is one body with a white heart and
 * a torn red edge, and not a string of balls.
 */
function blaze(s: Screen, puffs: readonly Puff[], t: number, inks: readonly number[] = FLAME): void {
  if (puffs.length === 0) return;
  HEAT.fill(0);
  let top = HUD_TOP;
  let low = 0;
  for (const p of puffs) {
    // Taller than it is wide, and reaching further up than down.
    const x0 = Math.max(0, Math.floor(p.x - p.r));
    const x1 = Math.min(SCREEN_W - 1, Math.ceil(p.x + p.r));
    const y0 = Math.max(0, Math.floor(p.y - p.r * 1.7));
    const y1 = Math.min(HUD_TOP - 1, Math.ceil(p.y + p.r));
    top = Math.min(top, y0);
    low = Math.max(low, y1);
    for (let y = y0; y <= y1; y++) {
      const dy = (y - p.y) / (y < p.y ? p.r * 1.7 : p.r);
      for (let x = x0; x <= x1; x++) {
        const dx = (x - p.x) / p.r;
        const near = 1 - dx * dx - dy * dy;
        if (near > 0) HEAT[y * SCREEN_W + x] += near * near * p.heat;
      }
    }
  }
  const rise = Math.floor(t * 70);
  for (let y = top; y <= low; y++) {
    for (let x = 0; x < SCREEN_W; x++) {
      const raw = HEAT[y * SCREEN_W + x];
      if (raw < 0.12) continue;
      // Torn by something climbing through it, in tongues two pixels wide.
      const a = hash((x + ((y + rise) >> 3)) >> 2, (y + rise) >> 3) % 100;
      const b = hash(x >> 1, (y + rise * 2) >> 2) % 100;
      const h = raw * (0.55 + a * 0.006 + b * 0.004);
      if (h > 0.2) s.px(x, y, inks[h > 2.3 ? 4 : h > 1.15 ? 3 : h > 0.62 ? 2 : h > 0.34 ? 1 : 0]);
    }
  }
}

/** The jet from its jaws to wherever the end of it has reached, and the ground alight there. */
function fireJobs(cam: CameraState, w: NonNullable<FightView["wyrm"]>, t: number, ground: Ground): SpriteDraw[] {
  if (w.mood !== "breathing") return [];
  const { fx, fy } = forward(cam.yaw);
  // It is drawn facing the eye, so its jaws are to the left of its feet from
  // wherever it is seen.
  const big = WYRM.height / 72;
  const jawX = w.x - fy * 20 * big;
  const jawY = w.y + fx * 20 * big;
  const puffs: Puff[] = [];
  const add = (x: number, y: number, h: number, r: number, heat: number) => {
    const p = spot(cam, x, y, h, ground);
    if (p) puffs.push({ x: p.x, y: p.y, r: Math.max(2, Math.min(30, r * p.scale)), heat });
  };
  for (let i = 0; i < 40; i++) {
    const u = (i / 40 + t * 1.5) % 1;
    const wild = (hash(i, 31) % 100) / 50 - 1;
    const sway = (Math.sin(t * 13 + i * 1.7) * 5 + wild * 7) * u;
    add(
      jawX + (w.tipX - jawX) * u + fy * sway,
      jawY + (w.tipY - jawY) * u - fx * sway,
      50 * big * (1 - u) ** 1.25 + 7 + wild * 4 * u,
      6 + 10 * u,
      0.85 - u * 0.35,
    );
  }
  for (let i = 0; i < 10; i++) {
    const a = i * 2.4;
    const out = 4 + (hash(i, 33) % 13);
    const up = (t * 2.2 + i / 10) % 1;
    add(w.tipX + Math.cos(a) * out, w.tipY + Math.sin(a) * out, up * 20, 7 * (1 - up * 0.6), 0.75 * (1 - up));
  }
  const from = spot(cam, w.x, w.y, 0, ground);
  const to = spot(cam, w.tipX, w.tipY, 0, ground);
  return [{ z: Math.min(from?.z ?? 11, to?.z ?? 11) - 3, paint: (s) => blaze(s, puffs, t) }];
}

/** Fire on the mage, over the robe. */
export function drawBurning(s: Screen, x: number, t: number): void {
  const puffs: Puff[] = [];
  for (let i = 0; i < 14; i++) {
    const up = (t * 2.6 + i / 14) % 1;
    const at = ((hash(i, 41) % 100) / 50 - 1) * 24 * (1 - up * 0.6);
    puffs.push({ x: x + at + Math.sin(t * 17 + i) * 2, y: HUD_TOP - 4 - up * (44 + (hash(i, 42) % 26)), r: 11 * (1 - up * 0.55), heat: 0.75 * (1 - up * 0.7) });
  }
  blaze(s, puffs, t + 3);
}

/**
 * The blast: a wall of fire going out over the ground, and the ground lit
 * behind it. It is painted in two halves, so that what stands inside it is in
 * front of the far one and behind the near.
 */
function waveJobs(cam: CameraState, w: Ring, t: number, ground: Ground): SpriteDraw[] {
  const spent = w.out / w.reach;
  const near: Puff[] = [];
  const far: Puff[] = [];
  const mid = spot(cam, w.x, w.y, 0, ground);
  // More of them as it widens, or it comes apart into a ring of balls.
  const N = Math.round(40 + w.out * 0.75);
  for (let i = 0; i < N; i++) {
    const a = (i / N) * Math.PI * 2;
    const wild = (hash(i, 51) % 100) / 100;
    for (let j = 0; j < 2; j++) {
      const out = Math.max(3, w.out - j * 13 + wild * 7);
      const p = spot(cam, w.x + Math.cos(a) * out, w.y + Math.sin(a) * out, 3 + wild * 9 + (j ? 0 : 6), ground);
      if (!p || p.x < -40 || p.x > SCREEN_W + 40) continue;
      const puff = { x: p.x, y: p.y, r: Math.max(3, Math.min(34, (j ? 9 : 13) * p.scale)), heat: (j ? 0.75 : 1.15) * (1 - spent * 0.55) };
      (p.z > (mid?.z ?? 0) ? far : near).push(puff);
    }
  }
  const z = mid?.z ?? 30;
  return [
    {
      z: z + w.out * 0.72,
      paint: (s) => {
        ring(s, cam, ground, w.x, w.y, w.out * 0.8, BR);
        ring(s, cam, ground, w.x, w.y, w.out * 0.6, R);
        blaze(s, far, t);
      },
    },
    { z: Math.max(11, z - w.out * 0.72), paint: (s) => blaze(s, near, t + 1) },
  ];
}

/** A rock turning over on its way to where it was thrown, or fire falling out of the sky, and the ring it will land in. */
function fallJobs(cam: CameraState, f: Fall, t: number, all: Ground): SpriteDraw[] {
  const on = level(all, f.z);
  const p = Math.min(1, f.age / f.lasts);
  const mid = spot(cam, f.x, f.y, 0, on);
  const out: SpriteDraw[] = [];
  const near = f.lasts - f.age < 0.45;
  const beat = Math.floor(t * 16) & 1;
  if (mid) {
    const [rim, core] = f.what === "fire" ? [BM, M] : f.what === "snuffer" ? [BC, C] : [BR, R];
    out.push({
      z: mid.z + f.wide,
      paint: (s) => {
        ring(s, cam, on, f.x, f.y, f.wide, near && beat ? BW : rim);
        ring(s, cam, on, f.x, f.y, Math.max(2, f.wide * p), near ? BY : core);
      },
    });
  }
  if (f.what === "rock") {
    const x = f.fromX + (f.x - f.fromX) * p;
    const y = f.fromY + (f.y - f.fromY) * p;
    const far = Math.hypot(f.x - f.fromX, f.y - f.fromY);
    const up = f.fromZ * (1 - p) + Math.sin(p * Math.PI) * (26 + far * 0.16);
    const at = spot(cam, x, y, up, on);
    const under = spot(cam, x, y, 0, on);
    if (!at) return out;
    out.push({
      z: at.z,
      paint: (s) => {
        const r = Math.max(2, f.wide * 0.4 * at.scale);
        if (under) for (let i = -1; i <= 1; i++) line(s, under.x - r * (0.9 - Math.abs(i) * 0.3), under.y + i, under.x + r * (0.9 - Math.abs(i) * 0.3), under.y + i, K);
        rock(s, at.x, at.y, Math.min(34, r), t * 7);
      },
    });
    return out;
  }
  if (f.what === "snuffer") {
    // Slowly at first, on its chain, and then not slowly.
    const up = f.fromZ * (1 - p ** 2.4);
    const foot = spot(cam, f.x, f.y, up, on);
    const under = spot(cam, f.x, f.y, 0, on);
    if (!foot) return out;
    out.push({
      z: foot.z,
      paint: (s) => {
        if (under) {
          const r = f.wide * (0.4 + p * 0.55) * under.scale;
          for (let i = -Math.ceil(r * 0.2); i <= r * 0.2; i++) {
            const half = r * Math.sqrt(Math.max(0, 1 - (i / (r * 0.2 + 0.5)) ** 2));
            line(s, under.x - half, under.y + i, under.x + half, under.y + i, K);
          }
        }
        snuffer(s, foot.x, foot.y, f.wide * foot.scale);
      },
    });
    return out;
  }
  // It comes down a slant, out of the north, with the dark streaming off it.
  const puffs: Puff[] = [];
  const drop = (1 - p) ** 1.15;
  for (let i = 0; i < 16; i++) {
    const back = i / 16;
    const up = Math.min(1, drop + back * 0.3);
    const at = spot(cam, f.x + (f.fromX - f.x) * up + Math.sin(t * 21 + i) * back * 5, f.y + (f.fromY - f.y) * up, f.fromZ * up, on);
    if (at && at.y > -40) puffs.push({ x: at.x, y: at.y, r: Math.max(2.4, Math.min(30, (13 - back * 8) * at.scale)), heat: 1.5 * (1 - back) + 0.3 });
  }
  const head = spot(cam, f.x + (f.fromX - f.x) * drop, f.y + (f.fromY - f.y) * drop, f.fromZ * drop, on);
  if (head && puffs.length > 0) out.push({ z: head.z, paint: (s) => blaze(s, puffs, t, DARK_FLAME) });
  return out;
}

/** What he puts lamps out with, big enough for her: a brass bell with nothing in it, `r` wide at the mouth, on a chain. */
function snuffer(s: Screen, x: number, y: number, r: number): void {
  const tall = r * 1.9;
  for (let i = tall; i < 150; i += 3) dot(s, x + ((i / 3) & 1), y - i, (i / 3) & 1 ? Y : K);
  for (let i = 0; i <= tall; i++) {
    const q = i / tall;
    const half = r * (q < 0.12 ? 1 : 0.3 + 0.52 * (1 - q) ** 0.7);
    for (let dx = -Math.ceil(half); dx <= half; dx++) {
      const u = dx / half;
      const edge = Math.abs(u) > 1 - 1.4 / half || i > tall - 1.4 || (q > 0.12 && q < 0.12 + 1.6 / tall);
      dot(s, x + dx, y - i, edge ? K : u < -0.55 ? Y : u < -0.2 ? BW : u < 0.25 ? BY : u < 0.62 ? Y : R);
    }
  }
  // The dark in the mouth of it.
  for (let dx = -r * 0.9; dx <= r * 0.9; dx++) dot(s, x + dx, y, K);
}

/** A lump of stone, as seen turning over. */
function rock(s: Screen, x: number, y: number, r: number, turn: number): void {
  for (let dy = -Math.ceil(r); dy <= r; dy++) {
    for (let dx = -Math.ceil(r); dx <= r; dx++) {
      const a = Math.atan2(dy, dx) + turn;
      const edge = r * (0.86 + 0.1 * Math.sin(a * 3) + 0.07 * Math.sin(a * 5 + 1));
      const d = Math.hypot(dx, dy);
      if (d > edge) continue;
      const light = -dx * 0.7 - dy + Math.sin(a * 4) * r * 0.24;
      dot(s, x + dx, y + dy, d > edge - Math.max(1, r * 0.12) ? K : light > r * 0.55 ? BW : light > -r * 0.1 ? W : B);
    }
  }
}

/** What is still burning where it fell. */
function burnJobs(cam: CameraState, b: Burn, t: number, all: Ground): SpriteDraw[] {
  const mid = spot(cam, b.x, b.y, 0, all);
  if (!mid) return [];
  const life = Math.min(1, (t - b.from) * 5) * Math.min(1, (b.until - t) * 1.4);
  const puffs: Puff[] = [];
  for (let i = 0; i < 22; i++) {
    const a = i * 2.4;
    const out = Math.sqrt((i + 0.5) / 22) * b.wide;
    const up = (t * 1.7 + (hash(i, 83) % 100) / 100) % 1;
    const p = spot(cam, b.x + Math.cos(a) * out, b.y + Math.sin(a) * out, up * 20 * (1 - out / b.wide * 0.5), all);
    if (p) puffs.push({ x: p.x, y: p.y, r: Math.max(1.6, Math.min(24, 7 * (1 - up * 0.6) * p.scale * life)), heat: 0.95 * (1 - up) * life + 0.08 });
  }
  return [{ z: mid.z - b.wide * 0.3, paint: (s) => blaze(s, puffs, t + b.from, DARK_FLAME) }];
}

/** A barrel going up: a ball that swells, climbs off the ground and tears apart. */
function ballJobs(cam: CameraState, w: Ring, q: number, t: number, ground: Ground): SpriteDraw[] {
  const mid = spot(cam, w.x, w.y, 0, ground);
  if (!mid) return [];
  const puffs: Puff[] = [];
  const grown = 1 - (1 - Math.min(1, q * 1.9)) ** 3;
  for (let i = 0; i < 26; i++) {
    const a = i * 2.4;
    const out = Math.sqrt((i + 0.5) / 26) * 24 * grown;
    const up = 9 + (hash(i, 57) % 26) * grown + q * (16 + (hash(i, 58) % 22));
    const p = spot(cam, w.x + Math.cos(a) * out, w.y + Math.sin(a) * out * 0.5, up * (1 - (out / 24) * 0.45), ground);
    if (p) puffs.push({ x: p.x, y: p.y, r: Math.max(2, (6 + 7 * grown) * (1 - q * 0.5) * p.scale), heat: 0.62 * (1 - q) ** 0.8 });
  }
  return [
    { z: mid.z + 1, paint: (s) => ring(s, cam, ground, w.x, w.y, w.reach * grown, q < 0.4 ? BY : BR) },
    {
      z: mid.z - 8,
      paint: (s) => {
        blaze(s, puffs, t);
        // Staves and hoops, thrown up and coming down.
        for (let i = 0; i < 9; i++) {
          const a = i * 0.7 + 0.3;
          const far = q * (18 + (hash(i, 59) % 26));
          const p = spot(cam, w.x + Math.cos(a) * far, w.y + Math.sin(a) * far, 6 + Math.sin(Math.PI * Math.min(1, q * 1.15)) * (20 + (hash(i, 60) % 24)), ground);
          if (!p) continue;
          const turn = q * 14 + i;
          const long = 2.6 * p.scale;
          line(s, p.x - Math.cos(turn) * long, p.y - Math.sin(turn) * long, p.x + Math.cos(turn) * long, p.y + Math.sin(turn) * long, i % 3 ? Y : K);
        }
      },
    },
  ];
}

/** Barrels going up under a roof, over whatever else is in the room. */
export function drawBalls(s: Screen, cam: CameraState, waves: readonly Ring[], t: number): void {
  for (const w of waves) {
    if (w.ball) for (const job of ballJobs(cam, w, Math.min(1, w.ball.age / w.ball.lasts), t, FLAT)) job.paint(s);
  }
}

/** Everything that stands in the world, to be sorted in with what else does. */
export function fightJobs(cam: CameraState, v: FightView, t: number, ground: Ground): SpriteDraw[] {
  const jobs: SpriteDraw[] = v.wyrm ? fireJobs(cam, v.wyrm, t, ground) : [];
  for (const w of v.waves) {
    const on = level(ground, w.z);
    jobs.push(...(w.ball ? ballJobs(cam, w, Math.min(1, w.ball.age / w.ball.lasts), t, on) : waveJobs(cam, w, t, on)));
  }
  if (v.cast && SPELLS[v.cast.spell]?.id === "hush" && v.cast.age < 0.6) {
    const { x, y, z, age } = v.cast;
    // It goes out over everything, so it is laid down before any of it.
    jobs.push({
      z: 9999,
      paint: (s) => {
        for (let i = 0; i < 4; i++) {
          const out = (age / 0.6) * HUSH_REACH - i * 16;
          if (out > 2) ring(s, cam, level(ground, z), x, y, out, [BW, BM, BB, B][i]);
        }
      },
    });
  }
  for (const g of v.gains) {
    const at = spot(cam, g.x, g.y, 16 + g.age * 26, level(ground, g.z));
    if (!at) continue;
    const text = `+${g.worth}`;
    const [x, y] = [Math.round(at.x) - (textWidth(text, 1) >> 1), Math.round(at.y)];
    // Nearer than what it came from, or it would be behind the body.
    if (y > 24 && y < HUD_TOP - 8) jobs.push({ z: Math.max(1, at.z - 24), paint: (s) => outlined(s, text, x, y, 1, g.age > GAIN_LASTS - 0.25 ? Y : BY) });
  }
  const beat = Math.floor(t * 16);
  for (const f of v.falls) jobs.push(...fallJobs(cam, f, t, ground));
  for (const b of v.burns) jobs.push(...burnJobs(cam, b, t, ground));

  for (const f of v.foes) {
    if (f.state === "dead") continue;
    const k = KINDS[f.kind];
    const under = level(ground, f.stands);
    const foot = spot(cam, f.x, f.y, 0, under);
    const left = f.warning - f.clock;
    const fixed = f.state === "warn" && left <= fixedFor(f);

    // Where the club and the spider will come down, drawn on the ground. The
    // inner ring closes on the outer as the time runs out.
    const leaps = f.kind === "spider" || f.kind === "gargoyle";
    if (f.kind === "bull" && f.state === "warn") {
      // Which way it is going to run, and it will not be turning.
      for (let i = 1; i <= 4; i++) {
        const [x, y] = [f.x + f.aimX * i * 32, f.y + f.aimY * i * 32];
        const at = spot(cam, x, y, 0, under);
        if (at) jobs.push({ z: at.z + 12, paint: (s) => ring(s, cam, under, x, y, 13, fixed && (beat + i) & 1 ? BW : fixed ? BY : BR) });
      }
    }
    if (f.state === "warn" || (leaps && f.state === "strike")) {
      const falls = f.throws ? { x: f.landX, y: f.landY, r: 24 * f.size ** 0.6 } : f.kind === "orc" || f.kind === "troll"
        ? { x: f.x + f.aimX * SLAM_AHEAD * f.size, y: f.y + f.aimY * SLAM_AHEAD * f.size, r: SLAM_WIDE * f.size }
        : f.kind === "devil" ? { x: f.x + f.aimX * 16, y: f.y + f.aimY * 16, r: 20 } : leaps ? { x: f.landX, y: f.landY, r: (f.kind === "spider" ? 15 : DROP_WIDE) * f.size } : null;
      const at = falls && spot(cam, falls.x, falls.y, 0, under);
      if (falls && at) {
        const full = f.warning + (leaps ? k.strike : 0);
        const p = Math.min(1, (f.clock + (f.state === "strike" ? f.warning : 0)) / full);
        jobs.push({
          z: at.z + falls.r,
          paint: (s) => {
            ring(s, cam, under, falls.x, falls.y, falls.r, fixed && beat & 1 ? BW : BR);
            ring(s, cam, under, falls.x, falls.y, Math.max(2, falls.r * p), fixed ? BY : R);
          },
        });
      }
    }
    if (!foot) continue;
    // What is off the ground has a shadow on it, or there is no telling where it is.
    if (k.flies && f.up > 3) {
      const r = f.height * 0.5 * foot.scale;
      jobs.push({
        z: foot.z + 0.5,
        paint: (s) => {
          const tall = Math.max(1, Math.round(r * 0.2));
          for (let i = -tall; i <= tall; i++) {
            const half = r * Math.sqrt(1 - (i / (tall + 0.5)) ** 2);
            line(s, foot.x - half, foot.y + i, foot.x + half, foot.y + i, K);
          }
        },
      });
    }
    const top = foot.y - (f.height + (f.elevate ?? 0)) * foot.scale;

    if (f.state === "alert" || f.state === "warn") {
      jobs.push({
        z: foot.z - 0.5,
        paint: (s) => {
          // Big enough to read out of the corner of an eye, near or far.
          const tall = foot.scale > 1 ? 9 : 6;
          const w = foot.scale > 1 ? 3 : 2;
          const x = Math.round(foot.x) - 1;
          const y = Math.round(Math.max(3, top - tall - 11));
          const ink = f.state === "alert" ? BY : fixed ? (beat & 1 ? BW : BR) : BR;
          s.rect(x - 1, y - 1, w + 2, tall + w + 3, K);
          s.rect(x, y, w, tall, ink);
          s.rect(x, y + tall + 1, w, w, ink);
          // The moment the aim is fixed: a glint, and the time to go.
          if (fixed && left > fixedFor(f) - 0.12) star(s, x + 1, y + tall + 12, 3, 10, 8, 0, [BW, BY]);
        },
      });
    }

    if (f.id === v.lock && !f.faint) {
      jobs.push({
        z: foot.z - 1,
        paint: (s) => {
          const h = f.height * foot.scale;
          const w = Math.max(7, h * 0.55) + 2;
          const y1 = Math.min(HUD_TOP - 2, foot.y + 1 - (f.elevate ?? 0) * foot.scale);
          const y0 = y1 - h - 3;
          const arm = Math.max(2, Math.round(h * 0.16));
          for (const [sx, x] of [[1, foot.x - w], [-1, foot.x + w]] as const) {
            for (const [sy, y] of [[1, y0], [-1, y1]] as const) {
              line(s, x, y, x + sx * arm, y, BC);
              line(s, x, y, x, y + sy * arm, BC);
            }
          }
        },
      });
    }
  }

  for (const o of v.orbs) {
    const on = level(ground, o.z);
    const p = spot(cam, o.x, o.y, 15, on);
    if (!p) continue;
    const under = spot(cam, o.x, o.y, 0, ground);
    jobs.push({
      z: p.z,
      paint: (s) => {
        const r = Math.max(1.5, 5.4 * p.scale);
        if (under) line(s, under.x - r * 0.7, under.y, under.x + r * 0.7, under.y, K);
        for (let i = 3; i > 0; i--) {
          const back = spot(cam, o.x - o.vx * i * 0.045, o.y - o.vy * i * 0.045, 15, on);
          if (back) disc(s, back.x + Math.sin(t * 30 + i) * r * 0.2, back.y, r * (0.85 - i * 0.18), i === 1 ? BM : M);
        }
        disc(s, p.x, p.y, r, BM);
        disc(s, p.x - r * 0.15, p.y - r * 0.15, r * 0.55, BW);
        star(s, p.x, p.y, r, r * 1.7, 4, t * 9, [M]);
      },
    });
  }

  for (const m of v.marks) {
    const age = t - m.at;
    const low = m.what === "slam" || m.what === "land" || m.what === "fire";
    const on = level(ground, m.z);
    const p = spot(cam, m.x, m.y, low ? 0 : 14, on);
    if (!p || age > 0.55) continue;
    const q = age / 0.55;
    jobs.push({
      z: p.z - 2,
      paint: (s) => {
        if (low) {
          const r = (m.what === "land" ? 15 : SLAM_WIDE) * (m.size ?? 1) * (0.55 + q * 0.8);
          const dark = m.what === "fire";
          ring(s, cam, on, m.x, m.y, r, q < 0.3 ? BW : dark ? BM : q < 0.6 ? W : Y);
          if (q < 0.7) ring(s, cam, on, m.x, m.y, r * 0.7, dark ? M : q < 0.3 ? BY : Y);
          for (let i = 0; i < (m.what === "slam" ? 14 : 7); i++) {
            const a = hash(i, 71) * 0.0063;
            const out = r * (0.7 + (hash(i, 72) % 50) / 100);
            const c = spot(cam, m.x + Math.cos(a) * out, m.y + Math.sin(a) * out, (hash(i, 73) % 16) * Math.sin(Math.PI * q), on);
            if (c) disc(s, c.x, c.y, c.scale * (1 - q) * 1.1, i % 3 ? Y : W);
          }
          return;
        }
        const inks = m.what === "block" ? [BW, BY] : m.what === "vanish" ? [BM, M] : m.what === "held" ? [BW, BM] : [BM, BW];
        const r = (m.what === "block" ? 9 : 13) * p.scale * (0.4 + q * 0.8);
        if (q < 0.75) star(s, p.x, p.y, r * (0.35 + q * 0.6), r, m.what === "block" ? 6 : 10, m.at * 7, inks);
      },
    });
  }
  if (!ground.walls) return jobs;
  return jobs.map(({ z, paint }) => ({
    z,
    paint: (s) => {
      s.veil = Math.min(z, 900);
      paint(s);
      s.veil = 0;
    },
  }));
}

/** What lies on the glass itself, over the world and under the panel. */
export function drawFightGlass(s: Screen, cam: CameraState, v: FightView, t: number): void {
  // Something behind her has begun: it says which side, since she cannot see.
  const { fx, fy } = forward(cam.yaw);
  const coming: { x: number; y: number }[] = v.foes.filter((f) => f.state === "warn");
  if (v.wyrm && v.wyrm.mood !== "drawing") coming.push(v.wyrm);
  for (const f of coming) {
    const dx = f.x - cam.x;
    const dy = f.y - cam.y;
    const ahead = dx * fx + dy * fy;
    const lat = dx * fy - dy * fx;
    if (ahead + 32 > Math.abs(lat) * 0.86) continue;
    const right = lat > 0;
    const on = Math.floor(t * 12) & 1;
    const back = ahead < -Math.abs(lat);
    const y = back ? 118 : 84;
    for (let i = 0; i < 9; i++) {
      const x = right ? 252 - i : 3 + i;
      s.rect(x, y - i, 1, i * 2 + 1, on ? BR : BY);
      if (i === 8) s.rect(x + (right ? -1 : 1), y - i - 1, 1, i * 2 + 3, K);
    }
  }
  if (v.grown && v.fallen === null) {
    const { level: to, age } = v.grown;
    const text = `LEVEL ${to}`;
    const size = age < 0.08 ? 5 : age < 0.16 ? 4 : 3;
    const [x, y] = [128 - (textWidth(text, size) >> 1), 66 - size * 4];
    // Light going out from behind it, and then only the words.
    if (age < 0.7) star(s, 128, 66, 20 + age * 60, 40 + age * 190, 18, age * 0.8, age < 0.25 ? [BW, BY] : [BY, Y]);
    if (age < GROWN_LASTS - 0.5 || Math.floor(t * 12) & 1) outlined(s, text, x, y, size, age < 0.2 ? BW : BY);
  }
  if (v.fallen !== null && v.fallen > 0.9) {
    const text = "YOUR LIGHT GOES OUT";
    drawText(s, text, 128 - (textWidth(text, 1) >> 1), 70, 1, BC);
  }
}

/**
 * Two arms up out of the ground and round her, tighter the longer they have
 * had her; and how near she is to being out of them.
 */
export function drawGrip(s: Screen, x: number, grip: NonNullable<FightView["grip"]>, t: number): void {
  const q = Math.min(1, grip.held / UNDER);
  const shake = Math.sin(t * 40) * grip.wrench * 2;
  for (const side of [-1, 1]) {
    const up = 30 + q * 24;
    const pts: [number, number][] = [[side * 34, 0], [side * (35 - q * 4), -up * 0.6], [side * 24, -up], [side * 5, -up + 7]];
    const at = (k: number): [number, number, number] => {
      const i = Math.min(2, Math.floor(k * 3));
      const f = k * 3 - i;
      return [x + shake + pts[i][0] + (pts[i + 1][0] - pts[i][0]) * f, HUD_TOP + pts[i][1] + (pts[i + 1][1] - pts[i][1]) * f, 6.4 - k * 2.6];
    };
    for (const [grow, ink, off] of [[1.4, K, 0], [0, R, 0], [-2.2, BR, -1.2]] as const) {
      for (let k = 0; k <= 1; k += 0.02) {
        const [px, py, r] = at(k);
        if (r + grow > 0.4) disc(s, px + off, py + off * 0.6, r + grow, ink);
      }
    }
    const [hx, hy] = at(1);
    for (const f of [-1, 0, 1]) {
      line(s, hx, hy + f * 4, hx - side * 9, hy + f * 5 + 3, K);
      line(s, hx, hy + f * 4 - 1, hx - side * 8, hy + f * 5 + 2, BW);
    }
  }
  // A bar over her head, filling as she pulls.
  const [bx, by] = [x - 25, HUD_TOP - 92];
  s.rect(bx - 2, by - 2, 54, 9, K);
  s.rect(bx, by, 50, 5, R);
  s.rect(bx, by, Math.round(50 * Math.min(1, grip.wrench)), 5, Math.floor(t * 10) & 1 ? BW : BC);
}

/** What a scroll does about the mage herself, over the robe. */
export function drawSpells(s: Screen, x: number, tipX: number, tipY: number, v: FightView, t: number): void {
  const c = v.cast;
  const spell = c && SPELLS[c.spell];
  if (v.ward > 0 && (v.ward > 1.4 || Math.floor(t * 9) & 1)) {
    // A globe of light: a bright rim with a glint running round it, thinner
    // rims inside, and two hoops turning so that it is round and not a ring.
    const cy = HUD_TOP - 45;
    const grown = c && spell?.id === "ward" ? Math.min(1, c.age * 5) : 1;
    const rx = 39 * grown;
    const ry = 49 * grown;
    const N = 420;
    for (let i = 0; i < N; i++) {
      const a = (i / N) * Math.PI * 2;
      const lit = Math.cos(a - t * 3.2);
      const cx = Math.cos(a);
      const sy = Math.sin(a);
      dot(s, x + cx * (rx - 2), cy + sy * (ry - 2), B);
      dot(s, x + cx * (rx - 1), cy + sy * (ry - 1), lit > 0.7 ? BW : BB);
      dot(s, x + cx * rx, cy + sy * ry, lit > 0.9 ? BW : BC);
      for (let k = 0; k < 2; k++) {
        const turn = Math.sin(t * 1.5 + (k * Math.PI) / 2);
        if (cx > 0) dot(s, x + cx * rx * turn, cy + sy * ry, k ? BB : B);
      }
    }
    line(s, x - rx * 0.66, cy - ry * 0.56, x - rx * 0.44, cy - ry * 0.76, BW);
    line(s, x - rx * 0.66, cy - ry * 0.52, x - rx * 0.4, cy - ry * 0.76, BW);
  }
  if (!c || !spell) return;
  if (spell.id === "mend" && c.age < 1.1) {
    // Crosses of green light going up all round her.
    for (let i = 0; i < 16; i++) {
      const up = c.age * 1.5 - (hash(i, 61) % 50) / 100;
      if (up <= 0 || up >= 1) continue;
      const px = Math.round(x + ((hash(i, 62) % 100) / 50 - 1) * 30);
      const py = Math.round(HUD_TOP - 6 - up * 84);
      const r = up < 0.7 ? 2 : 1;
      s.rect(px - r, py, r * 2 + 1, 1, up < 0.4 ? BW : BG);
      s.rect(px, py - r, 1, r * 2 + 1, up < 0.4 ? BW : up < 0.75 ? BG : G);
    }
  }
  if (c.age < 0.4) {
    const q = c.age / 0.4;
    star(s, tipX, tipY, 3 + q * 9, 9 + q * 16, 10, c.x, [BW, spellInks(c.spell).ink]);
    if (q < 0.6) disc(s, tipX, tipY, 6 * (1 - q), BW);
  }
}

/**
 * The head of the staff, with lightning gathering in it: sparks drawn in from
 * all round to a ball that grows, arcs leaping off it from half way, and once
 * it is full a star that beats, which is the time to let go.
 */
export function drawCharge(s: Screen, x: number, y: number, charge: number, t: number, [dim, bright]: readonly [number, number]): void {
  if (charge <= 0) return;
  const beat = Math.floor(t * 24);
  const r = 2 + charge * 6.5;
  for (let i = 0; i < 5 + Math.round(charge * 9); i++) {
    const p = 1 - ((t * (1.6 + charge * 1.6) + i * 0.137) % 1);
    const a = i * 2.4 + t * 1.6;
    const out = r + p * (12 + charge * 12);
    const px = x + Math.cos(a) * out;
    const py = y + Math.sin(a) * out;
    line(s, px, py, px + Math.cos(a) * p * 3, py + Math.sin(a) * p * 3, i & 1 ? bright : dim);
  }
  if (charge > 0.45) {
    for (let i = 0; i < Math.floor(charge * 5); i++) {
      const a = (hash(beat >> 1, 91 + i) % 628) / 100;
      const far = r + 5 + (hash(beat >> 1, 97 + i) % 10) * charge;
      const bend = a + ((hash(beat >> 1, 101 + i) % 10) - 5) * 0.09;
      const mx = x + Math.cos(bend) * (r + far) * 0.5;
      const my = y + Math.sin(bend) * (r + far) * 0.5;
      line(s, x + Math.cos(a) * r, y + Math.sin(a) * r, mx, my, BW);
      line(s, mx, my, x + Math.cos(a) * far, y + Math.sin(a) * far, bright);
    }
  }
  if (charge >= 1) star(s, x, y, r, r + (beat & 2 ? 14 : 8), 8, t * 3, [BW, bright]);
  disc(s, x, y, r, charge >= 1 && beat & 2 ? BW : bright);
  disc(s, x, y, r * 0.62, BW);
}
