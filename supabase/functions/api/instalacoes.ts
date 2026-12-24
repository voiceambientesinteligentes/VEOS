// INSTALACOES residenciais: imoveis do cliente, dossie tecnico com revisoes, arquivos privados, protocolo ausente e a
// troca com a bancada do escritorio.
//   GET  /instalacoes[?cliente=&projeto=&pedido=&busca=]     lista resumida (+ imoveis do cliente ainda sem instalacao)
//   GET  /instalacoes/clientes?busca=                        so nome e codigo, para o tecnico escolher o cliente
//   POST /instalacoes                {cliente_id, imovel_id? | imovel_nome, imovel_endereco?, modo, luzes?, itens?, projeto_id?, pedido_id?, orcamento_id?}
//                                    cria, ou devolve a que ja existe naquele imovel (nunca duplica)
//   GET  /instalacoes/solicitacoes   protocolos que ainda faltam responder, de todas as instalacoes (o Claude Code le aqui)
//   GET  /instalacoes/:id            dossie completo; /instalacoes/:id/revisoes/:n = ficha daquela revisao
//   POST /instalacoes/:id            {base, ficha}  -> nova revisao (409 se outra pessoa salvou antes)
//   POST /instalacoes/:id/vinculos   {projeto_id?, pedido_id?, orcamento_id?}
//   POST /instalacoes/:id/arquivos[/confirmar]   {tipo, nome, tamanho, sha256, mime?, detalhe?}; /arquivos/:aid {detalhe}; /arquivos/:aid/link
//   POST /instalacoes/:id/solicitacoes {modelo, funcao, detalhe?}; /solicitacoes/:sid/(enviar|resolver)
//   POST /instalacoes/:id/bancada    -> codigo de uso unico; /bancada/revogar
// Bancada (sem login de pessoa; acesso temporario de UMA instalacao no cabecalho X-Bancada): rotas bancada/... no fim.
// Papeis: tecnico ve e edita tudo; secretaria le (sem baixar backup); vendas e financas veem so o resumo. Preco e custo
// nunca entram no dossie. Real e robo de teste nao se misturam (404).
import { createHash } from "node:crypto";
import { comQuem, HttpError, type Membro, registrarAcesso, SERVICE, servico, URL_BASE } from "../_shared/banco.ts";
import { ehTeste, filtroAutor } from "../_shared/teste.ts";
import { fichaNova, kitDeLuzes, LIMITE_NUVEM, mensagemDeProtocolo, MODOS, normalizarFicha, pendencias, PERGUNTA_TECNICO, TIPOS_ARQUIVO } from "../_shared/dominio/instalacao.js";
import { visivel } from "./comercial.ts";
import { rotearNotificacoes } from "./notificacoes.ts";
import { brevoPronta } from "../_shared/brevo.ts";
import { ponteLigada } from "../_shared/google.ts";

const EDITAR = ["direcao", "operacoes", "tecnologia", "posvenda"];
const VER = [...EDITAR, "secretaria"];
const RESUMO = [...VER, "vendas", "financas"];
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const SHA_RE = /^[0-9a-f]{64}$/;
const CHAVE_RE = /^[A-Za-z0-9-]{16,64}$/;
const MAX_CORPO = 768 * 1024; // ficha grande (400 equipamentos) passa do limite geral de 64 KB
const DIAS_BANCADA = 30;
const rpc = (fn: string, corpo: unknown) => servico(`/rest/v1/rpc/${fn}`, { method: "POST", body: JSON.stringify(corpo) });
const txt = (v: unknown, max: number) => (typeof v === "string" && v.trim() ? v.trim().slice(0, max) : null);
const exigir = (eu: Membro, papeis: string[]) => { if (!papeis.includes(eu.papel)) throw new HttpError(403, "seu perfil não pode fazer esta operação"); };
const sha256 = (s: string) => createHash("sha256").update(s).digest("hex");
const segredo = () => btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(32)))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const COLS = "id,codigo,cliente_id,imovel_id,projeto_id,pedido_id,orcamento_id,modo,etapa,revisao,criado_por,criado_em,atualizado_em,cliente:clientes(id,codigo,nome),imovel:imoveis!instalacoes_imovel_id_cliente_id_fkey(id,nome,endereco)";
const ARQ_COLS = "id,tipo,nome,sha256,tamanho,mime,caminho,revisao,detalhe,enviado_por,enviado_em";

// deno-lint-ignore no-explicit-any
type Obj = Record<string, any>;

async function corpoGrande(req: Request): Promise<Obj> {
  const bruto = await req.text();
  if (new TextEncoder().encode(bruto).length > MAX_CORPO) throw new HttpError(413, "ficha grande demais");
  if (!bruto.trim()) return {};
  try {
    const c = JSON.parse(bruto);
    if (c && typeof c === "object" && !Array.isArray(c)) return c;
  } catch { /* cai no erro abaixo */ }
  throw new HttpError(400, "JSON invalido");
}

const evento = (instalacao: string, tipo: string, texto: string, usuario: string | null) =>
  servico("/rest/v1/instalacao_eventos", { method: "POST", headers: { Prefer: "return=minimal" }, body: JSON.stringify({ instalacao_id: instalacao, tipo, texto: texto.slice(0, 400), usuario }) });

async function buscarInstalacao(eu: Membro, id: string): Promise<Obj> {
  if (!UUID_RE.test(id)) throw new HttpError(404, "instalação inexistente");
  const [k] = await servico(`/rest/v1/instalacoes?id=eq.${id}&select=${COLS},ficha`);
  if (!k || !(await visivel(eu, k.criado_por))) throw new HttpError(404, "instalação inexistente");
  return k;
}
async function buscarCliente(eu: Membro, id: unknown): Promise<Obj> {
  if (!UUID_RE.test(String(id))) throw new HttpError(400, "escolha o cliente");
  const [c] = await servico(`/rest/v1/clientes?id=eq.${id}&select=id,codigo,nome,criado_por`);
  if (!c || !(await visivel(eu, c.criado_por))) throw new HttpError(404, "cliente inexistente");
  return c;
}

