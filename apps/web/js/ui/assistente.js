// ASSISTENTE VEOS: um so cerebro para a tela inicial, o modo voz (ui/modo_voz.js) e a conversa que abre pela doca, a
// barra que acompanha todas as telas com o nucleo no centro.
//   - Voce fala ou digita. Pedido de tela ("abrir o radar") o VEOS abre na hora; o resto vai ao
//     diretor certo (CFO, CSO, CMO...) pelo MOTOR DE IA do servidor, na mesma conversa por diretor
//     (o motor le as trocas anteriores). Resposta = opiniao do diretor, rotulada; nunca decisao.
//   - Avisos: alertas ALTO/CRITICO novos do Radar entram no chat como mensagem do VEOS (selo no botao).
//   - Voz: fala a resposta com a voz pt-BR mais humana do aparelho (no Edge: Thalita, Francisca, Antonio "Natural"),
//     no tom natural dela, frase por frase. A escolha antiga (chave "nomevoz") foi trocada por "nomevoz2" em 22/12/2026
//     para que todos passem a ouvir a voz natural; quem quiser outra escolhe de novo na tela IA VEOS.
//   - Pedido para FAZER ("ache 3 arquitetos e mande nossa apresentacao", "abra um chamado", "cadastre o lead"): o
//     diretor executa com as ferramentas do VEOS (cadastra, cria tarefa, pesquisa, prepara e-mails). Os e-mails
//     preparados aparecem como cartoes com "Enviar": quem envia e a pessoa (clique ou "confirmo"/"pode enviar").
// Estado guardado no aparelho (localStorage): mensagens recentes, conversas por diretor e preferencias.
import { api } from "../data/api.js";
import { CATALOGO } from "../data/catalogo.js";
import { sugestoesDaTela } from "../data/sugestoes.js";
import { hojeSP } from "../domain/dia.js";
import { confirmacaoDeEnvio, interpretar } from "../domain/comandos.js";
import { blocosDaResposta } from "../domain/conversa.js";
import { avisosNovos } from "../domain/avisos.js";
import { comNumero } from "../domain/format.js";
import { ajusteDaVoz, dividirEmFrases, melhorVoz, ordenarVozes, textoParaFala } from "../domain/voz.js";
import { clear, h } from "./dom.js";
import { icone } from "./icones.js";
import { temVoz } from "./microfone.js";
import { montarNucleo } from "./nucleo.js";
import { voltarFecha } from "./voltar.js";

const K = { msgs: "veos.assistente.msgs", conversas: "veos.assistente.conversas", vistos: "veos.assistente.vistos", voz: "veos.assistente.voz", nomeVoz: "veos.assistente.nomevoz2", naoLidas: "veos.assistente.naolidas" };
const ler = (k, p) => { try { return JSON.parse(localStorage.getItem(k) ?? "null") ?? p; } catch { return p; } };
const gravar = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* sem armazenamento */ } };
const SETOR_DA_SIGLA = Object.fromEntries(CATALOGO.map((s) => [s.sigla, s.id]));
const SIGLA = Object.fromEntries(CATALOGO.map((s) => [s.id, s.sigla]));
const NOME = Object.fromEntries(CATALOGO.map((s) => [s.id, s.diretor.nome]));

// ---------------------------------------------------------------- estado compartilhado
const ouvintes = new Set();
let eu = null;
let msgs = ler(K.msgs, []);
let pensando = null; // { setor, desde }
let naoLidas = ler(K.naoLidas, 0);
const avisar = () => { gravar(K.msgs, msgs.slice(-60)); gravar(K.naoLidas, naoLidas); for (const f of ouvintes) f(); };
let abrindoAte = 0; // pediu uma tela: a frase "Abrindo..." termina ja na tela nova
export const estado = () => ({ msgs, pensando, naoLidas, voz: ler(K.voz, true), abrindoTela: Date.now() < abrindoAte });
export function assinar(f) { ouvintes.add(f); return () => ouvintes.delete(f); }
export function marcarLidas() { if (naoLidas) { naoLidas = 0; avisar(); } }
export function limparConversa() { msgs = []; gravar(K.conversas, {}); avisar(); }
// alguem esta com a conversa na tela? Resposta que chega com tudo fechado vira aviso na doca
let vendo = 0;
export function estouVendo() { vendo += 1; let vale = true; return () => { if (vale) { vale = false; vendo -= 1; } }; }
function adicionar(m, contaNaoLida = false) { msgs.push({ id: crypto.randomUUID(), em: new Date().toISOString(), ...m }); if (contaNaoLida) naoLidas += 1; avisar(); }

