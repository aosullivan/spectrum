/**
 * Progress in BARROWKEEP, carried between the game and the browser.
 *
 * The emulator has no way to ask the machine for a piece of its memory, so the
 * game shows its save instead: eighty bytes drawn black on black in the bottom
 * corners of the screen, where the page can read them out of any frame and
 * nobody can see them. Going the other way is easier, since the page has the
 * snapshot in its hands before the game starts: the save is written into it.
 *
 * The layout is games/barrowkeep.c's `saved`; verify-barrowkeep.mjs holds the two together.
 */
export const SAVE_AT = 0x7db0;
export const SAVE_BYTES = 80;
const LIVES = 9;
const SUM = 13;

/** The ten cells of the bottom line that hold it. */
export const SAVE_CELLS = [0, 1, 2, 3, 4, 27, 28, 29, 30, 31];
const ROW = 23;
// JSSpeccy's frame: 24 lines of border, then lines of 16 border bytes, 32 pairs
// of picture and colour, and 16 border bytes more.
const PICTURE = 24 * 160;
const LINE = 96;

const SNA_HEADER = 27;
const RAM_START = 0x4000;

function whole(save: Uint8Array): boolean {
  if (save.length !== SAVE_BYTES || save[0] !== 0x42 || save[1] !== 0x4b) return false; // "BK"
  let sum = 0;
  save.forEach((b, i) => {
    if (i !== SUM) sum += b;
  });
  return save[SUM] === ((sum & 255) ^ 0xa5);
}

/** The save on show in this frame, or null if there is none or it was caught half drawn. */
export function readSave(frame: Uint8Array): Uint8Array | null {
  const save = new Uint8Array(SAVE_BYTES);
  for (let i = 0; i < SAVE_BYTES; i++) {
    const at = PICTURE + (ROW * 8 + (i & 7)) * LINE + 16 + SAVE_CELLS[i >> 3] * 2;
    if (frame[at + 1] !== 0) return null; // not black on black: something else is there
    save[i] = frame[at];
  }
  return whole(save) ? save : null;
}

/** A game that has been won leaves a save with nobody in it. */
export function isOver(save: Uint8Array): boolean {
  return save[LIVES] === 0;
}

/** The snapshot, with this progress in it. */
export function withSave(snapshot: Uint8Array, save: Uint8Array | null): Uint8Array {
  if (!save || !whole(save)) return snapshot;
  const out = snapshot.slice();
  out.set(save, SNA_HEADER + SAVE_AT - RAM_START);
  return out;
}

export function toText(save: Uint8Array): string {
  return Array.from(save, (b) => b.toString(16).padStart(2, "0")).join("");
}

export function fromText(text: string | null): Uint8Array | null {
  if (!text || !/^([0-9a-f]{2})+$/.test(text)) return null;
  const save = Uint8Array.from(text.match(/../g) ?? [], (h) => Number.parseInt(h, 16));
  return whole(save) ? save : null;
}
