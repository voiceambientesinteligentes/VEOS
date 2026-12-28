// MOTOR DE RACIOCINIO DOS DIRETORES. Fluxo de uma pergunta da fila:
//   1. reserva a pergunta (um processamento por vez; expira em 4 min se a funcao cair);
//   2. consulta precedentes na Biblioteca ANTES de pensar (registrado, como exige a governanca);
//   3. junta a conversa recente da pessoa (de qualquer setor) com o que ja foi FEITO nela, para "e a outra?",
//      "onde foi parar?" e "desfaz" funcionarem;
//   4. roda os provedores na ordem (Gemini, Mistral, OpenRouter, Groq, NVIDIA, OpenAI: os que tiverem chave). Pergunta de
//      pessoa comeca pelo modelo mais forte. O modelo recebe so as ferramentas do assunto (assuntos.ts) e pede outras;
//   5. antes de gravar, as travas (travas.ts) recusam data, hora ou valor que ninguem disse;
//   6. limpa o Markdown, confere os valores em reais contra os resultados das ferramentas e
//      acrescenta o aviso do que nao foi conferido; texto que diz "FEITO"/"criada demanda" sem nenhuma acao executada
//      ganha o aviso "nada foi executado" e codigo so de zeros (DEM-00000) sai do texto;
//   7. confere se o que ele pediu SAIU (../pedidos.ts): se nao, o VEOS abre o pedido ao Claude Code, manda o e-mail e a resposta
//      diz isso, sem depender de o modelo lembrar;
//   8. grava a resposta (rotulada "IA · opiniao, nao decisao") com fontes e procedimento, e a trilha
//      completa em ia_execucoes. Sem provedor ou com falha, a pergunta volta para a fila do Claude Code.
// deno-lint-ignore-file no-explicit-any
import { servico } from "../banco.ts";
import { licoesDoSetor } from "./licoes.ts";
import { minimizar, minimizarTexto } from "./minimizar.ts";
import { apenasGratuitos, type Chamada, type DefFerramenta, descansar, ordenarModelos, type Provedor, responderComFallback } from "./provedores.ts";
import { afirmaQueFez, conferirFeito, conferirValores, levantamentoPrevio, limparMarkdown, montarSistema, numerosDe, pedeSoUma, perguntaDeDados, REFAZER_COM_FERRAMENTA, REFAZER_EXECUTANDO, REFAZER_SEM_AFIRMAR, REGRAS_EMAIL, REGRAS_EXECUCAO, rodapeConferencia, termosDaPergunta } from "./texto.ts";
import { assuntosDaMensagem, doAssunto, ESCREVE, escolherFerramentas, FAZER_NO_VEOS, normalizar, OUTRAS } from "./assuntos.ts";
import { travaDeInvencao } from "./travas.ts";
import { ondeVer } from "./feitos.ts";
import { type Contexto, diretorDoSetor, executarFerramenta, ferramentasDoSetor, procedimentosDoSetor } from "./ferramentas.ts";
import { ehAcao, executarAcao, ferramentasDeAcao, membroDoPedido } from "./acoes_ia.ts";
import { pedidoDeAcao } from "../dominio/comandos.js";
import { enviarAviso, retornoDaResposta } from "../pedidos.ts";

// levantamento previo que so serve para analise: quem pede para FAZER nao precisa dele
const SO_ANALISE = new Set(["caixa_e_contas", "previsao_de_caixa", "fluxo_13_semanas", "funil_comercial", "metas_comerciais", "diagnostico_dos_orcamentos", "base_comercial"]);
// leituras de onde uma data ou um valor pode ter vindo (e-mail, registro, ficha): as travas aceitam o que apareceu nelas
const LIDOS = new Set(["emails_recebidos", "ler_conversa_email", "contas_no_email", "correio_tecnologia", "registros", "tudo_sobre", "funil", "clientes", "contas_a_pagar", "demandas", "ler_pagina", "orcamento_do_veos", "analisar_orcamento", "contratos_de_suporte", "agenda", "emails_dos_clientes", "o_que_foi_feito"]);
// assuntos em que a resposta pode preparar e-mail (as regras do e-mail entram junto)
const COM_EMAIL = new Set(["emails", "prospeccao", "funil"]);

const lista = (v: string | undefined, padrao: string) => (v || padrao).split(",").map((x) => x.trim()).filter(Boolean);

