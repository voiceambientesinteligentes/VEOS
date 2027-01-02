// Edge Function "agentes": despachante dos diretores-agentes. Acordada na hora pelo banco quando nasce um
// evento (orcamento novo, pedido novo...) e a cada minuto pelo pg_cron (rede de seguranca). Pega os eventos
// pendentes, um de cada vez, e roda os diretores assinantes (Gemini como cerebro). Nao devolve dados de
// negocio: so contagens.
import { servico, URL_BASE } from "../_shared/banco.ts";
import { provedores } from "../_shared/ia/motor.ts";
import { rodarRotina } from "../_shared/ia/rotinas.ts";
import { backtestar, candidatosBacktest, type Evento, processarEvento, recuperarAlertas } from "../_shared/ia/agentes.ts";

const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json", "Cache-Control": "no-store" } });

// O gateway do Supabase ja verificou a assinatura do JWT (verify_jwt ligado); aqui so conferimos o papel.
function ehServico(req: Request) {
  try {
    const t = (req.headers.get("authorization") ?? "").replace(/^Bearer\s+/i, "");
    const p = JSON.parse(atob(t.split(".")[1].replace(/-/g, "+").replace(/_/g, "/")));
    return p.role === "service_role";
  } catch { return false; }
}

Deno.serve(async (req) => {
  // teste de qualidade com orcamentos antigos do Zoho: so com a chave de servico (gasta tokens do Gemini)
  if (req.method === "POST" && ehServico(req)) {
    let corpo: any = null;
    try { corpo = await req.json(); } catch { /* corpo vazio = ciclo normal */ }
    if (corpo?.backtest) {
      if (corpo.backtest.listar) return json(200, { candidatos: await candidatosBacktest(Number(corpo.backtest.n) || 12) });
      const resultados = [];
      const inicio0 = Date.now();
      for (const n of (corpo.backtest.numeros ?? []).slice(0, 6)) {
        if (Date.now() - inicio0 > 100_000) { resultados.push({ numero: n, adiado: true }); continue; }
        try { resultados.push(await backtestar(String(n))); } catch (e) { resultados.push({ numero: n, erro: (e as Error).message }); }
      }
      return json(200, { resultados });
    }
  }
  if (!URL_BASE) return json(503, { erro: "configuracao" });
  if (!provedores().length) return json(200, { pulado: "sem motor de IA configurado" });
  // uma rotina diaria por chamada; se rodou, os eventos esperam o minuto seguinte (tempo da funcao)
  const rotina = await rodarRotina().catch((e) => { console.error("rotinas", e); return null; });
  if (rotina) return json(200, { rotina });
  const inicio = Date.now();
  let eventos = 0, pareceres = 0, falhas = 0;
  const alertasRecuperados = await recuperarAlertas(); // pareceres cujo alerta falhou: refaz só o alerta, sem refazer o parecer
  // a funcao tem ~150 s: um evento leva ate ~80 s (varios diretores em paralelo)
  while (Date.now() - inicio < 60_000 && eventos < 3) {
    const ev = await servico("/rest/v1/rpc/evento_agente_reservar", { method: "POST", body: "{}" }) as Evento | null;
    if (!ev) break;
    const r = await processarEvento(ev, inicio + 115_000);
    eventos++;
    pareceres += r.pareceres?.length ?? 0;
    falhas += r.falhas?.length ?? 0;
  }
  return json(200, { eventos, pareceres, falhas, alertasRecuperados });
});
