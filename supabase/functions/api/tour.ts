// TOUR GUIADO na funcao "api". O estado vem do progresso da pessoa + do que o sistema JA tem (sinais) + das respostas da entrevista.
//   GET  /tour                    {estado, progresso, respondidas, sinais}
//   POST /tour/passo {passo_id, estado: concluido|pulado}
//   POST /tour/dispensar {dias}   esconde a abertura automatica por alguns dias (padrao 1)
//   POST /tour/concluir           marca o tour como concluido
// deno-lint-ignore-file no-explicit-any
import { HttpError, lerCorpo, type Membro, servico } from "../_shared/banco.ts";

const CHAVE_RE = /^[A-Za-z0-9-]{16,64}$/;
const cont = async (path: string) => {
  try { return (await servico(`/rest/v1/${path}${path.includes("?") ? "&" : "?"}select=id&limit=1`)).length > 0; } catch { return false; }
};
const existe = async (tabela: string, filtro = "") => {
  try { return (await servico(`/rest/v1/${tabela}?select=*${filtro ? `&${filtro}` : ""}&limit=1`)).length > 0; } catch { return false; }
};

export async function rotearTour(req: Request, partes: string[], eu: Membro) {
  const [, a] = partes;
  const post = req.method === "POST";
  const corpo = post ? ((await lerCorpo(req)) ?? {}) : {};
  if (post && !CHAVE_RE.test(req.headers.get("Idempotency-Key") ?? "")) throw new HttpError(400, "Idempotency-Key obrigatorio");

  if (req.method === "GET" && !a) {
    const [est, prog, resp, membros, mail, fcfo, produtos, metas, conta, proj, cpagar, push, funcoes] = await Promise.all([
      servico(`/rest/v1/tour_estado?user_id=eq.${eu.user_id}&select=iniciado_em,dispensado_ate,concluido_em`).catch(() => []),
      servico(`/rest/v1/tour_progresso?user_id=eq.${eu.user_id}&select=passo_id,estado`).catch(() => []),
      servico("/rest/v1/entrevista_respostas?select=pergunta_id&limit=500").catch(() => []),
      servico("/rest/v1/membros?ativo=is.true&select=user_id&limit=5").catch(() => []),
      servico("/rest/v1/integracoes_segredos?select=id,situacao&limit=10").catch(() => []),
      existe("formulario_respostas"),
      existe("produtos"),
      existe("metas_revisoes"),
      existe("contas_bancarias"),
      existe("projetos"),
      existe("contas_pagar"),
      existe("push_inscricoes", `user_id=eq.${eu.user_id}`),
      existe("cadastros", "tipo=eq.funcao_cargo&estado=eq.ativo"),
    ]);
    return {
      estado: est[0] ?? null,
      progresso: prog,
      respondidas: resp.map((r: any) => r.pergunta_id),
      sinais: { equipe: membros.length > 1, email: mail.some((x: any) => ["brevo", "gmail", "ponte"].includes(x.id) && x.situacao !== "desconectado"), formulario_cfo: fcfo, produtos, metas, conta, projeto: proj, conta_pagar: cpagar, push, funcoes },
    };
  }
  if (post && a === "passo") {
    const passo = String(corpo.passo_id ?? "");
    const estado = String(corpo.estado ?? "");
    if (!/^[a-z0-9-]{2,40}$/.test(passo)) throw new HttpError(400, "passo inválido");
    if (!["concluido", "pulado"].includes(estado)) throw new HttpError(400, "estado inválido (concluido ou pulado)");
    await servico("/rest/v1/tour_progresso?on_conflict=user_id,passo_id", { method: "POST", headers: { Prefer: "resolution=merge-duplicates,return=minimal" }, body: JSON.stringify({ user_id: eu.user_id, passo_id: passo, estado, em: new Date().toISOString() }) });
    await servico("/rest/v1/tour_estado?on_conflict=user_id", { method: "POST", headers: { Prefer: "resolution=ignore-duplicates,return=minimal" }, body: JSON.stringify({ user_id: eu.user_id }) }).catch(() => {});
    return { ok: true };
  }
  if (post && a === "dispensar") {
    const dias = Math.max(1, Math.min(30, Number(corpo.dias) || 1));
    await servico("/rest/v1/tour_estado?on_conflict=user_id", { method: "POST", headers: { Prefer: "resolution=merge-duplicates,return=minimal" }, body: JSON.stringify({ user_id: eu.user_id, dispensado_ate: new Date(Date.now() + dias * 864e5).toISOString() }) });
    return { ok: true };
  }
  if (post && a === "concluir") {
    await servico("/rest/v1/tour_estado?on_conflict=user_id", { method: "POST", headers: { Prefer: "resolution=merge-duplicates,return=minimal" }, body: JSON.stringify({ user_id: eu.user_id, concluido_em: new Date().toISOString() }) });
    return { ok: true };
  }
  throw new HttpError(404, "rota do tour inexistente");
}
