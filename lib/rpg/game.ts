// Game state and simulation: the spirit-mage gliding over the moor, and
// through the keep gate into the dark. Fixed-timestep update, render every
// animation frame.

import { makeDenizens, roam } from "@/lib/rpg/denizens";
import { deathBillboard, type DeathStyle } from "@/lib/rpg/death";
import { REFERENCE_WRAITH } from "@/lib/rpg/reference-art.generated";
import {
  actorInReach,
  wrapText,
  type Actor,
} from "@/lib/rpg/interact";
import {
  CELL,
  ROOF_HEIGHT,
  SITES,
  SITE_NAMES,
  TOWER_INTERIOR,
  entryOf,
  floorHeightAt,
  interiorRayRange,
  onExit,
  resolveInteriorMove,
  type Interior,
} from "@/lib/rpg/interior";
import { renderInterior } from "@/lib/rpg/interior";
import {
  ROOF_ACTORS,
  ROOF_PLATFORM,
  ROOF_PROPS,
  resolveRoofMove,
  roofEntry,
} from "@/lib/rpg/roof";
import {
  forward,
  type Billboard,
  type CameraState,
} from "@/lib/rpg/projection";
import {
  drawLightning,
  drawOverlay,
  renderFrame,
  type HudState,
  type LightningState,
  type OverlayState,
} from "@/lib/rpg/render";
import { Screen } from "@/lib/rpg/screen";
import { RADAR_RANGE, type Blip } from "@/lib/rpg/panel";
import { daylight, lowSun, sixteenBit } from "@/lib/rpg/look";
import { HALL } from "@/lib/rpg/palette";
import type { Air, Cue } from "@/lib/rpg/sound";
import { roomPalette } from "@/lib/rpg/parlour";
import { paletteAt } from "@/lib/rpg/regions";
import {
  drawAreaMap,
  type MapState,
  type MarkKind,
} from "@/lib/rpg/areamap";
import {
  CIRCLE_POS,
  DOORWAYS,
  GROVE_POS,
  HENGE_POS,
  HERMITAGE_POS,
  KEEP_POS,
  VILLAGE_POS,
  DEAD_WOOD_X,
  resolveMove,
  type Doorway,
} from "@/lib/rpg/world";

export interface InputState {
  forward: boolean;
  back: boolean;
  left: boolean;
  right: boolean;
  boost: boolean;
  /** Edge-triggered: set on key-down, cleared once the game consumes it. */
  interact: boolean;
  /** Edge-triggered: cast the selected spell straight ahead. */
  fire: boolean;
  /** Edge-triggered: opens or closes the area map. */
  toggleMap: boolean;
}

export function emptyInput(): InputState {
  return {
    forward: false,
    back: false,
    left: false,
    right: false,
    boost: false,
    interact: false,
    fire: false,
    toggleMap: false,
  };
}

const TURN_RATE = 2.3; // rad/s
const GLIDE_SPEED = 78; // world units/s
const BOOST_SPEED = 140;
const REVERSE_SPEED = 40;
const ACCEL = 240;
const LIGHTNING_RANGE = 220;
const LIGHTNING_HALF_WIDTH = 30;
const LIGHTNING_DAMAGE = 34;
const ENEMY_MAX_ENERGY = 100;
const FIRE_COOLDOWN = 0.2;
/** From the leads, the keep is under your feet — never in front of you. */
const OMIT_ON_ROOF: ReadonlySet<string> = new Set(["keep"]);

/** Indoors the mage drifts a little slower — the chambers are close. */
const INDOOR_SCALE = 0.85;

/**
 * How far out the open map marks creatures. The chart is fully revealed, but
 * what is moving on it is only known where she can sense it.
 */
const MAP_MARK_RANGE = 520;

interface Wraith extends Billboard {
  id: string;
  hostile: true;
  deathStyle: "spirit";
  originX: number;
  originY: number;
  phase: number;
}

interface CombatTarget extends Billboard {
  id: string;
  deathStyle: DeathStyle;
}

interface DeathState {
  actor: Billboard;
  at: number;
  style: DeathStyle;
  scope: string;
}

/** Seconds for a leaf to swing wide, and to fall shut again. */
const DOOR_OPEN_TIME = 0.42;
const DOOR_SHUT_TIME = 0.7;
/** How far a door must have swung before she will step through it. */
const DOOR_CLEAR = 0.72;

