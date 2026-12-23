// Build games/barrowkeep.c into the committed 128K snapshot the /barrowkeep
// page boots, plus a symbol map for the headless harness.
//
// Same zcc invocation as /api/compile, with -m added for the map file, then
// the .sna is checked, or rewritten, as a 128K one (see lib/sna128.ts).
import { execFileSync } from "node:child_process";
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

import { toSna128 } from "../lib/sna128.ts";
import { startupArgs } from "../lib/zccStartup.ts";

const root = path.resolve(import.meta.dirname, "..");
const src = path.join(root, "games", "barrowkeep.c");
const outSna = path.join(root, "public", "barrowkeep.sna");
const outMap = path.join(root, "build", "barrowkeep.map");

const dir = mkdtempSync(path.join(tmpdir(), "barrowkeep-"));
try {
  copyFileSync(src, path.join(dir, "game.c"));
  const args = [
    "run", "--rm", "--platform", "linux/amd64",
    "-v", `${dir}:/src`, "-w", "/src", "z88dk/z88dk:latest",
    "zcc", "+zx", "-vn", "-SO3", "-clib=sdcc_iy", "-subtype=sna", "-m", ...startupArgs(readFileSync(src, "utf8")),
    "-o", "game", "game.c", "-create-app",
  ];
  const log = execFileSync("docker", args, { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
  if (log.trim()) console.log(log.trim());

  const sna48 = readFileSync(path.join(dir, "game.sna"));
  const sna128 = toSna128(sna48);
  writeFileSync(outSna, sna128);
  mkdirSync(path.dirname(outMap), { recursive: true });
  copyFileSync(path.join(dir, "game.map"), outMap);

  // Everything that runs must stay below the switched page, and below the
  // interrupt vector there, which is at a fixed address the linker knows nothing about.
  const end = parseInt(/^__BSS_END_tail\s*=\s*\$([0-9A-F]+)/m.exec(readFileSync(outMap, "utf8"))[1], 16);
  if (end > 0xbdbd) throw new Error(`program ends at 0x${end.toString(16)}, ${end - 0xbdbd} bytes over the interrupt vector at 0xbdbd`);
  console.log(`memory:   ends 0x${end.toString(16)}, ${0xbdbd - end} bytes below the interrupt vector`);
  const banks = [...readFileSync(outMap, "utf8").matchAll(/^__BANK_(\d)_size\s*=\s*\$([0-9A-F]+)/gm)].map((m) => [+m[1], parseInt(m[2], 16)]).filter(([, n]) => n > 0);
  for (const [b, n] of banks) if (n > 0x4000) throw new Error(`bank ${b} is ${n - 0x4000} bytes over its 16384`);
  // The compiler can slip back to the main part unasked. Nothing would break, but the space would quietly go.
  const c = readFileSync(src, "utf8"), far = c.slice(c.indexOf("begin_far_code(void)"), c.indexOf("end_far_code(void)")), map = readFileSync(outMap, "utf8");
  const strays = [...far.matchAll(/^static [\w ]+?\*?(\w+)\([^;]*\) \{/gm)].map((m) => m[1]).filter((f) => parseInt(new RegExp(`^_${f}\\s*=\\s*\\$([0-9A-F]+)`, "m").exec(map)?.[1] ?? "ffff", 16) < 0xc000);
  if (strays.length) throw new Error(`meant for a spare bank but built into the main part: ${strays.join(", ")}`);
  console.log(`banks:    ${banks.map(([b, n]) => `${b} has ${0x4000 - n} free`).join(", ")}`);
  console.log(`zcc made: ${sna48.length} bytes`);
  console.log(`written:  ${sna128.length} bytes -> ${path.relative(root, outSna)}`);
  console.log(`map:      ${path.relative(root, outMap)}`);
} finally {
  rmSync(dir, { recursive: true, force: true });
}
