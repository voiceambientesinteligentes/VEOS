// VOZ DO VEOS na funcao "api": a pessoa tocou em "Ouvir" numa resposta.
//   POST /voz {texto, voz}  ->  o som (PCM de 16 bits, 24 kHz, um canal), que sai enquanto o resto ainda esta sendo gerado
//   Com "modelo" (um dos MODELOS) usa so aquele: serve para conferir um deles sem gastar a cota dos outros.
// Nada fica guardado aqui: o som so passa. Sem cota ou sem chave, a tela fala com a voz do proprio aparelho.
import { HttpError, lerCorpo, type Membro } from "../_shared/banco.ts";
import { VOZES } from "../_shared/dominio/voz.js";
import { FalaErro, gerarFala, MODELOS } from "../_shared/ia/fala.ts";
import { minimizarTexto } from "../_shared/ia/minimizar.ts";
import { provedores } from "../_shared/ia/motor.ts";
import { ehTeste } from "../_shared/teste.ts";

const MAX = 2000;
/** Sem e-mail, telefone nem documento: a voz diz onde eles estao. "<" e ">" sairiam como ordem de atuacao (o modelo le <laugh> e ri). */
const paraOGoogle = (t: string) => minimizarTexto(t).replace(/(?:\b(?:e-mail|telefone|CPF|CNPJ|documento):?\s+)?\[(e-mail|telefone|CPF|CNPJ|documento)\]/gi, "$1 que está na tela").replace(/\[segredo\]/g, "").replace(/[<>]/g, " ").trim().slice(0, MAX);

export async function rotearVoz(req: Request, eu: Membro) {
  if (req.method !== "POST") throw new HttpError(404, "rota inexistente");
  const corpo = (await lerCorpo(req)) ?? {};
  const texto = paraOGoogle(typeof corpo.texto === "string" ? corpo.texto : "");
  if (!texto) throw new HttpError(400, "nada para falar");
  if (ehTeste(eu)) throw new HttpError(429, "usuário de teste não gasta a cota da voz");
  const chave = provedores().find((p) => p.id === "gemini")?.chave; // so existe enquanto a chave for do nivel gratuito
  if (!chave) throw new HttpError(503, "a voz natural não está ligada no servidor");
  const { id: voz } = VOZES.find((v: { id: string }) => v.id === corpo.voz) ?? VOZES[0], so = MODELOS.filter((m) => m.id === corpo.modelo);
  try {
    const { modelo, som } = await gerarFala({ texto, voz, chave }, fetch, so.length ? so : MODELOS);
    return new Response(som, { headers: { "Content-Type": "application/octet-stream", "Cache-Control": "no-store", "X-Voz-Modelo": modelo, "Access-Control-Expose-Headers": "X-Voz-Modelo" } });
  } catch (e) {
    console.error("voz", (e as Error).message);
    throw e instanceof FalaErro && e.semCota ? new HttpError(429, "a voz natural já falou o que podia por agora") : new HttpError(502, "a voz natural não respondeu");
  }
}
