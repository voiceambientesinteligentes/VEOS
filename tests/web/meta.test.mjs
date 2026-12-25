// Avisos da Meta (Instagram e WhatsApp): assinatura, leitura do aviso e prevencao de repeticao. Dados inventados.
import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import { test } from "node:test";
import { assinaturaMetaValida, eventosDaMeta, identidadeDoEvento, quandoMeta, segredoDoAppValido, tokenMetaValido } from "../../apps/web/js/domain/meta.js";

const AGORA = Date.parse("2026-12-25T12:00:00Z");
const seg = String(AGORA / 1000);

test("assinatura: aceita so a da Meta, sobre os bytes exatos", async () => {
  const bytes = new TextEncoder().encode('{"object":"instagram","t":"ação"}');
  const certa = `sha256=${createHmac("sha256", "segredo").update(bytes).digest("hex")}`;
  assert.equal(await assinaturaMetaValida("segredo", bytes, certa), true);
  assert.equal(await assinaturaMetaValida("outro", bytes, certa), false);
  assert.equal(await assinaturaMetaValida("segredo", new TextEncoder().encode("{}"), certa), false);
  for (const ruim of [null, "", "sha256=", certa.slice(7)]) assert.equal(await assinaturaMetaValida("segredo", bytes, ruim), false);
  assert.equal(await assinaturaMetaValida("", bytes, certa), false);
});

test("WhatsApp: mensagem, midia com legenda e situacao do envio", () => {
  const ev = eventosDaMeta({ object: "whatsapp_business_account", entry: [{ id: "1", changes: [{ field: "messages", value: { metadata: { phone_number_id: "99" }, contacts: [{ wa_id: "5500", profile: { name: "TESTE" } }],
    messages: [{ from: "5500", id: "wamid.1", timestamp: seg, type: "text", text: { body: "oi" } }, { from: "5500", id: "wamid.2", timestamp: seg, type: "image", image: { caption: "planta" } }, { from: "5500", id: "wamid.3", timestamp: seg, type: "audio", audio: {} }],
    statuses: [{ id: "wamid.0", status: "delivered", timestamp: seg, recipient_id: "5500" }] } }] }] }, AGORA);
  assert.deepEqual(ev.map((e) => [e.tipo, e.texto]), [["mensagem", "oi"], ["mensagem", "planta"], ["mensagem", "[audio]"], ["situacao", null]]);
  assert.equal(ev[0].nome, "TESTE");
  assert.equal(ev[0].conta, "99");
  assert.equal(ev[0].ocorrido_em, "2026-12-25T12:00:00.000Z");
});

test("Instagram: mensagem recebida, eco da empresa e comentario", () => {
  const ev = eventosDaMeta({ object: "instagram", entry: [{ id: "7", time: AGORA, messaging: [
    { sender: { id: "c" }, recipient: { id: "7" }, timestamp: AGORA, message: { mid: "m1", text: "quanto custa?" } },
    { sender: { id: "7" }, recipient: { id: "c" }, timestamp: AGORA, message: { mid: "m2", text: "bom dia", is_echo: true } }] },
  { id: "7", time: AGORA, changes: [{ field: "comments", value: { id: "k1", text: "lindo", from: { id: "c", username: "teste" } } }] }] }, AGORA);
  assert.deepEqual(ev.map((e) => [e.tipo, e.contato, e.texto]), [["mensagem", "c", "quanto custa?"], ["eco", "c", "bom dia"], ["comentario", "c", "lindo"]]);
});

test("mesmo aviso = mesma identidade; situacoes diferentes do mesmo envio nao se confundem", () => {
  const st = (status) => eventosDaMeta({ object: "whatsapp_business_account", entry: [{ changes: [{ value: { statuses: [{ id: "x", status, timestamp: seg }] } }] }] }, AGORA)[0];
  assert.equal(identidadeDoEvento(st("sent")), identidadeDoEvento(st("sent")));
  assert.notEqual(identidadeDoEvento(st("sent")), identidadeDoEvento(st("read")));
});

test("aviso estranho nao derruba e data absurda vira agora", () => {
  for (const c of [null, {}, { object: "page", entry: [{}] }, { object: "instagram" }, { object: "instagram", entry: [{}] }]) assert.deepEqual(eventosDaMeta(c, AGORA), []);
  assert.equal(quandoMeta("abc", AGORA), new Date(AGORA).toISOString());
  assert.equal(quandoMeta(AGORA * 10, AGORA), new Date(AGORA).toISOString());
  assert.equal(segredoDoAppValido("a".repeat(32)), true);
  assert.equal(tokenMetaValido("curto"), false);
});
