// TELA INICIAL (29/12/2026, pedido do Fernando): painel interativo com tres campos no menu de cima (ponto de equilibrio,
// comercial e financeiro), em visao diaria, mensal ou anual. A conversa com a IA ficou em segundo plano, inteira, em #/ia
// (para ela voltar a ser a primeira tela: PAINEL_NA_ABERTURA em data/navegacao.js). So leitura: nada aqui grava.
import { api } from "../../data/api.js";
import { andar, comercial, contas, doPainel, equilibrio, extrato, juntarOrcamentos, periodo, serieVendas, ticketMedio, VISOES } from "../../domain/inicio.js";
import { margemPorReal, pontoEquilibrio } from "../../domain/equilibrio.js";
import { hojeSP } from "../../domain/dia.js";
import { formatBRL, formatDate } from "../../domain/format.js";
import { rotuloMes } from "../../domain/painel.js";
import { clear, h, panel, stat, table } from "../dom.js";
import { barrasMensais } from "../grafico.js";
import { carregarBase } from "./painel_dono.js";

const ABAS = [["equilibrio", "Ponto de equilíbrio"], ["comercial", "Comercial"], ["financeiro", "Financeiro"]];
const brl = (v) => (v === null || v === undefined ? "—" : formatBRL(Number(v).toFixed(2)));
const mil = (v) => (v >= 1e6 ? `${(v / 1e6).toFixed(1).replace(".", ",")} mi` : v >= 1e3 ? `${Math.round(v / 1e3)} mil` : String(Math.round(v)));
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

/** Vendas necessarias por mes: a mesma conta do Painel do dono (canal padrao). */
function metaDoMes(base) {
  if (!base) return null;
  const { p, imp, mix, saidas } = base;
  if (imp.tProduto === null || !mix.multiplicador || mix.mixProduto === null) return null;
  const canal = p.canais.find((c) => c.nome === p.canalPadrao) ?? p.canais[0];
  const mc = margemPorReal({ tProduto: imp.tProduto, tServico: imp.tServico, v: canal.v, multiplicador: mix.multiplicador, mixProduto: mix.mixProduto });
  const eq = pontoEquilibrio(saidas, mc);
  return eq ? { valor: eq.meta, margem: mc.media, saidas, canal: canal.nome, simulado: imp.simulado } : null;
}

function barra(pct, rotulo, marca = null) {
  const cheio = h("span");
  cheio.style.width = `${Math.max(0, Math.min(100, pct))}%`; // pelo CSSOM: a CSP bloqueia o atributo style
  const risco = marca === null ? null : h("i", { class: "ini-marca", "aria-hidden": "true" });
  if (risco) risco.style.left = `${Math.max(0, Math.min(100, marca))}%`;
  return h("div", { class: "ini-barra", role: "progressbar", "aria-valuemin": "0", "aria-valuemax": "100", "aria-valuenow": String(Math.min(100, Math.max(0, pct))), "aria-label": rotulo }, cheio, risco);
}

const cartoes = (...xs) => h("div", { class: "ini-cartoes" }, xs);
const vazio = (texto) => h("p", { class: "field-hint" }, texto);
const linhaOrc = (o) => [o.href ? h("a", { href: o.href }, o.cliente || o.numero) : o.cliente || o.numero || "—", formatDate(o.dia), brl(o.total)];
function lista(titulo, linhas, cabeca, sem, sub) {
  return panel({ title: titulo, subtitle: sub }, linhas.length
    ? [table({ caption: titulo, head: cabeca, align: cabeca.map((_, i) => (i === cabeca.length - 1 ? "r" : "")), rows: linhas.slice(0, 8) }), linhas.length > 8 ? vazio(`Mostrando 8 de ${linhas.length}.`) : null]
    : vazio(sem));
}