/** Orcamentos e pedidos do cliente (sem valores) e, para a direcao, os projetos: opcoes de vinculo da instalacao. */
async function opcoesDeVinculo(eu: Membro, clienteId: string) {
  const [orcamentos, projetos] = await Promise.all([
    servico(`/rest/v1/comercial_orcamentos?cliente_id=eq.${clienteId}&estado=neq.substituido&select=id,numero,versao,estado,pedido_id,pedido:pedidos(id,numero,estado)&order=atualizado_em.desc&limit=50`),
    ["direcao", "financas"].includes(eu.papel) ? servico(`/rest/v1/projetos?ambiente=eq.${ehTeste(eu) ? "TESTE" : "PRODUCAO"}&status=eq.ativo&select=id,codigo,nome&order=criado_em.desc&limit=100`) : [],
  ]);
  const pedidos = new Map<string, Obj>();
  for (const o of orcamentos) if (o.pedido) pedidos.set(o.pedido.id, o.pedido);
  return { orcamentos: orcamentos.map((o: Obj) => ({ id: o.id, numero: `${o.numero} v${o.versao}`, estado: o.estado })), pedidos: [...pedidos.values()], projetos };
}
/** Confere que os vinculos sao do MESMO cliente (projeto: do mesmo mundo real/teste). undefined = nao mexe; null = tira. */
async function vinculos(eu: Membro, clienteId: string, corpo: Obj) {
  const v: Obj = {}, op = await opcoesDeVinculo(eu, clienteId);
  for (const [campo, lista, nome] of [["orcamento_id", op.orcamentos, "orçamento"], ["pedido_id", op.pedidos, "pedido"]] as const) {
    if (corpo[campo] === undefined) continue;
    if (corpo[campo] && !(lista as Obj[]).some((x) => x.id === corpo[campo])) throw new HttpError(400, `este ${nome} não é deste cliente`);
    v[campo] = corpo[campo] || null;
  }
  if (corpo.projeto_id !== undefined) {
    if (corpo.projeto_id) {
      const [p] = UUID_RE.test(String(corpo.projeto_id)) ? await servico(`/rest/v1/projetos?id=eq.${corpo.projeto_id}&ambiente=eq.${ehTeste(eu) ? "TESTE" : "PRODUCAO"}&select=id`) : [];
      if (!p) throw new HttpError(400, "projeto inexistente");
    }
    v.projeto_id = corpo.projeto_id || null;
  }
  return v;
}

// ---- arquivos -----------------------------------------------------------------------------------------------------
const cabecalhos = { apikey: SERVICE, Authorization: `Bearer ${SERVICE}`, "Content-Type": "application/json" };
async function storage(caminho: string, corpo: unknown): Promise<Obj> {
  const r = await fetch(`${URL_BASE}/storage/v1${caminho}`, { method: "POST", headers: cabecalhos, body: JSON.stringify(corpo) });
  const d = await r.json().catch(() => ({}));
  // o Storage recusa assinar um caminho que ja tem objeto: quem chama decide (envio que caiu antes de confirmar)
  if (d.statusCode === "409" || d.code === "KeyAlreadyExists") throw Object.assign(new HttpError(409, "o arquivo já está no armazenamento"), { jaChegou: true });
  if (!r.ok) { console.error("storage", r.status, JSON.stringify(d).slice(0, 200)); throw new HttpError(502, "falha no armazenamento de arquivos"); }
  return d;
}
const publico = ({ caminho, enviado_por: _e, ...a }: Obj) => ({ ...a, na_nuvem: Boolean(caminho) });

