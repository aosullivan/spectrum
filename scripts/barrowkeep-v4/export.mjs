// Turn the High Keep rooms into C, writing the generated block of games/barrowkeep.c.
//
// No room is redrawn in C. Each is the mockup's own pixels, cut into 8x8 cells,
// the cells gathered into 16x16 tiles, and each room's 16x10 map of tiles
// packed. So the game cannot drift from the art, and `check()` in world.mjs has
// to pass before anything is written.
import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { Screen, WHT, RED, YEL, CYA, BR } from "./screen.mjs";
import * as A from "./art.mjs";
import * as HK from "./highkeep.mjs";
import { ROOMS, SOLID, FLOOR, states, check } from "./world.mjs";

const ROOT = path.resolve(import.meta.dirname, "../..");
const { WORLD } = HK;
/** A room as it stands empty: no cast, no crown piece, both sockets bare. */
export function bareRoom(name = "curtain") { const s = new Screen(); s.play = true; s.bare = true; HK[name](s); s.finish(`${name} (bare)`); return s; }
export function cellBytes(s, cx, cy) { const o = []; for (let j = 0; j < 8; j++) { let b = 0; for (let i = 0; i < 8; i++) if (s.get(cx * 8 + i, cy * 8 + j)) b |= 0x80 >> i; o.push(b); } return o; }
/** Our ink number to a Spectrum attribute: bright moves from bit 3 to bit 6, paper stays black. */
export const attrOf = (a) => (a & 7) | (a & 8 ? 0x40 : 0);

/**
 * A room map packed small. 0nnnnnnn: n tiles follow. 10nnnnnn d: repeat n from
 * d back. 11nnnnnn: n the same as the room this one is `like`. Shortest by
 * dynamic programming, not greedily.
 */
export function pack(a, like) {
  const n = a.length, cost = Array(n + 1).fill(Infinity), how = []; cost[n] = 0;
  for (let i = n - 1; i >= 0; i--) {
    const take = (c, h) => { if (c < cost[i]) { cost[i] = c; how[i] = h; } };
    for (let l = 1; l <= 127 && i + l <= n; l++) take(1 + l + cost[i + l], ["lit", l]);
    for (let l = 1; like && l <= 63 && i + l <= n && a[i + l - 1] === like[i + l - 1]; l++) take(1 + cost[i + l], ["like", l]);
    for (let d = 1; d <= i; d++) for (let l = 1; l <= 63 && i + l <= n && a[i + l - 1] === a[i + l - 1 - d]; l++) take(2 + cost[i + l], ["back", l, d]);
  }
  const o = []; for (let i = 0; i < n; i += how[i][1]) { const [k, l, d] = how[i]; if (k === "lit") o.push(l, ...a.slice(i, i + l)); else if (k === "back") o.push(0x80 | l, d); else o.push(0xc0 | l); }
  return o;
}
export function unpack(b, like) { const o = []; for (let i = 0; o.length < 160;) { const c = b[i++]; if (c < 0x80) { o.push(...b.slice(i, i + c)); i += c; } else if (c < 0xc0) { const d = b[i++]; for (let k = c & 63; k; k--) o.push(o[o.length - d]); } else for (let k = c & 63; k; k--) o.push(like[o.length]); } return o; }

