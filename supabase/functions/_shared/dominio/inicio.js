// GERADO por scripts/gerar-catalogo.mjs a partir de apps/web/js/domain/inicio.js - nao editar a mao.
// PAINEL INICIAL (29/12/2026): as contas dos tres campos (ponto de equilibrio, comercial e financeiro) por trimestre, semestre ou ano (30/12/2026: ele pediu
// para sair do mes). Periodo de calendario: o 1o trimestre vai de janeiro a marco.
// Sem DOM. Regra de sempre: o que nao existe fica null ("—"), nunca vira zero inventado.

export const VISOES = [["tri", "Trimestre"], ["sem", "6 meses"], ["ano", "1 ano"]];
/** Meses de cada visao. "mes" so existe por dentro: e a barra dos graficos de trimestre e de 6 meses. */
export const MESES_DA_VISAO = { mes: 1, tri: 3, sem: 6, ano: 12 };
const MESES = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];
const num = (v) => Number(v) || 0;
const r2 = (v) => Math.round(v * 100) / 100;
const utc = (d) => new Date(`${d}T12:00:00Z`);
const iso = (x) => x.toISOString().slice(0, 10);
export const diaDeSP = (quando) => (!quando ? "" : String(quando).length === 10 ? String(quando) : new Date(quando).toLocaleDateString("sv-SE", { timeZone: "America/Sao_Paulo" }));

/** Primeiro e ultimo dia do periodo que contem `ref`, com o nome dele. */
export function periodo(visao, ref) {
  const [a, m] = ref.split("-").map(Number), n = MESES_DA_VISAO[visao], i = Math.floor((m - 1) / n);
  return { de: iso(new Date(Date.UTC(a, i * n, 1))), ate: iso(new Date(Date.UTC(a, (i + 1) * n, 0))),
    rotulo: visao === "ano" ? String(a) : visao === "mes" ? `${MESES[m - 1]} de ${a}` : `${i + 1}º ${visao === "tri" ? "trimestre" : "semestre"} de ${a}` };
}

/** Passo para tras (-1) ou para a frente (+1). Nunca passa de hoje. */
export function andar(visao, ref, passo, hoje) {
  const [a, m] = ref.split("-").map(Number), novo = iso(new Date(Date.UTC(a, m - 1 + passo * MESES_DA_VISAO[visao], 1)));
  return novo > hoje ? hoje : novo;
}

/** O pedaco de tempo de uma barra ou ponto do grafico: trimestre (2026-T4), mes (2026-10) ou tudo ate um dia (2026-10-07). */
export function faixa(k) {
  if (k.includes("T")) return periodo("tri", `${k.slice(0, 4)}-${String(k.slice(6) * 3).padStart(2, "0")}-01`);
  if (k.length === 7) return periodo("mes", `${k}-01`);
  return { de: k, ate: k, rotulo: `até ${Number(k.slice(8))} de ${MESES[k.slice(5, 7) - 1]} de ${k.slice(0, 4)}` };
}
const chaveTri = (dia) => `${dia.slice(0, 4)}-T${Math.ceil(dia.slice(5, 7) / 3)}`;

