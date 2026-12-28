// Gera docs/MANUAL_DO_DONO.md a partir de apps/web/js/data/manual_dono.js (mesma fonte da tela #/manual-dono).
// Uso: node scripts/gerar-manual-dono.mjs
import { writeFileSync } from "node:fs";
import { ATALHOS, JEITOS, REGRA_DE_OURO } from "../apps/web/js/data/manual_dono.js";
import { cabecalhoDe } from "./lib/cabecalho.mjs";

const l = [
  "# Manual do dono — como comandar o VEOS", "",
  "> Gerado por `node scripts/gerar-manual-dono.mjs` a partir de `apps/web/js/data/manual_dono.js`. Não edite aqui: edite o arquivo de dados.", "",
  `**Regra de ouro.** ${REGRA_DE_OURO}`, "", "## No dia a dia", "", ...ATALHOS.map((a) => `- ${a}`), "",
];
for (const j of JEITOS) {
  l.push(`## ${j.nome}`, "", `*Onde:* ${j.onde}`, "", `- **Para que serve:** ${j.serve}`, `- **Como pedir:** ${j.como}`);
  if (j.frases.length) l.push("- **Frases de exemplo:**", ...j.frases.map((f) => `  - ${f}`));
  l.push(`- **O VEOS faz sozinho:** ${j.sozinho}`, `- **Volta para você:** ${j.volta}`, "");
}
writeFileSync("docs/MANUAL_DO_DONO.md", cabecalhoDe("docs/MANUAL_DO_DONO.md") + l.join("\n"));
console.log("docs/MANUAL_DO_DONO.md gerado");
