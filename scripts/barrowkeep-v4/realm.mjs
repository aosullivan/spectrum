// The whole world: 64 rooms, laid out by hand on two grids of eight by four.
// Outside, the castle's walls stand along the north with the woods below them;
// inside, two floors of halls lie over two of cellars. Rows go round at the
// ends. The only way between the two is the Barbican's gate.
//
// A room is written down as what is different about it. Its openings are not:
// they come from the links between rooms, so the two sides of a way through
// cannot disagree.
import { BLU, RED, GRN, CYA, YEL, WHT, MAG, BR } from "./screen.mjs";
import * as A from "./art.mjs";
import * as HK from "./highkeep.mjs";
import { ISLANDS, FACES, FACE_CELLS, throne } from "./landmarks.mjs";
import { at, depthOf } from "./rooms.mjs";
import { THORNS, GRILLE, STRONGROOM, OAK, ROCKS, blaze } from "./figures.mjs";
import { PRIZES, BARRIERS } from "./story.mjs";
import { panel } from "./panel.mjs";
import { STONE } from "./torchlight.mjs";

/*
 * Between two rooms side by side: u the upper lane is open, l the lower, b both,
 * - neither; the eighth goes round to the first. Under each room: the tile where
 * its south way out begins, which is where the room below has its north door.
 */
const GROUNDS = {
  rooms: ["wtower longwall smithy barbican kennels eastwall etower postern", "orchard masons curtain tiltyard wellyard gallows breach brambles", "hollowoak bailey crossways greenlane wallow wolfrun mere stones", "deepwood barrow thorngate oldroad chapelruin darkhollow felled witchstone"],
  across: ["ubuublu-", "uubu-lbu", "lub-ubl-", "b-lb-u-u"],
  down: [[3, null, 8, 7, 11, null, 4, 7], [5, null, 7, null, 4, 10, null, 6], [null, 6, null, 9, null, 5, null, 3], Array(8).fill(null)],
};
const CASTLE = {
  rooms: ["chapel library solar highseat armoury gallery nursery bedchamber", "buttery kitchens passage hall feasting trophy guardroom cloister", "cellar larder dungeon undercroft crypt ossuary cistern treasury", "kings rootcellar oubliette bonepit sump lowtombs blackwater forgotten"],
  across: ["bu--bulu", "lbuublu-", "ulbu-bul", "--ulub-u"],
  down: [[9, null, 1, 13, 5, null, 13, null], [2, null, null, "gate", 11, null, 6, null], [null, 6, null, 11, 2, null, null, 6], Array(8).fill(null)],
};

/*
 * walls: [first tile, how many, what] along the middle of the room; what is a
 * landmark, or nothing for a plain wall. bars: walls across the upper lane or
 * the lower, which make him go round. face: what is set in the north wall and
 * at which cell. bays: the same for the castle, four to a wall. arches: below
 * ground, three.
 */
