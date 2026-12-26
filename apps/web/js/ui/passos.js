// HISTORICO DE UMA FICHA (pedido, compra, cliente, contrato, orcamento, Biblioteca): os passos numa linha do tempo, em palavras.
// O texto de cada passo sai de domain/historico.js (passoDaFicha); aqui so o desenho. O mais novo fica em cima, aceso: a API manda
// umas fichas do primeiro passo para o ultimo e outras ao contrario.
import { formatDateTime } from "../domain/format.js";
import { passoDaFicha } from "../domain/historico.js";
import { h } from "./dom.js";

/** passos = [{ acao, detalhe, em, quem }]; nomes = como a tela chama setor, tipo e estado (opcional). */
export function historicoDaFicha(passos, nomes) {
  if (!passos?.length) return h("p", { class: "result-empty" }, "Nada registrado ainda.");
  const doNovo = Date.parse(passos[0].em) < Date.parse(passos.at(-1).em) ? [...passos].reverse() : passos;
  return h("ol", { class: "trilha" }, doNovo.map((x, i) => {
    const { acao, partes } = passoDaFicha(x, nomes);
    return h("li", { class: i ? null : "agora" }, h("strong", null, acao), " ", h("span", { class: "trilha-quando" }, [formatDateTime(x.em), x.quem].filter(Boolean).join(" · ")),
      partes.length ? h("p", null, partes.join(" · ")) : null);
  }));
}
