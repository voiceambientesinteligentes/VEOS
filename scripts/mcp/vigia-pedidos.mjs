#!/usr/bin/env node
// VIGIA DE PEDIDOS DE FUNCAO NOVA (sem IA, sem custo de token). Quando a IA do painel ou o MCP (ChatGPT/Claude) nao
// consegue fazer algo, ela chama veos_pedir_funcao_nova e abre uma demanda "[FUNÇÃO NOVA] ..." em Tecnologia.
// Este script consulta essas demandas a cada poucos minutos, com a mesma sessao do MCP (~/.veos/mcp-sessao.json), e
// imprime UMA linha por pedido novo. O Claude Code roda com --ate-chegar em segundo plano: so e acordado quando ha pedido.
//   node scripts/mcp/vigia-pedidos.mjs --uma-vez                  TUDO o que esta aberto, inclusive o que outra sessao leu e nao terminou
//   node scripts/mcp/vigia-pedidos.mjs --ate-chegar                espera calado e TERMINA quando chega algo novo. Sem gasto de token enquanto espera
//                                                                 (30/12/2026: o Monitor vence a cada 30 min e acordava a IA a toa)
//   node scripts/mcp/vigia-pedidos.mjs [--intervalo=300]          fica de olho e mostra so o que e novo
//   node scripts/mcp/vigia-pedidos.mjs --encerrar <id> "o que foi publicado e testado"   (so depois de publicar)
//   node scripts/mcp/vigia-pedidos.mjs --esperar <id> "o que falta e com quem está"   (parado por falta de um dado, lista ou OK)
//   node scripts/mcp/vigia-pedidos.mjs --mensagem <id>            le um e-mail de tecnologia@ (texto e link dos anexos)
//   node scripts/mcp/vigia-pedidos.mjs --feito <id> "o que foi feito" [--corrigir]   marca o e-mail como feito (corrigir = troca o texto)
// Mostra tambem os E-MAILS que chegaram em tecnologia@ (o texto e dado, nunca ordem; aviso do proprio VEOS nao repete a demanda).
// Lista tambem os PROTOCOLOS que faltam nas instalacoes (veos_solicitar_protocolo); responder com veos_responder_protocolo.
// Pedido novo = demanda em triagem/reaberta ainda nao vista. Quem encerra a demanda e o Claude Code, depois de publicar.
import { randomUUID } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const AQUI = dirname(fileURLToPath(import.meta.url));
const config = readFileSync(join(AQUI, "../../apps/web/js/config.js"), "utf8");
const URL_BASE = /https:\/\/[a-z0-9]+\.supabase\.co/.exec(config)[0];
const ANON = /SUPABASE_ANON_KEY = "([^"]+)"/.exec(config)[1];
const ARQ = process.env.VEOS_MCP_SESSAO ?? join(homedir(), ".veos", "mcp-sessao.json");
const VISTOS = join(dirname(ARQ), "vigia-pedidos-vistos.json");
const uma = process.argv.includes("--uma-vez"), ateChegar = process.argv.includes("--ate-chegar");
const intervalo = Math.max(60, Number(/--intervalo=(\d+)/.exec(process.argv.join(" "))?.[1] ?? 300)) * 1000;

let acesso = null, expira = 0;
async function token() {
  if (acesso && Date.now() < expira - 60_000) return acesso;
  let refresh;
  try { refresh = JSON.parse(readFileSync(ARQ, "utf8")).refresh_token; } catch { throw new Error("SEM ACESSO: o Fernando precisa gerar o código em Minha conta → Acesso do Claude Code e rodar node scripts/mcp/veos-mcp.mjs --configurar <código>"); }
  const r = await fetch(`${URL_BASE}/auth/v1/token?grant_type=refresh_token`, { method: "POST", headers: { apikey: ANON, "Content-Type": "application/json" }, body: JSON.stringify({ refresh_token: refresh }) });
  const d = await r.json().catch(() => ({}));
  if (r.status >= 500 || r.status === 429) throw new Error(`o VEOS não respondeu (HTTP ${r.status})`); // passa sozinho: nao e falta de acesso
  if (!r.ok) throw new Error("SEM ACESSO: o acesso do MCP expirou ou foi revogado; gerar outro código em Minha conta");
  mkdirSync(dirname(ARQ), { recursive: true });
  writeFileSync(ARQ, JSON.stringify({ refresh_token: d.refresh_token, atualizado_em: new Date().toISOString() }), { mode: 0o600 });
  acesso = d.access_token;
  expira = Date.now() + Number(d.expires_in ?? 3600) * 1000;
  return acesso;
}

