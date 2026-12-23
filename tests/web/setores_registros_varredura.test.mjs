// Motor de registros e setores (varredura de 23/12/2026, frente setores-registros): estado final so muda pela direcao,
// NPS derivado sem classificacao manual, pares de datas, ferias com aprovador logado, regras dos catalogos.
import assert from "node:assert/strict";
import { test } from "node:test";

import { RegistroInvalido, tipoDoSetor, validarRegistro } from "../../supabase/functions/_shared/setores/registros.ts";
import { CATALOGO } from "../../supabase/functions/_shared/setores/catalogo.ts";

const setor = (id) => CATALOGO.find((s) => s.id === id);
const recusa = (fn, trecho) => assert.throws(fn, (e) => e instanceof RegistroInvalido && e.message.includes(trecho), trecho);
const DIRECAO = { papel: "direcao", nome: "Fernando", hoje: "2026-12-23" };
const VENDEDOR = { papel: "vendas", nome: "Vendedor", hoje: "2026-12-23" };

test("V5: decisao aprovada nao muda de conteudo sem a direcao e sem motivo", () => {
  const d = setor("direcao"), t = tipoDoSetor(d, "decisao");
  const dados = { tipo_decisao: t.campos.find((c) => c.id === "tipo_decisao").opcoes[0], justificativa: "desconto de 4%", autorizador: "Fernando", data_decisao: "2026-12-20" };
  const aprovada = { estado: "aprovada", titulo: "Desconto 4%", valor: "200.00", responsavel: null, prazo: null, dados };
  recusa(() => validarRegistro(d, t, { valor: "2000.00" }, aprovada, VENDEDOR), "só a direção altera");
  recusa(() => validarRegistro(d, t, { titulo: "Desconto 20%" }, aprovada, VENDEDOR), "só a direção altera");
  recusa(() => validarRegistro(d, t, { dados: { justificativa: "desconto de 20%" } }, aprovada, VENDEDOR), "só a direção altera");
  recusa(() => validarRegistro(d, t, { dados: { justificativa: "desconto de 20%" } }, aprovada, DIRECAO), "informe o motivo");
  const r = validarRegistro(d, t, { dados: { justificativa: "desconto de 5%" }, motivo: "cliente pediu revisão" }, aprovada, DIRECAO);
  assert.equal(r.dados.justificativa, "desconto de 5%");
  assert.equal(r.motivo_alteracao, "cliente pediu revisão");
  // reenviar os mesmos valores (o formulario manda tudo) nao conta como alteracao
  const igual = validarRegistro(d, t, { titulo: "Desconto 4%", estado: "aprovada", valor: "200", prazo: "", dados: { ...dados } }, aprovada, VENDEDOR);
  assert.equal(igual.motivo_alteracao, undefined);
  // preencher um campo que estava vazio e complemento (a regra viva pede o dado que faltou): vale para qualquer papel
  const livre = t.campos.find((c) => !(c.id in dados) && ["texto", "texto_longo"].includes(c.tipo) && !c.so_direcao);
  if (livre) {
    const comp = validarRegistro(d, t, { dados: { [livre.id]: "complemento" } }, aprovada, VENDEDOR);
    assert.equal(comp.dados[livre.id], "complemento");
    assert.equal(comp.motivo_alteracao, undefined);
  }
  // reabrir segue exigindo a direcao e o motivo (um so motivo vale para a reabertura)
  const re = validarRegistro(d, t, { estado: t.estado_inicial, titulo: "Desconto 6%", motivo: "nova rodada com o cliente" }, aprovada, DIRECAO);
  assert.equal(re.motivo_reabertura, "nova rodada com o cliente");
  assert.equal(re.motivo_alteracao, undefined);
});

test("V9: secretaria le todos os setores nao restritos (decisao do Fernando); tarefa so do setor, da pessoa ou da direcao", async () => {
  globalThis.Deno ??= { env: { get: () => undefined } };
  const { veSetor, semValoresParaRecepcao, podeConcluirTarefa } = await import("../../supabase/functions/api/setores.ts");
  const sec = { papel: "secretaria", user_id: "u-sec" };
  for (const id of ["secretaria", "vendas", "marketing", "operacoes", "posvenda", "direcao"]) assert.equal(veSetor(sec, id), true, id);
  assert.equal(veSetor(sec, "financas"), false, "Financas e Pessoas continuam restritos");
  assert.equal(veSetor({ papel: "vendas" }, "marketing"), true);
  assert.equal(veSetor({ papel: "vendas" }, "financas"), false);
  const op = semValoresParaRecepcao(setor("vendas"), { id: "1", tipo: "oportunidade", titulo: "Casa", valor: "90000", dados: { cliente_nome: "C", valor_estimado: "90000.00", motivo_perda: "preco" } });
  assert.equal(op.valor, undefined);
  assert.deepEqual(op.dados, { cliente_nome: "C" });
  const t = { setor_id: "vendas", responsavel: null };
  assert.equal(podeConcluirTarefa(sec, t), false);
  assert.equal(podeConcluirTarefa(sec, { ...t, responsavel: "u-sec" }), true);
  assert.equal(podeConcluirTarefa({ papel: "vendas", user_id: "v" }, t), true);
  assert.equal(podeConcluirTarefa({ papel: "direcao", user_id: "d" }, t), true);
  assert.equal(podeConcluirTarefa({ papel: "marketing", user_id: "m" }, t), false);
});

