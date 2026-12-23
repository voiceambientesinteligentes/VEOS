import assert from "node:assert/strict";
import { test } from "node:test";
import { buscar, buscarSolto } from "../../apps/web/js/domain/busca.js";
import { itensDeBusca, menuDoPerfil } from "../../apps/web/js/data/navegacao.js";

const itens = itensDeBusca(menuDoPerfil("direcao"));
const achou = (q) => buscar(q, itens, 8).map((i) => i.href);

test("busca global: 'email' (com ou sem hifen) acha as telas de e-mail, nao 'Nada encontrado'", () => {
  for (const q of ["email", "e-mail", "EMAIL", "emails"]) {
    const r = achou(q);
    assert.ok(r.includes("#/email") && r.includes("#/mensagens") && r.includes("#/modelos"), `${q}: ${r}`);
  }
});

test("busca global: funcoes pelos sinonimos (alexa, codigo da amazon, whatsapp, aprovar orcamento, cliente)", () => {
  assert.ok(achou("alexa").includes("#/alexa"));
  assert.ok(achou("codigo amazon").includes("#/email"));
  assert.ok(achou("whatsapp").includes("#/whatsapp"));
  assert.ok(achou("aprovar orcamento").includes("#/orcamentos"));
  assert.ok(achou("cliente").includes("#/clientes"));
  assert.ok(achou("como comandar").includes("#/manual-dono"));
  assert.ok(buscarSolto("onde vejo os emails que chegaram", itens, 5).some((i) => i.href === "#/email"));
});

import { buscarInteligente, distancia } from "../../apps/web/js/domain/busca.js";
import { exemplosDeBusca, intencaoDaFala, itensDeIntencao } from "../../apps/web/js/domain/intencoes.js";
import { interpretar } from "../../apps/web/js/domain/comandos.js";

const todos = [...itensDeIntencao(), ...itens];
const primeiro = (q) => buscarInteligente(q, todos, 5)[0]?.href;

test("busca inteligente: erro de escrita e frase solta acham a funcao certa", () => {
  assert.equal(distancia("emial", "email", 2) <= 2, true);
  for (const [q, href] of [["emial", "#/email"], ["orcameto", "#/orcamentos/novo"], ["clinte", "#/clientes?novo=1"], ["alexsa", "#/alexa"], ["preciso fazer orçamento", "#/orcamentos/novo"], ["quero cadastrar cliente", "#/clientes?novo=1"], ["marcar reuniao", "#/agenda?novo=1"], ["fornecedr", "#/fornecedores?novo=1"]]) {
    const r = buscarInteligente(q, todos, 5).map((i) => i.href);
    assert.ok(r.includes(href), `${q} -> ${r}`);
  }
  assert.ok(primeiro("preciso fazer orçamento") === "#/orcamentos/novo");
  assert.equal(buscarInteligente("zzzzxx", todos, 5).length, 0, "lixo nao acha nada");
});

test("busca vazia mostra exemplos; so intencoes que o perfil acessa", () => {
  assert.ok(exemplosDeBusca(() => true, 6).length === 6);
  assert.equal(exemplosDeBusca((h) => h === "#/email", 6).length, 1);
  assert.equal(itensDeIntencao((h) => h === "#/nada").length, 0);
});

test("IA VEOS: desejo geral abre a tela; pedido com dados continua indo para a IA executar", () => {
  assert.equal(interpretar("preciso fazer um orçamento").rota, "#/orcamentos/novo");
  assert.equal(interpretar("quero cadastrar um cliente").rota, "#/clientes?novo=1");
  assert.equal(interpretar("ver os emails que chegaram").rota, "#/email");
  assert.equal(interpretar("Cadastre o cliente Carlos Lima").rota, undefined);
  assert.equal(interpretar("Cadastre o lead Maria Souza, 47 99999-1234, indicação do arquiteto João").rota, undefined);
  assert.equal(interpretar("Crie um orçamento para o cliente Silva com 3 pontos de Wi-Fi").rota, undefined);
  assert.equal(intencaoDaFala("Cadastre o cliente Carlos Lima"), null);
});