function grafico(dados, visao, ref, metaMes) {
  const serie = serieVendas(dados, visao, ref, metaMes);
  const ano = visao === "ano";
  const titulo = ano ? `Vendas fechadas em ${ref.slice(0, 4)}, mês a mês` : "Vendas fechadas no mês, dia a dia";
  return panel({ title: titulo },
    serie.vendido.some((v) => v !== null)
      ? barrasMensais({ titulo, meses: serie.chaves, formatar: brl, compacto: mil,
        series: [{ nome: "Vendido", valores: serie.vendido }, ...(serie.meta ? [{ nome: "Ponto de equilíbrio", valores: serie.meta }] : [])],
        ...(ano ? {} : { rotulo: (d) => String(Number(d.slice(8))), coluna: "Dia", cadaQuantos: 5 }) })
      : vazio(`Nenhuma venda fechada registrada em ${ano ? ref.slice(0, 4) : rotuloMes(ref.slice(0, 7))}.`));
}

function abaEquilibrio(c) {
  const { d, orc, meta, ticket, visao, ref, hoje } = c;
  if (!meta) return panel({ title: "Ponto de equilíbrio" }, h("p", { class: "notice notice-warn" }, "Ainda faltam dados para calcular: custos fixos, impostos ou itens com custo nos orçamentos. ", h("a", { href: "#/cfo/formulario" }, "Preencher o Formulário do CFO")));
  const e = equilibrio({ metaMes: meta.valor, ticket: ticket?.valor, orcamentos: orc, visao, ref, hoje });
  const escopo = visao === "ano" ? "no ano" : "no mês";
  const atingiu = e.falta === 0;
  const ritmo = e.vendido - e.esperado;
  const frase = atingiu ? `Ponto de equilíbrio atingido ${escopo}: ${brl(e.sobra)} acima.`
    : e.obrasFaltam === null ? `Faltam ${brl(e.falta)} para empatar ${escopo}.`
      : `Faltam ${plural(e.obrasFaltam, "obra", "obras")} (${brl(e.falta)}) para empatar ${escopo}.`;
  const onde = e.restam > 0 ? `Dia útil ${e.diaUtil} de ${e.diasUteis} · restam ${plural(e.restam, "dia útil", "dias úteis")}.` : `Período com ${plural(e.diasUteis, "dia útil", "dias úteis")}.`;
  return [
    h("section", { class: `ini-destaque${atingiu ? " ini-ok" : ""}` },
      h("p", { class: "ini-onde" }, onde),
      h("h2", null, frase),
      h("p", { class: "ini-numeros" }, h("strong", null, brl(e.vendido)), ` vendidos de ${brl(e.meta)} necessários (${e.pct}%)`),
      barra(e.pct, `Vendido em relação ao ponto de equilíbrio ${escopo}`, e.meta && e.restam > 0 ? (100 * e.esperado) / e.meta : null),
      e.restam > 0 && !atingiu ? h("p", { class: "field-hint" }, `O risco na barra é onde deveria estar hoje: ${brl(e.esperado)}. ${ritmo >= 0 ? `Você está ${brl(ritmo)} à frente.` : `Você está ${brl(-ritmo)} atrás.`}`) : null),
    cartoes(
      stat("Obras para empatar", e.obrasMeta === null ? "—" : String(e.obrasMeta), ticket ? `obra média de ${brl(ticket.valor)} (${plural(ticket.vendas, "venda", "vendas")} em 12 meses)` : "sem vendas para calcular a obra média"),
      stat("Obras fechadas", String(e.obrasFechadas), `${brl(e.vendido)} ${escopo}`),
      stat("Obras que faltam", e.obrasFaltam === null ? "—" : String(e.obrasFaltam), atingiu ? "meta coberta" : `${brl(e.falta)} em vendas`),
      stat("Por dia útil", brl(e.porDiaUtil), "venda necessária, em média")),
    grafico(orc, visao, ref, meta.valor),
    panel({ title: "De onde vem a meta", subtitle: "Calculada com os custos de hoje, também para períodos passados." },
      table({ caption: "Saídas do mês", head: ["Saída do mês", "Valor"], align: ["", "r"], rows: [...meta.saidas.linhas.map(([t, v]) => [t, brl(v)]), [h("strong", null, "Total"), h("strong", null, brl(meta.saidas.total))]] }),
      h("p", null, `De cada venda sobram ${String(meta.margem).replace(".", ",")}% (canal ${meta.canal}). Saídas ÷ sobra = `, h("strong", null, brl(meta.valor)), " por mês."),
      meta.simulado ? h("p", { class: "notice notice-warn" }, "Os impostos usados são simulados. ", h("a", { href: "#/cfo/formulario?secao=impostos" }, "Informar as alíquotas")) : null,
      d.base?.saidas.semValor?.length ? vazio(`Há pessoa da equipe sem valor informado: a meta real é maior.`) : null,
      h("a", { class: "btn btn-ghost", href: "#/painel-dono" }, "Abrir o Painel do dono")),
  ];
}

