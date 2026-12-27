// Plays the moor with the drawing left out, and says whether he goes as he should.
//   node tools/check.mjs [minutes of wandering, 40]
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import vm from "node:vm";
const read = (f) => readFileSync(fileURLToPath(new URL("../" + f, import.meta.url)), "utf8");
globalThis.window = globalThis; globalThis.innerWidth = 1280; globalThis.innerHeight = 720;
for (const f of ["geo.js", "shaders.js", "engine.js", "data/glide.js", "data/rpg.js", "scenes.js", "goblin.js", "fight.js", "play.js"]) vm.runInThisContext(read(f), { filename: f });
const bytes = (b) => new Uint8Array(Buffer.from(b, "base64"));
let most = 0; const E = Object.assign(Object.create(WL.Engine.prototype), {
  field: (d) => { const raw = new Int16Array(bytes(d.h).buffer); return { h: Float32Array.from(raw, (v) => v / 64), sod: bytes(d.s), r: [d.x0, d.y0, d.step, d.n] }; },
  upload: () => ({}), uploadSkin: () => ({}), twin: () => ({}), place: () => {}, land: () => ({}), pour: (u, f, n) => { if (n * 8 > f.length) throw new Error("too many copies"); most = Math.max(most, n); },
});
let bad = 0; const say = (ok, what, got) => { if (!ok) bad++; console.log(ok ? "pass" : "FAIL", what.padEnd(46), got); };
const s = WL.scenes.glide(E, { foes: false }), him = s.him, D = window.GLIDE, dt = 1 / 60; let t = 0;
const none = () => { for (const k in s.held) s.held[k] = false; };
const hold = (keys, secs, look) => { none(); for (const k of keys) s.held[k] = true; for (let i = 0; i < Math.round(secs * 60); i++) { t += dt; s.go(dt, t); look?.(); } none(); };
const from = (x, y, yaw = 0) => { hold([], 1); s.at(x, y, yaw); hold([], 0.1); return [him.x, him.y]; };
const gone = ([x, y]) => Math.hypot(him.x - x, him.y - y), within = (v, a, b) => v >= a && v <= b;

// To each of the places in turn, steering by the panel and nothing else.
from(0, 60); for (let leg = 0; leg < 4; leg++) { const text = s.hud.goal.text, t0 = t; let since = 0, lx = him.x, ly = him.y, dodge = 0; while (t - t0 < 90 && s.hud.goal.text === text && !/everywhere/.test(s.hud.told?.[1] ?? "")) { none(); const off = Math.atan2(Math.sin(s.hud.goal.bearing - him.yaw), Math.cos(s.hud.goal.bearing - him.yaw)); s.held.forward = true; s.held.right = off > 0.06; s.held.left = off < -0.06; if (dodge > 0) { dodge -= dt; s.held[leg % 2 ? "slideLeft" : "slideRight"] = true; } t += dt; s.go(dt, t); since += dt; if (since > 1) { if (Math.hypot(him.x - lx, him.y - ly) < 20) dodge = 0.8; since = 0; lx = him.x; ly = him.y; } } say(t - t0 > 3 && t - t0 < 90, `finds ${text.toLowerCase()}`, `${(t - t0).toFixed(0)} s`); }

