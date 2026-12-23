// A 256x192 Spectrum screen that refuses to lie about colour.
//
// Every pixel is written with the ink it WANTS. At the end each 8x8 cell must
// have been asked for one ink only, or finish() reports a clash. The v3
// generator painted ink per cell after the fact, so it recoloured clashes
// silently and could not show whether a design was really drawable.
//
// Solid colour is laid over that with paint(): the cells of a wall or a tree are
// given both their colours, ink and paper, and what was drawn there keeps its shape.
import { deflateSync } from "node:zlib";
import { writeFileSync } from "node:fs";

export const W = 256, H = 192, CW = 32, CH = 24, PLAY = 20;
export const BLU = 1, RED = 2, MAG = 3, GRN = 4, CYA = 5, YEL = 6, WHT = 7, BR = 8;
/** Ink decided later by the light map. */
export const LIT = 16;

export class Screen {
  constructor() { this.p = new Uint8Array(W * H); this.light = new Uint8Array(CW * CH).fill(BLU); this.skin = new Int16Array(CW * CH).fill(-1); }
  /** Both colours of these cells. Ink 0 on a colour is black drawing on a solid; BRIGHT, on the ink, is for the pair. */
  paint(cx, cy, w, h, [ink, paper]) { for (let y = Math.max(0, cy); y < Math.min(CH, cy + h); y++) for (let x = Math.max(0, cx); x < Math.min(CW, cx + w); x++) this.skin[y * CW + x] = ink | (paper << 4); }
  /** Back to ink on black, each cell in what it was drawn with. */
  unpaint(cx, cy, w, h) { for (let y = cy; y < cy + h; y++) for (let x = cx; x < cx + w; x++) this.skin[y * CW + x] = -1; }
  set(x, y, c) { x |= 0; y |= 0; if (x >= 0 && y >= 0 && x < W && y < H) this.p[y * W + x] = c; }
  get(x, y) { return x >= 0 && y >= 0 && x < W && y < H ? this.p[y * W + x] : 0; }
  rect(x, y, w, h, c) { for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) this.set(x + i, y + j, c); }
  h(x, y, w, c) { this.rect(x, y, w, 1, c); }
  v(x, y, h, c) { this.rect(x, y, 1, h, c); }
  clearCells(cx, cy, w, h) { this.rect(cx * 8, cy * 8, w * 8, h * 8, 0); this.unpaint(cx, cy, w, h); }
  cellEmpty(cx, cy) { for (let j = 0; j < 8; j++) for (let i = 0; i < 8; i++) if (this.get(cx * 8 + i, cy * 8 + j)) return false; return true; }
  /** '#' sets, '.' clears when opaque, ' ' never touches. ink: number or one per cell row. */
  stamp(x, y, rows, ink, { opaque = false, flip = false } = {}) {
    rows.forEach((r, j) => {
      const c = Array.isArray(ink) ? ink[Math.min(ink.length - 1, j >> 3)] : ink;
      for (let i = 0; i < r.length; i++) {
        const ch = r[flip ? r.length - 1 - i : i];
        if (ch === "#") this.set(x + i, y + j, c); else if (opaque && ch === ".") this.set(x + i, y + j, 0);
      }
    });
  }
  /** Sprites own the cells they stand in, as the game does on black paper. */
  sprite(cx, cy, rows, ink, opt = {}) {
    this.clearCells(cx, cy, Math.ceil(rows[0].length / 8), Math.ceil(rows.length / 8));
    this.stamp(cx * 8, cy * 8, rows, ink, opt);
  }
  /** A character in play. Stills put it on the grid; render.mjs --play does not. */
  actor(cx, cy, rows, ink, opt) { if (!this.play) this.sprite(cx, cy, rows, ink, opt); }
  /** Something the player can take. The exported room leaves it out: it is not scenery. */
  pickup(cx, cy, rows, ink) { if (!this.bare) this.sprite(cx, cy, rows, ink); }
  /** What the game does mid-stride: a one-pixel black edge, and every cell touched takes the walker's ink. */
  walk(x, y, rows, ink, map, blank = true) {
    const on = (i, j) => rows[j]?.[i] === "#", w = rows[0].length;
    for (let cy = y >> 3; cy <= (y + rows.length - 1) >> 3; cy++) for (let cx = x >> 3; cx <= (x + w - 1) >> 3; cx++) for (let j = 0; j < 8; j++) for (let i = 0; i < 8; i++) if (this.get(cx * 8 + i, cy * 8 + j)) this.set(cx * 8 + i, cy * 8 + j, blank && map?.[cy >> 1]?.[cx >> 1] === "." ? 0 : ink);
    for (let j = -1; j <= rows.length; j++) for (let i = -1; i <= w; i++) if (on(i, j)) this.set(x + i, y + j, ink); else if (on(i - 1, j) || on(i + 1, j) || on(i, j - 1) || on(i, j + 1)) this.set(x + i, y + j, 0);
  }
  /** Call once the walls are up: anything already standing on open floor blocks a lane. */
  lanes(map) { let n = 0; const where = new Set(); for (let y = 0; y < 160; y++) for (let x = 0; x < W; x++) if (this.p[y * W + x] && map[y >> 4][x >> 4] === ".") { n++; where.add(`${x >> 4},${y >> 4}`); } this.over = n; this.overAt = [...where]; }
  finish(name) {
    const attr = new Uint8Array(CW * CH), clashes = []; let set = 0, dark = 0; const dens = [];
    for (let cy = 0; cy < CH; cy++) for (let cx = 0; cx < CW; cx++) {
      const seen = new Map();
      for (let j = 0; j < 8; j++) for (let i = 0; i < 8; i++) {
        let c = this.p[(cy * 8 + j) * W + cx * 8 + i]; if (!c) continue;
        if (c === LIT) c = this.light[cy * CW + cx];
        seen.set(c, (seen.get(c) ?? 0) + 1);
      }
      if (seen.size > 1) clashes.push(`${cx},${cy}:${[...seen.keys()].join("/")}`);
      let n = 0; for (const v of seen.values()) n += v;
      const skin = this.skin[cy * CW + cx]; if (skin >= 0) seen.size > 1 && clashes.pop();       // one ink now, whatever they were drawn in
      attr[cy * CW + cx] = skin >= 0 ? (skin >> 4 || seen.size ? skin : 0) : [...seen.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? 0;
      set += n; if (n < 32) dark++; if (n && cy < PLAY) dens.push(n / 64);
    }
    this.attr = attr;
    console.log(`${name.padEnd(20)} clash ${String(clashes.length).padStart(3)}  ink ${(set / W / H * 100).toFixed(0)}%  black-dominant cells ${(dark / 768 * 100).toFixed(0)}%  grit cells ${(dens.filter((d) => d >= 0.03 && d <= 0.15).length / 640 * 100).toFixed(0)}%  ink in lanes ${this.over ?? "-"}px` + (clashes.length ? `\n   ${clashes.slice(0, 24).join(" ")}` : ""));
    return clashes.length + (this.over ? 1 : 0);
  }
  rgb() {
    const o = Buffer.alloc(W * H * 3);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const q = this.attr[(y >> 3) * CW + (x >> 3)], a = (this.p[y * W + x] ? q & 7 : (q >> 4) & 7) | (q & 8), v = a & 8 ? 255 : 215, k = (y * W + x) * 3;
      o[k] = a & 2 ? v : 0; o[k + 1] = a & 4 ? v : 0; o[k + 2] = a & 1 ? v : 0;
    }
    return o;
  }
}

