// GERADO por scripts/gerar-catalogo.mjs a partir de apps/web/js/domain/orcamento.js - nao editar a mao.
// MONTADOR DE ORCAMENTO do VEOS (sem DOM). Orcamento do zero: cliente, ambientes, produtos do
// catalogo e mao de obra. Os calculos de margem e alcada sao os MESMOS da Negociacao ao Vivo
// (precificacao.js: Politica V1, MC com provisao de 2%, alcada de desconto da sec.9); o preco
// sugerido e o da Politica (formacao_preco.js: MC meta de 35%). Preco sugerido e sugestao: quem tem
// alcada confirma (o vendedor pode mudar o preco da linha; a margem mostra o efeito na hora).
import { hojeSP } from "./dia.js";
import { custoNoBrasil, FATOR_MEDIO, fatorProduto, precoPolitica, variacaoDolar } from "./formacao_preco.js";
import { negociacao } from "./precificacao.js";

const num = (v) => { const s = String(v ?? "").trim(); if (!s) return null; const n = Number(s.replace(",", ".")); return Number.isFinite(n) ? n : null; };
export const centavos = (v) => Math.round((Number(v) || 0) * 100) / 100;
const big = (reais) => BigInt(Math.round((Number(reais) || 0) * 100));
const razao = (pct) => ({ num: BigInt(Math.round((Number(pct) || 0) * 100)), den: 100n }); // % -> Razao de percentual (num/den = %)

export const AMBIENTES_SUGERIDOS = ["Sala de estar", "Home theater", "Cozinha", "Área gourmet", "Suíte master", "Suítes", "Escritório", "Área externa", "Garagem", "Rede e infraestrutura", "Segurança", "Geral"];

/** Servicos-padrao (descricao clara para o cliente; preco/hora vem da Politica quando ha custo-hora). */
export const SERVICOS = [
  { id: "projeto", nome: "Projeto de automação e infraestrutura", descricao: "Visita técnica, levantamento, projeto executivo dos pontos e memorial descritivo.", unidade: "h" },
  { id: "infra", nome: "Infraestrutura e cabeamento", descricao: "Passagem e identificação de cabos de rede, áudio e automação; organização de quadros.", unidade: "h" },
  { id: "instalacao", nome: "Instalação de equipamentos", descricao: "Instalação física e ligação dos equipamentos do escopo.", unidade: "h" },
  { id: "programacao", nome: "Programação e configuração", descricao: "Configuração da rede, cenas, aplicativo, comandos de voz e integrações.", unidade: "h" },
  { id: "comissionamento", nome: "Comissionamento, testes e treinamento", descricao: "Testes de cada sistema, ajustes finos, treinamento dos moradores e entrega documentada.", unidade: "h" },
];

/** Quantidade como o banco guarda: ate 3 casas (0,64 + 1 = 1,64, e nao 1,6400000000000001). */
export const milesimos = (v) => Math.round((Number(v) || 0) * 1000) / 1000;
// quantidade em milesimos x preco em centavos, em numeros inteiros: o mesmo resultado do banco, e o total da tela e o dos itens gravados
const vezes = (quantidade, unitario) => Math.round((Math.round(milesimos(num(quantidade)) * 1000) * Math.round(centavos(num(unitario)) * 100)) / 1000) / 100;

/** Linha: { secao, tipo: produto|servico, nome, descricao?, quantidade, unidade?, preco_unit, custo_unit?, produto_id?, item_id? } */
export const totalLinha = (l) => vezes(l.quantidade, l.preco_unit);
export const custoLinha = (l) => (num(l.custo_unit) === null ? null : vezes(l.quantidade, l.custo_unit));

