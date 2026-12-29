// Calcula a luz de um ambiente (cena.mjs) na placa de vídeo: uma camada por grupo de luz (sol, céu, sanca, abajur, banco), em números
// (float32), para depois acender e apagar sem calcular de novo. Mais a cor e o relevo de cada ponto, que o revelar.py usa para tirar o ruído.
// Uso: AMBIENTE=sala|jantar|suite node scripts/ambiente/tracar.mjs <pasta> <camera> [escala] [amostras] [grupos por vírgula ou "todos"]
import { mkdirSync, writeFileSync } from "node:fs"; import { join } from "node:path";
import { chromium } from "playwright";
import { CAMERAS, GRUPOS, luzes, objetos, SOL } from "./cena.mjs";
const [pasta, camera, esc = "1", am = "64", so = "todos"] = process.argv.slice(2), K = CAMERAS[camera], W = Math.round(K.w * esc), H = Math.round(K.h * esc), N = +am; mkdirSync(pasta, { recursive: true });
const nos = []; function arvore(l) { const min = [0, 1, 2].map((k) => Math.min(...l.map((o) => o.min[k]))), max = [0, 1, 2].map((k) => Math.max(...l.map((o) => o.max[k]))), no = { min, max, obj: -1, pulo: 0 }; nos.push(no);
  if (l.length === 1) no.obj = objetos.indexOf(l[0]); else { const meio = (o, k) => o.min[k] + o.max[k], eixo = [0, 1, 2].map((k) => [Math.max(...l.map((o) => meio(o, k))) - Math.min(...l.map((o) => meio(o, k))), k]).sort((x, y) => y[0] - x[0])[0][1], s = [...l].sort((x, y) => meio(x, eixo) - meio(y, eixo)), m = s.length >> 1; arvore(s.slice(0, m)); arvore(s.slice(m)); } no.pulo = nos.length; }
