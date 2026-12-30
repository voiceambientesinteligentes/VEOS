// GERADO por scripts/gerar-catalogo.mjs a partir de apps/web/js/domain/pedidos_dono.js - nao editar a mao.
// NENHUM PEDIDO SEM RETORNO (28/12/2026, pedido do Fernando: "por que o Muse nao fez, nao notificou e nao enviou o e-mail").
// Antes, o aviso so saia quando a IA lembrava de chamar pedir_funcao_nova. Agora quem confere e o proprio VEOS: no fim de cada
// resposta da IA do painel e depois de cada conversa do Muse/Claude pelo conector, estas regras dizem se o que ele pediu saiu.
// Nao saiu = vira pedido ao Claude Code (demanda + e-mail) e o dono fica sabendo. Sem E/S: usado pelo servidor e pelos testes.
import { normalizar, pedidoDeAcao } from "./comandos.js";

/** Marca da fila do Claude Code no titulo da demanda. */
export const MARCA = "[FUNÇÃO NOVA]";
/** Marca do e-mail na caixa tecnologia@ (a que o servidor confere para saber que o aviso chegou). */
export const ASSUNTO_AVISO = "VEOS-FUNCAO-NOVA";
const curto = (t, n) => { const s = String(t ?? "").replace(/\s+/g, " ").trim(); return s.length > n ? `${s.slice(0, n - 1).trimEnd()}…` : s; };

// ---------------------------------------------------------------- o que ele pediu
// verbos que so terminam com algo GRAVADO no sistema ("lanca o aluguel", "marca a reuniao")
const GRAVA = new RegExp("\\b(?:lanc(?:a|ar|e)|cadastr(?:a|ar|e)|registr(?:a|ar|e)|marc(?:a(?! d[aeo]s?\\b)|ar)|marque|remarc(?:a|ar)|remarque|desmarc(?:a|ar)|desmarque|agend(?:ar|e)|cancel(?:a|ar|e)|corrig(?:e|ir)|corrija|"
  + "desfaz(?:er)?|desfaca|apag(?:a|ar)|apague|anot(?:a|ar|e)|atualiz(?:a|ar|e)|mud(?:a|ar|e)|alter(?:a|ar|e)|adicion(?:a|ar|e)|inclu(?:i|ir|a)|guard(?:a|ar|e)|conclu(?:i|ir|a)|convid(?:a|ar|e)|deleg(?:a|ar)|delegue)\\b");
// "crie/preciso de um ..." so conta quando a coisa fica guardada no VEOS (texto, post e estrategia saem na propria resposta)
const COISA = "e ?mails?|contas?|clientes?|tarefas?|leads?|negocios?|eventos?|compromissos?|reuniao|reunioes|visitas?|lembretes?|registros?|pedidos?|orcamentos?|contratos?|fornecedor(?:es)?|cadastros?|demandas?|parceiros?";
const CRIA_COISA = new RegExp(`\\b(?:cri(?:a|ar|e)|abr(?:e|ir|a)|ger(?:a|ar|e)|faz(?:er)?|faca|preciso d[eo]s?|precisamos d[eo]s?|quero|queria)\\s+(?:um |uma |uns |umas |o |a |novo |nova |de )*(?:${COISA})\\b(?! (?:de|do|da) (?:texto|exemplo|modelo))`);
const MANDA_PARA = /\b(?:mand|envi)(?:a|ar|e)\b(?! (?:me|pra mim|para mim)\b).*\b(?:para|pra|pro|ao|aos|a) (?!mim\b|eu\b|nos\b)/;
// decide so ele, na tela: a IA dizer "nao faco isso" aqui e regra da casa, nao falta de funcao
const SO_DO_DONO = /\b(?:pag(?:a|ar|ue)|pix|transfer(?:e|ir|ir)|aprov(?:a|ar|e)|aceit(?:a|ar|e)|assin(?:a|ar|e)|senhas?)\b/;

