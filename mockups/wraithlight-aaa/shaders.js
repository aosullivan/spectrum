// The shaders. An ordinary forward renderer of the kind any shipping game has:
// three shadow cascades, one shadowed lamp, instanced grass, ambient occlusion,
// light shafts through the shadow map, bloom and a film curve.
"use strict";
window.WL = window.WL || {};
WL.glsl = (() => {
const HEAD = `#version 300 es
precision highp float; precision highp int; precision highp sampler2D; precision highp sampler2DArray; precision highp sampler2DShadow; precision highp sampler2DArrayShadow;
`;
const LIB = `
uniform mat4 uVP; uniform vec3 uEye, uFwd; uniform float uT, uNight, uExp; uniform vec2 uRes;
uniform vec3 uSunDir, uSunCol, uZen, uMid, uHor, uGold, uBounce; uniform float uFogD, uFogH, uFogB, uDisc;
uniform mat4 uSh[3]; uniform vec3 uShR; uniform sampler2DArrayShadow uShadow;
uniform vec4 uLP[6]; uniform vec4 uLC[6]; uniform int uLN;
uniform mat4 uSpot; uniform sampler2DShadow uSpotMap; uniform float uSpotOn;
uniform sampler2D uFineH, uFarH, uFineS, uFarS, uCliffH; uniform vec4 uFineR, uFarR, uCliffR; uniform vec2 uCliffN; uniform float uCliffTop;
uniform sampler2DArray uDet; uniform float uLey; uniform vec2 uWind;
const float PI = 3.14159265;
float h11(float p){ p=fract(p*.1031); p*=p+33.33; p*=p+p; return fract(p); }
float h12(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
vec2 h22(vec2 p){ vec3 q=fract(vec3(p.xyx)*vec3(.1031,.1030,.0973)); q+=dot(q,q.yzx+33.33); return fract((q.xx+q.yz)*q.zy); }
float h13(vec3 q){ q=fract(q*.1031); q+=dot(q,q.zyx+31.32); return fract((q.x+q.y)*q.z); }
float vn(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h12(i),h12(i+vec2(1,0)),f.x),mix(h12(i+vec2(0,1)),h12(i+1.),f.x),f.y); }
float vn3(vec3 p){ vec3 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); vec2 e=vec2(0,1);
 return mix(mix(mix(h13(i),h13(i+e.yxx),f.x),mix(h13(i+e.xyx),h13(i+e.yyx),f.x),f.y),mix(mix(h13(i+e.xxy),h13(i+e.yxy),f.x),mix(h13(i+e.xyy),h13(i+1.),f.x),f.y),f.z); }
float fb(vec2 p){ return vn(p)*.5+vn(p*2.03+7.)*.25+vn(p*4.1+3.)*.125+vn(p*8.3+9.)*.0625; }
float fb3(vec3 p){ return vn3(p)*.5+vn3(p*2.03+7.)*.25+vn3(p*4.1+3.)*.125; }
float ign(vec2 p){ return fract(52.9829189*fract(dot(p,vec2(.06711056,.00583715)))); }

// ---- the lie of the land: the game's own heights, smoothed
float grid(sampler2D t, vec4 r, vec2 q){ vec2 g=(q-r.xy)/r.z; ivec2 i=ivec2(floor(g)); vec2 f=fract(g); int n=int(r.w)-1;
 vec2 f2=f*f,f3=f2*f; vec4 wx=vec4((1.-3.*f.x+3.*f2.x-f3.x),(4.-6.*f2.x+3.*f3.x),(1.+3.*f.x+3.*f2.x-3.*f3.x),f3.x)/6., wy=vec4((1.-3.*f.y+3.*f2.y-f3.y),(4.-6.*f2.y+3.*f3.y),(1.+3.*f.y+3.*f2.y-3.*f3.y),f3.y)/6.;
 float s=0.; for(int b=0;b<4;b++) for(int a=0;a<4;a++) s+=texelFetch(t,clamp(i+ivec2(a-1,b-1),ivec2(0),ivec2(n)),0).r*wx[a]*wy[b]; return s; }
float inside(vec4 r, vec2 q){ vec2 g=(q-r.xy)/(r.z*r.w); vec2 e=min(g,1.-g); return smoothstep(.02,.1,min(e.x,e.y)); }
vec4 lay(vec2 xz){ vec2 q=vec2(xz.x,-xz.y); float k=inside(uFineR,q); vec4 a=texture(uFarS,(q-uFarR.xy)/(uFarR.z*uFarR.w)+.5/uFarR.w); if(k<=0.) return a; return mix(a,texture(uFineS,(q-uFineR.xy)/(uFineR.z*uFineR.w)+.5/uFineR.w),k); }
float H(vec2 xz){ vec2 q=vec2(xz.x,-xz.y); float k=inside(uFineR,q); float h=k<1.?grid(uFarH,uFarR,q):0.; if(k>0.) h=mix(h,grid(uFineH,uFineR,q),k);
 float d=length(xz-uEye.xz); float m=(vn(xz*.045)-.5)*2.6+(vn(xz*.16)-.5)*1.1; if(d<260.) m+=(vn(xz*.7)-.5)*.34*(1.-d/260.);
 float ley=uLey>0.?smoothstep(6.,26.,abs(xz.x)):1.; h+=m*mix(.25,1.,ley);
 vec4 s=lay(xz); float way=1.-smoothstep(5.,16.,s.y*63.75+(vn(xz*.12)-.5)*7.); h-=way*1.5; h-=(1.-ley)*1.2; return h; }
struct Sod { float heath, lush, way, ley, water; };
uniform sampler2D uK0,uK1; uniform vec4 uKR; uniform vec2 uKF; uniform float uKOn; uniform sampler2D uK2; uniform vec4 uKW;
/** Height, heather, lushness (water is less than nothing of it) and how trodden. */
vec4 groundRaw(vec2 p){ vec4 s=lay(p); float n=(vn(p*.19)-.5)*.055+(vn(p*.9)-.5)*.03; float lush=1.-smoothstep(.42,.5,s.x+n),wet=smoothstep(.3,.7,s.z); return vec4(H(p),smoothstep(.545,.585,s.x+n),wet>0.?-wet:lush,1.-smoothstep(4.5,12.5,s.y*63.75+(vn(p*.21)-.5)*6.+(vn(p*1.1)-.5)*3.)); }
vec4 ground(vec2 p){ vec2 d=abs(p-uKR.xy),df=abs(p-uKF);
 // On the move the far country comes off one map that is never drawn again, and hands over by how far off it is.
 if(uKW.w>.5){ vec2 e=abs(p-uEye.xz); float f=smoothstep(850.,1100.,max(e.x,e.y)); vec4 w=f>0.?textureLod(uK2,(p-uKW.xy)/(2.*uKW.z)+.5,0.):vec4(0.); if(f>=1.) return w;
  vec4 b=textureLod(uK1,(p-uKF)/(2.*uKR.w)+.5,0.); float m=max(d.x,d.y); if(m<uKR.z*.98) b=mix(textureLod(uK0,(p-uKR.xy)/(2.*uKR.z)+.5,0.),b,smoothstep(.85,.98,m/uKR.z)); return mix(b,w,f); }
 float m=max(d.x,d.y); if(uKOn>.5&&max(df.x,df.y)<uKR.w*.99){ vec4 b=textureLod(uK1,(p-uKF)/(2.*uKR.w)+.5,0.); if(m<uKR.z*.98) b=mix(textureLod(uK0,(p-uKR.xy)/(2.*uKR.z)+.5,0.),b,smoothstep(.85,.98,m/uKR.z)); return b; } return groundRaw(p); }
Sod sodOf(vec4 g, vec2 p){ return Sod(g.y,max(g.z,0.),g.w,uLey>0.&&-p.y<2292.?1.-smoothstep(4.,15.,abs(p.x)+(vn(p*.3)-.5)*5.):0.,max(-g.z,0.)); }
vec3 bladeCol(vec2 p, Sod s){ float a=vn(p*.021+3.),b=vn(p*.11); vec3 g=mix(vec3(.17,.25,.035),vec3(.07,.19,.035),s.lush); g=mix(g,vec3(.42,.33,.085),smoothstep(.36,.76,a*.65+b*.4-s.lush*.16)*.85); if(uNight>.5) g=mix(g,vec3(.16,.13,.1),.5); return g; }
float cliffH(vec2 xz){ vec2 g=(vec2(xz.x,-xz.y)-uCliffR.xy)/uCliffR.z; if(g.x<1.||g.y<1.||g.x>uCliffN.x-3.||g.y>uCliffN.y-3.) return -999.; ivec2 i=ivec2(g); vec2 f=fract(g);
 return mix(mix(texelFetch(uCliffH,i,0).r,texelFetch(uCliffH,i+ivec2(1,0),0).r,f.x),mix(texelFetch(uCliffH,i+ivec2(0,1),0).r,texelFetch(uCliffH,i+1,0).r,f.x),f.y); }

// ---- the sky, in the game's own four colours, violet down to gold
float range(float a, float s, float k){ return (fb(vec2(a*s+k*17.,k*3.1))*.7+abs(vn(vec2(a*s*2.7,k+9.))-.5)*.35+vn(vec2(a*s*9.,k))*.06); }
vec3 air(vec3 d){ float e=max(d.y,0.); float c=max(dot(normalize(vec3(d.x,0.,d.z)+1e-5),normalize(vec3(uSunDir.x,0.,uSunDir.z))),-1.); float near=pow(c*.5+.5,3.);
 vec3 lo=mix(uHor,uGold,near*near*.85); vec3 k=mix(lo,uMid,smoothstep(0.,mix(.13,.25,near),e)); k=mix(k,uZen,smoothstep(.08,.62,e)); return k; }
vec3 sky(vec3 d){ vec3 c=air(d); float s=max(dot(d,uDisc>0.?normalize(vec3(uSunDir.x,uDisc,uSunDir.z)):uSunDir),0.);
 if(uNight<.5){ c+=uGold*(pow(s,9.)*.07+pow(s,48.)*.3+pow(s,420.)*1.); c+=vec3(1.,.72,.36)*smoothstep(.99935,.99955,s)*34.;
  vec2 g=d.xz/(d.y+.35)*150.; vec2 q=floor(g); float r=h12(q); c+=vec3(.8,.85,1.)*step(.994,r)*smoothstep(.32,.05,length(fract(g)-.5))*smoothstep(.3,.75,d.y)*.35; }
 else { vec3 m=normalize(vec3(uSunDir.x,uDisc,uSunDir.z)); c+=uSunCol*(pow(s,9.)*.03+pow(s,90.)*.055+pow(s,900.)*.12);
  vec3 u=normalize(cross(vec3(0,1,0),m)),v=cross(m,u); vec2 p=vec2(dot(d,u),dot(d,v))/.034; float r2=dot(p,p); if(r2<1.&&dot(d,m)>0.){ vec3 n=vec3(p,sqrt(1.-r2)); float cr=fb(p*2.2+4.)*.75+fb(p*6.+1.)*.4; float lit=smoothstep(-.12,.5,dot(n,normalize(vec3(.55,.32,.6)))); c=mix(c,vec3(.95,.93,.86)*(1.25-cr*1.05)*3.6*(lit+.025),smoothstep(1.,.95,r2)); }
  else { float band=exp(-pow(dot(d,normalize(vec3(.5,.42,.76)))*3.2,2.)); vec3 g3=d*210.; vec3 q=floor(g3); float r=h13(q); float tw=.75+.25*sin(uT*3.+r*900.); c+=mix(vec3(.6,.75,1.),vec3(1.,.85,.7),h13(q+7.))*step(.9972-band*.0035,r)*smoothstep(.42,.0,length(fract(g3)-.5))*tw*(.5+3.*pow(h13(q+3.),8.))*smoothstep(.02,.25,d.y)*1.25; c+=vec3(.16,.17,.3)*band*fb(d.xz*5.+d.y*3.)*.14*smoothstep(.0,.4,d.y); } }
 return c; }
// ---- light
float tap(int c, vec3 q){ return texture(uShadow,vec4(q.xy,float(c),q.z)); }
float shade1(vec3 P, vec3 N, vec2 fc, int n){ float r=length(P-uEye); int c=r<uShR.x?0:r<uShR.y?1:2; float s=0.; float bias=c==0?.12:c==1?.5:2.2; vec4 q=uSh[c]*vec4(P+N*bias,1.); vec3 u=q.xyz*.5+.5; if(any(lessThan(u,vec3(0.)))||any(greaterThan(u,vec3(1.)))) return 1.;
 u.z-=c==0?.00012:c==1?.0002:.0006; float a=ign(fc)*6.283; float rad=(c==0?2.2:c==1?1.3:1.)/2048.; for(int i=0;i<n;i++){ float t=(float(i)+.5)/float(n); float b=a+float(i)*2.39996; s+=tap(c,vec3(u.xy+vec2(cos(b),sin(b))*sqrt(t)*rad,u.z)); } return s/float(n); }
int gTap=8;
float spot1(vec3 P, vec3 N, vec2 fc){ if(uSpotOn<.5) return 1.; vec4 q=uSpot*vec4(P+N*.35,1.); if(q.w<=0.) return 1.; vec3 u=q.xyz/q.w*.5+.5; if(any(lessThan(u.xy,vec2(.002)))||any(greaterThan(u.xy,vec2(.998)))) return 1.; float s=0.,a=ign(fc)*6.283; for(int i=0;i<gTap;i++){ float t=(float(i)+.5)/float(gTap); float b=a+float(i)*2.39996; s+=texture(uSpotMap,vec3(u.xy+vec2(cos(b),sin(b))*sqrt(t)*.0045,u.z-.0006)); } return s/float(gTap); }
vec3 amb(vec3 N){ vec3 u=mix(uMid*.55+uHor*.22,uZen*.9+uMid*.35,smoothstep(-.1,.9,N.y)); vec2 s=normalize(uSunDir.xz); float w=pow(max(dot(normalize(N+vec3(0,.001,0)).xz,s)*.5+.5,0.),2.); u+=mix(uHor,uGold,.5)*w*.36*(1.-abs(N.y)*.5); return mix(uBounce,u,smoothstep(-.9,.35,N.y))*(uNight>.5?1.:1.45); }
float ggx(float nh, float a){ float a2=a*a; float d=nh*nh*(a2-1.)+1.; return a2/(PI*d*d); }
vec3 gSoft=vec3(0.); // how far round the edge of a thing light gets, by going through it
vec3 light(vec3 L, vec3 lc, vec3 N, vec3 V, vec3 alb, float ro, float me, float tr){ float nl=dot(N,L); vec3 Hh=normalize(L+V); float nh=max(dot(N,Hh),0.),nv=max(dot(N,V),.05),vh=max(dot(V,Hh),0.); vec3 d=clamp((nl+tr*.35+gSoft)/(1.+tr*.35+gSoft),0.,1.); vec3 f0=mix(vec3(.04),alb,me); vec3 F=f0+(1.-f0)*pow(1.-vh,5.); float a=max(ro*ro,.02); float k=a*.5; float g=1./((max(nl,.05)*(1.-k)+k)*(nv*(1.-k)+k)*4.);
 vec3 o=alb*(1.-me)*d/PI*(1.-F)+F*ggx(nh,a)*g*max(nl,0.); if(tr>0.) o+=alb*alb*tr*pow(max(dot(-V,L),0.),5.)*1.7+alb*tr*max(-nl,0.)*.2; return o*lc; }
vec3 leyAt(vec3 P){ return vec3(-P.x,H(vec2(0.,P.z))+1.2-P.y,0.); }
vec3 lit(vec3 P, vec3 N, vec3 V, vec3 alb, float ro, float me, float tr, float ao, float sh, vec2 fc){
 vec3 c=light(uSunDir,uSunCol*sh,N,V,alb,ro,me,tr)+amb(N)*alb*(1.-me)*ao; vec3 R=reflect(-V,N); vec3 f0=mix(vec3(.04),alb,me); float nv=max(dot(N,V),0.); vec3 F=f0+(max(vec3(1.-ro),f0)-f0)*pow(1.-nv,5.); c+=mix(air(normalize(vec3(R.x,abs(R.y)+.02,R.z))),amb(R),ro)*F*ao*(R.y<0.?.35:1.);
 for(int i=0;i<uLN;i++){ vec3 d=uLP[i].xyz-P; float l=length(d); if(l<uLP[i].w){ float k=1.-pow(l/uLP[i].w,4.); float at=k*k/(1.+l*l*.012); float s=i==0?spot1(P,N,fc):1.; c+=light(d/l,uLC[i].rgb*at*s,N,V,alb,ro,me,tr*.6)*mix(1.,ao,.5); } }
 if(uLey>0.){ float ax=abs(P.x); if(ax<70.&&-P.z<2290.){ vec3 d=vec3(-P.x,1.5-P.y,0.); float l=length(d)+.6; float at=1./(1.+l*l*.028)*smoothstep(70.,30.,ax); c+=vec3(.12,.85,1.)*uLey*alb*at*(max(dot(N,d/l),0.)*.75+.35)*(1.-me*.6)*ao; } }
 return c; }
`;
const RANGES = `
/** The ranges at the edge of the world, each paler than the one before it. */
vec3 far(vec3 d, vec3 c){ float a=atan(d.x,-d.z); vec3 h=air(normalize(vec3(d.x,.03,d.z))); vec3 ink=mix(uZen,uMid,.45);
 // Due south is where the angle comes round again, so the two ends are eased into one another there.
 for(int i=0;i<3;i++){ float k=float(i); float q=mix(2.6,5.5,k/2.); float r=mix(.098,.03,k/2.)*(.35+mix(range(a,q,k+1.),range(a-sign(a)*6.2831853,q,k+1.),.5*smoothstep(2.5,3.1415927,abs(a)))); float w=fwidth(d.y)+1e-4; float in1=smoothstep(r+w,r-w,d.y); vec3 rc=mix(mix(ink*.42,h,mix(.66,.3,k/2.)),h,smoothstep(r*.9,0.,d.y)*.55); c=mix(c,rc,in1); } return c; }
`;
const NMAP = `
mat3 frame(vec3 N, vec3 p, vec2 uv){ vec3 a=dFdx(p),b=dFdy(p); vec2 c=dFdx(uv),d=dFdy(uv); vec3 e=cross(b,N),f=cross(N,a); vec3 T=e*c.x+f*d.x,B=e*c.y+f*d.y; float i=inversesqrt(max(dot(T,T),dot(B,B))+1e-20); return mat3(T*i,B*i,N); }
vec4 tri(float L, vec3 p, inout vec3 N, float k){ vec3 w=pow(abs(N),vec3(4.)); w/=w.x+w.y+w.z; vec4 a=texture(uDet,vec3(p.zy,L)),b=texture(uDet,vec3(p.xz,L)),c=texture(uDet,vec3(p.xy,L)); vec2 ta=(a.xy*2.-1.)*k,tb=(b.xy*2.-1.)*k,tc=(c.xy*2.-1.)*k; N=normalize(N-vec3(0,ta.y,ta.x)*w.x-vec3(tb.x,0,tb.y)*w.y-vec3(tc.xy,0)*w.z); return a*w.x+b*w.y+c*w.z; }
`;
/** Baked once at the start: rock, bark, soil and cloth, each as a slope, a height and a tint. */
const CACHE_F = HEAD + LIB + `in vec2 vUV; out vec4 o; uniform vec3 uKC; void main(){ o=groundRaw(uKC.xy+(vUV*2.-1.)*uKC.z); }`;
const BAKE = HEAD + `in vec2 vUV; out vec4 o; uniform float uL;
float hh(vec2 p,float n){ p=mod(p,n); vec3 q=fract(vec3(p.xyx)*.1031+uL*.17); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
float n2(vec2 p,float n){ vec2 i=floor(p),f=fract(p); f=f*f*f*(f*(f*6.-15.)+10.); return mix(mix(hh(i,n),hh(i+vec2(1,0),n),f.x),mix(hh(i+vec2(0,1),n),hh(i+1.,n),f.x),f.y); }
float f2(vec2 u,vec2 s,int oc){ float a=.5,r=0.,n=s.x; vec2 p=u*s; for(int i=0;i<oc;i++){ r+=a*n2(p,n); p*=2.; n*=2.; a*=.5; } return r; }
float wor(vec2 p,float n){ vec2 i=floor(p),f=fract(p); float a=9.,b=9.; for(int y=-1;y<2;y++)for(int x=-1;x<2;x++){ vec2 g=vec2(x,y); vec2 o=vec2(hh(i+g,n),hh(i+g+31.,n)); float d=length(g+o-f); if(d<a){b=a;a=d;} else if(d<b)b=d; } return b-a; }
float ht(vec2 u){ if(uL<.5){ float c=wor(u*5.+f2(u,vec2(8.),3)*.9,5.); return f2(u,vec2(6.),7)*.88+smoothstep(.0,.05,c)*.09+pow(abs(n2(u*24.,24.)-.5)*2.,2.)*.1; }
 if(uL<1.5){ vec2 q=vec2(u.x*9.,u.y*2.)+vec2(f2(u,vec2(4.),4)*2.4,0.); float r=1.-abs(n2(q,9.)*2.-1.); vec2 z=vec2(u.x*22.,u.y*5.)+f2(u,vec2(6.),3)*1.6; r=r*.6+(1.-abs(n2(z,22.)*2.-1.))*.28+f2(u,vec2(32.),4)*.24; return r; }
 if(uL<2.5){ float c=wor(u*22.,22.); return f2(u,vec2(9.),7)*.93+smoothstep(0.,.35,c)*.07; }
 vec2 q=u*46.; float w=sin(q.x*6.2832)*.5+.5,z=sin(q.y*6.2832)*.5+.5; float ck=mod(floor(q.x)+floor(q.y),2.); return mix(w,z,ck)*.26+f2(u,vec2(12.),6)*.55+n2(u*160.,160.)*.16; }
void main(){ float e=1./1024.; float h=ht(vUV); vec2 s=vec2(ht(vUV+vec2(e,0))-ht(vUV-vec2(e,0)),ht(vUV+vec2(0,e))-ht(vUV-vec2(0,e)))*(uL<1.5?34.:uL<2.5?26.:20.); o=vec4(clamp(s*.5+.5,0.,1.),h,f2(vUV+.37,vec2(5.),5)); }`;
const QUAD = HEAD + `out vec2 vUV; void main(){ vec2 p=vec2(gl_VertexID==1?3.:-1.,gl_VertexID==2?3.:-1.); vUV=p*.5+.5; gl_Position=vec4(p,0,1); }`;

// ------------------------------------------------------------------ things
const MESH_V = HEAD + LIB + `
layout(location=0) in vec3 aP; layout(location=1) in vec3 aN; layout(location=2) in vec2 aU; layout(location=3) in vec4 aC; layout(location=4) in vec4 aM; layout(location=5) in vec4 iA; layout(location=6) in vec4 iB;
uniform mat4 uModel; uniform float uSway; uniform vec2 uFade; uniform vec3 uTrail;
out vec3 vP,vN,vL; out vec2 vU; out vec4 vC; flat out vec3 vM; flat out vec2 vI; flat out float vGo;
void main(){ vec3 p=aP,n=aN; float c=cos(iB.x),s=sin(iB.x); vec3 k=vec3(iA.w*iB.w,iA.w,iA.w*iB.w); if(uFade.y>0.) k*=1.-smoothstep(uFade.x,uFade.y,distance(iA.xz,uEye.xz)); p*=k; p=vec3(p.x*c+p.z*s,p.y,-p.x*s+p.z*c); n=vec3(n.x*c+n.z*s,n.y,-n.x*s+n.z*c); p+=iA.xyz;
 vec4 w=uModel*vec4(p,1.); n=mat3(uModel)*n;
 if(aM.w>0.){ float ph=uT*1.7+dot(w.xz,vec2(.11,.07))+iB.z*6.; float g=vn(w.xz*.012+uWind*uT*.05); vec2 d=uWind*(sin(ph)*.45+sin(ph*1.9+w.y*.22)*.22+g*.9); w.xz+=d*aM.w*uSway*iA.w; w.y+=sin(ph*1.3+w.x*.3)*aM.w*uSway*iA.w*.1; }
 w.xyz+=uTrail*aM.w*aM.w*(1.+.25*sin(uT*7.+w.y*.6));
 vP=w.xyz; vN=n; vL=aP; vU=aU; vC=vec4(aC.rgb*iB.y,aC.a); vM=aM.xyz; vGo=iB.z<-.5?(floor(-iB.z)-1.)/63.:1.; vI=vec2(iB.z<-.5?fract(-iB.z):iB.z,iA.w); gl_Position=uVP*w; }`;
const MESH_F = HEAD + LIB + NMAP + `
in vec3 vP,vN,vL; in vec2 vU; in vec4 vC; flat in vec3 vM; flat in vec2 vI; flat in float vGo; out vec4 o; uniform float uGlow; uniform vec4 uSee;
float seg(vec2 p,vec2 a,vec2 b){ vec2 q=p-a,r=b-a; return length(q-r*clamp(dot(q,r)/dot(r,r),0.,1.)); }
void main(){ vec3 V=normalize(uEye-vP),N=normalize(vN); if(!gl_FrontFacing) N=-N; int id=int(vM.x+.5);
 // Whatever comes between the eye and him thins out, and so does what is right against the eye.
 if(uSee.w>0.){ vec3 h=uSee.xyz-uEye,q=vP-uEye; float l=length(h),t=dot(q,h)/(l*l); float k=smoothstep(3.,14.,length(q)); if(t<.93) k=min(k,smoothstep(uSee.w*.5,uSee.w*1.5,length(q-h*t))); k=min(k,vGo); if(ign(gl_FragCoord.xy)>=k) discard; } vec3 al=max(vC.rgb,0.); float ro=vM.y,me=0.,tr=0.,ao=clamp(vC.a,0.,1.); vec3 em=vec3(0.); float fringe=0.; float dist=length(uEye-vP);
 if(id==1){ vec3 q=vP*.055+vI.x; vec4 a=tri(0.,q,N,.9); vec4 b=tri(0.,q*4.3,N,.55); float hgt=a.z*.7+b.z*.3; al*=mix(.5,1.35,smoothstep(.25,.75,hgt))*mix(vec3(.92,.95,1.05),vec3(1.12,1.02,.88),a.w); float li=smoothstep(.54,.66,fb(vP.xz*.21+vP.y*.17+vI.x*9.)+(b.w-.5)*.3); al=mix(al,mix(vec3(.46,.44,.3),vec3(.5,.36,.13),step(.6,h11(vI.x*31.+floor(a.w*3.)))),li*.6*smoothstep(-.4,.3,N.y)); float mo=smoothstep(.35,.85,N.y+(a.z-.5)*1.1)+smoothstep(.24,.0,vL.y+.12*a.w)*.8; al=mix(al,vec3(.075,.12,.03)*(.6+b.z),clamp(mo,0.,1.)*.78); ao*=mix(.55,1.,smoothstep(.2,.6,hgt)); ro=.86;
  if(vM.z>.5&&abs(vL.z)>.02){ vec2 p=vec2(vL.x,vL.y); float w=.0045,g=seg(p,vec2(0.,.3),vec2(0.,.8)); for(int i=0;i<11;i++){ float y=.33+float(i)*.043; float k=h11(float(i)*7.3+floor(vI.x*50.)); float L=.05; vec2 A=k<.35?vec2(0.):k<.7?vec2(-L,0.):vec2(-L,-.018),B=k<.35?vec2(L,0.):k<.7?vec2(0.):vec2(L,.018); if(k<.9) g=min(g,seg(p,vec2(A.x,y+A.y),vec2(B.x,y+B.y))); } float px=fwidth(vL.y)*1.2; float cut=smoothstep(w+px,w-px*.2,g); al*=1.-cut*.6; em+=vec3(.1,.8,1.)*(cut*4.2+exp(-g*g*900.)*.16)*uGlow*(.75+.25*sin(uT*1.3+vI.x*20.)); } }
 else if(id==2){ mat3 F=frame(N,vP,vU); vec4 a=texture(uDet,vec3(vU*.5+vI.x,1.)); N=normalize(F*vec3((.5-a.xy)*2.4,1.)); al*=mix(.35,1.5,a.z)*mix(vec3(.9,.95,1.1),vec3(1.12,1.,.85),a.w); al=mix(al,vec3(.085,.115,.04),smoothstep(.5,.75,fb(vP.xz*.3+vP.y*.12)+N.y*.24)*.5); ao*=mix(.45,1.,a.z); }
 else if(id==3){ mat3 F=frame(N,vP,vU); vec4 a=texture(uDet,vec3(vU*.32,3.)),b=texture(uDet,vec3(vU*.06+.3,0.)); N=normalize(F*vec3((.5-a.xy)*.85+(.5-b.xy)*.5,1.)); al*=(.72+a.z*.6)*(.82+b.w*.36); float fr=pow(1.-max(dot(N,V),0.),3.); al+=al*fr*1.5+vec3(.012,.018,.05)*fr; tr=.2; ao*=ao*mix(.7,1.,a.z); fringe=1.; al=mix(al,vec3(.1,.075,.05),smoothstep(26.,4.,vL.y)*.42*smoothstep(.4,.7,b.w+.1)); }
 else if(id==4){ mat3 F=frame(N,vP,vU); vec2 u=vU*vec2(1.6,1.); vec4 a=texture(uDet,vec3(vU*.5,3.)); float p=sin(u.x*6.283)*.5; float k1=abs(fract(u.y*9.)-.5-p*.42),k2=abs(fract(u.y*9.)-.5+p*.42); float kn=smoothstep(.14,.06,min(k1,k2)); N=normalize(F*vec3((.5-a.xy)*.7,1.)); al*=mix(.62,1.3,kn)*(.8+a.z*.5); me=.38; ro=mix(.5,.3,kn); em+=al*.05; }
 else if(id==5){ mat3 F=frame(N,vP,vU); N=normalize(F*vec3((texture(uDet,vec3(vU*vec2(1.3,.08),1.)).xy-.5)*-1.3,1.)); vec3 T=normalize(F[1]); vec3 Hh=normalize(uSunDir+V); float th=dot(T,Hh); em+=uSunCol*shade1(vP,N,gl_FragCoord.xy,4)*pow(sqrt(max(1.-th*th,0.)),60.)*.05*ao; tr=.55; al*=.86; }
 else if(id==6){ mat3 F=frame(N,vP,vU); vec4 a=texture(uDet,vec3(vU*vec2(.5,.16),1.)); N=normalize(F*vec3((.5-a.xy)*1.7,1.)); al*=mix(.45,1.55,a.z); ro=mix(.75,.5,a.z); }
 else if(id==7){ float fr=pow(1.-max(dot(N,V),0.),1.6); al=vec3(.02,.12,.15); em=vC.rgb*mix(2.6,9.,fr)*uGlow+vec3(1.)*pow(max(dot(reflect(-V,N),normalize(vec3(.3,.8,.4))),0.),20.)*3.*uGlow; ro=.08; }
 else if(id==8){ vec2 u=vU; float ch=7.; float r=floor(u.y/ch); float bw=13.+4.*h11(r+3.); float x=u.x/bw+h11(r*1.7)*3.; vec2 cell=vec2(floor(x),r); vec2 f=vec2(fract(x)*bw,fract(u.y/ch)*ch); vec2 e=min(f,vec2(bw,ch)-f); float ed=min(e.x,e.y); float px=max(fwidth(u.x),fwidth(u.y)); float fade=smoothstep(3.,.6,px); float q=h12(cell+vI.x); vec4 a=tri(0.,vP*.045,N,.8); if(abs(N.y)<.7){ al*=mix(1.,.72+.56*q,fade)*mix(1.,mix(.42,1.,smoothstep(.1,.75,ed)),fade); } al*=.65+a.z*.7; al=mix(al,vec3(.085,.1,.05),smoothstep(.55,.75,fb(vP.xy*.045+vP.z*.045))*.3); }
 else if(id==9){ vec4 a=tri(2.,vP*.12,N,.5); al*=.6+a.z*.8; me=.75; ro=mix(.34,.72,a.w); al=mix(al,vec3(.2,.09,.04),smoothstep(.55,.72,a.w)*.55); }
 else if(id==10){ float fr=pow(1.-max(dot(N,V),0.),2.); vec3 R=reflect(-V,N); em=vC.rgb*uGlow*(1.+.12*sin(uT*17.+vP.x)+.08*sin(uT*29.))*mix(1.,.55,smoothstep(.2,1.,abs(vU.y-.45)*2.)); al=vec3(.03); ro=.12; em+=air(normalize(vec3(R.x,abs(R.y),R.z)))*fr*.4; }
 else if(id==11){ tr=.6; float up=.35; N=normalize(N+vec3(0.,up,0.)); }
 else if(id==12){ vec3 n0=N; vec3 q=vP*.03; vec4 a=tri(0.,q,N,1.); vec4 b=tri(0.,q*4.1,N,.6); float h=a.z*.65+b.z*.35; al*=mix(.42,1.4,smoothstep(.25,.75,h)); ao*=mix(.45,1.,smoothstep(.2,.62,h)); float flat1=smoothstep(.72,.93,n0.y+(a.z-.5)*.25); if(flat1>0.){ vec3 M=n0; vec4 s1=tri(2.,vP*.035,M,.75); vec4 s2=tri(2.,vP*.19,M,.6); float k=fb(vP.xz*.045+8.)*1.05; vec3 so=mix(vec3(.062,.046,.07),vec3(.2,.15,.185),s1.z*.55+s2.z*.45); float slab=smoothstep(.56,.63,vn(vP.xz*.075+3.)+(s1.z-.5)*.3); so=mix(so,vec3(.2,.19,.22)*(.5+s1.z*.8),slab*.8); so=mix(so,vec3(.06,.075,.03)*(.6+s2.z),smoothstep(.45,.6,k)*(1.-slab*.5)); al=mix(al,so,flat1); N=normalize(mix(N,M,flat1)); ao=mix(ao,.6+s1.z*.5,flat1); } ro=.88; }
 else if(id==13){ tr=.5; al*=.95; }
 else if(id==14){ vec4 a=tri(0.,vL*.12,N,.55); al*=.55+a.z*.9; ro=mix(.42,.7,a.w); }
 else if(id==16){ vec3 q=refract(-V,N,.57)*6.+vL*1.9; float g=.5+.5*sin(q.x*2.1+1.6*sin(q.y*1.7+q.z)),h=pow(.5+.5*sin(q.y*2.9-q.x*1.7+q.z*2.3),7.); al=vC.rgb*.5; em=(vC.rgb*(.05+.42*g*g+1.25*h)+vec3(.9,.12,.08)*h*h*.3)*uGlow; ro=vM.y; }
 else if(id==15){ em=vC.rgb*vM.z*7.*uGlow*(vM.z<.21&&vM.z>.19?(.1+2.1*exp(-vL.x*vL.x*.0045-pow(vL.y-10.,2.)*.0011))*(.8+.3*vn(vL.xy*.12+uT*.8)):1.); al=vec3(0.); }
 if(id==11||dist>140.) gTap=3; float sh=shade1(vP,normalize(vN),gl_FragCoord.xy,id==11?(dist<60.?5:3):dist<90.?9:dist<260.?5:3); if(id==5||id==11||id==6) fringe=.7; if(fringe>0.){ float nv=1.-max(dot(N,V),0.); em+=uSunCol*sh*fringe*(al*.55+vec3(.035,.03,.03))*pow(nv,3.2)*pow(max(dot(-V,uSunDir)*.5+.5,0.),3.)*.9; } vec3 c=lit(vP,N,V,al,ro,me,tr,ao,sh,gl_FragCoord.xy)+em; o=vec4(clamp(c,0.,90.),1.); }`;
const DEPTH_F = HEAD + `void main(){}`;

// ---------------------------------------------------------- whatever has joints
/** Each point hangs on up to four joints, and goes where they go between them. */
const SKIN_V = HEAD + LIB + `
layout(location=0) in vec3 aP; layout(location=1) in vec3 aN; layout(location=2) in vec2 aU; layout(location=3) in vec4 aC; layout(location=4) in vec4 aM; layout(location=7) in vec4 aB; layout(location=8) in vec4 aW;
uniform mat4 uBone[24]; uniform vec3 uTrail;
out vec3 vP,vL,vB; out vec2 vU; out vec4 vC; flat out vec3 vM; out mat3 vR;
void main(){ mat4 m=uBone[int(aB.x)]*aW.x+uBone[int(aB.y)]*aW.y+uBone[int(aB.z)]*aW.z+uBone[int(aB.w)]*aW.w; vec4 w=m*vec4(aP,1.);
 if(aM.w>0.) w.xyz+=(uTrail*(1.+.3*sin(uT*8.+aP.y*.5+aP.x*.3))+vec3(uWind.x,0.,uWind.y)*sin(uT*2.3+aP.x*.4)*.3)*aM.w;
 vP=w.xyz; vR=mat3(m); vB=aN; vL=aP; vU=aU; vC=aC; vM=aM.xyz; gl_Position=uVP*w; }`;
const SKIN_F = HEAD + LIB + NMAP + `
in vec3 vP,vL,vB; in vec2 vU; in vec4 vC; flat in vec3 vM; in mat3 vR; out vec4 o; uniform vec4 uHit; uniform vec3 uSkin,uCloth; uniform vec4 uSee;
void main(){ vec3 V=normalize(uEye-vP),nb=normalize(vB); if(!gl_FrontFacing) nb=-nb; int id=int(vM.x+.5);
 if(uSee.w>0.){ vec3 h=uSee.xyz-uEye,q=vP-uEye; float l=length(h),t=dot(q,h)/(l*l); float k=smoothstep(3.,14.,length(q)); if(t<.93) k=min(k,smoothstep(uSee.w*.5,uSee.w*1.5,length(q-h*t))); if(ign(gl_FragCoord.xy)>=k) discard; }
 // Going: he burns away in patches, from the edges of them.
 float rim=0.; if(uHit.y>0.){ float n=fb3(vL*.13+uHit.w*9.)*1.15+vL.y*.0016; float k=n-uHit.y; if(k<0.) discard; rim=smoothstep(.07,0.,k)*smoothstep(0.,.06,uHit.y); }
 vec3 al=max(vC.rgb,0.),em=vec3(0.); float ro=vM.y,me=0.,tr=0.,ao=clamp(vC.a,0.,1.),fringe=.35; vec3 N=normalize(vR*nb);
 if(id==13){ vec4 a=tri(2.,vL*.05+3.,nb,.5); vec4 b=tri(0.,vL*.17,nb,.3); N=normalize(vR*nb); float blot=fb3(vL*.19+5.); al*=uSkin*mix(.62,1.3,a.z*.6+b.z*.4)*mix(vec3(.8,.95,.8),vec3(1.2,1.03,1.05),blot); al=mix(al,al*vec3(.45,.4,.35),smoothstep(.62,.7,vn3(vL*.42))*.45*(1.-vM.z)); tr=mix(.32,1.,vM.z); ro=mix(.34,.62,a.w*.5+b.z*.5); ao*=mix(.65,1.,b.z); fringe=mix(.55,1.1,vM.z); }
 else if(id==14){ vec4 a=tri(0.,vL*.07,nb,.6); vec4 b=tri(2.,vL*.2,nb,.4); N=normalize(vR*nb); al*=mix(.45,1.6,a.z*.6+b.z*.4); ro=mix(.34,.66,b.w); ao*=mix(.6,1.,a.z); }
 else if(id==3){ mat3 F=frame(N,vP,vU); vec4 a=texture(uDet,vec3(vU*.32,3.)),b=texture(uDet,vec3(vU*.09+.3,0.)); N=normalize(F*vec3((.5-a.xy)*1.1+(.5-b.xy)*.8,1.)); if(vM.z<.5) al*=uCloth; al*=(.6+a.z*.8)*(.55+b.z*.9); tr=.35; ao*=mix(.6,1.,a.z); fringe=1.; ro=.9; }
 else if(id==9){ vec4 a=tri(2.,vL*.09,nb,.45); vec4 b=tri(1.,vL*vec3(.3,.3,.05),nb,.2); N=normalize(vR*nb); al*=.55+a.z*.6+b.z*.3; me=mix(.9,.35,smoothstep(.5,.72,a.w)); ro=mix(.26,.62,a.z*.6+b.z*.4); fringe=.2; }
 else if(id==4){ vec4 a=tri(2.,vL*.12,nb,.35); N=normalize(vR*nb); al*=.6+a.z*.7; me=.85; ro=mix(.28,.5,a.w); }
 else if(id==5){ mat3 F=frame(N,vP,vU); N=normalize(F*vec3((texture(uDet,vec3(vU*vec2(1.3,.08),1.)).xy-.5)*-1.3,1.)); tr=.6; fringe=.8; }
 else if(id==0){ al*=.75+.4*vn3(vL*1.3); tr=.3; }
 else if(id==16){ vec2 q=vU; float d=length(q); float slit=abs(q.x)/(.035+.13*sqrt(max(0.,1.-min(1.,abs(q.y)*1.9)))); float iris=smoothstep(.86,.7,d); vec3 c=mix(vec3(1.,.2,.01),vec3(1.,.72,.06),smoothstep(.75,.1,d)); al=mix(vec3(.5,.35,.16),c*.4,iris); float pu=smoothstep(.75,1.1,slit); al*=mix(.02,1.,mix(1.,pu,iris)); em=c*iris*pu*uHit.z; ro=.08; }
 // People: skin with the blood showing through it, eyes with a round pupil, and wood.
 else if(id==18){ vec4 a=tri(0.,vL*.62+.3,nb,.1); vec4 b=tri(0.,vL*1.7,nb,.07); N=normalize(vR*nb); float mot=vn3(vL*.9)*.6+vn3(vL*2.3)*.4; al*=mix(vec3(1.),mix(vec3(.96,1.02,1.03),vec3(1.05,.95,.94),mot),.8)*mix(.95,1.05,b.z); tr=.3; ro=vM.y*mix(.86,1.14,b.w); fringe=.4;
  gSoft=vec3(.42,.13,.07); // red goes furthest through skin
  if(vM.z>.5){ float x=abs(vU.x),l=smoothstep(.075,.02,abs(vU.y+4.3))*smoothstep(1.72,1.45,x); al=mix(al,vec3(.05,.012,.01),l*.92); ro=mix(ro,.9,l); }
  al*=mix(vec3(1.),vec3(1.02,.7,.62),(1.-ao)*.8); ao=mix(ao,1.,.25); em+=amb(N)*al*ao*vec3(.22,.02,-.03); }
 else if(id==17){ float d=length(vU),w=fwidth(d)+.015; float iris=smoothstep(.52+w,.52-w,d),pu=smoothstep(.22-w,.22+w,d); float ray=.7+.6*vn(vec2(atan(vU.y,vU.x)*9.,d*4.)); vec3 c=al*ray*mix(1.7,.8,smoothstep(.2,.5,d))*mix(1.,1.5,smoothstep(.1,-.45,vU.y))*mix(.12,1.,smoothstep(.53,.43,d)); al=mix(mix(vec3(.66,.6,.55),vec3(.5,.3,.25),smoothstep(.72,1.02,d)),c*pu,iris)*mix(1.,.3,smoothstep(.12,.46,vU.y)); em=vec3(.5,.54,.58)*smoothstep(.085+w,.085-w,length(vU-vec2(-.17,.17))); ro=.12; fringe=0.; }
 else if(id==6){ mat3 F=frame(N,vP,vU); vec4 a=texture(uDet,vec3(vU*vec2(.5,.16),1.)); N=normalize(F*vec3((.5-a.xy)*1.4,1.)); al*=mix(.5,1.5,a.z); ro=mix(.7,.45,a.z); }
 // The dead: old bone, pitted and cracked along the grain, and whatever it is that looks out of the skull.
 else if(id==19){ vec4 a=tri(2.,vL*vec3(.13,.05,.13)+2.,nb,.4); vec4 b=tri(0.,vL*.34,nb,.35); N=normalize(vR*nb); float pit=smoothstep(.6,.76,vn3(vL*2.1)),crack=smoothstep(.02,.0,abs(vn3(vL*vec3(1.1,.13,1.1)+7.)-.5))*smoothstep(.45,.6,vn3(vL*.4)); al*=mix(.66,1.26,a.z*.6+b.z*.4)*(1.-.28*pit)*(1.-.5*crack); tr=.22; ro=mix(vM.y*.75,vM.y*1.3,b.w); ao*=mix(.7,1.,b.z); fringe=.45; }
 // Feathers: barbs either side of a quill, and a sheen that goes from violet by way of blue to green as they turn.
 else if(id==20){ mat3 F=frame(N,vP,vU); float x=abs(vU.x-.5)*2.,ph=vU.y*15.-x*3.4,px=fwidth(ph),k=smoothstep(.9,.25,px),b=sin(ph*6.2832)*k; float split=smoothstep(.62,.8,vn(vec2(vU.y*3.1+vL.x,floor(vU.x*2.)+vL.z*.3)))*smoothstep(.35,1.,x); N=normalize(F*vec3((vU.x-.5)*.5+b*.16,b*.1,1.)); float nv=max(dot(N,V),0.),w=nv+(vn3(vL*.22)-.5)*.5; vec3 c=mix(vec3(.2,.045,.42),vec3(.02,.13,.55),smoothstep(.15,.5,w)); c=mix(c,vec3(.015,.36,.34),smoothstep(.6,1.05,w)); al=mix(mix(al*.4,c*uCloth*.46,.62),al*1.15,vM.z)*(.8+.2*b)*(1.-.55*split); al=mix(al,vec3(.16,.17,.24),smoothstep(.09,.02,x)*.55*(1.-vM.z)); me=.55*(1.-vM.z); ro=mix(.36,.52,vn3(vL*.9)); tr=.12; fringe=1.1; }
 else if(id==15){ float f=max(dot(normalize(vR*nb),V),0.); em=(al*(.25+f)+vec3(.5,.12,.03)*pow(f,9.))*uHit.z*.8; al*=.1; ro=.3; fringe=0.; }
 // The low sun comes round the edge of him, so that green on green can still be told apart.
 float sh=shade1(vP,normalize(vR*vB),gl_FragCoord.xy,7); float nv=1.-max(dot(N,V),0.); em+=uSunCol*sh*fringe*(al*.6+vec3(.02,.02,.014))*pow(nv,2.6)*(.25+pow(max(dot(-V,uSunDir)*.5+.5,0.),2.))*.8;
 em+=vec3(.3,.75,1.)*uHit.x*(.12+pow(nv,1.6)*2.6)+mix(vec3(.1,.7,1.),vec3(1.,.9,.6),rim)*rim*9.;
 vec3 c=lit(vP,N,V,al,ro,me,tr,ao,sh,gl_FragCoord.xy)+em; o=vec4(clamp(c,0.,90.),1.); }`;

// ------------------------------------------------------- sparks, smoke and light
/** Things put where they are wanted, one at a time: a flat square to each that faces the eye, or lies on the ground. */
const PUFF_V = HEAD + LIB + `layout(location=0) in vec4 aA; layout(location=1) in vec4 aK; layout(location=2) in vec4 aD; out vec2 vQ; out vec4 vK; flat out vec4 vD; out float vZ;
void main(){ vec2 q=vec2(gl_VertexID&1,gl_VertexID>>1)*2.-1.; vec3 F=normalize(aA.xyz-uEye),R=normalize(cross(F,vec3(0,1,0))),U=cross(R,F); int kind=int(aD.x+.5); float c=cos(aD.y),s=sin(aD.y); vec2 e=vec2(q.x*c-q.y*s,q.x*s+q.y*c); vec3 p=aA.xyz;
 if(kind==4){ p+=vec3(e.x,0.,e.y)*aA.w; p.y=aA.x>1e4?aA.y+.7:ground(p.xz).x+.7; } else p+=(R*e.x+U*e.y*(kind==6?.1:1.))*aA.w; vQ=q; vK=aK; vD=aD; vZ=dot(p-uEye,uFwd); gl_Position=uVP*vec4(kind==4?mix(p,uEye,min(.4,6./vZ)):p,1.);
 if(kind>=6){ vec4 m=uVP*vec4(aA.xyz,1.),n=uVP*vec4(aA.xyz+U*aA.w,1.); float h=length((n.xy/n.w-m.xy/m.w)*uRes); gl_Position=vec4(m.xy+vec2(q.x,q.y*(kind==6?.1:1.))*h/uRes*m.w,m.zw); vZ=length(aA.xyz-uEye); } }`;   // bars and marks lie square to the picture
const PUFF_F = HEAD + LIB + `in vec2 vQ; in vec4 vK; flat in vec4 vD; in float vZ; out vec4 o; uniform sampler2D uDepth; uniform vec2 uNF; float ln(float z){ return uNF.x*uNF.y/(uNF.y-z*(uNF.y-uNF.x)); }
void main(){ float r=length(vQ); int k=int(vD.x+.5); if(r>1.&&k!=1&&k<6) discard; float z=ln(texture(uDepth,gl_FragCoord.xy/uRes).r),soft=clamp((z-vZ+(k==4?6.:0.))/(k==2?6.:1.5)+.2,0.,1.); vec3 c=vK.rgb; float a=0.;
 if(k==0) c*=exp(-r*r*9.)*1.5+exp(-r*r*2.6)*.2*(1.-r);                                                       // a spark
 else if(k==1){ vec2 q=abs(vQ); c*=exp(-q.y*q.y*60.)*pow(max(1.-q.x,0.),1.5)*1.6+exp(-q.x*q.x*60.)*pow(max(1.-q.y,0.),1.5)*1.6+exp(-r*r*14.)*1.4; }  // a glint
 else if(k==2){ float n=fb(vQ*1.7+vD.z*7.)*1.2; float d=smoothstep(.95,.15,r+(n-.5)*.75); a=d*vK.a; c*=a*(.6+.6*n); }  // smoke, that hides what is behind it
 else if(k==3){ float n=fb(vQ*2.3+vec2(vD.z*9.,-uT*1.8)); float d=smoothstep(1.,.05,r+(n-.45)*1.1); c*=d*d*(.5+n*1.6); a=d*.5*vK.a; }  // fire
 else if(k==4){ float w=vD.z; float e=(r-(1.-w))/w; c*=exp(-e*e*5.)*(.7+.6*vn(vec2(atan(vQ.y,vQ.x)*9.,uT*4.)))+smoothstep(1.,.3,r)*.06; }  // a ring going out along the ground
 else if(k==5){ float e=pow(r,5.); c*=(e*1.6+.035)*smoothstep(1.,.93,r)*(.75+.5*fb(vQ*3.+uT*.5)); }                 // a bubble
 else if(k==6){ vec2 q=abs(vQ); float in1=step(q.x,.985)*step(q.y,.62),on=step(vQ.x*.5+.5,vD.z); c=in1*on*c*(.7+.6*smoothstep(-1.,1.,vQ.y)); a=in1>.5?vK.a:vK.a*.8; soft=1.; }                    // how much life there is left
 else if(k==7){ float d=vQ.y-abs(vQ.x)*1.1+.35; float m=smoothstep(0.,.1,d)*smoothstep(.62,.5,d)*step(abs(vQ.x),.72); a=m*vK.a; c*=m; soft=1.; }   // whom the staff has found
 o=vec4(c*soft,a*soft); }`;

// ------------------------------------------------------------------ ground
const LAND_V = HEAD + LIB + `
layout(location=0) in vec2 aQ; uniform vec2 uC; out vec3 vP; 
void main(){ vec2 p=uC+vec2(sin(aQ.y),-cos(aQ.y))*aQ.x; vP=vec3(p.x,ground(p).x,p.y); if(uCliffTop>0.){ vec2 g=(vec2(p.x,-p.y)-uCliffR.xy)/uCliffR.z; if(g.x>30.&&g.y>30.&&g.x<uCliffN.x-30.&&g.y<uCliffN.y-30.) vP.y-=14.; } gl_Position=uVP*vec4(vP,1.); }`;
/**
 * The same land for somebody on the move: squares of net, each twice as coarse as
 * the one inside it, whose knots only ever stand on whole steps of the map. So a
 * hill is always drawn through the same points of it, however he goes, and does
 * not roll about. Toward the edge of a square each lies down onto the next.
 */
const NET_V = HEAD + LIB + `
layout(location=0) in vec2 aQ; uniform vec4 uNet; out vec3 vP,vG;
void main(){ float s=uNet.z; vec2 p=uNet.xy+aQ*s,e=abs(p-uEye.xz),o=mod(aQ,2.); float a=smoothstep(.72,.96,max(e.x,e.y)/(s*uNet.w)),y=ground(p).x;
 if(a>0.&&o.x+o.y>.5){ vec2 k=o.x+o.y>1.5?vec2(s,-s):o*s; y=mix(y,(ground(p+k).x+ground(p-k).x)*.5,a); }
 float q=s*(1.+a); vG=vec3(ground(p-vec2(q,0)).x-ground(p+vec2(q,0)).x,2.*q,ground(p-vec2(0,q)).x-ground(p+vec2(0,q)).x); vP=vec3(p.x,y,p.y); gl_Position=uVP*vec4(vP,1.); }`;
/** What grows where, and what colour it is; the grass and the ground both ask this. */
const SOD = ``;
const LAND_F = HEAD + LIB + NMAP + `
in vec3 vP; out vec4 o;
void main(){ vec3 V=uEye-vP; float d=length(V); V/=d; vec3 N=normalize(cross(dFdy(vP),dFdx(vP))); if(N.y<0.) N=-N; { float e=max(1.,d*.008); vec2 p=vP.xz; if(d<900.) N=normalize(vec3(ground(p-vec2(e,0)).x-ground(p+vec2(e,0)).x,2.*e,ground(p-vec2(0,e)).x-ground(p+vec2(0,e)).x)); }
 Sod s=sodOf(ground(vP.xz),vP.xz); vec3 g=bladeCol(vP.xz,s); float near=smoothstep(620.,140.,d); vec4 a=tri(2.,vP*.031,N,.7*mix(.4,1.,near)); vec4 b=tri(2.,vP*.17,N,.55*near); float t=a.z*.6+b.z*.4;
 vec3 soil=mix(vec3(.05,.036,.024),vec3(.1,.07,.042),t); float tuft=vn(vP.xz*.55)*.5+vn(vP.xz*.19)*.5; vec3 al=mix(g*(.45+tuft*.9),soil,near*.55); vec3 he=mix(vec3(.105,.085,.035),vec3(.2,.085,.42),smoothstep(.2,.72,vn(vP.xz*.33)*.6+vn(vP.xz*.071)*.5)); al=mix(al,he*(.55+tuft*.7),s.heath*mix(1.,.7,near));
 al=mix(al,vec3(.15,.085,.27)*(.6+tuft*.8),smoothstep(500.,1700.,d)*.8);
 vec3 earth=mix(vec3(.14,.09,.052),vec3(.3,.205,.12),t*1.1)*(.75+.5*a.w); float peb=smoothstep(.66,.74,vn(vP.xz*1.7)); earth=mix(earth,vec3(.3,.28,.27)*(.6+b.z*.7),peb*.55); al=mix(al,earth,s.way); float ro=.94,tr=mix(.5,.0,max(s.way,near*.6)); float ao=mix(1.,.55+t*.6,near); if(s.way<.5) ao*=mix(1.,.5,smoothstep(160.,40.,d)*(1.-s.ley*.6));
 vec3 em=vec3(0.); if(s.ley>0.){ al=mix(al,vec3(.05,.07,.06)*(.5+t),s.ley*.65); float z=vP.z*.03,x=vP.x; float f=0.; for(int i=0;i<4;i++){ float k=float(i); float c=(vn(vec2(z*(1.+k*.35)+k*9.,k*5.))-.5)*(3.+k*1.7)+sin(z*1.3+k*2.)*.5; float w=.2+.3*vn(vec2(z*3.+uT*.7,k)); float q=abs(x-c); f+=(exp(-q*q/(w*w))*1.1+exp(-q*.75)*.17)*(.35+.9*pow(vn(vec2(vP.z*.09+uT*(1.5+k*.4),k*3.)),1.6)); } float cr=smoothstep(.42,.62,a.z+.12); em=vec3(.07,.72,1.)*f*uLey*mix(.45,1.,cr)*1.25; em+=vec3(.5,.95,1.)*pow(min(f,1.6),3.)*.35*uLey; }
 if(s.water>.01){ vec3 R=reflect(-V,normalize(vec3((vn(vP.xz*.3+uT*.4)-.5)*.1,1.,(vn(vP.zx*.3-uT*.4)-.5)*.1))); vec3 w=sky(vec3(R.x,abs(R.y),R.z))*mix(.25,.9,pow(1.-max(V.y,0.),4.)); float sh=1.; o=vec4(mix(lit(vP,N,V,al,ro,0.,tr,ao,1.,gl_FragCoord.xy),w,s.water),1.); return; }
 float sh=shade1(vP,N,gl_FragCoord.xy,d<120.?7:4); o=vec4(lit(vP,N,V,al,ro,0.,tr,ao,sh,gl_FragCoord.xy)+em,1.); }`;

const GRASS_V = HEAD + LIB + `
uniform vec4 uG; uniform vec2 uGC; uniform vec4 uGF; uniform int uSeg; out vec3 vP,vN,vC; out float vT;
void main(){ int n=int(uG.y); vec2 cell=floor(uGC/uG.x)-float(n)*.5+vec2(gl_InstanceID%n,gl_InstanceID/n); vec2 h=h22(cell+.5),h2=h22(cell+71.3); vec2 p=(cell+h)*uG.x; vec2 to=p-uEye.xz; float d=length(to); gl_Position=vec4(3.,3.,3.,1.); vP=vN=vC=vec3(0.); vT=0.;
 float al=dot(to,normalize(uFwd.xz)); if(al<-6.||abs(dot(to,normalize(vec2(-uFwd.z,uFwd.x))))>al*1.25+24.) return; float fin=smoothstep(uGF.x,uGF.y,d),fout=1.-smoothstep(uGF.z,uGF.w,d); if(h2.x>fin*fout) return;
 float y; Sod s; float dry=0.; if(uCliffTop>0.){ y=cliffH(p); if(y<uCliffTop-12.||y>uCliffTop+24.) return; float e=min(min(abs(cliffH(p+vec2(5,0))-y),abs(cliffH(p-vec2(5,0))-y)),min(abs(cliffH(p+vec2(0,5))-y),abs(cliffH(p-vec2(0,5))-y))); float e2=max(max(abs(cliffH(p+vec2(4,0))-y),abs(cliffH(p-vec2(4,0))-y)),max(abs(cliffH(p+vec2(0,4))-y),abs(cliffH(p-vec2(0,4))-y))); if(e2>4.) return; float k=vn(p*.045+8.)*.65+vn(p*.16)*.4; if(k<.5) return; s=Sod(0.,.3,0.,0.,0.); y+=0.; dry=1.; vec2 q=vec2(p.x-uCliffR.x,-p.y-uCliffR.y); if(q.y<290.&&abs(q.x-272.)<88.) return; }
 else { vec4 g=ground(p); s=sodOf(g,p); y=g.x; }
 if(s.water>.3||h2.y<s.way*1.15-.12) return; if(h2.y<s.heath*.72) return;
 float pat=vn(p*.055)*.7+vn(p*.23)*.45; float L=uG.z*(.5+pat*.95)*(.65+h.x*.7)*mix(1.,1.3,s.lush)*mix(1.,.55,s.way)*mix(1.,.34,s.ley)*mix(1.,.8,dry); 
 int v=gl_VertexID; float t=min(float(v/2)/float(uSeg),1.); float side=(v&1)==0?-1.:1.; if(v==2*uSeg) side=0.; float w=uG.w*(1.-pow(t,1.7))*(.7+h.y*.6);
 float a=h.y*6.283+h2.x*3.; vec2 f=vec2(cos(a),sin(a)); vec3 V=normalize(uEye-vec3(p.x,y,p.y)); vec3 S=normalize(mix(vec3(-f.y,0.,f.x),normalize(cross(vec3(0,1,0),V)),.45));
 float gust=vn(p*.018-uWind*uT*.42)*.8+vn(p*.07-uWind*uT*.9)*.4; vec2 b=f*(.22+h2.y*.55)+uWind*(.18+gust*.95)+uWind*sin(uT*3.1+h.x*20.)*.06; float up=1.-.32*dot(b,b)*t; vec3 P=vec3(p.x,y-.15,p.y)+vec3(b.x*t*t*L*.8,L*t*up,b.y*t*t*L*.8)+S*side*w; 
 vec3 T=normalize(vec3(b.x*2.*t*.8,up,b.y*2.*t*.8)); N0: vN=normalize(cross(S,T)); vP=P; vT=t; vec3 c=bladeCol(p,s); c*=.72+h.x*.6; c=mix(c,c*vec3(1.5,1.15,.6),h2.y*h2.y*.6); vC=c; gl_Position=uVP*vec4(P,1.); }`.replace("N0: ", "");
const GRASS_F = HEAD + LIB + `
in vec3 vP,vN,vC; in float vT; out vec4 o;
void main(){ vec3 V=normalize(uEye-vP),N=normalize(vN); if(dot(N,V)<0.) N=-N; N=normalize(N*.55+vec3(0,.75,0)); float d=length(uEye-vP); float tt=clamp(vT,0.,1.); float ao=mix(.16,1.,pow(tt,.8)); vec3 al=max(vC,0.)*mix(.5,1.3,tt); float sh=shade1(vP,vec3(0,1,0),gl_FragCoord.xy,d<120.?3:2); vec3 c=lit(vP,N,V,al,.62,0.,.95,ao,sh*mix(.25,1.,tt),gl_FragCoord.xy); o=vec4(clamp(c,0.,60.),1.); }`;

// ------------------------------------------------------------------ after
const SKY_F = HEAD + LIB + RANGES + `in vec2 vUV; out vec4 o; uniform mat4 uIVP; void main(){ vec4 p=uIVP*vec4(vUV*2.-1.,1.,1.); vec3 d=normalize(p.xyz/p.w-uEye); o=vec4(far(d,sky(d)),1.); }`;
const POSL = `uniform mat4 uIVP; uniform sampler2D uDepth; vec3 at(vec2 u){ float z=texture(uDepth,u).r; vec4 p=uIVP*vec4(vec3(u,z)*2.-1.,1.); return p.xyz/p.w; }`;
const AO_F = HEAD + LIB + POSL + `in vec2 vUV; out vec4 o; uniform mat4 uVPn; void main(){ float z=texture(uDepth,vUV).r; if(z>=1.){ o=vec4(1.); return; } vec3 P=at(vUV); vec2 e=1./uRes*2.; vec3 a=at(vUV+vec2(e.x,0.))-P,a2=P-at(vUV-vec2(e.x,0.)),b=at(vUV+vec2(0.,e.y))-P,b2=P-at(vUV-vec2(0.,e.y)); vec3 N=normalize(cross(dot(a,a)<dot(a2,a2)?a:a2,dot(b,b)<dot(b2,b2)?b:b2)); float d=length(P-uEye); float R=clamp(d*.055,1.6,46.); float r0=ign(gl_FragCoord.xy)*6.283,s=0.; const int K=13; for(int i=0;i<K;i++){ float t=(float(i)+.5)/float(K); float an=r0+float(i)*2.39996; float u=1.-2.*fract(t*7.31+r0*.13); vec3 q=vec3(cos(an)*sqrt(1.-u*u),u,sin(an)*sqrt(1.-u*u)); if(dot(q,N)<0.) q=-q; q=normalize(q+N*.35)*R*mix(.06,1.,t*t); vec4 c=uVP*vec4(P+q,1.); vec3 n=c.xyz/c.w*.5+.5; if(any(lessThan(n.xy,vec2(0.)))||any(greaterThan(n.xy,vec2(1.)))) continue; vec3 S=at(n.xy); float ds=length(S-uEye),dq=length(P+q-uEye); s+=step(ds,dq-R*.03)*smoothstep(1.,.25,(dq-ds)/(R*2.2)); } o=vec4(pow(clamp(1.-s/float(K)*1.25,0.,1.),1.35)); }`;
const VOL_F = HEAD + LIB + POSL + `in vec2 vUV; out vec4 o; void main(){ gTap=2; vec3 P=at(vUV); vec3 D=P-uEye; float L=length(D); D/=L; float M=min(L,uNight>.5?700.:1500.); const int K=28; float j=ign(gl_FragCoord.xy); vec3 s=vec3(0.); float T=1.; float mu=dot(D,uSunDir); float g=.72; float ph=(1.-g*g)/pow(1.+g*g-2.*g*mu,1.5)*.036+.012; float pt=0.; for(int i=0;i<K;i++){ float t=pow((float(i)+j)/float(K),1.8)*M; float dt=t-pt; pt=t; vec3 q=uEye+D*t; float hh=q.y-uFogB; float m=exp(-max(hh,0.)/uFogH)*(.55+.9*vn3(vec3(q.xz*.012+uWind*uT*.08,q.y*.03).xzy)); float dn=uFogD*m; float sh=shade1(q,vec3(0.),gl_FragCoord.xy+float(i)*3.1,1); vec3 e=uSunCol*sh*ph*(uNight>.5?1.:.72)+(uNight>.5?vec3(0.):mix(uMid,uZen,.45)*.3); for(int l=0;l<uLN;l++){ vec3 r=uLP[l].xyz-q; float a=length(r); if(a<uLP[l].w){ float k=1.-pow(a/uLP[l].w,4.); float ss=l==0?spot1(q,vec3(0.),gl_FragCoord.xy):1.; e+=uLC[l].rgb*k*k/(1.+a*a*.03)*uLC[l].w*ss; } } s+=T*e*dn*dt; T*=exp(-dn*dt); } o=vec4(s,T); }`;
const BLUR_F = HEAD + `in vec2 vUV; out vec4 o; uniform sampler2D uA,uDepth; uniform vec2 uPx,uNF; float ln(float z){ return uNF.x*uNF.y/(uNF.y-z*(uNF.y-uNF.x)); } void main(){ float d=ln(texture(uDepth,vUV).r); vec4 s=vec4(0.); float w=0.; for(int y=-2;y<=2;y++)for(int x=-2;x<=2;x++){ vec2 u=vUV+vec2(x,y)*uPx; float e=ln(texture(uDepth,u).r); float k=exp(-abs(e-d)/(d*.04+.3))*exp(-float(x*x+y*y)*.18); s+=texture(uA,u)*k; w+=k; } o=s/w; }`;
const COMP_F = HEAD + LIB + POSL + `in vec2 vUV; out vec4 o; uniform sampler2D uCol,uAO,uVol; void main(){ vec3 c=texture(uCol,vUV).rgb; float z=texture(uDepth,vUV).r; vec4 v=texture(uVol,vUV); vec3 P=at(vUV); vec3 D=P-uEye; float L=length(D); D/=L; if(z<1.){ float ao=texture(uAO,vUV).r; float l=dot(c,vec3(.3,.5,.2)); c*=mix(ao,1.,smoothstep(.6,3.,l)*.7); float hb=max(uEye.y-uFogB,0.),k=D.y/uFogH; float od=uFogD*exp(-hb/uFogH)*(abs(k)<1e-5?L:(1.-exp(-k*L))/k); od+=L*(uNight>.5?.00016:.00024); float T=exp(-max(od,0.)); vec3 A=air(normalize(vec3(D.x,max(D.y,0.)*.5+.015,D.z))); c=c*T+mix(A,mix(uMid,uZen,.3)*1.05,uNight>.5?0.:.62)*(1.-T)*(uNight>.5?.8:.78); } o=vec4(c+v.rgb,1.); }`;
const DOWN_F = HEAD + `in vec2 vUV; out vec4 o; uniform sampler2D uA; uniform vec2 uPx; uniform float uFirst; vec3 t(vec2 u){ vec3 c=texture(uA,u).rgb; if(uFirst>.5){ c=min(c,vec3(40.)); float l=max(c.r,max(c.g,c.b)); c*=smoothstep(.7,2.6,l); } return c; } void main(){ vec2 p=uPx; vec3 c=t(vUV)*.125; c+=(t(vUV+p*vec2(-1,-1))+t(vUV+p*vec2(1,-1))+t(vUV+p*vec2(-1,1))+t(vUV+p))*.125; c+=(t(vUV+p*vec2(-2,0))+t(vUV+p*vec2(2,0))+t(vUV+p*vec2(0,-2))+t(vUV+p*vec2(0,2)))*.0625; c+=(t(vUV+p*vec2(-2,-2))+t(vUV+p*vec2(2,-2))+t(vUV+p*vec2(-2,2))+t(vUV+p*2.))*.03125; o=vec4(c,1.); }`;
const UP_F = HEAD + `in vec2 vUV; out vec4 o; uniform sampler2D uA; uniform vec2 uPx; void main(){ vec3 c=texture(uA,vUV).rgb*4.; c+=(texture(uA,vUV+uPx*vec2(1,0)).rgb+texture(uA,vUV-uPx*vec2(1,0)).rgb+texture(uA,vUV+uPx*vec2(0,1)).rgb+texture(uA,vUV-uPx*vec2(0,1)).rgb)*2.; c+=texture(uA,vUV+uPx).rgb+texture(uA,vUV-uPx).rgb+texture(uA,vUV+uPx*vec2(1,-1)).rgb+texture(uA,vUV+uPx*vec2(-1,1)).rgb; o=vec4(c/16.,1.); }`;
const FINAL_F = HEAD + `in vec2 vUV; out vec4 o; uniform sampler2D uA,uB,uDepth; uniform vec2 uRes,uNF; uniform float uExp,uT,uNight,uFocus; uniform float uBloom;
vec3 aces(vec3 c){ c=mat3(.59719,.076,.0284,.35458,.90834,.13383,.04823,.01566,.83777)*c; c=(c*(c+.0245786)-.000090537)/(c*(.983729*c+.4329510)+.238081); return clamp(mat3(1.60475,-.10208,-.00327,-.53108,1.10813,-.07276,-.07367,-.00605,1.07602)*c,0.,1.); }
float ln(float z){ return uNF.x*uNF.y/(uNF.y-z*(uNF.y-uNF.x)); } float h(vec2 p){ return fract(sin(dot(p,vec2(12.98,78.23)))*43758.5); }
void main(){ float z=ln(texture(uDepth,vUV).r); float co=clamp((uFocus*.62-z)/(uFocus*.62),0.,1.)*4.5+smoothstep(500.,3200.,z)*.0; co*=uRes.y/1080.; vec3 c; if(co>.6){ vec3 s=vec3(0.); float w=0.; for(int i=0;i<28;i++){ float t=sqrt((float(i)+.5)/28.); float a=float(i)*2.39996; vec2 u=vUV+vec2(cos(a),sin(a))*t*co/uRes; float zz=ln(texture(uDepth,u).r); float k=zz<uFocus*.75?1.:.08; s+=min(texture(uA,u).rgb,vec3(12.))*k; w+=k; } c=s/w; } else { vec2 e=1./uRes; vec3 m=texture(uA,vUV).rgb; vec3 b=(texture(uA,vUV+vec2(e.x,0)).rgb+texture(uA,vUV-vec2(e.x,0)).rgb+texture(uA,vUV+vec2(0,e.y)).rgb+texture(uA,vUV-vec2(0,e.y)).rgb)*.25; vec3 q=m+(m-b)*.35; c=clamp(q,min(m,b)*.8,max(m,b)*1.15); }
 c+=texture(uB,vUV).rgb*uBloom; vec2 q=(vUV-.5)*vec2(uRes.x/uRes.y,1.); c*=1.-dot(q,q)*.28; c=aces(c*uExp); float l=dot(c,vec3(.2126,.7152,.0722)); c=mix(vec3(l),c,1.13); c=pow(c,vec3(1./2.2)); c+=(h(gl_FragCoord.xy+fract(uT)*60.)-.5)*.014; o=vec4(c,1.); }`;

// -------------------------------------------------------- light and smoke
/** Things that only add light: motes, sparks off the ley, embers. All of it worked out from the number of the mote. */
const MOTE_V = HEAD + LIB + `uniform int uKind; uniform vec3 uAt; out vec2 vQ; out vec4 vK; out float vD;
void main(){ float i=float(gl_InstanceID); vec3 r=vec3(h11(i+.5),h11(i*1.7+9.),h11(i*2.3+4.)); vec3 p; float s; vec4 k; float life;
 if(uKind==0){ float z=-uEye.z-20.+r.x*r.x*900.; float t=fract(r.y+uT*(.05+r.z*.07)); p=vec3((r.z-.5)*13.+sin(uT*.8+i)*1.4,.5+t*mix(5.,26.,r.x*r.y),-z); p.y+=ground(p.xz).x; life=smoothstep(0.,.12,t)*(1.-t); s=mix(.09,.24,r.z); k=vec4(vec3(.2,.9,1.)*life*3.2,1.); }
 else if(uKind==1){ vec3 b=vec3(260.,46.,260.); vec3 o=floor(uEye/b); p=(r+o-.5)*b; p.x+=sin(uT*.23+i)*9.; p.z+=cos(uT*.19+i*2.)*9.; p.y=uAt.y+r.y*38.+sin(uT*.5+i)*1.8; p.xz+=uFwd.xz*110.; s=.07+r.z*.1; k=vec4(mix(uGold,uSunCol*.2,.3)*(1.4+sin(uT*2.+i*3.))*.8,1.); }
 else { float t=fract(r.x+uT*(.16+r.y*.22)); float a=r.y*6.28+t*3.*(r.z-.3); p=uAt+vec3(cos(a)*(1.+t*7.*r.z),t*24.*(.5+r.z),sin(a)*(1.+t*7.*r.z)); life=(1.-t)*smoothstep(0.,.05,t); s=.1+.1*r.z; k=vec4(mix(vec3(1.,.5,.12),vec3(.3,1.,.75),step(.6,r.y))*life*5.,1.); }
 vec2 q=vec2(gl_VertexID&1,gl_VertexID>>1)*2.-1.; vec3 F=normalize(p-uEye),R=normalize(cross(F,vec3(0,1,0))),U=cross(R,F); float d=length(p-uEye); s=max(s,d*.0009); p+=(R*q.x+U*q.y)*s*2.2; vQ=q; vK=k*min(1.,60./d+.25); vD=d; gl_Position=uVP*vec4(p,1.); }`;
const MOTE_F = HEAD + `in vec2 vQ; in vec4 vK; in float vD; out vec4 o; uniform sampler2D uDepth; uniform vec2 uRes,uNF; float ln(float z){ return uNF.x*uNF.y/(uNF.y-z*(uNF.y-uNF.x)); } void main(){ float r=dot(vQ,vQ); if(r>1.) discard; if(ln(texture(uDepth,gl_FragCoord.xy/uRes).r)<vD-1.) discard; o=vec4(vK.rgb*(exp(-r*9.)*1.6+exp(-r*2.6)*.18),0.); }`;
/** Lightning: a ribbon that always faces the eye, hot in the middle. */
const ARC_V = HEAD + LIB + `layout(location=0) in vec4 aP; layout(location=1) in vec4 aQ; out float vS; out vec2 vK; out float vD; void main(){ vec3 F=normalize(aP.xyz-uEye); vec3 S=normalize(cross(aQ.xyz,F)); float sd=(gl_VertexID&1)==0?-1.:1.; vec3 p=aP.xyz+S*sd*aP.w; vS=sd; vK=vec2(aQ.w,0.); vD=length(aP.xyz-uEye); gl_Position=uVP*vec4(p,1.); }`;
const ARC_F = HEAD + `in float vS; in vec2 vK; in float vD; out vec4 o; uniform sampler2D uDepth; uniform vec2 uRes,uNF; uniform vec3 uTint; float ln(float z){ return uNF.x*uNF.y/(uNF.y-z*(uNF.y-uNF.x)); } void main(){ if(ln(texture(uDepth,gl_FragCoord.xy/uRes).r)<vD-1.5) discard; float a=abs(vS); o=vec4((vec3(.7,.92,1.)*exp(-a*a*210.)*7.+uTint*(exp(-a*a*24.)*3.4+exp(-a*3.2)*.5*(1.-a)))*vK.x,0.); }`;

const GHOST_F = HEAD + LIB + POSL + `in vec2 vUV; out vec4 o; uniform vec3 uG0; uniform float uGY,uFaint; uniform vec3 uHands[2];
float smin(float a,float b,float k){ float h=max(k-abs(a-b),0.)/k; return min(a,b)-h*h*k*.25; }
float cap(vec3 p,vec3 a,vec3 b,float r0,float r1){ vec3 q=p-a,d=b-a; float t=clamp(dot(q,d)/dot(d,d),0.,1.); return length(q-d*t)-mix(r0,r1,t); }
vec2 body(vec3 p){ // how far from the cloth of him, and how far down it
 float y=p.y; float t=clamp((34.-y)/34.,0.,1.); vec2 sw=vec2(sin(uT*1.1-t*5.),cos(uT*.9-t*4.2))*t*t*vec2(6.5,4.); vec3 q=p-vec3(sw.x,0.,sw.y-t*t*7.); float a=atan(q.x,q.z);
 float r=y>27.?mix(8.6,3.2,smoothstep(27.,36.,y)):mix(9.4,8.6,smoothstep(12.,27.,y)); r*=pow(clamp((y+3.)/16.,0.,1.),.62); r+=(1.-abs(sin(a*4.5+t*3.+uT*.25)))*(.7+2.*smoothstep(.1,.6,t))-1.; float d=(length(q.xz*vec2(1.,1.18))-r)*.72; if(y>36.) d=max(d,y-36.); if(y<-2.) d=max(d,-2.-y);
 d=smin(d,cap(p,vec3(7.4,29.6,0.),vec3(14.,24.4,1.5),3.,2.3),3.5); d=smin(d,cap(p,vec3(14.,24.4,1.5),uHands[1],2.3,1.5),2.); d=smin(d,cap(p,vec3(-7.4,29.6,0.),vec3(-15.,21.,0.5),3.,2.3),3.5); d=smin(d,cap(p,vec3(-15.,21.,.5),uHands[0],2.3,1.5),2.); d=smin(d,cap(p,vec3(13.4,23.8,1.2),vec3(12.6,13.5,-.5),2.1,.4),2.2); d=smin(d,cap(p,vec3(-14.2,20.6,.4),vec3(-13.2,10.,-1.2),2.1,.4),2.2); d=smin(d,length((p-vec3(0.,37.,0.))/vec3(3.5,4.2,3.3))*3.4-3.4,2.); return vec2(d,t); }
void main(){ vec4 h=uIVP*vec4(vUV*2.-1.,1.,1.); vec3 D=normalize(h.xyz/h.w-uEye); float c=cos(uGY),s=sin(uGY); mat3 R=mat3(c,0.,s,0.,1.,0.,-s,0.,c); vec3 E=R*(uEye-uG0),d=R*D; vec3 lo=vec3(-24.,-8.,-20.),hi=vec3(24.,46.,20.); vec3 t0=(lo-E)/d,t1=(hi-E)/d; vec3 a=min(t0,t1),b=max(t0,t1); float n=max(max(a.x,a.y),max(a.z,0.)),f=min(min(b.x,b.y),b.z); f=min(f,length(at(vUV)-uEye)); if(n>=f){ o=vec4(0.,0.,0.,1.); return; }
 const int K=72; float dt=(f-n)/float(K); float t=n+dt*ign(gl_FragCoord.xy); vec3 S=vec3(0.); float T=1.; for(int i=0;i<K;i++){ vec3 p=E+d*t; vec3 w=uEye+D*t; vec2 q=body(p); if(q.x>5.){ t+=max(dt,q.x*.5); if(t>f) break; continue; }
  float nz=fb3(p*vec3(.3,.085,.3)+vec3(0.,uT*-.42*(1.-q.y)-uT*.3,uT*.1)); float nf=fb3(p*.52+vec3(uT*.2,uT*-.9,0.)); float e=q.x+(nz-.45)*mix(2.4,8.,q.y)+(nf-.45)*mix(1.2,3.,q.y); float shell=exp(-e*e*.75),fog=smoothstep(.6,-3.,e); float rag=mix(1.,smoothstep(.36,.6,nz),smoothstep(.45,1.,q.y)); float dn=(shell*.4+fog*.045)*rag*mix(1.,.55,q.y);
  float g=q.x; vec3 N=normalize(vec3(body(p+vec3(.6,0,0)).x-g,body(p+vec3(0,.6,0)).x-g,body(p+vec3(0,0,.6)).x-g)); vec3 wn=N*R;
  vec3 al=mix(mix(vec3(.42,.24,.8),vec3(.2,.34,.7),smoothstep(.05,.45,q.y)),vec3(.06,.62,.45),smoothstep(.35,.95,q.y)); vec3 li=al*mix(.07,.26,q.y)+al*amb(wn)*.55+uSunCol*al*max(dot(wn,uSunDir)*.6+.4,0.)*.3; for(int l=0;l<uLN;l++){ vec3 r=uLP[l].xyz-w; float m=length(r); if(m<uLP[l].w){ float k=1.-pow(m/uLP[l].w,4.); li+=uLC[l].rgb*al*k*k/(1.+m*m*.012)*(max(dot(wn,r/m)*.7+.3,0.)*.3+.1); } }
  float hl=length(p-vec3(0.,19.,1.5)); li+=vec3(.35,1.,.62)*7./(1.+hl*hl*.16); li+=mix(vec3(.5,.3,1.),vec3(.1,1.,.65),q.y)*pow(1.-abs(dot(N,d)),3.)*.75;
  float A=1.-exp(-dn*dt*uFaint); S+=T*li*A; T*=1.-A; t+=dt; if(T<.02||t>f) break; }
 // The lamp burning where his ribs were.
 vec3 L=vec3(0.,19.,1.5)-E; float al1=dot(L,d); float q=length(L-d*al1); if(al1>0.&&al1<f+3.) S+=T*(vec3(.75,1.,.7)*exp(-q*q*1.1)*9.+vec3(.2,1.,.5)*exp(-q*.75)*.9)*(.9+.1*sin(uT*13.));
 o=vec4(S,T); }`;
/** Every program there is, so that all of them can be checked before anything is drawn. */
const SKY_V = QUAD.replace("vec4(p,0,1)", "vec4(p,1,1)");
const NET_F = LAND_F.replace("in vec3 vP;", "in vec3 vP,vG;").replace("vec3 N=normalize(cross(dFdy(vP),dFdx(vP))); if(N.y<0.) N=-N;", "vec3 N=normalize(vG);");
const ALL = { net: [NET_V, NET_F], netDepth: [NET_V, DEPTH_F], bake: [QUAD, BAKE], cache: [QUAD, CACHE_F], depth: [MESH_V, DEPTH_F], skin: [SKIN_V, SKIN_F], skinDepth: [SKIN_V, DEPTH_F], puff: [PUFF_V, PUFF_F], landDepth: [LAND_V, DEPTH_F], mesh: [MESH_V, MESH_F], land: [LAND_V, LAND_F], grass: [GRASS_V, GRASS_F], sky: [SKY_V, SKY_F], ao: [QUAD, AO_F], vol: [QUAD, VOL_F], blur: [QUAD, BLUR_F], comp: [QUAD, COMP_F], ghost: [QUAD, GHOST_F], arc: [ARC_V, ARC_F], mote: [MOTE_V, MOTE_F], down: [QUAD, DOWN_F], up: [QUAD, UP_F], final: [QUAD, FINAL_F] };
return { ALL, SKIN_V, SKIN_F, PUFF_V, PUFF_F, NET_V, NET_F, SKY_V, GHOST_F, CACHE_F, HEAD, LIB, NMAP, SOD, BAKE, QUAD, MESH_V, MESH_F, DEPTH_F, LAND_V, LAND_F, GRASS_V, GRASS_F, SKY_F, AO_F, VOL_F, BLUR_F, COMP_F, DOWN_F, UP_F, FINAL_F, MOTE_V, MOTE_F, ARC_V, ARC_F, POSL };
})();