// ---------------------------------------------------------------- voz (a mais humana do aparelho; regras em domain/voz.js)
export const vozLigada = () => ler(K.voz, true);
export function ligarVoz(v) { gravar(K.voz, Boolean(v)); if (!v && "speechSynthesis" in window) speechSynthesis.cancel(); avisar(); }
/** Vozes em português do aparelho, da mais humana para a menos. */
export function vozesDisponiveis() {
  if (!("speechSynthesis" in window)) return [];
  return ordenarVozes(speechSynthesis.getVoices());
}
/** Voz escolhida pela pessoa (se ainda existir no aparelho) ou a mais humana. */
export function escolherVoz(lista = vozesDisponiveis(), preferida = ler(K.nomeVoz, null)) {
  return melhorVoz(lista, preferida);
}
export function definirVoz(nome) { gravar(K.nomeVoz, nome); }
// quem desenha a fala (nucleo da tela inicial, da doca e do modo voz) assina aqui: { falando, palavra }
const ouvintesFala = new Set();
let falando = false;
export function assinarFala(f) { ouvintesFala.add(f); return () => ouvintesFala.delete(f); }
const avisarFala = (v, palavra = false) => { falando = v; for (const f of ouvintesFala) f({ falando: v, palavra }); };
export function pararFala() { if ("speechSynthesis" in window) speechSynthesis.cancel(); if (falando) avisarFala(false); }
/** Trecho falado: so o essencial (resumo), sem avisos tecnicos, ate ~420 caracteres. */
export function trechoParaFalar(texto) {
  const b = blocosDaResposta(texto).filter((x) => ["paragrafo", "lista"].includes(x.tipo));
  const t = b.map((x) => (x.tipo === "lista" ? x.itens.slice(0, 3).join(". ") : x.texto)).join(" ").replace(/\s+/g, " ").trim();
  if (t.length <= 420) return t;
  const corte = t.slice(0, 420);
  return `${corte.slice(0, Math.max(corte.lastIndexOf(". "), 200) + 1)} O restante está na tela.`;
}
/** Fala frase por frase (soa mais natural e a voz online do Chrome nao para no meio). `forcar` = amostra, mesmo com a voz desligada. */
export function falar(texto, { forcar = false, voz: nomeVoz = null } = {}) {
  if ((!forcar && !vozLigada()) || !("speechSynthesis" in window) || !texto) return;
  speechSynthesis.cancel();
  const lista = vozesDisponiveis();
  const voz = nomeVoz ? melhorVoz(lista, nomeVoz) : escolherVoz(lista);
  const { rate, pitch } = ajusteDaVoz(voz);
  const frases = dividirEmFrases(textoParaFala(comNumero(String(texto)))); // a voz diz o mesmo que a tela: "3 pedidos"
  frases.forEach((f, i) => {
    const u = new SpeechSynthesisUtterance(f);
    if (voz) u.voice = voz;
    u.lang = voz?.lang ?? "pt-BR";
    u.rate = rate;
    u.pitch = pitch;
    if (i === 0) u.onstart = () => avisarFala(true);
    u.onboundary = () => avisarFala(true, true); // vozes do aparelho avisam cada palavra
    if (i === frases.length - 1) u.onend = () => avisarFala(false);
    u.onerror = () => avisarFala(false);
    speechSynthesis.speak(u);
  });
}
if ("speechSynthesis" in window) speechSynthesis.addEventListener?.("voiceschanged", () => avisar());

// ---------------------------------------------------------------- conversa com os diretores
const tratamento = () => (eu?.nome ? String(eu.nome).split(" ")[0] : "");
async function aguardarResposta(id, setor) {
  const limite = Date.now() + 3.5 * 60_000;
  while (Date.now() < limite) {
    await new Promise((r) => setTimeout(r, 4000));
    try {
      const { perguntas } = await api.perguntasDiretores({ setor });
      const p = perguntas.find((x) => x.id === id);
      if (p?.respostas?.length) return { ok: true, resposta: p.respostas.at(-1) };
      if (p && p.estado === "pendente" && !p.ia_analisando && p.ia_erro) return { ok: false, erro: p.ia_erro, id };
      if (p?.estado === "cancelada") return { ok: false, erro: "a mensagem foi cancelada" };
    } catch { /* rede: tenta de novo */ }
  }
  return { ok: false, erro: "o diretor ainda está pensando; a resposta vai aparecer em Perguntar aos diretores", id };
}

