// Compras, contas a pagar e previsao de caixa (dentro de /fluxo). Regras no banco (compra_*,
// conta_pagar_*, caixa_previsao); aqui: permissao, validacao, reserva automatica apos o
// recebimento e o caixa do pedido pela Politica V1.1 (mesma exposicao() de regras/caixa.ts).
//   GET  /fluxo/compras[?estado=]            lista          GET /fluxo/compras/faltas   faltas x em compra
//   GET  /fluxo/fornecedores[?busca=&estado=] | GET /fluxo/fornecedores/:id | POST /fluxo/fornecedores[/:id] | POST /fluxo/fornecedores/zoho/:zid   cadastro proprio
//   GET  /fluxo/compras/fornecedores         proprios + nomes (Zoho)   GET /fluxo/compras/:id      compra completa
//   POST /fluxo/compras                      {fornecedor_nome, fornecedor_zoho_id?, pedido_id?, previsao_entrega?, observacao?, itens[], parcelas[]}
//   POST /fluxo/compras/:id/receber          {itens:[{ordem, quantidade}]}
//   POST /fluxo/compras/:id/cancelar         {motivo}
//   POST /fluxo/compras/:id/encerrar         {motivo}: recebida em parte, o resto nao vem (diminui as contas abertas da compra)
//   GET  /fluxo/contas-pagar[?estado=]       POST /fluxo/contas-pagar {descricao, fornecedor, categoria, vencimento, valor, pedido_id?}
//   POST /fluxo/contas-pagar/:id/(pagar|cancelar|estorno)   {data, valor, modo?, motivo?} | {motivo} | {motivo}
//        valor diferente da conta exige modo (quitar | parcial: o saldo vira nova conta) e motivo; estorno so direcao e financas
//   GET  /fluxo/caixa                        previsao: 2 meses atras ate 6 a frente
import { comQuem, HttpError, type Membro, servico } from "../_shared/banco.ts";
import { exposicao } from "../_shared/regras/caixa.ts";
import { fornecedorDoZoho, normalizarFornecedor } from "../_shared/dominio/fornecedores.js";
import { ehTeste, filtroAutor, idsTeste } from "../_shared/teste.ts";
import { brl, centesimos, pctTexto } from "../_shared/regras/dinheiro.ts";
import { itensPorChave } from "../_shared/itens_catalogo.ts";

const OPERACAO = ["direcao", "operacoes"];
const FINANCEIRO = ["direcao", "financas"];
const VER = ["direcao", "operacoes", "financas"];
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const ZID_RE = /^[0-9A-Za-z_-]{1,40}$/;
const MONEY_RE = /^\d{1,12}(\.\d{1,2})?$/;
const QTD_RE = /^\d{1,9}(\.\d{1,3})?$/;
const DATA_RE = /^\d{4}-\d{2}-\d{2}$/;
/** Data AAAA-MM-DD que existe no calendario (30/02 e mes 13 nao passam). */
export const dataReal = (v: string) => {
  if (!DATA_RE.test(v)) return false;
  const t = Date.parse(`${v}T12:00:00Z`);
  return Number.isFinite(t) && new Date(t).toISOString().slice(0, 10) === v;
};
/** Dia de hoje no fuso da empresa (America/Sao_Paulo), AAAA-MM-DD. */
export const hojeSP = (agora = new Date()) => new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo", year: "numeric", month: "2-digit", day: "2-digit" }).format(agora);
/** Modo da baixa quando o valor difere do titulo: quitar (desconto/juros) ou parcial (o saldo vira novo titulo); exige o motivo. */
export function modoBaixa(corpo: Record<string, unknown>) {
  const modo = ["quitar", "parcial"].includes(String(corpo.modo)) ? String(corpo.modo) : null;
  const motivo = texto(corpo.motivo, 300);
  if (corpo.modo !== undefined && corpo.modo !== null && corpo.modo !== "" && !modo) throw new HttpError(400, "modo inválido: quitar ou parcial");
  // motivo opcional (decisao do Fernando em 23/12/2026): a baixa com valor diferente e permitida; o banco devolve o aviso
  return { p_modo: modo, p_motivo: motivo };
}
/** Erros do banco em linguagem simples (duplicidade e data impossivel). */
function traduzir(e: unknown): unknown {
  const msg = e instanceof Error ? e.message : "";
  if (/duplicate key|unique constraint|23505/i.test(msg)) return new HttpError(400, "já existe um registro igual (por exemplo, o mesmo fornecedor ou o mesmo lançamento)");
  if (/date\/time field value out of range|invalid input syntax for type date|22008/i.test(msg)) return new HttpError(400, "data inválida");
  return e;
}
const CATEGORIAS = ["servico_terceiro", "frete", "imposto", "despesa_fixa", "outro"];
const rpc = (fn: string, corpo: unknown) => servico(`/rest/v1/rpc/${fn}`, { method: "POST", body: JSON.stringify(corpo) });
const texto = (v: unknown, max: number) => (typeof v === "string" && v.trim() ? v.trim().slice(0, max) : null);
const exigir = (eu: Membro, papeis: string[]) => {
  if (!papeis.includes(eu.papel)) throw new HttpError(403, "seu perfil não pode fazer esta operação");
};
const cent = (v: unknown) => BigInt(Math.round(Number(v ?? 0) * 100));
const dataOuNulo = (v: unknown, nome: string) => {
  if (v === undefined || v === null || v === "") return null;
  if (!dataReal(String(v))) throw new HttpError(400, `${nome}: data inválida`);
  return String(v);
};

