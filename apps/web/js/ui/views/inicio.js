// PAINEL VISUAL (29/12/2026, pedido do Fernando): depois da abertura, o VEOS abre direto aqui, sempre na Visao geral. Quatro campos: visao geral,
// ponto de equilibrio, comercial e financeiro, por dia, mes ou ano. Graficos primeiro; as listas abrem ao tocar num numero, numa fatia ou numa barra,
// e tocar num mes ou dia do grafico leva a ele. A conversa com a IA esta inteira em #/ia (PAINEL_NA_ABERTURA em data/navegacao.js). So leitura.
import { api } from "../../data/api.js";
import { acumulado, andar, chavesDoPeriodo, comercial, comparar, contas, doPainel, dozeMeses, equilibrio, extrato, juntarOrcamentos, periodo, porChave, serieCaixa, serieContas, ticketMedio, VISOES } from "../../domain/inicio.js";
import { margemPorReal, pontoEquilibrio } from "../../domain/equilibrio.js";
import { hojeSP } from "../../domain/dia.js";
import { formatBRL, formatDate } from "../../domain/format.js";
import { rotuloMes } from "../../domain/painel.js";
import { clear, h, por, table } from "../dom.js";
import { anel, deitadas, grafico, linhaPequena, rosca } from "../graficos.js";
import { contarAte } from "../movimento.js";
import { carregarBase } from "./painel_dono.js";

const ABAS = [["geral", "Visão geral"], ["equilibrio", "Ponto de equilíbrio"], ["comercial", "Comercial"], ["financeiro", "Financeiro"]];
const brl = (v) => (v === null || v === undefined ? "—" : formatBRL(Number(v).toFixed(2)));
const inteiro = (v) => (v === null || v === undefined ? "—" : formatBRL(String(Math.round(Number(v)))).replace(/,\d\d$/, "")); // nos cartoes, sem centavos
const mil = (v) => (v >= 1e6 ? `${(v / 1e6).toFixed(1).replace(".", ",")} mi` : v >= 1e3 ? `${(v / 1e3).toFixed(v % 1e3 && v < 1e5 ? 1 : 0).replace(".", ",")} mil` : String(Math.round(v)));
const plural = (n, um, varios) => `${n} ${n === 1 ? um : varios}`;
const lembrar = (k, v) => { try { localStorage.setItem(`veos.inicio.${k}`, v); } catch { /* sem armazenamento: vale so nesta vez */ } };
const lembrado = (k, lista, padrao) => { try { const v = localStorage.getItem(`veos.inicio.${k}`); return lista.some(([x]) => x === v) ? v : padrao; } catch { return padrao; } };

/** Cada fonte falha sozinha: a tela mostra o que veio e diz o que faltou. */
async function fonte(nome, pedir, faltas) {
  try { return await pedir(); } catch { faltas.add(nome); return null; }
}

async function carregar() {
  const faltas = new Set();
  const [base, veos, funil, pedidos, abertas, pagas, resumo, bancos] = await Promise.all([
    fonte("custos e orçamentos do Zoho", carregarBase, faltas),
    fonte("orçamentos do VEOS", () => api.comercialOrcamentos(), faltas),
    fonte("funil", () => api.funil(), faltas),
    fonte("obras (pedidos)", () => api.fluxoPedidos(), faltas),
    fonte("contas a pagar", () => api.contasPagar("aberta"), faltas),
    fonte("contas pagas", () => api.contasPagar("paga"), faltas),
    fonte("contas a receber", () => api.fluxoResumo(), faltas),
    fonte("saldo dos bancos", () => api.caixaContas(), faltas),
  ]);
  return { faltas, base, veos, funil, pedidos, abertas, pagas, resumo, bancos };
}
async function pedirAno(a) {
  const faltas = new Set();
  const [movimentos, painel] = await Promise.all([
    fonte("extrato", () => api.caixaMovimentos({ de: `${a}-01-01`, ate: `${a}-12-31`, limite: 1000 }), faltas),
    fonte("faturamento", () => api.painel({ ano: a }), faltas),
  ]);
  return { movimentos, painel, faltas };
}

let adiantado = null, abaAberta = "geral"; // a aba vale enquanto o VEOS esta aberto; ao abrir de novo, visao geral
/** Chamado por main.js enquanto o logo se escreve: quando o efeito acaba, os numeros ja estao vindo. Usado uma vez so. */
export function adiantarInicio() {
  const ano = hojeSP().slice(0, 4);
  adiantado = { em: Date.now(), dados: carregar(), ano, doAno: pedirAno(ano) };
}

/** Vendas necessarias por mes: a mesma conta do Painel do dono (canal padrao). */
function metaDoMes(base) {
  if (!base) return null;
  const { p, imp, mix, saidas } = base;
  if (imp.tProduto === null || !mix.multiplicador || mix.mixProduto === null) return null;
  const canal = p.canais.find((c) => c.nome === p.canalPadrao) ?? p.canais[0];
  const mc = margemPorReal({ tProduto: imp.tProduto, tServico: imp.tServico, v: canal.v, multiplicador: mix.multiplicador, mixProduto: mix.mixProduto });
  const eq = pontoEquilibrio(saidas, mc);
  // sem custo fixo informado a conta daria zero: isso e falta de dado, nao meta batida
  return eq?.meta > 0 ? { valor: eq.meta, margem: mc.media, saidas, canal: canal.nome, simulado: imp.simulado } : null;
}

