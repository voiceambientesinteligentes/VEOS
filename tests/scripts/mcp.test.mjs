import assert from "node:assert/strict";
import { test } from "node:test";

import { FERRAMENTAS, responder } from "../../scripts/mcp/ferramentas.mjs";

test("initialize e tools/list", async () => {
  const i = await responder({ jsonrpc: "2.0", id: 1, method: "initialize", params: { protocolVersion: "2025-06-18" } }, null);
  assert.equal(i.result.serverInfo.name, "veos");
  assert.match(i.result.instructions, /veos_consultar_precedentes/);
  // os aplicativos cortam este texto perto de 4.000 letras: a regra numero 1 vem no comeco e tudo cabe
  assert.ok(i.result.instructions.length <= 4000, String(i.result.instructions.length));
  assert.match(i.result.instructions.slice(0, 700), /NENHUM PEDIDO SEM RETORNO[\s\S]*veos_pedir_funcao_nova/);
  const citadas = [...i.result.instructions.matchAll(/veos_[a-z_]+/g)].map((m) => m[0]);
  assert.deepEqual([...new Set(citadas)].filter((n) => !FERRAMENTAS.some((f) => f.name === n)), [], "ferramenta citada e que nao existe");
  const l = await responder({ jsonrpc: "2.0", id: 2, method: "tools/list" }, null);
  assert.equal(l.result.tools.length, FERRAMENTAS.length);
  assert.ok(l.result.tools.every((t) => t.inputSchema.properties.pedido_do_dono && !(t.inputSchema.required ?? []).includes("pedido_do_dono")), "toda ferramenta pede as palavras do dono, sem obrigar");
  assert.ok(l.result.tools.every((t) => t.inputSchema.type === "object" && !("rota" in t)));
  assert.equal(await responder({ jsonrpc: "2.0", method: "notifications/initialized" }, null), null);
});

test("tools/call passa pela API e nunca cria decisao", async () => {
  const chamadas = [];
  const chamar = async (m, r, c) => { chamadas.push([m, r, c]); return { ok: true }; };
  const r = await responder({ jsonrpc: "2.0", id: 3, method: "tools/call", params: { name: "veos_consultar_precedentes", arguments: { termos: "desconto margem", setor: "vendas" } } }, chamar);
  assert.deepEqual(chamadas[0], ["POST", "biblioteca/consultar", { termos: "desconto margem", setor: "vendas", referencia: undefined, contexto: "mcp" }]);
  assert.equal(r.result.isError, undefined);
  const ideia = FERRAMENTAS.find((f) => f.name === "veos_registrar_ideia_ou_proposta");
  assert.deepEqual(ideia.inputSchema.properties.tipo.enum, ["ideia", "proposta"]);
  const falta = await responder({ jsonrpc: "2.0", id: 4, method: "tools/call", params: { name: "veos_pedido", arguments: {} } }, chamar);
  assert.equal(falta.result.isError, true);
  const erro = await responder({ jsonrpc: "2.0", id: 5, method: "tools/call", params: { name: "veos_painel", arguments: {} } }, async () => { throw new Error("somente direção e finanças"); });
  assert.match(erro.result.content[0].text, /somente direção/);
  const desconhecida = await responder({ jsonrpc: "2.0", id: 6, method: "tools/call", params: { name: "apagar_tudo" } }, chamar);
  assert.equal(desconhecida.error.code, -32602);
});

test("manual do diretor: setor invalido recusado; sem manual devolve o perfil", async () => {
  const r = await responder({ jsonrpc: "2.0", id: 9, method: "tools/call", params: { name: "veos_manual_diretor", arguments: { setor: "inexistente" } } }, null);
  assert.equal(r.result.isError, true);
  const m = await responder({ jsonrpc: "2.0", id: 10, method: "tools/call", params: { name: "veos_manual_diretor", arguments: { setor: "marketing", pedido: "campanha para arquitetos" } } }, null);
  assert.ok(!m.result.isError, m.result.content[0].text);
  const d = JSON.parse(m.result.content[0].text);
  assert.ok(d.diretor.nome);
});