const vol = (o) => Math.max(...[0, 1, 2].map((k) => o.max[k] - o.min[k])); for (const o of objetos.filter((o) => vol(o) > 2.7)) arvore([o]); arvore(objetos.filter((o) => vol(o) <= 2.7));
console.log("objetos", objetos.length, "nos", nos.length);
const norm = (a) => { const l = Math.hypot(...a); return a.map((v) => v / l); }, cruz = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const frente = norm(K.alvo.map((v, i) => v - K.olho[i])), lado = norm(cruz(frente, [0, 1, 0])), cima = cruz(lado, frente), tan = Math.tan((K.campo / 2) * Math.PI / 180);
const FRAG = `#version 300 es
precision highp float; precision highp int; precision highp sampler2D;
uniform sampler2D uObj,uCx,uLz; uniform int uNC,uNL,uG,uQ,uModo; uniform vec2 uRes; uniform vec3 uO,uF,uL,uU,uSol; uniform float uTan,uFoco,uAbre,uSobe; out vec4 sai;
uint s; uint pcg(){ s=s*747796405u+2891336453u; uint w=((s>>((s>>28u)+4u))^s)*277803737u; return (w>>22u)^w; } float r(){ return float(pcg())/4294967296.0; }
float hash(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
float ruido(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*f*(f*(f*6.-15.)+10.); return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y); }
float fbm(vec2 p){ float a=.5,v=0.; for(int i=0;i<5;i++){ v+=a*ruido(p); p=mat2(1.6,1.2,-1.2,1.6)*p+7.; a*=.5; } return v; }
vec4 O(int i,int l){ return texelFetch(uObj,ivec2(i%1024,(i/1024)*7+l),0); }
vec4 X(int i,int l){ return texelFetch(uCx,ivec2(i%1024,(i/1024)*2+l),0); }
vec2 cx(vec3 o,vec3 inv,vec3 a,vec3 b){ vec3 t0=(a-o)*inv,t1=(b-o)*inv; vec3 n=min(t0,t1),f=max(t0,t1); return vec2(max(max(n.x,n.y),n.z),min(min(f.x,f.y),f.z)); }
float haste(vec3 ro,vec3 rd,vec3 pa,vec3 pb,float ra){ vec3 ba=pb-pa,oa=ro-pa; float baba=dot(ba,ba),bard=dot(ba,rd),baoa=dot(ba,oa),rdoa=dot(rd,oa),oaoa=dot(oa,oa); float a=baba-bard*bard,b=baba*rdoa-baoa*bard,c=baba*oaoa-baoa*baoa-ra*ra*baba,h=b*b-a*c;
  if(h>=0.){ float t=(-b-sqrt(h))/a,y=baoa+t*bard; if(y>0.&&y<baba) return t; vec3 oc=y<=0.?oa:ro-pb; b=dot(rd,oc); c=dot(oc,oc)-ra*ra; h=b*b-c; if(h>0.) return -b-sqrt(h); } return -1.; }
float macio(vec3 ro,vec3 rd,vec3 size,float rad,float t0,float t1){ // caixa de cantos redondos por passos, dentro da caixa que a envolve
  float t=max(t0,0.); for(int i=0;i<26;i++){ vec3 p=ro+rd*t,q=abs(p)-(size-rad); float d=length(max(q,0.))+min(max(q.x,max(q.y,q.z)),0.)-rad; if(d<1.5e-4) return t; t+=d; if(t>t1) return -1.; } return -1.; }
float bate(vec3 o,vec3 d,float lim,out int id,out vec3 n){ id=-1; n=vec3(0.); float perto=lim; vec3 inv=1./d; int i=0;
  for(int k=0;k<2600;k++){ if(i>=uNC) break; vec4 a=X(i,0),b=X(i,1); vec2 t=cx(o,inv,a.xyz,b.xyz);
    if(t.y>=max(t.x,0.)&&t.x<perto){ i++; int q0=int(b.w);
      if(q0>=0){ vec4 m=O(q0,0); float u=1e9; vec3 no=vec3(0.); vec3 c=(a.xyz+b.xyz)*.5,h=(b.xyz-a.xyz)*.5;
        if(m.w<.5){ if(t.x>1e-5){ u=t.x; vec3 z=(o+d*u-c)/h,k2=abs(z); float mx=max(k2.x,max(k2.y,k2.z)); no=mx==k2.x?vec3(sign(z.x),0.,0.):mx==k2.y?vec3(0.,sign(z.y),0.):vec3(0.,0.,sign(z.z)); } }
        else if(m.w<2.5){ vec3 p=(o-c)/h,q=d/h; bool es=m.w<1.5; vec3 fl=es?vec3(1.):vec3(1.,0.,1.); float A=dot(q*fl,q),B=dot(p*fl,q),C=dot(p*fl,p)-1.,D=B*B-A*C;
          if(D>=0.){ float v=(-B-sqrt(D))/A; vec3 z=p+q*v; if(v>1e-5&&(es||abs(z.y)<=1.)){ u=v; no=normalize(z*fl/h); } else if(!es){ v=((q.y<0.?1.:-1.)-p.y)/q.y; z=p+q*v; if(v>1e-5&&dot(z.xz,z.xz)<=1.){ u=v; no=vec3(0.,q.y<0.?1.:-1.,0.); } } } }
        else if(m.w<3.5){ vec4 pa=O(q0,4),pb=O(q0,5); float v=haste(o,d,pa.xyz,pb.xyz,pa.w); if(v>1e-5){ u=v; vec3 z=o+d*v,ba=pb.xyz-pa.xyz; float y=clamp(dot(z-pa.xyz,ba)/dot(ba,ba),0.,1.); no=normalize(z-pa.xyz-ba*y); } }
        else { float rad=O(q0,4).w; float v=macio(o-c,d,h,rad,t.x,t.y); if(v>1e-5){ vec3 z=o+d*v-c; vec3 e=max(abs(z)-(h-rad),0.)*sign(z); u=v; if(dot(e,e)>1e-12) no=normalize(e); else { vec3 z2=z/h,k2=abs(z2); float mx=max(k2.x,max(k2.y,k2.z)); no=mx==k2.x?vec3(sign(z2.x),0.,0.):mx==k2.y?vec3(0.,sign(z2.y),0.):vec3(0.,0.,sign(z2.z)); } } }
        if(u<perto){ perto=u; id=q0; n=no; } } }
    else i=int(a.w); }
  return perto; }
vec2 plano(vec3 p,vec3 n){ vec3 a=abs(n); return a.x>a.y&&a.x>a.z?p.zy:a.y>a.z?p.xz:p.xy; }
vec3 pele(float tx,vec3 p,inout vec3 n,vec3 c){ vec2 q=plano(p,n);
  if(tx<.5) return c;
  if(tx<1.5){ float w=.19,k=floor(p.x/w),z=p.z+hash(vec2(k,3.))*2.3,j=floor(z/2.1),v=hash(vec2(k,j)); float veio=fbm(vec2(p.x*38.+v*40.,z*1.7)),v2=ruido(vec2(p.x*170.,z*5.)); vec3 b=c*(.86+.24*v)*(.8+.38*veio)*(.95+.1*v2); float f=min(fract(p.x/w),1.-fract(p.x/w))*w; float g=min(fract(z/2.1),1.-fract(z/2.1))*2.1; n=normalize(n+vec3((v-.5)*.006,0.,(v2-.5)*.012)); return b*(.35+.65*smoothstep(.0004,.0022,min(f,g))); }
  if(tx<2.5){ float e=.004; float f0=fbm(q*7.)+.35*fbm(q*46.),fx=fbm((q+vec2(e,0.))*7.)+.35*fbm((q+vec2(e,0.))*46.),fy=fbm((q+vec2(0.,e))*7.)+.35*fbm((q+vec2(0.,e))*46.); vec3 tz=abs(n.y)>.5?vec3(1.,0.,0.):vec3(0.,1.,0.),tx1=normalize(cross(tz,n)); n=normalize(n-(tx1*(fx-f0)+tz*(fy-f0))/e*.0022); return c*(.84+.32*fbm(q*vec2(1.3,1.1)+3.))*(.97+.06*fbm(q*14.)); }
  if(tx<3.5){ float w=fbm(vec2(q.x*5.,q.y*.5)); float v=fbm(vec2(q.x*26.+w*7.,q.y*.9)),f=ruido(vec2(q.x*240.,q.y*3.)); return c*(.55+.85*v)*(.9+.2*f); }
  if(tx<4.5){ float a=ruido(q*170.+p.z*60.),b=ruido(q*75.+p.y*40.); vec3 g=vec3(ruido(p.xy*150.+p.z*90.),ruido(p.yz*150.+p.x*90.),ruido(p.zx*150.+p.y*90.))-.5; n=normalize(n+g*.55); return c*(.8+.16*a+.12*b); }
  if(tx<5.5){ float w=fbm(p.xz*3.+p.y*2.),v=fbm(vec2((p.y+w*.05)*26.,(p.x+p.z)*1.4)); if(n.y>.6) v=fbm(vec2(p.x*1.6+w,p.z*15.+w*2.)); float f=smoothstep(.7,.8,ruido(vec2((p.x+p.z)*90.,p.y*230.))); return c*(.84+.32*v)*(1.-.16*f); }
  if(tx<6.5){ float a=ruido(vec2((p.x+p.z)*420.,p.y*9.)),b=ruido(vec2((p.x+p.z)*20.,p.y*520.)); return c*(.93+.05*a+.05*b); }
  if(tx<7.5){ vec3 g=vec3(ruido(p.xy*60.),ruido(p.yz*60.),ruido(p.zx*60.))-.5; n=normalize(n+g*.12); return c*(.86+.26*fbm(vec2(atan(p.z,p.x)*3.,p.y*22.)))*(1.-.35*step(.86,ruido(vec2((p.x-p.z)*260.,p.y*260.)))); }
  if(tx<8.5){ float a=ruido(vec2(q.x*30.,q.y*2600.)); n=normalize(n+vec3(0.,(a-.5)*.05,0.)); return c; }
  return c; }
vec3 fora(vec3 o,vec3 d){ // o que se ve pela janela: ceu claro e um muro de verde fora de foco
  float t=(-6.-o.x)/min(d.x,-1e-4); vec3 p=o+d*t; float a=fbm(p.zy*.9)+.5*fbm(p.zy*3.); float v=smoothstep(2.3+a*1.3,1.7+a*1.3,p.y); return mix(vec3(6.6,7.4,8.4)*1.15,vec3(1.5,1.9,1.05)*(.5+a),v); }
void main(){
  s=uint(gl_FragCoord.x)*1973u+uint(gl_FragCoord.y)*9277u+uint(uQ)*26699u+1u; pcg(); pcg();
  vec2 j=uModo==0?vec2(r()+r(),r()+r())*.75-.75+.5:vec2(r(),r()); vec2 u=((gl_FragCoord.xy-.5+j)/uRes*2.-1.); u.y-=uSobe; u*=vec2(1.,uRes.y/uRes.x)*uTan;
  vec3 o=uO,d=uF+uL*u.x+uU*u.y; if(uAbre>0.){ float a=r()*6.2831853,q=sqrt(r())*uAbre; vec3 alvo=o+d*uFoco; o+=(uL*cos(a)+uU*sin(a))*q; d=alvo-o; } d=normalize(d);
  vec3 L=vec3(0.),T=vec3(1.); bool som=false; vec3 gua=vec3(0.),prox=vec3(0.); float lim=1e8; int b=0; bool ve=true; bool sol=uG==0, ceu=uG==1;
  for(int k=0;k<15;k++){ int id; vec3 n; float t=bate(o,d,lim,id,n);
    if(som){ if(id<0) L+=gua; som=false; d=prox; lim=1e8; b++; if(b>6) break; float p=max(T.r,max(T.g,T.b)); if(b>2){ if(r()>p) break; T/=p; } }
    else { if(id<0){ if(uModo==1){ sai=vec4(1.,1.,1.,0.); return; } if(ve&&ceu) L+=T*fora(o,d); break; }
      vec4 M=O(id,1),c=O(id,2),e=O(id,3),K=O(id,6); vec3 p=o+d*t; vec3 ng=n; if(dot(n,d)>0.) n=-n; vec3 cor=pele(M.w,p,n,c.rgb);
      if(uModo==1){ sai=vec4(cor,1.); return; } if(uModo==2){ sai=vec4(n,t); return; }
      if(ve&&int(e.w)==uG) L+=T*e.rgb;
      bool metal=M.w>7.5&&M.w<8.5; float f=metal?.72:.04+.96*pow(1.-clamp(-dot(n,d),0.,1.),5.); if(K.x<.5) f=metal?.5:0.; if(!metal) f*=.75;
      float z=r()*6.2831853,w=r(); 
      if(r()<f){ vec3 h=normalize(vec3(r()+r()+r()-1.5,r()+r()+r()-1.5,r()+r()+r()-1.5)*K.y*.62+n); vec3 d2=reflect(d,h); if(dot(d2,ng)<=0.) d2=reflect(d,n); if(metal) T*=cor/max(max(cor.r,cor.g),cor.b)*.92; o=p+ng*2e-4; d=d2; ve=true; lim=1e8; b++; if(b>6) break; continue; }
      T*=cor; ve=false; vec3 ns=n,no=ng; if(M.w>5.5&&M.w<6.5&&r()<.46){ ns=-n; no=-ng; }
      o=p+no*2e-4; vec3 a=abs(ns.y)<.9?vec3(0.,1.,0.):vec3(1.,0.,0.),q1=normalize(cross(a,ns)),q2=cross(ns,q1); prox=normalize(q1*cos(z)*sqrt(w)+q2*sin(z)*sqrt(w)+ns*sqrt(1.-w));
      vec3 q=vec3(0.); gua=vec3(0.); lim=1e8;
      if(sol){ q=normalize(normalize(uSol)+(vec3(r(),r(),r())-.5)*.022); gua=T*vec3(1.,.82,.6)*15.*max(dot(ns,q),0.); if(gua.r>1e-5&&q.x<-1e-3){ float tj=(-.0-o.x)/q.x; vec3 pj=o+q*tj; if(pj.y>2.62||pj.z<.7||pj.z>4.75||pj.y<0.) gua=vec3(0.); } }
      else if(uNL>0){ int l=min(int(r()*float(uNL)),uNL-1); vec3 C=texelFetch(uLz,ivec2(l,0),0).xyz,U=texelFetch(uLz,ivec2(l,1),0).xyz,V=texelFetch(uLz,ivec2(l,2),0).xyz,E=texelFetch(uLz,ivec2(l,3),0).xyz;
        float lu=length(U); vec3 ud=U/lu; float t0=dot(o-C,ud),hh=max(length(o-C-ud*t0),.02),g0=atan((-lu-t0)/hh),g1=atan((lu-t0)/hh),tu=t0+hh*tan(mix(g0,g1,r())),pes=(g1-g0)*(hh*hh+(tu-t0)*(tu-t0))/(hh*2.*lu); q=C+ud*tu+V*(r()*2.-1.)-o; float dd=dot(q,q),dl=sqrt(dd); q/=dl; vec3 A=cross(U,V); float area=4.*length(A); A=normalize(A); lim=dl-.003; gua=T*E*max(dot(ns,q),0.)*max(-dot(A,q),0.)*area/max(dd,.006)/3.14159*float(uNL)*pes; }
      if(gua.r+gua.g+gua.b>1e-5){ som=true; d=q; } else { d=prox; lim=1e8; b++; if(b>6) break; } } }
  L=min(L,vec3(9.)); if(any(isnan(L))) L=vec3(0.); sai=vec4(L,1.); }`;
