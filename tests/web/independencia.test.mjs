import assert from "node:assert/strict";
import { test } from "node:test";

import { DEPENDENCIAS, MODULOS_ZOHO, resumoIndependencia, verificacoesIndependencia } from "../../apps/web/js/domain/independencia.js";

test("mapa de independencia: modulos unicos, situacoes validas; so produtos e orcamentos seguem em uso", () => {
  const chaves = MODULOS_ZOHO.map((m) => `${m.produto}.${m.modulo}`);
  assert.equal(new Set(chaves).size, chaves.length);
  assert.ok(MODULOS_ZOHO.every((m) => ["coberto", "parcial", "nao", "fora"].includes(m.situacao) && m.veos && m.falta));
  assert.deepEqual(MODULOS_ZOHO.filter((m) => m.situacao !== "fora").map((m) => m.modulo), ["items", "estimates"]);
  const usados = new Set(["books.items", "books.estimates", "crm.Deals"]);
  assert.deepEqual(resumoIndependencia(MODULOS_ZOHO, (p, m) => (usados.has(`${p}.${m}`) ? 10 : 0)), { usados: 2, coberto: 1, parcial: 1, nao: 0, fora: 10 });
  assert.ok(DEPENDENCIAS.every((d) => d.length === 3));
});

test("verificacoes: falta o que nao esta pronto; tudo ok quando catalogo, duplicados, pendencias, estoque, copia e espelho estao em dia (sem a verificacao de orcamentos novos)", () => {
  const falta = verificacoesIndependencia({ catalogo: { pronto: false, itens_zoho: 534, novos: 470, a_ligar: 3, parecidos: 5 }, duplicados_a_revisar: 37, cadastro_pendente: 2, produtos_sem_item: 4,
    exportacoes: { zoho_produtos: "2026-12-22T10:00:00Z" }, sync: [{ produto: "books", modulo: "items", erro: "falha" }], orcamentos_zoho_30d: 3, escritas_zoho_30d: 1 });
  assert.equal(falta.filter((x) => x.ok).length, 0);
  assert.match(falta.find((x) => x.id === "exportacao").detalhe, /orçamentos, itens dos orçamentos/);
  assert.match(falta.find((x) => x.id === "catalogo").detalhe, /473 item\(ns\) para trazer/);
  const ok = verificacoesIndependencia({ catalogo: { pronto: true, itens_zoho: 534, novos: 0, a_ligar: 0, parecidos: 0 }, duplicados_a_revisar: 0, cadastro_pendente: 0, produtos_sem_item: 0,
    exportacoes: { zoho_produtos: "2026-12-20T10:00:00Z", zoho_orcamentos: "2026-12-21T10:00:00Z", zoho_orcamento_itens: "2026-12-22T10:00:00Z" },
    sync: [{ produto: "books", modulo: "items", ultima_execucao_em: "2026-12-22T12:00:00Z" }, { produto: "books", modulo: "estimates", ultima_execucao_em: "2026-12-22T12:00:00Z" }], orcamentos_zoho_30d: 0, orcamentos_veos_30d: 5, escritas_zoho_30d: 0 });
  assert.equal(ok.every((x) => x.ok), true);
  assert.match(ok.find((x) => x.id === "exportacao").detalhe, /22\/12\/2026/);
});
