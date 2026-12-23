import assert from "node:assert/strict";
import { test } from "node:test";
import { buscar, buscarSolto } from "../../apps/web/js/domain/busca.js";
import { itensDeBusca, menuDoPerfil } from "../../apps/web/js/data/navegacao.js";

const itens = itensDeBusca(menuDoPerfil("direcao"));
const achou = (q) => buscar(q, itens, 8).map((i) => i.href);

test("busca global: 'email' (com ou sem hifen) acha as telas de e-mail, nao 'Nada encontrado'", () => {
  for (const q of ["email", "e-mail", "EMAIL", "emails"]) {
    const r = achou(q);
    assert.ok(r.includes("#/email") && r.includes("#/mensagens") && r.includes("#/modelos"), `${q}: ${r}`);
  }
});

test("busca global: funcoes pelos sinonimos (alexa, codigo da amazon, whatsapp, aprovar orcamento, cliente)", () => {
  assert.ok(achou("alexa").includes("#/alexa"));
  assert.ok(achou("codigo amazon").includes("#/email"));
  assert.ok(achou("whatsapp").includes("#/whatsapp"));
  assert.ok(achou("aprovar orcamento").includes("#/orcamentos"));
  assert.ok(achou("cliente").includes("#/clientes"));
  assert.ok(achou("como comandar").includes("#/manual-dono"));
  assert.ok(buscarSolto("onde vejo os emails que chegaram", itens, 5).some((i) => i.href === "#/email"));
});