let a = from(0, 60); hold(["forward"], 3); say(within(gone(a), 215, 228), "glides 3 s at 78 a second", gone(a).toFixed(0));
a = from(0, 60); hold(["forward", "boost"], 3); say(within(gone(a), 372, 388), "runs 3 s at 140 a second", gone(a).toFixed(0));
a = from(0, 900); hold(["back"], 2); say(within(gone(a), 85, 104) && him.y < 900, "goes back 2 s at 52 a second", gone(a).toFixed(0));
from(0, 900); hold(["right"], 1); say(within(him.yaw, 2.29, 2.31), "turns right 1 s at 2.3 a second", him.yaw.toFixed(2));
from(0, 900); hold(["slideRight"], 1); say(him.x > 70 && Math.abs(him.y - 900) < 8, "slides right without turning", `${him.x.toFixed(0)}, ${(him.y - 900).toFixed(0)}`);
let top = 0, air = 0; from(0, 900); hold(["jump"], 1, () => { top = Math.max(top, him.z); if (him.z > 0) air++; }); say(within(top, 22, 26) && within(air / 60, 0.5, 0.75), "jumps", `${top.toFixed(1)} high, ${(air / 60).toFixed(2)} s`);
him.toil.rest(); from(0, 100); { let out = 0, n = 0; hold(["forward", "boost"], 8.6, () => { n++; if (!out && him.toil.breath <= 0.001) out = n / 60; }); say(within(out, 7.6, 8.4), "out of breath after 8 s on the road", out.toFixed(1) + " s"); from(0, 100); hold(["forward", "boost"], 1); say(Math.hypot(him.vx, him.vy) < 110, "and has to get some of it back first", `${Math.hypot(him.vx, him.vy).toFixed(0)} a second`); hold([], 4.5); hold(["forward", "boost"], 1); say(Math.hypot(him.vx, him.vy) > 125, "and can run again when he has stood a few seconds", `${Math.hypot(him.vx, him.vy).toFixed(0)} a second`); }
// Somewhere open and off the paths, wherever that is.
let open = null; for (let x = 150; x < 480 && !open; x += 20) for (let y = 300; y < 1700 && !open; y += 20) { let ok = true; for (let k = 0; k <= 45 && ok; k++) ok = !D.trodden(x, y + k * 20) && him.round(x, y + k * 20, 0)[0] === x; if (ok) open = [x, y]; }
if (open) { let out = 0, n = 0, slow = 0; him.toil.rest(); from(...open); hold(["forward", "boost"], 9, () => { n++; if (!out && him.toil.breath <= 0.001) out = n / 60; if (n === 420) slow = Math.hypot(him.vx, him.vy); }); say(within(out, 5.5, 6.6), "out of breath after 6 s off the paths", `${out.toFixed(1)} s, then ${slow.toFixed(0)} a second`); } else say(false, "found open ground off the paths", "none");
from(0, 2200); hold(["forward"], 4); say(him.y < 2285 && !him.walled(him.x, him.y), "stops at the gate", him.y.toFixed(0));
{ const y = him.y; hold(["forward", "slideRight"], 1); say(him.x > 8 && Math.abs(him.y - y) < 2, "slides along the wall", him.x.toFixed(0)); }
from(-100, 2200, 0); hold(["forward", "boost"], 5); say(!him.walled(him.x, him.y), "cannot be run into the keep", `${him.x.toFixed(0)}, ${him.y.toFixed(0)}`);
for (const [n, x, y, yaw] of [["south", 0, 60, Math.PI], ["east", 500, 700, Math.PI / 2], ["west", -700, 700, -Math.PI / 2], ["village", 420, 1700, 0.9], ["north west", -600, 2200, 0]]) { from(x, y, yaw); let far = -1e9; hold(["forward", "boost"], 9, () => { far = Math.max(far, him.leave(him.x, him.y)); }); say(far < 90 && far > -60, `the mist turns him back, ${n}`, far.toFixed(0) + " past the edge"); }

