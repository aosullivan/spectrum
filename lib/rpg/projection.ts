// Shared camera and projection. Outdoors and indoors use the SAME numbers —
// that is what makes gliding through the keep gate feel continuous rather
// than like two different games stitched together.

import { glyph, textWidth } from "@/lib/rpg/assets";
import { LOOK, lowSun, sixteenBit } from "@/lib/rpg/look";
import {
  LANDMARK_MAP,
  rimInk,
  rimLit,
  silhouetteMap,
  sunSide,
  woodLight,
  type Leaf,
  type SunSide,
} from "@/lib/rpg/lowsun";
import { gateSprite, type GateKind } from "@/lib/rpg/gates";
import { drawGhost, type Ghost } from "@/lib/rpg/mist";
import { redrawn } from "@/lib/rpg/redrawn";
import type { Odds } from "@/lib/rpg/levels";
import { ODDS_INK } from "@/lib/rpg/text";
import { sculpt, type Stance } from "@/lib/rpg/sculpt";
import { isRock, leafOf, scenerySprite } from "@/lib/rpg/woods";
import { sceneryMap } from "@/lib/rpg/scenery";
import { MIX0, WRAITH0, mixInk } from "@/lib/rpg/sixteen";
import { cellOf, wayRound } from "@/lib/rpg/painted";
import type { Act } from "@/lib/rpg/wraithact";
import { WRAITH_RGB } from "@/lib/rpg/wraith-art.generated";
import { B, BB, BC, BG, BM, BR, BW, BY, C, K, PALETTE_N, PALETTE_RGB, R, RAMP_G0, T, W } from "@/lib/rpg/palette";
import {
  HORIZON,
  HUD_TOP,
  SCREEN_W,
  flippedV,
  type Screen,
  type Sprite,
} from "@/lib/rpg/screen";

/** Distance from eye to projection plane, in pixels. */
export const FOCAL = 110;
/** Eye height above the ground plane, in world units. */
export const CAM_HEIGHT = 26;
/** How far behind the hero the eye sits. */
export const CAM_BACK = 32;
export interface CameraState {
  x: number;
  y: number;
  yaw: number;
  /**
   * Height of the floor under the mage, in world units. Ground level is 0;
   * climbing the keep stair raises it. Because the camera stays level, the
   * horizon line never moves — height simply compresses the ground plane
   * toward it, which is exactly what looking out from a tower looks like.
   */
  elev?: number;
  /**
   * How far to the mage's left the eye stands, in world units. In a fight the
   * view comes over the shoulder: straight behind, the mage covers exactly the
   * thing being faced, and a warning that cannot be seen is no warning.
   */
  aside?: number;
}

/** Unit forward vector for a yaw. +y is north at yaw 0. */
export function forward(yaw: number): { fx: number; fy: number } {
  return { fx: Math.sin(yaw), fy: Math.cos(yaw) };
}

/** Height of the eye above absolute zero, for a camera at `elev`. */
export function eyeHeight(cam: CameraState): number {
  return CAM_HEIGHT + (cam.elev ?? 0);
}

/** The eye sits behind the hero, so the hero is visible in frame. */
export function eyeOf(cam: CameraState): { ex: number; ey: number } {
  const { fx, fy } = forward(cam.yaw);
  const aside = cam.aside ?? 0;
  return { ex: cam.x - fx * CAM_BACK - fy * aside, ey: cam.y - fy * CAM_BACK + fx * aside };
}

/** The screen column the mage stands in. */
export function mageColumn(cam: CameraState): number {
  return Math.round(128 + ((cam.aside ?? 0) * FOCAL) / CAM_BACK);
}

/** Where a thing lies from the mage: how far on, and how far out of line. */
export interface Bearing {
  along: number;
  /** World units outside what counts as straight ahead; 0 is dead on. */
  off: number;
  /** The same from the nearest line anyone would aim down, for choosing between two. */
  line: number;
}

/**
 * How well a thing is lined up, as the player sees it. In a fight the eye
 * stands to the mage's left, so two lines look straight ahead: the middle of
 * the screen, and the column the mage is in. Lined up with either, or anywhere
 * between, is lined up. Judged from the mage's own line alone, nothing near
 * that was put in the middle of the screen could be hit at all.
 */
