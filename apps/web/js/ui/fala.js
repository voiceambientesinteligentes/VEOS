// A FALA DO VEOS. Ele so fala quando a pessoa pede (26/12/2026, pedido do Fernando: a resposta falada sozinha atrapalhava): o botao
// "Ouvir" embaixo de cada resposta, a amostra da voz e a "Conversa continua" do modo voz.
//   - A voz natural vem do servidor (POST /voz) e comeca a tocar enquanto o resto ainda esta sendo gerado.
//   - Cota do dia gasta, sem internet ou navegador antigo: fala na hora a voz do proprio aparelho.
//   - Parar no meio nao joga fora o que ja vinha: ouvir de novo a mesma resposta nao gasta a cota outra vez.
import { guardarNaConta } from "../auth.js";
import { api } from "../data/api.js";
import { comNumero } from "../domain/format.js";
import { ajusteDaVoz, dividirEmFrases, DO_APARELHO, lerSom, melhorVoz, TAXA_DA_VOZ, textoParaFala, vozValida } from "../domain/voz.js";
import { h } from "./dom.js";
import { volumeDe } from "./microfone.js";

const ESPERA = 20_000, NO_MEIO = 8_000; // sem som novo neste tempo (antes de comecar; ja falando): desiste
const pausa = (ms) => new Promise((r) => setTimeout(r, ms));

// ---------------------------------------------------------------- a voz escolhida (vale em todos os aparelhos da pessoa)
const VOZ = "veos.fala.voz";
const anotar = (v) => { try { localStorage.setItem(VOZ, v); } catch { /* sem armazenamento */ } };
export const vozEscolhida = () => vozValida(localStorage.getItem(VOZ));
export function escolherVoz(v) { anotar(v); guardarNaConta({ voz: v }).catch(() => {}); }
/** A escolha que veio com o perfil da pessoa (api.me). */
export const vozDaConta = (v) => { if (v) anotar(v); };

// ---------------------------------------------------------------- quem esta falando agora
let atual = null; // { id, fase: "preparando" | "falando", reserva: voz do aparelho?, parar() }
const ouvintes = new Set();
/** Quem desenha a fala (o nucleo) assina aqui: { fase: "preparando" | "falando" | null, nivel: 0..1 | null }. */
export function assinarFala(f) { ouvintes.add(f); return () => ouvintes.delete(f); }
export const faseDaFala = () => atual?.fase ?? null;
/** "Conversa continua" do modo voz: as respostas sao faladas e o microfone reabre sozinho. Comeca desligada para todos: a escolha
 *  antiga ("veos.voz.continua") so reabria o microfone; herdada, o VEOS voltaria a falar sem ninguem pedir. */
const CONTINUA = "veos.voz.conversa";
export const conversaContinua = () => localStorage.getItem(CONTINUA) === "1";
export const guardarContinua = (liga) => localStorage.setItem(CONTINUA, liga ? "1" : "0");
function avisar(nivel = null) {
  for (const b of document.querySelectorAll("[data-fala]")) pintar(b, nivel);
  for (const f of ouvintes) f({ fase: faseDaFala(), nivel });
}
export function pararFala() {
  if (!atual) return;
  const { parar } = atual;
  atual = null;
  parar();
  avisar();
}

/** Fala o texto. Chamar direto do toque da pessoa. `id` liga a fala ao botao "Ouvir" que mostra o andamento. Resolve quando acaba. */
export async function falar(texto, { id = "", voz = vozEscolhida() } = {}) {
  pararFala();
  const dito = textoParaFala(comNumero(String(texto ?? ""))); // a voz diz o mesmo que a tela: "3 pedidos"
  if (!dito) return;
  const vez = { id, fase: "preparando", parar() {} };
  atual = vez;
  avisar();
  try {
    if (voz === DO_APARELHO) throw new Error("voz do aparelho");
    await comVozNatural(vez, dito, voz);
  } catch {
    if (vez === atual) { vez.reserva = true; await comVozDoAparelho(vez, dito); }
  }
  if (vez !== atual) return;
  atual = null;
  avisar();
}
const comecou = (vez) => { if (vez === atual && vez.fase !== "falando") { vez.fase = "falando"; avisar(); } };

