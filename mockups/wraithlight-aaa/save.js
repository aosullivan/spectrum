// The game's own way of writing itself down (saved.ts), given somewhere to write.
// K keeps his place, and R twice begins again. Load it after people.js.
"use strict";
window.WL = window.WL || {};
(() => {
// A page from before 27 December 2026 cannot read what this one writes, and would begin again and write over it; and the browser
// has one place for all of them. So this one has a place of its own, reads the other until it has been written in, and leaves that be: begun again, there is an empty one here, and the other is as it was.
const OLD = "wraithlight-clear-the-road", KEY = OLD + "-3", page = typeof document !== "undefined", asked = page ? new URLSearchParams(location.search).get("save") : null;
/** Null for a page that is not to remember anything: ?save=0, and whatever is drawn for its picture. */
const store = () => WL.store !== undefined ? WL.store : page && asked !== "0" && !new URLSearchParams(location.search).has("t") ? { read: () => { try { return (localStorage.getItem(KEY) ?? localStorage.getItem(OLD)) || null; } catch { return null; } }, write: (text) => { try { localStorage.setItem(KEY, text ?? ""); return true; } catch { return false; } } } : null;
/** Where he is going to wake, for whoever wants to know before there is a game (forge.js). */
WL.wakes = () => { try { return JSON.parse(store()?.read() ?? null)?.at ?? null; } catch { return null; } };
const own = WL.goer;
WL.goer = (D, solids, more) => {
  // The page makes a game with nowhere to be written down. This one has somewhere.
  const mod = window.RPG("game"), { Game } = mod, keeper = store(); let him;
  mod.Game = keeper ? class extends Game { constructor() { super(keeper); } } : Game; try { him = own(D, solids, more); } finally { mod.Game = Game; }
  // He is put at the start of the road whatever was written; so he is put back.
  const g = him.g, was = g.camp?.cam; if (was) him.put(was.x, was.y, was.yaw); him.resumed = !!was;
  // Something may have been built since on the very place; then it is the nearest clear one, and he wakes there from now on too.
  if (was && was.x < 1e4 && !him.tavern?.inside) { const free = (x, y, k) => { const [a, b] = him.round(x, y, 0); return Math.hypot(a - x, b - y) < k && !him.walled(x, y); }, clear = (x, y) => [[0, 0], [3, 0], [-3, 0], [0, 3], [0, -3]].every(([a, b]) => free(x + a, y + b, 0.01)) && him.leave(x, y) < 0; if (!free(was.x, was.y, 1)) search: for (let r = 6; r < 240; r += 6) for (let i = 0; i < 24; i++) { const x = was.x + Math.sin(i / 24 * 2 * Math.PI) * r, y = was.y + Math.cos(i / 24 * 2 * Math.PI) * r; if (clear(x, y)) { was.x = x; was.y = y; him.put(x, y, was.yaw); break search; } } }
  const tell = (text) => { him.note = [WL.people ? WL.people.letters(text) : text, g.t + 3]; };
  him.save = () => { if (g.talk || g.down > 0) return false; if (g.leap) { tell("NOT IN MID AIR"); return false; } g.keep(true, false); tell(g.told.text); return /^SAVED/.test(g.told.text); };
  him.again = () => { g.keep(false, true); if (!g.over) tell(g.told.text); return !!g.over; };
  // He wakes where he saved, if he has, and not at the stones.
  const word = him.word; him.word = () => { const said = word(), n = g.notice && g.t < g.notice.until ? g.notice.text : ""; return g.camp && n.startsWith("THE STONES CALL") ? "You wake where you saved. Your enemies are back." : said; };
  return him;
};
const scene = WL.scenes.glide;
WL.scenes.glide = (E, more) => {
  const s = scene(E, more), him = s.him; if (him.resumed) { const go = s.go; let first = null; s.go = (dt, t) => { go(dt, t); first ??= t; if (t - first < 5.1 && s.hud) s.hud.told = null; }; }   // what was done before is not news
  if (page) { const css = document.createElement("style"); css.textContent = `#say::after{content:"E speaks to whoever is near. K saves, and R twice begins again."}`; document.head.append(css); }
  if (page) addEventListener("keydown", (e) => { if (e.repeat || e.metaKey || e.ctrlKey || e.altKey || document.getElementById("say")?.classList.contains("held")) return; if (e.code === "KeyK") him.save(); else if (e.code === "KeyR" && him.again()) location.reload(); });
  return s;
};
})();
