import assert from "node:assert/strict";
import { test } from "node:test";

import { alertaDoSistema, formatBytes, haQuanto, nomeAgendamento, quandoRoda, ultimaSincronizacao, usoLimite } from "../../apps/web/js/domain/sistema.js";

test("bytes em unidades legiveis (pt-BR)", () => {
  assert.equal(formatBytes(512), "512 B");
  assert.equal(formatBytes(2048), "2 KB");
  assert.equal(formatBytes(500 * 1024 * 1024), "500,0 MB");
  assert.equal(formatBytes(1024 ** 3), "1,00 GB");
  assert.equal(formatBytes(null), "0 B");
});

test("uso do limite com faixas 60/80", () => {
  assert.deepEqual(usoLimite(50, 100), { pct: 50, tom: "ok" });
  assert.deepEqual(usoLimite(60, 100), { pct: 60, tom: "warn" });
  assert.deepEqual(usoLimite(80, 100), { pct: 80, tom: "risk" });
  assert.deepEqual(usoLimite(1, 0), { pct: 0, tom: "ok" });
});

test("tempo relativo e ultima sincronizacao", () => {
  const agora = Date.parse("2026-10-01T12:00:00Z");
  assert.equal(haQuanto(null, agora), "nunca");
  assert.equal(haQuanto("2026-10-01T11:59:30Z", agora), "agora há pouco");
  assert.equal(haQuanto("2026-10-01T11:57:00Z", agora), "há 3 min");
  assert.equal(haQuanto("2026-10-01T10:00:00Z", agora), "há 2 h");
  assert.equal(haQuanto("2026-09-29T12:00:00Z", agora), "há 2 dias");
  assert.equal(ultimaSincronizacao([{ ultima_execucao_em: "2026-10-01T10:00:00Z" }, { ultima_execucao_em: null }, { ultima_execucao_em: "2026-10-01T11:00:00Z" }]), "2026-10-01T11:00:00Z");
  assert.equal(ultimaSincronizacao([]), null);
});

test("tarefa automatica: nome e horario em palavras (o agendador guarda em UTC)", () => {
  assert.equal(nomeAgendamento("veos-ia-fila"), "Respostas da IA na fila");
  assert.equal(nomeAgendamento("veos-tarefa-nova"), "tarefa nova");
  const casos = { "* * * * *": "a cada minuto", "*/10 * * * *": "a cada 10 minutos", "17 * * * *": "toda hora, aos 17 min", "20 6 * * *": "todo dia às 3h20", "0 9 * * *": "todo dia às 6h", "5 2 * * *": "todo dia às 23h05", "0 6 * * 1": "0 6 * * 1" };
  for (const [cron, texto] of Object.entries(casos)) assert.equal(quandoRoda(cron), texto);
});

test("alerta da vigia: nome da tarefa no lugar do codigo; a resposta do banco vira \"rodou bem\"", () => {
  assert.equal(alertaDoSistema("Agendamento veos-agentes com falhas"), "Tarefa automática “Diretores-agentes” com falhas");
  assert.equal(alertaDoSistema("3 falha(s) nas últimas 24 h. Última mensagem: 1 row"), "3 falha(s) nas últimas 24 h. A última vez rodou bem.");
  assert.equal(alertaDoSistema("2 falha(s) nas últimas 24 h. Última mensagem: ERROR: tempo esgotado"), "2 falha(s) nas últimas 24 h. Última mensagem: ERROR: tempo esgotado");
  assert.equal(alertaDoSistema("Patrícia (IA): cliente criado CLI-00001 · ATENCAO"), "Patrícia (IA): cliente criado CLI-00001"); // a gravidade aparece na etiqueta ao lado
  assert.equal(alertaDoSistema("Ligar para o escritório"), "Ligar para o escritório");
  assert.equal(alertaDoSistema(null), "");
});
