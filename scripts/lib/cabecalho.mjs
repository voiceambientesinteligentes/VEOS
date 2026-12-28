// Cabecalho (OKF) dos documentos: o bloco entre "---" no comeco do arquivo, com type, title e description.
// Quem gera documento por programa usa cabecalhoDe() para manter o bloco que ja existe.
import { existsSync, readFileSync } from "node:fs";

const BLOCO = /^---\r?\n([\s\S]*?)\r?\n---\r?\n\s*/;

export const cabecalhoDe = (arquivo) => (existsSync(arquivo) ? readFileSync(arquivo, "utf8").match(BLOCO)?.[0] ?? "" : "");

export function camposDe(texto) {
  const bloco = texto.match(BLOCO)?.[1];
  if (!bloco) return null;
  const campos = {};
  for (const linha of bloco.split(/\r?\n/)) {
    const m = linha.match(/^(\w+):\s*(.+)$/);
    if (m) campos[m[1]] = m[2].startsWith('"') ? JSON.parse(m[2]) : m[2].trim();
  }
  return campos.type ? campos : null;
}
