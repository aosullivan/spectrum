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
import * as T from "./folk.mjs";
import * as K from "./knight.mjs";
import * as A from "./art.mjs";
import { WORLD, HEART, GATEHOUSE, draw } from "./realm.mjs";
import * as F from "./figures.mjs";
import { FLAGS, SAVED_FLAGS, PRIZES, SPOTS, HOW, ACTS, SOUNDS, LINES, LAIRS, BARRIERS, GOALS, GOLD_IN, GUARDS, FRIENDS, SPENT, PILE, PRICE, boxOf } from "./story.mjs";
import { soundTable, SOUND_BYTES } from "./sounds.mjs";
import { ROOMS, SOLID, FLOOR, states, check, ways, HERE, GOLD } from "./world.mjs";

const ROOT = path.resolve(import.meta.dirname, "../..");
/** A room as it stands empty: no cast, no crown piece, both sockets bare. */
export function bareRoom(name = "curtain", how) { const s = new Screen(); s.play = true; s.bare = true; draw(name, s, how); s.finish(`${name} (bare)`); return s; }
export function cellBytes(s, cx, cy) { const o = []; for (let j = 0; j < 8; j++) { let b = 0; for (let i = 0; i < 8; i++) if (s.get(cx * 8 + i, cy * 8 + j)) b |= 0x80 >> i; o.push(b); } return o; }
/** Our colours to a Spectrum attribute: bright moves from bit 3 to bit 6, paper from bit 4 to bit 3. */
export const attrOf = (a) => (a & 7) | (a & 8 ? 0x40 : 0) | ((a >> 1) & 0x38);
/** A figure's colours laid out ready for the cells it covers: five rows, for each of the four ways it can sit across them, then
 *  the same turned round. Worked out here because there is no time to in play. */
const WIDTHS = { KING: 32, HERO_SWING: 24 }, KING_HIGH = 32, FOLK_HIGH = 24;
const tints = Object.entries(F.TINTS).map(([n, t]) => {
  const w = WIDTHS[n] ?? 16, out = [];
  for (const turned of [0, 1]) for (let off = 0; off < 8; off += 2) for (let row = 0; row < 5; row++) for (let c = 0; c <= w / 8; c++) {
    let at = c * 8 + 4 - off; if (turned) at = w - 1 - at;
    const v = F.tintAt(t, row, at, w); out.push(v === F.SPELL_TINT ? 0 : attrOf(v));
  }
  return `static const uint8_t TINT_${n}[${out.length}] = { ${out.join(", ")} };`;
});

/** The 128's spare banks. 5 holds the screen, 2 the drawing half of the program and 0 the buffers. Rooms are in 1, 3 and 4; after them 4 has the speech, 6 the other half of the program, 7 what every region shares. */
export const REGIONS = [{ name: "grounds", bank: 1 }, { name: "wall", bank: 3 }, { name: "castle", bank: 1 }, { name: "below", bank: 4 }];
/** The great ones in the game's order, those of them that turn round, and how tall they are. */
export const GREAT_ONES = ["GIANT", "WORM", "RIDER", "OGRE"]; const TURNS = ["WORM", "RIDER"], GREAT_HIGH = 40, FRIEND_NAMES = ["WREN", "BRAN"];
const SHARED_BANK = 7, SPEECH_BANK = 4, SPEECH_BANK_2 = 3, FIGURE_BANK = 3, CODE_BANK = 6, BANK_BYTES = 16384, MAX_ROOMS = 64, SPRITE_ROOM = 3968, CELLS_AT = 0x5b00, CELLS_ROOM = 1280, SOUNDS_ROOM = 0x7d00 - 0x7a00, HERE_ROOM = 0x7db0 - 0x7d00;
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
export const SAYS = [...BOONS, "THE CROWN IS WHOLE", "PRESS 0 TO GO ON", "PRESS 0 TO TALK", "PRESS 0 TO READ", "PRESS 0 TO PRAY", ...GOALS.map((g) => g.say), ...new Set(SPOTS.map((s) => s.prompt).filter(Boolean)), "PAUSED"];