// Provedores conhecidos. Todos menos o Gemini falam o formato da OpenAI (muda o endereco). Cada um so
// entra se a chave estiver nos segredos do Supabase; os modelos podem ser trocados por <ID>_MODELOS.
const CATALOGO_IA: { id: string; nome: string; tipo: "gemini" | "compat"; base?: string; chave: string; modelos: string; gratuito: boolean; nota: string }[] = [
  { id: "gemini", nome: "Gemini (Google AI Studio)", tipo: "gemini", chave: "GEMINI_API_KEY", modelos: "gemini-3.8-flash,gemini-3.7-flash,gemini-3.6-flash,gemini-3.5-flash,gemini-3.5-flash-lite", gratuito: true, nota: "nível gratuito: o Google pode usar o conteúdo para melhorar os produtos dele" },
  { id: "mistral", nome: "Mistral (La Plateforme)", tipo: "compat", base: "https://api.mistral.ai/v1", chave: "MISTRAL_API_KEY", modelos: "ministral-14b-2512,ministral-8b-2512", gratuito: true, nota: "plano gratuito sem cartão (só os modelos Ministral; Medium/Small/Large pedem plano pago); uso para treino desligado em Admin → Privacidade (07/10/2026)" },
  { id: "openrouter", nome: "OpenRouter (modelos :free)", tipo: "compat", base: "https://openrouter.ai/api/v1", chave: "OPENROUTER_API_KEY", modelos: "", gratuito: true, nota: "só modelos :free (o VEOS ignora os pagos sem OPENROUTER_PAGO=sim); sem créditos comprados, modelo pago é recusado (402); provedores podem registrar o conteúdo; 50 chamadas por dia" },
  { id: "groq", nome: "Groq", tipo: "compat", base: "https://api.groq.com/openai/v1", chave: "GROQ_API_KEY", modelos: "openai/gpt-oss-120b", gratuito: true, nota: "rápido, mas o limite de tokens por minuto do gratuito é pequeno para perguntas grandes" },
  { id: "nvidia", nome: "NVIDIA NIM", tipo: "compat", base: "https://integrate.api.nvidia.com/v1", chave: "NVIDIA_API_KEY", modelos: "", gratuito: true, nota: "programa de desenvolvedor: confira os termos de uso" },
  { id: "openai", nome: "OpenAI (API paga à parte do ChatGPT)", tipo: "compat", base: "https://api.openai.com/v1", chave: "OPENAI_API_KEY", modelos: "gpt-5-mini", gratuito: false, nota: "cobrança por uso (BIB-0092)" },
];

/**
 * Provedores configurados nos segredos do Supabase (sem expor chaves). Ordem: IA_ORDEM. uso "pessoa" = alguem esperando a
 * resposta (modelos mais fortes primeiro); "evento" = trabalho de fundo (o leve primeiro, para nao gastar a cota das conversas).
 */
export function provedores(uso: "pessoa" | "evento" = "evento"): Provedor[] {
  const env = (k: string) => Deno.env.get(k) ?? "";
  const todos: Record<string, Provedor | null> = {};
  for (const c of CATALOGO_IA) {
    const chave = env(c.chave);
    const pago = env(`${c.id.toUpperCase()}_PAGO`) === "sim";
    const configurados = lista(env(`${c.id.toUpperCase()}_MODELOS`), c.modelos);
    // Sem decisao de pagar (OPENROUTER_PAGO=sim), modelo pago configurado por engano nao entra.
    const modelos = c.id === "openrouter" && !pago ? apenasGratuitos(configurados) : c.tipo === "gemini" ? ordenarModelos(configurados, uso) : configurados;
    todos[c.id] = chave && modelos.length ? { id: c.id, tipo: c.tipo, base: c.base, rotulo: `${c.nome.replace(/ \(.*\)$/, "")}${c.gratuito && !pago ? " (gratuito)" : ""}`, modelos, chave, gratuito: c.gratuito && !pago } : null;
  }
  // DECISÃO DELEGADA (Fernando, 22/12/2026): só provedores GRATUITOS, seja qual for a função. Provedor pago ou modelo pago fica
  // desligado mesmo que exista chave nos segredos; só volta quando o Fernando decidir pagar (e este filtro for retirado).
  return lista(env("IA_ORDEM"), CATALOGO_IA.map((c) => c.id).join(",")).map((id) => todos[id]).filter((x): x is Provedor => Boolean(x) && (x as Provedor).gratuito);
}

export function situacaoMotores() {
  const ativos = provedores("pessoa");
  const env = (k: string) => Deno.env.get(k) ?? "";
  return {
    motores: [
      ...CATALOGO_IA.map((c) => {
        const a = ativos.find((p) => p.id === c.id);
        return { id: c.id, nome: c.nome, ativo: Boolean(a), gratuito: a?.gratuito ?? c.gratuito, modelos: a?.modelos ?? [], nota: c.nota, falta: a ? null : env(c.chave) ? `${c.id.toUpperCase()}_MODELOS` : c.chave };
      }),
      { id: "claude-code", nome: "Claude Code (assinatura do fundador, pela fila)", ativo: true, gratuito: true, modelos: [], nota: "responde quando o Fernando pede no VS Code", falta: null },
    ],
    ordem: ativos.map((p) => p.id),
    algum_no_servidor: ativos.length > 0,
    dados_ao_provedor_gratuito: ativos.some((p) => p.gratuito) ? "Nos níveis gratuitos o provedor pode usar o conteúdo enviado (Gemini e modelos :free do OpenRouter; na Mistral o uso para treino foi desligado em 07/10/2026). O VEOS manda clientes só pelo código (sem nome, e-mail, telefone ou endereço), mas números, itens e políticas da VOICE vão no contexto." : null,
  };
}