test("ferramentas de criação: só cadastram e fazem rascunho, passam pela API e exigem os campos obrigatórios", async () => {
  const chamadas = [];
  const chamar = async (m, r, c) => { chamadas.push([m, r, c]); return m === "GET" && r.startsWith("fluxo/contas-pagar") ? { contas: [] } : { id: "x" }; };
  const call = (name, args) => responder({ jsonrpc: "2.0", id: 1, method: "tools/call", params: { name, arguments: args } }, chamar);
  const nomes = FERRAMENTAS.map((f) => f.name);
  for (const n of ["veos_criar_cliente", "veos_criar_orcamento_rascunho", "veos_criar_conta_a_pagar", "veos_criar_fornecedor", "veos_criar_contrato_suporte", "veos_clientes", "veos_fornecedores"]) assert.ok(nomes.includes(n), n);
  // nenhuma ferramenta paga, aceita, aprova ou decide; a unica que envia e o e-mail, e so com confirmado=true (decisao de 10/11/2026)
  assert.ok(!nomes.some((n) => /pagar_conta|aceitar|aprovar|confirmar_pedido|decisao/.test(n)), nomes.join(","));
  assert.deepEqual(nomes.filter((n) => /enviar/.test(n)), ["veos_enviar_email"]);
  assert.equal((await call("veos_criar_cliente", {})).result.isError, true);
  await call("veos_criar_cliente", { nome: "Cliente TESTE", telefone: "47999998888" });
  await call("veos_criar_conta_a_pagar", { descricao: "Frete", fornecedor: "Transp", categoria: "frete", vencimento: "2026-12-10", valor: "1.350" });
  await call("veos_criar_orcamento_rascunho", { cliente_nome: "Cliente TESTE", valor_total: "100.00", itens: [{ tipo: "servico", nome: "Visita", quantidade: "1", preco_unit: "100.00" }] });
  // a conta a pagar primeiro confere se ja nao foi lancada; "1.350" falado e mil trezentos e cinquenta
  assert.deepEqual(chamadas.map((c) => [c[0], c[1]]), [["POST", "comercial/clientes"], ["GET", "fluxo/contas-pagar?estado=aberta"], ["POST", "fluxo/contas-pagar"], ["POST", "comercial/orcamentos"]]);
  assert.equal(chamadas[2][2].valor, "1350.00");
  assert.equal(chamadas[3][2].itens[0].tipo, "servico");
  await call("veos_clientes", { busca: "Silva & Filhos" });
  assert.equal(chamadas[4][1], "comercial/clientes?busca=Silva%20%26%20Filhos");
});

