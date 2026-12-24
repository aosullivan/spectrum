// The insides of houses: grid-plan rooms drawn with a raycaster, sharing the
// outdoor camera exactly. Under the low sun a room is modelled (parlour.ts);
// what is here is its plan, and how the Spectrum looks draw it: studwork and
// plaster, a boarded floor, and firelight.

import { HEARTH, HEARTH_ALT, WOODPILE } from "@/lib/rpg/hermitage";
import { EXIT_ARCH } from "@/lib/rpg/items";
import { LOOK, lowSun } from "@/lib/rpg/look";
import { drawParlour, type Fittings } from "@/lib/rpg/parlour";
import { B, BW, BY, DIM0, K, W, Y, dimmed, type PaletteTable } from "@/lib/rpg/palette";
import { BARREL, BED, TRESTLE, VILLAGE_WANDERER } from "@/lib/rpg/village";
import type { Actor } from "@/lib/rpg/interact";
import { TORCH_FLAME_ALT, WALL_TORCH } from "@/lib/rpg/props";
import {
  CAM_BACK,
  CAM_HEIGHT,
  FOCAL,
  drawBillboards,
  eyeHeight,
  eyeOf,
  forward,
  groundRow,
  heightRow,
  type Billboard,
  type CameraState,
} from "@/lib/rpg/projection";
import { HORIZON, HUD_TOP, SCREEN_W, Screen, hash, type Sprite } from "@/lib/rpg/screen";

/** World units per grid cell. */
export const CELL = 32;
/** Wall height in world units. */
const WALL_H = 104;
export interface Interior {
  readonly id: string;
  /** People, items and the way out. */
  readonly actors: readonly Actor[];
  /**
   * Row strings: '#' solid, '.' floor, 'X' the way back outdoors. Rows run
   * SOUTH to NORTH, matching the world outside — row 0 is the southern edge,
   * and +y is north indoors exactly as it is on the moor. The keep is entered
   * through its south gate, so row 0 is where the 'X' goes and she walks up
   * the plan on the same bearing she crossed the threshold on. Get this
   * backwards and the compass swings half a turn in the doorway.
   */
  readonly plan: readonly string[];
  /** Props standing in the room, in world units. */
  readonly props: readonly Billboard[];
  /** Height of this room's walls. */
  readonly wallHeight?: number;
  /**
   * The table this room is painted in. Stepping through a doorway is the
   * one place the screen may snap to another palette: the light indoors is
   * genuinely different light, and every room-based Spectrum game cut its
   * colours at the door frame.
   */
  readonly palette?: PaletteTable;
  /** Windows, shelves, a chimney and a rug, where the house is modelled. */
  readonly fittings?: Fittings;
}

/** A prop placed by grid cell rather than raw world units. */
function at(
  cx: number,
  cy: number,
  sprite: Sprite,
  height: number,
  extra: Partial<Billboard> = {},
): Billboard {
  return { x: (cx + 0.5) * CELL, y: (cy + 0.5) * CELL, sprite, height, ...extra };
}

/** Torches breathe: two frames alternating, bracket pixels identical. */
const TORCH_FRAMES = [WALL_TORCH, TORCH_FLAME_ALT];

// ------------------------------------------------------------- the village

/**
 * The inn's common room: five cells by six, the same 160x192 the timber
 * outside encloses, running away from the door with the fire at the far end.
 *
 * There is no ley vein in any of these floors, and the only masonry is the
 * chimney — a cottage is boards and plaster. What makes these rooms different from the
 * keep is that they are LOW. The eye sits at 26 and the ceiling at the eave,
 * so the beams are barely overhead, and that is the whole difference between
 * a hall and a room somebody lives in.
 */