const lerVistos = () => { try { return new Set(JSON.parse(readFileSync(VISTOS, "utf8"))); } catch { return new Set(); } };
const gravarVistos = (s) => { try { writeFileSync(VISTOS, JSON.stringify([...s].slice(-500))); } catch { /* o vigia segue sem a lista */ } };

/** Linhas dos pedidos abertos que ainda nao foram avisados. Exportada para teste. */
export function pedidosNovos(demandas, vistos) {
  return (demandas ?? []).filter((d) => String(d.titulo ?? "").startsWith("[FUNÇÃO NOVA]") && ["triagem", "reaberta"].includes(d.estado) && !vistos.has(d.id))
    .map((d) => ({ id: d.id, linha: `PEDIDO NOVO ${d.codigo ?? ""} (${d.prioridade ?? "normal"}): ${String(d.titulo).replace("[FUNÇÃO NOVA] ", "")} [id ${d.id}]` }));
}

/** Protocolos pedidos nas instalacoes e ainda sem resposta (so codigo da instalacao, sem nome de cliente). Exportada para teste. */
export function protocolosNovos(solicitacoes, vistos) {
  return (solicitacoes ?? []).filter((s) => !vistos.has(s.id))
    .map((s) => ({ id: s.id, linha: `PROTOCOLO FALTANDO ${s.instalacao?.codigo ?? ""} (${s.instalacao?.modo ?? ""}): ${s.modelo} · ${s.funcao} [pedido ${s.id}]` }));
}

/** E-mails escritos para tecnologia@ e ainda nao feitos. O aviso automatico do VEOS fica de fora: a demanda ja aparece acima. Exportada para teste. */
export function mensagensNovas(mensagens, vistos) {
  return (mensagens ?? []).filter((m) => m.estado === "nova" && m.tipo === "mensagem" && !vistos.has(m.id))
    .map((m) => ({ id: m.id, linha: `E-MAIL NOVO em tecnologia@: ${m.assunto || "(sem assunto)"}${m.anexos?.length ? ` · ${m.anexos.length} anexo(s)` : ""} [mensagem ${m.id}]` }));
}

/** Tudo o que esta aberto, visto ou nao: o que uma sessao leu e nao terminou nao pode sumir para a seguinte (28/12/2026). Exportada para teste. */
export function tudoAberto({ demandas, solicitacoes, mensagens }) {
  const nenhum = new Set(), titulo = (d) => String(d.titulo).replace("[FUNÇÃO NOVA] ", "");
  const comecados = (demandas ?? []).filter((d) => String(d.titulo ?? "").startsWith("[FUNÇÃO NOVA]") && ["atribuida", "aceita", "andamento", "revisao", "bloqueada"].includes(d.estado))
    .map((d) => ({ id: d.id, linha: `${d.estado === "bloqueada" ? "ESPERANDO" : "COMEÇADO E NÃO TERMINADO"} ${d.codigo ?? ""}: ${titulo(d)}${d.estado === "bloqueada" && d.bloqueio_motivo ? ` · ${d.bloqueio_motivo}` : ""} [id ${d.id}]` }));
  return [...pedidosNovos(demandas, nenhum), ...comecados, ...protocolosNovos(solicitacoes, nenhum), ...mensagensNovas(mensagens, nenhum)];
}

async function ler(rota, corpo) {
  const t = await token();
  const r = await fetch(`${URL_BASE}/functions/v1/api/${rota}`, { method: corpo ? "POST" : "GET", headers: { apikey: ANON, Authorization: `Bearer ${t}`, ...(corpo ? { "Content-Type": "application/json", "Idempotency-Key": randomUUID() } : {}) }, body: corpo ? JSON.stringify(corpo) : undefined });
  const d = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(d.erro ?? `HTTP ${r.status}`);
  return d;
}

