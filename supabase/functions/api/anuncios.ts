// ANUNCIOS (Meta) na funcao "api". So direcao: e dinheiro da empresa.
//   GET  /anuncios?periodo=last_30d           conta, campanhas e resultados
//   GET  /anuncios/publicacoes                publicacoes do Instagram que podem virar anuncio
//   POST /anuncios/criar                      cria TUDO PAUSADO
//   POST /anuncios/{id}/pausar                sem confirmacao (parar nunca gasta)
//   POST /anuncios/{id}/ligar {confirmado}    comeca a gastar
//   POST /anuncios/{id}/valor {valor_dia, confirmado}
import { HttpError, lerCorpo, type Membro } from "../_shared/banco.ts";
import { registrarAcao } from "../_shared/integracoes.ts";
import { anuncioVideo, campanhaTeste, criarAnuncio, fimVideo, iniciarVideo, interesses, listarAnuncios, parteVideo, mudarSituacao, mudarValor, OBJETIVOS, publicacoes, TETO_DIA, TETO_DIAS } from "../_shared/anuncios.ts";
import { ehTeste } from "../_shared/teste.ts";

const inteiro = (v: unknown, padrao: number) => (v === undefined || v === null || v === "" ? padrao : Number(v));
const lista = (v: unknown) => (Array.isArray(v) ? v : String(v ?? "").split(/[;,]/)).map((x) => String(x).trim()).filter(Boolean).slice(0, 10);
const valorDia = (v: unknown) => {
  const n = Number(String(v ?? "").replace(",", "."));
  if (!Number.isFinite(n) || n < 6 || n > TETO_DIA) throw new HttpError(400, `o valor por dia vai de R$ 6,00 a R$ ${TETO_DIA},00`);
  return Math.round(n * 100) / 100;
};

export async function rotearAnuncios(req: Request, partes: string[], eu: Membro) {
  if (eu.papel !== "direcao") throw new HttpError(403, "somente a direção");
  if (ehTeste(eu)) throw new HttpError(403, "usuário de teste não mexe em anúncios");
  const [, a, b] = partes;
  if (req.method === "GET" && !a) return await listarAnuncios(new URL(req.url).searchParams.get("periodo") ?? "");
  if (req.method === "GET" && a === "publicacoes") return await publicacoes();
  if (req.method === "GET" && a === "interesses") return await interesses(String(new URL(req.url).searchParams.get("q") ?? "").slice(0, 80));
  if (req.method !== "POST") throw new HttpError(404, "rota de anúncios não encontrada");
  if (!/^[A-Za-z0-9-]{16,64}$/.test(req.headers.get("Idempotency-Key") ?? "")) throw new HttpError(400, "Idempotency-Key obrigatorio");
  // pedaco de video passa do limite de 64 KB dos outros corpos
  const corpo = a === "video" ? await req.json().catch(() => ({})) : (await lerCorpo(req)) ?? {};
  const origem = (req.headers.get("X-VEOS-Origem") ?? "tela").slice(0, 60);
  const anotar = (texto: string) => registrarAcao(eu.user_id, "anuncio", texto, true, origem);

  if (a === "video") {
    if (corpo.fase === "iniciar") return await iniciarVideo(Number(corpo.tamanho));
    if (corpo.fase === "parte") return await parteVideo(String(corpo.sessao), String(corpo.inicio), String(corpo.dados));
    if (corpo.fase === "fim") return await fimVideo(String(corpo.sessao), String(corpo.titulo ?? "").slice(0, 120));
    throw new HttpError(400, "fase: iniciar, parte ou fim");
  }
  if (a === "teste") {
    const verba = Number(corpo.verba_total);
    if (!(verba >= 50 && verba <= 5000)) throw new HttpError(400, "a verba total vai de R$ 50 a R$ 5.000");
    const r = await campanhaTeste({ ...corpo, verba_total: verba });
    await anotar(`Campanha de teste criada pausada: ${r.nome}`);
    return r;
  }
  if (a === "anuncio-video") return await anuncioVideo(corpo);
  if (a === "criar") {
    const objetivo = String(corpo.objetivo ?? "perfil");
    if (!(OBJETIVOS as readonly string[]).includes(objetivo)) throw new HttpError(400, `objetivo: ${OBJETIVOS.join(", ")}`);
    const publicacao_id = String(corpo.publicacao_id ?? "").trim();
    if (!/^\d{5,30}$/.test(publicacao_id)) throw new HttpError(400, "informe a publicação (veja /anuncios/publicacoes)");
    const nome = String(corpo.nome ?? "").trim();
    if (!nome) throw new HttpError(400, "dê um nome ao anúncio");
    const dias = inteiro(corpo.dias, 7), idade_min = inteiro(corpo.idade_min, 25), idade_max = inteiro(corpo.idade_max, 65);
    if (!Number.isInteger(dias) || dias < 2 || dias > TETO_DIAS) throw new HttpError(400, `o prazo vai de 2 a ${TETO_DIAS} dias`);
    if (!(idade_min >= 18 && idade_max <= 65 && idade_min <= idade_max)) throw new HttpError(400, "a idade vai de 18 a 65");
    const site = String(corpo.site ?? "").trim();
    if (objetivo === "site" && !/^https:\/\/\S+$/.test(site)) throw new HttpError(400, "para levar ao site, informe o endereço com https://");
    const r = await criarAnuncio({ publicacao_id, nome, objetivo, valor_dia: valorDia(corpo.valor_dia), dias, idade_min, idade_max, cidades: lista(corpo.cidades), interesses: lista(corpo.interesses), site });
    await anotar(`Anúncio criado pausado: ${r.nome}`);
    return r;
  }
  if (!/^\d{5,30}$/.test(a ?? "")) throw new HttpError(404, "campanha não encontrada");
  if (b === "pausar") {
    const r = await mudarSituacao(a, false);
    await anotar(`Campanha pausada: ${r.nome}`);
    return r;
  }
  if (corpo.confirmado !== true) throw new HttpError(409, "mexe com dinheiro: mostre ao dono e só chame com confirmado=true depois do OK dele");
  if (b === "ligar") {
    const r = await mudarSituacao(a, true);
    await anotar(`Campanha ligada: ${r.nome}`);
    return r;
  }
  if (b === "valor") {
    const r = await mudarValor(a, valorDia(corpo.valor_dia));
    await anotar(`Valor por dia de ${r.nome}: R$ ${r.valor_dia}`);
    return r;
  }
  throw new HttpError(404, "rota de anúncios não encontrada");
}
