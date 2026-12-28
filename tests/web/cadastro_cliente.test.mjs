// Cadastro completo do cliente: checklist que se marca sozinho, dados validados, orcamento de terceiros comparado e a conversa.
import { test } from "node:test";
import assert from "node:assert/strict";
import { checklistDoCliente, compararTerceiros, ITENS_CADASTRO, juntarPessoas, normalizarCadastro, normalizarDetalhe, normalizarDispensados, TERCEIROS, TIPOS_ARQUIVO_CLIENTE, TIPOS_DO_TECNICO } from "../../apps/web/js/domain/cadastro_cliente.js";
import { guardarCadastro, verChecklist } from "../../apps/web/js/domain/cadastro_fluxos.js";
import { onboardingCliente } from "../../apps/web/js/domain/fluxos.js";
import { escolherOpcao, FASES_OBRA, normalizarCliente, ORIGENS, TIPOS_IMOVEL } from "../../apps/web/js/domain/clientes.js";

const CLI = { id: "99999999-9999-4999-8999-999999999999", tipo: "pf", nome: "Cliente TESTE", telefone: "47999990000" };
const item = (r, id) => r.etapas.flatMap((e) => e.itens).find((i) => i.id === id);

test("cada item tem etapa, origem e pergunta pronta, sem repetir", () => {
  assert.equal(new Set(ITENS_CADASTRO.map((i) => i.id)).size, ITENS_CADASTRO.length);
  for (const i of ITENS_CADASTRO) { assert.ok(i.pergunta.endsWith("?") || i.pergunta.endsWith("."), i.id); for (const t of i.tipos ?? []) assert.ok(TIPOS_ARQUIVO_CLIENTE.includes(t), t); }
  assert.ok(!TIPOS_DO_TECNICO.some((t) => [TERCEIROS, "Contrato", "Documento"].includes(t)), "quem instala não vê contrato, documento nem orçamento de terceiros");
});

test("marca sozinho o que já existe e separa o que falta agora do que é para depois", () => {
  const novo = checklistDoCliente({ cliente: CLI });
  assert.equal(novo.etapa_atual, "Primeiro contato");
  assert.equal(item(novo, "telefone").estado, "ok");
  assert.ok(novo.falta_agora.some((i) => i.id === "email") && !novo.falta_agora.some((i) => i.id === "planta") && novo.falta_depois.some((i) => i.id === "planta"));
  const r = checklistDoCliente({ cliente: { ...CLI, cadastro: { area_m2: "320", pessoas: [{ papel: "arquiteto", nome: "Bia", telefone: "4788" }], dispensados: { terceiros: { em: "2026-12-25" } } } }, arquivos: [{ tipo: "Planta", nome: "p.pdf" }, { tipo: "Contrato", nome: "c.pdf", arquivado: true }] });
  assert.equal(r.etapa_atual, "Visita e projeto");
  assert.deepEqual(["planta", "area_m2", "arquiteto", "terceiros", "contrato"].map((i) => item(r, i).estado), ["ok", "ok", "ok", "dispensado", "falta"]);
  assert.equal(item(r, "arquiteto").valor, "Bia · 4788");
  assert.ok(!r.falta_agora.some((i) => ["terceiros", "cep"].includes(i.id)), "dispensado e opcional não contam como falta");
});

test("casa, conta da Alexa e backup vêm da instalação", () => {
  const casa = (x) => ({ codigo: "INS-1", etapa: "Instalada", equipamentos: 3, usa_alexa: true, conta_alexa: "a@exemplo.invalid", backup: { estado: "incompleto", faltas: ["x", "y", "z"] }, ...x });
  const r = checklistDoCliente({ cliente: CLI, instalacoes: [casa()], pedidos: [{ numero: "PED-1" }], orcamentos: [{ estado: "aceito" }] });
  assert.equal(r.etapa_atual, "Entrega");
  assert.deepEqual([item(r, "conta_alexa").estado, item(r, "backup").estado, item(r, "backup").aviso], ["ok", "falta", "INS-1: falta x; y e mais 1"]);
  assert.equal(item(checklistDoCliente({ cliente: CLI, instalacoes: [casa({ usa_alexa: false })] }), "conta_alexa"), undefined, "casa sem Alexa não pede conta");
  assert.equal(item(checklistDoCliente({ cliente: CLI, instalacoes: [casa({ backup: { estado: "completo", faltas: [] } }), casa()] }), "backup").estado, "falta", "duas casas: as duas precisam");
  assert.ok(item(checklistDoCliente({ cliente: { ...CLI, tipo: "pj" } }), "representante") && !item(checklistDoCliente({ cliente: CLI }), "representante"));
});