export const INN_INTERIOR: Interior = {
  id: "inn",
  plan: [
    "##X##",
    "#...#",
    "#...#",
    "#...#",
    "#...#",
    "#####",
  ],
  // Trestle down the west side, barrels down the east, and a clear lane up
  // the middle from the door to the fire. The radii matter as much as the
  // positions: these rooms are a third the width of the keep's hall, so a
  // light that reaches a hundred units floods the whole room to one flat
  // yellow field, and a table with a thirteen-unit body across a
  // ninety-six-unit floor leaves no way past it.
  props: [
    at(2, 4.2, HEARTH, 13, {
      frames: [HEARTH, HEARTH_ALT],
      fps: 5,
      solid: 9,
      light: 62,
    }),
    at(1.2, 2.6, TRESTLE, 15, { solid: 10 }),
    at(3.15, 2, BARREL, 17, { solid: 7 }),
    at(3.15, 2.9, BARREL, 17, { solid: 7 }),
    at(0.66, 3.2, WALL_TORCH, 20, {
      elevate: 30,
      frames: TORCH_FRAMES,
      light: 38,
    }),
    at(3.34, 3.2, WALL_TORCH, 20, {
      elevate: 30,
      frames: TORCH_FRAMES,
      light: 38,
    }),
  ],
  actors: [
    {
      ...at(2, 0.55, EXIT_ARCH, 44, { gate: "timber" }),
      id: "inn-exit",
      reach: 46,
      label: "LEAVE THE INN",
      interaction: { kind: "exit" },
    },
  ],
  // Below the 72-unit eave outside: the inn has rooms over the common room,
  // which is why it stands a storey taller than its neighbours.
  wallHeight: 56,
  fittings: {
    hearthX: 80,
    windows: [
      { wall: "west", at: 80 },
      { wall: "east", at: 80 },
      { wall: "south", at: 47 },
      { wall: "south", at: 113 },
    ],
    door: { half: 14, height: 46 },
    shelves: [
      { wall: "north", at: 41, half: 8 },
      { wall: "north", at: 119, half: 8 },
      { wall: "east", at: 144, half: 13 },
    ],
    rug: { x: 80, y: 116, halfX: 15, halfY: 20 },
  },
};

/**
 * The east cottage — the villager's own, and lived in: a fire going, a bed
 * made, a barrel by the wall.
 */
export const EAST_COTTAGE_INTERIOR: Interior = {
  id: "east-cottage",
  plan: [
    "##X##",
    "#...#",
    "#...#",
    "#...#",
    "#####",
  ],
  props: [
    at(2, 3.2, HEARTH, 12, {
      frames: [HEARTH, HEARTH_ALT],
      fps: 5,
      solid: 8,
      light: 54,
    }),
    at(1.25, 1.6, BED, 15, { solid: 9 }),
    at(3.1, 2.6, BARREL, 15, { solid: 7 }),
    at(0.66, 1.95, WALL_TORCH, 18, {
      elevate: 26,
      frames: TORCH_FRAMES,
      light: 32,
    }),
  ],
  actors: [
    {
      ...at(2, 0.55, EXIT_ARCH, 38, { gate: "timber" }),
      id: "east-cottage-exit",
      reach: 44,
      label: "GO BACK OUTSIDE",
      interaction: { kind: "exit" },
    },
  ],
  wallHeight: 44,
  fittings: {
    hearthX: 80,
    windows: [
      { wall: "east", at: 64 },
      { wall: "south", at: 47 },
      { wall: "south", at: 113 },
    ],
    door: { half: 12, height: 38 },
    shelves: [
      { wall: "north", at: 119, half: 8 },
      { wall: "west", at: 112, half: 11 },
    ],
    rug: { x: 84, y: 86, halfX: 14, halfY: 16 },
  },
};

/**
 * The west cottage — the sister's, and she has gone to the grove. Same room,
 * no fire in it. Nothing here is lit but by the windows and the open door, so
 * the room takes the hour's own colour, and the difference between this and next door is the point: one
 * of them has someone in it.
 */
