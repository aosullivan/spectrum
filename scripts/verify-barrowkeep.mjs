// BARROWKEEP acceptance, headless: the rooms are the mockups, and the world plays.
//   node scripts/verify-barrowkeep.mjs [--shots dir] [part ...]
// With no part named, every part runs at once, each in its own process.
import { spawn } from "node:child_process";
import { readFileSync } from "node:fs";
import { availableParallelism } from "node:os";
import path from "node:path";
import { boot, symbols } from "./spectrum-harness.mjs";
import { SAVE_AT, SAVE_BYTES, readSave, isOver, withSave, toText, fromText } from "../lib/barrowkeepSave.ts";
import { bareRoom, cellBytes, attrOf, wrap, KINDS, PIECES, REGIONS, SAYS, GREAT_ONES } from "./barrowkeep-v4/export.mjs";
import * as F from "./barrowkeep-v4/figures.mjs";
import { FLAGS, PRIZES, SPOTS, SOUNDS, LAIRS, SPELLS, BARRIERS, GOALS, GOLD_IN, GUARDS, FRIENDS, SPENT, PILE, PRICE, goalOf, near, ruleOf, boxOf, LINES } from "./barrowkeep-v4/story.mjs";
import * as A from "./barrowkeep-v4/art.mjs";
import * as T from "./barrowkeep-v4/folk.mjs";
import * as K from "./barrowkeep-v4/knight.mjs";
import { YEL, WHT, CYA, MAG, BR, Screen } from "./barrowkeep-v4/screen.mjs";
import { WORLD, HEART, PRIZE_IN } from "./barrowkeep-v4/realm.mjs";
import { ROOMS, INSIDE, atHeart, NORTH, SOUTH, WEST, EAST, KEEP, SOLID, states, blocked, cross, exitsAt, flood, ways, HERE as ARRIVED, GOLD, caught, beat, playThrough, check as checkWorld } from "./barrowkeep-v4/world.mjs";

const ROOT = path.resolve(import.meta.dirname, "..");
const args = process.argv.slice(2), si = args.indexOf("--shots"), shots = si < 0 ? null : args.splice(si, 2)[1];
const sym = symbols(path.join(ROOT, "build", "barrowkeep.map"));
let failed = 0;
const check = (label, pass) => { console.log(`${pass ? "PASS" : "FAIL"}  ${label}`); if (!pass) failed++; };
const quietly = (f) => { const l = console.log; console.log = () => {}; try { return f(); } finally { console.log = l; } };

// Half-rows of the Spectrum matrix, as the emulator numbers them.
const KEY = { left: [3, 0x10], down: [4, 0x10], up: [4, 0x08], right: [4, 0x04], fire: [4, 0x01], sword: [7, 0x01], pause: [5, 0x01] };
const SRC = readFileSync(path.join(ROOT, "games", "barrowkeep.c"), "utf8"), defined = (n) => { const m = new RegExp(`^#define ${n}\\s+(?:\\(\\(\\w+ ?\\w* ?\\*\\))?(\\w+)`, "m").exec(SRC); if (!m) throw new Error(`nothing defines ${n}`); return Number(m[1]); };
const FAR_ROOMS = Number(/#define FAR_ROOMS \(\(const uint8_t \*\)(\d+)/.exec(SRC)[1]), FAR_SPOTS = Number(/#define FAR_SPOTS \(\(const uint8_t \*\)(\d+)/.exec(SRC)[1]), HERE_BYTES = defined("HERE_BYTES"), FLAG_AT = 0x7900, HERE_AT = defined("here"), SPOTS_AT = 0x7958;
const PACES = defined("HERO_PACES"), STRIDE = PACES * 2;      // what he covers in a step
const CARRIED = PRIZES.slice(4).map((p) => p.flag), POWERS = ["BLADE", "MANTLE", "LIGHT", "VEIL"];
const FLAME_LIT = 0x7e00, STACK_FLOOR = 0xbf01, [AWAY, FOLLOWS, HERE] = [0, 1, 2], [SWIFT, WARD, BLIND, TURNED, ROOTED] = [1, 2, 3, 4, 5];
const FOES = { BOAR: [16, 0], HOUND: [16, 0], WOLF: [16, 0], GUARD: [24, -8], BONES: [24, -8], MAGE: [24, -8], CROW: [12, 2], BAT: [12, 2] };      // height, and top against its box

/** Is the speech box on his screen saying just this? */
const pages = new Map(), reading = (g, say) => { if (!pages.has(say)) pages.set(say, quietly(() => { const s = new Screen(); wrap(say).forEach((row, j) => A.text(s, 1, 1 + j, row, YEL)); return s; })); const s = pages.get(say); for (let cy = 1; cy < 5; cy++) for (let cx = 1; cx < 31; cx++) if (cellBytes(s, cx, cy).join() !== g.cell(cx, cy).join()) return false; return true; };

/** A booted game with the handles the tests want. */
async function start({ playing = true, calm = true, wait = 0, save = null } = {}) {
  const m = await boot(withSave(readFileSync(path.join(ROOT, "public", "barrowkeep.sna")), save));
  const at = (n) => { const a = sym.get(n); if (!a) throw new Error(`no symbol ${n}`); return a; };
  const g = {
    m, v: (n) => m.peek(at(n)), w: (n) => m.peekWord(at(n)), set: (n, x) => m.poke(at(n), x), setw: (n, x) => { m.poke(at(n), x & 255); m.poke(at(n) + 1, x >> 8); },
    hold(keys, frames, each) { for (const k of keys) m.core.keyDown(...KEY[k]); for (let i = 0; i < frames; i++) { m.frames(1); each?.(i); } for (const k of keys) m.core.keyUp(...KEY[k]); },
    foe: () => KINDS[g.v("foe_kind")], lit: (name) => m.peek(FLAME_LIT + ROOMS.indexOf(name ?? g.room())), light: (on, name) => m.poke(FLAME_LIT + ROOMS.indexOf(name ?? g.room()), on),
    /** No stalker and no fires: for tests of something else. */
    calm() { g.set("stalk", AWAY); g.setw("stalk_wait", 60000); g.set("bolt", 0); g.set("foe_cast", 250); g.set("told_flame", 62); g.set("told_mage", 1); for (const r of ROOMS) if (r !== g.room()) g.light(0, r); },
    flag: (n, x) => { const a = FLAG_AT + FLAGS.indexOf(n); if (x !== undefined) m.poke(a, x); return m.peek(a); }, flags: () => new Set(FLAGS.filter((n) => g.flag(n))),
    /** Hand him quarters of the crown. */
    pieces(mask) { g.set("pieces", mask); PIECES.forEach((_, i) => g.flag(`QUARTER${i + 1}`, (mask >> i) & 1)); },
    gate(open) { g.set("gate_open", open); g.flag("GATE", open); },
    /** The great one in this room, by name, and its pile of gold if that is still there. */
    great: () => GREAT_ONES[g.v("foe_kind") - 9], gold: (name = g.room()) => !!GOLD[name] && !(g.flag(`PURSE${(GOLD_IN.indexOf(name) >> 3) + 1}`) & (1 << (GOLD_IN.indexOf(name) & 7))),
    /** Put him in a room without a door: its number, and the facts the game keeps of the room he is in. */
    place(name) { const id = ROOMS.indexOf(name); g.set("room_id", id); for (let i = 0; i < HERE_BYTES; i++) m.poke(HERE_AT + i, m.bank(7, FAR_ROOMS + id * HERE_BYTES + i)); const at = SPOTS.filter((s) => ROOMS.indexOf(s.room) < id).length; for (let i = 0; i < SPOTS.filter((s) => s.room === name).length * 8; i++) m.poke(SPOTS_AT + i, m.bank(7, FAR_SPOTS + at * 8 + i)); },
    tap(key = "fire") { g.hold([key], 5); m.frames(3); },
    room: () => ROOMS[g.v("room_id")], x: () => g.v("hero_x"), feet: () => g.v("hero_y") + 8,
    shot: (n) => shots && m.screenPng(path.join(shots, `${n}.png`), 3),
    cell: (cx, cy) => { const b = []; for (let j = 0; j < 8; j++) b.push(m.peek(0x4000 + ((cy & 0x18) << 8) + ((cy & 7) << 5) + cx + (j << 8))); return b; },
    /** Put him at the edge of a room and push, so the next room is really entered. */
    push(from, way, x, feet) {
      const idle = g.w("loops"); for (let k = 0; k < 60 && g.w("loops") === idle; k++) m.frames(1);     // never poke a room half loaded
      if (g.v("boon") === TURNED || g.v("boon") === ROOTED) g.set("boon", 0);       // or he walks the other way, or not at all
      g.set("swing", 0); g.place(from); g.set("hero_x", x); g.set("hero_y", feet - 8);
      m.core.keyDown(...KEY[["up", "down", "left", "right"][way]]);
      let i = 0; while (g.room() === from && i++ < 12) m.frames(1);
      const n = g.w("loops");                    // no step is finished until the new room is up
      m.core.keyUp(...KEY[["up", "down", "left", "right"][way]]);
      while (g.w("loops") === n && i++ < 60) m.frames(1);
      return i;
    },
    enter(name) { const st = states(name, g.flags()), l = LINKS.find((k) => k[4].room === name && !blocked(st, k[4].x, k[4].feet)); return g.push(...l); },
  };
  let boot_ = 0; while (g.v("on_title") !== 1 && boot_++ < 200) m.frames(1); m.frames(4 + wait); g.boot = boot_;
  if (playing) { g.hold(["fire"], 10); m.frames(40); g.hold(["fire"], 5); m.frames(12); if (calm) g.calm(); }
  return g;
}
const LINKS = flood(true).links, WAYS = ways();

/** The mockup of a room as it should stand now, with everything the flags change. */
const drawn = new Map();
function want(name, flags, says = null, pile = false) {
  const key = `${name}/${says}/${pile}/${[...flags]}`; if (drawn.has(key)) return drawn.get(key);
  return quietly(() => {
    const held = PIECES.map((_, i) => flags.has(`QUARTER${i + 1}`)), shut = BARRIERS[name]?.flag, prize = PRIZE_IN[name];
    const s = bareRoom(name, { gateOpen: flags.has("GATE"), open: !!shut && flags.has(shut) }), gold = (i, x, y) => { s.clearCells(x, y, 1, 2); s.stamp(x * 8, y * 8, A.CROWN.map((r) => r.slice(i * 8, i * 8 + 8)), YEL | BR); };
    if (prize && !flags.has(prize.flag) && (!prize.when || flags.has(prize.when))) { const [rows, ink] = F.GOODS[prize.flag] ?? [A.SHARD, YEL | BR]; s.clearCells(...prize.at, 2, 1); s.stamp(prize.at[0] * 8, prize.at[1] * 8, rows, ink); }
    if (pile) { s.clearCells(...GOLD[name], 2, 1); s.stamp(GOLD[name][0] * 8, GOLD[name][1] * 8, ...F.GOLD_PILE); }
    if (name === "barbican") for (const i of [0, 1]) if (held[i]) gold(i, 15 + i, 0);
    const p = bareRoom("bailey"), goal = goalOf(flags), line = says ?? GOALS[goal].say, title = WORLD[name].title; for (let y = 160; y < 192; y++) for (let x = 0; x < 256; x++) s.p[y * 256 + x] = y < 184 ? p.get(x, y) : 0;
    A.text(s, 16 - (line.length >> 1), 23, line, YEL); for (const x of [5, 26]) s.stamp(x * 8, 184, F.ARROWS[WAYS[goal][ROOMS.indexOf(name)]], WHT | BR);
    s.clearCells(15 - (title.length >> 1), 20, title.length + 2, 1); A.text(s, 16 - (title.length >> 1), 20, title, YEL);
    for (let i = 0; i < 4; i++) if (held[i]) gold(i, 14 + i, 21);
    CARRIED.filter((f) => flags.has(f) && !flags.has(SPENT[f])).slice(0, 6).forEach((f, i) => s.stamp(8 + i * 16, 176, ...F.GOODS[f])); POWERS.forEach((f, i) => { if (flags.has(f)) s.stamp((26 + i) * 8, 176, ...F.BADGES[f]); });
    if (s.finish(name)) throw new Error(`${key}: the picture to compare with is itself wrong`);
    drawn.set(key, s); return s;
  });
}
/** A brazier burning, burning the other way, and cold. */
const FIRES = [[A.FLAME, YEL | BR], [A.FLAME_ALT, YEL | BR], [A.FLAME_COLD, WHT]].map(([rows, ink]) => { const s = new Screen(); s.stamp(0, 0, rows, ink); return s; });
/** Cells that differ from the mockup. Those under the cast, and the hearts, lives and score, are left out. */
function compare(g, crown = true) {
  const spot = g.v("spot"), s = want(g.room(), g.flags(), spot < 24 ? SAYS[g.m.peek(SPOTS_AT + spot + 7)] : null, g.gold()), skip = new Set(), box = (x, y, w, h) => { for (let cy = y >> 3; cy <= (y + h - 1) >> 3; cy++) for (let cx = Math.max(0, x >> 3); cx <= Math.min(31, (x + w + 1) >> 3); cx++) skip.add(cy * 32 + cx); };
  if (g.v("stalk") === HERE) box(g.v("stalk_x") - 2, g.v("stalk_y") - 10, 20, 28);
  if (g.v("pal")) box(g.v("pal_x") - 2, g.v("pal_y") - 10, 20, 28);
  const fire = WORLD[g.room()].flame, burning = g.lit(), looks = burning ? FIRES.slice(0, 2) : FIRES.slice(2);
  box(g.x() - 14, g.v("hero_y") - 10, 44, 36); if (g.v("bolt")) box(g.v("bolt_x") - 4, g.v("bolt_y") - 4, 24, 16); if (!g.v("foe_gone")) { if (!g.foe()) box(g.v("foe_x") - 6, g.v("foe_y") - 30, 44, 52); else { const [high, top] = FOES[g.foe()]; box(g.v("foe_x") - (high === 24 ? 2 : 0), g.v("foe_y") + top - 2, high === 24 ? 20 : 16, high + 4); } }   // the picture may be a step behind
  const bad = [];
  for (let cy = 0; cy < 24; cy++) for (let cx = 0; cx < 32; cx++) {
    if (skip.has(cy * 32 + cx) || (cy === 21 && (cx < 9 || cx > 18)) || (cy === 22 && cx > 18 && cx < 24) || (!crown && cy > 20 && cy < 23) || (cy === 23 && (g.v("boon") || g.v("foe_kind") === 8))) continue;
    const b = g.m.peek(0x5800 + cy * 32 + cx) ? g.cell(cx, cy) : Array(8).fill(0);      // black on black is where the save is kept
    if (fire && cx >= fire[0] && cx < fire[0] + 2 && cy >= fire[1] && cy < fire[1] + 3) { if (!looks.some((f) => cellBytes(f, cx - fire[0], cy - fire[1]).join() === b.join())) bad.push(`fire ${cx},${cy}`); continue; }
    const a = cellBytes(s, cx, cy);
    const seen = g.m.peek(0x5800 + cy * 32 + cx), meant = attrOf(s.attr[cy * 32 + cx]), blank = !a.some(Boolean);       // with nothing drawn only the paper shows
    if (a.join() !== b.join() || (blank ? (seen & 0x38 || meant & 0x38) && (seen ^ meant) & 0x78 : seen !== meant)) bad.push(`${cx},${cy}`);
  }
  return bad;
}
/** Let the picture settle with the creature stood still, then compare. The crown in the
 *  panel is left out: tests that hand him pieces do not redraw it. */
/** Is his friend really on the screen, and not only in the game's reckoning? His middle, since a head over a wall takes the wall's colour. */
const seen = (g) => { const cx = (g.v("pal_x") + 3) >> 3, cy = (g.v("pal_y") + 3) >> 3; let ink = 0; for (let i = 0; i < 2; i++) { if (g.m.peek(0x5800 + cy * 32 + cx + i) < 0x40) return false; for (const b of g.cell(cx + i, cy)) for (let k = b; k; k &= k - 1) ink++; } return g.v("pal") > 0 && ink > 20; };
const settled = (g) => { g.set("foe_stun", 24); g.calm(); g.m.frames(6); if (g.v("spot") === 254) g.m.frames(4); return compare(g, false); };

/** A long seeded ramble in a room: feet, creatures, speed, and the picture healing. */
async function soak(name) {
    const g = await start(), inside = INSIDE.includes(name); g.pieces(inside ? 3 : 0); g.gate(inside ? 1 : 0); for (const [f, rs] of [["LEVER", "oubliette"], ["TREE", "darkhollow felled"], ["ROCKS", "kings"], ["OGRE", "highseat"]]) if (rs.split(" ").includes(name)) g.flag(f, 1);      // nobody is there who has not opened the way
    if (name !== "curtain") g.enter(name); g.set("hearts", 4);
    let r = 777 + ROOMS.indexOf(name); const rand = (n) => ((r = (r * 1103515245 + 12345) & 0x7fffffff) >> 12) % n;
    let feet = 0, foe = 0, frames = 0, rooms = new Set(), spots = new Set(), foeX = new Set(); const met = new Set(), flies = () => ["CROW", "BAT"].includes(g.foe());
    const maps = {}, now = (n) => { const f = BARRIERS[n]?.flag, k = `${n}${g.flag("GATE")}${f && g.flag(f)}`; return (maps[k] ??= states(n, g.flags())); }, late0 = g.w("late"), loops0 = g.w("loops"); let crossings = 0, last = g.room(), arriving = null;
    const watch = () => {
      const at = g.room(), s = now(at); if (at !== last) { crossings++; last = at; arriving = g.w("loops"); }
      if (arriving !== null) { if (g.w("loops") === arriving) return; arriving = null; }
      rooms.add(at); if (at === name) spots.add(`${g.x() >> 4},${g.feet() >> 4}`);
      if (blocked(s, g.x(), g.feet())) feet++;
      const fx = g.v("foe_x"), fy = g.v("foe_y"); if (g.v("foe_gone") || !g.foe()) return; if (at === name) { foeX.add(fx >> 4); met.add(g.foe()); }
      if (fx > 240 || fy < 48 || fy > 144 || (!flies() && blocked(s.map((c) => (c === KEEP ? SOLID : c)), fx, fy))) foe++;
      if (g.v("hearts") < 4) g.set("hearts", 4);
    };
    g.setw("stalk_wait", 100); let hunted = 0;       // everything at once: fires, creatures and the stalker, who stays out while a sorcerer lives
    while (frames < 3000) {
      if (g.v("stalk") === HERE) hunted++; else if (g.w("stalk_wait") > 200) g.setw("stalk_wait", 200);
      if (!g.v("boon")) g.light(1);
      if (g.room() !== name) { g.enter(name); g.set("hearts", 4); last = g.room(); }    // wandered out: back to the room under test
      const ks = [["left"], ["right"], ["up"], ["down"], ["left", "up"], ["right", "down"], ["right", "up"], ["left", "down"], ["fire"], ["sword"]][rand(10)], n = 10 + rand(50), still = g.w("loops"); g.hold(ks, n, watch); frames += n; if (g.w("loops") === still) g.tap();      // someone is speaking
    }
    const steps = g.w("loops") - loops0, late = g.w("late") - late0; if (g.room() !== name) g.enter(name); const bad = settled(g);
    check(`${name.padEnd(10)} feet never in stone (${feet}), creature never out of place (${foe}); ${spots.size} squares trodden, ${foeX.size} columns roamed, ${crossings} crossings; met ${[...met].join(" ").toLowerCase()}, stalked`, (hunted > 0 || met.has("MAGE") || !!GUARDS[name]) && feet === 0 && foe === 0 && spots.size > (GUARDS[name] ? 5 : 11) && (foeX.size > 2 || !!GUARDS[name]));
    check(`${name.padEnd(10)} keeps 25 steps a second (${late} of ${steps} late) and heals (${bad.length} differ) ${bad.slice(0, 5)}`, late < steps * (GUARDS[name]?.kind === "RIDER" ? 0.03 : 0.01) && bad.length === 0);      // the rider never stands still, and is the most there is to draw
}
/** The beat of a great one, as the game keeps it: what it is doing now, and what it will be doing a step later. */
const guardOf = (g) => ({ x: g.v("foe_x"), y: g.v("foe_y"), does: g.v("king_does"), left: g.v("king_left"), step: g.v("foe_step") });
const guardOut = (me, st) => me.kind !== "WORM" || st.does === 2;
function guardNext(me, was) {
  const st = { ...was, step: (was.step + 1) & 255 }; if (st.left) { st.left--; if (st.left || me.kind !== "WORM") return st; }
  if (me.kind === "WORM") { st.does = (st.does + 1) % 3; st.left = [30, 16, 40][st.does]; return st; }
  const n = me.kind === "RIDER" && st.step & 1 ? 2 : 4, k = me.kind === "GIANT" ? "y" : "x", near_ = me.at[me.kind === "GIANT" ? 1 : 0];
  if (!st.does) { st[k] += n; if (st[k] >= me.to) { st[k] = me.to; st.does = 1; st.left = 12; } } else if (st[k] < near_ + n) { st[k] = near_; st.does = 0; st.left = 12; } else st[k] -= n;
  return st;
}
/** What a careful player would hold down against the Barrow King: keep off his line, and close in while he reels. */
function fighter(g, frames, me) {
  let x = g.x(), f = g.feet(), kx = g.v("foe_x") + 8, ky = g.v("foe_y"), d = ["paces", "gathers", "charges", "reels"][g.v("king_does")]; 
  const dir = g.v("foe_dir"), flat = dir < 4, room_ = (me.st ??= states(g.room(), g.flags())), runs = ([dx, dy]) => { let n = 0; while (n < 30 && x + dx * (n + 2) >= 0 && x + dx * (n + 2) <= 240 && f + dy * (n + 2) >= 48 && f + dy * (n + 2) <= 138 && !blocked(room_, x + dx * (n + 2), f + dy * (n + 2))) n += 2; return n + (dx ? Math.abs(x + dx * n - kx) : Math.abs(f + dy * n - ky)); },
    aside = flat ? [runs([0, 1]) > runs([0, -1]) ? "down" : "up"] : [runs([1, 0]) > runs([-1, 0]) ? "right" : "left"], past = d === "charges" && (dir === 1 ? kx < x - 24 : dir === 2 ? kx > x + 24 : dir === 4 ? ky < f - 24 : ky > f + 24);
  const waking = d === "reels" && g.v("king_left") < 18; let ks = []; const stuck = frames - (me.moved ?? 0) > 6, side = x < kx ? kx - 26 : kx + 26;
  if (waking) d = "paces";
  if (d === "reels" && g.flag("LIGHT") && Math.abs(f - ky) <= 10 && Math.abs(x - kx) > 20) ks = (g.v("hero_left") ? x > kx : x < kx) ? (frames % 24 < 6 ? ["sword"] : []) : [x < kx ? "right" : "left"];      // light reaches
  else if (d === "reels" || past) { if (stuck && Math.abs(f - ky) > 12) ks = [side < 60 || x > side ? "left" : "right"]; else { if (Math.abs(f - ky) > 8) ks.push(f < ky ? "down" : "up"); if (Math.abs(x - side) > 6) ks.push(x < side ? "right" : "left"); else if (Math.abs(f - ky) <= 12) ks = (g.v("hero_left") ? x > kx : x < kx) ? (frames % 24 < 6 ? ["sword"] : []) : [x < kx ? "right" : "left"]; } }
  else if (d === "gathers" || d === "charges") ks = aside; else if (Math.hypot(x - kx, f - ky) < 100) {        // back off, but never into a corner
    const st = (me.st ??= states(g.room(), g.flags())), worth = ([dx, dy]) => { const nx = x + dx * 24, nf = f + dy * 24; if (nx < 0 || nx > 240 || nf < 48 || nf > 134 || [8, 16, 24].some((n) => blocked(st, (x + dx * n) & ~1, (f + dy * n) & ~1))) return -1; return Math.hypot(nx - kx, nf - ky) - Math.max(0, 40 - Math.min(nx, 240 - nx)) - Math.max(0, 16 - Math.min(nf - 48, 134 - nf)); };
    const best = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]].map((d) => [worth(d), d]).sort((a, b) => b[0] - a[0])[0][1]; if (frames % 12 === 0 || !me.go) me.go = [best[0] > 0 ? "right" : best[0] < 0 ? "left" : null, best[1] > 0 ? "down" : best[1] < 0 ? "up" : null].filter(Boolean); ks = me.go;
  }
  const bx = g.v("bolt_x"); if (g.v("bolt") === 1 && Math.abs(g.v("bolt_y") + 2 - f) < 15 && Math.abs(bx - x) < 44 && d !== "charges") { const l = bx < x; ks = g.v("bolt_dir") < 4 && !!g.v("hero_left") !== l ? [l ? "left" : "right"] : Math.abs(bx - x) < 34 ? (frames % 6 < 3 ? ["sword"] : []) : []; }
  if (f > 134) ks = ks.filter((k) => k !== "down");   // the door is that way
  if (`${x},${f}` !== me.spot) { me.spot = `${x},${f}`; me.moved = frames; }
  return ks;
}
/** How near the stack has come to the interrupt table, and that the table is whole. */
function stackCheck(g, after) {
  let low = STACK_FLOOR; while (low < 0xc000 && g.m.peek(low) === 0) low++;
  check(`stack reaches down to 0x${low.toString(16)} ${after}, ${low - STACK_FLOOR} bytes clear of the interrupt table, which is whole`, low - STACK_FLOOR > 48 && g.m.peek(0xbdbd) === 0xc3 && Array.from({ length: 257 }, (_, i) => g.m.peek(0xbe00 + i)).every((b) => b === 0xbd));
}
const SKULL = new Screen(); SKULL.stamp(0, 0, F.SKULL, MAG | BR);      // the king's health takes the line's place
const DIED = new Error("he died"), SEEDS = 6, GUIDED = 6, SOAKS = 8, songs = (n) => new RegExp(`${n}\\[\\] = \\{([^}]*)SONG_END`).exec(SRC)[1].match(/\d+/g).map(Number);

