import { YEL, WHT, RED, CYA, BLU, BR } from "./screen.mjs";
import { CROWN, HEART, HEART_OUT, HELM, text } from "./art.mjs";
/** Four rows: motif, two rows of state, name. The crown is the centrepiece. */
export function panel(s, title, { motif, name = YEL, held = [1, 1, 0, 0] }) {
  s.clearCells(0, 20, 32, 4);
  motif(s);
  for (let i = 0; i < 4; i++) s.stamp((1 + i) * 8, 21 * 8, i < 3 ? HEART : HEART_OUT, RED | BR);
  for (let i = 0; i < 3; i++) s.stamp((6 + i) * 8, 21 * 8, HELM, WHT);
  for (let i = 0; i < 4; i++) {
    const part = CROWN.map((r) => r.slice(i * 8, i * 8 + 8));
    const X = 112 + i * 8;
    if (held[i]) s.stamp(X, 21 * 8, part, YEL | BR);
    else part.forEach((r, y) => [...r].forEach((c, x) => {          // missing: outline only
      const on = (a, b) => (CROWN[b]?.[i * 8 + a] ?? ".") === "#";
      if (c === "#" && !(on(x - 1, y) && on(x + 1, y) && on(x, y - 1) && on(x, y + 1)) && ((x + y) & 1)) s.set(X + x, 21 * 8 + y, BLU | BR);
    }));
  }
  text(s, 25, 21, "005010", CYA);
  text(s, 16 - (title.length >> 1), 23, title, name);
}
