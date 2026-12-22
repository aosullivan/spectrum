// BARROWKEEP acceptance, headless: the rooms are the mockups, and the world plays.
//   node scripts/verify-barrowkeep.mjs [--shots dir] [part ...]
// With no part named, every part runs at once, each in its own process.
import { spawn } from "node:child_process";
import { readFileSync } from "node:fs";
import path from "node:path";
import { boot, symbols } from "./spectrum-harness.mjs";
import { bareRoom, cellBytes, attrOf } from "./barrowkeep-v4/export.mjs";
import * as A from "./barrowkeep-v4/art.mjs";
import { YEL, BR } from "./barrowkeep-v4/screen.mjs";
import { WORLD } from "./barrowkeep-v4/highkeep.mjs";
import { ROOMS, NORTH, SOUTH, WEST, EAST, KEEP, SOLID, states, blocked, cross, exitsAt, flood, check as checkWorld } from "./barrowkeep-v4/world.mjs";

const ROOT = path.resolve(import.meta.dirname, "..");
const args = process.argv.slice(2), si = args.indexOf("--shots"), shots = si < 0 ? null : args.splice(si, 2)[1];
const sym = symbols(path.join(ROOT, "build", "barrowkeep.map"));
let failed = 0;
const check = (label, pass) => { console.log(`${pass ? "PASS" : "FAIL"}  ${label}`); if (!pass) failed++; };
const quietly = (f) => { const l = console.log; console.log = () => {}; try { return f(); } finally { console.log = l; } };

// Half-rows of the Spectrum matrix, as the emulator numbers them.
const KEY = { left: [3, 0x10], down: [4, 0x10], up: [4, 0x08], right: [4, 0x04], fire: [4, 0x01] };
const PIECE = { bailey: 1, curtain2: 2, hall: 4, undercroft: 8 };
const FOES = { BOAR: [16, 0], HOUND: [16, 0], GUARD: [24, -8], CROW: [10, 3], BAT: [9, 3] };      // height, and top against its box

/** A booted game with the handles the tests want. */
async function start({ playing = true } = {}) {
  const m = await boot(path.join(ROOT, "public", "barrowkeep.sna"));
  const at = (n) => { const a = sym.get(n); if (!a) throw new Error(`no symbol ${n}`); return a; };
  const g = {
    m, v: (n) => m.peek(at(n)), w: (n) => m.peekWord(at(n)), set: (n, x) => m.poke(at(n), x),
    hold(keys, frames, each) { for (const k of keys) m.core.keyDown(...KEY[k]); for (let i = 0; i < frames; i++) { m.frames(1); each?.(i); } for (const k of keys) m.core.keyUp(...KEY[k]); },
    room: () => ROOMS[g.v("room_id")], x: () => g.v("hero_x"), feet: () => g.v("hero_y") + 8,
    shot: (n) => shots && m.screenPng(path.join(shots, `${n}.png`), 3),
    cell: (cx, cy) => { const b = []; for (let j = 0; j < 8; j++) b.push(m.peek(0x4000 + ((cy & 0x18) << 8) + ((cy & 7) << 5) + cx + (j << 8))); return b; },
    /** Put him at the edge of a room and push, so the next room is really entered. */
    push(from, way, x, feet) {
      const idle = g.w("loops"); for (let k = 0; k < 60 && g.w("loops") === idle; k++) m.frames(1);     // never poke a room half loaded
      g.set("swing", 0); g.set("room_id", ROOMS.indexOf(from)); g.set("hero_x", x); g.set("hero_y", feet - 8);
      m.core.keyDown(...KEY[["up", "down", "left", "right"][way]]);
      let i = 0; while (g.room() === from && i++ < 12) m.frames(1);
      const n = g.w("loops");                    // no step is finished until the new room is up
      m.core.keyUp(...KEY[["up", "down", "left", "right"][way]]);
      while (g.w("loops") === n && i++ < 60) m.frames(1);
      return i;
    },
    enter(name) { const l = LINKS.find((k) => k[4].room === name); g.push(...l); },
  };
  m.frames(40);
  if (playing) { g.hold(["fire"], 10); m.frames(40); }
  return g;
}
const LINKS = flood(true).links;

