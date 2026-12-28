// Teste de qualidade do CFO com orcamentos ANTIGOS do Zoho: ele reanalisa e comparamos o veredito com a faixa calculada
// pela ferramenta oficial (analisar_orcamento). Nao grava parecer nem alerta. Gasta tokens do Gemini gratis (~20 mil por orcamento).
// Uso: node scripts/online.mjs scripts/backtest-agentes.mjs [quantidade=12]
import { writeFileSync } from "node:fs";
const URL = `${process.env.SUPABASE_URL}/functions/v1/agentes`;
const KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;
const n = Number(process.argv[2]) || 12;
const chamar = async (backtest) => {
  const r = await fetch(URL, { method: "POST", headers: { "Content-Type": "application/json", Authorization: `Bearer ${KEY}`, apikey: KEY }, body: JSON.stringify({ backtest }) });
  const t = await r.text();
  if (!r.ok) throw new Error(`HTTP ${r.status}: ${t.slice(0, 300)}`);
  return JSON.parse(t);
};
const { candidatos } = await chamar({ listar: true, n });
const numeros = [...new Set(candidatos.map((c) => String(c.numero)))].slice(0, n);
console.log(`${numeros.length} orcamentos: ${numeros.join(", ")}`);
const todos = [];
for (let i = 0; i < numeros.length; i += 3) {
  const lote = numeros.slice(i, i + 3);
  const { resultados } = await chamar({ numeros: lote });
  for (const r of resultados) {
    todos.push(r);
    console.log(r.erro ? `${r.numero}: ERRO ${r.erro}` : `${r.numero}: real=${r.faixa_real} itens_ruins=${r.itens_ruins} sem_cond=${r.sem_condicao} pontos=${r.pontos_de_atencao} esperado=${r.esperado} agente=${r.veredito} ${r.acertou ? "ACERTOU" : "ERROU"} tokens=${r.tokens} sem_origem=${r.numeros_sem_origem}`);
  }
  await new Promise((ok) => setTimeout(ok, 20_000)); // respeita ~15 pedidos/min do Gemini gratis
}
const validos = todos.filter((r) => !r.erro && !r.adiado);
const acertos = validos.filter((r) => r.acertou).length;
const sem = validos.reduce((s, r) => s + r.numeros_sem_origem, 0);
const tokens = validos.reduce((s, r) => s + r.tokens, 0);
const md = `---\ntype: Histórico\ntitle: "Teste do CFO com orçamentos antigos"\ndescription: "Resultado do agente CFO em ${validos.length} orçamentos antigos (${new Date().toISOString().slice(0, 10)})."\ntags: [ia, cfo, teste]\n---\n\n# Teste do CFO com orçamentos antigos do Zoho (${new Date().toISOString().slice(0, 10)})\n\nMétodo: o CFO-agente reanalisa orçamentos antigos; o veredito é comparado com a faixa de margem calculada pela ferramenta oficial (VERDE/ACEITÁVEL = OK, ATENÇÃO = ATENCAO, NÃO APROVADO = CRITICO). Mede concordância com o cálculo, não se o negócio foi bom.\n\n- Orçamentos analisados: ${validos.length} de ${todos.length}\n- Acertos: ${acertos}/${validos.length}\n- Valores citados sem origem em ferramenta: ${sem}\n- Tokens gastos: ${tokens}\n\n| Orçamento | Total | Margem % | Faixa real | Esperado | Agente | Acertou | Motor |\n|---|---|---|---|---|---|---|---|\n${validos.map((r) => `| ${r.numero} | ${r.total ?? ""} | ${r.margem_pct ?? ""} | ${r.faixa_real} | ${r.esperado} | ${r.veredito} | ${r.acertou ? "sim" : "NÃO"} | ${r.motor} |`).join("\n")}\n\nErros/adiados: ${todos.filter((r) => r.erro || r.adiado).map((r) => `${r.numero} (${r.erro ?? "adiado"})`).join(", ") || "nenhum"}\n`;
writeFileSync(`docs/BACKTEST_AGENTES_${new Date().toISOString().slice(0, 10)}.md`, md);
console.log(`\nACERTOS ${acertos}/${validos.length} · sem origem ${sem} · tokens ${tokens}`);
