// What grows on the ground of the sixteen-bit game.
//
// world.ts says how light a place is and the relief pass says how it slopes and
// what shades it, all of it as a rung of one ladder. The last thing done to it
// is here: heather on the higher ground, lush grass in the hollows, bare earth
// where people walk, flowers in the light, and air over whatever is far off.
// The rung is kept, so the light is what it was, and only what it falls on
// has changed.

import { bayer, noise, steadyNoise } from "@/lib/rpg/dither";
import { BB, BM, BW, BY, RAMP_F0, RAMP_G0, RAMP_S0, W } from "@/lib/rpg/palette";
import { hash } from "@/lib/rpg/screen";
import { HEATH0, HEATH_N, TIMBER0 } from "@/lib/rpg/sixteen";
import { DEAD_WOOD_X, GREENWOOD_EDGE_X, lie } from "@/lib/rpg/world";

/** From here on the air has a colour of its own, and by there it is all there is. */
const AIR = { from: 620, to: 3000 };
/** The side of the patch of ground any one flower has to itself. */
const PLOT = 6;

/** How the ground lies, broadly and then in the small. */
const broad = steadyNoise(hash, 118);
const small = steadyNoise(hash, 31);

const clamp = (v: number) => Math.max(0, Math.min(1, v));

/**
 * The ground at (wx, wy) as it should be painted, given the rung it came out
 * at. `z` is how far off it is and `footprint` how many units a pixel covers.
 */
export function sward(colour: number, wx: number, wy: number, z: number, footprint: number, sx: number, sy: number): number {
  const rung = colour - RAMP_G0;
  if (rung < 0 || rung > 6) return colour;
  if (z > AIR.from) {
    const air = (z - AIR.from) / (AIR.to - AIR.from);
    if (bayer(sx, sy) < air * 0.85) return RAMP_S0 + 2;
  }
  if (lie.green > 0) return bayer(sx, sy) < lie.green ? RAMP_F0 + rung : colour;
  if (lie.earth) return TIMBER0 + rung;
  if (lie.strange > 0.5 && !lie.mire) return colour;
  // How far into the old woods to the west, and into the green one to the east.
  const west = clamp((DEAD_WOOD_X + 130 - wx) / 260);
  const east = clamp((wx - GREENWOOD_EDGE_X + 130) / 260);
  if (west > 0.9) return colour;

  const lay = broad(wx + 910, wy - 370) * 0.72 + small(wx, wy + 50) * 0.28;
  const seam = (bayer(sx, sy) - 0.5) * 0.03;
  // Grass comes up through the edge of it in tufts, so that it has no outline.
  const tuft = footprint < 3 ? (hash(Math.floor(wx / 2.4), Math.floor(wy / 2.4)) % 100) / 1400 : 0.03;
  const heath = lay + seam - tuft > 0.555 + east * 0.13 + west * 0.3 + (lie.mire ? 0.2 : 0);
  const lush = !heath && lay + seam < 0.46 + east * 0.08 - west * 0.3;
  if (footprint < 2 && rung > 1) {
    const cx = Math.floor(wx / PLOT);
    const cy = Math.floor(wy / PLOT);
    const roll = hash(cx ^ 0x2c9, cy);
    const chance = heath ? 330 : lush ? 210 : 70;
    if (roll < chance) {
      const dx = wx - (cx + 0.2 + (roll % 7) / 11) * PLOT;
      const dy = wy - (cy + 0.2 + ((roll >> 3) % 7) / 11) * PLOT;
      const r = Math.max(0.75, footprint * 0.62);
      // They keep together: a drift of them here and none at all over there.
      if (dx * dx + dy * dy < r * r && roll < chance * clamp((noise(hash, wx + 40, wy + 700, 47) - 0.42) * 4)) {
        if (heath) return roll & 1 ? BM : HEATH0 + 4;
        // One kind to a drift, as they seed.
        const kind = hash(Math.floor(wx / 90), Math.floor(wy / 90) ^ 0x51) % 4;
        return east > 0.5 && kind < 2 ? BB : kind === 0 ? BW : kind === 2 ? W : BY;
      }
    }
  }
  if (heath) return HEATH0 + Math.min(HEATH_N - 1, Math.round(rung * 0.72));
  if (lush) return RAMP_F0 + rung;
  return colour;
}