const ETAPA = { qualificacao: "Qualificação", visita: "Visita", projeto: "Projeto", proposta: "Proposta", negociacao: "Negociação" };
const OBRA = { rascunho: "A confirmar", confirmado: "Confirmada", entregue: "Entregue", faturado: "Faturada" };

function abaComercial(c) {
  const { d, orc, visao, ref, hoje, p } = c;
  const k = comercial(orc, p, hoje);
  const negocios = d.funil ? (d.funil.registros ?? []).filter((r) => r.tipo === "oportunidade" && ETAPA[r.estado]) : null;
  const obras = d.pedidos ? (d.pedidos.pedidos ?? []).filter((x) => OBRA[x.estado]) : null;
  return [
    cartoes(
      stat("Obras fechadas", String(k.fechadas.length), `${brl(k.vendido)} no período`),
      stat("Não fechadas", String(k.perdidas.length), `${brl(k.valorPerdido)} · recusadas ou expiradas`),
      stat("Obras em andamento", obras ? String(obras.length) : "—", obras ? `${brl(obras.reduce((t, x) => t + Number(x.valor_total || 0), 0))} · hoje` : "não carregou"),
      stat("Propostas em negociação", String(k.emNegociacao.length), `${brl(k.valorEmNegociacao)} · enviadas há até 90 dias`),
      stat("Negócios no funil", negocios ? String(negocios.length) : "—", "abertos hoje"),
      stat("Fechamento", k.conversao === null ? "—" : `${k.conversao}%`, "das propostas decididas no período")),
    grafico(orc, visao, ref, null),
    lista("Fechadas no período", k.fechadas.map(linhaOrc), ["Cliente", "Data", "Valor"], "Nenhuma obra fechada neste período."),
    lista("Não fechadas no período", k.perdidas.map(linhaOrc), ["Cliente", "Data", "Valor"], "Nenhuma proposta perdida neste período."),
    lista("Obras em andamento", (obras ?? []).map((x) => [h("a", { href: `#/pedidos/${x.id}` }, x.cliente_nome || x.numero), OBRA[x.estado], brl(x.valor_total)]), ["Cliente", "Situação", "Valor"], obras ? "Nenhuma obra em andamento registrada nos pedidos do VEOS." : "Não carregou."),
    lista("Propostas em negociação", k.emNegociacao.map(linhaOrc), ["Cliente", "Enviada em", "Valor"], "Nenhuma proposta aguardando resposta.", k.semResposta.length ? `Outras ${k.semResposta.length} estão há mais de 90 dias sem resposta.` : null),
    lista("Funil", (negocios ?? []).map((r) => [r.titulo || "—", ETAPA[r.estado]]), ["Negócio", "Etapa"], negocios ? "Nenhum negócio aberto no funil." : "Não carregou."),
  ];
}

