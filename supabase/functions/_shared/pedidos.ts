// NENHUM PEDIDO SEM RETORNO (28/12/2026, pedido do Fernando). O que ele pede a uma IA (painel, Muse, Claude) e nao sai vira
// pedido ao Claude Code SEM depender de a IA lembrar: demanda "[FUNÇÃO NOVA]" + e-mail para tecnologia@, repetido ate CHEGAR.
// O dono do pedido sabe quando nao saiu e quando ficou pronto (aviso no aparelho, tela Hoje e recado pela propria IA).
//   registrarPedido  guarda (e junta o pedido repetido);   enviarAviso  manda o e-mail (Brevo; se falhar, Gmail);
//   retornoDaResposta  confere cada resposta da IA do painel; vigiarPedidos  roda a cada 5 minutos na funcao ia-fila;
//   fecharPedido     ficou pronto (ou foi cancelado).
// As regras puras (o que e "nao saiu", textos) estao em _shared/dominio/pedidos_dono.js. Robo de teste: sem e-mail e sem aviso.
// deno-lint-ignore-file no-explicit-any
import { servico } from "./banco.ts";
import { brevoPronta, enviarPelaBrevo, NOME_REMETENTE } from "./brevo.ts";
import { CAIXA_TECNOLOGIA } from "./correio.ts";
import { sincronizarAlertas } from "./fluxo_vigia.ts";
import { chamarPonte } from "./google.ts";
import { avisarPessoa } from "./push.ts";
import { idsTesteEstrito } from "./teste.ts";
import { assuntoDoAviso, codigoDoAssunto, ESCRITA, fraseDoNaoSaiu, fraseDoPronto, julgarResposta, MARCA, mesmoPedido, pedidoLimpo, pedidosSemSolucao, quemPediu, recadoAoDono, resolveu, semRecusa, situacaoDoPedido, textoDoAviso, tituloDoPedido } from "./dominio/pedidos_dono.js";

const MIN = 60_000, DIA = 86_400_000;
const agoraIso = () => new Date().toISOString();
export const quando = (em: string | number) => new Date(em).toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo", day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" }).replace(", ", " às ");
const min = { headers: { Prefer: "return=minimal" } };
const mudar = (filtro: string, dados: unknown) => servico(`/rest/v1/pedidos_avisos?${filtro}`, { method: "PATCH", ...min, body: JSON.stringify(dados) });
const comentar = (demanda: string, autor: string, texto: string) => servico("/rest/v1/demandas_comentarios", { method: "POST", ...min, body: JSON.stringify({ demanda_id: demanda, autor, texto: texto.slice(0, 2000) }) });

export type NovoPedido = {
  chave: string; pedido: string; autor: string; origem: string;
  tipo?: string; motivo?: string | null; avisado?: boolean; // avisado = ele ja soube, na propria resposta
  demanda?: any; // ja criada (a IA chamou pedir_funcao_nova)
  em?: string; // quando ele pediu (sem isto, agora)
};

/** Demanda aberta do mesmo dono que ja trata do mesmo pedido (ou null). */
export async function pedidoNaFila(autor: string, pedido: string) {
  const l: any[] = await servico(`/rest/v1/demandas?solicitante=eq.${autor}&estado=not.in.(encerrada,cancelada)&titulo=like.${encodeURIComponent(`${MARCA}*`)}&select=id,codigo,titulo,prioridade&order=criado_em.desc&limit=80`);
  return l.find((d) => mesmoPedido(d.titulo, pedido)) ?? null;
}

