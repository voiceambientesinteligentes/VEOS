// CONVERSAS (WhatsApp e Instagram) na funcao "api". So direcao: mensagens de clientes.
//   GET  /conversas?desde=&aberta=                lista (ou so o que mudou) e, da conversa aberta, as mensagens que mudaram
//   GET  /conversas/{id}?antes=                   50 mensagens, da mais nova para a mais velha
//   GET  /conversas/{id}/arquivos                 fotos, videos e documentos da conversa
//   GET  /conversas/mensagem/{id}                 uma mensagem com links novos (busca o arquivo na Meta se ainda faltar)
//   GET  /conversas/modelos | /conversas/respostas
//   POST /conversas/nova | /conversas/respostas | /conversas/respostas/{id}/apagar
//   POST /conversas/{id}/arquivo|enviar|reagir|lida|digitando|ajustar|marcar
// deno-lint-ignore-file no-explicit-any
import { HttpError, lerCorpo, type Membro, registrarAcesso, servico } from "../_shared/banco.ts";
import { buscarArquivos, buscarNoInstagramDepois, enderecoParaEnviar, enviarPelaMeta, linksDosArquivos, modelosDoWhatsApp, PAPEIS_CONVERSAS, sinalizar } from "../_shared/conversas.ts";
import { credencialMeta } from "../_shared/meta.ts";
import { janelaAberta, janelaLivre, LIMITE_TEXTO, mimeBase, modeloParaTela, preencherModelo, recusaDoArquivo, telefoneDeEnvio } from "../_shared/dominio/conversas.js";
import { ehTeste } from "../_shared/teste.ts";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const CAMPOS_M = "id,conversa_id,chave,provedor_id,minha,tipo,texto,midia,extra,resposta_a,situacao,erro,reacoes,favorita,ocorrido_em,atualizado_em";
const texto = (v: unknown, max: number) => { const s = typeof v === "string" ? v.trim() : ""; if (s.length > max) throw new HttpError(400, `o texto passa de ${max} letras`); return s || null; };
const patch = (tabela: string, filtro: string, dados: unknown) => servico(`/rest/v1/${tabela}?${filtro}`, { method: "PATCH", headers: { Prefer: "return=minimal" }, body: JSON.stringify(dados) });

async function comLinks(ms: any[]) {
  const links = await linksDosArquivos(ms.flatMap((m) => (m.midia ?? []).map((x: any) => x.caminho)));
  // o endereco da Meta e o numero do arquivo ficam no servidor
  return ms.map((m) => ({ ...m, midia: (m.midia ?? []).map(({ url: _u, id: _i, ...x }: any) => ({ ...x, link: links.get(x.caminho) ?? null })) }));
}
async function prontas(cs: any[]) {
  const fotos = await linksDosArquivos(cs.map((c) => c.foto));
  return cs.map(({ clientes, ...c }) => ({ ...c, foto: fotos.get(c.foto) ?? null, cliente: clientes?.nome ?? null }));
}
const LISTA = "/rest/v1/conversas?select=*,clientes(nome)";
async function conversa(id: string) {
  const [c] = await servico(`/rest/v1/conversas?id=eq.${id}&select=*`);
  if (!c) throw new HttpError(404, "conversa não encontrada");
  return c;
}
async function mensagemDa(conversaId: string, id: unknown) {
  if (!UUID.test(String(id))) throw new HttpError(400, "mensagem inválida");
  const [m] = await servico(`/rest/v1/conversa_mensagens?id=eq.${id}&conversa_id=eq.${conversaId}&select=*`);
  if (!m) throw new HttpError(404, "mensagem não encontrada");
  return m;
}
const ultimaDele = async (id: string) => (await servico(`/rest/v1/conversa_mensagens?conversa_id=eq.${id}&minha=is.false&provedor_id=not.is.null&tipo=neq.comentario&select=provedor_id&order=ocorrido_em.desc&limit=1`))[0]?.provedor_id ?? null;

