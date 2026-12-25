// PROSPECCAO na funcao "api": escritorios de arquitetura e design de interiores pelos dados abertos do CNPJ (CSO-17).
// Migracao: 20261222210000_escritorios_cnpj.sql. A lista e gravada pelo job mensal (scripts/cnpj-escritorios.mjs).
//   GET  /prospeccao/escritorios?municipio=&busca=&contato=email|telefone|algum&area=arquitetura|interiores&lead=sem|com&pagina=
//        lista paginada (30 por pagina) + total + cidades (com contagem) + ultima rodada do job (pagina alem do fim: lista vazia)
//   POST /prospeccao/escritorios/:cnpj/parceiro  {campanha_id?}  "virar parceiro": o escritorio vira PARCEIRO prospectado do
//        Comercial (arquiteto/designer, nivel C, contato a descobrir) com a cadencia parceiro_prospeccao, e fica marcado.
//        (/lead, o nome antigo, faz o mesmo: escritorio de arquitetura e especificador, nao cliente final.)
//   POST /prospeccao/escritorios/campanha        {cnpjs: [...ate 30], campanha_id?}  "adicionar a campanha" em lote: cria os
//        parceiros sem duplicar (CNPJ ja convertido, e-mail de parceiro ja cadastrado), pula a lista de bloqueio e respeita
//        o limite do dia (30, o mesmo dos e-mails de prospeccao). Devolve criados e pulados (com o motivo).
//   POST /prospeccao/campanhas/:id/aprovar-material  (so a direcao) grava quem aprovou o material da campanha e quando
//        (material_revisado_por, data_revisao_material e a marca aprovacao_material, que so esta rota escreve). Sem essa
//        aprovacao, mensagem ligada a campanha nao sai (POST /mensagens/:id/enviar recusa).
//   GET  /prospeccao/mercado?municipios=&segmento=arquitetura&listar=1&pagina=   QUANTOS existem por cidade: Receita (CNPJ ativo)
//        + achados das pesquisas, com fonte e data (DEM-00009/00010). municipios = texto livre ("BC, Itajai e Itapema")
//   POST /prospeccao/mercado  {itens: [{nome, municipio, instagram?, site?, email?, telefone?, cnpj?, base_confirmada?}...ate 200],
//        segmento?, municipio?, fonte, fonte_url?}   soma achados de pesquisa a base (sem repetir; nao cria parceiro nem contata)
// Papeis: direcao, vendas, marketing. Todo POST exige Idempotency-Key (repetir nao duplica).
// deno-lint-ignore-file no-explicit-any
import { HttpError, lerCorpo, type Membro, SERVICE, servico, URL_BASE } from "../_shared/banco.ts";
import { ehTeste, filtroAutor } from "../_shared/teste.ts";
import { filtrosConsulta, LIMITE_LOTE, nomeExibicao, planejarLote, POR_PAGINA } from "../_shared/dominio/escritorios_cnpj.js";
import { acharMunicipios, casarComReceita, MAX_ACHADOS, normalizarAchado, respostaDeMercado, SEGMENTOS } from "../_shared/dominio/mercado.js";
import { CATALOGO } from "../_shared/setores/catalogo.ts";
import type { Setor } from "../_shared/setores/motor.ts";
import { RegistroInvalido, tipoDoSetor, validarRegistro } from "../_shared/setores/registros.ts";
import { varrer } from "../_shared/setores/varredura.ts";
import { vigiarCadencias } from "../_shared/comercial_vigia.ts";

const CHAVE_RE = /^[A-Za-z0-9-]{16,64}$/;
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
export const PODE_PROSPECCAO = ["direcao", "vendas", "marketing"];
const COLS = "cnpj,razao_social,nome_fantasia,area,cnae_principal,cnaes_secundarios,uf,municipio,bairro,logradouro,cep,telefones,email,data_inicio,situacao,porte,competencia,atualizado_em,lead_registro_id,lead_em";
const SETORES = CATALOGO as unknown as Setor[];
const CAMPANHA_ENCERRADA = ["encerrada", "analisada", "cancelada"];
const rpc = (fn: string, corpo: unknown) => servico(`/rest/v1/rpc/${fn}`, { method: "POST", body: JSON.stringify(corpo) });
const hojeSP = () => new Date().toLocaleDateString("sv-SE", { timeZone: "America/Sao_Paulo" });
const lista = (xs: string[]) => xs.map((x) => `"${encodeURIComponent(x.replace(/"/g, ""))}"`).join(",");