// ---------------------------------------------------------------- e-mails preparados pela IA (cartoes com "Enviar")
let situacaoEmail = null; // { conectado (Gmail), envio: {via, nome, pelo, conta} | null, ... } (cache de 5 min)
async function situacaoDoEmail(forcar = false) {
  if (!forcar && situacaoEmail && Date.now() - situacaoEmail.em < 5 * 60_000) return situacaoEmail.v;
  try { situacaoEmail = { em: Date.now(), v: await api.emailSituacao() }; } catch { situacaoEmail = { em: Date.now(), v: { conectado: false, envio: null } }; }
  return situacaoEmail.v;
}
// cartoes antigos (guardados no aparelho) tinham so "gmail: true/false"
const envioDoCartao = (m) => m?.envio ?? (m?.gmail ? { via: "gmail", nome: "Gmail", pelo: "pelo Gmail" } : null);
const pendentes = (m) => (m?.itens ?? []).filter((i) => i.estado === "rascunho" && i.para);
function ultimaComPendentes() {
  for (let i = msgs.length - 1; i >= 0; i--) if (msgs[i].de === "acoes" && pendentes(msgs[i]).length) return msgs[i];
  return null;
}
function mudarItem(msgId, itemId, mudanca) {
  const m = msgs.find((x) => x.id === msgId);
  const it = m?.itens?.find((x) => x.id === itemId);
  if (it) Object.assign(it, mudanca);
  avisar();
}
export async function enviarItem(msgId, itemId, confirmacao = "tela") {
  const m = msgs.find((x) => x.id === msgId);
  const it = m?.itens?.find((x) => x.id === itemId);
  if (!it || it.estado !== "rascunho") return false;
  mudarItem(msgId, itemId, { estado: "enviando", erro: null });
  try {
    await api.mensagemEnviar(itemId, confirmacao);
    mudarItem(msgId, itemId, { estado: "enviada", em: new Date().toISOString() });
    return true;
  } catch (e) {
    mudarItem(msgId, itemId, { estado: /já está enviada/.test(e.message) ? "enviada" : "rascunho", erro: e.message });
    return false;
  }
}
export async function enviarTodos(msgId, confirmacao = "lote") {
  const m = msgs.find((x) => x.id === msgId);
  let ok = 0, falha = 0;
  for (const it of pendentes(m)) (await enviarItem(msgId, it.id, confirmacao)) ? ok++ : falha++;
  return { ok, falha };
}
export async function descartarItem(msgId, itemId) {
  try {
    await api.mensagemMarcar(itemId, "descartada", { motivo: "descartado no chat da IA" });
    mudarItem(msgId, itemId, { estado: "descartada" });
  } catch (e) { mudarItem(msgId, itemId, { erro: e.message }); }
}
/** Rascunhos de e-mail que a IA preparou nesta pergunta (origem ia:<id>). */
async function rascunhosDaPergunta(perguntaId) {
  try {
    const { mensagens } = await api.mensagens("rascunho", { origem: `ia:${perguntaId}` });
    return mensagens.filter((x) => x.canal === "email").map((x) => ({ id: x.id, para: x.destinatario ?? "", assunto: x.assunto ?? "", corpo: x.corpo ?? "", tipo: x.tipo ?? "avulsa", estado: "rascunho",
      produtos: Array.isArray(x.produtos) ? x.produtos.map((p) => p.titulo || p.codigo).slice(0, 3) : [] }));
  } catch { return []; }
}

