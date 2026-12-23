// Drive the vendored JSSpeccy core from Node.
//
// The browser Player is useless for agent-driven testing (a hidden pane throttles
// rAF to ~1Hz), so games are verified by running the emulator core directly:
// boot a snapshot, run frames, read memory through the game's own symbols, grab
// the screen, and measure the audio the AY is producing.
import { readFileSync, writeFileSync } from "node:fs";
import { deflateSync } from "node:zlib";
import path from "node:path";

const ROOT = path.resolve(import.meta.dirname, "..");
const JSSPECCY = path.join(ROOT, "public", "jsspeccy");

// Page 8/9 are the 128K ROMs, page 10 the 48K one — the same mapping
// JSSpeccy's own loadRoms() uses.
const ROM_PAGES = [["128-0.rom", 8], ["128-1.rom", 9], ["48.rom", 10]];
const PAGE_BYTES = 16384;
const SNA_HEADER = 27;

export async function boot(snaPath, { samplesPerFrame = 882 } = {}) {
  const { instance } = await WebAssembly.instantiate(
    readFileSync(path.join(JSSPECCY, "jsspeccy-core.wasm")),
  );
  const core = instance.exports;
  const mem = new Uint8Array(core.memory.buffer);
  const machineMemory = core.MACHINE_MEMORY.value;
  const regs = new Uint16Array(core.memory.buffer, core.REGISTERS.value, 12);

  const loadPage = (page, bytes) => mem.set(bytes, machineMemory + page * PAGE_BYTES);
  for (const [file, page] of ROM_PAGES) loadPage(page, readFileSync(path.join(JSSPECCY, "roms", file)));

  const sna = typeof snaPath === "string" ? readFileSync(snaPath) : Buffer.from(snaPath);
  const is128 = sna.length > SNA_HEADER + 49152 + 1;
  if (!is128) throw new Error(`${typeof snaPath === "string" ? path.basename(snaPath) : "this"} is a 48K snapshot; this harness boots 128K`);

  core.setMachineType(128);

  // Header layout is the same for both .sna flavours; only what follows differs.
  const pc = sna.readUInt16LE(SNA_HEADER + 49152);
  const paging = sna.readUInt8(SNA_HEADER + 49152 + 2);
  const bankAtC000 = paging & 0x07;

  loadPage(5, sna.subarray(SNA_HEADER, SNA_HEADER + PAGE_BYTES));
  loadPage(2, sna.subarray(SNA_HEADER + PAGE_BYTES, SNA_HEADER + 2 * PAGE_BYTES));
  loadPage(bankAtC000, sna.subarray(SNA_HEADER + 2 * PAGE_BYTES, SNA_HEADER + 3 * PAGE_BYTES));
  let off = SNA_HEADER + 49152 + 4;
  for (const page of [0, 1, 2, 3, 4, 5, 6, 7]) {
    if (page === 5 || page === 2 || page === bankAtC000) continue;
    loadPage(page, sna.subarray(off, off + PAGE_BYTES));
    off += PAGE_BYTES;
  }

  // AF BC DE HL AF' BC' DE' HL' IX IY SP IR — the order the worker uses.
  regs[0] = sna.readUInt16LE(21); regs[1] = sna.readUInt16LE(13);
  regs[2] = sna.readUInt16LE(11); regs[3] = sna.readUInt16LE(9);
  regs[4] = sna.readUInt16LE(7);  regs[5] = sna.readUInt16LE(5);
  regs[6] = sna.readUInt16LE(3);  regs[7] = sna.readUInt16LE(1);
  regs[8] = sna.readUInt16LE(17); regs[9] = sna.readUInt16LE(15);
  regs[10] = sna.readUInt16LE(23);
  regs[11] = (sna.readUInt8(0) << 8) | sna.readUInt8(20);

  const iff = (sna.readUInt8(19) >> 2) & 1;
  core.setPC(pc);
  core.setIFF1(iff); core.setIFF2(iff);
  core.setIM(sna.readUInt8(25));
  core.setHalted(0);
  core.writePort(0xfe, sna.readUInt8(26) & 7);
  core.writePort(0x7ffd, paging);
  core.setTStates(0);
  core.setTapeTraps(0);
  core.setAudioSamplesPerFrame(samplesPerFrame);

  // The program lives in the 48K map, so address -> page is fixed.
  const pageFor = (addr) => (addr < 0x8000 ? 5 : addr < 0xc000 ? 2 : bankAtC000);
  const hostAddr = (addr) => machineMemory + pageFor(addr) * PAGE_BYTES + (addr & 0x3fff);

  return {
    core, mem, regs,
    peek: (addr) => mem[hostAddr(addr)],
    peekWord: (addr) => mem[hostAddr(addr)] | (mem[hostAddr(addr + 1)] << 8),
    poke: (addr, v) => { mem[hostAddr(addr)] = v & 0xff; },
    /** A byte of any of the 128's banks, by its address when paged in. */
    bank: (page, addr) => mem[machineMemory + page * PAGE_BYTES + (addr & 0x3fff)],
    pc: () => core.getPC(),
    /** The finished picture, byte for byte what JSSpeccy hands the page. */
    frame: () => mem.slice(core.FRAME_BUFFER.value, machineMemory),
    // runFrame() stops early and returns a status; the frame is only finished
    // once resumeFrame() reports 0. Calling runFrame() alone executes a sliver
    // of a frame, which silently looks like a hung program.
    frames(n) {
      for (let i = 0; i < n; i++) {
        let status = core.runFrame();
        while (status) {
          if (status === 1) throw new Error(`Unrecognised opcode at PC=0x${core.getPC().toString(16)}`);
          if (status === 2) throw new Error("Emulator asked for tape pulses; this harness runs snapshots only");
          throw new Error(`runFrame returned ${status}`);
        }
      }
    },
    // Peak absolute sample this frame — silence reads 0, a sounding AY does not.
    audioPeak() {
      const left = new Float32Array(core.memory.buffer, core.AUDIO_BUFFER_LEFT.value, samplesPerFrame);
      let peak = 0;
      for (const s of left) peak = Math.max(peak, Math.abs(s));
      return peak;
    },
    // Loudness of this frame about its own mean, so a held DC level reads 0.
    audioRms() {
      const left = new Float32Array(core.memory.buffer, core.AUDIO_BUFFER_LEFT.value, samplesPerFrame);
      const mean = left.reduce((a, s) => a + s, 0) / samplesPerFrame;
      return Math.sqrt(left.reduce((a, s) => a + (s - mean) ** 2, 0) / samplesPerFrame);
    },
    screenPng(outPath, scale = 2) { writePng(outPath, decodeFrame(mem, core.FRAME_BUFFER.value), scale); },
  };
}

