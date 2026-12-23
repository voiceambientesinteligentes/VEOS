// Alcada do orcamento calculada no servidor com o MESMO motor da tela (Politica V1), conferencia do total e o que cada perfil ve.
import assert from "node:assert/strict";
import { test } from "node:test";
import { alcadaServidor, analise, conferirTotal, exigeDirecao, paraSalvar, proximoPasso, resumoParaPerfil, situacaoAprovacao, vDoCanal } from "../../apps/web/js/domain/orcamento.js";

// custo_catalogo = o que o servidor acha no catalogo (produtos.custo_ultimo); sem a chave = item fora do catalogo
const L = (o = {}) => ({ secao: "Sala", tipo: "produto", nome: "Item", quantidade: "1", unidade: "un", preco_unit: "10000", custo_unit: "5000", custo_catalogo: 5000, ...o });
const fora = (o = {}) => { const { custo_catalogo: _c, ...l } = L(o); return l; };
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
  const semCusto = alcadaServidor([L({ custo_unit: "", custo_catalogo: null })], 10000, P);
  assert.equal(semCusto.resolvido, false);
  assert.equal(semCusto.alcada, "NAO RESOLVIDO");
  assert.equal(semCusto.precisa_direcao, true);
  assert.match(semCusto.pendente, /sem custo/);
  const semImposto = alcadaServidor([L()], 10000, { ...P, tProduto: null });
  assert.equal(semImposto.precisa_direcao, true);
  const servico = [fora({ tipo: "servico", quantidade: "10", unidade: "h", preco_unit: "200", custo_unit: "" })];
  assert.equal(alcadaServidor(servico, 2000, P).resolvido, false, "sem custo-hora continua nao resolvido");
  const comHora = alcadaServidor(servico, 2000, { ...P, custoHora: 80 });
  assert.equal(comHora.resolvido, true);
  assert.equal(comHora.custo_total, 800);
  assert.equal(alcadaServidor([fora({ tipo: "servico", unidade: "un", custo_unit: "" })], 10000, { ...P, custoHora: 80 }).resolvido, false, "so servico em horas");
});

test("custo do servidor: catalogo manda, o digitado sozinho nao vale (V0/F3)", () => {
  // custo digitado R$ 1,00 num produto de custo 4.801,27 no catalogo: margem nao resolvida (exige a direcao)
  const rebaixado = alcadaServidor([L({ preco_unit: "9000", custo_unit: "1.00", custo_catalogo: 4801.27 })], 9000, P);
  assert.equal(rebaixado.precisa_direcao, true);
  assert.equal(rebaixado.alcada, "NAO RESOLVIDO");
  assert.match(rebaixado.pendente, /abaixo do catálogo/);
  assert.doesNotMatch(rebaixado.pendente, /4\.?801|1,00/, "o texto que o vendedor ve nao leva o custo");
  assert.equal(rebaixado.custos_conferidos[0].custo_catalogo, 4801.27);
  assert.equal(rebaixado.regra, 2);
  // custo 0 em produto do catalogo tambem
  assert.equal(alcadaServidor([L({ custo_unit: "0" })], 10000, P).precisa_direcao, true);
  // item livre (fora do catalogo) com custo digitado: nao da para conferir
  const livre = alcadaServidor([fora()], 10000, P);
  assert.equal(livre.precisa_direcao, true);
  assert.match(livre.pendente, /fora do catálogo/);
  // R$ 1 no catalogo = marcador do Zoho (sem custo)
  assert.equal(alcadaServidor([L({ custo_catalogo: 1 })], 10000, P).precisa_direcao, true);
  // custo acima do catalogo vale (fator de importacao, frete); vazio usa o do catalogo com o fator medio
  assert.equal(alcadaServidor([L({ custo_unit: "6000" })], 10000, P).custo_total, 6000);
  assert.equal(alcadaServidor([L({ custo_unit: "", custo_catalogo: 100 })], 10000, P).custo_total, 120.5);
  // servico em horas: no minimo o custo-hora do CFO (R$ 1/h digitado nao baixa a margem)
  const hora = alcadaServidor([fora({ tipo: "servico", quantidade: "10", unidade: "h", preco_unit: "200", custo_unit: "1" })], 2000, { ...P, custoHora: 80 });
  assert.equal(hora.custo_total, 800);
  assert.equal(alcadaServidor([fora({ tipo: "servico", quantidade: "10", unidade: "h", preco_unit: "200", custo_unit: "1" })], 2000, P).precisa_direcao, true, "sem custo-hora: nao resolvido");
});

