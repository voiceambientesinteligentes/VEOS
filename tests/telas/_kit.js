// Kit das telas simuladas: roda a tela com a API substituida por dados TESTE e grava o
// resultado em <body data-*> para o scripts/testar-telas.mjs ler (Edge headless --dump-dom).
// Confere: tela pronta, erros de JS, rolagem lateral, textos "null"/"undefined"/"NaN", palavra partida em botao, botao ou campo
// que sai do quadro, numero cortado no campo, mais de um botao de ouro a vista, aba escolhida escondida na faixa que rola, coluna de
// tabela escondida para o lado e codigo do sistema no texto.
import { abasAVista } from "../js/ui/abas.js";
import { tabelasQueCabem } from "../js/ui/tabelas.js";

// a tela cola o "R$" ao numero com um espaco que nao quebra (ui/dom.js): para quem compara texto, e um espaco comum
const texto = Object.getOwnPropertyDescriptor(Node.prototype, "textContent");
Object.defineProperty(Node.prototype, "textContent", { ...texto, get() { return texto.get.call(this)?.replace(/\u00a0/g, " ") ?? null; } });

const erros = [];
window.addEventListener("error", (e) => erros.push(String(e.message)));
window.addEventListener("unhandledrejection", (e) => erros.push(String(e.reason?.stack || e.reason)));

/** Palavra normal cortada ao meio num botao, rotulo ou etiqueta ("Ativida/de"): o espaco ficou apertado demais. */
function palavrasPartidas(raiz) {
  const achadas = new Set();
  for (const e of raiz.querySelectorAll("button, .btn, label, th, .stamp")) {
    if (!e.getClientRects().length) continue;
    const nos = document.createTreeWalker(e, NodeFilter.SHOW_TEXT);
    while (nos.nextNode()) {
      for (const m of nos.currentNode.data.matchAll(/\p{L}{3,20}/gu)) {
        const r = document.createRange();
        r.setStart(nos.currentNode, m.index); r.setEnd(nos.currentNode, m.index + m[0].length);
        if (new Set([...r.getClientRects()].filter((c) => c.width > 0.5).map((c) => Math.round(c.top))).size > 1) achadas.add(m[0]);
      }
    }
  }
  return [...achadas];
}

/** Botao ou campo que passa para fora do quadro onde esta (o que tem borda ou fundo): a coluna ficou estreita para ele. */
function foraDoQuadro(raiz) {
  const estilo = (e) => getComputedStyle(e), quadro = (e) => parseFloat(estilo(e).borderRightWidth) > 0 || !/, 0\)$/.test(estilo(e).backgroundColor);
  return [...raiz.querySelectorAll("button, input, select, textarea, .btn")].flatMap((e) => {
    if (!e.checkVisibility({ opacityProperty: true, visibilityProperty: true })) return [];
    let q = e.parentElement;
    while (q !== raiz && estilo(q).overflowX === "visible" && !quadro(q)) q = q.parentElement;
    const sobra = q === raiz || estilo(q).overflowX !== "visible" ? 0 : e.getBoundingClientRect().right - q.getBoundingClientRect().right;
    return sobra > 10 ? [`${(e.textContent.trim() || e.id || e.type).slice(0, 30)} (${Math.round(sobra)} px)`] : [];
  });
}

/** Numero maior que o campo: a pessoa le "1.25" onde esta escrito 1.250,00. */
function numerosCortados(raiz) {
  return [...raiz.querySelectorAll("input.num")].filter((e) => e.clientWidth && e.value && e.scrollWidth > e.clientWidth + 1).map((e) => `${e.value} (${(e.getAttribute("aria-label") || e.id).slice(0, 40)})`);
}

/** Caixa de escolha que nao mostra inteiro o que esta escolhido ("Venda ate 31/12/2026 (S") ou que passa de duas linhas (texto comprido demais). */
function escolhasCortadas(raiz) {
  return [...raiz.querySelectorAll("select")].filter((e) => e.checkVisibility({ opacityProperty: true, visibilityProperty: true })).flatMap((e) => {
    const c = getComputedStyle(e), linhas = (e.clientHeight - parseFloat(c.paddingTop) - parseFloat(c.paddingBottom)) / parseFloat(c.lineHeight);
    if (e.scrollWidth <= e.clientWidth + 1 && e.scrollHeight <= e.clientHeight + 1 && linhas < 2.6) return [];
    return [`${(e.selectedOptions[0]?.text ?? "").slice(0, 60)} [${(e.getAttribute("aria-label") || e.labels?.[0]?.textContent || e.id).trim().slice(0, 40)}] (${e.clientWidth} px, ${linhas.toFixed(1)} linhas)`];
  });
}