const FORN_LISTA = "id,codigo,nome,documento,categoria,contato_nome,telefone,email,cidade,uf,prazo_pagamento_dias,prazo_entrega_dias,condicao,zoho_vendor_id,estado,criado_em";
const FORN_COLS = `${FORN_LISTA},observacao,criado_por,atualizado_em`;
async function fornecedorMesmoMundo(eu: Membro, criadoPor: string) {
  return criadoPor === eu.user_id || (await idsTeste()).includes(criadoPor) === ehTeste(eu); // o autor sempre enxerga o que criou
}
async function fornecedorVisivel(eu: Membro, id: string) {
  if (!UUID_RE.test(id)) throw new HttpError(404, "fornecedor inexistente");
  const [f] = await servico(`/rest/v1/fornecedores?id=eq.${id}&select=${FORN_COLS}`);
  if (!f || !(await fornecedorMesmoMundo(eu, f.criado_por))) throw new HttpError(404, "fornecedor inexistente");
  return f;
}
async function salvarFornecedor(eu: Membro, chave: string, dados: Record<string, unknown>, id: string | null = null) {
  return await servico("/rest/v1/rpc/fornecedor_salvar", { method: "POST", body: JSON.stringify({ p: { chave: `${eu.user_id}:${chave}`, usuario: eu.user_id, id, dados } }) });
}

/** Caixa do pedido (Politica V1.1): posicao = recebido efetivo - compromissos (contas do pedido, pagas ou firmes). */
export async function caixaPedido(id: string, valorTotal: unknown) {
  const [parcelas, contas] = await Promise.all([
    servico(`/rest/v1/parcelas?pedido_id=eq.${id}&estado=eq.recebida&select=valor,valor_recebido`),
    servico(`/rest/v1/contas_pagar?pedido_id=eq.${id}&estado=neq.cancelada&select=valor,estado`),
  ]);
  const recebido = parcelas.reduce((s: bigint, p: { valor: string; valor_recebido: string | null }) => s + cent(p.valor_recebido ?? p.valor), 0n);
  const compromissos = contas.reduce((s: bigint, k: { valor: string }) => s + cent(k.valor), 0n);
  const e = exposicao(recebido - compromissos, cent(valorTotal));
  return {
    recebido: brl(recebido), compromissos: brl(compromissos), posicao: brl(e.posicao), exposicao: brl(e.exposicao),
    pct: e.pct === null ? null : pctTexto(centesimos(e.pct)), gatilho: e.gatilho, contas: contas.length,
    fonte: "Política V1.1 sec.4-9: posição = recebido efetivo − compromissos; exposição acima de 10% do contrato exige autorização da direção.",
  };
}

/** Ids dos pedidos do mesmo "mundo" de quem pede (robo de teste x real), pelo dono do pedido. */
export async function pedidosDoMundo(eu: Membro, ids: string[]): Promise<Set<string>> {
  const validos = [...new Set(ids)].filter((x) => UUID_RE.test(String(x)));
  if (!validos.length) return new Set();
  const donos = await servico(`/rest/v1/pedidos?id=in.(${validos.join(",")})&select=id,criado_por`);
  const testes = new Set(await idsTeste());
  return new Set(donos.filter((p: { criado_por: string }) => testes.has(p.criado_por) === ehTeste(eu)).map((p: { id: string }) => p.id));
}

/**
 * Faltas de estoque (pedidos confirmados sem reserva completa) destes itens, so dos pedidos do mundo de quem lancou a entrada:
 * a entrada de um robo nao completa reserva de pedido real (e vice-versa). O saldo usado pela reserva tambem e do mundo do pedido.
 */
