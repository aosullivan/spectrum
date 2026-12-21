// Milestone 2 acceptance, headless: the room is the mockup, and it plays.
//   node scripts/verify-barrowkeep.mjs [dir for screenshots]
import { readFileSync } from "node:fs";
import path from "node:path";
import { boot, symbols } from "./spectrum-harness.mjs";
import { bareRoom, cellBytes, attrOf } from "./barrowkeep-v4/export.mjs";
import * as A from "./barrowkeep-v4/art.mjs";
import { YEL, BR } from "./barrowkeep-v4/screen.mjs";
import { maps, CURTAIN } from "./barrowkeep-v4/highkeep.mjs";

const ROOT = path.resolve(import.meta.dirname, ".."), shots = process.argv[2];
const sym = symbols(path.join(ROOT, "build", "barrowkeep.map"));
let failed = 0;
const check = (label, pass) => { console.log(`${pass ? "PASS" : "FAIL"}  ${label}`); if (!pass) failed++; };

// Half-rows of the Spectrum matrix, as the emulator numbers them.
const KEY = { left: [3, 0x10], down: [4, 0x10], up: [4, 0x08], right: [4, 0x04], fire: [4, 0x01] };

const m = await boot(path.join(ROOT, "public", "barrowkeep.sna"));
const v = (n) => { const a = sym.get(n); if (!a) throw new Error(`no symbol ${n}`); return m.peek(a); };
const w = (n) => m.peekWord(sym.get(n));
const set = (n, x) => m.poke(sym.get(n), x);
const hold = (keys, frames, each) => { for (const k of keys) m.core.keyDown(...KEY[k]); for (let i = 0; i < frames; i++) { m.frames(1); each?.(i); } for (const k of keys) m.core.keyUp(...KEY[k]); };
const shot = (n) => shots && m.screenPng(path.join(shots, `${n}.png`), 3);
const cellAt = (cx, cy) => { const b = []; for (let j = 0; j < 8; j++) b.push(m.peek(0x4000 + ((cy & 0x18) << 8) + ((cy & 7) << 5) + cx + (j << 8))); return b; };

// ---- sound and boot (carried over from milestone 1) ----
m.frames(40);
let t0 = w("tick_count");
m.frames(100);
check(`interrupt runs at 50Hz (${w("tick_count") - t0} in 100 frames)`, Math.abs(w("tick_count") - t0 - 100) <= 1);

// ---- the tune: what the C file says is what gets played ----
const src = readFileSync(path.join(ROOT, "games", "barrowkeep.c"), "utf8");
const NAMES = "R D3 E3 F3 G3 A3 B3 C4 D4 E4 F4 G4 A4 B4 C5 D5".split(" ");
const phrases = [...src.matchAll(/PH\d+\[\]\s*= \{ ([^}]*) \}/g)].map((x) => x[1].split(", ").map((n) => { const [a, b] = n.split(","); return [NAMES.indexOf(a), +b]; }));
const songOf = (n) => new RegExp(`${n}\\[\\] = \\{([^}]*)SONG_END`).exec(src)[1].match(/\d+/g).map(Number);
check(`all ${phrases.length} phrases are 32 units long`, phrases.length === 12 && phrases.every((p) => p.reduce((a, [, l]) => a + l, 0) === 32));
// Call with the first frame of the song already played, so listening begins at the second.
function listen(b, name, seconds) {
  const at = (n) => b.peek(sym.get(n)), score = songOf(name).flatMap((p) => phrases[p]).flatMap(([n, l]) => Array(l * 9).fill(n));
  let wrong = 0, quiet = 0, loud = 0;
  for (let i = 1; i <= seconds * 50; i++) { b.frames(1); if (at("lead_note") !== score[i % score.length]) wrong++; const l = b.audioRms(); if (l < 0.002) quiet++; loud = Math.max(loud, l); }
  return { wrong, quiet: quiet / (seconds * 50), loud, length: score.length / 50 };
}
{
  const b = await boot(path.join(ROOT, "public", "barrowkeep.sna"));
  while (b.peek(sym.get("lead_note")) === 0) b.frames(1);          // to the first note
  const first = listen(b, "SONG_TITLE", 55);
  check(`title tune plays as written for 55s, round its ${first.length.toFixed(0)}s loop (${first.wrong} frames off)`, first.wrong === 0);
  const opening = songOf("SONG_GROUNDS")[0];
  b.core.keyDown(...KEY.fire);
  while (b.peek(sym.get("phrase")) !== opening) b.frames(1);
  b.core.keyUp(...KEY.fire);
  const g = listen(b, "SONG_GROUNDS", 130);
  check(`grounds tune plays as written for 130s, round its ${g.length.toFixed(0)}s loop (${g.wrong} frames off)`, g.wrong === 0);
  console.log(`      loudest frame ${g.loud.toFixed(4)}, silent ${(g.quiet * 100).toFixed(0)}% of the time`);
  check("it stays soft, sounds, and has gaps in it", g.loud > 0.005 && g.quiet > 0.02 && g.quiet < 0.5);
}
shot("title");

