// PAINEL VISUAL (29/12/2026, pedido do Fernando): depois da abertura, o VEOS abre direto aqui, sempre na Visao geral. Quatro campos: visao geral,
// ponto de equilibrio, comercial e financeiro, por trimestre, 6 meses ou ano. Graficos primeiro; as listas abrem ao tocar num numero, numa fatia ou numa barra,
// e tocar numa barra abre o trimestre (no ano) ou as vendas do mes. A conversa com a IA esta inteira em #/ia (PAINEL_NA_ABERTURA em data/navegacao.js).
// Numero que falta aparece como um traco vermelho que pulsa (30/12/2026): tocar abre a janela de ui/preencher.js, que grava e refaz o painel.
import { api } from "../../data/api.js";
import { botaoAtualizar } from "../atualizar.js";
import { acumulado, andar, chavesDoPeriodo, comercial, comparar, contas, dentro, doPainel, dozeMeses, equilibrio, extrato, faixa, juntarOrcamentos, MESES_DA_VISAO, periodo, porChave, serieCaixa, serieContas, ticketMedio, trimestres, VISOES } from "../../domain/inicio.js";
import { aReceber, custosLancados, dinheiroDasVendas, FALTAS, fluxoPorMes, faltasDoPainel, gruposDeRecebimento, juntar, margemDoPeriodo, origens, paraLigar, parados, precisaDeVoce, caixaPrevisto, intervaloCaixa, PERIODOS_CAIXA, quandoFalta, recebimentosDasVendas, serieMargem } from "../../domain/inicio_decisao.js";
import { margemPorReal, pontoEquilibrio } from "../../domain/equilibrio.js";
import { hojeSP } from "../../domain/dia.js";
import { formatBRL, formatDate } from "../../domain/format.js";
import { rotuloMes } from "../../domain/painel.js";
import { emPalavras } from "../componentes.js";
import { clear, h, por, s, table } from "../dom.js";
import { icone } from "../icones.js";
import { anel, deitadas, grafico, linhaPequena, rosca } from "../graficos.js";
import { contarAte } from "../movimento.js";
import { janelaDePreencher } from "../preencher.js";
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
  const faltas = new Set(), talvez = (pedir) => pedir().catch(() => null); // agenda e obras: nem todo perfil ve, e a agenda do Google pode nao estar ligada
  const [base, veos, funil, pedidos, abertas, pagas, resumo, bancos, clientes, radar, previsao, fixas, avulsas, parcelas, recebidas, agenda, casas] = await Promise.all([
    fonte("custos e orçamentos do Zoho", carregarBase, faltas),
    fonte("orçamentos do VEOS", () => api.comercialOrcamentos(), faltas),
    fonte("funil", () => api.funil(), faltas),
    fonte("obras (pedidos)", () => api.fluxoPedidos(), faltas),
    fonte("contas a pagar", () => api.contasPagar("aberta"), faltas),
    fonte("contas pagas", () => api.contasPagar("paga"), faltas),
    fonte("contas a receber", () => api.fluxoResumo(), faltas),
    fonte("saldo dos bancos", () => api.caixaContas(), faltas),
    fonte("clientes", () => api.clientes(), faltas),
    fonte("alertas", () => api.radar(), faltas),
    fonte("previsão de caixa", () => api.caixaPrevisao(), faltas),
    fonte("contas fixas", () => api.caixaRecorrentes(), faltas),
    fonte("recebimentos avulsos", () => api.contasReceber("vivas"), faltas),
    fonte("parcelas a receber", () => api.fluxoParcelas("aberta"), faltas),
    fonte("parcelas recebidas", () => api.fluxoParcelas("recebida"), faltas),
    talvez(() => api.agendaEventos(hojeSP(), hojeSP(7))),
    talvez(() => api.instalacoes()),
  ]);
  return { faltas, base, veos, funil, pedidos, abertas, pagas, resumo, bancos, clientes, radar, previsao, fixas, avulsas, parcelas, recebidas, agenda, casas };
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
function metaDoMes(base, saidas) {
  if (!base) return null;
  const { p, imp, mix } = base;
  if (imp.tProduto === null || !mix.multiplicador || mix.mixProduto === null) return null;
  const canal = p.canais.find((c) => c.nome === p.canalPadrao) ?? p.canais[0];
  const mc = margemPorReal({ tProduto: imp.tProduto, tServico: imp.tServico, v: canal.v, multiplicador: mix.multiplicador, mixProduto: mix.mixProduto });
  const eq = pontoEquilibrio(saidas, mc);
  // sem custo fixo informado a conta daria zero: isso e falta de dado, nao meta batida
  return eq?.meta > 0 ? { valor: eq.meta, margem: mc.media, saidas, canal: canal.nome, simulado: imp.simulado } : null;
}

/** Sem os custos fixos no formulario, valem as contas que se repetem ja lancadas: ele nao precisa digitar de novo. */
function saidasDoMes(base, fixas, hoje) {
  if (!base) return null;
  const lancados = custosLancados(fixas?.recorrentes, hoje);
  if (base.p.fixos > 0 || !lancados.length) return base.saidas;
  const linhas = [...lancados, ...base.saidas.linhas.filter(([t, v]) => v > 0 && !/^(Custos fixos|Parcelas)/.test(t))];
  return { linhas, total: linhas.reduce((t, [, v]) => t + v, 0), semValor: base.saidas.semValor, lancados: true };
}

// ---------------------------------------------------------------- pecas da tela
const vazio = (texto, ...mais) => h("p", { class: "db-vazio" }, texto, mais);
const bloco = ({ titulo, sub, largo, calado }, ...dentro) => h("section", { class: `db-bloco${largo ? ` db-${largo}` : ""}` }, h("header", { class: calado ? "db-so-leitor" : null }, h("h2", null, titulo), sub ? h("p", null, sub) : null), dentro);
const grade = (...xs) => h("div", { class: "db-grade" }, xs);
const cartoes = (...xs) => h("div", { class: "db-cartoes" }, xs);

/** O traco vermelho que pulsa: falta um dado que so ele tem. Tocar abre a janela para digitar. */
const traco = () => h("i", { class: "db-traco", "aria-hidden": "true" });
const falta = (c, tipo, opcoes, texto = FALTAS[tipo].digite) => h("button", { type: "button", class: "db-falta", onclick: () => c.preencher(tipo, opcoes) }, traco(), texto);

/** Barrinha do quanto ja foi (a CSP nao deixa estilo no elemento: a largura vai no desenho). */
const barra = (pct) => s("svg", { class: "db-barra", viewBox: "0 0 100 6", preserveAspectRatio: "none", "aria-hidden": "true" }, s("rect", { class: "db-barra-trilho", width: 100, height: 6, rx: 3 }), s("rect", { class: "db-barra-cheio", width: Math.max(0, Math.min(100, pct)), height: 6, rx: 3 }));

/** Cartao de numero. Com `abrir`, tocar mostra a lista por tras dele. Com `pedir` ({ texto, abrir }) e sem valor, vira o convite para digitar. */
function cartao({ nome, valor, escrever = inteiro, detalhe, variacao, linha, cor = "azul", tom, abrir, pedir, desenho, pct, destaque }) {
  const topo = h("span", { class: "db-topo" }, desenho ? h("i", { class: "db-icone" }, icone(desenho)) : null, h("span", { class: "db-nome" }, nome));
  if (pedir && typeof valor !== "number") return h("button", { type: "button", class: "db-cartao db-em-falta", onclick: pedir.abrir }, topo, traco(), h("span", { class: "db-digite" }, pedir.texto));
  const numero = h("strong", { class: "db-numero" });
  if (typeof valor === "number") contarAte(numero, valor, escrever); else numero.textContent = "—";
  const dentro = [topo, numero,
    variacao ? h("span", { class: `db-variacao ${variacao.pct >= 0 ? "sobe" : "desce"}` }, `${variacao.pct >= 0 ? "▲" : "▼"} ${Math.abs(variacao.pct)}% sobre ${variacao.nome}${variacao.parcial ? ` até ${variacao.trecho}` : ""}`) : null,
    detalhe ? h("span", { class: "db-detalhe" }, detalhe) : null, pedir ? h("span", { class: "db-falta-mini" }, traco(), pedir.texto) : null, linha?.some((v) => v > 0) ? linhaPequena(linha, cor) : typeof pct === "number" ? barra(pct) : null];
  const classe = `db-cartao${tom ? ` db-${tom}` : ""}${destaque ? " db-destaque" : ""}`;
  const tocar = abrir ?? pedir?.abrir;
  return tocar ? h("button", { type: "button", class: classe, onclick: tocar }, dentro) : h("div", { class: classe }, dentro);
}
const linhaOrc = (o) => [o.href ? h("a", { href: o.href }, o.cliente || o.numero) : o.cliente || o.numero || "—", formatDate(o.dia), brl(o.total)];

