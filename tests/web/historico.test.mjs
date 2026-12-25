import { test } from "node:test";
import assert from "node:assert/strict";
import { camposAlterados, linhaHistorico } from "../../apps/web/js/domain/historico.js";

test("histórico: lista os campos tocados, com dados legíveis", () => {
  assert.deepEqual(camposAlterados({ titulo: "x", estado: "novo", prazo: "2026-11-10", dados: { nome_contato: "A", tipo_imovel: "casa" } }), ["título", "prazo", "nome contato", "tipo imovel"]);
  assert.deepEqual(camposAlterados(null), []);
});
test("histórico: texto de criação, mudança de estado e alteração simples", () => {
  const em = "2026-11-05T15:30:00Z";
  assert.match(linhaHistorico({ acao: "criado", para_estado: "novo", mudancas: {}, usuario: "Fernando", em }), /12:30 · Fernando · criado como "Novo"/);
  assert.match(linhaHistorico({ acao: "alterado", de_estado: "novo", para_estado: "em_contato", mudancas: { estado: "em_contato", dados: { proximo_contato: "x" } }, usuario: "Ana", em }), /estado: Novo → Em contato · campos: proximo contato/);
  assert.match(linhaHistorico({ acao: "alterado", de_estado: "novo", para_estado: "novo", mudancas: { titulo: "t" }, usuario: null, em }), /sistema · alterado · campos: título/);
});
test("histórico mostra O QUE mudou: campo = novo valor (data, dinheiro, opção e texto longo legíveis)", () => {
  const em = "2026-12-22T15:30:00Z";
  const l = linhaHistorico({ acao: "alterado", de_estado: "visita", para_estado: "proposta", mudancas: { estado: "proposta", valor: "150000.00", dados: { data_proximo_passo: "2027-01-10", fase_obra: "pronto_reforma", proximo_passo: "Enviar a proposta revisada com o novo escopo de automação" } }, usuario: "Ana", em }, { data_proximo_passo: "Data do próximo passo" });
  assert.match(l, /estado: Visita → Proposta · campos: valor = R\$ 150\.000,00; Data do próximo passo = 10\/01\/2027; fase obra = Pronto ou em reforma; proximo passo = Enviar a proposta revisada com o novo e…/);
});
test("cadastro interno: de → para por campo; criado e arquivado sem diferenças", async () => {
  const { diferencas, linhaHistoricoCadastro } = await import("../../apps/web/js/domain/historico.js");
  assert.deepEqual(diferencas({ nome: "A", validade: "2026-12-01" }, { nome: "A", validade: "2027-12-01", local: "Sala" }), ["validade: 01/12/2026 → 01/12/2027", "local: (vazio) → Sala"]);
  const em = "2026-12-22T15:30:00Z";
  assert.match(linhaHistoricoCadastro({ acao: "atualizado", dados_antes: { nome: "A" }, dados_depois: { nome: "B" }, usuario: "Fernando", em }, { nome: "Nome" }), /Fernando · alterou · Nome: A → B/);
  assert.match(linhaHistoricoCadastro({ acao: "arquivado", usuario: "Fernando", nota: "não usa mais", em }), /arquivou · não usa mais/);
});
