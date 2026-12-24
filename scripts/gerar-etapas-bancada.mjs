// Gera docs/entrega-painel-residencial/sistema/etapas.json (modalidades e passos) a partir do dominio do VEOS, para a
// bancada em Python usar as mesmas listas. Uso: node scripts/gerar-etapas-bancada.mjs [--verificar]
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { ETAPAS, FASES, MODOS, passosDoModo, TIPOS_ARQUIVO, VERSAO_PAINEL } from "../apps/web/js/domain/instalacao.js";
const destino = "docs/entrega-painel-residencial/sistema/etapas.json";
const texto = `${JSON.stringify({ versao_painel: VERSAO_PAINEL, modos: MODOS, etapas: ETAPAS, fases: FASES, tipos: TIPOS_ARQUIVO, passos: Object.fromEntries(MODOS.map((m) => [m, passosDoModo(m).map(({ modos: _m, ...p }) => p)])) }, null, 1)}\n`;
if (process.argv.includes("--verificar")) {
  if (!existsSync(destino) || readFileSync(destino, "utf8").replace(/\r\n/g, "\n") !== texto) { console.error("etapas.json desatualizado: rode node scripts/gerar-etapas-bancada.mjs"); process.exit(1); }
} else { writeFileSync(destino, texto); console.log("etapas.json gerado"); }