const NOMES_POR_PAGINA = 100;
const lista_ = (xs: string[]) => xs.map((x) => `"${encodeURIComponent(x)}"`).join(",");
const municipiosDaBase = async (): Promise<string[]> => (await rpc("escritorios_cnpj_municipios", {})).map((m: { municipio: string }) => m.municipio);
/** Todos os escritorios ativos de uma cidade (a leitura do banco vem em paginas de 1.000). */
async function todosDaCidade(municipio: string) {
  const todos: any[] = [];
  for (let i = 0; i < 10; i++) {
    const p = await servico(`/rest/v1/escritorios_cnpj?situacao=eq.ativa&municipio=eq.${encodeURIComponent(municipio)}&select=cnpj,razao_social,nome_fantasia,email&order=cnpj&limit=1000&offset=${i * 1000}`);
    todos.push(...p);
    if (p.length < 1000) break;
  }
  return todos;
}

function exigir(eu: Membro) {
  if (!PODE_PROSPECCAO.includes(eu.papel)) throw new HttpError(403, "a prospecção é da direção e das equipes de vendas e marketing");
}
function chaveDe(req: Request) {
  const chave = req.headers.get("Idempotency-Key") ?? "";
  if (!CHAVE_RE.test(chave)) throw new HttpError(400, "Idempotency-Key obrigatorio");
  return chave;
}

/** Campanha do Marketing (aberta) para ligar os parceiros; null se nao veio. */
async function campanhaDe(eu: Membro, id: unknown) {
  if (id === undefined || id === null || id === "") return null;
  if (!UUID_RE.test(String(id))) throw new HttpError(400, "campanha_id inválido");
  const [c] = await servico(`/rest/v1/registros?id=eq.${id}&setor_id=eq.marketing&tipo=eq.campanha${await filtroAutor(eu)}&select=id,titulo,estado,dados`);
  if (!c) throw new HttpError(404, "campanha não encontrada no Marketing");
  if (CAMPANHA_ENCERRADA.includes(c.estado)) throw new HttpError(409, `a campanha ${c.titulo} está ${c.estado}: escolha uma campanha em andamento`);
  return c;
}

/** Quantos escritorios ainda podem virar parceiro hoje (limite diario; robo de teste nao marca o escritorio). */
async function restanteHoje(eu: Membro) {
  if (ehTeste(eu)) return LIMITE_LOTE;
  const desde = new Date(`${hojeSP()}T00:00:00-03:00`).toISOString();
  const hoje = await servico(`/rest/v1/escritorios_cnpj?lead_em=gte.${encodeURIComponent(desde)}&select=cnpj&limit=1000`);
  return Math.max(0, LIMITE_LOTE - hoje.length);
}

/** Contatos da lista de bloqueio entre os e-mails e telefones dos escritorios. */
async function bloqueadosDe(escritorios: any[]) {
  const contatos = new Set<string>();
  for (const e of escritorios) {
    if (e.email) contatos.add(String(e.email).toLowerCase());
    for (const t of e.telefones ?? []) { const d = String(t).replace(/\D/g, ""); if (d) { contatos.add(d); contatos.add(`55${d}`); } }
  }
  if (!contatos.size) return new Set<string>();
  const achados = await servico(`/rest/v1/contatos_bloqueio?contato=in.(${lista([...contatos])})&select=contato`);
  return new Set<string>(achados.map((b: { contato: string }) => String(b.contato).toLowerCase()));
}

/**
 * Cria os parceiros planejados (sem duplicar parceiro ja cadastrado com o mesmo e-mail), marca os escritorios, roda a
 * varredura do Comercial e a cadencia de parceiro uma vez so no fim.
 */
