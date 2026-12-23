// One of the realms, drawn, with whoever is in it.

import { fightJobs, type FightView } from "@/lib/rpg/fx";
import { sixteenBit } from "@/lib/rpg/look";
import { collectBillboards, forward, type Billboard, type CameraState } from "@/lib/rpg/projection";
import { drawRealm, eyeIn, floorIn, onMoor, type Realm } from "@/lib/rpg/realms";
import { drawMoor, type MoorView } from "@/lib/rpg/render";
import { HUD_TOP, type Screen } from "@/lib/rpg/screen";

/**
 * Draw it and what is in it; returns where it was seen from. `about` is what is
 * out on the moor, for when that can be seen.
 */
export function drawPlace(
  s: Screen, r: Realm, cam: CameraState, inside: readonly Billboard[], about: readonly Billboard[],
  t: number, fight: FightView, moor: MoorView,
): CameraState {
  const eye = eyeIn(r, cam);
  // Up on the moor there is the moor to be seen, all but what she is on.
  const over = r.over?.();
  if (over) {
    drawMoor(s, { ...eye, ...onMoor(r, eye), elev: (eye.elev ?? 0) + over.up }, about, t, { ...moor, omit: new Set([over.omit]), aloft: true });
  } else s.clear();
  drawRealm(s, r, eye, t);
  if (!sixteenBit() && !over) s.attributePass(0, HUD_TOP);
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