test("V15: detrator nao e silenciado (apagar a nota tira a classificacao) e a nota NPS e inteira", () => {
  const cx = setor("posvenda"), ps = tipoDoSetor(cx, "pesquisa_satisfacao");
  const momento = ps.campos.find((c) => c.id === "momento").opcoes[0];
  const detrator = { estado: "respondida", titulo: "NPS", dados: { cliente_nome: "C", momento, nota_nps: "3", classificacao: "detrator" } };
  // apagar a nota e marcar promotor: a classificacao sai; e "respondida" exige a nota
  recusa(() => validarRegistro(cx, ps, { dados: { nota_nps: "", classificacao: "promotor" } }, detrator, VENDEDOR), "obrigatório para o estado");
  const enviada = { ...detrator, estado: "enviada" };
  const r = validarRegistro(cx, ps, { dados: { nota_nps: "", classificacao: "promotor" } }, enviada, VENDEDOR);
  assert.equal(r.dados.classificacao, undefined);
  assert.equal(r.dados.nota_nps, undefined);
  recusa(() => validarRegistro(cx, ps, { titulo: "NPS", dados: { cliente_nome: "C", momento, nota_nps: "6.5" } }, null, VENDEDOR), "inteiro");
  recusa(() => validarRegistro(cx, ps, { titulo: "NPS", dados: { cliente_nome: "C", momento, nota_nps: 6.5 } }, null, VENDEDOR), "inteiro");
  assert.equal(validarRegistro(cx, ps, { titulo: "NPS", dados: { cliente_nome: "C", momento, nota_nps: "7.0" } }, null, VENDEDOR).dados.nota_nps, "7");
  recusa(() => validarRegistro(cx, ps, { titulo: "NPS", estado: "respondida", dados: { cliente_nome: "C", momento } }, null, VENDEDOR), "obrigatório para o estado");
});

test("V19: tarefa da regra renasce na reativacao do mesmo dia e fecha como cancelada quando o registro foi descartado", async () => {
  globalThis.Deno ??= { env: { get: () => undefined } };
  const { chaveDaTarefa, comoFechar } = await import("../../supabase/functions/_shared/setores/varredura.ts");
  assert.equal(chaveDaTarefa("CX_X:abc", 0, "2026-12-23"), "CX_X:abc:0:2026-12-23");
  const r1 = chaveDaTarefa("CX_X:abc", 0, "2026-12-23", "2026-12-23T10:00:00Z");
  const r2 = chaveDaTarefa("CX_X:abc", 0, "2026-12-23", "2026-12-23T15:00:00Z");
  assert.ok(r1.startsWith("CX_X:abc:0:2026-12-23:r") && r1 !== r2, "cada ciclo tem a sua chave (e continua no prefixo do alerta)");
  const estados = new Map([["a", "resolvido"], ["b", "descartado"], ["c", "desligado"]]);
  const { feitas, canceladas } = comoFechar([{ chave: "S:a", registro_id: "a" }, { chave: "S:b", registro_id: "b" }, { chave: "P:c", registro_id: "c" }, { chave: "G", registro_id: null }, { chave: "S:z", registro_id: "z" }], estados);
  assert.deepEqual(feitas, ["S:a", "G", "S:z"]);
  assert.deepEqual(canceladas, ["S:b", "P:c"]);
});

test("V23: valor mensal do registro de contrato do pos-venda so a direcao grava (vale o do SUP)", () => {
  const cx = setor("posvenda"), cs = tipoDoSetor(cx, "contrato_suporte");
  assert.equal(cs.campos.find((c) => c.id === "valor_mensal").so_direcao, true);
  const base = Object.fromEntries(cs.campos.filter((c) => c.obrigatorio).map((c) => [c.id, c.tipo === "opcao" ? c.opcoes[0] : c.tipo === "data" ? "2026-12-01" : "X"]));
  const r = validarRegistro(cx, cs, { titulo: "Contrato", dados: { ...base, valor_mensal: "10.00" } }, null, { papel: "posvenda" });
  assert.equal(r.dados.valor_mensal, undefined);
  assert.equal(validarRegistro(cx, cs, { titulo: "Contrato", dados: { ...base, valor_mensal: "990.00" } }, null, DIRECAO).dados.valor_mensal, "990.00");
});

