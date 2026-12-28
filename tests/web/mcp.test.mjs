import { test } from "node:test";
import assert from "node:assert/strict";
import { criarMcp, faltouCampo, manualDiretorCom, tiposDeRegistro } from "../../apps/web/js/domain/mcp.js";

const semManual = () => ({});
test("escopo consulta não expõe nenhuma ferramenta de escrita; completo expõe", () => {
  const c = criarMcp({ manualDiretor: semManual, escopo: "consulta" }).FERRAMENTAS.map((f) => f.name);
  const t = criarMcp({ manualDiretor: semManual, escopo: "completo" }).FERRAMENTAS.map((f) => f.name);
  assert.ok(!c.some((n) => /^veos_(criar_|registrar_|responder_|rascunho_|preparar_|enviar_|atualizar_|cancelar_|concluir_|email_conta_)/.test(n)));
  assert.ok(c.includes("veos_ler") && c.includes("veos_consultar_precedentes"));
  assert.ok(c.includes("veos_pesquisar_web") && c.includes("veos_registros") && c.includes("veos_emails_recebidos"), "leitura continua no escopo consulta");
  assert.ok(c.includes("veos_mercado") && !c.includes("veos_guardar_mercado") && t.includes("veos_guardar_mercado"), "consulta le a base de mercado; so o completo guarda");
  assert.ok(c.includes("veos_correio_tecnologia") && !c.includes("veos_concluir_correio") && t.includes("veos_concluir_correio"), "consulta le a caixa tecnologia@; so o completo marca como feito");
  assert.ok(c.includes("veos_retorno_dos_pedidos") && !c.some((n) => /^veos_(testar|importar|pedir)_/.test(n)) && t.includes("veos_testar_email_cliente") && t.includes("veos_importar_contas_clientes"), "consulta ve o retorno dos pedidos; testar e importar so no completo");
  assert.ok(t.includes("veos_criar_tarefa") && t.includes("veos_enviar_email") && t.includes("veos_criar_registro") && t.length > c.length);
});
test("tiposDeRegistro: resumo sem setor; detalhe com setor; setor inválido recusado", () => {
  const catalogo = [{ id: "vendas", sigla: "CSO", nome: "Comercial", registros: [{ tipo: "lead", nome: "Lead", estados: ["novo"], estado_inicial: "novo", campos: [{ id: "nome_contato", rotulo: "Nome", tipo: "texto", obrigatorio: true }, { id: "origem", tipo: "opcao", opcoes: ["site"] }] }] }];
  const resumo = tiposDeRegistro(catalogo);
  assert.deepEqual(resumo.setores[0].tipos[0].obrigatorios, ["nome_contato"]);
  const det = tiposDeRegistro(catalogo, { setor: "vendas" });
  assert.deepEqual(det.setores[0].tipos[0].campos[1].opcoes, ["site"]);
  assert.throws(() => tiposDeRegistro(catalogo, { setor: "xx" }), /setor invalido/);
});
test("veos_ler só aceita GET de grupos permitidos", async () => {
  const { responder } = criarMcp({ manualDiretor: semManual });
  const chamadas = [];
  const chamar = async (m, r) => { chamadas.push([m, r]); return { ok: 1 }; };
  const ler = (rota) => responder({ jsonrpc: "2.0", id: 1, method: "tools/call", params: { name: "veos_ler", arguments: { rota } } }, chamar);
  assert.equal((await ler("caixa/dre?mes=2026-10")).result.isError, undefined);
  assert.deepEqual(chamadas, [["GET", "caixa/dre?mes=2026-10"]]);
  for (const ruim of ["conta/mcp", "sistema/usuarios", "mcp-remoto", "entrevista", "../x", "cfo//x", "radarx"]) assert.equal((await ler(ruim)).result.isError, true, ruim);
  assert.equal(chamadas.length, 1);
});
test("manualDiretorCom usa os carregadores recebidos", () => {
  const r = manualDiretorCom({ setor: "vendas" }, () => ({ diretor: { titulo: "T", nome: "N", perfil: "P", principios: [], limites: [] } }), () => null);
  assert.match(r.aviso, /manual ainda nao pesquisado/);
  assert.throws(() => manualDiretorCom({ setor: "xx" }, () => ({}), () => null), /setor invalido/);
});

// ---------------------------------------------------------------- 28/12/2026: contas de todo mês, conversas e e-mails dos clientes
const chamarFerramenta = async (name, args, chamar) => { const r = (await criarMcp({ manualDiretor: semManual }).responder({ jsonrpc: "2.0", id: 1, method: "tools/call", params: { name, arguments: args } }, chamar)).result; return { erro: r.isError === true, texto: r.content[0].text }; };

test("campo que faltou volta com a explicação, as opções e o formato", async () => {
  const t = faltouCampo({ properties: { tipo: { type: "string", description: "o tipo", enum: ["a", "b"] }, itens: { type: "array" } }, required: ["tipo", "itens"] }, ["tipo"]);
  assert.match(t, /Faltou: tipo \(o tipo; opções: a, b\)/); assert.match(t, /"tipo":"a","itens":\[\]/);
  const r = await chamarFerramenta("veos_criar_conta_recorrente", { descricao: "Aluguel" }, async () => ({}));
  assert.ok(r.erro); assert.match(r.texto, /valor/); assert.match(r.texto, /dia_vencimento/);
  assert.match((await chamarFerramenta("veos_criar_cadastro", {}, async () => ({}))).texto, /opções: .*colaborador/);
  assert.match((await chamarFerramenta("veos_criar_tarefa", { titulo: "Ligar" }, async () => ({}))).texto, /opções: direcao/);
});

test("ferramentas novas usam a rota certa e conta a pagar não vira registro", async () => {
  const rotas = [], chamar = async (m, r) => { rotas.push(`${m} ${r}`); return { ok: true }; };
  await chamarFerramenta("veos_email_conta_alexa", { nome: "Costa Azul 1201" }, chamar);
  await chamarFerramenta("veos_cancelar_conta_a_pagar", { id: "11111111-1111-4111-8111-111111111111", motivo: "engano" }, chamar);
  assert.deepEqual(rotas, ["POST email/contas", "POST fluxo/contas-pagar/11111111-1111-4111-8111-111111111111/cancelar"]);
  const solta = await chamarFerramenta("veos_criar_registro", { setor: "financas", tipo: "conta", titulo: "Aluguel", dados: { valor: "8200" } }, chamar);
  assert.ok(solta.erro); assert.match(solta.texto, /veos_criar_conta_recorrente/); assert.equal(rotas.length, 2, "nada foi gravado");
  const consulta = criarMcp({ manualDiretor: semManual, escopo: "consulta" }).FERRAMENTAS.map((f) => f.name);
  for (const n of ["veos_contas_a_pagar", "veos_conversas_diretores", "veos_emails_dos_clientes"]) assert.ok(consulta.includes(n), n);
  for (const n of ["veos_criar_conta_recorrente", "veos_atualizar_conta_recorrente", "veos_cancelar_conta_a_pagar", "veos_email_conta_alexa"]) assert.ok(!consulta.includes(n), n);
});