test("IA que executa: registros de qualquer setor, pesquisa, contatos e e-mail com confirmação explícita", async () => {
  const chamadas = [];
  const chamar = async (m, r, c) => { chamadas.push([m, r, c]); return { id: "x" }; };
  const call = (name, args) => responder({ jsonrpc: "2.0", id: 1, method: "tools/call", params: { name, arguments: args } }, chamar);
  // tipos de registro vem do catalogo (local, sem API)
  const tipos = JSON.parse((await call("veos_tipos_de_registro", { setor: "posvenda" })).result.content[0].text);
  assert.ok(tipos.setores[0].tipos.some((t) => t.tipo === "chamado" && t.campos.some((c) => c.id === "prioridade" && c.opcoes?.length)));
  assert.equal(chamadas.length, 0);
  await call("veos_criar_registro", { setor: "posvenda", tipo: "chamado", titulo: "Wi-Fi lento", dados: { cliente_nome: "João" } });
  assert.deepEqual(chamadas.at(-1), ["POST", "registros", { setor: "posvenda", tipo: "chamado", titulo: "Wi-Fi lento", dados: { cliente_nome: "João" } }]);
  await call("veos_registros", { setor: "vendas", tipo: "parceiro", busca: "studio" });
  assert.equal(chamadas.at(-1)[1], "setor/vendas?tipo=parceiro&busca=studio&limite=30");
  await call("veos_pesquisar_web", { consulta: "arquitetura Itajaí" });
  assert.equal(chamadas.at(-1)[1], "pesquisa/web?q=arquitetura+Itaja%C3%AD");
  await call("veos_encontrar_contatos", { busca: "escritório de arquitetura em Itajaí", quantidade: "3" });
  assert.deepEqual(chamadas.at(-1), ["POST", "pesquisa/contatos", { busca: "escritório de arquitetura em Itajaí", quantidade: 3 }]);
  await call("veos_preparar_email", { para: "contato@studio.com.br", assunto: "Café técnico", corpo: "Olá", tipo: "prospeccao", alvo: { nome: "Studio" } });
  assert.equal(chamadas.at(-1)[1], "mensagens");
  assert.equal(chamadas.at(-1)[2].canal, "email");
  assert.equal(chamadas.at(-1)[2].origem, "mcp:veos");
  // produto do catalogo com foto no e-mail: a busca leve e a lista repassada ao rascunho
  await call("veos_buscar_produtos", { busca: "sensor de presença" });
  assert.deepEqual(chamadas.at(-1).slice(0, 2), ["GET", "produtos/vitrine?busca=sensor+de+presen%C3%A7a"]);
  await call("veos_preparar_email", { para: "contato@studio.com.br", assunto: "Novidade", corpo: "Olá", produtos: [{ codigo: "PRD-0121", destaque: "Não apaga a luz" }] });
  assert.deepEqual(chamadas.at(-1)[2].produtos, [{ codigo: "PRD-0121", destaque: "Não apaga a luz" }]);
  // enviar: sem confirmado=true NAO chega a API
  const n = chamadas.length;
  const sem = await call("veos_enviar_email", { mensagem_id: "0b5e8f1a-1111-4222-8333-444455556666", confirmado: false });
  assert.equal(sem.result.isError, true);
  assert.match(sem.result.content[0].text, /não confirmado/);
  assert.equal(chamadas.length, n);
  await call("veos_enviar_email", { mensagem_id: "0b5e8f1a-1111-4222-8333-444455556666", confirmado: true });
  assert.deepEqual(chamadas.at(-1), ["POST", "mensagens/0b5e8f1a-1111-4222-8333-444455556666/enviar", { confirmacao: "mcp" }]);
  // agenda: convidados so com confirmado (o servidor recusa sem); a ferramenta repassa o flag
  await call("veos_criar_evento", { titulo: "Café técnico", inicio: "2026-11-12T15:00", convidados: ["a@b.com"] });
  assert.equal(chamadas.at(-1)[2].confirmado, false);
});

test("veos_pedir_funcao_nova abre uma demanda [FUNÇÃO NOVA] em Tecnologia para o Claude Code", async () => {
  const chamadas = [];
  const chamar = async (m, r, c) => { chamadas.push([m, r, c]); return { id: "x" }; };
  const call = (name, args) => responder({ jsonrpc: "2.0", id: 1, method: "tools/call", params: { name, arguments: args } }, chamar);
  assert.ok(FERRAMENTAS.some((f) => f.name === "veos_pedir_funcao_nova"));
  assert.equal((await call("veos_pedir_funcao_nova", { pedido: "só o pedido" })).result.isError, true); // falta o_que_faltou
  await call("veos_pedir_funcao_nova", { pedido: "mande o resumo\ndo dia por e-mail às 8h", o_que_faltou: "não existe agendamento de resumo" });
  assert.deepEqual([chamadas[0][0], chamadas[0][1]], ["POST", "gestao/demandas"]);
  assert.equal(chamadas[0][2].tipo, "solicitacao");
  assert.equal(chamadas[0][2].setor_id, "tecnologia");
  assert.equal(chamadas[0][2].titulo, "[FUNÇÃO NOVA] mande o resumo do dia por e-mail às 8h");
  assert.match(chamadas[0][2].descricao, /O QUE FALTOU: não existe agendamento/);
});