const W = "wall", G = "grounds", C = "castle", U = "below";
const ROOM = {
  wtower:    [W, "THE WEST TOWER", { walls: [[3, 9]], face: { drum: [2, 11], shields: [17], banner: [25] } }],
  longwall:  [W, "THE LONG WALL", { flame: null, bars: [[10, "u"]], walls: [[0, 5], [8, 6]], face: { buttress: [2, 10, 20, 28], banner: [5, 23], arms: [13] } }],
  smithy:    [W, "THE SMITHY", { walls: [[3, 2, "smith"], [8, 8]], face: { buttress: [1, 12, 28], forge: [5], shields: [18] } }],
  barbican:  [W, "THE BARBICAN", {}],
  kennels:   [W, "THE KENNELS", { bars: [[10, "u"]], walls: [[0, 6], [9, 4]], face: { kennels: [3, 15], buttress: [12, 29], banner: [24] } }],
  eastwall:  [W, "THE EAST WALL", { bars: [[9, "l"]], walls: [[0, 4], [7, 6]], face: { buttress: [4, 14, 26], banner: [8, 20] } }],
  etower:    [W, "THE EAST TOWER", { walls: [[3, 10]], face: { banner: [3], arms: [9], drum: [17, 26] } }],
  postern:   [W, "THE POSTERN", { walls: [[0, 5], [9, 7]], face: { buttress: [2, 8, 22, 28], shields: [13] } }],
  orchard:   [G, "THE OLD ORCHARD", { bars: [[10, "u"]], walls: [[3, 3], [8, 5]] }],
  masons:    [W, "THE MASONS YARD", { walls: [[3, 2, "ruin"], [8, 5]], face: { buttress: [3, 26], breach: [10], banner: [21] } }],
  curtain:   [W, "THE CURTAIN WALL", { walls: [[3, 4], [9, 2, "soldier"], [13, 3]], face: { buttress: [1, 12, 21, 29], banner: [6, 24] } }],
  tiltyard:  [W, "THE TILT YARD", { walls: [[2, 3], [7, 2, "quintain"], [11, 5]], face: { buttress: [2, 28], banner: [7, 22] } }],
  wellyard:  [W, "THE WELL YARD", { walls: [[0, 3], [6, 2, "well"], [11, 5]], face: { buttress: [2, 29], shields: [8], drum: [16] } }],
  gallows:   [W, "GALLOWS GREEN", { walls: [[3, 2, "gibbet"], [7, 2, "raven"], [11, 2]], face: { buttress: [2, 16, 28], cage: [8], banner: [21] } }],
  breach:    [W, "THE BREACH", { bars: [[12, "u"]], walls: [[3, 4], [10, 4]], face: { buttress: [2, 28], breach: [16] } }],
  brambles:  [G, "THE BRAMBLE DITCH", { walls: [[2, 3], [9, 7]] }],
  hollowoak: [G, "THE HOLLOW OAK", { walls: [[3, 2, "wise"], [7, 2, "oak"], [11, 2]] }],
  bailey:    [G, "THE OUTER BAILEY", { walls: [[0, 3], [6, 4], [13, 3]], stone: 11 }],
  crossways: [G, "THE CROSSWAYS", { walls: [[3, 2], [7, 2, "cross"], [11, 3]] }],
  greenlane: [G, "THE GREEN LANE", { bars: [[6, "u"]], walls: [[3, 10]] }],
  wallow:    [G, "THE BOARS WALLOW", { walls: [[4, 3], [9, 4]], pools: [[92, 128, 44, 12]] }],
  wolfrun:   [G, "THE WOLF RUN", { bars: [[8, "u"]], walls: [[0, 4], [7, 5]], eyes: 1 }],
  mere:      [G, "THE MERE", { walls: [[0, 3], [12, 4]], pools: [[120, 104, 66, 36]] }],
  stones:    [G, "STANDING STONES", { walls: [[3, 2, "stones"], [7, 2, "stones"], [11, 2, "stones"]] }],
  deepwood:  [G, "THE DEEP WOOD", { bars: [[10, "u"]], walls: [[0, 3], [5, 2, "dagda"], [9, 4]], eyes: 1 }],
  barrow:    [G, "THE BARROW", { walls: [[3, 2, "stones"], [7, 2, "dolmen"], [11, 2, "stones"]] }],
  thorngate: [G, "THE THORN GATE", { bars: [[6, "l"]], walls: [[3, 8]] }],
  oldroad:   [G, "THE OLD ROAD", { walls: [[3, 4], [9, 4]], stone: 7, bars: [[4, "u"]] }],
  chapelruin: [G, "THE RUINED CHAPEL", { walls: [[2, 2, "ruin"], [7, 2, "brigid"], [11, 2, "cross"]] }],
  darkhollow: [G, "THE GRAVEYARD", { walls: [[3, 2, "graves"], [7, 2, "graves"], [11, 2, "graves"]], eyes: 1 }],
  felled:    [G, "THE OPEN GRAVES", { walls: [[3, 2, "graves"], [7, 2, "knight"], [11, 2, "graves"]] }],
  witchstone: [G, "THE WITCH STONE", { walls: [[7, 2, "idol"]], eyes: 1 }],

  chapel:    [C, "THE CHAPEL", { walls: [[3, 2, "knight"], [7, 2, "bell"], [11, 2, "knight"]], bays: ["window", "altar", "window", "banner"] }],
  library:   [C, "THE LIBRARY", { walls: [[3, 3], [8, 8]], bays: ["books", "window", "books", "books"] }],
  solar:     [C, "THE SOLAR", { walls: [[0, 5], [9, 4]], bays: ["window", "tapestry", "window", "fireplace"] }],
  highseat:  [C, "THE HIGH SEAT", { walls: [[3, 3], [10, 3]], bays: ["window", null, null, "window"], throne: 1 }],
  armoury:   [C, "THE ARMOURY", { walls: [[3, 2, "lugh"], [8, 5]], bays: ["arms", "shields", "arms", "window"] }],
  gallery:   [C, "THE GALLERY", { walls: [[0, 5], [7, 2, "bell"], [11, 5]], bays: ["tapestry", "window", "tapestry", "window"] }],
  nursery:   [C, "THE NURSERY", { bars: [[8, "l"]], walls: [[0, 4], [7, 4]], bays: ["bed", "window", "bed", "window"] }],
  bedchamber: [C, "THE BEDCHAMBER", { bars: [[7, "l"]], walls: [[3, 10]], bays: ["window", "bed", "fireplace", "tapestry"] }],
  buttery:   [C, "THE BUTTERY", { walls: [[3, 2, "tuns"], [8, 5]], bays: ["casks", "window", null, "casks"] }],
  kitchens:  [C, "THE KITCHENS", { bars: [[11, "u"]], walls: [[3, 2, "table"], [7, 2, "cook"], [11, 2]], bays: ["fireplace", "casks", "fireplace", "window"] }],
  passage:   [C, "THE DARK PASSAGE", { bars: [[5, "u"]], walls: [[2, 5], [10, 6]], bays: [null, "banner", "niches", "banner"] }],
  hall:      [C, "THE GREAT HALL", { bars: [[9, "u"]], walls: [[0, 6], [8, 5]], bays: ["window", "banner", "window", null] }],
  feasting:  [C, "THE FEASTING HALL", { walls: [[3, 4, "table"], [9, 2, "minstrel"]], bays: ["banner", null, "fireplace", "banner"] }],
  trophy:    [C, "THE TROPHY HALL", { bars: [[11, "l"]], walls: [[2, 3], [7, 2, "bell"], [11, 2]], bays: ["arms", "tapestry", "shields", "tapestry"] }],
  guardroom: [C, "THE GUARD ROOM", { bars: [[4, "u"]], walls: [[3, 3], [8, 2, "lever"]], bays: ["arms", "window", "shields", null] }],
  cloister:  [C, "THE CLOISTER", { walls: [[0, 3], [5, 2, "lady"], [9, 2, "well"], [13, 3]], bays: ["window", "window", "window", "window"] }],

  cellar:    [U, "THE WINE CELLAR", { walls: [[3, 2, "tuns"], [8, 2, "tuns"]], arches: [null, "casks", "casks"] }],
  larder:    [U, "THE COLD LARDER", { bars: [[9, "l"]], walls: [[0, 4], [7, 5]], arches: ["casks", "cage", "casks"] }],
  dungeon:   [U, "THE DUNGEON", { bars: [[5, "l"]], walls: [[3, 4], [9, 2, "prisoner"], [13, 3]], arches: ["chains", "cage", "chains"] }],
  undercroft: [U, "THE UNDERCROFT", { walls: [[0, 5], [7, 6]], arches: ["skulls", "tomb", "grate"], pools: [[184, 128, 50, 13]] }],
  crypt:     [U, "THE CRYPT", { walls: [[3, 2, "knight"], [7, 2, "knight"], [11, 2, "knight"]], arches: ["tomb", "tomb", null] }],
  ossuary:   [U, "THE OSSUARY", { bars: [[10, "u"], [4, "l"]], walls: [[3, 4], [9, 4]], arches: ["skulls", "skulls", "skulls"], stacked: 1 }],
  cistern:   [U, "THE OLD CISTERN", { walls: [[0, 4], [12, 4]], arches: ["grate", null, "grate"], pools: [[128, 104, 58, 36]] }],
  treasury:  [U, "THE TREASURY", { walls: [[3, 2, "hoard"], [7, 2, "hoard"], [11, 2, "hoard"]], arches: ["cage", "tomb", "cage"] }],
  sump:      [U, "THE SUMP", { bars: [[10, "u"]], walls: [[0, 6], [9, 4]], arches: ["grate", "chains", "grate"], pools: [[120, 128, 50, 13]] }],
  rootcellar: [U, "THE ROOT CELLAR", { bars: [[4, "l"]], walls: [[2, 5], [9, 4]], arches: ["casks", null, "grate"] }],
  oubliette: [U, "THE OUBLIETTE", { bars: [[7, "u"]], walls: [[3, 10]], arches: ["cage", "chains", "cage"] }],
  bonepit:   [U, "THE BONE PIT", { flame: null, bars: [[10, "l"]], walls: [[0, 5], [8, 5]], arches: ["skulls", "chains", null], stacked: 1 }],
  kings:     [U, "THE KINGS BARROW", { walls: [[3, 2, "idol"], [11, 2, "idol"]], arches: ["spiral", "tomb", "spiral"] }],
  lowtombs:  [U, "THE LOW TOMBS", { bars: [[5, "u"], [10, "l"]], walls: [[3, 4], [9, 4]], arches: ["tomb", "tomb", "tomb"] }],
  blackwater: [U, "THE BLACK WATER", { walls: [[0, 3], [6, 3], [12, 4]], arches: ["grate", "tomb", "grate"], pools: [[72, 128, 50, 13], [184, 64, 50, 13]] }],
  forgotten: [U, "THE FORGOTTEN WAY", { bars: [[10, "u"]], walls: [[3, 3], [9, 4]], arches: ["spiral", null, "skulls"] }],
};