/** Envia o que a pessoa falou/digitou. Devolve quando a resposta chega (ou falha). */
export async function enviar(texto) {
  const t = String(texto ?? "").trim();
  if (!t || pensando) return;
  adicionar({ de: "eu", texto: t });
  // "confirmo" / "pode enviar" com e-mails preparados na tela: envia todos (a confirmacao e da pessoa)
  const comPendentes = confirmacaoDeEnvio(t) ? ultimaComPendentes() : null;
  if (comPendentes) {
    const st = await situacaoDoEmail(true);
    if (!st.envio) { adicionar({ de: "veos", texto: "O VEOS ainda não tem por onde enviar e-mail. Conecte a Brevo ou o Gmail em Integrações (uns 5 minutos) ou abra cada e-mail no seu programa de e-mail pelo botão do cartão.", href: "#/integracoes" }); return; }
    const n = pendentes(comPendentes).length;
    pensando = { setor: comPendentes.setor ?? "direcao", desde: Date.now(), envio: true, pelo: st.envio.pelo };
    avisar();
    try {
      const r = await enviarTodos(comPendentes.id, "voz");
      const fala = r.falha ? `Enviei ${r.ok} de ${n} e-mails ${st.envio.pelo}. ${r.falha} não saiu: veja o motivo no cartão.` : `Pronto${tratamento() ? `, ${tratamento()}` : ""}. Enviei ${r.ok} e-mail${r.ok === 1 ? "" : "s"} ${st.envio.pelo}. ${st.conectado ? "Aviso quando alguém responder." : "As respostas chegam no seu Gmail."}`;
      adicionar({ de: "veos", texto: fala });
      falar(fala);
    } finally { pensando = null; avisar(); }
    return;
  }
  const r = interpretar(t);
  if (r.rota) {
    const fala = `Certo${tratamento() ? `, ${tratamento()}` : ""}. ${r.fala}`;
    abrindoAte = Date.now() + 4000;
    adicionar({ de: "veos", texto: fala });
    falar(fala);
    // pediu a tela em que ja esta: abre de novo (e o modo voz se recolhe)
    setTimeout(() => { if (location.hash === r.rota) dispatchEvent(new Event("hashchange")); else location.hash = r.rota; }, 700);
    return;
  }
  const setor = r.diretor ? SETOR_DA_SIGLA[r.diretor.sigla] ?? "direcao" : "direcao";
  const conversas = ler(K.conversas, {});
  pensando = { setor, desde: Date.now(), acao: Boolean(r.acao) };
  avisar();
  try {
    let res;
    try {
      res = await api.perguntarDiretor(conversas[setor] ? { conversa_id: conversas[setor], pergunta: t } : { setor_id: setor, pergunta: t });
    } catch (e) {
      if (conversas[setor] && (e.status === 404 || e.status === 403)) res = await api.perguntarDiretor({ setor_id: setor, pergunta: t });
      else throw e;
    }
    conversas[setor] = res.conversa_id ?? res.id;
    // a resposta desta pergunta aparece aqui mesmo: nao repetir como aviso depois
    gravar(K.vistos, [...ler(K.vistos, []), `p:${res.id}`].slice(-500));
    gravar(K.conversas, conversas);
    if (res.ia !== "analisando") {
      adicionar({ de: "veos", texto: "Sem motor de IA ligado no servidor agora: a pergunta ficou na fila do Claude Code e a resposta aparece em Perguntar aos diretores.", href: "#/diretores" });
      return;
    }
    const fim = await aguardarResposta(res.id, setor);
    if (fim.ok) {
      adicionar({ de: "diretor", setor, texto: fim.resposta.resposta, motor: fim.resposta.motor, conversa: conversas[setor], acao: Boolean(r.acao) }, !vendo);
      // e-mails que o diretor preparou nesta resposta: cartoes com "Enviar" (a pessoa confirma)
      const itens = await rascunhosDaPergunta(res.id);
      if (itens.length) {
        const st = await situacaoDoEmail(true);
        adicionar({ de: "acoes", setor, pergunta: res.id, itens, envio: st.envio ?? null }, !vendo);
        falar(`${trechoParaFalar(fim.resposta.resposta)} Preparei ${itens.length} e-mail${itens.length === 1 ? "" : "s"}. ${st.envio ? `Diga confirmo para enviar ${st.envio.pelo}, ou toque em Enviar.` : "Para eu enviar, conecte a Brevo ou o Gmail em Integrações."}`);
      } else falar(trechoParaFalar(fim.resposta.resposta));
    } else {
      adicionar({ de: "veos", texto: `Não consegui responder agora: ${fim.erro}.`, href: `#/diretores?conversa=${conversas[setor]}` });
    }
  } catch (e) {
    adicionar({ de: "veos", texto: e.status === 409 ? "Ainda estou respondendo a mensagem anterior. Aguarde um instante." : `Não consegui enviar: ${e.message}` });
  } finally {
    pensando = null;
    avisar();
  }
}

// ---------------------------------------------------------------- avisos do Radar no chat
let timerAvisos = null;
async function conferirAvisos(primeira) {
  try {
    const [{ alertas, tarefas }, resp] = await Promise.all([api.radar(), api.perguntasDiretores({ estado: "respondida", limite: 15 }).catch(() => ({ perguntas: [] }))]);
    const vistos = new Set(ler(K.vistos, []));
    const hoje = hojeSP();
    const todos = avisosNovos({ alertas, tarefas, perguntas: resp.perguntas, hoje, euId: eu?.user_id ?? null });
    const novos = todos.filter((a) => !vistos.has(a.chave));
    for (const a of todos) vistos.add(a.chave);
    gravar(K.vistos, [...vistos].slice(-500));
    if (primeira && msgs.length) return; // primeira abertura com historico: so marca
    for (const a of novos.slice(0, primeira ? 3 : 5)) adicionar({ de: "aviso", setor: a.setor_id, texto: a.texto, href: a.href }, true);
  } catch { /* sem rede: proximo ciclo */ }
}

