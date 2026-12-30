// Chama a API do VEOS com o acesso guardado pelo MCP do Claude Code (~/.veos/mcp-sessao.json).
import { readFileSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";

const config = readFileSync(new URL("../../apps/web/js/config.js", import.meta.url), "utf8");
const URL_BASE = /https:\/\/[a-z0-9]+\.supabase\.co/.exec(config)[0];
const ANON = /SUPABASE_ANON_KEY = "([^"]+)"/.exec(config)[1];
const ARQ = process.env.VEOS_MCP_SESSAO ?? join(homedir(), ".veos", "mcp-sessao.json");
let acesso = null, expira = 0;

async function token() {
  if (acesso && Date.now() < expira - 60_000) return acesso;
  const { refresh_token } = JSON.parse(readFileSync(ARQ, "utf8"));
  const r = await fetch(`${URL_BASE}/auth/v1/token?grant_type=refresh_token`, { method: "POST", headers: { apikey: ANON, "Content-Type": "application/json" }, body: JSON.stringify({ refresh_token }) });
  const d = await r.json();
  if (!r.ok) throw new Error("acesso do MCP expirou: crie outro em Minha conta");
  writeFileSync(ARQ, JSON.stringify({ refresh_token: d.refresh_token, atualizado_em: new Date().toISOString() }), { mode: 0o600 });
  expira = Date.now() + d.expires_in * 1000;
  return (acesso = d.access_token);
}

export async function chamar(rota, corpo) {
  const r = await fetch(`${URL_BASE}/functions/v1/api/${rota}`, {
    method: corpo ? "POST" : "GET",
    headers: { apikey: ANON, Authorization: `Bearer ${await token()}`, "Content-Type": "application/json", ...(corpo ? { "Idempotency-Key": crypto.randomUUID(), "X-VEOS-Origem": "claude-code" } : {}) },
    body: corpo && JSON.stringify(corpo),
    signal: AbortSignal.timeout(180_000), // sem isto um pedido travado para tudo
  });
  const d = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(d.erro ?? `HTTP ${r.status}`);
  return d;
}