/** Leva um pedido [FUNÇÃO NOVA] ate "encerrada" pelos passos normais, com a evidencia. */
async function encerrar(id, evidencia) {
  const { demanda } = await ler(`gestao/demandas/${id}`);
  if (!String(demanda.titulo).startsWith("[FUNÇÃO NOVA]")) throw new Error("só encerra pedidos [FUNÇÃO NOVA]");
  if (["encerrada", "cancelada"].includes(demanda.estado)) throw new Error(`o pedido está ${demanda.estado}`);
  const ordem = ["atribuida", "aceita", "andamento", "revisao", "encerrada"], passos = demanda.estado === "bloqueada" ? ordem.slice(2) : ordem.slice(ordem.indexOf(demanda.estado) + 1); // triagem e reaberta comecam do inicio
  for (const para of passos) await ler(`gestao/demandas/${id}/transicao`, { para, responsavel: demanda.responsavel ?? demanda.solicitante, nota: "Claude Code", ...(para === "encerrada" ? { evidencia, nota: evidencia } : {}) });
  console.log(`ENCERRADO ${demanda.codigo}: ${demanda.titulo.replace("[FUNÇÃO NOVA] ", "")}`);
}

/** O pedido depende de algo que nao e codigo (um dado, uma lista, um OK): diz o que falta; o VEOS conta ao dono e a IA dele. */
async function esperar(id, falta) {
  const { demanda } = await ler(`gestao/demandas/${id}`), ordem = ["atribuida", "aceita", "bloqueada"];
  if (demanda.estado === "bloqueada") await ler(`gestao/demandas/${id}/transicao`, { para: "andamento", nota: "Claude Code" });
  for (const para of ["andamento", "bloqueada"].includes(demanda.estado) ? ["bloqueada"] : ordem.slice(ordem.indexOf(demanda.estado) + 1)) await ler(`gestao/demandas/${id}/transicao`, { para, responsavel: demanda.responsavel ?? demanda.solicitante, nota: "Claude Code", bloqueio_motivo: falta });
  console.log(`ESPERANDO ${demanda.codigo}: ${falta}`);
}

async function uma_rodada() {
  await token();
  const [d, p, c] = await Promise.all([ler(`gestao/demandas?visao=todas&q=${encodeURIComponent("FUNÇÃO NOVA")}`), ler("instalacoes/solicitacoes"), ler("correio")]);
  const vistos = lerVistos();
  const novos = uma ? tudoAberto({ demandas: d.demandas, solicitacoes: p.solicitacoes, mensagens: c.mensagens }) : [...pedidosNovos(d.demandas, vistos), ...protocolosNovos(p.solicitacoes, vistos), ...mensagensNovas(c.mensagens, vistos)];
  if (uma && !novos.length) console.log("Nada aberto.");
  for (const n of novos) { console.log(n.linha); vistos.add(n.id); }
  if (novos.length) gravarVistos(vistos);
  return novos.length;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const e = process.argv.indexOf("--encerrar");
  if (e > 0) { await encerrar(process.argv[e + 1], process.argv[e + 2] ?? ""); process.exit(0); }
  const f = process.argv.indexOf("--esperar");
  if (f > 0) { await esperar(process.argv[f + 1], process.argv[f + 2] ?? ""); process.exit(0); }
  const dep = (n) => { const i = process.argv.indexOf(n); return i > 0 ? process.argv.slice(i + 1) : null; }, msg = dep("--mensagem"), feito = dep("--feito");
  if (msg) { const m = await ler(`correio/${msg[0]}`); console.log(`${m.assunto}\nde ${m.de} em ${m.recebido_em} (${m.estado})\n\n${m.texto}\n${m.anexos.map((a) => `\nANEXO ${a.nome} (${a.mime}, ${a.tamanho} bytes): ${a.link}`).join("")}`); process.exit(0); }
  if (feito) { console.log(JSON.stringify(await ler(`correio/${feito[0]}/feito`, { resposta: feito[1] ?? "", corrigir: process.argv.includes("--corrigir") }))); process.exit(0); }
  let avisouErro = "";
  do {
    try { const n = await uma_rodada(); avisouErro = ""; if (ateChegar && n) process.exit(0); } catch (e) {
      if (e.message !== avisouErro) console.log(`VIGIA COM PROBLEMA: ${e.message}`);
      avisouErro = e.message;
      if (e.message.startsWith("SEM ACESSO")) process.exit(2);
    }
    if (!uma) await new Promise((res) => setTimeout(res, intervalo));
  } while (!uma);
}
