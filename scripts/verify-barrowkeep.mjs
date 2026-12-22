// BARROWKEEP acceptance, headless: the rooms are the mockups, and the world plays.
//   node scripts/verify-barrowkeep.mjs [--shots dir] [part ...]
// With no part named, every part runs at once, each in its own process.
import { spawn } from "node:child_process";
import { readFileSync } from "node:fs";
import path from "node:path";
import { boot, symbols } from "./spectrum-harness.mjs";
import { bareRoom, cellBytes, attrOf, wrap, KINDS, PIECES, REGIONS, SAYS } from "./barrowkeep-v4/export.mjs";
import * as F from "./barrowkeep-v4/figures.mjs";
import { FLAGS, PRIZES, SPOTS, SOUNDS, LAIRS, SPELLS, BARRIERS, GOALS, goalOf, near, ruleOf } from "./barrowkeep-v4/story.mjs";
import * as A from "./barrowkeep-v4/art.mjs";
import { YEL, WHT, MAG, BR, Screen } from "./barrowkeep-v4/screen.mjs";
import { WORLD, HEART, PRIZE_IN } from "./barrowkeep-v4/realm.mjs";
import { ROOMS, INSIDE, atHeart, NORTH, SOUTH, WEST, EAST, KEEP, SOLID, states, blocked, cross, exitsAt, flood, ways, HERE as ARRIVED, check as checkWorld } from "./barrowkeep-v4/world.mjs";

const ROOT = path.resolve(import.meta.dirname, "..");
const args = process.argv.slice(2), si = args.indexOf("--shots"), shots = si < 0 ? null : args.splice(si, 2)[1];
const sym = symbols(path.join(ROOT, "build", "barrowkeep.map"));
let failed = 0;
const check = (label, pass) => { console.log(`${pass ? "PASS" : "FAIL"}  ${label}`); if (!pass) failed++; };
const quietly = (f) => { const l = console.log; console.log = () => {}; try { return f(); } finally { console.log = l; } };

