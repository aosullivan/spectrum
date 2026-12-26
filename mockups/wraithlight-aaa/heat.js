// The haunted desert in the shaders: where the snow stops and the sand begins, the red
// rock of the gorge between them, a hotter sky, sand on the wind, and the rings on the
// ground where fire is about to fall. Load it after north.js and before engine.js. North of
// the gorge it changes nothing: everything here is none at all until 430 south of the stones.
"use strict";
(() => {
const swap = (from, to, must = 1, not = []) => { let n = 0; for (const k in WL.glsl) if (!not.includes(k) && typeof WL.glsl[k] === "string" && WL.glsl[k].includes(from)) { WL.glsl[k] = WL.glsl[k].replace(from, () => to); n++; } for (const k in WL.glsl.ALL) if (!not.length || (k !== "mesh" && k !== "solid")) WL.glsl.ALL[k] = WL.glsl.ALL[k].map((x) => (typeof x === "string" ? x.replace(from, () => to) : x)); if (n < must) { window.FAILED = "patch did not fit: " + from.slice(0, 60); console.log("FAILED", window.FAILED); } };
// uHeat: how far into the desert the eye is, how hard the storm blows there, and how far down in the sand he has been pulled.
swap("uniform sampler2DArray uDet; uniform float uLey;", "uniform vec4 uHeat; uniform vec4 uRing[10]; uniform sampler2DArray uDet; uniform float uLey;", 3);
swap("float snowAt(vec2 p){ return ", `// What the temple is carved with: suns, water, eyes, reeds and steps, one to a square; nothing where the stone is whole and one at the bottom of a cut.
float glyph(vec2 u){ vec2 c=floor(u),f=(fract(u)*2.-1.)*1.16; float h=h12(c+3.),r=length(f),d; if(max(abs(f.x),abs(f.y))>1.05) return 0.;
 if(h<.26) d=min(abs(r-.52)-.1,min(r-.2,max(abs(fract(atan(f.y,f.x)*1.2732)-.5)-.13,abs(r-.86)-.14))); else if(h<.46){ float z=abs(fract(f.x*1.5)-.5)*.6; d=abs(fract((f.y-z)*1.6)-.5)/1.6-.11; d=max(d,abs(f.y)-.9); } else if(h<.62) d=min(abs(length(vec2(f.x,abs(f.y)+.62))-1.02)-.09,min(r-.24,max(abs(f.x-.3)-.08,abs(f.y+.72)-.3))); else if(h<.82) d=min(max(abs(f.x-.12*f.y*f.y)-.09,abs(f.y)-.95),max(abs(abs(f.x)-.36+.18*f.y)-.1,abs(fract(f.y*2.2)-.5)-.24)); else { float st=floor((f.y+1.)*2.5)*.2; d=max(abs(f.x)-1.+st,abs(f.y)-.95); d=max(d,-(max(abs(f.x)-.62+st,abs(f.y+.1)-.7))); }
 return smoothstep(.055,-.055,d); }
float sandAt(vec2 p){ if(p.y<520.) return 0.; float y=p.y+(vn(p*.011)-.5)*120.+(vn(p*.05)-.5)*46.+(vn(p*.31)-.5)*12.; return smoothstep(640.,712.,y); }
float greenAt(vec2 p){ vec2 q=p-vec2(358.,1354.); if(abs(q.x)>130.||abs(q.y)>130.) return 0.; float r=length(q*vec2(1.,1.08))+(vn(p*.07)-.5)*34.+(vn(p*.4)-.5)*8.; return smoothstep(98.,58.,r); }
float snowAt(vec2 p){ float th=p.y<380.?0.:smoothstep(400.,640.,p.y+(vn(p*.02)-.5)*90.); return (1.-th)*`, 3);
// The glowing line stops at the edge of the gorge.
swap("uLey>0.&&-p.y<2292.?", "uLey>0.&&-p.y<2292.&&p.y<610.?", 3); swap("if(ax<70.&&-P.z<2290.)", "if(ax<70.&&-P.z<2290.&&P.z<640.)", 3);
swap("if(h.x<snowAt(p)*.95) return;", "if(h.x<snowAt(p)*.95) return; { float sa=sandAt(p),gr=sa>0.?greenAt(p):0.; if(h.x<sa*(1.-gr*.93)*1.02) return; if(gr>0.) s=Sod(0.,1.,0.,0.,0.); }");
swap("vec3 c=bladeCol(p,s); c*=.72+h.x*.6;", "vec3 c=bladeCol(p,s); if(p.y>520.) c=mix(c,mix(vec3(.13,.24,.03),vec3(.3,.31,.05),h2.y),greenAt(p)); c*=.72+h.x*.6;");
const RED = `
 float sd=sandAt(vP.xz); vec3 rg=vec3(0.); if(sd>0.||(vP.z>560.&&vP.y<-5.)){ vec2 p=vP.xz; float w1=vn(p*.021+4.),w2=vn(p*.0047+9.),w3=vn(p*.13);
  // Blown sand: rose and gold by the acre, ripples across the wind, and darker where it is trodden down.
  vec3 sand=mix(vec3(.66,.235,.085),vec3(.84,.41,.165),smoothstep(.25,.8,w1*.55+w2*.6)); sand=mix(sand,vec3(.6,.17,.115),smoothstep(.5,.8,w2)*.7); sand*=.86+.2*w3+.1*(b.z-.5);
  float slope=1.-N.y; sand=mix(sand,sand*vec3(1.1,1.02,.86),smoothstep(.02,.16,slope));
  float fine=smoothstep(190.,40.,d)*sd,mid=smoothstep(900.,200.,d)*sd; vec2 wd=normalize(uWind),k=wd*1.75+vec2(.22,-.31)*(w1-.5),k2=wd*.29; float ph=dot(p,k)+(vn(p*.09)-.5)*9.+(vn(p*.32)-.5)*2.2,p2=dot(p,k2)+(vn(p*.028+7.)-.5)*13.; float amp=(.45+.75*smoothstep(.35,.7,vn(p*.037+2.)))*(1.-s.way*.75);
  vec3 S0=N; S0.xz=mix(S0.xz,S0.xz*.6,sd); S0.xz-=k*cos(ph)*.115*amp*fine*(1.+.35*sin(ph)); S0.xz-=wd*cos(p2)*.085*mid*(1.-s.way*.6); sand*=1.+(.09*sin(ph)*amp*fine)+.05*sin(p2)*mid;
  sand=mix(sand,sand*vec3(.66,.6,.62),s.way*.8); float gr=greenAt(p); sand=mix(sand,mix(vec3(.085,.075,.03),vec3(.12,.19,.035),tuft),gr*.95); sand=mix(sand,vec3(.22,.115,.05),smoothstep(0.,.45,s.water)*(1.-smoothstep(.45,.7,s.water)));
  // Rock, wherever it is too steep for sand to lie: beds of red, rust, plum and cream, each with its own hardness.
  float yy=vP.y+(fb(p*.017)-.5)*16.+(vn(p*.2)-.5)*2.2,bd=yy*.115,i0=floor(bd),f0=fract(bd); float r0=h11(i0+31.),r1=h11(i0+32.); vec3 A=mix(vec3(.4,.105,.045),vec3(.66,.3,.11),r0),B=mix(vec3(.4,.105,.045),vec3(.66,.3,.11),r1); if(r0>.8) A=vec3(.78,.55,.33); if(r1>.8) B=vec3(.78,.55,.33); if(r0<.16) A=vec3(.21,.075,.095); if(r1<.16) B=vec3(.21,.075,.095);
  vec3 rock=mix(A,B,smoothstep(.72,1.,f0))*(.62+.62*a.z)*(.8+.4*vn(vec2(yy*1.3,w3*4.))); float steep=smoothstep(.8,.62,N.y+(b.z-.5)*.16)*smoothstep(560.,640.,vP.z+vP.y*-.8); vec3 R0=N; R0.y+=(f0<.72?-.32:.75)*steep*smoothstep(700.,150.,d); R0=normalize(R0);
  sand=mix(sand,sand*vec3(.5,.42,.5),smoothstep(-20.,-105.,vP.y)); al=mix(al,sand,max(sd,smoothstep(-8.,-20.,vP.y))); al=mix(al,rock,steep); N=normalize(mix(N,S0,sd)); N=normalize(mix(N,R0,steep));
  // The devil's mouth: sand that has been struck so often that it has run together, black and shining, with the fire showing where it has cracked; and all of it going down toward the middle.
  if(uHeat.z>0.){ vec2 m=p-vec2(50.,2625.); float r=length(m); if(r<235.){ float an=atan(m.y,m.x),wob=(vn(p*.035+3.)-.5)*52.+(vn(p*.16)-.5)*15.,bl=smoothstep(172.,128.,r+wob)*sd;
   vec2 q=vec2(an*4.775,log(max(r,3.))*4.4),qw=q+(vec2(vn(p*.12),vn(p*.12+31.))-.5)*.9; vec2 c0=floor(qw),f1=fract(qw); float d1=9.,d2=9.,id2=0.; for(int j=-1;j<2;j++) for(int i=-1;i<2;i++){ vec2 o=vec2(float(i),float(j)),cc=c0+o; cc.x=mod(cc.x+30.,30.); vec2 e=o+.15+.7*vec2(h12(cc+1.7),h12(cc+9.1))-f1; float l=dot(e,e); if(l<d1){ d2=d1; d1=l; id2=h12(cc+5.); } else if(l<d2) d2=l; }
   float ed=sqrt(d2)-sqrt(d1),wide=mix(.05,.13,smoothstep(150.,30.,r))*(.45+1.1*vn(p*.11+17.)),far2=d*d*.0052/(max(r,8.)*max(uEye.y-vP.y,4.)),wd2=max(wide,far2),cr=smoothstep(wd2,0.,ed)*min(1.,.25+wide/wd2)*mix(smoothstep(.3,.6,vn(p*.043+2.)+.12),1.,smoothstep(95.,25.,r)),crust=.5+.5*id2; vec3 gl=mix(vec3(.028,.012,.024),vec3(.1,.028,.035),crust*b.z); gl=mix(gl,vec3(.3,.09,.045),smoothstep(.62,.9,vn(p*.09+8.))*.5); al=mix(al,gl,bl*.94); burnt=bl;
   N=normalize(mix(N,normalize(vec3((id2-.5)*.3+(a.z-.5)*.35,1.,(h11(id2*91.)-.5)*.3+(b.z-.5)*.3)),bl*.75)); float beat=.62+.38*sin(uT*1.1-r*.045+id2*2.),hot=smoothstep(170.,20.,r); rg+=vec3(4.6,.78,.06)*bl*uHeat.z*(cr*cr*(.35+1.3*hot)*beat+exp(-ed*7.)*.055*hot)+vec3(5.5,1.6,.2)*uHeat.z*bl*pow(cr,6.)*hot*beat; } }
  // Rings: a hot line where something is coming down, filling as it comes; then a black place with the fire still in the cracks of it.
  if(uHeat.x>0.) for(int i=0;i<10;i++){ vec4 r=uRing[i]; if(r.w<=0.) continue; float q=length(p-r.xy)/r.z; if(q>1.7) continue; float n=vn(p*.45+vec2(uT*.8,0.)),n2=vn(p*1.7-uT*.7);
   if(r.w<=1.){ float ln=exp(-pow((q-1.)*r.z*.62,2.)),in1=smoothstep(r.w+.03,r.w-.05,q); al*=1.-.55*in1; rg+=vec3(2.6,.42,.035)*(ln*(1.1+.9*n2)*(.55+.45*sin(uT*14.))*1.3+in1*(.05+.5*pow(n,3.))+exp(-pow((q-r.w)*r.z*.3,2.))*step(q,1.)*.35); }
   else { float k3=2.-r.w,bl=smoothstep(1.2,.72,q+(n-.5)*.4); al*=1.-.86*bl; float cr=(1.-smoothstep(.0,.16,abs(vn(p*.4+(vn(p*1.3)-.5)*.9+3.)-.5)))*smoothstep(.3,.62,vn(p*.17+9.)*.7+vn(p*.9)*.35); rg+=vec3(4.2,.8,.07)*bl*k3*(cr*cr*(.45+.9*n2)+.12*n); } } }
`;
swap("al=mix(al,vec3(.6,.665,.77)*(.86+.28*b.z),sn); float ro=.94", `al=mix(al,vec3(.6,.665,.77)*(.86+.28*b.z),sn);${RED} float ro=mix(mix(.94,.78,sd),.3,burnt)`);
swap("ao=mix(ao,1.,sn);", "ao=mix(ao,1.,max(sn,sd*(1.-steepOf))); tr*=1.-sd;"); swap("float sd=sandAt(vP.xz); vec3 rg=vec3(0.);", "float sd=sandAt(vP.xz),steepOf=0.,burnt=0.; vec3 rg=vec3(0.);"); swap("vec3 R0=N; R0.y+=", "steepOf=steep; vec3 R0=N; R0.y+="); swap("vec3 em=vec3(0.); if(s.ley>0.)", "vec3 em=rg; if(s.ley>0.)");
// Stones lie red in it, and there is nothing white on them.
swap("al=mix(al,vec3(.6,.665,.77),smoothstep(.5,.78,", "{ float sa=sandAt(vP.xz); al*=mix(vec3(1.),vec3(1.5,.62,.36),sa); } al=mix(al,vec3(.6,.665,.77),(1.-sandAt(vP.xz))*smoothstep(.5,.78,"); swap("al=mix(al,vec3(.6,.665,.77),smoothstep(.55,.85,", "al=mix(al,vec3(.6,.665,.77),(1.-sandAt(vP.xz))*smoothstep(.55,.85,");
// What is only found in the desert is drawn by itself. In with the rest, it made every tree and stone on the moor three times as slow to draw.
WL.glsl.DUNE_F = WL.glsl.MESH_F; WL.glsl.ALL.dune = [WL.glsl.MESH_V, WL.glsl.DUNE_F];
// Bone that has lain out for longer than there have been people, and glass that was sand.
swap("else if(id==15){ em=vC.rgb*vM.z*7.*uGlow*", `else if(id==21){ mat3 F=frame(N,vP,vU); vec4 a=texture(uDet,vec3(vU*vec2(.31,.11),1.)); vec4 b=tri(0.,vP*.21,N,.4); N=normalize(F*vec3((.5-a.xy)*1.1,1.)); float cr=smoothstep(.42,.2,a.z),pt=smoothstep(.55,.95,vn3(vP*2.6)*.6+vn3(vP*.5)*.5); al*=.72+.42*a.z+.2*b.z; al=mix(al,vec3(.13,.07,.04),cr*.6); al*=1.-.4*pt; al=mix(al,vec3(.7,.33,.14),smoothstep(.35,.9,N.y+(b.z-.5)*.8)*.35); ao*=mix(.6,1.,a.z); tr=.12; }
 else if(id==23){ float w1=vn(vP.xz*.021+4.),w2=vn(vP.xz*.0047+9.); vec3 sand=mix(vec3(.66,.235,.085),vec3(.84,.41,.165),smoothstep(.25,.8,w1*.55+w2*.6)); sand=mix(sand,vec3(.6,.17,.115),smoothstep(.5,.8,w2)*.7); float g1=vn3(vP*.9),g2=vn3(vP*2.7); al=sand*(.72+.24*g1+.16*g2)*mix(.8,1.,smoothstep(.2,.8,N.y)); N=normalize(N+vec3(g1-.5,0.,g2-.5)*.5+vec3(cos(dot(vP.xz,vec2(1.6,.5))+g1*4.),0.,0.)*.09); ro=.85; ao=1.; if(uHeat.z>0.){ float k=smoothstep(172.,118.,length(vP.xz-vec2(50.,2625.))); if(k>0.){ al=mix(al,mix(vec3(.03,.014,.024),vec3(.13,.036,.03),g1),k); ro=mix(ro,.34,k); float c1=1.-smoothstep(.0,.07,abs(vn3(vP*.55+7.)-.5)); em+=vec3(4.2,.72,.06)*uHeat.z*k*c1*c1*(.3+.7*g2); } } }
 else if(id==25){ // Gold that has been beaten thin: hammer marks, and dark where nobody has rubbed it.
  vec3 k=vP*2.3; float h0=vn3(k),h1=vn3(k*2.7+4.); vec2 e=vec2(.22,0.); N=normalize(N-vec3(vn3(k+e.xyy)-h0,vn3(k+e.yxy)-h0,vn3(k+e.yyx)-h0)*.62*smoothstep(260.,40.,dist)); float old=smoothstep(.05,.5,1.-ao)*.85+smoothstep(.62,.85,vn3(vP*.7+9.))*.22; al=mix(al*(.86+.3*h1),vec3(.2,.07,.03),old); me=mix(1.,.5,old); ro=mix(.2,.36,h1)+old*.3; }
 else if(id==24){ // The temple: courses of cut stone, the colour of honey, with what is left of the paint. vM.z: none, plain stone; a quarter, a drum of a pillar; a half, painted; one, carved as well.
  vec2 u=vU; float drum=step(.2,vM.z)*step(vM.z,.3),ch=drum>0.?13.:6.5,r=floor(u.y/ch),bw=11.+6.*h11(r+3.),x=u.x/bw+h11(r*1.7)*3.; vec2 f=vec2(fract(x)*bw,fract(u.y/ch)*ch),e=min(f,vec2(bw,ch)-f); float ed=drum>0.?e.y:min(e.x,e.y),px=max(fwidth(u.x),fwidth(u.y)),fade=smoothstep(2.6,.5,px),q=h12(vec2(floor(x),r)+vI.x),wall=smoothstep(.8,.55,abs(N.y));
  mat3 F=frame(N,vP,vU); vec4 a=tri(0.,vP*.055,N,.7),b=tri(0.,vP*.21,N,.35); float bed=vn(vec2(u.x*.02+q*9.,vP.y*2.1+a.z)),wear=smoothstep(.36,.62,vn(u*.085+5.)*.55+vn(u*.43+1.)*.3+b.z*.2);
  vec3 stone=mix(vec3(.62,.36,.16),vec3(.86,.6,.33),q*.6+a.z*.5); stone=mix(stone,vec3(.6,.27,.15),smoothstep(.55,.85,vn(vP.xz*.03+vP.y*.05))*.55); vec3 paint=vC.rgb; float cut=0.;
  if(vM.z>.8&&fade>0.){ vec2 g=u/7.6; float h0=glyph(g),hx=glyph(g+vec2(.03,0.)),hy=glyph(g+vec2(0.,.03)); cut=h0*fade; N=normalize(F*vec3((hx-h0)*1.5*fade,(hy-h0)*1.5*fade,1.)); }
  float keep=vM.z>.4?mix(1.,.12,wear*(1.-cut*.75)):0.; if(vM.z>.8) keep*=mix(.72,1.,cut); vec3 c=mix(stone,paint*(.8+.5*b.z),keep); c*=mix(1.,.8+.4*q,wall*fade)*mix(1.,mix(.4,1.,smoothstep(.05,.6,ed)),wall*fade*(1.-cut))*(.72+.4*a.z+.16*bed); c*=1.-.45*cut*(1.-keep*.5);
  c=mix(c,vec3(.3,.12,.06),smoothstep(.6,.8,vn(vec2(u.x*.35,vP.y*.06)))*wall*.3); float w1=vn(vP.xz*.021+4.); vec3 sand=mix(vec3(.66,.235,.085),vec3(.84,.41,.165),w1)*(.8+.3*b.z); c=mix(c,sand,smoothstep(.5,.92,N.y+(a.z-.5)*.7+(vn(vP.xz*.16)-.5)*.6)*.9); c=mix(c,sand,smoothstep(7.,-1.,vP.y+(a.z-.5)*6.)*.6*wall);
  al=c; ro=mix(.82,.6,keep); ao*=mix(1.,.55,cut)*mix(1.,a.z*.5+.6,.6); tr=0.; }
 else if(id==22){ ro=mix(.1,.6,smoothstep(50.,260.,dist)); al*=mix(1.,.5,smoothstep(50.,260.,dist)); float fr=pow(1.-max(dot(N,V),0.),3.); vec3 R=reflect(-V,N); em+=dot(air(normalize(vec3(R.x,abs(R.y)*.4+.05,R.z))),vec3(.4))*vec3(.75,.42,.5)*(.02+.5*fr*smoothstep(500.,60.,dist))+vec3(.5,.06,.2)*pow(max(dot(-V,uSunDir),0.),4.)*.5; }
 else if(id==15){ em=vC.rgb*vM.z*7.*uGlow*`, 1, ["MESH_F"]);
// The sky over it: long rags of dust, lit from under, that close up and go dark red when the storm comes.
swap("c=mix(c*vec3(.72,.85,1.),mix(hiC,loC,thick),body*.94); c+=vec3(1.,.9,.7)*pow(s,22.)*.55*(1.-thick);", `if(uHeat.x>0.){ vec3 hiH=mix(vec3(1.25,.72,.42),vec3(1.9,1.25,.7),pow(s,5.)*.8),loH=mix(vec3(.5,.27,.24),vec3(.045,.02,.055),uHeat.y); hiH=mix(hiH,mix(vec3(.2,.075,.15),vec3(1.05,.3,.1),smoothstep(.34,.0,d.y)),uHeat.y*.92); hiC=mix(hiC,hiH,uHeat.x); loC=mix(loC,loH,uHeat.x); body*=mix(1.,mix(.5,1.,uHeat.y),uHeat.x); }
  c=mix(c*mix(vec3(.72,.85,1.),vec3(1.),uHeat.x),mix(hiC,loC,thick),body*.94); c+=vec3(1.,.9,.7)*pow(s,22.)*.55*(1.-thick)*(1.-uHeat.y*.9);`);
// The mountains to the south of it have never had snow on them.
swap("return c*(1.-m.a)+m.rgb; }", "{ float k=uHeat.x*max(smoothstep(-.55,.35,d.z)*.92,uHeat.y*.75); float l=dot(m.rgb,vec3(.3,.5,.2)); vec3 hz=air(normalize(vec3(d.x,.05,d.z)))*m.a; m.rgb=mix(m.rgb,mix(mix(vec3(.5,.2,.19),vec3(1.05,.6,.4),smoothstep(.1,.75,l))*(.35+l*.9)*mix(vec3(1.),vec3(.42,.2,.27),uHeat.y)*m.a,hz,mix(.62,.26,smoothstep(0.,.2,d.y))),k); } return c*(1.-m.a)+m.rgb; }");
// Flakes give way one by one to sand, which comes flat along the ground in streaks.
swap("k=vec4(vec3(.75,.84,.95)*.8,1.)*smoothstep(3.,9.,length(p-uEye)); }", `k=vec4(vec3(.75,.84,.95)*.8,1.)*smoothstep(3.,9.,length(p-uEye));
  float sa=p.z<430.?0.:smoothstep(430.,650.,p.z); if(h11(i*5.7+3.)<sa){ vec3 bb=vec3(220.,60.,220.); p=r*bb; float sp=30.+r.z*34.; p.xz+=uWind/length(uWind)*uT*sp; p.y+=sin(uT*(.7+r.x)+i)*3.; p=uEye+(fract((p-uEye)/bb)-.5)*bb; s=.045+r.z*.05; vJ=1.; float on=step(h11(i*2.9+1.),.3+.7*uHeat.y); k=vec4(mix(vec3(1.1,.62,.27),vec3(.75,.3,.16),uHeat.y)*(.34+.16*uHeat.y)*on,1.)*smoothstep(4.,14.,length(p-uEye)); } }`);
swap("p+=(R*q.x+U*q.y)*s*2.2;", "if(vJ>0.){ vec3 w=normalize(vec3(uWind.x,0.,uWind.y)); vec3 a=normalize(w-F*dot(w,F)+R*.001),c3=cross(a,F); p+=(a*q.x*(7.+uHeat.y*5.)+c3*q.y)*s*2.2; } else p+=(R*q.x+U*q.y)*s*2.2;");
swap("vec3 p; float s; vec4 k; float life;", "vec3 p; float s; vec4 k; float life; float vJ=0.;");
// What falls burning has a yellow heart to it, and lightning a white one.
swap("vec3(.7,.92,1.)*exp(-a*a*210.)*7.", "(uTint.b<.12?vec3(1.,.66,.26):vec3(.7,.92,1.))*exp(-a*a*210.)*7.");
// And the film: the north is kept rather grey, and this is not.
swap("c=mix(vec3(l),c,.8); c*=mix(vec3(.93,1.,1.09),vec3(1.05,1.01,.95),smoothstep(.1,.8,l));", "c=mix(vec3(l),c,mix(.8,1.04,uHeat.x)); c*=mix(mix(vec3(.93,1.,1.09),vec3(1.05,1.01,.95),smoothstep(.1,.8,l)),mix(vec3(1.02,.97,1.07),vec3(1.04,1.,.95),smoothstep(.05,.7,l)),uHeat.x);");
swap("uniform float uExp,uT,uNight,uFocus;", "uniform float uExp,uT,uNight,uFocus; uniform vec4 uHeat;");
})();
