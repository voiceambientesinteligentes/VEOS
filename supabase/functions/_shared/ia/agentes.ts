// AGENTES REATIVOS: quando algo acontece no VEOS (orcamento novo, pedido novo...), cada diretor interessado
// acorda SOZINHO, confere o que e do setor dele com as ferramentas (mesmas contas das telas) e grava um
// PARECER. O cerebro e o mesmo motor de IA dos diretores (Gemini primeiro, depois os outros provedores da
// fila). O agente so LE: nao aprova, nao paga, nao envia e nao altera dado de negocio; parecer e opiniao de IA.
// Cada execucao grava os tokens em ia_execucoes (origem 'evento') para medir qual diretor gasta mais.
// deno-lint-ignore-file no-explicit-any
import { servico } from "../banco.ts";
import { provedores } from "./motor.ts";
import { responderComFallback } from "./provedores.ts";
import { diretorDoSetor, executarFerramenta, ferramentasDoSetor, procedimentosDoSetor, type Contexto } from "./ferramentas.ts";
import { conferirValores, limparMarkdown, montarSistema, numerosDe, rodapeConferencia } from "./texto.ts";

export type Evento = { id: string; tipo: string; registro_tabela: string; registro_id: string; dados: Record<string, any> };
type Assinatura = { setor: string; tarefa: (d: Record<string, any>) => string };

