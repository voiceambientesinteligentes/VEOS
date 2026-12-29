// PLANTA VIVA: a planta 3D da VOICE que responde ao toque (página pública apps/web/planta/ e capa da proposta).
// Cada ambiente é uma foto só com a luz dele (scripts/planta/); aqui as fotos são somadas na placa de vídeo com o peso de cada lâmpada, por
// isso qualquer combinação de luzes sai com sombra e reflexo certos. Sem placa de vídeo, sem JavaScript e no PDF, vale a foto parada.
// Desenha só enquanto a luz muda. O apartamento é inventado: nenhum dado de cliente.
import { h, s } from "./dom.js";

const LUZES = ["noite", "suite", "banho", "quarto", "escritorio", "sala", "cozinha", "varanda", "tv", "dia"];
const AMBIENTES = { suite: "Suíte", banho: "Banheiro", quarto: "Quarto", escritorio: "Escritório", sala: "Sala", cozinha: "Cozinha", varanda: "Varanda", tv: "TV" };
const FEMININO = new Set(["suite", "sala", "cozinha", "varanda", "tv"]);
/** A ordem é a da casa: um ambiente de cada vez, por onde a pessoa passa. */
const CENAS = [
  { id: "cheguei", fala: "Alexa, cheguei", conta: "As luzes acendem da varanda até a suíte.", ordem: ["dia", "tv", "varanda", "sala", "cozinha", "escritorio", "quarto", "banho", "suite"] },
  { id: "cinema", fala: "Alexa, cinema", conta: "A casa escurece e a TV liga.", ordem: ["dia", "escritorio", "quarto", "banho", "suite", "cozinha", "varanda", "sala", "tv"] },
  { id: "noite", fala: "Alexa, boa noite", conta: "Tudo apaga. Só a suíte espera por você.", ordem: ["dia", "tv", "varanda", "cozinha", "sala", "escritorio", "quarto", "banho", "suite"] },
  { id: "dia", fala: "Alexa, bom dia", conta: "Entra a luz do dia e as lâmpadas descansam.", ordem: ["dia", "suite", "quarto", "banho", "escritorio", "cozinha", "sala", "varanda", "tv"] },
];
const PASTA = new URL("../../planta/", import.meta.url).href;
const PASSO = 85, TEMPO = 380, TEMPO_DIA = 900; // ms

const VERTICE = `#version 300 es
in vec2 p; out vec2 uv;
void main() { uv = vec2(p.x, -p.y) * .5 + .5; gl_Position = vec4(p, 0., 1.); }`;
const PONTO = `#version 300 es
precision highp float;
in vec2 uv; out vec4 cor;
${LUZES.map((_, i) => `uniform sampler2D t${i};`).join("\n")}
uniform float peso[${LUZES.length}];
vec3 luz(sampler2D t, float k) { vec3 c = texture(t, uv).rgb; return c * c * k; }
void main() {
  vec3 x = ${LUZES.map((_, i) => `luz(t${i}, peso[${i}])`).join(" + ")};
  x = pow(clamp((x * (2.51 * x + .03)) / (x * (2.43 * x + .59) + .14), 0., 1.), vec3(1. / 2.2));
  vec2 b = min(uv, 1. - uv) / .05; float v = smoothstep(0., 1., min(b.x, b.y));
  float grao = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) / 255.;
  cor = vec4(mix(vec3(8. / 255.), x, v) + grao - .5 / 255., 1.);
}`;

const foto = (src) => new Promise((ok, erro) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => erro(new Error(`não abriu ${src}`)); i.src = src; });

async function ligar(tela, base, planta) {
  const gl = tela.getContext("webgl2", { alpha: false, antialias: false, preserveDrawingBuffer: true });
  if (!gl || gl.getParameter(gl.MAX_TEXTURE_IMAGE_UNITS) < LUZES.length) return null;
  const fotos = await Promise.all(LUZES.map((n) => foto(`${base}${n}.webp`)));
  const parte = (tipo, texto) => { const p = gl.createShader(tipo); gl.shaderSource(p, texto); gl.compileShader(p); return p; };
  const prog = gl.createProgram(); gl.attachShader(prog, parte(gl.VERTEX_SHADER, VERTICE)); gl.attachShader(prog, parte(gl.FRAGMENT_SHADER, PONTO)); gl.linkProgram(prog);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return null;
  gl.useProgram(prog); gl.viewport(0, 0, tela.width, tela.height);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(gl.getAttribLocation(prog, "p")); gl.vertexAttribPointer(gl.getAttribLocation(prog, "p"), 2, gl.FLOAT, false, 0, 0);
  gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE);
  fotos.forEach((f, i) => {
    gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, f);
    for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
    gl.uniform1i(gl.getUniformLocation(prog, `t${i}`), i);
  });
  const onde = gl.getUniformLocation(prog, "peso");
  return (pesos) => { gl.uniform1fv(onde, LUZES.map((n) => (pesos[n] ?? 0) * planta.teto[n])); gl.drawArrays(gl.TRIANGLES, 0, 3); };
}