export function bearingOf(cam: CameraState, fx: number, fy: number, x: number, y: number): Bearing {
  const dx = x - cam.x;
  const dy = y - cam.y;
  const along = dx * fx + dy * fy;
  const lat = dx * fy - dy * fx;
  const aside = cam.aside ?? 0;
  const middle = -aside;
  const over = (aside * Math.max(0, along)) / CAM_BACK;
  return {
    along,
    off: Math.max(0, middle - lat, lat - over),
    line: Math.min(Math.abs(lat - middle), Math.abs(lat), Math.abs(lat - over)),
  };
}

/**
 * How far out of line a shot forgives, for a thing this tall this far off.
 * Kinder with distance, where a hair's turn is a wide miss.
 */
export function forgives(height: number, along: number): number {
  return Math.max(12, height * 0.55, along * 0.15);
}

/**
 * Screen row where a surface at world height `h` sits at depth `z`, seen
 * from an eye `eyeY` above zero. Defaults keep the old ground-level call
 * sites honest: groundRow(z) is still "the floor at your feet".
 */
export function surfaceRow(h: number, z: number, eyeY = CAM_HEIGHT): number {
  return HORIZON + ((eyeY - h) * FOCAL) / z;
}

/** Screen row where the ground plane sits at perpendicular depth `z`. */
export function groundRow(z: number, eyeY = CAM_HEIGHT): number {
  return HORIZON + (eyeY * FOCAL) / z;
}

/** Screen row of a point `h` world units above the ground at depth `z`. */
export function heightRow(h: number, z: number, eyeY = CAM_HEIGHT): number {
  return HORIZON + ((eyeY - h) * FOCAL) / z;
}

/** Every ink but the outline gone white, or gone hot. */
const lightUp = (to: number) => {
  const map = new Uint8Array(PALETTE_N).fill(to);
  map[K] = K;
  return map;
};
/** Held fast: what it was, by its light alone, in violet. */
const frosted = (() => {
  const map = new Uint8Array(PALETTE_N);
  for (let i = 0; i < PALETTE_N; i++) {
    const [r, g, b] = PALETTE_RGB[i];
    const light = r * 0.3 + g * 0.55 + b * 0.15;
    map[i] = i === K || light < 34 ? K : light < 84 ? B : light < 140 ? BB : light < 205 ? BM : BW;
  }
  return map;
})();
const FLASH = { hurt: lightUp(BW), glint: lightUp(BY), held: frosted };
/** The same for what is painted in inks of its own: its three darkest are the outline. */
const onPainted = (to: (light: number) => number) => {
  const map = Uint16Array.from({ length: MIX0 }, (_, i) => i);
  WRAITH_RGB.forEach((hex, i) => {
    const c = parseInt(hex, 16);
    map[WRAITH0 + i] = i < 3 ? WRAITH0 + i : to((c >> 16) * 0.3 + ((c >> 8) & 255) * 0.55 + (c & 255) * 0.15);
  });
  return map;
};
const FLASH_PAINTED = {
  hurt: onPainted(() => BW),
  glint: onPainted(() => BY),
  held: onPainted((l) => (l < 46 ? B : l < 90 ? BB : l < 150 ? BM : BW)),
};
/** How wide a painted figure is for its height, with its cell left out of it. */
const PAINTED_ASPECT = 0.6;

export interface Billboard {
  x: number;
  y: number;
  sprite: Sprite;
  /** World height in units; width follows the sprite's aspect. */
  height: number;
  /** Landmarks keep a minimum on-screen size and never dither. */
  landmark?: boolean;
  /** Part of the land: daylight recolours it by distance (see scenery.ts). */
  scenery?: boolean;
  /** Keep very large actors framed at interaction range. */
  maxScreenHeight?: number;
  /** Detail levels, best first, chosen by on-screen pixel height. */
  lod?: ReadonlyArray<{ minH: number; sprite: Sprite }>;
  /** World units above the floor — how a sconce hangs on a wall. */
  elevate?: number;
  /** Body radius in world units; omitted props can be walked through. */
  solid?: number;
  /** World height of the floor this prop stands on (0 = the ground). */
  stands?: number;
  /** Radius in world units over which this prop throws warm light. */
  light?: number;
  /** A way out: drawn as a real doorway onto where it leads (gates.ts). */
  gate?: GateKind;
  /** Cycled at `fps` when present, for flame flicker and the like. */
  frames?: readonly Sprite[];
  fps?: number;
  /**
   * Stands in a pool of ley-light. Reserved for things you can carry off:
   * the ley marks what it wants moved, which is why people never glow and
   * items always do.
   */
  glow?: boolean;
  /** Within arm's reach — draw it haloed, so "now" is unmistakable. */
  highlight?: boolean;
  /** An attack being drawn back or let go, for figures that can pose. */
  stance?: Stance;
  /** What it is doing, if there is a painted sheet of it: that is drawn, and `sprite` is not. */
  act?: Act;
  /** Lit up all over for a moment: just hurt, or about to strike. */
  flash?: "hurt" | "glint" | "held";
  /** Stopped at this moment: it does not breathe or sway. */
  stopped?: number;
  /** How much of it is there, 0 to 1, for what is not always: what is behind it shows through. */
  there?: number;
  /** Remaining hostile energy, 0..1. Omitted for non-combatants. */
  energy?: number;
  /** Its level, to be written over it. */
  mark?: Mark;
  /**
   * Standing in still water: paint a dimmed, foreshortened, upside-down
   * copy below the foot line. Only meaningful over the pool — a reflection
   * on grass is a stain.
   */
  mirror?: boolean;
}