export async function rotearConversas(req: Request, partes: string[], eu: Membro) {
  if (!PAPEIS_CONVERSAS.includes(eu.papel)) throw new HttpError(403, "somente a direção");
  const [, a, b, d] = partes, robo = ehTeste(eu), agora = new Date(Date.now() - 3000).toISOString();
  if (req.method === "GET") {
    const q = new URL(req.url).searchParams, data = (k: string) => { const v = q.get(k); if (v && !Number.isFinite(Date.parse(v))) throw new HttpError(400, "data inválida"); return v ? encodeURIComponent(new Date(v).toISOString()) : null; };
    if (robo) return { conversas: [], mensagens: [], modelos: [], respostas: [], canais: [], agora }; // robo de teste nao le mensagem de cliente
    if (!a) {
      const desde = data("desde"), aberta = q.get("aberta");
      buscarNoInstagramDepois();
      const [cs, ms, i] = await Promise.all([
        servico(`${LISTA}${desde ? `&atualizado_em=gt.${desde}` : ""}&order=ultima_em.desc.nullslast&limit=500`),
        desde && UUID.test(aberta ?? "") ? servico(`/rest/v1/conversa_mensagens?conversa_id=eq.${aberta}&oculta=is.false&atualizado_em=gt.${desde}&select=${CAMPOS_M}&order=ocorrido_em&limit=200`) : [],
        desde ? null : credencialMeta().catch(() => null),
      ]);
      return { conversas: await prontas(cs), mensagens: await comLinks(ms), agora, ...(desde ? {} : { canais: [i?.whatsapp?.length ? "whatsapp" : null, i?.instagram?.length ? "instagram" : null].filter(Boolean) }) };
    }
    if (a === "modelos") return { modelos: (await modelosDoWhatsApp()).map(modeloParaTela).filter(Boolean) };
    if (a === "respostas") return { respostas: await servico("/rest/v1/conversa_respostas?select=id,atalho,texto&order=atalho&limit=200") };
    if (a === "mensagem" && UUID.test(b ?? "")) {
      await buscarArquivos(b);
      const ms = await servico(`/rest/v1/conversa_mensagens?id=eq.${b}&select=${CAMPOS_M}`);
      if (!ms.length) throw new HttpError(404, "mensagem não encontrada");
      return { mensagem: (await comLinks(ms))[0] };
    }
    if (UUID.test(a)) {
      if (b === "arquivos") return { mensagens: await comLinks(await servico(`/rest/v1/conversa_mensagens?conversa_id=eq.${a}&oculta=is.false&tipo=in.(imagem,video,documento)&select=${CAMPOS_M}&order=ocorrido_em.desc&limit=60`)) };
      const antes = data("antes"), busca = (q.get("busca") ?? "").replace(/[%_*,()"\\]/g, " ").trim().slice(0, 80);
      if (!antes && !busca) await registrarAcesso(eu.user_id, `conversas:${a}`);
      const ms = await servico(`/rest/v1/conversa_mensagens?conversa_id=eq.${a}&oculta=is.false${antes ? `&ocorrido_em=lt.${antes}` : ""}${busca ? `&texto=ilike.*${encodeURIComponent(busca)}*` : ""}&select=${CAMPOS_M}&order=ocorrido_em.desc&limit=50`);
      // a mensagem citada pode ser mais antiga que a pagina
      const tem = new Set(ms.map((m: any) => m.provedor_id)), faltam = [...new Set(ms.map((m: any) => m.resposta_a).filter((x: any) => x && !tem.has(x) && /^[\w.=+/:-]+$/.test(x)))];
      const citadas = faltam.length ? await servico(`/rest/v1/conversa_mensagens?conversa_id=eq.${a}&provedor_id=in.(${faltam.map((x) => encodeURIComponent(`"${x}"`)).join(",")})&select=id,provedor_id,minha,tipo,texto`) : [];
      return { mensagens: await comLinks(ms), citadas, tem_mais: ms.length === 50, agora };
    }
    throw new HttpError(404, "rota de conversas não encontrada");
  }

  if (req.method !== "POST") throw new HttpError(405, "use GET ou POST");
  const chave = req.headers.get("Idempotency-Key") ?? "";
  if (!/^[A-Za-z0-9-]{16,64}$/.test(chave)) throw new HttpError(400, "Idempotency-Key obrigatorio");
  if (robo) throw new HttpError(403, "usuário de teste não escreve para clientes");
  const corpo: any = (await lerCorpo(req)) ?? {};

  if (a === "respostas") {
    if (b && d === "apagar" && UUID.test(b)) { await servico(`/rest/v1/conversa_respostas?id=eq.${b}`, { method: "DELETE" }); return { ok: true }; }
    const atalho = String(corpo.atalho ?? "").trim().toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 30), t = texto(corpo.texto, 4000);
    if (!atalho || !t) throw new HttpError(400, "dê um nome curto e escreva a resposta");
    await servico("/rest/v1/conversa_respostas?on_conflict=atalho", { method: "POST", headers: { Prefer: "resolution=merge-duplicates,return=minimal" }, body: JSON.stringify({ atalho, texto: t, criado_por: eu.user_id }) });
    return { ok: true };
  }
  if (a === "nova") {
    const contato = telefoneDeEnvio(corpo.telefone);
    if (!contato) throw new HttpError(400, "digite o telefone com DDD");
    const conta = (await credencialMeta()).whatsapp[0]?.numeros?.[0]?.id;
    if (!conta) throw new HttpError(409, "o WhatsApp não está ligado: veja Integrações");
    // o mesmo celular do Brasil aparece com e sem o nono digito
    const m = /^55(\d{2})9?(\d{8})$/.exec(contato), iguais = m ? [`55${m[1]}${m[2]}`, `55${m[1]}9${m[2]}`] : [contato];
    const [ja] = await servico(`/rest/v1/conversas?canal=eq.whatsapp&conta=eq.${conta}&contato=in.(${iguais.join(",")})&select=id&limit=1`);
    if (ja) return { id: ja.id };
    const cliente_id = UUID.test(String(corpo.cliente_id)) ? corpo.cliente_id : null;
    const [n] = await servico("/rest/v1/conversas", { method: "POST", headers: { Prefer: "return=representation" }, body: JSON.stringify({ canal: "whatsapp", conta, contato, apelido: texto(corpo.nome, 120), cliente_id, ultima_em: new Date().toISOString() }) });
    return { id: n.id };
  }

  if (!UUID.test(a ?? "")) throw new HttpError(404, "rota de conversas não encontrada");
  const c = await conversa(a);
  if (b === "arquivo") {
    const nome = String(corpo.nome ?? "arquivo").replace(/[\\/\u0000-\u001f]/g, "_").slice(0, 200), arq = { tipo: String(corpo.tipo), mime: String(corpo.mime), tamanho: Number(corpo.tamanho) };
    const motivo = recusaDoArquivo(c.canal, arq);
    if (motivo) throw new HttpError(400, motivo);
    const ext = /\.([A-Za-z0-9]{1,8})$/.exec(nome)?.[1]?.toLowerCase() ?? "bin", caminho = `${c.id}/env-${crypto.randomUUID()}.${ext}`;
    return { caminho, url: await enderecoParaEnviar(caminho) };
  }
  if (b === "enviar") return await enviar(c, corpo, chave, eu);
  if (b === "reagir") {
    const m = await mensagemDa(c.id, corpo.mensagem), emoji = texto(corpo.emoji, 16);
    if (!m.provedor_id) throw new HttpError(400, "espere a mensagem ser enviada para reagir");
    if (!janelaLivre(c)) throw new HttpError(400, "Passaram 24 horas desde a última mensagem da pessoa: a reação não chega.");
    await sinalizar(c, "reacao", m.provedor_id, emoji);
    const { minha: _m, ...outras } = m.reacoes ?? {};
    // no Instagram, pela API, so existe o coracao
    await patch("conversa_mensagens", `id=eq.${m.id}`, { reacoes: emoji ? { ...outras, minha: c.canal === "instagram" ? "❤️" : emoji } : outras });
    return { ok: true };
  }
  if (b === "lida") {
    if (c.nao_lidas || c.marcada) await patch("conversas", `id=eq.${c.id}`, { nao_lidas: 0, marcada: false });
    if (c.nao_lidas) await sinalizar(c, "lida", await ultimaDele(c.id)).catch((e) => console.error("conversas lida", e.message));
    return { ok: true };
  }
  if (b === "digitando") {
    if (janelaLivre(c)) await sinalizar(c, "digitando", await ultimaDele(c.id)).catch(() => {});
    return { ok: true };
  }
  if (b === "marcar") {
    const m = await mensagemDa(c.id, corpo.mensagem), x: any = {};
    if (typeof corpo.favorita === "boolean") x.favorita = corpo.favorita;
    if (corpo.oculta === true) x.oculta = true;
    await patch("conversa_mensagens", `id=eq.${m.id}`, x);
    if (x.oculta && c.ultima?.id === m.id) {
      const [u] = await servico(`/rest/v1/conversa_mensagens?conversa_id=eq.${c.id}&oculta=is.false&select=id,tipo,texto,minha,situacao&order=ocorrido_em.desc&limit=1`);
      await patch("conversas", `id=eq.${c.id}`, { ultima: u ? { ...u, texto: u.texto?.slice(0, 200) ?? null } : null });
    }
    return { ok: true };
  }
  if (b === "ajustar") {
    const x: any = {};
    for (const k of ["arquivada", "silenciada", "marcada"]) if (typeof corpo[k] === "boolean") x[k] = corpo[k];
    if (typeof corpo.fixada === "boolean") x.fixada_em = corpo.fixada ? new Date().toISOString() : null;
    if ("apelido" in corpo) x.apelido = texto(corpo.apelido, 120);
    if ("nota" in corpo) x.nota = texto(corpo.nota, 4000);
    if ("cliente_id" in corpo) { if (corpo.cliente_id && !UUID.test(String(corpo.cliente_id))) throw new HttpError(400, "cliente inválido"); x.cliente_id = corpo.cliente_id || null; }
    if (Array.isArray(corpo.etiquetas)) x.etiquetas = [...new Set(corpo.etiquetas.map((e: unknown) => String(e).trim().slice(0, 40)).filter(Boolean))].slice(0, 20);
    if (!Object.keys(x).length) throw new HttpError(400, "nada para mudar");
    await patch("conversas", `id=eq.${c.id}`, x);
    return { conversa: (await prontas(await servico(`${LISTA}&id=eq.${c.id}`)))[0] };
  }
  throw new HttpError(404, "rota de conversas não encontrada");
}

/** Grava como "enviando", manda pela Meta e confirma. A mesma chave nunca manda duas vezes. */
async function enviar(c: any, corpo: any, chave: string, eu: Membro) {
  const tipo = String(corpo.tipo), m: any = { tipo, texto: texto(corpo.texto, LIMITE_TEXTO[c.canal as "whatsapp" | "instagram"]) }, extra: any = {};
  let midia: any[] = [], comentario: string | null = null, respondido = async () => {};
  if (corpo.encaminhar) {
    if (!UUID.test(String(corpo.encaminhar))) throw new HttpError(400, "mensagem inválida");
    const [o] = await servico(`/rest/v1/conversa_mensagens?id=eq.${corpo.encaminhar}&select=tipo,texto,midia,extra`);
    if (!o) throw new HttpError(404, "mensagem não encontrada");
    const arq = o.midia?.find((x: any) => x.caminho);
    Object.assign(m, { tipo: arq ? arq.tipo : o.tipo === "local" || o.tipo === "contato" ? o.tipo : "texto", texto: o.texto });
    if (arq) midia = [{ tipo: arq.tipo, mime: arq.mime, nome: arq.nome, tamanho: arq.tamanho, caminho: arq.caminho, voz: arq.voz, segundos: arq.segundos }];
    if (o.tipo === "local") extra.latitude = o.extra.latitude, extra.longitude = o.extra.longitude;
    if (o.tipo === "contato") extra.contatos = o.extra.contatos;
    extra.encaminhada = true;
    if (arq && arq.tamanho) { const r = recusaDoArquivo(c.canal, arq); if (r) throw new HttpError(400, r); }
  } else if (["imagem", "video", "audio", "documento", "figurinha"].includes(tipo)) {
    const x = corpo.midia ?? {}, arq = { tipo, mime: mimeBase(x.mime), tamanho: Number(x.tamanho) };
    if (!String(x.caminho ?? "").startsWith(`${c.id}/env-`) || !/^[0-9a-f-]{36}\/env-[0-9a-f-]{36}\.[a-z0-9]{1,8}$/.test(x.caminho)) throw new HttpError(400, "envie o arquivo primeiro");
    const r = recusaDoArquivo(c.canal, arq);
    if (r) throw new HttpError(400, r);
    midia = [{ ...arq, caminho: x.caminho, nome: String(x.nome ?? "arquivo").replace(/[\\/\u0000-\u001f]/g, "_").slice(0, 200), voz: x.voz === true || undefined, segundos: Number(x.segundos) > 0 ? Math.round(Number(x.segundos)) : undefined }];
  } else if (tipo === "local") {
    const la = Number(corpo.local?.latitude), lo = Number(corpo.local?.longitude);
    if (!(Math.abs(la) <= 90 && Math.abs(lo) <= 180)) throw new HttpError(400, "localização inválida");
    Object.assign(extra, { latitude: la, longitude: lo });
  } else if (tipo === "contato") {
    const contatos = (Array.isArray(corpo.contatos) ? corpo.contatos : []).slice(0, 10).map((x: any) => ({ nome: texto(x.nome, 200), telefones: (x.telefones ?? []).map(telefoneDeEnvio).filter(Boolean).slice(0, 3) })).filter((x: any) => x.nome && x.telefones.length);
    if (!contatos.length) throw new HttpError(400, "contato sem telefone");
    extra.contatos = contatos; m.texto = contatos.map((x: any) => x.nome).join(", ").slice(0, 500);
  } else if (tipo === "modelo") {
    if (c.canal !== "whatsapp") throw new HttpError(400, "modelo é só do WhatsApp");
    const mod: any = (await modelosDoWhatsApp()).map(modeloParaTela).find((x: any) => x && x.nome === corpo.modelo?.nome && x.idioma === corpo.modelo?.idioma);
    if (!mod) throw new HttpError(400, "esse modelo não está aprovado na Meta");
    const valores = Object.fromEntries(mod.campos.map((k: string) => [k, texto(corpo.modelo?.valores?.[k], 500)]));
    if (Object.values(valores).some((v) => !v)) throw new HttpError(400, "preencha todos os espaços do modelo");
    extra.modelo = { nome: mod.nome, idioma: mod.idioma, valores: mod.campos.map((k: string) => ({ ...(/^\d+$/.test(k) ? {} : { nome: k }), valor: valores[k] })) };
    m.texto = preencherModelo(mod.corpo, valores);
  } else if (tipo !== "texto") throw new HttpError(400, "tipo de mensagem desconhecido");
  if (m.tipo === "texto" && !m.texto) throw new HttpError(400, "escreva a mensagem");
  // o Instagram nao recebe localizacao nem contato: vai como texto
  if (c.canal === "instagram" && (m.tipo === "local" || m.tipo === "contato")) {
    m.texto = m.tipo === "local" ? `https://maps.google.com/?q=${extra.latitude},${extra.longitude}` : extra.contatos.map((x: any) => `${x.nome}: ${x.telefones.map((t: string) => `+${t}`).join(", ")}`).join("\n").slice(0, 1000);
    m.tipo = "texto";
  }
  if (m.tipo !== "modelo" && !janelaLivre(c)) {
    // comentario na publicacao: a Meta aceita UMA resposta em particular, em ate 7 dias
    const [k] = c.canal === "instagram" ? await servico(`/rest/v1/conversa_mensagens?conversa_id=eq.${c.id}&tipo=eq.comentario&ocorrido_em=gt.${new Date(Date.now() - 7 * 86_400_000).toISOString()}&select=id,provedor_id,extra&order=ocorrido_em.desc&limit=1`) : [];
    const particular = k && !k.extra?.respondido && m.tipo === "texto";
    if (!particular && !janelaAberta(c)) throw new HttpError(400, c.canal === "whatsapp" ? "Passaram 24 horas desde a última mensagem da pessoa. Envie um modelo aprovado." : c.recebida_em ? "Passaram 7 dias desde a última mensagem da pessoa: o Instagram só libera quando ela escrever de novo." : "O Instagram permite uma resposta por comentário, em texto e em até 7 dias. A conversa continua quando a pessoa escrever.");
    if (particular) {
      comentario = k.provedor_id;
      respondido = () => patch("conversa_mensagens", `id=eq.${k.id}`, { extra: { ...k.extra, respondido: true } });
    }
  }
  const citada = corpo.resposta_a ? await mensagemDa(c.id, corpo.resposta_a) : null;
  const linha = { conversa_id: c.id, chave, minha: true, tipo: m.tipo, texto: m.texto, midia, extra, resposta_a: citada?.provedor_id ?? null, situacao: "enviando", autor: eu.user_id };
  const [nova] = await servico("/rest/v1/conversa_mensagens?on_conflict=chave", { method: "POST", headers: { Prefer: "resolution=ignore-duplicates,return=representation" }, body: JSON.stringify(linha) });
  const ler = async (id: string) => ({ mensagem: (await comLinks(await servico(`/rest/v1/conversa_mensagens?id=eq.${id}&select=${CAMPOS_M}`)))[0] });
  if (!nova) return await ler((await servico(`/rest/v1/conversa_mensagens?chave=eq.${chave}&select=id`))[0].id);
  try {
    if (midia.length) {
      const link = (await linksDosArquivos([midia[0].caminho])).get(midia[0].caminho);
      if (!link) throw new HttpError(400, "o arquivo não chegou inteiro; envie de novo");
      m.midia = { ...midia[0], link };
    }
    Object.assign(m, { local: extra, contatos: extra.contatos, modelo: extra.modelo });
    const r = await enviarPelaMeta(c, m, linha.resposta_a, comentario);
    if (!r.provedor) throw new HttpError(502, "a Meta não confirmou o envio");
    await servico("/rest/v1/rpc/conversa_confirmar", { method: "POST", body: JSON.stringify({ p_id: nova.id, p_provedor: r.provedor }) });
    await respondido();
    // o WhatsApp devolve o numero como ele conhece (com ou sem o nono digito): a resposta da pessoa chega com esse
    if (r.contato && r.contato !== c.contato && /^\d{8,15}$/.test(r.contato)) await patch("conversas", `id=eq.${c.id}`, { contato: r.contato }).catch(() => {});
  } catch (e) {
    const erro = ((e as Error).message || "não foi enviada").slice(0, 400);
    await patch("conversa_mensagens", `id=eq.${nova.id}&situacao=eq.enviando`, { situacao: "falhou", erro });
    await patch("conversas", `id=eq.${c.id}`, { ultima: { id: nova.id, tipo: m.tipo, texto: m.texto?.slice(0, 200) ?? null, minha: true, situacao: "falhou" }, ultima_em: nova.ocorrido_em });
  }
  return await ler(nova.id);
}
