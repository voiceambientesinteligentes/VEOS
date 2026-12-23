// IA VEOS (tela cheia), no estilo de um app de conversa com IA: coluna central, saudacao grande quando
// vazia, caixa de texto arredondada com microfone e enviar, sugestoes, respostas em texto corrido.
// O orbe (onda WebGL) reage quando o VEOS escuta ou fala. Mesmo cerebro do chat flutuante
// (ui/assistente.js): telas abrem na hora; perguntas vao ao diretor certo pelo motor de IA do servidor.
import { assinar, caixaDeEntrada, definirVoz, desenharMensagens, enviar, escolherVoz, estado, falar, ligarVoz, limparConversa, quandoFalar, vozesDisponiveis, vozLigada } from "../assistente.js";
import { AMOSTRA_VOZ, dicaVoz, rotuloVoz } from "../../domain/voz.js";
import { h } from "../dom.js";
import { montarOnda } from "../onda.js";
import { CAPACIDADES } from "../../domain/capacidades.js";

const SUGESTOES = [
  ["Ache 3 escritórios de arquitetura em Balneário Camboriú, pegue os e-mails e prepare nossa apresentação", "Fazer · Comercial"],
  ["Como está a empresa hoje? O que precisa da minha atenção?", "Perguntar · Direção"],
  ["Abra um chamado: cliente João, Wi-Fi lento, prioridade alta", "Fazer · Pós-venda"],
  ["Quanto devo cobrar pela hora de mão de obra?", "Perguntar · Finanças"],
];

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
  return h("div", { class: "ia2-capacidades" }, h("small", null, "O que posso pedir (eu faço, você confirma o que sai para fora)"), abas, lista);
}

export function renderIA(root, signal, eu = {}, { embutida = false } = {}) {
  const nome = String(eu.nome ?? "").split(" ")[0];
  const canvas = h("canvas", { class: "ia2-onda", "aria-hidden": "true" });
  const orbe = h("div", { class: "ia2-orbe" }, canvas);
  const lista = h("div", { class: "ia2-lista", "aria-live": "polite" });
  const { form, campo } = caixaDeEntrada({ grande: true, placeholder: "Peça para fazer, pergunte ou abra uma tela… (Enter envia)", aoOuvir: (v) => energia(v ? 0.7 : 0.12) });
  const pedidoDaUrl = new URLSearchParams(location.hash.split("?")[1] ?? "").get("pedido");
  if (pedidoDaUrl && !embutida) campo.value = pedidoDaUrl;
  const sugestoes = h("div", { class: "ia2-sugestoes" }, SUGESTOES.map(([t, tag]) => {
    const b = h("button", { class: "ia2-sugestao", type: "button" }, h("small", null, tag), h("span", null, t));
    b.addEventListener("click", () => enviar(t));
    return b;
  }));
  // voz: escolha e liga/desliga
  const seletor = h("select", { class: "select ia2-voz", "aria-label": "Voz do VEOS" });
  const vozBox = h("label", { class: "ia2-opcao" }, h("input", { type: "checkbox", checked: vozLigada() }), "Responder em voz");
  vozBox.firstChild.addEventListener("change", (e) => ligarVoz(e.target.checked));
  const ouvir = h("button", { class: "btn btn-ghost btn-mini", type: "button", title: "Ouvir uma amostra da voz escolhida" }, "Ouvir");
  ouvir.addEventListener("click", () => falar(AMOSTRA_VOZ, { forcar: true, voz: seletor.value || null }));
  const dica = h("p", { class: "ia2-nota ia2-dica-voz", hidden: true });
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
  const novo = h("button", { class: "btn btn-ghost btn-mini", type: "button" }, "Nova conversa");
  novo.addEventListener("click", () => { if (confirm("Começar uma conversa nova? As anteriores continuam em Perguntar aos diretores.")) limparConversa(); });

  const vazio = h("div", { class: "ia2-vazio" },
    h("h1", { class: "ia2-saudacao" }, h("span", { class: "ia2-estrela", "aria-hidden": "true" }, "✦"), ` Como posso ajudar${nome ? `, ${nome}` : ""}?`),
    form, sugestoes,
    embutida ? null : painelCapacidades(campo),
    h("p", { class: "ia2-nota" }, "Peça para FAZER (“ache…”, “cadastre…”, “mande…”, “agende…”) e o diretor do setor executa no VEOS; e-mail só sai depois que você confirma. Pergunte para ter a opinião do diretor com os dados do VEOS (opinião, não decisão)."));
  const rodape = h("div", { class: "ia2-rodape" });
  const coluna = h("div", { class: "ia2-coluna" }, lista, rodape);
  root.append(h("section", { class: `ia2${embutida ? " ia2-embutida" : ""}`, "aria-label": "IA VEOS" },
    h("div", { class: "ia2-topo" }, orbe, h("div", { class: "ia2-topo-texto" }, h("strong", null, "VEOS"), h("small", null, "Assistente da VOICE")), h("div", { class: "ia2-topo-acoes" }, seletor, ouvir, vozBox, novo)),
    dica,
    coluna,
    h("p", { class: "ia2-privacidade" }, "Privacidade: o reconhecimento e a voz são do próprio navegador (o áudio pode ir ao Google no Chrome ou à Microsoft no Edge). O VEOS não grava áudio. Não fale dados pessoais de clientes.")));

  function desenhar() {
    const st = estado();
    // so avisos do Radar ainda nao e conversa: a saudacao fica e os avisos aparecem embaixo
    const temConversa = st.msgs.some((m) => m.de !== "aviso") || st.pensando;
    coluna.classList.toggle("ia2-com-conversa", Boolean(temConversa));
    if (!temConversa) {
      const avisos = st.msgs.filter((m) => m.de === "aviso").slice(-4);
      const caixaAvisos = avisos.length ? h("div", { class: "ia2-avisos" }, h("small", null, "Avisos"), avisos.map((m) => h("a", { class: "ia2-aviso", href: m.href ?? "#/radar" }, h("span", { class: "as-avatar as-avatar-aviso", "aria-hidden": "true" }, "!"), h("span", null, m.texto)))) : null;
      lista.replaceChildren(vazio, ...(caixaAvisos ? [caixaAvisos] : []));
      rodape.replaceChildren();
      if (form.parentElement !== vazio) vazio.insertBefore(form, sugestoes);
      return;
    }
    desenharMensagens(lista);
    if (form.parentElement !== rodape) rodape.replaceChildren(form);
  }
  const sair = assinar(desenhar);
  desenhar();
  preencherVozes();
  if ("speechSynthesis" in window) speechSynthesis.addEventListener?.("voiceschanged", preencherVozes, { signal });
  const onda = montarOnda(canvas, signal, { escala: 0.5 });
  if (!onda) orbe.classList.add("sem-webgl");
  const energia = (v) => onda?.definirEnergia(v);
  energia(0.12);
  quandoFalar((falando) => energia(falando ? 0.6 : 0.12));
  if (!embutida) campo.focus();
  signal.addEventListener("abort", () => { sair(); quandoFalar(null); if ("speechSynthesis" in window) speechSynthesis.cancel(); });
}
