// AVISO COM O NAVEGADOR FECHADO (Web Push): envia alertas ALTO/CRITICO novos para os aparelhos inscritos de quem
// acessa o setor. Chaves VAPID nos segredos do Supabase. Gratuito (servicos de push dos navegadores).
// Regras: robo de teste nao recebe nem dispara aviso real; no maximo 3 avisos por rodada (o resto vira um resumo);
// sem aparelho ligado, o alerta NAO conta como avisado: ele espera e sai quando a pessoa ligar os avisos (28/12/2026);
// aparelho que o navegador diz que nao existe mais (404/410) e removido.
// deno-lint-ignore-file no-explicit-any
import { servico } from "./banco.ts";
import { alertaDoSistema } from "./dominio/sistema.js";
import { idsTeste } from "./teste.ts";
import { enviarWebPush } from "./webpush.ts";

const RESTRITOS: Record<string, string[]> = { financas: ["direcao", "financas"], pessoas: ["direcao", "pessoas"] };
const podeVer = (papel: string, setor: string) => !RESTRITOS[setor] || RESTRITOS[setor].includes(papel);

export const chavePublica = () => Deno.env.get("VAPID_PUBLIC_KEY") ?? null;
function vapid() {
  const publica = Deno.env.get("VAPID_PUBLIC_KEY"), privada = Deno.env.get("VAPID_PRIVATE_KEY"), assunto = Deno.env.get("VAPID_SUBJECT");
  return publica && privada && assunto ? { publica, privada, assunto } : null;
}

export type Aviso = { titulo: string; corpo: string; href: string; tag: string };
type Inscricao = { id: number; user_id: string; endpoint: string; p256dh: string; auth: string; falhas: number };

/** Envia um aviso a uma inscricao. Devolve "ok", "removida" (aparelho nao existe mais) ou "falha:<status>". */
export async function enviarPush(i: Inscricao, aviso: Aviso): Promise<string> {
  const v = vapid();
  if (!v) return "falha:sem-chaves";
  try {
    const r = await enviarWebPush(i, JSON.stringify(aviso), v);
    if (r.status >= 200 && r.status < 300) {
      await servico(`/rest/v1/push_inscricoes?id=eq.${i.id}`, { method: "PATCH", body: JSON.stringify({ ultimo_envio: new Date().toISOString(), falhas: 0 }) });
      return "ok";
    }
    if (r.status === 404 || r.status === 410) {
      await servico(`/rest/v1/push_inscricoes?id=eq.${i.id}`, { method: "DELETE" }).catch(() => {});
      return "removida";
    }
    console.error("push", r.status, r.corpo);
    await falhou(i);
    return `falha:${r.status}:${r.corpo}`;
  } catch (e) {
    console.error("push", (e as Error).message);
    await falhou(i);
    return `falha:rede:${(e as Error).message.slice(0, 80)}`;
  }
}

async function falhou(i: Inscricao) {
  if (i.falhas + 1 >= 5) await servico(`/rest/v1/push_inscricoes?id=eq.${i.id}`, { method: "DELETE" }).catch(() => {});
  else await servico(`/rest/v1/push_inscricoes?id=eq.${i.id}`, { method: "PATCH", body: JSON.stringify({ falhas: i.falhas + 1 }) }).catch(() => {});
}

/** Um aviso para todos os aparelhos inscritos de quem tem um destes papeis (robo de teste fica de fora). */
export async function avisarPapeis(papeis: string[], aviso: Aviso) {
  if (!vapid()) return 0;
  const [testes, membros]: [string[], any[]] = await Promise.all([idsTeste(), servico(`/rest/v1/membros?ativo=is.true&papel=in.(${papeis.join(",")})&select=user_id&limit=100`)]);
  const ids = membros.map((m) => m.user_id).filter((id) => !testes.includes(id));
  if (!ids.length) return 0;
  const inscricoes: Inscricao[] = await servico(`/rest/v1/push_inscricoes?user_id=in.(${ids.join(",")})&select=id,user_id,endpoint,p256dh,auth,falhas&limit=200`);
  return (await Promise.all(inscricoes.map((i) => enviarPush(i, aviso)))).filter((r) => r === "ok").length;
}

/** Um aviso para os aparelhos de UMA pessoa. Devolve quantos receberam (0 = nenhum aparelho com avisos ligados). */
export async function avisarPessoa(userId: string, aviso: Aviso) {
  if (!vapid()) return 0;
  const dela: Inscricao[] = await servico(`/rest/v1/push_inscricoes?user_id=eq.${userId}&select=id,user_id,endpoint,p256dh,auth,falhas&limit=20`);
  return (await Promise.all(dela.map((i) => enviarPush(i, aviso)))).filter((r) => r === "ok").length;
}