const CRC = new Int32Array(256).map((_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c; });
const crc = (b) => { let c = -1; for (const x of b) c = CRC[(c ^ x) & 255] ^ (c >>> 8); return (c ^ -1) >>> 0; };
const chunk = (t, d) => { const l = Buffer.alloc(4), c = Buffer.alloc(4), b = Buffer.concat([Buffer.from(t), d]); l.writeUInt32BE(d.length); c.writeUInt32BE(crc(b)); return Buffer.concat([l, b, c]); };
export function png(path, w, h, rgb, scale = 3) {
  const raw = Buffer.alloc(h * scale * (w * scale * 3 + 1)); let p = 0;
  for (let y = 0; y < h * scale; y++) { raw[p++] = 0; for (let x = 0; x < w * scale; x++) { const k = (((y / scale) | 0) * w + ((x / scale) | 0)) * 3; raw[p++] = rgb[k]; raw[p++] = rgb[k + 1]; raw[p++] = rgb[k + 2]; } }
  const i = Buffer.alloc(13); i.writeUInt32BE(w * scale, 0); i.writeUInt32BE(h * scale, 4); i[8] = 8; i[9] = 2;
  writeFileSync(path, Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk("IHDR", i), chunk("IDAT", deflateSync(raw, { level: 9 })), chunk("IEND", Buffer.alloc(0))]));
}
