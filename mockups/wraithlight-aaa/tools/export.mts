// Writes data/ from the game itself: the ground, what stands on it, and the game itself.
//   node --no-warnings --import ./tools/hook.mjs tools/export.mts [stills]
// With "stills" it does the two pictures' data again as well, which nothing should need.
import { writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { ARCHES, CAMP_POS, CIRCLE_POS, GRAVES_POS, HERMITAGE_POS, KEEP_BOXES, KEEP_GATE_Y, ROOKERY_POS, VILLAGE_POS, archPosts, featuresNear, isWater, onLava } from "@/lib/rpg/world";
import { terrainHeight } from "@/lib/rpg/terrain";
import { offTrack } from "@/lib/rpg/lands";
import { steadyNoise } from "@/lib/rpg/dither";
import { hash } from "@/lib/rpg/screen";
import { DARK_BOXES, FANGS } from "@/lib/rpg/darktower";
import { SHRINE } from "@/lib/rpg/cliff";
import { CLIFF_AT, CLIFF_D, CLIFF_TOP, CLIFF_W, rockAt } from "@/lib/rpg/cliffrock";
import { LAMP_SPOTS } from "@/lib/rpg/lamplight";
import { BONES_POS, FORT_POS, FROST_POS, HOLLOW_POS, LASTPOST_POS, LOOKOUT_POS, OASIS_POS, POOL_POS, RAIDERS_POS, REEDCUTTER_POS, STATUES_POS, WATCHTOWER_POS } from "@/lib/rpg/lands";
import { STANDING_BONES, alongRib } from "@/lib/rpg/desert";
import { FORT_BOXES, WATCHTOWER_BOXES } from "@/lib/rpg/ruins";
import { BORDERS } from "@/lib/rpg/borders";
import { WRAITH } from "@/lib/rpg/wraith-art.generated";
// @ts-ignore
import { pack } from "./pack.mjs";

const here = (p: string) => fileURLToPath(new URL(p, import.meta.url));
const names = new Map<any, string>();
for (const m of ["flora", "scenery", "props", "bestiary", "art", "assets", "bones"]) {
  const mod: any = await import(`@/lib/rpg/${m}`);
  for (const k in mod) { const v = mod[k]; if (Array.isArray(v)) v.forEach((e, i) => { if (e && typeof e === "object" && !names.has(e)) names.set(e, k + i); }); if (v && typeof v === "object" && !names.has(v)) names.set(v, k); }
}
const broad = steadyNoise(hash, 118), small = steadyNoise(hash, 31);
const lay = (x: number, y: number) => broad(x + 910, y - 370) * 0.72 + small(x, y + 50) * 0.28;
const b64 = (a: any) => Buffer.from(a.buffer, a.byteOffset, a.byteLength).toString("base64");
/** Heights in sixty-fourths, then how heathery, how far off a track, and whether it is water. */
function field(cx: number, cy: number, n: number, step: number) {
  const h = new Int16Array(n * n), s = new Uint8Array(n * n * 4), x0 = cx - (n / 2) * step, y0 = cy - (n / 2) * step;
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const x = x0 + i * step, y = y0 + j * step, k = j * n + i;
    h[k] = Math.max(-32767, Math.min(32767, Math.round(terrainHeight(x, y) * 64)));
    s[k * 4] = Math.round(Math.max(0, Math.min(1, lay(x, y))) * 255);
    s[k * 4 + 1] = Math.round(Math.max(0, Math.min(63, offTrack(x, y))) * 4);
    s[k * 4 + 2] = isWater(x, y) ? 255 : 0; s[k * 4 + 3] = 255;
  }
  return { x0, y0, n, step, h: b64(h), s: b64(s) };
}
const feats = (cx: number, cy: number, r: number) => featuresNear(cx, cy, r).filter((f: any) => Math.hypot(f.x - cx, f.y - cy) < r).map((f: any) => {
  const n = f.arch ? "ARCH" : names.get(f.lod?.[0]?.sprite ?? f.sprite) ?? f.id ?? "?";
  return [n, Math.round(f.x), Math.round(f.y), Math.round(f.height), ...(f.arch ? [f.arch.turn, f.arch.half, f.arch.girth, f.arch.slab] : [])];
});
const box = (b: any) => [b.x, b.y, b.w, b.d, b.base, b.top, b.detail].map((v) => (typeof v === "number" ? Math.round(v * 10) / 10 : v));
const put = (name: string, about: string, v: unknown) => { const s = `// ${about}\nwindow.${name.toUpperCase()}=${JSON.stringify(v)};\n`; writeFileSync(here(`../data/${name}.js`), s); console.log(name, (s.length / 1e6).toFixed(2) + " MB"); };