// Half-rows of the Spectrum matrix, as the emulator numbers them.
const KEY = { left: [3, 0x10], down: [4, 0x10], up: [4, 0x08], right: [4, 0x04], fire: [4, 0x01] };
const SRC = readFileSync(path.join(ROOT, "games", "barrowkeep.c"), "utf8"), defined = (n) => { const m = new RegExp(`^#define ${n}\\s+(?:\\(\\(\\w+ ?\\w* ?\\*\\))?(\\w+)`, "m").exec(SRC); if (!m) throw new Error(`nothing defines ${n}`); return Number(m[1]); };
const FAR_ROOMS = Number(/#define FAR_ROOMS \(\(const uint8_t \*\)(\d+)/.exec(SRC)[1]), FAR_SPOTS = Number(/#define FAR_SPOTS \(\(const uint8_t \*\)(\d+)/.exec(SRC)[1]), HERE_BYTES = defined("HERE_BYTES"), FLAG_AT = 0x7900, HERE_AT = defined("here"), SPOTS_AT = 0x7958;
const CARRIED = ["SILVER", "CANDLE", "BOOK", "RING", "HAM", "HARP"], POWERS = ["BLADE", "MANTLE", "LIGHT", "VEIL"];
const FLAME_LIT = 0x7e00, STACK_FLOOR = 0xbf01, [AWAY, FOLLOWS, HERE] = [0, 1, 2], [SWIFT, WARD, BLIND, TURNED, ROOTED] = [1, 2, 3, 4, 5];
const FOES = { BOAR: [16, 0], HOUND: [16, 0], WOLF: [16, 0], GUARD: [24, -8], BONES: [24, -8], MAGE: [24, -8], CROW: [10, 3], BAT: [9, 3] };      // height, and top against its box

/** A booted game with the handles the tests want. */
async function start({ playing = true, calm = true, wait = 0 } = {}) {
  const m = await boot(path.join(ROOT, "public", "barrowkeep.sna"));
  const at = (n) => { const a = sym.get(n); if (!a) throw new Error(`no symbol ${n}`); return a; };
  const g = {
    m, v: (n) => m.peek(at(n)), w: (n) => m.peekWord(at(n)), set: (n, x) => m.poke(at(n), x), setw: (n, x) => { m.poke(at(n), x & 255); m.poke(at(n) + 1, x >> 8); },
    hold(keys, frames, each) { for (const k of keys) m.core.keyDown(...KEY[k]); for (let i = 0; i < frames; i++) { m.frames(1); each?.(i); } for (const k of keys) m.core.keyUp(...KEY[k]); },
    foe: () => KINDS[g.v("foe_kind")], lit: (name) => m.peek(FLAME_LIT + ROOMS.indexOf(name ?? g.room())), light: (on, name) => m.poke(FLAME_LIT + ROOMS.indexOf(name ?? g.room()), on),
    /** No stalker and no fires: for tests of something else. */
    calm() { g.set("stalk", AWAY); g.setw("stalk_wait", 60000); g.set("bolt", 0); g.set("foe_cast", 250); for (const r of ROOMS) if (r !== g.room()) g.light(0, r); },
    flag: (n, x) => { const a = FLAG_AT + FLAGS.indexOf(n); if (x !== undefined) m.poke(a, x); return m.peek(a); }, flags: () => new Set(FLAGS.filter((n) => g.flag(n))),
    /** Hand him quarters of the crown. */
    pieces(mask) { g.set("pieces", mask); PIECES.forEach((_, i) => g.flag(`QUARTER${i + 1}`, (mask >> i) & 1)); },
    gate(open) { g.set("gate_open", open); g.flag("GATE", open); },
    /** Put him in a room without a door: its number, and the facts the game keeps of the room he is in. */
    place(name) { const id = ROOMS.indexOf(name); g.set("room_id", id); for (let i = 0; i < HERE_BYTES; i++) m.poke(HERE_AT + i, m.bank(7, FAR_ROOMS + id * HERE_BYTES + i)); const at = SPOTS.filter((s) => ROOMS.indexOf(s.room) < id).length; for (let i = 0; i < SPOTS.filter((s) => s.room === name).length * 8; i++) m.poke(SPOTS_AT + i, m.bank(7, FAR_SPOTS + at * 8 + i)); },
    tap(key = "fire") { g.hold([key], 5); m.frames(3); },
    room: () => ROOMS[g.v("room_id")], x: () => g.v("hero_x"), feet: () => g.v("hero_y") + 8,
    shot: (n) => shots && m.screenPng(path.join(shots, `${n}.png`), 3),
    cell: (cx, cy) => { const b = []; for (let j = 0; j < 8; j++) b.push(m.peek(0x4000 + ((cy & 0x18) << 8) + ((cy & 7) << 5) + cx + (j << 8))); return b; },
    /** Put him at the edge of a room and push, so the next room is really entered. */
    push(from, way, x, feet) {
      const idle = g.w("loops"); for (let k = 0; k < 60 && g.w("loops") === idle; k++) m.frames(1);     // never poke a room half loaded
      g.set("swing", 0); g.place(from); g.set("hero_x", x); g.set("hero_y", feet - 8);
      m.core.keyDown(...KEY[["up", "down", "left", "right"][way]]);
      let i = 0; while (g.room() === from && i++ < 12) m.frames(1);
      const n = g.w("loops");                    // no step is finished until the new room is up
      m.core.keyUp(...KEY[["up", "down", "left", "right"][way]]);
      while (g.w("loops") === n && i++ < 60) m.frames(1);
      return i;
    },
    enter(name) { const l = LINKS.find((k) => k[4].room === name); return g.push(...l); },
  };
  let boot_ = 0; while (g.v("on_title") !== 1 && boot_++ < 200) m.frames(1); m.frames(4 + wait); g.boot = boot_;
  if (playing) { g.hold(["fire"], 10); m.frames(40); g.hold(["fire"], 5); m.frames(12); if (calm) g.calm(); }
  return g;
}
const LINKS = flood(true).links, WAYS = ways();

/** The mockup of a room as it should stand now, with everything the flags change. */
const drawn = new Map();
function want(name, flags, says = null) {
  const key = `${name}/${says}/${[...flags]}`; if (drawn.has(key)) return drawn.get(key);
  return quietly(() => {
    const held = PIECES.map((_, i) => flags.has(`QUARTER${i + 1}`)), shut = BARRIERS[name]?.flag, prize = PRIZE_IN[name];
    const s = bareRoom(name, { gateOpen: flags.has("GATE"), open: !!shut && flags.has(shut) }), gold = (i, x, y) => { s.clearCells(x, y, 1, 2); s.stamp(x * 8, y * 8, A.CROWN.map((r) => r.slice(i * 8, i * 8 + 8)), YEL | BR); };
    if (prize && !flags.has(prize.flag) && (!prize.when || flags.has(prize.when))) { const [rows, ink] = F.GOODS[prize.flag] ?? [A.SHARD, YEL | BR]; s.clearCells(...prize.at, 2, 1); s.stamp(prize.at[0] * 8, prize.at[1] * 8, rows, ink); }
    if (name === "barbican") for (const i of [0, 1]) if (held[i]) gold(i, 15 + i, 0);
    const p = bareRoom("bailey"), goal = goalOf(flags), line = says ?? GOALS[goal].say, title = WORLD[name].title; for (let y = 160; y < 192; y++) for (let x = 0; x < 256; x++) s.p[y * 256 + x] = y < 184 ? p.get(x, y) : 0;
    A.text(s, 16 - (line.length >> 1), 23, line, YEL); for (const x of [5, 26]) s.stamp(x * 8, 184, F.ARROWS[WAYS[goal][ROOMS.indexOf(name)]], WHT | BR);
    s.clearCells(15 - (title.length >> 1), 20, title.length + 2, 1); A.text(s, 16 - (title.length >> 1), 20, title, YEL);
    for (let i = 0; i < 4; i++) if (held[i]) gold(i, 14 + i, 21);
    CARRIED.forEach((f, i) => { if (flags.has(f) && !flags.has(`GAVE_${f}`)) s.stamp(8 + i * 16, 176, ...F.GOODS[f]); }); POWERS.forEach((f, i) => { if (flags.has(f)) s.stamp((26 + i) * 8, 176, ...F.BADGES[f]); });
    if (s.finish(name)) throw new Error(`${key}: the picture to compare with is itself wrong`);
    drawn.set(key, s); return s;
  });
}
/** A brazier burning, burning the other way, and cold. */
const FIRES = [[A.FLAME, YEL | BR], [A.FLAME_ALT, YEL | BR], [A.FLAME_COLD, WHT]].map(([rows, ink]) => { const s = new Screen(); s.stamp(0, 0, rows, ink); return s; });
/** Cells that differ from the mockup. Those under the cast, and the hearts, lives and score, are left out. */
function compare(g, crown = true) {
  const spot = g.v("spot"), s = want(g.room(), g.flags(), spot < 24 ? SAYS[SAYS.indexOf("PRESS 0 TO TALK") + g.m.peek(SPOTS_AT + spot + 4)] : null), skip = new Set(), box = (x, y, w, h) => { for (let cy = y >> 3; cy <= (y + h - 1) >> 3; cy++) for (let cx = Math.max(0, x >> 3); cx <= Math.min(31, (x + w + 1) >> 3); cx++) skip.add(cy * 32 + cx); };
  if (g.v("stalk") === HERE) box(g.v("stalk_x"), g.v("stalk_y") - 8, 16, 24);
  const fire = WORLD[g.room()].flame, burning = g.lit(), looks = burning ? FIRES.slice(0, 2) : FIRES.slice(2);
  box(g.x() - 8, g.v("hero_y"), 32, 24); if (g.v("bolt")) box(g.v("bolt_x") - 4, g.v("bolt_y") - 4, 24, 16); if (!g.v("foe_gone")) { if (!g.foe()) box(g.v("foe_x") - 6, g.v("foe_y") - 22, 44, 44); else { const [high, top] = FOES[g.foe()]; box(g.v("foe_x"), g.v("foe_y") + top - 2, 16, high + 4); } }   // the picture may be a step behind
  const bad = [];
  for (let cy = 0; cy < 24; cy++) for (let cx = 0; cx < 32; cx++) {
    if (skip.has(cy * 32 + cx) || (cy === 21 && (cx < 9 || cx > 23)) || (cy === 22 && cx > 18 && cx < 24) || (!crown && cy > 20 && cy < 23) || (cy === 23 && (g.v("boon") || !g.foe()))) continue;
    const b = g.cell(cx, cy);
    if (fire && cx >= fire[0] && cx < fire[0] + 2 && cy >= fire[1] && cy < fire[1] + 3) { if (!looks.some((f) => cellBytes(f, cx - fire[0], cy - fire[1]).join() === b.join())) bad.push(`fire ${cx},${cy}`); continue; }
    const a = cellBytes(s, cx, cy);
    if (a.join() !== b.join() || (a.some(Boolean) && g.m.peek(0x5800 + cy * 32 + cx) !== attrOf(s.attr[cy * 32 + cx]))) bad.push(`${cx},${cy}`);
  }
  return bad;
}
/** Let the picture settle with the creature stood still, then compare. The crown in the
 *  panel is left out: tests that hand him pieces do not redraw it. */
const settled = (g) => { g.set("foe_stun", 24); g.calm(); g.m.frames(6); return compare(g, false); };

/** A long seeded ramble in a room: feet, creatures, speed, and the picture healing. */
async function soak(name) {
    const g = await start(), inside = INSIDE.includes(name); g.pieces(inside ? 3 : 0); g.gate(inside ? 1 : 0); if (name === "oubliette") g.flag("LEVER", 1);      // or he never gets past the grille
    if (name !== "curtain") g.enter(name); g.set("hearts", 4);
    let r = 777 + ROOMS.indexOf(name); const rand = (n) => ((r = (r * 1103515245 + 12345) & 0x7fffffff) >> 12) % n;
    let feet = 0, foe = 0, frames = 0, rooms = new Set(), spots = new Set(), foeX = new Set(); const met = new Set(), flies = () => ["CROW", "BAT"].includes(g.foe());
    const maps = {}, now = (n) => { const f = BARRIERS[n]?.flag, k = `${n}${g.flag("GATE")}${f && g.flag(f)}`; return (maps[k] ??= states(n, g.flags())); }, late0 = g.w("late"), loops0 = g.w("loops"); let crossings = 0, last = g.room(), arriving = null;
    const watch = () => {
      const at = g.room(), s = now(at); if (at !== last) { crossings++; last = at; arriving = g.w("loops"); }
      if (arriving !== null) { if (g.w("loops") === arriving) return; arriving = null; }
      rooms.add(at); if (at === name) spots.add(`${g.x() >> 4},${g.feet() >> 4}`);
      if (blocked(s, g.x(), g.feet())) feet++;
      const fx = g.v("foe_x"), fy = g.v("foe_y"); if (g.v("foe_gone")) return; if (at === name) { foeX.add(fx >> 4); met.add(g.foe()); }
      if (fx > 240 || fy < 48 || fy > 144 || (!flies() && blocked(s.map((c) => (c === KEEP ? SOLID : c)), fx, fy))) foe++;
      if (g.v("hearts") < 4) g.set("hearts", 4);
    };
    g.setw("stalk_wait", 100); let hunted = 0;       // everything at once: fires, creatures and the stalker
    while (frames < 3000) {
      if (g.v("stalk") === HERE) hunted++; else if (g.w("stalk_wait") > 200) g.setw("stalk_wait", 200);
      if (!g.v("boon")) g.light(1);
      if (g.room() !== name) { g.enter(name); g.set("hearts", 4); last = g.room(); }    // wandered out: back to the room under test
      const ks = [["left"], ["right"], ["up"], ["down"], ["left", "up"], ["right", "down"], ["right", "up"], ["left", "down"], ["fire"]][rand(9)], n = 10 + rand(50), still = g.w("loops"); g.hold(ks, n, watch); frames += n; if (g.w("loops") === still) g.tap();      // someone is speaking
    }
    const steps = g.w("loops") - loops0, late = g.w("late") - late0; if (g.room() !== name) g.enter(name); const bad = settled(g);
    check(`${name.padEnd(10)} feet never in stone (${feet}), creature never out of place (${foe}); ${spots.size} squares trodden, ${foeX.size} columns roamed, ${crossings} crossings; met ${[...met].join(" ").toLowerCase()}, stalked`, (hunted > 0 || LAIRS[name]?.[0] === "MAGE") && feet === 0 && foe === 0 && spots.size > 11 && foeX.size > 2);
    check(`${name.padEnd(10)} keeps 25 steps a second (${late} of ${steps} late) and heals (${bad.length} differ) ${bad.slice(0, 5)}`, late < steps * 0.01 && bad.length === 0);
}
/** What a careful player would hold down against the Barrow King: keep off his line, and close in while he reels. */
function fighter(g, frames, me) {
  let x = g.x(), f = g.feet(), kx = g.v("foe_x") + 8, ky = g.v("foe_y"), d = ["paces", "gathers", "charges", "reels"][g.v("king_does")]; 
  const dir = g.v("foe_dir"), flat = dir < 4, room_ = (me.st ??= states(g.room(), g.flags())), runs = ([dx, dy]) => { let n = 0; while (n < 30 && x + dx * (n + 2) >= 0 && x + dx * (n + 2) <= 240 && f + dy * (n + 2) >= 48 && f + dy * (n + 2) <= 138 && !blocked(room_, x + dx * (n + 2), f + dy * (n + 2))) n += 2; return n + (dx ? Math.abs(x + dx * n - kx) : Math.abs(f + dy * n - ky)); },
    aside = flat ? [runs([0, 1]) > runs([0, -1]) ? "down" : "up"] : [runs([1, 0]) > runs([-1, 0]) ? "right" : "left"], past = d === "charges" && (dir === 1 ? kx < x - 24 : dir === 2 ? kx > x + 24 : dir === 4 ? ky < f - 24 : ky > f + 24);
  const waking = d === "reels" && g.v("king_left") < 18; let ks = []; const stuck = frames - (me.moved ?? 0) > 6, side = x < kx ? kx - 26 : kx + 26;
  if (waking) d = "paces";
  if (d === "reels" && g.flag("LIGHT") && Math.abs(f - ky) <= 10 && Math.abs(x - kx) > 20) ks = (g.v("hero_left") ? x > kx : x < kx) ? (frames % 24 < 6 ? ["fire"] : []) : [x < kx ? "right" : "left"];      // light reaches
  else if (d === "reels" || past) { if (stuck && Math.abs(f - ky) > 12) ks = [side < 60 || x > side ? "left" : "right"]; else { if (Math.abs(f - ky) > 8) ks.push(f < ky ? "down" : "up"); if (Math.abs(x - side) > 6) ks.push(x < side ? "right" : "left"); else if (Math.abs(f - ky) <= 12) ks = (g.v("hero_left") ? x > kx : x < kx) ? (frames % 24 < 6 ? ["fire"] : []) : [x < kx ? "right" : "left"]; } }
  else if (d === "gathers" || d === "charges") ks = aside; else if (Math.hypot(x - kx, f - ky) < 100) {        // back off, but never into a corner
    const st = (me.st ??= states(g.room(), g.flags())), worth = ([dx, dy]) => { const nx = x + dx * 24, nf = f + dy * 24; if (nx < 0 || nx > 240 || nf < 48 || nf > 134 || [8, 16, 24].some((n) => blocked(st, (x + dx * n) & ~1, (f + dy * n) & ~1))) return -1; return Math.hypot(nx - kx, nf - ky) - Math.max(0, 40 - Math.min(nx, 240 - nx)) - Math.max(0, 16 - Math.min(nf - 48, 134 - nf)); };
    const best = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]].map((d) => [worth(d), d]).sort((a, b) => b[0] - a[0])[0][1]; if (frames % 12 === 0 || !me.go) me.go = [best[0] > 0 ? "right" : best[0] < 0 ? "left" : null, best[1] > 0 ? "down" : best[1] < 0 ? "up" : null].filter(Boolean); ks = me.go;
  }
  const bx = g.v("bolt_x"); if (g.v("bolt") === 1 && Math.abs(g.v("bolt_y") + 2 - f) < 15 && Math.abs(bx - x) < 44 && d !== "charges") { const l = bx < x; ks = g.v("bolt_dir") < 4 && !!g.v("hero_left") !== l ? [l ? "left" : "right"] : Math.abs(bx - x) < 34 ? (frames % 6 < 3 ? ["fire"] : []) : []; }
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
async function journey(wait, guided = false) {
    const g = await start({ calm: false, wait: wait }), { m } = g, been = new Set(["curtain"]); let fires = 0, hunts = 0, wasBoon = 0, wasHunt = 0;
    const AGAINST = { left: "right", right: "left", up: "down", down: "up" }; let bad = settledByWaiting(g), pictures = [], slowest = 0;
    check(`starts at the Curtain Wall, holding nothing (${bad.length} cells differ) ${bad.slice(0, 6)}`, g.room() === "curtain" && g.v("pieces") === 0 && bad.length === 0); g.shot("curtain");
    // Shortest way on foot to anywhere `done` likes, replanned whenever he is not where the plan says.
    const plan = (done) => {
      const gate = g.flags(), st = {}, key = (r, x, f) => `${r}/${x}/${f}`, from = [g.room(), g.x(), g.feet()], prev = new Map([[key(...from), null]]), q = [from];
      for (let i = 0; i < q.length; i++) {
        const [r, x, f] = q[i]; if (done(r, x, f)) { const p = []; for (let k = key(r, x, f); prev.get(k); k = prev.get(k)[0]) p.push([prev.get(k)[0], prev.get(k)[1]]); return p.reverse(); }
        st[r] ??= states(r, gate); const out = exitsAt(r, x, f), next = [];
        for (const [way, k, dx, dy] of [[NORTH, "up", 0, -2], [SOUTH, "down", 0, 2], [WEST, "left", -2, 0], [EAST, "right", 2, 0]])
          if (out.includes(way)) { const a = cross(r, way, x, f, gate); if (a) next.push([k, a.room, a.x, a.feet]); } else if (!blocked(st[r], x + dx, f + dy)) next.push([k, r, x + dx, f + dy]);
        for (const [k, ...n] of next) if (!prev.has(key(...n))) { prev.set(key(...n), [key(r, x, f), k]); q.push(n); }
      }
      return null;
    };
    const go = (label, done) => { let stuck = -1, still = 0, route = [], on = new Map(), was = "";
      for (let tries = 0; tries < 4000; tries++) {
        if (done(g.room(), g.x(), g.feet())) return true;
        const spot = `${g.room()}/${g.x()}/${g.feet()}`, now = [...g.flags()].join(); if (now !== was || !on.has(spot)) { was = now; route = plan(done); if (!route) return false; on = new Map(route.map(([k], i) => [k, i])); }
        const p = route.slice(on.get(spot) ?? 0, (on.get(spot) ?? 0) + 12).map((n) => n[1]); if (!p.length) return false;
        if (g.w("loops") === stuck) { if (++still > 3) { g.tap(); still = 0; } } else still = 0; stuck = g.w("loops");        // someone is talking to him
        if (g.v("boon") === ROOTED) { m.frames(2); continue; }
        if (g.v("boon") && !wasBoon) fires++; wasBoon = g.v("boon"); if (g.v("stalk") === HERE && !wasHunt) hunts++; wasHunt = g.v("stalk");
        // something in his way, level with him: hit it
        const fx = g.v("foe_x") - g.x(), foe = g.foe(); if (foe && !g.v("foe_gone") && !g.v("foe_stun") && !g.v("swing") && !g.v("hurt") && Math.abs(g.v("foe_y") - g.feet()) < 15 && Math.abs(fx) < 30 && (fx < 0) === !!g.v("hero_left") && (foe !== "BONES" || g.flag("BLADE")) && g.v("spot") === 255) { g.hold(["fire"], 3); m.frames(12); continue; }
        const press = wasBoon === TURNED ? AGAINST[p[0]] : p[0];
        let run = 1; while (run < p.length && p[run] === p[0] && run < 12) run++;
        const r0 = g.room(), l0 = g.w("loops"); m.core.keyDown(...KEY[press]);
        let f = 0; while (g.w("loops") - l0 < run && g.room() === r0 && f++ < 60) m.frames(1);
        m.core.keyUp(...KEY[press]);
        if (g.room() !== r0) { const l = g.w("loops"); let t = 0; while (g.w("loops") === l && t++ < 60) m.frames(1); slowest = Math.max(slowest, t); m.frames(2); if (g.foe() || g.v("foe_gone")) { let b = compare(g); const first = b; for (let i = 0; b.length && i < 6; i++) { m.frames(1); b = compare(g); } if (first.length && process.env.JDBG) console.log(`      ${g.room()}: ${first} then ${b}; foe ${g.foe()} ${g.v("foe_x")},${g.v("foe_y")} gone ${g.v("foe_gone")} bolt ${g.v("bolt")} ${g.v("bolt_x")},${g.v("bolt_y")} stalk ${g.v("stalk")} ${g.v("stalk_x")},${g.v("stalk_y")}, man ${g.x()},${g.feet()}`); pictures.push([g.room(), b.length, b.slice(0, 5)]); }      /* the king talks over his own arrival */  if (!been.has(g.room())) { been.add(g.room()); g.shot(g.room()); } }
        else m.frames(1);
        if (!g.v("lives")) return false;
      }
      return false;
    };
    // Things a player does when he gets there.
    const has = (n) => g.flag(n) > 0, tell = (n) => { for (let i = 0; i < n; i++) { const l = g.w("loops"); m.frames(8); if (g.w("loops") !== l) return; g.hold(["fire"], 5); m.frames(8); } };
    const at = (s) => (r, x, f) => r === s.room && near(s, x, f) && (!exitsAt(r, x, f).length || r === "thorngate") && !SPOTS.some((o) => o !== s && o.room === r && near(o, x, f));
    const spotOf = (room, how) => SPOTS.find((s) => s.room === room && s.how === how), employ = (s) => { if (!go(`${s.how} ${s.room}`, at(s))) return false; while (g.v("swing")) m.frames(1); g.hold(["fire"], 5); m.frames(12); tell(4); return true; };
    const get = (p) => go(`the ${p.flag} in ${p.room}`, (r, x, f) => r === p.room && Math.abs(x - p.at[0] * 8) < 13 && f <= p.at[1] * 8 + 6 && f + 16 > p.at[1] * 8 + 1) && (m.frames(8), tell(3), has(p.flag)), prize = (f) => PRIZES.find((p) => p.flag === f);
    const fightIn = (room, over, style) => { const held = new Set(), press = (ks) => { for (const k of [...held]) if (!ks.includes(k)) { m.core.keyUp(...KEY[k]); held.delete(k); } for (const k of ks) if (!held.has(k)) { m.core.keyDown(...KEY[k]); held.add(k); } }, me = {};
      for (let n = 0; n < 6000 && !over() && g.v("lives"); n++) { if (g.room() !== room) { press([]); if (!go(room, (r) => r === room)) return false; } const l = g.w("loops"), ks = style(n, me); press(ks); m.frames(1); me.still = g.w("loops") === l ? (me.still ?? 0) + 1 : 0; if (me.still > 8) { press([]); g.tap(); me.still = 0; } } press([]); tell(3); return over(); };
    const clear = (k, d = 4) => { const [dx, dy] = { left: [-d, 0], right: [d, 0], up: [0, -d], down: [0, d] }[k], x = g.x() + dx, f = g.feet() + dy; return (dx >= 0 || x > 4) && (dx <= 0 || x < 236) && (dy >= 0 || f > 50) && (dy <= 0 || f < 140) && !blocked(states(g.room(), g.flags()), x & ~1, f & ~1); };
    // Get level with him, face him, and hit whatever comes: a bolt, or bones.
    const swordsman = (n, me) => { const x = g.x(), f = g.feet(), ex = g.v("foe_x"), ey = g.v("foe_y"), b = g.v("bolt") === 1, foe = g.foe(), dx = ex - x, dy = ey - f; if (g.v("foe_gone")) return []; if (g.v("boon") === TURNED) return [];
      if (b && Math.abs(g.v("bolt_y") + 2 - f) < 14 && Math.abs(g.v("bolt_x") - x) < 34) { const want = g.v("bolt_x") < x ? 1 : 0, dir = g.v("bolt_dir"); if (dir < 4 && !!g.v("hero_left") !== !!want) return [want ? "left" : "right"]; return n % 6 < 3 ? ["fire"] : []; }
      const go = []; if (foe === "BONES" && Math.abs(dx) < 25 && Math.abs(dy) < 14) { if ((dx < 0) !== !!g.v("hero_left") && dx) return [dx < 0 ? "left" : "right"]; return n % 6 < 3 ? ["fire"] : []; }
      if (Math.abs(dy) > 6) go.push(dy > 0 ? "down" : "up"); const gap = foe === "BONES" ? 22 : 56; if (Math.abs(dx) > gap + 8) go.push(dx > 0 ? "right" : "left"); else if (Math.abs(dx) < gap - 16) go.push(dx > 0 ? "left" : "right"); else if (!go.length && (dx < 0) !== !!g.v("hero_left")) go.push(dx < 0 ? "left" : "right");
      const free = go.filter((k) => clear(k)); if (free.length || !go.length) { me.side = null; return free; } if (!me.side || !clear(me.side)) me.side = ["left", "right", "up", "down"].filter((k) => clear(k))[(n >> 5) % 3] ?? (x < 120 ? "right" : "left"); return [me.side]; };
    const under = (r, x, f) => r === "barbican" && f === 64 && x >= 112 && x <= 128; const story = [];
    // hurt, and with a well untouched or the gods in his debt, he sees to himself before the next errand
    const rest = () => { if (!g.v("lives") || g.v("hearts") > 2 || g.room() === HEART) return; if (has("GATE") && INSIDE.includes(g.room()) && !has("WELL2")) return void employ(spotOf("cloister", "READ")); if (g.flag("FAVOUR")) employ(spotOf(has("MANTLE") ? "chapelruin" : "deepwood", "PRAY")); };
    const did = (what, ok) => { story.push(`${ok ? "" : "NOT "}${what} (${g.v("lives")}/${g.v("hearts")} ${(g.w("tick_count") / 50 | 0)}s)`); if (!ok && !g.v("lives") && wait) { console.log(`      he died before he ${what.replace(/^he /, "")}, at ${(g.w("tick_count") / 50) | 0}s: ${story.join(", ")}`); throw DIED; } check(what, ok); if (ok) rest(); else { g.shot("stuck"); throw new Error(`the player got no further: ${g.room()} ${g.x()},${g.feet()}, ${g.v("lives")} lives, ${g.v("hearts")} hearts, foe ${g.foe()} ${g.v("foe_x")},${g.v("foe_y")} gone ${g.v("foe_gone")}; ${story.join(", ")}`); } return ok; };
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
        tell(2); for (let i = 0; i < 300 && g.v("lives") && !GOALS.some((q) => readLine(q.say)) && g.room() !== HEART; i++) { m.frames(2); if (i % 40 === 39) { const st = states(g.room(), g.flags()); go("a step aside", (r, x, f) => r !== g.room() || !SPOTS.some((s) => s.room === r && near(s, x, f)) && !blocked(st, x, f)); } }
        const skulls = g.room() === HEART && [12, 13, 14, 15].every((cx) => g.cell(cx, 23).join() === cellBytes(SKULL, 0, 0).join()), line = skulls ? "FACE THE DEAD KING" : GOALS.find((q) => readLine(q.say))?.say, arrow = pointing(); if (!g.v("lives")) break;
        if (!line || arrow < 0) return did(`he is told what to do in ${g.room()} (${line}, ${arrow})`, false);
        if (seen.at(-1) !== line) { seen.push(line); story.push(`${line} (${g.v("lives")}/${g.v("hearts")} ${(g.w("tick_count") / 50) | 0}s)`); tries = 0; if (line === "TAKE THE THRONE") return true; }
        const here = g.room(); been.add(here);
        if (arrow !== ARRIVED) { const key = ["up", "down", "left", "right"][arrow]; let a = go(`out by ${arrow}`, (r, x, f) => r === here && exitsAt(r, x, f).includes(arrow) && !!cross(r, arrow, x, f, g.flags())); for (let i = 0; a && i < 40 && g.room() === here; i++) g.hold([g.v("boon") === TURNED ? AGAINST[key] : key], 2); m.frames(3); if (!a && g.v("lives")) return did(`he can leave ${here} the way the arrow points for ${line}`, false); continue; }
        if (++tries > 25) return did(`he can do as he is told: ${line}`, false);
        const p = PRIZES.find((q) => q.room === here && !has(q.flag) && (!q.when || has(q.when))); if (act[line]) act[line](here); else if (p) get(p); else { const s = SPOTS.find((q) => q.room === here && ["TALK", "PRAY", "HIT", "READ"].includes(q.how) && !(here === "cloister" && q.how === "READ")); if (s) employ(s); }
      }
      if (!g.v("lives")) did("he does all he is told", false); return false;
    };
    if (guided) { check("a stranger who only does what the bottom line and arrows say gets as far as the empty throne", follow()); console.log(`      ${story.join(", ")}; ${been.size} rooms seen`); check("with the whole crown", g.v("pieces") === 15); }
    else {
    go("gate", under); g.hold(["up"], 30); check(`with nothing, the gate stays shut (feet at ${g.feet()})`, g.room() === "barbican" && g.feet() === 64 && !g.v("gate_open"));
    duel("wtower", "EMBER", "the sorcerer of the West Tower goes up in his own fire"); did("takes the silver", get(prize("SILVER"))); visit("smithy", "TALK", "BLADE", "the smith puts it on his blade");
    did("the well heals him", employ(spotOf("wellyard", "READ")) && has("WELL1"));
    const [east, west, noon] = SPOTS.filter((s) => s.room === "stones"); employ(west); for (let i = 0; i < 5 && !has("WOKEN"); i++) for (const s of [east, west, noon]) employ(s); /* a blow at a crow can strike a stone, and he must begin again */ did("wakes the stones, after one wrong try", has("WOKEN")); did("takes the first quarter from the barrow", get(prize("QUARTER1")));
    duel("darkhollow", "REST", "lays five of the dead to rest"); did("takes the second quarter from the graves", get(prize("QUARTER2")));
    did("cuts the thorns", employ(spotOf("thorngate", "HIT")) && has("THORNS")); did("finds the harp", get(prize("HARP")));
    go("barbican", (r) => r === "barbican"); m.frames(74); g.shot("gate-rising"); m.frames(120); check("with both, the gate rises by itself", g.v("gate_open") === 1); g.shot("gate-open");
    did("walks through it into the Great Hall", go("hall", (r) => r === "hall")); visit("feasting", "TALK", "GAVE_HARP", "the minstrel gives him a life for the harp");
    did("finds the ham", get(prize("HAM"))); visit("kitchens", "TALK", "GAVE_HAM", "the cook gives him a fifth heart"); check(`he has five (${g.v("most")})`, g.v("most") === 5);
    duel("library", "RIME", "the sorcerer of the library freezes"); did("takes the candle", get(prize("CANDLE"))); duel("solar", "MIRROR", "the sorcerer of the solar is turned about"); did("takes the book", get(prize("BOOK")));
    for (let i = 0; i < 4 && !has("RUNG"); i++) for (const r of ["chapel", "trophy", "gallery"]) employ(spotOf(r, "HIT")); did("rings the three bells in order", has("RUNG"));
    did("throws the lever", employ(spotOf("guardroom", "HIT")) && has("LEVER")); did("takes the third quarter from the treasury", get(prize("QUARTER3")));
    did("takes the ring from the oubliette", get(prize("RING"))); visit("cloister", "TALK", "VEIL", "the lady gives him her veil for it");
    visit("hollowoak", "TALK", "LIGHT", "the wise man puts light in his sword"); visit("chapelruin", "PRAY", "MANTLE", "Brigid gives him her mantle"); did("walks through the fire to the last quarter", get(prize("QUARTER4"))); check(`the crown is whole (${g.v("pieces")})`, g.v("pieces") === 15); g.shot("whole");
    for (let i = 0; i < 4 && g.v("hearts") < 5 && g.flag("FAVOUR"); i++) employ(spotOf("chapelruin", "PRAY"));
    go("the seat", (r) => r === HEART); did("beats the Barrow King", fightIn(HEART, () => has("KING"), (n, me) => fighter(g, n, me)));
    }
    const told = readLine, before = g.w("score"); let crowned = 0; for (let i = 0; i < 40 && !crowned; i++) { go("throne", (r, x, f) => atHeart(r, x, f)); m.frames(4); crowned = told("THE CROWN IS WHOLE"); } m.frames(140); g.shot("crowned");
    const rooms = been.size; did("is crowned before the throne, for 5000", g.room() === HEART && g.w("score") >= before + 5000 && told("THE CROWN IS WHOLE")); console.log(`      ${story.join(", ")}`);
    console.log(`      on the way: ${fires} flames touched, ${hunts} visits from the stalker, ${(g.w("tick_count") / 50).toFixed(0)}s`);
    check(`${rooms} of ${ROOMS.length} rooms were seen on that road`, rooms > 15);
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
  async journey() { await journey(0); },
  ...Object.fromEntries(Array.from({ length: SEEDS - 1 }, (_, i) => [`journey-${i + 2}`, async () => { try { await journey((i + 1) * 13); console.log("      crowned"); } catch (e) { if (e !== DIED) throw e; } }])),      // dying is allowed; being stuck is not

  ...Object.fromEntries(Array.from({ length: GUIDED }, (_, i) => [`guided-${i + 1}`, async () => { try { await journey(i * 17 + 5, true); console.log("      crowned"); } catch (e) { if (e !== DIED) throw e; } }])),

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
    const g = await start({ calm: false }), { m } = g, stay = [], brief = []; g.gate(1); g.pieces(3); g.flag("BLADE", 1); let n = 0;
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
      const x0 = g.v("foe_x"), score = g.w("score"), hp = g.v("hearts"); if (kind === "BONES") continue; g.hold(["fire"], 6); g.shot(`swing-${kind.toLowerCase()}`); g.m.frames(20);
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
    const inkOf = (rows) => rows.reduce((a, l) => a + [...l].filter((c) => c === "#").length, 0), least = Math.min(...[A.HERO, A.HERO_PASS, A.HERO_STRIDE].map(inkOf));
    const now = () => { let n = 0; const base = f.m.core.FRAME_BUFFER.value + 24 * 160; for (let y = f.v("hero_y"); y < f.v("hero_y") + 24; y++) for (let c = 0; c < 32; c++) { const p = base + y * 96 + 16 + c * 2; if (f.m.mem[p + 1] === 0x47) for (let b = f.m.mem[p]; b; b >>= 1) n += b & 1; } return n; };
    let dips = 0; f.hold(["right"], 40, () => { f.set("foe_stun", 20); if (now() < least - 2) dips++; }); check(`no flicker in 40 finished frames (${dips} dips)`, dips === 0);
  },

  /** Everyone, facing both ways and in every pose, against the drawings: on bare floor, pixel for pixel. */
  async cast() {
    const g = await start(), { m } = g, back = (rows) => rows.map((l) => [...l].reverse().join(""));
    const seen = (x, y, w, h) => Array.from({ length: h }, (_, j) => Array.from({ length: w }, (_, i) => { const px = x + i, py = y + j; return m.peek(0x4000 + ((py & 0xc0) << 5) + ((py & 7) << 8) + ((py & 0x38) << 2) + (px >> 3)) & (0x80 >> (px & 7)) ? "#" : "."; }).join(""));
    const same = (rows, x, y) => seen(x, y, rows[0].length, rows.length).join() === rows.join();
    const looks = { BOAR: [A.BOAR, A.BOAR_TROT], HOUND: [A.HOUND, A.HOUND_RUN], WOLF: [A.HOUND, A.HOUND_RUN], GUARD: [A.GUARD, A.GUARD_STEP], BONES: [A.BONES, A.BONES_STEP], MAGE: [F.MAGE, F.MAGE_CAST], CROW: [A.CROW, A.CROW_FLAP], BAT: [A.BAT, A.BAT_FLAP] }, bad = []; let n = 0;
    g.set("hero_x", 16); g.set("hero_y", 48);
    for (const [k, kind] of KINDS.entries()) for (const left of [1, 0]) for (const pose of [0, 1]) for (const x of [96, 98, 100, 102]) {
      g.set("foe_kind", k); g.set("foe_x", x); g.set("foe_y", 60); g.set("foe_left", left); g.set("foe_step", pose * (k < 6 ? 8 : 4)); g.set("foe_cast", pose ? 5 : 100); g.set("foe_stun", 20); m.frames(6); n++;
      const rows = left ? looks[kind][pose] : back(looks[kind][pose]); if (!same(rows, x, 60 + FOES[kind][1])) bad.push(`${kind} ${left ? "left" : "right"} ${pose} at ${x}`);
    }
    check(`${n} creatures, both ways and at every offset, are as drawn ${bad.slice(0, 4).join("; ")}`, bad.length === 0);
    const poses = [A.HERO, A.HERO_PASS, A.HERO_STRIDE]; g.set("foe_x", 240); g.set("foe_y", 144);
    for (const [key, flip] of [["right", (r) => r], ["left", back]]) {
      g.set("hero_x", key === "right" ? 40 : 200); g.set("hurt", 0); m.frames(4); const found = new Set(); let odd = 0; const step = key === "left" ? 2 : -2;
      g.hold([key], 80, (i) => { g.set("foe_stun", 20); if (i < 6) return; const p = poses.findIndex((r) => same(flip(r), g.x(), g.v("hero_y")) || same(flip(r), g.x() + step, g.v("hero_y"))); if (p < 0) odd++; else found.add(p); });
      m.frames(4); g.hold(["fire"], 6); const x = g.x() - (key === "left" ? 8 : 0); check(`he walks ${key} in ${found.size} poses (${odd} frames unlike any), and swings`, found.size === 3 && odd === 0 && same(flip(A.HERO_SWING), x, g.v("hero_y"))); m.frames(40);
    }
    const hood = []; g.set("hero_x", 16); for (const left of [1, 0]) for (const pose of [0, 1]) { g.set("foe_stun", 30); g.set("stalk_x", 100); g.set("stalk_y", 60); g.set("stalk_left", left); g.set("stalk_rise", 0); g.setw("stalk_hunt", 300); g.set("boon", BLIND); g.set("boon_left", 100); g.set("stalk_step", pose * 8 + 1); g.set("stalk", HERE); m.frames(6); const rows = [A.STALKER, A.STALKER_STEP][pose]; hood.push(same(left ? rows : back(rows), 100, 52)); }
    check(`and so is the stalker (${hood})`, hood.every(Boolean));
    // the Barrow King, twice as wide, and a bolt
    const big = []; g.set("stalk", AWAY); g.setw("stalk_wait", 60000); g.set("boon", 0); g.set("told_king", 1); for (const left of [1, 0]) for (const pose of [0, 1]) for (const x of [96, 98, 100, 102]) { g.set("hero_x", 16); g.set("hero_y", 48); g.set("foe_gone", 0); g.set("foe_kind", 8); g.set("foe_x", x); g.set("foe_y", 64); g.set("foe_left", left); g.set("king_does", 3); g.set("king_left", 200); g.set("king_safe", 0); g.set("foe_step", pose * 8); m.frames(1); for (let i = 0; i < 6; i++) { g.set("foe_step", pose * 8); m.frames(1); } const rows = [F.KING, F.KING_STEP][pose]; if (!same(left ? rows : back(rows), x, 48)) big.push(`${left}${pose} at ${x}`); }
    check(`the King too, both ways and at every offset ${big.slice(0, 4)}`, big.length === 0); g.set("foe_kind", 0); g.set("foe_x", 240); g.set("foe_y", 144); const shots_ = []; for (const dir of [1, 2]) { g.set("foe_stun", 30); g.set("bolt_spell", 0); g.set("bolt_x", 100); g.set("bolt_y", 58); g.set("bolt_dir", dir); g.set("bolt", 1); let ok = false; for (let i = 0; i < 8; i++) { m.frames(1); const rows = dir === 1 ? F.BOLT : back(F.BOLT); ok ||= [-4, 0, 4].some((d) => same(rows, g.v("bolt_x") + d, g.v("bolt_y"))); } shots_.push(ok); g.set("bolt", 0); m.frames(6); } check(`and a bolt, both ways (${shots_})`, shots_.every(Boolean));
    // wings go on the slant, and use the whole room
    const f = await start(); f.enter("orchard"); f.set("foe_kind", KINDS.indexOf("BAT")); f.set("foe_x", 100); f.set("foe_y", 100); f.set("foe_dir", 5); const ys = new Set(); for (let i = 0; i < 300; i++) { f.m.frames(2); f.set("hearts", 4); ys.add(f.v("foe_y")); } check(`a bat crosses on the slant (${ys.size} heights)`, ys.size > 40);
    const born = []; for (let i = 0; i < 24; i++) { f.m.poke(sym.get("seed"), i * 9 + 1); f.enter(i & 1 ? "curtain" : "bailey"); if (["CROW", "BAT"].includes(f.foe())) born.push(f.v("foe_dir")); } check(`and is born to it (${born})`, born.length > 0 && born.every((d) => d & 12));
  },

  /** Each thing a flame can do, and that it is chance which. */
  async flames() {
    const g = await start(), { m } = g, [cx, cy] = WORLD.wtower.flame; g.enter("wtower"); const by = () => { g.set("hero_x", cx * 8 + 18); g.set("hero_y", cy * 8); g.set("foe_x", 240); g.set("foe_y", 48); g.set("foe_stun", 30); };
    const seen = {}; for (let i = 0; i < 80; i++) { g.set("boon", 0); g.light(1); by(); m.frames(8); const b = g.v("boon"); seen[b] = (seen[b] ?? 0) + 1; if (g.lit()) seen.stillLit = 1; }
    check(`80 touches gave ${JSON.stringify(seen)}: all five, more good than ill, and each fire went out`, !seen[0] && !seen.stillLit && [1, 2, 3, 4, 5].every((b) => seen[b] > 2) && seen[1] + seen[2] + seen[3] > seen[4] + seen[5]);
    g.set("boon", SWIFT); g.set("boon_left", 1); g.light(0); by(); m.frames(8); check("a cold one does nothing", g.v("boon") === 0); check(`and is drawn cold (${settled(g).slice(0, 4)})`, settled(g).length === 0);
    const under = (b, keys, n = 50) => { g.set("hero_x", 100); g.set("hero_y", 48); g.set("foe_stun", 30); g.set("boon", b); g.set("boon_left", 200); m.frames(2); const x = g.x(), y = g.feet(); g.hold(keys, n); m.frames(2); return [g.x() - x, g.feet() - y]; };
    const plain = under(0, ["right"]), swift = under(SWIFT, ["right"]), back = under(TURNED, ["right"]), up = under(TURNED, ["up", "left"], 20), root = under(ROOTED, ["right"]);
    check(`plain ${plain}, swift ${swift}, turned about ${back} and ${up}, rooted ${root}`, plain[0] > 40 && Math.abs(swift[0] - plain[0] * 2) <= 4 && back[0] === -plain[0] && up[0] > 10 && up[1] > 4 && root.join() === "0,0");
    g.set("boon", ROOTED); g.set("boon_left", 100); g.hold(["fire"], 6); check("rooted, he can still swing", g.v("swing") > 0); m.frames(30);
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
    g.set("stalk_x", g.x() + 20); const sx = g.v("stalk_x"); g.hold(["fire"], 6); tick(3); check(`the sword does not move it (${sx} to ${g.v("stalk_x")})`, g.v("stalk_x") <= sx); g.shot("stalker");
    tick(40); check(`caught, he loses one heart and it goes (${g.v("hearts")})`, g.v("hearts") === 3 && g.v("stalk") === AWAY); check(`for a while: ${g.w("stalk_wait") / 25}s`, g.w("stalk_wait") > 300);
    // a man who keeps walking is not caught: 240 pixels at three steps to its two
    g.set("hurt", 0); g.set("hearts", 4); g.set("hero_x", 60); g.set("hero_y", 48); g.set("stalk", HERE); g.set("stalk_rise", 0); g.setw("stalk_hunt", 375); g.set("stalk_x", 30); g.set("stalk_y", 56);
    const gap = near(); m.core.keyDown(...KEY.right); tick(80); m.core.keyUp(...KEY.right); check(`he outruns it (${gap} apart, then ${near()})`, near() > gap + 30 && g.v("hearts") === 4);
    // through a door, and after him
    g.set("hero_x", 236); m.core.keyDown(...KEY.right); let i = 0; const r0 = g.room(); while (g.room() === r0 && i++ < 40) m.frames(1); m.frames(80); m.core.keyUp(...KEY.right);
    check("he leaves by a door and it follows", g.room() !== r0 && g.v("stalk") === FOLLOWS); i = 0; while (g.v("stalk") !== HERE && i++ < 300) { m.frames(1); g.set("hearts", 4); } check(`coming in where he did, ${(i / 50).toFixed(1)}s behind (${g.v("stalk_x")},${g.v("stalk_y")})`, i < 200 && g.v("stalk_x") === g.v("entry_x") && g.v("stalk_y") === g.v("entry_y") + 8);
    g.setw("stalk_hunt", 40); g.set("boon", BLIND); g.set("boon_left", 200); const at = `${g.v("stalk_x")},${g.v("stalk_y")}`; m.frames(60); check("blind, it stands", g.v("stalk") === HERE && `${g.v("stalk_x")},${g.v("stalk_y")}` === at); m.frames(60); check("and in the end loses interest", g.v("stalk") === AWAY);
    const bad = settled(g); check(`leaving the room as it was (${bad.length}) ${bad.slice(0, 5)}`, bad.length === 0);
  },

  /** Which creature, and where: chance, but never in stone or on top of him. */
  async creatures() {
    const g = await start(), met = {}, home = {}; let stone = 0, close = 0, tries = 0; g.gate(1);
    for (const r of ROOMS) for (let i = 0; i < 12; i++) {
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
    const pages = new Map(), reads = (say) => { if (!pages.has(say)) pages.set(say, quietly(() => { const s = new Screen(); wrap(say).forEach((row, j) => A.text(s, 1, 1 + j, row, YEL)); return s; })); const s = pages.get(say); for (let cy = 1; cy < 5; cy++) for (let cx = 1; cx < 31; cx++) if (cellBytes(s, cx, cy).join() !== g.cell(cx, cy).join()) return false; return true; };
    for (const s of SPOTS) for (const [i, q] of s.rules.entries()) {
      const up = new Set(["ALWAYS", ...(s.room === "kings" ? ["QUARTER4"] : [])]); for (const f of [q.need, q.also]) if (f) up.add(f); if (BARRIERS[s.room] && s.how !== "BURN" && s.room !== "thorngate") up.add(BARRIERS[s.room].flag);
      if (q.lack === "GAVE_CANDLE" || q.need === "MANTLE") up.add("MANTLE"); if (q.lack && q.need === "CANDLE") up.delete("MANTLE"); for (const f of s.rules.slice(0, i)) if (f.lack && f.lack !== q.need && ruleOf(s, up) !== q) up.add(f.lack);
      const name = `${s.how} ${s.room} ${i}`; if (ruleOf(s, up) !== q) { wrong.push(`${name}: cannot be set up (${[...up]})`); continue; }
      for (const f of FLAGS) g.flag(f, up.has(f) ? 1 : 0); if (up.has("FAVOUR")) g.flag("FAVOUR", 2); g.set("boon", 0); g.set("gate_open", 1); g.enter(s.room); g.calm(); g.light(0);
      const st = states(s.room, up), at = []; for (let f = 52; f <= 144; f += 2) for (let x = 0; x <= 240; x += 2) if (near(s, x, f) && !blocked(st, x, f) && !exitsAt(s.room, x, f).length && !SPOTS.some((o) => o !== s && o.room === s.room && near(o, x, f))) at.push([x, f]);
      if (!at.length) { wrong.push(`${name}: nowhere to stand`); continue; } const [x, f] = at[at.length >> 1];
      g.set("hearts", 2); g.set("most", 4); g.set("lives", 2); g.set("foe_gone", 255); g.set("grace", 0); g.set("hurt", 0); const quiet = () => g.set("sfx_kind", 0); if (s.how === "BURN") quiet(); g.set("hero_x", x); g.set("hero_y", f - 8); m.frames(6);
      const fav = g.flag("FAVOUR"), sounds = new Set(), life = g.v("lives"); if (s.how !== "BURN") quiet(); rules++;
      if (["TALK", "READ", "PRAY"].includes(s.how)) { const line = compare(g, false).filter((c) => +c.split(",")[1] === 23); if (line.length) wrong.push(`${name}: no hint to press 0`); }
      if (s.how === "BURN") m.frames(6); else g.hold(["fire"], 8, () => sounds.add(g.v("sfx_kind"))); m.frames(6); sounds.add(g.v("sfx_kind")); const shut = q.act === "UNSET";
      if (q.say) { m.frames(8); said++; const n = g.w("loops"); if (!reads(q.say)) wrong.push(`${name}: the words are not on the screen`); g.shot(`say-${s.room}-${i}`); m.frames(20); if (g.w("loops") !== n) wrong.push(`${name}: the world did not wait`); g.tap(); m.frames(8); if (g.w("loops") === n) wrong.push(`${name}: it did not go on`); }
      if (!shut) { for (const n of q.set ?? []) if (!g.flag(n)) wrong.push(`${name}: ${n} not set`); } else if (g.flag(q.set[0]) || g.flag(FLAGS[FLAGS.indexOf(q.set[0]) + 1])) wrong.push(`${name}: not reset`);
      if (q.sound && ![...sounds].some((k) => SOUNDS[k]?.replace(/\d$/, "") === q.sound.replace(/\d$/, ""))) wrong.push(`${name}: sounded like ${[...sounds].map((k) => SOUNDS[k])}, not ${q.sound}`);
      if (g.flag("FAVOUR") - fav !== (q.favour ?? 0)) wrong.push(`${name}: favour went by ${g.flag("FAVOUR") - fav}`);
      const h = g.v("hearts"), did = { HEAL: h === 4, HEART: h === 5 && g.v("most") === 5, LIFE: g.v("lives") === life + 1, CROWS: g.w("stalk_wait") > 4000, SHIELD: g.v("boon") === WARD, DRUNK: g.v("boon") === TURNED, UNSET: true }[q.act] ?? (s.how === "BURN" && !q.need ? h === 1 : h === 2); if (!did) wrong.push(`${name}: ${q.act ?? "nothing asked"}, yet ${h} hearts, ${g.v("lives")} lives, boon ${g.v("boon")}`);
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
      let k = 0; while (!g.v("bolt") && k++ < 20) m.frames(1); while (g.v("bolt") && g.v("bolt_x") - g.x() > 36) m.frames(1); g.hold(["fire"], 6); k = 0; while (!g.v("foe_gone") && k++ < 100) m.frames(1); m.frames(6);
      check(`${room}: he is at home (${home}); his own spell, batted back, is the end of him, and the gods notice`, home && g.v("foe_gone") === 255 && g.flag(SPELLS[s]) === 1 && g.flag("FAVOUR") === Math.min(5, fav + 1) && g.v("hearts") === 4 && (!prize || (!had && cell())));
      const bad = settled(g); g.enter("hall"); g.enter(room); check(`${room}: he leaves no mark (${bad.length}) ${bad.slice(0, 4)}, and does not come back`, bad.length === 0 && !(g.foe() === "MAGE" && g.v("foe_spell") === s && !g.v("foe_gone") && LAIRS[room] && !g.flag(SPELLS[s])));
    }
    // one who is only passing through another's lair is not that lair's, nor any other's
    const p = await start(); p.gate(1); p.flag("EMBER", 0); p.enter("solar"); p.flag("MIRROR", 1); p.set("foe_kind", MAGE); p.set("foe_spell", 1); p.set("foe_gone", 0); p.set("foe_stun", 0); p.set("hero_x", 60); p.set("hero_y", 48); p.set("foe_x", 120); p.set("foe_y", 56); p.set("bolt_spell", 4); p.set("bolt_x", 80); p.set("bolt_y", 58); p.set("bolt_dir", 2); p.set("bolt", 2); for (let i = 0; i < 40 && !p.v("foe_gone"); i++) p.m.frames(1); check("a stray sorcerer beaten in another's lair frees nobody's prize", p.v("foe_gone") === 255 && !p.flag("RIME") && !p.flag("EMBER") && !p.flag("HOLLOW"));
    // the wise man's gift: a swing throws light
    const l = await start(); l.flag("LIGHT", 1); l.set("hero_x", 60); l.set("hero_y", 48); l.set("hero_left", 0); l.set("foe_kind", 0); l.set("foe_gone", 0); l.set("foe_x", 160); l.set("foe_y", 56); l.set("foe_stun", 0); l.set("grace", 60); let hit = 0; l.hold(["fire"], 6); l.shot("light"); for (let i = 0; i < 60; i++) { l.m.frames(1); if (l.v("foe_stun")) hit = 1; } check("light from the blade shoves what the blade cannot reach", hit === 1);
  },

  /** The dead: iron goes through them, silver lays them down, and five make an end of it. */
  async undead() {
    const g = await start(), { m } = g; g.enter("darkhollow"); check(`the graveyard is theirs (${g.foe()})`, g.foe() === "BONES");
    const strike = () => { g.calm(); g.set("boon", 0); g.set("hearts", 4); g.set("hurt", 0); g.set("grace", 0); g.set("swing", 0); g.set("hero_x", 60); g.set("hero_y", 48); g.set("hero_left", 0); g.set("foe_x", 82); g.set("foe_y", 56); g.set("foe_stun", 0); m.frames(3); g.tap(); };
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
function settledByWaiting(g) { let b; for (let i = 0; i < 20; i++) { b = compare(g); if (!b.length) return b; g.m.frames(5); } return b; }

if (args.length) {
  for (const p of args) { if (!PARTS[p]) throw new Error(`parts are ${Object.keys(PARTS).join(" ")}`); await PARTS[p](); }
} else {
  const run = (p) => new Promise((done) => { let out = ""; const c = spawn(process.execPath, [import.meta.filename, p, ...(shots ? ["--shots", shots] : [])], { timeout: 110000 }); c.stdout.on("data", (d) => (out += d)); c.stderr.on("data", (d) => (out += d)); c.on("close", (code) => { console.log(`-- ${p}\n${out.trimEnd()}`); if (code) failed++; done(); }); });
  const todo = Object.keys(PARTS); await Promise.all(Array.from({ length: 6 }, async () => { while (todo.length) await run(todo.shift()); }));
  console.log(failed ? `${failed} parts failed` : "all passed");
}
process.exit(failed ? 1 : 0);