/** Campo comum que mostra pouco mais da metade do que esta escrito (o texto e uma frase, e o campo dela e o ui/frase.js), ou campo de frase que nao cresceu. */
function frasesCortadas(raiz) {
  return [...raiz.querySelectorAll("input:not(.num, [type], [list]), input[type='text']:not(.num, [list]), .frase")].filter((e) => e.clientWidth && e.value && (e.scrollWidth > e.clientWidth * 1.6 || (e.matches(".frase") && e.scrollHeight > e.clientHeight + 2))).map((e) => `${e.value.slice(0, 40)} (${(e.getAttribute("aria-label") || e.labels?.[0]?.textContent || e.id).trim().slice(0, 40)})`);
}

/** Dica dentro do campo vazio que nao cabe inteira ("Buscar por cliente ou num..."): encurte; explicacao maior vai embaixo do campo. */
function dicasCortadas(raiz) {
  return [...raiz.querySelectorAll("input[placeholder], textarea[placeholder]")].filter((e) => !e.value && e.placeholder && e.clientWidth && e.checkVisibility({ opacityProperty: true, visibilityProperty: true })).filter((e) => {
    e.value = e.placeholder; // mede a dica como se fosse texto e devolve o campo vazio
    const cortada = e.tagName === "TEXTAREA" ? e.scrollHeight > e.clientHeight + 2 : e.scrollWidth > e.clientWidth + 1;
    e.value = "";
    return cortada;
  }).map((e) => `${e.placeholder.slice(0, 60)} (${e.clientWidth} px)`);
}

/** Botoes de ouro a vista na primeira tela: e um por vez (docs/DESENHO.md, regra 2). O que esta fechado ou desligado nao conta. */
function botoesDeOuro() {
  document.getAnimations().forEach((a) => { if (a instanceof CSSTransition) a.finish(); }); // a cor muda aos poucos: vale a do fim
  return [...document.querySelectorAll("#view .btn-primary")].filter((e) => {
    const r = e.getBoundingClientRect(), [vermelho, , azul] = (getComputedStyle(e).backgroundColor.match(/[\d.]+/g) ?? []).map(Number);
    return !e.disabled && r.width && r.top < window.innerHeight && r.bottom > 0 && vermelho > 190 && azul < 130 && e.checkVisibility({ opacityProperty: true, visibilityProperty: true });
  }).map((e) => e.textContent.trim().slice(0, 40));
}

/** Aba escolhida que ficou escondida numa faixa que rola para o lado: a pessoa nao ve onde esta. */
function abaEscondida(raiz) {
  return [...raiz.querySelectorAll('.tab[aria-selected="true"], .in-aba[aria-selected="true"], .zoho-modulo.ativo')].filter((aba) => {
    const f = aba.parentElement.getBoundingClientRect(), a = aba.getBoundingClientRect();
    return a.width && (a.left < f.left - 1 || a.right > f.right + 1);
  }).map((aba) => aba.textContent.trim().slice(0, 40));
}

/** Tabela que esconde coluna para o lado: quem olha nao sabe que ha mais. A lista do Zoho (historico) fica de fora: tem as colunas que a pessoa escolhe. */
function colunasEscondidas(raiz) {
  return [...raiz.querySelectorAll(".table-wrap")].filter((q) => q.clientWidth && q.scrollWidth > q.clientWidth + 2 && !q.querySelector(".zoho-tabela")).map((q) => {
    const fora = [...q.querySelectorAll("thead th")].filter((t) => t.getBoundingClientRect().right > q.getBoundingClientRect().right + 2).map((t) => t.textContent || "(ação)");
    return `${fora.join(", ") || "tabela"} (${q.scrollWidth - q.clientWidth} px)`;
  });
}