/** Cells of 8x8, each kept once with its colour. */
class Cells {
  constructor() { this.bits = []; this.attrs = []; this.seen = new Map(); this.add([0, 0, 0, 0, 0, 0, 0, 0], 0); }
  add(bytes, attr) { if (!bytes.some(Boolean)) attr &= attr & 0x38 ? 0x78 : 0; else if (!attr) throw new Error("a drawn cell in colour 0: z_tread takes those for bare floor and never clears them"); const k = bytes.join() + "/" + attr; if (!this.seen.has(k)) { this.seen.set(k, this.bits.length); this.bits.push(bytes); this.attrs.push(attr); } return this.seen.get(k); }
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
  const goods = [...PRIZES.slice(4).flatMap((p) => ui.drawing(...F.GOODS[p.flag])), ...ui.drawing(...F.GOLD_PILE)], badge = Object.fromEntries(Object.entries(F.BADGES).map(([n, d]) => [n, ui.drawing(...d)[0]])), skull = ui.drawing(F.SKULL, MAG | BR)[0], rule = ui.drawing(["########", "........", "########"], WHT)[0];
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
      spots.push(...boxOf(s), HOW.indexOf(s.how), rules.length / 8, s.rules.length, SAYS.indexOf(s.prompt ?? `PRESS 0 TO ${s.how}`) & 255);
      for (const q of s.rules) rules.push(flag(q.need), flag(q.also), flag(q.lack), flag(q.set?.[0]), flag(q.set?.[1]), ACTS.indexOf(q.act ?? "") | (q.favour < 0 ? 128 : q.favour > 0 ? 64 : 0), say(q.say), sound(q.sound));
    }
  }
  for (const [i, x] of spots.entries()) if (i % 8 === 7 && x === 255 && ![HOW.indexOf("HIT"), HOW.indexOf("BURN")].includes(spots[i - 3])) throw new Error("a thing to do, and nothing to press");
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
    // Two headers of six addresses, one for each region in the bank, then the tables of the first and of the second.
    const tables = [cells.bits.flat(), cells.attrs, tiles.flatMap(([c]) => c.map((x) => x & 255)), tiles.map(([c]) => c.reduce((v, x, k) => v | ((x >> 8) << (k * 2)), 0)), tiles.map(([, s]) => s.reduce((v, x, k) => v | (x << (k * 2)), 0)), maps.flat()];
    const HEAD = tables.length * 2, first = !banks[bank], mine = (banks[bank] ??= Array(HEAD * 2).fill(0)); let at = 0xc000 + mine.length;
    tables.forEach((x, k) => { const h = (first ? 0 : HEAD) + k * 2; mine[h] = at & 255; mine[h + 1] = at >> 8; at += x.length; }); mine.push(...tables.flat()); for (const r of rooms) place[r].push(first ? 0 : tables.length);
    console.log(`  bank ${bank} ${name.padEnd(8)} ${String(rooms.length).padStart(2)} rooms, ${String(cells.bits.length).padStart(4)} cells, ${String(tiles.length).padStart(3)} tiles: ${banks[bank].length} bytes, ${BANK_BYTES - banks[bank].length} free`);
  }

  // Cut and edge masks. The cut is the ink fattened by one pixel (walk() in screen.mjs), and the edge is the cut without the
  // ink: or with the one, then exclusive-or with the other, and he is there with his outline.
  const masks = (rows) => {
    const w = rows[0].length, on = (x, y) => rows[y]?.[x] === "#", o = [];
    for (let y = 0; y < rows.length; y++) for (let b = 0; b < w; b += 8) { let ink = 0, cut = 0; for (let i = 0; i < 8; i++) { const x = b + i, k = 0x80 >> i; if (on(x, y)) ink |= k; if (on(x, y) || on(x - 1, y) || on(x + 1, y) || on(x, y - 1) || on(x, y + 1)) cut |= k; } o.push(cut, cut ^ ink); }
    return o;
  };
  // Those who may turn up anywhere stay loaded: one facing each, narrow then wide, and the game turns them round at boot, to
  // the same offsets. The hero faces right as drawn and everyone else left.
  const cast = { BOAR_A: A.BOAR, BOAR_B: A.BOAR_TROT, HOUND_A: A.HOUND, HOUND_B: A.HOUND_RUN, WOLF_A: A.WOLF, WOLF_B: A.WOLF_RUN, BOLT: F.BOLT, CROW_A: A.CROW, CROW_B: A.CROW_FLAP, BAT_A: A.BAT, BAT_B: A.BAT_FLAP,
    ...Object.fromEntries(Object.entries(K).filter(([n]) => n !== "HERO_SWING")), STALKER_A: T.STALKER, STALKER_B: T.STALKER_STEP, HERO_SWING: K.HERO_SWING };
  const sprites = [], where = [], rowsOf = { 16: 0, 24: 0 }; let widest = 0;
  for (const [n, rows] of Object.entries(cast)) { const w = rows[0].length; if (w < widest || w !== (WIDTHS[n] ?? WIDTHS[n.split("_")[0]] ?? 16)) throw new Error(`${n} is ${w} wide, or out of order`); widest = w; where.push(`#define ${n} ${sprites.length}`); sprites.push(...masks(rows)); rowsOf[w] += rows.length; }

  // The rest are fetched as he comes to where they are, already turned round as well: one creature, and one friend.
  const turn = (a) => a.map((r) => [...r].reverse().join("")), fetched = { GUARD: [T.GUARD, T.GUARD_STEP], BONES: [T.BONES, T.BONES_STEP], MAGE: [T.MAGE, T.MAGE_CAST], KING: [F.KING, F.KING_STEP], WREN: [T.WREN, T.WREN_STEP], BRAN: [T.BRAN, T.BRAN_STEP] };
  const figures = [], FOE_AT = sprites.length, PAL_AT = FOE_AT + GREAT_HIGH * 16, PAL_BYTES = FOLK_HIGH * 8, figureDefs = [];
  for (const [n, art] of Object.entries(fetched)) { const wide = WIDTHS[n] ?? 16, high = n === "KING" ? KING_HIGH : FOLK_HIGH; for (const a of art) if (a.length !== high || a.some((r) => r.length !== wide)) throw new Error(`${n} is the wrong size`); const at = FRIEND_NAMES.includes(n) ? PAL_AT : FOE_AT, one = (wide * high) / 4; figureDefs.push([n, figures.length]); where.push(`#define ${n}_A ${at}`, `#define ${n}_B ${at + one}`); figures.push(...art.flatMap(masks), ...art.map(turn).flatMap(masks)); }

  // The great ones are fetched into the space after the rest, one at a time, as he comes into their rooms: two pictures, the
  // same turned round, and their colours, laid out as in tints().
  const great = Object.fromEntries(Object.entries(F.GREAT).map(([n, { art, tint }]) => {
    for (const a of art) if (a.length !== GREAT_HIGH || a.some((r) => r.length !== 32)) throw new Error(`${n} is the wrong size`);
    const colours = [];
    for (const turned of [0, 1]) for (let off = 0; off < 8; off += 2) for (let row = 0; row < 6; row++) for (let c = 0; c < 5; c++) { let at = c * 8 + 4 - off; if (turned) at = 31 - at; colours.push(attrOf(F.tintAt(tint, row, at, 32))); }
    return [`GREAT_${n}`, [...art.flatMap(masks), ...(TURNS.includes(n) ? art.map(turn).flatMap(masks) : []), ...colours]];
  }));
  const GREAT_BYTES = GREAT_HIGH * 16; if (PAL_AT + PAL_BYTES > SPRITE_ROOM) throw new Error("no room to fetch creatures and friends into");

  // --- the shared bank: what the program fetches when it needs it ---
  const link = (l) => (l === null ? 255 : l[0] === "^" ? 128 | ROOMS.indexOf(l.slice(1)) : ROOMS.indexOf(l)), prizeOf = (r) => { const i = PRIZES.findIndex((p) => p.room === r); return i < 0 && GOLD[r] ? PRIZES.length : i; }, lies = (r) => PRIZES[prizeOf(r)]?.at ?? GOLD[r];
  const facts = {
    ROOM_EXIT: (d) => d.exits.map(link), ROOM_BANK: (d, r) => place[r][0], ROOM_INDEX: (d, r) => place[r][1], ROOM_HEAD: (d, r) => place[r][2], ROOM_REGION: (d) => REGIONS.findIndex((g) => g.name === d.region),
    ROOM_NORTH: (d) => d.north, ROOM_FLAME_CX: (d) => d.flame?.[0] ?? 0, ROOM_FLAME_CY: (d) => d.flame?.[1] ?? 0,
    ROOM_PRIZE: (d, r) => prizeOf(r) + 1, ROOM_PRIZE_CX: (d, r) => lies(r)?.[0] ?? 0, ROOM_PRIZE_CY: (d, r) => lies(r)?.[1] ?? 0, ROOM_PRIZE_FLAG: (d, r) => (GOLD[r] ? GOLD_IN.indexOf(r) : flag(PRIZES[prizeOf(r)]?.flag)), ROOM_PRIZE_WHEN: (d, r) => flag(PRIZES[prizeOf(r)]?.when),
    ROOM_SHUT: (d, r) => flag(BARRIERS[r]?.flag), ROOM_FOE: (d, r) => (LAIRS[r] ? (KINDS.indexOf(LAIRS[r][0]) + 1) | (LAIRS[r][1] << 4) : 0), ROOM_SPOTS: (d, r) => spotsOf[r][0], ROOM_SPOT_COUNT: (d, r) => spotsOf[r][1],
    ROOM_GUARD: (d, r) => (GUARDS[r] ? GREAT_ONES.indexOf(GUARDS[r].kind) + 1 : 0), ROOM_GUARD_X: (d, r) => GUARDS[r]?.at[0] ?? 0, ROOM_GUARD_Y: (d, r) => GUARDS[r]?.at[1] ?? 0, ROOM_GUARD_TO: (d, r) => GUARDS[r]?.to ?? 0,
    ROOM_FRIEND: (d, r) => (FRIENDS[r] ? FRIEND_NAMES.indexOf(FRIENDS[r].who) + 1 : 0), ROOM_FRIEND_X: (d, r) => FRIENDS[r]?.at[0] ?? 0, ROOM_FRIEND_Y: (d, r) => FRIENDS[r]?.at[1] ?? 0,
  };
  // The way to each goal, from here: one byte for each different set of ways, since several goals share a place.
  const way = ways(), roads = [], roadOf = way.map((w) => { let i = roads.findIndex((x) => x.join() === w.join()); if (i < 0) i = roads.push(w) - 1; return i; }); if (arrows.length !== HERE + 1) throw new Error("an arrow for each side, and one for here");
  facts.ROOM_WAYS = (d, r) => roads.map((w) => w[ROOMS.indexOf(r)]);
  const factsBefore = 4 + Object.keys(facts).length - 2, goals = GOALS.flatMap((g, i) => [flag(g.need), flag(g.done[0]), flag(g.done[1] ?? g.done[0]), factsBefore + roadOf[i]]);
  const table = ROOMS.flatMap((r) => Object.values(facts).flatMap((f) => f(WORLD[r], r))), ROW = table.length / ROOMS.length;
  const shared = { ...great, SPRITES: sprites, CELLS: [...ui.bits.flat(), ...ui.attrs], ROOMS: table, SPOTS: spots, RULES: rules, NAMES: [...titles.flat(), ...says.flat()], PANEL: panel, SOUNDS: soundTable(), GOALS: goals };
  let where7 = 0xc000; const farDefs = Object.entries(shared).map(([n, v]) => { const l = `#define FAR_${n} ((const uint8_t *)${where7})`; where7 += v.length; return l; });
  banks[SHARED_BANK] = Object.values(shared).flat();
  farDefs.push(`#define FAR_SPEECH ((const uint8_t *)${0xc000 + banks[SPEECH_BANK].length})`); const letters = SPEECH.wide * SPEECH.high, fits = Math.min(spoken.length, Math.floor((BANK_BYTES - banks[SPEECH_BANK].length) / letters)); banks[SPEECH_BANK].push(...speech.slice(0, fits * letters));
  farDefs.push(`#define SPEECH_BREAK ${fits}      /* the rest are in the other bank */`, `#define FAR_SPEECH_2 ((const uint8_t *)${0xc000 + banks[SPEECH_BANK_2].length})`); banks[SPEECH_BANK_2].push(...speech.slice(fits * letters));
  farDefs.push(`#define FIGURE_BANK ${FIGURE_BANK}`, ...figureDefs.map(([n, at]) => `#define FAR_${n} ((const uint8_t *)${0xc000 + banks[FIGURE_BANK].length + at})`)); banks[FIGURE_BANK].push(...figures);
  if (ROW > HERE_ROOM) throw new Error("a room has more facts than there is room for at 0x7d00"); if (SPEECH.wide * SPEECH.high > 0x7a00 - 0x7980) throw new Error("a speech would run into the sounds"); if (FLAGS.length > 64) throw new Error("too many flags");
  if (shared.SOUNDS.length + goals.length > SOUNDS_ROOM) throw new Error("the sounds and goals do not fit");
  console.log(`  bank ${SHARED_BANK} shared   ${Object.entries(shared).map(([n, v]) => `${n.toLowerCase()} ${v.length}`).join(", ")}: ${banks[SHARED_BANK].length} bytes, ${BANK_BYTES - banks[SHARED_BANK].length} free`);
  console.log(`  bank ${FIGURE_BANK} figures: ${figures.length} bytes; loaded: ${PAL_AT + PAL_BYTES} of ${SPRITE_ROOM}`);
  console.log(`  banks ${SPEECH_BANK} and ${SPEECH_BANK_2} speech: ${speech.length} bytes, ${BANK_BYTES - banks[SPEECH_BANK].length} and ${BANK_BYTES - banks[SPEECH_BANK_2].length} free`);
  console.log(`  ${ui.bits.length} cells for the program's own use; ${SPOTS.length} spots, ${rules.length / 8} rules, ${spoken.length} speeches`);
  for (const [b, x] of Object.entries(banks)) if (x.length > BANK_BYTES) throw new Error(`bank ${b} is ${x.length - BANK_BYTES} bytes over`);

  const arr = (name, v, type = "uint8_t") => `static const ${type} ${name}[${v.length}] = {\n${v.reduce((l, x, i) => (i % 16 ? (l[l.length - 1] += `,${x}`) : l.push(`    ${x}`), l), []).join(",\n")}\n};`;
  const defb = (v) => v.reduce((l, x, i) => (i % 32 ? (l[l.length - 1] += `,${x}`) : l.push(`    DEFB ${x}`), l), []).join("\n");
  let at = 0; const factDefs = Object.keys(facts).map((n) => { const l = `#define ${n} here[${at}]`; at += n === "ROOM_EXIT" ? 4 : 1; return l; });
  // A save from a keep with other rooms or flags is not one to go on with.
  const sign = [...FLAGS.slice(0, SAVED_FLAGS), ...ROOMS].join().split("").reduce((n, c) => (n * 31 + c.charCodeAt(0)) & 0xffff, 7);
  if (SOLID > 3 || FLOOR !== 0) throw new Error("states are packed two bits each");
  return [
    `#define ROOM_COUNT ${ROOMS.length}`, ...factDefs, ...tints, `#define HERE_BYTES ${ROW}`, `#define SHARED_BANK ${SHARED_BANK}`, `#define SPEECH_BANK ${SPEECH_BANK}`, `#define SPEECH_BANK_2 ${SPEECH_BANK_2}`, `#define GREAT_HIGH ${GREAT_HIGH}`, `#define GREAT_BYTES ${GREAT_BYTES}`, `#define GOLD_PRIZE ${PRIZES.length + 1}`, `#define PILE ${PILE}`, `#define PRICE ${PRICE}`, `#define ITEM_COUNT ${PRIZES.length - 4}`, `#define CODE_BANK ${CODE_BANK}     /* and the sections in begin_far_code() */`, ...farDefs,
    `#define CELL_COUNT ${ui.bits.length}`, `#define CHAR_BITS ((uint8_t *)${CELLS_AT})`, `#define CHAR_ATTR ((uint8_t *)${CELLS_AT + ui.bits.length * 8})`,
    ...FLAGS.map((f, i) => `#define F_${f} ${i}`), `#define FLAG_COUNT ${FLAGS.length}`, `#define SAVE_SIGN_LO ${sign & 255}`, `#define SAVE_SIGN_HI ${sign >> 8}`, ...ACTS.slice(1).map((n, i) => `#define ACT_${n} ${i + 1}`), ...HOW.map((n, i) => `#define HOW_${n} ${i}`), ...lines,
    `#define SOUND_BYTES ${SOUND_BYTES}`, `#define SOUND_TABLE_BYTES ${shared.SOUNDS.length}`, `#define GOAL_TABLE_BYTES ${goals.length}`, ...SOUNDS.slice(1).map((n, i) => `#define SFX_${n} ${i + 1}`),
    `#define SPEECH_WIDE ${SPEECH.wide}`, `#define SPEECH_HIGH ${SPEECH.high}`,
    ...["curtain", "barbican", "kings", HEART].map((n) => `#define ROOM_${n.toUpperCase()}_ID ${ROOMS.indexOf(n)}`),
    `#define CH_SPIKE ${spike}`, arr("GATE_X0", rows.map((x) => x[0])), arr("GATE_X1", rows.map((x) => x.at(-1))),
    `#define COLUMNS ${COLUMNS}`, `#define SAY_WHOLE ${BOONS.length}`, `#define SAY_ON ${BOONS.length + 1}`, `#define SAY_PRESS ${BOONS.length + 2}`, `#define SAY_GOAL ${BOONS.length + 5}`, `#define SAY_PAUSED ${SAYS.length - 1}`, `#define CH_ARROW ${arrows[0]}`,
    arr("PRIZE_CHARS", [...shard, ...goods]), arr("ITEM_FLAG", PRIZES.slice(4).map((p) => flag(p.flag))), arr("ITEM_SPENT", PRIZES.slice(4).map((p) => flag(SPENT[p.flag]))), `#define CH_COIN ${badge.COIN}`, arr("BADGES", [badge.BLADE, badge.MANTLE, badge.LIGHT, badge.VEIL]), `#define CH_FAVOUR ${badge.FAVOUR}`, `#define CH_SKULL ${skull}`, `#define CH_RULE ${rule}`, `#define CH_HEART ${heart}`, `#define CH_HEART_OUT ${heartOut}`, `#define CH_HELM ${helm}`,
    arr("CROWN_CHARS", crown.flat()), arr("DIGIT_CHARS", digit), arr("FLAME_LIT", lit), arr("FLAME_ALT", alt), arr("FLAME_COLD", cold),
    ...where, `#define SPRITE_BYTES ${sprites.length}`, `#define FOE_AT ${FOE_AT}     /* where whichever creature and friend are fetched to */`, `#define PAL_AT ${PAL_AT}`, `#define NARROW_ROWS ${rowsOf[16]}`, `#define WIDE_ROWS ${rowsOf[24]}`,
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
