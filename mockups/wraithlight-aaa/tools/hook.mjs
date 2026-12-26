// Lets node read the game's own TypeScript: "@/x" is the root of the repo, and an import may leave off its ".ts".
import { registerHooks } from "node:module";
import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
const root = new URL("../../../", import.meta.url);
registerHooks({ resolve(s, c, next) {
  const u = s.startsWith("@/") ? new URL(s.slice(2), root) : s.startsWith(".") && c.parentURL ? new URL(s, c.parentURL) : null;
  if (u && existsSync(fileURLToPath(u) + ".ts")) return { url: u.href + ".ts", shortCircuit: true };
  return next(s, c);
} });