const FIXOS = ["01-01", "04-21", "05-01", "09-07", "10-12", "11-02", "11-15", "11-20", "12-25"], porAno = new Map();
/** Feriados nacionais do ano (os fixos e a Sexta-feira Santa). Municipais, Carnaval e Corpus Christi contam como dia de trabalho. */
export function feriados(ano) {
  if (porAno.has(ano)) return porAno.get(ano);
  // Pascoa pelo calculo de Meeus; a Sexta-feira Santa e dois dias antes
  const a = ano % 19, b = Math.floor(ano / 100), c = ano % 100, d = (19 * a + b - Math.floor(b / 4) - Math.floor((b - Math.floor((b + 8) / 25) + 1) / 3) + 15) % 30, e = (32 + 2 * (b % 4) + 2 * Math.floor(c / 4) - d - (c % 4)) % 7;
  const m = Math.floor((a + 11 * d + 22 * e) / 451), n = d + e - 7 * m + 114, santa = new Date(Date.UTC(ano, Math.floor(n / 31) - 1, (n % 31) + 1 - 2, 12));
  const r = new Set([...FIXOS.map((x) => `${ano}-${x}`), iso(santa)]);
  porAno.set(ano, r); return r;
}
/** Dias uteis (segunda a sexta, sem os feriados nacionais) entre duas datas, inclusive. */
export function diasUteis(de, ate) {
  let n = 0;
  for (const x = utc(de); iso(x) <= ate; x.setUTCDate(x.getUTCDate() + 1)) if (x.getUTCDay() % 6 && !feriados(x.getUTCFullYear()).has(iso(x))) n += 1;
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
export const dentro = (dia, p) => dia >= p.de && dia <= p.ate;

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
  const p = periodo(visao, ref), vendas = orcamentos.filter((o) => o.situacao === "fechada" && dentro(o.dia, p)), vendido = soma(vendas);
  const meta = metaMes > 0 ? r2(metaMes * MESES_DA_VISAO[visao]) : null, uteis = diasUteis(p.de, p.ate), corte = p.ate < hoje ? p.ate : hoje;
  const passados = corte < p.de ? 0 : diasUteis(p.de, corte);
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

/** Os meses do painel executivo que caem no periodo. */
export const mesesEm = (meses, p) => (meses ?? []).filter((m) => m.mes >= p.de.slice(0, 7) && m.mes <= p.ate.slice(0, 7));
/** Faturado, recebido e previsto no periodo, pelo painel executivo. */
export function doPainel(meses, p) {
  if (!meses) return null;
  const alvo = mesesEm(meses, p);
  const campo = (...ks) => { const xs = alvo.flatMap((m) => ks.map((k) => m[k])).filter((v) => v !== null && v !== undefined); return xs.length ? r2(xs.reduce((t, v) => t + Number(v), 0)) : null; };
  return { faturado: campo("nf_total", "faturas_zoho_total"), recebido: campo("caixa_recebido"), previsto: campo("caixa_previsto") };
}

// ---------------------------------------------------------------- series dos graficos (29/12/2026)
/** As barras do periodo: no ano, os quatro trimestres; no trimestre e em 6 meses, os meses. */
export function chavesDoPeriodo(visao, ref) {
  const p = periodo(visao, ref), a = p.de.slice(0, 4), m = Number(p.de.slice(5, 7));
  return visao === "ano" ? [1, 2, 3, 4].map((t) => `${a}-T${t}`) : Array.from({ length: MESES_DA_VISAO[visao] }, (_, i) => `${a}-${String(m + i).padStart(2, "0")}`);
}
/** Os `n` trimestres que terminam no de `ref`, do mais antigo ao mais novo. */
export function trimestres(ref, n) {
  const [a, m] = ref.split("-").map(Number);
  return Array.from({ length: n }, (_, i) => chaveTri(iso(new Date(Date.UTC(a, m - 1 - 3 * (n - 1 - i), 1)))));
}
/** Os pontos da linha de vendas acumuladas: semana a semana; no ano, mes a mes. */
function pontos(visao, p) {
  if (visao === "ano") return Array.from({ length: 12 }, (_, i) => `${p.de.slice(0, 4)}-${String(i + 1).padStart(2, "0")}`);
  const r = [];
  for (const x = new Date(utc(p.de).getTime() + 6 * 86_400_000); iso(x) < p.ate; x.setUTCDate(x.getUTCDate() + 7)) r.push(iso(x));
  return [...r, p.ate];
}

/** Os 12 meses que terminam no mes de `ref`, do mais antigo ao mais novo. */
export function dozeMeses(ref) {
  const [a, m] = ref.split("-").map(Number);
  return Array.from({ length: 12 }, (_, i) => iso(new Date(Date.UTC(a, m - 12 + i, 1))).slice(0, 7));
}

/** Vendido, obras fechadas e propostas perdidas em cada barra (mes ou trimestre). */
export function porChave(orcamentos, chaves) {
  const na = (k, s) => orcamentos.filter((o) => o.situacao === s && dentro(o.dia, faixa(k)));
  return { vendido: chaves.map((k) => soma(na(k, "fechada"))), fechadas: chaves.map((k) => na(k, "fechada").length), perdidas: chaves.map((k) => na(k, "perdida").length) };
}

/** Vendas somadas ponto a ponto e o ritmo que leva a meta. O que ainda nao aconteceu fica null: a linha para em hoje. */
export function acumulado(orcamentos, visao, ref, hoje, metaMes) {
  const p = periodo(visao, ref), chaves = pontos(visao, p), fim = (k) => faixa(k).ate;
  const vendas = orcamentos.filter((o) => o.situacao === "fechada" && dentro(o.dia, p) && o.dia <= hoje);
  const meta = metaMes > 0 ? r2(metaMes * MESES_DA_VISAO[visao]) : null, uteis = diasUteis(p.de, p.ate);
  return {
    chaves, meta,
    vendido: chaves.map((k, i) => ((i ? fim(chaves[i - 1]) >= hoje : p.de > hoje) ? null : soma(vendas.filter((o) => o.dia <= fim(k))))),
    ritmo: meta === null || !uteis ? null : chaves.map((k) => r2((meta * diasUteis(p.de, fim(k))) / uteis)),
  };
}

/** Vendido no periodo contra o anterior. Periodo em andamento compara com o mesmo trecho do anterior (`ate` = onde ele foi cortado). */
export function comparar(orcamentos, visao, ref, hoje) {
  const p = periodo(visao, ref), a = periodo(visao, iso(new Date(utc(p.de).getTime() - 86_400_000))), parcial = p.ate > hoje, [ha, hm] = hoje.split("-").map(Number);
  const trecho = `${iso(new Date(Date.UTC(ha, hm - 1 - MESES_DA_VISAO[visao], 1))).slice(0, 7)}-${hoje.slice(8)}`, ate = parcial && trecho < a.ate ? trecho : a.ate;
  const vendido = (x) => soma(orcamentos.filter((o) => o.situacao === "fechada" && dentro(o.dia, x)));
  const antes = vendido({ de: a.de, ate }), agora = vendido(p);
  return antes > 0 ? { antes, pct: Math.round((100 * (agora - antes)) / antes), nome: visao === "ano" ? a.rotulo : `o ${a.rotulo.split(" de ")[0]}`, parcial, ate } : null;
}

/** Entrou e saiu do caixa em cada chave do periodo. null = nenhum lancamento no extrato. */
export function serieCaixa(movimentos, visao, ref) {
  const chaves = chavesDoPeriodo(visao, ref), partes = chaves.map((k) => extrato(movimentos, faixa(k)));
  return partes.some(Boolean) ? { chaves, entrou: partes.map((x) => x?.entrou ?? 0), saiu: partes.map((x) => x?.saiu ?? 0) } : null;
}

/** Contas em cada chave: pagas (pelo dia do pagamento), a vencer e vencidas (pelo vencimento). null = nenhuma conta no periodo. */
export function serieContas(abertas, pagas, visao, ref, hoje) {
  const chaves = chavesDoPeriodo(visao, ref);
  const em = (xs, dia, valor) => chaves.map((k) => soma(xs.filter((c) => dentro(dia(c) ?? "", faixa(k))), valor));
  const r = {
    chaves, pagas: em(pagas, (c) => c.pago_em, (c) => c.valor_pago ?? c.valor),
    aVencer: em(abertas.filter((c) => c.vencimento >= hoje), (c) => c.vencimento, (c) => c.valor), vencidas: em(abertas.filter((c) => c.vencimento < hoje), (c) => c.vencimento, (c) => c.valor),
  };
  return [...r.pagas, ...r.aVencer, ...r.vencidas].some((v) => v > 0) ? r : null;
}