// Wandering anyhow for a long time: never in a wall, never off the map, never held fast.
let weak = 9; const heard = new Set(), rnd = WL.geo.dice(2026), mins = Number(process.argv[2] ?? 40); let worst = -1e9, fast = 0, stuck = 0, wall = 0, lost = 0, costs = [], next = 0, probe = [him.x, him.y], asleep = 0;
for (let i = 0; i < mins * 3600; i++) {
  if (i >= next) { none(); const go = rnd(); s.held.forward = go < 0.85; s.held.back = go > 0.93; s.held.boost = rnd() < 0.5; const q = rnd(); s.held.left = q < 0.28; s.held.right = q > 0.72; const c = rnd(); s.held.slideLeft = c < 0.12; s.held.slideRight = c > 0.88; s.held.jump = rnd() < 0.2; next = i + 20 + rnd() * 110; }
  t += dt; const x = him.x, y = him.y, c0 = performance.now(); if (i % 6 === 0) { s.go(dt, t); costs.push(performance.now() - c0); } else him.step(dt, s.held);
  if (!Number.isFinite(him.x + him.y + him.yaw + him.z)) { lost++; break; } weak = Math.min(weak, him.mage.life); { const w = him.word(); if (w) heard.add(w); } worst = Math.max(worst, him.leave(him.x, him.y)); fast = Math.max(fast, Math.hypot(him.x - x, him.y - y) / dt); if (him.walled(him.x, him.y)) wall++;
  if (i % 600 === 599) { if (Math.hypot(him.x - probe[0], him.y - probe[1]) < 12) { let best = 0; const at = [him.x, him.y, him.yaw]; for (const d of ["forward", "back", "slideLeft", "slideRight"]) { s.at(...at); const h = { [d]: true }; for (let j = 0; j < 90; j++) him.step(dt, h); best = Math.max(best, Math.hypot(him.x - at[0], him.y - at[1])); } if (best < 20) { stuck++; console.log("  held fast at", at.map((v) => v.toFixed(1)).join(", ")); } } probe = [him.x, him.y]; }
}
costs.sort((p, q) => p - q);
say(weak >= 1, "nothing unseen hurts him", `least life ${weak.toFixed(2)}`); say(![...heard].some((w) => !/^(Arrows|Hold Shift|F jumps|Out of breath|Shield|Stand on|The mist)/.test(w)), "nor says anything out of place", [...heard].join(" | "));
say(!lost && !wall, `${mins} min of wandering: never in a wall`, `${wall} steps`); say(worst < 90, "never off the map", worst.toFixed(0) + " past the edge"); say(fast < 420, "never thrown", fast.toFixed(0) + " a second at most"); say(!stuck, "never held fast", String(stuck));
console.log(`choosing what to draw: ${costs[costs.length >> 1].toFixed(2)} ms, ${costs.at(-1).toFixed(1)} at worst; ${most} copies of one thing at most`);