export const WEST_COTTAGE_INTERIOR: Interior = {
  id: "west-cottage",
  plan: [
    "##X##",
    "#...#",
    "#...#",
    "#...#",
    "#####",
  ],
  props: [
    at(2, 3.2, HEARTH, 12, { solid: 8 }),
    at(1.25, 1.6, BED, 15, { solid: 9 }),
    at(3.05, 2.6, WOODPILE, 13, { solid: 7 }),
  ],
  actors: [
    {
      ...at(2, 0.55, EXIT_ARCH, 38, { gate: "timber" }),
      id: "west-cottage-exit",
      reach: 44,
      label: "GO BACK OUTSIDE",
      interaction: { kind: "exit" },
    },
  ],
  wallHeight: 44,
  fittings: {
    hearthX: 80,
    windows: [
      { wall: "east", at: 64 },
      { wall: "west", at: 80 },
      { wall: "south", at: 47 },
      { wall: "south", at: 113 },
    ],
    door: { half: 12, height: 38 },
  },
};

/**
 * The Bell, on the square: a table either side, barrels at the back, and a fire
 * that has not been out in anybody's lifetime.
 */
export const TAVERN_INTERIOR: Interior = {
  id: "tavern",
  plan: [
    "##X##",
    "#...#",
    "#...#",
    "#...#",
    "#####",
  ],
  props: [
    at(2, 3.2, HEARTH, 13, { frames: [HEARTH, HEARTH_ALT], fps: 5, solid: 9, light: 60 }),
    at(1.2, 1.9, TRESTLE, 15, { solid: 9 }),
    at(3.2, 1.75, TRESTLE, 15, { solid: 9 }),
    at(3.2, 3.05, BARREL, 17, { solid: 7 }),
    at(2.82, 3.2, BARREL, 15, { solid: 7 }),
    at(0.66, 2.7, WALL_TORCH, 20, { elevate: 30, frames: TORCH_FRAMES, light: 36 }),
    at(3.34, 2.4, WALL_TORCH, 20, { elevate: 30, frames: TORCH_FRAMES, light: 36 }),
  ],
  actors: [
    {
      ...at(2, 0.55, EXIT_ARCH, 44, { gate: "timber" }),
      id: "tavern-exit",
      reach: 46,
      label: "LEAVE THE TAVERN",
      interaction: { kind: "exit" },
    },
    {
      ...at(1.35, 2.9, VILLAGE_WANDERER, 24),
      id: "landlady",
      reach: 38,
      label: "SPEAK TO THE LANDLADY",
      interaction: {
        kind: "talk",
        name: "THE LANDLADY",
        lines: [
          "THE BELL. BEST ALE BETWEEN THE KEEP AND THE SEA, AND THE ONLY ALE.",
          "THERE IS A MAN DRINKS HERE WHO SWEARS THE BLACK TOWER GOES UP AS FAR AS THE SKY, AND THAT SOMEBODY UP THERE WANTS AN ERRAND RUN. HE WAS SOBER. THAT IS WHAT WORRIED ME.",
        ],
      },
    },
  ],
  wallHeight: 56,
  fittings: {
    hearthX: 80,
    windows: [
      { wall: "west", at: 80 },
      { wall: "east", at: 64 },
      { wall: "south", at: 47 },
      { wall: "south", at: 113 },
    ],
    door: { half: 14, height: 46 },
    shelves: [
      { wall: "north", at: 41, half: 8 },
      { wall: "north", at: 119, half: 8 },
      { wall: "east", at: 112, half: 11 },
    ],
    rug: { x: 80, y: 84, halfX: 13, halfY: 18 },
  },
};

/**
 * Every interior, by the site id a doorway or a stair names. Entering used to
 * be hard-wired — the one `enter` interaction in the game ignored its own
 * `site` field and went to the tower regardless — so adding a second building
 * you could walk into meant this table had to exist.
 */