/** The level of a thing, over its head. */
export interface Mark {
  level: number;
  odds: Odds;
  /** Pixels further up, to be clear of something else that is there. */
  up: number;
}

/**
 * Project billboards against the camera and paint them back-to-front.
 * Shared by the open world and interiors so props behave identically in both.
 */
export interface SpriteDraw {
  z: number;
  paint: (s: Screen) => void;
}

/**
 * Project billboards and return them as depth-tagged paint jobs, so the
 * caller can interleave them with other drawables (building faces) instead
 * of drawing sprites strictly on top.
 */
export function collectBillboards(
  cam: CameraState,
  items: readonly Billboard[],
  t = 0,
  /** Per-column wall distance from the interior raycaster; null outdoors. */
  depth: Float32Array | null = null,
  /** Ground elevation sampler when the relief look is on; null keeps flat. */
  terrain: ((x: number, y: number) => number) | null = null,
): SpriteDraw[] {
  const { fx, fy } = forward(cam.yaw);
  const { ex, ey } = eyeOf(cam);
  const eyeY = eyeHeight(cam) + (terrain ? terrain(cam.x, cam.y) : 0);
  const drawn: {
    z: number;
    screenX: number;
    baseY: number;
    h: number;
    sprite: Sprite;
    /** Modelled scenery, drawn by its own blit. */
    wood: Sprite | null;
    rock: boolean;
    leaf: Leaf;
    /** Already lit and coloured: no silhouette, no recolouring. */
    modelled: boolean;
    landmark?: boolean;
    scenery?: boolean;
    sunSide: SunSide;
    framedAtHud?: boolean;
    glow?: boolean;
    highlight?: boolean;
    there?: number;
    ghost?: Ghost;
    energy?: number;
    mark?: Mark;
    flash?: "hurt" | "glint" | "held";
    mirror?: boolean;
    /** Screen pixels between the foot line and the surface it hovers over. */
    hoverPx?: number;
    /** The cell of its sheet, and how many of its pixels are under its foot and how many tall it stands. */
    painted?: { cell: Sprite; below: number; tall: number; light: number; flat: number };
  }[] = [];
  const doors: SpriteDraw[] = [];

  for (const it of items) {
    const dx = it.x - ex;
    const dy = it.y - ey;
    const z = dx * fx + dy * fy;
    // Anything this close is effectively enveloping the eye; drawing it just
    // smears one sprite over the whole screen.
    if (z < 20) continue;
    // A doorway nearer than the mage is one she has just come through. The eye
    // trails her, so it would otherwise fill the first sight of every room.
    if (it.gate && z < CAM_BACK - 2) continue;
    if (it.gate && lowSun()) {
      doors.push(inWall(it, cam, eyeY, z, depth));
      continue;
    }
    const lat = dx * fy - dy * fx;
    const screenX = 128 + (lat * FOCAL) / z;
    if (screenX < -80 || screenX > SCREEN_W + 80) continue;
    // Every size limit is expressed as a depth the drawing stops closing
    // past, never as a clamp on the height alone. Clamping the height while
    // the foot line kept sliding down the screen was what made near things
    // shrink: the sprite is drawn upward from its feet, so a frozen height
    // over a descending foot drags the crown of a tree *down* as you walk
    // into it. An oak's top fell forty rows over the last twenty-five units
    // of its approach when perspective wanted it to climb a hundred.
    //
    // There is no cap on that height any more, and there cannot be one. With
    // the foot planted where the ground really is, a billboard's crown sits
    // at HORIZON + (eyeY - height) * FOCAL / z; hold `h` at any ceiling and
    // that becomes HORIZON + eyeY * FOCAL / z - ceiling, which *descends* as
    // you close. Capping the height and planting the foot are the same bug
    // seen twice. Freezing the foot as well does keep the shape rigid, but
    // then it stops touching the ground: an oak held from twenty-four units
    // out ends up hovering thirty-nine pixels in the air by the time you
    // reach the trunk, which reads as the tree taking off.
    //
    // So the near plane is the only limit. `z < 20` above is what stops a
    // sprite from swallowing the screen, and it is enough on its own.
    const zFramed =
      it.maxScreenHeight !== undefined ? (it.height * FOCAL) / it.maxScreenHeight : 0;
    const framedAtHud = zFramed > z;
    // Only the framing cap freezes depth, and only ever for the distant keep,
    // where it engages beyond 800 units — out there 1/z is flat enough that
    // the foot moves a tenth of a pixel, so nothing lifts off. Lateral
    // placement stays on the true depth regardless, or a held billboard stops
    // tracking its world position as you strafe past it.
    const zDraw = Math.max(z, zFramed);
    let h = (it.height * FOCAL) / zDraw;
    if (it.landmark) {
      h = Math.max(h, 7);
    } else if (h < 1.5) {
      continue;
    }
    let sprite = it.sprite;
    const side = sunSide(it.x, it.y, ex, ey);
    // The redrawn cast is made to measure: this size, this side, this moment.
    // Each is offset by its own height so a pack does not march in step.
    const figure = it.act ? undefined : redrawn(it.sprite, it.frames !== undefined);
    const wood = it.scenery && lowSun() ? scenerySprite(it.sprite, h, side) : null;
    if (figure) {
      sprite = sculpt(figure, Math.min(h, 200), side, rimInk(), (it.stopped ?? t) + it.height * 1.37, it.stance);
    } else if (it.frames && it.frames.length > 0) {
      const step = Math.floor((it.stopped ?? t) * (it.fps ?? 7)) % it.frames.length;
      sprite = it.frames[step];
    }
    if (it.lod && !figure) {
      for (const level of it.lod) {
        if (h >= level.minH) {
          sprite = level.sprite;
          break;
        }
      }
    }
    // Elevated props hang above the floor — a sconce on a wall, not a lamp
    // standing on the flags. `stands` lifts the whole prop to a storey, so
    // battlements on the roof sit at roof height rather than in the mud.
    // Under the relief look everything also stands on its hillside.
    // Planted on the true depth: whatever else is held, the foot goes where
    // the ground is, or the prop floats.
    const baseY =
      groundRow(zDraw, eyeY) -
      (((it.elevate ?? 0) + (it.stands ?? 0) + (terrain ? terrain(it.x, it.y) : 0)) *
        FOCAL) /
        zDraw;
    drawn.push({
      z,
      screenX,
      baseY,
      h,
      sprite,
      wood,
      rock: isRock(it.sprite),
      leaf: leafOf(it.sprite, it.x, it.y),
      modelled: figure !== undefined,
      ghost: figure?.ghost,
      landmark: it.landmark,
      scenery: it.scenery,
      sunSide: side,
      framedAtHud,
      glow: it.glow,
      highlight: it.highlight,
      there: it.there,
      energy: it.energy,
      mark: it.mark,
      flash: it.flash,
      mirror: it.mirror,
      hoverPx: ((it.elevate ?? 0) * FOCAL) / zDraw,
      painted: it.act && paintedAs(it.act, dx, dy, eyeY / zDraw, it.stopped ?? t),
    });
  }

  // From up a tree or a tower, the foot of anything near on the ground below is
  // far under the picture and must stay there. Held at the bottom of it, a tree
  // is pushed up into the air as she comes towards it. It is let go by degrees
  // as she climbs, or everything about her would drop at once.
  const lowest = HUD_TOP + (terrain ? (cam.elev ?? 0) * 12 : 0);
  // Ordinary props continue below the HUD as the player passes them. A
  // deliberately height-capped actor stays fully framed once the cap is
  // reached; otherwise the HUD hides more of it and creates false shrinkage.
  const footOf = (it: (typeof drawn)[number]) =>
    it.framedAtHud ? Math.max(it.h + 2, Math.min(it.baseY, HUD_TOP)) : Math.min(it.baseY, lowest);
  const widthOf = (it: (typeof drawn)[number]) => it.h * (it.painted ? PAINTED_ASPECT : it.sprite.w / it.sprite.h);
  const standing = drawn.map((it) => {
    const w = widthOf(it);
    const footY = footOf(it);
    // Aerial perspective. Far billboards thin into the dark like the terrain
    // does, and they have to start doing it much nearer than the old eight
    // hundred units: once stone was drawn as solid pale mass rather than as
    // speckle, forty distant sarsens stacked into one white band along the
    // horizon and buried the hills behind it. Halving at 420 and quartering
    // at 900 is what puts air between the moor and its skyline.
    //
    // Landmarks never dissolve: they already swap to low-detail LOD art at
    // range, and a dithered castle reads as noise instead of a destination.
    //
    // With shades on, that distance is spent in value instead: a far tree
    // steps down the leaf ramp, a far sarsen down the stone ramp, and only
    // the last band still thins, so the horizon has air in it without the
    // near-middle distance being eaten into holes. This is the aerial
    // perspective the black-paper rule allows — light taken away, never pale
    // haze laid on, which on unlit glass would bring the far field forward.
    const band = it.z > 1500 ? 3 : it.z > 900 ? 2 : it.z > 420 ? 1 : 0;
    const low = lowSun();
    const inks = it.flash
      ? FLASH[it.flash]
      : it.modelled
      ? null
      : low
      ? it.scenery
        ? silhouetteMap(it.z)
        : it.landmark
          ? LANDMARK_MAP
          : null
      : it.scenery && !it.landmark
        ? sceneryMap(it.sprite, it.z)
        : null;
    const art = low && it.scenery && !it.wood && !it.modelled ? rimLit(it.sprite, it.sunSide) : it.sprite;
    const dither = (it.there ?? 1) < 0.5 ? 1 : it.landmark || inks
      ? 0
      : LOOK.shades
        ? band > 2
          ? 1
          : 0
        : it.z > 900
          ? 2
          : it.z > 420
            ? 1
            : 0;
    const shade = LOOK.shades && !it.landmark ? band : 0;
    return {
      z: it.z,
      paint: (s: Screen) => {
        // The reflection goes down before everything: a flipped copy of the
        // sprite hanging below the water line, foreshortened and broken to
        // a sparse dither so it reads as light on the surface rather than
        // as a second creature. A hovering thing's image starts below the
        // surface by the same (squashed) gap it floats above it.
        if (it.mirror && !it.painted) {
          const squash = 0.55;
          const surfaceY = it.baseY + (it.hoverPx ?? 0);
          const rh = it.h * squash;
          const bottom = surfaceY + ((it.hoverPx ?? 0) + it.h) * squash;
          if (bottom > surfaceY) {
            s.blitScaled(
              flippedV(it.sprite),
              it.screenX,
              bottom,
              w,
              rh,
              2,
              undefined,
              depth,
              it.z,
            );
          }
        }
        // The pool goes down first, so what stands in it occludes it.
        if (it.glow) drawGlow(s, it.screenX, footY, w, t, depth, it.z);
        if (it.highlight) {
          drawHalo(s, it.sprite, it.screenX, footY, w, it.h, depth, it.z);
        }
        if (it.wood) {
          const light = woodLight(it.z, it.rock, it.leaf);
          s.blitLit(it.wood, it.screenX, footY, w, it.h, it.sunSide, light.rim, light.map, depth, it.z);
          return;
        }
        if (it.painted) {
          const { cell, below, tall, light, flat } = it.painted;
          const k = it.h / tall;
          s.blitNearest(
            cell, it.screenX, footY + below * k, cell.w * k, cell.h * k, depth, it.z,
            it.flash ? FLASH_PAINTED[it.flash] : null,
            {
              x: it.screenX, y: footY - it.h * 0.55, footY: footY + (it.hoverPx ?? 0), power: light,
              reach: it.h * 1.5 + 4, poolX: it.h * 2.1 + 4, poolY: (it.h * 2.1 + 4) * flat,
            },
          );
        } else if (it.ghost) {
          drawGhost(s, it.sprite, it.screenX, footY, it.h, it.ghost, it.there ?? 1, t, depth, it.z, it.flash ? FLASH[it.flash] : null);
        } else {
          s.blitScaled(
            art,
            it.screenX,
            footY,
            w,
            it.h,
            dither,
            undefined,
            depth,
            it.z,
            shade,
            inks,
          );
        }
        // Clear of its horns, which it tosses about.
        const over = footY - it.h - 5 - (it.painted ? 2 + it.h * 0.07 : 0);
        if (it.energy !== undefined) drawEnergyBar(s, it.screenX, over, w, it.energy);
        if (it.mark) drawMark(s, it.screenX, over, w, it.mark, it.energy !== undefined);
      },
    };
  });
  return doors.length > 0 ? [...standing, ...doors] : standing;
}

