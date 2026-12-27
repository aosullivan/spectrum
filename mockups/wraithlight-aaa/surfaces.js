// Photographed surfaces: plaster, planks, stone, cobbles, shingles and snow. They are Poly Haven's, whose work is free of any
// claim, and are in data/surfaces.js, packed by tools/surfaces.mjs. What is built keeps its own colour; the photograph says how
// that colour is worn. They lie in the same stack as the four made by code (`bake`, in engine.js), since a shader may have no more
// than sixteen pictures and all of those are spoken for.
//
// The third number of a material says what is wanted: with wood, 1 for timber and 2 for boards with paint on; with masonry, 2 for
// plaster, 3 shingles, 4 cobbles and 5 a wall. A box says it for itself (geo.js). Anything else is drawn as it always was.
// Load it after every file that changes the words of the shaders.
"use strict";
(() => {
const S = WL.glsl, T = WL.surf, v3 = (a) => `vec3(${a.map((v) => v.toFixed(4)).join(",")})`, lum = (a) => (a[0] * 0.2126 + a[1] * 0.7152 + a[2] * 0.0722).toFixed(4);
WL.layers = 4 + T.length * 2;
const LOOK = `
/** One of the photographs: its colour, and how much light gets in; then its slope, how rough it is. A picture has its top first. */
vec4 hue(float i,vec2 u){ vec4 c=texture(uDet,vec3(u.x,-u.y,4.+i)); return vec4(pow(c.rgb,vec3(2.2)),c.a); }
vec3 lie(float i,vec2 u,float k,out float ro){ vec4 q=texture(uDet,vec3(u.x,-u.y,${4 + T.length}.+i)); ro=q.z; vec2 s=(q.xy*2.-1.)*k; return vec3(s,sqrt(max(.08,1.-dot(s,s)))); }
/** Out of doors, and in the cold. */
float cold(vec3 p){ return p.x>9999.?0.:(1.-sandAt(p.xz))*(1.-mirk(p.xz))*(1.-cind(p.xz)); }
float L1(vec3 c){ return dot(c,vec3(.2126,.7152,.0722)); }
vec3 snowOn(vec3 P,inout vec3 N,float near){ float r; vec2 u=P.xz/41.; vec4 c=hue(5.,u); vec3 q=lie(5.,u,.9*near,r),q2=lie(5.,u*3.7+.3,.45*near,r); N=normalize(vec3(q.x+q2.x,1.,-(q.y+q2.y))); return vec3(.66,.72,.81)*mix(1.,L1(c.rgb)/${lum(T[5].mean)},.55); }
`, TIMBER = `
 if(id==6&&vM.z>.5){ // Timber, bare or painted
  vec2 u=vU/34.; float q; mat3 F=frame(N,vP,vU); vec4 c=hue(1.,u); N=normalize(F*lie(1.,u,1.,q)); float l=L1(c.rgb)/${lum(T[1].mean)}; vec3 rel=c.rgb/${v3(T[1].mean)};
  float a=vn3(vP*.42)*.55+vn3(vP*1.7)*.25+clamp(1.25-l*.6,0.,1.)*.28;
  if(vM.z>1.5){ float w=smoothstep(.61,.74,a)*.9; al=mix(al*mix(.62,1.12,clamp(l*.62,0.,1.)),vec3(.15,.118,.09)*rel,w); }
  else al=mix(al*rel*1.35,vec3(.15,.138,.125)*l,.38*smoothstep(.35,.65,a));
  ro=mix(.6,.98,q); ao*=mix(.55,1.,c.a); }`, STONE = `
 else if(id==8&&vM.z>1.5){
  float near=smoothstep(420.,60.,dist),q; vec3 G=N; float out1=cold(vP);
  if(vM.z<2.5){ // Plaster, on whichever way the wall faces
   vec2 u=(abs(N.x)>abs(N.z)?vec2(vP.z*sign(-N.x),vP.y):vec2(vP.x*sign(N.z),vP.y))/39.; mat3 F=frame(N,vP,u); vec4 c=hue(0.,u); N=normalize(F*lie(0.,u,.85,q)); float l=L1(c.rgb);
   float whole=smoothstep(.5,.36,vn(u*1.9+3.)*.7+vn(u*6.)*.3); float coat=max(smoothstep(.2,.42,l),whole*.9);
   vec3 bare=c.rgb*vec3(.95,.86,.76); vec3 wash=al*mix(.55,1.18,clamp(l/.62,0.,1.)); al=mix(bare,mix(wash,wash*vec3(1.05,.97,.85),vn(u*3.)*.6),coat); ro=.95; ao*=mix(.6,1.,c.a); }
  else if(vM.z<3.5){ // Shingles, and the snow on them
   vec2 u=vU; mat3 F=frame(N,vP,vU); vec4 c=hue(4.,u); N=normalize(F*lie(4.,u,1.25,q)); vec3 rel=c.rgb/${v3(T[4].mean)}; al=al*mix(vec3(L1(rel)),rel,.6); al*=.75+.5*vn(vU*2.3); ro=.9; ao*=mix(.5,1.,c.a);
   float s=vn(vP.xz*.085+vP.y*.035)*.55+vn(vP.xz*.21+vP.y*.1)*.32+vn(vP.xz*.8+vP.y*.4)*.09; float sn=smoothstep(.41,.5,s+(1.-c.a)*.07)*out1; if(sn>0.){ vec3 M=G; vec3 w=snowOn(vP,M,near); al=mix(al,w,sn); N=normalize(mix(N,normalize(G+vec3(M.x,0.,M.z)*.7),sn)); ao=mix(ao,1.,sn); } }
  else if(vM.z<4.5){ // Cobbles, trodden, with snow in between and in the corners nobody walks
   vec2 u=vP.xz*vec2(1.,-1.)/36.; mat3 F=mat3(vec3(1.,0.,0.),vec3(0.,0.,-1.),vec3(0.,1.,0.)); vec4 c=hue(3.,u); N=normalize(F*lie(3.,u,1.15,q)); al=c.rgb*al/max(L1(al),.01)*.62*(.75+.5*vn(vP.xz*.06)); ro=mix(.45,.9,q); ao*=mix(.42,1.,c.a);
   float s=vn(vP.xz*.028+7.)*.6+vn(vP.xz*.13)*.28+vn(vP.xz*.7)*.08+(1.-c.a)*.42; float sn=smoothstep(.5,.6,s)*out1; if(sn>0.){ vec3 M=G; vec3 w=snowOn(vP,M,near); al=mix(al,w*mix(.8,1.,smoothstep(.55,.8,s)),sn); N=normalize(mix(N,M,sn)); ao=mix(ao,1.,sn); ro=mix(ro,.9,sn); } }
  else { // Coursed stone; what lies flat is snow
   if(abs(N.y)<.75){ vec2 u=vU/46.+vec2(vI.x*.37,0.); mat3 F=frame(N,vP,vU); vec4 c=hue(2.,u); c.rgb=mix(c.rgb,L1(c.rgb)*vec3(.96,1.,1.08),.45*out1); N=normalize(F*lie(2.,u,1.2,q)); float l=L1(al); al=c.rgb*mix(vec3(1.),al/max(l,.001),.55)*clamp(l/.2,.25,2.4)*(.7+.6*fb(vP.xy*.03+vP.z*.03)); ro=mix(.6,1.,q); ao*=mix(.4,1.,c.a);
    al*=mix(vec3(1.),vec3(.72,.8,.62),smoothstep(.5,.7,fb(vP.xy*.045+vP.z*.045))*.7);
    float sn=smoothstep(.34,.6,N.y+(vn(vU*.16)-.5)*.3)*out1*.85; al=mix(al,vec3(.6,.665,.77),sn); }
   else { vec4 a=tri(0.,vP*.045,N,.8); al*=.65+a.z*.7; float sn=smoothstep(.3,.42,vn(vP.xz*.06)*.6+vn(vP.xz*.3)*.4)*out1*step(.6,G.y); if(sn>0.){ vec3 M=G; vec3 w=snowOn(vP,M,near); al=mix(al,w,sn); N=normalize(mix(N,M,sn)); } } } }`;
const put = (name, from, to) => { const x = S.ALL[name]; if (!x[1].includes(from)) { window.FAILED = "the surfaces did not fit " + name + ": " + from; console.log("FAILED", window.FAILED); return; } S.ALL[name] = [x[0], x[1].replace(from, () => to + from)]; };
// The desert is drawn by a shader of its own (heat.js), and nothing there is built of these but timber.
for (const [name, what] of [["mesh", TIMBER + STONE], ["dune", TIMBER]]) { put(name, "float seg(vec2 p,vec2 a,vec2 b)", LOOK); put(name, "if(id==1){", what.trim() + "\n else "); }
/** From the two pictures of a surface to two sheets of the stack: colour and light, then slope and roughness. */
S.ALL.stack = [S.QUAD, S.HEAD + `in vec2 vUV; out vec4 o; uniform sampler2D uA,uB; uniform float uL; float at(float k){ return texture(uB,vec2(vUV.x,(vUV.y+k)*.25)).r; } void main(){ o=uL<.5?vec4(texture(uA,vUV).rgb,at(3.)):vec4(at(0.),at(1.),at(2.),1.); }`];

/** They are unpacked on another core, from the moment this is read. */
const picture = (s) => createImageBitmap(new Blob([Uint8Array.from(atob(s), (c) => c.charCodeAt(0))], { type: "image/webp" }), { premultiplyAlpha: "none", colorSpaceConversion: "none" });
const come = typeof createImageBitmap === "undefined" ? null : Promise.all(T.map((t) => Promise.all([picture(t.hue), picture(t.lie)]))), E = WL.Engine.prototype, { bake } = E, next = () => new Promise(requestAnimationFrame);
come?.catch(() => {}); // it is said below, once there is somewhere to say it
const sheet = (gl, f, det, k) => { gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.framebufferTextureLayer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, det, 0, k); };
const small = (gl, det) => { gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.activeTexture(gl.TEXTURE15); gl.bindTexture(gl.TEXTURE_2D_ARRAY, det); gl.generateMipmap(gl.TEXTURE_2D_ARRAY); gl.bindTexture(gl.TEXTURE_2D_ARRAY, null); };
/** Until they are ready, and if they never are, each is one plain colour, the middle one of its photograph. */
E.bake = function () {
  bake.call(this); const { gl, det } = this, f = gl.createFramebuffer();
  T.forEach((t, i) => { sheet(gl, f, det, 4 + i); gl.clearBufferfv(gl.COLOR, 0, [...t.mean.map((v) => v ** (1 / 2.2)), 1]); sheet(gl, f, det, 4 + i + T.length); gl.clearBufferfv(gl.COLOR, 0, [0.5, 0.5, 0.8, 1]); }); small(gl, det);
  const P = this.prog("stack", ...S.ALL.stack);
  this.laid = come?.then(async (all) => {
    const up = (u, i) => { const t = this.tex2d(gl.RGBA8, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE); gl.activeTexture(gl.TEXTURE0 + u); gl.bindTexture(gl.TEXTURE_2D, t); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, i); for (const k of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, k, gl.NEAREST); i.close(); return t; };
    // One surface to a frame, so that none of them is kept waiting.
    for (const [i, [a, b]] of all.entries()) {
      const x = up(9, a), y = up(10, b); gl.useProgram(P.p); gl.disable(gl.DEPTH_TEST); gl.disable(gl.BLEND); gl.bindVertexArray(this.empty);
      for (const k of [0, 1]) { sheet(gl, f, det, 4 + i + k * T.length); gl.viewport(0, 0, 1024, 1024); gl.uniform1f(P.u.uL.at, k); gl.drawArrays(gl.TRIANGLES, 0, 3); } gl.deleteTexture(x); gl.deleteTexture(y); gl.bindFramebuffer(gl.FRAMEBUFFER, null); T[i].hue = T[i].lie = null; if (i < all.length - 1) await next();
    }
    small(gl, det); gl.deleteFramebuffer(f);
  }).catch((e) => { WL.surfaces.why = String(e); }).then(() => { WL.surfaces.due = false; });
};
WL.surfaces = { due: !!come, why: "" };
})();