test("MCP ampliado (22/12): funil, atividades, cadastros internos e demandas pela API; nada paga, aceita ou envia", async () => {
  const chamadas = [];
  const chamar = async (m, r, c) => { chamadas.push([m, r, c]); return { id: "x" }; };
  const call = (name, args) => responder({ jsonrpc: "2.0", id: 1, method: "tools/call", params: { name, arguments: args } }, chamar);
  const nomes = FERRAMENTAS.map((f) => f.name);
  for (const n of ["veos_funil", "veos_criar_lead", "veos_criar_negocio", "veos_criar_atividade", "veos_atualizar_atividade", "veos_cadastros_tipos", "veos_cadastros", "veos_criar_cadastro", "veos_demandas", "veos_criar_demanda"]) assert.ok(nomes.includes(n), n);
  assert.equal((await call("veos_criar_lead", { nome_contato: "Ana TESTE" })).result.isError, true); // falta telefone, origem, imóvel
  await call("veos_criar_lead", { nome_contato: "Ana TESTE", telefone: "47999990000", origem: "instagram", tipo_imovel: "casa_alto_padrao" });
  await call("veos_criar_negocio", { cliente_nome: "Ana TESTE", tipo_imovel: "casa_alto_padrao", fase_obra: "acabamento", valor_estimado: "150000.00", proximo_passo: "Visita", data_proximo_passo: "2027-01-10" });
  await call("veos_criar_atividade", { tipo: "visita", titulo: "Visita TESTE", data: "2027-01-10", hora: "14:00", lembrete_min: "sem" });
  await call("veos_atualizar_atividade", { id: "11111111-1111-1111-1111-111111111111", acao: "feita", resultado: "ok" });
  await call("veos_atualizar_atividade", { id: "11111111-1111-1111-1111-111111111111", acao: "reagendar", data: "2027-01-11", hora: "10:00" });
  await call("veos_cadastros", { tipo: "equipamento" });
  await call("veos_criar_cadastro", { tipo: "equipamento", dados: { nome: "Furadeira TESTE" } });
  await call("veos_criar_demanda", { tipo: "tarefa", titulo: "Conferir estoque TESTE", setor_id: "operacoes" });
  await call("veos_demandas", {});
  assert.deepEqual(chamadas.map((c) => [c[0], c[1]]), [["POST", "registros"], ["POST", "registros"], ["POST", "funil/atividades"], ["POST", "funil/atividades/11111111-1111-1111-1111-111111111111"],
    ["POST", "funil/atividades/11111111-1111-1111-1111-111111111111"], ["GET", "cadastros/lista?tipo=equipamento&estado=ativo"], ["POST", "cadastros"], ["POST", "gestao/demandas"], ["GET", "gestao/demandas?visao=minhas"]]);
  assert.deepEqual([chamadas[0][2].setor, chamadas[0][2].tipo, chamadas[0][2].titulo], ["vendas", "lead", "Ana TESTE"]);
  assert.equal(chamadas[1][2].tipo, "oportunidade");
  assert.equal(chamadas[1][2].valor, "150000.00");
  assert.equal(chamadas[2][2].lembrete_min, null);
  assert.deepEqual(chamadas[3][2], { acao: "feita", resultado: "ok" });
  assert.deepEqual(chamadas[4][2], { data: "2027-01-11", hora: "10:00" });
  assert.ok(!nomes.some((n) => /pagar_conta|aceitar|aprovar|confirmar_pedido|decisao/.test(n)));
  assert.deepEqual(nomes.filter((n) => /enviar/.test(n)), ["veos_enviar_email"]);
});

