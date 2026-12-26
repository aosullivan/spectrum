// The same world under a cold northern sky: the light, the weather and what the
// ground wears. Load it after shaders.js and before engine.js; it changes the
// words of the shaders, and says so if any of them were not there to be changed.
// (First made for a still picture in the "in-between" mockups; northland.js has the scene.)
"use strict";
(() => {
const swap = (from, to, must = 1) => { let n = 0; for (const k in WL.glsl) if (typeof WL.glsl[k] === "string" && (typeof from === "string" ? WL.glsl[k].includes(from) : from.test(WL.glsl[k]))) { WL.glsl[k] = WL.glsl[k].replace(from, () => to); n++; } for (const k in WL.glsl.ALL) WL.glsl.ALL[k] = WL.glsl.ALL[k].map((x) => (typeof x === "string" ? x.replace(from, () => to) : x)); if (n < must) { window.FAILED = "patch did not fit: " + String(from).slice(0, 60); console.log("FAILED", window.FAILED); } };
const SNOW = "vec3(.6,.665,.77)";
swap("vec3 bladeCol(vec2 p, Sod s){", "float snowAt(vec2 p){ return smoothstep(.5,.585,vn(p*.026+11.)*.6+vn(p*.09)*.27+vn(p*.55)*.14); }\nvec3 bladeCol(vec2 p, Sod s){", 3);
swap("if(uNight>.5) g=mix(g,vec3(.16,.13,.1),.5); return g; }", "g=mix(vec3(.2,.16,.07),vec3(.1,.115,.045),s.lush); g=mix(g,vec3(.36,.27,.13),smoothstep(.38,.76,a*.65+b*.4)*.85); return g; }", 3);
swap("c+=uGold*(pow(s,9.)*.07+pow(s,48.)*.3+pow(s,420.)*1.); c+=vec3(1.,.72,.36)*smoothstep(.99935,.99955,s)*34.;", `vec2 cp=d.xz/(max(d.y,0.)+.13)*.62-uWind*uT*.0045; float w1=fb(cp*.8+2.),w2=fb(cp*.9+vec2(7.,3.)); vec2 cq=cp*1.3+vec2(w1,w2)*1.5; float c1=fb(cq),c2=fb(cq*2.7+c1*1.7); float den=c1*.72+c2*.34; float body=smoothstep(.3,.5,den),thick=smoothstep(.42,.74,den);
  vec3 hiC=mix(vec3(.62,.67,.72),vec3(1.5,1.38,1.16),pow(s,5.)*.8),loC=mix(vec3(.13,.16,.2),vec3(.3,.31,.33),pow(s,4.)); c=mix(c*vec3(.72,.85,1.),mix(hiC,loC,thick),body*.94); c+=vec3(1.,.9,.7)*pow(s,22.)*.55*(1.-thick);`, 1);
swap("*smoothstep(.3,.75,d.y)*.35; }", "*0.; }");
// Real mountains, walked out to along a line of sight: steep rock, snow where it can lie, wood on the lower
// slopes. That is far too slow for every frame, so it is done once, from the middle of the map, on to a strip
// that goes all the way round (`WL.paintPeaks`), and the sky looks them up there.
const LOW = "-.06", HIGH = ".42", PEAKS = `
const vec3 MID=vec3(0.,70.,-1150.);
float rg(vec2 p,int o){ float a=.5,s=0.,w=1.; for(int i=0;i<o;i++){ float n=1.-abs(vn(p)*2.-1.); n*=n; s+=n*a*w; w=clamp(n*1.7,0.,1.); p=mat2(1.62,1.18,-1.18,1.62)*p+7.3; a*=.5; } return s; }
float mh(vec2 p,int o){ float r=length(p-vec2(-200.,-1300.)); float k=smoothstep(2500.,6200.,r); return k*(rg(p*.00036+3.1,o)*2150.*(.55+.75*vn(p*.00021+5.))+60.)-(1.-k)*120.; }
vec4 peak(vec3 d){ float t=2300.,h=0.; bool hit=false; vec3 p; float pt=t; for(int i=0;i<120;i++){ p=MID+d*t; h=mh(p.xz,5); if(p.y<h){ hit=true; break; } pt=t; t+=max(18.,(p.y-h)*.42+t*.0016); if(t>13500.||p.y>2300.) break; } if(!hit) return vec4(0.);
 float a=pt,b=t; for(int i=0;i<7;i++){ float m=(a+b)*.5; p=MID+d*m; if(p.y<mh(p.xz,5)) b=m; else a=m; } t=b; p=MID+d*t; float e=max(6.,t*.0016); int O=8; h=mh(p.xz,O); vec3 N=normalize(vec3(mh(p.xz-vec2(e,0),O)-mh(p.xz+vec2(e,0),O),2.*e,mh(p.xz-vec2(0,e),O)-mh(p.xz+vec2(0,e),O)));
 float n1=fb(p.xz*.0045),n2=fb(p.xz*.02+p.y*.013),n3=fb(vec2(dot(p.xz,normalize(vec2(N.z,-N.x)+1e-4))*.035,p.y*.009)); vec2 bq=p.xz*.03; float b0=fb(bq); N=normalize(N+vec3(b0-fb(bq+vec2(.25,0.)),0.,b0-fb(bq+vec2(0.,.25)))*1.5); float sn=smoothstep(.63,.71,N.y+(n1-.5)*.3+(n3-.5)*.62+clamp((h-700.)*.00016,-.16,.1)); vec3 al=mix(vec3(.018,.021,.027),vec3(.105,.1,.098),n3*.7+n2*.4); al=mix(al,vec3(.022,.032,.028),smoothstep(560.,260.,h+n1*200.)*smoothstep(.35,.6,N.y)*.9); al=mix(al,vec3(.74,.8,.9),sn*smoothstep(120.,420.,h));
 float nl=max(dot(N,uSunDir),0.); float sh=1.; for(int i=1;i<9;i++){ vec3 q=p+uSunDir*float(i)*70.; sh=min(sh,smoothstep(-60.,30.,q.y-mh(q.xz,4))); } vec3 r=al*(uSunCol*nl*sh*.34+mix(uHor,uZen,.5)*(.35+.4*N.y)); float mist=exp(-max(p.y-30.,0.)/240.)*(.6+.6*fb(p.xz*.0012)); vec3 A=air(normalize(vec3(d.x,.04,d.z))); float T=exp(-t*.000105)*(1.-clamp(mist*.85,0.,.92)); return vec4(mix(A,r,T),1.); }`;
swap(/vec3 far\(vec3 d, vec3 c\)\{[\s\S]*?return c; \}/, `uniform sampler2D uPano;
vec3 far(vec3 d, vec3 c){ if(d.y>${HIGH}||d.y<${LOW}) return c; vec4 m=textureLod(uPano,vec2(atan(d.x,-d.z)/6.2831853+.5,(d.y-(${LOW}))/(${HIGH}-(${LOW}))),0.); return c*(1.-m.a)+m.rgb; }`, 1);
const S = WL.glsl; S.PANO_F = S.HEAD + S.LIB + PEAKS + `in vec2 vUV; out vec4 o; uniform vec2 uCell; void main(){ o=vec4(0.); for(int i=0;i<4;i++){ vec2 u=vUV+(vec2(i&1,i>>1)-.5)*.5*uCell; float a=(u.x-.5)*6.2831853,y=mix(${LOW},${HIGH},u.y),r=sqrt(1.-y*y); o+=peak(vec3(sin(a)*r,y,-cos(a)*r))*.25; } }`;
S.ALL.pano = [S.QUAD, S.PANO_F];
// Heather lies many clumps deep, and a card can leave out what is hidden only if nothing has holes in it.
// So here what comes between the eye and him is not thinned out, but goes down into the ground.
const clip = "if(ign(gl_FragCoord.xy)>=k) discard;", size = "if(uFade.y>0.) k*="; if (!S.MESH_F.includes(clip) || !S.MESH_V.includes(size)) window.FAILED = "the heather did not fit";
S.SOLID_V = S.MESH_V.replace("uniform vec2 uFade;", "uniform vec2 uFade; uniform vec4 uSee;").replace(size, "if(uSee.w>0.){ vec3 h=uSee.xyz-uEye,q=iA.xyz+vec3(0.,2.,0.)-uEye; float l=length(h),t=max(dot(q,h)/(l*l),0.); k*=smoothstep(4.,15.,length(q)); if(t<.93) k*=smoothstep(uSee.w*.4,uSee.w*1.25,length(q-h*t)); } " + size);
// And it is made of two things out of the sixteen, stalk and leaf. With all the rest left in, every sprig of it paid for stone and gold and glass.
const from = S.MESH_F.indexOf("if(id==1){"), to = S.MESH_F.indexOf("if(id==11||dist>140.)"), leaf = S.MESH_F.match(/if\(id==11\)\{[^}]*\}/)?.[0]; if (from < 0 || to < from || !leaf) window.FAILED = "the heather's own drawing did not fit";
S.SOLID_F = (S.MESH_F.slice(0, from) + leaf + "\n " + S.MESH_F.slice(to)).replace(clip, ""); S.ALL.solid = [S.SOLID_V, S.SOLID_F];
/** Done in narrow strips, so that no one piece of work is long enough to hold up the machine. */
WL.paintPeaks = (E, s) => {
  const gl = E.gl, W = Math.min(8192, gl.getParameter(gl.MAX_TEXTURE_SIZE)), H = 640, N = 64; E.setCommon(s, { eye: [0, 70, -1150], at: [0, 70, -1151], fov: 47 }, 0, 1280, 720); E.turn = undefined;
  const to = E.target(W, H), P = E.prog("pano", S.QUAD, S.PANO_F); gl.disable(gl.DEPTH_TEST); gl.disable(gl.BLEND); gl.enable(gl.SCISSOR_TEST); for (let i = 0; i < N; i++) { gl.scissor(W / N * i, 0, W / N, H); E.quad(P, to, { uCell: [1 / W, 1 / H] }); gl.flush(); } gl.disable(gl.SCISSOR_TEST);
  gl.activeTexture(gl.TEXTURE15); gl.bindTexture(gl.TEXTURE_2D, to.tex); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT); gl.bindTexture(gl.TEXTURE_2D, null); return to;
};
// Snow lies on the ground, on stones, on the tops of walls and along the boughs.
swap("if(h2.y<s.heath*.72) return;", "if(h2.y<s.heath*.72) return; if(h.x<snowAt(p)*.95) return;", 1);
swap("vec3(.2,.085,.42)", "vec3(.15,.1,.2)", 1); swap("vec3(.15,.085,.27)*(.6+tuft*.8)", "vec3(.085,.095,.085)*(.6+tuft*.8)", 1);
swap("al=mix(al,earth,s.way); float ro=.94", `al=mix(al,earth*.8,s.way); float sn=snowAt(vP.xz)*(1.-s.ley)*(1.-s.way*.6)*smoothstep(.62,.84,N.y); al=mix(al,${SNOW}*(.86+.28*b.z),sn); float ro=.94`, 1);
swap("al*=(.72+a.z*.6)*(.82+b.w*.36);", "al=mix(vec3(dot(al,vec3(.2,.5,.3))),al,.66)*vec3(1.15,1.12,.8); al*=(.72+a.z*.6)*(.82+b.w*.36);", 1);
swap("if(s.way<.5) ao*=mix(1.,.5,smoothstep(160.,40.,d)*(1.-s.ley*.6));", "if(s.way<.5) ao*=mix(1.,.5,smoothstep(160.,40.,d)*(1.-s.ley*.6)); ao=mix(ao,1.,sn);", 1);
swap("ao*=mix(.55,1.,smoothstep(.2,.6,hgt)); ro=.86;", `ao*=mix(.55,1.,smoothstep(.2,.6,hgt)); ro=.86; al=mix(al,${SNOW},smoothstep(.5,.78,normalize(vN).y+(a.z-.5)*.5)*.9);`, 1);
swap("+N.y*.24)*.5); ao*=mix(.45,1.,a.z); }", `+N.y*.24)*.5); ao*=mix(.45,1.,a.z); al*=vec3(.72,.76,.82); al=mix(al,${SNOW},smoothstep(.55,.85,normalize(vN).y+(a.z-.5)*.6)*.8); }`, 1);
swap("fb(vP.xy*.045+vP.z*.045))*.3); }", `fb(vP.xy*.045+vP.z*.045))*.3); al*=vec3(.8,.86,.95); if(normalize(vN).y>.6) al=${SNOW}; }`, 1);
swap("c=mix(vec3(l),c,1.13);", "c=mix(vec3(l),c,.8); c*=mix(vec3(.93,1.,1.09),vec3(1.05,1.01,.95),smoothstep(.1,.8,l)); c=clamp(c,0.,1.); c=mix(c,c*c*(3.-2.*c),.25);", 1);
// Snow falling: each flake has a place of its own in the world, and comes round again on the far side of him.
swap(/vec3 b=vec3\(260\.,46\.,260\.\);[\s\S]*?\*\.8,1\.\); \}/, "vec3 b=vec3(200.,80.,200.); p=vec3(r.x,r.y,h11(i*3.1+2.))*b; p.y-=uT*(4.5+r.z*4.); p.xz+=uWind*uT*7.+vec2(sin(uT*.6+i),cos(uT*.5+i*2.))*2.2; p=uEye+(fract((p-uEye)/b)-.5)*b; s=.07+r.z*.1; k=vec4(vec3(.75,.84,.95)*.8,1.)*smoothstep(3.,9.,length(p-uEye)); }", 1);
})();