/** The cell of a sheet that shows it from where the eye is, (dx, dy) from it; `slope` is how steeply that looks down. */
function paintedAs(act: Act, dx: number, dy: number, slope: number, t: number) {
  const { cell, sheet } = cellOf(act, wayRound(act.faceX, act.faceY, dx, dy));
  // It burns as a flame does, and never quite evenly.
  const burns = 0.94 + 0.04 * Math.sin(t * 7.3) + 0.02 * Math.sin(t * 17.9);
  return { cell, below: sheet.below, tall: sheet.tall, light: act.light * burns, flat: Math.max(0.16, Math.min(0.5, slope)) };
}

/**
 * A doorway, lying in the wall it is cut through. Everything else that is a
 * picture turns to face you; a door that did so stood out from its wall like a
 * card as soon as you were not square to it. Every way out in the game is in a
 * wall that runs east and west, so the picture is fixed to that plane and
 * each screen column finds its own place across it.
 */
function inWall(
  it: Billboard,
  cam: CameraState,
  eyeY: number,
  z: number,
  depth: Float32Array | null,
): SpriteDraw {
  return {
    z,
    paint: (s) => {
      if (!it.gate) return;
      const { fx, fy } = forward(cam.yaw);
      const { ex, ey } = eyeOf(cam);
      const art = gateSprite(it.gate, (it.height * FOCAL) / z);
      const width = (it.height * art.w) / art.h;
      const foot = (it.elevate ?? 0) + (it.stands ?? 0);
      for (let sx = 0; sx < SCREEN_W; sx++) {
        const k = (sx - 128) / FOCAL;
        const along = fy - fx * k;
        const d = (it.y - ey) / along;
        if (!(d > 4) || (depth && d > depth[sx] + 2)) continue;
        const u = (ex + (fx + fy * k) * d - it.x) / width + 0.5;
        if (u < 0 || u >= 1) continue;
        const col = Math.floor(u * art.w);
        const top = surfaceRow(foot + it.height, d, eyeY);
        const high = (it.height * FOCAL) / d;
        const y1 = Math.min(HUD_TOP - 1, Math.ceil(top + high) - 1);
        for (let sy = Math.max(0, Math.ceil(top)); sy <= y1; sy++) {
          const row = Math.floor(((sy - top) / high) * art.h);
          const ink = art.data[Math.min(art.h - 1, row) * art.w + col];
          if (ink !== T) s.fb[sy * SCREEN_W + sx] = ink;
        }
      }
    },
  };
}

