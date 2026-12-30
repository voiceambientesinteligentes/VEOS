// SISTEMA na funcao "api" (direcao; a saude tambem para tecnologia; leitura de membros e acessos tambem para tecnologia e
// pessoas; exportacao dos conjuntos do contador tambem para financas).
//   GET  /sistema/saude          retrato (banco, arquivos, Zoho, agendamentos, HTTP, varreduras) + alertas SIS_*
//                                (modulo do Zoho fora da sincronizacao ativa vem com ativo=false: "desligado (historico)")
//   GET  /sistema/membros        membros, ultimo acesso, MFA, autoridades e historico (so leitura para tecnologia e pessoas)
//   POST /sistema/membros        convidar {email, nome, papel}: cria o login (sem enviar e-mail) + membro
//   POST /sistema/membros/:id    {acao: papel|desativar|reativar|exigir_mfa|dispensar_mfa, papel?, motivo?}
//   GET  /sistema/acessos?usuario=&recurso=   LGPD: quem acessou dados pessoais (ultimos 300)
//   GET  /sistema/exportar/:conjunto   linhas planas para CSV (pedidos, itens, parcelas, NF, estoque, extrato, Biblioteca); financas: EXPORTA_FINANCAS
// As regras ficam no banco (sistema_saude, membro_gerir); aqui: identidade, Auth admin e validacao.
import { HttpError, lerCorpo, type Membro, registrarAcesso, servico, SERVICE, URL_BASE } from "../_shared/banco.ts";
import { CATALOGO } from "../_shared/setores/catalogo.ts";
import { cargosDoSetor } from "../_shared/dominio/agenda.js";
import { vigiarAgenda } from "../_shared/agenda_vigia.ts";
import { planoMesclagem } from "../_shared/dominio/catalogo_unico.js";
import { itensPorChave } from "../_shared/itens_catalogo.ts";
import { MODULOS_DO_ESPELHO } from "../_shared/zoho_sync.ts";
import { ehTeste, filtroAutor, idsTeste } from "../_shared/teste.ts";