function abaFinanceiro(c) {
  const { d, orc, visao, ref, hoje, p, meta, ano } = c;
  const k = comercial(orc, p, hoje);
  const movs = ano.movimentos?.movimentos;
  const ex = movs ? extrato(movs, p) : null;
  const cp = d.abertas && d.pagas ? contas(d.abertas.contas, d.pagas.contas, p, hoje) : null;
  const pn = doPainel(ano.painel?.meses, visao, ref);
  const contasAtivas = d.bancos?.contas?.filter((x) => x.ativa && x.saldo_hoje !== null) ?? [];
  const saldo = contasAtivas.length ? contasAtivas.reduce((t, x) => t + Number(x.saldo_hoje), 0) : null;
  const semExtrato = movs ? "sem extrato importado neste período" : "não carregou";
  return [
    cartoes(
      stat("Vendido", brl(k.vendido), "contratos fechados no período"),
      pn ? stat("Faturado", brl(pn.faturado), "notas e faturas") : null,
      stat("Entrou no caixa", brl(ex?.entrou ?? null), ex ? "pelo extrato" : semExtrato),
      stat("Saiu do caixa", brl(ex?.saiu ?? null), ex ? "pelo extrato" : semExtrato),
      stat("Resultado do caixa", brl(ex?.resultado ?? null), ex ? "entrou menos saiu" : semExtrato),
      stat("Contas a pagar", brl(cp?.aPagar ?? null), cp ? `${plural(cp.vencem.length, "conta em aberto vence", "contas em aberto vencem")} no período` : "não carregou"),
      stat("Contas pagas", brl(cp?.pago ?? null), cp ? plural(cp.pagas.length, "conta", "contas") : "não carregou"),
      stat("Em atraso", brl(cp?.vencido ?? null), cp ? `${plural(cp.vencidas.length, "conta vencida", "contas vencidas")} · hoje` : "não carregou"),
      stat("A receber", brl(d.resumo ? Number(d.resumo.a_receber) : null), d.resumo ? `${brl(Number(d.resumo.vencido))} vencido · hoje` : "não carregou"),
      stat("Saldo em conta", brl(saldo), saldo === null ? "cadastre a conta e importe o extrato" : "hoje"),
      stat("Saídas fixas por mês", brl(meta?.saidas.total ?? null), "base do ponto de equilíbrio")),
    movs && movs.length >= 1000 ? h("p", { class: "notice notice-warn" }, "O ano tem mais de 1.000 lançamentos: o extrato aqui está incompleto. Veja em Caixa e extrato.") : null,
    lista("Contas que vencem no período", (cp?.vencem ?? []).map((x) => [x.descricao, formatDate(x.vencimento), brl(x.valor)]), ["Conta", "Vencimento", "Valor"], cp ? "Nenhuma conta em aberto vence neste período." : "Não carregou."),
    lista("Lançamentos do extrato", (ex?.lancamentos ?? []).map((m) => [m.descricao || "—", formatDate(m.data), brl(m.valor)]), ["Descrição", "Data", "Valor"], movs ? "Nenhum lançamento neste período." : "Não carregou."),
    h("div", { class: "row" }, h("a", { class: "btn btn-ghost", href: "#/cfo/caixa" }, "Caixa e extrato"), h("a", { class: "btn btn-ghost", href: "#/contas-pagar" }, "Contas a pagar"), h("a", { class: "btn btn-ghost", href: "#/visao" }, "Visão geral")),
  ];
}