// ---------------------------------------------------------------- mensagens (DOM)
function textoFormatado(texto) {
  return h("div", { class: "as-texto" }, blocosDaResposta(texto).map((b) => {
    if (b.tipo === "titulo") return h("h4", null, b.texto);
    if (b.tipo === "lista") return h("ul", null, b.itens.map((i) => h("li", null, i)));
    if (b.tipo === "aviso") return h("p", { class: "cv-aviso" }, b.texto);
    if (b.tipo === "conferencia") return h("p", { class: "cv-conferencia" }, b.texto);
    if (b.tipo === "base") return h("p", { class: "cv-base" }, b.texto);
    return h("p", null, b.texto);
  }));
}
const mailto = (i) => `mailto:${encodeURIComponent(i.para ?? "")}?subject=${encodeURIComponent(i.assunto ?? "")}&body=${encodeURIComponent(i.corpo ?? "")}`;
function cartoesDeEmail(m) {
  const vivos = (m.itens ?? []).filter((i) => i.estado !== "descartada");
  const abertos = pendentes(m);
  const envio = envioDoCartao(m);
  const todos = abertos.length > 1 && envio ? h("button", { class: "btn btn-primary btn-mini", type: "button", onclick: async (e) => { e.currentTarget.disabled = true; const r = await enviarTodos(m.id, "lote"); if (r.falha) adicionar({ de: "veos", texto: `${r.ok} enviado(s); ${r.falha} com problema (veja o cartão).` }); } }, `Enviar os ${abertos.length} ${envio.pelo}`) : null;
  return h("div", { class: "as-acoes-lista" },
    h("div", { class: "as-acoes-topo" }, h("strong", null, `${vivos.length} e-mail${vivos.length === 1 ? "" : "s"} preparado${vivos.length === 1 ? "" : "s"}`),
      h("small", null, envio ? `Confira e envie (${envio.pelo}). Diga “confirmo” para enviar todos.` : "E-mail do VEOS não conectado: abra no seu e-mail ou conecte a Brevo ou o Gmail em Integrações."), todos),
    vivos.map((i) => {
      const corpo = h("pre", { class: "as-email-corpo", hidden: true }, i.corpo);
      const ver = h("button", { class: "btn btn-ghost btn-mini", type: "button", onclick: () => { corpo.hidden = !corpo.hidden; ver.textContent = corpo.hidden ? "Ver texto" : "Esconder"; } }, "Ver texto");
      const estadoTxt = i.estado === "enviada" ? "Enviado ✓" : i.estado === "enviando" ? "Enviando…" : null;
      const acoes = i.estado === "rascunho"
        ? [envio && i.para ? h("button", { class: `btn ${todos ? "btn-linha" : "btn-primary"} btn-mini`, type: "button", onclick: () => enviarItem(m.id, i.id, "tela") }, "Enviar") : null,
          !envio && i.para ? h("a", { class: "btn btn-ghost btn-mini", href: mailto(i) }, "Abrir no e-mail") : null,
          !i.para ? h("a", { class: "btn btn-ghost btn-mini", href: "#/mensagens" }, "Falta o destinatário: completar") : null,
          ver, h("button", { class: "btn btn-ghost btn-mini", type: "button", onclick: () => descartarItem(m.id, i.id) }, "Descartar")]
        : [ver];
      return h("div", { class: `as-email${i.estado === "enviada" ? " as-email-ok" : ""}` },
        h("div", { class: "as-email-cab" }, h("span", null, h("small", null, "Para "), h("strong", null, i.para || "—")), estadoTxt ? h("span", { class: "as-email-estado" }, estadoTxt) : null),
        h("div", { class: "as-email-assunto" }, i.assunto || "(sem assunto)"),
        h("p", { class: "as-email-trecho" }, String(i.corpo ?? "").replace(/\s+/g, " ").slice(0, 180) + (String(i.corpo ?? "").length > 180 ? "…" : "")),
        i.produtos?.length ? h("p", { class: "as-email-trecho" }, `Com foto no e-mail: ${i.produtos.join(", ")}`) : null,
        corpo, i.erro ? h("p", { class: "cv-aviso" }, i.erro) : null,
        h("div", { class: "row as-email-botoes" }, acoes));
    }),
    h("a", { class: "as-link", href: "#/mensagens" }, "Abrir a Caixa de saída"));
}

