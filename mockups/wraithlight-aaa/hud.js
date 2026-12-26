"use strict";
// The panel, pared back: compass and goal, life and power, the three gems, the scrolls and the dial. Drawn over the picture, `H` hides it.
// What comes back draws it again, for a scene that moves.
WL.hud = (s) => {
  const ns = "http://www.w3.org/2000/svg", deg = 180 / Math.PI, INK = "#f4ecff", GOLD = "#ffd27a", mod = (a) => ((a % 360) + 360) % 360, R = 86, cx = 1786, cy = 944;
  const draw = () => {
  const h = s.hud, out = [], yaw = s.where.yaw * deg;
  const text = (x, y, t, size, o = {}) => out.push(`<text x="${x}" y="${y}" font-size="${size}" text-anchor="${o.at ?? "middle"}" fill="${o.fill ?? INK}" letter-spacing="${o.gap ?? 3}" opacity="${o.op ?? 1}">${t}</text>`);
  // Compass: a hairline that fades at both ends, and the bearings that fall on it.
  const span = 62, X = (b) => 960 + (mod(b - yaw + 180) - 180) / span * 300, on = (x) => Math.max(0, 1 - Math.pow(Math.abs(x - 960) / 300, 3));
  out.push(`<rect x="650" y="62" width="620" height="1.5" fill="url(#fade)"/><path d="M960 71l6 9h-12z" fill="${INK}"/>`);
  for (let b = 0; b < 360; b += 15) { const x = X(b); if (Math.abs(x - 960) > 298) continue; const n = { 0: "N", 45: "NE", 90: "E", 135: "SE", 180: "S", 225: "SW", 270: "W", 315: "NW" }[b]; if (n) text(x, 50, n, n.length > 1 ? 17 : 23, { gap: 1, op: on(x) }); else out.push(`<rect x="${x - 0.75}" y="52" width="1.5" height="8" fill="${INK}" opacity="${on(x) * 0.6}"/>`); }
  const gx = X(h.goal.bearing * deg), off = Math.abs(gx - 960) > 296; out.push(off ? `<path d="M${gx < 960 ? "640 62l14 -9v18" : "1280 62l-14 -9v18"}z" fill="${GOLD}"/>` : `<path d="M${gx} 51l8 11 -8 11 -8 -11z" fill="${h.boss ? "#ff6a4a" : GOLD}"/>`);
  if (!h.boss) text(960, 112, h.goal.text, 21, { gap: 2.5 }); if (h.goal.far) text(960, 138, h.goal.far, 18, { fill: GOLD, gap: 2 });
  if (h.boss) { text(960, 116, h.boss.name, 25, { gap: 5 }); out.push(`<rect x="720" y="132" width="480" height="7" rx="3.5" fill="#0b0818" opacity=".62"/><rect x="720" y="132" width="${480 * h.boss.life}" height="7" rx="3.5" fill="url(#ghost)"/>`); }
  // Life, power and the gems.
  const bar = (y, k, fill, name) => { out.push(`<rect x="72" y="${y}" width="330" height="9" rx="4.5" fill="#0b0818" opacity=".6"/><rect x="72" y="${y}" width="${330 * k}" height="9" rx="4.5" fill="url(#${fill})"/>`); text(72, y - 9, name, 16, { at: "start", gap: 2 }); };
  if (h.breath === undefined) { bar(948, h.life, "life", "Life"); bar(1000, h.power, "power", h.second ?? "Power"); }
  else {
    bar(900, h.life, "life", "Life"); bar(952, h.power, "power", "Power"); bar(1004, h.breath, "breath", "Breath"); if (h.over > 0.005) out.push(`<rect x="72" y="895" width="${330 * Math.min(1, h.over)}" height="3" rx="1.5" fill="#ffc2c8"/>`);
    text(402, 891, `Level ${h.level}`, 16, { at: "end", gap: 2 }); if (h.gold) text(402, 943, `${h.gold} gold`, 16, { at: "end", gap: 2, fill: GOLD });
    // The scrolls he can read, on the keys that use them, and how much is left of a shield.
    h.scrolls.forEach(({ id, left }, i) => { const x = 470 + i * 62, col = { ward: "#6fb8ff", mend: "#ff6a7e", hush: "#b48cff", nova: "#ff9a3c" }[id], on = id === "ward" && h.ward > 0; if (!left && !on) { out.push(`<circle cx="${x}" cy="982" r="25" fill="#0b0818" opacity=".34"/><circle cx="${x}" cy="982" r="25" fill="none" stroke="${INK}" stroke-width="1" opacity=".35"/>`); text(x, 1026, i + 1, 15, { gap: 0, op: 0.5 }); return; }
      out.push(`<circle cx="${x}" cy="982" r="25" fill="#0b0818" opacity=".62"/><circle cx="${x}" cy="982" r="25" fill="none" stroke="${col}" stroke-width="${on ? 4 : 1.8}"${on ? ` stroke-dasharray="${157 * Math.min(1, h.ward / 6)} 157" transform="rotate(-90 ${x} 982)"` : ""}/><path transform="translate(${x} 982)" d="${{ ward: "M0 -15l13 5c0 12 -4 20 -13 26c-9 -6 -13 -14 -13 -26z", mend: "M0 13c-8 -7 -14 -12 -14 -19c0 -8 10 -10 14 -3c4 -7 14 -5 14 3c0 7 -6 12 -14 19z", hush: "M0 -15l3 10l10 -3l-7 8l7 8l-10 -3l-3 10l-3 -10l-10 3l7 -8l-7 -8l10 3z", nova: "M0 -16c3 7 11 10 10 20a10.5 10.5 0 0 1 -21 0c0 -5 3 -7 4 -11c2 2 3 3 3 5c3 -4 4 -8 4 -14z" }[id]}" fill="${col}" opacity="${left ? 1 : 0.35}"/>`); text(x, 1026, i + 1, 15, { gap: 0 }); if (left > 1) text(x + 28, 966, left, 15, { gap: 0 }); });
  }
  if (h.word) text(960, 846, h.word, 25, { gap: 1.5 });
  if (h.gems !== undefined) for (let i = 0; i < 3; i++) out.push(`<path d="M${346 + i * 24} 926l8 9 -8 9 -8 -9z" fill="${i < h.gems ? "#ff5fa8" : "#0b081888"}" stroke="#ff8cc4" stroke-width="1.6"/>`);
  // Scrolls: fire is known, three are still to be found.
  if (h.gems !== undefined) for (let i = 0; i < 4; i++) { const x = 470 + i * 62; out.push(`<circle cx="${x}" cy="982" r="25" fill="#0b0818" opacity="${i ? 0.34 : 0.62}"/><circle cx="${x}" cy="982" r="25" fill="none" stroke="${i ? INK : GOLD}" stroke-width="${i ? 1 : 2}" opacity="${i ? 0.35 : 1}"/>`); if (!i) { out.push(`<path d="M${x} 965c3 7 11 10 10 20a10.5 10.5 0 0 1-21 0c0-5 3-7 4-11 2 2 3 3 3 5 3-4 4-8 4-14z" fill="url(#fire)"/>`); text(x, 1026, "1", 15, { gap: 0 }); } }
  // The dial, turned the way he faces, from the same places on the map.
  const reach = h.dial.reach, c = Math.cos(-s.where.yaw), n = Math.sin(-s.where.yaw), P = (x, y) => { const dx = (x - s.where.x) / reach * R, dy = (y - s.where.y) / reach * R; return [cx + dx * c + dy * n, cy - (dy * c - dx * n)]; };
  out.push(`<circle cx="${cx}" cy="${cy}" r="${R}" fill="#0c0a1c" opacity=".58"/><g clip-path="url(#dial)">`);
  for (const l of h.dial.lines) out.push(`<polyline points="${l.at.map((p) => P(...p).map((v) => v.toFixed(1)).join(",")).join(" ")}" fill="${l.fill ?? "none"}" stroke="${l.col}" stroke-width="${l.w ?? 2}" opacity="${l.op ?? 1}"/>`);
  for (const d of h.dial.dots) { const p = P(d.x, d.y); out.push(`<circle cx="${p[0].toFixed(1)}" cy="${p[1].toFixed(1)}" r="${d.r ?? 4}" fill="${d.fill ?? "none"}" stroke="${d.col}" stroke-width="1.6"/>`); }
  const no = P(s.where.x, s.where.y + reach * 0.82); out.push(`</g><circle cx="${cx}" cy="${cy}" r="${R}" fill="none" stroke="${INK}" stroke-width="1.6" opacity=".75"/><path d="M${cx} ${cy - 10}l7 17 -7 -4 -7 4z" fill="${INK}"/>`); text(no[0], no[1] + 6, "N", 17, { gap: 0 });
  if (off) { const a = h.goal.bearing - s.where.yaw, q = [cx + Math.sin(a) * R, cy - Math.cos(a) * R]; out.push(`<path d="M${q[0]} ${q[1] - 9}l8 9 -8 9 -8 -9z" fill="${GOLD}"/>`); }
  // Somewhere to go: the list, with the mark on one of it.
  if (h.choice) { const n = h.choice.of.length, y0 = 520 - n * 26; out.push(`<rect x="700" y="${y0 - 78}" width="520" height="${n * 52 + 152}" rx="6" fill="#0b0818" opacity=".78"/><rect x="700" y="${y0 - 78}" width="520" height="2" fill="#5fc8ff" opacity=".8"/>`); text(h.choice.side ? 748 : 960, y0 - 30, h.choice.title, 24, { fill: "#8fdcff", gap: 2.5, at: h.choice.side ? "start" : "middle" }); h.choice.of.forEach((name, i) => { const y = y0 + 26 + i * 52, on = i === h.choice.at; if (on) out.push(`<rect x="724" y="${y - 32}" width="472" height="46" rx="4" fill="#5fc8ff" opacity=".16"/><path d="M748 ${y - 18}l7 9 -7 9 -7 -9z" fill="${GOLD}"/>`); const cost = h.choice.side?.[i], op = h.choice.dim?.[i] ? (on ? 0.7 : 0.42) : on ? 1 : 0.72; if (h.choice.side) { text(776, y, name, 25, { gap: 1.5, at: "start", op }); if (cost) text(1172, y, cost, 21, { gap: 1.2, at: "end", op, fill: GOLD }); } else text(960, y, name, 25, { gap: 1.5, op }); }); if (h.choice.says) { const y1 = y0 + n * 52 + 92, words = h.choice.says.split(" "), lines = [""]; for (const w of words) { if ((lines[lines.length - 1] + w).length > 46) lines.push(""); lines[lines.length - 1] += w + " "; } out.push(`<rect x="700" y="${y1 - 14}" width="520" height="${lines.length * 30 + 22}" rx="6" fill="#0b0818" opacity=".78"/>`); lines.forEach((l, i) => text(960, y1 + 18 + i * 30, l.trim(), 20, { gap: 0.8 })); text(1172, y0 - 30, h.choice.purse, 17, { gap: 1, at: "end", fill: GOLD }); } text(960, y0 + n * 52 + 44, h.choice.foot ?? "Up and down choose, E goes", 17, { gap: 1.5, op: 0.7 }); }
  if (h.told) { text(960, 300, h.told[0], 46, { gap: 6 }); if (h.told[1]) text(960, 340, h.told[1], 21, { fill: GOLD, gap: 2.5 }); }
  return out.join("");
  };
  const stop = (id, a, b, more = "") => `<linearGradient id="${id}" ${more}><stop offset="0" stop-color="${a}"/><stop offset="1" stop-color="${b}"/></linearGradient>`;
  const el = document.createElementNS(ns, "svg"); el.setAttribute("viewBox", "0 0 1920 1080"); el.id = "hud"; el.setAttribute("aria-hidden", "true");
  el.innerHTML = `<defs><linearGradient id="fade"><stop offset="0" stop-color="${INK}" stop-opacity="0"/><stop offset=".25" stop-color="${INK}"/><stop offset=".75" stop-color="${INK}"/><stop offset="1" stop-color="${INK}" stop-opacity="0"/></linearGradient>${stop("life", "#c81e3c", "#ff5a5a")}${stop("power", "#1f7fe0", "#6fe6ff")}${stop("breath", "#8a8f9c", "#f2f0e6")}${stop("ghost", "#7a4ce0", "#5cf0b0")}${stop("fire", "#ffe08a", "#ff5a1e", 'x2="0" y2="1"')}<clipPath id="dial"><circle cx="${cx}" cy="${cy}" r="${R}"/></clipPath></defs><g id="live">${draw()}</g>`;
  document.body.append(el); const live = el.querySelector("#live"); let shown = ""; addEventListener("keydown", (e) => { if (e.key === "h" || e.key === "H") el.style.display = el.style.display ? "" : "none"; });
  return () => { if (el.style.display) return; const now = draw(); if (now !== shown) live.innerHTML = shown = now; };
};