// ---------------------------------------------------------------- voz natural
let saida = null, medidor = null, solta = false;
/** Abre a saida de som. So vale dentro do toque da pessoa: depois dele o navegador (o iPhone, sobretudo) nao deixa mais tocar. */
export function destravarFala() {
  if (!solta && "speechSynthesis" in window && navigator.userActivation?.isActive !== false) { solta = true; const u = new SpeechSynthesisUtterance(" "); u.volume = 0; speechSynthesis.speak(u); }
  try {
    if (!saida) { saida = new AudioContext({ sampleRate: TAXA_DA_VOZ }); medidor = saida.createAnalyser(); medidor.fftSize = 512; medidor.connect(saida.destination); }
  } catch { return false; } // navegador sem saida de som: fica a voz do aparelho
  saida.resume().then(() => { if (!atual) saida.suspend(); }).catch(() => {}); // so liberou: ninguem falando, o microfone fica com o som
  return true;
}
/** No iPhone com a chave no silencioso o som da pagina nao sai: quem tocou em Ouvir quer ouvir ("playback"). Depois volta ao normal ("auto"). */
const tipoDeSom = (tipo) => { if (navigator.audioSession) navigator.audioSession.type = tipo; };

const guardados = new Map(); // as ultimas falas desta visita: { chave, ondas, segundos, fim, erro, chegou() }
function buscar(dito, voz) {
  const chave = `${voz}|${dito}`;
  if (guardados.has(chave)) return guardados.get(chave);
  const som = { chave, ondas: [], segundos: 0, fim: false, erro: null, chegou() {} };
  guardados.set(chave, som);
  if (guardados.size > 8) guardados.delete(guardados.keys().next().value); // cabem as seis amostras: comparar as vozes gasta uma vez so
  (async () => {
    const leitor = (await api.voz(dito, voz)).body.getReader(), ler = lerSom();
    for (;;) {
      const { value, done } = await leitor.read();
      if (done) break;
      const onda = ler(value);
      if (onda.length) { som.ondas.push(onda); som.segundos += onda.length / TAXA_DA_VOZ; som.chegou(); }
    }
    if (!som.ondas.length) throw new Error("sem som");
  })().catch((e) => { som.erro = e; guardados.delete(chave); }).finally(() => { som.fim = true; som.chegou(); });
  return som;
}

async function comVozNatural(vez, dito, voz) {
  if (!destravarFala()) throw new Error("navegador sem saída de som");
  const som = buscar(dito, voz), tocando = new Set(), amostra = new Uint8Array(512);
  vez.parar = () => { for (const f of tocando) f.stop(); tipoDeSom("auto"); som.chegou(); }; // quem parou pode abrir o microfone em seguida
  tipoDeSom("playback");
  const nivel = setInterval(() => { if (vez === atual && vez.fase === "falando") avisar(volumeDe(medidor, amostra)); }, 70);
  let i = 0, ate = 0, novidade = Date.now(); // ate = hora (do relogio do som) em que acaba o que ja foi posto para tocar
  try {
    while (vez === atual) {
      // no comeco junta um pouco antes de soltar, para nao engasgar
      if (i === som.ondas.length || (!i && som.segundos < 0.4 && !som.fim)) {
        if (som.fim) break;
        if (Date.now() - novidade > (i ? NO_MEIO : ESPERA)) { som.erro ??= new Error("demorou"); guardados.delete(som.chave); break; }
        await Promise.race([new Promise((r) => { som.chegou = r; }), pausa(1000)]);
        continue;
      }
      if (!i && saida.state !== "running") {
        await Promise.race([saida.resume(), pausa(1200)]);
        if (saida.state !== "running") throw new Error("o navegador não liberou o som");
        if (vez !== atual) break;
      }
      const onda = som.ondas[i++], trecho = saida.createBuffer(1, onda.length, TAXA_DA_VOZ), f = saida.createBufferSource();
      trecho.copyToChannel(onda, 0);
      f.buffer = trecho; f.connect(medidor);
      if (ate < saida.currentTime) ate = saida.currentTime + (i > 1 ? 0.6 : 0.05); // a internet nao acompanhou: junta de novo
      f.start(ate); ate += trecho.duration;
      tocando.add(f); f.onended = () => tocando.delete(f);
      novidade = Date.now();
      comecou(vez);
    }
    if (!i && vez === atual) throw som.erro ?? new Error("sem som");
    // espera a ultima onda sair. Uma ligacao ou a Siri param o relogio do som: tenta retomar e, se ele nao andar, encerra a vez
    for (let antes = -1, parado = 0; vez === atual && saida.currentTime < ate && parado < 100; await pausa(60)) {
      parado = saida.currentTime === antes ? parado + 1 : 0;
      antes = saida.currentTime;
      if (parado === 50) saida.resume().catch(() => {});
    }
  } finally {
    clearInterval(nivel);
    if (!atual || atual === vez) { tipoDeSom("auto"); saida.suspend().catch(() => {}); }
  }
}

