// GERADO por scripts/gerar-catalogo.mjs a partir de apps/web/js/domain/inicio.js - nao editar a mao.
// PAINEL INICIAL (29/12/2026): as contas dos tres campos (ponto de equilibrio, comercial e financeiro) por dia, mes ou ano.
// Sem DOM. Regra de sempre: o que nao existe fica null ("—"), nunca vira zero inventado.

export const VISOES = [["dia", "Diário"], ["mes", "Mensal"], ["ano", "Anual"]];
const MESES = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];
const SEMANA = ["domingo", "segunda", "terça", "quarta", "quinta", "sexta", "sábado"];
const num = (v) => Number(v) || 0;
const r2 = (v) => Math.round(v * 100) / 100;
const utc = (d) => new Date(`${d}T12:00:00Z`);
const iso = (x) => x.toISOString().slice(0, 10);
export const diaDeSP = (quando) => (!quando ? "" : String(quando).length === 10 ? String(quando) : new Date(quando).toLocaleDateString("sv-SE", { timeZone: "America/Sao_Paulo" }));

/** Primeiro e ultimo dia do periodo que contem `ref`, com o nome dele. */
export function periodo(visao, ref) {
  const [a, m, d] = ref.split("-").map(Number);
  if (visao === "ano") return { de: `${a}-01-01`, ate: `${a}-12-31`, rotulo: String(a) };
  if (visao === "mes") return { de: `${ref.slice(0, 7)}-01`, ate: iso(new Date(Date.UTC(a, m, 0))), rotulo: `${MESES[m - 1]} de ${a}` };
  return { de: ref, ate: ref, rotulo: `${SEMANA[utc(ref).getUTCDay()]}, ${d} de ${MESES[m - 1]} de ${a}` };
}

/** Passo para tras (-1) ou para a frente (+1). Nunca passa de hoje. */
export function andar(visao, ref, passo, hoje) {
  const [a, m, d] = ref.split("-").map(Number);
  let x;
  if (visao === "ano") x = new Date(Date.UTC(a + passo, m - 1, 1));
  else if (visao === "mes") x = new Date(Date.UTC(a, m - 1 + passo, 1));
  else x = new Date(Date.UTC(a, m - 1, d + passo));
  const novo = iso(x);
  return novo > hoje ? hoje : novo;
}

/** Dias uteis (segunda a sexta; feriados nao entram) entre duas datas, inclusive. */
export function diasUteis(de, ate) {
  let n = 0;
  for (const x = utc(de); iso(x) <= ate; x.setUTCDate(x.getUTCDate() + 1)) if (x.getUTCDay() % 6) n += 1;
  return n;
}

const SITUACAO_ZOHO = { accepted: "fechada", invoiced: "fechada", declined: "perdida", expired: "perdida", sent: "aberta", viewed: "aberta", draft: "rascunho" };
const SITUACAO_VEOS = { aceito: "fechada", recusado: "perdida", expirado: "perdida", enviado: "aberta", rascunho: "rascunho" };

/** Orcamentos do Zoho e do VEOS no mesmo formato: {numero, cliente, total, situacao, dia}. */
export function juntarOrcamentos(zoho = [], veos = []) {
  const z = zoho.map((o) => ({ numero: o.numero, cliente: o.cliente, total: num(o.total), situacao: SITUACAO_ZOHO[o.status] ?? "rascunho", dia: diaDeSP(o.data) }));
  const v = veos.filter((o) => SITUACAO_VEOS[o.estado]).map((o) => ({ numero: o.numero, cliente: o.cliente_nome, total: num(o.valor_total), situacao: SITUACAO_VEOS[o.estado], href: `#/orcamentos/${o.id}`,
    dia: diaDeSP((["aceito", "recusado"].includes(o.estado) && o.decidido_em) || o.enviado_em || o.criado_em) }));
  return [...z, ...v].filter((o) => o.dia);
}

const soma = (xs, f = (x) => x.total) => r2(xs.reduce((t, x) => t + num(f(x)), 0));
const dentro = (dia, p) => dia >= p.de && dia <= p.ate;

/** Ticket medio das vendas fechadas nos 12 meses ate hoje (vendas acima de R$ 500, como no Painel do dono). */
export function ticketMedio(orcamentos, hoje) {
  const desde = andar("ano", hoje, -1, hoje);
  const v = orcamentos.filter((o) => o.situacao === "fechada" && o.total > 500 && o.dia >= desde && o.dia <= hoje);
  return v.length ? { valor: r2(soma(v) / v.length), vendas: v.length } : null;
}

