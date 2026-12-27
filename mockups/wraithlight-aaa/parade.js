// A row of goblins held still, one to a stance, for looking them over: ?scene=goblins&t=4
// `far` is how far off they stand, `from` which side they are seen from, `only` picks one.
"use strict";
(() => {
WL.scenes.goblins = (E) => {
  const q = new URLSearchParams(location.search), s = WL.scenes.glide(E), g = WL.goblin, m = g.make(Number(q.get("fine") || 1)), body = E.uploadSkin(m), kit = Object.fromEntries(Object.entries(m.kit).map(([k, v]) => [k, E.uploadSkin(v)]));
  const [x0, y0] = (q.get("spot") ?? "40,700").split(",").map(Number), look = Number(q.get("look") ?? 0.35), far = Number(q.get("far") ?? 70), from = Number(q.get("from") ?? 0), only = q.get("only"), H = (x, z) => WL.heightAt(E.inFine(s, x, -z) ? s.fine : s.far, x, z);
  const row = [["idle", (t) => g.POSE.idle(t, 0.2), ["knife", "rag"]], ["run", () => g.POSE.run(Number(q.get("p") ?? 0.1), 118, [0, -1], 1), ["cleaver", "knot"]], ["alert", () => g.POSE.alert(0.45), ["knife", "cap", "pad"]], ["warn", (t) => g.POSE.warn(1, 1, t), ["knife", "rag"]], ["strike", () => g.POSE.strike(0.55), ["cleaver", "cap", "pad"]], ["land", (t) => g.POSE.land(0.15, t), ["knife", "knot"]], ["reel", (t) => g.POSE.reel(0.4, t), ["cleaver", "rag"]], ["fall", () => g.POSE.fall(1.6, 0.7), ["knife", "knot"]], ["squat", (t) => g.POSE.squat(t, 0.4), ["knife", "cap"]]].filter((r) => !only || only.split(",").includes(r[0]));
  const tints = [[1, 1, 1], [0.8, 1.05, 1.5], [1.25, 0.95, 0.8]], cloths = [[1.1, 0.07, 0.05], [0.42, 0.12, 0.95], [1.15, 0.55, 0.05]], gap = Number(q.get("gap") ?? 21), f = [Math.sin(look), Math.cos(look)];
  const go = s.go; s.at(x0, y0, look); go(0, 0); s.go = undefined; s.things = s.things.filter((t) => !t.his); s.see = null; const eye = [x0, H(x0, -y0) + Number(q.get("up") ?? 17), -y0];
  s.update = (t) => {
    go(0, t); s.see = null; s.hud = { ...s.hud, told: null };
    s.skins = row.map(([n, p, k], i) => { const a = (i - (row.length - 1) / 2) * gap, x = x0 + f[0] * far + f[1] * a, y = y0 + f[1] * far - f[0] * a, at = [x, H(x, -y), -y]; return { bones: g.pose(p(t), at, -look + Math.PI + from, 0.19, H), parts: [body, ...k.map((w) => kit[w])], skin: tints[i % 3], cloth: cloths[i % 3], hit: [Number(q.get("flash") ?? 0), Number(q.get("gone") ?? 0), n === "warn" || n === "strike" ? 5 : 2.4, 0.3] }; });
    s.cam = { eye, at: [x0 + f[0] * far, H(x0 + f[0] * far, -y0 - f[1] * far) + Number(q.get("aim") ?? 10), -y0 - f[1] * far], fov: Number(q.get("fov") ?? 47), focus: far };
  };
  return s;
};
// The two who can be spoken to, side by side on quest.html: ?scene=folk&t=4&hud=0
// `who` picks one, `from` turns them, `far`, `up`, `aim` and `fov` are the eye, `say=1` has them talking, `fine` is how closely they are made; `face=aa:1,smile:0.5` puts a face on whoever has a real one (visage.js).
WL.scenes.folk = (E) => {
  const q = new URLSearchParams(location.search), s = WL.scenes.glide(E), n = (k, d) => Number(q.get(k) ?? d), F = WL.folk, who = (q.get("who") ?? "innkeeper,warden").split(","), [x0, y0] = (q.get("spot") ?? "4,560").split(",").map(Number), look = n("look", 0.6), far = n("far", 60), gap = n("gap", 26), f = [Math.sin(look), Math.cos(look)], H = (x, z) => WL.heightAt(E.inFine(s, x, -z) ? s.fine : s.far, x, z);
  const them = who.map((w) => WL.people.figures[w](E)), go = s.go; s.at(x0, y0, look); go(0, 0); s.go = undefined; s.things = s.things.filter((t) => !t.his); s.see = null; const eye = [x0, H(x0, -y0) + n("up", 20), -y0];
  s.update = (t) => {
    go(0, t); s.see = null; s.hud = { ...s.hud, told: null };
    s.skins = them.flatMap((b, i) => { const a = (i - (them.length - 1) / 2) * gap, x = x0 + f[0] * far + f[1] * a, y = y0 + f[1] * far - f[0] * a, p = { at: [x, H(x, -y), -y], yaw: look + Math.PI + n("from", 0), height: { warden: 24, hermit: 27, nomad: 27 }[who[i]] ?? 25, talking: n("say", 0) > 0, away: n("away", 40), ground: H }; let o; for (let k = 40; k >= 0; k--) o = b.draw({ ...p, t: t - k / 30, to: p.yaw + n("turn", 0) }); if (o && q.has("face")) o[0].face = Object.fromEntries(q.get("face").split(",").map((v) => v.split(":")).map(([k, v]) => [k, Number(v)])); return o ?? []; });
    s.cam = { eye, at: [x0 + f[0] * far, H(x0 + f[0] * far, -y0 - f[1] * far) + n("aim", 13), -y0 - f[1] * far], fov: n("fov", 40), focus: far };
  };
  return s;
};
// Any place on the moor, from anywhere: ?scene=place&t=4&hud=0&from=-860,1480,30&at=-945,1580,30&fov=40 (east, north and up from the ground).
WL.scenes.place = (E) => {
  const q = new URLSearchParams(location.search), s = WL.scenes.glide(E), v = (k, d) => (q.get(k) ?? d).split(",").map(Number), H = (x, y) => WL.heightAt(E.inFine(s, x, y) ? s.fine : s.far, x, -y), P = ([x, y, z = 25]) => [x, H(x, y) + z, -y], a = v("from", "-860,1480,30"), b = v("at", "-945,1580,30"), go = s.go; s.at(a[0], a[1], Math.atan2(b[0] - a[0], b[1] - a[1])); go(0, 0); s.go = undefined; if (!q.get("him")) s.things = s.things.filter((t) => !t.his);
  s.update = (t) => { for (let k = 40; k >= 0; k--) go(0, t - k / 30); s.see = null; s.hud = { ...s.hud, told: null }; s.cam = { eye: P(a), at: P(b), fov: Number(q.get("fov") ?? 40), focus: Number(q.get("focus") ?? Math.hypot(b[0] - a[0], b[1] - a[1])) }; }; return s;
};
// The dead, one to a stance: ?scene=bones&t=4&hud=0, with the same things to say as the goblins; `fine=1.9` is how they are from a way off.
WL.scenes.bones = (E) => {
  const q = new URLSearchParams(location.search), s = WL.scenes.glide(E), n = (k, d) => Number(q.get(k) ?? d), g = q.get("who") === "king" ? WL.king : WL.bones, m = g.make(n("fine", 1)), body = E.uploadSkin(m), kit = Object.fromEntries(Object.entries(m.kit).map(([k, v]) => [k, E.uploadSkin(v)]));
  const [x0, y0] = (q.get("spot") ?? "4,560").split(",").map(Number), look = n("look", 0.6), far = n("far", 90), gap = n("gap", 20), only = q.get("only")?.split(","), f = [Math.sin(look), Math.cos(look)], H = (x, z) => WL.heightAt(E.inFine(s, x, -z) ? s.fine : s.far, x, z), P = g.POSE;
  const row = [["idle", (t) => P.idle(t, 0.2)], ["alert", (t) => P.alert(0.45, t)], ["guard", (t) => P.run(0.2, 0, [0, -1], t)], ["run", (t) => P.run(n("p", 0.1), 70 / 0.225, [0, -1], t)], ["warn", (t) => P.warn(1, 1, t)], ["strike", () => P.strike(n("k", 0.5))], ["land", (t) => P.land(0.1, t)], ["reel", (t) => P.reel(0.4, t)], ["fall", () => P.fall(n("k", 0.45))], ...[0.15, 0.3, 0.5, 0.8].map((k, i) => ["down" + i, () => P.fall(k)]), ["heap", () => P.fall(2)]].filter((r) => (only ? only.includes(r[0]) : !/down/.test(r[0]))), go = s.go; s.at(x0, y0, look); go(0, 0); s.go = undefined; s.things = s.things.filter((t) => !t.his); s.see = null; const eye = [x0, H(x0, -y0) + n("up", 17), -y0];
  s.update = (t) => {
    go(0, t); s.see = null; s.hud = { ...s.hud, told: null };
    s.skins = row.map(([name, p], i) => { const a = (i - (row.length - 1) / 2) * gap, x = x0 + f[0] * far + f[1] * a, y = y0 + f[1] * far - f[0] * a, k = (i + n("kit", 0)) % 3; return { bones: g.pose(p(t), [x, H(x, -y), -y], -look + Math.PI + n("from", 0), 0.225, H), parts: [body, ...g.KIT[k % g.KIT.length].map((w) => kit[w])], cloth: g.CLOTH[k % g.CLOTH.length], hit: [n("flash", 0), n("gone", 0), name === "warn" || name === "strike" ? 6 : 2.6, 0.3] }; });
    s.cam = { eye, at: [x0 + f[0] * far, H(x0 + f[0] * far, -y0 - f[1] * far) + n("aim", 11), -y0 - f[1] * far], fov: n("fov", 40), focus: far };
  };
  return s;
};
// The spiders, one to a stance: ?scene=spiders&t=4&hud=0, and the same things to say again.
WL.scenes.spiders = (E) => {
  const q = new URLSearchParams(location.search), s = WL.scenes.glide(E), n = (k, d) => Number(q.get(k) ?? d), g = WL.spider, m = g.make(n("fine", 1)), body = E.uploadSkin(m), P = g.POSE;
  const [x0, y0] = (q.get("spot") ?? "4,560").split(",").map(Number), look = n("look", 0.6), far = n("far", 90), gap = n("gap", 30), only = q.get("only")?.split(","), f = [Math.sin(look), Math.cos(look)], H = (x, z) => WL.heightAt(E.inFine(s, x, -z) ? s.fine : s.far, x, z);
  const row = [["idle", (t) => P.idle(t, 0.2)], ["run", (t) => P.run(n("p", 0.1), 110, [n("dx", 0), n("dy", -1)], t)], ["alert", (t) => P.alert(0.45, t)], ["rear", (t) => P.warn(1, 0, t)], ["warn", (t) => P.warn(1, 1, t)], ["strike", () => P.strike(n("k", 0.45))], ["land", (t) => P.land(0.1, t)], ["reel", (t) => P.reel(0.4, t)], ["fall", () => P.fall(n("k", 1.4))]].filter((r) => !only || only.includes(r[0])), go = s.go; s.at(x0, y0, look); go(0, 0); s.go = undefined; s.things = s.things.filter((t) => !t.his); s.see = null; const eye = [x0, H(x0, -y0) + n("up", 17), -y0];
  s.update = (t) => {
    go(0, t); s.see = null; s.hud = { ...s.hud, told: null };
    s.skins = row.map(([name, p], i) => { const a = (i - (row.length - 1) / 2) * gap, x = x0 + f[0] * far + f[1] * a, y = y0 + f[1] * far - f[0] * a, k = (i + n("kit", 0)) % 3; return { bones: g.pose(p(t), [x, H(x, -y) + (name === "strike" ? n("high", 6) : 0), -y], -look + Math.PI + n("from", 0), n("size", 15) / 60, H), parts: [body], skin: g.SKIN[k].map((c) => c * 1.2), cloth: [1, 1, 1], hit: [n("flash", 0), n("gone", 0), name === "warn" || name === "strike" ? 6 : 2.6, 0.3] }; });
    s.cam = { eye, at: [x0 + f[0] * far, H(x0 + f[0] * far, -y0 - f[1] * far) + n("aim", 7), -y0 - f[1] * far], fov: n("fov", 40), focus: far };
  };
  return s;
};
// The orcs, one to a stance: ?scene=orcs&t=4&hud=0, and the same again.
WL.scenes.orcs = (E) => {
  const q = new URLSearchParams(location.search), s = WL.scenes.glide(E), n = (k, d) => Number(q.get(k) ?? d), g = q.get("who") === "troll" ? WL.troll : WL.orc, m = g.make(n("fine", 1)), body = E.uploadSkin(m), kit = Object.fromEntries(Object.entries(m.kit).map(([k, v]) => [k, E.uploadSkin(v)])), P = g.POSE;
  const [x0, y0] = (q.get("spot") ?? "4,560").split(",").map(Number), look = n("look", 0.6), far = n("far", 90), gap = n("gap", 30), only = q.get("only")?.split(","), f = [Math.sin(look), Math.cos(look)], H = (x, z) => WL.heightAt(E.inFine(s, x, -z) ? s.fine : s.far, x, z);
  const row = [["idle", (t) => P.idle(t, 0.2)], ["alert", (t) => P.alert(0.45, t)], ["run", (t) => P.run(n("p", 0.1), 58, [0, -1], t)], ["warn", (t) => P.warn(1, 1, t)], ["swing", () => P.strike(n("k", 0.5))], ["strike", () => P.strike(1)], ["reel", (t) => P.reel(0.4, t)], ["knees", () => P.fall(0.4)], ["fall", () => P.fall(n("k", 1.4))], ...(P.heave ? [["stoop", (t) => P.heave(0.2, 0, t)], ["heave", (t) => P.heave(1, 1, t)], ["hurl", (t) => P.hurl(n("k", 1), t)]] : [])].filter((r) => !only || only.includes(r[0])), go = s.go; s.at(x0, y0, look); go(0, 0); s.go = undefined; s.things = s.things.filter((t) => !t.his); s.see = null; const eye = [x0, H(x0, -y0) + n("up", 17), -y0];
  s.update = (t) => {
    go(0, t); s.see = null; s.hud = { ...s.hud, told: null };
    s.skins = row.map(([name, p], i) => { const a = (i - (row.length - 1) / 2) * gap, x = x0 + f[0] * far + f[1] * a, y = y0 + f[1] * far - f[0] * a, k = (i + n("kit", 0)) % g.KIT.length; return { bones: g.pose(p(t), [x, H(x, -y), -y], -look + Math.PI + n("from", 0), n("size", 26.5) / 90, H, new Float32Array(g.count * 16)), parts: [body, ...g.KIT[k].map((w) => kit[w]), ...(name === "heave" ? [kit.rock] : [])], skin: g.SKIN[k].map((c) => c * 1.2), cloth: g.CLOTH[k], hit: [n("flash", 0), n("gone", 0), name === "warn" || name === "strike" ? 6 : 2.6, 0.3] }; });
    s.cam = { eye, at: [x0 + f[0] * far, H(x0 + f[0] * far, -y0 - f[1] * far) + n("aim", 13), -y0 - f[1] * far], fov: n("fov", 40), focus: far };
  };
  return s;
};
// The bull, one to a stance: ?scene=bulls&t=4&hud=0, and the same again.
WL.scenes.bulls = (E) => {
  const q = new URLSearchParams(location.search), s = WL.scenes.glide(E), n = (k, d) => Number(q.get(k) ?? d), g = WL.bull, body = E.uploadSkin(g.make(n("fine", 1))), P = g.POSE;
  const [x0, y0] = (q.get("spot") ?? "4,560").split(",").map(Number), look = n("look", 0.6), far = n("far", 90), gap = n("gap", 34), only = q.get("only")?.split(","), f = [Math.sin(look), Math.cos(look)], H = (x, z) => WL.heightAt(E.inFine(s, x, -z) ? s.fine : s.far, x, z);
  const row = [["idle", (t) => P.idle(t, 0.2)], ["alert", (t) => P.alert(0.45, t)], ["walk", (t) => P.walk(n("p", 0.1), 58, [0, -1], t)], ["paw", (t) => P.warn(n("k", 0.45), 0, t)], ["warn", (t) => P.warn(1, 1, t)], ["charge", (t) => P.charge(n("p", 0.2), 230, t)], ["hit", (t) => P.land(0.02, t)], ["land", (t) => P.land(0.4, t)], ["reel", (t) => P.reel(0.4, t)], ["knees", () => P.fall(0.4)], ["fall", () => P.fall(n("k", 1.4))]].filter((r) => !only || only.includes(r[0])), go = s.go; s.at(x0, y0, look); go(0, 0); s.go = undefined; s.things = s.things.filter((t) => !t.his); s.see = null; const eye = [x0, H(x0, -y0) + n("up", 17), -y0];
  s.update = (t) => {
    go(0, t); s.see = null; s.hud = { ...s.hud, told: null };
    s.skins = row.map(([name, p], i) => { const a = (i - (row.length - 1) / 2) * gap, x = x0 + f[0] * far + f[1] * a, y = y0 + f[1] * far - f[0] * a; return { bones: g.pose(p(t), [x, H(x, -y), -y], -look + Math.PI + n("from", 0), n("size", 26.5) / 90, H, new Float32Array(g.count * 16)), parts: [body], skin: [1.2, 1.2, 1.2], cloth: [1, 1, 1], hit: [0, 0, name === "warn" || name === "charge" ? 6 : 2.6, 0.3] }; });
    s.cam = { eye, at: [x0 + f[0] * far, H(x0 + f[0] * far, -y0 - f[1] * far) + n("aim", 13), -y0 - f[1] * far], fov: n("fov", 40), focus: far };
  };
  return s;
};
// The ravens, one to a stance: ?scene=ravens&t=4&hud=0, and the same again; `only=strike&k=0.5` for one of them at one moment.
WL.scenes.ravens = (E) => {
  const q = new URLSearchParams(location.search), s = WL.scenes.glide(E), n = (k, d) => Number(q.get(k) ?? d), g = q.get("who") === "garg" ? WL.garg : WL.ravens, m = g.make(n("fine", 1)), body = E.uploadSkin(m), kit = Object.fromEntries(Object.entries(m.kit).map(([k, v]) => [k, E.uploadSkin(v)]));
  const [x0, y0] = (q.get("spot") ?? "4,560").split(",").map(Number), look = n("look", 0.6), far = n("far", 90), gap = n("gap", 26), only = q.get("only")?.split(","), f = [Math.sin(look), Math.cos(look)], H = (x, z) => WL.heightAt(E.inFine(s, x, -z) ? s.fine : s.far, x, z), P = g.POSE, size = n("size", 13.5) / g.tall;
  const row = [["glide", () => P.idle(4.6, 0)], ["flap", (t) => P.hunt(n("p", 0.1), 60, [0, -1], 120)], ["near", (t) => P.hunt(n("p", 0.6), 60, [0, -1], 40)], ["warn", (t) => P.warn(1, 0, t)], ["set", (t) => P.warn(1, 1, t)], ["dive", (t) => P.strike(n("k", 0.12), t)], ["grab", (t) => P.strike(n("k", 0.5), t)], ["fall", () => P.fall(0.25, 0.43, 0.7)], ["down", () => P.fall(1, 0.43, 0.7)]].concat(g === WL.garg ? [["perch", () => P.perch(1, 0)], ["alert", (t) => P.alert(0.8, t)], ["hunts", () => P.hunt(n("p", 0.1), 120)], ["over", (t) => P.warn(0.6, 0, t)], ["shut", (t) => P.warn(1, 1, t)], ["drop", () => P.strike(0.2)], ["sunk", () => P.sunk(0)], ["up", () => P.sunk(0.8)], ["dead", () => P.fall(2, 0.4, 0.7)]] : []).filter((r) => (g !== WL.garg || !["glide", "flap", "near", "warn", "set", "dive", "grab", "fall", "down"].includes(r[0])) && (!only || only.includes(r[0]))), go = s.go; s.at(x0, y0, look); go(0, 0); s.go = undefined; s.things = s.things.filter((t) => !t.his); s.see = null; const eye = [x0, H(x0, -y0) + n("up", 20), -y0];
  s.update = (t) => {
    go(0, t); s.see = null; s.hud = { ...s.hud, told: null };
    s.skins = row.map(([name, p], i) => { const a = (i - (row.length - 1) / 2) * gap, x = x0 + f[0] * far + f[1] * a, y = y0 + f[1] * far - f[0] * a, k = (i + n("kit", 0)) % 4; return { bones: g.pose(p(t), [x, H(x, -y) + n("lift", name === "down" ? 0 : 8), -y], -look + Math.PI + n("from", 0), size, H), parts: [body, ...g.KIT[k % g.KIT.length].map((w) => kit[w])], cloth: g.CLOTH[k % g.CLOTH.length], hit: [n("flash", 0), n("gone", 0), 4, 0.3], trail: [0, 0.3, 2] }; });
    s.cam = { eye, at: [x0 + f[0] * far, H(x0 + f[0] * far, -y0 - f[1] * far) + n("aim", 14), -y0 - f[1] * far], fov: n("fov", 40), focus: far };
  };
  return s;
};
// The devils, one to a stance: ?scene=devils&t=4&hud=0, on the sand unless `spot` says otherwise.
WL.scenes.devils = (E) => {
  const q = new URLSearchParams(location.search), s = WL.scenes.glide(E), n = (k, d) => Number(q.get(k) ?? d), g = q.get("who") === "tyrant" ? WL.tyrant : WL.devils, m = g.make(n("fine", 1)), body = E.uploadSkin(m), kit = Object.fromEntries(Object.entries(m.kit).map(([k, v]) => [k, E.uploadSkin(v)])), heap = s.things.find((o) => o.heap);
  const [x0, y0] = (q.get("spot") ?? "60,-1210").split(",").map(Number), look = n("look", 2.6), far = n("far", 105), gap = n("gap", 28), only = q.get("only")?.split(","), f = [Math.sin(look), Math.cos(look)], H = (x, z) => WL.heightAt(E.inFine(s, x, -z) ? s.fine : s.far, x, z), P = g.POSE, size = (g === WL.tyrant ? 54 : 27) / g.tall;
  const row = [["idle", (t) => P.idle(t, 0.2)], ["far", (t) => P.swim(n("p", 0.1), 90, 0.9, t)], ["swim", (t) => P.swim(n("p", 0.1), 90, 0, t)], ["alert", () => P.alert(n("k", 0.4))], ["warn", (t) => P.warn(1, 1, t)], ["strike", () => P.strike(n("k", 0.6))], ["land", (t) => P.land(0.2, t)], ...(P.call ? [["call", (t) => P.call(1, n("fixed", 0), t)], ["hurl", () => P.hurl(n("k", 0.6))]] : []), ["grip", (t) => P.grip(n("k", 0.2), 0.3, t)], ["reel", (t) => P.reel(0.25, t)], ["fall", () => P.fall(n("k", 0.4), 0.7)]].filter((r) => !only || only.includes(r[0])), go = s.go; s.at(x0, y0, look); go(0, 0); s.go = undefined; s.things = s.things.filter((t) => !t.his); s.see = null; const eye = [x0, H(x0, -y0) + n("up", 20), -y0];
  s.update = (t) => {
    go(0, t); s.see = null; s.hud = { ...s.hud, told: null }; const l = [];
    s.skins = row.map(([name, p], i) => { const a = (i - (row.length - 1) / 2) * gap, x = x0 + f[0] * far + f[1] * a, y = y0 + f[1] * far - f[0] * a, k = (i + n("kit", 0)) % 5, z = p(t); l.push([x, H(x, -y) - 0.5, -y, 4.6 + 5.9 * Math.min(1, (z.hip[1] + 57) / 50), i, 1, 0.5, 1]); return { bones: g.pose(z, [x, H(x, -y), -y], -look + Math.PI + n("from", 0), size, H, new Float32Array(g.count * 16)), parts: [body, ...g.KIT[k % g.KIT.length].map((w) => kit[w])], skin: g.SKIN[k % g.SKIN.length], cloth: [1, 1, 1], hit: [n("flash", 0), n("gone", 0), name === "call" || name === "hurl" || name === "warn" || name === "strike" || name === "grip" ? 6 : 2.6, 0.3] }; }); if (heap) E.place(heap.gpu, l);
    s.cam = { eye, at: [x0 + f[0] * far, H(x0 + f[0] * far, -y0 - f[1] * far) + n("aim", 13), -y0 - f[1] * far], fov: n("fov", 40), focus: far };
  };
  return s;
};
// The wraiths, one to a stance: ?scene=wraiths&t=4&hud=0.
WL.scenes.wraiths = (E) => {
  const q = new URLSearchParams(location.search), s = WL.scenes.glide(E), n = (k, d) => Number(q.get(k) ?? d), g = WL.wraith, m = g.make(n("fine", 1)), body = E.uploadSkin(m), kit = Object.fromEntries(Object.entries(m.kit).map(([k, v]) => [k, E.uploadSkin(v)]));
  const [x0, y0] = (q.get("spot") ?? "60,-1210").split(",").map(Number), look = n("look", 2.6), far = n("far", 105), gap = n("gap", 24), only = q.get("only")?.split(","), f = [Math.sin(look), Math.cos(look)], H = (x, z) => WL.heightAt(E.inFine(s, x, -z) ? s.fine : s.far, x, z), P = g.POSE, size = 26 / g.tall;
  const row = [["idle", (t) => P.idle(t, 0.2)], ["run", (t) => P.run(0, 64, [0, -1], t)], ["alert", () => P.alert(n("k", 0.45))], ["warn", (t) => P.warn(1, 1, t)], ["strike", () => P.strike(n("k", 1))], ["reel", (t) => P.reel(0.25, t)], ["fall", () => P.fall(n("k", 0.9), 0.7)]].filter((r) => !only || only.includes(r[0])), go = s.go; s.at(x0, y0, look); go(0, 0); s.go = undefined; s.things = s.things.filter((t) => !t.his); s.see = null; const eye = [x0, H(x0, -y0) + n("up", 18), -y0];
  s.update = (t) => {
    go(0, t); s.see = null; s.hud = { ...s.hud, told: null };
    s.skins = row.map(([name, p], i) => { const a = (i - (row.length - 1) / 2) * gap, x = x0 + f[0] * far + f[1] * a, y = y0 + f[1] * far - f[0] * a; return { bones: g.pose(p(t), [x, H(x, -y), -y], -look + Math.PI + n("from", 0), size, H, new Float32Array(g.count * 16)), parts: [body, ...g.KIT[n("kit", 0)].map((w) => kit[w])], skin: [1, 1, 1], cloth: g.CLOTH[n("dye", 0)], hit: [n("flash", 0), n("gone", 0), name === "warn" || name === "strike" ? 6 : 2.6, 0.3], trail: name === "run" ? [0, 0.3, 1.2] : [0, 0, 0] }; });
    s.cam = { eye, at: [x0 + f[0] * far, H(x0 + f[0] * far, -y0 - f[1] * far) + n("aim", 14), -y0 - f[1] * far], fov: n("fov", 40), focus: far };
  };
  return s;
};
})();
