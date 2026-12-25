// Varredura de 22/12/2026 (agente catalogo-telas-tecnologia): menu com os papeis reais de cada rota, contrato de suporte
// do pos-venda so no texto, plano sem a area da direcao para os outros, produto novo do VEOS (PRD, ficha, foto),
// busca sem acento, exportacao do financeiro, leitura de membros/acessos e modulos do Zoho desligados na Saude.
import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";
import { registerHooks } from "node:module";
import { menuDoPerfil, itensDeBusca, NOVOS, SECOES } from "../../apps/web/js/data/navegacao.js";
import { CAPACIDADES } from "../../apps/web/js/domain/capacidades.js";

// banco.ts le o ambiente do Deno ao carregar: no Node, um ambiente vazio basta (nada vai a rede aqui).
// zoho_sync.ts usa sintaxe de TypeScript que o Node nao remove sozinho: troca pelo que a Saude usa dele.
globalThis.Deno ??= { env: { get: () => "" } };
registerHooks({
  resolve(spec, ctx, next) {
    if (spec.endsWith("/zoho_sync.ts")) return { url: "data:text/javascript,export const MODULOS_DO_ESPELHO=[\"items\",\"estimates\"];", shortCircuit: true };
    return next(spec, ctx);
  },
});
const produtos = await import("../../supabase/functions/api/produtos.ts");
const { camposProibidos } = await import("../../supabase/functions/api/contratos.ts");
const { podeVerPlano } = await import("../../supabase/functions/api/plano.ts");
const sistema = await import("../../supabase/functions/api/sistema.ts");

const hrefs = (papel) => itensDeBusca(menuDoPerfil(papel)).map((i) => i.href);
const daArea = (papel, area) => menuDoPerfil(papel).find((s) => s.id === area)?.itens.map((i) => i.href) ?? [];

test("menu Operação: cada aba só para quem a rota da API aceita", () => {
  // compras.ts VER, fluxo.ts VER, produtos.ts VER, financeiro.ts, contratos.ts VER
  assert.deepEqual(daArea("vendas", "operacao"), ["#/pedidos", "#/estoque", "#/produtos", "#/recebimentos", "#/contratos"]);
  assert.deepEqual(daArea("operacoes", "operacao"), ["#/pedidos", "#/instalacoes", "#/compras", "#/fornecedores", "#/estoque", "#/produtos", "#/recebimentos"]);
  assert.deepEqual(daArea("posvenda", "operacao"), ["#/instalacoes", "#/contratos"]);
  // instalacoes.ts VER: tecnologia e secretaria entram em Operação so pelas Instalações
  for (const p of ["tecnologia", "secretaria"]) assert.deepEqual(daArea(p, "operacao"), ["#/instalacoes"], p);
  for (const p of ["pessoas", "marketing"]) assert.ok(!menuDoPerfil(p).some((s) => s.id === "operacao"), p);
  assert.ok(daArea("financas", "operacao").includes("#/projetos") && daArea("financas", "operacao").includes("#/contas-pagar"));
  assert.ok(!daArea("operacoes", "operacao").includes("#/projetos"));
});

test("contratos de suporte saem do Financeiro e ficam na Operação (com o pós-venda)", () => {
  assert.ok(!daArea("direcao", "financeiro").includes("#/contratos"));
  assert.ok(daArea("direcao", "operacao").includes("#/contratos"));
  assert.ok(hrefs("posvenda").includes("#/contratos"));
});

test("secretaria: Contato rápido (sem o resto da área Vender) e Agenda; tecnologia e pessoas: Acessos; finanças: Exportar", () => {
  assert.deepEqual(daArea("secretaria", "vender"), ["#/contato"]);
  assert.ok(hrefs("secretaria").includes("#/agenda") && hrefs("direcao").includes("#/agenda"));
  // agenda: vendas e pos-venda marcam visita (a rota agenda/eventos aceita; convite so direcao e secretaria)
  assert.ok(hrefs("vendas").includes("#/agenda") && hrefs("posvenda").includes("#/agenda"));
  assert.ok(!hrefs("financas").includes("#/agenda") && !hrefs("tecnologia").includes("#/agenda"));
  assert.ok(NOVOS.some(([h, , , p]) => h === "#/contato" && p.includes("secretaria")));
  assert.ok(hrefs("tecnologia").includes("#/sistema/acessos") && hrefs("pessoas").includes("#/sistema/acessos"));
  // Usuarios: tecnologia e pessoas veem (so leitura; dar e tirar acesso continua so da direcao)
  assert.ok(hrefs("tecnologia").includes("#/sistema/usuarios") && hrefs("pessoas").includes("#/sistema/usuarios") && !hrefs("vendas").includes("#/sistema/usuarios"));
  assert.ok(hrefs("financas").includes("#/sistema/exportar") && !hrefs("vendas").includes("#/sistema/exportar"));
  // a direcao continua vendo todas as areas
  assert.equal(menuDoPerfil("direcao").length, SECOES.length);
});