function dadosDoArquivo(corpo: Obj) {
  const a = { tipo: String(corpo.tipo), nome: txt(corpo.nome, 200)?.replace(/[\\/]/g, "_") ?? "", sha256: String(corpo.sha256 ?? "").toLowerCase(), tamanho: Number(corpo.tamanho), mime: /^[\w.+-]+\/[\w.+-]+$/.test(String(corpo.mime)) ? String(corpo.mime).slice(0, 100) : "application/octet-stream" };
  if (!TIPOS_ARQUIVO.includes(a.tipo)) throw new HttpError(400, `tipo do arquivo: ${TIPOS_ARQUIVO.join(", ")}`);
  if (!a.nome) throw new HttpError(400, "arquivo sem nome");
  if (!SHA_RE.test(a.sha256)) throw new HttpError(400, "arquivo sem a conferência de conteúdo (sha256)");
  if (!Number.isSafeInteger(a.tamanho) || a.tamanho <= 0) throw new HttpError(400, "arquivo vazio");
  return a;
}
function detalheDoArquivo(v: unknown, base: Obj = {}) {
  const d = (v && typeof v === "object" ? v : {}) as Obj, r: Obj = { ...base };
  if (d.versao !== undefined) r.versao = txt(d.versao, 80) ?? "";
  if (d.observacao !== undefined) r.observacao = txt(d.observacao, 500) ?? "";
  if (d.restauracao_testada !== undefined) r.restauracao_testada = d.restauracao_testada === true;
  if (d.arquivado !== undefined) r.arquivado = d.arquivado === true;
  return r;
}
async function registrarArquivo(k: Obj, a: Obj, caminho: string | null, usuario: string, detalhe: Obj) {
  // on conflict: dois cliques, ou reenvio depois de queda, devolvem o mesmo registro
  await servico("/rest/v1/instalacao_arquivos?on_conflict=instalacao_id,tipo,sha256", { method: "POST", headers: { Prefer: "resolution=ignore-duplicates,return=minimal" },
    body: JSON.stringify({ instalacao_id: k.id, ...a, caminho, revisao: k.revisao, detalhe, enviado_por: usuario }) });
  const [x] = await servico(`/rest/v1/instalacao_arquivos?instalacao_id=eq.${k.id}&tipo=eq.${encodeURIComponent(a.tipo)}&sha256=eq.${a.sha256}&select=${ARQ_COLS}`);
  // estava so na bancada (sem copia na nuvem) e agora chegou
  if (caminho && !x.caminho) { await servico(`/rest/v1/instalacao_arquivos?id=eq.${x.id}`, { method: "PATCH", headers: { Prefer: "return=minimal" }, body: JSON.stringify({ caminho }) }); x.caminho = caminho; }
  return publico(x);
}
/** Passo 1: ja existe? reaproveita. Senao, endereco de envio valido por pouco tempo. */
async function pedirEnvio(k: Obj, corpo: Obj, usuario: string) {
  const a = dadosDoArquivo(corpo), detalhe = detalheDoArquivo(corpo.detalhe);
  const [ja] = await servico(`/rest/v1/instalacao_arquivos?instalacao_id=eq.${k.id}&tipo=eq.${encodeURIComponent(a.tipo)}&sha256=eq.${a.sha256}&select=${ARQ_COLS}`);
  if (ja?.caminho) return { arquivo: publico(ja), repetido: true };
  if (a.tamanho > LIMITE_NUVEM) {
    if (corpo.so_bancada !== true) throw new HttpError(413, "arquivo acima de 50 MB: guarde na bancada do escritório (o VEOS registra que ele existe)");
    const x = await registrarArquivo(k, a, null, usuario, detalhe);
    if (!ja) await evento(k.id, "arquivo", `${a.tipo} guardado só na bancada (acima de 50 MB): ${a.nome}`, usuario);
    return { arquivo: x, so_bancada: true };
  }
  const caminho = `${k.cliente_id}/${a.sha256}`;
  // mesmo conteudo em outro imovel do MESMO cliente: reaproveita o objeto guardado (conferido quando entrou)
  const [igual] = await servico(`/rest/v1/instalacao_arquivos?caminho=eq.${caminho}&select=id&limit=1`);
  if (igual) {
    const x = await registrarArquivo(k, a, caminho, usuario, detalhe);
    await evento(k.id, "arquivo", `${a.tipo} anexado: ${a.nome}`, usuario);
    return { arquivo: x, reaproveitado: true };
  }
  const assinar = () => storage(`/object/upload/sign/instalacoes/${caminho}`, {});
  const s: Obj = await assinar().catch(async (e) => {
    if (!e.jaChegou) throw e;
    // chegou numa tentativa que caiu antes de confirmar: confere e registra agora, sem enviar de novo
    try { return { pronto: await confirmarEnvio(k, corpo, usuario) }; } catch (x) { if (!(x instanceof HttpError) || x.status !== 409) throw x; }
    return await assinar(); // o que tinha chegado estava errado e foi apagado
  });
  if (s.pronto) return { ...s.pronto, retomado: true };
  return { url: `${URL_BASE}/storage/v1${s.url}` };
}
/** Passo 2: baixa de volta, confere o conteudo e so entao registra. Conteudo trocado e apagado do armazenamento (nunca o de um arquivo ja registrado). */
async function confirmarEnvio(k: Obj, corpo: Obj, usuario: string) {
  const a = dadosDoArquivo(corpo), caminho = `${k.cliente_id}/${a.sha256}`;
  const r = await fetch(`${URL_BASE}/storage/v1/object/instalacoes/${caminho}`, { headers: cabecalhos });
  if (!r.ok || !r.body) throw new HttpError(409, "o arquivo não chegou inteiro; envie de novo");
  const h = createHash("sha256");
  let n = 0;
  for await (const p of r.body as unknown as AsyncIterable<Uint8Array>) { h.update(p); n += p.length; }
  // so conteudo trocado e apagado: tamanho informado errado nunca pode apagar um arquivo bom que ja estava guardado
  if (h.digest("hex") !== a.sha256) {
    await fetch(`${URL_BASE}/storage/v1/object/instalacoes`, { method: "DELETE", headers: cabecalhos, body: JSON.stringify({ prefixes: [caminho] }) }).catch(() => {});
    throw new HttpError(409, "o arquivo chegou diferente do original; envie de novo");
  }
  if (n !== a.tamanho) throw new HttpError(400, "o tamanho informado não confere com o arquivo");
  const x = await registrarArquivo(k, a, caminho, usuario, detalheDoArquivo(corpo.detalhe));
  await evento(k.id, "arquivo", `${a.tipo} anexado: ${a.nome}`, usuario);
  return { arquivo: x };
}
async function linkDoArquivo(k: Obj, filtro: string) {
  const [x] = await servico(`/rest/v1/instalacao_arquivos?instalacao_id=eq.${k.id}&${filtro}&select=${ARQ_COLS}`);
  if (!x) throw new HttpError(404, "arquivo inexistente nesta instalação");
  if (!x.caminho) throw new HttpError(409, "este arquivo passa de 50 MB e está só na bancada do escritório");
  const s = await storage(`/object/sign/instalacoes/${x.caminho}`, { expiresIn: 300 });
  return { x, url: `${URL_BASE}/storage/v1${s.signedURL}` };
}
const arquivosDe = (id: string): Promise<Obj[]> => servico(`/rest/v1/instalacao_arquivos?instalacao_id=eq.${id}&select=${ARQ_COLS}&order=enviado_em.desc&limit=500`);

// ---- ficha --------------------------------------------------------------------------------------------------------
async function salvarFicha(k: Obj, corpo: Obj, chave: string, quem: { usuario: string; origem: string; estacao?: string | null }) {
  const plantas = (await arquivosDe(k.id)).filter((a) => a.tipo === "Planta").map((a) => a.sha256);
  const { ficha, erros } = normalizarFicha(corpo.ficha, { plantas });
  if (erros.length) throw new HttpError(400, erros.slice(0, 5).join(" "));
  const r = await rpc("instalacao_salvar", { p: { id: k.id, base: Number(corpo.base) || 0, chave, ficha, usuario: quem.usuario, origem: quem.origem, estacao: quem.estacao ?? null, resumo: txt(corpo.resumo, 300) ?? `${ficha.etapa} · ${ficha.itens.length} equipamento(s)` } });
  if (!r.conflito && !r.repetido) await evento(k.id, "revisao", `Revisão ${r.revisao} salva ${quem.origem === "bancada" ? `pela bancada${quem.estacao ? ` ${quem.estacao}` : ""}` : "no VEOS"} · ${ficha.etapa}`, quem.usuario);
  return { ...r, ficha: r.conflito ? undefined : ficha };
}

