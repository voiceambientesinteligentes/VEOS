// Setores vivos na funcao "api": registros por setor (validados pelo catalogo), tarefas,
// alertas e Radar. Toda gravacao roda a varredura do setor: alertas reagem na hora.
//   GET  /radar                  alertas ativos + tarefas abertas + resumo por setor
//   POST /radar/varrer           varre todos os setores acessiveis
//   GET  /setor/:id              registros, tarefas e alertas do setor
//   GET  /setor/posvenda/entregas pedidos entregues: aceite e garantia, itens sem valores (pos-venda, operacoes, direcao)
//   POST /registros              cria  {setor, tipo, titulo, estado?, responsavel?, prazo?, valor?, dados}
//   POST /registros/:id          altera (parcial) {setor, ...}
//   POST /tarefas                cria tarefa manual {setor, titulo, papel?, prazo?}
//   POST /tarefas/:id            {estado: feita|cancelada}
//   POST /alertas/:id            {estado: dispensado}
import { CATALOGO } from "../_shared/setores/catalogo.ts";
import type { Setor } from "../_shared/setores/motor.ts";
import { RegistroInvalido, tipoDoSetor, validarRegistro } from "../_shared/setores/registros.ts";
import { varrer } from "../_shared/setores/varredura.ts";
import { vigiarBiblioteca, vigiarFluxo } from "../_shared/fluxo_vigia.ts";
import { vigiarCadencias } from "../_shared/comercial_vigia.ts";
import { vigiarCaixa } from "../_shared/caixa_vigia.ts";
import { HttpError, lerCorpo, type Membro, registrarAcesso, servico } from "../_shared/banco.ts";
import { ehTeste, idsTeste } from "../_shared/teste.ts";
import { travarRegistro } from "./entrega.ts";
import { vazamentosDoConteudo } from "../_shared/dominio/conteudo.js";
import { avisoVazamento } from "../_shared/dominio/campanha.js";

/**
 * Registros dos robos de teste: somem do Radar e dos setores de quem usa de verdade (e vice-versa).
 * Linha ligada a registro: vale o autor do registro. Sem registro (tarefa manual): vale quem criou (criado_por).
 * Sem registro e sem autor (alerta das vigias, tarefa do sistema): aparece para todos.
 */
export async function separarTeste<T extends { registro_id?: string | null; criado_por?: string | null }>(eu: Membro, linhas: T[]): Promise<T[]> {
  const ids = await idsTeste();
  const teste = ehTeste(eu);
  if (!ids.length) return teste ? linhas.filter((l) => !l.registro_id && !l.criado_por) : linhas;
  const robos = new Set(ids);
  const deTeste = new Set((await servico(`/rest/v1/registros?criado_por=in.(${ids.join(",")})&select=id&limit=10000`)).map((r: { id: string }) => r.id));
  return linhas.filter((l) => {
    if (l.registro_id) return deTeste.has(l.registro_id) === teste;
    if (l.criado_por) return robos.has(l.criado_por) === teste;
    return true;
  });
}

/**
 * Filtro PostgREST de registros do mundo de quem pede: o robo ve so o que os robos criaram; o real, o resto, inclusive
 * registro sem autor (criado pelo sistema). not.in sozinho descartaria criado_por nulo.
 */
async function mundoDoRegistro(eu: Membro): Promise<string> {
  const ids = await idsTeste();
  if (ehTeste(eu)) return ids.length ? `&criado_por=in.(${ids.join(",")})` : "&criado_por=is.null&id=is.null";
  return ids.length ? `&or=(criado_por.is.null,criado_por.not.in.(${ids.join(",")}))` : "";
}

