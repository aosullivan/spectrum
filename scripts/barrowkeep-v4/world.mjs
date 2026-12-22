// The six rooms as the game sees them: what is solid, and where exits lead.
// The exporter refuses a world that fails check(); the play tests use the same
// rules to say where a character may be.
import { maps, WORLD } from "./highkeep.mjs";

/** Order is the game's room number. The first is where a new game starts. */
export const ROOMS = ["curtain", "bailey", "curtain2", "barbican", "hall", "undercroft"];
export const [NORTH, SOUTH, WEST, EAST] = [0, 1, 2, 3];
export const START = { room: "curtain", x: 104, feet: 120 };
/** Floor whose marks vanish underfoot; walkable but keeps its picture; solid. */
export const [FLOOR, KEEP, SOLID] = [0, 1, 2];
/** The gateway, in cells, once the portcullis is up. */
export const GATE = { x0: 12, x1: 19, y0: 4, y1: 7 };

/** One state per 8x8 cell of the 32x20 play area. */
export function states(name, gateOpen = false) {
  const m = maps[name], d = WORLD[name], o = [];
  for (let cy = 0; cy < 20; cy++) for (let cx = 0; cx < 32; cx++) { const c = m[cy >> 1][cx >> 1]; o.push(c === "." ? FLOOR : c === "D" ? KEEP : SOLID); }
  const put = (cx, cy, v) => { o[cy * 32 + cx] = v; };
  if (d.door) for (let cy = 0; cy < 6; cy++) for (let cx = d.door + 1; cx < d.door + 5; cx++) put(cx, cy, KEEP);
  const [fx, fy] = d.flame; for (let i = 0; i < 2; i++) { put(fx + i, fy, KEEP); put(fx + i, fy + 1, SOLID); put(fx + i, fy + 2, SOLID); }   // only a brazier's foot is solid
  if (name === "barbican" && gateOpen) for (let cy = GATE.y0; cy <= GATE.y1; cy++) for (let cx = GATE.x0; cx <= GATE.x1; cx++) put(cx, cy, KEEP);
  return o;
}
/** Is a 16x16 box of feet in stone? */
export function blocked(st, x, feet) {
  if (x < 0 || x > 240 || feet < 8 || feet > 144) return true;
  for (let cy = feet >> 3; cy <= (feet + 15) >> 3; cy++) for (let cx = x >> 3; cx <= (x + 15) >> 3; cx++) if (st[cy * 32 + cx] === SOLID) return true;
  return false;
}
/** Where leaving `name` by `way` from x,feet brings you in, or null. The game's cross_to(). */
export function cross(name, way, x, feet, gateOpen) {
  const link = WORLD[name].exits[way]; if (!link) return null;
  const byDoor = link[0] === "^", room = byDoor ? link.slice(1) : link, st = states(room, gateOpen);
  if (way === WEST) x = 240; else if (way === EAST) x = 0; else feet = byDoor || way === SOUTH ? WORLD[room].north : 144;
  for (let d = 0; d <= 240; d += 2) for (const s of [d, -d]) { const [nx, nf] = way < 2 ? [x + s, feet] : [x, feet + s]; if (!blocked(st, nx, nf)) return { room, x: nx, feet: nf, byDoor }; }
  return null;
}
/** Every place a walk from here can reach, crossing rooms. */
export function flood(gateOpen, from = START) {
  const seen = new Map(ROOMS.map((r) => [r, new Set()])), st = Object.fromEntries(ROOMS.map((r) => [r, states(r, gateOpen)])), links = [], todo = [[from.room, from.x, from.feet]];
  const visit = (r, x, f) => { const k = f * 256 + x; if (!seen.get(r).has(k)) { seen.get(r).add(k); todo.push([r, x, f]); } };
  visit(from.room, from.x, from.feet); todo.shift();
  while (todo.length) {
    const [r, x, f] = todo.pop();
    for (const [dx, dy] of [[2, 0], [-2, 0], [0, 2], [0, -2]]) if (!blocked(st[r], x + dx, f + dy)) visit(r, x + dx, f + dy);
    for (const way of exitsAt(r, x, f)) { const a = cross(r, way, x, f, gateOpen); if (!a) { if (WORLD[r].exits[way]) throw new Error(`${r} exit ${way} at ${x},${f} arrives nowhere`); continue; } links.push([r, way, x, f, a]); visit(a.room, a.x, a.feet); }
  }
  return { seen, links };
}
/** The ways out that a push in that direction would take, standing here. */
export function exitsAt(r, x, feet) { const o = []; if (feet <= WORLD[r].north) o.push(NORTH); if (feet >= 144) o.push(SOUTH); if (x === 0) o.push(WEST); if (x === 240) o.push(EAST); return o; }

export function check() {
  const shut = flood(false), open = flood(true), say = [];
  const pieceAt = (w, r) => { const [cx, cy] = WORLD[r].piece; return [...w.seen.get(r)].some((k) => Math.abs((k & 255) - cx * 8) < 14 && (k >> 8) <= cy * 8 + 7 && (k >> 8) + 16 > cy * 8); };
  for (const r of ["hall", "undercroft"]) if (shut.seen.get(r).size) say.push(`${r} can be reached with the gate shut`);
  for (const r of ROOMS) if (!open.seen.get(r).size) say.push(`${r} cannot be reached`);
  for (const r of ["bailey", "curtain2"]) if (!pieceAt(shut, r)) say.push(`the piece in ${r} cannot be reached`);
  for (const r of ["hall", "undercroft"]) if (!pieceAt(open, r)) say.push(`the piece in ${r} cannot be reached`);
  const back = [SOUTH, NORTH, EAST, WEST];
  for (const [r, way, x, f, a] of open.links) {
    const rev = a.byDoor ? NORTH : back[way];
    if (!exitsAt(a.room, a.x, a.feet).includes(rev)) say.push(`${r} exit ${way} at ${x},${f} does not arrive at a way back`);
    else if (cross(a.room, rev, a.x, a.feet, true)?.room !== r) say.push(`${r} exit ${way} at ${x},${f}: turning round leads elsewhere`);
  }
  // nobody walks off an edge of the drawing where there is no exit
  for (const r of ROOMS) for (const k of open.seen.get(r)) for (const way of exitsAt(r, k & 255, k >> 8)) if (!WORLD[r].exits[way]) say.push(`${r} is open at edge ${way} but leads nowhere`);
  // and the creature starts on open floor, a clear distance from every arrival
  for (const r of ROOMS) { const [, fx, fy] = WORLD[r].foe, st = states(r); if (blocked(st, fx, fy)) say.push(`${r}: creature starts in stone`); for (const [, , , , a] of open.links) if (a.room === r && Math.hypot(a.x - fx, a.feet - fy) < 28) say.push(`${r}: creature starts on top of an arrival at ${a.x},${a.feet}`); }
  return { problems: [...new Set(say)], links: open.links };
}
