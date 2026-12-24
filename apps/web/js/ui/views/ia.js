// IA VEOS: a TELA INICIAL do VEOS (24/12/2026, pedido do Fernando): so a conversa. Saudacao, campo com microfone e uma
// linha do que espera por ele. O resto (voz, exemplos, nova conversa) fica no botao "..."; as telas, no menu.
// A onda reage quando o VEOS escuta ou fala. Mesmo cerebro do chat flutuante (ui/assistente.js).
import { assinar, caixaDeEntrada, definirVoz, desenharMensagens, escolherVoz, estado, falar, ligarVoz, limparConversa, quandoFalar, vozesDisponiveis, vozLigada } from "../assistente.js";
import { api } from "../../data/api.js";
import { AMOSTRA_VOZ, dicaVoz, rotuloVoz } from "../../domain/voz.js";
import { h } from "../dom.js";
import { icone } from "../icones.js";
import { montarOnda } from "../onda.js";
import { CAPACIDADES } from "../../domain/capacidades.js";
import { prioridades } from "./hoje.js";

const PAUSA = 30 * 60_000; // conversa parada ha mais tempo: a tela abre limpa e a anterior fica a um toque
const saudacao = (h = new Date().getHours()) => (h < 12 ? "Bom dia" : h < 18 ? "Boa tarde" : "Boa noite");
const tentar = async (fn) => { try { return await fn(); } catch { return null; } };

/** Uma linha do que espera pela pessoa. Nada pendente = nada na tela. */
async function linhaDoAgora(alvo, eu, signal) {
  const [radar, fila, caixa] = await Promise.all([tentar(() => api.radar()), eu.papel === "direcao" ? tentar(() => api.comercialOrcamentosAguardando()) : null, tentar(() => api.mensagens("rascunho"))]);
  if (signal.aborted) return;
  const n = [[radar ? prioridades(radar, undefined, 1, eu.user_id, eu.papel).total : 0, (x) => `${x} para fazer hoje`, "#/hoje"],
    [fila?.orcamentos?.length ?? 0, (x) => `${x} orçamento${x > 1 ? "s" : ""} para aprovar`, "#/orcamentos"],
    [caixa?.mensagens?.length ?? 0, (x) => `${x} ${x > 1 ? "mensagens" : "mensagem"} para confirmar`, "#/mensagens"]].filter(([x]) => x > 0);
  alvo.replaceChildren(...n.map(([x, texto, href]) => h("a", { href }, texto(x))));
}

