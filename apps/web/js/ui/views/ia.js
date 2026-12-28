// IA VEOS: a TELA INICIAL do VEOS. So a conversa (24/12/2026, pedido do Fernando): o nucleo, a saudacao, o campo com
// microfone e uma linha do que espera por ele. O resto (nova conversa, exemplos, a voz das respostas) fica no botao "..."; as telas, no menu.
// O nucleo e o botao de falar (25/12/2026): tocar nele abre o modo voz. As nove luzes em orbita sao os setores: dourada =
// tem algo esperando naquele setor. Mesmo cerebro da conversa da doca (ui/assistente.js).
import { abrirVoz, assinar, caixaDeEntrada, desenharMensagens, estado, estouVendo, limparConversa } from "../assistente.js";
import { api } from "../../data/api.js";
import { AMOSTRA_VOZ, DO_APARELHO, VOZES } from "../../domain/voz.js";
import { h } from "../dom.js";
import { assinarFala, botaoOuvir, destravarFala, escolherVoz, falar, faseDaFala, pararFala, vozEscolhida } from "../fala.js";
import { icone } from "../icones.js";
import { temVoz } from "../microfone.js";
import { ligado, ligarAvisos, pushSuportado } from "../notificar.js";
import { montarNucleo } from "../nucleo.js";
import { CAPACIDADES } from "../../domain/capacidades.js";
import { luzesDosSetores, prioridades } from "./hoje.js";

const PAUSA = 30 * 60_000; // conversa parada ha mais tempo: a tela abre limpa e a anterior fica a um toque
const saudacao = (h = new Date().getHours()) => (h < 12 ? "Bom dia" : h < 18 ? "Boa tarde" : "Boa noite");
const tentar = async (fn) => { try { return await fn(); } catch { return null; } };

/** Sem nenhum aparelho com aviso ligado, nada chega a pessoa com o VEOS fechado (28/12/2026): um toque liga. */
function botaoDosAvisos() {
  if (!pushSuportado() || Notification.permission === "denied" || ligado()) return null;
  const b = h("button", { class: "ia2-continuar", type: "button" }, "Receber avisos neste aparelho");
  b.addEventListener("click", async () => { b.disabled = true; b.textContent = "Toque em Permitir quando o navegador perguntar"; try { b.replaceWith(h("span", null, (await ligarAvisos()) ? "Avisos ligados neste aparelho" : "Este aparelho só avisa com o VEOS aberto")); } catch (e) { b.replaceWith(h("span", null, e.message)); } });
  return b;
}

/** Tela de descanso (ui/descanso.js): minutos parado ate ela entrar neste aparelho; 0 = nunca. */
export const minutosDoDescanso = () => Number(localStorage.getItem("veos.descanso") ?? 1);

/** O que espera pela pessoa, do mais importante ao menos: [texto, tela]. So leitura do banco, nada de IA; a tela de descanso usa a mesma lista. */
export async function oQueEspera(eu) {
  const [radar, fila, caixa, pedidos] = await Promise.all([tentar(() => api.radar()), eu.papel === "direcao" ? tentar(() => api.comercialOrcamentosAguardando()) : null, tentar(() => api.mensagens("rascunho")), tentar(() => api.gestaoPedidos())]);
  const linhas = [[(pedidos?.prontos ?? []).filter((p) => !p.visto).length, (x) => (x > 1 ? `${x} pedidos seus ficaram prontos` : "1 pedido seu ficou pronto"), "#/hoje"],
    [radar ? prioridades(radar, undefined, 1, eu.user_id, eu.papel).total : 0, (x) => `${x} para fazer hoje`, "#/hoje"],
    [fila?.orcamentos?.length ?? 0, (x) => `${x} orçamento${x > 1 ? "s" : ""} para aprovar`, "#/orcamentos"],
    [caixa?.mensagens?.length ?? 0, (x) => `${x} ${x > 1 ? "mensagens" : "mensagem"} para confirmar`, "#/mensagens"],
    [pedidos?.abertos?.length ?? 0, (x) => `${x} ${x > 1 ? "pedidos seus ainda não saíram" : "pedido seu ainda não saiu"}`, "#/hoje"]].filter(([x]) => x > 0).map(([x, texto, href]) => [texto(x), href]);
  return { radar, linhas };
}
/** Uma linha na tela inicial. Nada pendente = nada na tela. */
async function linhaDoAgora(alvo, eu, signal, nucleo) {
  const { radar, linhas } = await oQueEspera(eu);
  if (signal.aborted) return;
  if (radar) nucleo.setores(luzesDosSetores(radar, eu));
  alvo.replaceChildren(...[...linhas.map(([texto, href]) => h("a", { href }, texto)), botaoDosAvisos()].filter(Boolean));
}

