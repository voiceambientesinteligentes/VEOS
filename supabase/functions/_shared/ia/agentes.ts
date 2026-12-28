// AGENTES REATIVOS: quando algo acontece no VEOS (orcamento novo, pedido novo...), cada diretor interessado
// acorda SOZINHO, confere o que e do setor dele com as ferramentas (mesmas contas das telas) e grava um
// PARECER. O cerebro e o mesmo motor de IA dos diretores (Gemini primeiro, depois os outros provedores da
// fila). O agente so LE: nao aprova, nao paga, nao envia e nao altera dado de negocio; parecer e opiniao de IA.
// Cada execucao grava os tokens em ia_execucoes (origem 'evento') para medir qual diretor gasta mais.
// deno-lint-ignore-file no-explicit-any
import { servico } from "../banco.ts";
import { MANUAIS } from "./manuais.ts";
import { licoesDoSetor } from "./licoes.ts";
import { provedores } from "./motor.ts";
import { responderComFallback } from "./provedores.ts";
import { diretorDoSetor, executarFerramenta, ferramentasDoSetor, procedimentosDoSetor, type Contexto } from "./ferramentas.ts";
import { conferirValores, limparMarkdown, montarSistema, numerosDe, rodapeConferencia } from "./texto.ts";
import { minimizar } from "./minimizar.ts";
import { type Evidencia, type Veredito, classificarSituacao, montarEvidencia, normalizarVeredito, SEVERIDADE_DO_RADAR, type ChamadaFerramenta } from "./parecer.ts";

export type Evento = { id: string; tipo: string; registro_tabela: string; registro_id: string; dados: Record<string, any> };
type Assinatura = { setor: string; quando?: (d: Record<string, any>) => boolean; tarefa: (d: Record<string, any>) => string };