/** How wide the bar is inside its frame, for a thing drawn this wide. */
const barWidth = (spriteWidth: number) => Math.max(8, Math.min(28, Math.round(spriteWidth)));

const LV = "LV";
const MARK_H = 7;
/** Below the compass, and what he is being told under it. */
const MARK_TOP = 50;
/**
 * Over its head; or at the near end of the bar when there is one, as over that
 * is where warnings go; or for what is taller than there is room to write over,
 * beside it, and not across its face.
 */
function drawMark(s: Screen, cx: number, top: number, wide: number, { level, odds, up }: Mark, bar: boolean): void {
  const text = `${LV}${level}`;
  const w = textWidth(text, 1);
  const tall = top < MARK_TOP;
  const beside = cx - wide * 0.4 - w - 2;
  const x = Math.round(tall ? (beside > 4 ? beside : Math.min(252 - w, cx + wide * 0.4 + 2)) : bar ? cx - barWidth(wide) / 2 - 4 - w : cx - w / 2);
  const y = Math.round(tall ? MARK_TOP + 6 : bar ? top : top - up);
  if (x + w < 0 || x > 256 || y >= HUD_TOP - MARK_H + 1) return;
  // Red figures on black cannot be read, so what is far too much for him has a plate of its own.
  const grim = odds === "grim";
  s.rect(x - 1, y - 1, w + 2, MARK_H, grim ? R : K);
  let at = x;
  for (const [i, ch] of [...text].entries()) {
    const art = glyph(ch, grim ? BW : i < LV.length ? W : ODDS_INK[odds]);
    if (!art) continue;
    s.blit(art, at, y, 1);
    at += art.w + 1;
  }
}