export const SITES: Readonly<Record<string, Interior>> = {
  inn: INN_INTERIOR,
  "east-cottage": EAST_COTTAGE_INTERIOR,
  "west-cottage": WEST_COTTAGE_INTERIOR,
  tavern: TAVERN_INTERIOR,
};

/** What the panel and the map call the room she is standing in. */
export const SITE_NAMES: Readonly<Record<string, string>> = {
  inn: "THE INN",
  "east-cottage": "EAST COTTAGE",
  "west-cottage": "WEST COTTAGE",
  tavern: "THE BELL",
};

export function cellAt(interior: Interior, cx: number, cy: number): string {
  if (cy < 0 || cy >= interior.plan.length) return "#";
  const row = interior.plan[cy];
  if (cx < 0 || cx >= row.length) return "#";
  return row.charAt(cx);
}

function solid(interior: Interior, cx: number, cy: number): boolean {
  return cellAt(interior, cx, cy) === "#";
}

/** Distance from a point to the first interior wall along `yaw`. */
export function interiorRayRange(
  interior: Interior,
  x: number,
  y: number,
  yaw: number,
  maximum: number,
): number {
  const fx = Math.sin(yaw);
  const fy = Math.cos(yaw);
  for (let distance = 6; distance <= maximum; distance += 3) {
    const wx = x + fx * distance;
    const wy = y + fy * distance;
    if (solid(interior, Math.floor(wx / CELL), Math.floor(wy / CELL))) {
      return Math.max(8, distance - 3);
    }
  }
  return maximum;
}

/** Centre of a cell in world units. */
export function cellCentre(cx: number, cy: number): { x: number; y: number } {
  return { x: (cx + 0.5) * CELL, y: (cy + 0.5) * CELL };
}

/** Where the player stands (and which way they face) on entering. */
export function entryOf(interior: Interior): CameraState {
  const exitRow = interior.plan.findIndex((r) => r.includes("X"));
  const exitCol = interior.plan[exitRow].indexOf("X");
  const { x, y } = cellCentre(exitCol, exitRow);
  // Face up the plan — north, the bearing she was already travelling on when
  // she crossed the threshold — and stand far enough in that the eye, which
  // trails CAM_BACK behind, is already inside the doorway.
  // A house is one small room, and from inside its doorway the jambs hide most
  // of it: there she starts a pace further on, with the eye over the threshold.
  const step = CAM_BACK * 1.55;
  return { x, y: y + step, yaw: 0 };
}

/** True when she is right up against the inside of the door. */
export function atWayOut(interior: Interior, x: number, y: number): boolean {
  return y < CELL + 9 && interior.plan[0].charAt(Math.floor(x / CELL)) === "X";
}

/** Slide a move against the room's walls, keeping a body radius clear. */
export function resolveInteriorMove(
  interior: Interior,
  fromX: number,
  fromY: number,
  toX: number,
  toY: number,
): { x: number; y: number } {
  const R = 8;
  const blocked = (x: number, y: number) => {
    // The way out stands on the threshold of row 0 and is opened, not walked
    // through: past it there is only the back of a picture.
    if (y < CELL + 6) return true;
    for (const [ox, oy] of [
      [-R, -R],
      [R, -R],
      [-R, R],
      [R, R],
    ]) {
      if (solid(interior, Math.floor((x + ox) / CELL), Math.floor((y + oy) / CELL))) {
        return true;
      }
    }
    // Furniture stops you too — you should not be able to drift through the
    // font you crossed the moor for.
    for (const prop of interior.props) {
      if (prop.solid === undefined) continue;
      const dx = x - prop.x;
      const dy = y - prop.y;
      const reach = prop.solid + R;
      if (dx * dx + dy * dy < reach * reach) return true;
    }
    return false;
  };
  if (!blocked(toX, toY)) return { x: toX, y: toY };
  if (!blocked(toX, fromY)) return { x: toX, y: fromY };
  if (!blocked(fromX, toY)) return { x: fromX, y: toY };
  return { x: fromX, y: fromY };
}

