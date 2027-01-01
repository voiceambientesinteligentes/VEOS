// GERADO por scripts/gerar-catalogo.mjs a partir de apps/web/js/domain/inicio_decisao.js - nao editar a mao.
// O QUE DECIDIR (30/12/2026): as contas do painel que apontam o proximo passo (parados, margem, proximos meses, de onde vem a venda,
// o que precisa do dono hoje) e a lista dos numeros que so ele pode informar. A tela e os diretores (ferramenta numeros_que_faltam) usam a mesma.
// Sem DOM. O que ninguem informou fica null, nunca zero.
import { numeroBR } from "./formulario_cfo.js";
import { margemEstimada } from "./painel.js";
import { ORIGENS } from "./clientes.js";
import { faixa, mesesEm } from "./inicio.js";

const r2 = (v) => Math.round(v * 100) / 100;
const soma = (xs, f) => r2(xs.reduce((t, x) => t + (Number(f(x)) || 0), 0));
const dias = (de, ate) => Math.round((Date.parse(`${ate}T12:00:00Z`) - Date.parse(`${de}T12:00:00Z`)) / 86_400_000);
const chave = (t) => String(t ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
const plural = (n, um, varios) => `${n} ${n === 1 ? um : varios}`;

// ---------------------------------------------------------------- o que falta informar
/** Cada numero que so o dono sabe: o convite que aparece no lugar do valor e o diretor que cuida dele. */
export const FALTAS = {
  meta: { nome: "Meta de vendas", digite: "Digite a meta", diretor: "vendas", serve: "dizer se o trimestre vai bem e quantas obras faltam" },
  fixos: { nome: "Custos fixos e sua retirada", digite: "Digite os custos fixos", diretor: "financas", serve: "calcular o ponto de equilíbrio" },
  impostos: { nome: "Impostos", digite: "Digite os impostos", diretor: "financas", serve: "saber a margem e o preço certos" },
  saldo: { nome: "Saldo em conta", digite: "Digite o saldo", diretor: "financas", serve: "prever o caixa dos próximos meses" },
  recebimentos: { nome: "Faturado e recebido", digite: "Digite o que recebeu", diretor: "financas", serve: "saber quanto ainda vai entrar" },
  negocio: { nome: "Negócios no funil", digite: "Digite um negócio", diretor: "vendas", serve: "prever as próximas vendas" },
  origem: { nome: "De onde veio a venda", digite: "Digite quem indicou", diretor: "vendas", serve: "saber qual arquiteto traz obra" },
  parados: { nome: "Orçamentos sem resposta", digite: "Diga o que aconteceu", diretor: "vendas", serve: "separar o que ainda dá para vender" },
};
export const DIRETORES = { financas: "Diretor financeiro", vendas: "Diretor comercial", operacoes: "Diretor de operações" };

/** O que falta, na ordem em que mais ajuda. Campo undefined = nao deu para conferir, entao nao cobra. */
export function faltasDoPainel({ p, impostoSimulado, saldo, semInformar, negocios, semOrigem } = {}) {
  const r = [];
  if (p && !(p.metas?.meta_vendas_mes > 0)) r.push("meta");
  if (p && !(p.fixos > 0)) r.push("fixos");
  if (saldo === null) r.push("saldo");
  if (semInformar > 0) r.push("recebimentos");
  if (negocios === 0) r.push("negocio");
  if (semOrigem > 0) r.push("origem");
  if (impostoSimulado) r.push("impostos");
  return r.map((id) => ({ id, ...FALTAS[id] }));
}

// ---------------------------------------------------------------- comercial
export const IDADES = [["ate30", "Até 30 dias", 30], ["ate90", "De 31 a 90 dias", 90], ["ate180", "De 91 a 180 dias", 180], ["mais", "Mais de 180 dias", Infinity]];
/** Orcamentos em rascunho, por tempo parado. Sai da lista o que ele ja disse que nao fechou ou era so outra versao. */
export function parados(orcamentos, porOrcamento = {}, hoje) {
  const lista = orcamentos.filter((o) => o.situacao === "rascunho" && o.total > 0 && !porOrcamento[o.numero]?.situacao)
    .map((o) => ({ ...o, dias: Math.max(0, dias(o.dia, hoje)) })).sort((a, b) => b.total - a.total);
  let de = -1;
  const faixas = IDADES.map(([id, nome, ate]) => { const xs = lista.filter((o) => o.dias > de && o.dias <= ate); de = ate; return { id, nome, lista: xs, total: soma(xs, (o) => o.total) }; });
  return { lista, total: soma(lista, (o) => o.total), faixas };
}

/** A importacao do Zoho marcou todo mundo como "cliente antigo": isso nao diz quem trouxe a venda, entao a origem continua faltando. */
export const origemDaImportacao = (c) => c?.origem === "cliente_antigo_reativacao" && Boolean(c.zoho_contact_id) && !c.parceiro?.trim();
/** Vendas do periodo por quem trouxe: o parceiro da ficha do cliente; sem parceiro, como ele chegou; sem nada, "sem origem". */
export function origens(fechadas, clientes = []) {
  const ficha = new Map(clientes.map((c) => [chave(c.nome), c])), grupos = new Map(), sem = [];
  for (const o of fechadas) {
    const c = ficha.get(chave(o.cliente)) ?? null, nome = c?.parceiro?.trim() || (origemDaImportacao(c) ? null : ORIGENS.find(([id]) => id === c?.origem)?.[1]);
    if (!nome) { sem.push({ ...o, ficha: c }); continue; }
    const g = grupos.get(chave(nome)) ?? { nome, parceiro: Boolean(c.parceiro?.trim()), lista: [] };
    g.lista.push(o); grupos.set(chave(nome), g);
  }
  return { grupos: [...grupos.values()].map((g) => ({ ...g, total: soma(g.lista, (o) => o.total) })).sort((a, b) => b.total - a.total), sem, totalSem: soma(sem, (o) => o.total) };
}

// ---------------------------------------------------------------- financeiro
/** Margem bruta estimada do periodo: venda menos o custo dos itens, antes de imposto e comissao. */
export const margemDoPeriodo = (meses, p) => margemEstimada(mesesEm(meses, p));
/** Venda e custo dos mesmos itens, por barra do grafico, e as barras em que o custo passou da venda (cadastro para conferir). */
export function serieMargem(meses, chaves) {
  const v = (k, c) => soma(mesesEm(meses, faixa(k)), (m) => m[c]) || null;
  const venda = chaves.map((k) => v(k, "venda_com_custo")), custo = chaves.map((k) => v(k, "custo_estimado"));
  return { chaves, venda, custo, noVermelho: chaves.filter((_, i) => venda[i] && custo[i] > venda[i]) };
}

/**
 * O dinheiro de cada venda fechada que nao virou pedido no VEOS (com pedido, valem as parcelas e notas dele): o que o dono informou.
 * porOrcamento = secao 9 do Formulario do CFO: { faturado, recebido, a_receber, a_receber_em }.
 * lancados = recebimentos avulsos ligados a venda (recebimentosDasVendas): o que falta ja esta la, entao aqui nao entra de novo.
 */
export function dinheiroDasVendas(vendas, porOrcamento = {}, pedidos = [], lancados = {}) {
  const comPedido = new Set(pedidos.filter((x) => x.estado !== "cancelado").map((x) => x.orcamento_numero).filter(Boolean));
  const lista = vendas.filter((o) => !comPedido.has(o.numero)).map((o) => {
    const d = porOrcamento[o.numero] ?? {}, n = (k) => numeroBR(d[k]);
    const lancado = lancados[o.numero] ?? null;
    return { ...o, lancado, faturado: n("faturado"), recebido: n("recebido"), aReceber: lancado ? null : n("a_receber"), aReceberEm: d.a_receber_em || null };
  });
  const total = (k) => { const xs = lista.filter((x) => x[k] !== null); return xs.length ? soma(xs, (x) => x[k]) : null; };
  return { lista, faturado: total("faturado"), recebido: total("recebido"), aReceber: total("aReceber"), semInformar: lista.filter((x) => !x.lancado && x.recebido === null && x.aReceber === null) };
}
/** Os lancamentos avulsos por grupo (as parcelas de uma vez so): { id, cliente, quantas, parcela, total, aberto, venda }. */
export function gruposDeRecebimento(avulsas = []) {
  const g = new Map();
  for (const x of avulsas.filter((k) => k.estado !== "cancelada")) {
    const a = g.get(x.grupo) ?? { id: x.id, cliente: x.cliente_nome, quantas: 0, parcela: Number(x.valor), total: 0, aberto: 0, venda: null };
    a.quantas += 1; a.total = r2(a.total + Number(x.valor)); a.venda ??= x.venda_numero ?? null;
    if (x.estado === "aberta") a.aberto = r2(a.aberto + Number(x.valor));
    g.set(x.grupo, a);
  }
  return [...g.values()];
}
/** { numero da venda: { id, cliente, aberto, quantas } }: o que ja esta lancado em Recebimentos para cada venda. */
export function recebimentosDasVendas(grupos) {
  const r = {};
  for (const g of grupos.filter((x) => x.venda)) r[g.venda] = r[g.venda] ? { ...r[g.venda], aberto: r2(r[g.venda].aberto + g.aberto), quantas: r[g.venda].quantas + g.quantas } : { id: g.id, cliente: g.cliente, aberto: g.aberto, quantas: g.quantas };
  return r;
}
/** O lancamento parece ser desta venda? O total fecha com a venda, sozinho ou com parcelas iguais ja recebidas antes (no maximo
 *  tantas quantas estao lancadas: sem isso, R$ 3.200 "combina" com R$ 32.000). */
export function pareceDaVenda(g, total) {
  const n = Math.round((total - g.total) / g.parcela);
  return g.parcela > 0 && n >= 0 && n <= g.quantas && Math.abs(g.total + n * g.parcela - total) < 0.06;
}
/** Lancamentos ainda sem venda que parecem ser de uma venda ja contada: ligar evita somar o mesmo dinheiro duas vezes. */
export function paraLigar(grupos, vendas) {
  const livres = grupos.filter((g) => !g.venda), r = [];
  for (const o of vendas.filter((x) => !x.lancado)) { const g = livres.find((x) => !r.some((y) => y.g === x) && pareceDaVenda(x, o.total)); if (g) r.push({ g, o }); }
  return r;
}
/** Tudo o que falta entrar com data: parcelas dos pedidos e recebimentos avulsos, do mais antigo para o mais novo. */
export const aReceber = (avulsas = [], parcelas = []) => [
  ...avulsas.filter((x) => x.estado === "aberta").map((x) => ({ id: x.id, tipo: "avulsa", nome: x.cliente_nome, detalhe: x.parcelas > 1 ? `parcela ${x.parcela} de ${x.parcelas}` : x.descricao, vencimento: x.vencimento, valor: Number(x.valor) })),
  ...parcelas.filter((x) => x.pedido?.estado !== "cancelado").map((x) => ({ id: x.id, tipo: "parcela", nome: x.pedido?.cliente_nome || x.pedido?.numero || "—", detalhe: x.descricao || `parcela ${x.numero}`, vencimento: x.vencimento, valor: Number(x.valor) })),
].sort((a, b) => a.vencimento.localeCompare(b.vencimento));
/** Soma que respeita o "nao sei": so e null quando nenhum dos lados sabe. */
export const juntar = (a, b) => (a === null || a === undefined ? b ?? null : b === null || b === undefined ? a : r2(Number(a) + Number(b)));

/**
 * Contas fixas dos meses que o VEOS ainda nao gerou (ele cria uns 100 dias a frente): sem elas, os ultimos meses pareceriam sem gasto.
 * Conta so depois do ultimo mes ja gerado de cada uma, para nao somar duas vezes; divida para na ultima parcela.
 */
export function fixasNaoGeradas(chaves, { recorrentes = [], abertas = [] } = {}, hoje) {
  const n = (k) => Number(k.slice(0, 4)) * 12 + Number(k.slice(5, 7)), horizonte = new Date(Date.parse(`${hoje}T12:00:00Z`) + 100 * 86_400_000).toISOString().slice(0, 7);
  const ativas = recorrentes.filter((r) => r.ativa && r.inicio).map((r) => {
    const ultimo = abertas.filter((c) => c.recorrente_id === r.id).map((c) => c.competencia ?? c.vencimento.slice(0, 7)).sort().at(-1);
    return { valor: Number(r.valor) || 0, de: Math.max(n(r.inicio), n(ultimo ?? horizonte) + 1), ate: r.parcelas ? n(r.inicio) + Number(r.parcelas) - 1 : Infinity };
  });
  return chaves.map((k) => soma(ativas.filter((r) => n(k) >= r.de && n(k) <= r.ate), (r) => r.valor));
}
/** Entradas e saidas previstas do mes atual em diante. O que ele disse que vai receber entra no mes informado (atrasado: neste mes; sem data: a parte). */
export function proximosMeses(previsao, informadas = [], hoje, fixas = {}) {
  const atual = hoje.slice(0, 7), meses = (previsao ?? []).filter((m) => m.mes >= atual);
  if (!meses.length) return null;
  const comData = informadas.filter((x) => x.aReceber > 0 && x.aReceberEm), mesDe = (x) => (x.aReceberEm.slice(0, 7) < atual ? atual : x.aReceberEm.slice(0, 7));
  const entradas = meses.map((m) => r2(Number(m.entradas_previstas) + soma(comData.filter((x) => mesDe(x) === m.mes), (x) => x.aReceber))), porVir = fixasNaoGeradas(meses.map((m) => m.mes), fixas, hoje), saidas = meses.map((m, i) => r2((Number(m.saidas_previstas) || 0) + porVir[i]));
  const s = (xs) => r2(xs.reduce((t, v) => t + v, 0));
  return { chaves: meses.map((m) => m.mes), entradas, saidas, entra: s(entradas), sai: s(saidas), semData: soma(informadas.filter((x) => x.aReceber > 0 && !x.aReceberEm), (x) => x.aReceber) };
}
/** Primeiro mes em que o saldo de hoje, com o previsto, fica negativo. null = sem saldo informado ou nao fica. */
export function quandoFalta(saldo, x) {
  if (saldo === null || !x) return null;
  let v = saldo;
  for (let i = 0; i < x.chaves.length; i++) { v = r2(v + x.entradas[i] - x.saidas[i]); if (v < 0) return { mes: x.chaves[i], falta: -v }; }
  return null;
}

// ---------------------------------------------------------------- o que precisa dele hoje
/** Ate `max` linhas, da mais urgente para a menos: { id, nome, detalhe, tom, valor?, href? }. A tela decide o que cada uma abre. */
export function precisaDeVoce({ abertas, alertas, tarefas, instalacoes, eventos, orcParados, semResposta, receber, ligar, hoje, max = 8 }) {
  const r = [], em7 = new Date(Date.parse(`${hoje}T12:00:00Z`) + 7 * 86_400_000).toISOString().slice(0, 10);
  const vencidas = (abertas ?? []).filter((c) => c.vencimento < hoje), vencem = (abertas ?? []).filter((c) => c.vencimento >= hoje && c.vencimento <= em7);
  const graves = (alertas ?? []).filter((a) => ["CRITICO", "ALTO"].includes(a.severidade)), atrasadas = (tarefas ?? []).filter((t) => t.prazo && t.prazo < hoje);
  const obras = (instalacoes ?? []).filter((k) => k.pendencias?.length);
  if (vencidas.length) r.push({ id: "vencidas", nome: plural(vencidas.length, "conta vencida", "contas vencidas"), valor: soma(vencidas, (c) => c.valor), detalhe: vencidas[0].descricao, tom: "grave" });
  if (vencem.length) r.push({ id: "semana", nome: `${plural(vencem.length, "conta vence", "contas vencem")} em 7 dias`, valor: soma(vencem, (c) => c.valor), detalhe: vencem[0].descricao, lista: vencem });
  const cobrar = (receber ?? []).filter((c) => c.vencimento < hoje), entram = (receber ?? []).filter((c) => c.vencimento >= hoje && c.vencimento <= em7), nomes = (xs) => [...new Set(xs.map((c) => c.nome))].join(", ");
  if (cobrar.length) r.push({ id: "cobrar", nome: plural(cobrar.length, "recebimento atrasado", "recebimentos atrasados"), valor: soma(cobrar, (c) => c.valor), detalhe: `cobrar ${nomes(cobrar)}`, tom: "grave", lista: cobrar });
  if (entram.length) r.push({ id: "entram", nome: plural(entram.length, "recebimento em 7 dias", "recebimentos em 7 dias"), valor: soma(entram, (c) => c.valor), detalhe: nomes(entram), lista: entram });
  if (ligar?.length) r.push({ id: "ligar", nome: plural(ligar.length, "recebimento parece ser de uma venda já contada", "recebimentos parecem ser de vendas já contadas"), detalhe: `${ligar[0].g.cliente} e ${ligar[0].o.cliente}: confira para não contar duas vezes` });
  if (eventos?.length) r.push({ id: "agenda", nome: plural(eventos.length, "compromisso em 7 dias", "compromissos em 7 dias"), detalhe: eventos[0].titulo ?? "", href: "#/agenda" });
  if (graves.length) r.push({ id: "alertas", nome: plural(graves.length, "alerta grave", "alertas graves"), detalhe: graves[0].titulo, lista: graves });
  if (semResposta?.length) r.push({ id: "semResposta", nome: plural(semResposta.length, "proposta sem resposta", "propostas sem resposta"), valor: soma(semResposta, (o) => o.total), detalhe: "enviadas há mais de 90 dias" });
  if (orcParados?.lista.length) r.push({ id: "parados", nome: plural(orcParados.lista.length, "orçamento parado", "orçamentos parados"), valor: orcParados.total, detalhe: "nunca enviados ao cliente" });
  if (obras.length) r.push({ id: "obras", nome: plural(obras.length, "obra com pendência", "obras com pendência"), detalhe: `${obras[0].cliente?.nome ?? obras[0].codigo}: ${obras[0].pendencias[0]}`, href: "#/instalacoes" });
  if (atrasadas.length) r.push({ id: "tarefas", nome: plural(atrasadas.length, "tarefa atrasada", "tarefas atrasadas"), detalhe: atrasadas[0].titulo, href: "#/radar" });
  return r.slice(0, max);
}

// ---------------------------------------------------------------- ponto de equilibrio com o que ja esta lancado (31/12/2026)
/** Cota de capital, aplicacao e transferencia saem do caixa, mas continuam da empresa: nao sao despesa. */
export const guardado = (x) => ["7.4", "8.1"].includes(x?.plano_conta);
/** As contas que se repetem e valem no mes de `hoje`: [[descricao, valor]]. */
export function custosLancados(recorrentes = [], hoje) {
  const n = (k) => Number(k.slice(0, 4)) * 12 + Number(k.slice(5, 7)), mes = n(hoje);
  return recorrentes.filter((r) => r.ativa && !guardado(r) && Number(r.valor) > 0 && (!r.inicio || n(r.inicio) <= mes) && (!r.parcelas || !r.inicio || mes <= n(r.inicio) + Number(r.parcelas) - 1))
    .map((r) => [r.descricao, Number(r.valor)]);
}
/** Receitas e despesas de cada mes: o que ja entrou ou saiu (pelo dia) e o que esta em aberto (pelo vencimento). */
export function fluxoPorMes(chaves, { avulsas = [], parcelas = [], recebidas = [], abertas = [], pagas = [], recorrentes = [] }, hoje) {
  const no = (xs, dia, valor) => chaves.map((k) => soma(xs.filter((x) => String(dia(x) ?? "").startsWith(k)), valor));
  const juntos = (a, b) => a.map((v, i) => r2(v + b[i]));
  const diaDe = (x) => (x.estado === "recebida" ? x.recebido_em : x.vencimento), valorDe = (x) => (x.estado === "recebida" ? x.valor_recebido ?? x.valor : x.valor);
  const receitas = no([...avulsas.filter((x) => x.estado !== "cancelada"), ...[...parcelas, ...recebidas].filter((x) => x.pedido?.estado !== "cancelado")], diaDe, valorDe);
  const gasto = (xs) => xs.filter((x) => !guardado(x));
  const porVir = fixasNaoGeradas(chaves, { recorrentes: gasto(recorrentes), abertas }, hoje).map((v, i) => (chaves[i] >= hoje.slice(0, 7) ? v : 0));
  const despesas = juntos(juntos(no(gasto(abertas), (x) => x.vencimento, (x) => x.valor), no(gasto(pagas), (x) => x.pago_em, (x) => x.valor_pago ?? x.valor)), porVir);
  return { chaves, receitas, despesas, saldo: receitas.map((v, i) => r2(v - despesas[i])) };
}

// ---------------------------------------------------------------- caixa previsto no periodo que ele escolher (01/01/2027)
export const PERIODOS_CAIXA = [["dia", "Dia"], ["semana", "Semana"], ["mes", "Mês"], ["tri", "Trimestre"], ["sem", "Semestre"], ["ano", "Ano"], ["livre", "Personalizado"]];
const DIA_MS = 86_400_000, emUTC = (d) => new Date(`${d}T12:00:00Z`), emTexto = (x) => x.toISOString().slice(0, 10), maisDias = (d, n) => emTexto(new Date(emUTC(d).getTime() + n * DIA_MS));
const ehDia = (d) => /^\d{4}-\d{2}-\d{2}$/.test(String(d ?? ""));

/** De hoje para a frente; "livre" usa as datas que ele marcou no calendario (trocadas, se vierem ao contrario; no maximo 3 anos). */
export function intervaloCaixa(opcao, hoje, livre = {}) {
  if (opcao === "livre") {
    const a = ehDia(livre.de) ? livre.de : hoje, b = ehDia(livre.ate) ? livre.ate : maisDias(a, 29), [de, ate] = a <= b ? [a, b] : [b, a];
    return { de, ate: ate > maisDias(de, 1095) ? maisDias(de, 1095) : ate };
  }
  const dias = { dia: 1, semana: 7, mes: 30 }[opcao];
  if (dias) return { de: hoje, ate: maisDias(hoje, dias - 1) };
  const x = emUTC(hoje);
  x.setUTCMonth(x.getUTCMonth() + ({ tri: 3, sem: 6, ano: 12 }[opcao] ?? 6));
  return { de: hoje, ate: maisDias(emTexto(x), -1) };
}

/**
 * O que esta lancado para entrar e sair entre duas datas, em barras por dia (ate 2 semanas), por semana (ate 3 meses) ou por mes.
 * Atrasado conta hoje. Conta fixa que o VEOS ainda nao gerou entra no dia do vencimento dela.
 */
export function caixaPrevisto({ avulsas = [], parcelas = [], abertas = [], recorrentes = [], informadas = [] }, de, ate, hoje) {
  const itens = [];
  const por = (dia, entra, sai, fica = false) => { const d = dia < hoje && de <= hoje && hoje <= ate ? hoje : dia; if (d >= de && d <= ate) itens.push({ d, entra, sai, fica }); };
  for (const x of aReceber(avulsas, parcelas)) por(x.vencimento, x.valor, 0);
  for (const x of informadas) if (x.aReceber > 0 && x.aReceberEm) por(x.aReceberEm, Number(x.aReceber), 0);
  for (const x of abertas) por(x.vencimento, 0, Number(x.valor) || 0, guardado(x));
  for (let m = `${(de > hoje ? de : hoje).slice(0, 7)}-01`; m <= ate; m = emTexto(new Date(Date.UTC(Number(m.slice(0, 4)), Number(m.slice(5, 7)), 1, 12)))) {
    const ultimoDia = new Date(Date.UTC(Number(m.slice(0, 4)), Number(m.slice(5, 7)), 0)).getUTCDate();
    for (const r of recorrentes) {
      const [valor] = fixasNaoGeradas([m.slice(0, 7)], { recorrentes: [r], abertas }, hoje);
      const dia = `${m.slice(0, 7)}-${String(Math.min(Number(r.dia_vencimento) || 1, ultimoDia)).padStart(2, "0")}`;
      if (valor > 0 && dia >= hoje) por(dia, 0, valor, guardado(r));
    }
  }
  const dias = Math.round((emUTC(ate) - emUTC(de)) / DIA_MS) + 1, passo = dias <= 14 ? "dia" : dias <= 92 ? "semana" : "mes";
  const chaves = [];
  if (passo === "mes") for (let m = de.slice(0, 7); m <= ate.slice(0, 7); m = emTexto(new Date(Date.UTC(Number(m.slice(0, 4)), Number(m.slice(5, 7)), 1, 12))).slice(0, 7)) chaves.push(m);
  else for (let d = de; d <= ate; d = maisDias(d, passo === "dia" ? 1 : 7)) chaves.push(d);
  const barra = (d) => (passo === "mes" ? chaves.indexOf(d.slice(0, 7)) : chaves.findLastIndex((k) => k <= d));
  const entradas = chaves.map(() => 0), saidas = chaves.map(() => 0);
  for (const i of itens) { const n = barra(i.d); entradas[n] = r2(entradas[n] + i.entra); saidas[n] = r2(saidas[n] + i.sai); }
  const s = (xs) => r2(xs.reduce((t, v) => t + v, 0));
  return { passo, chaves, entradas, saidas, entra: s(entradas), sai: s(saidas), aplicado: soma(itens.filter((i) => i.fica), (i) => i.sai), semData: soma(informadas.filter((x) => x.aReceber > 0 && !x.aReceberEm), (x) => x.aReceber) };
}