/** The mockup of a room as it should stand now. */
const drawn = new Map();
function want(name, pieces, gate) {
  const key = `${name}/${pieces}/${gate}`; if (drawn.has(key)) return drawn.get(key);
  return quietly(() => {
    const s = bareRoom(name === "barbican" && gate ? "barbicanOpen" : name), gold = (i, x, y) => { s.clearCells(x, y, 1, 2); s.stamp(x * 8, y * 8, A.CROWN.map((r) => r.slice(i * 8, i * 8 + 8)), YEL | BR); };
    if (PIECE[name] && !(pieces & PIECE[name])) { const [cx, cy] = WORLD[name].piece; s.sprite(cx, cy, A.SHARD, YEL | BR); }
    if (name === "barbican") for (const i of [0, 1]) if (pieces & (1 << i)) gold(i, 15 + i, 0);
    const p = bareRoom("bailey"); for (let y = 160; y < 192; y++) for (let x = 0; x < 256; x++) s.p[y * 256 + x] = y < 184 ? p.get(x, y) : 0;
    A.text(s, 16 - (WORLD[name].title.length >> 1), 23, WORLD[name].title, YEL);
    for (let i = 0; i < 4; i++) if (pieces & (1 << i)) gold(i, 14 + i, 21);
    if (s.finish(name)) throw new Error(`${key}: the picture to compare with is itself wrong`);
    drawn.set(key, s); return s;
  });
}
/** Cells that differ from the mockup. Those under the cast, and the hearts, lives and score, are left out. */
function compare(g, crown = true) {
  const s = want(g.room(), g.v("pieces"), g.v("gate_open")), skip = new Set(), box = (x, y, w, h) => { for (let cy = y >> 3; cy <= (y + h - 1) >> 3; cy++) for (let cx = Math.max(0, x >> 3); cx <= Math.min(31, (x + w + 1) >> 3); cx++) skip.add(cy * 32 + cx); };
  box(g.x() - 8, g.v("hero_y"), 32, 24); const [high, top] = FOES[WORLD[g.room()].foe[0]]; box(g.v("foe_x"), g.v("foe_y") + top, 16, high);
  const bad = [];
  for (let cy = 0; cy < 24; cy++) for (let cx = 0; cx < 32; cx++) {
    if (skip.has(cy * 32 + cx) || (cy === 21 && (cx < 9 || cx > 23)) || (!crown && cy > 20 && cy < 23)) continue;
    const a = cellBytes(s, cx, cy), b = g.cell(cx, cy);
    if (a.join() !== b.join() || (a.some(Boolean) && g.m.peek(0x5800 + cy * 32 + cx) !== attrOf(s.attr[cy * 32 + cx]))) bad.push(`${cx},${cy}`);
  }
  return bad;
}
/** Let the picture settle with the creature stood still, then compare. The crown in the
 *  panel is left out: tests that hand him pieces do not redraw it. */