/** Problemas que impedem salvar (a tela mostra todos de uma vez). */
export function errosOrcamento({ cliente, linhas }) {
  const e = [];
  if (!cliente) e.push("Escolha ou cadastre o cliente.");
  if (!linhas.length) e.push("Inclua pelo menos um item.");
  linhas.forEach((l, i) => {
    const q = num(l.quantidade), p = num(l.preco_unit);
    if (!String(l.nome ?? "").trim()) e.push(`Linha ${i + 1}: falta a descrição.`);
    if (q === null || q < 0) e.push(`Linha ${i + 1} (${l.nome || "item"}): quantidade inválida.`);
    if (p === null || p < 0) e.push(`Linha ${i + 1} (${l.nome || "item"}): preço inválido.`);
    if (l.custo_unit !== null && l.custo_unit !== undefined && l.custo_unit !== "" && (num(l.custo_unit) === null || num(l.custo_unit) < 0)) e.push(`Linha ${i + 1}: custo inválido.`);
  });
  // quantidade 0 vale (o Zoho usa em mao de obra que fica so listada), mas nao todas
  if (linhas.length && linhas.every((l) => num(l.quantidade) === 0)) e.push("Todos os itens estão com quantidade 0.");
  if (linhas.length > 300) e.push("Até 300 itens por orçamento.");
  return e;
}

/** Totais por ambiente e do orcamento. desconto = { modo: "pct"|"rs", valor }.
 * extras = { impostos, ajuste } em R$, como no Zoho: total = subtotal - desconto + impostos + ajuste (ajuste pode ser negativo). */
export function totais(linhas, desconto = { modo: "pct", valor: 0 }, extras = {}) {
  const secoes = [];
  let produtos = 0, servicos = 0, custo = 0, semCusto = 0;
  for (const l of linhas) {
    const nome = String(l.secao ?? "").trim() || "Geral";
    let s = secoes.find((x) => x.secao === nome);
    if (!s) secoes.push((s = { secao: nome, total: 0, itens: 0 }));
    const t = totalLinha(l);
    s.total = centavos(s.total + t); s.itens += 1;
    if (l.tipo === "servico") servicos += t; else produtos += t;
    const c = custoLinha(l);
    if (c === null) semCusto += 1; else custo += c;
  }
  const subtotal = centavos(produtos + servicos);
  const dv = num(desconto?.valor) ?? 0;
  const descontoRs = Math.min(subtotal, Math.max(0, desconto?.modo === "rs" ? centavos(dv) : centavos((subtotal * dv) / 100)));
  const impostos = centavos(num(extras.impostos) ?? 0), ajuste = centavos(num(extras.ajuste) ?? 0);
  return { impostos, ajuste, secoes, produtos: centavos(produtos), servicos: centavos(servicos), subtotal, desconto: descontoRs, descontoPct: subtotal ? Math.round((descontoRs / subtotal) * 10000) / 100 : 0, total: centavos(subtotal - descontoRs + impostos + ajuste), custo: centavos(custo), semCusto };
}

/**
 * Conferencia pela Politica V1 com o motor da Negociacao ao Vivo.
 * imp = { produto: %, servico: % } (aliquota efetiva; null = lacuna); v = % sobre o preco (comissao, RT, cartao).
 */
