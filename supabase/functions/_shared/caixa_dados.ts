// Dados do CAIXA REAL usados pela API (/caixa) e pelo motor de IA do CFO: as mesmas consultas, os
// calculos ficam nos modulos de dominio (caixa13, dre, indicadores). Sem regra de permissao aqui:
// quem chama confere o papel.
// deno-lint-ignore-file no-explicit-any
import { servico } from "./banco.ts";
import { rbt12, vendasFechadas } from "./zoho.ts";
import { idsTeste } from "./teste.ts";
import { parametros } from "./dominio/formulario_cfo.js";
import { diagnosticoParams, impostosSimulados } from "./dominio/cfo_cenarios.js";
import { SIMPLES_ATE } from "./dominio/precificacao.js";

const rpc = (fn: string, corpo: unknown) => servico(`/rest/v1/rpc/${fn}`, { method: "POST", body: JSON.stringify(corpo) });
export const hojeSP = () => new Date(Date.now() - 3 * 3600_000).toISOString().slice(0, 10);
export const somaDias = (iso: string, d: number) => new Date(Date.parse(`${iso}T12:00:00Z`) + d * 864e5).toISOString().slice(0, 10);
const r2 = (v: number) => Math.round(v * 100) / 100;

/**
 * Filtro PostgREST do mundo de quem pede (varredura V41): real -> tira os dados dos robos de teste; robo (comTeste) -> so os dados
 * dos robos, nunca os numeros reais do caixa (antes o robo via tudo).
 */
async function semRobos(comTeste: boolean, coluna: string) {
  const ids = await idsTeste();
  if (comTeste) return ids.length ? `&${coluna}=in.(${ids.join(",")})` : `&${coluna}=is.null&${coluna}=not.is.null`;
  return ids.length ? `&${coluna}=not.in.(${ids.join(",")})` : "";
}
/** Ids das contas bancarias do mundo de quem pede (conta cadastrada por robo nao entra no caixa real, e o robo nao ve as reais). */
async function contasDoMundo(comTeste: boolean): Promise<Set<string>> {
  const contas = await servico(`/rest/v1/contas_bancarias?select=id${await semRobos(comTeste, "criado_por")}&limit=1000`);
  return new Set(contas.map((k: { id: string }) => k.id));
}
/** Codigo curto e estavel do cliente (os indicadores nao levam nome de cliente). */
const codigoCliente = (v: string) => {
  let h = 0;
  for (const ch of v) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return `cliente-${h.toString(36).slice(-5)}`;
};

/**
 * Aliquota media de imposto sobre as entradas (informada pelo contador ou SIMULACAO), ponderada pelo mix praticado, no regime
 * do dia `quando`. Ate 31/12/2026 vem tambem `depois`: a aliquota do que entrar a partir de 2027, fora do Simples.
 */
