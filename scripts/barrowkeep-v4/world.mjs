// The rooms as the game sees them: what is solid, and where exits lead.
// The exporter refuses a world that fails check(); the play tests use the same
// rules to say where a character may be.
import { maps, WORLD, NAMES, FIRST, HEART, GATEHOUSE } from "./realm.mjs";
import { GOLD_IN, GUARDS, BARRIERS, PRIZES, SPOTS, LAIRS, SPELLS, FLAGS, GOALS, near, ruleOf } from "./story.mjs";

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
  if (b?.box) { const [x, y, w, h] = b.box; for (let j = y * 2; j < (y + h) * 2; j++) for (let i = x * 2; i < (x + w) * 2; i++) if (!up(flags, b.flag)) put(i, j, SOLID); else if (b.what === "fire") put(i, j, KEEP); }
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

/** Would he be caught here, were the great one of this room at (gx, gy)? The game's caught(). */
export const caught = (gx, gy, x, feet) => Math.abs(gx + 8 - x) < 20 && Math.abs(gy - feet) < 18;
/** Everywhere one ever is. */
export const beat = (g) => { const o = []; if (g.kind === "GIANT") for (let y = g.at[1]; y <= g.to; y += 4) o.push([g.at[0], y]); else if (g.kind === "RIDER") for (let x = g.at[0]; x <= g.to; x += 2) o.push([x, g.at[1]]); else o.push(g.at); return o; };
/** Where each pile of gold lies, in cells: open floor he can reach, clear of fire, water, people and the great ones. */
export const GOLD = Object.fromEntries((() => { const { seen } = flood(true); return GOLD_IN.map((r) => {
  const d = WORLD[r], ok = []; if (PRIZES.some((p) => p.room === r)) throw new Error(`${r} holds a prize already`);
  for (const cy of [15, 8]) for (let cx = 5; cx < 26; cx++) {
    const x = cx * 8, y = cy * 8; if ([0, 1].some((i) => maps[r][cy >> 1][(cx + i) >> 1] !== ".") || !reaches(seen.get(r), [cx, cy])) continue;
    if (d.flame && Math.hypot(d.flame[0] * 8 - x, d.flame[1] * 8 - y) < 48) continue; if ((d.pools ?? []).some(([px, py, rx, ry]) => Math.abs(px - x - 8) < rx + 12 && Math.abs(py - y - 4) < ry + 8)) continue;
    if (SPOTS.some((s) => s.room === r && near(s, x, (cy - 1) * 8))) continue; ok.push([cx, cy]);
  }
  if (!ok.length) throw new Error(`nowhere for gold in ${r}`); return [r, ok[[...r].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7) % ok.length]];
}); })());

/** Can he pick up what lies at these cells, standing somewhere in `at`? */
function reaches(at, [cx, cy]) { return [...at].some((k) => Math.abs((k & 255) - cx * 8) < 14 && (k >> 8) <= cy * 8 + 7 && (k >> 8) + 16 > cy * 8); }
/** Play the story through on paper: go everywhere that can be reached, do everything there, and go round again until nothing is new. */
export function playThrough(from = new Set(["ALWAYS", "FAVOUR", "NEWER"]), at_ = START) {
  const has = new Set(from), log = [], gain = (f, how) => { if (!has.has(f)) { has.add(f); log.push(`${f} (${how})`); return true; } return false; };
  for (let again = true; again;) {
    again = false; const { seen } = flood(has, at_), at = (r) => seen.get(r), here = (r) => at(r).size > 0;
    for (const s of SPOTS) if ([...at(s.room)].some((k) => near(s, k & 255, k >> 8))) { const rule = ruleOf(s, has); if (rule?.act !== "UNSET") for (const f of rule?.set ?? []) again = gain(f, `${s.how} ${s.room}`) || again; }
    for (const [r, [kind, spell]] of Object.entries(LAIRS)) if (here(r)) { if (kind === "MAGE") again = gain(SPELLS[spell], `beaten in ${r}`) || again; else if (has.has("BLADE")) again = gain("REST", `the dead in ${r}`) || again; }
    for (const p of PRIZES) if ((!p.when || has.has(p.when)) && reaches(at(p.room), p.at)) again = gain(p.flag, `found in ${p.room}`) || again;
    // a sorcerer leaves ten gold, two piles make ten, and the guards on the wall always have more
    if (has.has("EMBER") || GOLD_IN.filter((r) => reaches(at(r), GOLD[r])).length > 1) again = gain("RICH", "gold") || again;
    if (has.has("QUARTER1") && has.has("QUARTER2") && here(GATEHOUSE)) again = gain("GATE", "the barbican") || again;
    if ([1, 2, 3, 4].every((n) => has.has(`QUARTER${n}`)) && here(HEART)) again = gain("KING", "beaten at the high seat") || again;
  }
  return { has, log };
}
/*
 * The way to each goal: for every room, the side to leave it by. A room can be
 * in two halves (thorns, a grille), so this works on the halves and then asks
 * that they agree. Sorcerers' lairs count as four rooms, to be gone round when
 * there is another way.
 */
