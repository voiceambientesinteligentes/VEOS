// TELA DE DESCANSO (28/12/2026, pedido do Fernando): VEOS aberto e ninguem usando = a tela de abertura, viva. O nucleo grande, o nome VEOS,
// luzes passando devagar, a hora e uma linha do que espera por ele. NAO USA IA: os numeros sao as mesmas leituras da tela inicial.
//   Entra sozinha: 1 min parado na tela inicial vazia, 5 min nas outras (no "..." da tela inicial da para mudar ou desligar no aparelho).
//   Sai no primeiro toque, tecla ou movimento do mouse, e tudo esta como ficou: e um <dialog> por cima, a tela de baixo nao recarrega.
//   Nunca cobre quem esta no meio de algo: resposta a caminho, voz, gravacao, video, busca aberta ou a Orbita (que ja e uma tela viva).
import { assinar, estado } from "./assistente.js";
import { h, s } from "./dom.js";
import { faseDaFala } from "./fala.js";
import { ouvindo } from "./microfone.js";
import { reduzido, transicao } from "./movimento.js";
import { montarNucleo } from "./nucleo.js";
import { luzesDosSetores } from "./views/hoje.js";
import { minutosDoDescanso, oQueEspera } from "./views/ia.js";

const FUSO = "America/Sao_Paulo", COMPASSO = 8, RELER = 30 * 60_000; // um pulso de luz a cada 8 s; os numeros, a cada meia hora
// as letras da abertura (index.html); as classes dao a cor e a ordem da escrita (css/abertura.css). tests/web/descanso.test.mjs confere
const LETRAS = [["ab-3", "M3.5-8L56.5 104L109.5-8"], ["ab-4", "M279 6H180V49.6H232"], ["ab-5", "M180 68.4V94H279"], ["ab-6 ab-azul", "M391 3.8A46.2 46.2 0 1 0 391.1 3.8"],
  ["ab-7", "M574 17.5C565 8.5 555 4.2 543 4.2C523 4.2 510.5 13.5 510.5 27C510.5 41 523 45.5 543 49.8C564 54.3 578 59.5 578 73.5C578 87 565 95.8 544 95.8C529.5 95.8 516.5 90.5 506.5 80.5"]];

let quem = () => null, minuto = 60_000, vigia = 0, aberta = false, ultimo = Date.now(), ponto = [0, 0];
const mexeu = () => { ultimo = Date.now(); };
const rota = () => location.hash.split("?")[0] || "#/ia";
const distancia = (e, [x, y]) => Math.hypot(e.clientX - x, e.clientY - y);

/** Da para entrar agora? Qualquer coisa em andamento segura (e a contagem recomeca quando ela acaba). */
const livre = () => Boolean(quem()) && !aberta && !document.hidden && !document.fullscreenElement && rota() !== "#/orbita"
  && !estado().pensando && !faseDaFala() && !ouvindo() && document.activeElement?.tagName !== "IFRAME"
  && !document.querySelector("dialog[open], body > .abertura, .cvs-gravando:not([hidden])")
  && ![...document.querySelectorAll("audio, video")].some((m) => !m.paused && !m.loop);

/** Na tela inicial vazia vale o tempo escolhido; com algo para ler ou preencher na tela, nunca menos de 5 min. */
function espera() {
  const min = minutosDoDescanso(), vazia = rota() === "#/ia" && !document.querySelector(".ia2 .as-campo")?.value
    && !document.querySelector(".ia2-com-conversa, .ia2-exemplos:not([hidden]), .ia2-opcoes:not([hidden])");
  return min ? Math.max(min, vazia ? 0 : 5) * minuto : Infinity;
}

/** dono(): a pessoa que esta com o VEOS aberto (null no login). opcoes: so os testes encurtam o minuto e o passo da conferencia. */
export function iniciarDescanso(dono, opcoes = {}) {
  quem = dono;
  if (vigia) return;
  minuto = opcoes.minuto ?? minuto;
  const ouvir = { passive: true, capture: true };
  for (const tipo of ["pointerdown", "keydown", "wheel", "scroll", "input", "hashchange"]) addEventListener(tipo, mexeu, ouvir);
  // mouse que treme sozinho na mesa nao conta como uso
  addEventListener("pointermove", (e) => { if (distancia(e, ponto) > 5) { ponto = [e.clientX, e.clientY]; mexeu(); } }, ouvir);
  document.addEventListener("visibilitychange", mexeu);
  assinar(mexeu); // chegou mensagem na conversa: tempo para ler
  vigia = setInterval(() => { if (!livre()) mexeu(); else if (Date.now() - ultimo >= espera()) descansar(); }, opcoes.passo ?? 10_000);
}

