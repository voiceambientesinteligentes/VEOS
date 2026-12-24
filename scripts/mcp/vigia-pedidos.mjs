#!/usr/bin/env node
// VIGIA DE PEDIDOS DE FUNCAO NOVA (sem IA, sem custo de token). Quando a IA do painel ou o MCP (ChatGPT/Claude) nao
// consegue fazer algo, ela chama veos_pedir_funcao_nova e abre uma demanda "[FUNÇÃO NOVA] ..." em Tecnologia.
// Este script consulta essas demandas a cada poucos minutos, com a mesma sessao do MCP (~/.veos/mcp-sessao.json), e
// imprime UMA linha por pedido novo. O Claude Code roda isto com o Monitor: so e acordado quando ha pedido.
//   node scripts/mcp/vigia-pedidos.mjs [--uma-vez] [--intervalo=300]
// Lista tambem os PROTOCOLOS que faltam nas instalacoes (veos_solicitar_protocolo); responder com veos_responder_protocolo.
// Pedido novo = demanda em triagem/reaberta ainda nao vista. Quem encerra a demanda e o Claude Code, depois de publicar.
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
const uma = process.argv.includes("--uma-vez");
const intervalo = Math.max(60, Number(/--intervalo=(\d+)/.exec(process.argv.join(" "))?.[1] ?? 300)) * 1000;

let acesso = null, expira = 0;
async function token() {
  if (acesso && Date.now() < expira - 60_000) return acesso;
  let refresh;
  try { refresh = JSON.parse(readFileSync(ARQ, "utf8")).refresh_token; } catch { throw new Error("SEM ACESSO: o Fernando precisa gerar o código em Minha conta → Acesso do Claude Code e rodar node scripts/mcp/veos-mcp.mjs --configurar <código>"); }
  const r = await fetch(`${URL_BASE}/auth/v1/token?grant_type=refresh_token`, { method: "POST", headers: { apikey: ANON, "Content-Type": "application/json" }, body: JSON.stringify({ refresh_token: refresh }) });
  const d = await r.json().catch(() => ({}));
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

async function uma_rodada() {
  const t = await token();
  const ler = async (rota) => {
    const r = await fetch(`${URL_BASE}/functions/v1/api/${rota}`, { headers: { apikey: ANON, Authorization: `Bearer ${t}` } });
    const d = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(d.erro ?? `HTTP ${r.status}`);
    return d;
  };
  const [d, p] = await Promise.all([ler(`gestao/demandas?visao=todas&q=${encodeURIComponent("FUNÇÃO NOVA")}`), ler("instalacoes/solicitacoes")]);
  const vistos = lerVistos();
  const novos = [...pedidosNovos(d.demandas, vistos), ...protocolosNovos(p.solicitacoes, vistos)];
  for (const n of novos) { console.log(n.linha); vistos.add(n.id); }
  if (novos.length) gravarVistos(vistos);
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  let avisouErro = "";
  do {
    try { await uma_rodada(); avisouErro = ""; } catch (e) {
      if (e.message !== avisouErro) console.log(`VIGIA COM PROBLEMA: ${e.message}`);
      avisouErro = e.message;
      if (e.message.startsWith("SEM ACESSO")) process.exit(2);
    }
    if (!uma) await new Promise((res) => setTimeout(res, intervalo));
  } while (!uma);
}