test("V24: codigo de cliente/pedido normalizado", async () => {
  globalThis.Deno ??= { env: { get: () => undefined } };
  const { normalizarCodigo } = await import("../../supabase/functions/api/setores.ts");
  assert.equal(normalizarCodigo("  cli-00107 "), "CLI-00107");
  assert.equal(normalizarCodigo("ped- 00012"), "PED-00012");
});

test("V25/V28/V40: regras dos catalogos (SLA aguardando o cliente, ANPD sem risco, conteudo aprovado revisado)", async () => {
  const { avaliarSetor } = await import("../../supabase/functions/_shared/setores/motor.ts");
  const cx = setor("posvenda");
  const ch = (id, estado) => ({ id, tipo: "chamado", titulo: id, estado, criado_em: "2026-12-01", atualizado_em: "2026-12-20", dados: { prioridade: "P3_baixo", data_limite_solucao: "2026-12-10" } });
  const sla = avaliarSetor(cx, [ch("A", "em_atendimento"), ch("B", "aguardando_cliente")], Date.parse("2026-12-23T12:00:00Z")).filter((a) => a.sentinela === "CX_CHAMADO_SLA_VENCIDO").map((a) => a.registro_id);
  assert.deepEqual(sla, ["A"]);

  const tec = setor("tecnologia"), inc = tipoDoSetor(tec, "incidente");
  const opc = (id) => inc.campos.find((c) => c.id === id).opcoes;
  const i = { estado: "pos_incidente", titulo: "Incidente", dados: { origem: opc("origem")[0], severidade: opc("severidade")[0], dados_pessoais: "Sim — sem risco relevante", data_ciencia: "2026-12-20", sistemas_afetados: "e-mail" } };
  assert.equal(validarRegistro(tec, inc, { estado: "encerrado", dados: { causa_raiz: "senha fraca" } }, i, DIRECAO).estado, "encerrado");
  recusa(() => validarRegistro(tec, inc, { estado: "encerrado", dados: { causa_raiz: "senha fraca" } }, { ...i, dados: { ...i.dados, dados_pessoais: "Sim — risco ou dano relevante" } }, DIRECAO), "ANPD");

  const mk = setor("marketing"), ct = tipoDoSetor(mk, "conteudo");
  const obrig = Object.fromEntries(ct.campos.filter((c) => c.obrigatorio).map((c) => [c.id, c.tipo === "opcao" ? c.opcoes[0] : "X"]));
  const ideia = { estado: "ideia", titulo: "Post", dados: obrig };
  recusa(() => validarRegistro(mk, ct, { estado: "aprovado" }, ideia, { papel: "marketing" }), "obrigatório para o estado");
  recusa(() => validarRegistro(mk, ct, { estado: "publicado" }, ideia, { papel: "marketing" }), "obrigatório para o estado");
  assert.equal(validarRegistro(mk, ct, { estado: "aprovado", dados: { revisado_por: "Coordenação" } }, ideia, { papel: "marketing" }).estado, "aprovado");
});

