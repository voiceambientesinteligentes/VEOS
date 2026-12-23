// CADASTROS INTERNOS na funcao "api": catalogo tipado que a empresa preenche pelo uso (comeca vazio). Migracao: 20261222140000.
//   GET  /cadastros/tipos                         catalogo visivel ao perfil (com total de itens ativos)
//   GET  /cadastros/lista?tipo=&estado=           itens de um tipo (estado = ativo | arquivado | todos; padrao ativo)
//   POST /cadastros {tipo, dados}                 cria
//   PUT|POST /cadastros/:id {dados}               atualiza (grava historico antes/depois)
//   POST /cadastros/:id/arquivar {nota?}          arquiva (nunca apaga)
//   GET  /cadastros/:id/historico                 quem criou/alterou/arquivou, com o antes e o depois
//   GET  /cadastros/a-vencer                      vencidos e a vencer (direcao, pessoas e secretaria; secretaria nao ve o conteudo de itens sensiveis)
// Robos de teste (@veos-teste.invalid): o que eles cadastram nao aparece para quem usa de verdade (e vice-versa).
// Privacidade: direcao ve tudo; cada diretoria so os tipos do proprio setor; sensiveis (LGPD) so direcao e setor dono.
// deno-lint-ignore-file no-explicit-any
import { HttpError, lerCorpo, type Membro, servico } from "../_shared/banco.ts";
import {
  AMBIENTES, aVencer, conflitosDeAgenda, descreverTipo, podeAcessarTipo, situacaoValidade, TIPOS_POR_ID, tiposVisiveis, validarCadastro,
} from "../_shared/dominio/cadastros.js";
import { ehTeste, filtroAutor, idsTeste } from "../_shared/teste.ts";

/** Cadastro do mesmo "mundo" de quem pede (robo de teste x real); o autor sempre enxerga o que criou. */
async function mesmoMundo(eu: Membro, criadoPor: string | null | undefined) {
  if (!criadoPor || criadoPor === eu.user_id) return true;
  return (await idsTeste()).includes(criadoPor) === ehTeste(eu);
}

const CHAVE_RE = /^[A-Za-z0-9-]{16,64}$/;
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const hojeSP = () => new Date().toLocaleDateString("en-CA", { timeZone: "America/Sao_Paulo" });
const minimo = { Prefer: "return=minimal" };
const completo = { Prefer: "return=representation" };

function erroDeValidacao(v: { erros: { mensagem: string }[] }) {
  return new HttpError(400, v.erros.map((e) => e.mensagem).join(" "));
}

// Reunioes do mesmo dia (ativas) para checar conflito de horario do mesmo participante.
async function checarAgenda(eu: Membro, dados: any, idAtual: string | null) {
  // so reunioes do mesmo "mundo" (reuniao de robo de teste nao bloqueia agenda real)
  const mesmoDia: any[] = await servico(`/rest/v1/cadastros?tipo=eq.reuniao_agenda&estado=eq.ativo&dados->>data=eq.${encodeURIComponent(String(dados.data))}${await filtroAutor(eu)}&select=id,titulo,dados&limit=300`);
  const conflitos = conflitosDeAgenda({ id: idAtual ?? undefined, dados }, mesmoDia);
  if (conflitos.length) {
    const c = conflitos[0];
    throw new HttpError(409, `Conflito de horário: ${c.em_comum.join(", ")} já está na reunião "${c.titulo}" neste horário. Ajuste o horário ou os participantes.`);
  }
}