/** Codigo de cliente (CLI-) e de pedido (PED-) citado num registro: normalizado e conferido no mundo de quem grava (V24). */
const REFERENCIAS = [
  { campo: "cliente_ref", tabela: "clientes", coluna: "codigo", prefixo: "CLI", nome: "cliente" },
  { campo: "pedido_ref", tabela: "pedidos", coluna: "numero", prefixo: "PED", nome: "pedido" },
] as const;
export const normalizarCodigo = (v: unknown) => String(v ?? "").trim().toUpperCase().replace(/\s+/g, "");
async function conferirReferencias(eu: Membro, tipo: { campos: { id: string }[] }, entrada: Record<string, unknown>, existente: Record<string, unknown> | null) {
  const dados = entrada.dados as Record<string, unknown> | undefined;
  if (!dados || typeof dados !== "object" || Array.isArray(dados)) return;
  const antes = (existente?.dados as Record<string, unknown>) ?? {};
  for (const r of REFERENCIAS) {
    if (!tipo.campos.some((c) => c.id === r.campo) || typeof dados[r.campo] !== "string" || !String(dados[r.campo]).trim()) continue;
    const cod = normalizarCodigo(dados[r.campo]);
    dados[r.campo] = cod;
    // reenviar o mesmo codigo (o formulario manda tudo) nao confere de novo
    if (normalizarCodigo(antes[r.campo]) === cod) continue;
    if (!new RegExp(`^${r.prefixo}-[A-Z0-9]{1,15}$`).test(cod)) throw new HttpError(400, `${r.nome} ${cod} não encontrado: use o código ${r.prefixo}- do VEOS`);
    const [linha] = await servico(`/rest/v1/${r.tabela}?${r.coluna}=eq.${encodeURIComponent(cod)}&select=criado_por&limit=1`);
    const ids = linha ? await idsTeste() : [];
    if (!linha || (linha.criado_por !== eu.user_id && ids.includes(linha.criado_por) !== ehTeste(eu))) throw new HttpError(400, `${r.nome} ${cod} não encontrado`);
  }
}

/** A linha (tarefa/alerta) e do mundo de quem pede? Mesma regra do Radar (separarTeste). */
async function doMeuMundo(eu: Membro, linha: { registro_id?: string | null; criado_por?: string | null }) {
  return (await separarTeste(eu, [linha])).length > 0;
}

// Setores com dados sensiveis: so direcao e o proprio setor.
const RESTRITOS: Record<string, string[]> = { financas: ["direcao", "financas"], pessoas: ["direcao", "pessoas"] };
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const CHAVE_RE = /^[A-Za-z0-9-]{16,64}$/;
const DATA_RE = /^\d{4}-\d{2}-\d{2}$/;
const SETORES = CATALOGO as unknown as Setor[];

export const podeVer = (eu: Membro, setor: string) => !RESTRITOS[setor] || RESTRITOS[setor].includes(eu.papel);
export const acessiveis = (eu: Membro) => SETORES.filter((s) => podeVer(eu, s.id)).map((s) => s.id);

// Secretaria (recepcao): LE todos os setores que nao sao restritos, com valores (decisao do Fernando em 23/12/2026: uma
// so pessoa faz a gestao de todos os setores). Gravar fora da Secretaria continua so o lead do Contato rapido.
export const RECEPCAO = "secretaria";
const SETORES_DA_RECEPCAO = ["secretaria", "vendas"];
/** Setor que a pessoa abre nas rotas de setores (podeVer + o recorte da recepcao). */
export const veSetor = (eu: Pick<Membro, "papel">, setor: string) => podeVer(eu as Membro, setor);
void SETORES_DA_RECEPCAO;
const meusSetores = (eu: Membro) => SETORES.filter((s) => veSetor(eu, s.id)).map((s) => s.id);
/** Registro do Comercial como a recepcao ve: sem valor, campos em dinheiro nem motivo da perda. */
export function semValoresParaRecepcao(s: Setor, r: Record<string, unknown>) {
  const tipo = s.registros.find((t) => t.tipo === r.tipo);
  const fora = new Set(["motivo_perda", ...(tipo?.campos ?? []).filter((c) => c.tipo === "dinheiro").map((c) => c.id)]);
  const dados = Object.fromEntries(Object.entries((r.dados as Record<string, unknown>) ?? {}).filter(([k]) => !fora.has(k)));
  const { valor: _v, ...resto } = r;
  return { ...resto, dados };
}
/** Entregas dos pedidos para o pos-venda: so numero, cliente, datas e itens (nome, tipo, quantidade), em ordem. */
export function entregasSemValores(pedidos: Record<string, unknown>[]) {
  return pedidos.map((p) => ({
    id: p.id, numero: p.numero, cliente_nome: p.cliente_nome, estado: p.estado, entregue_em: p.entregue_em ?? null, aceite_em: p.aceite_em ?? null, garantia_ate: p.garantia_ate ?? null,
    itens: ((p.itens as Record<string, unknown>[]) ?? []).sort((a, b) => Number(a.ordem) - Number(b.ordem)).map((i) => ({ nome: i.nome, tipo: i.tipo, quantidade: Number(i.quantidade) })),
  }));
}
/** Quem conclui/cancela uma tarefa: a direcao, o papel do setor da tarefa ou a pessoa responsavel por ela. */
export const podeConcluirTarefa = (eu: Pick<Membro, "papel" | "user_id">, t: { setor_id: string; responsavel?: string | null }) =>
  eu.papel === "direcao" || eu.papel === t.setor_id || (!!t.responsavel && t.responsavel === eu.user_id);