export async function aliquotaMedia(quando = hojeSP()) {
  const desde = somaDias(hojeSP(), -365);
  const [linhas, rb, ests, itens, vendas] = await Promise.all([
    rpc("formulario_vigente", { p_formulario: "cfo" }),
    // RBT12 indisponivel (fonte de vendas falhou e o contador nao informou): imposto vira LACUNA, nunca a faixa mais baixa
    rbt12().catch((e) => { console.error("rbt12", e); return null; }),
    servico(`/rest/v1/zoho_registros?produto=eq.books&modulo=eq.estimates&excluido=is.false&dados->>status=in.(accepted,invoiced)&dados->>date=gte.${desde}&select=linhas:dados->line_items&limit=500`),
    servico("/rest/v1/zoho_registros?produto=eq.books&modulo=eq.items&excluido=is.false&select=zoho_id,tipo:dados->>product_type&limit=10000"),
    vendasFechadas(desde),
  ]);
  // mix produto x servico tambem com os itens dos orcamentos aceitos no VEOS (ja sem robos)
  const idsVeos = vendas.filter((v) => v.origem === "veos").map((v) => v.id).slice(0, 300);
  const itensVeos: { tipo: string; quantidade: number; preco_unit: number }[] = idsVeos.length
    ? await servico(`/rest/v1/comercial_orcamento_itens?orcamento_id=in.(${idsVeos.join(",")})&select=tipo,quantidade,preco_unit&limit=10000`).catch(() => [])
    : [];
  const respostas: Record<string, unknown> = {};
  for (const l of linhas ?? []) respostas[l.secao] = { dados: l.dados };
  const p = parametros(respostas);
  const sim = rb ? impostosSimulados(rb) : null;
  const tipo = new Map(itens.map((i: { zoho_id: string; tipo: string }) => [i.zoho_id, i.tipo]));
  let bens = 0, serv = 0;
  for (const e of ests) for (const l of e.linhas ?? []) (tipo.get(String(l.item_id)) === "goods" ? (bens += Number(l.item_total) || 0) : (serv += Number(l.item_total) || 0));
  for (const l of itensVeos) { const v = (Number(l.quantidade) || 0) * (Number(l.preco_unit) || 0); l.tipo === "produto" ? (bens += v) : (serv += v); }
  const mix = bens + serv > 0 ? bens / (bens + serv) : null;
  const doSimples = p.simulacaoAdotada ? `ADOTADA pelo fundador: Simples pelo faturamento de 12 meses ${rb?.origem === "informado" ? "informado pelo contador" : "das vendas fechadas (Zoho até 23/12 + VEOS)"} (confirmar com o contador)` : `SIMULAÇÃO: Simples pelo faturamento de 12 meses ${rb?.origem === "informado" ? "informado pelo contador" : "das vendas fechadas (Zoho até 23/12 + VEOS)"} (confirmar com o contador)`;
  const no = (dia: string) => {
    const d: any = diagnosticoParams(p, sim, dia), tP = d.params.tProduto, tS = d.params.tServico;
    const media = tP !== null && tS !== null && mix !== null ? Math.round((mix * tP + (1 - mix) * tS) * 100) / 100 : null;
    const origem = !d.simulado && tP !== null ? "informada (contador)" : media === null ? "LACUNA"
      : d.regime === "depois_do_simples" ? "ADOTADA: fora do Simples a partir de 2027, alíquotas da tela de Negociação validada pelo fundador (confirmar com o contador)"
      : doSimples;
    return { aliquota_media_pct: media, produto_pct: tP, servico_pct: tS, origem };
  };
  return {
    ...no(quando), mix_produto: mix === null ? null : Math.round(mix * 1000) / 1000,
    depois: quando <= SIMPLES_ATE ? { a_partir_de: somaDias(SIMPLES_ATE, 1).slice(0, 7), ...no(somaDias(SIMPLES_ATE, 1)) } : null,
    rbt12: rb?.valor ?? null, rbt12_origem: rb?.origem ?? null,
    fixos_formulario: p.fixos, retirada_formulario: p.metas?.retirada_planejada ?? p.retirada ?? p.proLabore ?? null,
  };
}


/** Contas bancarias ativas com o saldo de hoje e pendencias de classificacao. */
export async function contasComSaldo(comTeste = false) {
  const [contas, saldos, pend, ultimos] = await Promise.all([
    servico(`/rest/v1/contas_bancarias?select=id,nome,banco,final_conta,tipo,ativa,saldo_inicial,saldo_inicial_em,criado_em${await semRobos(comTeste, "criado_por")}&order=ativa.desc,nome`),
    rpc("saldo_contas", { p_data: hojeSP() }),
    servico("/rest/v1/movimentos_bancarios?categoria=is.null&select=conta_id"),
    servico("/rest/v1/extrato_importacoes?select=conta_id,periodo_ate,em,arquivo&order=em.desc&limit=200"),
  ]);
  return contas.map((k: Record<string, any>) => {
    const s = saldos.find((x: { conta_id: string }) => x.conta_id === k.id);
    return { ...k, saldo_hoje: s?.saldo ?? null, ancora_em: s?.ancora_em ?? null, ancora_origem: s?.origem ?? null, sem_categoria: pend.filter((x: { conta_id: string }) => x.conta_id === k.id).length, ultimo_extrato: ultimos.find((x: { conta_id: string }) => x.conta_id === k.id) ?? null };
  });
}