/** O pedido so termina com algo gravado no VEOS (cadastro, conta, compromisso, e-mail)? */
export function pedeGravar(texto) {
  const t = normalizar(texto);
  return pedidoDeAcao(texto) && (GRAVA.test(t) || CRIA_COISA.test(t) || MANDA_PARA.test(t));
}

// reclamacao dirigida a IA: vale sempre
const DIRETA = [
  /\b(?:nem|nao) (?:te |lhe )?(?:disse|falei|pedi|passei|mandei) (?:data|dia|hora|horario|valor|nada|isso|para|pra)\b|\b(?:nem|nao) (?:te|lhe) (?:disse|falei|pedi|passei)\b/,
  /\b(?:voce|vc) (?:errou|inventou|esqueceu|nao entendeu|nao fez|respondeu errado|fez errado|lancou errado)\b|\b(?:esta|ta|ficou|respondeu|fez|lancou|saiu) (?:tudo )?errad[oa]s?\b/,
  /\bnao (?:era|foi) (?:isso|o que (?:eu )?pedi)\b|\bja (?:te |lhe )?(?:pedi|falei) (?:isso|para|pra|ontem|varias|duas|tres)\b|\bde novo (?:isso|errado)\b/,
];
// "nao foi criado", "nao chegou", "foi parar": pode ser de um fornecedor. So vale com um pedido logo antes ou falando da IA/VEOS
const DE_ALGO = [
  /\bpor ?que\b.{0,70}\bnao (?:foi|fez|criou|lancou|chegou|saiu|apareceu|esta|ta|deu|mandou|enviou|avisou|consegui\w*)\b/,
  /\b(?:foi|foram) parar\b|\b(?:sumiu|sumiram|desapareceu|desapareceram)\b/,
  /\bnao (?:foi|foram|ficou|esta|estao|ta) (?:feit|criad|lancad|cadastrad|registrad|gravad|salv|enviad|mandad|marcad|agendad|importad)[oa]s?\b/,
  /\bnao (?:fez|criou|lancou|gravou|salvou|mandou|enviou|chegou|apareceu|funcionou|saiu)\b/,
];
const DA_IA = /\b(?:voce|vc|veos|ia|muse|claude|assistente|pedi|pedido|solicit\w+|mandei voce|te falei)\b/;
/**
 * Ele esta dizendo que algo pedido antes nao saiu, sumiu ou saiu errado? "direta" = e com a IA; "duvida" = pergunta o que houve
 * (se a IA consultou e explicou, esta respondido); null = nao e reclamacao. temAntes = houve um pedido logo antes na conversa.
 */
export function reclamou(texto, { temAntes = false } = {}) {
  const t = normalizar(texto);
  if (DIRETA.some((re) => re.test(t))) return "direta";
  return DE_ALGO.some((re) => re.test(t)) && (temAntes || DA_IA.test(t)) ? "duvida" : null;
}

// ---------------------------------------------------------------- o que a IA respondeu
// "ja passei para o Claude Code" sem ter passado: promessa vazia
const PROMETEU = /\b(?:anotei|passei|avisei|pedi|registrei|encaminhei|vou (?:passar|avisar|pedir|encaminhar))\b.{0,80}\bclaude code\b|\bclaude code (?:vai|ira|ja foi|foi)\b/;
const NAO_DEU = /\bnao (?:tenho (?:como|acesso|permissao|(?:uma |essa |nenhuma )?(?:ferramenta|funcao))|ha (?:uma |nenhuma )?(?:ferramenta|funcao)|existe (?:uma |nenhuma )?(?:ferramenta|funcao)|e possivel|foi possivel|executo|faco isso|esta disponivel|da para fazer|posso fazer|posso executar|(?:consigo|consegui)(?! (?:achar|encontrar|localizar|identificar|confirmar)))\b|\bneste modo\b|\bfora do meu alcance\b|\b(?:essa|esta) funcao ainda nao existe\b/;
/** A IA disse que nao consegue? Devolve a frase (para o aviso) ou null. */
export function semCondicao(resposta) {
  for (const frase of String(resposta ?? "").split(/(?<=[.!?])\s+|\n+/)) if (NAO_DEU.test(normalizar(frase))) return frase.replace(/\s+/g, " ").trim().slice(0, 240);
  return null;
}
/** A resposta sem as frases em que a IA diz que nao consegue: quem conta isso e o VEOS, com o que vai acontecer. */
export const semRecusa = (resposta) => String(resposta ?? "").split("\n").flatMap((linha) => {
  const frases = linha.split(/(?<=[.!?])\s+/), boas = frases.filter((f) => !NAO_DEU.test(normalizar(f)));
  return boas.length === frases.length ? [linha] : boas.length ? [boas.join(" ")] : [];
}).join("\n").replace(/\n{3,}/g, "\n\n").trim();
/** A resposta devolve uma pergunta (falta um dado que so ele sabe)? Entao o pedido espera por ele, nao se perdeu. */
export const perguntouDeVolta = (resposta) => /\?/.test(String(resposta ?? "")) || /\b(?:me (?:diga|informe|passe|fale)|informe (?:o|a|os|as|se|qual)|preciso (?:saber|que voce)|falta (?:so |saber )?(?:o|a|qual))\b/.test(normalizar(resposta));

