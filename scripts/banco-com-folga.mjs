// Mede a folga do banco antes das baterias online (testes.yml). Em 28/12/2026 duas baterias seguidas, somadas ao uso normal,
// esgotaram a memoria do plano gratis e o VEOS ficou 23 minutos fora do ar. Oito leituras de uma linha, com meio segundo
// entre elas: folgado, cada uma leva menos de 0,2 s; sufocado, passa de 1 s. Sem folga, espera e mede de novo, por ate
// 5 minutos. Saida 0 = pode rodar; 3 = nao rodar agora (o fluxo avisa e pula as baterias, em vez de piorar a situacao).
//   SUPABASE_URL=... SUPABASE_SERVICE_ROLE_KEY=... node scripts/banco-com-folga.mjs
import { pathToFileURL } from "node:url";

export const LIMITE_MS = 700, LEITURAS = 8, VOLTAS = 6, ESPERA_MS = 45_000, SEM_RESPOSTA_MS = 8_000;
const pausa = (ms) => new Promise((r) => setTimeout(r, ms));
/** O tempo do meio: uma leitura lenta sozinha (primeira conexao) nao reprova, e varias rapidas nao escondem a metade lenta. */
export const tempoDoMeio = (tempos) => [...tempos].sort((a, b) => a - b)[Math.floor(tempos.length / 2)];

export async function comFolga(ler, { esperar = pausa, dizer = console.log } = {}) {
  for (let volta = 1; volta <= VOLTAS; volta++) {
    const tempos = [];
    for (let i = 0; i < LEITURAS; i++) {
      const t0 = Date.now();
      try { await ler(); tempos.push(Date.now() - t0); } catch { tempos.push(SEM_RESPOSTA_MS); }
      if (tempos.filter((x) => x >= SEM_RESPOSTA_MS).length >= 2) break; // sem resposta: nao insiste
      await esperar(500);
    }
    const meio = tempoDoMeio(tempos);
    dizer(`medida ${volta}: ${tempos.map((x) => `${x} ms`).join(", ")} (do meio: ${meio} ms, limite ${LIMITE_MS} ms)`);
    if (meio < LIMITE_MS) return true;
    if (volta < VOLTAS) await esperar(ESPERA_MS);
  }
  return false;
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  const { SUPABASE_URL: base, SUPABASE_SERVICE_ROLE_KEY: chave } = process.env;
  if (!base || !chave) { console.error("faltam SUPABASE_URL e SUPABASE_SERVICE_ROLE_KEY"); process.exit(2); }
  const ler = async () => {
    const r = await fetch(`${base}/rest/v1/membros?select=user_id&limit=1`, { headers: { apikey: chave, Authorization: `Bearer ${chave}` }, signal: AbortSignal.timeout(SEM_RESPOSTA_MS) });
    await r.text();
    if (!r.ok) throw new Error(`banco respondeu ${r.status}`);
  };
  process.exitCode = (await comFolga(ler)) ? 0 : 3;
}
