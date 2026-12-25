// MOLDURA (25/12/2026): o menu, as abas da area e as telas recentes. Um toque no menu ja mostra as telas de cada area
// (antes: area, primeira tela, aba). O menu continua fechado ate a pessoa chamar (pedido do Fernando de 24/12/2026).
import { h } from "./dom.js";
import { icone } from "./icones.js";

const RECENTES = "veos.recentes";
const ler = () => { try { return JSON.parse(localStorage.getItem(RECENTES) ?? "[]"); } catch { return []; } };
/** Telas abertas por ultimo que o perfil ainda acessa: [{ href, rotulo, icone }]. */
export function telasRecentes(menu, n = 5) {
  const todas = new Map(menu.flatMap((s) => s.itens.map((i) => [i.href, { ...i, icone: s.icone }])));
  return ler().map((href) => todas.get(href)).filter(Boolean).slice(0, n);
}
export function lembrarTela(href) {
  if (!href || href === "#/ia") return;
  try { localStorage.setItem(RECENTES, JSON.stringify([href, ...ler().filter((x) => x !== href)].slice(0, 12))); } catch { /* sem armazenamento */ }
}

// ---------------------------------------------------------------- menu
const dedo = () => !matchMedia("(pointer: fine)").matches || innerWidth < 760;

/** Monta o menu e devolve marcar(area, aba): acende onde a pessoa esta e deixa a area dela aberta. */
export function montarMenu({ nav, rodape }, menu, eu, { buscar, aoSair }) {
  let ativa = null;
  const blocos = menu.map((s) => {
    const texto = h("span", { class: "nav-text" }, s.rotulo);
    if (s.itens.length === 1) return { id: s.id, el: h("div", { class: "nav-bloco" }, h("a", { class: "nav-link nav-area", href: s.itens[0].href, "data-area": s.id }, icone(s.icone), texto)) };
    const botao = h("button", { class: "nav-link nav-area", type: "button", "data-area": s.id, "aria-expanded": "false", "aria-controls": `nav-${s.id}` }, icone(s.icone), texto, icone("seta", "ico nav-seta"));
    const telas = h("div", { class: "nav-telas", id: `nav-${s.id}`, role: "group", "aria-label": s.rotulo }, h("p", { class: "nav-telas-titulo", "aria-hidden": "true" }, s.rotulo),
      s.itens.map((i) => h("a", { class: "nav-link nav-tela", href: i.href }, h("span", { class: "nav-text" }, i.rotulo))));
    let espera = 0;
    // mouse: passar por cima mostra as telas (com um respiro, para cruzar em diagonal); clicar abre a primeira
    botao.addEventListener("pointerenter", (e) => { if (e.pointerType === "mouse" && !dedo()) espera = setTimeout(() => abrir(s.id), 90); });
    botao.addEventListener("pointerleave", () => clearTimeout(espera));
    botao.addEventListener("click", (e) => {
      if (e.detail > 0 && !dedo()) { location.hash = s.itens[0].href; return; }
      abrir(ativa === s.id && dedo() ? null : s.id);
      if (ativa && dedo()) mostrar(botao.parentElement, "smooth");
      if (!dedo()) telas.querySelector("a")?.focus(); // teclado: Enter entra na lista
    });
    return { id: s.id, el: h("div", { class: "nav-bloco" }, botao, telas), botao };
  });
  function abrir(id) {
    ativa = id;
    for (const b of blocos) { b.el.classList.toggle("is-ativa", b.id === id); b.botao?.setAttribute("aria-expanded", String(b.id === id)); }
  }
  const areas = h("div", { class: "nav-areas" }, blocos.map((b) => b.el));
  /** Traz a area aberta para dentro da lista (no celular ela nasce abaixo da dobra). */
  function mostrar(el, behavior = "auto") {
    const a = areas.getBoundingClientRect(), r = el.getBoundingClientRect(), falta = r.bottom - (a.bottom - 26);
    if (falta > 0 || r.top < a.top) areas.scrollBy({ top: falta > 0 ? Math.min(falta, r.top - a.top) : r.top - a.top, behavior });
  }
  const campo = h("button", { class: "nav-busca", type: "button" }, icone("buscar"), h("span", null, "Buscar tela, cliente, orçamento…"), h("kbd", null, "Ctrl K"));
  campo.addEventListener("click", buscar);
  const ultimas = h("div", { class: "nav-recentes", role: "group", "aria-label": "Abertas por último" });
  nav.replaceChildren(campo, ultimas, areas);

  const nome = String(eu.nome ?? eu.email ?? "").trim(), iniciais = nome.split(/\s+/).filter((p) => /^\p{L}/u.test(p)).map((p) => p[0]).filter((_, i, l) => i === 0 || i === l.length - 1).join("").toUpperCase() || "V";
  const sair = h("button", { class: "as-botao", type: "button", "aria-label": "Sair do VEOS", title: "Sair do VEOS" }, icone("sair"));
  sair.addEventListener("click", aoSair);
  rodape.replaceChildren(h("a", { class: "nav-conta", href: "#/conta", title: `Minha conta · ${eu.email ?? ""}` }, h("span", { class: "nav-foto", "aria-hidden": "true" }, iniciais),
    h("span", { class: "nav-conta-texto" }, h("strong", null, nome || "Minha conta"), h("small", null, eu.email ?? ""))), sair);

  return function marcar(area, aba) {
    for (const a of nav.querySelectorAll(".nav-area, .nav-tela")) {
      const aqui = a.dataset.area ? a.dataset.area === area?.id : a.getAttribute("href") === aba;
      if (aqui) a.setAttribute("aria-current", a.dataset.area && a.tagName === "BUTTON" ? "true" : "page"); else a.removeAttribute("aria-current");
    }
    const r = telasRecentes(menu, 5).filter((x) => x.href !== aba).slice(0, 4);
    ultimas.replaceChildren(...(r.length ? [h("small", null, "Abertas por último"), ...r.map((x) => h("a", { class: "nav-recente", href: x.href }, x.rotulo))] : []));
    // no celular o menu nasce com todas as areas a vista (as telas da area atual ja sao as abas do topo)
    const varias = area && area.itens.length > 1;
    abrir(dedo() ? null : varias ? area.id : menu.find((s) => s.itens.length > 1)?.id ?? null);
    const aqui = blocos.find((b) => b.id === area?.id);
    if (aqui) mostrar(aqui.el);
  };
}

