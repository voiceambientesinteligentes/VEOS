// ACERVO PRIVADO (bucket "instalacoes", 50 MB por arquivo): <cliente>/<sha256>. O mesmo objeto serve a ficha do cliente e a pasta
// da casa; nunca cruza clientes. Envio em dois passos: endereco assinado, depois baixa de volta e confere o conteudo.
import { createHash } from "node:crypto";
import { HttpError, SERVICE, servico, URL_BASE } from "./banco.ts";

// deno-lint-ignore no-explicit-any
type Obj = Record<string, any>;
const SHA_RE = /^[0-9a-f]{64}$/;
const cabecalhos = { apikey: SERVICE, Authorization: `Bearer ${SERVICE}`, "Content-Type": "application/json" };

export async function storage(caminho: string, corpo: unknown): Promise<Obj> {
  const r = await fetch(`${URL_BASE}/storage/v1${caminho}`, { method: "POST", headers: cabecalhos, body: JSON.stringify(corpo) });
  const d = await r.json().catch(() => ({}));
  // o Storage recusa assinar um caminho que ja tem objeto: quem chama decide (envio que caiu antes de confirmar)
  if (d.statusCode === "409" || d.code === "KeyAlreadyExists") throw Object.assign(new HttpError(409, "o arquivo já está no armazenamento"), { jaChegou: true });
  if (!r.ok) { console.error("storage", r.status, JSON.stringify(d).slice(0, 200)); throw new HttpError(502, "falha no armazenamento de arquivos"); }
  return d;
}

export function dadosDoArquivo(corpo: Obj, tipos: string[]) {
  const nome = typeof corpo.nome === "string" ? corpo.nome.trim().slice(0, 200).replace(/[\\/]/g, "_") : "";
  const a = { tipo: String(corpo.tipo), nome, sha256: String(corpo.sha256 ?? "").toLowerCase(), tamanho: Number(corpo.tamanho), mime: /^[\w.+-]+\/[\w.+-]+$/.test(String(corpo.mime)) ? String(corpo.mime).slice(0, 100) : "application/octet-stream" };
  if (!tipos.includes(a.tipo)) throw new HttpError(400, `tipo do arquivo: ${tipos.join(", ")}`);
  if (!a.nome) throw new HttpError(400, "arquivo sem nome");
  if (!SHA_RE.test(a.sha256)) throw new HttpError(400, "arquivo sem a conferência de conteúdo (sha256)");
  if (!Number.isSafeInteger(a.tamanho) || a.tamanho <= 0) throw new HttpError(400, "arquivo vazio");
  return a;
}

/** Este conteudo do cliente ja esta guardado e conferido (na ficha dele ou em alguma casa dele)? */
export async function jaGuardado(caminho: string): Promise<boolean> {
  const [a, b] = await Promise.all([servico(`/rest/v1/instalacao_arquivos?caminho=eq.${caminho}&select=id&limit=1`), servico(`/rest/v1/cliente_arquivos?caminho=eq.${caminho}&select=id&limit=1`)]);
  return Boolean(a[0] || b[0]);
}

/** Passo 1: endereco de envio valido por pouco tempo. Se o arquivo chegou numa tentativa que caiu antes de confirmar, confirma agora. */
export async function enderecoDeEnvio(caminho: string, confirmar: () => Promise<Obj>): Promise<Obj> {
  const assinar = () => storage(`/object/upload/sign/instalacoes/${caminho}`, {});
  const s: Obj = await assinar().catch(async (e) => {
    if (!e.jaChegou) throw e;
    try { return { pronto: await confirmar() }; } catch (x) { if (!(x instanceof HttpError) || x.status !== 409) throw x; }
    return await assinar(); // o que tinha chegado estava errado e foi apagado
  });
  return s.pronto ? { ...s.pronto, retomado: true } : { url: `${URL_BASE}/storage/v1${s.url}` };
}

/** Passo 2: baixa de volta e confere. Conteudo trocado e apagado do armazenamento (nunca o de um arquivo ja registrado). */
export async function conferirEnvio(caminho: string, a: { sha256: string; tamanho: number }) {
  const r = await fetch(`${URL_BASE}/storage/v1/object/instalacoes/${caminho}`, { headers: cabecalhos });
  if (!r.ok || !r.body) throw new HttpError(409, "o arquivo não chegou inteiro; envie de novo");
  const h = createHash("sha256");
  let n = 0;
  for await (const p of r.body as unknown as AsyncIterable<Uint8Array>) { h.update(p); n += p.length; }
  // so conteudo trocado e apagado: tamanho informado errado nunca pode apagar um arquivo bom que ja estava guardado
  if (h.digest("hex") !== a.sha256) {
    await fetch(`${URL_BASE}/storage/v1/object/instalacoes`, { method: "DELETE", headers: cabecalhos, body: JSON.stringify({ prefixes: [caminho] }) }).catch(() => {});
    throw new HttpError(409, "o arquivo chegou diferente do original; envie de novo");
  }
  if (n !== a.tamanho) throw new HttpError(400, "o tamanho informado não confere com o arquivo");
}

/** Link de 5 minutos para abrir o arquivo. */
export async function linkTemporario(caminho: string) {
  const s = await storage(`/object/sign/instalacoes/${caminho}`, { expiresIn: 300 });
  return `${URL_BASE}/storage/v1${s.signedURL}`;
}

/** Usa na casa um arquivo que ja esta na ficha do cliente (mesmo objeto, sem copiar). Repetir nao duplica. */
export async function anexarNaCasa(k: { id: string; revisao: number }, a: Obj, tipo: string, usuario: string) {
  const corpo = { instalacao_id: k.id, tipo, nome: a.nome, sha256: a.sha256, tamanho: a.tamanho, mime: a.mime ?? "application/octet-stream", caminho: a.caminho, revisao: k.revisao, detalhe: {}, enviado_por: usuario };
  const novo = await servico("/rest/v1/instalacao_arquivos?on_conflict=instalacao_id,tipo,sha256", { method: "POST", headers: { Prefer: "resolution=ignore-duplicates,return=representation" }, body: JSON.stringify(corpo) });
  if (novo?.length) await servico("/rest/v1/instalacao_eventos", { method: "POST", headers: { Prefer: "return=minimal" }, body: JSON.stringify({ instalacao_id: k.id, tipo: "arquivo", texto: `${tipo} trazida da ficha do cliente: ${a.nome}`.slice(0, 400), usuario }) });
  return Boolean(novo?.length);
}