/** Dados do fluxo de N semanas (saldos, parcelas, contas, recorrentes, imposto e o recebido no mes). */
export async function dadosSemanas(n: number, comTeste = false) {
  const semanas = Math.min(26, Math.max(4, n || 13));
  const hoje = hojeSP(), ate = somaDias(hoje, semanas * 7);
  const [saldosTodos, parcelas, contas, recorrentes, imp, mesAtual, cobrancasContrato, doMundo, avulsas] = await Promise.all([
    rpc("saldo_contas", { p_data: hoje }),
    servico(`/rest/v1/parcelas?estado=eq.aberta&vencimento=lte.${ate}&select=id,numero,vencimento,valor,pedido:pedidos!inner(numero,estado)&pedido.estado=neq.cancelado${await semRobos(comTeste, "pedido.criado_por")}&order=vencimento&limit=2000`),
    servico(`/rest/v1/contas_pagar?estado=eq.aberta&vencimento=lte.${ate}${await semRobos(comTeste, "criado_por")}&select=id,descricao,fornecedor,categoria,plano_conta,vencimento,valor,recorrente_id&order=vencimento&limit=3000`),
    servico(`/rest/v1/contas_recorrentes?ativa=is.true${await semRobos(comTeste, "criado_por")}&select=descricao,plano_conta,valor,parcelas,inicio`),
    aliquotaMedia(),
    // o resumo do extrato e do banco real: o robo nao recebe
    comTeste ? [] : rpc("caixa_resumo_mensal", { p_de: `${hoje.slice(0, 7)}-01`, p_ate: hoje }),
    // receita recorrente: cobrancas abertas de contratos de suporte ativos entram como entradas previstas
    servico(`/rest/v1/contrato_cobrancas?estado=eq.aberta&vencimento=lte.${ate}&select=id,vencimento,valor,contrato:contratos_suporte!inner(codigo,estado,criado_por)&contrato.estado=eq.ativo&order=vencimento&limit=2000`).catch(() => []),
    contasDoMundo(comTeste),
    // receitas avulsas (sem pedido)
    servico(`/rest/v1/contas_receber?estado=eq.aberta&vencimento=lte.${ate}${await semRobos(comTeste, "criado_por")}&select=id,parcela,vencimento,valor,descricao,cliente_nome&order=vencimento&limit=2000`),
  ]);
  const saldos = saldosTodos.filter((s: { conta_id: string }) => doMundo.has(s.conta_id));
  const testes = new Set(await idsTeste()); // cobrancas de contrato de robo so entram na previsao do robo (e vice-versa)
  const recorrencia = cobrancasContrato.filter((x: Record<string, any>) => testes.has(x.contrato?.criado_por) === comTeste).map((x: Record<string, any>) => ({ id: x.id, numero: 1, vencimento: x.vencimento, valor: x.valor, pedido: x.contrato?.codigo }));
  const entradasRealizadasMes = r2(mesAtual.filter((x: { grupo: string }) => x.grupo === "receita").reduce((t: number, x: { entradas: number }) => t + Number(x.entradas ?? 0), 0));
  return { hoje, semanas, entradas_realizadas_mes: entradasRealizadasMes, saldos, parcelas: [...parcelas.map((x: Record<string, any>) => ({ ...x, pedido: x.pedido?.numero })), ...avulsas.map((x: Record<string, any>) => ({ id: x.id, numero: x.parcela, vencimento: x.vencimento, valor: x.valor, pedido: `${x.cliente_nome}: ${x.descricao}` })), ...recorrencia], contas, recorrentes, impostos: imp };
}