/**
 * One storey of the way back: where she was standing, and in what. A null
 * interior is the open world, so the same stack unwinds roof to stair, stair
 * to hall, hall to the moor, and common room to village square.
 */
interface Return {
  interior: Interior | null;
  cam: CameraState;
}

export class Game {
  /**
   * What has happened since anyone last listened. The game only says so; the
   * page plays them (sound.ts), so the engine still runs with no browser.
   */
  private cues: Cue[] = [];
  private cam: CameraState = { x: 0, y: 40, yaw: 0 };
  private speed = 0;
  private t = 0;
  /** Null outdoors; the room plan when inside a site. */
  private interior: Interior | null = null;
  /** True when standing on the leads at the top of the keep. */
  private onRoof = false;
  /** Where to put her back, innermost last. */
  private readonly returns: Return[] = [];
  /** Where she last came outdoors, so a building takes its ground's palette. */
  private doorstep: CameraState = { x: 0, y: 0, yaw: 0 };
  /** Blocks re-triggering the doorway you are standing in. */
  private transitionLock = false;
  /** How far each door has swung, 0 shut to 1 wide, by doorway id. */
  private readonly doors = new Map<string, number>();

  /** This game's own flock; roam moves them, so they must not be shared. */
  private readonly denizens = makeDenizens();

  private readonly wraiths: Wraith[] = [
    {
      id: "wraith-1",
      hostile: true,
      deathStyle: "spirit",
      x: -70,
      y: 480,
      originX: -70,
      originY: 480,
      phase: 0,
      sprite: REFERENCE_WRAITH,
      height: 26,
    },
    {
      id: "wraith-2",
      hostile: true,
      deathStyle: "spirit",
      x: 180,
      y: 900,
      originX: 180,
      originY: 900,
      phase: 2.4,
      sprite: REFERENCE_WRAITH,
      height: 26,
    },
  ];

  /** Rewritten in place each frame by refreshPanel; the dial reads it. */
  private readonly dialBlips: Blip[] = [];

  private readonly hud: HudState = {
    spellName: "WRAITHLIGHT",
    selectedRune: 0,
    lifeforce: 0.72,
    gems: [true, true, false],
    place: "THE MOOR",
    carried: [],
    cam: this.cam,
    blips: this.dialBlips,
  };

  /** True while the area map is open; the world holds still behind it. */
  private mapOpen = false;

  /** Ids of items already taken and one-shot conversations already had. */
  private readonly taken = new Set<string>();
  /** What the mage is carrying. */
  private readonly carried: string[] = [];
  /** The open conversation, if any. */
  private talk: { name: string; pages: string[][]; page: number } | null = null;
  /** A transient line — "YOU TAKE THE TORC" — and when it expires. */
  private notice: { text: string; until: number } | null = null;
  /** Combatants only; peaceful actors never acquire a health bar. */
  private readonly enemyEnergy = new Map<string, number>();
  private readonly enemyDeaths = new Map<string, DeathState>();
  private lightning: LightningState | null = null;
  private nextFireAt = 0;
  private shotSeed = 0;

  constructor() {
    for (const d of this.denizens) {
      if (d.hostile) this.enemyEnergy.set(d.id, ENEMY_MAX_ENERGY);
    }
    for (const w of this.wraiths) this.enemyEnergy.set(w.id, ENEMY_MAX_ENERGY);
  }

  /** Hand over the sounds due and forget them. */
  takeCues(): readonly Cue[] {
    const due = this.cues;
    if (due.length > 0) this.cues = [];
    return due;
  }

  private cue(name: Cue): void {
    // With nobody listening they must not pile up.
    if (this.cues.length < 16) this.cues.push(name);
  }

  /** How fast she is gliding, 0 to 1, for the sound of it. */
  glide(): number {
    return Math.min(1, Math.abs(this.speed) / BOOST_SPEED);
  }

  /** The sound of the place she is in. */
  air(): Air {
    const room = this.room();
    if (!room) return daylight() ? "wind" : "night";
    if (room.material !== "timber") return "hall";
    return room.props.some((p) => p.light) ? "fire" : daylight() ? "wind" : "night";
  }

