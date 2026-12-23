// node scripts/barrowkeep-v4/render.mjs [look ...]   -> docs/maze/v4-<look>-<room>.png
import { Screen, png, W, H } from "./screen.mjs";
import { ROOMS, narrow } from "./rooms.mjs";
import * as A from "./art.mjs";
// --play: everyone mid-stride, off the 8px grid, on each look's busiest floor.
const play = process.argv.includes("--play"), args = process.argv.slice(2).filter((a) => !a.startsWith("--"));
const STRIDE = {
  "torchlight-hall": [[A.HERO, 61, 35, 15], [A.HOUND, 187, 37, 10], [A.STALKER, 157, 101, 11]],
  "torchlight-bailey": [[A.HERO, 109, 109, 15], [A.BOAR, 203, 37, 10], [A.STALKER, 69, 109, 11]],
  // High Keep is tested hard against the faces: feet stop at the wall, heads do not
  "highkeep-hall": [[A.STALKER, 65, 41, 11], [A.HERO, 37, 45, 15], [A.GUARD, 125, 41, 10], [A.GUARD, 37, 105, 10], [A.HERO, 161, 105, 15]],
  "highkeep-bailey": [[A.HERO, 21, 41, 15], [A.BOAR, 187, 57, 10], [A.STALKER, 109, 105, 11]],
  "highkeep-curtain": [[A.HERO, 61, 41, 15], [A.STALKER, 137, 41, 11], [A.HOUND, 203, 53, 10], [A.GUARD, 101, 105, 10]],
  "highkeep-barbican": [[A.HERO, 109, 57, 15], [A.GUARD, 45, 57, 10], [A.STALKER, 131, 99, 11]],
  "highkeep-undercroft": [[A.HERO, 109, 41, 15], [A.STALKER, 171, 109, 11], [A.BAT, 211, 53, 10]],
  "knotwork-hall": [[A.HERO, 109, 45, 15], [A.HOUND, 133, 59, 10], [A.STALKER, 61, 35, 11]],
  "knotwork-bailey": [[A.HERO, 51, 85, 15], [A.BOAR, 153, 105, 10], [A.STALKER, 189, 107, 11]],
};
const looks = args.length ? args : play ? ["torchlight", "highkeep", "knotwork"] : ["torchlight", "highkeep", "knotwork", "title"];
let bad = 0;
for (const look of looks) {
  const mod = await import(`./${look}.mjs`);
  for (const room of Object.keys(mod)) {
    if (typeof mod[room] !== "function" || !(mod.maps?.[room] ?? ROOMS[room] ?? room === "title")) continue;
    const s = new Screen(); s.play = play; mod[room](s);
    if (play) for (const [r, x, y, c] of STRIDE[`${look}-${room}`] ?? []) { for (let i = 0; i < 640; i++) for (let k = 0; k < 64; k++) { const q = ((i >> 5) * 8 + (k >> 3)) * 256 + (i & 31) * 8 + (k & 7); if (s.p[q] === 16) s.p[q] = s.light[i]; } s.walk(x, y, r, c, mod.maps?.[room] ?? ROOMS[room].map, !process.argv.includes("--tint")); }
    bad += s.finish(`${look}-${room}`);
    png(`docs/maze/v4-${play ? "play-" : ""}${look === room ? room : `${look}-${room}`}.png`, W, H, s.rgb(), 3);
    const map = mod.maps?.[room] ?? ROOMS[room]?.map; if (map) { const n = narrow(map); if (n.length) { bad++; console.log("   lane under 32px at", JSON.stringify(n)); } }
  }
}
process.exitCode = bad ? 1 : 0;