// ---- into the room ----
hold(["fire"], 10); m.frames(60);
check(`0 starts the game (${w("loops")} steps run)`, w("loops") > 10);

// The mockup, with the shard where the game puts it. Cast cells are skipped.
const want = bareRoom(); want.stamp(CURTAIN.curtain.shard[0] * 8, CURTAIN.curtain.shard[1] * 8, A.SHARD, YEL | BR); want.finish("curtain + shard");
function compare() {
  const skip = new Set();
  for (const [x, y, wide, high] of [[v("hero_x") - 8, v("hero_y"), 32, 24], [v("boar_x"), v("boar_y"), 16, 16]])
    for (let cy = y >> 3; cy <= (y + high - 1) >> 3; cy++) for (let cx = Math.max(0, x >> 3); cx <= (x + wide + 1) >> 3; cx++) skip.add(cy * 32 + cx);
  const bad = [];
  for (let cy = 0; cy < 20; cy++) for (let cx = 0; cx < 32; cx++) {
    if (skip.has(cy * 32 + cx)) continue;
    const a = cellBytes(want, cx, cy), b = cellAt(cx, cy), ink = attrOf(want.attr[cy * 32 + cx]);
    if (a.join() !== b.join() || (a.some(Boolean) && m.peek(0x5800 + cy * 32 + cx) !== ink)) bad.push(`${cx},${cy}`);
  }
  return bad;
}
let bad = compare();
check(`room matches the mockup, cell for cell (${bad.length} differ) ${bad.slice(0, 8)}`, bad.length === 0);
shot("start");

// ---- walking into every kind of wall: feet never enter stone ----
const map = maps.curtain, F = CURTAIN.curtain.flame;
const inStone = (x, y, shut) => { for (const [a, b] of [[0, 0], [15, 0], [0, 15], [15, 15]]) { const c = map[(y + b) >> 4]?.[(x + a) >> 4]; if (!c || c === "W" || (shut && c === "D")) return true; } return x < F[0] * 8 + 16 && x + 16 > F[0] * 8 && y < F[1] * 8 + 24 && y + 16 > F[1] * 8 + 8; };
let trespass = 0, boarTrespass = 0, seen = new Set();
const watch = () => { const x = v("hero_x"), y = v("hero_y") + 8; seen.add(`${x >> 4},${y >> 4}`); if (inStone(x, y)) trespass++; if (inStone(v("boar_x"), v("boar_y"), true)) boarTrespass++; };
set("hurt", 0);
const x0 = v("hero_x"); hold(["right"], 20, watch); check(`right arrow walks right (${x0} -> ${v("hero_x")})`, v("hero_x") > x0 + 10);
const x1 = v("hero_x"); hold(["left"], 20, watch); check("left arrow walks back", v("hero_x") < x1 - 10);
hold(["up"], 60, watch); check(`stopped by the wall above (feet at ${v("hero_y") + 8})`, v("hero_y") + 8 === 112);
shot("plinth");
hold(["down"], 80, watch); check(`stopped by the wall below (feet at ${v("hero_y") + 8})`, v("hero_y") + 8 === 128);

// ---- a long seeded ramble: 3000 frames of arbitrary keys ----
let r = 12345; const rand = (n) => (r = (r * 1103515245 + 12345) & 0x7fffffff) >> 8 & 0xffff % n | 0;
const lateBefore = w("late"), loopsBefore = w("loops"); let frames = 0;
while (frames < 3000) { const ks = [["left"], ["right"], ["up"], ["down"], ["left", "up"], ["right", "down"], ["right", "up"], ["left", "down"], ["fire"]][(rand(65536) >> 3) % 9]; const n = 10 + (rand(65536) >> 2) % 50; hold(ks, n, () => { watch(); if (v("hearts") < 4) set("hearts", 4); }); frames += n; }
check(`feet never in stone over ${frames} frames (${trespass}), ${seen.size} tiles visited`, trespass === 0 && seen.size > 25);
check(`boar never in stone (${boarTrespass})`, boarTrespass === 0);
const ran = w("loops") - loopsBefore, late = w("late") - lateBefore;
check(`holds 25 steps a second with everyone moving (${(ran / frames * 50).toFixed(1)}/s, ${late} late)`, ran / frames * 50 > 24.8 && late < ran * 0.01);
// taking the shard is part of the ramble or not; either way the room must heal
if (!v("shard_here")) want.clearCells(...CURTAIN.curtain.shard, 2, 1);
m.frames(20); bad = compare();
check(`room heals after being walked over (${bad.length} differ) ${bad.slice(0, 8)}`, bad.length === 0);

