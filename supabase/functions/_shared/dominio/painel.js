// GERADO por scripts/gerar-catalogo.mjs a partir de apps/web/js/domain/painel.js - nao editar a mao.
// Calculos do painel executivo e do grafico mensal (sem DOM, testaveis no Node).

const MES = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];
export const rotuloMes = (ym) => `${MES[Number(ym.slice(5, 7)) - 1]}/${ym.slice(2, 4)}`;

/** Escala "redonda" para o eixo: maximo e 3 marcas. */
export function escala(max) {
  if (!(max > 0)) return { topo: 1, marcas: [] };
  const passo0 = max / 3, base = 10 ** Math.floor(Math.log10(passo0));
  const passo = [1, 2, 2.5, 5, 10].map((m) => m * base).find((p) => p >= passo0);
  return { topo: passo * 3, marcas: [passo, passo * 2, passo * 3] };
}

export const soma = (xs) => (xs.some((x) => x !== null && x !== undefined) ? xs.reduce((t, x) => t + Number(x ?? 0), 0) : null);

export function resumoPainel(p) {
  const ultimos3 = p.meses.slice(-3);
  const fechados = p.orcamentos.filter((o) => ["accepted", "invoiced", "declined", "expired"].includes(o.status));
  const aceitos = p.orcamentos.filter((o) => ["accepted", "invoiced"].includes(o.status)).reduce((t, o) => t + o.qtd, 0); // faturado = aceito que ja virou fatura
  const totalFechados = fechados.reduce((t, o) => t + o.qtd, 0);
  return {
    vendas12: soma(p.meses.map((m) => m.vendas_total)),
    vendas3: soma(ultimos3.map((m) => m.vendas_total)),
    faturado12: soma(p.meses.map((m) => soma([m.nf_total, m.faturas_zoho_total]))),
    conversao: totalFechados ? Math.round((100 * aceitos) / totalFechados) : null,
    totalFechados,
  };
}


// ---------------------------------------------------------------- painel de um ano ou intervalo (DEM-00012)
const DATA_RE = /^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/;
const dataOk = (d) => DATA_RE.test(d) && new Date(`${d}T12:00:00Z`).toISOString().slice(0, 10) === d;
const br = (d) => String(d).split("-").reverse().join("/");
export const ANO_MINIMO = 2015;

/** Periodo pedido: ano ("2025", "passado", "atual") ou de/ate. Nada = null (os 12 meses de sempre). Lanca erro claro se nao der para entender. */
export function lerPeriodo({ ano, de, ate } = {}, hoje) {
  const anoHoje = Number(hoje.slice(0, 4)), a = String(ano ?? "").trim().toLowerCase();
  if (a) {
    const n = /passado|anterior/.test(a) ? anoHoje - 1 : /atual|este|corrente/.test(a) ? anoHoje : Number(a);
    if (!Number.isInteger(n) || n < ANO_MINIMO || n > anoHoje) throw new Error(`ano inválido: use de ${ANO_MINIMO} a ${anoHoje}`);
    return { de: `${n}-01-01`, ate: n === anoHoje ? hoje : `${n}-12-31`, rotulo: n === anoHoje ? `${n} até ${br(hoje).slice(0, 5)}` : String(n), ano: n };
  }
  const i = String(de ?? "").trim(), f = String(ate ?? "").trim() || hoje;
  if (!i) { if (String(ate ?? "").trim()) throw new Error("informe também o início (de)"); return null; }
  if (!dataOk(i) || !dataOk(f)) throw new Error("datas inválidas: use AAAA-MM-DD");
  if (f < i) throw new Error("o fim do período vem antes do início");
  if (Number(f.slice(0, 4)) - Number(i.slice(0, 4)) > 5) throw new Error("período longo demais: até 5 anos");
  return { de: i, ate: f, rotulo: `${br(i)} a ${br(f)}`, ano: null };
}

/** O mesmo intervalo um ano antes (29/02 vira 28/02). */
export function umAnoAntes({ de, ate }) {
  const volta = (d) => { const x = `${Number(d.slice(0, 4)) - 1}${d.slice(4)}`; return dataOk(x) ? x : `${x.slice(0, 8)}28`; };
  return { de: volta(de), ate: volta(ate) };
}

const r2 = (v) => Math.round((Number(v) + Number.EPSILON) * 100) / 100;
const pct = (parte, todo) => (todo > 0 ? Math.round((1000 * parte) / todo) / 10 : null);
const reais = (v) => `R$ ${Number(v).toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

/** Margem de um mes ou do periodo: so a parte da venda cujos itens tem custo cadastrado. */
export function margemEstimada(meses) {
  const total = soma(meses.map((m) => m.vendas_total)) ?? 0, base = soma(meses.map((m) => m.venda_com_custo)) ?? 0, custo = soma(meses.map((m) => m.custo_estimado)) ?? 0;
  if (!(base > 0)) return null;
  return { pct: pct(base - custo, base), lucro_bruto: r2(base - custo), venda_com_custo: r2(base), custo: r2(custo), cobertura_pct: pct(base, total) };
}

/** Totais prontos do periodo, a comparacao com um ano antes e o que NAO existe (dito em palavras, nunca como zero). */
export function resumoPeriodo(p, anterior = null) {
  const b = resumoPainel(p), qtd = soma(p.meses.map((m) => m.vendas_qtd)) ?? 0, total = b.vendas12 ?? 0, margem = margemEstimada(p.meses);
  const melhor = p.meses.reduce((m, x) => (Number(x.vendas_total ?? 0) > Number(m?.vendas_total ?? 0) ? x : m), null);
  const lacunas = [];
  if (!qtd) lacunas.push("Nenhuma venda fechada registrada neste período.");
  if (b.faturado12 === null) lacunas.push("Faturamento: não há nota fiscal nem fatura registrada neste período.");
  if (!p.tem_parcelas) lacunas.push("Caixa: não há parcela registrada neste período; não dá para dizer quanto entrou.");
  if (qtd && !margem) lacunas.push("Margem: os itens vendidos não têm custo cadastrado.");
  const antes = anterior ? { de: anterior.de, ate: anterior.ate, vendas_qtd: soma(anterior.meses.map((m) => m.vendas_qtd)) ?? 0, vendas_total: soma(anterior.meses.map((m) => m.vendas_total)) ?? 0 } : null;
  return {
    vendas_qtd: qtd, vendas_total: r2(total), ticket_medio: qtd ? r2(total / qtd) : null,
    margem_bruta_estimada: margem ? { ...margem, nota: "Venda menos o custo cadastrado hoje nos itens. Não é a margem oficial da política (sem impostos, comissão e despesas)." } : null,
    conversao_pct: b.conversao, orcamentos_decididos: b.totalFechados, faturado: b.faturado12, recebido: soma(p.meses.map((m) => m.caixa_recebido)),
    melhor_mes: melhor && Number(melhor.vendas_total) > 0 ? { mes: melhor.mes, vendas_total: r2(melhor.vendas_total) } : null,
    comparacao: antes ? { ...antes, variacao_pct: antes.vendas_total > 0 ? pct(total - antes.vendas_total, antes.vendas_total) : null } : null,
    lacunas,
    frase: qtd ? `${qtd} venda${qtd > 1 ? "s" : ""}, ${reais(total)}, ticket médio de ${reais(total / qtd)}${margem ? `, margem bruta estimada de ${String(margem.pct).replace(".", ",")}%` : ""}.` : "Nenhuma venda fechada registrada neste período.",
  };
}
