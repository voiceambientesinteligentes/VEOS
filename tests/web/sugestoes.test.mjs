// Pedidos prontos do modo voz e da conversa: combinam com a tela e nunca gravam nem enviam nada.
import assert from "node:assert/strict";
import { test } from "node:test";
import { menuDoPerfil } from "../../apps/web/js/data/navegacao.js";
import { sugestoesDaTela, TODAS } from "../../apps/web/js/data/sugestoes.js";
import { confirmacaoDeEnvio, interpretar } from "../../apps/web/js/domain/comandos.js";

test("tocar numa sugestao so pergunta ou abre tela: nada que cadastre, marque ou envie", () => {
  for (const t of TODAS) {
    const r = interpretar(t);
    assert.ok(!r.acao, `vira acao: ${t}`);
    assert.ok(!confirmacaoDeEnvio(t), `confirma envio: ${t}`);
    assert.ok(t.length <= 48, `longa demais: ${t}`);
    if (r.rota) assert.match(t, /^Abrir /, `abre tela sem dizer: ${t} -> ${r.rota}`);
  }
});

test("toda tela do menu tem tres sugestoes diferentes", () => {
  for (const s of menuDoPerfil("direcao")) for (const i of s.itens) {
    const l = sugestoesDaTela(i.href);
    assert.equal(l.length, 3, i.href);
    assert.equal(new Set(l).size, 3, i.href);
  }
  assert.equal(sugestoesDaTela("").length, 3);
  assert.equal(sugestoesDaTela("#/nao-existe").length, 3);
});

test("a tela aberta muda o pedido; na ficha, o primeiro e sobre quem esta nela", () => {
  assert.equal(sugestoesDaTela("#/estoque")[0], "O que está acabando no estoque?");
  assert.deepEqual(sugestoesDaTela("#/funil"), sugestoesDaTela("#/orcamentos?estado=enviado"));
  assert.notDeepEqual(sugestoesDaTela("#/funil"), sugestoesDaTela("#/cfo/caixa"));
  const ficha = "#/clientes/00000001-1111-4111-8111-111111111111";
  assert.equal(sugestoesDaTela(ficha, "Residência Marina Costa")[0], "Tudo sobre Residência Marina Costa");
  assert.equal(sugestoesDaTela(ficha, "").length, 3); // ainda carregando
  assert.ok(!sugestoesDaTela("#/orcamentos/novo", "Novo orçamento")[0].startsWith("Tudo sobre"));
});
