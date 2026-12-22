// Turn the High Keep rooms into C, writing the generated block of games/barrowkeep.c.
//
// No room is redrawn in C. Each is the mockup's own pixels, cut into 8x8 cells,
// the cells gathered into 16x16 tiles, and the room kept as a 16x10 map of
// those. So the game cannot drift from the art, and `check()` in world.mjs has
// to pass before anything is written. A region's rooms and art share one of the
// 128's spare banks.
import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { Screen, WHT, RED, YEL, CYA, MAG, BR } from "./screen.mjs";
import * as A from "./art.mjs";
import { WORLD, HEART, GATEHOUSE, draw } from "./realm.mjs";
import * as F from "./figures.mjs";
import { FLAGS, PRIZES, SPOTS, HOW, ACTS, SOUNDS, LINES, LAIRS, BARRIERS, GOALS, boxOf } from "./story.mjs";
import { soundTable, SOUND_BYTES } from "./sounds.mjs";
import { ROOMS, SOLID, FLOOR, states, check, ways, HERE } from "./world.mjs";

const ROOT = path.resolve(import.meta.dirname, "../..");
/** A room as it stands empty: no cast, no crown piece, both sockets bare. */
export function bareRoom(name = "curtain", how) { const s = new Screen(); s.play = true; s.bare = true; draw(name, s, how); s.finish(`${name} (bare)`); return s; }
export function cellBytes(s, cx, cy) { const o = []; for (let j = 0; j < 8; j++) { let b = 0; for (let i = 0; i < 8; i++) if (s.get(cx * 8 + i, cy * 8 + j)) b |= 0x80 >> i; o.push(b); } return o; }
/** Our ink number to a Spectrum attribute: bright moves from bit 3 to bit 6, paper stays black. */
export const attrOf = (a) => (a & 7) | (a & 8 ? 0x40 : 0);

/** The 128's spare banks. 5 holds the screen, 2 the program and 0 the buffers; 7 has what every region shares. */
export const REGIONS = [{ name: "grounds", bank: 1 }, { name: "wall", bank: 3 }, { name: "castle", bank: 4 }, { name: "below", bank: 6 }];
const SHARED_BANK = 7, BANK_BYTES = 16384, MAX_ROOMS = 64, SPRITE_ROOM = 3968, CELLS_AT = 0x5b00, CELLS_ROOM = 1280, SOUNDS_ROOM = 0x7d00 - 0x7a00, HERE_ROOM = 0x7e00 - 0x7d00;
/** Creatures in the game's order: from CROW on they fly. */
export const KINDS = ["BOAR", "HOUND", "WOLF", "GUARD", "BONES", "MAGE", "CROW", "BAT"];
/** The first two open the gate. */
export const PIECES = PRIZES.slice(0, 4).map((p) => p.room);
/** What a speech looks like: four rows of thirty. */
export const SPEECH = { wide: 30, high: 4 };
export function wrap(say) {
  const rows = [""]; for (const w of say.split(/\s+/)) if ((rows.at(-1) + " " + w).trim().length <= SPEECH.wide) rows[rows.length - 1] = (rows.at(-1) + " " + w).trim(); else rows.push(w);
  if (rows.length > SPEECH.high) throw new Error(`too long to say: ${say}`); while (rows.length < SPEECH.high) rows.push(""); return rows.map((x) => x.padEnd(SPEECH.wide));
}
/** A line of the panel, already centred. Two over the longest name, so that has a gap at each end. */
const COLUMNS = 20, LETTERS = 18;
export const BOONS = ["SWIFT FEET", "NOTHING HARMS YOU", "ALL ELSE IS BLIND", "TURNED ABOUT", "ROOTED"];
/** Lines the panel can show besides a room's name. */
export const SAYS = [...BOONS, "THE CROWN IS WHOLE", "PRESS 0 TO GO ON", "PRESS 0 TO TALK", "PRESS 0 TO READ", "PRESS 0 TO PRAY", ...GOALS.map((g) => g.say)];