/** Parse z88dk's map file: `_symbol = $ABCD ;` lines. */
export function symbols(mapPath) {
  const out = new Map();
  for (const line of readFileSync(mapPath, "utf8").split("\n")) {
    const m = /^_(\w+)\s*=\s*\$([0-9A-Fa-f]+)/.exec(line.trim());
    if (m) out.set(m[1], parseInt(m[2], 16));
  }
  return out;
}

// ---- screen decode ----------------------------------------------------
// FRAME_BUFFER is the finished 320x240 picture: 24 border lines of 160 bytes,
// 192 lines of (16 border, 32 bitmap+attr pairs, 16 border), 24 more border
// lines. Border bytes are palette indices drawn two pixels wide.
const PAL = [];
for (let i = 0; i < 16; i++) {
  const v = i & 8 ? 0xff : 0xd7;
  PAL.push([i & 2 ? v : 0, i & 4 ? v : 0, i & 1 ? v : 0]);
}
function decodeFrame(mem, base) {
  const W = 320, H = 240, rgb = new Uint8Array(W * H * 3);
  let p = base;
  const putPx = (x, y, c) => { const o = (y * W + x) * 3; rgb[o] = c[0]; rgb[o + 1] = c[1]; rgb[o + 2] = c[2]; };
  const borderLine = (y) => { for (let i = 0; i < 160; i++) { const c = PAL[mem[p++] & 15]; putPx(i * 2, y, c); putPx(i * 2 + 1, y, c); } };
  for (let y = 0; y < 24; y++) borderLine(y);
  // 16 border bytes (32px) each side of 32 bitmap+attr pairs (256px) = 96 bytes.
  for (let y = 24; y < 216; y++) {
    for (let i = 0; i < 16; i++) { const c = PAL[mem[p++] & 15]; putPx(i * 2, y, c); putPx(i * 2 + 1, y, c); }
    for (let i = 0; i < 32; i++) {
      const bits = mem[p++], attr = mem[p++];
      const inkC = PAL[(attr & 7) | ((attr & 0x40) >> 3)], paperC = PAL[((attr >> 3) & 7) | ((attr & 0x40) >> 3)];
      for (let b = 0; b < 8; b++) putPx(32 + i * 8 + b, y, bits & (0x80 >> b) ? inkC : paperC);
    }
    for (let i = 0; i < 16; i++) { const c = PAL[mem[p++] & 15]; putPx(288 + i * 2, y, c); putPx(289 + i * 2, y, c); }
  }
  for (let y = 216; y < 240; y++) borderLine(y);
  return { rgb, W, H };
}

const CRC = new Int32Array(256);
for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; CRC[n] = c; }
const crc32 = (b) => { let c = -1; for (let i = 0; i < b.length; i++) c = CRC[(c ^ b[i]) & 0xff] ^ (c >>> 8); return (c ^ -1) >>> 0; };
const chunk = (t, d) => { const l = Buffer.alloc(4); l.writeUInt32BE(d.length); const body = Buffer.concat([Buffer.from(t), d]); const c = Buffer.alloc(4); c.writeUInt32BE(crc32(body)); return Buffer.concat([l, body, c]); };
function writePng(outPath, { rgb, W, H }, scale) {
  const ow = W * scale, oh = H * scale, raw = Buffer.alloc(oh * (ow * 3 + 1));
  let p = 0;
  for (let y = 0; y < oh; y++) {
    raw[p++] = 0;
    const sy = (y / scale) | 0;
    for (let x = 0; x < ow; x++) { const o = (sy * W + ((x / scale) | 0)) * 3; raw[p++] = rgb[o]; raw[p++] = rgb[o + 1]; raw[p++] = rgb[o + 2]; }
  }
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(ow, 0); ihdr.writeUInt32BE(oh, 4); ihdr[8] = 8; ihdr[9] = 2;
  writeFileSync(outPath, Buffer.concat([Buffer.from([0x89,0x50,0x4e,0x47,0x0d,0x0a,0x1a,0x0a]), chunk("IHDR", ihdr), chunk("IDAT", deflateSync(raw, { level: 9 })), chunk("IEND", Buffer.alloc(0))]));
}
