// CRM VEOS pela API do VEOS (e, por ela, pelas IAs do MCP): ler, gravar, excluir (lixeira, reversivel)
// e abrir o CRM sem outra senha. So direcao.
import { HttpError, lerCorpo, type Membro, registrarAcesso, servico } from "../_shared/banco.ts";

const rpc = (nome: string, args: Record<string, unknown>) =>
  servico(`/rest/v1/rpc/${nome}`, { method: "POST", body: JSON.stringify(args) });

export async function rotearCrm(req: Request, partes: string[], eu: Membro & { exige_mfa?: boolean }) {
  const [, a] = partes;
  if (eu.papel !== "direcao" || eu.email?.endsWith("@veos-teste.invalid")) throw new HttpError(403, "somente a direção acessa o CRM");
  if (req.method === "GET" && a === "registros") {
    const q = new URL(req.url).searchParams;
    await registrarAcesso(eu.user_id, "crm/registros");
    return await rpc("crm_consultar", {
      p_modulo: q.get("modulo"), p_busca: q.get("busca"), p_id: Number(q.get("id")) || null,
      p_excluidos: q.get("excluidos") === "true", p_limite: Number(q.get("limite")) || 30,
    });
  }
  if (req.method !== "POST") throw new HttpError(404, "rota do CRM inexistente");
  const corpo = (await lerCorpo(req)) ?? {};
  if (a === "registros") {
    await registrarAcesso(eu.user_id, "crm/registros", "edicao");
    return await rpc("crm_gravar", { p_modulo: corpo.modulo ?? null, p_campos: corpo.campos ?? null, p_id: corpo.id ?? null, p_autor: eu.nome });
  }
  if (a === "lixeira") {
    const ids = Array.isArray(corpo.ids) ? corpo.ids.map(Number) : [];
    if (!ids.length || !ids.every((n: number) => Number.isSafeInteger(n) && n > 0)) throw new HttpError(400, "informe os ids");
    await registrarAcesso(eu.user_id, "crm/lixeira", "edicao");
    return await rpc("crm_lixeira_mudar", { p_ids: ids, p_restaurar: corpo.restaurar === true });
  }
  if (a === "entrar") {
    if (eu.exige_mfa) throw new HttpError(403, "seu acesso exige MFA: entre no CRM com o usuário e a senha dele");
    const token = crypto.randomUUID() + crypto.randomUUID();
    await rpc("crm_abrir_sessao", { p_token: token });
    return { token };
  }
  throw new HttpError(404, "rota do CRM inexistente");
}