export function analise(linhas, desconto, { imp, v = 0, tabela = null, extras = {} } = {}) {
  const t0 = totais(linhas, desconto, extras);
  // tabela (opcional, so no servidor): preco cheio quando passa da soma dos itens (itens sem preco na Negociacao ao Vivo);
  // nesse caso o desconto em R$ vale sobre o preco cheio (e nao sobre a soma dos itens, que o zeraria)
  const cheio = tabela !== null && Number(tabela) > t0.subtotal ? centavos(tabela) : t0.subtotal;
  const descCheio = cheio > t0.subtotal && desconto?.modo === "rs" ? Math.min(cheio, Math.max(0, centavos(num(desconto.valor) ?? 0))) : null;
  const t = descCheio === null ? t0 : { ...t0, desconto: descCheio, descontoPct: Math.round((descCheio / cheio) * 10000) / 100, total: centavos(cheio - descCheio + t0.impostos + t0.ajuste) };
  if (linhas.some((l) => [l.quantidade, l.preco_unit, l.custo_unit].some((x) => (num(x) ?? 0) < 0))) return { ...t, resolvido: false, motivo: "Quantidade, preço e custo não podem ser negativos." };
  if (!cheio) return { ...t, resolvido: false, motivo: "Inclua itens com preço." };
  // item sem custo vale 0 e vira AVISO (decisao do Fernando em 23/12/2026: nao impede, mas avisa)
  const avisoCusto = t.semCusto ? [`${t.semCusto} item(ns) sem custo (vale 0): sem o custo, o resultado final pode ser menor que o mostrado.`] : [];
  if (!imp || imp.produto === null || imp.produto === undefined || imp.servico === null || imp.servico === undefined) return { ...t, resolvido: false, motivo: "Faltam as alíquotas de imposto (Formulário do CFO)." };
  const custos = [];
  for (const l of linhas) { const c = custoLinha(l); if (c) custos.push({ tipo: l.tipo === "servico" ? "servico" : "produto", total: big(c) }); }
  const r = negociacao({
    // margem sobre o preco que o cliente paga (desconto, imposto destacado e ajuste ja dentro)
    tabela: big(Math.max(cheio, t.total)), desconto: { modo: "rs", valor: big(Math.max(cheio, t.total) - t.total) }, custos,
    extras: Number(v) > 0 ? [{ modo: "pct", valor: BigInt(Math.round(Number(v) * 100)) }] : [],
    impostos: { produto: razao(imp.produto), servico: razao(imp.servico) },
    rateioReceita: { produto: big(t.produtos), servico: big(t.servicos) },
  });
  const pct = (h) => (h === null || h === undefined ? null : Number(h) / 100);
  if (r.pctH === null) return { ...t, resolvido: false, motivo: r.pendencias.join(" ") || "Margem não resolvida." };
  return {
    ...t, resolvido: true, mcPct: pct(r.pctH), faixa: r.faixa, alcada: r.alcada.nivel, exigencias: r.alcada.exigencias,
    lucroComNota: Number(r.comNota.lucro) / 100, margemComNota: pct(r.comNota.margemH), impostos: r.comNota.impostos === null ? null : Number(r.comNota.impostos) / 100,
    mc: Number(r.mc) / 100, ticket: r.ticket?.texto ?? null, avisos: avisoCusto,
  };
}

// ---------------------------------------------------------------- alcada no servidor (22/12/2026)
/** Niveis em que o comercial decide sozinho (Politica V1 sec.9); qualquer outro (inclusive margem nao resolvida) exige a direcao. */
export const ALCADA_COMERCIAL = ["FLUXO NORMAL", "AUTONOMIA COMERCIAL"];
export const exigeDirecao = (alcada) => !ALCADA_COMERCIAL.includes(String(alcada ?? "NAO RESOLVIDO"));

/** O total ao cliente bate com a soma dos itens menos o desconto (tolerancia de 1 centavo)? desconto em R$. */
export function conferirTotal(itens, desconto, valorTotal, extras = {}) {
  const t = totais(itens, { modo: "rs", valor: Number(desconto) || 0 }, extras);
  const diferenca = centavos(Number(valorTotal) - t.total);
  return { ok: Math.abs(diferenca) <= 0.01, esperado: t.total, subtotal: t.subtotal, desconto: t.desconto, diferenca };
}

/**
 * Custo que vale na alcada do SERVIDOR (23/12/2026): nunca o custo digitado sozinho (tela, IA ou MCP podem mandar
 * qualquer numero). Cada item chega do servidor com custo_catalogo = produtos.custo_ultimo (undefined = item fora
 * do catalogo, no importado ja com o fator; null = produto sem custo). R$ 1 ou menos e o marcador do Zoho para "sem custo" (nao e custo).
 *   - produto/servico do catalogo com custo: custo vazio usa o do catalogo (no importado o servidor ja manda com o fator);
 *     custo informado ABAIXO do catalogo (ou zero) conta como SEM CUSTO (margem nao resolvida: a direcao confere);
 *   - servico em horas sem custo no catalogo: no minimo o custo-hora do CFO; sem custo-hora, sem custo;
 *   - item fora do catalogo (item livre) ou produto sem custo no catalogo: sem custo (o digitado nao da para conferir).
 * Devolve as linhas com o custo que vale e os ajustes (numeros de custo: so para direcao/financas).
 */
