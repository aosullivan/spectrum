/**
 * Turn z88dk's 48K .sna into a 128K one.
 *
 * `zcc +zx -subtype=sna` emits the 48K form unless the program puts something in
 * a BANK_n section, but the AY-3-8912 lives on a 128K machine — so the program is built for the 48K memory map and the
 * snapshot is rewritten to boot a 128K with the 48K ROM paged in. Nothing about
 * the compiled code changes; only the container does.
 *
 * The two formats differ in more than length. A 48K .sna restores by RETN, so
 * its PC is sitting on the stack and SP points at it. A 128K .sna carries PC
 * explicitly and leaves the stack alone, so the conversion has to pop it.
 *
 * Layout out: 27-byte header, pages 5/2/0 (0x4000-0xFFFF), PC, port 0x7FFD,
 * TR-DOS flag, then the five unused pages in ascending order.
 */

const HEADER_BYTES = 27;
const RAM_BYTES = 49152;
const PAGE_BYTES = 16384;
const SNA48_BYTES = HEADER_BYTES + RAM_BYTES;

const SP_OFFSET = 23;
// Bank 0 at 0xC000, normal screen, ROM 1 (the 48K BASIC ROM), paging left
// unlocked. With the 48K ROM selected the machine behaves exactly as a 48K for
// every ROM call the z88dk runtime makes — it just has a sound chip attached.
const PORT_7FFD = 0x10;
// Pages 5 and 2 are pinned to 0x4000 and 0x8000; page 0 is what PORT_7FFD maps
// to 0xC000. Everything else is untouched RAM.
const MAPPED_PAGES = [5, 2, 0];
const SPARE_PAGES = [1, 3, 4, 6, 7];

const PORT_OFFSET = HEADER_BYTES + RAM_BYTES + 2;

export const SNA128_BYTES =
  HEADER_BYTES + RAM_BYTES + 2 + 1 + 1 + SPARE_PAGES.length * PAGE_BYTES;

export function toSna128(sna48: Buffer | Uint8Array): Buffer {
  // A program with data in the spare banks makes z88dk write the 128K form
  // itself, already paged as we want it. There is nothing left to convert.
  if (sna48.length === SNA128_BYTES) {
    const done = Buffer.from(sna48);
    const port = done.readUInt8(PORT_OFFSET);
    if (port !== PORT_7FFD) throw new Error(`128K .sna boots with paging ${port.toString(16)}`);
    return done;
  }
  if (sna48.length !== SNA48_BYTES) {
    throw new Error(
      `Not a .sna: expected ${SNA48_BYTES} bytes, got ${sna48.length}`,
    );
  }
  const src = Buffer.from(sna48);

  const sp = src.readUInt16LE(SP_OFFSET);
  if (sp < 0x4000 || sp > 0xfffe) {
    throw new Error(`SP ${sp.toString(16)} is not in RAM; cannot recover PC`);
  }
  // PC was pushed by the snapshot writer; pop it and hand it over explicitly.
  const pc = src.readUInt16LE(HEADER_BYTES + (sp - 0x4000));

  const out = Buffer.alloc(SNA128_BYTES);
  src.copy(out, 0, 0, HEADER_BYTES);
  out.writeUInt16LE((sp + 2) & 0xffff, SP_OFFSET);
  src.copy(out, HEADER_BYTES, HEADER_BYTES, SNA48_BYTES);

  let p = HEADER_BYTES + RAM_BYTES;
  out.writeUInt16LE(pc, p); p += 2;
  out.writeUInt8(PORT_7FFD, p); p += 1;
  out.writeUInt8(0, p); p += 1;              // no TR-DOS ROM paged
  // Spare pages stay zeroed — a 48K-form program never leaves the 48K map.

  return out;
}

export { MAPPED_PAGES, SPARE_PAGES, PAGE_BYTES };