const settled = (g) => { g.set("foe_stun", 24); g.m.frames(6); return compare(g, false); };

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
    check(`all ${phrases.length} phrases are 32 units long`, phrases.length === 12 && phrases.every((p) => p.reduce((a, [, l]) => a + l, 0) === 32));
    // Call with the first frame of the song already played, so listening begins at the second.
    function listen(b, name, seconds) {
      const score = songOf(name).flatMap((p) => phrases[p]).flatMap(([n, l]) => Array(l * 9).fill(n));
      let wrong = 0, quiet = 0, loud = 0;
      for (let i = 1; i <= seconds * 50; i++) { b.m.frames(1); if (b.v("lead_note") !== score[i % score.length]) wrong++; const l = b.m.audioRms(); if (l < 0.002) quiet++; loud = Math.max(loud, l); }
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
  },

  /** The whole game by keyboard alone: nothing here is poked. */
  async journey() {
    const g = await start(), { m } = g, been = new Set(["curtain"]); let bad = compare(g), pictures = [], slowest = 0;
    check(`starts at the Curtain Wall, holding nothing (${bad.length} cells differ) ${bad.slice(0, 6)}`, g.room() === "curtain" && g.v("pieces") === 0 && bad.length === 0); g.shot("curtain");
    // Shortest way on foot to anywhere `done` likes, replanned whenever he is not where the plan says.
    const plan = (done) => {
      const gate = !!g.v("gate_open"), st = {}, key = (r, x, f) => `${r}/${x}/${f}`, from = [g.room(), g.x(), g.feet()], prev = new Map([[key(...from), null]]), q = [from];
      for (let i = 0; i < q.length; i++) {
        const [r, x, f] = q[i]; if (done(r, x, f)) { const p = []; for (let k = key(r, x, f); prev.get(k); k = prev.get(k)[0]) p.push(prev.get(k)[1]); return p.reverse(); }
        st[r] ??= states(r, gate); const out = exitsAt(r, x, f), next = [];
        for (const [way, k, dx, dy] of [[NORTH, "up", 0, -2], [SOUTH, "down", 0, 2], [WEST, "left", -2, 0], [EAST, "right", 2, 0]])
          if (out.includes(way)) { const a = cross(r, way, x, f, gate); if (a) next.push([k, a.room, a.x, a.feet]); } else if (!blocked(st[r], x + dx, f + dy)) next.push([k, r, x + dx, f + dy]);
        for (const [k, ...n] of next) if (!prev.has(key(...n))) { prev.set(key(...n), [key(r, x, f), k]); q.push(n); }
      }
      return null;
    };
    const go = (label, done) => {
      for (let tries = 0; tries < 4000; tries++) {
        if (done(g.room(), g.x(), g.feet())) return true;
        const p = plan(done); if (!p) return false;
        let run = 1; while (run < p.length && p[run] === p[0] && run < 12) run++;
        const r0 = g.room(), l0 = g.w("loops"); m.core.keyDown(...KEY[p[0]]);
        let f = 0; while (g.w("loops") - l0 < run && g.room() === r0 && f++ < 60) m.frames(1);
        m.core.keyUp(...KEY[p[0]]);
        if (g.room() !== r0) { const l = g.w("loops"); let t = 0; while (g.w("loops") === l && t++ < 60) m.frames(1); slowest = Math.max(slowest, t); m.frames(2); const b = compare(g); pictures.push([g.room(), b.length, b.slice(0, 5)]); if (!been.has(g.room())) { been.add(g.room()); g.shot(g.room()); } }
        else m.frames(1);
        if (!g.v("lives")) return false;
      }
      return false;
    };
    const near = (name) => (r, x, f) => { const [cx, cy] = WORLD[name].piece; return r === name && Math.abs(x - cx * 8) < 14 && f <= cy * 8 + 7 && f + 16 > cy * 8; };
    const under = (r, x, f) => r === "barbican" && f === 64 && x >= 112 && x <= 128;
    go("gate", under); g.hold(["up"], 30);
    check(`with nothing, the gate stays shut (feet at ${g.feet()})`, g.room() === "barbican" && g.feet() === 64 && !g.v("gate_open"));
    go("bailey", near("bailey")); m.frames(6); check(`takes the piece in the bailey (${g.v("pieces")})`, g.v("pieces") === 1);
    go("gate", under); m.frames(150); g.hold(["up"], 30);
    check("with one piece, the gate still stays shut", !g.v("gate_open") && g.feet() === 64); g.shot("gate-one");
    go("curtain2", near("curtain2")); m.frames(6); check(`takes the piece in the second curtain wall (${g.v("pieces")})`, g.v("pieces") === 3);
    go("barbican", (r) => r === "barbican"); m.frames(74); g.shot("gate-rising"); m.frames(120);
    check("with both, the gate rises by itself", g.v("gate_open") === 1); bad = settledByWaiting(g); check(`and the raised gate is the mockup's (${bad.length} differ) ${bad.slice(0, 6)}`, bad.length === 0); g.shot("gate-open");
    check("walks through it into the Great Hall", go("hall", (r) => r === "hall"));
    go("hall piece", near("hall")); m.frames(6); check(`takes the piece in the hall (${g.v("pieces")})`, g.v("pieces") === 7);
    go("undercroft", (r) => r === "undercroft"); go("back up", (r) => r === "barbican"); check("the gate is still open from the inside", g.v("gate_open") === 1 && compare(g).length === 0);
    go("undercroft piece", near("undercroft")); m.frames(8); check(`the fourth piece makes it whole (${g.v("pieces")}), with ${g.v("lives")} lives and ${g.v("hearts")} hearts left`, g.v("pieces") === 15); g.shot("whole");
    check(`every room was walked into: ${[...been].join(", ")}`, been.size === ROOMS.length);
    const off = pictures.filter((p) => p[1]); check(`each of ${pictures.length} arrivals matched its mockup, panel and all ${off.length ? JSON.stringify(off.slice(0, 3)) : ""}`, off.length === 0);
    check(`a change of room takes ${slowest} frames at most`, slowest <= 20);
    m.frames(110); g.hold(["fire"], 8); m.frames(10); check("then back to the title", g.v("on_title") === 1);
    g.hold(["fire"], 8); m.frames(60); check("and a new game starts empty-handed", g.v("pieces") === 0 && !g.v("gate_open") && g.room() === "curtain" && g.v("hearts") === 4);
  },

  /** Every way out of every room, from many places along it, against the model the builder checked. */
  async exits() {
    const { problems } = checkWorld(); check(`the world joins up on paper ${problems.slice(0, 3)}`, problems.length === 0);
    const g = await start(); g.set("gate_open", 1); g.set("lives", 3);
    const groups = new Map(); for (const l of LINKS) { const k = `${l[0]}/${l[1]}`; groups.set(k, [...(groups.get(k) ?? []), l]); }
    let wrong = [], tried = 0;
    for (const ls of groups.values()) { const step = Math.max(1, Math.floor(ls.length / 10)); for (let i = 0; i < ls.length; i += step) { const [r, way, x, f, a] = ls[i]; g.set("hearts", 4); g.push(r, way, x, f); tried++; if (g.room() !== a.room || Math.abs(g.x() - a.x) + Math.abs(g.feet() - a.feet) > 2) wrong.push(`${r} ${way} ${x},${f}: ${g.room()} ${g.x()},${g.feet()} not ${a.room} ${a.x},${a.feet}`); } }
    check(`${tried} crossings by ${groups.size} exits land where they should ${wrong.slice(0, 3).join("; ")}`, wrong.length === 0 && groups.size === ROOMS.reduce((n, r) => n + WORLD[r].exits.filter(Boolean).length, 0));
  },

  async gate() {
    for (const [held, opens] of [[0, 0], [1, 0], [2, 0], [4, 0], [12, 0], [13, 0], [14, 0], [3, 1]]) {
      const g = await start(); g.set("pieces", held); g.enter("barbican"); g.set("hearts", 4); g.m.frames(200);
      check(`gate with pieces ${held.toString(2).padStart(4, "0")}: ${opens ? "opens" : "stays shut"}`, g.v("gate_open") === opens);
    }
    // stand in the way while it rises: no part of him may be left behind
    const g = await start(); g.set("pieces", 3); g.enter("barbican"); g.set("hero_x", 120); g.set("hero_y", 56); g.set("foe_x", 16);
    for (let i = 0; i < 200; i++) { g.set("foe_stun", 24); g.m.frames(1); } g.hold(["down"], 40); const bad = settled(g);
    check(`a man under the rising gate leaves no mark on it (${bad.length}) ${bad.slice(0, 6)}`, g.v("gate_open") === 1 && bad.length === 0);
  },

  /** A long seeded ramble in each room: feet, creatures, speed, and the picture healing. */
  ...Object.fromEntries(ROOMS.map((name) => [`soak-${name}`, async () => {
    const g = await start(), inside = name === "hall" || name === "undercroft"; g.set("pieces", inside ? 3 : 0); g.set("gate_open", inside ? 1 : 0);
    if (name !== "curtain") g.enter(name); g.set("hearts", 4);
    let r = 777 + ROOMS.indexOf(name); const rand = (n) => ((r = (r * 1103515245 + 12345) & 0x7fffffff) >> 12) % n;
    let feet = 0, foe = 0, frames = 0, rooms = new Set(), spots = new Set(), foeX = new Set(); const flies = (n) => ["CROW", "BAT"].includes(WORLD[n].foe[0]);
    const st = Object.fromEntries(ROOMS.flatMap((n) => [[`${n}0`, states(n)], [`${n}1`, states(n, true)]])), late0 = g.w("late"), loops0 = g.w("loops"); let crossings = 0, last = g.room(), arriving = null;
    const watch = () => {
      const now = g.room(), s = st[now + (g.v("gate_open") ? 1 : 0)]; if (now !== last) { crossings++; last = now; arriving = g.w("loops"); }
      if (arriving !== null) { if (g.w("loops") === arriving) return; arriving = null; }
      rooms.add(now); if (now === name) spots.add(`${g.x() >> 4},${g.feet() >> 4}`);
      if (blocked(s, g.x(), g.feet())) feet++;
      const fx = g.v("foe_x"), fy = g.v("foe_y"); if (now === name) foeX.add(fx >> 4);
      if (fx > 240 || fy < 48 || fy > 144 || (!flies(now) && blocked(s.map((c) => (c === KEEP ? SOLID : c)), fx, fy))) foe++;
      if (g.v("hearts") < 4) g.set("hearts", 4);
    };
    while (frames < 3000) {
      if (g.room() !== name) { g.enter(name); g.set("hearts", 4); last = g.room(); }                 // wandered out: back to the room under test
      const ks = [["left"], ["right"], ["up"], ["down"], ["left", "up"], ["right", "down"], ["right", "up"], ["left", "down"], ["fire"]][rand(9)], n = 10 + rand(50); g.hold(ks, n, watch); frames += n;
    }
    const steps = g.w("loops") - loops0, late = g.w("late") - late0; if (g.room() !== name) g.enter(name); const bad = settled(g);
    check(`${name.padEnd(10)} feet never in stone (${feet}), creature never out of place (${foe}); ${spots.size} squares trodden, ${foeX.size} columns roamed, ${crossings} crossings`, feet === 0 && foe === 0 && spots.size > 15 && foeX.size > 2);
    check(`${name.padEnd(10)} keeps 25 steps a second (${late} of ${steps} late) and heals (${bad.length} differ) ${bad.slice(0, 5)}`, late < steps * 0.01 && bad.length === 0);
  }])),

  async combat() {
    for (const name of ROOMS) {
      const g = await start(); g.set("pieces", 3); g.set("gate_open", 1); if (name !== "curtain") g.enter(name);
      const y = name === "barbican" ? 72 : 56, kind = WORLD[name].foe[0]; g.set("hero_x", 72); g.set("hero_y", y - 8); g.set("hero_left", 0); g.set("foe_x", 92); g.set("foe_y", y); g.set("grace", 0); g.set("hurt", 0); g.set("foe_stun", 0); g.set("swing", 0); g.m.frames(2);
      const x0 = g.v("foe_x"), score = g.w("score"), hp = g.v("hearts"); g.hold(["fire"], 6); g.shot(`swing-${name}`); g.m.frames(20);
      check(`${kind.toLowerCase().padEnd(5)} is shoved (${x0} -> ${g.v("foe_x")}), scores 10, and does no harm`, g.v("foe_x") >= x0 + 20 && g.w("score") === score + 10 && g.v("hearts") === hp);
      g.m.frames(60); const p = `${g.v("foe_x")},${g.v("foe_y")}`; let moved = 0; for (let i = 0; i < 100; i++) { g.m.frames(1); if (`${g.v("foe_x")},${g.v("foe_y")}` !== p) moved = 1; } check(`${kind.toLowerCase().padEnd(5)} gets up and goes on`, moved === 1 && g.v("foe_stun") === 0);
    }
    const g = await start(), touch = () => { g.set("hurt", 0); g.set("grace", 0); g.set("foe_stun", 0); g.set("foe_x", g.x()); g.set("foe_y", g.feet()); g.m.frames(6); };
    g.set("hearts", 4); touch(); check(`a touch costs one heart (${g.v("hearts")})`, g.v("hearts") === 3); g.m.frames(40); check("and not another while he is reeling", g.v("hearts") === 3);
    g.enter("bailey"); const ex = g.v("entry_x"), ey = g.v("entry_y"); g.hold(["right"], 60); g.set("hearts", 1); touch();
    check(`the last heart costs a life and puts him back where he came in, same room (${g.room()} ${g.x()},${g.v("hero_y")})`, g.v("lives") === 2 && g.v("hearts") === 4 && g.room() === "bailey" && g.x() === ex && g.v("hero_y") === ey);
    const bad = settled(g); check(`leaving no ghost (${bad.length}) ${bad.slice(0, 5)}`, bad.length === 0);
    g.set("lives", 1); g.set("hearts", 1); touch(); g.m.frames(60); check("the last life returns to the title", g.v("on_title") === 1);
    // his ink never drops out of a finished frame
    const f = await start(); f.set("hero_x", 100); f.set("hero_y", 48); f.set("foe_x", 210); f.set("foe_y", 56); f.set("hurt", 0); f.m.frames(6);
    const inkOf = (rows) => rows.reduce((a, l) => a + [...l].filter((c) => c === "#").length, 0), least = Math.min(...[A.HERO, A.HERO_PASS, A.HERO_STRIDE].map(inkOf));
    const now = () => { let n = 0; const base = f.m.core.FRAME_BUFFER.value + 24 * 160; for (let y = f.v("hero_y"); y < f.v("hero_y") + 24; y++) for (let c = 0; c < 32; c++) { const p = base + y * 96 + 16 + c * 2; if (f.m.mem[p + 1] === 0x47) for (let b = f.m.mem[p]; b; b >>= 1) n += b & 1; } return n; };
    let dips = 0; f.hold(["right"], 40, () => { f.set("foe_stun", 20); if (now() < least - 2) dips++; }); check(`no flicker in 40 finished frames (${dips} dips)`, dips === 0);
  },

  async memory() {
    const g = await start(); g.set("pieces", 3); g.set("gate_open", 1);
    for (const l of LINKS.filter((_, i) => i % 60 === 0)) { g.push(...l); g.hold(["fire"], 10); }
    let low = 0xf800; while (low < 0xff56 && g.m.peek(low) === 0) low++;
    check(`stack reaches down to 0x${low.toString(16)}, ${low - 0xf800} bytes clear of the buffers`, low - 0xf800 > 256);
    const isr = g.m.peek(0xd1d1) === 0xc3 && Array.from({ length: 257 }, (_, i) => g.m.peek(0xd000 + i)).every((b) => b === 0xd1); check("interrupt table untouched after all that", isr);
  },
};
/** As `settled`, for the run where nothing may be poked. */
function settledByWaiting(g) { let b; for (let i = 0; i < 20; i++) { b = compare(g); if (!b.length) return b; g.m.frames(5); } return b; }

if (args.length) {
  for (const p of args) { if (!PARTS[p]) throw new Error(`parts are ${Object.keys(PARTS).join(" ")}`); await PARTS[p](); }
} else {
  const run = (p) => new Promise((done) => { let out = ""; const c = spawn(process.execPath, [import.meta.filename, p, ...(shots ? ["--shots", shots] : [])], { timeout: 110000 }); c.stdout.on("data", (d) => (out += d)); c.stderr.on("data", (d) => (out += d)); c.on("close", (code) => { console.log(`-- ${p}\n${out.trimEnd()}`); if (code) failed++; done(); }); });
  const todo = Object.keys(PARTS); await Promise.all(Array.from({ length: 5 }, async () => { while (todo.length) await run(todo.shift()); }));
  console.log(failed ? `${failed} parts failed` : "all passed");
}
process.exit(failed ? 1 : 0);
