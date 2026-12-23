// One of the realms, drawn, with whoever is in it.

import { FOREST_POS } from "@/lib/rpg/boughs";
import { fightJobs, type FightView } from "@/lib/rpg/fx";
import { sixteenBit } from "@/lib/rpg/look";
import { collectBillboards, forward, type Billboard, type CameraState } from "@/lib/rpg/projection";
import { drawRealm, eyeIn, floorIn, onMoor, realm, type Realm } from "@/lib/rpg/realms";
import { drawMoor, type MoorView } from "@/lib/rpg/render";
import { HUD_TOP, type Screen } from "@/lib/rpg/screen";

/** Who and what is up in the trees, for when it is seen from the ground: seldom, and never from far. */
export function upInTheTrees(cam: CameraState): Billboard[] {
  if (Math.hypot(cam.x - FOREST_POS.x, cam.y - FOREST_POS.y) > 640) return [];
  const r = realm("boughs");
  return [...r.props, ...r.actors].filter((b) => b.height > 0).map((b) => ({ ...b, ...onMoor(r, b) }));
}

/**
 * Draw it and what is in it; returns where it was seen from. `about` is what is
 * out on the moor, for when that can be seen.
 */
export function drawPlace(
  s: Screen, r: Realm, cam: CameraState, inside: readonly Billboard[], about: readonly Billboard[],
  t: number, fight: FightView, moor: MoorView,
): CameraState {
  const eye = eyeIn(r, cam);
  const { fx, fy } = forward(cam.yaw);
  // The eye is behind her. Whatever stands between the two is left out.
  const ahead = (p: Billboard) => (p.x - cam.x) * fx + (p.y - cam.y) * fy > -6;
  const here = inside.filter(ahead);
  // Up on the moor there is the moor to be seen, all but what she is on. If that
  // is drawn with the moor, what stands in it is too, or it would be in front of
  // whatever leaf it is behind.
  const over = r.over?.();
  const outside = over?.part ?? false;
  if (over) {
    const all = outside ? [...about, ...here.map((b) => ({ ...b, ...onMoor(r, b) }))] : about;
    drawMoor(s, { ...eye, ...onMoor(r, eye), elev: (eye.elev ?? 0) + over.up }, all, t, { ...moor, omit: over.omit ? new Set([over.omit]) : undefined, aloft: true });
  } else s.clear();
  if (!outside) drawRealm(s, r, eye, t);
  if (!sixteenBit() && !over) s.attributePass(0, HUD_TOP);
  const jobs = [
    ...(outside ? [] : collectBillboards(eye, here, t)),
    ...fightJobs(eye, fight, t, { here: 0, at: (x, y) => floorIn(r, x, y), walls: true }),
  ];
  jobs.sort((a, b) => b.z - a.z);
  for (const j of jobs) j.paint(s);
  return eye;
}