test("rotas novas existem no roteador do site", () => {
  const main = readFileSync("apps/web/js/main.js", "utf8");
  assert.ok(main.includes("\"#/agenda\""));
  assert.ok(main.includes("de(\"agenda\"")); // a tela chega sob demanda
});

test("capacidades: a secretaria não promete ler e-mails (a caixa do Gmail é só da direção)", () => {
  const sec = CAPACIDADES.find((c) => c.setor === "secretaria");
  assert.ok(sec.itens.length >= 4);
  assert.ok(!sec.itens.some((i) => /e-?mails?.*(chegaram|caixa)|caixa do gmail/i.test(`${i.pedido} ${i.faz}`)));
});

test("plano: área direção só para a direção; financas/pessoas seguem restritas", () => {
  assert.equal(podeVerPlano({ papel: "direcao" }, "direcao"), true);
  for (const p of ["pessoas", "vendas", "tecnologia", "financas"]) assert.equal(podeVerPlano({ papel: p }, "direcao"), false, p);
  assert.equal(podeVerPlano({ papel: "vendas" }, "vendas"), true);
  assert.equal(podeVerPlano({ papel: "vendas" }, "financas"), false);
  assert.equal(podeVerPlano({ papel: "financas" }, "financas"), true);
});

test("contrato de suporte: pós-venda só muda descrição e observação", () => {
  assert.deepEqual(camposProibidos("posvenda", { descricao: "x", observacao: "y" }), []);
  assert.deepEqual(camposProibidos("posvenda", { valor_mensal: 300, descricao: "x" }), ["valor_mensal"]);
  assert.deepEqual(camposProibidos("posvenda", { estado: "encerrado", fim: null, dia_vencimento: 5 }), ["estado", "fim", "dia_vencimento"]);
  assert.deepEqual(camposProibidos("financas", { valor_mensal: 300, estado: "suspenso" }), []);
  assert.deepEqual(camposProibidos("direcao", { valor_mensal: 300 }), []);
});

test("busca de produtos sem acento, por qualquer palavra do nome, marca, modelo, código ou categoria", () => {
  assert.equal(produtos.normalizarBusca("Sensor de Presença Ação"), "sensor de presenca acao");
  assert.deepEqual(produtos.palavrasDaBusca("Sensor de presença"), ["sensor", "presenca"]);
  assert.deepEqual(produtos.palavrasDaBusca("PRD-0012"), ["prd-0012"]);
  assert.deepEqual(produtos.palavrasDaBusca("a*b,(c) %"), ["b", "c"]); // nada que quebre o filtro do PostgREST
  assert.deepEqual(produtos.palavrasDaBusca("tv a", 2), ["tv"]);
  assert.equal(produtos.filtroBusca(["presenca", "teto"]), "&busca_norm=like.*presenca*&busca_norm=like.*teto*");
  assert.equal(produtos.filtroBusca([]), "");
});

test("produto novo: nome obrigatório, categoria do catálogo único, custo e preço positivos, ficha por linha", () => {
  const vazio = produtos.normalizarProdutoNovo({});
  assert.ok(vazio.erros.some((e) => /nome/.test(e)));
  const ok = produtos.normalizarProdutoNovo({ nome: " Sensor de presença ", marca: "Aqara", modelo: "FP2", categoria: "Automação", custo: "1.234,56", preco_venda: "2500.00", ficha: "Protocolo: Zigbee\nAlcance = 8 m\nsem atributo" });
  assert.deepEqual(ok.erros, []);
  assert.equal(ok.dados.nome, "Sensor de presença");
  assert.equal(ok.dados.unidade, "un");
  assert.equal(ok.dados.custo, 1234.56);
  assert.equal(ok.dados.preco_venda, 2500);
  assert.deepEqual(ok.dados.ficha, [{ atributo: "Protocolo", valor: "Zigbee" }, { atributo: "Alcance", valor: "8 m" }, { atributo: "Observação", valor: "sem atributo" }]);
  assert.ok(produtos.normalizarProdutoNovo({ nome: "Xy", categoria: "Brinquedos" }).erros.some((e) => /Categoria/.test(e)));
  assert.ok(produtos.normalizarProdutoNovo({ nome: "Xy", custo: "0" }).erros.some((e) => /Custo/.test(e)));
  assert.ok(produtos.normalizarProdutoNovo({ nome: "Xy", preco_venda: "abc" }).erros.some((e) => /Preço/.test(e)));
  const serv = produtos.normalizarProdutoNovo({ nome: "Instalação de rack", tipo: "servico" });
  assert.equal(serv.dados.categoria, "Serviços");
  assert.equal(serv.dados.custo, null);
  assert.deepEqual(produtos.fichaDe([{ atributo: "Cor", valor: "branco" }, { atributo: "" }]), [{ atributo: "Cor", valor: "branco" }]);
  // "1.500" sem virgula e milhar (R$ 1.500,00), nunca R$ 1,50; "12.5" continua 12,50
  assert.equal(produtos.normalizarProdutoNovo({ nome: "Xy", custo: "1.500" }).dados.custo, 1500);
  assert.equal(produtos.normalizarProdutoNovo({ nome: "Xy", custo: "1.500.000" }).dados.custo, 1500000);
  assert.equal(produtos.normalizarProdutoNovo({ nome: "Xy", custo: "12.5" }).dados.custo, 12.5);
  assert.equal(produtos.normalizarProdutoNovo({ nome: "Xy", preco_venda: "2.997,00" }).dados.preco_venda, 2997);
});

