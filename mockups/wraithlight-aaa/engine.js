// The renderer: buffers, passes and the order they go in. scenes.js says what
// is in the picture; this only knows how to draw it.
"use strict";
window.WL = window.WL || {};
(() => {
const G = WL.geo, S = WL.glsl;
const fail = (m) => { window.FAILED = (window.FAILED || "") + "\n" + m; console.log("FAILED", m); };
WL.fail = fail;

// ---- matrices, column by column
const M4 = {
  mul(a, b) { const o = new Float32Array(16); for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) { let s = 0; for (let k = 0; k < 4; k++) s += a[k * 4 + r] * b[c * 4 + k]; o[c * 4 + r] = s; } return o; },
  persp(fy, as, n, f) { const t = 1 / Math.tan(fy / 2); return new Float32Array([t / as, 0, 0, 0, 0, t, 0, 0, 0, 0, (f + n) / (n - f), -1, 0, 0, 2 * f * n / (n - f), 0]); },
  ortho(r, n, f) { return new Float32Array([1 / r, 0, 0, 0, 0, 1 / r, 0, 0, 0, 0, 2 / (n - f), 0, 0, 0, (f + n) / (n - f), 1]); },
  look(e, c, up = [0, 1, 0]) { const z = G.norm(G.sub(e, c)), x = G.norm(G.cross(up, z)), y = G.cross(z, x); return new Float32Array([x[0], y[0], z[0], 0, x[1], y[1], z[1], 0, x[2], y[2], z[2], 0, -G.dot(x, e), -G.dot(y, e), -G.dot(z, e), 1]); },
  trs(p, yaw, k) { const c = Math.cos(yaw) * k, s = Math.sin(yaw) * k; return new Float32Array([c, 0, -s, 0, 0, k, 0, 0, s, 0, c, 0, p[0], p[1], p[2], 1]); },
  inv(m) { const a = Array.from(m), o = Array.from({ length: 16 }, (_, i) => (i % 5 ? 0 : 1)); const g = (r, c) => c * 4 + r; for (let i = 0; i < 4; i++) { let p = i; for (let r = i; r < 4; r++) if (Math.abs(a[g(r, i)]) > Math.abs(a[g(p, i)])) p = r; for (let c = 0; c < 4; c++) { [a[g(i, c)], a[g(p, c)]] = [a[g(p, c)], a[g(i, c)]]; [o[g(i, c)], o[g(p, c)]] = [o[g(p, c)], o[g(i, c)]]; } const d = a[g(i, i)]; for (let c = 0; c < 4; c++) { a[g(i, c)] /= d; o[g(i, c)] /= d; } for (let r = 0; r < 4; r++) if (r !== i) { const f = a[g(r, i)]; for (let c = 0; c < 4; c++) { a[g(r, c)] -= f * a[g(i, c)]; o[g(r, c)] -= f * o[g(i, c)]; } } } return new Float32Array(o); },
};
WL.M4 = M4;
const lin = (h) => [1, 3, 5].map((i) => Math.pow(parseInt(h.slice(i, i + 2), 16) / 255, 2.2));
WL.lin = lin;
const bytes = (s) => { const b = atob(s), a = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) a[i] = b.charCodeAt(i); return a; };

const UNIT = { uShadow: 0, uSpotMap: 1, uFineH: 2, uFarH: 3, uFineS: 4, uFarS: 5, uCliffH: 6, uDet: 7, uDepth: 8, uK0: 12, uK1: 13, uK2: 14, uA: 9, uB: 10, uCol: 9, uAO: 10, uVol: 11, uPano: 9 };

