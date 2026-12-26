// NUCLEO VEOS: a presenca visual do VEOS (25/12/2026). Uma esfera viva com os nove setores em orbita, em WebGL puro
// (shader proprio, sem biblioteca). E UMA SO: viaja entre a tela inicial, a doca, o modo voz e o centro da Orbita.
//   Cores da VOICE: o ouro manda e o azul da logo (o O, #049CD0) acende o lado de baixo. Quando o VEOS trabalha (ouvindo e
//   pensando), o azul toma tudo; em repouso e falando com voce, volta o ouro.
//   repouso   respira devagar            ouvindo  a onda segue a sua voz
//   pensando  a luz corre no contorno   falando  a onda segue a fala do VEOS
// O contorno e a barra sao o O da marca VOICE (o botao de ligar): a forma nunca muda, so a luz.
// Leve de proposito (placa de video simples): um desenho so, resolucao limitada, 30 quadros por segundo em repouso e
// parado quando a aba ou o desenho saem da tela. Com "movimento reduzido", so um quadro parado por estado. Sem placa de video
// (o processador faria o desenho e a tela travaria), ou enquanto outra parte da tela esta com ele, a casa vazia mostra o nucleo do
// CSS (.nucleo-casa em css/orbital.css).
/** Proporcoes do O da marca (docs/conhecimento/marca), contadas no raio do contorno; folga = contorno sobre o raio da esfera. */
export const MARCA = { folga: 1.2, grosso: 0.058, vao: 0.395, barra: 0.084, pe: 0, topo: 1.3 };
const n4 = (x) => x.toFixed(4);
const VERT = "attribute vec2 a; void main(){ gl_Position = vec4(a, 0.0, 1.0); }";

