// "Onde foi parar o que eu pedi?": a lista do que a IA gravou para a pessoa (28/12/2026).
import { test } from "node:test";
import assert from "node:assert/strict";
import { listarFeitos, ONDE_VER, ondeVer } from "../../supabase/functions/_shared/ia/feitos.ts";
import { ESCREVE, PROIBIDAS } from "../../supabase/functions/_shared/ia/assuntos.ts";
import { criarMcp } from "../../apps/web/js/domain/mcp.js";

const perguntas = [
  { pergunta: "lança o aluguel de 8.200", criada_em: "2026-12-28T14:00:00Z", execucoes: [{ passos: [{ ferramenta: "contas_a_pagar", ok: true }, { ferramenta: "criar_conta_recorrente", ok: true, argumentos: { descricao: "Aluguel", valor: "8200" }, resultado: { id: "r1" } }] }] },
  { pergunta: "cadastra uma conta", criada_em: "2026-12-27T14:00:00Z", execucoes: [{ passos: [{ ferramenta: "criar_registro", ok: true, argumentos: { setor: "financas", titulo: "Veículo" } }, { ferramenta: "criar_tarefa", ok: false, argumentos: {} }] }] },
  { pergunta: "bom dia", criada_em: "2026-12-26T14:00:00Z" },
];

test("lista só o que foi gravado, com id e a tela onde ver", () => {
  const r = listarFeitos(perguntas);
  assert.equal(r.total, 2, "consulta e tentativa que falhou nao contam");
  assert.deepEqual([r.feitos[0].feito, r.feitos[0].id, r.feitos[0].onde_ver], ["criar_conta_recorrente", "r1", "Financeiro → Contas fixas"]);
  assert.match(r.feitos[0].quando, /28\/12.*11:00/);
  assert.match(String(r.feitos[1].onde_ver), /Órbita → Financeiro.*não entra na agenda nem nas contas/);
});
test("a busca acha pelo que foi pedido ou gravado, sem acento", () => {
  assert.equal(listarFeitos(perguntas, { busca: "veiculo" }).total, 1);
  assert.equal(listarFeitos(perguntas, { busca: "ALUGUEL" }).total, 1);
  assert.equal(listarFeitos(perguntas, { busca: "marciano" }).total, 0);
  assert.equal(listarFeitos(perguntas, { limite: 1 }).feitos.length, 1);
});
test("todas as telas indicadas são de ferramentas que existem e gravam", () => {
  const nomes = new Set(criarMcp({ manualDiretor: () => ({}) }).FERRAMENTAS.map((f: any) => f.name));
  for (const n of Object.keys(ONDE_VER)) assert.ok(nomes.has(`veos_${n}`) && ESCREVE.test(n) && !PROIBIDAS.test(`veos_${n}`), n);
  assert.equal(ondeVer("ferramenta_que_nao_existe"), null);
});
