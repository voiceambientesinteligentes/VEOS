// Calcula a planta 3D (cena.mjs) na placa de vídeo: uma camada de luz por ambiente, em números (float32), para depois misturar.
// Uso: node scripts/planta/tracar.mjs <pasta> [largura] [amostras] [grupos separados por vírgula ou "todos"] [camera]
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { chromium } from "playwright";
import { CAMERAS, GRUPOS, luzes, objetos, PONTOS } from "./cena.mjs";

const [pasta = "dist/_planta", larg = "600", am = "48", so = "todos", camera = "casa"] = process.argv.slice(2);
const W = Number(larg), HH = Math.round(W * CAMERAS[camera].forma), N = Number(am), OLHO = CAMERAS[camera];
mkdirSync(pasta, { recursive: true });

// indice espacial (BVH) em profundidade: cada no guarda para onde pular quando o raio nao passa por ele
const nos = [];
function arvore(l) {
  const min = [0, 1, 2].map((k) => Math.min(...l.map((o) => o.min[k]))), max = [0, 1, 2].map((k) => Math.max(...l.map((o) => o.max[k]))), no = { min, max, obj: -1, pulo: 0 };
  nos.push(no);
  if (l.length === 1) no.obj = objetos.indexOf(l[0]);
  else {
    const meio = (o, k) => o.min[k] + o.max[k], eixo = [0, 1, 2].map((k) => [Math.max(...l.map((o) => meio(o, k))) - Math.min(...l.map((o) => meio(o, k))), k]).sort((x, y) => y[0] - x[0])[0][1];
    const s = [...l].sort((x, y) => meio(x, eixo) - meio(y, eixo)), m = s.length >> 1; arvore(s.slice(0, m)); arvore(s.slice(m));
  }
  no.pulo = nos.length;
}
const grandes = objetos.filter((o) => o.max[0] - o.min[0] > 12), resto = objetos.filter((o) => !grandes.includes(o));
for (const o of grandes) arvore([o]); arvore(resto); // a base, enorme, fica fora da divisao
const rad = Math.PI / 180, dir = [Math.sin(OLHO.giro * rad) * Math.cos(OLHO.altura * rad), Math.sin(OLHO.altura * rad), Math.cos(OLHO.giro * rad) * Math.cos(OLHO.altura * rad)];
const olho = OLHO.alvo.map((v, i) => v + dir[i] * OLHO.longe), frente = dir.map((v) => -v);
const norm = (a) => { const l = Math.hypot(...a); return a.map((v) => v / l); }, cruz = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], pt = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const lado = norm(cruz(frente, [0, 1, 0])), cima = cruz(lado, frente), tan = Math.tan((OLHO.campo / 2) * rad);
const projetar = (p) => { const d = p.map((v, i) => v - olho[i]), z = pt(d, frente); return [0.5 + pt(d, lado) / (z * tan) / 2, 0.5 - (pt(d, cima) / (z * tan) / 2) * (W / HH)].map((v) => Math.round(v * 1e4) / 1e4); };
writeFileSync(join(pasta, "pontos.json"), JSON.stringify(Object.fromEntries(Object.entries(PONTOS).map(([k, p]) => [k, projetar(p)]))));