/** Obras/propostas do periodo. "Abertas" e a posicao de hoje: enviadas nos ultimos 90 dias e ainda sem resposta. */
export function comercial(orcamentos, p, hoje) {
  const corte = iso(new Date(utc(hoje).getTime() - 90 * 86_400_000));
  const do_ = (s) => orcamentos.filter((o) => o.situacao === s && dentro(o.dia, p));
  const fechadas = do_("fechada"), perdidas = do_("perdida"), abertas = orcamentos.filter((o) => o.situacao === "aberta");
  const vivas = abertas.filter((o) => o.dia >= corte), decididas = fechadas.length + perdidas.length;
  return {
    fechadas, perdidas, vendido: soma(fechadas), valorPerdido: soma(perdidas),
    emNegociacao: vivas, valorEmNegociacao: soma(vivas), semResposta: abertas.filter((o) => o.dia < corte),
    conversao: decididas ? Math.round((100 * fechadas.length) / decididas) : null,
  };
}

/** Ponto de equilibrio no periodo. `metaMes` = vendas necessarias por mes; `ticket` = valor medio de uma obra. */
export function equilibrio({ metaMes, ticket, orcamentos, visao, ref, hoje }) {
  const p = periodo(visao, ref);
  // no dia, a conta e a do mes ate aquele dia (uma obra nao se fecha "por dia")
  const base = visao === "dia" ? periodo("mes", ref) : p;
  const vendidoAte = visao === "dia" ? ref : p.ate;
  const vendas = orcamentos.filter((o) => o.situacao === "fechada" && o.dia >= base.de && o.dia <= vendidoAte);
  const vendido = soma(vendas);
  const meta = metaMes > 0 ? (visao === "ano" ? metaMes * 12 : metaMes) : null;
  const uteis = diasUteis(base.de, base.ate);
  const corte = vendidoAte < hoje ? vendidoAte : hoje;
  const passados = corte < base.de ? 0 : diasUteis(base.de, corte);
  const falta = meta === null ? null : r2(Math.max(0, meta - vendido));
  const obras = (v) => (v === null || !(ticket > 0) ? null : Math.ceil(v / ticket - 1e-9));
  return {
    meta, vendido, falta, sobra: meta === null ? null : r2(Math.max(0, vendido - meta)),
    pct: meta ? Math.round((100 * vendido) / meta) : null,
    esperado: meta === null || !uteis ? null : r2((meta * passados) / uteis),
    diasUteis: uteis, diaUtil: passados, restam: uteis - passados,
    porDiaUtil: meta === null || !uteis ? null : r2(meta / uteis),
    obrasMeta: obras(meta), obrasFechadas: vendas.length, obrasFaltam: obras(falta),
  };
}

/** Entradas e saidas do extrato no periodo (sem transferencias entre contas proprias). null = sem extrato no periodo. */
export function extrato(movimentos, p) {
  const pares = new Set(movimentos.flatMap((m) => (m.transferencia_de ? [m.transferencia_de, m.id] : [])));
  const no = movimentos.filter((m) => !pares.has(m.id) && dentro(m.data, p));
  if (!no.length) return null;
  const entrou = soma(no.filter((m) => num(m.valor) > 0), (m) => m.valor), saiu = r2(-soma(no.filter((m) => num(m.valor) < 0), (m) => m.valor));
  return { entrou, saiu, resultado: r2(entrou - saiu), lancamentos: no };
}

/** Contas a pagar: vencem no periodo, pagas no periodo e o atraso de hoje. */
export function contas(abertas, pagas, p, hoje) {
  const vencem = abertas.filter((c) => dentro(c.vencimento, p)).sort((a, b) => a.vencimento.localeCompare(b.vencimento));
  const quitadas = pagas.filter((c) => dentro(c.pago_em ?? "", p));
  const vencidas = abertas.filter((c) => c.vencimento < hoje);
  return { vencem, aPagar: soma(vencem, (c) => c.valor), pagas: quitadas, pago: soma(quitadas, (c) => c.valor_pago ?? c.valor), vencidas, vencido: soma(vencidas, (c) => c.valor) };
}

/** Soma dos meses do painel executivo que caem no periodo (so mes e ano: o painel nao separa por dia). */
export function doPainel(meses, visao, ref) {
  if (!meses || visao === "dia") return null;
  const alvo = meses.filter((m) => m.mes.startsWith(visao === "ano" ? ref.slice(0, 4) : ref.slice(0, 7)));
  const campo = (...ks) => { const xs = alvo.flatMap((m) => ks.map((k) => m[k])).filter((v) => v !== null && v !== undefined); return xs.length ? r2(xs.reduce((t, v) => t + Number(v), 0)) : null; };
  return { faturado: campo("nf_total", "faturas_zoho_total"), recebido: campo("caixa_recebido"), previsto: campo("caixa_previsto") };
}

