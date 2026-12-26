// Takes a picture of a page with the real graphics card, then stops the browser it started.
//   node tools/shoot.mjs <url> <out.png> [width] [height]      LIMIT=seconds (20, never over 60)  EVAL=expression
//   KEYS="KeyW:3 KeyW+ShiftLeft:2 :1 shot KeyF"  holds those keys for so many seconds each, through the browser itself;
//   "shot" takes a picture there (out-1.png, out-2.png), and every step says where he has got to.
//   +KeyA holds a key from there on and -KeyA lets it go; "do=expression" runs it, and "when=expression" holds everything
//   still the moment it comes true, takes a picture, and goes on. No spaces in either, and do=FACE=1 has him
//   turn to the nearest goblin: G is the game, S the scene, F the goblins.
//
// A capture that hung on a broken shader probably froze the whole Mac once, so:
//   1. a 640x360 picture comes first, every time, and the full size only follows if that one worked;
//   2. any error from the page, a shader above all, ends it at once with no picture;
//   3. the browser is killed at the limit, by a second process if this one has died.
import { spawn } from "node:child_process";
import { writeFileSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
const [, , url, out, w = "1920", h = "1080"] = process.argv, LIMIT = Math.min(60, Math.max(1, Number(process.env.LIMIT) || 20));
const dir = mkdtempSync(join(tmpdir(), "shoot-"));
const chrome = spawn("/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", ["--headless=new", "--mute-audio", "--remote-debugging-port=0", `--user-data-dir=${dir}`, "--use-angle=metal", "--enable-gpu", "--ignore-gpu-blocklist", "--allow-file-access-from-files", "--no-first-run", "--hide-scrollbars", "--window-size=640,360", "about:blank"], { stdio: ["ignore", "ignore", "pipe"] });
const guard = spawn("/bin/sh", ["-c", `sleep ${LIMIT + 3}; ps -p ${chrome.pid} -o command= | grep -q "${dir}" && kill -9 ${chrome.pid}`], { detached: true, stdio: "ignore" }); guard.unref();
let over = false;
const stop = (code, why) => { if (over) return; over = true; if (why) console.log(why); try { chrome.kill("SIGKILL"); } catch {} try { process.kill(-guard.pid, "SIGKILL"); } catch {} setTimeout(() => { try { rmSync(dir, { recursive: true, force: true }); } catch {} process.exit(code); }, 300); };
setTimeout(() => stop(2, `TIMEOUT after ${LIMIT} s, browser closed`), LIMIT * 1000);
for (const k of ["SIGINT", "SIGTERM", "SIGHUP"]) process.on(k, () => stop(130, k));
for (const k of ["uncaughtException", "unhandledRejection"]) process.on(k, (e) => stop(1, String(e?.stack ?? e)));
const ws = await new Promise((r) => { let b = ""; chrome.stderr.on("data", (d) => { b += d; const m = b.match(/ws:\/\/\S+/); if (m) r(m[0]); }); });
const tab = (await (await fetch(`http://127.0.0.1:${new URL(ws).port}/json`)).json()).find((t) => t.type === "page");
const s = new WebSocket(tab.webSocketDebuggerUrl);
await new Promise((r) => (s.onopen = r));
let id = 0;
const wait = new Map();
s.onmessage = (e) => {
  const m = JSON.parse(e.data);
  if (m.id) { wait.get(m.id)?.(m.result ?? m); wait.delete(m.id); }
  else if (m.method === "Runtime.consoleAPICalled") { const t = m.params.args.map((a) => a.value ?? a.description).join(" ").slice(0, 1500); console.log(`[${m.params.type}]`, t); if (t.startsWith("FAILED")) stop(3, "STOPPED on an error, no picture taken"); }
  else if (m.method === "Runtime.exceptionThrown") stop(3, "[exception] " + (m.params.exceptionDetails.exception?.description ?? m.params.exceptionDetails.text) + "\nSTOPPED on an error, no picture taken");
};
const send = (method, params = {}) => new Promise((r) => { const i = ++id; wait.set(i, r); s.send(JSON.stringify({ id: i, method, params })); });
const ev = async (x) => (await send("Runtime.evaluate", { expression: x, awaitPromise: true, returnByValue: true })).result?.value;
const visit = async (to, vw, vh) => {
  await send("Emulation.setDeviceMetricsOverride", { width: vw, height: vh, deviceScaleFactor: 1, mobile: false });
  await send("Page.navigate", { url: to });
  while (!over && !(await ev("window.READY===true||!!window.FAILED"))) await new Promise((r) => setTimeout(r, 60));
  { const why = await ev("window.FAILED"); if (why) stop(3, String(why).slice(0, 700) + "\nSTOPPED on an error, no picture taken"); }
  if (over) await new Promise(() => {});
  return JSON.parse((await ev("JSON.stringify(window.INFO||null)")) ?? "null");
};
await send("Runtime.enable");
await send("Page.enable");
const small = new URL(url); for (const k of ["ss", "bench"]) small.searchParams.delete(k); small.searchParams.set("t", "4");
const first = await visit(small.href, 640, 360);
console.log("small first:", JSON.stringify(first));
if (first?.gpuMs > 400) stop(4, "STOPPED: the small picture alone took over 400 ms, so the full size was not tried");
if (over) await new Promise(() => {});
console.log("info:", JSON.stringify(await visit(url, +w, +h)));
let shots = 0;
const picture = async (to) => { const p = await send("Page.captureScreenshot", { format: "png" }); writeFileSync(to, Buffer.from(p.data, "base64")); console.log("wrote", to); };
const VK = { ArrowUp: 38, ArrowDown: 40, ArrowLeft: 37, ArrowRight: 39, ShiftLeft: 16, Space: 32 }, press = (type, code) => send("Input.dispatchKeyEvent", { type, code, key: code.replace(/^Key/, "").replace(/Left$|Right$/, (q) => (code.startsWith("Arrow") ? q : "")).toLowerCase(), windowsVirtualKeyCode: VK[code] ?? code.charCodeAt(3) });
const HOLD = `var S=SCENE.s,G=S.him.g,F=S.him.foes; if(!S.holds){S.holds=true;const go=S.go;S.go=(dt,t)=>{if(window.FACE&&!window.HELD){const f=F.filter(f=>f.state!=='dead').sort((a,b)=>Math.hypot(a.x-S.him.x,a.y-S.him.y)-Math.hypot(b.x-S.him.x,b.y-S.him.y))[0];if(f){const w=Math.atan2(f.x-S.him.x,f.y-S.him.y)-S.him.yaw,o=Math.atan2(Math.sin(w),Math.cos(w));S.held.left=o<-.05;S.held.right=o>.05;}}go(window.HELD?0:dt,t);if(window.COND&&!window.HELD&&COND())window.HELD=true;};} `;
for (const step of (process.env.KEYS ?? "").split(" ").filter(Boolean)) {
  if (over) break;
  if (/^[+-]Key|^[+-]\w+$/.test(step)) { await press(step[0] === "+" ? "rawKeyDown" : "keyUp", step.slice(1)); continue; }
  if (step.startsWith("do=")) { await ev(HOLD + step.slice(3)); continue; }
  if (step.startsWith("when=")) { await ev(`${HOLD} window.COND=()=>(${step.slice(5)}); 0`); const till = Date.now() + 5000; while (!over && Date.now() < till && !(await ev("window.HELD===true||!!window.FAILED"))) await new Promise((r) => setTimeout(r, 25)); if (await ev("window.FAILED")) stop(3, "STOPPED on an error"); const got = await ev("window.HELD===true"); if (got) { await new Promise((r) => setTimeout(r, 60)); await picture(out.replace(/\.png$/, `-${++shots}.png`)); } console.log(got ? "held at" : "NEVER CAME", step.slice(5), await ev("window.COND=null,window.HELD=false,JSON.stringify(INFO)")); continue; }
  if (step === "shot") { await picture(out.replace(/\.png$/, `-${++shots}.png`)); continue; }
  const [which, secs = "0.05"] = step.split(":"), codes = which.split("+").filter(Boolean), from = await ev("LOG.length");
  for (const c of codes) await press("rawKeyDown", c);
  await new Promise((r) => setTimeout(r, Number(secs) * 1000));
  for (const c of codes) await press("keyUp", c);
  console.log(step.padEnd(24), await ev(`(()=>{const l=LOG.slice(${from}),q=(i,p)=>{const v=l.map(x=>x[i]).sort((a,b)=>a-b);return +(v[Math.min(v.length-1,Math.floor(v.length*p))]??0).toFixed(1)};return JSON.stringify({him:INFO.him,breath:INFO.breath,frames:l.length,gap:[q(0,.5),q(0,.95),q(0,1)],gpu:[q(1,.5),q(1,.95),q(1,1)],js:[q(2,.5),q(2,1)],draw:[q(3,.5),q(3,1)],hud:q(4,.9),size:INFO.size[0]})})()`));
}
if (process.env.EVAL) console.log("eval:", await ev(process.env.EVAL));
const shot = await send("Page.captureScreenshot", { format: "png" });
writeFileSync(out, Buffer.from(shot.data, "base64"));
console.log("wrote", out);
stop(0);
