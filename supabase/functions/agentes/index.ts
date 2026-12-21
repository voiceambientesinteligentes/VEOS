// Edge Function "agentes": despachante dos diretores-agentes. Acordada na hora pelo banco quando nasce um
// evento (orcamento novo, pedido novo...) e a cada minuto pelo pg_cron (rede de seguranca). Pega os eventos
// pendentes, um de cada vez, e roda os diretores assinantes (Gemini como cerebro). Nao devolve dados de
// negocio: so contagens.
import { servico, URL_BASE } from "../_shared/banco.ts";
import { provedores } from "../_shared/ia/motor.ts";
import { type Evento, processarEvento } from "../_shared/ia/agentes.ts";

const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json", "Cache-Control": "no-store" } });

Deno.serve(async () => {
  if (!URL_BASE) return json(503, { erro: "configuracao" });
  if (!provedores().length) return json(200, { pulado: "sem motor de IA configurado" });
  const inicio = Date.now();
  let eventos = 0, pareceres = 0, falhas = 0;
  // a funcao tem ~150 s: um evento leva ate ~80 s (varios diretores em paralelo)
  while (Date.now() - inicio < 60_000 && eventos < 3) {
    const ev = await servico("/rest/v1/rpc/evento_agente_reservar", { method: "POST", body: "{}" }) as Evento | null;
    if (!ev) break;
    const r = await processarEvento(ev, inicio + 115_000);
    eventos++;
    pareceres += r.pareceres?.length ?? 0;
    falhas += r.falhas?.length ?? 0;
  }
  return json(200, { eventos, pareceres, falhas });
});