export async function rotearCadastros(req: Request, partes: string[], eu: Membro) {
  const [, a, b] = partes;
  const escrita = req.method !== "GET";
  const corpo = escrita ? ((await lerCorpo(req)) ?? {}) : {};
  if (escrita && !CHAVE_RE.test(req.headers.get("Idempotency-Key") ?? "")) throw new HttpError(400, "Idempotency-Key obrigatorio");
  const direcao = eu.papel === "direcao";

  // ------------------------------------------------------------ catalogo visivel
  if (a === "tipos" && !b && !escrita) {
    const visiveis = tiposVisiveis(eu) as any[];
    const filtroSetor = direcao ? "" : `&setor_id=eq.${encodeURIComponent(eu.papel)}`;
    const linhas: any[] = await servico(`/rest/v1/cadastros?estado=eq.ativo&select=tipo${filtroSetor}${await filtroAutor(eu)}&limit=5000`);
    const total = new Map<string, number>();
    for (const l of linhas) total.set(l.tipo, (total.get(l.tipo) ?? 0) + 1);
    return { hoje: hojeSP(), tipos: visiveis.map((t) => ({ ...descreverTipo(t), total: total.get(t.id) ?? 0 })) };
  }

  // ------------------------------------------------------------ lista
  if (a === "lista" && !b && !escrita) {
    const q = new URL(req.url).searchParams;
    const tipoId = q.get("tipo") ?? "";
    const estadoPedido = q.get("estado") ?? "ativo";
    if (!["ativo", "arquivado", "todos"].includes(estadoPedido)) throw new HttpError(400, "estado inválido (ativo, arquivado ou todos)");
    const filtros: string[] = [];
    if (tipoId) {
      const tipo = TIPOS_POR_ID[tipoId];
      if (!tipo) throw new HttpError(400, "tipo de cadastro inválido");
      if (!podeAcessarTipo(tipo, eu)) throw new HttpError(403, "este cadastro é restrito à direção e à diretoria responsável");
      filtros.push(`tipo=eq.${tipoId}`);
    } else if (!direcao) filtros.push(`setor_id=eq.${encodeURIComponent(eu.papel)}`);
    if (estadoPedido !== "todos") filtros.push(`estado=eq.${estadoPedido}`);
    const linhas: any[] = await servico(`/rest/v1/cadastros?select=*&order=atualizado_em.desc&limit=500${filtros.map((f) => `&${f}`).join("")}${await filtroAutor(eu)}`);
    const hoje = hojeSP();
    return { hoje, cadastros: linhas.filter((l) => podeAcessarTipo(TIPOS_POR_ID[l.tipo], eu)).map((l) => ({ ...l, validade_situacao: situacaoValidade(l, hoje) })) };
  }

  // ------------------------------------------------------------ vencimentos (painel de excecoes)
  if (a === "a-vencer" && !b && !escrita) {
    // Pessoas (dono dos dados de pessoas) ve tudo, como a direcao: e a ela que a secretaria encaminha os sensiveis
    const veTudo = direcao || eu.papel === "pessoas";
    if (!veTudo && eu.papel !== "secretaria") throw new HttpError(403, "somente direção, Pessoas e secretaria");
    const hoje = hojeSP();
    const linhas: any[] = await servico(`/rest/v1/cadastros?estado=eq.ativo&validade=not.is.null&select=id,tipo,setor_id,titulo,validade,estado&order=validade&limit=1000${await filtroAutor(eu)}`);
    const todos = aVencer(linhas, hoje) as any[];
    const sensivel = (x: any) => TIPOS_POR_ID[x.tipo]?.sensivel === true;
    // A secretaria enxerga o que nao e sensivel; dos sensiveis (dados de pessoas) so a quantidade, para encaminhar a Pessoas.
    const itens = veTudo ? todos : todos.filter((x) => !sensivel(x));
    const ocultos = veTudo ? 0 : todos.filter(sensivel).length;
    return {
      hoje,
      vencidos: itens.filter((x) => x.situacao === "vencido"),
      a_vencer: itens.filter((x) => x.situacao === "a_vencer"),
      sensiveis_ocultos: ocultos,
      aviso: ocultos ? `${ocultos} item(ns) de dados de pessoas vencendo ou vencidos: o conteúdo é restrito à direção e a Pessoas; encaminhe a eles.` : null,
    };
  }

  // ------------------------------------------------------------ criar
  if (a === undefined && req.method === "POST") {
    const tipo = TIPOS_POR_ID[String(corpo.tipo ?? "")] as any;
    if (!tipo) throw new HttpError(400, "tipo de cadastro inválido");
    if (!podeAcessarTipo(tipo, eu)) throw new HttpError(403, "somente a direção e a diretoria responsável cadastram este tipo");
    const v = validarCadastro(tipo.id, corpo.dados, hojeSP());
    if (!v.ok) throw erroDeValidacao(v);
    if (tipo.id === "reuniao_agenda") await checarAgenda(eu, v.dados, null);
    const responsavel = corpo.responsavel && UUID_RE.test(String(corpo.responsavel)) ? String(corpo.responsavel) : null;
    const ambiente = AMBIENTES.includes(String(corpo.ambiente)) ? String(corpo.ambiente) : "producao";
    const [novo] = await servico("/rest/v1/cadastros", { method: "POST", headers: completo, body: JSON.stringify({ tipo: tipo.id, setor_id: tipo.setor_id, titulo: v.titulo, dados: v.dados, responsavel, validade: v.validade, ambiente, criado_por: eu.user_id }) });
    await servico("/rest/v1/cadastros_historico", { method: "POST", headers: minimo, body: JSON.stringify({ cadastro_id: novo.id, acao: "criado", dados_antes: null, dados_depois: v.dados, usuario: eu.user_id }) });
    return novo;
  }

  // ------------------------------------------------------------ historico de um cadastro (quem mudou o que e quando)
  if (a && UUID_RE.test(a) && b === "historico" && !escrita) {
    const [atual] = await servico(`/rest/v1/cadastros?id=eq.${a}&select=id,tipo,titulo,criado_por`);
    const tipo = atual ? (TIPOS_POR_ID[atual.tipo] as any) : null;
    if (!atual || !tipo || !podeAcessarTipo(tipo, eu) || !(await mesmoMundo(eu, atual.criado_por))) throw new HttpError(404, "cadastro inexistente");
    const [hist, membros] = await Promise.all([
      servico(`/rest/v1/cadastros_historico?cadastro_id=eq.${a}&select=acao,dados_antes,dados_depois,usuario,nota,em&order=id.desc&limit=100`),
      servico("/rest/v1/membros?select=user_id,nome&limit=500"),
    ]);
    const nome = new Map((membros as any[]).map((m) => [m.user_id, m.nome]));
    return { cadastro: atual.titulo, historico: (hist as any[]).map((x) => ({ ...x, usuario: x.usuario ? nome.get(x.usuario) ?? "—" : "sistema" })) };
  }

  // ------------------------------------------------------------ atualizar e arquivar
  if (a && UUID_RE.test(a) && escrita) {
    const [atual] = await servico(`/rest/v1/cadastros?id=eq.${a}&select=*`);
    const tipo = atual ? (TIPOS_POR_ID[atual.tipo] as any) : null;
    // cadastro do outro mundo (robo x real) nao existe para quem pede: robo nao altera nem arquiva dado real
    if (!atual || !tipo || !podeAcessarTipo(tipo, eu) || !(await mesmoMundo(eu, atual.criado_por))) throw new HttpError(404, "cadastro inexistente");
    if (atual.estado === "arquivado") throw new HttpError(400, "este cadastro está arquivado e não pode mais ser alterado");

    if (!b && (req.method === "PUT" || req.method === "POST")) {
      const v = validarCadastro(tipo.id, corpo.dados, hojeSP());
      if (!v.ok) throw erroDeValidacao(v);
      if (tipo.id === "reuniao_agenda") await checarAgenda(eu, v.dados, atual.id);
      await servico(`/rest/v1/cadastros?id=eq.${a}&estado=eq.ativo`, { method: "PATCH", headers: minimo, body: JSON.stringify({ titulo: v.titulo, dados: v.dados, validade: v.validade, atualizado_em: new Date().toISOString() }) });
      await servico("/rest/v1/cadastros_historico", { method: "POST", headers: minimo, body: JSON.stringify({ cadastro_id: a, acao: "atualizado", dados_antes: atual.dados, dados_depois: v.dados, usuario: eu.user_id }) });
      return { ok: true };
    }
    if (b === "arquivar" && req.method === "POST") {
      const nota = typeof corpo.nota === "string" && corpo.nota.trim() ? corpo.nota.trim().slice(0, 800) : null;
      await servico(`/rest/v1/cadastros?id=eq.${a}&estado=eq.ativo`, { method: "PATCH", headers: minimo, body: JSON.stringify({ estado: "arquivado", atualizado_em: new Date().toISOString() }) });
      await servico("/rest/v1/cadastros_historico", { method: "POST", headers: minimo, body: JSON.stringify({ cadastro_id: a, acao: "arquivado", dados_antes: atual.dados, dados_depois: null, usuario: eu.user_id, nota }) });
      return { ok: true };
    }
  }
  throw new HttpError(404, "rota de cadastros inexistente");
}
