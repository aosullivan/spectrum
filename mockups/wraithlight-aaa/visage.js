// Real faces. Everybody's head used to be made here out of round shapes, and looked it; these are the heads of people out of
// Microsoft's Rocketbox library, with skin that was photographed (data/heads, packed by tools/head.mjs). Such a head goes on
// a body of ours at the collar and is one more part of him: it hangs on the same joints, and has besides a few expressions
// of its own, which `face` says how much of: aa oh ee for the mouth, shut for the lids, smile, and the brows up or down.
//
// Load it after shaders.js and folk.js. It is only wanted where there is a picture to draw, so the other cores never see it.
"use strict";
(() => {
const S = WL.glsl, SAYS = ["aa", "oh", "ee", "shut", "smile", "up", "down"], AT = [5, 6, 9, 10, 11, 12, 13], ready = new Map(), HUE = 16, LIE = 17;
const V = S.HEAD + S.LIB + `
layout(location=0) in vec3 aP; layout(location=1) in vec3 aN; layout(location=2) in vec2 aU; layout(location=3) in vec4 aC; layout(location=4) in vec4 aM; layout(location=7) in vec4 aB; layout(location=8) in vec4 aW;
${AT.map((n, i) => `layout(location=${n}) in vec3 aS${i};`).join(" ")}
uniform mat4 uBone[24]; uniform vec4 uFaceA,uFaceB;
out vec3 vP,vL,vB; out vec2 vU; out float vO; out vec2 vE; out vec3 vD; flat out float vK; out mat3 vR;
void main(){ mat4 m=uBone[int(aB.x)]*aW.x+uBone[int(aB.y)]*aW.y+uBone[int(aB.z)]*aW.z+uBone[int(aB.w)]*aW.w;
 vec3 p=aP+aS0*uFaceA.x+aS1*uFaceA.y+aS2*uFaceA.z+aS3*uFaceA.w+aS4*uFaceB.x+aS5*uFaceB.y+aS6*uFaceB.z; vec4 w=m*vec4(p,1.); vP=w.xyz; vR=mat3(m); vB=aN; vL=aP; vU=aU; vO=aC.a; vK=aM.x; vE=vec2(aM.y,aM.z*uFaceA.w); vD=aC.rgb; gl_Position=uVP*w; }`;
const F = S.HEAD + S.LIB + S.NMAP + `
in vec3 vP,vL,vB; in vec2 vU; in float vO; in vec2 vE; in vec3 vD; flat in float vK; in mat3 vR; out vec4 o; uniform sampler2D uHue,uLie; uniform vec4 uHit,uSee; uniform vec3 uSkin;
void main(){ vec3 V=normalize(uEye-vP),nb=normalize(vB); int k=int(vK+.5);
 if(uSee.w>0.){ vec3 h=uSee.xyz-uEye,q=vP-uEye; float l=length(h),t=dot(q,h)/(l*l); float s=smoothstep(3.,14.,length(q)); if(t<.93) s=min(s,smoothstep(uSee.w*.5,uSee.w*1.5,length(q-h*t))); if(ign(gl_FragCoord.xy)>=s) discard; }
 vec3 al=texture(uHue,vU).rgb,q=texture(uLie,vU).rgb,em=vec3(0.); vec3 G=normalize(vR*nb); vec2 s=(q.xy*255.-128.)/127.; mat3 T=frame(G,vP,vU); vec3 N=normalize(T*vec3(s,sqrt(max(.05,1.-dot(s,s))))); float ao=vO,ro=.5,tr=0.,fringe=.3;
 if(k==0){
  // A lid is a few dots of the photograph and then the dark of the eye. As it comes down it takes the skin above it with it, and keeps a line of lashes.
  float lid=smoothstep(.12,.5,vE.y); al=mix(al,mix(textureLod(uHue,vec2(vU.x,.744+(vU.y-.717)*.4),4.).rgb*vec3(1.16,.98,.93),al*.3,smoothstep(.62,.97,vE.x)),lid); if(lid>0.){ N=normalize(mix(N,vR*normalize(vD),lid)); G=normalize(mix(G,vR*normalize(vD),lid)); ao=mix(ao,mix(.68,.95,smoothstep(.2,.65,vE.y)),lid); }
  // Skin: the light goes in and comes out again redder a little way off, so its edges are soft, and the red ones softest.
  float gl=q.z; al*=uSkin; float g=dot(al,vec3(.3,.6,.1)); al=mix(vec3(g),al,.95); float hair=max(smoothstep(.075,.03,g),smoothstep(1.6,1.25,al.r/max(al.g,.001))); // dark, or grey
   ro=mix(mix(.58,.36,smoothstep(.02,.4,gl)),.88,hair); fringe*=1.-hair; gSoft=vec3(.36,.1,.05); tr=.22;
  al*=mix(vec3(1.),vec3(1.02,.74,.66),(1.-ao)*.7); em+=amb(N)*al*ao*vec3(.16,.015,-.02); }
 else if(k==1){ // Eyes are wet. Whoever takes a picture of somebody sees to it that there is a light in them.
  vec3 R=reflect(-V,G),r=normalize(cross(vec3(0.,1.,0.),V)); vec3 L=normalize(V+vec3(0.,.62,0.)-r*.42); ro=.12; ao*=ao; al*=mix(.25,.72,ao)*vec3(1.,.95,.9); em=vec3(.8,.86,.92)*smoothstep(.978,.992,dot(R,L))*ao*(amb(vec3(0.,1.,0.))*.7+uSunCol*.05); fringe=0.; gSoft=vec3(.2,.1,.08); }
 else { ro=.5; al*=1.6; fringe=0.; gSoft=vec3(.2,.08,.05); }
 float sh=shade1(vP,G,gl_FragCoord.xy,9),nv=1.-max(dot(N,V),0.); em+=uSunCol*sh*fringe*(al*.6+vec3(.02,.02,.014))*pow(nv,2.6)*(.25+pow(max(dot(-V,uSunDir)*.5+.5,0.),2.))*.8+vec3(.3,.75,1.)*uHit.x*(.12+pow(nv,1.6)*2.6);
 vec3 c=lit(vP,N,V,al,ro,0.,tr,ao,sh,gl_FragCoord.xy)+em; if(k==2) c*=ao; // no light finds its way in there but from in front
 o=vec4(clamp(c,0.,90.),1.); }`;
S.ALL.visage = [V, F];

const bytes = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0)), as = (A, s) => new A(bytes(s).buffer);
/** A picture that came with the page, once it can be drawn. It is written into the script: a page opened from a file may not use one that lies beside it. */
const picture = async (s) => { const i = new Image(); i.src = "data:image/webp;base64," + s; await i.decode(); return i; };
const onCard = (E, i, fmt) => { const { gl } = E, t = gl.createTexture(); gl.activeTexture(gl.TEXTURE15); gl.bindTexture(gl.TEXTURE_2D, t); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true); gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE); gl.texImage2D(gl.TEXTURE_2D, 0, fmt, gl.RGBA, gl.UNSIGNED_BYTE, i); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false); gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.BROWSER_DEFAULT_WEBGL);
  gl.generateMipmap(gl.TEXTURE_2D); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); const e = gl.getExtension("EXT_texture_filter_anisotropic"); if (e) gl.texParameterf(gl.TEXTURE_2D, e.TEXTURE_MAX_ANISOTROPY_EXT, 8); gl.bindTexture(gl.TEXTURE_2D, null); return t; };
