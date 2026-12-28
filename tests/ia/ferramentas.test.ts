// Coerencia entre o motor de IA, os manuais e a tela: toda ferramenta citada nos manuais existe, tem
// nome amigavel e esquema aceito pelos provedores (Gemini e OpenAI: objeto com properties).
import { test } from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";

// banco.ts le o ambiente do Deno ao carregar: no Node, um ambiente vazio basta (nada vai a rede aqui)
(globalThis as Record<string, unknown>).Deno = { env: { get: () => "" } };
const { ferramentasDoSetor, procedimentosDoSetor } = await import("../../supabase/functions/_shared/ia/ferramentas.ts");
const { FERRAMENTA } = await import("../../apps/web/js/data/ferramentas_ia.js");

function validarEsquema(e: Record<string, unknown>, onde: string) {
  assert.ok(["object", "string", "number", "integer", "boolean", "array"].includes(String(e.type)), `${onde}: tipo ${e.type}`);
  assert.ok(!("additionalProperties" in e), `${onde}: additionalProperties não é aceito pelo Gemini`);
  if (e.type === "object") {
    assert.ok(e.properties && typeof e.properties === "object", `${onde}: object sem properties`);
    for (const [k, v] of Object.entries(e.properties as Record<string, Record<string, unknown>>)) validarEsquema(v, `${onde}.${k}`);
    for (const r of (e.required as string[]) ?? []) assert.ok(r in (e.properties as object), `${onde}: required ${r} fora de properties`);
  }
}

test("toda ferramenta tem nome único, descrição, esquema válido e nome amigável na tela", () => {
  const fs = ferramentasDoSetor("financas");
  assert.ok(fs.length >= 20);
  assert.equal(new Set(fs.map((f) => f.nome)).size, fs.length);
  for (const f of fs) {
    assert.match(f.nome, /^[a-z][a-z0-9_]{2,40}$/);
    assert.ok(f.descricao.length > 20, f.nome);
    validarEsquema(f.parametros as unknown as Record<string, unknown>, f.nome);
    assert.ok(FERRAMENTA[f.nome], `sem nome amigável: ${f.nome}`);
  }
});

test("diretores fora de finanças não recebem ferramentas financeiras", () => {
  const nomes = ferramentasDoSetor("marketing").map((f) => f.nome);
  assert.ok(nomes.includes("manual_do_diretor") && nomes.includes("consultar_precedentes"));
  assert.ok(!nomes.includes("analisar_orcamento") && !nomes.includes("fluxo_13_semanas"));
});

test("comercial: CSO, CMO e CEO recebem as ferramentas do setor, com esquema válido e nome amigável; o CFO e operações não", () => {
  const COM = ["base_comercial", "funil_comercial", "canais_e_cadencias", "implantacao_comercial", "metas_comerciais", "funil_reverso"];
  for (const setor of ["vendas", "marketing", "direcao"]) {
    const fs = ferramentasDoSetor(setor);
    for (const n of COM) {
      const f = fs.find((x) => x.nome === n);
      assert.ok(f, `${setor} sem ${n}`);
      validarEsquema(f!.parametros as unknown as Record<string, unknown>, n);
      assert.ok(FERRAMENTA[n], `sem nome amigável: ${n}`);
    }
  }
  for (const setor of ["financas", "operacoes"]) assert.ok(!ferramentasDoSetor(setor).some((f) => COM.includes(f.nome)), setor);
  // a direcao continua com as financeiras
  assert.ok(ferramentasDoSetor("direcao").some((f) => f.nome === "analisar_orcamento"));
  const cso = procedimentosDoSetor("vendas");
  assert.ok(cso.some((p) => p.startsWith("Defina as metas do comercial") && p.includes("funil_reverso")));
});

test("as ferramentas citadas nos manuais existem no motor do setor", () => {
  for (const arq of readdirSync("setores/manuais").filter((x) => x.endsWith(".json"))) {
    const setor = arq.replace(".json", "");
    const m = JSON.parse(readFileSync(`setores/manuais/${arq}`, "utf8"));
    const existem = new Set(ferramentasDoSetor(setor).map((f) => f.nome));
    for (const p of m.procedimentos) for (const f of p.ferramentas_veos ?? []) assert.ok(existem.has(f), `${setor}: "${p.pedido}" cita ${f}`);
  }
  const cfo = procedimentosDoSetor("financas");
  assert.ok(cfo.some((p) => p.startsWith("Quanto devo cobrar por este projeto?") && p.includes("simular_correcao_orcamento")));
});

