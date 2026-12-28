// MODO VOZ (25/12/2026): a tela toda vira a conversa falada, de qualquer lugar do VEOS (nucleo da tela inicial, da doca ou
// Ctrl + Espaco). O Fernando comanda por audio: aqui ele ve, em letra grande, o que foi entendido e o que o VEOS esta
// fazendo, e a resposta continua a mesma conversa (ui/assistente.js). Fechar nao cancela o pedido: a resposta vira aviso.
//   ouvindo -> pensando -> pronto (tocar no nucleo ou Espaco fala de novo). A resposta chega escrita e calada, com "Ouvir" embaixo;
//   com a "Conversa continua" ligada ela e falada, o microfone reabre no fim e o texto fica na tela ate a primeira palavra dita.
import { assinar, botoesDeSugestao, desenharMensagens, enviar, escrever, estado, estouVendo, responderFalando, textoPensando } from "./assistente.js";
import { h } from "./dom.js";
import { assinarFala, conversaContinua, destravarFala, faseDaFala, guardarContinua, pararFala } from "./fala.js";
import { icone } from "./icones.js";
import { motivoDoErro, ouvir, sinal, temVoz } from "./microfone.js";
import { transicao } from "./movimento.js";
import { montarNucleo } from "./nucleo.js";

const FASES = { ouvindo: "Ouvindo", pensando: "Pensando", falando: "Respondendo", pronto: "Toque no núcleo para falar de novo", erro: "Toque no núcleo para tentar de novo" };
const DO_NUCLEO = { ouvindo: "ouvindo", pensando: "pensando", falando: "falando", pronto: "repouso", erro: "repouso" };
const BOTAO = { ouvindo: "Terminei de falar: enviar", pensando: "O VEOS está pensando", falando: "Interromper e falar", pronto: "Falar de novo", erro: "Tentar de novo" };

let aberto = null;
export const modoVozAberto = () => Boolean(aberto);