/** Filtro de autor da exportacao: como filtroAutor, e com autorNulo o NULL (sistema/importacao) conta como real. */
export async function filtroDoMundo(eu: Pick<Membro, "email">, coluna: string, autorNulo = false): Promise<string> {
  if (!autorNulo) return await filtroAutor(eu, coluna);
  const ids = await idsTeste();
  if (ehTeste(eu)) return ids.length ? `&${coluna}=in.(${ids.join(",")})` : `&${coluna}=is.null&${coluna}=not.is.null`;
  return ids.length ? `&or=(${coluna}.is.null,${coluna}.not.in.(${ids.join(",")}))` : "";
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const CHAVE_RE = /^[A-Za-z0-9-]{16,64}$/;
const EMAIL_RE = /^[^\s@]{1,64}@[^\s@]{1,190}\.[a-z]{2,}$/i;
export const PAPEIS = ["direcao", "financas", "operacoes", "tecnologia", "marketing", "vendas", "secretaria", "posvenda", "pessoas"];
const rpc = (fn: string, corpo: unknown) => servico(`/rest/v1/rpc/${fn}`, { method: "POST", body: JSON.stringify(corpo) });
const txt = (v: unknown, max: number) => (typeof v === "string" && v.trim() ? v.trim().slice(0, max) : null);

type UsuarioAuth = { id: string; email: string; last_sign_in_at?: string; banned_until?: string; factors?: { id: string; factor_type: string; status: string }[] };

async function authAdmin(path: string, init: RequestInit = {}) {
  const r = await fetch(`${URL_BASE}/auth/v1/admin/${path}`, { ...init, headers: { apikey: SERVICE, Authorization: `Bearer ${SERVICE}`, "Content-Type": "application/json", ...(init.headers ?? {}) } });
  const dados = await r.json().catch(() => ({}));
  if (!r.ok) {
    console.error("auth admin", r.status, JSON.stringify(dados).slice(0, 300));
    throw new HttpError(r.status === 422 ? 400 : 502, dados.msg || dados.message || "falha no serviço de login");
  }
  return dados;
}
async function usuariosAuth(): Promise<UsuarioAuth[]> {
  return (await authAdmin("users?per_page=1000")).users ?? [];
}
// Conjuntos exportaveis (a tela gera o CSV). Ate LIMITE linhas por conjunto, mais recentes primeiro.
const LIMITE = 10000;
// autor: coluna que separa os dados dos robos de teste (quem usa o VEOS de verdade nao exporta o que um robo gravou).
// autorNulo: a coluna aceita NULL (movimento do sistema, produto importado) e o NULL e do mundo real: or(col.is.null,col.not.in.(...)),
// porque not.in sozinho descarta o NULL. caminhoTeste: fonte do mundo do robo (saldos de estoque dos robos).
export const CONJUNTOS: Record<string, { nome: string; caminho: string; autor?: string; autorNulo?: boolean; caminhoTeste?: string }> = {
  pedidos: { nome: "Pedidos", caminho: "pedidos?select=*&order=criado_em.desc", autor: "criado_por" },
  pedido_itens: { nome: "Itens dos pedidos", caminho: "pedido_itens?select=pedido:pedidos!inner(numero,cliente_nome),*&order=pedido_id,ordem", autor: "pedido.criado_por" },
  parcelas: { nome: "Parcelas", caminho: "parcelas?select=pedido:pedidos!inner(numero,cliente_nome),*&order=vencimento.desc", autor: "pedido.criado_por" },
  notas_fiscais: { nome: "Notas fiscais", caminho: "notas_fiscais?select=pedido:pedidos!inner(numero,cliente_nome),*&order=emitida_em.desc", autor: "pedido.criado_por" },
  estoque: { nome: "Estoque (saldos)", caminho: "estoque_saldos?select=*&order=item_id", caminhoTeste: "estoque_saldos_teste?select=*&order=item_id" },
  estoque_movimentos: { nome: "Movimentos de estoque", caminho: "estoque_movimentos?select=*&order=id.desc", autor: "usuario", autorNulo: true },
  compras: { nome: "Compras", caminho: "compras?select=*,pedido:pedidos(numero)&order=criado_em.desc", autor: "criado_por" },
  compra_itens: { nome: "Itens das compras", caminho: "compra_itens?select=compra:compras!inner(numero,fornecedor_nome),*&order=compra_id,ordem", autor: "compra.criado_por" },
  contas_pagar: { nome: "Contas a pagar", caminho: "contas_pagar?select=compra:compras(numero),pedido:pedidos(numero),*&order=vencimento.desc", autor: "criado_por" },
  contas_receber: { nome: "Contas a receber avulsas", caminho: "contas_receber?select=*&order=vencimento.desc", autor: "criado_por" },
  // extrato separado pela conta bancaria (quem cadastrou a conta); o robo de teste nao grava no caixa (caixa.ts)
  movimentos_bancarios: { nome: "Movimentos bancários (extrato)", autor: "conta.criado_por", caminho: "movimentos_bancarios?select=conta:contas_bancarias!inner(nome),data,valor,descricao,documento,categoria,parcela_id,conta_pagar_id,observacao,classificado_por,classificado_em,criado_em&order=data.desc" },
  produtos: { nome: "Catálogo de produtos do VEOS", caminho: "produtos?select=codigo,nome,marca,modelo,unidade,tipo,categoria,situacao,custo_ultimo,custo_data,preco_venda,zoho_item_id,origem,descricao,observacao&situacao=neq.excluido&order=codigo", autor: "criado_por", autorNulo: true },
  zoho_produtos: { nome: "Produtos do Zoho (espelho)", caminho: "zoho_registros?produto=eq.books&modulo=eq.items&select=zoho_id,nome,excluido,sku:dados->>sku,unidade:dados->>unit,tipo:dados->>product_type,situacao:dados->>status,preco_venda:dados->>rate,custo:dados->>purchase_rate,marca:dados->>brand,descricao:dados->>description,modificado_em&order=nome" },
  zoho_orcamentos: { nome: "Orçamentos do Zoho (espelho)", caminho: "zoho_registros?produto=eq.books&modulo=eq.estimates&select=zoho_id,excluido,numero:dados->>estimate_number,data:dados->>date,validade:dados->>expiry_date,cliente:dados->>customer_name,situacao:dados->>status,subtotal:dados->>sub_total,desconto:dados->>discount_total,total:dados->>total,vendedor:dados->>salesperson_name,referencia:dados->>reference_number,modificado_em&order=dados->>date.desc" },
  zoho_orcamento_itens: { nome: "Itens dos orçamentos do Zoho", caminho: "zoho_registros?produto=eq.books&modulo=eq.estimates&select=zoho_id,numero:dados->>estimate_number,data:dados->>date,cliente:dados->>customer_name,itens:dados->line_items&order=zoho_id" },
  biblioteca: { nome: "Biblioteca", caminho: "biblioteca_registros?select=codigo,tipo,estado,versao,titulo,conteudo,assuntos,setores,autoridade,autor_nome,registrado_em,vigente_desde,valido_ate,justificativa,condicoes,responsavel,restrito&order=codigo" },
};
/** Objeto aninhado vira colunas com prefixo (pedido.numero -> pedido_numero); listas viram texto. */
export function planificar(linha: Record<string, unknown>, prefixo = ""): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(linha)) {
    if (v && typeof v === "object" && !Array.isArray(v)) Object.assign(out, planificar(v as Record<string, unknown>, `${prefixo}${k}_`));
    else out[`${prefixo}${k}`] = Array.isArray(v) ? v.join(", ") : v;
  }
  return out;
}