// ------------------------------------------------------------------- light

/**
 * How brightly the room's fires reach a point on the floor, 0..1. Torch
 * light is the one warm thing in a keep of cold blue stone, and it is
 * what stops a chamber reading as a diagram.
 *
 * Pools are summed rather than maxed — two fires facing each other across a
 * hall brighten the middle, which is the whole reason for lighting it from
 * both sides — and the falloff is cubic. Quadratic left a quarter of full
 * brightness still standing at half the radius, which is what turned the
 * flags into one flat sheet of yellow instead of two pools of firelight.
 */
function litness(interior: Interior, wx: number, wy: number): number {
  let total = 0;
  for (const p of interior.props) {
    if (!p.light) continue;
    const dx = wx - p.x;
    const dy = wy - p.y;
    const d = Math.sqrt(dx * dx + dy * dy);
    if (d >= p.light) continue;
    total += (1 - d / p.light) ** 3;
  }
  return Math.min(1, total);
}

/** A fire in the room: where the flame actually burns, and its reach. */
interface Fire {
  x: number;
  y: number;
  /** Height of the flame above the floor, in world units. */
  z: number;
  r: number;
}

/**
 * The room's fires with their flames located in 3D, for lighting the WALLS:
 * a sconce warms a ring of stone around its own bracket, not the skirting
 * under it, so wall glow needs to know how high each flame burns.
 */
function firesOf(interior: Interior): Fire[] {
  const out: Fire[] = [];
  for (const p of interior.props) {
    if (!p.light) continue;
    out.push({
      x: p.x,
      y: p.y,
      z: (p.elevate ?? 0) + (p.stands ?? 0) + p.height * 0.82,
      r: p.light,
    });
  }
  return out;
}

// ------------------------------------------------------------------- floor

/** Boards, in planks running the length of the room. */
function floorColour(wx: number): number {
  return ((wx % 11) + 11) % 11 < 1.1 ? W : K;
}

/**
 * The ceiling: the same plane as the floor mirrored above the eye, and only
 * its joists. Without it the room has no lid, and one open to a black sky
 * reads as a pen. Dark ink, because bright line-work overhead pulls the eye
 * off the floor.
 */
function drawCeiling(s: Screen, interior: Interior, cam: CameraState): void {
  const { fx, fy } = forward(cam.yaw);
  const { ex, ey } = eyeOf(cam);
  const above = (interior.wallHeight ?? WALL_H) - eyeHeight(cam);
  if (above <= 2) return;
  for (let sy = 1; sy < HORIZON; sy++) {
    const dist = (above * FOCAL) / (HORIZON - sy);
    // The far vault is lost in the dark long before the walls are; what
    // matters overhead is the stone directly above you.
    if (dist > 460) continue;
    const fade = 1 - dist / 460;
    for (let sx = 0; sx < SCREEN_W; sx++) {
      const lat = ((sx - 128) * dist) / FOCAL;
      const wx = ex + fx * dist + fy * lat;
      const wy = ey + fy * dist - fx * lat;
      if (((wy % CELL) + CELL) % CELL >= 4.5) continue;
      const density = 190 * fade;
      if (hash(Math.floor(wx / 2) + 17, Math.floor(wy / 2)) < density) {
        s.fb[sy * SCREEN_W + sx] = B;
      }
    }
  }
}

