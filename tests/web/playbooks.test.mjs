import { test } from "node:test";
import assert from "node:assert/strict";
import { PLAYBOOKS, playbook, situacaoDoContato, projetoAutomacao, destaquesDoFechamento, candidatosContaNoEmail } from "../../apps/web/js/domain/playbooks.js";
import { onboardingCliente, tudoSobre, historicoContato, fechamento, agendarVisita, projetoDeAutomacao } from "../../apps/web/js/domain/fluxos.js";
import { criarMcp } from "../../apps/web/js/domain/mcp.js";
import { CADENCIAS } from "../../apps/web/js/domain/comercial.js";

const HOJE = "2026-12-24";
const env = (dias) => new Date(Date.parse(`${HOJE}T12:00:00Z`) - dias * 86_400_000).toISOString();

test("playbook: indice, por nome, por pedido e cadencias referenciadas existem", () => {
  assert.ok(playbook().playbooks.length >= 10);
  assert.equal(playbook("prospeccao_arquiteto").id, "prospeccao_arquiteto");
  assert.equal(playbook(null, "quero prospectar escritório de arquitetura").id, "prospeccao_arquiteto");
  const ids = new Set(CADENCIAS.map((c) => c.id));
  for (const p of Object.values(PLAYBOOKS)) if (p.cadencia_existente) assert.ok([...ids].some((i) => p.cadencia_existente.startsWith(i)), p.cadencia_existente);
});

test("situacaoDoContato: nunca contatado, aguardando, ligar, follow-up, conversa e pediu para sair", () => {
  const base = { nome: "Studio X", email: "ana@studiox.com", hoje: HOJE };
  assert.equal(situacaoDoContato(base).recomendacao.variante, "frio");
  const env1 = [{ estado: "enviada", destinatario: "ana@studiox.com", enviada_em: env(2) }];
  assert.equal(situacaoDoContato({ ...base, mensagens: env1 }).situacao, "aguardando");
  assert.equal(situacaoDoContato({ ...base, mensagens: [{ ...env1[0], enviada_em: env(6) }] }).situacao, "hora_de_ligar");
  assert.equal(situacaoDoContato({ ...base, mensagens: [{ ...env1[0], enviada_em: env(12) }] }).recomendacao.variante, "follow_up_1_case");
  const tres = [1, 2, 3].map((n) => ({ estado: "enviada", destinatario: "ana@studiox.com", enviada_em: env(10 + n) }));
  assert.equal(situacaoDoContato({ ...base, mensagens: tres }).situacao, "esgotou_toques");
  assert.equal(situacaoDoContato({ ...base, mensagens: env1, recebidos: [{ remetente: "Ana <ana@studiox.com>" }] }).recomendacao.variante, "reforco_pos_conversa");
  assert.equal(situacaoDoContato({ ...base, mensagens: [{ ...env1[0], respondida_em: env(1) }] }).situacao, "em_conversa");
  const sair = situacaoDoContato({ ...base, parceiros: [{ id: "p1", titulo: "Studio X", estado: "encerrado", dados: {} }] });
  assert.equal(sair.situacao, "pediu_para_sair");
  assert.equal(sair.modelo, null);
  const rasc = situacaoDoContato({ ...base, mensagens: [{ estado: "rascunho", destinatario: "ana@studiox.com", criado_em: env(1) }] });
  assert.equal(rasc.situacao, "rascunho_aguardando");
  assert.equal(situacaoDoContato({ ...base, parceiros: [{ id: "p1", titulo: "Studio X", estado: "inativo", dados: {} }] }).recomendacao.variante, "reativacao_inativo");
});

test("projetoAutomacao: nomes padrao, rotinas e perguntas geradas pelo que falta", () => {
  const p = projetoAutomacao({ cliente: "Casa Teste", pavimentos: [{ nome: "Térreo", ambientes: [{ nome: "Sala", dispositivos: ["luz", "cortina", "tv"] }] }, { nome: "Superior", ambientes: [{ nome: "Suíte", dispositivos: ["luz", "cortina", "fechadura", "camera"] }] }], conta: "cliente", area_m2: 300 });
  assert.equal(p.resumo.pavimentos, 2);
  assert.ok(p.dispositivos.some((d) => d.nome === "Cortina Suíte"));
  const q = p.perguntas_ao_tecnico.join("|");
  assert.match(q, /Cortinas/); assert.match(q, /Fechadura/); assert.match(q, /Câmeras/); assert.match(q, /NEUTRO/);
  assert.doesNotMatch(q, /mais de um pavimento/); assert.doesNotMatch(q, /área construída/); assert.doesNotMatch(q, /conta Amazon será/);
  const q2 = projetoAutomacao({ cliente: "X", ambientes: [{ nome: "Sala", dispositivos: ["luz"] }] }).perguntas_ao_tecnico.join("|");
  assert.match(q2, /mais de um pavimento/); assert.match(q2, /conta Amazon será/);
  assert.throws(() => projetoAutomacao({ cliente: "X" }), /ambientes/);
  assert.throws(() => projetoAutomacao({ cliente: "X", ambientes: [{ nome: "Sala", dispositivos: ["foguete"] }] }), /desconhecido/);
});

