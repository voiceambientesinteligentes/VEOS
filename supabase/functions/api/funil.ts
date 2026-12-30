// FUNIL COMERCIAL PROPRIO na funcao "api" (CSO-05). Migracao: 20261222180000_funil_atividades.sql.
// Leads e negocios sao os registros "lead" e "oportunidade" do Comercial (criados e movidos por POST /registros, com as regras
// vivas e cadencias de sempre). Aqui: o quadro (registros + proxima atividade) e a agenda de atividades com lembrete.
//   GET  /funil                                   quadro: leads, negocios, atividades agendadas e recentes, pessoas (para o responsavel)
//   GET  /funil/atividades?registro=&cliente=     atividades de um lead/negocio ou de um cliente (todas as situacoes)
//   GET  /funil/atividades/:id                    atividade + historico (quem mudou o que e quando)
//   POST /funil/atividades                        cria {tipo, titulo, quando | data+hora, registro_id?, cliente_id?, responsavel?, lembrete_min?, duracao_min?, observacao?}
//                                                 (registro_id: lead/negocio do Comercial ou chamado do pos-venda)
//   POST /funil/atividades/:id                    altera/reagenda (parcial) ou conclui {acao: "feita", resultado?} / cancela {acao: "cancelar", motivo?}
// Robos de teste ficam separados por autor (filtroAutor). O lembrete e enviado pela varredura de 10 min (_shared/atividades_vigia.ts).
// deno-lint-ignore-file no-explicit-any
import { HttpError, lerCorpo, type Membro, servico } from "../_shared/banco.ts";
import { filtroAutor, idsTeste, ehTeste } from "../_shared/teste.ts";
import { lembreteEm, normalizarAtividade } from "../_shared/dominio/funil.js";
import { chamarPonte } from "../_shared/google.ts";

const CHAVE_RE = /^[A-Za-z0-9-]{16,64}$/;
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const PODE_FUNIL = ["direcao", "financas", "vendas", "marketing", "posvenda"];
const COLS = "id,registro_id,cliente_id,tipo,titulo,quando,duracao_min,responsavel,lembrete_min,lembrete_em,lembrete_enviado_em,estado,resultado,observacao,criado_por,criado_em,atualizado_em,concluida_em";
const REG_COLS = "id,tipo,titulo,estado,responsavel,prazo,valor::text,dados,criado_em,atualizado_em";
/** Setores cujo registro pode ser ligado a uma atividade: lead/negocio do Comercial e chamado do pos-venda (V26). */
export const SETORES_DO_VINCULO = ["vendas", "posvenda"];
const completo = { Prefer: "return=representation" };
const minimo = { Prefer: "return=minimal" };

/** Filtro por autor em que o autor SEMPRE enxerga o que criou (robo recem-criado ainda nao esta no cache de 5 min da lista de robos). */
async function filtroMeu(eu: Membro) {
  if (!ehTeste(eu)) return await filtroAutor(eu);
  const ids = await idsTeste();
  return `&or=(criado_por.eq.${eu.user_id}${ids.length ? `,criado_por.in.(${ids.join(",")})` : ""})`;
}

function exigir(eu: Membro) {
  if (!PODE_FUNIL.includes(eu.papel)) throw new HttpError(403, "o funil é da direção e das equipes de vendas, marketing, pós-venda e financeiro");
}

/** Pessoas ativas que podem ser responsaveis (robos so enxergam robos e vice-versa). */
async function pessoas(eu: Membro) {
  const [membros, testes] = await Promise.all([servico("/rest/v1/membros?ativo=is.true&select=user_id,nome,papel&order=nome&limit=300"), idsTeste()]);
  return (membros as any[]).filter((m) => m.user_id === eu.user_id || testes.includes(m.user_id) === ehTeste(eu)).map((m) => ({ user_id: m.user_id, nome: m.nome, papel: m.papel }));
}

async function atividadeVisivel(eu: Membro, id: string) {
  if (!UUID_RE.test(id)) throw new HttpError(404, "atividade inexistente");
  const [a] = await servico(`/rest/v1/atividades_comerciais?id=eq.${id}${await filtroMeu(eu)}&select=${COLS}`);
  if (!a) throw new HttpError(404, "atividade inexistente");
  return a;
}

/** Confere que o lead/negocio, o cliente e o responsavel existem e sao do mesmo "mundo" (real ou robo). */
async function conferirVinculos(eu: Membro, d: any) {
  const autor = await filtroMeu(eu);
  if (d.registro_id) {
    // lead/negocio do Comercial ou chamado do pos-venda (visita tecnica marcada pela agenda do funil)
    const [r] = await servico(`/rest/v1/registros?id=eq.${d.registro_id}&setor_id=in.(${SETORES_DO_VINCULO.join(",")})${autor}&select=id`);
    if (!r) throw new HttpError(400, "lead, negócio ou chamado não encontrado");
  }
  if (d.cliente_id) {
    const [c] = await servico(`/rest/v1/clientes?id=eq.${d.cliente_id}${autor}&select=id`);
    if (!c) throw new HttpError(400, "cliente não encontrado");
  }
  if (d.responsavel && !(await pessoas(eu)).some((p) => p.user_id === d.responsavel)) throw new HttpError(400, "responsável não encontrado entre as pessoas ativas do VEOS");
}

