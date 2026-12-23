// Mensagens e campanhas (varredura de 23/12/2026, frente mensagens-campanha): aprovacao unica do material da campanha
// (V6), sinonimos de RT e margem (V39) e as travas do "marcar como enviada" (V2) no dominio.
import assert from "node:assert/strict";
import { test } from "node:test";

import { tipoDoSetor, validarRegistro } from "../../supabase/functions/_shared/setores/registros.ts";
import { CATALOGO } from "../../supabase/functions/_shared/setores/catalogo.ts";
import { conferirMensagemExterna, mencoesDeRT, vazamentosDeCusto } from "../../apps/web/js/domain/campanha.js";

const MKT = CATALOGO.find((s) => s.id === "marketing");
const CAMP = tipoDoSetor(MKT, "campanha");
const DIRECAO = { papel: "direcao", nome: "Fernando", hoje: "2026-12-23" };
const MARKETING = { papel: "marketing", nome: "Coord Marketing", hoje: "2026-12-23" };
const BASE = { objetivo: "gerar_leads", publico: "arquitetos_designers", mensagem_central: "Automação que some no acabamento.", canais: "e-mail 1:1",
  orcamento: "0.00", data_inicio: "2026-12-01", data_fim: "2027-01-31", meta_leads: "10" };
const APROVADA = { ...BASE, material_revisado_por: "Fernando", data_revisao_material: "2026-12-20", aprovacao_material: { por: "u1", nome: "Fernando", em: "2026-12-20T12:00:00Z" } };
const existente = (dados) => ({ titulo: "Campanha TESTE", estado: "ativa", dados });

test("V6: a direcao preenche a revisao pelo formulario e grava a MESMA aprovacao que o envio exige", () => {
  const r = validarRegistro(MKT, CAMP, { dados: { material_revisado_por: "Fernando", data_revisao_material: "2026-12-23" } }, existente(BASE), DIRECAO);
  assert.equal(r.dados.aprovacao_material.nome, "Fernando");
  assert.ok(r.dados.aprovacao_material.em);
  // outro papel: os campos so_direcao sao ignorados e nada e aprovado
  const m = validarRegistro(MKT, CAMP, { dados: { material_revisado_por: "Eu", data_revisao_material: "2026-12-23" } }, existente(BASE), MARKETING);
  assert.equal(m.dados.aprovacao_material, undefined);
  assert.equal(m.dados.material_revisado_por, undefined);
});

test("V6: mudar mensagem central, canais ou publico derruba a aprovacao (mesmo reenviando os mesmos valores da revisao)", () => {
  for (const [campo, valor] of [["mensagem_central", "Nova mensagem com outra promessa."], ["canais", "WhatsApp"], ["publico", "base_clientes"]]) {
    const r = validarRegistro(MKT, CAMP, { dados: { [campo]: valor } }, existente(APROVADA), MARKETING);
    for (const k of ["aprovacao_material", "material_revisado_por", "data_revisao_material"]) assert.equal(r.dados[k], undefined, `${campo}: ${k}`);
  }
  // o formulario da direcao manda tudo de novo: material mudou e a revisao veio igual -> cai
  const igual = validarRegistro(MKT, CAMP, { dados: { ...BASE, mensagem_central: "Outra.", material_revisado_por: "Fernando", data_revisao_material: "2026-12-20" } }, existente(APROVADA), DIRECAO);
  assert.equal(igual.dados.aprovacao_material, undefined);
  // a direcao muda o material e registra uma revisao nova no mesmo salvamento -> aprovado de novo
  const nova = validarRegistro(MKT, CAMP, { dados: { mensagem_central: "Outra.", data_revisao_material: "2026-12-23" } }, existente(APROVADA), DIRECAO);
  assert.equal(nova.dados.aprovacao_material.nome, "Fernando");
  assert.equal(nova.dados.data_revisao_material, "2026-12-23");
});

test("V6: editar outro campo (leads gerados) nao mexe na aprovacao; a direcao apagar a revisao derruba", () => {
  const r = validarRegistro(MKT, CAMP, { dados: { leads_gerados: "3" } }, existente(APROVADA), MARKETING);
  assert.equal(r.dados.aprovacao_material.nome, "Fernando");
  const sem = validarRegistro(MKT, CAMP, { dados: { data_revisao_material: "" } }, existente(APROVADA), DIRECAO);
  assert.equal(sem.dados.aprovacao_material, undefined);
});