export const HERE = 4;
const GATE_AT = GOALS.findIndex((g) => g.done[0] === "GATE"), SURE = ["GATE", "MANTLE", "STRONG", "TREE", "ROCKS", "OGRE"].map((f) => [f, GOALS.findIndex((g) => g.done.length === 1 && g.done[0] === f)]);
/** What is certainly open by the time a goal is shown. */
const opened = (n, more = []) => new Set([...SURE.filter(([, at]) => n > at).map(([f]) => f), ...more]);
/** What else might be open by then: he can do things in his own order. */
const early = (n) => [...["THORNS", "LEVER", "STRONG", "TREE"], ...(n > GATE_AT ? ["ROCKS", "OGRE"] : [])];
const halved = new Map();
/** The world in halves: which one each place is in, and the ways between them. */
function halves(flags) {
  const key = [...flags].sort().join(); if (halved.has(key)) return halved.get(key);
  const { seen, links } = flood(flags), half = new Map(), all = [];
  for (const r of ROOMS) for (const k of seen.get(r)) { if (half.has(`${r}/${k}`)) continue; const mine = { room: r, spots: [], ways: new Map() }, todo = [k]; all.push(mine); half.set(`${r}/${k}`, mine); while (todo.length) { const c = todo.pop(); mine.spots.push(c); for (const d of [2, -2, 512, -512]) if (seen.get(r).has(c + d) && !half.has(`${r}/${c + d}`)) { half.set(`${r}/${c + d}`, mine); todo.push(c + d); } } }
  for (const [r, way, x, f, a] of links) { const to = half.get(`${a.room}/${a.feet * 256 + a.x}`), w = half.get(`${r}/${f * 256 + x}`).ways; if (!w.has(way)) w.set(way, new Set()); w.get(way).add(to); }
  halved.set(key, all); return all;
}
const arrived = (g, h) => g.in.split(" ").includes(h.room) && (!g.how || SPOTS.some((s) => s.room === h.room && s.how === g.how && h.spots.some((k) => near(s, k & 255, k >> 8)))) && (!g.take || reaches(h.spots, PRIZES.find((p) => p.flag === g.take).at));
function guide(n, flags) {
  const g = GOALS[n], all = halves(flags), cost = new Map(), way = new Map(), toll = (h) => (LAIRS[h.room]?.[0] === "MAGE" ? 4 : GUARDS[h.room] && GUARDS[h.room].kind !== "OGRE" ? 3 : 1);
  for (const h of all) if (arrived(g, h)) { cost.set(h, 0); way.set(h, HERE); }
  for (let again = true; again;) { again = false; for (const h of all) for (const [w, tos] of h.ways) { const c = Math.max(...[...tos].map((t) => (cost.has(t) ? cost.get(t) + toll(t) : 1e9))); if (c < (cost.get(h) ?? 1e9)) { cost.set(h, c); way.set(h, w); again = true; } } }
  return { all, way };
}
/** ways()[goal][room]: 0 to 3 for a side, HERE, or HERE for somewhere he cannot yet be. */
export const ways = () => GOALS.map((_, n) => { const { all, way } = guide(n, opened(n)), open = guide(n, opened(n, early(n))), of = (g, r) => { const h = g.all.filter((x) => x.room === r && g.way.has(x)).sort((a, b) => b.spots.length - a.spots.length)[0]; return h && g.way.get(h); }; return ROOMS.map((r) => of({ all, way }, r) ?? of(open, r) ?? HERE); });
/** Do as the arrows say from everywhere, whatever is open: does he always get there? */
function lost() {
  const say = [], table = ways();
  for (const [n, g] of GOALS.entries()) for (const more of [[], ...early(n).map((f) => [f]), ["THORNS", "LEVER"], early(n)]) for (const from of halves(opened(n, more))) {
    let set = [from], hops = 0;
    for (; set.length && hops < 40; hops++) { const next = new Set(); for (const h of set) { if (arrived(g, h)) continue; const to = h.ways.get(table[n][ROOMS.indexOf(h.room)]); if (!to) { say.push(`"${g.say}": the arrow in ${h.room} cannot be followed`); continue; } for (const t of to) next.add(t); } set = [...next]; }
    if (set.length) say.push(`"${g.say}": the arrows from ${from.room} go round and round`);
  }
  return say;
}
export function check() {
  const shut = flood(false), open = flood(true), say = [], story = playThrough();
  for (const r of INSIDE) if (shut.seen.get(r).size) say.push(`${r} can be reached with the gate shut`);
  for (const r of ROOMS) if (!open.seen.get(r).size) say.push(`${r} cannot be reached`);
  if (![...open.seen.get(HEART)].some((k) => atHeart(HEART, k & 255, k >> 8))) say.push("the throne cannot be reached");
  for (const f of FLAGS) if (!story.has.has(f) && !["DEAD", "NEVER", "GOLD", "PURSE1", "PURSE2", "PURSE3"].includes(f)) say.push(`${f} can never happen`);
  for (const s of SPOTS) if (![...open.seen.get(s.room)].some((k) => near(s, k & 255, k >> 8))) say.push(`nobody can get to the ${s.how} in ${s.room}`);
  for (const g of GOALS) for (const f of [g.need, ...g.done]) if (f && !FLAGS.includes(f)) say.push(`"${g.say}" waits for ${f}, which is not a flag`);
  say.push(...lost());
  // nobody gets by a great one without waiting for it: with its whole beat shut, some of the room is out of reach, whichever way he comes in
  for (const [r, g] of Object.entries(GUARDS)) {
    const st = states(r, true), bad = beat(g), here_ = open.seen.get(r), no = (k) => bad.some(([x, y]) => caught(x, y, k & 255, k >> 8)), ins = [...new Set(open.links.filter((l) => l[4].room === r).map((l) => l[4].feet * 256 + l[4].x))];
    for (const k of ins) if (g.kind !== "OGRE" && no(k)) say.push(`${r}: he comes in at ${k & 255},${k >> 8}, under the ${g.kind}`);
    if (g.kind === "OGRE") continue; const reach = new Set([ins[0]]), todo = [ins[0]]; while (todo.length) { const k = todo.pop(); for (const d of [2, -2, 512, -512]) if (here_.has(k + d) && !reach.has(k + d) && !no(k + d) && !blocked(st, (k + d) & 255, (k + d) >> 8)) { reach.add(k + d); todo.push(k + d); } }
    const prize = PRIZES.find((p) => p.room === r); if (prize ? reaches(reach, prize.at) : ins.every((k) => reach.has(k))) say.push(`${r}: he can walk round the ${g.kind}`);
  }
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