/** Fecha a tarefa do lembrete (se houver) quando a atividade e concluida, cancelada ou reagendada. */
async function fecharTarefaDoLembrete(id: string, estado: "feita" | "cancelada", eu: Membro) {
  await servico(`/rest/v1/tarefas?chave=like.atividade:${id}:*&estado=eq.aberta`, {
    method: "PATCH", headers: minimo, body: JSON.stringify({ estado, concluida_em: new Date().toISOString(), concluida_por: eu.user_id }),
  }).catch((e) => console.error("tarefa do lembrete", e));
}

const historico = (atividade_id: string, acao: string, antes: unknown, depois: unknown, usuario: string | null) =>
  servico("/rest/v1/atividades_comerciais_historico", { method: "POST", headers: minimo, body: JSON.stringify({ atividade_id, acao, antes, depois, usuario }) });

// A agenda do Google e a unica: atividade criada, remarcada ou cancelada aqui vai para la (30/12/2026). O id do
// compromisso fica no historico da criacao. Falha do Google nao desfaz a atividade; volta em "agenda".
const fimDe = (quando: string, min: unknown) => new Date(Date.parse(quando) + (Number(min) || 60) * 60_000).toISOString();
const SEM_AGENDA = "a agenda do Google não foi atualizada: confira em Integrações → E-mail e agenda";
async function eventoDa(id: string): Promise<string | null> {
  const l = await servico(`/rest/v1/atividades_comerciais_historico?atividade_id=eq.${id}&acao=eq.criada&select=depois&limit=1`);
  return l?.[0]?.depois?.google_evento ?? null;
}
async function mudarNaAgenda(id: string, acao: "remarcar" | "cancelar", dados: Record<string, unknown> = {}) {
  const evento = await eventoDa(id);
  if (!evento) return undefined;
  return await chamarPonte(acao, { id: evento, ...dados }).then(() => undefined).catch((e) => { console.error("agenda", e); return SEM_AGENDA; });
}

