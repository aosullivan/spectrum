// The heavens, where the heroes are: islands with nothing under them, stairs
// from each to the next, and at the top of the longest one, whoever it was
// that lit the sun. Nothing here wants to hurt her.

import { Chamber, NONE, OPEN } from "@/lib/rpg/chamber";
import { skyAllRound } from "@/lib/rpg/beyond";
import { HERO_SHADE, SKY_LORD } from "@/lib/rpg/bestiary";
import { BB, BC, BW, C, HEAVENS, W } from "@/lib/rpg/palette";
import { LEY_FONT } from "@/lib/rpg/props";
import { CARPET, CLOUD, GOLD, MARBLE, STEP, WATER } from "@/lib/rpg/skins";
import { Site, type Plan } from "@/lib/rpg/site";

export function heavens(): Plan {
  const c = new Chamber(800, 960, MARBLE, 0);
  const at = new Site(c);
  const x = 400;
  c.each(0, 0, 800, 960, (i) => {
    c.floor[i] = NONE;
    c.face[i] = CLOUD;
  });
  /** An island: a round of marble, with cloud banked up about the edge of it. */
  const isle = (px: number, py: number, r: number, z: number) => {
    c.round(px, py, r + 20, { floor: z - 5, ceil: OPEN, skin: CLOUD, face: CLOUD });
    c.round(px, py, r, { floor: z, skin: MARBLE });
  };
  const pillar = (px: number, py: number, top: number) => {
    c.block(px - 8, py - 8, px + 8, py + 8, top, { skin: GOLD, face: MARBLE });
  };
  const flight = (x0: number, y0: number, x1: number, y1: number, to: "north" | "east" | "west", low: number, high: number) =>
    c.stair(x0, y0, x1, y1, to, low, high, { ceil: OPEN, skin: MARBLE, face: MARBLE });

  // Where she comes out, and the stair up to the heroes' round.
  isle(x, 84, 60, 0);
  flight(x - 24, 144, x + 24, 248, "north", 0, 54);
  isle(x, 372, 124, 54);
  for (const turn of [38, 64, 116, 142, 218, 244, 296, 322]) {
    const a = (turn / 180) * Math.PI;
    pillar(Math.round((x + Math.sin(a) * 108) / 8) * 8, Math.round((372 + Math.cos(a) * 108) / 8) * 8, 138);
  }
  // West, water to be mended by. East, those who wait.
  // Their stairs go in last, over the cloud, and right up to the marble.
  isle(148, 372, 68, 24);
  c.round(148, 372, 30, { floor: 18, skin: WATER });
  isle(652, 372, 68, 84);
  flight(208, 344, 280, 400, "east", 24, 54);
  flight(520, 344, 592, 400, "east", 54, 84);
  for (const [px, py] of [[612, 332], [692, 332], [612, 412], [692, 412]] as const) pillar(px, py, 150);
  // The long stair, laid after what it goes up to, or the cloud round that
  // covers its top steps.
  isle(x, 804, 112, 180);
  c.stair(x - 48, 496, x + 48, 704, "north", 54, 180, { ceil: OPEN, skin: STEP, face: MARBLE });
  c.each(x - 16, 480, x + 16, 720, (i) => (c.skin[i] = CARPET));
  for (let y = 520; y < 700; y += 56) for (const s of [-1, 1]) pillar(x + s * 60, y, 54 + ((y - 496) / 208) * 126 + 46);
  c.each(x - 16, 700, x + 16, 800, (i) => (c.skin[i] = CARPET));
  for (const px of [-88, -56, 56, 88]) pillar(x + px, 816 - Math.abs(px) * 0.4, 296);
  c.room(x - 40, 836, x + 40, 876, { floor: 198, skin: MARBLE, face: MARBLE });
  c.room(x - 48, 828, x + 48, 836, { floor: 189, skin: GOLD, face: MARBLE });
  // Behind the seat, a great disc of gold stood on its edge.
  c.each(x - 72, 880, x + 72, 888, (i, px) => {
    const h = Math.sqrt(Math.max(0, 72 * 72 - (px - x) ** 2));
    if (h < 6) return;
    c.floor[i] = 214 + h;
    c.face[i] = GOLD;
    c.skin[i] = GOLD;
  });
  at.way(x - 24, 22, x + 24, 44, { kind: "realm", id: "summit", x: 200, y: 470, yaw: Math.PI });
  at.who(148, 372, {
    sprite: LEY_FONT, height: 30, stands: 18, solid: 12, id: "sky-pool", reach: 48, label: "DRINK",
    interaction: { kind: "bless", name: "THE POOL", lines: ["IT TASTES OF COLD MORNINGS. YOU ARE MENDED."] },
  });
  const hero = (px: number, py: number, id: string, name: string, lines: readonly string[]) =>
    at.who(px, py, { sprite: HERO_SHADE, height: 30, id, reach: 40, label: `SPEAK TO ${name}`, interaction: { kind: "talk", name, lines } });
  hero(338, 330, "hero-one", "THE SPEARMAN", [
    "I DIED AT THE HENGE, HOLDING A GATE THAT IS NOT THERE ANY MORE. IT WAS A GOOD GATE.",
    "UP THE LONG STAIR IS LUGH, WHO LIT THE SUN. GO ON UP. HE HAS LOST SOMETHING, AND NONE OF US CAN GO AND GET IT.",
  ]);
  hero(462, 420, "hero-two", "THE HUNTER", [
    "YOU CAME UP BY THE TOWER? ON FOOT? WE ALL HAD TO DIE TO GET HERE.",
    "THE POOL ON THE WEST SIDE WILL MEND YOU. IT NEVER RUNS OUT.",
  ]);
  hero(652, 372, "hero-three", "THE FIRST QUEEN", [
    "I RAISED THE KEEP. THE STAIRS UNDER IT WERE THERE BEFORE ME, AND I NEVER FOUND THE BOTTOM.",
    "SOMETHING OF LUGH'S WENT DOWN THEM ONCE. IT HAS BEEN COLDER HERE SINCE.",
  ]);
  at.who(x, 850, {
    sprite: SKY_LORD, height: 92, id: "sky-lord", reach: 92, label: "SPEAK TO THE SKY LORD",
    interaction: {
      kind: "talk", name: "LUGH, WHO LIT THE SUN",
      lines: ["YOU WALKED UP. NOBODY WALKS UP. SIT, IF YOU CAN FIND ANYTHING TO SIT ON."],
    },
  });
  for (let y = 60; y < 900; y += 110) for (const s of [-1, 1]) at.glow(x + s * 90, y, 300, 260, 0.2);
  at.glow(x, 860, 260, 190, 0.5);

  c.bake(at.lamps, () => 0.68);
  const sky = skyAllRound(500);
  return {
    ...at, chamber: c, inks: { stone: [C, BC, BW], ground: [BB, W, BW] }, haze: 0, beyond: sky, round: sky, thick: 60,
    palette: () => HEAVENS,
    name: (_, y) => (y > 700 ? "THE SEAT OF LUGH" : y > 230 ? "THE HALL OF HEROES" : "THE HEAVENS"),
    air: "sky",
    safe: () => true,
  };
}