  update(dt: number, input: InputState): void {
    this.t += dt;
    if (this.lightning && this.t >= this.lightning.until) this.lightning = null;

    const pressed = input.interact;
    input.interact = false;
    const fired = input.fire;
    input.fire = false;

    // The map is modal: opening it stops the world, as the spellbook does.
    if (input.toggleMap) {
      input.toggleMap = false;
      this.mapOpen = !this.mapOpen;
      this.cue("map");
      if (this.mapOpen) this.speed = 0;
    }
    if (this.mapOpen) {
      this.speed = 0;
      return;
    }

    // A conversation holds the world still; the same key turns the page.
    if (this.talk) {
      if (pressed) {
        this.talk.page++;
        this.cue("page");
        if (this.talk.page >= this.talk.pages.length) this.talk = null;
      }
      this.speed = 0;
      return;
    }

    if (input.left) this.cam.yaw -= TURN_RATE * dt;
    if (input.right) this.cam.yaw += TURN_RATE * dt;

    const scale = this.interior ? INDOOR_SCALE : 1;
    const target = input.forward
      ? (input.boost ? BOOST_SPEED : GLIDE_SPEED) * scale
      : input.back
        ? -REVERSE_SPEED * scale
        : 0;
    if (this.speed < target) {
      this.speed = Math.min(target, this.speed + ACCEL * dt);
    } else {
      this.speed = Math.max(target, this.speed - ACCEL * dt);
    }

    const nextX = this.cam.x + Math.sin(this.cam.yaw) * this.speed * dt;
    const nextY = this.cam.y + Math.cos(this.cam.yaw) * this.speed * dt;
    let moved = this.onRoof
      ? resolveRoofMove(nextX, nextY)
      : this.interior
        ? resolveInteriorMove(this.interior, this.cam.x, this.cam.y, nextX, nextY)
        : resolveMove(this.cam.x, this.cam.y, nextX, nextY);
    if (!this.interior && !this.onRoof) {
      moved = this.resolveWyrmMove(this.cam.x, this.cam.y, moved.x, moved.y);
    }
    if (moved.x === this.cam.x && moved.y === this.cam.y) this.speed = 0;
    this.cam.x = moved.x;
    this.cam.y = moved.y;

    // The floor comes up under her on a stair; on the roof it is simply high.
    this.cam.elev = this.onRoof
      ? ROOF_HEIGHT
      : this.interior
        ? floorHeightAt(this.interior, this.cam.y)
        : 0;

    this.swingDoors(dt);
    this.checkDoorways();
    if (fired) this.tryFire();
    if (pressed) this.tryInteract();

    for (const w of this.wraiths) {
      w.x = w.originX + Math.sin(this.t * 0.4 + w.phase) * 46;
      w.y = w.originY + Math.cos(this.t * 0.27 + w.phase) * 30;
    }
    roam(this.denizens, this.t);
  }

  /** Keep the camera outside the wyrm while always allowing the player to escape. */
  private resolveWyrmMove(
    fromX: number,
    fromY: number,
    toX: number,
    toY: number,
  ): { x: number; y: number } {
    const wyrm = this.denizens.find((d) => d.id === "wyrm");
    if (!wyrm) return { x: toX, y: toY };
    const radius = 66;
    const radialX = fromX - wyrm.x;
    const radialY = fromY - wyrm.y;
    const fromDistance = Math.hypot(radialX, radialY);
    const moveX = toX - fromX;
    const moveY = toY - fromY;
    const toDistance = Math.hypot(toX - wyrm.x, toY - wyrm.y);

    if (toDistance >= radius) return { x: toX, y: toY };

    // A roaming wyrm can overlap the player between frames. In that case,
    // retain outward and tangential movement instead of trapping the player.
    if (fromDistance < 0.001) return { x: toX, y: toY };
    const normalX = radialX / fromDistance;
    const normalY = radialY / fromDistance;
    const inward = moveX * normalX + moveY * normalY;
    if (inward >= 0) return { x: toX, y: toY };

    return {
      x: fromX + moveX - inward * normalX,
      y: fromY + moveY - inward * normalY,
    };
  }

  /**
   * The room around her, or null under open sky. On the roof `interior` still
   * holds the stair she climbed, for the way back down, so anything asking
   * about light or walls has to ask here instead.
   */
  private room(): Interior | null {
    return this.onRoof ? null : this.interior;
  }

