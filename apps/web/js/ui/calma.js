// MODO CALMO (24/12/2026, pedido do Fernando: "as paginas estao muito poluidas"): uma regra so, para todas as telas.
//   1. O titulo da pagina ja esta no topo: o painel que repete o titulo perde o cabecalho repetido.
//   2. A explicacao de cada painel fica atras do "?" (revelacao progressiva).
//   3. Tela com mais de dois paineis: so o primeiro de conteudo abre; os outros viram uma lista de titulos. Tocar abre, e o
//      VEOS lembra. Painel so de botoes e numeros vira uma barra sem caixa.
//   4. A legenda da tabela que so repete o titulo de cima sai da vista (o leitor de tela continua a dizer).
// Nada some: "Abrir tudo" mostra a tela inteira, e o que a pessoa abre ou cria (formulario, ficha) aparece aberto.
// Aviso de erro nunca fica recolhido.
import { legendaRepete, recolherQuais } from "../domain/calma.js";
import { h } from "./dom.js";

const CHAVE = "veos.calma.abertos";
const ler = () => { try { return JSON.parse(localStorage.getItem(CHAVE) ?? "{}"); } catch { return {}; } };
const gravar = (v) => { try { localStorage.setItem(CHAVE, JSON.stringify(v)); } catch { /* sem armazenamento */ } };
const CONTEUDO = "table, form, ul, ol, textarea, .notice, .table-wrap";
const igual = (a, b) => String(a ?? "").trim().toLowerCase() === String(b ?? "").trim().toLowerCase();

/** Liga o modo calmo numa tela. rota = chave da memoria; titulo = o que ja esta escrito no topo: texto, lista ou
 *  funcao (a ficha troca o titulo quando descobre o nome do que abriu); toque = onde a pessoa toca (os botoes da ficha ficam
 *  no topo, fora da tela). */