test("vigia de pedidos: só avisa [FUNÇÃO NOVA] abertas e ainda não vistas", async () => {
  const { pedidosNovos } = await import("../../scripts/mcp/vigia-pedidos.mjs");
  const lista = [
    { id: "a", codigo: "DEM-00001", titulo: "[FUNÇÃO NOVA] resumo às 8h", estado: "triagem", prioridade: "alta" },
    { id: "b", titulo: "[FUNÇÃO NOVA] já feito", estado: "encerrada" },
    { id: "c", titulo: "Conferir estoque", estado: "triagem" },
    { id: "d", titulo: "[FUNÇÃO NOVA] visto", estado: "triagem" },
  ];
  const r = pedidosNovos(lista, new Set(["d"]));
  assert.deepEqual(r.map((x) => x.id), ["a"]);
  assert.match(r[0].linha, /PEDIDO NOVO DEM-00001 \(alta\): resumo às 8h/);
  const { protocolosNovos } = await import("../../scripts/mcp/vigia-pedidos.mjs");
  const s = (id) => ({ id, modelo: "TV X", funcao: "volume", instalacao: { codigo: "INS-00001", modo: "Zigbee local", imovel: { nome: "Casa da Ana" } } });
  const p = protocolosNovos([s("x"), s("y")], new Set(["y"]));
  assert.deepEqual(p.map((x) => x.id), ["x"]);
  assert.match(p[0].linha, /PROTOCOLO FALTANDO INS-00001 \(Zigbee local\): TV X · volume \[pedido x\]/);
  assert.ok(!p[0].linha.includes("Ana"));
});

test("painel por ano e base de mercado: rotas certas, leitura no escopo consulta e guardar só no completo", async () => {
  const chamadas = [];
  const chamar = async (...a) => { chamadas.push(a.slice(0, 2).join(" ")); return { ok: true }; };
  const call = (name, args) => responder({ jsonrpc: "2.0", id: 1, method: "tools/call", params: { name, arguments: args } }, chamar);
  await call("veos_painel", {});
  await call("veos_painel", { ano: "2025" });
  await call("veos_painel", { de: "2025-03-01", ate: "2025-06-30" });
  await call("veos_mercado", { municipios: "BC e Itajaí", listar: true });
  await call("veos_pesquisar_web", { consulta: "arquitetura Itajaí", quantidade: "40", variacoes: ["alto padrão", "casacor"] });
  await call("veos_guardar_mercado", { itens: [{ nome: "X" }], fonte: "pesquisa" });
  assert.deepEqual(chamadas, ["GET painel", "GET painel?ano=2025", "GET painel?de=2025-03-01&ate=2025-06-30", "GET prospeccao/mercado?municipios=BC+e+Itaja%C3%AD&listar=1", "GET pesquisa/web?q=arquitetura+Itaja%C3%AD&n=40&v=alto%20padr%C3%A3o&v=casacor", "POST prospeccao/mercado"]);
  assert.equal((await call("veos_guardar_mercado", { itens: [] , fonte: "" })).result.isError, true, "sem fonte nao guarda");
  const l = await responder({ jsonrpc: "2.0", id: 2, method: "tools/list" }, null);
  assert.match(l.result.tools.find((t) => t.name === "veos_pesquisar_web").description, /AMOSTRA/);
});

test("vigia: e-mail novo em tecnologia@ aparece uma vez; feito e aviso automatico ficam de fora", async () => {
  const { mensagensNovas } = await import("../../scripts/mcp/vigia-pedidos.mjs");
  const m = (id, x = {}) => ({ id, assunto: `pedido ${id}`, tipo: "mensagem", estado: "nova", anexos: [], ...x });
  const r = mensagensNovas([m("a", { anexos: ["foto.png"] }), m("b"), m("c", { estado: "feita" }), m("d", { tipo: "aviso" })], new Set(["b"]));
  assert.deepEqual(r.map((x) => x.id), ["a"]);
  assert.match(r[0].linha, /tecnologia@: pedido a · 1 anexo\(s\) \[mensagem a\]/);
  assert.deepEqual(mensagensNovas(undefined, new Set()), []);
});

