// One of the realms, drawn, with whoever is in it.

import { fightJobs, type FightView } from "@/lib/rpg/fx";
import { LEADS_MID, LEADS_UP } from "@/lib/rpg/leads";
import { sixteenBit } from "@/lib/rpg/look";
import { collectBillboards, forward, type Billboard, type CameraState } from "@/lib/rpg/projection";
import { drawRealm, eyeIn, floorIn, type Realm } from "@/lib/rpg/realms";
import { drawMoor, type MoorView } from "@/lib/rpg/render";
import { HUD_TOP, type Screen } from "@/lib/rpg/screen";
import { KEEP_POS } from "@/lib/rpg/world";

/** From the leads, the keep is under her feet and never in front of her. */
const NO_KEEP: ReadonlySet<string> = new Set(["keep"]);

/** A place on the keep's roof, as a place on the moor. */
export const fromLeads = (r: Realm, at: { x: number; y: number }) => ({
  x: KEEP_POS.x + at.x - r.ox - LEADS_MID.x,
  y: KEEP_POS.y + at.y - LEADS_MID.y,
});

/**
 * Draw it and what is in it; returns where it was seen from. `about` is what is
 * out on the moor, for when that can be seen.
 */
export function drawPlace(
  s: Screen, r: Realm, cam: CameraState, inside: readonly Billboard[], about: readonly Billboard[],
  t: number, fight: FightView, moor: MoorView,
): CameraState {
  const eye = eyeIn(r, cam);
  if (r.id === "roof") {
    drawMoor(s, { ...eye, ...fromLeads(r, eye), elev: (eye.elev ?? 0) + LEADS_UP }, about, t, { ...moor, omit: NO_KEEP, aloft: true });
  } else s.clear();
  drawRealm(s, r, eye, t);
  if (!sixteenBit() && r.id !== "roof") s.attributePass(0, HUD_TOP);
  const { fx, fy } = forward(cam.yaw);
  // The eye is behind her. Whatever stands between the two is left out.
  const ahead = (p: Billboard) => (p.x - cam.x) * fx + (p.y - cam.y) * fy > -6;
  const jobs = [
    ...collectBillboards(eye, inside.filter(ahead), t),
    ...fightJobs(eye, fight, t, { here: 0, at: (x, y) => floorIn(r, x, y), walls: true }),
  ];
  jobs.sort((a, b) => b.z - a.z);
  for (const j of jobs) j.paint(s);
  return eye;
}
