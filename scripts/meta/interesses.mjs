// Uso: node scripts/meta/interesses.mjs "arquitetura" "revit" ...  (mostra os interesses que a Meta aceita e o tamanho)
import { chamar } from "./api.mjs";
for (const q of process.argv.slice(2)) {
  const { interesses } = await chamar(`anuncios/interesses?q=${encodeURIComponent(q)}`);
  console.log(`\n== ${q}`);
  for (const i of interesses.slice(0, 5)) console.log(`${i.nome} | ${i.publico ?? "?"} | ${i.tema ?? ""}`);
}
