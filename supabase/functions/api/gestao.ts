// GESTAO INTERNA na funcao "api" (modulo TRANSVERSAL: demandas internas, atas, revisao de metas, excecoes e resumo diario).
//   GET  /gestao/demandas?visao=minhas|setor|todas&estado=&setor=&q=      lista (so o que o perfil pode ver)
//   POST /gestao/demandas                                                  abre {tipo,titulo,descricao,setor_id,prioridade,prazo,principal_id,criterio_de_aceite}
//   GET  /gestao/demandas/:id                                              detalhe + historico + comentarios + subtarefas
//   POST /gestao/demandas/:id/transicao {para,nota,evidencia,bloqueio_motivo,responsavel}
//   POST /gestao/demandas/:id/comentarios {texto}                          (menções com @cfo, @coo...)
//   GET  /gestao/pedidos, POST /gestao/pedidos/:id/visto                   o que a pessoa pediu às IAs: não saiu ainda / ficou pronto
//   GET/POST /gestao/atas, POST /gestao/atas/:id/revisar                   atas; revisar (direcao) gera uma demanda por acao
//   GET  /gestao/metas, POST /gestao/metas/revisao                         revisao semanal (planejado x realizado, fonte, confianca)
//   GET  /gestao/excecoes, GET /gestao/resumo-diario                       painel de excecoes e resumo ao fundador (so leitura)
// NAO cria ordens de servico, atendimento, processos financeiros ou comerciais (secao 5 adiada). Migracao: 20261222120000.
// deno-lint-ignore-file no-explicit-any
import { HttpError, lerCorpo, type Membro, servico } from "../_shared/banco.ts";
import { CATALOGO } from "../_shared/setores/catalogo.ts";
import {
  classificarDemanda, ESTADOS, mencoesDe, montarResumoDiario, PRIORIDADES, situacaoDaMeta, tendencia, TIPOS, validarTransicao, visivelPara,
} from "../_shared/dominio/demandas.js";
import { ehTeste, filtroAutor, idsTeste } from "../_shared/teste.ts";
import { entrarNaFila, fecharPedido, pedidoEsperando, pedidoNaFila, pedidoVisto, reabrirPedido, registrarPedido, retornoDosPedidos } from "../_shared/pedidos.ts";
import { MARCA, pedidoLimpo } from "../_shared/dominio/pedidos_dono.js";

const CHAVE_RE = /^[A-Za-z0-9-]{16,64}$/;
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const txt = (v: unknown, max: number) => (typeof v === "string" && v.trim() ? v.trim().slice(0, max) : null);
const setorValido = (id: string) => (CATALOGO as { id: string }[]).some((s) => s.id === id);
const hojeSP = () => new Date().toLocaleDateString("en-CA", { timeZone: "America/Sao_Paulo" });
const DATA_RE = /^\d{4}-\d{2}-\d{2}$/;


// PEDIDO DE FUNCAO NOVA (23/12/2026): quando a IA do painel ou o Muse nao consegue fazer algo, abre uma demanda "[FUNÇÃO NOVA] ...".
// Ela entra na lista de pedidos sem retorno e o aviso vai para tecnologia@, repetido ate chegar (_shared/pedidos.ts).
const deOnde = (req: Request) => { const o = req.headers.get("X-VEOS-Origem") ?? ""; return o.startsWith("mcp:") ? o.slice(4, 64) : o === "mcp" ? "assistente conectado" : o.startsWith("ia:") ? "IA do painel" : "tela"; };

// Membros ativos do mesmo "mundo": quem usa de verdade nao ve (nem atribui a) os robos de teste; o robo so ve robos.
async function nomes(eu: Membro) {
  const ms: { user_id: string; nome: string; papel: string }[] = await servico(`/rest/v1/membros?select=user_id,nome,papel&ativo=is.true${await filtroAutor(eu, "user_id")}`);
  return new Map(ms.map((m) => [m.user_id, m]));
}
/** A demanda (ou ata) e do mesmo mundo de quem pede (real x robo de teste)? */
async function mesmoMundo(eu: Membro, autor: string | null | undefined) {
  if (!autor || autor === eu.user_id) return true;
  return (await idsTeste()).includes(autor) === ehTeste(eu);
}