const brl = (v: unknown) => `R$ ${Number(v ?? 0).toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

const FORMATO = `COMO RESPONDER (você foi acionado sozinho, ninguém fez pergunta): escreva em português, até 12 linhas, sem Markdown: (1) o que você conferiu e com quais ferramentas; (2) os achados, um por linha, cada número vindo de ferramenta; (3) na ÚLTIMA linha, exatamente: VEREDITO: OK, ou VEREDITO: ATENCAO, ou VEREDITO: CRITICO, ou VEREDITO: SEM_DADOS. OK = nada fora da Política. ATENCAO = algo a corrigir ou decidir (margem em faixa de atenção, desconto acima da alçada, item sem custo, condição de pagamento fraca). CRITICO = fere a Política (margem não aprovada, abaixo do piso). SEM_DADOS = faltou dado para conferir (diga qual). Você só LÊ e opina: não aprova, não altera, não envia nada.`;

/** Quem acorda com cada acontecimento (um diretor por setor). Novos setores entram aqui, um por vez, com teste. */
export const ASSINATURAS: Record<string, Assinatura[]> = {
  "orcamento.criado": [
    {
      setor: "financas",
      tarefa: (d) => `ACONTECIMENTO: o Comercial criou o orçamento ${d.numero} (versão ${d.versao}, total ${brl(d.valor_total)}). Como CFO, confira pela Política V1: chame orcamento_do_veos com o número; veja a margem de cada item e a faixa, itens sem custo (LACUNA), desconto e a condição de pagamento; se precisar do preço mínimo ou das premissas, use preco_pela_politica e parametros_financeiros; consulte os precedentes da Biblioteca se houver dúvida de alçada.`,
    },
  ],
  "pedido.criado": [
    {
      setor: "financas",
      tarefa: (d) => `ACONTECIMENTO: foi criado o pedido ${d.numero} (valor ${brl(d.valor_total)}). Como CFO, chame pedidos_e_recebiveis com o número do pedido e confira: parcelas (existem? somam o valor?), exposição de caixa pela Política, margem orçada, e se o RT/comissão previstos cabem. Aponte o que falta para o dinheiro entrar no prazo.`,
    },
  ],
};

const VEREDITOS: Record<string, string> = { OK: "OK", ATENCAO: "ATENCAO", "ATENÇÃO": "ATENCAO", CRITICO: "CRITICO", "CRÍTICO": "CRITICO", SEM_DADOS: "SEM_DADOS" };
export function lerVeredito(texto: string) {
  const m = [...texto.matchAll(/VEREDITO:\s*\**\s*(OK|ATEN[CÇ][AÃ]O|CR[IÍ]TICO|SEM_DADOS)/gi)].pop();
  return m ? VEREDITOS[m[1].toUpperCase()] ?? "SEM_DADOS" : "SEM_DADOS";
}

const hojeBR = () => new Date().toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo", day: "2-digit", month: "2-digit", year: "numeric" });

async function agir(ev: Evento, a: Assinatura, quem: { user_id: string; papel: string }) {
  const provs = provedores();
  if (!provs.length) throw new Error("sem provedor de IA configurado");
  const dir = diretorDoSetor(a.setor);
  if (!dir) throw new Error(`setor sem diretor: ${a.setor}`);
  const ctx: Contexto = { usuario: quem.user_id, papel: quem.papel, setor: a.setor, perguntaId: `evento:${ev.id}`, fontes: new Map(), bib: new Map(), procedimentos: new Set(), cache: new Map() };
  const sistema = montarSistema({ diretor: dir.diretor, setorNome: dir.setorNome, hoje: hojeBR(), quem: "gatilho automático do VEOS (você acordou sozinho por um acontecimento)", gratuito: provs.some((p) => p.gratuito), procedimentos: procedimentosDoSetor(a.setor), execucao: false });
  const pergunta = `${a.tarefa(ev.dados)}\n\n${FORMATO}`;
  const resultados: unknown[] = [];
  const coletados: { nome: string; args: unknown; texto: string }[] = [];
  const t0 = Date.now();
  const r = await responderComFallback(provs, {
    sistema, pergunta, ferramentas: ferramentasDoSetor(a.setor), maxPassos: 6, prazo: t0 + 55_000, limite: t0 + 80_000,
    executar: async (c) => {
      const out = await executarFerramenta(c.nome, c.args, ctx);
      resultados.push(out);
      coletados.push({ nome: c.nome, args: c.args, texto: JSON.stringify(out).slice(0, 6000) });
      return out;
    },
    dadosLevantados: () => coletados.map((x) => `- ${x.nome}(${JSON.stringify(x.args)}) → ${x.texto}`).join("\n").slice(0, 24_000),
  });
  // trilha e medicao de tokens (inclusive tentativas que falharam)
  for (const t of r.tentativas) {
    try {
      await servico("/rest/v1/ia_execucoes", { method: "POST", body: JSON.stringify({ pergunta_id: null, setor_id: a.setor, provedor: t.provedor, modelo: t.modelo, ok: t.ok, passos: t.passos, uso: t.uso, ms: t.ms, erro: t.erro ?? null, origem: "evento", evento_id: ev.id }) });
    } catch (e) {
      console.error("trilha do agente", e);
    }
  }
  if (!r.ok) throw new Error(r.tentativas.map((t) => `${t.provedor}/${t.modelo}: ${t.erro}`).join(" | ").slice(0, 400) || "nenhum provedor respondeu");

  const texto0 = limparMarkdown(r.resultado.texto);
  const conhecidos = numerosDe(resultados);
  numerosDe(JSON.stringify(ev.dados), conhecidos);
  const texto = (texto0 + rodapeConferencia(conferirValores(texto0, conhecidos))).slice(0, 6000);
  const veredito = coletados.length === 0 ? "SEM_DADOS" : lerVeredito(texto0);
  const fontes = [...ctx.fontes.values()].slice(0, 10).map((f) => ({ titulo: f.titulo.slice(0, 200), natureza: f.natureza.slice(0, 30) }));
  const motor = `${r.provedor.rotulo} · ${r.resultado.modelo}`.slice(0, 80);
  await servico("/rest/v1/pareceres_agentes?on_conflict=evento_id,setor_id", {
    method: "POST", headers: { Prefer: "resolution=ignore-duplicates,return=minimal" },
    body: JSON.stringify({ evento_id: ev.id, setor_id: a.setor, veredito, texto, fontes, motor, uso: r.resultado.uso }),
  });
  // atencao ou critico viram alerta no Radar do setor (o dono ve e decide)
  if (veredito === "ATENCAO" || veredito === "CRITICO") {
    const resumo = texto0.split("\n").filter((l) => l.trim() && !/^VEREDITO/i.test(l.trim())).slice(0, 4).join(" ").slice(0, 600);
    try {
      await servico("/rest/v1/alertas?on_conflict=chave", {
        method: "POST", headers: { Prefer: "resolution=ignore-duplicates,return=minimal" },
        body: JSON.stringify({ chave: `agente:${a.setor}:${ev.id}`, setor_id: a.setor, sentinela: "agente_ia", severidade: veredito === "CRITICO" ? "ALTO" : "MEDIO", titulo: `${dir.diretor.nome} (IA): ${ev.tipo.replace(".", " ")} ${ev.dados.numero ?? ""} · ${veredito}`.slice(0, 200), mensagem: resumo || "ver o parecer do agente", fonte: `Parecer do agente de IA (${motor}); opinião, não decisão` }),
      });
    } catch (e) {
      console.error("alerta do agente (o parecer ja foi gravado)", e);
    }
  }
  return { setor: a.setor, veredito };
}

/** Processa UM evento reservado: roda os diretores assinantes que ainda nao opinaram. Nunca lanca. */
export async function processarEvento(ev: Evento) {
  const concluir = (erro: string | null) => servico("/rest/v1/rpc/evento_agente_concluir", { method: "POST", body: JSON.stringify({ p_id: ev.id, p_erro: erro }) });
  try {
    const subs = ASSINATURAS[ev.tipo] ?? [];
    if (!subs.length) { await concluir(null); return { ok: true, pareceres: [] }; }
    const [quem] = await servico(`/rest/v1/membros?papel=eq.direcao&select=user_id,papel&limit=1`);
    if (!quem) throw new Error("nenhum membro da direção para o contexto do agente");
    const feitos: any[] = await servico(`/rest/v1/pareceres_agentes?evento_id=eq.${ev.id}&select=setor_id`);
    const pendentes = subs.filter((s) => !feitos.some((f) => f.setor_id === s.setor));
    const saidas = await Promise.allSettled(pendentes.map((s) => agir(ev, s, quem)));
    const falhas = saidas.filter((x) => x.status === "rejected").map((x) => (x as PromiseRejectedResult).reason?.message ?? "falha");
    await concluir(falhas.length ? falhas.join(" | ").slice(0, 480) : null);
    return { ok: !falhas.length, pareceres: saidas.filter((x) => x.status === "fulfilled").map((x) => (x as PromiseFulfilledResult<any>).value), falhas };
  } catch (e) {
    const msg = (e as Error).message ?? "falha";
    console.error("agente reativo", e);
    try { await concluir(msg); } catch { /* nada a fazer */ }
    return { ok: false, falhas: [msg] };
  }
}
