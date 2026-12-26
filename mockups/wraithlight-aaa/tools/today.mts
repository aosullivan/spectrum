// The game as it is now, from the same spots as the mockups.
//   node --import ./tools/hook.mjs tools/today.mts <out folder>
import { spawnSync } from "node:child_process";
import { Game, emptyInput } from "@/lib/rpg/game";
import { placeIn } from "@/lib/rpg/realms";
import { SCREEN_H, SCREEN_W, Screen } from "@/lib/rpg/screen";
import { LOOK } from "@/lib/rpg/look";
const out = process.argv[2], only = process.argv[3];
const ctx = { createImageData: (w: number, h: number) => ({ data: new Uint8ClampedArray(w * h * 4), width: w, height: h }), putImageData() {} } as unknown as CanvasRenderingContext2D;
const cliff = placeIn("cliff", 292, 300);
const shots = only ? JSON.parse(only) : [{ name: "today-moor", x: -7, y: 1200, yaw: -0.42, steps: 0 }, { name: "today-lamplighter", x: cliff.x, y: cliff.y, yaw: -0.2, steps: 60 }];
void LOOK;
for (const s of shots) {
  const g = new Game() as any, screen = new Screen(ctx);
  const at = s.place ? placeIn(s.place, s.x, s.y) : s;
  g.cam = { x: at.x, y: at.y, yaw: s.yaw };
  for (let i = 0; i < s.steps; i++) g.update(1 / 60, emptyInput());
  g.render(screen);
  const px = new Uint8ClampedArray(SCREEN_W * SCREEN_H * 4);
  screen.resolve(px);
  spawnSync("ffmpeg", ["-y", "-loglevel", "error", "-f", "rawvideo", "-pix_fmt", "rgba", "-s", `${SCREEN_W}x${SCREEN_H}`, "-i", "-", "-vf", "scale=iw*5:ih*5:flags=neighbor", "-frames:v", "1", `${out}/${s.name}.png`], { input: Buffer.from(px.buffer) });
  console.log(s.name);
}
