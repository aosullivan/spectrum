// The cast: everything alive, modelled in clay (see sculpt.ts).
//
// Each figure is made to be told apart by its outline first and its colour
// second, because at twenty pixels the outline is all there is. Goblins are
// ears, the brute is shoulders, the dead are gaps, the warden is a bow. Units
// are a hundred to the figure's height, feet at the bottom, x from the middle.

import {
  ELF_ARCHER, GARGOYLE, GHOUL, NPC_HERMIT, NPC_SEER, NPC_SHADE, RAVEN, SPIDER, WATER_SPIRIT,
} from "@/lib/rpg/bestiary";
import { SPIRIT_WISP } from "@/lib/rpg/flora";
import { B, BB, BC, BG, BM, BR, BW, BY, C, G, K, M, R, W, Y } from "@/lib/rpg/palette";
import {
  REFERENCE_BRUTE, REFERENCE_DRAGON, REFERENCE_GOBLIN, REFERENCE_WRAITH,
} from "@/lib/rpg/reference-art.generated";
import type { Sprite } from "@/lib/rpg/screen";
import type { Clay, Figure, Material } from "@/lib/rpg/sculpt";
import { VILLAGE_INNKEEPER, VILLAGE_WANDERER } from "@/lib/rpg/village";

const TAU = Math.PI * 2;

const mat = (blend: number, ...inks: number[]): Material => ({ inks, blend });
const BONE = mat(0.35, B, W, W, BW);
const GREY = mat(0.4, K, B, W, W);
const GREEN = mat(0.5, K, G, BG, BG);
const GOBLIN_SKIN = mat(0.45, K, G, BG, BG);
const HIDE = mat(0.45, K, B, BB, BB);
const RED = mat(0.5, K, R, BR);
const LEATHER = mat(0.9, K, K, Y);
const WOOD = mat(0.8, K, Y, Y);
const SKIN = mat(0.5, R, Y, W, BW);
const LINEN = mat(0.4, B, W, BW);
const STEEL = mat(0.25, K, B, W, BW);
const GOLD = mat(0.5, R, Y, BY);
const SPIRIT = mat(0.6, B, C, BC, BW);
const GHOSTLY = mat(0.8, K, C, C, BC);
const SHROUD = mat(0.5, K, K, B, BB);
const SCALE = mat(0.5, K, R, BR, BR);
const BELLY = mat(0.5, R, Y, BY);
const CHITIN = mat(0.4, K, K, B, BB);
const CROW = mat(0.4, K, K, B, BB);
const ROCK = mat(0.4, K, B, W, W);
const WEB = mat(0.5, K, B, B);
const LIGHT: Material = { inks: [C, BC, BW], blend: 0.8, glows: true };

/** A two-legged stride seen from the front: how far each foot is off the ground. */
const stride = (p: number) => {
  const a = Math.sin(p * TAU);
  return { l: Math.max(0, a), r: Math.max(0, -a), sway: a };
};

function leg(c: Clay, x: number, hip: number, foot: number, lift: number, r: number, m: Material, boot: Material): void {
  const y = 96 - lift * 7;
  const knee = (hip + y) / 2;
  c.limb(x, hip, x + foot * 0.6, knee, r, r * 0.85, m);
  c.limb(x + foot * 0.6, knee, x + foot, y - 2, r * 0.85, r * 0.7, m, { fused: true });
  c.ball(x + foot * 1.25, y, r * 1.35, r * 0.75, boot);
}

const goblin: Figure = {
  aspect: 0.98, frames: 8, fps: 9,
  build(c, p, stance) {
    const s = stance ? { l: 0, r: stance === "strike" ? 0.8 : 0, sway: 0 } : stride(p);
    // It sinks before it springs.
    const b = stance ? (stance === "wind" ? 8 : 4) : Math.abs(s.sway) * -2;
    leg(c, -9, 70, -6, s.l, 5, GOBLIN_SKIN, GOBLIN_SKIN);
    leg(c, 9, 70, 6, s.r, 5, GOBLIN_SKIN, GOBLIN_SKIN);
    // The off arm hangs and swings; it is behind the body.
    c.limb(-16, 50 + b, -26, 62 + s.sway * 3, 4.5, 3.8, GOBLIN_SKIN);
    c.limb(-26, 62 + s.sway * 3, -22, 76 + s.sway * 4, 3.8, 3.2, GOBLIN_SKIN, { fused: true });
    c.ball(-22, 78 + s.sway * 4, 4.4, 4, GOBLIN_SKIN);
    c.ball(0, 59 + b, 17, 16, LEATHER);
    c.drape([[62 + b, -15, 15], [78 + b, -14, 14]], LEATHER, { folds: 3, ragged: 2 });
    c.limb(-15, 64 + b, 15, 66 + b, 2.2, 2.2, GOLD);
    // The knife arm, raised; higher to strike, and then straight at you.
    if (stance === "wind") {
      c.limb(16, 48 + b, 34, 44, 4.8, 4, GOBLIN_SKIN).limb(34, 44, 40, 27, 4, 3.4, GOBLIN_SKIN, { fused: true });
      c.plate([[36, 25], [44, 25], [47, -3], [38, 5]], STEEL, 1);
      c.ball(40, 26, 4.8, 4.4, GOBLIN_SKIN);
    } else if (stance === "strike") {
      c.limb(16, 50 + b, 27, 62, 5, 5, GOBLIN_SKIN).limb(27, 62, 17, 73, 5, 5.4, GOBLIN_SKIN, { fused: true });
      c.plate([[10, 74], [22, 72], [18, 99], [8, 92]], STEEL, 1);
      c.ball(16, 73, 6, 5.4, GOBLIN_SKIN);
    } else c.limb(16, 48 + b, 29, 54 - s.sway * 3, 4.8, 4, GOBLIN_SKIN);
    if (!stance) c.limb(29, 54 - s.sway * 3, 34, 40 - s.sway * 4, 4, 3.4, GOBLIN_SKIN, { fused: true });
    if (!stance) c.plate([[32, 37 - s.sway * 4], [37, 37 - s.sway * 4], [41, 8 - s.sway * 4], [35, 16 - s.sway * 4]], STEEL, 0.8);
    if (!stance) c.ball(34, 38 - s.sway * 4, 4.6, 4, GOBLIN_SKIN);
    // Ears first, so the skull sits over their roots.
    c.plate([[-12, 22 + b], [-46, 10 + b], [-36, 25 + b], [-13, 34 + b]], GOBLIN_SKIN, 0.55);
    c.plate([[12, 22 + b], [46, 12 + b], [35, 27 + b], [13, 34 + b]], GOBLIN_SKIN, 0.55);
    c.cut(-15, 27 + b, -36, 16 + b, G).cut(15, 27 + b, 35, 18 + b, G);
    c.ball(0, 27 + b, 18, 16, GOBLIN_SKIN);
    c.ball(0, 38 + b, 12, 7, GOBLIN_SKIN, { fused: true });
    c.cut(-14, 22 + b, -3, 26 + b).cut(14, 22 + b, 3, 26 + b);
    c.spot(-7, 27 + b, 3, BY).spot(7, 27 + b, 3, BY);
    c.spot(-6, 27.5 + b, 1, K).spot(6, 27.5 + b, 1, K);
    c.limb(0, 28 + b, 1, 36 + b, 2.4, 3.6, GOBLIN_SKIN);
    c.cut(-9, 41 + b, 9, 41 + b);
    c.spot(-5, 42 + b, 1.1, BW).spot(5, 42 + b, 1.1, BW);
  },
};