export async function faltasDoMundo(eu: Membro, itens: string[]) {
  const alvo = new Set(itens);
  const faltas = (await rpc("fluxo_faltas", {})).filter((f: { item_id: string }) => alvo.has(f.item_id));
  const doMundo = await pedidosDoMundo(eu, faltas.map((f: { pedido_id: string }) => f.pedido_id));
  return faltas.filter((f: { pedido_id: string }) => doMundo.has(f.pedido_id)) as { pedido_id: string; numero: string; item_id: string }[];
}

/** Entrada de estoque completa sozinha as reservas dos pedidos confirmados (do mesmo mundo) que esperavam estes itens. */
export async function completarReservas(itens: string[], eu: Membro) {
  const faltas = await faltasDoMundo(eu, itens);
  const feitos: string[] = [];
  for (const f of faltas) {
    if (feitos.includes(f.pedido_id)) continue;
    await rpc("pedido_reservar", { p_pedido: f.pedido_id, p_usuario: eu.user_id });
    feitos.push(f.pedido_id);
  }
  return feitos.map((id) => faltas.find((f) => f.pedido_id === id)!.numero);
}

export async function rotearCompras(req: Request, partes: string[], eu: Membro, corpo: Record<string, unknown>, chave: string, vigiar: () => Promise<void>) {
  try {
    return await rotear(req, partes, eu, corpo, chave, vigiar);
  } catch (e) {
    throw traduzir(e);
  }
}

/** Compra (ou conta) do mesmo "mundo" de quem pede: real ve as reais; robo de teste ve as dele. */
async function mesmoMundo(eu: Membro, criadoPor: string | null | undefined) {
  if (!criadoPor || criadoPor === eu.user_id) return true;
  return (await idsTeste()).includes(criadoPor) === ehTeste(eu);
}