const ETAPAS = [["qualificacao", "Qualificação"], ["visita", "Visita"], ["projeto", "Projeto"], ["proposta", "Proposta"], ["negociacao", "Negociação"]];
const ETAPA = Object.fromEntries(ETAPAS);
const OBRA = { rascunho: "A confirmar", confirmado: "Confirmada", entregue: "Entregue", faturado: "Faturada" };
const valorNegocio = (r) => Number(r.valor ?? r.dados?.valor_estimado) || 0;

/** Tudo o que os quatro campos usam, calculado uma vez por desenho. */
function montarContexto({ d, ano, visao, ref, hoje, ir, abrir, fechar, verAba, janela }) {
  const orc = juntarOrcamentos(d.base?.orc.orcamentos, d.veos?.orcamentos), p = periodo(visao, ref), tris = trimestres(ref, 8);
  const movs = ano.movimentos?.movimentos, bancos = d.bancos?.contas?.filter((x) => x.ativa && x.saldo_hoje !== null) ?? [];
  const saidas = saidasDoMes(d.base, d.fixas, hoje), meta = metaDoMes(d.base, saidas), ticket = ticketMedio(orc, hoje);
  const c = {
    d, ano, visao, ref, hoje, p, ir, verAba, orc, saidas, meta, ticket, tris, nMeses: MESES_DA_VISAO[visao], k: comercial(orc, p, hoje), historico: porChave(orc, tris), umAno: porChave(orc, dozeMeses(ref)), mudou: comparar(orc, visao, ref, hoje), movs,
    e: meta ? equilibrio({ metaMes: meta.valor, ticket: ticket?.valor, orcamentos: orc, visao, ref, hoje }) : null,
    ex: movs ? extrato(movs, p) : null, cp: d.abertas && d.pagas ? contas(d.abertas.contas, d.pagas.contas, p, hoje) : null,
    saldo: bancos.length ? bancos.reduce((t, x) => t + Number(x.saldo_hoje), 0) : null,
    negocios: d.funil ? (d.funil.registros ?? []).filter((r) => r.tipo === "oportunidade" && ETAPA[r.estado]) : null,
    obras: d.pedidos ? (d.pedidos.pedidos ?? []).filter((x) => OBRA[x.estado]) : null,
    quando: { ano: "no ano", sem: "no semestre", tri: "no trimestre" }[visao],
  };
  const informado = d.base?.respostas.pedidos?.dados?.por_orcamento ?? {}, umAno = andar("ano", hoje, -1, hoje), fechadas = orc.filter((o) => o.situacao === "fechada" && o.dia <= hoje), recentes = fechadas.filter((o) => o.dia >= umAno);
  const grupos = gruposDeRecebimento(d.avulsas?.contas), lancados = recebimentosDasVendas(grupos), dinheiro = (xs) => dinheiroDasVendas(xs, informado, d.pedidos?.pedidos, lancados), deOnde = (xs) => (d.clientes ? origens(xs, d.clientes.clientes) : null), metaDono = d.base?.p.metas?.meta_vendas_mes;
  Object.assign(c, {
    preencher: (tipo, opcoes) => janela(tipo, c, opcoes), metaDono: metaDono > 0 ? metaDono : null, mediaMes: recentes.reduce((t, o) => t + o.total, 0) / 12,
    parados: parados(orc, informado, hoje), dinheiro: dinheiro(c.k.fechadas), aberto: dinheiro(fechadas), ultimas: dinheiro(recentes), origem: deOnde(c.k.fechadas), origemAno: deOnde(recentes),
    margem: margemDoPeriodo(ano.painel?.meses, p), grupos, receber: d.avulsas && d.parcelas ? aReceber(d.avulsas.contas, d.parcelas.parcelas) : null,
  });
  c.ligar = paraLigar(grupos, c.ultimas.lista);
  // a meta que ele escolheu guia o ritmo; sem ela, o ponto de equilibrio
  c.alvo = c.metaDono ? { nome: "Meta", valor: c.metaDono } : meta ? { nome: "Ponto de equilíbrio", valor: meta.valor } : null;
  c.eMeta = c.metaDono ? equilibrio({ metaMes: c.metaDono, ticket: ticket?.valor, orcamentos: orc, visao, ref, hoje }) : null;
  c.faltas = faltasDoPainel({ p: d.base && saidas?.lancados ? { ...d.base.p, fixos: saidas.total } : d.base?.p, impostoSimulado: d.base?.imp.simulado && !d.base.p.simulacaoAdotada, saldo: d.bancos ? c.saldo : undefined, semInformar: c.ultimas.semInformar.length, negocios: c.negocios?.length, semOrigem: c.origemAno?.sem.length });
  const { k, cp } = c, CONTAS = ["#/contas-pagar", "Abrir contas a pagar"];
  // as listas que os numeros, as fatias e as barras abrem
  c.ver = {
    fechadas: () => abrir("Obras fechadas", p.rotulo, ["Cliente", "Data", "Valor"], k.fechadas.map(linhaOrc), "Nenhuma obra fechada neste período."),
    doMes: (k) => abrir("Obras fechadas", faixa(k).rotulo, ["Cliente", "Data", "Valor"], orc.filter((o) => o.situacao === "fechada" && dentro(o.dia, faixa(k))).map(linhaOrc), "Nenhuma obra fechada neste mês."),
    perdidas: () => abrir("Propostas não fechadas", `Recusadas ou expiradas · ${p.rotulo}`, ["Cliente", "Data", "Valor"], k.perdidas.map(linhaOrc), "Nenhuma proposta perdida neste período."),
    negociacao: () => abrir("Propostas em negociação", `Enviadas há até 90 dias.${k.semResposta.length ? ` Outras ${k.semResposta.length} estão há mais tempo sem resposta.` : ""}`, ["Cliente", "Enviada em", "Valor"], k.emNegociacao.map(linhaOrc), "Nenhuma proposta aguardando resposta."),
    obras: () => abrir("Obras em andamento", "Pedidos do VEOS, hoje", ["Cliente", "Situação", "Valor"], c.obras.map((x) => [h("a", { href: `#/pedidos/${x.id}` }, x.cliente_nome || x.numero), OBRA[x.estado], brl(x.valor_total)]), "Nenhuma obra em andamento registrada nos pedidos."),
    etapa: (id) => abrir(ETAPA[id], "Negócios abertos no funil", ["Negócio", "Valor estimado"], c.negocios.filter((r) => r.estado === id).map((r) => [r.titulo || "—", valorNegocio(r) ? brl(valorNegocio(r)) : "—"]), "Nenhum negócio nesta etapa.", ["#/funil", "Abrir o funil"]),
    vencem: () => abrir("Contas a pagar", `Em aberto · ${p.rotulo}`, ["Conta", "Vencimento", "Valor"], cp.vencem.map((x) => [x.descricao, formatDate(x.vencimento), brl(x.valor)]), "Nenhuma conta em aberto vence neste período.", CONTAS),
    vencidas: () => abrir("Contas em atraso", "Posição de hoje", ["Conta", "Vencimento", "Valor"], cp.vencidas.map((x) => [x.descricao, formatDate(x.vencimento), brl(x.valor)]), "Nenhuma conta vencida.", CONTAS),
    receber: (xs = c.receber ?? [], titulo = "A receber") => { const sem = c.ultimas.semInformar.length, informar = () => c.preencher("recebimentos", { dinheiro: c.ultimas });
      abrir(titulo, xs.length ? `${brl(xs.reduce((t, x) => t + x.valor, 0))} · do mais antigo para o mais novo` : null, ["De quem", "Vencimento", "Valor"], xs.map((x) => [h("span", null, x.nome, h("small", { class: "db-sub" }, x.detalhe)), h("span", { class: x.vencimento < hoje ? "db-tarde" : null }, formatDate(x.vencimento)),
        h("span", { class: "db-receber" }, brl(x.valor), h("button", { type: "button", class: "btn btn-ghost btn-mini", "aria-label": `Recebi de ${x.nome}, vencimento ${formatDate(x.vencimento)}`, onclick: () => fechar(() => c.preencher("receber", { conta: x })) }, "Recebi"))]), "Nada a receber com data marcada.",
        ["#/recebimentos", "Abrir recebimentos"], sem ? [informar, `${plural(sem, "venda", "vendas")} sem informar`] : null, c.ligar.length ? [informar, "Ligar às vendas"] : null); },
    semana: (xs) => abrir("Vencem em 7 dias", null, ["Conta", "Vencimento", "Valor"], xs.map((x) => [x.descricao, formatDate(x.vencimento), brl(x.valor)]), "Nada vence nos próximos 7 dias.", CONTAS),
    alertas: (xs) => abrir("Alertas graves", "Do mais recente para o mais antigo", ["Alerta", "O que fazer"], xs.map((a) => [emPalavras(a.titulo), emPalavras(a.mensagem)]), "Nenhum alerta grave.", ["#/radar", "Abrir alertas e tarefas"]),
    semResposta: () => abrir("Propostas sem resposta", "Enviadas há mais de 90 dias", ["Cliente", "Enviada em", "Valor"], k.semResposta.map(linhaOrc), "Nenhuma proposta sem resposta."),
    origem: (g) => abrir(g.nome, `Vendas · ${p.rotulo}`, ["Cliente", "Data", "Valor"], g.lista.map(linhaOrc), "Nenhuma venda."),
    pagas: () => abrir("Contas pagas", p.rotulo, ["Conta", "Paga em", "Valor"], cp.pagas.map((x) => [x.descricao, formatDate(x.pago_em), brl(x.valor_pago ?? x.valor)]), "Nenhuma conta paga neste período.", CONTAS),
    extrato: (x = p) => abrir("Lançamentos do extrato", x.rotulo, ["Descrição", "Data", "Valor"], (extrato(movs, x)?.lancamentos ?? []).map((m) => [m.descricao || "—", formatDate(m.data), brl(m.valor)]), "Nenhum lançamento neste período.", ["#/cfo/caixa", "Abrir caixa e extrato"]),
  };
  return c;
}

