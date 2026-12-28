// GERADO por scripts/gerar-catalogo.mjs a partir de apps/web/js/domain/margem_orcamento.js - nao editar a mao.
// MARGEM DE UM ORCAMENTO: uma conta so para o VEOS inteiro, a da Negociacao ao Vivo (tela validada pela direcao em
// 30/09/2026): venda - produtos - mao de obra - 20% de estrutura - RT/comissao/cartao - impostos. Usada pelo
// Diagnostico, pela base de precos e pela conversa com a IA. Ate 28/12/2026 cada lugar fazia a sua conta, e a mao de
// obra entrava como ZERO, sem aviso, quando o custo da hora nao estava no Formulario do CFO. Sem DOM.
import { negociacao } from "./precificacao.js";

const r2 = (v) => Math.round(v * 100) / 100;
const cent = (v) => BigInt(Math.round((Number(v) || 0) * 100));
const reais = (c) => (c === null || c === undefined ? null : Number(c) / 100);
const umaCasa = (h) => (h === null || h === undefined ? null : Math.round(Number(h) / 10) / 10); // centesimos de ponto -> % com 1 casa
const razao = (pontos) => ({ num: BigInt(Math.round(Number(pontos) * 100)), den: 100n });
const brl = (v) => `R$ ${(Math.round(v * 100) / 100).toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const vazio = (x) => x === null || x === undefined;

/** Custo cadastrado do item. R$ 0 ou R$ 1,00 no Zoho e o marcador de "sem custo", nao e custo de verdade. */
export const custoDe = (l) => (Number(l.custo) > 1 ? Number(l.custo) : null);
export const emHoras = (l) => /^h(r|ora)?s?$/i.test(String(l.unidade ?? "").trim());

/**
 * Custo da mao de obra COBRADA: o custo cadastrado em cada servico; sem ele, as horas x custo da hora do Formulario do
 * CFO. Servico cobrado sem nenhum dos dois fica em `sem`: a margem sai incompleta e diz isso, nunca zero calado.
 */
export function custoMaoDeObra(linhas = [], custoHora = null) {
  let custo = 0;
  const sem = [];
  for (const l of linhas) {
    if (l.tipo !== "service") continue;
    const c = custoDe(l) ?? (emHoras(l) && Number(custoHora) > 0 ? Number(custoHora) : null);
    if (c !== null) custo += r2(c * (Number(l.qtd) || 0));
    else if (Number(l.total) > 0) sem.push(l);
  }
  return { custo: r2(custo), sem };
}

/**
 * o = { total, linhas: [{ tipo: "goods" | "service" | null, custo, qtd, total, unidade }] }
 * p = { tProduto, tServico, v (RT + comissao + cartao, % do preco), custoHora, custoServicos (opcional: substitui o custo da mao de obra) }
 * Devolve % com uma casa e valores em reais; null quando falta o imposto ou o preco.
 */
export function margemOrcamento(o, p) {
  const linhas = o.linhas ?? [], total = Number(o.total) || 0;
  if (vazio(p.tProduto) || vazio(p.tServico) || !(total > 0)) return null;
  const venda = (ls) => ls.reduce((s, l) => s + (Number(l.total) || 0), 0);
  const bens = linhas.filter((l) => l.tipo === "goods");
  const outros = linhas.filter((l) => l.tipo !== "goods" && l.tipo !== "service");
  const mo = Number(p.custoServicos) > 0 ? { custo: Number(p.custoServicos), sem: [] } : custoMaoDeObra(linhas, p.custoHora);
  const custoBens = bens.reduce((s, l) => s + r2((custoDe(l) ?? 0) * (Number(l.qtd) || 0)), 0);
  const v = Number(p.v) || 0;
  const r = negociacao({
    tabela: cent(total), desconto: null,
    custos: [{ tipo: "produto", total: cent(custoBens) }, { tipo: "servico", total: cent(mo.custo) }],
    extras: v > 0 ? [{ modo: "pct", valor: BigInt(Math.round(v * 100)) }] : [],
    impostos: { produto: razao(p.tProduto), servico: razao(p.tServico) },
  });
  const falta = [];
  let semCusto = 0;
  const anotar = (ls, um, varios) => { if (ls.length) { semCusto += venda(ls); falta.push(`${ls.length === 1 ? um : `${ls.length} ${varios}`} (${brl(venda(ls))})`); } };
  anotar(bens.filter((l) => custoDe(l) === null && Number(l.total) > 0), "1 produto", "produtos");
  anotar(mo.sem, "1 serviço", "serviços");
  anotar(outros.filter((l) => Number(l.total) > 0), "1 linha sem cadastro de item", "linhas sem cadastro de item");
  const temCusto = r.custoDireto > 0n;
  return {
    com_nota_pct: umaCasa(r.comNota.margemH), lucro: temCusto ? reais(r.comNota.lucro) : null,
    antes_impostos_pct: umaCasa(r.antesImpostos.margemH), lucro_antes_impostos: temCusto ? reais(r.antesImpostos.lucro) : null,
    custos: { produtos: reais(r.custoProduto), mao_de_obra: reais(r.custoServico), estrutura: reais(r.custoOverhead), rt_comissao_cartao: reais(r.custoExtras), impostos: reais(r.comNota.impostos) },
    // margem de contribuicao da Politica V1: so a conferencia de faixa e alcada (sem os 20% de estrutura)
    politica: temCusto ? { rl: reais(r.rl), mc: reais(r.mc), pct: umaCasa(r.pctH) } : null,
    // o que foi vendido sem custo cadastrado: a margem verdadeira e menor
    completa: falta.length === 0, falta, sem_custo_pct: Math.min(100, Math.round((semCusto / (venda(linhas) || total)) * 1000) / 10),
  };
}