const sorte = (de, ate) => de + Math.random() * (ate - de);
/** Poeira de luz: estrelas sorteadas (cada vez um ceu diferente) num quadro do tamanho da janela, que o CSS faz andar e repetir sem emenda. */
function poeira(tamanho, espaco, maior) {
  const l = Math.round(Math.min(1900, Math.max(420, innerWidth * tamanho))), a = Math.round(Math.min(1100, Math.max(520, innerHeight * tamanho)));
  const c = document.createElement("canvas"), g = c.getContext("2d"), k = Math.min(1.5, devicePixelRatio || 1);
  c.width = l * k; c.height = a * k;
  g.scale(k, k);
  for (let n = (l * a) / espaco; n > 0; n--) {
    g.fillStyle = ["#ffe6ab", "#ffdf8e", "#f1efec", "#f1efec", "#7cc8ff"][Math.floor(Math.random() * 5)];
    g.globalAlpha = sorte(0.2, 0.9);
    g.beginPath(); g.arc(sorte(2, l - 2), sorte(2, a - 2), 0.45 + Math.random() ** 5 * maior, 0, 7); g.fill();
  }
  const el = h("i", { class: "descanso-po" });
  el.style.cssText = `--l: ${l}px; --a: ${a}px; --t: ${Math.round(l / 7)}s; background-image: url(${c.toDataURL()})`;
  return el;
}
/** Algumas estrelas acendem e apagam, cada uma no seu tempo. */
function brilhos(quantos) {
  return Array.from({ length: quantos }, () => { const el = h("i", { class: "descanso-brilho" }); el.style.cssText = `left: ${sorte(3, 97)}%; top: ${sorte(4, 92)}%; --t: ${sorte(4, 9)}s; --a: -${sorte(0, 9)}s`; return el; });
}
/** Um risco de luz, cada vez num lugar, em ouro ou no azul da VOICE. */
function riscar(ceu) {
  const r = h("i", { class: `descanso-risco${Math.random() < 0.4 ? " azul" : ""}` }), gira = `rotate(${sorte(146, 156)}deg)`;
  r.style.cssText = `left: ${sorte(30, 104)}%; top: ${sorte(-8, 38)}%; width: ${sorte(130, 280)}px`;
  ceu.append(r);
  r.animate([{ opacity: 0, transform: `${gira} translateX(0)` }, { opacity: 1, offset: 0.25 }, { opacity: 0, transform: `${gira} translateX(${sorte(38, 62)}vmax)` }], { duration: sorte(1100, 2000), easing: "ease-in" }).finished.catch(() => {}).then(() => r.remove());
}

const letra = (classe) => ([ordem, d]) => s("path", { class: `${classe} ${ordem}`, d, pathLength: 100 });
/** O nome se escreve ao entrar, como na abertura; `luzes` = o brilho que passa por ele de tempos em tempos. */
function nomeVeos(luzes) {
  const letras = LETRAS.map(letra("ab-t")), cortado = { "clip-path": "url(#ds-linha)" }; // so o V passa da linha
  return s("svg", { class: "abertura-nome descanso-nome", viewBox: "0 0 587 100", role: "img", "aria-label": "VEOS" },
    s("clipPath", { id: "ds-linha" }, s("path", { d: "M0 0H587V100H0z" })), s("g", cortado, letras[0], luzes[0]), letras.slice(1), luzes.slice(1));
}