const SP = { timeZone: "America/Sao_Paulo" };
const agoraBR = () => new Date().toLocaleString("pt-BR", { ...SP, weekday: "long", day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" });
const hojeISO = () => new Date().toLocaleDateString("en-CA", SP);

/** Fontes das acoes (paginas lidas, pesquisa, cadastros) para aparecerem embaixo da resposta. */
function fonteDaAcao(ctx: Contexto, nome: string, args: any, out: any) {
  if (!out || out.erro) return;
  if (nome === "pesquisar_web") ctx.fontes.set(`web:${args?.consulta}`, { titulo: `Pesquisa na web (${out.provedor ?? "web"}): ${String(args?.consulta ?? "").slice(0, 120)}`, natureza: "pesquisa web", url: null });
  else if (nome === "ler_pagina" && out.url) ctx.fontes.set(out.url, { titulo: String(out.titulo || out.url).slice(0, 200), natureza: "página web", url: out.url });
  else if (nome === "encontrar_contatos") for (const e of (out.encontrados ?? []).slice(0, 8)) ctx.fontes.set(e.fonte ?? e.site, { titulo: `${e.nome} (site da empresa)`.slice(0, 200), natureza: "página web", url: e.fonte ?? e.site ?? null });
  else if (ESCREVE.test(nome)) ctx.fontes.set(`acao:${nome}`, { titulo: "Ações feitas no VEOS nesta resposta (histórico de cada registro)", natureza: "ação", url: null });
}

/** Resumo automatico do que foi feito (quando o modelo nao escreveu o final). */
function resumoDasAcoes(coletados: { nome: string; args: unknown; texto: string }[]) {
  const linhas: string[] = [];
  for (const x of coletados) {
    if (!ESCREVE.test(x.nome) && x.nome !== "encontrar_contatos") continue;
    let o: any = {};
    try { o = JSON.parse(x.texto); } catch { /* texto cortado */ }
    const a: any = x.args ?? {};
    if (o?.erro) linhas.push(`• ${x.nome.replace(/_/g, " ")}: não feito (${String(o.erro).slice(0, 140)})`);
    else if (x.nome === "preparar_email") linhas.push(`• E-mail preparado para ${o.para ?? a.para ?? "destinatário a definir"}: ${o.assunto ?? a.assunto ?? ""}`);
    else if (x.nome === "encontrar_contatos") linhas.push(`• Pesquisa de contatos "${a.busca ?? ""}": ${(o.encontrados ?? []).length} empresa(s) com e-mail`);
    else linhas.push(`• ${x.nome.replace(/_/g, " ")}: feito${a.titulo ?? a.descricao ?? a.nome ? ` (${String(a.titulo ?? a.descricao ?? a.nome).slice(0, 80)})` : ""}`);
  }
  return `Isto foi feito no VEOS:\n${linhas.join("\n") || "• nada"}${coletados.some((x) => x.nome === "preparar_email" && !x.texto.includes('"erro"')) ? "\nOs e-mails preparados aparecem abaixo com o botão Enviar." : ""}`;
}

type Turno = { id: string; setor_id: string; pergunta: string; criada_em: string; resposta: string; feitos: string[] };
/**
 * As ultimas trocas da PESSOA: a conversa aberta (ate 3 dias) + o que ela falou com qualquer diretor nas ultimas 12 horas.
 * Cada troca traz o que foi gravado no VEOS nela, com o id, para a mensagem nova saber onde foi parar e poder desfazer.
 */
async function conversaRecente(perguntaId: string): Promise<{ turnos: Turno[]; criada: number }> {
  const [p] = await servico(`/rest/v1/perguntas_diretores?id=eq.${perguntaId}&select=autor,conversa_id,criada_em`);
  if (!p) return { turnos: [], criada: Date.now() };
  const criada = Date.parse(p.criada_em), ha = (h: number) => encodeURIComponent(new Date(criada - h * 36e5).toISOString());
  const resto = `&criada_em=lt.${encodeURIComponent(p.criada_em)}&estado=eq.respondida&select=id,setor_id,pergunta,criada_em,respostas:respostas_diretores(resposta,id),execucoes:ia_execucoes(passos)&order=criada_em.desc&limit=6`;
  const [mesma, outras] = await Promise.all([
    p.conversa_id ? servico(`/rest/v1/perguntas_diretores?or=(id.eq.${p.conversa_id},conversa_id.eq.${p.conversa_id})&criada_em=gte.${ha(72)}${resto}`) : [],
    servico(`/rest/v1/perguntas_diretores?autor=eq.${p.autor}&criada_em=gte.${ha(12)}${resto}`),
  ]);
  const por = new Map<string, any>([...mesma, ...outras].map((x: any) => [x.id, x]));
  const turnos = [...por.values()].sort((a, b) => String(a.criada_em).localeCompare(String(b.criada_em))).slice(-7).map((x: any): Turno => ({
    id: x.id, setor_id: x.setor_id, criada_em: x.criada_em, pergunta: String(x.pergunta),
    resposta: String((x.respostas ?? []).sort((a: any, b: any) => b.id - a.id)[0]?.resposta ?? "(sem resposta)").replace(/\n\nConferência automática do VEOS:[\s\S]*$/, "").replace(/^(ATENÇÃO \(conferência do VEOS\):[^\n]*\n\n)+/, ""),
    feitos: (x.execucoes ?? []).flatMap((e: any) => e.passos ?? []).filter((s: any) => s?.ok && ESCREVE.test(String(s.ferramenta)))
      .map((s: any) => `${s.ferramenta} ${JSON.stringify(minimizar(s.argumentos ?? {})).slice(0, 260)}${s.resultado ? ` → ${s.resultado.codigo ?? ""} id ${s.resultado.id ?? "?"}` : ""}${ondeVer(s.ferramenta, s.argumentos) ? ` (está em ${ondeVer(s.ferramenta, s.argumentos)})` : ""}`),
  }));
  return { turnos, criada };
}

const OFERECEU = /\?|\bposso\b|quer que|se quiser|pode fazer|preparei|preparado/i;
const CONCORDA = /\b(sim|pode|faca|faz|isso|ok|segue|continue|manda|cadastra|prepara|confirmo|certo|claro)\b/;

/** Processa uma pergunta pendente. Nunca lanca: falha volta a pergunta para a fila com o motivo. */
export async function responderPergunta(perguntaId: string) {
  const provs = provedores("pessoa");
  if (!provs.length) return { ok: false, motivo: "sem provedor configurado" };
  let reservada: any = null;
  try {
    reservada = await servico("/rest/v1/rpc/pergunta_ia_reservar", { method: "POST", body: JSON.stringify({ p_id: perguntaId }) });
  } catch (e) {
    console.error("reserva da pergunta", e);
  }
  if (!reservada) return { ok: false, motivo: "pergunta não está pendente ou já está sendo analisada" };
  const t0 = Date.now();
  try {
    const [autor] = await servico(`/rest/v1/membros?user_id=eq.${reservada.autor}&select=user_id,nome,papel`);
    const dir = diretorDoSetor(reservada.setor_id);
    if (!dir) throw new Error(`setor sem diretor: ${reservada.setor_id}`);
    const ctx: Contexto = { usuario: reservada.autor, papel: autor?.papel ?? "sem_papel", setor: reservada.setor_id, perguntaId, fontes: new Map(), bib: new Map(), procedimentos: new Set(), cache: new Map() };
    const texto = String(reservada.pergunta);

    // Governanca: precedentes ANTES de pensar (consulta registrada na Biblioteca).
    const termos = termosDaPergunta(texto) || reservada.setor_id;
    const [precedentes, conversa, membro, licoes, recentesIA] = await Promise.all([
      executarFerramenta("consultar_precedentes", { termos }, ctx).catch((e) => { console.error("precedentes", e); return { considerados: [] }; }) as Promise<any>,
      conversaRecente(perguntaId).catch((e) => { console.error("historico da conversa", e); return { turnos: [] as Turno[], criada: Date.now() }; }),
      membroDoPedido(reservada.autor).catch(() => null),
      licoesDoSetor(ctx.setor),
      servico("/rest/v1/ia_execucoes?select=modelo,ok,em&order=id.desc&limit=40").catch(() => []) as Promise<{ modelo: string | null; ok: boolean; em: string }[]>,
    ]);
    // quem falhou nos ultimos minutos (lotado, sem cota) vai para o fim da fila desta mensagem
    const fila = provs.map((p) => ({ ...p, modelos: descansar(p.modelos, recentesIA) }));
    const resumoPrec = (precedentes.considerados ?? []).slice(0, 15).map((c: any) => `- ${c.codigo} (${c.tipo}, ${c.estado}${c.vale_como_regra ? ", VALE como regra" : ""}): ${c.titulo}`).join("\n") || "- nenhum precedente encontrado com esses termos";

    const gratuito = provs.some((p) => p.gratuito);
    // conversa: as trocas anteriores (da mais antiga a mais recente) entram antes da pergunta nova, com o que foi gravado
    const { turnos, criada } = conversa;
    const historico = turnos.map((x, i) => `${gratuito ? "Pessoa" : autor?.nome ?? "Pessoa"} (${new Date(x.criada_em).toLocaleString("pt-BR", { ...SP, day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" })}): ${minimizarTexto(x.pergunta)}\nVocê: ${x.resposta.slice(0, i === turnos.length - 1 ? 1800 : 700)}${x.feitos.length ? `\nFeito no VEOS: ${x.feitos.slice(0, 6).join(" | ")}` : ""}`).join("\n\n");
    const recentes = turnos.filter((x) => criada - Date.parse(x.criada_em) < 60 * 60_000);
    const ultimo = recentes.at(-1);
    // o que a PESSOA disse nesta conversa: so daqui (ou do que for lido agora) podem sair data e valor de uma gravacao
    const falas = [...recentes.slice(-2).map((x) => x.pergunta), texto].join("\n");

    // FAZER: a mensagem pede uma acao ("ache", "cadastre", "lança"...) ou concorda com o que foi oferecido ("pode fazer").
    // Numa pergunta comum o modelo ainda pode passar a fazer, pela ferramenta fazer_no_veos.
    const pediu = pedidoDeAcao(texto);
    const concordou = !pediu && texto.trim().split(/\s+/).length <= 10 && CONCORDA.test(normalizar(texto)) && Boolean(ultimo) && OFERECEU.test(ultimo!.resposta.slice(-400));
    const estado = { fazer: pediu || concordou };

    // FERRAMENTAS: as que a pessoa tem, em qualquer setor (o dono tem todas); o modelo comeca com as do assunto
    const deDados = new Map<string, DefFerramenta>([...ferramentasDoSetor(ctx.setor), ...(ctx.papel === "direcao" ? ferramentasDoSetor("direcao") : [])].map((f) => [f.nome, f]));
    const todas = new Map<string, DefFerramenta>([...ferramentasDeAcao(ctx.setor, ctx.papel).map((f) => [f.nome, f] as const), ...deDados]);
    const disponiveis = () => new Set([...todas.keys()].filter((n) => estado.fazer || !ESCREVE.test(n)));
    const assuntos = assuntosDaMensagem(texto, ctx.setor, ultimo?.pergunta);
    const previstas = levantamentoPrevio(texto, [...deDados.keys()], estado.fazer ? 2 : 3).filter((p) => !estado.fazer || !SO_ANALISE.has(p.nome));
    const ativas = new Set(escolherFerramentas({ assuntos, fazer: estado.fazer, disponiveis: disponiveis(), previstas: previstas.map((p) => p.nome) }));
    const ferramentas = () => [...ativas].map((n) => todas.get(n)).filter((f): f is DefFerramenta => Boolean(f)).concat(estado.fazer ? [OUTRAS] : [FAZER_NO_VEOS, OUTRAS]);
    /** outras_ferramentas e fazer_no_veos: aumentam o conjunto na proxima rodada. */
    const abrir = (c: Chamada) => {
      const id = String(c.args?.assunto ?? ""), comecou = c.nome === FAZER_NO_VEOS.nome && !estado.fazer;
      if (comecou) { estado.fazer = true; for (const n of escolherFerramentas({ assuntos: [], fazer: true, disponiveis: disponiveis() })) ativas.add(n); }
      const novas = doAssunto(id, disponiveis()).filter((n) => !ativas.has(n));
      for (const n of novas) ativas.add(n);
      return { liberadas: novas, ...(comecou ? { regras: `${REGRAS_EXECUCAO}${COM_EMAIL.has(id) ? `\n\n${REGRAS_EMAIL}` : ""}` } : COM_EMAIL.has(id) && estado.fazer ? { regras: REGRAS_EMAIL } : {}), agora: "use as ferramentas liberadas" };
    };

    const metodo = assuntos.includes("metodo");
    const sistema = montarSistema({ diretor: dir.diretor, setorNome: dir.setorNome, hoje: agoraBR(), quem: gratuito ? `membro (papel: ${ctx.papel})` : `${autor?.nome ?? "membro"} (papel: ${ctx.papel})`, gratuito, procedimentos: metodo ? procedimentosDoSetor(ctx.setor) : [], execucao: estado.fazer, email: assuntos.some((a) => COM_EMAIL.has(a)) }) + licoes;
    const pergunta = `${historico ? `CONVERSA ATÉ AQUI (continue a mesma conversa: responda à mensagem nova considerando o que já foi dito; não repita o que já explicou; se a mensagem for curta, como "e isso?" ou "detalhe o item 2", ela se refere ao que veio antes; se o assunto for outro, ignore o que não serve):\n${historico}\n\n` : ""}${historico ? "MENSAGEM NOVA" : estado.fazer ? "PEDIDO" : "PERGUNTA"} (feita no VEOS em ${new Date(reservada.criada_em).toLocaleString("pt-BR", SP)}${reservada.contexto ? `; referência: ${reservada.contexto}` : ""}):\n${texto}\n\nPRECEDENTES JÁ CONSULTADOS (termos: ${termos}):\n${resumoPrec}\n\n${estado.fazer
      ? "LEMBRE: faça o pedido com as ferramentas (procure antes de criar; e-mail = preparar_email, a pessoa confirma o envio). Data, hora, valor e contato só os que ele disse ou que você leu agora: se faltar, pergunte só isso. Responda curto: exatamente o que ficou gravado, sem títulos."
      : "LEMBRE: número (percentual, valor, quantidade) só se vier de uma ferramenta chamada nesta resposta ou da conversa acima; para falar de vendas, funil, clientes, agenda ou contas, CHAME a ferramenta antes. Se ele pediu para fazer algo, chame fazer_no_veos e faça agora. Responda curto e direto."}${pedeSoUma(texto) ? " Ele pediu UM item só: responda com esse item e mais nada, sem lista e sem \"além disso\"." : ""}`;

    const resultados: unknown[] = [precedentes];
    const coletados: { nome: string; args: unknown; texto: string; falhou?: boolean }[] = [];
    const feitas = new Map<string, unknown>(); // o que ja foi gravado nesta resposta: outro modelo que assuma nao repete
    let chamadas = 0;
    const executar = async (c: Chamada) => {
      chamadas++;
      if (c.nome === OUTRAS.nome || c.nome === FAZER_NO_VEOS.nome) return abrir(c);
      if (!todas.has(c.nome)) return { erro: `ferramenta inexistente: ${c.nome}. Use outras_ferramentas com o assunto.` };
      const grava = ESCREVE.test(c.nome), args = c.args ?? {};
      if (grava && !estado.fazer) return { erro: "para gravar, chame antes fazer_no_veos com o assunto" };
      const chave = grava ? `${c.nome}|${normalizar(JSON.stringify(args))}` : "";
      if (grava && feitas.has(chave)) return { ...(feitas.get(chave) as object), repetido: true, aviso: "isto já foi feito nesta mesma resposta: não repita" };
      const trava = grava ? travaDeInvencao(c.nome, args, { falas, lido: coletados.filter((x) => LIDOS.has(x.nome)).map((x) => x.texto).join("\n"), hoje: hojeISO() }) : null;
      const acao = !deDados.has(c.nome) && ehAcao(c.nome);
      const out = (trava ? { erro: trava } : minimizar(acao ? await executarAcao(c.nome, args, { membro, perguntaId }) : await executarFerramenta(c.nome, args, ctx))) as any;
      if (acao) fonteDaAcao(ctx, c.nome, args, out);
      resultados.push(out);
      const falhou = Boolean(out?.erro);
      coletados.push({ nome: c.nome, args, texto: JSON.stringify(out).slice(0, 6000), falhou });
      if (grava && !falhou) feitas.set(chave, out);
      // acao que devolveu {erro} nao foi feita: o passo fica ok:false na trilha (o modelo recebe o mesmo {erro})
      if (falhou && acao) throw new Error(String(out.erro).slice(0, 300));
      return out;
    };
    // tempo da funcao no plano gratuito: 150 s no total (ferramentas ate ~80-95 s; resposta final ate ~125 s)
    const rodar = (perg: string, prazo: number, limite: number) => responderComFallback(fila, {
      sistema, pergunta: perg, ferramentas, executar, pensar: metodo ? "medium" : "low",
      maxPassos: estado.fazer ? 10 : 8, prazo, limite, pressa: metodo ? { chamada: 30_000, reserva: 14_000 } : { chamada: 18_000, reserva: 7_000 },
      dadosLevantados: () => {
        const vistos = new Set<string>();
        const unicos = coletados.filter((x) => { const k = `${x.nome}:${JSON.stringify(x.args)}`; if (vistos.has(k)) return false; vistos.add(k); return true; });
        return unicos.map((x) => `- ${ESCREVE.test(x.nome) && !x.falhou ? "JÁ GRAVADO NO VEOS, NÃO REPITA: " : ""}${x.nome}(${JSON.stringify(x.args)}) → ${x.texto}`).join("\n").slice(0, 24_000);
      },
    });
    // LEVANTAMENTO PREVIO: os dados do assunto ja entram no pedido (o modelo interpreta em vez de procurar)
    let previo = "";
    try {
      const obtidos = await Promise.all(previstas.map(async (a) => {
        try {
          const out = await Promise.race([executarFerramenta(a.nome, a.args, ctx), new Promise((_, rej) => setTimeout(() => rej(new Error("demorou")), 15_000))]);
          return { a, out };
        } catch (e) {
          console.error("levantamento previo", a.nome, e);
          return null;
        }
      }));
      const linhas: string[] = [];
      for (const f of obtidos) {
        if (!f || (f.out as any)?.erro) continue;
        resultados.push(f.out);
        const t = JSON.stringify(f.out).slice(0, 6000);
        coletados.push({ nome: f.a.nome, args: f.a.args, texto: t });
        linhas.push(`- ${f.a.nome} → ${t}`);
      }
      if (linhas.length) previo = `\n\nDADOS DO VEOS JÁ LEVANTADOS AGORA (resultado real das ferramentas; use-os como base e chame outras ferramentas só para o que faltar; não cite valor que não esteja aqui ou em outra ferramenta):\n${linhas.join("\n")}`;
    } catch (e) {
      console.error("levantamento previo", e);
    }
    const perguntaComDados = pergunta + previo;
    let r = await rodar(perguntaComDados, t0 + (estado.fazer ? 95_000 : 80_000), t0 + 125_000);
    const gravou = () => coletados.some((x) => ESCREVE.test(x.nome) && !x.falhou);
    const contatos = () => coletados.some((x) => x.nome === "encontrar_contatos" && !x.falhou);
    const seguindo = (r2: typeof r) => ({ ...r2, tentativas: [...r.tentativas, ...r2.tentativas] }) as typeof r;
    const anotar = (r2: typeof r) => { r.tentativas.push(...r2.tentativas); };
    // pergunta de dados respondida sem nenhuma ferramenta: refaz UMA vez exigindo a consulta (se ainda houver tempo)
    if (!estado.fazer && r.ok && !coletados.length && !chamadas && !turnos.length && perguntaDeDados(texto) && Date.now() - t0 < 50_000) {
      const r2 = await rodar(perguntaComDados + REFAZER_COM_FERRAMENTA, Date.now() + 40_000, t0 + 140_000);
      if (r2.ok && coletados.length > 0) r = seguindo(r2); else anotar(r2);
    }
    // pedido em que o modelo so descreveu (nao chamou nada e nao perguntou o que falta): refaz UMA vez mandando fazer
    if (pediu && r.ok && !chamadas && !/\?/.test(r.resultado.texto) && Date.now() - t0 < 60_000) {
      const r2 = await rodar(perguntaComDados + REFAZER_EXECUTANDO, Date.now() + 50_000, t0 + 140_000);
      if (r2.ok && chamadas) r = seguindo(r2); else anotar(r2);
    }
    // disse que fez sem ter gravado nada: refaz UMA vez (ou faz agora, ou para de afirmar)
    if (r.ok && !gravou() && !contatos() && afirmaQueFez(r.resultado.texto) && Date.now() - t0 < 70_000) {
      const r2 = await rodar(perguntaComDados + REFAZER_SEM_AFIRMAR, Date.now() + 45_000, t0 + 140_000);
      if (r2.ok) r = seguindo(r2); else anotar(r2);
    }

    // o que se pode citar: resultados das ferramentas, o que foi gravado agora, a pergunta, a conversa e os precedentes
    const conhecidos = () => {
      const c = numerosDe(resultados);
      for (const x of coletados) if (!x.falhou) numerosDe(x.args, c);
      return [texto, falas, historico, resumoPrec].reduce((acc, t) => numerosDe(t, acc), c);
    };
    // CONFERENCIA ATIVA: se a resposta traz 2+ valores sem origem, refaz UMA vez mandando corrigir (se ainda houver tempo)
    if (!gravou() && r.ok && Date.now() - t0 < 70_000) {
      const ruins = conferirValores(limparMarkdown(r.resultado.texto), conhecidos());
      if (ruins.length >= 2) {
        const r3 = await rodar(`${perguntaComDados}\n\nCORREÇÃO OBRIGATÓRIA: na resposta anterior estes valores NÃO vieram de nenhuma ferramenta nem dos dados acima: ${ruins.slice(0, 8).join(", ")}. Refaça a resposta usando SOMENTE valores presentes nos dados levantados; onde não houver dado, diga em palavras simples o que falta em vez de inventar.`, Date.now() + 40_000, t0 + 140_000);
        if (r3.ok && conferirValores(limparMarkdown(r3.resultado.texto), conhecidos()).length < ruins.length) r = seguindo(r3); else anotar(r3);
      }
    }

    // trilha de cada tentativa (inclusive as que falharam)
    for (const t of r.tentativas) {
      try {
        await servico("/rest/v1/ia_execucoes", { method: "POST", body: JSON.stringify({ pergunta_id: perguntaId, setor_id: ctx.setor, provedor: t.provedor, modelo: t.modelo, ok: t.ok, passos: t.passos, uso: t.uso, ms: t.ms, erro: t.erro ?? null }) });
      } catch (e) {
        console.error("trilha da IA", e);
      }
    }
    // ja gravou coisas mas o modelo nao escreveu o fim: responde com o resumo do que foi feito (nao volta para a fila,
    // para nao repetir as acoes numa nova tentativa)
    if (!r.ok && (gravou() || contatos())) {
      r = { ok: true, provedor: { id: "veos", rotulo: "VEOS (resumo automático)", modelos: [], chave: "", gratuito: true }, resultado: { texto: resumoDasAcoes(coletados), modelo: "resumo das ações", passos: [], uso: { entrada: 0, saida: 0 } }, tentativas: r.tentativas } as any;
    }
    if (!r.ok) {
      const motivo = r.tentativas.map((t) => `${t.provedor}/${t.modelo}: ${t.erro}`).join(" | ").slice(0, 480) || "nenhum provedor respondeu";
      await servico("/rest/v1/rpc/pergunta_ia_liberar", { method: "POST", body: JSON.stringify({ p_id: perguntaId, p_erro: motivo }) });
      return { ok: false, motivo };
    }

    // ids longos (uuid) nao ajudam quem le; somem do texto (ficam no historico de cada registro)
    const texto0 = limparMarkdown(r.resultado.texto).replace(/\s*\((?:ID|id|Id)s?:?\s*[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\)/g, "").replace(/\b(?:ID|id|Id):?\s*[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\b,?\s*/g, "");
    const sabidos = conhecidos();
    // respondeu sem consultar nenhum dado do VEOS e citou numeros que ninguem disse: aviso no topo (o modelo as vezes inventa)
    const semDados = !coletados.length && conferirValores(texto0, sabidos).length > 0;
    const aviso = semDados ? "ATENÇÃO (conferência do VEOS): nesta resposta nenhum dado do VEOS foi consultado. Os percentuais e valores abaixo NÃO são fatos da VOICE: peça \"use os dados do VEOS\" para eu refazer.\n\n" : "";
    // afirmou "FEITO"/"criada demanda" sem gravar nada nesta resposta: aviso no topo e o bloco vira NAO EXECUTADO. Falar do que
    // foi feito antes (a conversa tem o que foi gravado) nao e alarme. Codigo so de zeros (DEM-00000) sai do texto sempre.
    const feito = conferirFeito(texto0, gravou() || contatos() || (!pediu && turnos.some((x) => x.feitos.length)) || coletados.some((x) => x.nome === "o_que_foi_feito"));
    const conferida = (feito.aviso + aviso + feito.texto + (semDados ? "" : rodapeConferencia(conferirValores(feito.texto, sabidos)))).slice(0, 19_000);

    // fontes: ferramentas usadas + registros da Biblioteca citados na resposta
    for (const [cod, b] of ctx.bib) if (conferida.includes(cod)) ctx.fontes.set(cod, { titulo: `${cod} · ${b.titulo}`.slice(0, 200), natureza: `${b.tipo} ${b.estado}`.slice(0, 30), url: null });
    const fontes = [...ctx.fontes.values()].slice(0, 20).map((f) => ({ titulo: f.titulo.slice(0, 200), url: f.url && /^https?:\/\//.test(f.url) ? f.url.slice(0, 400) : null, natureza: f.natureza.slice(0, 30) }));
    const procedimento = [...ctx.procedimentos].join(" · ").slice(0, 300) || null;
    const motor = `${r.provedor.rotulo} · ${r.resultado.modelo}`.slice(0, 80);

    // a pergunta pode ter sido cancelada ou respondida pelo Claude Code enquanto o motor pensava
    const [atual] = await servico(`/rest/v1/perguntas_diretores?id=eq.${perguntaId}&select=estado`);
    if (atual?.estado !== "pendente") return { ok: false, motivo: `pergunta ficou ${atual?.estado ?? "inexistente"} durante a análise` };
    // NENHUM PEDIDO SEM RETORNO: o que nao saiu vira pedido ao Claude Code e a resposta diz isso
    const retorno = await retornoDaResposta({ perguntaId, autor: reservada.autor, pedido: texto, anterior: ultimo?.pergunta ?? null, resposta: conferida, mentiu: Boolean(feito.aviso), passos: coletados });
    await servico("/rest/v1/rpc/pergunta_responder", { method: "POST", body: JSON.stringify({ p: { pergunta_id: perguntaId, resposta: retorno.resposta.slice(0, 19_500), procedimento, fontes, motor, usuario: null } }) });
    if (retorno.demanda) await enviarAviso(retorno.demanda); // a resposta ja esta na tela; se isto falhar, a vigia manda de novo
    return { ok: true, motor, ms: Date.now() - t0 };
  } catch (e) {
    const msg = (e as Error).message ?? "falha";
    console.error("motor de IA", e);
    try {
      await servico("/rest/v1/rpc/pergunta_ia_liberar", { method: "POST", body: JSON.stringify({ p_id: perguntaId, p_erro: `falha interna: ${msg}` }) });
    } catch { /* nada a fazer */ }
    return { ok: false, motivo: msg };
  }
}

// Supabase Edge Runtime: tarefa em segundo plano depois da resposta HTTP.
declare const EdgeRuntime: { waitUntil(p: Promise<unknown>): void } | undefined;

/** Dispara a analise sem segurar a requisicao (a tela acompanha pela lista). */
export function dispararAnalise(perguntaId: string) {
  const tarefa = responderPergunta(perguntaId).catch((e) => console.error("motor de IA", e));
  if (typeof EdgeRuntime !== "undefined" && EdgeRuntime?.waitUntil) EdgeRuntime.waitUntil(tarefa);
  return tarefa;
}
