// Avisos da Meta (Instagram e WhatsApp): assinatura, leitura do aviso e prevencao de repeticao. Dados inventados.
import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import { test } from "node:test";
import { assinaturaMetaValida, avisoDaLeitura, eventosDaMeta, identidadeDoEvento, quandoMeta, segredoDoAppValido, tokenMetaValido } from "../../apps/web/js/domain/meta.js";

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

test("leitura do Instagram: vira o mesmo evento do aviso, sem repetir, sem antigo e sem comentario da VOICE", () => {
  const em = "2026-12-25T11:00:00+0000", velho = "2026-12-01T11:00:00+0000", voice = { id: "7", username: "voice" }, ana = { id: "c", username: "ana" };
  const conversas = [{ messages: { data: [
    { id: "m2", created_time: em, from: voice, to: { data: [ana] }, message: "bom dia" },
    { id: "m1", created_time: "2026-12-25T10:00:00+0000", from: ana, to: { data: [voice] }, message: "", attachments: { data: [{ image_data: { url: "https://x.fbcdn.net/a" } }] } },
    { id: "m0", created_time: velho, from: ana, to: { data: [voice] }, message: "antiga" },
    { id: "mj", created_time: em, from: ana, to: { data: [voice] }, message: "ja tenho" }] } }];
  const publicacoes = [{ id: "p", comments: { data: [{ id: "k1", text: "lindo", timestamp: em, from: ana }, { id: "k2", text: "obrigado", timestamp: em, from: voice }, { id: "k3", text: "sem autor", timestamp: em }] } }, { id: "q" }];
  const ev = eventosDaMeta(avisoDaLeitura({ id: "7", usuario: "voice" }, conversas, publicacoes, AGORA - 7 * 86_400_000, new Set(["mj"])), AGORA);
  assert.deepEqual(ev.map((e) => [e.tipo, e.contato, e.provedor_id, e.texto]), [["mensagem", "c", "m1", "[image]"], ["eco", "c", "m2", "bom dia"], ["comentario", "c", "k1", "lindo"]]);
  assert.equal(ev[2].ocorrido_em, "2026-12-25T11:00:00.000Z");
  assert.deepEqual(eventosDaMeta(avisoDaLeitura({ id: "7" }, [], undefined, 0), AGORA), []);
});