test("destaquesDoFechamento: prioriza atrasos, parados, contas e rascunhos; tudo em dia vira em_dia", () => {
  const r = destaquesDoFechamento({
    periodo: "dia", hoje: HOJE,
    resumos: { resumos: [{ setor: "financas", tarefas_atrasadas: [{ titulo: "Extrato", prazo: "2026-12-21" }] }] },
    funil: { atividades: [{ id: "a1", tipo: "ligacao", titulo: "Ligar", quando: "2026-12-20T12:00:00Z", estado: "agendada" }], registros: [{ id: "r1", tipo: "oportunidade", titulo: "Projeto A", estado: "proposta", atualizado_em: env(20) }, { id: "r2", tipo: "lead", titulo: "Joao", estado: "novo", atualizado_em: env(0) }] },
    contas: { contas: [{ id: "c1", descricao: "Luz", vencimento: "2026-12-22", valor: "100.00", estado: "aberta" }, { id: "c2", descricao: "Longe", vencimento: "2027-03-01", estado: "aberta" }] },
    rascunhos: { mensagens: [{ id: "m1", canal: "email", assunto: "Oi" }] }, naoLidos: { conversas: [{ thread_id: "t1", assunto: "Boleto" }] }, agenda: { eventos: [{ titulo: "Visita", inicio: "2026-12-24T09:00" }] },
  });
  const tipos = r.destaques.map((d) => d.tipo);
  for (const t of ["tarefas_atrasadas", "atividades_atrasadas", "parados_sem_proximo_passo", "leads_novos", "contas_a_pagar", "rascunhos_aguardando_ok", "emails_nao_lidos", "agenda"]) assert.ok(tipos.includes(t), t);
  assert.equal(r.destaques.find((d) => d.tipo === "contas_a_pagar").itens.length, 1);
  assert.ok(r.destaques[0].prioridade <= r.destaques.at(-1).prioridade);
  assert.equal(destaquesDoFechamento({ hoje: HOJE }).em_dia, true);
});

test("candidatosContaNoEmail: valor, vencimento e conta ja lancada", () => {
  const c = candidatosContaNoEmail([{ thread_id: "t1", assunto: "Boleto Provedor", trecho: "Vencimento 10/01/2027 valor R$ 1.234,56" }, { thread_id: "t2", assunto: "Fatura", trecho: "sem dados" }], { lancadas: [{ id: "c9", descricao: "Provedor", valor: "1234.56", vencimento: "2027-01-10" }], hoje: HOJE });
  assert.deepEqual(c[0].dicas.valores_provaveis, [1234.56]);
  assert.deepEqual(c[0].dicas.datas_provaveis, ["2027-01-10"]);
  assert.equal(c[0].parece_lancada, true);
  assert.equal(c[1].parece_lancada, false);
});

function api(respostas = {}) {
  const chamadas = [];
  const chamar = async (m, r, corpo) => {
    chamadas.push([m, r, corpo]);
    for (const [padrao, valor] of Object.entries(respostas)) if (r.startsWith(padrao) && (!padrao.includes("|") || true)) { if (valor instanceof Error) throw valor; return typeof valor === "function" ? valor(m, r, corpo) : valor; }
    if (m === "GET") return {};
    return { id: `id-${chamadas.length}` };
  };
  return { chamar, chamadas };
}

