// O GUIA DA CASA: a planta em que se toca e as frases de cada ambiente. O mesmo desenho serve ao link do cliente (guia/), à prévia
// da equipe e ao PDF. Recebe pronto o que domain/entrega_casa.js montou da ficha: aqui nada é inventado nem buscado.
import { h, s } from "./dom.js";
import { AVISO_SEGURANCA, CONTATO_VOICE, GARANTIA_MESES, instrucoesDoGuia } from "../domain/entrega_casa.js";

const CASA = "casa-toda";
const dataBR = (d) => String(d).slice(0, 10).split("-").reverse().join("/");
const falaNoAparelho = () => typeof speechSynthesis !== "undefined" && typeof SpeechSynthesisUtterance !== "undefined";
function ouvir(texto) {
  speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(texto);
  u.lang = "pt-BR"; u.rate = 0.95;
  speechSynthesis.speak(u);
}
const alto = () => s("svg", { viewBox: "0 0 24 24", width: 20, height: 20, fill: "none", stroke: "currentColor", "stroke-width": 1.6, "stroke-linecap": "round", "stroke-linejoin": "round", "aria-hidden": "true" }, s("path", { d: "M4 9.5h3.5L12 6v12l-4.5-3.5H4z M15.5 9.5a4 4 0 0 1 0 5 M18 7a7.5 7.5 0 0 1 0 10" }));

/** Os cômodos no lugar. Devolve { el, botoes: Map(id -> botão) }; a tela de arrumar usa o mesmo desenho. */
export function desenharPlanta(comodos, { fundo = "", rotulo = "Planta da casa: toque em um ambiente" } = {}) {
  const el = h("div", { class: `gc-planta${fundo ? " com-fundo" : ""}`, role: "group", "aria-label": rotulo }), botoes = new Map();
  if (fundo) { const img = h("img", { class: "gc-fundo", src: fundo, alt: "", draggable: "false" }); img.addEventListener("error", () => { img.remove(); el.classList.remove("com-fundo"); }); el.append(img); }
  for (const c of comodos) {
    const b = h("button", { class: "gc-comodo", type: "button", "aria-pressed": "false", dataset: { id: c.id } }, h("span", { class: "gc-nome" }, c.nome));
    posicionar(b, c); botoes.set(c.id, b); el.append(b);
  }
  return { el, botoes };
}
export function posicionar(b, c) { for (const [lado, k] of [["left", "x"], ["top", "y"], ["width", "w"], ["height", "h"]]) b.style[lado] = `${c[k]}%`; }