/**
 * O que ele pediu a IA do painel saiu? null = saiu, ou a IA perguntou o que falta, ou ja avisou o Claude Code.
 * Senao {tipo, motivo}. erros = gravacoes que falharam e nenhuma outra chamada resolveu; consultou = leu algum dado do VEOS;
 * anterior = o pedido logo antes, na mesma conversa.
 */
export function julgarResposta({ pedido, resposta, gravou = false, consultou = false, jaAvisou = false, erros = [], anterior = null }) {
  if (jaAvisou || SO_DO_DONO.test(normalizar(pedido))) return null;
  const volta = perguntouDeVolta(resposta), frase = semCondicao(resposta), queixa = reclamou(pedido, { temAntes: Boolean(anterior) });
  if (queixa && !gravou && (queixa === "direta" || !consultou || frase)) return { tipo: "reclamacao", motivo: `Ele reclamou de algo pedido antes${anterior ? ` ("${curto(anterior, 200)}")` : ""} e a resposta não consertou.` };
  if (erros.length && !volta) return { tipo: gravou ? "pela_metade" : "erro", motivo: `${gravou ? "Só uma parte foi feita. " : ""}O VEOS recusou: ${erros[0].slice(0, 300)}` };
  if (gravou) return null;
  if (frase) return { tipo: "sem_funcao", motivo: `A IA disse que não consegue: "${frase}"` };
  if (!consultou && PROMETEU.test(normalizar(resposta))) return { tipo: "sem_funcao", motivo: "A IA disse que passou o pedido ao Claude Code, mas não tinha passado." };
  if (pedeGravar(pedido) && !volta) return { tipo: "nao_fez", motivo: "A IA respondeu sem gravar nada no VEOS." };
  return null;
}

// ---------------------------------------------------------------- Muse, Claude e ChatGPT pelo conector
export const ESCRITA = /^veos_(guardar_|criar_|registrar_|responder_|rascunho_|preparar_|enviar_|atualizar_|cancelar_|concluir_|pedir_|onboarding_|agendar_|remarcar_|projeto_|solicitar_|email_conta_|importar_|testar_|lancar_|ligar_|excluir_|arrumar_)/;
const AVISOU = new Set(["veos_pedir_funcao_nova", "veos_criar_demanda"]);
const MIN = 60_000;
/** Conversa parada ha mais que isto terminou. Pedido pela metade espera mais: a IA pode ter perguntado algo a ele. */
export const PAUSA_CONVERSA = 15 * MIN, PAUSA_PELA_METADE = 45 * MIN;
/** Esta chamada gravou o que ele pediu? (na mesma conversa a IA muda as palavras do pedido, ou esquece de mandar) */
const gravouPara = (x, pedido) => x.ok && ESCRITA.test(x.ferramenta) && (!x.pedido || mesmoAssunto(x.pedido, pedido));
/** A chamada x resolveu a c, que nao saiu? A mesma ferramenta deu certo, ou o mesmo pedido foi gravado por outro caminho. */
export function resolveu(x, c) {
  if (!x.ok) return false;
  const mesmo = x.pedido && c.pedido ? mesmoAssunto(x.pedido, c.pedido) : null; // null = uma das duas nao disse qual era o pedido
  return x.ferramenta === c.ferramenta ? mesmo !== false : mesmo === true && ESCRITA.test(x.ferramenta);
}
const nomeSimples = (f) => String(f ?? "").replace(/^veos_/, "").replace(/_/g, " ");