function drawFloor(s: Screen, interior: Interior, cam: CameraState): void {
  const { fx, fy } = forward(cam.yaw);
  const { ex, ey } = eyeOf(cam);
  for (let sy = HORIZON + 1; sy < HUD_TOP; sy++) {
    const dist = (CAM_HEIGHT * FOCAL) / (sy - HORIZON);
    // Past this the joints alias into speckle, so the far floor goes dark.
    if (dist > 700) continue;
    for (let sx = 0; sx < SCREEN_W; sx++) {
      const lat = ((sx - 128) * dist) / FOCAL;
      const wx = ex + fx * dist + fy * lat;
      const wy = ey + fy * dist - fx * lat;
      const colour = floorColour(wx);
      if (colour === K) {
        // Firelight pools on the flags: a solid heart under the flame,
        // clumped embers toward the rim — never a screen-door disc.
        const lit = litness(interior, wx, wy);
        if (
          lit > 0.5 ||
          (lit > 0.05 &&
            hash(Math.floor(wx / 1.8), Math.floor(wy / 1.8)) < lit * 700)
        ) {
          s.fb[sy * SCREEN_W + sx] = lit > 0.78 ? BY : Y;
          continue;
        }
        // Between and beyond the bright embers, the pool's last reach is
        // the dim amber rung, so firelight fades out through a value
        // instead of stopping at a stipple's edge.
        if (
          LOOK.shades &&
          lit > 0.04 &&
          hash(Math.floor(wx / 1.8) + 5, Math.floor(wy / 1.8)) < lit * 900
        ) {
          s.fb[sy * SCREEN_W + sx] = DIM0 + Y;
          continue;
        }
        continue;
      }
      s.fb[sy * SCREEN_W + sx] = colour;
    }
  }
}

// ------------------------------------------------------------------- walls

interface Hit {
  mapX: number;
  mapY: number;
  side: number;
  z: number;
  top: number;
  bot: number;
  /** Where on the wall the ray landed, in world units — used for lighting. */
  hitX: number;
  hitY: number;
}

/** One DDA per screen column; null where the ray escaped the plan. */
function castColumns(interior: Interior, cam: CameraState): (Hit | null)[] {
  const { fx, fy } = forward(cam.yaw);
  const { ex, ey } = eyeOf(cam);
  const eyeY = eyeHeight(cam);
  const rx = fy;
  const ry = -fx;
  const px = ex / CELL;
  const py = ey / CELL;
  const out: (Hit | null)[] = [];

  for (let sx = 0; sx < SCREEN_W; sx++) {
    const k = (sx - 128) / FOCAL;
    const dirX = fx + rx * k;
    const dirY = fy + ry * k;

    let mapX = Math.floor(px);
    let mapY = Math.floor(py);
    const deltaX = dirX === 0 ? Infinity : Math.abs(1 / dirX);
    const deltaY = dirY === 0 ? Infinity : Math.abs(1 / dirY);
    const stepX = dirX < 0 ? -1 : 1;
    const stepY = dirY < 0 ? -1 : 1;
    let sideDistX = dirX < 0 ? (px - mapX) * deltaX : (mapX + 1 - px) * deltaX;
    let sideDistY = dirY < 0 ? (py - mapY) * deltaY : (mapY + 1 - py) * deltaY;

    let side = 0;
    let hit = false;
    for (let guard = 0; guard < 64 && !hit; guard++) {
      if (sideDistX < sideDistY) {
        sideDistX += deltaX;
        mapX += stepX;
        side = 0;
      } else {
        sideDistY += deltaY;
        mapY += stepY;
        side = 1;
      }
      if (solid(interior, mapX, mapY)) hit = true;
    }
    if (!hit) {
      out.push(null);
      continue;
    }

    const perp =
      side === 0
        ? (mapX - px + (1 - stepX) / 2) / dirX
        : (mapY - py + (1 - stepY) / 2) / dirY;
    const z = perp * CELL;
    if (z <= 1) {
      out.push(null);
      continue;
    }
    out.push({
      mapX,
      mapY,
      side,
      z,
      // Walls are anchored to absolute zero, so climbing brings their tops
      // down toward the eye — the sensation of rising through a shaft. The
      // base is clipped to the floor at the mage's feet, which hides the
      // stonework below the step she is standing on.
      top: heightRow(interior.wallHeight ?? WALL_H, z, eyeY),
      bot: Math.min(groundRow(z, eyeY), groundRow(z)),
      // Where on the wall the ray landed, so firelight can warm the stone.
      hitX: (px + perp * dirX) * CELL,
      hitY: (py + perp * dirY) * CELL,
    });
  }
  return out;
}