const tri = (k) => k.includes("T"), curto = (k) => (tri(k) ? `${k.slice(6)}º tri` : k.length === 7 ? rotuloMes(k).slice(0, 3) : `${Number(k.slice(8))}/${rotuloMes(k.slice(0, 7)).slice(0, 3)}`);
/** Eixo do periodo escolhido. No ano, uma barra por trimestre e tocar abre o trimestre; no trimestre e em 6 meses, uma por mes e tocar mostra a lista. */
function eixo(c) {
  const ano = c.visao === "ano", chaves = chavesDoPeriodo(c.visao, c.ref);
  return { chaves, rotulo: curto, nome: (k) => faixa(k).rotulo, coluna1: ano ? "Trimestre" : "Mês", destaque: chaves.findIndex((k) => dentro(c.hoje, faixa(k))), formatar: brl, compacto: mil,
    podeEscolher: (k) => faixa(k).de <= c.hoje, convite: ano ? "abrir o trimestre" : "ver as vendas", aoEscolher: (k) => (ano ? c.ir("tri", faixa(k).de) : c.ver.doMes(k)) };
}
/** Eixo dos ultimos 8 trimestres: tocar abre o trimestre. */
const eixoTris = (c) => ({ chaves: c.tris, rotulo: (k) => `${k.slice(6)}º/${k.slice(2, 4)}`, nome: (k) => faixa(k).rotulo, coluna1: "Trimestre", destaque: c.tris.length - 1, convite: "abrir o trimestre", aoEscolher: (k) => c.ir("tri", faixa(k).de) });
const noPeriodo = (c) => `${c.p.rotulo}, por ${c.visao === "ano" ? "trimestre" : "mês"}`;