function generate() {
  const { problems } = check(); if (problems.length) throw new Error(`the world does not join up:\n  ${problems.join("\n  ")}`);
  const chars = [], attrs = [], seen = new Map();
  const add = (bytes, attr) => { if (!bytes.some(Boolean)) attr = 0; const k = bytes.join() + "/" + attr; if (!seen.has(k)) { seen.set(k, chars.length); chars.push(bytes); attrs.push(attr); } return seen.get(k); };
  const cellOf = (s, cx, cy) => add(cellBytes(s, cx, cy), attrOf(s.attr[cy * 32 + cx]));
  add([0, 0, 0, 0, 0, 0, 0, 0], 0);
  // The panel and everything on it goes first, so the panel can use byte indexes.
  const lift = (rows, ink) => { const t = new Screen(); t.stamp(0, 0, rows, ink); const w = Math.ceil(rows[0].length / 8), h = Math.ceil(rows.length / 8), o = []; for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) o.push(add(cellBytes(t, x, y), attrOf(ink))); return o; };
  const shard = lift(A.SHARD, YEL | BR), heart = lift(A.HEART, RED | BR)[0], heartOut = lift(A.HEART_OUT, RED | BR)[0], helm = lift(A.HELM, WHT)[0];
  const crown = [0, 1, 2, 3].map((i) => lift(A.CROWN.map((r) => r.slice(i * 8, i * 8 + 8)), YEL | BR));
  const glyph = (ch, ink) => { const t = new Screen(); A.text(t, 0, 0, ch, ink); return add(cellBytes(t, 0, 0), attrOf(ink)); };
  const digit = [..."0123456789"].map((d) => glyph(d, CYA)), WHOLE = "THE CROWN IS WHOLE";
  const names = [...new Set(ROOMS.map((r) => WORLD[r].title)), WHOLE];
  if (names.some((n) => n.length > 18)) throw new Error("show_title clears 18 columns");
  const titles = names.map((t) => [...t].map((c) => glyph(c, YEL)));
  const bare = Object.fromEntries(ROOMS.map((r) => [r, bareRoom(r)]));
  const empty = bareRoom("bailey"), panel = [];          // the bailey is drawn holding nothing
  for (let cy = 20; cy < 24; cy++) for (let cx = 0; cx < 32; cx++) panel.push(cy === 23 ? 0 : cellOf(empty, cx, cy));
  if (chars.length > 256) throw new Error(`the panel needs ${chars.length} cells, more than a byte can index`);
  const uiCells = chars.length;

  const tiles = [], byKey = new Map(), mapOf = {}, report = [];
  for (const r of ROOMS) {
    const s = bare[r], st = states(r), t0 = tiles.length, c0 = chars.length;
    mapOf[r] = Array.from({ length: 160 }, (_, i) => {
      const at = [0, 1, 2, 3].map((k) => [(i % 16) * 2 + (k & 1), (i >> 4) * 2 + (k >> 1)]);
      const t = [at.map(([x, y]) => cellOf(s, x, y)), at.map(([x, y]) => st[y * 32 + x])], k = JSON.stringify(t);
      if (!byKey.has(k)) { byKey.set(k, tiles.length); tiles.push(t); } return byKey.get(k);
    });
    report.push([r, chars.length - c0, tiles.length - t0]);
  }
  if (tiles.length > 256 || chars.length > 1024) throw new Error(`${tiles.length} tiles, ${chars.length} cells: split the tiles by region`);
  const packed = ROOMS.map((r) => { const like = mapOf[WORLD[r].like], b = pack(mapOf[r], like); if (unpack(b, like).join() !== mapOf[r].join()) throw new Error(`${r} does not unpack to itself`); return b; });
  const at = packed.reduce((o, b) => [...o, o.at(-1) + b.length], [0]).slice(0, -1);
  report.forEach(([r, c, t], i) => console.log(`  ${r.padEnd(11)} ${String(packed[i].length).padStart(3)} bytes packed, bringing ${c} new cells and ${t} new tiles`));
  const artBytes = chars.length * 9 + tiles.length * 6;
  console.log(`  ${chars.length} cells (${uiCells} for the panel), ${tiles.length} tiles: ${artBytes} bytes of art, ${packed.flat().length} of maps`);

  // The portcullis, row by row, and the spiked foot that climbs as it lifts.
  const grille = bare.barbican.gate, rows = [4, 5, 6, 7].map((y) => grille.filter((c) => c[1] === y).map((c) => c[0]));
  for (const x of rows) if (!x.length || x.at(-1) - x[0] !== x.length - 1) throw new Error("the portcullis has a hole in it");
  const spike = cellOf(bare.barbican, rows[3][0], 7); for (const x of rows[3]) if (cellOf(bare.barbican, x, 7) !== spike) throw new Error("the spikes do not repeat");

  const link = (l) => (l === null ? 255 : l[0] === "^" ? 128 | ROOMS.indexOf(l.slice(1)) : ROOMS.indexOf(l));
  const each = (f) => ROOMS.map((r) => f(WORLD[r])), KIND = ["BOAR", "HOUND", "GUARD", "CROW", "BAT"];
  // Ink and cut masks. The cut is the ink fattened by one pixel: walk() in screen.mjs.
  const masks = (rows) => {
    const w = rows[0].length, on = (x, y) => rows[y]?.[x] === "#", o = [];
    for (let y = 0; y < rows.length; y++) for (let b = 0; b < w; b += 8) { let ink = 0, cut = 0; for (let i = 0; i < 8; i++) { const x = b + i, k = 0x80 >> i; if (on(x, y)) ink |= k; if (on(x, y) || on(x - 1, y) || on(x + 1, y) || on(x, y - 1) || on(x, y + 1)) cut |= k; } o.push(cut, ink); }
    return o;
  };
  // One facing each, end to end; the game mirrors the lot at boot, to the same
  // offsets. The hero faces right as drawn and everyone else left. The swing is
  // the only one three bytes wide, so it goes last.
  const cast = { HERO_STAND: A.HERO, HERO_PASS: A.HERO_PASS, HERO_STRIDE: A.HERO_STRIDE, BOAR_A: A.BOAR, BOAR_B: A.BOAR_TROT, HOUND_A: A.HOUND, HOUND_B: A.HOUND_RUN, GUARD_A: A.GUARD, GUARD_B: A.GUARD_STEP, CROW_A: A.CROW, CROW_B: A.CROW_FLAP, BAT_A: A.BAT, BAT_B: A.BAT_FLAP, HERO_SWING: A.HERO_SWING };
  const sprites = [], where = []; let narrow = 0;
  for (const [n, rows] of Object.entries(cast)) { const w = rows[0].length; if (w !== (n === "HERO_SWING" ? 24 : 16)) throw new Error(`${n} is ${w} wide`); where.push(`#define ${n} ${sprites.length}`); sprites.push(...masks(rows)); if (w === 16) narrow += rows.length; }
  const arr = (name, v, type = "uint8_t") => `static const ${type} ${name}[${v.length}] = {\n${v.reduce((l, x, i) => (i % 16 ? (l[l.length - 1] += `,${x}`) : l.push(`    ${x}`), l), []).join(",\n")}\n};`;
  const pairs = tiles.map(([, s]) => s.reduce((v, x, k) => v | (x << (k * 2)), 0));
  if (SOLID > 3 || FLOOR !== 0) throw new Error("states are packed two bits each");
  return [
    `#define CHAR_COUNT ${chars.length}`, `#define TILE_COUNT ${tiles.length}`, `#define ROOM_COUNT ${ROOMS.length}`,
    arr("CHAR_BITS", chars.flat()), arr("CHAR_ATTR", attrs),
    "/* A tile is four cells: low bytes, the bits above them, and two bits of state each. */",
    arr("TILE_CELL", tiles.flatMap(([c]) => c.map((x) => x & 255))), arr("TILE_HIGH", tiles.map(([c]) => c.reduce((v, x, k) => v | ((x >> 8) << (k * 2)), 0))), arr("TILE_STATE", pairs),
    arr("ROOM_DATA", packed.flat()), arr("ROOM_AT", at, "uint16_t"), arr("ROOM_LIKE", each((d) => (d.like ? ROOMS.indexOf(d.like) : 255))),
    "/* north, south, west, east. 255: no way. 128 + room: come out of its north door. */",
    arr("ROOM_EXIT", ROOMS.flatMap((r) => WORLD[r].exits.map(link))), arr("ROOM_NORTH", each((d) => d.north)),
    arr("ROOM_FOE", each((d) => KIND.indexOf(d.foe[0]))), arr("ROOM_FOE_X", each((d) => d.foe[1])), arr("ROOM_FOE_Y", each((d) => d.foe[2])),
    "/* which quarter of the crown lies here, as a bit; the two outdoor quarters are 1 and 2 */",
    arr("ROOM_PIECE", ROOMS.map((r) => ({ bailey: 1, curtain2: 2, hall: 4, undercroft: 8 })[r] ?? 0)), arr("ROOM_PIECE_CX", each((d) => d.piece?.[0] ?? 0)), arr("ROOM_PIECE_CY", each((d) => d.piece?.[1] ?? 0)),
    ...["CURTAIN", "BAILEY", "CURTAIN2", "BARBICAN", "HALL", "UNDERCROFT"].map((n, i) => { if (ROOMS[i].toUpperCase() !== n) throw new Error(n); return `#define ROOM_${n}_ID ${i}`; }),
    `#define CH_SPIKE ${spike}`, arr("GATE_X0", rows.map((x) => x[0])), arr("GATE_X1", rows.map((x) => x.at(-1))),
    arr("PANEL", panel), arr("TITLE_TEXT", titles.flat()), arr("TITLE_AT", titles.reduce((o, x) => [...o, o.at(-1) + x.length], [0])), `#define TITLE_WHOLE ${names.length - 1}`, arr("ROOM_TITLE", each((d) => names.indexOf(d.title))),
    arr("SHARD_CHARS", shard), `#define CH_HEART ${heart}`, `#define CH_HEART_OUT ${heartOut}`, `#define CH_HELM ${helm}`,
    arr("CROWN_CHARS", crown.flat()), arr("DIGIT_CHARS", digit),
    arr("SPRITES", sprites), ...where, `#define SPRITE_BYTES ${sprites.length}`, `#define NARROW_ROWS ${narrow}`, `#define WIDE_ROWS ${cast.HERO_SWING.length}`,
  ].join("\n");
}
if (import.meta.main) {
  const file = path.join(ROOT, "games", "barrowkeep.c"), src = readFileSync(file, "utf8");
  const a = "/* BEGIN GENERATED ART - scripts/barrowkeep-v4/export.mjs */", b = "/* END GENERATED ART */";
  const i = src.indexOf(a), j = src.indexOf(b); if (i < 0 || j < 0) throw new Error("no generated-art markers in games/barrowkeep.c");
  const out = generate(); writeFileSync(file, src.slice(0, i) + a + "\n" + out + "\n" + src.slice(j));
  console.log("art -> games/barrowkeep.c");
}