test("dados: datas, números, CEP, sim ou não; vazio apaga; campo desconhecido é recusado", () => {
  const { dados, erros } = normalizarCadastro({ nascimento: "05/03/1980", area_m2: "1.250,5 m²", cep: "88330000", autoriza_imagem: "Não", moradores: "", pessoas: [{ papel: "x", nome: "Zé" }, {}] });
  assert.deepEqual([erros, dados], [[], { nascimento: "1980-03-05", area_m2: "1250.5", cep: "88330-000", autoriza_imagem: "nao", moradores: null, pessoas: [{ papel: "outro", nome: "Zé", telefone: "", email: "" }] }]);
  assert.equal(normalizarCadastro({ area_m2: "1.250" }).dados.area_m2, "1250");
  assert.match(normalizarCadastro({ senha: "1", nascimento: "31/02/2000", cep: "12" }).erros.join(" "), /desconhecido: senha.*data inválida.*8 números/);
  assert.deepEqual(normalizarDispensados({ terceiros: true, planta: false, zz: true }, { hoje: "2026-12-25", por: "Ana" }), { terceiros: { em: "2026-12-25", por: "Ana" }, planta: null });
});

test("pessoas: completa quem já existe e aceita o papel escrito por extenso", () => {
  const l = juntarPessoas([{ papel: "arquiteto", nome: "Bia", telefone: "", email: "" }], [{ papel: "arquiteto", telefone: "4788" }, { papel: "Eletricista", nome: "Zé" }, { papel: "arquiteto", nome: "Outra" }]);
  assert.deepEqual(l.map((p) => [p.papel, p.nome, p.telefone]), [["arquiteto", "Bia", "4788"], ["eletricista", "Zé", ""], ["arquiteto", "Outra", ""]]);
});

test("orçamento de terceiros: valor em português e comparação com o orçamento que vale", () => {
  assert.deepEqual(normalizarDetalhe({ empresa: " X ", valor: "R$ 100.000,00", data: "10/12/2026", hack: 1 }), { empresa: "X", valor: 100000, data: "2026-12-10" });
  const a = [{ tipo: TERCEIROS, nome: "a", detalhe: { empresa: "X", valor: 100000 } }, { tipo: TERCEIROS, nome: "b", arquivado: true, detalhe: { valor: 1 } }];
  const [r, ...resto] = compararTerceiros(a, [{ estado: "rascunho", valor_total: "1.00" }, { estado: "enviado", numero: "ORV-1", valor_total: "112000.00" }]);
  assert.deepEqual([r.diferenca_pct, r.nosso_numero, resto.length], [12, "ORV-1", 0]);
  assert.match(r.texto, /12% acima/);
  assert.equal(compararTerceiros(a, [])[0].diferenca_pct, null);
});

// ---- conversa
const falsa = () => {
  const chamadas = []; let cadastro = {};
  const chamar = async (m, rota, corpo) => {
    chamadas.push([m, rota, corpo]);
    if (m === "GET" && rota.startsWith("comercial/clientes?")) return { clientes: [{ id: CLI.id, codigo: "CLI-1", nome: "Cliente TESTE" }, { id: "x", codigo: "CLI-2", nome: "Cliente TESTE Dois" }] };
    if (m === "GET") return { cadastro, arquivos: [], comparacao: [], instalacoes: [], checklist: checklistDoCliente({ cliente: CLI, cadastro }) };
    if (rota.endsWith("/cadastro")) { const { dados, erros } = normalizarCadastro(corpo.cadastro ?? {}); if (erros.length) throw new Error(erros.join(" ")); cadastro = { ...cadastro, ...dados }; return { cadastro }; }
    return {};
  };
  return { chamar, chamadas };
};