/** Where each thing to be picked up lies, in cells. */
export const PRIZE_IN = Object.fromEntries(PRIZES.map((p) => [p.room, p]));
export const FIRST = "curtain", HEART = "highseat", GATEHOUSE = "barbican";

// ---- from links to maps ----
const BAY = (b) => b * 8 + 2, ARCH = [3, 12, 21];
/** The cell where a north door's six begin, over a way out at this tile. */
const doorCell = (region, tile) => (region === C ? BAY(Math.floor(tile / 4)) : region === U ? ARCH.reduce((a, c) => (Math.abs(c - tile * 2) < Math.abs(a - tile * 2) ? c : a)) : tile * 2 - 1);
export const maps = {}, WORLD = {};
for (const grid of [GROUNDS, CASTLE]) grid.rooms.forEach((line, r) => line.split(" ").forEach((name, c) => {
  const id = (rr, cc) => grid.rooms[rr].split(" ")[(cc + 8) % 8], [region, title, d] = ROOM[name];
  const west = grid.across[r][(c + 7) % 8], east = grid.across[r][c], above = r > 0 ? grid.down[r - 1][c] : null, up = above === "gate" ? null : above, down = grid.down[r][c];
  const exits = [up === null ? null : id(r - 1, c), down === null ? null : down === "gate" ? GATEHOUSE : id(r + 1, c), west === "-" ? null : id(r, c - 1), east === "-" ? null : id(r, c + 1)];
  if (name === GATEHOUSE) { exits[0] = "hall"; maps[name] = HK.maps.barbican; WORLD[name] = { region, title, exits, north: 48, flame: [7, 16] }; return; }
  const solid = region === G ? "T" : "W", m = Array.from({ length: 10 }, (_, y) => Array(16).fill(y < 3 || y === 9 ? solid : ".")), fill = (x, y, n, h, v) => { for (let j = y; j < y + h; j++) for (let i = x; i < x + n; i++) m[j][i] = v; };
  for (const [x, open] of [[0, west], [15, east]]) { if (!"ub".includes(open)) fill(x, 3, 1, 4, solid); if (!"lb".includes(open)) fill(x, 5, 1, 4, solid); }
  for (const [x, n] of d.walls) fill(x, 5, n, 2, solid);
  for (const [x, lane] of d.bars ?? []) fill(x, lane === "u" ? 3 : 7, 1, 2, solid);
  const south = down === "gate" ? 6 : down;
  if (south !== null) fill(south, 9, 2, 1, ".");
  if (d.stone) fill(d.stone, 8, 2, 2, "S");
  let door = null; if (up !== null) { if (region === G) fill(up, 0, 2, 3, "."); else door = doorCell(region, up); }
  if (BARRIERS[name]?.box) { const [x, y, n, h] = BARRIERS[name].box; for (let j = y; j < y + h; j++) for (let i = x; i < x + n; i++) if (m[j][i] !== ".") throw new Error(`${name}: fire in a wall`); }
  // A brazier goes in a closed corner of the lower lane, clear of the way out: a nook under a wall if there is one.
  const closed = (x, side) => !"lb".includes(side) && m[8][x] === "." && m[8][x + 1] === "." && (south === null || Math.abs(south - x) > 2), nook = (x) => m[6][x] !== "." && m[6][x + 1] !== ".";
  const w = closed(1, west), e = closed(13, east), flame = w && nook(1) ? [3, 15] : e && nook(13) ? [27, 15] : w ? [2, 15] : e ? [28, 15] : null;
  maps[name] = m.map((l) => l.join("")); WORLD[name] = { region, title, exits, north: door !== null ? 40 : region === G && up !== null ? 8 : 40, door, up, flame, ...d };
}));
export const NAMES = [...GROUNDS.rooms, ...CASTLE.rooms].flatMap((l) => l.split(" "));

