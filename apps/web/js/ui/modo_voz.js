// MODO VOZ (25/12/2026): a tela toda vira a conversa falada, de qualquer lugar do VEOS (nucleo da tela inicial, da doca ou
// Ctrl + Espaco). O Fernando comanda por audio: aqui ele ve, em letra grande, o que foi entendido e o que o VEOS esta
// fazendo, e a resposta continua a mesma conversa (ui/assistente.js). Fechar nao cancela o pedido: a resposta vira aviso.
//   ouvindo -> pensando -> falando -> pronto (tocar no nucleo ou Espaco fala de novo)
import { assinar, assinarFala, botoesDeSugestao, desenharMensagens, enviar, escrever, estado, estouVendo, pararFala, textoPensando, vozLigada } from "./assistente.js";
import { h } from "./dom.js";
import { icone } from "./icones.js";
import { motivoDoErro, ouvir, sinal, temVoz } from "./microfone.js";
import { transicao } from "./movimento.js";
import { montarNucleo } from "./nucleo.js";

const CONTINUA = "veos.voz.continua";
const continua = () => localStorage.getItem(CONTINUA) === "1";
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
  const seguir = h("button", { class: "btn mv-seguir", type: "button", "aria-pressed": String(continua()), title: "Depois de responder, o VEOS volta a ouvir sozinho enquanto esta tela estiver aberta" }, icone("repetir"), "Conversa contínua");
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

  function escutar() {
    pararFala();
    texto = "";
    fala.textContent = "Pode falar";
    fala.classList.add("espera");
    if (desde) { conversa.hidden = true; tela.classList.remove("com-conversa"); }
    mudar("ouvindo");
    sinal("abrir");
    escuta = ouvir({
      aoTexto(t) { texto = t; fala.textContent = t; fala.classList.remove("espera"); exemplos.hidden = true; },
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
  // com a voz ligada a fala comeca em instantes; se nao comecar (navegador sem voz), a tela fica pronta para outra
  function respondeu() {
    if (!viva || fase !== "pensando") return;
    if (!vozLigada()) return terminou();
    mudar("falando");
    esperarVoz(Date.now(), 2500);
  }
  // voz online demora a comecar: enquanto o navegador tem fala na fila, espera (ate 12 s) antes de reabrir o microfone
  function esperarVoz(inicio, ms) {
    relogio = setTimeout(() => {
      if (!viva || falou || fase !== "falando") return;
      const naFila = "speechSynthesis" in window && (speechSynthesis.pending || speechSynthesis.speaking);
      if (naFila && Date.now() - inicio < 12_000) esperarVoz(inicio, 500); else terminou();
    }, ms);
  }
  let falou = false;
  function terminou() {
    falou = false;
    if (!viva || fase === "ouvindo") return;
    mudar("pronto");
    if (continua()) setTimeout(() => { if (viva && fase === "pronto") escutar(); }, 450);
  }

  // a fala do VEOS move o nucleo: cada palavra (quando a voz avisa) empurra a onda
  let forca = 0, embalo = 0;
  const soltar = [
    estouVendo(),
    assinar(() => { if (!conversa.hidden) desenharMensagens(conversa, { desde, pensando: false }); }),
    assinarFala(({ falando, palavra }) => {
      if (!viva) return;
      if (falando) {
        falou = true;
        if (palavra) forca = 0.9;
        if (fase !== "falando" && fase !== "ouvindo") mudar("falando");
        embalo ||= setInterval(() => { forca = Math.max(0.28 + 0.3 * Math.random(), forca * 0.8); nucleo?.nivel(forca); }, 110);
        return;
      }
      clearInterval(embalo); embalo = 0; nucleo?.nivel(null);
      if (fase === "falando") terminou();
    }),
  ];

  async function fechar({ calar = true } = {}) {
    if (!viva) return;
    viva = false;
    aberto = null;
    escuta?.cancelar();
    if (calar) pararFala();
    clearInterval(relogio); clearInterval(embalo);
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
    const liga = !continua();
    localStorage.setItem(CONTINUA, liga ? "1" : "0");
    seguir.setAttribute("aria-pressed", String(liga));
    if (liga && fase === "pronto") escutar();
  });
  conversa.addEventListener("click", (e) => { if (e.target.closest("a[href^='#']")) fechar(); });
  addEventListener("hashchange", () => fechar({ calar: false }), { signal }); // pediu uma tela: a voz termina a frase ja na tela nova

  const emCurso = estado().pensando;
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