/** Onde o Claude Code le os pedidos: o Gmail da VOICE (mesma caixa da funcao nova, gestao.ts). Robo: endereco que nao existe. */
async function caixaDoClaude(eu: Membro): Promise<string | null> {
  if (ehTeste(eu)) return "claude@veos-teste.invalid";
  const [b, ponte] = await Promise.all([brevoPronta().catch(() => null), ponteLigada().catch(() => null)]);
  return ponte?.conta ?? b?.conta ?? b?.remetente?.email ?? null;
}

/** O que a pessoa precisa saber: rascunho (nada saiu), enviado (confirmado pelo provedor) ou falha (pode repetir). */
const envioDe = (m: Obj | null) => !m ? "sem_mensagem" : m.estado === "enviada" ? "enviado" : m.estado === "descartada" ? "descartado" : m.erro_envio ? "falha" : "rascunho";
async function solicitacoesDe(id: string): Promise<Obj[]> {
  const l = await servico(`/rest/v1/instalacao_solicitacoes?instalacao_id=eq.${id}&select=id,modelo,funcao,detalhe,estado,retorno,criado_por,criado_em,resolvida_em,mensagem:mensagens_saida(id,estado,destinatario,erro_envio,enviada_em,via)&order=criado_em.desc&limit=100`);
  return l.map(({ criado_por, mensagem: m, ...s }: Obj) => ({ ...s, usuario: criado_por, destinatario: m?.destinatario ?? null, enviada_em: m?.enviada_em ?? null, erro_envio: m?.erro_envio ?? null, simulado: m?.via === "simulado",
    envio: envioDe(m) }));
}
/** Chama a Caixa de saida existente com o mesmo usuario (mesmas travas, limites e registros). */
async function mensagens(eu: Membro, rota: string, chave: string, corpo: unknown) {
  const req = new Request(`https://interno.invalid/functions/v1/api/${rota}`, { method: "POST", headers: { "Content-Type": "application/json", "Idempotency-Key": chave }, body: JSON.stringify(corpo) });
  return await rotearNotificacoes(req, rota.split("/"), eu);
}

/** Manda o pedido ao Claude Code: e-mail interno, sem confirmacao (Fernando, 24/12/2026: "o MCP envia o e-mail e voce verifica
 *  o que falta"). Se o e-mail nao sair, o pedido continua registrado e pode ser repetido. Devolve o motivo da falha, ou null. */
async function enviarAoClaude(eu: Membro, k: Obj, id: string, chave: string, origem: string): Promise<string | null> {
  const [s] = await servico(`/rest/v1/instalacao_solicitacoes?id=eq.${id}&select=id,modelo,funcao,detalhe,mensagem:mensagens_saida(id,estado,destinatario)`);
  if (s.mensagem?.estado === "enviada") return null;
  const para = await caixaDoClaude(eu);
  try {
    let msg = s.mensagem?.estado === "rascunho" ? s.mensagem : null;
    if (!msg) {
      const [ped] = k.pedido_id ? await servico(`/rest/v1/pedidos?id=eq.${k.pedido_id}&select=numero`) : [];
      const m = mensagemDeProtocolo({ id, referencia: ped ? `OS ${ped.numero} · ${k.codigo}` : k.codigo, modo: k.modo, modelo: s.modelo, funcao: s.funcao, detalhe: s.detalhe ?? "" });
      msg = await mensagens(eu, "mensagens", chave, { canal: "email", tipo: "interna", setor_id: "tecnologia", destinatario: para, assunto: m.assunto, corpo: m.corpo, origem: `instalacao:${k.id}` }) as Obj;
      await servico(`/rest/v1/instalacao_solicitacoes?id=eq.${id}`, { method: "PATCH", headers: { Prefer: "return=minimal" }, body: JSON.stringify({ mensagem_id: msg.id }) });
    } else if (para && msg.destinatario !== para) {
      await servico(`/rest/v1/mensagens_saida?id=eq.${msg.id}&estado=eq.rascunho`, { method: "PATCH", headers: { Prefer: "return=minimal" }, body: JSON.stringify({ destinatario: para }) });
    }
    if (!para) throw new HttpError(409, "o e-mail do VEOS não está conectado (Integrações)");
    await mensagens(eu, `mensagens/${msg.id}/enviar`, chave, { confirmacao: origem === "ia" ? "mcp" : "tela" });
  } catch (e) {
    await evento(k.id, "protocolo", `O e-mail do pedido de protocolo não saiu: ${s.modelo} · ${s.funcao}`, eu.user_id);
    return (e as Error).message;
  }
  await evento(k.id, "protocolo", `Pedido de protocolo enviado ao Claude: ${s.modelo} · ${s.funcao}`, eu.user_id);
  return null;
}

/** Cliente do pedido (pelo orcamento que o gerou): quem abre pela OS nao precisa procurar o cliente. */
async function clienteDoPedido(eu: Membro, pedido: unknown): Promise<Obj | null> {
  if (!UUID_RE.test(String(pedido))) return null;
  const [o] = await servico(`/rest/v1/comercial_orcamentos?pedido_id=eq.${pedido}&cliente_id=not.is.null&select=id,cliente_id&limit=1`);
  if (!o) return null;
  const c = await buscarCliente(eu, o.cliente_id).catch(() => null);
  return c && { id: c.id, codigo: c.codigo, nome: c.nome, orcamento_id: o.id };
}