// Financas exporta o que o contador pede (parcelas, contas a pagar, notas e movimentos); cada exportacao fica em acessos_dados_pessoais.
export const EXPORTA_FINANCAS = ["parcelas", "contas_pagar", "notas_fiscais", "movimentos_bancarios"];
// Tecnologia e pessoas leem membros e acessos (LGPD); convidar, mudar papel e desativar continuam so com a direcao.
const LEITURA_EQUIPE = ["tecnologia", "pessoas"];

/** O que o perfil pode fazer fora da direcao (true = liberado). */
export function liberadoForaDaDirecao(papel: string, metodo: string, a?: string, b?: string): boolean {
  if (metodo !== "GET") return false;
  if (LEITURA_EQUIPE.includes(papel) && ((a === "membros" && !b) || a === "acessos")) return true;
  if (papel === "financas" && a === "exportar" && (!b || EXPORTA_FINANCAS.includes(b) || !Object.hasOwn(CONJUNTOS, b))) return true; // inexistente -> 404, nao 403
  return false;
}

/** Modulos do Zoho na Saude: fora da sincronizacao ativa = desligado (historico), mesmo que o ultimo estado gravado seja "ok". */
export function marcarModulosAtivos<T extends { produto: string; modulo: string }>(modulos: T[], ativos: string[] = MODULOS_DO_ESPELHO): (T & { ativo: boolean })[] {
  return (modulos ?? []).map((m) => ({ ...m, ativo: m.produto === "books" && ativos.includes(m.modulo) }));
}

/**
 * Usuarios da Saude sem os robos de teste (@veos-teste.invalid, usuarios_teste()): os testes online reativam o membro
 * robo e ele contava como pessoa ativa (V30). Os robos aparecem a parte.
 */
export function usuariosSemRobos(contas: number, membrosAtivos: { user_id: string }[], robos: string[]) {
  const ehRobo = new Set(robos);
  const robosAtivos = membrosAtivos.filter((m) => ehRobo.has(m.user_id)).length;
  return { contas: Math.max(0, Number(contas ?? 0) - robos.length), membros_ativos: membrosAtivos.length - robosAtivos, robos: { contas: robos.length, membros_ativos: robosAtivos } };
}

const mfaVerificado = (u?: UsuarioAuth) => (u?.factors ?? []).some((f) => f.factor_type === "totp" && f.status === "verified");