async function criarParceiros(eu: Membro, itens: { cnpj: string; registro: any }[], chave: string, campanha: any) {
  const s = SETORES.find((x) => x.id === "vendas")!;
  const tipo = tipoDoSetor(s, "parceiro");
  const teste = ehTeste(eu);
  const emails = itens.map((i) => i.registro.dados.email).filter(Boolean) as string[];
  const existentes = emails.length
    ? await servico(`/rest/v1/registros?setor_id=eq.vendas&tipo=eq.parceiro&dados->>email=in.(${lista(emails)})${await filtroAutor(eu)}&select=id,titulo,dados`)
    : [];
  const porEmail = new Map<string, any>(existentes.map((r: any) => [String(r.dados?.email ?? "").toLowerCase(), r]));
  const criados: any[] = [], pulados: any[] = [];
  for (const { cnpj, registro } of itens) {
    const ja = registro.dados.email ? porEmail.get(registro.dados.email) : null;
    let id: string, repetido = false;
    if (ja) {
      id = ja.id;
      pulados.push({ cnpj, nome: registro.dados.escritorio, motivo: `já é parceiro (${ja.titulo})`, registro_id: ja.id });
    } else {
      let campos: any;
      try {
        const { setor: _s, tipo: _t, ...entrada } = registro;
        campos = validarRegistro(s, tipo, entrada, null);
      } catch (e) {
        if (e instanceof RegistroInvalido) { pulados.push({ cnpj, nome: registro.dados.escritorio, motivo: (e as Error).message }); continue; }
        throw e;
      }
      // ligacao com a campanha: so o servidor grava (a mensagem desta campanha so sai com o material aprovado)
      if (campanha) campos.dados = { ...campos.dados, campanha_id: campanha.id };
      const reg = await rpc("salvar_registro", { p: { chave: `${eu.user_id}:${chave}:${cnpj}`, usuario_id: eu.user_id, modo: "criar", registro_id: null, setor: "vendas", tipo: "parceiro", campos } });
      id = reg.id;
      repetido = Boolean(reg.repetido);
      criados.push({ cnpj, registro_id: id, titulo: campos.titulo, repetido });
    }
    // robo de teste nao marca o escritorio real como "ja virou parceiro"
    if (!teste && id) {
      await servico(`/rest/v1/escritorios_cnpj?cnpj=eq.${cnpj}&lead_registro_id=is.null`, {
        method: "PATCH", headers: { Prefer: "return=minimal" }, body: JSON.stringify({ lead_registro_id: id, lead_em: new Date().toISOString(), lead_por: eu.user_id }),
      });
    }
  }
  if (criados.length) {
    await varrer(SETORES, ["vendas"], `registro:${eu.email}`).catch((e) => console.error("varredura (parceiros do CNPJ)", e));
  }
  const cadencia = criados.length === 1
    ? await vigiarCadencias(Date.now(), criados[0].registro_id).catch((e) => { console.error("cadencia (parceiro do CNPJ)", e); return null; })
    : criados.length ? await vigiarCadencias(Date.now()).catch((e) => { console.error("cadencia (parceiros do CNPJ)", e); return null; }) : null;
  return { criados, pulados, cadencia };
}