const brute: Figure = {
  aspect: 1.02, frames: 8, fps: 6,
  build(c, p, stance) {
    const s = stance ? { l: 0, r: 0, sway: 0 } : stride(p);
    const b = stance ? (stance === "wind" ? 9 : 12) : Math.abs(s.sway) * -1.5;
    const sw = s.sway * 1.5;
    leg(c, -13, 72, -4, s.l * 0.7, 8, HIDE, HIDE);
    leg(c, 13, 72, 4, s.r * 0.7, 8, HIDE, HIDE);
    // Club, resting back over the shoulder.
    if (!stance) c.limb(30, 50 + b, 42, 6 + b, 3, 8.5, WOOD, { folds: 2 });
    if (!stance) c.spot(37, 10 + b, 1.4, BW).spot(45, 13 + b, 1.4, BW).spot(42, 3 + b, 1.4, BW);
    c.ball(sw * 0.4, 50 + b, 25, 25, HIDE);
    c.ball(sw * 0.4, 58 + b, 17, 15, HIDE, { lift: 0.14, fused: true });
    c.drape([[70 + b, -21, 21], [75 + b, -20, 20], [88 + b, -13, 13]], RED, { folds: 4, ragged: 2.5 });
    c.limb(-21, 70 + b, 21, 70 + b, 3, 3, LEATHER);
    c.ball(0, 70 + b, 4.4, 4.4, GOLD);
    if (stance === "wind") {
      // Both hands, and the club across the top of everything.
      for (const d of [-1, 1]) {
        c.limb(d * 24, 38 + b, d * 38, 30, 10, 8, HIDE).limb(d * 38, 30, d * 25, 11, 8, 6.5, HIDE, { fused: true });
      }
      c.limb(-30, 9, 40, 8, 3.4, 9.5, WOOD, { folds: 2, lift: 0.2 });
      c.spot(33, 3, 1.6, BW).spot(41, 4, 1.6, BW).spot(37, 13, 1.6, BW);
      for (const d of [-1, 1]) c.ball(d * 19 - 6, 10, 7, 6.5, HIDE);
    } else if (stance !== "strike") {
      c.limb(-24, 36 + b, -36, 56 - sw, 10, 7.5, HIDE);
      c.limb(-36, 56 - sw, -33, 74 - sw * 2, 7.5, 6.5, HIDE, { fused: true });
      c.ball(-33, 78 - sw * 2, 8, 7, HIDE);
      c.limb(24, 36 + b, 36, 53 + sw, 10, 7.5, HIDE);
      c.limb(36, 53 + sw, 32, 47 + b, 7.5, 6.5, HIDE, { fused: true });
      c.ball(31, 48 + b, 7, 7, HIDE);
    }
    c.ball(-22, 33 + b, 11, 9, LEATHER, { lift: 0.1 });
    c.spot(-26, 29 + b, 1.6, BW).spot(-18, 28 + b, 1.6, BW);
    // Head set low between the shoulders, jaw out.
    c.ball(0, 25 + b, 12, 12, HIDE);
    c.ball(0, 33 + b, 12, 8, HIDE, { lift: 0.05 });
    c.limb(-12, 19 + b, -20, 9 + b, 3, 1, BONE).limb(12, 19 + b, 20, 9 + b, 3, 1, BONE);
    c.limb(-9, 22 + b, 9, 22 + b, 2.4, 2.4, HIDE, { lift: -0.35 });
    c.spot(-5, 25 + b, 1.7, BR).spot(5, 25 + b, 1.7, BR);
    c.cut(-9, 33 + b, 9, 33 + b);
    c.limb(-7, 34 + b, -8, 27 + b, 2, 0.8, BONE).limb(7, 34 + b, 8, 27 + b, 2, 0.8, BONE);
    if (stance === "strike") {
      // Down, in front of all of it.
      for (const d of [-1, 1]) c.limb(d * 26, 46, d * 7, 66, 10, 7.5, HIDE);
      c.limb(0, 62, 0, 88, 4, 12, WOOD, { folds: 2, lift: 0.25 });
      c.spot(-6, 86, 1.8, BW).spot(6, 84, 1.8, BW).spot(0, 93, 1.8, BW);
      c.ball(-3, 64, 7, 6, HIDE).ball(4, 70, 7, 6, HIDE);
    }
  },
};