/** Abre agora. carencia: por quanto tempo o mouse ainda pode se mexer sem fechar (quem pediu com um clique ainda esta com a mao nele). */
export async function descansar({ carencia = 1000 } = {}) {
  // pedida por voz: o modo voz ainda esta se recolhendo
  for (let i = 0; i < 20 && document.querySelector("dialog[open]"); i++) await new Promise((r) => setTimeout(r, 100));
  if (aberta || document.querySelector("dialog[open]")) return;
  aberta = true;
  const vida = new AbortController(), { signal } = vida, nasceu = Date.now(), antes = document.activeElement;
  let nucleo = null, segundos = 0, risco = 4, lidoEm = nasceu, saindo = false, parado = null;

  const hora = h("p", { class: "descanso-hora" }), dia = h("p", { class: "descanso-dia" }), linha = h("p", { class: "descanso-linha" });
  const onda = h("i", { class: "descanso-onda" }), palco = h("div", { class: "descanso-nucleo" }, onda), luzes = LETRAS.map(letra("descanso-luz"));
  const ceu = h("div", { class: "descanso-ceu", "aria-hidden": "true" }, h("i", { class: "descanso-aura" }), h("i", { class: "descanso-aura azul" }), poeira(0.95, 8000, 1.1), poeira(1.15, 30_000, 1.7), brilhos(innerWidth < 600 ? 6 : 12));
  const tela = h("dialog", { class: "descanso", "aria-label": "Tela de descanso" }, ceu,
    h("div", { class: "descanso-cena" }, palco, nomeVeos(luzes), hora, dia, linha),
    h("p", { class: "descanso-dica" }, matchMedia("(pointer: coarse)").matches ? "Toque para voltar" : "Mexa o mouse ou toque para voltar"));

  const escrever = (el, t) => { if (el.textContent !== t) el.textContent = t; };
  function marcarHora() {
    const agora = new Date();
    escrever(hora, agora.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit", timeZone: FUSO }));
    escrever(dia, agora.toLocaleDateString("pt-BR", { weekday: "long", day: "numeric", month: "long", timeZone: FUSO }));
  }
  /** O que espera por ele, sem nomes nem valores (quem passa perto da tela tambem le). Se a leitura falhar, a linha some: numero velho engana. */
  async function contar() {
    lidoEm = Date.now();
    const { radar, linhas } = await oQueEspera(quem() ?? {});
    if (signal.aborted) return;
    if (radar) nucleo.setores(luzesDosSetores(radar, quem() ?? {}));
    escrever(linha, linhas.slice(0, 2).map(([texto]) => texto).join(" · "));
  }
  /** A luz corre pelo contorno e, ao chegar na barra, abre a onda azul; uma vez sim, outra nao, ela segue pelo nome. */
  function pulsar() {
    nucleo.toque(Math.random() * Math.PI * 2);
    onda.animate([{ opacity: 0.8, transform: "none" }, { opacity: 0.3, offset: 0.45 }, { opacity: 0, transform: "scale(2.3)" }], { duration: 3600, delay: 750, easing: "cubic-bezier(0.2, 0.6, 0.4, 1)" });
    if (segundos % (2 * COMPASSO) === 0) luzes.forEach((l, i) => l.animate([{ opacity: 1, strokeDashoffset: 14 }, { opacity: 1, strokeDashoffset: -100 }], { duration: 950, delay: 900 + i * 260, easing: "ease-in-out" }));
  }
  const relogio = setInterval(() => {
    segundos += 1;
    marcarHora();
    if (document.hidden) return;
    if (Date.now() - lidoEm > RELER) contar();
    if (reduzido()) return;
    if (segundos % COMPASSO === 0) pulsar();
    if (segundos >= risco) { riscar(ceu); risco = segundos + Math.round(sorte(3, 9)); }
  }, 1000);
  const soltar = assinar(() => { lidoEm = 0; }); // chegou aviso novo: conta de novo no proximo segundo

  async function acordar() {
    if (saindo) return;
    saindo = true;
    clearInterval(relogio);
    soltar();
    await transicao(() => { document.body.classList.remove("descansando"); tela.close(); tela.remove(); vida.abort(); }, "acorda");
    aberta = false;
    mexeu();
    if (Date.now() - nasceu > 10 * minuto) dispatchEvent(new Event("veos:voltou")); // a tela de baixo confere os numeros de novo
  }

  const aoVivo = { signal, capture: true };
  tela.addEventListener("click", acordar); // o toque que acorda morre aqui: nao aperta o que esta embaixo
  tela.addEventListener("contextmenu", (e) => { e.preventDefault(); acordar(); });
  tela.addEventListener("cancel", (e) => { e.preventDefault(); acordar(); });
  tela.addEventListener("close", acordar); // o voltar do Android pode fechar sem perguntar
  addEventListener("wheel", acordar, { ...aoVivo, passive: true });
  addEventListener("hashchange", acordar, aoVivo); // um aviso tocado abriu outra tela
  addEventListener("pointerdown", (e) => { parado = [e.clientX, e.clientY]; }, aoVivo);
  addEventListener("pointermove", (e) => { if (!parado || Date.now() - nasceu < carencia) parado = [e.clientX, e.clientY]; else if (distancia(e, parado) > 14) acordar(); }, aoVivo);
  addEventListener("keydown", (e) => {
    if (saindo) return;
    acordar();
    if (e.ctrlKey || e.altKey || e.metaKey || /^(Control|Alt|AltGraph|Meta|F\d+)$/.test(e.key)) return; // Ctrl + Espaco segue para o modo voz
    e.preventDefault();
    e.stopImmediatePropagation();
    // comecou a escrever para o VEOS: a primeira letra nao se perde
    if (e.key.length === 1 && e.key !== " " && antes?.matches?.(".as-campo")) { antes.setRangeText(e.key, antes.selectionStart, antes.selectionEnd, "end"); antes.dispatchEvent(new Event("input", { bubbles: true })); }
  }, aoVivo);

  await transicao(() => {
    document.body.append(tela);
    document.body.classList.add("descansando");
    tela.showModal();
    nucleo = montarNucleo(palco, signal, { raio: 0.46, segueCursor: false });
    marcarHora();
  }, "descanso");
  contar();
}