// ---- flicker: his ink never drops out of a finished frame ----
set("hero_x", 100); set("hero_y", 48); set("boar_x", 210); set("boar_y", 48); set("boar_stun", 20); set("hurt", 0); m.frames(6);
const HERO_INK = (f) => f.reduce((a, l) => a + [...l].filter((c) => c === "#").length, 0), allowed = new Set([A.HERO, A.HERO_PASS, A.HERO_STRIDE].map(HERO_INK));
const inkNow = () => { let n = 0; const { core, mem } = m, base = core.FRAME_BUFFER.value + 24 * 160; for (let y = v("hero_y") + 0; y < v("hero_y") + 24; y++) for (let c = 0; c < 32; c++) { const p = base + y * 96 + 16 + c * 2; if (mem[p + 1] === 0x47) { let b = mem[p]; while (b) { n += b & 1; b >>= 1; } } } return n; };
let dips = 0, samples = []; set("boar_stun", 24);
hold(["right"], 40, () => { set("boar_stun", 20); const n = inkNow(); samples.push(n); if (n < Math.min(...allowed) - 2) dips++; });
check(`no flicker in 40 finished frames (ink ${Math.min(...samples)}-${Math.max(...samples)}, ${dips} dips)`, dips === 0);

// ---- the sword shoves and never kills ----
set("hero_x", 60); set("hero_y", 48); set("hero_left", 0); set("boar_x", 80); set("boar_y", 56); set("boar_stun", 0); set("hurt", 0); set("swing", 0); m.frames(4);
const bx = v("boar_x"), sc = w("score"), hp = v("hearts");
hold(["fire"], 6); shot("swing"); m.frames(20);
check(`swing shoves the boar (${bx} -> ${v("boar_x")}) and scores`, v("boar_x") >= bx + 24 && w("score") === sc + 10);
check("and he is unhurt behind it", v("hearts") === hp);
m.frames(120); check(`boar is still alive and walking (${v("boar_x")},${v("boar_y")})`, v("boar_stun") === 0);

// ---- being caught costs a heart, then a life ----
set("hearts", 4); set("hurt", 0); set("boar_x", v("hero_x")); set("boar_y", v("hero_y") + 8); m.frames(6);
check(`touch costs one heart (${v("hearts")})`, v("hearts") === 3); shot("hurt");
set("hearts", 1); set("hurt", 0); set("boar_x", v("hero_x")); set("boar_y", v("hero_y") + 8); const lv = v("lives"); m.frames(6);
check(`last heart costs a life and sends him back (${lv} -> ${v("lives")})`, v("lives") === lv - 1 && v("hearts") === 4 && v("hero_x") === 104);

// ---- shard, and the ways out ----
if (v("shard_here")) { set("hero_x", 208); set("hero_y", 116); set("boar_x", 16); set("boar_y", 56); set("hurt", 200); hold(["right"], 20); }
check(`crown piece taken (${v("pieces")} held)`, v("pieces") === 2 && v("shard_here") === 0); m.frames(4); shot("shard");
set("boar_stun", 20); set("boar_x", 192); set("boar_y", 56); set("hero_x", 136); set("hero_y", 48); hold(["up"], 30);
check(`up the stair comes in from the south (${v("hero_x")},${v("hero_y")})`, v("hero_y") > 100);
set("hero_x", 236); set("hero_y", 44); hold(["right"], 12);
check(`off the east edge comes in from the west (${v("hero_x")})`, v("hero_x") < 40);

// Deaths, shoves, wraps and respawns are all behind us now: nobody may have left a ghost.
if (!v("shard_here")) want.clearCells(...CURTAIN.curtain.shard, 2, 1);
set("boar_stun", 20); m.frames(8); bad = compare();
check(`no ghosts left in the room (${bad.length} cells) ${bad.slice(0, 8)}`, bad.length === 0);

// ---- a real death, with nothing moved by hand ----
set("lives", 3); set("hearts", 1); set("hurt", 0); let waited = 0;
while (v("lives") === 3 && waited < 6000) { const dx = v("boar_x") - v("hero_x"), dy = v("boar_y") - v("hero_y") - 8; hold([Math.abs(dx) > Math.abs(dy) || (waited / 40 | 0) % 3 === 2 ? (dx > 0 ? "right" : "left") : dy > 0 ? "down" : "up"], 4); waited += 4; }
m.frames(60); bad = compare();
check(`caught in ordinary play after ${waited} frames, and the respawn is clean (${bad.length}) ${bad.slice(0, 8)}`, v("lives") === 2 && bad.length === 0);

// ---- game over returns to the title ----
set("lives", 1); set("hearts", 1); set("hurt", 0); set("boar_stun", 0); set("boar_x", v("hero_x")); set("boar_y", v("hero_y") + 8); m.frames(60);
check("last life returns to the title", v("on_title") === 1);
hold(["fire"], 8); m.frames(60); check("and 0 starts again with full hearts", v("lives") === 3 && v("hearts") === 4 && v("on_title") === 0);
console.log(failed ? `${failed} failed` : "all passed"); process.exit(failed ? 1 : 0);