// ---- drawing ----
const pool = (s, m, [px, py, rx, ry]) => {
  for (let y = py - ry; y <= py + ry; y++) for (let x = px - rx; x <= px + rx; x++) {
    if (m[y >> 4]?.[x >> 4] !== "." ) continue;
    const d = Math.hypot((x + 0.5 - px) / rx, (y + 0.5 - py) / ry), rim = d < 1 && d > 1 - 1 / Math.min(rx, ry) - 0.01, ring = [0.62, 0.3].some((k) => Math.abs(d - k) < 0.7 / ry + 0.012);
    if (rim || (ring && (x - px + 132) % 17 < 12)) s.set(x, y, BLU | BR);
  }
};
/** Grass where nothing is: a few tufts to a room, the same every time. */
const grass = (s, m, name) => {
  let r = [...name].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7); const l = []; const next = (n) => { r = (r * 1103515245 + 12345) & 0x7fffffff; return (r >> 8) % n; };
  for (let i = 0; i < 60 && l.length < 9; i++) { const x = next(32), y = 6 + next(12); if (at(m, x >> 1, y >> 1) === "." && s.cellEmpty(x, y) && !l.some(([a, b]) => Math.abs(a - x) + Math.abs(b - y) < 5)) l.push([x, y]); }
  HK.tuft(s, l);
};
const fire = (s, d) => { if (d.flame) s.sprite(...d.flame, A.FLAME, YEL | BR); };
/** What shuts a lane, unless its flag is up. Fire burns on: it only stops being solid. */
const barrier = (s, name, open) => {
  const b = BARRIERS[name]; if (!b) return;
  if (b.what === "fire") blaze(s, b.box[0] * 2, b.box[1] * 2, b.box[2] * 2, b.box[3] * 2);
  else if (b.what === "oak") { if (!open) { s.clearCells(b.box[0] * 2, b.box[1] * 2, 4, 2); s.stamp(b.box[0] * 16, b.box[1] * 16, OAK, [GRN | BR, YEL]); } }
  else if (b.what === "strongroom" || b.what === "rocks") { if (!open) { const y = b.lane === "u" ? 6 : 14, door = b.what === "strongroom"; s.clearCells(b.tile * 2, y, 2, 4); s.stamp(b.tile * 16, y * 8, door ? STRONGROOM : ROCKS, door ? [CYA | BR, CYA | BR, YEL | BR, CYA | BR] : [WHT, CYA, WHT, CYA]); } }
  else if (b.what === "ogre") return;                 // he is there himself, and it is he who is solid
  else if (!open) { const y = b.lane === "u" ? 6 : 14; s.clearCells(b.tile * 2, y, 2, 4); s.stamp(b.tile * 16, y * 8, b.what === "thorns" ? THORNS : GRILLE, b.what === "thorns" ? GRN | BR : MAG); }
};
const islands = (s, d, plain) => { for (const [x, n, what] of d.walls) { if (what) for (let i = 0; i < n; i += 2) ISLANDS[what](s, (x + i) * 2, 10); else plain(x * 2, n * 2); } };

