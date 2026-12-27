// Cuts the head off one of Microsoft's Rocketbox people and packs it for the page.
//   node tools/head.mjs <folder with the four files> <name>        e.g.  ~/Downloads/inn Male_Adult_14
// The folder wants <name>_facial.fbx and the _head_color, _head_normal and _head_specular pictures that go with it. They are
// at github.com/microsoft/Microsoft-Rocketbox under Assets/Avatars, about 40 MB a person, and are not kept here. Wants cwebp.
// Out comes data/heads/<name>.js: the points, the few expressions the game uses, the skin, and how it lies (a slope each way, and
// how much it shines). Centimetres, from the point between the eyes, facing -z, with +x to the right hand, as everybody else is.
import { readFileSync, writeFileSync, readdirSync, mkdtempSync, rmSync, mkdirSync } from "node:fs";
import { inflateSync } from "node:zlib"; import { execFileSync } from "node:child_process"; import { tmpdir } from "node:os"; import { join } from "node:path"; import { fileURLToPath } from "node:url";

/** A binary FBX file, as a tree of { name, props, kids }. */
function fbx(file) {
  const b = readFileSync(file); if (b.toString("latin1", 0, 18) !== "Kaydara FBX Binary") throw new Error("not a binary FBX");
  const wide = b.readUInt32LE(23) >= 7500, W = wide ? 8 : 4, num = (o) => (wide ? Number(b.readBigUInt64LE(o)) : b.readUInt32LE(o));
  const list = (o, size, get) => { const n = b.readUInt32LE(o), len = b.readUInt32LE(o + 8), raw = b.subarray(o + 12, o + 12 + len), d = b.readUInt32LE(o + 4) ? inflateSync(raw) : raw; return [Array.from({ length: n }, (_, i) => get(d, i * size)), o + 12 + len]; };
  const one = { Y: [2, (o) => b.readInt16LE(o)], C: [1, (o) => b[o]], B: [1, (o) => b[o]], I: [4, (o) => b.readInt32LE(o)], F: [4, (o) => b.readFloatLE(o)], D: [8, (o) => b.readDoubleLE(o)], L: [8, (o) => b.readBigInt64LE(o)] };
  const many = { f: [4, (d, i) => d.readFloatLE(i)], d: [8, (d, i) => d.readDoubleLE(i)], i: [4, (d, i) => d.readInt32LE(i)], l: [8, (d, i) => d.readBigInt64LE(i)], b: [1, (d, i) => d[i]], c: [1, (d, i) => d[i]] };
  const prop = (o) => { const t = String.fromCharCode(b[o++]); if (one[t]) return [one[t][1](o), o + one[t][0]]; if (many[t]) return list(o, ...many[t]); const n = b.readUInt32LE(o); return [t === "S" ? b.toString("latin1", o + 4, o + 4 + n) : null, o + 4 + n]; };
  const node = (o) => { const end = num(o); if (!end) return null; const n = num(o + W), l = b[o + 3 * W], name = b.toString("latin1", o + 3 * W + 1, o + 3 * W + 1 + l), props = [], kids = []; let p = o + 3 * W + 1 + l; for (let i = 0; i < n; i++) { const [v, q] = prop(p); props.push(v); p = q; } while (p < end) { const k = node(p); if (!k) break; kids.push(k[0]); p = k[1]; } return [{ name, props, kids }, end]; };
  const top = []; for (let o = 27, k; (k = node(o)); o = k[1]) top.push(k[0]); return top;
}
const kid = (n, name) => n?.kids.find((k) => k.name === name), kids = (n, name) => n.kids.filter((k) => k.name === name), called = (o) => o.props[1].split("\0")[0];

const [, , dir, name] = process.argv; if (!dir || !name) throw new Error("node tools/head.mjs <folder> <name>");
const top = fbx(join(dir, `${name}_facial.fbx`)), O = top.find((t) => t.name === "Objects"), under = new Map(); for (const c of top.find((t) => t.name === "Connections").kids) { const [, a, b] = c.props.map(String); under.set(b, [...(under.get(b) ?? []), a]); }
const byId = new Map(O.kids.map((o) => [String(o.props[0]), o])), below = (o, what) => (under.get(String(o.props[0])) ?? []).map((a) => byId.get(a)).filter((q) => q?.name === what);
const g = kids(O, "Geometry").find((q) => q.props[2] === "Mesh"), V = kid(g, "Vertices").props[0], I = kid(g, "PolygonVertexIndex").props[0], NV = kid(kid(g, "LayerElementNormal"), "Normals").props[0], ul = kid(g, "LayerElementUV"), UV = kid(ul, "UV").props[0], UI = kid(ul, "UVIndex").props[0], M = kid(kid(g, "LayerElementMaterial"), "Materials").props[0];
const head = below(kids(O, "Model").find((m) => m.props[2] === "Mesh"), "Material").findIndex((m) => /head/i.test(called(m))); if (head < 0) throw new Error("no head among what it is made of");