/** guia = guiaDaCasa(...). fundo = endereço da imagem da planta, quando a casa usa a dela. */
export function guiaInterativo(guia, { fundo = "" } = {}) {
  const comVoz = falaNoAparelho() && Boolean(guia.palavra), temCasa = guia.casa.itens.length || guia.casa.frases.length;
  const { el: planta, botoes } = desenharPlanta(guia.comodos, { fundo }), salas = new Map(), acesos = new Set();
  const resposta = h("p", { class: "gc-resposta", role: "status" });
  const nomeDe = new Map(guia.comodos.map((c) => [c.id, c.nome]));
  let pulso;
  const luz = () => { for (const [id, b] of botoes) b.classList.toggle("acesa", acesos.has(id)); };
  const pulsar = (ids) => { clearTimeout(pulso); for (const [id, b] of botoes) b.classList.toggle("toca", ids.includes(id)); pulso = setTimeout(() => { for (const b of botoes.values()) b.classList.remove("toca"); }, 1600); };
  const abrir = (id) => { for (const [k, x] of salas) x.classList.toggle("aberta", k === id); for (const [k, b] of botoes) b.setAttribute("aria-pressed", String(k === id)); todaCasa?.setAttribute("aria-pressed", String(id === CASA)); };
  const lista = (ids) => ids.map((k) => nomeDe.get(k)).filter(Boolean).join(", ");
  /** A frase tocada muda a luz da planta, como a casa faria: rotina e cena já dizem os cômodos; aparelho vale para o cômodo dele. */
  const efeito = (f, comodo) => {
    if (Array.isArray(f.acende)) return f;
    const ids = comodo ? [comodo] : f.luz === "toca" ? [] : [...nomeDe.keys()];
    return { acende: [], apaga: [], toca: [], [f.luz]: ids };
  };
  function responder(f, comodo) {
    const { acende, apaga, toca } = efeito(f, comodo), quais = (ids) => (ids.length > 1 && ids.length === nomeDe.size ? "casa toda" : lista(ids));
    for (const k of apaga) acesos.delete(k);
    for (const k of acende) acesos.add(k);
    luz(); pulsar(toca);
    resposta.textContent = [acende.length && `Acende: ${quais(acende)}.`, apaga.length && `Apaga: ${quais(apaga)}.`, toca.length && `Responde em: ${quais(toca)}.`].filter(Boolean).join(" ") || "Pronto.";
  }
  const linhaDaFrase = (f, comodo) => {
    const dizer = h("button", { class: "gc-frase", type: "button" }, `“${f.texto}”`), som = comVoz ? h("button", { class: "gc-ouvir", type: "button", "aria-label": `Ouvir: ${f.texto}` }, alto()) : null;
    dizer.addEventListener("click", () => { for (const x of raiz.querySelectorAll(".gc-frase.dita")) x.classList.remove("dita"); dizer.classList.add("dita"); responder(f, comodo); });
    som?.addEventListener("click", () => { ouvir(f.texto); responder(f, comodo); });
    return h("li", { class: "gc-linha" }, dizer, som, f.faz ? h("p", { class: "gc-faz" }, f.faz) : null);
  };
  function sala(id, nome, { itens, frases }) {
    const comodo = id === CASA ? null : id, vazio = !itens.length && !frases.length;
    const x = h("section", { class: "gc-sala", dataset: { id } }, h("h2", null, nome),
      vazio ? h("p", { class: "gc-suave" }, "Aqui, use o interruptor da parede.") : null,
      itens.map((i) => h("div", { class: "gc-aparelho" }, h("h3", null, i.nome), i.frases.length ? h("ul", { class: "gc-frases" }, i.frases.map((f) => linhaDaFrase(f, comodo))) : null)),
      frases.length ? h("div", { class: "gc-aparelho" }, h("h3", null, "Um pedido, várias coisas"), h("ul", { class: "gc-frases" }, frases.map((f) => linhaDaFrase(f, comodo)))) : null);
    salas.set(id, x);
    return x;
  }
  const todaCasa = temCasa && guia.comodos.length ? h("button", { class: "gc-toda", type: "button", "aria-pressed": "false" }, "Casa toda") : null;
  todaCasa?.addEventListener("click", () => { abrir(CASA); resposta.textContent = ""; });
  for (const c of guia.comodos) botoes.get(c.id).addEventListener("click", (e) => {
    const jaAberta = e.currentTarget.getAttribute("aria-pressed") === "true";
    if (jaAberta && acesos.has(c.id)) acesos.delete(c.id); else acesos.add(c.id);
    abrir(c.id); luz(); resposta.textContent = acesos.has(c.id) ? `Luz acesa: ${c.nome}.` : `Luz apagada: ${c.nome}.`;
  });
  const partes = [...guia.comodos.map((c) => sala(c.id, c.nome, c)), temCasa ? sala(CASA, "Casa toda", guia.casa) : null];
  const datas = [guia.entregue_em ? `Entregue em ${dataBR(guia.entregue_em)}` : "", guia.garantia_ate ? `Garantia até ${dataBR(guia.garantia_ate)}` : `Garantia de ${GARANTIA_MESES} meses a partir da entrega`].filter(Boolean).join(" · ");
  const raiz = h("article", { class: "gc", lang: "pt-BR" },
    h("div", { class: "gc-cabeca" }, h("p", { class: "gc-suave" }, "Guia da casa"), h("h1", null, guia.titulo || "Sua casa"), h("p", { class: "gc-suave gc-so-tela" }, guia.palavra ? "Toque em um ambiente para ver o que dizer." : "Toque em um ambiente para ver o que ele tem.")),
    guia.comodos.length || temCasa ? h("div", { class: "gc-corpo" },
      guia.comodos.length ? h("div", { class: "gc-lado" }, planta, h("div", { class: "gc-pe" }, todaCasa, resposta), h("p", { class: "gc-nota" }, "Planta ilustrativa, sem escala.")) : null,
      h("div", { class: "gc-salas" }, partes)) : h("p", { class: "gc-suave" }, "Os ambientes aparecem aqui quando os aparelhos da casa estiverem cadastrados."),
    guia.casa.sozinha.length ? h("section", { class: "gc-bloco" }, h("h2", null, "A casa faz sozinha"), h("ul", { class: "gc-lista" }, guia.casa.sozinha.map((x) => h("li", null, h("strong", null, x.nome), h("span", null, [x.quando, x.faz].filter(Boolean).join(": ")))))) : null,
    h("section", { class: "gc-bloco" }, h("h2", null, guia.palavra ? "Como falar" : "Como usar"), h("ul", { class: "gc-lista gc-curta" }, instrucoesDoGuia(guia).map((t) => h("li", null, t)), guia.com_seguranca ? h("li", null, AVISO_SEGURANCA) : null, comVoz ? h("li", { class: "gc-so-tela" }, "O alto-falante faz este aparelho dizer a frase. Se houver um Echo por perto, ele pode obedecer.") : null)),
    h("section", { class: "gc-bloco gc-ajuda" }, h("div", null, h("h2", null, "Precisa de ajuda?"), h("p", { class: "gc-suave" }, "VOICE Ambientes Inteligentes · ", h("span", { class: "gc-junto" }, CONTATO_VOICE.telefone)), h("p", { class: "gc-suave" }, datas)),
      h("div", { class: "gc-so-tela gc-acoes" }, h("a", { class: "gc-chama", href: CONTATO_VOICE.whatsapp, target: "_blank", rel: "noopener noreferrer" }, "Chamar no WhatsApp"), h("a", { class: "gc-liga", href: CONTATO_VOICE.ligar }, "Ligar"))));
  const primeiro = guia.comodos[0]?.id ?? (temCasa ? CASA : null);
  if (primeiro) { abrir(primeiro); if (primeiro !== CASA) { acesos.add(primeiro); luz(); } }
  return raiz;
}