/** Dados do fechamento (DRE) de um mes AAAA-MM. */
export async function dadosFechamento(mes: string, comTeste = false) {
  const ini = `${mes}-01`;
  const fim = new Date(Date.UTC(Number(mes.slice(0, 4)), Number(mes.slice(5, 7)), 0)).toISOString().slice(0, 10);
  const doMundo = await contasDoMundo(comTeste); // extrato e saldos so das contas bancarias do mundo de quem pede
  const naConta = doMundo.size ? `&conta_id=in.(${[...doMundo].join(",")})` : "&id=is.null";
  const [movs, plano, saldoIniTodos, saldoFimTodos, nfs, pagas, competencia, imp] = await Promise.all([
    servico(`/rest/v1/movimentos_bancarios?data=gte.${ini}&data=lte.${fim}${naConta}&select=id,data,valor,descricao,categoria,parcela_id,conta_pagar_id&limit=5000`),
    servico("/rest/v1/plano_contas?select=codigo,nome,grupo,natureza"),
    rpc("saldo_contas", { p_data: somaDias(ini, -1) }),
    rpc("saldo_contas", { p_data: fim }),
    servico(`/rest/v1/notas_fiscais?emitida_em=gte.${ini}&emitida_em=lte.${fim}${await semRobos(comTeste, "registrada_por")}&select=tipo,valor,emitida_em`).catch(() => []),
    servico(`/rest/v1/contas_pagar?estado=eq.paga&pago_em=gte.${ini}&pago_em=lte.${fim}${await semRobos(comTeste, "criado_por")}&select=id,descricao,pago_em,valor_pago,categoria,plano_conta`),
    servico(`/rest/v1/contas_pagar?estado=neq.cancelada&competencia=eq.${mes}${await semRobos(comTeste, "criado_por")}&select=valor,estado,plano_conta`),
    aliquotaMedia(fim), // o imposto do regime daquele mes
  ]);
  const saldoIni = saldoIniTodos.filter((s: { conta_id: string }) => doMundo.has(s.conta_id));
  const saldoFim = saldoFimTodos.filter((s: { conta_id: string }) => doMundo.has(s.conta_id));
  // mes sem extrato importado: o fechamento usa as baixas registradas no VEOS (e a tela avisa), em vez de ficar em branco
  let movimentos = movs, sem_extrato = false;
  if (!movs.length) {
    const [parc, avulsas] = await Promise.all([
      servico(`/rest/v1/parcelas?estado=eq.recebida&recebido_em=gte.${ini}&recebido_em=lte.${fim}&select=id,numero,valor,valor_recebido,recebido_em,pedido:pedidos!inner(numero,estado)&pedido.estado=neq.cancelado${await semRobos(comTeste, "pedido.criado_por")}&limit=2000`),
      servico(`/rest/v1/contas_receber?estado=eq.recebida&recebido_em=gte.${ini}&recebido_em=lte.${fim}${await semRobos(comTeste, "criado_por")}&select=id,descricao,plano_conta,valor_recebido,recebido_em&limit=2000`)]);
    const DA_CATEGORIA: Record<string, string> = { compra: "3.1", frete: "3.2", servico_terceiro: "3.3", imposto: "2.1", despesa_fixa: "4.9" };
    movimentos = [...parc.map((x: Record<string, any>) => ({ id: x.id, data: x.recebido_em, valor: Number(x.valor_recebido ?? x.valor), descricao: `Parcela ${x.numero} do ${x.pedido?.numero}`, categoria: "1.1" })),
      ...avulsas.map((x: Record<string, any>) => ({ id: x.id, data: x.recebido_em, valor: Number(x.valor_recebido), descricao: x.descricao, categoria: x.plano_conta })),
      ...pagas.map((x: Record<string, any>) => ({ id: x.id, data: x.pago_em, valor: -Number(x.valor_pago), descricao: x.descricao, categoria: x.plano_conta ?? DA_CATEGORIA[x.categoria] ?? null }))];
    sem_extrato = movimentos.length > 0;
  }
  return { mes, ini, fim, sem_extrato, movimentos: movimentos.map((m: Record<string, any>) => ({ ...m, descricao: String(m.descricao).slice(0, 80) })), plano, saldo_inicio: saldoIni, saldo_fim: saldoFim, notas: nfs, contas_pagas: pagas, contas_competencia: competencia, impostos: imp };
}