const skeleton: Figure = {
  aspect: 0.86, frames: 8, fps: 7,
  build(c, p, stance) {
    const s = stance ? { l: 0, r: stance === "strike" ? 0.6 : 0, sway: 0 } : stride(p);
    const b = stance ? 5 : Math.abs(s.sway) * -1.5;
    // The shield drops when the sword goes up: that is the opening.
    const drop = stance ? 22 : 0;
    const bone = (ax: number, ay: number, bx: number, by: number, r = 2.2) => {
      c.limb(ax, ay, bx, by, r, r * 0.85, BONE);
      c.ball(bx, by, r * 1.35, r * 1.35, BONE, { fused: true });
    };
    for (const [d, lift] of [[-1, s.l], [1, s.r]] as const) {
      const y = 95 - lift * 8;
      bone(d * 7, 60 + b, d * 10, 78 - lift * 4, 2.8);
      bone(d * 10, 78 - lift * 4, d * 9, y, 2.3);
      c.limb(d * 9, y + 1, d * 17, y + 2, 2.4, 1.6, BONE);
    }
    // Shield arm, with what is left of a round shield.
    bone(-14, 32 + b, -23, 45 + b);
    c.ball(-25, 50 + b + drop, 13, 15 - drop * 0.3, RED);
    c.ball(-25, 50 + b + drop, 4, 4.5, STEEL);
    if (!stance) c.plate([[-39, 40 + b], [-28, 46 + b], [-37, 52 + b]], mat(0, K), 0, { fused: true });
    // Spine and the ribs standing off it, with nothing between them.
    c.limb(0, 26 + b, 0, 58 + b, 2.4, 2.4, BONE);
    for (let i = 0; i < 4; i++) {
      const y = 33 + i * 6 + b;
      const w = 13 - i * 1.4;
      c.limb(-w, y + 2, 0, y - 1, 1.7, 2, BONE).limb(w, y + 2, 0, y - 1, 1.7, 2, BONE);
    }
    c.limb(-14, 30 + b, 14, 30 + b, 2.4, 2.4, BONE);
    c.ball(0, 59 + b, 10, 5, BONE);
    c.spot(-4, 59 + b, 1.8, K).spot(4, 59 + b, 1.8, K);
    // Sword arm.
    if (stance === "wind") {
      bone(14, 31 + b, 31, 27);
      bone(31, 27, 30, 9);
      c.plate([[29, 9], [29, 3], [-31, 0], [-26, 6]], STEEL, 1);
      c.limb(28, 0, 27, 13, 1.6, 1.6, GOLD);
    } else if (stance !== "strike") {
      bone(14, 31 + b, 25, 42 - s.sway * 2);
      bone(25, 42 - s.sway * 2, 31, 28 - s.sway * 3);
      c.plate([[29, 24 - s.sway * 3], [33, 24 - s.sway * 3], [40, -4], [33, 2]], STEEL, 0.85);
      c.limb(25, 25 - s.sway * 3, 37, 27 - s.sway * 3, 1.5, 1.5, GOLD);
    }
    c.ball(0, 13 + b, 11.5, 11, BONE);
    c.drape([[18 + b, -8, 8], [27 + b, -6, 6]], BONE);
    c.spot(-4.6, 14 + b, 3.3, K).spot(4.6, 14 + b, 3.3, K);
    c.spot(-4.4, 14.4 + b, 1.1, BR).spot(4.4, 14.4 + b, 1.1, BR);
    c.spot(0, 19 + b, 1.2, K);
    for (const x of [-4, -1.4, 1.4, 4]) c.cut(x, 22 + b, x, 25 + b);
    if (stance === "strike") {
      bone(14, 31 + b, 20, 50);
      bone(20, 50, 4, 58);
      c.plate([[6, 54], [6, 61], [-42, 72], [-34, 62]], STEEL, 1);
      c.limb(4, 51, 7, 65, 1.6, 1.6, GOLD);
    }
  },
};

const spider: Figure = {
  aspect: 1.75, frames: 6, fps: 11,
  build(c, p, stance) {
    // Down on its legs to spring, and all legs when it has sprung.
    const bob = stance ? (stance === "wind" ? 17 : -8) : Math.sin(p * TAU * 2) * 1.5;
    // Four legs a side. The knees stand higher than the back, and that peak
    // is what says spider when nothing else survives.
    for (const d of [-1, 1]) {
      for (let i = 0; i < 4; i++) {
        const step = Math.sin(p * TAU + i * 2.2 + (d > 0 ? 1.6 : 0));
        const reach = [34, 56, 66, 58][i];
        const foot = stance === "strike" ? [88, 76, 56, 34][i] : [97, 97, 90, 78][i] - (stance ? 0 : Math.max(0, step) * 9);
        const kx = d * reach * 0.62;
        const ky = [40, 22, 10, 14][i] + (stance === "wind" ? 0 : bob);
        c.limb(d * 12, 58 + bob, kx, ky, 4.4, 3.4, CHITIN, { lift: 0.12 });
        c.limb(kx, ky, d * (reach + 12), foot, 3.4, 1.4, CHITIN, { lift: 0.12 });
        c.ball(kx, ky, 4, 4, RED, { fused: true });
      }
    }
    c.ball(0, 46 + bob, 27, 25, CHITIN, { lift: 0.08 });
    c.ball(-6, 34 + bob, 4.5, 3.5, RED, { fused: true }).ball(6, 34 + bob, 4.5, 3.5, RED, { fused: true });
    c.ball(0, 43 + bob, 5, 6, RED, { fused: true });
    c.ball(0, 68 + bob, 17, 13, CHITIN, { lift: 0.14 });
    c.limb(-6, 76 + bob, -8, 88 + bob, 3.6, 1.2, BONE).limb(6, 76 + bob, 8, 88 + bob, 3.6, 1.2, BONE);
    c.spot(-5, 67 + bob, 3.2, BR).spot(5, 67 + bob, 3.2, BR);
    c.spot(-11, 64 + bob, 2, BR).spot(11, 64 + bob, 2, BR);
    c.spot(-5.6, 66 + bob, 1, BW).spot(4.4, 66 + bob, 1, BW);
  },
};

/**
 * A raven coming at you. At this size a bird is its wings, so they are most of
 * it: broad, fingered at the ends, and never still but when it stoops.
 */
const raven: Figure = {
  aspect: 2.1, frames: 8, fps: 13,
  build(c, p, stance) {
    // How high the wingtips are, 1 up to -1 down.
    const beat = stance === "wind" ? 1.15 : Math.cos(p * TAU);
    const b = stance ? 0 : beat * 5;
    for (const d of [-1, 1]) {
      if (stance === "strike") {
        // Folded back, and all of it going one way.
        c.plate([[d * 8, 40], [d * 44, 8], [d * 58, -2], [d * 50, 22], [d * 30, 52], [d * 10, 64]], CROW, 0.5);
        c.plate([[d * 14, 44], [d * 42, 16], [d * 34, 40], [d * 12, 58]], CROW, 0.85, { fused: true });
        continue;
      }
      const ex = d * 46;
      const ey = 46 - beat * 24 + b;
      const tx = d * (100 - Math.abs(beat) * 12);
      const ty = 48 - beat * 42 + b;
      // Flight feathers first, each its own finger; then the arm over them.
      for (let i = 0; i < 5; i++) {
        const q = i / 4;
        const rx = ex + (tx - ex) * (0.25 + q * 0.6);
        const ry = ey + (ty - ey) * (0.25 + q * 0.6);
        c.limb(rx, ry, rx + d * (4 + q * 12), ry + 25 - q * 15 + beat * 4, 6.5, 2.4, CROW, { lift: -0.1 });
      }
      c.plate([[d * 8, 40 + b], [ex, ey - 5], [ex + d * 8, ey + 23], [d * 10, 68 + b]], CROW, 0.35);
      c.limb(d * 8, 44 + b, ex, ey, 7, 5.5, CROW, { lift: 0.2 });
      c.limb(ex, ey, tx, ty, 5.5, 2.2, CROW, { lift: 0.2, fused: true });
    }
    c.plate([[-9, 62 + b], [9, 62 + b], [15, 90 + b], [0, 84 + b], [-15, 90 + b]], CROW, 0.3);
    c.ball(0, 54 + b, 14, 19, CROW, { lift: 0.08 });
    // Feet out in front when it means it.
    const claw = stance ? 14 : 4;
    for (const d of [-1, 1]) {
      c.limb(d * 6, 68 + b, d * 9, 74 + claw + b, 2, 1.6, GOLD);
      if (stance) for (const k of [-1, 0, 1]) c.limb(d * 9, 74 + claw, d * 9 + k * 5, 82 + claw, 1.6, 0.7, GOLD);
    }
    c.ball(0, 34 + b, 10.5, 10, CROW, { lift: 0.16 });
    c.limb(0, 35 + b, 0, 48 + b, 4.4, 1, GOLD);
    c.spot(-5, 32 + b, 2.4, BR).spot(5, 32 + b, 2.4, BR);
  },
};

