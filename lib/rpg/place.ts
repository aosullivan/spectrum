// One of the realms, drawn, with whoever is in it.

import { FOREST_POS } from "@/lib/rpg/boughs";
import { CANOPY } from "@/lib/rpg/canopy";
import { fightJobs, type FightView } from "@/lib/rpg/fx";
import { LEADS_MID, LEADS_UP } from "@/lib/rpg/leads";
import { sixteenBit } from "@/lib/rpg/look";
import { collectBillboards, forward, type Billboard, type CameraState } from "@/lib/rpg/projection";
import { drawRealm, eyeIn, floorIn, realm, type Realm, type RealmId } from "@/lib/rpg/realms";
import { drawMoor, type MoorView } from "@/lib/rpg/render";
import { HUD_TOP, type Screen } from "@/lib/rpg/screen";
import { KEEP_POS } from "@/lib/rpg/world";

/**
 * The places that are simply up above the moor: where on it their south-west
 * corners are, and how high. From the leads, the keep is under her feet and
 * never in front of her.
 */
const OVER: Partial<Record<RealmId, { x: number; y: number; up: number; omit?: ReadonlySet<string> }>> = {
  roof: { x: KEEP_POS.x - LEADS_MID.x, y: KEEP_POS.y - LEADS_MID.y, up: LEADS_UP, omit: new Set(["keep"]) },
  boughs: { ...CANOPY, up: 0 },
};
/** A place in one of those, as a place on the moor; or null in any other. */
export function overMoor(r: Realm, at: { x: number; y: number }): { x: number; y: number } | null {
  const over = OVER[r.id];
  return over ? { x: at.x - r.ox + over.x, y: at.y + over.y } : null;
}
/** The same the other way about. */
export function fromMoor(r: Realm, at: { x: number; y: number }): { x: number; y: number } {
  const over = OVER[r.id];
  return over ? { x: at.x - over.x + r.ox, y: at.y - over.y } : at;
}

/** Who and what is up in the trees, for when it is seen from the ground: seldom, and never from far. */
export function upInTheTrees(cam: CameraState): Billboard[] {
  if (Math.hypot(cam.x - FOREST_POS.x, cam.y - FOREST_POS.y) > 640) return [];
  const r = realm("boughs");
  return [...r.props, ...r.actors].filter((b) => b.height > 0).map((b) => ({ ...b, ...overMoor(r, b) }));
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
  const over = OVER[r.id];
  // The treehouses are on the moor and are drawn with it. What stands in them
  // is too, or it would be in front of whatever leaf it is behind.
  const outside = r.id === "boughs";
  if (over) {
    const all = outside ? [...about, ...here.map((b) => ({ ...b, ...overMoor(r, b) }))] : about;
    drawMoor(s, { ...eye, ...overMoor(r, eye), elev: (eye.elev ?? 0) + over.up }, all, t, { ...moor, omit: over.omit, aloft: true });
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
