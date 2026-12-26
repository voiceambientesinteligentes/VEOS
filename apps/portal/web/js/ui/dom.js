// Apresentacao: construcao de DOM sem innerHTML. Texto sempre via textContent
// (createTextNode), atributos via setAttribute.

import { comNumero } from "../domain/format.js";

const SVG_NS = "http://www.w3.org/2000/svg";

// "3 pedido(s)" aparece como "3 pedidos". O que uma pessoa escreveu sai ao pe da letra: campo, opcao, mensagem pronta (pre),
// texto corrido (.zoho-texto) e o documento que alguem assina (contrato, termo e proposta montam dentro de aoPeDaLetra).
// O "R$" e a "seção" vao colados ao numero (espaco que nao quebra): no celular ficavam sozinhos no fim da linha.
let literal = false;
export function aoPeDaLetra(montar) {
  literal = true;
  try { return montar(); } finally { literal = false; }
}
const escrito = (el, t) => (literal || /^(textarea|option|pre)$/.test(el.localName) || el.classList.contains("zoho-texto") ? String(t) : comNumero(String(t)).replace(/(R\$|seção|seções) (?=\d)/g, "$1\u00a0"));

function apply(el, attrs) {
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v === undefined || v === null || v === false) continue;
    if (k === "class") el.setAttribute("class", v);
    else if (k === "text") el.textContent = escrito(el, v);
    else if (k === "dataset") Object.assign(el.dataset, v);
    else if (k === "style") el.style.cssText = v; // a CSP do site bloqueia o atributo style; pelo CSSOM ele vale
    else if (k.startsWith("on") && typeof v === "function") el.addEventListener(k.slice(2), v);
    else if (k === "value" && "value" in el) el.value = v;
    else if (k === "checked" || k === "disabled" || k === "selected") el[k] = Boolean(v);
    else el.setAttribute(k, v === true ? "" : String(v));
  }
}

function append(el, children) {
  for (const c of children.flat(Infinity)) {
    if (c === null || c === undefined || c === false) continue;
    el.append(c instanceof Node ? c : document.createTextNode(escrito(el, c)));
  }
}

export function h(tag, attrs, ...children) {
  const el = document.createElement(tag);
  apply(el, attrs);
  append(el, children);
  return el;
}

export function s(tag, attrs, ...children) {
  const el = document.createElementNS(SVG_NS, tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v === undefined || v === null) continue;
    if (k === "text") el.textContent = String(v);
    else el.setAttribute(k, String(v));
  }
  append(el, children);
  return el;
}

export function clear(el) {
  while (el.firstChild) el.firstChild.remove();
  return el;
}

/** append que pula null, undefined e false: o do navegador escreveria a palavra "null" na tela (tests/web/nulos.test.mjs confere). */
export function por(el, ...children) {
  append(el, children);
  return el;
}

export function pill(text, tone) {
  return h("span", { class: `pill tone-${tone || "neutral"}` }, h("span", { class: "dot", "aria-hidden": "true" }), text);
}

export function testTag() {
  return h("span", { class: "tag tag-test", title: "Dado sintético de teste" }, "TESTE");
}

export function simTag() {
  return h("span", { class: "tag tag-sim", title: "Resultado de simulação, não oficial" }, "SIMULAÇÃO");
}

export function panel({ title, subtitle, accent, actions } = {}, ...children) {
  return h(
    "section",
    { class: `panel${accent ? " panel-accent" : ""}` },
    title || actions
      ? h("div", { class: "panel-head" }, h("div", null, title ? h("h2", { class: "h3-like" }, title) : null, subtitle ? h("p", null, subtitle) : null), actions || null)
      : null,
    children,
  );
}

/** Tabela que a pessoa vai preenchendo (campos dentro, linhas que entram e saem do corpo): linha() poe em cada celula o nome da
 *  coluna, e no celular a linha vira cartao como nas outras tabelas. */
export function tabelaAberta(head, corpo, { align = [], caption } = {}) {
  return {
    el: h("div", { class: "table-wrap" }, h("table", { class: "table" }, caption ? h("caption", null, caption) : null,
      h("thead", null, h("tr", null, head.map((c, i) => h("th", { scope: "col", class: align[i] === "r" ? "r" : null }, c)))), corpo)),
    linha: (...celulas) => h("tr", null, celulas.map((c, i) => h("td", { class: align[i] === "r" ? "r num" : null, "data-rotulo": typeof head[i] === "string" ? head[i] : "" }, c))),
  };
}

export function table({ caption, head, rows, align = [] }) {
  const corpo = h("tbody"), t = tabelaAberta(head, corpo, { align, caption });
  append(corpo, rows.length ? rows.map((r) => t.linha(...r)) : [h("tr", null, h("td", { colspan: head.length, class: "muted", "data-rotulo": "" }, "Sem linhas."))]);
  return t.el;
}

export function stamp(text, tone) {
  return h("span", { class: `stamp tone-${tone || "neutral"}` }, text);
}

export function stat(label, figure, context) {
  return h("div", { class: "panel panel-tight stat" }, h("span", { class: "stat-label" }, label), h("span", { class: "stat-figure" }, figure), context ? h("span", { class: "stat-context" }, context) : null);
}

// Metodologia/fonte sempre disponivel, mas recolhida para nao poluir a tela.
export function method(summary, ...lines) {
  return h("details", { class: "method" }, h("summary", null, summary), h("div", null, lines.filter(Boolean).map((l) => (l instanceof Node ? l : h("span", null, l)))));
}

export function field(id, label, control, hint) {
  return h("div", { class: "field" }, h("label", { class: "field-label", for: id }, label), control, hint ? h("span", { class: "field-hint" }, hint) : null);
}

export function errorNotice(message) {
  return h("p", { class: "notice notice-risk", role: "alert" }, message);
}