  private scope(): string {
    if (this.onRoof) return "roof";
    return this.interior?.id ?? "world";
  }

  /** Cast one short-lived bolt and damage the nearest hostile in its lane. */
  private tryFire(): void {
    if (this.t < this.nextFireAt) return;
    this.nextFireAt = this.t + FIRE_COOLDOWN;
    this.cue("bolt");

    const { fx, fy } = forward(this.cam.yaw);
    const room = this.room();
    const outdoorTargets: CombatTarget[] = [
      ...this.denizens.filter((d) => d.hostile).map((d) => ({
        ...d,
        deathStyle: "corporeal" as const,
      })),
      ...this.wraiths,
    ];
    const indoorTargets: CombatTarget[] = (room?.actors ?? [])
      .filter((actor) => (actor as Actor & { hostile?: boolean }).hostile)
      .map((actor) => ({
        ...actor,
        deathStyle:
          (actor as Actor & { deathStyle?: DeathStyle }).deathStyle ?? "corporeal",
      }));
    // Nothing on the moor is drawn from the leads, so nothing there can be hit.
    const targets = this.onRoof ? [] : room ? indoorTargets : outdoorTargets;
    const range = room
      ? interiorRayRange(
          room,
          this.cam.x,
          this.cam.y,
          this.cam.yaw,
          LIGHTNING_RANGE,
        )
      : LIGHTNING_RANGE;
    let hit: CombatTarget | null = null;
    let hitDepth = range + 1;
    for (const target of targets) {
      if (this.enemyDeaths.has(target.id)) continue;
      const dx = target.x - this.cam.x;
      const dy = target.y - this.cam.y;
      const along = dx * fx + dy * fy;
      if (along < 18 || along > range || along >= hitDepth) continue;
      const lateral = Math.abs(dx * fy - dy * fx);
      const targetRadius = Math.max(LIGHTNING_HALF_WIDTH, target.height * 0.45);
      if (lateral <= targetRadius) {
        hit = target;
        hitDepth = along;
      }
    }

    let endX = this.cam.x + fx * range;
    let endY = this.cam.y + fy * range;
    // Level with her, wherever she stands: the roof is a long way up.
    let endHeight = (this.cam.elev ?? 0) + 18;
    if (hit) {
      endX = hit.x;
      endY = hit.y;
      endHeight = (hit.elevate ?? 0) + hit.height * 0.66;
      const energy = Math.max(
        0,
        (this.enemyEnergy.get(hit.id) ?? ENEMY_MAX_ENERGY) - LIGHTNING_DAMAGE,
      );
      this.enemyEnergy.set(hit.id, energy);
      this.cue(energy > 0 ? "hit" : hit.deathStyle === "spirit" ? "banished" : "slain");
      if (energy === 0) {
        this.enemyDeaths.set(hit.id, {
          actor: { ...hit },
          at: this.t,
          style: hit.deathStyle,
          scope: this.scope(),
        });
      }
    }

    this.lightning = {
      x: endX,
      y: endY,
      height: endHeight,
      hit: hit !== null,
      seed: ++this.shotSeed,
      until: this.t + 0.17,
    };
  }

  /** The actor the mage is close enough to act on, indoors, out, or aloft. */
  private nearby(): Actor | null {
    const actors = this.onRoof
      ? ROOF_ACTORS
      : this.interior
        ? this.interior.actors
        : this.denizens.filter((d) => !this.enemyDeaths.has(d.id));
    return actorInReach(actors, this.cam.x, this.cam.y, this.taken);
  }

  private tryInteract(): void {
    const actor = this.nearby();
    if (!actor?.interaction) return;
    const what = actor.interaction;
    if (what.kind === "talk" || what.kind === "bless") {
      this.cue(what.kind);
      this.talk = {
        name: what.name,
        pages: what.lines.map((line) => wrapText(line, 224, 1)),
        page: 0,
      };
      this.speed = 0;
      if (what.kind === "bless") {
        this.hud.lifeforce = 1;
        if (what.gem >= 0 && what.gem < this.hud.gems.length) {
          this.hud.gems[what.gem] = true;
        }
      }
    } else if (what.kind === "pickup") {
      this.taken.add(actor.id);
      this.cue("take");
      this.carried.push(what.item);
      this.notice = { text: what.onTake, until: this.t + 3.5 };
    } else if (what.kind === "enter") {
      // Remember the doorway so "go back down" returns you to it.
      const site = SITES[what.site];
      if (!site) return;
      this.cue("stairs");
      this.returns.push({ interior: this.interior, cam: { ...this.cam } });
      this.interior = site;
      this.cam = entryOf(site);
      this.speed = 0;
      this.transitionLock = true;
    } else if (what.kind === "roof") {
      this.cue("stairs");
      this.returns.push({ interior: this.interior, cam: { ...this.cam } });
      this.onRoof = true;
      this.cam = roofEntry();
      this.speed = 0;
    } else {
      this.leaveInterior();
    }
  }

