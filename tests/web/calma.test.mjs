import { test } from "node:test";
import assert from "node:assert/strict";
import { recolherQuais } from "../../apps/web/js/domain/calma.js";
const p = (titulo, extra = {}) => ({ titulo, util: true, alerta: false, ...extra });

test("abre só o primeiro painel útil; alerta e painel sem título nunca recolhem", () => {
  assert.deepEqual(recolherQuais([p("Topo", { util: false }), p("A"), p("B"), p("C", { alerta: true }), p("")]), [false, false, true, false, false]);
});
test("duas seções ou menos ficam abertas; o que a pessoa escolheu vale", () => {
  assert.deepEqual(recolherQuais([p("A"), p("B")]), [false, false]);
  assert.deepEqual(recolherQuais([p("A"), p("B")], { B: false }), [false, true]);
  assert.deepEqual(recolherQuais([p("A"), p("B"), p("C")], { A: false, C: true }), [true, true, false]);
});
test("painel que a tela pediu aberto nasce aberto, sem gastar a vez do primeiro; fechar à mão vale mais", () => {
  assert.deepEqual(recolherQuais([p("A"), p("B"), p("Inst", { aberto: true })]), [false, true, false]);
  assert.deepEqual(recolherQuais([p("A"), p("B"), p("Inst", { aberto: true })], { Inst: false }), [false, true, true]);
});