// ---------------------------------------------------------------- graficos
function blocoRitmo(c, largo) {
  const a = acumulado(c.orc, c.visao, c.ref, c.hoje, c.alvo?.valor), nomeRitmo = c.alvo?.nome === "Meta" ? "Ritmo da meta" : "Ritmo para empatar";
  return bloco({ titulo: "Vendas acumuladas", largo, calado: true },
    grafico({ titulo: "Vendas acumuladas e o ritmo", chaves: a.chaves, rotulo: curto, nome: (k) => faixa(k).rotulo, coluna1: c.visao === "ano" ? "Mês" : "Até", formatar: brl, compacto: mil, altura: 270, destaque: a.vendido.findLastIndex((v) => v !== null), referencia: a.meta ? { nome: c.alvo.nome, valor: a.meta } : null,
      series: [{ nome: "Vendido", valores: a.vendido, cor: "azul", tipo: "area" }, ...(a.ritmo ? [{ nome: nomeRitmo, valores: a.ritmo, cor: "cinza", tipo: "tracejada" }] : [])] }));
}
function blocoVendas(c, largo) {
  const v = porChave(c.orc, chavesDoPeriodo(c.visao, c.ref));
  return bloco({ titulo: "Vendas fechadas", largo }, v.vendido.some((x) => x > 0)
    ? grafico({ titulo: "Vendas fechadas", ...eixo(c), series: [{ nome: "Vendido", valores: v.vendido, cor: "azul", tipo: "coluna" }], referencia: c.alvo && { nome: c.alvo.nome, valor: c.alvo.valor * (c.visao === "ano" ? 3 : 1) } })
    : vazio("Nenhuma venda fechada neste período."));
}
function blocoPropostas(c, largo) {
  const { k } = c, conta = (xs) => plural(xs.length, "proposta", "propostas");
  const fatias = [{ id: "fechadas", nome: "Fechadas", valor: k.vendido, cor: "azul", detalhe: conta(k.fechadas) }, { id: "negociacao", nome: "Em negociação hoje", valor: k.valorEmNegociacao, cor: "ouro", detalhe: conta(k.emNegociacao) }, { id: "perdidas", nome: "Não fechadas", valor: k.valorPerdido, cor: "violeta", detalhe: conta(k.perdidas) }];
  return bloco({ titulo: "Para onde foram as propostas", largo }, fatias.some((f) => f.valor > 0)
    ? rosca({ titulo: "Para onde foram as propostas", fatias, formatar: inteiro, centro: { valor: k.conversao === null ? "—" : `${k.conversao}%`, nome: "de fechamento" }, aoEscolher: (id) => c.ver[id]() })
    : vazio("Nenhuma proposta neste período."));
}
function blocoFunil(c, largo) {
  const linhas = ETAPAS.map(([id, nome]) => {
    const xs = (c.negocios ?? []).filter((r) => r.estado === id), v = xs.reduce((t, r) => t + valorNegocio(r), 0);
    return { nome, detalhe: v ? inteiro(v) : null, valor: xs.length, texto: String(xs.length), aoTocar: () => c.ver.etapa(id) };
  });
  return bloco({ titulo: "Funil", largo }, !c.negocios ? vazio("Não carregou.")
    : c.negocios.length ? deitadas({ titulo: "Negócios por etapa", linhas }) : [vazio("Nenhum negócio aberto no funil."), falta(c, "negocio")]);
}
function blocoResultado(c, largo) {
  return bloco({ titulo: "Fechou ou não fechou", largo }, [...c.historico.fechadas, ...c.historico.perdidas].some(Boolean)
    ? grafico({ titulo: "Propostas fechadas e não fechadas por trimestre", ...eixoTris(c), empilhar: true, contagem: true, formatar: String, compacto: String,
      series: [{ nome: "Fechadas", valores: c.historico.fechadas, cor: "azul", tipo: "coluna" }, { nome: "Não fechadas", valores: c.historico.perdidas, cor: "violeta", tipo: "coluna" }] })
    : vazio("Nenhuma proposta decidida nos últimos 8 trimestres."));
}
function blocoMaiores(c, largo) {
  const xs = [...c.k.fechadas].sort((a, b) => b.total - a.total).slice(0, 6);
  return bloco({ titulo: "Maiores vendas do período", largo }, xs.length
    ? deitadas({ titulo: "Maiores vendas", linhas: xs.map((o) => ({ nome: o.cliente || o.numero || "—", detalhe: formatDate(o.dia), valor: o.total, texto: inteiro(o.total), href: o.href })) })
    : vazio("Nenhuma obra fechada neste período."));
}
function blocoCaixa(c, largo) {
  const x = c.movs ? serieCaixa(c.movs, c.visao, c.ref) : null;
  return bloco({ titulo: "Entrou e saiu do caixa", largo }, x
    ? grafico({ titulo: "Entradas e saídas do caixa", ...eixo(c), ...(c.visao === "ano" ? {} : { convite: "ver o extrato", aoEscolher: (k) => c.ver.extrato(faixa(k)) }), series: [{ nome: "Entrou", valores: x.entrou, cor: "azul", tipo: "coluna" }, { nome: "Saiu", valores: x.saiu, cor: "ouro", tipo: "coluna" }] })
    : c.movs ? [vazio("O extrato deste período ainda não foi importado."), h("a", { class: "db-falta", href: "#/cfo/caixa" }, traco(), "Importe o extrato")] : vazio("Não carregou. ", h("a", { href: "#/cfo/caixa" }, "Abrir caixa e extrato")));
}
function blocoContas(c, largo) {
  const x = c.cp ? serieContas(c.d.abertas.contas, c.d.pagas.contas, c.visao, c.ref, c.hoje) : null;
  return bloco({ titulo: "Contas a pagar", largo }, x
    ? grafico({ titulo: "Contas pagas, a vencer e vencidas", ...eixo(c), aoEscolher: null, empilhar: true,
      series: [{ nome: "Pagas", valores: x.pagas, cor: "azul", tipo: "coluna" }, { nome: "A vencer", valores: x.aVencer, cor: "ouro", tipo: "coluna" }, { nome: "Vencidas", valores: x.vencidas, cor: "risco", tipo: "coluna" }] })
    : vazio(c.cp ? "Nenhuma conta neste período. " : "Não carregou. ", h("a", { href: "#/contas-pagar" }, "Abrir contas a pagar")));
}
function blocoFaturado(c, largo) {
  const chaves = chavesDoPeriodo(c.visao, c.ref), vendido = porChave(c.orc, chaves).vendido;
  const faturado = chaves.map((k) => juntar(doPainel(c.ano.painel?.meses, faixa(k))?.faturado, dinheiroDasVendas(c.orc.filter((o) => o.situacao === "fechada" && dentro(o.dia, faixa(k))), c.d.base?.respostas.pedidos?.dados?.por_orcamento, c.d.pedidos?.pedidos).faturado));
  return bloco({ titulo: "Vendido e faturado", largo }, [...vendido, ...faturado].some((v) => v > 0)
    ? grafico({ titulo: "Vendido e faturado", ...eixo(c), series: [{ nome: "Vendido", valores: vendido, cor: "azul", tipo: "coluna" }, { nome: "Faturado", valores: faturado, cor: "ouro", tipo: "coluna" }] })
    : vazio("Nada vendido nem faturado neste período."));
}
function blocoSaidas(c, largo) {
  const linhas = c.saidas?.linhas.filter(([, v]) => v > 0) ?? [], total = linhas.reduce((t, [, v]) => t + v, 0);
  // sem os custos fixos no formulario, as contas em aberto do periodo, que sao dado de verdade
  if (!linhas.length && c.cp?.vencem.length) {
    const xs = [...c.cp.vencem].sort((a, b) => b.valor - a.valor).slice(0, 6);
    return bloco({ titulo: "Para onde vai o dinheiro", sub: `Contas em aberto ${c.quando}: ${inteiro(c.cp.aPagar)}`, largo },
      deitadas({ titulo: "Contas em aberto", cor: "ouro", linhas: xs.map((x) => ({ nome: x.descricao, detalhe: `vence em ${formatDate(x.vencimento)}`, valor: Number(x.valor), texto: inteiro(x.valor), aoTocar: c.ver.vencem })) }), falta(c, "fixos"));
  }
  return bloco({ titulo: "Para onde vai o dinheiro", sub: total ? `Saídas fixas: ${inteiro(total)} por mês` : "Saídas fixas por mês", largo }, linhas.length
    ? deitadas({ titulo: "Saídas fixas do mês", cor: "ouro", linhas: [...linhas].sort((a, b) => b[1] - a[1]).map(([t, v]) => { const [, nome, resto] = /^([^(]+?)\s*(?:\((.+)\))?$/.exec(t) ?? [null, t]; return { nome, detalhe: resto, valor: v, texto: inteiro(v) }; }) })
    : [vazio("Sem os custos fixos não dá para saber."), falta(c, "fixos")]);
}

/** O destaque: anel com o quanto do ponto de equilibrio (ou da meta, se ele ainda nao informou os custos) ja foi vendido e a frase que resume. */
function blocoEquilibrio(c, largo, soEquilibrio = false) {
  const e = c.e ?? (soEquilibrio ? null : c.eMeta), daMeta = !c.e;
  if (!e) {
    // sem nada para comparar: mostra o que existe (vendido e fechamento) e pede o que falta
    const f = c.umAno.fechadas.reduce((t, n) => t + n, 0), n = c.umAno.perdidas.reduce((t, x) => t + x, f), semCustos = c.d.base && !(c.saidas.total > 0);
    return h("section", { class: `db-bloco db-heroi db-${largo}` },
      n ? anel({ pct: Math.round((100 * f) / n), rotulo: "Propostas fechadas em 12 meses", legenda: "fechamento em 12 meses" }) : null,
      h("div", { class: "db-frase" }, h("h2", null, `${inteiro(c.k.vendido)} vendidos ${c.quando}`), h("p", null, !c.d.base ? "O ponto de equilíbrio não carregou" : semCustos ? "Falta saber quanto a VOICE gasta por mês" : "Faltam itens com custo para calcular o ponto de equilíbrio")),
      semCustos ? falta(c, "fixos") : null);
  }
  const escopo = c.quando, bateu = e.falta === 0, ritmo = e.vendido - e.esperado, fim = daMeta ? "para a meta" : "para empatar";
  const frase = bateu ? (daMeta ? "Meta batida" : "Ponto de equilíbrio atingido") : e.obrasFaltam === null ? `Faltam ${inteiro(e.falta)} ${fim}` : `${e.obrasFaltam === 1 ? "Falta" : "Faltam"} ${plural(e.obrasFaltam, "obra", "obras")} ${fim}`;
  const situacao = bateu ? `${inteiro(e.sobra)} acima do necessário` : e.restam > 0 ? `${ritmo >= 0 ? `${inteiro(ritmo)} à frente` : `${inteiro(-ritmo)} atrás`} do ritmo · ${plural(e.restam, "dia útil", "dias úteis")} pela frente` : `Faltaram ${inteiro(e.falta)}`;
  return h("section", { class: `db-bloco db-heroi db-${largo}${bateu ? " db-bateu" : ""}` },
    anel({ pct: e.pct, marca: e.restam > 0 && !bateu ? (100 * e.esperado) / e.meta : null, rotulo: `Vendido em relação ${daMeta ? "à meta" : "ao ponto de equilíbrio"} ${escopo}`, legenda: daMeta ? "da meta" : "do ponto de equilíbrio" }),
    h("div", { class: "db-frase" }, h("h2", null, frase), h("p", null, h("strong", null, inteiro(e.vendido)), ` vendidos de ${inteiro(e.meta)} ${escopo}`), h("p", { class: "db-ritmo" }, situacao)),
    daMeta && c.d.base && !(c.saidas.total > 0) ? falta(c, "fixos") : null);
}

// ---------------------------------------------------------------- o que decidir (30/12/2026)
/** O que precisa dele hoje e, embaixo, os numeros que so ele tem. */
function blocoPrecisa(c) {
  const { d } = c, xs = precisaDeVoce({ abertas: d.abertas?.contas, alertas: d.radar?.alertas, tarefas: d.radar?.tarefas, instalacoes: d.casas?.instalacoes, eventos: d.agenda?.eventos, orcParados: c.parados, semResposta: c.k.semResposta, receber: c.receber, ligar: c.ligar, hoje: c.hoje });
  const abre = { vencidas: c.ver.vencidas, semana: (x) => c.ver.semana(x.lista), alertas: (x) => c.ver.alertas(x.lista), semResposta: c.ver.semResposta, parados: () => c.preencher("parados"), cobrar: (x) => c.ver.receber(x.lista, "Para cobrar"), entram: (x) => c.ver.receber(x.lista, "Entram em 7 dias"), ligar: () => c.preencher("recebimentos", { dinheiro: c.ultimas }) };
  const doAno = { recebimentos: { dinheiro: c.ultimas }, origem: { origem: c.origemAno } };
  return bloco({ titulo: "Precisa de você", largo: "12" },
    xs.length ? h("ul", { class: "pv" }, xs.map((x) => {
      const dentro = [h("span", null, h("b", null, x.nome), h("small", null, emPalavras(x.detalhe ?? ""))), x.valor ? h("strong", null, inteiro(x.valor)) : null], classe = x.tom === "grave" ? "pv-grave" : null;
      return h("li", null, x.href ? h("a", { class: classe, href: x.href }, dentro) : h("button", { type: "button", class: classe, onclick: () => abre[x.id](x) }, dentro));
    })) : vazio("Nada urgente."),
    c.faltas.length ? h("div", { class: "pv-faltas" }, h("p", null, c.faltas.length === 1 ? "Falta um número que só você tem" : `Faltam ${c.faltas.length} números que só você tem`), h("div", null, c.faltas.map((f) => falta(c, f.id, doAno[f.id])))) : null);
}
function blocoParados(c, largo) {
  const x = c.parados;
  return bloco({ titulo: "Orçamentos parados", largo }, x.lista.length
    ? deitadas({ titulo: "Orçamentos parados por tempo", cor: "ouro", linhas: x.faixas.filter((f) => f.lista.length).map((f) => ({ nome: f.nome, detalhe: plural(f.lista.length, "orçamento", "orçamentos"), valor: f.total, texto: inteiro(f.total), aoTocar: () => c.preencher("parados", { faixa: f.id }) })) })
    : vazio("Nenhum orçamento parado."));
}
function blocoOrigem(c, largo) {
  const x = c.origem;
  return bloco({ titulo: "De onde vem a venda", largo }, !x ? vazio("Não carregou.")
    : !x.grupos.length && !x.sem.length ? vazio("Nenhuma venda fechada neste período.")
    : [x.grupos.length ? deitadas({ titulo: "Vendas por origem", linhas: x.grupos.slice(0, 6).map((g) => ({ nome: g.nome, detalhe: plural(g.lista.length, "venda", "vendas"), valor: g.total, texto: inteiro(g.total), aoTocar: () => c.ver.origem(g) })) }) : null,
      x.sem.length ? [vazio(`${plural(x.sem.length, "venda", "vendas")} sem origem: ${inteiro(x.totalSem)}`), falta(c, "origem")] : null]);
}
/** As datas do calendario valem enquanto o VEOS esta aberto. */
const datasDoCaixa = { de: null, ate: null };
/** Caixa previsto, no periodo que ele escolher (01/01/2027): dia, semana, mes, trimestre, semestre, ano ou datas no calendario. */
function blocoProximos(c, largo) {
  const titulo = "Caixa previsto";
  if (!c.d.abertas || !c.d.avulsas) return bloco({ titulo, largo }, vazio("Não carregou."));
  const caixa = bloco({ titulo, sub: " ", largo }), sub = caixa.querySelector("header p"), corpo = h("div", { class: "db-caixa" });
  let opcao = lembrado("caixa", PERIODOS_CAIXA, "sem");
  const opcoes = h("div", { class: "ini-visoes db-periodos", role: "group", "aria-label": "Período do caixa" });
  const dataBR = (d) => formatDate(d), curta = (d) => dataBR(d).slice(0, 5);
  const campo = (chave, rotulo, valor) => h("label", null, h("span", null, rotulo), h("input", { type: "date", value: valor, onchange: (e) => { datasDoCaixa[chave] = e.target.value; desenhar(); } }));
  function desenhar() {
    const { de, ate } = intervaloCaixa(opcao, c.hoje, datasDoCaixa);
    const x = caixaPrevisto({ avulsas: c.d.avulsas?.contas, parcelas: c.d.parcelas?.parcelas, abertas: c.d.abertas?.contas, recorrentes: c.d.fixas?.recorrentes, informadas: c.aberto.lista }, de, ate, c.hoje);
    const mes = x.passo === "mes", rotulo = (k) => (mes ? rotuloMes(k).slice(0, 3) : curta(k)), nome = (k) => (mes ? faixa(k).rotulo : x.passo === "semana" ? `semana de ${curta(k)}` : dataBR(k));
    const aperto = de <= c.hoje ? quandoFalta(c.saldo, x) : null;
    opcoes.replaceChildren(...PERIODOS_CAIXA.map(([id, t]) => h("button", { type: "button", "aria-pressed": String(id === opcao), onclick: () => { opcao = id; lembrar("caixa", id); desenhar(); } }, t)));
    sub.textContent = `${de === ate ? dataBR(de) : `${dataBR(de)} a ${dataBR(ate)}`}: entram ${inteiro(x.entra)}, saem ${inteiro(x.sai)}`;
    por(clear(corpo), opcao === "livre" ? h("div", { class: "db-datas" }, campo("de", "De", de), campo("ate", "Até", ate)) : null,
      x.entra > 0 || x.sai > 0 ? grafico({ titulo: "Entradas e saídas previstas", chaves: x.chaves, rotulo, nome, coluna1: { dia: "Dia", semana: "Semana", mes: "Mês" }[x.passo], formatar: brl, compacto: mil, series: [{ nome: "Entra", valores: x.entradas, cor: "azul", tipo: "coluna" }, { nome: "Sai", valores: x.saidas, cor: "ouro", tipo: "coluna" }] }) : vazio("Nada previsto nestas datas."),
      aperto ? h("p", { class: "notice notice-risk" }, `Com o saldo de hoje, falta ${inteiro(aperto.falta)} em ${nome(aperto.mes)}.`) : null,
      x.aplicado > 0 ? vazio(`Das saídas, ${inteiro(x.aplicado)} vão para aplicação e cotas: saem da conta, mas continuam sendo da empresa e não contam como despesa.`) : null,
      vazio("Conta o que está em aberto (contas e recebimentos lançados). Imposto estimado não entra."),
      x.semData > 0 ? vazio(`${inteiro(x.semData)} a receber sem data não entram no gráfico.`) : null,
      x.entra === 0 && c.ultimas.semInformar.length ? falta(c, "recebimentos", { dinheiro: c.ultimas }, "Digite o que falta receber") : null, c.d.bancos && c.saldo === null ? falta(c, "saldo") : null);
  }
  caixa.append(opcoes, corpo);
  desenhar();
  return caixa;
}
function blocoMargem(c, largo) {
  const x = serieMargem(c.ano.painel?.meses, chavesDoPeriodo(c.visao, c.ref)), ano = c.visao === "ano";
  return bloco({ titulo: "Venda e custo", sub: `${noPeriodo(c)}, antes de imposto e comissão`, largo }, x.venda.some(Boolean)
    ? grafico({ titulo: "Venda e custo dos itens", ...eixo(c), series: [{ nome: "Venda", valores: x.venda, cor: "azul", tipo: "coluna" }, { nome: "Custo", valores: x.custo, cor: "ouro", tipo: "coluna" }] }) : vazio(c.ano.painel ? "Nenhuma venda com custo cadastrado neste período." : "Não carregou."),
    x.noVermelho.map((k) => h("button", { type: "button", class: "db-falta", onclick: () => { if (ano) c.ir("tri", faixa(k).de); else c.ver.doMes(k); } }, traco(), `${ano ? "No" : "Em"} ${faixa(k).rotulo} o custo passou da venda. Confira`)));
}
const perguntar = (setor, quem, pergunta) => h("a", { class: "btn btn-ghost", href: `#/diretores?setor=${setor}&pergunta=${encodeURIComponent(pergunta)}` }, `Perguntar ao ${quem}`);

// ---------------------------------------------------------------- os quatro campos
const cVendido = (c) => cartao({ desenho: "vender", destaque: true, nome: `Vendido ${c.quando}`, valor: c.k.vendido, variacao: c.mudou && { ...c.mudou, trecho: formatDate(c.mudou.ate).slice(0, 5) }, detalhe: c.mudou ? null : plural(c.k.fechadas.length, "obra fechada", "obras fechadas"), linha: c.historico.vendido, abrir: c.ver.fechadas });
const cObraMedia = (c) => cartao({ desenho: "empresa", nome: "Obra média", valor: c.ticket?.valor, detalhe: c.ticket ? `${plural(c.ticket.vendas, "venda", "vendas")} em 12 meses` : "sem vendas em 12 meses" });
const cNegociacao = (c) => cartao({ desenho: "conversa", nome: "Em negociação", valor: c.k.valorEmNegociacao, detalhe: `${plural(c.k.emNegociacao.length, "proposta", "propostas")} · hoje`, abrir: c.ver.negociacao });
const cObras = (c) => cartao({ desenho: "operacao", nome: "Obras em andamento", valor: c.obras?.length, escrever: (v) => String(Math.round(v)), detalhe: c.obras ? `${inteiro(c.obras.reduce((t, x) => t + Number(x.valor_total || 0), 0))} · hoje` : "não carregou", abrir: c.obras ? c.ver.obras : null });
/** "Conta no banco R$ 19.317 · Dinheiro em espécie R$ 2.000": o saldo separado, debaixo da soma. */
const contasDoSaldo = (contas) => { const l = contas.filter((x) => x.ativa && x.saldo_hoje !== null); return l.length > 1 ? l.map((x) => `${x.nome} ${inteiro(x.saldo_hoje)}`).join(" · ") : "hoje"; };
const cSaldo = (c) => cartao({ desenho: "financeiro", nome: "Saldo em conta", valor: c.saldo, detalhe: c.d.bancos ? contasDoSaldo(c.d.bancos.contas) : "não carregou", tom: c.saldo < 0 ? "grave" : null, pedir: c.d.bancos && c.saldo === null ? { texto: FALTAS.saldo.digite, abrir: () => c.preencher("saldo") } : null });
/** Parcelas dos pedidos mais o que ele informou das vendas sem pedido. Sem nenhum dos dois e com venda recente, o traco vermelho. */
function cReceber(c) {
  const { resumo } = c.d, sem = c.ultimas.semInformar.length, parcelas = resumo && (c.obras?.length || Number(resumo.a_receber) > 0) ? Number(resumo.a_receber) : null;
  const valor = juntar(parcelas, c.aberto.aReceber) ?? (resumo && !sem ? 0 : null);
  return cartao({ desenho: "mais", nome: "A receber", valor, detalhe: !resumo ? "não carregou" : Number(resumo.vencido) > 0 ? `${inteiro(resumo.vencido)} vencido` : "nada vencido", abrir: valor === null || !c.receber ? null : () => c.ver.receber(),
    pedir: resumo && sem ? { texto: valor === null ? "Digite o que falta receber" : `${plural(sem, "venda", "vendas")} sem informar`, abrir: () => c.preencher("recebimentos", { dinheiro: c.ultimas }) } : null });
}
function cMeta(c) {
  const v = c.metaDono === null ? null : c.metaDono * c.nMeses, abrir = () => c.preencher("meta");
  return cartao({ desenho: "direcao", pct: v ? c.eMeta.pct : undefined, nome: `Meta ${c.quando.replace("no ", "do ")}`, valor: v, detalhe: v ? `${c.eMeta.pct}% vendido` : null, abrir, pedir: v || !c.d.base ? null : { texto: FALTAS.meta.digite, abrir } });
}
const cMargem = (c) => cartao({ desenho: "raio", nome: "Margem estimada", valor: c.margem?.pct, escrever: (v) => `${v.toFixed(1).replace(".", ",")}%`, detalhe: c.margem ? `sobram ${inteiro(c.margem.lucro_bruto)} antes de imposto e comissão` : c.ano.painel ? "sem venda com custo no período" : "não carregou", tom: c.margem?.pct < 0 ? "grave" : null, abrir: () => c.verAba("financeiro") });
const cParados = (c) => cartao({ desenho: "relogio", nome: "Orçamentos parados", valor: c.d.base || c.d.veos ? c.parados.total : null, detalhe: `${plural(c.parados.lista.length, "orçamento", "orçamentos")} sem enviar`, abrir: () => c.preencher("parados") });
const cVisitas = (c) => cartao({ desenho: "hoje", nome: "Visitas e reuniões", valor: c.d.agenda?.eventos?.length, escrever: (v) => String(Math.round(v)), detalhe: c.d.agenda ? "nos próximos 7 dias" : "agenda não carregou", abrir: () => { location.hash = "#/agenda"; } });
/** Faturado e recebido do periodo: notas e parcelas do VEOS mais o que ele informou das vendas do periodo. */
function cDinheiro(c, nome, campo) {
  const valor = juntar(doPainel(c.ano.painel?.meses, c.p)?.[campo], c.dinheiro[campo]), falta_ = c.dinheiro.lista.some((o) => o[campo] === null);
  return cartao({ desenho: campo === "faturado" ? "carta" : "feito", nome: `${nome} ${c.quando}`, valor, detalhe: valor === null ? (c.k.fechadas.length ? null : "sem venda no período") : "vendas do período e notas", pedir: falta_ && valor === null && c.d.base ? { texto: campo === "faturado" ? "Digite o que faturou" : FALTAS.recebimentos.digite, abrir: () => c.preencher("recebimentos") } : null });
}
const cPagar = (c) => cartao({ desenho: "enviar", nome: `A pagar ${c.quando}`, valor: c.cp?.aPagar, detalhe: c.cp ? plural(c.cp.vencem.length, "conta em aberto", "contas em aberto") : "não carregou", abrir: c.cp ? c.ver.vencem : null });
const cAtraso = (c) => cartao({ desenho: "relogio", nome: "Em atraso", valor: c.cp?.vencido, detalhe: c.cp ? `${plural(c.cp.vencidas.length, "conta vencida", "contas vencidas")} · hoje` : "não carregou", tom: c.cp?.vencido > 0 ? "grave" : null, abrir: c.cp ? c.ver.vencidas : null });

const secao = (c, nome, aba) => h("div", { class: "db-secao" }, h("h2", null, nome), h("button", { type: "button", onclick: () => c.verAba(aba), "aria-label": `Ver tudo do ${nome.toLowerCase()}` }, "Ver tudo ›"));

function abaGeral(c) {
  return [
    grade(blocoEquilibrio(c, "5"), blocoRitmo(c, "7")),
    cartoes(cVendido(c), cMeta(c), cNegociacao(c), cMargem(c), cObras(c), cSaldo(c), cReceber(c), cPagar(c)),
    grade(blocoPrecisa(c)),
    secao(c, "Comercial", "comercial"), grade(blocoPropostas(c, "6"), blocoFunil(c, "6")),
    secao(c, "Financeiro", "financeiro"), grade(blocoProximos(c, "7"), blocoSaidas(c, "5")),
  ];
}
/** Receitas contra despesas, mes a mes, com o saldo. */
function blocoFluxo(c, largo) {
  const x = fluxoPorMes(chavesDoPeriodoEmMeses(c), { avulsas: c.d.avulsas?.contas, parcelas: c.d.parcelas?.parcelas, recebidas: c.d.recebidas?.parcelas, abertas: c.d.abertas?.contas, pagas: c.d.pagas?.contas, recorrentes: c.d.fixas?.recorrentes }, c.hoje);
  const total = (xs) => xs.reduce((t, v) => t + v, 0), nome = (k) => faixa(k).rotulo;
  return bloco({ titulo: "Receitas e despesas", sub: `${c.p.rotulo}: entram ${inteiro(total(x.receitas))}, saem ${inteiro(total(x.despesas))}, saldo ${inteiro(total(x.saldo))}`, largo },
    [...x.receitas, ...x.despesas].some((v) => v > 0)
      ? [grafico({ titulo: "Receitas, despesas e saldo por mês", chaves: x.chaves, rotulo: (k) => rotuloMes(k).slice(0, 3), nome, coluna1: "Mês", formatar: brl, compacto: mil, series: [{ nome: "Entra", valores: x.receitas, cor: "azul", tipo: "coluna" }, { nome: "Sai", valores: x.despesas, cor: "ouro", tipo: "coluna" }] }),
        h("ul", { class: "list-plain" }, x.chaves.map((k, i) => h("li", { class: "field-hint" }, `${nome(k)}: saldo ${inteiro(x.saldo[i])}`)))]
      : vazio("Nada lançado neste período."));
}
const chavesDoPeriodoEmMeses = (c) => (c.visao === "ano" ? Array.from({ length: 12 }, (_, i) => `${c.p.de.slice(0, 4)}-${String(i + 1).padStart(2, "0")}`) : chavesDoPeriodo(c.visao, c.ref));
/** O que sobra das vendas de cada mes contra os custos fixos, e o que ajustar. */
function blocoLucro(c, largo) {
  const { meta, ticket } = c;
  if (!meta) return bloco({ titulo: "Lucro das vendas contra os custos", largo }, vazio(c.saidas?.total > 0 ? "Faltam itens com custo cadastrado para saber quanto sobra de cada venda." : "Sem custos lançados não dá para calcular."));
  const chaves = chavesDoPeriodoEmMeses(c), m = meta.margem / 100, sobra = porChave(c.orc, chaves).vendido.map((v) => Math.round(v * m * 100) / 100), custo = meta.saidas.total;
  const media = c.mediaMes, obras = (valor, margem) => (valor > 0 && margem > 0 ? (custo / (valor * margem)).toFixed(1).replace(".", ",") : null);
  const dicas = ticket ? [
    `Volume: empatar pede cerca de ${obras(ticket.valor, m)} obras de ${inteiro(ticket.valor)} por mês. A média dos últimos 12 meses foi ${inteiro(media)} por mês.`,
    `Obra 10% maior: cerca de ${obras(ticket.valor * 1.1, m)} obras por mês.`,
    `Preço 5% maior, sem perder venda: até cerca de ${obras(ticket.valor, m + 0.05)} obras por mês (antes do imposto sobre o aumento).`,
    "Entrada maior e menos parcelas: não muda quanto precisa vender, mas o dinheiro entra antes.",
  ] : [];
  const faltam = [c.saidas.linhas.some(([t]) => /equipe|sal[aá]ri|terceiri/i.test(t)) ? null : "salários e terceirizados", c.saidas.linhas.some(([t]) => /retirada|pr[oó]-labore/i.test(t)) ? null : "sua retirada", c.saidas.linhas.some(([t]) => /simples|imposto|d[ií]vida/i.test(t)) ? null : "parcelas de impostos e do Simples"].filter(Boolean);
  return bloco({ titulo: "Lucro das vendas contra os custos", sub: `Custos de ${inteiro(custo)} por mês · sobra ${String(meta.margem).replace(".", ",")}% de cada venda · empata vendendo ${inteiro(meta.valor)} por mês`, largo },
    grafico({ titulo: "Sobra das vendas e custos fixos por mês", chaves, rotulo: (k) => rotuloMes(k).slice(0, 3), nome: (k) => faixa(k).rotulo, coluna1: "Mês", formatar: brl, compacto: mil, series: [{ nome: "Sobra das vendas", valores: sobra, cor: "azul", tipo: "coluna" }], referencia: { nome: "Custos fixos", valor: custo } }),
    dicas.length ? h("ul", null, dicas.map((t) => h("li", null, t))) : null,
    faltam.length ? h("p", { class: "notice notice-warn" }, `Ainda fora da conta: ${faltam.join(", ")}. Com eles, a venda necessária é maior.`) : null);
}

function abaEquilibrio(c) {
  if (!c.e) return [grade(blocoEquilibrio(c, "5", true), blocoRitmo(c, "7"), blocoFluxo(c, "12"), blocoLucro(c, "12"), blocoVendas(c, "7"), blocoSaidas(c, "5"))];
  const { e, meta, ticket } = c, conta = (v) => String(Math.round(v));
  return [
    grade(blocoEquilibrio(c, "5"), blocoRitmo(c, "7")),
    cartoes(
      cartao({ desenho: "direcao", nome: "Obras para empatar", valor: e.obrasMeta, escrever: conta, detalhe: ticket ? `obra média de ${inteiro(ticket.valor)}` : "sem vendas para calcular a obra média" }),
      cartao({ desenho: "feito", nome: "Obras fechadas", valor: e.obrasFechadas, escrever: conta, detalhe: c.quando }),
      cartao({ desenho: "relogio", nome: "Obras que faltam", valor: e.obrasFaltam, escrever: conta, detalhe: e.falta === 0 ? "meta coberta" : `${inteiro(e.falta)} em vendas` }),
      cartao({ desenho: "hoje", nome: "Venda por dia útil", valor: e.porDiaUtil, detalhe: `em média, ${plural(e.diasUteis, "dia útil", "dias úteis")}` })),
    grade(blocoFluxo(c, "12"), blocoLucro(c, "12"), blocoVendas(c, "7"), blocoSaidas(c, "5")),
    bloco({ titulo: "De onde vem a meta" }, h("p", null, `As saídas fixas somam ${brl(meta.saidas.total)} por mês. De cada venda sobram ${String(meta.margem).replace(".", ",")}% (canal ${meta.canal}). Saídas ÷ sobra = `, h("strong", null, brl(meta.valor)), ` por mês, ou ${inteiro(meta.valor * c.nMeses)} ${c.quando}. A conta usa os custos de hoje também para períodos passados.`),
      meta.simulado ? h("p", { class: "notice notice-warn" }, "Os impostos usados são simulados. ", falta(c, "impostos")) : null,
      c.d.base?.saidas.semValor?.length ? vazio("Há pessoa da equipe sem valor informado: a meta real é maior.") : null,
      h("p", null, h("a", { class: "btn btn-ghost", href: "#/painel-dono" }, "Abrir o Painel do dono"))),
  ];
}
function abaComercial(c) {
  const { k } = c;
  return [
    cartoes(cVendido(c), cMeta(c),
      cartao({ desenho: "feito", pct: k.conversao ?? undefined, nome: "Fechamento", valor: k.conversao, escrever: (v) => `${Math.round(v)}%`, detalhe: `${k.fechadas.length} de ${plural(k.fechadas.length + k.perdidas.length, "proposta decidida", "propostas decididas")}` }),
      cObraMedia(c), cNegociacao(c), cParados(c), cartao({ desenho: "fechar", nome: "Não fechadas", valor: k.valorPerdido, detalhe: plural(k.perdidas.length, "proposta", "propostas"), abrir: c.ver.perdidas }), cVisitas(c)),
    grade(blocoVendas(c, "7"), blocoPropostas(c, "5"), blocoOrigem(c, "7"), blocoParados(c, "5"), blocoResultado(c, "7"), blocoFunil(c, "5"), blocoMaiores(c, "12")),
    h("div", { class: "row" }, perguntar("vendas", "diretor comercial", "Olhe os números comerciais da VOICE e me diga as três ações que mais aumentam a venda neste trimestre.")),
  ];
}
function abaFinanceiro(c) {
  const sem = c.movs ? "sem extrato neste período" : "não carregou";
  return [
    cartoes(cSaldo(c), cReceber(c), cPagar(c), cAtraso(c), cMargem(c), cDinheiro(c, "Recebido", "recebido"), cDinheiro(c, "Faturado", "faturado"),
      cartao({ desenho: "financeiro", nome: "Resultado do caixa", valor: c.ex?.resultado, detalhe: c.ex ? `entrou ${inteiro(c.ex.entrou)}, saiu ${inteiro(c.ex.saiu)}` : sem, tom: c.ex?.resultado < 0 ? "grave" : null, abrir: c.ex ? () => c.ver.extrato() : null })),
    c.movs?.length >= 1000 ? h("p", { class: "notice notice-warn" }, "O ano tem mais de 1.000 lançamentos: o extrato aqui está incompleto. Veja em Caixa e extrato.") : null,
    grade(blocoProximos(c, "7"), blocoSaidas(c, "5"), blocoMargem(c, "7"), blocoFaturado(c, "5"), blocoCaixa(c, "6"), blocoContas(c, "6")),
    h("div", { class: "row" }, perguntar("financas", "diretor financeiro", "Olhe os números da VOICE e me diga o maior risco do caixa e o que devo decidir agora."), h("a", { class: "btn btn-ghost", href: "#/cfo/caixa" }, "Caixa e extrato"), h("a", { class: "btn btn-ghost", href: "#/contas-pagar" }, "Contas a pagar"), h("a", { class: "btn btn-ghost", href: "#/cfo/fluxo" }, "Próximas 13 semanas")),
  ];
}

/** O desenho do painel enquanto os numeros chegam. */
const osso = (classe) => h("i", { class: classe });
const ossos = () => h("div", { class: "db-ossos", role: "status", "aria-label": "Carregando os números" }, grade(osso("db-5"), osso("db-7")), cartoes(Array.from({ length: 8 }, () => osso("db-osso-p"))), grade(osso("db-6"), osso("db-6")));

export async function telaInicio(root, signal) {
  const hoje = hojeSP(), pronto = adiantado && Date.now() - adiantado.em < 60_000 ? adiantado : null;
  adiantado = null;
  let visao = lembrado("visao", VISOES, "tri"), ref = hoje, dados = null;
  const anos = new Map(pronto ? [[pronto.ano, pronto.doAno]] : []); // extrato e painel de cada ano ja visto
  const doAno = (a) => { if (!anos.has(a)) anos.set(a, pedirAno(a)); return anos.get(a); };

  const nav = h("div", { class: "ini-abas", role: "tablist", "aria-label": "Campo do painel" });
  const visoes = h("div", { class: "ini-visoes", role: "group", "aria-label": "Visão" });
  const nome = h("strong", { class: "ini-periodo", "aria-live": "polite" });
  const seta = (passo, rotulo, sinal) => h("button", { class: "ini-seta", type: "button", "aria-label": rotulo, onclick: () => { ref = andar(visao, ref, passo, hoje); desenhar(); } }, sinal);
  const antes = seta(-1, "Período anterior", "‹"), depois = seta(1, "Próximo período", "›");
  const agora = h("button", { class: "ini-hoje", type: "button", onclick: () => { ref = hoje; desenhar(); } }, "Hoje");
  const corpo = h("div", { class: "ini-corpo", role: "tabpanel" });
  // o menu fica guardado num botao so, para a tela ser dos numeros; fora da visao geral ou do periodo de hoje, o botao diz onde se esta
  const onde = h("span", { class: "ini-onde" });
  const painel = h("div", { class: "ini-painel", id: "ini-painel", hidden: true }, nav, visoes, h("div", { class: "ini-passo" }, antes, nome, depois, agora));
  const filtro = h("button", { class: "ini-filtro", type: "button", "aria-label": "Escolher o que ver", "aria-expanded": "false", "aria-controls": "ini-painel", onclick: () => mostrar(painel.hidden) }, icone("filtro"), onde);
  const mostrar = (abrirMenu) => { painel.hidden = !abrirMenu; filtro.setAttribute("aria-expanded", String(abrirMenu)); };
  document.addEventListener("pointerdown", (e) => { if (!painel.hidden && !painel.contains(e.target) && !filtro.contains(e.target)) mostrar(false); }, { signal });
  document.addEventListener("keydown", (e) => { if (e.key === "Escape" && !painel.hidden) { mostrar(false); filtro.focus(); } }, { signal });
  // a lista por tras de um numero abre por cima, na lateral (no celular, de baixo): o painel continua onde estava
  const folha = h("dialog", { class: "db-folha", "aria-label": "Detalhe" });
  folha.addEventListener("click", (e) => { if (e.target === folha || e.target.closest("a, .db-fechar")) folha.close(); });
  signal?.addEventListener("abort", () => folha.close());
  const at = botaoAtualizar({ radar: () => api.radar(), signal, atualizar: async () => {
    anos.clear(); const novos = await carregar();
    if (signal?.aborted) return;
    dados = novos; at.viu(dados.radar); await desenhar();
  } });
  root.append(h("section", { class: "ini", "aria-label": "Painel da VOICE" },
    h("div", { class: "ini-topo" }, filtro, at.el, painel), corpo, folha));

  function abrir(titulo, sub, cabeca, linhas, sem, ...atalhos) {
    por(clear(folha), h("header", null, h("div", null, h("h2", null, titulo), sub ? h("p", null, sub) : null), h("button", { type: "button", class: "db-fechar", "aria-label": "Fechar" }, "×")),
      linhas.length ? [table({ caption: titulo, head: cabeca, align: cabeca.map((_, i) => (i === cabeca.length - 1 ? "r" : "")), rows: linhas.slice(0, 100) }), linhas.length > 100 ? vazio(`Mostrando 100 de ${linhas.length}.`) : null] : vazio(sem),
      atalhos.some(Boolean) ? h("p", { class: "row" }, atalhos.filter(Boolean).map(([para, t]) => (typeof para === "function" ? h("button", { type: "button", class: "btn btn-ghost", onclick: () => fechar(para) }, t) : h("a", { class: "btn btn-ghost", href: para }, t)))) : null);
    folha.showModal(); folha.scrollTop = 0;
  }
  const fechar = (depois) => { folha.close(); depois(); };
  // gravou: busca tudo de novo e redesenha no mesmo lugar (o painel antigo fica na tela ate o novo chegar)
  const gravado = h("p", { class: "db-gravado", role: "status", hidden: true });
  root.append(gravado);
  const dizer = (t) => { gravado.textContent = t; gravado.hidden = false; };
  const janela = janelaDePreencher(root, async (oQue) => {
    dizer(`${oQue}: gravado. Atualizando o painel…`);
    anos.clear(); dados = await carregar();
    if (signal?.aborted) return;
    await desenhar(); dizer(`${oQue}: gravado. Painel atualizado.`);
    setTimeout(() => { gravado.hidden = true; }, 4000);
  }, signal);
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
    botoes(nav, ABAS, abaAberta, (id) => { mostrar(false); irPara(id); }, "aria-selected");
    botoes(visoes, VISOES, visao, (v) => { mudarVisao(v); mostrar(false); desenhar(); }, "aria-pressed");
    nome.textContent = p.rotulo;
    depois.disabled = p.ate >= hoje;
    agora.hidden = p.de <= hoje && p.ate >= hoje;
    onde.textContent = [abaAberta === "geral" ? null : ABAS.find(([x]) => x === abaAberta)[1], agora.hidden ? null : p.rotulo].filter(Boolean).join(" · ");
    if (!dados) return;
    const ano = await doAno(ref.slice(0, 4));
    if (minha !== vez || signal?.aborted) return;
    const c = montarContexto({ d: dados, ano, visao, ref, hoje, abrir, fechar, janela, verAba: irPara, ir: (v, r) => { mudarVisao(v); ref = r > hoje ? hoje : r; desenhar(); } });
    const faltas = [...dados.faltas, ...ano.faltas];
    corpo.className = `ini-corpo ${entrada}`;
    por(clear(corpo), faltas.length ? h("p", { class: "notice notice-warn" }, `Não carregou: ${faltas.join(", ")}. Os números abaixo estão sem essa parte.`) : null,
      { geral: abaGeral, equilibrio: abaEquilibrio, comercial: abaComercial, financeiro: abaFinanceiro }[abaAberta](c));
  }

  desenhar();
  corpo.append(ossos());
  doAno(hoje.slice(0, 4)); // em paralelo com o resto
  dados = await (pronto?.dados ?? carregar());
  at.viu(dados.radar);
  if (!signal?.aborted) await desenhar();
}
