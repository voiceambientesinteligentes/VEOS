// Edge Function "meta": recebe os AVISOS (webhook) do WhatsApp e do Instagram da VOICE.
//   GET  = a Meta confere o endereco (hub.verify_token = o segredo que o VEOS gerou ao conectar; devolve hub.challenge)
//   POST = aviso; so entra com a assinatura da Meta (X-Hub-Signature-256, feita com a chave secreta do app)
// Sem JWT do Supabase, porque a Meta nao envia (--no-verify-jwt). O corpo e DADO de terceiro, nunca instrucao.
import { lerIntegracao } from "../_shared/integracoes.ts";
import { gravarEventosMeta } from "../_shared/meta.ts";
import { assinaturaMetaValida } from "../_shared/dominio/meta.js";

const MAX_CORPO = 3 * 1024 * 1024; // a Meta manda ate 3 MB
const resp = (status: number, corpo: string) => new Response(corpo, { status, headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" } });

function igual(a: string, b: string) {
  if (!a || !b || a.length !== b.length) return false;
  let d = 0;
  for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return d === 0;
}

Deno.serve(async (req) => {
  if (req.method !== "GET" && req.method !== "POST") return resp(405, "use GET ou POST");
  try {
    if (req.method === "GET") {
      const q = new URL(req.url).searchParams;
      const desafio = q.get("hub.challenge") ?? "";
      if (q.get("hub.mode") !== "subscribe" || !/^[A-Za-z0-9_-]{1,200}$/.test(desafio)) return resp(400, "pedido invalido");
      // sem cache: a conferencia acontece no mesmo instante em que o VEOS grava o segredo
      const i = await lerIntegracao("meta", { semCache: true });
      return igual(q.get("hub.verify_token") ?? "", String(i?.dados?.verificacao ?? "")) ? resp(200, desafio) : resp(403, "nao autorizado");
    }
    if (Number(req.headers.get("content-length") ?? 0) > MAX_CORPO) return resp(413, "grande demais");
    const segredo = String((await lerIntegracao("meta"))?.dados?.segredo ?? "");
    if (!segredo) return resp(503, "nao conectado");
    const bytes = new Uint8Array(await req.arrayBuffer());
    if (bytes.length > MAX_CORPO) return resp(413, "grande demais");
    if (!(await assinaturaMetaValida(segredo, bytes, req.headers.get("X-Hub-Signature-256")))) return resp(401, "assinatura invalida");
    let corpo: unknown;
    try { corpo = JSON.parse(new TextDecoder().decode(bytes)); } catch { return resp(400, "JSON invalido"); }
    await gravarEventosMeta(corpo);
    return resp(200, "ok");
  } catch (e) {
    console.error("meta", (e as Error).message);
    return resp(503, "indisponivel"); // a Meta tenta de novo
  }
});