/**
 * Spacing of the uprights in a studwork wall. Deliberately about the height
 * of a person: it is the one thing on a blank wall that tells you how big the
 * room is, and set at the masonry pitch a cottage measures out as a cellar.
 */
const STUD = 27;

/** Past this a wall has lost all its ink and stands as darkness. */
const WALL_INK_RANGE = 580;

/** Glow at which plaster turns firelit, and white-hot. */
const GLOW_WARM = 0.3;
const GLOW_HOT = 0.72;

/** Studwork and plaster, the ink thinning with distance and driven solid by firelight. */
function drawWalls(
  s: Screen,
  interior: Interior,
  cam: CameraState,
  fires: readonly Fire[],
): Float32Array {
  const hits = castColumns(interior, cam);
  const eyeY = eyeHeight(cam);
  const wallH = interior.wallHeight ?? WALL_H;
  // Per-column wall distance, handed to the billboard pass so stone can hide
  // what stands behind it. Infinity where the ray escaped the plan.
  const depth = new Float32Array(SCREEN_W).fill(Infinity);
  for (let i = 0; i < SCREEN_W; i++) {
    const hit = hits[i];
    if (hit) depth[i] = hit.z;
  }
  // Fires near enough to this column's strike point to matter, with the 2D
  // part of their falloff done once per column.
  const nearFires: { dd2: number; z: number; r: number }[] = [];
  let x = 0;
  while (x < SCREEN_W) {
    const face = hits[x];
    if (!face) {
      x++;
      continue;
    }
    let end = x;
    while (end + 1 < SCREEN_W) {
      const next = hits[end + 1];
      if (
        !next ||
        next.mapX !== face.mapX ||
        next.mapY !== face.mapY ||
        next.side !== face.side
      ) {
        break;
      }
      end++;
    }

    const mid = hits[(x + end) >> 1] ?? face;
    // The two whites are the only value steps there are, and they are spent
    // on the one distinction worth having: near faces come forward, far ones
    // sit back. Faces square to the plan's two axes take different ones so
    // that a corner reads as a corner rather than as a line on a flat hole.
    //
    // With the dim rungs under it there are more than two, so the same
    // distinction is drawn in tone rather than rationed: the junction lines
    // at the far end of a hall go down the ladder instead of staying at
    // full white, and they recede with the ashlar they belong to.
    const line = LOOK.shades
      ? dimmed(face.side === 0 ? BW : W, mid.z > 300 ? 2 : mid.z > 150 ? 1 : 0)
      : mid.z < 200 && face.side === 0
        ? BW
        : W;

    // A seam draws only where the wall actually turns or steps — a face
    // group ends at every grid cell, and seaming every group boundary
    // striped flat walls with pilasters.
    const before = x > 0 ? hits[x - 1] : null;
    const after = end < SCREEN_W - 1 ? hits[end + 1] : null;
    const first = hits[x];
    const last = hits[end];
    const leftSeam =
      !before ||
      !first ||
      before.side !== face.side ||
      Math.abs(before.z - first.z) > 14;
    const rightSeam =
      !after ||
      !last ||
      after.side !== face.side ||
      Math.abs(after.z - last.z) > 14;

    for (let cx = x; cx <= end; cx++) {
      const col = hits[cx];
      if (!col) continue;
      const y0 = Math.max(0, Math.ceil(col.top));
      const y1 = Math.min(HUD_TOP - 1, Math.floor(col.bot));
      if (y1 < y0) continue;
      const seam = (cx === x && leftSeam) || (cx === end && rightSeam);
      // Where along this face the column lands, and how much of the wall one
      // column of screen covers — which is how wide a joint has to be to stay
      // a hairline whether the stone is two paces off or twenty.
      const along = col.side === 0 ? col.hitY : col.hitX;
      const grain = col.z / FOCAL;
      // Studs are set out along the wall only, so the whole test is a
      // horizontal one and it can be lifted clear of the per-row loop.
      const stud = ((along % STUD) + STUD) % STUD;
      // How much ink this distance is allowed to keep.
      const inkAt = Math.max(0, 1 - col.z / WALL_INK_RANGE);
      nearFires.length = 0;
      for (const f of fires) {
        const dx = col.hitX - f.x;
        const dy = col.hitY - f.y;
        const dd2 = dx * dx + dy * dy;
        if (dd2 < f.r * f.r) nearFires.push({ dd2, z: f.z, r: f.r });
      }
      for (let y = y0; y <= y1; y++) {
        const i = y * SCREEN_W + cx;
        if (y === y0 || y === y1 || seam) {
          // Far junction lines thin out rather than staying wire-bright.
          if (col.z > 460 && ((cx + y) & 1) !== 0) continue;
          s.fb[i] = line;
          continue;
        }
        const h = eyeY - ((y - HORIZON) * col.z) / FOCAL;
        // A studwork wall takes the same firelight and the same distance
        // fade as an ashlar one, and nothing else: no courses, no bond, no
        // block carving. Uprights at a fixed pitch, a sill along the floor
        // and a plate under the ceiling, plaster between — and the pitch is
        // the height of a person rather than of a quarried block, which is
        // what keeps a parlour the size it really is instead of reading as
        // the bottom of a well.
        let glow = 0;
        for (const f of nearFires) {
          const d = Math.sqrt(f.dd2 + (h - f.z) * (h - f.z));
          const rr = f.r * 0.82;
          if (d < rr) glow += (1 - d / rr) ** 1.7;
        }
        // Timber is pale here, not the keep's blue slate.
        const ink = glow > GLOW_HOT ? BY : glow > GLOW_WARM ? Y : W;
        const frame = stud < grain * 1.1 + 0.7 || h < 3 || h > wallH - 4;
        // The plaster has to stay well under the frame, or the panels
        // close over and the wall goes back to being one flat sheet.
        const density = (frame ? 0.95 : 0.09 + glow * 0.55) * inkAt;
        if (
          density > 0.02 &&
          hash(Math.floor(along / 2.6), Math.floor(h / 2.6)) < density * 1000
        ) {
          s.fb[i] = ink;
        }
      }
    }
    x = end + 1;
  }
  return depth;
}

