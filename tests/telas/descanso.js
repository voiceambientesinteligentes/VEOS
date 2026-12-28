// Tela de descanso: entra sozinha com o VEOS parado, mostra a hora e o que espera pela pessoa (sem nome nem valor), sai no primeiro
// toque, tecla ou movimento e devolve tudo como estava. Não cobre quem está no meio de algo. O minuto do teste dura 0,3 s.
import { api } from "../js/data/api.js";
import { ate as aguardar, rodar } from "./_kit.js";

const caso = location.hash.slice(1) || "cena";
history.replaceState(null, "", `${location.pathname}#/ia`); // o caso veio no endereço; a tela é a inicial
localStorage.clear();
document.startViewTransition = undefined; // com o relógio adiantado do teste a passagem entre telas não termina: aqui a troca é na hora
const { renderIA } = await import("../js/ui/views/ia.js"), { iniciarDescanso, descansar } = await import("../js/ui/descanso.js");
const { enviar, limparConversa } = await import("../js/ui/assistente.js"), { h } = await import("../js/ui/dom.js");

let leituras = 0;
const chamadas = new Set(), anotar = (nome, resposta) => { api[nome] = async () => { chamadas.add(nome); return resposta; }; };
anotar("comercialOrcamentosAguardando", { orcamentos: [{ id: "o1" }, { id: "o2" }] });
anotar("mensagens", { mensagens: [{ id: "m1" }] });
anotar("gestaoPedidos", { prontos: [], abertos: [] });
api.radar = async () => { leituras += 1; return { alertas: [{ id: "a1", chave: "TESTE_ALERTA", setor_id: "vendas", severidade: "CRITICO", titulo: "Lead TESTE sem resposta" }], tarefas: [], setores: ["vendas"] }; };
let soltarResposta = () => {};
api.perguntarDiretor = async () => { chamadas.add("IA"); await new Promise((r) => { soltarResposta = r; }); return { id: "p1", conversa_id: "c1", ia: "fila" }; };

const eu = { nome: "Fernando TESTE", papel: "direcao" }, espera = (ms) => new Promise((r) => setTimeout(r, ms));
const tela = () => document.querySelector("dialog.descanso[open]");
async function ate(certo, oque) { await aguardar(certo); if (!certo()) throw new Error(oque); }
const mouse = (x, y) => dispatchEvent(new PointerEvent("pointermove", { clientX: x, clientY: y, bubbles: true }));

rodar(async (v) => {
  renderIA(v, new AbortController().signal, eu);
  const campo = v.querySelector(".as-campo");
  campo.focus();
  if (caso !== "segura") iniciarDescanso(() => eu, { minuto: 300, passo: 25 });
  if (caso === "cena") {
    await ate(tela, "parado na tela inicial: não entrou");
    await ate(() => tela().querySelector(".descanso-linha").textContent, "linha do que espera");
    const t = (c) => tela().querySelector(c).textContent;
    if (!/^\d\d:\d\d$/.test(t(".descanso-hora")) || !/^[a-zç-]+, \d{1,2} de [a-zç]+$/.test(t(".descanso-dia"))) throw new Error(`relógio: ${t(".descanso-hora")} / ${t(".descanso-dia")}`);
    if (t(".descanso-linha") !== "1 para fazer hoje · 2 orçamentos para aprovar") throw new Error(`linha: ${t(".descanso-linha")}`);
    if (tela().textContent.includes("Lead TESTE") || tela().querySelector("a, button")) throw new Error("só a contagem: quem passa perto da tela também lê");
    if (chamadas.has("IA")) throw new Error("a tela de descanso não pode usar IA");
    // tudo cabe na janela, com o núcleo no meio
    for (const e of tela().querySelectorAll(".descanso-nome, .descanso-cena > p, .descanso-dica")) {
      const r = e.getBoundingClientRect();
      if (r.width && (r.left < 0 || r.right > innerWidth || r.top < 0 || r.bottom > innerHeight)) throw new Error(`fora da janela: ${e.getAttribute("class")} ${Math.round(r.top)} a ${Math.round(r.bottom)}`);
    }
    if (tela().querySelector(".descanso-dica").getBoundingClientRect().top < tela().querySelector(".descanso-linha").getBoundingClientRect().bottom) throw new Error("a dica cobre a linha");
    return;
  }
  if (caso === "acorda") {
    await ate(tela, "não entrou");
    dispatchEvent(new KeyboardEvent("keydown", { key: "o", bubbles: true, cancelable: true }));
    await ate(() => !document.querySelector(".descanso"), "a tecla não acordou");
    if (campo.value !== "o" || document.activeElement !== campo || document.body.classList.contains("descansando")) throw new Error(`voltar como estava: "${campo.value}" ${document.activeElement?.className}`);
    campo.value = "";
    // com texto na caixa ela espera mais; vazia, entra de novo
    await ate(tela, "não entrou de novo");
    await espera(1100); // carência do mouse
    mouse(200, 200); mouse(206, 203);
    await espera(60);
    if (!tela()) throw new Error("mouse que treme não pode acordar");
    mouse(260, 240);
    await ate(() => !document.querySelector(".descanso"), "o mouse não acordou");
    // o toque que acorda não aperta o que está embaixo
    await descansar({ carencia: 0 });
    let apertou = 0;
    document.addEventListener("click", (e) => { if (!e.target.closest(".descanso")) apertou += 1; });
    tela().click();
    await ate(() => !document.querySelector(".descanso"), "o toque não acordou");
    if (apertou) throw new Error("o toque passou para a tela de baixo");
    // pedida por voz ou texto: abre pelo endereço da tela inicial
    history.replaceState(null, "", `${location.pathname}#/ia?descanso=1`);
    renderIA(h("div"), new AbortController().signal, eu);
    await ate(tela, "pedida pelo endereço");
    if (location.hash !== "#/ia") throw new Error(`o pedido ficou no endereço: ${location.hash}`);
    dispatchEvent(new Event("hashchange")); // um aviso abriu outra tela
    await ate(() => !document.querySelector(".descanso"), "trocar de tela não acordou");
    return;
  }
  // segura: nada disso pode ser coberto
  const parada = async (oque) => { await espera(500); if (tela()) throw new Error(`cobriu ${oque}`); };
  localStorage.setItem("veos.descanso", "0");
  iniciarDescanso(() => eu, { minuto: 300, passo: 25 });
  await parada("quem escolheu Nunca");
  localStorage.setItem("veos.descanso", "1");
  const janela = h("dialog", null, "busca aberta TESTE");
  document.body.append(janela); janela.showModal();
  await parada("uma janela aberta");
  janela.close(); janela.remove();
  const chegando = enviar("como está o caixa TESTE");
  await parada("uma resposta a caminho");
  soltarResposta(); await chegando;
  await parada("a resposta que acabou de chegar");
  limparConversa();
  v.querySelector(".ia2-mais").click();
  const escolha = v.querySelector("#ia2-descanso");
  if (escolha.value !== "1" || escolha.options.length !== 4) throw new Error(`escolha do tempo: ${escolha.value}`);
  escolha.value = "15"; escolha.dispatchEvent(new Event("change"));
  if (localStorage.getItem("veos.descanso") !== "15") throw new Error("o tempo escolhido fica guardado");
});