/** The pictures of a head are the same whoever wears it. */
const skinOf = (E, name) => { if (!ready.has(name)) { const o = { hue: null, lie: null }, H = WL.heads[name]; ready.set(name, o); o.come = Promise.all([picture(H.hue), picture(H.lie)]).then(([a, b]) => { o.hue = onCard(E, a, E.gl.SRGB8_ALPHA8); o.lie = onCard(E, b, E.gl.RGBA8); H.hue = H.lie = null; }).catch((e) => { WL.visage.why = String(e); }); } return ready.get(name); };

/**
 * An ear of an elf's, long and hollow, as more of the same head: the skin of it is his own, from behind his ear. `o` says from where on
 * him it grows, which way, how long it is and how wide, in centimetres; `x` is how much of his own ears is left to be seen.
 */
const long = (o, e) => {
  const NU = 26, NV = 24, dir = unit([e * o.dir[0], o.dir[1], o.dir[2]]), up = unit(minus([0, 1, 0], dir.map((v) => v * dir[1]))), back = cross(dir, up).map((v) => v * e), P = [], U = [], A = [], I = [];
  for (let i = 0; i <= NU; i++) for (let j = 0; j < NV; j++) {
    // Round it once: out along the front from the lower edge to the upper, and home along the back.
    const s = i / NU, a = j / NV * Math.PI * 2, c = -Math.cos(a), front = Math.sin(a), { w, up: bent, back: away, cup } = WL.folk.earAt(o, s), rim = Math.max(0, Math.abs(c) - 0.72) / 0.28;
    const thick = (0.13 + 0.17 * rim * (1 - rim * 0.45)) * (1 - 0.45 * s), b = away - cup(c) - front * thick * Math.sqrt(Math.max(0, 1 - c ** 8)), h = c * w + bent, l = s * o.long;
    P.push([0, 1, 2].map((q) => (q ? 1 : e) * o.root[q] + dir[q] * l + up[q] * h + back[q] * b)); U.push([o.skin[0] + (s - 0.5) * o.skin[2], o.skin[1] + c * o.skin[3]]); A.push(front > 0 ? 0.66 + 0.34 * Math.min(1, c * c * 1.15 + s * 0.35) : 0.95);
  }
  for (let i = 0; i < NU; i++) for (let j = 0; j < NV; j++) { const a = i * NV + j, b = i * NV + (j + 1) % NV, q = [a, a + NV, b, b, a + NV, b + NV]; I.push(...(e < 0 ? q : [q[0], q[2], q[1], q[3], q[5], q[4]])); }
  const N = P.map(() => [0, 0, 0]); for (let t = 0; t < I.length; t += 3) { const [a, b, c] = I.slice(t, t + 3), n = cross(minus(P[b], P[a]), minus(P[c], P[a])); for (const q of [a, b, c]) N[q] = N[q].map((v, k) => v + n[k]); }
  return { P, U, A, I, N: N.map(unit) };
};
const unit = (v) => { const l = Math.hypot(...v) || 1; return v.map((q) => q / l); }, minus = (a, b) => a.map((v, i) => v - b[i]), cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];