async function criar(eu: Membro, corpo: Obj, chave: string, origem: string) {
  if (!corpo.cliente_id && corpo.pedido_id) corpo.cliente_id = (await clienteDoPedido(eu, corpo.pedido_id))?.id;
  const c = await buscarCliente(eu, corpo.cliente_id);
  const nome = txt(corpo.imovel_nome, 120);
  if (corpo.imovel_id ? !UUID_RE.test(String(corpo.imovel_id)) : !nome || nome.length < 2) throw new HttpError(400, "diga qual é o imóvel (ex.: Casa da praia)");
  if (!MODOS.includes(corpo.modo)) throw new HttpError(400, `escolha a modalidade: ${MODOS.join(", ")}`);
  const luzes = Math.min(Math.max(Math.trunc(Number(corpo.luzes) || 0), 0), 100);
  const { ficha, erros } = normalizarFicha(fichaNova({ modo: corpo.modo, itens: [...kitDeLuzes(luzes), ...(Array.isArray(corpo.itens) ? corpo.itens : [])] }));
  if (erros.length) throw new HttpError(400, erros.slice(0, 5).join(" "));
  const v = await vinculos(eu, c.id, corpo);
  const r = await rpc("instalacao_criar", { p: { usuario: eu.user_id, cliente_id: c.id, imovel_id: corpo.imovel_id ?? null, imovel_nome: nome, imovel_endereco: txt(corpo.imovel_endereco, 300), ...v, ficha, chave: `${eu.user_id}:${chave}`, origem } });
  if (!r.repetido) await evento(r.id, "criada", `Instalação preparada para ${c.nome}`, eu.user_id);
  // ja existia: completa so os vinculos que estavam vazios (abriu pelo projeto ou pelo pedido)
  else if (Object.values(v).some(Boolean)) {
    const [k] = await servico(`/rest/v1/instalacoes?id=eq.${r.id}&select=projeto_id,pedido_id,orcamento_id`);
    const falta = Object.fromEntries(Object.entries(v).filter(([campo, x]) => x && !k[campo]));
    if (Object.keys(falta).length) await servico(`/rest/v1/instalacoes?id=eq.${r.id}`, { method: "PATCH", headers: { Prefer: "return=minimal" }, body: JSON.stringify(falta) });
  }
  return r;
}

async function dossie(eu: Membro, k: Obj) {
  const [arquivos, eventos, revisoes, solicitacoes, acessos, vizinhas, opcoes, itensOrc, projeto, pedido] = await Promise.all([
    arquivosDe(k.id),
    servico(`/rest/v1/instalacao_eventos?instalacao_id=eq.${k.id}&select=tipo,texto,usuario,em&order=id.desc&limit=200`).then(comQuem),
    servico(`/rest/v1/instalacao_revisoes?instalacao_id=eq.${k.id}&select=revisao,origem,estacao,resumo,usuario,em&order=revisao.desc&limit=100`).then(comQuem),
    solicitacoesDe(k.id),
    servico(`/rest/v1/bancada_acessos?instalacao_id=eq.${k.id}&token_hash=not.is.null&select=id,estacao,criado_em,expira_em,revogado_em,ultimo_uso,revisao_sincronizada,sincronizado_em&order=criado_em.desc&limit=20`),
    servico(`/rest/v1/instalacoes?cliente_id=eq.${k.cliente_id}&id=neq.${k.id}&select=id,codigo,imovel:imoveis!instalacoes_imovel_id_cliente_id_fkey(nome)&order=codigo`),
    opcoesDeVinculo(eu, k.cliente_id),
    k.orcamento_id ? servico(`/rest/v1/comercial_orcamento_itens?orcamento_id=eq.${k.orcamento_id}&select=ordem,secao,nome,quantidade,unidade&order=ordem&limit=500`) : [],
    k.projeto_id ? servico(`/rest/v1/projetos?id=eq.${k.projeto_id}&select=id,codigo,nome`) : [],
    k.pedido_id ? servico(`/rest/v1/pedidos?id=eq.${k.pedido_id}&select=id,numero,estado`) : [],
  ]);
  const { criado_por: _c, ficha, ...resto } = k;
  const agora = new Date().toISOString();
  return { eu: eu.nome, papel: eu.papel, instalacao: resto, ficha, arquivos: await comQuem(arquivos.map((a) => ({ ...publico(a), usuario: a.enviado_por }))), eventos, revisoes, solicitacoes: await comQuem(solicitacoes as (Obj & { usuario: string })[]),
    bancada: acessos.map((a: Obj) => ({ ...a, ativo: !a.revogado_em && a.expira_em > agora })), vizinhas, opcoes, orcamento_itens: itensOrc, projeto: projeto[0] ?? null, pedido: pedido[0] ?? null,
    pendencias: pendencias(ficha, { arquivos, solicitacoes }), pode: { editar: EDITAR.includes(eu.papel) } };
}