// ------------------------------------------------------------------- frame

export function renderInterior(
  s: Screen,
  interior: Interior,
  cam: CameraState,
  entities: readonly Billboard[],
  t = 0,
  visibleActors: readonly Billboard[] = interior.actors,
): void {
  s.clear();
  const fires = firesOf(interior);
  if (lowSun()) {
    const depth = drawParlour(
      s,
      interior,
      cam,
      castColumns(interior, cam),
      fires,
      (x, y) => !solid(interior, Math.floor(x / CELL), Math.floor(y / CELL)),
      interior.wallHeight ?? WALL_H,
      t,
    );
    // The first law holds in here too: two colours to a strip.
    s.attributePass(0, HUD_TOP);
    // The street door is part of the wall it is in, not a thing before it.
    const standing = visibleActors.filter((a) => a.gate !== "timber");
    drawBillboards(s, cam, [...interior.props, ...standing, ...entities], t, depth);
    return;
  }
  drawCeiling(s, interior, cam);
  // A few motes of dust hanging in the dark under the vault.
  for (let y = 4; y < HORIZON - 6; y += 5) {
    for (let x = 6; x < SCREEN_W; x += 11) {
      if (hash(x, y + 31) < 22) s.px(x, y, W);
    }
  }
  drawFloor(s, interior, cam);
  const depth = drawWalls(s, interior, cam, fires);
  s.attributePass(0, HUD_TOP);
  drawBillboards(s, cam, [...interior.props, ...visibleActors, ...entities], t, depth);
}