// The joints. Everything in the face goes with the head: it is the expressions that move it, not these.
const bones = new Map(); for (const c of kids(O, "Deformer").filter((d) => d.props[2] === "Cluster")) { const b = called(below(c, "Model")[0]).replace("Bip01 ", ""); bones.set(b, { at: kid(c, "TransformLink").props[0].slice(12, 15), ix: kid(c, "Indexes")?.props[0] ?? [], w: kid(c, "Weights")?.props[0] ?? [] }); }
const mid = [0, bones.get("REye").at[1], -bones.get("REye").at[2]], turn = (x, y, z) => [-x, z - mid[1], y - mid[2]], joint = (b) => { const [x, y, z] = bones.get(b).at; return [-x, y - mid[1], -z - mid[2]]; };
const ON = ["head", "neck", "chest", "eyeL", "eyeR"], where = (b) => (b === "REye" ? 4 : b === "LEye" ? 3 : b === "Neck" ? 1 : /Spine|Clavicle|UpperArm/.test(b) ? 2 : 0), n = V.length / 3, W = Array.from({ length: n }, () => [0, 0, 0, 0, 0]); for (const [b, { ix, w }] of bones) ix.forEach((p, i) => (W[p][where(b)] += w[i]));
// What he does with his face. Some are several of theirs put together.
const SHAPES = { aa: { AA_VI_10_aa: 1 }, oh: { AA_VI_13_O: 1 }, ee: { AA_VI_12_I: 1 }, shut: { AU_45_Blink: 1 }, smile: { AU_12_LipCornerPuller: 0.8, AU_06_CheekRaiser: 0.5 }, up: { AU_01_InnerBrowRaiser: 0.6, AU_02_OuterBrowRaiser: 0.6 }, down: { AU_04_BrowLowerer: 0.5 } };
const moved = Object.values(SHAPES).map((mix) => { const d = new Float64Array(n * 3); for (const s in mix) { const q = kids(O, "Geometry").find((o) => called(o) === s); if (!q) throw new Error("no " + s); const ds = kid(q, "Vertices").props[0]; kid(q, "Indexes").props[0].forEach((p, i) => { for (let k = 0; k < 3; k++) d[p * 3 + k] += ds[i * 3 + k] * mix[s]; }); } return d; });

const P = [], N = [], U = [], K = [], Wt = [], D = [], tri = [], seen = new Map(); let face = 0, poly = [];
I.forEach((q, i) => { const p = q < 0 ? ~q : q; if (M[face] === head) { const uv = [UV[UI[i] * 2], UV[UI[i] * 2 + 1]], nn = turn(...NV.slice(i * 3, i * 3 + 3)).map((v, k) => v + [0, mid[1], mid[2]][k]), key = [p, ...uv.map((v) => v.toFixed(5)), ...nn.map((v) => v.toFixed(2))].join(); if (!seen.has(key)) { seen.set(key, P.length); P.push(turn(V[p * 3], V[p * 3 + 1], V[p * 3 + 2])); N.push(nn); U.push(uv); const s = W[p].reduce((a, b) => a + b, 0) || 1; Wt.push(W[p].map((v) => v / s)); K.push(W[p][3] + W[p][4] > 0.5 ? 1 : uv[0] < 0.23 && uv[1] < 0.42 ? 2 : 0); D.push(moved.map((d) => [-d[p * 3], d[p * 3 + 2], d[p * 3 + 1]])); } poly.push(seen.get(key)); } if (q < 0) { for (let k = 2; k < poly.length; k++) tri.push(poly[0], poly[k - 1], poly[k]); poly = []; face++; } });

// How much of the sky each point can see past the rest of the face: the corners of the eyes, under the lids, behind the ears.
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const T = []; for (let i = 0; i < tri.length; i += 3) { const [a, b, c] = [P[tri[i]], P[tri[i + 1]], P[tri[i + 2]]]; T.push([a, sub(b, a), sub(c, a), K[tri[i]]]); }
const RAYS = 48, far = 5, ways = Array.from({ length: RAYS }, (_, i) => { const y = 1 - (2 * i + 1) / RAYS, r = Math.sqrt(1 - y * y), a = i * 2.39996; return [Math.cos(a) * r, y, Math.sin(a) * r]; });
const sees = P.map((p, i) => { const nn = N[i], o = p.map((v, k) => v + nn[k] * 0.06), close = T.filter(([a, , , k]) => Math.abs(a[0] - p[0]) < 7 && Math.abs(a[1] - p[1]) < 7 && Math.abs(a[2] - p[2]) < 7 && !(K[i] === 1 && k === 1)); let all = 0, open = 0; for (const d of ways) { const w = dot(d, nn); if (w < 0.1) continue; all += w; let near = far; for (const [a, e, f] of close) { const h = cross(d, f), det = dot(e, h); if (Math.abs(det) < 1e-9) continue; const s = sub(o, a), u = dot(s, h) / det; if (u < 0 || u > 1) continue; const q = cross(s, e), v = dot(d, q) / det; if (v < 0 || u + v > 1) continue; const t = dot(f, q) / det; if (t > 0.01 && t < near) near = t; } open += w * (near / far) ** 0.6; } return open / all; });