/**
 * The head `name`, for a body whose eyes are at `at` and with `k` of its units to the centimetre. `B` is where each joint is in the list of them.
 * With `ears` it has those as well (see long).
 * Nothing comes back where nothing can be drawn.
 */
WL.visage = (E, name, at, k, B, ears) => {
  const H = WL.heads?.[name], { gl } = E; if (!H || !gl?.createVertexArray || typeof Image === "undefined") return null;
  let p = as(Int16Array, H.p), n = as(Int16Array, H.n), u = as(Uint16Array, H.u), w = bytes(H.w), kind = bytes(H.k), a = bytes(H.a), d = as(Int16Array, H.d), i = as(Uint16Array, H.i); const m = H.shapes.length;
  if (ears) {
    // His own are laid back against his head, but for as much as is wanted.
    for (let q = 0; q < p.length; q += 3) { const [x, y, z] = [p[q] / 1000, p[q + 1] / 1000, p[q + 2] / 1000], [x0, y0, y1, z0, z1] = ears.own; if (!kind[q / 3] && y > y0 && y < y1 && z > z0 && z < z1 && Math.abs(x) > x0) p[q] = Math.sign(x) * (x0 + (Math.abs(x) - x0) * ears.left) * 1000; }
    const add = (A, b, k) => { const o = new A.constructor(A.length + b.length); o.set(A); o.set(b.map((v) => Math.round(v * k)), A.length); return o; }; for (const e of [-1, 1]) { const g = long(ears, e), from = p.length / 3, c = g.P.length; p = add(p, g.P.flat(), 1000); n = add(n, g.N.flat(), 32000); u = add(u, g.U.flat(), 65535); a = add(a, g.A, 255); w = add(w, g.P.flatMap(() => [1, 0, 0, 0, 0]), 255); kind = add(kind, g.A, 0); d = add(d, new Array(c * m * 3).fill(0), 1); i = add(i, g.I.map((q) => q + from), 1); }
  }
  const N = p.length / 3, v = new Float32Array(N * 24), to = H.on.map((q) => B[q]), e = new Float32Array(N * 3 * AT.length);
  // How far each point of the lids comes down, and which of them are the edge.
  const sh = H.shapes.indexOf("shut"), down = Array.from({ length: N }, (_, q) => (kind[q] ? 0 : Math.hypot(...[0, 1, 2].map((c) => d[(q * m + sh) * 3 + c] / 4000)))), low = Math.max(...down), edge = (q) => { if (down[q] < 0.2) return 0; let best = 0; for (let j = 0; j < N; j++) if (Math.abs(p[j * 3] - p[q * 3]) < 160) best = Math.max(best, down[j]); return Math.min(1, Math.max(0, (down[q] / best - 0.9) / 0.07)); };
  for (let q = 0; q < N; q++) {
    for (let c = 0; c < 3; c++) { v[q * 24 + c] = at[c] + p[q * 3 + c] / 1000 * k; v[q * 24 + 3 + c] = n[q * 3 + c] / 32000; SAYS.forEach((s, j) => { const h = H.shapes.indexOf(s); if (h >= 0) e[(q * AT.length + j) * 3 + c] = d[(q * m + h) * 3 + c] / 4000 * k; }); }
    // With the eye shut a lid is as round as what is under it.
    const side = p[q * 3] < 0 ? -1 : 1, round = [0, 1, 2].map((c) => p[q * 3 + c] / 1000 + d[(q * m + sh) * 3 + c] / 4000 - (c === 0 ? side * Math.abs(H.eye[0]) : H.eye[c])), r = Math.hypot(...round) || 1;
    v.set([u[q * 2] / 65535, u[q * 2 + 1] / 65535, ...round.map((c) => c / r), kind[q] === 2 ? Math.min(0.75, Math.max(0.04, (0.4 - p[q * 3 + 2] / 1000) / 3)) : a[q] / 255, kind[q], edge(q), down[q] / low, 0], q * 24 + 6); const on = to.map((b, j) => [b, w[q * 5 + j] / 255]).sort((x, y) => y[1] - x[1]).slice(0, 4), all = on.reduce((s, o) => s + o[1], 0); v.set(on.map((o) => o[0]), q * 24 + 16); v.set(on.map((o) => o[1] / all), q * 24 + 20);
  }
  const g = E.uploadSkin({ v, i: Uint32Array.from(i), name: null }); gl.bindVertexArray(g.vao); gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, e, gl.STATIC_DRAW); AT.forEach((l, j) => { gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, 3, gl.FLOAT, false, AT.length * 12, j * 12); }); gl.bindVertexArray(null);
  g.real = skinOf(E, name); return g;
};
/** All of those in the picture. `those` has each of them with whoever it is on. */
WL.visage.draw = (E, those, scene) => {
  const { gl } = E; E.use(E.prog("visage", V, F)); gl.uniform1i(E.cur.u.uHue.at, HUE); gl.uniform1i(E.cur.u.uLie.at, LIE);
  for (const [a, g] of those) { if (!g.real.hue) { WL.missing++; continue; } gl.activeTexture(gl.TEXTURE0 + HUE); gl.bindTexture(gl.TEXTURE_2D, g.real.hue); gl.activeTexture(gl.TEXTURE0 + LIE); gl.bindTexture(gl.TEXTURE_2D, g.real.lie);
    const f = a.face ?? {}, q = SAYS.map((s) => f[s] ?? 0); E.set("uBone", a.bones); E.set("uFaceA", q.slice(0, 4)); E.set("uFaceB", [...q.slice(4), 0]); E.set("uHit", a.hit ?? [0, 0, 1, 0]); E.set("uSkin", a.flesh ?? [1.07, 1, 0.92]); E.set("uSee", scene.see ?? [0, 0, 0, 0]); gl.bindVertexArray(g.vao); gl.drawElements(gl.TRIANGLES, g.n, gl.UNSIGNED_INT, 0); }
};
/** What each letter does to a mouth. One that is not here hardly opens it, and M, B and P shut it. */
const LETTER = { A: { aa: 0.75 }, E: { ee: 0.65, aa: 0.22 }, I: { ee: 0.8, aa: 0.16 }, Y: { ee: 0.6 }, O: { oh: 0.95, aa: 0.12 }, U: { oh: 0.8 }, W: { oh: 0.75 }, R: { oh: 0.3, aa: 0.1 }, H: { aa: 0.3 }, L: { aa: 0.28, ee: 0.15 }, S: { ee: 0.45 }, Z: { ee: 0.45 }, F: { ee: 0.25 }, V: { ee: 0.25 }, M: {}, B: {}, P: {} }, OTHER = { aa: 0.2, ee: 0.2 }, RATE = 14, spoken = new Map();
/** Somebody's face `sec` seconds into saying `text`: a letter at a time, with a rest at every stop, and the brows up as each new thing is begun. */
WL.visage.saying = (text, sec) => {
  if (!spoken.has(text)) { if (spoken.size > 40) spoken.clear(); const o = [], from = [0]; for (const c of text.toUpperCase()) { if (/[.?!]/.test(c)) { o.push(..." ".repeat(6)); from.push(o.length); } else o.push(...(/[,;:]/.test(c) ? "   " : c)); } spoken.set(text, { o, from }); }
  const { o, from } = spoken.get(text), at = sec * RATE, f = { aa: 0, oh: 0, ee: 0, up: 0, over: at > o.length }; if (f.over) return f;
  for (let i = Math.max(0, Math.floor(at) - 2); i < Math.min(o.length, at + 3); i++) { const w = Math.exp(-(((i - at) / 0.95) ** 2)) * 0.62, l = o[i] === " " || o[i] === "'" ? null : LETTER[o[i]] ?? OTHER; for (const k in l) f[k] += l[k] * w * 0.88; }
  for (const b of from) if (b < o.length) f.up = Math.max(f.up, Math.exp(-(((at - b - 5) / 6) ** 2)) * 0.55); return f;
};
/** For a picture taken at once: when all that has been asked for has come. */
WL.visage.all = () => Promise.all([...ready.values()].map((o) => o.come));
})();