// ---- Cobertura ampliada (22/12/2026): a UNIÃO dos nove conjuntos de ferramentas, não só Finanças.
const SETORES = ["direcao", "financas", "vendas", "marketing", "operacoes", "tecnologia", "posvenda", "pessoas", "secretaria"];

test("a união das ferramentas dos nove setores tem nome único, descrição, esquema válido e nome amigável", () => {
  const uniao = new Map<string, ReturnType<typeof ferramentasDoSetor>[number]>();
  for (const s of SETORES) for (const f of ferramentasDoSetor(s)) uniao.set(f.nome, f);
  assert.ok(uniao.size >= 35, `esperava ao menos 35 ferramentas na união, achei ${uniao.size}`);
  for (const f of uniao.values()) {
    assert.match(f.nome, /^[a-z][a-z0-9_]{2,40}$/);
    assert.ok(f.descricao.length > 20, f.nome);
    validarEsquema(f.parametros as unknown as Record<string, unknown>, f.nome);
    assert.ok(FERRAMENTA[f.nome], `sem nome amigável: ${f.nome}`);
  }
  // o mapa da tela não guarda nomes de ferramentas que não existem mais
  for (const nome of Object.keys(FERRAMENTA)) assert.ok(uniao.has(nome), `nome amigável órfão: ${nome}`);
});

test("permissões por setor: cada ferramenta de leitura nova só chega a quem deve", () => {
  const tem = (setor: string, nome: string) => ferramentasDoSetor(setor).some((f) => f.nome === nome);
  // todos recebem o manual, os precedentes, o conhecimento sênior e a entrevista da empresa
  for (const s of SETORES) for (const n of ["manual_do_diretor", "consultar_precedentes", "conhecimento_senior", "entrevista_da_empresa"]) assert.ok(tem(s, n), `${s} sem ${n}`);
  // saúde técnica do sistema: só Tecnologia e Direção (o CMO usa a leitura limitada de entregabilidade)
  for (const s of SETORES) assert.equal(tem(s, "saude_do_sistema"), ["tecnologia", "direcao"].includes(s), `saude_do_sistema em ${s}`);
  for (const s of SETORES) assert.equal(tem(s, "entregabilidade_de_email"), ["marketing", "tecnologia", "direcao"].includes(s), `entregabilidade_de_email em ${s}`);
  // orçamento do VEOS: Finanças, Direção, Operações e Comercial; Marketing não
  for (const s of SETORES) assert.equal(tem(s, "orcamento_do_veos"), ["financas", "direcao", "operacoes", "vendas"].includes(s), `orcamento_do_veos em ${s}`);
  // ferramentas financeiras seguem restritas a Finanças e Direção
  for (const s of SETORES) assert.equal(tem(s, "analisar_orcamento"), ["financas", "direcao"].includes(s), `analisar_orcamento em ${s}`);
});

test("manuais de todos os nove setores só citam ferramentas que o setor realmente recebe", () => {
  for (const setor of SETORES) {
    const m = JSON.parse(readFileSync(`setores/manuais/${setor}.json`, "utf8"));
    const existem = new Set(ferramentasDoSetor(setor).map((f) => f.nome));
    for (const p of m.procedimentos) for (const f of p.ferramentas_veos ?? []) assert.ok(existem.has(f), `${setor}: "${p.pedido}" cita ${f}`);
    // gatilhos do conhecimento sênior: ferramentas sugeridas que não existem para o setor são lacuna de documentação
    for (const g of m.conhecimento?.gatilhos_do_agente ?? []) for (const f of g.ferramentas_sugeridas ?? []) if (!existem.has(f)) console.warn(`AVISO ${setor}/${g.evento}: ferramenta sugerida sem acesso: ${f}`);
  }
});

test("em qualquer setor, a pessoa pergunta o que já foi feito e onde foi parar", () => {
  for (const s of ["direcao", "financas", "vendas", "marketing", "operacoes", "tecnologia", "posvenda", "pessoas", "secretaria"]) assert.ok(ferramentasDoSetor(s).some((f) => f.nome === "o_que_foi_feito"), s);
});