test("fila do Claude Code: --uma-vez mostra tudo o que está aberto, mesmo o que outra sessão já leu ou começou", async () => {
  const { tudoAberto } = await import("../../scripts/mcp/vigia-pedidos.mjs");
  const d = (id, estado, x = {}) => ({ id, codigo: `DEM-${id}`, titulo: `[FUNÇÃO NOVA] pedido ${id}`, estado, ...x });
  const r = tudoAberto({ demandas: [d("a", "triagem"), d("b", "andamento"), d("c", "bloqueada", { bloqueio_motivo: "falta a lista" }), d("e", "encerrada"), { id: "f", titulo: "Conferir estoque", estado: "andamento" }],
    solicitacoes: [{ id: "p", modelo: "TV X", funcao: "volume" }], mensagens: [{ id: "m", assunto: "ajuste", tipo: "mensagem", estado: "nova" }] });
  assert.deepEqual(r.map((x) => x.id), ["a", "b", "c", "p", "m"]);
  assert.match(r[1].linha, /^COMEÇADO E NÃO TERMINADO DEM-b: pedido b \[id b\]$/);
  assert.match(r[2].linha, /^ESPERANDO DEM-c: pedido c · falta a lista/);
  assert.deepEqual(tudoAberto({}), []);
});

test("nenhum pedido sem retorno: as palavras do dono não vão para a API, e a falha ensina o próximo passo", async () => {
  const { motivoDoErro } = await import("../../apps/web/js/domain/mcp.js");
  const chamadas = [], call = (name, args, chamar = async (m, r, c) => { chamadas.push([m, r, c]); return { id: "x" }; }) => responder({ jsonrpc: "2.0", id: 1, method: "tools/call", params: { name, arguments: args } }, chamar);
  await call("veos_criar_cliente", { nome: "Cliente TESTE", pedido_do_dono: "cadastra o cliente TESTE" });
  assert.deepEqual(chamadas[0], ["POST", "comercial/clientes", { nome: "Cliente TESTE" }]);
  const erro = (await call("veos_painel", {}, async () => { throw new Error("somente direção e finanças"); })).result;
  assert.equal(erro.isError, true);
  assert.match(erro.content[0].text, /O QUE FAZER: [\s\S]*veos_pedir_funcao_nova[\s\S]*não pare calado/);
  assert.equal(motivoDoErro(erro.content[0].text), "Erro do VEOS: somente direção e finanças", "no registro fica só o motivo");
  assert.match((await call("veos_pedido", {})).result.content[0].text, /Faltou:[\s\S]*pergunte a ele só isso/);
});

test("ferramentas de 28/12: retorno dos pedidos, teste de chegada e contas que já existiam", async () => {
  const chamadas = [], call = (name, args) => responder({ jsonrpc: "2.0", id: 1, method: "tools/call", params: { name, arguments: args } }, async (m, r, c) => { chamadas.push([m, r, c]); return { ok: true }; });
  await call("veos_retorno_dos_pedidos", {});
  await call("veos_testar_email_cliente", { endereco: "costaazul1201@voiceambientesinteligentes.com" });
  await call("veos_importar_contas_clientes", { contas: [{ email: "voice.costaazul1201@gmail.com" }] });
  assert.deepEqual(chamadas, [["GET", "gestao/pedidos", undefined], ["POST", "email/contas/testar", { endereco: "costaazul1201@voiceambientesinteligentes.com" }], ["POST", "email/contas/importar", { contas: [{ email: "voice.costaazul1201@gmail.com" }], so_conferir: false }]]);
});