test("categorias do cadastro = nomes que o catálogo único usa", () => {
  const src = readFileSync("apps/web/js/domain/catalogo_unico.js", "utf8");
  const nomes = [...src.slice(src.indexOf("const CATEGORIAS"), src.indexOf("export function categoriaDoItem")).matchAll(/,\s*"([^"]+)"\]/g)].map((m) => m[1]);
  assert.ok(nomes.length >= 8);
  for (const n of [...nomes, "Outros"]) assert.ok(produtos.CATEGORIAS_CATALOGO.includes(n), n);
});

test("foto do produto: só JPEG, PNG ou WebP de verdade (pelos bytes), até 2 MB", () => {
  const png = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0]).toString("base64");
  assert.equal(produtos.lerFoto(`data:image/png;base64,${png}`).tipo, "image/png");
  const jpg = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3]).toString("base64");
  assert.equal(produtos.lerFoto(jpg).ext, "jpg");
  const webp = Buffer.concat([Buffer.from("RIFF"), Buffer.from([1, 0, 0, 0]), Buffer.from("WEBPVP8 ")]).toString("base64");
  assert.equal(produtos.lerFoto(webp).tipo, "image/webp");
  assert.throws(() => produtos.lerFoto(Buffer.from("<svg onload=alert(1)>").toString("base64")), /JPEG, PNG ou WebP/);
  assert.throws(() => produtos.lerFoto("não é base64"), /imagem/);
  const grande = Buffer.alloc(2 * 1024 * 1024 + 10, 0xff).toString("base64");
  assert.throws(() => produtos.lerFoto(grande), /2 MB/);
});

test("sistema: finanças exporta o que o contador pede; tecnologia e pessoas só leem membros e acessos", () => {
  const { liberadoForaDaDirecao: l, EXPORTA_FINANCAS } = sistema;
  assert.deepEqual(EXPORTA_FINANCAS, ["parcelas", "contas_pagar", "notas_fiscais", "movimentos_bancarios"]);
  assert.equal(l("financas", "GET", "exportar"), true);
  assert.equal(l("financas", "GET", "exportar", "parcelas"), true);
  assert.equal(l("financas", "GET", "exportar", "biblioteca"), false);
  assert.equal(l("financas", "GET", "membros"), false);
  for (const p of ["tecnologia", "pessoas"]) {
    assert.equal(l(p, "GET", "membros"), true, p);
    assert.equal(l(p, "GET", "acessos"), true, p);
    assert.equal(l(p, "POST", "membros"), false, p);
    assert.equal(l(p, "POST", "membros", "00000000-0000-0000-0000-000000000000"), false, p);
    assert.equal(l(p, "GET", "exportar", "parcelas"), false, p);
    assert.equal(l(p, "GET", "independencia"), false, p);
  }
  assert.equal(l("vendas", "GET", "acessos"), false);
});

test("saúde: módulos do Zoho fora da sincronização ativa aparecem desligados (histórico)", () => {
  const m = sistema.marcarModulosAtivos([{ produto: "books", modulo: "items", estado: "ok" }, { produto: "books", modulo: "invoices", estado: "ok" }, { produto: "crm", modulo: "Leads", estado: "erro" }], ["items", "estimates"]);
  assert.deepEqual(m.map((x) => x.ativo), [true, false, false]);
  // a lista ativa vem de zoho_sync.ts (decisao de 21/12/2026)
  assert.match(readFileSync("supabase/functions/_shared/zoho_sync.ts", "utf8"), /MODULOS_DO_ESPELHO = \["items", "estimates"\]/);
});

