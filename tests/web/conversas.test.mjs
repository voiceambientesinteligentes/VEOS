// Regras das Conversas (domain/conversas.js e domain/voz_ogg.js): janela de 24 h, telefone, arquivos aceitos, traducao do aviso e corpo do envio.
import assert from "node:assert/strict";
import test from "node:test";
import { corpoWhatsApp, corposInstagram, janelaAberta, janelaLivre, mensagemDoEvento, modeloParaTela, pedacosDoTexto, preencherModelo, recusaDoArquivo, resumoDaMensagem, soEmoji, telefoneDeEnvio, telefoneLegivel, tipoDeEnvio } from "../../apps/web/js/domain/conversas.js";
import { wav } from "../../apps/web/js/domain/voz_ogg.js";

test("a janela fecha 24 horas depois da ultima mensagem da pessoa", () => {
  const agora = Date.parse("2026-12-26T12:00:00Z");
  assert.equal(janelaAberta({ recebida_em: "2026-12-25T12:00:01Z" }, agora), true);
  assert.equal(janelaAberta({ recebida_em: "2026-12-25T11:59:59Z" }, agora), false);
  assert.equal(janelaAberta({ recebida_em: null }, agora), false);
  // Instagram: 7 dias para escrever, 24 h para reagir
  const tresDias = { canal: "instagram", recebida_em: "2026-12-23T12:00:00Z" };
  assert.equal(janelaAberta(tresDias, agora), true);
  assert.equal(janelaLivre(tresDias, agora), false);
  assert.equal(janelaAberta({ canal: "instagram", recebida_em: "2026-12-19T11:00:00Z" }, agora), false);
  assert.equal(corposInstagram({ id: "1" }, { tipo: "texto", texto: "oi" }, null, true)[0].tag, "HUMAN_AGENT");
  assert.equal("tag" in corposInstagram({ id: "1" }, { tipo: "texto", texto: "oi" })[0], false);
});
test("telefone sem pais e do Brasil; incompleto nao passa", () => {
  assert.equal(telefoneDeEnvio("(47) 99999-0000"), "5547999990000");
  assert.equal(telefoneDeEnvio("+1 555 180 1748"), "15551801748");
  assert.equal(telefoneDeEnvio("99999-0000"), null);
  assert.equal(telefoneLegivel("5547999990000"), "+55 47 99999-0000");
});
test("arquivo que o canal nao aceita vai como documento ou e recusado com motivo", () => {
  assert.equal(recusaDoArquivo("whatsapp", { tipo: "imagem", mime: "image/jpeg", tamanho: 1000 }), null);
  assert.equal(tipoDeEnvio("whatsapp", { mime: "video/webm", tamanho: 1000 }), "documento");
  assert.match(recusaDoArquivo("instagram", { tipo: "documento", mime: "application/zip", tamanho: 1000 }), /PDF/);
  assert.match(recusaDoArquivo("whatsapp", { tipo: "audio", mime: "audio/webm", tamanho: 1000 }), /formato/);
});
test("aviso do WhatsApp vira mensagem, reacao ou aviso de apagada", () => {
  const foto = mensagemDoEvento({ canal: "whatsapp", tipo: "mensagem", conta: "1", contato: "55", provedor_id: "x", dados: { type: "image", image: { id: "9", mime_type: "image/jpeg", caption: "sala" } } });
  assert.equal(foto.tipo, "imagem"); assert.equal(foto.texto, "sala"); assert.equal(foto.midia[0].id, "9");
  assert.equal(mensagemDoEvento({ canal: "whatsapp", tipo: "mensagem", conta: "1", contato: "55", dados: { type: "reaction", reaction: { message_id: "m", emoji: "👍" } } }).acao, "reacao");
});
test("corpo do envio: voz vai como voz e o Instagram manda o texto depois do arquivo", () => {
  assert.equal(corpoWhatsApp("55", { tipo: "audio", midia: { link: "https://x", voz: true } }).audio.voice, true);
  assert.equal(corposInstagram("1", { tipo: "imagem", texto: "oi", midia: { link: "https://x" } }).length, 2);
});
test("modelo aprovado mostra os espacos; texto formatado e emoji", () => {
  const m = modeloParaTela({ status: "APPROVED", name: "a", language: "pt_BR", components: [{ type: "BODY", text: "Olá {{1}}" }] });
  assert.deepEqual(m.campos, ["1"]); assert.equal(preencherModelo(m.corpo, { 1: "Ana" }), "Olá Ana");
  assert.equal(modeloParaTela({ status: "PENDING" }), null);
  assert.deepEqual(pedacosDoTexto("um *dois* 3*4*5").map((p) => p.tipo), [null, "negrito", null]);
  assert.equal(soEmoji("👏👏"), true); assert.equal(soEmoji("ok 👏"), false);
  assert.equal(resumoDaMensagem({ tipo: "audio" }), "Áudio");
});
test("wav sai com cabecalho certo", () => {
  const b = wav(new Float32Array(160), 16_000);
  assert.equal(new TextDecoder().decode(b.slice(0, 4)), "RIFF"); assert.equal(b.length, 44 + 320);
});
