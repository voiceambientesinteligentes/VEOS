// Que ferramentas o modelo recebe em cada mensagem (28/12/2026): poucas, do assunto certo e com o nome que existe.
import { test } from "node:test";
import assert from "node:assert/strict";
import { ASSUNTOS, assuntosDaMensagem, ESCREVE, escolherFerramentas, PROIBIDAS } from "../../supabase/functions/_shared/ia/assuntos.ts";
import { criarMcp } from "../../apps/web/js/domain/mcp.js";

(globalThis as any).Deno ??= { env: { get: () => "" } };
const { ferramentasDoSetor } = await import("../../supabase/functions/_shared/ia/ferramentas.ts");

const mcp = criarMcp({ manualDiretor: () => ({}) }).FERRAMENTAS.map((f: any) => f.name as string);
const todas = new Set<string>([...ferramentasDoSetor("direcao").map((f: any) => f.nome), ...mcp.filter((n) => !PROIBIDAS.test(n)).map((n) => n.replace("veos_", ""))]);
const leitura = new Set([...todas].filter((n) => !ESCREVE.test(n)));
const para = (texto: string, setor = "direcao", anterior = "") => { const assuntos = assuntosDaMensagem(texto, setor, anterior); return { ler: escolherFerramentas({ assuntos, fazer: false, disponiveis: leitura }), fazer: escolherFerramentas({ assuntos, fazer: true, disponiveis: todas }) }; };

test("toda ferramenta citada num assunto existe", () => {
  assert.deepEqual([...new Set(ASSUNTOS.flatMap((a) => a.ferramentas))].filter((n) => !todas.has(n)), []);
});

test("o que a IA nunca faz sozinha fica de fora; lançar conta a pagar não é pagar", () => {
  for (const n of ["veos_enviar_email", "veos_responder_pergunta", "veos_responder_protocolo"]) assert.ok(mcp.includes(n) && PROIBIDAS.test(n), n);
  for (const n of ["veos_criar_conta_a_pagar", "veos_criar_conta_recorrente", "veos_contas_a_pagar", "veos_cancelar_conta_a_pagar"]) assert.ok(mcp.includes(n) && !PROIBIDAS.test(n), n);
});

test("numa pergunta, nenhuma ferramenta que grava; no máximo 18 por vez", () => {
  for (const t of ["tarefa atrasada", "quanto vendemos em 2025?", "o que tenho para pagar?", "bom dia", "como captar arquitetos?"]) {
    const { ler, fazer } = para(t);
    assert.deepEqual(ler.filter((n) => ESCREVE.test(n)), [], t);
    assert.ok(ler.length <= 18 && fazer.length <= 18 && ler.length >= 5, `${t}: ${ler.length}/${fazer.length}`);
  }
});

test("os pedidos reais do dono recebem a ferramenta certa", () => {
  const casos: [string, string, string[]][] = [
    ["você já pode lançar como despesa recorrente 8.200 de aluguel com os vencimentos no último dia do mês", "direcao", ["criar_conta_recorrente", "contas_a_pagar"]],
    ["pode lançar também o valor de r$ 1.900 de veículo mensalmente", "direcao", ["criar_conta_recorrente"]],
    ["marca uma reunião com o fornecedor amanhã às 12:00", "secretaria", ["criar_evento", "agenda"]],
    ["PRECISO DE UM EMAIL VOICE.COSTAAZUL1201 E PRE CONFIGURAÇÃO DA ALEXA PARA UM PROJETO", "tecnologia", ["email_conta_alexa"]],
    ["cadastre o lead Maria, casa na Praia Brava", "vendas", ["criar_lead"]],
    ["teste se o e-mail da Alexa do Costa Azul 1201 está chegando", "tecnologia", ["testar_email_cliente"]],
  ];
  for (const [t, setor, precisa] of casos) for (const n of precisa) assert.ok(para(t, setor).fazer.includes(n), `${t} -> ${n}`);
  const perguntas: [string, string, string[]][] = [
    ["agora pouco foi solicitado para lançar algumas despesas recorrentes, onde foi parar?", "direcao", ["contas_a_pagar", "o_que_foi_feito"]],
    ["abre a estimativa 991 que importei", "tecnologia", ["buscar_orcamentos", "analisar_orcamento"]],
    ["quantos arquitetos tem em Balneário Camboriú", "vendas", ["mercado"]],
    ["chegou o código da Amazon do cliente?", "secretaria", ["emails_dos_clientes"]],
    ["por que não saiu o que eu pedi?", "direcao", ["retorno_dos_pedidos"]],
  ];
  for (const [t, setor, precisa] of perguntas) for (const n of precisa) assert.ok(para(t, setor).ler.includes(n), `${t} -> ${n}`);
});

test("a mensagem anterior ajuda a entender a continuação curta", () => {
  assert.ok(!para("e o do veículo também, 1.900").fazer.includes("criar_conta_recorrente"));
  assert.ok(para("e o do veículo também, 1.900", "direcao", "lança o aluguel como despesa mensal").fazer.includes("criar_conta_recorrente"));
});