/** Cells of 8x8, each kept once with its colour. */
class Cells {
  constructor() { this.bits = []; this.attrs = []; this.seen = new Map(); this.add([0, 0, 0, 0, 0, 0, 0, 0], 0); }
  add(bytes, attr) { if (!bytes.some(Boolean)) attr = 0; const k = bytes.join() + "/" + attr; if (!this.seen.has(k)) { this.seen.set(k, this.bits.length); this.bits.push(bytes); this.attrs.push(attr); } return this.seen.get(k); }
  of(s, cx, cy) { return this.add(cellBytes(s, cx, cy), attrOf(s.attr[cy * 32 + cx])); }
  drawing(rows, ink) { const t = new Screen(); t.stamp(0, 0, rows, ink); const w = Math.ceil(rows[0].length / 8), h = Math.ceil(rows.length / 8), o = []; for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) o.push(this.add(cellBytes(t, x, y), attrOf(ink))); return o; }
}

function generate() {
  const { problems } = check(); if (problems.length) throw new Error(`the world does not join up:\n  ${problems.join("\n  ")}`);
  if (ROOMS.length > MAX_ROOMS) throw new Error(`room table has space for ${MAX_ROOMS}`);

  // --- what the program itself draws, always in reach ---
  const ui = new Cells();
  const shard = ui.drawing(A.SHARD, YEL | BR), heart = ui.drawing(A.HEART, RED | BR)[0], heartOut = ui.drawing(A.HEART_OUT, RED | BR)[0], helm = ui.drawing(A.HELM, WHT)[0];
  const crown = [0, 1, 2, 3].map((i) => ui.drawing(A.CROWN.map((r) => r.slice(i * 8, i * 8 + 8)), YEL | BR));
  const lit = ui.drawing(A.FLAME, YEL | BR), alt = ui.drawing(A.FLAME_ALT, YEL | BR), cold = ui.drawing(A.FLAME_COLD, WHT);
  const glyph = (ch, ink) => { const t = new Screen(); A.text(t, 0, 0, ch, ink); return ui.add(cellBytes(t, 0, 0), attrOf(ink)); };
  const digit = [..."0123456789"].map((d) => glyph(d, CYA));
  const centred = (n) => { if (n.length > LETTERS) throw new Error(`"${n}" is over ${LETTERS} letters`); const o = Array(COLUMNS).fill(0); [...n].forEach((c, i) => { o[10 - (n.length >> 1) + i] = glyph(c, YEL); }); return o; };
  const says = SAYS.map(centred);
  const goods = PRIZES.slice(4).flatMap((p) => ui.drawing(...F.GOODS[p.flag])), badge = Object.fromEntries(Object.entries(F.BADGES).map(([n, d]) => [n, ui.drawing(...d)[0]])), skull = ui.drawing(F.SKULL, MAG | BR)[0], rule = ui.drawing(["########", "........", "########"], WHT)[0];
  const spoken = [], say = (x) => { if (!x) return 0; if (!spoken.includes(x)) spoken.push(x); return spoken.indexOf(x) + 1; };
  const empty = bareRoom("bailey"), panel = [];          // the bailey is drawn holding nothing
  for (let cy = 20; cy < 24; cy++) for (let cx = 0; cx < 32; cx++) panel.push(cy === 23 ? 0 : ui.of(empty, cx, cy));
  // A room's name is set into the panel's top edge, with a gap either side of it.
  const titles = ROOMS.map((r) => { const n = WORLD[r].title, o = centred(n), from = 10 - (n.length >> 1); return o.map((c, i) => (i < from - 1 || i > from + n.length ? panel[6 + i] : c)); });
  const arrows = F.ARROWS.map((rows) => ui.add(cellBytes((() => { const t = new Screen(); t.stamp(0, 0, rows, WHT | BR); return t; })(), 0, 0), attrOf(WHT | BR)));
  if (arrows.some((c, i) => c !== arrows[0] + i)) throw new Error("the arrows are not in a row");
  // The portcullis, row by row, and the spiked foot that climbs as it lifts.
  const gatehouse = bareRoom(GATEHOUSE), rows = [4, 5, 6, 7].map((y) => gatehouse.gate.filter((c) => c[1] === y).map((c) => c[0]));
  for (const x of rows) if (!x.length || x.at(-1) - x[0] !== x.length - 1) throw new Error("the portcullis has a hole in it");
  const spike = ui.of(gatehouse, rows[3][0], 7); for (const x of rows[3]) if (ui.of(gatehouse, x, 7) !== spike) throw new Error("the spikes do not repeat");
  // --- what can happen, and what is said ---
  const flag = (f) => { if (!f) return 0; const i = FLAGS.indexOf(f); if (i < 0) throw new Error(`no flag ${f}`); return i; }, sound = (n) => { const i = SOUNDS.indexOf(n ?? ""); if (i < 0) throw new Error(`no sound ${n}`); return i; };
  const spots = [], rules = [], spotsOf = {};
  for (const room of ROOMS) {
    const mine = SPOTS.filter((s) => s.room === room); if (mine.length > 3) throw new Error(`${room}: only three things in a room can answer`); spotsOf[room] = [spots.length / 8, mine.length];
    for (const s of mine) {
      spots.push(...boxOf(s), HOW.indexOf(s.how), rules.length / 8, s.rules.length, 0);
      for (const q of s.rules) rules.push(flag(q.need), flag(q.also), flag(q.lack), flag(q.set?.[0]), flag(q.set?.[1]), ACTS.indexOf(q.act ?? "") | (q.favour < 0 ? 128 : q.favour > 0 ? 64 : 0), say(q.say), sound(q.sound));
    }
  }
  const lines = Object.entries(LINES).map(([n, x]) => `#define LINE_${n} ${say(x)}`), speech = spoken.flatMap((x) => wrap(x).flatMap((row) => [...row].map((c) => (c === " " ? 0 : glyph(c, YEL)))));
  if (rules.length / 8 > 255 || spoken.length > 255) throw new Error("too many rules or speeches to number in a byte");
  for (const s of SPOTS) if (!ROOMS.includes(s.room)) throw new Error(`no room ${s.room}`);
  if (ui.bits.length * 9 > CELLS_ROOM) throw new Error(`the program's own ${ui.bits.length} cells do not fit under the clean room`);
  if (ui.bits.length > 256) throw new Error(`the program draws ${ui.bits.length} cells, more than a byte can index`);

  // --- each region's rooms, in a bank of its own ---
  const banks = {}, place = {};
  for (const { name, bank } of REGIONS) {
    const cells = new Cells(), tiles = [], byKey = new Map(), rooms = ROOMS.filter((r) => WORLD[r].region === name), maps = [];
    for (const r of rooms) {
      place[r] = [bank, maps.length];
      // A room with something shut in it is kept twice, shut and then open.
      for (const open of BARRIERS[r] ? [false, true] : [false]) { const s = bareRoom(r, { open }), st = states(r, open); maps.push(Array.from({ length: 160 }, (_, i) => {
        const at = [0, 1, 2, 3].map((k) => [(i % 16) * 2 + (k & 1), (i >> 4) * 2 + (k >> 1)]);
        const t = [at.map(([x, y]) => cells.of(s, x, y)), at.map(([x, y]) => st[y * 32 + x])], k = JSON.stringify(t);
        if (!byKey.has(k)) { byKey.set(k, tiles.length); tiles.push(t); } return byKey.get(k);
      })); }
    }
    if (tiles.length > 256 || cells.bits.length > 1024) throw new Error(`${name}: ${tiles.length} tiles of 256, ${cells.bits.length} cells of 1024`);
    // A header of six addresses, then the six tables.
    const tables = [cells.bits.flat(), cells.attrs, tiles.flatMap(([c]) => c.map((x) => x & 255)), tiles.map(([c]) => c.reduce((v, x, k) => v | ((x >> 8) << (k * 2)), 0)), tiles.map(([, s]) => s.reduce((v, x, k) => v | (x << (k * 2)), 0)), maps.flat()];
    let at = 0xc000 + tables.length * 2; const head = []; for (const x of tables) { head.push(at & 255, at >> 8); at += x.length; }
    banks[bank] = [...head, ...tables.flat()];
    console.log(`  bank ${bank} ${name.padEnd(8)} ${String(rooms.length).padStart(2)} rooms, ${String(cells.bits.length).padStart(4)} cells, ${String(tiles.length).padStart(3)} tiles: ${banks[bank].length} bytes, ${BANK_BYTES - banks[bank].length} free`);
  }

  // Ink and cut masks. The cut is the ink fattened by one pixel: walk() in screen.mjs.
  const masks = (rows) => {
    const w = rows[0].length, on = (x, y) => rows[y]?.[x] === "#", o = [];
    for (let y = 0; y < rows.length; y++) for (let b = 0; b < w; b += 8) { let ink = 0, cut = 0; for (let i = 0; i < 8; i++) { const x = b + i, k = 0x80 >> i; if (on(x, y)) ink |= k; if (on(x, y) || on(x - 1, y) || on(x + 1, y) || on(x, y - 1) || on(x, y + 1)) cut |= k; } o.push(cut, ink); }
    return o;
  };
  // One facing each, end to end; the game mirrors the lot at boot, to the same
  // offsets. The hero faces right as drawn and everyone else left. The swing is
  // the only one three bytes wide, so it goes last.
  const cast = { HERO_STAND: A.HERO, HERO_PASS: A.HERO_PASS, HERO_STRIDE: A.HERO_STRIDE, BOAR_A: A.BOAR, BOAR_B: A.BOAR_TROT, HOUND_A: A.HOUND, HOUND_B: A.HOUND_RUN, GUARD_A: A.GUARD, GUARD_B: A.GUARD_STEP, BONES_A: A.BONES, BONES_B: A.BONES_STEP, MAGE_A: F.MAGE, MAGE_B: F.MAGE_CAST, BOLT: F.BOLT, CROW_A: A.CROW, CROW_B: A.CROW_FLAP, BAT_A: A.BAT, BAT_B: A.BAT_FLAP, STALKER_A: A.STALKER, STALKER_B: A.STALKER_STEP, HERO_SWING: A.HERO_SWING, KING_A: F.KING, KING_B: F.KING_STEP };
  const sprites = [], where = []; let narrow = 0;
  for (const [n, rows] of Object.entries(cast)) { const w = rows[0].length; if (w !== (n === "HERO_SWING" ? 24 : n.startsWith("KING") ? 32 : 16)) throw new Error(`${n} is ${w} wide`); where.push(`#define ${n} ${sprites.length}`); sprites.push(...masks(rows)); if (w === 16) narrow += rows.length; }

  // --- the shared bank: what the program fetches when it needs it ---
  const link = (l) => (l === null ? 255 : l[0] === "^" ? 128 | ROOMS.indexOf(l.slice(1)) : ROOMS.indexOf(l)), prizeOf = (r) => PRIZES.findIndex((p) => p.room === r);
  const facts = {
    ROOM_EXIT: (d) => d.exits.map(link), ROOM_BANK: (d, r) => place[r][0], ROOM_INDEX: (d, r) => place[r][1], ROOM_REGION: (d) => REGIONS.findIndex((g) => g.name === d.region),
    ROOM_NORTH: (d) => d.north, ROOM_FLAME_CX: (d) => d.flame?.[0] ?? 0, ROOM_FLAME_CY: (d) => d.flame?.[1] ?? 0,
    ROOM_PRIZE: (d, r) => prizeOf(r) + 1, ROOM_PRIZE_CX: (d, r) => PRIZES[prizeOf(r)]?.at[0] ?? 0, ROOM_PRIZE_CY: (d, r) => PRIZES[prizeOf(r)]?.at[1] ?? 0, ROOM_PRIZE_FLAG: (d, r) => flag(PRIZES[prizeOf(r)]?.flag), ROOM_PRIZE_WHEN: (d, r) => flag(PRIZES[prizeOf(r)]?.when),
    ROOM_SHUT: (d, r) => flag(BARRIERS[r]?.flag), ROOM_FOE: (d, r) => (LAIRS[r] ? (KINDS.indexOf(LAIRS[r][0]) + 1) | (LAIRS[r][1] << 4) : 0), ROOM_SPOTS: (d, r) => spotsOf[r][0], ROOM_SPOT_COUNT: (d, r) => spotsOf[r][1],
  };
  // The way to each goal, from here: one byte for each different set of ways, since several goals share a place.
  const way = ways(), roads = [], roadOf = way.map((w) => { let i = roads.findIndex((x) => x.join() === w.join()); if (i < 0) i = roads.push(w) - 1; return i; }); if (arrows.length !== HERE + 1) throw new Error("an arrow for each side, and one for here");
  facts.ROOM_WAYS = (d, r) => roads.map((w) => w[ROOMS.indexOf(r)]);
  const factsBefore = 4 + Object.keys(facts).length - 2, goals = GOALS.flatMap((g, i) => [flag(g.need), flag(g.done[0]), flag(g.done[1] ?? g.done[0]), factsBefore + roadOf[i]]);
  const table = ROOMS.flatMap((r) => Object.values(facts).flatMap((f) => f(WORLD[r], r))), ROW = table.length / ROOMS.length;
  const shared = { SPRITES: sprites, CELLS: [...ui.bits.flat(), ...ui.attrs], ROOMS: table, SPOTS: spots, RULES: rules, NAMES: [...titles.flat(), ...says.flat()], SPEECH: speech, PANEL: panel, SOUNDS: soundTable(), GOALS: goals };
  let where7 = 0xc000; const farDefs = Object.entries(shared).map(([n, v]) => { const l = `#define FAR_${n} ((const uint8_t *)${where7})`; where7 += v.length; return l; });
  banks[SHARED_BANK] = Object.values(shared).flat();
  if (sprites.length > SPRITE_ROOM) throw new Error("the sprites do not fit"); if (ROW > HERE_ROOM) throw new Error("a room has more facts than there is room for at 0x7d00"); if (SPEECH.wide * SPEECH.high > 0x7a00 - 0x7980) throw new Error("a speech would run into the sounds"); if (FLAGS.length > 64) throw new Error("too many flags");
  if (shared.SOUNDS.length + goals.length > SOUNDS_ROOM) throw new Error("the sounds and goals do not fit");
  console.log(`  bank ${SHARED_BANK} shared   ${Object.entries(shared).map(([n, v]) => `${n.toLowerCase()} ${v.length}`).join(", ")}: ${banks[SHARED_BANK].length} bytes, ${BANK_BYTES - banks[SHARED_BANK].length} free`);
  console.log(`  ${ui.bits.length} cells for the program's own use; ${SPOTS.length} spots, ${rules.length / 8} rules, ${spoken.length} speeches`);
  for (const [b, x] of Object.entries(banks)) if (x.length > BANK_BYTES) throw new Error(`bank ${b} is ${x.length - BANK_BYTES} bytes over`);

  const arr = (name, v, type = "uint8_t") => `static const ${type} ${name}[${v.length}] = {\n${v.reduce((l, x, i) => (i % 16 ? (l[l.length - 1] += `,${x}`) : l.push(`    ${x}`), l), []).join(",\n")}\n};`;
  const defb = (v) => v.reduce((l, x, i) => (i % 32 ? (l[l.length - 1] += `,${x}`) : l.push(`    DEFB ${x}`), l), []).join("\n");
  let at = 0; const factDefs = Object.keys(facts).map((n) => { const l = `#define ${n} here[${at}]`; at += n === "ROOM_EXIT" ? 4 : 1; return l; });
  if (SOLID > 3 || FLOOR !== 0) throw new Error("states are packed two bits each");
  return [
    `#define ROOM_COUNT ${ROOMS.length}`, ...factDefs, `#define HERE_BYTES ${ROW}`, `#define SHARED_BANK ${SHARED_BANK}`, ...farDefs,
    `#define CELL_COUNT ${ui.bits.length}`, `#define CHAR_BITS ((uint8_t *)${CELLS_AT})`, `#define CHAR_ATTR ((uint8_t *)${CELLS_AT + ui.bits.length * 8})`,
    ...FLAGS.map((f, i) => `#define F_${f} ${i}`), `#define FLAG_COUNT ${FLAGS.length}`, ...ACTS.slice(1).map((n, i) => `#define ACT_${n} ${i + 1}`), ...HOW.map((n, i) => `#define HOW_${n} ${i}`), ...lines,
    `#define SOUND_BYTES ${SOUND_BYTES}`, `#define SOUND_TABLE_BYTES ${shared.SOUNDS.length}`, `#define GOAL_TABLE_BYTES ${goals.length}`, ...SOUNDS.slice(1).map((n, i) => `#define SFX_${n} ${i + 1}`),
    `#define SPEECH_WIDE ${SPEECH.wide}`, `#define SPEECH_HIGH ${SPEECH.high}`,
    ...["curtain", "barbican", "kings", HEART].map((n) => `#define ROOM_${n.toUpperCase()}_ID ${ROOMS.indexOf(n)}`),
    `#define CH_SPIKE ${spike}`, arr("GATE_X0", rows.map((x) => x[0])), arr("GATE_X1", rows.map((x) => x.at(-1))),
    `#define COLUMNS ${COLUMNS}`, `#define SAY_WHOLE ${BOONS.length}`, `#define SAY_ON ${BOONS.length + 1}`, `#define SAY_PRESS ${BOONS.length + 2}`, `#define SAY_GOAL ${BOONS.length + 5}`, `#define CH_ARROW ${arrows[0]}`,
    arr("PRIZE_CHARS", [...shard, ...goods]), arr("BADGES", [badge.BLADE, badge.MANTLE, badge.LIGHT, badge.VEIL]), `#define CH_FAVOUR ${badge.FAVOUR}`, `#define CH_SKULL ${skull}`, `#define CH_RULE ${rule}`, `#define CH_HEART ${heart}`, `#define CH_HEART_OUT ${heartOut}`, `#define CH_HELM ${helm}`,
    arr("CROWN_CHARS", crown.flat()), arr("DIGIT_CHARS", digit), arr("FLAME_LIT", lit), arr("FLAME_ALT", alt), arr("FLAME_COLD", cold),
    ...where, `#define SPRITE_BYTES ${sprites.length}`, `#define NARROW_ROWS ${narrow}`, `#define WIDE_ROWS ${cast.HERO_SWING.length}`, `#define KING_ROWS ${cast.KING_A.length * 2}`,
    "/* The spare banks. Only the assembler can put data there; nothing here is ever run. */", "static void far_data(void) __naked {", "__asm",
    ...Object.entries(banks).flatMap(([b, x]) => [`    SECTION BANK_${b}`, defb(x)]), "    SECTION code_compiler", "    ret", "__endasm;", "}",
  ].join("\n");
}
if (import.meta.main) {
  const file = path.join(ROOT, "games", "barrowkeep.c"), src = readFileSync(file, "utf8");
  const a = "/* BEGIN GENERATED ART - scripts/barrowkeep-v4/export.mjs */", b = "/* END GENERATED ART */";
  const i = src.indexOf(a), j = src.indexOf(b); if (i < 0 || j < 0) throw new Error("no generated-art markers in games/barrowkeep.c");
  const out = generate(); writeFileSync(file, src.slice(0, i) + a + "\n" + out + "\n" + src.slice(j));
  console.log("art -> games/barrowkeep.c");
}
