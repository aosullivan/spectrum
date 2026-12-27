// Opens the page. The people are by far the longest thing to make, most of a second each,
// and there are eighty shapes of them; so they are made on whatever cores there are to
// spare, and nobody waits: main.js begins at once, and has the moor to build meanwhile.
// Everybody is made roughly to begin with, which is how he is seen from any way off. He is
// made finely when he is somewhere about, the nearest first, and most of them never are.
// Until one comes there is a stand-in for him (`later`), and engine.js draws the rough one.
// If a browser will not have any of it they are made here, a few seconds slower.
"use strict";
(() => {
const WORK = [["innkeeper", 1], ["reeve", 1], ["hermit", 1], ["warden", 1], ["nomad", 1], ["goblin", 1], ["dead", 1], ["devil", 1], ["tyrant", 1], ["wraith", 1], ["baker", 1], ["reedcutter", 1], ["wyrm", 1], ["soldier", 1], ["witch", 1], ["villager", 1], ["lookout", 1], ["gaoler", 1], ["king", 1], ["bull", 1], ["orc", 1], ["troll", 1], ["spider", 1], ["hens", 1], ["raven", 1], ["garg", 1], ["lugh", 1], ["spearman", 1], ["hunter", 1], ["first", 1], ["ferryman", 1], ["queen", 1], ["shade", 1], ["seer", 1], ["mason", 1], ["tinker", 1], ["watch", 1], ["smith", 1], ["chandler", 1], ["child", 1], ["weaver", 1], ["honey", 1], ["eldest", 1], ["lamplighter", 1], ["keeper", 1], ["landlady", 1], ["innkeeper", 2.6], ["reeve", 2.6], ["hermit", 2.6], ["warden", 2.6], ["nomad", 2.6], ["goblin", 1.9], ["dead", 1.9], ["devil", 1.9], ["tyrant", 1.9], ["wraith", 1.9], ["baker", 2.6], ["reedcutter", 2.6], ["wyrm", 2.6], ["soldier", 2.6], ["witch", 2.6], ["villager", 2.6], ["lookout", 2.6], ["gaoler", 1.9], ["king", 1.9], ["bull", 1.9], ["orc", 1.9], ["troll", 1.9], ["spider", 1.9], ["raven", 1.9], ["garg", 1.9], ["lugh", 2.6], ["spearman", 2.6], ["hunter", 2.6], ["first", 2.6], ["ferryman", 2.6], ["queen", 1.9], ["shade", 2.6], ["seer", 2.6], ["mason", 2.6], ["tinker", 2.6], ["watch", 2.6], ["smith", 2.6], ["chandler", 2.6], ["child", 2.6], ["weaver", 2.6], ["honey", 2.6], ["eldest", 2.6], ["lamplighter", 2.6], ["keeper", 2.6], ["landlady", 2.6], ["hens", 2.4]].filter(([n]) => WL.moulds[n]);
const word = document.getElementById("opening"), t0 = performance.now(); let begun = false, crew = [];
/** For a picture only the first few frames are ever drawn, so there everybody is made before it begins. */
const posed = /[?&](t|scene|bench|cam)=/.test(location.search), key = (name, fine) => name + " " + fine, known = new Set(WORK.map((q) => key(...q)));
const begin = () => { if (begun) return; begun = true; const s = document.createElement("script"); s.src = "main.js"; s.onload = () => requestAnimationFrame(() => requestAnimationFrame(uncover)); document.body.append(s); };
/** The word comes off when nobody in the picture is still to come and the walls have their surfaces, or after some seconds whatever happens. */
const uncover = () => { if ((WL.missing || WL.surfaces?.due) && performance.now() - t0 < 6000) requestAnimationFrame(uncover); else word?.remove(); };
/** What is said to the other core: everything that was kept, and then how to answer. It says it is there before it reads the rest. */
const said = () => `"use strict"; self.postMessage(0); self.window = self; self.WL = { parts: [], moulds: {}, cast: new Map(), part: (f) => f(), mould: (n, f) => ((WL.moulds[n] = f), f), people: { figures: {} } };\n${WL.parts.map((f) => `(${f})();`).join("\n")}
const flat = (m, give) => { const o = { v: new Float32Array(m.v), i: new Uint32Array(m.i) }; give.push(o.v.buffer, o.i.buffer); if (m.edge) o.edge = m.edge; if (m.kit) { o.kit = {}; for (const k in m.kit) o.kit[k] = flat(m.kit[k], give); } return o; };
self.onmessage = ({ data: [name, fine] }) => { const give = [], m = flat(WL.moulds[name](fine), give); self.postMessage([name, fine, m], give); };`;

// `due`: the stand-ins for whoever has not come. `wanted`: how far off he is, if he has been asked for. `sent`: who is being made now.
const due = new Map(), wanted = new Map(), sent = new Set(), rims = new Map(), cores = Math.min(6, (navigator.hardwareConcurrency || 1) - 2); let url = null, left = [], idle = 0;
/** Where his blade ends. It is the same however finely he is made, so the rough one's will do for the other. */
const rim = (name) => rims.get(name) ?? rims.set(name, [[0, 0, 0], [0, 0, 0]]).get(name);
/** Somebody has come: he takes the place of whatever was standing in for him, or waits in the cast until he is called. */
const come = (name, fine, m) => { const k = key(name, fine), those = due.get(k); sent.delete(k); wanted.delete(k); due.delete(k); m.name = name; m.fine = fine; WL.forged.made++; m.edge?.forEach((p, i) => (rim(name)[i] = p)); if (!those) { WL.cast.set(k, m); return; } for (const o of those) { o.late = false; for (const f of o.then) f(m); } };
/** Made on this core, all of it: some are made out of others, and those must not be put off either. */
const here = ([name, fine]) => { const { later } = WL; WL.later = null; try { come(name, fine, WL.moulds[name](fine)); } finally { WL.later = later; } }, give = (w, job) => { sent.add(key(...job)); w.jobs.push(job); w.postMessage(job); };
const nearest = () => { let k = null, d = Infinity; for (const [q, far] of wanted) if (far < d && !sent.has(q)) { k = q; d = far; } return k && [due.get(k)[0].name, due.get(k)[0].fine]; };
const hire = () => {
  const w = Object.assign(new Worker(url), { jobs: [], good: false, load: 0 }); crew.push(w);
  w.onmessage = ({ data }) => { if (!data) { w.up = true; if (!posed && crew.every((q) => q.up)) begin(); return; } const [name, fine, m] = data; w.good = true; w.jobs.shift(); come(name, fine, m); next(w); };
  // What cannot be made there is made here; and one that has never made anything is let go.
  w.onerror = (e) => { e.preventDefault(); WL.forged.why = "could not: " + e.message; const lost = w.jobs.splice(0, w.good ? 1 : Infinity); if (!w.good) { w.terminate(); crew.splice(crew.indexOf(w), 1); } lost.forEach(here); if (w.good) next(w); else if (!crew.length) begin(); };
  return w;
};
/** Something more for one of them to do. With nothing left for any of them they are let go, and hired again when they are wanted. */
const next = (w) => {
  if (w.jobs.length) return; const job = left.shift() ?? nearest(); if (job) { give(w, job); return; } if (crew.some((q) => q.jobs.length)) return;
  WL.forged.ms ||= Math.round(performance.now() - t0); if (posed) begin(); clearTimeout(idle); idle = setTimeout(() => { if (!crew.some((q) => q.jobs.length)) for (const q of crew.splice(0)) q.terminate(); }, 8000);
};
WL.forged = { why: "made", made: 0, ms: 0 };
if (!posed) {
  WL.later = (name, fine) => { const k = key(name, fine); if (!known.has(k) || (!url && fine > 1)) return null; const o = { name, fine, late: true, v: [], i: [], kit: {}, edge: rim(name), then: [] }; if (due.has(k)) due.get(k).push(o); else due.set(k, [o]); return o; };
  /** Somebody is `far` off, and is wanted. It is asked for every frame, for as long as he is about. */
  WL.ask = (name, fine, far) => { const k = key(name, fine); if (!due.has(k)) return; wanted.set(k, far); if (!url) { if (far < 250) here([name, fine]); return; } if (sent.has(k)) return; const w = crew.find((q) => !q.jobs.length) ?? (crew.length < cores ? hire() : null); if (w) next(w); };
}
try {
  if (cores < 2) throw new Error("too few cores"); url = URL.createObjectURL(new Blob([said()], { type: "text/javascript" })); while (crew.length < cores) hire();
  if (posed) { left = WORK.slice(); crew.slice().forEach(next); }
  else {
    // Nobody here can hand anything out while the moor is being built, nor can any of them so much as start; so it is not begun until they have all said they are there, and each is told the whole of his share now: whoever is beside the place he wakes in, then everybody roughly, those he could see from there before the rest, then the others about. 1100 is as far off as anybody is drawn; how far the creatures are is not known here.
    const at = WL.wakes?.() ?? { x: 0, y: 40 }, off = new Map(); for (const p of WL.people?.table ?? []) for (const n of p.figure === "reeve" ? ["reeve", "hens"] : [p.figure]) off.set(n, Math.min(off.get(n) ?? Infinity, Math.hypot(p.x - at.x, p.y - at.y)));
    const by = (a, b) => (off.get(a[0]) ?? 1100) - (off.get(b[0]) ?? 1100), near = WORK.filter(([n, f]) => f === 1 && off.get(n) < 600).sort(by), beside = near.filter(([n]) => off.get(n) < 260);
    for (const job of [...beside, ...WORK.filter(([, f]) => f > 1).sort(by), ...near.slice(beside.length)]) { const w = crew.reduce((a, b) => (b.load < a.load ? b : a)); w.load += job[1] > 1 ? 1 : 5; give(w, job); }
  }
} catch (e) { url = null; for (const w of crew.splice(0)) w.terminate(); WL.forged.why = "would not: " + e.message; }
if (!url) begin(); else if (!posed) setTimeout(begin, 1000);
})();