/** The whole game by keyboard alone, from one start or another: nothing here is poked. */
async function journey(wait, guided = false, { save = null, until = null } = {}) {
    const g = await start({ calm: false, wait: wait, save }), { m } = g, been = new Set(["curtain"]); let fires = 0, hunts = 0, wasBoon = 0, wasHunt = 0;
    const AGAINST = { left: "right", right: "left", up: "down", down: "up" }; let bad = settledByWaiting(g), pictures = [], slowest = 0;
    if (!save) check(`starts at the Curtain Wall, holding nothing (${bad.length} cells differ) ${bad.slice(0, 6)}`, g.room() === "curtain" && g.v("pieces") === 0 && bad.length === 0); g.shot("curtain");
    // Shortest way on foot to anywhere `done` likes, replanned whenever he is not where the plan says.
    const plan = (done) => {
      const gate = g.flags(), st = {}, key = (r, x, f) => `${r}/${x}/${f}`, from = [g.room(), g.x(), g.feet()], prev = new Map([[key(...from), null]]), q = [from];
      for (let i = 0; i < q.length; i++) {
        const [r, x, f] = q[i]; if (done(r, x, f)) { const p = []; for (let k = key(r, x, f); prev.get(k); k = prev.get(k)[0]) p.push([prev.get(k)[0], prev.get(k)[1]]); return p.reverse(); }
        st[r] ??= states(r, gate); const next = [];
        for (const [way, k, dx, dy] of [[NORTH, "up", 0, -2], [SOUTH, "down", 0, 2], [WEST, "left", -2, 0], [EAST, "right", 2, 0]]) {      // one step is several paces
          let nx = x, nf = f, a = null;
          for (let p = 0; p < PACES && !a; p++) if (exitsAt(r, nx, nf).includes(way)) { a = cross(r, way, nx, nf, gate); if (!a) break; } else if (!blocked(st[r], nx + dx, nf + dy)) { nx += dx; nf += dy; } else break;
          if (a) next.push([k, a.room, a.x, a.feet]); else if (nx !== x || nf !== f) next.push([k, r, nx, nf]);
        }
        for (const [k, ...n] of next) if (!prev.has(key(...n))) { prev.set(key(...n), [key(r, x, f), k]); q.push(n); }
      }
      return null;
    };
    // Past a great one: stand clear of its beat until, going now, he would be through without meeting it, early or a little late.
    const mayGo = (path) => { const me = GUARDS[g.room()]; if (!me || me.kind === "OGRE" || g.v("foe_gone") || !g.great()) return true; const walk = beat(me), bad = (x, f) => walk.some(([a, b]) => caught(a, b, x, f)); if (bad(g.x(), g.feet())) return true;
      const spots = path.map((k) => k.split("/")).map(([r, x, f]) => [r, +x, +f]); let i = 1; if (!spots[1] || spots[1][0] !== g.room() || !spots.slice(1, 5).some(([r, x, f]) => r === g.room() && bad(x, f))) return true; while (i < 5 && !bad(spots[i][1], spots[i][2])) i++; let end = i; while (spots[end] && spots[end][0] === g.room() && bad(spots[end][1], spots[end][2])) end++;
      if (g.v("boon") === TURNED || g.v("boon") === ROOTED) return false; const st = guardOf(g), when = [st]; for (let t = 0; t < end + 9; t++) when.push(guardNext(me, when.at(-1)));
      return [0, 1, 3, 5, 7].every((late) => { for (let k = 1; k < end; k++) for (const w of [when[k + late], when[k + late + 1]]) if (guardOut(me, w) && caught(w.x, w.y, spots[k][1], spots[k][2])) return false; return true; }); };
    const go = (label, done) => { let stuck = -1, still = 0, route = [], on = new Map(), was = "";
      for (let tries = 0; tries < 4000; tries++) {
        if (done(g.room(), g.x(), g.feet())) return true;
        const spot = `${g.room()}/${g.x()}/${g.feet()}`, now = [...g.flags()].join(); if (now !== was || !on.has(spot)) { was = now; route = plan(done); if (!route) return false; on = new Map(route.map(([k], i) => [k, i])); }
        const p = route.slice(on.get(spot) ?? 0, (on.get(spot) ?? 0) + 12).map((n) => n[1]); if (!p.length) return false;
        if (g.w("loops") === stuck) { if (++still > 3) { g.tap(); still = 0; } } else still = 0; stuck = g.w("loops");        // someone is talking to him
        if (g.v("boon") === ROOTED) { m.frames(2); continue; }
        if (!mayGo(route.slice(on.get(spot) ?? 0, (on.get(spot) ?? 0) + 60).map((n) => n[0]))) { m.frames(2); continue; }
        if (g.v("boon") && !wasBoon) fires++; wasBoon = g.v("boon"); if (g.v("stalk") === HERE && !wasHunt) hunts++; wasHunt = g.v("stalk");
        // something in his way, level with him: hit it
        const fx = g.v("foe_x") - g.x(), foe = g.foe(); if (foe && !g.v("foe_gone") && !g.v("foe_stun") && !g.v("swing") && !g.v("hurt") && Math.abs(g.v("foe_y") - g.feet()) < 15 && Math.abs(fx) < 30 && (fx < 0) === !!g.v("hero_left") && (foe !== "BONES" || g.flag("BLADE")) && g.v("spot") === 255) { g.hold(["sword"], 3); m.frames(12); continue; }
        const press = wasBoon === TURNED ? AGAINST[p[0]] : p[0];
        let run = 1; while (run < p.length && p[run] === p[0] && run < 12) run++;
        const r0 = g.room(), l0 = g.w("loops"); m.core.keyDown(...KEY[press]);
        let f = 0; while (g.w("loops") - l0 < run && g.room() === r0 && f++ < 60) m.frames(1);
        m.core.keyUp(...KEY[press]);
        if (g.room() !== r0) { const l = g.w("loops"); let t = 0; while (g.w("loops") === l && t++ < 60) m.frames(1); slowest = Math.max(slowest, t); m.frames(2); if (g.foe() || g.v("foe_gone")) { let b = compare(g); const first = b; for (let i = 0; b.length && i < 6; i++) { m.frames(1); b = compare(g); } if (b.length && (m.frames(6), heardOut(g))) for (let i = 0; i < 8 && (b = compare(g)).length; i++) m.frames(1); if (first.length && process.env.JDBG) console.log(`      ${g.room()}: ${first} then ${b}; foe ${g.foe()} ${g.v("foe_x")},${g.v("foe_y")} gone ${g.v("foe_gone")} bolt ${g.v("bolt")} ${g.v("bolt_x")},${g.v("bolt_y")} stalk ${g.v("stalk")} ${g.v("stalk_x")},${g.v("stalk_y")}, man ${g.x()},${g.feet()}`); pictures.push([g.room(), b.length, b.slice(0, 5)]); }      /* the king talks over his own arrival */  if (!been.has(g.room())) { been.add(g.room()); g.shot(g.room()); } }
        else m.frames(1);
        if (!g.v("lives")) return false;
      }
      return false;
    };
    // Things a player does when he gets there.
    const has = (n) => g.flag(n) > 0, tell = (n) => { for (let i = 0; i < n; i++) { const l = g.w("loops"); m.frames(8); if (g.w("loops") !== l) return; g.hold(["fire"], 5); m.frames(8); } };
    const at = (s) => (r, x, f) => r === s.room && near(s, x, f) && (!exitsAt(r, x, f).length || r === "thorngate") && !SPOTS.some((o) => o !== s && o.room === r && near(o, x, f));
    const spotOf = (room, how) => SPOTS.find((s) => s.room === room && s.how === how), employ = (s) => { if (!go(`${s.how} ${s.room}`, at(s))) return false; while (g.v("swing")) m.frames(1); g.hold([s.how === "HIT" ? "sword" : "fire"], 5); m.frames(12); let k = 0; while (g.v("job") && k++ < 400) m.frames(1); if (k) m.frames(4); tell(4); return true; };
    const get = (p) => go(`the ${p.flag} in ${p.room}`, (r, x, f) => r === p.room && Math.abs(x - p.at[0] * 8) < 13 && f <= p.at[1] * 8 + 6 && f + 16 > p.at[1] * 8 + 1) && (m.frames(8), tell(3), has(p.flag)), prize = (f) => PRIZES.find((p) => p.flag === f);
    const fightIn = (room, over, style) => { const held = new Set(), press = (ks) => { for (const k of [...held]) if (!ks.includes(k)) { m.core.keyUp(...KEY[k]); held.delete(k); } for (const k of ks) if (!held.has(k)) { m.core.keyDown(...KEY[k]); held.add(k); } }, me = {};
      for (let n = 0; n < 15000 && !over() && g.v("lives"); n++) { if (g.room() !== room) { press([]); if (!go(room, (r) => r === room)) return false; } const l = g.w("loops"), ks = style(n, me); press(ks); m.frames(1); me.still = g.w("loops") === l ? (me.still ?? 0) + 1 : 0; if (me.still > 8) { press([]); g.tap(); me.still = 0; } } press([]); tell(3); return over(); };
    const clear = (k, d = 4) => { const [dx, dy] = { left: [-d, 0], right: [d, 0], up: [0, -d], down: [0, d] }[k], x = g.x() + dx, f = g.feet() + dy; return (dx >= 0 || x > 4) && (dx <= 0 || x < 236) && (dy >= 0 || f > 50) && (dy <= 0 || f < 140) && !blocked(states(g.room(), g.flags()), x & ~1, f & ~1); };
    // Get level with him, face him, and hit whatever comes: a bolt, or bones.
    const swordsman = (n, me) => { const x = g.x(), f = g.feet(), ex = g.v("foe_x"), ey = g.v("foe_y"), b = g.v("bolt") === 1, foe = g.foe(), dx = ex - x, dy = ey - f; if (g.v("foe_gone")) return []; if (g.v("boon") === TURNED) return [];
      if (b && Math.abs(g.v("bolt_y") + 2 - f) < 14 && Math.abs(g.v("bolt_x") - x) < 34) { const want = g.v("bolt_x") < x ? 1 : 0, dir = g.v("bolt_dir"); if (dir < 4 && !!g.v("hero_left") !== !!want) return [want ? "left" : "right"]; return n % 6 < 3 ? ["sword"] : []; }
      const go = []; if (foe === "BONES" && Math.abs(dx) < 25 && Math.abs(dy) < 14) { if ((dx < 0) !== !!g.v("hero_left") && dx) return [dx < 0 ? "left" : "right"]; return n % 6 < 3 ? ["sword"] : []; }
      if (Math.abs(dy) > 6) go.push(dy > 0 ? "down" : "up"); const gap = foe === "BONES" ? 22 : 56; if (Math.abs(dx) > gap + 8) go.push(dx > 0 ? "right" : "left"); else if (Math.abs(dx) < gap - 16) go.push(dx > 0 ? "left" : "right"); else if (!go.length && (dx < 0) !== !!g.v("hero_left")) go.push(dx < 0 ? "left" : "right");
      const free = go.filter((k) => clear(k)); if (free.length || !go.length) { me.side = null; return free; } if (!me.side || !clear(me.side)) me.side = ["left", "right", "up", "down"].filter((k) => clear(k))[(n >> 5) % 3] ?? (x < 120 ? "right" : "left"); return [me.side]; };
    const under = (r, x, f) => r === "barbican" && f === 64 && x >= 112 && x <= 128; const story = [];
    // hurt, and with a well untouched or the gods in his debt, he sees to himself before the next errand
    const rest = () => { if (!g.v("lives") || g.v("hearts") > 2 || g.room() === HEART) return; if (has("GATE") && INSIDE.includes(g.room()) && !has("WELL2")) return void employ(spotOf("cloister", "READ")); if (g.flag("FAVOUR")) employ(spotOf(has("MANTLE") ? "chapelruin" : "deepwood", "PRAY")); };
    const did = (what, ok) => { story.push(`${ok ? "" : "NOT "}${what} (${g.v("lives")}/${g.v("hearts")} ${(g.w("tick_count") / 50 | 0)}s)`); if (!ok && !g.v("lives")) { console.log(`      he died before he ${what.replace(/^he /, "")}, at ${(g.w("tick_count") / 50) | 0}s: ${story.join(", ")}`); throw DIED; } check(what, ok); if (ok) {
      let kept = null; for (let i = 0; i < 20 && !(kept && FLAGS.every((f, k) => kept[14 + k] === g.flag(f))); i++) { kept = readSave(m.frame()); m.frames(1); }      // without his going through a door
      const lost = kept ? FLAGS.filter((f, k) => kept[14 + k] !== g.flag(f)) : ["everything"]; if (lost.length && g.v("lives") && !g.v("won")) check(`and it is saved there and then (${lost} not, after "${what}")`, false);
      if (until && what.includes(until)) throw { kept, story }; rest(); } else { g.shot("stuck"); throw new Error(`the player got no further: ${g.room()} ${g.x()},${g.feet()}, ${g.v("lives")} lives, ${g.v("hearts")} hearts, foe ${g.foe()} ${g.v("foe_x")},${g.v("foe_y")} gone ${g.v("foe_gone")}; ${story.join(", ")}`); } return ok; };
    const visit = (room, how, flag, what) => did(what, employ(spotOf(room, how)) && has(flag)), duel = (room, flag, what) => did(what, go(room, (r) => r === room) && fightIn(room, () => has(flag), swordsman));
    const readLine = (say) => { const s = new Screen(); A.text(s, 16 - (say.length >> 1), 23, say, YEL); return Array.from({ length: 20 }, (_, i) => 6 + i).every((cx) => cellBytes(s, cx, 23).join() === g.cell(cx, 23).join()); };
    /** Knows nothing of the castle: reads the bottom line and the arrows off the screen, and does as they say. */
    const follow = () => {
      const pointing = () => { const [a, b] = [5, 26].map((cx) => g.cell(cx, 23).join()); return a === b ? F.ARROWS.findIndex((rows) => { const s = new Screen(); s.stamp(0, 0, rows, WHT | BR); return cellBytes(s, 0, 0).join() === a; }) : -1; };
      // what a line asks for is all he goes by; two lines that read the same ask the same
      const act = { "BEAT THE SORCERER": (r) => fightIn(r, () => g.v("foe_gone") === 255 || SPELLS.some((f, i) => LAIRS[r]?.[1] === i && has(f)), swordsman), "LAY FIVE TO REST": (r) => fightIn(r, () => has("REST"), swordsman), "HIT EAST WEST NOON": () => { for (const s of SPOTS.filter((x) => x.room === "stones")) employ(s); }, "TO THE BARBICAN": () => { go("clear of the gate", (r, x, f) => r === "barbican" && x > 100 && x < 140 && f > 70 && f < 90); m.frames(200); }, "FACE THE DEAD KING": () => fightIn(HEART, () => has("KING"), (n, me) => fighter(g, n, me)) };
      const seen = []; let turns = 0, tries = 0;
      while (g.v("lives") && turns++ < 900) {
        if (g.v("hearts") < 2 && !g.v("boon") && g.flag("FAVOUR") && has("MANTLE") && g.room() === "chapelruin") employ(spotOf("chapelruin", "PRAY"));
        tell(2); for (let i = 0; i < 300 && g.v("lives") && !GOALS.some((q) => readLine(q.say)) && g.room() !== HEART; i++) { m.frames(2); if (i % 20 === 19) tell(1); if (i % 40 === 39) { const st = states(g.room(), g.flags()); const from = g.room(), aside = (r, x, f) => r === from && !SPOTS.some((s) => s.room === r && near(s, x, f)) && !blocked(st, x, f); if (!go("a step aside", aside)) go("out of the way", (r) => r !== from); } }
        const skulls = g.room() === HEART && [12, 13, 14, 15].every((cx) => g.cell(cx, 23).join() === cellBytes(SKULL, 0, 0).join()), line = skulls ? "FACE THE DEAD KING" : GOALS.find((q) => readLine(q.say))?.say, arrow = pointing(); if (!g.v("lives")) break;
        if (!line || arrow < 0) return did(`he is told what to do in ${g.room()} (${line}, ${arrow})`, false);
        if (seen.at(-1) !== line) { seen.push(line); story.push(`${line} (${g.v("lives")}/${g.v("hearts")} ${(g.w("tick_count") / 50) | 0}s)`); tries = 0; if (line === "TAKE THE THRONE") return true; }
        const here = g.room(); been.add(here); if (process.env.JDBG) console.log(`      ${line} ${arrow} ${here} ${g.x()},${g.feet()}`);
        if (arrow !== ARRIVED) { const key = ["up", "down", "left", "right"][arrow]; let a = go(`out by ${arrow}`, (r, x, f) => r === here && exitsAt(r, x, f).includes(arrow) && !!cross(r, arrow, x, f, g.flags())); for (let i = 0; a && i < 40 && g.room() === here; i++) g.hold([g.v("boon") === TURNED ? AGAINST[key] : key], 2); m.frames(3); if (!a && g.v("lives")) return did(`he can leave ${here} the way the arrow points for ${line}`, false); continue; }
        if (++tries > 25) return did(`he can do as he is told: ${line}`, false);
        const p = PRIZES.find((q) => q.room === here && !has(q.flag) && (!q.when || has(q.when))); if (act[line]) act[line](here); else if (p && (GOALS.find((q) => q.say === line).take || !GOALS.find((q) => q.say === line).how)) get(p); else { const how = GOALS.find((q) => q.say === line).how, s = SPOTS.find((q) => q.room === here && (how ? q.how === how : ["TALK", "PRAY", "HIT", "READ"].includes(q.how)) && !(here === "cloister" && q.how === "READ")); if (s) employ(s); }
      }
      if (!g.v("lives")) did("he does all he is told", false); return false;
    };
    if (guided) { check("a stranger who only does what the bottom line and arrows say gets as far as the empty throne", follow()); console.log(`      ${story.join(", ")}; ${been.size} rooms seen`); check("with the whole crown", g.v("pieces") === 15); }
    else {
    go("gate", under); g.hold(["up"], 30); check(`with nothing, the gate stays shut (feet at ${g.feet()})`, g.room() === "barbican" && g.feet() === 64 && !g.v("gate_open"));
    duel("wtower", "EMBER", "the sorcerer of the West Tower goes up in his own fire"); visit("masons", "TALK", "WITH_WREN", "hires Wren with the sorcerer's gold"); g.shot("wren"); did("has him open the strongroom", employ(spotOf("longwall", "USE")) && has("STRONG")); did("takes the silver", get(prize("SILVER"))); visit("smithy", "TALK", "BLADE", "the smith puts it on his blade");
    did("the well heals him", employ(spotOf("wellyard", "READ")) && has("WELL1"));
    const [east, west, noon] = SPOTS.filter((s) => s.room === "stones"); employ(west); for (let i = 0; i < 5 && !has("WOKEN"); i++) for (const s of [east, west, noon]) employ(s); /* a blow at a crow can strike a stone, and he must begin again */ did("wakes the stones, after one wrong try", has("WOKEN")); did("takes the first quarter from the barrow", get(prize("QUARTER1")));
    employ(spotOf("wolfrun", "USE")); check("with no axe, the oak stays where it is", !has("TREE")); did("slips past the worm for the axe", get(prize("AXE"))); did("cuts through the oak", employ(spotOf("wolfrun", "USE")) && has("TREE"));
    duel("darkhollow", "REST", "lays five of the dead to rest"); did("takes the second quarter from the graves", get(prize("QUARTER2")));
    did("cuts the thorns", employ(spotOf("thorngate", "HIT")) && has("THORNS")); did("finds the harp", get(prize("HARP")));
    go("barbican", (r) => r === "barbican"); m.frames(74); g.shot("gate-rising"); m.frames(120); check("with both, the gate rises by itself", g.v("gate_open") === 1); g.shot("gate-open");
    did("walks through it into the Great Hall", go("hall", (r) => r === "hall")); visit("feasting", "TALK", "GAVE_HARP", "the minstrel gives him a life for the harp");
    did("finds the ham", get(prize("HAM"))); visit("kitchens", "TALK", "GAVE_HAM", "the cook gives him a fifth heart"); check(`he has five (${g.v("most")})`, g.v("most") === 5);
    duel("library", "RIME", "the sorcerer of the library freezes"); did("takes the candle", get(prize("CANDLE"))); duel("solar", "MIRROR", "the sorcerer of the solar is turned about"); did("takes the book", get(prize("BOOK")));
    for (let i = 0; i < 4 && !has("RUNG"); i++) for (const r of ["chapel", "trophy", "gallery"]) employ(spotOf(r, "HIT")); did("rings the three bells in order", has("RUNG"));
    did("throws the lever", employ(spotOf("guardroom", "HIT")) && has("LEVER")); did("takes the third quarter from the treasury", get(prize("QUARTER3")));
    did("takes the ring from the oubliette", get(prize("RING"))); visit("cloister", "TALK", "VEIL", "the lady gives him her veil for it");
    did("slips past another for the pick", get(prize("PICK"))); did("digs through the rockfall", employ(spotOf("forgotten", "USE")) && has("ROCKS"));
    visit("hollowoak", "TALK", "LIGHT", "the wise man puts light in his sword"); visit("chapelruin", "PRAY", "MANTLE", "Brigid gives him her mantle"); did("walks through the fire to the last quarter", get(prize("QUARTER4"))); check(`the crown is whole (${g.v("pieces")})`, g.v("pieces") === 15); g.shot("whole");
    for (let i = 0; i < 4 && g.v("hearts") < 5 && g.flag("FAVOUR"); i++) employ(spotOf("chapelruin", "PRAY"));
    visit("guardroom", "TALK", "WITH_BRAN", "Sir Bran comes for the asking"); did("Bran fells the ogre on the stair", employ(spotOf("hall", "USE")) && has("OGRE")); g.shot("ogre-gone");
    go("the seat", (r) => r === HEART); did("beats the Barrow King", fightIn(HEART, () => has("KING"), (n, me) => fighter(g, n, me)));
    }
    const told = readLine, before = g.w("score"); let crowned = 0; for (let i = 0; i < 40 && !crowned; i++) { go("throne", (r, x, f) => atHeart(r, x, f)); m.frames(4); crowned = told("THE CROWN IS WHOLE"); } m.frames(140); g.shot("crowned");
    const rooms = been.size; did("is crowned before the throne, for 5000", g.room() === HEART && g.w("score") >= before + 5000 && told("THE CROWN IS WHOLE")); console.log(`      ${story.join(", ")}`);
    console.log(`      on the way: ${fires} flames touched, ${hunts} visits from the stalker, ${(g.w("tick_count") / 50).toFixed(0)}s`);
    if (!save) check(`${rooms} of ${ROOMS.length} rooms were seen on that road`, rooms > 15);
    const off = pictures.filter((p) => p[1]); check(`each of ${pictures.length} arrivals matched its mockup, panel and all ${off.length ? JSON.stringify(off.slice(0, 3)) : ""}`, off.length === 0);
    check(`a change of room takes ${slowest} frames at most`, slowest <= 20);
    m.frames(200); g.hold(["fire"], 8); m.frames(10); stackCheck(g, "after a whole game"); check("then back to the title", g.v("on_title") === 1);
    g.hold(["fire"], 8); m.frames(60); check("and a new game starts empty-handed", g.v("pieces") === 0 && !g.v("gate_open") && g.room() === "curtain" && g.v("hearts") === 4);
  }

