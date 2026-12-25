// Teclado do celular (js/ui/teclado.js): a conversa e a busca so encolhem quando o teclado abre de verdade.
import { test } from "node:test";
import assert from "node:assert/strict";
import { vigiarTeclado } from "../../apps/web/js/ui/teclado.js";

/** Aparelho de mentira: a parte visivel da tela (visualViewport) e a raiz da pagina. */
function aparelho({ toque = true } = {}) {
  const classes = new Set(), medidas = {}, vv = Object.assign(new EventTarget(), { width: 390, height: 844, offsetTop: 0, scale: 1 });
  globalThis.matchMedia = () => ({ matches: toque });
  globalThis.document = { documentElement: {
    classList: { toggle: (c, v) => (v ? classes.add(c) : classes.delete(c)), remove: (c) => classes.delete(c) },
    style: { setProperty: (k, v) => { medidas[k] = v; } },
  } };
  vigiarTeclado(vv);
  return { medidas, aberto: () => classes.has("teclado"), mudar: (m) => { Object.assign(vv, m); vv.dispatchEvent(new Event("resize")); } };
}

test("teclado aberto encolhe a area util e fechado devolve a tela toda", () => {
  const a = aparelho();
  assert.equal(a.aberto(), false);
  a.mudar({ height: 508, offsetTop: 120 });
  assert.equal(a.aberto(), true);
  assert.deepEqual(a.medidas, { "--vv-topo": "120px", "--vv-alto": "508px" });
  a.mudar({ height: 844, offsetTop: 0 });
  assert.equal(a.aberto(), false);
});
test("barra do navegador, zoom com os dedos e virar o aparelho nao sao teclado", () => {
  const a = aparelho();
  a.mudar({ height: 780 });
  assert.equal(a.aberto(), false, "a barra de endereco apareceu");
  a.mudar({ height: 422, scale: 2 });
  assert.equal(a.aberto(), false, "aproximou com os dedos");
  a.mudar({ width: 844, height: 390, scale: 1 });
  assert.equal(a.aberto(), false, "virou o aparelho");
});
test("no computador nada muda", () => {
  const a = aparelho({ toque: false });
  a.mudar({ height: 300 });
  assert.equal(a.aberto(), false);
});
