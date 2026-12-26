// Opens the page. The people are by far the longest thing to make, most of a second each,
// and every one of them can be made without the others; so they are made on whatever
// cores there are to spare, all at once, and main.js begins when the last has come back.
// If a browser will not have it, or something goes wrong there, main.js begins all the
// same and makes them itself: nothing is lost by it but a few seconds.
"use strict";
(() => {
const WORK = [["innkeeper", 1], ["reeve", 1], ["hermit", 1], ["warden", 1], ["nomad", 1], ["goblin", 1], ["dead", 1], ["devil", 1], ["tyrant", 1], ["wraith", 1], ["baker", 1], ["reedcutter", 1], ["wyrm", 1], ["soldier", 1], ["witch", 1], ["villager", 1], ["lookout", 1], ["gaoler", 1], ["king", 1], ["bull", 1], ["orc", 1], ["troll", 1], ["spider", 1], ["hens", 1], ["raven", 1], ["garg", 1], ["lugh", 1], ["spearman", 1], ["hunter", 1], ["first", 1], ["ferryman", 1], ["queen", 1], ["shade", 1], ["seer", 1], ["mason", 1], ["tinker", 1], ["watch", 1], ["smith", 1], ["chandler", 1], ["child", 1], ["innkeeper", 2.6], ["reeve", 2.6], ["hermit", 2.6], ["warden", 2.6], ["nomad", 2.6], ["goblin", 1.9], ["dead", 1.9], ["devil", 1.9], ["tyrant", 1.9], ["wraith", 1.9], ["baker", 2.6], ["reedcutter", 2.6], ["wyrm", 2.6], ["soldier", 2.6], ["witch", 2.6], ["villager", 2.6], ["lookout", 2.6], ["gaoler", 1.9], ["king", 1.9], ["bull", 1.9], ["orc", 1.9], ["troll", 1.9], ["spider", 1.9], ["raven", 1.9], ["garg", 1.9], ["lugh", 2.6], ["spearman", 2.6], ["hunter", 2.6], ["first", 2.6], ["ferryman", 2.6], ["queen", 1.9], ["shade", 2.6], ["seer", 2.6], ["mason", 2.6], ["tinker", 2.6], ["watch", 2.6], ["smith", 2.6], ["chandler", 2.6], ["child", 2.6], ["hens", 2.4]].filter(([n]) => WL.moulds[n]);
const word = document.getElementById("opening"), t0 = performance.now(); let begun = false, crew = [];
const begin = (why) => { if (begun) return; begun = true; for (const w of crew) w.terminate(); crew = []; WL.forged = { why, made: WL.cast.size, ms: Math.round(performance.now() - t0) }; const s = document.createElement("script"); s.src = "main.js"; s.onload = () => requestAnimationFrame(() => requestAnimationFrame(() => word?.remove())); document.body.append(s); };
/** What is said to the other core: everything that was kept, and then how to answer. */
const said = () => `"use strict"; self.window = self; self.WL = { parts: [], moulds: {}, cast: new Map(), part: (f) => f(), mould: (n, f) => ((WL.moulds[n] = f), f), people: { figures: {} } };\n${WL.parts.map((f) => `(${f})();`).join("\n")}
const flat = (m, give) => { const o = { v: new Float32Array(m.v), i: new Uint32Array(m.i) }; give.push(o.v.buffer, o.i.buffer); if (m.edge) o.edge = m.edge; if (m.kit) { o.kit = {}; for (const k in m.kit) o.kit[k] = flat(m.kit[k], give); } return o; };
self.onmessage = ({ data: [name, fine] }) => { const give = [], m = flat(WL.moulds[name](fine), give); self.postMessage([name, fine, m], give); };`;
const cores = Math.min(6, (navigator.hardwareConcurrency || 1) - 2);
if (cores < 2) return begin("too few cores");
try {
  const url = URL.createObjectURL(new Blob([said()], { type: "text/javascript" })), left = WORK.slice(); let out = 0;
  const next = (w) => { const job = left.shift(); if (job) { out++; w.postMessage(job); } else if (!out) begin("made"); };
  for (let i = 0; i < cores; i++) { const w = new Worker(url); w.onerror = (e) => { e.preventDefault(); begin("could not: " + e.message); }; w.onmessage = ({ data: [name, fine, m] }) => { out--; WL.cast.set(name + " " + fine, m); next(w); }; crew.push(w); }
  crew.slice().forEach(next); setTimeout(() => begin("too slow"), 9000);
} catch (e) { begin("would not: " + e.message); }
})();