// The part he can go about in: from the south end of the road up to the keep.
const walls = KEEP_BOXES.filter((b: any) => b.base === 0 && !["door", "timberDoor", "opening"].includes(b.detail)).map((b: any) => [b.x, b.y, b.w, b.d]);
put("glide", "Taken from lib/rpg by tools/export.mts: the ground from the south road to the keep, and what is in his way there.", {
  fine: field(-110, 1150, 448, 8), far: field(-110, 1150, 256, 56), feats: feats(-110, 1150, 2350), keep: KEEP_BOXES.map(box), dark: DARK_BOXES.map(box), fangs: FANGS,
  walls: [...walls, [0, KEEP_GATE_Y + 10, 60, 40]], posts: ARCHES.flatMap((a) => archPosts(a).map((p) => [p.x, p.y, a.girth * 0.8])),
  start: { x: 0, y: 40, yaw: 0 }, places: { camp: CAMP_POS, circle: CIRCLE_POS, graves: GRAVES_POS, rookery: ROOKERY_POS, gate: { x: 0, y: KEEP_GATE_Y }, village: VILLAGE_POS, hermitage: HERMITAGE_POS },
});

// The south, for whoever loads it as well (sands.js): the same ground to the same eight paces, but far enough every way to have
// the desert on it, and what stands south of all that is in the file before. The bones are given as lines down the middle of them.
const first = new Set(feats(-110, 1150, 2350).map(String));
put("south", "Taken from lib/rpg by tools/export.mts: the ground from the keep to the haunted desert, and what stands in the south of it.", {
  fine: field(-110, -2, 752, 8), feats: feats(-100, -1400, 1900).filter((f) => !first.has(String(f)) && (f[2] as number) < 0),
  bones: STANDING_BONES.map((r) => ({ x: r.x, y: r.y, dark: !!r.dark, line: Array.from({ length: 13 }, (_, i) => { const { lean, up, thick } = alongRib(r, i / 12); return [r.x + r.inX * lean, r.y + r.inY * lean, up, thick].map((v) => Math.round(v * 100) / 100); }) })),
  gorge: BORDERS.filter((b) => b.bar === "gorge").map(({ half, line, crossings }) => ({ half, line, crossings })), places: { oasis: OASIS_POS, pool: POOL_POS, bones: BONES_POS },
});

// The mire, for whoever loads it as well (mire.js): what stands in it that is in neither of the files before. The ground of it is in the south's.
{ const had = new Set([...feats(-110, 1150, 2350), ...feats(-100, -1400, 1900)].map(String)), river = BORDERS.find((b) => b.bar === "river")!;
  put("mire", "Taken from lib/rpg by tools/export.mts: what stands in the mire, west of the river, and the river itself.", {
    feats: feats(-2500, 900, 900).filter((f) => !had.has(String(f)) && (f[1] as number) < -1500), river: { half: river.half, line: river.line, crossings: river.crossings }, places: { reedcutter: REEDCUTTER_POS, hollow: HOLLOW_POS },
  }); }

// The burnt land, for whoever loads it as well (waste.js): the south's ground goes on a little further east and north, and only what is new of it is here;
// what stands there, the river of fire, and every place in it that is alight, as a number in the wider ground.
{ const had = new Set([...feats(-110, 1150, 2350), ...feats(-100, -1400, 1900), ...feats(-2500, 900, 900)].map(String)), fire = BORDERS.find((b) => b.bar === "fire")!, N = 802, x0 = -110 - 376 * 8, y0 = -2 - 376 * 8, h: number[] = [], s: number[] = [], lava: number[] = [];
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const x = x0 + i * 8, y = y0 + j * 8; if (x > 2000 && y > 0 && y < 2400 && onLava(x, y)) lava.push(j * N + i); if (i < 752 && j < 752) continue; h.push(Math.round(terrainHeight(x, y) * 64)); s.push(Math.round(Math.max(0, Math.min(1, lay(x, y))) * 255), Math.round(Math.max(0, Math.min(63, offTrack(x, y))) * 4), isWater(x, y) ? 255 : 0); }
  put("waste", "Taken from lib/rpg by tools/export.mts: the burnt land, east of the river of fire, and the river itself.", {
    n: N, was: 752, h: b64(Int16Array.from(h)), s: b64(Uint8Array.from(s)), lava, feats: feats(2600, 1050, 1000).filter((f) => !had.has(String(f)) && (f[1] as number) > 1700),
    fire: { half: fire.half, line: fire.line, crossings: fire.crossings }, places: { soldier: LASTPOST_POS, raiders: RAIDERS_POS, statues: STATUES_POS },
  }); }

