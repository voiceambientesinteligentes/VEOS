import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { avisoVazamento, vazamentosDeCusto } from "../../apps/web/js/domain/campanha.js";
import { MODELOS_ARQUITETO } from "../../apps/web/js/domain/modelos_arquitetos.js";
import { MODELOS_WHATSAPP } from "../../apps/web/js/domain/modelos_whatsapp.js";
import { PAUTAS } from "../../apps/web/js/domain/conteudo.js";

const motivos = (t) => vazamentosDeCusto(t).map((x) => x.motivo);

test("campanha: acha custo, margem e preço de compra (com e sem acento, maiúsculas)", () => {
  assert.deepEqual(motivos("Trabalhamos com MARGEM de 35% sobre o equipamento."), ["margem"]);
  assert.deepEqual(motivos("O preço de compra do teclado é baixo."), ["preço de compra"]);
  assert.deepEqual(motivos("o preco de custo caiu"), ["preço de compra"]);
  assert.deepEqual(motivos("Custo médio do produto: R$ 300"), ["custo interno"]);
  assert.deepEqual(motivos("o custo dos equipamentos importados"), ["custo interno"]);
  assert.deepEqual(motivos("Nosso custo é menor"), ["custo interno"]);
  assert.deepEqual(motivos("aplicamos markup de 2x"), ["markup"]);
  assert.deepEqual(motivos("o mark-up é fixo"), ["markup"]);
  assert.deepEqual(motivos("com lucro garantido"), ["lucro"]);
  assert.deepEqual(motivos("desconto do fornecedor repassado"), ["desconto de fornecedor"]);
  assert.deepEqual(motivos("o valor pago ao fabricante"), ["valor pago ao fornecedor"]);
  assert.deepEqual(motivos("compramos por R$ 120 e vendemos"), ["preço de compra"]);
  assert.deepEqual(motivos("preço FOB em dólar"), ["custo de importação (FOB/CIF)"]);
});

test("campanha: o trecho vem do texto original (com acento) e na ordem em que aparece", () => {
  const v = vazamentosDeCusto("Ótimo custo-benefício, mas o Preço de Compra e a Margem ficam aqui.");
  assert.deepEqual(v.map((x) => x.trecho), ["Preço de Compra", "Margem"]);
});

test("campanha: texto de marketing comum passa (custo-benefício, sem custo, retrabalho, preço de venda)", () => {
  for (const t of [
    "Ótimo custo-benefício para o seu cliente.",
    "Sem custo para o escritório: o caderno técnico é nosso presente.",
    "Prever a infraestrutura evita custo de retrabalho na obra.",
    "Fazemos a proposta técnica e o orçamento para o cliente.",
    "Margarida e Marcos, arquitetos de Itajaí, vão gostar.",
    "",
    null,
  ]) assert.deepEqual(vazamentosDeCusto(t), [], String(t));
});

test("campanha: modelos de e-mail, WhatsApp, pautas do Instagram e modelos do Marketing não vazam custos", () => {
  for (const m of MODELOS_ARQUITETO) assert.deepEqual(vazamentosDeCusto(JSON.stringify(m)), [], m.id);
  for (const m of MODELOS_WHATSAPP) assert.deepEqual(vazamentosDeCusto(m.texto), [], m.id);
  for (const p of PAUTAS) assert.deepEqual(vazamentosDeCusto(JSON.stringify(p)), [], p.id ?? p.tema ?? "pauta");
  const mkt = JSON.parse(readFileSync("setores/marketing.json", "utf8"));
  const externos = mkt.modelos.filter((m) => m.id !== "brief_campanha"); // o brief é interno e fala da regra
  for (const m of externos) assert.deepEqual(vazamentosDeCusto(`${m.assunto}\n${m.corpo}`), [], m.id);
});

test("campanha: aviso curto, sem repetir trecho, vazio quando não há nada", () => {
  assert.equal(avisoVazamento([]), "");
  const a = avisoVazamento(vazamentosDeCusto("margem, margem e preço de compra"));
  assert.match(a, /"margem", "preço de compra"/);
  assert.match(a, /não mostra custo, margem nem preço de compra/);
});

test("campanha: a campanha guarda quem revisou e quando, e a regra avisa campanha ativa sem revisão", () => {
  const mkt = JSON.parse(readFileSync("setores/marketing.json", "utf8"));
  const campanha = mkt.registros.find((r) => r.tipo === "campanha");
  assert.ok(campanha.campos.some((c) => c.id === "material_revisado_por"));
  assert.ok(campanha.campos.some((c) => c.id === "data_revisao_material" && c.tipo === "data"));
  const s = mkt.sentinelas.find((x) => x.id === "MKT_CAMPANHA_SEM_REVISAO");
  assert.equal(s.gatilho.tipo, "faltando");
  assert.equal(s.gatilho.campo, "data_revisao_material");
  assert.deepEqual(s.gatilho.filtros, [{ campo: "estado", igual: "ativa" }]);
});