function setorDe(eu: Membro, id: unknown): Setor {
  const s = SETORES.find((x) => x.id === id);
  if (!s) throw new HttpError(404, "setor inexistente");
  if (!veSetor(eu, s.id)) throw new HttpError(403, `acesso restrito ao setor ${s.nome}`);
  return s;
}

function chave(req: Request, eu: Membro) {
  const c = req.headers.get("Idempotency-Key") ?? "";
  if (!CHAVE_RE.test(c)) throw new HttpError(400, "Idempotency-Key obrigatorio (16-64 caracteres)");
  return `${eu.user_id}:${c}`;
}

export async function rotearSetores(req: Request, partes: string[], eu: Membro) {
  const [raiz, id, sub] = partes;
  try {
    if (raiz === "radar" && req.method === "GET" && !id) {
      // recepcao: so o Radar da Secretaria e as tarefas dela (as do Comercial ficam com o Comercial)
      const recepcao = false; // a secretaria le o Radar de todos os setores (decisao do Fernando em 23/12/2026)
      const lista = (recepcao ? [RECEPCAO] : acessiveis(eu)).join(",");
      const filtroTarefas = recepcao && UUID_RE.test(eu.user_id) ? `or=(setor_id.eq.${RECEPCAO},responsavel.eq.${eu.user_id})` : `setor_id=in.(${lista})`;
      const [alertas, tarefas, ultima] = await Promise.all([
        servico(`/rest/v1/alertas?estado=eq.ativo&setor_id=in.(${lista})&select=id,chave,setor_id,sentinela,severidade,titulo,mensagem,fonte,registro_id,rascunhos,notificar,criado_em,atualizado_em&order=atualizado_em.desc&limit=500`),
        servico(`/rest/v1/tarefas?estado=eq.aberta&${filtroTarefas}&select=id,setor_id,titulo,papel,prazo,origem,responsavel,registro_id,criado_por,criado_em&order=prazo.asc.nullslast&limit=500`),
        servico("/rest/v1/varreduras?select=origem,alertas_ativos,novos,resolvidos,ms,em&order=em.desc&limit=1"),
      ]);
      return { alertas: await separarTeste(eu, alertas), tarefas: await separarTeste(eu, tarefas), ultima_varredura: ultima[0] ?? null, setores: recepcao ? [RECEPCAO] : acessiveis(eu) };
    }
    if (raiz === "radar" && req.method === "POST" && id === "varrer") {
      const r = await varrer(SETORES, meusSetores(eu), `manual:${eu.email}`);
      if (eu.papel !== "direcao") return r;
      // direcao: tambem as vigias proprias (fluxo/compras/caixa e Biblioteca)
      const [fluxo, biblioteca, caixa, cadencias] = await Promise.all([vigiarFluxo(), vigiarBiblioteca(), vigiarCaixa().catch((e) => { console.error("vigia do caixa", e); return null; }),
        vigiarCadencias().catch((e) => { console.error("cadencias do comercial", e); return null; })]);
      return { ...r, fluxo, biblioteca, caixa, cadencias };
    }

    // L5 (23/12/2026): o pos-venda ve as entregas, o aceite e a garantia dos pedidos (sem valores, sem precos nem custos),
    // para atender o alerta FLX_GARANTIA_TERMINANDO e os chamados sem abrir o fluxo financeiro do pedido
    if (raiz === "setor" && req.method === "GET" && id === "posvenda" && sub === "entregas") {
      if (!["direcao", "posvenda", "operacoes"].includes(eu.papel)) throw new HttpError(403, "entregas dos pedidos: pós-venda, operações e direção");
      const pedidos = await servico(`/rest/v1/pedidos?estado=in.(entregue,faturado,concluido)${await mundoDoRegistro(eu)}&select=id,numero,cliente_nome,estado,entregue_em,aceite_em,garantia_ate,itens:pedido_itens(ordem,nome,tipo,quantidade)&order=entregue_em.desc.nullslast&limit=300`);
      return { pedidos: entregasSemValores(pedidos) };
    }
    if (raiz === "setor" && req.method === "GET" && id) {
      const s = setorDe(eu, id);
      const autor = await mundoDoRegistro(eu);
      // filtros opcionais (usados pela IA e pelo MCP): ?tipo=&estado=&busca=&limite=
      const q = new URL(req.url).searchParams;
      // recepcao no Comercial: so os leads (conferir telefone repetido no Contato rapido), sem valores nem o Radar do setor
      const recepcaoNoComercial = false; // leitura completa para a secretaria (decisao do Fernando em 23/12/2026)
      const tipoF = recepcaoNoComercial ? "&tipo=eq.lead" : s.registros.some((t) => t.tipo === q.get("tipo")) ? `&tipo=eq.${q.get("tipo")}` : "";
      const estadoF = /^[a-z_]{2,40}$/.test(q.get("estado") ?? "") ? `&estado=eq.${q.get("estado")}` : "";
      const sem = (t: unknown) => String(t ?? "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
      const termo = sem(q.get("busca")).trim().slice(0, 80);
      const limite = Math.max(1, Math.min(500, Number(q.get("limite")) || 500));
      const [todos, tarefas, alertas] = await Promise.all([
        servico(`/rest/v1/registros?setor_id=eq.${s.id}${autor}${tipoF}${estadoF}&select=id,tipo,titulo,estado,responsavel,prazo,valor::text,dados,criado_em,atualizado_em&order=atualizado_em.desc&limit=500`),
        servico(`/rest/v1/tarefas?setor_id=eq.${s.id}&estado=eq.aberta&select=id,titulo,papel,prazo,origem,responsavel,registro_id,criado_por,criado_em&order=prazo.asc.nullslast&limit=300`),
        servico(`/rest/v1/alertas?setor_id=eq.${s.id}&estado=eq.ativo&select=id,sentinela,severidade,titulo,mensagem,fonte,registro_id,rascunhos,notificar,atualizado_em&order=atualizado_em.desc&limit=300`),
      ]);
      // LGPD: dados de funcionarios (setor Pessoas) lidos ficam no registro de acessos (V31)
      if (s.id === "pessoas") await registrarAcesso(eu.user_id, "setor:pessoas", "leitura");
      const legiveis = recepcaoNoComercial ? todos.map((r: Record<string, unknown>) => semValoresParaRecepcao(s, r)) : todos;
      const filtrados = termo ? legiveis.filter((r: Record<string, unknown>) => sem(`${r.titulo} ${JSON.stringify(r.dados ?? {})}`).includes(termo)) : legiveis;
      const registros = filtrados.slice(0, limite);
      // pedido com limite (IA/MCP): tarefas e alertas resumidos
      const curto = q.has("limite");
      const [t0, a0] = await Promise.all([separarTeste(eu, tarefas), separarTeste(eu, alertas)]);
      const t = recepcaoNoComercial ? t0.filter((x: Record<string, unknown>) => x.responsavel === eu.user_id) : t0;
      const a = recepcaoNoComercial ? [] : a0;
      // total real (antes do limite); a leitura do banco para em 500 por setor
      return { setor: s.id, registros, total_registros: filtrados.length, tarefas: curto ? t.slice(0, 15) : t, alertas: curto ? a.slice(0, 10).map((x: Record<string, unknown>) => ({ id: x.id, severidade: x.severidade, titulo: x.titulo, registro_id: x.registro_id })) : a };
    }

    // historico de um registro: quem mudou o que e quando (so de registros que a pessoa pode ver)
    if (raiz === "registros" && req.method === "GET" && id && sub === "historico") {
      if (!UUID_RE.test(id)) throw new HttpError(404, "registro inexistente");
      const [r] = await servico(`/rest/v1/registros?id=eq.${id}${await mundoDoRegistro(eu)}&select=id,setor_id,titulo`);
      // recepcao: so o historico da Secretaria (o do Comercial traz valores)
      if (!r || !veSetor(eu, r.setor_id)) throw new HttpError(404, "registro inexistente");
      const [hist, membros] = await Promise.all([
        servico(`/rest/v1/registros_historico?registro_id=eq.${id}&select=acao,de_estado,para_estado,mudancas,usuario,em&order=id.desc&limit=100`),
        servico("/rest/v1/membros?select=user_id,nome"),
      ]);
      const nome = new Map(membros.map((m: { user_id: string; nome: string }) => [m.user_id, m.nome]));
      return { registro: r.titulo, historico: hist.map((x: { usuario: string | null }) => ({ ...x, usuario: x.usuario ? nome.get(x.usuario) ?? "—" : "sistema" })) };
    }
    if (raiz === "registros" && req.method === "POST") {
      const b = (await lerCorpo(req)) as Record<string, unknown>;
      const s = setorDe(eu, b.setor);
      // recepcao no Comercial: so cria lead (Contato rapido); alterar negocio e lead fica com o Comercial
      if (eu.papel === RECEPCAO && s.id !== RECEPCAO && (id || b.tipo !== "lead")) throw new HttpError(403, "a secretaria só registra o contato (lead); o resto fica com o Comercial");
      const k = chave(req, eu);
      let tipo, existente = null, registroId: string | null = null;
      if (id) {
        if (!UUID_RE.test(id)) throw new HttpError(404, "registro inexistente");
        // so registro do mundo de quem pede (robo de teste nao altera negocio real, e vice-versa)
        const rows = await servico(`/rest/v1/registros?id=eq.${id}&setor_id=eq.${s.id}${await mundoDoRegistro(eu)}&select=id,tipo,titulo,estado,responsavel,prazo,valor::text,dados`);
        if (!rows.length) throw new HttpError(404, "registro inexistente");
        existente = rows[0];
        registroId = id;
        tipo = tipoDoSetor(s, existente.tipo);
      } else {
        tipo = tipoDoSetor(s, b.tipo);
      }
      const { setor: _s, tipo: _t, ...entrada } = b;
      await conferirReferencias(eu, tipo, entrada, existente);
      // conteudo do Marketing vai ao publico (Instagram): custo, margem ou preco de compra na legenda/roteiro barram (L8)
      if (s.id === "marketing" && tipo.tipo === "conteudo") {
        const dadosNovos = (entrada.dados && typeof entrada.dados === "object" && !Array.isArray(entrada.dados)) ? entrada.dados as Record<string, unknown> : {};
        const v = vazamentosDoConteudo({ titulo: entrada.titulo ?? existente?.titulo, dados: { ...(existente?.dados ?? {}), ...dadosNovos } });
        if (v.length) throw new HttpError(400, avisoVazamento(v));
      }
      const campos = validarRegistro(s, tipo, entrada, existente, { papel: eu.papel, nome: eu.nome, hoje: new Date(Date.now() - 3 * 3600_000).toISOString().slice(0, 10) });
      await travarRegistro(eu, tipo.tipo, existente?.estado ?? null, entrada.estado, { ...(existente?.dados ?? {}), ...(entrada.dados as Record<string, unknown> ?? {}) });
      const reg = await servico("/rest/v1/rpc/salvar_registro", {
        method: "POST",
        body: JSON.stringify({ p: { chave: k, usuario_id: eu.user_id, modo: id ? "alterar" : "criar", registro_id: registroId, setor: s.id, tipo: tipo.tipo, campos } }),
      });
      const varredura = await varrer(SETORES, [s.id], `registro:${eu.email}`);
      // comercial: o primeiro toque da cadencia (ex.: responder o lead em ate 1 hora) nasce na hora
      const cadencia = s.id === "vendas" ? await vigiarCadencias(Date.now(), reg.id).catch((e) => { console.error("cadencia", e); return null; }) : null;
      const alertas = await servico(`/rest/v1/alertas?setor_id=eq.${s.id}&estado=eq.ativo&registro_id=eq.${reg.id}&select=severidade,titulo,mensagem`);
      return { ...reg, varredura, cadencia, alertas_do_registro: alertas };
    }

    if (raiz === "tarefas" && req.method === "POST" && !id) {
      const b = (await lerCorpo(req)) as Record<string, unknown>;
      const s = setorDe(eu, b.setor);
      // a chave de idempotencia vai para a tarefa: clique duplo ou repeticao devolve a mesma tarefa
      const k = `manual:${chave(req, eu)}`;
      if (typeof b.titulo !== "string" || !b.titulo.trim() || b.titulo.length > 240) throw new HttpError(400, "título obrigatório (até 240)");
      if (b.prazo && !(typeof b.prazo === "string" && DATA_RE.test(b.prazo))) throw new HttpError(400, "prazo inválido (AAAA-MM-DD)");
      const papeis = [...s.equipe.map((p) => p.papel), s.sigla];
      if (b.papel && !papeis.includes(String(b.papel))) throw new HttpError(400, `papel inválido; use: ${papeis.join(", ")}`);
      const [t] = await servico("/rest/v1/tarefas?on_conflict=chave", {
        method: "POST", headers: { Prefer: "return=representation,resolution=ignore-duplicates" },
        body: JSON.stringify({ setor_id: s.id, titulo: b.titulo.trim(), papel: b.papel || null, prazo: b.prazo || null, origem: "manual", criado_por: eu.user_id, chave: k }),
      });
      if (t) return t;
      const [ja] = await servico(`/rest/v1/tarefas?chave=eq.${encodeURIComponent(k)}&select=*`);
      if (!ja) throw new HttpError(409, "tarefa repetida, mas a original não foi encontrada");
      return { ...ja, repetido: true };
    }
    if (raiz === "tarefas" && req.method === "POST" && id) {
      if (!UUID_RE.test(id)) throw new HttpError(404, "tarefa inexistente");
      const b = (await lerCorpo(req)) as Record<string, unknown>;
      if (!["feita", "cancelada"].includes(String(b.estado))) throw new HttpError(400, "estado: feita ou cancelada");
      const [t] = await servico(`/rest/v1/tarefas?id=eq.${id}&select=setor_id,estado,registro_id,criado_por,papel,responsavel`);
      if (!t || !(await doMeuMundo(eu, t))) throw new HttpError(404, "tarefa inexistente");
      // a tarefa e de quem e responsavel por ela, do papel do setor dela ou da direcao (V9)
      if (t.responsavel !== eu.user_id) setorDe(eu, t.setor_id);
      if (!podeConcluirTarefa(eu, t)) throw new HttpError(403, "só a direção, o setor da tarefa ou a pessoa responsável conclui esta tarefa");
      const mudou = await servico(`/rest/v1/tarefas?id=eq.${id}&estado=eq.aberta`, {
        method: "PATCH", headers: { Prefer: "return=representation" },
        body: JSON.stringify({ estado: b.estado, concluida_em: new Date().toISOString(), concluida_por: eu.user_id }),
      });
      if (!Array.isArray(mudou) || !mudou.length) {
        // ja estava feita/cancelada (ou mudou entre a leitura e a gravacao): nada foi alterado
        const [agora] = await servico(`/rest/v1/tarefas?id=eq.${id}&select=estado`);
        throw new HttpError(409, `a tarefa já está ${agora?.estado ?? t.estado}`);
      }
      return { id, estado: b.estado };
    }
    if (raiz === "alertas" && req.method === "POST" && id) {
      if (!UUID_RE.test(id)) throw new HttpError(404, "alerta inexistente");
      const b = (await lerCorpo(req)) as Record<string, unknown>;
      if (b.estado !== "dispensado") throw new HttpError(400, "estado: dispensado");
      const [a] = await servico(`/rest/v1/alertas?id=eq.${id}&select=setor_id,registro_id`);
      if (!a || !(await doMeuMundo(eu, a))) throw new HttpError(404, "alerta inexistente");
      setorDe(eu, a.setor_id);
      if (eu.papel === RECEPCAO && a.setor_id !== RECEPCAO) throw new HttpError(403, "a secretaria dispensa só os alertas da Secretaria");
      await servico(`/rest/v1/alertas?id=eq.${id}&estado=eq.ativo`, {
        method: "PATCH", body: JSON.stringify({ estado: "dispensado", dispensado_por: eu.user_id, atualizado_em: new Date().toISOString() }),
      });
      return { id, estado: "dispensado" };
    }
  } catch (e) {
    if (e instanceof RegistroInvalido) throw new HttpError(400, e.message);
    throw e;
  }
  throw new HttpError(404, "rota inexistente");
}
