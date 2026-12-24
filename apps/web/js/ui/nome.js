// Nome primeiro, codigo discreto ao lado (pedido do Fernando de 24/12/2026, DEM-00008: ninguem decora DEM-00007 ou BIB-0111).
import { h } from "./dom.js";

/** Nome em destaque (com link, se houver) e o codigo pequeno, so para referencia. Sem nome, o codigo assume o lugar. */
export function nomeCodigo(nome, codigo, href = null) {
  const texto = String(nome ?? "").trim() || codigo || "—";
  return h("span", { class: "nome-codigo" }, href ? h("a", { href }, texto) : h("span", null, texto), codigo && codigo !== texto ? h("small", { class: "codigo-ref" }, codigo) : null);
}