export async function telaInicio(root, signal) {
  const hoje = hojeSP();
  let aba = lembrado("aba", ABAS, "equilibrio"), visao = lembrado("visao", VISOES, "mes"), ref = hoje, dados = null;
  const anos = new Map(); // extrato e painel de cada ano ja visto

  const nav = h("div", { class: "ini-abas", role: "tablist", "aria-label": "Campo do painel" });
  const visoes = h("div", { class: "ini-visoes", role: "group", "aria-label": "Visão" });
  const nome = h("strong", { class: "ini-periodo", "aria-live": "polite" });
  const seta = (passo, rotulo, sinal) => h("button", { class: "ini-seta", type: "button", "aria-label": rotulo, onclick: () => { ref = andar(visao, ref, passo, hoje); desenhar(); } }, sinal);
  const antes = seta(-1, "Período anterior", "‹"), depois = seta(1, "Próximo período", "›");
  const agora = h("button", { class: "ini-hoje", type: "button", onclick: () => { ref = hoje; desenhar(); } }, "Hoje");
  const corpo = h("div", { class: "ini-corpo stack", role: "tabpanel" });
  root.append(h("section", { class: "ini", "aria-label": "Painel da VOICE" },
    h("div", { class: "ini-topo" }, nav, h("div", { class: "ini-controles" }, visoes, h("div", { class: "ini-passo" }, antes, nome, depois, agora))),
    corpo));

  const botoes = (alvo, lista_, atual, escolher, atributo) => alvo.replaceChildren(...lista_.map(([id, t]) => h("button", { type: "button", [atributo]: String(id === atual), ...(atributo === "aria-selected" ? { role: "tab" } : {}), onclick: () => escolher(id) }, t)));
  function irPara(nova) {
    const passo = ABAS.findIndex(([x]) => x === nova) - ABAS.findIndex(([x]) => x === aba);
    if (!passo) return;
    aba = nova; lembrar("aba", aba); desenhar(passo > 0 ? "ini-da-direita" : "ini-da-esquerda");
  }

  // deslizar o dedo para o lado troca de campo
  let toque = null;
  corpo.addEventListener("touchstart", (e) => { toque = [e.touches[0].clientX, e.touches[0].clientY]; }, { passive: true });
  corpo.addEventListener("touchend", (e) => {
    if (!toque) return;
    const dx = e.changedTouches[0].clientX - toque[0], dy = e.changedTouches[0].clientY - toque[1];
    toque = null;
    if (Math.abs(dx) < 70 || Math.abs(dx) < 2 * Math.abs(dy)) return;
    const i = ABAS.findIndex(([x]) => x === aba) + (dx < 0 ? 1 : -1);
    if (ABAS[i]) irPara(ABAS[i][0]);
  }, { passive: true });

  async function doAno(a) {
    if (!anos.has(a)) {
      anos.set(a, Promise.all([
        fonte("extrato", () => api.caixaMovimentos({ de: `${a}-01-01`, ate: `${a}-12-31`, limite: 1000 }), new Set()),
        fonte("faturamento", () => api.painel({ ano: a }), new Set()),
      ]).then(([movimentos, painel]) => ({ movimentos, painel })));
    }
    return anos.get(a);
  }

  let vez = 0;
  async function desenhar(entrada = "") {
    const minha = ++vez, p = periodo(visao, ref);
    botoes(nav, ABAS, aba, irPara, "aria-selected");
    botoes(visoes, VISOES, visao, (v) => { visao = v; lembrar("visao", v); desenhar(); }, "aria-pressed");
    nome.textContent = p.rotulo;
    depois.disabled = p.ate >= hoje;
    agora.hidden = p.de <= hoje && p.ate >= hoje;
    if (!dados) return;
    const ano = aba === "financeiro" ? await doAno(ref.slice(0, 4)) : null;
    if (minha !== vez || signal?.aborted) return;
    const orc = juntarOrcamentos(dados.base?.orc.orcamentos, dados.veos?.orcamentos);
    const c = { d: dados, orc, meta: metaDoMes(dados.base), ticket: ticketMedio(orc, hoje), visao, ref, hoje, p, ano };
    const montar = { equilibrio: abaEquilibrio, comercial: abaComercial, financeiro: abaFinanceiro }[aba];
    corpo.className = `ini-corpo stack ${entrada}`;
    clear(corpo).append(...[
      dados.faltas.size ? h("p", { class: "notice notice-warn" }, `Não carregou: ${[...dados.faltas].join(", ")}. Os números abaixo estão sem essa parte.`) : null,
      ...[montar(c)].flat(),
    ].filter(Boolean));
  }

  desenhar();
  corpo.append(vazio("Carregando os números…"));
  dados = await carregar();
  if (!signal?.aborted) await desenhar();
}