/** Quem recebe quais alertas: so pessoa com aparelho ligado e que acessa o setor. avisados = os que podem ser marcados. */
export function distribuirAlertas<A extends { id: string; setor_id: string; registro_id?: string | null }>(novos: A[], deTeste: Set<string>, membros: { user_id: string; papel: string }[], aparelhos: Inscricao[]) {
  const reais = novos.filter((a) => !a.registro_id || !deTeste.has(a.registro_id));
  const pessoas = membros.map((m) => ({ aparelhos: aparelhos.filter((i) => i.user_id === m.user_id), alertas: reais.filter((a) => podeVer(m.papel, a.setor_id)) })).filter((x) => x.aparelhos.length && x.alertas.length);
  const vao = new Set(pessoas.flatMap((x) => x.alertas)); // o de robo sai da fila sem avisar ninguem
  return { pessoas, avisados: novos.filter((a) => vao.has(a) || !reais.includes(a)).map((a) => a.id) };
}

/** Alertas ALTO/CRITICO e avisos de coisa feita (AVISO_FEITO) ainda nao avisados -> push para quem acessa o setor. Chamada pela "saude" (10 min) e pela "ia-fila" (5 min): se uma parar, a outra avisa. */
export async function avisarAlertasPorPush() {
  if (!vapid()) return { ativo: false };
  const novos: any[] = await servico("/rest/v1/alertas?estado=eq.ativo&or=(severidade.in.(ALTO,CRITICO),sentinela.eq.AVISO_FEITO)&push_enviado_em=is.null&select=id,setor_id,severidade,sentinela,titulo,registro_id,chave&order=atualizado_em&limit=100");
  if (!novos.length) return { ativo: true, novos: 0, enviados: 0 };
  const testes = await idsTeste();
  const registrosTeste = new Set<string>();
  const comRegistro = novos.filter((a) => a.registro_id).map((a) => a.registro_id);
  if (testes.length && comRegistro.length) {
    for (const r of await servico(`/rest/v1/registros?id=in.(${comRegistro.join(",")})&criado_por=in.(${testes.join(",")})&select=id`)) registrosTeste.add(r.id);
  }
  const membros: any[] = await servico("/rest/v1/membros?ativo=is.true&select=user_id,papel&limit=500");
  const inscricoes: Inscricao[] = await servico("/rest/v1/push_inscricoes?select=id,user_id,endpoint,p256dh,auth,falhas&limit=2000");
  const { pessoas, avisados } = distribuirAlertas(novos, registrosTeste, membros.filter((m) => !testes.includes(m.user_id)), inscricoes);
  // reserva antes de enviar: nunca avisa duas vezes o mesmo alerta, mesmo que o envio falhe ou que as duas rodadas caiam juntas
  const reservados: { id: string }[] = avisados.length ? await servico(`/rest/v1/alertas?id=in.(${avisados.join(",")})&push_enviado_em=is.null&select=id`, { method: "PATCH", headers: { Prefer: "return=representation" }, body: JSON.stringify({ push_enviado_em: new Date().toISOString() }) }) : [];
  const minhaVez = new Set(reservados.map((a) => a.id));
  let enviados = 0;
  for (const { aparelhos: minhas, alertas } of pessoas) {
    const meus = alertas.filter((a) => minhaVez.has(a.id));
    if (!meus.length) continue;
    const avisos: Aviso[] = meus.length <= 3
      ? meus.map((a) => ({ titulo: `VEOS · ${a.sentinela === "AVISO_FEITO" ? "Aviso" : a.severidade === "CRITICO" ? "Crítico" : "Alerta"}`, corpo: alertaDoSistema(a.titulo).slice(0, 160), href: a.sentinela === "AVISO_FEITO" ? "#/radar" : `#/setor/${a.setor_id}`, tag: `alerta-${a.id}` }))
      : [{ titulo: "VEOS · avisos novos", corpo: `${meus.length} avisos e alertas novos. Abra o VEOS para ver.`, href: "#/radar", tag: "alertas-resumo" }];
    for (const i of minhas) for (const av of avisos) if ((await enviarPush(i, av)) === "ok") enviados++;
  }
  return { ativo: true, novos: novos.length, esperando_aparelho: novos.length - avisados.length, enviados };
}