/** Os eletrodutos saindo do rack: cada trecho começa quando o anterior chega nele. */
function desenhoDutos({ w, h: alto, pontos, redes }) {
  const P = (k) => [pontos[k][0] * w, pontos[k][1] * alto], chega = { rackpe: 0 }, fios = [], TOTAL = 1400;
  for (const r of redes) for (let i = 1; i < r.length; i++) {
    const [a, b] = [P(r[i - 1]), P(r[i])], n = Math.hypot(b[0] - a[0], b[1] - a[1]);
    chega[r[i]] ??= chega[r[i - 1]] + n; fios.push({ d: `M${a.map(Math.round)}L${b.map(Math.round)}`, de: chega[r[i - 1]], n });
  }
  const escala = TOTAL / Math.max(...Object.values(chega)), g = s("svg", { class: "pv-dutos", viewBox: `0 0 ${w} ${alto}`, "aria-hidden": "true" });
  const tempo = (el, atraso, dura) => { el.style.setProperty("--atraso", `${Math.round(atraso)}ms`); if (dura) el.style.setProperty("--dura", `${Math.round(dura)}ms`); return el; };
  for (const classe of ["pv-brilho", "pv-fio"]) for (const f of fios) g.append(tempo(s("path", { class: classe, d: f.d, pathLength: 1 }), f.de * escala, f.n * escala));
  for (const [k, d] of Object.entries(chega)) if (k.startsWith("t_") || k === "rackpe") { const [cx, cy] = P(k); g.append(tempo(s("circle", { class: k === "rackpe" ? "pv-rack" : "pv-ponta", cx, cy, r: k === "rackpe" ? 16 : 12 }), d * escala)); }
  return g;
}

/**
 * Devolve a planta pronta para entrar na página (pode sair e voltar sem recarregar). passeio: mostra as quatro cenas uma vez, até a
 * pessoa tocar. dutos: oferece "Ver os eletrodutos".
 */