/** What a face is set in: its bare stone, coloured as the wall is. Fires, cloth and dark places keep their own. */
const DARK = ["kennels", "breach", "bed"];
const dress = (s, cx, w, stone, what) => {
  for (let y = 0; y < 5; y++) for (let x = cx; x < cx + w; x++) if (s.skin[y * 32 + x] < 0) {
    let ink = 0; for (let k = 0; k < 64 && !ink; k++) ink = s.get(x * 8 + (k & 7), y * 8 + (k >> 3));
    if (ink === WHT || ink === CYA) s.paint(x, y, 1, 1, stone); else if (ink === YEL) s.paint(x, y, 1, 1, HK.BARK); else if (ink === MAG) s.paint(x, y, 1, 1, [MAG | BR, BLU]);
    else if (!ink && !DARK.includes(what)) s.paint(x, y, 1, 1, stone); else if (ink === (RED | BR) && what === "shields") s.paint(x, y, 1, 1, HK.CLOTH);
  }
};
const DRAW = {
  [W](s, m, d, name) {
    HK.merlons(s, 0, 0, 32, WHT);
    for (let cy = 1; cy < 5; cy++) for (let cx = 0; cx < 32; cx++) HK.ashlar(s, cx, cy, WHT);
    HK.plinth(s, 0, 5, 32, WHT); s.paint(0, 0, 32, 1, HK.LIT_STONE); s.paint(0, 1, 32, 5, HK.RED_BRICK);
    if (d.door !== null) HK.door(s, d.door, WHT, WHT, HK.RED_BRICK);
    const used = d.door !== null ? [[d.door, 6, "door"]] : [];
    const PUT = {
      buttress: [2, (cx) => { s.clearCells(cx, 1, 2, 5); s.stamp(cx * 8, 8, HK.BUTTRESS, CYA); s.paint(cx, 1, 2, 5, HK.BLUE_TILE); }],
      banner: [4, (cx) => { s.clearCells(cx, 1, 4, 3); s.stamp(cx * 8, 8, HK.BANNER, RED | BR); s.paint(cx, 1, 4, 3, HK.CLOTH); }],
      drum: [4, (cx) => HK.drum(s, cx)],
    };
    for (const [what, where] of Object.entries(d.face)) for (const cx of where) {
      const [w, put] = PUT[what] ?? [FACE_CELLS[what] ?? 6, (x) => { FACES[what](s, x); dress(s, x, FACE_CELLS[what] ?? 6, HK.RED_BRICK, what); }], hit = used.find(([x, n]) => cx < x + n && x < cx + w);
      if (hit || cx + w > 32) throw new Error(`${name}: ${what} at ${cx} runs into ${hit?.[2] ?? "the edge"}${hit ? ` at ${hit[0]}` : ""}`); used.push([cx, w, what]); put(cx);
    }
    islands(s, d, (x, n) => {
      HK.merlons(s, x, 10, n, WHT); for (let cx = x; cx < x + n; cx++) for (const cy of [11, 12]) HK.ashlar(s, cx, cy, WHT); HK.plinth(s, x, 13, n, WHT); s.paint(x, 10, n, 1, HK.LIT_STONE); s.paint(x, 11, n, 3, HK.RED_BRICK);
      for (const cx of n > 7 ? [x + 2, x + n - 3] : [x + 2]) { s.stamp(cx * 8, 88, HK.LOOP, YEL | BR, { opaque: true }); s.unpaint(cx, 11, 1, 1); } if (n > 5) { const cx = x + (n >> 1) - 1 + (n > 7 ? 1 : 0); HK.ivy(s, cx, 11, 2); s.paint(cx, 11, 2, 2, HK.IVY); }
    });
    HK.plan(s, m, WHT, 6, HK.RED_BRICK, HK.LIT_STONE); s.lanes(m); fire(s, d); grass(s, m, name);
  },
  [G](s, m, d, name) {
    const wood = (x, y) => at(m, x, y) === "T" && !d.walls.some(([a, n, what]) => what && x >= a && x < a + n && (y === 5 || y === 6));
    A.thicket(s, wood, depthOf(m), GRN); HK.leaves(s, wood);
    const boles = (x, cy, n, seed) => { s.clearCells(x * 2, cy, n * 2, 2); for (let i = 0; i < n; i += 2) { s.stamp((x + i) * 16, cy * 8, HK.TRUNK, YEL); s.paint((x + i) * 2, cy, 2, 2, HK.BARK); } for (let i = 1; i < n; i += 2) if (d.eyes ? i % 4 === 1 || n < 4 : (i + seed) % 6 === 1) s.stamp((x + i) * 16, cy * 8, HK.EYES, RED | BR); };
    if (d.up !== null) { boles(0, 4, d.up, 0); boles(d.up + 2, 4, 14 - d.up, 2); } else boles(0, 4, 16, 0);
    islands(s, d, (x, n) => boles(x >> 1, 12, n >> 1, x >> 1));
    s.lanes(m); if (d.stone) s.sprite(d.stone * 2, 16, STONE, [CYA, CYA, WHT, WHT]);
    fire(s, d); for (const p of d.pools ?? []) pool(s, m, p); grass(s, m, name);
  },
  [C](s, m, d) {
    HK.withEmpty2(s);
    s.rect(0, 0, 256, 3, WHT); for (let x = 0; x < 256; x += 8) s.rect(x + 1, 4, 5, 3, WHT); s.paint(0, 0, 32, 1, HK.LIT_STONE); s.paint(0, 1, 32, 5, HK.BLUE_STONE);
    const lit = [];
    for (let b = 0; b < 4; b++) {
      const c = b * 8, what = d.bays[b]; HK.pier(s, c, 1, 4); if (d.throne && (b === 1 || b === 2)) continue;
      if (what in FACES) { FACES[what](s, BAY(b)); dress(s, BAY(b), 6, HK.BLUE_STONE, what); continue; }
      HK.arch(s, BAY(b), 1, WHT, 4);
      if (what === "window") { HK.window(s, BAY(b), 1); lit.push(BAY(b)); }
    }
    HK.plinth(s, 0, 5, 32, WHT);
    if (d.door !== null) HK.door(s, d.door, WHT, WHT, HK.BLUE_STONE);
    d.bays.forEach((what, b) => {
      if (what === "banner") { HK.brickIn(s, BAY(b)); s.clearCells(BAY(b) + 1, 3, 4, 2); s.stamp((BAY(b) + 1) * 8, 24, [1, 3, 5, 6, 7, 8, 9, 10, 11, 12, 13, 15, 16, 18, 21, 22].map((i) => HK.BANNER[i]), RED | BR); s.paint(BAY(b) + 1, 3, 4, 2, HK.CLOTH); }
      if (what === "niches") { HK.brickIn(s, BAY(b)); s.clearCells(BAY(b) + 1, 3, 4, 2); for (const k of [1, 3]) s.stamp((BAY(b) + k) * 8, 24, HK.NICHE, MAG); s.paint(BAY(b) + 1, 3, 4, 2, HK.RED_BRICK); }
    });
    if (d.throne) { s.clearCells(8, 1, 16, 4); HK.pier(s, 9, 1, 4); HK.pier(s, 21, 1, 4); for (const cx of [8, 20]) { s.paint(cx, 1, 4, 4, HK.BLUE_STONE); s.paint(cx + 1, 1, 2, 1, HK.BLUE_TILE); } HK.plinth(s, 0, 5, 32, WHT); throne(s, 12); }
    islands(s, d, (x, n) => {
      HK.merlons(s, x, 10, n, WHT);
      for (let i = 0; i < n; i += 4) { s.stamp((x + i) * 8, 88, HK.NICHE, MAG); if (i + 2 < n) HK.brick(s, (x + i + 2) * 8, 88, 16, 16, MAG); }
      HK.plinth(s, x, 13, n, MAG); s.paint(x, 10, n, 1, HK.LIT_STONE); s.paint(x, 11, n, 3, HK.RED_BRICK);
    });
    HK.plan(s, m, WHT, 6, HK.BLUE_STONE, HK.LIT_STONE); s.lanes(m); fire(s, d);
    for (const cx of lit) HK.moonfall(s, m, cx, 6, 4);
    if (d.throne) for (let y = 48; y < 144; y++) for (let x = 112; x < 144; x++) if (m[y >> 4][x >> 4] === ".") { const u = Math.abs(x - 127.5); if (u > 14 || (u > 11 && u < 13) || (u < 9 && Math.abs(u - (y % 16 < 8 ? y % 8 : 8 - (y % 8))) < 0.9)) s.set(x, y, RED); }
    HK.lozenge(s, m);
  },
  [U](s, m, d) {
    for (let cx = 0; cx < 32; cx++) if (cx % 3 !== 1) s.stamp(cx * 8, 0, HK.DRIP, BLU); else s.h(cx * 8, 0, 8, BLU), s.h(cx * 8, 1, 8, BLU);
    HK.brick(s, 0, 8, 256, 32, BLU); HK.plinth(s, 0, 5, 32, BLU); s.paint(0, 0, 32, 6, HK.OLD_BRICK);
    ARCH.forEach((c, i) => {
      const what = d.door === c ? "stair" : d.arches[i]; if (!what) throw new Error("an arch with nothing in it");
      if (what in FACES) { FACES[what](s, c); dress(s, c, 6, HK.BLUE_TILE, what); return; }
      s.clearCells(c, 1, 6, 5); HK.arch(s, c, 1, CYA); HK.hollow(s, c, HK.BLUE_TILE);
      if (what === "stair") s.stamp((c + 1) * 8, 24, HK.STAIR, WHT); if (what === "tomb") s.stamp((c + 1) * 8, 28, HK.TOMB, WHT);
      if (what === "grate") for (let y = 24; y < 46; y++) for (let x = (c + 1) * 8; x < (c + 5) * 8; x++) if (x % 8 < 2 || y % 11 < 2) s.set(x, y, MAG);
    });
    for (const cx of [0, 10, 28]) if (cx) s.sprite(cx - (cx === 10 ? 1 : 0), 2, HK.CANDLES, YEL | BR);
    islands(s, d, (x, n) => {
      HK.merlons(s, x, 10, n, CYA); HK.brick(s, x * 8, 88, n * 8, 16, BLU); HK.plinth(s, x, 13, n, BLU); s.paint(x, 10, n, 1, HK.BLUE_TILE); s.paint(x, 11, n, 3, HK.OLD_BRICK);
      if (d.stacked) { const t = { clearCells() {}, stamp: (a, b, rows, ink) => { const cx = a / 8, cy = b / 8 + 10; if (cx < x + n && cy < 13) { s.clearCells(cx, cy, 1, 1); s.stamp(a, cy * 8, rows, ink); } } }; for (let cx = x; cx < x + n; cx += 6) FACES.skulls(t, cx); }
      else for (let cx = x + 1 + ((n - 2) % 6 >> 1); cx + 4 <= x + n; cx += 6) { s.clearCells(cx, 11, 4, 2); s.stamp(cx * 8, 88, HK.LOCULUS, CYA); s.paint(cx, 11, 4, 2, HK.BLUE_TILE); }
    });
    HK.plan(s, m, CYA, 6, HK.BLUE_TILE); s.lanes(m); fire(s, d);
    for (const p of d.pools ?? []) pool(s, m, p);
    for (const cx of [9, 28]) if ([0, 1].every((k) => s.cellEmpty(cx + k, 6) && s.cellEmpty(cx + k, 7))) for (let i = 0; i < 4; i++) s.h(cx * 8 + 3 + i, 50 + i * 4, 10 - i * 2, YEL);
  },
};
/** Draw a room into s. `gateOpen` matters only to the Barbican. */
export function draw(name, s, { gateOpen = false, open = false } = {}) {
  if (name === GATEHOUSE) { if (gateOpen) s.open = true; HK.barbican(s); return s; }
  const d = WORLD[name]; if (!d) throw new Error(`no room called ${name}`);
  DRAW[d.region](s, maps[name], d, name); barrier(s, name, open); panel(s, d.title, { motif: HK.motif, held: s.bare ? [0, 0, 0, 0] : [1, 1, 0, 0] });
  return s;
}