// sem tabela informada a receita e o total (o desconto nao aparece): por isso o fechamento da negociacao exige a tabela
// (fluxo.ts recusa com 400 quando os itens nao somam o total e nao veio a tabela); o caso com tabela esta no teste F1
test("total acima da soma dos itens sem tabela informada: a receita e o total", () => {
  const itens = [L({ preco_unit: "0", custo_unit: "5000" })];
  const r = alcadaServidor(itens, 10000, P);
  assert.equal(r.resolvido, true);
  assert.equal(r.mc_politica, alcadaServidor([L()], 10000, P).mc_politica);
  assert.equal(r.desconto_pct, 0);
});

test("negociacao com linhas sem preco: a tabela informada conta como desconto (F1)", () => {
  const itens = [L({ preco_unit: "0", custo_unit: "5000" })];
  // tabela 10.000, negociado 9.200: 8% de desconto (antes saia 0% e FLUXO NORMAL)
  const r = alcadaServidor(itens, 9200, P, { tabela: 10000 });
  assert.equal(r.desconto_pct, 8);
  assert.equal(r.precisa_direcao, true);
  assert.notEqual(r.alcada, "FLUXO NORMAL");
  assert.equal(r.mc_politica, alcadaServidor([L()], 9200, P).mc_politica, "mesmo resultado que os itens com preco");
  // tabela menor que a soma dos itens nao muda nada (vale a soma)
  assert.equal(alcadaServidor([L()], 9600, P, { tabela: 5000 }).desconto_pct, 4);
});

test("canal de venda: sem canal conta o mais caro; RT e comissao informados nunca baixam (F2)", () => {
  const p = { v: 3, vDetalhe: { cartao: 1 }, canais: [{ nome: "Direto", rt: 0, comissao: 2, v: 3 }, { nome: "Arquiteto", rt: 10, comissao: 2, v: 13 }] };
  assert.deepEqual(vDoCanal(p, "Direto"), { v: 3, canal: "Direto" });
  assert.equal(vDoCanal(p, null).v, 13, "sem canal: o mais restritivo");
  assert.equal(vDoCanal(p, "Inexistente").v, 13);
  assert.equal(vDoCanal(p, null, { rt_pct: 15, comissao_pct: 2 }).v, 18, "cartao + comissao + RT informados");
  assert.equal(vDoCanal(p, "Arquiteto", { extras_pct: 2 }).v, 15, "custos adicionais a mao somam");
  assert.equal(vDoCanal(p, "Direto", { exigirRt: true }).v, 13, "cliente indicado por parceiro em canal sem RT");
  // o canal muda a alcada: 1% de desconto e autonomia comercial na venda direta, mas com RT de 10% a MC cai abaixo de 32%
  const linhas = [L()];
  assert.equal(alcadaServidor(linhas, 9900, { ...P, v: vDoCanal(p, "Direto").v }).precisa_direcao, false);
  assert.equal(alcadaServidor(linhas, 9900, { ...P, v: vDoCanal(p, null).v }).precisa_direcao, true);
});

