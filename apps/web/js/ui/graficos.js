// GRAFICOS INTERATIVOS do painel (29/12/2026): colunas, linhas, rosca, anel, barras deitadas e a linha pequena dos cartoes. SVG puro, sem biblioteca.
// Todos respondem ao mouse, ao dedo e ao teclado; os de coluna e linha trazem a mesma informacao em tabela.
// Cores (css/inicio.css, .c-azul .c-ouro .c-violeta .c-risco): conferidas para daltonismo e contraste no fundo escuro. O texto nunca leva a cor da serie.
// O desenho usa a largura real do quadro (ResizeObserver): a letra do eixo tem o mesmo tamanho no celular e no computador.
import { clear, h, por, s, table } from "./dom.js";
import { contarAte, reduzido } from "./movimento.js";

let serie = 0; // nome unico para cada degrade
/** Tres marcas redondas, com pouca sobra acima do maior valor. contagem: so numero inteiro. */
function escala(max, contagem) {
  if (!(max > 0)) return { topo: 1, marcas: [] };
  const alvo = max / 3, base = 10 ** Math.floor(Math.log10(alvo));
  const passo = contagem ? Math.ceil(alvo) : [1, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10].map((m) => m * base).find((p) => p >= alvo * 0.9999);
  return { topo: passo * 3, marcas: [passo, passo * 2, passo * 3] };
}
const chave = (cor, linha = false) => h("i", { class: `gr-chave${linha ? " gr-chave-linha" : ""} c-${cor}`, "aria-hidden": "true" });

function coluna(x, y0, largura, altura, classe, redondo = true) {
  const r = redondo ? Math.min(4, largura / 2, altura) : 0, y = y0 - altura;
  return s("path", { class: classe, d: `M${x},${y0}V${y + r}Q${x},${y} ${x + r},${y}H${x + largura - r}Q${x + largura},${y} ${x + largura},${y + r}V${y0}Z` });
}

/**
 * Colunas e linhas no mesmo eixo. series: [{ nome, valores, cor, tipo: "coluna" | "area" | "tracejada" }] (null = sem dado);
 * referencia: { nome, valor }; destaque: indice em evidencia; aoEscolher(i): tocar abre aquele mes ou dia (no dedo, o segundo toque).
 */