test("onboardingCliente: cadeia completa, sem inventar dados e sem duplicar", async () => {
  const conta = { "email/contas": { ok: true, email_da_voice: "maria@voiceambientesinteligentes.com", ja_existia: false, cliente: { id: "cli1", codigo: "CLI-10", nome: "Maria Souza" } } };
  const { chamar, chamadas } = api({ "comercial/clientes?": { clientes: [] }, "comercial/clientes": { id: "cli1", codigo: "CLI-10" }, "setor/": { registros: [] }, ...conta });
  const r = await onboardingCliente({ nome: "Maria Souza", telefone: "47999990000", tipo_imovel: "casa_alto_padrao", fase_obra: "acabamento", valor_estimado: "100000.00", visita_data: "2026-12-30", ambientes: [{ nome: "Sala", dispositivos: ["luz"] }] }, chamar);
  assert.equal(r.dados.cliente_codigo, "CLI-10");
  assert.equal(r.dados.email_alexa, "maria@voiceambientesinteligentes.com");
  assert.deepEqual(chamadas.find(([, rota]) => rota === "email/contas")[2], { cliente_id: "cli1" }, "o e-mail da casa e criado e guardado na ficha do cliente");
  assert.ok(r.dados.negocio_id && r.dados.implantacao_id);
  assert.equal(r.pendencias.length, 0, r.pendencias.join("|"));
  const posts = chamadas.filter(([m]) => m === "POST").map(([, rota]) => rota);
  for (const rota of ["comercial/clientes", "registros", "agenda/eventos", "funil/atividades", "tarefas"]) assert.ok(posts.includes(rota), rota);
  const ev = chamadas.find(([, rota]) => rota === "agenda/eventos")[2];
  assert.deepEqual(ev.convidados, []); assert.equal(ev.confirmado, false);

  const dup = api({ "comercial/clientes?": { clientes: [{ id: "x", codigo: "CLI-1", nome: "Maria Souza" }] }, "setor/": { registros: [] }, ...conta });
  const r2 = await onboardingCliente({ nome: "maria souza" }, dup.chamar);
  assert.match(r2.feito[0], /já existia/);
  assert.ok(!dup.chamadas.some(([m, rota]) => m === "POST" && rota === "comercial/clientes"), "nao duplica cliente");
  assert.ok(r2.pendencias.some((p) => /Negócio NÃO aberto/.test(p)), "sem tipo/fase/valor o negocio nao e inventado");
  assert.ok(!dup.chamadas.some(([, rota]) => rota === "registros"), "nao criou negocio sem dados");

  // sem telefone nem e-mail: cadastra do mesmo jeito, com o e-mail da casa, e avisa o que falta (28/12/2026)
  const sem = api({ "comercial/clientes?": { clientes: [] }, "email/contas": { ok: true, email_da_voice: "joao@voiceambientesinteligentes.com", cliente: { id: "c3", codigo: "CLI-3", nome: "Joao Silva" } } });
  const r3 = await onboardingCliente({ nome: "Joao Silva" }, sem.chamar);
  assert.equal(r3.dados.cliente_id, "c3");
  assert.ok(r3.pendencias.some((p) => /Falta o telefone ou o e-mail/.test(p)));
  assert.equal(sem.chamadas.filter(([, rota]) => rota === "email/contas").length, 1, "uma chamada so: cadastro e endereco juntos");
  assert.ok(!sem.chamadas.some(([m, rota]) => m === "POST" && rota === "comercial/clientes"));

  // existe um parecido: pergunta qual e, sem cadastrar outro
  const duvida = api({ "comercial/clientes?": { clientes: [] }, "email/contas": { ok: false, precisa_escolher: true, pergunta: "Já existe João da Silva. É o mesmo cliente?", opcoes: [{ cliente_id: "c4", nome: "João da Silva" }] } });
  const r4 = await onboardingCliente({ nome: "Joao Silva" }, duvida.chamar);
  assert.match(r4.pendencias[0], /É o mesmo cliente/); assert.equal(r4.opcoes.length, 1); assert.equal(r4.dados.cliente_id, undefined);
});

test("onboardingCliente: falha da agenda vira pendencia e o resto segue", async () => {
  const { chamar } = api({ "comercial/clientes?": { clientes: [] }, "comercial/clientes": { id: "c", codigo: "CLI-2" }, "agenda/eventos": new Error("Google não conectado"), "email/contas": new Error("fora do ar") });
  const r = await onboardingCliente({ nome: "Ana Lima", email: "ana@x.com", visita_data: "2026-12-30" }, chamar);
  assert.ok(r.pendencias.some((p) => /E-mail da Alexa: fora do ar/.test(p)), "falha do e-mail tambem vira pendencia");
  assert.ok(r.pendencias.some((p) => /Agenda do Google/.test(p)));
  assert.ok(r.feito.some((f) => /Atividade com lembrete/.test(f)));
});