export async function rotearProspeccao(req: Request, partes: string[], eu: Membro) {
  const [, a, b, c] = partes;
  const post = req.method === "POST";
  exigir(eu);

  // ------------------------------------------------------------ lista
  if (!post && a === "escritorios" && !b) {
    const f = filtrosConsulta(new URL(req.url).searchParams);
    const filtros = [
      "situacao=eq.ativa",
      f.municipio ? `municipio=eq.${encodeURIComponent(f.municipio)}` : "",
      f.busca ? `busca=ilike.*${encodeURIComponent(f.busca.replace(/[%*,()."\\]/g, " ").trim().replace(/\s+/g, "*"))}*` : "",
      f.contato === "email" ? "tem_email=is.true" : f.contato === "telefone" ? "tem_telefone=is.true" : f.contato === "algum" ? "or=(tem_email.is.true,tem_telefone.is.true)" : "",
      f.area ? `area=in.(${f.area},ambos)` : "",
      f.lead === "sem" ? "lead_registro_id=is.null" : f.lead === "com" ? "lead_registro_id=not.is.null" : "",
    ].filter(Boolean).join("&");
    const r = await fetch(`${URL_BASE}/rest/v1/escritorios_cnpj?select=${COLS}&${filtros}&order=municipio.asc.nullslast,razao_social.asc.nullslast,cnpj&limit=${POR_PAGINA}&offset=${(f.pagina - 1) * POR_PAGINA}`, {
      headers: { apikey: SERVICE, Authorization: `Bearer ${SERVICE}`, Prefer: "count=exact" },
    });
    // pagina alem do fim: o PostgREST responde 416 (fora do intervalo) com o total no content-range; e lista vazia, nao falha
    const alemDoFim = r.status === 416;
    if (!r.ok && !alemDoFim) {
      console.error("escritorios_cnpj", r.status, (await r.text()).slice(0, 300));
      throw new HttpError(502, "falha ao ler a lista de escritórios");
    }
    const total = Number((r.headers.get("content-range") ?? "*/0").split("/")[1]) || 0;
    let itens: any[] = [];
    if (alemDoFim) await r.body?.cancel();
    else itens = await r.json();
    const [cidades, rodadas] = await Promise.all([
      servico("/rest/v1/rpc/escritorios_cnpj_municipios", { method: "POST", body: "{}" }),
      servico("/rest/v1/escritorios_cnpj_rodadas?select=competencia,regiao,completa,encontrados,gravados,sairam,concluida_em&order=id.desc&limit=1"),
    ]);
    return { filtros: f, por_pagina: POR_PAGINA, total, itens, cidades, ultima_rodada: rodadas[0] ?? null };
  }

  // ------------------------------------------------------------ mercado: quantos existem, com fonte e data
  if (!post && a === "mercado" && !b) {
    const q = new URL(req.url).searchParams;
    const segmento = SEGMENTOS[q.get("segmento") as keyof typeof SEGMENTOS] ? String(q.get("segmento")) : "arquitetura";
    const lista = await municipiosDaBase();
    const municipios = acharMunicipios(q.get("municipios") ?? "", lista);
    if (!municipios.length) throw new HttpError(400, "diga a cidade (a base da Receita cobre Santa Catarina). Ex.: Balneário Camboriú, Itajaí");
    if (municipios.length > 20) throw new HttpError(400, "até 20 cidades por vez");
    const teste = ehTeste(eu);
    const r = respostaDeMercado(await rpc("mercado_resumo", { p_municipios: municipios, p_segmento: segmento, p_teste: teste }), segmento);
    if (q.get("listar") !== "1") return { segmento, ...r };
    const pagina = Math.max(1, Math.min(200, Math.trunc(Number(q.get("pagina"))) || 1)), cnae = segmento === "arquitetura" ? "7111100" : segmento === "interiores" ? "7410202" : null;
    const onde = `municipio=in.(${lista_(municipios)})`;
    const [daReceita, achados] = await Promise.all([
      cnae ? servico(`/rest/v1/escritorios_cnpj?situacao=eq.ativa&cnae_principal=eq.${cnae}&${onde}&select=cnpj,razao_social,nome_fantasia,municipio,bairro,email,telefones,lead_registro_id&order=municipio,razao_social,cnpj&limit=${NOMES_POR_PAGINA}&offset=${(pagina - 1) * NOMES_POR_PAGINA}`) : [],
      servico(`/rest/v1/mercado_achados?segmento=eq.${segmento}&teste=is.${teste}&${onde}&select=nome,municipio,instagram,site,email,telefone,base_confirmada,cnpj,fonte,visto_em&order=nome&limit=${NOMES_POR_PAGINA}&offset=${(pagina - 1) * NOMES_POR_PAGINA}`),
    ]);
    return { segmento, ...r, pagina, por_pagina: NOMES_POR_PAGINA,
      da_receita: daReceita.map((e: any) => ({ nome: nomeExibicao(e), cidade: e.municipio, bairro: e.bairro ?? undefined, email: e.email ?? undefined, telefone: e.telefones?.[0], cnpj: e.cnpj, ja_parceiro: Boolean(e.lead_registro_id) || undefined })),
      achados_em_pesquisa: achados, proxima: daReceita.length === NOMES_POR_PAGINA || achados.length === NOMES_POR_PAGINA ? pagina + 1 : null };
  }
  if (post && a === "mercado" && !b) {
    chaveDe(req);
    const corpo = ((await lerCorpo(req)) ?? {}) as Record<string, any>;
    const itens = Array.isArray(corpo.itens) ? corpo.itens : [];
    if (!itens.length) throw new HttpError(400, "mande a lista em itens: [{nome, municipio, ...}]");
    if (itens.length > MAX_ACHADOS) throw new HttpError(400, `até ${MAX_ACHADOS} por vez: mande o resto em outra chamada`);
    const municipios = await municipiosDaBase(), teste = ehTeste(eu), recusados: string[] = [], linhas = new Map<string, any>();
    for (const i of itens) {
      const r: any = normalizarAchado(i ?? {}, { segmento: corpo.segmento, municipios, municipio: corpo.municipio, fonte: corpo.fonte, fonte_url: corpo.fonte_url });
      if (r.erro) recusados.push(r.erro); else linhas.set(`${r.linha.municipio}|${r.linha.segmento}|${r.linha.nome_busca}`, r.linha);
    }
    if (!linhas.size) throw new HttpError(400, `nada para guardar: ${recusados.slice(0, 5).join("; ")}`);
    const cidades = [...new Set([...linhas.values()].map((l) => l.municipio))];
    // confere com a lista da Receita da mesma cidade (nao conta duas vezes quem ja esta la)
    const daReceita = new Map<string, any[]>(await Promise.all(cidades.map(async (c): Promise<[string, any[]]> => [c, await todosDaCidade(c)])));
    const antes = new Set((await servico(`/rest/v1/mercado_achados?teste=is.${teste}&municipio=in.(${lista_(cidades)})&select=municipio,segmento,nome_busca&limit=20000`)).map((x: any) => `${x.municipio}|${x.segmento}|${x.nome_busca}`));
    const agora = new Date().toISOString();
    const gravar = [...linhas.values()].map((l) => ({ ...l, cnpj: casarComReceita(l, daReceita.get(l.municipio) ?? []), teste, criado_por: eu.user_id, visto_em: hojeSP(), atualizado_em: agora }));
    await servico("/rest/v1/mercado_achados?on_conflict=teste,uf,municipio,segmento,nome_busca", { method: "POST", headers: { Prefer: "resolution=merge-duplicates,return=minimal" }, body: JSON.stringify(gravar) });
    const novos = [...linhas.keys()].filter((k) => !antes.has(k)).length;
    return { guardados: gravar.length, novos, atualizados: gravar.length - novos, ja_na_receita: gravar.filter((l) => l.cnpj).length, recusados: recusados.slice(0, 20), nota: "Guardado na base de mercado. Ninguém foi contatado nem virou parceiro." };
  }

  // ------------------------------------------------------------ virar parceiro (um escritorio)
  if (post && a === "escritorios" && b && b !== "campanha" && (c === "parceiro" || c === "lead")) {
    const chave = chaveDe(req);
    const corpo = ((await lerCorpo(req)) ?? {}) as Record<string, unknown>;
    if (!/^\d{14}$/.test(b)) throw new HttpError(404, "escritório inexistente");
    const [e] = await servico(`/rest/v1/escritorios_cnpj?cnpj=eq.${b}&select=${COLS}`);
    if (!e) throw new HttpError(404, "escritório inexistente");
    const teste = ehTeste(eu);
    if (e.lead_registro_id && !teste) return { cnpj: b, registro_id: e.lead_registro_id, repetido: true, nota: "Este escritório já virou parceiro." };
    const campanha = await campanhaDe(eu, corpo.campanha_id);
    const [bloqueados, restante] = await Promise.all([bloqueadosDe([e]), restanteHoje(eu)]);
    // um escritorio escolhido a mao: vale mesmo com arquitetura/interiores so como atividade secundaria (o lote exige a principal)
    const plano = planejarLote([e], { hoje: hojeSP(), bloqueados, restante, ignorarConvertidos: teste, exigirPrincipal: false });
    if (!plano.criar.length) throw new HttpError(plano.pulados[0]?.motivo?.includes("bloqueio") ? 409 : plano.pulados[0]?.motivo?.includes("limite") ? 429 : 400, plano.pulados[0]?.motivo ?? "não foi possível criar o parceiro");
    const r = await criarParceiros(eu, plano.criar, chave, campanha);
    const feito = r.criados[0] ?? r.pulados[0];
    const id = feito?.registro_id ?? null;
    const alertas = id ? await servico(`/rest/v1/alertas?setor_id=eq.vendas&estado=eq.ativo&registro_id=eq.${id}&select=severidade,titulo,mensagem`) : [];
    return { cnpj: b, registro_id: id, tipo: "parceiro", repetido: Boolean(r.criados[0]?.repetido || r.pulados.length), nota: r.pulados[0]?.motivo, campanha: campanha ? { id: campanha.id, titulo: campanha.titulo } : null, cadencia: r.cadencia, alertas_do_registro: alertas };
  }

  // ------------------------------------------------------------ adicionar a campanha (lote)
  if (post && a === "escritorios" && b === "campanha" && !c) {
    const chave = chaveDe(req);
    const corpo = ((await lerCorpo(req)) ?? {}) as Record<string, unknown>;
    const cnpjs = Array.isArray(corpo.cnpjs) ? [...new Set(corpo.cnpjs.map((x) => String(x ?? "").replace(/\D/g, "")).filter((x) => /^\d{14}$/.test(x)))] : [];
    if (!cnpjs.length) throw new HttpError(400, "marque pelo menos um escritório");
    if (cnpjs.length > LIMITE_LOTE) throw new HttpError(400, `até ${LIMITE_LOTE} escritórios por vez (prospecção 1:1, sem disparo em massa)`);
    const campanha = await campanhaDe(eu, corpo.campanha_id);
    const escritorios = await servico(`/rest/v1/escritorios_cnpj?cnpj=in.(${cnpjs.join(",")})&select=${COLS}`);
    const ordem = new Map(cnpjs.map((x, i) => [x, i]));
    escritorios.sort((x: any, y: any) => (ordem.get(x.cnpj) ?? 0) - (ordem.get(y.cnpj) ?? 0));
    const [bloqueados, restante] = await Promise.all([bloqueadosDe(escritorios), restanteHoje(eu)]);
    const plano = planejarLote(escritorios, { hoje: hojeSP(), bloqueados, restante, ignorarConvertidos: ehTeste(eu) });
    const naoAchados = cnpjs.filter((x) => !escritorios.some((e: any) => e.cnpj === x)).map((x) => ({ cnpj: x, nome: x, motivo: "escritório inexistente na lista" }));
    const r = plano.criar.length ? await criarParceiros(eu, plano.criar, chave, campanha) : { criados: [], pulados: [], cadencia: null };
    const pulados = [...plano.pulados, ...r.pulados, ...naoAchados];
    return {
      criados: r.criados, pulados, campanha: campanha ? { id: campanha.id, titulo: campanha.titulo, material_aprovado: Boolean(campanha.dados?.aprovacao_material) } : null,
      restante_hoje: Math.max(0, restante - r.criados.filter((x: any) => !x.repetido).length), cadencia: r.cadencia,
      nota: campanha && !campanha.dados?.aprovacao_material ? "O material desta campanha ainda não foi aprovado pela direção: os e-mails ficam na Caixa de saída, mas só saem depois da aprovação." : undefined,
    };
  }

  // ------------------------------------------------------------ aprovar o material da campanha (so a direcao)
  if (post && a === "campanhas" && b && c === "aprovar-material") {
    const chave = chaveDe(req);
    await lerCorpo(req);
    if (eu.papel !== "direcao") throw new HttpError(403, "só a direção aprova o material da campanha");
    if (!UUID_RE.test(b)) throw new HttpError(404, "campanha não encontrada");
    const [camp] = await servico(`/rest/v1/registros?id=eq.${b}&setor_id=eq.marketing&tipo=eq.campanha${await filtroAutor(eu)}&select=id,titulo,estado,dados`);
    if (!camp) throw new HttpError(404, "campanha não encontrada");
    // fechada (encerrada, analisada ou cancelada) nao envia mais: aprovar o material dela nao teria efeito
    if (CAMPANHA_ENCERRADA.includes(camp.estado)) throw new HttpError(409, `a campanha está ${camp.estado}: nenhuma mensagem sai mais por ela`);
    const agora = new Date().toISOString();
    const hoje = hojeSP();
    const dados = { ...(camp.dados ?? {}), material_revisado_por: String(eu.nome ?? "Direção").slice(0, 200), data_revisao_material: hoje, aprovacao_material: { por: eu.user_id, nome: eu.nome ?? null, em: agora } };
    const reg = await rpc("salvar_registro", { p: { chave: `${eu.user_id}:${chave}`, usuario_id: eu.user_id, modo: "alterar", registro_id: camp.id, setor: "marketing", tipo: "campanha", campos: { dados } } });
    await varrer(SETORES, ["marketing"], `registro:${eu.email}`).catch((e) => console.error("varredura (aprovacao do material)", e));
    return { id: camp.id, titulo: camp.titulo, repetido: Boolean(reg?.repetido), aprovacao_material: dados.aprovacao_material, material_revisado_por: dados.material_revisado_por, data_revisao_material: hoje };
  }
  throw new HttpError(404, "rota da prospecção inexistente");
}