const FRAG = `precision highp float;
uniform vec2 uRes; uniform float uT, uE, uC, uP, uR, uO, uB; uniform vec2 uOlhar, uToque; uniform vec4 uPts[9];
const vec3 OURO = vec3(1.0, 0.70, 0.14), OURO2 = vec3(1.0, 0.88, 0.52), AZUL = vec3(0.01, 0.58, 0.98), AZUL2 = vec3(0.50, 0.86, 1.0), PEROLA = vec3(0.86, 0.78, 0.70);
const float FOLGA = ${n4(MARCA.folga)}, GROSSO = ${n4(MARCA.grosso)}, VAO = ${n4(MARCA.vao)}, BARRA = ${n4(MARCA.barra)}, PE = ${n4(MARCA.pe)}, TOPO = ${n4(MARCA.topo)};

float sino(float x){ return exp(-x * x); } // curva de luz que sobe e desce

// ouro -> perola -> azul: misturar direto passaria pelo verde
vec3 rampa(float m){ return m < 0.5 ? mix(OURO, PEROLA, m * 2.0) : mix(PEROLA, AZUL, m * 2.0 - 1.0); }

// seda de luz: senos com o dominio dobrado (sem textura, barato)
float seda(vec3 q, float t){
  q.xy += 0.42 * sin(q.yx * 2.1 + t * vec2(0.31, 0.27));
  q.yz += 0.34 * sin(q.zy * 2.9 - t * vec2(0.23, 0.37));
  q.zx += 0.26 * sin(q.xz * 3.7 + t * vec2(0.41, 0.19));
  return sin(q.x * 1.9 + q.y * 2.3 + q.z * 1.4);
}
// circulo inclinado visto de lado (orbita): x = distancia a linha, y = frente (+) ou fundo (-)
vec2 orbita(vec2 p, float raio, float achata, float giro){
  float c = cos(giro), s = sin(giro);
  vec2 q = vec2(c * p.x + s * p.y, -s * p.x + c * p.y);
  vec2 e = vec2(q.x, q.y / achata);
  float d = length(e);
  float g = length(vec2(e.x, e.y / achata)) / max(d, 1e-4);
  return vec2(abs(d - raio) / max(g, 1e-3), -q.y);
}

void main(){
  vec2 p = (gl_FragCoord.xy * 2.0 - uRes) / uRes.y;
  float px = 2.0 / uRes.y;
  float respira = 1.0 + 0.012 * sin(uT * 0.9) + 0.045 * uE;
  float R = uR * respira;
  float d = length(p);
  vec3 cor = vec3(0.0);
  float alfa = 0.0;

  // tinta do momento: ouro, com o azul da marca embaixo a direita; ouvindo e pensando puxam tudo para o azul
  float lado = clamp(0.5 + 0.5 * dot(p / max(R, 1e-3), normalize(vec2(0.8, -0.6))), 0.0, 1.0);
  float mistura = clamp(smoothstep(0.46, 0.98, lado) + uC * 0.94, 0.0, 1.0), azul = smoothstep(0.55, 1.0, mistura);
  vec3 tinta = rampa(mistura), claro = mix(OURO2, AZUL2, smoothstep(0.15, 0.85, mistura));

  // brilho em volta (some antes da beira do desenho, sem deixar caixa)
  float fora = max(d - R, 0.0) / R;
  vec2 beira = abs(p) / vec2(uRes.x / uRes.y, 1.0);
  float moldura = smoothstep(1.0, 0.5, length(beira));
  float margem = smoothstep(1.0, 0.90, max(beira.x, beira.y));
  cor += tinta * (1.0 + 0.55 * azul) * ((0.24 + 0.36 * uE) * exp(-fora * 3.2) + 0.07 * exp(-fora * 1.15)) * uB * moldura * smoothstep(R - px * 2.5, R - px * 0.5, d);

  // orbitas dos setores (o fundo passa por tras da esfera)
  if (uO > 0.001) {
    vec2 o1 = orbita(p, uR * 1.62, 0.30, -0.30 + uOlhar.x * 0.10);
    vec2 o2 = orbita(p, uR * 2.04, 0.24, 0.22 + uOlhar.x * 0.08);
    float v1 = (o1.y > 0.0 || d > R) ? 1.0 : 0.0, v2 = (o2.y > 0.0 || d > R) ? 1.0 : 0.0;
    float f1 = 0.30 + 0.34 * smoothstep(-0.4, 0.4, o1.y), f2 = 0.16 + 0.24 * smoothstep(-0.4, 0.4, o2.y);
    cor += mix(OURO, AZUL, uC * 0.8) * smoothstep(px * 1.6, 0.0, o1.x) * f1 * v1 * uO;
    cor += mix(AZUL, AZUL2, 0.2) * smoothstep(px * 1.5, 0.0, o2.x) * f2 * v2 * uO;
    for (int i = 0; i < 9; i++) {
      vec4 k = uPts[i];
      float atras = (k.w < 0.0 && d < R) ? 0.0 : 1.0;
      float dist = length(p - k.xy);
      float fundo = 0.45 + 0.55 * smoothstep(-1.0, 1.0, k.w);
      vec3 luz = mix(mix(AZUL, AZUL2, 0.35), OURO2, k.z);
      cor += luz * atras * uO * fundo * (smoothstep(uR * 0.052, uR * 0.018, dist) + 0.30 * margem * (0.5 + k.z) * exp(-dist / (uR * 0.085)));
    }
  }

  if (d < R) {
    float z = sqrt(max(R * R - d * d, 0.0)) / R;
    vec2 u = p / R;
    vec3 n = vec3(u, z);
    float t = uT * (0.55 + 0.9 * uE + 1.3 * uP);
    // refracao falsa: olha para dentro da esfera, um pouco puxado pelo cursor
    vec3 q = n * vec3(1.05, 1.05, 0.9) + vec3(uOlhar * 0.35, 0.0);
    float a1 = seda(q * 1.15, t), a2 = seda(q.zxy * 1.75 + 3.1, t * 1.25);
    float fio1 = pow(1.0 - abs(a1), 3.2), fio2 = pow(1.0 - abs(a2), 9.0);
    float corpo = 0.5 + 0.5 * a1;
    vec3 dentro = tinta * (0.06 + 0.26 * corpo * corpo) + tinta * fio1 * (0.52 + 0.30 * uE) + claro * fio2 * 0.36;
    dentro *= 0.35 + 0.65 * z;               // escurece perto da borda: volume
    // onda da voz atravessando a esfera
    float env = cos(clamp(u.x, -1.0, 1.0) * 1.5708); env *= env;
    float amp = (0.035 + 0.52 * uE) * env;
    float fase = uT * (1.8 + 2.4 * uE);
    float w1 = amp * sin(u.x * 5.2 + fase), w2 = amp * 0.72 * sin(u.x * 7.4 - fase * 1.24 + 1.1), w3 = amp * 0.5 * sin(u.x * 3.6 + fase * 0.7 + 2.4);
    float fino = 0.010 + 0.006 * uE;
    float o = fino / (abs(u.y - w1) + fino) + 0.62 * fino / (abs(u.y - w2) + fino) + 0.45 * fino / (abs(u.y - w3) + fino);
    dentro += claro * o * env * (0.42 + 1.25 * uE) * (1.0 - 0.75 * uP);
    // borda de vidro e reflexo
    float fres = pow(1.0 - z, 2.6);
    dentro += claro * fres * (0.62 + 0.35 * uE);
    dentro += tinta * pow(1.0 - z, 7.0) * 0.9;
    vec3 L = normalize(vec3(-0.45, 0.62, 0.64));
    dentro += vec3(1.0, 0.97, 0.9) * pow(max(dot(reflect(vec3(0.0, 0.0, -1.0), n), L), 0.0), 120.0) * 0.55;
    float borda = smoothstep(R, R - px * 1.6, d);
    vec3 escuro = vec3(0.018, 0.021, 0.027);
    cor = mix(cor, escuro + dentro, borda);
    alfa = borda;
  }

  // o O da marca VOICE (liga/desliga): contorno cheio e fosco, sempre aberto no alto, e a barra mais clara. A forma nao muda:
  // quem muda e a luz (corre pelo contorno ao pensar, acende com a voz e quando chega algo dos setores)
  float ang = atan(p.x, p.y), Rm = R * FOLGA, meio = max(Rm * GROSSO, px * 1.4), s = (d - Rm) / meio, larg = max(Rm * BARRA, px * 1.8);
  float anel = smoothstep(meio + px * 0.7, meio - px * 0.7, abs(d - Rm)) * max(step(p.y, 0.0), smoothstep(-px * 0.7, px * 0.7, abs(p.x) - Rm * VAO));
  vec3 lado3 = normalize(vec3(p / max(d, 1e-3) * s * 0.9, 1.0));
  float relevo = 0.42 + 0.50 * max(dot(lado3, normalize(vec3(-0.55, 0.75, 0.55))), 0.0);
  float giro = mod(ang - uT * 2.6, 6.28318) / 6.28318;
  float longe = abs(mod(ang - uToque.x + 3.14159, 6.28318) - 3.14159), onda = uToque.y * 3.6;
  float chega = uToque.y > 0.0 ? sino((longe - onda) / 0.24) * (1.0 - uToque.y * 0.55) : 0.0;
  vec3 metal = mix(tinta, claro, 0.42 - 0.10 * azul) * relevo * (1.0 + 0.34 * azul) * (0.86 - 0.34 * uP) + claro * (0.30 * uE + 1.15 * uP * pow(giro, 3.0) * smoothstep(1.0, 0.97, giro) + 0.85 * chega);
  cor = mix(cor, metal, anel);
  alfa = max(alfa, anel);
  float barra = smoothstep(larg + px * 0.7, larg - px * 0.7, abs(p.x)) * smoothstep(-px * 0.7, px * 0.7, p.y - Rm * PE) * smoothstep(px * 0.7, -px * 0.7, p.y - Rm * TOPO);
  float topo = uToque.y > 0.0 ? sino((abs(uToque.x) - onda) / 0.34) : 0.0;
  vec2 fb = vec2(abs(p.x) - larg, max(p.y - Rm * TOPO, Rm * PE - p.y));
  float perto = length(max(fb, 0.0));
  cor += claro * exp(-perto / (Rm * 0.075)) * (0.20 + 0.55 * uE + 0.5 * topo) * margem * (1.0 - barra);
  float miolo = 1.0 - smoothstep(0.15, 1.0, abs(p.x) / larg);
  cor = mix(cor, mix(claro, vec3(1.0, 0.985, 0.95), 0.45 + 0.45 * miolo) * (1.06 + 0.24 * miolo + 0.3 * uE + 0.4 * topo), barra);
  alfa = max(alfa, barra);
  // a orbita da frente passa por cima da esfera e do contorno
  float coberto = max(step(d, R), max(anel, barra));
  if (uO > 0.001 && coberto > 0.0) {
    vec2 o1 = orbita(p, uR * 1.62, 0.30, -0.30 + uOlhar.x * 0.10);
    if (o1.y > 0.0) cor += mix(OURO2, AZUL2, uC * 0.8) * smoothstep(px * 1.6, 0.0, o1.x) * 0.42 * uO * coberto;
    for (int i = 0; i < 9; i++) {
      vec4 k = uPts[i];
      if (k.w > 0.0) { float dist = length(p - k.xy); cor += mix(AZUL2, OURO2, k.z) * uO * coberto * (smoothstep(uR * 0.052, uR * 0.018, dist) + 0.25 * exp(-dist / (uR * 0.085))); }
    }
  }

  // granulado minimo contra faixas de cor no preto
  float g = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) - 0.5;
  cor = max(cor + g * 0.008, 0.0);
  cor = cor / (1.0 + 0.22 * cor);
  float a = max(alfa, clamp(max(cor.r, max(cor.g, cor.b)) * 1.15, 0.0, 1.0));
  gl_FragColor = vec4(cor, a);
}`;