  /** Back one storey: roof to stair, stair to hall, hall or room to outdoors. */
  private leaveInterior(): void {
    const back = this.returns.pop();
    this.cue(this.onRoof || back?.interior ? "stairs" : "doorOpen");
    if (this.onRoof) {
      this.onRoof = false;
      this.interior = back?.interior ?? TOWER_INTERIOR;
      this.cam = { ...(back?.cam ?? entryOf(TOWER_INTERIOR)) };
      this.speed = 0;
      return;
    }
    this.interior = back?.interior ?? null;
    this.cam = { ...(back?.cam ?? this.doorstep) };
    this.speed = 0;
    this.transitionLock = true;
  }

  /** What the overlay should show this frame. */
  private overlay(): OverlayState {
    if (this.talk) {
      return {
        prompt: null,
        dialogue: {
          name: this.talk.name,
          lines: this.talk.pages[this.talk.page] ?? [],
          more: this.talk.page < this.talk.pages.length - 1,
        },
      };
    }
    if (this.notice && this.t < this.notice.until) {
      // Notices go in the wrapped window, not the one-line prompt — a long
      // line used to run straight off the right edge.
      return {
        prompt: null,
        dialogue: {
          name: "",
          lines: wrapText(this.notice.text, 224, 1),
          more: false,
        },
      };
    }
    const actor = this.nearby();
    return { prompt: actor ? `E   ${actor.label}` : null, dialogue: null };
  }

  /**
   * True when the mage is standing in the mouth of a doorway, within `depth`
   * of its face. A bounded box, not a half-plane: the keep's old test was
   * "anywhere north of this line", which swallowed anyone who walked round to
   * the back of it.
   */
  private atDoor(door: Doorway, depth: number): boolean {
    return (
      Math.abs(this.cam.x - door.x) < door.halfW &&
      this.cam.y > door.y - depth &&
      this.cam.y < door.y + 6
    );
  }

  /**
   * Swing every door in the world toward where it ought to be.
   *
   * A door opens because she walked into it — there is no key for it — and
   * falls shut on its own once she is past or away. Shutting is the slower of
   * the two so that stepping back out onto a doorstep leaves the leaf standing
   * open behind you for a moment before it closes.
   *
   * Every door is shut while she is indoors, which is also what closes the one
   * she just came through: cross a threshold and it swings to behind you.
   */
  private swingDoors(dt: number): void {
    const outside = !this.interior && !this.onRoof;
    for (const door of DOORWAYS) {
      const open = this.doors.get(door.id) ?? 0;
      const wants = outside && this.atDoor(door, door.noticeAt);
      const next = wants
        ? Math.min(1, open + dt / DOOR_OPEN_TIME)
        : Math.max(0, open - dt / DOOR_SHUT_TIME);
      if (wants && open === 0) this.cue("doorOpen");
      if (!wants && open > 0 && next <= 0) this.cue("doorShut");
      if (next <= 0) this.doors.delete(door.id);
      else this.doors.set(door.id, next);
    }
  }

