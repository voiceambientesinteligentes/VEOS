// Edge Function "correio": porta de entrada da caixa tecnologia@voiceambientesinteligentes.com. Quem chama e o repasse da
// Cloudflare (docs/cloudflare/tecnologia-email.js), com o e-mail inteiro no corpo. Sem JWT e sem segredo: so entra e-mail
// com assinatura DKIM valida do Gmail da VOICE ou do proprio VEOS, enviado para a caixa (ver _shared/correio.ts).
//   200 = guardado (ou ja estava)   |   qualquer outra resposta = a Cloudflare repassa ao Gmail da VOICE; nada se perde.
import { Buffer } from "node:buffer";
import PostalMime from "npm:postal-mime@4.3.0";
import { SERVICE, servico, URL_BASE } from "../_shared/banco.ts";
import { brevoPronta } from "../_shared/brevo.ts";
import { CAIXA_TECNOLOGIA, MAX_ANEXOS, MAX_EMAIL, nomeDeArquivo, podeEntrar, textoDoHtml, tipoDoCorreio } from "../_shared/correio.ts";
import { buscarTxtDns, conferirDkim } from "../_shared/dkim.ts";
import { ponteLigada } from "../_shared/google.ts";

const resp = (status: number, corpo: unknown) => new Response(JSON.stringify(corpo), { status, headers: { "Content-Type": "application/json", "Cache-Control": "no-store" } });

/** Le no maximo o limite: um corpo gigante e cortado antes de ocupar a memoria. */
async function lerAte(req: Request, max: number) {
  if (Number(req.headers.get("content-length") ?? 0) > max || !req.body) return null;
  const partes: Uint8Array[] = [];
  let total = 0;
  for await (const p of req.body as unknown as AsyncIterable<Uint8Array>) {
    total += p.length;
    if (total > max) return null;
    partes.push(p);
  }
  return new Uint8Array(Buffer.concat(partes));
}

async function guardarAnexo(caminho: string, conteudo: Uint8Array, mime: string) {
  const r = await fetch(`${URL_BASE}/storage/v1/object/correio/${caminho}`, { method: "POST", headers: { apikey: SERVICE, Authorization: `Bearer ${SERVICE}`, "Content-Type": mime, "x-upsert": "true" }, body: conteudo as unknown as BodyInit });
  if (!r.ok) throw new Error(`anexo ${r.status} ${(await r.text()).slice(0, 200)}`);
}

Deno.serve(async (req) => {
  if (req.method !== "POST") return resp(405, { erro: "use POST" });
  try {
    const bruto = await lerAte(req, MAX_EMAIL);
    if (!bruto?.length) return resp(413, { erro: "e-mail vazio ou acima de 15 MB" });
    const c = await conferirDkim(bruto, buscarTxtDns);
    const [ponte, brevo] = await Promise.all([ponteLigada().catch(() => null), brevoPronta().catch(() => null)]);
    const recusa = podeEntrar(c, [ponte?.conta, brevo?.conta, brevo?.remetente?.email]);
    if (recusa) { console.log("correio: fora da caixa:", recusa); return resp(422, { erro: recusa }); }

    // a mesma assinatura = o mesmo e-mail: reenvio nao duplica
    const chave = Buffer.from(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(c.assinatura!))).toString("hex");
    const [ja] = await servico(`/rest/v1/correio_tecnologia?chave=eq.${chave}&select=id`);
    if (ja) return resp(200, { ok: true, repetido: true });

    const m = await PostalMime.parse(bruto);
    const todos = (m.attachments ?? []).map((a, i) => ({ nome: nomeDeArquivo(a.filename, i), mime: /^[\w.+-]+\/[\w.+-]+$/.test(a.mimeType ?? "") ? a.mimeType : "application/octet-stream", dados: typeof a.content === "string" ? new TextEncoder().encode(a.content) : new Uint8Array(a.content as ArrayBuffer) }));
    if (todos.length > MAX_ANEXOS) return resp(413, { erro: `mais de ${MAX_ANEXOS} anexos` });
    const anexos = todos.map((a, i) => ({ nome: a.nome, mime: a.mime, tamanho: a.dados.length, caminho: `${chave}/${i + 1}` }));
    await Promise.all(anexos.map((a, i) => guardarAnexo(a.caminho, todos[i].dados, a.mime)));
    const assunto = String(m.subject ?? "").trim().slice(0, 300), texto = (m.text?.trim() || textoDoHtml(m.html ?? "")).slice(0, 100_000);
    await servico("/rest/v1/correio_tecnologia?on_conflict=chave", { method: "POST", headers: { Prefer: "resolution=ignore-duplicates,return=minimal" },
      body: JSON.stringify({ chave, de: c.de, para: CAIXA_TECNOLOGIA, assunto, texto, anexos, tipo: tipoDoCorreio(assunto) }) });
    return resp(200, { ok: true });
  } catch (e) {
    console.error("correio", (e as Error).message);
    return resp(503, { erro: "indisponível" });
  }
});
