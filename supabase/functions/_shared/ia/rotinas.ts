// ROTINAS: agentes que trabalham sozinhos uma vez por dia, sem esperar acontecimento. Cada um FAZ uma coisa
// (rascunho ou aviso) e conta ao dono. Nada aqui publica, envia, paga ou gasta: isso continua com ele.
// A trava do dia fica em eventos_negocio (tipo rotina.*): estado 'feito' = já rodou hoje; se falhar, tenta na hora seguinte.
// deno-lint-ignore-file no-explicit-any
import { servico } from "../banco.ts";
import { executarAcao, membroDoPedido } from "./acoes_ia.ts";
import { provedores } from "./motor.ts";
import { responderComFallback } from "./provedores.ts";

type Quem = NonNullable<Awaited<ReturnType<typeof membroDoPedido>>>;
type Rotina = { nome: string; rodar: (dia: string, quem: Quem) => Promise<string> };

const POSTS_NA_SEMANA = 3;
const somaDias = (dia: string, n: number) => new Date(Date.parse(`${dia}T12:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);
const avisar = (grupo: string, titulo: string, linha: string) =>
  servico("/rest/v1/rpc/avisar_dono", { method: "POST", body: JSON.stringify({ p_grupo: grupo, p_titulo: titulo, p_linha: linha }) });

/** Marketing: mantém posts escritos para os próximos 7 dias, como "ideia" (ele aprova e publica). */
async function marketing(dia: string, quem: Quem) {
  const ja: any[] = await servico(`/rest/v1/registros?setor_id=eq.marketing&tipo=eq.conteudo&estado=not.in.(arquivado,publicado)&select=titulo,dados&order=criado_em.desc&limit=60`);
  const reais = ja.filter((r) => !/teste/i.test(r.titulo));
  const ocupados = new Set(reais.map((r) => String(r.dados?.data_publicacao ?? "")).filter((d) => d > dia && d <= somaDias(dia, 7)));
  const faltam = POSTS_NA_SEMANA - ocupados.size;
  if (faltam <= 0) return "a semana já tem posts";
  const datas = [2, 4, 6, 1, 3, 5, 7].map((n) => somaDias(dia, n)).filter((d) => !ocupados.has(d)).slice(0, faltam).sort();

  const provs = provedores();
  if (!provs.length) throw new Error("sem provedor de IA");
  const t0 = Date.now();
  const r = await responderComFallback(provs, {
    sistema: "Você é o produtor de conteúdo da VOICE Ambientes Inteligentes (automação residencial de alto padrão em Balneário Camboriú, Itajaí e Itapema). O público principal é o arquiteto e o designer de interiores, que indica a VOICE; o cliente final é quem paga e mora. Escreva em português do Brasil, sóbrio e concreto, sem exagero. Nunca invente cliente, obra, número, preço, prazo, garantia, prêmio ou comissão. Não cite marca de terceiros.",
    pergunta: `Escreva ${datas.length} publicações de Instagram diferentes entre si e diferentes destas já feitas: ${reais.slice(0, 15).map((x) => x.titulo).join("; ") || "nenhuma"}.
Responda SOMENTE com um JSON: [{"titulo":"até 80 letras","formato":"post|carrossel|reel_video","pilar":"tecnologia_invisivel|conforto_e_experiencia|seguranca_e_tranquilidade|parceria_com_arquitetura|bastidores_e_engenharia","legenda":"texto pronto, com chamada e até 5 hashtags","roteiro":"o que fotografar ou filmar, passo a passo"}]`,
    ferramentas: [], executar: () => Promise.resolve({}), maxPassos: 1, prazo: t0 + 30_000, limite: t0 + 45_000,
  });
  for (const t of r.tentativas) {
    await servico("/rest/v1/ia_execucoes", { method: "POST", body: JSON.stringify({ pergunta_id: null, setor_id: "marketing", provedor: t.provedor, modelo: t.modelo, ok: t.ok, passos: t.passos, uso: t.uso, ms: t.ms, erro: t.erro ?? null, origem: "evento", evento_id: null }) }).catch((e) => console.error("trilha da rotina", e));
  }
  if (!r.ok) throw new Error("nenhum provedor de IA respondeu");
  const posts = JSON.parse(r.resultado.texto.match(/\[[\s\S]*\]/)?.[0] ?? "[]") as any[];

  const feitos: string[] = [], erros: string[] = [];
  for (const [i, p] of posts.slice(0, datas.length).entries()) {
    const titulo = String(p.titulo ?? "").slice(0, 200);
    const out: any = await executarAcao("criar_registro", {
      setor: "marketing", tipo: "conteudo", titulo, prazo: datas[i],
      dados: { formato: p.formato, canal: "instagram", pilar: p.pilar, data_publicacao: datas[i], imagem_de_cliente: "nao", legenda: String(p.legenda ?? ""), roteiro: String(p.roteiro ?? "") },
    }, { membro: quem, perguntaId: `rotina:marketing:${dia}:${i}` });
    if (out?.erro) erros.push(String(out.erro)); else feitos.push(`${datas[i].slice(8)}/${datas[i].slice(5, 7)} ${titulo}`);
  }
  if (!feitos.length) throw new Error(`nenhum post gravado: ${erros[0] ?? "a IA não devolveu texto"}`);
  await avisar("rotina-marketing", `Marketing escreveu ${feitos.length} post(s) para você aprovar`, feitos.join("\n"));
  return `${feitos.length} post(s)`;
}

/** Vendas: lembra todo dia os orçamentos que estão esperando e pede o que falta para fazer. */
async function vendas() {
  const abertas: any[] = await servico(`/rest/v1/tarefas?estado=eq.aberta&titulo=ilike.*or%C3%A7amento*&select=titulo&order=criado_em&limit=20`);
  if (!abertas.length) return "nenhum orçamento esperando";
  await avisar("rotina-vendas", `${abertas.length} orçamento(s) esperando você`, `${abertas.map((t) => t.titulo).join("\n")}\nDiga de um deles: o que o cliente quer, ambientes e medidas.`);
  return `${abertas.length} orçamento(s) cobrado(s)`;
}

const ROTINAS: Rotina[] = [{ nome: "vendas", rodar: vendas }, { nome: "marketing", rodar: marketing }];

/** Roda no máximo UMA rotina pendente por chamada (das 7h às 18h de Brasília). Devolve o que fez, ou null. */
export async function rodarRotina(agora = new Date()) {
  const local = new Date(agora.getTime() - 3 * 3_600_000).toISOString(); // Brasília não tem horário de verão
  const dia = local.slice(0, 10), hora = Number(local.slice(11, 13));
  if (hora < 7 || hora > 18) return null;
  const usadas: any[] = await servico(`/rest/v1/eventos_negocio?tipo=like.rotina.*&chave=like.*:${dia}:*&select=tipo,estado,chave`);
  for (const rotina of ROTINAS) {
    const tipo = `rotina.${rotina.nome}`, chave = `${tipo}:${dia}:${hora}`;
    const deHoje = usadas.filter((u) => u.tipo === tipo);
    if (deHoje.some((u) => u.estado === "feito" || u.chave === chave) || deHoje.length >= 4) continue;
    const [trava] = await servico("/rest/v1/eventos_negocio?on_conflict=chave", {
      method: "POST", headers: { Prefer: "resolution=ignore-duplicates,return=representation" },
      body: JSON.stringify({ tipo, chave, registro_tabela: "rotina", registro_id: crypto.randomUUID(), estado: "falhou" }),
    });
    if (!trava) continue;
    const marcar = (corpo: Record<string, unknown>) => servico(`/rest/v1/eventos_negocio?id=eq.${trava.id}`, { method: "PATCH", headers: { Prefer: "return=minimal" }, body: JSON.stringify(corpo) });
    try {
      const [dono] = await servico(`/rest/v1/membros?papel=eq.direcao&ativo=eq.true&select=user_id&order=criado_em&limit=1`);
      const quem = dono ? await membroDoPedido(dono.user_id) : null;
      if (!quem) throw new Error("sem membro da direção");
      const feito = await rotina.rodar(dia, quem);
      await marcar({ estado: "feito", concluido_em: new Date().toISOString(), dados: { feito } });
      return { rotina: rotina.nome, feito };
    } catch (e) {
      console.error(`rotina ${rotina.nome}`, e);
      await marcar({ erro: ((e as Error).message ?? "falha").slice(0, 500) });
      return { rotina: rotina.nome, erro: true };
    }
  }
  return null;
}
