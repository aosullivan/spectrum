// Turn a High Keep room into C, writing the generated block of games/barrowkeep.c.
//
// The room is not redrawn in C. It is the mockup's own pixels, cut into 8x8
// cells, so the game cannot drift from the art. One-room format: every cell
// index is stored plainly. Packing for sixty rooms comes with the world.
import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { Screen, WHT, RED, YEL, CYA, BR } from "./screen.mjs";
import * as A from "./art.mjs";
import { curtain, maps, CURTAIN } from "./highkeep.mjs";

const ROOT = path.resolve(import.meta.dirname, "../..");
export function bareRoom() { const s = new Screen(); s.play = true; s.bare = true; curtain(s); s.finish("curtain (bare)"); return s; }
export function cellBytes(s, cx, cy) { const o = []; for (let j = 0; j < 8; j++) { let b = 0; for (let i = 0; i < 8; i++) if (s.get(cx * 8 + i, cy * 8 + j)) b |= 0x80 >> i; o.push(b); } return o; }
/** Our ink number to a Spectrum attribute: bright moves from bit 3 to bit 6, paper stays black. */
export const attrOf = (a) => (a & 7) | (a & 8 ? 0x40 : 0);

function generate() {
  const s = bareRoom(), chars = [], attrs = [], seen = new Map(), map = [];
  const add = (bytes, attr) => { const k = bytes.join() + "/" + attr; if (!seen.has(k)) { seen.set(k, chars.length); chars.push(bytes); attrs.push(attr); } return seen.get(k); };
  add([0, 0, 0, 0, 0, 0, 0, 0], 0);
  for (let cy = 0; cy < 24; cy++) for (let cx = 0; cx < 32; cx++) map.push(add(cellBytes(s, cx, cy), attrOf(s.attr[cy * 32 + cx])));
  const lift = (rows, ink) => { const t = new Screen(); t.stamp(0, 0, rows, ink); const w = Math.ceil(rows[0].length / 8), h = Math.ceil(rows.length / 8), o = []; for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) o.push(add(cellBytes(t, x, y), attrOf(ink))); return o; };
  const shard = lift(A.SHARD, YEL | BR), heart = lift(A.HEART, RED | BR)[0], heartOut = lift(A.HEART_OUT, RED | BR)[0], helm = lift(A.HELM, WHT)[0];
  const crown = [0, 1, 2, 3].map((i) => lift(A.CROWN.map((r) => r.slice(i * 8, i * 8 + 8)), YEL | BR));
  const digit = [..."0123456789"].map((d) => { const t = new Screen(); A.text(t, 0, 0, d, CYA); return add(cellBytes(t, 0, 0), attrOf(CYA)); });
  if (chars.length > 256) throw new Error(`${chars.length} cells will not fit a byte index`);

  const m = maps.curtain, bits = (f) => m.map((r) => "0x" + [...r].reduce((a, c, i) => a | (f(c) ? 0x8000 >> i : 0), 0).toString(16).padStart(4, "0"));
  // Ink and cut masks. The cut is the ink fattened by one pixel: walk() in screen.mjs.
  const sprite = (name, rows) => {
    const w = rows[0].length, on = (x, y) => rows[y]?.[x] === "#", o = [];
    if (w % 8) throw new Error(name);
    for (let y = 0; y < rows.length; y++) for (let b = 0; b < w; b += 8) { let ink = 0, cut = 0; for (let i = 0; i < 8; i++) { const x = b + i, k = 0x80 >> i; if (on(x, y)) ink |= k; if (on(x, y) || on(x - 1, y) || on(x + 1, y) || on(x, y - 1) || on(x, y + 1)) cut |= k; } o.push(cut, ink); }
    return arr(name, o);
  };
  const arr = (name, v, type = "uint8_t") => `static const ${type} ${name}[${v.length}] = {\n${v.reduce((l, x, i) => (i % 16 ? (l[l.length - 1] += `,${x}`) : l.push(`    ${x}`), l), []).join(",\n")}\n};`;
  const pair = (n, r) => [sprite(`${n}_R`, r), sprite(`${n}_L`, A.mirror(r))];
  const d = CURTAIN.curtain;
  return [
    `#define CHAR_COUNT ${chars.length}`, arr("CHAR_BITS", chars.flat()), arr("CHAR_ATTR", attrs), arr("ROOM_MAP", map),
    arr("ROOM_WALL", bits((c) => c === "W"), "uint16_t"), arr("ROOM_DOOR", bits((c) => c === "D"), "uint16_t"),
    `#define FLAME_CX ${d.flame[0]}`, `#define FLAME_CY ${d.flame[1]}`, `#define SHARD_CX ${d.shard[0]}`, `#define SHARD_CY ${d.shard[1]}`,
    arr("SHARD_CHARS", shard), `#define CH_HEART ${heart}`, `#define CH_HEART_OUT ${heartOut}`, `#define CH_HELM ${helm}`,
    arr("CROWN_CHARS", crown.flat()), arr("DIGIT_CHARS", digit),
    ...pair("HERO_STAND", A.HERO), ...pair("HERO_PASS", A.HERO_PASS), ...pair("HERO_STRIDE", A.HERO_STRIDE), ...pair("HERO_SWING", A.HERO_SWING),
    // the boar was drawn facing left
    sprite("BOAR_A_L", A.BOAR), sprite("BOAR_A_R", A.mirror(A.BOAR)), sprite("BOAR_B_L", A.BOAR_TROT), sprite("BOAR_B_R", A.mirror(A.BOAR_TROT)),
  ].join("\n");
}
if (import.meta.main) {
  const file = path.join(ROOT, "games", "barrowkeep.c"), src = readFileSync(file, "utf8");
  const a = "/* BEGIN GENERATED ART - scripts/barrowkeep-v4/export.mjs */", b = "/* END GENERATED ART */";
  const i = src.indexOf(a), j = src.indexOf(b); if (i < 0 || j < 0) throw new Error("no generated-art markers in games/barrowkeep.c");
  const out = generate(); writeFileSync(file, src.slice(0, i) + a + "\n" + out + "\n" + src.slice(j));
  console.log(`art: ${/CHAR_COUNT (\d+)/.exec(out)[1]} cells -> games/barrowkeep.c`);
}
