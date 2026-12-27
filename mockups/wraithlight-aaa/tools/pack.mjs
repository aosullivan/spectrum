// Packs modules of the game, and everything they lean on, into one plain script that a page opened from a file can run.
import { readFileSync, existsSync } from "node:fs";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
const root = fileURLToPath(new URL("../../../", import.meta.url)), ts = createRequire(root)("typescript");
/**
 * `entries` are module names under lib/rpg; the script leaves `name` on the window with a function on it that gives back any one of them.
 * `instead` has what to put in place of a module the page has no use for.
 */
export function pack(name, entries, about, instead = {}) {
  const seen = new Map();
  const add = (id) => {
    if (seen.has(id)) return; if (instead[id]) { seen.set(id, instead[id]); return; } const file = `${root}${id}.ts`; if (!existsSync(file)) throw new Error(`no ${id}.ts`);
    const out = ts.transpileModule(readFileSync(file, "utf8"), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, removeComments: true, verbatimModuleSyntax: false, isolatedModules: true } }).outputText;
    seen.set(id, ""); const js = out.replace(/require\("([^"]+)"\)/g, (_, m) => { if (!m.startsWith("@/")) throw new Error(`${id} wants ${m}`); add(m.slice(2)); return `need("${m.slice(2)}")`; }); seen.set(id, js);
  };
  for (const e of entries) add(`lib/rpg/${e}`);
  const body = [...seen].map(([id, js]) => `${JSON.stringify(id)}:(exports,need)=>{${js.replace('"use strict";', "")}\n}`).join(",\n");
  return { modules: [...seen.keys()], text: `// ${about}\n"use strict";\nwindow.${name}=(()=>{const all={${body}},had={};const need=(id)=>{if(!had[id]){had[id]={};all[id](had[id],need);}return had[id];};return(m)=>need("lib/rpg/"+m);})();\n` };
}