const ALVOS = {
  repouso: { e: 0.06, c: 0, p: 0, vel: 1 },
  ouvindo: { e: 0.22, c: 1, p: 0, vel: 0.7 },
  pensando: { e: 0.10, c: 0.85, p: 1, vel: 5.5 },
  falando: { e: 0.34, c: 0.12, p: 0, vel: 1.6 },
};
const TAU = Math.PI * 2, U = {};
export const ESTADOS = Object.keys(ALVOS);
let parado = matchMedia("(prefers-reduced-motion: reduce)").matches;

// ---------------------------------------------------------------- o motor (um por pagina)
const canvas = document.createElement("canvas");
canvas.setAttribute("aria-hidden", "true");
const gl = canvas.getContext("webgl", { alpha: true, antialias: false, premultipliedAlpha: true, powerPreference: "low-power", failIfMajorPerformanceCaveat: true });
let ligado = false;

/** Compila sem travar a tela: o navegador trabalha em paralelo e avisa quando acabou (a primeira vez leva uns 300 ms). */
async function ligar() {
  if (!gl) return false;
  const p = gl.createProgram(), paralelo = gl.getExtension("KHR_parallel_shader_compile");
  for (const [tipo, codigo] of [[gl.VERTEX_SHADER, VERT], [gl.FRAGMENT_SHADER, FRAG]]) {
    const x = gl.createShader(tipo);
    gl.shaderSource(x, codigo); gl.compileShader(x); gl.attachShader(p, x);
  }
  gl.linkProgram(p);
  while (paralelo && !gl.isContextLost() && !gl.getProgramParameter(p, paralelo.COMPLETION_STATUS_KHR)) await new Promise((r) => setTimeout(r, 16));
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) { if (!gl.isContextLost()) console.warn("nucleo:", gl.getProgramInfoLog(p), ...gl.getAttachedShaders(p).map((x) => gl.getShaderInfoLog(x))); return false; }
  gl.useProgram(p);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  const a = gl.getAttribLocation(p, "a");
  gl.enableVertexAttribArray(a);
  gl.vertexAttribPointer(a, 2, gl.FLOAT, false, 0, 0);
  for (const n of ["uRes", "uT", "uE", "uC", "uP", "uR", "uO", "uB", "uOlhar", "uToque", "uPts"]) U[n] = gl.getUniformLocation(p, n);
  ligado = true;
  mudarDeCasa();
  return true;
}