export function acalmar(root, { rota, titulo, toque = root, signal }) {
  let mexeu = false, agendado = 0;
  const vistos = new Map(); // titulo -> aberto?, para a tela que se redesenha continuar como estava
  const tudo = h("button", { class: "calma-tudo", type: "button", hidden: true }, "Abrir tudo");
  const doTopo = () => [...root.querySelectorAll(".panel")].filter((p) => !p.parentElement.closest(".panel, details, dialog, form") && p.closest("[data-calma='nao']") === null);
  const cabeca = (p) => p.querySelector(":scope > .panel-head"), nome = (p) => cabeca(p)?.querySelector("h2")?.dataset.titulo ?? cabeca(p)?.querySelector("h2")?.textContent.trim() ?? "";
  const lembrar = (t, aberto) => { const m = ler(); m[rota] = { ...m[rota], [t]: aberto }; gravar(m); };

  function por(p, aberto) {
    p.classList.toggle("recolhido", !aberto);
    cabeca(p)?.querySelector(".calma-abre")?.setAttribute("aria-expanded", String(aberto));
    vistos.set(nome(p), aberto);
    contar();
  }
  function contar() {
    const fechados = root.querySelectorAll(".panel.recolhido").length;
    tudo.hidden = fechados < 2;
    if (!tudo.isConnected && fechados > 1) root.append(tudo); else if (tudo.isConnected && root.lastElementChild !== tudo && fechados > 1) root.append(tudo);
  }
  const noTopo = () => [typeof titulo === "function" ? titulo() : titulo].flat();
  function legendas() {
    for (const c of root.querySelectorAll("caption:not([data-lida])")) {
      c.dataset.lida = "1";
      const p = c.closest(".panel"), antes = c.closest(".table-wrap")?.previousElementSibling, sem = !p || !nome(p) || cabeca(p).classList.contains("calma-repetido");
      const perto = [p && nome(p), c.closest("details")?.querySelector(":scope > summary")?.textContent, antes?.matches("h2, h3, h4") && antes.textContent, ...(sem ? noTopo() : [])];
      if (legendaRepete(c.textContent, perto.filter(Boolean))) c.classList.add("sr-only");
    }
  }
  function vestir(p) {
    const c = cabeca(p), t = c?.querySelector("h2");
    if (!t || p.dataset.calmo) return;
    p.dataset.calmo = "1";
    const texto = t.textContent.trim(), dica = c.querySelector(":scope > div:first-child > p");
    t.dataset.titulo = texto;
    if (noTopo().some((x) => igual(texto, x))) { c.classList.add("calma-repetido"); if (!c.querySelector(":scope > div:first-child ~ *")) c.classList.add("calma-so-titulo"); if (!p.querySelector(CONTEUDO)) p.classList.add("calma-barra"); return; }
    const botao = h("button", { class: "calma-abre", type: "button", "aria-expanded": "true" }, texto);
    t.replaceChildren(botao);
    botao.addEventListener("click", () => { const abrir = p.classList.contains("recolhido"); por(p, abrir); lembrar(texto, abrir); });
    if (dica && dica.textContent.trim().length > 40) {
      dica.hidden = true;
      const ajuda = h("button", { class: "calma-ajuda", type: "button", "aria-expanded": "false", "aria-label": `Sobre ${texto}`, title: dica.textContent.trim() }, "?");
      ajuda.addEventListener("click", () => { dica.hidden = !dica.hidden; ajuda.setAttribute("aria-expanded", String(!dica.hidden)); });
      t.append(ajuda);
    }
  }
  function aplicar() {
    agendado = 0;
    const novos = doTopo().filter((p) => !p.dataset.calmo);
    if (!novos.length) { legendas(); return contar(); }
    const todos = doTopo();
    todos.forEach(vestir);
    legendas();
    const uteis = todos.map((p) => ({ titulo: nome(p), util: !cabeca(p)?.classList.contains("calma-repetido"), alerta: Boolean(p.querySelector(".notice-risk")), aberto: p.dataset.calma === "aberto", fechado: p.dataset.calma === "fechado" }));
    // painel que repete o titulo e traz o conteudo da tela conta como o primeiro aberto
    const cheio = todos.some((p) => cabeca(p)?.classList.contains("calma-repetido") && p.querySelector(CONTEUDO));
    if (cheio) uteis.unshift({ titulo: "\u0000", util: true });
    const fechar = recolherQuais(uteis, ler()[rota]).slice(cheio ? 1 : 0);
    todos.forEach((p, i) => {
      if (!novos.includes(p) || !p.querySelector(".calma-abre")) return;
      const t = nome(p);
      por(p, vistos.has(t) ? vistos.get(t) : mexeu ? true : !fechar[i]);
    });
  }
  // resposta a um clique que caiu dentro de um painel recolhido (formulario, aviso, resultado): abre o painel
  let clique = 0;
  const pedeAbrir = (n) => n.nodeType === 1 && (n.matches("form, .notice, .panel, table") || n.querySelector("form, .notice, .panel, table"));
  const olho = new MutationObserver((ms) => {
    if (Date.now() - clique < 1500) for (const m of ms) { const p = m.target.nodeType === 1 && m.target.closest(".panel.recolhido"); if (p && [...m.addedNodes].some(pedeAbrir)) por(p, true); }
    if (!agendado) agendado = requestAnimationFrame(aplicar);
  });
  olho.observe(root, { childList: true, subtree: true });
  // depois do primeiro toque, o que aparece e resposta a pessoa: vem aberto
  const tocou = (e) => {
    if (e.target.closest(".calma-abre, .calma-ajuda, .calma-tudo")) return;
    mexeu = true; clique = Date.now();
    const p = e.target.closest(".panel.recolhido");
    if (p && e.target.closest("button, a, input, select, textarea")) por(p, true); // botao de acao no cabecalho
  };
  toque.addEventListener("click", tocou, { capture: true, signal });
  toque.addEventListener("change", tocou, { capture: true, signal });
  // a tela descobriu, depois de carregar, que este painel tem o que a pessoa veio buscar
  root.addEventListener("calma:abrir", (e) => { if (e.target.dataset.calmo && ler()[rota]?.[nome(e.target)] !== false) por(e.target, true); });
  tudo.addEventListener("click", () => { for (const p of root.querySelectorAll(".panel.recolhido")) por(p, true); });
  signal?.addEventListener("abort", () => { olho.disconnect(); if (agendado) cancelAnimationFrame(agendado); });
  aplicar();
}

/** O painel nasce aberto nesta tela, mesmo nao sendo o primeiro (ex.: cliente que ja tem instalacao). */
export function manterAberto(painel) { painel.dataset.calma = "aberto"; painel.dispatchEvent(new CustomEvent("calma:abrir", { bubbles: true })); }

/** O painel nasce recolhido nesta tela (ex.: formulario de criar embaixo de uma lista). */
export function comecarFechado(painel) { painel.dataset.calma = "fechado"; return painel; }

/** Mostra um elemento que pode estar dentro de painel recolhido (links para uma secao da tela). */
export function revelar(el) { const p = el?.closest?.(".panel.recolhido"); if (p) p.querySelector(".calma-abre")?.click(); return el; }