export async function rotearSistema(req: Request, partes: string[], eu: Membro) {
  const [, a, b] = partes;
  if (req.method === "GET" && a === "saude") {
    if (!["direcao", "tecnologia"].includes(eu.papel)) throw new HttpError(403, "somente direção e tecnologia");
    const [s, ativos, robos] = await Promise.all([rpc("sistema_saude", {}), servico("/rest/v1/membros?ativo=is.true&select=user_id"), idsTeste()]);
    // desde 21/12/2026 so items e estimates do Books sincronizam: os outros modulos sao historico (nao "Em dia" nem alerta de erro)
    const modulos = marcarModulosAtivos(s?.zoho_modulos ?? []);
    const desligados = new Set(modulos.filter((m) => !m.ativo).map((m) => `SIS_ZOHO_MODULO_ERRO:${m.produto}.${m.modulo}`));
    return { ...s, usuarios: usuariosSemRobos(s?.usuarios?.contas ?? 0, ativos, robos), zoho_modulos: modulos, zoho_ativos: MODULOS_DO_ESPELHO, alertas: (s?.alertas ?? []).filter((x: { chave?: string }) => !desligados.has(String(x.chave ?? ""))) };
  }
  if (req.method === "GET" && a === "agentes") {
    // diretores-agentes de IA: tokens por diretor (30 dias) e os ultimos pareceres que deram sozinhos
    if (!["direcao", "tecnologia"].includes(eu.papel)) throw new HttpError(403, "somente direção e tecnologia");
    const controle = await servico("/rest/v1/agentes_controle?select=setor_id,evento_tipo,modo,motivo,alterado_em&order=setor_id").catch(() => null); // null = migração ainda não aplicada
    const [uso, pareceres, fila, licoes, retornos] = await Promise.all([
      servico("/rest/v1/ia_uso_por_diretor?select=*&order=tokens_total.desc"),
      // colunas novas (evidencia, modo, ambiente) só existem depois da migração 20261222100000: sem ela, volta ao select antigo
      servico("/rest/v1/pareceres_agentes?select=id,setor_id,veredito,texto,motor,uso,criado_em,modo,ambiente,evidencia,evento:eventos_negocio(tipo,dados),retornos:pareceres_feedback(avaliacao,motivo)&order=criado_em.desc&limit=15")
        .catch(() => servico("/rest/v1/pareceres_agentes?select=id,setor_id,veredito,texto,motor,uso,criado_em,evento:eventos_negocio(tipo,dados),retornos:pareceres_feedback(avaliacao,motivo)&order=criado_em.desc&limit=15")),
      servico("/rest/v1/eventos_negocio?select=estado&criado_em=gte." + encodeURIComponent(new Date(Date.now() - 7 * 864e5).toISOString())),
      servico("/rest/v1/licoes_agentes?select=id,setor_id,texto,origem,estado,criado_em&estado=in.(proposta,aprovada)&order=criado_em.desc&limit=40"),
      servico("/rest/v1/pareceres_feedback?select=avaliacao,parecer:pareceres_agentes(setor_id)&limit=2000"),
    ]);
    const retorno_por_setor: Record<string, Record<string, number>> = {};
    for (const r of retornos) { const st = r.parecer?.setor_id ?? "?"; (retorno_por_setor[st] ??= {})[r.avaliacao] = (retorno_por_setor[st][r.avaliacao] ?? 0) + 1; }
    const eventos = { pendente: 0, processando: 0, feito: 0, falhou: 0 } as Record<string, number>;
    for (const e of fila) eventos[e.estado] = (eventos[e.estado] ?? 0) + 1;
    return { uso, pareceres, eventos_7d: eventos, licoes, retorno_por_setor, controle, pode_gerir: eu.papel === "direcao" };
  }
  if (eu.papel !== "direcao" && !liberadoForaDaDirecao(eu.papel, req.method, a, b)) throw new HttpError(403, "somente a direção");
  const post = req.method === "POST";
  const corpo = post ? ((await lerCorpo(req)) ?? {}) : {};
  if (post && !CHAVE_RE.test(req.headers.get("Idempotency-Key") ?? "")) throw new HttpError(400, "Idempotency-Key obrigatorio");

  if (a === "agentes" && post) {
    const c = partes[3], d = partes[4];
    if (b === "pareceres" && c && UUID_RE.test(c) && d === "retorno") {
      const avaliacao = String(corpo.avaliacao ?? "");
      if (!["util", "errado", "alarme_falso"].includes(avaliacao)) throw new HttpError(400, "avaliação inválida (util, errado ou alarme_falso)");
      const motivo = txt(corpo.motivo, 600);
      const [p] = await servico(`/rest/v1/pareceres_agentes?id=eq.${c}&select=id,setor_id,evento:eventos_negocio(tipo)`);
      if (!p) throw new HttpError(404, "parecer inexistente");
      await servico("/rest/v1/pareceres_feedback?on_conflict=parecer_id,usuario", { method: "POST", headers: { Prefer: "resolution=merge-duplicates,return=minimal" }, body: JSON.stringify({ parecer_id: c, avaliacao, motivo: motivo || null, usuario: eu.user_id, em: new Date().toISOString() }) });
      let licao = false;
      if (avaliacao !== "util" && motivo && motivo.length >= 10) {
        // o retorno negativo vira PROPOSTA de lição; só vale depois que o dono aprovar
        await servico("/rest/v1/licoes_agentes?on_conflict=parecer_id", { method: "POST", headers: { Prefer: "resolution=ignore-duplicates,return=minimal" }, body: JSON.stringify({ setor_id: p.setor_id, texto: `Num parecer sobre ${p.evento?.tipo ?? "um acontecimento"}, o fundador marcou "${avaliacao === "errado" ? "errado" : "alarme falso"}": ${motivo}`.slice(0, 600), origem: "retorno", parecer_id: c, criado_por: eu.user_id }) });
        licao = true;
      }
      return { ok: true, licao_proposta: licao };
    }
    if (b === "controle" && !c) {
      // pausar, reativar ou deixar em observação (parecer sem alerta) por setor e evento; fica na trilha
      const setor = String(corpo.setor_id ?? ""), evento = String(corpo.evento_tipo ?? "*"), modo = String(corpo.modo ?? "");
      if (!(CATALOGO as { id: string }[]).some((x) => x.id === setor)) throw new HttpError(400, "setor inválido");
      if (!/^([a-z_]+\.[a-z_]+|\*)$/.test(evento)) throw new HttpError(400, "evento inválido");
      if (!["ativo", "observacao", "pausado"].includes(modo)) throw new HttpError(400, "modo inválido (ativo, observacao ou pausado)");
      const motivo = txt(corpo.motivo, 300);
      let antes: { modo: string }[] = [];
      try { antes = await servico(`/rest/v1/agentes_controle?setor_id=eq.${setor}&evento_tipo=eq.${encodeURIComponent(evento)}&select=modo`); } catch { throw new HttpError(409, "migração dos agentes ainda não aplicada neste ambiente (20261222100000)"); }
      await servico("/rest/v1/agentes_controle?on_conflict=setor_id,evento_tipo", { method: "POST", headers: { Prefer: "resolution=merge-duplicates,return=minimal" }, body: JSON.stringify({ setor_id: setor, evento_tipo: evento, modo, motivo, alterado_por: eu.user_id, alterado_em: new Date().toISOString() }) });
      await servico("/rest/v1/agentes_controle_historico", { method: "POST", headers: { Prefer: "return=minimal" }, body: JSON.stringify({ setor_id: setor, evento_tipo: evento, de_modo: antes[0]?.modo ?? "ativo", para_modo: modo, motivo, por: eu.user_id }) });
      return { ok: true };
    }
    if (b === "licoes" && !c) {
      const setor = String(corpo.setor_id ?? "");
      const texto = txt(corpo.texto, 600);
      if (!(CATALOGO as { id: string }[]).some((x) => x.id === setor)) throw new HttpError(400, "setor inválido");
      if (!texto || texto.length < 10) throw new HttpError(400, "escreva a lição (mínimo 10 letras)");
      await servico("/rest/v1/licoes_agentes", { method: "POST", headers: { Prefer: "return=minimal" }, body: JSON.stringify({ setor_id: setor, texto, origem: "dono", estado: "aprovada", criado_por: eu.user_id, decidido_por: eu.user_id, decidido_em: new Date().toISOString() }) });
      return { ok: true };
    }
    if (b === "licoes" && c && UUID_RE.test(c)) {
      const acao = String(corpo.acao ?? "");
      if (!["aprovar", "rejeitar"].includes(acao)) throw new HttpError(400, "ação inválida (aprovar ou rejeitar)");
      await servico(`/rest/v1/licoes_agentes?id=eq.${c}&estado=eq.proposta`, { method: "PATCH", headers: { Prefer: "return=minimal" }, body: JSON.stringify({ estado: acao === "aprovar" ? "aprovada" : "rejeitada", decidido_por: eu.user_id, decidido_em: new Date().toISOString() }) });
      return { ok: true };
    }
    throw new HttpError(404, "rota de agentes inexistente");
  }
  // INDEPENDENCIA DO ZOHO (CIO-05): dados reais para as verificacoes tecnicas (so leitura; nada e desligado aqui)
  if (a === "independencia" && !post) {
    const desde = new Date(Date.now() - 30 * 86_400_000).toISOString();
    const contar = async (rota: string) => {
      const r = await fetch(`${URL_BASE}/rest/v1/${rota}`, { headers: { apikey: SERVICE, Authorization: `Bearer ${SERVICE}`, Prefer: "count=exact", Range: "0-0" } });
      return Number((r.headers.get("content-range") ?? "*/0").split("/")[1]) || 0;
    };
    const testes: string[] = ((await servico("/rest/v1/rpc/usuarios_teste", { method: "POST", body: "{}" }).catch(() => [])) as unknown[]).map((x) => (typeof x === "string" ? x : (x as Record<string, string>)?.usuarios_teste)).filter(Boolean);
    const semRobo = testes.length ? `&criado_por=not.in.(${testes.join(",")})` : "";
    const [itens, produtos, vinculos, sync, pendentes, semItem, zoho30, veos30, escritas, exportacoes] = await Promise.all([
      servico("/rest/v1/zoho_registros?produto=eq.books&modulo=eq.items&select=zoho_id,nome,excluido,dados&limit=10000"),
      servico("/rest/v1/produtos?select=id,codigo,nome,modelo,zoho_item_id,situacao&limit=10000"),
      servico("/rest/v1/produto_vinculos_zoho?select=produto_id,zoho_item_id,situacao&limit=10000"),
      servico("/rest/v1/zoho_sync?select=produto,modulo,estado,ultima_execucao_em,erro"),
      contar("cadastro_pendente?situacao=eq.pendente&select=id"),
      contar("produtos?situacao=eq.ativo&tipo=eq.produto&zoho_item_id=is.null&select=id"),
      contar(`zoho_registros?produto=eq.books&modulo=eq.estimates&excluido=is.false&dados->>created_time=gte.${encodeURIComponent(desde.slice(0, 10))}&select=zoho_id`),
      contar(`comercial_orcamentos?criado_em=gte.${encodeURIComponent(desde)}${semRobo}&select=id`),
      contar(`zoho_escritas?criado_em=gte.${encodeURIComponent(desde)}&select=id`),
      servico(`/rest/v1/acessos_dados_pessoais?recurso=in.(exportar:zoho_produtos,exportar:zoho_orcamentos,exportar:zoho_orcamento_itens)${testes.length ? `&user_id=not.in.(${testes.join(",")})` : ""}&select=recurso,em&order=id.desc&limit=50`),
    ]);
    const plano = planoMesclagem({ itens, produtos, vinculos });
    const ultima: Record<string, string> = {};
    for (const x of exportacoes as { recurso: string; em: string }[]) ultima[x.recurso.replace("exportar:", "")] ??= x.em;
    return {
      catalogo: plano.resumo, duplicados_a_revisar: (vinculos as { situacao: string }[]).filter((v) => v.situacao === "a_revisar").length,
      cadastro_pendente: pendentes, produtos_sem_item: 0, produtos_codigo_veos: semItem, // desde 22/12 o estoque aceita o codigo do VEOS (PRD-xxxx)
      sync, orcamentos_zoho_30d: zoho30, orcamentos_veos_30d: veos30, escritas_zoho_30d: escritas, exportacoes: ultima,
      gerado_em: new Date().toISOString(),
    };
  }
  if (a === "exportar" && !post) {
    if (!b) return { conjuntos: Object.entries(CONJUNTOS).filter(([id]) => eu.papel === "direcao" || EXPORTA_FINANCAS.includes(id)).map(([id, c]) => ({ id, nome: c.nome })) };
    const c = CONJUNTOS[b];
    if (!c) throw new HttpError(404, "conjunto inexistente");
    const caminho = ehTeste(eu) && c.caminhoTeste ? c.caminhoTeste : c.caminho;
    let linhas: Record<string, unknown>[] = await servico(`/rest/v1/${caminho}${c.autor ? await filtroDoMundo(eu, c.autor, c.autorNulo) : ""}&limit=${LIMITE + 1}`);
    if (b === "zoho_orcamento_itens") {
      // uma linha por item de cada orcamento do espelho (para guardar fora do Zoho antes de qualquer desligamento)
      linhas = linhas.flatMap((o) => (Array.isArray(o.itens) ? o.itens as Record<string, unknown>[] : []).map((i, n) => ({
        orcamento_zoho_id: o.zoho_id, numero: o.numero, data: o.data, cliente: o.cliente, linha: n + 1, item_id: i.item_id ?? null, nome: i.name ?? null, descricao: i.description ?? null,
        quantidade: i.quantity ?? null, unidade: i.unit ?? null, preco_unit: i.rate ?? null, desconto: i.discount ?? null, total: i.item_total ?? null,
      })));
    }
    const truncado = linhas.length > LIMITE;
    linhas = linhas.slice(0, LIMITE).map((l) => planificar(l));
    if (b === "estoque" && linhas.length) {
      const porId = await itensPorChave(linhas.map((l) => String(l.item_id))); // item do Zoho ou produto so do VEOS (PRD-xxxx)
      linhas = linhas.map((l) => ({ item_id: l.item_id, item: porId.get(String(l.item_id))?.nome ?? "", ...l }));
    }
    const colunas = [...new Set(linhas.flatMap((l) => Object.keys(l)))];
    await registrarAcesso(eu.user_id, `exportar:${b}`, "exportacao");
    return { conjunto: b, nome: c.nome, colunas, linhas, truncado, gerado_em: new Date().toISOString() };
  }
  if (a === "acessos" && !post) {
    const q = new URL(req.url).searchParams;
    const usuario = q.get("usuario"), recurso = (q.get("recurso") ?? "").replace(/[^A-Za-z0-9:._-]/g, "").slice(0, 80);
    const filtro = `${usuario && UUID_RE.test(usuario) ? `&user_id=eq.${usuario}` : ""}${recurso ? `&recurso=like.${encodeURIComponent(recurso)}*` : ""}`;
    const [acessos, membros] = await Promise.all([
      servico(`/rest/v1/acessos_dados_pessoais?select=user_id,recurso,acao,em${filtro}&order=id.desc&limit=300`),
      servico("/rest/v1/membros?select=user_id,nome"),
    ]);
    const nome = new Map(membros.map((m: { user_id: string; nome: string }) => [m.user_id, m.nome]));
    return { acessos: acessos.map((x: { user_id: string }) => ({ ...x, nome: nome.get(x.user_id) ?? "—" })), membros };
  }
  if (a === "membros" && !b && !post) {
    const [membros, contas, autoridades, historico] = await Promise.all([
      servico("/rest/v1/membros?select=user_id,nome,papel,cargo,email,ativo,exige_mfa,criado_em,atualizado_em&order=ativo.desc,nome"),
      usuariosAuth(),
      servico("/rest/v1/governanca_autoridades?select=user_id,autoridade,desde"),
      servico("/rest/v1/membros_historico?select=user_id,acao,de,para,motivo,por,em&order=id.desc&limit=60"),
    ]);
    // LGPD: tecnologia e pessoas leem a lista de membros (e-mail, ultimo acesso): fica no registro de acessos (V31)
    if (eu.papel !== "direcao") await registrarAcesso(eu.user_id, "sistema:membros", "leitura");
    const porId = new Map(contas.map((u) => [u.id, u]));
    const nome = new Map(membros.map((m: { user_id: string; nome: string }) => [m.user_id, m.nome]));
    return {
      papeis: PAPEIS,
      membros: membros.map((m: { user_id: string; email: string | null }) => {
        const u = porId.get(m.user_id);
        return { ...m, email: u?.email ?? m.email, ultimo_acesso: u?.last_sign_in_at ?? null, mfa: mfaVerificado(u), bloqueado: Boolean(u?.banned_until && Date.parse(u.banned_until) > Date.now()),
          autoridades: autoridades.filter((x: { user_id: string }) => x.user_id === m.user_id).map((x: { autoridade: string }) => x.autoridade), teste: /\.invalid$/.test(u?.email ?? m.email ?? "") };
      }),
      historico: historico.map((h: { user_id: string; por: string }) => ({ ...h, nome: nome.get(h.user_id) ?? "—", por_nome: nome.get(h.por) ?? "—" })),
      eu: eu.user_id,
      pode_gerir: eu.papel === "direcao", // tecnologia e pessoas: so leitura
    };
  }
  if (a === "membros" && !b && post) {
    const email = String(corpo.email ?? "").trim().toLowerCase();
    const nomeM = txt(corpo.nome, 120);
    if (!EMAIL_RE.test(email)) throw new HttpError(400, "e-mail inválido");
    if (!nomeM) throw new HttpError(400, "informe o nome");
    if (!PAPEIS.includes(String(corpo.papel))) throw new HttpError(400, "papel inválido");
    // login sem senha (entra pelo link do e-mail); nenhum e-mail e enviado pelo VEOS
    let u = (await usuariosAuth()).find((x) => x.email?.toLowerCase() === email);
    if (!u) u = await authAdmin("users", { method: "POST", body: JSON.stringify({ email, email_confirm: true }) });
    await rpc("membro_gerir", { p: { por: eu.user_id, acao: "convidar", user_id: u!.id, nome: nomeM, papel: corpo.papel, email } });
    return { ok: true, user_id: u!.id };
  }
  if (a === "membros" && b && UUID_RE.test(b) && post) {
    const acao = String(corpo.acao ?? "");
    if (acao === "cargo") {
      const cargo = corpo.cargo ? String(corpo.cargo) : null;
      if (cargo) {
        const [sid, cid] = cargo.includes(":") ? cargo.split(":") : [null, cargo];
        const [m] = await servico(`/rest/v1/membros?user_id=eq.${b}&select=papel`);
        if (!m) throw new HttpError(404, "membro inexistente");
        const setor = (CATALOGO as unknown as { id: string }[]).find((s) => s.id === (sid ?? m.papel));
        if (!setor || !cargosDoSetor(setor).some((c: { id: string }) => c.id === cid)) throw new HttpError(400, "cargo inexistente nesse setor");
      }
      await rpc("membro_cargo_definir", { p: { por: eu.user_id, user_id: b, cargo, motivo: txt(corpo.motivo, 500) } });
      // a pessoa ja recebe as tarefas de hoje (sem esperar a varredura de 10 minutos)
      const agenda = cargo ? await vigiarAgenda().catch(() => null) : null;
      return { ok: true, agenda };
    }
    if (!["papel", "desativar", "reativar", "exigir_mfa", "dispensar_mfa"].includes(acao)) throw new HttpError(400, "ação inválida");
    if (acao === "papel" && !PAPEIS.includes(String(corpo.papel))) throw new HttpError(400, "papel inválido");
    let temMfa = false;
    if (acao === "exigir_mfa") temMfa = mfaVerificado(await authAdmin(`users/${b}`));
    await rpc("membro_gerir", { p: { por: eu.user_id, acao, user_id: b, papel: corpo.papel ?? null, motivo: txt(corpo.motivo, 1000), tem_mfa: temMfa } });
    // desativado tambem nao entra (o VEOS ja recusa pelo cadastro; o bloqueio impede novo login)
    if (acao === "desativar") await authAdmin(`users/${b}`, { method: "PUT", body: JSON.stringify({ ban_duration: "876000h" }) });
    if (acao === "reativar") await authAdmin(`users/${b}`, { method: "PUT", body: JSON.stringify({ ban_duration: "none" }) });
    return { ok: true };
  }
  throw new HttpError(404, "rota inexistente");
}