export function custosConferidos(itens, { custoHora = null } = {}) {
  // Decisao do Fernando (23/12/2026): custo nunca IMPEDE o orcamento; o que esta errado ou faltando vira AVISO.
  //   - custo abaixo do catalogo: pode gravar, mas a margem usa o custo do catalogo e o aviso diz que o custo esta errado;
  //   - servico em horas sem custo-hora no CFO: vale 0, com aviso de que pode impactar o resultado final;
  //   - item fora do catalogo ou sem custo no catalogo: vale o digitado (ou 0), com aviso.
  const hora = Number(custoHora) > 0 ? Number(custoHora) : 0;
  const ajustes = [];
  const linhas = (itens ?? []).map((l, k) => {
    const { custo_catalogo: bruto, no_catalogo: _n, ...base } = l;
    const informado = l.custo_unit === "" || l.custo_unit === null || l.custo_unit === undefined ? null : num(l.custo_unit);
    const cat = num(bruto) > 1 ? num(bruto) : null;
    const emHoras = l.tipo === "servico" && /^h/i.test(String(l.unidade ?? "").trim());
    const nome = String(l.nome ?? "Item").slice(0, 80);
    const ajuste = (motivo, custo, aviso = null) => { ajustes.push({ item: k + 1, nome, motivo, custo_informado: informado, custo_catalogo: cat, custo_usado: custo, ...(aviso ? { aviso: `${nome}: ${aviso}` } : {}) }); return { ...base, custo_unit: String(custo) }; };
    if (cat !== null) {
      if (informado === null) return ajuste("custo do catálogo", cat);
      if (informado + 0.005 < cat) return ajuste("abaixo do catálogo", cat, "custo informado abaixo do custo do catálogo (custo errado?); a margem foi calculada com o custo do catálogo");
      return { ...base, custo_unit: String(informado) };
    }
    if (emHoras) {
      const c = Math.max(informado ?? 0, hora);
      if (!hora) return ajuste("serviço em horas sem custo-hora do CFO", c, c ? null : "serviço sem custo-hora (vale 0); sem esse custo o resultado final pode ser menor");
      if (informado === null || informado + 0.005 < hora) return ajuste(informado === null ? "custo-hora do CFO" : "abaixo do custo-hora do CFO", c);
      return { ...base, custo_unit: String(c) };
    }
    const fora = bruto === undefined;
    return ajuste(fora ? "fora do catálogo" : "sem custo no catálogo", informado ?? 0,
      informado === null || informado === 0 ? "item sem custo (vale 0); sem esse custo o resultado final pode ser menor" : (fora ? "item fora do catálogo: custo digitado sem conferência" : "produto sem custo no catálogo: custo digitado sem conferência"));
  });
  return { linhas, ajustes, avisos: ajustes.filter((a) => a.aviso).map((a) => a.aviso), semCusto: 0 };
}

/**
 * Conferencia da Politica V1 calculada no SERVIDOR com o MESMO motor da tela (analise -> negociacao).
 * params = { tProduto, tServico, v, custoHora } vem do Formulario do CFO e NUNCA sai do servidor.
 * O total ao cliente manda: tabela = maior entre a soma dos itens, a tabela informada (preco de tabela da Negociacao
 * ao Vivo, cujas linhas podem vir sem preco) e o total; desconto = tabela - total.
 * Custos pela regra de custosConferidos (catalogo e custo-hora do CFO; o digitado sozinho nao vale).
 * Devolve so resultados (faixa, alcada, MC); a margem nao resolvida vira "NAO RESOLVIDO" e exige a direcao.
 */
