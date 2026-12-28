// GERADO por scripts/gerar-catalogo.mjs a partir de apps/web/js/domain/cfo_cenarios.js - nao editar a mao.
// Impostos do CFO quando o contador ainda nao informou as aliquotas: ESTIMATIVA rotulada, pela data do faturamento.
//   - ate 31/12/2026: Simples Nacional (regime registrado na Receita, BIB-0035), produto no Anexo I e servico no Anexo III
//     (LC 123 art. 18 §5-B IX: instalacao e manutencao; BIB-0040 ainda em consulta), com o faturamento de 12 meses das
//     vendas fechadas (BIB-0038, em consulta);
//   - depois: a VOICE sai do Simples; valem as aliquotas da tela de Negociacao validada pela direcao em 30/09/2026.
// Ate 28/12/2026 so a tela de Negociacao fazia essa troca; o resto do financeiro seguia no Simples.
import { aliquotaSimples, faturamentoPrevisto, IMPOSTOS_PADRAO, PrecoError, SIMPLES_ATE, somaAliquotas } from "./precificacao.js";

const pts = (h) => Number(h) / 100; // centesimos de ponto -> pontos
const br = (v) => String(v).replace(".", ",");

export function impostosSimulados(rbt12) {
  const valor = Number(rbt12?.valor);
  if (!Number.isFinite(valor) || valor < 0) return null;
  try {
    const c = BigInt(Math.round(valor * 100));
    const i = aliquotaSimples(c, "I"), iii = aliquotaSimples(c, "III");
    return { rbt12: valor, produto: pts(i.efetivaH), servico: pts(iii.efetivaH), faixaI: i.faixa, faixaIII: iii.faixa, inicio: rbt12.inicio ?? null, fim: rbt12.fim ?? null };
  } catch (e) {
    if (e instanceof PrecoError) return null;
    throw e;
  }
}

/** Aliquotas de quem fatura depois do Simples, em pontos: { produto: 11,33, servico: 2,65 }. */
export const POS_SIMPLES = { produto: pts(somaAliquotas(IMPOSTOS_PADRAO.produto).num), servico: pts(somaAliquotas(IMPOSTOS_PADRAO.servico).num) };

/** Aliquotas de um dos regimes: as do contador; sem elas, a estimativa (sempre avisada). */
function doRegime(p, sim, pos) {
  const [tp, ts] = pos ? [p.tProduto2027 ?? null, p.tServico2027 ?? null] : [p.tProduto ?? null, p.tServico ?? null];
  if (tp !== null && ts !== null) return { tProduto: tp, tServico: ts, simulado: false, adotada: false, rotulo: "INFORMADA", texto: null };
  if (pos) {
    const tProduto = tp ?? POS_SIMPLES.produto, tServico = ts ?? POS_SIMPLES.servico;
    return {
      tProduto, tServico, simulado: true, adotada: true, rotulo: "DEPOIS DO SIMPLES",
      texto: `Impostos de quem fatura a partir de 2027, quando a VOICE sai do Simples: produto ${br(tProduto)}% e serviço ${br(tServico)}%, os da tela de Negociação que você validou. Confirme com o contador.`,
    };
  }
  if (!sim) return { tProduto: null, tServico: null, simulado: false, adotada: false, rotulo: "LACUNA", texto: null };
  const aliq = `Simples Anexo I ${br(sim.produto)}% (produto) e Anexo III ${br(sim.servico)}% (serviço), faixa pelo faturamento de 12 meses (Zoho até 23/12 + vendas do VEOS, ou o informado pelo contador)`;
  return {
    tProduto: tp ?? sim.produto, tServico: ts ?? sim.servico, simulado: true, adotada: Boolean(p.simulacaoAdotada), rotulo: p.simulacaoAdotada ? "ADOTADA" : "SIMULAÇÃO",
    texto: p.simulacaoAdotada ? `Impostos ADOTADOS pelo fundador até o contador confirmar: ${aliq}.` : `Margem estimada com SIMULAÇÃO de impostos: ${aliq}. Confirme com o contador.`,
  };
}

/**
 * Parametros de preco e margem com o imposto do dia em que a venda sera faturada (padrao: hoje + 7 dias).
 * params.simples = as aliquotas do Simples, para o que ja foi fechado ate 31/12/2026 (ver aliquotasDo).
 */
export function diagnosticoParams(p, sim, quando = faturamentoPrevisto()) {
  const pos = quando > SIMPLES_ATE;
  const { tProduto, tServico, ...resto } = doRegime(p, sim, pos);
  const antes = pos ? doRegime(p, sim, false) : null;
  return {
    params: { v: p.v ?? 0, custoHora: p.hora?.custoHora ?? null, tProduto, tServico, simples: antes && antes.tProduto !== null ? { tProduto: antes.tProduto, tServico: antes.tServico } : null },
    regime: pos ? "depois_do_simples" : "simples", ...resto,
  };
}

const FECHADO = new Set(["accepted", "invoiced", "declined", "expired"]);
/** O imposto de CADA orcamento: o fechado ate 31/12/2026 fica com o Simples; o que esta em aberto, com o do faturamento previsto. */
export function aliquotasDo(o, p) {
  return p.simples && FECHADO.has(o.status) && String(o.data ?? "") <= SIMPLES_ATE ? { ...p, ...p.simples } : p;
}
