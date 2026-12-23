// The same two rooms for every look, on the design doc's 16x10 grid of 16px
// tiles. '.' floor, 'W' masonry, 'T' thicket, 'S' landmark (2x2, solid).
export const ROOMS = {
  bailey: {
    title: "THE OUTER BAILEY",
    map: [
      "TTTTTT...WWWWWWW",
      "TTT......WWWWWWW",
      "TT............TT",
      ".....TT........T",
      ".....TTT...WW..T",
      "....TTTT...WW...",
      "T..........WW...",
      "TT..............",
      "TTT.....SS.....T",
      "TTTTT..TSSTTTTTT",
    ],
  },
  hall: {
    title: "THE GREAT HALL",
    map: [
      "WWWWWWWWWWWWWWWW",
      "WWWWWWWWWWWWWWWW",
      "...............W",
      "...............W",
      "...............W",
      "WWWWW...WWWWW..W",
      "W.......WW......",
      "W...............",
      "W...............",
      "WWWWWW..WWWWWWWW",
    ],
  },
};
export const at = (map, tx, ty) => map[Math.max(0, Math.min(9, ty))][Math.max(0, Math.min(15, tx))];
/** Design law 3: a floor tile must belong to a 2x2 block of floor. */
export function narrow(map) {
  const f = (x, y) => (x < 0 || x > 15 || y < 0 || y > 9 ? map[Math.max(0, Math.min(9, y))][Math.max(0, Math.min(15, x))] : map[y][x]) === ".";
  const bad = [];
  for (let y = 0; y < 10; y++) for (let x = 0; x < 16; x++) if (f(x, y)) {
    if (![[0, 0], [-1, 0], [0, -1], [-1, -1]].some(([a, b]) => f(x + a, y + b) && f(x + a + 1, y + b) && f(x + a, y + b + 1) && f(x + a + 1, y + b + 1))) bad.push([x, y]);
  }
  return bad;
}
/** Cells from (cx,cy) to the nearest open floor; the screen edge counts as solid. */
export function depthOf(map) {
  return (cx, cy) => { let b = 9; for (let y = 0; y < 20; y++) for (let x = 0; x < 32; x++) if (map[y >> 1][x >> 1] === ".") b = Math.min(b, Math.max(Math.abs(x - cx), Math.abs(y - cy))); return b; };
}