/** "O que posso pedir": rotinas de cada setor; tocar num exemplo coloca o texto na caixa para a pessoa ajustar. */
function painelCapacidades(campo) {
  let atual = CAPACIDADES[2]?.setor ?? CAPACIDADES[0].setor; // abre no Comercial
  const abas = h("div", { class: "ia2-cap-abas", role: "tablist", "aria-label": "Setor" });
  const lista = h("div", { class: "ia2-cap-lista" });
  const desenhar = () => {
    abas.replaceChildren(...CAPACIDADES.map((c) => h("button", { class: "ia2-cap-aba", type: "button", role: "tab", "aria-pressed": String(c.setor === atual), onclick: () => { atual = c.setor; desenhar(); } }, `${c.sigla} · ${c.nome}`)));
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
  const canvas = h("canvas", { class: "ia2-onda", "aria-hidden": "true" });
  const orbe = h("div", { class: "ia2-orbe" }, canvas);
  const lista = h("div", { class: "ia2-lista", "aria-live": "polite" });
  const { form, campo } = caixaDeEntrada({ grande: true, placeholder: "Fale ou escreva o que você precisa", aoOuvir: (v) => energia(v ? 0.7 : 0.12) });
  const pedidoDaUrl = new URLSearchParams(location.hash.split("?")[1] ?? "").get("pedido");
  if (pedidoDaUrl) campo.value = pedidoDaUrl;

  // ---- botao "...": voz, exemplos e nova conversa
  const seletor = h("select", { class: "select ia2-voz", id: "ia2-voz", "aria-label": "Voz do VEOS" });
  const vozBox = h("label", { class: "ia2-opcao" }, h("input", { type: "checkbox", checked: vozLigada() }), "Responder em voz");
  vozBox.firstChild.addEventListener("change", (e) => ligarVoz(e.target.checked));
  const ouvir = h("button", { class: "btn btn-ghost btn-mini", type: "button", title: "Ouvir uma amostra da voz escolhida" }, "Ouvir");
  ouvir.addEventListener("click", () => falar(AMOSTRA_VOZ, { forcar: true, voz: seletor.value || null }));
  const dica = h("p", { class: "ia2-nota", hidden: true });
  seletor.addEventListener("change", () => { definirVoz(seletor.value); falar(AMOSTRA_VOZ, { forcar: true, voz: seletor.value || null }); });
  const preencherVozes = () => {
    const vs = vozesDisponiveis();
    const atual = escolherVoz(vs);
    seletor.replaceChildren(...(vs.length ? vs : [{ name: "", lang: "" }]).map((v) => h("option", { value: v.name, selected: v.name === atual?.name }, rotuloVoz(v))));
    seletor.disabled = !vs.length;
    ouvir.disabled = !vs.length;
    const d = vs.length ? dicaVoz(vs) : null;
    dica.textContent = d ?? "";
    dica.hidden = !d;
  };
  const exemplos = h("div", { class: "ia2-exemplos", hidden: true }, painelCapacidades(campo));
  const verExemplos = h("button", { class: "ia2-item", type: "button" }, "O que posso pedir");
  const novo = h("button", { class: "ia2-item", type: "button" }, "Nova conversa");
  const opcoes = h("div", { class: "ia2-opcoes", id: "ia2-opcoes", hidden: true }, novo, verExemplos, h("hr"), vozBox, h("div", { class: "row" }, seletor, ouvir), dica,
    h("p", { class: "ia2-nota" }, "A voz é reconhecida pelo navegador; o VEOS não grava áudio."));
  const mais = h("button", { class: "as-botao ia2-mais", type: "button", "aria-label": "Opções da conversa", "aria-expanded": "false", "aria-controls": "ia2-opcoes" }, icone("pontos"));
  const abrirOpcoes = (v) => { opcoes.hidden = !v; mais.setAttribute("aria-expanded", String(v)); };
  mais.addEventListener("click", (e) => { e.stopPropagation(); abrirOpcoes(opcoes.hidden); });
  document.addEventListener("click", (e) => { if (!opcoes.contains(e.target)) abrirOpcoes(false); }, { signal });
  document.addEventListener("keydown", (e) => { if (e.key === "Escape" && !opcoes.hidden) { abrirOpcoes(false); mais.focus(); } }, { signal });
  novo.addEventListener("click", () => { limparConversa(); desde = new Date().toISOString(); abrirOpcoes(false); desenhar(); campo.focus(); });
  verExemplos.addEventListener("click", () => { exemplos.hidden = !exemplos.hidden; abrirOpcoes(false); });

  // conversa recente continua na tela; parada ha mais de 30 min, a tela abre limpa
  const ultima = estado().msgs.filter((m) => m.de !== "aviso").at(-1);
  let desde = ultima && Date.now() - Date.parse(ultima.em) < PAUSA ? "" : new Date().toISOString();
  const continuar = h("button", { class: "ia2-continuar", type: "button", hidden: !ultima || !desde }, "Continuar a última conversa");
  continuar.addEventListener("click", () => { desde = ""; desenhar(); });
  const agora = h("p", { class: "ia2-agora" });
  const vazio = h("div", { class: "ia2-vazio" }, h("h1", { class: "ia2-saudacao" }, `${saudacao()}${nome ? `, ${nome}` : ""}`), form, agora, continuar, exemplos);
  const rodape = h("div", { class: "ia2-rodape" });
  const coluna = h("div", { class: "ia2-coluna" }, orbe, lista, rodape);
  root.append(h("section", { class: "ia2", "aria-label": "IA VEOS" }, mais, opcoes, coluna));

  function desenhar() {
    const st = estado();
    const temConversa = st.msgs.some((m) => m.de !== "aviso" && m.em >= desde) || st.pensando;
    coluna.classList.toggle("ia2-com-conversa", Boolean(temConversa));
    if (!temConversa) {
      if (vazio.parentElement !== lista) lista.replaceChildren(vazio);
      rodape.replaceChildren();
      if (form.parentElement !== vazio) vazio.insertBefore(form, agora);
      return;
    }
    desenharMensagens(lista, { desde });
    if (form.parentElement !== rodape) { rodape.replaceChildren(form); campo.focus(); }
    rodape.scrollIntoView?.({ block: "end" });
  }
  const sair = assinar(desenhar);
  desenhar();
  linhaDoAgora(agora, eu, signal);
  preencherVozes();
  if ("speechSynthesis" in window) speechSynthesis.addEventListener?.("voiceschanged", preencherVozes, { signal });
  const onda = montarOnda(canvas, signal, { escala: 0.5 });
  if (!onda) orbe.classList.add("sem-webgl");
  const energia = (v) => onda?.definirEnergia(v);
  energia(0.12);
  quandoFalar((falando) => energia(falando ? 0.6 : 0.12));
  campo.focus();
  signal.addEventListener("abort", () => { sair(); quandoFalar(null); if ("speechSynthesis" in window) speechSynthesis.cancel(); });
}
