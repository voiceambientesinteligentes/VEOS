// Ferramentas do motor de raciocinio dos diretores. O modelo de IA NAO calcula: ele pede uma
// ferramenta e recebe o resultado das MESMAS funcoes das telas (copiadas para _shared/dominio pelo
// gerador). Cada ferramenta respeita o papel de quem perguntou (as mesmas regras da API) e devolve
// dados minimizados: clientes pelo codigo (CLI-xx), sem nome, e-mail, telefone ou endereco.
// deno-lint-ignore-file no-explicit-any
import { servico } from "../banco.ts";
import { idsTeste } from "../teste.ts";
import { orcamentosDoEspelho, rbt12 } from "../zoho.ts";
import { serieDolar } from "../cambio.ts";
import { CATALOGO } from "../setores/catalogo.ts";
import { MANUAIS } from "./manuais.ts";
import { semContato } from "./texto.ts";
import { listarFeitos } from "./feitos.ts";
import type { DefFerramenta, Esquema } from "./provedores.ts";
import { buscarSolto } from "../dominio/busca.js";
import { parametros, RT_PADRAO_PCT } from "../dominio/formulario_cfo.js";
import { aliquotasDo, diagnosticoParams, impostosSimulados } from "../dominio/cfo_cenarios.js";
import { analisarOrcamento } from "../dominio/analise_orcamento.js";
import { custoDe, emHoras } from "../dominio/margem_orcamento.js";
import { custoNoBrasil, faixa, fatorProduto, margem, precoPolitica, variacaoDolar } from "../dominio/formacao_preco.js";
import { resumir } from "../dominio/diagnostico.js";
import { margemPorReal, mixPraticado, oQueFalta, pontoEquilibrio, saidasMensais } from "../dominio/equilibrio.js";
import { projetos } from "../dominio/estoque_sugerido.js";
import { condicaoSugerida } from "../dominio/condicao.js";
import { qualidadeDaBase } from "../dominio/base_orcamentos.js";
import { corrigirOrcamento } from "../dominio/correcao_orcamento.js";
import { projetar, reserva } from "../dominio/caixa13.js";
import { dre } from "../dominio/dre.js";
import { indicadores } from "../dominio/indicadores.js";
import { contasComSaldo, dadosFechamento, dadosIndicadores, dadosSemanas, hojeSP } from "../caixa_dados.ts";
import { painelDoPeriodo } from "../painel_dados.ts";
import { caixaPedido } from "../../api/compras.ts";
import { baseComercial, CADENCIAS, cadenciaDoRegistro, CANAIS, DONOS_METAS, IMPLANTACAO } from "../dominio/comercial.js";
import { funilNecessario } from "../dominio/equilibrio.js";
import { perguntaPorId } from "../dominio/entrevista.js";
import { DIRETORES, faltasDoPainel } from "../dominio/inicio_decisao.js";

export type Fonte = { titulo: string; natureza: string; url?: string | null };
export type Contexto = {
  usuario: string;
  papel: string;
  agente?: boolean; // execução automática (parecer por evento): filtra o que é reservado a outros setores
  setor: string;
  perguntaId: string;
  fontes: Map<string, Fonte>;
  bib: Map<string, { titulo: string; tipo: string; estado: string }>;
  procedimentos: Set<string>;
  cache: Map<string, Promise<any>>;
};
type Ferramenta = DefFerramenta & { papeis?: string[]; setores?: string[]; executar(a: Record<string, any>, ctx: Contexto): Promise<unknown> };

const FIN = ["direcao", "financas"];
// comercial: CSO e CMO (e a direcao); financas tambem le, para conversar com o CFO
const COM = ["direcao", "vendas", "marketing", "financas"];
const SETORES_COM = ["vendas", "marketing", "direcao"];
const r2 = (v: number) => Math.round(v * 100) / 100;
const r1 = (v: number) => Math.round(v * 10) / 10;
const obj = (properties: Record<string, Esquema>, required: string[] = []): Esquema => ({ type: "object", properties, required });
const str = (description: string, extra: Partial<Esquema> = {}): Esquema => ({ type: "string", description, ...extra });
const num = (description: string): Esquema => ({ type: "number", description });
const sem = (t: unknown) => String(t ?? "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
const fonte = (ctx: Contexto, titulo: string, natureza: string, url: string | null = null) => ctx.fontes.set(titulo, { titulo, natureza, url });
const memo = <T>(ctx: Contexto, k: string, f: () => Promise<T>): Promise<T> => {
  if (!ctx.cache.has(k)) ctx.cache.set(k, f());
  return ctx.cache.get(k)!;
};
const rpc = (nome: string, corpo: unknown) => servico(`/rest/v1/rpc/${nome}`, { method: "POST", body: JSON.stringify(corpo) });

// ---------------------------------------------------------------- carregadores (memorizados por execucao)
function carregarParametros(ctx: Contexto) {
  return memo(ctx, "parametros", async () => {
    const [linhas, rb] = await Promise.all([rpc("formulario_vigente", { p_formulario: "cfo" }), rbt12()]);
    const respostas: Record<string, any> = {};
    for (const l of linhas ?? []) respostas[l.secao] = { dados: l.dados, em: l.em, versoes: l.versoes };
    const p = parametros(respostas);
    const sim = impostosSimulados(rb);
    const dp = diagnosticoParams(p, sim);
    fonte(ctx, "Formulário do CFO (respostas do fundador)", "informado pelo fundador");
    if (dp.simulado) fonte(ctx, dp.regime === "depois_do_simples" ? "Alíquotas da tela de Negociação validada pelo fundador (venda faturada depois de 31/12/2026, fora do Simples)" : dp.adotada ? "Alíquotas do Simples adotadas pelo fundador (cálculo do VEOS pelo faturamento de 12 meses)" : "Simulação de impostos do VEOS (Simples, faturamento de 12 meses pelo Zoho)", dp.adotada ? "decisão do fundador" : "simulação");
    return { respostas, p, rb, sim, params: dp.params, simulado: dp.simulado, adotada: dp.adotada, textoSimulacao: dp.texto };
  });
}

/** Orcamentos do espelho do Zoho no formato das telas (linhas com tipo e custo do item); cliente = codigo. */
function carregarOrcamentos(ctx: Contexto) {
  return memo(ctx, "orcamentos", async () => {
    const [ests, itens] = await Promise.all([
      orcamentosDoEspelho(),
      servico("/rest/v1/zoho_registros?produto=eq.books&modulo=eq.items&excluido=is.false&select=zoho_id,tipo:dados->>product_type,custo:dados->>purchase_rate,unidade:dados->>unit&limit=10000"),
    ]);
    fonte(ctx, "Zoho Books · orçamentos e cadastro de itens (espelho do VEOS)", "dado");
    return montarOrcamentos(ests, itens);
  });
}

const PAGAMENTO_RE = /(entrada|sinal|parcela|parcelad|à vista|a vista|pix|boleto|cart[aã]o|\d+\s*x\b|\d+\s*%)/i;
const codigoCliente = (e: any) => e.contact_number || (e.customer_id ? `cliente-${String(e.customer_id).slice(-5)}` : "cliente");

function montarOrcamentos(estimativas: any[], itens: any[]) {
  const item = new Map(itens.map((i: any) => [i.zoho_id, i]));
  return estimativas.map((e) => ({
    numero: e.estimate_number, data: e.date, status: e.status, cliente: codigoCliente(e), cliente_id: e.customer_id,
    validade: e.expiry_date ?? null,
    desconto: Number(e.discount_total) || 0, ajuste: Number(e.adjustment) || 0, total: Number(e.total) || 0, imposto: Number(e.tax_total) || 0,
    condicao_pagamento: PAGAMENTO_RE.test(`${e.terms ?? ""} ${e.notes ?? ""}`),
    assunto: semContato(e.subject_content ?? "").slice(0, 200),
    linhas: (e.line_items ?? []).map((l: any) => {
      const it: any = item.get(String(l.item_id ?? ""));
      return { item_id: String(l.item_id ?? ""), ordem: Number(l.item_order) || null, nome: String(l.name ?? "").slice(0, 120), qtd: Number(l.quantity) || 0, preco: Number(l.rate) || 0, total: Number(l.item_total) || 0, tipo: it?.tipo ?? null, custo: it?.custo == null ? null : Number(it.custo), unidade: l.unit || it?.unidade || null };
    }),
  }));
}

async function umOrcamento(ctx: Contexto, numero: unknown) {
  const dig = String(numero ?? "").replace(/\D/g, "");
  if (!dig) throw new Error("informe o número do orçamento (ex.: 966 ou EST-000966)");
  const est = `EST-${dig.padStart(6, "0")}`;
  return await memo(ctx, `orc:${est}`, async () => {
    const r = await servico(`/rest/v1/zoho_registros?produto=eq.books&modulo=eq.estimates&excluido=is.false&dados->>estimate_number=eq.${est}&select=dados&limit=1`);
    if (!r?.length) {
      const todos = await servico("/rest/v1/zoho_registros?produto=eq.books&modulo=eq.estimates&excluido=is.false&select=n:dados->>estimate_number,d:dados->>date,t:dados->>total&order=dados->>estimate_number.desc&limit=8");
      return { erro: `O orçamento ${est} não existe no espelho do Zoho Books.`, mais_recentes: todos.map((x: any) => `${x.n} (${x.d}, R$ ${x.t})`) };
    }
    const e = r[0].dados;
    const ids = [...new Set((e.line_items ?? []).map((l: any) => String(l.item_id ?? "")).filter((x: string) => /^\d{1,40}$/.test(x)))];
    const itens = ids.length ? await servico(`/rest/v1/zoho_registros?produto=eq.books&modulo=eq.items&zoho_id=in.(${ids.join(",")})&select=zoho_id,tipo:dados->>product_type,custo:dados->>purchase_rate,unidade:dados->>unit,rate:dados->>rate`) : [];
    fonte(ctx, `Zoho Books · ${est} (espelho do VEOS)`, "dado");
    const [o] = montarOrcamentos([e], itens);
    return { o, e, catalogo: new Map(itens.map((i: any) => [i.zoho_id, Number(i.rate) || null])) };
  });
}

function canalDe(p: any, nome: unknown) {
  const n = sem(nome);
  if (!n) return p.canais.find((c: any) => c.nome === p.canalPadrao) ?? p.canais[0];
  return p.canais.find((c: any) => sem(c.nome) === n)
    ?? p.canais.find((c: any) => (/rt|indica/.test(n) && /rt|indica/.test(sem(c.nome))) || (/direto/.test(n) && /direto/.test(sem(c.nome))) || (/turn/.test(n) && /turn/.test(sem(c.nome))))
    ?? p.canais.find((c: any) => c.nome === p.canalPadrao) ?? p.canais[0];
}

/** A RT que o dono disser (ex.: 7%) vale no lugar da do canal. */
function comRt(canal: any, rt: unknown) {
  const n = Number(String(rt ?? "").replace(",", ".").replace("%", "").trim());
  if (rt === undefined || rt === null || String(rt).trim() === "" || !Number.isFinite(n) || n < 0 || n > 60) return canal;
  return { ...canal, nome: n > 0 ? `com RT de ${String(r2(n)).replace(".", ",")}%` : "sem RT", rt: r2(n), v: r2(canal.v - canal.rt + n) };
}

const virgula = (v: number) => String(v).replace(".", ",");
const dinheiro = (v: number) => `R$ ${v.toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const nomeRt = (c: any) => `${c.rt > 0 ? `RT de ${virgula(c.rt)}%` : "sem RT"}${c.comissao > 0 ? ` e comissão de ${virgula(c.comissao)}%` : ""}`;
const RT_PCT = num("RT do arquiteto em % do preço, quando o dono disser (ex.: 7). Sem isso, a resposta traz sem RT e com RT de 10%.");

const SITUACAO_ZOHO: Record<string, string> = { aceito: "accepted", recusado: "declined", expirado: "expired" }; // situacao do orcamento do VEOS no vocabulario das telas
/** Margem de contribuicao da Politica V1: serve so para a faixa e a alcada de desconto. */
const conferenciaPolitica = (an: any) => (an.mcTotal ? { mc_politica_pct: an.mcTotal.pct, faixa: faixa(an.mcTotal.pct), obs: "só para faixa e alçada de desconto; a margem do orçamento é a de margem.frase_pronta" } : null);

/**
 * Margem de um orcamento para a conversa: a conta da Negociacao ao Vivo (domain/margem_orcamento.js) ja com a frase pronta,
 * para nenhum modelo escolher o numero errado (em 24/12 a IA respondeu 70,7% onde a tela do dono dava 37,7%: a mao de obra
 * entrava como zero e o numero mostrado era so a margem de contribuicao da Politica).
 * Sem canal nem RT ditos pelo dono, traz as duas contas: sem RT e com a RT padrao de 10%.
 */
function margemParaResposta(o: any, base: any, par: any, a: Record<string, any>) {
  const escolhido = comRt(canalDe(par.p, a.canal), a.rt_pct);
  const dito = Boolean(a.canal) || escolhido.nome !== canalDe(par.p, a.canal).nome;
  const canais = dito ? [escolhido] : [comRt(escolhido, 0), comRt(escolhido, RT_PADRAO_PCT)];
  const contas = canais.map((c) => ({ c, m: analisarOrcamento(o, { ...base, v: c.v }, par.p.tempos).margem })).filter((x) => x.m && x.m.com_nota_pct !== null) as { c: any; m: any }[];
  if (!contas.length) return { frase_pronta: "Não dá para calcular a margem: falta o custo dos itens ou o imposto.", contas: [] };
  const { falta, sem_custo_pct } = contas[0].m;
  const aviso = !falta.length ? "" : sem_custo_pct > 25
    ? ` Atenção: falta o custo de ${falta.join(" e ")}, ${virgula(sem_custo_pct)}% do orçamento. Com isso a margem ainda não serve para decidir.`
    : ` Falta o custo de ${falta.join(" e ")}: a margem verdadeira é menor.`;
  return {
    frase_pronta: `Margem com nota${contas[0].c.rt > 0 ? " e" : ","} ${contas.map(({ c, m }, i) => `${i ? "com " : ""}${nomeRt(c)}: ${virgula(m.com_nota_pct)}% (${m.lucro < 0 ? "prejuízo" : "lucro"} de ${dinheiro(Math.abs(m.lucro))})`).join("; ")}.${aviso}`,
    contas: contas.map(({ c, m }) => ({ rt_pct: c.rt, comissao_pct: c.comissao, margem_com_nota_pct: m.com_nota_pct, lucro: m.lucro, margem_antes_dos_impostos_pct: m.antes_impostos_pct, lucro_antes_dos_impostos: m.lucro_antes_impostos, custos: m.custos })),
    como_calcula: "venda − produtos − mão de obra (custo de cada serviço no cadastro) − 20% de estrutura sobre o custo − RT e comissão − impostos; a mesma conta da tela Negociação ao vivo",
    completa: !falta.length,
  };
}

function premissas(par: any, canal: any, o: any = null) {
  const imp = o ? aliquotasDo(o, par.params) : par.params, simples = imp !== par.params;
  return {
    imposto_produto_pct: imp.tProduto, imposto_servico_pct: imp.tServico,
    origem_imposto: simples ? "Simples Nacional: orçamento já fechado até 31/12/2026" : par.simulado ? par.textoSimulacao : (par.params.tProduto === null ? "LACUNA: alíquotas não informadas" : "informado pelo fundador (contador)"),
    canal: canal?.nome, despesas_sobre_preco_pct: canal?.v, detalhe_canal: canal ? { comissao_pct: canal.comissao, rt_indicacao_pct: canal.rt, outros_pct: canal.outros } : null,
    custo_hora: par.p.hora?.custoHora ?? null, produtividade_informada_pct: par.p.produtividade,
    provisao_risco_pct: 2, faixas_politica: "meta 35% · mínimo 30% · piso 25% (Política V1 seção 3)",
  };
}

const REDE = new Set(["roteador", "ap", "ap_cabo", "ponto_rede", "ponto_av", "quadro_rede", "switch"]);
function horasPorGrupo(a: any, o: any) {
  let rede = 0, auto = 0;
  for (const l of a.mo.linhas ?? []) (REDE.has(l.dispositivo) ? (rede += l.minTotal) : (auto += l.minTotal));
  const cenas = /(\d+) cena/.exec(a.mo.premissas?.cenas ?? "");
  const minCena = /de (\d+) min/.exec(a.mo.premissas?.cenas ?? "");
  if (cenas && minCena) auto += Number(cenas[1]) * Number(minCena[1]);
  const k = (1 + (a.mo.premissas.comissionamento ?? 10) / 100) / ((a.mo.premissas.produtividade ?? 65) / 100);
  const cobradas = { rede: 0, automacao: 0 };
  for (const l of o.linhas) if (l.tipo === "service" && emHoras(l)) (/rede|wi-?fi/i.test(l.nome) ? (cobradas.rede += l.qtd) : (cobradas.automacao += l.qtd));
  return { calculadas: { rede: r1((rede / 60) * k), automacao: r1((auto / 60) * k), entrega: r1((a.mo.premissas.entrega ?? 0) / ((a.mo.premissas.produtividade ?? 65) / 100)) }, cobradas };
}

/** Interpretacao deterministica das horas: com a produtividade informada e com a realista (65%). */
function leituraHoras(an: any, a65: any, prod: number | null) {
  const cob = an.mo.horasCobradas;
  if (!cob) return "Orçamento sem horas de serviço cobradas.";
  const fmt = (v: number) => String(v).replace(".", ",");
  if (!a65) return `Cobradas ${fmt(cob)} h; calculadas ${fmt(an.mo.horasReais)} h pelos tempos-padrão com produtividade de ${fmt(prod ?? 65)}%.`;
  const dif = Math.round((cob - a65.mo.horasReais) * 10) / 10;
  const bate = Math.abs(dif) <= Math.max(3, a65.mo.horasReais * 0.1);
  return `O formulário informa produtividade de ${fmt(prod ?? 0)}%, irreal em obra (pesquisa: 60–75%). Com ${fmt(prod ?? 0)}% seriam ${fmt(an.mo.horasReais)} h; com 65% seriam ${fmt(a65.mo.horasReais)} h. As ${fmt(cob)} h cobradas ${bate ? "BATEM com o cálculo realista (não chame de horas a mais)" : dif > 0 ? `ficam ${fmt(dif)} h ACIMA do cálculo realista` : `ficam ${fmt(-dif)} h ABAIXO do cálculo realista (risco de trabalhar de graça)`}. Confira também a divisão por grupo (rede x automação).`;
}

// ---------------------------------------------------------------- custo real (catalogo do VEOS)
async function custosDoCatalogo(ctx: Contexto, itemIds: string[], par: any) {
  if (!itemIds.length) return new Map<string, any>();
  const vinc = await servico(`/rest/v1/produto_vinculos_zoho?zoho_item_id=in.(${itemIds.join(",")})&situacao=neq.descartado&select=zoho_item_id,relacao,situacao,produto:produtos(id,codigo,nome,custo_ultimo,custo_data,origem)`);
  const prodIds = [...new Set(vinc.map((v: any) => v.produto?.id).filter(Boolean))];
  const compras = prodIds.length ? await servico(`/rest/v1/produto_compras_origem?produto_id=in.(${prodIds.join(",")})&select=produto_id,pedido,data,preco_unit,quantidade,total_pedido&order=data.desc&limit=2000`) : [];
  const pedidos = [...new Set(compras.map((c: any) => c.pedido))];
  const linhasPorPedido = new Map<string, number>();
  if (pedidos.length) {
    for (let i = 0; i < pedidos.length; i += 150) {
      const lote = pedidos.slice(i, i + 150).map((x) => `"${String(x).replace(/"/g, "")}"`).join(",");
      const todas = await servico(`/rest/v1/produto_compras_origem?pedido=in.(${lote})&select=pedido`);
      for (const t of todas) linhasPorPedido.set(t.pedido, (linhasPorPedido.get(t.pedido) ?? 0) + 1);
    }
  }
  const datas = compras.map((c: any) => c.data).filter(Boolean).sort();
  const dolar = await memo(ctx, `ptax:${datas[0] ?? ""}`, () => serieDolar(datas[0] ?? null));
  if (dolar.ok) fonte(ctx, "Banco Central · dólar PTAX (API Olinda)", "dado oficial", "https://olinda.bcb.gov.br/olinda/servico/PTAX/versao/v1/odata/");
  const ptax = dolar.serie.length ? dolar.serie[dolar.serie.length - 1] : null;
  const cambio = ptax ? Math.round(ptax.venda * (1 + (par.p.margemCambial ?? 0) / 100) * 10000) / 10000 : null;
  const porItem = new Map<string, any>();
  for (const id of itemIds) {
    const vs = vinc.filter((v: any) => v.zoho_item_id === id && v.produto);
    if (!vs.length) continue;
    const info = vs.map((v: any) => {
      const cs = compras.filter((c: any) => c.produto_id === v.produto.id).map((c: any) => ({ ...c, unico: linhasPorPedido.get(c.pedido) === 1 }));
      const x = { custo: Number(v.produto.custo_ultimo), compras: cs, origem: v.produto.origem };
      const f = fatorProduto(x, { ...par.p.fator, cambio, compra: "atual" });
      const ultima = cs.map((c: any) => c.data).filter(Boolean).sort().pop() ?? null;
      const vd = ultima ? variacaoDolar(ultima, dolar.serie) : null;
      const fatorDolar = vd ? vd.fator * (1 + (par.p.spreadAliexpress ?? 0) / 100) : 1;
      const custoHoje = f.fator === null ? null : custoNoBrasil(x.custo * fatorDolar, { fator: f.fator, perdas: par.p.perdas });
      return { produto: v.produto.codigo, nome: v.produto.nome, relacao: v.relacao, situacao: v.situacao, preco_pago: x.custo, ultima_compra: ultima, fator_importacao: f.fator, origem_fator: f.origem, variacao_dolar: vd ? r2((vd.fator - 1) * 100) : null, custo_no_brasil_hoje: custoHoje };
    });
    const confirmados = info.filter((i: any) => i.relacao === "mesmo_produto" && i.situacao === "confirmado" && i.custo_no_brasil_hoje !== null);
    porItem.set(id, { usar: confirmados.length === 1 ? confirmados[0].custo_no_brasil_hoje : null, motivo: confirmados.length > 1 ? "vários produtos confirmados para o mesmo item (mistura desconhecida): mantido o custo do Zoho" : confirmados.length ? "compra confirmada no catálogo do VEOS" : "vínculo ainda a revisar: mantido o custo do Zoho", vinculos: info });
  }
  fonte(ctx, "Catálogo de produtos do VEOS (compras de origem e vínculos com o Zoho)", "dado");
  return porItem;
}