// ---------------------------------------------------------------- pecas da tela
const vazio = (texto, ...mais) => h("p", { class: "db-vazio" }, texto, mais);
const bloco = ({ titulo, sub, largo }, ...dentro) => h("section", { class: `db-bloco${largo ? ` db-${largo}` : ""}` }, h("header", null, h("h2", null, titulo), sub ? h("p", null, sub) : null), dentro);
const grade = (...xs) => h("div", { class: "db-grade" }, xs);
const cartoes = (...xs) => h("div", { class: "db-cartoes" }, xs);

/** Cartao de numero. Com `abrir`, tocar mostra a lista por tras dele. */
function cartao({ nome, valor, escrever = inteiro, detalhe, variacao, linha, cor = "azul", tom, abrir }) {
  const numero = h("strong", { class: "db-numero" });
  if (typeof valor === "number") contarAte(numero, valor, escrever); else numero.textContent = "—";
  const dentro = [h("span", { class: "db-nome" }, nome), numero,
    variacao ? h("span", { class: `db-variacao ${variacao.pct >= 0 ? "sobe" : "desce"}` }, `${variacao.pct >= 0 ? "▲" : "▼"} ${Math.abs(variacao.pct)}% sobre ${variacao.nome}${variacao.parcial ? ` até ${variacao.trecho}` : ""}`) : null,
    detalhe ? h("span", { class: "db-detalhe" }, detalhe) : null, linha?.some((v) => v > 0) ? linhaPequena(linha, cor) : null];
  const classe = `db-cartao${tom ? ` db-${tom}` : ""}`;
  return abrir ? h("button", { type: "button", class: classe, onclick: abrir }, dentro) : h("div", { class: classe }, dentro);
}
const linhaOrc = (o) => [o.href ? h("a", { href: o.href }, o.cliente || o.numero) : o.cliente || o.numero || "—", formatDate(o.dia), brl(o.total)];

const ETAPAS = [["qualificacao", "Qualificação"], ["visita", "Visita"], ["projeto", "Projeto"], ["proposta", "Proposta"], ["negociacao", "Negociação"]];
const ETAPA = Object.fromEntries(ETAPAS);
const OBRA = { rascunho: "A confirmar", confirmado: "Confirmada", entregue: "Entregue", faturado: "Faturada" };
const valorNegocio = (r) => Number(r.valor ?? r.dados?.valor_estimado) || 0;