/** Stone that flies. On its tower it is only stone, but for the eyes. */
const gargoyle: Figure = {
  aspect: 1.5, frames: 8, fps: 7,
  build(c, p, stance) {
    const sitting = stance === "perch";
    const beat = stance === "wind" ? 1.2 : stance === "strike" ? -0.5 : sitting ? 0.7 : Math.cos(p * TAU);
    const b = stance ? (stance === "strike" ? 6 : sitting ? 9 : 0) : beat * 4;
    for (const d of [-1, 1]) {
      // A bat's wing: one long finger over a web scalloped between the others.
      const sx = d * 14;
      const sy = 34 + b;
      const wx = d * (sitting ? 34 : 44);
      const wy = sitting ? 2 : 24 - beat * 20 + b;
      const tx = d * (sitting ? 42 : 73);
      const ty = sitting ? 62 : 40 - beat * 24 + b;
      const web = (q: number, drop: number): [number, number] => [wx + (tx - wx) * q, wy + (ty - wy) * q + drop];
      c.plate([[sx, sy], [wx, wy], [tx, ty], web(0.72, 20), web(0.55, 34), web(0.2, 30), web(0, 46), [d * 22, 52 + b], [d * 13, 62 + b]], WEB, 0.45, { folds: 1, foldDepth: 0.12 });
      c.limb(wx, wy, ...web(0.55, 33), 2.2, 1, ROCK, { lift: 0.1 });
      c.limb(wx, wy, ...web(0, 45), 2.2, 1, ROCK, { lift: 0.1 });
      c.limb(sx, sy, wx, wy, 4.6, 3.4, ROCK, { lift: 0.15 }).limb(wx, wy, tx, ty, 3.2, 1.2, ROCK, { lift: 0.15, fused: true });
      c.limb(wx, wy, wx + d * 2, wy - 8, 2, 0.7, BONE);
    }
    // Haunches drawn up under it, and out straight when it drops.
    for (const d of [-1, 1]) {
      const down = stance === "strike" ? 97 : sitting ? 97 : 88 + Math.sin(p * TAU + d) * 3;
      c.limb(d * 9, 66 + b, d * 21, 74 + b * 0.5, 9, 7, ROCK).limb(d * 21, 74 + b * 0.5, d * 14, down - 3, 5.5, 4, ROCK, { fused: true });
      for (const k of [-1, 0, 1]) c.limb(d * 14, down - 3, d * 14 + k * 6, down + 2, 2.2, 0.8, BONE);
    }
    c.ball(0, 50 + b, 18, 20, ROCK);
    c.ball(0, 55 + b, 12, 13, ROCK, { lift: 0.14, fused: true });
    for (const d of [-1, 1]) {
      const [hx, hy] = stance === "wind" ? [d * 26, 14] : stance === "strike" ? [d * 22, 80] : sitting ? [d * 8, 82] : [d * 25, 66 + b];
      const [ex, ey] = stance === "wind" ? [d * 30, 34] : [d * 27, 52 + b];
      c.limb(d * 16, 40 + b, ex, ey, 6.5, 5, ROCK).limb(ex, ey, hx, hy, 5, 4.4, ROCK, { fused: true });
      for (const k of [-1, 0, 1]) c.limb(hx, hy, hx + k * 5, hy + (stance === "wind" ? -9 : 9), 2.2, 0.7, BONE);
    }
    c.ball(0, 24 + b, 13, 12, ROCK, { lift: 0.06 });
    for (const d of [-1, 1]) {
      c.limb(d * 8, 15 + b, d * 17, 2 + b, 3.6, 0.9, BONE);
      c.plate([[d * 11, 22 + b], [d * 25, 14 + b], [d * 13, 30 + b]], ROCK, 0.6);
    }
    c.limb(-10, 20 + b, 10, 20 + b, 2.4, 2.4, ROCK, { lift: -0.3 });
    c.spot(-5, 23.5 + b, 2.3, BY).spot(5, 23.5 + b, 2.3, BY);
    c.ball(0, 32 + b, 7.5, 5, ROCK, { lift: 0.1 });
    c.cut(-6, 33 + b, 6, 33 + b);
    c.limb(-4, 33 + b, -4.5, 38 + b, 1.4, 0.5, BONE).limb(4, 33 + b, 4.5, 38 + b, 1.4, 0.5, BONE);
  },
};

/** Boots under a hem, and the small lift that turns gliding into walking. */
function boots(c: Clay, p: number, gap: number): number {
  const s = stride(p);
  c.ball(-gap, 96 - s.l * 4, 5.5, 3.6, LEATHER).ball(gap, 96 - s.r * 4, 5.5, 3.6, LEATHER);
  return Math.abs(s.sway) * -1.2;
}

const warden: Figure = {
  aspect: 0.72, frames: 8, fps: 5,
  build(c, p) {
    const s = stride(p);
    const b = Math.abs(s.sway) * -1.2;
    leg(c, -6, 66, -2, s.l * 0.7, 4.6, LEATHER, LEATHER);
    leg(c, 6, 66, 2, s.r * 0.7, 4.6, LEATHER, LEATHER);
    // Quiver, and the cloak falling behind everything.
    c.drape([[26 + b, -13, 13], [50 + b, -18, 16], [80 + b, -21, 18]], GREEN, { folds: 4, lift: -0.12, ragged: 1.6, phase: s.sway * 0.3 });
    c.limb(11, 42 + b, 19, 17 + b, 3.4, 3.4, LEATHER);
    c.limb(18, 16 + b, 20, 9 + b, 1, 1.6, BONE).limb(21, 17 + b, 24, 11 + b, 1, 1.6, BONE);
    c.drape([[30 + b, -11, 11], [50 + b, -9, 9], [70 + b, -12, 12]], GREEN, { folds: 2, lift: 0.1 });
    c.limb(-9, 51 + b, 9, 51 + b, 2, 2, GOLD);
    // The bow, held clear of the body: a tall curve nobody else carries.
    for (let i = 0; i < 8; i++) {
      const a = -1.25 + (i / 8) * 2.5;
      const q = -1.25 + ((i + 1) / 8) * 2.5;
      const r = 42;
      c.limb(-5 - Math.cos(a) * r + 14, 48 + Math.sin(a) * r + b, -5 - Math.cos(q) * r + 14, 48 + Math.sin(q) * r + b, 1.7, 1.7, WOOD, { lift: 0.3 });
    }
    c.limb(-4, 8 + b, -4 - 0.1, 88 + b, 0.1, 0.1, LINEN);
    c.limb(-11, 33 + b, -22, 44 + b, 4, 3.2, GREEN);
    c.limb(-22, 44 + b, -32, 47 + b, 3, 2.6, LEATHER);
    c.ball(-32, 47 + b, 3, 3, SKIN);
    c.limb(11, 33 + b, 16, 47 + b, 4, 3.2, GREEN);
    c.limb(16, 47 + b, 12, 57 + b, 3, 2.6, LEATHER);
    c.ball(0, 28 + b, 13, 6.5, GREEN);
    // Hood with a face in it.
    c.ball(0, 15 + b, 10.5, 12.5, GREEN);
    c.plate([[-7, 7 + b], [7, 7 + b], [1, -1 + b]], GREEN, 0.7, { fused: true });
    c.ball(0, 17 + b, 6.6, 8.4, SKIN, { lift: 0.08 });
    c.drape([[8 + b, -7, 7], [12 + b, -7, 7]], GREEN, { lift: -0.3 });
    c.spot(-2.8, 16.5 + b, 1.1, K).spot(2.8, 16.5 + b, 1.1, K);
    c.cut(-2, 21.5 + b, 2, 21.5 + b, R);
  },
};