const orbe = () => h("span", { class: "as-avatar nucleo-mini", "aria-hidden": "true" });
const botaoPequeno = (nome, rotulo, fazer) => { const b = h("button", { class: "as-mini", type: "button", "aria-label": rotulo, title: rotulo }, icone(nome)); b.addEventListener("click", () => fazer(b)); return b; };
/** Copiar e ouvir uma resposta. */
const acoesDaResposta = (texto) => h("div", { class: "as-resposta-acoes" },
  botaoPequeno("copiar", "Copiar a resposta", async (b) => { try { await navigator.clipboard.writeText(texto); b.replaceChildren(icone("feito")); setTimeout(() => b.replaceChildren(icone("copiar")), 1600); } catch { b.title = "O navegador não deixou copiar"; } }),
  "speechSynthesis" in window ? botaoPequeno("som", "Ouvir a resposta", () => (falando ? pararFala() : falar(trechoParaFalar(texto), { forcar: true }))) : null);

/** "Pensando": o que esta acontecendo e, se demorar, ha quanto tempo (sem inventar progresso). */
export function textoPensando(p) {
  const s = Math.round((Date.now() - p.desde) / 1000), base = p.envio ? `Enviando ${p.pelo ?? "o e-mail"}` : p.acao ? "Fazendo" : "Pensando";
  return s < 6 ? `${base}…` : `${base} há ${s} s${s < 75 ? "" : " · está demorando mais que o normal"}`;
}
function linhaPensando(p) {
  const t = h("small", { class: "brilha" }, textoPensando(p));
  const relogio = setInterval(() => { if (!t.isConnected) return clearInterval(relogio); t.textContent = textoPensando(p); }, 1000);
  return h("div", { class: "as-msg as-ia" }, orbe(), h("div", { class: "as-corpo as-pensando" }, t));
}

const jaVistas = new WeakMap(); // so a mensagem nova entra com movimento
export function desenharMensagens(alvo, { desde = "", pensando: comLinha = true } = {}) {
  const st = estado(), antes = jaVistas.get(alvo), agora = new Set();
  const por = (id, el) => { agora.add(id); if (antes && !antes.has(id)) el.classList.add("nova"); alvo.append(el); };
  clear(alvo);
  for (const m of st.msgs) {
    if (desde && m.em < desde) continue;
    if (m.de === "eu") { por(m.id, h("div", { class: "as-msg as-eu" }, h("div", { class: "as-balao" }, m.texto))); continue; }
    if (m.de === "acoes") { por(m.id, h("div", { class: "as-msg as-ia as-msg-acoes" }, h("span", { class: "as-avatar", "aria-hidden": "true" }, icone("carta")), h("div", { class: "as-corpo" }, cartoesDeEmail(m)))); continue; }
    if (m.de === "aviso") { por(m.id, h("div", { class: "as-msg as-aviso" }, h("span", { class: "as-avatar as-avatar-aviso", "aria-hidden": "true" }, "!"), h("div", { class: "as-corpo" }, h("p", null, m.texto), m.href ? h("a", { href: m.href, class: "as-link" }, "Abrir") : null))); continue; }
    por(m.id, h("div", { class: `as-msg as-ia${m.de === "diretor" ? "" : " as-veos"}` }, orbe(),
      h("div", { class: "as-corpo" },
        m.de === "diretor" ? textoFormatado(m.texto) : h("p", null, m.texto),
        m.href ? h("a", { href: m.href, class: "as-link" }, "Abrir") : null,
        m.de === "diretor" ? acoesDaResposta(m.texto) : null)));
  }
  if (st.pensando && comLinha) por("pensando", linhaPensando(st.pensando));
  jaVistas.set(alvo, agora);
  alvo.scrollTop = alvo.scrollHeight;
}

// ---------------------------------------------------------------- entrada (texto; o microfone abre o modo voz)
/** Modo voz em tela cheia (carregado so quando usado). */
export const abrirVoz = () => import("./modo_voz.js").then((m) => m.abrirModoVoz()).catch(() => escrever());
/** Poe o cursor na caixa de texto que estiver na tela (inicio ou conversa da doca), com o texto pronto para ajustar. */
export function escrever(texto = "") { dispatchEvent(new CustomEvent("veos:escrever", { detail: texto })); }
/** Entrega um pedido ao VEOS e mostra a conversa (busca global). Com uma resposta a caminho, o texto espera na caixa. */
export function pedir(texto) { if (pensando) return escrever(texto); escrever(); enviar(texto); }
/** Tres pedidos prontos que combinam com a tela aberta (data/sugestoes.js). Tocar ja pede. */
export const botoesDeSugestao = (classe, fazer = enviar) => sugestoesDaTela(location.hash, document.getElementById("view-title")?.dataset.ficha)
  .map((t) => h("button", { class: classe, type: "button", onclick: () => fazer(t) }, t));

