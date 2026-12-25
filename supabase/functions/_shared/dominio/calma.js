// GERADO por scripts/gerar-catalogo.mjs a partir de apps/web/js/domain/calma.js - nao editar a mao.
// Regra do modo calmo (ui/calma.js): o que abre e o que comeca recolhido. Sem DOM.
const ABERTOS = 1, POUCOS = 2;

/** Quais paineis comecam recolhidos. Sem DOM: paineis = [{titulo, util, alerta, aberto, fechado}] na ordem
 *  da tela; aberto/fechado = a tela pediu para nascer assim (a escolha da pessoa vale mais). */
export function recolherQuais(paineis, lembrados = {}) {
  if (paineis.filter((p) => p.util).length <= POUCOS) return paineis.map((p) => !p.alerta && !(lembrados[p.titulo] ?? !p.fechado));
  let vistos = 0;
  return paineis.map((p) => {
    if (!p.titulo || p.alerta) return false;
    if (typeof lembrados[p.titulo] === "boolean") { vistos += p.util ? 1 : 0; return !lembrados[p.titulo]; }
    if (p.fechado) return true;
    if (!p.util || p.aberto) return false;
    return ++vistos > ABERTOS;
  });
}