/** Dados dos indicadores (12 meses). */
export async function dadosIndicadores(comTeste = false) {
  const hoje = hojeSP(), de = somaDias(hoje, -365);
  const [resumo, parcelas, contas, ests, saldosTodos, recorrentes, alertas, imp, doMundo, avulsas] = await Promise.all([
    // extrato do banco real e vendas reais: o robo de teste nao recebe
    comTeste ? [] : rpc("caixa_resumo_mensal", { p_de: `${de.slice(0, 7)}-01`, p_ate: hoje }),
    servico(`/rest/v1/parcelas?select=vencimento,valor,estado,recebido_em,valor_recebido,pedido:pedidos!inner(estado)&pedido.estado=neq.cancelado${await semRobos(comTeste, "pedido.criado_por")}&limit=5000`),
    servico(`/rest/v1/contas_pagar?estado=eq.aberta${await semRobos(comTeste, "criado_por")}&select=vencimento,valor,plano_conta&limit=5000`),
    comTeste ? [] : vendasFechadas(de), // Zoho ate 23/12 + vendas do VEOS depois (sem robos)
    rpc("saldo_contas", { p_data: hoje }),
    servico(`/rest/v1/contas_recorrentes?ativa=is.true${await semRobos(comTeste, "criado_por")}&select=plano_conta,valor,parcelas`),
    servico("/rest/v1/alertas?estado=eq.ativo&sentinela=eq.FLX_EXPOSICAO_PEDIDO&select=chave").catch(() => []),
    aliquotaMedia(),
    contasDoMundo(comTeste),
    servico(`/rest/v1/contas_receber?estado=neq.cancelada${await semRobos(comTeste, "criado_por")}&select=vencimento,valor,estado,recebido_em,valor_recebido&limit=5000`),
  ]);
  const saldos = saldosTodos.filter((s: { conta_id: string }) => doMundo.has(s.conta_id));
  // alerta de exposicao de pedido de robo nao entra na conta de quem usa de verdade
  // (e o do pedido real nao entra na conta do robo)
  let exposicao = alertas.length;
  if (alertas.length) {
    const ids = alertas.map((a: { chave: string }) => String(a.chave).split(":")[1]).filter((x: string) => /^[0-9a-f-]{36}$/.test(x ?? ""));
    const testes = new Set(await idsTeste());
    const peds = ids.length ? await servico(`/rest/v1/pedidos?id=in.(${ids.join(",")})&select=id,criado_por`).catch(() => []) : [];
    exposicao -= peds.filter((p: { criado_por: string }) => testes.has(p.criado_por) !== comTeste).length;
  }
  return {
    hoje, resumo_mensal: resumo, parcelas: [...parcelas.map((x: Record<string, any>) => ({ ...x, pedido: undefined })), ...avulsas], contas_abertas: contas,
    vendas: ests.map((e) => ({ total: e.total, data: e.data, cliente: e.origem === "zoho" ? (e.codigo || `cliente-${String(e.cliente).slice(-5)}`) : codigoCliente(e.cliente) })),
    saldos, recorrentes, alertas_exposicao: exposicao, impostos: imp,
    // fonte de vendas do VEOS que falhou: a lista esta menor que a real (a tela avisa)
    vendas_incompletas: (ests as { incompleto?: string[] }).incompleto ?? null,
  };
}

/** RT e comissao padrao para um pedido novo, pelo Formulario do CFO (canal padrao e quando pagar). */
export async function rtPadrao() {
  const linhas = await rpc("formulario_vigente", { p_formulario: "cfo" });
  const respostas: Record<string, unknown> = {};
  for (const l of linhas ?? []) respostas[l.secao] = { dados: l.dados };
  const p = parametros(respostas);
  const c = p.canais.find((x: { padrao: boolean }) => x.padrao) ?? p.canais[0];
  return { rt_pct: c?.rt ?? 0, comissao_pct: c?.comissao ?? 0, rt_quando: p.quandoPagaRt ?? "assinatura", canais: p.canais };
}
