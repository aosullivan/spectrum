// Packs photographed surfaces for the page.   node tools/surfaces.mjs <folder of <name>_Diffuse/_nor_gl/_arm.jpg> <out.js>
// They are Poly Haven's, and free of any claim (CC0). Out come two pictures of each: its colour, and under one another in
// grey its slope across, its slope up, how rough it is and how much light gets in. Wants ffmpeg and cwebp.
import { execFile } from "node:child_process"; import { promisify } from "node:util"; import { writeFileSync, readFileSync, mkdtempSync, rmSync } from "node:fs"; import { tmpdir } from "node:os"; import { join } from "node:path";
const run = promisify(execFile), [, , dir, out] = process.argv, N = 1024, tmp = mkdtempSync(join(tmpdir(), "surf-"));
const NAMES = ["white_rough_plaster", "weathered_planks", "stone_wall_04", "cobblestone_floor_08", "roof_slates_02", "snow_02"];
const raw = async (f) => (await run("ffmpeg", ["-loglevel", "error", "-i", f, "-f", "rawvideo", "-pix_fmt", "rgb24", "-"], { encoding: "buffer", maxBuffer: 1e8 })).stdout;
const webp = async (name, w, h, px, q) => { const a = join(tmp, name + ".ppm"), z = join(tmp, name + ".webp"); writeFileSync(a, Buffer.concat([Buffer.from(`P6\n${w} ${h}\n255\n`), px])); await run("cwebp", ["-quiet", "-m", "6", "-sharp_yuv", "-q", String(q), a, "-o", z]); return readFileSync(z); };
const one = async (name) => {
  const [c, n, a] = await Promise.all(["Diffuse", "nor_gl", "arm"].map((k) => raw(join(dir, `${name}_${k}.jpg`)))), g = Buffer.alloc(N * N * 4 * 3), m = [0, 0, 0];
  for (let i = 0; i < N * N; i++) { const v = [n[i * 3], n[i * 3 + 1], a[i * 3 + 1], a[i * 3]]; for (let k = 0; k < 4; k++) g.fill(v[k], (k * N * N + i) * 3, (k * N * N + i) * 3 + 3); for (let k = 0; k < 3; k++) m[k] += (c[i * 3 + k] / 255) ** 2.2; }
  const [hue, lie] = await Promise.all([webp(name + "c", N, N, c, 80), webp(name + "g", N, N * 4, g, 74)]); console.log(name.padEnd(24), (hue.length / 1024) | 0, "KB", (lie.length / 1024) | 0, "KB");
  return { name, mean: m.map((v) => +(v / N / N).toFixed(4)), hue: hue.toString("base64"), lie: lie.toString("base64") };
};
const all = await Promise.all(NAMES.map(one)); rmSync(tmp, { recursive: true, force: true });
writeFileSync(out, `// Photographed surfaces from Poly Haven (polyhaven.com), CC0. Packed by tools/surfaces.mjs.\n"use strict";\nWL.surf = ${JSON.stringify(all)};\n`);
console.log(all.map((a) => a.name + " " + a.mean).join("\n"));