test("saúde: usuários sem os robôs de teste, que aparecem à parte (V30)", () => {
  const u = sistema.usuariosSemRobos(7, [{ user_id: "a" }, { user_id: "r1" }, { user_id: "b" }], ["r1", "r2"]);
  assert.deepEqual(u, { contas: 5, membros_ativos: 2, robos: { contas: 2, membros_ativos: 1 } });
  assert.deepEqual(sistema.usuariosSemRobos(2, [{ user_id: "a" }], []), { contas: 2, membros_ativos: 1, robos: { contas: 0, membros_ativos: 0 } });
  // os testes online desativam o membro robo no fim, passando ou falhando
  for (const f of ["tests/online/e2e_api.mjs", "tests/online/e2e_financeiro.mjs"]) assert.match(readFileSync(f, "utf8"), /\} finally \{\s*await desativarRobos?\(\);/, f);
  // a IA (equipe_e_horas) tambem nao conta robo como equipe
  assert.match(readFileSync("supabase/functions/_shared/ia/ferramentas.ts", "utf8"), /filter\(\(m: any\) => !robos\.has\(m\.user_id\)\)/);
});

test("LGPD: leitura do setor Pessoas e da lista de membros fora da direção fica registrada (V31)", () => {
  assert.match(readFileSync("supabase/functions/api/setores.ts", "utf8"), /if \(s\.id === "pessoas"\) await registrarAcesso\(eu\.user_id, "setor:pessoas", "leitura"\)/);
  assert.match(readFileSync("supabase/functions/api/sistema.ts", "utf8"), /if \(eu\.papel !== "direcao"\) await registrarAcesso\(eu\.user_id, "sistema:membros", "leitura"\)/);
});

test("menu: abas do Zoho só para quem o espelho libera (zoho.ts ACESSO); push/testar sem corpo não dá 'JSON inválido' (V38)", async () => {
  const { ZOHO } = await import("../../apps/web/js/data/navegacao.js");
  const z = readFileSync("supabase/functions/api/zoho.ts", "utf8");
  const bloco = z.match(/const ACESSO: Record<string, string\[\]> = \{([\s\S]*?)\};/)[1];
  for (const [produto, papeis] of Object.entries(ZOHO)) {
    const linha = bloco.match(new RegExp(`${produto}: \\[([^\\]]*)\\]`))[1];
    assert.deepEqual(papeis, JSON.parse(`[${linha}]`), produto);
  }
  assert.ok(!hrefs("pessoas").includes("#/zoho/books") && !hrefs("pessoas").includes("#/zoho/crm") && !hrefs("pessoas").includes("#/zoho/projects"));
  assert.match(readFileSync("supabase/functions/api/notificacoes.ts", "utf8"), /\(await req\.clone\(\)\.text\(\)\)\.trim\(\) \? \(\(await lerCorpo\(req\)\) \?\? \{\}\) : \{\}/);
});

test("migrações novas: função do servidor sem execução para anon/authenticated", () => {
  for (const [arq, fn] of [["20261223004000_produto_novo_veos.sql", "produto_criar(jsonb, uuid)"], ["20261223004100_bib_consultar_qualquer_palavra.sql", "bib_consultar(jsonb)"]]) {
    const sql = readFileSync(`supabase/migrations/${arq}`, "utf8");
    assert.ok(sql.includes(`revoke execute on function public.${fn} from public, anon, authenticated`), arq);
    assert.ok(sql.includes("set search_path = ''"), arq);
  }
  const bib = readFileSync("supabase/migrations/20261223004100_bib_consultar_qualquer_palavra.sql", "utf8");
  assert.match(bib, /replace\(q::text, ' & ', ' \| '\)::tsquery/);
  assert.match(bib, /bib_pode_ver\(u, b\.id\)/);
  // F11 (23/12/2026): palavra solta nao e aplicavel nem entra no conflito
  const bib2 = readFileSync("supabase/migrations/20261223050100_bib_consultar_correspondencia.sql", "utf8");
  assert.ok(bib2.includes("revoke execute on function public.bib_consultar(jsonb) from public, anon, authenticated") && bib2.includes("set search_path = ''"));
  assert.match(bib2, /if not v_exato then[\s\S]*v_aplic := false;/);
  assert.match(bib2, /x ->> 'correspondencia' = 'exata' and x ->> 'tipo' in \('decisao', 'politica'\)\) > 1/);
});