const hermit: Figure = {
  aspect: 0.72, frames: 8, fps: 4,
  build(c, p) {
    const b = boots(c, p, 7);
    const s = stride(p);
    // Staff, crooked at the top, with a lamp hung on it.
    c.limb(26, 98, 25, 20 + b, 1.9, 1.9, WOOD, { lift: 0.25 });
    c.limb(25, 20 + b, 30, 10 + b, 1.9, 1.7, WOOD, { lift: 0.25 }).limb(30, 10 + b, 24, 5 + b, 1.7, 1.3, WOOD, { lift: 0.25 });
    c.ball(24, 11 + b, 3.4, 3.8, { inks: [Y, BY, BW], blend: 0.8, glows: true });
    c.drape([[36 + b, -12, 12], [60 + b, -16, 16], [94 + b, -21, 20]], GREY, { folds: 4, phase: s.sway * 0.25, ragged: 1.4 });
    c.limb(-14, 64 + b, 14, 63 + b, 1.7, 1.7, WOOD, { lift: 0.2 });
    c.limb(3, 64 + b, 5, 76 + b, 1.3, 1.3, WOOD, { lift: 0.2 });
    c.limb(-12, 40 + b, -17, 60 + b, 5.5, 5, GREY);
    c.ball(-15, 64 + b, 3.2, 3.2, SKIN);
    c.limb(12, 40 + b, 24, 50 + b, 5.5, 5.5, GREY);
    c.ball(25.5, 47 + b, 3.4, 3.4, SKIN);
    c.ball(0, 27 + b, 8.5, 9, SKIN);
    c.drape([[27 + b, -8.5, 8.5], [42 + b, -8, 8], [58 + b, -1.5, 2.5]], BONE, { folds: 3, lift: 0.12 });
    c.spot(-3.4, 25.5 + b, 1.2, K).spot(3.4, 25.5 + b, 1.2, K);
    c.ball(0, 28.5 + b, 2, 2.6, SKIN, { lift: 0.1 });
    // Hat: a crown with a bend in it over a brim wider than he is.
    c.plate([[-8, 21 + b], [8, 21 + b], [5, 8 + b], [-7, -1 + b], [-4, 8 + b]], GREY, 0.5, { folds: 1, foldDepth: 0.3 });
    c.ball(0, 20.5 + b, 20, 4.2, GREY, { tilt: -0.06 });
    c.limb(-8, 17.5 + b, 8, 17 + b, 1.3, 1.3, RED);
  },
};

const innkeeper: Figure = {
  aspect: 0.8, frames: 8, fps: 4,
  build(c, p) {
    const s = stride(p);
    const b = Math.abs(s.sway) * -1.2;
    leg(c, -9, 72, -1, s.l * 0.5, 6, LEATHER, LEATHER);
    leg(c, 9, 72, 1, s.r * 0.5, 6, LEATHER, LEATHER);
    c.limb(-17, 40 + b, -26, 54 + b, 6, 5, RED).limb(-26, 54 + b, -18, 64 + b, 4, 3.6, SKIN);
    c.ball(0, 54 + b, 21, 23, RED);
    c.drape([[46 + b, -11, 11], [56 + b, -15, 15], [84 + b, -16, 16]], LINEN, { folds: 3, lift: 0.08 });
    c.limb(-19, 58 + b, 19, 58 + b, 1.2, 1.2, LEATHER);
    c.limb(17, 40 + b, 27, 53 + b, 6, 5, RED).limb(27, 53 + b, 25, 42 + b, 4, 3.6, SKIN);
    // A foaming mug, held up.
    c.drape([[30 + b, 19, 31], [43 + b, 19, 31]], WOOD, { lift: 0.2 });
    c.ball(25, 29 + b, 7, 3.6, LINEN, { lift: 0.4 });
    c.ball(24, 43 + b, 4, 3.4, SKIN);
    c.ball(0, 19 + b, 12, 13, SKIN);
    c.ball(-12, 20 + b, 2.6, 3.4, SKIN).ball(12, 20 + b, 2.6, 3.4, SKIN);
    // Bald on top, whiskers below.
    c.ball(0, 28 + b, 12, 7.5, WOOD, { ragged: 1.2, lift: 0.1 });
    c.spot(0, 25.5 + b, 3, R);
    c.spot(-4.4, 17 + b, 1.4, K).spot(4.4, 17 + b, 1.4, K);
    c.cut(-7, 13.5 + b, -2.5, 14.5 + b).cut(7, 13.5 + b, 2.5, 14.5 + b);
    c.ball(0, 20.5 + b, 2.8, 2.8, SKIN, { lift: 0.16 });
  },
};

const villager: Figure = {
  aspect: 0.72, frames: 8, fps: 5,
  build(c, p) {
    const b = boots(c, p, 6);
    const s = stride(p);
    c.drape([[48 + b, -9, 9], [64 + b, -16, 16], [93 + b, -21, 21]], mat(0.5, K, M, M, W), { folds: 5, phase: s.sway * 0.3 });
    c.drape([[50 + b, -5, 6], [80 + b, -9, 10]], LINEN, { folds: 2, lift: 0.05 });
    c.drape([[32 + b, -10, 10], [50 + b, -8, 8]], LINEN, { folds: 1 });
    // Basket on one arm.
    c.limb(-10, 36 + b, -19, 50 + b, 4.2, 3.6, LINEN);
    c.ball(-22, 62 + b, 10, 7, WOOD, { folds: 4, lift: 0.1 });
    c.ball(-26, 55 + b, 3.4, 3.4, RED).ball(-19, 54.5 + b, 3.4, 3.4, RED).ball(-22, 53 + b, 3, 3, GREEN);
    c.limb(-19, 50 + b, -13, 57 + b, 3, 2.8, SKIN);
    c.limb(10, 36 + b, 16, 52 + s.sway * 2, 4.2, 3.4, LINEN);
    c.limb(16, 52 + s.sway * 2, 17, 63 + s.sway * 3, 2.8, 2.6, SKIN);
    // Shawl, then a headscarf round the face.
    c.drape([[29 + b, -9, 9], [38 + b, -15, 15], [48 + b, -4, 4]], RED, { folds: 3 });
    c.ball(0, 17 + b, 11, 13, RED);
    c.ball(0, 19 + b, 7.4, 9, SKIN, { lift: 0.1 });
    c.drape([[10 + b, -7, 7], [13.5 + b, -7, 7]], WOOD, { lift: 0.1 });
    c.spot(-3, 19 + b, 1.2, K).spot(3, 19 + b, 1.2, K);
    c.cut(-2, 24.5 + b, 2, 24.5 + b, R);
  },
};