export function alcadaServidor(itens, valorTotal, params = {}, { tabela = null } = {}) {
  const conf = custosConferidos(itens, { custoHora: params.custoHora });
  const linhas = conf.linhas;
  const sub = totais(linhas).subtotal;
  const total = centavos(valorTotal);
  const cheio = Math.max(sub, total, Number(tabela) > 0 ? centavos(tabela) : 0);
  const desconto = Math.max(0, centavos(cheio - total));
  const imp = { produto: params.tProduto ?? null, servico: params.tServico ?? null };
  const a = analise(linhas, { modo: "rs", valor: desconto }, { imp, v: Number(params.v) || 0, tabela: cheio });
  // REGRA_ALCADA: resumo gravado com uma regra mais antiga e recalculado na trava (exigirAlcada) e na ficha
  // avisos (texto sem numeros de custo, o vendedor ve): custo errado ou faltando e canal nao informado; nao travam
  const avisos = [...conf.avisos, ...(params.canal_aviso ? [params.canal_aviso] : [])].slice(0, 40);
  const extra = { regra: REGRA_ALCADA, ...(conf.ajustes.length ? { custos_conferidos: conf.ajustes.slice(0, 40) } : {}), ...(avisos.length ? { avisos } : {}) };
  if (!a.resolvido) return { resolvido: false, faixa: "NAO RESOLVIDO", alcada: "NAO RESOLVIDO", precisa_direcao: true, pendente: a.motivo, desconto_pct: a.descontoPct ?? 0, ...extra };
  return {
    resolvido: true, mc_politica: a.mcPct, faixa: a.faixa, alcada: a.alcada, exigencias: a.exigencias, margem_com_nota: a.margemComNota,
    custo_total: a.custo, desconto_pct: a.descontoPct, precisa_direcao: exigeDirecao(a.alcada), ...extra,
  };
}
/** Versao da regra da alcada do servidor (2 = custo conferido com o catalogo, tabela da negociacao e canal). */
export const REGRA_ALCADA = 3; // 3 = custo e canal viram aviso (decisao do Fernando em 23/12/2026)

/**
 * % sobre o preco (cartao, comissao, RT) que a alcada do SERVIDOR usa. p = parametros() do Formulario do CFO.
 * Sem canal (ou canal desconhecido) vale o canal MAIS RESTRITIVO: o canal principal da VOICE e o arquiteto (com RT),
 * e sem o canal a margem sairia maior que a real. rt_pct/comissao_pct informados (Negociacao ao Vivo): nunca menos que
 * cartao + comissao + RT. extras_pct = custos adicionais em % lancados a mao (frete, RT avulsa). exigirRt = cliente
 * indicado por parceiro: canal sem RT conta como o mais restritivo.
 */
export function vDoCanal(p, canal = null, { rt_pct = null, comissao_pct = null, extras_pct = null, exigirRt = false } = {}) {
  const canais = p?.canais ?? [];
  const restritivo = canais.reduce((m, c) => Math.max(m, Number(c.v) || 0), Number(p?.v) || 0);
  const c = canal ? canais.find((x) => x.nome === canal) ?? null : null;
  // sem canal (decisao do Fernando em 23/12/2026): NAO impede; vale o padrao do Formulario do CFO e fica o aviso
  let v = c ? Number(c.v) || 0 : Number(p?.v) || 0;
  let usado = c ? c.nome : canais.length ? "padrão do CFO (canal não informado)" : null;
  const aviso = !c && canais.length ? `canal de venda não informado: informe de onde veio o cliente (RT e comissão mudam a margem)` : null;
  if (c && exigirRt && !(Number(c.rt) > 0) && restritivo > v) { v = restritivo; usado = `mais restritivo (cliente indicado por parceiro; escolhido: ${c.nome})`; }
  const pctOk = (x) => x !== null && x !== undefined && x !== "" && Number.isFinite(Number(x)) && Number(x) >= 0 && Number(x) <= 100;
  if (pctOk(rt_pct) || pctOk(comissao_pct)) v = Math.max(v, (Number(p?.vDetalhe?.cartao) || 0) + (pctOk(comissao_pct) ? Number(comissao_pct) : 0) + (pctOk(rt_pct) ? Number(rt_pct) : 0));
  if (pctOk(extras_pct)) v += Number(extras_pct);
  return { v: Math.round(v * 100) / 100, canal: usado, aviso };
}