// ---------------------------------------------------------------- series dos graficos (29/12/2026)
/** Os meses do ano (visao anual) ou os dias do mes (mensal e diaria): o eixo dos graficos que seguem o periodo escolhido. */
export function chavesDoPeriodo(visao, ref) {
  return visao === "ano" ? Array.from({ length: 12 }, (_, i) => `${ref.slice(0, 4)}-${String(i + 1).padStart(2, "0")}`)
    : Array.from({ length: Number(periodo("mes", ref).ate.slice(8)) }, (_, i) => `${ref.slice(0, 7)}-${String(i + 1).padStart(2, "0")}`);
}

/** Os 12 meses que terminam no mes de `ref`, do mais antigo ao mais novo. */
export function dozeMeses(ref) {
  const [a, m] = ref.split("-").map(Number);
  return Array.from({ length: 12 }, (_, i) => iso(new Date(Date.UTC(a, m - 12 + i, 1))).slice(0, 7));
}

/** Vendido, obras fechadas e propostas perdidas em cada chave (mes ou dia). */
export function porChave(orcamentos, chaves) {
  const na = (k, s) => orcamentos.filter((o) => o.situacao === s && o.dia.startsWith(k));
  return { vendido: chaves.map((k) => soma(na(k, "fechada"))), fechadas: chaves.map((k) => na(k, "fechada").length), perdidas: chaves.map((k) => na(k, "perdida").length) };
}

/** Vendas somadas dia a dia (ou mes a mes) e o ritmo que leva a meta. O que ainda nao aconteceu fica null: a linha para em hoje. */
export function acumulado(orcamentos, visao, ref, hoje, metaMes) {
  const chaves = chavesDoPeriodo(visao, ref), base = periodo(visao === "ano" ? "ano" : "mes", ref);
  const limite = visao === "dia" && ref < hoje ? ref : hoje;
  const vendas = orcamentos.filter((o) => o.situacao === "fechada" && o.dia >= base.de && o.dia <= base.ate && o.dia <= limite);
  const fim = (k) => (visao === "ano" ? periodo("mes", `${k}-01`).ate : k);
  const meta = metaMes > 0 ? (visao === "ano" ? metaMes * 12 : metaMes) : null, uteis = diasUteis(base.de, base.ate);
  return {
    chaves, meta,
    vendido: chaves.map((k) => (k > limite.slice(0, k.length) ? null : soma(vendas.filter((o) => o.dia <= fim(k))))),
    ritmo: meta === null || !uteis ? null : chaves.map((k) => r2((meta * diasUteis(base.de, fim(k))) / uteis)),
  };
}

/** Vendido no periodo contra o anterior. Periodo em andamento compara com o mesmo trecho do anterior (dia 1 ao dia de hoje). */
export function comparar(orcamentos, visao, ref, hoje) {
  if (visao === "dia") return null;
  const p = periodo(visao, ref), a = periodo(visao, andar(visao, ref, -1, hoje)), parcial = p.ate > hoje;
  const corte = !parcial ? a.ate : `${visao === "ano" ? `${a.de.slice(0, 4)}-${hoje.slice(5, 7)}` : a.de.slice(0, 7)}-${hoje.slice(8)}`;
  const vendido = (de, ate) => soma(orcamentos.filter((o) => o.situacao === "fechada" && o.dia >= de && o.dia <= ate));
  const antes = vendido(a.de, corte < a.ate ? corte : a.ate), agora = vendido(p.de, p.ate);
  return antes > 0 ? { antes, pct: Math.round((100 * (agora - antes)) / antes), nome: visao === "ano" ? a.rotulo : a.rotulo.split(" ")[0], parcial } : null;
}

/** Entrou e saiu do caixa em cada chave do periodo. null = nenhum lancamento no extrato. */
export function serieCaixa(movimentos, visao, ref) {
  const chaves = chavesDoPeriodo(visao, ref), partes = chaves.map((k) => extrato(movimentos, { de: visao === "ano" ? `${k}-01` : k, ate: visao === "ano" ? `${k}-31` : k }));
  return partes.some(Boolean) ? { chaves, entrou: partes.map((x) => x?.entrou ?? 0), saiu: partes.map((x) => x?.saiu ?? 0) } : null;
}

/** Contas em cada chave: pagas (pelo dia do pagamento), a vencer e vencidas (pelo vencimento). null = nenhuma conta no periodo. */
export function serieContas(abertas, pagas, visao, ref, hoje) {
  const chaves = chavesDoPeriodo(visao, ref);
  const em = (xs, dia, valor) => chaves.map((k) => soma(xs.filter((c) => String(dia(c) ?? "").startsWith(k)), valor));
  const r = {
    chaves, pagas: em(pagas, (c) => c.pago_em, (c) => c.valor_pago ?? c.valor),
    aVencer: em(abertas.filter((c) => c.vencimento >= hoje), (c) => c.vencimento, (c) => c.valor), vencidas: em(abertas.filter((c) => c.vencimento < hoje), (c) => c.vencimento, (c) => c.valor),
  };
  return [...r.pagas, ...r.aVencer, ...r.vencidas].some((v) => v > 0) ? r : null;
}