const lady: Figure = {
  aspect: 0.72, frames: 10, fps: 6, outline: false,
  build(c, p) {
    const a = p * TAU;
    const sway = Math.sin(a) * 1.4;
    // Hair, streaming as if under water.
    for (let i = 0; i < 6; i++) {
      const w = Math.sin(a + i * 0.9) * 3;
      c.limb(-1, 9 + i, -14 - i * 1.6 + w * 0.4, 22 + i * 4 + w, 4, 2.8, SPIRIT, { lift: -0.12, fused: true });
      c.limb(-14 - i * 1.6 + w * 0.4, 22 + i * 4 + w, -20 - i * 1.4 + w, 38 + i * 5, 2.8, 0.6, SPIRIT, { lift: -0.18, fused: true });
    }
    // The gown is the waterfall: a waist, a hip, and then it is the pool.
    c.drape(
      [[29, -7, 7], [40, -5.5 + sway * 0.3, 5.5 + sway * 0.3], [52, -9 + sway * 0.5, 9 + sway * 0.5], [76, -16 + sway, 16 + sway], [97, -29, 29]],
      SPIRIT, { folds: 5, foldDepth: 0.34, phase: -a, ragged: 1 },
    );
    c.ball(0, 96, 32, 3.4, SPIRIT, { folds: 7, foldDepth: 0.4, phase: a, fused: true });
    c.limb(-7, 30, -13, 43, 2.8, 2.2, SPIRIT, { lift: 0.1 }).limb(-13, 43, -6, 53, 2.2, 1.7, SPIRIT, { lift: 0.1 });
    c.limb(7, 30, 17, 36, 2.8, 2.2, SPIRIT, { lift: 0.14 }).limb(17, 36, 26, 27 + sway, 2.2, 1.6, SPIRIT, { lift: 0.14 });
    c.ball(28, 21 + sway, 4.6 + Math.sin(a * 2) * 0.8, 4.6 + Math.sin(a * 2) * 0.8, LIGHT);
    c.limb(0, 21, 0, 28, 2.4, 3, SPIRIT, { lift: 0.1 });
    c.ball(1, 14, 6.4, 8, mat(0.5, C, BC, BW, BW), { lift: 0.1 });
    c.spot(-1.4, 14.5, 1, B).spot(3.6, 14.5, 1, B).cut(0, 18.4, 2.4, 18.4, C);
    // A crown of three points.
    c.plate([[-6, 8], [-7, 0], [-3, 5], [1, -2], [4, 5], [8.5, 0], [8, 8]], GOLD, 0.8);
  },
};

const wisp: Figure = {
  aspect: 0.8, frames: 8, fps: 9, outline: false,
  build(c, p) {
    const a = p * TAU;
    const HAZE: Material = { inks: [C, C, BC], blend: 1, glows: true };
    for (let i = 0; i < 5; i++) {
      const y = 50 + i * 10;
      c.ball(Math.sin(a + i * 1.1) * (2 + i * 1.7), y, 12 - i * 2.3, 9 - i, HAZE, { lift: -i * 0.06, fused: true });
    }
    c.ball(0, 34, 20 + Math.sin(a) * 1.5, 22 + Math.cos(a) * 1.5, HAZE, { fused: true });
    c.ball(0, 35, 12, 14, LIGHT, { lift: 0.25, fused: true });
    c.spot(Math.cos(a) * 27, 26 + Math.sin(a) * 16, 1.6, BW);
  },
};

const wraith: Figure = {
  aspect: 0.78, frames: 10, fps: 7,
  build(c, p, stance) {
    const a = p * TAU;
    const w = Math.sin(a) * 2;
    // Rags: separate tongues of cloth with night showing between them.
    for (let i = -3; i <= 3; i++) {
      const f = Math.sin(a + i * 1.3) * 3;
      c.limb(i * 5, 60, i * 6.5 + f, 82 + ((i * 7) % 5) + 8 * (1 - Math.abs(i) / 4), 6, 0.6, SHROUD, { lift: i % 2 ? -0.05 : 0.12 });
    }
    c.drape([[24, -13, 13], [40, -19, 19], [66, -20, 20]], SHROUD, { folds: 4, foldDepth: 0.3, phase: a * 0.5 });
    // Arms up round what it is about to throw.
    for (const d of stance ? [-1, 1] : []) {
      const y = stance === "wind" ? 6 : 34;
      c.limb(d * 14, 32, d * 30, 26, 6.5, 6, SHROUD, { lift: 0.08 }).limb(d * 30, 26, d * 23, y + 6, 6.5, 5, SHROUD, { lift: 0.08, fused: true });
      for (let k = -1; k <= 1; k++) c.limb(d * 23, y + 4, d * (15 - k * 2), y + k * 4, 1.7, 0.9, GHOSTLY, { lift: 0.4 });
    }
    for (const d of stance ? [] : [-1, 1]) {
      c.limb(d * 14, 32, d * 27, 42 + d * w, 6.5, 6, SHROUD, { lift: 0.08 });
      c.limb(d * 27, 42 + d * w, d * 32, 31 + d * w, 6.5, 5, SHROUD, { lift: 0.08, fused: true });
      // Long hands, reaching.
      for (let k = -1; k <= 1; k++) {
        c.limb(d * 32, 28 + d * w, d * (33 + k * 3.4), 14 + Math.abs(k) * 3 + d * w, 1.7, 0.8, GHOSTLY, { lift: 0.4 });
      }
    }
    c.ball(0, 18, 14, 17, SHROUD, { lift: 0.08 });
    c.plate([[-9, 6], [6, 3], [11, -1], [4, 9]], SHROUD, 0.5, { fused: true });
    c.ball(0, 20, 8.6, 11.5, mat(0, K, K), { fused: true });
    c.ball(-3.8, 18, 2.6, 1.8, LIGHT, { fused: true, tilt: 0.35 }).ball(3.8, 18, 2.6, 1.8, LIGHT, { fused: true, tilt: -0.35 });
    if (stance === "wind") {
      c.ball(0, 7, 9, 7, { inks: [M, BM, BW], blend: 0.8, glows: true }).ball(0, 6, 4.5, 3.5, { inks: [BW, BW], glows: true }, { fused: true });
    }
  },
};

