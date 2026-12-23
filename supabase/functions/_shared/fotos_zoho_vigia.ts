// FOTOS DO CATALOGO UNICO: os produtos trazidos do Zoho Books (origem 'zoho') recebem a foto que o item tem no Zoho.
// Roda na varredura (poucas por vez, para respeitar o limite diario da API do Zoho) ate todos terem foto.
// Foto salva no bucket privado "produtos" como PRD-xxxx.<ext> (mesmo padrao das fotos do AliExpress).
// Item sem foto no Zoho fica marcado na fonte (imagem_url_origem = 'zoho:sem-foto') para nao ser pedido de novo.
// deno-lint-ignore-file no-explicit-any
import { SERVICE, servico, URL_BASE } from "./banco.ts";
import { ORG_BOOKS, zohoArquivo } from "./zoho.ts";

const EXT: Record<string, string> = { "image/jpeg": "jpg", "image/jpg": "jpg", "image/png": "png", "image/webp": "webp" };

export async function baixarFotosZoho(limite = 20) {
  // Zoho desligado (integracao removida): nada a baixar
  if (!(await servico("/rest/v1/integracoes?id=eq.zoho&select=id")).length) return { desligado: true };
  // fontes do Zoho ainda sem foto e sem a marca "sem foto"
  const fontes: any[] = await servico(`/rest/v1/produto_fontes?sku_interno=like.ZB-*&imagem=is.null&imagem_url_origem=is.null&select=produto_id,sku_interno&order=sku_interno&limit=300`);
  if (!fontes.length) return { pendentes: 0, baixadas: 0 };
  const candidatos: any[] = await servico(`/rest/v1/produtos?id=in.(${fontes.map((f) => f.produto_id).join(",")})&imagem=is.null&situacao=neq.excluido&select=id,codigo,zoho_item_id&order=codigo`);
  const ids = candidatos.map((p) => p.zoho_item_id).filter(Boolean);
  const comFoto: any[] = ids.length ? await servico(`/rest/v1/zoho_registros?produto=eq.books&modulo=eq.items&zoho_id=in.(${ids.join(",")})&dados->>image_name=not.is.null&select=zoho_id`) : [];
  const tem = new Set(comFoto.map((x) => String(x.zoho_id)));
  // sem foto no espelho do Zoho: marca de uma vez (nao gasta chamada da API)
  const semNoZoho = candidatos.filter((p) => !tem.has(String(p.zoho_item_id))).map((p) => `ZB-${p.zoho_item_id}`);
  if (semNoZoho.length) await servico(`/rest/v1/produto_fontes?sku_interno=in.(${semNoZoho.join(",")})`, { method: "PATCH", headers: { Prefer: "return=minimal" }, body: JSON.stringify({ imagem_url_origem: "zoho:sem-foto" }) });
  const fila = candidatos.filter((p) => tem.has(String(p.zoho_item_id)));
  let baixadas = 0, sem = 0, erro: string | null = null;
  for (const p of fila.slice(0, limite)) {
    const arq = await zohoArquivo(`/books/v3/items/${p.zoho_item_id}/image`, { organization_id: ORG_BOOKS }).catch((e) => { console.error("foto do zoho", p.codigo, e); erro = `${p.codigo}: ${e instanceof Error ? e.message : e}`.slice(0, 200); return undefined; });
    if (arq === undefined) break; // erro do Zoho (limite, rede): tenta na proxima varredura
    if (!arq || !EXT[arq.tipo] || arq.bytes.length > 5 * 1024 * 1024) {
      sem += 1;
      await servico(`/rest/v1/produto_fontes?sku_interno=eq.ZB-${p.zoho_item_id}`, { method: "PATCH", headers: { Prefer: "return=minimal" }, body: JSON.stringify({ imagem_url_origem: "zoho:sem-foto" }) });
      continue;
    }
    const caminho = `${p.codigo}.${EXT[arq.tipo]}`;
    const up = await fetch(`${URL_BASE}/storage/v1/object/produtos/${caminho}`, {
      method: "POST", headers: { apikey: SERVICE, Authorization: `Bearer ${SERVICE}`, "Content-Type": arq.tipo, "x-upsert": "true" }, body: arq.bytes,
    });
    if (!up.ok) { erro = `storage ${up.status}: ${(await up.text()).slice(0, 150)}`; console.error("foto: storage", p.codigo, erro); break; }
    await servico(`/rest/v1/produtos?id=eq.${p.id}&imagem=is.null`, { method: "PATCH", headers: { Prefer: "return=minimal" }, body: JSON.stringify({ imagem: caminho, atualizado_em: new Date().toISOString() }) });
    await servico(`/rest/v1/produto_fontes?sku_interno=eq.ZB-${p.zoho_item_id}`, { method: "PATCH", headers: { Prefer: "return=minimal" }, body: JSON.stringify({ imagem: caminho, imagem_url_origem: "zoho" }) });
    baixadas += 1;
  }
  return { pendentes: Math.max(fila.length - baixadas - sem, 0), baixadas, sem_foto: sem, ...(erro ? { erro } : {}) };
}