/** O que o perfil sem acesso ao CFO (vendas, marketing, pos-venda) ve da conferencia: so faixa e alcada. */
export function resumoParaPerfil(resumo, financeiro) {
  const r = resumo && typeof resumo === "object" ? resumo : {};
  if (financeiro) return r;
  // canal: o nome do canal de venda (sem percentuais), para a nova versao feita por vendas manter o canal escolhido
  const { faixa = null, alcada = null, precisa_direcao = null, pendente = null, origem = null, canal = null, avisos = null } = r;
  return { faixa, alcada, precisa_direcao, pendente, origem, canal, ...(Array.isArray(avisos) && avisos.length ? { avisos } : {}) };
}

/** Situacao da aprovacao da direcao (para a ficha). resumo = conferencia gravada; o = orcamento (aprovado_em). */
export function situacaoAprovacao(resumo, o = {}) {
  const precisa = resumo?.precisa_direcao === undefined || resumo?.precisa_direcao === null ? exigeDirecao(resumo?.alcada) : Boolean(resumo.precisa_direcao);
  return { precisa, aprovado: Boolean(o.aprovado_em), bloqueia: precisa && !o.aprovado_em };
}

/**
 * Custo no Brasil e preco sugerido de um produto do catalogo.
 * cfo = { produtos: [/cfo/produtos], p: parametros(), cambio, serie, tProduto } (so direcao/financas leem);
 * sem cfo: custo = custo do cadastro (no produto do AliExpress, x fator medio, com rotulo) e sem preco sugerido.
 * SO o produto importado (origem "aliexpress") leva fator e dolar (28/12/2026): o custo que veio do Zoho e o preco
 * pago ao fornecedor no Brasil (o mesmo das ordens de compra) e servico nao se importa.
 */
export function precoDoProduto(prod, cfo = null) {
  const venda = num(prod.preco_venda);
  const importado = prod.origem === "aliexpress" && prod.tipo !== "servico";
  const ref = importado ? cfo?.produtos?.find((x) => x.id === prod.id) ?? null : null;
  let custo = null, origemCusto = "sem preço de compra";
  if (ref && cfo.p) {
    const f = fatorProduto(ref, { ...cfo.p.fator, cambio: cfo.cambio ?? null });
    const ultima = (ref.compras ?? []).map((c) => c.data).filter(Boolean).sort().pop() ?? null;
    const vd = variacaoDolar(ultima, cfo.serie ?? []);
    const fatorDolar = vd ? vd.fator * (1 + (cfo.p.spreadAliexpress ?? 0) / 100) : 1;
    custo = f.fator === null ? null : custoNoBrasil(ref.custo * fatorDolar, { fator: f.fator, perdas: cfo.p.perdas });
    origemCusto = custo === null ? f.origem : `custo no Brasil (${f.origem}${vd ? ", dólar de hoje" : ""})`;
  } else if (num(prod.custo_ultimo) > 1 && !importado) { // R$ 1 ou menos: marcador do Zoho para "sem custo"
    custo = centavos(num(prod.custo_ultimo));
    origemCusto = "custo do cadastro";
  } else if (num(prod.custo_ultimo) > 1) {
    custo = num(prod.custo_ultimo) <= FATOR_MEDIO.limite ? centavos(num(prod.custo_ultimo) * FATOR_MEDIO.ate280) : centavos(num(prod.custo_ultimo));
    origemCusto = num(prod.custo_ultimo) <= FATOR_MEDIO.limite ? "último preço pago × fator médio de importação 1,205" : "último preço pago (sem fator: confira com o CFO)";
  }
  const t = cfo?.tProduto ?? null;
  const sugerido = custo !== null && t !== null ? precoPolitica(custo, { t, v: cfo?.v ?? 0, alvo: 35 }) : null;
  const preco = venda ?? sugerido;
  return { custo, origemCusto, preco, origemPreco: venda !== null ? "preço de tabela" : sugerido !== null ? "sugerido pela Política V1 (margem de 35%)" : "sem preço: informe", sugerido };
}