/** Tudo o que os quatro campos usam, calculado uma vez por desenho. */
function montarContexto({ d, ano, visao, ref, hoje, ir, abrir, verAba }) {
  const orc = juntarOrcamentos(d.base?.orc.orcamentos, d.veos?.orcamentos), p = periodo(visao, ref), meses = dozeMeses(ref);
  const movs = ano.movimentos?.movimentos, bancos = d.bancos?.contas?.filter((x) => x.ativa && x.saldo_hoje !== null) ?? [];
  const meta = metaDoMes(d.base), ticket = ticketMedio(orc, hoje);
  const c = {
    d, ano, visao, ref, hoje, p, ir, verAba, orc, meta, ticket, meses, k: comercial(orc, p, hoje), historico: porChave(orc, meses), mudou: comparar(orc, visao, ref, hoje), movs,
    e: meta ? equilibrio({ metaMes: meta.valor, ticket: ticket?.valor, orcamentos: orc, visao, ref, hoje }) : null,
    ex: movs ? extrato(movs, p) : null, cp: d.abertas && d.pagas ? contas(d.abertas.contas, d.pagas.contas, p, hoje) : null,
    saldo: bancos.length ? bancos.reduce((t, x) => t + Number(x.saldo_hoje), 0) : null,
    negocios: d.funil ? (d.funil.registros ?? []).filter((r) => r.tipo === "oportunidade" && ETAPA[r.estado]) : null,
    obras: d.pedidos ? (d.pedidos.pedidos ?? []).filter((x) => OBRA[x.estado]) : null,
    quando: { ano: "no ano", mes: "no mês", dia: "no dia" }[visao],
  };
  const { k, cp } = c, CONTAS = ["#/contas-pagar", "Abrir contas a pagar"];
  // as listas que os numeros, as fatias e as barras abrem
  c.ver = {
    fechadas: () => abrir("Obras fechadas", p.rotulo, ["Cliente", "Data", "Valor"], k.fechadas.map(linhaOrc), "Nenhuma obra fechada neste período."),
    perdidas: () => abrir("Propostas não fechadas", `Recusadas ou expiradas · ${p.rotulo}`, ["Cliente", "Data", "Valor"], k.perdidas.map(linhaOrc), "Nenhuma proposta perdida neste período."),
    negociacao: () => abrir("Propostas em negociação", `Enviadas há até 90 dias.${k.semResposta.length ? ` Outras ${k.semResposta.length} estão há mais tempo sem resposta.` : ""}`, ["Cliente", "Enviada em", "Valor"], k.emNegociacao.map(linhaOrc), "Nenhuma proposta aguardando resposta."),
    obras: () => abrir("Obras em andamento", "Pedidos do VEOS, hoje", ["Cliente", "Situação", "Valor"], c.obras.map((x) => [h("a", { href: `#/pedidos/${x.id}` }, x.cliente_nome || x.numero), OBRA[x.estado], brl(x.valor_total)]), "Nenhuma obra em andamento registrada nos pedidos."),
    etapa: (id) => abrir(ETAPA[id], "Negócios abertos no funil", ["Negócio", "Valor estimado"], c.negocios.filter((r) => r.estado === id).map((r) => [r.titulo || "—", valorNegocio(r) ? brl(valorNegocio(r)) : "—"]), "Nenhum negócio nesta etapa.", ["#/funil", "Abrir o funil"]),
    vencem: () => abrir("Contas a pagar", `Em aberto · ${p.rotulo}`, ["Conta", "Vencimento", "Valor"], cp.vencem.map((x) => [x.descricao, formatDate(x.vencimento), brl(x.valor)]), "Nenhuma conta em aberto vence neste período.", CONTAS),
    vencidas: () => abrir("Contas em atraso", "Posição de hoje", ["Conta", "Vencimento", "Valor"], cp.vencidas.map((x) => [x.descricao, formatDate(x.vencimento), brl(x.valor)]), "Nenhuma conta vencida.", CONTAS),
    pagas: () => abrir("Contas pagas", p.rotulo, ["Conta", "Paga em", "Valor"], cp.pagas.map((x) => [x.descricao, formatDate(x.pago_em), brl(x.valor_pago ?? x.valor)]), "Nenhuma conta paga neste período.", CONTAS),
    extrato: () => abrir("Lançamentos do extrato", p.rotulo, ["Descrição", "Data", "Valor"], c.ex.lancamentos.map((m) => [m.descricao || "—", formatDate(m.data), brl(m.valor)]), "Nenhum lançamento neste período.", ["#/cfo/caixa", "Abrir caixa e extrato"]),
  };
  return c;
}

/** Eixo do periodo escolhido: dias do mes ou meses do ano. Tocar leva ao dia ou ao mes. */
function eixo(c) {
  const ano = c.visao === "ano", chaves = chavesDoPeriodo(c.visao, c.ref);
  return { chaves, rotulo: (k) => (ano ? rotuloMes(k).slice(0, 3) : String(Number(k.slice(8)))), nome: (k) => periodo(ano ? "mes" : "dia", ano ? `${k}-01` : k).rotulo, coluna1: ano ? "Mês" : "Dia",
    destaque: chaves.indexOf(ano ? c.hoje.slice(0, 7) : c.visao === "dia" ? c.ref : c.hoje), formatar: brl, compacto: mil,
    podeEscolher: (k) => k <= c.hoje.slice(0, k.length), convite: ano ? "abrir o mês" : "abrir o dia", aoEscolher: (k) => c.ir(ano ? "mes" : "dia", ano ? `${k}-01` : k) };
}
/** Eixo dos ultimos 12 meses: tocar leva ao mes. */
const eixoMeses = (c) => ({ chaves: c.meses, rotulo: (k) => rotuloMes(k).slice(0, 3), nome: (k) => periodo("mes", `${k}-01`).rotulo, coluna1: "Mês", destaque: c.meses.indexOf(c.ref.slice(0, 7)), convite: "abrir o mês", aoEscolher: (k) => c.ir("mes", `${k}-01`) });
const noPeriodo = (c) => (c.visao === "ano" ? `Em ${c.ref.slice(0, 4)}, mês a mês` : `Em ${periodo("mes", c.ref).rotulo}, dia a dia`);