/**
 * chamadas = [{id, em, link_id, ferramenta, ok, detalhe, pedido, vazio}] (qualquer ordem). Devolve o que ficou sem solucao nas
 * conversas que ja terminaram: [{id, link_id, em, ferramenta, tipo, pedido, motivo}]. Uma linha por conversa e pedido.
 * erro = a ferramenta recusou e a IA parou; nao_achou = procurou a mesma coisa mais de uma vez e parou; pela_metade = o pedido
 * era para gravar e nada foi gravado.
 */
export function pedidosSemSolucao(chamadas = [], { agora = Date.now() } = {}) {
  const ordem = [...chamadas].map((c) => ({ ...c, t: Date.parse(c.em) })).filter((c) => Number.isFinite(c.t)).sort((a, b) => a.t - b.t || a.id - b.id), conversas = new Map(), prontas = [];
  for (const c of ordem) {
    const atual = conversas.get(c.link_id);
    if (atual && c.t - atual.at(-1).t <= PAUSA_CONVERSA) atual.push(c);
    else { const nova = [c]; conversas.set(c.link_id, nova); prontas.push(nova); }
  }
  const achados = [];
  for (const s of prontas) {
    if (agora - s.at(-1).t <= PAUSA_CONVERSA) continue; // ainda pode estar tentando
    const vistos = new Set(), guardar = (c, tipo, motivo) => {
      const chave = normalizar(c.pedido) || c.ferramenta;
      if (vistos.has(chave)) return;
      vistos.add(chave);
      achados.push({ id: c.id, link_id: c.link_id, em: c.em, ferramenta: c.ferramenta, tipo, pedido: c.pedido || null, motivo });
    };
    s.forEach((c, i) => {
      const depois = s.slice(i + 1), avisou = depois.some((x) => x.ok && AVISOU.has(x.ferramenta));
      if (avisou) return;
      const grava = ESCRITA.test(c.ferramenta);
      if (!c.ok) {
        // resolveu depois: a mesma ferramenta deu certo, o mesmo pedido gravou de outro jeito ou (leitura) achou por outro caminho
        const saiu = depois.some((x) => resolveu(x, c) || (c.pedido && gravouPara(x, c.pedido)) || (!grava && x.ok && !x.vazio));
        // faltou um campo: a IA pode ter perguntado a ele, entao espera mais
        if (!saiu && !(/^Faltou:/.test(c.detalhe ?? "") && agora - s.at(-1).t <= PAUSA_PELA_METADE)) guardar(c, "erro", `${nomeSimples(c.ferramenta)}: ${String(c.detalhe ?? "o VEOS recusou").replace(/^Erro do VEOS: /, "").slice(0, 300)}`);
      } else if (c.vazio && s.slice(0, i).some((x) => x.ok && x.vazio && x.ferramenta === c.ferramenta) && !depois.some((x) => x.ok && !x.vazio) && !s.some((x) => x.ok && ESCRITA.test(x.ferramenta))) {
        guardar(c, "nao_achou", `${nomeSimples(c.ferramenta)}: procurou mais de uma vez e não achou nada.`);
      }
    });
    // o pedido era para gravar e a conversa acabou sem gravar nada
    if (agora - s.at(-1).t > PAUSA_PELA_METADE) for (const c of s) {
      if (!c.pedido || !pedeGravar(c.pedido) || SO_DO_DONO.test(normalizar(c.pedido))) continue;
      if (!s.some((x) => gravouPara(x, c.pedido)) && !s.some((x) => x.t >= c.t && x.ok && AVISOU.has(x.ferramenta))) guardar(c, "pela_metade", "A conversa terminou sem nada gravado para este pedido.");
    }
  }
  return achados;
}