export function caixaDeEntrada({ grande = false, placeholder = "Fale ou escreva para o VEOS…" } = {}) {
  const campo = h("textarea", { class: `as-campo${grande ? " as-campo-g" : ""}`, rows: 1, placeholder, "aria-label": "Mensagem para o VEOS" });
  const mic = h("button", { class: "as-botao as-mic", type: "button", "aria-label": "Falar", disabled: !temVoz, title: temVoz ? "Falar (Ctrl + Espaço)" : "Este navegador não entende voz: escreva o pedido" }, icone("mic"));
  const env = h("button", { class: "as-botao as-enviar", type: "submit", "aria-label": "Enviar" }, icone("enviar"));
  const form = h("form", { class: `as-entrada${grande ? " as-entrada-g" : ""}` }, campo, h("div", { class: "as-acoes" }, mic, env));
  const ajustar = () => { campo.style.height = "auto"; campo.style.height = `${Math.min(campo.scrollHeight, 200)}px`; };
  campo.addEventListener("input", ajustar);
  campo.addEventListener("keydown", (e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); form.requestSubmit(); } });
  // com uma resposta a caminho o texto fica na caixa (antes ele sumia sem ser enviado)
  form.addEventListener("submit", (e) => { e.preventDefault(); if (estado().pensando) return; const t = campo.value; campo.value = ""; ajustar(); enviar(t); });
  mic.addEventListener("click", abrirVoz);
  const sync = () => { env.disabled = Boolean(estado().pensando); };
  assinar(sync); sync();
  return { form, campo };
}

// ---------------------------------------------------------------- doca: a barra que acompanha todas as telas, menos a inicial
const PARADA = 30 * 60_000; // conversa vazia ou parada ha mais tempo: mostra o que da para pedir nesta tela
let raizFlutuante = null;
export function iniciarAssistente(usuario) {
  eu = usuario;
  if (!raizFlutuante) montarFlutuante();
  clearInterval(timerAvisos);
  conferirAvisos(true);
  timerAvisos = setInterval(() => conferirAvisos(false), 2 * 60_000);
  arrumarDoca(location.hash.split("?")[0]);
}
/** Troca de tela (chamada junto com o resto da moldura): a tela inicial ja e a conversa, la a doca some. */
export function arrumarDoca(rota) {
  if (!raizFlutuante) return;
  raizFlutuante.hidden = !eu || !rota || rota === "#/ia";
  raizFlutuante.querySelector(".doca").classList.remove("mini");
  for (const a of raizFlutuante.querySelectorAll("a.doca-item")) if (a.getAttribute("href") === rota) a.setAttribute("aria-current", "page"); else a.removeAttribute("aria-current");
}
export function pararAssistente() { clearInterval(timerAvisos); eu = null; if (raizFlutuante) raizFlutuante.hidden = true; }