/** "O que posso pedir": rotinas de cada setor; tocar num exemplo coloca o texto na caixa para a pessoa ajustar. */
function painelCapacidades(campo) {
  let atual = CAPACIDADES[2]?.setor ?? CAPACIDADES[0].setor; // abre no Comercial
  const abas = h("div", { class: "ia2-cap-abas", role: "group", "aria-label": "Setor" });
  const lista = h("div", { class: "ia2-cap-lista" });
  const desenhar = () => {
    abas.replaceChildren(...CAPACIDADES.map((c) => h("button", { class: "ia2-cap-aba", type: "button", "aria-pressed": String(c.setor === atual), onclick: () => { atual = c.setor; desenhar(); } }, c.nome)));
    const c = CAPACIDADES.find((x) => x.setor === atual);
    lista.replaceChildren(...c.itens.map((i) => h("button", { class: "ia2-cap-item", type: "button", title: "Colocar na caixa para ajustar e enviar",
      onclick: () => { campo.value = i.pedido; campo.dispatchEvent(new Event("input")); campo.focus(); } },
      h("span", null, i.pedido), h("small", null, i.faz, i.precisa === "gmail" ? h("span", { class: "ia2-cap-gmail" }, " · usa o Gmail conectado") : i.precisa === "envio" ? h("span", { class: "ia2-cap-gmail" }, " · sai pela Brevo ou pelo Gmail conectado") : i.precisa === "tela" ? " · a última etapa é sua, na tela" : null))));
  };
  desenhar();
  return h("div", { class: "ia2-capacidades" }, abas, lista);
}