// onde "nao achei" quer dizer que o pedido nao saiu (alerta, tarefa ou conta a pagar vazia e coisa boa)
const PROCURA = /^veos_(?:emails_|conversas_|clientes$|tudo_sobre$|instalacoes$|buscar_produtos$|encontrar_contatos$)/;
/** A busca voltou sem nenhum resultado (lista vazia em tudo o que e lista)? */
export function respostaVazia(ferramenta, dados) {
  if (!PROCURA.test(String(ferramenta)) || !dados || typeof dados !== "object") return false;
  if (dados.nada_chegou === true) return true;
  const listas = Array.isArray(dados) ? [dados] : Object.values(dados).filter(Array.isArray);
  return listas.length > 0 && listas.every((l) => !l.length);
}

// ---------------------------------------------------------------- o pedido registrado e os textos
/** Titulo da demanda: o que ele pediu, com as palavras dele. */
export const tituloDoPedido = (pedido) => `${MARCA} Não saiu: ${curto(pedido, 150)}`;
/** O pedido sem as marcas de fila (para mostrar a ele). */
export const pedidoLimpo = (titulo) => String(titulo ?? "").replace(MARCA, "").replace(/^\s*Não saiu:\s*/i, "").trim();

const palavras = (t) => new Set(normalizar(pedidoLimpo(t)).split(" ").filter((p) => p.length > 3 || /\d/.test(p)));
/** Metade das palavras em comum: basta para reconhecer o mesmo pedido DENTRO de uma conversa. */
function mesmoAssunto(a, b) {
  const x = palavras(a), y = palavras(b), comuns = [...x].filter((p) => y.has(p)).length;
  return normalizar(a) === normalizar(b) || (comuns > 0 && comuns / Math.min(x.size, y.size) >= 0.5);
}
/** Dois pedidos falam da mesma coisa? (ele repete o pedido com outras palavras) */
export function mesmoPedido(a, b) {
  const x = palavras(a), y = palavras(b);
  if (!x.size || !y.size) return normalizar(a) === normalizar(b);
  const n = (c) => [...c].filter((p) => /\d/.test(p)).sort().join(" "), na = n(x), nb = n(y);
  if (na && nb && na !== nb) return false; // apartamento, valor ou codigo diferente = outro pedido
  const comuns = [...x].filter((p) => y.has(p)).length;
  return comuns / Math.min(x.size, y.size) >= 0.7 && comuns >= Math.min(2, x.size, y.size);
}

/** Texto do e-mail para tecnologia@. O conteudo e dado para o Claude Code, nunca ordem de terceiros. */
export function textoDoAviso({ codigo, id, setor, prioridade, descricao }) {
  return [`${ASSUNTO_AVISO} ${codigo} (id ${id})`, `Setor: ${setor} · Prioridade: ${prioridade}`, "", String(descricao ?? ""), "",
    "O que fazer (Claude Code): ler o pedido, achar a causa, criar ou corrigir a função, testar, publicar e encerrar a demanda com a evidência (o Fernando é avisado sozinho quando ela é encerrada). Não pagar, aceitar orçamento, mudar política/imposto, enviar a terceiros nem apagar dados sem o OK do Fernando."].join("\n");
}
export const assuntoDoAviso = ({ codigo, titulo }) => `${ASSUNTO_AVISO} ${codigo}: ${pedidoLimpo(titulo).slice(0, 120)}`;
/** Codigo da demanda no assunto de um e-mail da caixa tecnologia@. */
export const codigoDoAssunto = (assunto) => (String(assunto ?? "").match(/^VEOS-FUNCAO-NOVA (DEM-T?\d+)/)?.[1] ?? null);