const brl = (v: unknown) => `R$ ${Number(v ?? 0).toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const GRANDE = (d: Record<string, any>) => Number(d.valor_total ?? 0) >= 100_000; // ticket-meta da Política (R$ 100 mil)

const FORMATO = `COMO RESPONDER (você foi acionado sozinho, ninguém fez pergunta): escreva em português, até 12 linhas, sem Markdown: (1) o que você conferiu e com quais ferramentas; (2) os achados, um por linha, cada número vindo de ferramenta; (3) na ÚLTIMA linha, exatamente: VEREDITO: OK, ou VEREDITO: ATENCAO, ou VEREDITO: CRITICO, ou VEREDITO: SEM_DADOS. OK = nada fora da Política e do seu manual. ATENCAO = algo a corrigir ou decidir. CRITICO = fere a Política ou traz risco concreto (caixa, prazo, cliente, legal, segurança). SEM_DADOS = faltou dado para conferir (diga qual). REGRAS DE VEREDITO: falta de dado (custo, condição, cadastro) NUNCA é CRITICO: é SEM_DADOS, ou ATENCAO se o dado deveria existir; CRITICO exige um número de ferramenta que viole a Política ou um risco concreto comprovado. NUNCA invente custo, preço, prazo ou quantidade para poder chamar uma ferramenta: se faltar o dado, diga LACUNA. Dado de teste (nome 'TESTE') não é motivo de alarme. SITUAÇÃO DOS DADOS: cada resultado de ferramenta pode trazer _situacao: ok; vazio (nada encontrado: é um FATO, não é erro); sem_acesso (o dado não é do seu setor: diga que não tem acesso e NÃO conclua sobre ele); falha_consulta (erro técnico: trate como SEM_DADOS, nunca como zero); parcial (amostra limitada: diga o limite). Antes da linha VEREDITO escreva, se couber, uma linha "RISCO: baixo|médio|alto", uma "AÇÃO SUGERIDA: ...", uma "RESPONSÁVEL: ..." e uma "PRAZO: ..." (curtas). Para método e critério de diretor sênior, chame conhecimento_senior com o tema. Você só LÊ e opina: não aprova, não altera, não envia nada. Dado pessoal de cliente não aparece para você: use os códigos.`;

/** Quem acorda com cada acontecimento (todos os diretores). Cada um confere SÓ o que é do seu setor, com as ferramentas dele. */
export const ASSINATURAS: Record<string, Assinatura[]> = {
  "orcamento.criado": [
    { setor: "financas", tarefa: (d) => `ACONTECIMENTO: o Comercial criou o orçamento ${d.numero} (versão ${d.versao}, total ${brl(d.valor_total)}). Como CFO, confira pela Política V1: chame orcamento_do_veos; veja a margem de cada item e a faixa, itens sem custo (LACUNA), desconto e condição de pagamento; se precisar do preço mínimo ou das premissas, use preco_pela_politica e parametros_financeiros; consulte os precedentes da Biblioteca se houver dúvida de alçada.` },
    { setor: "vendas", tarefa: (d) => `ACONTECIMENTO: foi criado o orçamento ${d.numero} (versão ${d.versao}, total ${brl(d.valor_total)}). Como CSO, leia com orcamento_do_veos (sem custos) e confira: valor frente ao ticket médio e à meta (base_comercial, metas_comerciais), se há condição/validade e como fica o follow-up (canais_e_cadencias: cadência de proposta enviada), risco de desconto por pressão e se a proposta responde ao que o arquiteto especificou. Diga o próximo toque comercial e quando.` },
    { setor: "operacoes", tarefa: (d) => `ACONTECIMENTO: foi criado o orçamento ${d.numero} (total ${brl(d.valor_total)}). Como COO, leia com orcamento_do_veos e confira a exequibilidade: mão de obra (serviços) coerente com a quantidade de produtos e as fases (infraestrutura, equipamentos, programação, entrega), itens que podem faltar ou ter prazo longo de importação (estoque_e_compras), e pontos do escopo que costumam virar aditivo.` },
    { setor: "direcao", quando: GRANDE, tarefa: (d) => `ACONTECIMENTO: o orçamento ${d.numero} (${brl(d.valor_total)}) está na faixa do ticket-meta de R$ 100 mil ou acima. Como CEO, leia com orcamento_do_veos e confira: se cabe na alçada e na Política (politica_financeira), o peso dele na carteira (plano_da_voice), o risco de concentração e se precisa de decisão do fundador. Não decida: diga o que o Fernando precisa decidir.` },
  ],
  "pedido.criado": [
    { setor: "financas", tarefa: (d) => `ACONTECIMENTO: foi criado o pedido ${d.numero} (valor ${brl(d.valor_total)}). Como CFO, chame pedidos_e_recebiveis com o número do pedido e confira: parcelas (existem? somam o valor?), exposição de caixa pela Política, margem orçada, e se o RT/comissão previstos cabem. Aponte o que falta para o dinheiro entrar no prazo.` },
    { setor: "operacoes", tarefa: (d) => `ACONTECIMENTO: foi criado o pedido ${d.numero} (${brl(d.valor_total)}). Como COO, chame pedido_operacional e estoque_e_compras com o número e confira: itens do pedido x estoque e faltas, compras já abertas e previsão de entrega, se há projeto de obra ligado e horas, e o prazo realista das fases. Aponte compras e agendamentos que precisam acontecer agora.` },
    { setor: "secretaria", tarefa: (d) => `ACONTECIMENTO: foi criado o pedido ${d.numero}. Como SEC, chame pedido_operacional e confira a documentação: aceite/termo e contrato anexados, anexos esperados (proposta, projeto, aceite), pendências abertas (pendencias_e_agenda) e o cuidado com dados pessoais (LGPD). Liste o que falta formalizar e para quem a pendência vai.` },
    { setor: "posvenda", tarefa: (d) => `ACONTECIMENTO: foi criado o pedido ${d.numero}. Como CXO, chame pedido_operacional e contratos_de_suporte e confira: se há plano de suporte/garantia previsto para depois da entrega, que expectativa o cliente terá do pós-venda e que ponto de contato com o arquiteto manter. Diga o que preparar antes da entrega.` },
    { setor: "pessoas", tarefa: (d) => `ACONTECIMENTO: foi criado o pedido ${d.numero} (${brl(d.valor_total)}). Como CHRO, chame equipe_e_horas e confira a capacidade: horas já lançadas nos últimos 30 dias, pessoas por papel e se o pedido exige reforço, treinamento ou segurança do trabalho em obra. Sem dados pessoais.` },
    { setor: "direcao", quando: GRANDE, tarefa: (d) => `ACONTECIMENTO: foi criado o pedido ${d.numero} (${brl(d.valor_total)}), na faixa do ticket-meta ou acima. Como CEO, use pedidos_e_recebiveis, pedido_operacional e plano_da_voice e diga o que o Fernando precisa decidir ou acompanhar (caixa, capacidade, risco de concentração).` },
  ],
  "compra.criada": [
    { setor: "financas", tarefa: (d) => `ACONTECIMENTO: foi registrada a compra ${d.numero} (valor ${brl(d.valor)}). Como CFO, chame estoque_e_compras com o número e confira: contas a pagar geradas (vencimentos e valores batem?), impacto no caixa (previsao_de_caixa), custo frente ao cadastrado e câmbio se for importação.` },
    { setor: "operacoes", tarefa: (d) => `ACONTECIMENTO: foi registrada a compra ${d.numero}. Como COO, chame estoque_e_compras com o número e confira: pedido atendido, previsão de entrega x necessidade da obra, faltas que continuam abertas e risco de atraso.` },
  ],
  "cliente.criado": [
    { setor: "vendas", tarefa: (d) => `ACONTECIMENTO: novo cliente/lead ${d.codigo}. Como CSO, chame cliente_novo e canais_e_cadencias e confira: qualificação (fase da obra, tipo de imóvel, parceiro/arquiteto), qual cadência inicial se aplica e o primeiro toque (respeitando se aceita contato). Se veio por arquiteto, a relação dele vem antes.` },
    { setor: "marketing", tarefa: (d) => `ACONTECIMENTO: novo cliente/lead ${d.codigo}. Como CMO, chame cliente_novo e confira a atribuição: origem preenchida? parceiro/indicação? Qual canal gerou, e o que isso diz sobre a campanha ou relacionamento. Aponte LACUNA de origem se houver.` },
    { setor: "secretaria", tarefa: (d) => `ACONTECIMENTO: novo cliente/lead ${d.codigo}. Como SEC, chame cliente_novo e confira o cadastro: consentimento de contato (aceita_contato), dados mínimos e o cuidado LGPD antes de qualquer mensagem.` },
  ],
  "contrato_suporte.criado": [
    { setor: "posvenda", tarefa: (d) => `ACONTECIMENTO: foi criado o contrato de suporte ${d.codigo} (mensal ${brl(d.valor_mensal)}). Como CXO, chame contratos_de_suporte com o código e confira: escopo descrito, vigência, dia de cobrança, o que o contrato promete (SLA/visitas) e se o valor sustenta o atendimento.` },
    { setor: "financas", tarefa: (d) => `ACONTECIMENTO: foi criado o contrato de suporte ${d.codigo} (mensal ${brl(d.valor_mensal)}). Como CFO, chame contratos_de_suporte e previsao_de_caixa e confira: cobranças geradas, efeito no MRR e no caixa, e se o valor cobre custo de atendimento e imposto.` },
  ],
  "email.problema": [
    { setor: "marketing", tarefa: (d) => `ACONTECIMENTO: um e-mail enviado pela VOICE teve problema (${d.tipo}). Como CMO, confira com entregabilidade_de_email a entregabilidade dos últimos 7 dias (voltou, spam, descadastro) e diga se há padrão (lista ruim, texto, frequência), o que corrigir e se vale pausar envios. A saúde técnica do sistema (domínio, DNS, alertas) é do CIO: se achar que há causa técnica, escreva isso na AÇÃO SUGERIDA para o CIO, sem tentar ler.` },
    { setor: "tecnologia", tarefa: (d) => `ACONTECIMENTO: um e-mail enviado pela VOICE teve problema (${d.tipo}). Como CIO, chame saude_do_sistema e confira a reputação do domínio (taxa de voltou/spam), alertas técnicos, e se SPF, DKIM e DMARC continuam suficientes; diga o risco para a entrega dos próximos e-mails.` },
  ],
};

const VEREDITOS: Record<string, string> = { OK: "OK", ATENCAO: "ATENCAO", "ATENÇÃO": "ATENCAO", CRITICO: "CRITICO", "CRÍTICO": "CRITICO", SEM_DADOS: "SEM_DADOS" };
export function lerVeredito(texto: string) {
  const m = [...texto.matchAll(/VEREDITO:\s*\**\s*(OK|ATEN[CÇ][AÃ]O|CR[IÍ]TICO|SEM_DADOS)/gi)].pop();
  return m ? VEREDITOS[m[1].toUpperCase()] ?? "SEM_DADOS" : "SEM_DADOS";
}

const hojeBR = () => new Date().toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo", day: "2-digit", month: "2-digit", year: "numeric" });

async function agir(ev: Evento, a: Assinatura, quem: { user_id: string; papel: string }, modo: "ativo" | "observacao" = "ativo") {
  const provs = provedores();
  const dir = diretorDoSetor(a.setor);
  if (!dir) throw new Error(`setor sem diretor: ${a.setor}`);
  // sem provedor de IA: mantém a verificação determinística autorizada (quando existe) em vez de parar
  if (!provs.length) {
    const det = await parecerDeterministico(ev, a.setor, quem);
    if (!det) throw new Error("sem provedor de IA configurado");
    return await gravarDeterministico(ev, a, dir, det, modo);
  }
  // IDENTIDADE: o agente age com o papel do SEU setor (nunca com o da direção): custos, financeiro e registros reservados só chegam a quem a regra do setor permite.
  const ctx: Contexto = { usuario: quem.user_id, papel: a.setor, agente: true, setor: a.setor, perguntaId: `evento:${ev.id}`, fontes: new Map(), bib: new Map(), procedimentos: new Set(), cache: new Map() };
  const sistema = montarSistema({ diretor: dir.diretor, setorNome: dir.setorNome, hoje: hojeBR(), quem: "gatilho automático do VEOS (você acordou sozinho por um acontecimento)", gratuito: provs.some((p) => p.gratuito), procedimentos: procedimentosDoSetor(a.setor), execucao: false });
  const g = ((MANUAIS[a.setor]?.conhecimento?.gatilhos_do_agente ?? []) as any[]).find((x) => x.evento === ev.tipo);
  const manual = g ? `\n\nCHECAGENS DO SEU MANUAL SÊNIOR para este acontecimento: ${(g.o_que_conferir ?? []).join(" · ")}. Critério de alerta: ${g.quando_alertar ?? "use seu julgamento"}.`.slice(0, 1800) : "";
  const exs = ((MANUAIS[a.setor]?.conhecimento?.exemplos_de_parecer ?? []) as any[]).filter((x) => x.evento === ev.tipo);
  const ex = exs.length ? exs[Math.floor(Math.random() * exs.length)] : null; // varia o exemplo para não viciar o veredito
  const exemplo = ex ? `\n\nEXEMPLO ILUSTRATIVO DE BOM PARECER (dados FICTÍCIOS: só o formato e o rigor valem; nunca copie número nem veredito dele):\nCenário: ${ex.cenario}\nParecer: ${ex.parecer_ideal}`.slice(0, 2400) : "";
  const licoes = await licoesDoSetor(a.setor);
  const pergunta = `${a.tarefa(ev.dados)}${manual}${licoes}${exemplo}\n\n${FORMATO}`;
  const resultados: unknown[] = [];
  const coletados: { nome: string; args: unknown; texto: string }[] = [];
  const chamadas: ChamadaFerramenta[] = [];
  const t0 = Date.now();
  const r = await responderComFallback(provs, {
    sistema, pergunta, ferramentas: ferramentasDoSetor(a.setor).filter((f) => f.nome !== "o_que_foi_feito"), maxPassos: 6, prazo: t0 + 30_000, limite: t0 + 45_000,
    executar: async (c) => {
      const t1 = Date.now();
      let out: any, erroLancado: string | null = null;
      try { out = await executarFerramenta(c.nome, c.args, ctx); } catch (e) { erroLancado = (e as Error).message ?? "falha"; out = { erro: erroLancado }; }
      out = minimizar(out); // nada de identificador pessoal sai para o provedor de IA
      const cls = classificarSituacao(out, erroLancado);
      chamadas.push({ nome: c.nome, situacao: cls.situacao, detalhe: cls.detalhe, ms: Date.now() - t1 });
      if (out && typeof out === "object" && !Array.isArray(out)) out = { ...out, _situacao: cls.situacao }; // vazio, sem acesso e erro NÃO são a mesma coisa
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
  if (!r.ok) {
    const det = await parecerDeterministico(ev, a.setor, quem);
    if (det) return await gravarDeterministico(ev, a, dir, det, modo); // provedor indisponível: não fica sem verificação
    throw new Error(r.tentativas.map((t) => `${t.provedor}/${t.modelo}: ${t.erro}`).join(" | ").slice(0, 400) || "nenhum provedor respondeu");
  }

  const texto0 = limparMarkdown(r.resultado.texto);
  const conhecidos = numerosDe(resultados);
  numerosDe(JSON.stringify(ev.dados), conhecidos);
  const semOrigem = conferirValores(texto0, conhecidos);
  const texto = (texto0 + rodapeConferencia(semOrigem)).slice(0, 6000);
  const vModelo = (coletados.length === 0 ? "SEM_DADOS" : lerVeredito(texto0)) as Veredito;
  // O veredito final é validado no CÓDIGO (não só pedido ao modelo): sem consulta, sem origem ou sem violação o CRITICO cai.
  const final = normalizarVeredito({ veredito: vModelo, texto: texto0, situacoes: chamadas.map((c) => c.situacao), numerosSemOrigem: semOrigem.length, chamouFerramenta: coletados.length > 0 });
  const veredito = final.veredito;
  const fontes = [...ctx.fontes.values()].slice(0, 10).map((f) => ({ titulo: f.titulo.slice(0, 200), natureza: f.natureza.slice(0, 30) }));
  const motor = `${r.provedor.rotulo} · ${r.resultado.modelo}`.slice(0, 80);
  const evidencia: Evidencia = montarEvidencia({ evento: { id: ev.id, tipo: ev.tipo, dados: ev.dados }, setor: a.setor, fontes, chamadas, vereditoModelo: vModelo, final, texto: texto0 });
  const corpoBase = { evento_id: ev.id, setor_id: a.setor, veredito, texto, fontes, motor, uso: r.resultado.uso };
  const gravar = (corpo: Record<string, unknown>) => servico("/rest/v1/pareceres_agentes?on_conflict=evento_id,setor_id", { method: "POST", headers: { Prefer: "resolution=ignore-duplicates,return=minimal" }, body: JSON.stringify(corpo) });
  try {
    await gravar({ ...corpoBase, evidencia, regra_versao: evidencia.regra_versao, modo, alerta_gerado: modo === "observacao" || !(veredito === "ATENCAO" || veredito === "CRITICO") });
  } catch (e) {
    // migração das colunas de evidência ainda não aplicada neste ambiente: grava o parecer simples (o alerta é recuperado por outro caminho)
    console.error("parecer com evidência indisponível; gravando versão simples", (e as Error).message);
    await gravar(corpoBase);
  }
  // atencao ou critico viram alerta no Radar do setor (o dono ve e decide). Falha aqui NÃO apaga o parecer: recuperarAlertas() refaz.
  if (modo === "ativo" && (veredito === "ATENCAO" || veredito === "CRITICO")) {
    try {
      await criarAlerta({ id: ev.id, setor: a.setor, tipo: ev.tipo, numero: ev.dados.numero ?? ev.dados.codigo ?? "", veredito, texto: texto0, motor, nome: dir.diretor.nome });
    } catch (e) {
      console.error("alerta do agente (o parecer ja foi gravado; será recuperado)", e);
    }
  }
  return { setor: a.setor, veredito };
}

// ---------------------------------------------------------------- verificação determinística (sem IA)
// Quando nenhum provedor de IA responde, o evento mais importante NÃO fica sem verificação: o CFO confere o orçamento só com
// as contas das ferramentas (mesmas das telas). Só gera parecer quando há dado; senão devolve null (o evento tenta de novo).
async function parecerDeterministico(ev: Evento, setor: string, quem: { user_id: string }) {
  if (!(ev.tipo === "orcamento.criado" && setor === "financas" && ev.dados.numero)) return null;
  const ctx: Contexto = { usuario: quem.user_id, papel: setor, agente: true, setor, perguntaId: `evento:${ev.id}`, fontes: new Map(), bib: new Map(), procedimentos: new Set(), cache: new Map() };
  let o: any;
  try { o = await executarFerramenta("orcamento_do_veos", { numero: ev.dados.numero }, ctx); } catch { return null; }
  if (!o || o.erro || !Array.isArray(o.itens) || !o.itens.length) return null;
  const itens: any[] = o.itens;
  const semCusto = itens.filter((i) => i.margem_pct === undefined || i.margem_pct === null).length;
  const comMargem = itens.filter((i) => typeof i.margem_pct === "number");
  const venda = comMargem.reduce((t, i) => t + Number(i.total), 0);
  const ponderada = venda > 0 ? comMargem.reduce((t, i) => t + Number(i.total) * Number(i.margem_pct), 0) / venda : null;
  const abaixoPiso = comMargem.filter((i) => i.faixa === "NAO APROVADO").length;
  const linhas = [
    `Verificação sem IA (regras determinísticas) do orçamento ${ev.dados.numero}: ${itens.length} item(ns); ${comMargem.length} com custo cadastrado e ${semCusto} sem custo (LACUNA).`,
    ponderada === null ? "Margem total: não calculável (LACUNA: nenhum item com custo)." : `Margem ponderada dos itens com custo: ${ponderada.toFixed(1)}% (meta 35%, mínimo 30%, piso 25%).`,
    abaixoPiso ? `${abaixoPiso} item(ns) abaixo do piso de 25%.` : "Nenhum item abaixo do piso de 25%.",
    "Sem a opinião da IA (provedor indisponível): conferir a condição de pagamento e o desconto na tela do orçamento.",
  ];
  let v: Veredito = "OK";
  if (ponderada === null) v = "SEM_DADOS";
  else if (ponderada < 25) v = "CRITICO";
  else if (ponderada < 35 || abaixoPiso || semCusto) v = "ATENCAO";
  linhas.push(`VEREDITO: ${v}`);
  return { texto: linhas.join("\n"), veredito: v, fontes: [...ctx.fontes.values()].map((f) => ({ titulo: f.titulo.slice(0, 200), natureza: f.natureza.slice(0, 30) })) };
}

async function gravarDeterministico(ev: Evento, a: Assinatura, dir: { diretor: { nome: string } }, det: { texto: string; veredito: Veredito; fontes: { titulo: string; natureza: string }[] }, modo: "ativo" | "observacao") {
  const final = { veredito: det.veredito, motivos: ["gerado por regras determinísticas (provedor de IA indisponível)"], requerRevisao: false };
  const chamadas: ChamadaFerramenta[] = [{ nome: "orcamento_do_veos", situacao: "ok" }];
  const evidencia = montarEvidencia({ evento: { id: ev.id, tipo: ev.tipo, dados: ev.dados }, setor: a.setor, fontes: det.fontes, chamadas, vereditoModelo: det.veredito, final, texto: det.texto });
  const corpoBase = { evento_id: ev.id, setor_id: a.setor, veredito: det.veredito, texto: det.texto, fontes: det.fontes, motor: "regras determinísticas (sem IA)", uso: { entrada: 0, saida: 0 } };
  const gravar = (corpo: Record<string, unknown>) => servico("/rest/v1/pareceres_agentes?on_conflict=evento_id,setor_id", { method: "POST", headers: { Prefer: "resolution=ignore-duplicates,return=minimal" }, body: JSON.stringify(corpo) });
  try { await gravar({ ...corpoBase, evidencia, regra_versao: evidencia.regra_versao, modo, alerta_gerado: modo === "observacao" || !(det.veredito === "ATENCAO" || det.veredito === "CRITICO") }); } catch { await gravar(corpoBase); }
  if (modo === "ativo" && (det.veredito === "ATENCAO" || det.veredito === "CRITICO")) {
    try { await criarAlerta({ id: ev.id, setor: a.setor, tipo: ev.tipo, numero: ev.dados.numero ?? "", veredito: det.veredito, texto: det.texto, motor: "regras determinísticas (sem IA)", nome: dir.diretor.nome }); } catch (e) { console.error("alerta determinístico", e); }
  }
  return { setor: a.setor, veredito: det.veredito, sem_ia: true };
}

/** Cria o alerta do Radar para um parecer ATENCAO/CRITICO (idempotente pela chave) e marca o parecer como "alerta gerado". */
async function criarAlerta(p: { id: string; setor: string; tipo: string; numero: unknown; veredito: string; texto: string; motor: string; nome: string }) {
  const resumo = p.texto.split("\n").filter((l) => l.trim() && !/^(VEREDITO|RISCO|A[CÇ][AÃ]O|RESPONS[AÁ]VEL|PRAZO)/i.test(l.trim())).slice(0, 4).join(" ").slice(0, 600);
  await servico("/rest/v1/alertas?on_conflict=chave", {
    method: "POST", headers: { Prefer: "resolution=ignore-duplicates,return=minimal" },
    body: JSON.stringify({ chave: `agente:${p.setor}:${p.id}`, setor_id: p.setor, sentinela: "agente_ia", severidade: SEVERIDADE_DO_RADAR[p.veredito as Veredito] ?? "MEDIO", titulo: `${p.nome} (IA): ${p.tipo.replace(".", " ")} ${p.numero} · ${p.veredito}`.slice(0, 200), mensagem: resumo || "ver o parecer do agente", fonte: `Parecer do agente de IA (${p.motor}); opinião, não decisão` }),
  });
  try { await servico(`/rest/v1/pareceres_agentes?evento_id=eq.${p.id}&setor_id=eq.${p.setor}`, { method: "PATCH", headers: { Prefer: "return=minimal" }, body: JSON.stringify({ alerta_gerado: true }) }); } catch { /* coluna ainda não existe */ }
}

/** Recupera alertas de pareceres ATENCAO/CRITICO gravados cujo alerta falhou (coluna alerta_gerado = false). Sem refazer o parecer. */
export async function recuperarAlertas() {
  try {
    const ps: any[] = await servico("/rest/v1/pareceres_agentes?alerta_gerado=eq.false&veredito=in.(ATENCAO,CRITICO)&criado_em=lt." + encodeURIComponent(new Date(Date.now() - 60_000).toISOString()) + "&select=evento_id,setor_id,veredito,texto,motor,evento:eventos_negocio(tipo,dados)&limit=20");
    let feitos = 0;
    for (const p of ps) {
      const dir = diretorDoSetor(p.setor_id);
      try { await criarAlerta({ id: p.evento_id, setor: p.setor_id, tipo: p.evento?.tipo ?? "evento", numero: p.evento?.dados?.numero ?? p.evento?.dados?.codigo ?? "", veredito: p.veredito, texto: p.texto, motor: p.motor ?? "", nome: dir?.diretor.nome ?? p.setor_id }); feitos++; } catch (e) { console.error("recuperar alerta", e); }
    }
    return feitos;
  } catch { return 0; } // coluna alerta_gerado ainda não existe: nada a recuperar
}

/** Processa UM evento reservado: roda os diretores assinantes que ainda nao opinaram, UM DE CADA VEZ (o Gemini gratis
 * aceita ~15 pedidos por minuto). Antes de iniciar cada diretor mede o tempo que resta e reserva tempo para gravar o
 * resultado. Três desfechos distintos: ADIADO (acabou o tempo: continua no próximo ciclo, NÃO consome tentativa), TRANSITÓRIA
 * (provedor indisponível/limite: tenta de novo com espera progressiva) e DEFINITIVA (esgotou as tentativas). Nunca lança. */
const TEMPO_POR_DIRETOR = 50_000; // orçamento de um agente (45 s) + folga para gravar
export async function processarEvento(ev: Evento, limiteEm = Date.now() + 115_000) {
  const concluir = async (resultado: "ok" | "adiado" | "transitoria" | "falha", erro: string | null) => {
    try {
      await servico("/rest/v1/rpc/evento_agente_concluir_v2", { method: "POST", body: JSON.stringify({ p_id: ev.id, p_resultado: resultado, p_erro: erro }) });
    } catch {
      // função nova ainda não publicada no banco: usa a antiga (adiado e transitória contam como erro, como antes)
      await servico("/rest/v1/rpc/evento_agente_concluir", { method: "POST", body: JSON.stringify({ p_id: ev.id, p_erro: resultado === "ok" ? null : erro ?? resultado }) });
    }
  };
  try {
    const subs = ASSINATURAS[ev.tipo] ?? [];
    if (!subs.length) { console.error("evento sem assinatura (diagnóstico):", ev.tipo); await concluir("ok", `evento desconhecido sem assinatura: ${ev.tipo}`); return { ok: true, pareceres: [] }; }
    const [quem] = await servico(`/rest/v1/membros?papel=eq.direcao&ativo=eq.true&select=user_id,papel&order=criado_em&limit=1`);
    if (!quem) throw new Error("nenhum membro da direção para o contexto do agente");
    const feitos: any[] = await servico(`/rest/v1/pareceres_agentes?evento_id=eq.${ev.id}&select=setor_id`);
    const pendentes = subs.filter((s) => (!s.quando || s.quando(ev.dados)) && !feitos.some((f) => f.setor_id === s.setor));
    const controle: any[] = await servico("/rest/v1/agentes_controle?select=setor_id,evento_tipo,modo").catch(() => []); // sem tabela/linha = ativo
    const modoDe = (setor: string): "ativo" | "observacao" | "pausado" => (controle.find((c) => c.setor_id === setor && c.evento_tipo === ev.tipo) ?? controle.find((c) => c.setor_id === setor && c.evento_tipo === "*"))?.modo ?? "ativo";
    const pareceres: any[] = [];
    const falhas: string[] = [];
    let adiados = 0;
    for (const s of pendentes) {
      const modo = modoDe(s.setor);
      if (modo === "pausado") { console.error(`agente pausado: ${s.setor} / ${ev.tipo}`); continue; }
      if (Date.now() + TEMPO_POR_DIRETOR > limiteEm) { adiados++; continue; }
      try { pareceres.push(await agir(ev, s, quem, modo)); } catch (e) { falhas.push(`${s.setor}: ${(e as Error).message ?? "falha"}`); }
    }
    if (falhas.length) await concluir("transitoria", falhas.join(" | ").slice(0, 480));
    else if (adiados) await concluir("adiado", `${adiados} diretor(es) ficam para o próximo ciclo`);
    else await concluir("ok", null);
    return { ok: !falhas.length, pareceres, falhas, adiados };
  } catch (e) {
    const msg = (e as Error).message ?? "falha";
    console.error("agente reativo", e);
    try { await concluir("transitoria", msg); } catch { /* nada a fazer */ }
    return { ok: false, falhas: [msg] };
  }
}


// ---------------------------------------------------------------- teste com historico (backtest)
// O CFO reanalisa orcamentos ANTIGOS do Zoho (resultado ja conhecido) e comparamos o veredito dele com a faixa
// calculada pela mesma ferramenta oficial (analisar_orcamento). Nao grava parecer nem alerta; so mede acerto, tokens
// e numeros sem origem.
const ESPERADO: Record<string, string> = { VERDE: "OK", ACEITAVEL: "OK", ATENCAO: "ATENCAO", "NAO APROVADO": "CRITICO" };

export async function backtestar(numero: string) {
  const provs = provedores();
  if (!provs.length) throw new Error("sem provedor de IA configurado");
  const [quem] = await servico(`/rest/v1/membros?papel=eq.direcao&ativo=eq.true&select=user_id,papel&order=criado_em&limit=1`);
  const dir = diretorDoSetor("financas")!;
  const ctx: Contexto = { usuario: quem.user_id, papel: quem.papel, setor: "financas", perguntaId: `backtest:${numero}`, fontes: new Map(), bib: new Map(), procedimentos: new Set(), cache: new Map() };
  const verdade: any = await executarFerramenta("analisar_orcamento", { numero }, ctx);
  if (verdade?.erro) return { numero, erro: String(verdade.erro).slice(0, 200) };
  const faixaReal = verdade.conferencia_politica?.faixa ?? "NAO RESOLVIDO";
  // Gabarito DETERMINISTICO (mesma ferramenta oficial): CRITICO se a margem total fere o piso; ATENCAO se a margem total
  // esta em atencao OU algum item esta abaixo da meta/piso OU falta condicao de pagamento OU a ferramenta lista pontos
  // de atencao; OK caso contrario; SEM_DADOS se nao ha margem total calculavel.
  const itensRuins = (verdade.itens ?? []).filter((i: any) => i.faixa === "ATENCAO" || i.faixa === "NAO APROVADO").length;
  const semCondicao = !verdade.orcamento?.tem_condicao_de_pagamento;
  const pontos = (verdade.pontos_de_atencao ?? []).length;
  let esperado = ESPERADO[faixaReal] ?? "SEM_DADOS";
  if (esperado === "OK" && (itensRuins > 0 || semCondicao || pontos > 0)) esperado = "ATENCAO";
  const sistema = montarSistema({ diretor: dir.diretor, setorNome: dir.setorNome, hoje: hojeBR(), quem: "teste de qualidade com histórico", gratuito: provs.some((p) => p.gratuito), procedimentos: procedimentosDoSetor("financas"), execucao: false });
  const pergunta = `ACONTECIMENTO (reanálise de um orçamento antigo do Zoho, para teste): confira o orçamento ${numero}. Como CFO, chame analisar_orcamento com o número e dê o parecer pela Política V1: margem total e faixa, itens sem custo (LACUNA), desconto, condição de pagamento e pontos de atenção.\n\n${FORMATO}`;
  const resultados: unknown[] = [];
  const coletados: { nome: string; args: unknown; texto: string }[] = [];
  const t0 = Date.now();
  const r = await responderComFallback(provs, {
    sistema, pergunta, ferramentas: ferramentasDoSetor("financas"), maxPassos: 6, prazo: t0 + 30_000, limite: t0 + 45_000,
    executar: async (c) => { const out = await executarFerramenta(c.nome, c.args, ctx); resultados.push(out); coletados.push({ nome: c.nome, args: c.args, texto: JSON.stringify(out).slice(0, 6000) }); return out; },
    dadosLevantados: () => coletados.map((x) => `- ${x.nome}(${JSON.stringify(x.args)}) → ${x.texto}`).join("\n").slice(0, 24_000),
  });
  for (const t of r.tentativas) {
    try { await servico("/rest/v1/ia_execucoes", { method: "POST", body: JSON.stringify({ pergunta_id: null, setor_id: "financas", provedor: t.provedor, modelo: t.modelo, ok: t.ok, passos: t.passos, uso: t.uso, ms: t.ms, erro: t.erro ?? null, origem: "backtest", evento_id: null }) }); } catch { /* medicao e opcional */ }
  }
  if (!r.ok) return { numero, faixa_real: faixaReal, esperado, erro: r.tentativas.map((t) => `${t.provedor}/${t.modelo}: ${t.erro}`).join(" | ").slice(0, 300) };
  const texto = limparMarkdown(r.resultado.texto);
  const conhecidos = numerosDe(resultados);
  const veredito = coletados.length === 0 ? "SEM_DADOS" : lerVeredito(texto);
  return {
    numero, total: verdade.orcamento?.total ?? null, margem_pct: verdade.conferencia_politica?.mc_politica_pct ?? null, faixa_real: faixaReal, itens_ruins: itensRuins, sem_condicao: semCondicao, pontos_de_atencao: pontos, esperado, veredito, acertou: veredito === esperado,
    chamou_ferramenta: coletados.length > 0, numeros_sem_origem: conferirValores(texto, conhecidos).length, tokens: r.resultado.uso.entrada + r.resultado.uso.saida,
    motor: `${r.provedor.id}/${r.resultado.modelo}`, texto: texto.slice(0, 1200),
  };
}

/** Candidatos para o teste: orcamentos do Zoho em varias situacoes (aceitos, recusados, enviados). */
export async function candidatosBacktest(n = 12) {
  const [quem] = await servico(`/rest/v1/membros?papel=eq.direcao&ativo=eq.true&select=user_id,papel&order=criado_em&limit=1`);
  const ctx: Contexto = { usuario: quem.user_id, papel: quem.papel, setor: "financas", perguntaId: "backtest:lista", fontes: new Map(), bib: new Map(), procedimentos: new Set(), cache: new Map() };
  const lista: any[] = [];
  for (const situacao of ["accepted", "declined", "sent"]) {
    const r: any = await executarFerramenta("buscar_orcamentos", { situacao, limite: 30 }, ctx);
    for (const o of (r.orcamentos ?? []).slice(0, Math.ceil(n / 3) + 2)) lista.push({ numero: o.numero, situacao: o.situacao, total: o.total });
  }
  return lista.slice(0, n + 4);
}