test("V39: sinonimos de RT e de margem entram na trava (R.T., bonificacao, repasse, lucramos, valor de nota)", () => {
  for (const t of ["Pagamos R.T. de 10%.", "A R. T. sai na entrega.", "Há bonificação para o escritório.", "Fazemos repasse ao arquiteto no fechamento.", "O repasse para o escritório é mensal."]) {
    assert.ok(mencoesDeRT(t).length, t);
  }
  for (const t of ["Nós lucramos pouco neste item.", "O valor de nota do equipamento é baixo.", "Preço de nota do fornecedor."]) assert.ok(vazamentosDeCusto(t).length, t);
  // sem falso alarme: "Dr. Tiago", "Sr. Tavares", "comissionamento", "repasse de informações ao cliente"
  for (const t of ["Falei com o Dr. Tiago e o Sr. Tavares.", "Agendamos o comissionamento.", "Repasse de informações ao cliente na entrega."]) assert.deepEqual(mencoesDeRT(t), [], t);
});

test("V2: 'marcar como enviada' confere tambem sem destino (mailto/wa.me escolhe o contato)", () => {
  const corpo = "Pagamos 10% de RT e a margem é de 30%";
  const livre = conferirMensagemExterna({ tipo: "avulsa", canal: "email", destinatario: "", textos: [corpo] });
  assert.equal(livre.externa, false);
  const marcando = conferirMensagemExterna({ tipo: "avulsa", canal: "email", destinatario: "", textos: [corpo] }, { enviando: true });
  assert.ok(marcando.custo.length && marcando.rt.length);
  // destino interno continua interno ao marcar
  assert.equal(conferirMensagemExterna({ tipo: "avulsa", destinatario: "eu@gmail.com", textos: [corpo] }, { enviando: true, emails: ["eu@gmail.com"] }).externa, false);
});

test("V22: lote so com arquitetura/interiores como atividade principal; e-mail de contabilidade nao vira o e-mail do parceiro", async () => {
  const { planejarLote, montarParceiro, emailProprio } = await import("../../apps/web/js/domain/escritorios_cnpj.js");
  const E = (o = {}) => ({ cnpj: "12345678000190", razao_social: "ESTUDIO TESTE LTDA", nome_fantasia: "ESTUDIO TESTE", area: "arquitetura", municipio: "ITAJAI",
    cnae_principal: "7111100", cnaes_secundarios: [], telefones: ["(47) 3333-4444"], email: "contato@estudio.example", lead_registro_id: null, ...o });
  const loja = E({ cnpj: "22222222000122", cnae_principal: "4754701", cnaes_secundarios: ["7410202"], email: "loja@loja.example" });
  const r = planejarLote([E(), loja], { hoje: "2026-12-23" });
  assert.deepEqual(r.criar.map((x) => x.cnpj), ["12345678000190"]);
  assert.match(r.pulados[0].motivo, /^conferir: a atividade principal/);
  // "Virar parceiro" de um so (escolhido a mao) aceita o CNAE alvo como secundario
  assert.equal(planejarLote([loja], { hoje: "2026-12-23", exigirPrincipal: false }).criar.length, 1);
  // e-mail do contador: o parceiro nasce sem e-mail (contato a descobrir); sem telefone, fica de fora com o motivo
  for (const em of ["contabilidade@contabil.example", "fiscal@escritorio.example", "financeiro@x.example", "joao@escritoriocontabil.example"]) assert.equal(emailProprio(em), null, em);
  assert.equal(emailProprio("Contato@Estudio.example"), "contato@estudio.example");
  const p = montarParceiro(E({ email: "contato@contabilidadeabc.example" }), "2026-12-23");
  assert.equal("email" in p.registro.dados, false);
  assert.equal(p.registro.dados.telefone, "(47) 3333-4444");
  assert.match(montarParceiro(E({ email: "contato@contabilidadeabc.example", telefones: [] }), "2026-12-23").erros[0], /contabilidade/);
  // lista de bloqueio confere o e-mail da Receita mesmo quando e do contador
  const b = planejarLote([E({ email: "fiscal@contab.example" })], { hoje: "2026-12-23", bloqueados: new Set(["fiscal@contab.example"]) });
  assert.match(b.pulados[0].motivo, /bloqueio/);
});