const FRAG = `#version 300 es
precision highp float; precision highp int; precision highp sampler2D;
uniform sampler2D uObj, uCx, uLz; uniform int uNC, uNL, uGrupo, uQuadro; uniform vec2 uRes; uniform vec3 uOlho, uFrente, uLado, uCima; uniform float uTan; out vec4 sai;
uint s; uint pcg(){ s = s*747796405u+2891336453u; uint w=((s>>((s>>28u)+4u))^s)*277803737u; return (w>>22u)^w; } float r(){ return float(pcg())/4294967296.0; }
float hash(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); }
float ruido(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y); }
vec2 cx(vec3 o, vec3 inv, vec3 a, vec3 b){ vec3 t0=(a-o)*inv,t1=(b-o)*inv; vec3 n=min(t0,t1),f=max(t0,t1); return vec2(max(max(n.x,n.y),n.z),min(min(f.x,f.y),f.z)); }
// o objeto mais perto do raio: distancia, numero e normal. Um laco so (salas e objetos), sem sair no meio: o Direct3D nao compila de outro jeito
float bate(vec3 o, vec3 d, float lim, out int id, out vec3 n){
  id=-1; n=vec3(0.); float perto=lim; vec3 inv=1./d; int i=0;
  for(int k=0;k<700;k++){ if(i>=uNC) break;
    vec4 a=texelFetch(uCx,ivec2(i,0),0), b=texelFetch(uCx,ivec2(i,1),0); vec2 t=cx(o,inv,a.xyz,b.xyz);
    if(t.y>=max(t.x,0.)&&t.x<perto){ i++; int q0=int(b.w);
      if(q0>=0){ vec4 m=texelFetch(uObj,ivec2(q0,0),0); float u=1e9; vec3 no=vec3(0.);
        if(m.w<.5){ if(t.x>1e-4) u=t.x; }
        else { vec3 c=(a.xyz+b.xyz)*.5,h=(b.xyz-a.xyz)*.5,p=(o-c)/h,q=d/h; bool es=m.w<1.5; vec3 fl=es?vec3(1.):vec3(1.,0.,1.);
          float A=dot(q*fl,q),B=dot(p*fl,q),C=dot(p*fl,p)-1.,D=B*B-A*C;
          if(D>=0.){ float v=(-B-sqrt(D))/A; vec3 z=p+q*v; if(v>1e-4&&(es||abs(z.y)<=1.)){ u=v; no=normalize(z*fl/h); }
            else if(!es){ v=((q.y<0.?1.:-1.)-p.y)/q.y; z=p+q*v; if(v>1e-4&&dot(z.xz,z.xz)<=1.){ u=v; no=vec3(0.,q.y<0.?1.:-1.,0.); } } } }
        if(u<perto){ perto=u; id=q0; n=no; } } }
    else i=int(a.w); }
  return perto; }
vec3 quina(int id, vec3 p, vec3 n){ vec4 m=texelFetch(uObj,ivec2(id,0),0), M=texelFetch(uObj,ivec2(id,1),0); if(m.w>.5) return n; vec3 c=(m.xyz+M.xyz)*.5,h=(M.xyz-m.xyz)*.5,k=(p-c)/h,a=abs(k); float mx=max(a.x,max(a.y,a.z));
  n=mx==a.x?vec3(sign(k.x),0.,0.):mx==a.y?vec3(0.,sign(k.y),0.):vec3(0.,0.,sign(k.z)); float raio=min(.03,min(h.x,min(h.y,h.z))*.6); vec3 e=max(abs(p-c)-(h-raio),0.)*sign(p-c); return dot(e,e)>1e-9?normalize(mix(n,normalize(e),.75)):n; }
vec3 pele(int id, vec3 p, vec3 n, float tx, vec3 c){
  if(tx<.5) return c;
  if(tx<1.5){ float w=.19,k=floor(p.z/w),x=p.x+hash(vec2(k,3.))*2.3,j=floor(x/1.9); float v=hash(vec2(k,j)); float veio=ruido(vec2(x*2.2+v*30.,p.z*42.)); vec3 q=c*(.68+.42*v)*(.84+.3*veio); float f=min(fract(p.z/w),1.-fract(p.z/w))*w; return q*smoothstep(.0,.006,f+.0015); }
  if(tx<2.5){ vec2 q=p.xz/.9,f=abs(fract(q)-.5); float jnt=max(f.x,f.y); return c*(.93+.09*ruido(p.xz*3.))*(1.-.4*smoothstep(.4945,.499,jnt)); }
  if(tx<3.5){ float f=fract(p.z/.14); return c*(.75+.5*hash(vec2(floor(p.z/.14),1.)))*(1.-.8*smoothstep(.9,.97,f)); }
  if(tx<4.5) return c*(.86+.24*ruido((p.xz+p.y)*38.));
  if(tx<5.5){ float v=ruido(p.xz*2.1+ruido(p.xz*5.)*1.6); return c*(1.-.28*smoothstep(.5,.53,v)*smoothstep(.58,.54,v)); }
  return n.y>.5?vec3(.19,.2,.22):c; }
void main(){
  s=uint(gl_FragCoord.x)*1973u+uint(gl_FragCoord.y)*9277u+uint(uQuadro)*26699u+1u; pcg(); pcg();
  vec2 j=vec2(r()+r(),r()+r())-.5; vec2 u=((gl_FragCoord.xy-.5+j)/uRes*2.-1.)*vec2(1.,uRes.y/uRes.x)*uTan;
  vec3 o=uOlho,d=normalize(uFrente+uLado*u.x+uCima*u.y),L=vec3(0),T=vec3(1); float alfa=1.;
  bool dia=uGrupo==9, noite=uGrupo==0; vec3 sol=normalize(vec3(-.62,.78,.42));
  // um raio por volta: o do caminho ou o da sombra (luz ou sol), para o tracado aparecer uma vez so no programa
  bool sombra=false; vec3 guarda=vec3(0.),prox=vec3(0.); float lim=1e8; int b=0;
  for(int k=0;k<8;k++){ int id; vec3 n; float t=bate(o,d,lim,id,n);
    if(sombra){ if(id<0) L+=guarda; sombra=false; d=prox; lim=1e8; b++; if(b>3) break; }
    else {
      if(id<0){ if(b>0){ if(noite) L+=T*vec3(.10,.15,.26); if(dia) L+=T*vec3(.62,.74,.95)*.85; } break; }
      vec4 M=texelFetch(uObj,ivec2(id,1),0),c=texelFetch(uObj,ivec2(id,2),0),e=texelFetch(uObj,ivec2(id,3),0); vec3 p=o+d*t; n=quina(id,p,n);
      if(b==0&&int(e.w)==uGrupo) L+=T*e.rgb*.22;
      T*=pele(id,p,n,M.w,c.rgb); o=p+n*2e-3;
      float z=r()*6.2831853,w=r(); vec3 a=abs(n.y)<.9?vec3(0.,1.,0.):vec3(1.,0.,0.),q1=normalize(cross(a,n)),q2=cross(n,q1); prox=normalize(q1*cos(z)*sqrt(w)+q2*sin(z)*sqrt(w)+n*sqrt(1.-w));
      vec3 q=vec3(0.); guarda=vec3(0.); lim=1e8;
      if(dia){ q=normalize(sol+(vec3(r(),r(),r())-.5)*.06); guarda=T*vec3(1.,.86,.66)*2.5*max(dot(n,q),0.); }
      else if(uNL>0){ int l=min(int(r()*float(uNL)),uNL-1); vec3 C=texelFetch(uLz,ivec2(l,0),0).xyz,U=texelFetch(uLz,ivec2(l,1),0).xyz,V=texelFetch(uLz,ivec2(l,2),0).xyz,E=texelFetch(uLz,ivec2(l,3),0).xyz;
        q=C+U*(r()*2.-1.)+V*(r()*2.-1.)-o; float dd=dot(q,q),dl=sqrt(dd); q/=dl; vec3 A=cross(U,V); float area=4.*length(A); A=normalize(A); lim=dl-.02;
        guarda=T*E*max(dot(n,q),0.)*abs(dot(A,q))*area/max(dd,.02)/3.14159*float(uNL); }
      if(guarda.r+guarda.g+guarda.b>1e-5){ sombra=true; d=q; } else { d=prox; lim=1e8; b++; if(b>3) break; } } }
  L=min(L,vec3(6.)); sai=vec4(L,alfa); }`;