async function rotear(req: Request, partes: string[], eu: Membro, corpo: Record<string, unknown>, chave: string, vigiar: () => Promise<void>) {
  const [, a, b, c] = partes;
  const post = req.method === "POST";
  const q = new URL(req.url).searchParams;

  // ---------------------------------------------------------------- fornecedores proprios
  if (a === "fornecedores") {
    if (!post && !b) {
      exigir(eu, VER);
      const busca = String(q.get("busca") ?? "").replace(/[%*,()."]/g, " ").trim().slice(0, 60);
      const dig = busca.replace(/\D/g, "");
      const ors = busca ? [`nome.ilike.*${encodeURIComponent(busca)}*`, `codigo.ilike.*${encodeURIComponent(busca)}*`, `email.ilike.*${encodeURIComponent(busca)}*`, `cidade.ilike.*${encodeURIComponent(busca)}*`, ...(dig.length >= 4 ? [`telefone.like.*${dig}*`, `documento.like.*${dig}*`] : [])] : [];
      const estado = q.get("estado") === "inativo" ? "inativo" : "ativo";
      return { fornecedores: await servico(`/rest/v1/fornecedores?estado=eq.${estado}${ors.length ? `&or=(${ors.join(",")})` : ""}${await filtroAutor(eu)}&select=${FORN_LISTA}&order=nome&limit=500`) };
    }
    if (!post && b) {
      exigir(eu, VER);
      const f = await fornecedorVisivel(eu, b);
      const [compras, contas, historico] = await Promise.all([
        servico(`/rest/v1/compras?or=(fornecedor_id.eq.${b},fornecedor_nome.eq.${encodeURIComponent(`"${String(f.nome).replace(/"/g, "")}"`)})&select=id,numero,estado,valor_total,previsao_entrega,criado_em&order=criado_em.desc&limit=100`),
        servico(`/rest/v1/contas_pagar?or=(fornecedor_id.eq.${b},fornecedor.eq.${encodeURIComponent(`"${String(f.nome).replace(/"/g, "")}"`)})&select=id,numero,descricao,vencimento,valor,estado&order=vencimento.desc&limit=100`),
        servico(`/rest/v1/fornecedores_historico?fornecedor_id=eq.${b}&select=acao,detalhe,usuario,em&order=id.desc&limit=50`).then(comQuem),
      ]);
      const { criado_por: _c, ...fornecedor } = f;
      return { fornecedor, compras, contas, historico };
    }
    if (post && b === "zoho" && partes[3]) {
      exigir(eu, [...OPERACAO, ...FINANCEIRO]);
      const zid = partes[3];
      if (!ZID_RE.test(zid)) throw new HttpError(400, "fornecedor inválido");
      const [ja] = await servico(`/rest/v1/fornecedores?zoho_vendor_id=eq.${zid}&select=id,codigo,criado_por`);
      if (ja && (await fornecedorMesmoMundo(eu, ja.criado_por))) return { id: ja.id, codigo: ja.codigo, repetido: true };
      const [z] = await servico(`/rest/v1/zoho_registros?produto=eq.books&modulo=eq.contacts&zoho_id=eq.${zid}&select=dados`);
      if (!z) throw new HttpError(404, "fornecedor não encontrado no espelho do Zoho");
      const { dados, erros } = normalizarFornecedor(fornecedorDoZoho(z.dados));
      if (erros.length) throw new HttpError(400, erros.join(" "));
      return await salvarFornecedor(eu, chave, { ...dados, zoho_vendor_id: zid });
    }
    if (post) {
      exigir(eu, [...OPERACAO, ...FINANCEIRO]);
      const { dados, erros } = normalizarFornecedor(corpo, { parcial: Boolean(b) });
      if (erros.length) throw new HttpError(400, erros.join(" "));
      if (b) await fornecedorVisivel(eu, b);
      if (dados.documento) {
        const [dup] = await servico(`/rest/v1/fornecedores?documento=eq.${dados.documento}&select=id,codigo,nome,criado_por`);
        if (dup && dup.id !== b && (await fornecedorMesmoMundo(eu, dup.criado_por))) throw new HttpError(400, `já existe o fornecedor ${dup.codigo} (${dup.nome}) com este CPF/CNPJ`);
      }
      return await salvarFornecedor(eu, chave, dados, b ?? null);
    }
  }

  // ---------------------------------------------------------------- compras
  if (a === "compras" && !post) {
    exigir(eu, VER);
    if (!b) {
      const est = q.get("estado");
      const filtro = est && /^[a-z]{5,10}$/.test(est) ? `&estado=eq.${est}` : "";
      return { compras: await servico(`/rest/v1/compras?select=id,numero,fornecedor_nome,estado,valor_total,previsao_entrega,criado_em,recebida_em,pedido:pedidos(id,numero,cliente_nome)${filtro}${await filtroAutor(eu)}&order=criado_em.desc&limit=300`) };
    }
    if (b === "faltas") {
      const todas = await rpc("fluxo_faltas_compra", {});
      // faltas de pedidos dos robos de teste ficam so para o robo (e vice-versa)
      const pedidos = [...new Set(todas.map((f: { pedido_id: string }) => f.pedido_id))].filter((x) => UUID_RE.test(String(x)));
      const donos = pedidos.length ? await servico(`/rest/v1/pedidos?id=in.(${pedidos.join(",")})&select=id,criado_por`) : [];
      const testes = new Set(await idsTeste());
      const doMundo = new Set(donos.filter((p: { criado_por: string }) => testes.has(p.criado_por) === ehTeste(eu)).map((p: { id: string }) => p.id));
      const faltas = todas.filter((f: { pedido_id: string }) => doMundo.has(f.pedido_id));
      const ids = [...new Set(faltas.map((f: { item_id: string }) => f.item_id))] as string[];
      const cat = await itensPorChave(ids); // item do Zoho ou produto so do VEOS (PRD-xxxx)
      return { faltas: faltas.map((f: { item_id: string }) => ({ ...f, custo_zoho: cat.get(f.item_id)?.compra ?? null })) };
    }
    if (b === "fornecedores") {
      const [books, crm] = await Promise.all([
        servico("/rest/v1/zoho_registros?produto=eq.books&modulo=eq.contacts&excluido=is.false&dados->>contact_type=eq.vendor&select=zoho_id,nome&order=nome&limit=1000"),
        servico("/rest/v1/zoho_registros?produto=eq.crm&modulo=eq.Vendors&excluido=is.false&select=nome&order=nome&limit=1000"),
      ]);
      const proprios = await servico(`/rest/v1/fornecedores?estado=eq.ativo${await filtroAutor(eu)}&select=id,codigo,nome,zoho_vendor_id,prazo_pagamento_dias&order=nome&limit=1000`);
      const nomes = new Map<string, string | null>();
      for (const x of books) nomes.set(x.nome, x.zoho_id);
      for (const x of crm) if (!nomes.has(x.nome)) nomes.set(x.nome, null);
      const jaProprios = new Set(proprios.map((x: { nome: string }) => x.nome));
      return { fornecedores: [
        ...proprios.map((x: { id: string; codigo: string; nome: string; zoho_vendor_id: string | null; prazo_pagamento_dias: number | null }) => ({ id: x.id, codigo: x.codigo, nome: x.nome, zoho_id: x.zoho_vendor_id, prazo_pagamento_dias: x.prazo_pagamento_dias })),
        ...[...nomes].filter(([n]) => n && !jaProprios.has(n)).map(([nome, zoho_id]) => ({ nome, zoho_id })),
      ] };
    }
    if (!UUID_RE.test(b)) throw new HttpError(400, "compra inválida");
    // historico sem embed de membros (a tabela nao tem chave estrangeira para membros): o nome vem do comQuem
    const [[compra], itens, contas, historico] = await Promise.all([
      servico(`/rest/v1/compras?id=eq.${b}&select=*,pedido:pedidos(id,numero,cliente_nome)`),
      servico(`/rest/v1/compra_itens?compra_id=eq.${b}&select=*&order=ordem`),
      servico(`/rest/v1/contas_pagar?compra_id=eq.${b}&select=*&order=numero`),
      servico(`/rest/v1/compras_historico?compra_id=eq.${b}&select=acao,detalhe,em,usuario&order=id`).then(comQuem),
    ]);
    if (!compra || !(await mesmoMundo(eu, compra.criado_por))) throw new HttpError(404, "compra inexistente");
    return { compra, itens, contas, historico: historico.map(({ usuario: _u, ...h }: Record<string, unknown>) => h) };
  }
  if (a === "compras" && post && !b) {
    exigir(eu, OPERACAO);
    const proprio = corpo.fornecedor_id ? await fornecedorVisivel(eu, String(corpo.fornecedor_id)) : null;
    const fornecedor = proprio ? String(proprio.nome) : texto(corpo.fornecedor_nome, 200);
    if (!fornecedor) throw new HttpError(400, "informe o fornecedor");
    const itens = Array.isArray(corpo.itens) ? corpo.itens.slice(0, 100) : [];
    const parcelas = Array.isArray(corpo.parcelas) ? corpo.parcelas.slice(0, 24) : [];
    for (const [i, it] of itens.entries()) {
      if (!ZID_RE.test(String(it?.item_id))) throw new HttpError(400, `item ${i + 1}: produto inválido`);
      if (!QTD_RE.test(String(it.quantidade)) || Number(it.quantidade) <= 0) throw new HttpError(400, `item ${i + 1}: quantidade inválida`);
      if (!MONEY_RE.test(String(it.custo_unit))) throw new HttpError(400, `item ${i + 1}: custo unitário inválido`);
    }
    for (const [i, p] of parcelas.entries()) {
      if (!dataReal(String(p?.vencimento))) throw new HttpError(400, `parcela ${i + 1}: vencimento inválido`);
      if (!MONEY_RE.test(String(p.valor)) || Number(p.valor) <= 0) throw new HttpError(400, `parcela ${i + 1}: valor inválido`);
    }
    const ids = [...new Set(itens.map((it: { item_id: string }) => it.item_id))];
    const nomes = await itensPorChave(ids as string[]); // item do Zoho ou produto so do VEOS (PRD-xxxx)
    const falta = ids.find((x) => !nomes.has(x as string));
    if (falta) throw new HttpError(400, `produto ${falta} não está no catálogo`);
    const pedido = texto(corpo.pedido_id, 36);
    if (pedido && !UUID_RE.test(pedido)) throw new HttpError(400, "pedido inválido");
    // pedido do outro mundo (robo x real) nao existe para quem compra
    if (pedido && !(await pedidosDoMundo(eu, [pedido])).has(pedido)) throw new HttpError(400, "pedido inexistente ou cancelado");
    const r = await rpc("compra_criar", { p: {
      chave: `${eu.user_id}:${chave}`, usuario: eu.user_id, fornecedor_nome: fornecedor, fornecedor_zoho_id: texto(corpo.fornecedor_zoho_id, 40), pedido_id: pedido,
      previsao_entrega: dataOuNulo(corpo.previsao_entrega, "previsão de entrega"), observacao: texto(corpo.observacao, 1000),
      // grava a chave CANONICA do estoque: o codigo PRD de um produto ligado ao Zoho vira o item do Zoho (o mesmo que os pedidos reservam)
      itens: itens.map((it: Record<string, unknown>) => { const cat = nomes.get(String(it.item_id))!; return { item_id: cat.chave, nome: cat.nome, quantidade: it.quantidade, custo_unit: it.custo_unit }; }),
      parcelas: parcelas.map((p: Record<string, unknown>) => ({ vencimento: p.vencimento, valor: p.valor })),
    } });
    if (proprio && !r.repetido) await servico(`/rest/v1/compras?id=eq.${r.id}`, { method: "PATCH", body: JSON.stringify({ fornecedor_id: proprio.id }) });
    if (proprio && !r.repetido) await servico(`/rest/v1/contas_pagar?compra_id=eq.${r.id}`, { method: "PATCH", body: JSON.stringify({ fornecedor_id: proprio.id }) });
    await vigiar();
    return r;
  }
  if (a === "compras" && post && b && UUID_RE.test(b)) {
    exigir(eu, OPERACAO);
    // compra do outro mundo (robo x real) nao existe para quem pede
    const [dona] = await servico(`/rest/v1/compras?id=eq.${b}&select=criado_por`);
    if (!dona || !(await mesmoMundo(eu, dona.criado_por))) throw new HttpError(404, "compra inexistente");
    if (c === "encerrar") {
      // recebida em parte e o resto nao vem: encerra o saldo e diminui as contas abertas da compra
      const motivo = texto(corpo.motivo, 500);
      if (!motivo) throw new HttpError(400, "informe o motivo do encerramento");
      const r = await rpc("compra_encerrar_saldo", { p_compra: b, p_usuario: eu.user_id, p_motivo: motivo });
      await vigiar();
      return r;
    }
    if (c === "receber") {
      const itens = (Array.isArray(corpo.itens) ? corpo.itens : []).slice(0, 100).map((it: Record<string, unknown>, i: number) => {
        if (!/^\d{1,3}$/.test(String(it?.ordem)) || !QTD_RE.test(String(it.quantidade))) throw new HttpError(400, `linha ${i + 1}: quantidade inválida`);
        return { ordem: Number(it.ordem), quantidade: it.quantidade };
      });
      const r = await rpc("compra_receber", { p: { compra_id: b, usuario: eu.user_id, chave: `${eu.user_id}:${chave}`, itens } });
      const completados = r.repetido ? [] : await completarReservas(r.itens ?? [], eu);
      await vigiar();
      return { ...r, reservas_completadas: completados };
    }
    if (c === "cancelar") {
      const r = await rpc("compra_cancelar", { p_compra: b, p_usuario: eu.user_id, p_motivo: texto(corpo.motivo, 500) });
      await vigiar();
      return r;
    }
  }

  // ---------------------------------------------------------------- lancamento avulso (despesa ou receita, sem orcamento)
  if (a === "avulsos" && !post) {
    exigir(eu, FINANCEIRO);
    // o que a tela precisa para lancar: categorias e os centros de custo ja usados (mais os setores)
    const [plano, p, r] = await Promise.all([servico("/rest/v1/plano_contas?ativo=is.true&select=codigo,nome,grupo,natureza&order=codigo"),
      servico(`/rest/v1/contas_pagar?centro_custo=not.is.null${await filtroAutor(eu)}&select=centro_custo&limit=2000`), servico(`/rest/v1/contas_receber?centro_custo=not.is.null${await filtroAutor(eu)}&select=centro_custo&limit=2000`)]);
    return { plano, centros: [...new Set([...p, ...r].map((x: { centro_custo: string }) => x.centro_custo))].sort() };
  }
  if (a === "avulsos" && post && !b) {
    exigir(eu, FINANCEIRO);
    const natureza = String(corpo.natureza ?? ""), linhas = Array.isArray(corpo.linhas) ? corpo.linhas as Record<string, unknown>[] : [];
    if (!["despesa", "receita"].includes(natureza)) throw new HttpError(400, "diga se é despesa ou receita");
    const proprio = natureza === "despesa" && corpo.fornecedor_id ? await fornecedorVisivel(eu, String(corpo.fornecedor_id)) : null;
    const descricao = texto(corpo.descricao, 280), pessoa = proprio ? String(proprio.nome) : texto(corpo.pessoa, 200) ?? descricao?.slice(0, 200);
    if (!descricao) throw new HttpError(400, "diga o que é (descrição)");
    if (!linhas.length || linhas.length > 120) throw new HttpError(400, "informe de 1 a 120 parcelas");
    let cliente: string | null = null;
    if (natureza === "receita" && corpo.cliente_id) {
      const [c] = UUID_RE.test(String(corpo.cliente_id)) ? await servico(`/rest/v1/clientes?id=eq.${corpo.cliente_id}&select=id,criado_por`) : [];
      if (!c || !(await mesmoMundo(eu, c.criado_por))) throw new HttpError(404, "cliente inexistente");
      cliente = c.id;
    }
    const prontas = linhas.map((l, i) => {
      const onde = linhas.length > 1 ? `parcela ${i + 1}: ` : "";
      if (!dataReal(String(l?.vencimento))) throw new HttpError(400, `${onde}data inválida`);
      if (!MONEY_RE.test(String(l.valor)) || Number(l.valor) <= 0) throw new HttpError(400, `${onde}valor inválido`);
      const baixa = l.baixa_em ? String(l.baixa_em) : null;
      if (baixa && (!dataReal(baixa) || baixa > hojeSP())) throw new HttpError(400, `${onde}o que já foi pago ou recebido não pode ter data no futuro`);
      return { vencimento: l.vencimento, valor: l.valor, ...(baixa ? { baixa_em: baixa } : {}) };
    });
    // sem lancar em dobro: o banco confere antes de gravar e devolve { ja_existe } (repetir = a pessoa disse que e outro; perguntar = quem lanca e uma IA)
    const r = await rpc("lancamento_avulso_conferido", { p: { repetir: corpo.repetir === true, perguntar: corpo.perguntar === true, chave: `${eu.user_id}:${chave}`, usuario: eu.user_id, natureza, descricao, pessoa, cliente_id: cliente, fornecedor_id: proprio?.id ?? null, plano_conta: texto(corpo.plano_conta, 10) ?? (natureza === "receita" ? "1.9" : "4.9"), centro_custo: texto(corpo.centro_custo, 80), observacao: texto(corpo.observacao, 500), linhas: prontas } });
    if (!r.ja_existe) await vigiar();
    return r;
  }
  if (a === "contas-receber" && !post) {
    exigir(eu, FINANCEIRO);
    const est = ["aberta", "recebida", "cancelada", "vivas"].includes(q.get("estado") ?? "") ? q.get("estado") : "aberta"; // vivas = em aberto e recebidas (o painel)
    return { contas: await servico(`/rest/v1/contas_receber?estado=${est === "vivas" ? "neq.cancelada" : `eq.${est}`}${await filtroAutor(eu)}&select=*&order=${est === "recebida" ? "recebido_em.desc" : "vencimento"}&limit=${est === "vivas" ? 2000 : 500}`) };
  }
  if (a === "contas-receber" && post && b && UUID_RE.test(b)) {
    exigir(eu, FINANCEIRO);
    const [dona] = await servico(`/rest/v1/contas_receber?id=eq.${b}&select=criado_por`);
    if (!dona || !(await mesmoMundo(eu, dona.criado_por))) throw new HttpError(404, "conta inexistente");
    const motivo = texto(corpo.motivo, 500);
    let r;
    if (c === "receber") {
      if (!dataReal(String(corpo.data))) throw new HttpError(400, "data do recebimento inválida");
      if (String(corpo.data) > hojeSP()) throw new HttpError(400, "a data do recebimento não pode ser no futuro");
      if (!MONEY_RE.test(String(corpo.valor)) || Number(corpo.valor) <= 0) throw new HttpError(400, "valor recebido inválido");
      r = await rpc("conta_receber_receber", { p_conta: b, p_data: corpo.data, p_valor: corpo.valor, p_usuario: eu.user_id, ...modoBaixa(corpo) });
    } else if (c === "ligar") {
      // o dinheiro deste lancamento vem de uma venda que o painel ja conta (orcamento do Zoho ou do VEOS); sem venda = desligar
      const venda = texto(corpo.venda, 40);
      if (venda) {
        if (!/^[A-Za-z]{2,5}-?[A-Za-z]?\d{1,9}$/.test(venda)) throw new HttpError(400, "número da venda inválido");
        const n = encodeURIComponent(venda), [z, v] = await Promise.all([servico(`/rest/v1/zoho_registros?produto=eq.books&modulo=eq.estimates&excluido=is.false&dados->>estimate_number=eq.${n}&select=zoho_id&limit=1`),
          servico(`/rest/v1/comercial_orcamentos?numero=eq.${n}${await filtroAutor(eu)}&select=id&limit=1`)]);
        if (!z.length && !v.length) throw new HttpError(404, `não achei a venda ${venda}`);
      }
      return await rpc("conta_receber_ligar", { p_conta: b, p_venda: venda, p_usuario: eu.user_id });
    } else if (c === "cancelar" || c === "estorno") {
      if (!motivo) throw new HttpError(400, "informe o motivo");
      r = await rpc(c === "cancelar" ? "conta_receber_cancelar" : "conta_receber_estornar", { p_conta: b, p_usuario: eu.user_id, p_motivo: motivo });
    } else throw new HttpError(404, "rota inexistente");
    await vigiar();
    return r;
  }

  // ---------------------------------------------------------------- contas a pagar
  if (a === "contas-pagar" && !post) {
    exigir(eu, FINANCEIRO);
    const est = ["aberta", "paga", "cancelada"].includes(q.get("estado") ?? "") ? q.get("estado") : "aberta";
    const ordem = est === "paga" ? "pago_em.desc" : "vencimento";
    return { contas: await servico(`/rest/v1/contas_pagar?estado=eq.${est}${await filtroAutor(eu)}&select=*,compra:compras(id,numero),pedido:pedidos(id,numero,cliente_nome)&order=${ordem}&limit=500`) };
  }
  if (a === "contas-pagar" && post && !b) {
    exigir(eu, FINANCEIRO);
    const proprio = corpo.fornecedor_id ? await fornecedorVisivel(eu, String(corpo.fornecedor_id)) : null;
    const descricao = texto(corpo.descricao, 300), fornecedor = proprio ? String(proprio.nome) : texto(corpo.fornecedor, 200);
    if (!descricao || !fornecedor) throw new HttpError(400, "informe descrição e fornecedor");
    if (!CATEGORIAS.includes(String(corpo.categoria))) throw new HttpError(400, "categoria inválida");
    if (!dataReal(String(corpo.vencimento))) throw new HttpError(400, "vencimento inválido");
    if (!MONEY_RE.test(String(corpo.valor)) || Number(corpo.valor) <= 0) throw new HttpError(400, "valor inválido");
    const pedido = texto(corpo.pedido_id, 36);
    if (pedido && !UUID_RE.test(pedido)) throw new HttpError(400, "pedido inválido");
    const r = await rpc("conta_pagar_criar", { p: { chave: `${eu.user_id}:${chave}`, usuario: eu.user_id, descricao, fornecedor, categoria: corpo.categoria, vencimento: corpo.vencimento, valor: corpo.valor, pedido_id: pedido } });
    if (proprio && !r.repetido) await servico(`/rest/v1/contas_pagar?id=eq.${r.id}`, { method: "PATCH", body: JSON.stringify({ fornecedor_id: proprio.id }) });
    await vigiar();
    return r;
  }
  if (a === "contas-pagar" && post && b && UUID_RE.test(b)) {
    exigir(eu, FINANCEIRO);
    // conta do outro mundo (robo x real) nao existe para quem pede
    const [dona] = await servico(`/rest/v1/contas_pagar?id=eq.${b}&select=criado_por`);
    if (!dona || !(await mesmoMundo(eu, dona.criado_por))) throw new HttpError(404, "conta inexistente");
    let r;
    if (c === "pagar") {
      if (!dataReal(String(corpo.data))) throw new HttpError(400, "data do pagamento inválida");
      if (String(corpo.data) > hojeSP()) throw new HttpError(400, "a data do pagamento não pode ser no futuro");
      if (!MONEY_RE.test(String(corpo.valor)) || Number(corpo.valor) <= 0) throw new HttpError(400, "valor pago inválido");
      r = await rpc("conta_pagar_pagar", { p_conta: b, p_data: corpo.data, p_valor: corpo.valor, p_usuario: eu.user_id, ...modoBaixa(corpo) });
    } else if (c === "cancelar") {
      r = await rpc("conta_pagar_cancelar", { p_conta: b, p_usuario: eu.user_id, p_motivo: texto(corpo.motivo, 500) });
    } else if (c === "estorno") {
      // estorno do pagamento (so direcao e financas): reabre a conta, desfaz a conciliacao ligada e fica no historico
      const motivo = texto(corpo.motivo, 500);
      if (!motivo) throw new HttpError(400, "informe o motivo do estorno");
      r = await rpc("conta_pagar_estornar", { p_conta: b, p_usuario: eu.user_id, p_motivo: motivo });
    } else throw new HttpError(404, "rota inexistente");
    await vigiar();
    return r;
  }
  if (a === "caixa" && !post) {
    exigir(eu, FINANCEIRO);
    const hoje = new Date(Date.now() - 3 * 3600_000); // mes do Brasil: na noite do dia 31 ainda e o mes que esta acabando
    const de = new Date(Date.UTC(hoje.getUTCFullYear(), hoje.getUTCMonth() - 2, 1)).toISOString().slice(0, 10);
    const ate = new Date(Date.UTC(hoje.getUTCFullYear(), hoje.getUTCMonth() + 6, 1)).toISOString().slice(0, 10);
    // real ve so os numeros reais; o robo de teste so os dele (migracao 20261223000100)
    return { ...(await rpc("caixa_previsao", { p_de: de, p_ate: ate, p_teste: ehTeste(eu) })), mes_atual: hoje.toISOString().slice(0, 7) };
  }
  throw new HttpError(404, "rota inexistente");
}