export function abrirModoVoz() {
  if (!temVoz) return escrever();
  if (aberto) return aberto.tocar();
  const vida = new AbortController(), { signal } = vida;
  let fase = "", texto = "", escuta = null, desde = "", relogio = 0;
  let viva = true; // fechou: a resposta que ainda chegar nao fala nem abre o microfone por esta tela

  const nucleoBtn = h("button", { class: "mv-nucleo", type: "button" });
  const rotulo = h("p", { class: "mv-fase", role: "status" });
  const fala = h("p", { class: "mv-fala" });
  const exemplos = h("div", { class: "mv-exemplos" }, botoesDeSugestao("mv-exemplo", (t) => { escuta?.cancelar(); mandar(t); }));
  const conversa = h("div", { class: "mv-conversa", "aria-live": "polite", hidden: true });
  const fecharBtn = h("button", { class: "as-botao mv-fechar", type: "button", "aria-label": "Fechar", title: "Fechar (Esc)" }, icone("fechar"));
  const escreverBtn = h("button", { class: "btn mv-escrever", type: "button" }, icone("teclado"), "Escrever");
  const seguir = h("button", { class: "btn mv-seguir", type: "button", "aria-pressed": String(conversaContinua()), title: "O VEOS responde falando e volta a ouvir sozinho, enquanto esta tela estiver aberta" }, icone("repetir"), "Conversa contínua");
  const tela = h("dialog", { class: "mv", "aria-label": "Falar com o VEOS" }, fecharBtn,
    h("div", { class: "mv-palco" }, nucleoBtn, rotulo, fala, exemplos), conversa, h("div", { class: "mv-pe" }, escreverBtn, seguir));

  let nucleo = null; // vem da tela de baixo quando esta abrir, e volta para ela ao fechar

  function mudar(nova) {
    fase = nova;
    clearInterval(relogio);
    tela.dataset.fase = nova;
    rotulo.textContent = FASES[nova];
    rotulo.classList.toggle("brilha", nova === "pensando");
    nucleoBtn.setAttribute("aria-label", BOTAO[nova]);
    nucleo?.estado(DO_NUCLEO[nova]);
    exemplos.hidden = nova !== "ouvindo" || Boolean(desde) || Boolean(texto);
    if (nova === "pensando") relogio = setInterval(() => { const p = estado().pensando; if (p) rotulo.textContent = textoPensando(p).replace("…", ""); }, 1000);
  }
  const mostrarConversa = () => { conversa.hidden = false; tela.classList.add("com-conversa"); fala.textContent = ""; desenharMensagens(conversa, { desde, pensando: false }); };
  const guardarConversa = () => { conversa.hidden = true; tela.classList.remove("com-conversa"); };

  /** sozinho = foi a "Conversa continua" que reabriu o microfone: a resposta fica na tela ate a pessoa comecar a falar. */
  function escutar(sozinho = false) {
    pararFala();
    texto = "";
    if (!sozinho) guardarConversa();
    fala.textContent = sozinho ? "" : "Pode falar";
    fala.classList.add("espera");
    mudar("ouvindo");
    sinal("abrir");
    escuta = ouvir({
      aoTexto(t) { texto = t; guardarConversa(); fala.textContent = t; fala.classList.remove("espera"); exemplos.hidden = true; },
      aoNivel: (n) => { if (fase === "ouvindo") nucleo?.nivel(n); },
      aoFim({ texto: dito, erro, cancelado }) {
        escuta = null;
        if (cancelado || !viva || fase !== "ouvindo") return;
        if (dito) { sinal("fechar"); mandar(dito); return; }
        fala.textContent = motivoDoErro(erro ?? "no-speech");
        mudar("erro");
      },
    });
  }

  async function mandar(t) {
    desde = new Date().toISOString();
    texto = t;
    mudar("pensando");
    mostrarConversa();
    await enviar(t);
    respondeu();
  }
  const respondeu = () => { if (viva && fase === "pensando") faseDaFala() ? mudar("falando") : terminou(); };
  function terminou() {
    if (!viva || fase === "ouvindo") return;
    mudar("pronto");
    if (conversaContinua()) setTimeout(() => { if (viva && fase === "pronto") escutar(true); }, 450);
  }

  const soltar = [
    estouVendo(),
    responderFalando(conversaContinua),
    assinar(() => { if (!conversa.hidden) desenharMensagens(conversa, { desde, pensando: false }); }),
    // a fala do VEOS move o nucleo na altura da voz
    assinarFala(({ fase: fala, nivel }) => {
      if (!viva || fase === "ouvindo" || estado().pensando) return; // com uma pergunta a caminho, a fala e de uma resposta antiga
      if (fala === "falando" && fase !== "falando") mudar("falando");
      if (!fala && fase === "falando") terminou();
      nucleo?.nivel(nivel);
    }),
  ];

  async function fechar({ calar = true } = {}) {
    if (!viva) return;
    viva = false;
    aberto = null;
    escuta?.cancelar();
    if (calar) pararFala();
    clearInterval(relogio);
    soltar.forEach((f) => f());
    await transicao(() => { document.body.classList.remove("voz-aberta"); tela.close(); tela.remove(); vida.abort(); }, "voz");
  }
  function tocar() {
    if (fase === "ouvindo") return escuta?.concluir();
    if (fase === "pensando") return;
    escutar();
  }

  aberto = { tocar };
  nucleoBtn.addEventListener("click", tocar);
  fecharBtn.addEventListener("click", () => fechar());
  tela.addEventListener("cancel", (e) => { e.preventDefault(); fechar(); });
  escreverBtn.addEventListener("click", async () => { const t = fase === "ouvindo" || fase === "erro" ? texto : ""; await fechar(); escrever(t); });
  seguir.addEventListener("click", () => {
    const liga = !conversaContinua();
    if (liga) destravarFala();
    guardarContinua(liga);
    seguir.setAttribute("aria-pressed", String(liga));
    if (liga && fase === "pronto") escutar(true);
  });
  conversa.addEventListener("click", (e) => { if (e.target.closest("a[href^='#']")) fechar(); });
  addEventListener("hashchange", () => fechar({ calar: false }), { signal }); // pediu uma tela: a voz termina a frase ja na tela nova

  const emCurso = estado().pensando;
  if (conversaContinua()) destravarFala(); // a resposta vai ser falada sem toque nenhum: o som precisa ser liberado agora
  transicao(() => {
    document.body.append(tela);
    document.body.classList.add("voz-aberta");
    tela.showModal();
    nucleo = montarNucleo(nucleoBtn, signal, { raio: 0.44 });
    nucleoBtn.focus();
    if (emCurso) { desde = new Date(emCurso.desde - 1500).toISOString(); mudar("pensando"); mostrarConversa(); } else escutar();
  }, "voz");
  if (emCurso) { const sair = assinar(() => { if (!estado().pensando) { sair(); respondeu(); } }); }
}