  /** Walk into an open door to cross; press the key at the arch to leave. */
  private checkDoorways(): void {
    if (this.interior || this.onRoof) {
      // Leaving is deliberate — walk to the lit arch and press the key.
      // Drifting over a tile used to teleport you out with no warning.
      if (this.interior && !onExit(this.interior, this.cam.x, this.cam.y)) {
        this.transitionLock = false;
      }
      return;
    }

    const mouth = DOORWAYS.find((door) => this.atDoor(door, door.enterAt));
    if (!mouth) {
      this.transitionLock = false;
      return;
    }
    if (this.transitionLock) return;
    // The leaves have to be clear first. This is the whole sequence the doors
    // exist for: walk into it, watch it swing, then go in.
    if ((this.doors.get(mouth.id) ?? 0) < DOOR_CLEAR) return;
    const site = SITES[mouth.site];
    if (!site) return;
    // Step back out facing away from the building, clear of the threshold.
    this.doorstep = { x: mouth.x, y: mouth.doorstepY, yaw: Math.PI };
    this.returns.push({ interior: null, cam: { ...this.doorstep } });
    this.interior = site;
    this.cam = entryOf(site);
    this.speed = 0;
    this.transitionLock = true;
  }

  /** Name the ground she is standing on, for the panel caption. */
  private whereAmI(): string {
    if (this.onRoof) return "THE KEEP ROOF";
    if (this.interior) return SITE_NAMES[this.interior.id] ?? "INDOORS";
    const near = (p: { x: number; y: number }, r: number) =>
      Math.abs(this.cam.x - p.x) < r && Math.abs(this.cam.y - p.y) < r;
    if (near(KEEP_POS, 300)) return "THE KEEP";
    if (near(VILLAGE_POS, 280)) return "THE VILLAGE";
    if (near(HENGE_POS, 260)) return "THE HENGE";
    if (near(GROVE_POS, 210)) return "THE GROVE";
    if (near(CIRCLE_POS, 160)) return "STONE CIRCLE";
    if (near(HERMITAGE_POS, 170)) return "THE HERMITAGE";
    if (this.cam.x < DEAD_WOOD_X) return "ANCIENT WOODS";
    return "THE MOOR";
  }

  /**
   * Refresh the panel's live readouts before it is drawn. Unlike the area
   * map's marks, the dial's blips are wanted every frame — that is what makes
   * it a dial and not a chart — so they are rewritten into one array rather
   * than rebuilt, and only things within its reach are considered at all.
   */
  private refreshPanel(): void {
    this.hud.place = this.whereAmI();
    this.hud.carried = this.carried;
    this.hud.cam = this.cam;
    const blips = this.dialBlips;
    blips.length = 0;
    if (this.interior && !this.onRoof) {
      this.hud.plan = {
        rows: this.interior.plan,
        cell: CELL,
        leyCellX: this.interior.leyCellX,
      };
      for (const a of this.interior.actors) {
        if (this.taken.has(a.id) || this.enemyDeaths.has(a.id)) continue;
        blips.push({ x: a.x, y: a.y, kind: this.markOf(a) });
      }
      return;
    }
    this.hud.plan = undefined;
    const near = (x: number, y: number) =>
      Math.abs(x - this.cam.x) <= RADAR_RANGE &&
      Math.abs(y - this.cam.y) <= RADAR_RANGE;
    for (const d of this.denizens) {
      if (this.enemyDeaths.has(d.id) || !near(d.x, d.y)) continue;
      blips.push({ x: d.x, y: d.y, kind: d.hostile ? "foe" : "friend" });
    }
    for (const w of this.wraiths) {
      if (this.enemyDeaths.has(w.id) || !near(w.x, w.y)) continue;
      blips.push({ x: w.x, y: w.y, kind: "foe" });
    }
  }

  /** What a thing in a room is, to the map's eye. */
  private markOf(actor: Actor): MarkKind {
    const kind = actor.interaction?.kind;
    if ((actor as Actor & { hostile?: boolean }).hostile) return "foe";
    if (kind === "pickup") return "item";
    if (kind === "exit" || kind === "enter" || kind === "roof") return "way";
    return "friend";
  }