export async function rotearInstalacoes(req: Request, partes: string[], eu: Membro) {
  const [, a, b, c, d] = partes, post = req.method === "POST", q = new URL(req.url).searchParams;
  const corpo = post ? await corpoGrande(req) : {};
  const chave = req.headers.get("Idempotency-Key") ?? "";
  if (post && !CHAVE_RE.test(chave)) throw new HttpError(400, "Idempotency-Key obrigatorio");
  const origem = req.headers.get("X-VEOS-Origem") === "mcp" || req.headers.get("X-VEOS-Origem") === "ia" ? "ia" : "veos";

  if (!post && !a) {
    exigir(eu, RESUMO);
    const filtros = (["cliente", "projeto", "pedido"] as const).filter((f) => q.get(f)).map((f) => { if (!UUID_RE.test(q.get(f)!)) throw new HttpError(400, "filtro inválido"); return `&${f}_id=eq.${q.get(f)}`; }).join("");
    if (q.get("cliente")) await buscarCliente(eu, q.get("cliente"));
    const linhas: Obj[] = await servico(`/rest/v1/instalacoes?select=${COLS},ficha${filtros}${await filtroAutor(eu)}&order=atualizado_em.desc&limit=300`);
    const ids = linhas.map((k) => k.id);
    const [arqs, sols, imoveis]: Obj[][] = await Promise.all([
      ids.length ? servico(`/rest/v1/instalacao_arquivos?instalacao_id=in.(${ids.join(",")})&select=instalacao_id,tipo&limit=5000`) : [],
      ids.length ? servico(`/rest/v1/instalacao_solicitacoes?instalacao_id=in.(${ids.join(",")})&estado=eq.aberta&select=instalacao_id,estado&limit=2000`) : [],
      q.get("cliente") ? servico(`/rest/v1/imoveis?cliente_id=eq.${q.get("cliente")}&select=id,nome,endereco&order=nome&limit=100`) : [],
    ]);
    const termo = (q.get("busca") ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();
    const instalacoes = linhas.map(({ criado_por: _c, ficha, ...k }) => ({ ...k, equipamentos: ficha.itens?.length ?? 0, pendencias: pendencias(ficha, { arquivos: arqs.filter((x) => x.instalacao_id === k.id), solicitacoes: sols.filter((x) => x.instalacao_id === k.id) }) }))
      .filter((k: Obj) => !termo || termo.split(/\s+/).every((t) => `${k.codigo} ${k.cliente.nome} ${k.cliente.codigo} ${k.imovel.nome} ${k.imovel.endereco ?? ""} ${k.etapa} ${k.modo}`.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().includes(t)));
    const usados = new Set(linhas.map((k) => k.imovel_id));
    return { instalacoes, cliente: q.get("pedido") ? await clienteDoPedido(eu, q.get("pedido")) : undefined, imoveis_sem_instalacao: imoveis.filter((i) => !usados.has(i.id)), pode: { ver: VER.includes(eu.papel), editar: EDITAR.includes(eu.papel) } };
  }
  if (!post && a === "clientes" && !b) {
    exigir(eu, EDITAR);
    const termo = (q.get("busca") ?? "").replace(/[%*,()."\\]/g, " ").trim().slice(0, 60);
    const f = termo ? `&or=(nome.ilike.*${encodeURIComponent(termo)}*,codigo.ilike.*${encodeURIComponent(termo)}*)` : "";
    return { clientes: await servico(`/rest/v1/clientes?estado=eq.ativo${f}${await filtroAutor(eu)}&select=id,codigo,nome&order=atualizado_em.desc&limit=20`) };
  }
  if (!post && a === "solicitacoes" && !b) {
    exigir(eu, VER);
    const l: Obj[] = await servico(`/rest/v1/instalacao_solicitacoes?estado=eq.aberta${await filtroAutor(eu)}&select=id,modelo,funcao,detalhe,criado_em,instalacao:instalacoes(id,codigo,modo,imovel:imoveis!instalacoes_imovel_id_cliente_id_fkey(nome)),mensagem:mensagens_saida(estado,erro_envio)&order=criado_em&limit=200`);
    return { solicitacoes: l.map(({ mensagem: m, ...s }) => ({ ...s, envio: envioDe(m) })) };
  }
  if (post && !a) { exigir(eu, EDITAR); return await criar(eu, corpo, chave, origem); }

  if (!a) throw new HttpError(404, "rota inexistente");
  const soAbre = post && b === "arquivos" && d === "link"; // a secretaria abre planta e evidencia; backup continua so com o tecnico
  exigir(eu, post && !soAbre ? EDITAR : VER);
  const k = await buscarInstalacao(eu, a);
  if (!post && !b) { await registrarAcesso(eu.user_id, `instalacao:${k.codigo}`); return await dossie(eu, k); }
  if (!post && b === "revisoes" && c) {
    const [r] = /^\d{1,6}$/.test(c) ? await servico(`/rest/v1/instalacao_revisoes?instalacao_id=eq.${k.id}&revisao=eq.${c}&select=revisao,ficha,origem,estacao,resumo,em`) : [];
    if (!r) throw new HttpError(404, "revisão inexistente");
    return r;
  }
  if (post && !b) {
    const r = await salvarFicha(k, corpo, `${eu.user_id}:${chave}`, { usuario: eu.user_id, origem });
    if (r.conflito) throw new HttpError(409, `outra pessoa salvou a revisão ${r.atual} enquanto você editava (a sua partiu da ${r.base}): nada foi perdido, confira antes de salvar por cima`);
    return r;
  }
  if (post && b === "vinculos") {
    const v = await vinculos(eu, k.cliente_id, corpo);
    if (!Object.keys(v).length) throw new HttpError(400, "nada para alterar");
    await servico(`/rest/v1/instalacoes?id=eq.${k.id}`, { method: "PATCH", headers: { Prefer: "return=minimal" }, body: JSON.stringify(v) });
    await evento(k.id, "vinculo", "Vínculos com orçamento, pedido ou projeto atualizados", eu.user_id);
    return { ok: true, ...v };
  }
  if (post && b === "arquivos" && !c) return await pedirEnvio(k, corpo, eu.user_id);
  if (post && b === "arquivos" && c === "confirmar") return await confirmarEnvio(k, corpo, eu.user_id);
  if (post && b === "arquivos" && UUID_RE.test(c ?? "")) {
    if (d === "link") {
      const { x, url } = await linkDoArquivo(k, `id=eq.${c}`);
      if (x.tipo === "Backup") exigir(eu, EDITAR);
      if (x.tipo === "Backup") await evento(k.id, "backup", `Backup baixado: ${x.nome}`, eu.user_id);
      return { url, nome: x.nome, sha256: x.sha256, tamanho: x.tamanho };
    }
    if (!d) {
      const [x] = await servico(`/rest/v1/instalacao_arquivos?id=eq.${c}&instalacao_id=eq.${k.id}&select=id,nome,detalhe`);
      if (!x) throw new HttpError(404, "arquivo inexistente nesta instalação");
      const detalhe = detalheDoArquivo(corpo.detalhe, x.detalhe);
      await servico(`/rest/v1/instalacao_arquivos?id=eq.${c}`, { method: "PATCH", headers: { Prefer: "return=minimal" }, body: JSON.stringify({ detalhe }) });
      if (detalhe.restauracao_testada && !x.detalhe.restauracao_testada) await evento(k.id, "backup", `Restauração testada: ${x.nome}`, eu.user_id);
      return { ok: true, detalhe };
    }
  }
  if (post && b === "solicitacoes" && !c) {
    const modelo = txt(corpo.modelo, 200), funcao = txt(corpo.funcao, 200), detalhe = txt(corpo.detalhe, 2000);
    if (!modelo || modelo.length < 2 || !funcao || funcao.length < 2) throw new HttpError(400, "informe o equipamento e a função que falta");
    const igual = (s: Obj) => s.modelo.toLowerCase() === modelo.toLowerCase() && s.funcao.toLowerCase() === funcao.toLowerCase();
    const daqui = (await solicitacoesDe(k.id)).filter(igual), aberta = daqui.find((s) => s.estado === "aberta");
    const ver = async (id: string, mais: Obj) => ({ ...(await solicitacoesDe(k.id)).find((s) => s.id === id), ...mais });
    if (aberta) return await ver(aberta.id, { repetido: true, aviso: await enviarAoClaude(eu, k, aberta.id, chave, origem) });
    const nova: Obj = { id: crypto.randomUUID(), instalacao_id: k.id, modelo, funcao, detalhe, criado_por: eu.user_id };
    const inserir = (x: Obj) => servico("/rest/v1/instalacao_solicitacoes", { method: "POST", headers: { Prefer: "return=minimal" }, body: JSON.stringify(x) });
    // so se pede o que falta: outra casa ja tem este passo a passo? (se ja foi respondido AQUI, pedir de novo quer dizer que nao resolveu)
    if (!daqui.length) {
      const como = (v: string) => encodeURIComponent(v.replace(/[%_*\\,()"]/g, "_"));
      const prontas: Obj[] = await servico(`/rest/v1/instalacao_solicitacoes?estado=eq.resolvida&modelo=ilike.${como(modelo)}&funcao=ilike.${como(funcao)}${await filtroAutor(eu)}&select=modelo,funcao,retorno&order=resolvida_em.desc&limit=20`);
      const pronta = prontas.find((s) => igual(s) && !s.retorno.startsWith(PERGUNTA_TECNICO));
      if (pronta) {
        await inserir({ ...nova, estado: "resolvida", retorno: pronta.retorno, resolvida_em: new Date().toISOString() });
        await evento(k.id, "protocolo", `Protocolo já conhecido, reaproveitado: ${modelo} · ${funcao}`, eu.user_id);
        return await ver(nova.id, { reaproveitado: true });
      }
    }
    // registra antes de mandar: dois cliques juntos nunca viram dois e-mails (um pedido aberto por equipamento e funcao)
    try { await inserir(nova); } catch (e) {
      const ja = (await solicitacoesDe(k.id)).find((s) => s.estado === "aberta" && igual(s));
      if (ja) return { ...ja, repetido: true };
      throw e;
    }
    return await ver(nova.id, { aviso: await enviarAoClaude(eu, k, nova.id, chave, origem) });
  }
  if (post && b === "solicitacoes" && UUID_RE.test(c ?? "") && d) {
    const [s] = await servico(`/rest/v1/instalacao_solicitacoes?id=eq.${c}&instalacao_id=eq.${k.id}&select=*,mensagem:mensagens_saida(id,estado,destinatario)`);
    if (!s) throw new HttpError(404, "solicitação inexistente nesta instalação");
    if (d === "resolver") {
      const retorno = txt(corpo.retorno, 100_000);
      if (!retorno) throw new HttpError(400, "registre o que foi respondido");
      if (retorno.length > 2000) throw new HttpError(400, `a resposta tem ${retorno.length} caracteres; o limite é 2.000: resuma (nada foi gravado)`);
      await servico(`/rest/v1/instalacao_solicitacoes?id=eq.${c}`, { method: "PATCH", headers: { Prefer: "return=minimal" }, body: JSON.stringify({ estado: "resolvida", retorno, resolvida_em: new Date().toISOString() }) });
      await evento(k.id, "protocolo", `Protocolo respondido: ${s.modelo} · ${s.funcao}`, eu.user_id);
      return { ok: true };
    }
    if (d === "enviar") {
      if (s.estado !== "aberta") throw new HttpError(409, "este pedido já foi respondido");
      const aviso = await enviarAoClaude(eu, k, c, chave, origem);
      return { ...(await solicitacoesDe(k.id)).find((x) => x.id === c), aviso };
    }
  }
  if (post && b === "bancada" && !c) {
    const codigo = segredo(), expira = new Date(Date.now() + 10 * 60_000).toISOString();
    await servico("/rest/v1/bancada_acessos", { method: "POST", headers: { Prefer: "return=minimal" }, body: JSON.stringify({ instalacao_id: k.id, codigo_hash: sha256(codigo), codigo_expira_em: expira, criado_por: eu.user_id }) });
    return { codigo, expira_em: expira, url: `http://127.0.0.1:8764/conectar?codigo=${codigo}` };
  }
  if (post && b === "bancada" && c === "revogar") {
    await servico(`/rest/v1/bancada_acessos?instalacao_id=eq.${k.id}&revogado_em=is.null`, { method: "PATCH", headers: { Prefer: "return=minimal" }, body: JSON.stringify({ revogado_em: new Date().toISOString() }) });
    await evento(k.id, "bancada", "Acesso da bancada encerrado", eu.user_id);
    return { ok: true };
  }
  throw new HttpError(404, "rota inexistente");
}

// ---- bancada do escritorio ----------------------------------------------------------------------------------------
//   POST bancada/parear {codigo, estacao}      -> {token, expira_em, instalacao_id}   (codigo vale 10 min e uma vez)
//   GET  bancada/dossie                         -> ficha, revisao, arquivos (sha256) e itens do orcamento sem preco
//   POST bancada/dossie {base, ficha}           -> nova revisao, ou {conflito, atual, ficha_atual}; repetir a chave nao duplica
//   POST bancada/arquivos[/confirmar|/link]     -> mesmo caminho da tela (reaproveita conteudo igual)
//   POST bancada/encerrar
async function acessoDaBancada(req: Request) {
  const token = req.headers.get("X-Bancada") ?? "";
  if (!/^[A-Za-z0-9_-]{40,60}$/.test(token)) throw new HttpError(401, "bancada sem acesso: conecte de novo pelo VEOS");
  const [ac] = await servico(`/rest/v1/bancada_acessos?token_hash=eq.${sha256(token)}&revogado_em=is.null&expira_em=gt.${encodeURIComponent(new Date().toISOString())}&select=*`);
  if (!ac) throw new HttpError(401, "o acesso desta bancada venceu ou foi encerrado: conecte de novo pelo VEOS");
  // quem pareou precisa continuar ativo e com permissao de tecnico
  const [m] = await servico(`/rest/v1/membros?user_id=eq.${ac.criado_por}&ativo=is.true&select=user_id,papel`);
  if (!m || !EDITAR.includes(m.papel)) throw new HttpError(403, "quem conectou esta bancada não tem mais acesso");
  const [k] = await servico(`/rest/v1/instalacoes?id=eq.${ac.instalacao_id}&select=${COLS},ficha`);
  return { ac, k };
}

export async function rotearBancada(req: Request, partes: string[]) {
  const [, a, b] = partes, post = req.method === "POST";
  // o portao do Supabase ja exige um JWT do projeto; quem autoriza e o codigo de uso unico (parear) ou o acesso X-Bancada.
  // Nao comparar a chave publica com a do ambiente: no servidor real as duas nao sao iguais (24/12/2026).
  const corpo = post ? await corpoGrande(req) : {};
  if (post && a === "parear" && !b) {
    const codigo = String(corpo.codigo ?? "");
    if (!/^[A-Za-z0-9_-]{40,60}$/.test(codigo)) throw new HttpError(400, "código inválido");
    const token = segredo(), estacao = txt(corpo.estacao, 80) ?? "bancada";
    const r = await rpc("bancada_parear", { p_codigo_hash: sha256(codigo), p_token_hash: sha256(token), p_estacao: estacao, p_dias: DIAS_BANCADA });
    if (!r) throw new HttpError(409, "este código já foi usado ou venceu: gere outro no VEOS");
    await evento(r.instalacao_id, "bancada", `Bancada conectada: ${estacao}`, null);
    return { token, expira_em: r.expira_em, instalacao_id: r.instalacao_id };
  }
  const { ac, k } = await acessoDaBancada(req);
  const marcar = (campos: Obj) => servico(`/rest/v1/bancada_acessos?id=eq.${ac.id}`, { method: "PATCH", headers: { Prefer: "return=minimal" }, body: JSON.stringify({ ultimo_uso: new Date().toISOString(), ...campos }) });
  if (!post && a === "dossie") {
    const [arquivos, itens, pedido, projeto] = await Promise.all([arquivosDe(k.id),
      k.orcamento_id ? servico(`/rest/v1/comercial_orcamento_itens?orcamento_id=eq.${k.orcamento_id}&select=ordem,secao,nome,quantidade,unidade&order=ordem&limit=500`) : [],
      k.pedido_id ? servico(`/rest/v1/pedidos?id=eq.${k.pedido_id}&select=numero`) : [], k.projeto_id ? servico(`/rest/v1/projetos?id=eq.${k.projeto_id}&select=codigo`) : []]);
    await marcar({ revisao_sincronizada: k.revisao, sincronizado_em: new Date().toISOString() });
    return { schema: 2, instalacao_id: k.id, codigo: k.codigo, cliente: `${k.cliente.codigo} · ${k.cliente.nome}`, imovel: k.imovel.nome, os: pedido[0]?.numero ?? projeto[0]?.codigo ?? "", revisao: k.revisao, atualizado_em: k.atualizado_em, ficha: k.ficha, arquivos: arquivos.map(publico), orcamento_itens: itens };
  }
  if (post && a === "dossie") {
    const chave = req.headers.get("Idempotency-Key") ?? "";
    if (!CHAVE_RE.test(chave)) throw new HttpError(400, "Idempotency-Key obrigatorio");
    const r = await salvarFicha(k, corpo, `bancada:${chave}`, { usuario: ac.criado_por, origem: "bancada", estacao: ac.estacao });
    if (r.conflito) return { conflito: true, atual: r.atual, base: r.base, ficha_atual: k.ficha };
    await marcar({ revisao_sincronizada: r.revisao, sincronizado_em: new Date().toISOString() });
    return { revisao: r.revisao, repetido: r.repetido, atual: r.atual };
  }
  if (post && a === "arquivos" && !b) { await marcar({}); return await pedirEnvio(k, corpo, ac.criado_por); }
  if (post && a === "arquivos" && b === "confirmar") return await confirmarEnvio(k, corpo, ac.criado_por);
  if (post && a === "arquivos" && b === "link") {
    if (!SHA_RE.test(String(corpo.sha256)) || !TIPOS_ARQUIVO.includes(corpo.tipo)) throw new HttpError(400, "arquivo inválido");
    const { x, url } = await linkDoArquivo(k, `sha256=eq.${corpo.sha256}&tipo=eq.${encodeURIComponent(corpo.tipo)}`);
    return { url, nome: x.nome, sha256: x.sha256, tamanho: x.tamanho };
  }
  if (post && a === "encerrar") { await marcar({ revogado_em: new Date().toISOString() }); await evento(k.id, "bancada", `Bancada desconectada: ${ac.estacao}`, null); return { ok: true }; }
  throw new HttpError(404, "rota inexistente");
}