/** Guarda o pedido que nao saiu. Nunca duplica: a mesma chave ou o mesmo pedido ainda aberto volta para a mesma demanda. */
export async function registrarPedido(p: NovoPedido): Promise<{ id: string; codigo: string; novo: boolean }> {
  const pedido = String(p.pedido).replace(/\s+/g, " ").trim().slice(0, 1000) || "(pedido sem texto)", motivo = p.motivo?.slice(0, 1000) ?? null;
  const [ja] = await servico(`/rest/v1/pedidos_avisos?chaves=cs.${encodeURIComponent(`{"${p.chave}"}`)}&select=demanda:demandas(id,codigo)&limit=1`);
  if (ja) return { ...ja.demanda, novo: false };
  let d = p.demanda;
  if (!d) {
    const igual = await pedidoNaFila(p.autor, pedido);
    if (igual) {
      // pediu de novo: fica anotado na mesma demanda, que passa na frente
      const [a] = await servico(`/rest/v1/pedidos_avisos?demanda_id=eq.${igual.id}&select=chaves,vezes`);
      if (a) await mudar(`demanda_id=eq.${igual.id}`, { chaves: [...a.chaves, p.chave].slice(-60), vezes: a.vezes + 1 });
      else await gravar(igual.id, p, pedido, motivo);
      await comentar(igual.id, p.autor, `Pediu de novo em ${quando(Date.now())} (${p.origem}): ${pedido}${motivo ? `\n${motivo}` : ""}`);
      if (igual.prioridade !== "alta") await servico(`/rest/v1/demandas?id=eq.${igual.id}`, { method: "PATCH", ...min, body: JSON.stringify({ prioridade: "alta", atualizado_em: agoraIso() }) });
      return { id: igual.id, codigo: igual.codigo, novo: false };
    }
    const descricao = `PEDIDO DO DONO: ${pedido}\n\nO QUE ACONTECEU: ${motivo ?? "não saiu"}\nPOR ONDE: ${p.origem}, em ${quando(p.em ?? Date.now())}\n\n(Registrado pelo próprio VEOS, sem depender da IA. O Claude Code acha a causa, corrige, publica e encerra esta demanda.)`;
    [d] = await servico("/rest/v1/demandas", { method: "POST", headers: { Prefer: "return=representation" }, body: JSON.stringify({ tipo: "solicitacao", origem: "agente", titulo: tituloDoPedido(pedido).slice(0, 200), descricao: descricao.slice(0, 4000), setor_id: "tecnologia", solicitante: p.autor,
      prioridade: p.tipo === "pela_metade" || p.tipo === "nao_achou" ? "normal" : "alta", criterio_de_aceite: "O pedido sai de ponta a ponta e o dono recebeu o retorno." }) });
    await servico("/rest/v1/demandas_historico", { method: "POST", ...min, body: JSON.stringify({ demanda_id: d.id, de_estado: null, para_estado: "triagem", usuario: p.autor, nota: "aberta pelo VEOS: o pedido não saiu" }) });
  }
  await gravar(d.id, p, pedido, motivo);
  return { id: d.id, codigo: d.codigo, novo: true };
}
const gravar = async (demanda: string, p: NovoPedido, pedido: string, motivo: string | null) => servico("/rest/v1/pedidos_avisos?on_conflict=demanda_id", { method: "POST", headers: { Prefer: "resolution=ignore-duplicates,return=minimal" },
  body: JSON.stringify({ demanda_id: demanda, chaves: [p.chave], tipo: p.tipo ?? "pedido", origem: p.origem.slice(0, 60), pedido, motivo, autor: p.autor, criado_em: p.em ?? agoraIso(), teste: (await idsTesteEstrito()).includes(p.autor), avisado_em: p.avisado ? agoraIso() : null }) });

const DO_PEDIDO = /PEDIDO DO DONO: ([\s\S]*?)(?:\n\nO QUE FALTOU: ([\s\S]*?))?(?:\n\n|$)/;
/** Demanda "[FUNÇÃO NOVA]" aberta por alguem (IA, tela ou outro caminho): entra na lista e o e-mail sai na hora. */
export async function entrarNaFila(d: any, origem: string) {
  const [, pedido, faltou] = String(d.descricao ?? "").match(DO_PEDIDO) ?? [];
  await registrarPedido({ chave: `demanda:${d.id}`, demanda: d, pedido: pedido || pedidoLimpo(d.titulo), motivo: faltou || null, autor: d.solicitante, origem, avisado: true });
  return await enviarAviso(d.id);
}

export type Passo = { nome: string; falhou?: boolean; texto: string }; // ferramenta usada na resposta (sem o prefixo veos_)
/**
 * Fim de cada resposta da IA do painel: o que ele pediu saiu? Se nao, o VEOS passa ao Claude Code na hora e a resposta diz isso
 * (nunca "nao consigo", nunca "lancei" sem ter lancado). Tambem conta, uma vez, o que ficou pronto. Nunca lanca.
 * mentiu = o texto afirma algo que nao foi gravado. demanda = mande o e-mail (enviarAviso) depois de guardar a resposta.
 */