const shade: Figure = {
  aspect: 0.7, frames: 8, fps: 4, outline: false,
  build(c, p) {
    const a = p * TAU;
    const f = Math.sin(a) * 1.2;
    // He goes out below the waist.
    for (let i = -2; i <= 2; i++) {
      c.limb(i * 4.5, 62, i * 5.5 + Math.sin(a + i) * 2.4, 88 + (i % 2) * 6, 4.6, 0.5, GHOSTLY, { lift: -0.1 });
    }
    c.drape([[34, -13, 13], [50, -10, 10], [68, -14, 14]], GHOSTLY, { folds: 3 });
    c.ball(0, 40, 13, 11, SPIRIT, { lift: -0.1 });
    c.cut(0, 31, 0, 50).cut(-9, 47, 9, 47);
    c.ball(-15, 33, 7, 6, SPIRIT).ball(15, 33, 7, 6, SPIRIT);
    c.limb(-15, 38, -20, 53, 4, 3.4, GHOSTLY, { lift: 0.1 });
    c.limb(15, 36, 25, 26 + f, 4, 3.4, GHOSTLY, { lift: 0.1 }).limb(25, 26 + f, 25, 11 + f, 3.4, 2.8, GHOSTLY, { lift: 0.1 });
    for (let k = -1; k <= 1; k++) c.limb(25, 9 + f, 25 + k * 3.4, 1 + Math.abs(k) + f, 1.5, 1, SPIRIT, { lift: 0.2 });
    // Great helm, with a bite out of the crown.
    c.drape([[8, -9, 9], [22, -10, 10], [31, -7, 7]], SPIRIT);
    c.ball(0, 9, 9, 6, SPIRIT, { fused: true });
    c.plate([[2, 1], [10, 1], [10, 10], [5, 8]], mat(0, K), 0, { fused: true });
    c.limb(-7, 17, 7, 17, 1.6, 1.6, mat(0, K, K));
    c.cut(0, 17, 0, 29);
    c.spot(-3.6, 17, 1.2, BW).spot(3.6, 17, 1.2, BW);
  },
};

const seer: Figure = {
  aspect: 0.9, frames: 8, fps: 5,
  build(c, p) {
    const pulse = Math.sin(p * TAU);
    // Sitting: a wide lap, knees out, the robe pooled round her.
    c.ball(0, 86, 38, 13, mat(0.7, K, Y, Y), { folds: 6 });
    c.ball(-20, 78, 15, 9, mat(0.6, K, Y, BY), { tilt: 0.2 }).ball(20, 78, 15, 9, mat(0.6, K, Y, BY), { tilt: -0.2 });
    c.drape([[38, -13, 13], [60, -16, 16], [80, -20, 20]], mat(0.6, K, Y, BY), { folds: 4 });
    c.limb(-14, 44, -20, 60, 6, 5.4, mat(0.6, K, Y, BY)).limb(-20, 60, -7, 69, 5.4, 4, mat(0.6, K, Y, BY), { fused: true });
    c.limb(14, 44, 20, 60, 6, 5.4, mat(0.6, K, Y, BY)).limb(20, 60, 7, 69, 5.4, 4, mat(0.6, K, Y, BY), { fused: true });
    c.ball(-5, 71, 3.6, 3, SKIN).ball(5, 71, 3.6, 3, SKIN);
    c.ball(0, 63, 7 + pulse * 0.8, 7 + pulse * 0.8, LIGHT, { lift: 0.1 });
    c.drape([[22, -9, 9], [40, -13, 13]], mat(0.4, K, B, W), { folds: 3, lift: -0.1 });
    c.ball(0, 27, 8, 10, SKIN, { lift: 0.05 });
    c.spot(-3.2, 27, 1.1, K).spot(3.2, 27, 1.1, K).cut(-2, 32, 2, 32, R);
    c.plate([[-9, 19], [9, 19], [4, 5], [-1, -1], [-5, 6]], mat(0.6, K, Y, BY), 0.6, { folds: 1, foldDepth: 0.3 });
    c.ball(0, 19, 22, 4, mat(0.6, K, Y, BY));
    c.limb(-9, 16, 9, 16, 1.4, 1.4, mat(0.4, M, M));
  },
};