// Agente automático (parecer por evento) usa a identidade técnica da direção só para a consulta registrada; o que a
// regra da Biblioteca reserva a outros setores NÃO chega ao diretor: mesma regra de bib_pode_ver, aplicada pelo SETOR do agente.
async function registrosPermitidosAoSetor(ctx: Contexto, codigos: string[]): Promise<Set<string>> {
  if (!codigos.length) return new Set();
  if (!ctx.agente || ctx.setor === "direcao") return new Set(codigos);
  const rs: any[] = await servico(`/rest/v1/biblioteca_registros?codigo=in.(${codigos.map((c) => encodeURIComponent(c)).join(",")})&select=codigo,restrito,setores`);
  const ok = new Set<string>();
  for (const r of rs) {
    const setores: string[] = r.setores ?? [];
    if (setores.includes(ctx.setor) || (!r.restrito && !setores.some((x) => x === "financas" || x === "pessoas"))) ok.add(r.codigo);
  }
  return ok;
}

// ---------------------------------------------------------------- ferramentas
const FERRAMENTAS: Ferramenta[] = [
  {
    nome: "manual_do_diretor",
    descricao: "Seu manual de atuação: resumo, lista numerada de procedimentos, os mais próximos do pedido, indicadores, armadilhas e aplicação na VOICE.",
    parametros: obj({ pedido: str("o que foi pedido, em poucas palavras") }, ["pedido"]),
    async executar(a, ctx) {
      const m = MANUAIS[ctx.setor];
      if (!m) return { aviso: "manual ainda não pesquisado para este setor" };
      fonte(ctx, `Manual de atuação do diretor (${ctx.setor})`, "manual do VEOS");
      const itens = m.procedimentos.map((p: any, i: number) => ({ titulo: [p.pedido, ...(p.sinonimos ?? [])].join(" · "), extra: [...(p.passos ?? []), p.entregavel].join(" "), i }));
      const perto = buscarSolto(String(a.pedido ?? ""), itens, 3).map((x: any) => ({ numero: x.i + 1, pedido: m.procedimentos[x.i].pedido }));
      return {
        resumo: m.resumo, procedimentos: m.procedimentos.map((p: any, i: number) => `${i + 1}. ${p.pedido}`), mais_proximos_por_palavras: perto,
        indicadores: m.indicadores.map((k: any) => ({ nome: k.nome, formula: k.formula })), armadilhas: m.armadilhas, aplicacao_voice: m.aplicacao_voice,
      };
    },
  },
  {
    nome: "procedimento_do_manual",
    descricao: "Procedimento completo do seu manual (perguntas antes, passos, entregável, critérios de qualidade, quando escalar), pelo número da lista.",
    parametros: obj({ numero: { type: "integer", description: "número do procedimento (1, 2, ...)" } }, ["numero"]),
    async executar(a, ctx) {
      const m = MANUAIS[ctx.setor];
      const p = m?.procedimentos?.[Number(a.numero) - 1];
      if (!p) throw new Error(`procedimento ${a.numero} não existe (há ${m?.procedimentos?.length ?? 0})`);
      ctx.procedimentos.add(p.pedido);
      fonte(ctx, `Manual de atuação do diretor (${ctx.setor})`, "manual do VEOS");
      return p;
    },
  },
  {
    nome: "consultar_precedentes",
    descricao: "Consulta a Biblioteca do VEOS (decisões, políticas, aprendizados, propostas, incidentes) com palavras-chave; a consulta fica registrada. Use 'or' entre palavras para ampliar (ex.: 'desconto or margem').",
    parametros: obj({ termos: str("palavras-chave") }, ["termos"]),
    async executar(a, ctx) {
      const r = await rpc("bib_consultar", { p: { usuario: ctx.usuario, termos: String(a.termos ?? "").slice(0, 200), setor: ctx.setor, contexto: "ia:diretor", referencia: `pergunta:${ctx.perguntaId}` } });
      const liberados = await registrosPermitidosAoSetor(ctx, (r.considerados ?? []).map((c: any) => String(c.codigo)));
      r.considerados = (r.considerados ?? []).filter((c: any) => liberados.has(String(c.codigo)));
      for (const c of r.considerados ?? []) ctx.bib.set(c.codigo, { titulo: c.titulo, tipo: c.tipo, estado: c.estado });
      return { considerados: (r.considerados ?? []).map((c: any) => ({ codigo: c.codigo, tipo: c.tipo, estado: c.estado, titulo: c.titulo, vale_como_regra: c.aplicavel, motivo: c.motivo })), conflitos: r.conflitos, faltantes: r.faltantes };
    },
  },
  {
    nome: "ler_registro_da_biblioteca",
    descricao: "Lê um registro da Biblioteca pelo código (ex.: BIB-0011): conteúdo, tipo, estado, versão e autoridade.",
    parametros: obj({ codigo: str("código BIB-0000") }, ["codigo"]),
    async executar(a, ctx) {
      const cod = String(a.codigo ?? "").toUpperCase().trim();
      if (!/^BIB-\d{4,6}$/.test(cod)) throw new Error("código inválido (formato BIB-0000)");
      const r = await servico(`/rest/v1/biblioteca_registros?codigo=eq.${cod}&select=id,codigo,tipo,estado,titulo,conteudo,versao,autoridade,vigente_desde,valido_ate`);
      if (!r?.length) return { erro: `${cod} não existe` };
      const ok = await rpc("bib_pode_ver", { p_usuario: ctx.usuario, p_registro: r[0].id });
      if (!ok || !(await registrosPermitidosAoSetor(ctx, [cod])).has(cod)) return { erro: `sem acesso: ${cod} é restrito para quem perguntou` };
      const { id: _id, ...reg } = r[0];
      ctx.bib.set(cod, { titulo: reg.titulo, tipo: reg.tipo, estado: reg.estado });
      return { ...reg, conteudo: String(reg.conteudo ?? "").slice(0, 6000) };
    },
  },
  {
    nome: "politica_financeira",
    descricao: "Texto integral da Política de Saúde Financeira da VOICE (V1 e a clarificação V1.1, vigentes). Opcional: uma seção (número ou palavra, ex.: '9' ou 'descontos').",
    parametros: obj({ secao: str("número ou palavra da seção (opcional)") }),
    async executar(a, ctx) {
      const docs = await servico("/rest/v1/documentos_canonicos?codigo=in.(POL-FIN-V1,POL-FIN-V1-1)&select=codigo,titulo,biblioteca,texto,sha256,carregado_em&order=carregado_em.desc");
      const ultimos = [...new Map(docs.map((d: any) => [d.codigo, d])).values()] as any[];
      if (!ultimos.length) return { aviso: "texto integral ainda não carregado no banco; use ler_registro_da_biblioteca BIB-0011 e BIB-0012 (resumos)" };
      const s = sem(a.secao);
      return {
        documentos: ultimos.map((d) => {
          fonte(ctx, `${d.titulo} (texto integral)`, "política vigente");
          if (!s) return { codigo: d.codigo, titulo: d.titulo, biblioteca: d.biblioteca, texto: d.texto.split("## Adoção e proveniência")[0] };
          const secoes = d.texto.split(/\n(?=## )/).filter((x: string) => { const t = sem(x.split("\n")[0]); return t.includes(s) || new RegExp(`^## ${s}\\.`).test(t); });
          return { codigo: d.codigo, titulo: d.titulo, biblioteca: d.biblioteca, secoes: secoes.length ? secoes : ["seção não encontrada; peça sem o parâmetro secao para o texto todo"] };
        }),
      };
    },
  },
  {
    nome: "plano_da_voice",
    descricao: "Itens do Plano da VOICE (metas, ações, rotinas, regras e decisões por fase), com estado (proposto/aprovado/feito). Opcional: área (setor).",
    parametros: obj({ area: str("setor (opcional): direcao, financas, vendas, marketing, operacoes, tecnologia, posvenda, pessoas, secretaria") }),
    async executar(a, ctx) {
      const area = /^[a-z]{3,12}$/.test(String(a.area ?? "")) ? String(a.area) : null;
      if (ctx.papel !== "direcao" && area && area !== ctx.papel) return { erro: "quem perguntou só vê o plano da própria área" };
      const filtro = ctx.papel !== "direcao" ? `&area=eq.${ctx.papel}` : area ? `&area=eq.${area}` : "";
      const r = await servico(`/rest/v1/plano_itens?estado=neq.cancelado${filtro}&select=codigo,area,fase,tipo,titulo,estado,alvo,indicador,prazo&order=fase,ordem&limit=80`);
      fonte(ctx, "Plano da VOICE (VEOS)", "dado");
      return { itens: r, nota: "Meta com estado 'proposto' é PROPOSTA até o fundador aprovar." };
    },
  },
  {
    nome: "parametros_financeiros",
    papeis: FIN,
    descricao: "Parâmetros do CFO: impostos (informados ou SIMULAÇÃO), canais de venda e % de comissão/RT, custo da hora, produtividade, custos fixos, saídas do mês, dívidas, ponto de equilíbrio por canal e o que falta no formulário.",
    parametros: obj({}),
    async executar(_a, ctx) {
      const par = await carregarParametros(ctx);
      const orc = await carregarOrcamentos(ctx);
      const p = par.p;
      const umAno = new Date(Date.now() - 365 * 864e5).toISOString().slice(0, 10);
      const proj = projetos(orc).filter((o: any) => o.data >= umAno && Number(o.total) > 500);
      const mix = mixPraticado(proj);
      const saidas = saidasMensais(p, par.respostas);
      const tP = par.params.tProduto, tS = par.params.tServico;
      const equilibrio = p.canais.map((c: any) => {
        const mc = tP !== null && mix.multiplicador ? margemPorReal({ tProduto: tP, tServico: tS, v: c.v, multiplicador: mix.multiplicador, mixProduto: mix.mixProduto }) : null;
        return { canal: c.nome, despesas_sobre_preco_pct: c.v, margem_por_real_pct: mc, ponto_de_equilibrio_mes: mc ? pontoEquilibrio(saidas, mc) : null };
      });
      return {
        impostos: { produto_pct: tP, servico_pct: tS, origem: par.simulado ? par.textoSimulacao : tP === null ? "LACUNA" : "informado (contador)", faturamento_12_meses: par.rb, aliquotas_2027: { produto_pct: p.tProduto2027, servico_pct: p.tServico2027 } },
        canais: p.canais.map((c: any) => ({ nome: c.nome, padrao: c.nome === p.canalPadrao, comissao_pct: c.comissao, rt_indicacao_pct: c.rt, outros_pct: c.outros, total_sobre_preco_pct: c.v })),
        mao_de_obra: { custo_hora: p.hora?.custoHora ?? null, custo_mensal_equipe: p.hora?.custoMensal ?? null, horas_vendaveis_mes: p.hora?.horasVendaveis ?? null, produtividade_pct: p.produtividade, lacunas: p.hora?.lacunas },
        compras: { perdas_pct: p.perdas, folga_cambial_pct: p.margemCambial, spread_aliexpress_pct: p.spreadAliexpress, prazo_entrega_dias: p.prazoEntrega },
        vendas: { entrada_pct: p.entradaPct, validade_proposta_dias: p.validadeDias },
        custos_fixos_mes: p.fixos, dividas: { quantidade: p.dividas, parcelas_mes: p.parcelasMes, saldo: p.saldoDividas },
        saidas_do_mes: { itens: saidas.linhas.map(([n, v]: [string, number]) => ({ item: n, valor: v })), total: saidas.total, sem_valor: saidas.semValor },
        mix_praticado_12_meses: mix, ponto_de_equilibrio_por_canal: equilibrio,
        metas: p.metas, lacunas: p.lacunas,
        o_que_falta: oQueFalta(p, par.respostas).filter((x: any) => !x.ok).map((x: any) => `${x.texto} (seção ${x.secao})`),
      };
    },
  },
  {
    nome: "buscar_orcamentos",
    papeis: FIN,
    descricao: "Lista orçamentos do Zoho Books (espelho): número, data, situação, total, cliente (código) e assunto. Filtros opcionais: texto (número, código do cliente ou palavra do assunto) e situação.",
    parametros: obj({ texto: str("número, código do cliente ou palavra do assunto (opcional)"), situacao: str("draft, sent, accepted, invoiced, declined ou expired (opcional)"), limite: { type: "integer", description: "máx. 30" } }),
    async executar(a, ctx) {
      const orc = await carregarOrcamentos(ctx);
      const t = sem(a.texto), dig = String(a.texto ?? "").replace(/\D/g, "");
      const st = String(a.situacao ?? "");
      const lista = orc.filter((o: any) => (!st || o.status === st) && (!t || (dig && o.numero.endsWith(dig.padStart(Math.min(dig.length, 6), "0"))) || sem(o.cliente).includes(t) || sem(o.assunto).includes(t)))
        .sort((x: any, y: any) => String(y.numero).localeCompare(String(x.numero)))
        .slice(0, Math.min(30, Number(a.limite) || 15));
      return { quantidade: lista.length, orcamentos: lista.map((o: any) => ({ numero: o.numero, data: o.data, validade: o.validade, situacao: o.status, total: o.total, cliente: o.cliente, assunto: o.assunto })) };
    },
  },
  {
    nome: "analisar_orcamento",
    papeis: FIN,
    descricao: "Análise oficial de UM orçamento do Zoho: MARGEM do orçamento (com nota e antes dos impostos, a mesma conta da tela Negociação ao vivo; responda com margem.frase_pronta), cada produto com custo, preço, margem e preços da Política (meta 35%, mínimo 30%, piso 25%); mão de obra (horas cobradas x calculadas pelos tempos-padrão); pontos de atenção; outras versões do mesmo cliente.",
    parametros: obj({ numero: str("número do orçamento (ex.: 966 ou EST-000966)"), rt_pct: RT_PCT, canal: str("canal de venda (opcional): 'Com RT/indicação', 'Direto' ou 'Turn key'; padrão = o do formulário") }, ["numero"]),
    async executar(a, ctx) {
      const u = await umOrcamento(ctx, a.numero);
      if ((u as any).erro) return u;
      const { o } = u as any;
      const par = await carregarParametros(ctx);
      const canal = comRt(canalDe(par.p, a.canal), a.rt_pct);
      const base = { ...par.params, v: canal.v, produtividade: par.p.produtividade, comissionamento: par.p.comissionamento, entregaHoras: par.p.entregaHoras, metrosPorPonto: par.p.metrosPorPonto };
      const an = analisarOrcamento(o, base, par.p.tempos);
      const a65 = par.p.produtividade !== null && par.p.produtividade >= 90 ? analisarOrcamento(o, { ...base, produtividade: 65 }, par.p.tempos) : null;
      const impostos = aliquotasDo(o, par.params), tP = impostos.tProduto;
      const itens = o.linhas.map((l: any, i: number) => {
        const n = l.ordem ?? i + 1;
        const c = custoDe(l);
        if (l.tipo === "service") return { linha: n, nome: l.nome, tipo: "serviço", qtd: l.qtd, unidade: l.unidade, preco: l.preco, total: l.total, custo: c, ...(c === null ? { obs: "LACUNA: serviço sem custo cadastrado" } : {}) };
        if (c === null) return { linha: n, nome: l.nome, tipo: l.tipo ?? "sem cadastro", qtd: l.qtd, preco: l.preco, total: l.total, custo: l.custo, obs: "LACUNA: sem custo real cadastrado (R$ 1,00 ou vazio)" };
        const m = tP === null ? null : margem(l.preco, c, { t: tP, v: canal.v });
        return {
          linha: n, nome: l.nome, tipo: "produto", qtd: l.qtd, unidade: l.unidade, preco: l.preco, total: l.total, custo: c, multiplicador: r2(l.preco / c),
          margem_pct: m?.pct ?? null, faixa: m ? faixa(m.pct) : "NAO RESOLVIDO",
          preco_meta_35: tP === null ? null : precoPolitica(c, { t: tP, v: canal.v, alvo: 35 }), preco_minimo_30: tP === null ? null : precoPolitica(c, { t: tP, v: canal.v, alvo: 30 }), preco_piso_25: tP === null ? null : precoPolitica(c, { t: tP, v: canal.v, alvo: 25 }),
        };
      });
      const orcs = await carregarOrcamentos(ctx);
      const versoes = orcs.filter((x: any) => x.cliente_id === o.cliente_id && x.numero !== o.numero && Math.abs(Date.parse(x.data) - Date.parse(o.data)) <= 10 * 864e5).map((x: any) => ({ numero: x.numero, data: x.data, total: x.total, assunto: x.assunto }));
      const semL11 = (() => { const ls = o.linhas.filter((l: any) => l.tipo === "goods" && Number(l.custo) > 1 && Number(l.custo) * 10 > l.preco); const v = ls.reduce((s: number, l: any) => s + l.total, 0), c = ls.reduce((s: number, l: any) => s + Number(l.custo) * l.qtd, 0); return tP === null || !v ? null : margem(v, c, { t: tP, v: canal.v })?.pct ?? null; })();
      return {
        orcamento: { numero: o.numero, data: o.data, validade: o.validade, situacao: o.status, cliente: o.cliente, assunto: o.assunto, total: o.total, desconto: o.desconto, ajuste: o.ajuste, imposto_destacado: o.imposto, tem_condicao_de_pagamento: o.condicao_pagamento },
        margem: margemParaResposta(o, base, par, a),
        premissas: premissas(par, canal, o),
        produtos: { venda: an.produtos.venda, custo: an.produtos.custo, venda_sem_custo: an.produtos.semCusto, multiplicador_medio: an.produtos.multiplicador, margem: an.produtos.mc, preco_meta_do_bloco_35: an.produtos.precoMeta, margem_sem_itens_acima_de_10x_custo_pct: semL11 },
        mao_de_obra: { leitura_das_horas: leituraHoras(an, a65, par.p.produtividade), valor: an.mo.valor, horas_cobradas: an.mo.horasCobradas, valor_por_hora: an.mo.porHora, horas_padrao_execucao: an.mo.horasPadrao, horas_calculadas: an.mo.horasReais, horas_calculadas_com_65pct: a65?.mo.horasReais ?? null, diferenca_horas: an.mo.diferencaHoras, custo: an.mo.custo, venda_sem_custo_cadastrado: an.mo.semCusto, preco_hora_meta_35: an.mo.precoHoraMeta, por_grupo: horasPorGrupo(a65 ?? an, o), premissas: an.mo.premissas, sem_tempo_no_catalogo: an.mo.faltam },
        conferencia_politica: conferenciaPolitica(an),
        pontos_de_atencao: an.pontos, itens, outras_versoes_do_cliente: versoes,
      };
    },
  },
  {
    nome: "simular_correcao_orcamento",
    papeis: FIN,
    descricao: "Refaz um orçamento pela Política: cada produto abaixo do alvo sobe para o preço do alvo (35% ou 30%), com o custo mais confiável (compra confirmada no catálogo do VEOS com o dólar de hoje; senão o custo do Zoho); itens sem custo e mão de obra ficam como estão. Devolve linhas que mudam, novo total, margem antes e depois (use frase_pronta), descontos possíveis pela alçada e condição de pagamento.",
    parametros: obj({ numero: str("número do orçamento"), alvo: { type: "integer", description: "35 (meta, padrão) ou 30 (mínimo)" }, rt_pct: RT_PCT, canal: str("canal de venda (opcional)") }, ["numero"]),
    async executar(a, ctx) {
      const u = await umOrcamento(ctx, a.numero);
      if ((u as any).erro) return u;
      const { o } = u as any;
      const par = await carregarParametros(ctx);
      const tP = par.params.tProduto;
      if (tP === null) return { erro: "LACUNA: sem alíquota (nem simulação) não há preço pela Política" };
      const canal = comRt(canalDe(par.p, a.canal), a.rt_pct);
      const alvo = Number(a.alvo) === 30 ? 30 : 35;
      const ids = [...new Set(o.linhas.filter((l: any) => l.tipo === "goods").map((l: any) => l.item_id).filter((x: string) => /^\d{1,40}$/.test(x)))] as string[];
      const cat = await custosDoCatalogo(ctx, ids, par);
      const custos: any[] = [];
      for (const [i, l] of o.linhas.entries()) {
        const c0 = l.tipo === "goods" ? cat.get(l.item_id) : null;
        if (c0) custos.push({ linha: l.ordem ?? i + 1, nome: l.nome, custo_zoho: Number(l.custo) > 1 ? Number(l.custo) : null, custo_usado: c0.usar ?? (Number(l.custo) > 1 ? Number(l.custo) : null), motivo: c0.motivo, vinculos: c0.vinculos });
      }
      // mesma conta da tela Diagnostico (domain/correcao_orcamento.js), com o custo mais confiavel
      const cor = corrigirOrcamento(o, { t: tP, v: canal.v, alvo, custos: new Map([...cat].filter(([, x]) => x.usar !== null).map(([id, x]) => [id, x.usar])) });
      const novas = o.linhas.map((l: any, i: number) => {
        const c = cor.linhas[i];
        const obs = c.situacao === "sem_custo" ? "sem custo: mantido (LACUNA)" : c.situacao === "ok" ? "já no alvo ou acima: mantido" : c.situacao === "servico" ? "mão de obra mantida" : undefined;
        return c.situacao === "abaixo" ? { ...l, custo: c.custo, de: l.preco, preco: c.novo_preco, total: c.novo_total, mudou: true } : { ...l, custo: c.custo ?? l.custo, obs };
      });
      const total = r2(novas.reduce((s: number, l: any) => s + l.total, 0));
      const o2 = { ...o, status: "draft", total, imposto: 0, condicao_pagamento: true, linhas: novas }; // refeito = em aberto: imposto do faturamento previsto
      const base = { ...par.params, v: canal.v, produtividade: par.p.produtividade, comissionamento: par.p.comissionamento, entregaHoras: par.p.entregaHoras, metrosPorPonto: par.p.metrosPorPonto };
      const an = analisarOrcamento(o2, base, par.p.tempos);
      const descontos = [2, 5].map((d) => {
        const ls = novas.map((l: any) => ({ ...l, preco: l.preco * (1 - d / 100), total: l.total * (1 - d / 100) }));
        const od = { ...o2, total: r2(total * (1 - d / 100)), linhas: ls };
        const x = analisarOrcamento(od, base, par.p.tempos);
        const mc = x.mcTotal?.pct ?? null;
        const alcada = mc !== null && mc < 30 ? "direção (margem abaixo de 30%)" : d <= 2 && mc !== null && mc >= 32 ? "autonomia comercial (até 2% com margem ≥ 32%)" : d <= 5 ? "autorização da direção, registrada" : "excepcional: nova análise integral";
        return { desconto_pct: d, total: od.total, margem_com_nota_pct: x.margem?.com_nota_pct ?? null, mc_politica_pct: mc, margem_produtos_pct: x.produtos.mc?.pct ?? null, alcada_politica_secao_9: alcada };
      });
      const custoMaterial = r2(novas.filter((l: any) => l.tipo === "goods" && Number(l.custo) > 1).reduce((s: number, l: any) => s + Number(l.custo) * l.qtd, 0));
      const p50 = r2(total * 0.5), p40 = r2(total * 0.4);
      const dolar = await memo(ctx, "ptax:hoje", () => serieDolar(null));
      const ptax = dolar.serie.length ? dolar.serie[dolar.serie.length - 1] : null;
      fonte(ctx, "Política de Saúde Financeira V1 (BIB-0011): preço pela margem de contribuição, alçada de desconto e recebimento por fase", "política vigente");
      return {
        numero: o.numero, alvo_pct: alvo, premissas: premissas(par, canal),
        custos_usados: custos,
        mudam: novas.filter((l: any) => l.mudou).map((l: any) => ({ nome: l.nome, qtd: l.qtd, unidade: l.unidade, de: l.de, para: l.preco, total_linha: l.total, custo: l.custo })),
        mantidos: novas.filter((l: any) => !l.mudou).map((l: any) => ({ nome: l.nome, qtd: l.qtd, preco: l.preco, total_linha: l.total, obs: l.obs ?? (l.tipo === "service" ? "mão de obra mantida" : "") })),
        total_antes: o.total, total_novo: total, diferenca: r2(total - o.total), diferenca_pct: r1((total / o.total - 1) * 100),
        produtos: { venda: an.produtos.venda, margem: an.produtos.mc }, mao_de_obra: an.mo.valor,
        margem_antes_da_correcao: margemParaResposta({ ...o, status: "draft" }, base, par, a), margem_depois_da_correcao: margemParaResposta(o2, base, par, a), conferencia_politica: conferenciaPolitica(an),
        descontos, custo_do_material: custoMaterial,
        pagamento_referencia_politica_secao_10: { assinatura_50: p50, antes_da_instalacao_40: p40, entrega_tecnica_10: r2(total - p50 - p40), rt_e_comissao_na_assinatura: r2((total * (canal.rt + canal.comissao)) / 100), cobre_material_rt_e_comissao: p50 >= custoMaterial + (total * (canal.rt + canal.comissao)) / 100 },
        condicao_sugerida_proposta_bib_0090: condicaoSugerida({ custoProdutos: custoMaterial, total, entradaMinima: par.p.entradaPct ?? 40, validadeDias: par.p.validadeDias ?? 7, ptax, pagoNaAssinatura: (par.p.quandoPagaRt ?? "assinatura") === "assinatura" ? r2((total * (canal.rt + canal.comissao)) / 100) : 0 }),
        nota: "Rascunho para o fundador revisar: nada foi criado nem alterado no Zoho.",
      };
    },
  },
  {
    nome: "qualidade_dos_orcamentos",
    papeis: FIN,
    descricao: "Base de preços: qualidade de TODOS os orçamentos do Zoho (rascunhos, enviados e aceitos; versões do mesmo cliente contam uma vez). Os orçamentos antigos não viram pedido (decisão de 06/10/2026): servem para saber se o preço estava certo. Devolve a margem com nota média, % abaixo da margem da Política, itens não aprovados, multiplicador médio, horas cobradas x calculadas, sem condição e sem imposto, e os 10 piores.",
    parametros: obj({ desde: str("data inicial AAAA-MM-DD (opcional)"), ate: str("data final AAAA-MM-DD (opcional)"), situacao: str("draft, sent, accepted ou invoiced (opcional)") }),
    async executar(a, ctx) {
      const [par, orc] = await Promise.all([carregarParametros(ctx), carregarOrcamentos(ctx)]);
      const base = { ...par.params, produtividade: par.p.produtividade, comissionamento: par.p.comissionamento, entregaHoras: par.p.entregaHoras, metrosPorPonto: par.p.metrosPorPonto };
      const d = (v: unknown) => (/^\d{4}-\d{2}-\d{2}$/.test(String(v ?? "")) ? String(v) : null);
      const r = qualidadeDaBase(orc, base, par.p.tempos, { desde: d(a.desde), ate: d(a.ate), situacoes: /^[a-z]{4,9}$/.test(String(a.situacao ?? "")) ? [String(a.situacao)] : null });
      return { ...r, linhas: undefined, quantidade_de_linhas: r.linhas.length, impostos: par.simulado ? par.textoSimulacao : "informados" };
    },
  },
  {
    nome: "preco_pela_politica",
    papeis: FIN,
    descricao: "Preço de venda para um custo nas faixas da Política (meta 35%, mínimo 30%, piso 25%), com imposto, provisão de 2% e comissão/RT do canal. Fórmula oficial: P = C / [(1 − t)(1 − 2% − alvo) − v].",
    parametros: obj({ custo: num("custo unitário em reais"), tipo: str("produto ou servico", { enum: ["produto", "servico"] }), canal: str("canal de venda (opcional)") }, ["custo", "tipo"]),
    async executar(a, ctx) {
      const par = await carregarParametros(ctx);
      const canal = canalDe(par.p, a.canal);
      const t = a.tipo === "servico" ? par.params.tServico : par.params.tProduto;
      const c = Number(a.custo);
      if (!(c > 0)) throw new Error("custo precisa ser maior que zero");
      if (t === null) return { erro: "LACUNA: alíquota não informada" };
      return { custo: c, imposto_pct: t, despesas_canal_pct: canal.v, canal: canal.nome, origem_imposto: premissas(par, canal).origem_imposto, meta_35: precoPolitica(c, { t, v: canal.v, alvo: 35 }), minimo_30: precoPolitica(c, { t, v: canal.v, alvo: 30 }), piso_25: precoPolitica(c, { t, v: canal.v, alvo: 25 }) };
    },
  },
  {
    nome: "margem_de_um_preco",
    papeis: FIN,
    descricao: "Margem de contribuição (fórmula oficial da Política) de um preço já praticado, com a faixa (VERDE, ACEITÁVEL, ATENÇÃO, NÃO APROVADO).",
    parametros: obj({ preco: num("preço de venda unitário"), custo: num("custo unitário"), tipo: str("produto ou servico", { enum: ["produto", "servico"] }), canal: str("canal (opcional)") }, ["preco", "custo", "tipo"]),
    async executar(a, ctx) {
      const par = await carregarParametros(ctx);
      const canal = canalDe(par.p, a.canal);
      const t = a.tipo === "servico" ? par.params.tServico : par.params.tProduto;
      if (t === null) return { erro: "LACUNA: alíquota não informada" };
      const m = margem(Number(a.preco), Number(a.custo), { t, v: canal.v });
      return { ...m, faixa: m ? faixa(m.pct) : null, imposto_pct: t, despesas_canal_pct: canal.v, canal: canal.nome };
    },
  },
  {
    nome: "diagnostico_dos_orcamentos",
    papeis: FIN,
    descricao: "Diagnóstico da carteira de orçamentos aceitos do Zoho contra a Política: total vendido, descontos, acima da alçada, mão de obra dada no desconto, sinais mais frequentes e margem de contribuição da Política por orçamento (para a margem de um orçamento, use analisar_orcamento).",
    parametros: obj({}),
    async executar(_a, ctx) {
      const [par, orc] = await Promise.all([carregarParametros(ctx), carregarOrcamentos(ctx)]);
      const r = resumir(orc, par.params);
      return {
        quantidade: r.quantidade, total: r.total, bruto: r.bruto, desconto: r.desconto, desconto_pct: r.descPct, acima_da_alcada_5pct: r.acimaAlcada, mao_de_obra_dada: r.maoDeObraDada, conversao_pct: r.conversaoPct, situacoes: r.status, margens_completas: r.margensCompletas,
        sinais: r.sinais, impostos: par.simulado ? (par.adotada ? "ADOTADA pelo fundador (confirmar com o contador)" : "SIMULAÇÃO") : "informados",
        aceitos: r.aceitos.slice(0, 50).map((x: any) => ({ numero: x.numero, data: x.data, cliente: x.cliente, total: x.total, desconto_pct: x.descPct, margem_bruta_produtos_pct: x.margemBensPct, mc_politica_pct: x.margem?.pct ?? null, faixa: x.faixa, completa: x.margemCompleta, sinais: x.sinais })),
      };
    },
  },
  {
    nome: "numeros_que_faltam",
    papeis: [...COM, "operacoes"],
    descricao: "Quais números do painel o dono ainda não informou (meta, custos fixos, saldo, recebido por venda, negócios no funil, impostos), para que cada um serve, qual diretor cuida e onde digitar. Não traz valores. Use quando perguntarem o que falta, ou antes de concluir sobre o resultado.",
    parametros: obj({}),
    async executar(_a, ctx) {
      const umAno = new Date(Date.now() - 365 * 864e5).toISOString().slice(0, 10);
      const [par, orc, contas, regs, robos] = await Promise.all([carregarParametros(ctx), carregarOrcamentos(ctx), contasComSaldo(), rpc("cadencia_candidatos", { p_setor: "vendas", p_desde: "2000-01-01" }), idsTeste()]);
      const pedidos = await servico(`/rest/v1/pedidos?estado=neq.cancelado${robos.length ? `&criado_por=not.in.(${robos.join(",")})` : ""}&select=orcamento_numero&limit=5000`);
      const comPedido = new Set(pedidos.map((x: any) => x.orcamento_numero)), informado = par.respostas.pedidos?.dados?.por_orcamento ?? {};
      const vazio = (v: unknown) => v === undefined || v === null || v === "";
      const semInformar = orc.filter((o: any) => ["accepted", "invoiced"].includes(o.status) && o.data >= umAno && !comPedido.has(o.numero) && vazio(informado[o.numero]?.recebido) && vazio(informado[o.numero]?.a_receber)).length;
      const finais = ["convertido", "desqualificado", "ganha", "perdida", "aceita", "recusada", "encerrado"];
      const faltas = faltasDoPainel({
        p: par.p, impostoSimulado: par.simulado && !par.adotada, saldo: contas.some((k: any) => k.ativa && k.saldo_hoje !== null) ? 0 : null,
        semInformar, negocios: (regs ?? []).filter((x: any) => x.tipo === "oportunidade" && !finais.includes(x.estado)).length,
      } as any);
      fonte(ctx, "O que falta no painel do VEOS", "dado");
      return {
        faltam: faltas.map((f: any) => ({ numero: f.nome, para_que_serve: f.serve, quem_cuida: (DIRETORES as any)[f.diretor], botao: f.digite, ...(f.id === "recebimentos" ? { vendas_sem_informar: semInformar } : {}) })),
        onde_digitar: "Primeira tela do VEOS: tocar no traço vermelho com esse nome, digitar e salvar. O painel se atualiza na hora.",
        nao_conferido_aqui: ["Quem indicou cada venda: aparece em Comercial, no painel"],
        regra: "Peça um número por vez, o que mais ajuda primeiro. Só o dono informa: nunca invente nem grave por ele.",
      };
    },
  },
  {
    nome: "previsao_de_caixa",
    papeis: FIN,
    descricao: "Previsão de caixa do VEOS (entradas de parcelas − saídas de compras e contas) de 2 meses atrás a 6 à frente, por mês, com o que já foi recebido/pago.",
    parametros: obj({}),
    async executar(_a, ctx) {
      const hoje = new Date(Date.now() - 3 * 3600_000); // mes do Brasil
      const de = new Date(Date.UTC(hoje.getUTCFullYear(), hoje.getUTCMonth() - 2, 1)).toISOString().slice(0, 10);
      const ate = new Date(Date.UTC(hoje.getUTCFullYear(), hoje.getUTCMonth() + 6, 1)).toISOString().slice(0, 10);
      const r = await rpc("caixa_previsao", { p_de: de, p_ate: ate });
      fonte(ctx, "Previsão de caixa do VEOS (parcelas, compras e contas a pagar)", "dado");
      return { ...r, mes_atual: hoje.toISOString().slice(0, 7), aviso: "Sem saldo bancário inicial importado: a previsão mostra fluxo, não saldo (LACUNA)." };
    },
  },
  {
    nome: "painel_executivo",
    papeis: FIN,
    descricao: "Resultado da empresa nos últimos 12 meses, num ANO (ex.: 2025, 'passado') ou num intervalo: vendas (quantidade, total, ticket médio), margem bruta estimada por mês, orçamentos por situação, conversão, faturado, caixa, comparação com um ano antes e o que não existe (lacunas). Use resumo.frase.",
    parametros: obj({ ano: str("ano, ex.: 2025; ou 'passado' / 'atual' (opcional)"), de: str("início AAAA-MM-DD (opcional)"), ate: str("fim AAAA-MM-DD (opcional)") }),
    async executar(a, ctx) {
      const r = await painelDoPeriodo(a as any);
      fonte(ctx, "Painel executivo do VEOS", "dado");
      const cortar = (v: any): any => Array.isArray(v) ? v.slice(0, 24).map(cortar) : v && typeof v === "object" ? Object.fromEntries(Object.entries(v).filter(([k]) => !/cliente|contato|email|telefone|nome_cliente/i.test(k)).map(([k, x]) => [k, cortar(x)])) : v;
      return cortar(r);
    },
  },
  {
    nome: "custo_real_do_produto",
    papeis: FIN,
    descricao: "Custo real de um produto do catálogo do VEOS (compras de origem, fator de importação medido, variação do dólar desde a compra, custo no Brasil hoje) e o preço pela Política; vínculos com itens do Zoho.",
    parametros: obj({ busca: str("nome, marca, modelo ou código PRD-0000") }, ["busca"]),
    async executar(a, ctx) {
      const q = String(a.busca ?? "").replace(/[^\p{L}\p{N} .-]/gu, " ").trim().slice(0, 60);
      if (q.length < 2) throw new Error("busca muito curta");
      const termo = encodeURIComponent(`*${q.replace(/\s+/g, "*")}*`);
      // produto cadastrado por robo de teste nao aparece para quem usa de verdade (a mesma regra de GET /produtos)
      const robos = await idsTeste();
      const soReal = robos.length && !robos.includes(ctx.usuario) ? `&and=(or(criado_por.is.null,criado_por.not.in.(${robos.join(",")})))` : "";
      const prods = await servico(`/rest/v1/produtos?situacao=in.(ativo,revisar)&or=(nome.ilike.${termo},codigo.ilike.${termo},modelo.ilike.${termo},marca.ilike.${termo})${soReal}&select=id,codigo,nome,marca,modelo,custo_ultimo,custo_data,preco_venda&limit=5`);
      if (!prods.length) return { aviso: "nenhum produto do catálogo do VEOS com esse termo" };
      const vinc = await servico(`/rest/v1/produto_vinculos_zoho?produto_id=in.(${prods.map((p: any) => p.id).join(",")})&select=produto_id,zoho_item_id,relacao,situacao`);
      const ids = [...new Set(vinc.map((v: any) => v.zoho_item_id))] as string[];
      const par = await carregarParametros(ctx);
      const cat = await custosDoCatalogo(ctx, ids, par);
      const zoho = ids.length ? await servico(`/rest/v1/zoho_registros?produto=eq.books&modulo=eq.items&zoho_id=in.(${ids.join(",")})&select=zoho_id,nome,custo:dados->>purchase_rate,preco:dados->>rate`) : [];
      const canal = canalDe(par.p, null);
      return {
        produtos: prods.map((p: any) => {
          const meus = vinc.filter((v: any) => v.produto_id === p.id);
          const det = meus.map((v: any) => (cat.get(v.zoho_item_id)?.vinculos ?? []).find((x: any) => x.produto === p.codigo)).find(Boolean) ?? null;
          const custoHoje = det?.custo_no_brasil_hoje ?? null;
          return {
            codigo: p.codigo, nome: p.nome, marca: p.marca, modelo: p.modelo, preco_pago_ultimo: p.custo_ultimo, data: p.custo_data, preco_venda_definido: p.preco_venda,
            custo_no_brasil_hoje: custoHoje, detalhe: det,
            preco_meta_35: custoHoje && par.params.tProduto !== null ? precoPolitica(custoHoje, { t: par.params.tProduto, v: canal.v, alvo: 35 }) : null, canal: canal.nome,
            itens_zoho: meus.map((v: any) => ({ ...v, ...(zoho.find((z: any) => z.zoho_id === v.zoho_item_id) ?? {}) })),
          };
        }),
      };
    },
  },
  {
    nome: "pedidos_e_recebiveis",
    papeis: FIN,
    descricao: "Pedidos do VEOS (orçamentos aceitos que viraram pedido): situação, valor, parcelas recebidas/abertas/atrasadas, exposição de caixa pela Política V1.1 e margem orçada x realizada. Opcional: número do pedido para o detalhe.",
    parametros: obj({ numero: str("número do pedido PED-00001 (opcional)"), situacao: str("rascunho, confirmado, entregue, faturado, concluido (opcional)") }),
    async executar(a, ctx) {
      const num = String(a.numero ?? "").toUpperCase().replace(/[^A-Z0-9-]/g, "");
      const est = /^[a-z]{5,10}$/.test(String(a.situacao ?? "")) ? `&estado=eq.${a.situacao}` : "&estado=neq.cancelado";
      const filtro = num ? `&numero=eq.${num}` : est;
      const peds = await servico(`/rest/v1/pedidos?select=id,numero,orcamento_numero,cliente_zoho_id,estado,valor_total,custo_total,criado_em,confirmado_em,entregue_em,faturado_em${filtro}&order=criado_em.desc&limit=${num ? 1 : 30}`);
      fonte(ctx, "Pedidos, parcelas e contas do VEOS (fluxo vivo)", "dado");
      if (!peds.length) return { aviso: num ? `pedido ${num} não existe` : "nenhum pedido no VEOS: os orçamentos aceitos ainda não viraram pedido (Operação → Pedidos)" };
      const ids = peds.map((p: any) => p.id).join(",");
      const parcelas = await servico(`/rest/v1/parcelas?pedido_id=in.(${ids})&select=pedido_id,numero,vencimento,valor,estado,recebido_em,valor_recebido&order=vencimento`);
      const hoje = hojeSP();
      const lista = [];
      for (const p of peds) {
        const ps = parcelas.filter((x: any) => x.pedido_id === p.id);
        const item: Record<string, unknown> = {
          numero: p.numero, orcamento: p.orcamento_numero, situacao: p.estado, valor_total: Number(p.valor_total), custo_orcado: p.custo_total === null ? null : Number(p.custo_total),
          recebido: r2(ps.filter((x: any) => x.estado === "recebida").reduce((s: number, x: any) => s + Number(x.valor_recebido ?? x.valor), 0)),
          a_receber: r2(ps.filter((x: any) => x.estado === "aberta").reduce((s: number, x: any) => s + Number(x.valor), 0)),
          atrasado: r2(ps.filter((x: any) => x.estado === "aberta" && x.vencimento < hoje).reduce((s: number, x: any) => s + Number(x.valor), 0)),
          parcelas: ps.map((x: any) => ({ numero: x.numero, vencimento: x.vencimento, valor: Number(x.valor), situacao: x.estado, recebido_em: x.recebido_em })),
        };
        if (num || peds.length <= 10) item.caixa_politica_v1_1 = await caixaPedido(p.id, p.valor_total);
        if (num) item.margem = await rpc("pedido_margem", { p_pedido: p.id });
        lista.push(item);
      }
      return { pedidos: lista };
    },
  },
  {
    nome: "caixa_e_contas",
    papeis: FIN,
    descricao: "Contas bancárias da empresa com o saldo de hoje (pelo extrato importado ou saldo informado), data da âncora do saldo, último extrato importado e lançamentos sem categoria.",
    parametros: obj({}),
    async executar(_a, ctx) {
      const contas = await contasComSaldo();
      fonte(ctx, "Extrato bancário importado no VEOS (Caixa e extrato)", "dado");
      const ativas = contas.filter((k: any) => k.ativa);
      return {
        hoje: hojeSP(), contas: ativas.map((k: any) => ({ nome: k.nome, tipo: k.tipo, saldo_hoje: k.saldo_hoje, ancora: k.ancora_em ? `${k.ancora_origem} em ${k.ancora_em}` : "LACUNA: sem saldo", ultimo_extrato_ate: k.ultimo_extrato?.periodo_ate ?? null, sem_categoria: k.sem_categoria })),
        saldo_total_com_saldo: ativas.some((k: any) => k.saldo_hoje !== null) ? r2(ativas.filter((k: any) => k.saldo_hoje !== null).reduce((s: number, k: any) => s + Number(k.saldo_hoje), 0)) : null,
        aviso: ativas.length ? null : "LACUNA: nenhuma conta bancária cadastrada no VEOS (Ferramentas do CFO → Caixa e extrato).",
      };
    },
  },
  {
    nome: "fluxo_13_semanas",
    papeis: FIN,
    descricao: "Fluxo de caixa de 13 semanas: saldo real de hoje + parcelas a receber − contas a pagar (inclusive recorrentes) − imposto estimado; menor saldo, necessidade de caixa em 30/60/90 dias, reserva da Política (3 meses de fixos) e alertas.",
    parametros: obj({ semanas: { type: "integer", description: "4 a 26 (padrão 13)" } }),
    async executar(a, ctx) {
      const d = await dadosSemanas(Number(a.semanas) || 13);
      const res = reserva({ recorrentes: d.recorrentes, fixosFormulario: d.impostos?.fixos_formulario ?? null, retirada: d.impostos?.retirada_formulario ?? null });
      const f = projetar({ hoje: d.hoje, semanas: d.semanas, saldos: d.saldos, parcelas: d.parcelas, contas: d.contas, impostos: d.impostos, entradasRealizadasMes: d.entradas_realizadas_mes, reservaMeta: res.meta });
      fonte(ctx, "Fluxo de 13 semanas do VEOS (extrato, parcelas, contas a pagar e recorrentes)", "dado");
      if (/^(SIMULA|ADOTADA)/.test(String(d.impostos?.origem ?? ""))) fonte(ctx, String(d.impostos.origem).slice(0, 190), "imposto");
      return { hoje: d.hoje, saldo_hoje: f.saldoHoje, contas_sem_saldo: f.semSaldo, reserva_politica: res, menor_saldo: f.menorSaldo, necessidade_de_caixa: f.necessidade, atrasadas: f.atrasadas, impostos: { aliquota: f.impostos.aliquota, origem: f.impostos.origem, provisoes: f.impostos.provisoes },
        semanas: f.semanas.map((s: any) => ({ semana: s.n, de: s.inicio, ate: s.fim, entradas: s.entradas, saidas: s.saidas, impostos: s.impostos, saldo_final: s.saldo_final, principais: s.itens.slice(0, 5).map((i: any) => `${i.data} ${i.descricao} ${i.valor}`) })), alertas: f.alertas };
    },
  },
  {
    nome: "fechamento_do_mes",
    papeis: FIN,
    descricao: "DRE gerencial de um mês pelo extrato classificado no plano de contas: receita, deduções, receita líquida, margem de contribuição, despesas fixas, resultado operacional, retirada, financeiro, resultado de caixa; pendências de classificação e conferência com o saldo.",
    parametros: obj({ mes: str("mês AAAA-MM (padrão: mês atual)") }),
    async executar(a, ctx) {
      const mes = /^\d{4}-\d{2}$/.test(String(a.mes ?? "")) ? String(a.mes) : hojeSP().slice(0, 7);
      const d = await dadosFechamento(mes);
      if (!d.movimentos.length) {
        return { mes, lacuna: "Nenhum lançamento de extrato no mês: sem extrato importado não há DRE pelo caixa (Ferramentas do CFO → Caixa e extrato).", faturado_nf: r2((d.notas ?? []).reduce((s: number, n: any) => s + Number(n.valor), 0)), recorrentes_do_mes: r2((d.contas_competencia ?? []).reduce((s: number, k: any) => s + Number(k.valor), 0)) };
      }
      const soma = (l: any[]) => (l ?? []).filter((s) => s.saldo !== null).reduce((t: number, s: any) => t + Number(s.saldo), 0);
      const tem = (l: any[]) => (l ?? []).some((s) => s.saldo !== null);
      const r = dre({ movimentos: d.movimentos, plano: d.plano, impostos: d.impostos, saldoInicio: tem(d.saldo_inicio) ? soma(d.saldo_inicio) : null, saldoFim: tem(d.saldo_fim) ? soma(d.saldo_fim) : null, semExtrato: d.sem_extrato });
      fonte(ctx, `Fechamento do mês ${mes} (extrato classificado no plano de contas)`, "dado");
      return { mes, linhas: r.linhas.map((l: any) => ({ linha: l.nome, valor: l.valor, pct_receita_liquida: l.pct ?? null })), indicadores: r.indicadores, por_categoria: r.categorias, pendentes: r.pendentes, imposto: r.imposto, conferencia: r.conferencia, completo: r.completo, avisos: r.avisos,
        faturado_nf: r2((d.notas ?? []).reduce((s: number, n: any) => s + Number(n.valor), 0)), recorrentes_do_mes: r2((d.contas_competencia ?? []).reduce((s: number, k: any) => s + Number(k.valor), 0)) };
    },
  },
  {
    nome: "indicadores_da_politica",
    papeis: FIN,
    descricao: "Indicadores da Política de Saúde Financeira (sec.13) e reserva (sec.12): vendido, recebido, receita líquida, margem de contribuição consolidada, margem operacional, ticket médio, contas a receber e a pagar com aging, prazo médio de recebimento, inadimplência, exposição, necessidade de caixa, concentração por cliente, % abaixo da margem mínima e reserva em meses — cada um com fórmula, meta da Política e LACUNA quando falta dado.",
    parametros: obj({}),
    async executar(_a, ctx) {
      const [d, s, par, orc] = await Promise.all([dadosIndicadores(), dadosSemanas(13), carregarParametros(ctx), carregarOrcamentos(ctx)]);
      const fluxo = projetar({ hoje: s.hoje, saldos: s.saldos, parcelas: s.parcelas, contas: s.contas, impostos: s.impostos, entradasRealizadasMes: s.entradas_realizadas_mes });
      const umAno = new Date(Date.now() - 365 * 864e5).toISOString().slice(0, 10);
      const diagnostico = resumir(orc.filter((o: any) => o.data >= umAno), par.params);
      const r = indicadores(d, { fluxo, diagnostico });
      fonte(ctx, "Indicadores da Política no VEOS (extrato, pedidos, contas, Zoho)", "dado");
      return { indicadores: r.indicadores.map((i: any) => ({ nome: i.nome, valor: i.valor, unidade: i.unidade, meta: i.meta, situacao: i.situacao, lacuna: i.lacuna ?? null, formula: i.formula, detalhe: i.detalhe ?? null, nota: i.nota ?? null })), meses: r.meses, reserva: r.reserva, tem_extrato: r.temExtrato };
    },
  },
  // ---------------------------------------------------------------- comercial (CSO e CMO)
  {
    nome: "base_comercial",
    papeis: COM, setores: SETORES_COM,
    descricao: "Base real de orçamentos do Zoho lida pelo comercial: ganhos, perdidos e sem decisão, ticket médio dos ganhos, mediana, taxa de ganho sobre decididos, resultado por segmento (especificadores, construtoras, corporativo, cliente final), especificadores e principais clientes pelo CÓDIGO, concentração e cadastros duplicados. Segmento automático pelo nome do cliente (conferir).",
    parametros: obj({ desde: str("Data inicial AAAA-MM-DD (opcional; sem data = toda a base)") }),
    async executar(a, ctx) {
      const b = await memo(ctx, "base_comercial", async () => {
        const est = await servico("/rest/v1/zoho_registros?produto=eq.books&modulo=eq.estimates&excluido=is.false&select=numero:dados->>estimate_number,data:dados->>date,status:dados->>status,cliente:dados->>customer_name,contato:dados->>contact_number,cid:dados->>customer_id,total:dados->>total&limit=5000");
        return est.map((e: any) => ({ ...e, total: Number(e.total) || 0, codigo: e.contato || (e.cid ? `cliente-${String(e.cid).slice(-5)}` : "cliente") }));
      });
      const r = baseComercial(b, { desde: /^\d{4}-\d{2}-\d{2}$/.test(String(a.desde ?? "")) ? a.desde : null });
      fonte(ctx, "Espelho do Zoho Books no VEOS (orçamentos)", "dado");
      const cli = (c: any) => ({ codigo: c.codigo, segmento: c.segmento, orcamentos: c.orcamentos, ganhos: c.ganhos, perdidos: c.perdidos, sem_decisao: c.abertos, orcado: c.orcado, ganho: c.ganho, ultimo: c.ultimo });
      return {
        orcamentos: r.orcamentos, clientes: r.clientes, ganhos: r.ganhos, perdidos: r.perdidos, sem_decisao: r.abertos, pct_sem_decisao: r.pct_abertos,
        ticket_medio_ganhos: r.ticket_ganho, mediana_orcamentos: r.mediana_orcamento, taxa_ganho_sobre_decididos: r.taxa_ganho_decididos,
        aviso_taxa: "Taxa sobre decididos não é taxa de fechamento real enquanto houver orçamentos sem decisão no Zoho.",
        por_segmento: r.por_segmento.map((s: any) => ({ segmento: s.segmento, nome: s.nome, clientes: s.clientes, orcamentos: s.orcamentos, ganhos: s.ganhos, perdidos: s.perdidos, sem_decisao: s.abertos, orcado: s.orcado, ganho: s.ganho, ticket_ganho: s.ticket_ganho, taxa_ganho_decididos: s.taxa_ganho_decididos })),
        especificadores: r.especificadores.slice(0, 15).map(cli), principais_clientes: r.clientes_lista.slice(0, 15).map(cli),
        concentracao: r.concentracao ? { codigo: r.clientes_lista[0]?.codigo, orcamentos: r.concentracao.orcamentos, pct: r.concentracao.pct } : null,
        cadastros_duplicados: r.duplicados.length,
        segmento: "automático pelo nome do cliente (conferir na aba Base de clientes do setor comercial)",
      };
    },
  },
  {
    nome: "funil_comercial",
    papeis: COM, setores: SETORES_COM,
    descricao: "Funil do setor Comercial no VEOS (só registros de pessoas reais): leads, oportunidades, propostas e parceiros por etapa, origem dos leads, dias parado na etapa, registros em cadência de follow-up e toques abertos/atrasados. Sem nomes nem contatos.",
    parametros: obj({}),
    async executar(_a, ctx) {
      const hoje = hojeSP();
      const [regs, toques] = await Promise.all([
        rpc("cadencia_candidatos", { p_setor: "vendas", p_desde: "2000-01-01" }),
        servico("/rest/v1/tarefas?origem=like.cadencia:*&estado=eq.aberta&select=registro_id,prazo&limit=5000"),
      ]);
      fonte(ctx, "Registros do setor Comercial no VEOS", "dado");
      if (!regs.length) return { lacuna: "Nenhum registro real no CRM do VEOS: o funil ainda não é medido. Implantação COM-B1: registrar todo contato novo como lead, com a origem.", registros: 0 };
      const porTipo: Record<string, Record<string, number>> = {}, origens: Record<string, number> = {};
      const lista = regs.map((r: any) => {
        (porTipo[r.tipo] ??= {})[r.estado] = (porTipo[r.tipo][r.estado] ?? 0) + 1;
        if (r.tipo === "lead") origens[r.dados?.origem ?? "sem_origem"] = (origens[r.dados?.origem ?? "sem_origem"] ?? 0) + 1;
        const dias = Math.floor((Date.now() - Date.parse(r.desde)) / 86_400_000);
        return { ref: String(r.id).slice(0, 8), tipo: r.tipo, estado: r.estado, dias_na_etapa: dias, origem: r.dados?.origem ?? null, cadencia: cadenciaDoRegistro(r)?.id ?? null };
      });
      const finais = ["convertido", "desqualificado", "ganha", "perdida", "aceita", "recusada", "encerrado"];
      return {
        registros: regs.length, por_tipo_e_etapa: porTipo, origem_dos_leads: origens,
        parados_mais_de_14_dias: lista.filter((x: any) => x.dias_na_etapa > 14 && !finais.includes(x.estado)).length,
        em_cadencia: lista.filter((x: any) => x.cadencia).length, toques_abertos: toques.length, toques_atrasados: toques.filter((t: any) => t.prazo && t.prazo < hoje).length,
        registros_lista: lista.slice(0, 60),
      };
    },
  },
  {
    nome: "canais_e_cadencias",
    papeis: COM, setores: SETORES_COM,
    descricao: "Canais de aquisição da VOICE (dono, oferta de entrada, como medir, o que a IA faz, ferramenta gratuita, cuidado legal) e as cadências de follow-up (gatilho, papel e toques por dia e canal). Envio de mensagem é sempre humano.",
    parametros: obj({ canal: str("Filtrar por um canal (opcional), ex.: especificadores, construtoras, inbound, reativacao") }),
    async executar(a, ctx) {
      fonte(ctx, "Setor comercial do VEOS: canais e cadências (pesquisa de 07/10/2026, BIB-0101 e BIB-0102)", "documento");
      const f = sem(a.canal);
      const canais = CANAIS.filter((c: any) => !f || sem(c.id).includes(f) || sem(c.canal).includes(f));
      const ids = new Set(canais.map((c: any) => c.cadencia).filter(Boolean));
      return {
        canais: canais.map((c: any) => ({ id: c.id, canal: c.canal, dono: c.dono, apoio: c.apoio, oferta: c.oferta, como_medir: c.metrica, ia: c.ia, ferramenta: c.ferramenta, cuidado: c.cuidado, cadencia: c.cadencia })),
        cadencias: CADENCIAS.filter((c: any) => !f || ids.has(c.id)).map((c: any) => ({ id: c.id, nome: c.nome, gatilho: c.gatilho, papel: c.papel, porque: c.porque, toques: c.passos.map((p: any) => ({ dia: p.dia, canal: p.canal, acao: p.acao })) })),
        regras: "Sem raspagem de Google/Instagram/LinkedIn e sem lista comprada; WhatsApp só com opt-in; e-mail 1:1 com opção de sair; rascunho + envio humano (proposta BIB-0107).",
      };
    },
  },
  {
    nome: "implantacao_comercial",
    papeis: COM, setores: SETORES_COM,
    descricao: "Implantação do setor comercial: cada item (decisões do fundador, base e processo, canais de atendimento, material de venda, prospecção, rotina e pessoas) com dono, situação, evidência e o que está travando.",
    parametros: obj({}),
    async executar(_a, ctx) {
      const est = await servico("/rest/v1/comercial_implantacao?select=codigo,estado,evidencia,atualizado_em&limit=500");
      fonte(ctx, "Implantação do setor comercial no VEOS", "dado");
      const m = new Map(est.map((e: any) => [e.codigo, e]));
      const grupos = IMPLANTACAO.map((g: any) => ({ grupo: g.grupo, itens: g.itens.map((i: any) => ({ codigo: i.codigo, titulo: i.titulo, dono: i.dono, decisao_do_fundador: Boolean(i.decisao), ref: i.ref ?? null, situacao: (m.get(i.codigo) as any)?.estado ?? "a_fazer", evidencia: (m.get(i.codigo) as any)?.evidencia ?? null })) }));
      const itens = grupos.flatMap((g: any) => g.itens);
      return { concluidos: itens.filter((i: any) => ["feito", "nao_se_aplica"].includes(i.situacao)).length, total: itens.length,
        decisoes_pendentes: itens.filter((i: any) => i.decisao_do_fundador && !["feito", "nao_se_aplica"].includes(i.situacao)).map((i: any) => `${i.codigo} ${i.titulo}${i.ref ? ` (${i.ref})` : ""}`), grupos };
    },
  },
  {
    nome: "metas_comerciais",
    papeis: COM, setores: SETORES_COM,
    descricao: "Quem define cada meta comercial (CEO: faturamento e mix por segmento; CFO: margem e verba; CSO: conversões e atividades; CMO: leads e especificadores; COO: capacidade; CXO: NPS e indicações) e as metas do Plano da VOICE das áreas comercial, marketing e direção, com a situação (proposta ou aprovada).",
    parametros: obj({}),
    async executar(_a, ctx) {
      const itens = await servico("/rest/v1/plano_itens?area=in.(vendas,marketing,direcao)&tipo=eq.meta&estado=neq.cancelado&select=codigo,area,titulo,indicador,alvo,estado,prazo&order=codigo&limit=200");
      fonte(ctx, "Plano da VOICE (metas) e mapa de donos das metas (proposta BIB-0106)", "dado");
      return { donos: DONOS_METAS, metas_no_plano: itens, regra: "Meta só vale aprovada pelo fundador; sem número aprovado = LACUNA, nunca zero." };
    },
  },
  {
    nome: "funil_reverso",
    papeis: COM, setores: SETORES_COM,
    descricao: "Desdobra uma meta de vendas por mês (R$) em atividade: vendas, orçamentos, visitas, leads e toques de prospecção por mês e por semana. Ticket padrão = ticket médio real dos ganhos no Zoho; taxas não informadas usam hipóteses de mercado (35% fechamento, 65% visita→orçamento, 50% lead→visita, 25% toque→lead) e são rotuladas assim.",
    parametros: obj({ meta: num("Meta de vendas por mês em R$"), ticket: num("Ticket médio em R$ (opcional)"), conversao: num("Fechamento dos orçamentos em % (opcional)"),
      visita_para_orcamento: num("Visitas que viram orçamento em % (opcional)"), lead_para_visita: num("Leads que viram visita em % (opcional)"), toque_para_lead: num("Toques que viram lead em % (opcional)") }, ["meta"]),
    async executar(a, ctx) {
      const meta = Number(a.meta);
      if (!(meta > 0)) return { erro: "informe a meta de vendas por mês em R$" };
      let ticket = Number(a.ticket), origemTicket = "informado";
      if (!(ticket > 0)) {
        const base = await executarFerramenta("base_comercial", {}, ctx) as any;
        ticket = Number(base.ticket_medio_ganhos);
        origemTicket = "ticket médio real dos ganhos no Zoho";
        if (!(ticket > 0)) return { lacuna: "sem ticket informado e sem ganhos na base para calcular" };
      }
      const taxa = (v: unknown, padrao: number) => (Number(v) > 0 && Number(v) <= 100 ? { valor: Number(v), origem: "informada" } : { valor: padrao, origem: "HIPÓTESE de mercado: medir 90 dias e ajustar" });
      const t = { conversao: taxa(a.conversao, 35), visita_para_orcamento: taxa(a.visita_para_orcamento, 65), lead_para_visita: taxa(a.lead_para_visita, 50), toque_para_lead: taxa(a.toque_para_lead, 25) };
      const f = funilNecessario({ meta, ticket, conversao: t.conversao.valor, visitaParaOrcamento: t.visita_para_orcamento.valor, leadParaVisita: t.lead_para_visita.valor, toqueParaLead: t.toque_para_lead.valor });
      fonte(ctx, "Funil reverso do VEOS (domain/equilibrio.js)", "calculo");
      return { meta_mes: meta, ticket: r2(ticket), origem_ticket: origemTicket, taxas: t, por_mes: f?.mes, por_semana: f?.semana, aviso: "Atividade é PROPOSTA até o fundador aprovar a meta (BIB-0106)." };
    },
  },
  {
    nome: "orcamento_do_veos",
    setores: ["financas", "direcao", "operacoes", "vendas"],
    descricao: "Lê UM orçamento comercial criado no VEOS (número ORV-00001): total, desconto, condição, itens (produto/serviço, quantidade, preço e custo unitário) e, para financeiro e direção, a MARGEM do orçamento (responda com margem.frase_pronta) e a de cada item pela Política (faixa VERDE, ACEITÁVEL, ATENÇÃO, NÃO APROVADO). Cliente só pelo código; sem nome nem contato.",
    parametros: obj({ numero: str("número do orçamento do VEOS, ex.: ORV-00012"), rt_pct: RT_PCT }, ["numero"]),
    async executar(a, ctx) {
      const numero = String(a.numero ?? "").toUpperCase().replace(/[^A-Z0-9-]/g, "");
      const [o] = await servico(`/rest/v1/comercial_orcamentos?numero=eq.${numero}&select=id,numero,versao,estado,valor_total,desconto,condicao,observacao,resumo,cliente_zoho_id,criado_em`);
      if (!o) return { erro: `orçamento ${numero} não existe no VEOS` };
      const itens = await servico(`/rest/v1/comercial_orcamento_itens?orcamento_id=eq.${o.id}&select=ordem,nome,tipo,quantidade,unidade,preco_unit,custo_unit&order=ordem`);
      fonte(ctx, `Orçamento ${o.numero} (VEOS, versão ${o.versao})`, "dado");
      const veFin = FIN.includes(ctx.papel);
      let par: any = null, canal: any = null;
      // canal gravado no orcamento; a RT dita na conversa vale no lugar da dele
      if (veFin) { par = await carregarParametros(ctx); canal = comRt(canalDe(par.p, o.resumo?.canal), a.rt_pct); }
      const linhas = itens.map((i: any) => {
        const base: Record<string, unknown> = { linha: i.ordem, nome: i.nome, tipo: i.tipo, qtd: Number(i.quantidade), unidade: i.unidade, preco_unit: Number(i.preco_unit), total: r2(Number(i.quantidade) * Number(i.preco_unit)) };
        if (!veFin) return base;
        const custo = i.custo_unit === null ? null : Number(i.custo_unit);
        if (!(custo && custo > 1)) return { ...base, custo_unit: custo, margem: "LACUNA: sem custo real cadastrado" };
        const t = i.tipo === "servico" ? par.params.tServico : par.params.tProduto;
        const m = t === null ? null : margem(Number(i.preco_unit), custo, { t, v: canal.v });
        return { ...base, custo_unit: custo, margem_pct: m?.pct ?? null, faixa: m ? faixa(m.pct) : "NAO RESOLVIDO" };
      });
      return {
        orcamento: { numero: o.numero, versao: o.versao, estado: o.estado, valor_total: Number(o.valor_total), desconto: o.desconto === null ? null : Number(o.desconto), condicao: o.condicao, cliente: o.cliente_zoho_id ? "cliente já cadastrado no Zoho" : "cliente novo", observacao: o.observacao },
        ...(veFin ? {
          margem: margemParaResposta({
            status: SITUACAO_ZOHO[o.estado] ?? "draft", data: String(o.criado_em ?? "").slice(0, 10), total: Number(o.valor_total),
            linhas: itens.map((i: any) => ({ nome: i.nome, tipo: i.tipo === "servico" ? "service" : "goods", qtd: Number(i.quantidade), preco: Number(i.preco_unit), total: r2(Number(i.quantidade) * Number(i.preco_unit)), custo: i.custo_unit === null ? null : Number(i.custo_unit), unidade: i.unidade })),
          }, par.params, par, { canal: o.resumo?.canal ?? undefined, rt_pct: a.rt_pct }),
          conferencia_na_criacao: o.resumo, premissas: premissas(par, canal),
        } : {}),
        itens: linhas,
      };
    },
  },
  // ---- ferramentas de LEITURA para os agentes de todos os setores (cliente so pelo codigo; sem nome/contato)
  {
    nome: "estoque_e_compras",
    setores: ["operacoes", "financas", "direcao"],
    descricao: "Estoque e compras: faltas de estoque x pedidos, compras abertas (com atraso de entrega) e, se informar o número, o detalhe de UMA compra (COM-00001: fornecedor, previsão, itens e contas a pagar) ou de um pedido (PED-00001: itens que faltam).",
    parametros: obj({ numero: str("COM-00001 (compra) ou PED-00001 (pedido); opcional") }),
    async executar(a, ctx) {
      const num = String(a.numero ?? "").toUpperCase().replace(/[^A-Z0-9-]/g, "");
      const hoje = hojeSP();
      fonte(ctx, "Estoque, faltas e compras do VEOS (fluxo vivo)", "dado");
      const faltas: any[] = await rpc("fluxo_faltas", {});
      const abertas: any[] = await servico("/rest/v1/compras?estado=in.(aberta,parcial)&select=numero,estado,fornecedor_nome,previsao_entrega,valor_total,pedido_id&order=previsao_entrega.nullslast&limit=40");
      const out: Record<string, unknown> = {
        faltas_de_estoque: faltas.filter((f) => !num.startsWith("PED") || f.numero === num).slice(0, 40).map((f) => ({ pedido: f.numero, item: f.item_id, nome: f.nome, falta: Number(f.falta) })),
        compras_abertas: abertas.map((c) => ({ numero: c.numero, estado: c.estado, fornecedor: c.fornecedor_nome, previsao_entrega: c.previsao_entrega, atrasada: Boolean(c.previsao_entrega && c.previsao_entrega < hoje), valor_total: Number(c.valor_total) })),
      };
      if (num.startsWith("COM")) {
        const [c] = await servico(`/rest/v1/compras?numero=eq.${num}&select=id,numero,estado,fornecedor_nome,previsao_entrega,valor_total,observacao,pedido:pedidos(numero)`);
        if (!c) out.compra = { erro: `compra ${num} não existe` };
        else {
          const itens = await servico(`/rest/v1/compra_itens?compra_id=eq.${c.id}&select=*&order=ordem`);
          const contas = await servico(`/rest/v1/contas_pagar?compra_id=eq.${c.id}&select=numero,vencimento,valor,estado&order=vencimento`);
          out.compra = { numero: c.numero, estado: c.estado, fornecedor: c.fornecedor_nome, previsao_entrega: c.previsao_entrega, valor_total: Number(c.valor_total), pedido: c.pedido?.numero ?? null, itens: itens.map((i: any) => ({ nome: i.nome ?? i.descricao, quantidade: Number(i.quantidade), custo_unit: i.custo_unit === undefined ? null : Number(i.custo_unit) })), contas_a_pagar: contas };
        }
      }
      return out;
    },
  },
  {
    nome: "pedido_operacional",
    setores: ["operacoes", "secretaria", "posvenda", "vendas", "direcao"],
    descricao: "Pedido do VEOS visto pela operação (sem valores de custo e sem nome de cliente): situação, valor, itens (produto/serviço, quantidade), datas, projeto de obra ligado, anexos, horas lançadas e compras ligadas ao pedido.",
    parametros: obj({ numero: str("número do pedido, ex.: PED-00001") }, ["numero"]),
    async executar(a, ctx) {
      const num = String(a.numero ?? "").toUpperCase().replace(/[^A-Z0-9-]/g, "");
      const [p] = await servico(`/rest/v1/pedidos?numero=eq.${num}&select=id,numero,orcamento_numero,estado,valor_total,criado_em,confirmado_em,entregue_em,faturado_em,projeto_zoho_id`);
      if (!p) return { erro: `pedido ${num} não existe` };
      fonte(ctx, `Pedido ${p.numero} (VEOS)`, "dado");
      const [itens, anexos, horas, compras] = await Promise.all([
        servico(`/rest/v1/pedido_itens?pedido_id=eq.${p.id}&select=*&limit=200`),
        servico(`/rest/v1/pedido_anexos?pedido_id=eq.${p.id}&select=id`).catch(() => []),
        servico(`/rest/v1/pedido_horas?pedido_id=eq.${p.id}&select=horas`).catch(() => []),
        servico(`/rest/v1/compras?pedido_id=eq.${p.id}&select=numero,estado,previsao_entrega`).catch(() => []),
      ]);
      return {
        pedido: { numero: p.numero, orcamento: p.orcamento_numero, situacao: p.estado, valor_total: Number(p.valor_total), criado_em: p.criado_em, confirmado_em: p.confirmado_em, entregue_em: p.entregue_em, faturado_em: p.faturado_em, tem_projeto_de_obra: Boolean(p.projeto_zoho_id) },
        itens: itens.map((i: any) => ({ nome: i.nome ?? i.descricao, tipo: i.tipo ?? null, quantidade: Number(i.quantidade), unidade: i.unidade ?? null })),
        anexos: anexos.length, horas_lancadas: r2(horas.reduce((s: number, h: any) => s + Number(h.horas), 0)), compras_ligadas: compras,
      };
    },
  },
  {
    nome: "saude_do_sistema",
    setores: ["tecnologia", "direcao"],
    descricao: "Saúde técnica do VEOS agora: alertas SIS_*, uso do banco e arquivos, sincronização do Zoho, agendamentos com falha e entregabilidade dos e-mails dos últimos 7 dias (entregue, aberto, voltou, spam, descadastro).",
    parametros: obj({}),
    async executar(_a, ctx) {
      const s: any = await rpc("sistema_saude", {});
      const desde = new Date(Date.now() - 7 * 864e5).toISOString();
      const ev: any[] = await servico(`/rest/v1/email_eventos?select=evento&recebido_em=gte.${encodeURIComponent(desde)}&limit=2000`).catch(() => []);
      const contagem: Record<string, number> = {};
      for (const e of ev) contagem[e.evento] = (contagem[e.evento] ?? 0) + 1;
      fonte(ctx, "Saúde do sistema (varredura do VEOS)", "dado");
      return {
        alertas: (s.alertas ?? []).map((x: any) => ({ severidade: x.severidade, titulo: x.titulo, mensagem: x.mensagem })),
        banco_bytes: s.banco_bytes, limite_banco_bytes: s.limites?.banco_bytes, usuarios: s.usuarios, zoho_conectado: s.zoho_conectado, zoho_24h: s.zoho_24h,
        agendamentos_com_falha: (s.agendamentos ?? []).filter((j: any) => j.com_falha ?? (!j.ativo || j.falhas_24h > 0)).map((j: any) => ({ nome: j.nome, ativo: j.ativo, falhas_24h: j.falhas_24h })),
        http_6h: s.http_6h, emails_ultimos_7_dias: contagem,
      };
    },
  },
  {
    nome: "entregabilidade_de_email",
    setores: ["marketing", "tecnologia", "direcao"],
    descricao: "Entregabilidade dos e-mails enviados pela VOICE nos últimos 7 dias: quantos foram entregues, abertos, clicados, voltaram, foram para spam ou pediram descadastro, e as taxas. Só estes indicadores de comunicação (não traz a saúde técnica do sistema nem nomes ou endereços).",
    parametros: obj({}),
    async executar(_a, ctx) {
      const desde = new Date(Date.now() - 7 * 864e5).toISOString();
      const ev: any[] = await servico(`/rest/v1/email_eventos?select=evento&recebido_em=gte.${encodeURIComponent(desde)}&limit=5000`);
      const n: Record<string, number> = {};
      for (const e of ev) n[e.evento] = (n[e.evento] ?? 0) + 1;
      const entregues = n.entregue ?? 0;
      const taxa = (x: number) => (entregues > 0 ? r2((x / entregues) * 100) : null);
      fonte(ctx, "Avisos de entrega de e-mail da Brevo (últimos 7 dias)", "dado");
      return { periodo: "últimos 7 dias", eventos: n, total_de_avisos: ev.length, taxa_voltou_pct: taxa((n.voltou ?? 0) + (n.bloqueado ?? 0)), taxa_spam_pct: taxa(n.spam ?? 0), taxa_descadastro_pct: taxa(n.descadastro ?? 0), parcial: ev.length >= 5000 ? true : undefined, referencia: "Gmail/Yahoo pedem spam abaixo de 0,3% (ideal abaixo de 0,1%)" };
    },
  },
  {
    nome: "contratos_de_suporte",
    setores: ["posvenda", "financas", "direcao"],
    descricao: "Contratos de suporte (receita recorrente): código, valor mensal, situação, vigência, cobranças em aberto/atrasadas e MRR. Cliente só pelo código.",
    parametros: obj({ codigo: str("código do contrato (opcional)") }),
    async executar(a, ctx) {
      const cod = String(a.codigo ?? "").toUpperCase().replace(/[^A-Z0-9-]/g, "");
      const hoje = hojeSP();
      const cs: any[] = await servico(`/rest/v1/contratos_suporte?select=id,codigo,descricao,valor_mensal,estado,inicio,fim,dia_vencimento,cliente:clientes(codigo)${cod ? `&codigo=eq.${cod}` : ""}&order=codigo&limit=60`);
      fonte(ctx, "Contratos de suporte do VEOS", "dado");
      if (!cs.length) return { aviso: cod ? `contrato ${cod} não existe` : "nenhum contrato de suporte cadastrado" };
      const ids = cs.map((c) => c.id).join(",");
      const cobr: any[] = await servico(`/rest/v1/contrato_cobrancas?contrato_id=in.(${ids})&select=contrato_id,competencia,vencimento,valor,estado&estado=eq.aberta&order=vencimento&limit=200`).catch(() => []);
      const ativos = cs.filter((c) => c.estado === "ativo");
      return {
        mrr_ativos: r2(ativos.reduce((s, c) => s + Number(c.valor_mensal), 0)), contratos_ativos: ativos.length,
        contratos: cs.map((c) => ({ codigo: c.codigo, descricao: c.descricao, cliente: c.cliente?.codigo ?? null, valor_mensal: Number(c.valor_mensal), estado: c.estado, inicio: c.inicio, fim: c.fim, cobrancas_abertas: cobr.filter((x) => x.contrato_id === c.id).map((x) => ({ vencimento: x.vencimento, valor: Number(x.valor), atrasada: x.vencimento < hoje }))})),
      };
    },
  },
  {
    nome: "equipe_e_horas",
    setores: ["pessoas", "operacoes", "direcao"],
    descricao: "Equipe do VEOS por papel (ativos, sem MFA) e horas lançadas nos pedidos nos últimos 30 dias (total e por pedido). Sem dados pessoais.",
    parametros: obj({}),
    async executar(_a, ctx) {
      const robos = new Set(await idsTeste()); // usuarios TESTE (robos dos testes online) nao contam como equipe
      const membros: any[] = (await servico("/rest/v1/membros?select=user_id,papel,ativo")).filter((m: any) => !robos.has(m.user_id));
      const desde = new Date(Date.now() - 30 * 864e5).toISOString().slice(0, 10);
      const horas: any[] = await servico(`/rest/v1/pedido_horas?data=gte.${desde}&select=horas,pedido:pedidos(numero)&limit=2000`).catch(() => []);
      const porPapel: Record<string, number> = {};
      for (const m of membros.filter((x) => x.ativo !== false)) porPapel[m.papel] = (porPapel[m.papel] ?? 0) + 1;
      const porPedido: Record<string, number> = {};
      for (const h of horas) porPedido[h.pedido?.numero ?? "?"] = r2((porPedido[h.pedido?.numero ?? "?"] ?? 0) + Number(h.horas));
      fonte(ctx, "Equipe e horas do VEOS", "dado");
      return { membros_ativos_por_papel: porPapel, horas_30_dias_total: r2(horas.reduce((s, h) => s + Number(h.horas), 0)), horas_30_dias_por_pedido: porPedido };
    },
  },
  {
    nome: "pendencias_e_agenda",
    setores: ["secretaria", "direcao", "posvenda", "pessoas"],
    descricao: "Pendências do VEOS: tarefas abertas e vencidas por setor, alertas ativos por severidade, perguntas aos diretores sem resposta e mensagens preparadas esperando envio.",
    parametros: obj({}),
    async executar(_a, ctx) {
      const hoje = hojeSP();
      const [tarefas, alertas, perguntas, mensagens] = await Promise.all([
        servico("/rest/v1/tarefas?estado=eq.aberta&select=setor_id,titulo,prazo&order=prazo.nullslast&limit=300"),
        servico("/rest/v1/alertas?estado=eq.ativo&select=setor_id,severidade,titulo&limit=300"),
        servico("/rest/v1/perguntas_diretores?estado=eq.pendente&select=id").catch(() => []),
        servico("/rest/v1/mensagens_saida?estado=eq.rascunho&select=id").catch(() => []),
      ]);
      const por = (xs: any[], k: string) => xs.reduce((m: Record<string, number>, x) => { m[x[k]] = (m[x[k]] ?? 0) + 1; return m; }, {});
      fonte(ctx, "Tarefas, alertas e mensagens do VEOS", "dado");
      return {
        tarefas_abertas: tarefas.length, tarefas_vencidas: tarefas.filter((t: any) => t.prazo && t.prazo < hoje).length, tarefas_por_setor: por(tarefas, "setor_id"),
        vencidas_mais_antigas: tarefas.filter((t: any) => t.prazo && t.prazo < hoje).slice(0, 8).map((t: any) => ({ setor: t.setor_id, titulo: String(t.titulo).slice(0, 120), prazo: t.prazo })),
        alertas_ativos: alertas.length, alertas_por_severidade: por(alertas, "severidade"), alertas_por_setor: por(alertas, "setor_id"),
        perguntas_sem_resposta: perguntas.length, mensagens_preparadas_para_enviar: mensagens.length,
      };
    },
  },
  {
    nome: "cliente_novo",
    setores: ["vendas", "marketing", "secretaria", "posvenda", "direcao"],
    descricao: "Cadastro de UM cliente/lead novo, só pelo código (CLI-00001): tipo, cidade/UF, tipo de imóvel, fase da obra, origem, parceiro (arquiteto/loja) e se aceita contato. Sem nome, telefone, e-mail ou endereço.",
    parametros: obj({ codigo: str("código do cliente, ex.: CLI-00012") }, ["codigo"]),
    async executar(a, ctx) {
      const cod = String(a.codigo ?? "").toUpperCase().replace(/[^A-Z0-9-]/g, "");
      const [c] = await servico(`/rest/v1/clientes?codigo=eq.${cod}&select=codigo,tipo,cidade,uf,tipo_imovel,fase_obra,origem,parceiro,aceita_contato,criado_em`);
      if (!c) return { erro: `cliente ${cod} não existe` };
      fonte(ctx, `Cliente ${c.codigo} (VEOS)`, "dado");
      return { cliente: { ...c, parceiro: c.parceiro ? "informado" : "sem parceiro/indicação" }, regra: "contato só se aceita_contato = true (LGPD); origem vazia = LACUNA de atribuição" };
    },
  },
  {
    nome: "conhecimento_senior",
    descricao: "Seu conhecimento de diretor sênior do setor (pesquisado em fontes abertas e repositórios do GitHub, adaptado à VOICE): playbooks passo a passo, decisões típicas com critério e armadilha, perguntas de diagnóstico, níveis estratégico/tático/operacional/técnico e adaptações para integradora premium que vende via arquitetos. Informe o tema.",
    parametros: obj({ tema: str("assunto em poucas palavras, ex.: 'cadência de follow-up', 'desconto acima da alçada', 'fluxo de caixa de obra'") }, ["tema"]),
    async executar(a, ctx) {
      const c = MANUAIS[ctx.setor]?.conhecimento;
      if (!c) return { aviso: "conhecimento sênior ainda não carregado para este setor; use o manual_do_diretor" };
      fonte(ctx, `Conhecimento sênior do diretor (${ctx.setor})`, "manual do VEOS");
      const pool: { tipo: string; titulo: string; extra: string; item: any }[] = [
        ...(c.playbooks ?? []).map((p: any) => ({ tipo: "playbook", titulo: p.nome, extra: [p.quando_usar, ...(p.passos ?? [])].join(" "), item: p })),
        ...(c.decisoes_tipicas ?? []).map((d: any) => ({ tipo: "decisao", titulo: d.situacao, extra: `${d.criterio} ${d.armadilha}`, item: d })),
        ...Object.entries(c.niveis ?? {}).flatMap(([nivel, xs]: [string, any]) => (xs ?? []).map((x: any) => ({ tipo: `nivel ${nivel}`, titulo: x.tema, extra: `${x.o_que_um_senior_faz} ${(x.como_fazer ?? []).join(" ")}`, item: x }))),
      ];
      const achados = buscarSolto(String(a.tema ?? ""), pool.map((x, i) => ({ titulo: x.titulo, extra: x.extra, i })), 4).map((x: any) => pool[x.i]);
      return {
        visao_senior: String(c.visao_senior ?? "").slice(0, 700),
        encontrado: achados.map((x) => ({ tipo: x.tipo, ...x.item })),
        perguntas_de_diagnostico: (c.perguntas_de_diagnostico ?? []).slice(0, 6),
        adaptacoes_para_a_voice: (c.especifico_vertical ?? []).slice(0, 6),
        aviso: "Conhecimento de referência, não política da VOICE: o que depender do Fernando continua PROPOSTA.",
      };
    },
  },
  {
    nome: "entrevista_da_empresa",
    descricao: "O que o Fernando JÁ DISSE sobre a empresa na entrevista guiada (modelo de negócio, parceiros, obra, pós-venda, ferramentas, decisões, preferências). Declaração dele: trate como PROPOSTA até ele aprovar; 'estimado' é palpite. Não traz impostos, custos fixos, dívidas, retirada nem dados pessoais (ficam fora de propósito). Informe um tema para filtrar.",
    parametros: obj({ tema: str("assunto em poucas palavras (opcional), ex.: 'RT', 'garantia', 'etapas da obra'") }),
    async executar(a, ctx) {
      const FORA = /^(voc-|fix-|imp-|eqp-01|emp-05|dec-03|cpl-(voc|eqp|imp))/; // sensível: não vai para o modelo (faixa grátis pode ser usada pelo provedor)
      const rs: any[] = await servico("/rest/v1/entrevista_respostas?select=pergunta_id,resposta,certeza,observacao&order=pergunta_id&limit=300");
      fonte(ctx, "Entrevista guiada da empresa (declaração do Fernando)", "declaração do dono");
      const lista = rs.filter((r) => !FORA.test(r.pergunta_id)).map((r) => ({ id: r.pergunta_id, pergunta: perguntaPorId(r.pergunta_id)?.pergunta?.slice(0, 110) ?? null, resposta: String(r.resposta ?? "").slice(0, 700), certeza: r.certeza, falta: r.observacao && /^[^.]*(não|nao)/i.test(r.observacao) ? String(r.observacao).split("Recuperado")[0].trim() || null : null }));
      const t = sem(a.tema);
      const achados = t ? lista.filter((x) => sem(`${x.pergunta} ${x.resposta}`).includes(t) || t.split(/\s+/).some((w) => w.length > 3 && sem(`${x.pergunta} ${x.resposta}`).includes(w))) : lista;
      return { total_gravadas: lista.length, mostrando: achados.length, respostas: achados.slice(0, 25), aviso: "Declaração do Fernando (PROPOSTA até aprovar). Itens 'estimado' ou com 'falta' estão incompletos: diga LACUNA no que não foi dito." };
    },
  },
  {
    nome: "o_que_foi_feito",
    descricao: "O que a IA do VEOS já GRAVOU a pedido desta pessoa (contas, compromissos, tarefas, clientes, registros, e-mails preparados): quando, com que dados, o id e em que tela ver. Use quando ela perguntar o que foi feito, onde foi parar, ou pedir para corrigir ou desfazer algo que você fez.",
    parametros: obj({ busca: str("palavras do que procura, ex.: 'aluguel', 'reunião Silva' (opcional)"), dias: num("quantos dias para trás (padrão 30, máximo 180)") }),
    async executar(a, ctx) {
      const dias = Math.min(180, Math.max(1, Number(a.dias) || 30));
      const desde = encodeURIComponent(new Date(Date.now() - dias * 864e5).toISOString());
      const ps = await servico(`/rest/v1/perguntas_diretores?autor=eq.${ctx.usuario}&criada_em=gte.${desde}&select=pergunta,criada_em,execucoes:ia_execucoes(passos)&order=criada_em.desc&limit=200`);
      fonte(ctx, "Ações que a IA gravou no VEOS (trilha de cada resposta)", "dado");
      const r = listarFeitos(ps ?? [], { busca: String(a.busca ?? "") });
      return { periodo: `últimos ${dias} dias`, ...r, aviso: r.total ? "É o que foi gravado por esta conversa com a IA; o que a pessoa fez direto na tela não aparece aqui. Confirme o estado atual com a ferramenta do assunto (contas_a_pagar, agenda, registros) antes de dizer que ainda está lá." : "Nada gravado pela IA com essas palavras no período. Procure também com a ferramenta do assunto (contas_a_pagar, agenda, registros, clientes)." };
    },
  },
];

const SETORES_FIN = new Set(["financas", "direcao"]);

/** Ferramentas oferecidas ao diretor do setor (as financeiras vao para CFO e CEO; as comerciais para CSO, CMO e CEO). */
export function ferramentasDoSetor(setor: string): Ferramenta[] {
  return FERRAMENTAS.filter((f) => (f.setores ? f.setores.includes(setor) : !f.papeis || SETORES_FIN.has(setor)));
}

/** Executa uma ferramenta pelo nome com o papel de quem perguntou. */
export async function executarFerramenta(nome: string, args: Record<string, unknown>, ctx: Contexto) {
  const f = FERRAMENTAS.find((x) => x.nome === nome);
  if (!f) throw new Error(`ferramenta inexistente: ${nome}`);
  if (f.papeis && !f.papeis.includes(ctx.papel)) return { erro: `sem acesso: ${nome} é só para ${f.papeis.join(" e ")} (quem perguntou é ${ctx.papel})` };
  return await f.executar(args ?? {}, ctx);
}

export function diretorDoSetor(setor: string) {
  const s = (CATALOGO as any[]).find((x) => x.id === setor);
  return s ? { setorNome: s.nome as string, diretor: s.diretor } : null;
}

export function procedimentosDoSetor(setor: string): string[] {
  return (MANUAIS[setor]?.procedimentos ?? []).map((p: any) => `${p.pedido}${p.ferramentas_veos?.length ? ` → ferramentas: ${p.ferramentas_veos.join(", ")}` : ""}`);
}
