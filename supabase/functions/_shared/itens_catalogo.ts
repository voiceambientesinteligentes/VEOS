// ITENS DO ESTOQUE: o estoque, as compras e os pedidos identificam o item por um texto (item_id). Antes era sempre o id do item
// no Zoho; desde 22/12/2026 um produto que existe so no VEOS (ex.: os do AliExpress sem item no Zoho) usa o proprio codigo
// (PRD-xxxx). Aqui a busca nos dois lugares: catalogo do VEOS (produtos) e espelho do Zoho (books/items).
// deno-lint-ignore-file no-explicit-any
import { servico } from "./banco.ts";

/**
 * `id` e a chave pedida (como veio); `chave` e a chave CANONICA de estoque (o item do Zoho ligado, ou o codigo do VEOS).
 * Grave sempre `chave` (movimento, compra, pedido): pedir pelo codigo PRD de um produto ligado ao Zoho nao pode criar uma
 * segunda chave de estoque que os pedidos nao reservam.
 */
export type ItemCatalogo = { id: string; chave: string; nome: string; sku: string | null; unidade: string | null; compra: number | null; venda: number | null; codigo: string | null; tipo: "produto" | "servico" };

const CODIGO_RE = /^[A-Z]{2,5}-[0-9A-Z-]{2,40}$/;
const lista = (ids: string[]) => ids.map((x) => `"${x.replace(/"/g, "")}"`).join(",");
const n = (v: unknown) => { const x = Number(v); return Number.isFinite(x) && x > 0 ? x : null; };

/** Chave de estoque de um produto do VEOS: o item do Zoho ligado, ou o codigo do VEOS. */
export const chaveDeEstoque = (p: { zoho_item_id?: string | null; codigo: string }) => p.zoho_item_id || p.codigo;

/** Itens por chave de estoque (id do Zoho ou codigo do VEOS). O que nao existir em nenhum dos dois fica de fora do mapa. */
export async function itensPorChave(ids: string[]): Promise<Map<string, ItemCatalogo>> {
  const unicos = [...new Set(ids.filter(Boolean).map(String))];
  const mapa = new Map<string, ItemCatalogo>();
  if (!unicos.length) return mapa;
  const codigos = unicos.filter((x) => CODIGO_RE.test(x));
  const zoho = unicos.filter((x) => !CODIGO_RE.test(x));
  const [pz, pc, ez]: any[][] = await Promise.all([
    zoho.length ? servico(`/rest/v1/produtos?zoho_item_id=in.(${lista(zoho)})&situacao=neq.excluido&select=codigo,nome,modelo,unidade,custo_ultimo,preco_venda,zoho_item_id,tipo`) : [],
    codigos.length ? servico(`/rest/v1/produtos?codigo=in.(${lista(codigos)})&situacao=neq.excluido&select=codigo,nome,modelo,unidade,custo_ultimo,preco_venda,zoho_item_id,tipo`) : [],
    zoho.length ? servico(`/rest/v1/zoho_registros?produto=eq.books&modulo=eq.items&zoho_id=in.(${lista(zoho)})&select=zoho_id,nome,excluido,sku:dados->>sku,unidade:dados->>unit,compra:dados->>purchase_rate,venda:dados->>rate,tipo:dados->>product_type`) : [],
  ]);
  for (const e of ez) mapa.set(String(e.zoho_id), { id: String(e.zoho_id), chave: String(e.zoho_id), nome: e.nome, sku: e.sku ?? null, unidade: e.unidade ?? null, compra: n(e.compra), venda: n(e.venda), codigo: null, tipo: e.tipo === "service" ? "servico" : "produto" });
  // o catalogo do VEOS vale por cima do espelho (nome, custo e preco do VEOS quando existem)
  for (const p of [...pz, ...pc]) {
    const id = p.zoho_item_id && zoho.includes(String(p.zoho_item_id)) ? String(p.zoho_item_id) : p.codigo;
    const z = mapa.get(id);
    mapa.set(id, { id, chave: chaveDeEstoque(p), nome: p.nome ?? z?.nome, sku: p.modelo ?? z?.sku ?? null, unidade: p.unidade ?? z?.unidade ?? null, compra: n(p.custo_ultimo) ?? z?.compra ?? null, venda: n(p.preco_venda) ?? z?.venda ?? null, codigo: p.codigo, tipo: p.tipo === "servico" ? "servico" : "produto" });
  }
  return mapa;
}