// ---------------------------------------------------------------- voz do aparelho (reserva)
/** Fala frase por frase (soa mais natural e a voz online do Chrome nao para no meio). */
async function comVozDoAparelho(vez, dito) {
  if (!("speechSynthesis" in window)) return;
  const voz = melhorVoz(speechSynthesis.getVoices()), { rate, pitch } = ajusteDaVoz(voz), frases = dividirEmFrases(dito);
  let forca = 0; // esta voz nao deixa medir o volume: cada palavra anunciada empurra a onda
  const embalo = setInterval(() => { if (vez !== atual || vez.fase !== "falando") return; forca = Math.max(0.28 + 0.3 * Math.random(), forca * 0.8); avisar(forca); }, 110);
  speechSynthesis.cancel();
  await new Promise((acabou) => {
    vez.parar = () => { speechSynthesis.cancel(); acabou(); };
    setTimeout(() => { if (vez.fase === "preparando") acabou(); }, 12_000); // aparelho sem voz nenhuma
    frases.forEach((frase, i) => {
      const u = new SpeechSynthesisUtterance(frase);
      if (voz) u.voice = voz;
      Object.assign(u, { lang: voz?.lang ?? "pt-BR", rate, pitch, onstart: () => comecou(vez), onboundary: () => { forca = 0.9; } });
      if (i === frases.length - 1) u.onend = u.onerror = acabou; // frase do meio que falhou: as outras ainda estao na fila
      speechSynthesis.speak(u);
    });
  });
  clearInterval(embalo);
  if (vez === atual) speechSynthesis.cancel(); // acabou o prazo: nada fica na fila para falar depois
}

// ---------------------------------------------------------------- o botao
const ROTULO = { "": "Ouvir", preparando: "Preparando", falando: "Parar" };
function pintar(b, nivel) {
  const fase = atual?.id === b.dataset.fala ? atual.fase : "";
  if (b.dataset.fase !== fase) {
    b.dataset.fase = fase;
    b.lastChild.textContent = fase === "falando" && atual.reserva ? "Parar (voz do aparelho)" : ROTULO[fase];
    b.lastChild.classList.toggle("brilha", fase === "preparando");
  }
  if (fase && nivel !== null) b.style.setProperty("--nivel", nivel.toFixed(2));
}
/** "Ouvir" embaixo de uma resposta. O mesmo botao para. `id` diz de quem e a fala (a conversa se redesenha e ele continua sabendo). */
export function botaoOuvir(texto, id) {
  const b = h("button", { class: "as-ouvir", type: "button", dataset: { fala: id } }, h("span", { class: "as-ouvir-sinal", "aria-hidden": "true" }, h("i"), h("i"), h("i"), h("i")), h("span", null, ROTULO[""]));
  b.addEventListener("click", () => (atual?.id === id ? pararFala() : falar(texto, { id })));
  pintar(b, null);
  return b;
}
if ("speechSynthesis" in window) speechSynthesis.getVoices(); // o navegador so carrega a lista depois do primeiro pedido
