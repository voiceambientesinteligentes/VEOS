// Alcada do orcamento calculada no servidor com o MESMO motor da tela (Politica V1), conferencia do total e o que cada perfil ve.
import assert from "node:assert/strict";
import { test } from "node:test";
import { alcadaServidor, analise, conferirTotal, exigeDirecao, paraSalvar, resumoParaPerfil, situacaoAprovacao } from "../../apps/web/js/domain/orcamento.js";

const L = (o = {}) => ({ secao: "Sala", tipo: "produto", nome: "Item", quantidade: "1", unidade: "un", preco_unit: "10000", custo_unit: "5000", ...o });
const P = { tProduto: 6, tServico: 6, v: 0, custoHora: null };

test("total do orcamento confere com a soma dos itens menos o desconto", () => {
  const itens = [L({ quantidade: "2", preco_unit: "800.00" }), L({ tipo: "servico", quantidade: "6", unidade: "h", preco_unit: "200.00" })];
  assert.equal(conferirTotal(itens, null, "2800.00").ok, true);
  assert.equal(conferirTotal(itens, "100.00", "2700.00").ok, true);
  const errado = conferirTotal(itens, "100.00", "2000.00");
  assert.equal(errado.ok, false);
  assert.equal(errado.esperado, 2700);
  assert.equal(errado.diferenca, -700);
  assert.equal(conferirTotal([L({ quantidade: "3", preco_unit: "33.33" })], 0, "99.99").ok, true, "centavos por linha");
});

test("alcada no servidor: mesmo resultado da tela e niveis da Politica V1", () => {
  const linhas = [L()];
  const tela = analise(linhas, { modo: "rs", valor: 0 }, { imp: { produto: 6, servico: 6 }, v: 0 });
  const srv = alcadaServidor(linhas, 10000, P);
  assert.equal(srv.resolvido, true);
  assert.equal(srv.mc_politica, tela.mcPct);
  assert.equal(srv.alcada, "FLUXO NORMAL");
  assert.equal(srv.precisa_direcao, false);
  // 4% de desconto: direcao
  const d4 = alcadaServidor(linhas, 9600, P);
  assert.equal(d4.alcada, "DIRECAO");
  assert.equal(d4.precisa_direcao, true);
  assert.equal(d4.mc_politica, analise(linhas, { modo: "pct", valor: 4 }, { imp: { produto: 6, servico: 6 }, v: 0 }).mcPct, "mesmo motor da tela");
  // 60% de desconto: margem negativa -> extraordinaria
  const d60 = alcadaServidor(linhas, 4000, P);
  assert.equal(d60.alcada, "EXTRAORDINARIA");
  assert.equal(d60.precisa_direcao, true);
  // ate 2% com MC >= 32%: autonomia comercial
  const d1 = alcadaServidor(linhas, 9900, P);
  assert.equal(d1.alcada, "AUTONOMIA COMERCIAL");
  assert.equal(d1.precisa_direcao, false);
});

test("margem nao resolvida exige a direcao; servico em horas usa o custo-hora do CFO", () => {
  const semCusto = alcadaServidor([L({ custo_unit: "" })], 10000, P);
  assert.equal(semCusto.resolvido, false);
  assert.equal(semCusto.alcada, "NAO RESOLVIDO");
  assert.equal(semCusto.precisa_direcao, true);
  assert.match(semCusto.pendente, /sem custo/);
  const semImposto = alcadaServidor([L()], 10000, { ...P, tProduto: null });
  assert.equal(semImposto.precisa_direcao, true);
  const servico = [L({ tipo: "servico", quantidade: "10", unidade: "h", preco_unit: "200", custo_unit: "" })];
  assert.equal(alcadaServidor(servico, 2000, P).resolvido, false, "sem custo-hora continua nao resolvido");
  const comHora = alcadaServidor(servico, 2000, { ...P, custoHora: 80 });
  assert.equal(comHora.resolvido, true);
  assert.equal(comHora.custo_total, 800);
  assert.equal(alcadaServidor([L({ tipo: "servico", unidade: "un", custo_unit: "" })], 10000, { ...P, custoHora: 80 }).resolvido, false, "so servico em horas");
});

test("total acima da soma dos itens (itens sem preco): a receita e o total", () => {
  const itens = [L({ preco_unit: "0", custo_unit: "5000" })];
  const r = alcadaServidor(itens, 10000, P);
  assert.equal(r.resolvido, true);
  assert.equal(r.mc_politica, alcadaServidor([L()], 10000, P).mc_politica);
  assert.equal(r.desconto_pct, 0);
});

test("o vendedor ve so faixa e alcada; a direcao ve tudo", () => {
  const r = { origem: "servidor", mc_politica: 22.1, faixa: "NAO APROVADO", alcada: "EXTRAORDINARIA", margem_com_nota: 10, custo_total: 5000, precisa_direcao: true, exigencias: ["x"] };
  assert.deepEqual(resumoParaPerfil(r, false), { faixa: "NAO APROVADO", alcada: "EXTRAORDINARIA", precisa_direcao: true, pendente: null, origem: "servidor" });
  assert.equal(resumoParaPerfil(r, true).mc_politica, 22.1);
  assert.deepEqual(resumoParaPerfil(null, false), { faixa: null, alcada: null, precisa_direcao: null, pendente: null, origem: null });
});

test("aprovacao da direcao destrava o envio e o pedido", () => {
  assert.equal(exigeDirecao("FLUXO NORMAL"), false);
  assert.equal(exigeDirecao("AUTONOMIA COMERCIAL"), false);
  assert.equal(exigeDirecao("DIRECAO"), true);
  assert.equal(exigeDirecao(undefined), true, "sem alcada = nao resolvida");
  assert.deepEqual(situacaoAprovacao({ alcada: "DIRECAO", precisa_direcao: true }, {}), { precisa: true, aprovado: false, bloqueia: true });
  assert.deepEqual(situacaoAprovacao({ alcada: "DIRECAO", precisa_direcao: true }, { aprovado_em: "2026-12-22T10:00:00Z" }), { precisa: true, aprovado: true, bloqueia: false });
  assert.equal(situacaoAprovacao({ alcada: "FLUXO NORMAL" }, {}).bloqueia, false, "orcamento antigo: pela alcada gravada");
});

test("payload leva o canal de venda e o negocio do funil quando escolhidos", () => {
  const base = { cliente: { id: "c1", nome: "Cliente TESTE" }, linhas: [L()], desconto: { modo: "rs", valor: 0 }, condicao: "", validade: "", prazo: "", observacao: "", analise: null };
  const p = paraSalvar({ ...base, canal: "Arquiteto", registroId: "11111111-1111-1111-1111-111111111111" });
  assert.equal(p.canal, "Arquiteto");
  assert.equal(p.registro_id, "11111111-1111-1111-1111-111111111111");
  const q = paraSalvar(base);
  assert.equal("canal" in q, false);
  assert.equal("registro_id" in q, false);
});