const b = await chromium.launch({ channel: "msedge", args: ["--enable-gpu", "--ignore-gpu-blocklist", "--use-gl=angle", "--use-angle=vulkan", "--enable-features=Vulkan"] });
const pag = await b.newPage();
pag.on("console", (m) => { if (!/Driver Message/.test(m.text())) console.log(m.text()); });
await pag.setContent("<canvas></canvas>");
const quais = so === "todos" ? GRUPOS : so.split(",");
for (const nome of quais) {
  const g = GRUPOS.indexOf(nome), lz = luzes.filter((l) => l.grupo === g), ini = Date.now();
  const b64 = await pag.evaluate(async ({ FRAG, W, H, N, g, obj, cxs, lz, cam }) => {
    const q = (window.q ??= (() => {
      const c = document.querySelector("canvas"); c.width = W; c.height = H; const gl = c.getContext("webgl2", { antialias: false }); gl.getExtension("EXT_color_buffer_float"); gl.getExtension("EXT_float_blend");
      const sh = (t, src) => { const x = gl.createShader(t); gl.shaderSource(x, src); gl.compileShader(x); if (!gl.getShaderParameter(x, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(x)); return x; };
      const p = gl.createProgram(); gl.attachShader(p, sh(gl.VERTEX_SHADER, "#version 300 es\nvoid main(){ vec2 v=vec2(gl_VertexID==1?3:-1,gl_VertexID==2?3:-1); gl_Position=vec4(v,0,1); }")); gl.attachShader(p, sh(gl.FRAGMENT_SHADER, FRAG)); gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p)); gl.useProgram(p);
      const alvo = gl.createTexture(); gl.activeTexture(gl.TEXTURE5); gl.bindTexture(gl.TEXTURE_2D, alvo); gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA32F, W, H); const fb = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, fb); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, alvo, 0); gl.viewport(0, 0, W, H);
      return { gl, p, u: (n) => gl.getUniformLocation(p, n) };
    })());
    const { gl, u } = q;
    const tex = (un, nome2, linhas, n) => { const d = new Float32Array(Math.max(n, 1) * linhas.length * 4); linhas.forEach((l, i) => l.forEach((v, k) => d.set(v, (i * Math.max(n, 1) + k) * 4))); const t = gl.createTexture(); gl.activeTexture(gl.TEXTURE0 + un); gl.bindTexture(gl.TEXTURE_2D, t); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA32F, Math.max(n, 1), linhas.length, 0, gl.RGBA, gl.FLOAT, d); for (const k of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, k, gl.NEAREST); gl.uniform1i(u(nome2), un); };
    tex(0, "uObj", [obj.map((o) => [...o.min, o.tipo]), obj.map((o) => [...o.max, o.textura]), obj.map((o) => [...o.cor, 0]), obj.map((o) => [...o.brilho, o.grupo])], obj.length);
    tex(1, "uCx", [cxs.map((c) => [...c.min, c.pulo]), cxs.map((c) => [...c.max, c.obj])], cxs.length);
    tex(2, "uLz", [lz.map((l) => [...l.c, 0]), lz.map((l) => [...l.u, 0]), lz.map((l) => [...l.v, 0]), lz.map((l) => [...l.cor, 0])], lz.length);
    gl.uniform1i(u("uNC"), cxs.length); gl.uniform1i(u("uNL"), lz.length); gl.uniform1i(u("uGrupo"), g); gl.uniform2f(u("uRes"), W, H); gl.uniform1f(u("uTan"), cam.tan);
    for (const [k, v] of Object.entries({ uOlho: cam.olho, uFrente: cam.frente, uLado: cam.lado, uCima: cam.cima })) gl.uniform3f(u(k), ...v);
    gl.disable(gl.SCISSOR_TEST); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE);
    const um = new Float32Array(4);
    // em ladrilhos: o Windows derruba a placa de video se um desenho passar de 2 s, e o computador continua livre para quem o usa
    gl.enable(gl.SCISSOR_TEST); const LAD = 160;
    for (let i = 0; i < N; i++) { gl.uniform1i(u("uQuadro"), i + 1); for (let y = 0; y < H; y += LAD) { for (let x = 0; x < W; x += LAD) { gl.scissor(x, y, LAD, LAD); gl.drawArrays(gl.TRIANGLES, 0, 3); gl.flush(); } gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.FLOAT, um); } if (i % 4 === 3) await new Promise((ok) => setTimeout(ok, 0)); }
    const f = new Float32Array(W * H * 4); gl.readPixels(0, 0, W, H, gl.RGBA, gl.FLOAT, f);
    const rgb = new Float32Array(W * H * 3); for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) for (let k = 0; k < 3; k++) rgb[((H - 1 - y) * W + x) * 3 + k] = f[(y * W + x) * 4 + k] / N;
    const by = new Uint8Array(rgb.buffer); let s = ""; for (let i = 0; i < by.length; i += 32768) s += String.fromCharCode(...by.subarray(i, i + 32768)); return btoa(s);
  }, { FRAG, W, H: HH, N, g, obj: objetos, cxs: nos, lz, cam: { olho, frente, lado, cima, tan } });
  writeFileSync(join(pasta, `${nome}.f32`), Buffer.from(b64, "base64"));
  console.log(`${nome}: ${lz.length} luzes, ${((Date.now() - ini) / 1000).toFixed(1)} s`);
}
writeFileSync(join(pasta, "medida.json"), JSON.stringify({ w: W, h: HH, grupos: GRUPOS }));
await b.close();