export function renderIA(root, signal, eu = {}) {
  const nome = String(eu.nome ?? "").split(" ")[0];
  const orbe = h("button", { class: "ia2-orbe", type: "button", "aria-label": temVoz ? "Falar com o VEOS" : "Escrever para o VEOS", title: temVoz ? "Toque para falar (Ctrl + Espaço)" : null });
  const lista = h("div", { class: "ia2-lista", "aria-live": "polite" });
  const { form, campo } = caixaDeEntrada({ grande: true, placeholder: innerWidth < 480 ? "Fale ou escreva" : "Fale ou escreva o que você precisa" });
  const daUrl = new URLSearchParams(location.hash.split("?")[1] ?? "");
  if (daUrl.get("pedido")) campo.value = daUrl.get("pedido");
  const descansar = () => import("../descanso.js").then((m) => m.descansar({ carencia: 2500 })).catch(() => {});
  if (daUrl.has("descanso")) { history.replaceState(null, "", "#/ia"); descansar(); } // "mostre a tela de descanso"
  orbe.addEventListener("click", () => (temVoz ? abrirVoz() : campo.focus()));

  // ---- botao "...": nova conversa, exemplos e a voz das respostas (trocar ja toca a amostra; vale em todos os aparelhos da pessoa)
  const seletor = h("select", { class: "select", id: "ia2-voz" }, ["Femininas", "Masculinas"].map((g) => h("optgroup", { label: g }, VOZES.filter((v) => v.grupo === g).map((v) => h("option", { value: v.id }, `${v.numero} · ${v.jeito}`)))),
    h("hr"), h("option", { value: DO_APARELHO }, "Voz do aparelho"));
  seletor.addEventListener("change", () => { escolherVoz(seletor.value); falar(AMOSTRA_VOZ, { id: "amostra" }); });
  // tela de descanso: quando ela entra sozinha neste aparelho, e um jeito de ver agora
  const descanso = h("select", { class: "select", id: "ia2-descanso" }, [["1", "Depois de 1 minuto parado"], ["5", "Depois de 5 minutos parado"], ["15", "Depois de 15 minutos parado"], ["0", "Nunca"]].map(([v, t]) => h("option", { value: v }, t)));
  descanso.addEventListener("change", () => localStorage.setItem("veos.descanso", descanso.value));
  const verDescanso = h("button", { class: "ia2-item", type: "button" }, "Ver a tela de descanso");
  const exemplos = h("div", { class: "ia2-exemplos", hidden: true }, painelCapacidades(campo));
  const verExemplos = h("button", { class: "ia2-item", type: "button" }, "O que posso pedir");
  const novo = h("button", { class: "ia2-item", type: "button" }, "Nova conversa");
  const opcoes = h("div", { class: "ia2-opcoes", id: "ia2-opcoes", hidden: true }, novo, verExemplos, h("hr"), h("label", { for: "ia2-voz" }, "Voz das respostas"), seletor, botaoOuvir(AMOSTRA_VOZ, "amostra"),
    h("p", { class: "ia2-nota" }, "A voz é reconhecida pelo navegador; o VEOS não grava áudio."),
    h("hr"), h("label", { for: "ia2-descanso" }, "Tela de descanso"), descanso, verDescanso);
  const mais = h("button", { class: "as-botao ia2-mais", type: "button", "aria-label": "Opções da conversa", "aria-expanded": "false", "aria-controls": "ia2-opcoes" }, icone("pontos"));
  const abrirOpcoes = (v) => { opcoes.hidden = !v; mais.setAttribute("aria-expanded", String(v)); if (v) { seletor.value = vozEscolhida(); descanso.value = String(minutosDoDescanso()); } };
  mais.addEventListener("click", (e) => { e.stopPropagation(); destravarFala(); abrirOpcoes(opcoes.hidden); }); // no iPhone, escolher na lista nao vale como toque para tocar som
  document.addEventListener("click", (e) => { if (!opcoes.contains(e.target)) abrirOpcoes(false); }, { signal });
  document.addEventListener("keydown", (e) => { if (e.key === "Escape" && !opcoes.hidden) { abrirOpcoes(false); mais.focus(); } }, { signal });
  verDescanso.addEventListener("click", () => { abrirOpcoes(false); descansar(); });
  novo.addEventListener("click", () => { limparConversa(); desde = new Date().toISOString(); exemplos.hidden = true; abrirOpcoes(false); desenhar(); campo.focus(); });
  verExemplos.addEventListener("click", () => {
    const mostrar = exemplos.hidden || !exemplos.isConnected;
    exemplos.hidden = !mostrar;
    abrirOpcoes(false);
    if (!mostrar) return;
    const conversando = !vazio.isConnected;
    if (conversando) lista.append(exemplos); // embaixo da ultima mensagem
    exemplos.scrollIntoView?.({ block: conversando ? "start" : "nearest", behavior: "smooth" });
  });

  const mouse = matchMedia("(pointer: fine)").matches; // no celular o teclado cobriria a tela: so abre para quem ja estava escrevendo
  // conversa recente continua na tela; parada ha mais de 30 min, a tela abre limpa
  const ultima = estado().msgs.filter((m) => m.de !== "aviso").at(-1);
  let desde = ultima && Date.now() - Date.parse(ultima.em) < PAUSA ? "" : new Date().toISOString();
  const continuar = h("button", { class: "ia2-continuar", type: "button", hidden: !ultima || !desde }, "Continuar a última conversa");
  continuar.addEventListener("click", () => { desde = ""; desenhar(); });
  const agora = h("p", { class: "ia2-agora" });
  const cumprimento = () => `${saudacao()}${nome ? `, ${nome}` : ""}`, titulo = h("h1", { class: "ia2-saudacao" }, cumprimento());
  const vazio = h("div", { class: "ia2-vazio" }, titulo, form, agora, continuar, exemplos);
  const rodape = h("div", { class: "ia2-rodape" });
  const coluna = h("div", { class: "ia2-coluna" }, orbe, lista, rodape);
  root.append(h("section", { class: "ia2", "aria-label": "IA VEOS" }, mais, opcoes, coluna));

  const nucleo = montarNucleo(orbe, signal, { raio: 0.46 });
  const pintarNucleo = () => nucleo.estado(faseDaFala() === "falando" ? "falando" : estado().pensando ? "pensando" : "repouso");

  function desenhar() {
    const st = estado();
    pintarNucleo();
    const temConversa = st.msgs.some((m) => m.de !== "aviso" && m.em >= desde) || st.pensando;
    coluna.classList.toggle("ia2-com-conversa", Boolean(temConversa));
    if (!temConversa) {
      if (vazio.parentElement !== lista) lista.replaceChildren(vazio);
      rodape.replaceChildren();
      if (form.parentElement !== vazio) vazio.insertBefore(form, agora);
      if (exemplos.parentElement !== vazio) vazio.append(exemplos);
      return;
    }
    if (form.parentElement !== rodape) { const digitava = document.activeElement === campo; rodape.replaceChildren(form); if (digitava || mouse) campo.focus({ preventScroll: true }); }
    desenharMensagens(lista, { desde });
  }
  const soltar = [estouVendo(), assinar(desenhar), assinarFala(({ nivel }) => { if (nivel === null) pintarNucleo(); nucleo.nivel(nivel); })];
  desenhar();
  linhaDoAgora(agora, eu, signal, nucleo);
  addEventListener("veos:voltou", () => { titulo.textContent = cumprimento(); linhaDoAgora(agora, eu, signal, nucleo); }, { signal }); // horas na tela de descanso: "Bom dia" e os numeros de agora
  addEventListener("veos:escrever", (e) => { if (e.detail) { campo.value = e.detail; campo.dispatchEvent(new Event("input")); } campo.focus(); }, { signal });
  if (mouse) campo.focus({ preventScroll: true });
  signal.addEventListener("abort", () => { soltar.forEach((f) => f()); if (!estado().abrindoTela) pararFala(); });
}