/** Codigo do banco, situacao em ingles ou data ao contrario que chegou ao texto ("parcela_recebida", "accepted", "2026-12-26"): na tela vai palavra (docs/DESENHO.md,
 *  regra 6). Vale tambem para o que esta em painel fechado. */
function codigosNoTexto(raiz) {
  const achados = new Set(), nos = document.createTreeWalker(raiz, NodeFilter.SHOW_TEXT);
  while (nos.nextNode()) {
    if (nos.currentNode.parentElement.closest("pre, code, textarea")) continue;
    for (const m of nos.currentNode.data.matchAll(/(?<![\w@./:=&?-])(?:[a-z][a-z0-9]*(?:_[a-z0-9]+)+|veos(?:-[a-z]+)+|20\d\d-\d\d-\d\d|accepted|declined|expired|invoiced|overdue|unpaid|draft)(?![\w@/=-]|[.:]\w)/g)) achados.add(m[0]);
  }
  return [...achados];
}

/** Espera a tela se arrumar no quadro seguinte. No teste o relogio e adiantado (--virtual-time-budget) e so anda no tempo de verdade
 *  enquanto baixa um arquivo; por isso o fetch. */
export async function ate(certo, vezes = 80) {
  for (let i = 0; i < vezes && !certo(); i++) { await (await fetch("_site.css", { cache: "no-store" })).text(); await new Promise((r) => setTimeout(r, 15)); }
}

export async function rodar(fn, { esperar = 0 } = {}) {
  const b = document.body;
  abasAVista(document.getElementById("view")); // como no site (js/main.js)
  tabelasQueCabem(document.getElementById("view"));
  try {
    await fn(document.getElementById("view"));
    if (esperar) await new Promise((r) => setTimeout(r, esperar));
  } catch (e) {
    erros.push(String(e?.stack || e));
  }
  await document.fonts.ready; // mede com a letra do site, nao com a do navegador
  await new Promise((r) => setTimeout(r, 60));
  // e com a faixa de abas e as tabelas ja no lugar: elas se arrumam no quadro seguinte, que demora em computador ocupado
  await ate(() => !abaEscondida(document.getElementById("view")).length && !colunasEscondidas(document.getElementById("view")).length);
  const texto = document.getElementById("view").innerText;
  const ruins = (texto.match(/\b(?:null|undefined|NaN)+\b/g) || []);
  b.dataset.largura = String(window.innerWidth);
  b.dataset.overflow = String(document.documentElement.scrollWidth > window.innerWidth + 1);
  if (b.dataset.overflow === "true") {
    // quem estoura a largura (fora das tabelas, que rolam dentro do proprio quadro)
    b.dataset.largos = [...document.querySelectorAll("#view *")].filter((e) => e.getBoundingClientRect().right > window.innerWidth + 1 && !e.closest(".table-wrap"))
      .slice(0, 3).map((e) => `${e.tagName.toLowerCase()}.${String(e.className).split(" ")[0]} "${(e.textContent || "").trim().slice(0, 30)}"`).join("; ");
  }
  b.dataset.ruins = ruins.join(",");
  b.dataset.partidas = palavrasPartidas(document.getElementById("view")).slice(0, 5).join(", ");
  b.dataset.fora = foraDoQuadro(document.getElementById("view")).slice(0, 5).join(", ");
  b.dataset.cortados = numerosCortados(document.getElementById("view")).slice(0, 5).join(", ");
  b.dataset.frases = frasesCortadas(document.getElementById("view")).slice(0, 5).join(", ");
  b.dataset.escolhas = escolhasCortadas(document.getElementById("view")).slice(0, 5).join(", ");
  b.dataset.dicas = dicasCortadas(document.getElementById("view")).slice(0, 5).join(", ");
  b.dataset.aba = abaEscondida(document.getElementById("view")).join(", ");
  b.dataset.colunas = colunasEscondidas(document.getElementById("view")).slice(0, 3).join("; ");
  const ouro = botoesDeOuro();
  b.dataset.codigos = codigosNoTexto(document.getElementById("view")).slice(0, 8).join(", ");
  b.dataset.ouro = ouro.length > 1 ? ouro.slice(0, 5).join(" / ") : "";
  b.dataset.erros = erros.join(" | ").slice(0, 2000);
  b.dataset.pronto = "1";
}
