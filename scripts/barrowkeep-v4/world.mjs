// The rooms as the game sees them: what is solid, and where exits lead.
// The exporter refuses a world that fails check(); the play tests use the same
// rules to say where a character may be.
import { maps, WORLD, NAMES, FIRST, HEART, GATEHOUSE } from "./realm.mjs";
import { BARRIERS, PRIZES, SPOTS, LAIRS, SPELLS, FLAGS, near, ruleOf } from "./story.mjs";

/** Order is the game's room number. The first is where a new game starts. */
export const ROOMS = [FIRST, ...NAMES.filter((n) => n !== FIRST)];
/** Beyond the gate. */
export const INSIDE = ROOMS.filter((r) => ["castle", "below"].includes(WORLD[r].region));
/** Standing before the throne, where the whole crown ends the game. */
export const atHeart = (r, x, feet) => r === HEART && x >= 108 && x <= 132 && feet <= 52;
export const [NORTH, SOUTH, WEST, EAST] = [0, 1, 2, 3];
export const START = { room: FIRST, x: 104, feet: 120 };
/** Floor whose marks vanish underfoot; walkable but keeps its picture; solid. */
export const [FLOOR, KEEP, SOLID] = [0, 1, 2];
/** The gateway, in cells, once the portcullis is up. */
export const GATE = { x0: 12, x1: 19, y0: 4, y1: 7 };

/** Which flags are up: a set of names, or true for all of them and false for none. */
const up = (flags, f) => flags === true || (flags instanceof Set && flags.has(f));
/** One state per 8x8 cell of the 32x20 play area. */
export function states(name, flags = false) {
  const m = maps[name], d = WORLD[name], o = [];
  for (let cy = 0; cy < 20; cy++) for (let cx = 0; cx < 32; cx++) { const c = m[cy >> 1][cx >> 1]; o.push(c === "." ? FLOOR : c === "D" ? KEEP : SOLID); }
  const put = (cx, cy, v) => { o[cy * 32 + cx] = v; };
  if (d.door) for (let cy = 0; cy < 6; cy++) for (let cx = d.door + 1; cx < d.door + 5; cx++) put(cx, cy, KEEP);
  if (d.flame) for (let [fx, fy] = d.flame, i = 0; i < 2; i++) { put(fx + i, fy, KEEP); put(fx + i, fy + 1, SOLID); put(fx + i, fy + 2, SOLID); }   // only a brazier's foot is solid
  if (name === GATEHOUSE && up(flags, "GATE")) for (let cy = GATE.y0; cy <= GATE.y1; cy++) for (let cx = GATE.x0; cx <= GATE.x1; cx++) put(cx, cy, KEEP);
  const b = BARRIERS[name];
  if (b?.box) { const [x, y, w, h] = b.box; for (let j = y * 2; j < (y + h) * 2; j++) for (let i = x * 2; i < (x + w) * 2; i++) put(i, j, up(flags, b.flag) ? KEEP : SOLID); }
  else if (b && !up(flags, b.flag)) for (let j = 0; j < 4; j++) for (const i of [0, 1]) put(b.tile * 2 + i, (b.lane === "u" ? 6 : 14) + j, SOLID);
  return o;
}
/** Is a 16x16 box of feet in stone? */
export function blocked(st, x, feet) {
  if (x < 0 || x > 240 || feet < 8 || feet > 144) return true;
  for (let cy = feet >> 3; cy <= (feet + 15) >> 3; cy++) for (let cx = x >> 3; cx <= (x + 15) >> 3; cx++) if (st[cy * 32 + cx] === SOLID) return true;
  return false;
}
/** Where leaving `name` by `way` from x,feet brings you in, or null. The game's cross_to(). */
export function cross(name, way, x, feet, flags) {
  const link = WORLD[name].exits[way]; if (!link) return null;
  const byDoor = link[0] === "^", room = byDoor ? link.slice(1) : link, st = states(room, flags);
  if (way === WEST) x = 240; else if (way === EAST) x = 0; else feet = byDoor || way === SOUTH ? WORLD[room].north : 144;
  for (let d = 0; d <= 240; d += 2) for (const s of [d, -d]) { const [nx, nf] = way < 2 ? [x + s, feet] : [x, feet + s]; if (!blocked(st, nx, nf)) return { room, x: nx, feet: nf, byDoor }; }
  return null;
}
/** Every place a walk from here can reach, crossing rooms. */
export function flood(flags, from = START) {
  const seen = new Map(ROOMS.map((r) => [r, new Set()])), st = Object.fromEntries(ROOMS.map((r) => [r, states(r, flags)])), links = [], todo = [[from.room, from.x, from.feet]];
  const visit = (r, x, f) => { const k = f * 256 + x; if (!seen.get(r).has(k)) { seen.get(r).add(k); todo.push([r, x, f]); } };
  visit(from.room, from.x, from.feet); todo.shift();
  while (todo.length) {
    const [r, x, f] = todo.pop();
    for (const [dx, dy] of [[2, 0], [-2, 0], [0, 2], [0, -2]]) if (!blocked(st[r], x + dx, f + dy)) visit(r, x + dx, f + dy);
    for (const way of exitsAt(r, x, f)) { const a = cross(r, way, x, f, flags); if (!a) { if (WORLD[r].exits[way]) throw new Error(`${r} exit ${way} at ${x},${f} arrives nowhere`); continue; } links.push([r, way, x, f, a]); visit(a.room, a.x, a.feet); }
  }
  return { seen, links };
}
/** The ways out that a push in that direction would take, standing here. */
export function exitsAt(r, x, feet) { const o = []; if (feet <= WORLD[r].north) o.push(NORTH); if (feet >= 144) o.push(SOUTH); if (x === 0) o.push(WEST); if (x === 240) o.push(EAST); return o; }