const PARTS = {
  async sound() {
    const g = await start({ playing: false }), { m } = g;
    const t0 = g.w("tick_count"); m.frames(100);
    check(`interrupt runs at 50Hz (${g.w("tick_count") - t0} in 100 frames)`, Math.abs(g.w("tick_count") - t0 - 100) <= 1);
    g.shot("title");
    // what the C file says is what gets played
    const src = readFileSync(path.join(ROOT, "games", "barrowkeep.c"), "utf8");
    const NAMES = "R D3 E3 F3 G3 A3 B3 C4 D4 E4 F4 G4 A4 B4 C5 D5".split(" ");
    const phrases = [...src.matchAll(/PH\d+\[\]\s*= \{ ([^}]*) \}/g)].map((x) => x[1].split(", ").map((n) => { const [a, b] = n.split(","); return [NAMES.indexOf(a), +b]; }));
    const songOf = (n) => new RegExp(`${n}\\[\\] = \\{([^}]*)SONG_END`).exec(src)[1].match(/\d+/g).map(Number);
    check(`all ${phrases.length} phrases are 32 units long`, phrases.length === 18 && phrases.every((p) => p.reduce((a, [, l]) => a + l, 0) === 32));
    // Call with the first frame of the song already played, so listening begins at the second.
    function listen(b, name, seconds, unit = 9) {
      const score = songOf(name).flatMap((p) => phrases[p]).flatMap(([n, l]) => Array(l * unit).fill(n));
      let wrong = 0, quiet = 0, loud = 0;
      for (let i = 1; i <= seconds * 50; i++) { b.m.frames(1); if (name === "SONG_GROUNDS") { b.setw("stalk_wait", 60000); b.set("hearts", 4); } /* or he is dead in two minutes */ if (b.v("lead_note") !== score[i % score.length]) wrong++; const l = b.m.audioRms(); if (l < 0.002) quiet++; loud = Math.max(loud, l); }
      return { wrong, quiet: quiet / (seconds * 50), loud, length: score.length / 50 };
    }
    const b = await start({ playing: false }), b2 = await boot(path.join(ROOT, "public", "barrowkeep.sna")), t = { m: b2, v: (n) => b2.peek(sym.get(n)) };
    while (t.v("lead_note") === 0) b2.frames(1);
    const first = listen(t, "SONG_TITLE", 55);
    check(`title tune plays as written for 55s, round its ${first.length.toFixed(0)}s loop (${first.wrong} frames off)`, first.wrong === 0);
    const opening = songOf("SONG_GROUNDS")[0];
    b.m.core.keyDown(...KEY.fire); while (b.v("phrase") !== opening) b.m.frames(1); b.m.core.keyUp(...KEY.fire);
    const s = listen(b, "SONG_GROUNDS", 130);
    check(`grounds tune plays as written for 130s, round its ${s.length.toFixed(0)}s loop (${s.wrong} frames off)`, s.wrong === 0);
    check(`it stays soft, sounds, and has gaps in it (loudest ${s.loud.toFixed(3)}, silent ${(s.quiet * 100).toFixed(0)}%)`, s.loud > 0.005 && s.loud < 0.05 && s.quiet > 0.02 && s.quiet < 0.5);
    // the stalker's tune cuts in, and the grounds go on from the next phrase when it leaves
    const h = await start({ playing: true }), before = songOf("SONG_GROUNDS").slice(0, 4), i = before.indexOf(h.v("phrase"));
    h.setw("stalk_wait", 2); let k = 0; while (h.v("phrase") < 12 && k++ < 10) h.m.frames(1); const own = songOf("SONG_STALKER");
    check(`the stalker brings its own tune within ${k} frames`, h.v("stalk") === HERE && h.v("phrase") === own[0]);
    h.set("boon", BLIND); h.set("boon_left", 250); const e = listen(h, "SONG_STALKER", 8, 6); check(`played as written (${e.wrong} frames off)`, e.wrong === 0);
    h.setw("stalk_hunt", 1); h.m.frames(6); check(`and the grounds resume at phrase ${h.v("phrase")}, where they were left`, h.v("phrase") === before[i + 1]);
    // indoors has a tune of its own; and a stalker met outside and lost inside leaves that one playing
    const k2 = await start(), castle = songOf("SONG_CASTLE"), ground = songOf("SONG_GROUNDS"); k2.gate(1); k2.enter("hall"); k2.m.frames(4); const inTune = k2.v("phrase"); k2.enter("barbican"); k2.m.frames(4); const outTune = k2.v("phrase");
    k2.set("stalk_x", 0); k2.set("stalk_y", 144); k2.set("stalk_rise", 0); k2.set("stalk", HERE); k2.set("tune_left", 2); k2.setw("stalk_hunt", 300); k2.enter("hall"); k2.set("stalk", HERE); k2.setw("stalk_hunt", 1); k2.m.frames(8);
    check(`the tune changes at the gate (${inTune} in, ${outTune} out), and follows him past a stalker (${k2.v("phrase")})`, inTune === castle[0] && outTune === ground[0] && k2.v("phrase") === castle[0] && !ground.includes(castle[0]));
    // a room is read with its bank switched in and the music running: not one tick may be lost
    const c = await start(), song = songOf("SONG_GROUNDS").flatMap((p) => phrases[p]).flatMap(([n, l]) => Array(l * 9).fill(n));
    const t1 = c.w("tick_count"), seen = []; let f = 0, rooms = 0, last = c.room(); const step = () => { c.m.frames(1); f++; seen.push(c.v("lead_note")); if (c.room() !== last) { rooms++; last = c.room(); } c.set("hearts", 4); };
    c.set("hero_y", 48); for (const k of ["right", "left"]) { const end = f + 750; c.m.core.keyDown(...KEY[k]); while (f < end) step(); c.m.core.keyUp(...KEY[k]); }
    let best = 1e9; for (let o = 0; o < 400; o++) best = Math.min(best, seen.reduce((n, x, j) => n + (x !== song[(o + j) % song.length]), 0));
    check(`changing room ${rooms} times costs the music nothing (${f - (c.w("tick_count") - t1)} ticks lost, ${best} notes off)`, rooms >= 3 && c.w("tick_count") - t1 === f && best === 0);
  },

  /** The whole game by keyboard alone: nothing here is poked. */
  ...Object.fromEntries(Array.from({ length: SEEDS }, (_, i) => [i ? `journey-${i + 1}` : "journey", async () => { try { await journey(i * 13); console.log("      crowned"); } catch (e) { if (e !== DIED) throw e; } }])),      // dying is allowed, being stuck is not; and see the end, where enough of them must live

  ...Object.fromEntries(Array.from({ length: GUIDED }, (_, i) => [`guided-${i + 1}`, async () => { try { await journey(i * 17 + 5, true); console.log("      crowned"); } catch (e) { if (e !== DIED) throw e; } }])),

  /** A real save, from well into a game played by keyboard, taken up another day by the stranger who only follows the line and the arrows. */
  ...Object.fromEntries(["the first quarter", "fifth heart", "third quarter", "last quarter"].map((until, i) => [`resume-${i + 1}`, async () => {
    let got = null; for (let seed = 1; !got && seed < 5; seed++) try { await journey(seed * 13, false, { until }); } catch (e) { if (e.kept) got = e; else if (e !== DIED) throw e; }
    check(`a save was taken after ${until}`, !!got); let crowned = 0, died = 0;
    for (const wait of [3, 20, 37]) { if (crowned) break; try { await journey(wait, true, { save: got.kept }); crowned++; } catch (e) { if (e !== DIED) throw e; died++; } }
    console.log(`      gone on with after ${until}: ${crowned} crowned, ${died} died`);
  }])),

  /** Progress: kept at doors and with every gain, read off the screen as the web page does, and gone on with after a death or another day. */
  async save() {
    check(`the page and the game agree where it is (0x${SAVE_AT.toString(16)}, ${SAVE_BYTES})`, defined("saved") === SAVE_AT && defined("SAVE_BYTES") === SAVE_BYTES);
    const seen = (g) => { for (let i = 0; i < 6; i++) { const s = readSave(g.m.frame()); if (s) return s; g.m.frames(1); } return null; }, words = (g, y, x, n) => Array.from({ length: n }, (_, i) => g.cell(x + i, y).some(Boolean) ? 1 : 0).join("");
    const g = await start({ playing: false }); check("a new player's title says nothing of going on", !seen(g) && !words(g, 16, 5, 22).includes("1"));
    g.hold(["fire"], 10); g.m.frames(40); g.hold(["fire"], 5); g.m.frames(12); g.calm(); check("a new game is kept from the start", !!seen(g) && seen(g)[9] === 3);
    const got = ["SILVER", "GAVE_SILVER", "BLADE", "MET_SMITH", "EMBER", "REST", "WOKEN", "READ_WITCH", "GATE", "HAM", "THORNS"]; for (const f of got) g.flag(f, 1); g.pieces(3); g.gate(1); g.set("most", 5); g.set("hearts", 3); g.set("lives", 2); g.setw("score", 12340); g.flag("FAVOUR", 4); g.set("king_hp", 6);
    g.enter("hall"); g.m.frames(6); g.shot("save-before"); const at = [g.v("entry_x"), g.v("entry_y")], kept = seen(g), black = [0, 1, 2, 3, 4, 27, 28, 29, 30, 31].every((cx) => g.m.peek(0x5800 + 23 * 32 + cx) === 0);
    check("nothing of it can be seen", black && compare(g, false).length === 0); check("it goes to text and back", toText(fromText(toText(kept))) === toText(kept) && fromText(`${toText(kept).slice(0, 40)}00${toText(kept).slice(42)}`) === null && fromText("junk") === null);
    const same = (h, what, lives, hearts, score) => { const off = got.filter((f) => !h.flag(f)); const now = [h.room(), h.v("entry_x"), h.v("entry_y"), h.v("hearts"), h.v("most"), h.v("lives"), h.w("score"), h.v("pieces"), h.v("gate_open"), h.flag("FAVOUR"), h.v("king_hp")].join(); const wanted = [...what, hearts, 5, lives, score, 3, 1, 4, 6].join(); if (off.length || now !== wanted) console.log(`      ${now} not ${wanted}; ${off}`); return !off.length && now === wanted; };
    const h = await start({ playing: false, save: fromText(toText(kept)), wait: 21 }); check("another day, the title offers to go on, or to start again", words(h, 16, 5, 22).includes("1")); h.shot("save-title"); check("and still shows the save to the page", toText(seen(h) ?? []) === toText(kept));
    h.hold(["fire"], 10); h.m.frames(50); h.calm(); check("0 goes on: same room, same door, with everything he had", same(h, ["hall", ...at], 2, 3, 12340)); h.set("foe_stun", 24); h.m.frames(6); const b = compare(h); check(`and the picture is right (${b.length} cells differ) ${b.slice(0, 5)}`, b.length === 0); h.shot("save-after");
    const pressed = songs("SONG_CASTLE"); check("to the castle's own tune", pressed.includes(h.v("phrase")));
    // the last man falls
    h.set("foe_kind", 0); h.set("lives", 1); h.set("hearts", 1); h.set("hurt", 0); h.set("grace", 0); h.set("foe_stun", 0); h.set("foe_gone", 0); h.set("foe_x", h.x()); h.set("foe_y", h.feet()); let n = 0; while (h.v("on_title") !== 1 && n++ < 200) h.m.frames(1);
    check("dead, he is back at the title with his progress kept", h.v("on_title") === 1 && seen(h)?.[9] === 3); h.m.frames(10); h.hold(["fire"], 10); h.m.frames(50); h.calm(); check("and goes on from the first room with three men, whole, and no score", same(h, ["curtain", 104, 112], 3, 5, 0));
    // 1 begins again
    const k = await start({ playing: false, save: kept, wait: 4 }); k.m.core.keyDown(3, 1); k.m.frames(8); k.m.core.keyUp(3, 1); k.m.frames(40); k.hold(["fire"], 5); k.m.frames(12); check("1 starts again with nothing", k.room() === "curtain" && !k.flag("BLADE") && k.v("pieces") === 0 && k.v("most") === 4 && seen(k)?.[4] === 0);
    // the crown worn, there is nothing to go on with
    const c = await start(); c.gate(1); c.pieces(15); c.flag("KING", 1); c.enter(HEART); c.m.frames(6); const before = seen(c); c.set("hero_x", 120); c.set("hero_y", 40); c.m.frames(20); c.set("hero_x", 120); let w8 = 0; while (c.v("on_title") !== 1 && w8++ < 60) { c.hold(["fire"], 6); c.m.frames(6); } c.m.frames(10);
    const last = seen(c); check("crowned, the save is one with nobody in it", c.v("won") === 1 && before && !isOver(before) && !!last && isOver(last)); check("and the title offers only a new game", c.v("on_title") === 1 && !words(c, 16, 5, 22).includes("1"));
    // a save from a keep built differently, or a spoiled one
    for (const [what, i] of [["another keep", 2], ["a damaged save", 20]]) { const odd = kept.slice(); odd[i] ^= 1; if (i === 2) odd[13] = 0xa5 ^ ((odd.reduce((a, x, j) => a + (j === 13 ? 0 : x), 0)) & 255); const w = await start({ playing: false, wait: 2 }); for (let j = 0; j < SAVE_BYTES; j++) w.m.poke(SAVE_AT + j, odd[j]); w.hold(["fire"], 10); w.m.frames(40); check(`${what} is not gone on with`, w.v("fresh") === 1 && w.v("pieces") === 0); }
    // every room can be gone on from
    const bad = []; for (let i = 0; i < ROOMS.length; i += 3) { const r = ROOMS[i], q = await start({ wait: i }); q.gate(1); q.pieces(3); if (r !== "curtain") q.enter(r); q.m.frames(4); const s = seen(q); if (!s) { bad.push(`${r}: none`); continue; } const z = await start({ playing: false, save: s, wait: 3 }); z.hold(["fire"], 10); z.m.frames(50); heardOut(z); z.calm(); z.set("foe_stun", 24); z.m.frames(6); const d = compare(z, false); if (z.room() !== r || d.length || Math.abs(z.x() - q.v("entry_x")) + Math.abs(z.v("hero_y") - q.v("entry_y"))) bad.push(`${r}: in ${z.room()} ${d.slice(0, 4)}`); }
    check(`gone on with from ${Math.ceil(ROOMS.length / 3)} rooms ${bad.slice(0, 3).join("; ")}`, bad.length === 0);
  },

  /** Every goal in turn, in rooms all over the castle: the line, and both arrows, are what the model says. */
  async guide() {
    const g = await start({ wait: 9 }), off = [], seen = new Set(); let n = 0;
    for (const [i, q] of GOALS.entries()) {
      for (const f of FLAGS) if (!["ALWAYS", "FAVOUR"].includes(f)) g.flag(f, 0); for (const p of GOALS.slice(0, i)) for (const f of [p.need, p.done[0]]) if (f) g.flag(f, 1); if (q.need) g.flag(q.need, 1); if (g.flag("REST")) g.flag("BLADE", 1);
      g.pieces([1, 2, 3, 4].reduce((m, k) => m | (g.flag(`QUARTER${k}`) << (k - 1)), 0)); g.gate(g.flag("GATE")); seen.add(goalOf(g.flags()));
      for (const [j, r] of ROOMS.entries()) { if ((j + i) % 6 && !q.in.split(" ").includes(r)) continue; if (r === g.room() || r === HEART || (INSIDE.includes(r) && !g.flag("GATE"))) continue; g.enter(r); g.set("hearts", 4); g.set("boon", 0); g.set("spot", 254); n++; const b = settled(g); if (g.room() !== r || g.v("goal") !== i || b.length) off.push(`${q.say} in ${r}: goal ${g.v("goal")}, ${b.slice(0, 4)}`); }
    }
    check(`${seen.size} goals over ${n} rooms: line and arrows as they should be ${off.slice(0, 4).join("; ")}`, off.length === 0 && seen.size === GOALS.length);
  },

  /** Come into rooms with everything alive in them, over and over: whatever is out of place must be put right within a few frames. */
  async arrivals() {
    const g = await start({ calm: false }), { m } = g, stay = [], brief = []; g.gate(1); g.pieces(3); g.flag("BLADE", 1); g.set("told_mage", 1); g.set("told_flame", 62); let n = 0;
    for (let k = 0; k < 6; k++) for (const r of ROOMS) {
      if (r === g.room()) continue; m.poke(sym.get("seed"), (k * 41 + n * 7) & 255 | 1); g.set("hearts", 4); g.set("boon", 0); g.setw("stalk_wait", 200); if (g.v("stalk") === HERE) g.set("stalk", AWAY); g.enter(r); n++;
      const say = () => `${r} ${compare(g, false)}; ${g.foe()} ${g.v("foe_x")},${g.v("foe_y")} step ${g.v("foe_step")}, man ${g.x()},${g.feet()}, bolt ${g.v("bolt")} ${g.v("bolt_x")},${g.v("bolt_y")}, stalk ${g.v("stalk")}`;
      for (let i = 0; i < 12; i++) { m.frames(2); g.set("hearts", 4); g.set("hurt", 0); if (compare(g, false).length) { const s = say(); let w = 0; while (w++ < 8 && compare(g, false).length) m.frames(1); (w > 8 ? stay : brief).push(s); break; } }
    }
    check(`${n} arrivals with everything moving: ${brief.length} had a cell a frame or two behind, ${stay.length} left one wrong ${stay.slice(0, 3).join(" | ")}`, stay.length === 0); if (process.env.JDBG) for (const b of brief.slice(0, 12)) console.log(`      ${b}`);
  },

  /** Go into every room and hold it against its mockup, whichever way in comes to hand. */
  async rooms() {
    const g = await start({ wait: 3 }); g.gate(1); const off = []; let slow = 0;
    for (const r of ROOMS) { if (r === g.room()) g.enter(ROOMS[1]); slow = Math.max(slow, g.enter(r)); g.set("hearts", 4); const b = settled(g); if (g.room() !== r || b.length) off.push(`${r} ${b.length}: ${b.slice(0, 4)}`); g.shot(`room-${r}`); }
    for (const [r, b] of Object.entries(BARRIERS)) { g.flag(b.flag, 1); g.enter(r); const d = settled(g); if (d.length) off.push(`${r} opened ${d.length}: ${d.slice(0, 4)}`); g.shot(`room-${r}-open`); }
    for (const p of PRIZES) { for (const q of [p.when, "BLADE"]) if (q) g.flag(q, 1); g.enter(p.room); const d = settled(g); if (d.length) off.push(`${p.room} with ${p.flag} ${d.length}: ${d.slice(0, 4)}`); }
    check(`all ${ROOMS.length} rooms are their mockups, cell for cell ${off.slice(0, 4).join("; ")}`, off.length === 0); check(`the slowest took ${slow} frames`, slow <= 24);
  },

  /** Every way out of every room, from many places along it, against the model the builder checked. */
  async exits() {
    const { problems } = checkWorld(); check(`the world joins up on paper ${problems.slice(0, 3)}`, problems.length === 0);
    const g = await start(); g.gate(1); g.set("lives", 3); for (const b of Object.values(BARRIERS)) g.flag(b.flag, 1);
    const groups = new Map(); for (const l of LINKS) { const k = `${l[0]}/${l[1]}`; groups.set(k, [...(groups.get(k) ?? []), l]); }
    let wrong = [], tried = 0;
    for (const ls of groups.values()) { const step = Math.max(1, Math.floor(ls.length / 10)); for (let i = 0; i < ls.length; i += step) { const [r, way, x, f, a] = ls[i]; g.set("hearts", 4); g.push(r, way, x, f); tried++; if (g.room() !== a.room || Math.abs(g.x() - a.x) + Math.abs(g.feet() - a.feet) > 2) wrong.push(`${r} ${way} ${x},${f}: ${g.room()} ${g.x()},${g.feet()} not ${a.room} ${a.x},${a.feet}`); } }
    check(`${tried} crossings by ${groups.size} exits land where they should ${wrong.slice(0, 3).join("; ")}`, wrong.length === 0 && groups.size === ROOMS.reduce((n, r) => n + WORLD[r].exits.filter(Boolean).length, 0));
  },

  async gate() {
    for (const [held, opens] of [[0, 0], [1, 0], [2, 0], [4, 0], [12, 0], [13, 0], [14, 0], [3, 1]]) {
      const g = await start(); g.pieces(held); g.enter("barbican"); g.set("hearts", 4); g.m.frames(200);
      check(`gate with pieces ${held.toString(2).padStart(4, "0")}: ${opens ? "opens" : "stays shut"}`, g.v("gate_open") === opens);
    }
    // stand in the way while it rises: no part of him may be left behind
    const g = await start(); g.pieces(3); g.enter("barbican"); g.set("hero_x", 120); g.set("hero_y", 56); g.set("foe_kind", 0); g.set("foe_x", 16); g.set("foe_y", 72);
    for (let i = 0; i < 200; i++) { g.set("foe_stun", 24); g.m.frames(1); } g.hold(["down"], 40); const bad = settled(g);
    check(`a man under the rising gate leaves no mark on it (${bad.length}) ${bad.slice(0, 6)}`, g.v("gate_open") === 1 && bad.length === 0);
  },

  /** A long seeded ramble in each room: feet, creatures, speed, and the picture healing. */
  ...Object.fromEntries(Array.from({ length: SOAKS }, (_, i) => [`soak-${i + 1}`, async () => { for (const r of ROOMS.filter((_, j) => j % SOAKS === i)) await soak(r); }])),

  async combat() {
    for (const [i, kind] of KINDS.entries()) {
      const g = await start();
      const low = kind.toLowerCase().padEnd(5); g.set("hero_x", 72); g.set("hero_y", 48); g.set("hero_left", 0); g.set("foe_kind", i); g.set("foe_x", 92); g.set("foe_y", 56); g.set("grace", 0); g.set("hurt", 0); g.set("foe_stun", 0); g.set("swing", 0); g.m.frames(2);
      const x0 = g.v("foe_x"), score = g.w("score"), hp = g.v("hearts"); if (kind === "BONES") continue; g.hold(["sword"], 6); g.shot(`swing-${kind.toLowerCase()}`); g.m.frames(20);
      check(`${low} is shoved (${x0} -> ${g.v("foe_x")}), scores 10, and does no harm`, g.v("foe_x") >= x0 + 20 && g.w("score") === score + 10 && g.v("hearts") === hp);
      g.m.frames(60); const p = `${g.v("foe_x")},${g.v("foe_y")}`; let moved = 0; for (let k = 0; k < 100; k++) { g.m.frames(1); if (`${g.v("foe_x")},${g.v("foe_y")}` !== p) moved = 1; } check(`${low} gets up and goes on`, moved === 1 && g.v("foe_stun") === 0);
    }
    const g = await start(), touch = () => { g.set("hurt", 0); g.set("grace", 0); g.set("foe_stun", 0); g.set("foe_x", g.x()); g.set("foe_y", g.feet()); g.m.frames(6); };
    g.set("hearts", 4); touch(); check(`a touch costs one heart (${g.v("hearts")})`, g.v("hearts") === 3); g.m.frames(40); check("and not another while he is reeling", g.v("hearts") === 3);
    g.enter("bailey"); g.m.frames(4); const ex = g.v("entry_x"), ey = g.v("entry_y"); g.hold([g.x() > 120 ? "left" : "right"], 24); g.set("hearts", 1); touch();
    check(`the last heart costs a life and puts him back where he came in, same room (${g.room()} ${g.x()},${g.v("hero_y")})`, g.v("lives") === 2 && g.v("hearts") === 4 && g.room() === "bailey" && g.x() === ex && g.v("hero_y") === ey);
    const bad = settled(g); check(`leaving no ghost (${bad.length}) ${bad.slice(0, 5)}`, bad.length === 0);
    // with the stalker on him as well, he still comes back to an empty doorway
    g.set("hearts", 1); g.set("stalk", HERE); g.set("stalk_rise", 0); g.setw("stalk_hunt", 300); g.set("stalk_x", g.x()); g.set("stalk_y", g.feet()); touch(); g.m.frames(120);
    check(`a death with the stalker near sends it away (${g.v("lives")} lives, ${g.v("hearts")} hearts)`, g.v("lives") === 1 && g.v("hearts") === 4 && g.v("stalk") === AWAY); g.calm();
    g.set("lives", 1); g.set("hearts", 1); touch(); g.m.frames(60); check("the last life returns to the title", g.v("on_title") === 1);
    // his ink never drops out of a finished frame
    const f = await start(); f.set("foe_kind", 0); f.set("hero_x", 100); f.set("hero_y", 48); f.set("foe_x", 210); f.set("foe_y", 56); f.set("hurt", 0); f.m.frames(6);
    const inkOf = (rows) => rows.reduce((a, l) => a + [...l].filter((c) => c === "#").length, 0), least = Math.min(...[K.HERO_STAND, K.HERO_WIDE, K.HERO_PASS, K.HERO_WIDE_2, K.HERO_PASS_2].map(inkOf));
    const now = () => { let n = 0; const base = f.m.core.FRAME_BUFFER.value + 24 * 160; for (let y = f.v("hero_y"); y < f.v("hero_y") + 24; y++) for (let c = 0; c < 32; c++) { const p = base + y * 96 + 16 + c * 2; if ([0x42, 0x45, 0x46, 0x47].includes(f.m.mem[p + 1])) for (let b = f.m.mem[p]; b; b >>= 1) n += b & 1; } return n; };
    let dips = 0; f.hold(["right"], 40, () => { f.set("foe_stun", 20); if (now() < least - 2) dips++; }); check(`no flicker in 40 finished frames (${dips} dips)`, dips === 0);
  },

  /** The same with a painted wall behind them, which must show right up to a figure's outline. A wrong turn in the drawing
   *  loop once wiped it, and nothing on bare floor could tell. */
  async against() {
    const g = await start(), { m } = g, back = (rows) => rows.map((l) => [...l].reverse().join("")), X = 88, Y = 24, W = 56, H = 24;          // as far as the foot of the wall: floor goes black underfoot
    const seen = () => Array.from({ length: H }, (_, j) => Array.from({ length: W }, (_, i) => { const px = X + i, py = Y + j; return m.peek(0x4000 + ((py & 0xc0) << 5) + ((py & 7) << 8) + ((py & 0x38) << 2) + (px >> 3)) & (0x80 >> (px & 7)) ? 1 : 0; }));
    const wrong = (wall, rows, x, y) => { const on = (i, j) => rows[j]?.[i] === "#", now = seen(); let n = 0; for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) { const u = X + i - x, v = Y + j - y, cut = on(u - 1, v) || on(u + 1, v) || on(u, v - 1) || on(u, v + 1), inside = u >= 0 && v >= 0 && v < rows.length && u < rows[0].length; if (now[j][i] !== (on(u, v) ? 1 : cut && inside ? 0 : wall[j][i])) n++; } return n; };
    const looks = { BOAR: A.BOAR, HOUND: A.HOUND, WOLF: A.WOLF, GUARD: T.GUARD, BONES: T.BONES, MAGE: T.MAGE, CROW: A.CROW, BAT: A.BAT }, bad = []; let n = 0;
    g.set("hero_x", 16); g.set("hero_y", 56); g.set("foe_kind", 0); g.set("foe_x", 220); g.set("foe_y", 144); g.set("foe_stun", 60); m.frames(8);
    const wall = seen(), painted = wall.flat().filter(Boolean).length;
    for (const [k, kind] of KINDS.entries()) for (const left of [1, 0]) for (const x of [96, 98, 100, 102]) {
      const [, top] = FOES[kind], y = 32; g.set("foe_kind", k); g.set("foe_x", x); g.set("foe_y", y - top); g.set("foe_left", left); g.set("foe_step", 0); g.set("foe_cast", 100); g.set("foe_stun", 30); g.set("foe_spell", 3); m.frames(8); n++;
      const off = wrong(wall, left ? looks[kind] : back(looks[kind]), x, y); if (off) bad.push(`${kind} ${left ? "left" : "right"} at ${x}: ${off}`);
    }
    g.set("foe_kind", 0); g.set("foe_x", 220); g.set("foe_y", 144); g.set("foe_stun", 200);
    // him standing, swinging and walking on the spot. The wall ends above his feet, so of the four steps only high and low can be told apart; cast() sees the rest
    const walk = [K.HERO_WIDE, K.HERO_PASS];
    for (const left of [0, 1]) for (const x of [96, 98, 100, 102]) {
      const flip = left ? back : (r) => r, put = () => { g.set("foe_stun", 60); g.set("hero_x", x); g.set("hero_y", 32); g.set("hero_left", left); }, seenAs = new Set(); let odd = 0;
      const at = (rows, name, dx = 0) => { n++; const off = wrong(wall, flip(rows), x + dx, 32); if (off) bad.push(`${name} ${left ? "left" : "right"} at ${x}: ${off}`); };
      g.set("swing", 0); for (let i = 0; i < 8; i++) { put(); m.frames(1); } at(K.HERO_STAND, "HERO");
      for (let i = 0; i < 6; i++) { put(); g.set("swing", 10); m.frames(1); } at(K.HERO_SWING, "HERO SWING", left ? -8 : 0); g.set("swing", 0); for (let i = 0; i < 6; i++) { put(); m.frames(1); }
      g.hold([left ? "left" : "right"], 44, (i) => { put(); if (i < 8) return; const p = walk.findIndex((r) => [0, STRIDE, -STRIDE].some((d) => !wrong(wall, flip(r), x + d, 32))); if (p < 0) odd++; else seenAs.add(p); });
      n += 2; if (odd || seenAs.size < 2) bad.push(`HERO walking ${left ? "left" : "right"} at ${x}: ${seenAs.size} poses, ${odd} unlike any`);
    }
    check(`${n} figures against a wall (${painted} dots of it), and the wall shows round every one ${bad.slice(0, 6).join("; ")}`, painted > 400 && bad.length === 0);
  },

  /** Everyone, facing both ways and in every pose, against the drawings: on bare floor, pixel for pixel. */
  async cast() {
    const g = await start(), { m } = g, back = (rows) => rows.map((l) => [...l].reverse().join(""));
    /** The colours a figure should have over bare floor: each cell that of the part over its middle. Spell is the hat of a sorcerer. */
    const tinted = (name, x, y, w, h, turned, spell = 0) => { const bad = [], t = F.TINTS[name]; for (let cy = y >> 3; cy <= (y + h - 1) >> 3; cy++) for (let cx = x >> 3; cx <= (x + w - 1) >> 3; cx++) {
      let at = cx * 8 + 4 - x; if (turned) at = w - 1 - at; const row = Math.max(0, (cy * 8 + 4 - y) >> 3), v = F.tintAt(t, row, at, w), got = m.peek(0x5800 + cy * 32 + cx);
      if (got !== (v === F.SPELL_TINT ? spell : attrOf(v))) bad.push(`${name}${turned ? " turned" : ""} ${cx},${cy} is ${got}`);
    } return bad; }, dull = [];
    const seen = (x, y, w, h) => Array.from({ length: h }, (_, j) => Array.from({ length: w }, (_, i) => { const px = x + i, py = y + j; return m.peek(0x4000 + ((py & 0xc0) << 5) + ((py & 7) << 8) + ((py & 0x38) << 2) + (px >> 3)) & (0x80 >> (px & 7)) ? "#" : "."; }).join(""));
    const same = (rows, x, y) => seen(x, y, rows[0].length, rows.length).join() === rows.join();
    const looks = { BOAR: [A.BOAR, A.BOAR_TROT], HOUND: [A.HOUND, A.HOUND_RUN], WOLF: [A.WOLF, A.WOLF_RUN], GUARD: [T.GUARD, T.GUARD_STEP], BONES: [T.BONES, T.BONES_STEP], MAGE: [T.MAGE, T.MAGE_CAST], CROW: [A.CROW, A.CROW_FLAP], BAT: [A.BAT, A.BAT_FLAP] }, bad = []; let n = 0;
    g.set("hero_x", 16); g.set("hero_y", 56);
    for (const [k, kind] of KINDS.entries()) for (const left of [1, 0]) for (const pose of [0, 1]) for (const x of [96, 98, 100, 102]) {
      g.set("foe_kind", k); g.set("foe_x", x); g.set("foe_y", 64); g.set("foe_left", left); g.set("foe_step", pose * (k < 6 ? 8 : 4)); g.set("foe_cast", pose ? 5 : 100); g.set("foe_stun", 20); g.set("foe_spell", 3); m.frames(6); n++; const [high, top] = FOES[kind]; dull.push(...tinted(kind, x, 64 + top, 16, high, !left, 0x44));
      const rows = left ? looks[kind][pose] : back(looks[kind][pose]); if (!same(rows, x, 64 + top)) bad.push(`${kind} ${left ? "left" : "right"} ${pose} at ${x}`);
    }
    check(`${n} creatures, both ways and at every offset, are as drawn ${bad.slice(0, 4).join("; ")}`, bad.length === 0); check(`and each in its own colours ${dull.slice(0, 4).join("; ")}`, dull.length === 0);
    const poses = [K.HERO_STAND, K.HERO_WIDE, K.HERO_PASS, K.HERO_WIDE_2, K.HERO_PASS_2], up = () => g.v("hero_y"); g.set("foe_x", 240); g.set("foe_y", 144);
    for (const [key, flip] of [["right", (r) => r], ["left", back]]) {
      g.set("hero_y", 56); g.set("hero_x", key === "right" ? 40 : 200); g.set("hurt", 0); m.frames(4); const found = new Set(); let odd = 0; const step = key === "left" ? STRIDE : -STRIDE;
      g.hold([key], 80, (i) => { g.set("foe_stun", 20); if (i < 6) return; const p = poses.findIndex((r) => same(flip(r), g.x(), up()) || same(flip(r), g.x() + step, up())); if (p < 0) odd++; else found.add(p); });
      m.frames(4); g.hold(["sword"], 6); const x = g.x() - (key === "left" ? 8 : 0); check(`he walks ${key} in ${found.size} poses (${odd} frames unlike any), and swings`, found.size === 4 && odd === 0 && same(flip(K.HERO_SWING), x, up())); const worn = tinted("HERO_SWING", x, up(), 24, 24, key === "left"); check(`in red, white and cyan, sword and all ${worn.slice(0, 4)}`, worn.length === 0); m.frames(40);
    }
    const hood = []; g.set("hero_x", 16); for (const left of [1, 0]) for (const pose of [0, 1]) { g.set("foe_stun", 30); g.set("stalk_x", 100); g.set("stalk_y", 64); g.set("stalk_left", left); g.set("stalk_rise", 0); g.setw("stalk_hunt", 300); g.set("boon", BLIND); g.set("boon_left", 100); g.set("stalk_step", pose * 8 + 1); g.set("stalk", HERE); m.frames(6); const rows = [T.STALKER, T.STALKER_STEP][pose]; hood.push(same(left ? rows : back(rows), 100, 56)); }
    check(`and so is the stalker (${hood})`, hood.every(Boolean));
    // the Barrow King, twice as wide, and a bolt
    const big = []; g.set("stalk", AWAY); g.setw("stalk_wait", 60000); g.set("boon", 0); g.set("told_king", 1); for (const left of [1, 0]) for (const pose of [0, 1]) for (const x of [96, 98, 100, 102]) { g.set("hero_x", 16); g.set("hero_y", 48); g.set("foe_gone", 0); g.set("foe_kind", 8); g.set("foe_x", x); g.set("foe_y", 64); g.set("foe_left", left); g.set("king_does", 3); g.set("king_left", 200); g.set("king_safe", 0); g.set("foe_step", pose * 8); m.frames(1); for (let i = 0; i < 6; i++) { g.set("foe_step", pose * 8); m.frames(1); } const rows = [F.KING, F.KING_STEP][pose]; if (!same(left ? rows : back(rows), x, 48)) big.push(`${left}${pose} at ${x}`); }
    const crown = []; for (const left of [1, 0]) for (const x of [96, 98, 102]) { for (let i = 0; i < 6; i++) { g.set("foe_x", x); g.set("foe_y", 64); g.set("foe_left", left); g.set("king_does", 1); g.set("king_left", 61); g.set("king_safe", 0); g.set("foe_stun", 20); m.frames(1); } crown.push(...tinted("KING", g.v("foe_x"), g.v("foe_y") - 16, 32, 32, !left)); } check(`in a gold crown ${crown.slice(0, 4)}`, crown.length === 0);
    // against painted stone a figure keeps its colours, the stone keeps its own, and nobody is ever the colour of the wall behind him
    g.set("foe_kind", KINDS.indexOf("MAGE")); const lost = []; let onStone = 0; for (let spell = 0; spell < 5; spell++) for (const y of [46, 48, 50]) { for (let i = 0; i < 6; i++) { g.set("foe_gone", 0); g.set("foe_x", 160); g.set("foe_y", y); g.set("foe_spell", spell); g.set("foe_stun", 20); g.set("bolt", 0); m.frames(1); } for (let cy = (y - 8) >> 3; cy < 6; cy++) for (const cx of [20, 21]) { const a = m.peek(0x5800 + cy * 32 + cx); if (a & 0x38) { onStone++; if (((a >> 3) & 7) === (a & 7)) lost.push(`${cx},${cy} is ${a}`); } } } check(`nobody is lost against a wall (${onStone} cells of stone behind the sorcerer) ${lost.slice(0, 4)}`, onStone > 0 && lost.length === 0);
    g.set("foe_gone", 0);
    check(`the King too, both ways and at every offset ${big.slice(0, 4)}`, big.length === 0); g.set("foe_kind", 0); g.set("foe_x", 240); g.set("foe_y", 144); const shots_ = []; for (const dir of [1, 2]) { g.set("foe_stun", 30); g.set("bolt_spell", 0); g.set("bolt_x", 100); g.set("bolt_y", 58); g.set("bolt_dir", dir); g.set("bolt", 1); let ok = false; for (let i = 0; i < 8; i++) { m.frames(1); const rows = dir === 1 ? F.BOLT : back(F.BOLT); ok ||= [-4, 0, 4].some((d) => same(rows, g.v("bolt_x") + d, g.v("bolt_y"))); } shots_.push(ok); g.set("bolt", 0); m.frames(6); } check(`and a bolt, both ways (${shots_})`, shots_.every(Boolean));
    // wings go on the slant, and use the whole room
    const f = await start(); f.enter("orchard"); f.set("foe_kind", KINDS.indexOf("BAT")); f.set("foe_x", 100); f.set("foe_y", 100); f.set("foe_dir", 5); const ys = new Set(); for (let i = 0; i < 300; i++) { f.m.frames(2); f.set("hearts", 4); ys.add(f.v("foe_y")); } check(`a bat crosses on the slant (${ys.size} heights)`, ys.size > 40);
    const born = []; for (let i = 0; i < 24; i++) { f.m.poke(sym.get("seed"), i * 9 + 1); f.enter(i & 1 ? "curtain" : "bailey"); if (["CROW", "BAT"].includes(f.foe())) born.push(f.v("foe_dir")); } check(`and is born to it (${born})`, born.length > 0 && born.every((d) => d & 12));
  },

  /** Space is the sword, 0 is for everything said and done, P stops the world; and what is explained once. */
  async keys() {
    const g = await start(), { m } = g, free = () => { g.set("swing", 0); g.set("foe_stun", 200); m.frames(12); };
    free(); g.hold(["sword"], 6); check("space swings", g.v("swing") > 0); free(); g.hold(["fire"], 6); check("0 does not", g.v("swing") === 0);
    free(); g.hold(["sword"], 60); check("holding space is one swing", g.v("swing") === 0); free();
    const s = SPOTS.find((x) => x.how === "TALK"), by = (o) => { g.enter(o.room); g.calm(); m.frames(30); free(); const [bx, bw, y] = [boxOf(o)[0], boxOf(o)[2], boxOf(o)[1]]; g.set("hero_x", bx + bw / 2 - 8); g.set("hero_y", y + boxOf(o)[3] / 2 - 16); m.frames(8); };
    const waits = () => { const l = g.w("loops"); m.frames(16); return g.w("loops") === l; };
    by(s); g.hold(["sword"], 6); m.frames(20); check(`${s.room}: space swings beside someone, and does not start him talking`, !waits()); free(); g.hold(["fire"], 6); m.frames(20); check("0 does", waits()); g.hold(["sword"], 6); m.frames(20); check("and space will do to send him on", !waits() && g.v("swing") === 0);
    // P
    g.enter("curtain"); g.calm(); m.frames(60); const row = () => { let o = ""; for (let y = 0; y < 8; y++) for (let x = 6; x < 26; x++) o += m.peek(0x4000 | 0x1000 | (y << 8) | (7 << 5) | x).toString(16).padStart(2, "0"); return o; }, before = row();
    g.hold(["pause"], 8); m.frames(6); let loud = 0; const l0 = g.w("loops"), x0 = g.x(), f0 = g.v("foe_x"); g.hold(["right"], 60, () => { loud = Math.max(loud, m.audioRms()); }); g.hold(["sword"], 10); g.shot("paused");
    check(`P stops everything (${g.w("loops") - l0} steps, he moved ${g.x() - x0}, loudness ${loud.toFixed(4)}), and says so`, g.w("loops") === l0 && g.x() === x0 && g.v("foe_x") === f0 && loud < 0.001 && row() !== before);
    const late = g.w("late"); g.hold(["pause"], 8); m.frames(30); let back = 0; for (let i = 0; i < 100; i++) { m.frames(1); back = Math.max(back, m.audioRms()); } g.hold(["right"], 20); check(`P again and it all goes on, music too (${back.toFixed(3)}), with nothing swung and nothing late`, g.w("loops") > l0 + 10 && g.x() > x0 && back > 0.005 && g.v("swing") === 0 && g.w("late") === late); check("and the line says what it did", row() === before);
    // once each
    const said = (n, w) => { let up = false; for (let i = 0; i < 60 && !up; i++) { m.frames(2); up = waits(); } if (up) g.shot(`tell-${w}`); const t = up && reading(g, LINES[w]); if (up) { g.hold(["fire"], 6); m.frames(30); } return n ? t : up; };
    const [cx, cy] = WORLD.wtower.flame; g.enter("wtower"); m.frames(20); const kinds = ["SWIFT", "WARD", "BLIND", "TURNED", "ROOTED"], done = {}; let again = 0, tries = 0; g.set("told_flame", 0);
    while (Object.keys(done).length < 5 && tries++ < 90) { g.set("boon", 0); g.light(1); g.set("foe_x", 240); g.set("foe_y", 48); g.set("foe_stun", 200); g.set("hero_x", cx * 8 + 18); g.set("hero_y", cy * 8); for (let i = 0; i < 20 && !g.v("boon"); i++) m.frames(1); const b = kinds[g.v("boon") - 1]; m.frames(24); if (waits()) { if (b in done) again++; done[b] = reading(g, LINES[b]); g.shot(`flame-${b}`); g.hold(["fire"], 6); m.frames(30); } else if (!(b in done)) done[b] = "silent"; }
    check(`each flame explains itself the first time only: ${JSON.stringify(done)}, ${again} said twice`, Object.values(done).every((x) => x === true) && Object.keys(done).length === 5 && again === 0);
    const lair = Object.entries(LAIRS).find(([, l]) => l[0] === "MAGE")[0]; g.set("boon", 0); g.set("told_mage", 0); g.enter(lair); check(`${lair}: the first sorcerer comes with how to beat him`, said(1, "MAGE")); g.enter("hall"); m.frames(40); g.calm(); g.enter(lair); m.frames(40); check("but not the next", !waits());
  },

  /** Each thing a flame can do, and that it is chance which. */
  async flames() {
    const g = await start(), { m } = g, [cx, cy] = WORLD.wtower.flame; g.enter("wtower"); const by = () => { g.set("hero_x", cx * 8 + 18); g.set("hero_y", cy * 8); g.set("foe_x", 240); g.set("foe_y", 48); g.set("foe_stun", 30); };
    const seen = {}; for (let i = 0; i < 80; i++) { g.set("boon", 0); g.light(1); by(); m.frames(8); const b = g.v("boon"); seen[b] = (seen[b] ?? 0) + 1; if (g.lit()) seen.stillLit = 1; }
    check(`80 touches gave ${JSON.stringify(seen)}: all five, more good than ill, and each fire went out`, !seen[0] && !seen.stillLit && [1, 2, 3, 4, 5].every((b) => seen[b] > 2) && seen[1] + seen[2] + seen[3] > seen[4] + seen[5]);
    g.set("boon", SWIFT); g.set("boon_left", 1); g.light(0); by(); m.frames(8); check("a cold one does nothing", g.v("boon") === 0); check(`and is drawn cold (${settled(g).slice(0, 4)})`, settled(g).length === 0);
    const under = (b, keys, n = 30) => { g.set("hero_x", 100); g.set("hero_y", 48); g.set("foe_stun", 30); g.set("boon", b); g.set("boon_left", 200); m.frames(2); const x = g.x(), y = g.feet(); g.hold(keys, n); m.frames(2); return [g.x() - x, g.feet() - y]; };
    const plain = under(0, ["right"]), swift = under(SWIFT, ["right"]), back = under(TURNED, ["right"]), up = under(TURNED, ["up", "left"], 20), root = under(ROOTED, ["right"]);
    check(`plain ${plain}, swift ${swift}, turned about ${back} and ${up}, rooted ${root}`, plain[0] > 40 && Math.abs(swift[0] - (plain[0] * (PACES + 1)) / PACES) <= 6 && back[0] === -plain[0] && up[0] > 10 && up[1] > 4 && root.join() === "0,0");
    g.set("boon", ROOTED); g.set("boon_left", 100); g.hold(["sword"], 6); check("rooted, he can still swing", g.v("swing") > 0); m.frames(30);
    const touch = (b) => { g.set("boon", b); g.set("boon_left", 100); g.set("hearts", 4); g.set("hurt", 0); g.set("grace", 0); g.set("foe_stun", 0); g.set("foe_kind", 0); g.set("foe_x", g.x()); g.set("foe_y", g.feet()); m.frames(10); return g.v("hearts"); };
    check(`touched: ${touch(0)} hearts plain, ${touch(WARD)} warded, ${touch(BLIND)} when all else is blind`, touch(0) === 3 && touch(WARD) === 4 && touch(BLIND) === 4);
    g.set("boon", BLIND); g.set("boon_left", 100); g.set("foe_stun", 0); m.frames(4); const f0 = `${g.v("foe_x")},${g.v("foe_y")}`; m.frames(60); check("a blind creature stands still", `${g.v("foe_x")},${g.v("foe_y")}` === f0);
    g.set("boon", SWIFT); g.set("boon_left", 5); m.frames(20); const bad = settled(g); check(`it wears off, and the room has its name back (${bad.slice(0, 4)})`, g.v("boon") === 0 && bad.length === 0);
    const maps = new Set(), lit = []; for (let w = 0; w < 12; w++) { const n = await start({ wait: w * 7, calm: false }); const l = ROOMS.map((r) => n.lit(r)); maps.add(l.join("")); lit.push(...l); }
    check(`which are lit differs from game to game (${maps.size} ways in 12), ${(lit.reduce((a, b) => a + b, 0) / lit.length * 100).toFixed(0)}% burning`, maps.size > 5);
  },

  async stalker() {
    const g = await start(), { m } = g, near = () => Math.max(Math.abs(g.v("stalk_x") - g.x()), Math.abs(g.v("stalk_y") - g.feet())), tick = (n, f) => { for (let i = 0; i < n; i++) { m.frames(2); g.set("foe_stun", 30); f?.(i); } };
    g.setw("stalk_wait", 1); m.frames(4); g.set("hearts", 4); const far = near(); check(`it comes in from the far side (${far} away)`, g.v("stalk") === HERE && far > 100);
    g.set("stalk_x", g.x()); g.set("stalk_y", g.feet()); m.frames(30); check("and cannot hurt while it is still rising", g.v("hearts") === 4 && g.v("stalk") === HERE);
    g.set("stalk_rise", 0); g.set("stalk_x", 230); g.set("hero_x", 60); g.set("hero_y", 48); g.set("stalk_y", 56); g.set("grace", 0); g.set("hurt", 0);
    g.set("hero_left", 0); const d0 = near(); tick(30); check(`left alone it closes in (${d0} to ${near()})`, near() < d0 - 30);
    g.set("stalk_x", g.x() + 20); const sx = g.v("stalk_x"); g.hold(["sword"], 6); tick(3); check(`the sword does not move it (${sx} to ${g.v("stalk_x")})`, g.v("stalk_x") <= sx); g.shot("stalker");
    tick(40); check(`caught, he loses one heart and it goes (${g.v("hearts")})`, g.v("hearts") === 3 && g.v("stalk") === AWAY); check(`for a while: ${g.w("stalk_wait") / 25}s`, g.w("stalk_wait") > 300);
    // a man who keeps walking is not caught: it has two thirds of his pace
    g.set("hurt", 0); g.set("hearts", 4); g.set("hero_x", 60); g.set("hero_y", 48); g.set("stalk", HERE); g.set("stalk_rise", 0); g.setw("stalk_hunt", 250); g.set("stalk_x", 30); g.set("stalk_y", 56);
    const gap = near(); m.core.keyDown(...KEY.right); tick(40); m.core.keyUp(...KEY.right); check(`he outruns it (${gap} apart, then ${near()})`, near() > gap + 30 && g.v("hearts") === 4);
    // through a door, and after him
    g.set("hero_x", 236); m.core.keyDown(...KEY.right); let i = 0; const r0 = g.room(); while (g.room() === r0 && i++ < 40) m.frames(1); m.frames(80); m.core.keyUp(...KEY.right);
    check("he leaves by a door and it follows", g.room() !== r0 && g.v("stalk") === FOLLOWS); i = 0; while (g.v("stalk") !== HERE && i++ < 300) { m.frames(1); g.set("hearts", 4); } check(`coming in where he did, ${(i / 50).toFixed(1)}s behind (${g.v("stalk_x")},${g.v("stalk_y")})`, i < 260 && g.v("stalk_x") === g.v("entry_x") && g.v("stalk_y") === g.v("entry_y") + 8);
    g.setw("stalk_hunt", 40); g.set("boon", BLIND); g.set("boon_left", 200); const at = `${g.v("stalk_x")},${g.v("stalk_y")}`; m.frames(60); check("blind, it stands", g.v("stalk") === HERE && `${g.v("stalk_x")},${g.v("stalk_y")}` === at); m.frames(60); check("and in the end loses interest", g.v("stalk") === AWAY);
    g.set("boon", 0); g.setw("stalk_wait", 1); i = 0; while (g.v("stalk") !== HERE && i++ < 20) m.frames(1); i = 0; while (g.v("stalk") === HERE && i++ < 1200) { m.frames(1); g.set("boon", BLIND); g.set("boon_left", 50); } g.set("boon", 0); m.frames(8); check(`a chase is ten seconds (${(i / 50).toFixed(1)})`, Math.abs(i - 500) < 12);
    const bad = settled(g); check(`leaving the room as it was (${bad.length}) ${bad.slice(0, 5)}`, bad.length === 0);
  },

  /** Which creature, and where: chance, but never in stone or on top of him. */
  async creatures() {
    const g = await start(), met = {}, home = {}; let stone = 0, close = 0, tries = 0; g.gate(1);
    for (const r of ROOMS.filter((x) => !GUARDS[x])) for (let i = 0; i < 12; i++) {
      g.set("hearts", 4); g.m.poke(sym.get("seed"), 1 + ((i * 37 + tries * 11) & 255)); g.enter(r); tries++; const k = g.foe(), x = g.v("foe_x"), y = g.v("foe_y"), region = WORLD[r].region;
      (met[region] ??= {})[k] = (met[region][k] ?? 0) + 1; (home[r] ??= new Set()).add(`${x >> 3},${y >> 3}`);
      if (!["CROW", "BAT"].includes(k) && blocked(states(r, true), x, y)) stone++; if (Math.abs(x - g.x()) + Math.abs(y - g.feet()) < 70) close++;
    }
    for (const { name } of REGIONS) check(`${name.padEnd(8)} ${JSON.stringify(met[name])}`, Object.keys(met[name]).length >= 2);
    check(`${tries} arrivals: ${stone} creatures in stone, ${close} too close, at least ${Math.min(...Object.values(home).map((s) => s.size))} places in each room`, stone === 0 && close === 0 && Object.values(home).every((s) => s.size > 3));
  },