class Engine {
  constructor(canvas) {
    const gl = canvas.getContext("webgl2", { antialias: false, alpha: false, powerPreference: "high-performance", preserveDrawingBuffer: true });
    if (!gl) { fail("This needs WebGL 2."); return; }
    this.gl = gl; this.canvas = canvas; this.progs = {}; this.scale = 1;
    if (!gl.getExtension("EXT_color_buffer_float")) fail("No float render targets.");
    gl.getExtension("OES_texture_float_linear"); this.aniso = gl.getExtension("EXT_texture_filter_anisotropic");
    this.timer = gl.getExtension("EXT_disjoint_timer_query_webgl2"); this.gpuMs = 0;
    this.empty = gl.createVertexArray();
    canvas.addEventListener("webglcontextlost", () => fail("The graphics card gave up on the page."));
    // Nothing is drawn until every shader is known to be good: a bad one can hang the whole screen.
    for (const k in S.ALL) this.prog(k, ...S.ALL[k]);
    if (window.FAILED) throw new Error("Nothing drawn: " + window.FAILED.trim().split("\n")[0]);
    this.shadowSize = 2048; this.makeShadows(); this.bake();
    this.dummy = this.tex2d(gl.R32F, 1, 1, gl.RED, gl.FLOAT, new Float32Array([0]), gl.NEAREST);
  }
  prog(name, vs, fs) {
    if (this.progs[name]) return this.progs[name];
    if (this.det) throw new Error(name + " is not in the list of shaders checked at the start.");
    const gl = this.gl, p = gl.createProgram();
    for (const [t, src] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) { const s = gl.createShader(t); gl.shaderSource(s, src); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) { const log = gl.getShaderInfoLog(s) || ""; const n = Number((log.match(/0:(\d+)/) || [])[1]); fail(name + (t === gl.VERTEX_SHADER ? " vs " : " fs ") + log.slice(0, 600) + "\n>> " + (src.split("\n")[n - 1] || "").slice(0, 300)); } gl.attachShader(p, s); }
    gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS)) fail(name + " link " + gl.getProgramInfoLog(p));
    const u = {}, n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); gl.useProgram(p);
    for (let i = 0; i < n; i++) { const a = gl.getActiveUniform(p, i), k = a.name.replace("[0]", ""); u[k] = { at: gl.getUniformLocation(p, a.name), type: a.type, size: a.size }; if (k in UNIT) gl.uniform1i(u[k].at, UNIT[k]); }
    return (this.progs[name] = { p, u, name });
  }
  use(P, extra) {
    const gl = this.gl; gl.useProgram(P.p); this.cur = P;
    for (const src of [this.common, extra]) if (src) for (const k in src) this.set(k, src[k]);
  }
  set(k, v) {
    const gl = this.gl, u = this.cur.u[k]; if (!u || k in UNIT) return;
    switch (u.type) {
      case gl.FLOAT: gl.uniform1f(u.at, v); break; case gl.INT: gl.uniform1i(u.at, v); break;
      case gl.FLOAT_VEC2: gl.uniform2fv(u.at, v); break; case gl.FLOAT_VEC3: gl.uniform3fv(u.at, v); break; case gl.FLOAT_VEC4: gl.uniform4fv(u.at, v); break; case gl.FLOAT_MAT4: gl.uniformMatrix4fv(u.at, false, v); break;
    }
  }
  bind(k, t, target) { const gl = this.gl; gl.activeTexture(gl.TEXTURE0 + UNIT[k]); gl.bindTexture(target ?? gl.TEXTURE_2D, t); }
  tex2d(fmt, w, h, f, t, data = null, filter) { const gl = this.gl, x = gl.createTexture(); gl.activeTexture(gl.TEXTURE15); gl.bindTexture(gl.TEXTURE_2D, x); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1); gl.texImage2D(gl.TEXTURE_2D, 0, fmt, w, h, 0, f, t, data); const q = filter ?? gl.LINEAR; gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, q); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, q); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE); return x; }
  target(w, h, fmt) { const gl = this.gl, half = [gl.RGBA16F, gl.RGBA, gl.HALF_FLOAT]; const [i, f, t] = fmt ?? half; const tex = this.tex2d(i, w, h, f, t); const fbo = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, fbo); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0); return { tex, fbo, w, h }; }
  makeShadows() {
    const gl = this.gl, n = this.shadowSize; const cmp = (t) => { gl.texParameteri(t, gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE); gl.texParameteri(t, gl.TEXTURE_COMPARE_FUNC, gl.LEQUAL); for (const f of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(t, f, gl.LINEAR); for (const w of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(t, w, gl.CLAMP_TO_EDGE); };
    this.shTex = gl.createTexture(); gl.activeTexture(gl.TEXTURE15); gl.bindTexture(gl.TEXTURE_2D_ARRAY, this.shTex); gl.texStorage3D(gl.TEXTURE_2D_ARRAY, 1, gl.DEPTH_COMPONENT32F, n, n, 3); cmp(gl.TEXTURE_2D_ARRAY); gl.bindTexture(gl.TEXTURE_2D_ARRAY, null);
    this.shFbo = [0, 1, 2].map((i) => { const f = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.framebufferTextureLayer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, this.shTex, 0, i); return f; });
    this.spTex = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, this.spTex); gl.texStorage2D(gl.TEXTURE_2D, 1, gl.DEPTH_COMPONENT32F, 1024, 1024); cmp(gl.TEXTURE_2D); this.spFbo = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, this.spFbo); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, this.spTex, 0);
  }
  bake() {
    const gl = this.gl, n = 1024, t = (this.det = gl.createTexture()); gl.activeTexture(gl.TEXTURE15); gl.bindTexture(gl.TEXTURE_2D_ARRAY, t); gl.texStorage3D(gl.TEXTURE_2D_ARRAY, 11, gl.RGBA8, n, n, WL.layers ?? 4);
    const f = gl.createFramebuffer(), P = this.prog("bake", S.QUAD, S.BAKE); gl.useProgram(P.p); gl.bindVertexArray(this.empty); gl.viewport(0, 0, n, n); gl.disable(gl.DEPTH_TEST);
    gl.bindFramebuffer(gl.FRAMEBUFFER, f); for (let i = 0; i < 4; i++) { gl.framebufferTextureLayer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, t, 0, i); gl.uniform1f(P.u.uL.at, i); gl.drawArrays(gl.TRIANGLES, 0, 3); }
    gl.bindTexture(gl.TEXTURE_2D_ARRAY, t); gl.generateMipmap(gl.TEXTURE_2D_ARRAY); gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MAG_FILTER, gl.LINEAR); if (this.aniso) gl.texParameterf(gl.TEXTURE_2D_ARRAY, this.aniso.TEXTURE_MAX_ANISOTROPY_EXT, 8); gl.bindTexture(gl.TEXTURE_2D_ARRAY, null);
  }
  resize(w, h) {
    const gl = this.gl; if (this.w === w && this.h === h) return; this.w = w; this.h = h; this.canvas.width = w; this.canvas.height = h;
    for (const t of this.targets ?? []) { gl.deleteTexture(t.tex); gl.deleteFramebuffer(t.fbo); } if (this.ms) { gl.deleteRenderbuffer(this.msC); gl.deleteRenderbuffer(this.msD); gl.deleteFramebuffer(this.ms); }
    const n = Math.min(4, gl.getParameter(gl.MAX_SAMPLES)); this.ms = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, this.ms);
    this.msC = gl.createRenderbuffer(); gl.bindRenderbuffer(gl.RENDERBUFFER, this.msC); gl.renderbufferStorageMultisample(gl.RENDERBUFFER, n, gl.RGBA16F, w, h); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.RENDERBUFFER, this.msC);
    this.msD = gl.createRenderbuffer(); gl.bindRenderbuffer(gl.RENDERBUFFER, this.msD); gl.renderbufferStorageMultisample(gl.RENDERBUFFER, n, gl.DEPTH_COMPONENT24, w, h); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, this.msD);
    if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) fail("The main target is not complete.");
    const hw = w >> 1, hh = h >> 1; this.col = this.target(w, h); this.dep = this.tex2d(gl.DEPTH_COMPONENT24, w, h, gl.DEPTH_COMPONENT, gl.UNSIGNED_INT, null, gl.NEAREST); this.depFbo = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, this.depFbo); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, this.dep, 0);
    this.hdr = this.target(w, h); this.ao = this.target(hw, hh); this.ao2 = this.target(hw, hh); this.vol = this.target(hw, hh); this.vol2 = this.target(hw, hh);
    this.bl = []; let [a, b] = [w, h]; for (let i = 0; i < 7; i++) { a = Math.max(2, a >> 1); b = Math.max(2, b >> 1); this.bl.push([this.target(a, b), this.target(a, b)]); }
    this.targets = [this.col, { tex: this.dep, fbo: this.depFbo }, this.hdr, this.ao, this.ao2, this.vol, this.vol2, ...this.bl.flat()];
  }
  /** Two maps of the ground about the eye, done again only when he has gone some way. */
  survey(scene, eye) {
    if (scene.roams) return this.roam(scene, eye);
    const gl = this.gl; if (!this.ks) { const f = gl.getExtension("OES_texture_float_linear") ? [gl.RGBA32F, gl.RGBA, gl.FLOAT] : undefined; this.ks = [this.target(1536, 1536, f), this.target(1536, 1536, f)]; }
    this.bind("uK0", this.ks[0].tex); this.bind("uK1", this.ks[1].tex); if (this.kScene === scene && Math.hypot(this.kAt[0] - eye[0], this.kAt[1] - eye[2]) < 12) { Object.assign(this.common, { uKR: [...this.kAt, 210, 1500], uKF: this.kAt, uKOn: 1 }); return; }
    this.kScene = scene; this.kAt = [eye[0], eye[2]]; Object.assign(this.common, { uKR: [...this.kAt, 210, 1500], uKF: this.kAt, uKOn: 0 }); this.bind("uK0", this.dummy); this.bind("uK1", this.dummy); const P = this.prog("cache", S.QUAD, S.CACHE_F); this.ks.forEach((k, i) => this.quad(P, k, { uKC: [...this.kAt, i ? 1500 : 210] })); this.bind("uK0", this.ks[0].tex); this.bind("uK1", this.ks[1].tex); this.common.uKOn = 1;
  }
  /**
   * The same two maps for somebody on the move. Each has a spare, which is drawn
   * a strip to a frame about where he is going to be, and then takes its place.
   */
  roam(scene, eye) {
    if (this.wide?.of !== scene) { const g = this.gl, r = scene.far.r, R = r[2] * r[3] * 0.56, at = [r[0] + r[2] * r[3] / 2, -(r[1] + r[2] * r[3] / 2)], m = this.wide?.map ?? this.target(1536, 1536, g.getExtension("OES_texture_float_linear") ? [g.RGBA32F, g.RGBA, g.FLOAT] : undefined); this.wide = { of: scene, map: m, at: [...at, R, 1] };
      for (const k of ["uK0", "uK1", "uK2"]) this.bind(k, this.dummy); Object.assign(this.common, { uKOn: 0, uKW: [0, 0, 1, 0] }); this.quad(this.prog("cache", S.QUAD, S.CACHE_F), m, { uKC: [...at, R] }); }
    this.common.uKW = [0, 0, 1, 0]; this.bind("uK2", this.dummy);
    const gl = this.gl, N = 1536, f = this.common.uFwd, l = Math.hypot(f[0], f[2]) || 1, P = this.prog("cache", S.QUAD, S.CACHE_F);
    if (!this.maps) { const fm = gl.getExtension("OES_texture_float_linear") ? [gl.RGBA32F, gl.RGBA, gl.FLOAT] : undefined; this.maps = [210, 1500].map((r, i) => ({ r, on: 60 * (1 - i), far: i ? 260 : 26, strips: i ? 48 : 12, now: this.target(N, N, fm), next: this.target(N, N, fm), at: null, job: null })); }
    this.bind("uK0", this.dummy); this.bind("uK1", this.dummy); this.common.uKOn = 0; gl.enable(gl.SCISSOR_TEST); let done = 0;
    for (const m of this.maps) {
      const want = [eye[0] + f[0] / l * m.on, eye[2] + f[2] / l * m.on], draw = (to, at, a, b) => { gl.scissor(0, a, N, b - a); this.quad(P, to, { uKC: [...at, m.r] }); };
      if (!m.at || Math.hypot(m.at[0] - want[0], m.at[1] - want[1]) > m.r * 0.6) { draw(m.now, want, 0, N); m.at = want; m.job = null; continue; }
      if (!m.job && Math.hypot(m.at[0] - want[0], m.at[1] - want[1]) > m.far) m.job = { at: want, y: 0 };
      if (m.job && !done) { done = 1; const h = N / m.strips; draw(m.next, m.job.at, m.job.y, m.job.y + h); m.job.y += h; if (m.job.y >= N) { [m.now, m.next] = [m.next, m.now]; m.at = m.job.at; m.job = null; } }
    }
    gl.disable(gl.SCISSOR_TEST); const [a, b] = this.maps; this.bind("uK0", a.now.tex); this.bind("uK1", b.now.tex); Object.assign(this.common, { uKR: [...a.at, a.r, b.r], uKF: b.at, uKOn: 1, uKW: this.wide.at }); this.bind("uK2", this.wide.map.tex);
  }
  /** A mesh on the card, with room for as many copies as are asked for. */
  upload(m, many = false) {
    const gl = this.gl, n = m.count, f = new Float32Array(n * 16); const { p: P, n: N, u: U, c: C, m: M } = m; for (let i = 0, o = 0; i < n; i++, o += 16) { for (let q = 0; q < 3; q++) { f[o + q] = P[i * 3 + q]; f[o + 3 + q] = N[i * 3 + q]; } f[o + 6] = U[i * 2]; f[o + 7] = U[i * 2 + 1]; for (let q = 0; q < 4; q++) { f[o + 8 + q] = C[i * 4 + q]; f[o + 12 + q] = M[i * 4 + q]; } }
    const vao = gl.createVertexArray(); gl.bindVertexArray(vao); const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, f, gl.STATIC_DRAW);
    [3, 3, 2, 4, 4].reduce((o, s, i) => { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, s, gl.FLOAT, false, 64, o); return o + s * 4; }, 0);
    const e = gl.createBuffer(); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, e); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint32Array(m.i), gl.STATIC_DRAW); const inst = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, inst);
    for (const [i, o] of [[5, 0], [6, 16]]) { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, 4, gl.FLOAT, false, 32, o); gl.vertexAttribDivisor(i, 1); } gl.bindVertexArray(null);
    const u = { vao, n: m.i.length, inst, count: 0, tris: m.i.length / 3, b, e }; if (S.ALL.dune) for (let i = 0; i < n && !u.dune; i++) u.dune = m.m[i * 4] > 20.5; if (!many) this.place(u, [[0, 0, 0, 1, 0, 1, 0, 1]]); return u;
  }
  /** Something with joints: each point says which it hangs on, and how much on each. */
  uploadSkin(m) {
    // One that has not come yet (forge.js) is put on the card when it does.
    if (m.late) { const u = { n: 0, tris: 0, name: m.name, fine: m.fine, late: true }; m.then.push((q) => Object.assign(u, this.uploadSkin(q), { late: false })); return u; }
    const gl = this.gl, vao = gl.createVertexArray(); gl.bindVertexArray(vao); gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, m.v instanceof Float32Array ? m.v : new Float32Array(m.v), gl.STATIC_DRAW);
    [[0, 3], [1, 3], [2, 2], [3, 4], [4, 4], [7, 4], [8, 4]].reduce((o, [i, s]) => { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, s, gl.FLOAT, false, 96, o); return o + s * 4; }, 0);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, m.i instanceof Uint32Array ? m.i : new Uint32Array(m.i), gl.STATIC_DRAW); gl.bindVertexArray(null); return { vao, n: m.i.length, tris: m.i.length / 3, name: m.name, fine: m.fine };
  }
  /** The whole of one of those: himself, what he wears and carries by name, and where his blade ends. */
  body(m) {
    const o = { skin: this.uploadSkin(m), kit: {}, edge: m.edge }, dress = (q) => { for (const n in q.kit) o.kit[n] = this.uploadSkin(q.kit[n]); }; if (m.late) m.then.push(dress); else dress(m); return o;
  }
  /** `scene.skins`: who is about, the joints of each, and the parts he is made of. */
  drawSkins(scene, vp, casc) {
    const gl = this.gl, shadow = casc !== undefined; if (!scene.skins?.length || casc > 1) return; this.use(this.prog(shadow ? "skinDepth" : "skin", S.SKIN_V, shadow ? S.DEPTH_F : S.SKIN_F), vp && { uVP: vp });
    if (!shadow) WL.missing = 0; let faces = null;   // those with a real one (visage.js) are drawn after the rest
    for (const a of scene.skins) {
      // Whoever is about is asked for: roughly if there is nothing of him yet, and finely once there is.
      const rough = a.cast ?? a.parts, late = (l) => !!l[0]?.late, some = late(rough), parts = shadow || (a.cast && late(a.parts)) ? rough : a.parts;
      if (!shadow && WL.ask) { const eye = this.common.uEye, far = Math.hypot(a.bones[12] - eye[0], a.bones[14] - eye[2]), g = rough[0]; if (g?.name && (some || far < 700)) WL.ask(g.name, some ? g.fine : 1, far); if (!a.hidden && parts !== a.parts) WL.missing++; }
      if (some || (shadow ? a.noShadow : a.hidden)) continue; this.set("uBone", a.bones); this.set("uTrail", a.trail ?? [0, 0, 0]); if (!shadow) { this.set("uHit", a.hit ?? [0, 0, 1, 0]); this.set("uSkin", a.skin ?? [1, 1, 1]); this.set("uCloth", a.cloth ?? [1, 1, 1]); this.set("uSee", scene.see ?? [0, 0, 0, 0]); }
      for (const g of parts) { if (g.real && !shadow) { (faces ??= []).push([a, g]); continue; } gl.bindVertexArray(g.vao); gl.drawElements(gl.TRIANGLES, g.n, gl.UNSIGNED_INT, 0); } }
    if (faces) WL.visage.draw(this, faces, scene);
  }
  /** Sparks, smoke and rings: twelve numbers to each, filled in again every frame. Where and how big; colour; what kind, which way up, and one more. */
  drawPuffs(f, n) {
    const gl = this.gl; if (!n) return; const q = (this.puffs ??= (() => { const vao = gl.createVertexArray(), b = gl.createBuffer(); gl.bindVertexArray(vao); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, 48 * 1500, gl.DYNAMIC_DRAW); for (let i = 0; i < 3; i++) { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, 4, gl.FLOAT, false, 48, i * 16); gl.vertexAttribDivisor(i, 1); } gl.bindVertexArray(null); return { vao, b }; })());
    gl.bindBuffer(gl.ARRAY_BUFFER, q.b); gl.bufferSubData(gl.ARRAY_BUFFER, 0, f, 0, n * 12); this.use(this.prog("puff", S.PUFF_V, S.PUFF_F)); gl.blendFuncSeparate(gl.ONE, gl.ONE_MINUS_SRC_ALPHA, gl.ZERO, gl.ONE); gl.bindVertexArray(q.vao); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, n); gl.blendFunc(gl.ONE, gl.ONE);
  }
  /** Ribbons that face the eye: eight numbers to a point (where, half its width, which way it runs, how bright), two points to a step. */
  drawArcs(f, runs, tint) {
    const gl = this.gl; if (!runs.length) return; const q = (this.arcs ??= (() => { const vao = gl.createVertexArray(), b = gl.createBuffer(); gl.bindVertexArray(vao); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, 32 * 4000, gl.DYNAMIC_DRAW); for (let i = 0; i < 2; i++) { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, 4, gl.FLOAT, false, 32, i * 16); } gl.bindVertexArray(null); return { vao, b }; })());
    const e = runs[runs.length - 1]; gl.bindBuffer(gl.ARRAY_BUFFER, q.b); gl.bufferSubData(gl.ARRAY_BUFFER, 0, f, 0, (e[0] + e[1]) * 8); this.use(this.prog("arc", S.ARC_V, S.ARC_F), { uTint: tint }); gl.bindVertexArray(q.vao); for (const [a, n, c] of runs) { if (c) this.set("uTint", c); gl.drawArrays(gl.TRIANGLE_STRIP, a, n); }
  }
  /** The same mesh again with copies of its own, for what is out of the picture but has a shadow in it. */
  twin(u) {
    const gl = this.gl, vao = gl.createVertexArray(), inst = gl.createBuffer(); gl.bindVertexArray(vao); gl.bindBuffer(gl.ARRAY_BUFFER, u.b);
    [3, 3, 2, 4, 4].reduce((o, s, i) => { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, s, gl.FLOAT, false, 64, o); return o + s * 4; }, 0); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, u.e); gl.bindBuffer(gl.ARRAY_BUFFER, inst);
    for (const [i, o] of [[5, 0], [6, 16]]) { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, 4, gl.FLOAT, false, 32, o); gl.vertexAttribDivisor(i, 1); } gl.bindVertexArray(null); return { ...u, vao, inst, count: 0, room: 0 };
  }
  /** Copies straight out of an array that is filled again every frame. */
  pour(u, f, n) { const gl = this.gl; u.count = n; if (!n) return; gl.bindBuffer(gl.ARRAY_BUFFER, u.inst); if (!(u.room >= f.length)) { gl.bufferData(gl.ARRAY_BUFFER, f.byteLength, gl.DYNAMIC_DRAW); u.room = f.length; } gl.bufferSubData(gl.ARRAY_BUFFER, 0, f, 0, n * 8); }
  /** Where the copies stand: x, y, z, size, turn, tint, seed, width. */
  place(u, list) { const gl = this.gl; const f = new Float32Array(list.length * 8); list.forEach((q, i) => f.set(q, i * 8)); gl.bindBuffer(gl.ARRAY_BUFFER, u.inst); gl.bufferData(gl.ARRAY_BUFFER, f, gl.DYNAMIC_DRAW); u.count = list.length; }
  field(d) {
    const gl = this.gl, raw = new Int16Array(bytes(d.h).buffer), h = new Float32Array(raw.length); for (let i = 0; i < h.length; i++) h[i] = raw[i] / 64;
    const sod = bytes(d.s); return { h, sod, r: [d.x0, d.y0, d.step, d.n], hTex: this.tex2d(gl.R32F, d.n, d.n, gl.RED, gl.FLOAT, h, gl.NEAREST), sTex: this.tex2d(gl.RGBA8, d.n, d.n, gl.RGBA, gl.UNSIGNED_BYTE, sod) };
  }
  /** One square of net, whole, and with the middle out of it for the four ways the next one in can lie. */
  net() {
    const gl = this.gl, M = 256, n = M + 1, q = new Float32Array(n * n * 2), buf = gl.createBuffer(); for (let j = 0, k = 0; j < n; j++) for (let i = 0; i < n; i++) { q[k++] = i - M / 2; q[k++] = j - M / 2; } gl.bindVertexArray(null); gl.bindBuffer(gl.ARRAY_BUFFER, buf); gl.bufferData(gl.ARRAY_BUFFER, q, gl.STATIC_DRAW);
    const make = (out) => { const ix = []; for (let j = 0; j < M; j++) for (let i = 0; i < M; i++) { if (out(i - M / 2, j - M / 2)) continue; const a = j * n + i; ix.push(a, a + n, a + 1, a + 1, a + n, a + n + 1); } const vao = gl.createVertexArray(); gl.bindVertexArray(vao); gl.bindBuffer(gl.ARRAY_BUFFER, buf); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint32Array(ix), gl.STATIC_DRAW); gl.bindVertexArray(null); return { vao, n: ix.length }; };
    // The hole is a step short all round, so that no light comes through the join.
    const h = M / 4 - 1, hole = (ox, oz) => make((i, j) => i >= ox - h && i < ox + h && j >= oz - h && j < oz + h); return { M, whole: make(() => false), holes: [hole(0, 0), hole(1, 0), hole(0, 1), hole(1, 1)] };
  }
  drawNet(eye, first = 0) {
    const gl = this.gl, N = (this.nets ??= this.net());
    for (let l = first; l < 7; l++) { const s = 2 ** l, c = [eye[0], eye[2]].map((v) => Math.floor(v / (2 * s)) * 2 * s), o = [eye[0], eye[2]].map((v, i) => Math.round((Math.floor(v / s) * s - c[i]) / s)), g = l === first ? N.whole : N.holes[o[0] + o[1] * 2]; this.set("uNet", [...c, s, N.M / 2]); gl.bindVertexArray(g.vao); gl.drawElements(gl.TRIANGLES, g.n, gl.UNSIGNED_INT, 0); }
  }
  land(rings = 240, turns = 720) {
    const gl = this.gl, q = new Float32Array((rings + 1) * (turns + 1) * 2), ix = new Uint32Array(rings * turns * 6); let k = 0;
    for (let i = 0; i <= rings; i++) for (let j = 0; j <= turns; j++) { q[k++] = i ? 1.2 * Math.pow(9000 / 1.2, i / rings) : 0; q[k++] = (j / turns) * Math.PI * 2; } k = 0;
    for (let i = 0; i < rings; i++) for (let j = 0; j < turns; j++) { const a = i * (turns + 1) + j; ix.set([a, a + turns + 1, a + 1, a + 1, a + turns + 1, a + turns + 2], k); k += 6; }
    if (rings > 100) this.lowLand = this.land(90, 240);
    const vao = gl.createVertexArray(); gl.bindVertexArray(vao); gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, q, gl.STATIC_DRAW); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, ix, gl.STATIC_DRAW); gl.bindVertexArray(null); return { vao, n: ix.length };
  }
  setCommon(scene, cam, t, w, h) {
    const as = w / h, fy = cam.fov * Math.PI / 180, near = 1.5, farZ = 9000; const P = M4.persp(fy, as, near, farZ), V = M4.look(cam.eye, cam.at), VP = M4.mul(P, V); this.nf = [near, farZ];
    const f = G.norm(G.sub(cam.at, cam.eye)), flat = G.norm([f[0], 0, f[2]]), sun = scene.sunDir, R = scene.shadowR ?? [85, 330, 1500], mats = scene.roams ? (this.mats ??= new Float32Array(48)) : new Float32Array(48);
    // The far shadows hardly change from one frame to the next, so on the move they take turns.
    const n = this.turn = (this.turn ?? -1) + 1; this.due = R.map((_, i) => !scene.roams || n < 2 || i === 0 || (i === 1 ? n % 2 === 0 : n % 6 === 1));
    this.casc = R.map((r, i) => { if (!this.due[i]) return this.casc[i]; const c = G.add(cam.eye, G.mul(flat, r * 0.78)); c[1] = cam.eye[1] - 10; const up = Math.abs(sun[1]) > 0.95 ? [1, 0, 0] : [0, 1, 0], z = sun, x = G.norm(G.cross(up, z)), y = G.cross(z, x), px = 2 * r / this.shadowSize; const a = Math.round(G.dot(c, x) / px) * px, b = Math.round(G.dot(c, y) / px) * px, d = G.dot(c, z); const q = G.add(G.add(G.mul(x, a), G.mul(y, b)), G.mul(z, d)); const D = r * 3 + 900, m = M4.mul(M4.ortho(r, 0, 2 * D), M4.look(G.add(q, G.mul(z, D)), q, up)); mats.set(m, i * 16); return m; });
    const all = scene.lights ?? [], from = (l) => Math.hypot(l.at[0] - cam.eye[0], l.at[1] - cam.eye[1], l.at[2] - cam.eye[2]) - l.r, L = all.length > 6 ? [...all.slice(0, 2), ...all.slice(2).sort((a, b) => from(a) - from(b))] : all, lp = new Float32Array(24), lc = new Float32Array(24); L.slice(0, 6).forEach((l, i) => { lp.set([...l.at, l.r], i * 4); lc.set([...l.col.map((c) => c * (l.k ?? 1)), l.fog ?? 1], i * 4); });
    let sp = new Float32Array(16); if (scene.spot) sp = M4.mul(M4.persp(scene.spot.fov * Math.PI / 180, 1, 2, 400), M4.look(scene.spot.at, scene.spot.to)); this.spMat = sp;
    const F = scene.fine, B = scene.far, C = scene.cliff;
    this.common = { uVP: VP, uIVP: M4.inv(VP), uEye: cam.eye, uFwd: f, uT: t, uNight: scene.night ? 1 : 0, uRes: [w, h], uSunDir: sun, uSunCol: scene.sunCol, uZen: scene.zen, uMid: scene.mid, uHor: scene.hor, uGold: scene.gold, uBounce: scene.bounce, uFogD: scene.fogD, uFogH: scene.fogH, uFogB: scene.fogB ?? 0, uDisc: scene.disc, uSh: mats, uShR: R, uLP: lp, uLC: lc, uLN: Math.min(6, L.length), uSpot: sp, uSpotOn: scene.spot ? 1 : 0, uFineR: F.r, uFarR: B.r, uCliffR: C ? [C.x0, C.y0, C.step, 0] : [0, 0, 1, 0], uCliffN: C ? [C.nx, C.ny] : [1, 1], uCliffTop: C ? C.top : 0, uLey: scene.ley ?? 0, uWind: scene.wind ?? [0.5, -0.2], uExp: scene.exposure ?? 1, uNF: this.nf, uGlow: 1, uModel: M4.trs([0, 0, 0], 0, 1), uSway: 1, uBloom: scene.bloom ?? 0.9, uFocus: cam.focus ?? 40 };
    const gl = this.gl; this.bind("uFineH", F.hTex); this.bind("uFarH", B.hTex); this.bind("uFineS", F.sTex); this.bind("uFarS", B.sTex); this.bind("uCliffH", C ? C.tex : this.dummy); this.bind("uDet", this.det, gl.TEXTURE_2D_ARRAY);
  }
  drawThings(scene, P, shadow, casc = 0, solid = false, dune = false) {
    const gl = this.gl; for (const t of scene.things) { if (!t.gpu.count || (!shadow && (!!t.solid !== solid || !!t.gpu.dune !== dune)) || (shadow && t.noShadow) || (!shadow && t.castOnly) || (shadow && (casc > (t.maxCascade ?? 9) || (casc >= 0 && casc < (t.minCascade ?? 0)))) || t.hidden) continue; this.set("uModel", t.model ?? this.common.uModel); this.set("uSway", t.sway ?? 1); this.set("uFade", t.fade ?? [0, 0]); this.set("uTrail", t.trail ?? [0, 0, 0]); if (!shadow) { this.set("uGlow", t.glow ?? 1); this.set("uSee", t.his || !scene.see ? [0, 0, 0, 0] : scene.see); } gl.bindVertexArray(t.gpu.vao); gl.drawElementsInstanced(gl.TRIANGLES, t.gpu.n, gl.UNSIGNED_INT, 0, t.gpu.count); }
  }
  quad(P, to, extra) { const gl = this.gl; gl.bindFramebuffer(gl.FRAMEBUFFER, to ? to.fbo : null); gl.viewport(0, 0, to ? to.w : this.w, to ? to.h : this.h); this.use(P, extra); gl.bindVertexArray(this.empty); gl.drawArrays(gl.TRIANGLES, 0, 3); }
  render(scene, cam, t, w, h) {
    const gl = this.gl; this.resize(w, h); this.setCommon(scene, cam, t, w, h); let q = null; if (this.timer && !this.pend) { q = gl.createQuery(); gl.beginQuery(this.timer.TIME_ELAPSED_EXT, q); }
    gl.disable(gl.BLEND); gl.disable(gl.DEPTH_TEST); if (!scene.within) this.survey(scene, cam.eye); gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL); gl.disable(gl.CULL_FACE); gl.depthMask(true);
    // Shadows: the sun's three, then the lamp's.
    this.bind("uShadow", null, gl.TEXTURE_2D_ARRAY); this.bind("uSpotMap", null);
    const D = this.prog("depth", S.MESH_V, S.DEPTH_F), LD = this.prog("landDepth", S.LAND_V, S.DEPTH_F), n = this.shadowSize; gl.enable(gl.POLYGON_OFFSET_FILL); gl.polygonOffset(1.5, 2);
    const cast = (fbo, m, size, c) => { gl.bindFramebuffer(gl.FRAMEBUFFER, fbo); gl.viewport(0, 0, size, size); gl.clear(gl.DEPTH_BUFFER_BIT); if (scene.within) {} else if (c >= 0 && scene.roams) { this.use(this.prog("netDepth", S.NET_V, S.DEPTH_F), { uVP: m }); this.drawNet(cam.eye, c + 1); } else if (c >= 0) { this.use(LD, { uVP: m, uC: [cam.eye[0], cam.eye[2]] }); gl.bindVertexArray(this.lowLand.vao); gl.drawElements(gl.TRIANGLES, this.lowLand.n, gl.UNSIGNED_INT, 0); } this.use(D, { uVP: m }); this.drawThings(scene, D, true, c); this.drawSkins(scene, m, c < 0 ? 0 : c); };
    if (WL.off !== "shadow") this.casc.forEach((m, i) => this.due[i] && cast(this.shFbo[i], m, n, i)); if (scene.spot) cast(this.spFbo, this.spMat, 1024, -1); gl.disable(gl.POLYGON_OFFSET_FILL);
    this.bind("uShadow", this.shTex, gl.TEXTURE_2D_ARRAY); this.bind("uSpotMap", this.spTex);
    // The world.
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.ms); gl.viewport(0, 0, w, h); gl.clearColor(0, 0, 0, 1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    this.use(this.prog("mesh", S.MESH_V, S.MESH_F)); if (WL.off !== "things") { this.drawThings(scene, this.cur, false); this.drawSkins(scene); } if (S.ALL.dune && WL.off !== "things" && scene.things.some((t) => t.gpu.dune && t.gpu.count && !t.hidden)) { this.use(this.prog("dune", S.MESH_V, S.DUNE_F)); this.drawThings(scene, this.cur, false, 0, false, true); } if (scene.solid && WL.off !== "things") { this.use(this.prog("solid", S.SOLID_V, S.SOLID_F)); this.drawThings(scene, this.cur, false, 0, true); }
    if (scene.within) {} else if (scene.roams) { this.use(this.prog("net", S.NET_V, S.NET_F)); if (WL.off !== "land") this.drawNet(cam.eye); }
    else { this.use(this.prog("land", S.LAND_V, S.LAND_F), { uC: [cam.eye[0], cam.eye[2]] }); gl.bindVertexArray(scene.land.vao); if (WL.off !== "land") gl.drawElements(gl.TRIANGLES, scene.land.n, gl.UNSIGNED_INT, 0); }
    gl.bindVertexArray(this.empty); this.use(this.prog("grass", S.GRASS_V, S.GRASS_F)); const f = this.common.uFwd, fl = G.norm([f[0], 0, f[2]]);
    for (const g of WL.off === "grass" || scene.within ? [] : scene.grass ?? []) { const half = g.n * g.gap / 2, off = Math.min(half * 0.8, g.fade[3] * 0.6); this.set("uG", [g.gap, g.n, g.tall, g.wide]); this.set("uGF", g.fade); this.set("uSeg", g.seg); this.set("uGC", [cam.eye[0] + fl[0] * off, cam.eye[2] + fl[2] * off]); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, g.seg * 2 + 1, g.n * g.n); }
    gl.depthMask(false); const skyP = this.prog("sky", S.SKY_V, S.SKY_F); if (scene.pano) this.bind("uPano", scene.pano.tex); if (!scene.within || scene.open) { this.use(skyP); gl.drawArrays(gl.TRIANGLES, 0, 3); } gl.depthMask(true);
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, this.ms); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, this.col.fbo); gl.blitFramebuffer(0, 0, w, h, 0, 0, w, h, gl.COLOR_BUFFER_BIT, gl.NEAREST); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, this.depFbo); gl.blitFramebuffer(0, 0, w, h, 0, 0, w, h, gl.DEPTH_BUFFER_BIT, gl.NEAREST);
    // Air and shade.
    gl.disable(gl.DEPTH_TEST); this.bind("uDepth", this.dep); if (WL.off !== "ao") this.quad(this.prog("ao", S.QUAD, S.AO_F), this.ao); if (WL.off !== "vol") this.quad(this.prog("vol", S.QUAD, S.VOL_F), this.vol); const px = [1 / this.ao.w, 1 / this.ao.h], B = this.prog("blur", S.QUAD, S.BLUR_F); this.bind("uA", this.ao.tex); this.quad(B, this.ao2, { uPx: px }); this.bind("uA", this.vol.tex); this.quad(B, this.vol2, { uPx: px });
    this.bind("uCol", this.col.tex); this.bind("uAO", this.ao2.tex); this.bind("uVol", this.vol2.tex); this.quad(this.prog("comp", S.QUAD, S.COMP_F), this.hdr);
    // What only adds light, and what can be seen through.
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.hdr.fbo); gl.viewport(0, 0, w, h); gl.enable(gl.BLEND); if (scene.over) scene.over(this, t); gl.blendFunc(gl.ONE, gl.ONE); gl.bindVertexArray(this.empty); this.use(this.prog("mote", S.MOTE_V, S.MOTE_F)); for (const m of scene.motes ?? []) { this.set("uKind", m.kind); this.set("uAt", m.at ?? [0, 0, 0]); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, m.n); } gl.disable(gl.BLEND);
    // Bloom, then the film.
    const dn = this.prog("down", S.QUAD, S.DOWN_F), up = this.prog("up", S.QUAD, S.UP_F); let src = this.hdr; this.bl.forEach(([a], i) => { this.bind("uA", src.tex); this.quad(dn, a, { uPx: [1 / src.w, 1 / src.h], uFirst: i ? 0 : 1 }); src = a; });
    for (let i = this.bl.length - 1; i > 0; i--) { const [a] = this.bl[i - 1], from = i === this.bl.length - 1 ? this.bl[i][0] : this.bl[i][1], to = this.bl[i - 1][1]; this.bind("uA", a.tex); gl.bindFramebuffer(gl.READ_FRAMEBUFFER, a.fbo); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, to.fbo); gl.blitFramebuffer(0, 0, a.w, a.h, 0, 0, a.w, a.h, gl.COLOR_BUFFER_BIT, gl.NEAREST); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); this.bind("uA", from.tex); this.quad(up, to, { uPx: [1 / from.w, 1 / from.h] }); gl.disable(gl.BLEND); }
    this.bind("uA", this.hdr.tex); this.bind("uB", this.bl[0][1].tex); this.quad(this.prog("final", S.QUAD, S.FINAL_F), null);
    if (q) { gl.endQuery(this.timer.TIME_ELAPSED_EXT); this.pend = q; } if (this.pend && gl.getQueryParameter(this.pend, gl.QUERY_RESULT_AVAILABLE)) { this.gpuMs = gl.getQueryParameter(this.pend, gl.QUERY_RESULT) / 1e6; this.log?.push([WL.off, this.gpuMs]); gl.deleteQuery(this.pend); this.pend = null; }
    const e = gl.getError(); if (e) fail("GL error " + e);
  }
}
WL.Engine = Engine;
/** The same smoothed height the shader uses, for standing things on. */
WL.heightAt = (F, x, z) => { const [x0, y0, s, n] = F.r, gx = (x - x0) / s, gy = (-z - y0) / s, i = Math.floor(gx), j = Math.floor(gy), f = gx - i, g = gy - j; const w = (t) => [(1 - 3 * t + 3 * t * t - t * t * t) / 6, (4 - 6 * t * t + 3 * t * t * t) / 6, (1 + 3 * t + 3 * t * t - 3 * t * t * t) / 6, t * t * t / 6]; const a = w(f), b = w(g); let q = 0; for (let v = 0; v < 4; v++) for (let u = 0; u < 4; u++) q += F.h[G.clamp(j + v - 1, 0, n - 1) * n + G.clamp(i + u - 1, 0, n - 1)] * a[u] * b[v]; return q; };
WL.sodAt = (F, x, z) => { const [x0, y0, s, n] = F.r, i = G.clamp(Math.round((x - x0) / s), 0, n - 1), j = G.clamp(Math.round((-z - y0) / s), 0, n - 1), k = (j * n + i) * 4; return [F.sod[k] / 255, F.sod[k + 1] / 4, F.sod[k + 2] / 255]; };
})();