test("V35/V36: pares de datas, dias das ferias no periodo e aprovador = quem esta logado", () => {
  const pes = setor("pessoas"), PES = { papel: "pessoas", nome: "Ana do DP", hoje: "2026-12-23" };
  const obrig = (t) => Object.fromEntries(t.campos.filter((c) => c.obrigatorio).map((c) => [c.id, c.tipo === "opcao" ? c.opcoes[0] : c.tipo === "data" ? "2026-12-01" : c.tipo === "email" ? "a@b.com" : c.tipo === "telefone" ? "47999990000" : c.tipo === "sim_nao" ? false : c.tipo === "numero" ? "1" : c.tipo === "dinheiro" ? "1.00" : "X"]));
  const col = tipoDoSetor(pes, "colaborador");
  recusa(() => validarRegistro(pes, col, { titulo: "Ana", dados: { ...obrig(col), data_inicio: "2026-12-10", contrato_fim: "2026-12-01" } }, null, PES), "não pode ser antes");
  const tr = tipoDoSetor(pes, "treinamento");
  recusa(() => validarRegistro(pes, tr, { titulo: "NR-10", dados: { ...obrig(tr), data_realizacao: "2026-12-10", validade: "2026-01-01" } }, null, PES), "não pode ser antes");
  const au = tipoDoSetor(pes, "ausencia");
  const aus = (dados, ctx = PES, ex = null) => validarRegistro(pes, au, { titulo: "Férias", dados: { ...obrig(au), ...dados } }, ex, ctx);
  recusa(() => aus({ data_inicio: "2026-12-01", data_fim: "2026-12-20", dias: 90 }), "no máximo 20");
  recusa(() => aus({ data_inicio: "2026-12-01", data_fim: "2026-12-20", dias: 2.5 }), "inteiro");
  assert.equal(aus({ data_inicio: "2026-12-01", data_fim: "2026-12-20", dias: 20 }).dados.dias, "20");
  // aprovar: o servidor grava quem esta logado; o texto digitado e ignorado
  const sol = { estado: "solicitada", titulo: "Férias", dados: { ...obrig(au), data_inicio: "2026-12-01", data_fim: "2026-12-20" } };
  const ap = validarRegistro(pes, au, { estado: "aprovada", dados: { aprovado_por: "Qualquer um" } }, sol, PES);
  assert.equal(ap.dados.aprovado_por, "Ana do DP");
  recusa(() => validarRegistro(pes, au, { estado: "aprovada" }, sol, { papel: "operacoes" }), "grava");
});

test("V42/L7: roteiro de 1:1 assina com o lider imediato e equipe de campo sem ASO alerta", async () => {
  const { avaliarSetor } = await import("../../supabase/functions/_shared/setores/motor.ts");
  const pes = setor("pessoas");
  const col = (id, dados, estado = "ativo") => ({ id, tipo: "colaborador", titulo: `Colab ${id}`, estado, responsavel: "lider_equipe", criado_em: "2026-12-01", atualizado_em: "2026-12-20", dados: { trabalho_altura: false, trabalho_eletrico: false, ...dados } });
  const hoje = Date.parse("2026-12-23T12:00:00Z");
  const al = avaliarSetor(pes, [col("A", { trabalho_altura: true }), col("B", { trabalho_eletrico: true }), col("C", { trabalho_altura: true, trabalho_eletrico: true }), col("D", { trabalho_altura: true, aso_validade: "2027-06-01" }), col("E", {}), col("F", { trabalho_altura: true }, "desligado"),
    col("G", { proxima_1a1: "2026-12-20", gestor: "Marcos" }), col("H", { proxima_1a1: "2026-12-20" })], hoje);
  const semAso = al.filter((a) => a.sentinela.startsWith("PES_CAMPO_SEM_ASO")).map((a) => a.registro_id).sort();
  assert.deepEqual(semAso, ["A", "B", "C"], "um alerta por pessoa (altura ou elétrico), nunca para quem tem ASO, nao e de campo ou saiu");
  assert.ok(al.filter((a) => a.sentinela.startsWith("PES_CAMPO_SEM_ASO")).every((a) => a.tarefas[0]?.papel === "analista_adm"));
  const roteiros = al.flatMap((a) => a.rascunhos.filter((r) => r.modelo === "roteiro_1a1").map((r) => [a.registro_id, r.corpo]));
  const de = (id) => roteiros.find(([r]) => r === id)?.[1] ?? "";
  assert.ok(de("G").endsWith("Líder: Marcos"), de("G"));
  const lider = pes.equipe.find((e) => e.papel === "lider_equipe").nome;
  assert.ok(de("H").endsWith(`Líder: ${lider}`), `sem gestor cai no cargo responsavel: ${de("H")}`);
});

test("L5: entregas para o pos-venda saem sem valores", async () => {
  globalThis.Deno ??= { env: { get: () => undefined } };
  const { entregasSemValores } = await import("../../supabase/functions/api/setores.ts");
  const [p] = entregasSemValores([{ id: "1", numero: "PED-00001", cliente_nome: "C", estado: "entregue", entregue_em: "2026-12-01T10:00:00Z", aceite_em: null, garantia_ate: "2027-12-01", valor_total: "9000",
    itens: [{ ordem: 2, nome: "Switch", tipo: "produto", quantidade: "1.000", preco_unit: "500", custo_unit: "300" }, { ordem: 1, nome: "Central", tipo: "produto", quantidade: "2.000", preco_unit: "900" }] }]);
  assert.equal(p.valor_total, undefined);
  assert.deepEqual(p.itens, [{ nome: "Central", tipo: "produto", quantidade: 2 }, { nome: "Switch", tipo: "produto", quantidade: 1 }]);
  assert.equal(p.garantia_ate, "2027-12-01");
});
