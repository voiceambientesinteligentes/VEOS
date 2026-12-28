// Edge Function "saude": verificacao de disponibilidade + atividade no banco.
// Chamada diariamente pelo GitHub Actions (.github/workflows/manter-ativo.yml): mantem o
// projeto gratuito ativo e roda a varredura das sentinelas de todos os setores (no maximo
// uma a cada 10 minutos, para chamadas repetidas nao gerarem carga). Nao revela dados.
import { SERVICE, servico, URL_BASE } from "../_shared/banco.ts";
import { CATALOGO } from "../_shared/setores/catalogo.ts";
import type { Setor } from "../_shared/setores/motor.ts";
import { varrer } from "../_shared/setores/varredura.ts";
import { diagnostico } from "../_shared/zoho.ts";
import { vigiarBiblioteca, vigiarFluxo } from "../_shared/fluxo_vigia.ts";
import { vigiarCaixa } from "../_shared/caixa_vigia.ts";
import { vigiarCadencias } from "../_shared/comercial_vigia.ts";
import { vigiarSaude } from "../_shared/saude_vigia.ts";
import { vigiarAgenda } from "../_shared/agenda_vigia.ts";
import { avisarAlertasPorPush } from "../_shared/push.ts";
import { vigiarEmails } from "../_shared/email_vigia.ts";
import { manterChaveViva } from "../_shared/brevo.ts";
import { vigiarLembretes } from "../_shared/atividades_vigia.ts";
import { baixarFotosZoho } from "../_shared/fotos_zoho_vigia.ts";

// a rodada roda a cada 10 min pelo agendador. A folga de 1 min cobre a oscilacao dele: com 10 exatos, uma em cada duas era pulada
const INTERVALO_MS = 9 * 60 * 1000;

Deno.serve(async (req) => {
  if (req.method !== "GET") return new Response(null, { status: 405 });
  const inicio = Date.now();
  let banco = "erro";
  let varredura: unknown = "nao executada";
  let lembretes: unknown = null;
  try {
    if (!URL_BASE || !SERVICE) throw new Error("configuracao");
    // so a rodada automatica conta: a varredura de um setor (quando alguem grava algo) nao manda os avisos nem roda as outras vigias
    const [ultima] = await servico("/rest/v1/varreduras?origem=eq.automatica&select=em&order=em.desc&limit=1");
    banco = "ok";
    if (!ultima || Date.now() - Date.parse(ultima.em) > INTERVALO_MS) {
      const r = await varrer(CATALOGO as unknown as Setor[], null, "automatica");
      const f = await vigiarFluxo().catch((e) => { console.error("vigia do fluxo", e); return null; });
      const bib = await vigiarBiblioteca().catch((e) => { console.error("vigia da biblioteca", e); return null; });
      const cx = await vigiarCaixa().catch((e) => { console.error("vigia do caixa", e); return null; });
      const cad = await vigiarCadencias().catch((e) => { console.error("cadencias do comercial", e); return null; });
      const ag = await vigiarAgenda().catch((e) => { console.error("agenda por pessoa", e); return null; });
      const sd = await vigiarSaude().catch((e) => { console.error("vigia da saude", e); return null; });
      const pu = await avisarAlertasPorPush().catch((e) => { console.error("aviso por push", e); return null; });
      const em = await vigiarEmails().catch((e) => { console.error("respostas de e-mail", e); return { erro: (e as Error).message?.slice(0, 120) }; });
      const bv = await manterChaveViva().catch((e) => { console.error("chave da Brevo", e); return { erro: (e as Error).message?.slice(0, 120) }; });
      const fz = await baixarFotosZoho(20).catch((e) => { console.error("fotos do zoho", e); return null; });
      varredura = { fotos: fz, push: pu, novos: r.novos, resolvidos: r.resolvidos, ativos: r.ativos, fluxo: f, biblioteca: bib, caixa: cx, cadencias: cad, saude: sd, agenda: ag, emails: em, brevo: bv };
    } else {
      varredura = "recente (pulada)";
    }
    // lembretes do funil: em toda chamada (consulta leve), para o aviso nao esperar a varredura completa
    lembretes = await vigiarLembretes().catch((e) => { console.error("lembretes do funil", e); return null; });
  } catch (e) {
    console.error("saude:", e);
    if (banco === "ok") varredura = "falhou";
  }
  // ?fotos=1 (so com a chave de servico): baixa mais fotos do Zoho para o catalogo unico de uma vez
  let fotos: unknown;
  if (banco === "ok" && new URL(req.url).searchParams.get("fotos") === "1") {
    // vale so para a chave de servico: ela (e so ela) enxerga a tabela de integracoes (RLS sem politica para anon/authenticated)
    const chave = (req.headers.get("authorization") ?? "").replace(/^Bearer\s+/i, "");
    const prova = chave ? await fetch(`${URL_BASE}/rest/v1/integracoes?select=id&limit=1`, { headers: { apikey: chave, Authorization: `Bearer ${chave}` } }).then((r) => (r.ok ? r.json() : [])).catch(() => []) : [];
    fotos = Array.isArray(prova) && prova.length ? await baixarFotosZoho(25).catch((e) => ({ erro: e instanceof Error ? e.message : "falha" })) : { erro: "só com a chave de serviço" };
  }
  // ?zoho=1: testa a leitura de cada produto do Zoho (so ok/erro e contagens; renova o token)
  let zoho: unknown;
  if (banco === "ok" && new URL(req.url).searchParams.get("zoho") === "1") {
    try { zoho = await diagnostico(); } catch (e) { zoho = { erro: e instanceof Error ? e.message : "falha" }; }
  }
  return new Response(JSON.stringify({ servico: "veos", banco, varredura, lembretes, fotos, zoho, ms: Date.now() - inicio, em: new Date().toISOString() }), {
    status: banco === "ok" ? 200 : 503,
    headers: { "Content-Type": "application/json", "Cache-Control": "no-store" },
  });
});