// ---------------------------------------------------------------- graficos
function blocoRitmo(c, largo) {
  const a = acumulado(c.orc, c.visao, c.ref, c.hoje, c.meta?.valor);
  return bloco({ titulo: "Vendas acumuladas", sub: noPeriodo(c), largo },
    grafico({ titulo: "Vendas acumuladas e o ritmo para empatar", ...eixo(c), altura: 270, referencia: a.meta ? { nome: "Ponto de equilíbrio", valor: a.meta } : null,
      series: [{ nome: "Vendido", valores: a.vendido, cor: "azul", tipo: "area" }, ...(a.ritmo ? [{ nome: "Ritmo para empatar", valores: a.ritmo, cor: "cinza", tipo: "tracejada" }] : [])] }));
}
function blocoVendas(c, largo) {
  const v = porChave(c.orc, chavesDoPeriodo(c.visao, c.ref));
  return bloco({ titulo: "Vendas fechadas", sub: noPeriodo(c), largo }, v.vendido.some((x) => x > 0)
    ? grafico({ titulo: "Vendas fechadas", ...eixo(c), series: [{ nome: "Vendido", valores: v.vendido, cor: "azul", tipo: "coluna" }], referencia: c.visao === "ano" && c.meta ? { nome: "Ponto de equilíbrio", valor: c.meta.valor } : null })
    : vazio(`Nenhuma venda fechada em ${c.visao === "ano" ? c.ref.slice(0, 4) : periodo("mes", c.ref).rotulo}.`));
}
function blocoPropostas(c, largo) {
  const { k } = c, conta = (xs) => plural(xs.length, "proposta", "propostas");
  const fatias = [{ id: "fechadas", nome: "Fechadas", valor: k.vendido, cor: "azul", detalhe: conta(k.fechadas) }, { id: "negociacao", nome: "Em negociação hoje", valor: k.valorEmNegociacao, cor: "ouro", detalhe: conta(k.emNegociacao) }, { id: "perdidas", nome: "Não fechadas", valor: k.valorPerdido, cor: "violeta", detalhe: conta(k.perdidas) }];
  return bloco({ titulo: "Para onde foram as propostas", sub: "Toque numa parte para ver os clientes", largo }, fatias.some((f) => f.valor > 0)
    ? rosca({ titulo: "Para onde foram as propostas", fatias, formatar: inteiro, centro: { valor: k.conversao === null ? "—" : `${k.conversao}%`, nome: "de fechamento" }, aoEscolher: (id) => c.ver[id]() })
    : vazio("Nenhuma proposta neste período."));
}
function blocoFunil(c, largo) {
  const linhas = ETAPAS.map(([id, nome]) => {
    const xs = (c.negocios ?? []).filter((r) => r.estado === id), v = xs.reduce((t, r) => t + valorNegocio(r), 0);
    return { nome, detalhe: v ? inteiro(v) : null, valor: xs.length, texto: String(xs.length), aoTocar: () => c.ver.etapa(id) };
  });
  return bloco({ titulo: "Funil", sub: "Negócios abertos hoje, por etapa", largo }, !c.negocios ? vazio("Não carregou.")
    : c.negocios.length ? deitadas({ titulo: "Negócios por etapa", linhas }) : vazio("Nenhum negócio aberto no funil. ", h("a", { href: "#/funil" }, "Abrir o funil")));
}
function blocoResultado(c, largo) {
  return bloco({ titulo: "Fechou ou não fechou", sub: "Propostas decididas nos últimos 12 meses", largo }, [...c.historico.fechadas, ...c.historico.perdidas].some(Boolean)
    ? grafico({ titulo: "Propostas fechadas e não fechadas por mês", ...eixoMeses(c), empilhar: true, contagem: true, formatar: String, compacto: String,
      series: [{ nome: "Fechadas", valores: c.historico.fechadas, cor: "azul", tipo: "coluna" }, { nome: "Não fechadas", valores: c.historico.perdidas, cor: "violeta", tipo: "coluna" }] })
    : vazio("Nenhuma proposta decidida nos últimos 12 meses."));
}
function blocoMaiores(c, largo) {
  const xs = [...c.k.fechadas].sort((a, b) => b.total - a.total).slice(0, 6);
  return bloco({ titulo: "Maiores vendas do período", sub: c.p.rotulo, largo }, xs.length
    ? deitadas({ titulo: "Maiores vendas", linhas: xs.map((o) => ({ nome: o.cliente || o.numero || "—", detalhe: formatDate(o.dia), valor: o.total, texto: inteiro(o.total), href: o.href })) })
    : vazio("Nenhuma obra fechada neste período."));
}
function blocoCaixa(c, largo) {
  const x = c.movs ? serieCaixa(c.movs, c.visao, c.ref) : null;
  return bloco({ titulo: "Entrou e saiu do caixa", sub: noPeriodo(c), largo }, x
    ? grafico({ titulo: "Entradas e saídas do caixa", ...eixo(c), series: [{ nome: "Entrou", valores: x.entrou, cor: "azul", tipo: "coluna" }, { nome: "Saiu", valores: x.saiu, cor: "ouro", tipo: "coluna" }] })
    : vazio(c.movs ? "O extrato deste período ainda não foi importado. " : "Não carregou. ", h("a", { href: "#/cfo/caixa" }, c.movs ? "Importar o extrato" : "Abrir caixa e extrato")));
}
function blocoContas(c, largo) {
  const x = c.cp ? serieContas(c.d.abertas.contas, c.d.pagas.contas, c.visao, c.ref, c.hoje) : null;
  return bloco({ titulo: "Contas a pagar", sub: noPeriodo(c), largo }, x
    ? grafico({ titulo: "Contas pagas, a vencer e vencidas", ...eixo(c), aoEscolher: null, empilhar: true,
      series: [{ nome: "Pagas", valores: x.pagas, cor: "azul", tipo: "coluna" }, { nome: "A vencer", valores: x.aVencer, cor: "ouro", tipo: "coluna" }, { nome: "Vencidas", valores: x.vencidas, cor: "risco", tipo: "coluna" }] })
    : vazio(c.cp ? "Nenhuma conta neste período. " : "Não carregou. ", h("a", { href: "#/contas-pagar" }, "Abrir contas a pagar")));
}
function blocoFaturado(c, largo) {
  const chaves = chavesDoPeriodo("ano", c.ref), vendido = porChave(c.orc, chaves).vendido;
  const faturado = chaves.map((m) => doPainel(c.ano.painel?.meses, "mes", `${m}-01`)?.faturado ?? null);
  return bloco({ titulo: "Vendido e faturado", sub: `Em ${c.ref.slice(0, 4)}, mês a mês`, largo }, [...vendido, ...faturado].some((v) => v > 0)
    ? grafico({ titulo: "Vendido e faturado por mês", ...eixo({ ...c, visao: "ano" }), destaque: chaves.indexOf(c.ref.slice(0, 7)), series: [{ nome: "Vendido", valores: vendido, cor: "azul", tipo: "coluna" }, { nome: "Faturado", valores: faturado, cor: "ouro", tipo: "coluna" }] })
    : vazio(`Nada vendido nem faturado em ${c.ref.slice(0, 4)}.`));
}
function blocoSaidas(c, largo) {
  const linhas = c.d.base?.saidas?.linhas.filter(([, v]) => v > 0) ?? [], total = linhas.reduce((t, [, v]) => t + v, 0);
  // sem os custos fixos no formulario, as contas em aberto do periodo, que sao dado de verdade
  if (!linhas.length && c.cp?.vencem.length) {
    const xs = [...c.cp.vencem].sort((a, b) => b.valor - a.valor).slice(0, 6);
    return bloco({ titulo: "Para onde vai o dinheiro", sub: `Contas em aberto ${c.quando}: ${inteiro(c.cp.aPagar)}`, largo },
      deitadas({ titulo: "Contas em aberto", cor: "ouro", linhas: xs.map((x) => ({ nome: x.descricao, detalhe: `vence em ${formatDate(x.vencimento)}`, valor: Number(x.valor), texto: inteiro(x.valor), aoTocar: c.ver.vencem })) }));
  }
  return bloco({ titulo: "Para onde vai o dinheiro", sub: total ? `Saídas fixas: ${inteiro(total)} por mês` : "Saídas fixas por mês", largo }, linhas.length
    ? deitadas({ titulo: "Saídas fixas do mês", cor: "ouro", linhas: [...linhas].sort((a, b) => b[1] - a[1]).map(([t, v]) => { const [, nome, resto] = /^([^(]+?)\s*(?:\((.+)\))?$/.exec(t) ?? [null, t]; return { nome, detalhe: resto, valor: v, texto: inteiro(v) }; }) })
    : vazio("Falta informar os custos fixos. ", h("a", { href: "#/cfo/formulario" }, "Preencher o Formulário do CFO")));
}

/** O destaque: anel com o quanto do ponto de equilibrio ja foi vendido e a frase que resume. */
function blocoEquilibrio(c, largo) {
  if (!c.e) {
    // sem meta para comparar: mostra o que existe (vendido e fechamento) e o que falta informar
    const f = c.historico.fechadas.reduce((t, n) => t + n, 0), n = c.historico.perdidas.reduce((t, x) => t + x, f);
    const falta = !c.d.base ? "O ponto de equilíbrio não carregou" : !(c.d.base.saidas.total > 0) ? "Informe os custos fixos para ver o ponto de equilíbrio" : "Faltam impostos ou itens com custo para calcular o ponto de equilíbrio";
    return h("section", { class: `db-bloco db-heroi db-${largo}` },
      n ? anel({ pct: Math.round((100 * f) / n), rotulo: "Propostas fechadas em 12 meses", legenda: "fechamento em 12 meses" }) : null,
      h("div", { class: "db-frase" }, h("h2", null, `${inteiro(c.k.vendido)} vendidos ${c.quando}`), h("p", null, falta)),
      c.d.base ? h("a", { class: "btn btn-primary", href: "#/cfo/formulario" }, "Informar agora") : null);
  }
  const { e } = c, escopo = c.visao === "ano" ? "no ano" : "no mês", bateu = e.falta === 0, ritmo = e.vendido - e.esperado;
  const frase = bateu ? "Ponto de equilíbrio atingido" : e.obrasFaltam === null ? `Faltam ${inteiro(e.falta)} para empatar` : `${e.obrasFaltam === 1 ? "Falta" : "Faltam"} ${plural(e.obrasFaltam, "obra", "obras")} para empatar`;
  const situacao = bateu ? `${inteiro(e.sobra)} acima do necessário` : e.restam > 0 ? `${ritmo >= 0 ? `${inteiro(ritmo)} à frente` : `${inteiro(-ritmo)} atrás`} do ritmo · ${plural(e.restam, "dia útil", "dias úteis")} pela frente` : `Faltaram ${inteiro(e.falta)}`;
  return h("section", { class: `db-bloco db-heroi db-${largo}${bateu ? " db-bateu" : ""}` },
    anel({ pct: e.pct, marca: e.restam > 0 && !bateu ? (100 * e.esperado) / e.meta : null, rotulo: `Vendido em relação ao ponto de equilíbrio ${escopo}`, legenda: "do ponto de equilíbrio" }),
    h("div", { class: "db-frase" }, h("h2", null, frase), h("p", null, h("strong", null, inteiro(e.vendido)), ` vendidos de ${inteiro(e.meta)} ${escopo}`), h("p", { class: "db-ritmo" }, situacao)));
}

// ---------------------------------------------------------------- os quatro campos
const cVendido = (c) => cartao({ nome: `Vendido ${c.quando}`, valor: c.k.vendido, variacao: c.mudou && { ...c.mudou, trecho: c.visao === "ano" ? formatDate(c.hoje).slice(0, 5) : `dia ${Number(c.hoje.slice(8))}` }, detalhe: c.mudou ? null : plural(c.k.fechadas.length, "obra fechada", "obras fechadas"), linha: c.historico.vendido, abrir: c.ver.fechadas });
const cObraMedia = (c) => cartao({ nome: "Obra média", valor: c.ticket?.valor, detalhe: c.ticket ? `${plural(c.ticket.vendas, "venda", "vendas")} em 12 meses` : "sem vendas em 12 meses" });
const cNegociacao = (c) => cartao({ nome: "Em negociação", valor: c.k.valorEmNegociacao, detalhe: `${plural(c.k.emNegociacao.length, "proposta", "propostas")} · hoje`, abrir: c.ver.negociacao });
const cObras = (c) => cartao({ nome: "Obras em andamento", valor: c.obras?.length, escrever: (v) => String(Math.round(v)), detalhe: c.obras ? `${inteiro(c.obras.reduce((t, x) => t + Number(x.valor_total || 0), 0))} · hoje` : "não carregou", abrir: c.obras ? c.ver.obras : null });
const cSaldo = (c) => cartao({ nome: "Saldo em conta", valor: c.saldo, detalhe: c.saldo === null ? "cadastre a conta e importe o extrato" : "hoje", tom: c.saldo < 0 ? "grave" : null });
const cReceber = (c) => cartao({ nome: "A receber", valor: c.d.resumo ? Number(c.d.resumo.a_receber) : null, detalhe: c.d.resumo ? (Number(c.d.resumo.vencido) > 0 ? `${inteiro(c.d.resumo.vencido)} vencido` : "nada vencido") : "não carregou" });
const cPagar = (c) => cartao({ nome: `A pagar ${c.quando}`, valor: c.cp?.aPagar, detalhe: c.cp ? plural(c.cp.vencem.length, "conta em aberto", "contas em aberto") : "não carregou", abrir: c.cp ? c.ver.vencem : null });
const cAtraso = (c) => cartao({ nome: "Em atraso", valor: c.cp?.vencido, detalhe: c.cp ? `${plural(c.cp.vencidas.length, "conta vencida", "contas vencidas")} · hoje` : "não carregou", tom: c.cp?.vencido > 0 ? "grave" : null, abrir: c.cp ? c.ver.vencidas : null });

const secao = (c, nome, aba) => h("div", { class: "db-secao" }, h("h2", null, nome), h("button", { type: "button", onclick: () => c.verAba(aba), "aria-label": `Ver tudo do ${nome.toLowerCase()}` }, "Ver tudo ›"));

function abaGeral(c) {
  return [
    grade(blocoEquilibrio(c, "5"), blocoRitmo(c, "7")),
    cartoes(cVendido(c), cNegociacao(c), cObras(c), cSaldo(c), cReceber(c), cPagar(c)),
    secao(c, "Comercial", "comercial"), grade(blocoPropostas(c, "6"), blocoFunil(c, "6")),
    // sem extrato importado, a visao geral mostra as contas, que sempre existem
    secao(c, "Financeiro", "financeiro"), grade(c.movs && serieCaixa(c.movs, c.visao, c.ref) ? blocoCaixa(c, "7") : blocoContas(c, "7"), blocoSaidas(c, "5")),
  ];
}
function abaEquilibrio(c) {
  if (!c.e) return [grade(blocoEquilibrio(c, "5"), blocoRitmo(c, "7"), blocoVendas(c, "7"), blocoSaidas(c, "5"))];
  const { e, meta, ticket } = c, conta = (v) => String(Math.round(v));
  return [
    grade(blocoEquilibrio(c, "5"), blocoRitmo(c, "7")),
    cartoes(
      cartao({ nome: "Obras para empatar", valor: e.obrasMeta, escrever: conta, detalhe: ticket ? `obra média de ${inteiro(ticket.valor)}` : "sem vendas para calcular a obra média" }),
      cartao({ nome: "Obras fechadas", valor: e.obrasFechadas, escrever: conta, detalhe: c.visao === "ano" ? "no ano" : "no mês" }),
      cartao({ nome: "Obras que faltam", valor: e.obrasFaltam, escrever: conta, detalhe: e.falta === 0 ? "meta coberta" : `${inteiro(e.falta)} em vendas` }),
      cartao({ nome: "Venda por dia útil", valor: e.porDiaUtil, detalhe: `em média, ${plural(e.diasUteis, "dia útil", "dias úteis")}` })),
    grade(blocoVendas(c, "7"), blocoSaidas(c, "5")),
    bloco({ titulo: "De onde vem a meta" }, h("p", null, `As saídas fixas somam ${brl(meta.saidas.total)} por mês. De cada venda sobram ${String(meta.margem).replace(".", ",")}% (canal ${meta.canal}). Saídas ÷ sobra = `, h("strong", null, brl(meta.valor)), " por mês. A conta usa os custos de hoje também para períodos passados."),
      meta.simulado ? h("p", { class: "notice notice-warn" }, "Os impostos usados são simulados. ", h("a", { href: "#/cfo/formulario?secao=impostos" }, "Informar as alíquotas")) : null,
      c.d.base?.saidas.semValor?.length ? vazio("Há pessoa da equipe sem valor informado: a meta real é maior.") : null,
      h("p", null, h("a", { class: "btn btn-ghost", href: "#/painel-dono" }, "Abrir o Painel do dono"))),
  ];
}
function abaComercial(c) {
  const { k } = c;
  return [
    cartoes(cVendido(c),
      cartao({ nome: "Fechamento", valor: k.conversao, escrever: (v) => `${Math.round(v)}%`, detalhe: `${k.fechadas.length} de ${plural(k.fechadas.length + k.perdidas.length, "proposta decidida", "propostas decididas")}` }),
      cObraMedia(c), cNegociacao(c), cartao({ nome: "Não fechadas", valor: k.valorPerdido, detalhe: plural(k.perdidas.length, "proposta", "propostas"), abrir: c.ver.perdidas }), cObras(c)),
    grade(blocoVendas(c, "7"), blocoPropostas(c, "5"), blocoResultado(c, "7"), blocoFunil(c, "5"), blocoMaiores(c, "12")),
  ];
}
function abaFinanceiro(c) {
  const pn = doPainel(c.ano.painel?.meses, c.visao, c.ref), sem = c.movs ? "sem extrato neste período" : "não carregou";
  return [
    cartoes(cSaldo(c), cReceber(c), cPagar(c), cAtraso(c),
      cartao({ nome: "Resultado do caixa", valor: c.ex?.resultado, detalhe: c.ex ? `entrou ${inteiro(c.ex.entrou)}, saiu ${inteiro(c.ex.saiu)}` : sem, tom: c.ex?.resultado < 0 ? "grave" : null, abrir: c.ex ? c.ver.extrato : null }),
      pn ? cartao({ nome: `Faturado ${c.quando}`, valor: pn.faturado, detalhe: "notas e faturas" }) : cartao({ nome: `Contas pagas ${c.quando}`, valor: c.cp?.pago, detalhe: c.cp ? plural(c.cp.pagas.length, "conta", "contas") : "não carregou", abrir: c.cp ? c.ver.pagas : null })),
    c.movs?.length >= 1000 ? h("p", { class: "notice notice-warn" }, "O ano tem mais de 1.000 lançamentos: o extrato aqui está incompleto. Veja em Caixa e extrato.") : null,
    grade(blocoCaixa(c, "7"), blocoSaidas(c, "5"), blocoContas(c, "6"), blocoFaturado(c, "6")),
    h("div", { class: "row" }, h("a", { class: "btn btn-ghost", href: "#/cfo/caixa" }, "Caixa e extrato"), h("a", { class: "btn btn-ghost", href: "#/contas-pagar" }, "Contas a pagar"), h("a", { class: "btn btn-ghost", href: "#/cfo/fluxo" }, "Próximas 13 semanas")),
  ];
}

/** O desenho do painel enquanto os numeros chegam. */
const osso = (classe) => h("i", { class: classe });
const ossos = () => h("div", { class: "db-ossos", role: "status", "aria-label": "Carregando os números" }, grade(osso("db-5"), osso("db-7")), cartoes(Array.from({ length: 6 }, () => osso("db-osso-p"))), grade(osso("db-6"), osso("db-6")));

export async function telaInicio(root, signal) {
  const hoje = hojeSP(), pronto = adiantado && Date.now() - adiantado.em < 60_000 ? adiantado : null;
  adiantado = null;
  let visao = lembrado("visao", VISOES, "mes"), ref = hoje, dados = null;
  const anos = new Map(pronto ? [[pronto.ano, pronto.doAno]] : []); // extrato e painel de cada ano ja visto
  const doAno = (a) => { if (!anos.has(a)) anos.set(a, pedirAno(a)); return anos.get(a); };

  const nav = h("div", { class: "ini-abas", role: "tablist", "aria-label": "Campo do painel" });
  const visoes = h("div", { class: "ini-visoes", role: "group", "aria-label": "Visão" });
  const nome = h("strong", { class: "ini-periodo", "aria-live": "polite" });
  const seta = (passo, rotulo, sinal) => h("button", { class: "ini-seta", type: "button", "aria-label": rotulo, onclick: () => { ref = andar(visao, ref, passo, hoje); desenhar(); } }, sinal);
  const antes = seta(-1, "Período anterior", "‹"), depois = seta(1, "Próximo período", "›");
  const agora = h("button", { class: "ini-hoje", type: "button", onclick: () => { ref = hoje; desenhar(); } }, "Hoje");
  const corpo = h("div", { class: "ini-corpo", role: "tabpanel" });
  // a lista por tras de um numero abre por cima, na lateral (no celular, de baixo): o painel continua onde estava
  const folha = h("dialog", { class: "db-folha", "aria-label": "Detalhe" });
  folha.addEventListener("click", (e) => { if (e.target === folha || e.target.closest("a, .db-fechar")) folha.close(); });
  signal?.addEventListener("abort", () => folha.close());
  root.append(h("section", { class: "ini", "aria-label": "Painel da VOICE" },
    h("div", { class: "ini-topo" }, nav, h("div", { class: "ini-controles" }, visoes, h("div", { class: "ini-passo" }, antes, nome, depois, agora))), corpo, folha));

  function abrir(titulo, sub, cabeca, linhas, sem, atalho) {
    por(clear(folha), h("header", null, h("div", null, h("h2", null, titulo), sub ? h("p", null, sub) : null), h("button", { type: "button", class: "db-fechar", "aria-label": "Fechar" }, "×")),
      linhas.length ? [table({ caption: titulo, head: cabeca, align: cabeca.map((_, i) => (i === cabeca.length - 1 ? "r" : "")), rows: linhas.slice(0, 100) }), linhas.length > 100 ? vazio(`Mostrando 100 de ${linhas.length}.`) : null] : vazio(sem),
      atalho ? h("p", null, h("a", { class: "btn btn-ghost", href: atalho[0] }, atalho[1])) : null);
    folha.showModal(); folha.scrollTop = 0;
  }
  const botoes = (alvo, lista, atual, escolher, atributo) => alvo.replaceChildren(...lista.map(([id, t]) => h("button", { type: "button", [atributo]: String(id === atual), ...(atributo === "aria-selected" ? { role: "tab" } : {}), onclick: () => escolher(id) }, t)));
  const mudarVisao = (v) => { visao = v; lembrar("visao", v); };
  function irPara(nova) {
    const passo = ABAS.findIndex(([x]) => x === nova) - ABAS.findIndex(([x]) => x === abaAberta);
    if (!passo) return;
    abaAberta = nova; scrollTo({ top: 0, behavior: "instant" }); desenhar(passo > 0 ? "ini-da-direita" : "ini-da-esquerda");
  }

  // deslizar o dedo para o lado troca de campo; em cima de um grafico, o dedo percorre os valores
  let toque = null;
  corpo.addEventListener("touchstart", (e) => { toque = e.target.closest(".gr-palco") ? null : [e.touches[0].clientX, e.touches[0].clientY]; }, { passive: true });
  corpo.addEventListener("touchend", (e) => {
    if (!toque) return;
    const dx = e.changedTouches[0].clientX - toque[0], dy = e.changedTouches[0].clientY - toque[1];
    toque = null;
    if (Math.abs(dx) < 70 || Math.abs(dx) < 2 * Math.abs(dy)) return;
    const i = ABAS.findIndex(([x]) => x === abaAberta) + (dx < 0 ? 1 : -1);
    if (ABAS[i]) irPara(ABAS[i][0]);
  }, { passive: true });

  let vez = 0;
  async function desenhar(entrada = "") {
    const minha = ++vez, p = periodo(visao, ref);
    botoes(nav, ABAS, abaAberta, irPara, "aria-selected");
    botoes(visoes, VISOES, visao, (v) => { mudarVisao(v); desenhar(); }, "aria-pressed");
    nome.textContent = p.rotulo;
    depois.disabled = p.ate >= hoje;
    agora.hidden = p.de <= hoje && p.ate >= hoje;
    if (!dados) return;
    const ano = await doAno(ref.slice(0, 4));
    if (minha !== vez || signal?.aborted) return;
    const c = montarContexto({ d: dados, ano, visao, ref, hoje, abrir, verAba: irPara, ir: (v, r) => { mudarVisao(v); ref = r > hoje ? hoje : r; desenhar(); } });
    const faltas = [...dados.faltas, ...ano.faltas];
    corpo.className = `ini-corpo ${entrada}`;
    por(clear(corpo), faltas.length ? h("p", { class: "notice notice-warn" }, `Não carregou: ${faltas.join(", ")}. Os números abaixo estão sem essa parte.`) : null,
      { geral: abaGeral, equilibrio: abaEquilibrio, comercial: abaComercial, financeiro: abaFinanceiro }[abaAberta](c));
  }

  desenhar();
  corpo.append(ossos());
  doAno(hoje.slice(0, 4)); // em paralelo com o resto
  dados = await (pronto?.dados ?? carregar());
  if (!signal?.aborted) await desenhar();
}
