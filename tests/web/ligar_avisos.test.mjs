// Ligar os avisos neste aparelho (js/ui/notificar.js): o servico de push recusa o primeiro envio a um aparelho que
// acabou de se inscrever; o VEOS inscreve e manda de novo antes de dizer que nao deu. Dados TESTE, sem rede.
import { test } from "node:test";
import assert from "node:assert/strict";

const caixa = new Map([["veos.sessao", JSON.stringify({ access_token: "t", refresh_token: "r", expira_em: Date.now() + 3_600_000, email: "teste@teste.invalid" })]]);
globalThis.localStorage = { getItem: (k) => caixa.get(k) ?? null, setItem: (k, v) => caixa.set(k, String(v)), removeItem: (k) => caixa.delete(k) };
globalThis.window = globalThis;
globalThis.PushManager = class {};
const inscricao = { toJSON: () => ({ endpoint: "https://push.exemplo.invalid/aparelho", keys: { p256dh: "p", auth: "a" } }) };
Object.defineProperty(globalThis, "navigator", { configurable: true, value: { serviceWorker: { ready: Promise.resolve({ pushManager: { getSubscription: async () => inscricao } }) } } });
// a conferencia de 5 em 5 minutos e a renovacao de 3 segundos nao interessam aqui e nao podem segurar o teste aberto
globalThis.setInterval = () => 1;
const esperar = globalThis.setTimeout;
globalThis.setTimeout = (f, ms, ...a) => { const t = esperar(f, ms, ...a); if (ms >= 3000) t.unref(); return t; };

let respostas, chave, chamadas;
globalThis.fetch = async (url) => {
  const rota = String(url).split("/api/")[1];
  chamadas.push(rota);
  const corpo = rota === "push/testar" ? { aparelhos: 1, resultados: [respostas.shift() ?? "removida"] } : { "push/chave": { chave }, "push/inscrever": { ok: true }, radar: { alertas: [] } }[rota];
  return { ok: Boolean(corpo), status: corpo ? 200 : 404, json: async () => corpo ?? {} };
};
const { ligarAvisos } = await import("../../apps/web/js/ui/notificar.js");
async function ligar(oQueVolta, { permissao = "granted", chaveDoServidor = "AQAB" } = {}) {
  respostas = [...oQueVolta]; chave = chaveDoServidor; chamadas = [];
  globalThis.Notification = { permission: permissao, requestPermission: async () => permissao };
  const r = await ligarAvisos(0);
  return { r, inscreveu: chamadas.filter((c) => c === "push/inscrever").length, mandou: chamadas.filter((c) => c === "push/testar").length };
}

test("aparelho novo recusado nas primeiras vezes: inscreve e manda de novo até chegar", async () => {
  assert.deepEqual(await ligar(["removida", "falha:rede:x", "ok"]), { r: true, inscreveu: 3, mandou: 3 });
});
test("chegou de primeira: um envio só", async () => {
  assert.deepEqual(await ligar(["ok"]), { r: true, inscreveu: 1, mandou: 1 });
});
test("nunca aceitou: desiste depois de quatro vezes e diz que só avisa com o VEOS aberto", async () => {
  assert.deepEqual(await ligar([]), { r: false, inscreveu: 4, mandou: 4 });
});
test("servidor sem as chaves de aviso: não insiste", async () => {
  assert.deepEqual(await ligar(["ok"], { chaveDoServidor: null }), { r: false, inscreveu: 0, mandou: 0 });
});
test("permissão negada: diz o motivo e não inscreve", async () => {
  await assert.rejects(ligar(["ok"], { permissao: "denied" }), /Permissão negada/);
  assert.deepEqual(chamadas, []);
});
