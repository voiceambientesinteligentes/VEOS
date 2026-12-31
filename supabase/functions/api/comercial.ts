// SETOR COMERCIAL na funcao "api".
//   GET  /comercial/base                   leitura da base real (orcamentos do Zoho): segmentos, especificadores, concentracao
//   GET  /comercial/implantacao            estado de cada item da implantacao do setor
//   POST /comercial/implantacao/:codigo    {estado: a_fazer|em_andamento|feito|nao_se_aplica, evidencia}
//   GET  /comercial/cadencias              registros reais em cadencia, toques abertos e rascunhos
//   POST /comercial/bloqueio               {contato: e-mail ou telefone, motivo}: quem pediu para sair
//   GET  /comercial/orcamentos[?busca=&estado=&aguardando=direcao]  orcamentos proprios do VEOS (so a versao vigente de cada
//                                          serie), mais recentes primeiro, com a alcada; aguardando=direcao = fila da direcao
//   POST /comercial/orcamentos/:id/devolver {motivo}: so a direcao; volta a rascunho e avisa quem criou
//   GET  /comercial/orcamentos/:id         orcamento completo (cabecalho + itens), de qualquer versao
//   POST /comercial/orcamentos             {cliente_nome, itens:[...], valor_total, ...}: cria ou versiona (CSO-04)
//   POST /comercial/orcamentos/:id/situacao {estado: enviado|recusado|expirado|cancelado|rascunho, motivo?} (aceito: POST /fluxo/pedidos {orcamento_veos_id})
//   POST /comercial/orcamentos/:id/aprovar  {observacao?}: a direcao aprova a alcada (grava quem e quando)
//   GET  /comercial/negocios[?busca=]       negocios abertos do funil (oportunidades) para ligar ao orcamento
//   GET  /comercial/canais                  nomes dos canais de venda (sem percentuais) para escolher no orcamento
// ALCADA (Politica V1) calculada AQUI com o mesmo dominio da tela (orcamento.js: alcadaServidor) e os parametros do CFO,
// gravada em resumo.alcada/precisa_direcao. Se exigir a direcao: so a direcao marca "enviado" e gera o pedido, ou a direcao
// aprova antes. Quem nao e direcao/financas recebe so a faixa e a alcada (os parametros e a margem nao saem do servidor).
//   GET  /comercial/clientes[?busca=]      clientes do VEOS (cadastro proprio)
//   GET  /comercial/clientes/:id           ficha: dados, orcamentos, pedidos, oportunidades e historico
//   POST /comercial/clientes[/:id]         cria / altera (parcial)
//   .../clientes/:id/(cadastro|arquivos)   cadastro completo: checklist, dados extras e arquivos (ver cadastro_cliente.ts)
//   POST /comercial/clientes/zoho/:zid     cria o cliente a partir de um contato do Zoho Books (ou devolve o existente)
//   GET  /comercial/retomar[?busca=]       orcamentos antigos do Zoho nao fechados (rascunho, enviado, expirado, recusado)
//   GET  /comercial/retomar/:zid           itens do orcamento antigo ligados ao catalogo do VEOS, para virar orcamento novo
// Conteudo (itens, cadencias, canais, donos das metas) em apps/web/js/domain/comercial.js.
// deno-lint-ignore-file no-explicit-any
import { comQuem, HttpError, lerCorpo, type Membro, registrarAcesso, servico } from "../_shared/banco.ts";
import { baseComercial, cadenciaDoRegistro, CADENCIAS, IMPLANTACAO } from "../_shared/dominio/comercial.js";
import { clienteDoZoho, normalizarCliente } from "../_shared/dominio/clientes.js";
import { cadastroCompleto, rotearCadastroCliente } from "./cadastro_cliente.ts";
import { contatoDoRegistro } from "../_shared/comercial_vigia.ts";
import { ehTeste, filtroAutor, idsTeste } from "../_shared/teste.ts";
import { rbt12 } from "../_shared/zoho.ts";
import { enviarPush } from "../_shared/push.ts";
import { parametros } from "../_shared/dominio/formulario_cfo.js";
import { diagnosticoParams, impostosSimulados } from "../_shared/dominio/cfo_cenarios.js";
import { alcadaServidor, conferirTotal, precoDoProduto, REGRA_ALCADA, resumoParaPerfil, situacaoAprovacao, vDoCanal } from "../_shared/dominio/orcamento.js";
import { chaveDeEstoque } from "../_shared/itens_catalogo.ts";

const CADASTRAR = ["direcao", "vendas", "financas", "marketing", "posvenda"];
const DATA_RE = /^\d{4}-\d{2}-\d{2}$/;
const CLIENTE_COLS = "id,codigo,tipo,nome,documento,contato_nome,telefone,email,cidade,uf,endereco_obra,tipo_imovel,fase_obra,origem,parceiro,aceita_contato,observacao,cadastro,zoho_contact_id,estado,criado_por,criado_em,atualizado_em";
// alcada/faixa/precisa_direcao: so o resultado da conferencia (sem margem nem custo), para a lista e a fila da direcao
const ORC_COLS = "id,numero,versao,serie,cliente_id,cliente_nome,referencia,condicao,estado,valor_total,desconto,validade,prazo_execucao,enviado_em,decidido_em,motivo_recusa,pedido_id,criado_em,atualizado_em,impostos,ajuste,"
  + "alcada:resumo->>alcada,faixa:resumo->>faixa,precisa_direcao:resumo->>precisa_direcao,aprovado_em,devolvido_em,motivo_devolucao";