export async function retornoDaResposta(p: { perguntaId: string; autor: string; pedido: string; anterior: string | null; resposta: string; mentiu: boolean; passos: Passo[] }): Promise<{ resposta: string; demanda: string | null }> {
  let resposta = p.resposta, demanda: string | null = null;
  try {
    const grava = (n: string) => ESCRITA.test(`veos_${n}`), certos = p.passos.filter((x) => !x.falhou).map((x) => x.nome), avisos = ["pedir_funcao_nova", "criar_demanda"];
    const erros = p.passos.filter((x, i) => x.falhou && grava(x.nome) && !p.passos.slice(i + 1).some((y) => !y.falhou && y.nome === x.nome))
      .map((x) => { let e = x.texto; try { e = JSON.parse(x.texto).erro ?? e; } catch { /* texto cortado */ } return `${x.nome.replace(/_/g, " ")}: ${e}`; });
    const j = julgarResposta({ pedido: p.pedido, resposta: p.resposta, anterior: p.anterior, erros, jaAvisou: certos.some((n) => avisos.includes(n)),
      gravou: certos.some((n) => n === "encontrar_contatos" || (grava(n) && !avisos.includes(n))), consultou: certos.some((n) => !grava(n)) });
    if (j) {
      const novo: NovoPedido = { chave: `painel:${p.perguntaId}`, tipo: j.tipo, origem: "IA do painel", autor: p.autor, motivo: `${j.motivo}\nResposta da IA: ${p.resposta.slice(0, 500)}`, avisado: true,
        pedido: j.tipo === "reclamacao" && p.anterior ? `${p.pedido} (sobre: "${p.anterior}")` : p.pedido };
      demanda = (await registrarPedido(novo).catch(() => registrarPedido(novo))).id; // uma falha de rede nao pode perder o pedido
      const resto = p.mentiu ? "" : semRecusa(p.resposta);
      resposta = [resto, fraseDoNaoSaiu(j.tipo)].filter(Boolean).join("\n\n");
    }
  } catch (e) { console.error("retorno da resposta", p.perguntaId, e); }
  try {
    const l: any[] = await servico(`/rest/v1/pedidos_avisos?autor=eq.${p.autor}&resolvido_em=not.is.null&contado_em=is.null&visto_em=is.null&select=demanda_id,pedido,criado_em&order=resolvido_em&limit=3`);
    if (l.length) {
      await mudar(`demanda_id=in.(${l.map((a) => a.demanda_id).join(",")})`, { contado_em: agoraIso() });
      resposta = `${resposta}\n\n${l.map(fraseDoPronto).join("\n")}`;
    }
  } catch (e) { console.error("o que ficou pronto", e); }
  return { resposta, demanda };
}

/** Manda (ou manda de novo) o e-mail do pedido ao Claude Code. Nunca lanca: o que falhar fica gravado e a vigia tenta outra vez. */
export async function enviarAviso(demandaId: string): Promise<boolean> {
  const erros: string[] = [];
  let ok = false, tentativas = 0;
  try {
    const [a] = await servico(`/rest/v1/pedidos_avisos?demanda_id=eq.${demandaId}&select=teste,email_tentativas,demanda:demandas(id,codigo,titulo,descricao,setor_id,prioridade)`);
    if (!a || a.teste) return false;
    tentativas = a.email_tentativas;
    const d = a.demanda, assunto = assuntoDoAviso(d), texto = textoDoAviso({ codigo: d.codigo, id: d.id, setor: d.setor_id, prioridade: d.prioridade, descricao: d.descricao });
    try {
      const b = await brevoPronta();
      if (!b) throw new Error("não está conectada");
      await enviarPelaBrevo(b, { id: crypto.randomUUID(), para: CAIXA_TECNOLOGIA, assunto, texto, tipo: "interna", responderPara: CAIXA_TECNOLOGIA, nome: NOME_REMETENTE });
      ok = true;
    } catch (e) { erros.push(`Brevo: ${(e as Error).message}`); }
    // segundo caminho: o Gmail da VOICE, quando a Brevo falha ou diz que mandou e o e-mail nao chega
    if (!ok || tentativas >= 1) {
      try { await chamarPonte("enviar", { para: CAIXA_TECNOLOGIA, assunto, corpo: texto, nome_remetente: NOME_REMETENTE }); ok = true; }
      catch (e) { erros.push(`Gmail: ${(e as Error).message}`); }
    }
  } catch (e) { erros.push((e as Error).message); }
  if (erros.length) console.error("aviso ao Claude Code", demandaId, erros.join(" | "));
  await mudar(`demanda_id=eq.${demandaId}`, { email_tentado_em: agoraIso(), email_tentativas: tentativas + 1, ...(ok ? { email_em: agoraIso() } : {}), email_erro: erros.join(" | ").slice(0, 300) || null }).catch((e) => console.error("aviso ao Claude Code", e));
  return ok;
}

