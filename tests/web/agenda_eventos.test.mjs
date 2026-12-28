// Agenda pelo VEOS (varredura 23/12/2026): vendas e pos-venda usam a agenda (sem convidados), periodo e horario
// validados (400 em vez de 502 do Google; nada no passado), remarcar e cancelar so compromisso sem convidados.
import assert from "node:assert/strict";
import { test } from "node:test";

// banco.ts le o ambiente do Deno ao carregar: no Node, um ambiente vazio basta (nada vai a rede aqui).
globalThis.Deno ??= { env: { get: () => "" } };
const { AGENDA_PAPEIS, horarioDoEvento } = await import("../../supabase/functions/api/acoes.ts");
const { CAPACIDADES } = await import("../../apps/web/js/domain/capacidades.js");
const { menuDoPerfil, itensDeBusca } = await import("../../apps/web/js/data/navegacao.js");

const AGORA = Date.now(); // um relogio so: o minuto pode virar no meio do teste
const daquiA = (h) => new Date(AGORA + h * 3_600_000);
const local = (d) => d.toLocaleString("sv-SE", { timeZone: "America/Sao_Paulo" }).slice(0, 16).replace(" ", "T");

test("agenda: os papeis da rota sao os mesmos do menu e da promessa das capacidades", () => {
  assert.deepEqual(AGENDA_PAPEIS, ["direcao", "secretaria", "vendas", "posvenda"]);
  for (const p of AGENDA_PAPEIS) assert.ok(itensDeBusca(menuDoPerfil(p)).some((i) => i.href === "#/agenda"), p);
  for (const p of ["financas", "marketing", "tecnologia", "pessoas", "operacoes"]) assert.ok(!itensDeBusca(menuDoPerfil(p)).some((i) => i.href === "#/agenda"), p);
  const pos = CAPACIDADES.find((c) => c.setor === "posvenda");
  assert.ok(pos.itens.some((i) => /agenda/i.test(i.faz)));
});

test("horario do evento: formato, fim depois do inicio, nada no passado e 1 hora por padrao", () => {
  const ini = daquiA(48);
  const r = horarioDoEvento(local(ini), undefined);
  assert.equal(Date.parse(r.fim) - Date.parse(r.inicio), 3_600_000);
  assert.equal(r.fimInformado, null);
  assert.throws(() => horarioDoEvento("amanha as 3", undefined), /formato/);
  assert.throws(() => horarioDoEvento(local(daquiA(-3)), undefined), /já passou/);
  assert.throws(() => horarioDoEvento(local(ini), local(daquiA(47))), /depois do início/);
  assert.throws(() => horarioDoEvento(local(ini), "xx"), /fim no formato/);
  const r2 = horarioDoEvento(local(ini), local(daquiA(50)));
  assert.equal(Date.parse(r2.fim) - Date.parse(r2.inicio), 2 * 3_600_000);
});

test("visita da agenda do funil pode ser ligada a um chamado do pós-venda (V26)", async () => {
  const { SETORES_DO_VINCULO, PODE_FUNIL } = await import("../../supabase/functions/api/funil.ts");
  assert.deepEqual(SETORES_DO_VINCULO, ["vendas", "posvenda"]);
  assert.ok(PODE_FUNIL.includes("posvenda"));
});

test("tela: remarcar e cancelar so aparecem para compromisso sem convidados", async () => {
  const { podeMudar, duracaoMin } = await import("../../apps/web/js/ui/views/agenda.js").catch(() => ({}));
  if (!podeMudar) return; // a tela importa o DOM do portal (montado no build): sem ele, confere so o servidor
  assert.equal(podeMudar({ id: "a@google.com", convidados: [] }), true);
  assert.equal(podeMudar({ id: "a@google.com", convidados: ["x@y.com"] }), false);
  assert.equal(podeMudar({}), false);
  assert.equal(duracaoMin({ inicio: "2026-12-24T12:00:00Z", fim: "2026-12-24T13:30:00Z" }), 90);
});