const v = { e: 0.06, c: 0, p: 0, vel: 1 }; // valores suavizados
const olhar = { x: 0, y: 0, ax: 0, ay: 0 }, acesos = new Float32Array(9), pts = new Float32Array(36);
let t = 7, ang = 0.6, antes = 0, quadro = 0, naTela = true, larg = 0, alt = 0;

function medir() {
  // esfera grande nao precisa de mais que 1,25x (poupa a placa de video); a da doca e desenhada em dobro, senao os fios serrilham
  const cw = canvas.clientWidth, ch = canvas.clientHeight, k = (ch < 160 ? 2 : Math.min(1.25, devicePixelRatio || 1) * (cw * ch > 420_000 ? 0.8 : 1)) * (economia ? 0.55 : 1);
  larg = Math.max(2, Math.round(cw * k));
  alt = Math.max(2, Math.round(ch * k));
  if (canvas.width !== larg || canvas.height !== alt) { canvas.width = larg; canvas.height = alt; gl.viewport(0, 0, larg, alt); }
}
function pontos({ raio, setores }) {
  // cinco setores na orbita de dentro e quatro na de fora, com profundidade (w > 0 = na frente da esfera)
  for (let i = 0; i < 9; i++) {
    const dentro = i < 5, n = dentro ? 5 : 4, k = dentro ? i : i - 5;
    const a = (k / n) * TAU + ang * (dentro ? 1 : -0.62) + (dentro ? 0 : 0.5), r = raio * (dentro ? 1.62 : 2.04), ach = dentro ? 0.30 : 0.24;
    const giro = dentro ? -0.30 + olhar.x * 0.10 : 0.22 + olhar.x * 0.08, x = Math.cos(a) * r, y = Math.sin(a) * r * ach;
    pts[i * 4] = Math.cos(giro) * x - Math.sin(giro) * y;
    pts[i * 4 + 1] = Math.sin(giro) * x + Math.cos(giro) * y;
    acesos[i] += ((setores[i] ?? 0) - acesos[i]) * (parado ? 1 : 0.06);
    pts[i * 4 + 2] = acesos[i];
    pts[i * 4 + 3] = -Math.sin(a);
  }
}
function pintar(dt) {
  const casa = casas.at(-1);
  if (!ligado || !casa) return;
  const alvo = ALVOS[casa.nome], k = parado ? 1 : Math.min(1, dt / 260), { nivel } = casa;
  const e = nivel === null ? alvo.e : Math.min(1, alvo.e * 0.55 + nivel * 0.85);
  v.e += (e - v.e) * (parado ? 1 : Math.min(1, dt / (e > v.e ? 90 : 240))); // sobe rapido e desce devagar: acompanha a fala sem tremer
  v.c += (alvo.c - v.c) * k; v.p += (alvo.p - v.p) * k; v.vel += (alvo.vel - v.vel) * k;
  olhar.x += ((casa.segueCursor ? olhar.ax : 0) - olhar.x) * k; olhar.y += ((casa.segueCursor ? olhar.ay : 0) - olhar.y) * k;
  t += dt / 1000; ang += (dt / 1000) * 0.13 * v.vel;
  medir();
  pontos(casa);
  gl.uniform2f(U.uRes, larg, alt);
  gl.uniform1f(U.uT, t % 1000); gl.uniform1f(U.uE, v.e); gl.uniform1f(U.uC, v.c); gl.uniform1f(U.uP, v.p);
  gl.uniform1f(U.uR, casa.raio); gl.uniform1f(U.uO, casa.orbitas ? 1 : 0); gl.uniform1f(U.uB, casa.brilho);
  if (casa.toque) { casa.toque.t += dt / 900; if (casa.toque.t >= 1) casa.toque = null; }
  gl.uniform2f(U.uOlhar, olhar.x, olhar.y); gl.uniform4fv(U.uPts, pts); gl.uniform2f(U.uToque, casa.toque?.ang ?? 0, casa.toque?.t ?? 0);
  gl.drawArrays(gl.TRIANGLES, 0, 3);
}
// aparelho lento (menos de 24 quadros por segundo por uns 2 s): o desenho fica menor; se nem assim resolver, fica parado
let economia = 0, vistos = 0, lentos = 0, ultimo = 0;
function engasgou(agora) {
  const dt = agora - ultimo;
  ultimo = agora;
  if (dt > 500) return false; // voltou de outra aba
  vistos += 1; lentos += dt > 42 ? 1 : 0;
  if (vistos < 40) return false;
  const sim = lentos > 26;
  vistos = lentos = 0;
  return sim && ++economia > 1;
}
function rodar(agora) {
  if (engasgou(agora)) { parado = true; return seguir(); }
  quadro = requestAnimationFrame(rodar);
  const dt = agora - antes;
  if (casas.at(-1)?.nome === "repouso" && dt < 31) return; // repouso: 30 quadros por segundo
  antes = agora;
  pintar(Math.min(60, dt));
}
function seguir() {
  cancelAnimationFrame(quadro); quadro = 0;
  if (!ligado || document.hidden || !naTela || !casas.length) return;
  antes = performance.now() - 60; // o primeiro quadro na casa nova nao espera a vez
  if (parado) pintar(16); else quadro = requestAnimationFrame(rodar);
}