// The burnt fort, for whoever loads it as well (waste.js, fort.js): the same ground again a little further yet, since the last of it stops at the gate.
{ const had = new Set([...feats(-110, 1150, 2350), ...feats(-100, -1400, 1900), ...feats(-2500, 900, 900), ...feats(2600, 1050, 1000)].map(String)), M = 802, N = 864, x0 = -110 - 376 * 8, y0 = -2 - 376 * 8, h: number[] = [], s: number[] = [], lava: number[] = [];
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const x = x0 + i * 8, y = y0 + j * 8; if (i < M && j < M) continue; if (x > 2000 && y > 0 && y < 3000 && onLava(x, y)) lava.push(j * N + i); h.push(Math.round(terrainHeight(x, y) * 64)); s.push(Math.round(Math.max(0, Math.min(1, lay(x, y))) * 255), Math.round(Math.max(0, Math.min(63, offTrack(x, y))) * 4), isWater(x, y) ? 255 : 0); }
  put("fort", "Taken from lib/rpg by tools/export.mts: the ground round the burnt fort, and what stands on it.", {
    n: N, was: M, h: b64(Int16Array.from(h)), s: b64(Uint8Array.from(s)), lava, feats: feats(3200, 1800, 900).filter((f) => !had.has(String(f)) && (f[1] as number) > 2300), at: FORT_POS, walls: FORT_BOXES.map(box),
  }); }

// The fells, for whoever loads them as well (waste.js, fells.js): the same ground a last strip further, over the ridge in the north by the pass, as far as the watchtower.
{ const had = new Set([...feats(-110, 1150, 2350), ...feats(-100, -1400, 1900), ...feats(-2500, 900, 900), ...feats(2600, 1050, 1000), ...feats(3200, 1800, 900)].map(String)), M = 864, N = 1000, x0 = -110 - 376 * 8, y0 = -2 - 376 * 8, h: number[] = [], s: number[] = [];
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const x = x0 + i * 8, y = y0 + j * 8; if (i < M && j < M) continue; h.push(Math.round(terrainHeight(x, y) * 64)); s.push(Math.round(Math.max(0, Math.min(1, lay(x, y))) * 255), Math.round(Math.max(0, Math.min(63, offTrack(x, y))) * 4), isWater(x, y) ? 255 : 0); }
  const ridge = BORDERS.find((b) => b.bar === "ridge")!;
  put("fells", "Taken from lib/rpg by tools/export.mts: the fells, north of the ridge, and what stands in them.", {
    n: N, was: M, h: b64(Int16Array.from(h)), s: b64(Uint8Array.from(s)), lava: [], feats: feats(300, 3900, 1200).filter((f) => !had.has(String(f)) && (f[2] as number) > 2900),
    ridge: { half: ridge.half, line: ridge.line, crossings: ridge.crossings }, places: { lookout: LOOKOUT_POS, tower: WATCHTOWER_POS, frost: FROST_POS }, walls: WATCHTOWER_BOXES.map(box),
  }); }

// The game itself, all of it that runs without a page: who is where, who sees whom, what a blow does, and its sounds.
const { modules, text } = pack("RPG", ["game", "sound", "voices", "footing", "projection"], "Made by tools/export.mts out of lib/rpg. Change that, not this.",
  // The painted wraith is two thirds of a megabyte, and the page has a wraith of its own.
  { "lib/rpg/wraith-art.generated": `exports.WRAITH_RGB = []; exports.WRAITH = ${JSON.stringify({ acts: Object.fromEntries(Object.entries(WRAITH.acts).map(([k, a]) => [k, { frames: a.frames, seconds: a.seconds }])) })};` });
writeFileSync(here("../data/rpg.js"), text);
console.log("rpg", modules.length, "modules", (text.length / 1e6).toFixed(2) + " MB");

if (process.argv.includes("stills")) {
  put("moor", "Taken from lib/rpg: the game's own ground, trees and stones.", { fine: field(0, 1500, 320, 8), far: field(0, 1500, 256, 56), feats: feats(0, 1400, 2300), keep: KEEP_BOXES.map(box), dark: DARK_BOXES.map(box), fangs: FANGS });
  const st = 2, nx = CLIFF_W / st + 1, ny = CLIFF_D / st + 1, h = new Int16Array(nx * ny);
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) h[j * nx + i] = Math.round(rockAt(i * st, j * st) * 64);
  put("cliff", "Taken from lib/rpg: the Lamplighter's cliff, its lamps and the moor below it.", { at: CLIFF_AT, w: CLIFF_W, d: CLIFF_D, top: CLIFF_TOP, step: st, nx, ny, h: b64(h), lamps: LAMP_SPOTS, shrine: SHRINE, fine: field(-1225, 700, 256, 10), far: field(-1225, 900, 256, 56), feats: feats(-1225, 700, 2000), dark: DARK_BOXES.map(box), fangs: FANGS });
}