function drawEnergyBar(
  s: Screen,
  cx: number,
  top: number,
  spriteWidth: number,
  energy: number,
): void {
  if (top < 1 || top >= HUD_TOP - 5) return;
  const innerW = barWidth(spriteWidth);
  const x = Math.round(cx - innerW / 2) - 1;
  const y = Math.round(top);
  const value = Math.max(0, Math.min(1, energy));
  const fill = Math.round(innerW * value);
  const ink = value > 0.55 ? BG : value > 0.25 ? BY : BR;
  s.rect(x, y, innerW + 2, 5, K);
  s.rect(x, y, innerW + 2, 1, BW);
  s.rect(x, y + 4, innerW + 2, 1, BW);
  s.px(x, y + 2, BW);
  s.px(x + innerW + 1, y + 2, BW);
  if (fill > 0) s.rect(x + 1, y + 1, fill, 3, ink);
}

/**
 * A pool of ley-light on the floor. Dithered rather than solid — a filled
 * cyan blob reads as a painted disc, a dithered one reads as light — and
 * breathing slowly so it is never mistaken for a flagstone.
 */
function drawGlow(
  s: Screen,
  cx: number,
  baseY: number,
  w: number,
  t: number,
  depth: Float32Array | null,
  z: number,
): void {
  const pulse = 1 + Math.sin(t * 2.2) * 0.12;
  const rx = Math.max(3, Math.round(w * 0.7 * pulse));
  const ry = Math.max(2, Math.round(rx * 0.42));
  // A small pool cannot afford to be dithered: half of three pixels is one,
  // and one cyan pixel in front of a dithered wall is indistinguishable from
  // the wall. Close up it dithers, far off it goes solid — the opposite of
  // the distance fade, and the only way it survives the far end of the hall.
  const many = sixteenBit();
  const solid = many || rx <= 7;
  for (let dy = -ry; dy <= ry; dy++) {
    for (let dx = -rx; dx <= rx; dx++) {
      const n = (dx * dx) / (rx * rx) + (dy * dy) / (ry * ry);
      if (n > 1) continue;
      const x = Math.round(cx) + dx;
      const y = Math.round(baseY) + dy;
      if (y < HORIZON || y >= HUD_TOP) continue;
      if (depth && x >= 0 && x < SCREEN_W && depth[x] < z) continue;
      if (!solid && ((x + y) & 1) !== 0) continue;
      s.px(x, y, many ? (n < 0.3 ? C : mixInk(C, RAMP_G0 + 1)) : n < 0.4 ? BC : C);
    }
  }
}

