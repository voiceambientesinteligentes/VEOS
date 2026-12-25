// Botao voltar do Android (js/ui/voltar.js): fecha o que esta por cima da tela, uma vez so, e larga tudo quando a tela troca.
import { beforeEach, test } from "node:test";
import assert from "node:assert/strict";
import { voltarFecha } from "../../apps/web/js/ui/voltar.js";

let vigias, avisar, toque;
beforeEach(() => {
  vigias = []; toque = true; avisar = () => {};
  globalThis.matchMedia = () => ({ matches: toque });
  globalThis.MutationObserver = class { constructor(f) { avisar = f; } observe() {} disconnect() { avisar = () => {}; } };
  globalThis.CloseWatcher = class extends EventTarget { constructor() { super(); vigias.push(this); } destroy() { this.largado = true; } voltar() { this.dispatchEvent(new Event("close")); } };
});
/** Painel de mentira que conta quantas vezes foi fechado. */
function painel(signal) {
  const p = { aberto: false, fechou: 0 }, mudar = (v) => { p.aberto = v; avisar(); };
  voltarFecha({}, () => p.aberto, () => { p.fechou += 1; mudar(false); }, signal);
  return Object.assign(p, { mudar });
}

test("aberto, o voltar fecha o painel; fechado no X, o voltar fica livre para trocar de tela", () => {
  const p = painel();
  p.mudar(true); p.mudar(true);
  assert.equal(vigias.length, 1);
  vigias[0].voltar();
  assert.deepEqual([p.aberto, p.fechou], [false, 1]);
  p.mudar(true); p.mudar(false);
  assert.equal(vigias.length, 2);
  assert.equal(vigias[1].largado, true);
});
test("a tela trocou com a ficha aberta: nada fica segurando o voltar", () => {
  const c = new AbortController(), p = painel(c.signal);
  p.mudar(true);
  c.abort();
  assert.equal(vigias[0].largado, true);
});
test("computador e iPhone: nada muda", () => {
  toque = false;
  painel().mudar(true);
  assert.equal(vigias.length, 0);
  toque = true; delete globalThis.CloseWatcher;
  assert.equal(voltarFecha({}, () => true, () => {}), undefined);
});