  /**
   * Everything the open map should mark. Built here rather than every frame:
   * the map is modal, so this runs while the world is stopped and the cost is
   * paid once per keypress instead of sixty times a second.
   */
  private mapState(): MapState {
    const cam = { x: this.cam.x, y: this.cam.y, yaw: this.cam.yaw };
    if (this.interior && !this.onRoof) {
      return {
        cam,
        place: this.hud.place,
        plan: {
          rows: this.interior.plan,
          cell: CELL,
          leyCellX: this.interior.leyCellX,
        },
        marks: this.interior.actors
          .filter((a) => !this.taken.has(a.id) && !this.enemyDeaths.has(a.id))
          .map((a) => ({ x: a.x, y: a.y, kind: this.markOf(a) })),
      };
    }
    const near = (x: number, y: number) =>
      Math.hypot(x - this.cam.x, y - this.cam.y) <= MAP_MARK_RANGE;
    return {
      cam,
      place: this.hud.place,
      marks: [
        ...this.denizens.filter(
          (d) => !this.enemyDeaths.has(d.id) && near(d.x, d.y),
        ).map((d) => ({
          x: d.x,
          y: d.y,
          kind: (d.hostile ? "foe" : "friend") as MarkKind,
        })),
        ...this.wraiths
          .filter((w) => !this.enemyDeaths.has(w.id) && near(w.x, w.y))
          .map((w) => ({ x: w.x, y: w.y, kind: "foe" as MarkKind })),
      ],
    };
  }

  render(screen: Screen): void {
    // A room with its own light paints in its own table. Otherwise indoors
    // the camera is in room coordinates, so a building takes the palette of
    // the ground it stands on rather than of the origin.
    const room = this.room();
    const ground = room ? this.doorstep : this.cam;
    const house = room?.material === "timber" && lowSun() && !this.mapOpen;
    screen.palette = house
      ? roomPalette(room)
      : (sixteenBit() && room && room.material !== "timber" ? HALL : room?.palette) ?? paletteAt(ground.x, ground.y);
    const overlay = this.overlay();
    // The haloed actor is the one the key would act on — the same test the
    // prompt uses, so the two can never disagree about what you are near.
    const near = this.talk ? null : this.nearby();
    const halo = <T extends Actor>(a: T) =>
      a.id === near?.id && a.id !== "wyrm" ? { ...a, highlight: true } : a;
    this.refreshPanel();
    if (this.mapOpen) {
      drawAreaMap(screen, this.mapState());
      return;
    }
    if (this.onRoof) {
      // The outdoor renderer, eye raised to the leads: the moor below is the
      // real one, only the battlements are local scenery.
      renderFrame(
        screen,
        this.cam,
        [...ROOF_PROPS, ...ROOF_ACTORS.map(halo)],
        this.hud,
        this.t,
        overlay,
        OMIT_ON_ROOF,
        ROOF_PLATFORM,
        this.lightning ?? undefined,
        this.doors,
      );
      return;
    }
    if (this.interior) {
      const visible = this.interior.actors
        .filter((a) => !this.taken.has(a.id) && !this.enemyDeaths.has(a.id))
        .map(halo);
      renderInterior(
        screen,
        this.interior,
        this.cam,
        this.deathEntities(),
        this.t,
        visible,
      );
      if (this.lightning) drawLightning(screen, this.cam, this.t, this.lightning);
      drawOverlay(screen, this.hud, this.t, overlay);
      return;
    }
    const visibleWraiths = this.wraiths
      .filter((w) => !this.enemyDeaths.has(w.id))
      .map((w) => ({
        ...w,
        energy: this.inZapRange(w)
          ? (this.enemyEnergy.get(w.id) ?? ENEMY_MAX_ENERGY) / ENEMY_MAX_ENERGY
          : undefined,
      }));
    const visibleDenizens = this.denizens.filter((d) => !this.enemyDeaths.has(d.id)).map((d) =>
      halo(
        d.hostile && this.inZapRange(d)
          ? {
              ...d,
              energy:
                (this.enemyEnergy.get(d.id) ?? ENEMY_MAX_ENERGY) / ENEMY_MAX_ENERGY,
            }
          : d,
      ),
    );
    renderFrame(
      screen,
      this.cam,
      [...visibleWraiths, ...visibleDenizens, ...this.deathEntities()],
      this.hud,
      this.t,
      overlay,
      undefined,
      undefined,
      this.lightning ?? undefined,
      this.doors,
    );
  }

  private inZapRange(actor: Billboard): boolean {
    return Math.hypot(actor.x - this.cam.x, actor.y - this.cam.y) <= LIGHTNING_RANGE;
  }

  private deathEntities(): Billboard[] {
    const scope = this.scope();
    const entities: Billboard[] = [];
    for (const death of this.enemyDeaths.values()) {
      if (death.scope !== scope) continue;
      const entity = deathBillboard(death.actor, death.at, this.t, death.style);
      if (entity) entities.push(entity);
    }
    return entities;
  }
}