test("tudoSobre e historicoContato: juntam fontes e toleram fonte fora do ar", async () => {
  const { chamar } = api({
    "comercial/clientes?": { clientes: [{ id: "c1", codigo: "CLI-1", nome: "Maria", email: "m@x.com" }] },
    "comercial/clientes/c1": { cliente: { id: "c1" }, orcamentos: [], pedidos: [], oportunidades: [] },
    "setor/vendas": { registros: [{ id: "r1", tipo: "oportunidade", titulo: "Projeto Maria", estado: "proposta" }] },
    "setor/posvenda": new Error("sem acesso"), "email/caixa": new Error("Gmail desligado"),
    "mensagens": { mensagens: [{ id: "m1", estado: "enviada", cliente_id: "c1", destinatario: "m@x.com", assunto: "Proposta" }] },
  });
  const r = await tudoSobre({ busca: "Maria" }, chamar);
  assert.equal(r.encontrou, true);
  assert.equal(r.funil_e_comercial.length, 1);
  assert.equal(r.mensagens.length, 2, "rascunhos e enviadas do cliente");
  assert.ok(r.lacunas.some((l) => /pós-venda/.test(l)));
  assert.ok(r.gmail.indisponivel);
  await assert.rejects(() => tudoSobre({ busca: "a" }, chamar), /informe/);

  const h = await historicoContato({ nome: "Studio X", email: "a@studiox.com" }, api({ "setor/vendas": { registros: [] }, "mensagens": { mensagens: [] }, "email/caixa": { conversas: [] } }).chamar);
  assert.equal(h.recomendacao.variante, "frio");
  const h2 = await historicoContato({ nome: "Studio X" }, api({ "setor/vendas": new Error("fora"), "mensagens": { mensagens: [] } }).chamar);
  assert.ok(h2.aviso && h2.lacunas.length);
});

test("fechamento, agendarVisita e projetoDeAutomacao (registrar so com o OK)", async () => {
  const f = await fechamento({ periodo: "semana" }, api({ "resumo": { resumos: [] }, "funil": { registros: [], atividades: [] }, "fluxo/contas-pagar": { contas: [] }, "mensagens": { mensagens: [] }, "email/caixa": { conversas: [] }, "agenda/eventos": new Error("Google fora") }).chamar);
  assert.equal(f.periodo, "semana");
  assert.ok(f.fontes_indisponiveis.some((x) => /agenda/.test(x)));
  await assert.rejects(() => agendarVisita({ data: "30/12" }, api().chamar), /data inválida/);
  const v = api();
  const r = await agendarVisita({ data: "2026-12-30", hora: "14:00", cliente_nome: "Maria", registro_id: "r1" }, v.chamar);
  assert.equal(r.feito.length, 3);
  assert.equal(v.chamadas.find(([, rota]) => rota === "tarefas")[2].prazo, "2026-12-29");
  const so = api();
  const plano = await projetoDeAutomacao({ cliente: "Maria", ambientes: [{ nome: "Sala", dispositivos: ["luz"] }] }, so.chamar);
  assert.equal(plano.registrado, false);
  assert.equal(so.chamadas.length, 0, "sem registrar nao grava nada");
  const reg = api({ "setor/tecnologia": { registros: [] } });
  const feito = await projetoDeAutomacao({ cliente: "Maria", ambientes: [{ nome: "Sala", dispositivos: ["luz"] }], registrar: true, planta_ref: "drive/planta.pdf" }, reg.chamar);
  assert.equal(feito.registrado, true);
  const criado = reg.chamadas.find(([m, rota]) => m === "POST" && rota === "registros")[2];
  assert.equal(criado.tipo, "implantacao_alexa");
  assert.match(criado.dados.observacoes, /drive\/planta\.pdf/);
  assert.match(criado.dados.observacoes, /PERGUNTAS PARA O TÉCNICO/);
});

test("MCP: ferramentas compostas respondem pelo tratador e o escopo consulta esconde as que escrevem", async () => {
  const completo = criarMcp({ manualDiretor: () => ({}), escopo: "completo" });
  const consulta = criarMcp({ manualDiretor: () => ({}), escopo: "consulta" }).FERRAMENTAS.map((f) => f.name);
  for (const n of ["veos_playbook", "veos_historico_contato", "veos_tudo_sobre", "veos_fechamento"]) assert.ok(consulta.includes(n), n);
  for (const n of ["veos_onboarding_cliente", "veos_agendar_visita", "veos_projeto_automacao", "veos_remarcar_evento", "veos_atualizar_cliente"]) assert.ok(!consulta.includes(n), n);
  const out = await completo.responder({ jsonrpc: "2.0", id: 1, method: "tools/call", params: { name: "veos_playbook", arguments: { nome: "implantacao_zigbee" } } }, async () => ({}));
  assert.match(out.result.content[0].text, /perguntas_ao_tecnico/);
  const rem = await completo.responder({ jsonrpc: "2.0", id: 2, method: "tools/call", params: { name: "veos_remarcar_evento", arguments: { id: "abc123def", cancelar: true } } }, async (m, r, c) => ({ m, r, c }));
  assert.deepEqual(JSON.parse(rem.result.content[0].text), { m: "POST", r: "agenda/eventos/abc123def", c: { cancelar: true } });
});