// ---------------------------------------------------------------- as casas: o nucleo fica com a ultima que chamou
const casas = [];
function mudarDeCasa() {
  const casa = casas.at(-1);
  if (!ligado || !casa) return canvas.remove();
  if (canvas.parentElement !== casa.alvo) casa.alvo.append(canvas);
  naTela = true;
  pintar(16); // ja desenhado no tamanho novo quando a passagem entre telas fotografa
  seguir();
}

/**
 * Traz o nucleo para dentro de `alvo` enquanto `signal` valer; depois ele volta para quem estava antes.
 * raio = tamanho da esfera sobre a meia-altura; orbitas = mostra as luzes dos nove setores.
 * Devolve { estado(nome), nivel(0..1 | null), setores([0..1]*9) }: vale so enquanto o nucleo estiver nesta casa.
 */
export function montarNucleo(alvo, signal, { raio = 0.42, orbitas = true, brilho = 1, segueCursor = orbitas } = {}) {
  const casa = { alvo, raio, orbitas, brilho, segueCursor, nome: "repouso", nivel: null, setores: [] };
  alvo.classList.add("nucleo-casa");
  casas.push(casa);
  mudarDeCasa();
  signal?.addEventListener("abort", () => { casas.splice(casas.indexOf(casa), 1); mudarDeCasa(); });
  const seParado = () => { if (parado) pintar(16); };
  return {
    estado(n) { casa.nome = ALVOS[n] ? n : "repouso"; if (casa.nome === "repouso" || casa.nome === "pensando") casa.nivel = null; seParado(); },
    /** Volume da voz (0..1) enquanto ouve ou fala; null volta ao movimento proprio do estado. */
    nivel(x) { casa.nivel = x === null ? null : Math.max(0, Math.min(1, x)); },
    /** Algo chegou no contorno: a luz corre por ele, a partir do ponto (angulo contado do alto, sentido horario), ate a barra. */
    toque(ang) { casa.toque = { ang, t: 0.001 }; },
    /** Uma luz por setor: 1 = tem algo esperando (dourada), 0 = em dia (azul). */
    setores(lista) { casa.setores = lista.slice(0, 9); seParado(); },
  };
}

if (gl) {
  new IntersectionObserver(([x]) => { if (canvas.isConnected && naTela !== x.isIntersecting) { naTela = x.isIntersecting; seguir(); } }).observe(canvas);
  new ResizeObserver(() => { if (canvas.isConnected && (parado || !quadro)) pintar(16); }).observe(canvas);
  document.addEventListener("visibilitychange", seguir);
  if (!parado && matchMedia("(pointer: fine)").matches) addEventListener("pointermove", (ev) => { olhar.ax = (ev.clientX / innerWidth) * 2 - 1; olhar.ay = 1 - (ev.clientY / innerHeight) * 2; }, { passive: true });
  // a placa de video reiniciou: a casa mostra o nucleo do CSS ate o desenho voltar
  canvas.addEventListener("webglcontextlost", (ev) => { ev.preventDefault(); ligado = false; cancelAnimationFrame(quadro); canvas.remove(); });
  canvas.addEventListener("webglcontextrestored", () => { canvas.width = 0; ligar(); });
}
/** Resolve quando o desenho esta pronto para aparecer (true) ou nao vai existir neste aparelho (false). */
export const nucleoPronto = ligar().catch(() => false);
