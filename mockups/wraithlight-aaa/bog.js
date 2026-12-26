// The mire's own colours, west of the river: what the desert has in heat.js, but far less of it. Rust and gold where
// the moor has heather, moss in the wet of it, hardly any snow, and dark water with weed on it. Load it after heat.js.
"use strict";
(() => {
const swap = (from, to, must = 1) => { let n = 0; for (const k in WL.glsl) if (typeof WL.glsl[k] === "string" && WL.glsl[k].includes(from)) { WL.glsl[k] = WL.glsl[k].replace(from, () => to); n++; } for (const k in WL.glsl.ALL) WL.glsl.ALL[k] = WL.glsl.ALL[k].map((x) => (typeof x === "string" ? x.replace(from, () => to) : x)); if (n < must) { window.FAILED = "patch did not fit: " + from.slice(0, 60); console.log("FAILED", window.FAILED); } };
/** How far into the mire a place is: it comes on over the width of the river. */
swap("float snowAt(vec2 p){ float th=", "float mirk(vec2 p){ return p.x>-1560.?0.:smoothstep(-1610.,-1770.,p.x+(vn(p*.013)-.5)*110.)*smoothstep(560.,380.,p.y); }\nfloat snowAt(vec2 p){ float th=", 3);
swap("return (1.-th)*", "return (1.-th)*(1.-mirk(p)*.93)*", 3);
swap("smoothstep(.38,.76,a*.65+b*.4)*.85); return g; }", "smoothstep(.38,.76,a*.65+b*.4)*.85); float mk=mirk(p); if(mk>0.) g=mix(g,mix(vec3(.34,.13,.018),vec3(.2,.235,.03),smoothstep(.36,.62,vn(p*.021+4.)))*(.7+b*.6),mk*.88); return g; }", 3);
// The ground, and the water that lies on it.
swap("al=mix(al,earth*.8,s.way); float sn=", "float mk=mirk(vP.xz); if(mk>0.){ float ms=smoothstep(.36,.62,vn(vP.xz*.021+4.)); vec3 bog=mix(mix(vec3(.21,.062,.012),vec3(.3,.15,.025),b.z),mix(vec3(.05,.085,.012),vec3(.12,.17,.022),b.z),ms); al=mix(al,bog*(.45+tuft*1.05),mk*.86); al=mix(al,vec3(.03,.019,.011),mk*smoothstep(0.,.45,s.water)); } al=mix(al,earth*mix(.8,.5,mk),s.way); float sn=");
swap("float sh=1.; o=vec4(mix(lit(vP,N,V,al,ro,0.,tr,ao,1.,gl_FragCoord.xy),w,s.water),1.); return; }", "if(mk>0.){ w=mix(w,w*vec3(.5,.92,.84)+vec3(.001,.012,.012),mk); float wd=smoothstep(.55,.63,vn(vP.xz*.034+9.)*.62+vn(vP.xz*.21)*.25+vn(vP.xz*1.3)*.13)*mk; if(wd>0.) w=mix(w,lit(vP,N,V,mix(vec3(.06,.13,.012),vec3(.17,.26,.03),vn(vP.xz*2.7)),.85,0.,.3,1.,1.,gl_FragCoord.xy),wd*.9); } float sh=1.; o=vec4(mix(lit(vP,N,V,al,ro,0.,tr,ao,1.,gl_FragCoord.xy),w,s.water),1.); return; }");
// What was heather is bog myrtle, red and gold; stones and boughs are wet and not white.
swap("if(id==11||dist>140.)", "if(id==11&&vP.x<-1560.){ float mk=mirk(vP.xz),l=dot(al,vec3(.3,.6,.1)),fl=smoothstep(0.,.05,al.b-al.g); vec3 c=mix(vec3(.17,.16,.025),mix(vec3(.5,.075,.02),vec3(.56,.3,.035),smoothstep(.35,.65,vn(vP.xz*.045+2.))),fl); al=mix(al,c*(.35+l*5.),mk); }\n if(id==11||dist>140.)");
swap("(1.-sandAt(vP.xz))*smoothstep(.5,.78,", "(1.-sandAt(vP.xz))*(1.-mirk(vP.xz))*smoothstep(.5,.78,"); swap("(1.-sandAt(vP.xz))*smoothstep(.55,.85,", "(1.-sandAt(vP.xz))*(1.-mirk(vP.xz))*smoothstep(.55,.85,");
})();