export function grafico({ titulo, chaves, rotulo, nome = rotulo, coluna1 = "Período", series, referencia = null, formatar, compacto = formatar, altura = 240, empilhar = false, contagem = false, destaque = -1, aoEscolher = null, podeEscolher = () => true, convite = "abrir" }) {
  const dica = h("div", { class: "gr-dica", "aria-live": "polite", hidden: true });
  const palco = h("div", { class: "gr-palco", tabindex: "0", role: "group", "aria-label": `${titulo}. Use as setas para percorrer.` }, dica);
  palco.style.minHeight = `${altura}px`; palco.style.maxHeight = `${Math.round(altura * 1.5)}px`; // cresce ate preencher o quadro ao lado de outro mais alto
  const colunas = series.filter((x) => x.tipo === "coluna"), linhas = series.filter((x) => x.tipo !== "coluna"), n = chaves.length;
  const numero = (v) => (v === null || v === undefined ? null : Number(v));
  const pilha = (i) => colunas.reduce((t, x) => t + (numero(x.valores[i]) ?? 0), 0);
  const maior = Math.max(0, numero(referencia?.valor) ?? 0, ...linhas.flatMap((x) => x.valores.map((v) => numero(v) ?? 0)), ...(empilhar ? chaves.map((_, i) => pilha(i)) : colunas.flatMap((x) => x.valores.map((v) => numero(v) ?? 0))));
  const { topo: teto, marcas } = escala(maior, contagem), id = `gr${++serie}`;
  const esq = 50, dir = 10, cima = 16, base = 26;
  let W = 0, A = altura, svg = null, guia = null, atual = -1, primeira = true;
  const passo = () => (W - esq - dir) / n, meio = (i) => esq + (i + 0.5) * passo();
  const y = (v) => cima + (A - cima - base) * (1 - v / teto);
  let y0 = A - base;

  function desenhar() {
    const larg = passo(), cada = Math.max(1, Math.ceil((Math.max(...chaves.map((c) => rotulo(c).length)) * 7 + 10) / larg)), lado = empilhar || !colunas.length ? 1 : colunas.length;
    const lc = Math.max(2, Math.min(22, (larg * 0.72 - 2 * (lado - 1)) / lado));
    const partes = [s("defs", null, linhas.filter((x) => x.tipo === "area").map((x) => s("linearGradient", { id: `${id}-${x.cor}`, x1: 0, x2: 0, y1: 0, y2: 1, class: `c-${x.cor}` }, s("stop", { offset: 0, class: "gr-de" }), s("stop", { offset: 1, class: "gr-ate" })))),
      marcas.map((m) => [s("line", { x1: esq, x2: W - dir, y1: y(m), y2: y(m), class: "gr-grade" }), s("text", { x: esq - 8, y: y(m) + 4, class: "gr-eixo", "text-anchor": "end" }, compacto(m))]),
      destaque >= 0 ? s("rect", { x: esq + destaque * larg, y: cima, width: larg, height: y0 - cima, rx: 4, class: "gr-aqui" }) : null,
      s("line", { x1: esq, x2: W - dir, y1: y0, y2: y0, class: "gr-base" })];
    guia = s("g", { class: "gr-guia" }); partes.push(guia);
    chaves.forEach((c, i) => {
      if (empilhar) {
        let pe = y0; const vivas = colunas.filter((x) => numero(x.valores[i]) > 0);
        vivas.forEach((x, k) => { const alto = Math.max(2, y0 - y(numero(x.valores[i])) - (k ? 2 : 0)); if (k) pe -= 2; partes.push(coluna(meio(i) - lc / 2, pe, lc, alto, `gr-coluna c-${x.cor}`, k === vivas.length - 1)); pe -= alto; });
      } else colunas.forEach((x, k) => { const v = numero(x.valores[i]); if (v > 0) partes.push(coluna(meio(i) - (lc * lado + 2 * (lado - 1)) / 2 + k * (lc + 2), y0, lc, Math.max(2, y0 - y(v)), `gr-coluna c-${x.cor}`)); });
      if (i % cada === 0) partes.push(s("text", { x: meio(i), y: A - 7, class: `gr-eixo${i === destaque ? " gr-eixo-aqui" : ""}`, "text-anchor": "middle" }, rotulo(c)));
    });
    if (referencia?.valor > 0) partes.push(s("line", { x1: esq, x2: W - dir, y1: y(referencia.valor), y2: y(referencia.valor), class: "gr-meta" }));
    for (const x of linhas) {
      const pts = x.valores.map((v, i) => [meio(i), numero(v)]).filter(([, v]) => v !== null).map(([px, v]) => [px, y(v)]);
      if (!pts.length) continue;
      const d = `M${pts.map((p) => p.map((v) => v.toFixed(1)).join(",")).join("L")}`, fim = pts.at(-1);
      if (x.tipo === "area") partes.push(s("path", { d: `${d}L${fim[0]},${y0}L${pts[0][0]},${y0}Z`, class: "gr-area", fill: `url(#${id}-${x.cor})` }));
      partes.push(s("path", { d, class: `gr-linha c-${x.cor}${x.tipo === "tracejada" ? " gr-tracejada" : ""}`, ...(x.tipo === "area" ? { pathLength: 1 } : {}) }));
      if (x.tipo === "area") partes.push(s("circle", { cx: fim[0], cy: fim[1], r: 5, class: `gr-ponto c-${x.cor}` }));
    }
    // tudo zerado: o grafico continua desenhado, com o zero grande e a linha branca pulsando (pedido dele, 02/01/2027)
    if (!(maior > 0)) partes.push(s("line", { x1: esq, x2: W - dir, y1: y0, y2: y0, class: "gr-zero" }), s("text", { x: (esq + W - dir) / 2, y: cima + (y0 - cima) / 2 + 14, class: "gr-zero-num", "text-anchor": "middle" }, formatar(0).replace(/,00$/, "")));
    if (referencia?.valor > 0) partes.push(s("text", { x: esq + 6, y: y(referencia.valor) - 7 < 10 ? y(referencia.valor) + 15 : y(referencia.valor) - 7, class: "gr-meta-nome" }, `${referencia.nome} · ${compacto(referencia.valor)}`)); // por cima das linhas
    const novo = s("svg", { width: W, height: A, viewBox: `0 0 ${W} ${A}`, class: `gr${primeira && !reduzido() ? " gr-entra" : ""}`, "aria-hidden": "true" }, partes);
    if (svg) svg.replaceWith(novo); else palco.prepend(novo);
    svg = novo; primeira = false;
    if (atual >= 0) mostrar(atual);
  }
  function mostrar(i) {
    atual = i;
    clear(guia).append(s("rect", { x: esq + i * passo(), y: cima, width: passo(), height: y0 - cima, rx: 4, class: "gr-faixa" }), s("line", { x1: meio(i), x2: meio(i), y1: cima, y2: y0, class: "gr-fio" }),
      ...linhas.filter((x) => x.tipo === "area" && numero(x.valores[i]) !== null).map((x) => s("circle", { cx: meio(i), cy: y(numero(x.valores[i])), r: 5, class: `gr-ponto c-${x.cor}` })));
    por(clear(dica), h("strong", null, nome(chaves[i])),
      series.map((x) => h("span", { class: "gr-dica-linha" }, chave(x.cor, x.tipo !== "coluna"), h("span", null, x.nome), h("b", null, numero(x.valores[i]) === null ? "—" : formatar(x.valores[i])))),
      referencia ? h("span", { class: "gr-dica-linha" }, h("i", { class: "gr-chave gr-chave-meta", "aria-hidden": "true" }), h("span", null, referencia.nome), h("b", null, formatar(referencia.valor))) : null,
      aoEscolher && podeEscolher(chaves[i]) ? h("em", null, `Toque para ${convite}`) : null);
    dica.hidden = false;
    const larguraDica = dica.offsetWidth, x = meio(i);
    dica.style.left = `${Math.max(0, Math.min(W - larguraDica, x > W / 2 ? x - larguraDica - 14 : x + 14))}px`;
  }
  const sumir = () => { atual = -1; dica.hidden = true; if (guia) clear(guia); };
  const onde = (e) => Math.max(0, Math.min(n - 1, Math.floor((e.clientX - palco.getBoundingClientRect().left - esq) / passo())));
  const escolher = (i) => { if (aoEscolher && i >= 0 && podeEscolher(chaves[i])) aoEscolher(chaves[i]); };
  let dedo = null; // no toque, o primeiro mostra os valores e o segundo, no mesmo lugar, abre
  palco.addEventListener("pointermove", (e) => { if (W) mostrar(onde(e)); });
  palco.addEventListener("pointerdown", (e) => { if (!W) return; const i = onde(e); dedo = e.pointerType === "mouse" || i === atual ? i : null; mostrar(i); });
  palco.addEventListener("pointerleave", (e) => { if (e.pointerType === "mouse") sumir(); });
  palco.addEventListener("click", (e) => { if (W && dedo !== null && dedo === onde(e)) escolher(dedo); });
  palco.addEventListener("blur", sumir);
  palco.addEventListener("keydown", (e) => {
    const vai = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
    if (vai) { e.preventDefault(); mostrar(Math.max(0, Math.min(n - 1, atual < 0 ? (destaque >= 0 ? destaque : 0) : atual + vai))); }
    else if (e.key === "Enter") escolher(atual);
    else if (e.key === "Escape" && atual >= 0) { e.stopPropagation(); sumir(); }
  });
  if (aoEscolher) palco.classList.add("gr-abre");
  new ResizeObserver(() => { const w = palco.clientWidth, a = palco.clientHeight; if (w && (w !== W || a !== A)) { W = w; A = a; y0 = A - base; desenhar(); } }).observe(palco);

  const todas = [...series, ...(referencia ? [{ nome: referencia.nome, valores: chaves.map(() => referencia.valor) }] : [])];
  return h("figure", { class: "gr-fig" },
    series.length > 1 ? h("figcaption", { class: "gr-legenda" }, series.map((x) => h("span", null, chave(x.cor, x.tipo !== "coluna"), x.nome))) : null, palco,
    h("details", { class: "gr-tabela" }, h("summary", null, "Ver em tabela"),
      table({ caption: titulo, head: [coluna1, ...todas.map((x) => x.nome)], align: ["", ...todas.map(() => "r")], rows: chaves.map((c, i) => [nome(c), ...todas.map((x) => (numero(x.valores[i]) === null ? "—" : formatar(x.valores[i])))]) })));
}

