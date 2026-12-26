// The burnt land's own colours, east of the river of fire: what the mire has in bog.js, done again in black. Ash where the
// moor has grass, fireweed where it has heather, no snow at all, cracks with light in them, and what was water is alight.
// Load it after bog.js.
"use strict";
(() => {
const swap = (from, to, must = 1) => { let n = 0; for (const k in WL.glsl) if (typeof WL.glsl[k] === "string" && WL.glsl[k].includes(from)) { WL.glsl[k] = WL.glsl[k].replace(from, () => to); n++; } for (const k in WL.glsl.ALL) WL.glsl.ALL[k] = WL.glsl.ALL[k].map((x) => (typeof x === "string" ? x.replace(from, () => to) : x)); if (n < must) { window.FAILED = "patch did not fit: " + from.slice(0, 60); console.log("FAILED", window.FAILED); } };
/** How far into it a place is: it comes on over the width of the fire. */
swap("float snowAt(vec2 p){ float th=", "float cind(vec2 p){ return p.x<1960.?0.:smoothstep(1990.,2170.,p.x+(vn(p*.013+3.)-.5)*110.)*smoothstep(560.,380.,p.y)*smoothstep(-2950.,-2750.,p.y); }\nfloat snowAt(vec2 p){ float th=", 3);
swap("(1.-mirk(p)*.93)*", "(1.-mirk(p)*.93)*(1.-cind(p))*", 3);
swap("mk*.88); return g; }", "mk*.88); float ci=cind(p); if(ci>0.) g=mix(g,mix(vec3(.02,.017,.02),vec3(.4,.085,.012),smoothstep(.55,.74,vn(p*.017+8.)))*(.45+b*.8),ci*.96); return g; }", 3);
// The ground: ash over cinders, paler where it has drifted, and in places not out yet.
swap("al=mix(al,earth*mix(.8,.5,mk),s.way); float sn=", "float ci=cind(vP.xz); if(ci>0.){ float dr=smoothstep(.5,.78,vn(vP.xz*.027+5.)*.65+vn(vP.xz*.16)*.35); al=mix(al,mix(mix(vec3(.014,.012,.015),vec3(.055,.043,.046),b.z),vec3(.2,.175,.18)*(.6+t*.7),dr*.75)*(.5+tuft),ci*.94); } al=mix(al,earth*mix(.8,.5,mk)*mix(vec3(1.),vec3(.5,.4,.42),ci),s.way); float sn=");
swap("vec3 em=rg; if(s.ley>0.)", "vec3 em=rg; if(ci>0.&&d<900.){ vec2 q=vP.xz+(vec2(vn(vP.xz*.09),vn(vP.xz*.09+7.))-.5)*16.; float r=min(abs(vn(q*.055)-.5),abs(vn(q*.055+31.)-.5)*1.25),on=smoothstep(.56,.74,vn(vP.xz*.011+2.))*(1.-smoothstep(.15,.5,s.way)),br=.65+.35*sin(uT*.8+vP.x*.05+vP.z*.03); em+=ci*(on*br*(vec3(2.6,.5,.05)*smoothstep(.02,.004,r)+vec3(.5,.06,.004)*smoothstep(.085,.0,r))+vec3(1.1,.17,.012)*smoothstep(.02,.4,s.water)); } if(s.ley>0.)");
// The fire itself: slow, bright where it has opened, and with a black skin on the rest of it.
swap("if(mk>0.){ w=mix(w,w*vec3(.5,.92,.84)", "if(vP.x>1960.&&vP.z<300.){ vec2 q=vP.xz*.03; q+=vec2(vn(q*1.6+uT*.03),vn(q*1.6+9.-uT*.024))*1.7+vec2(uT*.006,uT*.03); float n=vn(q*1.2)*.58+vn(q*2.9)*.27+vn(q*7.3)*.15,sk=smoothstep(.485,.56,n),hot=.55+.75*vn(q*4.+uT*.15); w=mix(vec3(3.1,.52,.035)*hot+vec3(1.3,.62,.12)*smoothstep(.36,.26,n),vec3(.022,.012,.013)+vec3(.55,.05,.004)*smoothstep(.62,.5,n),sk)+vec3(3.4,.75,.07)*exp(-pow((vn(q*3.4+3.)-.5)/.018,2.))*sk*.7; } if(mk>0.){ w=mix(w,w*vec3(.5,.92,.84)");
// The cloud over it has the fire on the under side, and the snow on the mountains beyond has it too.
swap("c=mix(c*mix(vec3(.72,.85,1.),vec3(1.),uHeat.x),mix(hiC,loC,thick),body*.94);", "float hz=uEye.x>9999.?0.:smoothstep(1880.,2300.,uEye.x)*smoothstep(560.,380.,uEye.z); if(hz>0.){ float lo=smoothstep(.75,.0,d.y); hiC=mix(hiC,mix(vec3(.55,.2,.3),vec3(1.75,.62,.2),lo*lo),hz); loC=mix(loC,mix(vec3(.13,.07,.14),vec3(.42,.1,.07),lo),hz); } c=mix(c*mix(vec3(.72,.85,1.),vec3(1.),max(uHeat.x,hz)),mix(hiC,loC,thick),body*.94);");
swap("return c*(1.-m.a)+m.rgb; }", "float hz=uEye.x>9999.?0.:smoothstep(1880.,2300.,uEye.x)*smoothstep(560.,380.,uEye.z); return c*(1.-m.a)+m.rgb*mix(vec3(1.),mix(vec3(1.25,.42,.24),vec3(.95,.5,.52),smoothstep(.02,.2,d.y)),hz); }");
// Fireweed, that comes up after a fire before anything else will; and black boughs, and bare stones.
swap("if(id==11&&vP.x<-1560.)", "if(id==11&&vP.x>1960.){ float ci=cind(vP.xz),l=dot(al,vec3(.3,.6,.1)),fl=smoothstep(0.,.05,al.b-al.g); al=mix(al,mix(vec3(.17,.045,.02),mix(vec3(.62,.022,.13),vec3(.46,.035,.36),smoothstep(.35,.65,vn(vP.xz*.045+2.))),fl)*(.35+l*5.),ci); }\n if(id==11&&vP.x<-1560.)");
swap("(1.-mirk(vP.xz))*smoothstep(.5,.78,", "(1.-mirk(vP.xz))*(1.-cind(vP.xz))*smoothstep(.5,.78,"); swap("(1.-mirk(vP.xz))*smoothstep(.55,.85,", "(1.-mirk(vP.xz))*(1.-cind(vP.xz))*smoothstep(.55,.85,");
// No grass comes up through the floor of the burnt fort (fort.js), which is where the game has it.
swap("if(s.water>.3||h2.y<s.way*1.15-.12) return;", "if(s.water>.3||h2.y<s.way*1.15-.12) return; if(p.x>3140.&&p.x<3480.&&abs(p.y+2085.)<143.) return;");
})();