/** O pedido ficou pronto (ou foi cancelado): grava e avisa quem pediu. sozinho = saiu depois sem ninguem mexer, nao precisa contar. */
export async function fecharPedido(demandaId: string, o: { resolucao: string | null; pronto: boolean; sozinho?: boolean }) {
  const [a] = await servico(`/rest/v1/pedidos_avisos?demanda_id=eq.${demandaId}&resolvido_em=is.null&select=pedido,autor,teste`);
  if (!a) return;
  const calado = !o.pronto || o.sozinho === true;
  await mudar(`demanda_id=eq.${demandaId}`, { resolvido_em: agoraIso(), resolucao: o.resolucao?.slice(0, 1500) ?? null, ...(calado ? { contado_em: agoraIso(), visto_em: agoraIso(), contado_a: ["*"] } : {}) });
  if (!calado && !a.teste) await avisarPessoa(a.autor, { titulo: "VEOS · ficou pronto", corpo: String(a.pedido).slice(0, 160), href: "#/hoje", tag: `pedido-${demandaId}` }).catch((e) => console.error("aviso de pronto", e));
}
/** Parou por falta de algo (um dado, uma lista, um OK): o motivo volta como recado, para o dono e para a IA que pode resolver. */
export const pedidoEsperando = (demandaId: string) => mudar(`demanda_id=eq.${demandaId}&resolvido_em=is.null`, { avisado_em: null });
export const reabrirPedido = (demandaId: string) => mudar(`demanda_id=eq.${demandaId}`, { resolvido_em: null, resolucao: null, contado_em: null, visto_em: null, contado_a: [] });

const COLUNAS = "demanda_id,tipo,origem,pedido,motivo,vezes,criado_em,email_em,email_chegou_em,email_erro,avisado_em,resolvido_em,resolucao,contado_em,visto_em,demanda:demandas(codigo,estado,bloqueio_motivo)";
/** Os pedidos de uma pessoa: o que ainda nao saiu e o que ficou pronto nos ultimos dias. */
export async function retornoDosPedidos(autor: string, { dias = 7 } = {}) {
  const desde = encodeURIComponent(new Date(Date.now() - dias * DIA).toISOString());
  const l: any[] = await servico(`/rest/v1/pedidos_avisos?autor=eq.${autor}&or=(resolvido_em.is.null,resolvido_em.gte.${desde})&select=${COLUNAS}&order=criado_em.desc&limit=100`);
  const item = (a: any) => ({ id: a.demanda_id, codigo: a.demanda?.codigo, pedido: pedidoLimpo(a.pedido), por: a.origem, em: a.criado_em, vezes: a.vezes, motivo: a.motivo, situacao: situacaoDoPedido(a), esperando: a.demanda?.estado === "bloqueada" || undefined, ...(a.resolvido_em ? { pronto_em: a.resolvido_em, o_que_foi_feito: a.resolucao, visto: Boolean(a.visto_em) } : {}) });
  // cancelado nao e novidade: so entra em "prontos" o que foi encerrado
  return { abertos: l.filter((a) => !a.resolvido_em).map(item), prontos: l.filter((a) => a.resolvido_em && a.demanda?.estado === "encerrada").map(item) };
}
export const pedidoVisto = (demandaId: string, autor: string) => mudar(`demanda_id=eq.${demandaId}&autor=eq.${autor}&resolvido_em=not.is.null`, { visto_em: agoraIso(), contado_em: agoraIso() });