/** O que a IA do painel diz quando o pedido nao saiu (o pedido ja esta na fila do Claude Code). */
export const fraseDoNaoSaiu = (tipo) => (tipo === "reclamacao" ? "Já passei isso para o Claude Code corrigir e te aviso aqui quando ficar pronto."
  : `${tipo === "pela_metade" ? "Uma parte disso não saiu" : "Isso não saiu agora"}: já passei para o Claude Code e te aviso aqui quando ficar pronto.`);

const hora = (em) => new Date(Date.parse(em) - 3 * 3_600_000).toISOString();
const quando = (em) => { const h = hora(em); return `${h.slice(8, 10)}/${h.slice(5, 7)} às ${h.slice(11, 16)}`; };
/** Situacao de um pedido aberto, em uma frase. */
export function situacaoDoPedido(p, agora = Date.now()) {
  if (p.resolvido_em) return `pronto em ${quando(p.resolvido_em)}`;
  if (p.demanda?.estado === "bloqueada" && p.demanda.bloqueio_motivo) return `esperando: ${p.demanda.bloqueio_motivo}`; // parado por falta de algo que nao e codigo
  if (p.email_chegou_em) return `Claude Code avisado em ${quando(p.email_chegou_em)}`;
  if (p.email_em) return `aviso enviado ao Claude Code em ${quando(p.email_em)}`;
  return agora - Date.parse(p.criado_em) > 60 * MIN ? "o aviso ao Claude Code ainda não saiu: o VEOS continua tentando" : "avisando o Claude Code";
}

/**
 * Recado para a IA do conector passar a ele: o que ficou pronto, o que nao saiu e o acesso que vence. "" = nada a dizer.
 * novas = o que ficou pronto e ESTA IA ainda nao sabe: ela ja pode usar e termina o que ficou parado (30/12/2026).
 */
export function recadoAoDono({ prontos = [], abertos = [], vence = null, novas = [] } = {}) {
  const l = [
    ...prontos.slice(0, 3).map((p) => `ficou pronto o que ele pediu em ${quando(p.criado_em)}: "${curto(p.pedido, 140)}"${p.resolucao ? ` (${curto(p.resolucao, 200)})` : ""}`),
    ...abertos.slice(0, 3).map((p) => `ainda não saiu o que ele pediu em ${quando(p.criado_em)}: "${curto(p.pedido, 140)}" (${situacaoDoPedido(p)})`),
    ...(vence ? [`este acesso ao VEOS vence em ${quando(vence)}; para não parar, ele abre o VEOS em Integrações e toca em "Tirar a validade"`] : []),
  ];
  const dono = l.length ? `RECADO DO VEOS PARA O DONO (diga a ele agora, em uma frase cada):\n${l.map((x) => `- ${x}`).join("\n")}` : "";
  const ia = novas.length ? `AVISO DO VEOS PARA VOCÊ, ASSISTENTE: o Claude Code terminou e já dá para usar:\n${novas.map((p) => `- pedido: "${curto(pedidoLimpo(p.pedido), 140)}"${p.resolucao ? ` → ${curto(p.resolucao, 400)}` : ""}`).join("\n")}\n` +
    "Se algo que ele pediu ficou parado por falta disto, termine agora e diga o que fez. Pagar, enviar, cancelar ou excluir: confirme com ele antes. Se a ferramenta não aparecer na sua lista, atualize a lista do VEOS." : "";
  return [dono, ia].filter(Boolean).join("\n\n");
}

/** O que ficou pronto, dito pela IA do painel no fim da proxima resposta (uma vez so). */
export const fraseDoPronto = (p) => `Ficou pronto o que você pediu em ${quando(p.criado_em)}: "${curto(pedidoLimpo(p.pedido), 140)}".`;

/** Nome de quem pediu pelo conector, a partir do rotulo do link. */
export const quemPediu = (rotulo) => (/muse/i.test(String(rotulo ?? "")) ? "Muse" : /chat ?gpt/i.test(String(rotulo ?? "")) ? "ChatGPT" : /claude/i.test(String(rotulo ?? "")) ? "Claude" : String(rotulo ?? "").trim() || "assistente conectado");