/** Preco da hora pela Politica (MC 35%) a partir do custo-hora do Formulario do CFO. */
export function precoHora(custoHora, tServico, v = 0) {
  if (!(Number(custoHora) > 0) || tServico === null || tServico === undefined) return null;
  return precoPolitica(custoHora, { t: tServico, v, alvo: 35 });
}

/** Payload da API (POST /comercial/orcamentos). */
export function paraSalvar({ cliente, linhas, desconto, condicao, validade, prazo, observacao, analise: a, substitui = null, canal = null, registroId = null, extras = {} }) {
  const t = totais(linhas, desconto, extras);
  return {
    ...(canal ? { canal } : {}), ...(registroId ? { registro_id: registroId } : {}),
    cliente_id: cliente.id, cliente_nome: cliente.nome, cliente_zoho_id: cliente.zoho_contact_id ?? null,
    referencia: cliente.referencia ?? null, condicao: condicao || null, validade: validade || null, prazo_execucao: prazo || null, observacao: observacao || null,
    valor_total: t.total.toFixed(2), desconto: t.desconto ? t.desconto.toFixed(2) : null, substitui,
    impostos: t.impostos.toFixed(2), ajuste: t.ajuste.toFixed(2),
    resumo: a?.resolvido ? { mc_politica: a.mcPct, faixa: a.faixa, alcada: a.alcada, margem_com_nota: a.margemComNota, custo_total: t.custo } : { pendente: a?.motivo ?? null },
    itens: linhas.map((l) => ({
      secao: String(l.secao ?? "").trim() || "Geral", tipo: l.tipo === "servico" ? "servico" : "produto", nome: String(l.nome).trim().slice(0, 300), descricao: l.descricao || null,
      quantidade: String(milesimos(num(l.quantidade))), unidade: l.unidade || null, preco_unit: centavos(num(l.preco_unit)).toFixed(2),
      custo_unit: num(l.custo_unit) === null ? null : centavos(num(l.custo_unit)).toFixed(2), produto_id: l.produto_id ?? null, item_id: l.item_id ?? null,
    })),
  };
}

/** Itens salvos (API) -> linhas do montador (para nova versao). */
export const linhasDosItens = (itens = []) => itens.map((i) => ({
  secao: i.secao ?? "Geral", tipo: i.tipo, nome: i.nome, descricao: i.descricao ?? "", quantidade: String(Number(i.quantidade)), unidade: i.unidade ?? "",
  preco_unit: String(Number(i.preco_unit)), custo_unit: i.custo_unit === null || i.custo_unit === undefined ? "" : String(Number(i.custo_unit)), produto_id: i.produto_id ?? null, item_id: i.item_id ?? null,
}));

export const SITUACOES = {
  rascunho: ["Rascunho", "neutral"], enviado: ["Enviado ao cliente", "live"], aceito: ["Aceito", "ok"], recusado: ["Recusado", "risk"], expirado: ["Expirado", "warn"], substituido: ["Substituído", "neutral"], cancelado: ["Cancelado", "neutral"],
};

/** Proximo passo do orcamento (para a lista e a ficha). */
export function proximoPasso(o, hoje = hojeSP()) {
  if (o.estado === "rascunho" && o.devolvido_em && !o.aprovado_em) return `Devolvido pela direção${o.motivo_devolucao ? ` (${o.motivo_devolucao})` : ""}: ajustar e salvar nova versão`;
  if (o.estado === "rascunho" && String(o.precisa_direcao) === "true" && !o.aprovado_em) return "Aguardando a aprovação da direção";
  if (o.estado === "rascunho") return "Gerar o PDF e enviar ao cliente";
  if (o.estado === "enviado") return o.validade && o.validade < hoje ? "Validade vencida: renovar (nova versão) ou marcar expirado" : "Acompanhar: ligar em 2 dias, registrar a resposta";
  if (o.estado === "aceito") return "Pedido criado: parcelas, compras e obra";
  if (o.estado === "recusado") return "Registrar o aprendizado (motivo) e reativar em 90 dias";
  if (o.estado === "cancelado") return "Nada a fazer: fora das vendas";
  if (o.estado === "expirado") return "Oferecer revisão com preço atualizado";
  return "—";
}