/**
 * The silhouette smeared outward and painted — the cheap way to outline a
 * sprite when you cannot afford a second copy of the art. Two rings, not
 * one: black on the outside, bright white inside it. A lone bright ring is
 * invisible against a near wall (both are bright white) and a lone black one
 * is invisible against the floor, so the pair is what makes "in reach" read
 * everywhere in the room. Billboards draw after the attribute pass, so both
 * rings keep their colour whatever cell they land in.
 */
function drawHalo(
  s: Screen,
  sprite: Sprite,
  cx: number,
  baseY: number,
  w: number,
  h: number,
  depth: Float32Array | null,
  z: number,
): void {
  const ring = [
    [-1, 0],
    [1, 0],
    [0, -1],
    [0, 1],
  ];
  for (const [ox, oy] of ring) {
    s.blitScaled(sprite, cx + ox * 2, baseY + oy * 2, w, h, 0, K, depth, z);
  }
  for (const [ox, oy] of ring) {
    s.blitScaled(sprite, cx + ox, baseY + oy, w, h, 0, BW, depth, z);
  }
}

/** Paint billboards alone, back to front. */
export function drawBillboards(
  s: Screen,
  cam: CameraState,
  items: readonly Billboard[],
  t = 0,
  depth: Float32Array | null = null,
): void {
  const jobs = collectBillboards(cam, items, t, depth);
  jobs.sort((a, b) => b.z - a.z);
  for (const j of jobs) j.paint(s);
}