const b = await chromium.launch({ channel: "msedge", args: ["--enable-gpu", "--ignore-gpu-blocklist", "--use-gl=angle", "--use-angle=vulkan", "--enable-features=Vulkan"] }), pag = await b.newPage();
pag.on("console", (m) => { if (!/Driver Message/.test(m.text())) console.log(m.text()); }); await pag.setContent("<canvas></canvas>");
const salvar = (n, b64) => writeFileSync(join(pasta, n), Buffer.from(b64, "base64"));
const tudo = [...(so.startsWith("+") ? [] : [["cor", 1, -1], ["nor", 2, -1]]), ...(so === "todos" ? GRUPOS : so.replace("+", "").split(",")).filter(Boolean).map((g) => [g, 0, GRUPOS.indexOf(g)])];
for (const [nome, modo, g] of tudo) { const ini = Date.now(), lz = luzes.filter((l) => l.grupo === g);
  salvar(nome + ".f32", await pag.evaluate(async ({ FRAG, W, H, N, g, modo, obj, cxs, lz, cam }) => {
    const q = (window.q ??= (() => { const c = document.querySelector("canvas"); c.width = W; c.height = H; const gl = c.getContext("webgl2", { antialias: false }); gl.getExtension("EXT_color_buffer_float"); gl.getExtension("EXT_float_blend");
      const sh = (t, src) => { const x = gl.createShader(t); gl.shaderSource(x, src); gl.compileShader(x); if (!gl.getShaderParameter(x, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(x)); return x; };
      const p = gl.createProgram(); gl.attachShader(p, sh(gl.VERTEX_SHADER, "#version 300 es\nvoid main(){ vec2 v=vec2(gl_VertexID==1?3:-1,gl_VertexID==2?3:-1); gl_Position=vec4(v,0,1); }")); gl.attachShader(p, sh(gl.FRAGMENT_SHADER, FRAG)); gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p)); gl.useProgram(p);
      const alvo = gl.createTexture(); gl.activeTexture(gl.TEXTURE5); gl.bindTexture(gl.TEXTURE_2D, alvo); gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA32F, W, H); const fb = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, fb); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, alvo, 0); gl.viewport(0, 0, W, H); return { gl, u: (n) => gl.getUniformLocation(p, n) }; })());
    const { gl, u } = q, tex = (un, nome2, linhas, n) => { const C = 1024, L = linhas.length, blocos = Math.max(1, Math.ceil(n / C)), w = un === 2 ? Math.max(n, 1) : C, d = new Float32Array(w * L * blocos * 4); linhas.forEach((l, i) => l.forEach((v, k) => d.set(v, ((Math.floor(k / w) * L + i) * w + (k % w)) * 4))); const t = gl.createTexture(); gl.activeTexture(gl.TEXTURE0 + un); gl.bindTexture(gl.TEXTURE_2D, t); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA32F, w, L * blocos, 0, gl.RGBA, gl.FLOAT, d); for (const k of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, k, gl.NEAREST); gl.uniform1i(u(nome2), un); };
    if (!q.pronto) { tex(0, "uObj", [obj.map((o) => [...o.min, o.tipo]), obj.map((o) => [...o.max, o.tex]), obj.map((o) => [...o.cor, 0]), obj.map((o) => [...o.brilho, o.grupo]), obj.map((o) => [...o.a, o.r]), obj.map((o) => [...o.b, 0]), obj.map((o) => [o.spec, o.rug, 0, 0])], obj.length); tex(1, "uCx", [cxs.map((c) => [...c.min, c.pulo]), cxs.map((c) => [...c.max, c.obj])], cxs.length); q.pronto = 1; }
    tex(2, "uLz", [lz.map((l) => [...l.c, 0]), lz.map((l) => [...l.u, 0]), lz.map((l) => [...l.v, 0]), lz.map((l) => [...l.cor, 0])], lz.length);
    gl.uniform1i(u("uNC"), cxs.length); gl.uniform1i(u("uNL"), lz.length); gl.uniform1i(u("uG"), g); gl.uniform1i(u("uModo"), modo); gl.uniform2f(u("uRes"), W, H); gl.uniform1f(u("uTan"), cam.tan); gl.uniform1f(u("uFoco"), cam.foco); gl.uniform1f(u("uAbre"), cam.abre); gl.uniform1f(u("uSobe"), cam.sobe);
    for (const [k, v] of Object.entries({ uO: cam.olho, uF: cam.frente, uL: cam.lado, uU: cam.cima, uSol: cam.sol })) gl.uniform3f(u(k), ...v);
    gl.disable(gl.SCISSOR_TEST); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); const um = new Float32Array(4), LAD = 100, n2 = modo ? 24 : N; gl.enable(gl.SCISSOR_TEST);
    for (let i = 0; i < n2; i++) { gl.uniform1i(u("uQ"), i + 1); let c = 0; for (let y = 0; y < H; y += LAD) for (let x = 0; x < W; x += LAD) { gl.scissor(x, y, LAD, LAD); gl.drawArrays(gl.TRIANGLES, 0, 3); if (++c % 6 === 0) gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.FLOAT, um); } gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.FLOAT, um); if (i % 2) await new Promise((ok) => setTimeout(ok, 0)); }
    const f = new Float32Array(W * H * 4); gl.readPixels(0, 0, W, H, gl.RGBA, gl.FLOAT, f); const C = modo === 2 ? 4 : 3, out = new Float32Array(W * H * C); for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) for (let k = 0; k < C; k++) out[((H - 1 - y) * W + x) * C + k] = f[(y * W + x) * 4 + k] / n2;
    const by = new Uint8Array(out.buffer); let s = ""; for (let i = 0; i < by.length; i += 32768) s += String.fromCharCode(...by.subarray(i, i + 32768)); return btoa(s);
  }, { FRAG, W, H, N, g, modo, obj: objetos, cxs: nos, lz, cam: { olho: K.olho, frente, lado, cima, tan, foco: K.foco ?? 1, abre: K.abre ?? 0, sobe: K.sobe ?? 0, sol: SOL } }));
  console.log(nome, ((Date.now() - ini) / 1000).toFixed(1) + "s"); }
writeFileSync(join(pasta, "medida.json"), JSON.stringify({ w: W, h: H })); await b.close();