export function plantaViva({ passeio = false, dutos = true } = {}) {
  const base = PASTA;
  const calmo = matchMedia("(prefers-reduced-motion: reduce)");
  const img = h("img", { class: "pv-foto", src: `${base}casa.jpg`, width: 1200, height: 864, alt: "Apartamento visto de cima, com os ambientes acesos" });
  const tela = h("canvas", { class: "pv-tela", width: 1200, height: 864, "aria-hidden": "true" }), palco = h("div", { class: "pv-palco" }, img, tela);
  const conta = h("p", { class: "pv-conta", role: "status" }), comandos = h("div", { class: "pv-cenas", role: "group", "aria-label": "Cenas" });
  const raiz = h("div", { class: "pv" }, palco, conta, comandos);
  let planta, pintar, quadro = 0, andando = {}, agora = {}, cenaAtual = "cheguei", dona = false, relogio = 0; const botoes = {};

  function passar(t) {
    quadro = 0; let falta = false;
    for (const [n, m] of Object.entries(andando)) {
      const k = Math.min(1, Math.max(0, (t - m.ini) / m.dura)); agora[n] = m.de + (m.para - m.de) * (1 - (1 - k) ** 3);
      if (k < 1) falta = true; else delete andando[n];
    }
    pintar(agora); if (falta) quadro = requestAnimationFrame(passar);
  }
  function levar(alvos, ordem) {
    const t = performance.now(); let i = 0;
    for (const n of ordem) {
      const para = alvos[n] ?? 0; if (Math.abs((andando[n]?.para ?? agora[n] ?? 0) - para) < .001) continue;
      andando[n] = { de: agora[n] ?? 0, para, ini: calmo.matches ? t - 5000 : t + PASSO * i++, dura: n === "dia" || (n === "noite" && alvos.dia) ? TEMPO_DIA : TEMPO };
    }
    quadro ||= requestAnimationFrame(passar);
  }
  const acesa = (n) => (andando[n]?.para ?? agora[n] ?? 0) > .1;
  function marcar() {
    for (const c of CENAS) botoes[c.id].setAttribute("aria-pressed", String(c.id === cenaAtual));
    for (const [n, nome] of Object.entries(AMBIENTES)) { const b = botoes[`luz-${n}`]; b.setAttribute("aria-pressed", String(acesa(n))); b.setAttribute("aria-label", `${nome}: ${acesa(n) ? "apagar" : "acender"}`); }
  }
  function cena(id) {
    const c = CENAS.find((x) => x.id === id); cenaAtual = id; levar(planta.cenas[id], ["noite", ...c.ordem]); conta.textContent = c.conta; marcar();
    const eco = palco.querySelector(".pv-eco"); eco.classList.remove("toca"); void eco.getBoundingClientRect(); eco.classList.add("toca");
  }
  function ambiente(n) {
    const liga = !acesa(n); cenaAtual = ""; levar({ ...agora, [n]: liga ? (n === "tv" ? 1 : planta.cenas.cheguei[n]) : 0 }, [n]);
    conta.textContent = `${AMBIENTES[n]} ${liga ? "aces" : "apagad"}${FEMININO.has(n) ? "a" : "o"}.`.replace("TV acesa", "TV ligada").replace("TV apagada", "TV desligada"); marcar();
  }
  const daPessoa = (f) => () => { dona = true; clearTimeout(relogio); f(); };

  function pronta() {
    agora = { ...planta.cenas.cheguei }; pintar(agora); raiz.classList.add("viva");
    const [ex, ey] = planta.pontos.echo;
    palco.append(s("svg", { class: "pv-eco", viewBox: "0 0 1200 864", "aria-hidden": "true" }, [0, 1, 2].map((i) => s("circle", { class: `pv-onda o${i}`, cx: ex * 1200, cy: ey * 864, r: 120 }))));
    if (dutos) palco.append(desenhoDutos(planta));
    for (const [n, nome] of Object.entries(AMBIENTES)) {
      const b = botoes[`luz-${n}`] = h("button", { class: "pv-luz", type: "button" }, h("span", null, nome)); b.style.left = `${planta.pontos[n][0] * 100}%`; b.style.top = `${planta.pontos[n][1] * 100}%`;
      b.addEventListener("click", daPessoa(() => ambiente(n))); palco.append(b);
    }
    for (const c of CENAS) { const b = botoes[c.id] = h("button", { class: "pv-cena", type: "button" }, `“${c.fala}”`); b.addEventListener("click", daPessoa(() => cena(c.id))); comandos.append(b); }
    if (dutos) {
      const b = h("button", { class: "pv-cena pv-ver", type: "button", "aria-pressed": "false" }, "Ver os eletrodutos");
      b.addEventListener("click", daPessoa(() => { const abre = raiz.classList.toggle("com-dutos"); b.setAttribute("aria-pressed", String(abre)); b.textContent = abre ? "Esconder os eletrodutos" : "Ver os eletrodutos"; if (abre) conta.textContent = "Tudo sai do rack e chega embutido a cada ambiente."; }));
      comandos.append(b);
    }
    marcar(); conta.textContent = "Escolha uma frase ou toque num ambiente.";
    if (passeio && !calmo.matches) { const fila = ["cinema", "noite", "dia", "cheguei"], anda = () => { if (dona || !raiz.isConnected) return; if (document.hidden) { relogio = setTimeout(anda, 1500); return; } cena(fila.shift()); if (fila.length) relogio = setTimeout(anda, 3600); }; relogio = setTimeout(anda, 2200); }
  }
  async function comecar() {
    try {
      planta = await (await fetch(`${base}planta.json`)).json(); pintar = await ligar(tela, base, planta); if (!pintar) return;
      tela.addEventListener("webglcontextlost", () => { raiz.classList.remove("viva"); pintar = () => {}; }); pronta();
    } catch { /* sem rede ou sem placa de video: fica a foto */ }
  }
  // as fotos (uns 400 KB) só descem quando a planta chega perto da tela
  const olho = new IntersectionObserver((e) => { if (e.some((x) => x.isIntersecting)) { olho.disconnect(); comecar(); } }, { rootMargin: "300px" }); olho.observe(raiz);
  return raiz;
}