// The fight. Somebody who turns to the nearest of them, looses bolts, and slides when one winds up.
{
  const s = WL.scenes.glide(E), him = s.him, g = him.g, said = new Set(), seen = new Set(), cues = {}; let t = 0, hurts = 0, shots = 0;
  const live = (pack) => him.foes.filter((f) => f.pack === pack && f.state !== "dead"), away = (f) => Math.hypot(f.x - him.x, f.y - him.y);
  const go = (secs, play, until) => { const end = t + secs; let life = g.mage.life; while (t < end) { for (const k in s.held) if (k !== "cast") s.held[k] = false; play?.(); t += dt; s.go(dt, t); for (const c of g.takeCues()) cues[c] = (cues[c] ?? 0) + 1; for (const c of g.takeCalls()) cues["cry " + c.cry] = 1; if (s.hud.word) said.add(s.hud.word); for (const f of him.foes) seen.add(f.state); if (g.mage.life < life - 0.02) hurts++; life = g.mage.life; if (until?.()) return true; } return false; };
  // `slow` is how long he takes to see where they have got to, and `every` how often he looses.
  let side = 1, beat = 0, past = []; const fighter = (pack, slides = true, slow = 0.3, every = 0.45) => () => { past.push(live(pack).map((f) => ({ f, x: f.x, y: f.y, state: f.state, left: f.warning - f.clock }))); while (past.length > slow * 60 + 1) past.shift(); const see = past[0].filter((q) => q.f.state !== "dead"), d = (q) => Math.hypot(q.x - him.x, q.y - him.y), f = see.sort((a, b) => d(a) - d(b))[0]; if (!f || g.down > 0) return; const want = Math.atan2(f.x - him.x, f.y - him.y), off = Math.atan2(Math.sin(want - him.yaw), Math.cos(want - him.yaw)), h = s.held; h.left = off < -0.09; h.right = off > 0.09; h.forward = d(f) > 170; const coming = see.find((q) => q.state === "warn" && d(q) < 120); if (slides && coming) h[side > 0 ? "slideRight" : "slideLeft"] = true; else if (!coming) side = Math.sin(t * 0.7) > 0 ? 1 : -1; if (every && Math.abs(off) < 0.2 && d(f) < 200 && t - beat > every) { beat = t; h.fire = true; shots++; } };
  s.at(60, 700, 0.7); const asleep = live("road").every((f) => f.state === "idle"); go(0.5); say(asleep && live("road").length === 3 && live("camp").length === 5, "three by the road and five at the camp", `${live("road").length}, ${live("camp").length}`);
  const near = g.fray.foes.filter((f) => !him.foes.includes(f) && him.leave(f.x, f.y) < 400).length; say(near === 0, "nobody about who is not drawn", String(near));
  // Doing nothing, he is struck down, and wakes at the stones with all his life.
  let fell = 0; const down = go(60, () => { const f = live("road")[0]; if (away(f) > 90 && g.fray.foes.every((q) => q.state === "idle" || !him.foes.includes(q))) s.held.forward = true; }, () => g.down > 0); say(down && hurts === 3, "three blows fell a man who does nothing", `${hurts} blows, ${t.toFixed(0)} s`);
  say(["alert", "hunt", "warn", "strike", "recover"].every((k) => seen.has(k)), "they wake, hunt, wind up, rush and recover", [...seen].join(" "));
  fell = t; go(5, null, () => g.down <= 0); say(Math.hypot(him.x + 522, him.y - 814) < 5 && g.mage.life >= 1 && s.cam.eye.every(Number.isFinite) && Math.hypot(s.cam.eye[0] - him.x, -s.cam.eye[2] - him.y) < 70, "he wakes at the stones, and the eye with him", `${(t - fell).toFixed(1)} s, ${him.x.toFixed(0)}, ${him.y.toFixed(0)}`);
  say(/stone circle/.test(s.hud.word ?? ""), "and is told where he is", s.hud.word);
  go(2); say(live("road").length === 3 && live("road").every((f) => f.state === "idle"), "and they are back by the road", live("road").map((f) => f.state).join(" "));
  // Fighting back, he should mostly win.
  const tries = (pack, at, slides, n) => { let wins = 0, blows = 0, secs = 0; for (let i = 0; i < n; i++) { g.fray.restore(); g.drops.restore(); g.mage.restore(); s.at(at[0] + i * 7, at[1], at[2]); go(3 + i * 0.31); const h0 = hurts, t0 = t, won = go(75, fighter(pack, slides), () => g.down > 0 || !live(pack).length) && g.down <= 0; if (won) wins++; blows += hurts - h0; secs += t - t0; if (g.down > 0) go(5, null, () => g.down <= 0); } return { wins, blows: blows / n, secs: secs / n }; };
  let r = tries("road", [60, 700, 0.7], true, 10); say(r.wins >= 7, "somebody slow mostly beats the three", `${r.wins} of 10, ${r.blows.toFixed(1)} blows, ${r.secs.toFixed(0)} s`);
  const blows = (slides) => { let n = 0; for (let i = 0; i < 4; i++) { g.fray.restore(); g.mage.restore(); s.at(100 + i * 5, 760, 0.7); go(2 + i * 0.4); const h0 = hurts, t0 = t; go(12, fighter("road", slides, 0.25, 0), () => { g.mage.life = Math.max(g.mage.life, 0.9); return false; }); n += (hurts - h0) / 4; } return n; }, still = blows(false), slid = blows(true); say(slid < still * 0.6, "sliding out of the way is worth doing", `${slid.toFixed(1)} blows in 12 s, ${still.toFixed(1)} without`);
  say(g.mage.earned >= 9, "he learns by it", `level ${g.mage.level}, ${g.mage.earned.toFixed(1)} learnt, ${g.gold} gold`);   // three each for the first time he beats the three of them
  g.fray.restore(); r = tries("camp", [330, 1080, 0.9], true, 6); say(r.wins >= 2, "and the five at the camp", `${r.wins} of 6, ${r.blows.toFixed(1)} blows, ${r.secs.toFixed(0)} s, level ${g.mage.level}`);
  // A barrel takes whoever is beside it.
  g.fray.restore(); g.drops.restore(); g.mage.restore(); const keg = g.drops.kegs.find((k) => Math.hypot(k.x - 132, k.y - 840) < 5); s.at(keg.x - 60, keg.y - 60, Math.PI / 4); go(0.2); const c0 = cues.barrel ?? 0; go(1.5, () => { if (t - beat > 0.3 && keg.gone === null) { beat = t; s.held.fire = true; } }); say(keg.gone !== null, "a bolt sets off a barrel", `${live("road").length} of 3 left standing`);
  say(![...said].some((w) => w === w.toUpperCase() || /undefined|null/.test(w)), "says it in ordinary letters", ""); for (const w of said) console.log("       said:", w); console.log("       sounds:", Object.entries(cues).map(([k, v]) => `${k} ${v}`).join(", "));
}
console.log(bad ? `${bad} FAILED` : "all passed"); process.exitCode = bad ? 1 : 0;