function montarFlutuante() {
  const lista = h("div", { class: "as-lista", "aria-live": "polite" });
  const { form, campo } = caixaDeEntrada({ placeholder: "Peça, pergunte ou abra uma tela…" });
  const fechar = h("button", { class: "as-botao", type: "button", "aria-label": "Fechar a conversa" }, icone("fechar"));
  const vozBtn = h("button", { class: "as-botao", type: "button", "aria-label": "Voz" }, icone("som"));
  const painel = h("section", { class: "as-painel", role: "dialog", tabindex: "-1", "aria-label": "Conversa com o VEOS" },
    h("header", { class: "as-topo" }, orbe(), h("strong", { class: "as-topo-texto" }, "VEOS"),
      h("a", { class: "as-botao", href: "#/ia", "aria-label": "Abrir em tela cheia", title: "Tela cheia" }, icone("expandir")), vozBtn, fechar),
    lista, h("footer", { class: "as-rodape" }, form));

  const selo = h("span", { class: "as-selo", hidden: true });
  const item = (tag, nome, rotulo, extra = {}, ...mais) => h(tag, { ...extra, class: `doca-item${extra.class ? ` ${extra.class}` : ""}` }, icone(nome), h("span", { class: "doca-rotulo" }, rotulo), mais);
  const botao = item("button", "conversa", "Conversa", { class: "as-flutuante", type: "button", "aria-expanded": "false" }, selo);
  const menu = item("button", "menu", "Menu", { type: "button" });
  const falarBtn = h("button", { class: "doca-nucleo", type: "button", "aria-label": temVoz ? "Falar com o VEOS" : "Escrever para o VEOS", title: temVoz ? "Falar com o VEOS (Ctrl + Espaço)" : "Escrever para o VEOS" });
  const doca = h("nav", { class: "doca", "aria-label": "Atalhos" },
    item("a", "inicio", "Início", { href: "#/ia" }), item("a", "hoje", "Hoje", { href: "#/hoje" }), falarBtn, botao, menu);
  raizFlutuante = h("div", { class: "as-raiz" }, painel, doca);
  document.body.append(raizFlutuante);
  const nucleo = montarNucleo(falarBtn, null, { raio: 0.7, orbitas: false, brilho: 0.75 });

  const desenharLista = () => {
    desenharMensagens(lista);
    const st = estado(), ultima = st.msgs.filter((m) => m.de !== "aviso").at(-1), vazia = !st.msgs.length;
    if (st.pensando || (ultima && Date.now() - Date.parse(ultima.em) < PARADA)) return;
    lista.append(h("div", { class: `as-sugestoes${vazia ? " so" : ""}` }, vazia ? orbe() : null, h("p", null, "Nesta tela você pode pedir"), botoesDeSugestao("as-sugestao")));
    lista.scrollTop = lista.scrollHeight;
  };
  let noFim = true; // o teclado do celular encolhe a lista: a ultima mensagem continua a vista
  lista.addEventListener("scroll", () => { noFim = lista.scrollHeight - lista.scrollTop - lista.clientHeight < 40; }, { passive: true });
  new ResizeObserver(() => { if (noFim) lista.scrollTop = lista.scrollHeight; }).observe(lista);
  let parar = null; // enquanto a conversa esta aberta, resposta nova nao conta como nao lida
  const abrir = (v, texto = null, escrever = false) => {
    raizFlutuante.classList.toggle("aberto", v);
    botao.setAttribute("aria-expanded", String(v));
    parar?.(); parar = v ? estouVendo() : null;
    if (!v) return;
    marcarLidas(); desenharLista();
    if (texto) { campo.value = texto; campo.dispatchEvent(new Event("input")); }
    // no celular o teclado cobriria a conversa: ele so abre para quem pediu para escrever
    setTimeout(() => (escrever || matchMedia("(pointer: fine)").matches ? campo : painel).focus({ preventScroll: true }), 50);
  };
  botao.addEventListener("click", () => abrir(!raizFlutuante.classList.contains("aberto")));
  voltarFecha(raizFlutuante, () => raizFlutuante.classList.contains("aberto"), () => abrir(false));
  fechar.addEventListener("click", () => { abrir(false); botao.focus(); });
  falarBtn.addEventListener("click", () => (temVoz ? abrirVoz() : abrir(true, null, true)));
  menu.addEventListener("click", () => document.getElementById("menu-toggle")?.click());
  vozBtn.addEventListener("click", () => ligarVoz(!vozLigada()));
  addEventListener("veos:escrever", (e) => { if (!raizFlutuante.hidden) abrir(true, e.detail, true); });
  document.addEventListener("keydown", (e) => { if (e.key === "Escape" && raizFlutuante.classList.contains("aberto")) { abrir(false); botao.focus(); } });
  lista.addEventListener("click", (e) => { if (e.target.closest("a")) abrir(false); });
  window.addEventListener("hashchange", () => abrir(false)); // mudou de tela (link ou pedido de tela): a conversa se recolhe

  // rolou para baixo lendo: a doca encolhe ate o nucleo; rolou para cima, passou o mouse ou usou o teclado: volta inteira
  let y = scrollY;
  addEventListener("scroll", () => { const d = scrollY - y; if (Math.abs(d) < 24) return; y = scrollY; doca.classList.toggle("mini", d > 0 && scrollY > 160); }, { passive: true });
  doca.addEventListener("focusin", () => doca.classList.remove("mini"));

  const desenharNucleo = () => { const st = estado(); nucleo.estado(falando ? "falando" : st.pensando ? "pensando" : "repouso"); };
  assinarFala(desenharNucleo);
  assinar(() => {
    const st = estado();
    selo.hidden = !st.naoLidas; selo.textContent = String(Math.min(st.naoLidas, 99));
    botao.setAttribute("aria-label", st.naoLidas ? `Conversa com o VEOS, ${st.naoLidas} sem ler` : "Conversa com o VEOS");
    vozBtn.classList.toggle("desligado", !st.voz); vozBtn.title = st.voz ? "Voz ligada (toque para desligar)" : "Voz desligada (toque para ligar)";
    if (raizFlutuante.classList.contains("aberto")) { marcarLidas(); desenharLista(); }
    desenharNucleo();
  });
  avisar();
}