const wyrm: Figure = {
  aspect: 1.5, frames: 12, fps: 5,
  build(c, p, stance) {
    const a = p * TAU;
    // Struck, it fills its chest and lifts its wings.
    const br = stance === "wind" ? 4 : Math.sin(a) * 1.2;
    const flap = stance === "wind" ? -7 : stance === "strike" ? 5 : Math.sin(a) * 2.5;
    const wing = (x: number, y: number, tips: ReadonlyArray<readonly [number, number]>, light: number) => {
      const skin = mat(0.7, K, R, BR);
      const edge: [number, number][] = [[x, y]];
      tips.forEach(([tx, ty], i) => {
        edge.push([tx, ty + flap]);
        const n = tips[i + 1];
        // Scalloped between the fingers, as skin hangs.
        if (n) edge.push([(tx + n[0]) / 2 * 0.86 + x * 0.14, (ty + n[1]) / 2 * 0.86 + y * 0.14 + flap]);
      });
      c.plate(edge, skin, light, { folds: 1, foldDepth: 0.16 });
      for (const [tx, ty] of tips) c.limb(x, y, tx, ty + flap, 2.2, 0.7, SCALE, { lift: 0.15 });
    };
    // Tail, sweeping round from behind to lie in front of the feet.
    const tail: [number, number, number][] = [[34, 74, 11], [52, 82, 8.5], [64, 90, 6], [52, 95, 4.4], [34, 96, 3], [20, 95, 1.6]];
    wing(14, 44, [[8, 2], [38, -2], [62, 14], [70, 38], [56, 54]], 0.32);
    for (let i = 0; i < tail.length - 1; i++) {
      const [x0, y0, r0] = tail[i];
      const [x1, y1, r1] = tail[i + 1];
      c.limb(x0, y0, x1, y1, r0, r1, SCALE, { fused: i > 0 });
    }
    c.plate([[22, 93], [10, 88], [13, 95], [8, 99], [21, 97]], SCALE, 0.7);
    // Haunch, body, chest.
    c.ball(26, 70, 20, 19, SCALE);
    c.limb(24, 82, 20, 94, 7, 5.5, SCALE);
    c.ball(4, 64 + br * 0.3, 26, 19 + br * 0.4, SCALE, { tilt: 0.12 });
    c.ball(-14, 60, 15, 18 + br * 0.5, SCALE, { fused: true });
    for (const [x, d] of [[-20, -3], [-6, 2]] as const) {
      c.limb(x, 72, x + d, 86, 6.5, 5, SCALE).limb(x + d, 86, x + d - 1, 95, 5, 4.4, SCALE, { fused: true });
      for (let k = -1; k <= 1; k++) c.limb(x + d - 2 + k * 3.6, 95, x + d - 4 + k * 4, 98, 1.8, 0.9, BONE);
    }
    for (let k = -1; k <= 1; k++) c.limb(18 + k * 4, 95, 16 + k * 4.4, 98, 2, 0.9, BONE);
    // Neck: an S of overlapping rounds, pale plates down the throat.
    const neck: [number, number, number][] = stance === "wind"
      ? [[-16, 54, 13], [-22, 42, 11.5], [-22, 31, 10], [-17, 22, 8.4], [-19, 14, 7.4]]
      : stance === "strike"
        ? [[-16, 54, 13], [-24, 45, 11], [-28, 36, 9.4], [-28, 28, 8.4], [-28, 23, 8]]
        : [[-16, 54, 13], [-25, 42, 10.5], [-27, 30, 8.6], [-24, 20, 7.6], [-29, 12, 7]];
    for (let i = 0; i < neck.length - 1; i++) {
      const [x0, y0, r0] = neck[i];
      const [x1, y1, r1] = neck[i + 1];
      c.limb(x0, y0, x1, y1, r0, r1, SCALE, { fused: true });
      c.limb(x0 - r0 * 0.55, y0 + 1, x1 - r1 * 0.55, y1 + 1, r0 * 0.42, r1 * 0.42, BELLY, { fused: true });
      for (let k = 0; k < 3; k++) {
        const t = k / 3;
        const cx = x0 + (x1 - x0) * t - (r0 + (r1 - r0) * t) * 0.55;
        const cy = y0 + (y1 - y0) * t;
        c.cut(cx - 4, cy + 1, cx + 4, cy - 0.5, R);
      }
    }
    // Spines, neck to tail.
    for (const [x, y] of [[-15, 14], [-16, 24], [-17, 34], [-11, 43], [0, 45], [12, 47], [24, 51], [36, 58], [47, 70]] as const) {
      c.plate([[x - 3, y + 4], [x + 4, y - 7], [x + 5, y + 5]], GOLD, 0.6);
    }
    wing(-4, 48, [[-20, -4 + 2], [10, -6 + 4], [36, 10], [46, 34], [30, 58]], 0.62);
    if (stance === "wind") {
      // The fire can be seen coming up its throat before it is let go.
      const lit = { inks: [BR, Y, BY, BW], blend: 0.8, glows: true };
      for (const [x, y, r] of [[-29, 45, 4.6], [-28, 35, 4], [-23, 26, 3.4]] as const) c.ball(x, y, r, r, lit, { fused: true });
      // Head thrown up, jaws wide.
      c.limb(-10, 8, 6, 8, 2.6, 0.8, BONE).limb(-11, 13, 4, 16, 2.4, 0.8, BONE);
      c.ball(-20, 11, 9, 8, SCALE, { tilt: 0.5 });
      c.limb(-25, 8, -38, 0, 6, 3.6, SCALE, { fused: true });
      c.limb(-25, 16, -39, 14, 3.6, 2.2, SCALE, { lift: -0.12 });
      c.plate([[-26, 10], [-39, 3], [-39, 12], [-27, 14]], { inks: [R, BR, BY], glows: true }, 0.9);
      for (const x of [-37, -33, -29]) c.limb(x, 4.5 + (x + 37) * 0.55, x + 0.3, 7.6 + (x + 37) * 0.5, 0.9, 0.4, BONE, { fused: true });
      c.spot(-21, 7.5, 2, BY).spot(-21.6, 7.5, 0.8, K);
      return;
    }
    if (stance === "strike") {
      // Turned full on whoever did it.
      for (const d of [-1, 1]) {
        c.limb(-28 + d * 7, 11, -28 + d * 19, -1, 2.8, 0.8, BONE);
        c.limb(-28 + d * 8, 15, -28 + d * 22, 12, 2.2, 0.7, BONE);
      }
      c.ball(-28, 15, 11, 9.5, SCALE);
      c.ball(-28, 33, 7.5, 4.5, SCALE, { lift: -0.15 });
      c.ball(-28, 26, 7.5, 7.5, { inks: [BR, Y, BY, BW], blend: 0.8, glows: true });
      c.ball(-28, 27, 4.4, 5, { inks: [BW, BW], glows: true }, { fused: true });
      c.ball(-28, 18, 8, 4.6, SCALE, { fused: true, lift: 0.12 });
      for (const x of [-34, -31, -25, -22]) c.limb(x, 21.5, x, 25, 1.1, 0.4, BONE, { fused: true });
      for (const d of [-1, 1]) {
        c.limb(-28 + d * 3.4, 12.6, -28 + d * 9, 9, 1.4, 1.6, SCALE, { lift: 0.2 });
        c.spot(-28 + d * 5.4, 13.6, 1.9, BY).spot(-28 + d * 4.9, 13.8, 0.8, K);
        c.spot(-28 + d * 2.4, 18.6, 0.9, K);
      }
      return;
    }
    // Head, in profile, chin down: old, and listening.
    c.limb(-22, 6, -6, -1, 2.6, 0.8, BONE).limb(-24, 10, -9, 8, 2.4, 0.8, BONE);
    c.ball(-31, 11, 10, 8, SCALE, { tilt: 0.25 });
    c.limb(-36, 13, -51, 19, 6, 3.8, SCALE, { fused: true });
    c.limb(-34, 19, -49, 23, 3.4, 2.2, SCALE, { lift: -0.18 });
    c.cut(-52, 21, -35, 17.5);
    for (const x of [-48, -44, -40]) c.limb(x, 20.5, x - 0.4, 22.6, 0.9, 0.4, BONE, { fused: true });
    c.spot(-51, 16.5, 1, K);
    c.limb(-38, 7.5, -29, 6.5, 1.6, 1.8, SCALE, { lift: 0.2 });
    c.spot(-34.5, 10, 1.9, BY).spot(-34.8, 10, 0.7, K);
  },
};

/** Which figure stands in for which of the older bitmaps. */
const CAST = new Map<Sprite, Figure>([
  [REFERENCE_DRAGON, wyrm],
  [REFERENCE_GOBLIN, goblin],
  [REFERENCE_BRUTE, brute],
  [REFERENCE_WRAITH, wraith],
  [GHOUL, skeleton],
  [SPIDER, spider],
  [RAVEN, raven],
  [GARGOYLE, gargoyle],
  [ELF_ARCHER, warden],
  [NPC_HERMIT, hermit],
  [VILLAGE_INNKEEPER, innkeeper],
  [VILLAGE_WANDERER, villager],
  [WATER_SPIRIT, lady],
  [SPIRIT_WISP, wisp],
  [NPC_SHADE, shade],
  [NPC_SEER, seer],
]);

export function figureFor(spr: Sprite): Figure | undefined {
  return CAST.get(spr);
}

export const CAST_LIST: ReadonlyArray<Figure> = [...CAST.values()];