/** Can he pick up what lies at these cells, standing somewhere in `at`? */
const reaches = (at, [cx, cy]) => [...at].some((k) => Math.abs((k & 255) - cx * 8) < 14 && (k >> 8) <= cy * 8 + 7 && (k >> 8) + 16 > cy * 8);
/** Play the story through on paper: go everywhere that can be reached, do everything there, and go round again until nothing is new. */
export function playThrough(from = new Set(["ALWAYS", "FAVOUR"])) {
  const has = new Set(from), log = [], gain = (f, how) => { if (!has.has(f)) { has.add(f); log.push(`${f} (${how})`); return true; } return false; };
  for (let again = true; again;) {
    again = false; const { seen } = flood(has), at = (r) => seen.get(r), here = (r) => at(r).size > 0;
    for (const s of SPOTS) if ([...at(s.room)].some((k) => near(s, k & 255, k >> 8))) { const rule = ruleOf(s, has); if (rule?.act !== "UNSET") for (const f of rule?.set ?? []) again = gain(f, `${s.how} ${s.room}`) || again; }
    for (const [r, [kind, spell]] of Object.entries(LAIRS)) if (here(r)) { if (kind === "MAGE") again = gain(SPELLS[spell], `beaten in ${r}`) || again; else if (has.has("BLADE")) again = gain("REST", `the dead in ${r}`) || again; }
    for (const p of PRIZES) if ((!p.when || has.has(p.when)) && reaches(at(p.room), p.at)) again = gain(p.flag, `found in ${p.room}`) || again;
    if (has.has("QUARTER1") && has.has("QUARTER2") && here(GATEHOUSE)) again = gain("GATE", "the barbican") || again;
    if ([1, 2, 3, 4].every((n) => has.has(`QUARTER${n}`)) && here(HEART)) again = gain("KING", "beaten at the high seat") || again;
  }
  return { has, log };
}
export function check() {
  const shut = flood(false), open = flood(true), say = [], story = playThrough();
  for (const r of INSIDE) if (shut.seen.get(r).size) say.push(`${r} can be reached with the gate shut`);
  for (const r of ROOMS) if (!open.seen.get(r).size) say.push(`${r} cannot be reached`);
  if (![...open.seen.get(HEART)].some((k) => atHeart(HEART, k & 255, k >> 8))) say.push("the throne cannot be reached");
  for (const f of FLAGS) if (!story.has.has(f) && f !== "DEAD") say.push(`${f} can never happen`);
  for (const s of SPOTS) if (![...open.seen.get(s.room)].some((k) => near(s, k & 255, k >> 8))) say.push(`nobody can get to the ${s.how} in ${s.room}`);
  const back = [SOUTH, NORTH, EAST, WEST];
  for (const [r, way, x, f, a] of open.links) {
    const rev = a.byDoor ? NORTH : back[way];
    if (!exitsAt(a.room, a.x, a.feet).includes(rev)) say.push(`${r} exit ${way} at ${x},${f} does not arrive at a way back`);
    else if (cross(a.room, rev, a.x, a.feet, true)?.room !== r) say.push(`${r} exit ${way} at ${x},${f}: turning round leads elsewhere`);
  }
  // nobody walks off an edge of the drawing where there is no exit
  for (const r of ROOMS) for (const k of open.seen.get(r)) for (const way of exitsAt(r, k & 255, k >> 8)) if (!WORLD[r].exits[way]) say.push(`${r} is open at edge ${way} but leads nowhere`);
  return { problems: [...new Set(say)], links: open.links, story: story.log };
}