test("o vendedor ve so faixa e alcada; a direcao ve tudo", () => {
  const r = { origem: "servidor", mc_politica: 22.1, faixa: "NAO APROVADO", alcada: "EXTRAORDINARIA", margem_com_nota: 10, custo_total: 5000, precisa_direcao: true, exigencias: ["x"] };
  assert.deepEqual(resumoParaPerfil({ ...r, canal: "Arquiteto", custos_conferidos: [{ custo_catalogo: 10 }] }, false), { faixa: "NAO APROVADO", alcada: "EXTRAORDINARIA", precisa_direcao: true, pendente: null, origem: "servidor", canal: "Arquiteto" });
  assert.equal(resumoParaPerfil(r, true).mc_politica, 22.1);
  assert.deepEqual(resumoParaPerfil(null, false), { faixa: null, alcada: null, precisa_direcao: null, pendente: null, origem: null, canal: null });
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

test("proximo passo mostra a fila da direcao e a devolucao", () => {
  assert.equal(proximoPasso({ estado: "rascunho", precisa_direcao: "true" }), "Aguardando a aprovação da direção");
  assert.equal(proximoPasso({ estado: "rascunho", precisa_direcao: "true", aprovado_em: "2026-12-23T10:00:00Z" }), "Gerar o PDF e enviar ao cliente");
  assert.match(proximoPasso({ estado: "rascunho", precisa_direcao: "true", devolvido_em: "2026-12-23T10:00:00Z", motivo_devolucao: "desconto alto" }), /Devolvido pela direção \(desconto alto\)/);
  assert.equal(proximoPasso({ estado: "rascunho", precisa_direcao: "false" }), "Gerar o PDF e enviar ao cliente");
});

test("Negociacao ao Vivo salva o orcamento com o canal e os custos adicionais (F2)", async () => {
  const { paraOrcamentoVeos } = await import("../../apps/web/js/domain/precificacao.js");
  const r = { liquido: 100000n, tabela: 100000n, custoTotal: 50000n, pctH: 3000n, comNota: { impostos: null, margemH: 2000n }, alcada: { nivel: "FLUXO NORMAL" } };
  const itens = [{ item_id: null, nome: "Item", tipo: "produto", quantidade: "1", preco_unit: "1000.00", custo_unit: "500.0000" }];
  const p = paraOrcamentoVeos(r, itens, { cliente: "Cliente TESTE", canal: "Arquiteto", extrasPct: 2.5 });
  assert.equal(p.canal, "Arquiteto");
  assert.equal(p.extras_pct, 2.5);
  const q = paraOrcamentoVeos(r, itens, { cliente: "Cliente TESTE" });
  assert.equal("canal" in q, false);
  assert.equal("extras_pct" in q, false);
});

test("trava da proposta: preparar e enviar mensagem com origem proposta:<id> passam pela alcada (F5/FL3)", async () => {
  // o caminho completo (vendas recebe 403) esta no teste online tests/online/e2e_alcada_orcamento.mjs
  const { readFileSync } = await import("node:fs");
  const src = readFileSync(new URL("../../supabase/functions/api/notificacoes.ts", import.meta.url), "utf8");
  assert.match(src, /async function exigirAlcadaDaProposta[\s\S]*?exigirAlcada\(eu, o, "ir ao cliente"\)/);
  const preparo = src.indexOf('if (!ORIGEM_RE.test(origem)) throw new HttpError(400, "origem inválida");');
  assert.ok(preparo > 0 && src.indexOf("await exigirAlcadaDaProposta(eu, origem);") > preparo, "preparo confere a alcada");
  const envio = src.indexOf('acao === "enviar"');
  assert.ok(envio > 0 && src.indexOf("await exigirAlcadaDaProposta(eu, m.origem);") > envio, "envio confere a alcada");
  const re = /^proposta:([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})$/;
  assert.ok(re.test("proposta:11111111-1111-1111-1111-111111111111"));
  assert.equal(re.test("proposta:EST-000123"), false, "proposta do Zoho nao tem alcada do VEOS");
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