const limparBusca = (v: unknown) => String(v ?? "").replace(/[%*,()."]/g, " ").trim().slice(0, 60);

/** O usuario so enxerga clientes/orcamentos do proprio "mundo" (real ou robo de teste). */
export async function visivel(eu: Membro, criadoPor: string) {
  if (criadoPor === eu.user_id) return true; // o autor sempre enxerga o que criou (cache de robos pode estar velho)
  const ids = await idsTeste();
  return ids.includes(criadoPor) === ehTeste(eu);
}
async function clienteVisivel(eu: Membro, id: string) {
  if (!UUID_RE.test(id)) throw new HttpError(404, "cliente inexistente");
  const [c] = await servico(`/rest/v1/clientes?id=eq.${id}&select=${CLIENTE_COLS}`);
  if (!c || !(await visivel(eu, c.criado_por))) throw new HttpError(404, "cliente inexistente");
  return c;
}
async function salvarCliente(eu: Membro, chave: string, dados: Record<string, unknown>, id: string | null = null) {
  return await servico("/rest/v1/rpc/cliente_salvar", { method: "POST", body: JSON.stringify({ p: { chave: `${eu.user_id}:${chave}`, usuario: eu.user_id, id, dados } }) });
}

const VER = ["direcao", "financas", "vendas", "marketing", "posvenda"];
const MARCAR = ["direcao", "vendas", "marketing", "posvenda", "tecnologia", "secretaria", "pessoas"];
const COMERCIAL = ["direcao", "vendas", "financas"];
const CHAVE_RE = /^[A-Za-z0-9-]{16,64}$/;
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const ZID_RE = /^[0-9A-Za-z_-]{1,40}$/;
const MONEY_RE = /^\d{1,12}(\.\d{1,2})?$/;
const QTD_RE = /^-?\d{1,9}(\.\d{1,3})?$/;
const exigir = (eu: Membro, papeis: string[]) => { if (!papeis.includes(eu.papel)) throw new HttpError(403, "seu perfil não pode fazer esta operação no comercial"); };
const texto = (v: unknown, max: number) => (typeof v === "string" && v.trim() ? v.trim().slice(0, max) : null);
const ITENS = new Map(IMPLANTACAO.flatMap((g: any) => g.itens.map((i: any) => [i.codigo, i])));

/** Itens validados no mesmo formato usado pelo pedido (fluxo.ts): tipo, quantidade, preco/custo unitario. */
function validarItensOrcamento(itens: unknown): Record<string, any>[] {
  const lista = (Array.isArray(itens) ? itens : []).map((i: Record<string, any>, k: number) => {
    if (!["produto", "servico"].includes(i.tipo)) throw new HttpError(400, `item ${k + 1}: tipo inválido`);
    if (!QTD_RE.test(String(i.quantidade)) || Number(i.quantidade) < 0) throw new HttpError(400, `item ${k + 1}: quantidade inválida`);
    if (!MONEY_RE.test(String(i.preco_unit ?? "0"))) throw new HttpError(400, `item ${k + 1}: preço inválido`);
    if (i.custo_unit !== null && i.custo_unit !== undefined && !/^\d{1,12}(\.\d{1,4})?$/.test(String(i.custo_unit))) throw new HttpError(400, `item ${k + 1}: custo inválido`);
    if (i.item_id && !ZID_RE.test(String(i.item_id))) throw new HttpError(400, `item ${k + 1}: item inválido`);
    if (i.produto_id && !UUID_RE.test(String(i.produto_id))) throw new HttpError(400, `item ${k + 1}: produto inválido`);
    return { secao: texto(i.secao, 200), item_id: i.item_id ?? null, produto_id: i.produto_id ?? null, nome: String(i.nome ?? "Item").slice(0, 300), descricao: texto(i.descricao, 2000),
      tipo: i.tipo, quantidade: String(i.quantidade), unidade: texto(i.unidade, 20), preco_unit: String(i.preco_unit ?? "0"), custo_unit: i.custo_unit ?? null };
  });
  if (!lista.length || lista.length > 300) throw new HttpError(400, "o orçamento precisa de 1 a 300 itens");
  if (lista.every((i) => Number(i.quantidade) === 0)) throw new HttpError(400, "todos os itens estão com quantidade 0");
  return lista;
}

/** Produto do catalogo sem item_id (API, IA, MCP): usa a chave de estoque do produto, para o pedido reservar e baixar o estoque. */
async function completarChaveDeEstoque(itens: Record<string, any>[]) {
  const ids = [...new Set(itens.filter((i) => i.produto_id && !i.item_id).map((i) => String(i.produto_id)))];
  if (!ids.length) return itens;
  const prods = await servico(`/rest/v1/produtos?id=in.(${ids.join(",")})&select=id,codigo,zoho_item_id`);
  const por = new Map(prods.map((p: any) => [p.id, p]));
  return itens.map((i, k) => {
    if (!i.produto_id || i.item_id) return i;
    const p: any = por.get(String(i.produto_id));
    if (!p) throw new HttpError(400, `item ${k + 1}: produto não encontrado no catálogo`);
    return { ...i, item_id: chaveDeEstoque(p) };
  });
}

const CODIGO_RE = /^[A-Z]{2,5}-[0-9A-Z-]{2,40}$/;
const listaTexto = (ids: string[]) => ids.map((x) => `"${x.replace(/"/g, "")}"`).join(",");
/**
 * Custo do catalogo de cada item (produtos.custo_ultimo), pelo produto_id e pela chave de estoque (item do Zoho ou
 * codigo PRD), para a alcada do servidor nao depender do custo digitado (orcamento.js: custosConferidos).
 * custo_catalogo: undefined = fora do catalogo; null = produto sem custo; com os dois (produto e item), vale o maior.
 */
export async function comCustoDoCatalogo<T extends Record<string, any>>(itens: T[]): Promise<(T & { custo_catalogo?: number | null })[]> {
  const pids = [...new Set(itens.map((i) => String(i.produto_id ?? "")).filter((x) => UUID_RE.test(x)))];
  const chaves = [...new Set(itens.map((i) => String(i.item_id ?? "")).filter((x) => x && ZID_RE.test(x)))];
  const codigos = chaves.filter((x) => CODIGO_RE.test(x)), zoho = chaves.filter((x) => !CODIGO_RE.test(x));
  const [pp, pz, pc]: any[][] = await Promise.all([
    pids.length ? servico(`/rest/v1/produtos?id=in.(${pids.join(",")})&select=id,custo_ultimo,origem,tipo`) : [],
    zoho.length ? servico(`/rest/v1/produtos?zoho_item_id=in.(${listaTexto(zoho)})&situacao=neq.excluido&select=zoho_item_id,custo_ultimo,origem,tipo`) : [],
    codigos.length ? servico(`/rest/v1/produtos?codigo=in.(${listaTexto(codigos)})&situacao=neq.excluido&select=codigo,custo_ultimo,origem,tipo`) : [],
  ]);
  const custo = (v: unknown) => (v === null || v === undefined || !Number.isFinite(Number(v)) ? null : Number(v));
  // o produto importado (AliExpress) entra com o fator de importacao; o resto, com o custo do cadastro
  const doCadastro = (p: Record<string, any>) => (p.origem === "aliexpress" && custo(p.custo_ultimo) !== null ? precoDoProduto(p).custo ?? custo(p.custo_ultimo) : custo(p.custo_ultimo));
  const porId = new Map(pp.map((p) => [p.id, doCadastro(p)]));
  const porChave = new Map<string, number | null>([...pz.map((p) => [String(p.zoho_item_id), doCadastro(p)] as [string, number | null]), ...pc.map((p) => [String(p.codigo), doCadastro(p)] as [string, number | null])]);
  return itens.map((i) => {
    const achados = [i.produto_id && porId.has(String(i.produto_id)) ? porId.get(String(i.produto_id)) : undefined, i.item_id && porChave.has(String(i.item_id)) ? porChave.get(String(i.item_id)) : undefined].filter((x) => x !== undefined) as (number | null)[];
    if (!achados.length) return { ...i };
    const numeros = achados.filter((x) => x !== null) as number[];
    return { ...i, custo_catalogo: numeros.length ? Math.max(...numeros) : null };
  });
}

/** Alcada recalculada de um orcamento gravado (itens do banco, canal do resumo). */
async function recalcularAlcada(o: Record<string, any>) {
  const itens = await servico(`/rest/v1/comercial_orcamento_itens?orcamento_id=eq.${o.id}&select=nome,tipo,quantidade,unidade,preco_unit,custo_unit,produto_id,item_id&order=ordem`);
  const canal = typeof o.resumo?.canal === "string" ? o.resumo.canal : null;
  const [cli] = o.cliente_id ? await servico(`/rest/v1/clientes?id=eq.${o.cliente_id}&select=parceiro`) : [null];
  const extrasPct = Number(o.resumo?.extras_pct) > 0 ? Number(o.resumo.extras_pct) : null;
  const params = await parametrosPolitica(canal, { exigirRt: Boolean(cli?.parceiro), extras_pct: extrasPct });
  return { ...(await alcadaConferida(itens, Number(o.valor_total), params)), origem: "servidor", canal, canal_usado: params.canal_usado ?? null, ...(extrasPct ? { extras_pct: extrasPct } : {}), recalculado: true };
}

/** Alcada do servidor com o custo conferido pelo catalogo (sempre por aqui: nunca alcadaServidor com o custo digitado). */
export async function alcadaConferida(itens: Record<string, any>[], valorTotal: number, params: Record<string, unknown>, opcoes: { tabela?: number | null } = {}) {
  return alcadaServidor(await comCustoDoCatalogo(itens), valorTotal, params, opcoes);
}

/** Respostas vigentes do Formulario do CFO -> parametros(). */
async function parametrosCfo() {
  const linhas = await servico("/rest/v1/rpc/formulario_vigente", { method: "POST", body: JSON.stringify({ p_formulario: "cfo" }) });
  const respostas: Record<string, unknown> = {};
  for (const l of linhas ?? []) respostas[l.secao] = { dados: l.dados, em: l.em, versoes: l.versoes };
  return parametros(respostas) as any;
}

/**
 * Parametros da Politica V1 (Formulario do CFO + impostos), os mesmos que o montador usa para quem ve o CFO. Nunca saem do servidor.
 * v pelo canal (orcamento.js: vDoCanal): sem canal, o mais restritivo; rt/comissao/extras da negociacao nunca baixam o v.
 */
export async function parametrosPolitica(canal: string | null = null, extra: { rt_pct?: unknown; comissao_pct?: unknown; extras_pct?: unknown; exigirRt?: boolean } = {}) {
  try {
    const [p, rb] = await Promise.all([parametrosCfo(), rbt12()]);
    const dp: any = diagnosticoParams(p, impostosSimulados(rb) ?? impostosSimulados({ valor: 0 }));
    const vc = vDoCanal(p, canal, extra);
    return { tProduto: dp.params.tProduto, tServico: dp.params.tServico, v: vc.v, canal_usado: vc.canal, canal_aviso: vc.aviso ?? null, custoHora: p.hora?.custoHora ?? null };
  } catch (e) {
    // sem parametros a margem fica "nao resolvida" e a alcada exige a direcao (nunca libera por falha)
    console.error("parametros da politica", e);
    return { tProduto: null, tServico: null, v: 0, custoHora: null };
  }
}

const ALCADA_TXT: Record<string, string> = { DIRECAO: "direção", "NAO RESOLVIDO": "margem não resolvida", "EXCEPCIONAL - NOVA ANALISE INTEGRAL": "excepcional: nova análise integral", EXTRAORDINARIA: "extraordinária" };

/**
 * Trava da alcada: se a Politica exige a direcao, so a direcao faz `acao` (marcar enviado, gerar pedido) ou o orcamento
 * precisa estar aprovado por ela. Orcamento antigo (resumo vindo da tela, ou do servidor com uma regra mais antiga, que
 * usava o custo digitado): recalcula com os itens gravados e o custo do catalogo.
 */
export async function exigirAlcada(eu: Membro, o: Record<string, any>, acao: string) {
  if (eu.papel === "direcao" || o.aprovado_em) return;
  let resumo = o.resumo ?? {};
  if (resumo.origem !== "servidor" || resumo.regra !== REGRA_ALCADA) resumo = await recalcularAlcada(o);
  if (!situacaoAprovacao(resumo, o).bloqueia) return;
  const nivel = ALCADA_TXT[String(resumo.alcada)] ?? String(resumo.alcada ?? "margem não resolvida").toLowerCase();
  throw new HttpError(403, `Este orçamento precisa de aprovação da direção antes de ${acao} (alçada: ${nivel}). Peça a um diretor para aprovar na ficha do orçamento.`);
}

/** Aviso no aparelho (Web Push) para estas pessoas; robo de teste nunca recebe. Falha aqui nao desfaz nada. */
async function pushPara(userIds: string[], aviso: { titulo: string; corpo: string; href: string; tag: string }) {
  try {
    const testes = await idsTeste();
    const alvo = [...new Set(userIds)].filter((u) => UUID_RE.test(u) && !testes.includes(u));
    if (!alvo.length) return;
    const inscricoes = await servico(`/rest/v1/push_inscricoes?user_id=in.(${alvo.join(",")})&select=id,user_id,endpoint,p256dh,auth,falhas`);
    for (const i of inscricoes) await enviarPush(i, aviso);
  } catch (e) { console.error("push do orcamento", e); }
}
const amanhaSP = () => new Date(Date.now() - 3 * 3600_000 + 86_400_000).toISOString().slice(0, 10);

/**
 * Orcamento que exige a direcao: tarefa para a direcao (chave orc:<id>, fecha sozinha no aprovar, devolver, recusa,
 * aceite ou nova versao: trigger no banco) e aviso no aparelho dos diretores. Robo de teste nao gera (dado real separado);
 * a direcao, que pode enviar o proprio orcamento, tambem nao. Devolve um aviso se nao deu para avisar.
 */
async function avisarDirecao(eu: Membro, r: Record<string, any>, alcada: Record<string, any>, clienteNome: string) {
  if (r.repetido || eu.papel === "direcao" || ehTeste(eu) || !alcada.precisa_direcao) return null;
  try {
    const nivel = ALCADA_TXT[String(alcada.alcada)] ?? String(alcada.alcada ?? "margem não resolvida").toLowerCase();
    await servico("/rest/v1/tarefas?on_conflict=chave", { method: "POST", headers: { Prefer: "resolution=ignore-duplicates,return=minimal" }, body: JSON.stringify({
      setor_id: "direcao", papel: "direcao", titulo: `Aprovar ou devolver o orçamento ${r.numero} v${r.versao} (alçada: ${nivel}) · ${clienteNome}`.slice(0, 240),
      prazo: amanhaSP(), origem: "alcada_orcamento", chave: `orc:${r.id}`, criado_por: eu.user_id }) });
    const dir = await servico("/rest/v1/membros?papel=eq.direcao&ativo=is.true&select=user_id");
    await pushPara(dir.map((m: any) => m.user_id), { titulo: "VEOS · orçamento aguarda a direção", corpo: `${r.numero} v${r.versao}: alçada ${nivel}. Aprove ou devolva na ficha do orçamento.`, href: `#/orcamentos/${r.id}`, tag: `orc-${r.id}` });
    return null;
  } catch (e) {
    console.error("aviso a direcao (orcamento)", e);
    return "o orçamento foi salvo, mas o aviso à direção falhou: peça a aprovação a um diretor";
  }
}

/** Negocio do funil (oportunidade do Comercial) do mesmo "mundo" (real ou robo). */
async function negocioVisivel(eu: Membro, id: string) {
  if (!UUID_RE.test(id)) throw new HttpError(400, "negócio do funil inválido");
  const [r] = await servico(`/rest/v1/registros?id=eq.${id}&setor_id=eq.vendas&tipo=eq.oportunidade&select=id,criado_por,estado`);
  if (!r || !(await visivel(eu, r.criado_por))) throw new HttpError(400, "negócio do funil não encontrado");
  return r;
}
const sem = (t: unknown) => String(t ?? "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/\s+/g, " ").trim();

export async function rotearComercial(req: Request, partes: string[], eu: Membro) {
  const [, a, b] = partes;
  const post = req.method === "POST";
  const chave = req.headers.get("Idempotency-Key") ?? "";
  if (post && !CHAVE_RE.test(chave)) throw new HttpError(400, "Idempotency-Key obrigatorio");
  const corpo = post ? ((await lerCorpo(req)) ?? {}) as Record<string, any> : {};

  if (!post && a === "base") {
    exigir(eu, VER);
    const est = await servico("/rest/v1/zoho_registros?produto=eq.books&modulo=eq.estimates&excluido=is.false&select=numero:dados->>estimate_number,data:dados->>date,status:dados->>status,cliente:dados->>customer_name,contato:dados->>contact_number,cid:dados->>customer_id,total:dados->>total&limit=5000");
    await registrarAcesso(eu.user_id, "comercial:base");
    // codigo = o mesmo que os diretores (IA) usam para citar o cliente sem o nome
    const base = baseComercial(est.map((e: any) => ({ ...e, total: Number(e.total) || 0, codigo: e.contato || (e.cid ? `cliente-${String(e.cid).slice(-5)}` : "cliente") })));
    return { ...base, clientes_lista: base.clientes_lista.slice(0, 80), fonte: "Espelho do Zoho Books no VEOS (orçamentos)", segmento: "automático pelo nome do cliente: conferir" };
  }
  if (!post && a === "implantacao") {
    exigir(eu, VER.concat(MARCAR));
    const [estados, membros] = await Promise.all([
      servico("/rest/v1/comercial_implantacao?select=codigo,estado,evidencia,atualizado_por,atualizado_em&limit=500"),
      servico("/rest/v1/membros?select=user_id,nome"),
    ]);
    const nome = new Map(membros.map((m: any) => [m.user_id, m.nome]));
    return { estados: Object.fromEntries(estados.map((e: any) => [e.codigo, { ...e, quem: e.atualizado_por ? nome.get(e.atualizado_por) ?? "—" : null }])), papel: eu.papel };
  }
  if (post && a === "implantacao" && b) {
    exigir(eu, MARCAR);
    const item = ITENS.get(b) as any;
    if (!item) throw new HttpError(404, "item inexistente");
    if (item.decisao && eu.papel !== "direcao") throw new HttpError(403, "decisão do fundador: só a direção marca este item");
    return await servico("/rest/v1/rpc/comercial_implantacao_marcar", { method: "POST", body: JSON.stringify({ p_codigo: b, p_estado: String(corpo.estado ?? ""), p_evidencia: typeof corpo.evidencia === "string" ? corpo.evidencia.slice(0, 2000) : null, p_usuario: eu.user_id }) });
  }
  if (!post && a === "cadencias") {
    exigir(eu, VER);
    const [candidatos, tarefas, rascunhos] = await Promise.all([
      servico("/rest/v1/rpc/cadencia_candidatos", { method: "POST", body: "{}" }),
      servico("/rest/v1/tarefas?origem=like.cadencia:*&select=registro_id,estado,prazo,titulo&order=prazo.asc&limit=5000"),
      servico("/rest/v1/mensagens_saida?origem=like.cadencia:*&estado=eq.rascunho&select=origem&limit=5000"),
    ]);
    const lista = candidatos.map((r: any) => {
      const cad = cadenciaDoRegistro(r);
      if (!cad) return null;
      const ts = tarefas.filter((t: any) => t.registro_id === r.id);
      return { registro_id: r.id, titulo: r.titulo, tipo: r.tipo, estado: r.estado, cadencia: cad.id, cadencia_nome: cad.nome, desde: r.desde, contato: contatoDoRegistro(r).nome,
        toques: cad.passos.length, feitos: ts.filter((t: any) => t.estado === "feita").length, abertos: ts.filter((t: any) => t.estado === "aberta").length,
        proximo: ts.find((t: any) => t.estado === "aberta") ?? null, rascunhos: rascunhos.filter((m: any) => m.origem.startsWith(`cadencia:${r.id}:`)).length };
    }).filter(Boolean);
    return { em_cadencia: lista, cadencias: CADENCIAS.map((c: any) => ({ id: c.id, nome: c.nome, toques: c.passos.length })), desde: "2026-10-07" };
  }
  if (post && a === "bloqueio") {
    exigir(eu, ["direcao", "vendas", "marketing", "posvenda"]);
    const bruto = String(corpo.contato ?? "").trim();
    const email = bruto.includes("@");
    const contato = email ? bruto.toLowerCase() : bruto.replace(/\D/g, "");
    if (email ? !/^[^@\s]{1,64}@[^@\s]{1,255}\.[a-z]{2,}$/i.test(contato) : contato.length < 10) throw new HttpError(400, "informe um e-mail ou telefone válido");
    await servico("/rest/v1/contatos_bloqueio?on_conflict=contato", { method: "POST", headers: { Prefer: "resolution=ignore-duplicates" },
      body: JSON.stringify({ contato, canal: email ? "email" : "telefone", motivo: typeof corpo.motivo === "string" ? corpo.motivo.slice(0, 300) : null, registrado_por: eu.user_id }) });
    // rascunhos ja gerados para esse contato sao descartados
    await servico(`/rest/v1/mensagens_saida?destinatario=eq.${encodeURIComponent(contato)}&estado=eq.rascunho`, { method: "PATCH", body: JSON.stringify({ estado: "descartada", motivo_descarte: "contato pediu para não receber mensagens" }) });
    return { ok: true, contato };
  }
  if (!post && a === "orcamentos" && !b) {
    exigir(eu, VER);
    const q = new URL(req.url).searchParams;
    const busca = limparBusca(q.get("busca"));
    const estado = q.get("estado") ?? "";
    // fila da direcao: exige a alcada da direcao, sem aprovacao, sem devolucao e ainda em rascunho
    const aguardando = q.get("aguardando") === "direcao";
    const filtro = (busca ? `&or=(cliente_nome.ilike.*${encodeURIComponent(busca)}*,numero.ilike.*${encodeURIComponent(busca)}*)` : "")
      + (aguardando ? "&estado=eq.rascunho&resumo->>precisa_direcao=eq.true&aprovado_em=is.null&devolvido_em=is.null"
        : ["rascunho", "enviado", "aceito", "recusado", "expirado", "cancelado"].includes(estado) ? `&estado=eq.${estado}` : estado === "todas" ? "" : "&estado=not.in.(substituido,cancelado)")
      + (UUID_RE.test(q.get("cliente") ?? "") ? `&cliente_id=eq.${q.get("cliente")}` : "");
    return { orcamentos: await servico(`/rest/v1/comercial_orcamentos?select=${ORC_COLS}${filtro}${await filtroAutor(eu)}&order=atualizado_em.desc&limit=300`) };
  }
  if (post && a === "orcamentos" && b && partes[3] === "situacao") {
    exigir(eu, COMERCIAL);
    if (!UUID_RE.test(b)) throw new HttpError(400, "orçamento inválido");
    const estado = String(corpo.estado ?? "");
    if (!["enviado", "recusado", "expirado", "rascunho", "cancelado"].includes(estado)) throw new HttpError(400, "situação: enviado, recusado, expirado, cancelado ou rascunho (aceito = gerar o pedido)");
    let [o] = await servico(`/rest/v1/comercial_orcamentos?id=eq.${b}&select=id,numero,serie,criado_por,estado,valor_total,resumo,aprovado_em`);
    // cancelar pelo numero antigo: vale para a versao que esta valendo
    if (o?.estado === "substituido" && estado === "cancelado") [o] = await servico(`/rest/v1/comercial_orcamentos?serie=eq.${o.serie}&estado=neq.substituido&select=id,numero,serie,criado_por,estado,valor_total,resumo,aprovado_em&order=versao.desc&limit=1`);
    if (!o || !(await visivel(eu, o.criado_por))) throw new HttpError(404, "orçamento inexistente");
    if (estado === "enviado" && o.estado !== "enviado") await exigirAlcada(eu, o, "ir ao cliente");
    return await servico("/rest/v1/rpc/orcamento_veos_situacao", { method: "POST", body: JSON.stringify({ p: { id: o.id, estado, motivo: texto(corpo.motivo, 500), usuario: eu.user_id } }) });
  }
  if (post && a === "orcamentos" && b && partes[3] === "aprovar") {
    if (eu.papel !== "direcao") throw new HttpError(403, "só a direção aprova a alçada do orçamento");
    if (!UUID_RE.test(b)) throw new HttpError(400, "orçamento inválido");
    const [o] = await servico(`/rest/v1/comercial_orcamentos?id=eq.${b}&select=id,criado_por,estado`);
    if (!o || !(await visivel(eu, o.criado_por))) throw new HttpError(404, "orçamento inexistente");
    return await servico("/rest/v1/rpc/orcamento_veos_aprovar", { method: "POST", body: JSON.stringify({ p: { id: b, usuario: eu.user_id, observacao: texto(corpo.observacao, 500) } }) });
  }
  if (post && a === "orcamentos" && b && partes[3] === "devolver") {
    // a direcao nega a alcada sem "recusar" pelo cliente (o funil fica limpo): volta a rascunho, com motivo, e avisa quem criou
    if (eu.papel !== "direcao") throw new HttpError(403, "só a direção devolve o orçamento");
    if (!UUID_RE.test(b)) throw new HttpError(400, "orçamento inválido");
    const motivo = texto(corpo.motivo, 500);
    if (!motivo || motivo.length < 3) throw new HttpError(400, "informe o motivo da devolução (o que mudar: desconto, custo, canal...)");
    const [o] = await servico(`/rest/v1/comercial_orcamentos?id=eq.${b}&select=id,criado_por,estado`);
    if (!o || !(await visivel(eu, o.criado_por))) throw new HttpError(404, "orçamento inexistente");
    const r = await servico("/rest/v1/rpc/orcamento_veos_devolver", { method: "POST", body: JSON.stringify({ p: { id: b, usuario: eu.user_id, motivo } }) });
    if (!r.repetido && r.criado_por && r.criado_por !== eu.user_id && !ehTeste(eu)) {
      try {
        await servico("/rest/v1/tarefas?on_conflict=chave", { method: "POST", headers: { Prefer: "resolution=ignore-duplicates,return=minimal" }, body: JSON.stringify({
          setor_id: "vendas", titulo: `Orçamento ${r.numero} v${r.versao} devolvido pela direção: ${motivo}`.slice(0, 240), prazo: amanhaSP(), origem: "alcada_orcamento",
          chave: `orc-devolvido:${b}`, responsavel: r.criado_por, criado_por: eu.user_id }) });
        await pushPara([r.criado_por], { titulo: "VEOS · orçamento devolvido pela direção", corpo: `${r.numero} v${r.versao}: ${motivo}`.slice(0, 160), href: `#/orcamentos/${b}`, tag: `orc-dev-${b}` });
      } catch (e) { console.error("aviso da devolucao", e); return { ...r, aviso: "devolvido, mas o aviso a quem criou falhou: avise a pessoa" }; }
    }
    const { criado_por: _c, ...resto } = r;
    return resto;
  }
  if (!post && a === "canais") {
    // so os NOMES dos canais de venda (os percentuais de comissao e RT ficam no servidor), para o montador e a
    // Negociacao ao Vivo de quem nao ve o CFO escolherem o canal: sem canal a alcada conta o mais restritivo
    exigir(eu, VER);
    const p = await parametrosCfo().catch(() => null);
    return { canais: (p?.canais ?? []).map((c: any) => ({ nome: c.nome, padrao: Boolean(c.padrao) })) };
  }
  if (!post && a === "negocios") {
    exigir(eu, VER);
    const busca = sem(limparBusca(new URL(req.url).searchParams.get("busca")));
    const regs = await servico(`/rest/v1/registros?setor_id=eq.vendas&tipo=eq.oportunidade&estado=not.in.(ganha,perdida)${await filtroAutor(eu)}&select=id,titulo,estado,valor::text,cliente_nome:dados->>cliente_nome,cliente_ref:dados->>cliente_ref,atualizado_em&order=atualizado_em.desc&limit=500`);
    const lista = busca ? regs.filter((r: any) => sem(`${r.titulo} ${r.cliente_nome ?? ""} ${r.cliente_ref ?? ""}`).includes(busca)) : regs;
    return { negocios: lista.slice(0, 50) };
  }

  // ---------------------------------------------------------------- clientes
  if (!post && a === "clientes" && !b) {
    exigir(eu, VER);
    const q = new URL(req.url).searchParams;
    const busca = limparBusca(q.get("busca"));
    const dig = busca.replace(/\D/g, ""), mail = encodeURIComponent(busca.replace(/ /g, "_")); // o ponto do e-mail vira espaco em limparBusca; "_" vale qualquer letra
    const ors = busca ? [`nome.ilike.*${encodeURIComponent(busca)}*`, `codigo.ilike.*${encodeURIComponent(busca)}*`, `email.ilike.*${mail}*`, `cadastro->>emails_voice.ilike.*${mail}*`, `cidade.ilike.*${encodeURIComponent(busca)}*`, ...(dig.length >= 4 ? [`telefone.like.*${dig}*`, `documento.like.*${dig}*`] : [])] : [];
    const estado = q.get("estado") === "inativo" ? "inativo" : "ativo";
    const clientes = await servico(`/rest/v1/clientes?estado=eq.${estado}${ors.length ? `&or=(${ors.join(",")})` : ""}${await filtroAutor(eu)}&select=id,codigo,tipo,nome,telefone,email,cidade,uf,origem,parceiro,tipo_imovel,fase_obra,zoho_contact_id,criado_em,emails_voice:cadastro->>emails_voice&order=atualizado_em.desc&limit=300`);
    await registrarAcesso(eu.user_id, "comercial:clientes");
    return { clientes };
  }
  if (a === "clientes" && b && b !== "zoho" && partes[3]) {
    exigir(eu, post ? CADASTRAR : VER);
    return await rotearCadastroCliente(req, partes, eu, await clienteVisivel(eu, b), corpo);
  }
  if (!post && a === "clientes" && b) {
    exigir(eu, VER);
    const c = await clienteVisivel(eu, b);
    const autorReg = await filtroAutor(eu);
    const [orcamentos, oportunidades, historico, posvenda] = await Promise.all([
      servico(`/rest/v1/comercial_orcamentos?cliente_id=eq.${b}&estado=not.in.(substituido,cancelado)&select=${ORC_COLS}&order=atualizado_em.desc&limit=100`),
      servico(`/rest/v1/registros?setor_id=eq.vendas&dados->>cliente_ref=eq.${encodeURIComponent(c.codigo)}${autorReg}&select=id,tipo,titulo,estado,valor::text,atualizado_em&order=atualizado_em.desc&limit=50`),
      servico(`/rest/v1/clientes_historico?cliente_id=eq.${b}&select=acao,detalhe,usuario,em&order=id.desc&limit=50`),
      // pos-venda do cliente (chamados, garantias, visitas, pesquisas) pelo codigo CLI- informado no registro
      servico(`/rest/v1/registros?setor_id=eq.posvenda&dados->>cliente_ref=eq.${encodeURIComponent(c.codigo)}${autorReg}&select=id,tipo,titulo,estado,prazo,atualizado_em&order=atualizado_em.desc&limit=50`).catch(() => []),
    ]);
    const pids = orcamentos.map((o: any) => o.pedido_id).filter(Boolean);
    const regIds = oportunidades.map((r: any) => r.id);
    const financeiro = ["direcao", "financas"].includes(eu.papel);
    const autor = await filtroAutor(eu);
    // Cadastro unico: tudo do cliente numa ficha (orcamentos, pedidos, contas a receber, contratos de suporte e atividades do funil).
    // Contas a receber e contratos so para quem ve dinheiro (direcao/financas; contratos tambem pos-venda e vendas, como na tela deles).
    const [pedidos, parcelas, contratos, atividades] = await Promise.all([
      pids.length ? servico(`/rest/v1/pedidos?id=in.(${pids.join(",")})&select=id,numero,estado,valor_total,criado_em`) : [],
      financeiro && pids.length ? servico(`/rest/v1/parcelas?pedido_id=in.(${pids.join(",")})&estado=in.(aberta,recebida)&select=id,pedido_id,numero,descricao,vencimento,valor,estado,recebido_em,valor_recebido&order=vencimento&limit=200`) : null,
      ["direcao", "financas", "posvenda", "vendas"].includes(eu.papel) ? servico(`/rest/v1/contratos_suporte?cliente_id=eq.${b}${autor}&select=id,codigo,descricao,valor_mensal,dia_vencimento,inicio,fim,estado&order=inicio.desc&limit=50`) : null,
      servico(`/rest/v1/atividades_comerciais?or=(cliente_id.eq.${b}${regIds.length ? `,registro_id.in.(${regIds.join(",")})` : ""})${autor}&select=id,registro_id,cliente_id,tipo,titulo,quando,estado,resultado,responsavel&order=quando.desc&limit=100`).catch(() => []),
    ]);
    await registrarAcesso(eu.user_id, `cliente:${b}`);
    const completo = await cadastroCompleto(eu, c, { orcamentos, pedidos, contratos });
    const { criado_por: _c, cadastro: _d, ...cliente } = c;
    return { cliente, ...completo, orcamentos, pedidos, oportunidades, historico: await comQuem(historico), parcelas, contratos, atividades, posvenda };
  }
  if (post && a === "clientes" && b === "zoho" && partes[3]) {
    exigir(eu, CADASTRAR);
    const zid = partes[3];
    if (!ZID_RE.test(zid)) throw new HttpError(400, "contato inválido");
    const [ja] = await servico(`/rest/v1/clientes?zoho_contact_id=eq.${zid}&select=id,codigo,criado_por`);
    if (ja && (await visivel(eu, ja.criado_por))) return { id: ja.id, codigo: ja.codigo, repetido: true };
    // o contato do Zoho ja e de um cliente do OUTRO mundo (real x robo de teste): o id do Zoho e unico, entao este cliente
    // nasce sem ele (anotado na observacao) em vez de cliente_salvar devolver o cliente do outro mundo
    const comZid = (d: Record<string, any>) => (ja ? { ...d, observacao: [d.observacao, `Contato do Zoho ${zid}.`].filter(Boolean).join(" ") } : { ...d, zoho_contact_id: zid });
    const [z] = await servico(`/rest/v1/zoho_registros?produto=eq.books&modulo=eq.contacts&zoho_id=eq.${zid}&select=dados`);
    if (!z) {
      // contatos do Zoho sairam do espelho em 21/12/2026: com o nome do orcamento antigo, acha o cliente do VEOS pelo nome
      // ou cadastra so com o nome (telefone e e-mail a completar depois)
      const nome = texto(corpo.nome, 200);
      if (!nome || nome.length < 2) throw new HttpError(404, "contato não encontrado no espelho do Zoho");
      const termo = limparBusca(nome);
      const candidatos = termo ? await servico(`/rest/v1/clientes?nome=ilike.*${encodeURIComponent(termo)}*&estado=eq.ativo${await filtroAutor(eu)}&select=id,codigo,nome,criado_por&order=atualizado_em.desc&limit=20`) : [];
      const igual = candidatos.find((c: any) => sem(c.nome) === sem(nome));
      if (igual) return { id: igual.id, codigo: igual.codigo, repetido: true, por_nome: true };
      const novo = normalizarCliente({ nome, origem: "cliente_antigo_reativacao", observacao: "Cadastrado ao retomar um orçamento antigo do Zoho (o contato não está mais na cópia do Zoho): complete telefone e e-mail." });
      if (novo.erros.length) throw new HttpError(400, novo.erros.join(" "));
      return { ...(await salvarCliente(eu, chave, comZid(novo.dados))), criado_pelo_nome: true };
    }
    const { dados, erros } = normalizarCliente(clienteDoZoho(z.dados));
    if (erros.length) throw new HttpError(400, erros.join(" "));
    return await salvarCliente(eu, chave, comZid(dados));
  }
  if (post && a === "clientes") {
    exigir(eu, CADASTRAR);
    const { dados, erros } = normalizarCliente(corpo, { parcial: Boolean(b) });
    if (erros.length) throw new HttpError(400, erros.join(" "));
    if (b) { await clienteVisivel(eu, b); await registrarAcesso(eu.user_id, `cliente:${b}`, "edicao"); }
    if (!b && dados.documento) {
      const [dup] = await servico(`/rest/v1/clientes?documento=eq.${dados.documento}&select=id,codigo,nome,criado_por`);
      if (dup && (await visivel(eu, dup.criado_por))) throw new HttpError(400, `já existe o cliente ${dup.codigo} (${dup.nome}) com este CPF/CNPJ`);
    }
    return await salvarCliente(eu, chave, dados, b ?? null);
  }

  // ---------------------------------------------------------------- orcamentos antigos do Zoho
  if (!post && a === "retomar" && !b) {
    exigir(eu, VER);
    const busca = limparBusca(new URL(req.url).searchParams.get("busca"));
    const f = busca ? `&or=(nome.ilike.*${encodeURIComponent(busca)}*,dados->>customer_name.ilike.*${encodeURIComponent(busca)}*)` : "";
    const [est, retomados, ocultos] = await Promise.all([
      servico(`/rest/v1/zoho_registros?produto=eq.books&modulo=eq.estimates&excluido=is.false&dados->>status=in.(draft,sent,expired,declined)${f}&select=zoho_id,numero:dados->>estimate_number,data:dados->>date,status:dados->>status,cliente:dados->>customer_name,cliente_id:dados->>customer_id,total:dados->>total&order=dados->>date.desc&limit=300`),
      servico(`/rest/v1/comercial_orcamentos?referencia=like.Zoho*&select=referencia,numero,estado${await filtroAutor(eu)}&limit=2000`),
      servico("/rest/v1/zoho_ocultos?select=zoho_id&limit=5000"),
    ]);
    const fora = new Set(ocultos.map((x: any) => x.zoho_id));
    const por = new Map(retomados.map((r: any) => [String(r.referencia).replace(/^Zoho\s+/, ""), r]));
    return { orcamentos: est.filter((e: any) => !fora.has(e.zoho_id)).map((e: any) => ({ ...e, total: Number(e.total) || 0, retomado: por.get(e.numero) ?? null })) };
  }
  // apagar da lista: o Zoho e o espelho nao mudam (tabela zoho_ocultos); so a direcao, com o motivo
  if (post && a === "retomar" && b) {
    if (eu.papel !== "direcao") throw new HttpError(403, "só a direção apaga estimativas");
    if (!ZID_RE.test(b)) throw new HttpError(400, "orçamento inválido");
    const motivo = String(corpo.motivo ?? "").trim().slice(0, 500);
    if (motivo.length < 3) throw new HttpError(400, "informe o motivo");
    await servico("/rest/v1/zoho_ocultos?on_conflict=zoho_id", { method: "POST", headers: { Prefer: "resolution=ignore-duplicates" }, body: JSON.stringify({ zoho_id: b, numero: String(corpo.numero ?? "").slice(0, 60) || null, motivo, por: eu.user_id }) });
    return { ok: true };
  }
  if (!post && a === "retomar" && b) {
    exigir(eu, VER);
    if (!ZID_RE.test(b)) throw new HttpError(400, "orçamento inválido");
    const [orc] = await servico(`/rest/v1/zoho_registros?produto=eq.books&modulo=eq.estimates&zoho_id=eq.${b}&select=dados,detalhe_em`);
    if (!orc) throw new HttpError(404, "orçamento não encontrado no espelho do Zoho");
    if (!orc.detalhe_em) throw new HttpError(409, "a ficha completa deste orçamento ainda não foi copiada do Zoho; tente em alguns minutos");
    const e = orc.dados;
    const linhas = (e.line_items ?? []) as Record<string, any>[];
    const ids = [...new Set(linhas.map((l) => l.item_id).filter(Boolean))] as string[];
    const lista = ids.map((x) => `"${x}"`).join(",");
    const [itensZoho, vinculos, donos] = ids.length ? await Promise.all([
      servico(`/rest/v1/zoho_registros?produto=eq.books&modulo=eq.items&zoho_id=in.(${lista})&select=zoho_id,tipo:dados->>product_type,compra:dados->>purchase_rate,unidade:dados->>unit`),
      servico(`/rest/v1/produto_vinculos_zoho?zoho_item_id=in.(${lista})&situacao=in.(confirmado,a_revisar)&select=zoho_item_id,situacao,produto:produtos(id,codigo,nome,custo_ultimo,preco_venda,unidade,origem,tipo)`),
      // catalogo unico (22/12/2026): o produto do VEOS guarda o item do Zoho em produtos.zoho_item_id
      servico(`/rest/v1/produtos?zoho_item_id=in.(${lista})&situacao=neq.excluido&select=id,codigo,nome,custo_ultimo,preco_venda,unidade,zoho_item_id,origem,tipo`),
    ]) : [[], [], []];
    const zi = new Map(itensZoho.map((x: any) => [x.zoho_id, x]));
    const vi = new Map<string, any>();
    for (const p of donos) vi.set(p.zoho_item_id, { zoho_item_id: p.zoho_item_id, situacao: "confirmado", produto: { id: p.id, codigo: p.codigo, nome: p.nome, custo_ultimo: p.custo_ultimo, preco_venda: p.preco_venda, unidade: p.unidade, origem: p.origem, tipo: p.tipo } });
    for (const v of vinculos) if (!vi.has(v.zoho_item_id) || (v.situacao === "confirmado" && vi.get(v.zoho_item_id).situacao !== "confirmado")) vi.set(v.zoho_item_id, v);
    await registrarAcesso(eu.user_id, `zoho:estimate:${b}`);
    return {
      numero: e.estimate_number, data: e.date, status: e.status, cliente_nome: e.customer_name, cliente_zoho_id: e.customer_id ?? null, total: Number(e.total) || 0,
      desconto: Number(e.discount_total) || 0, impostos: Number(e.tax_total) || 0,
      ajuste: Math.round(((Number(e.adjustment) || 0) + (Number(e.shipping_charge) || 0)) * 100) / 100, notas: [e.notes, e.terms].filter(Boolean).join("\n\n"),
      itens: linhas.sort((x, y) => Number(x.item_order) - Number(y.item_order)).map((l) => {
        const z: any = l.item_id ? zi.get(l.item_id) : null;
        const v: any = l.item_id ? vi.get(l.item_id) : null;
        const tipo = (l.product_type ?? z?.tipo) === "service" ? "servico" : "produto";
        // purchase_rate de R$ 1 ou menos e o marcador do Zoho para "sem custo" (quase todas as instalacoes): nao e custo
        const custoZoho = Number(z?.compra) > 1 ? Number(z.compra) : null;
        return {
          secao: (l.header_name ?? "").trim() || "Geral", tipo, nome: String(l.name || l.description || "Item").slice(0, 300), descricao: (l.description ?? "").trim(),
          quantidade: Number(l.quantity ?? 1), unidade: l.unit || z?.unidade || "", preco_antigo: Number(l.rate) || 0, item_id: l.item_id ?? null,
          custo_zoho: custoZoho, produto: v?.produto ? { ...v.produto, vinculo: v.situacao } : null,
        };
      }),
    };
  }
  if (!post && a === "orcamentos" && b) {
    exigir(eu, VER);
    if (!UUID_RE.test(b)) throw new HttpError(400, "orçamento inválido");
    const [[orcamento], itens] = await Promise.all([
      servico(`/rest/v1/comercial_orcamentos?id=eq.${b}&select=*`),
      servico(`/rest/v1/comercial_orcamento_itens?orcamento_id=eq.${b}&select=*&order=ordem`),
    ]);
    if (!orcamento || !(await visivel(eu, orcamento.criado_por))) throw new HttpError(404, "orçamento inexistente");
    await registrarAcesso(eu.user_id, `orcamento:${b}`);
    const [cliente] = orcamento.cliente_id ? await servico(`/rest/v1/clientes?id=eq.${orcamento.cliente_id}&select=id,codigo,tipo,nome,documento,contato_nome,telefone,email,cidade,uf,endereco_obra,aceita_contato`) : [null];
    const historico = await servico(`/rest/v1/comercial_orcamentos_historico?orcamento_id=eq.${b}&select=acao,detalhe,usuario,em&order=id.desc&limit=30`);
    const versoes = await servico(`/rest/v1/comercial_orcamentos?serie=eq.${orcamento.serie}&select=id,numero,versao,estado,valor_total,criado_em&order=versao.desc`);
    const [negocio] = orcamento.registro_id ? await servico(`/rest/v1/registros?id=eq.${orcamento.registro_id}&select=id,titulo,estado`) : [null];
    const [aprovador] = orcamento.aprovado_por ? await servico(`/rest/v1/membros?user_id=eq.${orcamento.aprovado_por}&select=nome`) : [null];
    const financeiro = ["direcao", "financas"].includes(eu.papel);
    // orcamento antigo (conferencia vinda da tela ou regra antiga): a alcada que vale e a recalculada aqui, a mesma da trava
    const vivo = ["rascunho", "enviado", "expirado"].includes(orcamento.estado);
    if (vivo && (orcamento.resumo?.origem !== "servidor" || orcamento.resumo?.regra !== REGRA_ALCADA)) orcamento.resumo = await recalcularAlcada(orcamento);
    const sit = situacaoAprovacao(orcamento.resumo ?? {}, orcamento);
    const aprovacao = { ...sit, aprovado_por: aprovador?.nome ?? null, aprovado_em: orcamento.aprovado_em ?? null, pode_aprovar: eu.papel === "direcao", livre: eu.papel === "direcao" || !sit.bloqueia };
    // custo por item: so quem monta e decide o orcamento (direcao, vendas, financas); marketing e pos-venda nao recalculam a margem
    const itensVistos = COMERCIAL.includes(eu.papel) ? itens : itens.map(({ custo_unit: _c, ...i }: Record<string, any>) => i);
    return { orcamento: { ...orcamento, resumo: resumoParaPerfil(orcamento.resumo, financeiro) }, itens: itensVistos, cliente: cliente ?? null, historico: await comQuem(historico), versoes, negocio: negocio ?? null, aprovacao };
  }
  if (post && a === "orcamentos" && !b) {
    exigir(eu, COMERCIAL);
    const clienteNome = texto(corpo.cliente_nome, 200);
    if (!clienteNome) throw new HttpError(400, "informe o cliente");
    if (!MONEY_RE.test(String(corpo.valor_total)) || Number(corpo.valor_total) <= 0) throw new HttpError(400, "preço negociado inválido");
    const temDesconto = corpo.desconto !== undefined && corpo.desconto !== null && corpo.desconto !== "";
    if (temDesconto && !MONEY_RE.test(String(corpo.desconto))) throw new HttpError(400, "desconto inválido");
    const itens = await completarChaveDeEstoque(validarItensOrcamento(corpo.itens));
    // imposto destacado e ajuste (como no Zoho): entram no total
    const impostos = String(corpo.impostos ?? "0"), ajuste = String(corpo.ajuste ?? "0");
    if (!MONEY_RE.test(impostos)) throw new HttpError(400, "imposto destacado inválido");
    if (!MONEY_RE.test(ajuste.replace(/^-/, ""))) throw new HttpError(400, "ajuste inválido");
    const conf = conferirTotal(itens, temDesconto ? Number(corpo.desconto) : 0, Number(corpo.valor_total), { impostos, ajuste });
    const reais = (v: number) => v.toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    if (!conf.ok) throw new HttpError(400, `o total (R$ ${reais(Number(corpo.valor_total))}) não bate com a soma dos itens menos o desconto, mais impostos e ajuste (R$ ${reais(conf.esperado)}); confira preços, quantidades e desconto`);
    const substitui = texto(corpo.substitui, 36);
    if (substitui && !UUID_RE.test(substitui)) throw new HttpError(400, "orçamento anterior inválido");
    if (substitui) {
      const [ant] = await servico(`/rest/v1/comercial_orcamentos?id=eq.${substitui}&select=criado_por`);
      if (!ant || !(await visivel(eu, ant.criado_por))) throw new HttpError(404, "orçamento anterior inexistente");
    }
    const clienteId = texto(corpo.cliente_id, 36);
    const clienteReg = clienteId ? await clienteVisivel(eu, clienteId) : null;
    const registroId = texto(corpo.registro_id, 36);
    if (registroId) await negocioVisivel(eu, registroId);
    const validade = texto(corpo.validade, 10);
    if (validade && !DATA_RE.test(validade)) throw new HttpError(400, "validade inválida (AAAA-MM-DD)");
    // conferencia da Politica V1 feita aqui (o "resumo" mandado pelo cliente e ignorado)
    // canal: sem canal vale o mais restritivo; cliente indicado por parceiro em canal sem RT tambem (vDoCanal)
    const canal = texto(corpo.canal, 120);
    // custos adicionais em % lancados a mao na Negociacao ao Vivo (frete, RT avulsa): so aumentam o % sobre o preco
    const extrasPct = Number(corpo.extras_pct) > 0 && Number(corpo.extras_pct) <= 100 ? Math.round(Number(corpo.extras_pct) * 100) / 100 : null;
    const params = await parametrosPolitica(canal, { exigirRt: Boolean(clienteReg?.parceiro), extras_pct: extrasPct });
    const alcada = await alcadaConferida(itens, Number(corpo.valor_total), params);
    const resumo = { ...alcada, origem: "servidor", canal, canal_usado: params.canal_usado ?? null, ...(extrasPct ? { extras_pct: extrasPct } : {}), calculado_em: new Date().toISOString() };
    const r = await servico("/rest/v1/rpc/orcamento_veos_criar", { method: "POST", body: JSON.stringify({ p: {
      cliente_id: clienteId, validade, prazo_execucao: texto(corpo.prazo_execucao, 300), registro_id: registroId,
      chave: `${eu.user_id}:${chave}`, usuario: eu.user_id, cliente_nome: clienteNome, cliente_zoho_id: texto(corpo.cliente_zoho_id, 40),
      referencia: texto(corpo.referencia, 300), condicao: texto(corpo.condicao, 300), valor_total: Number(corpo.valor_total).toFixed(2),
      desconto: temDesconto ? Number(corpo.desconto).toFixed(2) : null, impostos: Number(impostos).toFixed(2), ajuste: Number(ajuste).toFixed(2),
      resumo, observacao: texto(corpo.observacao, 2000), substitui, itens,
    } }) });
    const aviso = await avisarDirecao(eu, r, alcada, clienteNome);
    return { ...r, alcada: { faixa: alcada.faixa, alcada: alcada.alcada, precisa_direcao: alcada.precisa_direcao, pendente: alcada.pendente ?? null, ...(alcada.avisos ? { avisos: alcada.avisos } : {}) }, ...(aviso ? { aviso_direcao: aviso } : {}) };
  }
  throw new HttpError(404, "rota inexistente");
}
