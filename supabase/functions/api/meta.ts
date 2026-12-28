// META (Instagram e WhatsApp) na funcao "api". So direcao: mensagens de clientes e chaves da empresa.
//   GET  /meta/situacao                             conexao, contas ligadas e os ultimos avisos
//   POST /meta/conectar {app_id, segredo, token}    confere, cadastra o webhook e liga as contas
//   POST /meta/reconectar {whatsapp_id?, instagram_id?}  tenta de novo com as chaves guardadas
//   POST /meta/desconectar                          apaga o webhook na Meta e esquece as chaves
import { HttpError, lerCorpo, type Membro, registrarAcesso } from "../_shared/banco.ts";
import { buscarNoInstagram } from "../_shared/conversas.ts";
import { registrarAcao } from "../_shared/integracoes.ts";
import { conectarMeta, desconectarMeta, reconectarMeta, situacaoMeta } from "../_shared/meta.ts";
import { idDoAppValido, segredoDoAppValido, tokenMetaValido } from "../_shared/dominio/meta.js";
import { ehTeste } from "../_shared/teste.ts";

export async function rotearMeta(req: Request, partes: string[], eu: Membro) {
  if (eu.papel !== "direcao") throw new HttpError(403, "somente a direção");
  const a = partes[1];
  if (req.method === "GET" && a === "situacao") {
    const r = await situacaoMeta();
    if (ehTeste(eu)) return { ...r, eventos: [] }; // robo de teste nao le mensagem de cliente
    if (r.eventos.length) await registrarAcesso(eu.user_id, "meta_eventos");
    return r;
  }
  if (req.method === "POST") {
    if (!/^[A-Za-z0-9-]{16,64}$/.test(req.headers.get("Idempotency-Key") ?? "")) throw new HttpError(400, "Idempotency-Key obrigatorio");
    if (ehTeste(eu)) throw new HttpError(403, "usuário de teste não mexe na conexão da Meta");
    const corpo = (await lerCorpo(req)) ?? {};
    const origem = (req.headers.get("X-VEOS-Origem") ?? "tela").slice(0, 60);
    if (a === "conectar") {
      const app_id = String(corpo.app_id ?? "").trim(), segredo = String(corpo.segredo ?? "").trim(), token = String(corpo.token ?? "").trim();
      if (!idDoAppValido(app_id)) throw new HttpError(400, "o ID do aplicativo tem só números");
      if (!segredoDoAppValido(segredo)) throw new HttpError(400, "a chave secreta do app tem 32 letras e números");
      if (!tokenMetaValido(token)) throw new HttpError(400, "cole o token inteiro");
      const r = await conectarMeta({ app_id, segredo, token }, eu.user_id);
      await registrarAcao(eu.user_id, "integracao", `Meta: ${r.whatsapp.length} conta(s) de WhatsApp e ${r.instagram.length} Instagram ligados`, r.conectado, origem);
      return r;
    }
    if (a === "reconectar") {
      const id = (v: unknown) => {
        const s = String(v ?? "").trim();
        if (s && !idDoAppValido(s)) throw new HttpError(400, "a identificação da conta tem só números");
        return s || undefined;
      };
      const r = await reconectarMeta({ whatsapp_id: id(corpo.whatsapp_id), instagram_id: id(corpo.instagram_id) }, eu.user_id);
      await registrarAcao(eu.user_id, "integracao", `Meta: ${r.whatsapp.length} conta(s) de WhatsApp e ${r.instagram.length} Instagram ligados`, r.conectado, origem);
      return { ...r, leitura: await buscarNoInstagram(true).catch((e) => ({ falhas: [(e as Error).message] })) };
    }
    if (a === "desconectar") {
      const r = await desconectarMeta();
      await registrarAcao(eu.user_id, "integracao", "Meta desconectada", true, origem);
      return { ok: true, aviso: r.desligou ? "Webhook desligado na Meta e chaves esquecidas pelo VEOS." : "Chaves esquecidas pelo VEOS, mas a Meta não confirmou o desligamento do webhook: confira no app." };
    }
  }
  throw new HttpError(404, "rota da Meta não encontrada");
}