/**
 * O que a pessoa ainda nao soube, em texto para a IA passar a ela, e o que ficou pronto e ESTA IA (quem) ainda nao sabe.
 * Marca como contado: o dono uma vez so; cada assistente uma vez. vence = o acesso usado vence logo.
 */
export async function recadoPendente(autor: string, vence: string | null = null, quem = "assistente conectado"): Promise<string> {
  const eu = quem.replace(/["\\{},]/g, "").slice(0, 60) || "assistente conectado", desde = encodeURIComponent(new Date(Date.now() - 14 * DIA).toISOString());
  const novas: any[] = await servico(`/rest/v1/pedidos_avisos?autor=eq.${autor}&resolvido_em=gte.${desde}&contado_a=not.ov.${encodeURIComponent(`{"${eu}","*"}`)}&select=demanda_id,pedido,resolucao,contado_a&order=resolvido_em&limit=5`)
    .catch((e) => { console.error("aviso ao assistente", e); return []; });
  const l: any[] = await servico(`/rest/v1/pedidos_avisos?autor=eq.${autor}&or=(and(resolvido_em.is.null,avisado_em.is.null),and(resolvido_em.not.is.null,contado_em.is.null,visto_em.is.null))&select=${COLUNAS}&order=criado_em&limit=12`);
  const prontos = l.filter((a) => a.resolvido_em).slice(0, 3), abertos = l.filter((a) => !a.resolvido_em).slice(0, 3), agora = agoraIso();
  if (prontos.length) await mudar(`demanda_id=in.(${prontos.map((a) => a.demanda_id).join(",")})`, { contado_em: agora });
  if (abertos.length) await mudar(`demanda_id=in.(${abertos.map((a) => a.demanda_id).join(",")})`, { avisado_em: agora });
  for (const a of novas) await mudar(`demanda_id=eq.${a.demanda_id}`, { contado_a: [...a.contado_a, eu] });
  return recadoAoDono({ prontos, abertos, vence, novas });
}

/** Encerra a demanda que se resolveu sem ninguem mexer (a IA conseguiu depois). */
async function saiuDepois(a: any, evidencia: string) {
  const [d] = await servico(`/rest/v1/demandas?id=eq.${a.demanda_id}&estado=in.(triagem,reaberta)`, { method: "PATCH", headers: { Prefer: "return=representation" }, body: JSON.stringify({ estado: "encerrada", evidencia, encerrado_em: agoraIso(), atualizado_em: agoraIso() }) });
  if (!d) return false; // alguem ja pegou: quem pegou encerra
  await servico("/rest/v1/demandas_historico", { method: "POST", ...min, body: JSON.stringify({ demanda_id: a.demanda_id, de_estado: "triagem", para_estado: "encerrada", usuario: a.autor, nota: evidencia }) });
  await fecharPedido(a.demanda_id, { resolucao: evidencia, pronto: true, sozinho: true });
  return true;
}

/** Aviso no aparelho da pessoa. Sem nenhum aparelho ligado, a IA conta na proxima conversa (recadoPendente) e a tela Hoje mostra. */
async function avisarQueNaoSaiu(demandaId: string, autor: string, pedido: string) {
  const n = await avisarPessoa(autor, { titulo: "VEOS · não saiu", corpo: `${pedido.slice(0, 110)}. O Claude Code já foi avisado.`, href: "#/hoje", tag: `pedido-${demandaId}` }).catch(() => 0);
  if (n) await mudar(`demanda_id=eq.${demandaId}`, { avisado_em: agoraIso() });
}

/** Espera antes de mandar o e-mail de novo: 10 min, 20, 40... ate 6 horas. */
const espera = (n: number) => Math.min(360, 10 * 2 ** Math.max(0, n - 1)) * MIN;

/** A conferencia de 5 em 5 minutos (sem IA e sem custo). */
export async function vigiarPedidos(agora = Date.now()) {
  const iso = (ms: number) => encodeURIComponent(new Date(agora - ms).toISOString()), testes = await idsTesteEstrito();
  // 0. pedido que entrou na fila por qualquer caminho e ficou sem aviso (ex.: o banco falhou na hora)
  const marcadas: any[] = await servico(`/rest/v1/demandas?titulo=like.${encodeURIComponent(`${MARCA}*`)}&estado=not.in.(encerrada,cancelada)&select=id,codigo,titulo,descricao,solicitante,avisos:pedidos_avisos(demanda_id)&order=criado_em.desc&limit=200`);
  let enviados = 0;
  for (const d of marcadas.filter((x) => (Array.isArray(x.avisos) ? !x.avisos.length : !x.avisos) && !testes.includes(x.solicitante))) if (await entrarNaFila(d, "IA")) enviados++;

  const [links, abertos, paradas]: any[][] = await Promise.all([
    servico(`/rest/v1/mcp_links?revogado_em=is.null&ultimo_uso=gte.${iso(30 * DIA)}&select=id,rotulo,criado_por,expira_em,ultimo_uso&limit=300`),
    servico(`/rest/v1/pedidos_avisos?resolvido_em=is.null&teste=is.false&select=demanda_id,chaves,tipo,pedido,autor,criado_em,email_em,email_chegou_em,email_tentado_em,email_tentativas,demanda:demandas(codigo,estado,evidencia)&order=criado_em&limit=200`),
    servico(`/rest/v1/perguntas_diretores?estado=eq.pendente&criada_em=lt.${iso(30 * MIN)}&criada_em=gt.${iso(3 * DIA)}&select=id,autor,pergunta,criada_em&limit=50`),
  ]);
  const meus = links.filter((l) => !testes.includes(l.criado_por)), porLink = new Map(meus.map((l) => [l.id, l])), hoje = meus.filter((l) => Date.parse(l.ultimo_uso) > agora - DIA);
  let registrados = 0, resolvidos = 0;

  // 1. conversas do Muse, do Claude e do ChatGPT que terminaram sem resolver
  const chamadas: any[] = hoje.length ? await servico(`/rest/v1/mcp_chamadas?link_id=in.(${hoje.map((l) => l.id).join(",")})&em=gte.${iso(DIA)}&select=id,em,link_id,ferramenta,ok,detalhe,pedido,vazio&order=id.desc&limit=1000`) : [];
  const depoisDe = (c: any) => chamadas.find((x) => x.link_id === c.link_id && x.id > c.id && !x.vazio && resolveu(x, c)); // saiu mais tarde, em outra conversa
  for (const x of pedidosSemSolucao(chamadas, { agora })) {
    if (depoisDe(x)) continue;
    const l = porLink.get(x.link_id), quem = quemPediu(l.rotulo);
    const r = await registrarPedido({ chave: `conector:${x.link_id}:${x.id}`, tipo: x.tipo, origem: quem, em: x.em, autor: l.criado_por, pedido: x.pedido ?? `${quem} parou em "${String(x.ferramenta).replace(/^veos_/, "").replace(/_/g, " ")}" sem resolver`, motivo: x.motivo });
    if (!r.novo) continue;
    registrados++;
    if (await enviarAviso(r.id)) enviados++;
    if (x.tipo !== "nao_achou") await avisarQueNaoSaiu(r.id, l.criado_por, x.pedido ?? `Um pedido pelo ${quem}`); // "não achei" fica na tela e na fila
  }
  // 2. pergunta a IA do painel que nenhum modelo respondeu em 30 minutos
  for (const q of paradas.filter((x) => !testes.includes(x.autor))) {
    const r = await registrarPedido({ chave: `painel:${q.id}`, tipo: "sem_resposta", origem: "IA do painel", autor: q.autor, pedido: q.pergunta, em: q.criada_em, motivo: "Nenhum modelo de IA respondeu em 30 minutos. O VEOS continua tentando; o Claude Code pode responder com veos_responder_pergunta." });
    if (!r.novo) continue;
    registrados++;
    if (await enviarAviso(r.id)) enviados++;
    await avisarQueNaoSaiu(r.id, q.autor, q.pergunta);
  }
  // 3. o que se resolveu sozinho: a IA respondeu depois, ou a mesma ferramenta deu certo mais tarde
  const semResposta = abertos.filter((a) => a.tipo === "sem_resposta").map((a) => ({ a, q: a.chaves.find((c: string) => c.startsWith("painel:"))?.slice(7) })).filter((x) => x.q);
  const respondidas: any[] = semResposta.length ? await servico(`/rest/v1/perguntas_diretores?id=in.(${semResposta.map((x) => x.q).join(",")})&estado=neq.pendente&select=id`) : [];
  const fechados = new Set<string>(), fechou = async (a: any, evidencia: string) => { if (await saiuDepois(a, evidencia)) { fechados.add(a.demanda_id); resolvidos++; } };
  for (const { a, q } of semResposta) if (respondidas.some((r) => r.id === q)) await fechou(a, "Respondida depois, na própria conversa.");
  for (const a of abertos.filter((x) => ["erro", "nao_achou", "pela_metade"].includes(x.tipo))) {
    const id = (a.chaves.find((c: string) => c.startsWith("conector:")) ?? "").split(":")[2], c = chamadas.find((x) => String(x.id) === id), depois = c && depoisDe(c);
    if (depois) await fechou(a, `Saiu depois, em ${quando(depois.em)}, na própria conversa.`);
  }
  // 4. encerrada ou cancelada por outro caminho: o dono fica sabendo do mesmo jeito
  for (const a of abertos.filter((x) => ["encerrada", "cancelada"].includes(x.demanda?.estado))) await fecharPedido(a.demanda_id, { resolucao: a.demanda.evidencia, pronto: a.demanda.estado === "encerrada" });
  // 5. o e-mail chegou mesmo em tecnologia@? Se nao, manda de novo
  const esperando = abertos.filter((a) => !a.email_chegou_em && !fechados.has(a.demanda_id) && !["encerrada", "cancelada"].includes(a.demanda?.estado));
  const parados: any[] = [];
  if (esperando.length) {
    const recebidos: any[] = await servico(`/rest/v1/correio_tecnologia?tipo=eq.aviso&teste=is.false&recebido_em=gte.${encodeURIComponent(esperando[0].criado_em)}&select=assunto,recebido_em&order=recebido_em&limit=500`);
    const chegou = new Map(recebidos.map((m) => [codigoDoAssunto(m.assunto), m.recebido_em]));
    for (const a of esperando) {
      const em = chegou.get(a.demanda.codigo);
      if (em) { await mudar(`demanda_id=eq.${a.demanda_id}`, { email_chegou_em: em, email_erro: null }); continue; }
      const ultimo = Date.parse(a.email_tentado_em ?? a.criado_em);
      if (agora - ultimo > (a.email_tentado_em ? espera(a.email_tentativas) : 2 * MIN) && await enviarAviso(a.demanda_id)) enviados++;
      if (agora - Date.parse(a.criado_em) > 60 * MIN) parados.push(a);
    }
  }
  // 6. o que precisa dele: acesso do assistente que vence e aviso que nao consegue sair
  const alvos = new Map<string, any>(), alerta = (chave: string, severidade: string, setor: string, titulo: string, mensagem: string) =>
    alvos.set(chave, { chave, setor, sentinela: chave.split(":")[0], severidade, titulo, mensagem, fonte: "Conferência dos pedidos feitos às IAs", notificar: [], rascunhos: [], tarefas: [] });
  for (const l of meus) {
    const falta = Date.parse(l.expira_em) - agora, quem = quemPediu(l.rotulo);
    if (falta > 10 * DIA || falta < -7 * DIA) continue;
    alerta(`PED_ACESSO:${l.id}`, falta <= 4 * DIA ? "ALTO" : "MEDIO", "direcao", `O acesso do ${quem} ao VEOS ${falta > 0 ? "vence" : "venceu"} em ${quando(l.expira_em)}`,
      `${falta > 0 ? "Depois disso" : "Desde então"} o ${quem} não consegue ler nem gravar nada no VEOS. Em Integrações, toque em "Tirar a validade" no link dele.`);
  }
  if (parados.length) alerta("PED_AVISO", "ALTO", "tecnologia", "O aviso ao Claude Code não está chegando", `${parados.length} pedido(s) na fila sem o e-mail em tecnologia@: ${parados.slice(0, 5).map((a) => pedidoLimpo(a.pedido).slice(0, 80)).join("; ")}. O VEOS continua tentando. Se demorar, peça ao Claude Code para olhar a fila.`);
  const alertas = await sincronizarAlertas("PED_", alvos, agora);
  return { conversas: hoje.length, registrados, enviados, resolvidos, esperando: esperando.length, alertas: alertas.ativos };
}