/** Rosca: partes de um todo (ate 4). Passar na fatia ou na legenda poe o valor dela no centro; tocar chama aoEscolher(id). */
export function rosca({ titulo, fatias, centro, formatar, aoEscolher }) {
  const total = fatias.reduce((t, f) => t + f.valor, 0), R = 78;
  const numero = h("strong"), legenda = h("span"), itens = new Map();
  const escrever = (f) => { numero.textContent = f ? `${Math.round((100 * f.valor) / total)}%` : centro.valor; legenda.textContent = f ? f.nome : centro.nome; for (const [k, els] of itens) els.forEach((e) => e.classList.toggle("apagada", Boolean(f) && k !== f.id)); };
  let de = 0;
  const vivas = fatias.filter((f) => f.valor > 0);
  const arcos = vivas.map((f) => {
    const parte = (100 * f.valor) / total, vao = vivas.length > 1 ? Math.min(0.9, parte / 2) : 0;
    const arco = s("circle", { r: R, pathLength: 100, class: `rs-arco c-${f.cor}`, "stroke-dasharray": `${parte - vao} ${100 - parte + vao}`, "stroke-dashoffset": -de });
    de += parte;
    return itens.set(f.id, [arco]), arco;
  });
  const lista = h("ul", { class: "rs-lista" }, fatias.map((f) => {
    const b = h("button", { type: "button" }, chave(f.cor), h("span", { class: "rs-nome" }, f.nome, h("small", null, f.detalhe)), h("b", null, formatar(f.valor)));
    itens.set(f.id, [...(itens.get(f.id) ?? []), b]);
    return h("li", null, b);
  }));
  for (const f of fatias) for (const e of itens.get(f.id)) {
    e.addEventListener("pointerenter", () => { if (total) escrever(f); }); e.addEventListener("pointerleave", () => escrever(null));
    e.addEventListener("click", () => aoEscolher(f.id));
  }
  escrever(null);
  return h("div", { class: `rs${total ? "" : " rs-zero"}`, role: "group", "aria-label": titulo },
    h("div", { class: "rs-roda" }, s("svg", { viewBox: "-96 -96 192 192", "aria-hidden": "true" }, s("circle", { r: R, class: "rs-trilho" }), s("g", { transform: "rotate(-90)" }, arcos)), h("div", { class: "rs-centro" }, numero, legenda)), lista);
}