// The pictures: the skin as it is, and the other two in one.
const tga = (f) => { const b = readFileSync(f), w = b.readUInt16LE(12), h = b.readUInt16LE(14), s = b[16] / 8, down = !(b[17] & 32); if (b[2] !== 2) throw new Error("a kind of picture this does not read: " + f); return { w, h, at: (x, y, k) => b[18 + b[0] + ((down ? h - 1 - y : y) * w + x) * s + 2 - k] }; };
const file = (re) => { const f = readdirSync(dir).find((q) => re.test(q)); if (!f) throw new Error("no " + re); return tga(join(dir, f)); }, skin = file(/head_color\.tga$/i), slope = file(/head_normal\.tga$/i), shine = file(/head_specular\.tga$/i), tmp = mkdtempSync(join(tmpdir(), "head-"));
const webp = (w, h, get, ...how) => { const b = Buffer.alloc(w * h * 3); for (let y = 0, o = 0; y < h; y++) for (let x = 0; x < w; x++) for (let k = 0; k < 3; k++) b[o++] = get(x, y, k); const a = join(tmp, "a.ppm"), z = join(tmp, "a.webp"); writeFileSync(a, Buffer.concat([Buffer.from(`P6\n${w} ${h}\n255\n`), b])); execFileSync("cwebp", ["-quiet", "-m", "6", "-sharp_yuv", ...how, a, "-o", z]); return readFileSync(z).toString("base64"); };
const hue = webp(skin.w, skin.h, skin.at, "-q", "84"), lie = webp(slope.w, slope.h, (x, y, k) => (k < 2 ? slope.at(x, y, k) : shine.at(x, y, 1)), "-q", "86"); rmSync(tmp, { recursive: true });

const pack = (A, rows, k) => Buffer.from(new A(rows.flat(2).map((v) => Math.round(v * k))).buffer).toString("base64"), chin = Math.min(...P.filter((p, i) => Math.abs(p[0]) < 1 && p[2] < -1.5 && Wt[i][0] > 0.95).map((p) => p[1])), crown = Math.max(...P.map((p) => p[1]));
const out = { name, on: ON, shapes: Object.keys(SHAPES), eye: joint("REye"), jaw: joint("MJaw"), top: joint("Head"), neck: joint("Neck"), chin, crown, p: pack(Int16Array, P, 1000), n: pack(Int16Array, N, 32000), u: pack(Uint16Array, U, 65535), w: pack(Uint8Array, Wt, 255), k: pack(Uint8Array, K, 1), a: pack(Uint8Array, sees, 255), d: pack(Int16Array, D, 4000), i: pack(Uint16Array, tri, 1), hue, lie };
const notice = readFileSync(fileURLToPath(new URL("../data/heads/LICENSE.md", import.meta.url)), "utf8").trim(); mkdirSync(fileURLToPath(new URL("../data/heads/", import.meta.url)), { recursive: true });
const text = `// The head of ${name}, out of the Microsoft Rocketbox avatar library, cut down by tools/head.mjs.\n/*\n${notice}\n*/\n"use strict";\n(window.WL = window.WL || {}).heads = Object.assign(window.WL.heads || {}, { ${name}: ${JSON.stringify(out)} });\n`;
writeFileSync(fileURLToPath(new URL(`../data/heads/${name}.js`, import.meta.url)), text);
console.log(name, P.length, "points", tri.length / 3, "faces; chin", chin.toFixed(1), "crown", crown.toFixed(1), "eye", out.eye.map((v) => v.toFixed(2)).join(" "), "jaw", out.jaw.map((v) => v.toFixed(2)).join(" "), "neck", out.neck.map((v) => v.toFixed(2)).join(" "), "kinds", [0, 1, 2].map((q) => K.filter((k) => k === q).length).join("/"), "skin", (hue.length * 0.75 / 1e3).toFixed(0), "KB, lie", (lie.length * 0.75 / 1e3).toFixed(0), "KB, file", (text.length / 1e6).toFixed(2), "MB");