export async function rotearGestao(req: Request, partes: string[], eu: Membro) {
  const [, a, b, c] = partes;
  const post = req.method === "POST";
  const corpo = post ? ((await lerCorpo(req)) ?? {}) : {};
  if (post && !CHAVE_RE.test(req.headers.get("Idempotency-Key") ?? "")) throw new HttpError(400, "Idempotency-Key obrigatorio");
  const direcao = eu.papel === "direcao";

  // ------------------------------------------------------------ demandas
  if (a === "demandas" && !b && !post) {
    const q = new URL(req.url).searchParams;
    const visao = q.get("visao") ?? "minhas";
    const filtros: string[] = [];
    const estado = q.get("estado"), setor = q.get("setor");
    if (estado && ESTADOS[estado as keyof typeof ESTADOS]) filtros.push(`estado=eq.${estado}`);
    if (setor && setorValido(setor)) filtros.push(`setor_id=eq.${setor}`);
    if (!direcao) filtros.push(`or=(setor_id.eq.${eu.papel},responsavel.eq.${eu.user_id},solicitante.eq.${eu.user_id})`);
    if (visao === "minhas") filtros.push(`or=(responsavel.eq.${eu.user_id},solicitante.eq.${eu.user_id})`);
    if (visao === "setor") filtros.push(`setor_id=eq.${setor && direcao && setorValido(setor) ? setor : eu.papel}`);
    const busca = txt(q.get("q"), 80);
    if (busca) filtros.push(`titulo=ilike.*${encodeURIComponent(busca.replace(/[*,()]/g, " "))}*`);
    const [linhas, m] = await Promise.all([
      servico(`/rest/v1/demandas?select=*&order=prazo.nullslast,criado_em.desc&limit=300${filtros.map((f) => `&${f}`).join("")}${await filtroAutor(eu, "solicitante")}`),
      nomes(eu),
    ]);
    const hoje = hojeSP();
    return { membros: [...m.values()].map((x) => ({ user_id: x.user_id, nome: x.nome, papel: x.papel })), demandas: linhas.filter((d: any) => visivelPara(d, eu)).map((d: any) => ({ ...d, responsavel_nome: d.responsavel ? m.get(d.responsavel)?.nome ?? "—" : null, excecoes: classificarDemanda(d, hoje) })), hoje };
  }
  if (a === "demandas" && !b && post) {
    const tipo = String(corpo.tipo ?? "");
    if (!TIPOS[tipo as keyof typeof TIPOS]) throw new HttpError(400, "tipo inválido (solicitacao, tarefa, projeto_interno, decisao ou incidente_sistema)");
    const titulo = txt(corpo.titulo, 200);
    if (!titulo || titulo.length < 3) throw new HttpError(400, "informe o título (mínimo 3 letras)");
    const setor = String(corpo.setor_id ?? eu.papel);
    if (!setorValido(setor)) throw new HttpError(400, "diretoria inválida");
    const prioridade = String(corpo.prioridade ?? "normal");
    if (!PRIORIDADES[prioridade as keyof typeof PRIORIDADES]) throw new HttpError(400, "prioridade inválida");
    const prazo = corpo.prazo ? String(corpo.prazo) : null;
    if (prazo && !DATA_RE.test(prazo)) throw new HttpError(400, "prazo inválido (AAAA-MM-DD)");
    const principal = corpo.principal_id ? String(corpo.principal_id) : null;
    if (principal && !UUID_RE.test(principal)) throw new HttpError(400, "demanda principal inválida");
    // o mesmo pedido ja esta na fila do Claude Code: nao abre outro, anota que ele pediu de novo e passa na frente
    const paraClaude = titulo.startsWith(MARCA), igual = paraClaude ? await pedidoNaFila(eu.user_id, titulo) : null;
    if (igual) {
      await registrarPedido({ chave: `repetido:${crypto.randomUUID()}`, pedido: pedidoLimpo(titulo), autor: eu.user_id, origem: deOnde(req) });
      return { ...igual, repetido: true, aviso: "este pedido já está na fila do Claude Code e passou na frente" };
    }
    const [nova] = await servico("/rest/v1/demandas", { method: "POST", headers: { Prefer: "return=representation" }, body: JSON.stringify({ tipo, titulo, descricao: txt(corpo.descricao, 4000), setor_id: setor, principal_id: principal, solicitante: eu.user_id, prioridade, prazo, criterio_de_aceite: txt(corpo.criterio_de_aceite, 600) }) });
    await servico("/rest/v1/demandas_historico", { method: "POST", headers: { Prefer: "return=minimal" }, body: JSON.stringify({ demanda_id: nova.id, de_estado: null, para_estado: "triagem", usuario: eu.user_id, nota: "aberta" }) });
    if (paraClaude) await entrarNaFila(nova, deOnde(req)).catch((e) => console.error("fila do Claude Code", e)); // nunca derruba a criacao: a vigia acha a demanda e avisa
    return nova;
  }
  if (a === "demandas" && b && UUID_RE.test(b)) {
    const [d] = await servico(`/rest/v1/demandas?id=eq.${b}&select=*`);
    if (!d || !visivelPara(d, eu) || !(await mesmoMundo(eu, d.solicitante))) throw new HttpError(404, "demanda inexistente");
    if (!c && !post) {
      const [hist, com, sub, m] = await Promise.all([
        servico(`/rest/v1/demandas_historico?demanda_id=eq.${b}&select=de_estado,para_estado,usuario,nota,em&order=id`),
        servico(`/rest/v1/demandas_comentarios?demanda_id=eq.${b}&select=id,autor,texto,mencoes,em&order=em`),
        servico(`/rest/v1/demandas?principal_id=eq.${b}&select=id,codigo,titulo,estado,prazo,responsavel`),
        nomes(eu),
      ]);
      const nome = (u: string) => m.get(u)?.nome ?? "—";
      return { demanda: { ...d, responsavel_nome: d.responsavel ? nome(d.responsavel) : null, solicitante_nome: nome(d.solicitante), excecoes: classificarDemanda(d, hojeSP()) },
        historico: hist.map((h: any) => ({ ...h, nome: nome(h.usuario) })), comentarios: com.map((x: any) => ({ ...x, nome: nome(x.autor) })), subtarefas: sub };
    }
    if (c === "transicao" && post) {
      const para = String(corpo.para ?? "");
      // o solicitante reabre ou cancela a propria demanda (aberta por engano, ou pela IA no setor errado)
      const pode = direcao || d.setor_id === eu.papel || d.responsavel === eu.user_id || (["reaberta", "cancelada"].includes(para) && d.solicitante === eu.user_id);
      if (!pode) throw new HttpError(403, "só a diretoria responsável, o responsável, o solicitante (para reabrir ou cancelar) ou a direção movem esta demanda");
      const v = validarTransicao({ de: d.estado, para, tipo: d.tipo, nota: String(corpo.nota ?? ""), evidencia: String(corpo.evidencia ?? ""), bloqueio_motivo: String(corpo.bloqueio_motivo ?? ""), responsavel: corpo.responsavel ? String(corpo.responsavel) : d.responsavel });
      if (!v.ok) throw new HttpError(400, v.erro);
      const patch: Record<string, unknown> = { estado: para, atualizado_em: new Date().toISOString() };
      if (para === "atribuida") {
        const m = await nomes(eu);
        const alvo = m.get(String(corpo.responsavel));
        if (!alvo) throw new HttpError(400, "o responsável precisa ser um membro ativo do VEOS");
        patch.responsavel = alvo.user_id;
      }
      if (para === "bloqueada") patch.bloqueio_motivo = txt(corpo.bloqueio_motivo, 500);
      if (para === "andamento" || para === "revisao") patch.bloqueio_motivo = null;
      if (para === "encerrada") { patch.evidencia = txt(corpo.evidencia, 1500); patch.encerrado_em = new Date().toISOString(); }
      if (para === "cancelada") patch.encerrado_em = new Date().toISOString();
      if (para === "reaberta") { patch.encerrado_em = null; patch.evidencia = null; }
      await servico(`/rest/v1/demandas?id=eq.${b}&estado=eq.${d.estado}`, { method: "PATCH", headers: { Prefer: "return=minimal" }, body: JSON.stringify(patch) });
      await servico("/rest/v1/demandas_historico", { method: "POST", headers: { Prefer: "return=minimal" }, body: JSON.stringify({ demanda_id: b, de_estado: d.estado, para_estado: para, usuario: eu.user_id, nota: txt(corpo.nota ?? corpo.bloqueio_motivo ?? corpo.evidencia, 800) }) });
      // o dono do pedido fica sabendo quando fica pronto, volta para a fila ou para por falta de algo
      if (String(d.titulo).startsWith(MARCA)) await (para === "encerrada" || para === "cancelada" ? fecharPedido(b, { resolucao: String(patch.evidencia ?? corpo.nota ?? "") || null, pronto: para === "encerrada" }) : para === "reaberta" ? reabrirPedido(b) : para === "bloqueada" ? pedidoEsperando(b) : Promise.resolve()).catch((e: unknown) => console.error("retorno do pedido", e));
      return { ok: true, estado: para };
    }
    if (c === "comentarios" && post) {
      const texto = txt(corpo.texto, 2000);
      if (!texto) throw new HttpError(400, "escreva o comentário");
      await servico("/rest/v1/demandas_comentarios", { method: "POST", headers: { Prefer: "return=minimal" }, body: JSON.stringify({ demanda_id: b, autor: eu.user_id, texto, mencoes: mencoesDe(texto) }) });
      return { ok: true, mencoes: mencoesDe(texto) };
    }
  }

  // ------------------------------------------------------------ o que a pessoa pediu as IAs e o retorno de cada pedido
  if (a === "pedidos" && !b && !post) return await retornoDosPedidos(eu.user_id);
  if (a === "pedidos" && b && UUID_RE.test(b) && c === "visto" && post) { await pedidoVisto(b, eu.user_id); return { ok: true }; }

  // ------------------------------------------------------------ atas
  if (a === "atas" && !b && !post) {
    const atas = await servico(`/rest/v1/atas?select=*,acoes:ata_acoes(id,tipo,texto,setor_id,prazo,demanda_id)&order=reuniao_em.desc&limit=100${await filtroAutor(eu)}`);
    return { atas: atas.filter((x: any) => direcao || eu.papel === "secretaria" || (x.participantes ?? []).includes(eu.papel)) };
  }
  if (a === "atas" && !b && post) {
    if (!direcao && eu.papel !== "secretaria") throw new HttpError(403, "somente a direção e a secretaria registram atas");
    const titulo = txt(corpo.titulo, 200), quando = String(corpo.reuniao_em ?? "");
    if (!titulo || titulo.length < 3) throw new HttpError(400, "informe o título da ata");
    if (!Number.isFinite(Date.parse(quando))) throw new HttpError(400, "informe a data e hora da reunião");
    const setores = (xs: unknown) => (Array.isArray(xs) ? xs.map(String).filter(setorValido) : []);
    const [ata] = await servico("/rest/v1/atas", { method: "POST", headers: { Prefer: "return=representation" }, body: JSON.stringify({ titulo, tipo: ["semanal", "conselho", "outra"].includes(String(corpo.tipo)) ? corpo.tipo : "semanal", reuniao_em: new Date(quando).toISOString(), participantes: setores(corpo.participantes), ausentes: setores(corpo.ausentes), pauta: txt(corpo.pauta, 4000), resumo: txt(corpo.resumo, 6000), divergencias: txt(corpo.divergencias, 3000), reservado_ao_fundador: txt(corpo.reservado_ao_fundador, 3000), criado_por: eu.user_id }) });
    const acoes = (Array.isArray(corpo.acoes) ? corpo.acoes : []).slice(0, 40).map((x: any) => ({ ata_id: ata.id, tipo: x?.tipo === "decisao" ? "decisao" : "acao", texto: txt(x?.texto, 600), setor_id: x?.setor_id && setorValido(String(x.setor_id)) ? String(x.setor_id) : null, prazo: x?.prazo && DATA_RE.test(String(x.prazo)) ? String(x.prazo) : null })).filter((x: any) => x.texto && x.texto.length >= 3);
    if (acoes.length) await servico("/rest/v1/ata_acoes?on_conflict=ata_id,texto", { method: "POST", headers: { Prefer: "resolution=ignore-duplicates,return=minimal" }, body: JSON.stringify(acoes) });
    return ata;
  }
  if (a === "atas" && b && UUID_RE.test(b) && c === "revisar" && post) {
    if (!direcao) throw new HttpError(403, "somente a direção revisa uma ata");
    const [ata] = await servico(`/rest/v1/atas?id=eq.${b}&select=*,acoes:ata_acoes(*)`);
    if (!ata || !(await mesmoMundo(eu, ata.criado_por))) throw new HttpError(404, "ata inexistente");
    if (ata.estado === "revisada") return { ok: true, repetido: true, demandas_criadas: 0 };
    let criadas = 0;
    for (const x of ata.acoes ?? []) {
      if (x.tipo !== "acao" || x.demanda_id) continue; // só ação gera demanda; decisão é registro (uma ata não aprova política)
      const [d] = await servico("/rest/v1/demandas", { method: "POST", headers: { Prefer: "return=representation" }, body: JSON.stringify({ tipo: "tarefa", titulo: x.texto.slice(0, 200), descricao: `Origem: ${ata.codigo} · ${ata.titulo}`, setor_id: x.setor_id ?? "secretaria", solicitante: eu.user_id, prazo: x.prazo, origem: "ata", criterio_de_aceite: "ação cumprida e evidência registrada" }) });
      await servico("/rest/v1/demandas_historico", { method: "POST", headers: { Prefer: "return=minimal" }, body: JSON.stringify({ demanda_id: d.id, de_estado: null, para_estado: "triagem", usuario: eu.user_id, nota: `gerada pela ${ata.codigo}` }) });
      await servico(`/rest/v1/ata_acoes?id=eq.${x.id}`, { method: "PATCH", headers: { Prefer: "return=minimal" }, body: JSON.stringify({ demanda_id: d.id }) });
      criadas++;
    }
    await servico(`/rest/v1/atas?id=eq.${b}`, { method: "PATCH", headers: { Prefer: "return=minimal" }, body: JSON.stringify({ estado: "revisada", revisado_por: eu.user_id, revisado_em: new Date().toISOString() }) });
    return { ok: true, demandas_criadas: criadas };
  }

  // ------------------------------------------------------------ metas
  if (a === "metas" && !b && !post) {
    const rs: any[] = await servico(`/rest/v1/metas_revisoes?select=*&order=data_referencia.desc,em.desc&limit=1000${await filtroAutor(eu, "registrado_por")}`);
    const hoje = hojeSP();
    const porMeta = new Map<string, any[]>();
    for (const r of rs) { if (!direcao && r.setor_id !== eu.papel) continue; (porMeta.get(r.meta_ref) ?? porMeta.set(r.meta_ref, []).get(r.meta_ref)!).push(r); }
    return { metas: [...porMeta.values()].map((xs) => ({ ultima: xs[0], ...situacaoDaMeta(xs[0], hoje), tendencia: tendencia(xs), revisoes: xs.length })), hoje };
  }
  if (a === "metas" && b === "revisao" && post) {
    const setor = String(corpo.setor_id ?? eu.papel);
    if (!setorValido(setor)) throw new HttpError(400, "diretoria inválida");
    if (!direcao && setor !== eu.papel) throw new HttpError(403, "cada diretoria revisa as próprias metas");
    const meta_ref = txt(corpo.meta_ref, 80), titulo = txt(corpo.titulo, 200), fonte = txt(corpo.fonte, 300);
    if (!meta_ref || !titulo || !fonte) throw new HttpError(400, "informe meta, título e a FONTE do número");
    const data = String(corpo.data_referencia ?? hojeSP());
    if (!DATA_RE.test(data)) throw new HttpError(400, "data de referência inválida (AAAA-MM-DD)");
    if (!["alta", "media", "baixa"].includes(String(corpo.confianca))) throw new HttpError(400, "informe a confiança (alta, media ou baixa)");
    const num = (v: unknown) => (v === null || v === undefined || v === "" ? null : Number.isFinite(Number(v)) ? Number(v) : NaN);
    const plan = num(corpo.valor_planejado), real = num(corpo.valor_realizado);
    if (Number.isNaN(plan) || Number.isNaN(real)) throw new HttpError(400, "valores devem ser números (deixe vazio quando não houver dado: vazio nunca vira zero)");
    await servico("/rest/v1/metas_revisoes", { method: "POST", headers: { Prefer: "return=minimal" }, body: JSON.stringify({ meta_ref, setor_id: setor, titulo, unidade: txt(corpo.unidade, 30), valor_planejado: plan, valor_realizado: real, fonte, data_referencia: data, confianca: corpo.confianca, explicacao: txt(corpo.explicacao, 1500), plano_de_acao: txt(corpo.plano_de_acao, 1500), proposta: corpo.proposta !== false, registrado_por: eu.user_id }) });
    return { ok: true };
  }

  // ------------------------------------------------------------ excecoes e resumo diario (so leitura)
  if ((a === "excecoes" || a === "resumo-diario") && !b && !post) {
    if (!direcao && eu.papel !== "secretaria") throw new HttpError(403, "somente direção e secretaria");
    const hoje = hojeSP();
    const desde24 = encodeURIComponent(new Date(Date.now() - 864e5).toISOString());
    const [demF, metaF] = [await filtroAutor(eu, "solicitante"), await filtroAutor(eu, "registrado_por")];
    const [dem, metas, prop, sync, exec, par, ret, alertas]: any[] = await Promise.all([
      servico(`/rest/v1/demandas?estado=not.in.(encerrada,cancelada)&select=id,codigo,titulo,setor_id,estado,prazo,responsavel,criado_em,tipo&limit=1000${demF}`),
      servico(`/rest/v1/metas_revisoes?select=*&order=data_referencia.desc,em.desc&limit=1000${metaF}`),
      servico("/rest/v1/biblioteca_registros?tipo=eq.proposta&estado=eq.em_consulta&select=codigo&limit=500").catch(() => null),
      servico("/rest/v1/zoho_sync?estado=eq.erro&select=modulo&limit=100").catch(() => null),
      servico(`/rest/v1/ia_execucoes?em=gte.${desde24}&select=ok&limit=2000`).catch(() => null),
      servico(`/rest/v1/pareceres_agentes?criado_em=gte.${desde24}&select=veredito&limit=500`).catch(() => []),
      servico(`/rest/v1/pareceres_feedback?avaliacao=in.(errado,alarme_falso)&em=gte.${encodeURIComponent(new Date(Date.now() - 7 * 864e5).toISOString())}&select=id&limit=500`).catch(() => null),
      // alertas ativos do mundo de quem pede (os de registro, pedido, conta... de robo de teste ficam fora): alerta_eh_teste
      servico("/rest/v1/rpc/alertas_ativos_contagem", { method: "POST", body: JSON.stringify({ p_teste: ehTeste(eu) }) }).catch(() => null),
    ]);
    const exc: Record<string, any[]> = { sem_responsavel: [], bloqueada: [], vencida: [], triagem_parada: [] };
    for (const d of dem) for (const k of classificarDemanda(d, hoje)) exc[k].push({ id: d.id, codigo: d.codigo, titulo: d.titulo, setor_id: d.setor_id, estado: d.estado, prazo: d.prazo });
    const porMeta = new Map<string, any[]>();
    for (const r of metas) (porMeta.get(r.meta_ref) ?? porMeta.set(r.meta_ref, []).get(r.meta_ref)!).push(r);
    const metasSit = [...porMeta.values()].map((xs) => ({ meta_ref: xs[0].meta_ref, titulo: xs[0].titulo, setor_id: xs[0].setor_id, ...situacaoDaMeta(xs[0], hoje), tendencia: tendencia(xs) }));
    const metasAtrasadas = metasSit.filter((m) => m.atualizacao === "atrasada");
    const metasAbaixo = metasSit.filter((m) => m.resultado === "abaixo" || m.resultado === "atencao");
    const ver = (v: string) => par.filter((p: any) => p.veredito === v).length;
    if (a === "resumo-diario") {
      return { texto: montarResumoDiario({ hoje, demandas: { abertas: dem.length }, exc: { sem_responsavel: exc.sem_responsavel.length, bloqueada: exc.bloqueada.length, vencida: exc.vencida.length }, metasAtrasadas: metasAtrasadas.length, pareceres: { total: par.length, atencao: ver("ATENCAO"), critico: ver("CRITICO"), sem_dados: ver("SEM_DADOS") }, alertas: Number.isFinite(Number(alertas)) && alertas !== null ? Number(alertas) : "indisponível", dependeDeSecao5: false }) };
    }
    const falhasIA = exec ? exec.filter((x: any) => !x.ok).length : null;
    return {
      hoje,
      demandas: { abertas: dem.length, ...Object.fromEntries(Object.entries(exc).map(([k, v]) => [k, { total: v.length, itens: v.slice(0, 15) }])) },
      metas: { acompanhadas: metasSit.length, atrasadas: metasAtrasadas.slice(0, 15), abaixo_do_planejado: metasAbaixo.slice(0, 15), aviso: metasSit.length ? "Resultado ruim e atraso de atualização são coisas diferentes; tendência só com dados de produção." : "Nenhuma meta revisada ainda: não há o que comparar (não é zero)." },
      decisoes_pendentes: prop === null ? { situacao: "indisponível" } : { propostas_na_biblioteca: prop.length },
      sincronizacao_zoho: sync === null ? { situacao: "indisponível" } : { modulos_com_erro: sync.length },
      provedor_de_ia: exec === null ? { situacao: "indisponível" } : { execucoes_24h: exec.length, falhas_24h: falhasIA, taxa_falha_pct: exec.length ? Math.round((falhasIA! / exec.length) * 100) : null },
      pareceres_24h: { total: par.length, atencao: ver("ATENCAO"), critico: ver("CRITICO"), sem_dados: ver("SEM_DADOS") },
      pareceres_corrigidos_7d: ret === null ? { situacao: "indisponível" } : { total: ret.length },
      sem_fonte_de_dados: ["colaborador indisponível ou função descoberta (depende do cadastro do CHRO)", "certificado ou treinamento perto do vencimento (depende do cadastro do CHRO)", "backup ausente (o painel de saúde ainda não lê o resultado do workflow de backup)", "regra substituída (depende da versão das regras na Biblioteca)"],
    };
  }
  throw new HttpError(404, "rota de gestão inexistente");
}