/** Anel de progresso. `marca` = onde deveria estar hoje (0 a 100). Passou de 100%: anel cheio e o numero de verdade no meio. */
export function anel({ pct, marca = null, rotulo, legenda }) {
  const cheio = Math.max(0, Math.min(100, pct)), numero = h("strong");
  contarAte(numero, pct, (v) => `${Math.round(v)}%`);
  const arco = s("circle", { r: 84, pathLength: 100, class: `an-arco${pct >= 100 ? " an-cheio" : ""}`, "stroke-dasharray": `${cheio} 100` });
  if (cheio === 0) arco.classList.add("an-zero");
  return h("div", { class: `an${cheio === 0 ? " an-vazio" : ""}`, role: "progressbar", "aria-valuemin": "0", "aria-valuemax": "100", "aria-valuenow": String(cheio), "aria-valuetext": `${pct}%`, "aria-label": rotulo },
    s("svg", { viewBox: "-104 -104 208 208", "aria-hidden": "true" }, s("circle", { r: 100, class: "an-orbita" }), s("circle", { r: 84, class: "an-trilho" }), s("g", { transform: "rotate(-90)" }, arco),
      marca === null ? null : s("line", { x1: 0, x2: 0, y1: -96, y2: -72, class: "an-marca", transform: `rotate(${3.6 * Math.max(0, Math.min(100, marca))})` })),
    h("div", { class: "an-centro" }, numero, h("span", null, legenda)));
}

/** Barras deitadas: comparar nomes. linhas: [{ nome, detalhe, valor, texto, href, aoTocar }]. */
export function deitadas({ titulo, linhas, cor = "azul" }) {
  const maior = Math.max(1, ...linhas.map((l) => l.valor));
  return h("ul", { class: "dt", "aria-label": titulo }, linhas.map((l) => {
    const barra = h("i", { class: `c-${l.cor ?? cor}` });
    barra.style.width = `${l.valor > 0 ? Math.max(1.5, (100 * l.valor) / maior) : 0}%`; // pelo CSSOM: a CSP bloqueia o atributo style
    const dentro = [h("span", { class: "dt-nome" }, l.nome, l.detalhe ? h("small", null, l.detalhe) : null), h("b", null, l.texto), h("span", { class: "dt-trilho", "aria-hidden": "true" }, barra)];
    return h("li", { class: l.valor > 0 ? null : "dt-zero" }, l.href ? h("a", { href: l.href }, dentro) : l.aoTocar ? h("button", { type: "button", onclick: l.aoTocar }, dentro) : h("div", null, dentro));
  }));
}

/** Linha pequena, sem eixo: so a direcao dos ultimos meses. O valor exato esta no cartao e nos graficos. */
export function linhaPequena(valores, cor = "azul") {
  const maior = Math.max(...valores), reta = valores.every((v) => v === valores[0]), x = (i) => (i * 118) / Math.max(1, valores.length - 1) + 1, y = (v) => (reta ? 24 : 33 - (maior > 0 ? (30 * v) / maior : 0));
  const d = `M${valores.map((v, i) => `${x(i).toFixed(1)},${y(v).toFixed(1)}`).join("L")}`;
  return s("svg", { viewBox: "0 0 120 36", preserveAspectRatio: "none", class: `lp c-${cor}`, "aria-hidden": "true" }, s("path", { d: `${d}L119,36L1,36Z`, class: "lp-area" }), s("path", { d, class: "lp-linha" }));
}