// ---------------------------------------------------------------- abas da area
const MAX_ABAS = 7;
/** Abas da area atual: cabem quantas a largura deixar (ate MAX_ABAS); o resto fica em "Mais". A atual sempre aparece. */
export function montarAbas(el, area, aba, signal) {
  const itens = area?.itens ?? [];
  el.hidden = itens.length < 2;
  if (el.hidden) return el.replaceChildren();
  const abas = itens.map((i) => h("a", { class: "subnav-aba", href: i.href, "aria-current": i.href === aba ? "page" : null }, i.rotulo, i.href === aba ? h("span", { class: "subnav-traco", "aria-hidden": "true" }) : null));
  const lista = h("div", { class: "subnav-lista", id: "subnav-lista", hidden: true });
  const botao = h("button", { class: "subnav-aba", type: "button", "aria-expanded": "false", "aria-controls": "subnav-lista" }, "Mais");
  const mais = h("div", { class: "subnav-mais" }, botao, lista);
  const abrir = (v) => { lista.hidden = !v; botao.setAttribute("aria-expanded", String(v)); };
  botao.addEventListener("click", (e) => { e.stopPropagation(); abrir(lista.hidden); });
  document.addEventListener("click", () => abrir(false), { signal });
  document.addEventListener("keydown", (e) => { if (e.key === "Escape" && !lista.hidden) { abrir(false); botao.focus(); } }, { signal });
  el.replaceChildren(...abas, mais);

  let largura = -1;
  function arrumar(forcar = false) {
    if (!forcar && el.clientWidth === largura) return;
    largura = el.clientWidth;
    for (const a of abas) a.hidden = false;
    mais.hidden = false;
    const estilo = getComputedStyle(el), livre = largura - parseFloat(estilo.paddingLeft) - parseFloat(estilo.paddingRight);
    const larg = abas.map((a) => a.offsetWidth + 2), total = larg.reduce((a, b) => a + b, 0);
    let dentro = new Set(abas.keys());
    if (total > livre || abas.length > MAX_ABAS + 1) {
      const atual = abas.findIndex((a) => a.hasAttribute("aria-current"));
      dentro = new Set(atual >= 0 ? [atual] : []);
      let soma = mais.offsetWidth + (atual >= 0 ? larg[atual] : 0);
      for (let k = 0; k < abas.length && dentro.size < MAX_ABAS; k++) { if (dentro.has(k)) continue; if (soma + larg[k] > livre) break; dentro.add(k); soma += larg[k]; }
    }
    abas.forEach((a, k) => { a.hidden = !dentro.has(k); });
    mais.hidden = dentro.size === abas.length;
    lista.replaceChildren(...itens.filter((_, k) => !dentro.has(k)).map((i) => h("a", { class: "novo-item", href: i.href }, i.rotulo)));
  }
  arrumar();
  const olho = new ResizeObserver(() => arrumar());
  olho.observe(el);
  document.fonts?.ready.then(() => { if (!signal.aborted) arrumar(true); }); // a letra certa muda a largura
  signal.addEventListener("abort", () => olho.disconnect());
}