/** Every rule of everything that answers: what must be true first, what it does, says and sounds like. */
  async spots() {
    const g = await start(), { m } = g, wrong = []; let rules = 0, said = 0; g.set("lives", 2);
    const reads = (say) => reading(g, say);
    for (const s of SPOTS) for (const [i, q] of s.rules.entries()) {
      const up = new Set(["ALWAYS", ...(s.room === "kings" ? ["QUARTER4"] : [])]); for (const f of [q.need, q.also]) if (f) up.add(f); if (q.act === "HIRE" || q.act === "MEAL") up.add("GOLD"); if (BARRIERS[s.room] && !["BURN", "USE"].includes(s.how) && s.room !== "thorngate") up.add(BARRIERS[s.room].flag);
      if (q.lack === "GAVE_CANDLE" || q.need === "MANTLE") up.add("MANTLE"); if (q.lack && q.need === "CANDLE") up.delete("MANTLE"); for (const f of s.rules.slice(0, i)) if (f.lack && f.lack !== q.need && ruleOf(s, up) !== q) up.add(f.lack);
      const name = `${s.how} ${s.room} ${i}`; if (ruleOf(s, up) !== q) { wrong.push(`${name}: cannot be set up (${[...up]})`); continue; }
      for (const f of FLAGS) g.flag(f, up.has(f) ? 1 : 0); if (up.has("FAVOUR")) g.flag("FAVOUR", 2); if (up.has("RICH")) g.flag("GOLD", 25); g.set("boon", 0); g.set("gate_open", 1); for (let k = 0; k < 9; k++) { g.light(0, s.room); g.enter(s.room); if (!g.lit()) break; } g.calm(); g.light(0);
      const st = states(s.room, up), at = []; for (let f = 52; f <= 144; f += 2) for (let x = 0; x <= 240; x += 2) if (near(s, x, f) && !blocked(st, x, f) && !exitsAt(s.room, x, f).length && !SPOTS.some((o) => o !== s && o.room === s.room && near(o, x, f))) at.push([x, f]);
      if (!at.length) { wrong.push(`${name}: nowhere to stand`); continue; } const [x, f] = at[at.length >> 1];
      g.set("hearts", 2); g.set("most", 4); g.set("lives", 2); g.set("foe_gone", 255); g.set("grace", 0); g.set("hurt", 0); const quiet = () => g.set("sfx_kind", 0); if (s.how === "BURN") quiet(); g.set("hero_x", x); g.set("hero_y", f - 8); m.frames(6);
      const fav = g.flag("FAVOUR"), sounds = new Set(), life = g.v("lives"); if (s.how !== "BURN") quiet(); rules++;
      if (["TALK", "READ", "PRAY", "USE"].includes(s.how)) { const line = compare(g, false).filter((c) => +c.split(",")[1] === 23); if (line.length) wrong.push(`${name}: no hint to press 0`); }
      if (s.how === "BURN") m.frames(6); else g.hold([s.how === "HIT" ? "sword" : "fire"], 8, () => sounds.add(g.v("sfx_kind"))); if (q.act === "WORK") { let k = 0; while (g.v("job") && k++ < 400) { m.frames(1); sounds.add(g.v("sfx_kind")); } for (let i = 0; i < 6; i++) { m.frames(1); sounds.add(g.v("sfx_kind")); } } m.frames(6); sounds.add(g.v("sfx_kind")); const shut = q.act === "UNSET";
      if (q.say) { m.frames(8); said++; const n = g.w("loops"); if (!reads(q.say)) wrong.push(`${name}: the words are not on the screen`); g.shot(`say-${s.room}-${i}`); m.frames(20); if (g.w("loops") !== n) wrong.push(`${name}: the world did not wait`); g.tap(); m.frames(q.set?.some((f) => f === BARRIERS[s.room]?.flag) ? 30 : 8); if (g.w("loops") === n) wrong.push(`${name}: it did not go on`); }
      if (!shut) { for (const n of q.set ?? []) if (!g.flag(n)) wrong.push(`${name}: ${n} not set`); } else if (g.flag(q.set[0]) || g.flag(FLAGS[FLAGS.indexOf(q.set[0]) + 1])) wrong.push(`${name}: not reset`);
      if (q.sound && ![...sounds].some((k) => SOUNDS[k]?.replace(/\d$/, "") === q.sound.replace(/\d$/, ""))) wrong.push(`${name}: sounded like ${[...sounds].map((k) => SOUNDS[k])}, not ${q.sound}`);
      if (g.flag("FAVOUR") - fav !== (q.favour ?? 0)) wrong.push(`${name}: favour went by ${g.flag("FAVOUR") - fav}`);
      if (["HIRE", "MEAL"].includes(q.act) && g.flag("GOLD") !== 25 - PRICE) wrong.push(`${name}: it cost ${25 - g.flag("GOLD")}`);
      const h = g.v("hearts"), did = { MEAL: h === 4, HIRE: g.v("pal") === 1, FRIEND: g.v("pal") > 0, WORK: h === 2, HEAL: h === 4, HEART: h === 5 && g.v("most") === 5, LIFE: g.v("lives") === life + 1, CROWS: g.w("stalk_wait") > 4000, SHIELD: g.v("boon") === WARD, DRUNK: g.v("boon") === TURNED, UNSET: true }[q.act] ?? (s.how === "BURN" && !q.need ? h === 1 : h === 2); if (!did) wrong.push(`${name}: ${q.act ?? "nothing asked"}, yet ${h} hearts, ${g.v("lives")} lives, boon ${g.v("boon")}`);
      g.set("boon", 0); g.set("hurt", 0); m.frames(4); g.set("spot", 254); const bad = settled(g); if (bad.length) wrong.push(`${name}: ${bad.length} cells left wrong ${bad.slice(0, 4)}`);
    }
    check(`${SPOTS.length} things to talk to, read, pray at, strike or be burnt by: all ${rules} rules do as written, ${said} speeches read back off the screen`, wrong.length === 0); for (const w of wrong.slice(0, 40)) console.log(`      ${w}`); stackCheck(g, "after every speech");
  },

  /** Sorcerers: what each spell does, what a ward does to it, and that batting it back is the end of them. */
  async magic() {
    const g = await start(), { m } = g, MAGE = KINDS.indexOf("MAGE"); g.gate(1); g.set("lives", 3);
    const face = (spell, { boon = 0, dx = 60 } = {}) => { g.set("boon", 0); g.set("hurt", 0); g.set("grace", 0); g.set("hearts", 4); g.set("swing", 0); g.set("hero_x", 60); g.set("hero_y", 48); g.set("hero_left", 0); g.set("foe_kind", MAGE); g.set("foe_spell", spell); g.set("foe_gone", 0); g.set("foe_stun", 0); g.set("foe_x", 60 + dx); g.set("foe_y", 56); g.set("bolt", 0); g.set("boon", boon); g.set("boon_left", 200); g.set("foe_cast", 2); };
    const out = []; for (const s of [0, 1, 2, 3]) { face(s); const x0 = g.v("entry_x"); g.set("hero_x", 60); let k = 0; while (!g.v("bolt") && k++ < 20) m.frames(1); g.shot(`bolt-${s}`); k = 0; while (g.v("bolt") && k++ < 120) m.frames(1); m.frames(3); out.push([g.v("hearts"), g.v("boon"), g.x() === x0 ? "sent back" : "stands"]); }
    check(`struck by fire, frost, mirror and hollow: ${JSON.stringify(out)}`, JSON.stringify(out) === JSON.stringify([[3, 0, "stands"], [4, ROOTED, "stands"], [4, TURNED, "stands"], [4, 0, "sent back"]]));
    face(0, { boon: WARD }); m.frames(80); check("a ward turns it", g.v("hearts") === 4);
    for (const [s, room] of Object.entries(LAIRS).filter(([, l]) => l[0] === "MAGE").map(([r, l]) => [l[1], r])) {
      g.set("boon", 0); g.enter(room); const home = g.foe() === "MAGE" && g.v("foe_spell") === s; g.calm(); g.light(0); const prize = PRIZE_IN[room], cell = () => prize && g.cell(...prize.at).some(Boolean), had = cell();
      const st = states(room), clear = []; for (let y = 56; y < 140; y += 4) for (let x = 0; x < 170; x += 4) if ([...Array(17)].every((_, i) => !blocked(st, x + i * 4, y)) && (!prize || Math.abs(y - prize.at[1] * 8) > 30) && !SPOTS.some((o) => o.room === room && near(o, x, y))) clear.push([x, y]);
      const [x, y] = clear[clear.length >> 1]; g.set("hero_x", x); g.set("hero_y", y - 8); g.set("hero_left", 0); g.set("foe_x", x + 60); g.set("foe_y", y); g.set("foe_stun", 0); g.set("grace", 0); g.set("hearts", 4); g.set("swing", 0); const fav = g.flag("FAVOUR"); g.set("foe_cast", 2);
      let k = 0; while (!g.v("bolt") && k++ < 20) m.frames(1); while (g.v("bolt") && g.v("bolt_x") - g.x() > 36) m.frames(1); g.hold(["sword"], 6); k = 0; while (!g.v("foe_gone") && k++ < 100) m.frames(1); m.frames(6);
      check(`${room}: he is at home (${home}); his own spell, batted back, is the end of him, and the gods notice`, home && g.v("foe_gone") === 255 && g.flag(SPELLS[s]) === 1 && g.flag("FAVOUR") === Math.min(5, fav + 1) && g.v("hearts") === 4 && (!prize || (!had && cell())));
      const bad = settled(g); g.enter("hall"); g.enter(room); check(`${room}: he leaves no mark (${bad.length}) ${bad.slice(0, 4)}, and does not come back`, bad.length === 0 && !(g.foe() === "MAGE" && g.v("foe_spell") === s && !g.v("foe_gone") && LAIRS[room] && !g.flag(SPELLS[s])));
    }
    // one who is only passing through another's lair is not that lair's, nor any other's
    const p = await start(); p.gate(1); p.flag("EMBER", 0); p.enter("solar"); p.flag("MIRROR", 1); p.set("foe_kind", MAGE); p.set("foe_spell", 1); p.set("foe_gone", 0); p.set("foe_stun", 0); p.set("hero_x", 60); p.set("hero_y", 48); p.set("foe_x", 120); p.set("foe_y", 56); p.set("bolt_spell", 4); p.set("bolt_x", 80); p.set("bolt_y", 58); p.set("bolt_dir", 2); p.set("bolt", 2); for (let i = 0; i < 40 && !p.v("foe_gone"); i++) p.m.frames(1); check("a stray sorcerer beaten in another's lair frees nobody's prize", p.v("foe_gone") === 255 && !p.flag("RIME") && !p.flag("EMBER") && !p.flag("HOLLOW"));
    // the wise man's gift: a swing throws light
    const l = await start(); l.flag("LIGHT", 1); l.set("hero_x", 60); l.set("hero_y", 48); l.set("hero_left", 0); l.set("foe_kind", 0); l.set("foe_gone", 0); l.set("foe_x", 160); l.set("foe_y", 56); l.set("foe_stun", 0); l.set("grace", 60); let hit = 0; l.hold(["sword"], 6); l.shot("light"); for (let i = 0; i < 60; i++) { l.m.frames(1); if (l.v("foe_stun")) hit = 1; } check("light from the blade shoves what the blade cannot reach", hit === 1);
  },

  /** The dead: iron goes through them, silver lays them down, and five make an end of it. */
  async undead() {
    const g = await start(), { m } = g; g.enter("darkhollow"); check(`the graveyard is theirs (${g.foe()})`, g.foe() === "BONES");
    const strike = () => { g.calm(); g.set("boon", 0); g.set("hearts", 4); g.set("hurt", 0); g.set("grace", 0); g.set("swing", 0); g.set("hero_x", 60); g.set("hero_y", 48); g.set("hero_left", 0); g.set("foe_x", 82); g.set("foe_y", 56); g.set("foe_stun", 0); m.frames(3); g.tap("sword"); };
    strike(); check("iron does nothing", !g.v("foe_gone") && g.v("foe_stun") === 0); m.frames(12); g.shot("iron"); let n = g.w("loops"); m.frames(10); check("and he is told so, once", g.w("loops") === n); g.tap(); m.frames(10);
    strike(); n = g.w("loops"); m.frames(10); check("only once", g.w("loops") > n);
    g.flag("BLADE", 1); const fell = []; for (let i = 1; i <= 5; i++) { let k = 0; while (g.v("foe_gone") && k++ < 300) { m.frames(1); g.set("hearts", 4); } if (g.foe() !== "BONES") { fell.push(`${g.foe()}!`); break; } strike(); fell.push(g.flag("DEAD")); m.frames(4); }
    check(`silver lays them down, one after another (${fell}), and then no more come`, fell.join() === "1,2,3,4,5" && g.flag("REST") === 1 && g.v("foe_gone") === 255); m.frames(12); g.shot("rest"); g.tap(); m.frames(10); const bad = settled(g); check(`leaving the graveyard as it was (${bad.length}) ${bad.slice(0, 5)}`, bad.length === 0);
    g.enter("felled"); g.calm(); const b2 = settled(g); check(`and the crown's second quarter lies in the Open Graves (${b2.length} differ)`, b2.length === 0);
  },

  /** The Barrow King, by keyboard: the only pokes are to begin the fight and, for speed, to keep him alive. */
  async king() {
    const g = await start(), { m } = g; g.gate(1); g.pieces(7); g.enter("highseat"); check("with three quarters, nobody is waiting", g.foe() !== undefined); g.enter("hall"); g.pieces(15); g.calm(); g.set("hearts", 4); g.enter("highseat"); m.frames(16); g.shot("king"); let w = g.w("loops"); m.frames(10); check("he speaks first, and the world waits", g.w("loops") === w); g.tap(); m.frames(6);
    const does = () => ["paces", "gathers", "charges", "reels"][g.v("king_does")], song = songs("SONG_KING"); check(`with four, he is, to his own tune (${g.v("phrase")})`, g.foe() === undefined && g.v("foe_gone") === 0 && g.v("phrase") === song[0]);
    const seen = {}, late0 = g.w("late"), loops0 = g.w("loops"); let out = 0, hurts = 0, early = 0, frames = 0, hits = 0, hp = g.v("king_hp"), bolts = 0; const me = {}, held = new Set(), press = (ks) => { for (const k of [...held]) if (!ks.includes(k)) { m.core.keyUp(...KEY[k]); held.delete(k); } for (const k of ks) if (!held.has(k)) { m.core.keyDown(...KEY[k]); held.add(k); } };
    while (g.v("king_hp") && frames < 12000) {
      const kx = g.v("foe_x"), ky = g.v("foe_y"), d = does(), ks = fighter(g, frames, me); seen[d] = (seen[d] ?? 0) + 1; if (kx < 16 || kx > 208 || ky < 48 || ky > 130) out++; if (g.v("bolt")) bolts++;
      press(ks); m.frames(1); frames++; if (g.v("king_hp") < hp) { hits++; if (does() !== "reels") early++; hp = g.v("king_hp"); if (hp === 4) g.shot("king-half"); } if (process.env.KDBG && g.v("hearts") !== (me.h ?? 4)) { if (g.v("hearts") < (me.h ?? 4)) console.log(`      hurt: he ${does()}, king ${g.v("foe_x") + 8},${g.v("foe_y")} dir ${g.v("foe_dir")}, man ${g.x()},${g.feet()}, bolt was ${me.b}, keys ${ks}, boon ${g.v("boon")}`); me.h = g.v("hearts"); } me.b = `${g.v("bolt")} ${g.v("bolt_x")},${g.v("bolt_y")}`; if (g.v("hearts") < 2) { hurts += 3; g.set("hearts", 4); }
    }
    press([]); check(`he falls to ${hits} blows in ${(frames / 50).toFixed(0)}s, only ever while reeling (${early}), never out of the room (${out}); it cost ${hurts + 4 - g.v("hearts")} hearts; ${JSON.stringify(seen)}`, g.v("king_hp") === 0 && hits === 8 && early === 0 && out === 0 && ["paces", "gathers", "charges", "reels"].every((k) => seen[k]));
    check(`he throws fire once he is half beaten (${bolts > 0}), and the game keeps its pace (${g.w("late") - late0} of ${g.w("loops") - loops0} late)`, bolts > 0 && (g.w("late") - late0) < (g.w("loops") - loops0) * 0.04);      // measured 2.8%, against under 0.5% in any other room
    m.frames(20); g.shot("king-falls"); let n = g.w("loops"); m.frames(8); check("someone says so", g.w("loops") === n); g.tap(); m.frames(6); g.shot("king-gone"); const bad = settled(g); check(`and nothing of him is left (${bad.length}) ${bad.slice(0, 5)}`, bad.length === 0 && g.flag("KING") === 1 && g.v("phrase") !== song[0]);
  },

  /** Gold: every pile there to be picked up once, what else pays, and the count of it in the panel. */
  async gold() {
    const g = await start(), { m } = g, off = [], shows = () => { const s = new Screen(); s.stamp(0, 0, ...F.BADGES.COIN); A.text(s, 1, 0, String(g.flag("GOLD")).padStart(2, "0"), CYA); return [0, 1, 2].every((i) => cellBytes(s, i, 0).join() === g.cell(19 + i, 21).join()); };
    g.gate(1); for (const b of Object.values(BARRIERS)) g.flag(b.flag, 1); check("he starts with none", g.flag("GOLD") === 0 && !g.flag("RICH") && shows());
    for (const [n, r] of GOLD_IN.entries()) {
      if (r === g.room()) g.enter("longwall"); g.enter(r); g.set("hearts", 4); const was = g.flag("GOLD"), [cx, cy] = GOLD[r], st = states(r, true); if (!g.gold()) off.push(`${r}: none there`); const b = settled(g); if (b.length) off.push(`${r}: ${b.slice(0, 3)}`); if (n < 3) g.shot(`gold-${r}`);
      let y = cy * 8 - 8; while (blocked(st, cx * 8, y) && y < cy * 8 + 8) y += 2; g.set("hero_x", cx * 8); g.set("hero_y", y - 8); m.frames(6);
      if (g.flag("GOLD") !== Math.min(99, was + PILE) || g.gold() || !shows() || !!g.flag("RICH") !== g.flag("GOLD") >= PRICE) off.push(`${r}: from ${was} to ${g.flag("GOLD")}`);
      g.set("hero_x", g.v("entry_x")); g.set("hero_y", g.v("entry_y")); m.frames(4); const after = settled(g); if (after.length) off.push(`${r} after: ${after.slice(0, 3)}`); if (n % 5 === 0) { const had = g.flag("GOLD"); g.enter("longwall"); g.enter(r); g.set("hero_x", cx * 8); g.set("hero_y", y - 8); m.frames(6); if (g.flag("GOLD") !== had) off.push(`${r}: twice`); }
    }
    check(`${GOLD_IN.length} piles, ${PILE} in each, once only; he has ${g.flag("GOLD")}, never more than 99 ${off.slice(0, 4).join("; ")}`, off.length === 0 && g.flag("GOLD") === 99);
    const h = await start(), pay = []; h.set("hero_x", 60); h.set("hero_y", 48); for (let i = 0; i < 2; i++) { h.set("hero_left", 0); h.set("foe_kind", KINDS.indexOf("GUARD")); h.set("foe_gone", 0); h.set("foe_stun", 0); h.set("foe_x", 82); h.set("foe_y", 56); h.set("grace", 60); h.set("swing", 0); h.m.frames(3); h.tap("sword"); h.m.frames(16); pay.push(h.flag("GOLD")); } check(`a guard drops two when he is hit, and has no more (${pay})`, pay.join() === "2,2");
  },

  /** Those who come with him: asked or paid, always on open floor behind him, one at a time, and gone when the thing is done. */
  async friends() {
    const g = await start(), { m } = g; g.enter("masons"); g.light(0); g.set("foe_gone", 255); const beside = ([x, y]) => { g.set("hero_x", x - 16); g.set("hero_y", y - 8); g.set("grace", 60); m.frames(6); };
    check("Wren waits in the yard, and can be seen", g.v("pal") === 1 && g.v("pal_does") === 0 && seen(g)); beside(FRIENDS.masons.at); g.shot("friend-asks"); g.tap(); m.frames(8); g.tap(); m.frames(8); check("he will not stir for nothing", !g.flag("WITH_WREN") && g.v("pal_does") === 0);
    g.flag("GOLD", 12); g.flag("RICH", 1); g.tap(); m.frames(8); g.tap(); m.frames(8); check(`for ten gold he will (${g.flag("GOLD")} left)`, g.flag("WITH_WREN") === 1 && g.flag("PAID") === 1 && g.flag("GOLD") === 2 && !g.flag("RICH") && g.v("pal_does") === 1);
    let stone = 0, far = 0, steps = 0, was = g.room(), coming = null; const rooms = new Set(), late0 = g.w("late"), l0 = g.w("loops"); let r = 99; const rand = (n) => ((r = (r * 1103515245 + 12345) & 0x7fffffff) >> 12) % n;
    g.setw("stalk_wait", 100); for (let i = 0; i < 90; i++) { g.set("lives", 3); if (g.v("stalk") !== HERE && g.w("stalk_wait") > 60) g.setw("stalk_wait", 60); const idle = g.w("loops"), way = [["right"], ["left"], ["up"], ["down"], ["right", "down"], ["left", "up"], ["sword"]][rand(7)]; g.hold(way, 12 + rand(40), () => { g.set("hearts", 4); g.set("boon", 0); if (g.room() !== was) { was = g.room(); coming = g.w("loops"); } if (coming !== null) { if (g.w("loops") === coming) return; coming = null; } if (!g.v("pal")) return; steps++; rooms.add(g.room()); if (blocked(states(g.room(), g.flags()), g.v("pal_x"), g.v("pal_y"))) stone++; if (Math.abs(g.v("pal_x") - g.x()) + Math.abs(g.v("pal_y") - g.feet()) > 64) far++; }); if (g.w("loops") === idle) g.tap(); }
    const late = g.w("late") - late0, n = g.w("loops") - l0; g.shot("friend-follows"); check(`he keeps up through ${rooms.size} rooms, never in stone (${stone}) or left behind (${far})`, rooms.size > 2 && stone === 0 && far < steps * 0.02); check(`with him and a creature about, the game keeps its pace (${late} of ${n} late), and the stalker keeps away`, late < n * 0.01 && g.v("stalk") !== HERE);
    g.calm(); g.set("boon", 0); g.enter("longwall"); m.frames(6); const b = settled(g); check(`leaving no trail (${b.length}) ${b.slice(0, 4)}`, b.length === 0);
    g.set("foe_gone", 255); g.set("hero_x", 90); g.set("hero_y", 112); m.frames(30); g.tap(); let k = 0; while (g.v("job") && k++ < 400) { if (k === 90) g.shot("friend-works"); m.frames(1); } check(`he goes to the door and has it open in ${(k / 50).toFixed(1)}s`, k > 60 && k < 400 && g.flag("STRONG") === 1 && !g.flag("WITH_WREN")); m.frames(12); g.tap(); m.frames(120); const c = settled(g); check(`and is off, leaving it open (${c.length}) ${c.slice(0, 4)}`, g.v("pal") === 0 && c.length === 0);
    // Bran, who asks nothing; and Wren gives way to him
    const h = await start(); h.gate(1); h.flag("WITH_WREN", 1); h.flag("PAID", 1); h.enter("guardroom"); h.set("foe_gone", 255); h.light(0); check("Bran is not there while Wren is", h.v("pal") === 1 || h.v("pal") === 0);
    const q = await start(); q.gate(1); q.enter("guardroom"); q.light(0); q.set("foe_gone", 255); q.m.frames(6); check("Bran waits by his fire, and can be seen", q.v("pal") === 2 && q.v("pal_does") === 0 && seen(q)); q.set("hero_x", FRIENDS.guardroom.at[0] - 16); q.set("hero_y", 112); q.set("grace", 60); q.m.frames(6); q.tap(); q.m.frames(8); q.tap(); q.m.frames(8); check("Bran comes for the asking", q.flag("WITH_BRAN") === 1 && q.v("pal") === 2); { const l0 = q.w("late"), n0 = q.w("loops"); let shown = 0; for (const way of ["left", "up", "right"]) { q.set("grace", 200); q.hold([way], 30); shown += seen(q); } check(`and is seen to follow (${shown} of 3), at the game's pace (${q.w("late") - l0} of ${q.w("loops") - n0} late)`, shown === 3 && q.w("late") - l0 < 3); q.set("hero_x", FRIENDS.guardroom.at[0] - 16); q.set("hero_y", 112); q.hold(["left"], 24); }
    q.set("foe_kind", 0); q.set("foe_gone", 0); q.set("foe_stun", 0); q.set("foe_x", q.v("pal_x")); q.set("foe_y", q.v("pal_y")); q.set("grace", 200); q.hold(["left"], 6); check("and shoves what gets in his way", q.v("foe_stun") > 0);
    q.enter("hall"); q.m.frames(8); q.shot("ogre"); check("the ogre bars the stair", q.great() === "OGRE"); const st = states("hall", q.flags()); check("nobody gets by him", blocked(st, 216, 48) && !blocked(st, 216, 64)); q.set("hero_x", 186); q.set("hero_y", 56); q.m.frames(24); q.tap(); k = 0; let lateB = q.w("late"), fought = 0; while (q.v("job") && k++ < 400) { if (k === 100) q.shot("bran-fights"); if (q.v("pal_does") === 3) fought += seen(q); q.m.frames(1); } check(`Bran is seen at his work (${fought} frames)`, fought > 40); lateB = q.w("late") - lateB; check(`Bran does, in ${(k / 50).toFixed(1)}s (${lateB} steps late)`, q.flag("OGRE") === 1 && q.v("foe_gone") === 255 && k < 400); q.m.frames(12); q.tap(); q.m.frames(120); const d = settled(q); check(`and nothing is left of either (${d.length}) ${d.slice(0, 4)}`, d.length === 0 && q.v("pal") === 0); stackCheck(q, "after the ogre");
  },

  /** The great ones: nothing stops them, touching one costs a heart and the ground gained, and each keeps strict time. */
  async guards() {
    for (const [room, me] of Object.entries(GUARDS)) {
      if (me.kind === "OGRE") continue; const g = await start(), { m } = g, name = `${me.kind.toLowerCase().padEnd(5)} ${room}`; g.gate(1); g.enter(room); g.light(0); g.set("hurt", 0);
      check(`${name}: at home, and no other creature`, g.great() === me.kind);
      let st = guardOf(g), off = 0, steps = 0, l = g.w("loops"); const late0 = g.w("late"), l0 = l; for (let f = 0; f < 900; f++) { m.frames(1); if (g.w("loops") !== l) { while (l !== g.w("loops")) { st = guardNext(me, st); l = (l + 1) & 0xffff; } steps++; const now = guardOf(g); if (["x", "y", "does", "left"].some((k) => now[k] !== st[k])) { off++; st = now; } } g.set("hearts", 4); if (f % 150 === 60) g.shot(`${me.kind.toLowerCase()}-${room}-${f}`); }
      check(`${name}: ${steps} steps in strict time (${off} off), ${g.w("late") - late0} late`, off <= 1 && g.w("late") - late0 < (g.w("loops") - l0) * 0.01);
      const out = () => { let k = 0; while (!(guardOut(me, guardOf(g)) && g.v("king_left") > 8) && k++ < 400) m.frames(1); m.frames(1); }, meet = () => { g.set("hero_x", g.v("foe_x") + 8); g.set("hero_y", g.v("foe_y") - 8); m.frames(5); }, home = () => g.x() === g.v("entry_x") && g.v("hero_y") === g.v("entry_y");
      out(); g.set("boon", 0); g.set("grace", 0); g.set("hurt", 0); g.set("hearts", 4); meet(); check(`${name}: a touch costs a heart (${g.v("hearts")}) and puts him back at the door`, g.v("hearts") === 3 && home());
      out(); g.set("hurt", 50); g.set("grace", 0); meet(); const reeling = home(); out(); g.set("hurt", 0); g.set("grace", 25); meet(); check(`${name}: reeling or newly come he is still put back (${reeling}, ${home()}), at no more cost`, reeling && home() && g.v("hearts") === 3);
      out(); g.set("boon", WARD); g.set("boon_left", 200); meet(); check(`${name}: a ward sees him through`, !home() && g.v("hearts") === 3); g.set("boon", 0);
      out(); const [fx, fy] = [g.v("foe_x"), g.v("foe_y")]; g.set("hero_x", fx + 8 - 26); g.set("hero_y", fy - 8); g.set("hero_left", 0); g.set("swing", 0); g.set("grace", 0); g.set("struck", 0); g.hold(["sword"], 6); const hit = g.v("foe_gone") || g.v("foe_stun"); g.set("bolt_spell", 4); g.set("bolt_x", fx - 24); g.set("bolt_y", fy); g.set("bolt_dir", 2); g.set("bolt", 2); m.frames(24); check(`${name}: neither sword nor light moves it`, !hit && !g.v("foe_gone") && !g.v("foe_stun"));
      g.set("hero_x", g.v("entry_x")); g.set("hero_y", g.v("entry_y")); g.setw("stalk_wait", 1); m.frames(20); check(`${name}: the stalker keeps away`, g.v("stalk") === AWAY); g.set("grace", 50); m.frames(4); const b = settled(g); check(`${name}: and the room is whole (${b.length}) ${b.slice(0, 5)}`, b.length === 0);
      // drawn as it was drawn, in its own colours
      const art = F.GREAT[me.kind].art, seen = (x, y, w, h) => Array.from({ length: h }, (_, j) => Array.from({ length: w }, (_, i) => { const px = x + i, py = y + j; return m.peek(0x4000 + ((py & 0xc0) << 5) + ((py & 7) << 8) + ((py & 0x38) << 2) + (px >> 3)) & (0x80 >> (px & 7)) ? "#" : "."; }).join("")), like = new Set(); let odd = 0, looks = 0;
      for (let i = 0; i < 260; i++) { m.frames(1); g.set("hearts", 4); g.set("grace", 40); const y = g.v("foe_y") - 24, x = g.v("foe_x"); if (me.kind === "WORM" && g.v("king_does") !== 2 || g.v("king_left") < 3 || g.v("king_left") > (me.kind === "WORM" ? 36 : 9)) continue; const cut = Math.max(0, (me.kind !== "GIANT" && g.v("foe_y") > 90 ? 114 : 50) - y), now = seen(x, y + cut, 32, 40 - cut).join(), k = art.flatMap((a) => [a, a.map((q) => [...q].reverse().join(""))]).findIndex((a) => a.slice(cut).join() === now); looks++; if (k < 0) odd++; else like.add(k); }
      check(`${name}: drawn as it should be in ${looks} frames (${odd} not), in ${like.size} poses`, looks > 12 && odd === 0 && like.size >= (me.kind === "WORM" ? 2 : 1));
    }
  },

  /** A save from before there was gold, an oak, a rockfall or an ogre: it must never leave him shut in. */
  async older() {
    const g = await start(); g.gate(1); g.pieces(3); for (const f of ["SILVER", "GAVE_SILVER", "BLADE", "MET_SMITH", "EMBER", "REST", "WOKEN", "READ_WITCH"]) g.flag(f, 1); const bad = [];
    for (const r of ["darkhollow", "felled", "kings", "rootcellar", "highseat", "hall", "wolfrun", "forgotten", "longwall"]) {
      g.enter(r); g.m.frames(4); g.set("hearts", 4); let kept = null; for (let i = 0; !kept && i < 6; i++) { kept = readSave(g.m.frame()); g.m.frames(1); } const old = kept.slice(); for (let i = 45; i < 64; i++) old[14 + i] = 0; old[13] = 0; old[13] = (old.reduce((a, x) => a + x, 0) & 255) ^ 0xa5;
      const h = await start({ playing: false, save: old, wait: 3 }); h.hold(["fire"], 10); h.m.frames(50); h.calm(); if (h.room() !== r || blocked(states(r, h.flags()), h.x(), h.feet())) { bad.push(`${r}: in ${h.room()} at ${h.x()},${h.feet()}`); continue; }
      const { has } = playThrough(new Set([...h.flags()]), { room: r, x: h.x(), feet: h.feet() }); if (!has.has("KING")) bad.push(`${r}: cannot be finished, only ${[...has].filter((f) => !h.flags().has(f))}`); if (h.flag("GOLD") !== PRICE) bad.push(`${r}: ${h.flag("GOLD")} gold`);
    }
    // and one kept at a door that has since been walled up: he has everything still, in the first room
    g.enter("rootcellar"); g.m.frames(4); let kept = null; for (let i = 0; !kept && i < 6; i++) { kept = readSave(g.m.frame()); g.m.frames(1); } const walled = kept.slice(); walled[5] = 0; walled[6] = 40; walled[13] = 0; walled[13] = (walled.reduce((a, x) => a + x, 0) & 255) ^ 0xa5;
    const w = await start({ playing: false, save: walled, wait: 3 }); w.hold(["fire"], 10); w.m.frames(50); w.calm(); check("a save at a door since walled up goes on from the first room, with all he had", blocked(states("rootcellar", w.flags()), 0, 48) && w.room() === "curtain" && !!w.flag("BLADE") && !!w.flag("REST"));
    check(`nine older saves are gone on with, and each can still be won ${bad.slice(0, 4).join("; ")}`, bad.length === 0);
  },

  /** Every effect: heard, over in its time, and leaving the noise off and the music alone. */
  async effects() {
    const g = await start(), { m } = g, dumb = [], lens = {}; g.set("foe_gone", 255); m.frames(60);
    for (const [k, name] of SOUNDS.entries()) { if (!k) continue; g.set("sfx_request", k); m.frames(1); let f = 0, loud = 0; while (g.v("sfx_left") && f++ < 400) { m.frames(1); loud = Math.max(loud, m.audioRms()); } lens[name] = f; if (f < 3 || f > 200 || loud < 0.008) dumb.push(`${name} ${f} frames, ${loud.toFixed(4)}`); g.set("foe_gone", 255); g.set("hearts", 4); g.calm(); }
    check(`${SOUNDS.length - 1} effects are heard and end ${dumb.slice(0, 6).join("; ")}`, dumb.length === 0);
  },

  async memory() {
    const g = await start(); g.pieces(3); g.gate(1);
    for (const l of LINKS.filter((_, i) => i % 60 === 0)) { g.push(...l); g.hold(["fire"], 10); }
    stackCheck(g, "after many doors");
  },
};
/** As `settled`, for the run where nothing may be poked. */
function settledByWaiting(g) { let b; for (let i = 0; i < 20; i++) { b = compare(g); if (!b.length) return b; if (!heardOut(g)) g.m.frames(5); } return b; }
/** The hint that comes with the first sorcerer is over the picture until he presses something. */
function heardOut(g) { if (!reading(g, LINES.MAGE)) return false; g.tap(); g.m.frames(12); return true; }

if (args.length) {
  for (const p of args) { if (!PARTS[p]) throw new Error(`parts are ${Object.keys(PARTS).join(" ")}`); await PARTS[p](); }
} else {
  let crowned = 0;
  const run = (p) => new Promise((done) => { let out = ""; const c = spawn(process.execPath, [import.meta.filename, p, ...(shots ? ["--shots", shots] : [])], { timeout: 110000 }); c.stdout.on("data", (d) => (out += d)); c.stderr.on("data", (d) => (out += d)); c.on("close", (code) => { console.log(`-- ${p}\n${out.trimEnd()}`); if (code) failed++; if (/^journey/.test(p) && /^ +crowned$/m.test(out)) crowned++; done(); }); });
  const todo = Object.keys(PARTS); await Promise.all(Array.from({ length: Math.max(2, Math.min(10, availableParallelism() - 4)) }, async () => { while (todo.length) await run(todo.shift()); }));
  check(`the game can be won: ${crowned} of ${SEEDS} who know the way are crowned`, crowned >= 2);
  console.log(failed ? `${failed} parts failed` : "all passed");
}
process.exit(failed ? 1 : 0);