test("conversa: cada coisa vai para o lugar certo e um campo inválido não derruba os outros", async () => {
  const f = falsa(), r = await guardarCadastro({ cliente: "cliente teste", dados: { email: "a@exemplo.invalid", area_m2: "300", cep: "1", signo: "leão" }, pessoas: [{ papel: "arquiteto", nome: "Bia" }], orcamentos_de_terceiros: [{ empresa: "X", valor: "1000" }], links: [{ tipo: "Planta", link: "https://exemplo.invalid/p" }] }, f.chamar);
  const posts = f.chamadas.filter(([m]) => m === "POST");
  assert.deepEqual(posts[0].slice(1), [`comercial/clientes/${CLI.id}`, { email: "a@exemplo.invalid" }]);
  assert.equal(posts.filter(([, rota]) => rota.endsWith("/arquivos")).length, 2);
  assert.ok(r.feito.includes("área (m²)") && r.feito.includes("pessoas"));
  assert.match(r.problemas.join(" "), /signo.*CEP/);
  assert.ok(r.perguntar_agora.length <= 3 && r.perguntar_agora.length > 0);
  assert.equal((await verChecklist({ cliente: "clien" }, f.chamar)).precisa_escolher, true);
  assert.equal((await verChecklist({ cliente: "CLI-1" }, f.chamar)).cliente_id, CLI.id);
});

test("cliente novo em uma frase já devolve o que falta perguntar", async () => {
  const chamar = async (m, rota) => {
    if (rota.startsWith("comercial/clientes?")) return { clientes: [] };
    if (rota === "comercial/clientes") return { id: CLI.id, codigo: "CLI-1" };
    if (rota === "email/contas") return { ok: true, email_da_voice: "cliente@voiceambientesinteligentes.com", cliente: CLI };
    if (rota.endsWith("/cadastro")) return { checklist: checklistDoCliente({ cliente: CLI }) };
    return { registros: [] };
  };
  const r = await onboardingCliente({ nome: "Cliente TESTE", telefone: "47999990000" }, chamar);
  assert.ok(r.dados.cadastro.perguntar_agora.length === 5 && r.dados.cadastro.falta_agora.includes("E-mail"));
});

test("opcao falada vira a opcao certa; na duvida, avisa em vez de chutar", () => {
  assert.equal(escolherOpcao(TIPOS_IMOVEL, "casa"), "casa_alto_padrao");
  assert.equal(escolherOpcao(TIPOS_IMOVEL, "Casa de praia"), "casa_campo_praia");
  assert.equal(escolherOpcao(FASES_OBRA, "obra pronta"), "pronto_reforma");
  assert.equal(escolherOpcao(ORIGENS, "indicação de arquiteta"), "indicacao_arquiteto");
  assert.equal(escolherOpcao(ORIGENS, "indicação"), null);
  for (const [l] of [[TIPOS_IMOVEL], [FASES_OBRA], [ORIGENS]]) for (const [k, r] of l) { assert.equal(escolherOpcao(l, k), k); assert.equal(escolherOpcao(l, r), k); }
  assert.match(normalizarCliente({ origem: "indicação" }, { parcial: true }).erros[0], /Como chegou: escolha entre Indicação de arquiteto/);
});

test("pela conversa, um campo errado nao derruba os vizinhos", async () => {
  const gravados = {}, chamar = async (m, rota, corpo) => {
    if (m === "GET") return { checklist: checklistDoCliente({ cliente: { nome: "Casa TESTE", ...gravados } }), cadastro: {}, arquivos: [], instalacoes: [], comparacao: [] };
    if (corpo.email === "errado" || corpo.cadastro?.entrega_prevista) throw new Error("dado inválido");
    Object.assign(gravados, corpo.cadastro ?? corpo); return { ok: true };
  };
  const r = await guardarCadastro({ cliente: "11111111-1111-4111-8111-111111111111", dados: { cidade: "Itajaí", email: "errado", moradores: "Casal", entrega_prevista: "sem data" } }, chamar);
  assert.equal(gravados.cidade, "Itajaí"); assert.equal(gravados.moradores, "Casal"); assert.equal(r.problemas.length, 2); assert.deepEqual(r.feito, ["cidade", "quem mora na casa"]);
});