export async function rotearFunil(req: Request, partes: string[], eu: Membro) {
  const [, a, b] = partes;
  const post = req.method === "POST";
  const corpo = post ? ((await lerCorpo(req)) ?? {}) : {};
  const chave = req.headers.get("Idempotency-Key") ?? "";
  if (post && !CHAVE_RE.test(chave)) throw new HttpError(400, "Idempotency-Key obrigatorio");
  exigir(eu);
  const autor = await filtroMeu(eu);

  // ------------------------------------------------------------ quadro
  if (!post && !a) {
    const desde = new Date(Date.now() - 30 * 86_400_000).toISOString();
    const [registros, agendadas, recentes, gente] = await Promise.all([
      servico(`/rest/v1/registros?setor_id=eq.vendas&tipo=in.(lead,oportunidade)${autor}&select=${REG_COLS}&order=atualizado_em.desc&limit=1000`),
      servico(`/rest/v1/atividades_comerciais?estado=eq.agendada${autor}&select=${COLS}&order=quando&limit=1000`),
      servico(`/rest/v1/atividades_comerciais?estado=in.(feita,cancelada)&atualizado_em=gt.${encodeURIComponent(desde)}${autor}&select=${COLS}&order=atualizado_em.desc&limit=200`),
      pessoas(eu),
    ]);
    return { agora: new Date().toISOString(), registros, atividades: [...agendadas, ...recentes], pessoas: gente };
  }

  // ------------------------------------------------------------ atividades de um lead/negocio ou cliente
  if (!post && a === "atividades" && !b) {
    const q = new URL(req.url).searchParams;
    const reg = q.get("registro") ?? "", cli = q.get("cliente") ?? "";
    if (reg && !UUID_RE.test(reg)) throw new HttpError(400, "registro inválido");
    if (cli && !UUID_RE.test(cli)) throw new HttpError(400, "cliente inválido");
    const filtro = reg ? `&registro_id=eq.${reg}` : cli ? `&cliente_id=eq.${cli}` : "&estado=eq.agendada";
    const atividades = await servico(`/rest/v1/atividades_comerciais?select=${COLS}${filtro}${autor}&order=quando.desc&limit=200`);
    return { atividades, pessoas: await pessoas(eu) };
  }
  if (!post && a === "atividades" && b) {
    const at = await atividadeVisivel(eu, b);
    const [hist, membros] = await Promise.all([
      servico(`/rest/v1/atividades_comerciais_historico?atividade_id=eq.${b}&select=acao,antes,depois,usuario,em&order=id.desc&limit=100`),
      servico("/rest/v1/membros?select=user_id,nome&limit=500"),
    ]);
    const nome = new Map((membros as any[]).map((m) => [m.user_id, m.nome]));
    return { atividade: at, historico: (hist as any[]).map((x) => ({ ...x, usuario: x.usuario ? nome.get(x.usuario) ?? "—" : "sistema" })) };
  }

  // ------------------------------------------------------------ criar
  if (post && a === "atividades" && !b) {
    const { dados, erros } = normalizarAtividade(corpo);
    if (erros.length) throw new HttpError(400, erros.join(" "));
    await conferirVinculos(eu, dados);
    const k = `${eu.user_id}:${chave}`;
    const [ja] = await servico(`/rest/v1/atividades_comerciais?chave=eq.${encodeURIComponent(k)}&select=${COLS}`);
    if (ja) return { ...ja, repetido: true };
    const linha = { ...dados, chave: k, responsavel: dados.responsavel ?? eu.user_id, lembrete_em: lembreteEm(dados.quando, dados.lembrete_min), criado_por: eu.user_id };
    const [nova] = await servico("/rest/v1/atividades_comerciais", { method: "POST", headers: completo, body: JSON.stringify(linha) });
    let evento: string | null = null, agenda: string | undefined;
    if (corpo.sem_agenda !== true && !ehTeste(eu)) {
      evento = await chamarPonte("evento", { titulo: nova.titulo, inicio: nova.quando, fim: fimDe(nova.quando, nova.duracao_min), descricao: nova.observacao ?? "", convidados: [] })
        .then((r) => r.id as string).catch((e) => { console.error("agenda", e); agenda = SEM_AGENDA; return null; });
    }
    await historico(nova.id, "criada", null, evento ? { ...dados, google_evento: evento } : dados, eu.user_id);
    return agenda ? { ...nova, agenda } : nova;
  }

  // ------------------------------------------------------------ alterar / concluir / cancelar
  if (post && a === "atividades" && b) {
    const at = await atividadeVisivel(eu, b);
    if (at.estado !== "agendada") throw new HttpError(400, `esta atividade já está ${at.estado} e não pode mais mudar`);
    const agora = new Date().toISOString();
    if (corpo.acao === "feita" || corpo.acao === "cancelar") {
      const estado = corpo.acao === "feita" ? "feita" : "cancelada";
      const texto = String(corpo.resultado ?? corpo.motivo ?? "").trim().slice(0, 2000) || null;
      await servico(`/rest/v1/atividades_comerciais?id=eq.${b}&estado=eq.agendada`, {
        method: "PATCH", headers: minimo, body: JSON.stringify({ estado, resultado: texto, concluida_em: agora, concluida_por: eu.user_id, atualizado_em: agora }),
      });
      await historico(b, estado, { estado: "agendada" }, { estado, resultado: texto }, eu.user_id);
      await fecharTarefaDoLembrete(b, estado === "feita" ? "feita" : "cancelada", eu);
      const agenda = estado === "cancelada" ? await mudarNaAgenda(b, "cancelar") : undefined;
      return { id: b, estado, ...(agenda ? { agenda } : {}) };
    }
    const { dados, erros } = normalizarAtividade(corpo, { parcial: true });
    if (erros.length) throw new HttpError(400, erros.join(" "));
    if (!Object.keys(dados).length) throw new HttpError(400, "nada para alterar");
    await conferirVinculos(eu, dados);
    const mudou = (k: string) => Object.prototype.hasOwnProperty.call(dados, k);
    const patch: any = { ...dados, atualizado_em: agora };
    if (mudou("quando") || mudou("lembrete_min")) {
      patch.lembrete_em = lembreteEm(dados.quando ?? at.quando, mudou("lembrete_min") ? dados.lembrete_min : at.lembrete_min);
      patch.lembrete_enviado_em = null; // reagendou: o lembrete vale de novo
      await fecharTarefaDoLembrete(b, "cancelada", eu);
    }
    const antes = Object.fromEntries(Object.keys(dados).map((k) => [k, at[k] ?? null]));
    await servico(`/rest/v1/atividades_comerciais?id=eq.${b}&estado=eq.agendada`, { method: "PATCH", headers: minimo, body: JSON.stringify(patch) });
    await historico(b, "alterada", antes, dados, eu.user_id);
    const agenda = mudou("quando") || mudou("duracao_min") || mudou("titulo")
      ? await mudarNaAgenda(b, "remarcar", { inicio: dados.quando ?? at.quando, fim: fimDe(dados.quando ?? at.quando, dados.duracao_min ?? at.duracao_min), titulo: dados.titulo ?? at.titulo })
      : undefined;
    return { id: b, ok: true, ...(agenda ? { agenda } : {}) };
  }
  throw new HttpError(404, "rota do funil inexistente");
}
