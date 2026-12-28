// Edge Function "ia-fila": nova tentativa automatica do motor de IA dos diretores. Chamada a cada 5
// minutos pelo agendador do banco (pg_cron + pg_net) com a chave publica. Antes da fila, confere se algum pedido feito
// a uma IA (painel, Muse, Claude) ficou sem retorno e se o aviso ao Claude Code chegou (_shared/pedidos.ts, sem IA e sem
// custo). Depois atende UMA pergunta por vez (a mais antiga que falhou por sobrecarga/cota, ou que nunca foi tentada) para
// caber no tempo da funcao. Nao devolve dados de negocio: so contagens, se havia pergunta e se deu certo.
import { servico, URL_BASE } from "../_shared/banco.ts";
import { provedores, responderPergunta } from "../_shared/ia/motor.ts";
import { vigiarPedidos } from "../_shared/pedidos.ts";

const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json", "Cache-Control": "no-store" } });

Deno.serve(async () => {
  if (!URL_BASE) return json(503, { erro: "configuracao" });
  // uma falha aqui nunca segura a fila de perguntas
  const pedidos = await vigiarPedidos().catch((e) => { console.error("pedidos sem retorno", e); return { erro: true }; });
  if (!provedores().length) return json(200, { pulado: "sem motor de IA configurado", pedidos });
  const id = await servico("/rest/v1/rpc/pergunta_ia_proxima", { method: "POST", body: "{}" });
  if (!id) return json(200, { pulado: "fila vazia", pedidos });
  const r = await responderPergunta(String(id));
  return json(200, { tentou: true, ok: r.ok, pedidos });
});
